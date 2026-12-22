import { Link } from "@tanstack/react-router";
import { Logo } from "./Logo";
import { footerNav } from "./nav";
import { useLibrary } from "@/components/music/library-context";

export function Footer() {
  const { openCommunity } = useLibrary();
  return (
    <footer className="mt-24 border-t border-border bg-surface">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.2fr_2fr] lg:px-8">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            A curated library of clearly licensed music — composed by people and created with AI — for your videos, games, podcasts and projects. Always review each track's listed license before use.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
            {footerNav.map((item) => (
              <li key={item.to + item.label}>
                <Link to={item.to} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => openCommunity("all")}
                className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                Community
              </button>
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-7xl px-4 py-6 text-xs text-muted-foreground sm:px-6 lg:px-8">
          © {new Date().getFullYear()} WaveLibrary. Check each track page for its individual license terms before use.
        </p>
      </div>
    </footer>
  );
}
