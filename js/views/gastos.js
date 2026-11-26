// Gastos agrupados por semana, con filtro por categoría.
import { html, raw, money, fmtDate, sum, addDays, today } from '../util.js';
import { weekStart, monthAt } from '../calc.js';
import { CATS, catOf } from '../model.js';
import { progress } from '../charts.js';
import { expenseRow, bindExpenses } from './home.js';

let filter = ''; let shown = 8;
function gastos(s) {
  const list = s.expenses.filter((e) => !filter || e.cat === filter).sort((a, b) => b.date.localeCompare(a.date));
  const weeks = {};
  for (const e of list) (weeks[weekStart(e.date)] ||= []).push(e);
  const keys = Object.keys(weeks).sort().reverse();
  const curW = weekStart();
  if (!filter && !weeks[curW]) keys.unshift(curW);
  return html`
  <div class="chips mb"><button class="chip ${!filter ? 'on' : ''}" data-f="">Todo</button>${CATS.map((c) => html`<button class="chip ${filter === c.id ? 'on' : ''}" data-f="${c.id}">${c.icon} ${c.name}</button>`)}</div>
  ${keys.slice(0, shown).map((k) => {
    const es = weeks[k] || [];
    const m = monthAt(s, k); const budget = m?.weekly ?? s.settings.weekly;
    const spentW = sum(es.filter((e) => e.from !== 'hucha'), (e) => e.amount);
    const spentH = sum(es.filter((e) => e.from === 'hucha'), (e) => e.amount);
    return html`<section class="card flush"><div class="pad">
      <div class="row between"><b>${k === curW ? 'Esta semana' : `${fmtDate(k)} – ${fmtDate(addDays(k, 6))}`}</b>
        <small>${filter ? money(spentW + spentH) : html`${money(spentW, undefined, { decimals: 0 })} / ${money(budget, undefined, { decimals: 0 })}`}</small></div>
      ${!filter ? raw(progress(budget ? spentW / budget : 0, spentW > budget ? 'over' : spentW > budget * 0.8 ? 'warn' : 'ok')) : ''}
      ${!filter && k !== curW ? html`<small class="muted">${spentW <= budget ? `Sobraron ${money(budget - spentW, undefined, { decimals: 0 })}` : `Te pasaste ${money(spentW - budget, undefined, { decimals: 0 })}`}${spentH ? ` · ${money(spentH, undefined, { decimals: 0 })} de la hucha` : ''}</small>` : ''}</div>
      ${es.length ? html`<div class="list">${es.map((e) => expenseRow(s, e))}</div>` : html`<p class="muted pad">Sin gastos todavía.</p>`}</section>`;
  })}
  ${keys.length > shown ? html`<button class="btn ghost block" data-more>Ver semanas anteriores</button>` : ''}
  ${!list.length && filter ? html`<div class="empty"><p>No hay gastos de ${catOf(filter).name.toLowerCase()}.</p></div>` : ''}`;
}
function mount(el, s) {
  el.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { filter = b.dataset.f; el.innerHTML = String(gastos(s)); mount(el, s); }; });
  el.querySelector('[data-more]')?.addEventListener('click', () => { shown += 8; el.innerHTML = String(gastos(s)); mount(el, s); });
  bindExpenses(el, s);
}
export const routes = { gastos: { title: 'Gastos', render: gastos, mount } };
export { today };
