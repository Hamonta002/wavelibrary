import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useServerFn } from "@tanstack/react-start";
import { CATEGORY_COVERS } from "@/lib/sample-data";
import {
  clearAllOfflineTracks,
  estimateOfflineStorage,
  googleDriveAudioUrl,
  listExternalItems,
  listOfflineTrackMeta,
  parseGoogleDriveFileId,
  parseYouTubePlaylistId,
  parseYouTubeVideoId,
  removeExternalItem,
  removeOfflineTrack,
  saveExternalItem,
  saveOfflineTrack,
  type ExternalMediaItem,
  type OfflineTrackMeta,
} from "@/lib/offline-storage";
import { requestPreviewSignedUrl } from "@/lib/track-audio-client";
import { getPreviewUrl } from "@/lib/tracks.functions";
import type { Track } from "@/lib/types";
import { usePlayer } from "./player-context";

interface OfflineState {
  isOnline: boolean;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  drawerTab: "offline" | "gdrive" | "youtube";
  setDrawerTab: (tab: "offline" | "gdrive" | "youtube") => void;
  savedTracks: OfflineTrackMeta[];
  savedIds: Set<string>;
  unseenOfflineCount: number;
  markOfflineSeen: () => void;
  savingIds: Set<string>;
  externalItems: ExternalMediaItem[];
  activeYouTube: ExternalMediaItem | null;
  setActiveYouTube: (item: ExternalMediaItem | null) => void;
  storageUsage: number | null;
  storageQuota: number | null;
  lastError: string | null;
  lastNotice: string | null;
  clearMessages: () => void;
  saveTrackOffline: (track: Track) => Promise<void>;
  saveLocalFileOffline: (file: File) => Promise<void>;
  removeOffline: (id: string) => Promise<void>;
  clearAllOffline: () => Promise<void>;
  toggleTrackOffline: (track: Track) => Promise<void>;
  addGoogleDriveLink: (url: string, title: string, artist: string) => Promise<void>;
  addYouTubeLink: (url: string, title: string) => Promise<void>;
  removeExternal: (id: string) => Promise<void>;
  playOffline: (meta: OfflineTrackMeta) => void;
  playAllOffline: () => void;
  playGoogleDrive: (item: ExternalMediaItem) => void;
  playYouTube: (item: ExternalMediaItem) => void;
}

const OFFLINE_SEEN_KEY = "wavelibrary-seen-offline-v1";

const OfflineContext = createContext<OfflineState | null>(null);

function detectAudioDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = "metadata";
    audio.src = objectUrl;
    const finish = (sec: number) => {
      audio.removeAttribute("src");
      URL.revokeObjectURL(objectUrl);
      resolve(Number.isFinite(sec) && sec > 0 ? Math.round(sec) : 0);
    };
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
  });
}

