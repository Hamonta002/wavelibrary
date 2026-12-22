import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

export type AdminTrack = Database["public"]["Tables"]["tracks"]["Row"] & {
  coverUrl: string | null;
  previewUrl?: string | null;
};

export const BASE_GENRES = [
  "Cinematic",
  "Ambient",
  "Lo-fi",
  "Electronic",
  "Piano",
  "Classical",
  "Orchestral",
  "Hip-hop",
  "Acoustic",
  "Corporate",
  "Rock",
  "Horror",
  "Nature Sounds",
  "Meditation",
] as const;

export const BASE_MOODS = [
  "Uplifting",
  "Inspiring",
  "Calm",
  "Relaxing",
  "Emotional",
  "Epic",
  "Happy",
  "Dark",
  "Mysterious",
  "Energetic",
  "Melancholic",
  "Dreamy",
  "Peaceful",
  "Suspenseful",
] as const;

export function isOwnedTrackStoragePath(trackId: string, path: string): boolean {
  const normalized = path.startsWith("r2:") ? path.slice(3) : path;
  if (!normalized || normalized.includes("..")) return false;
  const parts = normalized.split("/");
  if (parts.length === 2 && parts[0] === trackId) return true;
  if (parts.length === 4 && parts[0] === "submissions" && parts[2] === trackId) return true;
  return false;
}

export const adminFiltersSchema = z.object({
  q: z.string().optional(),
  status: z.string().optional(),
  genre: z.string().optional(),
  source: z.string().optional(),
  page: z.number().optional(),
});

export const adminListInput = z.object({
  q: z.string().trim().max(200).default(""),
  status: z.enum(["all", "draft", "submitted", "rejected", "published", "archived"]).default("all"),
  genre: z.string().max(100).default(""),
  source: z.enum(["all", "original", "ai_generated", "licensed"]).default("all"),
  page: z.number().int().min(1).max(100000).default(1),
});

export const reviewTrackInput = z.object({
  id: z.string().uuid(),
  decision: z.enum(["approve", "reject"]),
  review_notes: z.string().trim().max(2000).default(""),
});

export const approveAllSubmissionsInput = z.object({
  review_notes: z.string().trim().max(2000).default(""),
});

export const trackIdInput = z.object({
  id: z.string().uuid(),
});

function hasAllowedExtension(path: string, allowed: string[]): boolean {
  const dot = path.lastIndexOf(".");
  if (dot < 0) return false;
  return allowed.includes(path.slice(dot + 1).toLowerCase());
}

export const trackSaveInput = z
  .object({
    id: z.string().uuid(),
    title: z.string().trim().min(1, "Enter a track title.").max(200),
    slug: z
      .string()
      .trim()
      .min(1, "Enter a URL name.")
      .max(200)
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Use lowercase letters, numbers and hyphens for the URL name."
      ),
    artist_name: z.string().trim().min(1, "Enter an artist name.").max(200),
    description: z.string().max(10000),
    genre: z.string().trim().min(1, "Enter a genre.").max(100),
    mood: z.string().max(100),
    instruments: z.array(z.string().trim().min(1).max(100)).max(30),
    tags: z.array(z.string().trim().min(1).max(100)).max(50),
    duration_seconds: z.number().int().min(0).max(86400),
    content_source: z.enum(["original", "ai_generated", "licensed"]),
    is_ai_generated: z.boolean().optional(),
    ai_generator: z.string().max(200),
    status: z.enum(["draft", "published", "archived"]),
    featured: z.boolean(),
    rights_confirmed: z.boolean(),
    license_name: z.string().trim().min(1, "Enter a license name.").max(200),
    license_summary: z.string().trim().max(5000),
    commercial_use_allowed: z.boolean(),
    attribution_required: z.boolean(),
    cover_image_path: z.string().max(500).nullable(),
    preview_audio_path: z.string().max(500).nullable(),
    original_audio_path: z.string().max(500).nullable(),
  })
  .superRefine((v, ctx) => {
    for (const key of ["cover_image_path", "preview_audio_path", "original_audio_path"] as const) {
      const path = v[key];
      if (path && !isOwnedTrackStoragePath(v.id, path)) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "Files must belong to this track.",
        });
      }
    }

    if (v.cover_image_path && !hasAllowedExtension(v.cover_image_path, ["jpg", "jpeg", "png", "webp"])) {
      ctx.addIssue({
        code: "custom",
        path: ["cover_image_path"],
        message: "Cover image must be a JPG, PNG, or WebP file.",
      });
    }
    if (v.preview_audio_path && !hasAllowedExtension(v.preview_audio_path, ["mp3"])) {
      ctx.addIssue({
        code: "custom",
        path: ["preview_audio_path"],
        message: "Preview audio must be an MP3 file.",
      });
    }
    if (v.original_audio_path && !hasAllowedExtension(v.original_audio_path, ["mp3", "wav"])) {
      ctx.addIssue({
        code: "custom",
        path: ["original_audio_path"],
        message: "Original audio must be an MP3 or WAV file.",
      });
    }

    if (v.status === "published") {
      if (!v.rights_confirmed) {
        ctx.addIssue({
          code: "custom",
          path: ["rights_confirmed"],
          message: "Please confirm you have the rights to distribute this track before publishing.",
        });
      } else if (!v.license_name.trim() || !v.license_summary.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["license_summary"],
          message: "Add a license name and license description before publishing.",
        });
      } else if (!v.original_audio_path || v.duration_seconds <= 0) {
        ctx.addIssue({
          code: "custom",
          path: ["status"],
          message:
            "To publish, attach original audio (MP3 or WAV) and set a duration. Preview audio (MP3) is optional.",
        });
      }
    }
  });

export type TrackSave = z.infer<typeof trackSaveInput>;

export const profileInput = z.object({
  display_name: z.string().trim().max(100),
  avatar_path: z.string().max(500).nullable(),
});

export function sanitizeSearch(q: string): string {
  return q.replace(/[^\p{L}\p{N}\s'-]/gu, " ").trim().slice(0, 200);
}

export function safeAdminFilters(
  value: z.infer<typeof adminFiltersSchema>
): z.infer<typeof adminListInput> {
  return adminListInput.parse({
    q: value.q ?? "",
    status: ["draft", "submitted", "rejected", "published", "archived"].includes(value.status ?? "")
      ? value.status
      : "all",
    source: ["original", "ai_generated", "licensed"].includes(value.source ?? "") ? value.source : "all",
    genre: (value.genre ?? "").slice(0, 100),
    page: Math.max(1, Math.min(100000, Math.trunc(value.page ?? 1) || 1)),
  });
}

export function mergeGenres(customGenres: string[] = []): string[] {
  const seen = new Map<string, string>();
  for (const genre of [...BASE_GENRES, ...customGenres]) {
    const trimmed = genre.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) seen.set(key, trimmed);
  }
  return Array.from(seen.values());
}
