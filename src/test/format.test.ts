import { describe, expect, it } from "vitest";
import { formatCount, formatDuration } from "@/lib/format";

describe("format", () => {
  it("formats durations as m:ss", () => {
    expect(formatDuration(185)).toBe("3:05");
  });
  it("shortens large counts", () => {
    expect(formatCount(12400)).toBe("12.4K");
    expect(formatCount(2_000_000)).toBe("2M");
  });
});
