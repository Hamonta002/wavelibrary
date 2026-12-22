import { supabase } from "@/integrations/supabase/client";

export type UploadKind = "cover" | "preview" | "original" | "audio" | "avatar";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MP3_TYPES = ["audio/mpeg", "audio/mp3"] as const;
const WAV_TYPES = ["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"] as const;
const GENERAL_AUDIO_TYPES = [
  ...MP3_TYPES,
  ...WAV_TYPES,
  "audio/ogg",
  "audio/flac",
  "audio/x-flac",
  "audio/mp4",
] as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;

function extensionFromName(name?: string): string {
  if (!name || !name.includes(".")) return "";
  return name.slice(name.lastIndexOf(".") + 1).toLowerCase();
}

export function resolveUploadMimeType(
  file: { type: string; name?: string },
  kind: UploadKind
): string {
  const raw = file.type.trim().toLowerCase();
  if (raw) {
    if (raw === "image/jpg") return "image/jpeg";
    if (raw === "audio/mp3") return "audio/mpeg";
    if (raw === "audio/wave" || raw === "audio/vnd.wave") return "audio/wav";
    return raw;
  }

  const ext = extensionFromName(file.name);
  if (kind === "cover" || kind === "avatar") {
    if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
    if (ext === "png") return "image/png";
    if (ext === "webp") return "image/webp";
  } else {
    if (ext === "mp3") return "audio/mpeg";
    if (ext === "wav") return "audio/wav";
  }
  return "";
}

export function validateUpload(
  file: { type: string; size: number; name?: string },
  kind: UploadKind
): string {
  const mime = resolveUploadMimeType(file, kind);
  const isAudio = kind === "preview" || kind === "original" || kind === "audio";
  const limit = isAudio ? MAX_AUDIO_BYTES : MAX_IMAGE_BYTES;

  if (kind === "cover" || kind === "avatar") {
    if (!(IMAGE_TYPES as readonly string[]).includes(mime)) {
      throw new Error("Please choose a JPG, PNG, or WebP image file.");
    }
  } else if (kind === "preview") {
    if (!(MP3_TYPES as readonly string[]).includes(mime)) {
      throw new Error("Preview audio must be an MP3 file.");
    }
  } else if (kind === "original") {
    if (!([...MP3_TYPES, ...WAV_TYPES] as readonly string[]).includes(mime)) {
      throw new Error("Original audio must be an MP3 or WAV file.");
    }
  } else {
    if (!(GENERAL_AUDIO_TYPES as readonly string[]).includes(mime)) {
      throw new Error("Use an MP3, WAV, OGG, FLAC, or M4A audio file.");
    }
  }

  if (file.size <= 0) {
    throw new Error("The selected file is empty. Please choose a valid file.");
  }
  if (file.size > limit) {
    const mb = isAudio ? 50 : 5;
    throw new Error(
      `This file is ${formatFileSize(file.size)}. Please choose a file smaller than ${mb} MB.`
    );
  }

  return mime;
}

export function fileExtension(type: string): string {
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/wave": "wav",
    "audio/vnd.wave": "wav",
    "audio/ogg": "ogg",
    "audio/flac": "flac",
    "audio/x-flac": "flac",
    "audio/mp4": "m4a",
  };
  return map[type.trim().toLowerCase()] ?? "bin";
}

