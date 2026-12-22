import type { ReactNode } from "react";
import { EmptyState } from "@/components/common/EmptyState";
import type { Track } from "@/lib/types";
import { MusicCard } from "./MusicCard";

export function MusicGrid({
  tracks,
  priorityCount = 0,
  emptyTitle = "No tracks found",
  emptyDescription = "Try a different search or explore another music category.",
  emptyAction,
}: {
  tracks: Track[];
  priorityCount?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
}) {
  if (tracks.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }
  return (
    <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
      {tracks.map((t, i) => (
        <MusicCard key={t.id} track={t} priority={i < priorityCount} queue={tracks} />
      ))}
    </div>
  );
}
