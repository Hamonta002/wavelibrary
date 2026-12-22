import { describe, it, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  isOwnedTrackStoragePath,
  mergeGenres,
  safeAdminFilters,
  sanitizeSearch,
  trackSaveInput,
} from "@/lib/admin-schema";
import {
  createUniqueStoragePath,
  formatFileSize,
  validateUpload,
} from "@/lib/admin-upload";
import {
  assertAdmin,
  deleteAdminTrack,
  getAdminProfile,
  getAdminTrack,
  listAdminTracks,
  reviewAdminTrack,
  saveAdminTrack,
} from "@/lib/admin.server";

const track = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Test music",
  slug: "test-music",
  artist_name: "Test artist",
  description: "",
  genre: "Ambient",
  mood: "",
  instruments: [],
  tags: [],
  duration_seconds: 0,
  content_source: "original" as const,
  is_ai_generated: false,
  ai_generator: "",
  status: "draft" as const,
  featured: false,
  rights_confirmed: false,
  license_name: "WaveLibrary Free License",
  license_summary: "",
  commercial_use_allowed: true,
  attribution_required: false,
  cover_image_path: null,
  preview_audio_path: null,
  original_audio_path: null,
};

describe("administrator upload and publishing rules", () => {
  it("permits incomplete private drafts, but requires rights confirmation, license description, duration, and audio to publish", () => {
    expect(trackSaveInput.safeParse(track).success).toBe(true);

    // Missing rights, license description, audio, duration
    expect(trackSaveInput.safeParse({ ...track, status: "published" }).success).toBe(false);

    // Missing license_summary even with rights and audio
    expect(
      trackSaveInput.safeParse({
        ...track,
        status: "published",
        rights_confirmed: true,
        duration_seconds: 60,
        preview_audio_path: `${track.id}/preview.mp3`,
        original_audio_path: `${track.id}/original.mp3`,
      }).success
    ).toBe(false);

    // Missing rights confirmation even with license_summary and audio
    expect(
      trackSaveInput.safeParse({
        ...track,
        status: "published",
        rights_confirmed: false,
        license_summary: "Free for personal and commercial use.",
        duration_seconds: 60,
        preview_audio_path: `${track.id}/preview.mp3`,
        original_audio_path: `${track.id}/original.wav`,
      }).success
    ).toBe(false);

    // Missing original audio even with rights, license_summary, and duration
    expect(
      trackSaveInput.safeParse({
        ...track,
        status: "published",
        rights_confirmed: true,
        license_summary: "Free for personal and commercial use.",
        duration_seconds: 60,
        preview_audio_path: `${track.id}/preview.mp3`,
        original_audio_path: null,
      }).success
    ).toBe(false);

    // Valid published track with original WAV and NO preview audio (preview is optional)
    expect(
      trackSaveInput.safeParse({
        ...track,
        status: "published",
        rights_confirmed: true,
        license_summary: "Free for personal and commercial use.",
        duration_seconds: 60,
        preview_audio_path: null,
        original_audio_path: `${track.id}/original.wav`,
      }).success
    ).toBe(true);

    // Valid published track (MP3 preview + WAV original)
    expect(
      trackSaveInput.safeParse({
        ...track,
        status: "published",
        rights_confirmed: true,
        license_summary: "Free for personal and commercial use.",
        duration_seconds: 60,
        preview_audio_path: `${track.id}/preview.mp3`,
        original_audio_path: `${track.id}/original.wav`,
      }).success
    ).toBe(true);
  });

  it("enforces bucket folder ownership for admin and musician submission paths", () => {
    expect(isOwnedTrackStoragePath(track.id, `${track.id}/cover.jpg`)).toBe(true);
    expect(
      isOwnedTrackStoragePath(track.id, `submissions/user-123/${track.id}/original.mp3`)
    ).toBe(true);
    expect(isOwnedTrackStoragePath(track.id, "other-track/cover.jpg")).toBe(false);
    expect(
      isOwnedTrackStoragePath(track.id, `submissions/user-123/other-track/original.mp3`)
    ).toBe(false);
    expect(
      isOwnedTrackStoragePath(track.id, `submissions/user-123/${track.id}/../hack.mp3`)
    ).toBe(false);
    expect(
      trackSaveInput.safeParse({ ...track, cover_image_path: "other-track/cover.jpg" }).success
    ).toBe(false);
    expect(
      trackSaveInput.safeParse({ ...track, cover_image_path: `${track.id}/cover.svg` }).success
    ).toBe(false);
    expect(
      trackSaveInput.safeParse({ ...track, preview_audio_path: `${track.id}/preview.wav` }).success
    ).toBe(false);
    expect(
      trackSaveInput.safeParse({ ...track, original_audio_path: `${track.id}/original.ogg` })
        .success
    ).toBe(false);
    expect(
      trackSaveInput.safeParse({
        ...track,
        cover_image_path: `${track.id}/cover.webp`,
        preview_audio_path: `${track.id}/preview.mp3`,
        original_audio_path: `${track.id}/original.mp3`,
      }).success
    ).toBe(true);
  });

  it("validates upload MIME types and file size limits per bucket kind", () => {
    expect(() => validateUpload({ type: "image/svg+xml", size: 10 }, "avatar")).toThrow();
    expect(() => validateUpload({ type: "image/jpeg", size: 1024 }, "cover")).not.toThrow();
    expect(() => validateUpload({ type: "image/png", size: 1024 }, "cover")).not.toThrow();
    expect(() => validateUpload({ type: "image/webp", size: 1024 }, "cover")).not.toThrow();
    expect(() =>
      validateUpload({ type: "image/png", size: 6 * 1024 * 1024 }, "cover")
    ).toThrow();

    // Preview must be MP3 only
    expect(() => validateUpload({ type: "audio/mpeg", size: 1024 }, "preview")).not.toThrow();
    expect(() => validateUpload({ type: "audio/wav", size: 1024 }, "preview")).toThrow();

    // Original accepts MP3 or WAV
    expect(() => validateUpload({ type: "audio/mpeg", size: 1024 }, "original")).not.toThrow();
    expect(() => validateUpload({ type: "audio/wav", size: 1024 }, "original")).not.toThrow();
    expect(() => validateUpload({ type: "audio/ogg", size: 1024 }, "original")).toThrow();

    // Size limits
    expect(() =>
      validateUpload({ type: "audio/mpeg", size: 51 * 1024 * 1024 }, "audio")
    ).toThrow();
    expect(() => validateUpload({ type: "audio/mpeg", size: 1024 }, "audio")).not.toThrow();
  });

  it("generates unique track-scoped storage paths and formats file sizes", () => {
    const a = createUniqueStoragePath(track.id, "audio/mpeg");
    const b = createUniqueStoragePath(track.id, "audio/mpeg");
    expect(a.startsWith(`${track.id}/`)).toBe(true);
    expect(a.endsWith(".mp3")).toBe(true);
    expect(a).not.toBe(b);
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(3.5 * 1024 * 1024)).toBe("3.5 MB");
  });

  it("keeps filter syntax out of music search and normalizes unsupported filters", () => {
    expect(sanitizeSearch("Piano%,status.eq.draft")).toBe("Piano  status eq draft");
    expect(safeAdminFilters({ status: "submitted" }).status).toBe("submitted");
    expect(safeAdminFilters({ status: "rejected" }).status).toBe("rejected");
    expect(safeAdminFilters({ status: "unknown", source: "unknown", page: -5 }).status).toBe(
      "all"
    );
    expect(safeAdminFilters({ page: -5 }).page).toBe(1);
  });

  it("merges custom database genres without case-insensitive duplicates", () => {
    const merged = mergeGenres(["ambient", "Synthwave", "  Lo-fi  ", ""]);
    expect(merged.filter((g) => g.toLowerCase() === "ambient")).toHaveLength(1);
    expect(merged.filter((g) => g.toLowerCase() === "lo-fi")).toHaveLength(1);
    expect(merged).toContain("Synthwave");
  });

  it("denies all administrator data and writes before touching tracks or profiles when the role is missing", async () => {
    const from = vi.fn();
    const client = {
      rpc: vi.fn().mockResolvedValue({ data: false, error: null }),
      from,
    } as unknown as SupabaseClient<Database>;

    await expect(assertAdmin(client)).rejects.toThrow("Administrator access required");
    await expect(listAdminTracks(client, safeAdminFilters({}))).rejects.toThrow(
      "Administrator access required"
    );
    await expect(getAdminTrack(client, track.id)).rejects.toThrow(
      "Administrator access required"
    );
    await expect(deleteAdminTrack(client, track.id)).rejects.toThrow(
      "Administrator access required"
    );
    await expect(saveAdminTrack(client, trackSaveInput.parse(track), track.id)).rejects.toThrow(
      "Administrator access required"
    );
    await expect(
      reviewAdminTrack(client, track.id, {
        id: track.id,
        decision: "approve",
        review_notes: "",
      })
    ).rejects.toThrow("Administrator access required");
    await expect(getAdminProfile(client, track.id)).rejects.toThrow(
      "Administrator access required"
    );
    expect(from).not.toHaveBeenCalled();
  });
});
