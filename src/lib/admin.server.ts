import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { mergeGenres, sanitizeSearch, type TrackSave, type adminListInput } from "./admin-schema";
import {
  getR2Bucket,
  getR2BucketUsage,
  isR2Path,
  signR2AudioUrl,
  stripR2Prefix,
} from "./r2.server";

type Client = SupabaseClient<Database>;

const PAGE_SIZE = 20;

const TRACK_FILE_BUCKETS = [
  { key: "cover_image_path", bucket: "track-covers" },
  { key: "preview_audio_path", bucket: "track-previews" },
  { key: "original_audio_path", bucket: "track-downloads" },
] as const;

export async function assertAdmin(client: Client) {
  const { data, error } = await client.rpc("is_admin");
  if (error || data !== true) {
    throw new Error("Administrator access required.");
  }
}

function isOwnedTrackPath(trackId: string, path: string): boolean {
  const normalized = stripR2Prefix(path);
  if (!normalized || normalized.includes("..")) return false;
  const parts = normalized.split("/");
  if (parts.length === 2 && parts[0] === trackId) return true;
  if (parts.length === 4 && parts[0] === "submissions" && parts[2] === trackId) return true;
  return false;
}

async function withCovers(
  client: Client,
  rows: Database["public"]["Tables"]["tracks"]["Row"][]
) {
  const paths = rows.flatMap((r) => (r.cover_image_path ? [r.cover_image_path] : []));
  const links = new Map<string, string>();
  if (paths.length) {
    const { data, error } = await client.storage
      .from("track-covers")
      .createSignedUrls(paths, 3600);
    if (error) {
      throw new Error("Cover images could not be loaded. Please try again.");
    }
    for (const row of data ?? []) {
      if (row.path && row.signedUrl) links.set(row.path, row.signedUrl);
    }
  }
  return rows.map((row) => ({
    ...row,
    coverUrl: row.cover_image_path ? links.get(row.cover_image_path) ?? null : null,
  }));
}

