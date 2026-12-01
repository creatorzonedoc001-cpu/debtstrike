-- DebtStrike database setup. Paste into Supabase > SQL Editor > New query > Run.
-- One private row per user, holding that user's budget data (JSON).

create table if not exists public.user_data (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

-- Row Level Security: the database itself only lets a signed-in user reach their own row.
alter table public.user_data enable row level security;

drop policy if exists "own row: read"   on public.user_data;
drop policy if exists "own row: insert" on public.user_data;
drop policy if exists "own row: update" on public.user_data;
drop policy if exists "own row: delete" on public.user_data;

create policy "own row: read"   on public.user_data for select to authenticated using ((select auth.uid()) = user_id);
create policy "own row: insert" on public.user_data for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own row: update" on public.user_data for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own row: delete" on public.user_data for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.user_data from anon;
grant select, insert, update, delete on public.user_data to authenticated;

-- "Delete my account and data" button: removes the signed-in user only (their row goes with it).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
