import type { Track } from "./types";

const DB_NAME = "wavelibrary-offline-v1";
const DB_VERSION = 1;
const TRACK_STORE = "tracks";
const EXTERNAL_STORE = "external";

export type OfflineOrigin = "library" | "local" | "gdrive";

export interface OfflineTrackRecord {
  id: string;
  track: Track;
  audioBlob: Blob;
  coverBlob: Blob | null;
  sizeBytes: number;
  savedAt: string;
  origin: OfflineOrigin;
}

export interface OfflineTrackMeta {
  id: string;
  track: Track;
  sizeBytes: number;
  savedAt: string;
  origin: OfflineOrigin;
  hasCoverBlob: boolean;
}

export interface ExternalMediaItem {
  id: string;
  kind: "youtube" | "gdrive";
  title: string;
  artist: string;
  sourceUrl: string;
  externalId: string;
  addedAt: string;
  /** True when this YouTube entry links a playlist (`list=...`). */
  isPlaylist?: boolean;
  /** Optional starting video ID when a playlist URL also included `v=...`. */
  startVideoId?: string;
  /** Transient video ID list used for "Play all saved videos" embeds. */
  queueVideoIds?: string[];
}

/** Extracts an 11-character YouTube video ID from common YouTube URLs. */
export function parseYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  let url: URL;
  try {
    url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0] ?? "";
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  }
  if (host === "youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
    const vParam = url.searchParams.get("v");
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;
    const segments = url.pathname.split("/").filter(Boolean);
    const markerIdx = segments.findIndex((s) => s === "embed" || s === "shorts" || s === "live");
    const candidate = markerIdx >= 0 ? (segments[markerIdx + 1] ?? "") : "";
    return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
  }
  return null;
}

/** Extracts a YouTube playlist ID from playlist URLs, watch+list URLs, or bare playlist IDs. */
export function parseYouTubePlaylistId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  // Bare playlist IDs (e.g. PL..., OLAK5uy_..., UU..., LL..., FL..., RD...)
  if (/^(PL|OLAK5uy_|UU|LL|FL|RD)[a-zA-Z0-9_-]{8,110}$/.test(trimmed)) {
    return trimmed;
  }

  let url: URL;
  try {
    url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  if (
    host !== "youtube.com" &&
    host !== "music.youtube.com" &&
    host !== "youtube-nocookie.com" &&
    host !== "youtu.be"
  ) {
    return null;
  }

  const listParam = url.searchParams.get("list")?.trim() ?? "";
  return /^[a-zA-Z0-9_-]{10,120}$/.test(listParam) ? listParam : null;
}

/** Builds an official privacy-enhanced YouTube embed URL for a video, playlist, or queue. */
export function youtubeEmbedUrl(item: ExternalMediaItem): string {
  if (item.queueVideoIds && item.queueVideoIds.length > 0) {
    const [first, ...rest] = item.queueVideoIds;
    if (rest.length > 0) {
      return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(first!)}?playlist=${rest.map(encodeURIComponent).join(",")}&autoplay=1`;
    }
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(first!)}?autoplay=1`;
  }
  if (item.isPlaylist) {
    if (item.startVideoId) {
      return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.startVideoId)}?list=${encodeURIComponent(item.externalId)}&autoplay=1`;
    }
    return `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(item.externalId)}&autoplay=1`;
  }
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.externalId)}?autoplay=1`;
}

/** Extracts a Google Drive file ID from share, view, preview, or open URLs. */
export function parseGoogleDriveFileId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed) && !trimmed.includes("/")) return trimmed;

  let url: URL;
  try {
    url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "drive.google.com" && host !== "docs.google.com") return null;

  const idParam = url.searchParams.get("id");
  if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) return idParam;

  const fileMatch = /\/file\/d\/([a-zA-Z0-9_-]{10,})/.exec(url.pathname);
  if (fileMatch?.[1]) return fileMatch[1];

  const openMatch = /\/d\/([a-zA-Z0-9_-]{10,})/.exec(url.pathname);
  if (openMatch?.[1]) return openMatch[1];

  return null;
}

export function googleDriveAudioUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

function isIndexedDbAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error("Offline storage is not supported in this browser."));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TRACK_STORE)) {
        db.createObjectStore(TRACK_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(EXTERNAL_STORE)) {
        db.createObjectStore(EXTERNAL_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open offline storage."));
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openOfflineDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = operation(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("Offline storage request failed."));
        tx.oncomplete = () => db.close();
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error("Offline storage transaction failed."));
        };
      })
  );
}

export async function saveOfflineTrack(record: OfflineTrackRecord): Promise<void> {
  await runTx(TRACK_STORE, "readwrite", (store) => store.put(record));
}

export async function getOfflineTrackRecord(id: string): Promise<OfflineTrackRecord | null> {
  if (!isIndexedDbAvailable()) return null;
  const result = await runTx<OfflineTrackRecord | undefined>(TRACK_STORE, "readonly", (store) =>
    store.get(id)
  );
  return result ?? null;
}

export async function listOfflineTrackMeta(): Promise<OfflineTrackMeta[]> {
  if (!isIndexedDbAvailable()) return [];
  const rows = await runTx<OfflineTrackRecord[]>(TRACK_STORE, "readonly", (store) =>
    store.getAll()
  );
  return rows
    .map((row) => ({
      id: row.id,
      track: row.track,
      sizeBytes: row.sizeBytes,
      savedAt: row.savedAt,
      origin: row.origin,
      hasCoverBlob: Boolean(row.coverBlob),
    }))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function removeOfflineTrack(id: string): Promise<void> {
  await runTx(TRACK_STORE, "readwrite", (store) => store.delete(id));
}

export async function clearAllOfflineTracks(): Promise<void> {
  await runTx(TRACK_STORE, "readwrite", (store) => store.clear());
}

export async function listExternalItems(): Promise<ExternalMediaItem[]> {
  if (!isIndexedDbAvailable()) return [];
  const rows = await runTx<ExternalMediaItem[]>(EXTERNAL_STORE, "readonly", (store) =>
    store.getAll()
  );
  return rows.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}

export async function saveExternalItem(item: ExternalMediaItem): Promise<void> {
  await runTx(EXTERNAL_STORE, "readwrite", (store) => store.put(item));
}

export async function removeExternalItem(id: string): Promise<void> {
  await runTx(EXTERNAL_STORE, "readwrite", (store) => store.delete(id));
}

export async function estimateOfflineStorage(): Promise<{
  usage: number | null;
  quota: number | null;
}> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
    return { usage: null, quota: null };
  }
  try {
    const estimate = await navigator.storage.estimate();
    return {
      usage: typeof estimate.usage === "number" ? estimate.usage : null,
      quota: typeof estimate.quota === "number" ? estimate.quota : null,
    };
  } catch {
    return { usage: null, quota: null };
  }
}
