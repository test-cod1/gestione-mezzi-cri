# Gestione Mezzi CRI 🚑

PWA (installabile su PC e smartphone) per la gestione della flotta mezzi della
Croce Rossa Italiana. Quattro funzioni principali:

1. **Schede mezzi** — anagrafica completa di ogni veicolo (33 campi).
2. **Alert revisioni** — dashboard con le scadenze evidenziate (rosso ≤30 gg, giallo ≤60 gg) + email automatica.
3. **Manutenzioni** — carichi la fattura, l'AI la legge, la archivia nella cartella del mezzo e compila il diario.
4. **Analisi costi** — spesa per mezzo, per tipo di intervento e **costo per km**.

---

## Come si usa subito (modalità locale)

L'app funziona **senza alcuna configurazione** in modalità locale (i dati restano
nel browser). Utile per provarla.

```bash
node server.js
```

Poi apri <http://localhost:4321> e usa **Accesso rapido demo**.
I 26 mezzi attivi + 14 dismessi del file Excel sono già caricati.

> In modalità locale la lettura delle fatture usa **dati di esempio** (mock):
> serve il cloud per la vera lettura AI.

---

## Installare come app su PC 💻

Con l'app aperta in Chrome/Edge: icona **Installa** nella barra degli indirizzi
(o menu ⋮ → *Installa Gestione Mezzi CRI*). Si aprirà in finestra propria, con
icona nel menu Start. Stessa cosa su Android. Requisiti già soddisfatti: HTTPS
(in produzione), `manifest.webmanifest`, service worker (`sw.js`).

---

## Passaggio al cloud (multi-utente, sync, backup)

### 1. Supabase (database + login + storage fatture)

1. Crea un progetto su <https://supabase.com>.
2. **SQL Editor** → incolla ed esegui `supabase/schema.sql`
   (crea tabelle, ruoli, RLS e il bucket privato `fatture`).
3. Importa i mezzi iniziali:
   ```bash
   npm install
   set SUPABASE_URL=https://xxxx.supabase.co        # (PowerShell: $env:SUPABASE_URL="...")
   set SUPABASE_SERVICE_KEY=<service_role key>
   npm run import-seed
   ```
4. Crea gli utenti in **Authentication → Users**, poi promuovi te stesso ad admin:
   ```sql
   update public.profili set ruolo='admin' where email='tua@email';
   ```
   Ruoli: `admin` e `operatore` scrivono, `lettore` solo lettura.
5. In `js/config.js` metti `MODE: 'supabase'` e incolla `url` e `anonKey`
   (Supabase → Settings → API).

### 2. Cloudflare Pages (hosting + lettura fatture AI)

1. Collega il repository a **Cloudflare Pages** (deploy automatico ad ogni `git push`).
   - Build command: *(vuoto)* · Output directory: `/` (sito statico).
2. La cartella `functions/` viene pubblicata automaticamente come funzioni serverless.
   L'endpoint `POST /api/parse-invoice` legge le fatture con **Workers AI**.
3. **Settings → Functions → AI bindings** → *Add binding* con nome variabile **`AI`**.
   (I dati delle fatture restano dentro Cloudflare, non vanno a servizi terzi.)

### 3. Email di alert revisioni (opzionale, gratis)

1. Crea un account su <https://resend.com> (piano gratuito) e ottieni una API key.
2. Deploy della funzione:
   ```bash
   supabase functions deploy alert-revisioni
   supabase secrets set RESEND_API_KEY=... ALERT_EMAIL_TO=flotta@cri.it ALERT_EMAIL_FROM=alert@tuodominio.it
   ```
3. Schedulazione giornaliera: esegui `supabase/cron.sql` (dopo aver sostituito
   `<PROJECT_REF>` e `<ANON_KEY>`).

---

## Struttura del progetto

```
index.html              shell PWA
manifest.webmanifest    metadati installazione
sw.js                   service worker (offline + installazione)
server.js               server statico per sviluppo locale
css/styles.css          stile (tema CRI)
js/
  config.js             MODE (local/supabase) + chiavi + soglie alert
  app.js                bootstrap + router
  data/
    seed.js             26 mezzi attivi + 14 dismessi (da Excel)
    fields.js           definizione dei 33 campi del mezzo
    store.js            data layer (IndexedDB locale / Supabase cloud)
  lib/                  supabase.js · ui.js · ai.js
  views/                auth · dashboard · mezzi · manutenzioni · analisi
functions/api/
  parse-invoice.js      Cloudflare Function: lettura fattura con Workers AI
supabase/
  schema.sql            tabelle, ruoli, RLS, storage, vista analisi
  import-seed.mjs       import dati iniziali
  functions/alert-revisioni/index.ts   email scadenze
  cron.sql              schedulazione giornaliera
```

## Note sui dati importati

I **26 mezzi attivi** sono stati estratti con tutti i campi dal foglio *Prospetto*.
I **14 dismessi** (foglio *Dismessi*) avevano colonne non uniformi: sono importati
con identificativo + stato + i dati storici grezzi nelle note, da rifinire a mano
se serve. Alcune etichette Excel non corrispondevano al contenuto (es. la colonna
"Immatricolazione" conteneva il tipo mezzo): la mappatura è stata corretta in base
ai valori reali.
