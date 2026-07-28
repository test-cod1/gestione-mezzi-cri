import { mezzi as mezziStore, manutenzioni as manutStore } from '../data/store.js';
import { el, esc, fmtDate, fmtEuro, statoRevisione } from '../lib/ui.js';

export async function renderDashboard(view, ctx) {
  const [tutti, manut] = await Promise.all([mezziStore.list(), manutStore.list()]);
  const attivi = tutti.filter(m => m.attivo !== false);

  const conStato = attivi.map(m => ({ m, r: statoRevisione(m) }));
  const scadute = conStato.filter(x => x.r.level === 'scaduta');
  const rosse = conStato.filter(x => x.r.level === 'danger');
  const gialle = conStato.filter(x => x.r.level === 'warn');
  const operativi = attivi.filter(m => (m.stato || '').toLowerCase().includes('operativ')).length;
  const speseTot = manut.reduce((s, x) => s + (Number(x.importo) || 0), 0);
  const anno = new Date().getFullYear();
  const speseAnno = manut.filter(x => (x.data || '').startsWith(String(anno))).reduce((s, x) => s + (Number(x.importo) || 0), 0);

  view.appendChild(el(`<div class="page-head">
    <div><h1>Dashboard</h1><p>Panoramica flotta e scadenze revisioni</p></div>
    <a class="btn primary" href="#/mezzi">Vai ai mezzi →</a>
  </div>`));

  // Stat cards
  const stats = el(`<div class="grid stats" style="margin-bottom:22px"></div>`);
  stats.append(
    stat('Mezzi attivi', attivi.length, `${operativi} operativi`, 'accent'),
    stat('Revisioni critiche', scadute.length + rosse.length, `${scadute.length} scadute · ${rosse.length} entro 30gg`),
    stat('In scadenza', gialle.length, 'entro 60 giorni'),
    stat('Spesa ' + anno, fmtEuro(speseAnno), `totale storico ${fmtEuro(speseTot)}`),
  );
  view.appendChild(stats);

  // Alert list
  const criticita = [...scadute, ...rosse, ...gialle]
    .sort((a, b) => (a.r.giorni ?? 1e9) - (b.r.giorni ?? 1e9));

  const card = el(`<div class="card"><div class="card-h">Scadenze revisione da controllare
    <span class="chip ${criticita.length ? 'danger' : 'ok'}">${criticita.length} mezzi</span></div>
    <div class="card-b" style="padding:0"></div></div>`);
  const body = card.querySelector('.card-b');

  if (!criticita.length) {
    body.appendChild(el(`<div class="empty-state" style="padding:36px"><div class="big">✅</div><p>Nessuna revisione in scadenza nei prossimi ${60} giorni.</p></div>`));
  } else {
    const wrap = el(`<div class="tbl-wrap"><table class="tbl">
      <thead><tr><th>Mezzo</th><th>Tipo</th><th>Sede</th><th>Ultima revisione</th><th>Scadenza</th><th>Stato</th></tr></thead>
      <tbody></tbody></table></div>`);
    const tb = wrap.querySelector('tbody');
    for (const { m, r } of criticita) {
      const cls = r.level === 'warn' ? 'warn' : 'danger';
      const dot = r.level === 'warn' ? 'warn' : 'danger';
      const tr = el(`<tr style="cursor:pointer">
        <td><b>${esc(m.identificativo || '—')}</b>${m.selettiva_cri ? ` <span class="chip">Sel. ${esc(m.selettiva_cri)}</span>` : ''}</td>
        <td>${esc(m.tipo_mezzo || '')}</td>
        <td>${esc(m.parco || '')}</td>
        <td>${fmtDate(m.ultima_revisione) || '—'}</td>
        <td><b>${fmtDate(m.scadenza_revisione) || '—'}</b></td>
        <td><span class="chip ${cls}"><span class="dot ${dot}"></span>${esc(r.label)}</span></td>
      </tr>`);
      tr.addEventListener('click', () => ctx.go(`#/mezzi/${m.id}`));
      tb.appendChild(tr);
    }
    body.appendChild(wrap);
  }
  view.appendChild(card);
}

function stat(k, v, s, cls = '') {
  return el(`<div class="stat ${cls}"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div><div class="s">${esc(s)}</div></div>`);
}
