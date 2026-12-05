-- Run in a separate Supabase project, not the school database.
create table if not exists public.house_backups (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  primary key(user_id,id)
);
alter table public.house_backups enable row level security;
revoke all on public.house_backups from anon, authenticated;
grant select, insert on public.house_backups to authenticated;
create policy "own house backups select" on public.house_backups for select to authenticated using ((select auth.uid())=user_id);
create policy "own house backups insert" on public.house_backups for insert to authenticated with check ((select auth.uid())=user_id);
