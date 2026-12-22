import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import type { Track } from "@/lib/types";
import { canPlay } from "@/lib/track-mapping";
import { getOfflineTrackRecord } from "@/lib/offline-storage";
import { requestPreviewSignedUrl } from "@/lib/track-audio-client";
import { getPreviewUrl } from "@/lib/tracks.functions";

export type PlayerMode = "bar" | "top" | "floating";

const MODE_STORAGE_KEY = "wavelibrary-player-mode";
const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;
const SIGNED_URL_CACHE_MS = 20 * 60 * 1000; // 20 min (well below 60-min server expiry)

function isPlayerMode(value: unknown): value is PlayerMode {
  return value === "bar" || value === "top" || value === "floating";
}

/**
 * Returns ONLY http(s) artwork URLs for the OS notification center / lock screen.
 * Android SystemUI runs outside the browser renderer and often fails to decode `blob:` URLs.
 */
function buildMediaArtwork(coverUrl: string | undefined, categorySlug: string | undefined): MediaImage[] {
  if (typeof window === "undefined") return [];
  let src: string | null = null;
  if (coverUrl) {
    try {
      const resolved = new URL(coverUrl, window.location.origin);
      if (resolved.protocol === "https:" || resolved.protocol === "http:") {
        src = resolved.href;
      }
    } catch {
      src = null;
    }
  }
  if (!src) {
    const safeSlug = categorySlug && /^[a-z0-9-]+$/.test(categorySlug) ? categorySlug : "ambient";
    try {
      src = new URL(`/images/covers/${safeSlug}.jpg`, window.location.origin).href;
    } catch {
      return [];
    }
  }

  const base = src.split("?")[0]?.toLowerCase() ?? "";
  const type = base.endsWith(".png")
    ? "image/png"
    : base.endsWith(".webp")
      ? "image/webp"
      : base.endsWith(".svg")
        ? "image/svg+xml"
        : "image/jpeg";

  return [
    { src, sizes: "96x96", type },
    { src, sizes: "192x192", type },
    { src, sizes: "512x512", type },
  ];
}

function setMediaAction(
  action: MediaSessionAction,
  handler: MediaSessionActionHandler | null
) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.setActionHandler(action, handler);
  } catch {
    // Ignore unsupported actions on older mobile browsers.
  }
}

function syncMediaPositionState(audio: HTMLAudioElement | null, fallbackRate = 1) {
  if (
    !audio ||
    typeof navigator === "undefined" ||
    !("mediaSession" in navigator) ||
    typeof navigator.mediaSession.setPositionState !== "function"
  ) {
    return;
  }
  const dur = audio.duration;
  if (!Number.isFinite(dur) || dur <= 0) return;
  const pos = Number.isFinite(audio.currentTime)
    ? Math.max(0, Math.min(dur, audio.currentTime))
    : 0;
  const rate =
    Number.isFinite(audio.playbackRate) && audio.playbackRate > 0
      ? audio.playbackRate
      : fallbackRate;
  try {
    navigator.mediaSession.setPositionState({
      duration: dur,
      playbackRate: rate,
      position: pos,
    });
  } catch {
    // Ignore invalid state errors on some mobile browsers.
  }
}

function syncMediaPlaybackState(state: MediaSessionPlaybackState) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.playbackState = state;
  } catch {
    // Ignore.
  }
}

function syncMediaMetadata(track: Track | null) {
  if (
    typeof navigator === "undefined" ||
    !("mediaSession" in navigator) ||
    typeof MediaMetadata === "undefined"
  ) {
    return;
  }
  if (!track) {
    navigator.mediaSession.metadata = null;
    syncMediaPlaybackState("none");
    return;
  }
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title || "Untitled Track",
      artist: track.artist || "WaveLibrary Artist",
      album: track.genre ? `WaveLibrary · ${track.genre}` : "WaveLibrary",
      artwork: buildMediaArtwork(track.coverUrl, track.categorySlug),
    });
  } catch {
    // Ignore metadata errors on restricted browsers.
  }
}

