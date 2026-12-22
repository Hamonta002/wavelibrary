import { supabase } from "@/integrations/supabase/client";

interface EdgeUrlResponse {
  url?: string;
  filename?: string;
  error?: string;
}

/**
 * Calls a Supabase Edge Function for a temporary signed audio URL.
 * Throws a user-facing error on explicit authorization/not-found rejections (400/403/404/405),
 * and returns `{ fallback: true }` only when the Edge Function itself is unreachable/undeployed.
 */
async function invokeSignedUrlFunction(
  fnName: "get-track-preview-url" | "download-track",
  trackId: string
): Promise<{ url: string; filename?: string } | { fallback: true }> {
  const { data, error } = await supabase.functions.invoke<EdgeUrlResponse>(fnName, {
    body: { trackId },
  });

  if (!error) {
    if (data?.url && typeof data.url === "string") {
      return {
        url: data.url,
        ...(typeof data.filename === "string" ? { filename: data.filename } : {}),
      };
    }
    throw new Error(data?.error || "Audio link is not available for this track.");
  }

  // Inspect HTTP status if this is a FunctionsHttpError.
  const ctx = (error as { context?: Response }).context;
  const status = ctx && typeof ctx.status === "number" ? ctx.status : undefined;

  if (status === 404) {
    // Distinguish a missing Edge Function route (or Worker-R2 handoff) from a missing track JSON response.
    let payload: { error?: string; code?: string } | null = null;
    try {
      payload = (await ctx?.clone().json()) as { error?: string; code?: string };
    } catch {
      return { fallback: true };
    }
    if (
      !payload ||
      payload.code === "NOT_FOUND" ||
      payload.code === "USE_WORKER_R2" ||
      /function not found/i.test(payload.error ?? "")
    ) {
      return { fallback: true };
    }
    if (payload.error) {
      throw new Error(payload.error);
    }
    return { fallback: true };
  }

  if (status && status >= 400 && status < 500) {
    let message = "This track is currently unavailable.";
    try {
      const payload = (await ctx?.clone().json()) as { error?: string };
      if (payload?.error) message = payload.error;
    } catch {
      // Keep default friendly message.
    }
    throw new Error(message);
  }

  // Network/relay/undeployed error: allow caller to fall back to the verified server function.
  return { fallback: true };
}

function shouldFallbackToEdge(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : "";
  return /SUPABASE_SERVICE_ROLE_KEY|Edge Functions/i.test(msg);
}

export async function requestPreviewSignedUrl(
  trackId: string,
  serverFallback: (args: { data: { id: string } }) => Promise<{ url: string | null }>
): Promise<string> {
  // Resolve on the Cloudflare Worker first so R2 tracks stream same-origin in 1 hop.
  try {
    const result = await serverFallback({ data: { id: trackId } });
    if (result.url) return result.url;
  } catch (err) {
    if (!shouldFallbackToEdge(err)) throw err;
  }

  const edge = await invokeSignedUrlFunction("get-track-preview-url", trackId);
  if (!("fallback" in edge)) return edge.url;

  throw new Error("Preview audio is not available for this track right now.");
}

export async function requestDownloadSignedUrl(
  trackId: string,
  serverFallback: (args: { data: { id: string } }) => Promise<{ url: string | null }>
): Promise<{ url: string; filename?: string }> {
  try {
    const result = await serverFallback({ data: { id: trackId } });
    if (result.url) return { url: result.url };
  } catch (err) {
    if (!shouldFallbackToEdge(err)) throw err;
  }

  const edge = await invokeSignedUrlFunction("download-track", trackId);
  if (!("fallback" in edge)) return edge;

  throw new Error("This download is not available right now. Please try again later.");
}
