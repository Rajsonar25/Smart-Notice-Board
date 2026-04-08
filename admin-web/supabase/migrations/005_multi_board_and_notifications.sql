create table if not exists boards (
  board_id text primary key,
  name text not null,
  location text,
  status text not null default 'offline' check (status in ('online', 'offline')),
  last_seen timestamptz,
  last_ip text,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists boards_status_idx on boards(status);
create index if not exists boards_last_seen_idx on boards(last_seen desc);

alter table notices
add column if not exists target_board_ids text[];

create index if not exists notices_target_board_ids_gin_idx on notices using gin(target_board_ids);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  message text not null,
  severity text not null default 'info',
  board_id text,
  created_at timestamptz not null default now(),
  payload jsonb,
  delivered_channels text[]
);

create index if not exists notifications_created_at_idx on notifications(created_at desc);
create index if not exists notifications_severity_idx on notifications(severity);
