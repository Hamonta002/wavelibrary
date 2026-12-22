import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { TrackFilters } from "./filter-tracks";
import { buildCategories, resolveTracks } from "./track-mapping";
import { getPublishedTracks, searchTracks } from "./tracks.functions";

export const catalogueQuery = queryOptions({
  queryKey: ["catalogue"],
  queryFn: () => getPublishedTracks(),
  staleTime: 60_000,
});

export const searchCatalogueQuery = (filters: TrackFilters) =>
  queryOptions({
    queryKey: ["catalogue", "search", filters],
    queryFn: () => searchTracks({ data: filters }),
    staleTime: 30_000,
  });

/** Route loader: live published and rights-confirmed tracks and categories. */
export async function loadCatalogue(queryClient: QueryClient) {
  const tracks = resolveTracks(await queryClient.ensureQueryData(catalogueQuery));
  return { tracks, categories: buildCategories(tracks) };
}

/** Route loader for /music: runs real Supabase search/filters alongside live category counts. */
export async function searchCatalogue(queryClient: QueryClient, filters: TrackFilters) {
  const [allTracks, results] = await Promise.all([
    queryClient.ensureQueryData(catalogueQuery),
    queryClient.ensureQueryData(searchCatalogueQuery(filters)),
  ]);
  const live = resolveTracks(allTracks);
  return {
    tracks: live,
    results: resolveTracks(results),
    categories: buildCategories(live),
  };
}
