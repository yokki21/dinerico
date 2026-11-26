// Cálculos de Dinerico simple: semanas, meses, bolsas, reparto recomendado e informe.
import { today, addDays, addMonths, parseISO, toISO, daysBetween, sum, round2, byId, monthLong } from './util.js';
import { catOf } from './model.js';

export const WEEKS_PER_MONTH = 52 / 12;

// ---------- Semanas (de lunes a domingo) ----------
export function weekStart(iso = today()) {
  const d = parseISO(iso); const wd = (d.getDay() + 6) % 7; // lunes = 0
  d.setDate(d.getDate() - wd); return toISO(d);
}
export const fixedTotal = (s) => sum(s.fixed, (f) => f.amount);
const inRange = (d, a, b) => d >= a && d <= b;

/** Estado de la semana: presupuesto, gastado, queda y cuánto reponer el lunes. */
export function weekInfo(s, iso = today()) {
  const start = weekStart(iso); const end = addDays(start, 6);
  const m = monthAt(s, iso);
  const budget = m?.weekly ?? s.settings.weekly;
  const exp = s.expenses.filter((e) => e.from !== 'hucha' && inRange(e.date, start, end));
  const spent = sum(exp, (e) => e.amount);
  const daysLeft = Math.max(1, daysBetween(iso, end) + 1);
  const left = budget - spent;
  const prevStart = addDays(start, -7);
  const lastSpent = sum(s.expenses.filter((e) => e.from !== 'hucha' && inRange(e.date, prevStart, addDays(start, -1))), (e) => e.amount);
  return { start, end, budget, spent, left, daysLeft, perDay: Math.max(0, left) / daysLeft, exp, lastSpent, ratio: budget ? spent / budget : 0 };
}

// ---------- Meses (de cobro a cobro) ----------
export const sortedMonths = (s) => [...s.months].sort((a, b) => a.start.localeCompare(b.start));
export function monthAt(s, iso = today()) {
  const ms = sortedMonths(s).filter((m) => m.start <= iso);
  return ms.at(-1) || null;
}
export function monthEnd(s, m) {
  const ms = sortedMonths(s); const i = ms.findIndex((x) => x.id === m.id);
  return ms[i + 1] ? addDays(ms[i + 1].start, -1) : addDays(addMonths(m.start, 1, s.settings.payday), -1);
}
export function monthLabel(s, m) {
  // Se nombra por el mes que financia: si cobras a final de mes, la nómina de noviembre paga diciembre
  const d = parseISO(m.start); let mo = d.getMonth(), y = d.getFullYear();
  if (d.getDate() > 15) { mo += 1; if (mo > 11) { mo = 0; y += 1; } }
  const l = monthLong(mo); return `${l[0].toUpperCase()}${l.slice(1)} ${y}`;
}
/** ¿Toca registrar la nómina? (no hay mes, o ya ha pasado el día de cobro siguiente) */
export function needsPayday(s, iso = today()) {
  const last = sortedMonths(s).at(-1);
  if (!last) return true;
  // Si el día de cobro cae en fin de semana, suele llegar el viernes antes
  const exp = addMonths(last.start, 1, s.settings.payday); const wd = parseISO(exp).getDay();
  return iso >= addDays(exp, wd === 6 ? -1 : wd === 0 ? -2 : 0);
}

export function monthInfo(s, m, iso = today()) {
  const end = monthEnd(s, m);
  const days = daysBetween(m.start, end) + 1;
  const weeks = days / 7;
  const weeklyPlanned = round2(m.weekly * weeks);
  const available = round2(m.income - m.invest - m.fixed - weeklyPlanned);
  // Si registraste la nómina tarde, las semanas anteriores no se cuentan (no estaban apuntadas)
  const track = m.trackFrom && m.trackFrom > m.start ? m.trackFrom : m.start;
  const trackedDays = Math.max(0, daysBetween(track, end) + 1);
  const weeklyTracked = round2(m.weekly * trackedDays / 7);
  const exp = s.expenses.filter((e) => inRange(e.date, m.start, end));
  const weekSpent = sum(exp.filter((e) => e.from !== 'hucha' && e.date >= track), (e) => e.amount);
  const huchaSpent = sum(exp.filter((e) => e.from === 'hucha'), (e) => e.amount);
  const elapsed = Math.min(days, Math.max(0, daysBetween(m.start, iso) + 1));
  const elapsedTracked = Math.min(trackedDays, Math.max(0, daysBetween(track, iso) + 1));
  const plannedToDate = m.weekly * (elapsedTracked / 7);
  const extraIncome = sum(s.moves.filter((x) => x.monthId === m.id && x.extraIncome), (x) => x.amount);
  const byCat = {};
  for (const e of exp) byCat[e.cat] = (byCat[e.cat] || 0) + e.amount;
  const planned = m.plan ? sum(Object.values(m.plan.goals || {}), (v) => v) + (m.plan.colchon || 0) + (m.plan.hucha || 0) : 0;
  return {
    m, end, days, weeks, weeklyPlanned, available, exp, weekSpent, huchaSpent, byCat, elapsed, progress: elapsed / days,
    weekBalance: plannedToDate - weekSpent, // + vas por debajo del presupuesto, − por encima
    track, weeklyTracked,
    planned, unassigned: round2(available - planned), extraIncome,
    label: monthLabel(s, m), closed: !!m.closed,
  };
}

