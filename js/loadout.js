/* Equipo del jugador: arma (R), reliquia, accesorios (5 a 7), habilidades de movimiento y carga del definitivo.
   Va por jugador para que el co-op futuro solo tenga que crear uno por cada guardián. */
import { DATA } from './data.js';

export function newLoadout() {
  const cfg = DATA.hud;
  return {
    weapon: null,              // fase 2: { id, prefijo, nivel }
    relic: null,               // fase 2: id de reliquia
    accessories: [],           // fase 2: [{ id, nivel }]
    accSlots: cfg.accesorios.ranurasIniciales,
    unlocked: {},              // ranura extra -> true
    abilities: cfg.habilidades.map((h) => ({ ...h, cd: 0 })),
    ult: { charge: 0, max: cfg.definitivoProvisional.cargaMax },
  };
}

export function syncSlots(L) {
  const a = DATA.hud.accesorios;
  L.accSlots = Math.min(a.ranurasMaximas, a.ranurasIniciales + Object.keys(L.unlocked).length + (L.extraSlots || 0));
}
/** Abre una ranura extra de accesorio (6.ª o 7.ª). Devuelve su regla, o null si ya estaba abierta. */
export function unlockAccessorySlot(L, slot) {
  const rule = DATA.hud.accesorios.desbloqueos.find((d) => d.ranura === slot);
  if (!rule || L.unlocked[slot]) return null;
  L.unlocked[slot] = true; syncSlots(L);
  return rule;
}
/** Abre la ranura de un objeto concreto (por ejemplo el Corazón demoníaco). */
export function unlockByItem(L, itemId) {
  const rule = DATA.hud.accesorios.desbloqueos.find((d) => d.tipo === 'objeto' && d.id === itemId);
  return rule ? unlockAccessorySlot(L, rule.ranura) : null;
}
/** Comprueba los hitos de progreso (stats: { regiones, ... }). Devuelve la regla que se acaba de cumplir. */
export function checkMilestones(L, stats) {
  for (const d of DATA.hud.accesorios.desbloqueos) {
    if (d.tipo === 'hito' && !L.unlocked[d.ranura] && (stats[d.stat] || 0) >= d.valor) return unlockAccessorySlot(L, d.ranura);
  }
  return null;
}
/** Texto de cómo se abre una ranura bloqueada (índice 1..7). */
export function lockedReason(slot) {
  const d = DATA.hud.accesorios.desbloqueos.find((x) => x.ranura === slot);
  return d ? d.texto : 'Bloqueada';
}

export function addUltCharge(L, dmg) {
  if (!L) return;
  L.ult.charge = Math.min(L.ult.max, L.ult.charge + dmg * DATA.hud.definitivoProvisional.cargaPorDanio);
}
export const ultReady = (L) => L.ult.charge >= L.ult.max;
export const ultPct = (L) => L.ult.charge / L.ult.max;
