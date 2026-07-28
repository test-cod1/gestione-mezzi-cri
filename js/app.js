import { initStore, auth, mezzi as mezziStore, MODE } from './data/store.js';
import { el, clear, statoRevisione } from './lib/ui.js';
import { renderLogin } from './views/auth.js';
import { renderDashboard } from './views/dashboard.js';
import { renderMezziList, renderMezzoDetail } from './views/mezzi.js';
import { renderManutenzioni } from './views/manutenzioni.js';
import { renderAnalisi } from './views/analisi.js';
import { renderDismessi } from './views/dismessi.js';

const app = document.getElementById('app');
let currentUser = null;

const NAV = [
  { id: 'dashboard', icon: '📊', label: 'Dashboard' },
  { id: 'mezzi', icon: '🚐', label: 'Mezzi' },
  { id: 'manutenzioni', icon: '🧰', label: 'Manutenzioni' },
  { id: 'analisi', icon: '📈', label: 'Analisi costi' },
  { id: 'dismessi', icon: '🗄️', label: 'Demoliti/Trasferiti' },
];

async function boot() {
  await initStore();
  currentUser = await auth.current();
  if (!currentUser) {
    renderLogin(app, async () => { currentUser = await auth.current(); startApp(); });
    return;
  }
  startApp();
}

let _routerBound = false;
function startApp() {
  renderShell();
  if (!_routerBound) { window.addEventListener('hashchange', route); _routerBound = true; }
  if (!location.hash) location.hash = '#/dashboard';
  route();
}

function renderShell() {
  clear(app);
  const layout = el(`<div class="layout">
    <aside class="sidebar">
      <div class="brand"><div class="logo">✚</div><div><b>Gestione Mezzi</b><span>Croce Rossa Italiana</span></div></div>
      <nav class="nav"></nav>
      <div class="foot">
        <div class="who">${currentUser.nome || currentUser.email}</div>
        <div>${currentUser.ruolo || ''} · ${MODE === 'local' ? 'modalità locale' : 'cloud'}</div>
        <button data-logout>Esci</button>
      </div>
    </aside>
    <main class="main" id="view"></main>
  </div>`);
  const nav = layout.querySelector('.nav');
  for (const n of NAV) {
    nav.appendChild(el(`<a href="#/${n.id}" data-nav="${n.id}"><span class="ic">${n.icon}</span><span class="txt">${n.label}</span></a>`));
  }
  layout.querySelector('[data-logout]').addEventListener('click', async () => { await auth.signOut(); location.hash = ''; location.reload(); });
  app.appendChild(layout);
}

async function updateAlertBadge() {
  try {
    const list = await mezziStore.list();
    const n = list.filter(m => m.attivo !== false).map(statoRevisione)
      .filter(r => r.level === 'danger' || r.level === 'scaduta').length;
    document.querySelectorAll('[data-nav="dashboard"] .badge').forEach(b => b.remove());
    if (n > 0) document.querySelector('[data-nav="dashboard"]').appendChild(el(`<span class="badge">${n}</span>`));
  } catch {}
}

function setActive(id) {
  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('active', a.dataset.nav === id));
}

async function route() {
  const view = document.getElementById('view');
  if (!view) return;
  const hash = location.hash.replace(/^#\//, '') || 'dashboard';
  const [section, param] = hash.split('/');
  setActive(section);
  clear(view);
  view.appendChild(el('<div class="spinner" style="margin-top:60px"></div>'));
  const ctx = { user: currentUser, go: (h) => { location.hash = h; }, refreshBadge: updateAlertBadge };
  try {
    clear(view);
    if (section === 'dashboard') await renderDashboard(view, ctx);
    else if (section === 'mezzi' && param) await renderMezzoDetail(view, param, ctx);
    else if (section === 'mezzi') await renderMezziList(view, ctx);
    else if (section === 'manutenzioni') await renderManutenzioni(view, ctx);
    else if (section === 'analisi') await renderAnalisi(view, ctx);
    else if (section === 'dismessi') await renderDismessi(view, ctx);
    else await renderDashboard(view, ctx);
  } catch (e) {
    clear(view);
    view.appendChild(el(`<div class="empty-state"><div class="big">⚠️</div><p>Errore: ${e.message}</p></div>`));
    console.error(e);
  }
  updateAlertBadge();
}

boot();

// Registrazione service worker (PWA installabile)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(err => console.warn('SW non registrato:', err));
  });
}
