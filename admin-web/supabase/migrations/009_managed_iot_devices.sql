create table if not exists managed_iot_devices (
  device_id text primary key,
  name text not null,
  board_id text references boards(board_id) on delete set null,
  device_key_hash text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists managed_iot_devices_board_id_idx
on managed_iot_devices(board_id);

alter table managed_iot_devices enable row level security;

grant all on table public.managed_iot_devices to service_role;
