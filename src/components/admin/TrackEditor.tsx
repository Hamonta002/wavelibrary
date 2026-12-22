import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileAudio,
  ImageIcon,
  Radio,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { deleteTrack, saveTrack } from "@/lib/admin.functions";
import {
  BASE_GENRES,
  BASE_MOODS,
  trackSaveInput,
  type AdminTrack,
} from "@/lib/admin-schema";
import {
  createUniqueStoragePath,
  formatFileSize,
  uploadTrackFileWithProgress,
  validateUpload,
  type UploadKind,
} from "@/lib/admin-upload";
import { slugify } from "@/lib/track-mapping";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  Cover,
  StatusBadge,
  adminButton,
  adminCard,
  adminDanger,
  adminInput,
  adminOutline,
  errorText,
} from "./admin-ui";
import { PreviewClipTool } from "./PreviewClipTool";

type TargetStatus = "draft" | "published" | "archived";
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
    <li
      className={`flex items-center gap-2 text-xs ${
        ok ? "text-emerald-300" : "text-muted-foreground"
      }`}
    >
      {ok ? (
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Circle className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />
      )}
      <span>{label}</span>
    </li>
  );
}

export function TrackEditor({
  track,
  saved,
  warning,
}: {
  track?: AdminTrack;
  saved?: string | undefined;
  warning?: string | undefined;
}) {
  const [id] = useState(() => track?.id ?? crypto.randomUUID());
  const [title, setTitle] = useState(track?.title ?? "");
  const [slug, setSlug] = useState(track?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(track));
  const [artistName, setArtistName] = useState(track?.artist_name ?? "");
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
  const [featured, setFeatured] = useState(track?.featured ?? false);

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

  const [activeAction, setActiveAction] = useState<TargetStatus | null>(null);
  const [uploadStatus, setUploadStatus] = useState("");
  const [overallProgress, setOverallProgress] = useState<number | null>(null);
  const [fileProgress, setFileProgress] = useState<Partial<Record<UploadField, number>>>({});
  const [deleteOpen, setDeleteOpen] = useState(false);

  const formRef = useRef<HTMLFormElement | null>(null);
  const submittingRef = useRef(false);

  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  const save = useServerFn(saveTrack);
  const remove = useServerFn(deleteTrack);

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

  function handleTitleChange(value: string) {
    setTitle(value);
    if (!slugTouched) {
      setSlug(slugify(value));
    }
  }

  function handleAiCheckbox(checked: boolean) {
    setIsAiGenerated(checked);
    if (checked && source === "original") {
      setSource("ai_generated");
    } else if (!checked && source === "ai_generated") {
      setSource("original");
    }
  }

  function handleSourceChange(value: "original" | "ai_generated" | "licensed") {
    setSource(value);
    if (value === "ai_generated") {
      setIsAiGenerated(true);
    }
  }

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
    if (field === "original" && localOriginalAudioUrl) {
      URL.revokeObjectURL(localOriginalAudioUrl);
      setLocalOriginalAudioUrl(null);
    }
    if (field === "original") {
      setOriginalFileObj(null);
    }

    const input = formRef.current?.elements.namedItem(field);
    if (input instanceof HTMLInputElement) {
      input.value = "";
    }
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
    const cleanup = () => {
      audio.removeAttribute("src");
    };
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDurationSeconds((current) => (current > 0 ? current : Math.round(audio.duration)));
      }
      cleanup();
    };
    audio.onerror = cleanup;
  }

  const saveMutation = useMutation({
    mutationFn: async ({
      form,
      targetStatus,
    }: {
      form: FormData;
      targetStatus: TargetStatus;
    }) => {
      const nextPaths = { ...paths };
      const uploadDefs = [
        {
          field: "cover" as const,
          label: "cover image",
          key: "cover_image_path" as const,
          bucket: "track-covers",
          kind: "cover" as const,
        },
        {
          field: "preview" as const,
          label: "preview audio",
          key: "preview_audio_path" as const,
          bucket: "track-previews",
          kind: "preview" as const,
        },
        {
          field: "original" as const,
          label: "original audio",
          key: "original_audio_path" as const,
          bucket: "track-downloads",
          kind: "original" as const,
        },
      ];

      // Determine pending files and validate BEFORE uploading anything.
      const pendingUploads: Array<{
        def: (typeof uploadDefs)[number];
        file: File;
        mime: string;
      }> = [];

      for (const def of uploadDefs) {
        const file = form.get(def.field);
        if (file instanceof File && file.size > 0) {
          const mime = validateUpload(file, def.kind);
          pendingUploads.push({ def, file, mime });
        }
      }

      // If no separate preview MP3 was picked and the original file is an MP3,
      // optionally reuse that same MP3 in track-previews so the admin only picks one file.
      const hasExplicitPreview = pendingUploads.some((u) => u.def.field === "preview");
      const originalUpload = pendingUploads.find((u) => u.def.field === "original");
      const originalIsMp3 = originalUpload?.mime === "audio/mpeg";
      if (reuseOriginalAsPreview && !hasExplicitPreview && originalUpload && originalIsMp3) {
        const previewDef = uploadDefs[1]!;
        pendingUploads.push({
          def: previewDef,
          file: originalUpload.file,
          mime: originalUpload.mime,
        });
      }

      // Validate publish prerequisites BEFORE uploading large audio files!
      if (targetStatus === "published") {
        const willHaveOriginal = Boolean(
          nextPaths.original_audio_path || pendingUploads.some((u) => u.def.field === "original")
        );
        if (!rightsConfirmed) {
          throw new Error(
            "Please check the rights confirmation box before publishing this track."
          );
        }
        if (!licenseName.trim() || !licenseSummary.trim()) {
          throw new Error(
            "Please enter both a license name and license description before publishing."
          );
        }
        if (!willHaveOriginal) {
          throw new Error(
            "Please attach an original audio file (MP3 or WAV) before publishing."
          );
        }
        if (durationSeconds <= 0) {
          throw new Error("Please set a track duration greater than 0 seconds before publishing.");
        }
      }

      const text = (key: string) => String(form.get(key) ?? "");

      // Upload files sequentially with live per-file and overall progress.
      if (pendingUploads.length > 0) {
        const totalBytes = pendingUploads.reduce((sum, item) => sum + item.file.size, 0);
        let uploadedBytes = 0;
        setOverallProgress(0);

        for (const item of pendingUploads) {
          setUploadStatus(`Uploading ${item.def.label}…`);
          const storagePath = createUniqueStoragePath(id, item.mime);

          await uploadTrackFileWithProgress({
            bucket: item.def.bucket,
            path: storagePath,
            file: item.file,
            contentType: item.mime,
            label: item.def.label,
            onProgress: (percent) => {
              setFileProgress((prev) => ({ ...prev, [item.def.field]: percent }));
              const fileCompletedBytes = (percent / 100) * item.file.size;
              const totalPct = Math.min(
                99,
                Math.round(((uploadedBytes + fileCompletedBytes) / totalBytes) * 100)
              );
              setOverallProgress(totalPct);
            },
          });

          uploadedBytes += item.file.size;
          nextPaths[item.def.key] = storagePath;
          setPaths({ ...nextPaths });
          clearFileSelection(item.def.field);
        }

        setOverallProgress(100);
      }

      setUploadStatus(
        targetStatus === "published"
          ? "Publishing track…"
          : targetStatus === "archived"
            ? "Archiving track…"
            : "Saving draft…"
      );

      const raw = {
        id,
        title,
        slug,
        artist_name: artistName,
        description: text("description"),
        genre,
        mood: text("mood"),
        instruments: splitList(form.get("instruments")),
        tags: splitList(form.get("tags")),
        duration_seconds: Math.max(0, Math.round(Number(durationSeconds) || 0)),
        content_source: source,
        is_ai_generated: isAiGenerated || source === "ai_generated",
        ai_generator: isAiGenerated || source === "ai_generated" ? aiGenerator : "",
        status: targetStatus,
        featured,
        rights_confirmed: rightsConfirmed,
        license_name: licenseName,
        license_summary: licenseSummary,
        commercial_use_allowed: commercialAllowed,
        attribution_required: attributionRequired,
        ...nextPaths,
      };

      const parsed = trackSaveInput.safeParse(raw);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Please review the track details.");
      }

      return save({ data: parsed.data });
    },
    onSuccess: async (result, vars) => {
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      await queryClient.invalidateQueries({ queryKey: ["catalogue"] });
      await router.invalidate();
      const savedTag =
        vars.targetStatus === "published"
          ? "published"
          : vars.targetStatus === "archived"
            ? "archived"
            : "draft";
      await navigate({
        to: "/admin/tracks/$id/edit",
        params: { id: result.id },
        search: {
          saved: savedTag,
          ...(result.warning ? { warning: result.warning } : {}),
        },
      });
    },
    onSettled: () => {
      submittingRef.current = false;
      setActiveAction(null);
      setUploadStatus("");
      setOverallProgress(null);
      setFileProgress({});
    },
  });

  const deleteMutation = useMutation({
    mutationFn: remove,
    onSuccess: async () => {
      setDeleteOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      await queryClient.invalidateQueries({ queryKey: ["catalogue"] });
      await router.invalidate();
      await navigate({ to: "/admin/tracks", search: {} });
    },
  });

  function triggerSave(targetStatus: TargetStatus) {
    if (submittingRef.current || saveMutation.isPending || deleteMutation.isPending) return;
    const formEl = formRef.current;
    if (!formEl) return;

    // Trigger native browser constraint validation cleanly before uploading.
    if (!formEl.reportValidity()) return;

    submittingRef.current = true;
    setActiveAction(targetStatus);
    saveMutation.reset();
    saveMutation.mutate({ form: new FormData(formEl), targetStatus });
  }

  const hasCover = Boolean(paths.cover_image_path || selectedFiles.cover);
  const originalSelectedIsMp3 = Boolean(
    originalFileObj &&
      (originalFileObj.type.toLowerCase().includes("mpeg") ||
        originalFileObj.type.toLowerCase().includes("mp3") ||
        originalFileObj.name.toLowerCase().endsWith(".mp3"))
  );
  const willReuseMp3 =
    reuseOriginalAsPreview && !selectedFiles.preview && originalSelectedIsMp3;
  const hasPreview = Boolean(
    paths.preview_audio_path || selectedFiles.preview || willReuseMp3
  );
  const hasOriginal = Boolean(paths.original_audio_path || selectedFiles.original);
  const hasLicense = Boolean(licenseName.trim() && licenseSummary.trim());
  const hasDuration = durationSeconds > 0;
  const readyToPublish = rightsConfirmed && hasLicense && hasOriginal && hasDuration;

  const isBusy = saveMutation.isPending || deleteMutation.isPending;
  const effectivePreviewAudioUrl = localPreviewAudioUrl ?? track?.previewUrl ?? null;

  const savedBannerText = warning
    ? warning
    : saved === "published"
      ? "Track published! It is now visible and downloadable on WaveLibrary."
      : saved === "archived"
        ? "Track moved to archive and hidden from the public library."
        : saved === "draft"
          ? "Draft saved privately. Visitors cannot see this track until you publish it."
          : "Track saved successfully.";

  return (
    <>
      <AdminHeading
        eyebrow={track ? "Edit Track" : "Upload Music"}
        title={track ? `Edit “${track.title}”` : "Upload new music"}
        intro="Add your track details, cover image, audio files, and license terms. Save privately as a draft or publish when ready."
      >
        <div className="flex flex-wrap items-center gap-2">
          {track && track.status === "published" && (
            <Link
              to="/music/$slug"
              params={{ slug: track.slug }}
              className={adminOutline}
            >
              <ExternalLink className="size-4" aria-hidden="true" />
              View live
            </Link>
          )}
          <Link to="/admin/tracks" search={{}} className={adminOutline}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            All music
          </Link>
        </div>
      </AdminHeading>

      {saved && (
        <AlertBanner tone={warning ? "warning" : "success"} className="mb-6">
          {savedBannerText}
        </AlertBanner>
      )}

      <form
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          triggerSave(track?.status ?? "draft");
        }}
        className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_330px]"
      >
        <fieldset disabled={isBusy} className="min-w-0 space-y-6">
          {/* 1. Basic track information */}
          <div className={adminCard}>
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-foreground">
                  1. Track information
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Help creators discover your music through search and genres.
                </p>
              </div>
              {track && <StatusBadge status={track.status} />}
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Track title" name="title" required>
                <input
                  id="title"
                  name="title"
                  required
                  maxLength={200}
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="e.g. Midnight Horizons"
                  className={adminInput}
                />
              </Field>

              <Field label="Artist name" name="artist_name" required>
                <input
                  id="artist_name"
                  name="artist_name"
                  required
                  maxLength={200}
                  value={artistName}
                  onChange={(e) => setArtistName(e.target.value)}
                  placeholder="e.g. Elena Vance"
                  className={adminInput}
                />
              </Field>

              <Field
                label="Web link name (URL slug)"
                name="slug"
                required
                hint="Auto-filled from the title. Lowercase letters, numbers, and hyphens only."
              >
                <input
                  id="slug"
                  name="slug"
                  required
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value);
                  }}
                  placeholder="e.g. midnight-horizons"
                  className={adminInput}
                />
              </Field>

              <Field label="Genre" name="genre" required>
                <input
                  id="genre"
                  name="genre"
                  required
                  maxLength={100}
                  list="wavelibrary-genres"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  placeholder="Choose or type a genre"
                  className={adminInput}
                />
                <datalist id="wavelibrary-genres">
                  {BASE_GENRES.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              </Field>

              <Field label="Mood" name="mood" hint="Optional. Helps creators match the vibe.">
                <input
                  id="mood"
                  name="mood"
                  maxLength={100}
                  list="wavelibrary-moods"
                  defaultValue={track?.mood ?? ""}
                  placeholder="e.g. Inspiring, Calm"
                  className={adminInput}
                />
                <datalist id="wavelibrary-moods">
                  {BASE_MOODS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </Field>

              <Field
                label="Duration (seconds)"
                name="duration_seconds"
                hint="Detected automatically when you choose an audio file."
              >
                <input
                  id="duration_seconds"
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
                name="description"
                hint="Optional. Leave blank if you prefer—you can always add it later."
              >
                <textarea
                  id="description"
                  name="description"
                  rows={4}
                  maxLength={10000}
                  defaultValue={track?.description ?? ""}
                  placeholder="Describe the atmosphere, instrumentation, and ideal projects (YouTube, films, podcasts, games)…"
                  className={`${adminInput} h-auto py-3`}
                />
              </Field>
            </div>

            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <Field
                label="Instruments"
                name="instruments"
                hint="Separate multiple instruments with commas."
              >
                <input
                  id="instruments"
                  name="instruments"
                  defaultValue={track?.instruments.join(", ") ?? ""}
                  placeholder="Piano, Strings, Soft Synth"
                  className={adminInput}
                />
              </Field>

              <Field
                label="Tags"
                name="tags"
                hint="Separate search keywords with commas."
              >
                <input
                  id="tags"
                  name="tags"
                  defaultValue={track?.tags.join(", ") ?? ""}
                  placeholder="documentary, cinematic, uplifting"
                  className={adminInput}
                />
              </Field>
            </div>
          </div>

          {/* 2. Cover image & audio files */}
          <div className={adminCard}>
            <div className="mb-5">
              <h2 className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
                <UploadCloud className="size-5 text-primary" aria-hidden="true" />
                2. Cover image & audio files
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Every file gets a unique private filename in Supabase storage. Draft and archived
                files stay hidden from public visitors.
              </p>
            </div>

            <div className="space-y-4">
              {/* Cover image */}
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
                      label="Music cover image"
                      hint="JPG, PNG, or WebP · Max 5 MB · Stored in track-covers"
                    >
                      <input
                        id="cover"
                        name="cover"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleFileChange("cover", e)}
                        className="block w-full text-xs text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-xs file:font-medium file:text-foreground hover:file:bg-secondary/80"
                      />
                    </Field>
                    {fileErrors.cover && (
                      <p role="alert" className="mt-2 text-xs text-destructive">
                        {fileErrors.cover}
                      </p>
                    )}
                    {selectedFiles.cover ? (
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 text-primary">
                          <ImageIcon className="size-3.5" aria-hidden="true" />
                          Ready: {selectedFiles.cover.name} ({formatFileSize(selectedFiles.cover.size)})
                        </span>
                        <button
                          type="button"
                          onClick={() => clearFileSelection("cover")}
                          className="text-muted-foreground underline hover:text-foreground"
                        >
                          Remove selection
                        </button>
                      </div>
                    ) : paths.cover_image_path ? (
                      <p className="mt-2 break-all text-[11px] text-emerald-300">
                        Stored cover: {paths.cover_image_path.split("/").at(-1)} · choose a new
                        image to replace it
                      </p>
                    ) : null}
                    {typeof fileProgress.cover === "number" && (
                      <div className="mt-3">
                        <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
                          <span>Uploading cover…</span>
                          <span className="tabular-nums">{fileProgress.cover}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full rounded-full bg-brand transition-all"
                            style={{ width: `${fileProgress.cover}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Preview audio */}
              <div className="rounded-xl border border-dashed border-border bg-background/50 p-4">
                <Field
                  name="preview"
                  label="Preview audio file (MP3, optional)"
                  hint="Optional. MP3 only · Max 50 MB · Stored in track-previews for streaming. Leave blank if reusing your Original MP3 below."
                >
                  <input
                    id="preview"
                    name="preview"
                    type="file"
                    accept="audio/mpeg,.mp3"
                    onChange={(e) => handleFileChange("preview", e)}
                    className="block w-full text-xs text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-xs file:font-medium file:text-foreground hover:file:bg-secondary/80"
                  />
                </Field>
                {fileErrors.preview && (
                  <p role="alert" className="mt-2 text-xs text-destructive">
                    {fileErrors.preview}
                  </p>
                )}
                {selectedFiles.preview ? (
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-primary">
                      <FileAudio className="size-3.5" aria-hidden="true" />
                      Ready: {selectedFiles.preview.name} ({formatFileSize(selectedFiles.preview.size)})
                    </span>
                    <button
                      type="button"
                      onClick={() => clearFileSelection("preview")}
                      className="text-muted-foreground underline hover:text-foreground"
                    >
                      Remove selection
                    </button>
                  </div>
                ) : paths.preview_audio_path ? (
                  <p className="mt-2 break-all text-[11px] text-emerald-300">
                    Stored preview: {paths.preview_audio_path.split("/").at(-1)} · choose a new
                    MP3 to replace it
                  </p>
                ) : null}
                {effectivePreviewAudioUrl && (
                  <div className="mt-3">
                    <p className="mb-1.5 text-[11px] text-muted-foreground">
                      {localPreviewAudioUrl ? "Selected preview playback:" : "Admin preview playback (private link):"}
                    </p>
                    <audio controls preload="metadata" src={effectivePreviewAudioUrl} className="h-9 w-full" />
                  </div>
                )}
                {typeof fileProgress.preview === "number" && (
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
                      <span>Uploading preview audio…</span>
                      <span className="tabular-nums">{fileProgress.preview}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-brand transition-all"
                        style={{ width: `${fileProgress.preview}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Original audio */}
              <div className="rounded-xl border border-dashed border-border bg-background/50 p-4">
                <Field
                  name="original"
                  label="Original audio file (MP3 or WAV)"
                  hint="MP3 or WAV · Max 50 MB (subject to storage limits) · Stored in track-downloads"
                >
                  <input
                    id="original"
                    name="original"
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/x-wav,.mp3,.wav"
                    onChange={(e) => handleFileChange("original", e)}
                    className="block w-full text-xs text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-xs file:font-medium file:text-foreground hover:file:bg-secondary/80"
                  />
                </Field>
                {fileErrors.original && (
                  <p role="alert" className="mt-2 text-xs text-destructive">
                    {fileErrors.original}
                  </p>
                )}
                {selectedFiles.original ? (
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-primary">
                      <FileAudio className="size-3.5" aria-hidden="true" />
                      Ready: {selectedFiles.original.name} ({formatFileSize(selectedFiles.original.size)})
                    </span>
                    <button
                      type="button"
                      onClick={() => clearFileSelection("original")}
                      className="text-muted-foreground underline hover:text-foreground"
                    >
                      Remove selection
                    </button>
                  </div>
                ) : paths.original_audio_path ? (
                  <p className="mt-2 break-all text-[11px] text-emerald-300">
                    Stored original: {paths.original_audio_path.split("/").at(-1)} · choose a new
                    MP3 or WAV to replace it
                  </p>
                ) : null}
                {localOriginalAudioUrl && (
                  <div className="mt-3">
                    <p className="mb-1.5 text-[11px] text-muted-foreground">
                      Selected original file check:
                    </p>
                    <audio controls preload="metadata" src={localOriginalAudioUrl} className="h-9 w-full" />
                  </div>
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
                        Uploads the same MP3 to both private buckets (track-downloads and
                        track-previews) so visitors can play, save offline, and download.
                      </span>
                    </span>
                  </label>
                )}
                {originalFileObj && (
                  <PreviewClipTool sourceFile={originalFileObj} title={title} />
                )}
                {typeof fileProgress.original === "number" && (
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] text-muted-foreground">
                      <span>Uploading original audio…</span>
                      <span className="tabular-nums">{fileProgress.original}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-brand transition-all"
                        style={{ width: `${fileProgress.original}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 3. Music source & AI disclosure */}
          <div className={adminCard}>
            <div className="mb-5">
              <h2 className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
                <Sparkles className="size-5 text-primary" aria-hidden="true" />
                3. Source & AI transparency
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Tell creators clearly whether this track was composed by a human, licensed, or
                generated with AI.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs font-medium text-foreground">
                  Music source type
                </label>
                <Select
                  value={source}
                  onValueChange={(v) =>
                    handleSourceChange(v as "original" | "ai_generated" | "licensed")
                  }
                  disabled={isBusy}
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
                <label className="flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl border border-input bg-background px-3.5 text-sm text-foreground">
                  <input
                    id="is_ai_generated"
                    name="is_ai_generated"
                    type="checkbox"
                    checked={isAiGenerated}
                    onChange={(e) => handleAiCheckbox(e.target.checked)}
                    className="size-4 rounded accent-primary"
                  />
                  <span>AI-generated track</span>
                </label>
              </div>
            </div>

            {(isAiGenerated || source === "ai_generated") && (
              <div className="mt-5">
                <Field
                  name="ai_generator"
                  label="AI generator name"
                  hint="Example: Suno, Udio, AIVA, or custom model."
                >
                  <input
                    id="ai_generator"
                    name="ai_generator"
                    maxLength={200}
                    value={aiGenerator}
                    onChange={(e) => setAiGenerator(e.target.value)}
                    placeholder="e.g. Suno v4"
                    className={adminInput}
                  />
                </Field>
              </div>
            )}
          </div>

          {/* 4. Licensing & distribution rights */}
          <div className={adminCard}>
            <div className="mb-5">
              <h2 className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
                <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
                4. License & rights confirmation
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Both a license name, license description, and rights confirmation are required
                before a track can be published.
              </p>
            </div>

            <Field label="License name" name="license_name" required>
              <input
                id="license_name"
                name="license_name"
                required
                maxLength={200}
                value={licenseName}
                onChange={(e) => setLicenseName(e.target.value)}
                placeholder="WaveLibrary Free License"
                className={adminInput}
              />
            </Field>

            <div className="mt-5">
              <Field
                label="License description"
                name="license_summary"
                hint="Required to publish. Briefly explain how creators may use this track."
              >
                <textarea
                  id="license_summary"
                  name="license_summary"
                  rows={3}
                  maxLength={5000}
                  value={licenseSummary}
                  onChange={(e) => setLicenseSummary(e.target.value)}
                  placeholder="Free for personal and commercial videos, podcasts, and games. Do not resell the raw audio file."
                  className={`${adminInput} h-auto py-3`}
                />
              </Field>
            </div>

            <div className="mt-5 space-y-3 rounded-xl border border-border bg-background/50 p-4 text-xs text-foreground/90">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  id="commercial_use_allowed"
                  name="commercial_use_allowed"
                  type="checkbox"
                  checked={commercialAllowed}
                  onChange={(e) => setCommercialAllowed(e.target.checked)}
                  className="mt-0.5 size-4 rounded accent-primary"
                />
                <span>
                  <strong className="font-medium text-foreground">Commercial use allowed</strong>
                  <span className="mt-0.5 block text-muted-foreground">
                    Creators can use this track in monetized videos, ads, and client work.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  id="attribution_required"
                  name="attribution_required"
                  type="checkbox"
                  checked={attributionRequired}
                  onChange={(e) => setAttributionRequired(e.target.checked)}
                  className="mt-0.5 size-4 rounded accent-primary"
                />
                <span>
                  <strong className="font-medium text-foreground">Attribution required</strong>
                  <span className="mt-0.5 block text-muted-foreground">
                    Creators must credit the artist and WaveLibrary when using this track.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 border-t border-border pt-3">
                <input
                  id="rights_confirmed"
                  name="rights_confirmed"
                  type="checkbox"
                  checked={rightsConfirmed}
                  onChange={(e) => setRightsConfirmed(e.target.checked)}
                  className="mt-0.5 size-4 rounded accent-primary"
                />
                <span>
                  <strong className="font-medium text-foreground">
                    Rights confirmation <span className="text-primary">*</span>
                  </strong>
                  <span className="mt-0.5 block text-muted-foreground">
                    I confirm I own or hold full permission to publish and distribute this music on
                    WaveLibrary.
                  </span>
                </span>
              </label>
            </div>
          </div>
        </fieldset>

        {/* Right sticky action panel */}
        <aside className="space-y-5 xl:sticky xl:top-20 xl:self-start">
          <div className={adminCard}>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-foreground">Publishing</h2>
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
                  {artistName || "No artist yet"}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-background/50 p-3.5">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Ready to publish?
              </p>
              <ul className="space-y-2">
                <ChecklistItem ok={hasCover} label="Cover image (recommended)" />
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

            <label className="mt-5 flex cursor-pointer items-center gap-2.5 text-xs text-foreground/90">
              <input
                type="checkbox"
                name="featured"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                disabled={isBusy}
                className="size-4 rounded accent-primary"
              />
              Feature this track on the homepage
            </label>

            {uploadStatus && (
              <div role="status" className="mt-5 rounded-xl border border-primary/25 bg-primary/10 p-3">
                <div className="flex items-center justify-between text-xs font-medium text-primary">
                  <span>{uploadStatus}</span>
                  {overallProgress !== null && (
                    <span className="tabular-nums">{overallProgress}%</span>
                  )}
                </div>
                {overallProgress !== null && (
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-brand transition-all"
                      style={{ width: `${overallProgress}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            {saveMutation.error && (
              <AlertBanner tone="error" className="mt-4">
                {errorText(saveMutation.error)}
              </AlertBanner>
            )}

            <div className="mt-6 grid gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => triggerSave("published")}
                className={`${adminButton} w-full`}
              >
                <Radio className="size-4" aria-hidden="true" />
                {activeAction === "published"
                  ? "Publishing…"
                  : track?.status === "published"
                    ? "Update published track"
                    : "Publish Track"}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => triggerSave("draft")}
                className={`${adminOutline} w-full`}
              >
                <Save className="size-4" aria-hidden="true" />
                {activeAction === "draft"
                  ? "Saving draft…"
                  : track?.status === "published"
                    ? "Unpublish (Save as Draft)"
                    : "Save as Draft"}
              </button>

              {track && track.status !== "archived" && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => triggerSave("archived")}
                  className={`${adminOutline} w-full text-muted-foreground hover:text-foreground`}
                >
                  <Archive className="size-4" aria-hidden="true" />
                  {activeAction === "archived" ? "Archiving…" : "Archive track"}
                </button>
              )}
            </div>

            {!readyToPublish && (
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                You can save as a private draft anytime. Complete the required checklist items
                before publishing publicly.
              </p>
            )}
          </div>

          {track && (
            <div className="rounded-2xl border border-destructive/25 bg-destructive/5 p-5">
              <p className="font-display text-sm font-semibold text-foreground">Delete track</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Permanently remove this track and its stored cover, preview, and download files.
              </p>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  deleteMutation.reset();
                  setDeleteOpen(true);
                }}
                className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-full border border-destructive/40 px-4 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Delete track
              </button>
            </div>
          )}
        </aside>
      </form>

      {track && (
        <AlertDialog
          open={deleteOpen}
          onOpenChange={(open) => {
            if (!open && !deleteMutation.isPending) setDeleteOpen(false);
          }}
        >
          <AlertDialogContent className="rounded-2xl border-border bg-card">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete “{track.title}”?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently removes the track record and deletes its associated cover image,
                preview audio, and original download file from Supabase storage. This cannot be
                undone.
              </AlertDialogDescription>
            </AlertDialogHeader>

            {deleteMutation.error && (
              <AlertBanner tone="error">{errorText(deleteMutation.error)}</AlertBanner>
            )}

            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleteMutation.isPending} className="rounded-full">
                Cancel
              </AlertDialogCancel>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate({ data: { id: track.id } })}
                className={adminDanger}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                {deleteMutation.isPending ? "Deleting…" : "Delete permanently"}
              </button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
