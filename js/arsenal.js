/* Arsenal (fase 2): clases, armas con prefijo, accesorios, reliquias, estados alterados, esbirros y definitivos.
   Todo número sale de data/armas.json, prefijos.json, accesorios.json, reliquias.json, clases.json y ataques.json.
   El juego le pasa sus piezas (enemigos, efectos, daño…) con createArsenal(api). */
import { DATA } from './data.js';

export function createArsenal(api) {
  const { THREE, scene, P, G } = api;
  const C = DATA.clases, ATK = DATA.ataques;
  const W = Object.fromEntries(DATA.armas.lista.map((w) => [w.id, w]));
  const ACC = Object.fromEntries(DATA.accesorios.lista.map((a) => [a.id, a]));
  const REL = Object.fromEntries(DATA.reliquias.lista.map((a) => [a.id, a]));
  const PRE = Object.fromEntries(DATA.prefijos.lista.map((p) => [p.id, p]));
  const rand = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
  const hyp = Math.hypot;

  /* ---------- objetos y prefijos ---------- */
  function rollPrefix() {
    const L = DATA.prefijos.lista, tot = L.reduce((a, p) => a + p.peso, 0); let r = Math.random() * tot;
    for (const p of L) { r -= p.peso; if (r <= 0) return p.id; }
    return 'normal';
  }
  const makeWeapon = (id, prefijo = rollPrefix()) => (W[id] ? { id, prefijo: PRE[prefijo] ? prefijo : 'normal' } : null);
  const weaponName = (w) => { const d = W[w.id], p = PRE[w.prefijo]; if (!p || !p.nombre) return d.nombre; const n = d.genero === 'm' && p.nombreM ? p.nombreM : p.nombre; return `${d.nombre} ${n.toLowerCase()}`; };
  const weaponDef = () => (P.loadout.weapon ? W[P.loadout.weapon.id] : null);
  const cls = () => weaponDef()?.clase || 'melee';
  const pre = () => (P.loadout.weapon && PRE[P.loadout.weapon.prefijo]?.mods) || {};
  const param = (d, k) => (d[k] !== undefined ? d[k] : ATK[d.ataque]?.[k]);

  /* ---------- estadísticas de equipo ---------- */
  let gear = {};
  function recompute() {
    const L = P.loadout, c = cls(), g = {};
    const add = (mods, mult = 1) => { for (const k in mods) g[k] = (g[k] || 0) + mods[k] * mult; };
    const active = (it) => it.clase === 'any' || it.clase === c;
    g.especial = [];
    if (L.relic && REL[L.relic.id] && active(REL[L.relic.id])) { const r = REL[L.relic.id]; add(r.mods); if (r.especial) g.especial.push(r.especial); }
    for (const a of L.accessories) {
      const d = ACC[a.id]; if (!d || !active(d)) continue;
      const m = 1 + C.duplicados.bonoPorNivel * ((a.nivel || 1) - 1); add(d.mods, m); if (d.especial) g.especial.push(d.especial);
    }
    const sp = (k) => g.especial.find((e) => e[k] !== undefined)?.[k];
    g.sp = sp; gear = g; P.gear = g;
    P.minionCap = Math.min(C.topeEsbirros, C.esbirrosBase + (g.esbirros || 0) + (P.ig?.esbirros || 0));
    syncMinions();
    return g;
  }
  const gs = (k) => (gear[k] || 0) + (P.tb?.[k] || 0) + (P.ig?.[k] || 0) + (P.ib?.[k] || 0) + (P.dg?.[k] || 0); // dg: dones y pérdidas del dios antiguo
  let hooks = {}; // fase 8: los objetos pasivos enganchan aquí (mul, after, dodge, element)
  const setHooks = (h) => { hooks = h; };
  const dmgMul = (c = cls()) => P.dmgMul * (1 + gs('danio') + gs('danio.' + c) + (pre().danio || 0)) * (P.buffT > 0 ? 1 + P.buffDmg : 1) * (P.stealth ? 1 + (gear.sp('sigilo')?.danio || 0) : 1);
  const speedMul = (c = cls()) => Math.max(0.25, 1 + gs('vel') + gs('vel.' + c) + (pre().vel || 0));
  const critChance = (c = cls()) => C.critBase + gs('critico') + gs('critico.' + c) + (pre().critico || 0) + (P.stealth ? gear.sp('sigilo')?.critico || 0 : 0);
  const areaMul = () => P.area * Math.max(0.3, 1 + gs('area') + (pre().area || 0));
  const kbMul = () => Math.max(0, 1 + gs('empuje') + (pre().empuje || 0));
  const projMul = () => Math.max(0.3, 1 + gs('velProyectil') + (pre().velProyectil || 0));
  const baseDmg = () => (weaponDef()?.danio || 5) * C.escalaDanio;

  /* ---------- golpes ---------- */
  function roll(base, c = cls(), extraCrit = 0) {
    const crit = Math.random() < critChance(c) + extraCrit;
    let d = base * dmgMul(c) * (crit ? C.multCritico + gs('danioCritico') : 1) * rand(0.92, 1.08) + gs('danioPlano');
    const v = pre().variacion; if (v) d *= rand(1 - v, 1 + v);
    return [d, crit];
  }
  function vulner(t) { let m = 1; if (t.st) for (const k in t.st) { const s = C.estados[k]; if (s?.vulnerable && t.st[k].t > 0) m += s.vulnerable; } return m; }
  function applyStatus(t, estado, pot = 1) {
    if (!estado || t.isNest || !C.estados[estado]) return;
    const s = C.estados[estado]; t.st = t.st || {};
    const dps = (s.dps || 0) * baseDmg() * dmgMul() * pot * (1 + gs('danioEstados')) * (hooks.element ? hooks.element(estado) : 1);
    const cur = t.st[estado]; t.st[estado] = { t: s.duracion * (1 + (P.statusDur || 0) + gs('duracion')), dps: Math.max(dps, cur?.dps || 0) };
    if (s.aturde && !t.act) { t.act = 'stun'; t.actT = s.aturde; }
  }
  /** Golpe del jugador: aplica vulnerabilidad, marca de látigo, estados y carga del definitivo. */
  function hit(t, base, o = {}) {
    if (!t || t.dead || (t.hp !== undefined && t.hp <= 0 && !t.isNest)) return 0;
    const c = o.c || cls();
    const [d0, crit] = roll(base, c, o.crit || 0);
    let d = d0 * vulner(t) * (o.mult || 1) * (hooks.mul ? hooks.mul(t, crit, c, o) : 1);
    const kb = (o.kb || 3) * kbMul();
    const ang = o.ang ?? Math.atan2(t.z - P.z, t.x - P.x);
    if (t.isNest) api.damageNest(t, d, crit); else api.damageEnemy(t, d, Math.cos(ang) * kb, Math.sin(ang) * kb, crit);
    P.loadout.ult.charge = Math.min(P.loadout.ult.max, P.loadout.ult.charge + d * C.definitivo.cargaPorDanio * (1 + gs('cargaDefinitivo')));
    const w = weaponDef(), est = o.estado !== undefined ? o.estado : w?.estado;
    if (est && Math.random() < (o.prob ?? w?.probEstado ?? 0) * (1 + gs('probEstados'))) applyStatus(t, est);
    if (!o.item) { if (gs('roboVida') > 0) P.hp = Math.min(P.maxHp, P.hp + d * gs('roboVida') * (1 + gs('curacion'))); hooks.after?.(t, d, crit, c, o); }
    for (const e of gear.especial || []) if (e.alGolpe && e.alGolpe.clase === c && Math.random() < e.alGolpe.prob) applyStatus(t, e.alGolpe.estado);
    if (c === 'magic' && gear.sp?.('roboVidaMagia')) P.hp = Math.min(P.maxHp, P.hp + d * gear.sp('roboVidaMagia'));
    return d;
  }
  const targets = (x, z, r, n = 1, nestFirst = false) => api.nearestTargets(x, z, r, n, nestFirst);
  const inLine = (x, z, ax, az, len, wid, cb) => {
    const all = [...api.enemies(), ...api.nests()];
    for (const t of all) {
      const dx = t.x - x, dz = t.z - z, along = dx * ax + dz * az; if (along < -0.5 || along > len) continue;
      const side = Math.abs(dx * az - dz * ax); if (side < wid + (t.r || 0.5) * 0.8) cb(t, along);
    }
  };
  const inCircle = (x, z, r, cb) => { for (const t of [...api.enemies(), ...api.nests()]) if (hyp(t.x - x, t.z - z) < r + (t.r || 0.5)) cb(t); };

  /* ---------- efectos visuales propios ---------- */
  const fx = [];
  const addMat = (color, op = 0.8) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  function flashArc(x, z, ang, r, arcDeg, color) {
    const g = new THREE.RingGeometry(r * 0.35, r, 24, 1, 0, (arcDeg * Math.PI) / 180);
    const m = new THREE.Mesh(g, addMat(color, 0.75)); m.rotation.x = -Math.PI / 2; m.rotation.z = ang - (arcDeg * Math.PI) / 360; m.position.set(x, 0.55, z);
    scene.add(m); fx.push({ m, t: 0.16, max: 0.16 });
  }
  function flashLine(x, z, ax, az, len, wid, color, life = 0.12) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, wid * 2), addMat(color, 0.8));
    m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(az, ax); m.position.set(x + (ax * len) / 2, 0.6, z + (az * len) / 2);
    scene.add(m); fx.push({ m, t: life, max: life });
  }
  function updateFx(dt) {
    for (let k = fx.length - 1; k >= 0; k--) { const f = fx[k]; f.t -= dt; f.m.material.opacity = Math.max(0, f.t / f.max) * 0.8; if (f.t <= 0) { scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); fx.splice(k, 1); } }
  }
  const CLS_COL = { melee: 0xffb08a, ranged: 0xcfff9a, magic: 0xb8a8ff, summon: 0xffe08a };
  const EST_COL = { fuego: 0xff7a2f, veneno: 0x7be36a, hielo: 0x9fdcff, rayo: 0xffe46a, agua: 0x4aa6ff, icor: 0xffd36a };
  const colorOf = (w) => EST_COL[w?.estado] || CLS_COL[w?.clase] || 0xffffff;

  /* ---------- proyectiles ---------- */
  const projGeo = new THREE.OctahedronGeometry(0.18, 0), starGeo = new THREE.IcosahedronGeometry(0.28, 0);
  const projs = [], rains = [], auras = [];
  function shoot(x, z, ang, p) {
    const m = new THREE.Mesh(p.geo || projGeo, new THREE.MeshBasicMaterial({ color: p.color })); m.position.set(x, 1.1, z); scene.add(m);
    const v = p.vel * projMul();
    projs.push({ m, x, z, sx: x, sz: z, vx: Math.cos(ang) * v, vz: Math.sin(ang) * v, v, base: p.base, pierce: p.perfora || 0, life: p.vida || 1.1, t: 0, hit: new Set(),
      back: !!p.vuelve, homing: !!p.guiado, bounce: p.rebotes || 0, accel: p.acelera || 0, estado: p.estado, prob: p.prob, boom: p.explosion, c: p.c });
  }
  function updateProjs(dt) {
    for (let k = projs.length - 1; k >= 0; k--) {
      const b = projs[k]; b.t += dt; let dead = b.t >= b.life;
      if (b.accel) { const s = Math.min(b.accel, b.v + b.accel * dt * 1.5) / b.v; b.v *= s; b.vx *= s; b.vz *= s; }
      if (b.homing) { const t = targets(b.x, b.z, 9)[0]; if (t) { const a = Math.atan2(t.z - b.z, t.x - b.x), cur = Math.atan2(b.vz, b.vx); let d = a - cur; d = Math.atan2(Math.sin(d), Math.cos(d)); const na = cur + Math.max(-6 * dt, Math.min(6 * dt, d)); b.vx = Math.cos(na) * b.v; b.vz = Math.sin(na) * b.v; } }
      if (b.back && b.t > b.life * 0.5) { const a = Math.atan2(P.z - b.z, P.x - b.x); b.vx = Math.cos(a) * b.v; b.vz = Math.sin(a) * b.v; if (hyp(P.x - b.x, P.z - b.z) < 0.8) dead = true; if (!b.returned) { b.returned = true; b.hit.clear(); } }
      b.x += b.vx * dt; b.z += b.vz * dt; b.m.position.set(b.x, 1.1, b.z); b.m.rotation.y += dt * 14;
      if (!dead) for (const t of [...api.enemies(), ...api.nests()]) {
        if (b.hit.has(t) || hyp(t.x - b.x, t.z - b.z) > (t.r || 0.5) + 0.3) continue;
        b.hit.add(t); hit(t, b.base, { ang: Math.atan2(b.vz, b.vx), kb: 2.5, estado: b.estado, prob: b.prob, c: b.c });
        if (b.boom && Math.random() < b.boom.prob) blast(b.x, b.z, b.boom.radio * areaMul(), b.base * 1.5, colorOf(weaponDef()));
        if (b.bounce > 0) { b.bounce--; const n = targets(b.x, b.z, 8, 4).find((o) => !b.hit.has(o)); if (n) { const a = Math.atan2(n.z - b.z, n.x - b.x); b.vx = Math.cos(a) * b.v; b.vz = Math.sin(a) * b.v; } else { b.vx *= -1; b.vz *= -1; } continue; }
        if (b.pierce-- <= 0) { dead = true; break; }
      }
      if (dead) { api.emit(b.x, 1.1, b.z, 3, [b.m.material.color.getHex(), 0xffffff], { speed: 2, up: 2, life: 0.25, size: 0.12 }); scene.remove(b.m); b.m.material.dispose(); projs.splice(k, 1); }
    }
    for (let k = rains.length - 1; k >= 0; k--) {
      const r = rains[k]; r.t += dt; const f = Math.min(1, r.t / r.dur);
      r.m.position.set(r.x - 3 * (1 - f), 12 * (1 - f) + 0.3, r.z - 2 * (1 - f));
      if (f >= 1) { blast(r.x, r.z, r.r, r.base, r.color, r.estado); scene.remove(r.m); r.m.material.dispose(); rains.splice(k, 1); }
    }
    for (let k = auras.length - 1; k >= 0; k--) {
      const a = auras[k]; a.t -= dt; a.tick -= dt; a.m.rotation.y += dt * 3; a.m.scale.setScalar(1 + Math.sin(G.time * 12) * 0.08);
      if (a.tick <= 0) { a.tick = a.every; const ts = targets(a.x, a.z, a.r, 3); for (const t of ts) { hit(t, a.base, { kb: 0.5 }); } if (ts.length) api.zap([{ x: a.x, z: a.z }, ...ts.map((t) => ({ x: t.x, z: t.z }))], a.color); }
      if (a.t <= 0) { scene.remove(a.m); a.m.material.dispose(); auras.splice(k, 1); }
    }
  }
  function blast(x, z, r, base, color, estado) {
    api.ring(x, z, r, color, 0.35); api.emit(x, 0.5, z, 14, [color, 0xffffff], { speed: r * 3, up: 5, life: 0.5, size: 0.2 });
    inCircle(x, z, r, (t) => hit(t, base, { ang: Math.atan2(t.z - z, t.x - x), kb: 4, estado, prob: estado ? 1 : 0 }));
    api.sfx('boom');
  }
  function rainOn(x, z, base, color, r = 1.6, estado) {
    const m = new THREE.Mesh(starGeo, new THREE.MeshBasicMaterial({ color })); scene.add(m);
    rains.push({ m, x, z, t: 0, dur: rand(0.35, 0.55), base, color, r, estado });
  }

  /* ---------- esbirros ---------- */
  const minionGeo = new THREE.OctahedronGeometry(0.32, 0);
  let minions = [];
  function syncMinions(extraT = 0) {
    const w = weaponDef(); const want = w && w.clase === 'summon' ? (P.ultMinions > 0 ? C.topeEsbirros : P.minionCap) : 0;
    while (minions.length > want) { const m = minions.pop(); scene.remove(m.m); }
    while (minions.length < want) {
      const e = w.esbirro || { tipo: 'embiste', vel: 9, color: 0xc8c8ff };
      const m = new THREE.Mesh(minionGeo, new THREE.MeshLambertMaterial({ color: e.color || 0xc8c8ff, emissive: e.color || 0x444444, emissiveIntensity: 0.4, flatShading: true }));
      m.position.set(P.x, 1.2, P.z); scene.add(m); minions.push({ m, x: P.x + rand(-1, 1), z: P.z + rand(-1, 1), cd: rand(0.2, 0.8), k: minions.length, tipo: e.tipo === 'gemelos' ? (minions.length % 2 ? 'dispara' : 'embiste') : e.tipo, vel: e.vel || 9 });
    }
  }
  function minionDmg(t) {
    const w = weaponDef(); let b = baseDmg() * (1 + gs('danioEsbirros'));
    if (w?.esbirro?.crece) b *= 1 + w.esbirro.crece * (minions.length - 1);
    if (w?.ataque === 'latigo') b *= 0.6; // los látigos traen un espíritu de apoyo, más flojo que un bastón
    if (t.mark && t.mark.t > 0) b += (t.mark.danio || 0) * C.escalaDanio;
    return b;
  }
  function updateMinions(dt) {
    const w = weaponDef(), es = w?.esbirro || {}, A = ATK.esbirro;
    minions.forEach((m, i) => {
      m.cd -= dt;
      const t = targets(P.x, P.z, A.alcance, 1)[0];
      let gx = P.x + Math.cos(G.time * 1.3 + (i * TAU) / minions.length) * 1.8, gz = P.z + Math.sin(G.time * 1.3 + (i * TAU) / minions.length) * 1.8;
      if (t && m.tipo === 'embiste') { gx = t.x; gz = t.z; }
      if (t && m.tipo === 'dispara') { const a = Math.atan2(m.z - t.z, m.x - t.x); gx = t.x + Math.cos(a) * 4; gz = t.z + Math.sin(a) * 4; }
      const dx = gx - m.x, dz = gz - m.z, d = hyp(dx, dz) || 1, sp = Math.min(d, m.vel * dt);
      m.x += (dx / d) * sp; m.z += (dz / d) * sp; m.m.position.set(m.x, 1.1 + Math.sin(G.time * 6 + i) * 0.15, m.z); m.m.rotation.y += dt * 5;
      if (!t || m.cd > 0) return;
      if (m.tipo === 'embiste' && hyp(t.x - m.x, t.z - m.z) < (t.r || 0.5) + 0.6) {
        m.cd = A.cdAtaque / speedMul('summon'); const mk = t.mark;
        hit(t, minionDmg(t), { c: 'summon', crit: mk?.critico || 0, estado: es.estado, prob: es.estado ? 0.35 : 0, kb: 2 });
        if (mk?.explota && mk.t > 0) { mk.explota = 0; blast(t.x, t.z, 2.6 * areaMul(), minionDmg(t) * 1.5, 0xff7a2f, 'fuego'); }
      } else if (m.tipo === 'dispara' && hyp(t.x - m.x, t.z - m.z) < 7) {
        m.cd = (A.cdAtaque * 1.3) / speedMul('summon');
        shoot(m.x, m.z, Math.atan2(t.z - m.z, t.x - m.x), { vel: 16, base: minionDmg(t), color: es.color || 0xffd36a, estado: es.estado, prob: es.estado ? 0.35 : 0, c: 'summon' });
      }
    });
  }

  /* ---------- ataque del arma ---------- */
  let wt = 0.3, shots = 0;
  function attack(dt) {
    const w = weaponDef(); if (!w) return;
    wt -= dt; if (wt > 0) return;
    const cd = param(w, 'cd') * P.cdMul / speedMul(), base = baseDmg(), col = colorOf(w);
    const rng = (param(w, 'buscar') || 10) * (1 + gs('alcance')) * (w.ataque === 'latigo' ? 1 + gs('alcanceLatigo') : 1);
    const t = targets(P.x, P.z, rng, 1, w.ataque === 'lluvia')[0];
    if (w.ataque === 'esbirro') { wt = 0.5; return; } // los esbirros atacan solos
    if (!t && w.ataque !== 'aura') { wt = 0.12; return; }
    const ang = t ? Math.atan2(t.z - P.z, t.x - P.x) : P.rot, ax = Math.cos(ang), az = Math.sin(ang);
    P.rot = Math.atan2(ax, az);
    switch (w.ataque) {
      case 'estocada': {
        const len = param(w, 'alcance') * areaMul(), wid = param(w, 'ancho') * 0.5 * areaMul();
        flashLine(P.x, P.z, ax, az, len, wid, col); inLine(P.x, P.z, ax, az, len, wid, (o) => hit(o, base, { ang, kb: 3 }));
        api.sfx('hit'); break;
      }
      case 'barrido': {
        const r = param(w, 'radio') * areaMul(), arc = param(w, 'arco'), half = (arc * Math.PI) / 360;
        for (let g = 0; g < (w.golpes || 1); g++) {
          flashArc(P.x, P.z, ang + (g ? 0.3 : 0), r, arc, col);
          inCircle(P.x, P.z, r, (o) => { let d = Math.atan2(o.z - P.z, o.x - P.x) - ang; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) <= half || hyp(o.x - P.x, o.z - P.z) < 1) hit(o, base, { kb: 4 }); });
        }
        api.sfx('dash'); break;
      }
      case 'proyectil': {
        const n = (param(w, 'n') || 1) + Math.round(gs('proyectiles')), sp = param(w, 'apertura') || 0.2, extra = Math.random() < gs('gratis') + (w.gratis || 0) ? 1 : 0;
        for (let k = 0; k < n + extra; k++) {
          const a = ang + (n + extra > 1 ? (k / (n + extra - 1) - 0.5) * sp * 2 : 0) + (k >= n ? rand(-0.15, 0.15) : 0);
          shoot(P.x + ax * 0.5, P.z + az * 0.5, a, { vel: param(w, 'vel'), base, color: col, perfora: param(w, 'perfora'), vida: param(w, 'vida') * (1 + gs('alcance')), vuelve: w.vuelve, guiado: w.guiado, rebotes: (w.rebotes || 0) + Math.round(gs('rebotes')), acelera: w.acelera, explosion: w.explosion });
        }
        if (w.cohete && ++shots % w.cohete.cada === 0) rainOn(t.x, t.z, base * w.cohete.danio, 0xff9a3a, w.cohete.radio * areaMul());
        api.sfx('shoot'); break;
      }
      case 'lluvia': {
        const n = param(w, 'n'); for (let k = 0; k < n; k++) rainOn(t.x + rand(-1, 1) * param(w, 'dispersion'), t.z + rand(-1, 1) * param(w, 'dispersion'), base, col, param(w, 'radio') * areaMul(), w.estado);
        api.sfx('shoot'); break;
      }
      case 'rayo': {
        const len = param(w, 'largo') * (1 + gs('alcance')), wid = param(w, 'ancho') * 0.5 * areaMul();
        P.prismT = w.rampa ? Math.min(3, (P.prismT || 0) + cd) : 0;
        flashLine(P.x, P.z, ax, az, len, wid, col, 0.1); inLine(P.x, P.z, ax, az, len, wid, (o) => hit(o, base, { ang, kb: 1, mult: 1 + (P.prismT || 0) * 0.6 }));
        api.sfx('zap'); break;
      }
      case 'aura': {
        if (!t) { wt = 0.2; return; }
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), new THREE.MeshBasicMaterial({ color: col, wireframe: true })); m.position.set(t.x, 1.3, t.z); scene.add(m);
        auras.push({ m, x: t.x, z: t.z, r: param(w, 'radio') * areaMul(), t: param(w, 'duracion'), every: param(w, 'tick'), tick: 0, base: base * 0.5, color: col });
        api.sfx('zap'); break;
      }
      case 'latigo': {
        const len = param(w, 'largo') * (1 + gs('alcanceLatigo')), wid = param(w, 'ancho') * 0.5 * areaMul();
        flashLine(P.x, P.z, ax, az, len, wid, col, 0.14);
        inLine(P.x, P.z, ax, az, len, wid, (o) => { hit(o, base, { ang, kb: 2 }); if (!o.isNest && w.marca) o.mark = { ...w.marca, t: 5 }; });
        api.sfx('hit'); break;
      }
    }
    if (w.extra) {
      const e = w.extra;
      if (e.tipo === 'proyectil') for (let k = 0; k < (e.n || 1); k++) shoot(P.x, P.z, ang + (k ? rand(-0.4, 0.4) : 0), { vel: e.vel || 16, base: base * e.danio, color: col, perfora: e.perfora, vida: e.vida, guiado: e.guiado, rebotes: e.rebotes });
      if (e.tipo === 'lluvia') for (let k = 0; k < (e.n || 1); k++) rainOn(t.x + rand(-1.2, 1.2), t.z + rand(-1.2, 1.2), base * e.danio, 0xffe08a, 1.4 * areaMul());
    }
    wt = cd; api.onAttack?.(w, cd);
  }

  /* ---------- definitivo ---------- */
  const ults = [];
  function castUltimate() {
    const w = weaponDef(); if (!w) return;
    const U = w.definitivo, D = ATK.definitivos[U.tipo] || {}, q = (k) => (U[k] !== undefined ? U[k] : D[k]);
    const power = baseDmg() * C.definitivo.danioBase * (1 + C.definitivo.bonoRareza * w.rareza), col = colorOf(w);
    const extra = w.rareza; // la rareza añade proyectiles, rayos o impactos
    api.purifyCircle(P.x, P.z, C.definitivo.radioPurifica * areaMul(), 10);
    api.ring(P.x, P.z, 3, 0xffd36a, 0.5); api.banner?.(U.nombre, weaponName(P.loadout.weapon), true, 1.4);
    G.flash = 0.6; G.shake = 0.5; api.sfx('purge');
    const est = U.estado || w.estado;
    switch (U.tipo) {
      case 'andanada': { const n = q('n') + extra * 2; for (let k = 0; k < n; k++) shoot(P.x, P.z, (k / n) * TAU, { vel: 18, base: power * (D.danio ?? 1), color: col, perfora: U.perfora ?? 2, vida: 1.4, vuelve: U.vuelve, guiado: U.guiado, rebotes: U.rebotes, estado: est, prob: est ? 0.6 : 0 }); break; }
      case 'oleadaRayos': { const n = q('n') + extra, len = D.largo; for (let k = 0; k < n; k++) { const a = (k / n) * TAU + rand(0, 0.2), ax = Math.cos(a), az = Math.sin(a); flashLine(P.x, P.z, ax, az, len, 0.7, col, 0.35); inLine(P.x, P.z, ax, az, len, 0.9, (o) => hit(o, power, { ang: a, kb: 5, estado: est, prob: 1 })); } break; }
      case 'nova': { const r = q('radio') * areaMul(); blast(P.x, P.z, r, power * 1.4, col, est); api.ring(P.x, P.z, r * 0.6, 0xffffff, 0.5); break; }
      default: ults.push({ tipo: U.tipo, t: q('duracion') || 2.5, max: q('duracion') || 2.5, tick: 0, n: (q('n') || 0) + extra * 2, power, col, est, r: (q('radio') || 10) * areaMul(), ancho: q('ancho') || D.ancho });
    }
    if (U.tipo === 'invocacion') { P.ultMinions = q('duracion'); syncMinions(); }
    if (U.tipo === 'latigazo') { const r = q('radio') * areaMul(); api.ring(P.x, P.z, r, col, 0.5); inCircle(P.x, P.z, r, (o) => { hit(o, power, { kb: 6, estado: est, prob: est ? 1 : 0 }); if (!o.isNest && w.marca) o.mark = { ...w.marca, t: 8 }; }); }
  }
  function updateUlts(dt) {
    if (P.ultMinions > 0) { P.ultMinions -= dt; if (P.ultMinions <= 0) syncMinions(); }
    for (let k = ults.length - 1; k >= 0; k--) {
      const u = ults[k]; u.t -= dt; u.tick -= dt;
      if (u.tipo === 'torbellino' && u.tick <= 0) {
        u.tick = ATK.definitivos.torbellino.tick; const r = ATK.definitivos.torbellino.radio * areaMul();
        flashArc(P.x, P.z, G.time * 9, r, 200, u.col); inCircle(P.x, P.z, r, (o) => hit(o, u.power * 0.35, { kb: 3, estado: u.est, prob: u.est ? 0.4 : 0 }));
      } else if (u.tipo === 'lluvia' && u.tick <= 0) {
        u.tick = u.max / Math.max(1, u.n);
        const ts = targets(P.x, P.z, u.r, 6), t = ts[(Math.random() * ts.length) | 0];
        const x = t ? t.x : P.x + rand(-u.r, u.r) * 0.7, z = t ? t.z : P.z + rand(-u.r, u.r) * 0.7;
        rainOn(x + rand(-0.8, 0.8), z + rand(-0.8, 0.8), u.power * 0.6, u.col, 2.2 * areaMul(), u.est);
      } else if (u.tipo === 'rayoGigante' && u.tick <= 0) {
        u.tick = ATK.definitivos.rayoGigante.tick; const t = targets(P.x, P.z, 20, 1)[0];
        const a = t ? Math.atan2(t.z - P.z, t.x - P.x) : u.a ?? P.rot; u.a = a; const ax = Math.cos(a), az = Math.sin(a), len = ATK.definitivos.rayoGigante.largo, wid = u.ancho * areaMul();
        flashLine(P.x, P.z, ax, az, len, wid, u.col, 0.12); flashLine(P.x, P.z, ax, az, len, wid * 0.4, 0xffffff, 0.12);
        inLine(P.x, P.z, ax, az, len, wid, (o) => hit(o, u.power * 0.25, { ang: a, kb: 1.5, estado: u.est, prob: u.est ? 0.3 : 0 }));
      } else if (u.tipo === 'tormenta' && u.tick <= 0) {
        u.tick = u.max / Math.max(1, u.n); const ts = targets(P.x, P.z, 14, 8); const t = ts[(Math.random() * ts.length) | 0];
        if (t) { api.zap([{ x: t.x + rand(-1, 1), z: t.z + rand(-1, 1) }, { x: t.x, z: t.z }], 0xe0f0ff); hit(t, u.power * 0.7, { kb: 2, estado: 'rayo', prob: 0.5 }); api.emit(t.x, 1, t.z, 6, [0xffffff, 0x9fdcff], { speed: 3, up: 4, life: 0.3 }); }
      }
      if (u.t <= 0) ults.splice(k, 1);
    }
  }

  /* ---------- estados alterados en enemigos ---------- */
  let stTick = 0;
  function updateStatuses(dt) {
    stTick -= dt; const show = stTick <= 0; if (show) stTick = 0.5;
    for (const e of api.enemies()) {
      if (e.mark) { e.mark.t -= dt; if (e.mark.t <= 0) e.mark = null; }
      if (!e.st) continue;
      let any = false;
      for (const k in e.st) {
        const s = e.st[k], def = C.estados[k]; s.t -= dt; if (s.t <= 0) { delete e.st[k]; continue; } any = true;
        if (s.dps) { e.hp -= s.dps * dt; s.acc = (s.acc || 0) + s.dps * dt; }
        if (def.lento) { e.slowT = Math.max(e.slowT || 0, 0.1); e.slowMul = Math.min(e.slowMul ?? 1, 1 - def.lento); }
        if (show && s.acc > 0.5) { api.dmgNum(e.x, 1.3 + e.r, e.z, Math.round(s.acc), 'corr'); s.acc = 0; }
        if (show) api.emit(e.x, 0.9, e.z, 2, [EST_COL[k] || 0xffffff], { speed: 1, up: 2, life: 0.4, size: 0.12 });
      }
      if (!any) { e.st = null; if (e.slowT <= 0.1) e.slowMul = 1; }
    }
  }

  /* ---------- especiales de reliquias y accesorios ---------- */
  let spT = { hoja: 0, arena: 0, guard: 0 }, still = 0;
  function updateSpecials(dt) {
    const sp = gear.sp; if (!sp) return;
    const mv = hyp(P.vx, P.vz); still = mv < 0.4 ? still + dt : 0; P.stealth = !!sp('sigilo') && still > 1;
    P.buffT = Math.max(0, (P.buffT || 0) - dt);
    if (sp('hojaCristal')) { spT.hoja -= dt; if (spT.hoja <= 0) { spT.hoja = 1; const t = targets(P.x, P.z, 11, 1)[0]; if (t) shoot(P.x, P.z, Math.atan2(t.z - P.z, t.x - P.x), { vel: 20, base: baseDmg() * sp('hojaCristal'), color: 0x7be36a, guiado: true, vida: 1 }); } }
    if (sp('tormentaArena')) { spT.arena -= dt; if (spT.arena <= 0) { spT.arena = 1; const r = 3.5 * areaMul(); api.ring(P.x, P.z, r, 0xe0c080, 0.4); inCircle(P.x, P.z, r, (o) => hit(o, baseDmg() * 0.25, { kb: 1 })); } }
    if (sp('guardian')) { spT.guard -= dt; if (spT.guard <= 0) { spT.guard = 0.8; const t = targets(P.x, P.z, 6, 1)[0]; if (t) { api.zap([{ x: P.x, z: P.z }, { x: t.x, z: t.z }], 0x9fdcff); hit(t, baseDmg() * sp('guardian'), { kb: 1, c: 'summon' }); } } }
    if (sp('escarabajos')) { P.beetleT = (P.beetleT || 0) + dt; if (P.beetleT > 5) { P.beetleT = 0; P.beetles = Math.min(sp('escarabajos'), (P.beetles || 0) + 1); } }
    P.dodgeCd = Math.max(0, (P.dodgeCd || 0) - dt);
  }
  /** Daño que recibe el jugador: escalado por tiempo, esquiva, defensa plana, reducción y reacciones. */
  function mitigate(d, src) {
    if (src === 'corr') return d * Math.max(0, 1 - gs('corrRes'));
    d *= 1 + C.escaladoEnemigo.porMinuto * (G.time / 60);
    const sp = gear.sp || (() => undefined);
    if (Math.random() < Math.min(0.6, gs('esquiva'))) { api.dmgNum(P.x, 2.4, P.z, 'Esquiva', 'heal'); hooks.dodge?.(); if (sp('confunde')) inCircle(P.x, P.z, 4, (o) => { if (!o.isNest) applyStatus(o, 'hielo'); }); return 0; }
    if (sp('esquivaRecarga') && P.dodgeCd <= 0) { P.dodgeCd = sp('esquivaRecarga'); api.dmgNum(P.x, 2.4, P.z, 'Esquiva', 'heal'); api.ring(P.x, P.z, 1.4, 0xffffff, 0.3); return 0; }
    if (P.beetles > 0) { d *= 1 - 0.15 * P.beetles; P.beetles--; }
    const def = gs('defensa') * (1 + gs('defensaPct')) * C.defensa.porPunto; d = Math.max(d * C.defensa.minimo, d - def);
    d *= 1 - Math.min(0.8, gs('reduccion'));
    if (gs('espinas') > 0) { const t = targets(P.x, P.z, 2.6, 1)[0]; if (t && !t.isNest) { hit(t, gs('espinas') * 0.3, { kb: 3, item: true }); if (hooks.curse) applyStatus(t, 'maldicion'); } }
    if (sp('espinas')) { const t = targets(P.x, P.z, 2.6, 1)[0]; if (t && !t.isNest) hit(t, d * sp('espinas') / dmgMul(), { kb: 3 }); }
    if (sp('estrellasAlRecibir')) for (let k = 0; k < sp('estrellasAlRecibir'); k++) { const t = targets(P.x, P.z, 8, 3)[k]; if (t) rainOn(t.x, t.z, baseDmg() * 0.8, 0xb8a8ff, 1.6); }
    if (sp('cargaAlRecibir')) P.loadout.ult.charge = Math.min(P.loadout.ult.max, P.loadout.ult.charge + sp('cargaAlRecibir'));
    return d;
  }
  function onKill(e) { const p = gear.sp?.('potenciadores'); if (p && Math.random() < p) { P.buffT = 8; P.buffDmg = 0.15; api.dmgNum(P.x, 2.4, P.z, '+15% daño', 'heal'); } }

  /* ---------- equipar ---------- */
  function equipWeapon(w) {
    const old = P.loadout.weapon; P.loadout.weapon = w; wt = 0.25; P.prismT = 0;
    recompute(); api.onEquip?.(w); return old;
  }
  function addAccessory(id) {
    const L = P.loadout, cur = L.accessories.find((a) => a.id === id);
    if (cur) { if ((cur.nivel || 1) >= C.duplicados.nivelMax) return 'max'; cur.nivel = (cur.nivel || 1) + 1; recompute(); return 'subido'; }
    if (L.accessories.length >= L.accSlots) return 'lleno';
    L.accessories.push({ id, nivel: 1 }); recompute(); return 'nuevo';
  }
  function replaceAccessory(idx, id) { P.loadout.accessories[idx] = { id, nivel: 1 }; recompute(); }
  function equipRelic(id) { const old = P.loadout.relic; P.loadout.relic = { id }; recompute(); return old; }
  const scrapValue = (rar) => C.desguace.fragmentos[rar] || 1;

  function update(dt) { attack(dt); updateProjs(dt); updateMinions(dt); updateUlts(dt); updateStatuses(dt); updateSpecials(dt); updateFx(dt); }
  function clear() {
    for (const a of [projs, rains, auras]) { for (const b of a) scene.remove(b.m); a.length = 0; }
    for (const m of minions) scene.remove(m.m); minions = []; ults.length = 0;
    for (const f of fx) scene.remove(f.m); fx.length = 0; P.ultMinions = 0;
  }

  return {
    W, ACC, REL, PRE, C, setHooks, baseDmg, targets, rollPrefix, makeWeapon, weaponName, weaponDef, cls, recompute, gear: () => gear, gs,
    update, clear, castUltimate, mitigate, onKill, hit, applyStatus, equipWeapon, addAccessory, replaceAccessory, equipRelic, scrapValue,
    stats: () => ({ clase: cls(), danioBase: +(baseDmg()).toFixed(1), multDanio: +dmgMul().toFixed(2), velAtaque: +speedMul().toFixed(2), critico: +critChance().toFixed(2), area: +areaMul().toFixed(2), empuje: +kbMul().toFixed(2), defensa: gs('defensa'), esbirros: P.minionCap, especiales: (gear.especial || []).map((e) => Object.keys(e)[0]) }),
    attacksPerSec: (w, p) => { const d = W[w.id], mods = PRE[p || w.prefijo]?.mods || {}; return 1 / ((d.cd ?? ATK[d.ataque]?.cd ?? 0.5) / Math.max(0.25, 1 + (mods.vel || 0))); },
    hitDamage: (w) => { const d = W[w.id], mods = PRE[w.prefijo]?.mods || {}; return d.danio * C.escalaDanio * (1 + (mods.danio || 0)); },
  };
}
