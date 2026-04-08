-- Replace the email with your real Supabase auth user email.
-- Run this in Supabase SQL Editor after 001_init.sql.

insert into profiles (id, role, display_name)
select id, 'admin', 'System Admin'
from auth.users
where email = 'teacher@school.edu'
on conflict (id) do update
set
  role = excluded.role,
  display_name = excluded.display_name;

-- Optional check
select p.id, u.email, p.role, p.display_name
from profiles p
join auth.users u on u.id = p.id
order by p.created_at desc;
