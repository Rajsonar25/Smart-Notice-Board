create extension if not exists "pgcrypto";

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'teacher')),
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists notices (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text,
  notice_type text not null default 'text' check (notice_type in ('text', 'image')),
  image_url text,
  is_active boolean not null default true,
  start_at timestamptz,
  end_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists alerts (
  id uuid primary key default gen_random_uuid(),
  alert_type text not null check (alert_type in ('fire', 'manual')),
  message text not null,
  source_device_id text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id),
  resolved_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists fire_logs (
  id uuid primary key default gen_random_uuid(),
  device_id text not null,
  sensor_value numeric,
  status text not null default 'detected',
  raw_payload jsonb,
  detected_at timestamptz not null default now()
);

alter table profiles enable row level security;
alter table notices enable row level security;
alter table alerts enable row level security;
alter table fire_logs enable row level security;

create policy "Profiles read for authenticated users"
on profiles for select
to authenticated
using (true);

create policy "Profiles update own"
on profiles for update
to authenticated
using (auth.uid() = id);

create policy "Notices read for authenticated users"
on notices for select
to authenticated
using (true);

create policy "Notices write for authenticated users"
on notices for all
to authenticated
using (true)
with check (true);

create policy "Alerts read for authenticated users"
on alerts for select
to authenticated
using (true);

create policy "Alerts write for authenticated users"
on alerts for all
to authenticated
using (true)
with check (true);

create policy "Fire logs read for authenticated users"
on fire_logs for select
to authenticated
using (true);

create policy "Fire logs insert for service role"
on fire_logs for insert
to authenticated
with check (true);
