import { mezzi as mezziStore } from '../data/store.js';
import { el, esc, clear, toast, openModal, confirmDialog } from '../lib/ui.js';
import { mezzoForm } from './mezzi.js';

// Sezione dedicata ai mezzi non più in flotta (demoliti, rottamati, trasferiti ad altre sedi).
// Corrisponde ai mezzi con attivo=false — quelli importati dal foglio "Dismessi"
// dell'Excel avevano colonne organizzate diversamente, quindi qui i dati storici
// vengono mostrati come sono stati recuperati, senza forzarli nello schema standard.

export async function renderDismessi(view, ctx) {
  const tutti = await mezziStore.list();
  const dismessi = tutti.filter(m => m.attivo === false);

  view.appendChild(el(`<div class="page-head">
    <div><h1>Demoliti / Trasferiti</h1><p>${dismessi.length} mezzi non più in flotta</p></div>
    <button class="btn primary" data-new>+ Aggiungi mezzo</button>
  </div>`));

  view.appendChild(el(`<div class="banner ok" style="margin-bottom:18px">
    <div class="bi">🗄️</div>
    <div><b>Archivio storico</b>
      <div class="small">Mezzi demoliti, rottamati o trasferiti ad altre sedi. Non compaiono negli alert revisioni né nell'analisi costi della flotta attiva.</div>
    </div>
  </div>`));

  const toolbar = el(`<div class="toolbar">
    <div class="search"><input type="text" id="q" placeholder="Cerca per identificativo o stato…"></div>
  </div>`);
  view.appendChild(toolbar);

  const listWrap = el('<div></div>');
  view.appendChild(listWrap);

  function apply() {
    const q = toolbar.querySelector('#q').value.toLowerCase().trim();
    let list = dismessi;
    if (q) list = list.filter(m => [m.identificativo, m.stato, m.note].some(v => (v || '').toLowerCase().includes(q)));
    renderList(listWrap, list, ctx);
  }
  toolbar.querySelector('#q').addEventListener('input', apply);
  apply();

  view.querySelector('[data-new]').addEventListener('click', () => {
    mezzoForm(null, ctx, () => { toast('Mezzo aggiunto'); ctx.go('#/dismessi') || location.reload(); }, { defaultAttivo: false });
  });
}

function renderList(container, list, ctx) {
  clear(container);
  if (!list.length) {
    container.appendChild(el(`<div class="empty-state"><div class="big">🗄️</div><p>Nessun mezzo trovato.</p></div>`));
    return;
  }
  const card = el(`<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr>
    <th>Identificativo</th><th>Stato</th><th>Dati storici</th><th></th>
  </tr></thead><tbody></tbody></table></div></div>`);
  const tb = card.querySelector('tbody');
  for (const m of list) {
    const raw = (m.note || '').replace(/^Dati storici:\s*/, '');
    const preview = raw ? (raw.length > 80 ? raw.slice(0, 80) + '…' : raw) : '—';
    const tr = el(`<tr>
      <td><b>${esc(m.identificativo || '—')}</b></td>
      <td><span class="chip">${esc(m.stato || 'Dismesso')}</span></td>
      <td class="muted">${esc(preview)}</td>
      <td style="text-align:right;white-space:nowrap"></td>
    </tr>`);
    const actions = tr.lastElementChild;
    const view = el(`<button class="btn ghost sm" title="Dettagli">🔍</button>`);
    view.addEventListener('click', () => showDetail(m));
    actions.appendChild(view);
    const edit = el(`<button class="btn ghost sm" title="Modifica">✏️</button>`);
    edit.addEventListener('click', () => mezzoForm(m, ctx, () => { toast('Salvato'); ctx.go('#/dismessi') || location.reload(); }, { defaultAttivo: false }));
    actions.appendChild(edit);
    const del = el(`<button class="btn ghost sm" title="Elimina">🗑</button>`);
    del.addEventListener('click', async () => {
      if (await confirmDialog(`Eliminare definitivamente ${m.identificativo}? L'operazione non è reversibile.`, { danger: true })) {
        await mezziStore.remove(m.id); toast('Eliminato'); ctx.go('#/dismessi'); location.reload();
      }
    });
    actions.appendChild(del);
    tb.appendChild(tr);
  }
  container.appendChild(card);
}

function showDetail(m) {
  const raw = (m.note || '').replace(/^Dati storici:\s*/, '');
  const items = raw.split('|').map(s => s.trim()).filter(Boolean);
  const body = el(`<div>
    <div class="info-grid" style="margin-bottom:16px">
      <div class="cell"><div class="k">Identificativo</div><div class="v">${esc(m.identificativo || '—')}</div></div>
      <div class="cell"><div class="k">Stato</div><div class="v">${esc(m.stato || '—')}</div></div>
    </div>
    ${items.length
      ? `<h3 style="margin:0 0 8px;font-size:13px;color:var(--ink-soft);text-transform:uppercase;letter-spacing:.04em">Dati storici dal registro Excel</h3>
         <p class="muted" style="font-size:12.5px;margin:0 0 10px">Il foglio originale aveva colonne non uniformi per questi mezzi: i valori sono elencati così come recuperati, senza essere forzati nei campi standard.</p>
         <div class="info-grid">${items.map(i => `<div class="cell"><div class="v">${esc(i)}</div></div>`).join('')}</div>`
      : '<p class="muted">Nessun dato storico disponibile.</p>'}
  </div>`);
  openModal({ title: m.identificativo || 'Mezzo dismesso', body, wide: true });
}
