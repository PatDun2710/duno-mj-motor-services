-- Uruchom ten skrypt w Supabase -> SQL Editor -> Run

create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  client text not null,
  phone text default '',
  datetime text not null,
  bay text not null default '1',
  worker text not null default 'Jarek',
  vehicle text default '',
  note text default '',
  created_at timestamptz default now()
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text unique not null,
  subscription jsonb not null,
  worker text default 'Zespół',
  updated_at timestamptz default now()
);

alter table public.visits enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "Allow all visits" on public.visits
  for all using (true) with check (true);

create policy "Allow all subscriptions" on public.push_subscriptions
  for all using (true) with check (true);
