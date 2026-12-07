-- V2.0 | Controlo de acesso ao produto natalício
-- Executar no Supabase SQL Editor.
-- O acesso só pode ser activado por backend após confirmação da Kursinha.

create table if not exists public.natal_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'active', 'expired', 'refunded', 'cancelled')),
  payment_id text unique,
  plan text not null default 'dezembro-2026',
  starts_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.natal_access enable row level security;

drop policy if exists "Users can read their own natal access" on public.natal_access;
create policy "Users can read their own natal access"
  on public.natal_access for select to authenticated
  using (auth.uid() = user_id);

-- Não conceder INSERT, UPDATE ou DELETE aos utilizadores autenticados.
-- A activação futura será feita por Edge Function com segredo apenas no servidor.
create index if not exists natal_access_status_expiry_idx
  on public.natal_access (status, expires_at);

grant select on table public.natal_access to authenticated;
revoke all on table public.natal_access from anon;
revoke insert, update, delete on table public.natal_access from authenticated;
