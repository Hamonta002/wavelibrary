import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  ExternalLink,
  Heart,
  ListMusic,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { catalogueQuery } from "@/lib/catalogue";
import {
  artistAvatarPublicUrl,
  fetchPublicArtistProfileByName,
  type ArtistProfile,
} from "@/lib/community";
import { formatCount, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLibrary } from "./library-context";
import { usePlayer } from "./player-context";

const inputCls =
  "h-9 w-full rounded-xl border border-input bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring/40";

const tabBtn = "flex-1 rounded-full px-3 py-1.5 text-xs font-medium transition-colors";

export function LibraryDrawer() {
  const {
    drawerOpen,
    setDrawerOpen,
    drawerTab,
    setDrawerTab,
    activeArtist,
    favoriteList,
    playlists,
    toggleFavorite,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    removeFromPlaylist,
    openArtistProfile,
  } = useLibrary();
  const { play } = usePlayer();
  const { data: allTracks = [] } = useQuery({
    ...catalogueQuery,
    enabled: drawerOpen,
  });

  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [artistProfile, setArtistProfile] = useState<ArtistProfile | null>(null);

  useEffect(() => {
    if (!drawerOpen || drawerTab !== "artist" || !activeArtist) {
      setArtistProfile(null);
      return;
    }
    let alive = true;
    void fetchPublicArtistProfileByName(activeArtist).then((res) => {
      if (alive) setArtistProfile(res);
    });
    return () => {
      alive = false;
    };
  }, [activeArtist, drawerOpen, drawerTab]);

  if (!drawerOpen) return null;

  const tracksById = new Map(allTracks.map((t) => [t.id, t]));
  const favoriteTracks = favoriteList
    .map((id) => tracksById.get(id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const artistTracks = activeArtist
    ? allTracks.filter((t) => t.artist.toLowerCase() === activeArtist.toLowerCase())
    : [];
  const artistPlays = artistTracks.reduce((sum, t) => sum + t.plays, 0);
  const artistDownloads = artistTracks.reduce((sum, t) => sum + t.downloads, 0);
  const artistGenres = Array.from(new Set(artistTracks.map((t) => t.genre)));
  const artistHasAi = artistTracks.some((t) => t.source === "ai");

  function onCreatePlaylist(e: FormEvent) {
    e.preventDefault();
    if (createPlaylist(newPlaylistName)) {
      setNewPlaylistName("");
    }
  }

  function onSaveRename(e: FormEvent, playlistId: string) {
    e.preventDefault();
    renamePlaylist(playlistId, editingName);
    setEditingPlaylistId(null);
    setEditingName("");
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex justify-end bg-background/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Your library and artist profile"
      onClick={(e) => {
        if (e.target === e.currentTarget) setDrawerOpen(false);
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-card">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-foreground">
              {drawerTab === "artist" && activeArtist ? activeArtist : "Your Library"}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {drawerTab === "artist"
                ? "Public artist tracklist from published Supabase tracks."
                : "Favorites & playlists stored privately in this browser."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close library drawer"
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mx-5 mt-4 flex gap-1 rounded-full border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setDrawerTab("favorites")}
            className={cn(
              tabBtn,
              drawerTab === "favorites"
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Favorites ({favoriteTracks.length})
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab("playlists")}
            className={cn(
              tabBtn,
              drawerTab === "playlists"
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Playlists ({playlists.length})
          </button>
          {activeArtist && (
            <button
              type="button"
              onClick={() => setDrawerTab("artist")}
              className={cn(
                tabBtn,
                drawerTab === "artist"
                  ? "bg-primary/20 text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Artist
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {drawerTab === "favorites" && (
            <div className="space-y-3">
              {favoriteTracks.length > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    {favoriteTracks.length} {favoriteTracks.length === 1 ? "track" : "tracks"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const first = favoriteTracks[0];
                      if (first) play(first, favoriteTracks);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-semibold text-primary-foreground"
                  >
                    <Play className="size-3" aria-hidden="true" />
                    Play all
                  </button>
                </div>
              )}

              {favoriteTracks.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-card/40 px-5 py-10 text-center">
                  <Heart className="mx-auto size-7 text-rose-300" aria-hidden="true" />
                  <p className="mt-3 text-sm font-semibold text-foreground">No favorites yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Tap the heart icon on any track to save it here and personalize recommendations.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {favoriteTracks.map((track) => (
                    <li
                      key={track.id}
                      className="flex items-center gap-3 rounded-xl border border-border bg-card p-2.5"
                    >
                      <Link
                        to="/music/$slug"
                        params={{ slug: track.slug }}
                        onClick={() => setDrawerOpen(false)}
                        aria-label={`View ${track.title}`}
                        className="shrink-0 overflow-hidden rounded-lg"
                      >
                        <img
                          src={track.coverUrl}
                          alt=""
                          width={44}
                          height={44}
                          className="size-11 object-cover transition-transform hover:scale-105"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          to="/music/$slug"
                          params={{ slug: track.slug }}
                          onClick={() => setDrawerOpen(false)}
                          className="block truncate text-sm font-medium text-foreground hover:text-primary"
                        >
                          {track.title}
                        </Link>
                        <button
                          type="button"
                          onClick={() => openArtistProfile(track.artist)}
                          className="mt-0.5 block truncate text-[11px] text-muted-foreground hover:text-primary"
                        >
                          {track.artist} · {formatDuration(track.durationSec)}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => play(track, favoriteTracks)}
                        aria-label={`Play ${track.title}`}
                        className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-primary-foreground"
                      >
                        <Play className="size-3.5 translate-x-px" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(track.id)}
                        aria-label={`Remove ${track.title} from favorites`}
                        className="grid size-8 shrink-0 place-items-center rounded-full text-rose-300 hover:bg-rose-500/15"
                      >
                        <Heart className="size-3.5 fill-current" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {drawerTab === "playlists" && (
            <div className="space-y-4">
              <form
                onSubmit={onCreatePlaylist}
                className="flex gap-2 rounded-2xl border border-border bg-card p-3"
              >
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="Create a new playlist…"
                  maxLength={80}
                  aria-label="Playlist name"
                  className={inputCls}
                />
                <button
                  type="submit"
                  disabled={!newPlaylistName.trim()}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-brand px-4 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  Create
                </button>
              </form>

              {playlists.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-card/40 px-5 py-10 text-center">
                  <ListMusic className="mx-auto size-7 text-primary" aria-hidden="true" />
                  <p className="mt-3 text-sm font-semibold text-foreground">No playlists yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Create a playlist above and add tracks from any track page.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {playlists.map((pl) => {
                    const plTracks = pl.trackIds
                      .map((id) => tracksById.get(id))
                      .filter((t): t is NonNullable<typeof t> => Boolean(t));
                    const isEditing = editingPlaylistId === pl.id;

                    return (
                      <section
                        key={pl.id}
                        className="rounded-2xl border border-border bg-card p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          {isEditing ? (
                            <form
                              onSubmit={(e) => onSaveRename(e, pl.id)}
                              className="flex flex-1 gap-1.5"
                            >
                              <input
                                type="text"
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                maxLength={80}
                                required
                                autoFocus
                                className={inputCls}
                              />
                              <button
                                type="submit"
                                className="rounded-full bg-brand px-3 text-[11px] font-semibold text-primary-foreground"
                              >
                                Save
                              </button>
                            </form>
                          ) : (
                            <div className="min-w-0">
                              <h3 className="truncate text-sm font-semibold text-foreground">
                                {pl.name}
                              </h3>
                              <p className="text-[11px] text-muted-foreground">
                                {plTracks.length} {plTracks.length === 1 ? "track" : "tracks"}
                              </p>
                            </div>
                          )}

                          <div className="flex shrink-0 items-center gap-1">
                            {plTracks.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const first = plTracks[0];
                                  if (first) play(first, plTracks);
                                }}
                                aria-label={`Play playlist ${pl.name}`}
                                className="grid size-8 place-items-center rounded-full bg-brand text-primary-foreground"
                              >
                                <Play className="size-3.5 translate-x-px" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPlaylistId(pl.id);
                                setEditingName(pl.name);
                              }}
                              aria-label={`Rename playlist ${pl.name}`}
                              className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePlaylist(pl.id)}
                              aria-label={`Delete playlist ${pl.name}`}
                              className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {plTracks.length > 0 && (
                          <ul className="mt-3 space-y-1.5 border-t border-border pt-2.5">
                            {plTracks.map((track) => (
                              <li
                                key={track.id}
                                className="flex items-center gap-2.5 rounded-lg px-1 py-1 text-xs hover:bg-secondary/50"
                              >
                                <Link
                                  to="/music/$slug"
                                  params={{ slug: track.slug }}
                                  onClick={() => setDrawerOpen(false)}
                                  aria-label={`View ${track.title}`}
                                  className="shrink-0 overflow-hidden rounded"
                                >
                                  <img
                                    src={track.coverUrl}
                                    alt=""
                                    width={32}
                                    height={32}
                                    className="size-8 object-cover transition-transform hover:scale-105"
                                  />
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => play(track, plTracks)}
                                  className="min-w-0 flex-1 text-left"
                                >
                                  <span className="block truncate font-medium text-foreground">
                                    {track.title}
                                  </span>
                                  <span className="block truncate text-[10px] text-muted-foreground">
                                    {track.artist}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeFromPlaylist(pl.id, track.id)}
                                  aria-label={`Remove ${track.title} from ${pl.name}`}
                                  className="rounded p-1 text-muted-foreground hover:text-destructive"
                                >
                                  <X className="size-3.5" aria-hidden="true" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {drawerTab === "artist" && activeArtist && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center gap-4">
                  {artistAvatarPublicUrl(artistProfile?.avatar_path ?? null) ? (
                    <img
                      src={artistAvatarPublicUrl(artistProfile?.avatar_path ?? null)!}
                      alt={`${activeArtist} avatar`}
                      width={56}
                      height={56}
                      className="size-14 shrink-0 rounded-2xl border border-border object-cover"
                    />
                  ) : (
                    <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-primary/30 to-primary-glow/30 text-primary">
                      <UserRound className="size-7" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-1.5 truncate font-display text-lg font-semibold text-foreground">
                      <span className="truncate">{artistProfile?.display_name || activeArtist}</span>
                      {artistProfile?.verified && (
                        <CheckCircle2
                          className="size-4 shrink-0 text-emerald-400"
                          aria-label="Verified artist"
                        />
                      )}
                    </h3>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                      <span>
                        {artistTracks.length} {artistTracks.length === 1 ? "track" : "tracks"}
                      </span>
                      {artistHasAi && (
                        <span className="inline-flex items-center gap-1 text-primary">
                          <Sparkles className="size-3" aria-hidden="true" />
                          Includes AI music
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {artistProfile?.bio && (
                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                    {artistProfile.bio}
                  </p>
                )}

                {(artistProfile?.website_url ||
                  (artistProfile?.social_links &&
                    Object.keys(artistProfile.social_links).length > 0)) && (
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                    {artistProfile.website_url && (
                      <a
                        href={artistProfile.website_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-foreground hover:border-primary/60 hover:text-primary"
                      >
                        Website
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    )}
                    {Object.entries(artistProfile.social_links ?? {}).map(([label, url]) =>
                      url ? (
                        <a
                          key={label}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 capitalize text-foreground hover:border-primary/60 hover:text-primary"
                        >
                          {label}
                          <ExternalLink className="size-3" aria-hidden="true" />
                        </a>
                      ) : null
                    )}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-2 gap-3 text-center">
                  <div className="rounded-xl border border-border bg-background/60 p-3">
                    <p className="font-display text-lg font-semibold tabular-nums text-foreground">
                      {formatCount(artistPlays)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">Total plays</p>
                  </div>
                  <div className="rounded-xl border border-border bg-background/60 p-3">
                    <p className="font-display text-lg font-semibold tabular-nums text-foreground">
                      {formatCount(artistDownloads)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">Total downloads</p>
                  </div>
                </div>

                {artistGenres.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {artistGenres.map((genre) => (
                      <span
                        key={genre}
                        className="rounded-full border border-border bg-secondary/70 px-2.5 py-0.5 text-[11px] text-muted-foreground"
                      >
                        {genre}
                      </span>
                    ))}
                  </div>
                )}

                {artistTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const first = artistTracks[0];
                      if (first) play(first, artistTracks);
                    }}
                    className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-full bg-brand px-4 text-xs font-semibold text-primary-foreground"
                  >
                    <Play className="size-3.5" aria-hidden="true" />
                    Play all by {activeArtist}
                  </button>
                )}
              </div>

              <ul className="space-y-2">
                {artistTracks.map((track) => (
                  <li
                    key={track.id}
                    className="flex items-center gap-3 rounded-xl border border-border bg-card p-2.5"
                  >
                    <Link
                      to="/music/$slug"
                      params={{ slug: track.slug }}
                      onClick={() => setDrawerOpen(false)}
                      aria-label={`View ${track.title}`}
                      className="shrink-0 overflow-hidden rounded-lg"
                    >
                      <img
                        src={track.coverUrl}
                        alt=""
                        width={44}
                        height={44}
                        className="size-11 object-cover transition-transform hover:scale-105"
                      />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link
                        to="/music/$slug"
                        params={{ slug: track.slug }}
                        onClick={() => setDrawerOpen(false)}
                        className="block truncate text-sm font-medium text-foreground hover:text-primary"
                      >
                        {track.title}
                      </Link>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {track.genre} · {formatDuration(track.durationSec)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => play(track, artistTracks)}
                      aria-label={`Play ${track.title}`}
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-primary-foreground"
                    >
                      <Play className="size-3.5 translate-x-px" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
