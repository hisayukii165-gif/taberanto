-- たべらんと：Supabase の初期設定
-- Supabase の「SQL Editor」にこのファイルの中身を全部貼り付けて「Run」を押してください。
-- 何度実行しても大丈夫なように書いてあります。

-- 1) 食事の記録
create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dish text not null default '',
  kcal integer not null default 0,
  eaten_at text,              -- 例 2026-12-14T12:30（端末の現地時刻）
  shop text not null default '',
  place text not null default '',
  comment text not null default '',
  lat double precision,
  lng double precision,
  breakdown jsonb not null default '[]'::jsonb,
  memo text not null default '',
  photo_path text,
  created_at timestamptz not null default now()
);
create index if not exists meals_user_eaten on public.meals (user_id, eaten_at desc);

alter table public.meals enable row level security;
drop policy if exists "meals: own rows" on public.meals;
create policy "meals: own rows" on public.meals
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 2) AI の使いすぎ防止用（1回ごとに1行）
create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_user_time on public.ai_usage (user_id, created_at desc);
alter table public.ai_usage enable row level security;
drop policy if exists "ai_usage: read own" on public.ai_usage;
create policy "ai_usage: read own" on public.ai_usage for select to authenticated using (auth.uid() = user_id);
drop policy if exists "ai_usage: add own" on public.ai_usage;
create policy "ai_usage: add own" on public.ai_usage for insert to authenticated with check (auth.uid() = user_id);

-- 3) アプリ（ログイン中の人）からテーブルを使えるようにする
--    2026年以降の新しい Supabase プロジェクトでは、新しいテーブルは自動で公開されないため明示的に許可する。
--    読み書きできるのは上の行レベルセキュリティで「本人の行」だけ。
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.meals to authenticated;
grant select, insert on public.ai_usage to authenticated;
notify pgrst, 'reload schema';

-- 4) 写真の置き場（非公開。本人だけが見られる）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "photos: read own" on storage.objects;
create policy "photos: read own" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos: add own" on storage.objects;
create policy "photos: add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos: update own" on storage.objects;
create policy "photos: update own" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos: delete own" on storage.objects;
create policy "photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
