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
import { handleR2AudioRequest, isValidR2AudioKey, setWorkerEnv } from "@/lib/r2.server";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SUPABASE_URL", "https://test.invalid");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-key");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-key");
  vi.stubEnv("R2_SIGNING_SECRET", "unit-test-r2-signing-secret-12345");
  setWorkerEnv({});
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

  it("streams from original_audio_path when preview_audio_path is null (single-file storage)", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: TRACK_ID,
        slug: "single-copy",
        license_name: "WaveLibrary Free License",
        preview_audio_path: null,
        original_audio_path: `${TRACK_ID}/audio.mp3`,
      },
      error: null,
    });
    mocks.createSignedUrl.mockResolvedValue({
      data: { signedUrl: "temporary-single-copy" },
      error: null,
    });
    expect(await signTrackFile(TRACK_ID, "preview")).toEqual({ url: "temporary-single-copy" });
    expect(mocks.bucket).toHaveBeenCalledWith("track-downloads");
    expect(mocks.createSignedUrl).toHaveBeenCalledWith(`${TRACK_ID}/audio.mp3`, 3600);
    expect(mocks.rpc).toHaveBeenCalledWith("record_track_event", {
      _track_id: TRACK_ID,
      _kind: "play",
    });
  });

  it("signs Cloudflare R2 audio paths and serves verified Range requests", async () => {
    const dataBytes = new TextEncoder().encode("0123456789abcdef");
    const mockR2 = {
      head: vi.fn().mockResolvedValue({
        key: `${TRACK_ID}/song.mp3`,
        size: dataBytes.byteLength,
        httpMetadata: { contentType: "audio/mpeg" },
      }),
      get: vi.fn(async (_key: string, opts?: { range?: { offset?: number; length?: number } }) => {
        const start = opts?.range?.offset ?? 0;
        const end = opts?.range?.length ? start + opts.range.length : dataBytes.byteLength;
        const slice = dataBytes.slice(start, end);
        return {
          key: _key,
          size: slice.byteLength,
          httpMetadata: { contentType: "audio/mpeg" },
          body: new ReadableStream({
            start(controller) {
              controller.enqueue(slice);
              controller.close();
            },
          }),
          arrayBuffer: async () => slice.buffer,
        };
      }),
      put: vi.fn(),
      delete: vi.fn(),
      list: vi.fn(),
    };

    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: TRACK_ID,
        slug: "r2-song",
        license_name: "WaveLibrary Free License",
        preview_audio_path: null,
        original_audio_path: `r2:${TRACK_ID}/song.mp3`,
      },
      error: null,
    });

    const signed = await signTrackFile(TRACK_ID, "preview");
    expect(signed.url).toMatch(/^\/api\/audio\?/);
    expect(mocks.bucket).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledWith("record_track_event", {
      _track_id: TRACK_ID,
      _kind: "play",
    });

    const rangeRes = await handleR2AudioRequest(
      new Request(`https://wavelibrary.local${signed.url}`, {
        headers: { Range: "bytes=2-5" },
      }),
      { AUDIO_BUCKET: mockR2, R2_SIGNING_SECRET: "unit-test-r2-signing-secret-12345" }
    );
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers.get("Content-Range")).toBe("bytes 2-5/16");
    expect(rangeRes.headers.get("Accept-Ranges")).toBe("bytes");
    expect(await rangeRes.text()).toBe("2345");

    const tamperedRes = await handleR2AudioRequest(
      new Request(`https://wavelibrary.local${signed.url}x`),
      { AUDIO_BUCKET: mockR2, R2_SIGNING_SECRET: "unit-test-r2-signing-secret-12345" }
    );
    expect(tamperedRes.status).toBe(403);
  });

  it("validates R2 audio keys strictly", () => {
    expect(isValidR2AudioKey(`${TRACK_ID}/song.mp3`)).toBe(true);
    expect(isValidR2AudioKey(`submissions/${TRACK_ID}/${TRACK_ID}/song.wav`)).toBe(true);
    expect(isValidR2AudioKey(`../${TRACK_ID}/song.mp3`)).toBe(false);
    expect(isValidR2AudioKey(`${TRACK_ID}/cover.png`)).toBe(false);
    expect(isValidR2AudioKey(`random/song.mp3`)).toBe(false);
  });
});
