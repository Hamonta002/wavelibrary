import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import type { z } from "zod";
import {
  getAdminOverview,
  getAdminTracks,
  getAdminTrackById,
  getPendingSubmissionsCount,
  getProfile,
  getStorageUsage,
} from "./admin.functions";
import { safeAdminFilters, type adminFiltersSchema } from "./admin-schema";

export const overviewQuery = () =>
  queryOptions({
    queryKey: ["admin", "overview"],
    queryFn: () => getAdminOverview(),
    staleTime: 0,
  });

export const adminTracksQuery = (filters: z.infer<typeof adminFiltersSchema>) => {
  const input = safeAdminFilters(filters);
  return queryOptions({
    queryKey: ["admin", "tracks", input],
    queryFn: () => getAdminTracks({ data: input }),
    staleTime: 0,
  });
};

export const adminTrackQuery = (id: string) =>
  queryOptions({
    queryKey: ["admin", "track", id],
    queryFn: async () => {
      const row = await getAdminTrackById({ data: { id } });
      if (!row) throw notFound();
      return row;
    },
    staleTime: 0,
  });

export const profileQuery = () =>
  queryOptions({
    queryKey: ["admin", "profile"],
    queryFn: () => getProfile(),
    staleTime: 0,
  });

export const pendingSubmissionsCountQuery = () =>
  queryOptions({
    queryKey: ["admin", "pending-count"],
    queryFn: () => getPendingSubmissionsCount(),
    staleTime: 15_000,
  });

export const storageUsageQuery = () =>
  queryOptions({
    queryKey: ["admin", "storage-usage"],
    queryFn: () => getStorageUsage(),
    staleTime: 30_000,
  });
