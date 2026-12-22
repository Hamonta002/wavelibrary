import { Download, Loader2, Scissors } from "lucide-react";
import { useEffect, useState } from "react";
import {
  buildPreviewClipFilename,
  generatePreviewClipWav,
} from "@/lib/audio-preview-generator";
import { formatFileSize } from "@/lib/admin-upload";
import { adminInput, adminOutline, errorText } from "./admin-ui";

export function PreviewClipTool({
  sourceFile,
  title,
}: {
  sourceFile: File;
  title: string;
}) {
  const [startSec, setStartSec] = useState(0);
  const [durationSec, setDurationSec] = useState(30);
  const [fadeInSec, setFadeInSec] = useState(1);
  const [fadeOutSec, setFadeOutSec] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [clipUrl, setClipUrl] = useState<string | null>(null);
  const [clipSize, setClipSize] = useState(0);
  const [clipDuration, setClipDuration] = useState(0);

  useEffect(() => {
    return () => {
      if (clipUrl) URL.revokeObjectURL(clipUrl);
    };
  }, [clipUrl]);

  async function onGenerate() {
    setBusy(true);
    setError("");
    try {
      const result = await generatePreviewClipWav(sourceFile, {
        startSec,
        durationSec,
        fadeInSec,
        fadeOutSec,
      });
      if (clipUrl) URL.revokeObjectURL(clipUrl);
      setClipUrl(URL.createObjectURL(result.blob));
      setClipSize(result.blob.size);
      setClipDuration(result.durationSec);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-primary/25 bg-primary/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <Scissors className="size-4 text-primary" aria-hidden="true" />
          Quick preview clip generator (browser Web Audio)
        </p>
        <span className="text-[11px] text-muted-foreground">Exports faded WAV clip</span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
        Trim a short preview snippet with smooth fade-in/out directly from your original audio
        file. Since WaveLibrary preview uploads require MP3, convert the exported WAV to MP3
        before attaching it above (or add server-side FFmpeg transcoding later).
      </p>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="block text-[11px] text-muted-foreground">
          Start (sec)
          <input
            type="number"
            min={0}
            step={1}
            value={startSec}
            onChange={(e) => setStartSec(Math.max(0, Number(e.target.value) || 0))}
            className={`${adminInput} mt-1 h-9 text-xs`}
          />
        </label>
        <label className="block text-[11px] text-muted-foreground">
          Length (sec)
          <input
            type="number"
            min={5}
            max={90}
            step={1}
            value={durationSec}
            onChange={(e) => setDurationSec(Math.max(5, Math.min(90, Number(e.target.value) || 30)))}
            className={`${adminInput} mt-1 h-9 text-xs`}
          />
        </label>
        <label className="block text-[11px] text-muted-foreground">
          Fade in (sec)
          <input
            type="number"
            min={0}
            max={10}
            step={0.5}
            value={fadeInSec}
            onChange={(e) => setFadeInSec(Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
            className={`${adminInput} mt-1 h-9 text-xs`}
          />
        </label>
        <label className="block text-[11px] text-muted-foreground">
          Fade out (sec)
          <input
            type="number"
            min={0}
            max={10}
            step={0.5}
            value={fadeOutSec}
            onChange={(e) => setFadeOutSec(Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
            className={`${adminInput} mt-1 h-9 text-xs`}
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void onGenerate()}
          disabled={busy}
          className={`${adminOutline} h-9 text-xs`}
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Scissors className="size-3.5" aria-hidden="true" />
          )}
          {busy ? "Rendering clip…" : "Generate preview clip"}
        </button>

        {clipUrl && (
          <a
            href={clipUrl}
            download={buildPreviewClipFilename(title)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-primary-foreground"
          >
            <Download className="size-3.5" aria-hidden="true" />
            Download WAV ({formatFileSize(clipSize)})
          </a>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-2.5 text-xs text-destructive">
          {error}
        </p>
      )}

      {clipUrl && (
        <div className="mt-3">
          <p className="mb-1 text-[11px] text-emerald-300">
            Generated {Math.round(clipDuration)}s preview clip:
          </p>
          <audio controls preload="metadata" src={clipUrl} className="h-9 w-full" />
        </div>
      )}
    </div>
  );
}
