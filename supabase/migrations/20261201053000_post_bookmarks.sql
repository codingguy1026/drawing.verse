-- Account-scoped bookmarks. Apply before enabling server-backed clients.
begin;

create table public.post_bookmarks (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  post_id bigint not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create index post_bookmarks_user_created_idx
  on public.post_bookmarks (user_id, created_at desc, post_id);
create index post_bookmarks_post_idx on public.post_bookmarks (post_id);

alter table public.post_bookmarks enable row level security;
revoke all on public.post_bookmarks from public, anon, authenticated;
grant select, delete on public.post_bookmarks to authenticated;
grant insert (post_id) on public.post_bookmarks to authenticated;

create policy "Read own bookmarks" on public.post_bookmarks
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Save visible posts" on public.post_bookmarks
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.posts p where p.id = post_bookmarks.post_id)
  );

create policy "Delete own bookmarks" on public.post_bookmarks
  for delete to authenticated using ((select auth.uid()) = user_id);

commit;
