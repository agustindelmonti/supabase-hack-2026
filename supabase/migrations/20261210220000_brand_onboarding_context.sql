-- Brand onboarding context: feeds every generation prompt.
-- Existing RLS on brands ("owner all") already scopes these columns to the owner.
alter table public.brands
  add column industry text check (char_length(industry) <= 80),
  add column audience text check (char_length(audience) <= 300),
  add column personality text[] not null default '{}' check (cardinality(personality) <= 5),
  add column colors text check (char_length(colors) <= 200),
  add column avoid text check (char_length(avoid) <= 300);
