import { Check, Heart, ListPlus, Plus } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Track } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useLibrary } from "./library-context";

export function FavoriteButton({
  track,
  variant = "icon",
  className,
}: {
  track: Track;
  variant?: "icon" | "full";
  className?: string;
}) {
  const { isFavorite, toggleFavorite } = useLibrary();
  const saved = isFavorite(track.id);
  const full = variant === "full";

  return (
    <button
      type="button"
      onClick={() => toggleFavorite(track.id)}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${track.title} from favorites` : `Save ${track.title} to favorites`}
      title={saved ? "Saved in favorites" : "Add to favorites"}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-full border text-sm font-medium transition-colors",
        full ? "h-12 px-5" : "size-8",
        saved
          ? "border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/20"
          : "border-border bg-background/70 text-muted-foreground hover:border-rose-400/50 hover:text-rose-300",
        className
      )}
    >
      <Heart className={cn("size-4", saved && "fill-current")} aria-hidden="true" />
      {full && (saved ? "Favorited" : "Favorite")}
    </button>
  );
}

export function AddToPlaylistButton({
  track,
  variant = "icon",
}: {
  track: Track;
  variant?: "icon" | "full";
}) {
  const { playlists, createPlaylist, addToPlaylist, removeFromPlaylist } = useLibrary();
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const full = variant === "full";

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function onCreate(e: FormEvent) {
    e.preventDefault();
    const created = createPlaylist(newName);
    if (created) {
      addToPlaylist(created.id, track.id);
      setNewName("");
    }
  }

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Add ${track.title} to playlist`}
        title="Add to playlist"
        className={cn(
          "inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-border text-sm font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-secondary",
          full ? "h-12 px-5" : "size-9"
        )}
      >
        <ListPlus className="size-4" aria-hidden="true" />
        {full && "Playlist"}
      </button>

      {open && (
        <div
          role="menu"
          className={cn(
            "fixed inset-x-4 bottom-24 z-50 max-h-[60vh] overflow-y-auto rounded-2xl border border-border bg-surface/95 p-3 shadow-card backdrop-blur-xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-14 sm:max-h-none sm:w-64 sm:overflow-visible",
            full ? "sm:left-0" : "sm:right-0"
          )}
        >
          <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Add to playlist
          </p>

          {playlists.length > 0 ? (
            <ul className="mb-3 max-h-40 space-y-1 overflow-y-auto">
              {playlists.map((pl) => {
                const included = pl.trackIds.includes(track.id);
                return (
                  <li key={pl.id}>
                    <button
                      type="button"
                      onClick={() =>
                        included
                          ? removeFromPlaylist(pl.id, track.id)
                          : addToPlaylist(pl.id, track.id)
                      }
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-foreground transition-colors hover:bg-secondary"
                    >
                      <span className="truncate">{pl.name}</span>
                      <span className="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground">
                        {included ? (
                          <Check className="size-3.5 text-primary" aria-hidden="true" />
                        ) : (
                          pl.trackIds.length
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mb-3 px-1 text-xs text-muted-foreground">
              No playlists yet. Create one below.
            </p>
          )}

          <form onSubmit={onCreate} className="flex gap-1.5 border-t border-border pt-2.5">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New playlist…"
              maxLength={80}
              aria-label="New playlist name"
              className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground/70"
            />
            <button
              type="submit"
              disabled={!newName.trim()}
              aria-label="Create playlist and add track"
              className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-primary-foreground disabled:opacity-50"
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
