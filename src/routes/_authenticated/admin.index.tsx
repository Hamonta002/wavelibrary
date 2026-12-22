import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  BarChart3,
  Download,
  FileAudio,
  HardDrive,
  Headphones,
  Library,
  Radio,
  RefreshCw,
  Sparkles,
  Users,
} from "lucide-react";
import { overviewQuery, storageUsageQuery } from "@/lib/admin-queries";
import { formatFileSize } from "@/lib/admin-upload";
import { useLivePresenceStats } from "@/components/common/LivePresence";
import {
  AdminError,
  AdminHeading,
  AdminLoading,
  AdminNotFound,
  UploadLink,
  adminCard,
  adminHead,
  adminOutline,
} from "@/components/admin/admin-ui";
import { EmptyState } from "@/components/common/EmptyState";
import { TrackTable } from "@/components/admin/TrackTable";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => adminHead("Library Overview"),
  loader: ({ context }) => context.queryClient.ensureQueryData(overviewQuery()),
  pendingComponent: AdminLoading,
  errorComponent: AdminError,
  notFoundComponent: AdminNotFound,
  component: Page,
});

function Page() {
  const { data } = useSuspenseQuery(overviewQuery());
  const storageQuery = useQuery({
    ...storageUsageQuery(),
    refetchInterval: 60_000,
  });
  const live = useLivePresenceStats();
  const storage = storageQuery.data;
  const usedPct =
    storage && storage.quotaBytes > 0
      ? Math.min(100, Math.round((storage.totalBytes / storage.quotaBytes) * 1000) / 10)
      : 0;
  const storageBarClass =
    usedPct >= 90 ? "bg-destructive" : usedPct >= 70 ? "bg-amber-400" : "bg-brand";

  const stats = [
    {
      label: "Total tracks",
      value: data.totals.total_tracks,
      icon: Library,
      to: "/admin/tracks" as const,
      search: {},
      accent: "text-primary bg-primary/10",
    },
    {
      label: "Published tracks",
      value: data.totals.published_tracks,
      icon: Radio,
      to: "/admin/tracks" as const,
      search: { status: "published" },
      accent: "text-emerald-300 bg-emerald-500/10",
    },
    {
      label: "Draft tracks",
      value: data.totals.draft_tracks,
      icon: FileAudio,
      to: "/admin/tracks" as const,
      search: { status: "draft" },
      accent: "text-amber-300 bg-amber-500/10",
    },
    {
      label: "Total plays",
      value: data.totals.total_plays,
      icon: Headphones,
      to: "/admin/analytics" as const,
      search: undefined,
      accent: "text-sky-300 bg-sky-500/10",
    },
    {
      label: "Total downloads",
      value: data.totals.total_downloads,
      icon: Download,
      to: "/admin/analytics" as const,
      search: undefined,
      accent: "text-violet-300 bg-violet-500/10",
    },
  ];

  const publishedShare =
    data.totals.total_tracks > 0
      ? Math.round((data.totals.published_tracks / data.totals.total_tracks) * 100)
      : 0;

  return (
    <>
      <AdminHeading
        eyebrow="Overview"
        title="Library overview"
        intro="Live statistics and recent uploads directly from your Supabase music library."
      >
        <UploadLink />
      </AdminHeading>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map((stat) => {
          const cardClassName = `${adminCard} group flex flex-col justify-between transition-colors hover:border-primary/40`;
          const inner = (
            <>
              <div className="mb-5 flex items-center justify-between">
                <span className={`grid size-10 place-items-center rounded-xl ${stat.accent}`}>
                  <stat.icon className="size-5" aria-hidden="true" />
                </span>
                <ArrowUpRight
                  className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                  aria-hidden="true"
                />
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
                <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums text-foreground">
                  {stat.value.toLocaleString("en-US")}
                </p>
              </div>
            </>
          );
          if (stat.to === "/admin/tracks") {
            return (
              <Link
                key={stat.label}
                to="/admin/tracks"
                search={stat.search}
                className={cardClassName}
              >
                {inner}
              </Link>
            );
          }
          return (
            <Link key={stat.label} to="/admin/analytics" className={cardClassName}>
              {inner}
            </Link>
          );
        })}
      </div>

      <div className="my-6 grid gap-4 lg:grid-cols-2">
        {/* Live online & listening card */}
        <div className={adminCard}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-display text-sm font-semibold text-foreground">Live activity</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Real-time visitors and active playback across WaveLibrary.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                live.connected
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-border bg-secondary text-muted-foreground"
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  live.connected ? "animate-pulse bg-emerald-400" : "bg-muted-foreground"
                }`}
                aria-hidden="true"
              />
              {live.connected ? "Live" : "Connecting…"}
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border bg-background/60 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Users className="size-4 text-emerald-300" aria-hidden="true" />
                Online now
              </div>
              <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-foreground">
                {live.onlineCount.toLocaleString("en-US")}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Active tabs</p>
            </div>

            <div className="rounded-xl border border-border bg-background/60 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Headphones className="size-4 text-sky-300" aria-hidden="true" />
                Listening now
              </div>
              <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-foreground">
                {live.listeningCount.toLocaleString("en-US")}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Playing audio</p>
            </div>
          </div>

          {live.activeTracks.length > 0 ? (
            <div className="mt-4 border-t border-border pt-3.5">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Playing right now
              </p>
              <ul className="space-y-1.5">
                {live.activeTracks.map((t) => (
                  <li
                    key={t.key}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="min-w-0 truncate text-foreground">
                      {t.title}
                      <span className="text-muted-foreground"> · {t.artist}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-sky-300">
                      {t.listeners} {t.listeners === 1 ? "listener" : "listeners"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-4 border-t border-border pt-3.5 text-xs text-muted-foreground">
              {live.listeningCount > 0
                ? "Active listeners are playing private/local audio."
                : "No one is actively playing a track right now."}
            </p>
          )}
        </div>

        {/* Live Supabase storage usage card */}
        <div className={adminCard}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 font-display text-sm font-semibold text-foreground">
                <HardDrive className="size-4 text-primary" aria-hidden="true" />
                Storage usage
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Live file storage across all Supabase buckets.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void storageQuery.refetch()}
              disabled={storageQuery.isFetching}
              aria-label="Refresh storage usage"
              className="grid size-8 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50"
            >
              <RefreshCw
                className={`size-3.5 ${storageQuery.isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
            </button>
          </div>

          {storageQuery.isLoading ? (
            <div className="mt-5 space-y-3">
              <div className="h-8 w-40 animate-pulse rounded bg-muted" />
              <div className="h-2.5 w-full animate-pulse rounded-full bg-muted" />
              <div className="h-16 w-full animate-pulse rounded-xl bg-muted" />
            </div>
          ) : !storage || !storage.available ? (
            <div className="mt-5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-200">
              Run{" "}
              <code className="font-mono">
                supabase/migrations/20261222194000_admin_storage_usage.sql
              </code>{" "}
              in Supabase SQL Editor to enable live storage usage reporting.
            </div>
          ) : (
            <>
              <div className="mt-5 flex items-baseline justify-between gap-3">
                <p className="font-display text-2xl font-semibold tabular-nums text-foreground">
                  {formatFileSize(storage.totalBytes)}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    / {formatFileSize(storage.quotaBytes)}
                  </span>
                </p>
                <span className="text-xs font-medium tabular-nums text-muted-foreground">
                  {usedPct}% · {storage.totalFiles.toLocaleString("en-US")}{" "}
                  {storage.totalFiles === 1 ? "file" : "files"}
                </span>
              </div>

              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className={`h-full rounded-full transition-all ${storageBarClass}`}
                  style={{ width: `${Math.max(storage.totalBytes > 0 ? 1 : 0, usedPct)}%` }}
                />
              </div>

              {storage.buckets.length > 0 ? (
                <ul className="mt-4 space-y-2 border-t border-border pt-3.5">
                  {storage.buckets.map((bucket) => {
                    const share =
                      storage.totalBytes > 0
                        ? Math.round((bucket.size_bytes / storage.totalBytes) * 100)
                        : 0;
                    return (
                      <li key={bucket.bucket_id} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-[11px] text-foreground">
                            {bucket.bucket_id}
                          </span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {bucket.file_count} {bucket.file_count === 1 ? "file" : "files"} ·{" "}
                            {formatFileSize(bucket.size_bytes)}
                          </span>
                        </div>
                        <div className="h-1 overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full rounded-full bg-primary/70"
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-4 border-t border-border pt-3.5 text-xs text-muted-foreground">
                  No files stored yet.
                </p>
              )}

              <p className="mt-3 text-[11px] text-muted-foreground">
                Progress bar uses the 1 GB Supabase Free plan storage allowance as reference.
              </p>

              {/* Cloudflare R2 Audio Bucket summary */}
              <div className="mt-4 border-t border-border pt-3.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-foreground">
                    Cloudflare R2 (audio files)
                  </span>
                  {storage.r2.configured ? (
                    <span className="tabular-nums text-muted-foreground">
                      {formatFileSize(storage.r2.totalBytes)} / {formatFileSize(storage.r2.quotaBytes)}
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                      Not bound yet
                    </span>
                  )}
                </div>
                {storage.r2.configured ? (
                  <>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              storage.r2.totalBytes > 0 ? 1 : 0,
                              Math.round((storage.r2.totalBytes / storage.r2.quotaBytes) * 1000) /
                                10
                            )
                          )}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      {storage.r2.totalFiles.toLocaleString("en-US")}{" "}
                      {storage.r2.totalFiles === 1 ? "audio file" : "audio files"} · 10 GB free, $0 egress
                      {!storage.r2.signingReady
                        ? " · Set R2_SIGNING_SECRET in Workers secrets to enable uploads & playback."
                        : ""}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Create R2 bucket <code className="font-mono">wavelibrary-audio</code>, bind it as{" "}
                    <code className="font-mono">AUDIO_BUCKET</code>, and set{" "}
                    <code className="font-mono">R2_SIGNING_SECRET</code> in Cloudflare Workers.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="my-7 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-display text-sm font-semibold text-foreground">
                Library publishing progress
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {data.totals.published_tracks.toLocaleString("en-US")} of{" "}
                {data.totals.total_tracks.toLocaleString("en-US")} tracks are currently public
                {data.breakdown.archived_tracks > 0
                  ? ` · ${data.breakdown.archived_tracks.toLocaleString("en-US")} archived`
                  : ""}
                .
              </p>
            </div>
            <span className="font-display text-2xl font-semibold tabular-nums text-primary">
              {publishedShare}%
            </span>
          </div>
          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-brand transition-all"
              style={{ width: `${publishedShare}%` }}
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
              AI-generated: {data.breakdown.ai_tracks.toLocaleString("en-US")}
            </span>
            <span>Original: {data.breakdown.original_tracks.toLocaleString("en-US")}</span>
            <span>Licensed: {data.breakdown.licensed_tracks.toLocaleString("en-US")}</span>
          </div>
        </div>

        <div className={`${adminCard} flex flex-col justify-between gap-4`}>
          <div>
            <p className="font-display text-sm font-semibold text-foreground">Quick actions</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Jump directly to common studio tasks.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/admin/tracks" search={{ status: "draft" }} className={adminOutline}>
              <FileAudio className="size-4" aria-hidden="true" />
              Review drafts
            </Link>
            <Link to="/admin/analytics" className={adminOutline}>
              <BarChart3 className="size-4" aria-hidden="true" />
              Analytics
            </Link>
          </div>
        </div>
      </div>

      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-foreground">
            Recently uploaded tracks
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Your latest 6 uploads from Supabase.
          </p>
        </div>
        <Link
          to="/admin/tracks"
          search={{}}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          View all music
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {data.recent.length ? (
        <TrackTable tracks={data.recent} />
      ) : (
        <EmptyState
          title="Your library starts here"
          description="There are no uploaded tracks yet. Add your first track as a private draft."
          action={<UploadLink />}
        />
      )}
    </>
  );
}
