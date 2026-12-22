import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCheck, Search, X, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { approveAllSubmissions } from "@/lib/admin.functions";
import { adminFiltersSchema, safeAdminFilters } from "@/lib/admin-schema";
import { adminTracksQuery } from "@/lib/admin-queries";
import {
  AdminError,
  AdminHeading,
  AdminLoading,
  AdminNotFound,
  AlertBanner,
  UploadLink,
  adminButton,
  adminHead,
  adminInput,
  adminOutline,
  errorText,
} from "@/components/admin/admin-ui";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { TrackTable } from "@/components/admin/TrackTable";
import { EmptyState } from "@/components/common/EmptyState";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/admin/tracks/")({
  validateSearch: adminFiltersSchema,
  loaderDeps: ({ search }) => search,
  head: () => adminHead("All Music"),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(adminTracksQuery(deps)),
  pendingComponent: AdminLoading,
  errorComponent: AdminError,
  notFoundComponent: AdminNotFound,
  component: Page,
});

function Filter({
  label,
  value,
  items,
  onChange,
}: {
  label: string;
  value: string;
  items: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="h-11 rounded-xl bg-card">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Page() {
  const search = Route.useSearch();
  const filters = safeAdminFilters(search);
  const navigate = Route.useNavigate();
  const { data, isFetching } = useSuspenseQuery(adminTracksQuery(search));
  const queryClient = useQueryClient();
  const router = useRouter();
  const approveAll = useServerFn(approveAllSubmissions);
  const [q, setQ] = useState(search.q ?? "");
  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [bulkNotes, setBulkNotes] = useState("");
  const [bulkNotice, setBulkNotice] = useState<{
    tone: "success" | "warning";
    text: string;
  } | null>(null);

  const approveAllMutation = useMutation({
    mutationFn: approveAll,
    onSuccess: async (result) => {
      setApproveDialogOpen(false);
      setBulkNotes("");
      if (result.skipped.length > 0) {
        const reasons = result.skipped
          .slice(0, 3)
          .map((s) => `${s.title} (${s.reason})`)
          .join(", ");
        setBulkNotice({
          tone: "warning",
          text: `${result.approved} ${result.approved === 1 ? "track" : "tracks"} approved and published. ${result.skipped.length} skipped: ${reasons}${result.skipped.length > 3 ? "…" : ""}`,
        });
      } else {
        setBulkNotice({
          tone: "success",
          text: `${result.approved} ${result.approved === 1 ? "submission" : "submissions"} approved and published to WaveLibrary.`,
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      await queryClient.invalidateQueries({ queryKey: ["catalogue"] });
      await router.invalidate();
    },
  });

  useEffect(() => {
    setQ(search.q ?? "");
  }, [search.q]);

  const hasFilters = Boolean(
    filters.q || filters.status !== "all" || filters.genre || filters.source !== "all"
  );
  const totalPages = Math.max(1, Math.ceil(data.count / 20));

  function submit(e: FormEvent) {
    e.preventDefault();
    void navigate({
      to: ".",
      search: (prev) => ({ ...prev, q: q.trim() || undefined, page: 1 }),
    });
  }

  function update(key: "status" | "genre" | "source", value: string) {
    void navigate({
      to: ".",
      search: (prev) => ({ ...prev, [key]: value === "all" ? undefined : value, page: 1 }),
    });
  }

  function clearAll() {
    setQ("");
    void navigate({ to: ".", search: {} });
  }

  const pageTitle =
    filters.status === "draft"
      ? "Draft music"
      : filters.status === "submitted"
        ? "Pending submissions"
        : filters.status === "rejected"
          ? "Rejected submissions"
          : filters.status === "published"
            ? "Published music"
            : filters.status === "archived"
              ? "Archived music"
              : "All music";

  const pageIntro =
    filters.status === "draft"
      ? "Review private drafts before confirming rights and publishing."
      : filters.status === "submitted"
        ? "Review musician submissions, approve & publish, or send back with notes."
        : filters.status === "published"
          ? "Live tracks currently visible and downloadable on WaveLibrary."
          : "Search, filter, edit, and manage every track in your library.";

  return (
    <>
      <AdminHeading eyebrow="Music Management" title={pageTitle} intro={pageIntro}>
        <UploadLink />
      </AdminHeading>

      <div className="mb-5 grid gap-3 xl:grid-cols-[minmax(200px,1fr)_165px_175px_170px]">
        <form onSubmit={submit} className="flex gap-2">
          <div className="relative flex-1">
            <label className="sr-only" htmlFor="admin-search">
              Search your music
            </label>
            <input
              id="admin-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search titles, artists, genres…"
              className={`${adminInput} ${q ? "pr-10" : ""}`}
            />
            {q && (
              <button
                type="button"
                aria-label="Clear search text"
                onClick={() => {
                  setQ("");
                  if (search.q) {
                    void navigate({
                      to: ".",
                      search: (prev) => ({ ...prev, q: undefined, page: 1 }),
                    });
                  }
                }}
                className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <button type="submit" aria-label="Search music library" className={adminOutline}>
            <Search className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Search</span>
          </button>
        </form>

        <Filter
          label="Publication status"
          value={filters.status}
          onChange={(v) => update("status", v)}
          items={[
            { value: "all", label: "All statuses" },
            { value: "submitted", label: "Pending review" },
            { value: "draft", label: "Draft" },
            { value: "published", label: "Published" },
            { value: "rejected", label: "Rejected" },
            { value: "archived", label: "Archived" },
          ]}
        />

        <Filter
          label="Filter genre"
          value={filters.genre || "all"}
          onChange={(v) => update("genre", v)}
          items={[
            { value: "all", label: "All genres" },
            ...data.genres.map((value) => ({ value, label: value })),
          ]}
        />

        <Filter
          label="Music source"
          value={filters.source}
          onChange={(v) => update("source", v)}
          items={[
            { value: "all", label: "All music types" },
            { value: "ai_generated", label: "AI-generated" },
            { value: "original", label: "Original music" },
            { value: "licensed", label: "Licensed music" },
          ]}
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p className="inline-flex items-center gap-2">
          <span>
            {data.count.toLocaleString("en-US")} {data.count === 1 ? "track" : "tracks"}
          </span>
          {isFetching && (
            <span className="inline-flex items-center gap-1 text-primary">
              <RefreshCw className="size-3 animate-spin" aria-hidden="true" />
              Updating…
            </span>
          )}
        </p>
        {hasFilters && (
          <button
            type="button"
            className="font-medium text-primary hover:underline"
            onClick={clearAll}
          >
            Clear filters
          </button>
        )}
      </div>

      {bulkNotice && (
        <AlertBanner tone={bulkNotice.tone} className="mb-4">
          {bulkNotice.text}
        </AlertBanner>
      )}

      {filters.status === "submitted" && data.count > 0 && (
        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-emerald-200">
              {data.count.toLocaleString("en-US")} pending{" "}
              {data.count === 1 ? "submission" : "submissions"} ready for review
            </p>
            <p className="mt-0.5 text-xs text-emerald-200/80">
              Approve and publish every valid submission in one click. Tracks missing rights,
              license details, audio, or duration are skipped automatically.
            </p>
          </div>
          <button
            type="button"
            disabled={approveAllMutation.isPending}
            onClick={() => {
              approveAllMutation.reset();
              setBulkNotice(null);
              setApproveDialogOpen(true);
            }}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-emerald-500 px-5 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
          >
            <CheckCheck className="size-4" aria-hidden="true" />
            Approve all ({data.count})
          </button>
        </div>
      )}

      <div className={isFetching ? "opacity-75 transition-opacity" : "transition-opacity"}>
        {data.tracks.length ? (
          <TrackTable tracks={data.tracks} />
        ) : (
          <EmptyState
            title={data.count ? "No tracks on this page" : "No music found"}
            description={
              hasFilters
                ? "Try adjusting or clearing your search and filters to see more tracks."
                : "Upload your first track to start building your WaveLibrary catalog."
            }
            action={
              hasFilters ? (
                <button type="button" className={adminOutline} onClick={clearAll}>
                  Clear filters
                </button>
              ) : (
                <UploadLink />
              )
            }
          />
        )}
      </div>

      <div className="mt-5 flex items-center justify-between gap-2">
        <button
          type="button"
          className={adminOutline}
          disabled={filters.page <= 1}
          onClick={() =>
            void navigate({ to: ".", search: (prev) => ({ ...prev, page: filters.page - 1 }) })
          }
        >
          Previous page
        </button>
        <span className="text-xs tabular-nums text-muted-foreground">
          Page {filters.page} of {totalPages}
        </span>
        <button
          type="button"
          className={adminOutline}
          disabled={filters.page * 20 >= data.count}
          onClick={() =>
            void navigate({ to: ".", search: (prev) => ({ ...prev, page: filters.page + 1 }) })
          }
        >
          Next page
        </button>
      </div>

      <AlertDialog
        open={approveDialogOpen}
        onOpenChange={(open) => {
          if (!open && !approveAllMutation.isPending) setApproveDialogOpen(false);
        }}
      >
        <AlertDialogContent className="rounded-2xl border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Approve all {data.count.toLocaleString("en-US")} pending{" "}
              {data.count === 1 ? "submission" : "submissions"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Every submitted track with confirmed rights, license name &amp; description, original
              audio, and duration &gt; 0 seconds will be published live immediately. Incomplete
              submissions are skipped and reported.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div>
            <label htmlFor="bulk-review-notes" className="mb-1.5 block text-xs font-medium">
              Reviewer note for all approved tracks (optional)
            </label>
            <textarea
              id="bulk-review-notes"
              rows={3}
              maxLength={2000}
              value={bulkNotes}
              onChange={(e) => setBulkNotes(e.target.value)}
              placeholder="Approved for WaveLibrary public catalog."
              className={`${adminInput} h-auto py-2.5`}
            />
          </div>

          {approveAllMutation.error && (
            <AlertBanner tone="error">{errorText(approveAllMutation.error)}</AlertBanner>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={approveAllMutation.isPending} className="rounded-full">
              Cancel
            </AlertDialogCancel>
            <button
              type="button"
              disabled={approveAllMutation.isPending}
              onClick={() => approveAllMutation.mutate({ data: { review_notes: bulkNotes } })}
              className={adminButton}
            >
              <CheckCheck className="size-4" aria-hidden="true" />
              {approveAllMutation.isPending ? "Approving…" : "Approve & Publish All"}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
