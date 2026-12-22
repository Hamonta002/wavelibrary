export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isOwnedStoragePath(trackId: string, path: string): boolean {
  const normalized = path.startsWith("r2:") ? path.slice(3) : path;
  if (!normalized || normalized.includes("..")) return false;
  const parts = normalized.split("/");
  // Admin uploads: <trackId>/<file>
  if (parts.length === 2 && parts[0] === trackId) return true;
  // Musician submissions: submissions/<userId>/<trackId>/<file>
  if (parts.length === 4 && parts[0] === "submissions" && parts[2] === trackId) return true;
  return false;
}
