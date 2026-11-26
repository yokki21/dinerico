// Modelo de datos de Dinerico (versión simple).
//
// Idea: cada mes cobras → apartas inversión y fijos → vives con un presupuesto semanal
// que se repone cada lunes → lo que queda se reparte entre colchón, objetivos y hucha libre.
import { uid } from './util.js';

export const CATS = [
  { id: 'comida', name: 'Comida', icon: '🍔' },
  { id: 'super', name: 'Súper', icon: '🛒' },
  { id: 'ocio', name: 'Ocio', icon: '🎉' },
  { id: 'transporte', name: 'Transporte', icon: '🚗' },
  { id: 'compras', name: 'Compras', icon: '🛍️' },
  { id: 'otros', name: 'Otros', icon: '📦' },
];
export const catOf = (id) => CATS.find((c) => c.id === id) || CATS.at(-1);

export function defaultState() {
  return ensurePots({
    meta: { schema: 1, createdAt: new Date().toISOString(), savedAt: null },
    settings: {
      name: '',
      currency: 'EUR',
      theme: 'auto',
      onboarded: false,
      hideAmounts: false,
      salary: 0, // lo que sueles cobrar
      payday: 28, // día habitual de cobro
      weekly: 100, // presupuesto semanal
      invest: 0, // lo que apartas para invertir cada mes
      investTo: null, // inversión por defecto
      emergencyMonths: 6, // meses de gastos en el colchón
      leftoverTo: 'colchon', // a dónde va lo que sobra de las semanas: 'colchon' | 'hucha'
      lastBackup: null,
    },
    fixed: [], // { id, name, amount } gastos fijos mensuales
    months: [], // { id, start, income, invest, fixed, weekly, plan:{colchon,hucha,goals:{id:amt}}, closed, leftover }
    expenses: [], // { id, date, amount, cat, note, from:'semana'|'hucha' }
    pots: [], // { id, type:'colchon'|'hucha'|'goal'|'invest', name, icon, target, date, initial, value, valueDate }
    moves: [], // { id, date, pot, amount, note, monthId } aportaciones (+) o retiradas (−)
  });
}

/** Bolsas que siempre existen. */
export function ensurePots(s) {
  if (!s.pots.some((p) => p.type === 'colchon')) s.pots.unshift({ id: 'colchon', type: 'colchon', name: 'Colchón', icon: '🛟', initial: 0 });
  if (!s.pots.some((p) => p.type === 'hucha')) s.pots.splice(1, 0, { id: 'hucha', type: 'hucha', name: 'Hucha libre', icon: '🐷', initial: 0 });
  return s;
}

export function migrate(s) {
  const d = defaultState();
  const out = { ...d, ...s };
  out.meta = { ...d.meta, ...(s.meta || {}) };
  out.settings = { ...d.settings, ...(s.settings || {}) };
  for (const k of ['fixed', 'months', 'expenses', 'pots', 'moves']) if (!Array.isArray(out[k])) out[k] = [];
  return ensurePots(out);
}

export const newId = uid;

export const FIXED_SUGGEST = ['Aportación a casa', 'Móvil', 'Gimnasio', 'Streaming', 'Spotify', 'Seguro coche', 'Transporte público', 'Alquiler'];
