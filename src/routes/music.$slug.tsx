import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Loader2, Pause, Play, Sparkles, Users } from "lucide-react";
import { useState } from "react";
import { LibraryError } from "@/components/common/LibraryError";
import { SectionHeading } from "@/components/common/SectionHeading";
import { MusicGrid } from "@/components/music/MusicGrid";
import { DownloadButton } from "@/components/music/DownloadButton";
import { AddToPlaylistButton, FavoriteButton } from "@/components/music/FavoriteButton";
import { OfflineButton } from "@/components/music/OfflineButton";
import { useLibrary } from "@/components/music/library-context";
import { usePlayer } from "@/components/music/player-context";
import { loadCatalogue } from "@/lib/catalogue";
import { recommendForTrack } from "@/lib/recommendations";
import { canPlay } from "@/lib/track-mapping";
import { formatCount, formatDuration } from "@/lib/format";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/music/$slug")({
  loader: async ({ params, context }) => {
    const { tracks } = await loadCatalogue(context.queryClient);
    const track = tracks.find((t) => t.slug === params.slug);
    if (!track) throw notFound();
    return { track, tracks };
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) {
      return {
        meta: [{ title: "Track not found — WaveLibrary" }, { name: "robots", content: "noindex" }],
      };
    }
    const t = loaderData.track;
    return pageHead(
      `${t.title} by ${t.artist}`,
      `${t.description ? `${t.description} ` : ""}${t.genre} music, ${formatDuration(t.durationSec)}. Check track page for license terms.`,
      `/music/${params.slug}`,
      "music.song",
      {
        "@context": "https://schema.org",
        "@type": "MusicRecording",
        name: t.title,
        byArtist: { "@type": "MusicGroup", name: t.artist },
        genre: t.genre,
        duration: `PT${Math.max(0, Math.floor(t.durationSec / 60))}M${Math.max(0, Math.floor(t.durationSec % 60))}S`,
        datePublished: t.addedAt,
        ...(t.description ? { description: t.description } : {}),
        ...(t.tags.length ? { keywords: t.tags.join(", ") } : {}),
      }
    );
  },
  notFoundComponent: () => (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-3xl font-semibold text-foreground">Track not found</h1>
      <p className="mt-3 text-muted-foreground">This track may have been removed or is not yet published.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          to="/music"
          className="inline-flex rounded-full bg-brand px-6 py-3 text-sm font-semibold text-primary-foreground"
        >
          Explore music
        </Link>
        <Link
          to="/categories"
          className="inline-flex rounded-full border border-border px-6 py-3 text-sm font-medium text-foreground hover:bg-secondary"
        >
          Browse categories
        </Link>
      </div>
    </div>
  ),
  errorComponent: (props) => (
    <LibraryError {...props} message="This track couldn't load. Please refresh." />
  ),
  component: TrackPage,
});

