/* Bestiario: especies nuevas del enjambre con su cuerpo low-poly, su forma de moverse y sus ataques,
   más los afijos de élite (estilo Diablo) que se suman a cualquier enemigo con rango (élite, jefe, alfa).
   Todo número vive en data/enemigos.json. Cada ataque es un objeto de datos { tipo, alcance, cd, aviso, danio, ... }
   que ejecuta el motor de este archivo, así cualquier enemigo (también los jefes) puede usar cualquier ataque: BEST.cast().
   Regla de diseño: todo golpe fuerte se avisa antes (marca en el suelo, franja, brillo) y se puede esquivar. */
import { DATA } from './data.js';

export function createBestiary(api) {
  const { THREE, scene, P, G } = api;
  const D = DATA.enemigos, EF = D.efectos;
  const SP = Object.fromEntries(D.especies.map((s) => [s.id, s]));
  const AF = Object.fromEntries(D.afijos.lista.map((a) => [a.id, a]));
  const TAU = Math.PI * 2, hyp = Math.hypot, rand = (a, b) => a + Math.random() * (b - a), hex = (v) => Number(v);
  const deg = (v) => (v * Math.PI) / 180, lerp = (a, b, t) => a + (b - a) * t;
  const angTo = (ax, az, bx, bz) => Math.atan2(bz - az, bx - ax);
  const isSpecies = (t) => !!SP[t];

  /* ================= stats para EDEF ================= */
  function edefs() {
    const o = {};
    for (const s of D.especies) { const st = s.stats; o[s.id] = { hp: st.vida, spd: st.vel, r: st.radio, dmg: st.danio, core: st.nucleo, xp: st.xp, color: hex(s.cuerpo.color) }; }
    return o;
  }

  /* ================= cuerpos low-poly ================= */
  const GEO = {
    ico: new THREE.IcosahedronGeometry(0.5, 0), ico1: new THREE.IcosahedronGeometry(0.5, 1), oct: new THREE.OctahedronGeometry(0.5, 0),
    dod: new THREE.DodecahedronGeometry(0.5, 0), box: new THREE.BoxGeometry(1, 1, 1), cone: new THREE.ConeGeometry(0.5, 1, 5).translate(0, 0.5, 0),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0), dome: new THREE.SphereGeometry(0.5, 8, 4, 0, TAU, 0, Math.PI / 2),
    torus: new THREE.TorusGeometry(0.5, 0.06, 4, 16), leg: new THREE.BoxGeometry(0.07, 0.07, 0.55), eye: new THREE.BoxGeometry(0.09, 0.07, 0.05),
    wing: new THREE.PlaneGeometry(0.7, 0.28).translate(0.35, 0, 0),
  };
  const glowMats = {};
  const glowMat = (c, op = 1) => glowMats[c + ':' + op] || (glowMats[c + ':' + op] = new THREE.MeshBasicMaterial({ color: c, transparent: op < 1, opacity: op, depthWrite: op >= 1 }));
  function mesh(geo, mat, x, y, z, sx = 1, sy = sx, sz = sx) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; }

  function build(type) {
    const s = SP[type], C = s.cuerpo, g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const mat = new THREE.MeshLambertMaterial({ color: hex(C.color), flatShading: true, emissive: 0x000000 });
    const glow = glowMat(hex(C.brillo)), legs = [], anim = [];
    const add = (m, kind) => { body.add(m); if (kind) anim.push([m, kind, anim.length, m.rotation.x, m.rotation.z, m.position.y, m.scale.x, m.scale.y, m.scale.z]); return m; };
    const eyes = (y, z, w = 0.13, sc = 1) => { add(mesh(GEO.eye, glow, -w, y, z, sc)); add(mesh(GEO.eye, glow, w, y, z, sc)); };
    let hover = 0;
    switch (C.forma) {
      case 'insecto': {
        add(mesh(GEO.ico, mat, 0, 0.42, 0, 0.9, 0.55, 1.15));
        add(mesh(GEO.ico, mat, 0, 0.5, 0.5, 0.5, 0.42, 0.45));
        const n = C.patas || 6;
        for (let k = 0; k < n; k++) { const side = k % 2 ? 1 : -1, row = Math.floor(k / 2), l = mesh(GEO.leg, mat, side * 0.38, 0.22, 0.25 - row * 0.25, 1, 1, C.patasLargas && row === Math.floor((n - 1) / 2) ? 1.9 : 1); l.rotation.y = Math.PI / 2; if (C.patasLargas && row === Math.floor((n - 1) / 2)) { l.rotation.z = side * 0.6; l.position.y = 0.45; } add(l, 'pata'); legs.push(l); }
        const m1 = mesh(GEO.cone, glow, -0.1, 0.42, 0.7, 0.12, 0.35, 0.12); m1.rotation.x = Math.PI / 2; m1.rotation.z = 0.4; add(m1);
        const m2 = m1.clone(); m2.position.x = 0.1; m2.rotation.z = -0.4; add(m2);
        eyes(0.58, 0.68, 0.12); break;
      }
      case 'orbe': {
        add(mesh(GEO.ico1, mat, 0, 0.75, 0, 1.3), 'latido');
        for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; add(mesh(GEO.ico, glow, Math.cos(a) * 0.55, 0.8 + Math.sin(k * 2) * 0.2, Math.sin(a) * 0.55, 0.2)); }
        add(mesh(GEO.cone, glow, 0, 1.35, 0, 0.12, 0.4, 0.12), 'mecha');
        for (let k = 0; k < 3; k++) { const l = mesh(GEO.leg, mat, Math.cos(k * 2.1) * 0.35, 0.15, Math.sin(k * 2.1) * 0.35); l.rotation.x = Math.PI / 2; add(l, 'pata'); }
        break;
      }
      case 'babosa': {
        add(mesh(GEO.ico1, mat, 0, 0.3, 0, 1.1, 0.5, 1.9), 'ondula');
        for (const x of [-0.18, 0.18]) { add(mesh(GEO.cyl, mat, x, 0.45, 0.75, 0.06, 0.5, 0.06), 'antena'); add(mesh(GEO.ico, glow, x, 0.98, 0.75, 0.14)); }
        add(mesh(GEO.ico, glow, 0, 0.55, -0.2, 0.35, 0.18, 0.7));
        break;
      }
      case 'gelatina': {
        mat.transparent = true; mat.opacity = 0.82;
        add(mesh(GEO.ico1, mat, 0, 0.6, 0, 1.4, 1.15, 1.4), 'latido');
        add(mesh(GEO.ico, glow, 0, 0.6, 0, 0.5));
        eyes(0.85, 0.55, 0.2, 1.4); break;
      }
      case 'arana': {
        add(mesh(GEO.ico, mat, 0, 0.45, 0.15, 0.6, 0.45, 0.6));
        add(mesh(GEO.ico1, mat, 0, 0.6, -0.45, 0.95, 0.8, 1.05));
        add(mesh(GEO.ico, glow, 0, 0.88, -0.5, 0.3, 0.12, 0.4));
        for (let k = 0; k < 8; k++) { const side = k % 2 ? 1 : -1, row = Math.floor(k / 2), l = mesh(GEO.leg, mat, side * 0.45, 0.32, 0.35 - row * 0.2, 1, 1, 1.7); l.rotation.y = Math.PI / 2 + side * (row - 1.5) * 0.35; l.rotation.z = side * 0.5; add(l, 'pata'); legs.push(l); }
        for (let k = 0; k < 4; k++) add(mesh(GEO.eye, glow, (k - 1.5) * 0.08, 0.55 + (k % 2) * 0.06, 0.43, 0.8));
        break;
      }
      case 'hongo': {
        add(mesh(GEO.cyl, mat, 0, 0, 0, 0.55, 0.9, 0.55));
        add(mesh(GEO.dome, mat, 0, 0.85, 0, 2.1, 1.3, 2.1), 'latido');
        for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; add(mesh(GEO.ico, glow, Math.cos(a) * 0.62, 1.05 + (k % 2) * 0.12, Math.sin(a) * 0.62, 0.16)); }
        eyes(0.6, 0.27, 0.11); break;
      }
      case 'erizo': {
        add(mesh(GEO.dod, mat, 0, 0.6, 0, 1.4, 1.15, 1.4), 'latido');
        for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU * 2, up = k < 7 ? 0.3 : 0.85, sp = new THREE.Mesh(api.spikeGeo, api.spikeMat); sp.position.set(Math.cos(a) * 0.55, 0.45 + up * 0.5, Math.sin(a) * 0.55); sp.rotation.set(Math.sin(a) * (1.4 - up), 0, -Math.cos(a) * (1.4 - up)); sp.scale.set(1.2, 1.4, 1.2); add(sp); }
        eyes(0.65, 0.68, 0.15); break;
      }
      case 'volador': {
        hover = 1.3;
        add(mesh(GEO.ico, mat, 0, 0, 0.15, 0.5, 0.45, 0.7));
        add(mesh(GEO.ico1, mat, 0, -0.05, -0.45, 0.6, 0.55, 0.85));
        for (let k = 0; k < 3; k++) add(mesh(GEO.box, glow, 0, -0.05, -0.28 - k * 0.2, 0.5, 0.42, 0.06));
        const st = mesh(GEO.cone, glow, 0, -0.1, -0.85, 0.1, 0.4, 0.1); st.rotation.x = -Math.PI / 2; add(st);
        const wm = glowMat(hex(C.brillo), 0.45);
        for (const side of [-1, 1]) { const w = mesh(GEO.wing, wm, side * 0.15, 0.2, 0, side, 1, 1); w.rotation.x = -Math.PI / 2; add(w, 'ala'); }
        eyes(0.05, 0.45, 0.12); break;
      }
      case 'espectro': {
        mat.transparent = true; mat.opacity = 0.75; hover = 0.25;
        const cl = mesh(GEO.cone, mat, 0, 0, 0, 1.1, 1.6, 1.1); cl.rotation.x = Math.PI; cl.position.y = 1.6; add(cl);
        add(mesh(GEO.ico1, mat, 0, 1.75, 0, 0.75));
        for (const side of [-1, 1]) { const a = mesh(GEO.cone, mat, side * 0.55, 1.2, 0.2, 0.15, 0.8, 0.15); a.rotation.z = side * 2.4; add(a, 'brazo'); }
        eyes(1.8, 0.33, 0.12, 1.3); break;
      }
      case 'ojo': {
        hover = 1.1;
        add(mesh(GEO.ico1, mat, 0, 0.5, 0, 1.3), 'latido');
        add(mesh(new THREE.CircleGeometry(0.32, 10), glow, 0, 0.5, 0.64));
        add(mesh(new THREE.CircleGeometry(0.13, 8), glowMat(0x050508), 0, 0.5, 0.66));
        for (let k = 0; k < 5; k++) { const t = mesh(GEO.cyl, mat, Math.cos(k * 1.3) * 0.3, -0.2, -0.2 + Math.sin(k * 1.3) * 0.2, 0.06, 0.6, 0.06); t.rotation.x = Math.PI; t.position.y = 0.2; add(t, 'tent'); }
        if (C.anillos) for (let k = 0; k < 2; k++) { const r = mesh(GEO.torus, glow, 0, 0.5, 0, 1.5 + k * 0.35); r.rotation.x = Math.PI / 2 + k * 0.6; add(r, 'giro'); }
        break;
      }
      case 'torre': {
        add(mesh(GEO.oct, mat, 0, 1.0, 0, 0.95, 1.9, 0.95));
        add(mesh(GEO.ico1, glow, 0, 1.75, -0.1, 0.55), 'latido');
        for (let k = 0; k < 3; k++) { const t = mesh(GEO.leg, mat, Math.cos(k * 2.1) * 0.3, 0.25, Math.sin(k * 2.1) * 0.3, 1, 1, 1.2); t.rotation.x = Math.PI / 2; add(t, 'pata'); }
        for (const side of [-1, 1]) { const a = mesh(GEO.cone, mat, side * 0.5, 1.15, 0.1, 0.12, 0.7, 0.12); a.rotation.z = side * 2.2; add(a, 'brazo'); }
        add(mesh(GEO.eye, glow, 0, 1.15, 0.45, 1.6)); break;
      }
      case 'mantis': {
        add(mesh(GEO.ico, mat, 0, 0.55, -0.2, 0.5, 0.5, 0.9));
        const th = mesh(GEO.cyl, mat, 0, 0.7, 0.1, 0.22, 0.85, 0.22); th.rotation.x = 0.35; add(th);
        add(mesh(GEO.ico, mat, 0, 1.55, 0.4, 0.45, 0.38, 0.4));
        for (const side of [-1, 1]) { const a = mesh(GEO.box, glow, side * 0.3, 1.15, 0.6, 0.06, 0.7, 0.12); a.rotation.x = -0.9; add(a, 'brazo'); }
        for (let k = 0; k < 4; k++) { const side = k % 2 ? 1 : -1, l = mesh(GEO.leg, mat, side * 0.32, 0.25, -0.1 - Math.floor(k / 2) * 0.3, 1, 1, 1.3); l.rotation.y = Math.PI / 2; add(l, 'pata'); legs.push(l); }
        eyes(1.62, 0.72, 0.13); break;
      }
      case 'escarabajo': {
        add(mesh(GEO.dome, mat, 0, 0.3, -0.05, 1.7, 1.3, 2.0));
        add(mesh(GEO.box, glow, 0, 0.55, -0.05, 0.05, 0.6, 1.7));
        const h = mesh(GEO.cone, mat, 0, 0.45, 0.85, 0.3, 0.9, 0.3); h.rotation.x = Math.PI / 2 - 0.5; add(h);
        for (let k = 0; k < 6; k++) { const side = k % 2 ? 1 : -1, row = Math.floor(k / 2), l = mesh(GEO.leg, mat, side * 0.75, 0.18, 0.45 - row * 0.45, 1.4, 1.4, 1.2); l.rotation.y = Math.PI / 2; add(l, 'pata'); legs.push(l); }
        eyes(0.5, 0.92, 0.2, 1.2); break;
      }
      case 'gusano': {
        const n = C.segmentos || 5;
        for (let k = 0; k < n; k++) add(mesh(GEO.ico1, mat, 0, 0.45, 0.6 - k * 0.48, 0.95 - k * 0.08), 'seg');
        add(mesh(new THREE.CircleGeometry(0.3, 8), glow, 0, 0.45, 0.85));
        for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU, sp = mesh(GEO.cone, glow, Math.cos(a) * 0.3, 0.45 + Math.sin(a) * 0.3, 0.85, 0.06, 0.3, 0.06); sp.rotation.x = Math.PI / 2; add(sp); }
        break;
      }
      case 'planta': {
        add(mesh(GEO.cyl, mat, 0, 0, 0, 0.3, 1.2, 0.3), 'ondula');
        for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU, l = mesh(GEO.box, mat, Math.cos(a) * 0.4, 0.2, Math.sin(a) * 0.4, 0.5, 0.05, 0.25); l.rotation.y = -a; l.rotation.z = 0.4; add(l); }
        add(mesh(GEO.ico1, glow, 0, 1.35, 0, 0.6), 'latido');
        for (let k = 0; k < 4; k++) { const sp = new THREE.Mesh(api.spikeGeo, api.spikeMat); sp.position.set(Math.cos(k * 1.6) * 0.25, 1.4, Math.sin(k * 1.6) * 0.25); sp.rotation.set(Math.sin(k * 1.6) * 0.8, 0, -Math.cos(k * 1.6) * 0.8); add(sp); }
        break;
      }
      case 'coloso': {
        add(mesh(GEO.dod, mat, 0, 1.05, 0, 2.1, 1.9, 1.8));
        for (const side of [-1, 1]) { add(mesh(GEO.box, mat, side * 1.05, 0.75, 0.2, 0.36, 1.0, 0.36), 'brazo'); add(mesh(GEO.ico, glow, side * 1.05, 0.2, 0.25, 0.35)); }
        for (let k = 0; k < 6; k++) { const sp = new THREE.Mesh(api.spikeGeo, api.spikeMat); sp.scale.set(1.5, 1 + (k % 3) * 0.3, 1.5); sp.position.set((k % 3 - 1) * 0.45, 1.75, -0.2 - Math.floor(k / 3) * 0.4); sp.rotation.set(-0.5, 0, (k % 3 - 1) * 0.3); add(sp); }
        add(mesh(GEO.box, glow, 0, 0.95, 0.88, 0.7, 0.12, 0.05));
        eyes(1.3, 0.86, 0.26, 1.7); break;
      }
      case 'colmena': {
        for (let k = 0; k < 3; k++) add(mesh(GEO.cyl, mat, 0, k * 0.45, 0, 1.3 - k * 0.25, 0.45, 1.3 - k * 0.25));
        for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; add(mesh(GEO.ico, glow, Math.cos(a) * 0.55, 0.3 + (k % 2) * 0.45, Math.sin(a) * 0.55, 0.18), 'latido'); }
        for (let k = 0; k < 3; k++) { const l = mesh(GEO.leg, mat, Math.cos(k * 2.1) * 0.5, 0.1, Math.sin(k * 2.1) * 0.5, 1.4); l.rotation.y = k * 2.1; add(l, 'pata'); }
        break;
      }
      case 'medusa': {
        hover = 0.9; mat.transparent = true; mat.opacity = 0.85;
        add(mesh(GEO.dome, mat, 0, 0.6, 0, 1.7, 1.3, 1.7), 'latido');
        add(mesh(GEO.ico1, glow, 0, 0.75, 0, 0.6));
        for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU, t = mesh(GEO.cyl, glowMat(hex(C.brillo), 0.6), Math.cos(a) * 0.55, 0.6, Math.sin(a) * 0.55, 0.06, 1.1, 0.06); t.rotation.x = Math.PI; add(t, 'tent'); }
        break;
      }
      case 'cristal': {
        mat.emissive.setHex(0x0a2a30);
        const cr = [[0, 0, 0, 0.55, 2.2], [0.45, 0.2, 0.6, 0.35, 1.5], [-0.45, 0.1, -0.5, 0.35, 1.6], [0.35, -0.4, -0.7, 0.3, 1.2], [-0.4, -0.3, 0.7, 0.3, 1.3]];
        for (const [x, z, tilt, w, h] of cr) { const c = mesh(GEO.oct, mat, x, h * 0.5, z, w, h, w); c.rotation.z = tilt * 0.4; c.rotation.x = -tilt * 0.3; add(c); }
        add(mesh(GEO.ico, glow, 0, 0.9, 0, 0.45), 'latido');
        break;
      }
      case 'totem': {
        for (let k = 0; k < 3; k++) add(mesh(GEO.box, mat, 0, 0.35 + k * 0.6, 0, 0.95 - k * 0.12, 0.55, 0.95 - k * 0.12));
        for (let k = 0; k < 3; k++) add(mesh(GEO.box, glow, 0, 0.35 + k * 0.6, 0.48 - k * 0.06, 0.5, 0.1, 0.05));
        add(mesh(GEO.oct, glow, 0, 2.2, 0, 0.6), 'giro');
        for (let k = 0; k < 4; k++) { const r = new THREE.Mesh(api.spikeGeo, api.spikeMat); const a = (k / 4) * TAU + 0.78; r.position.set(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6); r.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); r.scale.set(1.3, 1.1, 1.3); add(r); }
        break;
      }
      default: add(mesh(GEO.ico, mat, 0, 0.5, 0, 1));
    }
    body.scale.setScalar(C.escala || 1);
    api.shadowAll(g);
    return { g, body, mat, legs, anim, hover: hover * (C.escala || 1), baseOp: mat.opacity };
  }

  /* ================= marcas, charcos y efectos en el mundo ================= */
  const TG = D.telegrafia, teleColor = hex(TG.color);
  const fillGeo = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), edgeGeo = new THREE.RingGeometry(0.92, 1, 32).rotateX(-Math.PI / 2);
  const stripGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(-Math.PI / 2);
  const waveGeo = new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2);
  const addMats = {};
  const addMat = (c, op) => { const k = c + ':' + op; return addMats[k] || (addMats[k] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); };
  const pulseMat = addMat(teleColor, TG.opacidad), edgeMat = addMat(teleColor, 0.75);
  const fx = [];     // marcas, ondas, charcos, rayos, lazos, relámpagos, saltos de tierra
  const shots = [];  // proyectiles enemigos del bestiario
  const timers = []; // acciones retrasadas (líneas de púas, tormentas, ráfagas)
  const later = (t, fn) => timers.push({ t, fn });
  function addFx(o, ...meshes) { for (const m of meshes) scene.add(m); o.meshes = meshes; fx.push(o); return o; }
  function killFx(o) { for (const m of o.meshes) scene.remove(m); o.dead = true; }

  /** Círculo rojo que se llena; al llenarse llama a fin(). */
  function marker(x, z, r, dur, fin, color = teleColor, follow = null) {
    const fill = mesh(fillGeo, color === teleColor ? pulseMat : addMat(color, TG.opacidad), x, 0.13, z, 0.01);
    const edge = mesh(edgeGeo, color === teleColor ? edgeMat : addMat(color, 0.75), x, 0.14, z, r);
    return addFx({ k: 'marca', x, z, r, t: 0, dur, fin, follow, fill, edge }, fill, edge);
  }
  function strip(x, z, ang, len, w, color = teleColor) {
    const m = mesh(stripGeo, color === teleColor ? pulseMat : addMat(color, TG.opacidad), x, 0.15, z, w, 1, len);
    m.rotation.y = Math.atan2(-Math.cos(ang), -Math.sin(ang));
    return addFx({ k: 'franja', t: 0, dur: 99, m }, m);
  }
  function setStrip(o, x, z, ang) { o.m.position.set(x, 0.15, z); o.m.rotation.y = Math.atan2(-Math.cos(ang), -Math.sin(ang)); }
  function pool(x, z, p, srcDmg) {
    const c = hex(p.color || '0x6aff3a'), m = mesh(fillGeo, addMat(c, 0.17), x, 0.11 + Math.random() * 0.01, z, p.radio);
    return addFx({ k: 'charco', x, z, r: p.radio, t: 0, dur: p.dur, dps: p.dps * srcDmg, ef: p.efecto, tick: 0, m }, m);
  }
  function wave(e, w) {
    const m = mesh(waveGeo, addMat(hex(w.color || '0xff4a6a'), 0.7), e.x, 0.2, e.z, e.r);
    return addFx({ k: 'onda', x: e.x, z: e.z, r: e.r, vel: w.vel, max: w.radioMax, grosor: w.grosor, dmg: e.dmg * w.danio, hit: false, src: e, m }, m);
  }
  function bolt(x, z, color) { // relámpago o pincho: columna brillante que dura un instante
    const m = mesh(GEO.box, addMat(color, 0.9), x, 4, z, 0.25, 8, 0.25);
    addFx({ k: 'chispa', t: 0, dur: 0.25, m }, m);
  }
  function spikeUp(x, z, r, color) {
    const ms = []; for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(api.spikeGeo, api.spikeMat); s.position.set(x + rand(-r, r) * 0.4, 0, z + rand(-r, r) * 0.4); s.scale.set(1.6, 0.1, 1.6); s.rotation.set(rand(-0.3, 0.3), 0, rand(-0.3, 0.3)); ms.push(s); }
    addFx({ k: 'pincho', t: 0, dur: 0.6, h: 1.6 + r, list: ms }, ...ms);
    api.emit(x, 0.3, z, 4, [color, 0x2a1233], { speed: 2.5, up: 4, life: 0.4 });
  }

  /* ================= daño al jugador y estados ================= */
  const PS = { ef: {}, tick: 0, pull: null, label: {} };
  function applyEffect(id, srcDmg = 1) {
    const d = EF[id]; if (!d) return;
    const cur = PS.ef[id];
    PS.ef[id] = { t: Math.max(cur?.t || 0, d.dur), mul: d.mul, dps: (d.dps || 0) * srcDmg };
    if (!cur || cur.t <= 0) api.dmgNum(P.x, 2.9, P.z, d.nombre, 'corr');
  }
  const canHit = () => G.state === 'play' && !(P.iframe > 0) && !(P.dashT > 0);
  function hitPlayer(e, dmg, efecto) {
    if (!canHit()) return false;
    const hp = P.hp; api.hurtPlayer(dmg, 'hit');
    const done = Math.max(0, hp - P.hp);
    if (efecto) applyEffect(efecto, e ? e.dmg : dmg);
    if (e && e.bs && e.bs.pas.vampiro && done > 0) { e.hp = Math.min(e.maxHp, e.hp + done * e.bs.pas.vampiro); api.emit(e.x, 1.2, e.z, 5, [0xff2a4a], { speed: 1.5, up: 2, life: 0.4 }); }
    return true;
  }
  /** Daño en área: jugador (si no esquiva), núcleos y estructuras opcionalmente. */
  function aoe(x, z, r, dmg, o = {}) {
    if (hyp(P.x - x, P.z - z) < r + 0.3) hitPlayer(o.e, dmg, o.efecto);
    if (o.nucleos) for (const c of api.cores()) if (hyp(c.x - x, c.z - z) < r + c.r) api.hurtCore(c, dmg * (o.nucleoMul || 1));
    if (o.edificios) for (const b of api.buildings()) if (hyp(b.x - x, b.z - z) < r + (b.rad || 1)) api.damageBuilding(b, dmg);
  }
  function playerSpeed() {
    let m = 1; for (const id in PS.ef) { const s = PS.ef[id]; if (s.t > 0 && s.mul) m = Math.min(m, s.mul); }
    return m;
  }
  function updatePlayerFx(dt) {
    PS.tick -= dt; const dot = PS.tick <= 0; if (dot) PS.tick = 0.5;
    for (const id in PS.ef) {
      const s = PS.ef[id]; if (s.t <= 0) continue; s.t -= dt;
      if (dot && s.dps > 0 && G.state === 'play') api.hurtPlayer(s.dps * 0.5, 'veneno');
      if (Math.random() < dt * 10) api.emit(P.x + rand(-0.4, 0.4), rand(0.3, 1.6), P.z + rand(-0.4, 0.4), 1, [Number('0x' + EF[id].color.slice(1))], { speed: 0.5, up: 1.2, life: 0.5, size: 0.14 });
    }
    if (PS.pull) {
      const p = PS.pull; p.t -= dt;
      const dx = p.x - P.x, dz = p.z - P.z, d = hyp(dx, dz);
      if (p.t <= 0 || d < 1.6) PS.pull = null;
      else { const st = Math.min(d - 1.5, p.v * dt); api.pushPlayer((dx / d) * st, (dz / d) * st); }
    }
  }

  /* ================= proyectiles ================= */
  const SHOT_GEO = {
    bola: new THREE.IcosahedronGeometry(0.2, 0), aguja: new THREE.ConeGeometry(0.07, 0.55, 4).rotateX(Math.PI / 2), espina: new THREE.ConeGeometry(0.1, 0.5, 4).rotateX(Math.PI / 2),
    cuchilla: new THREE.TorusGeometry(0.3, 0.06, 3, 10, Math.PI * 1.2).rotateX(Math.PI / 2), misil: new THREE.ConeGeometry(0.16, 0.6, 5).rotateX(Math.PI / 2),
    tela: new THREE.TorusGeometry(0.25, 0.05, 3, 8).rotateX(Math.PI / 2), gancho: new THREE.TorusGeometry(0.25, 0.07, 3, 8, Math.PI * 1.4).rotateX(Math.PI / 2), llama: new THREE.IcosahedronGeometry(0.22, 0),
  };
  function shoot(e, ang, a, from = null) {
    if (shots.length > 600) return;
    const geo = SHOT_GEO[a.forma] || SHOT_GEO.bola, m = new THREE.Mesh(geo, glowMat(hex(a.color || '0xc04cff')));
    const sc = a.tamano || 1; m.scale.setScalar(sc);
    const x = from ? from[0] : e.x, z = from ? from[1] : e.z, v = a.vel || 8;
    scene.add(m);
    shots.push({ m, x, z, vx: Math.cos(ang) * v, vz: Math.sin(ang) * v, v, life: a.vida || 2.6, max: a.vida || 2.6, dmg: e.dmg * (a.danio ?? 1), r: 0.25 * sc, ef: a.efecto, guiado: a.guiado || 0, bum: !!a.bumeran, tirar: a.tirar || 0, src: e, forma: a.forma, spin: a.forma === 'cuchilla' });
  }
  function updateShots(dt) {
    const cores = api.cores();
    for (let k = shots.length - 1; k >= 0; k--) {
      const b = shots[k]; b.life -= dt;
      if (b.guiado) { const want = angTo(b.x, b.z, P.x, P.z), cur = Math.atan2(b.vz, b.vx); let d = want - cur; d = Math.atan2(Math.sin(d), Math.cos(d)); const na = cur + Math.max(-b.guiado * dt, Math.min(b.guiado * dt, d)); b.vx = Math.cos(na) * b.v; b.vz = Math.sin(na) * b.v; }
      if (b.bum && b.life < b.max * 0.5) { const o = b.src && !b.src.dead ? b.src : null; if (o) { const a = angTo(b.x, b.z, o.x, o.z); b.vx = lerp(b.vx, Math.cos(a) * b.v, Math.min(1, dt * 4)); b.vz = lerp(b.vz, Math.sin(a) * b.v, Math.min(1, dt * 4)); if (hyp(o.x - b.x, o.z - b.z) < 0.8) b.life = 0; } }
      b.x += b.vx * dt; b.z += b.vz * dt;
      b.m.position.set(b.x, 1.0, b.z);
      if (b.spin) b.m.rotation.y += dt * 18; else b.m.rotation.y = Math.atan2(b.vx, b.vz);
      if (b.forma === 'llama') b.m.scale.setScalar(1 + (1 - b.life / b.max) * 2.2);
      let dead = b.life <= 0;
      if (!dead && hyp(P.x - b.x, P.z - b.z) < b.r + 0.45) {
        if (hitPlayer(b.src, b.dmg, b.ef)) {
          if (b.tirar && b.src && !b.src.dead) { PS.pull = { x: b.src.x, z: b.src.z, v: b.tirar * 3, t: 0.6 }; api.ring(P.x, P.z, 1.2, hex('0x4ac8ff'), 0.3); }
          dead = true;
        } else if (!b.bum) dead = true;
      }
      if (!dead) for (const c of cores) if (hyp(c.x - b.x, c.z - b.z) < c.r + 0.3) { api.hurtCore(c, b.dmg * 0.6); dead = true; break; }
      if (dead) { api.emit(b.x, 1, b.z, 4, [b.m.material.color.getHex(), 0x2a1233], { speed: 2, up: 2, life: 0.3 }); scene.remove(b.m); shots[k] = shots[shots.length - 1]; shots.pop(); }
    }
  }

  /* ================= enemigos: alta, afijos, etiqueta ================= */
  const seen = new Set(), news = [], CAST = {};
  let corpses = [], newsT = 0;
  function label(text, color) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), fs = 30;
    g.font = `600 ${fs}px Barlow, sans-serif`; const w = Math.ceil(g.measureText(text).width) + 24; c.width = w; c.height = fs + 14;
    g.font = `600 ${fs}px Barlow, sans-serif`; g.fillStyle = 'rgba(10,8,20,0.72)'; g.fillRect(0, 0, w, c.height);
    g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 12, c.height / 2 + 1);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    s.scale.set((w / c.height) * 0.42, 0.42, 1); s.renderOrder = 20; return s;
  }
  function pickAffixes(n, type) {
    const pool = D.afijos.lista.filter((a) => !(a.id === 'divisor' && SP[type]?.cria)), out = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  }
  function merge(dst, src) { for (const k in src || {}) dst[k] = src[k]; return dst; }

  /** Lo llama spawnEnemy con cada enemigo nuevo. o.afijos (lista de ids) fuerza afijos concretos. */
  function onSpawn(e, o = {}) {
    const s = SP[e.type];
    let afx = [];
    if (o.afijos) afx = o.afijos.map((id) => AF[id]).filter(Boolean);
    else if (e.rank && !o.sinAfijos) { const n = (D.afijos.porRango[e.rank] ?? 1) + ((G.evo || 0) >= D.afijos.desdePorAfijo ? 1 : 0); afx = pickAffixes(n, e.type); }
    if (!s && !afx.length) return;
    const pas = merge({}, s?.pasivos), atks = [...(s?.ataques || [])], death = [...(s?.alMorir || [])];
    for (const a of afx) {
      merge(pas, a.pasivos); atks.push(...(a.ataques || [])); death.push(...(a.alMorir || []));
      const st = a.stats || {};
      if (st.vida) { e.hp *= st.vida; e.maxHp *= st.vida; }
      if (st.vel) e.spd *= st.vel;
      if (st.danio) { e.dmg *= st.danio; e.coreDmg *= st.danio; }
      if (st.escala) { e.sc *= st.escala; e.r *= st.escala; }
    }
    e.bs = { s, pas, atks: atks.map((d) => ({ d, cd: rand(0.6, 1.2) * (d.cd || 3) * 0.6 })), death, afx, act: null, ringRot: rand(0, TAU), kids: [], rastroT: 0, furia: false, cdMul: 1, crackT: 0, stunT: 0, lbl: null, aura: null };
    e.aggroR = s?.aggro; e.reachC = s?.alcanceNucleo; e.hitsBuild = s?.golpeaEstructuras;
    e.m.mat.opacity = e.m.baseOp ?? 1;
    if (afx.length) {
      const names = afx.map((a) => a.nombre).join(' · ');
      const l = label(names, afx[0].color); l.position.y = 2.4 + (e.m.hover || 0); l.scale.multiplyScalar(1 / Math.max(0.5, e.sc)); e.m.g.add(l); e.bs.lbl = l;
    }
    if (pas.auraJugador || pas.auraAliados) {
      const a = pas.auraJugador || pas.auraAliados, m = mesh(fillGeo, addMat(hex(a.color || '0xffd36a'), 0.06), 0, 0.09, 0, a.radio / Math.max(0.5, e.sc));
      e.m.g.add(m); e.bs.aura = m;
    }
  }
  function cleanMesh(e) {
    if (!e.bs) return;
    if (e.bs.lbl) { e.m.g.remove(e.bs.lbl); e.bs.lbl.material.map.dispose(); e.bs.lbl.material.dispose(); }
    if (e.bs.aura) e.m.g.remove(e.bs.aura);
    if (e.bs.act) endAct(e);
  }
  function onDeath(e, drop) {
    if (e.shM) { e.m.g.remove(e.shM); e.shM = null; } e.shHp = 0;
    e.m.g.visible = true; e.m.body.visible = true; e.hidden = false; if (e.m.mat) e.m.mat.opacity = e.m.baseOp ?? 1;
    if (!drop) { cleanMesh(e); return; }
    if (!e.revived) { corpses.push({ x: e.x, z: e.z, type: e.type, t: G.time, rank: null }); if (corpses.length > 40) corpses.shift(); }
    const bs = e.bs; cleanMesh(e); if (!bs) return;
    for (const d of bs.death) {
      if (d.tipo === 'dividir') {
        const sp = d.especie === 'mismo' ? e.type : d.especie;
        for (let k = 0; k < d.n; k++) {
          const a = (k / d.n) * TAU + rand(0, 1), c = api.spawnEnemy(sp, e.x + Math.cos(a) * 0.8, e.z + Math.sin(a) * 0.8, { mode: 'aggro', delay: 0.15, home: [e.x, e.z], sinAfijos: true });
          if (c) { c.kx = Math.cos(a) * 6; c.kz = Math.sin(a) * 6; if (d.escala) { c.sc *= d.escala; c.r *= d.escala; } if (d.vida) { c.hp = c.maxHp = e.maxHp * d.vida; } c.revived = true; }
        }
      } else if (d.tipo === 'explotar') {
        const x = e.x, z = e.z, dmg = e.dmg * d.danio;
        marker(x, z, d.radio, d.aviso, () => { boom(x, z, d.radio); aoe(x, z, d.radio, dmg, { nucleos: true, edificios: true }); });
      } else if (d.tipo === 'charco') pool(e.x, e.z, d, e.dmg);
      else if (d.tipo === 'anillo') { const r0 = rand(0, TAU); for (let k = 0; k < d.n; k++) shoot(e, r0 + (k / d.n) * TAU, d); }
    }
  }
  function boom(x, z, r) {
    api.emit(x, 0.8, z, 26, [0xffd36a, 0xff6a2a, 0x3a1a10], { speed: 6, up: 6, life: 0.6, size: 0.25 }); api.ring(x, z, r, 0xff9a3a, 0.45); api.sfx('boom'); G.shake = Math.max(G.shake, 0.3);
  }
  /** Daño recibido: escudo, enterrado, caparazón y agrietado. Devuelve el daño que entra. */
  function onDamage(e, dmg) {
    if (e.hidden) return 0;
    const bs = e.bs;
    if (bs) {
      if (bs.crackT > 0 || bs.stunT > 0) dmg *= 1.5;
      else if (bs.pas.caparazon) dmg *= 1 - bs.pas.caparazon.reduccion;
    }
    if (e.shHp > 0) { const a = Math.min(e.shHp, dmg); e.shHp -= a; dmg -= a; if (e.shHp <= 0 && e.shM) { e.m.g.remove(e.shM); e.shM = null; api.emit(e.x, 1, e.z, 8, [0x6ad8ff], { speed: 3, up: 2, life: 0.4 }); } }
    return dmg;
  }

  /* ================= motor de ataques ================= */
  const allies = (e, r) => api.enemies().filter((o) => o !== e && !o.dead && hyp(o.x - e.x, o.z - e.z) < r);
  function targetOf(e) {
    if (e.mode === 'aggro') return { x: P.x, z: P.z, vx: P.vx || 0, vz: P.vz || 0, player: true };
    const c = e.bs.coreT; if (c && api.cores().includes(c)) return { x: c.x, z: c.z, vx: 0, vz: 0, core: c, r: c.r };
    return null;
  }
  function inRange(e, d, t) {
    const [lo, hi] = d.alcance || [0, 10];
    if (d.aliados) {
      if (d.tipo === 'curar') return allies(e, d.radio).some((o) => o.hp < o.maxHp * 0.85);
      if (d.tipo === 'escudo') return e.mode === 'aggro' || allies(e, d.radio).some((o) => o.mode === 'aggro' || o.mode === 'attack');
      if (d.tipo === 'reanimar') return corpses.some((c) => G.time - c.t < 10 && hyp(c.x - e.x, c.z - e.z) < d.radio);
    }
    if (!t) return false;
    if (d.tipo === 'invocar') return e.bs.kids.filter((k) => !k.dead).length < (d.max || 6);
    const dist = hyp(t.x - e.x, t.z - e.z) - (t.r || 0);
    return dist >= lo && dist <= hi;
  }
  /** Lanza un ataque de datos desde cualquier enemigo. objetivo: {x,z} o null (jugador). Útil para jefes. */
  function cast(e, d, t = null) {
    if (!e.bs) e.bs = { s: null, pas: {}, atks: [], death: [], afx: [], act: null, ringRot: 0, kids: [], rastroT: 0, cdMul: 1, crackT: 0, stunT: 0 };
    if (e.bs.act) endAct(e);
    t = t || { x: P.x, z: P.z, vx: P.vx || 0, vz: P.vz || 0, player: true };
    const A = { d, ph: 'aviso', t: 0, tx: t.x, tz: t.z, tgt: t, ang: angTo(e.x, e.z, t.x, t.z), n: 0, objs: [] };
    e.bs.act = A; CAST[d.tipo] = (CAST[d.tipo] || 0) + 1; startAviso(e, A);
  }
  function lead(t, k, dist, v) { const tt = (dist / Math.max(1, v)) * (k || 0); return [t.x + (t.vx || 0) * tt, t.z + (t.vz || 0) * tt]; }
  function startAviso(e, A) {
    const d = A.d;
    switch (d.tipo) {
      case 'rayo': {
        const n = d.direcciones || 1;
        for (let k = 0; k < n; k++) A.objs.push(strip(e.x, e.z, A.ang + (k / n) * TAU, d.largo, d.ancho, d.color ? hex(d.color) : teleColor));
        break;
      }
      case 'carga': A.objs.push(strip(e.x, e.z, A.ang, d.vel * d.dur, e.r * 2)); break;
      case 'salto': { const [x, z] = lead(A.tgt, 0.5, hyp(A.tx - e.x, A.tz - e.z), 8); A.tx = x; A.tz = z; const di = hyp(x - e.x, z - e.z), mx = d.alcance[1]; if (di > mx) { A.tx = e.x + ((x - e.x) / di) * mx; A.tz = e.z + ((z - e.z) / di) * mx; } A.objs.push(marker(A.tx, A.tz, d.radio, d.aviso + d.vuelo, null)); break; }
      case 'explotar': A.objs.push(marker(e.x, e.z, d.radio, d.aviso, null, teleColor, e)); break;
      case 'onda': A.objs.push(marker(e.x, e.z, Math.min(d.radioMax, 3.5), d.aviso, null, teleColor, e)); break;
      case 'parpadeo': {
        const dir = angTo(e.x, e.z, A.tx, A.tz), back = d.detras ?? 2;
        let x = A.tx + Math.cos(dir) * back, z = A.tz + Math.sin(dir) * back;
        if (!api.walkable(x, z)) { x = A.tx - Math.cos(dir) * Math.abs(back); z = A.tz - Math.sin(dir) * Math.abs(back); }
        if (!api.walkable(x, z)) { x = e.x; z = e.z; }
        A.dx = x; A.dz = z; A.objs.push(marker(x, z, 0.9, d.aviso, null, hex('0xb44cff')));
        break;
      }
      case 'invocar': case 'curar': case 'escudo': case 'reanimar': api.ring(e.x, e.z, 2.2, hex(d.color || '0xc07bff'), d.aviso); break;
      case 'emerger': break;
      default: break;
    }
    if (d.aviso > 0.35) api.sfx('dash');
  }
  function endAct(e) { const A = e.bs.act; if (!A) return; for (const o of A.objs) killFx(o); e.bs.act = null; if (e.hidden) reveal(e); }
  function reveal(e) { e.hidden = false; e.m.body.visible = true; }
  function nextPhase(e, A, ph) { A.ph = ph; A.t = 0; }

  /** Cada fotograma, para enemigos con bestiario. Devuelve control de movimiento { stop, direct, spdMul, noCore } o null. */
  function act(e, dt, dp) {
    const bs = e.bs, pas = bs.pas;
    // ---- pasivos ----
    bs.crackT -= dt; bs.stunT -= dt;
    if (pas.regenera && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * pas.regenera * dt);
    if (pas.furia && !bs.furia && e.hp < e.maxHp * pas.furia.umbral) { bs.furia = true; e.spd *= pas.furia.vel; bs.cdMul = pas.furia.cd; e.glow = hex(pas.furia.color); api.ring(e.x, e.z, 3, e.glow, 0.5); api.dmgNum(e.x, 2.6 + e.r, e.z, '¡Furia!', 'big'); }
    if (pas.rastro) { bs.rastroT -= dt; if (bs.rastroT <= 0 && hyp(e.vx, e.vz) > 0.4) { bs.rastroT = pas.rastro.cada; pool(e.x, e.z, pas.rastro, e.dmg); } }
    if (pas.magnetico && dp < pas.magnetico.radio && dp > 1.6 && G.state === 'play') { const f = pas.magnetico.fuerza * dt; api.pushPlayer(((e.x - P.x) / dp) * f, ((e.z - P.z) / dp) * f); if (Math.random() < dt * 8) api.emit(P.x, 1, P.z, 1, [0xc8c8ff], { speed: 0.5, up: 0.5, life: 0.3, size: 0.12 }); }
    if (pas.auraJugador && dp < pas.auraJugador.radio) applyEffect(pas.auraJugador.efecto, e.dmg);
    if (pas.auraAliados) for (const o of allies(e, pas.auraAliados.radio)) { o.hasteT = G.time + 0.3; o.hasteMul = pas.auraAliados.vel; }
    if (pas.camuflaje && e.m.mat.transparent) e.m.mat.opacity = lerp(e.m.mat.opacity, dp < pas.camuflaje.visible || e.flash > 0 ? e.m.baseOp : pas.camuflaje.opacidad, Math.min(1, dt * 6));
    // ---- primer encuentro ----
    if (bs.s && e.mode === 'aggro' && !seen.has(e.type) && D.descubrimiento.aviso && !bs.s.cria) { seen.add(e.type); news.push(bs.s); }
    for (const a of bs.atks) a.cd -= dt / bs.cdMul;
    if (bs.stunT > 0) return { stop: true, noCore: true };
    // ---- acción en curso ----
    if (bs.act) return run(e, bs.act, dt);
    if (e.spawnT > 0 || e.act) return null;
    const t = targetOf(e);
    for (const a of bs.atks) {
      if (a.cd > 0 || !inRange(e, a.d, t)) continue;
      a.cd = (a.d.cd || 3) * rand(0.85, 1.15);
      cast(e, a.d, t || { x: e.x, z: e.z, vx: 0, vz: 0 });
      return { stop: !a.d.mover, noCore: true };
    }
    return null;
  }
  function run(e, A, dt) {
    const d = A.d; A.t += dt;
    const t = A.tgt.player ? { x: P.x, z: P.z, vx: P.vx || 0, vz: P.vz || 0 } : A.tgt;
    const ctl = { stop: !d.mover, noCore: true };
    if (A.ph === 'aviso') {
      if (d.tipo === 'rayo' && d.sigue) { const want = angTo(e.x, e.z, t.x, t.z); let df = Math.atan2(Math.sin(want - A.ang), Math.cos(want - A.ang)); A.ang += Math.max(-d.sigue * dt, Math.min(d.sigue * dt, df)); }
      if (d.tipo === 'rayo') A.objs.forEach((o, k) => setStrip(o, e.x, e.z, A.ang + (k / A.objs.length) * TAU));
      if (d.tipo === 'carga') { if (A.t < d.aviso * 0.6) A.ang = angTo(e.x, e.z, t.x, t.z); setStrip(A.objs[0], e.x, e.z, A.ang); }
      if (d.tipo === 'chorro' || d.tipo === 'disparo' || d.tipo === 'escupir') A.ang = angTo(e.x, e.z, t.x, t.z);
      if (A.t >= d.aviso) { fire(e, A); }
      return ctl;
    }
    return exec(e, A, dt, t, ctl);
  }
  /** Fin del aviso: arranca el golpe. */
  function fire(e, A) {
    const d = A.d;
    switch (d.tipo) {
      case 'disparo': case 'escupir': {
        const rafaga = d.rafaga || 1;
        const volley = (i) => () => {
          if (e.dead) return;
          const tgt = A.tgt.player ? { x: P.x, z: P.z, vx: P.vx || 0, vz: P.vz || 0 } : A.tgt;
          const [lx, lz] = lead(tgt, d.prediccion, hyp(tgt.x - e.x, tgt.z - e.z), d.vel || 8), base = angTo(e.x, e.z, lx, lz), n = d.n || 1, sp = deg(d.apertura || 12);
          for (let k = 0; k < n; k++) shoot(e, base + (n > 1 ? (k / (n - 1) - 0.5) * sp : 0), d);
          if (d.charco) { const di = Math.min(hyp(lx - e.x, lz - e.z), d.alcance[1]); lob(e, e.x + Math.cos(base) * di, e.z + Math.sin(base) * di, 0.8, d.color, () => {}); later(0.8, () => pool(e.x + Math.cos(base) * di, e.z + Math.sin(base) * di, d.charco, e.dmg)); }
          api.sfx('spit');
        };
        for (let i = 0; i < rafaga; i++) later(i * (d.entreRafaga || 0.15), volley(i));
        return done(e, Math.max(0.2, rafaga * (d.entreRafaga || 0.15)));
      }
      case 'anillo': {
        const n = d.n; e.bs.ringRot += deg(d.giroPorDisparo || 0);
        for (let k = 0; k < n; k++) shoot(e, e.bs.ringRot + (k / n) * TAU, d);
        api.ring(e.x, e.z, 1.5, hex(d.color || '0xffd36a'), 0.25); api.sfx('spit');
        return done(e, 0.25);
      }
      case 'mortero': {
        for (let k = 0; k < d.n; k++) {
          const [lx, lz] = lead(A.tgt.player ? { x: P.x, z: P.z, vx: P.vx || 0, vz: P.vz || 0 } : A.tgt, k === 0 ? 0.9 : 0, 6, 6);
          const r = k === 0 ? 0 : rand(0.6, 1) * d.dispersion, a = rand(0, TAU), x = lx + Math.cos(a) * r, z = lz + Math.sin(a) * r, dmg = e.dmg * d.danio;
          later(k * 0.12, () => { lob(e, x, z, d.vuelo, d.color); marker(x, z, d.radio, d.vuelo, () => { api.emit(x, 0.5, z, 12, [hex(d.color || '0xff6aa0'), 0x2a1233], { speed: 4, up: 5, life: 0.5 }); api.ring(x, z, d.radio, hex(d.color || '0xff6aa0'), 0.3); aoe(x, z, d.radio, dmg, { e, nucleos: true, nucleoMul: 0.6, efecto: d.efecto }); if (d.charco) pool(x, z, d.charco, e.dmg); }); });
        }
        api.sfx('spit');
        return done(e, 0.4);
      }
      case 'rayo': {
        A.objs.forEach((o) => killFx(o)); A.objs = [];
        const n = d.direcciones || 1;
        for (let k = 0; k < n; k++) {
          const ang = A.ang + (k / n) * TAU, m = mesh(GEO.box, addMat(hex(d.color || '0xff3a5a'), 0.85), 0, 1, 0, d.ancho * 0.7, 0.35, d.largo);
          m.position.set(e.x + Math.cos(ang) * d.largo / 2, 1, e.z + Math.sin(ang) * d.largo / 2); m.rotation.y = Math.atan2(Math.cos(ang), Math.sin(ang));
          addFx({ k: 'chispa', t: 0, dur: d.dur, m }, m);
          // ¿te pilla la franja?
          const rx = P.x - e.x, rz = P.z - e.z, along = rx * Math.cos(ang) + rz * Math.sin(ang), perp = Math.abs(-rx * Math.sin(ang) + rz * Math.cos(ang));
          if (along > 0 && along < d.largo && perp < d.ancho / 2 + 0.35) hitPlayer(e, e.dmg * d.danio, d.efecto);
          for (const c of api.cores()) { const cx = c.x - e.x, cz = c.z - e.z, al = cx * Math.cos(ang) + cz * Math.sin(ang), pp = Math.abs(-cx * Math.sin(ang) + cz * Math.cos(ang)); if (al > 0 && al < d.largo && pp < c.r + d.ancho / 2) api.hurtCore(c, e.dmg * d.danio * 0.6); }
        }
        api.sfx('dash'); G.shake = Math.max(G.shake, 0.15);
        if (d.agrietado) { e.bs.crackT = d.agrietado; api.dmgNum(e.x, 2.4 + e.r, e.z, '¡Agrietado!', 'big'); }
        return done(e, d.dur);
      }
      case 'carga': nextPhase(e, A, 'run'); A.hit = false; api.sfx('dash'); A.objs.forEach((o) => killFx(o)); A.objs = []; return;
      case 'salto': nextPhase(e, A, 'run'); A.sx = e.x; A.sz = e.z; api.sfx('dash'); return;
      case 'explotar': { boom(e.x, e.z, d.radio); aoe(e.x, e.z, d.radio, e.dmg * d.danio, { e, nucleos: d['dañaNucleos'], edificios: true }); e.bs.act = null; A.objs.forEach((o) => killFx(o)); e.hp = 0; e.xp *= 0.5; return; }
      case 'onda': { for (let k = 0; k < (d.n || 1); k++) later(k * (d.entre || 0.5), () => { if (!e.dead) { wave(e, d); api.sfx('boom'); G.shake = Math.max(G.shake, 0.2); } }); return done(e, (d.n || 1) * (d.entre || 0.5)); }
      case 'parpadeo': {
        api.emit(e.x, 1, e.z, 14, [0xb44cff, 0x1a0a22], { speed: 3, up: 3, life: 0.5 });
        e.x = A.dx; e.z = A.dz; e.vx = e.vz = 0;
        api.emit(e.x, 1, e.z, 14, [0xb44cff, 0xffffff], { speed: 3, up: 3, life: 0.5 }); api.sfx('dash');
        A.objs.forEach((o) => killFx(o)); A.objs = [];
        if (d.golpe) { nextPhase(e, A, 'golpe'); const g = d.golpe; A.objs.push(marker(e.x, e.z, g.radio, g.aviso, null, teleColor, e)); return; }
        return done(e, 0.2);
      }
      case 'lineaPinchos': {
        const nl = d.lineas || 1;
        for (let l = 0; l < nl; l++) {
          const ang = A.ang + (nl > 1 ? (l / (nl - 1) - 0.5) * deg(d.apertura || 30) : 0), steps = Math.floor(d.largo / d.paso), dmg = e.dmg * d.danio;
          for (let i = 1; i <= steps; i++) {
            const x = e.x + Math.cos(ang) * i * d.paso, z = e.z + Math.sin(ang) * i * d.paso;
            if (!api.walkable(x, z)) break;
            later(i * d.cadaPaso, () => marker(x, z, d.radio, d.marca, () => { spikeUp(x, z, d.radio, hex(d.color || '0xc8ff5a')); aoe(x, z, d.radio, dmg, { e }); }));
          }
        }
        return done(e, 0.5);
      }
      case 'tormenta': {
        const dmg = e.dmg * d.danio, col = hex(d.color || '0x9fdcff');
        for (let k = 0; k < d.n; k++) later(k * d.entre, () => {
          const tx = A.tgt.player ? P.x : A.tgt.x, tz = A.tgt.player ? P.z : A.tgt.z, r = k === 0 && d.unoEncima ? 0 : rand(1, d.radioZona), a = rand(0, TAU), x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r;
          marker(x, z, d.radio, d.marca, () => { bolt(x, z, col); api.ring(x, z, d.radio, col, 0.3); aoe(x, z, d.radio, dmg, { e, nucleos: true, nucleoMul: 0.5 }); api.sfx('hit'); }, col);
        });
        return done(e, 0.4);
      }
      case 'drenar': {
        nextPhase(e, A, 'run'); A.tick = 0;
        const m = mesh(GEO.box, addMat(hex(d.color || '0xff2a4a'), 0.8), e.x, 1, e.z, 0.08, 0.08, 1);
        A.objs.push(addFx({ k: 'lazo', t: 0, dur: 99, m }, m)); return;
      }
      case 'invocar': {
        for (let k = 0; k < d.n; k++) { const a = (k / d.n) * TAU, c = api.spawnEnemy(d.especie, e.x + Math.cos(a) * (e.r + 1), e.z + Math.sin(a) * (e.r + 1), { mode: 'aggro', delay: 0.5, home: [e.x, e.z], sinAfijos: true }); if (c) { e.bs.kids.push(c); c.revived = true; } }
        e.bs.kids = e.bs.kids.filter((k) => !k.dead);
        api.emit(e.x, 1, e.z, 16, [hex(e.bs.s?.cuerpo.brillo || '0xc07bff'), 0x2a1233], { speed: 4, up: 4, life: 0.6 });
        return done(e, 0.3);
      }
      case 'curar': {
        for (const o of allies(e, d.radio)) { const h = o.maxHp * d.cura; o.hp = Math.min(o.maxHp, o.hp + h); api.emit(o.x, 1.2, o.z, 5, [hex(d.color)], { speed: 1, up: 3, life: 0.5 }); }
        api.ring(e.x, e.z, d.radio, hex(d.color), 0.5); return done(e, 0.3);
      }
      case 'escudo': {
        for (const o of [e, ...allies(e, d.radio)]) {
          o.shHp = Math.max(o.shHp || 0, o.maxHp * d.escudo); o.shT = G.time + d.dur;
          if (!o.shM) { o.shM = mesh(GEO.ico1, addMat(hex(d.color), 0.22), 0, 0.9, 0, 2.4 * Math.max(0.6, o.r)); o.m.g.add(o.shM); }
        }
        api.ring(e.x, e.z, d.radio, hex(d.color), 0.5); return done(e, 0.3);
      }
      case 'reanimar': {
        const list = corpses.filter((c) => G.time - c.t < 10 && hyp(c.x - e.x, c.z - e.z) < d.radio).slice(-d.n);
        for (const c of list) {
          corpses.splice(corpses.indexOf(c), 1);
          const o = api.spawnEnemy(c.type, c.x, c.z, { mode: 'aggro', delay: 0.8, home: [c.x, c.z], sinAfijos: true });
          if (o) { o.hp = o.maxHp * d.vida; o.revived = true; o.glow = hex(d.color); }
          const m = mesh(GEO.box, addMat(hex(d.color), 0.6), c.x, 2, c.z, 0.5, 4, 0.5); addFx({ k: 'chispa', t: 0, dur: 0.6, m }, m);
        }
        return done(e, 0.3);
      }
      case 'emerger': nextPhase(e, A, 'run'); e.hidden = true; e.m.body.visible = false; api.emit(e.x, 0.3, e.z, 14, [0x6a5a3a, 0x3a2a1a], { speed: 3, up: 3, life: 0.5 }); return;
      case 'chorro': case 'espiral': nextPhase(e, A, 'run'); A.acc = 0; A.rot = A.ang; return;
      default: return done(e, 0.1);
    }
  }
  function done(e, rec) { const A = e.bs.act; A.objs.forEach((o) => killFx(o)); A.objs = []; nextPhase(e, A, 'rec'); A.rec = rec; }
  function lob(e, x, z, dur, color) {
    const m = new THREE.Mesh(SHOT_GEO.bola, glowMat(hex(color || '0xff6aa0'))); m.scale.setScalar(1.3);
    addFx({ k: 'lob', t: 0, dur, sx: e.x, sz: e.z, ex: x, ez: z, m }, m);
  }
  /** Fases de ejecución que duran (cargas, saltos, chorros, espirales, drenaje, bajo tierra). */
  function exec(e, A, dt, t, ctl) {
    const d = A.d;
    if (A.ph === 'rec') { if (A.t >= (A.rec || 0)) e.bs.act = null; return ctl; }
    if (A.ph === 'golpe') {
      if (A.t >= d.golpe.aviso) { aoe(e.x, e.z, d.golpe.radio, e.dmg * d.golpe.danio, { e }); api.ring(e.x, e.z, d.golpe.radio, 0xb44cff, 0.3); api.emit(e.x, 1, e.z, 10, [0xb44cff, 0xffffff], { speed: 4, up: 2, life: 0.35 }); api.sfx('hit'); done(e, 0.35); }
      return ctl;
    }
    switch (d.tipo) {
      case 'carga': {
        const sp = d.vel; ctl.direct = [Math.cos(A.ang) * sp, Math.sin(A.ang) * sp]; ctl.stop = false;
        if (!A.hit && hyp(P.x - e.x, P.z - e.z) < e.r + 0.6) { if (hitPlayer(e, e.dmg * d.danio)) { A.hit = true; api.pushPlayer(Math.cos(A.ang) * (d.empuje || 1.5), Math.sin(A.ang) * (d.empuje || 1.5)); } }
        if (e.hitsBuild) for (const b of api.buildings()) if (!A.hitB && hyp(b.x - e.x, b.z - e.z) < (b.rad || 1) + e.r) { api.damageBuilding(b, e.dmg * d.danio); A.hitB = true; }
        if (Math.random() < 0.6) api.emit(e.x, 0.3, e.z, 1, [0x3a1a48, hex(e.bs.s?.cuerpo.brillo || '0xff6a2a')], { speed: 1, up: 1.5, life: 0.4 });
        if (A.t >= d.dur || e.bumped) {
          e.bumped = false; A.n++;
          if (A.n < (d.veces || 1)) { A.ph = 'aviso'; A.t = d.aviso - (d.entreVeces || 0.4); A.objs.push(strip(e.x, e.z, A.ang, d.vel * d.dur, e.r * 2)); A.hit = false; A.hitB = false; return { stop: true, noCore: true }; }
          e.bs.stunT = d.aturdido || 0; done(e, 0);
        }
        return ctl;
      }
      case 'salto': {
        const k = Math.min(1, A.t / d.vuelo);
        e.x = lerp(A.sx, A.tx, k); e.z = lerp(A.sz, A.tz, k); e.hopY = Math.sin(k * Math.PI) * (d.altura || 3);
        ctl.direct = [0, 0];
        if (k >= 1) { e.hopY = 0; api.ring(e.x, e.z, d.radio, 0xff2a4a, 0.4); api.emit(e.x, 0.3, e.z, 16, [0x8a6a4a, 0xff2a4a], { speed: 4, up: 3, life: 0.5 }); aoe(e.x, e.z, d.radio, e.dmg * d.danio, { e, nucleos: true, nucleoMul: 0.5 }); api.sfx('boom'); G.shake = Math.max(G.shake, 0.25); done(e, 0.5); }
        return ctl;
      }
      case 'chorro': {
        const want = angTo(e.x, e.z, t.x, t.z); let df = Math.atan2(Math.sin(want - A.rot), Math.cos(want - A.rot)); A.rot += Math.max(-(d.sigue || 0) * dt, Math.min((d.sigue || 0) * dt, df));
        A.acc += dt; while (A.acc >= d.cadencia) { A.acc -= d.cadencia; shoot(e, A.rot + rand(-0.5, 0.5) * deg(d.apertura), d, [e.x + Math.cos(A.rot) * e.r, e.z + Math.sin(A.rot) * e.r]); }
        e.faceAng = A.rot;
        if (A.t >= d.dur) done(e, 0.3);
        return ctl;
      }
      case 'espiral': {
        A.acc += dt; const br = d.brazos || 3;
        while (A.acc >= d.cadencia) {
          A.acc -= d.cadencia; const base = A.ang + deg(d.giro) * A.t;
          for (let k = 0; k < br; k++) { shoot(e, base + (k / br) * TAU, d); if (d.doble) shoot(e, -base + (k / br) * TAU + Math.PI / br, d); }
        }
        if (A.t >= d.dur) done(e, 0.3);
        return ctl;
      }
      case 'drenar': {
        const di = hyp(P.x - e.x, P.z - e.z), lz = A.objs[0];
        if (lz) { lz.m.position.set((P.x + e.x) / 2, 1, (P.z + e.z) / 2); lz.m.scale.z = di; lz.m.rotation.y = Math.atan2(P.x - e.x, P.z - e.z); }
        A.tick -= dt;
        if (A.tick <= 0 && G.state === 'play') { A.tick = 0.25; const hp = P.hp; api.hurtPlayer(e.dmg * d.dps * 0.25, 'veneno'); const got = Math.max(0, hp - P.hp); e.hp = Math.min(e.maxHp, e.hp + got * d.cura); api.emit(lerp(P.x, e.x, 0.5), 1, lerp(P.z, e.z, 0.5), 2, [0xff2a4a], { speed: 1, up: 1, life: 0.3, size: 0.12 }); }
        if (A.t >= d.dur || di > d.radioCorte) done(e, 0.3);
        ctl.stop = false; ctl.spdMul = 0.5;
        return ctl;
      }
      case 'emerger': {
        if (!A.mk) {
          const dx = t.x - e.x, dz = t.z - e.z, di = hyp(dx, dz) || 1;
          ctl.direct = [(dx / di) * d.vel, (dz / di) * d.vel]; ctl.stop = false;
          if (Math.random() < dt * 20) api.emit(e.x, 0.15, e.z, 1, [0x6a5a3a, 0x8a7a5a], { speed: 1, up: 2, life: 0.4 });
          if (A.t >= d.bajoTierra || di < 1) { A.mk = true; A.tx = t.x; A.tz = t.z; A.t = 0; A.objs.push(marker(A.tx, A.tz, d.radio, d.marca, null)); }
        } else {
          const dx = A.tx - e.x, dz = A.tz - e.z, di = hyp(dx, dz);
          ctl.direct = di > 0.2 ? [(dx / di) * Math.min(d.vel * 1.5, di / dt), (dz / di) * Math.min(d.vel * 1.5, di / dt)] : [0, 0]; ctl.stop = false;
          if (A.t >= d.marca) {
            reveal(e); spikeUp(e.x, e.z, d.radio, 0xffb06a); api.ring(e.x, e.z, d.radio, 0xffb06a, 0.4);
            aoe(e.x, e.z, d.radio, e.dmg * d.danio, { e, nucleos: true, nucleoMul: 0.5 }); api.sfx('boom'); G.shake = Math.max(G.shake, 0.25);
            e.hopY = 0; done(e, 0.6);
          }
        }
        return ctl;
      }
    }
    done(e, 0.1); return ctl;
  }

  /* ================= movimiento (modo aggro) ================= */
  /** Devuelve [dx, dz, spdMul, stop] para especies con forma de moverse propia, o null (persecución normal). */
  function steer(e, dt, dpx, dpz, dp, dx, dz) {
    const s = e.bs?.s; if (!s) return null;
    const M = s.mov || {};
    switch (M.tipo) {
      case 'distancia': {
        if (dp < M.min) return [-dpx / dp, -dpz / dp, 0.9, false];
        if (dp < M.max) { e.strafeT -= dt; if (e.strafeT <= 0) { e.strafeT = rand(1.2, 2.6); e.strafe *= -1; } return [(-dpz / dp) * e.strafe, (dpx / dp) * e.strafe, 0.55, false]; }
        return null;
      }
      case 'orbitar': {
        const r = M.radio, tx = -dpz / dp, tz = dpx / dp, radial = (dp - r) / Math.max(1, r);
        let ox = tx * e.strafe + (dpx / dp) * radial * 1.6, oz = tz * e.strafe + (dpz / dp) * radial * 1.6; const l = hyp(ox, oz) || 1;
        e.strafeT -= dt; if (e.strafeT <= 0) { e.strafeT = rand(2.5, 5); e.strafe *= -1; }
        return [ox / l, oz / l, 1, false];
      }
      case 'zigzag': { const w = Math.sin(G.time * (M.frecuencia || 6) + e.ph) * (M.amplitud || 0.8); const ox = dx - dz * w, oz = dz + dx * w, l = hyp(ox, oz) || 1; return [ox / l, oz / l, 1.05, false]; }
      case 'saltarin': return [dx, dz, 0.3 + Math.abs(Math.sin(e.ph * 1.2)) * 1.4, false];
      case 'enraizado': return [0, 0, 0, true];
      default: return null;
    }
  }
  /** Ataque a núcleos de especies a distancia: devuelve true si lo gestiona el bestiario (no muerde). */
  function coreAttack(e, c) { if (!e.bs || !e.reachC) return false; e.bs.coreT = c; return true; }

  /* ================= aspecto ================= */
  function look(e, dt) {
    const m = e.m, bs = e.bs, A = bs?.act;
    if (A && A.ph === 'aviso' && Math.sin(G.time * 30) > 0) m.mat.emissive.setHex(hex(A.d.color || '0xff2040') & 0xffffff);
    else if (bs && bs.crackT > 0) m.mat.emissive.setHex(Math.sin(G.time * 20) > 0 ? 0x2a8aa0 : 0x0a2a30);
    else if (bs && bs.stunT > 0) m.mat.emissive.setHex(0x303070);
    if (e.shM && G.time > (e.shT || 0)) { m.g.remove(e.shM); e.shM = null; e.shHp = 0; }
    if (e.shM) e.shM.rotation.y += dt * 2;
    if (!m.anim) return;
    const hy = (m.hover ? m.hover + Math.sin(e.ph * 0.8) * 0.15 : 0) + (e.hopY || 0);
    m.body.position.y = hy + (bs?.s?.mov?.tipo === 'saltarin' ? Math.abs(Math.sin(e.ph * 1.2)) * (bs.s.mov.salto || 0.5) : 0);
    if (A && A.ph === 'aviso' && A.d.tipo === 'explotar') m.body.scale.setScalar((bs.s.cuerpo.escala || 1) * (1 + (A.t / A.d.aviso) * 0.45 + Math.sin(G.time * 40) * 0.05));
    else if (bs?.s) m.body.scale.setScalar(bs.s.cuerpo.escala || 1);
    for (const [o, kind, i, rx, rz, py, bx, by, bz] of m.anim) {
      switch (kind) {
        case 'pata': o.rotation.x = rx + Math.sin(e.ph * 2 + i * 1.6) * 0.6; break;
        case 'ala': o.rotation.z = Math.sin(G.time * 40 + i) * 0.5; break;
        case 'tent': o.rotation.z = rz + Math.sin(e.ph + i) * 0.25; break;
        case 'brazo': o.rotation.x = rx + Math.sin(e.ph + i) * 0.3 - (A && A.ph !== 'aviso' ? 0.9 : 0); break;
        case 'latido': { const s = 1 + Math.sin(G.time * 5 + i) * 0.06; o.scale.set(bx * s, by * (2 - s), bz * s); break; }
        case 'seg': o.position.x = Math.sin(e.ph * 1.5 - i * 0.9) * 0.18; o.position.y = py + Math.abs(Math.sin(e.ph * 1.5 - i * 0.9)) * 0.12; break;
        case 'giro': o.rotation.y += dt * 2; o.rotation.z += dt * 1.3; break;
        case 'ondula': o.scale.y = by * (1 + Math.sin(e.ph * 2) * 0.12); break;
        case 'antena': o.rotation.z = Math.sin(e.ph * 1.7 + i) * 0.25; break;
        case 'mecha': o.visible = !(A && A.d.tipo === 'explotar') || Math.sin(G.time * 30) > 0; break;
      }
    }
    if (e.faceAng != null && A && A.ph === 'run') { e.rot = Math.atan2(Math.cos(e.faceAng), Math.sin(e.faceAng)); }
    if (!A) e.faceAng = null;
  }

  /* ================= bucle ================= */
  function update(dt) {
    for (let k = timers.length - 1; k >= 0; k--) { const t = timers[k]; t.t -= dt; if (t.t <= 0) { timers[k] = timers[timers.length - 1]; timers.pop(); t.fn(); } }
    updateShots(dt); updatePlayerFx(dt);
    for (let k = fx.length - 1; k >= 0; k--) {
      const o = fx[k]; if (o.dead) { fx.splice(k, 1); continue; }
      o.t += dt;
      switch (o.k) {
        case 'marca': {
          if (o.follow) { if (o.follow.dead) { killFx(o); break; } o.x = o.follow.x; o.z = o.follow.z; o.edge.position.set(o.x, 0.14, o.z); o.fill.position.set(o.x, 0.13, o.z); }
          o.fill.scale.setScalar(Math.max(0.01, o.r * Math.min(1, o.t / o.dur)));
          if (o.t >= o.dur) { killFx(o); if (o.fin) o.fin(); }
          break;
        }
        case 'charco': {
          const left = o.dur - o.t; o.m.scale.setScalar(o.r * Math.min(1, o.t * 5) * Math.min(1, left * 2));
          o.tick -= dt; if (o.tick <= 0 && hyp(P.x - o.x, P.z - o.z) < o.r) { o.tick = 0.5; if (G.state === 'play') api.hurtPlayer(o.dps * 0.5, 'veneno'); if (o.ef) applyEffect(o.ef, o.dps); }
          if (left <= 0) killFx(o);
          break;
        }
        case 'onda': {
          o.r += o.vel * dt; o.m.scale.setScalar(o.r); o.m.material.opacity = 0.7;
          const dd = hyp(P.x - o.x, P.z - o.z);
          if (!o.hit && Math.abs(dd - o.r) < o.grosor / 2 + 0.35) { if (hitPlayer(o.src, o.dmg)) o.hit = true; }
          if (o.r >= o.max) killFx(o);
          break;
        }
        case 'chispa': o.m.scale.x *= 1 - dt * 3; o.m.scale.z *= 1 - dt * 3; if (o.t >= o.dur) killFx(o); break;
        case 'pincho': { const k2 = Math.min(1, o.t / 0.1), down = Math.max(0, (o.t - 0.35) / 0.25); for (const s of o.list) s.scale.y = o.h * k2 * (1 - down); if (o.t >= o.dur) killFx(o); break; }
        case 'lob': { const k2 = Math.min(1, o.t / o.dur); o.m.position.set(lerp(o.sx, o.ex, k2), 1 + 5 * 4 * k2 * (1 - k2), lerp(o.sz, o.ez, k2)); if (o.t >= o.dur) killFx(o); break; }
        case 'franja': case 'lazo': break;
      }
    }
    pulseMat.opacity = TG.opacidad * (0.7 + Math.abs(Math.sin(G.time * 12)) * 0.6);
    for (const e of api.enemies()) if (e.shM && G.time > (e.shT || 0)) { e.m.g.remove(e.shM); e.shM = null; e.shHp = 0; }
    corpses = corpses.filter((c) => G.time - c.t < 12);
    newsT -= dt;
    if (news.length && newsT <= 0) { const s = news.shift(); newsT = D.descubrimiento.separacion; api.toast(`Nueva especie: ${s.nombre} (${s.etiqueta}). ${s.desc}`); }
  }
  function clear() {
    for (const o of fx) if (!o.dead) killFx(o); fx.length = 0;
    for (const b of shots) scene.remove(b.m); shots.length = 0;
    timers.length = 0; corpses = []; PS.ef = {}; PS.pull = null; news.length = 0; seen.clear();
  }

  /* ================= elección y catálogo ================= */
  function pick(tier = 1) {
    const ev = G.evo || 0, M = D.mezcla.proporcion;
    if (Math.random() > lerp(M[0], M[1], Math.min(1, ev))) return null;
    const ok = D.especies.filter((s) => s.peso > 0 && ev >= s.desde && tier >= (s.nidoMinimo || 1));
    if (!ok.length) return null;
    let r = Math.random() * ok.reduce((a, s) => a + s.peso, 0);
    for (const s of ok) { r -= s.peso; if (r <= 0) return s.id; }
    return ok[0].id;
  }
  const info = () => D.especies.filter((s) => !s.cria).map((s) => [`assets/iconos/${s.icono}.svg`, s.nombre, `${s.etiqueta} · desde ${Math.round(s.desde * 100)} % de evolución`, s.desc]);
  const affixInfo = () => ['assets/iconos/crown.svg', 'Élites, jefes y alfas', 'Afijos', `Llevan uno o más afijos que se suman a su especie (más con evolución alta): ${D.afijos.lista.map((a) => a.nombre).join(', ')}.`];

  return { SP, AF, isSpecies, edefs, build, onSpawn, onDeath, onDamage, act, steer, coreAttack, look, update, clear, pick, cast, info, affixInfo, playerSpeed, applyEffect, CAST, get shots() { return shots; }, get fx() { return fx; } };
}
