-- Types
create type public.app_role as enum ('admin');
create type public.content_source as enum ('original', 'ai_generated', 'licensed');
create type public.track_status as enum ('draft', 'published', 'archived');

-- Roles
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and public.has_role(auth.uid(), 'admin')
$$;

revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- No insert/update/delete policy on user_roles: roles can only be granted from the database itself.
create policy "Users can see their own roles" on public.user_roles
  for select to authenticated using (user_id = auth.uid());
create policy "Admins can see all roles" on public.user_roles
  for select to authenticated using (public.is_admin());

-- Tracks
create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  artist_name text not null,
  description text not null default '',
  genre text not null,
  mood text,
  instruments text[] not null default '{}',
  tags text[] not null default '{}',
  cover_image_path text,
  preview_audio_path text,
  original_audio_path text,
  duration_seconds integer not null default 0,
  content_source public.content_source not null default 'original',
  is_ai_generated boolean not null default false,
  ai_generator text,
  license_name text not null default 'WaveLibrary Free License',
  license_summary text,
  commercial_use_allowed boolean not null default true,
  attribution_required boolean not null default false,
  rights_confirmed boolean not null default false,
  status public.track_status not null default 'draft',
  featured boolean not null default false,
  play_count bigint not null default 0,
  download_count bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  created_by uuid default auth.uid()
);
create index tracks_status_published_at_idx on public.tracks (status, published_at desc);
create index tracks_genre_idx on public.tracks (genre);
create index tracks_created_by_idx on public.tracks (created_by);

grant select on public.tracks to anon;
grant select, insert, update, delete on public.tracks to authenticated;
grant all on public.tracks to service_role;
alter table public.tracks enable row level security;

create policy "Anyone can read published tracks" on public.tracks
  for select to anon, authenticated using (status = 'published');
create policy "Admins can read all tracks" on public.tracks
  for select to authenticated using (public.is_admin());
create policy "Admins can create tracks" on public.tracks
  for insert to authenticated with check (public.is_admin());
create policy "Admins can update tracks" on public.tracks
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins can delete tracks" on public.tracks
  for delete to authenticated using (public.is_admin());

create or replace function public.tracks_before_write()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  if new.content_source = 'ai_generated' then
    new.is_ai_generated := true;
  end if;
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;
create trigger tracks_before_write before insert or update on public.tracks
  for each row execute function public.tracks_before_write();

-- Private rights verification notes (admins only, never public)
create table public.track_rights_notes (
  track_id uuid primary key references public.tracks(id) on delete cascade,
  notes text not null default '',
  verified_by uuid,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.track_rights_notes to authenticated;
grant all on public.track_rights_notes to service_role;
alter table public.track_rights_notes enable row level security;
create policy "Admins manage rights notes" on public.track_rights_notes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end; $$;
create trigger track_rights_notes_touch before update on public.track_rights_notes
  for each row execute function public.touch_updated_at();

-- Play / download counters, callable only by the server
create or replace function public.record_track_event(_track_id uuid, _kind text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if _kind = 'play' then
    update public.tracks set play_count = play_count + 1 where id = _track_id and status = 'published';
  elsif _kind = 'download' then
    update public.tracks set download_count = download_count + 1 where id = _track_id and status = 'published';
  end if;
end;
$$;
revoke execute on function public.record_track_event(uuid, text) from public, anon, authenticated;
grant execute on function public.record_track_event(uuid, text) to service_role;

-- Storage: only administrators can upload, replace, list or delete files in the three buckets
create policy "Admins can view track files" on storage.objects
  for select to authenticated
  using (bucket_id in ('track-covers', 'track-previews', 'track-downloads') and public.is_admin());
create policy "Admins can upload track files" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('track-covers', 'track-previews', 'track-downloads') and public.is_admin());
create policy "Admins can replace track files" on storage.objects
  for update to authenticated
  using (bucket_id in ('track-covers', 'track-previews', 'track-downloads') and public.is_admin())
  with check (bucket_id in ('track-covers', 'track-previews', 'track-downloads') and public.is_admin());
create policy "Admins can delete track files" on storage.objects
  for delete to authenticated
  using (bucket_id in ('track-covers', 'track-previews', 'track-downloads') and public.is_admin());