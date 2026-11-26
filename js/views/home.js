// Inicio: la semana, el mes y tus bolsas de un vistazo.
import { html, raw, money, fmtDate, sum, today, addDays } from '../util.js';
import {
  weekInfo, monthAt, monthInfo, needsPayday, potBalance, colchonPot, huchaPot, colchonTarget, investInfo, goalInfo, fixedTotal,
} from '../calc.js';
import { progress } from '../charts.js';
import { catOf } from '../model.js';
import { expenseForm, paydayForm, waterfall, moveForm } from '../actions.js';

export function expenseRow(s, e) {
  const c = catOf(e.cat);
  return html`<button class="li" data-exp="${e.id}"><span class="ic">${c.icon}</span><span class="tx"><b>${e.note || c.name}</b><small>${fmtDate(e.date)}${e.from === 'hucha' ? ' · 🐷 hucha' : ''}</small></span><span class="amt">−${money(e.amount)}</span></button>`;
}
export const bindExpenses = (el, s) => el.querySelectorAll('[data-exp]').forEach((b) => { b.onclick = () => expenseForm(s.expenses.find((e) => e.id === b.dataset.exp)); });

function home(s) {
  const w = weekInfo(s); const m = monthAt(s); const mi = m ? monthInfo(s, m) : null;
  const col = colchonPot(s), hu = huchaPot(s);
  const cb = potBalance(s, col), hb = potBalance(s, hu), ct = colchonTarget(s);
  const invs = s.pots.filter((p) => p.type === 'invest' && !p.closed).map((p) => investInfo(s, p));
  const invV = sum(invs, (x) => x.value), invG = sum(invs, (x) => x.gain);
  const goals = s.pots.filter((p) => p.type === 'goal' && !p.closed).map((g) => goalInfo(s, g));
  const recent = [...s.expenses].sort((a, b) => b.date.localeCompare(a.date) || 0).slice(0, 5);
  const isMonday = new Date().getDay() === 1;
  const level = w.left < 0 ? 'over' : w.ratio > 0.8 ? 'warn' : 'ok';
  return html`
  ${needsPayday(s) ? html`<button class="card payday" data-payday><span>💶</span><div><b>${m ? '¿Ya has cobrado?' : 'Registra lo que has cobrado'}</b><small>Te digo cómo repartirlo</small></div><span class="chev">›</span></button>` : ''}
  <section class="card hero week">
    <div class="row between"><small class="muted">Esta semana · ${fmtDate(w.start)} – ${fmtDate(w.end)}</small><small class="muted">${money(w.budget, undefined, { decimals: 0 })}</small></div>
    <div class="big ${w.left < 0 ? 'neg' : ''}">${money(w.left)}</div>
    <small class="muted">${w.left >= 0 ? `te quedan · unos ${money(w.perDay, undefined, { decimals: 0 })} al día durante ${w.daysLeft} día${w.daysLeft > 1 ? 's' : ''}` : 'te has pasado esta semana'}</small>
    ${raw(progress(w.ratio, level))}
    <div class="row between"><small>Gastado ${money(w.spent)}</small>${w.lastSpent ? html`<small class="muted">${isMonday ? '🔄 Hoy toca reponer' : 'El lunes repón'} ${money(w.lastSpent)}</small>` : ''}</div>
  </section>
  <button class="btn primary block big-btn" data-add>＋ Apuntar gasto</button>
  ${mi ? html`<section class="card">
    <div class="row between"><h3>${mi.label}</h3><small class="muted">${fmtDate(m.start)} – ${fmtDate(mi.end)}</small></div>
    ${waterfall({ income: m.income, invest: m.invest, fixed: m.fixed, weekly: m.weekly, weeks: mi.weeks })}
    <div class="callout ${mi.weekBalance >= 0 ? '' : 'warn'} mt"><span>${mi.weekBalance >= 0 ? '👍' : '⚠️'}</span><div><small>${mi.weekBalance >= 0
      ? `Vas ${money(mi.weekBalance, undefined, { decimals: 0 })} por debajo de tus semanas este mes: si sigues así, irá a ${s.settings.leftoverTo === 'hucha' ? 'la hucha' : 'tu colchón'}.`
      : `Llevas ${money(-mi.weekBalance, undefined, { decimals: 0 })} más de lo previsto en las semanas. Se descontará de tu ahorro al cerrar el mes.`}</small></div></div>
    <a class="small" href="#/informe">Ver informe del mes ›</a></section>` : html`<section class="card"><p class="muted">Cuando registres lo que has cobrado verás aquí el desglose del mes.</p></section>`}
  <section class="card">
    <div class="row between"><h3>Tu dinero apartado</h3><a class="small" href="#/ahorro">Ver todo</a></div>
    <button class="pot" data-pot="colchon"><span>🛟 Colchón</span><b>${money(cb, undefined, { decimals: 0 })}</b></button>
    ${raw(progress(ct ? cb / ct : 0, cb >= ct ? 'ok' : ''))}<small class="muted">${cb >= ct ? 'Completo' : `Objetivo ${money(ct, undefined, { decimals: 0 })} (${s.settings.emergencyMonths} meses de vida)`}</small>
    <button class="pot mt" data-pot="hucha"><span>🐷 Hucha libre</span><b>${money(hb, undefined, { decimals: 0 })}</b></button>
    ${goals.map((g) => html`<a class="pot" href="#/ahorro"><span>${g.g.icon} ${g.g.name}</span><b>${money(g.saved, undefined, { decimals: 0 })}<small> / ${money(g.g.target, undefined, { decimals: 0 })}</small></b></a>`)}
    ${invs.length ? html`<a class="pot" href="#/ahorro"><span>📈 Inversiones</span><b>${money(invV, undefined, { decimals: 0 })}<small class="${invG >= 0 ? 'pos' : 'neg'}"> ${money(invG, undefined, { decimals: 0, sign: true })}</small></b></a>` : ''}
  </section>
  <section class="card"><div class="row between"><h3>Últimos gastos</h3><a class="small" href="#/gastos">Todos</a></div>
    ${recent.length ? html`<div class="list">${recent.map((e) => expenseRow(s, e))}</div>` : html`<p class="muted">Aún no has apuntado nada.</p>`}</section>
  ${fixedTotal(s) ? '' : html`<p class="small muted center">Añade tus gastos fijos en ⚙️ Ajustes.</p>`}`;
}
function mount(el, s) {
  el.querySelector('[data-payday]')?.addEventListener('click', () => paydayForm());
  el.querySelector('[data-add]').onclick = () => expenseForm();
  el.querySelectorAll('[data-pot]').forEach((b) => { b.onclick = () => moveForm(s.pots.find((p) => p.id === b.dataset.pot)); });
  bindExpenses(el, s);
}
export const routes = { inicio: { title: 'Dinerico', render: home, mount } };
export { addDays, today };
