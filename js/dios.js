/* El dios antiguo Ur-Hesh: las habilidades increíbles se ganan apostando con él.
   En su altar (junto al núcleo, tecla E) pones sobre la piedra lo que quieras de lo que tienes: recursos, tu cuerpo,
   tu equipo, tus objetos, tus habilidades, tus dones, tus balizas y defensas, maldiciones e incluso la partida entera.
   Todo vale "favor". Eliges un premio (un don, una ascensión de habilidad o el segundo sello) y la ruleta decide:
   probabilidad = favor / (favor + precio). Si ganas te quedas con todo y con el premio; si pierdes, el dios se lo queda.
   Todo número sale de data/dios.json. Va por jugador (P.dios) para el co-op futuro. */
import { DATA } from './data.js';

export const newDiosState = () => ({ dones: {}, slots: [null, null], cd: {}, perm: {}, flags: {}, curses: {}, temp: {}, tempT: {}, losses: 0, wins: 0, bets: 0, rezCd: 0, capricho: null, caprT: 0, lost: [] });

/** api: { THREE, scene, P, G, ARS, ABL, ITM, CH, ECO, BMB, enemies, nests, cores, buildings, removeBuilding, loseCore, hurtCore, spawnEnemy, spawnNest, evoAdd, bigWaveNow,
 *   emit, ring, zap, sfx, tone, banner, toast, dmgNum, purifyCircle, aimPoint, aim, walkable, colliders, toScreen, playerMesh, renderLoadout, renderBombHud, gameOver, heal, keys } */
