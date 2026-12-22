import { Link } from "@tanstack/react-router";

export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="wl-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--primary-glow)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#wl-g)" />
      <path d="M6 17c2-6 4-6 5 0s3 6 5 0 3-9 5-3 3 6 5 1" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-ring sm:gap-2.5" aria-label="WaveLibrary home">
      <LogoMark className="size-7 sm:size-8" />
      <span className="whitespace-nowrap font-display text-base font-semibold tracking-tight text-foreground sm:text-lg">
        Wave<span className="text-brand">Library</span>
      </span>
    </Link>
  );
}
