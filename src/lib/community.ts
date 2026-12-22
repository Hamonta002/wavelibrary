import { supabase } from "@/integrations/supabase/client";
import { deleteR2AudioFile } from "./admin-upload";
import { slugify } from "./track-mapping";

/**
 * Typed access helpers for tables/columns added by migration
 * `20261222140000_musician_accounts_submissions_library.sql`.
 * Until `supabase gen types typescript` is re-run, queries go through this narrow wrapper.
 */
interface RawTableApi {
  from: (table: string) => ReturnType<typeof supabase.from>;
}

const rawDb = supabase as unknown as RawTableApi;

export interface ArtistProfile {
  id: string;
  slug: string;
  display_name: string;
  bio: string;
  avatar_path: string | null;
  website_url: string | null;
  social_links: Record<string, string>;
  verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface MusicianSubmissionRow {
  id: string;
  title: string;
  slug: string;
  artist_name: string;
  description: string;
  genre: string;
  mood: string | null;
  instruments: string[];
  tags: string[];
  duration_seconds: number;
  status: string;
  content_source: "original" | "ai_generated" | "licensed";
  is_ai_generated: boolean;
  ai_generator: string | null;
  license_name: string;
  license_summary: string | null;
  commercial_use_allowed: boolean;
  attribution_required: boolean;
  rights_confirmed: boolean;
  play_count: number;
  download_count: number;
  review_notes: string | null;
  created_at: string;
  cover_image_path: string | null;
  preview_audio_path: string | null;
  original_audio_path: string | null;
  coverUrl?: string | null;
}

export interface SyncedPlaylistRow {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

function isMissingRelationError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /does not exist|schema cache/i.test(error.message ?? "")
  );
}

export function artistAvatarPublicUrl(avatarPath: string | null): string | null {
  if (!avatarPath) return null;
  const { data } = supabase.storage.from("artist-avatars").getPublicUrl(avatarPath);
  return data.publicUrl || null;
}

