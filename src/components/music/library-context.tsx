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
import { supabase } from "@/integrations/supabase/client";
import {
  fetchSyncedLibrary,
  syncAddPlaylistTrack,
  syncCreatePlaylist,
  syncDeletePlaylist,
  syncFavoriteToggle,
  syncRemovePlaylistTrack,
  syncRenamePlaylist,
} from "@/lib/community";
import { usePlayer } from "./player-context";

export interface UserPlaylist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: string;
  updatedAt: string;
}

export type LibraryDrawerTab = "favorites" | "playlists" | "artist";
export type CommunityTab = "all" | "showcase" | "request" | "tips" | "general" | "artists" | "moderation";

interface StoredLibraryState {
  favoriteIds: string[];
  playlists: UserPlaylist[];
  recentTrackIds: string[];
}

const STORAGE_KEY = "wavelibrary-user-library-v1";
const COMMUNITY_SEEN_KEY = "wavelibrary-community-last-seen-v1";
const FAVORITES_SEEN_KEY = "wavelibrary-seen-favorites-v1";
const SUBMISSIONS_SEEN_KEY = "wavelibrary-seen-submissions-v1";
const MAX_RECENT = 20;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const EMPTY_STATE: StoredLibraryState = {
  favoriteIds: [],
  playlists: [],
  recentTrackIds: [],
};

function readStoredLibrary(): StoredLibraryState {
  if (typeof window === "undefined") return EMPTY_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<StoredLibraryState>;
    return {
      favoriteIds: Array.isArray(parsed.favoriteIds)
        ? parsed.favoriteIds.filter((id): id is string => typeof id === "string")
        : [],
      playlists: Array.isArray(parsed.playlists)
        ? parsed.playlists.filter(
            (p): p is UserPlaylist =>
              Boolean(
                p && typeof p.id === "string" && typeof p.name === "string" && Array.isArray(p.trackIds)
              )
          )
        : [],
      recentTrackIds: Array.isArray(parsed.recentTrackIds)
        ? parsed.recentTrackIds.filter((id): id is string => typeof id === "string")
        : [],
    };
  } catch {
    return EMPTY_STATE;
  }
}

