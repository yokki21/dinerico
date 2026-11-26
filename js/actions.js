// Hojas y acciones: apuntar gasto, registrar nómina y reparto, bolsas, fijos.
import { html, raw, uid, today, num, round2, byId, money, sum, esc, addMonths, daysBetween } from './util.js';
import { sheet, toast, confirmDlg } from './ui.js';
import { getState, update } from './store.js';
import { CATS } from './model.js';
import {
  weekStart, monthInfo, recommend, sortedMonths, leftoverOf, fixedTotal, monthEnd, potBalance, colchonPot, huchaPot, investInfo, monthLabel, WEEKS_PER_MONTH,
} from './calc.js';

const S = () => getState();
const cur = () => S().settings.currency;
const M = (n, o) => money(n, cur(), o);
const v2 = (n) => (n === '' || n == null ? '' : String(n).replace('.', ','));
const F = (label, inner, hint = '') => html`<label class="field"><span>${label}</span>${inner}${hint ? html`<small>${hint}</small>` : ''}</label>`;
const moneyInput = (name, value = '', ph = '0', extra = '') => html`<input name="${name}" data-money inputmode="decimal" autocomplete="off" placeholder="${ph}" value="${v2(value)}" ${raw(extra)}>`;

// ======================= Gasto =======================
export function expenseForm(e = null, preset = {}) {
  const s = S();
  const x = e || { date: today(), cat: s.settings.lastCat || 'comida', from: 'semana', ...preset };
  const hucha = potBalance(s, huchaPot(s));
  sheet(e ? 'Editar gasto' : 'Nuevo gasto', html`<form class="form" id="ef">
    <label class="amount-big"><input name="amount" data-money inputmode="decimal" autocomplete="off" placeholder="0" value="${v2(x.amount)}" required data-noautofocus><span class="cur">€</span></label>
    <div class="cats">${CATS.map((c) => html`<label class="cat"><input type="radio" name="cat" value="${c.id}" ${raw(x.cat === c.id ? 'checked' : '')}><span><i>${c.icon}</i>${c.name}</span></label>`)}</div>
    <div class="seg"><label><input type="radio" name="from" value="semana" ${raw(x.from !== 'hucha' ? 'checked' : '')}><span>De la semana</span></label>
      <label><input type="radio" name="from" value="hucha" ${raw(x.from === 'hucha' ? 'checked' : '')}><span>De la hucha (${M(hucha, { decimals: 0 })})</span></label></div>
    <small class="muted" id="fromhint"></small>
    <div class="grid2">${F('Nota', html`<input name="note" value="${x.note || ''}" placeholder="Opcional">`)}${F('Fecha', html`<input name="date" type="date" value="${x.date}">`)}</div>
    <div class="row gap mt">${e ? html`<button type="button" class="btn ghost danger" data-del>Eliminar</button>` : ''}<span class="flex"></span><button class="btn primary">${e ? 'Guardar' : 'Apuntar'}</button></div>
  </form>`, (el, close) => {
    const f = el.querySelector('#ef');
    const hint = () => { el.querySelector('#fromhint').textContent = f.from.value === 'hucha' ? 'Compra puntual o capricho: sale de tu hucha libre, no del presupuesto de la semana.' : 'Cuenta para el presupuesto de esta semana.'; };
    f.addEventListener('change', hint); hint();
    setTimeout(() => f.amount.focus(), 250);
    f.onsubmit = (ev) => {
      ev.preventDefault();
      const amount = round2(num(f.amount.value));
      if (!amount) { toast('Pon un importe'); return; }
      const out = { ...(e || {}), id: e?.id || uid(), amount, cat: f.cat.value, from: f.from.value, note: f.note.value.trim(), date: f.date.value || today() };
      update((st) => {
        const i = st.expenses.findIndex((y) => y.id === out.id); if (i >= 0) st.expenses[i] = out; else st.expenses.push(out);
        st.settings.lastCat = out.cat;
      });
      close(); toast(e ? 'Gasto guardado' : `Apuntado: ${M(amount)}`, 'ok');
    };
    el.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!(await confirmDlg('¿Eliminar este gasto?', { ok: 'Eliminar', danger: true }))) return;
      update((st) => { st.expenses = st.expenses.filter((y) => y.id !== e.id); }); close();
    });
  });
}

