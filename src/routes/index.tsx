import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, HelpCircle, MessageSquare, Sparkles, Users } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { HeroWaveBackground } from "@/components/common/HeroWaveBackground";
import { LibraryError } from "@/components/common/LibraryError";
import { SectionHeading } from "@/components/common/SectionHeading";
import { SearchBar } from "@/components/music/SearchBar";
import { CategoryCard } from "@/components/music/CategoryCard";
import { MusicGrid } from "@/components/music/MusicGrid";
import { useLibrary } from "@/components/music/library-context";
import { recommendForUser } from "@/lib/recommendations";
import { moods } from "@/lib/sample-data";
import { loadCatalogue } from "@/lib/catalogue";

const desc =
  "Discover high-quality music for videos, films, games, podcasts, and creative projects.";

export const Route = createFileRoute("/")({
  loader: ({ context }) => loadCatalogue(context.queryClient),
  head: () => ({
    meta: [
      { title: "WaveLibrary — Music Library for Creators" },
      { name: "description", content: desc },
      { property: "og:title", content: "WaveLibrary — Music Library for Creators" },
      { property: "og:description", content: desc },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "WaveLibrary",
          description: desc,
        }),
      },
    ],
  }),
  errorComponent: (props) => <LibraryError {...props} />,
  component: Index,
});

const section = "mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8";

