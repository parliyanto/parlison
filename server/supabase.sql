-- Run in the Supabase SQL editor. Safe to run again; it keeps your data.
create table if not exists public.json_history (
  uid text primary key,
  title text,
  description text,
  json_string text not null,
  size_bytes integer,
  created_at timestamptz not null default now()
);

-- Only the server (service role key) may reach this table.
alter table public.json_history enable row level security;

-- Remember when a JSON was last changed (shown on the My JSON page).
alter table public.json_history add column if not exists updated_at timestamptz;

create or replace function public.json_history_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create or replace trigger json_history_touch
  before update on public.json_history
  for each row execute function public.json_history_touch();
