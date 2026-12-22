import { describe, expect, it } from "vitest";
import { recommendForTrack, recommendForUser } from "@/lib/recommendations";
import { tracks } from "@/lib/sample-data";

describe("music recommendations engine", () => {
  it("excludes the target track and prioritizes matching genre, mood, instruments, and tags", () => {
    const pianoTrack = tracks.find((t) => t.slug === "solo-in-the-hall")!;
    const recs = recommendForTrack(pianoTrack, tracks, 4);

    expect(recs).toHaveLength(4);
    expect(recs.some((t) => t.id === pianoTrack.id)).toBe(false);
    // "Letters Unsent" shares genre (Piano), instrument (Piano), and artist (Mira Sato).
    expect(recs[0]?.slug).toBe("letters-unsent");
  });

  it("personalizes recommendations from favorites and recent listening while skipping already-favorited tracks", () => {
    const loFiTrack = tracks.find((t) => t.slug === "midnight-study-session")!;
    const recs = recommendForUser(
      tracks,
      {
        favoriteIds: new Set([loFiTrack.id]),
        playlistTrackIds: new Set(),
        recentTrackIds: [loFiTrack.id],
      },
      4
    );

    expect(recs).toHaveLength(4);
    expect(recs.some((t) => t.id === loFiTrack.id)).toBe(false);
    // "Rainy Window Tapes" shares Lo-fi genre, artist (Lumen Beats), and Drums instrument.
    expect(recs[0]?.slug).toBe("rainy-window-tapes");
  });

  it("falls back cleanly to top popular live tracks when no user history exists", () => {
    const recs = recommendForUser(
      tracks,
      {
        favoriteIds: new Set(),
        playlistTrackIds: new Set(),
        recentTrackIds: [],
      },
      3
    );

    expect(recs).toHaveLength(3);
    expect(recs[0]?.id).toBeDefined();
  });
});
