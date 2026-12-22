-- Allow trusted server-side service_role (and the SECURITY DEFINER record_track_event RPC)
-- to update public.tracks without tripping the musician submission guard trigger.
-- Anon and non-admin authenticated callers remain strictly restricted.
create or replace function public.tracks_enforce_submission_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    ''
  );
begin
  -- Administrators and trusted service_role requests bypass musician restrictions.
  if public.is_admin() or v_role = 'service_role' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'submitted') then
      raise exception 'Only administrators may publish or archive tracks.' using errcode = '42501';
    end if;
    new.submitted_by := auth.uid();
    new.created_by := auth.uid();
    new.featured := false;
    new.play_count := 0;
    new.download_count := 0;
    new.published_at := null;
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.review_notes := null;
    return new;
  end if;

  -- UPDATE
  if old.submitted_by is distinct from auth.uid() then
    raise exception 'You can only edit your own submitted tracks.' using errcode = '42501';
  end if;
  if old.status not in ('draft', 'submitted', 'rejected') then
    raise exception 'Published or archived tracks can only be modified by an administrator.' using errcode = '42501';
  end if;
  if new.status not in ('draft', 'submitted', 'rejected') then
    raise exception 'Only administrators may publish or archive tracks.' using errcode = '42501';
  end if;

  -- Preserve protected admin/system columns.
  new.submitted_by := old.submitted_by;
  new.created_by := old.created_by;
  new.featured := old.featured;
  new.play_count := old.play_count;
  new.download_count := old.download_count;
  new.published_at := old.published_at;
  new.reviewed_by := old.reviewed_by;
  new.reviewed_at := old.reviewed_at;
  new.review_notes := old.review_notes;
  return new;
end;
$$;
