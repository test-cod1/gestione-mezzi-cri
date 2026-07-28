import { mezzi as mezziStore, letture as lettureStore } from '../data/store.js';
import { CAMPI_MEZZO } from '../data/fields.js';
import { el, esc, clear, fmtDate, fmtKm, toast, openModal, confirmDialog, statoRevisione, chipRevisione, todayISO } from '../lib/ui.js';
import { renderManutTab } from './manutenzioni.js';

// ============ LISTA ============
export async function renderMezziList(view, ctx) {
  const tutti = (await mezziStore.list()).filter(m => m.attivo !== false);

  view.appendChild(el(`<div class="page-head">
    <div><h1>Mezzi</h1><p>${tutti.length} mezzi attivi · <a href="#/dismessi">vedi demoliti/trasferiti →</a></p></div>
    <button class="btn primary" data-new>+ Nuovo mezzo</button>
  </div>`));

  const parchi = [...new Set(tutti.map(m => m.parco).filter(Boolean))].sort();
  const toolbar = el(`<div class="toolbar">
    <div class="search"><input type="text" id="q" placeholder="Cerca per targa, marca, modello, tipo…"></div>
    <select id="fParco"><option value="">Tutte le sedi</option>${parchi.map(p => `<option>${esc(p)}</option>`).join('')}</select>
    <select id="fStato">
      <option value="attivi">Tutti i mezzi</option>
      <option value="revisione">Revisione critica</option>
    </select>
  </div>`);
  view.appendChild(toolbar);

  const grid = el(`<div class="grid mezzi-grid"></div>`);
  view.appendChild(grid);

  function apply() {
    const q = toolbar.querySelector('#q').value.toLowerCase().trim();
    const fParco = toolbar.querySelector('#fParco').value;
    const fStato = toolbar.querySelector('#fStato').value;
    let list = tutti.slice();
    if (fStato === 'revisione') list = list.filter(m => ['danger', 'scaduta'].includes(statoRevisione(m).level));
    if (fParco) list = list.filter(m => m.parco === fParco);
    if (q) list = list.filter(m => [m.identificativo, m.marca, m.modello, m.tipo_mezzo, m.allestimento, m.uso, m.selettiva_cri]
      .some(v => (v || '').toString().toLowerCase().includes(q)));
    clear(grid);
    if (!list.length) { grid.appendChild(el(`<div class="empty-state" style="grid-column:1/-1"><div class="big">🔍</div><p>Nessun mezzo trovato.</p></div>`)); return; }
    for (const m of list) grid.appendChild(mezzoCard(m, ctx));
  }
  toolbar.querySelector('#q').addEventListener('input', apply);
  toolbar.querySelector('#fParco').addEventListener('change', apply);
  toolbar.querySelector('#fStato').addEventListener('change', apply);
  apply();

  view.querySelector('[data-new]').addEventListener('click', () => {
    mezzoForm(null, ctx, async (saved) => ctx.go(`#/mezzi/${saved.id}`));
  });
}

function mezzoCard(m, ctx) {
  const r = statoRevisione(m);
  const dot = { ok: 'ok', warn: 'warn', danger: 'danger', scaduta: 'danger', none: 'muted' }[r.level];
  const card = el(`<div class="mezzo-card">
    <div class="mc-top">
      <div>
        <div class="plate-row">
          <span class="plate">${esc(m.identificativo || '—')}</span>
          ${m.selettiva_cri ? `<span class="plate-sel"><span class="lbl">Sel.</span>${esc(m.selettiva_cri)}</span>` : ''}
        </div>
        <div class="sub">${esc([m.marca, m.modello].filter(Boolean).join(' ')) || '—'}</div>
      </div>
      ${m.uso ? `<span class="chip red">${esc(m.uso)}</span>` : ''}
    </div>
    <div class="mc-body">
      ${m.tipo_mezzo ? `<span class="chip">${esc(m.tipo_mezzo)}</span>` : ''}
      ${m.parco ? `<span class="chip">📍 ${esc(m.parco)}</span>` : ''}
      ${m.alimentazione ? `<span class="chip">${esc(m.alimentazione)}</span>` : ''}
    </div>
    <div class="mc-rev"><span class="dot ${dot}"></span> Revisione: ${esc(fmtDate(m.scadenza_revisione) || 'non impostata')} · ${esc(r.label)}</div>
  </div>`);
  card.addEventListener('click', () => ctx.go(`#/mezzi/${m.id}`));
  return card;
}

