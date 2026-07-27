// ============================================================
//  Cloudflare Pages Function — lettura fattura con Workers AI
//  Endpoint: POST /api/parse-invoice
//
//  Richiede un binding "AI" configurato nel progetto Pages:
//    Dashboard Cloudflare > Pages > (progetto) > Settings >
//    Functions > AI bindings > add binding  ->  Variable name: AI
//
//  I dati NON escono da Cloudflare (nessun servizio terzo).
//  Body atteso (JSON):
//    { filename, mimetype, data (base64), mezzi:[{id,targa}] }
//  Risposta (JSON):
//    { fornitore, data, importo, tipo, descrizione, targa, mezzo_id, km }
// ============================================================

const TIPI = ['Tagliando', 'Riparazione', 'Pneumatici', 'Revisione', 'Carrozzeria', 'Assicurazione', 'Bollo', 'Rifornimento', 'Altro'];

export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    const body = await request.json();
    const { filename = '', mimetype = '', data, mezzi = [] } = body;
    if (!data) return json({ error: 'file mancante' }, 400);
    if (!env.AI) return json({ error: 'binding AI non configurato' }, 500);

    const bytes = base64ToBytes(data);

    // 1) Documento -> testo (OCR incluso per PDF e immagini)
    let testo = '';
    try {
      const blob = new Blob([bytes], { type: mimetype || 'application/octet-stream' });
      const res = await env.AI.toMarkdown([{ name: filename || 'fattura', blob }]);
      testo = Array.isArray(res) ? res.map(r => r.data || '').join('\n') : (res?.data || '');
    } catch (e) {
      testo = '';
    }

    // 2) Se è un'immagine e l'OCR non ha reso testo, provo il modello visione
    let extra = '';
    if (!testo && (mimetype || '').startsWith('image/')) {
      try {
        const vis = await env.AI.run('@cf/meta/llama-3.2-11b-vision-instruct', {
          image: [...bytes],
          prompt: 'Trascrivi tutto il testo di questa fattura di manutenzione veicolo.',
          max_tokens: 1024,
        });
        extra = vis?.response || '';
      } catch (e) {}
    }
    const contenuto = (testo + '\n' + extra).trim().slice(0, 6000);

    // 3) Estrazione strutturata con un modello di testo
    const targhe = mezzi.map(m => m.targa).filter(Boolean).join(', ');
    const prompt = `Sei un assistente che estrae dati da fatture di manutenzione di veicoli.
Dal testo seguente estrai un JSON con ESATTAMENTE queste chiavi:
- "fornitore": ragione sociale dell'officina/fornitore (stringa o null)
- "data": data fattura in formato YYYY-MM-DD (o null)
- "importo": totale in euro come numero (punto decimale, senza simbolo) (o null)
- "tipo": una tra ${TIPI.join(', ')} (scegli la più pertinente)
- "descrizione": breve descrizione dell'intervento (max 200 caratteri)
- "targa": la targa/identificativo del veicolo se presente (o null)
- "km": chilometri del veicolo se indicati, come numero (o null)
Targhe note dei mezzi: ${targhe || '(nessuna)'}.
Rispondi SOLO con il JSON, senza testo aggiuntivo.

TESTO FATTURA:
${contenuto || '(nessun testo estratto)'}`;

    const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 512,
    });
    const parsed = safeJson(out?.response || out?.result?.response || '');

    // 4) Abbinamento mezzo per targa
    let mezzo_id = null;
    if (parsed.targa) {
      const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const t = norm(parsed.targa);
      const hit = mezzi.find(m => t && (norm(m.targa).includes(t) || t.includes(norm(m.targa))));
      if (hit) mezzo_id = hit.id;
    }

    return json({
      fornitore: parsed.fornitore || null,
      data: normDate(parsed.data),
      importo: numero(parsed.importo),
      tipo: TIPI.includes(parsed.tipo) ? parsed.tipo : 'Altro',
      descrizione: parsed.descrizione || null,
      targa: parsed.targa || null,
      mezzo_id,
      km: numero(parsed.km),
    });
  } catch (e) {
    return json({ error: e.message || 'errore interno' }, 500);
  }
}

// ---------- helpers ----------
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
}
function base64ToBytes(b64) {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}
function safeJson(text) {
  if (!text) return {};
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return {};
  try { return JSON.parse(m[0]); } catch { return {}; }
}
function numero(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[^0-9.,-]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
function normDate(v) {
  if (!v) return null;
  const m = String(v).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[0];
  const it = String(v).match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
  if (it) { let [_, d, mo, y] = it; if (y.length === 2) y = '20' + y; return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`; }
  return null;
}
