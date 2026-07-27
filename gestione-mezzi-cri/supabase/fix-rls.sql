-- ============================================================
--  CORREZIONE ricorsione RLS su "profili"
--  Esegui questo nel SQL Editor di Supabase se hai già lanciato
--  la prima versione di schema.sql. È sicuro e non tocca i dati.
-- ============================================================

-- 1) puo_scrivere() legge profili bypassando la RLS (niente ricorsione)
create or replace function public.puo_scrivere()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profili
    where id = auth.uid() and ruolo in ('admin','operatore')
  );
$$;

-- 2) nuova funzione e_admin() (anch'essa security definer)
create or replace function public.e_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profili where id = auth.uid() and ruolo = 'admin');
$$;

-- 3) policy profili senza auto-riferimento
drop policy if exists prof_self on public.profili;
create policy prof_self on public.profili for select using (
  id = auth.uid() or public.e_admin()
);
