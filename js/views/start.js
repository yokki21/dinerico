// Bienvenida: seis preguntas y listo.
import { html, raw, num, round2, sum, money, today, addMonths, uid, daysBetween } from '../util.js';
import { update, getState } from '../store.js';
import { FIXED_SUGGEST } from '../model.js';
import { suggestWeekly, WEEKS_PER_MONTH } from '../calc.js';
import { waterfall, paydayForm } from '../actions.js';
import * as cloud from '../cloud.js';
import { loginSheet } from './account.js';

const KEY = 'dinerico2-start';
const fresh = () => ({ name: '', payday: 28, income: '', fixed: [{ name: 'Aportación a casa', amount: '' }], invest: '', investName: '', invested: '', investValue: '', weekly: '', saved: '', months: 6, goalName: '', goalAmount: '', goalMonths: '' });
let step = 0; let d = null;
try { const x = JSON.parse(localStorage.getItem(KEY) || 'null'); if (x?.d) { d = x.d; step = x.step || 0; } } catch { /* */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ d, step })); } catch { /* */ } };
const clear = () => { try { localStorage.removeItem(KEY); } catch { /* */ } };
const v2 = (n) => String(n ?? '').replace('.', ',');
const E = (n) => money(n, undefined, { decimals: 0 });

/** Último día de cobro hasta hoy. */
function lastPayday(day) {
  const t = today(); const iso = addMonths(`${t.slice(0, 7)}-01`, 0, Number(day) || 1);
  return iso > t ? addMonths(iso, -1, Number(day) || 1) : iso;
}
const fixedSum = () => sum(d.fixed, (f) => num(f.amount));

