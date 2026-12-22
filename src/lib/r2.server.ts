import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const R2_PREFIX = "r2:";
export const R2_FREE_QUOTA_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB Cloudflare R2 free allowance
const MAX_R2_AUDIO_BYTES = 50 * 1024 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_KEY_RE = /^[a-zA-Z0-9._/-]+$/;
const WORKER_ENV_SLOT = "__wavelibraryWorkerEnv";

export interface R2HttpMetadata {
  contentType?: string;
  contentDisposition?: string;
  cacheControl?: string;
}

export interface R2ObjectLike {
  key: string;
  size: number;
  etag?: string;
  httpEtag?: string;
  httpMetadata?: R2HttpMetadata;
  body?: ReadableStream<Uint8Array>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2BucketLike {
  head(key: string): Promise<R2ObjectLike | null>;
  get(
    key: string,
    options?: { range?: { offset?: number; length?: number; suffix?: number } }
  ): Promise<R2ObjectLike | null>;
  put(
    key: string,
    value: ReadableStream<Uint8Array> | ArrayBuffer | ArrayBufferView | Blob | string,
    options?: { httpMetadata?: R2HttpMetadata }
  ): Promise<R2ObjectLike | null>;
  delete(keys: string | string[]): Promise<void>;
  list(options?: { prefix?: string; cursor?: string; limit?: number }): Promise<{
    objects: R2ObjectLike[];
    truncated: boolean;
    cursor?: string;
  }>;
}

type WorkerEnv = Record<string, unknown>;

export function setWorkerEnv(env: unknown): void {
  if (env && typeof env === "object") {
    (globalThis as Record<string, unknown>)[WORKER_ENV_SLOT] = env;
  }
}

function getWorkerEnv(override?: unknown): WorkerEnv | undefined {
  if (override && typeof override === "object") {
    const obj = override as WorkerEnv;
    if (Object.keys(obj).length > 0) return obj;
  }
  const g = globalThis as Record<string, unknown>;
  const nitroEnv = g["__env__"];
  if (nitroEnv && typeof nitroEnv === "object") return nitroEnv as WorkerEnv;
  const saved = g[WORKER_ENV_SLOT];
  if (saved && typeof saved === "object") return saved as WorkerEnv;
  return undefined;
}

/**
 * Resolves Cloudflare Worker bindings across both direct Worker fetch(req, env, ctx)
 * and Nitro's cloudflare-module wrapper (which sets `globalThis.__env__` and `req.runtime.cloudflare.env`).
 */
export function resolveRequestWorkerEnv(request: Request, envOverride?: unknown): unknown {
  if (envOverride && typeof envOverride === "object") return envOverride;
  const cfEnv = (request as unknown as { runtime?: { cloudflare?: { env?: unknown } } })?.runtime
    ?.cloudflare?.env;
  if (cfEnv && typeof cfEnv === "object") return cfEnv;
  return getWorkerEnv();
}

function isR2BucketLike(value: unknown): value is R2BucketLike {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate["get"] === "function" &&
    typeof candidate["put"] === "function" &&
    typeof candidate["head"] === "function" &&
    typeof candidate["delete"] === "function" &&
    typeof candidate["list"] === "function"
  );
}

export function getR2Bucket(envOverride?: unknown): R2BucketLike | null {
  const env = getWorkerEnv(envOverride);
  const bucket = env?.["AUDIO_BUCKET"];
  return isR2BucketLike(bucket) ? bucket : null;
}

export function getR2SigningSecret(envOverride?: unknown): string | null {
  const env = getWorkerEnv(envOverride);
  const fromEnv = env?.["R2_SIGNING_SECRET"];
  if (typeof fromEnv === "string" && fromEnv.trim().length >= 16) {
    return fromEnv.trim();
  }
  const fromProcess =
    typeof process !== "undefined" ? process.env["R2_SIGNING_SECRET"] : undefined;
  if (typeof fromProcess === "string" && fromProcess.trim().length >= 16) {
    return fromProcess.trim();
  }
  return null;
}

export function isR2Path(path: string | null | undefined): boolean {
  return Boolean(path && path.startsWith(R2_PREFIX));
}

export function stripR2Prefix(path: string): string {
  return path.startsWith(R2_PREFIX) ? path.slice(R2_PREFIX.length) : path;
}

