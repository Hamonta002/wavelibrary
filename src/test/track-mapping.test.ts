import { describe, expect, it } from "vitest";
import {
  buildCategories,
  canPlay,
  resolveTracks,
  rowToTrack,
  type PublicTrackRow,
} from "@/lib/track-mapping";

const row: PublicTrackRow = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "night-drive",
  title: "Night Drive",
  artist_name: "Ana",
  description: "",
  genre: "Synth Pop",
  mood: null,
  instruments: [],
  tags: [],
  cover_image_path: null,
  preview_audio_path: "11111111-1111-4111-8111-111111111111/preview.mp3",
  original_audio_path: null,
  duration_seconds: 120,
  content_source: "ai_generated",
  is_ai_generated: true,
  ai_generator: "Suno",
  license_name: "WaveLibrary Free License",
  license_summary: "Free for personal and commercial use.",
  commercial_use_allowed: true,
  attribution_required: false,
  featured: false,
  play_count: 3,
  download_count: 2,
  created_at: "2026-12-01T10:00:00Z",
  published_at: "2026-12-05T10:00:00Z",
};

describe("library tracks", () => {
  it("never falls back to mock sample tracks when nothing is published", () => {
    expect(resolveTracks([])).toEqual([]);
    const live = [rowToTrack(row)];
    expect(resolveTracks(live)).toBe(live);
  });

  it("maps AI disclosure and license fields and never treats a missing file as playable or downloadable", () => {
    const t = rowToTrack(row);
    expect(t.source).toBe("ai");
    expect(t.aiGenerator).toBe("Suno");
    expect(t.commercialUseAllowed).toBe(true);
    expect(t.attributionRequired).toBe(false);
    expect(t.audioUrl).toBeUndefined();
    expect(canPlay(t)).toBe(true);
    expect(t.hasDownload).toBe(false);
    expect(canPlay(rowToTrack({ ...row, preview_audio_path: null }))).toBe(false);
    expect(
      rowToTrack({ ...row, content_source: "licensed", is_ai_generated: false }).source
    ).toBe("licensed");
  });

  it("adds a category for a genre outside the fixed list", () => {
    const cats = buildCategories([rowToTrack(row)]);
    expect(cats.find((c) => c.slug === "synth-pop")?.trackCount).toBe(1);
    expect(cats.find((c) => c.slug === "piano")?.trackCount).toBe(0);
  });
});
