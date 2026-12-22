import { Check, CloudDownload, Loader2 } from "lucide-react";
import type { Track } from "@/lib/types";
import { canPlay } from "@/lib/track-mapping";
import { cn } from "@/lib/utils";
import { useOffline } from "./offline-context";

export function OfflineButton({
  track,
  variant = "icon",
}: {
  track: Track;
  variant?: "icon" | "full";
}) {
  const { savedIds, savingIds, toggleTrackOffline } = useOffline();
  const full = variant === "full";
  const saved = savedIds.has(track.id);
  const busy = savingIds.has(track.id);
  const playable = canPlay(track);

  if (!playable && !saved) return null;

  const cls = cn(
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-full border text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
    full ? "h-12 px-5" : "size-9",
    saved
      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20"
      : "border-border text-foreground hover:border-primary/60 hover:bg-secondary"
  );

  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={saved}
      aria-label={
        busy
          ? `Saving ${track.title} offline`
          : saved
            ? `Remove ${track.title} from offline music`
            : `Save ${track.title} for offline playback`
      }
      title={saved ? "Available offline (click to remove)" : "Save offline (no Wi-Fi needed)"}
      onClick={() => void toggleTrackOffline(track)}
      className={cls}
    >
      {busy ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : saved ? (
        <Check className="size-4" aria-hidden="true" />
      ) : (
        <CloudDownload className="size-4" aria-hidden="true" />
      )}
      {full && (busy ? "Saving offline…" : saved ? "Saved offline" : "Save offline")}
    </button>
  );
}
