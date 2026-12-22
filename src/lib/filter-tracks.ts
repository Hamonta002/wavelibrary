import type { Track } from "./types";

export interface TrackFilters {
  q?: string | undefined;
  category?: string | undefined;
  mood?: string | undefined;
  source?: string | undefined;
  duration?: string | undefined;
  show?: string | undefined;
  sort?: string | undefined;
}

export const SOURCE_OPTIONS = [
  { value: "ai", label: "AI-generated" },
  { value: "original", label: "Original music" },
  { value: "licensed", label: "Licensed music" },
] as const;

export const DURATION_OPTIONS = [
  { value: "short", label: "Under 3 min" },
  { value: "medium", label: "3–4 min" },
  { value: "long", label: "Over 4 min" },
] as const;

export const SHOW_OPTIONS = [
  { value: "recent", label: "Recently added" },
  { value: "popular", label: "Most popular" },
  { value: "downloaded", label: "Most downloaded" },
] as const;

export const SORT_OPTIONS = [
  { value: "relevance", label: "Relevance" },
  { value: "latest", label: "Latest" },
  { value: "popular", label: "Most popular" },
  { value: "downloaded", label: "Most downloaded" },
  { value: "az", label: "Alphabetical" },
] as const;

/** How many tracks the "Recently added / Most popular / Most downloaded" quick filters keep. */
export const SHOW_LIMIT = 10;

const byLatest = (a: Track, b: Track) => b.addedAt.localeCompare(a.addedAt);
const byPlays = (a: Track, b: Track) => b.plays - a.plays;
const byDownloads = (a: Track, b: Track) => b.downloads - a.downloads;
const byTitle = (a: Track, b: Track) => a.title.localeCompare(b.title);

function matchesDuration(sec: number, bucket: string): boolean {
  if (bucket === "short") return sec < 180;
  if (bucket === "medium") return sec >= 180 && sec <= 240;
  if (bucket === "long") return sec > 240;
  return true;
}

/** 0 when any search word is missing; higher when words hit more important fields. */
export function searchScore(t: Track, query: string): number {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const fields: [number, string[]][] = [
    [6, [t.title]],
    [5, [t.artist]],
    [4, [t.genre, t.mood]],
    [3, t.instruments],
    [2, t.tags],
    [1, [t.description]],
  ];
  let total = 0;
  for (const w of words) {
    const hit = fields.find(([, values]) => values.some((v) => v.toLowerCase().includes(w)));
    if (!hit) return 0;
    total += hit[0];
  }
  return total;
}

export function filterTracks(list: Track[], f: TrackFilters): Track[] {
  const term = f.q?.trim() ?? "";
  let pool = list;
  if (f.show === "recent") pool = [...list].sort(byLatest).slice(0, SHOW_LIMIT);
  else if (f.show === "popular") pool = [...list].sort(byPlays).slice(0, SHOW_LIMIT);
  else if (f.show === "downloaded") pool = [...list].sort(byDownloads).slice(0, SHOW_LIMIT);

  const scores = new Map<string, number>();
  const out = pool.filter((t) => {
    if (f.category && t.categorySlug !== f.category) return false;
    if (f.mood && t.mood.toLowerCase() !== f.mood.toLowerCase()) return false;
    if (SOURCE_OPTIONS.some((o) => o.value === f.source) && t.source !== f.source) return false;
    if (f.duration && !matchesDuration(t.durationSec, f.duration)) return false;
    if (!term) return true;
    const score = searchScore(t, term);
    scores.set(t.id, score);
    return score > 0;
  });

  if (f.sort === "latest") return [...out].sort(byLatest);
  if (f.sort === "popular") return [...out].sort(byPlays);
  if (f.sort === "downloaded") return [...out].sort(byDownloads);
  if (f.sort === "az") return [...out].sort(byTitle);
  if (term) return [...out].sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0));
  return out;
}
