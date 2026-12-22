import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { LibraryError } from "@/components/common/LibraryError";
import { PageShell } from "@/components/common/PageShell";
import { MusicGrid } from "@/components/music/MusicGrid";
import { CategoryCard } from "@/components/music/CategoryCard";
import { loadCatalogue } from "@/lib/catalogue";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/categories/$slug")({
  loader: async ({ params, context }) => {
    const { tracks, categories } = await loadCatalogue(context.queryClient);
    const category = categories.find((c) => c.slug === params.slug);
    if (!category) throw notFound();
    return { category, tracks, categories };
  },
  head: ({ loaderData, params }) =>
    loaderData
      ? pageHead(
          `${loaderData.category.name} Music`,
          `${loaderData.category.name} music: ${loaderData.category.description}. Check each track page for license terms.`,
          `/categories/${params.slug}`,
          "website",
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: `${loaderData.category.name} Music — WaveLibrary`,
            description: loaderData.category.description,
          }
        )
      : {
          meta: [
            { title: "Category not found — WaveLibrary" },
            { name: "robots", content: "noindex" },
          ],
        },
  notFoundComponent: () => (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-3xl font-semibold text-foreground">Category not found</h1>
      <Link
        to="/categories"
        className="mt-6 inline-flex rounded-full bg-brand px-6 py-3 text-sm font-semibold text-primary-foreground"
      >
        All categories
      </Link>
    </div>
  ),
  errorComponent: (props) => (
    <LibraryError {...props} message="This category couldn't load. Please refresh." />
  ),
  component: CategoryPage,
});

function CategoryPage() {
  const { category, tracks, categories } = Route.useLoaderData();
  const list = tracks.filter((t) => t.categorySlug === category.slug);
  const others = categories.filter((c) => c.slug !== category.slug).slice(0, 4);
  return (
    <PageShell
      eyebrow="Category"
      title={`${category.name} music`}
      intro={`${category.description}. Free to download and use in your projects.`}
    >
      <MusicGrid
        tracks={list}
        priorityCount={4}
        emptyTitle={`No ${category.name.toLowerCase()} tracks published yet`}
        emptyDescription="Explore other music categories below or browse the full library while new tracks are added."
        emptyAction={
          <Link
            to="/categories"
            className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            Explore other categories
          </Link>
        }
      />
      <h2 className="mb-6 mt-20 text-2xl font-semibold text-foreground">More categories</h2>
      <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-4">
        {others.map((c) => (
          <CategoryCard key={c.slug} category={c} />
        ))}
      </div>
    </PageShell>
  );
}
