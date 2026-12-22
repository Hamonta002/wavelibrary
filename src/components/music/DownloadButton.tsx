import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Loader2 } from "lucide-react";
import { useState } from "react";
import type { Track } from "@/lib/types";
import { requestDownloadSignedUrl } from "@/lib/track-audio-client";
import { getDownloadUrl } from "@/lib/tracks.functions";
import { cn } from "@/lib/utils";

/** Real download when a licensed file exists; otherwise a clearly disabled button. No account required. */
export function DownloadButton({
  track,
  variant = "icon",
  onDownloaded,
}: {
  track: Track;
  variant?: "icon" | "full";
  onDownloaded?: () => void;
}) {
  const full = variant === "full";
  const fetchUrl = useServerFn(getDownloadUrl);
  const queryClient = useQueryClient();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cls = cn(
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-border text-sm font-medium transition-colors",
    full ? "h-12 px-6" : "size-9"
  );
  const live = full
    ? "bg-brand text-primary-foreground"
    : "text-foreground hover:border-primary/60 hover:bg-secondary";

  if (track.hasDownload) {
    const start = async () => {
      setState("busy");
      setErrorMessage(null);
      try {
        const result = await requestDownloadSignedUrl(track.id, fetchUrl);
        if (result.filename) {
          const link = document.createElement("a");
          link.href = result.url;
          link.download = result.filename;
          link.rel = "noopener";
          document.body.appendChild(link);
          link.click();
          link.remove();
        } else {
          window.location.assign(result.url);
        }
        setState("idle");
        onDownloaded?.();
        void queryClient.invalidateQueries({ queryKey: ["catalogue"] });
      } catch (err) {
        setState("failed");
        setErrorMessage(
          err instanceof Error ? err.message : "Download failed. Please try again."
        );
      }
    };

    return (
      <div className={full ? "inline-flex flex-col items-start gap-1.5" : "inline-flex"}>
        <button
          type="button"
          onClick={() => void start()}
          disabled={state === "busy"}
          aria-label={`Download ${track.title}`}
          title={state === "failed" ? (errorMessage ?? "Download failed. Try again.") : undefined}
          className={cn(
            cls,
            live,
            state === "failed" && !full && "border-destructive/50 text-destructive",
            "disabled:opacity-60"
          )}
        >
          {state === "busy" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="size-4" aria-hidden="true" />
          )}
          {full &&
            (state === "busy"
              ? "Preparing download…"
              : state === "failed"
                ? "Try download again"
                : "Download free")}
        </button>
        {full && state === "failed" && errorMessage && (
          <p role="alert" className="text-xs text-destructive">
            {errorMessage}
          </p>
        )}
      </div>
    );
  }

  if (!track.downloadUrl) {
    return (
      <button
        type="button"
        disabled
        aria-label={`Download ${track.title} (available soon)`}
        title="Download is not available for this track yet"
        className={cn(cls, "cursor-not-allowed text-muted-foreground opacity-60")}
      >
        <Download className="size-4" aria-hidden="true" />
        {full && "Download available soon"}
      </button>
    );
  }

  return (
    <a
      href={track.downloadUrl}
      download
      aria-label={`Download ${track.title}`}
      className={cn(cls, live)}
    >
      <Download className="size-4" aria-hidden="true" />
      {full && "Download free"}
    </a>
  );
}