export async function fetchPublicArtistProfileByName(
  displayName: string
): Promise<ArtistProfile | null> {
  try {
    const { data, error } = await (rawDb.from("artist_profiles") as unknown as {
      select: (cols: string) => {
        ilike: (col: string, val: string) => {
          limit: (n: number) => {
            maybeSingle: () => Promise<{
              data: ArtistProfile | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
      };
    })
      .select("*")
      .ilike("display_name", displayName.trim().replace(/[\\%_]/g, "\\$&"))
      .limit(1)
      .maybeSingle();
    if (error) {
      if (!isMissingRelationError(error)) console.error("[artist_profiles]", error);
      return null;
    }
    return data ?? null;
  } catch {
    return null;
  }
}

export async function fetchOwnArtistProfile(userId: string): Promise<{
  profile: ArtistProfile | null;
  migrationMissing: boolean;
}> {
  const { data, error } = await (rawDb.from("artist_profiles") as unknown as {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        maybeSingle: () => Promise<{
          data: ArtistProfile | null;
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  })
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    if (isMissingRelationError(error)) return { profile: null, migrationMissing: true };
    throw new Error(error.message || "Could not load your artist profile.");
  }
  return { profile: data ?? null, migrationMissing: false };
}

export async function upsertOwnArtistProfile(
  userId: string,
  input: {
    display_name: string;
    slug?: string;
    bio: string;
    website_url: string | null;
    avatar_path: string | null;
    social_links: Record<string, string>;
  }
): Promise<ArtistProfile> {
  const safeSlug =
    slugify(input.slug || input.display_name) || `artist-${userId.slice(0, 8)}`;
  const payload = {
    id: userId,
    slug: safeSlug,
    display_name: input.display_name.trim(),
    bio: input.bio.trim(),
    website_url: input.website_url?.trim() || null,
    avatar_path: input.avatar_path,
    social_links: input.social_links,
  };

  const { data, error } = await (rawDb.from("artist_profiles") as unknown as {
    upsert: (row: typeof payload, opts: { onConflict: string }) => {
      select: (cols: string) => {
        single: () => Promise<{
          data: ArtistProfile | null;
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  })
    .upsert(payload, { onConflict: "id" })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(
      error?.code === "23505"
        ? "That artist URL slug is already taken. Choose another one."
        : error?.message || "Could not save your artist profile."
    );
  }
  return data;
}

const SUBMISSION_COLUMNS =
  "id,title,slug,artist_name,description,genre,mood,instruments,tags,duration_seconds,status,content_source,is_ai_generated,ai_generator,license_name,license_summary,commercial_use_allowed,attribution_required,rights_confirmed,play_count,download_count,review_notes,created_at,cover_image_path,preview_audio_path,original_audio_path";

export async function fetchOwnSubmissions(userId: string): Promise<{
  tracks: MusicianSubmissionRow[];
  migrationMissing: boolean;
}> {
  const { data, error } = await (rawDb.from("tracks") as unknown as {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        order: (col: string, opts: { ascending: boolean }) => Promise<{
          data: MusicianSubmissionRow[] | null;
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  })
    .select(SUBMISSION_COLUMNS)
    .eq("submitted_by", userId)
    .order("created_at", { ascending: false });

  if (error) {
    if (/column.*submitted_by|does not exist|schema cache/i.test(error.message ?? "")) {
      return { tracks: [], migrationMissing: true };
    }
    throw new Error(error.message || "Could not load your submissions.");
  }

  const rows = data ?? [];
  const coverPaths = rows.flatMap((r) => (r.cover_image_path ? [r.cover_image_path] : []));
  const coverMap = new Map<string, string>();
  if (coverPaths.length > 0) {
    try {
      const { data: signed } = await supabase.storage
        .from("track-covers")
        .createSignedUrls(coverPaths, 3600);
      for (const s of signed ?? []) {
        if (s.path && s.signedUrl) coverMap.set(s.path, s.signedUrl);
      }
    } catch {
      // Optional cover signing for musician's own files.
    }
  }

  return {
    tracks: rows.map((row) => ({
      ...row,
      instruments: Array.isArray(row.instruments) ? row.instruments : [],
      tags: Array.isArray(row.tags) ? row.tags : [],
      description: row.description ?? "",
      play_count: Number(row.play_count) || 0,
      download_count: Number(row.download_count) || 0,
      coverUrl: row.cover_image_path ? (coverMap.get(row.cover_image_path) ?? null) : null,
    })),
    migrationMissing: false,
  };
}

export async function submitMusicianTrack(
  payload: Record<string, unknown>
): Promise<{ id: string }> {
  const { data, error } = await (rawDb.from("tracks") as unknown as {
    insert: (row: Record<string, unknown>) => {
      select: (cols: string) => {
        single: () => Promise<{
          data: { id: string } | null;
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  })
    .insert(payload)
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(
      error?.code === "23505"
        ? "That URL name is already taken. Change the title or slug and retry."
        : error?.message || "Could not submit your track."
    );
  }
  return data;
}

export async function updateMusicianTrack(
  trackId: string,
  payload: Record<string, unknown>
): Promise<{ id: string }> {
  const { data, error } = await (rawDb.from("tracks") as unknown as {
    update: (row: Record<string, unknown>) => {
      eq: (col: string, val: string) => {
        select: (cols: string) => {
          single: () => Promise<{
            data: { id: string } | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
      };
    };
  })
    .update(payload)
    .eq("id", trackId)
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(
      error?.code === "23505"
        ? "That URL name is already taken. Change the title or slug and retry."
        : error?.message || "Could not update your track."
    );
  }
  return data;
}

export async function deleteOwnSubmission(
  track: Pick<
    MusicianSubmissionRow,
    "id" | "cover_image_path" | "preview_audio_path" | "original_audio_path"
  >
): Promise<void> {
  const { error } = await (rawDb.from("tracks") as unknown as {
    delete: () => {
      eq: (col: string, val: string) => Promise<{
        error: { code?: string; message?: string } | null;
      }>;
    };
  })
    .delete()
    .eq("id", track.id);
  if (error) throw new Error(error.message || "Could not delete submission.");

  // Best-effort cleanup of musician's own files inside submissions/<uid>/<trackId>/.
  const removals: Array<{ bucket: string; path: string | null }> = [
    { bucket: "track-covers", path: track.cover_image_path },
    { bucket: "track-previews", path: track.preview_audio_path },
    { bucket: "track-downloads", path: track.original_audio_path },
  ];
  for (const item of removals) {
    if (!item.path) continue;
    if (item.path.startsWith("r2:submissions/")) {
      await deleteR2AudioFile(item.path);
    } else if (item.path.startsWith("submissions/")) {
      await supabase.storage.from(item.bucket).remove([item.path]).catch(() => undefined);
    }
  }
}

// ---------------------------------------------------------------------------
// Cross-device Favorites & Playlists sync helpers (gracefully no-op before migration)
// ---------------------------------------------------------------------------
export async function fetchSyncedLibrary(userId: string): Promise<{
  available: boolean;
  favoriteIds: string[];
  playlists: {
    id: string;
    name: string;
    trackIds: string[];
    createdAt: string;
    updatedAt: string;
  }[];
}> {
  try {
    const [favRes, plRes] = await Promise.all([
      (rawDb.from("user_favorites") as unknown as {
        select: (cols: string) => {
          eq: (col: string, val: string) => Promise<{
            data: { track_id: string }[] | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
      })
        .select("track_id")
        .eq("user_id", userId),
      (rawDb.from("user_playlists") as unknown as {
        select: (cols: string) => {
          eq: (col: string, val: string) => {
            order: (col: string, opts: { ascending: boolean }) => Promise<{
              data: SyncedPlaylistRow[] | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
      })
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
    ]);

    if (favRes.error && isMissingRelationError(favRes.error)) {
      return { available: false, favoriteIds: [], playlists: [] };
    }
    if (plRes.error && isMissingRelationError(plRes.error)) {
      return { available: false, favoriteIds: [], playlists: [] };
    }

    const favoriteIds = (favRes.data ?? []).map((r) => r.track_id);
    const playlistRows = plRes.data ?? [];
    const playlistIds = playlistRows.map((p) => p.id);

    const tracksByPlaylist = new Map<string, string[]>();
    if (playlistIds.length > 0) {
      const { data: ptRows } = await (rawDb.from("user_playlist_tracks") as unknown as {
        select: (cols: string) => {
          in: (col: string, vals: string[]) => {
            order: (col: string, opts: { ascending: boolean }) => Promise<{
              data: { playlist_id: string; track_id: string; position: number }[] | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
      })
        .select("playlist_id,track_id,position")
        .in("playlist_id", playlistIds)
        .order("position", { ascending: true });

      for (const row of ptRows ?? []) {
        const list = tracksByPlaylist.get(row.playlist_id) ?? [];
        list.push(row.track_id);
        tracksByPlaylist.set(row.playlist_id, list);
      }
    }

    return {
      available: true,
      favoriteIds,
      playlists: playlistRows.map((p) => ({
        id: p.id,
        name: p.name,
        trackIds: tracksByPlaylist.get(p.id) ?? [],
        createdAt: p.created_at,
        updatedAt: p.updated_at,
      })),
    };
  } catch {
    return { available: false, favoriteIds: [], playlists: [] };
  }
}

export async function syncFavoriteToggle(
  userId: string,
  trackId: string,
  shouldFavorite: boolean
): Promise<void> {
  if (shouldFavorite) {
    await (rawDb.from("user_favorites") as unknown as {
      upsert: (
        row: { user_id: string; track_id: string },
        opts: { onConflict: string }
      ) => Promise<unknown>;
    }).upsert({ user_id: userId, track_id: trackId }, { onConflict: "user_id,track_id" });
  } else {
    await (rawDb.from("user_favorites") as unknown as {
      delete: () => {
        eq: (c: string, v: string) => { eq: (c2: string, v2: string) => Promise<unknown> };
      };
    })
      .delete()
      .eq("user_id", userId)
      .eq("track_id", trackId);
  }
}

export async function syncCreatePlaylist(
  userId: string,
  id: string,
  name: string
): Promise<void> {
  await (rawDb.from("user_playlists") as unknown as {
    insert: (row: { id: string; user_id: string; name: string }) => Promise<unknown>;
  }).insert({ id, user_id: userId, name });
}

export async function syncRenamePlaylist(playlistId: string, name: string): Promise<void> {
  await (rawDb.from("user_playlists") as unknown as {
    update: (row: { name: string }) => { eq: (c: string, v: string) => Promise<unknown> };
  })
    .update({ name })
    .eq("id", playlistId);
}

export async function syncDeletePlaylist(playlistId: string): Promise<void> {
  await (rawDb.from("user_playlists") as unknown as {
    delete: () => { eq: (c: string, v: string) => Promise<unknown> };
  })
    .delete()
    .eq("id", playlistId);
}

export async function syncAddPlaylistTrack(
  playlistId: string,
  trackId: string,
  position: number
): Promise<void> {
  await (rawDb.from("user_playlist_tracks") as unknown as {
    upsert: (
      row: { playlist_id: string; track_id: string; position: number },
      opts: { onConflict: string }
    ) => Promise<unknown>;
  }).upsert(
    { playlist_id: playlistId, track_id: trackId, position },
    { onConflict: "playlist_id,track_id" }
  );
}

export async function syncRemovePlaylistTrack(
  playlistId: string,
  trackId: string
): Promise<void> {
  await (rawDb.from("user_playlist_tracks") as unknown as {
    delete: () => {
      eq: (c: string, v: string) => { eq: (c2: string, v2: string) => Promise<unknown> };
    };
  })
    .delete()
    .eq("playlist_id", playlistId)
    .eq("track_id", trackId);
}