// ---------- Bolsas ----------
export function potBalance(s, p) {
  const moves = sum(s.moves.filter((x) => x.pot === p.id), (x) => x.amount);
  const spent = p.type === 'hucha' ? sum(s.expenses.filter((e) => e.from === 'hucha'), (e) => e.amount) : 0;
  return round2((Number(p.initial) || 0) + moves - spent);
}
/** Inversión: aportado y valor (el valor se actualiza a mano; las aportaciones posteriores se suman). */
export function investInfo(s, p) {
  const moves = s.moves.filter((x) => x.pot === p.id);
  const invested = round2((Number(p.initial) || 0) + sum(moves, (x) => x.amount));
  let value = invested;
  // El valor manual incluye lo aportado hasta ese momento; se suman las aportaciones apuntadas después
  if (p.value != null) value = round2(Number(p.value) + sum(moves.filter((x) => (x.at || 0) > (p.valueAt || 0)), (x) => x.amount));
  return { invested, value, gain: round2(value - invested), pct: invested > 0 ? (value - invested) / invested : 0 };
}
export const colchonPot = (s) => s.pots.find((p) => p.type === 'colchon');
export const huchaPot = (s) => s.pots.find((p) => p.type === 'hucha');
export const monthlyNeedOfLiving = (s) => fixedTotal(s) + s.settings.weekly * WEEKS_PER_MONTH;
export const colchonTarget = (s) => round2(monthlyNeedOfLiving(s) * (s.settings.emergencyMonths || 6));

export function goalInfo(s, g, iso = today()) {
  const saved = potBalance(s, g);
  const left = Math.max(0, (Number(g.target) || 0) - saved);
  const months = g.date ? Math.max(1, Math.round(daysBetween(iso, g.date) / 30.44)) : null;
  return { g, saved, left, months, need: months ? left / months : null, progress: g.target ? Math.min(1, saved / g.target) : 0, done: g.target > 0 && saved >= g.target };
}

/**
 * Reparto recomendado de lo que queda tras inversión, fijos y semanas.
 * 1) Colchón hasta cubrir X meses de vida (la mitad de lo disponible mientras falte).
 * 2) Objetivos con fecha: lo que necesitan al mes, sin pasar del 60 % de lo que quede.
 * 3) El resto, a la hucha libre (caprichos, ofertas, imprevistos pequeños).
 */
export function recommend(s, available) {
  const out = { colchon: 0, goals: {}, hucha: 0, why: [] };
  let rem = Math.max(0, round2(available));
  if (!rem) { out.why.push('Este mes no queda margen tras inversión, fijos y semanas.'); return out; }
  const col = colchonPot(s); const bal = potBalance(s, col); const target = colchonTarget(s);
  if (bal < target) {
    out.colchon = Math.min(round2(target - bal), Math.round(rem * 0.5));
    out.why.push(`Colchón: tienes ${eur(bal)} de ${eur(target)} (${s.settings.emergencyMonths} meses de fijos y semanas). Mientras no esté completo va la mitad de lo que sobra.`);
    rem -= out.colchon;
  } else out.why.push('Colchón completo: ya no hace falta aportarle.');
  const goals = s.pots.filter((p) => p.type === 'goal' && !p.closed).map((g) => goalInfo(s, g)).filter((x) => x.left > 0)
    .sort((a, b) => (a.g.date || '9999').localeCompare(b.g.date || '9999'));
  let goalCap = rem * 0.6;
  for (const x of goals) {
    const want = x.need ?? x.left * 0.1;
    const amt = Math.round(Math.min(want, x.left, goalCap));
    if (amt > 0) { out.goals[x.g.id] = amt; goalCap -= amt; rem -= amt; }
  }
  if (goals.length) out.why.push('Objetivos: lo que necesitan al mes para llegar a su fecha (como mucho el 60 % de lo que queda tras el colchón).');
  out.hucha = round2(Math.max(0, rem));
  out.why.push('Hucha libre: el resto, para caprichos u ofertas sin tocar el ahorro.');
  return out;
}
const eur = (n) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' }).format(n);

