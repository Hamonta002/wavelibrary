import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { usePlayer } from "@/components/music/player-context";

const PRESENCE_CHANNEL = "wavelibrary-live-presence";
const VISITOR_KEY = "wavelibrary-presence-tab-id";

interface PresencePayload {
  listening: boolean;
  trackId: string | null;
  trackTitle: string | null;
  trackArtist: string | null;
}

export interface LiveTrackCount {
  key: string;
  title: string;
  artist: string;
  listeners: number;
}

export interface LivePresenceStats {
  connected: boolean;
  onlineCount: number;
  listeningCount: number;
  activeTracks: LiveTrackCount[];
}

const INITIAL_STATS: LivePresenceStats = {
  connected: false,
  onlineCount: 0,
  listeningCount: 0,
  activeTracks: [],
};

// Shared in-memory snapshot so Admin Overview reads from the single app-wide channel
// without creating/removing duplicate Supabase Realtime channels on navigation.
let latestStats: LivePresenceStats = INITIAL_STATS;
const subscribers = new Set<(stats: LivePresenceStats) => void>();

function publishStats(next: LivePresenceStats) {
  latestStats = next;
  for (const cb of subscribers) cb(next);
}

function getTabVisitorId(): string {
  try {
    const existing = window.sessionStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    window.sessionStorage.setItem(VISITOR_KEY, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

function isPrivateTrackId(id: string | undefined): boolean {
  if (!id) return true;
  return id.startsWith("local-") || id.startsWith("gdrive-") || id.startsWith("yt-");
}

function computeStats(channel: RealtimeChannel, connected: boolean): LivePresenceStats {
  const state = channel.presenceState<PresencePayload>();
  let onlineCount = 0;
  let listeningCount = 0;
  const trackMap = new Map<string, LiveTrackCount>();

  for (const entries of Object.values(state)) {
    if (!Array.isArray(entries) || entries.length === 0) continue;
    onlineCount += 1;
    const latest = entries[entries.length - 1];
    if (!latest?.listening) continue;
    listeningCount += 1;

    if (latest.trackId && latest.trackTitle) {
      const existing = trackMap.get(latest.trackId) ?? {
        key: latest.trackId,
        title: latest.trackTitle,
        artist: latest.trackArtist || "WaveLibrary Artist",
        listeners: 0,
      };
      existing.listeners += 1;
      trackMap.set(latest.trackId, existing);
    }
  }

  const activeTracks = Array.from(trackMap.values())
    .sort((a, b) => b.listeners - a.listeners || a.title.localeCompare(b.title))
    .slice(0, 5);

  return { connected, onlineCount, listeningCount, activeTracks };
}

/**
 * Invisible global tracker mounted once inside __root.tsx.
 * Publishes anonymous online + listening state only (no emails, user IDs, or private filenames).
 */
export function PresenceTracker() {
  const { current, isPlaying } = usePlayer();
  const channelRef = useRef<RealtimeChannel | null>(null);
  const subscribedRef = useRef(false);
  const latestPayloadRef = useRef<PresencePayload>({
    listening: false,
    trackId: null,
    trackTitle: null,
    trackArtist: null,
  });

  useEffect(() => {
    const isPrivate = isPrivateTrackId(current?.id);
    const payload: PresencePayload = {
      listening: Boolean(isPlaying && current),
      trackId: !isPrivate && current ? current.id : null,
      trackTitle: !isPrivate && current && isPlaying ? current.title : null,
      trackArtist: !isPrivate && current && isPlaying ? current.artist : null,
    };
    latestPayloadRef.current = payload;

    if (subscribedRef.current && channelRef.current) {
      void channelRef.current.track(payload);
    }
  }, [current, isPlaying]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const key = getTabVisitorId();
    const channel = supabase.channel(PRESENCE_CHANNEL, {
      config: { presence: { key } },
    });
    channelRef.current = channel;

    const sync = () => publishStats(computeStats(channel, true));

    channel
      .on("presence", { event: "sync" }, sync)
      .on("presence", { event: "join" }, sync)
      .on("presence", { event: "leave" }, sync)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          subscribedRef.current = true;
          void channel.track(latestPayloadRef.current);
          sync();
        } else {
          subscribedRef.current = false;
          if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            publishStats({ ...latestStats, connected: false });
          }
        }
      });

    return () => {
      subscribedRef.current = false;
      channelRef.current = null;
      publishStats(INITIAL_STATS);
      void channel.untrack().catch(() => undefined);
      void supabase.removeChannel(channel);
    };
  }, []);

  return null;
}

/**
 * Reads live online & currently listening counts from the single shared presence channel.
 */
export function useLivePresenceStats(): LivePresenceStats {
  const [stats, setStats] = useState<LivePresenceStats>(latestStats);

  useEffect(() => {
    setStats(latestStats);
    subscribers.add(setStats);
    return () => {
      subscribers.delete(setStats);
    };
  }, []);

  return stats;
}
