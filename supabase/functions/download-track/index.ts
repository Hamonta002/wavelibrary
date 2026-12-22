import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, isOwnedStoragePath, jsonResponse, UUID_PATTERN } from "../_shared/http.ts";

const DOWNLOAD_TTL_SECONDS = 60 * 2; // 2 minutes

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid request body." }, 400);
  }

  const rawId =
    body && typeof body === "object"
      ? ("trackId" in body ? body.trackId : "id" in body ? body.id : null)
      : null;

  if (typeof rawId !== "string" || !UUID_PATTERN.test(rawId)) {
    return jsonResponse({ error: "A valid track ID is required." }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("[download-track] Missing Supabase environment variables.");
    return jsonResponse({ error: "Download service is temporarily unavailable." }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1-4. Verify track exists, is published, rights-confirmed, and download is permitted.
  const { data: track, error: lookupError } = await supabase
    .from("tracks")
    .select("id,slug,status,rights_confirmed,license_name,original_audio_path")
    .eq("id", rawId)
    .maybeSingle();

  if (lookupError) {
    console.error("[download-track] Lookup failed:", lookupError);
    return jsonResponse({ error: "Unable to verify this track right now." }, 500);
  }
  if (!track) {
    return jsonResponse({ error: "Track not found." }, 404);
  }
  if (track.status !== "published") {
    return jsonResponse({ error: "This track is not published." }, 403);
  }
  if (track.rights_confirmed !== true) {
    return jsonResponse({ error: "Distribution rights are not confirmed for this track." }, 403);
  }
  if (!track.license_name || !track.license_name.trim()) {
    return jsonResponse({ error: "Downloads are not permitted without license terms." }, 403);
  }
  if (
    !track.original_audio_path ||
    !isOwnedStoragePath(track.id, track.original_audio_path)
  ) {
    return jsonResponse({ error: "Download file is not available for this track." }, 404);
  }
  if (track.original_audio_path.startsWith("r2:")) {
    return jsonResponse(
      { code: "USE_WORKER_R2", error: "Download served via Cloudflare Worker R2." },
      404
    );
  }

  const ext = track.original_audio_path.includes(".")
    ? track.original_audio_path.slice(track.original_audio_path.lastIndexOf("."))
    : "";
  const filename = `${track.slug}${ext}`;

  // 5. Generate temporary signed URL for the private original download bucket.
  const { data: signed, error: signError } = await supabase.storage
    .from("track-downloads")
    .createSignedUrl(track.original_audio_path, DOWNLOAD_TTL_SECONDS, { download: filename });

  if (signError || !signed?.signedUrl) {
    console.error("[download-track] Signing failed:", signError);
    return jsonResponse({ error: "Could not prepare download link. Please try again." }, 500);
  }

  // 6. Increment download count after successful authorization & signing.
  const { error: countError } = await supabase.rpc("record_track_event", {
    _track_id: track.id,
    _kind: "download",
  });
  if (countError) {
    console.error("[download-track] Could not record download event:", countError);
  }

  // 7. Return temporary download URL (never expose storage paths).
  return jsonResponse({ url: signed.signedUrl, filename, expiresIn: DOWNLOAD_TTL_SECONDS });
});
