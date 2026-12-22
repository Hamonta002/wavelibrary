import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  FileAudio,
  ImageIcon,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { BASE_GENRES, BASE_MOODS } from "@/lib/admin-schema";
import {
  fileExtension,
  formatFileSize,
  uploadTrackFileWithProgress,
  validateUpload,
  type UploadKind,
} from "@/lib/admin-upload";
import {
  submitMusicianTrack,
  updateMusicianTrack,
  type MusicianSubmissionRow,
} from "@/lib/community";
import { slugify } from "@/lib/track-mapping";
import {
  AdminHeading,
  AlertBanner,
  Cover,
  StatusBadge,
  adminButton,
  adminCard,
  adminInput,
  adminOutline,
  errorText,
} from "@/components/admin/admin-ui";
import { PreviewClipTool } from "@/components/admin/PreviewClipTool";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type UploadField = "cover" | "preview" | "original";

function Field({
  label,
  name,
  hint,
  required,
  children,
}: {
  label: string;
  name: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={name} className="mb-2 block text-xs font-medium text-foreground">
        {label}
        {required && <span className="ml-1 text-primary">*</span>}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  );
}

function splitList(value: FormDataEntryValue | null): string[] {
  return String(value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function ChecklistItem({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className={`flex items-center gap-2 text-xs ${ok ? "text-emerald-300" : "text-muted-foreground"}`}>
      {ok ? (
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Circle className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />
      )}
      <span>{label}</span>
    </li>
  );
}

export function MusicianTrackEditor({
  userId,
  defaultArtistName,
  track,
  onSaved,
  onBack,
}: {
  userId: string;
  defaultArtistName: string;
  track?: MusicianSubmissionRow;
  onSaved: (message: string) => Promise<void>;
  onBack: () => void;
}) {
  const [id] = useState(() => track?.id ?? crypto.randomUUID());
  const [title, setTitle] = useState(track?.title ?? "");
  const [slug, setSlug] = useState(track?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(track));
  const [artistName, setArtistName] = useState(track?.artist_name || defaultArtistName);
  const [genre, setGenre] = useState(track?.genre ?? "");
  const [durationSeconds, setDurationSeconds] = useState<number>(track?.duration_seconds ?? 0);

  const [source, setSource] = useState<"original" | "ai_generated" | "licensed">(
    track?.content_source ?? "original"
  );
  const [isAiGenerated, setIsAiGenerated] = useState(
    Boolean(track?.is_ai_generated || track?.content_source === "ai_generated")
  );
  const [aiGenerator, setAiGenerator] = useState(track?.ai_generator ?? "");

  const [licenseName, setLicenseName] = useState(
    track?.license_name ?? "WaveLibrary Free License"
  );
  const [licenseSummary, setLicenseSummary] = useState(track?.license_summary ?? "");
  const [rightsConfirmed, setRightsConfirmed] = useState(track?.rights_confirmed ?? false);
  const [commercialAllowed, setCommercialAllowed] = useState(
    track?.commercial_use_allowed ?? true
  );
  const [attributionRequired, setAttributionRequired] = useState(
    track?.attribution_required ?? false
  );

  const [paths, setPaths] = useState({
    cover_image_path: track?.cover_image_path ?? null,
    preview_audio_path: track?.preview_audio_path ?? null,
    original_audio_path: track?.original_audio_path ?? null,
  });

  const [selectedFiles, setSelectedFiles] = useState<
    Partial<Record<UploadField, { name: string; size: number }>>
  >({});
  const [fileErrors, setFileErrors] = useState<Partial<Record<UploadField, string>>>({});
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [localPreviewAudioUrl, setLocalPreviewAudioUrl] = useState<string | null>(null);
  const [localOriginalAudioUrl, setLocalOriginalAudioUrl] = useState<string | null>(null);
  const [originalFileObj, setOriginalFileObj] = useState<File | null>(null);
  const [reuseOriginalAsPreview, setReuseOriginalAsPreview] = useState(true);

  const [busy, setBusy] = useState(false);
  const [activeAction, setActiveAction] = useState<"draft" | "submitted" | null>(null);
  const [uploadStatus, setUploadStatus] = useState("");
  const [overallProgress, setOverallProgress] = useState<number | null>(null);
  const [fileProgress, setFileProgress] = useState<Partial<Record<UploadField, number>>>({});
  const [saveError, setSaveError] = useState("");

  const formRef = useRef<HTMLFormElement | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    };
  }, [coverPreviewUrl]);
  useEffect(() => {
    return () => {
      if (localPreviewAudioUrl) URL.revokeObjectURL(localPreviewAudioUrl);
    };
  }, [localPreviewAudioUrl]);
  useEffect(() => {
    return () => {
      if (localOriginalAudioUrl) URL.revokeObjectURL(localOriginalAudioUrl);
    };
  }, [localOriginalAudioUrl]);

  function clearFileSelection(field: UploadField) {
    setSelectedFiles((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setFileErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setFileProgress((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });

    if (field === "cover" && coverPreviewUrl) {
      URL.revokeObjectURL(coverPreviewUrl);
      setCoverPreviewUrl(null);
    }
    if (field === "preview" && localPreviewAudioUrl) {
      URL.revokeObjectURL(localPreviewAudioUrl);
      setLocalPreviewAudioUrl(null);
    }
    if (field === "original") {
      if (localOriginalAudioUrl) {
        URL.revokeObjectURL(localOriginalAudioUrl);
        setLocalOriginalAudioUrl(null);
      }
      setOriginalFileObj(null);
    }

    const input = formRef.current?.elements.namedItem(field);
    if (input instanceof HTMLInputElement) input.value = "";
  }

  function handleFileChange(field: UploadField, e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    if (!file) {
      clearFileSelection(field);
      return;
    }
    const kind: UploadKind =
      field === "cover" ? "cover" : field === "preview" ? "preview" : "original";

    try {
      validateUpload(file, kind);
      setFileErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    } catch (err) {
      clearFileSelection(field);
      setFileErrors((prev) => ({ ...prev, [field]: errorText(err) }));
      return;
    }

    setSelectedFiles((prev) => ({
      ...prev,
      [field]: { name: file.name, size: file.size },
    }));

    if (field === "cover") {
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
      setCoverPreviewUrl(URL.createObjectURL(file));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    if (field === "preview") {
      if (localPreviewAudioUrl) URL.revokeObjectURL(localPreviewAudioUrl);
      setLocalPreviewAudioUrl(objectUrl);
    } else {
      if (localOriginalAudioUrl) URL.revokeObjectURL(localOriginalAudioUrl);
      setLocalOriginalAudioUrl(objectUrl);
      setOriginalFileObj(file);
    }

    const audio = new Audio();
    audio.preload = "metadata";
    audio.src = objectUrl;
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDurationSeconds((cur) => (cur > 0 ? cur : Math.round(audio.duration)));
      }
      audio.removeAttribute("src");
    };
    audio.onerror = () => audio.removeAttribute("src");
  }

  async function triggerSave(targetStatus: "draft" | "submitted") {
    if (submittingRef.current || busy) return;
    const formEl = formRef.current;
    if (!formEl || !formEl.reportValidity()) return;

    submittingRef.current = true;
    setBusy(true);
    setActiveAction(targetStatus);
    setSaveError("");

    try {
      const form = new FormData(formEl);
      const nextPaths = { ...paths };
      const uploadDefs = [
        { field: "cover" as const, label: "cover image", key: "cover_image_path" as const, bucket: "track-covers", kind: "cover" as const },
        { field: "preview" as const, label: "preview audio", key: "preview_audio_path" as const, bucket: "track-previews", kind: "preview" as const },
        { field: "original" as const, label: "original audio", key: "original_audio_path" as const, bucket: "track-downloads", kind: "original" as const },
      ];

      const pendingUploads: Array<{ def: (typeof uploadDefs)[number]; file: File; mime: string }> = [];
      for (const def of uploadDefs) {
        const file = form.get(def.field);
        if (file instanceof File && file.size > 0) {
          const mime = validateUpload(file, def.kind);
          pendingUploads.push({ def, file, mime });
        }
      }

      const hasExplicitPreview = pendingUploads.some((u) => u.def.field === "preview");
      const originalUpload = pendingUploads.find((u) => u.def.field === "original");
      if (reuseOriginalAsPreview && !hasExplicitPreview && originalUpload?.mime === "audio/mpeg") {
        pendingUploads.push({
          def: uploadDefs[1]!,
          file: originalUpload.file,
          mime: originalUpload.mime,
        });
      }

      if (targetStatus === "submitted") {
        const willHaveOriginal = Boolean(
          nextPaths.original_audio_path || pendingUploads.some((u) => u.def.field === "original")
        );
        if (!rightsConfirmed) {
          throw new Error("Please confirm you hold the rights to distribute this music.");
        }
        if (!licenseName.trim() || !licenseSummary.trim()) {
          throw new Error("Enter both a license name and license description before submitting.");
        }
        if (!willHaveOriginal) {
          throw new Error("Attach an original audio file (MP3 or WAV) before submitting.");
        }
        if (durationSeconds <= 0) {
          throw new Error("Duration must be greater than 0 seconds before submitting.");
        }
      }

      // Upload strictly into the musician's isolated RLS folder: submissions/<userId>/<trackId>/<file>
      if (pendingUploads.length > 0) {
        const totalBytes = pendingUploads.reduce((sum, u) => sum + u.file.size, 0);
        let uploadedBytes = 0;
        setOverallProgress(0);
        for (const item of pendingUploads) {
          setUploadStatus(`Uploading ${item.def.label}…`);
          const path = `submissions/${userId}/${id}/${crypto.randomUUID()}.${fileExtension(item.mime)}`;
          await uploadTrackFileWithProgress({
            bucket: item.def.bucket,
            path,
            file: item.file,
            contentType: item.mime,
            label: item.def.label,
            onProgress: (pct) => {
              setFileProgress((prev) => ({ ...prev, [item.def.field]: pct }));
              setOverallProgress(
                Math.min(99, Math.round(((uploadedBytes + (pct / 100) * item.file.size) / totalBytes) * 100))
              );
            },
          });
          uploadedBytes += item.file.size;
          nextPaths[item.def.key] = path;
          setPaths({ ...nextPaths });
          clearFileSelection(item.def.field);
        }
        setOverallProgress(100);
      }

      setUploadStatus(targetStatus === "submitted" ? "Submitting for review…" : "Saving draft…");
      const text = (key: string) => String(form.get(key) ?? "");
      const safeSlug = slug.trim() || `${slugify(title) || "track"}-${id.slice(0, 6)}`;
      const isAi = isAiGenerated || source === "ai_generated";

      const payload: Record<string, unknown> = {
        id,
        title: title.trim(),
        slug: safeSlug,
        artist_name: artistName.trim(),
        description: text("description"),
        genre: genre.trim(),
        mood: text("mood").trim() || null,
        instruments: splitList(form.get("instruments")),
        tags: splitList(form.get("tags")),
        duration_seconds: Math.max(0, Math.round(Number(durationSeconds) || 0)),
        content_source: source,
        is_ai_generated: isAi,
        ai_generator: isAi ? aiGenerator.trim() || null : null,
        status: targetStatus,
        rights_confirmed: rightsConfirmed,
        license_name: licenseName.trim(),
        license_summary: licenseSummary.trim() || null,
        commercial_use_allowed: commercialAllowed,
        attribution_required: attributionRequired,
        ...nextPaths,
      };

      if (track) {
        await updateMusicianTrack(id, payload);
      } else {
        payload["submitted_by"] = userId;
        payload["featured"] = false;
        await submitMusicianTrack(payload);
      }

      await onSaved(
        targetStatus === "submitted"
          ? "Track submitted for admin review! It stays private until approved."
          : "Draft saved privately to your studio."
      );
    } catch (err) {
      setSaveError(errorText(err));
    } finally {
      submittingRef.current = false;
      setBusy(false);
      setActiveAction(null);
      setUploadStatus("");
      setOverallProgress(null);
      setFileProgress({});
    }
  }

  const originalSelectedIsMp3 = Boolean(
    originalFileObj &&
      (originalFileObj.type.toLowerCase().includes("mpeg") ||
        originalFileObj.type.toLowerCase().includes("mp3") ||
        originalFileObj.name.toLowerCase().endsWith(".mp3"))
  );
  const willReuseMp3 = reuseOriginalAsPreview && !selectedFiles.preview && originalSelectedIsMp3;
  const hasCover = Boolean(paths.cover_image_path || selectedFiles.cover);
  const hasPreview = Boolean(paths.preview_audio_path || selectedFiles.preview || willReuseMp3);
  const hasOriginal = Boolean(paths.original_audio_path || selectedFiles.original);
  const hasLicense = Boolean(licenseName.trim() && licenseSummary.trim());
  const hasDuration = durationSeconds > 0;
  const readyToSubmit = rightsConfirmed && hasLicense && hasOriginal && hasDuration;

  return (
    <>
      <AdminHeading
        eyebrow={track ? "Edit Submission" : "Upload Music"}
        title={track ? `Edit “${track.title}”` : "Upload new music"}
        intro="Add track details, audio files, and license terms. Save privately as a draft or submit for admin approval."
      >
        <button type="button" onClick={onBack} className={adminOutline}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          All my music
        </button>
      </AdminHeading>

      {track?.review_notes && (
        <AlertBanner tone="warning" className="mb-6">
          <strong>Admin review note:</strong> {track.review_notes}
        </AlertBanner>
      )}

      <form
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          void triggerSave("draft");
        }}
        className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_330px]"
      >
        <fieldset disabled={busy} className="min-w-0 space-y-6">
          {/* 1. Track details */}
          <div className={adminCard}>
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-foreground">
                  1. Track information
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Help listeners discover your music through search, genres, and moods.
                </p>
              </div>
              {track && <StatusBadge status={track.status} />}
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Track title" name="mus-title" required>
                <input
                  id="mus-title"
                  name="title"
                  required
                  maxLength={200}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (!slugTouched) setSlug(slugify(e.target.value));
                  }}
                  placeholder="e.g. Midnight Horizons"
                  className={adminInput}
                />
              </Field>
              <Field label="Artist name" name="mus-artist" required>
                <input
                  id="mus-artist"
                  name="artist_name"
                  required
                  maxLength={200}
                  value={artistName}
                  onChange={(e) => setArtistName(e.target.value)}
                  className={adminInput}
                />
              </Field>
              <Field
                label="Web link name (URL slug)"
                name="mus-slug"
                required
                hint="Auto-filled from title. Lowercase letters, numbers, and hyphens."
              >
                <input
                  id="mus-slug"
                  name="slug"
                  required
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value);
                  }}
                  className={adminInput}
                />
              </Field>
              <Field label="Genre" name="mus-genre" required>
                <input
                  id="mus-genre"
                  name="genre"
                  required
                  maxLength={100}
                  list="mus-genres"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  placeholder="Choose or type a genre"
                  className={adminInput}
                />
                <datalist id="mus-genres">
                  {BASE_GENRES.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              </Field>
              <Field label="Mood" name="mus-mood" hint="Optional.">
                <input
                  id="mus-mood"
                  name="mood"
                  maxLength={100}
                  list="mus-moods"
                  defaultValue={track?.mood ?? ""}
                  placeholder="e.g. Inspiring, Calm"
                  className={adminInput}
                />
                <datalist id="mus-moods">
                  {BASE_MOODS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </Field>
              <Field
                label="Duration (seconds)"
                name="mus-duration"
                hint="Auto-detected when you choose an audio file."
              >
                <input
                  id="mus-duration"
                  name="duration_seconds"
                  required
                  type="number"
                  min={0}
                  max={86400}
                  step={1}
                  value={durationSeconds}
                  onChange={(e) => setDurationSeconds(Number(e.target.value) || 0)}
                  className={adminInput}
                />
              </Field>
            </div>

            <div className="mt-5">
              <Field
                label="Track description (optional)"
                name="mus-description"
                hint="Optional. Leave blank if you prefer."
              >
                <textarea
                  id="mus-description"
                  name="description"
                  rows={4}
                  maxLength={10000}
                  defaultValue={track?.description ?? ""}
                  placeholder="Describe the atmosphere, instrumentation, and ideal projects…"
                  className={`${adminInput} h-auto py-3`}
                />
              </Field>
            </div>

            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <Field label="Instruments" name="mus-instruments" hint="Comma separated.">
                <input
                  id="mus-instruments"
                  name="instruments"
                  defaultValue={track?.instruments.join(", ") ?? ""}
                  placeholder="Piano, Strings, Synth"
                  className={adminInput}
                />
              </Field>
              <Field label="Tags" name="mus-tags" hint="Comma separated keywords.">
                <input
                  id="mus-tags"
                  name="tags"
                  defaultValue={track?.tags.join(", ") ?? ""}
                  placeholder="cinematic, documentary, uplifting"
                  className={adminInput}
                />
              </Field>
            </div>
          </div>

          {/* 2. Cover & Audio */}
          <div className={adminCard}>
            <div className="mb-5">
              <h2 className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
                <UploadCloud className="size-5 text-primary" aria-hidden="true" />
                2. Cover image & audio files
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Files stay private in your submission folder until an administrator approves them.
              </p>
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-dashed border-border bg-background/50 p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <Cover
                    url={coverPreviewUrl ?? track?.coverUrl ?? null}
                    title={title || "Track cover"}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <Field
                      name="cover"
                      label="Music cover image (optional)"
                      hint="JPG, PNG, or WebP · Max 5 MB"
                    >
                      <input
                        id="cover"
                        name="cover"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleFileChange("cover", e)}
                        className="block w-full text-xs text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-xs file:font-medium file:text-foreground"
                      />
                    </Field>
                    {fileErrors.cover && (
                      <p role="alert" className="mt-2 text-xs text-destructive">
                        {fileErrors.cover}
                      </p>
                    )}
                    {selectedFiles.cover && (
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 text-primary">
                          <ImageIcon className="size-3.5" aria-hidden="true" />
                          {selectedFiles.cover.name} ({formatFileSize(selectedFiles.cover.size)})
                        </span>
                        <button
                          type="button"
                          onClick={() => clearFileSelection("cover")}
                          className="text-muted-foreground underline hover:text-foreground"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                    {typeof fileProgress.cover === "number" && (
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${fileProgress.cover}%` }} />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-dashed border-border bg-background/50 p-4">
                <Field
                  name="preview"
                  label="Preview audio file (MP3, optional)"
                  hint="Optional. MP3 only · Max 50 MB. Leave blank if reusing your Original MP3 below."
                >
                  <input
                    id="preview"
                    name="preview"
                    type="file"
                    accept="audio/mpeg,.mp3"
                    onChange={(e) => handleFileChange("preview", e)}
                    className="block w-full text-xs text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-xs file:font-medium file:text-foreground"
                  />
                </Field>
                {fileErrors.preview && (
                  <p role="alert" className="mt-2 text-xs text-destructive">{fileErrors.preview}</p>
                )}
                {selectedFiles.preview && (
                  <p className="mt-2 flex items-center gap-2 text-[11px] text-primary">
                    <FileAudio className="size-3.5" aria-hidden="true" />
                    {selectedFiles.preview.name} ({formatFileSize(selectedFiles.preview.size)})
                  </p>
                )}
                {localPreviewAudioUrl && (
                  <audio controls preload="metadata" src={localPreviewAudioUrl} className="mt-3 h-9 w-full" />
                )}
                {typeof fileProgress.preview === "number" && (
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${fileProgress.preview}%` }} />
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-dashed border-border bg-background/50 p-4">
                <Field
                  name="original"
                  label="Original audio file (MP3 or WAV)"
                  hint="MP3 or WAV · Max 50 MB"
                  required={!paths.original_audio_path}
                >
                  <input
                    id="original"
                    name="original"
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/x-wav,.mp3,.wav"
                    onChange={(e) => handleFileChange("original", e)}
                    className="block w-full text-xs text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-xs file:font-medium file:text-foreground"
                  />
                </Field>
                {fileErrors.original && (
                  <p role="alert" className="mt-2 text-xs text-destructive">{fileErrors.original}</p>
                )}
                {selectedFiles.original ? (
                  <p className="mt-2 flex items-center gap-2 text-[11px] text-primary">
                    <FileAudio className="size-3.5" aria-hidden="true" />
                    {selectedFiles.original.name} ({formatFileSize(selectedFiles.original.size)})
                  </p>
                ) : paths.original_audio_path ? (
                  <p className="mt-2 text-[11px] text-emerald-300">
                    Stored file: {paths.original_audio_path.split("/").at(-1)} · choose a file to replace it
                  </p>
                ) : null}
                {localOriginalAudioUrl && (
                  <audio controls preload="metadata" src={localOriginalAudioUrl} className="mt-3 h-9 w-full" />
                )}
                {originalSelectedIsMp3 && !selectedFiles.preview && (
                  <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-primary/25 bg-primary/5 p-3 text-xs">
                    <input
                      type="checkbox"
                      checked={reuseOriginalAsPreview}
                      onChange={(e) => setReuseOriginalAsPreview(e.target.checked)}
                      className="mt-0.5 size-4 rounded accent-primary"
                    />
                    <span>
                      <strong className="font-medium text-foreground">
                        Use this MP3 for streaming preview too
                      </strong>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        Uploads the same MP3 for both preview playback and download.
                      </span>
                    </span>
                  </label>
                )}
                {originalFileObj && (
                  <PreviewClipTool sourceFile={originalFileObj} title={title} />
                )}
                {typeof fileProgress.original === "number" && (
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${fileProgress.original}%` }} />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 3. Source & AI */}
          <div className={adminCard}>
            <h2 className="mb-4 flex items-center gap-2 font-display text-base font-semibold text-foreground">
              <Sparkles className="size-5 text-primary" aria-hidden="true" />
              3. Source & AI transparency
            </h2>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs font-medium text-foreground">
                  Music source type
                </label>
                <Select
                  value={source}
                  onValueChange={(v) => {
                    const next = v as typeof source;
                    setSource(next);
                    if (next === "ai_generated") setIsAiGenerated(true);
                  }}
                  disabled={busy}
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
                <label className="flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl border border-input bg-background px-3.5 text-sm">
                  <input
                    type="checkbox"
                    checked={isAiGenerated}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsAiGenerated(checked);
                      if (checked && source === "original") setSource("ai_generated");
                      else if (!checked && source === "ai_generated") setSource("original");
                    }}
                    className="size-4 rounded accent-primary"
                  />
                  AI-generated track
                </label>
              </div>
            </div>
            {(isAiGenerated || source === "ai_generated") && (
              <div className="mt-5">
                <Field name="mus-ai-gen" label="AI generator name" hint="Example: Suno, Udio, AIVA.">
                  <input
                    id="mus-ai-gen"
                    value={aiGenerator}
                    onChange={(e) => setAiGenerator(e.target.value)}
                    placeholder="e.g. Suno v4"
                    className={adminInput}
                  />
                </Field>
              </div>
            )}
          </div>

          {/* 4. Licensing & Rights */}
          <div className={adminCard}>
            <h2 className="mb-4 flex items-center gap-2 font-display text-base font-semibold text-foreground">
              <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
              4. License & rights confirmation
            </h2>
            <Field label="License name" name="mus-license" required>
              <input
                id="mus-license"
                value={licenseName}
                onChange={(e) => setLicenseName(e.target.value)}
                required
                className={adminInput}
              />
            </Field>
            <div className="mt-5">
              <Field
                label="License description"
                name="mus-license-desc"
                hint="Required when submitting for review."
              >
                <textarea
                  id="mus-license-desc"
                  rows={3}
                  value={licenseSummary}
                  onChange={(e) => setLicenseSummary(e.target.value)}
                  placeholder="Describe how creators may use this track…"
                  className={`${adminInput} h-auto py-3`}
                />
              </Field>
            </div>
            <div className="mt-5 space-y-3 rounded-xl border border-border bg-background/50 p-4 text-xs">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={commercialAllowed}
                  onChange={(e) => setCommercialAllowed(e.target.checked)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <strong className="font-medium text-foreground">Commercial use allowed</strong>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={attributionRequired}
                  onChange={(e) => setAttributionRequired(e.target.checked)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <strong className="font-medium text-foreground">Attribution required</strong>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 border-t border-border pt-3">
                <input
                  type="checkbox"
                  checked={rightsConfirmed}
                  onChange={(e) => setRightsConfirmed(e.target.checked)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <strong className="font-medium text-foreground">
                    Rights confirmation <span className="text-primary">*</span>
                  </strong>
                  <span className="mt-0.5 block text-muted-foreground">
                    I confirm I own or hold full permission to distribute this music on WaveLibrary.
                  </span>
                </span>
              </label>
            </div>
          </div>
        </fieldset>

        {/* Sticky action panel */}
        <aside className="space-y-5 xl:sticky xl:top-6 xl:self-start">
          <div className={adminCard}>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-foreground">Submission</h2>
              {track && <StatusBadge status={track.status} />}
            </div>

            <div className="mb-5 flex items-center gap-3 rounded-xl border border-border bg-background/60 p-3">
              <Cover
                url={coverPreviewUrl ?? track?.coverUrl ?? null}
                title={title || "Track preview"}
                size="md"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {title || "Untitled track"}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {artistName || "Artist"}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-background/50 p-3.5">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Ready to submit?
              </p>
              <ul className="space-y-2">
                <ChecklistItem ok={hasCover} label="Cover image (optional)" />
                <ChecklistItem
                  ok={hasPreview}
                  label={
                    willReuseMp3
                      ? "Preview audio (reusing Original MP3)"
                      : "Preview audio (MP3, optional)"
                  }
                />
                <ChecklistItem ok={hasOriginal} label="Original audio (MP3 or WAV)" />
                <ChecklistItem ok={hasDuration} label="Duration set (> 0 sec)" />
                <ChecklistItem ok={hasLicense} label="License name & description" />
                <ChecklistItem ok={rightsConfirmed} label="Rights confirmation checked" />
              </ul>
            </div>

            {uploadStatus && (
              <div role="status" className="mt-5 rounded-xl border border-primary/25 bg-primary/10 p-3">
                <div className="flex items-center justify-between text-xs font-medium text-primary">
                  <span>{uploadStatus}</span>
                  {overallProgress !== null && (
                    <span className="tabular-nums">{overallProgress}%</span>
                  )}
                </div>
                {overallProgress !== null && (
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-brand transition-all"
                      style={{ width: `${overallProgress}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            {saveError && (
              <AlertBanner tone="error" className="mt-4">
                {saveError}
              </AlertBanner>
            )}

            <div className="mt-6 grid gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void triggerSave("submitted")}
                className={`${adminButton} w-full`}
              >
                <Send className="size-4" aria-hidden="true" />
                {activeAction === "submitted" ? "Submitting…" : "Submit for Admin Review"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void triggerSave("draft")}
                className={`${adminOutline} w-full`}
              >
                <Save className="size-4" aria-hidden="true" />
                {activeAction === "draft" ? "Saving draft…" : "Save as Draft"}
              </button>
            </div>

            {!readyToSubmit && (
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                Save as a private draft anytime. Complete required items above to submit for
                approval.
              </p>
            )}
          </div>
          <p className="px-2 text-xs leading-relaxed text-muted-foreground">
            Only administrators can approve and publish tracks to the public library.
          </p>
        </aside>
      </form>
    </>
  );
}
