import { createFileRoute, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { adminTrackQuery } from "@/lib/admin-queries";
import { TrackEditor } from "@/components/admin/TrackEditor";
import {
  AdminError,
  AdminLoading,
  AdminNotFound,
  adminHead,
} from "@/components/admin/admin-ui";

export const Route = createFileRoute("/_authenticated/admin/tracks/$id/edit")({
  validateSearch: z.object({
    saved: z.string().optional(),
    warning: z.string().optional(),
  }),
  head: () => adminHead("Edit Music"),
  loader: ({ context, params }) => {
    if (!z.string().uuid().safeParse(params.id).success) throw notFound();
    return context.queryClient.ensureQueryData(adminTrackQuery(params.id));
  },
  pendingComponent: AdminLoading,
  errorComponent: AdminError,
  notFoundComponent: AdminNotFound,
  component: Page,
});

function Page() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const { data } = useSuspenseQuery(adminTrackQuery(id));
  return (
    <TrackEditor
      key={data.id}
      track={data}
      saved={search.saved}
      warning={search.warning}
    />
  );
}