interface PlayerState {
  current: Track | null;
  queue: Track[];
  isPlaying: boolean;
  loading: boolean;
  progress: number;
  duration: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  mode: PlayerMode;
  setMode: (mode: PlayerMode) => void;
  cyclePlaybackRate: () => void;
  /** True when the current track's audio file failed to load. */
  error: boolean;
  /** Friendly error message when preview loading fails. */
  errorMessage: string | null;
  hasPrev: boolean;
  hasNext: boolean;
  /** Starts a track; checks IndexedDB offline cache first before calling the server. */
  play: (track: Track, queue?: Track[], onPlayed?: () => void) => void;
  toggle: (track?: Track, queue?: Track[], onPlayed?: () => void) => void;
  pause: () => void;
  next: () => void;
  prev: () => void;
  seek: (sec: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  close: () => void;
}

const PlayerContext = createContext<PlayerState | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentRef = useRef<Track | null>(null);
  const queueRef = useRef<Track[]>([]);
  const activeObjectUrlRef = useRef<string | null>(null);
  const urlCacheRef = useRef<Map<string, { url: string; expiresAt: number }>>(new Map());
  const offlineBlobCacheRef = useRef<Map<string, Blob>>(new Map());
  const queryClient = useQueryClient();

  const [current, setCurrent] = useState<Track | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVol] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [mode, setModeState] = useState<PlayerMode>("bar");
  const [error, setError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const fetchPreview = useServerFn(getPreviewUrl);
  const fetchRef = useRef(fetchPreview);
  fetchRef.current = fetchPreview;
  const requestRef = useRef(0);

  const revokeObjectUrl = useCallback(() => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }, []);

  /**
   * Warms the adjacent prev/next tracks into memory (IndexedDB Blob or signed URL)
   * so pressing Next/Previous on a locked screen swaps `audio.src` synchronously
   * without losing the OS user-gesture token or dropping the notification bar.
   */
  const prefetchAdjacentTracks = useCallback((activeTrack: Track) => {
    const q = queueRef.current;
    const idx = q.findIndex((t) => t.id === activeTrack.id);
    if (idx < 0) return;

    const candidates = [q[idx + 1], q[idx - 1]].filter((t): t is Track => Boolean(t && canPlay(t)));
    // Keep offline blob cache bounded to a few adjacent tracks.
    const keepIds = new Set([activeTrack.id, ...candidates.map((t) => t.id)]);
    for (const cachedId of offlineBlobCacheRef.current.keys()) {
      if (!keepIds.has(cachedId)) offlineBlobCacheRef.current.delete(cachedId);
    }

    for (const candidate of candidates) {
      if (candidate.audioUrl) continue;
      void getOfflineTrackRecord(candidate.id)
        .then((record) => {
          if (record?.audioBlob) {
            offlineBlobCacheRef.current.set(candidate.id, record.audioBlob);
            return;
          }
          if (typeof navigator !== "undefined" && navigator.onLine === false) return;
          const cached = urlCacheRef.current.get(candidate.id);
          if (cached && cached.expiresAt > Date.now()) return;
          void requestPreviewSignedUrl(candidate.id, fetchRef.current)
            .then((url) => {
              urlCacheRef.current.set(candidate.id, {
                url,
                expiresAt: Date.now() + SIGNED_URL_CACHE_MS,
              });
            })
            .catch(() => {
              // Silent background prefetch failure is safe; live play retries.
            });
        })
        .catch(() => {
          // Ignore prefetch errors.
        });
    }
  }, []);

  // Hydrate preferred player mode on the client only to avoid SSR mismatch.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MODE_STORAGE_KEY);
      if (isPlayerMode(saved)) {
        setModeState(saved);
      }
    } catch {
      // Ignore blocked storage.
    }
  }, []);

  const setMode = useCallback((nextMode: PlayerMode) => {
    setModeState(nextMode);
    try {
      window.localStorage.setItem(MODE_STORAGE_KEY, nextMode);
    } catch {
      // Ignore blocked storage.
    }
  }, []);

  const cyclePlaybackRate = useCallback(() => {
    setPlaybackRateState((prev) => {
      const idx = SPEED_OPTIONS.indexOf(prev as (typeof SPEED_OPTIONS)[number]);
      const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length] ?? 1;
      playbackRateRef.current = next;
      const a = audioRef.current;
      if (a) {
        a.playbackRate = next;
        syncMediaPositionState(a, next);
      }
      return next;
    });
  }, []);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const play = useCallback(
    (track: Track, list?: Track[], onPlayed?: () => void) => {
      const a = audioRef.current;
      if (!a || !canPlay(track)) return;
      if (list) {
        const playable = list.filter(canPlay);
        queueRef.current = playable;
        setQueue(playable);
      } else if (!queueRef.current.some((t) => t.id === track.id)) {
        const nextQueue = [track, ...queueRef.current];
        queueRef.current = nextQueue;
        setQueue(nextQueue);
      }

      const changed = currentRef.current?.id !== track.id;
      currentRef.current = track;
      setCurrent(track);
      setError(false);
      setErrorMessage(null);
      syncMediaMetadata(track);

      if (!changed && a.src) {
        void a.play().catch(() => {
          setIsPlaying(false);
          syncMediaPlaybackState("paused");
        });
        prefetchAdjacentTracks(track);
        return;
      }

      const request = ++requestRef.current;

      // Swap src directly WITHOUT calling removeAttribute("src") first, so mobile OS
      // lock screens & notification centers keep the media session alive across track switches.
      const swapAndPlay = (url: string, isObjectUrl = false) => {
        const prevObjectUrl = activeObjectUrlRef.current;
        activeObjectUrlRef.current = isObjectUrl ? url : null;
        a.src = url;
        a.playbackRate = playbackRateRef.current;
        syncMediaPlaybackState("playing");
        if (prevObjectUrl && prevObjectUrl !== url) {
          URL.revokeObjectURL(prevObjectUrl);
        }
        void a
          .play()
          .then(() => {
            if (requestRef.current === request) {
              setLoading(false);
              syncMediaPlaybackState("playing");
              syncMediaPositionState(a, playbackRateRef.current);
            }
          })
          .catch(() => {
            if (requestRef.current === request) {
              setLoading(false);
              setIsPlaying(false);
              syncMediaPlaybackState("paused");
            }
          });
        prefetchAdjacentTracks(track);
      };

      setProgress(0);
      setDuration(0);

      // Synchronous fast paths (critical for Android/iOS locked-screen Next/Prev & auto-advance!):
      if (track.audioUrl) {
        setLoading(true);
        swapAndPlay(track.audioUrl, false);
        return;
      }

      const prefetchedBlob = offlineBlobCacheRef.current.get(track.id);
      if (prefetchedBlob) {
        setLoading(true);
        swapAndPlay(URL.createObjectURL(prefetchedBlob), true);
        return;
      }

      const cachedOnline = urlCacheRef.current.get(track.id);
      if (cachedOnline && cachedOnline.expiresAt > Date.now()) {
        setLoading(true);
        swapAndPlay(cachedOnline.url, false);
        return;
      }

      // Cold path: keep the existing audio element src alive while fetching (never strip src!).
      setLoading(true);
      void getOfflineTrackRecord(track.id)
        .then((offlineRecord) => {
          if (requestRef.current !== request) return;
          if (offlineRecord?.audioBlob) {
            offlineBlobCacheRef.current.set(track.id, offlineRecord.audioBlob);
            swapAndPlay(URL.createObjectURL(offlineRecord.audioBlob), true);
            return;
          }

          if (typeof navigator !== "undefined" && navigator.onLine === false) {
            a.pause();
            setLoading(false);
            setIsPlaying(false);
            setError(true);
            setErrorMessage(
              "You're offline. Save this track offline first to listen without Wi-Fi."
            );
            syncMediaPlaybackState("paused");
            return;
          }

          requestPreviewSignedUrl(track.id, fetchRef.current)
            .then((url) => {
              if (requestRef.current !== request) return;
              urlCacheRef.current.set(track.id, {
                url,
                expiresAt: Date.now() + SIGNED_URL_CACHE_MS,
              });
              swapAndPlay(url, false);
              onPlayed?.();
              void queryClient.invalidateQueries({ queryKey: ["catalogue"] });
            })
            .catch((err: unknown) => {
              if (requestRef.current !== request) return;
              a.pause();
              setLoading(false);
              setIsPlaying(false);
              setError(true);
              setErrorMessage(
                err instanceof Error ? err.message : "This audio preview couldn't be loaded."
              );
              syncMediaPlaybackState("paused");
            });
        })
        .catch(() => {
          if (requestRef.current !== request) return;
          requestPreviewSignedUrl(track.id, fetchRef.current)
            .then((url) => {
              if (requestRef.current !== request) return;
              urlCacheRef.current.set(track.id, {
                url,
                expiresAt: Date.now() + SIGNED_URL_CACHE_MS,
              });
              swapAndPlay(url, false);
              onPlayed?.();
            })
            .catch((err: unknown) => {
              if (requestRef.current !== request) return;
              a.pause();
              setLoading(false);
              setIsPlaying(false);
              setError(true);
              setErrorMessage(
                err instanceof Error ? err.message : "This audio preview couldn't be loaded."
              );
              syncMediaPlaybackState("paused");
            });
        });
    },
    [prefetchAdjacentTracks, queryClient]
  );

  const step = useCallback(
    (dir: 1 | -1) => {
      const cur = currentRef.current;
      if (!cur) return;
      const q = queueRef.current;
      const i = q.findIndex((t) => t.id === cur.id);
      if (i < 0 || q.length === 0) return;
      const target = q[i + dir];
      if (target) play(target);
    },
    [play]
  );

  const stepRef = useRef(step);
  stepRef.current = step;

  // Bind audio element events ONCE for the app lifetime.
  // Keeping a single mounted <audio> element prevents playback speed changes or re-renders
  // from tearing down the mobile notification bar or stacking duplicate event listeners.
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = 0.8;
    a.preload = "auto";

    const onTime = () => setProgress(a.currentTime);
    const onMeta = () => {
      setDuration(Number.isFinite(a.duration) ? a.duration : 0);
      syncMediaPositionState(a, playbackRateRef.current);
    };
    const onWaiting = () => setLoading(true);
    const onCanPlay = () => setLoading(false);
    const onPlay = () => {
      setIsPlaying(true);
      setLoading(false);
      syncMediaPlaybackState("playing");
      syncMediaPositionState(a, playbackRateRef.current);
    };
    const onPause = () => {
      setIsPlaying(false);
      syncMediaPlaybackState(currentRef.current ? "paused" : "none");
      syncMediaPositionState(a, playbackRateRef.current);
    };
    const onSeeked = () => {
      setProgress(a.currentTime);
      syncMediaPositionState(a, playbackRateRef.current);
    };
    const onRateChange = () => {
      syncMediaPositionState(a, playbackRateRef.current);
    };
    const onEnded = () => {
      setIsPlaying(false);
      const q = queueRef.current;
      const cur = currentRef.current;
      const idx = cur ? q.findIndex((t) => t.id === cur.id) : -1;
      if (idx >= 0 && idx < q.length - 1) {
        stepRef.current(1);
      } else {
        syncMediaPlaybackState("paused");
        syncMediaPositionState(a, playbackRateRef.current);
      }
    };
    const onError = () => {
      if (currentRef.current) {
        setLoading(false);
        setError(true);
        setErrorMessage(
          "This audio couldn't be loaded. Check your connection or Google Drive sharing settings."
        );
        setIsPlaying(false);
        syncMediaPlaybackState("paused");
      }
    };

    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("durationchange", onMeta);
    a.addEventListener("waiting", onWaiting);
    a.addEventListener("canplay", onCanPlay);
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    a.addEventListener("seeked", onSeeked);
    a.addEventListener("ratechange", onRateChange);
    a.addEventListener("ended", onEnded);
    a.addEventListener("error", onError);

    return () => {
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("durationchange", onMeta);
      a.removeEventListener("waiting", onWaiting);
      a.removeEventListener("canplay", onCanPlay);
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onPause);
      a.removeEventListener("seeked", onSeeked);
      a.removeEventListener("ratechange", onRateChange);
      a.removeEventListener("ended", onEnded);
      a.removeEventListener("error", onError);
      a.pause();
      revokeObjectUrl();
    };
  }, [revokeObjectUrl]);

  const toggle = useCallback(
    (track?: Track, list?: Track[], onPlayed?: () => void) => {
      const a = audioRef.current;
      if (!a) return;
      if (track && (track.id !== currentRef.current?.id || !a.src)) {
        return play(track, list, onPlayed);
      }
      if (!currentRef.current) return;
      if (a.paused) {
        void a.play().catch(() => {
          setIsPlaying(false);
          syncMediaPlaybackState("paused");
        });
      } else {
        a.pause();
      }
    },
    [play]
  );

  const close = useCallback(() => {
    const a = audioRef.current;
    ++requestRef.current;
    if (a) {
      a.pause();
      a.removeAttribute("src");
      a.load();
    }
    revokeObjectUrl();
    currentRef.current = null;
    setCurrent(null);
    setIsPlaying(false);
    setLoading(false);
    setProgress(0);
    setDuration(0);
    setError(false);
    setErrorMessage(null);
    syncMediaMetadata(null);
  }, [revokeObjectUrl]);

  const index = current ? queue.findIndex((t) => t.id === current.id) : -1;
  const hasPrev = index > 0;
  const hasNext = index >= 0 && index < queue.length - 1;
  const hasPrevRef = useRef(hasPrev);
  hasPrevRef.current = hasPrev;
  const hasNextRef = useRef(hasNext);
  hasNextRef.current = hasNext;

  const registerMediaActions = useCallback(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;

    setMediaAction("play", () => {
      const a = audioRef.current;
      if (a && currentRef.current) {
        void a.play().catch(() => {
          setIsPlaying(false);
          syncMediaPlaybackState("paused");
        });
      }
    });
    setMediaAction("pause", () => audioRef.current?.pause());
    setMediaAction(
      "previoustrack",
      currentRef.current
        ? () => {
            const a = audioRef.current;
            if (!a) return;
            if (a.currentTime > 3 || !hasPrevRef.current) {
              a.currentTime = 0;
              syncMediaPositionState(a, playbackRateRef.current);
            } else {
              stepRef.current(-1);
            }
          }
        : null
    );
    setMediaAction(
      "nexttrack",
      currentRef.current && hasNextRef.current ? () => stepRef.current(1) : null
    );
    setMediaAction("seekbackward", (details) => {
      const a = audioRef.current;
      if (!a || !currentRef.current) return;
      const offset = details.seekOffset ?? 10;
      a.currentTime = Math.max(0, a.currentTime - offset);
      syncMediaPositionState(a, playbackRateRef.current);
    });
    setMediaAction("seekforward", (details) => {
      const a = audioRef.current;
      if (!a || !currentRef.current) return;
      const offset = details.seekOffset ?? 10;
      const max = Number.isFinite(a.duration) ? a.duration : a.currentTime + offset;
      a.currentTime = Math.min(max, a.currentTime + offset);
      syncMediaPositionState(a, playbackRateRef.current);
    });
    setMediaAction("seekto", (details) => {
      const a = audioRef.current;
      if (!a || !currentRef.current || typeof details.seekTime !== "number") return;
      const max = Number.isFinite(a.duration) ? a.duration : details.seekTime;
      const nextTime = Math.max(0, Math.min(max, details.seekTime));
      if (details.fastSeek && typeof a.fastSeek === "function") {
        a.fastSeek(nextTime);
      } else {
        a.currentTime = nextTime;
      }
      syncMediaPositionState(a, playbackRateRef.current);
    });
    setMediaAction("stop", () => {
      const a = audioRef.current;
      if (!a) return;
      a.pause();
      a.currentTime = 0;
      syncMediaPlaybackState("paused");
      syncMediaPositionState(a, playbackRateRef.current);
    });
  }, []);

  // Re-register Media Session handlers whenever the active track or queue edges change,
  // and re-sync when returning from lock screen / background tab.
  useEffect(() => {
    registerMediaActions();
    if (!current) {
      syncMediaMetadata(null);
      return;
    }
    syncMediaMetadata(current);
    const a = audioRef.current;
    if (a) {
      syncMediaPlaybackState(a.paused ? "paused" : "playing");
      syncMediaPositionState(a, playbackRateRef.current);
    }
  }, [current, hasPrev, hasNext, registerMediaActions]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisibilityChange = () => {
      if (!currentRef.current) return;
      registerMediaActions();
      syncMediaMetadata(currentRef.current);
      const a = audioRef.current;
      if (a) {
        syncMediaPlaybackState(a.paused ? "paused" : "playing");
        syncMediaPositionState(a, playbackRateRef.current);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [registerMediaActions]);

  // Keep notification center cleaned up only when the provider actually unmounts.
  useEffect(() => {
    return () => {
      const actions: MediaSessionAction[] = [
        "play",
        "pause",
        "previoustrack",
        "nexttrack",
        "seekbackward",
        "seekforward",
        "seekto",
        "stop",
      ];
      for (const action of actions) setMediaAction(action, null);
    };
  }, []);

  const value = useMemo<PlayerState>(
    () => ({
      current,
      queue,
      isPlaying,
      loading,
      progress,
      duration,
      volume,
      muted,
      playbackRate,
      mode,
      setMode,
      cyclePlaybackRate,
      error,
      errorMessage,
      hasPrev,
      hasNext,
      play,
      toggle,
      pause,
      next: () => step(1),
      prev: () => {
        const a = audioRef.current;
        if (!a) return;
        if (a.currentTime > 3 || !hasPrev) {
          a.currentTime = 0;
          syncMediaPositionState(a, playbackRateRef.current);
        } else {
          step(-1);
        }
      },
      seek: (sec) => {
        const a = audioRef.current;
        if (a && currentRef.current) {
          a.currentTime = sec;
          syncMediaPositionState(a, playbackRateRef.current);
        }
      },
      setVolume: (v) => {
        setVol(v);
        setMuted(false);
        if (audioRef.current) {
          audioRef.current.volume = v;
          audioRef.current.muted = false;
        }
      },
      toggleMute: () => {
        const a = audioRef.current;
        if (!a) return;
        a.muted = !a.muted;
        setMuted(a.muted);
      },
      close,
    }),
    [
      current,
      queue,
      isPlaying,
      loading,
      progress,
      duration,
      volume,
      muted,
      playbackRate,
      mode,
      setMode,
      cyclePlaybackRate,
      error,
      errorMessage,
      hasPrev,
      hasNext,
      play,
      toggle,
      pause,
      step,
      close,
    ]
  );

  return (
    <PlayerContext.Provider value={value}>
      {/* Mounted once in DOM so mobile browsers keep background & lock-screen audio alive */}
      <audio ref={audioRef} playsInline preload="auto" aria-hidden="true" className="hidden" />
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside PlayerProvider");
  return ctx;
}