/** Sugerencia de presupuesto semanal según lo que cobras (deja ~25 % para ahorrar e invertir). */
export function suggestWeekly(income, fixed, invest = 0) {
  const free = income - fixed - invest;
  return Math.max(20, Math.round((free * 0.55) / WEEKS_PER_MONTH / 5) * 5);
}

// ---------- Informe ----------
export function weeksOf(s, m) {
  const end = monthEnd(s, m); const out = [];
  const from = m.trackFrom && m.trackFrom > m.start ? m.trackFrom : m.start;
  for (let w = weekStart(from); w <= end; w = addDays(w, 7)) {
    const a = w < from ? from : w; const b = addDays(w, 6) > end ? end : addDays(w, 6);
    const share = (daysBetween(a, b) + 1) / 7;
    const spent = sum(s.expenses.filter((e) => e.from !== 'hucha' && inRange(e.date, a, b)), (e) => e.amount);
    out.push({ start: a, end: b, budget: m.weekly * share, spent, full: share === 1 });
  }
  return out;
}
export function report(s, m, iso = today()) {
  const mi = monthInfo(s, m, iso);
  const weeks = weeksOf(s, m).filter((w) => w.start <= iso);
  const fullWeeks = weeks.filter((w) => w.full && w.end < iso);
  const avgWeek = fullWeeks.length ? sum(fullWeeks, (w) => w.spent) / fullWeeks.length : null;
  const saved = m.invest + (m.plan ? (m.plan.colchon || 0) + sum(Object.values(m.plan.goals || {}), (v) => v) : 0) + Math.max(0, m.closed ? m.leftover || 0 : mi.weekBalance);
  const rate = m.income ? saved / m.income : 0;
  const tips = []; const good = [];
  if (avgWeek != null) {
    if (avgWeek <= m.weekly) good.push(`Has gastado de media ${eur(avgWeek)} por semana, dentro de tus ${eur(m.weekly)}.`);
    else tips.push(`Tu media semanal es ${eur(avgWeek)}, ${eur(avgWeek - m.weekly)} por encima de tus ${eur(m.weekly)}. O ajustas el presupuesto o recortas en ${topCat(mi.byCat)}.`);
    if (fullWeeks.length >= 3 && avgWeek < m.weekly * 0.75) tips.push(`Gastas bastante menos de lo previsto: podrías bajar el presupuesto a ${eur(Math.ceil(avgWeek / 5) * 5 + 5)} y ahorrar la diferencia desde el principio.`);
  }
  const over = weeks.filter((w) => w.spent > w.budget + 0.5);
  if (over.length) tips.push(`${over.length === 1 ? 'Una semana te pasaste' : `${over.length} semanas te pasaste`} del presupuesto.`);
  if (rate >= 0.2) good.push(`Estás ahorrando e invirtiendo el ${Math.round(rate * 100)} % de lo que cobras. Lo habitual recomendado es al menos un 20 %.`);
  else if (m.income) tips.push(`Ahorras e inviertes el ${Math.round(rate * 100)} % de lo que cobras. Intenta llegar al 20 % (${eur(m.income * 0.2)}).`);
  const fixedPct = m.income ? m.fixed / m.income : 0;
  if (fixedPct > 0.35) tips.push(`Tus gastos fijos son el ${Math.round(fixedPct * 100)} % de lo que cobras. Revisa si alguno se puede quitar o cambiar.`);
  const col = colchonPot(s); const cb = potBalance(s, col); const need = monthlyNeedOfLiving(s);
  if (need > 0) (cb >= colchonTarget(s) ? good : tips).push(`Tu colchón cubre ${(cb / need).toFixed(1).replace('.', ',')} meses de vida (objetivo: ${s.settings.emergencyMonths}).`);
  const hucha = potBalance(s, huchaPot(s));
  if (mi.huchaSpent) good.push(`De la hucha libre has usado ${eur(mi.huchaSpent)} este mes; te quedan ${eur(hucha)}.`);
  const cats = Object.entries(mi.byCat).sort((a, b) => b[1] - a[1]);
  return { mi, weeks, avgWeek, saved, rate, tips, good, cats };
}
function topCat(byCat) {
  const t = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
  return t ? catOf(t[0]).name.toLowerCase() : 'lo que más gastas';
}

/** Lo que sobró de un mes: lo no gastado de las semanas más lo que quedó sin repartir. */
export function leftoverOf(s, m) {
  const mi = monthInfo(s, m, monthEnd(s, m));
  return round2(mi.weeklyTracked - mi.weekSpent + Math.max(0, mi.unassigned));
}
export { byId };