export async function listAdminTracks(
  client: Client,
  input: z.infer<typeof adminListInput>
) {
  await assertAdmin(client);
  let query = client.from("tracks").select("*", { count: "exact" });
  if (input.status !== "all") query = query.eq("status", input.status);
  if (input.genre) query = query.eq("genre", input.genre);
  if (input.source !== "all") query = query.eq("content_source", input.source);

  const q = sanitizeSearch(input.q);
  if (q) {
    query = query.or(`title.ilike.%${q}%,artist_name.ilike.%${q}%,genre.ilike.%${q}%`);
  }

  const from = (input.page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  const [tracksResult, genresResult] = await Promise.all([
    query.order("created_at", { ascending: false }).order("id").range(from, to),
    client.from("tracks").select("genre").limit(1000),
  ]);

  if (tracksResult.error) {
    throw new Error("Music could not be loaded. Please try again.");
  }

  const customGenres = (genresResult.data ?? []).map((row) => row.genre);
  return {
    tracks: await withCovers(client, tracksResult.data),
    count: tracksResult.count ?? 0,
    genres: mergeGenres(customGenres),
  };
}

export async function adminOverview(client: Client) {
  await assertAdmin(client);
  const { data: totals, error } = await client.rpc("admin_library_stats");
  if (error || !totals?.[0]) {
    throw new Error("Dashboard totals could not be loaded.");
  }

  const [recentResult, popularResult, breakdownResult] = await Promise.all([
    client.from("tracks").select("*").order("created_at", { ascending: false }).limit(6),
    client
      .from("tracks")
      .select(
        "id,title,slug,artist_name,genre,cover_image_path,play_count,download_count,status,is_ai_generated,content_source"
      )
      .order("download_count", { ascending: false })
      .order("play_count", { ascending: false })
      .limit(10),
    client
      .from("tracks")
      .select("artist_name,status,content_source,is_ai_generated,play_count,download_count")
      .limit(5000),
  ]);

  if (recentResult.error) {
    throw new Error("Recent music could not be loaded.");
  }
  if (popularResult.error) {
    throw new Error("Music analytics could not be loaded.");
  }

  const rows = breakdownResult.data ?? [];
  const breakdown = {
    archived_tracks: rows.filter((r) => r.status === "archived").length,
    ai_tracks: rows.filter((r) => r.is_ai_generated || r.content_source === "ai_generated").length,
    original_tracks: rows.filter((r) => !r.is_ai_generated && r.content_source === "original").length,
    licensed_tracks: rows.filter((r) => !r.is_ai_generated && r.content_source === "licensed").length,
  };

  // Real per-artist aggregation strictly from Supabase rows (no payment/revenue data).
  const totalPlaysAll = Number(totals[0].total_plays) || 0;
  const totalDownloadsAll = Number(totals[0].total_downloads) || 0;
  const artistMap = new Map<
    string,
    {
      artist_name: string;
      total_tracks: number;
      published_tracks: number;
      draft_tracks: number;
      ai_tracks: number;
      total_plays: number;
      total_downloads: number;
    }
  >();

  for (const row of rows) {
    const key = row.artist_name.trim().toLowerCase();
    const existing = artistMap.get(key) ?? {
      artist_name: row.artist_name,
      total_tracks: 0,
      published_tracks: 0,
      draft_tracks: 0,
      ai_tracks: 0,
      total_plays: 0,
      total_downloads: 0,
    };
    existing.total_tracks += 1;
    if (row.status === "published") existing.published_tracks += 1;
    if (row.status === "draft") existing.draft_tracks += 1;
    if (row.is_ai_generated || row.content_source === "ai_generated") existing.ai_tracks += 1;
    existing.total_plays += Number(row.play_count) || 0;
    existing.total_downloads += Number(row.download_count) || 0;
    artistMap.set(key, existing);
  }

  const artists = Array.from(artistMap.values())
    .map((a) => ({
      ...a,
      play_share_pct: totalPlaysAll > 0 ? Math.round((a.total_plays / totalPlaysAll) * 100) : 0,
      download_share_pct:
        totalDownloadsAll > 0 ? Math.round((a.total_downloads / totalDownloadsAll) * 100) : 0,
    }))
    .sort((a, b) => b.total_downloads - a.total_downloads || b.total_plays - a.total_plays);

  const popularPaths = popularResult.data.flatMap((r) =>
    r.cover_image_path ? [r.cover_image_path] : []
  );
  const popularLinks = new Map<string, string>();
  if (popularPaths.length) {
    const { data: signed, error: signError } = await client.storage
      .from("track-covers")
      .createSignedUrls(popularPaths, 3600);
    if (!signError) {
      for (const entry of signed ?? []) {
        if (entry.path && entry.signedUrl) popularLinks.set(entry.path, entry.signedUrl);
      }
    }
  }

  return {
    totals: totals[0],
    breakdown,
    artists,
    recent: await withCovers(client, recentResult.data),
    popular: popularResult.data.map((row) => ({
      ...row,
      coverUrl: row.cover_image_path ? popularLinks.get(row.cover_image_path) ?? null : null,
    })),
  };
}

export async function getAdminTrack(client: Client, id: string) {
  await assertAdmin(client);
  const { data, error } = await client.from("tracks").select("*").eq("id", id).maybeSingle();
  if (error) {
    throw new Error("This track could not be loaded.");
  }
  if (!data) return null;

  const [withCover] = await withCovers(client, [data]);
  if (!withCover) return null;

  // Short-lived preview link strictly for verified admins (never exposed publicly).
  // Uses explicit preview clip when present; otherwise streams the single original audio file.
  let previewUrl: string | null = null;
  const audioPath = data.preview_audio_path ?? data.original_audio_path;
  if (audioPath && isOwnedTrackPath(data.id, audioPath)) {
    if (isR2Path(audioPath)) {
      previewUrl = await signR2AudioUrl({
        key: stripR2Prefix(audioPath),
        mode: "stream",
        ttlSeconds: 3600,
      });
    } else {
      const bucket = data.preview_audio_path ? "track-previews" : "track-downloads";
      const { data: signed, error: signError } = await client.storage
        .from(bucket)
        .createSignedUrl(audioPath, 3600);
      if (!signError) previewUrl = signed.signedUrl;
    }
  }

  return { ...withCover, previewUrl };
}

async function verifyFile(client: Client, bucket: string, path: string) {
  if (isR2Path(path)) {
    const r2 = getR2Bucket();
    if (!r2) {
      throw new Error(
        "Cloudflare R2 storage (AUDIO_BUCKET) is not configured on this server."
      );
    }
    const head = await r2.head(stripR2Prefix(path));
    if (!head) {
      throw new Error("An uploaded R2 audio file could not be found. Upload it again before saving.");
    }
    return;
  }

  const slashIndex = path.indexOf("/");
  const folder = path.slice(0, slashIndex);
  const name = path.slice(slashIndex + 1);
  const { data, error } = await client.storage.from(bucket).list(folder, {
    search: name,
    limit: 100,
  });
  if (error || !data?.some((file) => file.name === name)) {
    throw new Error("An uploaded file could not be found. Upload it again before saving.");
  }
}

async function removeStoredFile(
  client: Client,
  bucket: string,
  path: string
): Promise<boolean> {
  if (isR2Path(path)) {
    const r2 = getR2Bucket();
    if (!r2) return false;
    try {
      await r2.delete(stripR2Prefix(path));
      return true;
    } catch (err) {
      console.error("[admin] could not delete R2 file", err);
      return false;
    }
  }
  const { error } = await client.storage.from(bucket).remove([path]);
  return !error;
}

export async function saveAdminTrack(client: Client, input: TrackSave, userId: string) {
  await assertAdmin(client);
  const { data: previous, error: lookupError } = await client
    .from("tracks")
    .select("*")
    .eq("id", input.id)
    .maybeSingle();
  if (lookupError) {
    throw new Error("This track could not be checked.");
  }

  for (const file of TRACK_FILE_BUCKETS) {
    if (input[file.key]) {
      await verifyFile(client, file.bucket, input[file.key]!);
    }
  }

  const isAiGenerated = Boolean(input.is_ai_generated || input.content_source === "ai_generated");
  const payload = {
    ...input,
    is_ai_generated: isAiGenerated,
    ai_generator: isAiGenerated ? input.ai_generator.trim() || null : null,
  };

  const result = previous
    ? await client.from("tracks").update(payload).eq("id", input.id).select("id").single()
    : await client
        .from("tracks")
        .insert({ ...payload, created_by: userId })
        .select("id")
        .single();

  if (result.error) {
    throw new Error(
      result.error.code === "23505"
        ? "That URL name is already in use. Choose a different one."
        : "The track could not be saved. Please try again."
    );
  }

  let warning: string | null = null;
  if (previous) {
    for (const file of TRACK_FILE_BUCKETS) {
      const old = previous[file.key];
      if (old && old !== input[file.key] && isOwnedTrackPath(input.id, old)) {
        const ok = await removeStoredFile(client, file.bucket, old);
        if (!ok) {
          warning = "Track saved, but an old file could not be removed from storage.";
        }
      }
    }
  }

  return { id: input.id, warning };
}

export async function deleteAdminTrack(client: Client, id: string) {
  await assertAdmin(client);
  const { data: track, error } = await client
    .from("tracks")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error || !track) {
    throw new Error("This track was not found. Refresh the list.");
  }

  const { error: deleteError, data: deleted } = await client
    .from("tracks")
    .delete()
    .eq("id", id)
    .select("id");
  if (deleteError || !deleted?.length) {
    throw new Error("The track could not be deleted.");
  }

  const failedBuckets: string[] = [];
  for (const file of TRACK_FILE_BUCKETS) {
    const path = track[file.key];
    if (path && isOwnedTrackPath(id, path)) {
      const ok = await removeStoredFile(client, file.bucket, path);
      if (!ok) failedBuckets.push(isR2Path(path) ? "cloudflare-r2" : file.bucket);
    }
  }

  return {
    warning: failedBuckets.length
      ? `Track deleted, but stored files could not be removed from: ${failedBuckets.join(", ")}.`
      : null,
  };
}

