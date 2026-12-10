create extension if not exists pgcrypto;

create table if not exists public.requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  teacher text not null check (char_length(teacher) between 2 and 100),
  kind text not null check (kind in (
    'מילוי מקום עח שהות',
    'מילוי מקום עח פרטני',
    'מילוי מקום עח ניהול',
    'מילוי מקום עח יעוץ',
    'איחוד 2 כיתות'
  )),
  covered text check (covered is null or char_length(covered) <= 100),
  cover_date date not null,
  cover_time text not null check (cover_time in ('שיעור 1', 'שיעור 2', 'שיעור 3', 'שיעור 4', 'שיעור 5', 'שיעור 6', 'שיעור 7')),
  exit_date date not null,
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  manager_name text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (kind = 'איחוד 2 כיתות' or covered is not null)
);

create index if not exists requests_owner_created_idx on public.requests (owner_id, created_at desc);
create index if not exists requests_status_exit_idx on public.requests (status, exit_date);

create table if not exists public.approved_exits (
  request_id uuid primary key references public.requests(id) on delete cascade,
  teacher text not null,
  exit_date date not null
);

create index if not exists approved_exits_date_idx on public.approved_exits (exit_date, teacher);

alter table public.requests enable row level security;
alter table public.approved_exits enable row level security;

revoke all on public.requests from anon, authenticated;
grant select, insert, delete on public.requests to authenticated;
grant select on public.requests to service_role;

create policy "requesters read their requests"
  on public.requests for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "requesters create their own pending requests"
  on public.requests for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and status = 'pending'
    and manager_name is null
    and decided_at is null
  );

create policy "requesters cancel their own pending requests"
  on public.requests for delete to authenticated
  using (owner_id = (select auth.uid()) and status = 'pending');

revoke all on public.approved_exits from anon, authenticated;
grant select on public.approved_exits to authenticated;

create policy "signed-in users read the minimal approved schedule"
  on public.approved_exits for select to authenticated
  using (true);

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
  if p_status not in ('pending', 'approved', 'rejected') then
    raise exception 'Invalid request status';
  end if;

  if p_manager_name not in ('ליאת בן חמו', 'רעות צדקני') then
    raise exception 'Invalid manager';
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

revoke all on function public.set_request_decision(uuid, text, text) from public, anon, authenticated;
grant execute on function public.set_request_decision(uuid, text, text) to service_role;

do $$
begin
  alter publication supabase_realtime add table public.approved_exits;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;