export function toR2Path(key: string): string {
  return key.startsWith(R2_PREFIX) ? key : `${R2_PREFIX}${key}`;
}

export function isValidR2AudioKey(key: string): boolean {
  if (!key || key.length > 500 || key.startsWith("/") || key.includes("..") || key.includes("\\")) {
    return false;
  }
  if (!SAFE_KEY_RE.test(key)) return false;
  const lower = key.toLowerCase();
  if (!lower.endsWith(".mp3") && !lower.endsWith(".wav")) return false;

  const parts = key.split("/");
  // Admin upload: <trackId>/<filename>
  if (parts.length === 2 && UUID_RE.test(parts[0] ?? "") && Boolean(parts[1])) {
    return true;
  }
  // Musician submission: submissions/<userId>/<trackId>/<filename>
  if (
    parts.length === 4 &&
    parts[0] === "submissions" &&
    UUID_RE.test(parts[1] ?? "") &&
    UUID_RE.test(parts[2] ?? "") &&
    Boolean(parts[3])
  ) {
    return true;
  }
  return false;
}

function readSupabasePublicEnv(envOverride?: unknown): { url: string; key: string } | null {
  const env = getWorkerEnv(envOverride);
  const url =
    (typeof env?.["SUPABASE_URL"] === "string" ? (env["SUPABASE_URL"] as string) : undefined) ??
    (typeof process !== "undefined" ? process.env["SUPABASE_URL"] : undefined) ??
    (typeof process !== "undefined" ? process.env["VITE_SUPABASE_URL"] : undefined);
  const key =
    (typeof env?.["SUPABASE_PUBLISHABLE_KEY"] === "string"
      ? (env["SUPABASE_PUBLISHABLE_KEY"] as string)
      : undefined) ??
    (typeof process !== "undefined" ? process.env["SUPABASE_PUBLISHABLE_KEY"] : undefined) ??
    (typeof process !== "undefined" ? process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] : undefined);
  if (!url || !key) return null;
  return { url, key };
}

function inferAudioContentType(key: string, stored?: string): string {
  if (stored && (stored.startsWith("audio/") || stored === "application/octet-stream")) {
    if (stored.startsWith("audio/")) return stored;
  }
  return key.toLowerCase().endsWith(".wav") ? "audio/wav" : "audio/mpeg";
}

function normalizeAudioMime(raw: string, key: string): string | null {
  const lower = raw.trim().toLowerCase().split(";")[0]?.trim() ?? "";
  if (lower === "audio/mpeg" || lower === "audio/mp3") return "audio/mpeg";
  if (
    lower === "audio/wav" ||
    lower === "audio/x-wav" ||
    lower === "audio/wave" ||
    lower === "audio/vnd.wave"
  ) {
    return "audio/wav";
  }
  if (!lower) {
    if (key.toLowerCase().endsWith(".mp3")) return "audio/mpeg";
    if (key.toLowerCase().endsWith(".wav")) return "audio/wav";
  }
  return null;
}

function sanitizeDownloadFilename(name: string, fallbackKey: string): string {
  const fallbackExt = fallbackKey.toLowerCase().endsWith(".wav") ? ".wav" : ".mp3";
  const cleaned = name
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 140);
  if (!cleaned) return `track${fallbackExt}`;
  return cleaned;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function computeSignature(
  secret: string,
  key: string,
  exp: number,
  mode: "stream" | "download",
  name: string
): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const payload = `${key}\n${exp}\n${mode}\n${name}`;
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(payload));
  return bytesToBase64Url(new Uint8Array(sig));
}

export async function signR2AudioUrl({
  key,
  mode,
  filename,
  ttlSeconds,
  env,
}: {
  key: string;
  mode: "stream" | "download";
  filename?: string;
  ttlSeconds: number;
  env?: unknown;
}): Promise<string | null> {
  const secret = getR2SigningSecret(env);
  if (!secret || !isValidR2AudioKey(key)) return null;

  const exp = Math.floor(Date.now() / 1000) + Math.max(30, Math.floor(ttlSeconds));
  const safeName = mode === "download" ? sanitizeDownloadFilename(filename ?? "", key) : "";
  const sig = await computeSignature(secret, key, exp, mode, safeName);

  const params = new URLSearchParams({
    key,
    exp: String(exp),
    mode,
    sig,
  });
  if (safeName) params.set("name", safeName);
  return `/api/audio?${params.toString()}`;
}

