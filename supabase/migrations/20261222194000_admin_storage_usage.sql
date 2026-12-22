-- WaveLibrary Admin Storage Usage RPC migration.
-- Run this in Supabase Dashboard -> SQL Editor (or `supabase db push`).
-- Returns per-bucket file count and byte size strictly for verified administrators.

create or replace function public.admin_storage_usage()
returns table (
  bucket_id text,
  file_count bigint,
  size_bytes bigint
)
language plpgsql
stable
security definer
set search_path = public, storage
as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;

  return query
  select
    o.bucket_id::text,
    count(*)::bigint as file_count,
    coalesce(sum(
      case
        when (o.metadata->>'size') ~ '^[0-9]+$' then (o.metadata->>'size')::bigint
        else 0
      end
    ), 0)::bigint as size_bytes
  from storage.objects o
  group by o.bucket_id
  order by size_bytes desc;
end;
$$;

revoke all on function public.admin_storage_usage() from public;
grant execute on function public.admin_storage_usage() to authenticated;