const TOTAL = 6;
function view() {
  if (!d) d = fresh();
  const bar = html`<div class="steps">${Array.from({ length: TOTAL + 1 }, (_, i) => html`<i class="${i <= step ? 'on' : ''}"></i>`)}</div>`;
  const nav = (next = 'Siguiente') => html`<div class="row gap wiz-nav">${step ? html`<button type="button" class="btn ghost" data-back>Atrás</button>` : ''}<span class="flex"></span><button class="btn primary" data-next>${next}</button></div>`;
  const F = (label, inner, hint = '') => html`<label class="field"><span>${label}</span>${inner}${hint ? html`<small>${hint}</small>` : ''}</label>`;
  const M = (name, v, ph = '0') => html`<input name="${name}" data-money inputmode="decimal" autocomplete="off" placeholder="${ph}" value="${v2(v)}">`;
  const inc = num(d.income), fx = fixedSum(), inv = num(d.invest);
  const lp = lastPayday(d.payday); const weeks = daysBetween(lp, addMonths(lp, 1, Number(d.payday) || 28)) / 7;
  const steps = [
    () => html`<div class="wiz-hero"><div class="logo">🪙</div><h1>Dinerico</h1><p>Cobras, apartas lo fijo, vives con un presupuesto semanal y lo que sobra se ahorra.</p></div>
      <ul class="feat"><li>💶 Cada mes me dices cuánto has cobrado y te digo cómo repartirlo.</li><li>📅 Un presupuesto por semana que se repone cada lunes.</li><li>🐷 Una hucha libre para caprichos y ofertas, sin tocar el ahorro.</li><li>📊 Un informe del mes con lo que ha ido bien y qué mejorar.</li></ul>
      <p class="small muted">Son 6 preguntas rápidas.</p>
      ${cloud.configured() && !cloud.currentUser() ? html`<button type="button" class="btn block" data-login>☁️ Ya tengo cuenta: recuperar mis datos</button>` : ''}
      ${nav('Empezar')}`,
    () => html`<h2>¿Cuánto has cobrado?</h2>
      ${F('¿Cómo te llamas?', html`<input name="name" value="${d.name}" placeholder="Opcional">`)}
      ${F('Lo que te ha llegado este mes (neto)', M('income', d.income, 'p. ej. 1.547,24'))}
      ${F('¿Qué día sueles cobrar?', html`<input name="payday" type="number" min="1" max="31" inputmode="numeric" value="${d.payday}">`, 'Tu mes en Dinerico va de un cobro al siguiente.')}
      ${nav()}`,
    () => html`<h2>Gastos fijos</h2><p class="small muted">Lo que pagas sí o sí cada mes y no puedes tocar.</p>
      <div class="chips">${FIXED_SUGGEST.filter((n) => !d.fixed.some((f) => f.name === n)).map((n) => html`<button type="button" class="chip" data-fix="${n}">+ ${n}</button>`)}</div>
      <div class="mt">${d.fixed.map((f, i) => html`<div class="fixrow"><input name="fn${i}" value="${f.name}" placeholder="Concepto"><input name="fa${i}" data-money inputmode="decimal" value="${v2(f.amount)}" placeholder="€/mes"><button type="button" class="icon-btn" data-rm="${i}" aria-label="Quitar">✕</button></div>`)}</div>
      <button type="button" class="btn ghost small" data-fix="">+ Otro</button>
      <p class="small">Total: <b id="ftot">${E(fx)}</b> al mes</p>
      ${nav(d.fixed.length ? 'Siguiente' : 'No tengo')}`,
    () => html`<h2>Inversión</h2><p class="small muted">Si apartas algo para invertir nada más cobrar, ponlo aquí. Si no, déjalo en 0.</p>
      ${F('Cada mes aparto para invertir', M('invest', d.invest))}
      <div id="invx" ${raw(inv ? '' : 'hidden')}>
        ${F('¿En qué?', html`<input name="investName" value="${d.investName}" placeholder="Fondo MSCI World, acciones…">`)}
        <div class="grid2">${F('Ya has metido', M('invested', d.invested))}${F('Vale hoy', M('investValue', d.investValue))}</div></div>
      ${nav()}`,
    () => {
      const sug = inc ? suggestWeekly(inc, fx, inv) : 100;
      const wk = d.weekly === '' ? sug : num(d.weekly);
      return html`<h2>Tu semana</h2><p class="small muted">Lo que te das para el día a día cada semana: comida fuera, ocio, súper, transporte… Se repone cada lunes.</p>
      ${F('Presupuesto semanal', M('weekly', d.weekly === '' ? sug : d.weekly), inc ? `Con lo que cobras te sugiero unos ${E(sug)}: así queda sitio para ahorrar.` : '')}
      <div id="wfbox">${inc ? waterfall({ income: inc, invest: inv, fixed: fx, weekly: wk, weeks }) : ''}</div>
      ${nav()}`;
    },
    () => html`<h2>Tu ahorro</h2>
      ${F('¿Cuánto tienes ya ahorrado para imprevistos?', M('saved', d.saved), 'Será tu colchón. Sin contar lo invertido.')}
      <span class="lbl">¿Cuántos meses de vida quieres cubrir con el colchón?</span>
      <div class="seg">${[3, 6, 9].map((n) => html`<label><input type="radio" name="months" value="${n}" ${raw(Number(d.months) === n ? 'checked' : '')}><span>${n} meses</span></label>`)}</div>
      <small class="muted">3 si tu trabajo es estable; 6 o más si es temporal o tus ingresos varían.</small>
      <h3 class="mt">¿Ahorras para algo concreto? <small class="muted">(opcional)</small></h3>
      ${F('Objetivo', html`<input name="goalName" value="${d.goalName}" placeholder="Máster, coche, viaje…">`)}
      <div class="grid2">${F('¿Cuánto?', M('goalAmount', d.goalAmount))}${F('¿En cuántos meses?', html`<input name="goalMonths" type="number" min="1" inputmode="numeric" value="${d.goalMonths}">`)}</div>
      ${nav()}`,
    () => {
      const wk = num(d.weekly); const avail = inc - inv - fx - wk * weeks;
      return html`<h2>Así queda tu mes</h2>
      ${waterfall({ income: inc, invest: inv, fixed: fx, weekly: wk, weeks })}
      ${avail < 0 ? html`<div class="callout warn mt"><span>⚠️</span><div><small>No te llega: baja el presupuesto semanal o lo que inviertes.</small></div></div>`
        : html`<p class="small mt">${avail / (inc || 1) >= 0.15 || inv ? '¡Bien!' : ''} Al pulsar «Empezar» te propongo cómo repartir esos ${E(avail)} entre colchón${d.goalName ? `, ${d.goalName}` : ''} y hucha libre, y lo ajustas a tu gusto.</p>`}
      <p class="small muted">Ahorro + inversión previstos: ${E(Math.max(0, avail) + inv)} (${inc ? Math.round(((Math.max(0, avail) + inv) / inc) * 100) : 0} % de lo que cobras). Se suele recomendar al menos un 20 %.</p>
      ${nav('Empezar')}`;
    },
  ];
  return html`<div class="wizard">${bar}<form id="wz" class="form">${steps[step]()}</form></div>`;
}

