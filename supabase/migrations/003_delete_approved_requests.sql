create or replace function public.set_request_decision(
  p_request_id uuid,
  p_status text,
  p_manager_name text
)
returns public.requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed_request public.requests;
begin
  if p_status not in ('pending', 'approved', 'rejected', 'deleted') then
    raise exception 'Invalid request status';
  end if;

  if p_manager_name not in ('ליאת בן חמו', 'רעות צדקני') then
    raise exception 'Invalid manager';
  end if;

  if p_status = 'deleted' then
    delete from public.requests
    where id = p_request_id and status = 'approved'
    returning * into changed_request;

    if not found then
      raise exception 'Approved request not found' using errcode = 'P0002';
    end if;

    return changed_request;
  end if;

  update public.requests
  set status = p_status,
      manager_name = case when p_status = 'pending' then null else p_manager_name end,
      decided_at = case when p_status = 'pending' then null else now() end
  where id = p_request_id
  returning * into changed_request;

  if not found then
    raise exception 'Request not found';
  end if;

  if p_status = 'approved' then
    insert into public.approved_exits (request_id, teacher, exit_date)
    values (changed_request.id, changed_request.teacher, changed_request.exit_date)
    on conflict (request_id) do update
      set teacher = excluded.teacher, exit_date = excluded.exit_date;
  else
    delete from public.approved_exits where request_id = p_request_id;
  end if;

  return changed_request;
end;
$$;