// ======================= Nómina y reparto =======================
/** Desglose del mes: cobrado − inversión − fijos − semanas = disponible. */
export function waterfall({ income, invest, fixed, weekly, weeks }) {
  const wk = weekly * weeks;
  const avail = income - invest - fixed - wk;
  const row = (l, v, cls = '', sub = '') => html`<div class="wf-row ${cls}"><span>${l}${sub ? html`<small>${sub}</small>` : ''}</span><b>${v}</b></div>`;
  return html`<div class="wf">
    ${row('Cobrado', M(income), 'in')}
    ${invest ? row('− Inversión', M(invest), 'out', 'se aparta nada más cobrar') : ''}
    ${row('− Gastos fijos', M(fixed), 'out', 'obligatorios del mes')}
    ${row('− Semanas', M(wk), 'out', `${M(weekly, { decimals: 0 })} × ${weeks.toFixed(1).replace('.', ',')} semanas`)}
    ${row('= Te queda para ahorrar', M(avail), avail >= 0 ? 'total' : 'total neg')}</div>`;
}

/** Hoja «He cobrado»: importe, fecha, inversión y reparto recomendado (editable). */
export function paydayForm({ amount = null, date = null } = {}) {
  const s = S(); const st = s.settings;
  const prev = sortedMonths(s).at(-1);
  const goals = s.pots.filter((p) => p.type === 'goal' && !p.closed);
  const invs = s.pots.filter((p) => p.type === 'invest' && !p.closed);
  const d0 = date || today();
  const body = html`<form class="form" id="pf">
    ${F('¿Cuánto has cobrado?', moneyInput('income', amount ?? st.salary ?? ''), 'Lo que te ha llegado al banco (neto).')}
    <div class="grid2">${F('¿Cuándo?', html`<input name="date" type="date" value="${d0}">`)}
      ${F('Para invertir', moneyInput('invest', st.invest || 0))}</div>
    ${invs.length > 1 ? F('Invertir en', html`<select name="investTo">${invs.map((p) => html`<option value="${p.id}" ${raw(st.investTo === p.id ? 'selected' : '')}>${p.name}</option>`)}</select>`) : ''}
    <div id="wf"></div>
    <h3 class="mt">Reparto recomendado</h3><p class="small muted" id="why"></p>
    <div class="alloc">
      <div class="alloc-row"><div class="flex"><b>🛟 Colchón</b><small id="colinfo"></small></div>${moneyInput('colchon')}</div>
      ${goals.map((g) => html`<div class="alloc-row"><div class="flex"><b>${g.icon || '🎯'} ${g.name}</b></div>${moneyInput('g_' + g.id)}</div>`)}
      <div class="alloc-row"><div class="flex"><b>🐷 Hucha libre</b><small>Caprichos y ofertas</small></div>${moneyInput('hucha')}</div>
    </div>
    <p class="small" id="tot"></p>
    ${prev && !prev.closed ? html`<p class="small muted">Se cierra ${esc(monthLabel(s, prev))}: lo que te sobró de las semanas (${M(Math.max(0, leftoverOf(s, prev)))}) va a ${st.leftoverTo === 'hucha' ? 'la hucha' : 'tu colchón'}.</p>` : ''}
    <button class="btn primary block mt">Hecho, ya lo he repartido</button>
    <p class="small muted center">Cuando cobres: pasa la inversión a tu bróker y los fijos a la cuenta donde se cargan; deja en tu cuenta de gastos lo de las semanas y aparta el resto según el reparto.</p>
  </form>`;
  sheet('He cobrado', body, (el, close) => {
    const f = el.querySelector('#pf');
    let touched = false;
    const weeksFor = (start) => (daysBetween(start, addMonths(start, 1, st.payday)) / 7);
    const recalc = (keep) => {
      const income = num(f.income.value), invest = num(f.invest.value);
      const fixed = fixedTotal(s); const weeks = weeksFor(f.date.value || today());
      el.querySelector('#wf').innerHTML = String(waterfall({ income, invest, fixed, weekly: st.weekly, weeks }));
      const avail = income - invest - fixed - st.weekly * weeks;
      const r = recommend(s, avail);
      el.querySelector('#why').textContent = r.why.join(' ');
      const col = colchonPot(s); el.querySelector('#colinfo').textContent = `Tienes ${M(potBalance(s, col), { decimals: 0 })}`;
      if (!keep) {
        f.colchon.value = v2(r.colchon); f.hucha.value = v2(r.hucha);
        goals.forEach((g) => { f['g_' + g.id].value = v2(r.goals[g.id] || 0); });
      }
      const tot = num(f.colchon.value) + num(f.hucha.value) + sum(goals, (g) => num(f['g_' + g.id].value));
      const diff = round2(avail - tot);
      el.querySelector('#tot').innerHTML = `Repartes <b>${M(tot)}</b> de ${M(Math.max(0, avail))}${Math.abs(diff) >= 1 ? (diff > 0 ? ` · quedan ${M(diff)} sin repartir (irán a tu ahorro al final del mes)` : ` · <span class="neg">te pasas ${M(-diff)}</span>`) : ''}`;
    };
    f.addEventListener('input', (ev) => { const n = ev.target.name; if (['colchon', 'hucha'].includes(n) || n.startsWith('g_')) touched = true; recalc(touched); });
    f.addEventListener('change', () => recalc(touched));
    recalc(false);
    f.onsubmit = (ev) => {
      ev.preventDefault();
      const income = round2(num(f.income.value)); if (!income) { toast('Pon lo que has cobrado'); return; }
      const date = f.date.value || today(); const invest = round2(num(f.invest.value));
      const plan = { colchon: round2(num(f.colchon.value)), hucha: round2(num(f.hucha.value)), goals: {} };
      goals.forEach((g) => { const a = round2(num(f['g_' + g.id].value)); if (a) plan.goals[g.id] = a; });
      update((x) => registerPayday(x, { income, date, invest, plan, investTo: f.investTo?.value }));
      close(); toast('Nómina registrada y repartida', 'ok');
    };
  });
}

