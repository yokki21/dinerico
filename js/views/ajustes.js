// Ajustes: tu dinero, gastos fijos, cuenta, copias.
import { html, raw, money, fmtDate, num, round2, sum, today } from '../util.js';
import * as store from '../store.js';
import { update } from '../store.js';
import { toast, confirmDlg, sheet } from '../ui.js';
import { fixedForm } from '../actions.js';
import { sortedMonths, monthLabel, fixedTotal, suggestWeekly } from '../calc.js';
import { accountCard, bindAccountCard } from './account.js';

function ajustes(s) {
  const st = s.settings; const invs = s.pots.filter((p) => p.type === 'invest' && !p.closed);
  const last = sortedMonths(s).at(-1);
  const F = (label, inner, hint = '') => html`<label class="field"><span>${label}</span>${inner}${hint ? html`<small>${hint}</small>` : ''}</label>`;
  const M = (name, v) => html`<input name="${name}" data-money inputmode="decimal" value="${String(v ?? '').replace('.', ',')}">`;
  return html`
  ${accountCard()}
  <form class="card form" id="sf"><h3>💶 Tu dinero</h3>
    ${F('Tu nombre', html`<input name="name" value="${st.name}">`)}
    <div class="grid2">${F('Sueles cobrar', M('salary', st.salary))}${F('Día de cobro', html`<input name="payday" type="number" min="1" max="31" inputmode="numeric" value="${st.payday}">`)}</div>
    <div class="grid2">${F('Presupuesto semanal', M('weekly', st.weekly), st.salary ? `Sugerido: ${money(suggestWeekly(st.salary, fixedTotal(s), st.invest), undefined, { decimals: 0 })}` : '')}${F('Para invertir al mes', M('invest', st.invest))}</div>
    ${invs.length > 1 ? F('La aportación va a', html`<select name="investTo">${invs.map((p) => html`<option value="${p.id}" ${raw(st.investTo === p.id ? 'selected' : '')}>${p.name}</option>`)}</select>`) : ''}
    <div class="grid2">${F('Meses de colchón', html`<input name="emergencyMonths" type="number" min="1" max="24" inputmode="numeric" value="${st.emergencyMonths}">`, '3 si es estable, 6 o más si es temporal')}
      ${F('Lo que sobre de las semanas va a', html`<select name="leftoverTo"><option value="colchon" ${raw(st.leftoverTo !== 'hucha' ? 'selected' : '')}>Colchón</option><option value="hucha" ${raw(st.leftoverTo === 'hucha' ? 'selected' : '')}>Hucha libre</option></select>`)}</div>
    <span class="lbl">Tema</span><div class="seg">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([v, l]) => html`<label><input type="radio" name="theme" value="${v}" ${raw(st.theme === v ? 'checked' : '')}><span>${l}</span></label>`)}</div>
    <p class="small muted">Los cambios de presupuesto e inversión cuentan desde la próxima nómina.</p>
    <button class="btn primary block">Guardar</button></form>
  <section class="card"><div class="row between"><h3>📌 Gastos fijos</h3><b>${money(fixedTotal(s))}/mes</b></div>
    ${s.fixed.map((f) => html`<div class="row between li-static"><span>${f.name}</span><span>${money(f.amount)}</span></div>`)}
    <button class="btn block mt" data-fixed>Editar gastos fijos</button></section>
  ${last ? html`<section class="card"><h3>🧾 Última nómina</h3><p class="small">${monthLabel(s, last)}: ${money(last.income)} el ${fmtDate(last.start, true)}.</p>
    <button class="btn ghost small" data-undo>Deshacer y volver a registrarla</button><p class="small muted">Si te equivocaste en la cantidad o el reparto.</p></section>` : ''}
  <section class="card"><h3>💾 Copia de seguridad</h3>
    <p class="small muted">Última: ${st.lastBackup ? fmtDate(st.lastBackup, true) : 'nunca'}. Con cuenta en la nube no hace falta, pero puedes descargar un archivo con todo.</p>
    <div class="row gap wrap"><button class="btn" data-export>Descargar copia</button><label class="btn ghost">Restaurar<input type="file" accept=".json" hidden data-import></label></div></section>
  <section class="card"><button class="btn ghost danger block" data-wipe>Borrar todo y empezar de cero</button></section>`;
}
function mount(el, s) {
  bindAccountCard(el, confirmDlg);
  const f = el.querySelector('#sf');
  f.onsubmit = (e) => {
    e.preventDefault();
    update((x) => {
      Object.assign(x.settings, {
        name: f.name.value.trim(), salary: round2(num(f.salary.value)), payday: Math.min(31, Math.max(1, Number(f.payday.value) || 1)),
        weekly: round2(num(f.weekly.value)), invest: round2(num(f.invest.value)), emergencyMonths: Number(f.emergencyMonths.value) || 6,
        leftoverTo: f.leftoverTo.value, theme: f.querySelector('[name=theme]:checked').value,
      });
      if (f.investTo) x.settings.investTo = f.investTo.value;
    });
    toast('Guardado', 'ok');
  };
  el.querySelector('[data-fixed]').onclick = () => fixedForm();
  el.querySelector('[data-undo]')?.addEventListener('click', async () => {
    const last = sortedMonths(s).at(-1);
    if (!(await confirmDlg('Se borrará la última nómina con su reparto. Los gastos apuntados se mantienen. ¿Seguir?', { ok: 'Deshacer' }))) return;
    update((x) => {
      x.moves = x.moves.filter((m) => m.monthId !== last.id);
      x.months = x.months.filter((m) => m.id !== last.id);
      const prev = sortedMonths(x).at(-1);
      if (prev) { x.moves = x.moves.filter((m) => !(m.monthId === prev.id && /^Sobrante/.test(m.note || ''))); prev.closed = false; delete prev.leftover; }
    });
    toast('Nómina deshecha. Regístrala de nuevo desde Inicio.'); location.hash = '#/inicio';
  });
  el.querySelector('[data-export]').onclick = () => store.exportBackup({ encrypted: false }).then(() => toast('Copia descargada', 'ok'));
  el.querySelector('[data-import]').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = await store.readBackup(await file.text());
      if (!(await confirmDlg('Se sustituirán tus datos actuales por los de la copia. ¿Seguir?', { ok: 'Restaurar', danger: true }))) return;
      store.replaceState(data); toast('Copia restaurada', 'ok'); location.hash = '#/inicio';
    } catch (err) { toast(err.message, 'warn'); }
  };
  el.querySelector('[data-wipe]').onclick = async () => {
    if (!(await confirmDlg('Se borrarán todos tus datos de este dispositivo (no los de la nube). ¿Seguir?', { ok: 'Borrar todo', danger: true }))) return;
    await store.wipe(); location.hash = '#/bienvenida'; location.reload();
  };
}
export const routes = { ajustes: { title: 'Ajustes', back: '#/inicio', render: ajustes, mount } };
export { sum, today, sheet };
