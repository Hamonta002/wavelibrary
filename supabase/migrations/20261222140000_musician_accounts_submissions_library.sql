-- WaveLibrary post-launch migration (managed outside Lovable).
-- Apply via: supabase db push
-- Or paste into Supabase Dashboard -> SQL Editor.
-- After applying, regenerate TypeScript types:
--   supabase gen types typescript --project-id vzwvrdvqridkbaeqtnwo > src/integrations/supabase/types.ts

-- ---------------------------------------------------------------------------
-- 1. Extend enums for musician role and submission workflow statuses
--    NOTE: If your SQL Editor reports "unsafe use of new value", run section 1
--    first, then run sections 2-6 in a second query.
-- ---------------------------------------------------------------------------
alter type public.app_role add value if not exists 'musician';
alter type public.track_status add value if not exists 'submitted';
alter type public.track_status add value if not exists 'rejected';

-- ---------------------------------------------------------------------------
-- 2. Add submission & review columns to public.tracks
-- ---------------------------------------------------------------------------
alter table public.tracks
  add column if not exists submitted_by uuid references auth.users(id) on delete set null,
  add column if not exists review_notes text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

create index if not exists tracks_submitted_by_status_idx
  on public.tracks (submitted_by, status);

-- ---------------------------------------------------------------------------
-- 3. Tighten public SELECT RLS policies on public.tracks
--    (Fixes QA finding: non-admins must only read published + rights-confirmed rows.)
-- ---------------------------------------------------------------------------
drop policy if exists "Visitors can read published tracks" on public.tracks;
drop policy if exists "Signed-in users read published tracks, admins read all" on public.tracks;
drop policy if exists "Visitors read published rights-confirmed tracks" on public.tracks;
drop policy if exists "Signed-in users read public or own tracks, admins read all" on public.tracks;

create policy "Visitors read published rights-confirmed tracks" on public.tracks
  for select to anon
  using (status = 'published' and rights_confirmed = true);

create policy "Signed-in users read public or own tracks, admins read all" on public.tracks
  for select to authenticated
  using (
    (status = 'published' and rights_confirmed = true)
    or submitted_by = (select auth.uid())
    or (select public.is_admin())
  );

-- Enforce strict server-side submission invariants for non-admin callers.
create or replace function public.tracks_enforce_submission_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Administrators bypass musician restrictions.
  if public.is_admin() then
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

drop trigger if exists tracks_enforce_submission_rules on public.tracks;
create trigger tracks_enforce_submission_rules
  before insert or update on public.tracks
  for each row execute function public.tracks_enforce_submission_rules();

-- Musician track write policies (admins already have full policies).
drop policy if exists "Musicians can submit draft or pending tracks" on public.tracks;
create policy "Musicians can submit draft or pending tracks" on public.tracks
  for insert to authenticated
  with check (
    submitted_by = (select auth.uid())
    and status in ('draft', 'submitted')
    and featured = false
  );

drop policy if exists "Musicians can update own unapproved tracks" on public.tracks;
create policy "Musicians can update own unapproved tracks" on public.tracks
  for update to authenticated
  using (
    submitted_by = (select auth.uid())
    and status in ('draft', 'submitted', 'rejected')
  )
  with check (
    submitted_by = (select auth.uid())
    and status in ('draft', 'submitted', 'rejected')
  );

drop policy if exists "Musicians can delete own draft or rejected tracks" on public.tracks;
create policy "Musicians can delete own draft or rejected tracks" on public.tracks
  for delete to authenticated
  using (
    submitted_by = (select auth.uid())
    and status in ('draft', 'rejected')
  );

-- ---------------------------------------------------------------------------
-- 4. Public Artist Profiles table
-- ---------------------------------------------------------------------------
create table if not exists public.artist_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  display_name text not null check (char_length(trim(display_name)) between 1 and 120),
  bio text not null default '' check (char_length(bio) <= 2000),
  avatar_path text,
  website_url text check (website_url is null or website_url ~ '^https?://'),
  social_links jsonb not null default '{}'::jsonb,
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists artist_profiles_display_name_idx
  on public.artist_profiles (lower(display_name));

