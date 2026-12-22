import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { filterTracks, type TrackFilters } from "./filter-tracks";
import {
  isR2Path,
  signR2AudioUrl,
  stripR2Prefix,
} from "./r2.server";
import { PUBLIC_TRACK_COLUMNS, rowToTrack, type PublicTrackRow } from "./track-mapping";
import type { Track } from "./types";

const COVER_TTL = 60 * 60 * 12;
const PREVIEW_TTL = 60 * 60;
const DOWNLOAD_TTL = 60 * 2;

function isOwnedStoragePath(trackId: string, path: string): boolean {
  const normalized = stripR2Prefix(path);
  if (!normalized || normalized.includes("..")) return false;
  const parts = normalized.split("/");
  // Admin uploads: <trackId>/<file>
  if (parts.length === 2 && parts[0] === trackId) return true;
  // Musician submissions: submissions/<userId>/<trackId>/<file>
  if (parts.length === 4 && parts[0] === "submissions" && parts[2] === trackId) return true;
  return false;
}

/** Reads public Supabase config from server or Vite env (never private/secret keys). */
function readPublicSupabaseConfig(): { url: string; key: string } {
  const url =
    process.env["SUPABASE_URL"] ??
    process.env["VITE_SUPABASE_URL"] ??
    (typeof import.meta !== "undefined" && import.meta.env
      ? (import.meta.env["VITE_SUPABASE_URL"] as string | undefined)
      : undefined);
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ??
    process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
    (typeof import.meta !== "undefined" && import.meta.env
      ? (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined)
      : undefined);
  if (!url || !key) {
    throw new Error("Backend is not configured. Check SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.");
  }
  return { url, key };
}

function hasServiceRoleKey(): boolean {
  return Boolean(process.env["SUPABASE_URL"] && process.env["SUPABASE_SERVICE_ROLE_KEY"]);
}

/** Visitor-level client: row level security only lets it see published tracks. */
function publicClient(bearerToken?: string): SupabaseClient<Database> {
  const { url, key } = readPublicSupabaseConfig();
  const headers: Record<string, string> = {};
  if (bearerToken) headers["Authorization"] = `Bearer ${bearerToken}`;
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      headers,
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

/**
 * Resolves a storage-signing client ONLY after a visitor-level published + rights-confirmed read:
 * - Uses `supabaseAdmin` when SUPABASE_SERVICE_ROLE_KEY is configured in server env.
 * - In local environments without SUPABASE_SERVICE_ROLE_KEY, allows a signed-in admin to sign
 *   with their own RLS-scoped JWT after confirming `is_admin()` (never grants extra access to visitors).
 */
async function resolveSigningClient(
  callerToken?: string
): Promise<{ client: SupabaseClient<Database>; isServiceRole: boolean } | null> {
  if (hasServiceRoleKey()) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return { client: supabaseAdmin, isServiceRole: true };
  }
  if (!callerToken || callerToken.split(".").length !== 3) {
    return null;
  }
  try {
    const callerClient = publicClient(callerToken);
    const { data: isAdmin, error } = await callerClient.rpc("is_admin");
    if (!error && isAdmin === true) {
      return { client: callerClient, isServiceRole: false };
    }
  } catch {
    // Fall through cleanly if token check fails.
  }
  return null;
}

async function hydrateRowsWithCovers(
  rows: PublicTrackRow[],
  callerToken?: string
): Promise<Track[]> {
  const paths = rows.flatMap((r) => (r.cover_image_path ? [r.cover_image_path] : []));
  const covers = new Map<string, string>();
  if (paths.length > 0) {
    try {
      const signer = await resolveSigningClient(callerToken);
      if (signer) {
        const { data: signed, error: signError } = await signer.client.storage
          .from("track-covers")
          .createSignedUrls(paths, COVER_TTL);
        if (signError) {
          console.error("[tracks] could not sign covers", signError);
        } else {
          for (const s of signed ?? []) {
            if (s.path && s.signedUrl) covers.set(s.path, s.signedUrl);
          }
        }
      }
    } catch (coverError) {
      // Do not crash the entire public library if cover signing is unavailable.
      console.error(
        "[tracks] cover signing unavailable, using category artwork fallback",
        coverError
      );
    }
  }
  return rows.map((r) =>
    rowToTrack(r, r.cover_image_path ? covers.get(r.cover_image_path) : undefined)
  );
}