function collect(f) {
  const v = (n) => f.elements[n]?.value;
  for (const k of ['name', 'income', 'payday', 'invest', 'investName', 'invested', 'investValue', 'weekly', 'saved', 'goalName', 'goalAmount', 'goalMonths']) if (f.elements[k]) d[k] = v(k);
  const mo = f.querySelector('[name=months]:checked'); if (mo) d.months = Number(mo.value);
  d.fixed.forEach((x, i) => { if (f.elements['fn' + i]) { x.name = v('fn' + i); x.amount = v('fa' + i); } });
}

function finish() {
  const inc = round2(num(d.income)); const payday = Math.min(31, Math.max(1, Number(d.payday) || 28));
  update((st) => {
    Object.assign(st.settings, {
      name: d.name.trim(), salary: inc, payday, weekly: round2(num(d.weekly)), invest: round2(num(d.invest)), emergencyMonths: Number(d.months) || 6, onboarded: true,
    });
    st.fixed = d.fixed.filter((f) => f.name || num(f.amount)).map((f) => ({ id: uid(), name: f.name || 'Gasto fijo', amount: round2(num(f.amount)) }));
    const col = st.pots.find((p) => p.type === 'colchon'); col.initial = round2(num(d.saved));
    if (num(d.invest) || num(d.invested)) {
      const id = uid(); const invested = round2(num(d.invested));
      st.pots.push({ id, type: 'invest', name: d.investName.trim() || 'Inversión', icon: '📈', initial: invested, value: d.investValue ? round2(num(d.investValue)) : invested, valueDate: today(), valueAt: Date.now() });
      st.settings.investTo = id;
    }
    if (d.goalName.trim()) st.pots.push({ id: uid(), type: 'goal', icon: '🎯', name: d.goalName.trim(), target: round2(num(d.goalAmount)), initial: 0, date: Number(d.goalMonths) ? addMonths(today(), Number(d.goalMonths)) : null });
  });
  const amount = inc; const date = lastPayday(payday);
  step = 0; d = null; clear();
  location.hash = '#/inicio';
  if (amount) setTimeout(() => paydayForm({ amount, date }), 400);
}

function mount(el) {
  const f = el.querySelector('#wz');
  const rerender = () => { save(); el.innerHTML = String(view()); mount(el); window.scrollTo(0, 0); };
  const redraw = () => { collect(f); save(); el.innerHTML = String(view()); mount(el); };
  f.onsubmit = (e) => e.preventDefault();
  f.addEventListener('input', () => {
    collect(f); save();
    const t = el.querySelector('#ftot'); if (t) t.textContent = E(fixedSum());
    const ix = el.querySelector('#invx'); if (ix) ix.hidden = !num(d.invest);
    const wb = el.querySelector('#wfbox'); if (wb && num(d.income)) { const lp = lastPayday(d.payday); wb.innerHTML = String(waterfall({ income: num(d.income), invest: num(d.invest), fixed: fixedSum(), weekly: num(d.weekly), weeks: daysBetween(lp, addMonths(lp, 1, Number(d.payday) || 28)) / 7 })); }
  });
  f.addEventListener('change', () => { collect(f); save(); });
  f.querySelector('[data-next]')?.addEventListener('click', () => {
    collect(f);
    if (step === 1 && !num(d.income)) { f.income.focus(); f.income.placeholder = 'Pon lo que has cobrado'; return; }
    if (step === 4 && d.weekly === '') d.weekly = String(suggestWeekly(num(d.income), fixedSum(), num(d.invest)));
    if (step === TOTAL) { finish(); return; }
    step += 1; rerender();
  });
  f.querySelector('[data-back]')?.addEventListener('click', () => { collect(f); step -= 1; rerender(); });
  f.querySelectorAll('[data-fix]').forEach((b) => { b.onclick = () => { collect(f); d.fixed.push({ name: b.dataset.fix, amount: '' }); redraw(); el.querySelector(`[name=fa${d.fixed.length - 1}]`)?.focus(); }; });
  f.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { collect(f); d.fixed.splice(Number(b.dataset.rm), 1); redraw(); }; });
  f.querySelector('[data-login]')?.addEventListener('click', () => loginSheet({ title: 'Entrar en tu cuenta' }));
}

export const routes = { bienvenida: { title: 'Bienvenida', bare: true, noTop: true, render: () => view(), mount } };
export { getState, lastPayday };
