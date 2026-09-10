create table if not exists admin_approval_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists admin_approval_requests_status_idx
on admin_approval_requests(status, created_at desc);

grant usage on schema public to service_role;
grant all on table public.admin_approval_requests to service_role;

alter table admin_approval_requests enable row level security;

drop policy if exists "Service role manages admin approval requests"
on admin_approval_requests;

create policy "Service role manages admin approval requests"
on admin_approval_requests for all
to service_role
using (true)
with check (true);
