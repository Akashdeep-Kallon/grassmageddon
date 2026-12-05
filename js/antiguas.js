/* Reliquias antiguas y Círculo antiguo (sustituye a la tienda de Mejoras y a las semillas).
   - Las reliquias se encuentran en el mapa: las sueltan élites, jefes, nidos y la Colmena Madre, salen de las ruinas
     que hay que excavar (sus guardianes despiertan) y se ganan con hazañas. Otros sistemas pueden soltarlas con
     window.ANTIGUAS.drop(x, z, motivo).
   - Se guardan en la bolsa y se sacrifican en el círculo (tecla V). Cada reliquia alimenta uno o dos ejes:
     Furia (cuerpo a cuerpo), Puntería (a distancia), Viento, Arcano (magia), Legión (invocación) y Raíz.
   - El círculo tiene capacidad limitada: cuando está lleno, lo nuevo resta puntos del eje opuesto. Así el jugador
     lleva a Vela hacia una clase (su "senda") y puede reconducirla con el tiempo.
   - Con "persistente" el círculo y la bolsa se guardan entre partidas.
   Todo número sale de data/antiguas.json. */
import { DATA } from './data.js';

export function createAntiguas(api) {
  const { THREE, scene, P, G, ARS } = api;
  const D = DATA.antiguas, EJ = D.ejes, NE = EJ.length;
  const BY = Object.fromEntries(D.lista.map((r) => [r.id, r]));
  const EJE = Object.fromEntries(EJ.map((e) => [e.id, e]));
  const idx = Object.fromEntries(EJ.map((e, i) => [e.id, i]));
  const opuesto = (id) => EJ[(idx[id] + NE / 2) % NE].id;
  const rarCol = (r) => ARS.C.coloresRareza[r] || '#fff';
  const rarName = (r) => ARS.C.rarezas[r] || '';
  const ico = (n) => `assets/iconos/${n}.svg`;
  const hexNum = (c) => parseInt(c.slice(1), 16);
  const rand = (a, b) => a + Math.random() * (b - a);

  /* ---------- estado guardado ---------- */
  const blank = () => ({ ejes: Object.fromEntries(EJ.map((e) => [e.id, 0])), bolsa: [], sacrificadas: 0, halladas: 0 });
  function load() {
    if (!D.persistente) return blank();
    try { const s = JSON.parse(localStorage.getItem(D.claveGuardado) || 'null'); if (!s) return blank(); const b = blank(); Object.assign(b, s); b.ejes = Object.assign(blank().ejes, s.ejes || {}); b.bolsa = (s.bolsa || []).filter((id) => BY[id]); return b; } catch (e) { return blank(); }
  }
  let S = load();
  const save = () => { if (D.persistente) try { localStorage.setItem(D.claveGuardado, JSON.stringify(S)); } catch (e) { /* sin almacenamiento */ } };
  const total = (ej = S.ejes) => EJ.reduce((t, e) => t + (ej[e.id] || 0), 0);

  /* ---------- reparto con capacidad y ejes opuestos ---------- */
  /** Devuelve los ejes tras añadir `add`, más lo que se pierde de cada eje. */
  function simulate(add, from = S.ejes) {
    const ej = { ...from }, lost = {}, gained = {};
    for (const [a, k0] of Object.entries(add)) {
      let k = Math.min(k0, D.topeEje - ej[a]); if (k <= 0) continue;
      let over = total(ej) + k - D.capacidad;
      const order = [opuesto(a), ...EJ.map((e) => e.id).filter((id) => id !== a && id !== opuesto(a) && !add[id]).sort((x, y) => ej[y] - ej[x])];
      for (const b of order) { if (over <= 0) break; const t = Math.min(over, ej[b]); if (t > 0) { ej[b] -= t; lost[b] = (lost[b] || 0) + t; over -= t; } }
      if (over > 0) k -= over; // nada más que quitar: el resto se pierde
      if (k > 0) { ej[a] += k; gained[a] = (gained[a] || 0) + k; }
    }
    return { ej, lost, gained };
  }

  /* ---------- senda (clase) y estadísticas ---------- */
  function senda(ej = S.ejes) {
    const T = D.senda, cl = EJ.filter((e) => e.clase !== 'any').map((e) => ({ c: e.clase, v: ej[e.id] })).sort((a, b) => b.v - a.v);
    if (cl[0].v < T.minimo) return { key: 'ninguna', clases: [], titulo: T.titulos.ninguna };
    const dual = cl[1].v >= T.minimo && cl[1].v >= cl[0].v * T.ratioDual;
    const clases = dual ? [cl[0].c, cl[1].c] : [cl[0].c], key = [...clases].sort().join('+');
    return { key, clases, titulo: T.titulos[key] || T.titulos[clases[0]] };
  }
  const sellosDe = (e, v) => e.sellos.filter((s) => v >= s.en);
  function mods(ej = S.ejes) {
    const g = {}, add = (m, k = 1) => { for (const x in m) g[x] = (g[x] || 0) + m[x] * k; };
    for (const e of EJ) { const v = ej[e.id]; add(e.porPunto, v); for (const s of sellosDe(e, v)) add(s.mods); }
    const sd = senda(ej); for (const c of sd.clases) g['danio.' + c] = (g['danio.' + c] || 0) + (sd.clases.length > 1 ? D.senda.bonoDual : D.senda.bono);
    return g;
  }
  function pulses() {
    const out = [];
    for (const e of EJ) { const s = sellosDe(e, S.ejes[e.id]).filter((x) => x.pulso).pop(); if (s) out.push({ eje: e, ...s.pulso, nombre: s.nombre }); }
    return out;
  }
  function apply() { P.cm = mods(); api.recompute(); paintAura(); }
  const startWeapon = () => { const sd = senda(), T = D.senda.armaInicial; return T[sd.clases[0] || 'ninguna'] || T.ninguna; };

  /* ---------- objetos en el mundo ---------- */
  const add = (c, op = 0.7) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const gemGeo = new THREE.OctahedronGeometry(0.34, 0), beamGeo = new THREE.CylinderGeometry(0.22, 0.5, 16, 10, 1, true), discGeo = new THREE.CircleGeometry(1, 32), ringGeo = new THREE.RingGeometry(0.86, 1, 40);
  const pillarGeo = new THREE.BoxGeometry(0.55, 1.7, 0.55), stoneMat = new THREE.MeshLambertMaterial({ color: 0x8a8f9c });
  let drops = [], ruins = [], ruinT = D.ruinas.primera, hzT = 0, lastHp = 0;
  function makeDrop(x, z, def) {
    const g = new THREE.Group(), col = hexNum(rarCol(def.rareza));
    const gem = new THREE.Mesh(gemGeo, new THREE.MeshBasicMaterial({ color: col })); gem.position.y = 0.9; g.add(gem);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshBasicMaterial({ color: 0xffffff })); core.position.y = 0.9; g.add(core);
    const beam = new THREE.Mesh(beamGeo, add(col, 0.28)); beam.position.y = 8; g.add(beam);
    const rg = new THREE.Mesh(ringGeo, add(col, 0.8)); rg.rotation.x = -Math.PI / 2; rg.position.y = 0.08; rg.scale.setScalar(1.3); g.add(rg);
    g.position.set(x, 0, z); scene.add(g);
    return { g, gem, core, beam, rg, x, z, def, t: Math.random() * 6, vy: 6, y: 2 };
  }
  function pickRarity(pesos) { const tot = pesos.reduce((a, b) => a + b, 0); let r = Math.random() * tot; for (let i = 0; i < pesos.length; i++) { r -= pesos[i]; if (r <= 0) return i; } return 0; }
  function pickRelic(rar) {
    for (let d = 0; d < 6; d++) for (const r of [rar - d, rar + d]) { const l = D.lista.filter((x) => x.rareza === r); if (l.length) return l[Math.floor(Math.random() * l.length)]; }
    return D.lista[0];
  }
  /** Suelta una reliquia en el mapa. motivo: clave de data/antiguas.json → fuentes (o "mundo"); rar fuerza la rareza. */
  function drop(x, z, motivo = 'mundo', rar = null) {
    const F = D.fuentes[motivo] || D.fuentes.mundo;
    const def = (typeof rar === 'string' && BY[rar]) || pickRelic(typeof rar === 'number' ? rar : pickRarity(F.pesos));
    const d = makeDrop(x, z, def); drops.push(d);
    api.ring(x, z, 2.5, hexNum(rarCol(def.rareza)), 0.7); api.emit(x, 1, z, 24, [hexNum(rarCol(def.rareza)), 0xffffff], { speed: 6, up: 7, life: 0.9, size: 0.2 });
    api.dmgNum(x, 2.6, z, def.rareza >= 3 ? '¡Reliquia antigua!' : 'Reliquia', 'ess');
    if (def.rareza >= 3) chord(def.rareza, 0.2);
    return def;
  }
  const afTxt = (af) => Object.entries(af).map(([k, v]) => `+${v} ${EJE[k].nombre}`).join(' · ');
  function collect(d) {
    S.bolsa.push(d.def.id); S.halladas++; save(); if (P.antig) P.antig.halladas = (P.antig.halladas || 0) + 1;
    api.banner(d.def.nombre, `${rarName(d.def.rareza)} · ${afTxt(d.def.afinidad)} · V para ofrecerla al círculo`, true, 2.6);
    api.ring(d.x, d.z, 3.5, hexNum(rarCol(d.def.rareza)), 0.6); chord(d.def.rareza);
    api.onBag?.(S.bolsa.length);
    if (S.bolsa.length > D.bolsaMax) setTimeout(() => { if (G.state === 'play') open(); }, 600);
  }
  function chord(r, delay = 0) { if (!api.tone) return; [0, 4, 7, 12, 16].slice(0, 3 + Math.min(2, r >> 1)).forEach((s, i) => api.tone(392 * Math.pow(2, (s + r) / 12), 0, 'triangle', 0.5, 0.05, delay + i * 0.07)); }

  /* ---------- ruinas ---------- */
  function spawnRuin() {
    const R = D.ruinas;
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * Math.PI * 2, r = rand(R.distMin, R.distMax), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!api.walkable(x, z) || Math.hypot(x - P.x, z - P.z) < 9 || ruins.some((u) => Math.hypot(u.x - x, u.z - z) < 10)) continue;
      const g = new THREE.Group();
      for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(pillarGeo, stoneMat), b = (i / 6) * Math.PI * 2; p.position.set(Math.cos(b) * R.radio, 0.85, Math.sin(b) * R.radio); p.rotation.y = -b; p.rotation.z = rand(-0.12, 0.12); p.scale.y = rand(0.6, 1.15); g.add(p); }
      const rune = new THREE.Mesh(discGeo, add(0x7ffcff, 0.18)); rune.rotation.x = -Math.PI / 2; rune.position.y = 0.06; rune.scale.setScalar(R.radio); g.add(rune);
      const fill = new THREE.Mesh(discGeo, add(0xffd36a, 0.45)); fill.rotation.x = -Math.PI / 2; fill.position.y = 0.08; fill.scale.setScalar(0.001); g.add(fill);
      const edge = new THREE.Mesh(ringGeo, add(0x7ffcff, 0.7)); edge.rotation.x = -Math.PI / 2; edge.position.y = 0.09; edge.scale.setScalar(R.radio); g.add(edge);
      const beam = new THREE.Mesh(beamGeo, add(0x7ffcff, 0.2)); beam.position.y = 8; beam.scale.set(2, 1, 2); g.add(beam);
      g.position.set(x, 0, z); scene.add(g);
      ruins.push({ g, rune, fill, edge, beam, x, z, t: R.vida, prog: 0, woke: false });
      api.toast('Han aparecido ruinas antiguas. Sigue el haz de luz y excávalas.');
      return;
    }
  }
  function removeRuin(u) { scene.remove(u.g); ruins.splice(ruins.indexOf(u), 1); }
  function wake(u) {
    u.woke = true; const R = D.ruinas.guardianes, n = Math.min(R.max, Math.round(R.n + (G.wave || 0) * R.porAmenaza));
    const tipos = ['crawler', 'crawler', 'spitter', 'brute'];
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, d = rand(6, 9); api.spawnEnemy(tipos[k % tipos.length], u.x + Math.cos(a) * d, u.z + Math.sin(a) * d, { mode: 'aggro', delay: 0.4 + k * 0.1, rank: k === 0 && (G.wave || 0) >= 3 ? 'elite' : null }); }
    api.banner('Los guardianes despiertan', 'Quédate dentro del círculo de piedras hasta terminar de excavar', false, 2.2);
    api.ring(u.x, u.z, 9, 0xff3d68, 0.7);
  }

  /* ---------- pulsos de los sellos de maestría ---------- */
  const pulseT = {};
  function firePulse(p) {
    const col = hexNum(p.eje.color), base = ARS.baseDmg() * p.mult, c = p.clase;
    const near = api.targets(P.x, P.z, p.radio, p.n || 99);
    if (!near.length) return false;
    if (p.tipo === 'onda') {
      api.ring(P.x, P.z, p.radio, col, 0.5); api.ring(P.x, P.z, p.radio * 0.6, 0xffffff, 0.35); api.emit(P.x, 0.6, P.z, 30, [col, 0xffffff], { speed: 9, up: 2, life: 0.5, size: 0.2 });
      for (const t of near) ARS.hit(t, base, { c, kb: 9, ang: Math.atan2(t.z - P.z, t.x - P.x), item: true });
      G.shake = Math.max(G.shake || 0, 0.25);
    } else if (p.tipo === 'saetas') {
      for (const t of near) { api.zap([{ x: P.x, z: P.z }, { x: t.x, z: t.z }], col); ARS.hit(t, base, { c, crit: p.crit || 0, item: true }); api.emit(t.x, 1, t.z, 6, [col, 0xffffff], { speed: 4, up: 3, life: 0.35, size: 0.14 }); }
    } else if (p.tipo === 'cadena') {
      const pts = [{ x: P.x, z: P.z }], hitS = new Set(); let cur = { x: P.x, z: P.z };
      for (let k = 0; k < p.n; k++) {
        let best = null, bd = 1e9; for (const t of api.targets(cur.x, cur.z, k ? 7 : p.radio, 8)) { if (hitS.has(t)) continue; const d = Math.hypot(t.x - cur.x, t.z - cur.z); if (d < bd) { bd = d; best = t; } }
        if (!best) break; hitS.add(best); pts.push({ x: best.x, z: best.z }); cur = best;
        ARS.hit(best, base, { c, estado: p.estado, prob: 1, item: true });
      }
      api.zap(pts, col); api.zap(pts, 0xffffff);
    } else if (p.tipo === 'espiritus') {
      const pick = near.sort(() => Math.random() - 0.5).slice(0, p.n);
      for (const t of pick) {
        api.ring(t.x, t.z, p.area, col, 0.45); api.emit(t.x, 4, t.z, 14, [col, 0xffffff], { speed: 3, up: -6, life: 0.5, size: 0.2 });
        for (const o of api.targets(t.x, t.z, p.area, 12)) ARS.hit(o, base, { c, kb: 4, item: true });
      }
    }
    return true;
  }

  /* ---------- aura de la senda alrededor de Vela ---------- */
  const aura = new THREE.Mesh(ringGeo, add(0xffffff, 0.5)); aura.rotation.x = -Math.PI / 2; aura.position.y = 0.07; aura.visible = false; scene.add(aura);
  function paintAura() {
    const sd = senda(); aura.visible = sd.clases.length > 0 && !!P.antig;
    if (sd.clases.length) aura.material.color.setHex(hexNum(ARS.C.colores[sd.clases[0]]));
  }

  /* ---------- hazañas (una vez por partida) ---------- */
  function feat(h) {
    switch (h.tipo) {
      case 'bajas': return G.kills >= h.n; case 'nidos': return G.nestsKilled >= h.n; case 'racha': return (G.bestStreak || 0) >= h.n;
      case 'sinDanio': return (P.antig?.noHit || 0) >= h.n; case 'nivel': return P.level >= h.n; case 'tiempo': return G.time >= h.n;
      case 'ruinas': return (P.antig?.ruinas || 0) >= h.n; default: return false;
    }
  }

  /* ---------- bucle ---------- */
  function update(dt) {
    if (!P.antig) return;
    const A = P.antig, R = D.ruinas, fighting = G.phase !== 'build';
    // reliquias en el suelo
    for (const d of [...drops]) {
      d.t += dt; if (d.vy) { d.y += d.vy * dt; d.vy -= 16 * dt; if (d.y <= 0) { d.y = 0; d.vy = 0; } }
      d.gem.position.y = d.core.position.y = 0.9 + d.y + Math.sin(d.t * 2.6) * 0.15; d.gem.rotation.y = d.t * 1.8; d.core.rotation.y = -d.t * 2.4;
      d.beam.material.opacity = 0.22 + Math.sin(d.t * 3) * 0.08; d.rg.scale.setScalar(1.2 + Math.sin(d.t * 3) * 0.15);
      const dist = Math.hypot(P.x - d.x, P.z - d.z);
      if (dist < D.recoger.iman) { const s = Math.min(1, dt * 6); d.x += (P.x - d.x) * s; d.z += (P.z - d.z) * s; d.g.position.set(d.x, 0, d.z); }
      if (dist < D.recoger.radio) { scene.remove(d.g); drops.splice(drops.indexOf(d), 1); collect(d); }
    }
    if (aura.visible) { aura.position.x = P.x; aura.position.z = P.z; aura.scale.setScalar(1.1 + Math.sin(G.time * 3) * 0.08); aura.material.opacity = 0.35 + Math.min(0.35, total() / D.capacidad * 0.35); }
    if (!fighting) return;
    // ruinas
    ruinT -= dt; if (ruinT <= 0) { ruinT = R.intervalo; if (ruins.length < R.max) spawnRuin(); }
    for (const u of [...ruins]) {
      const inside = Math.hypot(P.x - u.x, P.z - u.z) < R.radio;
      u.edge.material.opacity = 0.5 + Math.sin(G.time * 4) * 0.2; u.beam.material.opacity = inside ? 0.35 : 0.18;
      if (inside) { if (!u.woke) wake(u); u.prog += dt / R.excavar; if (Math.random() < dt * 14) api.emit(u.x + rand(-1.5, 1.5), 0.3, u.z + rand(-1.5, 1.5), 2, [0xffd36a, 0x8a5a3a], { speed: 2, up: 4, life: 0.5, size: 0.14 }); }
      else if (!u.woke) { u.t -= dt; if (u.t <= 0) { removeRuin(u); continue; } }
      u.fill.scale.setScalar(Math.max(0.001, Math.min(1, u.prog)) * R.radio);
      if (u.prog >= 1) { removeRuin(u); A.ruinas = (A.ruinas || 0) + 1; api.sfx('nest'); drop(u.x, u.z, 'ruina'); api.banner('Ruinas excavadas', 'Algo antiguo despierta entre las piedras', true, 2); }
    }
    // pulsos
    for (const p of pulses()) { const k = p.eje.id; pulseT[k] = (pulseT[k] ?? p.cada) - dt; if (pulseT[k] <= 0) pulseT[k] = firePulse(p) ? p.cada : 0.5; }
    // sin recibir golpes
    if (P.hp < lastHp - 0.01) A.noHit = 0; else A.noHit = (A.noHit || 0) + dt; lastHp = P.hp;
    // hazañas
    hzT -= dt; if (hzT <= 0) {
      hzT = 0.5;
      for (const h of D.hazanas) if (!A.hz[h.id] && feat(h)) {
        A.hz[h.id] = true; const a = Math.random() * Math.PI * 2;
        drop(P.x + Math.cos(a) * 2.5, P.z + Math.sin(a) * 2.5, 'hazana', h.pesos ? pickRarity(h.pesos) : null);
        api.banner(`Hazaña: ${h.nombre}`, `${h.desc} · una reliquia antigua cae a tu lado`, true, 2.4);
      }
    }
  }
  function onKill(e) { if (!e.rank) return; const F = D.fuentes[e.rank]; if (F && Math.random() < F.prob) drop(e.x, e.z, e.rank); }
  function onNest(n) { const F = D.fuentes[n.boss ? 'colmena' : 'nido']; if (Math.random() < F.prob) drop(n.x + 1.5, n.z, n.boss ? 'colmena' : 'nido'); }
  function newRun() {
    clear(); if (!D.persistente) S = blank();
    P.antig = { hz: {}, ruinas: 0, noHit: 0 }; ruinT = D.ruinas.primera; lastHp = P.hp;
    for (const k in pulseT) delete pulseT[k];
    apply();
  }
  function clear() { for (const d of drops) scene.remove(d.g); drops = []; for (const u of [...ruins]) removeRuin(u); aura.visible = false; P.antig = null; }
  const marks = () => [...drops.map((d) => [d.x, d.z, 'relic']), ...ruins.map((u) => [u.x, u.z, 'ruin'])];

  /* ---------- sacrificio ---------- */
  /** Qué ofrece lo seleccionado: { af, nombre, icono, rareza, quitar() } */
  function offerOf(sel) {
    if (!sel) return null;
    if (sel.t === 'bolsa') { const d = BY[S.bolsa[sel.i]]; return d && { af: d.afinidad, def: d, quitar: () => S.bolsa.splice(sel.i, 1) }; }
    const L = P.loadout, O = D.ofrendaEquipo;
    if (sel.t === 'acc') { const a = L?.accessories[sel.i], d = a && ARS.ACC[a.id]; return d && { af: { [O.ejePorClase[d.clase]]: O.puntos[d.rareza] * (a.nivel || 1) }, def: d, equipo: true, quitar: () => { L.accessories.splice(sel.i, 1); ARS.recompute(); } }; }
    if (sel.t === 'set') { const d = L?.relic && ARS.REL[L.relic.id]; return d && { af: { [O.ejePorClase[d.clase]]: O.puntos[d.rareza] }, def: d, equipo: true, quitar: () => { L.relic = null; ARS.recompute(); } }; }
    return null;
  }
  function sacrifice(sel) {
    const o = offerOf(sel); if (!o) return null;
    const before = senda(), prevSellos = EJ.map((e) => sellosDe(e, S.ejes[e.id]).length), r = simulate(o.af);
    o.quitar(); S.ejes = r.ej; S.sacrificadas++; save(); apply();
    const after = senda(), nuevos = [];
    EJ.forEach((e, i) => { const l = sellosDe(e, S.ejes[e.id]); if (l.length > prevSellos[i]) nuevos.push(...l.slice(prevSellos[i]).map((s) => ({ eje: e, s }))); });
    api.sfx('nest'); chord((o.def.rareza || 0) + 2);
    if (G.state !== 'title') { api.ring(P.x, P.z, 6, 0xffd36a, 0.6); api.emit(P.x, 1, P.z, 40, [0xffd36a, 0xffffff, 0x7ffcff], { speed: 8, up: 8, life: 0.9, size: 0.2 }); }
    return { r, nuevos, before, after };
  }

  /* ---------- ventana del círculo ---------- */
  let root = null, sel = null, prevState = null, flash = null;
  const isOpen = () => !!root && !root.hidden;
  function open() {
    if (G.state !== 'play' && G.state !== 'title' && G.state !== 'choice') return;
    if (!root) { root = document.createElement('div'); root.id = 'circulo'; root.className = 'screen'; document.body.appendChild(root); }
    if (G.state === 'play') { prevState = 'play'; G.state = 'choice'; api.clearKeys(); }
    if (!sel || !offerOf(sel)) sel = S.bolsa.length ? { t: 'bolsa', i: S.bolsa.length - 1 } : null;
    render(); root.hidden = false; api.sfx('pickup');
  }
  function close() { if (!root) return; root.hidden = true; flash = null; if (G.state === 'choice' && prevState) { G.state = 'play'; prevState = null; } api.onClose?.(); }
  const R0 = 52, R1 = 196, CX = 230, CY = 230;
  const ang = (i) => (i / NE) * Math.PI * 2 - Math.PI / 2;
  const at = (i, v) => { const r = R0 + (R1 - R0) * (v / D.topeEje); return [CX + Math.cos(ang(i)) * r, CY + Math.sin(ang(i)) * r]; };
  function wheel(prev) {
    const ej = S.ejes, sd = senda(), sc = sd.clases.length ? ARS.C.colores[sd.clases[0]] : '#9aa3b5';
    const rings = [...new Set(EJ.flatMap((e) => e.sellos.map((s) => s.en)))].map((v) => `<circle cx="${CX}" cy="${CY}" r="${R0 + (R1 - R0) * (v / D.topeEje)}" class="cw-ring"/>`).join('');
    const poly = (o) => EJ.map((e, i) => at(i, o[e.id]).join(',')).join(' ');
    let s = `<svg viewBox="-24 -16 508 492" class="cw">${rings}<circle cx="${CX}" cy="${CY}" r="${R0}" class="cw-core" style="--sc:${sc}"/>`;
    s += `<polygon points="${poly(ej)}" class="cw-shape" style="--sc:${sc}"/>`;
    if (prev) s += `<polygon points="${poly(prev.ej)}" class="cw-ghost"/>`;
    EJ.forEach((e, i) => {
      const [x0, y0] = at(i, 0), [x1, y1] = at(i, D.topeEje), [xv, yv] = at(i, ej[e.id]);
      s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" class="cw-axis"/>`;
      s += `<line x1="${x0}" y1="${y0}" x2="${xv}" y2="${yv}" class="cw-fill" style="stroke:${e.color}"/>`;
      if (prev?.gained[e.id]) { const [xg, yg] = at(i, ej[e.id] + prev.gained[e.id]); s += `<line x1="${xv}" y1="${yv}" x2="${xg}" y2="${yg}" class="cw-gain" style="stroke:${e.color}"/>`; }
      if (prev?.lost[e.id]) { const [xl, yl] = at(i, ej[e.id] - prev.lost[e.id]); s += `<line x1="${xl}" y1="${yl}" x2="${xv}" y2="${yv}" class="cw-lose"/>`; }
      for (const sl of e.sellos) { const [sx, sy] = at(i, sl.en), on = ej[e.id] >= sl.en, will = prev && !on && prev.ej[e.id] >= sl.en; s += `<circle cx="${sx}" cy="${sy}" r="${on ? 6 : 5}" class="cw-seal${on ? ' on' : ''}${will ? ' will' : ''}" style="--ec:${e.color}"><title>${sl.nombre} (${sl.en}): ${sl.desc}</title></circle>`; }
      const [lx, ly] = [CX + Math.cos(ang(i)) * (R1 + 30), CY + Math.sin(ang(i)) * (R1 + 26)];
      s += `<g class="cw-lbl" transform="translate(${lx},${ly})"><image href="${ico(e.icono)}" x="-11" y="-24" width="22" height="22" style="filter:drop-shadow(0 0 3px ${e.color})"/><text y="11" style="fill:${e.color}">${e.nombre} ${ej[e.id]}</text></g>`;
    });
    s += `<text x="${CX}" y="${CY + 6}" class="cw-t1">${total()}<tspan class="cw-t2"> / ${D.capacidad}</tspan></text><text x="${CX}" y="${CY + 24}" class="cw-t2">runas</text></svg>`;
    return s;
  }
  function render() {
    const o = offerOf(sel), prev = o ? simulate(o.af) : null, inRun = G.state !== 'title' && P.loadout;
    const card = (d, i, t, extra = '') => `<button class="cb-item${sel && sel.t === t && sel.i === i ? ' on' : ''}" data-t="${t}" data-i="${i}" style="--rc:${rarCol(d.rareza)}" title="${d.nombre}"><img src="${ico(d.icono)}" alt=""><span><b>${d.nombre}</b><small>${t === 'bolsa' ? afTxt(d.afinidad) : extra}</small></span></button>`;
    const bag = S.bolsa.map((id, i) => card(BY[id], i, 'bolsa')).join('') || '<p class="cb-empty">Tu bolsa está vacía. Las reliquias antiguas caen de élites, jefes y nidos, salen de las ruinas y se ganan con hazañas.</p>';
    const O = D.ofrendaEquipo, L = P.loadout;
    const gear = inRun ? [...(L.relic && ARS.REL[L.relic.id] ? [card(ARS.REL[L.relic.id], 0, 'set', `Reliquia de set · +${O.puntos[ARS.REL[L.relic.id].rareza]} ${EJE[O.ejePorClase[ARS.REL[L.relic.id].clase]].nombre}`)] : []),
      ...L.accessories.map((a, i) => { const d = ARS.ACC[a.id]; return d ? card(d, i, 'acc', `Accesorio · +${O.puntos[d.rareza] * (a.nivel || 1)} ${EJE[O.ejePorClase[d.clase]].nombre}`) : ''; })].join('') : '';
    let det = '<div class="cd-empty"><p>Elige una reliquia de tu bolsa para ver qué despierta en el círculo.</p></div>';
    if (o) {
      const after = senda(prev.ej), now = senda(), unlock = EJ.flatMap((e) => e.sellos.filter((s) => S.ejes[e.id] < s.en && prev.ej[e.id] >= s.en).map((s) => `<li style="--ec:${e.color}"><b>${s.nombre}</b> · ${s.desc}</li>`)).join('');
      const lose = EJ.flatMap((e) => e.sellos.filter((s) => S.ejes[e.id] >= s.en && prev.ej[e.id] < s.en).map((s) => `<li class="lose"><b>${s.nombre}</b> se apagará</li>`)).join('');
      det = `<div class="cd-head" style="--rc:${rarCol(o.def.rareza)}"><img src="${ico(o.def.icono)}" alt=""><div><small>${rarName(o.def.rareza)}${o.equipo ? ' · equipo' : ''}</small><h3>${o.def.nombre}</h3></div></div>
        ${o.def.lore ? `<p class="cd-lore">«${o.def.lore}»</p>` : ''}
        <div class="cd-chips">${Object.entries(prev.gained).map(([k, v]) => `<span style="--ec:${EJE[k].color}">+${v} ${EJE[k].nombre}</span>`).join('')}${Object.entries(prev.lost).map(([k, v]) => `<span class="lose">−${v} ${EJE[k].nombre}</span>`).join('')}${!Object.keys(prev.gained).length ? '<span class="lose">Ese eje ya está al máximo</span>' : ''}</div>
        ${Object.keys(prev.lost).length ? `<p class="cd-warn">El círculo está lleno (${D.capacidad}): lo nuevo empuja al eje opuesto.</p>` : ''}
        ${unlock || lose ? `<ul class="cd-seals">${unlock}${lose}</ul>` : ''}
        ${after.titulo !== now.titulo ? `<p class="cd-senda">Senda: <s>${now.titulo}</s> → <b>${after.titulo}</b></p>` : ''}
        ${o.equipo ? '<p class="cd-warn">Perderás este objeto de tu equipo.</p>' : ''}
        <div class="cd-btns"><button class="of-btn primary" id="cb-sac" ${Object.keys(prev.gained).length ? '' : 'disabled'}>Sacrificar <kbd>E</kbd></button>${sel.t === 'bolsa' ? '<button class="of-btn" id="cb-drop">Soltar</button>' : ''}</div>`;
    }
    const seals = EJ.map((e) => `<div class="cs-col" style="--ec:${e.color}"><h4><img src="${ico(e.icono)}" alt="">${e.nombre}<small>${e.desc}</small></h4>${e.sellos.map((s) => `<p class="${S.ejes[e.id] >= s.en ? 'on' : ''}"><i>${s.en}</i><b>${s.nombre}</b><span>${s.desc}</span></p>`).join('')}</div>`).join('');
    const sd = senda();
    root.innerHTML = `<div class="cb-box"><header><h2>Círculo antiguo</h2><p>Sacrifica reliquias para despertar los ejes del círculo. El eje de clase más fuerte decide la <b>senda</b> de Vela: su título, +daño para esa clase y el arma con la que empieza cada partida. ${D.persistente ? 'El círculo se guarda entre partidas.' : ''}</p></header>
      ${flash ? `<div class="cb-flash">${flash}</div>` : ''}
      <div class="cb-main"><aside class="cb-bag"><h4>Bolsa <small>${S.bolsa.length}</small></h4>${bag}${gear ? `<h4>Ofrendas de equipo</h4>${gear}` : ''}</aside>
      <div class="cb-wheel">${wheel(prev)}<p class="cb-senda">Senda actual: <b style="color:${sd.clases.length ? ARS.C.colores[sd.clases[0]] : '#c8c8d0'}">${sd.titulo}</b>${sd.clases.length ? ` · +${Math.round((sd.clases.length > 1 ? D.senda.bonoDual : D.senda.bono) * 100)}% daño ${sd.clases.map((c) => ARS.C.nombres[c].toLowerCase()).join(' y ')}` : ` · necesitas ${D.senda.minimo} en un eje de clase`}</p></div>
      <aside class="cb-det">${det}</aside></div>
      <details class="cb-seals"><summary>Sellos de cada eje</summary><div class="cs-grid">${seals}</div></details>
      <div class="of-actions"><button class="of-btn" id="cb-close">Volver <kbd>V</kbd></button></div></div>`;
    root.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { sel = { t: b.dataset.t, i: +b.dataset.i }; flash = null; render(); }));
    root.querySelector('#cb-sac')?.addEventListener('click', doSacrifice);
    root.querySelector('#cb-drop')?.addEventListener('click', () => { if (sel?.t !== 'bolsa') return; const d = BY[S.bolsa[sel.i]]; S.bolsa.splice(sel.i, 1); save(); flash = `${d.nombre} se convierte en polvo`; sel = S.bolsa.length ? { t: 'bolsa', i: Math.min(sel.i, S.bolsa.length - 1) } : null; api.onChange?.(); render(); });
    root.querySelector('#cb-close').onclick = close;
  }
  function doSacrifice() {
    const o = offerOf(sel); if (!o || !Object.keys(simulate(o.af).gained).length) return;
    const res = sacrifice(sel); if (!res) return;
    const parts = [`<b>${o.def.nombre}</b> arde en el círculo`];
    for (const n of res.nuevos) parts.push(`Sello despertado: <b style="color:${n.eje.color}">${n.s.nombre}</b>`);
    if (res.after.titulo !== res.before.titulo) { parts.push(`Nueva senda: <b>${res.after.titulo}</b>`); if (G.state !== 'title') api.banner(res.after.titulo, 'Vela sigue una nueva senda', true, 2.4); }
    flash = parts.join(' · ');
    sel = S.bolsa.length ? { t: 'bolsa', i: Math.min(sel.t === 'bolsa' ? sel.i : 0, S.bolsa.length - 1) } : null;
    api.onChange?.(); render();
    root.querySelector('.cw-shape')?.classList.add('pulse');
  }
  function key(e) {
    if (e.code === 'KeyV' || e.code === 'Escape') { close(); e.preventDefault(); return true; }
    if (e.code === 'KeyE') { doSacrifice(); e.preventDefault(); return true; }
    const n = /^Digit([1-9])$/.exec(e.code); if (n && S.bolsa[+n[1] - 1]) { sel = { t: 'bolsa', i: +n[1] - 1 }; flash = null; render(); }
    return true;
  }

  const ANT = { D, BY, EJ, drop, update, onKill, onNest, newRun, clear, marks, open, close, isOpen, key, senda: () => senda(), startWeapon, mods: () => mods(), state: () => S, bag: () => S.bolsa.length, total: () => total(), simulate, sacrifice,
    count: () => S.bolsa.length,
    /** Quita n reliquias de la bolsa (las más comunes primero) y devuelve cuántas quitó. */
    take: (n) => { let k = 0; while (k < n && S.bolsa.length) { let j = 0; S.bolsa.forEach((id, i) => { if (BY[id].rareza < BY[S.bolsa[j]].rareza) j = i; }); S.bolsa.splice(j, 1); k++; } save(); api.onBag?.(S.bolsa.length); return k; },
    give: (id) => { const d = BY[id] || pickRelic(+id || 0); S.bolsa.push(d.id); save(); api.onBag?.(S.bolsa.length); return d.id; }, reset: () => { S = blank(); save(); apply(); } };
  window.ANTIGUAS = ANT;
  return ANT;
}