function writeStoredLibrary(state: StoredLibraryState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

interface LibraryContextValue {
  syncUserId: string | null;
  cloudSynced: boolean;
  favoriteIds: Set<string>;
  favoriteList: string[];
  playlists: UserPlaylist[];
  playlistTrackIds: Set<string>;
  recentTrackIds: string[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  drawerTab: LibraryDrawerTab;
  setDrawerTab: (tab: LibraryDrawerTab) => void;
  studioOpen: boolean;
  setStudioOpen: (open: boolean) => void;
  communityOpen: boolean;
  setCommunityOpen: (open: boolean) => void;
  communityTab: CommunityTab;
  setCommunityTab: (tab: CommunityTab) => void;
  openCommunity: (tab?: CommunityTab) => void;
  communityLastSeenAt: string | null;
  markCommunitySeen: () => void;
  unseenFavoriteCount: number;
  markFavoritesSeen: () => void;
  seenSubmissionsCount: number;
  markSubmissionsSeen: (count: number) => void;
  syncSubmissionsSeenFloor: (count: number) => void;
  activeArtist: string | null;
  openArtistProfile: (artistName: string) => void;
  isFavorite: (trackId: string) => boolean;
  toggleFavorite: (trackId: string) => void;
  recordRecentPlay: (trackId: string) => void;
  createPlaylist: (name: string) => UserPlaylist | null;
  renamePlaylist: (playlistId: string, name: string) => void;
  deletePlaylist: (playlistId: string) => void;
  addToPlaylist: (playlistId: string, trackId: string) => void;
  removeFromPlaylist: (playlistId: string, trackId: string) => void;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const { current } = usePlayer();
  const [state, setState] = useState<StoredLibraryState>(EMPTY_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<LibraryDrawerTab>("favorites");
  const [studioOpen, setStudioOpen] = useState(false);
  const [communityOpen, setCommunityOpen] = useState(false);
  const [communityTab, setCommunityTab] = useState<CommunityTab>("all");
  const [communityLastSeenAt, setCommunityLastSeenAt] = useState<string | null>(null);
  const [seenFavoriteIds, setSeenFavoriteIds] = useState<string[]>([]);
  const [seenSubmissionsCount, setSeenSubmissionsCount] = useState(0);
  const [activeArtist, setActiveArtist] = useState<string | null>(null);
  const [syncUserId, setSyncUserId] = useState<string | null>(null);
  const [cloudSynced, setCloudSynced] = useState(false);

  const cloudRef = useRef<{ userId: string | null; available: boolean }>({
    userId: null,
    available: false,
  });

  useEffect(() => {
    setState(readStoredLibrary());
    try {
      setCommunityLastSeenAt(window.localStorage.getItem(COMMUNITY_SEEN_KEY));
      const rawFavSeen = window.localStorage.getItem(FAVORITES_SEEN_KEY);
      if (rawFavSeen) {
        const parsed = JSON.parse(rawFavSeen) as unknown;
        if (Array.isArray(parsed)) {
          setSeenFavoriteIds(parsed.filter((id): id is string => typeof id === "string"));
        }
      }
      const rawSubSeen = Number(window.localStorage.getItem(SUBMISSIONS_SEEN_KEY));
      if (Number.isFinite(rawSubSeen) && rawSubSeen > 0) {
        setSeenSubmissionsCount(Math.trunc(rawSubSeen));
      }
    } catch {
      // Ignore storage access errors.
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    writeStoredLibrary(state);
  }, [hydrated, state]);

  // Listen to Supabase auth changes to seamlessly sync favorites & playlists across devices.
  useEffect(() => {
    let alive = true;
    const syncForUser = async (userId: string | null) => {
      if (!alive) return;
      setSyncUserId(userId);
      if (!userId) {
        cloudRef.current = { userId: null, available: false };
        setCloudSynced(false);
        return;
      }
      const remote = await fetchSyncedLibrary(userId);
      if (!alive) return;
      cloudRef.current = { userId, available: remote.available };
      setCloudSynced(remote.available);
      if (!remote.available) return;

      setState((prev) => {
        const mergedFavs = Array.from(new Set([...remote.favoriteIds, ...prev.favoriteIds]));
        const remotePlaylistIds = new Set(remote.playlists.map((p) => p.id));
        const localOnlyPlaylists = prev.playlists.filter((p) => !remotePlaylistIds.has(p.id));
        return {
          ...prev,
          favoriteIds: mergedFavs,
          playlists: [...remote.playlists, ...localOnlyPlaylists],
        };
      });
    };

    void supabase.auth.getSession().then(({ data }) => {
      void syncForUser(data.session?.user?.id ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => void syncForUser(session?.user?.id ?? null), 0);
    });

    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const toggleFavorite = useCallback((trackId: string) => {
    let shouldFav = false;
    setState((prev) => {
      const exists = prev.favoriteIds.includes(trackId);
      shouldFav = !exists;
      const favoriteIds = exists
        ? prev.favoriteIds.filter((id) => id !== trackId)
        : [trackId, ...prev.favoriteIds];
      return { ...prev, favoriteIds };
    });
    if (cloudRef.current.available && cloudRef.current.userId && UUID_RE.test(trackId)) {
      void syncFavoriteToggle(cloudRef.current.userId, trackId, shouldFav).catch(() => undefined);
    }
  }, []);

  const recordRecentPlay = useCallback((trackId: string) => {
    setState((prev) => {
      const recentTrackIds = [
        trackId,
        ...prev.recentTrackIds.filter((id) => id !== trackId),
      ].slice(0, MAX_RECENT);
      return { ...prev, recentTrackIds };
    });
  }, []);

  // Automatically record every track played in the global player for personalized recommendations.
  useEffect(() => {
    if (hydrated && current?.id) {
      recordRecentPlay(current.id);
    }
  }, [current?.id, hydrated, recordRecentPlay]);

  const createPlaylist = useCallback((rawName: string): UserPlaylist | null => {
    const name = rawName.trim().slice(0, 80);
    if (!name) return null;
    const now = new Date().toISOString();
    const playlist: UserPlaylist = {
      id: crypto.randomUUID(),
      name,
      trackIds: [],
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({ ...prev, playlists: [playlist, ...prev.playlists] }));
    if (cloudRef.current.available && cloudRef.current.userId) {
      void syncCreatePlaylist(cloudRef.current.userId, playlist.id, name).catch(() => undefined);
    }
    return playlist;
  }, []);

  const renamePlaylist = useCallback((playlistId: string, rawName: string) => {
    const name = rawName.trim().slice(0, 80);
    if (!name) return;
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) =>
        p.id === playlistId ? { ...p, name, updatedAt: now } : p
      ),
    }));
    if (cloudRef.current.available && UUID_RE.test(playlistId)) {
      void syncRenamePlaylist(playlistId, name).catch(() => undefined);
    }
  }, []);

  const deletePlaylist = useCallback((playlistId: string) => {
    setState((prev) => ({
      ...prev,
      playlists: prev.playlists.filter((p) => p.id !== playlistId),
    }));
    if (cloudRef.current.available && UUID_RE.test(playlistId)) {
      void syncDeletePlaylist(playlistId).catch(() => undefined);
    }
  }, []);

  const addToPlaylist = useCallback((playlistId: string, trackId: string) => {
    let nextPos = 0;
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) => {
        if (p.id !== playlistId || p.trackIds.includes(trackId)) return p;
        nextPos = p.trackIds.length;
        return { ...p, trackIds: [...p.trackIds, trackId], updatedAt: now };
      }),
    }));
    if (cloudRef.current.available && UUID_RE.test(playlistId) && UUID_RE.test(trackId)) {
      void syncAddPlaylistTrack(playlistId, trackId, nextPos).catch(() => undefined);
    }
  }, []);

  const removeFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) =>
        p.id === playlistId
          ? { ...p, trackIds: p.trackIds.filter((id) => id !== trackId), updatedAt: now }
          : p
      ),
    }));
    if (cloudRef.current.available && UUID_RE.test(playlistId) && UUID_RE.test(trackId)) {
      void syncRemovePlaylistTrack(playlistId, trackId).catch(() => undefined);
    }
  }, []);

  const openArtistProfile = useCallback((artistName: string) => {
    setActiveArtist(artistName);
    setDrawerTab("artist");
    setDrawerOpen(true);
  }, []);

  const markCommunitySeen = useCallback(() => {
    const now = new Date().toISOString();
    setCommunityLastSeenAt(now);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(COMMUNITY_SEEN_KEY, now);
      } catch {
        // Ignore storage errors.
      }
    }
  }, []);

  const markFavoritesSeen = useCallback(() => {
    const ids = state.favoriteIds;
    setSeenFavoriteIds(ids);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(FAVORITES_SEEN_KEY, JSON.stringify(ids));
      } catch {
        // Ignore storage errors.
      }
    }
  }, [state.favoriteIds]);

  const markSubmissionsSeen = useCallback((count: number) => {
    const safe = Math.max(0, Math.trunc(count) || 0);
    setSeenSubmissionsCount(safe);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(SUBMISSIONS_SEEN_KEY, String(safe));
      } catch {
        // Ignore storage errors.
      }
    }
  }, []);

  const syncSubmissionsSeenFloor = useCallback((currentCount: number) => {
    const safe = Math.max(0, Math.trunc(currentCount) || 0);
    setSeenSubmissionsCount((prev) => {
      if (safe >= prev) return prev;
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(SUBMISSIONS_SEEN_KEY, String(safe));
        } catch {
          // Ignore storage errors.
        }
      }
      return safe;
    });
  }, []);

  // Automatically clear the Favorites marker whenever the Favorites tab is opened/viewed.
  useEffect(() => {
    if (hydrated && drawerOpen && drawerTab === "favorites") {
      markFavoritesSeen();
    }
  }, [hydrated, drawerOpen, drawerTab, state.favoriteIds, markFavoritesSeen]);

  const seenFavoriteSet = useMemo(() => new Set(seenFavoriteIds), [seenFavoriteIds]);
  const unseenFavoriteCount = useMemo(
    () => state.favoriteIds.filter((id) => !seenFavoriteSet.has(id)).length,
    [state.favoriteIds, seenFavoriteSet]
  );

  const openCommunity = useCallback(
    (tab: CommunityTab = "all") => {
      setCommunityTab(tab);
      setCommunityOpen(true);
    },
    []
  );

  const favoriteIds = useMemo(() => new Set(state.favoriteIds), [state.favoriteIds]);
  const playlistTrackIds = useMemo(() => {
    const ids = new Set<string>();
    for (const p of state.playlists) {
      for (const id of p.trackIds) ids.add(id);
    }
    return ids;
  }, [state.playlists]);

  const isFavorite = useCallback((trackId: string) => favoriteIds.has(trackId), [favoriteIds]);

  const value = useMemo<LibraryContextValue>(
    () => ({
      syncUserId,
      cloudSynced,
      favoriteIds,
      favoriteList: state.favoriteIds,
      playlists: state.playlists,
      playlistTrackIds,
      recentTrackIds: state.recentTrackIds,
      drawerOpen,
      setDrawerOpen,
      drawerTab,
      setDrawerTab,
      studioOpen,
      setStudioOpen,
      communityOpen,
      setCommunityOpen,
      communityTab,
      setCommunityTab,
      openCommunity,
      communityLastSeenAt,
      markCommunitySeen,
      unseenFavoriteCount,
      markFavoritesSeen,
      seenSubmissionsCount,
      markSubmissionsSeen,
      syncSubmissionsSeenFloor,
      activeArtist,
      openArtistProfile,
      isFavorite,
      toggleFavorite,
      recordRecentPlay,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addToPlaylist,
      removeFromPlaylist,
    }),
    [
      syncUserId,
      cloudSynced,
      favoriteIds,
      state.favoriteIds,
      state.playlists,
      playlistTrackIds,
      state.recentTrackIds,
      drawerOpen,
      drawerTab,
      studioOpen,
      communityOpen,
      communityTab,
      openCommunity,
      communityLastSeenAt,
      markCommunitySeen,
      unseenFavoriteCount,
      markFavoritesSeen,
      seenSubmissionsCount,
      markSubmissionsSeen,
      syncSubmissionsSeenFloor,
      activeArtist,
      openArtistProfile,
      isFavorite,
      toggleFavorite,
      recordRecentPlay,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addToPlaylist,
      removeFromPlaylist,
    ]
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary must be used inside LibraryProvider");
  return ctx;
}
