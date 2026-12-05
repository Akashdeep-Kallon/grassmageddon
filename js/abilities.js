/* Habilidades de movimiento (fase 7), estilo Hades. La embestida va siempre en Espacio; las demás se
   equipan en Shift, F y C. Se desbloquean y mejoran con Ecos (data/habilidades.json). Cada clase de arma
   tiene combos con algunas habilidades y algunos accesorios las mejoran (sinergias). Todo va por jugador. */
import { DATA } from './data.js';

export function newAbilityState() { return { owned: { embestida: 1 }, cd: {}, charges: {}, ecos: DATA.habilidades.ecos.inicial }; }

/** api: { P, G, ARS, THREE, scene, keys, enemies, nests, flyable, walkableP, emit, ring, sfx, purifyCircle, dmgNum, toast, aim, inEnemyTerritory } */
export function createAbilities(api) {
  const { P, G, ARS } = api, D = DATA.habilidades, BY = Object.fromEntries(D.lista.map((h) => [h.id, h]));
  const TAU = Math.PI * 2, rand = (a, b) => a + Math.random() * (b - a);
  const S = () => P.abil;
  const level = (id) => S().owned[id] || 0;
  const accIds = () => new Set((P.loadout.accessories || []).map((a) => a.id));
  /** Parámetros del nivel actual con las sinergias de tus accesorios sumadas. */
  function stat(id) {
    const h = BY[id], l = level(id); if (!h || !l) return null;
    const p = { ...h.niveles[l - 1] }, have = accIds();
    for (const s of D.sinergias) if (s.habilidad === id && have.has(s.accesorio)) for (const k in s.efecto) p[k] = k === 'recarga' ? p.recarga * (1 + s.efecto[k]) : (p[k] || 0) + s.efecto[k];
    return p;
  }
  const weaponHit = () => (ARS.weaponDef()?.danio || 5) * ARS.C.escalaDanio;
  const cdOf = (id) => { const p = stat(id); const esc = D.pvp.escape.includes(id) && api.inEnemyTerritory() ? D.pvp.recargaEnTerritorioEnemigo : 1; return (p?.recarga || 1) * P.cdMul * esc * (1 - Math.min(0.5, P.ig?.recargaHabilidades || 0)); };
  const combos = (id) => D.combos.filter((c) => c.habilidad === id && c.clase === ARS.cls());

  /* ---------- efectos compartidos ---------- */
  const patches = []; // rastros que queman
  function trail(x, z, dmg, dur, col = [0xff9a3a, 0xffd36a]) { patches.push({ x, z, dmg, t: dur, tick: 0, col }); }
  function blast(x, z, r, mult, o = {}) {
    api.ring(x, z, r, o.color || 0xffd36a, 0.4); api.emit(x, 0.5, z, 18, o.cols || [0xffd36a, 0xff9a3a, 0xffffff], { speed: 6, up: 4, life: 0.5 });
    for (const e of api.enemies()) if (Math.hypot(e.x - x, e.z - z) < r + e.r) { ARS.hit(e, weaponHit() * mult, { kb: 7 }); if (o.stun) { e.act = 'stun'; e.actT = o.stun; } }
    for (const n of api.nests()) if (Math.hypot(n.x - x, n.z - z) < r + n.r) ARS.hit(n, weaponHit() * mult * 0.5, {});
    api.sfx('boom');
  }
  const delayed = [];
  function buff(stat, v, t) { P.tb = P.tb || {}; P.tbT = P.tbT || {}; P.tb[stat] = Math.max(P.tb[stat] || 0, v); P.tbT[stat] = Math.max(P.tbT[stat] || 0, t); ARS.recompute?.(); }
  /** Combos de clase: en = 'inicio' | 'fin' | 'mov' (durante el movimiento) */
  function combo(id, en, x, z) {
    for (const c of combos(id)) {
      const f = c.efecto;
      if (f.tipo === 'explosion' && f.en === en) { if (f.retraso) delayed.push({ t: f.retraso, fn: () => blast(x, z, f.radio, f.danio, { color: 0xb38cff, cols: [0xb38cff, 0xffffff] }) }); else blast(x, z, f.radio, f.danio); }
      else if (f.tipo === 'buff' && en === 'fin') buff(f.stat, f.valor, f.duracion);
      else if (f.tipo === 'rastro' && en === 'mov') trail(x, z, weaponHit() * f.danio, f.duracion, [0xb38cff, 0xffffff]);
      else if (f.tipo === 'cura' && en === 'fin') P.hp = Math.min(P.maxHp, P.hp + P.maxHp * f.valor);
    }
  }
  const comboMult = (id) => combos(id).filter((c) => c.efecto.tipo === 'mult').reduce((m, c) => m * c.efecto.valor, 1);

  /* ---------- movimiento activo ---------- */
  let mv = null; // { id, t, dur, vx, vz, ... }
  const facing = () => { const [x, z] = api.aim(); return [x, z]; };
  function startMove(o) { mv = o; P.iframe = Math.max(P.iframe, o.iframe || 0); }

  function use(id) {
    const s = S(), p = stat(id); if (!p || G.state !== 'play' || G.building || G.phase === 'build') return false;
    const max = p.cargas || 1; if (s.charges[id] === undefined) s.charges[id] = max;
    if (id === 'ancla' && s.anchor) return recall(p);
    if (s.charges[id] <= 0) return false;
    const [fx, fz] = facing(), x0 = P.x, z0 = P.z;
    if (id === 'esprint') return false; // se mantiene pulsada
    s.charges[id]--; if (!s.cd[id] || s.cd[id] <= 0) s.cd[id] = cdOf(id);
    api.sfx('dash');
    api.onMove?.(id);
    if (id === 'deslizamiento') { startMove({ id, t: p.dist / 16, vx: fx * 16, vz: fz * 16, iframe: p.dist / 16 + 0.1, hit: new Set(), p }); }
    else if (id === 'gancho') {
      let tgt = null, best = p.alcance;
      const consider = (o, kind) => { const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz); if (d < 1.5 || d > best) return; if ((dx * fx + dz * fz) / d < Math.cos(0.6)) return; best = d; tgt = { o, kind }; };
      for (const e of api.enemies()) consider(e, 'enemy'); for (const n of api.nests()) consider(n, 'nest'); for (const b of api.buildings()) consider(b, 'build');
      if (tgt && tgt.kind === 'enemy' && p.atrae && tgt.o.type !== 'brute' && !tgt.o.rank) { // te lo traes
        const e = tgt.o; e.kx += (P.x - e.x) * 2.2; e.kz += (P.z - e.z) * 2.2; e.act = 'stun'; e.actT = 0.6; api.zap?.([{ x: P.x, z: P.z }, { x: e.x, z: e.z }], 0xd8c08a);
        combo(id, 'fin', e.x, e.z);
      } else {
        const tx = tgt ? tgt.o.x - fx * 1.2 : P.x + fx * p.alcance, tz = tgt ? tgt.o.z - fz * 1.2 : P.z + fz * p.alcance, d = Math.hypot(tx - P.x, tz - P.z);
        api.zap?.([{ x: P.x, z: P.z }, { x: tx, z: tz }], 0xd8c08a);
        startMove({ id, t: d / 26, vx: ((tx - P.x) / (d || 1)) * 26, vz: ((tz - P.z) / (d || 1)) * 26, fly: true, iframe: d / 26, p, end: () => { if (p.golpe) blast(P.x, P.z, 2.8, p.golpe); combo(id, 'fin', P.x, P.z); } });
      }
    } else if (id === 'salto') {
      const dur = 0.55; startMove({ id, t: dur, dur, vx: (fx * p.dist) / dur, vz: (fz * p.dist) / dur, fly: true, arc: 2.2, iframe: dur, p, end: () => { blast(P.x, P.z, p.radio * ARS.stats().area, p.danio * comboMult(id), { stun: p.aturde ? 1 : 0 }); combo(id, 'fin', P.x, P.z); } });
    } else if (id === 'parpadeo') {
      blink(fx, fz, p.dist);
      if (p.senuelo) decoy(x0, z0, p.senuelo, p.explota);
      combo(id, 'inicio', x0, z0); combo(id, 'fin', P.x, P.z);
    } else if (id === 'pasoSombrio') {
      let tgt = null, bd = p.alcance; for (const e of api.enemies()) { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < bd) { bd = d; tgt = e; } }
      if (!tgt) { s.charges[id]++; return false; }
      const a = Math.atan2(tgt.z - P.z, tgt.x - P.x), bx = tgt.x + Math.cos(a) * (tgt.r + 1), bz = tgt.z + Math.sin(a) * (tgt.r + 1);
      api.emit(P.x, 0.8, P.z, 14, [0x2a1a40, 0x8c4dff], { speed: 3, up: 2, life: 0.5 });
      if (api.walkableP(bx, bz)) { P.x = bx; P.z = bz; } P.rot = Math.atan2(-Math.cos(a), -Math.sin(a));
      api.emit(P.x, 0.8, P.z, 14, [0x2a1a40, 0x8c4dff], { speed: 3, up: 2, life: 0.5 });
      buff('critico', 1, 1.2); P.iframe = Math.max(P.iframe, 0.3); if (p.reinicia) s.shadowReset = G.time + 2;
      combo(id, 'fin', P.x, P.z);
    } else if (id === 'cohete') {
      blast(P.x, P.z, p.radio, p.danio, { color: 0xff9a3a });
      if (p.fuego) for (let k = 0; k < 6; k++) trail(P.x + rand(-1.5, 1.5), P.z + rand(-1.5, 1.5), weaponHit() * 0.3, p.fuego);
      const dur = 0.45; startMove({ id, t: dur, dur, vx: (-fx * p.dist) / dur, vz: (-fz * p.dist) / dur, fly: true, arc: 1.6, iframe: dur, p, end: () => combo(id, 'fin', P.x, P.z) });
    } else if (id === 'ancla') {
      s.anchor = { x: P.x, z: P.z, hp: P.hp, until: G.time + p.duracion }; s.charges[id]++; s.cd[id] = 0; // se gasta al volver
      api.ring(P.x, P.z, 1.5, 0x7dfff0, p.duracion); api.toast?.('Ancla puesta: pulsa otra vez para volver');
    } else if (id === 'levitar') {
      P.flyT = p.duracion; P.flyVel = p.vel; if (p.esquiva) P.iframe = Math.max(P.iframe, p.duracion);
      combo(id, 'fin', P.x, P.z);
    }
    return true;
  }
  function blink(fx, fz, dist) {
    let x = P.x, z = P.z;
    for (let s = 0.5; s <= dist; s += 0.5) { const nx = P.x + fx * s, nz = P.z + fz * s; if (api.flyable(nx, nz) && api.walkableP(nx, nz)) { x = nx; z = nz; } else if (!api.flyable(nx, nz)) break; }
    api.emit(P.x, 0.8, P.z, 16, [0x7dfff0, 0xffffff], { speed: 4, up: 2, life: 0.4 }); P.x = x; P.z = z; api.emit(P.x, 0.8, P.z, 16, [0x7dfff0, 0xffffff], { speed: 4, up: 2, life: 0.4 });
    P.iframe = Math.max(P.iframe, 0.25);
  }
  function decoy(x, z, t, boom) {
    const d = { x, z, t, boom }; S().decoy = d; api.ring(x, z, 2, 0x7dfff0, t);
    for (const e of api.enemies()) if (Math.hypot(e.x - x, e.z - z) < 12) e.taunt = { x, z, until: G.time + t };
  }
  function recall(p) {
    const s = S(), a = s.anchor; s.anchor = null;
    api.emit(P.x, 0.8, P.z, 16, [0x7dfff0, 0xffffff], { speed: 4, up: 2, life: 0.4 });
    P.x = a.x; P.z = a.z; const lost = Math.max(0, a.hp - P.hp); P.hp = Math.min(P.maxHp, P.hp + lost * p.cura);
    if (lost) api.dmgNum(P.x, 2.4, P.z, '+' + Math.round(lost * p.cura), 'heal');
    if (p.empuja) for (const e of api.enemies()) { const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); if (d < 5) { e.kx += (dx / (d || 1)) * 10; e.kz += (dz / (d || 1)) * 10; } }
    api.ring(P.x, P.z, 3, 0x7dfff0, 0.5); api.sfx('dash'); P.iframe = Math.max(P.iframe, 0.4);
    s.charges.ancla = Math.max(0, (s.charges.ancla ?? 1) - 1); s.cd.ancla = cdOf('ancla');
    combo('ancla', 'fin', P.x, P.z);
    return true;
  }

  /* ---------- embestida (Espacio) con sus mejoras ---------- */
  const dashLv = () => stat('embestida') || BY.embestida.niveles[0];
  /** Llamar al lanzar la embestida. Devuelve true si se ha resuelto como teleporte. */
  function onDash(dx, dz) {
    const p = dashLv(); S().dashing = { x: P.x, z: P.z, p, hit: new Set() }; api.onMove?.('embestida');
    combo('embestida', 'inicio', P.x, P.z);
    if (p.teleporte) {
      const x0 = P.x, z0 = P.z; blink(dx, dz, p.teleporte);
      const len = Math.hypot(P.x - x0, P.z - z0);
      for (let s = 0; s <= len; s += 0.8) { const x = x0 + dx * s, z = z0 + dz * s; if (p.rastro) trail(x, z, weaponHit() * p.rastro.danio, p.rastro.duracion); combo('embestida', 'mov', x, z); }
      for (const e of api.enemies()) { const ex = e.x - x0, ez = e.z - z0, t = ex * dx + ez * dz; if (t < 0 || t > len) continue; if (Math.abs(ex * dz - ez * dx) < e.r + 0.8) ARS.hit(e, weaponHit() * p.atraviesa, { kb: 6 }); }
      S().dashing = null; combo('embestida', 'fin', P.x, P.z); return true;
    }
    return false;
  }
  const dashCharges = () => dashLv().cargas || 1;
  const dashCd = () => dashLv().recarga;

  /* ---------- por fotograma ---------- */
  function update(dt) {
    const s = S();
    // recargas por cargas
    for (const id in s.owned) {
      if (id === 'embestida' || id === 'esprint') continue;
      const p = stat(id), max = p.cargas || 1; if (s.charges[id] === undefined) s.charges[id] = max;
      if (s.charges[id] < max) { s.cd[id] = (s.cd[id] || cdOf(id)) - dt; if (s.cd[id] <= 0) { s.charges[id]++; s.cd[id] = s.charges[id] < max ? cdOf(id) : 0; } }
    }
    if (s.shadowReset && G.time > s.shadowReset) s.shadowReset = 0;
    if (s.anchor && G.time > s.anchor.until) { s.anchor = null; s.cd.ancla = cdOf('ancla'); s.charges.ancla = 0; }
    // aguante del esprint
    const sp = stat('esprint');
    if (sp) { s.stam = s.stam ?? sp.aguante; if (s.sprinting) { s.stam -= dt; if (s.stam <= 0) { s.stam = 0; s.sprinting = false; s.cd.esprint = sp.recarga; } } else { s.cd.esprint = Math.max(0, (s.cd.esprint || 0) - dt); if (s.cd.esprint <= 0) s.stam = Math.min(sp.aguante, s.stam + dt * sp.aguante / 2); } }
    // embestida en marcha: rastro y daño al atravesar
    if (s.dashing) {
      const d = s.dashing, p = d.p;
      if (P.dashT > 0) {
        d.acc = (d.acc || 0) + dt; if (d.acc > 0.04) { d.acc = 0; if (p.rastro) trail(P.x, P.z, weaponHit() * p.rastro.danio, p.rastro.duracion); combo('embestida', 'mov', P.x, P.z); }
        if (p.atraviesa) for (const e of api.enemies()) if (!d.hit.has(e) && Math.hypot(e.x - P.x, e.z - P.z) < e.r + 1) { d.hit.add(e); ARS.hit(e, weaponHit() * p.atraviesa, { kb: 6 }); }
      } else { s.dashing = null; combo('embestida', 'fin', P.x, P.z); }
    }
    // rastros
    for (let k = patches.length - 1; k >= 0; k--) {
      const q = patches[k]; q.t -= dt; q.tick -= dt;
      if (Math.random() < dt * 6) api.emit(q.x + rand(-0.4, 0.4), 0.2, q.z + rand(-0.4, 0.4), 1, q.col, { speed: 0.3, up: 2, life: 0.5, grav: -1, size: 0.16 });
      if (q.tick <= 0) { q.tick = 0.3; for (const e of api.enemies()) if (Math.hypot(e.x - q.x, e.z - q.z) < 1.1 + e.r) ARS.hit(e, q.dmg, { kb: 0.5 }); }
      if (q.t <= 0) patches.splice(k, 1);
    }
    for (let k = delayed.length - 1; k >= 0; k--) { delayed[k].t -= dt; if (delayed[k].t <= 0) { delayed[k].fn(); delayed.splice(k, 1); } }
    // señuelo
    if (s.decoy) { s.decoy.t -= dt; if (Math.random() < dt * 10) api.emit(s.decoy.x, 1, s.decoy.z, 1, [0x7dfff0], { speed: 0.5, up: 1, life: 0.4 }); if (s.decoy.t <= 0) { if (s.decoy.boom) blast(s.decoy.x, s.decoy.z, 3.5, s.decoy.boom, { color: 0x7dfff0 }); s.decoy = null; } }
    // buffs temporales
    if (P.tbT) { let ch = false; for (const k in P.tbT) { P.tbT[k] -= dt; if (P.tbT[k] <= 0) { delete P.tbT[k]; delete P.tb[k]; ch = true; } } if (ch) ARS.recompute?.(); }
    if (P.flyT > 0) { P.flyT -= dt; if (Math.random() < dt * 14) api.emit(P.x, 0.3, P.z, 1, [0xffffff, 0x7dfff0], { speed: 0.6, up: -0.5, life: 0.4, size: 0.14 }); }
  }
  /** Movimiento forzado (deslizamiento, gancho, salto, cohete). Devuelve true si controla la velocidad. */
  function move(dt) {
    if (!mv) return false;
    mv.t -= dt; P.vx = mv.vx; P.vz = mv.vz;
    if (mv.id === 'deslizamiento') {
      const p = mv.p;
      for (const e of api.enemies()) if (!mv.hit.has(e) && Math.hypot(e.x - P.x, e.z - P.z) < e.r + 1) { mv.hit.add(e); ARS.hit(e, weaponHit() * p.danio, { kb: 9 }); if (p.aturde) { e.act = 'stun'; e.actT = 1; } }
      if (p.purifica) api.purifyCircle(P.x, P.z, 1.6, 2);
      combo(mv.id, 'mov', P.x, P.z);
      if (Math.random() < 0.8) api.emit(P.x, 0.2, P.z, 1, [0xd8f0ff, 0x7dfff0], { speed: 1, up: 1, life: 0.3 });
    }
    if (mv.arc) P.air = Math.sin(Math.PI * (1 - Math.max(0, mv.t) / mv.dur)) * mv.arc;
    if (mv.t <= 0) { const m = mv; mv = null; P.air = 0; if (m.id === 'deslizamiento') combo(m.id, 'fin', P.x, P.z); m.end?.(); P.vx *= 0.3; P.vz *= 0.3; }
    return true;
  }
  const flying = () => (mv && mv.fly) || P.flyT > 0;
  /** Multiplicador de velocidad al andar (esprint y levitar). */
  function speedMul() {
    const s = S(), sp = stat('esprint');
    let m = 1;
    const held = sp && P.loadout.abilities.some((a) => a.id === 'esprint' && api.keys.has(a.tecla));
    if (held && s.stam > 0 && !(s.cd.esprint > 0)) { s.sprinting = true; m += sp.vel; if (Math.random() < 0.3) api.emit(P.x, 0.2, P.z, 1, [0xd8f0ff], { speed: 0.5, up: 0.5, life: 0.3 }); if (sp.empuja) for (const e of api.enemies()) { const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); if (d < e.r + 0.9) { e.kx += (dx / (d || 1)) * 4; e.kz += (dz / (d || 1)) * 4; } } combo('esprint', 'fin', P.x, P.z); }
    else s.sprinting = false;
    if (P.flyT > 0) m += P.flyVel || 0;
    return m;
  }
  /** Para el HUD: { id: [restante, total] } y cargas. */
  function hudCds() {
    const s = S(), out = {}, ch = {};
    for (const a of P.loadout.abilities) {
      if (!a.id || a.id === 'dash') continue;
      if (a.id === 'esprint') { const sp = stat('esprint'); out.esprint = s.cd.esprint > 0 ? [s.cd.esprint, sp.recarga] : [sp.aguante - (s.stam ?? sp.aguante), sp.aguante]; continue; }
      if (a.id === 'ancla' && s.anchor) { out.ancla = [0, 1]; ch.ancla = 0; continue; }
      const p = stat(a.id); out[a.id] = s.charges[a.id] > 0 ? [0, 1] : [s.cd[a.id] || 0, cdOf(a.id)]; ch[a.id] = s.charges[a.id]; if ((p.cargas || 1) < 2) ch[a.id] = 0;
    }
    return { cds: out, charges: ch };
  }
  function onKill() { const s = S(); if (s.shadowReset && G.time <= s.shadowReset) { const p = stat('pasoSombrio'); s.charges.pasoSombrio = p.cargas || 1; s.cd.pasoSombrio = 0; s.shadowReset = 0; } }
  function clear() { patches.length = 0; delayed.length = 0; mv = null; P.air = 0; P.flyT = 0; }

  /* ---------- progreso: desbloquear, mejorar, equipar ---------- */
  /** El último nivel de las habilidades que aparecen en data/dios.json → ascensiones es divino: solo lo da Ur-Hesh. */
  const divineNext = (id) => { const h = BY[id], l = level(id); return !!DATA.dios?.ascensiones?.precio?.[id] && l === h.coste.length - 1; };
  const nextCost = (id) => { const h = BY[id], l = level(id); return l >= h.coste.length || divineNext(id) ? null : h.coste[l]; };
  /** Sube un nivel sin pagar ecos (premio del dios). */
  function ascend(id) { const h = BY[id], l = level(id); if (!h || l >= h.niveles.length) return false; S().owned[id] = l + 1; S().charges[id] = undefined; if (id === 'esprint') S().stam = stat(id).aguante; return true; }
  /** Quita la habilidad (apuesta perdida). La embestida vuelve al nivel 1. */
  function lose(id) { if (id === 'embestida') { S().owned.embestida = 1; return; } delete S().owned[id]; delete S().charges[id]; delete S().cd[id]; for (const a of P.loadout.abilities) if (a.id === id) { a.id = null; a.nombre = null; a.icono = null; } }
  function upgrade(id) { const c = nextCost(id); if (c === null || S().ecos < c) return false; S().ecos -= c; S().owned[id] = level(id) + 1; S().charges[id] = undefined; if (id === 'esprint') S().stam = stat(id).aguante; return true; }
  function equip(id, tecla) {
    const L = P.loadout, slot = L.abilities.find((a) => a.tecla === tecla); if (!slot || tecla === 'Space' || !level(id)) return false;
    for (const a of L.abilities) if (a.id === id && a.tecla !== 'Space') { a.id = null; a.nombre = null; a.icono = null; }
    const h = BY[id]; Object.assign(slot, { id, nombre: h.nombre, icono: `assets/iconos/${h.icono}.svg` }); return true;
  }
  function earnEcos(n, why) { if (!n) return; n = Math.round(n * (1 + (P.ig?.ecos || 0))); S().ecos += n; if (why) api.dmgNum(P.x, 3, P.z, `+${n} ecos`, 'ess'); }
  return { BY, D, stat, level, use, update, move, flying, speedMul, onDash, dashCharges, dashCd, hudCds, onKill, clear, nextCost, divineNext, ascend, lose, upgrade, equip, earnEcos, combos, cdOf };
}
