import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  BarChart3,
  Download,
  FileAudio,
  Headphones,
  Library,
  Radio,
  Sparkles,
} from "lucide-react";
import { overviewQuery } from "@/lib/admin-queries";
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
