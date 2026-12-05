/* Objetos pasivos (fase 8): los 130 objetos de PokeBonk adaptados al universo de GRASSMAGEDDON.
   Se acumulan sin ocupar ranura (hasta "max"), salen en las cartas al subir de nivel y en la bendición de las grandes oleadas.
   Todo número sale de data/objetos.json. mods se suman por unidad en P.ig (el arsenal los lee con gs()).
   Los efectos con lógica propia (efecto.tipo) se resuelven aquí con ganchos que llama el juego. */
import { DATA } from './data.js';

export const newItemState = () => ({ n: {}, uses: {}, cds: {}, t: {}, kills: 0 });

export function createItems(api) {
  const { THREE, scene, P, G, ARS } = api;
  const D = DATA.objetos, BY = Object.fromEntries(D.lista.map((o) => [o.id, o]));
  const S = () => P.items;
  const rand = (a, b) => a + Math.random() * (b - a), hyp = Math.hypot;
  const count = (id) => S().n[id] || 0;
  const owned = () => Object.keys(S().n).filter((id) => S().n[id] > 0);
  const withFx = (tipo) => owned().filter((id) => BY[id].efecto?.tipo === tipo);
  let busy = false; // evita que un efecto de objeto dispare otro efecto en bucle

  /* ---------- estadísticas ---------- */
  function recompute() {
    const g = {};
    for (const id of owned()) {
      const o = BY[id], n = count(id);
      for (const k in o.mods) g[k] = (g[k] || 0) + o.mods[k] * n;
      if (o.efecto?.tipo === 'evolucion') { const e = o.efecto, m = (G.evo || 0) < e.umbral ? e.antes : e.despues; for (const k in m) g[k] = (g[k] || 0) + m[k]; }
    }
    for (const k in P.cm || {}) g[k] = (g[k] || 0) + P.cm[k]; // Círculo antiguo (js/antiguas.js)
    const T = D.topes;
    if (g.enemigos !== undefined) g.enemigos = Math.max(T.enemigos[0], Math.min(T.enemigos[1], g.enemigos));
    if (g.contaminacion !== undefined) g.contaminacion = Math.max(T.contaminacion, g.contaminacion);
    if (g.roboVida) g.roboVida = Math.min(T.roboVida, g.roboVida);
    P.ig = g;
    // vida máxima: base sin objetos + plano + porcentaje
    const base = P.maxHp - (P.itemHp || 0), add = Math.round((g.vidaMax || 0) + base * (g.vidaMaxPct || 0));
    const delta = add - (P.itemHp || 0); P.itemHp = add; P.maxHp = Math.max(1, P.maxHp + delta); if (delta > 0) P.hp += delta; P.hp = Math.min(P.hp, P.maxHp);
    P.loadout.extraSlots = Math.round(g.ranuraAccesorio || 0); api.syncSlots(P.loadout);
    P.statusDurItems = g.duracion || 0;
    api.onStats?.(g);
    ARS.recompute();
  }

  /** Da una unidad. Devuelve el nuevo número, o 0 si ya está al máximo. */
  function give(id) {
    const o = BY[id]; if (!o) return 0;
    const n = count(id); if (o.max && n >= o.max) return 0;
    S().n[id] = n + 1;
    if (o.efecto?.tipo === 'subeNiveles') api.addLevels(o.efecto.n);
    if (o.efecto?.tipo === 'revivir' && !o.efecto.porOleada) S().uses[id] = (S().uses[id] || 0) + 1;
    recompute(); buildOrbits();
    return n + 1;
  }

  /* ---------- oferta al subir de nivel ---------- */
  function weightOf(o, minR = 0) {
    if (o.rareza < minR) return 0;
    const O = D.oferta, luck = Math.min(DATA.cofres?.suerte?.tope ?? 25, ARS.gs('suerte'));
    return O.pesos[o.rareza] * (1 + luck * O.suerteInclina * o.rareza);
  }
  function offerPool(blessing) {
    const minR = blessing ? D.oferta.bendicionRarezaMin : 0;
    return D.lista.filter((o) => !o.max || count(o.id) < o.max).map((o) => ({ kind: 'item', id: o.id, lvl: count(o.id) + 1, w: weightOf(o, minR) })).filter((x) => x.w > 0);
  }

  /* ---------- daño ---------- */
  const hasSt = (t, k) => t.st && t.st[k] && t.st[k].t > 0;
  function elementMul(estado) {
    let m = 1; for (const id of withFx('elemento')) { const e = BY[id].efecto; if (e.estado && e.estado === estado) m += e.mult; } return m;
  }
  function mul(t, crit, c, o) {
    const s = S(); let m = 1;
    const ig = P.ig || {};
    if (t.isNest) m += (ig.danioElite || 0) + (ig.danioNidos || 0); else if (t.rank) m += ig.danioElite || 0;
    const w = ARS.weaponDef(), est = o.estado !== undefined ? o.estado : w?.estado;
    for (const id of withFx('elemento')) { const e = BY[id].efecto; if ((e.estado || null) === (est || null)) m += e.mult; }
    for (const id of owned()) {
      const e = BY[id].efecto; if (!e) continue; const n = count(id);
      switch (e.tipo) {
        case 'vsEstados': if (e.estados.some((k) => hasSt(t, k)) || t.act === 'stun') m *= 1 + e.mult * n; break;
        case 'porEstado': if (t.st) m *= 1 + Math.min(e.tope, Object.keys(t.st).length * e.mult * n); break;
        case 'experto': if (t.st && Object.keys(t.st).length) m *= 1 + e.mult * n; break;
        case 'sinGolpes': m *= 1 + Math.min(e.tope * n, (s.t.noHit || 0) * e.porSeg); break;
        case 'rabia': { const f = P.hp / P.maxHp; m *= 1 + e.mult * Math.min(1, Math.max(0, (1 - f) / (1 - e.umbral))); break; }
        case 'bici': m *= 1 + Math.min(e.tope * n, Math.max(0, ARS.gs('velMov')) * e.porVel); break;
        case 'armadura': if (c === 'melee' || c === 'ranged') m *= 1 + Math.min(e.tope * n, (ARS.gs('defensa') / e.cada) * e.mult); break;
        case 'gasto': { const out = P.econ?.total?.out || {}; const spent = Object.values(out).reduce((a, v) => a + v, 0); m *= 1 + Math.min(e.tope, Math.floor(spent / e.cada) * e.mult); break; }
        case 'bajas': m *= 1 + Math.min(e.tope * n, Math.floor((G.kills || 0) / e.cada) * e.mult); break;
        case 'bonk': if (!o.item && Math.random() < e.prob * n) { m *= e.mult; api.dmgNum(t.x, 2.6, t.z, '¡Bonk!', 'big'); } break;
        case 'romperHielo': if (hasSt(t, 'hielo') && !o.item) { m *= 1 + e.mult; delete t.st.hielo; shards(t.x, t.z, e.radio); } break;
      }
    }
    if (t.itemMark > 0) m *= 1 + t.itemMark;
    return m;
  }
  function after(t, d, crit, c, o) {
    if (busy) return; busy = true;
    try {
      for (const id of owned()) {
        const e = BY[id].efecto; if (!e) continue; const n = count(id);
        if (e.tipo === 'alGolpe' && Math.random() < e.prob * n * (1 + ARS.gs('probEstados'))) ARS.applyStatus(t, e.estado);
        if (e.tipo === 'elemento' && e.estado && Math.random() < e.prob) ARS.applyStatus(t, e.estado);
        if (e.tipo === 'rematar' && !t.isNest && t.rank !== 'jefe' && t.hp > 0 && t.hp < t.maxHp * (e.umbral + e.porUnidad * (n - 1))) { api.dmgNum(t.x, 2.4, t.z, 'Remate', 'big'); api.damageEnemy(t, t.hp + 1, 0, 0, true); }
        if (e.tipo === 'rayoCritico' && crit) {
          const s = S(); s.t.zapN = s.t.zapN || 0; if (s.t.zapN >= e.porSeg) continue; s.t.zapN++;
          const o2 = ARS.targets(t.x, t.z, e.radio, 3).find((x) => x !== t && !x.isNest);
          if (o2) { api.zap([{ x: t.x, z: t.z }, { x: o2.x, z: o2.z }], 0xffe46a); ARS.hit(o2, ARS.baseDmg() * e.danio * (1 + 0.15 * (n - 1)), { item: true, estado: 'rayo', prob: e.prob, kb: 1 }); }
        }
      }
    } finally { busy = false; }
  }
  function shards(x, z, r) { api.ring(x, z, r, 0x9fdcff, 0.4); for (const o of ARS.targets(x, z, r, 12)) if (!o.isNest) ARS.applyStatus(o, 'hielo'); }

  /* ---------- explosiones de objetos ---------- */
  const COL = { fuego: 0xff7a2f, hielo: 0x9fdcff, agua: 0x4aa6ff, rayo: 0xffe46a, veneno: 0x7be36a, maldicion: 0xa040ff, retroceso: 0xd9c8a0 };
  function blast(x, z, r, mult, estado, col) {
    busy = true;
    try {
      const area = r * Math.max(0.3, 1 + ARS.gs('area')), dmg = ARS.baseDmg() * mult * (1 + 0.04 * P.level);
      api.ring(x, z, area, col ?? COL[estado] ?? 0x9fe7c0, 0.45);
      api.emit(x, 0.8, z, 14, [col ?? COL[estado] ?? 0x9fe7c0, 0xffffff], { speed: 5, up: 4, life: 0.5, size: 0.16 });
      for (const t of ARS.targets(x, z, area, 30)) ARS.hit(t, dmg, { item: true, estado: estado || null, prob: estado ? 1 : 0, kb: 4, ang: Math.atan2(t.z - z, t.x - x) });
    } finally { busy = false; }
  }

  /* ---------- bajas ---------- */
  function onKill(e) {
    for (const id of owned()) {
      const o = BY[id], f = o.efecto; if (!f) continue; const n = count(id);
      if (f.tipo === 'curaAlMatar' && Math.random() < f.prob * n) heal(P.maxHp * f.pct);
      if (f.tipo === 'explotaAlMorir' && (!f.requiere || hasSt(e, f.requiere)) && Math.random() < f.prob) {
        blast(e.x, e.z, f.radio, f.danio * (1 + 0.25 * (n - 1)), f.estado);
        if (f.cura) heal(P.maxHp * f.cura);
      }
    }
    if (e.itemMark > 0) S().t.marca = 0; // el catalejo marca otro al momento
  }

  /* ---------- curación ---------- */
  function heal(v) {
    v *= 1 + ARS.gs('curacion');
    const room = P.maxHp - P.hp; P.hp = Math.min(P.maxHp, P.hp + v);
    if (v > room && count('agua_fresca')) { const s = S(); s.t.store = Math.min(P.maxHp * BY.agua_fresca.efecto.tope, (s.t.store || 0) + (v - room)); }
    return v;
  }

  /* ---------- daño recibido ---------- */
  /** Antes de mitigar: devuelve true si un escudo bloquea el golpe entero. */
  function blockHit() {
    const s = S();
    if (s.t.guard) { s.t.guard = false; api.ring(P.x, P.z, 1.6, 0xffe9a8, 0.4); api.dmgNum(P.x, 2.4, P.z, 'Bloqueado', 'heal'); return true; }
    if (s.t.shell) { s.t.shell = false; s.t.shellCd = BY.fosil_domo.efecto.bloqueo; api.dmgNum(P.x, 2.4, P.z, 'Bloqueado', 'heal'); return true; }
    return false;
  }
  function taken(d) { for (const id of withFx('rabia')) d *= 1 + BY[id].efecto.recibido; return d; }
  function onHurt(d) {
    const s = S(); s.t.noHit = 0;
    for (const id of owned()) {
      const e = BY[id].efecto; if (!e || e.tipo !== 'alRecibir') continue;
      if (e.invisible && Math.random() < e.prob * count(id)) { P.iframe = Math.max(P.iframe, e.invisible); api.dmgNum(P.x, 2.6, P.z, 'Invisible', 'heal'); }
      if (e.buff) buff(e.buff, e.dura);
      if (e.parar && (s.cds[id] || 0) <= 0) { s.cds[id] = e.cd; api.ring(P.x, P.z, e.radio, 0xbfe6ff, 0.8); for (const o of ARS.targets(P.x, P.z, e.radio, 40)) if (!o.isNest) { o.act = 'stun'; o.actT = e.parar; } api.toast?.('Tiempo detenido'); }
    }
    const f = P.hp / P.maxHp;
    for (const id of withFx('vidaBaja')) { const e = BY[id].efecto; if (f < e.umbral && (s.cds[id] || 0) <= 0) { s.cds[id] = e.cd; heal(P.maxHp * e.cura); api.dmgNum(P.x, 2.6, P.z, BY[id].nombre, 'heal'); } }
    for (const id of withFx('olaRepelente')) {
      const e = BY[id].efecto; if (f >= e.umbral || (s.cds[id] || 0) > 0) continue;
      s.cds[id] = Math.max(5, e.cd - e.cdPorUnidad * (count(id) - 1)); P.iframe = Math.max(P.iframe, e.inv);
      api.ring(P.x, P.z, e.radio, 0xc8ffef, 0.7);
      for (const o of ARS.targets(P.x, P.z, e.radio, 60)) if (!o.isNest) { const a = Math.atan2(o.z - P.z, o.x - P.x); o.kx += Math.cos(a) * 14; o.kz += Math.sin(a) * 14; }
    }
  }
  /** Golpe letal: devuelve true si un objeto te salva. */
  function cheatDeath() {
    const s = S();
    for (const id of withFx('salvar')) {
      const e = BY[id].efecto;
      if (e.porOleada ? s.uses[id + ':ola'] : (s.cds[id] || 0) > 0) continue;
      if (Math.random() >= e.prob * (e.porOleada ? 1 : count(id))) continue;
      if (e.porOleada) s.uses[id + ':ola'] = 1; else s.cds[id] = e.cd;
      P.hp = 1; P.iframe = Math.max(P.iframe, 1); api.banner?.(BY[id].nombre, 'Sobrevives con 1 de vida', false, 1.4); return true;
    }
    for (const id of withFx('revivir')) {
      const e = BY[id].efecto;
      if (e.porOleada) { if (s.uses[id + ':ola']) continue; s.uses[id + ':ola'] = 1; } else { if (!(s.uses[id] > 0)) continue; s.uses[id]--; }
      P.hp = Math.round(P.maxHp * e.pct); P.iframe = Math.max(P.iframe, e.inv || 1.5);
      if (e.llamas) blast(P.x, P.z, e.llamas.radio, e.llamas.danio, 'fuego');
      api.ring(P.x, P.z, 4, 0xfff0a0, 0.9); api.banner?.(BY[id].nombre, '¡Vuelves a levantarte!', false, 1.6); api.sfx?.('level');
      return true;
    }
    return false;
  }
  /** Al superar una gran oleada se recargan los objetos "una vez entre oleadas". */
  function onBigWave() { const s = S(); for (const k in s.uses) if (k.endsWith(':ola')) delete s.uses[k]; }

  /* ---------- buffs temporales (P.ib) ---------- */
  function buff(mods, t) {
    P.ib = P.ib || {}; P.ibT = P.ibT || {};
    for (const k in mods) { P.ib[k] = Math.max(P.ib[k] || 0, mods[k]); P.ibT[k] = Math.max(P.ibT[k] || 0, t); }
    ARS.recompute();
  }
  function onDodge() { for (const id of withFx('alEsquivar')) buff({ velMov: BY[id].efecto.velMov }, BY[id].efecto.dura); }
  function onLevel() { for (const id of withFx('alSubir')) { const e = BY[id].efecto, n = count(id); buff(Object.fromEntries(Object.entries(e.buff).map(([k, v]) => [k, v * n])), e.dura); } }
  function onUlt() {
    for (const id of withFx('definitivo')) { const e = BY[id].efecto; buff(e.buff, e.dura); api.resetCooldowns(); api.dmgNum(P.x, 2.8, P.z, BY[id].nombre, 'ess'); }
    for (const id of withFx('periodico')) if (BY[id].efecto.alDefinitivo) S().t['dive'] = BY[id].efecto.dura;
  }
  function onMove(abilityId) {
    for (const id of withFx('habilidad')) {
      const e = BY[id].efecto, n = count(id);
      if (e.accion === 'burbujas') blast(P.x, P.z, e.radio, e.danio * (1 + 0.2 * (n - 1)), e.estado, 0x7fd4ff);
      if (e.accion === 'sismo') blast(P.x, P.z, e.radio, e.danio * (1 + 0.2 * (n - 1)) + ARS.gs('defensa') * e.porDefensa, 'retroceso', 0xc8a070);
    }
  }

  /* ---------- caparazones (fósil) ---------- */
  let orbs = [];
  const orbGeo = new THREE.DodecahedronGeometry(0.28, 0), orbMat = new THREE.MeshLambertMaterial({ color: 0xc9a46a, emissive: 0x3a2a10 });
  function buildOrbits() {
    for (const m of orbs) scene.remove(m); orbs = [];
    const n = count('fosil_domo'); if (!n) return;
    const e = BY.fosil_domo.efecto, k = e.n + e.porUnidad * (n - 1);
    for (let i = 0; i < k; i++) { const m = new THREE.Mesh(orbGeo, orbMat); m.castShadow = true; scene.add(m); orbs.push(m); }
  }

  /* ---------- efectos periódicos ---------- */
  function strongest(r) { let best = null; for (const t of ARS.targets(P.x, P.z, r, 30)) if (!t.isNest && (!best || t.maxHp > best.maxHp)) best = t; return best; }
  function periodic(id, e, n, dt) {
    const s = S(), base = ARS.baseDmg();
    switch (e.accion) {
      case 'rayos': { const k = e.n + e.porUnidad * (n - 1); for (const t of ARS.targets(P.x, P.z, e.radio, k)) { api.ring(t.x, t.z, 1, 0xffe46a, 0.3); busy = true; ARS.hit(t, base * e.danio * (1 + 0.04 * P.level), { item: true, estado: e.estado, prob: e.prob }); busy = false; } break; }
      case 'solar': { const t = strongest(e.radio); if (t) blast(t.x, t.z, e.area, e.danio, e.estado, 0xffc040); break; }
      case 'marca': { for (const o of api.enemies()) if (o.itemMark) o.itemMark = 0; const t = strongest(e.radio); if (t) { t.itemMark = e.mult; api.ring(t.x, t.z, 1.4, 0xff4060, 0.6); } break; }
      case 'pesca': { const t = ARS.targets(P.x, P.z, 12, 6)[(Math.random() * 6) | 0] || ARS.targets(P.x, P.z, 12, 1)[0]; if (!t) break; if (Math.random() < e.prob + e.porUnidad * (n - 1)) { blast(t.x, t.z, 3.5, e.danio * 4, 'agua', 0x2a7fff); api.dmgNum(t.x, 2.6, t.z, '¡Anguila!', 'big'); } else blast(t.x, t.z, 1.2, e.danio, 'agua'); break; }
      case 'viento': blast(P.x, P.z, e.radio, e.danio, null, 0xdff6ff); for (const o of ARS.targets(P.x, P.z, e.radio * 1.2, 40)) if (!o.isNest) { const a = Math.atan2(o.z - P.z, o.x - P.x); o.kx += Math.cos(a) * e.empuje; o.kz += Math.sin(a) * e.empuje; } break;
      case 'grieta': { const t = ARS.targets(P.x, P.z, 12, 1)[0]; if (t) s.t.rift = { x: t.x, z: t.z, t: 1, e }; break; }
      case 'picado': s.t.dive = e.dura; break;
      case 'escudo': if (!s.t.guard) { s.t.guard = true; api.ring(P.x, P.z, 1.4, 0xffe9a8, 0.3); } break;
      case 'cura': if (P.hp < P.maxHp) { const v = heal(P.maxHp * e.pct); api.dmgNum(P.x, 2.4, P.z, '+' + Math.round(v), 'heal'); } break;
      case 'chorro': { if (!(s.t.store > 1)) break; const t = ARS.targets(P.x, P.z, e.radio, 1)[0]; if (!t) break; const f = s.t.store / P.maxHp; s.t.store = 0; api.zap([{ x: P.x, z: P.z }, { x: t.x, z: t.z }], 0x4aa6ff); busy = true; ARS.hit(t, base * (0.6 + f * 6) * n, { item: true, estado: 'agua', prob: 1 }); busy = false; break; }
      case 'contagio': {
        let k = e.n + e.porUnidad * (n - 1);
        for (const a of api.enemies()) { if (k <= 0) break; if (!hasSt(a, 'fuego') || hyp(a.x - P.x, a.z - P.z) > 14) continue; const b = api.enemies().find((o) => o !== a && !hasSt(o, 'fuego') && hyp(o.x - a.x, o.z - a.z) < e.radio); if (b) { ARS.applyStatus(b, 'fuego', e.fuerza); k--; } }
        break;
      }
      case 'orbita': {
        const k = orbs.length; if (!k) break; const dmg = base * e.danio + ARS.gs('defensa') * e.porDefensa;
        busy = true; for (const m of orbs) for (const t of ARS.targets(m.position.x, m.position.z, 0.7, 3)) ARS.hit(t, dmg, { item: true, kb: 3, ang: Math.atan2(t.z - P.z, t.x - P.x) }); busy = false;
        if (!s.t.shell && (s.t.shellCd || 0) <= 0) s.t.shell = true;
        break;
      }
    }
  }
  let spin = 0, lastX = 0, lastZ = 0;
  function update(dt) {
    const s = S(); if (!s) return;
    s.t.noHit = (s.t.noHit || 0) + dt; s.t.zapN = 0;
    for (const k in s.cds) s.cds[k] -= dt;
    if (s.t.shellCd > 0) s.t.shellCd -= dt;
    if (P.ibT) { let ch = false; for (const k in P.ibT) { P.ibT[k] -= dt; if (P.ibT[k] <= 0) { delete P.ibT[k]; delete P.ib[k]; ch = true; } } if (ch) ARS.recompute(); }
    // regeneración porcentual
    const rp = P.ig?.regenPct || 0; if (rp > 0 && P.hp > 0) heal(P.maxHp * rp * dt);
    // quieto (polvo metálico)
    const moved = hyp(P.x - lastX, P.z - lastZ) > 0.01; lastX = P.x; lastZ = P.z;
    s.t.still = moved ? 0 : (s.t.still || 0) + dt;
    for (const id of withFx('quieto')) { const e = BY[id].efecto, n = count(id); if (s.t.still > e.tras) buff({ defensaPct: e.defensaPct * n, vel: e.vel * n }, e.dura); }
    // racha (pila)
    for (const id of withFx('racha')) { const e = BY[id].efecto; const v = Math.min(e.tope, Math.floor((G.streak || 0) / 10) * e.por10 * count(id)); if ((P.ib?.vel || 0) < v) buff({ vel: v }, 0.5); }
    // evolución (ámbar de crecimiento): recalcula al cruzar el umbral
    const evoSide = (G.evo || 0) < 0.5; if (count('mineral_evolutivo') && evoSide !== s.t.evoSide) { s.t.evoSide = evoSide; recompute(); }
    // periódicos
    for (const id of withFx('periodico')) {
      const e = BY[id].efecto; if (e.accion === 'picado' && !s.t.diveInit) { s.t[id] = e.cada; s.t.diveInit = true; }
      s.t[id] = (s.t[id] ?? e.cada) - dt; if (s.t[id] <= 0) { s.t[id] += e.cada; periodic(id, e, count(id), dt); }
    }
    // grieta: atrae y estalla
    if (s.t.rift) { const r = s.t.rift; r.t -= dt; for (const o of ARS.targets(r.x, r.z, r.e.radio, 40)) if (!o.isNest) { const a = Math.atan2(r.z - o.z, r.x - o.x); o.kx += Math.cos(a) * 10 * dt * 4; o.kz += Math.sin(a) * 10 * dt * 4; } if (Math.random() < 0.5) api.emit(r.x, 0.6, r.z, 2, [0xb070ff, 0x40107a], { speed: 3, up: 1, life: 0.4 }); if (r.t <= 0) { blast(r.x, r.z, r.e.radio * 0.6, r.e.danio, 'maldicion', 0xb070ff); s.t.rift = null; } }
    // picado del ámbar
    if (s.t.dive > 0) { s.t.dive -= dt; s.t.diveTick = (s.t.diveTick || 0) - dt; if (s.t.diveTick <= 0) { s.t.diveTick = 0.8; const e = BY.ambar_viejo.efecto, ts = ARS.targets(P.x, P.z, 12, 6), t = ts[(Math.random() * ts.length) | 0]; if (t) blast(t.x, t.z, e.radio, e.danio, e.estado, 0xd9b070); } }
    // caparazones girando
    if (orbs.length) { spin += dt * 3.2; const r = BY.fosil_domo.efecto.radio; orbs.forEach((m, i) => { const a = spin + (i / orbs.length) * Math.PI * 2; m.position.set(P.x + Math.cos(a) * r, 0.9, P.z + Math.sin(a) * r); m.rotation.y += dt * 4; }); }
    // autorreparación de la base
    const ar = P.ig?.autoReparacion || 0; if (ar > 0) { for (const b of api.buildings()) if (b.hp !== undefined && b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * ar * dt); for (const c of api.cores()) if (c.hp < c.maxHp) c.hp = Math.min(c.maxHp, c.hp + c.maxHp * ar * dt); }
  }
  function clear() { for (const m of orbs) scene.remove(m); orbs = []; spin = 0; }

  /* ---------- vista ---------- */
  const views = () => owned().map((id) => ({ name: BY[id].nombre, icon: `assets/iconos/${BY[id].icono}.svg`, n: count(id), max: BY[id].max, desc: BY[id].desc, rareza: BY[id].rareza }));

  ARS.setHooks({ mul, after, dodge: onDodge, element: elementMul, get curse() { return withFx('espinasMaldicion').length > 0; } });
  return { D, BY, count, owned, give, recompute, offerPool, onKill, heal, blockHit, taken, onHurt, cheatDeath, onBigWave, onLevel, onUlt, onMove, update, clear, views, buildOrbits };
}
