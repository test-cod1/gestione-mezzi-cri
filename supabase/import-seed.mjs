// ============================================================
//  Import dei mezzi iniziali su Supabase (una tantum).
//
//  Uso:
//    1. npm install @supabase/supabase-js
//    2. Imposta le variabili d'ambiente (Settings > API di Supabase):
//         SUPABASE_URL          = https://xxxx.supabase.co
//         SUPABASE_SERVICE_KEY  = <service_role key>  (NON la anon!)
//    3. node supabase/import-seed.mjs
//
//  La service_role key bypassa la RLS: usala solo da terminale, mai nel sito.
// ============================================================
import { createClient } from '@supabase/supabase-js';
import { MEZZI_ATTIVI, MEZZI_DISMESSI } from '../js/data/seed.js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_KEY;
if (!url || !key) { console.error('Imposta SUPABASE_URL e SUPABASE_SERVICE_KEY'); process.exit(1); }

const sb = createClient(url, key, { auth: { persistSession: false } });

function addYears(iso, y) { if (!iso || !y) return null; const d = new Date(iso); d.setFullYear(d.getFullYear() + Number(y)); return d.toISOString().slice(0, 10); }

const attivi = MEZZI_ATTIVI.map(m => ({
  ...m,
  periodo_revisione_anni: m.periodo_revisione_anni ? Number(m.periodo_revisione_anni) : null,
  scadenza_revisione: m.scadenza_revisione || addYears(m.ultima_revisione, m.periodo_revisione_anni),
  attivo: true,
}));
const dismessi = MEZZI_DISMESSI.map(m => ({
  identificativo: m.identificativo,
  stato: m.stato || 'Dismesso',
  note: m.dati_grezzi ? 'Dati storici: ' + m.dati_grezzi : null,
  attivo: false,
}));

const tutti = [...attivi, ...dismessi];
console.log(`Import di ${tutti.length} mezzi…`);
const { error } = await sb.from('mezzi').insert(tutti);
if (error) { console.error('Errore:', error.message); process.exit(1); }
console.log('✓ Import completato.');
