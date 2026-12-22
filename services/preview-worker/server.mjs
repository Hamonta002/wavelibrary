import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { timingSafeEqual, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const PORT = Number(process.env.PORT || 8080);
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const WORKER_SECRET = process.env.WORKER_SHARED_SECRET;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !WORKER_SECRET) {
  console.error("Missing required env vars: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, WORKER_SHARED_SECRET");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isAuthorized(headerValue) {
  if (!headerValue || !headerValue.startsWith("Bearer ")) return false;
  const provided = Buffer.from(headerValue.slice(7));
  const expected = Buffer.from(WORKER_SECRET);
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

function isOwnedStoragePath(trackId, storagePath) {
  if (typeof storagePath !== "string" || storagePath.includes("..")) return false;
  const parts = storagePath.split("/");
  if (parts.length === 2 && parts[0] === trackId) return true;
  if (parts.length === 4 && parts[0] === "submissions" && parts[2] === trackId) return true;
  return false;
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 64 * 1024) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      if (stderr.length < 4000) stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${stderr.slice(-300)}`));
    });
  });
}

const server = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    return sendJson(res, 200, { ok: true });
  }
  if (req.method !== "POST" || req.url !== "/generate-preview") {
    return sendJson(res, 404, { error: "Not found" });
  }
  if (!isAuthorized(req.headers.authorization)) {
    return sendJson(res, 401, { error: "Unauthorized" });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }

  const trackId = body?.trackId;
  const startSec = Math.max(0, Number(body?.startSec ?? 0) || 0);
  const durationSec = Math.max(5, Math.min(90, Number(body?.durationSec ?? 30) || 30));
  const fadeInSec = Math.max(0, Math.min(10, Number(body?.fadeInSec ?? 1) || 1));
  const fadeOutSec = Math.max(0, Math.min(10, Number(body?.fadeOutSec ?? 2) || 2));

  if (typeof trackId !== "string" || !UUID_RE.test(trackId)) {
    return sendJson(res, 400, { error: "Valid trackId UUID required" });
  }

  const { data: track, error: lookupError } = await supabase
    .from("tracks")
    .select("id,original_audio_path,preview_audio_path,submitted_by")
    .eq("id", trackId)
    .maybeSingle();

  if (lookupError || !track) {
    return sendJson(res, 404, { error: "Track not found" });
  }
  if (!track.original_audio_path || !isOwnedStoragePath(track.id, track.original_audio_path)) {
    return sendJson(res, 400, { error: "Track has no valid original audio file" });
  }

  const dir = await mkdtemp(path.join(tmpdir(), "wl-prev-"));
  const ext = path.extname(track.original_audio_path).toLowerCase() === ".wav" ? ".wav" : ".mp3";
  const inputFile = path.join(dir, `input${ext}`);
  const outputFile = path.join(dir, "preview.mp3");

  try {
    const { data: downloaded, error: dlError } = await supabase.storage
      .from("track-downloads")
      .download(track.original_audio_path);
    if (dlError || !downloaded) {
      throw new Error("Could not download original audio from track-downloads");
    }

    await writeFile(inputFile, Buffer.from(await downloaded.arrayBuffer()));

    const fadeOutStart = Math.max(0, durationSec - fadeOutSec);
    const filter = [
      fadeInSec > 0 ? `afade=t=in:st=0:d=${fadeInSec}` : null,
      fadeOutSec > 0 ? `afade=t=out:st=${fadeOutStart}:d=${fadeOutSec}` : null,
    ]
      .filter(Boolean)
      .join(",");

    const ffmpegArgs = [
      "-y",
      "-ss",
      String(startSec),
      "-t",
      String(durationSec),
      "-i",
      inputFile,
      "-vn",
      "-ac",
      "2",
      "-ar",
      "44100",
      ...(filter ? ["-af", filter] : []),
      "-c:a",
      "libmp3lame",
      "-b:a",
      "128k",
      outputFile,
    ];

    await runFfmpeg(ffmpegArgs);

    const previewBytes = await readFile(outputFile);
    const previewPath = track.submitted_by
      ? `submissions/${track.submitted_by}/${track.id}/${randomUUID()}.mp3`
      : `${track.id}/${randomUUID()}.mp3`;

    const { error: uploadError } = await supabase.storage
      .from("track-previews")
      .upload(previewPath, previewBytes, { contentType: "audio/mpeg", upsert: false });
    if (uploadError) {
      throw new Error("Could not upload generated preview MP3");
    }

    const { error: updateError } = await supabase
      .from("tracks")
      .update({ preview_audio_path: previewPath })
      .eq("id", track.id);
    if (updateError) {
      throw new Error("Could not update track record with preview path");
    }

    // Best-effort cleanup of old preview file.
    if (track.preview_audio_path && isOwnedStoragePath(track.id, track.preview_audio_path)) {
      await supabase.storage.from("track-previews").remove([track.preview_audio_path]);
    }

    return sendJson(res, 200, { previewPath, bytes: previewBytes.length, durationSec });
  } catch (err) {
    console.error("[preview-worker] failed:", err);
    return sendJson(res, 500, { error: err instanceof Error ? err.message : "Transcode failed" });
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
});

server.listen(PORT, () => {
  console.log(`WaveLibrary FFmpeg preview worker listening on :${PORT}`);
});
