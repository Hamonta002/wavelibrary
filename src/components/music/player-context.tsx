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

function isPlayerMode(value: unknown): value is PlayerMode {
  return value === "bar" || value === "top" || value === "floating";
}

function buildMediaArtwork(coverUrl: string | undefined, categorySlug: string | undefined): MediaImage[] {
  if (typeof window === "undefined") return [];
  let src: string | null = null;
  if (coverUrl) {
    try {
      const resolved = new URL(coverUrl, window.location.origin);
      if (resolved.protocol === "https:" || resolved.protocol === "http:" || resolved.protocol === "blob:") {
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
  try {
    navigator.mediaSession.setActionHandler(action, handler);
  } catch {
    // Ignore unsupported actions on older mobile browsers.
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
      if (audioRef.current) {
        audioRef.current.playbackRate = next;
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
      if (!changed && a.src) {
        void a.play().catch(() => setIsPlaying(false));
        return;
      }

      const request = ++requestRef.current;
      const start = (url: string, isObjectUrl = false) => {
        revokeObjectUrl();
        if (isObjectUrl) activeObjectUrlRef.current = url;
        a.src = url;
        a.playbackRate = playbackRate;
        void a
          .play()
          .then(() => {
            if (requestRef.current === request) setLoading(false);
          })
          .catch(() => {
            if (requestRef.current === request) {
              setLoading(false);
              setIsPlaying(false);
            }
          });
      };

      setProgress(0);
      setDuration(0);
      a.pause();
      a.removeAttribute("src");
      setLoading(true);

      // 1. Check IndexedDB offline cache first (instant playback, works with zero Wi-Fi!).
      void getOfflineTrackRecord(track.id)
        .then((offlineRecord) => {
          if (requestRef.current !== request) return;
          if (offlineRecord?.audioBlob) {
            const localUrl = URL.createObjectURL(offlineRecord.audioBlob);
            start(localUrl, true);
            return;
          }

          // 2. Direct external/demo audio URL (e.g. Google Drive stream or test fixture).
          if (track.audioUrl) {
            start(track.audioUrl, false);
            return;
          }

          // 3. Offline and not saved locally -> show honest friendly message.
          if (typeof navigator !== "undefined" && navigator.onLine === false) {
            setLoading(false);
            setError(true);
            setErrorMessage("You're offline. Save this track offline first to listen without Wi-Fi.");
            return;
          }

          // 4. Online library track -> fetch short-lived signed URL from server/Edge Function.
          requestPreviewSignedUrl(track.id, fetchRef.current)
            .then((url) => {
              if (requestRef.current !== request) return;
              start(url, false);
              onPlayed?.();
              void queryClient.invalidateQueries({ queryKey: ["catalogue"] });
            })
            .catch((err: unknown) => {
              if (requestRef.current !== request) return;
              setLoading(false);
              setError(true);
              setErrorMessage(
                err instanceof Error ? err.message : "This audio preview couldn't be loaded."
              );
            });
        })
        .catch(() => {
          if (requestRef.current !== request) return;
          if (track.audioUrl) {
            start(track.audioUrl, false);
            return;
          }
          requestPreviewSignedUrl(track.id, fetchRef.current)
            .then((url) => {
              if (requestRef.current !== request) return;
              start(url, false);
              onPlayed?.();
            })
            .catch((err: unknown) => {
              if (requestRef.current !== request) return;
              setLoading(false);
              setError(true);
              setErrorMessage(
                err instanceof Error ? err.message : "This audio preview couldn't be loaded."
              );
            });
        });
    },
    [playbackRate, queryClient, revokeObjectUrl]
  );

  const step = useCallback(
    (dir: 1 | -1) => {
      const cur = currentRef.current;
      if (!cur) return;
      const i = queueRef.current.findIndex((t) => t.id === cur.id);
      const target = i >= 0 ? queueRef.current[i + dir] : undefined;
      if (target) play(target);
    },
    [play]
  );

  useEffect(() => {
    const a = new Audio();
    a.preload = "none";
    a.volume = 0.8;
    audioRef.current = a;
    const onTime = () => setProgress(a.currentTime);
    const onMeta = () => setDuration(Number.isFinite(a.duration) ? a.duration : 0);
    const onWaiting = () => setLoading(true);
    const onCanPlay = () => setLoading(false);
    const onPlay = () => {
      setIsPlaying(true);
      setLoading(false);
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      step(1);
    };
    const onError = () => {
      if (currentRef.current) {
        setLoading(false);
        setError(true);
        setErrorMessage("This audio couldn't be loaded. Check your connection or Google Drive sharing settings.");
        setIsPlaying(false);
      }
    };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("durationchange", onMeta);
    a.addEventListener("waiting", onWaiting);
    a.addEventListener("canplay", onCanPlay);
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    a.addEventListener("ended", onEnded);
    a.addEventListener("error", onError);
    return () => {
      a.removeEventListener("error", onError);
      a.removeEventListener("waiting", onWaiting);
      a.removeEventListener("canplay", onCanPlay);
      a.pause();
      a.removeAttribute("src");
      revokeObjectUrl();
    };
  }, [step, revokeObjectUrl]);

  const toggle = useCallback(
    (track?: Track, list?: Track[], onPlayed?: () => void) => {
      const a = audioRef.current;
      if (!a) return;
      if (track && (track.id !== currentRef.current?.id || !a.src)) {
        return play(track, list, onPlayed);
      }
      if (!currentRef.current) return;
      if (a.paused) void a.play().catch(() => setIsPlaying(false));
      else a.pause();
    },
    [play]
  );

  const close = useCallback(() => {
    const a = audioRef.current;
    ++requestRef.current;
    if (a) {
      a.pause();
      a.removeAttribute("src");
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
  }, [revokeObjectUrl]);

  const index = current ? queue.findIndex((t) => t.id === current.id) : -1;
  const hasPrev = index > 0;
  const hasNext = index >= 0 && index < queue.length - 1;
  const hasPrevRef = useRef(hasPrev);
  hasPrevRef.current = hasPrev;
  const stepRef = useRef(step);
  stepRef.current = step;

  // Register Media Session controls once so phone notification centers & lock screens
  // display playback controls for online, offline, local, and Google Drive tracks.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;

    const actions: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      [
        "play",
        () => {
          const a = audioRef.current;
          if (a && currentRef.current) void a.play().catch(() => setIsPlaying(false));
        },
      ],
      ["pause", () => audioRef.current?.pause()],
      [
        "previoustrack",
        () => {
          const a = audioRef.current;
          if (!a) return;
          if (a.currentTime > 3 || !hasPrevRef.current) a.currentTime = 0;
          else stepRef.current(-1);
        },
      ],
      ["nexttrack", () => stepRef.current(1)],
      [
        "seekbackward",
        (details) => {
          const a = audioRef.current;
          if (!a || !currentRef.current) return;
          const offset = details.seekOffset ?? 10;
          a.currentTime = Math.max(0, a.currentTime - offset);
        },
      ],
      [
        "seekforward",
        (details) => {
          const a = audioRef.current;
          if (!a || !currentRef.current) return;
          const offset = details.seekOffset ?? 10;
          const max = Number.isFinite(a.duration) ? a.duration : a.currentTime + offset;
          a.currentTime = Math.min(max, a.currentTime + offset);
        },
      ],
      [
        "seekto",
        (details) => {
          const a = audioRef.current;
          if (!a || !currentRef.current || typeof details.seekTime !== "number") return;
          const max = Number.isFinite(a.duration) ? a.duration : details.seekTime;
          const nextTime = Math.max(0, Math.min(max, details.seekTime));
          if (details.fastSeek && typeof a.fastSeek === "function") {
            a.fastSeek(nextTime);
          } else {
            a.currentTime = nextTime;
          }
        },
      ],
      [
        "stop",
        () => {
          const a = audioRef.current;
          if (!a) return;
          a.pause();
          a.currentTime = 0;
        },
      ],
    ];

    for (const [action, handler] of actions) {
      setMediaAction(action, handler);
    }

    return () => {
      for (const [action] of actions) {
        setMediaAction(action, null);
      }
    };
  }, []);

  // Keep notification center metadata (title, artist, album, cover artwork) synced.
  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !("mediaSession" in navigator) ||
      typeof MediaMetadata === "undefined"
    ) {
      return;
    }

    if (!current) {
      navigator.mediaSession.metadata = null;
      try {
        navigator.mediaSession.playbackState = "none";
      } catch {
        // Ignore.
      }
      return;
    }

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title || "Untitled Track",
        artist: current.artist || "WaveLibrary Artist",
        album: current.genre ? `WaveLibrary · ${current.genre}` : "WaveLibrary",
        artwork: buildMediaArtwork(current.coverUrl, current.categorySlug),
      });
    } catch {
      // Ignore metadata errors on restricted browsers.
    }
  }, [current]);

  // Keep notification center play/pause icon in sync.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.playbackState = !current
        ? "none"
        : isPlaying
          ? "playing"
          : "paused";
    } catch {
      // Ignore.
    }
  }, [current, isPlaying]);

  // Keep notification center progress scrubber & duration synced.
  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !("mediaSession" in navigator) ||
      typeof navigator.mediaSession.setPositionState !== "function" ||
      !current
    ) {
      return;
    }
    if (!Number.isFinite(duration) || duration <= 0) return;
    const safePosition = Number.isFinite(progress)
      ? Math.max(0, Math.min(duration, progress))
      : 0;
    const safeRate = Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: safeRate,
        position: safePosition,
      });
    } catch {
      // Ignore invalid state errors on some mobile browsers.
    }
  }, [current, duration, progress, playbackRate]);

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
        if (a.currentTime > 3 || !hasPrev) a.currentTime = 0;
        else step(-1);
      },
      seek: (sec) => {
        if (audioRef.current && currentRef.current) audioRef.current.currentTime = sec;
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

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside PlayerProvider");
  return ctx;
}