/** Cierra el mes anterior (sobrante → colchón o hucha) y crea el nuevo con sus movimientos. */
export function registerPayday(st, { income, date, invest, plan, investTo }) {
  const prev = sortedMonths(st).filter((m) => m.start < date).at(-1);
  if (prev && !prev.closed) {
    // fija el final del mes anterior en la víspera del nuevo cobro
    const left = round2((() => { const tmp = { ...st, months: [...st.months, { id: '_n', start: date }] }; return leftoverOf(tmp, prev); })());
    prev.closed = true; prev.leftover = left;
    if (left) st.moves.push({ at: Date.now(), id: uid(), date: addDaysISO(date, -1), pot: st.settings.leftoverTo === 'hucha' ? 'hucha' : 'colchon', amount: left, note: `Sobrante de ${monthLabel(st, prev)}`, monthId: prev.id });
  }
  const id = uid();
  // Si se registra varios días tarde, solo cuentan las semanas desde hoy (antes no había gastos apuntados)
  const late = daysBetween(date, today()) > 3;
  st.months.push({ id, start: date, income, invest, fixed: round2(fixedTotal(st)), weekly: st.settings.weekly, plan, trackFrom: late ? weekStart(today()) > date ? weekStart(today()) : date : date, createdAt: new Date().toISOString() });
  const inv = st.pots.find((p) => p.id === (investTo || st.settings.investTo)) || st.pots.find((p) => p.type === 'invest' && !p.closed);
  if (invest && inv) st.moves.push({ at: Date.now(), id: uid(), date, pot: inv.id, amount: invest, note: 'Aportación mensual', monthId: id });
  if (plan.colchon) st.moves.push({ at: Date.now(), id: uid(), date, pot: 'colchon', amount: plan.colchon, note: 'Reparto de la nómina', monthId: id });
  if (plan.hucha) st.moves.push({ at: Date.now(), id: uid(), date, pot: 'hucha', amount: plan.hucha, note: 'Reparto de la nómina', monthId: id });
  for (const [gid, a] of Object.entries(plan.goals || {})) st.moves.push({ at: Date.now(), id: uid(), date, pot: gid, amount: a, note: 'Reparto de la nómina', monthId: id });
  if (!st.settings.salary) st.settings.salary = income;
}
function addDaysISO(iso, n) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }

