import { Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileAudio,
  ImagePlus,
  Loader2,
  Radio,
  Save,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { saveTrack } from "@/lib/admin.functions";
import { BASE_GENRES, BASE_MOODS, trackSaveInput } from "@/lib/admin-schema";
import {
  createUniqueStoragePath,
  formatFileSize,
  uploadTrackFileWithProgress,
  validateUpload,
} from "@/lib/admin-upload";
import { formatDuration } from "@/lib/format";
import { slugify } from "@/lib/track-mapping";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AdminHeading,
  AlertBanner,
  adminButton,
  adminCard,
  adminInput,
  adminOutline,
  errorText,
} from "./admin-ui";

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
  savedId?: string;
}

function titleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, "");
  return (
    withoutExt
      .replace(/^\d+[\s._-]+/, "")
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Untitled track"
  );
}

function detectDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = "metadata";
    audio.src = objectUrl;
    const finish = (sec: number) => {
      audio.removeAttribute("src");
      URL.revokeObjectURL(objectUrl);
      resolve(Number.isFinite(sec) && sec > 0 ? Math.round(sec) : 0);
    };
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
  });
}

function makeUniqueSlug(baseTitle: string, existingSlugs: Set<string>): string {
  const base = slugify(baseTitle) || `track-${crypto.randomUUID().slice(0, 8)}`;
  if (!existingSlugs.has(base)) return base;
  let counter = 2;
  while (existingSlugs.has(`${base}-${counter}`)) counter++;
  return `${base}-${counter}`;
}

