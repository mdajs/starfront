-- Run this in your Supabase Dashboard -> SQL Editor

-- 1. Private admin passcode table (RLS enabled with NO public policies -> hidden from browser)
create table if not exists public.admin_secrets (
  id int primary key default 1,
  passcode text not null default 'yume-admin-2026',
  constraint single_row check (id = 1)
);

-- Change 'yume-admin-2026' to your own secret club admin passcode!
-- Tip: Set passcode to '' (empty string) if you want anyone in the club to change teams without a passcode.
insert into public.admin_secrets (id, passcode)
values (1, 'yume-admin-2026')
on conflict (id) do nothing;

alter table public.admin_secrets enable row level security;

-- 2. Shared faction overrides table (everyone can read, only verified RPC can write)
create table if not exists public.faction_overrides (
  username text primary key,
  faction text not null check (faction in ('aether', 'crimson', 'obsidian')),
  updated_at timestamptz not null default now()
);

alter table public.faction_overrides enable row level security;

drop policy if exists "Public read faction_overrides" on public.faction_overrides;
create policy "Public read faction_overrides"
  on public.faction_overrides
  for select
  using (true);

-- 3. Shared club war snapshot cache (optional: lets Sync Live update the map for all visitors)
create table if not exists public.war_snapshots (
  club_slug text primary key,
  payload jsonb not null,
  synced_at timestamptz not null default now()
);

alter table public.war_snapshots enable row level security;

drop policy if exists "Public read war_snapshots" on public.war_snapshots;
create policy "Public read war_snapshots"
  on public.war_snapshots
  for select
  using (true);

-- 4. RPC: Verify admin passcode and update a member's faction globally
create or replace function public.set_faction_override(
  p_username text,
  p_faction text,
  p_passcode text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expected text;
begin
  select passcode into v_expected from public.admin_secrets where id = 1;
  if coalesce(v_expected, '') <> '' and coalesce(p_passcode, '') <> v_expected then
    raise exception 'Invalid admin passcode';
  end if;

  if p_faction not in ('aether', 'crimson', 'obsidian') then
    raise exception 'Invalid faction';
  end if;

  insert into public.faction_overrides (username, faction, updated_at)
  values (lower(trim(p_username)), p_faction, now())
  on conflict (username) do update
    set faction = excluded.faction,
        updated_at = now();
end;
$$;

-- 5. RPC: Reset all global faction overrides back to auto-balance
create or replace function public.reset_faction_overrides(
  p_passcode text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expected text;
begin
  select passcode into v_expected from public.admin_secrets where id = 1;
  if coalesce(v_expected, '') <> '' and coalesce(p_passcode, '') <> v_expected then
    raise exception 'Invalid admin passcode';
  end if;

  delete from public.faction_overrides;
end;
$$;

-- 6. RPC: Verify admin passcode (used by UI Unlock button)
create or replace function public.verify_admin_passcode(
  p_passcode text default ''
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expected text;
begin
  select passcode into v_expected from public.admin_secrets where id = 1;
  if coalesce(v_expected, '') = '' then
    return true;
  end if;
  return coalesce(p_passcode, '') = v_expected;
end;
$$;

-- 7. RPC: Save latest Chess.com snapshot globally
create or replace function public.save_war_snapshot(
  p_club_slug text,
  p_payload jsonb,
  p_passcode text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expected text;
begin
  select passcode into v_expected from public.admin_secrets where id = 1;
  if coalesce(v_expected, '') <> '' and coalesce(p_passcode, '') <> v_expected then
    raise exception 'Invalid admin passcode';
  end if;

  insert into public.war_snapshots (club_slug, payload, synced_at)
  values (lower(trim(p_club_slug)), p_payload, now())
  on conflict (club_slug) do update
    set payload = excluded.payload,
        synced_at = now();
end;
$$;

-- Grant read & RPC execute permissions to anon & authenticated browser clients
grant usage on schema public to anon, authenticated;
grant select on public.faction_overrides to anon, authenticated;
grant select on public.war_snapshots to anon, authenticated;
grant execute on function public.set_faction_override(text, text, text) to anon, authenticated;
grant execute on function public.reset_faction_overrides(text) to anon, authenticated;
grant execute on function public.verify_admin_passcode(text) to anon, authenticated;
grant execute on function public.save_war_snapshot(text, jsonb, text) to anon, authenticated;

-- Enable realtime updates on faction_overrides and war_snapshots
alter publication supabase_realtime add table public.faction_overrides;
alter publication supabase_realtime add table public.war_snapshots;
