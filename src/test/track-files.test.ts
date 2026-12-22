import { beforeEach, describe, expect, it, vi } from "vitest";

const TRACK_ID = "11111111-1111-4111-8111-111111111111";

const mocks = vi.hoisted(() => {
  const maybeSingle = vi.fn();
  const orderResult = vi.fn();
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    ilike: vi.fn(),
    or: vi.fn(),
    lt: vi.fn(),
    gte: vi.fn(),
    lte: vi.fn(),
    gt: vi.fn(),
    order: vi.fn(),
    limit: orderResult,
    maybeSingle,
  };
  const createSignedUrl = vi.fn();
  const bucket = vi.fn(() => ({ createSignedUrl }));
  return { query, maybeSingle, orderResult, createSignedUrl, bucket, rpc: vi.fn() };
});

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ from: () => mocks.query }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { storage: { from: mocks.bucket }, rpc: mocks.rpc },
}));

import { listPublishedTracks, signTrackFile } from "@/lib/tracks.server";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SUPABASE_URL", "https://test.invalid");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-key");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-key");
  mocks.query.select.mockReturnValue(mocks.query);
  mocks.query.eq.mockReturnValue(mocks.query);
  mocks.query.ilike.mockReturnValue(mocks.query);
  mocks.query.or.mockReturnValue(mocks.query);
  mocks.query.lt.mockReturnValue(mocks.query);
  mocks.query.gte.mockReturnValue(mocks.query);
  mocks.query.lte.mockReturnValue(mocks.query);
  mocks.query.gt.mockReturnValue(mocks.query);
  mocks.query.order.mockReturnValue(mocks.query);
  mocks.rpc.mockResolvedValue({ error: null });
});

describe("private track file links", () => {
  it("requires a published and rights-confirmed track before issuing any file link", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await signTrackFile(TRACK_ID, "preview")).toEqual({ url: null });
    expect(mocks.query.eq).toHaveBeenCalledWith("status", "published");
    expect(mocks.query.eq).toHaveBeenCalledWith("rights_confirmed", true);
    expect(mocks.bucket).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("does not issue a link when the requested file is missing or lacks license terms", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: TRACK_ID,
        slug: "track",
        license_name: "WaveLibrary Free License",
        preview_audio_path: null,
        original_audio_path: null,
      },
      error: null,
    });
    expect(await signTrackFile(TRACK_ID, "download")).toEqual({ url: null });
    expect(mocks.bucket).not.toHaveBeenCalled();

    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: TRACK_ID,
        slug: "track",
        license_name: "",
        preview_audio_path: `${TRACK_ID}/preview.mp3`,
        original_audio_path: `${TRACK_ID}/original.wav`,
      },
      error: null,
    });
    expect(await signTrackFile(TRACK_ID, "download")).toEqual({ url: null });
    expect(mocks.bucket).not.toHaveBeenCalled();
  });

  it("signs previews in the private preview bucket for one hour and records play", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: TRACK_ID,
        slug: "track",
        license_name: "WaveLibrary Free License",
        preview_audio_path: `${TRACK_ID}/preview.mp3`,
      },
      error: null,
    });
    mocks.createSignedUrl.mockResolvedValue({
      data: { signedUrl: "temporary-preview" },
      error: null,
    });
    expect(await signTrackFile(TRACK_ID, "preview")).toEqual({ url: "temporary-preview" });
    expect(mocks.bucket).toHaveBeenCalledWith("track-previews");
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(`${TRACK_ID}/preview.mp3`, 3600);
    expect(mocks.rpc).toHaveBeenCalledWith("record_track_event", {
      _track_id: TRACK_ID,
      _kind: "play",
    });
  });

  it("signs originals for two minutes with a download filename and records download", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: TRACK_ID,
        slug: "night-drive",
        license_name: "WaveLibrary Free License",
        original_audio_path: `${TRACK_ID}/original.wav`,
      },
      error: null,
    });
    mocks.createSignedUrl.mockResolvedValue({
      data: { signedUrl: "temporary-download" },
      error: null,
    });
    expect(await signTrackFile(TRACK_ID, "download")).toEqual({ url: "temporary-download" });
    expect(mocks.bucket).toHaveBeenCalledWith("track-downloads");
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(`${TRACK_ID}/original.wav`, 120, {
      download: "night-drive.wav",
    });
    expect(mocks.rpc).toHaveBeenCalledWith("record_track_event", {
      _track_id: TRACK_ID,
      _kind: "download",
    });
  });

  it("rejects storage paths outside the track folder", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: TRACK_ID,
        slug: "night-drive",
        license_name: "WaveLibrary Free License",
        original_audio_path: "other-track/original.wav",
      },
      error: null,
    });
    expect(await signTrackFile(TRACK_ID, "download")).toEqual({ url: null });
    expect(mocks.bucket).not.toHaveBeenCalled();
  });

  it("does not disguise a failed database read as an empty library", async () => {
    mocks.orderResult.mockResolvedValue({
      data: null,
      error: new Error("database unavailable"),
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(listPublishedTracks()).rejects.toThrow("The music library could not be loaded");
    log.mockRestore();
  });
});
