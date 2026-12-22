import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileAudio,
  ImagePlus,
  Loader2,
  Save,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { BASE_GENRES, BASE_MOODS } from "@/lib/admin-schema";
import {
  fileExtension,
  formatFileSize,
  uploadTrackFileWithProgress,
  validateUpload,
} from "@/lib/admin-upload";
import { submitMusicianTrack } from "@/lib/community";
import { formatDuration } from "@/lib/format";
import { slugify } from "@/lib/track-mapping";
import {
  AdminHeading,
  AlertBanner,
  adminButton,
  adminCard,
  adminInput,
  adminOutline,
  errorText,
} from "@/components/admin/admin-ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type QueueStatus = "queued" | "uploading" | "saving" | "done" | "error";

interface QueueItem {
  id: string;
  file: File;
  mime: string;
  title: string;
  slug: string;
  artistName: string;
  genre: string;
  durationSec: number;
  coverFile: File | null;
  status: QueueStatus;
  progress: number;
  message: string;
}

function titleFromFilename(filename: string): string {
  return (
    filename
      .replace(/\.[^.]+$/, "")
      .replace(/^\d+[\s._-]+/, "")
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Untitled track"
  );
}

function detectDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    a.preload = "metadata";
    a.src = url;
    const done = (sec: number) => {
      a.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(sec) && sec > 0 ? Math.round(sec) : 0);
    };
    a.onloadedmetadata = () => done(a.duration);
    a.onerror = () => done(0);
  });
}

