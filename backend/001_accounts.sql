begin;
-- Only synthetic test accounts until hosting and privacy requirements are resolved.
create table if not exists public.kr_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check (char_length(btrim(display_name)) between 2 and 70),
 username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
 bio text not null default '' check (char_length(bio) <= 300),
 created_at timestamptz not null default now()
);
alter table public.kr_profiles enable row level security;
revoke all on public.kr_profiles from anon, authenticated;
grant select on public.kr_profiles to authenticated;
grant insert (id,display_name,username,bio) on public.kr_profiles to authenticated;
-- PostgREST upsert includes id in the update; owner-only RLS prevents changing ownership.
grant update (id,display_name,username,bio) on public.kr_profiles to authenticated;
drop policy if exists kr_own_read on public.kr_profiles;
create policy kr_own_read on public.kr_profiles for select to authenticated using ((select auth.uid())=id);
drop policy if exists kr_own_insert on public.kr_profiles;
create policy kr_own_insert on public.kr_profiles for insert to authenticated with check ((select auth.uid())=id);
drop policy if exists kr_own_update on public.kr_profiles;
create policy kr_own_update on public.kr_profiles for update to authenticated using ((select auth.uid())=id) with check ((select auth.uid())=id);
-- Privileged roles are never writable or readable by ordinary mobile clients.
create table if not exists public.kr_roles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null check (role in ('moderator','admin','super_admin'))
);
alter table public.kr_roles enable row level security;
revoke all on public.kr_roles from anon, authenticated;
commit;