// ======================= Bolsas =======================
export function moveForm(pot, { dir = 'in' } = {}) {
  const s = S(); const others = s.pots.filter((p) => p.id !== pot.id && !p.closed);
  sheet(`${pot.icon || ''} ${pot.name}`, html`<form class="form" id="mf">
    <div class="seg"><label><input type="radio" name="dir" value="in" ${raw(dir === 'in' ? 'checked' : '')}><span>Añadir</span></label><label><input type="radio" name="dir" value="out" ${raw(dir === 'out' ? 'checked' : '')}><span>Sacar</span></label></div>
    ${F('Importe', moneyInput('amount'))}
    ${F('Desde / hacia', html`<select name="other"><option value="">Fuera de Dinerico (ingreso extra o gasto)</option>${others.map((p) => html`<option value="${p.id}">${p.icon || ''} ${p.name} (${M(potBalance(s, p), { decimals: 0 })})</option>`)}</select>`, 'Elige otra bolsa para mover dinero entre ellas, p. ej. de la hucha al colchón.')}
    ${F('Nota', html`<input name="note" placeholder="Opcional">`)}
    <button class="btn primary block">Guardar</button></form>`, (el, close) => {
    const f = el.querySelector('#mf');
    f.onsubmit = (ev) => {
      ev.preventDefault(); const a = round2(num(f.amount.value)); if (!a) return;
      const sign = f.dir.value === 'in' ? 1 : -1; const note = f.note.value.trim();
      update((st) => {
        st.moves.push({ at: Date.now(), id: uid(), date: today(), pot: pot.id, amount: sign * a, note: note || (f.other.value ? 'Movimiento entre bolsas' : sign > 0 ? 'Aportación' : 'Retirada') });
        if (f.other.value) st.moves.push({ at: Date.now(), id: uid(), date: today(), pot: f.other.value, amount: -sign * a, note: note || 'Movimiento entre bolsas' });
      });
      close(); toast('Guardado', 'ok');
    };
  });
}

export function goalForm(g = null) {
  sheet(g ? 'Editar objetivo' : 'Nuevo objetivo', html`<form class="form" id="gf">
    <div class="grid-icon">${F('Icono', html`<input name="icon" maxlength="4" value="${g?.icon || '🎯'}">`)}${F('Objetivo', html`<input name="name" required value="${g?.name || ''}" placeholder="Máster, coche, viaje…">`)}</div>
    <div class="grid2">${F('¿Cuánto necesitas?', moneyInput('target', g?.target ?? ''))}${F('Ya tienes', moneyInput('initial', g?.initial ?? 0))}</div>
    <span class="lbl">¿En cuánto tiempo?</span>
    <div class="unit"><input name="n" type="number" min="1" inputmode="numeric" placeholder="Sin fecha" value="${g?.date ? Math.max(1, Math.round(daysBetween(today(), g.date) / 30.44)) : ''}"><select name="u"><option value="m">meses</option><option value="y">años</option></select></div>
    <p class="small muted" id="need"></p>
    <div class="row gap mt">${g ? html`<button type="button" class="btn ghost danger" data-del>Eliminar</button>` : ''}<span class="flex"></span><button class="btn primary">Guardar</button></div></form>`, (el, close) => {
    const f = el.querySelector('#gf');
    const need = () => {
      const m = Number(f.n.value) * (f.u.value === 'y' ? 12 : 1); const left = num(f.target.value) - num(f.initial.value);
      el.querySelector('#need').textContent = m && left > 0 ? `Tendrás que apartar unos ${M(left / m, { decimals: 0 })} al mes.` : '';
    };
    f.addEventListener('input', need); f.addEventListener('change', need); need();
    f.onsubmit = (ev) => {
      ev.preventDefault();
      const m = Number(f.n.value) * (f.u.value === 'y' ? 12 : 1);
      const out = { ...(g || {}), id: g?.id || uid(), type: 'goal', icon: f.icon.value || '🎯', name: f.name.value.trim(), target: round2(num(f.target.value)), initial: round2(num(f.initial.value)), date: m ? addMonths(today(), m) : null };
      update((st) => { const i = st.pots.findIndex((p) => p.id === out.id); if (i >= 0) st.pots[i] = out; else st.pots.push(out); });
      close(); toast('Objetivo guardado', 'ok');
    };
    el.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!(await confirmDlg(`¿Eliminar ${g.name}? Lo apartado pasará a la hucha libre.`, { ok: 'Eliminar', danger: true }))) return;
      update((st) => {
        const bal = potBalance(st, g);
        if (bal) st.moves.push({ at: Date.now(), id: uid(), date: today(), pot: 'hucha', amount: bal, note: `De ${g.name}` });
        st.pots = st.pots.filter((p) => p.id !== g.id); st.moves = st.moves.filter((x) => x.pot !== g.id);
      });
      close();
    });
  });
}

