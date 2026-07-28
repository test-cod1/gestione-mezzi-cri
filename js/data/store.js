// ============================================================
//  DATA LAYER — interfaccia unica, due backend: 'local' e 'supabase'
// ============================================================
import { CONFIG } from '../config.js';
import { MEZZI_ATTIVI, MEZZI_DISMESSI } from './seed.js';
import { CHIAVI_MEZZO } from './fields.js';

const MODE = CONFIG.MODE;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2));

// ---------------------------------------------------------------
//  IndexedDB minimale (modalità locale)
// ---------------------------------------------------------------
const DB_NAME = 'mezzi-cri';
const STORES = ['mezzi', 'manutenzioni', 'letture', 'fatture', 'meta'];
let _db = null;

function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function tx(store, mode = 'readonly') {
  return _db.transaction(store, mode).objectStore(store);
}
function reqP(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }
async function idbAll(store) { return reqP(tx(store).getAll()); }
async function idbGet(store, id) { return reqP(tx(store).get(id)); }
async function idbPut(store, obj) { return reqP(tx(store, 'readwrite').put(obj)); }
async function idbDel(store, id) { return reqP(tx(store, 'readwrite').delete(id)); }

// ---------------------------------------------------------------
//  INIT + seed
// ---------------------------------------------------------------
export async function initStore() {
  if (MODE === 'local') {
    _db = await openDB();
    const seeded = await idbGet('meta', 'seeded');
    if (!seeded) {
      for (const m of MEZZI_ATTIVI) await idbPut('mezzi', normalizeMezzo({ ...m, attivo: true }));
      for (const m of MEZZI_DISMESSI) {
        await idbPut('mezzi', normalizeMezzo({
          identificativo: m.identificativo, stato: m.stato || 'Dismesso',
          note: m.dati_grezzi ? 'Dati storici: ' + m.dati_grezzi : '', attivo: false,
        }));
      }
      await idbPut('meta', { id: 'seeded', at: new Date().toISOString() });
    }
  }
}

