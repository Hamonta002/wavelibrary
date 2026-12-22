-- WaveLibrary Community Hub migration (managed outside Lovable).
-- Apply via: supabase db push
-- Or paste into Supabase Dashboard -> SQL Editor.
-- After applying, regenerate TypeScript types:
--   supabase gen types typescript --project-id vzwvrdvqridkbaeqtnwo > src/integrations/supabase/types.ts

-- ---------------------------------------------------------------------------
-- 1. Community Posts (Showcase, Track Requests, Tips & Tools, General)
-- ---------------------------------------------------------------------------
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('showcase', 'request', 'tips', 'general')),
  title text not null default '',
  body text not null default '',
  image_path text,
  track_id uuid references public.tracks(id) on delete set null,
  request_status text check (request_status is null or request_status in ('open', 'fulfilled')),
  pinned boolean not null default false,
  likes_count integer not null default 0 check (likes_count >= 0),
  comments_count integer not null default 0 check (comments_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    char_length(trim(title)) > 0
    or char_length(trim(body)) > 0
    or image_path is not null
    or track_id is not null
  )
);

create index if not exists community_posts_created_idx
  on public.community_posts (pinned desc, created_at desc);
create index if not exists community_posts_category_idx
  on public.community_posts (category, created_at desc);
create index if not exists community_posts_author_idx
  on public.community_posts (author_id);

grant select on public.community_posts to anon;
grant select, insert, update, delete on public.community_posts to authenticated;
grant all on public.community_posts to service_role;
alter table public.community_posts enable row level security;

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

drop trigger if exists community_posts_before_write on public.community_posts;
create trigger community_posts_before_write
  before insert or update on public.community_posts
  for each row execute function public.community_posts_before_write();

drop policy if exists "Anyone can read community posts" on public.community_posts;
create policy "Anyone can read community posts" on public.community_posts
  for select to anon, authenticated
  using (true);

drop policy if exists "Authenticated users create own community posts" on public.community_posts;
create policy "Authenticated users create own community posts" on public.community_posts
  for insert to authenticated
  with check (author_id = (select auth.uid()));

