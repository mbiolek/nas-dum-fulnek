-- Run in a separate Supabase project, not the school database.
create table if not exists public.heating_backups (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  created_at timestamptz not null default now(),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  primary key(user_id,id)
);
alter table public.heating_backups enable row level security;
revoke all on public.heating_backups from anon, authenticated;
grant select, insert on public.heating_backups to authenticated;
create policy "own backups select" on public.heating_backups for select to authenticated using ((select auth.uid())=user_id);
create policy "own backups insert" on public.heating_backups for insert to authenticated with check ((select auth.uid())=user_id);
