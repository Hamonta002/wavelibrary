#!/usr/bin/env node
/**
 * Safe, resumable, zero-dependency migration script:
 *   Supabase Storage (`track-downloads` & duplicate `track-previews`)
 *     --> Cloudflare R2 (`wavelibrary-audio`)
 *
 * Modes:
 *   node scripts/migrate-audio-to-r2.mjs --dry-run
 *   node scripts/migrate-audio-to-r2.mjs --limit=5          (test first 5 tracks)
 *   node scripts/migrate-audio-to-r2.mjs                    (migrate all remaining tracks)
 *   node scripts/migrate-audio-to-r2.mjs --verify           (HEAD-check every r2: track in R2)
 *   node scripts/migrate-audio-to-r2.mjs --cleanup          (preview files eligible for deletion)
 *   node scripts/migrate-audio-to-r2.mjs --cleanup --confirm-delete
 *
 * Required env vars (in shell or local .env — NEVER commit secrets):
 *   SUPABASE_URL                  (falls back to VITE_SUPABASE_URL)
 *   SUPABASE_SERVICE_ROLE_KEY
 *   CF_ACCOUNT_ID                 (Cloudflare Dashboard -> R2 -> Account ID)
 *   R2_ACCESS_KEY_ID              (temporary R2 API Token with Object Read & Write)
 *   R2_SECRET_ACCESS_KEY
 *   R2_BUCKET_NAME                (optional, defaults to "wavelibrary-audio")
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const R2_PREFIX = "r2:";
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..");
const MANIFEST_PATH = path.resolve(SCRIPT_DIR, ".r2-migration-manifest.json");

// ---------------------------------------------------------------------------
// Minimal .env loader (no extra dependency needed)
// ---------------------------------------------------------------------------
function loadDotEnvFiles() {
  const dirs = [REPO_ROOT, process.cwd()];
  const seen = new Set();
  for (const dir of dirs) {
    for (const name of [".env", ".env.local"]) {
      const filePath = path.resolve(dir, name);
      if (seen.has(filePath) || !fs.existsSync(filePath)) continue;
      seen.add(filePath);
      const text = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
      for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const eq = line.indexOf("=");
        if (eq <= 0) continue;
        const key = line.slice(0, eq).trim();
        let value = line.slice(eq + 1).trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = value;
        }
      }
    }
  }
}

loadDotEnvFiles();

// ---------------------------------------------------------------------------
// CLI flags
// ---------------------------------------------------------------------------
const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has("--dry-run");
const VERIFY_ONLY = args.has("--verify");
const CLEANUP = args.has("--cleanup");
const CONFIRM_DELETE = args.has("--confirm-delete");
const limitArg = process.argv.slice(2).find((a) => a.startsWith("--limit="));
const LIMIT = limitArg ? Math.max(1, Number.parseInt(limitArg.slice("--limit=".length), 10) || 0) : 0;

// ---------------------------------------------------------------------------
// Env & validation
// ---------------------------------------------------------------------------
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(
  /\/$/,
  ""
);
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const CF_ACCOUNT_ID = (process.env.CF_ACCOUNT_ID || "").trim();
const R2_ACCESS_KEY_ID = (process.env.R2_ACCESS_KEY_ID || "").trim();
const R2_SECRET_ACCESS_KEY = (process.env.R2_SECRET_ACCESS_KEY || "").trim();
const R2_BUCKET_NAME = (process.env.R2_BUCKET_NAME || "wavelibrary-audio").trim();

function requireEnv(name, value) {
  if (!value) {
    console.error(`Missing required environment variable: ${name}`);
    process.exit(1);
  }
}

requireEnv("SUPABASE_URL", SUPABASE_URL);
requireEnv("SUPABASE_SERVICE_ROLE_KEY", SUPABASE_SERVICE_ROLE_KEY);

const needsR2 = !DRY_RUN && !CLEANUP;
if (needsR2 || VERIFY_ONLY) {
  requireEnv("CF_ACCOUNT_ID", CF_ACCOUNT_ID);
  requireEnv("R2_ACCESS_KEY_ID", R2_ACCESS_KEY_ID);
  requireEnv("R2_SECRET_ACCESS_KEY", R2_SECRET_ACCESS_KEY);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function inferContentType(key) {
  return key.toLowerCase().endsWith(".wav") ? "audio/wav" : "audio/mpeg";
}

function stripR2Prefix(p) {
  return p && p.startsWith(R2_PREFIX) ? p.slice(R2_PREFIX.length) : p;
}

function supabaseHeaders(extra = {}) {
  const headers = {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    ...extra,
  };
  if (!SUPABASE_SERVICE_ROLE_KEY.startsWith("sb_")) {
    headers.Authorization = `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`;
  }
  return headers;
}

function encodeS3Component(str) {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function encodeS3Path(key) {
  return key.split("/").map(encodeS3Component).join("/");
}

function sha256Hex(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmac(key, data) {
  return crypto.createHmac("sha256", key).update(data).digest();
}

/** Minimal AWS Signature V4 request signer for Cloudflare R2 S3 API (region=auto, service=s3). */
async function r2Request(method, key, body = null, contentType = "") {
  const host = `${CF_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeS3Component(R2_BUCKET_NAME)}/${encodeS3Path(key)}`;
  const url = `https://${host}${canonicalUri}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";

  const payloadHash = body ? sha256Hex(body) : sha256Hex("");

  const headerEntries = [
    ["host", host],
    ["x-amz-content-sha256", payloadHash],
    ["x-amz-date", amzDate],
  ];
  if (contentType) {
    headerEntries.push(["content-type", contentType]);
  }
  headerEntries.sort(([a], [b]) => a.localeCompare(b));

  const canonicalHeaders = headerEntries.map(([k, v]) => `${k}:${v}\n`).join("");
  const signedHeaders = headerEntries.map(([k]) => k).join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${R2_SECRET_ACCESS_KEY}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign)
    .digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${R2_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const fetchHeaders = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: authorization,
  };
  if (contentType) {
    fetchHeaders["Content-Type"] = contentType;
  }

  return fetch(url, {
    method,
    headers: fetchHeaders,
    body: body ?? undefined,
  });
}

async function r2Head(key) {
  const res = await r2Request("HEAD", key);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`R2 HEAD failed (${res.status}) for ${key}`);
  }
  const len = Number(res.headers.get("content-length"));
  return { size: Number.isFinite(len) ? len : 0 };
}

async function r2Put(key, buffer, contentType) {
  const res = await r2Request("PUT", key, buffer, contentType);
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`R2 PUT failed (${res.status}) for ${key}: ${detail.slice(0, 200)}`);
  }
}

// ---------------------------------------------------------------------------
// Supabase REST & Storage helpers
// ---------------------------------------------------------------------------
async function fetchAllTracks() {
  const rows = [];
  const pageSize = 500;
  let offset = 0;

  while (true) {
    const url = `${SUPABASE_URL}/rest/v1/tracks?select=id,title,original_audio_path,preview_audio_path&order=created_at.asc&limit=${pageSize}&offset=${offset}`;
    const res = await fetch(url, { headers: supabaseHeaders() });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Supabase tracks query failed (${res.status}): ${detail.slice(0, 200)}`);
    }
    const page = await res.json();
    rows.push(...page);
    if (page.length < pageSize) break;
    offset += pageSize;
  }

  return rows;
}

