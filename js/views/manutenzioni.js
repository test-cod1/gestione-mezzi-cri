import { mezzi as mezziStore, manutenzioni as manutStore, letture as lettureStore, fatture as fattStore } from '../data/store.js';
import { TIPI_MANUTENZIONE } from '../data/fields.js';
import { el, esc, clear, fmtDate, fmtEuro, fmtKm, toast, openModal, confirmDialog, todayISO } from '../lib/ui.js';
import { leggiFattura } from '../lib/ai.js';

// ============ VISTA GLOBALE ============
export async function renderManutenzioni(view, ctx) {
  const [mezziList, manut] = await Promise.all([mezziStore.list(), manutStore.list()]);
  const mezziById = Object.fromEntries(mezziList.map(m => [m.id, m]));

  view.appendChild(el(`<div class="page-head">
    <div><h1>Manutenzioni</h1><p>Carica una fattura: l'AI la legge, la archivia e compila il diario</p></div>
    <button class="btn" data-manual>+ Inserimento manuale</button>
  </div>`));

  // Dropzone AI
  const drop = el(`<div class="drop" id="drop">
    <div class="big">📄⚡</div>
    <p><b>Trascina qui una fattura</b> (PDF o foto) oppure clicca per selezionarla</p>
    <p style="font-size:13px">L'AI estrae fornitore, data, importo, mezzo e tipo di intervento. Tu confermi e viene archiviata.</p>
    <input type="file" id="file" accept="application/pdf,image/*" hidden>
  </div>`);
  view.appendChild(drop);

  const fileInput = drop.querySelector('#file');
  drop.addEventListener('click', () => fileInput.click());
  ['dragover', 'dragenter'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) handleFile(f, mezziList, ctx); });
  fileInput.addEventListener('change', e => { const f = e.target.files[0]; if (f) handleFile(f, mezziList, ctx); });

  view.querySelector('[data-manual]').addEventListener('click', () =>
    openManutForm({ mezziList }, () => ctx.go('#/manutenzioni') || refresh(view, ctx)));

  // Diario
  const diario = el(`<div style="margin-top:26px"></div>`);
  view.appendChild(diario);
  renderDiario(diario, manut, mezziById, ctx);
}

function renderDiario(container, manut, mezziById, ctx) {
  clear(container);
  const tot = manut.reduce((s, x) => s + (Number(x.importo) || 0), 0);
  const card = el(`<div class="card"><div class="card-h">Diario manutenzioni
    <span class="chip">${manut.length} voci · ${fmtEuro(tot)}</span></div><div class="card-b" style="padding:0"></div></div>`);
  const body = card.querySelector('.card-b');
  if (!manut.length) {
    body.appendChild(el(`<div class="empty-state" style="padding:36px"><div class="big">🧰</div><p>Nessuna manutenzione registrata. Carica la prima fattura!</p></div>`));
  } else {
    const wrap = el(`<div class="tbl-wrap"><table class="tbl"><thead><tr>
      <th>Data</th><th>Mezzo</th><th>Tipo</th><th>Fornitore</th><th>Descrizione</th><th style="text-align:right">Importo</th><th></th>
      </tr></thead><tbody></tbody></table></div>`);
    const tb = wrap.querySelector('tbody');
    for (const x of manut) {
      const m = mezziById[x.mezzo_id];
      const tr = el(`<tr>
        <td>${fmtDate(x.data)}</td>
        <td><b>${esc(m ? m.identificativo : '—')}</b></td>
        <td><span class="chip">${esc(x.tipo || '')}</span></td>
        <td>${esc(x.fornitore || '')}</td>
        <td class="muted">${esc((x.descrizione || '').slice(0, 60))}</td>
        <td style="text-align:right" class="money">${fmtEuro(x.importo)}</td>
        <td style="text-align:right;white-space:nowrap"></td>
      </tr>`);
      const actions = tr.lastElementChild;
      if (x.fattura_path) {
        const a = el(`<button class="btn ghost sm" title="Apri fattura">📎</button>`);
        a.onclick = async () => { const url = await fattStore.url(x.fattura_path); if (url) window.open(url, '_blank'); else toast('Fattura non disponibile'); };
        actions.appendChild(a);
      }
      const del = el(`<button class="btn ghost sm" title="Elimina">🗑</button>`);
      del.onclick = async () => { if (await confirmDialog('Eliminare questa manutenzione?', { danger: true })) { await manutStore.remove(x.id); toast('Eliminata'); refresh2(container, ctx); } };
      actions.appendChild(del);
      tb.appendChild(tr);
    }
    body.appendChild(wrap);
  }
  container.appendChild(card);
}

