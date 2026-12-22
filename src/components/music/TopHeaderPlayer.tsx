import { Link } from "@tanstack/react-router";
import { ChevronDown, Loader2, Music2, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatDuration } from "@/lib/format";
import { PlayerModeSwitcher } from "./PlayerModeSwitcher";
import { usePlayer } from "./player-context";

/** Compact upper-side header player pill shown when `mode === "top"`. */
export function TopHeaderPlayer() {
  const {
    current,
    isPlaying,
    loading,
    progress,
    duration,
    error,
    errorMessage,
    hasNext,
    toggle,
    next,
    prev,
    seek,
  } = usePlayer();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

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

  const idle = !current;
  const blocked = idle || error;

  return (
    <div ref={rootRef} className="relative flex items-center">
      <div
        role="region"
        aria-label="Header music player"
        title={current ? `${current.title} — ${current.artist}` : "Nothing playing"}
        className="relative flex h-10 items-center overflow-hidden rounded-xl border border-border bg-card/90 shadow-card/40"
      >
        {/* Blurred cover art background matching reference upper-side pill */}
        {current?.coverUrl && (
          <img
            src={current.coverUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 size-full scale-110 object-cover opacity-35 blur-[2px]"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-linear-to-r from-background/75 via-background/45 to-background/75"
        />

        <div className="relative flex items-center gap-0.5 px-1 sm:px-1.5">
          <button
            type="button"
            onClick={prev}
            disabled={blocked}
            aria-label="Previous track"
            className="hidden size-7 place-items-center rounded-lg text-foreground/90 transition-colors hover:bg-background/50 disabled:cursor-not-allowed disabled:opacity-40 sm:grid"
          >
            <SkipBack className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => toggle()}
            disabled={blocked || loading}
            aria-label={loading ? "Loading preview" : isPlaying ? "Pause" : "Play"}
            className="grid size-7 place-items-center rounded-lg text-foreground transition-colors hover:bg-background/50 disabled:cursor-not-allowed disabled:opacity-40 sm:size-8"
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
            ) : isPlaying ? (
              <Pause className="size-4" aria-hidden="true" />
            ) : idle ? (
              <Music2 className="size-4 text-muted-foreground" aria-hidden="true" />
            ) : (
              <Play className="size-4 translate-x-px" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={next}
            disabled={blocked || !hasNext}
            aria-label="Next track"
            className="hidden size-7 place-items-center rounded-lg text-foreground/90 transition-colors hover:bg-background/50 disabled:cursor-not-allowed disabled:opacity-40 sm:grid"
          >
            <SkipForward className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label="Player details and layout mode"
            aria-expanded={open}
            className="grid size-6 place-items-center rounded-lg border-l border-border/60 pl-0.5 text-foreground/85 transition-colors hover:bg-background/50 hover:text-foreground sm:size-7"
          >
            <ChevronDown
              className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {open && (
        <div className="fixed inset-x-3 top-[4.25rem] z-50 rounded-2xl border border-border bg-surface/95 p-4 shadow-card backdrop-blur-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-72">
          <div className="flex items-center gap-3">
            {current ? (
              current.id.startsWith("local-") || current.id.startsWith("gdrive-") ? (
                <img
                  src={current.coverUrl}
                  alt=""
                  width={44}
                  height={44}
                  className="size-11 shrink-0 rounded-xl border border-border/60 object-cover"
                />
              ) : (
                <Link
                  to="/music/$slug"
                  params={{ slug: current.slug }}
                  onClick={() => setOpen(false)}
                  aria-label={`View ${current.title}`}
                  className="shrink-0 overflow-hidden rounded-xl"
                >
                  <img
                    src={current.coverUrl}
                    alt=""
                    width={44}
                    height={44}
                    className="size-11 border border-border/60 object-cover transition-transform hover:scale-105"
                  />
                </Link>
              )
            ) : (
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-muted-foreground">
                <Music2 className="size-5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              {current ? (
                <Link
                  to="/music/$slug"
                  params={{ slug: current.slug }}
                  onClick={() => setOpen(false)}
                  className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                >
                  {current.title}
                </Link>
              ) : (
                <p className="truncate text-sm font-semibold text-foreground">Nothing playing</p>
              )}
              <p
                className={`mt-0.5 truncate text-xs ${
                  error ? "text-destructive" : "text-muted-foreground"
                }`}
              >
                {idle
                  ? "Press play on any track"
                  : error
                    ? (errorMessage ?? "This audio couldn't be loaded")
                    : loading
                      ? "Loading preview…"
                      : current.artist}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <span className="w-8 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
              {formatDuration(progress)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={Math.min(progress, duration || 1)}
              onChange={(e) => seek(Number(e.target.value))}
              disabled={blocked || !duration}
              aria-label="Seek"
              className="h-1 min-w-0 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-40"
            />
            <span className="w-8 shrink-0 text-[11px] tabular-nums text-muted-foreground">
              {duration ? formatDuration(duration) : "–:––"}
            </span>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
            <span className="text-[11px] font-medium text-muted-foreground">Player mode</span>
            <PlayerModeSwitcher compact />
          </div>
        </div>
      )}
    </div>
  );
}