function Index() {
  const { tracks, categories } = Route.useLoaderData();
  const { favoriteIds, playlistTrackIds, recentTrackIds, openCommunity } = useLibrary();

  const recent = [...tracks]
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
    .slice(0, 4);
  const popular = [...tracks]
    .sort((a, b) => b.downloads - a.downloads || b.plays - a.plays)
    .slice(0, 4);
  const ai = tracks.filter((t) => t.source === "ai").slice(0, 4);
  const flaggedFeatured = tracks.filter((t) => t.featured);
  const featured = (flaggedFeatured.length > 0 ? flaggedFeatured : popular).slice(0, 4);
  const hasPersonalSignals =
    favoriteIds.size > 0 || playlistTrackIds.size > 0 || recentTrackIds.length > 0;
  const recommended = recommendForUser(
    tracks,
    { favoriteIds, playlistTrackIds, recentTrackIds },
    4
  );

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const recentWindow = tracks.filter((t) => t.addedAt >= thirtyDaysAgo);
  const trending = [...(recentWindow.length > 0 ? recentWindow : tracks)]
    .sort((a, b) => b.downloads - a.downloads || b.plays - a.plays)
    .slice(0, 4);

  const exploreCategoriesBtn = (
    <Link
      to="/categories"
      className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-semibold text-primary-foreground shadow-glow transition-transform hover:scale-[1.02]"
    >
      Explore categories <ArrowRight className="size-4" aria-hidden="true" />
    </Link>
  );

  return (
    <>
      <section
        className="relative overflow-hidden border-b border-border"
        aria-labelledby="hero-title"
      >
        <HeroWaveBackground />
        <div className="relative mx-auto max-w-4xl px-4 py-24 text-center sm:px-6 sm:py-32 lg:py-40">
          <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-4 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" /> Free downloads ·
            Per-track licensing · AI-labeled
          </p>
          <h1
            id="hero-title"
            className="mt-6 text-4xl font-semibold leading-[1.05] text-foreground sm:text-6xl lg:text-7xl"
          >
            Find the Perfect Music for <span className="text-brand">Your Next Project</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base text-muted-foreground sm:text-lg">
            {desc}
          </p>
          <SearchBar size="lg" className="mx-auto mt-10 max-w-2xl" />
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {["Cinematic", "Lo-fi", "Piano", "Calm", "Meditation"].map((t) => (
              <Link
                key={t}
                to="/music"
                search={{ q: t }}
                className="rounded-full border border-border bg-card/55 px-3.5 py-1.5 text-xs text-muted-foreground backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:bg-card/80 hover:text-foreground hover:shadow-glow/40"
              >
                {t}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className={section} aria-labelledby="cat">
        <SectionHeading
          id="cat"
          eyebrow="Browse"
          title="Music categories"
          action={{ to: "/categories", label: "All categories" }}
        />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-7">
          {categories.map((g) => (
            <CategoryCard key={g.slug} category={g} />
          ))}
        </div>
      </section>

      {tracks.length === 0 ? (
        <section className={section} aria-labelledby="empty-lib">
          <SectionHeading
            id="empty-lib"
            eyebrow="Library"
            title="New music arriving soon"
            description="We're preparing our first collection of clearly licensed tracks."
          />
          <EmptyState
            title="No published tracks yet"
            description="Explore our music categories and moods to see what's coming to WaveLibrary."
            action={exploreCategoriesBtn}
          />
        </section>
      ) : (
        <>
          <section className={section} aria-labelledby="feat">
            <SectionHeading
              id="feat"
              eyebrow="Editor's picks"
              title="Featured music"
              description="Hand-picked tracks we think you'll love."
              action={{ to: "/music", label: "Explore all" }}
            />
            <MusicGrid tracks={featured} />
          </section>

          {recommended.length > 0 && (
            <section className={section} aria-labelledby="rec">
              <SectionHeading
                id="rec"
                eyebrow={hasPersonalSignals ? "For you" : "Discover"}
                title={hasPersonalSignals ? "Recommended for you" : "Recommended picks"}
                description={
                  hasPersonalSignals
                    ? "Matched to your favorites, playlists, and recent listening."
                    : "Top tracks from the live catalog — favorite tracks to personalize this row."
                }
                action={{ to: "/music", label: "Explore all" }}
              />
              <MusicGrid tracks={recommended} />
            </section>
          )}

          <section className={section} aria-labelledby="new">
            <SectionHeading
              id="new"
              eyebrow="Fresh"
              title="Recently added"
              action={{ to: "/music", label: "View all" }}
            />
            <MusicGrid tracks={recent} />
          </section>

          <section className={section} aria-labelledby="pop">
            <SectionHeading
              id="pop"
              eyebrow="Trending"
              title="Most popular"
              action={{ to: "/music", label: "View all" }}
            />
            <MusicGrid tracks={popular} />
          </section>

          <section className={section} aria-labelledby="trend">
            <SectionHeading
              id="trend"
              eyebrow="This week"
              title="Trending music"
              description="New tracks picking up the most downloads."
              action={{ to: "/music", label: "View all" }}
            />
            <MusicGrid tracks={trending} />
          </section>

          <section className={section} aria-labelledby="ai">
            <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 sm:p-10">
              <div
                className="pointer-events-none absolute inset-0 bg-hero-glow opacity-70"
                aria-hidden="true"
              />
              <div className="relative">
                <SectionHeading
                  id="ai"
                  eyebrow="AI music"
                  title="AI-generated music"
                  description="Every AI-generated track is clearly marked, so you always know how your music was made."
                  action={{ to: "/ai-music", label: "Explore AI music" }}
                />
                <MusicGrid
                  tracks={ai}
                  emptyTitle="No AI-generated tracks published yet"
                  emptyDescription="Check back soon or browse our other music categories."
                  emptyAction={exploreCategoriesBtn}
                />
                <div className="mt-8 flex flex-wrap gap-3 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1.5">
                    <Sparkles className="size-4 text-accent" aria-hidden="true" /> AI-generated
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1.5">
                    <Users className="size-4 text-primary" aria-hidden="true" /> Made by musicians
                  </span>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      <section className={section} aria-labelledby="mood">
        <SectionHeading id="mood" eyebrow="Feel" title="Music by mood" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {moods.map((m) => (
            <Link
              key={m}
              to="/music"
              search={{ mood: m }}
              className="group flex items-center justify-between rounded-2xl border border-border bg-card px-5 py-5 transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-glow"
            >
              <span className="font-display text-base font-medium text-foreground">{m}</span>
              <ArrowRight
                className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>

      <section className={section} aria-labelledby="community-heading">
        <div className="rounded-3xl border border-border bg-card p-6 sm:p-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                Community
              </p>
              <h2 id="community-heading" className="mt-2 font-display text-2xl font-semibold text-foreground sm:text-3xl">
                Connect with creators & artists
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                Discover verified musicians, showcase your favorite tracks, request a specific mood, and share production workflows.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openCommunity("all")}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-border bg-background px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-secondary"
            >
              Open Community <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-7 grid gap-4 md:grid-cols-3">
            <button
              type="button"
              onClick={() => openCommunity("showcase")}
              className="group rounded-2xl border border-border bg-background/60 p-5 text-left transition-all hover:-translate-y-0.5 hover:border-primary/50"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                <MessageSquare className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-display text-base font-semibold text-foreground">
                Track Showcase
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Attach published tracks, listen inline, and trade constructive feedback.
              </p>
            </button>
            <button
              type="button"
              onClick={() => openCommunity("request")}
              className="group rounded-2xl border border-border bg-background/60 p-5 text-left transition-all hover:-translate-y-0.5 hover:border-primary/50"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-amber-500/10 text-amber-300">
                <HelpCircle className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-display text-base font-semibold text-foreground">
                Track Requests
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Ask musicians for a custom mood, genre, or loop for your upcoming project.
              </p>
            </button>
            <button
              type="button"
              onClick={() => openCommunity("artists")}
              className="group rounded-2xl border border-border bg-background/60 p-5 text-left transition-all hover:-translate-y-0.5 hover:border-primary/50"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-emerald-500/10 text-emerald-300">
                <Users className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-display text-base font-semibold text-foreground">
                Creators Directory
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Explore WaveLibrary artists, check their catalogs, and follow favorites.
              </p>
            </button>
          </div>
        </div>
      </section>

      <section className={section} aria-labelledby="cta">
        <div className="relative overflow-hidden rounded-3xl bg-brand px-6 py-14 text-center sm:px-12">
          <h2 id="cta" className="text-3xl font-semibold text-primary-foreground sm:text-4xl">
            Your next soundtrack is one click away
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-primary-foreground/85">
            Free tracks, no sign-up, no subscriptions. Just press play and download.
          </p>
          <Link
            to="/music"
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-background px-6 py-3 text-sm font-semibold text-foreground transition-transform hover:scale-[1.03]"
          >
            Start exploring <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}