// ============ DETTAGLIO ============
export async function renderMezzoDetail(view, id, ctx) {
  const m = await mezziStore.get(id);
  if (!m) { view.appendChild(el(`<div class="empty-state"><div class="big">🚫</div><p>Mezzo non trovato.</p><a class="btn" href="#/mezzi">← Torna ai mezzi</a></div>`)); return; }

  const head = el(`<div>
    <a class="btn ghost sm" href="#/mezzi" style="margin-bottom:12px">← Tutti i mezzi</a>
    <div class="detail-head">
      <div>
        <div class="big-plate-row">
          <div class="big-plate">${esc(m.identificativo || '—')}</div>
          ${m.selettiva_cri ? `<div class="big-plate-sel"><span class="lbl">Selettiva</span>${esc(m.selettiva_cri)}</div>` : ''}
        </div>
        <div class="muted">${esc([m.marca, m.modello].filter(Boolean).join(' '))} ${m.tipo_mezzo ? '· ' + esc(m.tipo_mezzo) : ''}</div>
        <div style="margin-top:8px">${chipRevisione(m)} ${m.stato ? `<span class="chip">${esc(m.stato)}</span>` : ''}</div>
      </div>
      <div style="margin-left:auto;display:flex;gap:8px">
        <button class="btn" data-edit>✏️ Modifica</button>
        <button class="btn danger sm" data-del>Elimina</button>
      </div>
    </div>
  </div>`);
  view.appendChild(head);

  const tabsWrap = el(`<div class="tabs">
    <button data-tab="info" class="active">Scheda</button>
    <button data-tab="manut">Manutenzioni</button>
    <button data-tab="km">Chilometri</button>
  </div>`);
  view.appendChild(tabsWrap);
  const panel = el(`<div></div>`);
  view.appendChild(panel);

  async function show(tab) {
    tabsWrap.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    clear(panel);
    if (tab === 'info') panel.appendChild(schedaInfo(m));
    else if (tab === 'manut') await renderManutTab(panel, m, ctx);
    else if (tab === 'km') await kmTab(panel, m, ctx);
  }
  tabsWrap.querySelectorAll('button').forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
  show('info');

  head.querySelector('[data-edit]').addEventListener('click', () =>
    mezzoForm(m, ctx, async () => ctx.go(`#/mezzi/${id}`) || location.reload()));
  head.querySelector('[data-del]').addEventListener('click', async () => {
    if (await confirmDialog(`Eliminare il mezzo ${m.identificativo}? L'operazione non è reversibile.`, { danger: true })) {
      await mezziStore.remove(id); toast('Mezzo eliminato'); ctx.go('#/mezzi');
    }
  });
}

function schedaInfo(m) {
  const wrap = el('<div></div>');
  for (const grp of CAMPI_MEZZO) {
    const cells = grp.fields.map(f => {
      let v = m[f.key];
      if (f.type === 'date') v = fmtDate(v);
      const empty = v === null || v === undefined || v === '';
      return `<div class="cell"><div class="k">${esc(f.label)}</div><div class="v ${empty ? 'empty' : ''}">${empty ? '—' : esc(v)}</div></div>`;
    }).join('');
    wrap.appendChild(el(`<h3 style="margin:22px 0 10px;font-size:14px;color:var(--ink-soft);text-transform:uppercase;letter-spacing:.04em">${esc(grp.group)}</h3>`));
    wrap.appendChild(el(`<div class="info-grid">${cells}</div>`));
  }
  return wrap;
}

