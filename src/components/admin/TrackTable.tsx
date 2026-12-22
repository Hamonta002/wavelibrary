import { Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogHeader,
} from "@/components/ui/alert-dialog";
import { deleteTrack, reviewTrack } from "@/lib/admin.functions";
import type { AdminTrack } from "@/lib/admin-schema";
import {
  AlertBanner,
  Cover,
  SourceBadge,
  StatusBadge,
  adminButton,
  adminDanger,
  adminInput,
  errorText,
} from "./admin-ui";

export function TrackTable({ tracks }: { tracks: AdminTrack[] }) {
  const [selected, setSelected] = useState<AdminTrack | null>(null);
  const [reviewing, setReviewing] = useState<{
    track: AdminTrack;
    decision: "approve" | "reject";
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [notice, setNotice] = useState<{ tone: "success" | "warning"; text: string } | null>(null);
  const queryClient = useQueryClient();
  const router = useRouter();
  const remove = useServerFn(deleteTrack);
  const review = useServerFn(reviewTrack);

  const reviewMutation = useMutation({
    mutationFn: review,
    onSuccess: async (result) => {
      setReviewing(null);
      setReviewNotes("");
      setNotice({
        tone: "success",
        text:
          result.status === "published"
            ? "Submission approved and published to the live library."
            : "Submission rejected with review notes.",
      });
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      await queryClient.invalidateQueries({ queryKey: ["catalogue"] });
      await router.invalidate();
    },
  });

  const mutation = useMutation({
    mutationFn: remove,
    onSuccess: async (result) => {
      setSelected(null);
      setNotice(
        result.warning
          ? { tone: "warning", text: result.warning }
          : { tone: "success", text: "Track and its stored files were deleted permanently." }
      );
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      await queryClient.invalidateQueries({ queryKey: ["catalogue"] });
      await router.invalidate();
    },
  });

  return (
    <>
      {notice && (
        <AlertBanner tone={notice.tone} className="mb-4">
          {notice.text}
        </AlertBanner>
      )}

      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-card/30">
        <table className="w-full min-w-[1040px] text-left text-xs">
          <caption className="sr-only">Music library management</caption>
          <thead className="border-b border-border bg-secondary/50 text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th scope="col" className="w-16 whitespace-nowrap px-4 py-3.5 font-medium">
                Cover
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3.5 font-medium">
                Track title
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3.5 font-medium">
                Artist
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3.5 font-medium">
                Genre
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3.5 font-medium">
                AI Status
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3.5 font-medium">
                Status
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right font-medium">
                Plays
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right font-medium">
                Downloads
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3.5 font-medium">
                Uploaded
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right font-medium">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {tracks.map((track) => (
              <tr
                key={track.id}
                className="transition-colors hover:bg-secondary/35"
              >
                <td className="px-4 py-3.5">
                  <Cover url={track.coverUrl} title={track.title} size="md" />
                </td>
                <td className="max-w-[210px] px-4 py-3.5">
                  <Link
                    to="/admin/tracks/$id/edit"
                    params={{ id: track.id }}
                    className="block truncate text-sm font-medium text-foreground transition-colors hover:text-primary"
                    title={track.title}
                  >
                    {track.title}
                  </Link>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    /{track.slug}
                  </p>
                </td>
                <td className="max-w-[150px] truncate px-4 py-3.5 text-foreground/90" title={track.artist_name}>
                  {track.artist_name}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">
                  {track.genre}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <SourceBadge
                    isAiGenerated={track.is_ai_generated}
                    source={track.content_source}
                  />
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <StatusBadge status={track.status} />
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-foreground/90">
                  {track.play_count.toLocaleString("en-US")}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-foreground/90">
                  {track.download_count.toLocaleString("en-US")}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">
                  {new Date(track.created_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                    timeZone: "UTC",
                  })}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <div className="flex items-center justify-end gap-1.5">
                    {track.status === "submitted" && (
                      <>
                        <button
                          type="button"
                          aria-label={`Approve ${track.title}`}
                          onClick={() => {
                            reviewMutation.reset();
                            setReviewNotes("");
                            setReviewing({ track, decision: "approve" });
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20"
                        >
                          <Check className="size-3.5" aria-hidden="true" />
                          Approve
                        </button>
                        <button
                          type="button"
                          aria-label={`Reject ${track.title}`}
                          onClick={() => {
                            reviewMutation.reset();
                            setReviewNotes("");
                            setReviewing({ track, decision: "reject" });
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/20"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                          Reject
                        </button>
                      </>
                    )}
                    <Link
                      to="/admin/tracks/$id/edit"
                      params={{ id: track.id }}
                      aria-label={`Edit ${track.title}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-secondary hover:text-primary"
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                      Edit
                    </Link>
                    <button
                      type="button"
                      aria-label={`Delete ${track.title}`}
                      onClick={() => {
                        setSelected(track);
                        mutation.reset();
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AlertDialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setSelected(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{selected?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the track and its stored cover image, preview audio, and
              original download file from Supabase. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {selected && (
            <div className="flex items-center gap-3 rounded-xl border border-border bg-background/70 p-3">
              <Cover url={selected.coverUrl} title={selected.title} size="md" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{selected.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {selected.artist_name} · {selected.genre} · {selected.status}
                </p>
              </div>
            </div>
          )}

          {mutation.error && (
            <AlertBanner tone="error">{errorText(mutation.error)}</AlertBanner>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={mutation.isPending} className="rounded-full">
              Cancel
            </AlertDialogCancel>
            <button
              type="button"
              disabled={mutation.isPending}
              onClick={() => {
                if (selected) mutation.mutate({ data: { id: selected.id } });
              }}
              className={adminDanger}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {mutation.isPending ? "Deleting…" : "Delete permanently"}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(reviewing)}
        onOpenChange={(open) => {
          if (!open && !reviewMutation.isPending) setReviewing(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {reviewing?.decision === "approve"
                ? `Approve “${reviewing.track.title}”?`
                : `Reject “${reviewing?.track.title}”?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {reviewing?.decision === "approve"
                ? "Approving publishes this submission to the public WaveLibrary catalog (requires confirmed rights, license terms, original audio, and duration > 0)."
                : "Leave optional feedback explaining what the musician should update before resubmitting."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div>
            <label htmlFor="review-notes" className="mb-1.5 block text-xs font-medium">
              Review notes (optional)
            </label>
            <textarea
              id="review-notes"
              rows={3}
              maxLength={2000}
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder={
                reviewing?.decision === "approve"
                  ? "Looks great—approved for public library."
                  : "Please attach an MP3 preview or clarify the license summary."
              }
              className={`${adminInput} h-auto py-2.5`}
            />
          </div>

          {reviewMutation.error && (
            <AlertBanner tone="error">{errorText(reviewMutation.error)}</AlertBanner>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={reviewMutation.isPending} className="rounded-full">
              Cancel
            </AlertDialogCancel>
            <button
              type="button"
              disabled={reviewMutation.isPending}
              onClick={() => {
                if (reviewing) {
                  reviewMutation.mutate({
                    data: {
                      id: reviewing.track.id,
                      decision: reviewing.decision,
                      review_notes: reviewNotes,
                    },
                  });
                }
              }}
              className={reviewing?.decision === "approve" ? adminButton : adminDanger}
            >
              {reviewMutation.isPending
                ? "Saving…"
                : reviewing?.decision === "approve"
                  ? "Approve & Publish"
                  : "Reject Submission"}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
