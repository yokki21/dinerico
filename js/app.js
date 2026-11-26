// Arranque, enrutado y sincronización.
import * as store from './store.js';
import * as cloud from './cloud.js';
import { setHidden, esc } from './util.js';
import { toast, closeAllSheets, sheet } from './ui.js';
import { expenseForm } from './actions.js';
import { needsPayday } from './calc.js';
import * as home from './views/home.js';
import * as gastos from './views/gastos.js';
import * as ahorro from './views/ahorro.js';
import * as informe from './views/informe.js';
import * as ajustes from './views/ajustes.js';
import * as start from './views/start.js';

const ROUTES = { ...home.routes, ...gastos.routes, ...ahorro.routes, ...informe.routes, ...ajustes.routes, ...start.routes };
let current = null;

function applyTheme(s) {
  const t = s?.settings.theme || 'auto';
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0f1320' : '#f5f6fa');
}
const parseHash = () => { const [name, ...params] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent); return { name: name || 'inicio', params }; };

function render() {
  const s = store.getState(); if (!s) return;
  setHidden(s.settings.hideAmounts);
  let { name, params } = parseHash();
  if (!s.settings.onboarded && name !== 'bienvenida') { location.replace('#/bienvenida'); return; }
  if (s.settings.onboarded && name === 'bienvenida') { location.replace('#/inicio'); return; }
  const r = ROUTES[name] || ROUTES.inicio; if (!ROUTES[name]) name = 'inicio';
  const same = current === location.hash; const y = same ? window.scrollY : 0;
  document.body.dataset.view = name;
  document.getElementById('title').textContent = r.title;
  document.getElementById('back').hidden = !r.back;
  document.querySelector('.top').hidden = !!r.noTop;
  document.querySelector('.tabs').hidden = !!r.bare; document.getElementById('fab').hidden = !!r.bare;
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === name));
  document.getElementById('eye').textContent = s.settings.hideAmounts ? '🙈' : '👁️';
  const dot = document.getElementById('dot'); dot.hidden = !needsPayday(s);
  const el = document.getElementById('view');
  const act = document.activeElement; const focusSel = act && el.contains(act) && act.name ? `[name="${CSS.escape(act.name)}"]` : null;
  try { el.innerHTML = String(r.render(s, params)); r.mount?.(el, s, params); if (focusSel && same) el.querySelector(focusSel)?.focus({ preventScroll: true }); }
  catch (e) { console.error(e); el.innerHTML = `<div class="card"><h3>Algo ha fallado</h3><p class="small">${esc(e.message)}</p><a class="btn" href="#/inicio">Volver</a></div>`; }
  current = location.hash; window.scrollTo(0, y);
}

// ---------- Nube ----------
let lastSync = 0;
async function syncNow({ prefer = null, quiet = true } = {}) {
  if (!cloud.currentUser()) return;
  lastSync = Date.now();
  try {
    await store.save();
    const r = await cloud.reconcile({ prefer });
    if (r?.conflict) return conflict(r);
    if (r === 'adopted') { try { localStorage.removeItem('dinerico2-start'); } catch { /* */ } toast('Datos cargados de tu cuenta', 'ok'); }
    else if (!quiet) toast(r === 'uploaded' ? 'Datos subidos a tu cuenta' : 'Todo sincronizado', 'ok');
    render();
  } catch (e) { if (!quiet) toast(e.message, 'warn'); }
}
function conflict(r) {
  const f = (iso) => new Date(iso).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
  sheet('¿Qué datos conservo?', `<p>Hay cambios en este dispositivo y en tu cuenta que no se han sincronizado entre sí.</p>
    <div class="list card flush"><button class="li" data-p="local"><span class="ic">📱</span><span class="tx"><b>Los de este dispositivo</b><small>${f(r.local)}</small></span></button>
    <button class="li" data-p="remote"><span class="ic">☁️</span><span class="tx"><b>Los de la nube</b><small>${f(r.remote)}</small></span></button></div>`, (el, close) => {
    el.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => { close(); syncNow({ prefer: b.dataset.p, quiet: false }); }; });
  });
}
function startCloud() {
  if (!cloud.configured()) return;
  store.onPersist((rec) => cloud.queueUpload(rec));
  cloud.onStatus(() => { if (parseHash().name === 'ajustes') render(); });
  let prev;
  cloud.onUser((u) => { const was = prev; prev = u?.uid || null; if (u && was !== u.uid) syncNow(); else render(); });
  cloud.init();
}

async function boot() {
  await store.boot(); // esta versión no usa PIN
  applyTheme(store.getState());
  let pending = null;
  store.onChange(() => { applyTheme(store.getState()); clearTimeout(pending); pending = setTimeout(render, 30); });
  window.addEventListener('hashchange', () => { closeAllSheets(); render(); });
  document.getElementById('fab').onclick = () => expenseForm();
  document.getElementById('eye').onclick = () => store.update((st) => { st.settings.hideAmounts = !st.settings.hideAmounts; });
  document.getElementById('back').onclick = () => (history.length > 1 ? history.back() : (location.hash = '#/inicio'));
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme(store.getState()));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { store.save().catch(() => {}); return; }
    // Al volver no se redibuja: así no se pierde lo que estuvieras escribiendo
    if (Date.now() - lastSync > 30000) syncNow();
  });
  window.addEventListener('online', () => syncNow());
  window.addEventListener('dinerico:sync', (e) => syncNow(e.detail || {}));
  document.getElementById('app').hidden = false;
  const s = store.getState();
  if (!location.hash) location.replace(s.settings.onboarded ? '#/inicio' : '#/bienvenida');
  render();
  startCloud();
  store.requestPersistence();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
}
boot().catch((e) => { document.body.innerHTML = `<div style="padding:24px;font-family:sans-serif"><h2>No se pudo abrir Dinerico</h2><p>${esc(e.message)}</p></div>`; });
