import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import {
  listPublishedTracks,
  searchPublishedTracks,
  signTrackFile,
} from "./tracks.server";

const idInput = z.object({ id: z.string().uuid() });

const searchInput = z.object({
  q: z.string().trim().max(200).optional(),
  category: z.string().trim().max(100).optional(),
  mood: z.string().trim().max(100).optional(),
  source: z.string().trim().max(50).optional(),
  duration: z.string().trim().max(50).optional(),
  show: z.string().trim().max(50).optional(),
  sort: z.string().trim().max(50).optional(),
});

function readCallerToken(): string | undefined {
  try {
    const auth = getRequest()?.headers.get("authorization");
    if (auth && auth.startsWith("Bearer ")) {
      const token = auth.slice(7).trim();
      return token || undefined;
    }
  } catch {
    // No request context (e.g. unit test).
  }
  return undefined;
}

/** Published and rights-confirmed tracks only. Empty when nothing is published yet. */
export const getPublishedTracks = createServerFn({ method: "GET" }).handler(async () =>
  listPublishedTracks(readCallerToken())
);

/** Real database search and filter over published, rights-confirmed tracks. */
export const searchTracks = createServerFn({ method: "GET" })
  .inputValidator((d) => searchInput.parse(d))
  .handler(async ({ data }) => searchPublishedTracks(data, readCallerToken()));

/** Temporary listening link for a published, rights-confirmed track. */
export const getPreviewUrl = createServerFn({ method: "POST" })
  .inputValidator((d) => idInput.parse(d))
  .handler(async ({ data }) => signTrackFile(data.id, "preview", readCallerToken()));

/** Temporary download link for a published, rights-confirmed track. */
export const getDownloadUrl = createServerFn({ method: "POST" })
  .inputValidator((d) => idInput.parse(d))
  .handler(async ({ data }) => signTrackFile(data.id, "download", readCallerToken()));