export function createUniqueStoragePath(ownerId: string, contentType: string): string {
  return `${ownerId}/${crypto.randomUUID()}.${fileExtension(contentType)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function friendlyStorageError(status: number, bodyText: string, label: string): string {
  const lower = bodyText.toLowerCase();
  if (status === 413 || lower.includes("payload too large") || lower.includes("exceeded the maximum")) {
    return `The ${label} file is too large for the configured storage limit.`;
  }
  if (status === 401 || status === 403 || lower.includes("row-level security")) {
    return "Your administrator session could not authorize this upload. Please sign in again.";
  }
  if (lower.includes("mime") || lower.includes("invalid content type")) {
    return `The ${label} file format is not accepted by storage.`;
  }
  if (status === 409 || lower.includes("already exists")) {
    return `A file conflict occurred while uploading ${label}. Please try again.`;
  }
  return `The ${label} file could not be uploaded. Check your connection and try again.`;
}

export async function uploadTrackFileWithProgress({
  bucket,
  path,
  file,
  contentType,
  label,
  onProgress,
}: {
  bucket: string;
  path: string;
  file: File;
  contentType: string;
  label: string;
  onProgress: (percent: number) => void;
}): Promise<string> {
  const supabaseUrl = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
  const supabaseKey = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  onProgress(0);

  // Use XMLHttpRequest when possible to provide real byte-level upload progress.
  if (typeof XMLHttpRequest !== "undefined" && supabaseUrl && supabaseKey && accessToken) {
    const encodedPath = path
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    const endpoint = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`;

    return new Promise<string>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", endpoint, true);
      xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
      xhr.setRequestHeader("apikey", supabaseKey);
      xhr.setRequestHeader("Content-Type", contentType);
      xhr.setRequestHeader("x-upsert", "false");

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress(100);
          resolve(path);
        } else {
          reject(new Error(friendlyStorageError(xhr.status, xhr.responseText ?? "", label)));
        }
      };

      xhr.onerror = () => {
        reject(
          new Error(`Network error while uploading ${label}. Please check your internet connection.`)
        );
      };

      xhr.onabort = () => {
        reject(new Error(`Upload of ${label} was cancelled.`));
      };

      xhr.send(file);
    });
  }

  // Safe fallback for environments without XHR or VITE env vars.
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { contentType, upsert: false });
  if (error) {
    throw new Error(friendlyStorageError(0, error.message, label));
  }
  onProgress(100);
  return path;
}

/**
 * Uploads an audio file to Cloudflare R2 via the Worker's authenticated `/api/r2-upload`
 * endpoint (returns `"r2:<key>"`), falling back cleanly to a single Supabase Storage copy
 * in `fallbackBucket` when R2 isn't bound yet (e.g. local Vite dev or before R2 setup).
 */
export async function uploadAudioFileWithProgress({
  key,
  file,
  contentType,
  label,
  fallbackBucket = "track-downloads",
  onProgress,
}: {
  key: string;
  file: File;
  contentType: string;
  label: string;
  fallbackBucket?: string;
  onProgress: (percent: number) => void;
}): Promise<string> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (typeof XMLHttpRequest !== "undefined" && accessToken) {
    onProgress(0);
    const endpoint = `/api/r2-upload?key=${encodeURIComponent(key)}&contentType=${encodeURIComponent(contentType)}`;

    const attempt = await new Promise<{ status: number; body: string }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", endpoint, true);
      xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
      xhr.setRequestHeader("Content-Type", contentType);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        }
      };

      xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText ?? "" });
      xhr.onerror = () =>
        reject(new Error(`Network error while uploading ${label}. Check your connection.`));
      xhr.onabort = () => reject(new Error(`Upload of ${label} was cancelled.`));
      xhr.send(file);
    });

    if (attempt.status >= 200 && attempt.status < 300) {
      let returnedPath = `r2:${key}`;
      try {
        const parsed = JSON.parse(attempt.body) as { path?: string };
        if (parsed.path && typeof parsed.path === "string") returnedPath = parsed.path;
      } catch {
        // Default to r2:<key>
      }
      onProgress(100);
      return returnedPath;
    }

    // Fall back to a single Supabase Storage copy only when R2 isn't bound/configured
    // (or in local Vite dev where the Cloudflare Worker handler isn't running).
    const isNotConfigured =
      attempt.status === 503 ||
      attempt.status === 404 ||
      attempt.body.includes("R2_NOT_CONFIGURED");
    if (!isNotConfigured) {
      let message = "";
      try {
        const parsed = JSON.parse(attempt.body) as { error?: string };
        if (parsed.error) message = parsed.error;
      } catch {
        message = attempt.body;
      }
      throw new Error(message || friendlyStorageError(attempt.status, attempt.body, label));
    }
  }

  return uploadTrackFileWithProgress({
    bucket: fallbackBucket,
    path: key,
    file,
    contentType,
    label,
    onProgress,
  });
}

export async function deleteR2AudioFile(r2Path: string): Promise<void> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) return;
  const key = r2Path.startsWith("r2:") ? r2Path.slice(3) : r2Path;
  await fetch(`/api/r2-upload?key=${encodeURIComponent(key)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  }).catch(() => undefined);
}