export async function reviewAdminTrack(
  client: Client,
  userId: string,
  input: { id: string; decision: "approve" | "reject"; review_notes: string }
) {
  await assertAdmin(client);
  const { data: track, error } = await client
    .from("tracks")
    .select("id,status,rights_confirmed,license_name,license_summary,original_audio_path,duration_seconds")
    .eq("id", input.id)
    .maybeSingle();
  if (error || !track) {
    throw new Error("Track not found. Refresh the list and try again.");
  }

  if (input.decision === "approve") {
    if (!track.rights_confirmed) {
      throw new Error("Cannot approve: rights confirmation is missing.");
    }
    if (!track.license_name?.trim() || !track.license_summary?.trim()) {
      throw new Error("Cannot approve: license name and description are required.");
    }
    if (!track.original_audio_path) {
      throw new Error("Cannot approve: original audio file is missing.");
    }
    if (track.duration_seconds <= 0) {
      throw new Error("Open Edit first and set a track duration greater than 0 seconds.");
    }
  }

  const updatePayload: Record<string, unknown> = {
    status: input.decision === "approve" ? "published" : "rejected",
    review_notes: input.review_notes || null,
    reviewed_by: userId,
    reviewed_at: new Date().toISOString(),
  };

  const { error: updateError } = await client
    .from("tracks")
    .update(updatePayload as unknown as Database["public"]["Tables"]["tracks"]["Update"])
    .eq("id", input.id);

  if (updateError) {
    throw new Error(updateError.message || "Could not update track review status.");
  }

  return { status: input.decision === "approve" ? "published" : "rejected" };
}