grant select on public.artist_profiles to anon;
grant select, insert, update, delete on public.artist_profiles to authenticated;
grant all on public.artist_profiles to service_role;
alter table public.artist_profiles enable row level security;

create or replace function public.artist_profiles_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.verified := false;
    else
      new.verified := old.verified;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists artist_profiles_before_write on public.artist_profiles;
create trigger artist_profiles_before_write
  before insert or update on public.artist_profiles
  for each row execute function public.artist_profiles_before_write();

create policy "Public reads published or verified artist profiles" on public.artist_profiles
  for select to anon, authenticated
  using (
    verified = true
    or exists (
      select 1 from public.tracks t
      where t.submitted_by = artist_profiles.id
        and t.status = 'published'
        and t.rights_confirmed = true
    )
    or id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Users insert own artist profile" on public.artist_profiles
  for insert to authenticated
  with check (id = (select auth.uid()) and verified = false);

create policy "Users update own artist profile" on public.artist_profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Admins manage all artist profiles" on public.artist_profiles
  for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 5. Cross-device User Favorites & Playlists (owner-only RLS)
-- ---------------------------------------------------------------------------
create table if not exists public.user_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, track_id)
);

grant select, insert, delete on public.user_favorites to authenticated;
grant all on public.user_favorites to service_role;
alter table public.user_favorites enable row level security;

create policy "Users manage own favorites" on public.user_favorites
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table if not exists public.user_playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_playlists_user_idx on public.user_playlists (user_id);

grant select, insert, update, delete on public.user_playlists to authenticated;
grant all on public.user_playlists to service_role;
alter table public.user_playlists enable row level security;

create trigger user_playlists_touch before update on public.user_playlists
  for each row execute function public.touch_updated_at();

create policy "Users manage own playlists" on public.user_playlists
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table if not exists public.user_playlist_tracks (
  playlist_id uuid not null references public.user_playlists(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  position integer not null default 0,
  added_at timestamptz not null default now(),
  primary key (playlist_id, track_id)
);

grant select, insert, update, delete on public.user_playlist_tracks to authenticated;
grant all on public.user_playlist_tracks to service_role;
alter table public.user_playlist_tracks enable row level security;

create policy "Users manage tracks in own playlists" on public.user_playlist_tracks
  for all to authenticated
  using (
    exists (
      select 1 from public.user_playlists p
      where p.id = user_playlist_tracks.playlist_id
        and p.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.user_playlists p
      where p.id = user_playlist_tracks.playlist_id
        and p.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 6. Storage RLS for musician submissions & artist avatars
--    Submissions live strictly under: submissions/<user_id>/<track_id>/<file>
--    Artist avatars live under: <user_id>/<file> in bucket 'artist-avatars'
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'artist-avatars',
  'artist-avatars',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "Musicians view own submitted files" on storage.objects
  for select to authenticated
  using (
    bucket_id in ('track-covers', 'track-previews', 'track-downloads')
    and (storage.foldername(name))[1] = 'submissions'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

create policy "Musicians upload own submitted files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('track-covers', 'track-previews', 'track-downloads')
    and (storage.foldername(name))[1] = 'submissions'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

create policy "Musicians replace own submitted files" on storage.objects
  for update to authenticated
  using (
    bucket_id in ('track-covers', 'track-previews', 'track-downloads')
    and (storage.foldername(name))[1] = 'submissions'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('track-covers', 'track-previews', 'track-downloads')
    and (storage.foldername(name))[1] = 'submissions'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

create policy "Musicians delete own submitted files" on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('track-covers', 'track-previews', 'track-downloads')
    and (storage.foldername(name))[1] = 'submissions'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

create policy "Public read artist avatars" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'artist-avatars');

create policy "Users upload own artist avatar" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'artist-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users update own artist avatar" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'artist-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'artist-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users delete own artist avatar" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'artist-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
