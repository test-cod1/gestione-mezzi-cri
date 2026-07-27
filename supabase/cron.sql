-- ============================================================
--  Schedulazione giornaliera dell'alert email revisioni.
--  Esegui in SQL Editor DOPO aver deployato la Edge Function.
--  Richiede le estensioni pg_cron e pg_net (attivabili da Database > Extensions).
-- ============================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Sostituisci <PROJECT_REF> e <ANON_KEY> con i valori del tuo progetto.
-- Ogni giorno alle 07:00 chiama la funzione alert-revisioni.
select cron.schedule(
  'alert-revisioni-giornaliero',
  '0 7 * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/alert-revisioni',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer <ANON_KEY>"}'::jsonb
  );
  $$
);

-- Per rimuovere la schedulazione:
-- select cron.unschedule('alert-revisioni-giornaliero');