// ============ TAB CHILOMETRI ============
async function kmTab(panel, m, ctx) {
  const list = await lettureStore.list(m.id);
  const head = el(`<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
    <p class="muted" style="margin:0">Registro letture contachilometri. Usato per il calcolo del costo/km.</p>
    <button class="btn primary sm" data-add>+ Aggiungi lettura</button></div>`);
  panel.appendChild(head);

  if (!list.length) {
    panel.appendChild(el(`<div class="empty-state"><div class="big">🧭</div><p>Nessuna lettura registrata.</p></div>`));
  } else {
    const wrap = el(`<div class="card"><div class="tbl-wrap"><table class="tbl">
      <thead><tr><th>Data</th><th>Km</th><th>Fonte</th></tr></thead><tbody></tbody></table></div></div>`);
    const tb = wrap.querySelector('tbody');
    for (const l of list) tb.appendChild(el(`<tr><td>${fmtDate(l.data)}</td><td class="money">${fmtKm(l.km)}</td><td><span class="chip">${esc(l.fonte)}</span></td></tr>`));
    panel.appendChild(wrap);
  }

  head.querySelector('[data-add]').addEventListener('click', () => {
    const body = el(`<div>
      <div class="field"><label>Data</label><input type="date" id="d" value="${todayISO()}"></div>
      <div class="field"><label>Chilometri</label><input type="number" id="km" placeholder="es. 125000"></div>
    </div>`);
    const foot = el(`<div style="display:flex;gap:10px"><button class="btn" data-c>Annulla</button><button class="btn primary" data-s>Salva</button></div>`);
    const { close } = openModal({ title: 'Nuova lettura km', body, footer: foot });
    foot.querySelector('[data-c]').onclick = close;
    foot.querySelector('[data-s]').onclick = async () => {
      const km = Number(body.querySelector('#km').value);
      if (!km) { toast('Inserisci i km'); return; }
      await lettureStore.save({ mezzo_id: m.id, data: body.querySelector('#d').value, km, fonte: 'manuale' });
      close(); toast('Lettura salvata'); kmTabReload(panel, m, ctx);
    };
  });
}
async function kmTabReload(panel, m, ctx) { clear(panel); await kmTab(panel, m, ctx); }

// ============ FORM MEZZO ============
export function mezzoForm(m, ctx, onSaved, opts = {}) {
  const isNew = !m;
  const data = m ? { ...m } : {};
  const body = el('<form id="mf"></form>');
  for (const grp of CAMPI_MEZZO) {
    body.appendChild(el(`<h3 style="margin:16px 0 8px;font-size:13px;color:var(--ink-soft);text-transform:uppercase;letter-spacing:.04em">${esc(grp.group)}</h3>`));
    const row = el('<div class="form-row"></div>');
    for (const f of grp.fields) {
      const val = data[f.key] ?? '';
      let input;
      if (f.type === 'select') input = `<select name="${f.key}"><option value=""></option>${f.options.map(o => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      else if (f.type === 'textarea') input = `<textarea name="${f.key}" rows="3">${esc(val)}</textarea>`;
      else input = `<input type="${f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}" name="${f.key}" value="${esc(val)}">`;
      const field = el(`<div class="field" ${f.full ? 'style="grid-column:1/-1"' : ''}><label>${esc(f.label)}${f.required ? ' *' : ''}</label>${input}</div>`);
      row.appendChild(field);
    }
    body.appendChild(row);
  }
  const foot = el(`<div style="display:flex;gap:10px"><button class="btn" type="button" data-c>Annulla</button><button class="btn primary" type="button" data-s>Salva mezzo</button></div>`);
  const { close } = openModal({ title: isNew ? 'Nuovo mezzo' : `Modifica ${m.identificativo}`, body, footer: foot, wide: true });
  foot.querySelector('[data-c]').onclick = close;
  foot.querySelector('[data-s]').onclick = async () => {
    const fd = new FormData(body);
    const rec = m ? { ...m } : {};
    for (const [k, v] of fd.entries()) rec[k] = v === '' ? null : v;
    if (!rec.identificativo) { toast('Identificativo obbligatorio'); return; }
    if (isNew) rec.attivo = opts.defaultAttivo !== undefined ? opts.defaultAttivo : true;
    try { const saved = await mezziStore.save(rec); close(); toast('Mezzo salvato'); onSaved && onSaved(saved); }
    catch (e) { toast('Errore: ' + e.message); }
  };
}
