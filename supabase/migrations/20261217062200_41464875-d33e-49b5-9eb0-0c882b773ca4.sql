revoke execute on function public.has_role(uuid, public.app_role) from authenticated;

drop policy "Users can see their own roles" on public.user_roles;
drop policy "Admins can see all roles" on public.user_roles;
create policy "Users see their own roles, admins see all" on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy "Anyone can read published tracks" on public.tracks;
drop policy "Admins can read all tracks" on public.tracks;
create policy "Visitors can read published tracks" on public.tracks
  for select to anon using (status = 'published');
create policy "Signed-in users read published tracks, admins read all" on public.tracks
  for select to authenticated
  using (status = 'published' or (select public.is_admin()));