import { createFileRoute } from "@tanstack/react-router";
import { LibraryError } from "@/components/common/LibraryError";
import { PageShell } from "@/components/common/PageShell";
import { CategoryCard } from "@/components/music/CategoryCard";
import { loadCatalogue } from "@/lib/catalogue";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/categories/")({
  loader: ({ context }) => loadCatalogue(context.queryClient),
  errorComponent: (props) => <LibraryError {...props} />,
  head: () => pageHead("Music Categories", "Browse free music by category — cinematic, ambient, lo-fi, electronic, piano, meditation and more.", "/categories"),
  component: CategoriesPage,
});

function CategoriesPage() {
  const { categories } = Route.useLoaderData();
  return (
    <PageShell eyebrow="Browse" title="Music categories" intro="Find the right sound for your project, from cinematic scores to calm meditation.">
      <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
        {categories.map((c) => <CategoryCard key={c.slug} category={c} />)}
      </div>
    </PageShell>
  );
}