async function downloadSupabaseObject(bucket, objectPath) {
  const encoded = objectPath.split("/").map(encodeURIComponent).join("/");
  const url = `${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(bucket)}/${encoded}`;
  const res = await fetch(url, { headers: supabaseHeaders() });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Supabase download failed (${res.status}) ${bucket}/${objectPath}: ${detail.slice(0, 200)}`);
  }
  const contentType = res.headers.get("content-type") || inferContentType(objectPath);
  const buffer = Buffer.from(await res.arrayBuffer());
  return { buffer, contentType };
}

async function updateTrackPaths(trackId, newOriginalPath) {
  const url = `${SUPABASE_URL}/rest/v1/tracks?id=eq.${encodeURIComponent(trackId)}`;
  const res = await fetch(url, {
    method: "PATCH",
    headers: supabaseHeaders({
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    }),
    body: JSON.stringify({
      original_audio_path: newOriginalPath,
      preview_audio_path: null,
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Supabase row update failed (${res.status}) for ${trackId}: ${detail.slice(0, 200)}`);
  }
}

async function listSupabaseBucketRecursive(bucket, prefix = "") {
  const files = [];
  let offset = 0;
  const limit = 1000;

  while (true) {
    const url = `${SUPABASE_URL}/storage/v1/object/list/${encodeURIComponent(bucket)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: supabaseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        prefix,
        limit,
        offset,
        sortBy: { column: "name", order: "asc" },
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Supabase list failed (${res.status}) for ${bucket}/${prefix}: ${detail.slice(0, 200)}`);
    }
    const entries = await res.json();
    for (const entry of entries) {
      const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) {
        // Folder entry — recurse.
        const nested = await listSupabaseBucketRecursive(bucket, fullPath);
        files.push(...nested);
      } else {
        const size = Number(entry.metadata?.size) || 0;
        files.push({ path: fullPath, size });
      }
    }
    if (entries.length < limit) break;
    offset += limit;
  }

  return files;
}