function TrackPage() {
  const { track, tracks } = Route.useLoaderData();
  const { current, isPlaying, loading, error, errorMessage, toggle } = usePlayer();
  const { openArtistProfile } = useLibrary();
  const [localPlayBoost, setLocalPlayBoost] = useState(0);
  const [localDownloadBoost, setLocalDownloadBoost] = useState(0);

  const isCurrent = current?.id === track.id;
  const active = isCurrent && isPlaying;
  const isLoadingThis = isCurrent && loading;
  const hasPreviewError = isCurrent && error;

  const related = recommendForTrack(track, tracks, 4);

  const facts: [string, string][] = [
    ["Genre", track.genre],
    ...(track.mood ? [["Mood", track.mood] as [string, string]] : []),
    ...(track.instruments.length
      ? [["Instruments", track.instruments.join(", ")] as [string, string]]
      : []),
    ["Duration", formatDuration(track.durationSec)],
    ...(track.bpm === undefined
      ? []
      : [["Tempo", track.bpm ? `${track.bpm} BPM` : "Free tempo"] as [string, string]]),
    ["Plays", formatCount(track.plays + localPlayBoost)],
    ["Downloads", formatCount(track.downloads + localDownloadBoost)],
    [
      "Added",
      new Date(track.addedAt + "T00:00:00Z").toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
        timeZone: "UTC",
      }),
    ],
  ];

  function handlePlayClick() {
    toggle(track, [track, ...related], () => setLocalPlayBoost((n) => n + 1));
  }

  return (
    <div className="relative">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-hero-glow"
        aria-hidden="true"
      />
      <div className="relative mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-8 text-sm text-muted-foreground">
          <Link to="/music" className="hover:text-foreground">
            Music
          </Link>{" "}
          <span aria-hidden="true">/</span>{" "}
          <Link
            to="/categories/$slug"
            params={{ slug: track.categorySlug }}
            className="hover:text-foreground"
          >
            {track.genre}
          </Link>{" "}
          <span aria-hidden="true">/</span>{" "}
          <span className="text-foreground">{track.title}</span>
        </nav>

        <div className="grid gap-10 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <img
            src={track.coverUrl}
            alt={`Cover art for ${track.title}`}
            width={640}
            height={640}
            className="aspect-square w-full rounded-3xl border border-border object-cover shadow-card"
          />

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-foreground">
                {track.source === "ai" ? (
                  <>
                    <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
                    AI-generated{track.aiGenerator ? ` · ${track.aiGenerator}` : ""}
                  </>
                ) : (
                  <>
                    <Users className="size-3.5 text-primary" aria-hidden="true" />
                    {track.source === "licensed" ? "Licensed music" : "Original music"}
                  </>
                )}
              </span>
            </div>

            <h1 className="mt-4 text-3xl font-semibold text-foreground sm:text-5xl">
              {track.title}
            </h1>
            <p className="mt-2 text-lg text-muted-foreground">
              by{" "}
              <button
                type="button"
                onClick={() => openArtistProfile(track.artist)}
                className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
              >
                {track.artist}
              </button>
            </p>
            {track.description && (
              <p className="mt-6 max-w-xl text-muted-foreground">{track.description}</p>
            )}

            <div className="mt-8 flex flex-wrap items-start gap-3">
              {canPlay(track) ? (
                <div className="inline-flex flex-col items-start gap-1.5">
                  <button
                    type="button"
                    disabled={isLoadingThis}
                    onClick={handlePlayClick}
                    className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-sm font-semibold text-primary-foreground shadow-glow transition-transform hover:scale-[1.03] disabled:opacity-75"
                  >
                    {isLoadingThis ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : active ? (
                      <Pause className="size-4" aria-hidden="true" />
                    ) : (
                      <Play className="size-4" aria-hidden="true" />
                    )}
                    {isLoadingThis
                      ? "Loading preview…"
                      : active
                        ? "Pause preview"
                        : track.demoAudio
                          ? "Play demo audio"
                          : "Play preview"}
                  </button>
                  {hasPreviewError && (
                    <p role="alert" className="text-xs text-destructive">
                      {errorMessage ?? "This audio preview couldn't be loaded."}
                    </p>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex h-12 cursor-not-allowed items-center gap-2 rounded-full border border-border px-6 text-sm font-medium text-muted-foreground opacity-60"
                >
                  <Play className="size-4" aria-hidden="true" /> Preview unavailable
                </button>
              )}

              <DownloadButton
                track={track}
                variant="full"
                onDownloaded={() => setLocalDownloadBoost((n) => n + 1)}
              />
              <OfflineButton track={track} variant="full" />
              <FavoriteButton track={track} variant="full" />
              <AddToPlaylistButton track={track} variant="full" />
            </div>

            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-5 rounded-2xl border border-border bg-card p-6 sm:grid-cols-3">
              {facts.map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">{k}</dt>
                  <dd className="mt-1 truncate text-sm font-medium text-foreground">{v}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-6 rounded-2xl border border-primary/30 bg-primary/10 p-6">
              <h2 className="text-base font-semibold text-foreground">
                License: {track.license}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {track.licenseSummary ??
                  "Review the permission badges below and contact us before use if you need clarification on how this track may be used."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                {typeof track.commercialUseAllowed === "boolean" && (
                  <span className="rounded-full border border-border bg-background/60 px-2.5 py-1 text-foreground">
                    {track.commercialUseAllowed
                      ? "Commercial use allowed"
                      : "Non-commercial use only"}
                  </span>
                )}
                {typeof track.attributionRequired === "boolean" && (
                  <span className="rounded-full border border-border bg-background/60 px-2.5 py-1 text-foreground">
                    {track.attributionRequired
                      ? "Attribution required"
                      : "No attribution required"}
                  </span>
                )}
              </div>
              <Link
                to="/license"
                className="mt-3 inline-block text-sm font-medium text-primary hover:underline"
              >
                Read the full license
              </Link>
            </div>

            {track.tags.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                {track.tags.map((tag) => (
                  <Link
                    key={tag}
                    to="/music"
                    search={{ q: tag }}
                    className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {related.length > 0 && (
          <section className="pt-20" aria-labelledby="rel">
            <SectionHeading id="rel" title="You might also like" />
            <MusicGrid tracks={related} />
          </section>
        )}
      </div>
    </div>
  );
}
