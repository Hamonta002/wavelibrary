import { createFileRoute, Link } from "@tanstack/react-router";
import { LibraryError } from "@/components/common/LibraryError";
import { PageShell } from "@/components/common/PageShell";
import { MusicGrid } from "@/components/music/MusicGrid";
import { loadCatalogue } from "@/lib/catalogue";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/ai-music")({
  loader: ({ context }) => loadCatalogue(context.queryClient),
  errorComponent: (props) => <LibraryError {...props} />,
  head: () =>
    pageHead(
      "AI-Generated Music",
      "Music created with AI tools, clearly labelled with per-track license terms on WaveLibrary.",
      "/ai-music",
      "website",
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "AI-Generated Music — WaveLibrary",
        description:
          "Browse AI-generated tracks with clear labeling and individual license terms.",
      }
    ),
  component: AiMusicPage,
});

function AiMusicPage() {
  const { tracks } = Route.useLoaderData();
  const aiTracks = tracks.filter((t) => t.source === "ai");
  return (
    <PageShell
      eyebrow="AI Music"
      title="AI-generated music"
      intro="Every track here was created with AI tools. We label AI music clearly, so you always know how your soundtrack was made."
    >
      <MusicGrid
        tracks={aiTracks}
        priorityCount={4}
        emptyTitle="No AI-generated tracks published yet"
        emptyDescription="Explore other categories while we add clearly licensed AI-generated tracks."
        emptyAction={
          <Link
            to="/categories"
            className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            Explore categories
          </Link>
        }
      />
    </PageShell>
  );
}
