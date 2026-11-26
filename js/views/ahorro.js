// Ahorro: colchón, hucha libre, objetivos e inversiones.
import { html, raw, money, fmtDate, sum, pct } from '../util.js';
import { potBalance, colchonPot, huchaPot, colchonTarget, goalInfo, investInfo, monthlyNeedOfLiving } from '../calc.js';
import { progress } from '../charts.js';
import { moveForm, goalForm, investForm } from '../actions.js';

const E = (n, d = 0) => money(n, undefined, { decimals: d });
function ahorro(s) {
  const col = colchonPot(s), hu = huchaPot(s);
  const cb = potBalance(s, col), hb = potBalance(s, hu), ct = colchonTarget(s), need = monthlyNeedOfLiving(s);
  const goals = s.pots.filter((p) => p.type === 'goal').map((g) => goalInfo(s, g));
  const invs = s.pots.filter((p) => p.type === 'invest').map((p) => ({ p, ...investInfo(s, p) }));
  const open = invs.filter((x) => !x.p.closed);
  const invV = sum(open, (x) => x.value), invI = sum(open, (x) => x.invested);
  const total = cb + hb + sum(goals, (g) => g.saved) + invV;
  const history = [...s.moves].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  const potName = (id) => s.pots.find((p) => p.id === id)?.name || '—';
  return html`
  <section class="card hero slim"><small class="muted">Todo lo que tienes apartado</small><div class="big">${E(total)}</div></section>
  <section class="card">
    <div class="row between"><h3>🛟 Colchón</h3><b>${E(cb)}</b></div>
    ${raw(progress(ct ? cb / ct : 0, cb >= ct ? 'ok' : ''))}
    <small class="muted">${need ? `Cubre ${(cb / need).toFixed(1).replace('.', ',')} de ${s.settings.emergencyMonths} meses de vida (${E(ct)}). ` : ''}Para imprevistos serios: no se toca para caprichos. Guárdalo en una cuenta remunerada.</small>
    <div class="row gap mt"><button class="btn small" data-mv="colchon">Añadir</button><button class="btn small ghost" data-out="colchon">Sacar</button></div></section>
  <section class="card">
    <div class="row between"><h3>🐷 Hucha libre</h3><b>${E(hb)}</b></div>
    <small class="muted">Tu dinero para caprichos, ofertas y compras que no esperabas. Al apuntar un gasto elige «De la hucha».</small>
    <div class="row gap mt"><button class="btn small" data-mv="hucha">Añadir</button><button class="btn small ghost" data-out="hucha">Sacar</button></div></section>
  <div class="row between sec"><h3>🎯 Objetivos</h3><button class="btn small" data-newgoal>+ Nuevo</button></div>
  ${goals.length ? goals.map((x) => html`<section class="card ${x.g.closed ? 'dim' : ''}">
    <div class="row between"><b>${x.g.icon} ${x.g.name}</b><span>${E(x.saved)} <small class="muted">/ ${E(x.g.target)}</small></span></div>
    ${raw(progress(x.progress, x.done ? 'ok' : ''))}
    <small class="muted">${x.done ? '✅ Conseguido' : x.months ? `${fmtDate(x.g.date, true)} · ${x.months} meses · ${E(x.need)}/mes` : `Faltan ${E(x.left)}`}</small>
    <div class="row gap mt"><button class="btn small" data-mv="${x.g.id}">Añadir</button><button class="btn small ghost" data-editgoal="${x.g.id}">Editar</button></div></section>`)
    : html`<p class="small muted pad">Máster, coche, un viaje… Pon cuánto y para cuándo, y Dinerico lo meterá en el reparto de cada nómina.</p>`}
  <div class="row between sec"><h3>📈 Inversiones</h3><button class="btn small" data-newinv>+ Nueva</button></div>
  ${open.length ? html`<section class="card">
    <div class="row between"><span class="muted small">Valor</span><b>${E(invV)}</b></div>
    <div class="row between"><span class="muted small">Has metido</span><span>${E(invI)}</span></div>
    <div class="row between"><span class="muted small">Ganancia</span><b class="${invV - invI >= 0 ? 'pos' : 'neg'}">${money(invV - invI, undefined, { sign: true, decimals: 0 })} (${pct(invI ? (invV - invI) / invI : 0)})</b></div></section>` : ''}
  ${invs.length ? html`<div class="list card flush">${invs.map((x) => html`<button class="li ${x.p.closed ? 'dim' : ''}" data-inv="${x.p.id}"><span class="ic">📈</span><span class="tx"><b>${x.p.name}</b><small>Metido ${E(x.invested)} · valor del ${fmtDate(x.p.valueDate)}${x.p.id === s.settings.investTo ? ' · recibe la aportación' : ''}</small></span>
    <span class="amt">${E(x.value)}<small class="${x.gain >= 0 ? 'pos' : 'neg'}">${money(x.gain, undefined, { sign: true, decimals: 0 })}</small></span></button>`)}</div>
    <p class="small muted">Toca una inversión para poner lo que vale hoy. Para meter dinero fuera de la aportación mensual, usa «Añadir».</p>
    <div class="row gap wrap">${open.map((x) => html`<button class="btn small ghost" data-mv="${x.p.id}">Añadir a ${x.p.name}</button>`)}</div>`
    : html`<p class="small muted pad">Si inviertes, añade aquí tus fondos o acciones con lo que has metido y lo que valen.</p>`}
  ${history.length ? html`<details class="card"><summary>Últimos movimientos</summary>${history.map((x) => html`<div class="row between li-static"><span><small class="muted">${fmtDate(x.date)}</small> ${potName(x.pot)}<small class="muted block">${x.note || ''}</small></span><b class="${x.amount >= 0 ? 'pos' : 'neg'}">${money(x.amount, undefined, { sign: true })}</b></div>`)}</details>` : ''}`;
}
function mount(el, s) {
  const pot = (id) => s.pots.find((p) => p.id === id);
  el.querySelectorAll('[data-mv]').forEach((b) => { b.onclick = () => moveForm(pot(b.dataset.mv)); });
  el.querySelectorAll('[data-out]').forEach((b) => { b.onclick = () => moveForm(pot(b.dataset.out), { dir: 'out' }); });
  el.querySelector('[data-newgoal]').onclick = () => goalForm();
  el.querySelectorAll('[data-editgoal]').forEach((b) => { b.onclick = () => goalForm(pot(b.dataset.editgoal)); });
  el.querySelector('[data-newinv]').onclick = () => investForm();
  el.querySelectorAll('[data-inv]').forEach((b) => { b.onclick = () => investForm(pot(b.dataset.inv)); });
}
export const routes = { ahorro: { title: 'Ahorro', render: ahorro, mount } };
