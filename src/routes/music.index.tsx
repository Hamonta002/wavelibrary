import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { LibraryError } from "@/components/common/LibraryError";
import { LoadingState } from "@/components/common/LoadingState";
import { PageShell } from "@/components/common/PageShell";
import { SearchBar } from "@/components/music/SearchBar";
import { MusicGrid } from "@/components/music/MusicGrid";
import { moods } from "@/lib/sample-data";
import { searchCatalogue } from "@/lib/catalogue";
import {
  DURATION_OPTIONS,
  SHOW_OPTIONS,
  SORT_OPTIONS,
  SOURCE_OPTIONS,
  type TrackFilters,
} from "@/lib/filter-tracks";
import { pageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/music/")({
  validateSearch: z.object({
    q: z.string().optional(),
    category: z.string().optional(),
    mood: z.string().optional(),
    source: z.string().optional(),
    duration: z.string().optional(),
    show: z.string().optional(),
    sort: z.string().optional(),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => searchCatalogue(context.queryClient, deps),
  pendingComponent: () => (
    <PageShell
      eyebrow="Explore"
      title="Explore all music"
      intro="Loading published tracks from WaveLibrary…"
    >
      <LoadingState count={8} label="Loading music library" />
    </PageShell>
  ),
  errorComponent: (props) => <LibraryError {...props} />,
  head: () =>
    pageHead(
      "Explore Music",
      "Search and filter the WaveLibrary catalogue of clearly licensed music by genre, mood, source, and duration.",
      "/music",
      "website",
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "Explore Music — WaveLibrary",
        description:
          "Search and filter published tracks by title, artist, genre, mood, instrument, or tag.",
      }
    ),
  component: ExplorePage,
});

const GENRE_SLUGS = [
  "cinematic",
  "ambient",
  "electronic",
  "lo-fi",
  "piano",
  "classical",
  "hip-hop",
  "acoustic",
  "rock",
];

const chip = "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors";
const on = "border-primary/70 bg-primary/15 text-foreground";
const off = "border-border bg-card/50 text-muted-foreground hover:text-foreground";
const select =
  "h-10 w-full min-w-0 rounded-full border border-border bg-card px-4 text-sm text-foreground";

type FilterKey = Exclude<keyof TrackFilters, "q">;

function ExplorePage() {
  const search = Route.useSearch();
  const { tracks, results, categories } = Route.useLoaderData();
  const genres = GENRE_SLUGS.flatMap((slug) => categories.filter((c) => c.slug === slug));
  const extraDynamicGenres = categories.filter(
    (c) => !GENRE_SLUGS.includes(c.slug) && c.trackCount > 0
  );
  const navigate = Route.useNavigate();

  const set = (key: FilterKey, value: string) =>
    void navigate({
      to: ".",
      search: (p) => ({ ...p, [key]: value || undefined }),
      replace: true,
    });

  const extraGenre =
    search.category &&
    !GENRE_SLUGS.includes(search.category) &&
    !extraDynamicGenres.some((c) => c.slug === search.category)
      ? categories.find((c) => c.slug === search.category)
      : undefined;

  const filtered = Boolean(
    search.q || search.category || search.mood || search.source || search.duration || search.show
  );

  const moodOptions = Array.from(
    new Set([
      ...moods,
      ...tracks.map((t) => t.mood).filter((m): m is string => Boolean(m && m.trim())),
    ])
  );

  const clear = (
    <div className="flex flex-wrap justify-center gap-3">
      <Link
        to="/music"
        className="rounded-full border border-border px-5 py-2.5 text-sm font-medium text-foreground hover:bg-secondary"
      >
        Clear search and filters
      </Link>
      <Link
        to="/categories"
        className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground"
      >
        Explore categories
      </Link>
    </div>
  );

  const exploreCategories = (
    <Link
      to="/categories"
      className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground"
    >
      Explore categories
    </Link>
  );

  const fields: {
    key: FilterKey;
    label: string;
    all: string;
    options: { value: string; label: string }[];
  }[] = [
    {
      key: "category",
      label: "Genre",
      all: "All genres",
      options: [...genres, ...extraDynamicGenres, ...(extraGenre ? [extraGenre] : [])].map(
        (c) => ({
          value: c.slug,
          label: c.name,
        })
      ),
    },
    {
      key: "mood",
      label: "Mood",
      all: "All moods",
      options: moodOptions.map((m) => ({ value: m, label: m })),
    },
    { key: "source", label: "Music type", all: "All types", options: [...SOURCE_OPTIONS] },
    { key: "duration", label: "Duration", all: "Any length", options: [...DURATION_OPTIONS] },
  ];

  return (
    <PageShell
      eyebrow="Explore"
      title={search.q ? `Results for “${search.q}”` : "Explore all music"}
      intro="Search by title, artist, genre, mood, instrument or tag, then filter to find the right track."
    >
      <SearchBar key={search.q ?? ""} defaultValue={search.q ?? ""} className="max-w-2xl" />

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {fields.map((f) => (
          <div key={f.key} className="min-w-0">
            <label
              htmlFor={`f-${f.key}`}
              className="mb-1.5 block text-xs font-medium text-muted-foreground"
            >
              {f.label}
            </label>
            <select
              id={`f-${f.key}`}
              className={select}
              value={search[f.key] ?? ""}
              onChange={(e) => set(f.key, e.target.value)}
            >
              <option value="">{f.all}</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Show">
        <Link
          from={Route.fullPath}
          to="."
          search={(p) => ({ ...p, show: undefined })}
          replace
          aria-current={!search.show ? "true" : undefined}
          className={cn(chip, !search.show ? on : off)}
        >
          All tracks
        </Link>
        {SHOW_OPTIONS.map((o) => (
          <Link
            key={o.value}
            from={Route.fullPath}
            to="."
            search={(p) => ({ ...p, show: o.value })}
            replace
            aria-current={search.show === o.value ? "true" : undefined}
            className={cn(chip, search.show === o.value ? on : off)}
          >
            {o.label}
          </Link>
        ))}
      </div>

      <div className="mb-6 mt-8 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {results.length} {results.length === 1 ? "track" : "tracks"}
          </p>
          {filtered && (
            <Link to="/music" className="text-sm font-medium text-primary hover:underline">
              Clear all
            </Link>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label
            htmlFor="f-sort"
            className="hidden text-xs font-medium text-muted-foreground sm:block"
          >
            Sort by
          </label>
          <select
            id="f-sort"
            aria-label="Sort by"
            className={cn(select, "w-auto")}
            value={search.sort ?? "relevance"}
            onChange={(e) => set("sort", e.target.value === "relevance" ? "" : e.target.value)}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <MusicGrid
        tracks={results}
        priorityCount={4}
        emptyTitle={tracks.length === 0 ? "No published tracks yet" : "No tracks match your search"}
        emptyDescription={
          tracks.length === 0
            ? "Our first collection of clearly licensed music is on the way. Explore categories in the meantime."
            : "Try adjusting your search terms or filters, or explore other categories."
        }
        emptyAction={filtered ? clear : exploreCategories}
      />
    </PageShell>
  );
}