function parseByteRange(
  header: string,
  totalSize: number
): { start: number; end: number } | "unsatisfiable" | null {
  if (!header.toLowerCase().startsWith("bytes=")) return null;
  const spec = header.slice(6).split(",")[0]?.trim() ?? "";
  const match = /^(\d*)-(\d*)$/.exec(spec);
  if (!match) return "unsatisfiable";
  const startStr = match[1] ?? "";
  const endStr = match[2] ?? "";
  if (!startStr && !endStr) return "unsatisfiable";
  if (totalSize <= 0) return "unsatisfiable";

  if (!startStr) {
    const suffix = Number(endStr);
    if (!Number.isFinite(suffix) || suffix <= 0) return "unsatisfiable";
    const start = Math.max(0, totalSize - suffix);
    return { start, end: totalSize - 1 };
  }

  const start = Number(startStr);
  if (!Number.isFinite(start) || start < 0 || start >= totalSize) return "unsatisfiable";

  if (!endStr) {
    return { start, end: totalSize - 1 };
  }

  const end = Number(endStr);
  if (!Number.isFinite(end) || end < start) return "unsatisfiable";
  return { start, end: Math.min(end, totalSize - 1) };
}

function jsonError(message: string, status: number, code?: string): Response {
  return new Response(JSON.stringify(code ? { error: message, code } : { error: message }), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function baseAudioHeaders({
  contentType,
  contentLength,
  mode,
  filename,
  key,
  etag,
}: {
  contentType: string;
  contentLength: number;
  mode: "stream" | "download";
  filename: string;
  key: string;
  etag?: string;
}): Headers {
  const headers = new Headers({
    "Content-Type": contentType,
    "Content-Length": String(contentLength),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=60",
    "X-Content-Type-Options": "nosniff",
  });
  if (etag) headers.set("ETag", etag);
  if (mode === "download") {
    const safeName = sanitizeDownloadFilename(filename, key);
    headers.set("Content-Disposition", `attachment; filename="${safeName}"`);
  }
  return headers;
}

export async function handleR2AudioRequest(request: Request, env?: unknown): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonError("Method not allowed.", 405);
  }

  const url = new URL(request.url);
  const key = url.searchParams.get("key") ?? "";
  const expRaw = url.searchParams.get("exp") ?? "";
  const modeRaw = url.searchParams.get("mode") ?? "stream";
  const name = url.searchParams.get("name") ?? "";
  const sig = url.searchParams.get("sig") ?? "";

  if (!isValidR2AudioKey(key)) {
    return jsonError("Invalid audio key.", 400);
  }
  if (modeRaw !== "stream" && modeRaw !== "download") {
    return jsonError("Invalid audio mode.", 400);
  }
  const exp = Number(expRaw);
  if (!Number.isInteger(exp) || exp <= 0) {
    return jsonError("Invalid link expiry.", 400);
  }
  if (exp < Math.floor(Date.now() / 1000)) {
    return jsonError("This audio link has expired. Press play or download again.", 403);
  }

  const secret = getR2SigningSecret(env);
  if (!secret) {
    return jsonError(
      "R2_SIGNING_SECRET is not configured in Cloudflare Workers secrets.",
      503,
      "R2_NOT_CONFIGURED"
    );
  }

  const safeName = modeRaw === "download" ? sanitizeDownloadFilename(name, key) : "";
  const expectedSig = await computeSignature(secret, key, exp, modeRaw, safeName);
  if (!sig || !timingSafeEqual(sig, expectedSig)) {
    return jsonError("Invalid or tampered audio signature.", 403);
  }

  const bucket = getR2Bucket(env);
  if (!bucket) {
    return jsonError(
      "Cloudflare R2 storage (AUDIO_BUCKET) is not bound to this Worker.",
      503,
      "R2_NOT_CONFIGURED"
    );
  }

  try {
    const rangeHeader = request.headers.get("range");

    if (request.method === "HEAD") {
      const head = await bucket.head(key);
      if (!head) return jsonError("Audio file not found.", 404);
      const headers = baseAudioHeaders({
        contentType: inferAudioContentType(key, head.httpMetadata?.contentType),
        contentLength: head.size,
        mode: modeRaw,
        filename: safeName,
        key,
        ...(head.httpEtag ? { etag: head.httpEtag } : {}),
      });
      return new Response(null, { status: 200, headers });
    }

    if (rangeHeader) {
      const head = await bucket.head(key);
      if (!head) return jsonError("Audio file not found.", 404);
      const parsed = parseByteRange(rangeHeader, head.size);
      if (parsed === "unsatisfiable") {
        return new Response(null, {
          status: 416,
          headers: {
            "Content-Range": `bytes */${head.size}`,
            "Accept-Ranges": "bytes",
          },
        });
      }
      if (parsed) {
        const length = parsed.end - parsed.start + 1;
        const partial = await bucket.get(key, {
          range: { offset: parsed.start, length },
        });
        if (!partial || !partial.body) return jsonError("Audio file not found.", 404);
        const headers = baseAudioHeaders({
          contentType: inferAudioContentType(key, head.httpMetadata?.contentType),
          contentLength: length,
          mode: modeRaw,
          filename: safeName,
          key,
          ...(head.httpEtag ? { etag: head.httpEtag } : {}),
        });
        headers.set("Content-Range", `bytes ${parsed.start}-${parsed.end}/${head.size}`);
        return new Response(partial.body, { status: 206, headers });
      }
    }

    const obj = await bucket.get(key);
    if (!obj || !obj.body) return jsonError("Audio file not found.", 404);
    const headers = baseAudioHeaders({
      contentType: inferAudioContentType(key, obj.httpMetadata?.contentType),
      contentLength: obj.size,
      mode: modeRaw,
      filename: safeName,
      key,
      ...(obj.httpEtag ? { etag: obj.httpEtag } : {}),
    });
    return new Response(obj.body, { status: 200, headers });
  } catch (err) {
    console.error("[r2] failed to serve audio", err);
    return jsonError("Could not stream audio right now. Please try again.", 500);
  }
}

