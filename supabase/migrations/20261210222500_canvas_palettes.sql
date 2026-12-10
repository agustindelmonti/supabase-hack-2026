-- Palettes live on the moodboard as canvas items with lineage (iterated from another palette or extracted from an image)
alter type public.canvas_item_kind add value if not exists 'palette';
alter table public.canvas_items
  add column data jsonb,
  add column parent_id uuid references public.canvas_items (id) on delete set null,
  add column source_image_id uuid references public.images (id) on delete set null;