export function OfflineProvider({ children }: { children: ReactNode }) {
  const { play, pause } = usePlayer();
  const fetchPreview = useServerFn(getPreviewUrl);

  const [isOnline, setIsOnline] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"offline" | "gdrive" | "youtube">("offline");
  const [savedTracks, setSavedTracks] = useState<OfflineTrackMeta[]>([]);
  const [seenOfflineIds, setSeenOfflineIds] = useState<string[]>([]);
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set());
  const [externalItems, setExternalItems] = useState<ExternalMediaItem[]>([]);
  const [activeYouTube, setActiveYouTube] = useState<ExternalMediaItem | null>(null);
  const [storageUsage, setStorageUsage] = useState<number | null>(null);
  const [storageQuota, setStorageQuota] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastNotice, setLastNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [tracks, externals, estimate] = await Promise.all([
        listOfflineTrackMeta(),
        listExternalItems(),
        estimateOfflineStorage(),
      ]);
      setSavedTracks(tracks);
      setExternalItems(externals);
      setStorageUsage(estimate.usage);
      setStorageQuota(estimate.quota);
    } catch {
      // Ignore if IndexedDB is disabled in private mode.
    }
  }, []);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    try {
      const raw = window.localStorage.getItem(OFFLINE_SEEN_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setSeenOfflineIds(parsed.filter((id): id is string => typeof id === "string"));
        }
      }
    } catch {
      // Ignore storage errors.
    }
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    void refresh();
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [refresh]);

  const markOfflineSeen = useCallback(() => {
    const ids = savedTracks.map((t) => t.id);
    setSeenOfflineIds(ids);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(OFFLINE_SEEN_KEY, JSON.stringify(ids));
      } catch {
        // Ignore storage errors.
      }
    }
  }, [savedTracks]);

  // Automatically clear the Offline marker whenever the Offline drawer is opened/viewed.
  useEffect(() => {
    if (drawerOpen) {
      markOfflineSeen();
    }
  }, [drawerOpen, savedTracks, markOfflineSeen]);

  const savedIds = useMemo(() => new Set(savedTracks.map((t) => t.id)), [savedTracks]);
  const seenOfflineSet = useMemo(() => new Set(seenOfflineIds), [seenOfflineIds]);
  const unseenOfflineCount = useMemo(
    () => savedTracks.filter((t) => !seenOfflineSet.has(t.id)).length,
    [savedTracks, seenOfflineSet]
  );

  const clearMessages = useCallback(() => {
    setLastError(null);
    setLastNotice(null);
  }, []);

  const saveTrackOffline = useCallback(
    async (track: Track) => {
      if (savingIds.has(track.id)) return;
      clearMessages();
      setSavingIds((prev) => new Set(prev).add(track.id));
      try {
        if (!navigator.onLine) {
          throw new Error("Connect to Wi-Fi or mobile data once to save this track offline.");
        }
        const audioUrl = track.audioUrl ?? (await requestPreviewSignedUrl(track.id, fetchPreview));
        const audioRes = await fetch(audioUrl);
        if (!audioRes.ok) {
          throw new Error("Could not cache this audio for offline playback. Please try again.");
        }
        const audioBlob = await audioRes.blob();

        let coverBlob: Blob | null = null;
        if (track.coverUrl) {
          try {
            const coverRes = await fetch(track.coverUrl);
            if (coverRes.ok) coverBlob = await coverRes.blob();
          } catch {
            // Cover art caching is optional.
          }
        }

        await saveOfflineTrack({
          id: track.id,
          track: { ...track, hasPreview: true },
          audioBlob,
          coverBlob,
          sizeBytes: audioBlob.size + (coverBlob?.size ?? 0),
          savedAt: new Date().toISOString(),
          origin: "library",
        });
        await refresh();
        setLastNotice(`“${track.title}” is now available offline.`);
      } catch (err) {
        setLastError(
          err instanceof Error ? err.message : "Could not save this track for offline listening."
        );
      } finally {
        setSavingIds((prev) => {
          const next = new Set(prev);
          next.delete(track.id);
          return next;
        });
      }
    },
    [clearMessages, fetchPreview, refresh, savingIds]
  );

  const removeOffline = useCallback(
    async (id: string) => {
      clearMessages();
      try {
        await removeOfflineTrack(id);
        await refresh();
        setLastNotice("Removed from offline storage.");
      } catch {
        setLastError("Could not remove the offline track.");
      }
    },
    [clearMessages, refresh]
  );

  const toggleTrackOffline = useCallback(
    async (track: Track) => {
      if (savedIds.has(track.id)) {
        await removeOffline(track.id);
      } else {
        await saveTrackOffline(track);
      }
    },
    [removeOffline, saveTrackOffline, savedIds]
  );

  const clearAllOffline = useCallback(async () => {
    clearMessages();
    try {
      await clearAllOfflineTracks();
      await refresh();
      setLastNotice("All offline music has been removed from this browser.");
    } catch {
      setLastError("Could not clear offline storage.");
    }
  }, [clearMessages, refresh]);

  const saveLocalFileOffline = useCallback(
    async (file: File) => {
      clearMessages();
      if (!file.type.startsWith("audio/") && !/\.(mp3|wav|ogg|m4a|flac)$/i.test(file.name)) {
        setLastError("Choose an audio file (MP3, WAV, OGG, M4A, or FLAC).");
        return;
      }
      try {
        const durationSec = await detectAudioDuration(file);
        const cleanTitle = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
        const id = `local-${crypto.randomUUID()}`;
        const localTrack: Track = {
          id,
          slug: id,
          title: cleanTitle || "Local audio",
          artist: "Imported file",
          genre: "Local",
          categorySlug: "ambient",
          description: "Stored locally inside this browser for offline playback.",
          tags: ["offline", "local"],
          mood: "",
          instruments: [],
          durationSec,
          downloads: 0,
          plays: 0,
          source: "original",
          coverUrl: CATEGORY_COVERS.ambient,
          hasPreview: true,
          hasDownload: false,
          license: "Personal local file",
          addedAt: new Date().toISOString().slice(0, 10),
        };
        await saveOfflineTrack({
          id,
          track: localTrack,
          audioBlob: file,
          coverBlob: null,
          sizeBytes: file.size,
          savedAt: new Date().toISOString(),
          origin: "local",
        });
        await refresh();
        setLastNotice(`“${localTrack.title}” saved offline in this browser.`);
      } catch (err) {
        setLastError(
          err instanceof Error ? err.message : "Could not import this file for offline playback."
        );
      }
    },
    [clearMessages, refresh]
  );

  const addGoogleDriveLink = useCallback(
    async (rawUrl: string, rawTitle: string, rawArtist: string) => {
      clearMessages();
      const fileId = parseGoogleDriveFileId(rawUrl);
      if (!fileId) {
        setLastError(
          "Paste a valid Google Drive share link (e.g. https://drive.google.com/file/d/FILE_ID/view)."
        );
        return;
      }
      const id = `gdrive-${fileId}`;
      const title = rawTitle.trim() || "Google Drive Audio";
      const artist = rawArtist.trim() || "Google Drive";
      const item: ExternalMediaItem = {
        id,
        kind: "gdrive",
        title,
        artist,
        sourceUrl: rawUrl.trim(),
        externalId: fileId,
        addedAt: new Date().toISOString(),
      };
      await saveExternalItem(item);

      // Best-effort offline cache; Google Drive often blocks cross-origin fetch via CORS.
      const streamUrl = googleDriveAudioUrl(fileId);
      let cachedOffline = false;
      if (navigator.onLine) {
        try {
          const res = await fetch(streamUrl);
          const contentType = res.headers.get("content-type") ?? "";
          if (res.ok && !contentType.includes("text/html")) {
            const blob = await res.blob();
            if (blob.size > 0) {
              const durationSec = await detectAudioDuration(blob);
              await saveOfflineTrack({
                id,
                track: {
                  id,
                  slug: id,
                  title,
                  artist,
                  genre: "Google Drive",
                  categorySlug: "electronic",
                  description: "Cached from your Google Drive link for offline listening.",
                  tags: ["google-drive", "offline"],
                  mood: "",
                  instruments: [],
                  durationSec,
                  downloads: 0,
                  plays: 0,
                  source: "licensed",
                  coverUrl: CATEGORY_COVERS.electronic,
                  audioUrl: streamUrl,
                  hasPreview: true,
                  hasDownload: false,
                  license: "User-supplied Google Drive file",
                  addedAt: new Date().toISOString().slice(0, 10),
                },
                audioBlob: blob,
                coverBlob: null,
                sizeBytes: blob.size,
                savedAt: new Date().toISOString(),
                origin: "gdrive",
              });
              cachedOffline = true;
            }
          }
        } catch {
          cachedOffline = false;
        }
      }

      await refresh();
      if (cachedOffline) {
        setLastNotice(`“${title}” saved and cached for offline playback.`);
      } else {
        setLastNotice(
          `“${title}” saved for streaming. Note: Google Drive usually blocks browsers from caching audio offline (CORS). For guaranteed offline listening, download the file from Drive and import it in the Offline tab.`
        );
      }
    },
    [clearMessages, refresh]
  );

  const addYouTubeLink = useCallback(
    async (rawUrl: string, rawTitle: string) => {
      clearMessages();
      const playlistId = parseYouTubePlaylistId(rawUrl);
      const videoId = parseYouTubeVideoId(rawUrl);
      if (!playlistId && !videoId) {
        setLastError(
          "Paste a valid YouTube video or playlist link (youtube.com/playlist?list=..., youtube.com/watch?v=..., youtu.be/..., or music.youtube.com)."
        );
        return;
      }

      const item: ExternalMediaItem = playlistId
        ? {
            id: `ytpl-${playlistId}`,
            kind: "youtube",
            title: rawTitle.trim() || "YouTube Playlist",
            artist: "YouTube Playlist (online only)",
            sourceUrl: `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`,
            externalId: playlistId,
            isPlaylist: true,
            ...(videoId ? { startVideoId: videoId } : {}),
            addedAt: new Date().toISOString(),
          }
        : {
            id: `yt-${videoId!}`,
            kind: "youtube",
            title: rawTitle.trim() || "YouTube Video",
            artist: "YouTube (online only)",
            sourceUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId!)}`,
            externalId: videoId!,
            addedAt: new Date().toISOString(),
          };
      await saveExternalItem(item);
      await refresh();
      setLastNotice(
        item.isPlaylist
          ? `Linked playlist “${item.title}”. Press Play to stream the full playlist in YouTube's official player.`
          : `Saved “${item.title}”. YouTube streams online only via YouTube's official player (YouTube does not permit offline audio extraction).`
      );
    },
    [clearMessages, refresh]
  );

  const removeExternal = useCallback(
    async (id: string) => {
      clearMessages();
      try {
        await removeExternalItem(id);
        if (activeYouTube?.id === id) setActiveYouTube(null);
        await refresh();
        setLastNotice("Removed link from your library.");
      } catch {
        setLastError("Could not remove this link.");
      }
    },
    [activeYouTube?.id, clearMessages, refresh]
  );

  const playOffline = useCallback(
    (meta: OfflineTrackMeta) => {
      setActiveYouTube(null);
      const queue = savedTracks.map((s) => s.track);
      play(meta.track, queue);
    },
    [play, savedTracks]
  );

  const playAllOffline = useCallback(() => {
    const first = savedTracks[0];
    if (!first) return;
    setActiveYouTube(null);
    play(
      first.track,
      savedTracks.map((s) => s.track)
    );
  }, [play, savedTracks]);

  const playGoogleDrive = useCallback(
    (item: ExternalMediaItem) => {
      setActiveYouTube(null);
      const toDriveTrack = (entry: ExternalMediaItem): Track => ({
        id: entry.id,
        slug: entry.id,
        title: entry.title,
        artist: entry.artist,
        genre: "Google Drive",
        categorySlug: "electronic",
        description: "User-supplied Google Drive audio link.",
        tags: ["google-drive"],
        mood: "",
        instruments: [],
        durationSec: 0,
        downloads: 0,
        plays: 0,
        source: "licensed",
        coverUrl: CATEGORY_COVERS.electronic,
        audioUrl: googleDriveAudioUrl(entry.externalId),
        hasPreview: true,
        hasDownload: false,
        license: "User-supplied Google Drive file",
        addedAt: entry.addedAt.slice(0, 10),
      });
      const driveQueue = externalItems
        .filter((e) => e.kind === "gdrive")
        .map(toDriveTrack);
      const currentDrive = driveQueue.find((t) => t.id === item.id) ?? toDriveTrack(item);
      play(currentDrive, driveQueue.length > 0 ? driveQueue : [currentDrive]);
    },
    [externalItems, play]
  );

  const playYouTube = useCallback(
    (item: ExternalMediaItem) => {
      // Pause global audio player so two sound sources never overlap.
      pause();
      setActiveYouTube(item);
      setDrawerTab("youtube");
      setDrawerOpen(true);
    },
    [pause]
  );

  const value = useMemo<OfflineState>(
    () => ({
      isOnline,
      drawerOpen,
      setDrawerOpen,
      drawerTab,
      setDrawerTab,
      savedTracks,
      savedIds,
      unseenOfflineCount,
      markOfflineSeen,
      savingIds,
      externalItems,
      activeYouTube,
      setActiveYouTube,
      storageUsage,
      storageQuota,
      lastError,
      lastNotice,
      clearMessages,
      saveTrackOffline,
      saveLocalFileOffline,
      removeOffline,
      clearAllOffline,
      toggleTrackOffline,
      addGoogleDriveLink,
      addYouTubeLink,
      removeExternal,
      playOffline,
      playAllOffline,
      playGoogleDrive,
      playYouTube,
    }),
    [
      isOnline,
      drawerOpen,
      drawerTab,
      savedTracks,
      savedIds,
      unseenOfflineCount,
      markOfflineSeen,
      savingIds,
      externalItems,
      activeYouTube,
      storageUsage,
      storageQuota,
      lastError,
      lastNotice,
      clearMessages,
      saveTrackOffline,
      saveLocalFileOffline,
      removeOffline,
      clearAllOffline,
      toggleTrackOffline,
      addGoogleDriveLink,
      addYouTubeLink,
      removeExternal,
      playOffline,
      playAllOffline,
      playGoogleDrive,
      playYouTube,
    ]
  );

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}

export function useOffline() {
  const ctx = useContext(OfflineContext);
  if (!ctx) throw new Error("useOffline must be used inside OfflineProvider");
  return ctx;
}
