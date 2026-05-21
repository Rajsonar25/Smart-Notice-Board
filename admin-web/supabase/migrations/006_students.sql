create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  year int not null check (year in (2, 3, 4)),
  mobile text not null,
  created_at timestamptz not null default now()
);

alter table students disable row level security;

grant all on students to authenticated;
grant all on students to anon;
