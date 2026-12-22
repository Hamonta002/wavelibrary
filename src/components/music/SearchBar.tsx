import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { cn } from "@/lib/utils";

export function SearchBar({ size = "md", defaultValue = "", className }: { size?: "md" | "lg"; defaultValue?: string; className?: string }) {
  const [q, setQ] = useState(defaultValue);
  const navigate = useNavigate();
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    void navigate({ to: "/music", search: term ? { q: term } : {} });
  };
  const lg = size === "lg";
  return (
    <form role="search" onSubmit={onSubmit} className={cn("relative flex w-full items-center rounded-full border border-border bg-card/80 backdrop-blur transition-colors focus-within:border-primary/70 focus-within:shadow-glow", lg ? "p-2" : "p-1", className)}>
      <Search className={cn("ml-3 shrink-0 text-muted-foreground", lg ? "size-5" : "size-4")} aria-hidden="true" />
      <label htmlFor={`search-${size}`} className="sr-only">Search music</label>
      <input id={`search-${size}`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search music, genres, moods, artists..." className={cn("min-w-0 flex-1 bg-transparent px-3 text-foreground outline-hidden placeholder:text-muted-foreground", lg ? "h-12 text-base" : "h-9 text-sm")} />
      <button type="submit" className={cn("shrink-0 rounded-full bg-brand font-medium text-primary-foreground transition-transform hover:scale-[1.03]", lg ? "h-12 px-6 text-sm sm:px-8" : "h-9 px-4 text-sm")}>
        Search
      </button>
    </form>
  );
}
