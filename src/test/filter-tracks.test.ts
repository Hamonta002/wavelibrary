import { describe, expect, it } from "vitest";
import { filterTracks, SHOW_LIMIT } from "@/lib/filter-tracks";
import { tracks } from "@/lib/sample-data";

const ids = (q: string) => filterTracks(tracks, { q }).map((t) => t.id);

describe("search", () => {
  it("finds tracks by title, artist, genre, mood, instrument, tag and keyword", () => {
    expect(ids("Neon Pulse")).toContain("7"); // title
    expect(ids("mira sato")).toEqual(expect.arrayContaining(["9", "10"])); // artist
    expect(ids("lo-fi")).toEqual(expect.arrayContaining(["5", "6"])); // genre
    expect(ids("romantic")).toContain("11"); // mood
    expect(ids("cello")).toEqual(["10"]); // instrument
    expect(ids("halloween")).toEqual(["17"]); // tag
    expect(ids("waterfall")).toEqual(["18"]); // keyword in description
  });
  it("needs every word to match and returns nothing for nonsense", () => {
    expect(ids("piano cello")).toEqual(["10"]);
    expect(ids("zzzqqq")).toEqual([]);
  });
  it("ranks a title match above a weaker match by default", () => {
    // "strings" is in the title of Morning Strings and only an instrument elsewhere.
    expect(ids("strings")[0]).toBe("14");
  });
});

describe("filters", () => {
  it("filters by genre and mood together", () => {
    const r = filterTracks(tracks, { category: "ambient", mood: "Relaxing" });
    expect(r.map((t) => t.id)).toEqual(["3"]);
  });
  it("separates AI-generated, original and licensed music", () => {
    for (const source of ["ai", "original", "licensed"] as const) {
      const r = filterTracks(tracks, { source });
      expect(r.length).toBeGreaterThan(0);
      expect(r.every((t) => t.source === source)).toBe(true);
    }
  });
  it("filters by duration", () => {
    expect(filterTracks(tracks, { duration: "short" }).every((t) => t.durationSec < 180)).toBe(true);
    expect(filterTracks(tracks, { duration: "medium" }).every((t) => t.durationSec >= 180 && t.durationSec <= 240)).toBe(true);
    expect(filterTracks(tracks, { duration: "long" }).map((t) => t.id).sort()).toEqual(["18", "19", "4", "9"]);
  });
  it("keeps only the top tracks for recently added, most popular and most downloaded", () => {
    const recent = filterTracks(tracks, { show: "recent" });
    const popular = filterTracks(tracks, { show: "popular" });
    const downloaded = filterTracks(tracks, { show: "downloaded" });
    expect([recent.length, popular.length, downloaded.length]).toEqual([SHOW_LIMIT, SHOW_LIMIT, SHOW_LIMIT]);
    expect(recent.every((t) => t.addedAt >= "2026-12-03")).toBe(true);
    expect(popular.map((t) => t.id)).toContain("7"); // most played
    expect(downloaded.map((t) => t.id)).toContain("5"); // most downloaded
    expect(downloaded.map((t) => t.id)).not.toContain("11"); // least downloaded
  });
});

describe("sorting", () => {
  it("sorts by latest, most popular, most downloaded and alphabetical", () => {
    expect(filterTracks(tracks, { sort: "latest" })[0]?.addedAt).toBe("2026-12-11");
    expect(filterTracks(tracks, { sort: "popular" })[0]?.id).toBe("7");
    expect(filterTracks(tracks, { sort: "downloaded" })[0]?.id).toBe("5");
    const az = filterTracks(tracks, { sort: "az" }).map((t) => t.title);
    expect(az).toEqual([...az].sort((a, b) => a.localeCompare(b)));
    expect(az[0]).toBe("Blue Hour Tide");
  });
});

describe("audio availability", () => {
  it("marks every sample track that has audio as demo audio", () => {
    expect(tracks.filter((t) => t.audioUrl).every((t) => t.demoAudio)).toBe(true);
    expect(tracks.some((t) => !t.audioUrl)).toBe(true);
  });
});
