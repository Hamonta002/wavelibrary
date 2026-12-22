import { describe, expect, it } from "vitest";
import {
  googleDriveAudioUrl,
  parseGoogleDriveFileId,
  parseYouTubeVideoId,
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
