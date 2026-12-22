import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Music2,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { ReactNode } from "react";
import { pageHead } from "@/lib/seo";

export const adminCard =
  "rounded-2xl border border-border bg-card p-5 shadow-card/40 sm:p-6";

export const adminInput =
  "h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-colors focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring/40";

export const adminButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-primary-foreground shadow-glow/60 transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50";

export const adminOutline =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-transparent px-4 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50";

export const adminDanger =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-destructive px-5 text-sm font-semibold text-destructive-foreground transition-colors hover:bg-destructive/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destructive disabled:cursor-not-allowed disabled:opacity-50";

export function adminHead(title: string) {
  const result = pageHead(title, "Private administrator tools for WaveLibrary.", "/admin");
  return {
    ...result,
    meta: [...result.meta, { name: "robots", content: "noindex,nofollow" }],
  };
}

export function AdminHeading({
  eyebrow = "WaveLibrary Studio",
  title,
  intro,
  children,
}: {
  eyebrow?: string;
  title: string;
  intro: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
          {eyebrow}
        </p>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{intro}</p>
      </div>
      {children ? <div className="shrink-0">{children}</div> : null}
    </div>
  );
}

export function UploadLink() {
  return (
    <Link to="/admin/tracks/new" className={adminButton}>
      <Plus className="size-4" aria-hidden="true" />
      Upload music
    </Link>
  );
}

export function AdminLoading({ label = "Loading your music library" }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-6">
      <div className="space-y-2.5">
        <div className="h-3 w-28 animate-pulse rounded bg-muted" />
        <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="rounded-2xl border border-border bg-card p-5">
            <div className="mb-5 size-5 animate-pulse rounded bg-muted" />
            <div className="h-3 w-20 animate-pulse rounded bg-muted" />
            <div className="mt-3 h-8 w-16 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="border-b border-border bg-secondary/40 px-4 py-3.5">
          <div className="h-3.5 w-48 animate-pulse rounded bg-muted" />
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-4">
              <div className="size-12 shrink-0 animate-pulse rounded-lg bg-muted" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-44 max-w-full animate-pulse rounded bg-muted" />
                <div className="h-3 w-28 animate-pulse rounded bg-muted" />
              </div>
              <div className="hidden h-6 w-20 animate-pulse rounded-full bg-muted sm:block" />
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">{label}…</span>
    </div>
  );
}

export function AdminError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const message =
    error instanceof Error && error.message
      ? error.message
      : "Check your connection and administrator access, then try again.";
  return (
    <div role="alert" className={`${adminCard} flex flex-col items-start gap-4 border-destructive/30`}>
      <div className="grid size-11 place-items-center rounded-xl bg-destructive/10 text-destructive">
        <AlertCircle className="size-5" aria-hidden="true" />
      </div>
      <div>
        <h1 className="text-xl font-semibold text-foreground">This page could not be loaded</h1>
        <p className="mt-2 max-w-lg text-sm text-muted-foreground">{message}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={adminOutline}
          onClick={() => void router.invalidate().then(reset)}
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Try again
        </button>
        <Link to="/admin/login" className={adminOutline}>
          Admin Login
        </Link>
      </div>
    </div>
  );
}

export function AdminNotFound() {
  return (
    <div className={`${adminCard} flex flex-col items-start gap-3`}>
      <div className="grid size-11 place-items-center rounded-xl bg-secondary text-primary">
        <Music2 className="size-5" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-semibold text-foreground">Track not found</h1>
      <p className="text-sm text-muted-foreground">
        This track may have been removed or the link is no longer valid.
      </p>
      <Link to="/admin/tracks" className={`${adminOutline} mt-2`}>
        Back to all music
      </Link>
    </div>
  );
}

export function AlertBanner({
  tone = "info",
  children,
  className = "",
}: {
  tone?: "success" | "warning" | "error" | "info";
  children: ReactNode;
  className?: string;
}) {
  const styles = {
    success: "border-primary/30 bg-primary/10 text-primary",
    warning: "border-amber-500/30 bg-amber-500/10 text-amber-200",
    error: "border-destructive/30 bg-destructive/10 text-destructive",
    info: "border-border bg-secondary/60 text-foreground",
  }[tone];
  const Icon = {
    success: CheckCircle2,
    warning: AlertTriangle,
    error: AlertCircle,
    info: Info,
  }[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${styles} ${className}`}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 leading-relaxed">{children}</div>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const styles =
    status === "published"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
      : status === "submitted"
        ? "border-sky-500/30 bg-sky-500/10 text-sky-300"
        : status === "rejected"
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          : status === "archived"
            ? "border-border bg-muted/70 text-muted-foreground"
            : "border-amber-500/30 bg-amber-500/10 text-amber-300";
  const dot =
    status === "published"
      ? "bg-emerald-400"
      : status === "submitted"
        ? "bg-sky-400"
        : status === "rejected"
          ? "bg-destructive"
          : status === "archived"
            ? "bg-muted-foreground"
            : "bg-amber-400";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium capitalize ${styles}`}
    >
      <span className={`size-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {status}
    </span>
  );
}

export function SourceBadge({
  isAiGenerated,
  source,
}: {
  isAiGenerated: boolean;
  source: string;
}) {
  if (isAiGenerated || source === "ai_generated") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
        <Sparkles className="size-3" aria-hidden="true" />
        AI-generated
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-border bg-secondary/70 px-2.5 py-1 text-[11px] font-medium capitalize text-muted-foreground">
      {source}
    </span>
  );
}

export function Cover({
  url,
  title,
  size = "md",
}: {
  url: string | null;
  title: string;
  size?: "sm" | "md" | "lg";
}) {
  const cls =
    size === "lg"
      ? "size-16 rounded-xl"
      : size === "sm"
        ? "size-10 rounded-lg"
        : "size-12 rounded-lg";
  const px = size === "lg" ? 64 : size === "sm" ? 40 : 48;
  return url ? (
    <img
      src={url}
      alt={`${title} cover`}
      width={px}
      height={px}
      loading="lazy"
      className={`${cls} shrink-0 border border-border/60 object-cover`}
    />
  ) : (
    <div
      className={`${cls} grid shrink-0 place-items-center border border-border/60 bg-secondary text-primary`}
    >
      <Music2 className={size === "sm" ? "size-4" : "size-5"} aria-hidden="true" />
    </div>
  );
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