export function investForm(p = null) {
  const info = p ? investInfo(S(), p) : null;
  sheet(p ? p.name : 'Nueva inversión', html`<form class="form" id="if">
    ${F('Nombre', html`<input name="name" required value="${p?.name || ''}" placeholder="Fondo MSCI World, NVIDIA…">`)}
    ${!p ? html`<div class="grid2">${F('Total que has metido', moneyInput('initial'))}${F('Lo que vale hoy', moneyInput('value'))}</div>`
      : html`${F('Lo que vale hoy', moneyInput('value', info.value), `Has metido ${M(info.invested)}. Mira el valor en tu bróker y actualízalo cuando quieras.`)}`}
    ${p ? html`<label class="check"><input type="checkbox" name="closed" ${raw(p.closed ? 'checked' : '')}><span>La he vendido entera</span></label>` : ''}
    <div class="row gap mt">${p ? html`<button type="button" class="btn ghost danger" data-del>Eliminar</button>` : ''}<span class="flex"></span><button class="btn primary">Guardar</button></div></form>`, (el, close) => {
    const f = el.querySelector('#if');
    f.onsubmit = (ev) => {
      ev.preventDefault();
      update((st) => {
        if (!p) {
          const id = uid(); const initial = round2(num(f.initial.value)); const value = f.value.value ? round2(num(f.value.value)) : initial;
          st.pots.push({ id, type: 'invest', name: f.name.value.trim(), icon: '📈', initial, value, valueDate: today(), valueAt: Date.now() });
          if (!st.settings.investTo) st.settings.investTo = id;
        } else {
          const t = byId(st.pots, p.id); t.name = f.name.value.trim(); t.closed = !!f.closed?.checked;
          t.value = round2(num(f.value.value)); t.valueDate = today(); t.valueAt = Date.now();
        }
      });
      close(); toast('Inversión guardada', 'ok');
    };
    el.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!(await confirmDlg(`¿Eliminar ${p.name} y su historial?`, { ok: 'Eliminar', danger: true }))) return;
      update((st) => { st.pots = st.pots.filter((x) => x.id !== p.id); st.moves = st.moves.filter((x) => x.pot !== p.id); if (st.settings.investTo === p.id) st.settings.investTo = st.pots.find((x) => x.type === 'invest')?.id || null; });
      close();
    });
  });
}

// ======================= Gastos fijos =======================
export function fixedEditor(list) {
  return html`<div id="fixedlist">${list.map((x, i) => html`<div class="fixrow"><input name="fn${i}" value="${x.name}" placeholder="Concepto"><input name="fa${i}" data-money inputmode="decimal" value="${v2(x.amount)}" placeholder="0"><button type="button" class="icon-btn" data-rmfix="${i}" aria-label="Quitar">✕</button></div>`)}</div>`;
}
export function readFixed(form, n) {
  const out = [];
  for (let i = 0; i < n; i++) { const name = form[`fn${i}`]?.value.trim(); const amount = round2(num(form[`fa${i}`]?.value)); if (name || amount) out.push({ id: uid(), name: name || 'Gasto fijo', amount }); }
  return out;
}
export function fixedForm() {
  const s = S(); let list = s.fixed.map((x) => ({ ...x }));
  const render = (el, close) => {
    el.innerHTML = String(html`<form class="form" id="ff"><p class="small muted">Lo que pagas sí o sí cada mes: aportación a casa, móvil, gimnasio, suscripciones…</p>
      ${fixedEditor(list)}<button type="button" class="btn ghost small" data-add>+ Añadir</button>
      <p class="small">Total: <b id="ftot">${M(sum(list, (x) => num(x.amount)))}</b> al mes</p><button class="btn primary block">Guardar</button></form>`);
    const f = el.querySelector('#ff');
    const sync = () => { list = readFixed(f, list.length).concat([]); };
    f.addEventListener('input', () => { const l = readFixed(f, list.length); el.querySelector('#ftot').textContent = M(sum(l, (x) => x.amount)); });
    el.querySelector('[data-add]').onclick = () => { sync(); list.push({ name: '', amount: '' }); render(el, close); el.querySelector(`[name=fn${list.length - 1}]`)?.focus(); };
    el.querySelectorAll('[data-rmfix]').forEach((b) => { b.onclick = () => { sync(); list.splice(Number(b.dataset.rmfix), 1); render(el, close); }; });
    f.onsubmit = (ev) => { ev.preventDefault(); const l = readFixed(f, list.length); update((st) => { st.fixed = l; }); close(); toast('Gastos fijos guardados', 'ok'); };
  };
  sheet('Gastos fijos', '<div></div>', (el, close) => render(el, close));
}

export { monthInfo, monthEnd, WEEKS_PER_MONTH, potBalance };
