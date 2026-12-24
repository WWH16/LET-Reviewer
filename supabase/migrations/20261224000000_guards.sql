-- Guards. Run this after the two files before it. Running it again is safe. The app works before it and after it.

begin;

-- Who may do what. A new Supabase project gives the app's roles nothing on a new table, and an older one gives them
-- everything. With this, both work the same: signed in, read, add and change; not signed in, nothing. Which rows is
-- still up to the policies.
revoke all on public.docs from anon, authenticated;
grant select, insert, update on public.docs to authenticated;

-- Two rules for each write, so they hold whatever a device sends and whenever it sends it:
-- 1. The newest version of a record stays. An older one is left out, with no error: the device that sent it gets the
--    newer one at its next pull. The date is the app's own (`dateOf` in src/sync/merge.ts), compared as text.
-- 2. An account's pushes take turns, and a row gets its time once it is its push's turn. So rows appear in the order of
--    their times, and a device that has read up to one of them has missed none before it.
create or replace function public.docs_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE'
    and coalesce(new.data ->> 'updatedAt', new.data ->> 'at', '') collate "C"
      <= coalesce(old.data ->> 'updatedAt', old.data ->> 'at', '') collate "C" then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  new.updated_at = clock_timestamp();
  return new;
end;
$$;

-- What a row takes on disk is its data, its id four times over (in the row and in both indexes), and about 200 bytes more.
-- Counting the data alone, an account of many small rows took more than ten times its 100 MB.
create or replace function public.docs_usage() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  before bigint := 0;
  after  bigint := 0;
  used   bigint;
begin
  if tg_op <> 'INSERT' then before = pg_column_size(old.data) + 4 * octet_length(old.id) + 200; end if;
  if tg_op = 'DELETE' then
    update public.doc_usage set bytes = bytes - before where user_id = old.user_id;
    return null;
  end if;
  after = pg_column_size(new.data) + 4 * octet_length(new.id) + 200;
  insert into public.doc_usage as u (user_id, bytes) values (new.user_id, after - before)
  on conflict (user_id) do update set bytes = u.bytes + excluded.bytes
  returning u.bytes into used;
  if used > 100 * 1024 * 1024 then
    raise exception 'This account is full.';
  end if;
  return null;
end;
$$;

-- Only the trigger runs it. Postgres refuses any other call, but Supabase's Security Advisor warns while others may try.
revoke execute on function public.docs_usage() from public, anon, authenticated;

-- Counts the rows already there the same way. Pushes wait for it, a second or so.
lock table public.docs in share row exclusive mode;
update public.doc_usage u set bytes = (
  select coalesce(sum(pg_column_size(d.data) + 4 * octet_length(d.id) + 200), 0) from public.docs d where d.user_id = u.user_id
);

commit;
