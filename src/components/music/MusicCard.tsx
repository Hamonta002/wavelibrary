import { Link } from "@tanstack/react-router";
import { Loader2, Pause, Play, Sparkles } from "lucide-react";
import { formatDuration } from "@/lib/format";
import { DownloadButton } from "./DownloadButton";
import { FavoriteButton } from "./FavoriteButton";
import { OfflineButton } from "./OfflineButton";
import { useLibrary } from "./library-context";
import type { Track } from "@/lib/types";
import { usePlayer } from "./player-context";
import { canPlay } from "@/lib/track-mapping";

export function MusicCard({
  track,
  priority = false,
  queue,
}: {
  track: Track;
  priority?: boolean;
  queue?: Track[];
}) {
  const { current, isPlaying, loading, toggle } = usePlayer();
  const { openArtistProfile } = useLibrary();
  const isCurrent = current?.id === track.id;
  const active = isCurrent && isPlaying;
  const isLoadingThis = isCurrent && loading;

  return (
    <article className="group relative">
      <div className="relative aspect-square overflow-hidden rounded-2xl border border-border bg-muted shadow-card">
        <Link
          to="/music/$slug"
          params={{ slug: track.slug }}
          aria-label={`View ${track.title}`}
          className="block size-full focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
        >
          <img
            src={track.coverUrl}
            alt={`Cover art for ${track.title}`}
            loading={priority ? "eager" : "lazy"}
            width={512}
            height={512}
            className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-background/80 via-transparent to-transparent opacity-70 transition-opacity group-hover:opacity-100" />
        </Link>
        {track.source === "ai" && (
          <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-background/70 px-2.5 py-1 text-[11px] font-medium text-foreground backdrop-blur">
            <Sparkles className="size-3 text-accent" aria-hidden="true" /> AI-generated
          </span>
        )}
        <FavoriteButton
          track={track}
          className="absolute right-3 top-3 backdrop-blur"
        />
        {canPlay(track) ? (
          <button
            type="button"
            onClick={() => toggle(track, queue)}
            aria-label={
              isLoadingThis
                ? `Loading ${track.title}`
                : active
                  ? `Pause ${track.title}`
                  : `Play ${track.title}`
            }
            disabled={isLoadingThis}
            className="absolute bottom-3 right-3 grid size-12 place-items-center rounded-full bg-brand text-primary-foreground shadow-glow transition-all hover:scale-105 disabled:opacity-80"
            data-active={active}
          >
            {isLoadingThis ? (
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            ) : active ? (
              <Pause className="size-5" />
            ) : (
              <Play className="size-5 translate-x-px" />
            )}
          </button>
        ) : (
          <>
            <span className="absolute bottom-4 left-3 rounded-full bg-background/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground backdrop-blur">
              No preview yet
            </span>
            <button
              type="button"
              disabled
              aria-label={`Preview unavailable for ${track.title}`}
              title="Preview unavailable"
              className="absolute bottom-3 right-3 grid size-12 cursor-not-allowed place-items-center rounded-full border border-border bg-background/70 text-muted-foreground opacity-70 backdrop-blur"
            >
              <Play className="size-5 translate-x-px" />
            </button>
          </>
        )}
        {active && (
          <div
            className="pointer-events-none absolute bottom-4 left-4 flex h-5 items-end gap-0.5"
            aria-hidden="true"
          >
            {[0, 0.2, 0.4, 0.1].map((d) => (
              <span
                key={d}
                className="w-1 rounded-full bg-primary animate-eq"
                style={{ height: "100%", animationDelay: `${d}s` }}
              />
            ))}
          </div>
        )}
      </div>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-foreground sm:text-base">
            <Link
              to="/music/$slug"
              params={{ slug: track.slug }}
              className="hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
            >
              {track.title}
            </Link>
          </h3>
          <button
            type="button"
            onClick={() => openArtistProfile(track.artist)}
            className="block max-w-full truncate text-left text-xs text-muted-foreground transition-colors hover:text-primary sm:text-sm"
          >
            {track.artist}
          </button>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {track.genre} ·{" "}
            <span className="tabular-nums">{formatDuration(track.durationSec)}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <OfflineButton track={track} />
          <DownloadButton track={track} />
        </div>
      </div>
    </article>
  );
}
