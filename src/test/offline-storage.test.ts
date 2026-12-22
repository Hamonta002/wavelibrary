import { describe, expect, it } from "vitest";
import {
  googleDriveAudioUrl,
  parseGoogleDriveFileId,
  parseYouTubePlaylistId,
  parseYouTubeVideoId,
  youtubeEmbedUrl,
} from "@/lib/offline-storage";

describe("external media URL parsers", () => {
  it("extracts YouTube video IDs from standard, short, music, shorts, and embed URLs", () => {
    expect(parseYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(parseYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ?t=12")).toBe("dQw4w9WgXcQ");
    expect(parseYouTubeVideoId("https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=abc")).toBe(
      "dQw4w9WgXcQ"
    );
    expect(parseYouTubeVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(parseYouTubeVideoId("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ"
    );
    expect(parseYouTubeVideoId("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(parseYouTubeVideoId("not a url")).toBeNull();
  });

  it("extracts YouTube playlist IDs and builds valid embed URLs", () => {
    expect(
      parseYouTubePlaylistId("https://www.youtube.com/playlist?list=PL1234567890abcdef")
    ).toBe("PL1234567890abcdef");
    expect(
      parseYouTubePlaylistId("https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=OLAK5uy_abc123456")
    ).toBe("OLAK5uy_abc123456");
    expect(parseYouTubePlaylistId("PL1234567890abcdef")).toBe("PL1234567890abcdef");
    expect(parseYouTubePlaylistId("https://example.com/playlist?list=PL1234567890abcdef")).toBeNull();

    expect(
      youtubeEmbedUrl({
        id: "ytpl-PL1234567890abcdef",
        kind: "youtube",
        title: "Chill",
        artist: "YouTube",
        sourceUrl: "https://www.youtube.com/playlist?list=PL1234567890abcdef",
        externalId: "PL1234567890abcdef",
        isPlaylist: true,
        addedAt: "2026-12-22T00:00:00Z",
      })
    ).toBe("https://www.youtube-nocookie.com/embed/videoseries?list=PL1234567890abcdef&autoplay=1");

    expect(
      youtubeEmbedUrl({
        id: "ytpl-PL1234567890abcdef",
        kind: "youtube",
        title: "Chill",
        artist: "YouTube",
        sourceUrl: "https://www.youtube.com/playlist?list=PL1234567890abcdef",
        externalId: "PL1234567890abcdef",
        isPlaylist: true,
        startVideoId: "dQw4w9WgXcQ",
        addedAt: "2026-12-22T00:00:00Z",
      })
    ).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?list=PL1234567890abcdef&autoplay=1"
    );

    expect(
      youtubeEmbedUrl({
        id: "yt-queue-all",
        kind: "youtube",
        title: "Queue",
        artist: "YouTube",
        sourceUrl: "https://www.youtube.com/watch?v=AAAAAAAAAAA",
        externalId: "AAAAAAAAAAA",
        queueVideoIds: ["AAAAAAAAAAA", "BBBBBBBBBBB", "CCCCCCCCCCC"],
        addedAt: "2026-12-22T00:00:00Z",
      })
    ).toBe(
      "https://www.youtube-nocookie.com/embed/AAAAAAAAAAA?playlist=BBBBBBBBBBB,CCCCCCCCCCC&autoplay=1"
    );
  });

  it("extracts Google Drive file IDs from file, open, and direct ID inputs", () => {
    expect(
      parseGoogleDriveFileId("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view?usp=sharing")
    ).toBe("1AbCdEfGhIjKlMnOpQrSt");
    expect(
      parseGoogleDriveFileId("https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrSt")
    ).toBe("1AbCdEfGhIjKlMnOpQrSt");
    expect(parseGoogleDriveFileId("1AbCdEfGhIjKlMnOpQrSt")).toBe("1AbCdEfGhIjKlMnOpQrSt");
    expect(parseGoogleDriveFileId("https://evil.example/file/d/1AbCdEfGhIjKlMnOpQrSt")).toBeNull();
    expect(parseGoogleDriveFileId("")).toBeNull();
  });

  it("builds a direct Google Drive stream URL with encoded ID", () => {
    expect(googleDriveAudioUrl("1AbCdEfGhIjKlMnOpQrSt")).toBe(
      "https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQrSt"
    );
  });
});