async function deleteSupabaseObjects(bucket, paths) {
  const batchSize = 50;
  let deleted = 0;
  for (let i = 0; i < paths.length; i += batchSize) {
    const batch = paths.slice(i, i + batchSize);
    const url = `${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(bucket)}`;
    const res = await fetch(url, {
      method: "DELETE",
      headers: supabaseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ prefixes: batch }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Supabase delete failed (${res.status}) in ${bucket}: ${detail.slice(0, 200)}`);
    }
    deleted += batch.length;
    console.log(`  Deleted ${deleted}/${paths.length} objects from ${bucket}...`);
  }
}

function loadManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) return { migrated: [] };
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  } catch {
    return { migrated: [] };
  }
}

function saveManifest(manifest) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), "utf8");
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------
async function runVerify(tracks) {
  const r2Tracks = tracks.filter(
    (t) => t.original_audio_path && t.original_audio_path.startsWith(R2_PREFIX)
  );
  console.log(`Verifying ${r2Tracks.length} R2 track(s) in bucket "${R2_BUCKET_NAME}"...`);

  let ok = 0;
  let missing = 0;
  let totalBytes = 0;

  for (let i = 0; i < r2Tracks.length; i++) {
    const t = r2Tracks[i];
    const key = stripR2Prefix(t.original_audio_path);
    try {
      const head = await r2Head(key);
      if (!head || head.size <= 0) {
        missing++;
        console.error(`  [MISSING] ${t.id} (${t.title}) -> ${key}`);
      } else {
        ok++;
        totalBytes += head.size;
      }
    } catch (err) {
      missing++;
      console.error(`  [ERROR] ${t.id} (${t.title}): ${err.message}`);
    }
    if ((i + 1) % 25 === 0 || i === r2Tracks.length - 1) {
      console.log(`  Checked ${i + 1}/${r2Tracks.length} (OK: ${ok}, Missing: ${missing})`);
    }
  }

  console.log(`\nVerify complete: ${ok} OK (${formatBytes(totalBytes)}), ${missing} missing/error.`);
  if (missing > 0) process.exitCode = 1;
}

async function runCleanup(tracks) {
  const stillReferencedDownloads = new Set();
  const stillReferencedPreviews = new Set();

  for (const t of tracks) {
    if (t.original_audio_path && !t.original_audio_path.startsWith(R2_PREFIX)) {
      stillReferencedDownloads.add(t.original_audio_path);
    }
    if (t.preview_audio_path && !t.preview_audio_path.startsWith(R2_PREFIX)) {
      stillReferencedPreviews.add(t.preview_audio_path);
    }
  }

  console.log("Scanning Supabase buckets for migrated/unreferenced audio files...");
  const [downloadFiles, previewFiles] = await Promise.all([
    listSupabaseBucketRecursive("track-downloads"),
    listSupabaseBucketRecursive("track-previews"),
  ]);

  const toDeleteDownloads = downloadFiles.filter((f) => !stillReferencedDownloads.has(f.path));
  const toDeletePreviews = previewFiles.filter((f) => !stillReferencedPreviews.has(f.path));

  const bytesDownloads = toDeleteDownloads.reduce((s, f) => s + f.size, 0);
  const bytesPreviews = toDeletePreviews.reduce((s, f) => s + f.size, 0);

  console.log(`\ntrack-downloads: ${downloadFiles.length} total, ${toDeleteDownloads.length} safe to delete (${formatBytes(bytesDownloads)}), ${stillReferencedDownloads.size} still referenced by DB`);
  console.log(`track-previews:  ${previewFiles.length} total, ${toDeletePreviews.length} safe to delete (${formatBytes(bytesPreviews)}), ${stillReferencedPreviews.size} still referenced by DB`);
  console.log(`Total space to free: ${formatBytes(bytesDownloads + bytesPreviews)}`);

  if (!CONFIRM_DELETE) {
    console.log(
      "\nDry preview only — NOTHING was deleted.\n" +
        "After verifying playback/downloads on your live site, run:\n" +
        "  node scripts/migrate-audio-to-r2.mjs --cleanup --confirm-delete"
    );
    return;
  }

  if (toDeleteDownloads.length > 0) {
    await deleteSupabaseObjects(
      "track-downloads",
      toDeleteDownloads.map((f) => f.path)
    );
  }
  if (toDeletePreviews.length > 0) {
    await deleteSupabaseObjects(
      "track-previews",
      toDeletePreviews.map((f) => f.path)
    );
  }

  console.log(`\nCleanup complete! Freed ~${formatBytes(bytesDownloads + bytesPreviews)} from Supabase Storage.`);
}

async function runMigrate(tracks) {
  const pendingAll = tracks.filter((t) => {
    const hasNonR2Original = t.original_audio_path && !t.original_audio_path.startsWith(R2_PREFIX);
    const hasNonR2PreviewOnly = !t.original_audio_path && t.preview_audio_path && !t.preview_audio_path.startsWith(R2_PREFIX);
    const hasStalePreviewOnR2 =
      t.original_audio_path &&
      t.original_audio_path.startsWith(R2_PREFIX) &&
      Boolean(t.preview_audio_path);
    return hasNonR2Original || hasNonR2PreviewOnly || hasStalePreviewOnR2;
  });

  const pending = LIMIT > 0 ? pendingAll.slice(0, LIMIT) : pendingAll;

  console.log(`Found ${tracks.length} total track(s) in Supabase.`);
  console.log(`Already on R2 (clean): ${tracks.length - pendingAll.length}`);
  console.log(`Pending migration: ${pendingAll.length}${LIMIT > 0 ? ` (processing first ${pending.length})` : ""}`);

  if (pending.length === 0) {
    console.log("\nNothing left to migrate! Run --verify, then --cleanup to inspect Supabase files.");
    return;
  }

  if (DRY_RUN) {
    console.log("\n--dry-run mode: no files will be uploaded and no rows will be updated.");
    for (let i = 0; i < Math.min(pending.length, 20); i++) {
      const t = pending[i];
      const src = t.original_audio_path || t.preview_audio_path;
      console.log(`  [${i + 1}] ${t.title} (${t.id}) -> r2:${stripR2Prefix(src)}`);
    }
    if (pending.length > 20) {
      console.log(`  ... and ${pending.length - 20} more track(s).`);
    }
    return;
  }

  const manifest = loadManifest();
  let migrated = 0;
  let failed = 0;
  let totalBytes = 0;

  for (let i = 0; i < pending.length; i++) {
    const t = pending[i];
    const label = `[${i + 1}/${pending.length}]`;

    // Case: already migrated to R2 but still has old preview_audio_path pointer.
    if (t.original_audio_path?.startsWith(R2_PREFIX) && t.preview_audio_path) {
      try {
        await updateTrackPaths(t.id, t.original_audio_path);
        migrated++;
        console.log(`${label} Cleared stale preview pointer — ${t.title}`);
      } catch (err) {
        failed++;
        console.error(`${label} FAIL ${t.title}: ${err.message}`);
      }
      continue;
    }

    const sourceBucket = t.original_audio_path ? "track-downloads" : "track-previews";
    const sourceKey = t.original_audio_path || t.preview_audio_path;
    const r2Key = stripR2Prefix(sourceKey);

    try {
      const { buffer, contentType } = await downloadSupabaseObject(sourceBucket, sourceKey);
      if (buffer.byteLength <= 0) {
        throw new Error("Downloaded file is empty.");
      }

      // Resumable: skip R2 upload if object already exists in R2 with the exact same byte length.
      const existing = await r2Head(r2Key);
      if (!existing || existing.size !== buffer.byteLength) {
        const mime = contentType.startsWith("audio/") ? contentType : inferContentType(r2Key);
        await r2Put(r2Key, buffer, mime);

        // Verify byte size in R2 BEFORE touching Supabase database row.
        const verify = await r2Head(r2Key);
        if (!verify || verify.size !== buffer.byteLength) {
          throw new Error(
            `Size mismatch in R2 (expected ${buffer.byteLength}, got ${verify?.size ?? "missing"})`
          );
        }
      }

      await updateTrackPaths(t.id, `${R2_PREFIX}${r2Key}`);

      manifest.migrated.push({
        id: t.id,
        title: t.title,
        r2Key,
        size: buffer.byteLength,
        oldDownloadPath: t.original_audio_path || null,
        oldPreviewPath: t.preview_audio_path || null,
        migratedAt: new Date().toISOString(),
      });
      saveManifest(manifest);

      migrated++;
      totalBytes += buffer.byteLength;
      console.log(`${label} OK ${formatBytes(buffer.byteLength)} — ${t.title}`);
    } catch (err) {
      failed++;
      console.error(`${label} FAIL ${t.title}: ${err.message}`);
    }
  }

  console.log(
    `\nMigration finished: ${migrated} migrated (${formatBytes(totalBytes)}), ${failed} failed.\n` +
      `Manifest saved to scripts/.r2-migration-manifest.json.\n` +
      `Next steps:\n` +
      `  1. Verify R2 objects:  node scripts/migrate-audio-to-r2.mjs --verify\n` +
      `  2. Test play & download on your live website.\n` +
      `  3. Preview cleanup:    node scripts/migrate-audio-to-r2.mjs --cleanup\n` +
      `  4. Delete old copies:  node scripts/migrate-audio-to-r2.mjs --cleanup --confirm-delete`
  );
  if (failed > 0) process.exitCode = 1;
}

async function main() {
  console.log("WaveLibrary Supabase -> Cloudflare R2 audio migration\n");
  const tracks = await fetchAllTracks();

  if (VERIFY_ONLY) {
    await runVerify(tracks);
  } else if (CLEANUP) {
    await runCleanup(tracks);
  } else {
    await runMigrate(tracks);
  }
}

main().catch((err) => {
  console.error("\nFatal error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