export function createDios(api) {
  const { THREE, scene, P, G, ARS, ABL } = api;
  const D = DATA.dios, R = D.reglas, V = D.valores;
  const DON = Object.fromEntries(D.dones.lista.map((d) => [d.id, d]));
  const BODY = Object.fromEntries(D.cuerpo.lista.map((d) => [d.id, d]));
  const CUR = Object.fromEntries(D.maldiciones.lista.map((d) => [d.id, d]));
  const S = () => P.dios;
  const rand = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2, hyp = Math.hypot;
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const ico = (n) => `assets/iconos/${n}.svg`;
  const $ = (id) => document.getElementById(id);
  const fmtT = (s) => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ' ' + Math.round(s % 60) + ' s' : ''}` : `${Math.round(s)} s`);
  const weaponHit = () => (ARS.weaponDef()?.danio || 5) * ARS.C.escalaDanio;

  /* =============== dones: rangos y números =============== */
  const rank = (id) => S().dones[id] || 0;
  /** Números del don en un rango (del 4 en adelante crece sin tope). */
  function par(id, r = rank(id)) {
    const d = DON[id], L = d.rangos; if (!r) return null;
    if (r <= L.length) return { ...L[r - 1] };
    const I = D.dones.rangoInfinito, extra = r - L.length, top = L[L.length - 1], out = {};
    for (const k in top) {
      const v = top[k];
      if (k === 'precio') out[k] = Math.round(v * Math.pow(I.precio, extra));
      else if (k === 'recarga') out[k] = +(v * Math.max(I.recargaMin, 1 - 0.06 * extra)).toFixed(1);
      else if (k === 'prob') out[k] = Math.min(0.6, v * (1 + I.poder * extra));
      else if (k === 'vida') out[k] = v;
      else out[k] = typeof v === 'number' ? +(v * (1 + I.poder * extra)).toFixed(2) : v;
    }
    return out;
  }
  const maxRank = (id) => DON[id].max || Infinity;
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const roman = (n) => ROMAN[n] || `${n}`;
  function descOf(id, r) {
    const p = par(id, r) || par(id, 1);
    return DON[id].desc.replace(/\{(\w+)(%?)\}/g, (_, k, pc) => { const v = p[k]; if (v === undefined) return ''; return pc ? Math.round(v * 100) : String(+(+v).toFixed(2)).replace('.', ','); });
  }

  /* =============== estadísticas (P.dg, que el arsenal suma con gs) =============== */
  function recompute() {
    const s = S(), g = {};
    const add = (k, v) => { g[k] = (g[k] || 0) + v; };
    for (const k in s.perm) add(k, s.perm[k]);
    if (rank('ojo')) { const p = par('ojo'); add('critico', p.critico); add('danioCritico', p.danioCritico); }
    if (rank('raiz')) add('regen', par('raiz').regen);
    if (rank('codicia')) { const p = par('codicia'); add('esencia', p.esencia); add('suerte', p.suerte); }
    for (const k in s.temp) add(k, s.temp[k]);
    if (s.curses.pobreza) add('esencia', -s.curses.pobreza.p);
    P.dg = g;
  }

  /* =============== lo que se puede apostar =============== */
  const rarOf = (o) => Math.max(0, Math.min(5, o?.rareza ?? 0));
  const amenaza = () => Math.max(1, G.wave || 1);
  /** Lista de todo lo que tienes ahora y puedes poner sobre la piedra. Cada ficha: { key, cat, nombre, icono, rar, texto, favor, grados?, lose(g) } */
  function stakes() {
    const out = [], s = S();
    const ess = Math.floor(G.essence || 0);
    // recursos
    if (ess >= 10) for (const f of [0.25, 0.5, 1]) { const n = Math.floor(ess * f); if (n >= 10) out.push({ key: 'ess:' + f, cat: 'recursos', nombre: f === 1 ? 'Toda tu esencia' : `${Math.round(f * 100)} % de tu esencia`, icono: 'gems', texto: `${n} esencia`, favor: n / V.esenciaPorFavor, lose: () => api.ECO.spend(P, 'dios', Math.min(n, G.essence)) }); }
    const fr = G.fragmentos || 0;
    if (fr > 0) out.push({ key: 'frag', cat: 'recursos', nombre: 'Tus fragmentos', icono: 'crystal-shine', texto: `${fr} fragmentos`, favor: fr * V.fragmentoFavor, lose: () => { G.fragmentos = Math.max(0, (G.fragmentos || 0) - fr); } });
    const ec = P.abil?.ecos || 0;
    if (ec > 0) out.push({ key: 'ecos', cat: 'recursos', nombre: 'Tus ecos', icono: 'concentration-orb', texto: `${ec} ecos`, favor: ec * V.ecoFavor, lose: () => { P.abil.ecos = Math.max(0, P.abil.ecos - ec); } });
    const co = P.cofres?.n || 0;
    if (co > 0) out.push({ key: 'cofres', cat: 'recursos', nombre: co === 1 ? 'Tu cofre sin abrir' : `Tus ${co} cofres sin abrir`, icono: 'locked-chest', texto: `${co} ${co === 1 ? 'cofre' : 'cofres'}`, favor: co * V.cofreFavor, lose: () => { P.cofres.n = Math.max(0, P.cofres.n - co); } });
    for (const id in P.bombs?.inv || {}) { const n = P.bombs.inv[id], b = api.BMB.BY[id]; if (n > 0 && b) out.push({ key: 'bomba:' + id, cat: 'recursos', nombre: n > 1 ? `${n} × ${b.nombre}` : b.nombre, icono: b.icono, rar: Math.min(5, b.nivel), texto: `bomba de nivel ${b.nivel}`, favor: n * (V.bombaFavor[b.nivel - 1] || 5), lose: () => { P.bombs.inv[id] = 0; api.renderBombHud?.(true); } }); }
    if (window.ANTIGUAS?.count) { const n = window.ANTIGUAS.count(); if (n > 0) { out.push({ key: 'antigua:1', cat: 'recursos', nombre: 'Una reliquia antigua', icono: 'ammonite-fossil', texto: 'la más común de tu bolsa', favor: V.reliquiaAntiguaFavor, lose: () => window.ANTIGUAS.take(1) }); if (n > 1) out.push({ key: 'antigua:all', cat: 'recursos', nombre: `Tus ${n} reliquias antiguas`, icono: 'ammonite-fossil', texto: 'toda la bolsa', favor: n * V.reliquiaAntiguaFavor, lose: () => window.ANTIGUAS.take(n) }); } }
    // cuerpo
    for (const b of D.cuerpo.lista) {
      if (b.grados[0].flag && s.flags[b.grados[0].flag]) continue;
      out.push({ key: 'cuerpo:' + b.id, cat: 'cuerpo', nombre: b.nombre, icono: b.icono, texto: b.grados[0].flag ? b.texto : `${b.texto}, para siempre`, grados: b.grados.map((g) => ({ etiqueta: g.etiqueta, favor: g.favor })), favor: b.grados[0].favor, lose: (gi) => loseBody(b, b.grados[gi] || b.grados[0]) });
    }
    // equipo
    const L = P.loadout, w = L.weapon;
    if (w) {
      const d = ARS.W[w.id];
      if (d) out.push({ key: 'arma', cat: 'equipo', nombre: ARS.weaponName(w), icono: d.icono, rar: rarOf(d), texto: 'tu arma: vuelves al arma inicial', favor: V.armaPorRareza[rarOf(d)], lose: () => { ARS.equipWeapon(ARS.makeWeapon(ARS.C.armaInicial, 'normal')); api.renderLoadout?.(); } });
      if (w.prefijo && w.prefijo !== 'normal' && ARS.PRE[w.prefijo]?.nombre) out.push({ key: 'prefijo', cat: 'equipo', nombre: `Prefijo «${ARS.PRE[w.prefijo].nombre}»`, icono: 'scroll-unfurled', texto: 'tu arma pierde su prefijo', favor: V.prefijoFavor, lose: () => { if (P.loadout.weapon) { P.loadout.weapon.prefijo = 'normal'; ARS.recompute(); api.renderLoadout?.(); } } });
    }
    L.accessories.forEach((a) => { const d = ARS.ACC[a.id]; if (!d) return; out.push({ key: 'acc:' + a.id, cat: 'equipo', nombre: d.nombre + ((a.nivel || 1) > 1 ? ` +${a.nivel - 1}` : ''), icono: d.icono, rar: rarOf(d), texto: 'accesorio', favor: V.accesorioPorRareza[rarOf(d)] * (1 + 0.5 * ((a.nivel || 1) - 1)), lose: () => { const i = P.loadout.accessories.findIndex((x) => x.id === a.id); if (i >= 0) P.loadout.accessories.splice(i, 1); ARS.recompute(); api.renderLoadout?.(); } }); });
    if (L.relic && ARS.REL[L.relic.id]) { const d = ARS.REL[L.relic.id]; out.push({ key: 'reliquia', cat: 'equipo', nombre: d.nombre, icono: d.icono, rar: rarOf(d), texto: 'reliquia', favor: V.reliquiaPorRareza[rarOf(d)], lose: () => { P.loadout.relic = null; ARS.recompute(); api.renderLoadout?.(); } }); }
    for (const id of api.ITM.owned()) { const o = api.ITM.BY[id], n = api.ITM.count(id); if (!o || !n) continue; out.push({ key: 'obj:' + id, cat: 'objetos', nombre: n > 1 ? `${o.nombre} ×${n}` : o.nombre, icono: o.icono, rar: rarOf(o), texto: 'objeto pasivo', favor: V.objetoPorRareza[rarOf(o)] * n, lose: () => { P.items.n[id] = 0; api.ITM.recompute(); api.ITM.buildOrbits?.(); api.renderLoadout?.(); } }); }
    for (const id in P.abil?.owned || {}) {
      const l = ABL.level(id), h = ABL.BY[id]; if (!h || !l || (id === 'embestida' && l <= 1)) continue;
      const spent = h.coste.slice(0, l).reduce((a, b) => a + b, 0) + (l === h.niveles.length && D.ascensiones.precio[id] ? D.ascensiones.precio[id] / V.habilidadPorEco : 0);
      out.push({ key: 'hab:' + id, cat: 'habilidades', nombre: `${h.niveles[l - 1].nombre || h.nombre} (nivel ${l})`, icono: h.icono, texto: id === 'embestida' ? 'tu embestida vuelve al nivel 1' : 'pierdes la habilidad', favor: Math.max(5, spent * V.habilidadPorEco), lose: () => { ABL.lose(id); api.renderLoadout?.(); } });
    }
    for (const id in s.dones) { const r = rank(id), d = DON[id]; if (!r) continue; out.push({ key: 'don:' + id, cat: 'habilidades', nombre: `${d.nombre} ${roman(r)}`, icono: d.icono, rar: 5, texto: 'don del dios: vuelve a él', favor: totalPrice(id, r) * V.donPorPrecio, lose: () => loseDon(id) }); }
    // dominio
    api.cores().filter((c) => !c.main).forEach((c, i) => out.push({ key: 'baliza:' + i, cat: 'dominio', nombre: `Baliza ${i + 1}`, icono: 'radar-dish', texto: 'cae y se convierte en nido', favor: V.balizaFavor + V.balizaPorAmenaza * amenaza(), lose: () => { if (api.cores().includes(c)) api.loseCore(c); } }));
    const byType = {};
    for (const b of api.buildings()) { if (b.type === 'extractor' || b.type === 'escudo' || b.type === 'tower' || b.type === 'mortar' || b.type === 'beacon' || b.type === 'wall' || b.type === 'trap') (byType[b.type] = byType[b.type] || []).push(b); }
    const TN = { tower: ['Tus torres', 'tower'], mortar: ['Tus morteros', 'cannon'], beacon: ['Tus faros', 'beams-aura'], wall: ['Tus muros', 'stone-block'], trap: ['Tus trampas', 'barbed-nails'], extractor: ['Tus extractores', 'gold-nuggets'], escudo: ['Tus escudos', 'bell-shield'] };
    for (const t in byType) { const list = byType[t], lv = list.reduce((a, b) => a + (b.lvl || 1), 0); out.push({ key: 'def:' + t, cat: 'dominio', nombre: `${TN[t][0]} (${list.length})`, icono: TN[t][1], texto: 'se derrumban todas', favor: lv * V.edificioPorNivel * (t === 'wall' || t === 'trap' ? 0.4 : 1), lose: () => { for (const b of [...api.buildings()]) if (b.type === t) api.removeBuilding(b); } }); }
    const mc = api.cores().find((c) => c.main);
    if (mc && mc.hp > mc.maxHp * 0.35) out.push({ key: 'nucleo', cat: 'dominio', nombre: 'La vida del núcleo', icono: 'crystal-growth', texto: 'pierde el 30 % de su vida máxima', favor: V.nucleoFavor, lose: () => api.hurtCore(mc, mc.maxHp * 0.3) });
    // destino: maldiciones
    for (const c of D.maldiciones.lista) out.push({ key: 'mal:' + c.id, cat: 'destino', nombre: c.nombre, icono: c.icono, texto: curseText(c, 0), grados: D.maldiciones.grados.map((g, gi) => ({ etiqueta: g.etiqueta, favor: c.favor * g.favor, texto: curseText(c, gi) })), favor: c.favor, lose: (gi) => curse(c, gi) });
    // alma
    out.push({ key: 'partida', cat: 'alma', nombre: 'Tu partida', icono: 'skull-crossed-bones', rar: 5, texto: 'si pierdes, la partida termina', favor: V.partidaFavor + V.partidaPorAmenaza * amenaza(), lose: () => setTimeout(() => api.gameOver('dios'), 900) });
    // capricho del dios
    if (s.capricho) { const c = out.find((x) => x.key === s.capricho); if (c) c.capricho = true; }
    return out;
  }
  const CATS = [['recursos', 'Recursos'], ['cuerpo', 'Cuerpo'], ['equipo', 'Equipo'], ['objetos', 'Objetos'], ['habilidades', 'Poderes'], ['dominio', 'Dominio'], ['destino', 'Maldiciones'], ['alma', 'Alma']];
  function curseText(c, gi) {
    const g = D.maldiciones.grados[gi], d = c.duracion * g.mult, p = (c.potencia || 0) * (c.id === 'furia' || c.id === 'marea' ? 1 + 0.5 * (g.mult - 1) : g.mult);
    const n = Math.round((c.potencia || 1) * g.mult);
    return c.texto.replace('{d}', fmtT(d)).replace('{p}', c.id === 'plaga' ? Math.round(p * 100) : c.id === 'sangria' ? (p * 100).toFixed(1).replace('.', ',') : Math.round(p * 100)).replace('{n}', n);
  }
  function favorOf(ch, gi = 0) { const base = ch.grados ? ch.grados[gi]?.favor ?? ch.favor : ch.favor; return base * (ch.capricho ? R.capricho.multiplicador : 1); }

  /* =============== perder lo apostado =============== */
  function loseBody(b, g) {
    const s = S();
    if (g.flag) { s.flags[g.flag] = 1; applyFlags(); return; }
    if (g.stat === 'vidaMaxPct') { const cut = Math.round(P.maxHp * -g.valor); P.maxHp = Math.max(10, P.maxHp - cut); P.hp = Math.min(P.hp, P.maxHp); return; }
    s.perm[g.stat] = (s.perm[g.stat] || 0) + g.valor; recompute();
  }
  function applyFlags() {
    const s = S(), blind = s.flags.ciega || s.curses.ceguera;
    const mm = document.querySelector('.minimap-wrap'); if (mm) mm.style.visibility = blind ? 'hidden' : '';
    let dk = $('dz-dark'); if (!dk) { dk = document.createElement('div'); dk.id = 'dz-dark'; $('game')?.after(dk); }
    dk.hidden = !s.curses.ceguera;
    document.body.classList.toggle('dz-silence', !!s.curses.silencio);
  }
  function curse(c, gi) {
    const s = S(), g = D.maldiciones.grados[gi], dur = c.duracion * g.mult, n = Math.round((c.potencia || 1) * g.mult);
    if (c.id === 'marea') api.bigWaveNow(c.potencia * (1 + 0.5 * (g.mult - 1)));
    else if (c.id === 'plaga') api.evoAdd(c.potencia * g.mult);
    else if (c.id === 'juicio') { for (let k = 0; k < n; k++) { const a = rand(0, TAU); const e = api.spawnEnemy('brute', P.x + Math.cos(a) * 7, P.z + Math.sin(a) * 7, { mode: 'aggro', rank: 'jefe', delay: 0.8 + k * 0.3 }); if (e) e.herald = true; } }
    else if (c.id === 'olvido') { for (let k = 0; k < n; k++) { const pool = stakes().filter((x) => ['equipo', 'objetos', 'habilidades', 'recursos'].includes(x.cat)); if (!pool.length) break; const x = pick(pool); x.lose(0); s.lost.push(x.nombre); api.toast(`Olvido: Ur-Hesh se lleva ${x.nombre}`); } }
    else if (c.id === 'eclipse') { for (let k = 0; k < n; k++) setTimeout(() => api.spawnNest(), 400 + k * 500); }
    else s.curses[c.id] = { t: dur, max: dur, p: (c.potencia || 0) * (c.id === 'furia' ? 1 + 0.5 * (g.mult - 1) : 1) };
    recompute(); applyFlags();
  }
  function loseDon(id) { const s = S(); delete s.dones[id]; delete s.cd[id]; s.slots = s.slots.map((x) => (x === id ? null : x)); recompute(); renderHud(true); }

  /* =============== premios =============== */
  function totalPrice(id, r) { let t = 0; for (let k = 1; k <= r; k++) t += par(id, k).precio; return t; }
  /** Premios que se pueden pedir ahora. */
  function prizes() {
    const out = [];
    for (const d of D.dones.lista) {
      const r = rank(d.id); if (r >= maxRank(d.id)) continue;
      const p = par(d.id, r + 1);
      out.push({ key: 'don:' + d.id, kind: 'don', id: d.id, nombre: `${d.nombre}${d.tipo === 'sello' ? '' : ' ' + roman(r + 1)}`, icono: d.icono, color: d.color, tipo: d.tipo, estilo: d.estilo, desc: descOf(d.id, r + 1), precio: p.precio, sube: r > 0 });
    }
    for (const id in D.ascensiones.precio) {
      const h = ABL.BY[id]; if (!h) continue;
      const l = ABL.level(id), top = h.niveles.length, ok = l === top - 1;
      if (l >= top) continue;
      out.push({ key: 'asc:' + id, kind: 'asc', id, nombre: `Ascensión: ${h.niveles[top - 1].nombre || h.nombre}`, icono: h.icono, color: '#9fe7ff', tipo: 'ascension', estilo: h.nombre, desc: h.niveles[top - 1].desc, precio: D.ascensiones.precio[id], bloqueo: ok ? '' : `Necesitas ${h.nombre} en nivel ${top - 1} (tienes ${l})` });
    }
    return out;
  }
  function grant(pr) {
    const s = S();
    if (pr.kind === 'asc') { ABL.ascend(pr.id); if (pr.id === 'embestida') api.refillDash?.(); api.renderLoadout?.(); return; }
    s.dones[pr.id] = rank(pr.id) + 1;
    const d = DON[pr.id];
    if (d.tipo === 'activo' && !s.slots.includes(pr.id)) { const free = s.slots.findIndex((x, i) => !x && slotOpen(i)); if (free >= 0) s.slots[free] = pr.id; }
    recompute(); renderHud(true);
  }
  function ungrant(pr, prevRank) { const s = S(); if (prevRank <= 0) loseDon(pr.id); else { s.dones[pr.id] = prevRank; recompute(); renderHud(true); } }
  const slotOpen = (i) => i === 0 || rank('sello') > 0;

  /* =============== la apuesta =============== */
  const consuelo = () => Math.min(R.consueloMax, S().losses * R.consueloPorDerrota);
  function chanceFor(favor, precio) { if (!favor || !precio) return 0; return Math.max(R.probMin, Math.min(R.probMax, favor / (favor + precio))); }

  /* =============== activos (teclas X / Z) =============== */
  const fxList = [], fires = [], echoes = [], timers = [];
  const addMat = (color, op = 0.85) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  function beam(x, z, color = 0xffe46a, h = 26, w = 0.35, life = 0.35) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w, w * 0.6, h, 6, 1, true), addMat(color, 0.9)); m.position.set(x, h / 2, z); scene.add(m); fxList.push({ m, t: life, max: life, grow: 0 });
  }
  function shock(x, z, r, color, life = 0.5) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), addMat(color, 0.9)); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.25, z); m.scale.setScalar(0.1); scene.add(m); fxList.push({ m, t: life, max: life, grow: r });
  }
  const allTargets = () => [...api.enemies(), ...api.nests()];
  function blast(x, z, r, mult, col = [0xffd36a, 0xff9a3a, 0xffffff], kb = 8) {
    for (const t of allTargets()) if (hyp(t.x - x, t.z - z) < r + (t.r || 0.5)) ARS.hit(t, weaponHit() * mult * (t.isNest ? 0.6 : 1), { kb, ang: Math.atan2(t.z - z, t.x - x) });
    api.emit(x, 0.6, z, 26, col, { speed: 8, up: 6, life: 0.7, size: 0.25 }); shock(x, z, r, col[0]); api.ring(x, z, r, col[0], 0.5);
  }
  function fire(x, z, t, dmg) { fires.push({ x, z, t, dmg, tick: 0 }); }

  const ACT = {
    juicio(p) {
      const list = api.enemies().filter((e) => hyp(e.x - P.x, e.z - P.z) < 24).sort((a, b) => hyp(a.x - P.x, a.z - P.z) - hyp(b.x - P.x, b.z - P.z)).slice(0, p.n);
      if (!list.length) for (let k = 0; k < 6; k++) list.push({ x: P.x + rand(-8, 8), z: P.z + rand(-8, 8), ghost: true });
      list.forEach((e, k) => timers.push({ t: 0.05 + k * 0.05, fn: () => { const x = e.ghost ? e.x : e.x, z = e.z; beam(x, z, 0xffe46a); blast(x, z, p.radio, p.danio, [0xffe46a, 0xffffff, 0x9ffcff], 4); api.purifyCircle(x, z, p.radio, 2); if (k % 3 === 0) api.sfx('zap'); } }));
      G.flash = Math.max(G.flash || 0, 0.35); G.shake = Math.max(G.shake, 0.4);
    },
    singularidad(p) {
      const [ax, az] = api.aimPoint(); let dx = ax - P.x, dz = az - P.z; const d = hyp(dx, dz) || 1; const k = Math.min(1, 15 / d);
      const x = P.x + dx * k, z = P.z + dz * k;
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.9, 18, 12), new THREE.MeshBasicMaterial({ color: 0x000000 })); core.position.set(x, 1.4, z);
      const halo = new THREE.Mesh(new THREE.RingGeometry(1, 2.4, 40), addMat(0xb38cff, 0.8)); halo.rotation.x = -Math.PI / 2.3; halo.position.set(x, 1.4, z);
      scene.add(core, halo); echoes.push({ kind: 'sing', x, z, p, t: p.duracion, tick: 0, core, halo });
      api.sfx('boom');
    },
    avatar(p) { const s = S(); s.avatarT = p.duracion; s.avatarP = p; s.temp.danio = p.danio; s.temp.velMov = 0.4; s.tempT.danio = s.tempT.velMov = p.duracion; recompute(); api.banner('Avatar de Ur-Hesh', `${p.duracion} s · invulnerable`, true, 1.6); api.sfx('level'); G.shake = 0.6; },
    reloj(p) { const s = S(); s.stopT = Math.max(s.stopT || 0, p.duracion); document.body.classList.add('dz-time'); api.sfx('zap'); shock(P.x, P.z, 30, 0x9fdcff, 0.9); },
    meteoro(p) {
      const [x, z] = api.aimPoint();
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 1), new THREE.MeshBasicMaterial({ color: 0xff7a2f })); rock.position.set(x + 14, 40, z - 10); scene.add(rock);
      const mark = new THREE.Mesh(new THREE.RingGeometry(p.radio * 0.9, p.radio, 48), addMat(0xff4a2a, 0.5)); mark.rotation.x = -Math.PI / 2; mark.position.set(x, 0.2, z); scene.add(mark);
      echoes.push({ kind: 'meteor', x, z, p, t: 1, rock, mark });
    },
    marea(p) { echoes.push({ kind: 'wave', x: P.x, z: P.z, p, r: 0, hit: new Set(), m: (() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), addMat(0x6ee06a, 0.85)); m.rotation.x = -Math.PI / 2; m.position.set(P.x, 0.3, P.z); scene.add(m); return m; })() }); api.sfx('clear'); },
    legion(p) {
      for (let k = 0; k < p.n; k++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), addMat(0x7dfff0, 0.95)); scene.add(m); echoes.push({ kind: 'echo', a: (k / p.n) * TAU, t: p.duracion, cd: rand(0, 0.5), p, m }); }
      api.sfx('level');
    },
    tormenta(p) {
      let cur = { x: P.x, z: P.z }; const pts = [{ x: P.x, z: P.z }], hit = new Set();
      for (let k = 0; k < p.saltos; k++) {
        let best = null, bd = k === 0 ? 14 : 8;
        for (const e of api.enemies()) { if (hit.has(e)) continue; const d = hyp(e.x - cur.x, e.z - cur.z); if (d < bd) { bd = d; best = e; } }
        if (!best) break; hit.add(best); pts.push({ x: best.x, z: best.z }); ARS.hit(best, weaponHit() * p.danio, { kb: 2, estado: 'rayo', prob: 1 }); cur = best;
      }
      if (pts.length > 1) { api.zap(pts, 0xffe46a); api.zap(pts, 0xffffff); api.sfx('zap'); } else api.toast('No hay enemigos cerca');
    },
    cometa(p) { const [fx, fz] = api.aim(); const s = S(); const dur = p.dist / 34; s.comet = { t: dur, vx: fx * 34, vz: fz * 34, p, hit: new Set(), acc: 0 }; P.iframe = Math.max(P.iframe, dur + 0.2); api.sfx('dash'); },
  };
  const silenced = () => !!S().curses.silencio;
  function use(slot) {
    const s = S(), id = s.slots[slot];
    if (!slotOpen(slot)) { api.toast('La ranura Z se abre con el don Segundo sello de Ur-Hesh'); return false; }
    if (!id) { api.toast('No llevas ningún don aquí: gánalo en el altar de Ur-Hesh (E)'); return false; }
    if (silenced()) { api.toast('Silencio: Ur-Hesh no te deja usar tus dones'); return false; }
    if ((s.cd[id] || 0) > 0) return false;
    const p = par(id); ACT[id]?.(p); s.cd[id] = p.recarga * (P.cdMul || 1); renderHud(true); return true;
  }
  /** Movimiento forzado del cometa. Devuelve true si controla la velocidad. */
  function move(dt) {
    const c = S().comet; if (!c) return false;
    c.t -= dt; P.vx = c.vx; P.vz = c.vz; c.acc += dt;
    if (c.acc > 0.05) { c.acc = 0; fire(P.x, P.z, c.p.fuego, weaponHit() * 0.4); }
    api.emit(P.x, 0.8, P.z, 3, [0xff9a3a, 0xffd36a, 0xffffff], { speed: 2, up: 1, life: 0.4, size: 0.3 });
    for (const t of allTargets()) if (!c.hit.has(t) && hyp(t.x - P.x, t.z - P.z) < (t.r || 0.5) + 1.6) { c.hit.add(t); ARS.hit(t, weaponHit() * c.p.danio * (t.isNest ? 0.6 : 1), { kb: 12 }); }
    if (c.t <= 0) { S().comet = null; blast(P.x, P.z, 3.5, c.p.danio * 0.5, [0xff9a3a, 0xffd36a, 0xffffff]); P.vx *= 0.2; P.vz *= 0.2; }
    return true;
  }
  const flying = () => !!S().comet;

  /* =============== pasivos =============== */
  function cheatDeath() {
    const s = S(); if (!rank('resurreccion') || s.rezCd > 0) return false;
    const p = par('resurreccion'); P.hp = Math.max(1, Math.round(P.maxHp * p.vida)); P.iframe = 2; s.rezCd = p.recarga;
    blast(P.x, P.z, 6, 4, [0xffd36a, 0xffffff, 0x7dfff0], 14); beam(P.x, P.z, 0xffd36a, 30, 0.9, 0.8);
    api.banner('Segunda piel', 'Ur-Hesh no ha terminado contigo', true, 2); api.sfx('level'); G.shake = 0.7; G.flash = 0.6;
    return true;
  }
  function onKill(e) {
    if (!rank('hambre')) return;
    const p = par('hambre'); api.heal(p.cura);
    if (Math.random() < p.prob) { blast(e.x, e.z, 2.8, p.danio, [0xd02a55, 0x8c4dff, 0xffffff], 5); }
  }
  /** Dt del enjambre: 0 con el reloj detenido, más con la furia. */
  function swarmTime() { const s = S(); if (s.stopT > 0) return 0; return s.curses.furia ? 1 + s.curses.furia.p : 1; }

  /* =============== por fotograma =============== */
  let raizT = 0, lastHp = null;
  function update(dt) {
    const s = S();
    for (const id in s.cd) if (s.cd[id] > 0) s.cd[id] = Math.max(0, s.cd[id] - dt);
    if (s.rezCd > 0) s.rezCd -= dt;
    // temporales
    let ch = false; for (const k in s.tempT) { s.tempT[k] -= dt; if (s.tempT[k] <= 0) { delete s.tempT[k]; delete s.temp[k]; ch = true; } }
    for (const k in s.curses) { const c = s.curses[k]; c.t -= dt; if (c.t <= 0) { delete s.curses[k]; ch = true; api.toast(`Se acaba la maldición: ${CUR[k]?.nombre || k}`); } }
    if (ch) { recompute(); applyFlags(); }
    if (s.curses.sangria) P.hp = Math.max(1, P.hp - P.maxHp * s.curses.sangria.p * dt);
    if (s.curses.hambre && lastHp !== null && P.hp > lastHp) P.hp = lastHp;
    lastHp = P.hp;
    // avatar
    const big = s.avatarT > 0; if (big) { s.avatarT -= dt; P.iframe = Math.max(P.iframe, 0.15); s.stompT = (s.stompT || 0) - dt; if (s.stompT <= 0 && hyp(P.vx, P.vz) > 1) { s.stompT = 0.42; blast(P.x, P.z, s.avatarP.radio, s.avatarP.pisoton, [0xff9a3a, 0x5a3a20, 0xffd36a], 6); G.shake = Math.max(G.shake, 0.25); } }
    const sc = api.playerMesh.scale.x, want = big ? 2.1 : 1; if (Math.abs(sc - want) > 0.01) api.playerMesh.scale.setScalar(sc + (want - sc) * Math.min(1, dt * 6));
    // reloj
    if (s.stopT > 0) { s.stopT -= dt; if (s.stopT <= 0) document.body.classList.remove('dz-time'); }
    // raíz eterna
    if (rank('raiz')) { raizT -= dt; if (raizT <= 0) { raizT = 0.2; api.purifyCircle(P.x, P.z, par('raiz').radio, 1); } }
    // efectos
    for (let k = timers.length - 1; k >= 0; k--) { timers[k].t -= dt; if (timers[k].t <= 0) { const f = timers[k].fn; timers.splice(k, 1); f(); } }
    for (let k = fires.length - 1; k >= 0; k--) { const f = fires[k]; f.t -= dt; f.tick -= dt; if (Math.random() < dt * 5) api.emit(f.x + rand(-0.5, 0.5), 0.2, f.z + rand(-0.5, 0.5), 1, [0xff9a3a, 0xffd36a], { speed: 0.3, up: 2.4, life: 0.5, grav: -1, size: 0.18 }); if (f.tick <= 0) { f.tick = 0.3; for (const e of api.enemies()) if (hyp(e.x - f.x, e.z - f.z) < 1.3 + e.r) ARS.hit(e, f.dmg, { kb: 0.3, item: true }); } if (f.t <= 0) fires.splice(k, 1); }
    for (let k = echoes.length - 1; k >= 0; k--) if (stepEcho(echoes[k], dt)) echoes.splice(k, 1);
    for (let k = fxList.length - 1; k >= 0; k--) { const f = fxList[k]; f.t -= dt; const a = Math.max(0, f.t / f.max); f.m.material.opacity = a * 0.9; if (f.grow) f.m.scale.setScalar(0.1 + (1 - a) * f.grow); if (f.t <= 0) { scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); fxList.splice(k, 1); } }
    renderHud();
  }
  function stepEcho(o, dt) {
    if (o.kind === 'sing') {
      o.t -= dt; o.tick -= dt; o.halo.rotation.z += dt * 4; o.core.scale.setScalar(1 + Math.sin(G.time * 18) * 0.08);
      for (const e of api.enemies()) { const dx = o.x - e.x, dz = o.z - e.z, d = hyp(dx, dz); if (d < o.p.radio && d > 0.4) { const f = (1 - d / o.p.radio) * 26 + 6; e.kx += (dx / d) * f * dt * 2; e.kz += (dz / d) * f * dt * 2; } }
      if (Math.random() < 0.9) { const a = rand(0, TAU), r = o.p.radio * rand(0.6, 1); api.emit(o.x + Math.cos(a) * r, 0.8, o.z + Math.sin(a) * r, 1, [0xb38cff, 0x2a1a40], { speed: 0.2, up: 0.2, life: 0.5, size: 0.2 }); }
      if (o.tick <= 0) { o.tick = 0.25; for (const e of api.enemies()) if (hyp(e.x - o.x, e.z - o.z) < o.p.radio * 0.45 + e.r) ARS.hit(e, weaponHit() * o.p.danio, { kb: 0.1 }); }
      if (o.t <= 0) { scene.remove(o.core, o.halo); blast(o.x, o.z, o.p.radio * 0.6, o.p.final, [0xb38cff, 0xffffff, 0x2a1a40], 14); G.shake = 0.6; G.flash = 0.3; api.sfx('boom'); return true; }
      return false;
    }
    if (o.kind === 'meteor') {
      o.t -= dt; const k = Math.max(0, o.t); o.rock.position.set(o.x + 14 * k, 1 + 39 * k, o.z - 10 * k); o.rock.rotation.x += dt * 5; o.mark.material.opacity = 0.3 + (1 - k) * 0.6;
      api.emit(o.rock.position.x, o.rock.position.y, o.rock.position.z, 3, [0xff9a3a, 0xffd36a, 0x3a1a10], { speed: 1, up: 0.5, life: 0.6, size: 0.45 });
      if (o.t <= 0) {
        scene.remove(o.rock, o.mark); blast(o.x, o.z, o.p.radio, o.p.danio, [0xff6a3a, 0xffd36a, 0xffffff], 16); api.purifyCircle(o.x, o.z, o.p.radio * 0.8, 2);
        for (let q = 0; q < 14; q++) { const a = rand(0, TAU), r = rand(0, o.p.radio * 0.7); fire(o.x + Math.cos(a) * r, o.z + Math.sin(a) * r, o.p.fuego, weaponHit() * 0.5); }
        G.shake = 1; G.flash = 0.5; api.sfx('boom'); return true;
      }
      return false;
    }
    if (o.kind === 'wave') {
      const prev = o.r; o.r += dt * 34; o.m.scale.setScalar(o.r); o.m.material.opacity = 0.85 * (1 - o.r / o.p.radio) + 0.1;
      api.purifyCircle(o.x, o.z, o.r, 3);
      for (const t of allTargets()) { if (o.hit.has(t)) continue; const d = hyp(t.x - o.x, t.z - o.z); if (d < o.r + (t.r || 0.5) && d >= prev - 2) { o.hit.add(t); ARS.hit(t, weaponHit() * o.p.danio * (t.isNest ? 0.6 : 1), { kb: 14, ang: Math.atan2(t.z - o.z, t.x - o.x) }); } }
      for (let q = 0; q < 6; q++) { const a = rand(0, TAU); api.emit(o.x + Math.cos(a) * o.r, 0.3, o.z + Math.sin(a) * o.r, 1, [0x6ee06a, 0xb8ff9a], { speed: 0.5, up: 2, life: 0.4, size: 0.2 }); }
      if (o.r >= o.p.radio) { scene.remove(o.m); return true; }
      return false;
    }
    if (o.kind === 'echo') {
      o.t -= dt; o.a += dt * 1.6; const x = P.x + Math.cos(o.a) * 2.2, z = P.z + Math.sin(o.a) * 2.2; o.m.position.set(x, 1.6 + Math.sin(G.time * 4 + o.a) * 0.2, z); o.m.rotation.y += dt * 3;
      o.cd -= dt; if (o.cd <= 0) { o.cd = 0.45; let best = null, bd = 12; for (const e of api.enemies()) { const d = hyp(e.x - x, e.z - z); if (d < bd) { bd = d; best = e; } } if (best) { api.zap([{ x, z }, { x: best.x, z: best.z }], 0x7dfff0); ARS.hit(best, weaponHit() * o.p.danio, { kb: 2 }); } }
      if (o.t <= 0) { scene.remove(o.m); api.emit(x, 1.6, z, 8, [0x7dfff0, 0xffffff], { speed: 2, up: 2, life: 0.4 }); return true; }
      return false;
    }
    return true;
  }

  /* =============== altar en el mapa =============== */
  let altar = null;
  function buildAltar() {
    const g = new THREE.Group(), stone = new THREE.MeshLambertMaterial({ color: 0x3a3548, flatShading: true }), dark = new THREE.MeshLambertMaterial({ color: 0x221e2e, flatShading: true });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.45, 6), dark); base.position.y = 0.22; g.add(base);
    const step = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.35, 6), stone); step.position.y = 0.6; g.add(step);
    for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + (k - 1) * 0.95, sl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.6 + (k === 1 ? 0.7 : 0), 0.32), stone); sl.position.set(Math.cos(a) * 1.25, 1.3 + (k === 1 ? 0.35 : 0), Math.sin(a) * 1.25); sl.rotation.y = -a + Math.PI / 2; sl.rotation.z = (k - 1) * 0.08; g.add(sl); }
    const eye = new THREE.Group(); eye.position.y = 2.2;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), new THREE.MeshBasicMaterial({ color: 0xe8e0c8 }));
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), new THREE.MeshBasicMaterial({ color: 0xffb020 })); iris.position.z = 0.53;
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), new THREE.MeshBasicMaterial({ color: 0x0a0408 })); pupil.position.z = 0.545; pupil.scale.x = 0.45;
    eye.add(ball, iris, pupil); g.add(eye);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 40), addMat(0xffb020, 0.55)); halo.position.y = 2.2; g.add(halo);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(2.8, 40), addMat(0xb56dff, 0.25)); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.06; g.add(glow);
    const light = new THREE.PointLight(0xc07bff, 5, 9, 1); light.position.y = 2.4; g.add(light);
    g.traverse((m) => { if (m.isMesh) { m.castShadow = true; } });
    return { g, eye, halo, glow, light };
  }
  function placeAltar() {
    const A = D.altar, mc = api.cores().find((c) => c.main) || { x: 0, z: 0 };
    if (!altar) altar = buildAltar();
    let x = mc.x + Math.cos(A.angulo) * A.distanciaNucleo, z = mc.z + Math.sin(A.angulo) * A.distanciaNucleo;
    for (let k = 0; k < 16 && !api.walkable(x, z); k++) { const a = A.angulo + k * 0.4; x = mc.x + Math.cos(a) * A.distanciaNucleo; z = mc.z + Math.sin(a) * A.distanciaNucleo; }
    altar.x = x; altar.z = z; altar.g.position.set(x, 0, z); scene.add(altar.g);
    const cols = api.colliders(); if (!cols.includes(altar.col)) { altar.col = { x, z, r: A.radioChoque, altar: true }; cols.push(altar.col); } else { altar.col.x = x; altar.col.z = z; }
  }
  const nearAltar = () => altar && G.state === 'play' && hyp(P.x - altar.x, P.z - altar.z) < D.altar.radioUso;
  let promptEl = null;
  function updateAltar(dt) {
    if (!altar) return;
    const s = S();
    altar.eye.lookAt(P.x, 1.4, P.z); altar.halo.lookAt(P.x, 2.2, P.z); altar.halo.rotation.z = G.time;
    altar.light.intensity = 4 + Math.sin(G.time * 2.3) * 1.2 + (nearAltar() ? 3 : 0);
    altar.glow.material.opacity = 0.18 + Math.sin(G.time * 1.7) * 0.07;
    if (G.state === 'play' && Math.random() < dt * 3) api.emit(altar.x + rand(-1.4, 1.4), 0.2, altar.z + rand(-1.4, 1.4), 1, [0xb56dff, 0xffb020], { speed: 0.2, up: 1.6, life: 1, grav: -0.5, size: 0.14 });
    if (!s.told && G.state === 'play' && G.phase !== 'build') { s.told = 1; setTimeout(() => api.toast(`Junto a tu núcleo duerme ${D.nombre}: acércate a su altar y pulsa E para apostar`), 2500); }
    // capricho
    if (G.state === 'play' && G.phase !== 'build') { s.caprT -= dt; if (s.caprT <= 0) { s.caprT = R.capricho.cambiaCada; const pool = stakes().filter((x) => x.key !== 'partida'); const c = pool.length ? pick(pool) : null; s.capricho = c?.key || null; if (c && G.time > 20) api.toast(`Ur-Hesh codicia: ${c.nombre} (×${String(R.capricho.multiplicador).replace('.', ',')} de favor)`); } }
    if (!promptEl) { promptEl = document.createElement('div'); promptEl.id = 'dz-prompt'; document.body.appendChild(promptEl); }
    const show = nearAltar() && !isOpen() && !G.building;
    promptEl.hidden = !show;
    if (show) { const [sx, sy] = api.toScreen(altar.x, 4.8, altar.z); promptEl.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`; promptEl.innerHTML = `<kbd>E</kbd> Apostar con ${esc(D.nombre)}`; }
  }

  /* =============== HUD de dones (X / Z) =============== */
  let hudEl = null, hudKey = '';
  function renderHud(force = false) {
    if (!hudEl) { hudEl = document.createElement('div'); hudEl.id = 'dz-hud'; hudEl.title = `Dones de ${D.nombre}`; $('hud')?.appendChild(hudEl); }
    const s = S(); if (!s) return;
    const anyDon = Object.keys(s.dones).length > 0;
    const keyNow = JSON.stringify([s.slots, s.slots.map((id) => Math.ceil(s.cd[id] || 0)), rank('sello'), Object.keys(s.dones).length, silenced(), Object.keys(s.curses)]);
    if (!force && keyNow === hudKey) return; hudKey = keyNow;
    hudEl.hidden = !anyDon && !Object.keys(s.curses).length;
    const slotHTML = (i) => { const id = s.slots[i], open = slotOpen(i), k = ['X', 'Z'][i]; if (!open) return ''; const d = id && DON[id], cd = id ? s.cd[id] || 0 : 0, mx = id ? par(id).recarga : 1; return `<div class="dz-slot${id ? '' : ' empty'}${cd > 0 || silenced() ? ' off' : ''}" style="--dc:${d?.color || '#555'}" title="${d ? esc(d.nombre + ' ' + roman(rank(id))) : 'Vacía'}">${d ? `<img src="${ico(d.icono)}" alt=""><i style="--cd:${cd / mx}"></i>${cd > 0 ? `<b>${Math.ceil(cd)}</b>` : ''}` : ''}<kbd>${k}</kbd></div>`; };
    const curses = Object.keys(s.curses).map((k) => `<span class="dz-curse" title="${esc(CUR[k]?.nombre || k)}"><img src="${ico(CUR[k]?.icono || 'cursed-star')}" alt=""><em>${Math.ceil(s.curses[k].t)}</em></span>`).join('');
    hudEl.innerHTML = `<span class="dz-lbl">Dones</span>${slotHTML(0)}${slotHTML(1)}${curses}`;
  }

  /* =============== ventana del altar =============== */
  let root = null; const UI = { tab: 'recursos', sel: new Map(), prize: null, spinning: false, result: null, line: '' };
  const isOpen = () => !!root && !root.hidden;
  function open() {
    if (G.state !== 'play' && G.state !== 'choice') return false;
    if (!root) { root = document.createElement('div'); root.id = 'dios'; root.className = 'screen'; root.hidden = true; document.body.appendChild(root); }
    if (G.state === 'play') { G.diosPrev = 'play'; G.state = 'choice'; api.keys.clear(); }
    UI.sel.clear(); UI.result = null; UI.spinning = false; UI.line = pick(S().losses >= 2 ? D.humor.consuelo : D.humor.saludo);
    const pr = prizes(); if (!UI.prize || !pr.find((p) => p.key === UI.prize)) UI.prize = (pr.find((p) => !p.bloqueo) || pr[0])?.key || null;
    root.hidden = false; render(); api.sfx('nest');
    if (api.tone) { api.tone(55, 50, 'sine', 1.6, 0.25); api.tone(82, 80, 'triangle', 1.4, 0.12, 0.1); }
    return true;
  }
  function close() { if (UI.spinning) return; if (root) root.hidden = true; if (G.state === 'choice' && G.diosPrev) { G.state = 'play'; G.diosPrev = null; } renderHud(true); }
  function betFavor(list) { let f = 0; for (const [key, gi] of UI.sel) { const c = list.find((x) => x.key === key); if (c) f += favorOf(c, gi); } return f * (1 + consuelo()); }
  function render() {
    if (!root || root.hidden) return;
    const s = S(), list = stakes(), pr = prizes(), prize = pr.find((p) => p.key === UI.prize);
    for (const k of [...UI.sel.keys()]) if (!list.find((x) => x.key === k)) UI.sel.delete(k);
    const favor = betFavor(list), chance = prize && !prize.bloqueo ? chanceFor(favor, prize.precio) : 0;
    const counts = Object.fromEntries(CATS.map(([c]) => [c, list.filter((x) => x.cat === c).length]));
    const selCount = (c) => list.filter((x) => x.cat === c && UI.sel.has(x.key)).length;
    const chip = (c) => {
      const on = UI.sel.has(c.key), gi = on ? UI.sel.get(c.key) : 0, f = favorOf(c, gi);
      return `<button type="button" class="dz-chip${on ? ' on' : ''}${c.capricho ? ' capr' : ''}${c.key === 'partida' ? ' soul' : ''}" data-chip="${esc(c.key)}" ${c.rar !== undefined ? `style="--rc:${ARS.C.coloresRareza?.[c.rar] || '#888'}"` : ''}>
        <span class="dz-ci"><img src="${ico(c.icono)}" alt=""></span>
        <span class="dz-ct"><b>${esc(c.nombre)}</b><small>${esc(c.grados && c.grados[gi]?.texto ? c.grados[gi].texto : c.texto)}</small>${c.capricho ? `<em>Ur-Hesh lo codicia ×${String(R.capricho.multiplicador).replace('.', ',')}</em>` : ''}</span>
        <span class="dz-cf">${Math.round(f)}<i>favor</i></span>
        ${c.grados && c.grados.length > 1 ? `<span class="dz-gr">${c.grados.map((g, i) => `<span class="dz-g${i === gi ? ' on' : ''}" data-g="${i}" data-for="${esc(c.key)}">${esc(g.etiqueta)}</span>`).join('')}</span>` : c.grados ? `<span class="dz-gr"><span class="dz-g on">${esc(c.grados[0].etiqueta)}</span></span>` : ''}
      </button>`;
    };
    const tabs = CATS.filter(([c]) => counts[c]).map(([c, n]) => `<button type="button" class="dz-tab${UI.tab === c ? ' on' : ''}" data-tab="${c}">${n}${selCount(c) ? `<i>${selCount(c)}</i>` : ''}</button>`).join('');
    if (!counts[UI.tab]) UI.tab = CATS.find(([c]) => counts[c])?.[0] || 'recursos';
    const chips = list.filter((x) => x.cat === UI.tab).map(chip).join('');
    const prizeCard = (p) => `<button type="button" class="dz-prize${p.key === UI.prize ? ' on' : ''}${p.bloqueo ? ' locked' : ''}" data-prize="${esc(p.key)}" style="--dc:${p.color}">
      <span class="dz-pi"><img src="${ico(p.icono)}" alt=""></span>
      <span class="dz-pt"><small>${p.tipo === 'activo' ? 'Don activo · X' : p.tipo === 'pasivo' ? 'Don pasivo' : p.tipo === 'sello' ? 'Sello' : 'Ascensión'}${p.sube ? ' · sube de rango' : ''}</small><b>${esc(p.nombre)}</b><span>${esc(p.desc)}</span>${p.bloqueo ? `<em>${esc(p.bloqueo)}</em>` : ''}</span>
      <span class="dz-pp">${p.precio}<i>precio</i></span></button>`;
    const myDones = Object.keys(s.dones).map((id) => { const d = DON[id]; return `<div class="dz-mine" style="--dc:${d.color}"><img src="${ico(d.icono)}" alt=""><span><b>${esc(d.nombre)} ${d.tipo === 'sello' ? '' : roman(rank(id))}</b><small>${esc(descOf(id, rank(id)))}</small></span>${d.tipo === 'activo' ? [0, 1].filter(slotOpen).map((i) => `<button type="button" class="of-btn ab-slot${s.slots[i] === id ? ' on' : ''}" data-eq="${id}" data-slot="${i}">${['X', 'Z'][i]}</button>`).join('') : ''}</div>`; }).join('');
    const arc = Math.max(0.0001, chance) * 360;
    const sum = [...UI.sel.keys()].map((k) => list.find((x) => x.key === k)?.nombre).filter(Boolean);
    root.innerHTML = `<div class="dz-box">
      <header class="dz-head"><div class="dz-eye"><i></i></div><div><span class="dz-eyebrow">${esc(D.titulo)}</span><h2>${esc(D.nombre)}</h2><p class="dz-line">«${esc(UI.line)}»</p></div>
        <div class="dz-stats"><span>Apuestas <b>${s.bets}</b></span><span>Ganadas <b>${s.wins}</b></span>${consuelo() > 0 ? `<span class="dz-cons">Racha de derrotas: +${Math.round(consuelo() * 100)} % de favor</span>` : ''}</div></header>
      <div class="dz-main">
        <section class="dz-col dz-stakes"><h3>1 · Lo que apuestas</h3><div class="dz-tabs">${tabs}</div><div class="dz-chips">${chips || '<p class="dz-empty">Nada en esta categoría.</p>'}</div></section>
        <section class="dz-col dz-center">
          <div class="dz-dial"><svg viewBox="0 0 200 200"><circle class="dz-track" cx="100" cy="100" r="84"/><circle class="dz-win" cx="100" cy="100" r="84" pathLength="360" stroke-dasharray="${arc} ${360 - arc}" transform="rotate(-90 100 100)"/>${Array.from({ length: 36 }, (_, i) => `<line class="dz-tick" x1="100" y1="10" x2="100" y2="${i % 3 ? 15 : 20}" transform="rotate(${i * 10} 100 100)"/>`).join('')}</svg>
            <div class="dz-needle"><i></i></div><div class="dz-pct"><b>${Math.round(chance * 100)} %</b><small>de ganar</small></div></div>
          <div class="dz-sum"><span>Favor <b>${Math.round(favor)}</b></span><span>Precio <b>${prize ? prize.precio : '—'}</b></span></div>
          <p class="dz-what">${sum.length ? `Sobre la piedra: ${sum.map(esc).join(', ')}` : 'Elige lo que apuestas a la izquierda y el premio a la derecha.'}</p>
          <div class="dz-result" hidden></div>
          <div class="dz-actions"><button type="button" class="of-btn primary dz-go" id="dz-go" ${!prize || prize.bloqueo || !UI.sel.size || UI.spinning ? 'disabled' : ''}>Apostar <kbd>Espacio</kbd></button><button type="button" class="of-btn" id="dz-close">Volver <kbd>E</kbd></button></div>
          <p class="dz-rules">Si ganas conservas todo lo apostado. Si pierdes, ${esc(D.nombre)} se lo queda.</p>
        </section>
        <section class="dz-col dz-prizes"><h3>2 · Lo que pides</h3><div class="dz-plist">${pr.map(prizeCard).join('') || '<p class="dz-empty">Ya tienes todo lo que el dios puede dar.</p>'}</div></section>
      </div>
      ${myDones ? `<div class="dz-mylist"><h3>Tus dones</h3><div>${myDones}</div></div>` : ''}
    </div>`;
    root.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { UI.tab = b.dataset.tab; render(); }));
    root.querySelectorAll('[data-chip]').forEach((b) => (b.onclick = (e) => {
      if (UI.spinning) return; const k = b.dataset.chip, g = e.target.closest('[data-g]');
      if (g) { UI.sel.set(k, +g.dataset.g); } else if (UI.sel.has(k)) UI.sel.delete(k); else { if (UI.sel.size >= R.maxApuestas) { api.toast(`Como mucho ${R.maxApuestas} cosas a la vez`); return; } UI.sel.set(k, 0); }
      const L2 = stakes(), f = betFavor(L2); UI.line = k === 'partida' && UI.sel.has(k) ? pick(D.humor.todo) : f <= 0 ? pick(D.humor.nada) : prize && f < prize.precio * 0.35 ? pick(D.humor.poco) : prize && f >= prize.precio ? pick(D.humor.mucho) : UI.line;
      api.tone?.(420 + Math.min(600, f * 3), 400 + Math.min(600, f * 3), 'triangle', 0.08, 0.06); render();
    }));
    root.querySelectorAll('[data-prize]').forEach((b) => (b.onclick = () => { if (UI.spinning) return; UI.prize = b.dataset.prize; render(); }));
    root.querySelectorAll('[data-eq]').forEach((b) => (b.onclick = () => { const i = +b.dataset.slot, id = b.dataset.eq; s.slots = s.slots.map((x) => (x === id ? null : x)); s.slots[i] = id; renderHud(true); render(); }));
    $('dz-go').onclick = () => bet();
    $('dz-close').onclick = () => close();
  }

  /** Gira la ruleta. win: resultado decidido ya; cb al terminar. */
  function spinDial(chance, win, cb) {
    const G2 = R.giro, needle = root.querySelector('.dz-needle'), arc = chance * 360;
    let ang;
    if (win) ang = rand(0.08, 0.92) * arc;
    else if (Math.random() < G2.casiFallo) ang = Math.random() < 0.5 ? arc + rand(0.8, 4) : 360 - rand(0.8, 4);
    else ang = arc + rand(0.06, 0.94) * (360 - arc);
    const total = G2.vueltas * 360 + ang, t0 = performance.now(), dur = G2.duracion * 1000;
    let lastTick = 0;
    const ease = (t) => 1 - Math.pow(1 - t, 4);
    root.classList.add('dz-spinning');
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur), a = ease(t) * total;
      needle.style.transform = `rotate(${a}deg)`;
      const tk = Math.floor(a / 10); if (tk !== lastTick) { lastTick = tk; api.tone?.(900 + (a % 360 < arc ? 500 : 0), 700, 'square', 0.02, 0.035 + 0.05 * (1 - t)); }
      if (t > 0.7 && Math.floor(now / 380) !== Math.floor((now - 16) / 380)) api.tone?.(60, 40, 'sine', 0.18, 0.2);
      if (t < 1) requestAnimationFrame(step); else { root.classList.remove('dz-spinning'); cb(); }
    };
    requestAnimationFrame(step);
  }
  let forceNext = null; // debug: 'win' | 'lose'
  function bet() {
    if (UI.spinning) return;
    const list = stakes(), pr = prizes().find((p) => p.key === UI.prize);
    if (!pr || pr.bloqueo || !UI.sel.size) return;
    const chosen = [...UI.sel].map(([k, gi]) => ({ c: list.find((x) => x.key === k), gi })).filter((x) => x.c);
    const favor = betFavor(list), chance = chanceFor(favor, pr.precio);
    const win = forceNext ? forceNext === 'win' : Math.random() < chance; forceNext = null;
    UI.spinning = true; S().bets++;
    root.querySelector('#dz-go').disabled = true; root.querySelector('#dz-close').disabled = true;
    UI.line = chosen.some((x) => x.c.key === 'partida') ? pick(D.humor.todo) : UI.line;
    root.querySelector('.dz-line').textContent = '«…»';
    spinDial(chance, win, () => {
      UI.spinning = false; const s = S();
      if (win) {
        s.wins++; s.losses = 0; const prevRank = pr.kind === 'don' ? rank(pr.id) : 0; grant(pr);
        showResult(true, pr, chosen, prevRank);
      } else {
        s.losses++;
        for (const { c, gi } of chosen) { try { c.lose(gi); } catch (e) { console.warn('dios: no se pudo cobrar', c.key, e); } }
        recompute(); applyFlags();
        showResult(false, pr, chosen);
      }
    });
  }
  function showResult(win, pr, chosen, prevRank = 0) {
    const box = root.querySelector('.dz-result'), s = S();
    root.classList.remove('dz-won', 'dz-lost'); void root.offsetWidth; root.classList.add(win ? 'dz-won' : 'dz-lost');
    const canDouble = win && pr.kind === 'don' && rank(pr.id) < maxRank(pr.id);
    const line = pick(win ? D.humor.gana : D.humor.pierde);
    root.querySelector('.dz-line').textContent = `«${line}»`;
    box.hidden = false; root.classList.add('dz-result-on');
    box.innerHTML = win
      ? `<span class="dz-rk">Ganas</span><b>${esc(pr.kind === 'don' ? `${DON[pr.id].nombre} ${DON[pr.id].tipo === 'sello' ? '' : roman(rank(pr.id))}` : pr.nombre)}</b><small>Conservas todo lo que apostaste.</small>
         <div class="dz-ra">${canDouble ? `<button type="button" class="of-btn dz-double" id="dz-dbl">Doble o nada · ${Math.round(R.dobleONada.prob * 100)} % <small>→ ${roman(rank(pr.id) + 1)}</small></button>` : ''}<button type="button" class="of-btn primary" id="dz-ok">Cobrar <kbd>Espacio</kbd></button></div>`
      : `<span class="dz-rk">Pierdes</span><b>${esc(D.nombre)} se lo queda</b><small>${chosen.map((x) => esc(x.c.nombre)).join(' · ')}</small><div class="dz-ra"><button type="button" class="of-btn primary" id="dz-ok">Seguir <kbd>Espacio</kbd></button></div>`;
    if (win) { [523, 659, 784, 1046, 1318].forEach((f, i) => api.tone?.(f, f * 1.01, 'triangle', 0.4, 0.16, i * 0.08)); api.sfx('level'); }
    else { api.tone?.(140, 50, 'sawtooth', 0.9, 0.2); api.tone?.(70, 30, 'sine', 1.2, 0.3, 0.1); api.sfx('lost'); }
    UI.result = { win, pr, prevRank };
    $('dz-ok').onclick = () => { UI.result = null; root.classList.remove('dz-result-on'); UI.sel.clear(); UI.line = line; render(); if (!win && chosen.some((x) => x.c.key === 'partida')) close(); };
    if (canDouble) $('dz-dbl').onclick = () => doubleOrNothing(pr);
    if (win) { const mine = pr.kind === 'don' ? DON[pr.id] : null; setTimeout(() => api.banner(mine ? mine.nombre : pr.nombre, `Don de ${D.nombre}${mine?.tipo === 'activo' ? ' · tecla X' : ''}`, true, 2.2), 50); }
  }
  function doubleOrNothing(pr) {
    if (UI.spinning) return;
    const prev = rank(pr.id), ch = R.dobleONada.prob * (1 + consuelo());
    const win = forceNext ? forceNext === 'win' : Math.random() < ch; forceNext = null;
    UI.spinning = true; S().bets++;
    root.querySelector('.dz-result').hidden = true; root.classList.remove('dz-result-on'); root.querySelector('.dz-line').textContent = `«${pick(D.humor.dobleONada)}»`;
    root.querySelector('.dz-win').setAttribute('stroke-dasharray', `${ch * 360} ${360 - ch * 360}`); root.querySelector('.dz-pct b').textContent = `${Math.round(ch * 100)} %`;
    spinDial(Math.min(R.probMax, ch), win, () => {
      UI.spinning = false; const s = S();
      if (win) { s.wins++; s.losses = 0; grant(pr); showResult(true, { ...pr, nombre: DON[pr.id].nombre }, [], prev); }
      else { s.losses++; ungrant(pr, prev - 1); showResult(false, pr, [{ c: { nombre: `${DON[pr.id].nombre} ${roman(prev)}` } }]); }
    });
  }
  function key(code) {
    if (!isOpen()) return false;
    if (UI.spinning) return true;
    if (code === 'Escape' || code === 'KeyE') { if (UI.result) { $('dz-ok')?.click(); } close(); return true; }
    if (code === 'Space' || code === 'Enter') { if (UI.result) $('dz-ok')?.click(); else bet(); return true; }
    return true;
  }

  /* =============== ciclo de vida =============== */
  function newRun() { clear(); recompute(); applyFlags(); placeAltar(); S().caprT = 30; renderHud(true); }
  function clear() {
    for (const f of fxList) scene.remove(f.m); fxList.length = 0; fires.length = 0; timers.length = 0;
    for (const o of echoes) for (const m of [o.m, o.core, o.halo, o.rock, o.mark]) if (m) scene.remove(m); echoes.length = 0;
    document.body.classList.remove('dz-time', 'dz-silence'); if ($('dz-dark')) $('dz-dark').hidden = true; lastHp = null;
    if (api.playerMesh) api.playerMesh.scale.setScalar(1);
    if (root) root.hidden = true;
  }

  return { D, DON, par, rank, stakes, prizes, chanceFor, recompute, use, move, flying, update, updateAltar, cheatDeath, onKill, swarmTime, silenced, open, close, isOpen, key, newRun, clear, renderHud, grant: (id) => grant(prizes().find((p) => p.key === id || p.key === 'don:' + id || p.key === 'asc:' + id)), curse: (id, g = 0) => curse(CUR[id], g), force: (w) => { forceNext = w; }, nearAltar, placeAltar };
}