/** All published and rights-confirmed tracks from Supabase. */
export async function listPublishedTracks(callerToken?: string): Promise<Track[]> {
  try {
    const { data, error } = await publicClient()
      .from("tracks")
      .select(PUBLIC_TRACK_COLUMNS)
      .eq("status", "published")
      .eq("rights_confirmed", true)
      .order("published_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    return hydrateRowsWithCovers(data, callerToken);
  } catch (e) {
    console.error("[tracks] could not load published tracks", e);
    // An outage is not an empty library: never replace real music with demos on failure.
    const detail = e instanceof Error && e.message ? ` (${e.message.slice(0, 140)})` : "";
    throw new Error(`The music library could not be loaded. Please try again.${detail}`);
  }
}

/** Real Supabase-backed search and filtering over published & rights-confirmed tracks. */
export async function searchPublishedTracks(
  filters: TrackFilters,
  callerToken?: string
): Promise<Track[]> {
  try {
    let query = publicClient()
      .from("tracks")
      .select(PUBLIC_TRACK_COLUMNS)
      .eq("status", "published")
      .eq("rights_confirmed", true);

    if (filters.mood) {
      const escapedMood = filters.mood.trim().replace(/[\\%_]/g, "\\$&");
      query = query.ilike("mood", escapedMood);
    }
    if (filters.source === "ai") {
      query = query.or("is_ai_generated.eq.true,content_source.eq.ai_generated");
    } else if (filters.source === "original") {
      query = query.eq("is_ai_generated", false).eq("content_source", "original");
    } else if (filters.source === "licensed") {
      query = query.eq("is_ai_generated", false).eq("content_source", "licensed");
    }

    if (filters.duration === "short") {
      query = query.lt("duration_seconds", 180);
    } else if (filters.duration === "medium") {
      query = query.gte("duration_seconds", 180).lte("duration_seconds", 240);
    } else if (filters.duration === "long") {
      query = query.gt("duration_seconds", 240);
    }

    if (filters.sort === "popular") {
      query = query.order("play_count", { ascending: false });
    } else if (filters.sort === "downloaded") {
      query = query.order("download_count", { ascending: false });
    } else if (filters.sort === "az") {
      query = query.order("title", { ascending: true });
    } else {
      query = query.order("published_at", { ascending: false });
    }

    const { data, error } = await query.limit(1000);
    if (error) throw error;
    const tracks = await hydrateRowsWithCovers(data, callerToken);
    // Apply exact category slug match, multi-word relevance scoring, and substring
    // matching across title, artist, genre, mood, instruments, tags, and description.
    return filterTracks(tracks, filters);
  } catch (e) {
    console.error("[tracks] could not search published tracks", e);
    const detail = e instanceof Error && e.message ? ` (${e.message.slice(0, 140)})` : "";
    throw new Error(`Search could not be completed. Please try again.${detail}`);
  }
}

/** Issues a short-lived link to a published, rights-confirmed track's file. Drafts and archived tracks never receive a link. */
export async function signTrackFile(
  id: string,
  kind: "preview" | "download",
  callerToken?: string
): Promise<{ url: string | null }> {
  const { data: row, error } = await publicClient()
    .from("tracks")
    .select("id,slug,license_name,preview_audio_path,original_audio_path")
    .eq("id", id)
    .eq("status", "published")
    .eq("rights_confirmed", true)
    .maybeSingle();

  if (error) console.error("[tracks] lookup failed", error);
  if (!row) return { url: null };
  if (kind === "download" && !row.license_name?.trim()) return { url: null };

  // Stream from explicit preview clip when present; otherwise stream the single original file directly.
  const path =
    kind === "preview"
      ? (row.preview_audio_path ?? row.original_audio_path)
      : row.original_audio_path;
  if (!path || !isOwnedStoragePath(row.id, path)) return { url: null };

  const cleanPath = stripR2Prefix(path);
  const ext = cleanPath.includes(".") ? cleanPath.slice(cleanPath.lastIndexOf(".")) : "";

  if (isR2Path(path)) {
    const signedUrl = await signR2AudioUrl({
      key: cleanPath,
      mode: kind === "preview" ? "stream" : "download",
      filename: `${row.slug}${ext}`,
      ttlSeconds: kind === "preview" ? PREVIEW_TTL : DOWNLOAD_TTL,
    });
    if (!signedUrl) {
      throw new Error("R2_SIGNING_SECRET is not configured on the Cloudflare Worker.");
    }

    // Record play/download count when SUPABASE_SERVICE_ROLE_KEY is available on the Worker.
    if (hasServiceRoleKey()) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error: countError } = await supabaseAdmin.rpc("record_track_event", {
          _track_id: id,
          _kind: kind === "preview" ? "play" : "download",
        });
        if (countError) console.error("[tracks] could not record event", countError);
      } catch (countErr) {
        console.error("[tracks] event RPC error", countErr);
      }
    }

    return { url: signedUrl };
  }

  const signer = await resolveSigningClient(callerToken);
  if (!signer) {
    throw new Error(
      "Audio signing requires SUPABASE_SERVICE_ROLE_KEY on the server (or deployed Supabase Edge Functions)."
    );
  }

  const supabaseBucket =
    kind === "preview" && row.preview_audio_path ? "track-previews" : "track-downloads";
  const { data, error: signError } =
    kind === "preview"
      ? await signer.client.storage.from(supabaseBucket).createSignedUrl(cleanPath, PREVIEW_TTL)
      : await signer.client.storage
          .from("track-downloads")
          .createSignedUrl(cleanPath, DOWNLOAD_TTL, { download: `${row.slug}${ext}` });

  if (signError || !data?.signedUrl) {
    console.error("[tracks] could not sign file", signError);
    return { url: null };
  }

  // Only service_role is granted execute on record_track_event.
  if (signer.isServiceRole) {
    try {
      const { error: countError } = await signer.client.rpc("record_track_event", {
        _track_id: id,
        _kind: kind === "preview" ? "play" : "download",
      });
      if (countError) console.error("[tracks] could not record event", countError);
    } catch (countErr) {
      console.error("[tracks] event RPC error", countErr);
    }
  }

  return { url: data.signedUrl };
}
