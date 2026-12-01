-- 0090 · Likes on contest and initiative stories (post stories use the post's own likes).
create table if not exists story_likes (
  item_kind text not null check (item_kind in ('contest', 'activity')),
  item_id uuid not null,
  user_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  school_id uuid not null default my_school() references schools(id),
  created_at timestamptz not null default now(),
  primary key (item_kind, item_id, user_id)
);
alter table story_likes enable row level security;
create policy sl_read on story_likes for select using (school_id = my_school());
create policy sl_insert on story_likes for insert with check (user_id = auth.uid() and school_id = my_school());
create policy sl_remove on story_likes for delete using (user_id = auth.uid());