function normalizeMezzo(m) {
  const o = { id: m.id || uid(), attivo: m.attivo !== false, created_at: m.created_at || new Date().toISOString() };
  for (const k of CHIAVI_MEZZO) o[k] = m[k] ?? null;
  // se manca la scadenza ma ho ultima revisione + periodo, la calcolo
  if (!o.scadenza_revisione && o.ultima_revisione && o.periodo_revisione_anni) {
    o.scadenza_revisione = addYears(o.ultima_revisione, Number(o.periodo_revisione_anni));
  }
  return o;
}
function addYears(iso, years) {
  const d = new Date(iso); if (isNaN(d)) return null;
  d.setFullYear(d.getFullYear() + (years || 0));
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------
//  AUTH
// ---------------------------------------------------------------
export const auth = {
  async current() {
    if (MODE === 'local') {
      const u = localStorage.getItem('mezzi-user');
      return u ? JSON.parse(u) : null;
    }
    const sb = await sbClient();
    const { data } = await sb.auth.getUser();
    if (!data.user) return null;
    const prof = await sbProfile(sb, data.user.id);
    return { id: data.user.id, email: data.user.email, nome: prof?.nome || data.user.email, ruolo: prof?.ruolo || 'lettore' };
  },
  async signIn(email, password) {
    if (MODE === 'local') {
      const user = { id: 'local', email: email || 'demo@cri.it', nome: email ? email.split('@')[0] : 'Demo', ruolo: 'admin' };
      localStorage.setItem('mezzi-user', JSON.stringify(user));
      return user;
    }
    const sb = await sbClient();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const prof = await sbProfile(sb, data.user.id);
    return { id: data.user.id, email: data.user.email, nome: prof?.nome || data.user.email, ruolo: prof?.ruolo || 'lettore' };
  },
  async signOut() {
    if (MODE === 'local') { localStorage.removeItem('mezzi-user'); return; }
    const sb = await sbClient(); await sb.auth.signOut();
  },
};

// ---------------------------------------------------------------
//  MEZZI
// ---------------------------------------------------------------
export const mezzi = {
  async list() {
    if (MODE === 'local') return (await idbAll('mezzi')).sort(bySelettiva);
    const sb = await sbClient();
    const { data, error } = await sb.from('mezzi').select('*');
    if (error) throw error;
    // ordinamento lato client: la selettiva è testo in DB ma va ordinata come numero
    return data.sort(bySelettiva);
  },
  async get(id) {
    if (MODE === 'local') return idbGet('mezzi', id);
    const sb = await sbClient();
    const { data, error } = await sb.from('mezzi').select('*').eq('id', id).single();
    if (error) throw error; return data;
  },
  async save(m) {
    const rec = normalizeMezzo(m);
    if (MODE === 'local') { await idbPut('mezzi', rec); return rec; }
    const sb = await sbClient();
    const { data, error } = await sb.from('mezzi').upsert(rec).select().single();
    if (error) throw error; return data;
  },
  async remove(id) {
    if (MODE === 'local') return idbDel('mezzi', id);
    const sb = await sbClient();
    const { error } = await sb.from('mezzi').delete().eq('id', id);
    if (error) throw error;
  },
};

// ---------------------------------------------------------------
//  MANUTENZIONI
// ---------------------------------------------------------------
export const manutenzioni = {
  async list(mezzoId = null) {
    if (MODE === 'local') {
      let all = await idbAll('manutenzioni');
      if (mezzoId) all = all.filter(x => x.mezzo_id === mezzoId);
      return all.sort((a, b) => (b.data || '').localeCompare(a.data || ''));
    }
    const sb = await sbClient();
    let q = sb.from('manutenzioni').select('*').order('data', { ascending: false });
    if (mezzoId) q = q.eq('mezzo_id', mezzoId);
    const { data, error } = await q; if (error) throw error; return data;
  },
  async save(rec) {
    rec = { id: rec.id || uid(), created_at: rec.created_at || new Date().toISOString(), ...rec };
    if (MODE === 'local') { await idbPut('manutenzioni', rec); return rec; }
    const sb = await sbClient();
    const { data, error } = await sb.from('manutenzioni').upsert(rec).select().single();
    if (error) throw error; return data;
  },
  async remove(id) {
    if (MODE === 'local') return idbDel('manutenzioni', id);
    const sb = await sbClient();
    const { error } = await sb.from('manutenzioni').delete().eq('id', id);
    if (error) throw error;
  },
};

// ---------------------------------------------------------------
//  LETTURE KM
// ---------------------------------------------------------------
export const letture = {
  async list(mezzoId = null) {
    if (MODE === 'local') {
      let all = await idbAll('letture');
      if (mezzoId) all = all.filter(x => x.mezzo_id === mezzoId);
      return all.sort((a, b) => (b.data || '').localeCompare(a.data || ''));
    }
    const sb = await sbClient();
    let q = sb.from('letture_km').select('*').order('data', { ascending: false });
    if (mezzoId) q = q.eq('mezzo_id', mezzoId);
    const { data, error } = await q; if (error) throw error; return data;
  },
  async save(rec) {
    rec = { id: rec.id || uid(), created_at: rec.created_at || new Date().toISOString(), fonte: rec.fonte || 'manuale', ...rec };
    if (MODE === 'local') { await idbPut('letture', rec); return rec; }
    const sb = await sbClient();
    const { data, error } = await sb.from('letture_km').upsert(rec).select().single();
    if (error) throw error; return data;
  },
};

// ---------------------------------------------------------------
//  FATTURE (file)
// ---------------------------------------------------------------
export const fatture = {
  // salva il file e ritorna { path, nome }
  async save(mezzoId, file) {
    if (MODE === 'local') {
      const id = uid();
      const dataUrl = await fileToDataURL(file);
      await idbPut('fatture', { id, mezzo_id: mezzoId, nome: file.name, tipo: file.type, dataUrl });
      return { path: id, nome: file.name };
    }
    const sb = await sbClient();
    const path = `${mezzoId}/${Date.now()}_${file.name}`;
    const { error } = await sb.storage.from('fatture').upload(path, file, { upsert: false });
    if (error) throw error;
    return { path, nome: file.name };
  },
  async url(path) {
    if (!path) return null;
    if (MODE === 'local') {
      const f = await idbGet('fatture', path);
      return f ? f.dataUrl : null;
    }
    const sb = await sbClient();
    const { data } = await sb.storage.from('fatture').createSignedUrl(path, 3600);
    return data?.signedUrl || null;
  },
};

function fileToDataURL(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
}

// ---------------------------------------------------------------
//  helpers supabase
// ---------------------------------------------------------------
async function sbClient() { const { getSupabase } = await import('../lib/supabase.js'); return getSupabase(); }
async function sbProfile(sb, userId) {
  const { data } = await sb.from('profili').select('*').eq('id', userId).single();
  return data;
}

// Ordina i mezzi per numero di selettiva crescente (02, 06, 07… 41, 43, 45).
// Le selettive non numeriche vengono dopo, i mezzi senza selettiva per ultimi.
function bySelettiva(a, b) {
  const norm = v => {
    const s = (v === null || v === undefined) ? '' : String(v).trim();
    if (s === '') return { rank: 2, num: 0, txt: '' };
    if (/^\d+$/.test(s)) return { rank: 0, num: parseInt(s, 10), txt: '' };
    return { rank: 1, num: 0, txt: s.toLowerCase() };
  };
  const A = norm(a.selettiva_cri), B = norm(b.selettiva_cri);
  if (A.rank !== B.rank) return A.rank - B.rank;
  if (A.rank === 0) return A.num - B.num;
  if (A.rank === 1) return A.txt.localeCompare(B.txt);
  return String(a.identificativo || '').localeCompare(String(b.identificativo || ''));
}

export { MODE };