async function refresh(view, ctx) { /* placeholder, la route ricarica */ }
async function refresh2(container, ctx) {
  const [mezziList, manut] = await Promise.all([mezziStore.list(), manutStore.list()]);
  renderDiario(container, manut, Object.fromEntries(mezziList.map(m => [m.id, m])), ctx);
}

// ============ GESTIONE FILE + AI ============
async function handleFile(file, mezziList, ctx) {
  const { close } = openModal({
    title: 'Lettura fattura in corso…',
    body: el(`<div style="text-align:center;padding:20px"><div class="spinner"></div>
      <p class="muted" style="margin-top:16px">L'AI sta leggendo <b>${esc(file.name)}</b>…</p></div>`),
  });
  const ai = await leggiFattura(file, mezziList);
  close();
  openManutForm({ mezziList, file, ai }, () => location.reload());
}

// ============ FORM MANUTENZIONE (condiviso) ============
export function openManutForm({ mezziList, mezzo, file, ai }, onSaved) {
  const attivi = mezziList.filter(m => m.attivo !== false);
  const preMezzoId = mezzo ? mezzo.id : (ai && ai.mezzo_id) || '';
  const a = ai || {};
  const body = el(`<div>
    ${ai ? `<div class="banner ${ai._mock ? 'warn' : 'ok'}"><div class="bi">${ai._mock ? '🧪' : '⚡'}</div>
      <div><b>${ai._mock ? 'Dati di esempio (modalità demo)' : 'Dati letti dalla fattura'}</b>
      <div class="small">${ai._mock ? 'In produzione l\'AI di Cloudflare leggerà la fattura reale. Controlla e correggi i campi.' : 'Controlla i campi estratti e correggi se serve.'}</div></div></div>` : ''}
    <div class="field"><label>Mezzo *</label>
      <select id="mezzo"><option value=""></option>
        ${attivi.map(m => `<option value="${m.id}" ${m.id === preMezzoId ? 'selected' : ''}>${esc(m.identificativo)} — ${esc([m.marca, m.modello].filter(Boolean).join(' '))}</option>`).join('')}
      </select>
      ${a.targa && !preMezzoId ? `<div class="hint">Targa rilevata "${esc(a.targa)}" ma non associata a un mezzo: selezionalo manualmente.</div>` : ''}
    </div>
    <div class="form-row">
      <div class="field"><label>Data</label><input type="date" id="data" value="${esc(a.data || todayISO())}"></div>
      <div class="field"><label>Tipo intervento</label>
        <select id="tipo">${TIPI_MANUTENZIONE.map(t => `<option ${t === a.tipo ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
    </div>
    <div class="form-row">
      <div class="field"><label>Fornitore / Officina</label><input type="text" id="fornitore" value="${esc(a.fornitore || '')}"></div>
      <div class="field"><label>Importo (€)</label><input type="number" step="0.01" id="importo" value="${esc(a.importo ?? '')}"></div>
    </div>
    <div class="form-row">
      <div class="field"><label>Km del mezzo (facoltativo)</label><input type="number" id="km" value="${esc(a.km ?? '')}"><div class="hint">Se indicato aggiorna il registro km.</div></div>
      <div class="field"><label>Fattura allegata</label><div style="padding:9px 0">${file ? '📎 ' + esc(file.name) : '<span class="muted">nessun file</span>'}</div></div>
    </div>
    <div class="field"><label>Descrizione</label><textarea id="descrizione" rows="3">${esc(a.descrizione || '')}</textarea></div>
  </div>`);
  const foot = el(`<div style="display:flex;gap:10px"><button class="btn" data-c>Annulla</button><button class="btn primary" data-s>Salva manutenzione</button></div>`);
  const { close } = openModal({ title: file ? 'Conferma manutenzione da fattura' : 'Nuova manutenzione', body, footer: foot, wide: true });
  foot.querySelector('[data-c]').onclick = close;
  foot.querySelector('[data-s]').onclick = async () => {
    const mezzo_id = body.querySelector('#mezzo').value;
    if (!mezzo_id) { toast('Seleziona un mezzo'); return; }
    foot.querySelector('[data-s]').disabled = true;
    try {
      let fattura_path = null, fattura_nome = null;
      if (file) { const up = await fattStore.save(mezzo_id, file); fattura_path = up.path; fattura_nome = up.nome; }
      const km = body.querySelector('#km').value ? Number(body.querySelector('#km').value) : null;
      const data = body.querySelector('#data').value;
      await manutStore.save({
        mezzo_id, data, tipo: body.querySelector('#tipo').value,
        fornitore: body.querySelector('#fornitore').value || null,
        importo: body.querySelector('#importo').value ? Number(body.querySelector('#importo').value) : null,
        descrizione: body.querySelector('#descrizione').value || null,
        km, fattura_path, fattura_nome, dati_ai: ai || null,
      });
      if (km) await lettureStore.save({ mezzo_id, data, km, fonte: 'fattura' });
      close(); toast('Manutenzione salvata' + (file ? ' e fattura archiviata' : ''));
      onSaved && onSaved();
    } catch (e) { toast('Errore: ' + e.message); foot.querySelector('[data-s]').disabled = false; }
  };
}

// ============ TAB PER SINGOLO MEZZO ============
export async function renderManutTab(panel, mezzo, ctx) {
  const [manut, mezziList] = await Promise.all([manutStore.list(mezzo.id), mezziStore.list()]);
  const tot = manut.reduce((s, x) => s + (Number(x.importo) || 0), 0);
  const head = el(`<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
    <p class="muted" style="margin:0">${manut.length} interventi · totale ${fmtEuro(tot)}</p>
    <button class="btn primary sm" data-add>+ Aggiungi manutenzione</button></div>`);
  panel.appendChild(head);
  head.querySelector('[data-add]').addEventListener('click', () =>
    openManutForm({ mezziList, mezzo }, () => reloadTab(panel, mezzo, ctx)));

  if (!manut.length) { panel.appendChild(el(`<div class="empty-state"><div class="big">🧰</div><p>Nessuna manutenzione per questo mezzo.</p></div>`)); return; }
  const wrap = el(`<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr>
    <th>Data</th><th>Tipo</th><th>Fornitore</th><th>Km</th><th style="text-align:right">Importo</th><th></th>
    </tr></thead><tbody></tbody></table></div></div>`);
  const tb = wrap.querySelector('tbody');
  for (const x of manut) {
    const tr = el(`<tr><td>${fmtDate(x.data)}</td><td><span class="chip">${esc(x.tipo || '')}</span></td>
      <td>${esc(x.fornitore || '')}</td><td>${x.km ? fmtKm(x.km) : '—'}</td>
      <td style="text-align:right" class="money">${fmtEuro(x.importo)}</td><td style="text-align:right"></td></tr>`);
    if (x.fattura_path) { const a = el(`<button class="btn ghost sm">📎</button>`); a.onclick = async () => { const u = await fattStore.url(x.fattura_path); if (u) window.open(u, '_blank'); }; tr.lastElementChild.appendChild(a); }
    tb.appendChild(tr);
  }
  panel.appendChild(wrap);
}
async function reloadTab(panel, mezzo, ctx) { clear(panel); await renderManutTab(panel, mezzo, ctx); }
