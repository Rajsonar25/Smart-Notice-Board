create table if not exists student_profiles (
  email text primary key,
  year integer not null check (year in (2, 3, 4)),
  branch text not null,
  mobile_number text,
  push_token text,
  last_login_at timestamptz,
  created_at timestamptz not null default now()
);

alter table student_profiles
add column if not exists mobile_number text;

alter table student_profiles
add column if not exists push_token text;

create index if not exists student_profiles_mobile_number_idx
on student_profiles(mobile_number)
where mobile_number is not null;

create index if not exists student_profiles_push_token_idx
on student_profiles(push_token)
where push_token is not null;

alter table student_profiles enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'student_profiles'
      and policyname = 'Student profiles select for mobile app'
  ) then
    create policy "Student profiles select for mobile app"
    on student_profiles for select
    to anon, authenticated
    using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'student_profiles'
      and policyname = 'Student profiles insert for mobile app'
  ) then
    create policy "Student profiles insert for mobile app"
    on student_profiles for insert
    to anon, authenticated
    with check (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'student_profiles'
      and policyname = 'Student profiles update last login for mobile app'
  ) then
    create policy "Student profiles update last login for mobile app"
    on student_profiles for update
    to anon, authenticated
    using (true)
    with check (true);
  end if;
end $$;
