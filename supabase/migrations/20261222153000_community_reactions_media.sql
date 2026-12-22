-- WaveLibrary Community Hub upgrade migration (managed outside Lovable).
-- Run this in Supabase Dashboard -> SQL Editor if you already applied
-- `20261222150000_community_hub.sql`.
-- Adds: optional title, no fixed text length caps, photo uploads (`community-media` bucket),
-- and extra emoji reactions on both posts and comments.

-- ---------------------------------------------------------------------------
-- 1. Relax title & body constraints on posts and comments + add image_path
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select conname
    from pg_constraint
    where conrelid = 'public.community_posts'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) ilike '%title%'
        or pg_get_constraintdef(oid) ilike '%body%'
        or pg_get_constraintdef(oid) ilike '%image_path%'
      )
  loop
    execute format('alter table public.community_posts drop constraint if exists %I', r.conname);
  end loop;
end $$;

alter table public.community_posts
  alter column title set default '',
  alter column body set default '',
  add column if not exists image_path text;

alter table public.community_posts
  add constraint community_posts_non_empty check (
    char_length(trim(title)) > 0
    or char_length(trim(body)) > 0
    or image_path is not null
    or track_id is not null
  );

do $$
declare
  r record;
begin
  for r in
    select conname
    from pg_constraint
    where conrelid = 'public.community_comments'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%body%'
  loop
    execute format('alter table public.community_comments drop constraint if exists %I', r.conname);
  end loop;
end $$;

alter table public.community_comments
  add constraint community_comments_non_empty check (char_length(trim(body)) > 0);

-- Update post trigger to validate image_path folder ownership for non-admins.
create or replace function public.community_posts_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin boolean := coalesce(public.is_admin(), false);
begin
  -- Allow trusted internal counter-sync triggers (comments_count / likes_count)
  -- to update aggregate counters on another user's post without running ownership checks.
  if tg_op = 'UPDATE'
     and pg_trigger_depth() > 1
     and new.author_id = old.author_id
     and new.title is not distinct from old.title
     and new.body is not distinct from old.body
     and new.image_path is not distinct from old.image_path
     and new.track_id is not distinct from old.track_id
     and new.pinned = old.pinned
     and new.request_status is not distinct from old.request_status
  then
    return new;
  end if;

  new.updated_at := now();
  new.title := coalesce(new.title, '');
  new.body := coalesce(new.body, '');

  -- Validate track_id only on insert or when changed by a non-admin.
  if new.track_id is not null
     and not v_admin
     and (tg_op = 'INSERT' or new.track_id is distinct from old.track_id)
  then
    if not exists (
      select 1 from public.tracks t
      where t.id = new.track_id
        and t.status = 'published'
        and t.rights_confirmed = true
    ) then
      raise exception 'Only published, rights-confirmed tracks can be attached to community posts.'
        using errcode = '42501';
    end if;
  end if;

  -- Validate image_path folder ownership only on insert or when changed by a non-admin.
  if new.image_path is not null
     and not v_admin
     and (tg_op = 'INSERT' or new.image_path is distinct from old.image_path)
  then
    if new.image_path like '%..%' or new.image_path not like (auth.uid()::text || '/%') then
      raise exception 'You can only attach photos uploaded to your own folder.'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' then
    new.author_id := auth.uid();
    new.likes_count := 0;
    new.comments_count := 0;
    if not v_admin then
      new.pinned := false;
    end if;
    if new.category = 'request' then
      new.request_status := coalesce(new.request_status, 'open');
    else
      new.request_status := null;
    end if;
    return new;
  end if;

  -- UPDATE: preserve protected columns.
  new.author_id := old.author_id;
  new.likes_count := old.likes_count;
  new.comments_count := old.comments_count;
  if not v_admin then
    new.pinned := old.pinned;
  end if;
  if new.category = 'request' then
    new.request_status := coalesce(new.request_status, old.request_status, 'open');
  else
    new.request_status := null;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Storage bucket & RLS policies for community photos
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'community-media',
  'community-media',
  true,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public reads community media" on storage.objects;
create policy "Public reads community media" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'community-media');

drop policy if exists "Users upload own community media" on storage.objects;
create policy "Users upload own community media" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'community-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users update own community media" on storage.objects;
create policy "Users update own community media" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'community-media'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select public.is_admin())
    )
  );

drop policy if exists "Users delete own community media" on storage.objects;
create policy "Users delete own community media" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'community-media'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select public.is_admin())
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Post & Comment Emoji Reactions (owner-only membership, public counts RPC)
-- ---------------------------------------------------------------------------
create table if not exists public.community_post_reactions (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null check (reaction in ('like', 'love', 'fire', 'clap', 'haha', 'wow')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists community_post_reactions_post_idx
  on public.community_post_reactions (post_id);

grant select, insert, update, delete on public.community_post_reactions to authenticated;
grant all on public.community_post_reactions to service_role;
alter table public.community_post_reactions enable row level security;

drop policy if exists "Users read own post reactions" on public.community_post_reactions;
create policy "Users read own post reactions" on public.community_post_reactions
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Users react to posts as themselves" on public.community_post_reactions;
create policy "Users react to posts as themselves" on public.community_post_reactions
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users update own post reactions" on public.community_post_reactions;
create policy "Users update own post reactions" on public.community_post_reactions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users remove own post reactions" on public.community_post_reactions;
create policy "Users remove own post reactions" on public.community_post_reactions
  for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.get_community_post_reaction_counts(p_post_ids uuid[])
returns table (post_id uuid, reaction text, count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select r.post_id, r.reaction, count(*)::bigint as count
  from public.community_post_reactions r
  where r.post_id = any(p_post_ids)
  group by r.post_id, r.reaction;
$$;

grant execute on function public.get_community_post_reaction_counts(uuid[]) to anon, authenticated;

create table if not exists public.community_comment_reactions (
  comment_id uuid not null references public.community_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null check (reaction in ('like', 'love', 'fire', 'clap', 'haha', 'wow')),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index if not exists community_comment_reactions_comment_idx
  on public.community_comment_reactions (comment_id);

grant select, insert, update, delete on public.community_comment_reactions to authenticated;
grant all on public.community_comment_reactions to service_role;
alter table public.community_comment_reactions enable row level security;

drop policy if exists "Users read own comment reactions" on public.community_comment_reactions;
create policy "Users read own comment reactions" on public.community_comment_reactions
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Users react to comments as themselves" on public.community_comment_reactions;
create policy "Users react to comments as themselves" on public.community_comment_reactions
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users update own comment reactions" on public.community_comment_reactions;
create policy "Users update own comment reactions" on public.community_comment_reactions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users remove own comment reactions" on public.community_comment_reactions;
create policy "Users remove own comment reactions" on public.community_comment_reactions
  for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.get_community_comment_reaction_counts(p_comment_ids uuid[])
returns table (comment_id uuid, reaction text, count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select r.comment_id, r.reaction, count(*)::bigint as count
  from public.community_comment_reactions r
  where r.comment_id = any(p_comment_ids)
  group by r.comment_id, r.reaction;
$$;

grant execute on function public.get_community_comment_reaction_counts(uuid[]) to anon, authenticated;
