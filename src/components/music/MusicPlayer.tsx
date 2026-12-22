import { Link } from "@tanstack/react-router";
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  ListMusic,
  Loader2,
  Maximize2,
  Minimize2,
  MoreVertical,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { formatDuration } from "@/lib/format";
import { PlayerModeSwitcher } from "./PlayerModeSwitcher";
import { usePlayer } from "./player-context";

const iconBtn =
  "grid size-9 shrink-0 place-items-center rounded-full text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-40 disabled:hover:bg-transparent";

const miniIconBtn =
  "grid size-7 shrink-0 place-items-center rounded-full text-foreground/90 transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-40 disabled:hover:bg-transparent";

function FloatingMusicPlayer() {
  const {
    current,
    queue,
    isPlaying,
    loading,
    progress,
    duration,
    volume,
    muted,
    playbackRate,
    cyclePlaybackRate,
    error,
    errorMessage,
    hasNext,
    play,
    toggle,
    next,
    prev,
    seek,
    setVolume,
    toggleMute,
    close,
  } = usePlayer();

  const [expanded, setExpanded] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    width: number;
    height: number;
  } | null>(null);

  // Clamp floating player inside the viewport on window resize.
  useEffect(() => {
    const onResize = () => {
      const el = cardRef.current;
      if (!el) return;
      setPosition((prev) => {
        if (!prev) return null;
        const rect = el.getBoundingClientRect();
        const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
        const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
        return {
          left: Math.min(Math.max(8, prev.left), maxLeft),
          top: Math.min(Math.max(8, prev.top), maxTop),
        };
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  function startDrag(e: ReactPointerEvent<HTMLButtonElement>) {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      width: rect.width,
      height: rect.height,
    };
  }

  function onDragMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const nextLeft = drag.origLeft + (e.clientX - drag.startX);
    const nextTop = drag.origTop + (e.clientY - drag.startY);
    const maxLeft = Math.max(8, window.innerWidth - drag.width - 8);
    const maxTop = Math.max(8, window.innerHeight - drag.height - 8);
    setPosition({
      left: Math.min(Math.max(8, nextLeft), maxLeft),
      top: Math.min(Math.max(8, nextTop), maxTop),
    });
  }

  function endDrag(e: ReactPointerEvent<HTMLButtonElement>) {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released.
      }
      dragRef.current = null;
    }
  }

  const idle = !current;
  const blocked = idle || error;
  const silent = muted || volume === 0;
  const stylePos = position
    ? { left: `${position.left}px`, top: `${position.top}px` }
    : undefined;

  return (
    <section
      ref={cardRef}
      aria-label="Floating music player"
      {...(stylePos ? { style: stylePos } : {})}
      className={`fixed z-50 rounded-2xl border border-border bg-surface/95 shadow-card backdrop-blur-xl transition-[width] duration-200 ${
        position ? "" : "bottom-4 right-4"
      } ${
        expanded
          ? "w-[min(560px,calc(100vw-1.5rem))] p-4"
          : "w-[min(340px,calc(100vw-1.5rem))] p-3"
      }`}
    >
      {/* Queue popover */}
      {showQueue && queue.length > 0 && (
        <div
          aria-label="Playback queue"
          className="mb-3 max-h-52 overflow-y-auto rounded-xl border border-border bg-background/95 p-2 shadow-card"
        >
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Queue ({queue.length})
            </span>
            <button
              type="button"
              onClick={() => setShowQueue(false)}
              aria-label="Close queue"
              className="rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <ChevronDown className="size-3.5" aria-hidden="true" />
            </button>
          </div>
          <ul className="space-y-1">
            {queue.map((item) => {
              const active = current?.id === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => play(item)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                      active
                        ? "bg-primary/15 text-primary"
                        : "text-foreground/90 hover:bg-secondary"
                    }`}
                  >
                    <img
                      src={item.coverUrl}
                      alt=""
                      width={28}
                      height={28}
                      className="size-7 shrink-0 rounded object-cover"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{item.title}</span>
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {item.artist}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-[10px] text-muted-foreground">
                      {formatDuration(item.durationSec)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Top utility row */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onPointerDown={startDrag}
            onPointerMove={onDragMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            aria-label="Drag floating player"
            title="Drag to move"
            className="grid size-7 cursor-grab touch-none place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground active:cursor-grabbing"
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowQueue((v) => !v);
              setShowMenu(false);
            }}
            disabled={queue.length === 0}
            aria-label={`Toggle queue (${queue.length} tracks)`}
            aria-expanded={showQueue}
            className="relative grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40"
          >
            <ListMusic className="size-4" aria-hidden="true" />
            {queue.length > 0 && (
              <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-secondary px-1 text-[9px] font-semibold tabular-nums text-foreground">
                {queue.length}
              </span>
            )}
          </button>
        </div>

        <div className="relative flex items-center gap-1">
          {expanded && <PlayerModeSwitcher compact />}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? "Compact floating player" : "Expand floating player"}
            title={expanded ? "Compact view" : "Expand view"}
            className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            {expanded ? (
              <Minimize2 className="size-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="size-3.5" aria-hidden="true" />
            )}
          </button>

          {!expanded && (
            <button
              type="button"
              onClick={() => {
                setShowMenu((v) => !v);
                setShowQueue(false);
              }}
              aria-label="Player layout options"
              aria-expanded={showMenu}
              className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <MoreVertical className="size-3.5" aria-hidden="true" />
            </button>
          )}

          {showMenu && !expanded && (
            <div className="absolute right-0 top-8 z-10 rounded-xl border border-border bg-card p-2 shadow-card">
              <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Player mode
              </p>
              <PlayerModeSwitcher compact />
            </div>
          )}

          {!idle && (
            <button
              type="button"
              onClick={close}
              aria-label="Stop and close track"
              title="Stop playback"
              className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Main content row */}
      <div className="flex items-center gap-3">
        {current ? (
          current.id.startsWith("local-") || current.id.startsWith("gdrive-") ? (
            <img
              src={current.coverUrl}
              alt=""
              width={expanded ? 56 : 44}
              height={expanded ? 56 : 44}
              className={`shrink-0 rounded-xl border border-border/60 object-cover ${
                expanded ? "size-14" : "size-11"
              }`}
            />
          ) : (
            <Link
              to="/music/$slug"
              params={{ slug: current.slug }}
              aria-label={`View ${current.title}`}
              className="shrink-0 overflow-hidden rounded-xl"
            >
              <img
                src={current.coverUrl}
                alt=""
                width={expanded ? 56 : 44}
                height={expanded ? 56 : 44}
                className={`border border-border/60 object-cover transition-transform hover:scale-105 ${
                  expanded ? "size-14" : "size-11"
                }`}
              />
            </Link>
          )
        ) : (
          <div
            className={`grid shrink-0 place-items-center rounded-xl bg-secondary text-muted-foreground ${
              expanded ? "size-14" : "size-11"
            }`}
          >
            <Music2 className="size-5" aria-hidden="true" />
          </div>
        )}

        <div className="min-w-0 flex-1" aria-live="polite">
          {current ? (
            <Link
              to="/music/$slug"
              params={{ slug: current.slug }}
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

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={prev}
            disabled={blocked}
            aria-label="Previous track"
            className={miniIconBtn}
          >
            <SkipBack className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => toggle()}
            disabled={blocked || loading}
            aria-label={loading ? "Loading preview" : isPlaying ? "Pause" : "Play"}
            className={`grid shrink-0 place-items-center rounded-full bg-brand text-primary-foreground shadow-glow transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:bg-none disabled:bg-secondary disabled:text-muted-foreground disabled:shadow-none disabled:hover:scale-100 ${
              expanded ? "size-10" : "size-9"
            }`}
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : isPlaying ? (
              <Pause className="size-4" aria-hidden="true" />
            ) : (
              <Play className="size-4 translate-x-px" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={next}
            disabled={blocked || !hasNext}
            aria-label="Next track"
            className={miniIconBtn}
          >
            <SkipForward className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Seek + (expanded) speed & volume row */}
      <div className="mt-3 flex items-center gap-2">
        <span
          className="w-8 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground"
          aria-label="Current time"
        >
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
        <span
          className="w-8 shrink-0 text-[11px] tabular-nums text-muted-foreground"
          aria-label="Total duration"
        >
          {duration ? formatDuration(duration) : "–:––"}
        </span>

        {expanded && (
          <>
            <button
              type="button"
              onClick={cyclePlaybackRate}
              aria-label={`Playback speed ${playbackRate}x. Click to change.`}
              title="Playback speed"
              className="h-6 shrink-0 rounded-full border border-border bg-secondary/70 px-2 text-[11px] font-medium tabular-nums text-foreground hover:bg-secondary"
            >
              {playbackRate}×
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "Unmute" : "Mute"}
              aria-pressed={muted}
              className={miniIconBtn}
            >
              {silent ? (
                <VolumeX className="size-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="size-3.5" aria-hidden="true" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Volume"
              className="hidden h-1 w-16 cursor-pointer accent-primary sm:block"
            />
          </>
        )}
      </div>

      {!expanded && (
        <div className="mt-2 flex items-center justify-end">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground hover:text-primary"
          >
            <ChevronUp className="size-3" aria-hidden="true" />
            More controls
          </button>
        </div>
      )}
    </section>
  );
}

export function MusicPlayer() {
  const {
    current,
    isPlaying,
    loading,
    progress,
    duration,
    volume,
    muted,
    error,
    errorMessage,
    hasNext,
    mode,
    toggle,
    next,
    prev,
    seek,
    setVolume,
    toggleMute,
  } = usePlayer();

  // Top header mode renders inside <Header />.
  if (mode === "top") return null;

  // Floating draggable mode renders as a corner / movable card.
  if (mode === "floating") return <FloatingMusicPlayer />;

  // Original WaveLibrary bottom bar mode (default).
  const idle = !current;
  const blocked = idle || error;
  const silent = muted || volume === 0;
  return (
    <section
      aria-label="Music player"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-surface/95 backdrop-blur-xl"
    >
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          {current ? (
            current.id.startsWith("local-") || current.id.startsWith("gdrive-") ? (
              <img
                src={current.coverUrl}
                alt=""
                width={48}
                height={48}
                className="size-12 shrink-0 rounded-lg object-cover"
              />
            ) : (
              <Link
                to="/music/$slug"
                params={{ slug: current.slug }}
                aria-label={`View ${current.title}`}
                className="shrink-0 overflow-hidden rounded-lg"
              >
                <img
                  src={current.coverUrl}
                  alt=""
                  width={48}
                  height={48}
                  className="size-12 object-cover transition-transform hover:scale-105"
                />
              </Link>
            )
          ) : (
            <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-secondary text-muted-foreground">
              <Music2 className="size-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0" aria-live="polite">
            <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground">
              <span className="truncate">{current ? current.title : "Nothing playing"}</span>
              {current?.demoAudio && (
                <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  Demo audio
                </span>
              )}
            </p>
            <p
              className={
                error
                  ? "truncate text-xs text-destructive"
                  : "truncate text-xs text-muted-foreground"
              }
            >
              {idle
                ? "Press play on a track to start listening"
                : error
                  ? (errorMessage ?? "This audio couldn't be loaded")
                  : loading
                    ? "Loading preview…"
                    : current.artist}
            </p>
          </div>
        </div>
        <div className="col-span-2 row-start-2 flex items-center gap-1.5 sm:gap-2 md:col-span-1 md:col-start-2 md:row-start-1">
          <button
            type="button"
            onClick={prev}
            disabled={blocked}
            aria-label="Previous track"
            className={iconBtn}
          >
            <SkipBack className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => toggle()}
            disabled={blocked || loading}
            aria-label={loading ? "Loading preview" : isPlaying ? "Pause" : "Play"}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-primary-foreground shadow-glow transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:bg-none disabled:bg-secondary disabled:text-muted-foreground disabled:shadow-none disabled:hover:scale-100"
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : isPlaying ? (
              <Pause className="size-4" />
            ) : (
              <Play className="size-4 translate-x-px" />
            )}
          </button>
          <button
            type="button"
            onClick={next}
            disabled={blocked || !hasNext}
            aria-label="Next track"
            className={iconBtn}
          >
            <SkipForward className="size-4" />
          </button>
          <span
            className="w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground"
            aria-label="Current time"
          >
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
          <span
            className="w-10 shrink-0 text-xs tabular-nums text-muted-foreground"
            aria-label="Total duration"
          >
            {duration ? formatDuration(duration) : "–:––"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "Unmute" : "Mute"}
            aria-pressed={muted}
            className={iconBtn}
          >
            {silent ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Volume"
            className="hidden h-1 w-24 cursor-pointer accent-primary sm:block"
          />
          <PlayerModeSwitcher compact />
        </div>
      </div>
    </section>
  );
}
