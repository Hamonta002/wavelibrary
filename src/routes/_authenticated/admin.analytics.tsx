import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Download, Headphones, Pencil, TrendingUp, BarChart3 } from "lucide-react";
import { overviewQuery } from "@/lib/admin-queries";
import {
  AdminError,
  AdminHeading,
  AdminLoading,
  AdminNotFound,
  Cover,
  StatusBadge,
  UploadLink,
  adminCard,
  adminHead,
} from "@/components/admin/admin-ui";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { EmptyState } from "@/components/common/EmptyState";

export const Route = createFileRoute("/_authenticated/admin/analytics")({
  head: () => adminHead("Music Analytics"),
  loader: ({ context }) => context.queryClient.ensureQueryData(overviewQuery()),
  pendingComponent: AdminLoading,
  errorComponent: AdminError,
  notFoundComponent: AdminNotFound,
  component: Page,
});

const chartConfig: ChartConfig = {
  play_count: {
    label: "Plays",
    color: "var(--chart-1)",
  },
  download_count: {
    label: "Downloads",
    color: "var(--chart-2)",
  },
};

function Page() {
  const { data } = useSuspenseQuery(overviewQuery());

  const totalTracks = data.totals.total_tracks;
  const totalPlays = data.totals.total_plays;
  const totalDownloads = data.totals.total_downloads;
  const avgPlays = totalTracks > 0 ? Math.round(totalPlays / totalTracks) : 0;
  const avgDownloads = totalTracks > 0 ? Math.round(totalDownloads / totalTracks) : 0;

  const chartData = data.popular.slice(0, 8).map((track) => ({
    name: track.title.length > 16 ? `${track.title.slice(0, 15)}…` : track.title,
    fullTitle: track.title,
    play_count: Number(track.play_count),
    download_count: Number(track.download_count),
  }));

  const hasActivity = data.popular.some((t) => t.play_count > 0 || t.download_count > 0);

  return (
    <>
      <AdminHeading
        eyebrow="Analytics"
        title="Music analytics"
        intro="Lifetime listening and download activity, directly from your Supabase library."
      >
        <UploadLink />
      </AdminHeading>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className={adminCard}>
          <div className="mb-4 grid size-10 place-items-center rounded-xl bg-sky-500/10 text-sky-300">
            <Headphones className="size-5" aria-hidden="true" />
          </div>
          <p className="text-xs font-medium text-muted-foreground">Total plays</p>
          <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums">
            {totalPlays.toLocaleString("en-US")}
          </p>
        </div>

        <div className={adminCard}>
          <div className="mb-4 grid size-10 place-items-center rounded-xl bg-violet-500/10 text-violet-300">
            <Download className="size-5" aria-hidden="true" />
          </div>
          <p className="text-xs font-medium text-muted-foreground">Total downloads</p>
          <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums">
            {totalDownloads.toLocaleString("en-US")}
          </p>
        </div>

        <div className={adminCard}>
          <div className="mb-4 grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
            <TrendingUp className="size-5" aria-hidden="true" />
          </div>
          <p className="text-xs font-medium text-muted-foreground">Avg plays / track</p>
          <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums">
            {avgPlays.toLocaleString("en-US")}
          </p>
        </div>

        <div className={adminCard}>
          <div className="mb-4 grid size-10 place-items-center rounded-xl bg-emerald-500/10 text-emerald-300">
            <BarChart3 className="size-5" aria-hidden="true" />
          </div>
          <p className="text-xs font-medium text-muted-foreground">Avg downloads / track</p>
          <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums">
            {avgDownloads.toLocaleString("en-US")}
          </p>
        </div>
      </div>

      {data.popular.length > 0 && hasActivity && (
        <div className={`${adminCard} mt-6`}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-foreground">
                Plays vs downloads by top tracks
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Showing up to 8 highest-performing tracks from Supabase.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[var(--chart-1)]" aria-hidden="true" />
                Plays
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[var(--chart-2)]" aria-hidden="true" />
                Downloads
              </span>
            </div>
          </div>

          <ChartContainer config={chartConfig} className="h-[280px] w-full">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" strokeOpacity={0.25} />
              <XAxis
                dataKey="name"
                tickLine={false}
                axisLine={false}
                tickMargin={10}
                fontSize={11}
              />
              <YAxis tickLine={false} axisLine={false} allowDecimals={false} fontSize={11} />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={(_, payload) => {
                      const first = payload?.[0]?.payload as { fullTitle?: unknown } | undefined;
                      return typeof first?.fullTitle === "string" ? first.fullTitle : "";
                    }}
                  />
                }
              />
              <Bar dataKey="play_count" fill="var(--color-play_count)" radius={[6, 6, 0, 0]} />
              <Bar
                dataKey="download_count"
                fill="var(--color-download_count)"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ChartContainer>
        </div>
      )}

      <div className="mb-4 mt-8">
        <h2 className="font-display text-lg font-semibold text-foreground">
          Top music by downloads
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Ranked strictly by real database counts.
        </p>
      </div>

      {data.popular.length ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="divide-y divide-border">
            {data.popular.map((track, index) => (
              <div
                key={track.id}
                className="flex flex-wrap items-center gap-4 px-4 py-3.5 transition-colors hover:bg-secondary/35 sm:px-5"
              >
                <span className="w-6 shrink-0 text-center text-xs font-semibold tabular-nums text-muted-foreground">
                  {index + 1}
                </span>
                <Cover url={track.coverUrl} title={track.title} size="sm" />
                <div className="min-w-0 flex-1">
                  <Link
                    to="/admin/tracks/$id/edit"
                    params={{ id: track.id }}
                    className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                  >
                    {track.title}
                  </Link>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {track.artist_name} · {track.genre}
                  </p>
                </div>
                <StatusBadge status={track.status} />
                <div className="min-w-[110px] text-right text-xs tabular-nums">
                  <p className="font-medium text-foreground">
                    {track.download_count.toLocaleString("en-US")} downloads
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    {track.play_count.toLocaleString("en-US")} plays
                  </p>
                </div>
                <Link
                  to="/admin/tracks/$id/edit"
                  params={{ id: track.id }}
                  aria-label={`Edit ${track.title}`}
                  className="grid size-8 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <EmptyState
          title="No activity yet"
          description="Publish your first track to start recording real plays and downloads."
          action={<UploadLink />}
        />
      )}

      <div className="mb-4 mt-10">
        <h2 className="font-display text-lg font-semibold text-foreground">
          Artist analytics
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Aggregated tracks, plays, and downloads per artist from Supabase. No payment or revenue
          sharing system is active in the current release.
        </p>
      </div>

      {data.artists.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="border-b border-border bg-secondary/50 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3.5 font-medium">
                  Artist
                </th>
                <th scope="col" className="px-4 py-3.5 text-right font-medium">
                  Tracks
                </th>
                <th scope="col" className="px-4 py-3.5 text-right font-medium">
                  Published
                </th>
                <th scope="col" className="px-4 py-3.5 text-right font-medium">
                  Drafts
                </th>
                <th scope="col" className="px-4 py-3.5 text-right font-medium">
                  Plays
                </th>
                <th scope="col" className="px-4 py-3.5 text-right font-medium">
                  Downloads
                </th>
                <th scope="col" className="px-4 py-3.5 text-right font-medium">
                  Download share
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.artists.map((artist) => (
                <tr key={artist.artist_name} className="hover:bg-secondary/35">
                  <td className="px-4 py-3.5 font-medium text-foreground">
                    {artist.artist_name}
                    {artist.ai_tracks > 0 && (
                      <span className="ml-2 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                        {artist.ai_tracks} AI
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-foreground/90">
                    {artist.total_tracks.toLocaleString("en-US")}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-emerald-300">
                    {artist.published_tracks.toLocaleString("en-US")}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-amber-300">
                    {artist.draft_tracks.toLocaleString("en-US")}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-foreground/90">
                    {artist.total_plays.toLocaleString("en-US")}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-foreground/90">
                    {artist.total_downloads.toLocaleString("en-US")}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${artist.download_share_pct}%` }}
                        />
                      </div>
                      <span className="w-8 tabular-nums text-muted-foreground">
                        {artist.download_share_pct}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No artist data recorded yet.</p>
      )}

      <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
        Counts represent preview and download links issued successfully. They do not measure unique
        listeners or completed downloads. No historical daily activity table exists yet, so only
        real lifetime totals are displayed.
      </p>
    </>
  );
}
