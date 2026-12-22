import type { Database } from "@/integrations/supabase/types";
import { categories as baseCategories } from "./sample-data";
import type { Category, Track } from "./types";

/** The only track columns the public site reads. */
export const PUBLIC_TRACK_COLUMNS =
  "id,slug,title,artist_name,description,genre,mood,instruments,tags,cover_image_path,preview_audio_path,original_audio_path,duration_seconds,content_source,is_ai_generated,ai_generator,license_name,license_summary,commercial_use_allowed,attribution_required,featured,play_count,download_count,created_at,published_at" as const;

type Row = Database["public"]["Tables"]["tracks"]["Row"];
export type PublicTrackRow = Pick<
  Row,
  | "id"
  | "slug"
  | "title"
  | "artist_name"
  | "description"
  | "genre"
  | "mood"
  | "instruments"
  | "tags"
  | "cover_image_path"
  | "preview_audio_path"
  | "original_audio_path"
  | "duration_seconds"
  | "content_source"
  | "is_ai_generated"
  | "license_name"
  | "license_summary"
  | "featured"
  | "play_count"
  | "download_count"
  | "created_at"
  | "published_at"
> &
  Partial<
    Pick<Row, "ai_generator" | "commercial_use_allowed" | "attribution_required">
  >;

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const fallbackCover = (categorySlug: string) =>
  baseCategories.find((c) => c.slug === categorySlug)?.coverUrl ??
  baseCategories[0]?.coverUrl ??
  "";

/** Database row -> the Track shape every page and the player use. Audio is flagged, never linked: links are issued per play/download. */
export function rowToTrack(row: PublicTrackRow, coverUrl?: string): Track {
  const categorySlug = slugify(row.genre);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    artist: row.artist_name,
    genre: row.genre,
    categorySlug,
    description: row.description,
    tags: row.tags,
    mood: row.mood ?? "",
    instruments: row.instruments,
    durationSec: row.duration_seconds,
    downloads: Number(row.download_count),
    plays: Number(row.play_count),
    source:
      row.is_ai_generated || row.content_source === "ai_generated"
        ? "ai"
        : row.content_source === "licensed"
          ? "licensed"
          : "original",
    ...(row.ai_generator ? { aiGenerator: row.ai_generator } : {}),
    coverUrl: coverUrl ?? fallbackCover(categorySlug),
    hasPreview: Boolean(row.preview_audio_path || row.original_audio_path),
    hasDownload: Boolean(row.original_audio_path),
    featured: row.featured,
    license: row.license_name,
    ...(row.license_summary ? { licenseSummary: row.license_summary } : {}),
    ...(typeof row.commercial_use_allowed === "boolean"
      ? { commercialUseAllowed: row.commercial_use_allowed }
      : {}),
    ...(typeof row.attribution_required === "boolean"
      ? { attributionRequired: row.attribution_required }
      : {}),
    addedAt: (row.published_at ?? row.created_at).slice(0, 10),
  };
}

/** Live Supabase tracks only — mock sample tracks are never shown in production. */
export function resolveTracks(live: Track[]): Track[] {
  return live;
}

/** The category directory with live counts from Supabase, plus any new genre in the library. */
export function buildCategories(tracks: Track[]): Category[] {
  const count = (slug: string) => tracks.filter((t) => t.categorySlug === slug).length;
  const known = baseCategories.map((c) => ({ ...c, trackCount: count(c.slug) }));
  const extra: Category[] = [];
  for (const t of tracks) {
    if (
      known.some((c) => c.slug === t.categorySlug) ||
      extra.some((c) => c.slug === t.categorySlug)
    ) {
      continue;
    }
    extra.push({
      slug: t.categorySlug,
      name: t.genre,
      description: `Free ${t.genre.toLowerCase()} music`,
      trackCount: count(t.categorySlug),
      coverUrl: t.coverUrl,
    });
  }
  return [...known, ...extra];
}

export const canPlay = (t: Track) => Boolean(t.audioUrl || t.hasPreview);
