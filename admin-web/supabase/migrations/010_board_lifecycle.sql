alter table boards
add column if not exists is_deleted boolean not null default false;

create index if not exists boards_active_last_seen_idx
on boards(is_deleted, last_seen desc);

create or replace function public.retire_notice_board(target_board_id text)
returns table (board_id text, name text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if target_board_id = 'main-board' then
    raise exception 'The default main-board screen cannot be deleted.';
  end if;

  perform 1
  from public.boards b
  where b.board_id = target_board_id
    and b.is_deleted = false
  for update;

  if not found then
    return;
  end if;

  update public.managed_iot_devices d
  set board_id = null,
      updated_at = now()
  where d.board_id = target_board_id;

  update public.boards b
  set is_deleted = true,
      status = 'offline',
      updated_at = now()
  where b.board_id = target_board_id;

  return query
  select b.board_id, b.name
  from public.boards b
  where b.board_id = target_board_id;
end;
$$;

revoke all on function public.retire_notice_board(text) from public, anon, authenticated;
grant execute on function public.retire_notice_board(text) to service_role;
