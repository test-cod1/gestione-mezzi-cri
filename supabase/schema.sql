-- ============================================================
--  GESTIONE MEZZI CRI — schema Supabase
--  Esegui questo file nell'editor SQL di Supabase (SQL Editor > New query).
-- ============================================================

-- ---------- PROFILI (ruoli utente) ----------
create table if not exists public.profili (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  nome text,
  ruolo text not null default 'lettore' check (ruolo in ('admin','operatore','lettore')),
  created_at timestamptz default now()
);

-- crea automaticamente un profilo quando si registra un utente
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profili (id, email, nome)
  values (new.id, new.email, split_part(new.email,'@',1))
  on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- helper: l'utente corrente può scrivere? (admin o operatore)
-- SECURITY DEFINER: legge profili SENZA passare dalla RLS -> evita ricorsione
create or replace function public.puo_scrivere()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profili
    where id = auth.uid() and ruolo in ('admin','operatore')
  );
$$;

-- helper: l'utente corrente è admin? (usato dalle policy senza ricorsione)
create or replace function public.e_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profili where id = auth.uid() and ruolo = 'admin');
$$;

-- ---------- MEZZI ----------
create table if not exists public.mezzi (
  id uuid primary key default gen_random_uuid(),
  identificativo text not null,
  selettiva_cri text,
  parco text,
  stato text,
  dettaglio_stato text,
  uso text,
  tipo_mezzo text,
  allestimento text,
  allestitore text,
  note text,
  patente text,
  posti text,
  marca text,
  modello text,
  cc text,
  alimentazione text,
  carta_carburante text,
  pin_carta text,
  telaio text,
  anno_prima_immatricolazione text,
  anno_immatricolazione_cri text,
  ultima_revisione date,
  periodo_revisione_anni int,
  scadenza_revisione date,
  misura_pneumatici text,
  gruppo_catene text,
  telepass text,
  attivo boolean not null default true,
  created_at timestamptz default now()
);
create index if not exists idx_mezzi_scadenza on public.mezzi(scadenza_revisione);
create index if not exists idx_mezzi_attivo on public.mezzi(attivo);

-- ---------- MANUTENZIONI ----------
create table if not exists public.manutenzioni (
  id uuid primary key default gen_random_uuid(),
  mezzo_id uuid not null references public.mezzi(id) on delete cascade,
  data date,
  tipo text,
  descrizione text,
  fornitore text,
  importo numeric(10,2),
  km int,
  fattura_path text,
  fattura_nome text,
  dati_ai jsonb,
  created_by uuid references auth.users(id),
  created_at timestamptz default now()
);
create index if not exists idx_manut_mezzo on public.manutenzioni(mezzo_id);
create index if not exists idx_manut_data on public.manutenzioni(data);

-- ---------- LETTURE KM ----------
create table if not exists public.letture_km (
  id uuid primary key default gen_random_uuid(),
  mezzo_id uuid not null references public.mezzi(id) on delete cascade,
  data date not null,
  km int not null,
  fonte text default 'manuale' check (fonte in ('manuale','fattura')),
  created_at timestamptz default now()
);
create index if not exists idx_letture_mezzo on public.letture_km(mezzo_id);

-- ============================================================
--  ROW LEVEL SECURITY
--  Tutti gli utenti autenticati LEGGONO. Solo admin/operatore SCRIVONO.
-- ============================================================
alter table public.profili       enable row level security;
alter table public.mezzi         enable row level security;
alter table public.manutenzioni  enable row level security;
alter table public.letture_km    enable row level security;

-- profili: ognuno vede il proprio; admin vede tutti (via funzione, niente ricorsione)
drop policy if exists prof_self on public.profili;
create policy prof_self on public.profili for select using (
  id = auth.uid() or public.e_admin()
);
drop policy if exists prof_update_self on public.profili;
create policy prof_update_self on public.profili for update using (id = auth.uid());

-- mezzi
drop policy if exists mezzi_read on public.mezzi;
create policy mezzi_read on public.mezzi for select using (auth.role() = 'authenticated');
drop policy if exists mezzi_write on public.mezzi;
create policy mezzi_write on public.mezzi for all
  using (public.puo_scrivere()) with check (public.puo_scrivere());

-- manutenzioni
drop policy if exists manut_read on public.manutenzioni;
create policy manut_read on public.manutenzioni for select using (auth.role() = 'authenticated');
drop policy if exists manut_write on public.manutenzioni;
create policy manut_write on public.manutenzioni for all
  using (public.puo_scrivere()) with check (public.puo_scrivere());

-- letture km
drop policy if exists letture_read on public.letture_km;
create policy letture_read on public.letture_km for select using (auth.role() = 'authenticated');
drop policy if exists letture_write on public.letture_km;
create policy letture_write on public.letture_km for all
  using (public.puo_scrivere()) with check (public.puo_scrivere());

-- ============================================================
--  STORAGE — bucket privato per le fatture
-- ============================================================
insert into storage.buckets (id, name, public)
values ('fatture', 'fatture', false)
on conflict (id) do nothing;

drop policy if exists fatture_read on storage.objects;
create policy fatture_read on storage.objects for select
  using (bucket_id = 'fatture' and auth.role() = 'authenticated');
drop policy if exists fatture_write on storage.objects;
create policy fatture_write on storage.objects for insert
  with check (bucket_id = 'fatture' and public.puo_scrivere());
drop policy if exists fatture_delete on storage.objects;
create policy fatture_delete on storage.objects for delete
  using (bucket_id = 'fatture' and public.puo_scrivere());

-- ============================================================
--  VISTA ANALISI (costo per km per mezzo)
-- ============================================================
create or replace view public.v_analisi_mezzi as
with km as (
  select mezzo_id, max(km) - min(km) as km_percorsi, count(*) n
  from (
    select mezzo_id, km from public.letture_km
    union all
    select mezzo_id, km from public.manutenzioni where km is not null
  ) t group by mezzo_id
),
sp as (
  select mezzo_id, sum(importo) spesa, count(*) interventi
  from public.manutenzioni group by mezzo_id
)
select m.id, m.identificativo, m.marca, m.modello,
  coalesce(sp.spesa,0) as spesa_totale,
  coalesce(sp.interventi,0) as interventi,
  case when km.n >= 2 and km.km_percorsi > 0 then km.km_percorsi else null end as km_percorsi,
  case when km.n >= 2 and km.km_percorsi > 0 then round(coalesce(sp.spesa,0)/km.km_percorsi,4) else null end as costo_km
from public.mezzi m
left join sp on sp.mezzo_id = m.id
left join km on km.mezzo_id = m.id
where m.attivo;

-- ============================================================
--  NOTA: dopo aver eseguito questo schema, importa i dati iniziali
--  dei mezzi con lo script supabase/import-seed.mjs (vedi README),
--  poi promuovi il tuo utente ad admin:
--    update public.profili set ruolo='admin' where email='tua@email';
-- ============================================================
