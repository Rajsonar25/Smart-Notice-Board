create table if not exists iot_device_status (
  device_id text primary key,
  last_sensor_value numeric,
  last_seen_at timestamptz not null default now(),
  last_fire_at timestamptz,
  last_payload jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists iot_device_status_last_seen_idx on iot_device_status(last_seen_at desc);
