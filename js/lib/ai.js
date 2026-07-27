// Lettura fattura con AI.
// In produzione: POST a CONFIG.aiEndpoint (Cloudflare Pages Function con Workers AI).
// In locale/preview: se l'endpoint non c'è, usa un mock così puoi provare il flusso.
import { CONFIG } from '../config.js';

export async function leggiFattura(file, mezziList) {
  try {
    const b64 = await fileToBase64(file);
    // invio anche un elenco leggero targa->id per far abbinare il mezzo lato server
    const mezziRef = (mezziList || []).filter(m => m.attivo !== false)
      .map(m => ({ id: m.id, targa: m.identificativo }));
    const resp = await fetch(CONFIG.aiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, mimetype: file.type, data: b64, mezzi: mezziRef }),
    });
    if (!resp.ok) throw new Error('endpoint non disponibile (' + resp.status + ')');
    const out = await resp.json();
    return { ...out, _mock: false };
  } catch (e) {
    // fallback demo
    return { ...mock(file, mezziList), _mock: true, _error: e.message };
  }
}

function mock(file, mezziList = []) {
  // estrae qualche indizio dal nome file, poi genera dati plausibili
  const name = (file.name || '').toLowerCase();
  const targaMatch = (file.name || '').match(/[A-Z]{2}?\d{3}[A-Z]{2}|\d{3}[A-Z]{2}/i);
  let mezzo = mezziList.find(m => targaMatch && (m.identificativo || '').toLowerCase().includes(targaMatch[0].toLowerCase()));
  const tipo = name.includes('gomm') || name.includes('pneu') ? 'Pneumatici'
    : name.includes('tagliand') ? 'Tagliando'
    : name.includes('revis') ? 'Revisione'
    : name.includes('assicur') ? 'Assicurazione' : 'Riparazione';
  return {
    fornitore: 'Officina Esempio S.r.l.',
    data: new Date().toISOString().slice(0, 10),
    importo: Math.round((80 + Math.random() * 600) * 100) / 100,
    tipo,
    descrizione: 'Intervento rilevato dalla fattura (dati di esempio – modalità demo).',
    targa: mezzo ? mezzo.identificativo : (targaMatch ? targaMatch[0] : null),
    mezzo_id: mezzo ? mezzo.id : null,
    km: null,
  };
}

function fileToBase64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}
