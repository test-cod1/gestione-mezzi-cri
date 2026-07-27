import { CONFIG } from '../config.js';

// ---------- DOM ----------
export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
export function esc(s) {
  if (s === null || s === undefined) return '';
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

// ---------- Formatting ----------
export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso); if (isNaN(d)) return iso;
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function fmtEuro(n) {
  if (n === null || n === undefined || n === '') return '—';
  return Number(n).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
}
export function fmtKm(n) {
  if (n === null || n === undefined || n === '') return '—';
  return Number(n).toLocaleString('it-IT') + ' km';
}
export function todayISO() { return new Date().toISOString().slice(0, 10); }

// ---------- Stato revisione ----------
// ritorna { level:'ok'|'warn'|'danger'|'scaduta'|'none', giorni, label }
export function statoRevisione(mezzo) {
  const s = mezzo.scadenza_revisione;
  if (!s) return { level: 'none', giorni: null, label: 'Non impostata' };
  const oggi = new Date(); oggi.setHours(0, 0, 0, 0);
  const scad = new Date(s); scad.setHours(0, 0, 0, 0);
  const giorni = Math.round((scad - oggi) / 86400000);
  if (giorni < 0) return { level: 'scaduta', giorni, label: `Scaduta da ${Math.abs(giorni)} gg` };
  if (giorni <= CONFIG.alert.giorniAvvisoRosso) return { level: 'danger', giorni, label: `Scade tra ${giorni} gg` };
  if (giorni <= CONFIG.alert.giorniAvvisoGiallo) return { level: 'warn', giorni, label: `Scade tra ${giorni} gg` };
  return { level: 'ok', giorni, label: `Tra ${giorni} gg` };
}
export function chipRevisione(mezzo) {
  const r = statoRevisione(mezzo);
  const map = { ok: 'ok', warn: 'warn', danger: 'danger', scaduta: 'danger', none: '' };
  const icon = { ok: '✓', warn: '⚠', danger: '⚠', scaduta: '✕', none: '–' };
  return `<span class="chip ${map[r.level]}">${icon[r.level]} Revisione: ${esc(r.label)}</span>`;
}

// ---------- Toast ----------
let toastT;
export function toast(msg) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const t = el(`<div class="toast">${esc(msg)}</div>`);
  document.body.appendChild(t);
  clearTimeout(toastT);
  toastT = setTimeout(() => t.remove(), 2800);
}

// ---------- Modal ----------
export function openModal({ title, body, footer, wide }) {
  const back = el(`<div class="modal-back"></div>`);
  const modal = el(`<div class="modal" ${wide ? 'style="max-width:820px"' : ''}>
    <div class="m-h"><h3>${esc(title)}</h3><button class="btn ghost sm" data-x>✕</button></div>
    <div class="m-b"></div>
    <div class="m-f"></div>
  </div>`);
  modal.querySelector('.m-b').append(body);
  if (footer) modal.querySelector('.m-f').append(footer); else modal.querySelector('.m-f').remove();
  back.appendChild(modal);
  const close = () => back.remove();
  back.addEventListener('click', e => { if (e.target === back) close(); });
  modal.querySelector('[data-x]').addEventListener('click', close);
  document.body.appendChild(back);
  return { close, modal, back };
}

// ---------- confirm ----------
export function confirmDialog(msg, { danger } = {}) {
  return new Promise(res => {
    const body = el(`<p style="margin:0">${esc(msg)}</p>`);
    const foot = el(`<div style="display:flex;gap:10px">
      <button class="btn" data-no>Annulla</button>
      <button class="btn ${danger ? 'danger' : 'primary'}" data-yes>Conferma</button></div>`);
    const { close } = openModal({ title: 'Conferma', body, footer: foot });
    foot.querySelector('[data-no]').onclick = () => { close(); res(false); };
    foot.querySelector('[data-yes]').onclick = () => { close(); res(true); };
  });
}
