-- Mochi: hosted database for the web link (Supabase). Run this once in the SQL editor.
-- Before running, put the researcher's sign-in email in the last statement.
--
-- One table holds every record as a small JSON document, in the same collections the game
-- already uses (b-runs, b-picks, b-swaps, b-deleted, and the same with the prefix preview-).
--   Players      write through mochi_put, which lets a record be changed only by the browser
--                that created it, and read mochi_shared, which leaves out the times.
--   Researcher   signs in and reads and writes the table itself.

create table if not exists public.mochi_docs (
  collection text not null,
  id text not null,
  data jsonb not null,
  writer text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
alter table public.mochi_docs enable row level security;
revoke all on public.mochi_docs from anon;

create table if not exists public.mochi_researchers (email text primary key);
alter table public.mochi_researchers enable row level security;
revoke all on public.mochi_researchers from anon, authenticated;

create or replace function public.mochi_is_researcher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from mochi_researchers
    where lower(email) = lower(coalesce(current_setting('request.jwt.claims', true)::json ->> 'email', ''))
  )
$$;

drop policy if exists mochi_researcher_all on public.mochi_docs;
create policy mochi_researcher_all on public.mochi_docs for all to authenticated
  using (public.mochi_is_researcher()) with check (public.mochi_is_researcher());
grant select, insert, update, delete on public.mochi_docs to authenticated;

-- A player's browser saves a record. The first save fixes the record to that browser's token.
create or replace function public.mochi_put(p_collection text, p_id text, p_data jsonb, p_writer text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_collection not in ('b-runs', 'b-picks', 'b-swaps', 'preview-b-runs', 'preview-b-picks', 'preview-b-swaps') then
    raise exception 'collection not allowed';
  end if;
  if p_writer is null or length(p_writer) < 16 or length(p_writer) > 64 or p_id is null or length(p_id) < 1 or length(p_id) > 80
     or p_data is null or length(p_data::text) > 262144 then
    raise exception 'record not accepted';
  end if;
  insert into mochi_docs (collection, id, data, writer) values (p_collection, p_id, p_data, p_writer)
  on conflict (collection, id) do update set data = excluded.data, updated_at = now()
  where mochi_docs.writer = p_writer;
  if not found then
    raise exception 'record belongs to another browser';
  end if;
end $$;
revoke all on function public.mochi_put(text, text, jsonb, text) from public;
grant execute on function public.mochi_put(text, text, jsonb, text) to anon, authenticated;

-- What every player's browser may read: all records, with the times removed.
create or replace view public.mochi_shared as
select collection, id,
  case when collection like '%b-swaps'
    then jsonb_build_object('id', data -> 'id', 'json',
      regexp_replace(coalesce(data ->> 'json', ''), '"(at|startedAt|endedAt)":"[^"]*"', '"\1":null', 'g'))
    else regexp_replace(data::text, '"(at|startedAt|endedAt)": "[^"]*"', '"\1": null', 'g')::jsonb
  end as data
from public.mochi_docs;
revoke all on public.mochi_shared from anon, authenticated;
grant select on public.mochi_shared to anon, authenticated;

-- The researcher's sign-in email. Replace the address, keep the quotes.
insert into public.mochi_researchers (email) values ('researcher@example.com') on conflict do nothing;
