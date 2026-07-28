// ============================================================
//  CONFIGURAZIONE
// ============================================================
// MODE:
//   'local'    -> dati salvati nel browser (IndexedDB). Funziona subito,
//                 offline e senza account. Ideale per provare l'app.
//   'supabase' -> dati nel cloud Supabase (multi-utente, sync, backup).
//
// Per passare al cloud:
//   1. Crea un progetto su https://supabase.com
//   2. Esegui il file supabase/schema.sql nell'editor SQL di Supabase
//   3. Incolla qui sotto URL e chiave "anon" (Settings > API)
//   4. Cambia MODE in 'supabase'
// ============================================================

export const CONFIG = {
  MODE: 'supabase',

  supabase: {
    url: 'https://bnhehlcpqramrnprghhy.supabase.co',
    anonKey: 'sb_publishable_mJSXFl6WsljqgBFWKxiVnw_feT5117K',
  },

  // Endpoint della Cloudflare Pages Function che legge le fatture con l'AI.
  // In locale usa un mock (vedi js/lib/ai.js). In produzione punta a /api/parse-invoice
  aiEndpoint: '/api/parse-invoice',

  // Selettiva CRI: nel registro il codice è diviso in parti (es. 16 | 10 | 06).
  // Nel database salviamo solo il numero del mezzo (06) e qui definiamo il
  // prefisso del comitato, uguale per tutti i mezzi -> visualizzato "10-06".
  selettiva: {
    prefisso: '10',
    separatore: '-',
  },

  // Alert scadenza revisione
  alert: {
    giorniAvvisoGiallo: 60, // entro X giorni -> avviso giallo
    giorniAvvisoRosso: 30,  // entro X giorni -> avviso rosso
  },
};
