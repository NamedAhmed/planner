-- Lock the table down. Anon reads/writes a project only through two RPCs that need its uuid.
drop policy if exists "anon select by id" on public.projects;
drop policy if exists "anon insert" on public.projects;
drop policy if exists "anon update by id" on public.projects;
revoke all on public.projects from anon, authenticated;

-- Live updates go over the broadcast channel p:<id>, not postgres_changes.
do $$ begin
  alter publication supabase_realtime drop table public.projects;
exception when others then null; end $$;

create or replace function public.get_project(p_id uuid)
returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'data', data, 'rev', rev)
  from public.projects where id = p_id;
$$;

-- Optimistic write. p_rev is the rev the client last saw (0 for a new project).
-- Returns { ok: true, rev } on success, or { ok: false, rev, data } when the row moved on
-- (the client merges `data` and retries).
create or replace function public.put_project(p_id uuid, p_data jsonb, p_rev bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare cur public.projects;
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) > 4000000 then
    raise exception 'bad project data';
  end if;
  select * into cur from public.projects where id = p_id for update;
  if not found then
    insert into public.projects (id, data, rev) values (p_id, p_data, 1)
    on conflict (id) do nothing;
    if found then return jsonb_build_object('ok', true, 'rev', 1); end if;
    select * into cur from public.projects where id = p_id for update;
  end if;
  if cur.rev <> p_rev then
    return jsonb_build_object('ok', false, 'rev', cur.rev, 'data', cur.data);
  end if;
  update public.projects set data = p_data where id = p_id returning rev into cur.rev;
  return jsonb_build_object('ok', true, 'rev', cur.rev);
end $$;

revoke all on function public.get_project(uuid) from public;
revoke all on function public.put_project(uuid, jsonb, bigint) from public;
grant execute on function public.get_project(uuid) to anon, authenticated;
grant execute on function public.put_project(uuid, jsonb, bigint) to anon, authenticated;