export function MusicianBulkUploader({
  userId,
  defaultArtistName,
  onDone,
  onBack,
}: {
  userId: string;
  defaultArtistName: string;
  onDone: () => Promise<void>;
  onBack: () => void;
}) {
  const [defaultArtist, setDefaultArtist] = useState(defaultArtistName);
  const [defaultGenre, setDefaultGenre] = useState("Ambient");
  const [defaultMood, setDefaultMood] = useState("");
  const [source, setSource] = useState<"original" | "ai_generated" | "licensed">("original");
  const [isAiGenerated, setIsAiGenerated] = useState(false);
  const [aiGenerator, setAiGenerator] = useState("");
  const [licenseName, setLicenseName] = useState("WaveLibrary Free License");
  const [licenseSummary, setLicenseSummary] = useState("");
  const [commercialAllowed, setCommercialAllowed] = useState(true);
  const [attributionRequired, setAttributionRequired] = useState(false);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [reuseMp3AsPreview, setReuseMp3AsPreview] = useState(true);

  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runAction, setRunAction] = useState<"draft" | "submitted" | null>(null);
  const [globalError, setGlobalError] = useState("");
  const [summary, setSummary] = useState<{ saved: number; failed: number } | null>(null);
  const runningRef = useRef(false);

  async function addFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    if (!incoming.length) return;
    setGlobalError("");
    setSummary(null);

    const added: QueueItem[] = [];
    const rejected: string[] = [];
    for (const file of incoming) {
      let mime = "";
      try {
        mime = validateUpload(file, "original");
      } catch (err) {
        rejected.push(`${file.name}: ${errorText(err)}`);
        continue;
      }
      const id = crypto.randomUUID();
      const title = titleFromFilename(file.name);
      const durationSec = await detectDuration(file);
      added.push({
        id,
        file,
        mime,
        title,
        slug: `${slugify(title) || "track"}-${id.slice(0, 6)}`,
        artistName: defaultArtist,
        genre: defaultGenre || "Ambient",
        durationSec,
        coverFile: null,
        status: "queued",
        progress: 0,
        message: "",
      });
    }
    if (added.length) setQueue((prev) => [...prev, ...added]);
    if (rejected.length) setGlobalError(rejected.join(" · "));
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (!isRunning) void addFiles(e.dataTransfer.files);
  }

  function updateItem(id: string, patch: Partial<QueueItem>) {
    setQueue((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }

  function handleCoverPick(id: string, e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    try {
      validateUpload(file, "cover");
      updateItem(id, { coverFile: file, message: "" });
    } catch (err) {
      updateItem(id, { message: `Cover skipped: ${errorText(err)}` });
    }
  }

  async function runBatch(targetStatus: "draft" | "submitted") {
    if (runningRef.current || isRunning) return;
    const pending = queue.filter((it) => it.status !== "done");
    if (!pending.length) {
      setGlobalError("Add at least one audio file to upload.");
      return;
    }
    setGlobalError("");
    setSummary(null);

    if (targetStatus === "submitted") {
      if (!rightsConfirmed) {
        setGlobalError("Check the rights confirmation box before submitting tracks.");
        return;
      }
      if (!licenseName.trim() || !licenseSummary.trim()) {
        setGlobalError("Enter both a license name and description before submitting.");
        return;
      }
    }

    runningRef.current = true;
    setIsRunning(true);
    setRunAction(targetStatus);

    let saved = 0;
    let failed = 0;
    for (const item of pending) {
      const effectiveTitle = item.title.trim();
      const effectiveArtist = (item.artistName || defaultArtist).trim();
      const effectiveGenre = (item.genre || defaultGenre).trim();
      if (!effectiveTitle || !effectiveArtist || !effectiveGenre) {
        failed++;
        updateItem(item.id, { status: "error", message: "Enter title, artist, and genre." });
        continue;
      }
      if (targetStatus === "submitted" && item.durationSec <= 0) {
        failed++;
        updateItem(item.id, { status: "error", message: "Duration must be > 0 sec to submit." });
        continue;
      }

      try {
        updateItem(item.id, { status: "uploading", progress: 0, message: "Uploading audio…" });
        const prefix = `submissions/${userId}/${item.id}`;
        const steps: Array<{
          bucket: string;
          file: File;
          mime: string;
          label: string;
          key: "original_audio_path" | "preview_audio_path" | "cover_image_path";
        }> = [
          {
            bucket: "track-downloads",
            file: item.file,
            mime: item.mime,
            label: "original audio",
            key: "original_audio_path",
          },
        ];
        if (reuseMp3AsPreview && item.mime === "audio/mpeg") {
          steps.push({
            bucket: "track-previews",
            file: item.file,
            mime: item.mime,
            label: "preview copy",
            key: "preview_audio_path",
          });
        }
        if (item.coverFile) {
          const coverMime = validateUpload(item.coverFile, "cover");
          steps.push({
            bucket: "track-covers",
            file: item.coverFile,
            mime: coverMime,
            label: "cover image",
            key: "cover_image_path",
          });
        }

        const totalBytes = steps.reduce((sum, s) => sum + s.file.size, 0);
        let doneBytes = 0;
        const paths = {
          original_audio_path: null as string | null,
          preview_audio_path: null as string | null,
          cover_image_path: null as string | null,
        };
        for (const step of steps) {
          const path = `${prefix}/${crypto.randomUUID()}.${fileExtension(step.mime)}`;
          await uploadTrackFileWithProgress({
            bucket: step.bucket,
            path,
            file: step.file,
            contentType: step.mime,
            label: step.label,
            onProgress: (pct) => {
              const overall = Math.min(
                99,
                Math.round(((doneBytes + (pct / 100) * step.file.size) / totalBytes) * 100)
              );
              updateItem(item.id, { progress: overall, message: `Uploading ${step.label}…` });
            },
          });
          doneBytes += step.file.size;
          paths[step.key] = path;
        }

        updateItem(item.id, { status: "saving", progress: 99, message: "Saving submission…" });
        const isAi = isAiGenerated || source === "ai_generated";
        await submitMusicianTrack({
          id: item.id,
          title: effectiveTitle,
          slug: item.slug,
          artist_name: effectiveArtist,
          description: "",
          genre: effectiveGenre,
          mood: defaultMood.trim() || null,
          duration_seconds: Math.max(0, Math.round(item.durationSec)),
          content_source: source,
          is_ai_generated: isAi,
          ai_generator: isAi ? aiGenerator.trim() || null : null,
          status: targetStatus,
          featured: false,
          rights_confirmed: rightsConfirmed,
          license_name: licenseName.trim(),
          license_summary: licenseSummary.trim() || null,
          commercial_use_allowed: commercialAllowed,
          attribution_required: attributionRequired,
          submitted_by: userId,
          ...paths,
        });
        saved++;
        updateItem(item.id, {
          status: "done",
          progress: 100,
          message:
            targetStatus === "submitted" ? "Submitted for admin review" : "Saved as private draft",
        });
      } catch (err) {
        failed++;
        updateItem(item.id, { status: "error", progress: 0, message: errorText(err) });
      }
    }

    await onDone();
    runningRef.current = false;
    setIsRunning(false);
    setRunAction(null);
    setSummary({ saved, failed });
  }

  const pendingCount = queue.filter((it) => it.status !== "done").length;

  return (
    <>
      <AdminHeading
        eyebrow="Bulk Upload"
        title="Upload multiple tracks"
        intro="Drop multiple MP3 or WAV files at once. Titles and durations auto-fill; submit them privately for admin approval."
      >
        <button type="button" onClick={onBack} className={adminOutline}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          All my music
        </button>
      </AdminHeading>

      <div className="space-y-6">
        <section className={adminCard}>
          <h2 className="mb-4 font-display text-base font-semibold">1. Shared details for this batch</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="mb-artist" className="mb-1.5 block text-xs font-medium">Default artist *</label>
              <input id="mb-artist" value={defaultArtist} onChange={(e) => setDefaultArtist(e.target.value)} disabled={isRunning} className={adminInput} />
            </div>
            <div>
              <label htmlFor="mb-genre" className="mb-1.5 block text-xs font-medium">Default genre *</label>
              <input id="mb-genre" list="mb-genres" value={defaultGenre} onChange={(e) => setDefaultGenre(e.target.value)} disabled={isRunning} className={adminInput} />
              <datalist id="mb-genres">{BASE_GENRES.map((g) => <option key={g} value={g} />)}</datalist>
            </div>
            <div>
              <label htmlFor="mb-mood" className="mb-1.5 block text-xs font-medium">Default mood</label>
              <input id="mb-mood" list="mb-moods" value={defaultMood} onChange={(e) => setDefaultMood(e.target.value)} disabled={isRunning} className={adminInput} />
              <datalist id="mb-moods">{BASE_MOODS.map((m) => <option key={m} value={m} />)}</datalist>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium">Music source type</label>
              <Select
                value={source}
                onValueChange={(v) => {
                  const next = v as typeof source;
                  setSource(next);
                  if (next === "ai_generated") setIsAiGenerated(true);
                }}
                disabled={isRunning}
              >
                <SelectTrigger className="h-11 rounded-xl bg-background"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="original">Original music</SelectItem>
                  <SelectItem value="ai_generated">AI-generated music</SelectItem>
                  <SelectItem value="licensed">Licensed music</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <label className="flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-input bg-background px-3.5 text-xs">
                <input
                  type="checkbox"
                  checked={isAiGenerated}
                  disabled={isRunning}
                  onChange={(e) => {
                    setIsAiGenerated(e.target.checked);
                    if (e.target.checked && source === "original") setSource("ai_generated");
                    else if (!e.target.checked && source === "ai_generated") setSource("original");
                  }}
                  className="size-4 accent-primary"
                />
                <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
                AI-generated tracks
              </label>
            </div>
            {(isAiGenerated || source === "ai_generated") && (
              <div>
                <label htmlFor="mb-ai-gen" className="mb-1.5 block text-xs font-medium">AI generator name</label>
                <input id="mb-ai-gen" value={aiGenerator} onChange={(e) => setAiGenerator(e.target.value)} disabled={isRunning} placeholder="e.g. Suno v4" className={adminInput} />
              </div>
            )}
          </div>

          <div className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
            <div>
              <label htmlFor="mb-license" className="mb-1.5 block text-xs font-medium">License name *</label>
              <input id="mb-license" value={licenseName} onChange={(e) => setLicenseName(e.target.value)} disabled={isRunning} className={adminInput} />
            </div>
            <div>
              <label htmlFor="mb-license-desc" className="mb-1.5 block text-xs font-medium">License description (required to submit)</label>
              <input id="mb-license-desc" value={licenseSummary} onChange={(e) => setLicenseSummary(e.target.value)} disabled={isRunning} placeholder="Permitted personal/commercial uses…" className={adminInput} />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2.5 text-xs">
            <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={reuseMp3AsPreview} disabled={isRunning} onChange={(e) => setReuseMp3AsPreview(e.target.checked)} className="size-4 accent-primary" />Use each MP3 for streaming preview too</label>
            <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={commercialAllowed} disabled={isRunning} onChange={(e) => setCommercialAllowed(e.target.checked)} className="size-4 accent-primary" />Commercial use allowed</label>
            <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={attributionRequired} disabled={isRunning} onChange={(e) => setAttributionRequired(e.target.checked)} className="size-4 accent-primary" />Attribution required</label>
            <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground"><input type="checkbox" checked={rightsConfirmed} disabled={isRunning} onChange={(e) => setRightsConfirmed(e.target.checked)} className="size-4 accent-primary" />Confirm distribution rights for all tracks</label>
          </div>
        </section>

        <section className={adminCard}>
          <h2 className="mb-3 font-display text-base font-semibold">2. Select audio files</h2>
          <div
            onDragOver={(e) => { e.preventDefault(); if (!isRunning) setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              isDragging ? "border-primary bg-primary/10" : "border-border bg-background/50 hover:border-primary/40"
            }`}
          >
            <UploadCloud className="size-8 text-primary" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold">Drop multiple MP3 or WAV files here</p>
            <p className="mt-1 text-xs text-muted-foreground">Max 50 MB per file · Saved privately pending approval</p>
            <label className={`${adminOutline} mt-4 cursor-pointer`}>
              <FileAudio className="size-4" aria-hidden="true" />
              Choose multiple audio files
              <input
                type="file"
                multiple
                disabled={isRunning}
                accept="audio/mpeg,audio/wav,audio/x-wav,.mp3,.wav"
                onChange={(e) => {
                  if (e.currentTarget.files) void addFiles(e.currentTarget.files);
                  e.currentTarget.value = "";
                }}
                className="sr-only"
              />
            </label>
          </div>
        </section>

        {globalError && <AlertBanner tone="error">{globalError}</AlertBanner>}
        {summary && (
          <AlertBanner tone={summary.failed > 0 ? "warning" : "success"}>
            Batch finished: <strong>{summary.saved}</strong> uploaded
            {summary.failed > 0 ? `, ${summary.failed} failed` : ""}.
          </AlertBanner>
        )}

        {queue.length > 0 && (
          <section className={adminCard}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold">3. Upload queue ({queue.length})</h2>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={isRunning || pendingCount === 0} onClick={() => void runBatch("draft")} className={adminOutline}>
                  {isRunning && runAction === "draft" ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  Save {pendingCount} as Draft
                </button>
                <button type="button" disabled={isRunning || pendingCount === 0} onClick={() => void runBatch("submitted")} className={adminButton}>
                  {isRunning && runAction === "submitted" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  Submit All ({pendingCount})
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {queue.map((item) => {
                const locked = isRunning || item.status === "done";
                return (
                  <div key={item.id} className={`rounded-xl border p-4 ${item.status === "done" ? "border-emerald-500/30 bg-emerald-500/5" : item.status === "error" ? "border-destructive/30 bg-destructive/5" : "border-border bg-background/50"}`}>
                    <div className="grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_160px_auto] lg:items-center">
                      <div className="min-w-0">
                        <input value={item.title} disabled={locked} onChange={(e) => updateItem(item.id, { title: e.target.value, slug: `${slugify(e.target.value) || "track"}-${item.id.slice(0, 6)}` })} className={`${adminInput} h-9 text-xs font-medium`} />
                        <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.file.name} · {formatFileSize(item.file.size)} · {formatDuration(item.durationSec)}</p>
                      </div>
                      <input value={item.artistName} disabled={locked} placeholder="Artist" onChange={(e) => updateItem(item.id, { artistName: e.target.value })} className={`${adminInput} h-9 text-xs`} />
                      <input list="mb-genres" value={item.genre} disabled={locked} placeholder="Genre" onChange={(e) => updateItem(item.id, { genre: e.target.value })} className={`${adminInput} h-9 text-xs`} />
                      <div className="flex items-center justify-end gap-1.5">
                        <label className={`inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium ${locked ? "cursor-not-allowed opacity-50" : "border-border text-muted-foreground hover:bg-secondary"}`}>
                          <ImagePlus className="size-3.5" />
                          <span>{item.coverFile ? "Cover set" : "Cover"}</span>
                          <input type="file" disabled={locked} accept="image/jpeg,image/png,image/webp" onChange={(e) => handleCoverPick(item.id, e)} className="sr-only" />
                        </label>
                        <button type="button" disabled={isRunning} onClick={() => setQueue((prev) => prev.filter((x) => x.id !== item.id))} aria-label={`Remove ${item.title}`} className="grid size-9 place-items-center rounded-lg border border-border text-muted-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive disabled:opacity-40">
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                    {(item.status !== "queued" || item.message) && (
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className={`inline-flex items-center gap-1.5 ${item.status === "done" ? "text-emerald-300" : item.status === "error" ? "text-destructive" : "text-primary"}`}>
                            {item.status === "done" && <CheckCircle2 className="size-3.5" />}
                            {item.status === "error" && <AlertCircle className="size-3.5" />}
                            {(item.status === "uploading" || item.status === "saving") && <Loader2 className="size-3.5 animate-spin" />}
                            {item.message}
                          </span>
                          {(item.status === "uploading" || item.status === "saving") && <span className="tabular-nums text-muted-foreground">{item.progress}%</span>}
                        </div>
                        {(item.status === "uploading" || item.status === "saving") && (
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
                            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${item.progress}%` }} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
