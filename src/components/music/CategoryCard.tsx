import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { Category } from "@/lib/types";

export function CategoryCard({ category }: { category: Category }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <Link
      to="/categories/$slug"
      params={{ slug: category.slug }}
      className="group relative block aspect-[4/3] overflow-hidden rounded-2xl border border-border bg-linear-to-br from-primary/25 via-card to-primary-glow/25 focus-visible:outline-2 focus-visible:outline-ring"
    >
      {category.coverUrl && !imgFailed && (
        <img
          src={category.coverUrl}
          alt=""
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-110"
        />
      )}
      <div className="absolute inset-0 bg-linear-to-t from-background/95 via-background/45 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4">
        <h3 className="text-base font-semibold text-foreground sm:text-lg">{category.name}</h3>
        <p className="text-xs text-muted-foreground">
          {category.trackCount} {category.trackCount === 1 ? "track" : "tracks"}
        </p>
      </div>
    </Link>
  );
}
