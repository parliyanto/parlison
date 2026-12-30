-- Run once in the Supabase SQL editor if the table does not exist yet.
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
