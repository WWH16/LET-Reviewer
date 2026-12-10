-- Limits. Anyone can make an account and the publishable key is public by design, so an account can write rows
-- straight to the API, not only through the app. Without limits one account could fill the whole project.
-- A row is capped at 64 KB (the app's largest, a 150-item mock exam, is about 15 KB) and an account at 100 MB
-- (a year of daily study is about 30 MB). Existing rows are not checked again (not valid); every new write is.

alter table public.docs
  add constraint docs_id_size check (length(id) <= 200) not valid,
  add constraint docs_data_size check (pg_column_size(data) <= 65536) not valid;

-- Bytes stored per account, kept by the trigger below. No policies: only the trigger reads or writes it.
create table public.doc_usage (
  user_id uuid primary key references auth.users (id) on delete cascade,
  bytes   bigint not null default 0
);
alter table public.doc_usage enable row level security;
revoke all on public.doc_usage from anon, authenticated;

insert into public.doc_usage (user_id, bytes)
select user_id, sum(pg_column_size(data)) from public.docs group by user_id;

-- After the write, so an upsert is counted once: as the insert or as the update it turned into.
-- The message is the one the app checks for (ACCOUNT_FULL in src/sync/trigger.ts).
create function public.docs_usage() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  used bigint;
begin
  if tg_op = 'DELETE' then
    update public.doc_usage set bytes = bytes - pg_column_size(old.data) where user_id = old.user_id;
    return null;
  end if;
  insert into public.doc_usage as u (user_id, bytes)
  values (new.user_id, pg_column_size(new.data) - case when tg_op = 'UPDATE' then pg_column_size(old.data) else 0 end)
  on conflict (user_id) do update set bytes = u.bytes + excluded.bytes
  returning u.bytes into used;
  if used > 100 * 1024 * 1024 then
    raise exception 'This account is full.';
  end if;
  return null;
end;
$$;

create trigger docs_usage after insert or update or delete on public.docs
for each row execute function public.docs_usage();
