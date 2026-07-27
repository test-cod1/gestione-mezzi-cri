import { mezzi as mezziStore, manutenzioni as manutStore, letture as lettureStore } from '../data/store.js';
import { el, esc, clear, fmtEuro, fmtKm } from '../lib/ui.js';

// Palette categorica (tipi intervento) — ordine fisso, contrastata.
const CAT = ['#e30613', '#1f6fb2', '#e08a00', '#1a8f3c', '#7a4fb5', '#00897b', '#c2185b', '#5d6d7e', '#8d6e63'];

export async function renderAnalisi(view, ctx) {
  const [mezziList, manut, lett] = await Promise.all([mezziStore.list(), manutStore.list(), lettureStore.list()]);
  const attivi = mezziList.filter(m => m.attivo !== false);

  // aggregazione per mezzo
  const perMezzo = attivi.map(m => {
    const mm = manut.filter(x => x.mezzo_id === m.id);
    const spesa = mm.reduce((s, x) => s + (Number(x.importo) || 0), 0);
    const kmPoints = [
      ...lett.filter(x => x.mezzo_id === m.id).map(x => Number(x.km)),
      ...mm.map(x => Number(x.km)).filter(Boolean),
    ].filter(v => v > 0);
    const kmPercorsi = kmPoints.length >= 2 ? Math.max(...kmPoints) - Math.min(...kmPoints) : 0;
    const costoKm = kmPercorsi > 0 ? spesa / kmPercorsi : null;
    return { m, spesa, kmPercorsi, costoKm, interventi: mm.length };
  });

  const speseTot = perMezzo.reduce((s, x) => s + x.spesa, 0);
  const conCostoKm = perMezzo.filter(x => x.costoKm != null);

  view.appendChild(el(`<div class="page-head"><div><h1>Analisi costi</h1>
    <p>Costo di gestione della flotta e costo per chilometro</p></div></div>`));

  // stat
  const stats = el(`<div class="grid stats" style="margin-bottom:22px"></div>`);
  stats.append(
    stat('Spesa totale', fmtEuro(speseTot), `${manut.length} interventi`, 'accent'),
    stat('Spesa media / mezzo', fmtEuro(attivi.length ? speseTot / attivi.length : 0), `${attivi.length} mezzi attivi`),
    stat('Costo/km medio', conCostoKm.length ? fmtEuro(conCostoKm.reduce((s, x) => s + x.costoKm, 0) / conCostoKm.length) : '—', `${conCostoKm.length} mezzi con dati km`),
  );
  view.appendChild(stats);

  if (!manut.length) {
    view.appendChild(el(`<div class="empty-state"><div class="big">📈</div><p>Ancora nessun dato di spesa.<br>Carica qualche fattura nella sezione Manutenzioni per vedere le analisi.</p></div>`));
    return;
  }

  // ---- Spesa per tipo intervento (barre orizzontali) ----
  const perTipo = {};
  for (const x of manut) { const t = x.tipo || 'Altro'; perTipo[t] = (perTipo[t] || 0) + (Number(x.importo) || 0); }
  const tipoRows = Object.entries(perTipo).sort((a, b) => b[1] - a[1]);
  const maxTipo = Math.max(...tipoRows.map(r => r[1]), 1);

  const cardTipo = el(`<div class="card" style="margin-bottom:18px"><div class="card-h">Spesa per tipo di intervento</div><div class="card-b"></div></div>`);
  const bt = cardTipo.querySelector('.card-b');
  tipoRows.forEach(([t, v], i) => {
    bt.appendChild(el(`<div style="margin-bottom:13px">
      <div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:4px">
        <span><span class="dot" style="display:inline-block;background:${CAT[i % CAT.length]};margin-right:6px"></span>${esc(t)}</span>
        <span class="money">${fmtEuro(v)} · ${Math.round(v / speseTot * 100)}%</span></div>
      <div class="bar"><span style="width:${(v / maxTipo * 100).toFixed(1)}%;background:${CAT[i % CAT.length]}"></span></div>
    </div>`));
  });
  view.appendChild(cardTipo);

  // ---- Costo/km per mezzo (top) ----
  const rankKm = conCostoKm.slice().sort((a, b) => b.costoKm - a.costoKm);
  if (rankKm.length) {
    const maxCk = Math.max(...rankKm.map(x => x.costoKm), 0.0001);
    const cardCk = el(`<div class="card" style="margin-bottom:18px"><div class="card-h">Costo per km — classifica mezzi</div><div class="card-b"></div></div>`);
    const bc = cardCk.querySelector('.card-b');
    rankKm.forEach(x => {
      bc.appendChild(el(`<div style="margin-bottom:13px;cursor:pointer" data-go="${x.m.id}">
        <div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:4px">
          <span><b>${esc(x.m.identificativo)}</b> <span class="muted">${esc([x.m.marca, x.m.modello].filter(Boolean).join(' '))}</span></span>
          <span class="money">${fmtEuro(x.costoKm)}/km</span></div>
        <div class="bar"><span style="width:${(x.costoKm / maxCk * 100).toFixed(1)}%"></span></div>
        <div class="muted" style="font-size:12px;margin-top:2px">${fmtEuro(x.spesa)} su ${fmtKm(x.kmPercorsi)}</div>
      </div>`));
    });
    bc.querySelectorAll('[data-go]').forEach(n => n.addEventListener('click', () => ctx.go(`#/mezzi/${n.dataset.go}`)));
    view.appendChild(cardCk);
  }

  // ---- Tabella completa ----
  const rows = perMezzo.slice().sort((a, b) => b.spesa - a.spesa);
  const card = el(`<div class="card"><div class="card-h">Dettaglio per mezzo</div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr>
      <th>Mezzo</th><th>Interventi</th><th style="text-align:right">Spesa totale</th>
      <th style="text-align:right">Km percorsi</th><th style="text-align:right">Costo/km</th>
    </tr></thead><tbody></tbody></table></div></div>`);
  const tb = card.querySelector('tbody');
  for (const x of rows) {
    const tr = el(`<tr style="cursor:pointer">
      <td><b>${esc(x.m.identificativo)}</b> <span class="muted">${esc([x.m.marca, x.m.modello].filter(Boolean).join(' '))}</span></td>
      <td>${x.interventi}</td>
      <td style="text-align:right" class="money">${fmtEuro(x.spesa)}</td>
      <td style="text-align:right">${x.kmPercorsi ? fmtKm(x.kmPercorsi) : '<span class="muted">n.d.</span>'}</td>
      <td style="text-align:right" class="money">${x.costoKm != null ? fmtEuro(x.costoKm) + '/km' : '<span class="muted">n.d.</span>'}</td>
    </tr>`);
    tr.addEventListener('click', () => ctx.go(`#/mezzi/${x.m.id}`));
    tb.appendChild(tr);
  }
  view.appendChild(card);

  view.appendChild(el(`<p class="muted" style="font-size:12.5px;margin-top:14px">
    Il costo/km si calcola quando ci sono almeno due letture km per il mezzo (registro km o km indicati nelle fatture).
    Aggiorna i km nella scheda del mezzo → tab "Chilometri" per aumentare la precisione.</p>`));
}

function stat(k, v, s, cls = '') {
  return el(`<div class="stat ${cls}"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div><div class="s">${esc(s)}</div></div>`);
}
