// Informe del mes: desglose, semanas, categorías, qué ha ido bien y qué mejorar.
import { html, raw, money, fmtDate, sum, monthShort, parseISO } from '../util.js';
import { sortedMonths, report, monthLabel } from '../calc.js';
import { catOf } from '../model.js';
import { bars, donut, PALETTE } from '../charts.js';
import { waterfall } from '../actions.js';

const E = (n) => money(n, undefined, { decimals: 0 });
function informe(s, [id]) {
  const ms = sortedMonths(s);
  if (!ms.length) return html`<div class="empty"><p>Cuando registres tu primera nómina verás aquí el informe del mes.</p></div>`;
  const m = ms.find((x) => x.id === id) || ms.at(-1);
  const i = ms.indexOf(m);
  const r = report(s, m); const mi = r.mi;
  const items = r.cats.map(([c, v], k) => ({ label: `${catOf(c).icon} ${catOf(c).name}`, value: v, color: PALETTE[k % PALETTE.length] }));
  const hist = ms.slice(-6).map((x) => ({ x, r: report(s, x) }));
  return html`
  <div class="pnav">${i > 0 ? html`<a class="icon-btn" href="#/informe/${ms[i - 1].id}">‹</a>` : html`<span class="icon-btn"></span>`}
    <div><b>${mi.label}</b><small>${fmtDate(m.start)} – ${fmtDate(mi.end)}${m.closed ? ' · cerrado' : ''}</small></div>
    ${i < ms.length - 1 ? html`<a class="icon-btn" href="#/informe/${ms[i + 1].id}">›</a>` : html`<span class="icon-btn"></span>`}</div>
  <section class="card hero"><small class="muted">Ahorrado e invertido ${m.closed ? '' : 'hasta ahora'}</small><div class="big">${E(r.saved)}</div>
    <small class="muted">${Math.round(r.rate * 100)} % de lo que cobraste</small></section>
  <section class="card"><h3>Desglose</h3>${waterfall({ income: m.income, invest: m.invest, fixed: m.fixed, weekly: m.weekly, weeks: mi.weeks })}
    ${m.plan ? html`<p class="small muted mt">Repartido: colchón ${E(m.plan.colchon || 0)} · objetivos ${E(sum(Object.values(m.plan.goals || {}), (v) => v))} · hucha ${E(m.plan.hucha || 0)}${m.closed ? ` · sobrante de las semanas ${E(m.leftover || 0)}` : ''}</p>` : ''}</section>
  ${r.good.length || r.tips.length ? html`<section class="card"><h3>Cómo vas</h3><ul class="findings">
    ${r.good.map((t) => html`<li class="good">✅ ${t}</li>`)}${r.tips.map((t) => html`<li>💡 ${t}</li>`)}</ul></section>` : ''}
  <section class="card"><h3>Semanas</h3>${raw(bars(r.weeks.map((w) => fmtDate(w.start).split(' ')[0]), [{ name: 'Presupuesto', color: 'var(--line)', values: r.weeks.map((w) => w.budget) }, { name: 'Gastado', color: 'var(--accent)', values: r.weeks.map((w) => w.spent) }], { fmt: E }))}
    <div class="legend-inline"><span><i style="background:var(--line)"></i>Presupuesto</span><span><i style="background:var(--accent)"></i>Gastado</span></div>
    ${r.avgWeek != null ? html`<p class="small muted">Media por semana completa: <b>${E(r.avgWeek)}</b> (presupuesto ${E(m.weekly)}).</p>` : ''}</section>
  ${items.length ? html`<section class="card"><h3>En qué se va</h3><div class="donut-row">${raw(donut(items, { center: E(sum(items, (x) => x.value)), sub: 'gastado' }))}
    <ul class="legend">${items.map((x) => html`<li><i style="background:${x.color}"></i>${x.label}<b>${E(x.value)}</b></li>`)}</ul></div>
    ${mi.huchaSpent ? html`<small class="muted">Incluye ${E(mi.huchaSpent)} pagados con la hucha.</small>` : ''}</section>` : ''}
  ${hist.length > 1 ? html`<section class="card"><h3>Últimos meses</h3>
    ${raw(bars(hist.map(({ x }) => monthShort(parseISO(x.start).getDate() > 15 ? (parseISO(x.start).getMonth() + 1) % 12 : parseISO(x.start).getMonth())), [{ name: 'Gastado', color: 'var(--accent)', values: hist.map(({ r: y }) => y.mi.weekSpent + y.mi.huchaSpent) }, { name: 'Ahorrado', color: 'var(--good)', values: hist.map(({ r: y }) => y.saved) }], { fmt: E }))}
    <div class="legend-inline"><span><i style="background:var(--accent)"></i>Gastado</span><span><i style="background:var(--good)"></i>Ahorrado e invertido</span></div></section>` : ''}`;
}
export const routes = { informe: { title: 'Informe', render: informe } };
export { monthLabel };