export async function getPendingAdminSubmissionsCount(client: Client) {
  await assertAdmin(client);
  const { count, error } = await client
    .from("tracks")
    .select("id", { count: "exact", head: true })
    .eq("status", "submitted");
  if (error) {
    return { pending: 0 };
  }
  return { pending: count ?? 0 };
}

export async function approveAllAdminSubmissions(
  client: Client,
  userId: string,
  reviewNotes: string
) {
  await assertAdmin(client);
  const { data: rows, error } = await client
    .from("tracks")
    .select(
      "id,title,rights_confirmed,license_name,license_summary,original_audio_path,duration_seconds"
    )
    .eq("status", "submitted");

  if (error) {
    throw new Error("Could not load pending submissions. Please try again.");
  }

  const pending = rows ?? [];
  if (pending.length === 0) {
    return {
      approved: 0,
      skipped: [] as Array<{ id: string; title: string; reason: string }>,
    };
  }

  const validIds: string[] = [];
  const skipped: Array<{ id: string; title: string; reason: string }> = [];

  for (const track of pending) {
    if (!track.rights_confirmed) {
      skipped.push({ id: track.id, title: track.title, reason: "rights confirmation missing" });
    } else if (!track.license_name?.trim() || !track.license_summary?.trim()) {
      skipped.push({ id: track.id, title: track.title, reason: "license details missing" });
    } else if (!track.original_audio_path) {
      skipped.push({ id: track.id, title: track.title, reason: "original audio missing" });
    } else if (track.duration_seconds <= 0) {
      skipped.push({ id: track.id, title: track.title, reason: "duration is 0 seconds" });
    } else {
      validIds.push(track.id);
    }
  }

  if (validIds.length > 0) {
    const updatePayload: Record<string, unknown> = {
      status: "published",
      review_notes: reviewNotes.trim() || null,
      reviewed_by: userId,
      reviewed_at: new Date().toISOString(),
    };

    const { error: updateError } = await client
      .from("tracks")
      .update(updatePayload as unknown as Database["public"]["Tables"]["tracks"]["Update"])
      .in("id", validIds)
      .eq("status", "submitted");

    if (updateError) {
      throw new Error(updateError.message || "Could not approve submissions.");
    }
  }

  return { approved: validIds.length, skipped };
}