export function BulkTrackUploader() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const save = useServerFn(saveTrack);

  // Shared defaults applied when adding tracks (and fallback if per-row field is blank)
  const [defaultArtist, setDefaultArtist] = useState("");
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
  const [runAction, setRunAction] = useState<"draft" | "published" | null>(null);
  const [globalError, setGlobalError] = useState("");
  const [summary, setSummary] = useState<{ saved: number; failed: number } | null>(null);

  const runningRef = useRef(false);

  async function addFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    setGlobalError("");
    setSummary(null);

    const existingSlugs = new Set(queue.map((item) => item.slug));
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

      const title = titleFromFilename(file.name);
      const slug = makeUniqueSlug(title, existingSlugs);
      existingSlugs.add(slug);
      const durationSec = await detectDuration(file);

      added.push({
        id: crypto.randomUUID(),
        file,
        mime,
        title,
        slug,
        artistName: defaultArtist,
        genre: defaultGenre || "Ambient",
        durationSec,
        coverFile: null,
        status: "queued",
        progress: 0,
        message: "",
      });
    }

    if (added.length > 0) {
      setQueue((prev) => [...prev, ...added]);
    }
    if (rejected.length > 0) {
      setGlobalError(rejected.join(" · "));
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (isRunning) return;
    void addFiles(e.dataTransfer.files);
  }

  function updateItem(id: string, patch: Partial<QueueItem>) {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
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

  function removeItem(id: string) {
    if (isRunning) return;
    setQueue((prev) => prev.filter((item) => item.id !== id));
  }

  function applyDefaultsToQueued() {
    setQueue((prev) =>
      prev.map((item) =>
        item.status === "done"
          ? item
          : {
              ...item,
              artistName: defaultArtist || item.artistName,
              genre: defaultGenre || item.genre,
            }
      )
    );
  }

  async function runBatch(targetStatus: "draft" | "published") {
    if (runningRef.current || isRunning) return;
    const pending = queue.filter((item) => item.status !== "done");
    if (pending.length === 0) {
      setGlobalError("Add at least one audio file to upload.");
      return;
    }

    setGlobalError("");
    setSummary(null);

    if (targetStatus === "published") {
      if (!rightsConfirmed) {
        setGlobalError("Check the rights confirmation box before publishing tracks.");
        return;
      }
      if (!licenseName.trim() || !licenseSummary.trim()) {
        setGlobalError("Enter both a license name and license description before publishing.");
        return;
      }
    }

    runningRef.current = true;
    setIsRunning(true);
    setRunAction(targetStatus);

    let savedCount = 0;
    let failedCount = 0;

    for (const item of pending) {
      const effectiveArtist = (item.artistName || defaultArtist).trim();
      const effectiveGenre = (item.genre || defaultGenre).trim();
      const effectiveTitle = item.title.trim();
      const effectiveSlug = item.slug.trim() || slugify(effectiveTitle);

      if (!effectiveTitle || !effectiveArtist || !effectiveGenre) {
        failedCount++;
        updateItem(item.id, {
          status: "error",
          progress: 0,
          message: "Enter a title, artist name, and genre before uploading.",
        });
        continue;
      }

      if (targetStatus === "published" && item.durationSec <= 0) {
        failedCount++;
        updateItem(item.id, {
          status: "error",
          progress: 0,
          message: "Set a duration greater than 0 seconds before publishing.",
        });
        continue;
      }

      try {
        updateItem(item.id, { status: "uploading", progress: 0, message: "Uploading audio…" });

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
            label: "preview audio",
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
        const paths: {
          original_audio_path: string | null;
          preview_audio_path: string | null;
          cover_image_path: string | null;
        } = {
          original_audio_path: null,
          preview_audio_path: null,
          cover_image_path: null,
        };

        for (const step of steps) {
          const path = createUniqueStoragePath(item.id, step.mime);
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

        updateItem(item.id, { status: "saving", progress: 99, message: "Saving track record…" });

        const raw = {
          id: item.id,
          title: effectiveTitle,
          slug: effectiveSlug,
          artist_name: effectiveArtist,
          description: "",
          genre: effectiveGenre,
          mood: defaultMood.trim(),
          instruments: [],
          tags: [],
          duration_seconds: Math.max(0, Math.round(item.durationSec)),
          content_source: source,
          is_ai_generated: isAiGenerated || source === "ai_generated",
          ai_generator: isAiGenerated || source === "ai_generated" ? aiGenerator.trim() : "",
          status: targetStatus,
          featured: false,
          rights_confirmed: rightsConfirmed,
          license_name: licenseName.trim(),
          license_summary: licenseSummary.trim(),
          commercial_use_allowed: commercialAllowed,
          attribution_required: attributionRequired,
          ...paths,
        };

        const parsed = trackSaveInput.safeParse(raw);
        if (!parsed.success) {
          throw new Error(parsed.error.issues[0]?.message ?? "Check track details.");
        }

        const result = await save({ data: parsed.data });
        savedCount++;
        updateItem(item.id, {
          status: "done",
          progress: 100,
          savedId: result.id,
          message:
            targetStatus === "published" ? "Published live" : "Saved as private draft",
        });
      } catch (err) {
        failedCount++;
        updateItem(item.id, {
          status: "error",
          progress: 0,
          message: errorText(err),
        });
      }
    }

    await queryClient.invalidateQueries({ queryKey: ["admin"] });
    await queryClient.invalidateQueries({ queryKey: ["catalogue"] });
    await router.invalidate();

    runningRef.current = false;
    setIsRunning(false);
    setRunAction(null);
    setSummary({ saved: savedCount, failed: failedCount });
  }

  const pendingCount = queue.filter((item) => item.status !== "done").length;

  return (
    <>
      <AdminHeading
        eyebrow="Bulk Upload"
        title="Upload multiple tracks"
        intro="Select or drop multiple MP3 or WAV files at once. Titles and durations are filled in automatically, and you can edit any track before saving or publishing."
      >
        <Link to="/admin/tracks" search={{}} className={adminOutline}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          All music
        </Link>
      </AdminHeading>

      <div className="space-y-6">
        {/* Shared defaults */}
        <section className={adminCard} aria-labelledby="bulk-defaults">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="bulk-defaults" className="font-display text-base font-semibold">
                1. Shared details for this batch
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Applied automatically to new tracks you add below.
              </p>
            </div>
            {pendingCount > 0 && (
              <button
                type="button"
                disabled={isRunning}
                onClick={applyDefaultsToQueued}
                className={`${adminOutline} h-8 px-3 text-xs`}
              >
                Apply artist & genre to queue
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="bulk-artist" className="mb-1.5 block text-xs font-medium">
                Default artist name <span className="text-primary">*</span>
              </label>
              <input
                id="bulk-artist"
                value={defaultArtist}
                onChange={(e) => setDefaultArtist(e.target.value)}
                placeholder="e.g. Elena Vance"
                disabled={isRunning}
                className={adminInput}
              />
            </div>

            <div>
              <label htmlFor="bulk-genre" className="mb-1.5 block text-xs font-medium">
                Default genre <span className="text-primary">*</span>
              </label>
              <input
                id="bulk-genre"
                list="bulk-genres"
                value={defaultGenre}
                onChange={(e) => setDefaultGenre(e.target.value)}
                disabled={isRunning}
                className={adminInput}
              />
              <datalist id="bulk-genres">
                {BASE_GENRES.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="bulk-mood" className="mb-1.5 block text-xs font-medium">
                Default mood (optional)
              </label>
              <input
                id="bulk-mood"
                list="bulk-moods"
                value={defaultMood}
                onChange={(e) => setDefaultMood(e.target.value)}
                placeholder="e.g. Calm"
                disabled={isRunning}
                className={adminInput}
              />
              <datalist id="bulk-moods">
                {BASE_MOODS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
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
                <SelectTrigger aria-label="Music source type" className="h-11 rounded-xl bg-background">
                  <SelectValue />
                </SelectTrigger>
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
                    const checked = e.target.checked;
                    setIsAiGenerated(checked);
                    if (checked && source === "original") setSource("ai_generated");
                    else if (!checked && source === "ai_generated") setSource("original");
                  }}
                  className="size-4 accent-primary"
                />
                <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
                AI-generated tracks
              </label>
            </div>

            {(isAiGenerated || source === "ai_generated") && (
              <div>
                <label htmlFor="bulk-ai-gen" className="mb-1.5 block text-xs font-medium">
                  AI generator name
                </label>
                <input
                  id="bulk-ai-gen"
                  value={aiGenerator}
                  onChange={(e) => setAiGenerator(e.target.value)}
                  placeholder="e.g. Suno v4"
                  disabled={isRunning}
                  className={adminInput}
                />
              </div>
            )}
          </div>

          <div className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
            <div>
              <label htmlFor="bulk-license" className="mb-1.5 block text-xs font-medium">
                License name <span className="text-primary">*</span>
              </label>
              <input
                id="bulk-license"
                value={licenseName}
                onChange={(e) => setLicenseName(e.target.value)}
                disabled={isRunning}
                className={adminInput}
              />
            </div>
            <div>
              <label htmlFor="bulk-license-summary" className="mb-1.5 block text-xs font-medium">
                License description (required to publish)
              </label>
              <input
                id="bulk-license-summary"
                value={licenseSummary}
                onChange={(e) => setLicenseSummary(e.target.value)}
                placeholder="Explain permitted personal/commercial use…"
                disabled={isRunning}
                className={adminInput}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2.5 text-xs">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={reuseMp3AsPreview}
                disabled={isRunning}
                onChange={(e) => setReuseMp3AsPreview(e.target.checked)}
                className="size-4 accent-primary"
              />
              Use each MP3 for streaming preview too
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={commercialAllowed}
                disabled={isRunning}
                onChange={(e) => setCommercialAllowed(e.target.checked)}
                className="size-4 accent-primary"
              />
              Commercial use allowed
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={attributionRequired}
                disabled={isRunning}
                onChange={(e) => setAttributionRequired(e.target.checked)}
                className="size-4 accent-primary"
              />
              Attribution required
            </label>
            <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
              <input
                type="checkbox"
                checked={rightsConfirmed}
                disabled={isRunning}
                onChange={(e) => setRightsConfirmed(e.target.checked)}
                className="size-4 accent-primary"
              />
              Confirm distribution rights for all tracks
            </label>
          </div>
        </section>

        {/* Dropzone */}
        <section className={adminCard}>
          <h2 className="mb-3 font-display text-base font-semibold">2. Select audio files</h2>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isRunning) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              isDragging
                ? "border-primary bg-primary/10"
                : "border-border bg-background/50 hover:border-primary/40"
            }`}
          >
            <UploadCloud className="size-8 text-primary" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-foreground">
              Drop multiple MP3 or WAV files here
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Max 50 MB per file · Unique filenames & slugs generated automatically
            </p>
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
            {summary.failed > 0 ? `, ${summary.failed} failed (fix and retry below)` : ""}.
          </AlertBanner>
        )}

        {/* Queue */}
        {queue.length > 0 && (
          <section className={adminCard}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold">
                  3. Upload queue ({queue.length} {queue.length === 1 ? "track" : "tracks"})
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Customize titles, artists, genres, or add cover images before uploading.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isRunning || pendingCount === 0}
                  onClick={() => void runBatch("draft")}
                  className={adminOutline}
                >
                  {isRunning && runAction === "draft" ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="size-4" aria-hidden="true" />
                  )}
                  {isRunning && runAction === "draft"
                    ? "Uploading drafts…"
                    : `Save ${pendingCount} as Draft`}
                </button>
                <button
                  type="button"
                  disabled={isRunning || pendingCount === 0}
                  onClick={() => void runBatch("published")}
                  className={adminButton}
                >
                  {isRunning && runAction === "published" ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Radio className="size-4" aria-hidden="true" />
                  )}
                  {isRunning && runAction === "published"
                    ? "Publishing…"
                    : `Publish All (${pendingCount})`}
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {queue.map((item) => {
                const locked = isRunning || item.status === "done";
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-4 ${
                      item.status === "done"
                        ? "border-emerald-500/30 bg-emerald-500/5"
                        : item.status === "error"
                          ? "border-destructive/30 bg-destructive/5"
                          : "border-border bg-background/50"
                    }`}
                  >
                    <div className="grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_160px_auto] lg:items-center">
                      <div className="min-w-0">
                        <input
                          type="text"
                          value={item.title}
                          disabled={locked}
                          aria-label={`Title for ${item.file.name}`}
                          onChange={(e) => {
                            const nextTitle = e.target.value;
                            updateItem(item.id, {
                              title: nextTitle,
                              slug: slugify(nextTitle) || item.slug,
                            });
                          }}
                          className={`${adminInput} h-9 text-xs font-medium`}
                        />
                        <p className="mt-1 truncate text-[11px] text-muted-foreground">
                          {item.file.name} · {formatFileSize(item.file.size)} ·{" "}
                          {item.durationSec > 0 ? formatDuration(item.durationSec) : "0:00"}
                        </p>
                      </div>

                      <input
                        type="text"
                        value={item.artistName}
                        disabled={locked}
                        placeholder="Artist name"
                        aria-label={`Artist for ${item.title}`}
                        onChange={(e) => updateItem(item.id, { artistName: e.target.value })}
                        className={`${adminInput} h-9 text-xs`}
                      />

                      <input
                        type="text"
                        list="bulk-genres"
                        value={item.genre}
                        disabled={locked}
                        placeholder="Genre"
                        aria-label={`Genre for ${item.title}`}
                        onChange={(e) => updateItem(item.id, { genre: e.target.value })}
                        className={`${adminInput} h-9 text-xs`}
                      />

                      <div className="flex items-center justify-end gap-1.5">
                        <label
                          title={item.coverFile ? item.coverFile.name : "Add cover image (optional)"}
                          className={`inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium ${
                            locked
                              ? "cursor-not-allowed opacity-50"
                              : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
                          }`}
                        >
                          <ImagePlus className="size-3.5" aria-hidden="true" />
                          <span>{item.coverFile ? "Cover set" : "Cover"}</span>
                          <input
                            type="file"
                            disabled={locked}
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => handleCoverPick(item.id, e)}
                            className="sr-only"
                          />
                        </label>

                        {item.status === "done" && item.savedId ? (
                          <Link
                            to="/admin/tracks/$id/edit"
                            params={{ id: item.savedId }}
                            className="inline-flex h-9 items-center rounded-lg border border-emerald-500/30 px-2.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/10"
                          >
                            Edit
                          </Link>
                        ) : (
                          <button
                            type="button"
                            disabled={isRunning}
                            onClick={() => removeItem(item.id)}
                            aria-label={`Remove ${item.title}`}
                            className="grid size-9 place-items-center rounded-lg border border-border text-muted-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    {(item.status !== "queued" || item.message) && (
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              item.status === "done"
                                ? "text-emerald-300"
                                : item.status === "error"
                                  ? "text-destructive"
                                  : "text-primary"
                            }`}
                          >
                            {item.status === "done" && (
                              <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            )}
                            {item.status === "error" && (
                              <AlertCircle className="size-3.5" aria-hidden="true" />
                            )}
                            {(item.status === "uploading" || item.status === "saving") && (
                              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                            )}
                            {item.message}
                          </span>
                          {(item.status === "uploading" || item.status === "saving") && (
                            <span className="tabular-nums text-muted-foreground">
                              {item.progress}%
                            </span>
                          )}
                        </div>
                        {(item.status === "uploading" || item.status === "saving") && (
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                            <div
                              className="h-full rounded-full bg-brand transition-all"
                              style={{ width: `${item.progress}%` }}
                            />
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
