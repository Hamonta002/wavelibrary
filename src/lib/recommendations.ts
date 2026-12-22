import type { Track } from "./types";

export interface UserTasteSignals {
  favoriteIds: ReadonlySet<string> | readonly string[];
  recentTrackIds: readonly string[];
  playlistTrackIds?: ReadonlySet<string> | readonly string[];
}

function toIdSet(input?: ReadonlySet<string> | readonly string[]): Set<string> {
  if (!input) return new Set();
  return input instanceof Set ? new Set(input) : new Set(input);
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase();
}

function popularityBoost(track: Track): number {
  return Math.log1p(Math.max(0, track.plays) + Math.max(0, track.downloads) * 2) * 0.35;
}

/**
 * Ranks related tracks for a given track based on genre, mood, shared instruments,
 * shared tags, artist affinity, source type, and a small popularity tie-breaker.
 */
export function recommendForTrack(
  target: Track,
  pool: readonly Track[],
  limit = 4
): Track[] {
  const targetMood = normalizeToken(target.mood);
  const targetArtist = normalizeToken(target.artist);
  const targetInstruments = new Set(target.instruments.map(normalizeToken).filter(Boolean));
  const targetTags = new Set(target.tags.map(normalizeToken).filter(Boolean));

  const scored = pool
    .filter((candidate) => candidate.id !== target.id)
    .map((candidate) => {
      let score = 0;

      if (candidate.categorySlug === target.categorySlug) score += 5;
      if (targetMood && normalizeToken(candidate.mood) === targetMood) score += 4;

      for (const inst of candidate.instruments) {
        if (targetInstruments.has(normalizeToken(inst))) score += 2.5;
      }
      for (const tag of candidate.tags) {
        if (targetTags.has(normalizeToken(tag))) score += 2;
      }

      if (targetArtist && normalizeToken(candidate.artist) === targetArtist) score += 1.5;
      if (candidate.source === target.source) score += 1;

      score += popularityBoost(candidate);
      return { track: candidate, score };
    })
    .sort((a, b) => b.score - a.score || b.track.downloads - a.track.downloads);

  return scored.slice(0, Math.max(0, limit)).map((entry) => entry.track);
}

/**
 * Builds a weighted taste profile from the visitor's favorites, playlists, and
 * recent listens, recommending fresh tracks that best match their preferences.
 */
export function recommendForUser(
  pool: readonly Track[],
  signals: UserTasteSignals,
  limit = 4
): Track[] {
  const favSet = toIdSet(signals.favoriteIds);
  const playlistSet = toIdSet(signals.playlistTrackIds);
  const recentSet = new Set(signals.recentTrackIds);

  const seedWeights = new Map<string, number>();
  for (const id of favSet) seedWeights.set(id, (seedWeights.get(id) ?? 0) + 3);
  for (const id of playlistSet) seedWeights.set(id, (seedWeights.get(id) ?? 0) + 2);
  signals.recentTrackIds.forEach((id, idx) => {
    const recencyWeight = Math.max(0.5, 2 - idx * 0.25);
    seedWeights.set(id, (seedWeights.get(id) ?? 0) + recencyWeight);
  });

  const seeds = pool.filter((t) => seedWeights.has(t.id));
  if (seeds.length === 0) {
    return [...pool]
      .sort((a, b) => popularityBoost(b) - popularityBoost(a))
      .slice(0, Math.max(0, limit));
  }

  const genreWeights = new Map<string, number>();
  const moodWeights = new Map<string, number>();
  const instrumentWeights = new Map<string, number>();
  const tagWeights = new Map<string, number>();
  const artistWeights = new Map<string, number>();

  const bump = (map: Map<string, number>, key: string, amount: number) => {
    const k = normalizeToken(key);
    if (!k) return;
    map.set(k, (map.get(k) ?? 0) + amount);
  };

  for (const seed of seeds) {
    const w = seedWeights.get(seed.id) ?? 1;
    bump(genreWeights, seed.categorySlug, w * 2.5);
    bump(moodWeights, seed.mood, w * 2);
    bump(artistWeights, seed.artist, w * 1.2);
    for (const inst of seed.instruments) bump(instrumentWeights, inst, w * 1.1);
    for (const tag of seed.tags) bump(tagWeights, tag, w * 0.9);
  }

  const excluded = new Set([...favSet, ...playlistSet]);
  const freshPool = pool.filter((t) => !excluded.has(t.id));
  const candidates = freshPool.length > 0 ? freshPool : pool;

  const scored = candidates
    .map((candidate) => {
      let score = 0;
      score += genreWeights.get(normalizeToken(candidate.categorySlug)) ?? 0;
      score += moodWeights.get(normalizeToken(candidate.mood)) ?? 0;
      score += artistWeights.get(normalizeToken(candidate.artist)) ?? 0;
      for (const inst of candidate.instruments) {
        score += instrumentWeights.get(normalizeToken(inst)) ?? 0;
      }
      for (const tag of candidate.tags) {
        score += tagWeights.get(normalizeToken(tag)) ?? 0;
      }
      // Slightly prefer tracks the visitor hasn't just played.
      if (!recentSet.has(candidate.id)) score += 1.25;
      score += popularityBoost(candidate);
      return { track: candidate, score };
    })
    .sort((a, b) => b.score - a.score || b.track.downloads - a.track.downloads);

  return scored.slice(0, Math.max(0, limit)).map((entry) => entry.track);
}