export async function getAdminProfile(client: Client, id: string) {
  await assertAdmin(client);
  const { data, error } = await client
    .from("profiles")
    .select("display_name,avatar_path")
    .eq("id", id)
    .single();
  if (error) {
    throw new Error("Your profile could not be loaded.");
  }

  let avatarUrl: string | null = null;
  if (data.avatar_path) {
    const { data: signed, error: signError } = await client.storage
      .from("admin-avatars")
      .createSignedUrl(data.avatar_path, 3600);
    if (!signError) avatarUrl = signed.signedUrl;
  }

  return { ...data, avatarUrl, id };
}

export async function saveAdminProfile(
  client: Client,
  id: string,
  input: { display_name: string; avatar_path: string | null }
) {
  await assertAdmin(client);
  if (input.avatar_path) {
    if (
      !input.avatar_path.startsWith(`${id}/`) ||
      input.avatar_path.includes("..") ||
      input.avatar_path.split("/").length !== 2
    ) {
      throw new Error("The avatar must belong to your account.");
    }
    await verifyFile(client, "admin-avatars", input.avatar_path);
  }

  const { data: old } = await client
    .from("profiles")
    .select("avatar_path")
    .eq("id", id)
    .single();

  const { error, data } = await client
    .from("profiles")
    .update(input)
    .eq("id", id)
    .select("id")
    .single();
  if (error || !data) {
    throw new Error("Your profile could not be saved.");
  }

  if (old?.avatar_path && old.avatar_path !== input.avatar_path) {
    await client.storage.from("admin-avatars").remove([old.avatar_path]);
  }

  return { saved: true };
}

export interface BucketStorageStat {
  bucket_id: string;
  file_count: number;
  size_bytes: number;
}

export async function getAdminStorageUsage(client: Client): Promise<{
  available: boolean;
  totalBytes: number;
  totalFiles: number;
  quotaBytes: number;
  buckets: BucketStorageStat[];
  r2: {
    configured: boolean;
    signingReady: boolean;
    totalBytes: number;
    totalFiles: number;
    quotaBytes: number;
  };
}> {
  await assertAdmin(client);
  const quotaBytes = 1024 * 1024 * 1024; // 1 GB Supabase Free plan reference
  const r2 = await getR2BucketUsage();

  try {
    const rpc = (
      client as unknown as {
        rpc: (fn: string) => Promise<{
          data: Array<{
            bucket_id?: string;
            file_count?: number | string;
            size_bytes?: number | string;
          }> | null;
          error: { code?: string; message?: string } | null;
        }>;
      }
    ).rpc("admin_storage_usage");

    const { data, error } = await rpc;
    if (error) {
      if (
        error.code === "42883" ||
        error.code === "PGRST202" ||
        /could not find|does not exist|schema cache/i.test(error.message ?? "")
      ) {
        return {
          available: false,
          totalBytes: 0,
          totalFiles: 0,
          quotaBytes,
          buckets: [],
          r2,
        };
      }
      throw new Error(error.message || "Could not load storage usage.");
    }

    const buckets: BucketStorageStat[] = (data ?? []).map((row) => ({
      bucket_id: String(row.bucket_id ?? "unknown"),
      file_count: Number(row.file_count) || 0,
      size_bytes: Number(row.size_bytes) || 0,
    }));
    const totalBytes = buckets.reduce((sum, b) => sum + b.size_bytes, 0);
    const totalFiles = buckets.reduce((sum, b) => sum + b.file_count, 0);

    return {
      available: true,
      totalBytes,
      totalFiles,
      quotaBytes,
      buckets,
      r2,
    };
  } catch {
    return {
      available: false,
      totalBytes: 0,
      totalFiles: 0,
      quotaBytes,
      buckets: [],
      r2,
    };
  }
}
