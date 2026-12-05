/* Economía (fase 6): libro de cuentas por jugador (ingresos y gastos por categoría y por minuto),
   mantenimiento del territorio y ayuda al último. Va por jugador para el co-op futuro. */
import { DATA } from './data.js';

const NAMES = {
  nucleos: 'Núcleo y balizas', extractores: 'Extractores', oleadas: 'Oleadas', ventas: 'Ventas', racha: 'Racha', nidos: 'Nidos', bombas: 'Bombas', mundo: 'Mapa', jefes: 'Jefes', debug: 'Debug',
  construir: 'Construir', mejorar: 'Mejorar', reparar: 'Reparar', energia: 'Energía de torres', mantenimiento: 'Mantenimiento', dios: 'Ur-Hesh',
};
export const econName = (k) => NAMES[k] || k;

export function newLedger() { return { buckets: [], total: { in: {}, out: {} } }; }

/** api: { G, players: () => [P...], wallet: get/set } */
export function createEconomy(api) {
  const E = DATA.economia, { G } = api;
  function bucket(P) {
    const s = Math.floor(G.time), L = P.econ;
    let b = L.buckets[L.buckets.length - 1];
    if (!b || b.s !== s) { b = { s, in: {}, out: {} }; L.buckets.push(b); while (L.buckets.length && L.buckets[0].s <= s - E.panel.ventana) L.buckets.shift(); }
    return b;
  }
  function earn(P, cat, v) { if (!(v > 0)) return 0; if (E.bonusEsencia?.includes(cat)) v *= Math.max(0, 1 + (P.ig?.esencia || 0) + (P.dg?.esencia || 0)); G.essence += v; const b = bucket(P); b.in[cat] = (b.in[cat] || 0) + v; P.econ.total.in[cat] = (P.econ.total.in[cat] || 0) + v; return v; }
  function spend(P, cat, v) { if (!(v > 0)) return 0; G.essence -= v; const b = bucket(P); b.out[cat] = (b.out[cat] || 0) + v; P.econ.total.out[cat] = (P.econ.total.out[cat] || 0) + v; return v; }
  /** Gasta solo si llega. */
  function trySpend(P, cat, v) { if (G.essence < v) return false; spend(P, cat, v); return true; }
  /** Ingresos y gastos por minuto (últimos 'ventana' segundos, escalados a 60 s). */
  function perMinute(P) {
    const L = P.econ, now = Math.floor(G.time), span = Math.max(1, Math.min(E.panel.ventana, now - (L.buckets[0]?.s ?? now) + 1)), k = 60 / span;
    const inn = {}, out = {};
    for (const b of L.buckets) { for (const c in b.in) inn[c] = (inn[c] || 0) + b.in[c] * k; for (const c in b.out) out[c] = (out[c] || 0) + b.out[c] * k; }
    const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
    return { in: inn, out, inTotal: sum(inn), outTotal: sum(out), net: sum(inn) - sum(out) };
  }
  /** Mantenimiento por minuto con 'regiones' reclamadas. */
  const upkeepPerMin = (regiones) => { const M = E.mantenimiento, t = Math.max(0, regiones - M.gratis); return t > 0 ? M.base * Math.pow(t, M.exponente) : 0; };
  /** Ayuda al último: multiplicador de recursos y suerte extra para P (solo con 2+ jugadores). */
  function underdog(P, territoryOf) {
    const ps = api.players(), A = E.ayudaUltimo;
    if (ps.length < A.jugadoresMin) return { recursos: 1, suerte: 0, activo: false };
    const mine = territoryOf(P), min = Math.min(...ps.map(territoryOf)), last = mine === min && ps.some((o) => territoryOf(o) > min);
    return last ? { recursos: 1 + A.recursos, suerte: A.suerte, activo: true } : { recursos: 1, suerte: 0, activo: false };
  }
  return { E, earn, spend, trySpend, perMinute, upkeepPerMin, underdog };
}
