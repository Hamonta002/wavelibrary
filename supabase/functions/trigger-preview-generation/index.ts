import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse, UUID_PATTERN } from "../_shared/http.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

  const authHeader = req.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return jsonResponse({ error: "Administrator sign-in required." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const workerUrl = Deno.env.get("PREVIEW_WORKER_URL");
  const workerSecret = Deno.env.get("PREVIEW_WORKER_SECRET");

  if (!supabaseUrl || !publishableKey) {
    return jsonResponse({ error: "Supabase environment is not configured." }, 500);
  }
  if (!workerUrl || !workerSecret) {
    return jsonResponse(
      { error: "PREVIEW_WORKER_URL / PREVIEW_WORKER_SECRET are not configured yet." },
      503
    );
  }

  // Verify caller is an administrator via RLS client.
  const userClient = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: isAdmin, error: roleError } = await userClient.rpc("is_admin");
  if (roleError || isAdmin !== true) {
    return jsonResponse({ error: "Administrator access required." }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: "Invalid request body." }, 400);
  }

  const trackId = body.trackId;
  if (typeof trackId !== "string" || !UUID_RE_CHECK(trackId)) {
    return jsonResponse({ error: "A valid trackId UUID is required." }, 400);
  }

  try {
    const res = await fetch(`${workerUrl.replace(/\/$/, "")}/generate-preview`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${workerSecret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        trackId,
        startSec: body.startSec ?? 0,
        durationSec: body.durationSec ?? 30,
        fadeInSec: body.fadeInSec ?? 1,
        fadeOutSec: body.fadeOutSec ?? 2,
      }),
    });
    const data = await res.json();
    return jsonResponse(data, res.status);
  } catch (err) {
    console.error("[trigger-preview-generation] worker call failed:", err);
    return jsonResponse({ error: "Preview worker could not be reached." }, 502);
  }
});

function UUID_RE_CHECK(value: string): boolean {
  return UUID_PATTERN.test(value);
}
