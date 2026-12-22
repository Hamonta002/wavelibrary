CREATE OR REPLACE FUNCTION public.admin_library_stats()
RETURNS TABLE(total_tracks bigint, published_tracks bigint, draft_tracks bigint, total_plays bigint, total_downloads bigint)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501'; END IF;
  RETURN QUERY SELECT count(*), count(*) FILTER (WHERE status = 'published'), count(*) FILTER (WHERE status = 'draft'), coalesce(sum(play_count),0)::bigint, coalesce(sum(download_count),0)::bigint FROM public.tracks;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_library_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_library_stats() TO authenticated;