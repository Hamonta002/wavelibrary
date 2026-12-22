import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, isOwnedStoragePath, jsonResponse, UUID_PATTERN } from "../_shared/http.ts";

const PREVIEW_TTL_SECONDS = 60 * 60; // 1 hour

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
    console.error("[get-track-preview-url] Missing Supabase environment variables.");
    return jsonResponse({ error: "Audio service is temporarily unavailable." }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1-4. Verify track exists, is published & rights-confirmed, and read preview path.
  const { data: track, error: lookupError } = await supabase
    .from("tracks")
    .select("id,status,rights_confirmed,preview_audio_path")
    .eq("id", rawId)
    .maybeSingle();

  if (lookupError) {
    console.error("[get-track-preview-url] Lookup failed:", lookupError);
    return jsonResponse({ error: "Unable to load this track right now." }, 500);
  }
  if (!track) {
    return jsonResponse({ error: "Track not found." }, 404);
  }
  if (track.status !== "published" || track.rights_confirmed !== true) {
    return jsonResponse({ error: "This track is not available for public streaming." }, 403);
  }
  if (
    !track.preview_audio_path ||
    !isOwnedStoragePath(track.id, track.preview_audio_path)
  ) {
    return jsonResponse({ error: "Preview audio is not available for this track." }, 404);
  }

  // 5. Generate short-lived signed URL for the private preview bucket.
  const { data: signed, error: signError } = await supabase.storage
    .from("track-previews")
    .createSignedUrl(track.preview_audio_path, PREVIEW_TTL_SECONDS);

  if (signError || !signed?.signedUrl) {
    console.error("[get-track-preview-url] Signing failed:", signError);
    return jsonResponse({ error: "Could not prepare audio preview. Please try again." }, 500);
  }

  // Record play count only after successful authorization and signing.
  const { error: countError } = await supabase.rpc("record_track_event", {
    _track_id: track.id,
    _kind: "play",
  });
  if (countError) {
    console.error("[get-track-preview-url] Could not record play event:", countError);
  }

  // 6. Return only the temporary signed URL (never expose storage paths).
  return jsonResponse({ url: signed.signedUrl, expiresIn: PREVIEW_TTL_SECONDS });
});
