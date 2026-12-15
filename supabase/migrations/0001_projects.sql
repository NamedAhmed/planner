-- Shared projects. The unguessable uuid in the share link is the capability.
create table if not exists public.projects (
  id uuid primary key,
  data jsonb not null,
  rev bigint not null default 0,
  updated_at timestamptz not null default now()
);

create or replace function public.projects_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  new.rev = coalesce(old.rev, 0) + 1;
  return new;
end $$;

drop trigger if exists projects_touch on public.projects;
create trigger projects_touch before update on public.projects
for each row execute function public.projects_touch();

alter table public.projects enable row level security;

drop policy if exists "anon select by id" on public.projects;
drop policy if exists "anon insert" on public.projects;
drop policy if exists "anon update by id" on public.projects;
create policy "anon select by id" on public.projects for select to anon using (true);
create policy "anon insert" on public.projects for insert to anon with check (true);
create policy "anon update by id" on public.projects for update to anon using (true) with check (true);
-- No delete policy: rows can't be deleted from the client.
-- Note: "select using (true)" means anyone who can query without a filter could list rows.
-- Ids are random uuids and the client only ever queries by id; do not expose a list UI.

alter publication supabase_realtime add table public.projects;
