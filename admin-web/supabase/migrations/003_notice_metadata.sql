alter table notices
add column if not exists target_years int[] not null default '{2,3,4}',
add column if not exists priority int not null default 2,
add column if not exists sender_name text;

do $$
begin
	if not exists (
		select 1
		from pg_constraint
		where conname = 'notices_priority_range'
	) then
		alter table notices
		add constraint notices_priority_range
		check (priority between 1 and 3);
	end if;
end
$$;

create index if not exists notices_priority_idx on notices(priority desc);
create index if not exists notices_end_at_idx on notices(end_at asc);
