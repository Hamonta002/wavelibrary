import { ChevronDown, ChevronUp, ExternalLink, ListMusic, X, Youtube } from "lucide-react";
import { useEffect, useState } from "react";
import { youtubeEmbedUrl } from "@/lib/offline-storage";
import { cn } from "@/lib/utils";
import { useOffline } from "./offline-context";
import { usePlayer } from "./player-context";

/**
 * Persistent YouTube mini-player mounted once in AppShell so videos and playlists
 * keep playing seamlessly after closing the Offline drawer or navigating pages.
 */
export function YouTubeMiniPlayer() {
  const { activeYouTube, setActiveYouTube, drawerOpen } = useOffline();
  const { isPlaying, mode, current } = usePlayer();
  const [minimized, setMinimized] = useState(false);

  // When a new YouTube item starts, show the floating player expanded.
  useEffect(() => {
    if (activeYouTube) {
      setMinimized(false);
    }
  }, [activeYouTube?.id]);

  // Never let WaveLibrary audio and a YouTube embed play over each other.
  useEffect(() => {
    if (isPlaying && activeYouTube) {
      setActiveYouTube(null);
    }
  }, [isPlaying, activeYouTube, setActiveYouTube]);

  if (!activeYouTube) return null;

  const isPlaylist = Boolean(activeYouTube.isPlaylist || activeYouTube.queueVideoIds);
  const bottomBarVisible = Boolean(current && mode === "bar");

  return (
    <aside
      aria-label={`YouTube player: ${activeYouTube.title}`}
      className={cn(
        "fixed z-[65] overflow-hidden rounded-2xl border border-border bg-card/95 shadow-card backdrop-blur transition-[bottom,left,right,width] duration-200",
        // Keep clear of the bottom audio bar when visible (and not covered by the Offline drawer).
        bottomBarVisible && !drawerOpen ? "bottom-28 md:bottom-24" : "bottom-4",
        // On tablets/desktops, shift to bottom-left while the right-side Offline drawer is open.
        drawerOpen
          ? "left-3 right-3 sm:right-auto sm:left-4"
          : "right-3 left-3 sm:left-auto sm:right-5",
        minimized ? "sm:w-[300px]" : "sm:w-[340px]"
      )}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          {isPlaylist ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-medium text-primary">
              <ListMusic className="size-3" aria-hidden="true" />
              Playlist
            </span>
          ) : (
            <Youtube className="size-4 shrink-0 text-primary" aria-hidden="true" />
          )}
          <span className="truncate font-medium text-foreground">{activeYouTube.title}</span>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <a
            href={activeYouTube.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${activeYouTube.title} on YouTube`}
            title="Open on YouTube"
            className="grid size-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            aria-label={minimized ? "Show YouTube video" : "Minimize to audio bar"}
            title={minimized ? "Show video" : "Minimize (keeps playing)"}
            className="grid size-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            {minimized ? (
              <ChevronUp className="size-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveYouTube(null)}
            aria-label="Close YouTube player"
            title="Stop and close"
            className="grid size-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/*
        Keep the iframe mounted (never display:none or unmounted) even when minimized
        so YouTube playback continues uninterrupted across drawer toggles and page navigation.
      */}
      <div
        className={cn(
          "bg-black transition-all",
          minimized
            ? "pointer-events-none h-px w-full overflow-hidden opacity-0"
            : "aspect-video w-full border-t border-border"
        )}
      >
        <iframe
          key={activeYouTube.id}
          title={activeYouTube.title}
          src={youtubeEmbedUrl(activeYouTube)}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="size-full border-0"
        />
      </div>
    </aside>
  );
}
