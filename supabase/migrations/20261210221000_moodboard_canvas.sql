-- Moodboard canvas: every generation is a frame placed on the brand's canvas,
-- plus free notes and reference images. All rows scoped to auth.uid() by RLS.

alter table public.generations
  add column canvas_x double precision,
  add column canvas_y double precision;

-- Owner can remove a frame from the board (images cascade)
create policy "generations: owner delete" on public.generations
  for delete to authenticated using ((select auth.uid()) = user_id);

create type public.canvas_item_kind as enum ('note', 'reference');

create table public.canvas_items (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind public.canvas_item_kind not null,
  body text check (char_length(body) <= 2000),
  storage_path text,
  x double precision not null default 0,
  y double precision not null default 0,
  width double precision not null default 240,
  height double precision not null default 160,
  created_at timestamptz not null default now(),
  check (kind <> 'reference' or storage_path is not null)
);

create index on public.canvas_items (brand_id);

alter table public.canvas_items enable row level security;

create policy "canvas_items: owner all" on public.canvas_items
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.brands b where b.id = brand_id and b.user_id = (select auth.uid()))
  );

alter table public.canvas_items replica identity full;
alter table public.generations replica identity full;
alter table public.images replica identity full;
alter publication supabase_realtime add table public.canvas_items;
