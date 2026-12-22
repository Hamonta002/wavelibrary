-- WaveLibrary Community Hub fix migration (managed outside Lovable).
-- Run this in Supabase Dashboard -> SQL Editor.
-- Fixes:
--   1. Replies/likes failing with "You can only attach photos uploaded to your own folder"
--      and silently failing to increment likes_count / comments_count.
--   2. Limits emoji reactions to 1 active reaction per user per post / per comment
--      (clicking a different emoji switches your reaction instead of stacking).

-- ---------------------------------------------------------------------------
-- 1. Fix community_posts_before_write trigger
-- ---------------------------------------------------------------------------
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

  -- Direct client UPDATE: preserve protected columns.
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

-- Recompute accurate counts for any posts affected before this fix.
alter table public.community_posts disable trigger community_posts_before_write;
update public.community_posts p
set
  comments_count = coalesce((
    select count(*)::integer from public.community_comments c where c.post_id = p.id
  ), 0),
  likes_count = coalesce((
    select count(*)::integer from public.community_post_likes l where l.post_id = p.id
  ), 0);
alter table public.community_posts enable trigger community_posts_before_write;

-- ---------------------------------------------------------------------------
-- 2. Enforce 1 reaction per user per post
-- ---------------------------------------------------------------------------
delete from public.community_post_reactions a
using public.community_post_reactions b
where a.post_id = b.post_id
  and a.user_id = b.user_id
  and (
    a.created_at < b.created_at
    or (a.created_at = b.created_at and a.ctid < b.ctid)
  );

alter table public.community_post_reactions
  drop constraint if exists community_post_reactions_pkey;

alter table public.community_post_reactions
  add primary key (post_id, user_id);

grant select, insert, update, delete on public.community_post_reactions to authenticated;

drop policy if exists "Users update own post reactions" on public.community_post_reactions;
create policy "Users update own post reactions" on public.community_post_reactions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 3. Enforce 1 reaction per user per comment
-- ---------------------------------------------------------------------------
delete from public.community_comment_reactions a
using public.community_comment_reactions b
where a.comment_id = b.comment_id
  and a.user_id = b.user_id
  and (
    a.created_at < b.created_at
    or (a.created_at = b.created_at and a.ctid < b.ctid)
  );

alter table public.community_comment_reactions
  drop constraint if exists community_comment_reactions_pkey;

alter table public.community_comment_reactions
  add primary key (comment_id, user_id);

grant select, insert, update, delete on public.community_comment_reactions to authenticated;

drop policy if exists "Users update own comment reactions" on public.community_comment_reactions;
create policy "Users update own comment reactions" on public.community_comment_reactions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