drop policy if exists "Authors and admins update community posts" on public.community_posts;
create policy "Authors and admins update community posts" on public.community_posts
  for update to authenticated
  using (author_id = (select auth.uid()) or (select public.is_admin()))
  with check (author_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Authors and admins delete community posts" on public.community_posts;
create policy "Authors and admins delete community posts" on public.community_posts
  for delete to authenticated
  using (author_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 2. Community Comments
-- ---------------------------------------------------------------------------
create table if not exists public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists community_comments_post_idx
  on public.community_comments (post_id, created_at asc);

grant select on public.community_comments to anon;
grant select, insert, update, delete on public.community_comments to authenticated;
grant all on public.community_comments to service_role;
alter table public.community_comments enable row level security;

create or replace function public.community_comments_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.author_id := auth.uid();
  else
    new.author_id := old.author_id;
    new.post_id := old.post_id;
  end if;
  return new;
end;
$$;

drop trigger if exists community_comments_before_write on public.community_comments;
create trigger community_comments_before_write
  before insert or update on public.community_comments
  for each row execute function public.community_comments_before_write();

create or replace function public.community_comments_sync_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.community_posts
      set comments_count = comments_count + 1
      where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.community_posts
      set comments_count = greatest(0, comments_count - 1)
      where id = old.post_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists community_comments_sync_count on public.community_comments;
create trigger community_comments_sync_count
  after insert or delete on public.community_comments
  for each row execute function public.community_comments_sync_count();

drop policy if exists "Anyone can read community comments" on public.community_comments;
create policy "Anyone can read community comments" on public.community_comments
  for select to anon, authenticated
  using (true);

drop policy if exists "Authenticated users add own comments" on public.community_comments;
create policy "Authenticated users add own comments" on public.community_comments
  for insert to authenticated
  with check (author_id = (select auth.uid()));

drop policy if exists "Authors and admins update comments" on public.community_comments;
create policy "Authors and admins update comments" on public.community_comments
  for update to authenticated
  using (author_id = (select auth.uid()) or (select public.is_admin()))
  with check (author_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Authors and admins delete comments" on public.community_comments;
create policy "Authors and admins delete comments" on public.community_comments
  for delete to authenticated
  using (author_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 3. Post Likes (private membership; public aggregate count on community_posts)
-- ---------------------------------------------------------------------------
create table if not exists public.community_post_likes (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

grant select, insert, delete on public.community_post_likes to authenticated;
grant all on public.community_post_likes to service_role;
alter table public.community_post_likes enable row level security;

create or replace function public.community_post_likes_sync_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.community_posts
      set likes_count = likes_count + 1
      where id = new.post_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.community_posts
      set likes_count = greatest(0, likes_count - 1)
      where id = old.post_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists community_post_likes_sync_count on public.community_post_likes;
create trigger community_post_likes_sync_count
  after insert or delete on public.community_post_likes
  for each row execute function public.community_post_likes_sync_count();

drop policy if exists "Users read own likes" on public.community_post_likes;
create policy "Users read own likes" on public.community_post_likes
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Users like posts as themselves" on public.community_post_likes;
create policy "Users like posts as themselves" on public.community_post_likes
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users remove own likes" on public.community_post_likes;
create policy "Users remove own likes" on public.community_post_likes
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 4. Artist Follows (private membership; public aggregate counts via RPC)
-- ---------------------------------------------------------------------------
create table if not exists public.artist_follows (
  artist_id uuid not null references auth.users(id) on delete cascade,
  follower_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (artist_id, follower_id),
  check (artist_id <> follower_id)
);

create index if not exists artist_follows_artist_idx on public.artist_follows (artist_id);
create index if not exists artist_follows_follower_idx on public.artist_follows (follower_id);

grant select, insert, delete on public.artist_follows to authenticated;
grant all on public.artist_follows to service_role;
alter table public.artist_follows enable row level security;

drop policy if exists "Users read own follows" on public.artist_follows;
create policy "Users read own follows" on public.artist_follows
  for select to authenticated
  using (follower_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Users follow artists as themselves" on public.artist_follows;
create policy "Users follow artists as themselves" on public.artist_follows
  for insert to authenticated
  with check (follower_id = (select auth.uid()) and artist_id <> (select auth.uid()));

drop policy if exists "Users unfollow artists" on public.artist_follows;
create policy "Users unfollow artists" on public.artist_follows
  for delete to authenticated
  using (follower_id = (select auth.uid()));

create or replace function public.get_artist_follower_counts()
returns table (artist_id uuid, follower_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select af.artist_id, count(*)::bigint as follower_count
  from public.artist_follows af
  group by af.artist_id;
$$;

grant execute on function public.get_artist_follower_counts() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Safe Public Author Badge Lookup (never exposes emails or private tables)
-- ---------------------------------------------------------------------------
create or replace function public.get_community_author_profiles(author_ids uuid[])
returns table (
  id uuid,
  display_name text,
  avatar_path text,
  verified boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select ap.id, ap.display_name, ap.avatar_path, ap.verified
  from public.artist_profiles ap
  where ap.id = any(author_ids);
$$;

grant execute on function public.get_community_author_profiles(uuid[]) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Community Moderation Reports (admin-only review queue)
-- ---------------------------------------------------------------------------
create table if not exists public.community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid references public.community_posts(id) on delete cascade,
  comment_id uuid references public.community_comments(id) on delete cascade,
  reason text not null check (
    reason in ('spam', 'harassment', 'copyright', 'unlicensed', 'misleading_ai', 'other')
  ),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (post_id is not null or comment_id is not null)
);

create index if not exists community_reports_status_idx
  on public.community_reports (status, created_at desc);

grant select, insert, update, delete on public.community_reports to authenticated;
grant all on public.community_reports to service_role;
alter table public.community_reports enable row level security;

create or replace function public.community_reports_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.reporter_id := auth.uid();
    new.status := 'open';
    new.resolved_by := null;
    new.resolved_at := null;
    return new;
  end if;
  if not coalesce(public.is_admin(), false) then
    raise exception 'Only administrators may update report statuses.' using errcode = '42501';
  end if;
  if new.status in ('resolved', 'dismissed') and old.status = 'open' then
    new.resolved_by := auth.uid();
    new.resolved_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists community_reports_before_write on public.community_reports;
create trigger community_reports_before_write
  before insert or update on public.community_reports
  for each row execute function public.community_reports_before_write();

drop policy if exists "Authenticated users submit reports" on public.community_reports;
create policy "Authenticated users submit reports" on public.community_reports
  for insert to authenticated
  with check (reporter_id = (select auth.uid()));

drop policy if exists "Reporters and admins read reports" on public.community_reports;
create policy "Reporters and admins read reports" on public.community_reports
  for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Admins resolve or delete reports" on public.community_reports;
create policy "Admins resolve or delete reports" on public.community_reports
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Admins delete reports" on public.community_reports;
create policy "Admins delete reports" on public.community_reports
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 7. Storage bucket & RLS policies for community photos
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
-- 8. Post & Comment Emoji Reactions (owner-only membership, public counts RPC)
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