async function authorizeR2Mutation(
  request: Request,
  key: string,
  env?: unknown
): Promise<{ ok: true; userId: string; isAdmin: boolean } | { ok: false; response: Response }> {
  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return { ok: false, response: jsonError("Sign in required to manage audio files.", 401) };
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.split(".").length !== 3) {
    return { ok: false, response: jsonError("Invalid session token.", 401) };
  }

  const supabaseCfg = readSupabasePublicEnv(env);
  if (!supabaseCfg) {
    return { ok: false, response: jsonError("Supabase is not configured on the server.", 500) };
  }

  const supabase = createClient<Database>(supabaseCfg.url, supabaseCfg.key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (
          supabaseCfg.key.startsWith("sb_") &&
          h.get("Authorization") === `Bearer ${supabaseCfg.key}`
        ) {
          h.delete("Authorization");
        }
        h.set("apikey", supabaseCfg.key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
  const userId = claimsData?.claims?.sub;
  if (claimsError || !userId) {
    return { ok: false, response: jsonError("Session expired. Please sign in again.", 401) };
  }

  let isAdmin = false;
  try {
    const { data: adminFlag, error: adminErr } = await supabase.rpc("is_admin");
    isAdmin = !adminErr && adminFlag === true;
  } catch {
    isAdmin = false;
  }

  const parts = key.split("/");
  if (!isAdmin) {
    if (parts.length !== 4 || parts[0] !== "submissions" || parts[1] !== userId) {
      return {
        ok: false,
        response: jsonError("You can only upload or delete audio in your own folder.", 403),
      };
    }
  }

  return { ok: true, userId, isAdmin };
}

export async function handleR2UploadRequest(request: Request, env?: unknown): Promise<Response> {
  if (request.method === "DELETE") {
    return handleR2DeleteRequest(request, env);
  }
  if (request.method !== "PUT") {
    return jsonError("Method not allowed.", 405);
  }

  const url = new URL(request.url);
  const key = url.searchParams.get("key") ?? "";
  if (!isValidR2AudioKey(key)) {
    return jsonError("Invalid audio storage key.", 400);
  }

  const auth = await authorizeR2Mutation(request, key, env);
  if (!auth.ok) return auth.response;

  const bucket = getR2Bucket(env);
  const secret = getR2SigningSecret(env);
  if (!bucket || !secret) {
    return jsonError(
      !bucket
        ? "Cloudflare R2 storage (AUDIO_BUCKET) is not bound yet."
        : "R2_SIGNING_SECRET is not configured yet.",
      503,
      "R2_NOT_CONFIGURED"
    );
  }

  const requestedMime =
    url.searchParams.get("contentType") ?? request.headers.get("content-type") ?? "";
  const contentType = normalizeAudioMime(requestedMime, key);
  if (!contentType) {
    return jsonError("Only MP3 and WAV audio files are accepted.", 400);
  }

  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader !== null) {
    const parsedLen = Number(lengthHeader);
    if (!Number.isFinite(parsedLen) || parsedLen <= 0) {
      return jsonError("The uploaded audio file is empty.", 400);
    }
    if (parsedLen > MAX_R2_AUDIO_BYTES) {
      return jsonError("Audio file exceeds the 50 MB limit.", 413);
    }
  }

  try {
    let bodyToPut: ReadableStream<Uint8Array> | ArrayBuffer;
    let byteLength = 0;

    if (lengthHeader !== null && request.body) {
      byteLength = Number(lengthHeader);
      bodyToPut = request.body;
    } else {
      const buf = await request.arrayBuffer();
      if (buf.byteLength <= 0) {
        return jsonError("The uploaded audio file is empty.", 400);
      }
      if (buf.byteLength > MAX_R2_AUDIO_BYTES) {
        return jsonError("Audio file exceeds the 50 MB limit.", 413);
      }
      byteLength = buf.byteLength;
      bodyToPut = buf;
    }

    await bucket.put(key, bodyToPut, {
      httpMetadata: {
        contentType,
        cacheControl: "private, max-age=3600",
      },
    });

    return new Response(
      JSON.stringify({ path: toR2Path(key), key, size: byteLength, contentType }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    console.error("[r2] upload failed", err);
    return jsonError("Could not upload audio to Cloudflare R2. Please try again.", 500);
  }
}

export async function handleR2DeleteRequest(request: Request, env?: unknown): Promise<Response> {
  if (request.method !== "DELETE") {
    return jsonError("Method not allowed.", 405);
  }

  const url = new URL(request.url);
  const rawKey = url.searchParams.get("key") ?? "";
  const key = stripR2Prefix(rawKey);
  if (!isValidR2AudioKey(key)) {
    return jsonError("Invalid audio storage key.", 400);
  }

  const auth = await authorizeR2Mutation(request, key, env);
  if (!auth.ok) return auth.response;

  const bucket = getR2Bucket(env);
  if (!bucket) {
    return jsonError("Cloudflare R2 storage (AUDIO_BUCKET) is not bound.", 503, "R2_NOT_CONFIGURED");
  }

  try {
    await bucket.delete(key);
    return new Response(JSON.stringify({ deleted: true }), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[r2] delete failed", err);
    return jsonError("Could not delete audio file from R2.", 500);
  }
}

export async function getR2BucketUsage(env?: unknown): Promise<{
  configured: boolean;
  signingReady: boolean;
  totalBytes: number;
  totalFiles: number;
  quotaBytes: number;
}> {
  const bucket = getR2Bucket(env);
  const signingReady = Boolean(getR2SigningSecret(env));
  if (!bucket) {
    return {
      configured: false,
      signingReady,
      totalBytes: 0,
      totalFiles: 0,
      quotaBytes: R2_FREE_QUOTA_BYTES,
    };
  }

  let totalBytes = 0;
  let totalFiles = 0;
  let cursor: string | undefined;
  let pages = 0;

  try {
    do {
      const result = await bucket.list({ limit: 1000, ...(cursor ? { cursor } : {}) });
      for (const obj of result.objects) {
        totalFiles += 1;
        totalBytes += Number(obj.size) || 0;
      }
      cursor = result.truncated ? result.cursor : undefined;
      pages += 1;
    } while (cursor && pages < 20);
  } catch (err) {
    console.error("[r2] usage list failed", err);
  }

  return {
    configured: true,
    signingReady,
    totalBytes,
    totalFiles,
    quotaBytes: R2_FREE_QUOTA_BYTES,
  };
}
