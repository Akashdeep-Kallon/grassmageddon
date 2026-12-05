/* Jefes colosales y minijefes.
   - 3 colosos territoriales (como los gusanos gigantes de Factorio): duermen en un anillo exterior hasta que esa región se abre,
     patrullan su territorio, te cazan si entras y arrasan las estructuras que construyas dentro. Muy duros, botín enorme y un trofeo.
   - Minijefes errantes que aparecen cada pocos minutos y van a por ti, cada uno con su forma de pelear.
   Todos los números están en data/colosos.json. Para los arcos, armas y bombas cada parte del cuerpo es un objetivo con isNest
   (no se empuja ni se aturde) y el daño pasa por damage(). */
import { DATA } from './data.js';

export function createColossi(api) {
  const { THREE, scene, P, G } = api;
  const D = DATA.colosos, GEN = D.general, MJ = D.minijefes;
  const TAU = Math.PI * 2;
  const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const hyp = Math.hypot;
  const col = (s) => Number(s);
  const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const pickW = (obj) => { const ks = Object.keys(obj); let r = rand(ks.reduce((a, k) => a + obj[k], 0)); for (const k of ks) { r -= obj[k]; if (r <= 0) return k; } return ks[0]; };

  let bosses = [], shots = [], hazards = [], teles = [], lairs = [];
  let miniT = MJ.primero, wakeT = 0, zoomNow = 1;
  const S = { killed: [], trophies: [] };

  /* ---------- geometría y materiales ---------- */
  const GEO = {
    seg: new THREE.DodecahedronGeometry(1, 0), plate: new THREE.ConeGeometry(0.32, 1, 4).translate(0, 0.5, 0), pust: new THREE.IcosahedronGeometry(0.3, 1),
    mand: new THREE.ConeGeometry(0.16, 1.2, 4).translate(0, 0.6, 0), shell: new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.56), seam: new THREE.TorusGeometry(1, 0.07, 4, 14), eye: new THREE.BoxGeometry(0.22, 0.14, 0.1), tail: new THREE.ConeGeometry(0.6, 2.2, 6).rotateX(Math.PI / 2).translate(0, 0, -1.1),
    shot: new THREE.IcosahedronGeometry(0.28, 0), ringEdge: new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), disc: new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2),
    rect: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), leg: new THREE.BoxGeometry(0.16, 0.16, 1.3), oct: new THREE.OctahedronGeometry(1, 0), ico: new THREE.IcosahedronGeometry(1, 0),
  };
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, emissive: 0x000000 });
  const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
  const shotMats = {};
  const shotMat = (c) => shotMats[c] || (shotMats[c] = basic(c));
  function matsOf(def) {
    const c = def.colores;
    return { shell: lam(col(c.caparazon)), flesh: lam(col(c.carne)), glow: basic(col(c.brillo)), eye: basic(col(c.ojos)), glowC: col(c.brillo), white: lam(0xd8ccb4) };
  }
  function shadow(o) { o.traverse((m) => { if (m.isMesh) m.castShadow = true; }); return o; }

  /* ---------- objetivos (lo que golpean armas y bombas) ---------- */
  function makeTarget(b, part) {
    return { isNest: true, colo: true, boss: true, owner: b, part, x: b.x, z: b.z, r: part.r, get hp() { return part.arm ? part.arm.hp : b.hp; }, get maxHp() { return b.maxHp; }, get dead() { return b.state === 'dying' || b.state === 'gone'; } };
  }

  /* ---------- gusano ---------- */
  function buildWorm(b) {
    const C = b.def.cuerpo, M = b.mats, n = C.segmentos;
    b.parts = [];
    let off = 0;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), r = lerp(C.radioCabeza, C.radioCola, Math.pow(t, 0.8)) * (i === 0 ? 1 : 0.92);
      const g = new THREE.Group();
      const zone = i === 0 ? 'cabeza' : i >= n - 2 ? 'cola' : C.pustulas && i % C.pustulas === 1 ? 'pustula' : 'cuerpo';
      const body = new THREE.Mesh(GEO.seg, M.flesh); body.scale.set(r * 0.92, r * 0.78, r * 1.0); g.add(body);
      // banda de caparazón que se solapa con la siguiente, como un armadillo
      const shell = new THREE.Mesh(GEO.shell, M.shell); shell.scale.set(r * 1.08, r * 0.98, r * 1.12); shell.rotation.x = -0.18; shell.position.z = r * 0.1; g.add(shell);
      for (let k = 0; k < C.placas; k++) { // púas de la cresta
        const a = (k - (C.placas - 1) / 2) * 0.5, big = k === (C.placas - 1) / 2, p = new THREE.Mesh(GEO.plate, M.shell);
        p.position.set(Math.sin(a) * r * 0.85, Math.cos(a) * r * 0.85, -r * 0.1); p.rotation.set(-0.75, 0, -a); p.scale.set(r * 0.55, r * (big ? 0.75 : 0.5), r * 0.55); g.add(p);
      }
      if (i > 0) { const seam = new THREE.Mesh(GEO.seam, M.glow); seam.scale.set(r * 0.98, r * 0.86, r); seam.position.z = -r * 0.55; g.add(seam); }
      if (zone === 'pustula') for (const sd of [-1, 1]) { const p = new THREE.Mesh(GEO.pust, M.glow); p.scale.setScalar(r * 1.15); p.position.set(sd * r * 0.85, r * 0.1, 0); g.add(p); }
      const part = { g, r, zone, i, mand: [] };
      if (i === 0) { // cabeza: anillo de mandíbulas y ojos
        for (let k = 0; k < C.mandibulas; k++) {
          const a = (k / C.mandibulas) * TAU, m = new THREE.Group(), cone = new THREE.Mesh(GEO.mand, M.eye === M.glow ? M.shell : M.flesh);
          cone.material = M.flesh; cone.scale.setScalar(r * 0.9); cone.rotation.x = Math.PI / 2; m.rotation.order = 'YXZ'; m.add(cone); m.position.set(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.45 + r * 0.05, r * 0.8); m.userData.a = a; g.add(m); part.mand.push(m);
          const tip = new THREE.Mesh(GEO.plate, M.white); tip.scale.set(0.3, 0.4, 0.3); tip.position.y = 1.05; cone.add(tip);
        }
        for (const sd of [-1, 1]) { const e = new THREE.Mesh(GEO.eye, M.eye); e.scale.setScalar(r * 1.3); e.position.set(sd * r * 0.42, r * 0.5, r * 0.78); g.add(e); }
        const maw = new THREE.Mesh(GEO.pust, M.glow); maw.scale.setScalar(r * 1.1); maw.position.z = r * 0.75; g.add(maw); part.maw = maw;
      }
      if (i === n - 1) { const tl = new THREE.Mesh(GEO.tail, M.shell); tl.scale.setScalar(r * 1.2); g.add(tl); }
      part.off = off; off += i === 0 ? C.separacion * 1.25 : C.separacion * (0.55 + 0.45 * (1 - t));
      shadow(g); scene.add(g); part.t = makeTarget(b, part); b.parts.push(part);
    }
    b.length = off;
    b.trail = [];
    for (let k = Math.ceil(off / 0.3) + 4; k >= 0; k--) b.trail.push({ x: b.x - Math.cos(b.ang) * k * 0.3, z: b.z - Math.sin(b.ang) * k * 0.3, y: b.y });
  }
  function sampleTrail(b, dist) { // punto del rastro a 'dist' metros por detrás de la cabeza
    const T = b.trail; let acc = 0;
    for (let k = T.length - 1; k > 0; k--) {
      const a = T[k], c = T[k - 1], d = hyp(a.x - c.x, a.z - c.z) || 1e-6;
      if (acc + d >= dist) { const f = (dist - acc) / d; return { x: lerp(a.x, c.x, f), z: lerp(a.z, c.z, f), y: lerp(a.y, c.y, f) }; }
      acc += d;
    }
    return T[0];
  }
  function layoutWorm(b, dt) {
    const T = b.trail, last = T[T.length - 1];
    if (hyp(b.x - last.x, b.z - last.z) > 0.3 || Math.abs(b.y - last.y) > 0.4) T.push({ x: b.x, z: b.z, y: b.y }); else { last.y = b.y; }
    while (T.length > b.length / 0.3 + 40) T.shift();
    let prev = { x: b.x + Math.cos(b.ang), z: b.z + Math.sin(b.ang) };
    const bite = b.biteT > 0 ? Math.sin(G.time * 22) * 0.5 + 0.5 : 0.25 + Math.sin(G.time * 3) * 0.1;
    for (const s of b.parts) {
      const p = s.i === 0 ? { x: b.x, z: b.z, y: b.y } : sampleTrail(b, s.off);
      const und = Math.sin(G.time * 3 - s.i * 0.5) * 0.12 * s.r;
      s.y = p.y; s.g.position.set(p.x, p.y + s.r * 0.6 + und, p.z);
      s.g.lookAt(prev.x, p.y + s.r * 0.6, prev.z); prev = p;
      s.g.visible = p.y > -s.r * 2.2;
      s.t.x = p.x; s.t.z = p.z; s.up = p.y > -s.r * 0.7;
      for (const m of s.mand) { const a = m.userData.a, sp = 0.2 + bite * 0.9, dx = Math.cos(a) * sp, dy = Math.sin(a) * sp, l = Math.hypot(dx, dy, 1); m.rotation.set(-Math.asin(dy / l), Math.atan2(dx, 1), 0); }
      if (s.flash > 0) { s.flash -= dt; }
      if (s.maw) s.maw.scale.setScalar(s.r * (0.9 + bite * 0.5));
    }
    b.mats.shell.emissive.setHex(b.flash > 0 ? 0x553333 : b.stunT > 0 ? 0x333300 : 0); if (b.flash > 0) b.flash -= dt;
  }

  /* ---------- estrella ---------- */
  function buildStar(b) {
    const C = b.def.cuerpo, M = b.mats;
    b.root = new THREE.Group(); scene.add(b.root); b.parts = []; b.arms = [];
    const core = new THREE.Group(); b.root.add(core);
    const cb = new THREE.Mesh(GEO.seg, M.shell); cb.scale.set(C.radioCentro, C.radioCentro * 0.6, C.radioCentro); cb.position.y = C.radioCentro * 0.5; core.add(cb);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU, p = new THREE.Mesh(GEO.plate, M.flesh); p.position.set(Math.cos(a) * C.radioCentro * 0.7, C.radioCentro * 0.75, Math.sin(a) * C.radioCentro * 0.7); p.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7); p.scale.set(1.2, 1.4, 1.2); core.add(p); }
    const eye = new THREE.Mesh(GEO.pust, M.eye); eye.scale.setScalar(C.radioCentro * 0.9); eye.position.y = C.radioCentro * 1.05; core.add(eye); b.eye = eye;
    const cpart = { g: core, r: C.radioCentro, zone: 'centro', i: 0, mand: [], fixed: true }; cpart.t = makeTarget(b, cpart); b.parts.push(cpart);
    for (let a = 0; a < C.brazos; a++) {
      const arm = { a: (a / C.brazos) * TAU, hp: b.maxHp * C.vidaBrazo, maxHp: b.maxHp * C.vidaBrazo, alive: true, lift: 0, liftT: 0, segs: [], g: new THREE.Group() };
      b.root.add(arm.g);
      for (let k = 0; k < C.segmentosBrazo; k++) {
        const t = k / (C.segmentosBrazo - 1), r = lerp(C.radioBrazo, C.radioBrazo * 0.5, t), d = C.radioCentro * 0.9 + k * C.separacion;
        const g = new THREE.Group(), m = new THREE.Mesh(GEO.seg, k % 2 ? M.flesh : M.shell); m.scale.set(r * 1.05, r * 0.8, r); g.add(m);
        const knob = new THREE.Mesh(GEO.seg, M.shell); knob.scale.setScalar(r * 0.55); knob.position.set(0, r * 0.65, 0); g.add(knob);
        if (k === C.segmentosBrazo - 1) { const gl = new THREE.Mesh(GEO.pust, M.glow); gl.scale.setScalar(r * 1.2); gl.position.set(r * 0.8, r * 0.2, 0); g.add(gl); }
        g.position.set(d, r * 0.6, 0); arm.g.add(g);
        const part = { g, r, zone: 'brazo', arm, k, d, mand: [], fixed: true }; part.t = makeTarget(b, part); arm.segs.push(part); b.parts.push(part);
      }
      b.arms.push(arm);
    }
    shadow(b.root);
  }
  function layoutStar(b, dt) {
    b.root.position.set(b.x, b.y, b.z); b.root.rotation.y = -b.rot;
    for (const arm of b.arms) {
      if (arm.liftT > 0) { arm.liftT -= dt; arm.lift = lerp(arm.lift, arm.liftTarget, 1 - Math.exp(-dt * 10)); } else arm.lift = lerp(arm.lift, 0, 1 - Math.exp(-dt * 6));
      arm.g.rotation.set(0, -arm.a, arm.alive ? arm.lift : -0.25);
      if (!arm.alive) arm.g.position.y = lerp(arm.g.position.y, -2.5, 1 - Math.exp(-dt * 1.5));
      const wig = Math.sin(G.time * 2 + arm.a * 3) * 0.08;
      arm.segs.forEach((s, k) => { s.g.position.y = s.r * 0.6 + Math.sin(G.time * 3 + k + arm.a) * 0.1; s.g.rotation.z = wig * k; });
    }
    for (const s of b.parts) {
      if (s.zone === 'centro') { s.t.x = b.x; s.t.z = b.z; s.up = true; continue; }
      const a = s.arm.a + b.rot, d = s.d * Math.cos(s.arm.lift);
      s.t.x = b.x + Math.cos(a) * d; s.t.z = b.z + Math.sin(a) * d; s.up = s.arm.alive && s.arm.lift < 0.9;
    }
    if (b.eye) b.eye.scale.setScalar(b.def.cuerpo.radioCentro * (0.85 + Math.sin(G.time * 4) * 0.06 + (b.spinT > 0 ? 0.2 : 0)));
    b.mats.shell.emissive.setHex(b.flash > 0 ? 0x553333 : b.spinT > 0 ? 0x331010 : 0); if (b.flash > 0) b.flash -= dt;
  }

  /* ---------- cuerpo único (minijefes) ---------- */
  function buildBody(b) {
    const M = b.mats, r = b.def.radio, g = new THREE.Group(), body = new THREE.Group(); g.add(body); b.root = g; b.body = body; b.legs = [];
    const add = (geo, mat, sc, pos, rot) => { const m = new THREE.Mesh(geo, mat); m.scale.set(...sc); m.position.set(...pos); if (rot) m.rotation.set(...rot); body.add(m); return m; };
    if (b.def.modelo === 'matriarca') {
      add(GEO.oct, M.shell, [r * 0.85, r * 1.1, r * 0.95], [0, r * 1.15, 0]);
      b.sac = add(GEO.ico, M.glow, [r * 0.75, r * 0.65, r * 0.8], [0, r * 1.75, -r * 0.55]);
      add(GEO.eye, M.eye, [r * 1.6, r * 1.6, 1], [0, r * 1.25, r * 0.8]);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; b.legs.push(add(GEO.leg, M.flesh, [1.3, 1.3, r * 0.9], [Math.cos(a) * r * 0.75, r * 0.45, Math.sin(a) * r * 0.75], [0.5, -a + Math.PI / 2, 0])); }
    } else if (b.def.modelo === 'ariete') {
      add(GEO.seg, M.shell, [r * 1.05, r * 0.7, r * 1.25], [0, r * 0.8, 0]);
      add(GEO.plate, M.shell, [r * 1.3, r * 1.7, r * 0.7], [0, r * 0.9, r * 1.0], [1.35, 0, 0]);
      for (let k = 0; k < 4; k++) add(GEO.plate, M.flesh, [r * 0.55, r * 0.8, r * 0.55], [(k % 2 ? 1 : -1) * r * 0.35, r * 1.3, -r * 0.4 + (k >> 1) * r * 0.5], [-0.5, 0, (k % 2 ? -1 : 1) * 0.4]);
      for (const sd of [-1, 1]) add(GEO.eye, M.eye, [r, r, 1], [sd * r * 0.35, r * 0.95, r * 1.2]);
      b.glowBand = add(GEO.pust, M.glow, [r * 1.6, r * 0.25, r * 0.3], [0, r * 1.05, -r * 0.2]);
      for (let k = 0; k < 6; k++) { const sd = k < 3 ? -1 : 1, z = ((k % 3) - 1) * r * 0.7; b.legs.push(add(GEO.leg, M.flesh, [1.4, 1.4, r * 0.8], [sd * r * 1.0, r * 0.35, z], [0.4 * sd, Math.PI / 2, 0])); }
    } else { // tejedora
      b.core = add(GEO.ico, M.glow, [r * 0.55, r * 0.55, r * 0.55], [0, r * 1.6, 0]);
      add(GEO.ico, M.shell, [r * 0.8, r * 0.7, r * 0.8], [0, r * 1.6, 0]).material = new THREE.MeshLambertMaterial({ color: M.shell.color, flatShading: true, transparent: true, opacity: 0.55 });
      for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU, s = add(GEO.oct, M.flesh, [r * 0.22, r * 0.6, r * 0.22], [Math.cos(a) * r * 1.2, r * 1.6, Math.sin(a) * r * 1.2]); b.legs.push(s); s.userData.a = a; }
      for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; add(GEO.plate, M.flesh, [r * 0.2, r * 0.9, r * 0.2], [Math.cos(a) * r * 0.4, r * 1.05, Math.sin(a) * r * 0.4], [Math.PI + Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3]); }
      add(GEO.eye, M.eye, [r, r, 1], [0, r * 1.7, r * 0.6]);
    }
    shadow(g); scene.add(g);
    const part = { g, r, zone: 'cuerpo', i: 0, mand: [], fixed: true }; part.t = makeTarget(b, part); b.parts = [part];
  }
  function layoutBody(b, dt) {
    const fl = b.def.flota ? 0.6 + Math.sin(G.time * 2.5) * 0.25 : 0;
    b.root.position.set(b.x, b.y + fl, b.z); b.root.rotation.y = Math.PI / 2 - b.ang;
    const p = b.parts[0]; p.t.x = b.x; p.t.z = b.z; p.up = b.y > -1;
    const moving = b.moving ? 1 : 0.2;
    b.legs.forEach((l, k) => { if (l.userData.a !== undefined) { const a = l.userData.a + G.time * 1.6, r = b.def.radio; l.position.set(Math.cos(a) * r * 1.2, r * 1.6 + Math.sin(G.time * 3 + k) * 0.2, Math.sin(a) * r * 1.2); l.rotation.y = -a; } else l.rotation.x += Math.sin(G.time * 12 + k * 1.7) * 0.02 * moving; });
    if (b.sac) b.sac.scale.setScalar(b.def.radio * (0.72 + Math.sin(G.time * (b.act ? 12 : 4)) * 0.06));
    if (b.core) b.core.rotation.y += dt * 2;
    if (b.glowBand) b.glowBand.visible = b.stunT > 0 || Math.sin(G.time * 8) > 0;
    b.body.rotation.z = b.stunT > 0 ? Math.sin(G.time * 10) * 0.12 : 0;
    b.mats.shell.emissive.setHex(b.flash > 0 ? 0x553333 : b.stunT > 0 ? 0x333300 : 0); if (b.flash > 0) b.flash -= dt;
  }

  /* ---------- creación ---------- */
  function scaleOf() { const e = G.evo || 0; return { hp: 1 + e * GEN.vidaPorEvolucion, dm: 1 + e * GEN.danioPorEvolucion }; }
  function makeBoss(def, x, z, colossus, lair = null) {
    const sc = scaleOf(), mats = matsOf(def);
    const b = { def, colossus, mini: !colossus, x, z, y: 0, vy: 0, ang: rand(TAU), rot: 0, mats, hp: def.vida * sc.hp, maxHp: def.vida * sc.hp, dm: sc.dm, state: 'idle', act: null, cds: def.ataques.map(() => rand(1, 3)), gap: 2,
      lair: lair || { x, z }, terr: def.territorio || 0, goal: null, goalT: 0, flash: 0, stunT: 0, biteT: 0, spinT: 0, burst: null, lavaT: 0, lavaK: 0, hitT: 0, angryT: 0, structT: 0, moving: true, contactT: 0, seen: false, dmgDone: 0 };
    if (def.forma === 'gusano') buildWorm(b); else if (def.forma === 'estrella') buildStar(b); else buildBody(b);
    bosses.push(b);
    return b;
  }
  function placeLairs() {
    lairs = D.colosos.map((def) => {
      const want = (def.angulo * Math.PI) / 180;
      let best = null, bd = Infinity;
      for (const h of api.hexes) { if (h.ring !== def.anillo) continue; const d = Math.abs(angDiff(Math.atan2(h.z, h.x), want)); if (d < bd) { bd = d; best = h; } }
      return { def, x: best ? best.x : Math.cos(want) * def.anillo * 19, z: best ? best.z : Math.sin(want) * def.anillo * 19, hex: best, boss: null, done: false };
    });
  }
  function wake(L, quiet = false) {
    if (L.boss || L.done) return;
    const b = makeBoss(L.def, L.x, L.z, true, L); L.boss = b; b.y = -6; b.vy = 0; b.state = 'emerge'; b.emergeT = 1.6;
    if (!quiet) {
      api.banner(`Un coloso despierta: ${L.def.nombre}`, `${L.def.titulo} · su territorio está marcado en el minimapa`, false, 3.2);
      api.sfx('horn'); api.sfx('wave'); G.shake = Math.max(G.shake, 0.6);
    }
  }
  function spawnMini(def, x, z) {
    const b = makeBoss(def, x, z, false); b.state = 'hunt'; b.y = def.forma === 'gusano' ? -4 : 0; b.vy = def.forma === 'gusano' ? 12 : 0;
    if (def.forma !== 'gusano') { b.root.scale.setScalar(0.05); b.growT = 0.6; }
    api.emit(x, 0.5, z, 40, [b.mats.glowC, 0x1a0a22, 0xffffff], { speed: 6, up: 7, life: 0.9, size: 0.28 }); api.ring(x, z, 5, b.mats.glowC, 0.6);
    api.banner(`Minijefe: ${def.nombre}`, def.titulo, false, 2.4); api.sfx('horn');
    return b;
  }

  /* ---------- avisos en el suelo ---------- */
  function teleMat(c, o) { return basic(c, { transparent: true, opacity: o, depthWrite: false }); }
  function teleCircle(x, z, r, dur, onEnd, c = 0xff3a3a) {
    const g = new THREE.Group(), edge = new THREE.Mesh(GEO.ringEdge, teleMat(c, 0.75)), fill = new THREE.Mesh(GEO.disc, teleMat(c, 0.22));
    g.add(edge, fill); g.position.set(x, 0.12, z); edge.scale.setScalar(r); fill.scale.setScalar(0.01); g.renderOrder = 2; scene.add(g);
    teles.push({ g, edge, fill, kind: 'c', r, t: 0, dur, onEnd, x, z });
  }
  function teleRect(x, z, ang, len, wid, dur, onEnd, c = 0xff3a3a) {
    const g = new THREE.Group(), edge = new THREE.Mesh(GEO.rect, teleMat(c, 0.2)), fill = new THREE.Mesh(GEO.rect, teleMat(c, 0.22));
    g.add(edge, fill); g.position.set(x, 0.12, z); g.rotation.y = Math.PI / 2 - ang; edge.scale.set(wid, 1, len); fill.scale.set(wid, 1, 0.01); scene.add(g);
    const T = { g, edge, fill, kind: 'r', len, wid, t: 0, dur, onEnd, x, z, ang }; teles.push(T); return T;
  }
  function updateTeles(dt) {
    for (let k = teles.length - 1; k >= 0; k--) {
      const T = teles[k]; T.t += dt; const f = Math.min(1, T.t / T.dur);
      if (T.kind === 'c') T.fill.scale.setScalar(Math.max(0.01, T.r * f)); else T.fill.scale.set(T.wid, 1, Math.max(0.01, T.len * f));
      T.edge.material.opacity = (T.kind === 'c' ? 0.55 : 0.15) + Math.sin(T.t * 18) * 0.15;
      if (T.t >= T.dur) { killTele(T); teles.splice(k, 1); T.onEnd?.(); }
    }
  }
  function killTele(T) { scene.remove(T.g); T.edge.material.dispose(); T.fill.material.dispose(); }
  const inRect = (px, pz, x, z, ang, len, wid) => { const dx = px - x, dz = pz - z, along = dx * Math.cos(ang) + dz * Math.sin(ang), side = -dx * Math.sin(ang) + dz * Math.cos(ang); return along > -0.5 && along < len && Math.abs(side) < wid / 2 + 0.4; };

  /* ---------- golpes ---------- */
  function hitArea(b, x, z, r, dmg, fx = true) {
    if (hyp(P.x - x, P.z - z) < r + 0.4) api.hurtPlayer(dmg * b.dm, 'hit');
    api.hitStructures(x, z, r, dmg * b.dm * 2);
    if (fx) { api.ring(x, z, r, b.mats.glowC, 0.5); api.emit(x, 0.6, z, 26, [b.mats.glowC, 0x2a1a14, 0x6b625c], { speed: 7, up: 8, life: 0.8, size: 0.3 }); }
  }
  function shoot(b, x, z, ang, spd, dmg, y = 1.2, life = 3.2) {
    const m = new THREE.Mesh(GEO.shot, shotMat(b.mats.glowC)); m.position.set(x, y, z); scene.add(m);
    shots.push({ m, x, z, y, vx: Math.cos(ang) * spd, vz: Math.sin(ang) * spd, dmg: dmg * b.dm, life });
  }
  function hazard(b, x, z, r, dps, life) {
    const m = new THREE.Mesh(GEO.disc, teleMat(b.mats.glowC, 0.3)); m.position.set(x, 0.1, z); m.scale.setScalar(r); scene.add(m);
    hazards.push({ m, x, z, r, dps: dps * b.dm, life, max: life, tick: 0, c: b.mats.glowC });
  }
  function updateShots(dt) {
    for (let k = shots.length - 1; k >= 0; k--) {
      const s = shots[k]; s.life -= dt; s.x += s.vx * dt; s.z += s.vz * dt; s.m.position.set(s.x, s.y, s.z); s.m.rotation.y += dt * 8;
      let dead = s.life <= 0;
      if (!dead && hyp(P.x - s.x, P.z - s.z) < 0.75) { api.hurtPlayer(s.dmg, 'hit'); dead = true; }
      if (dead) { api.emit(s.x, s.y, s.z, 4, [shotColor(s), 0x1a0a22], { speed: 2, up: 2, life: 0.3 }); scene.remove(s.m); shots.splice(k, 1); }
    }
    for (let k = hazards.length - 1; k >= 0; k--) {
      const h = hazards[k]; h.life -= dt; h.tick -= dt;
      h.m.material.opacity = 0.3 * Math.min(1, h.life / 0.8) + Math.sin(G.time * 6 + k) * 0.05;
      if (Math.random() < dt * 6) api.emit(h.x + rand(-h.r, h.r) * 0.7, 0.2, h.z + rand(-h.r, h.r) * 0.7, 1, [h.c, 0x2a1a14], { speed: 0.4, up: 2.5, life: 0.6, grav: -1, size: 0.14 });
      if (h.tick <= 0 && hyp(P.x - h.x, P.z - h.z) < h.r) { h.tick = 0.5; api.hurtPlayer(h.dps * 0.5, 'corr'); }
      if (h.life <= 0) { scene.remove(h.m); h.m.material.dispose(); hazards.splice(k, 1); }
    }
  }
  const shotColor = (s) => s.m.material.color.getHex();

  /* ---------- ataques ---------- */
  const lost = (b) => 1 - b.hp / b.maxHp;
  const head = (b) => b.parts[0];
  function pickAttack(b, dist) {
    const opts = [];
    b.def.ataques.forEach((a, i) => {
      if (b.cds[i] > 0 || lost(b) < (a.desde || 0)) return;
      if (a.alcance && (dist < a.alcance[0] || dist > a.alcance[1])) return;
      if ((a.tipo === 'aliento' || a.tipo === 'andanada' || a.tipo === 'embestida') && b.y < -0.5) return;
      if (a.tipo === 'rastroLava' && b.lavaT > 0) return;
      if (a.tipo === 'golpeBrazo' && !b.arms.some((x) => x.alive)) return;
      opts.push([a, i]);
    });
    if (!opts.length) return null;
    let r = rand(opts.reduce((t, [a]) => t + a.peso, 0)); for (const o of opts) { r -= o[0].peso; if (r <= 0) return o; } return opts[0];
  }
  function startAttack(b, a, i, tx, tz) {
    b.cds[i] = a.cd * rand(0.85, 1.15); b.gap = b.colossus ? 1.4 : 1.1;
    const hx = b.x, hz = b.z, toP = Math.atan2(tz - hz, tx - hx);
    switch (a.tipo) {
      case 'emboscada': b.act = { tipo: 'dive', a, tx, tz, t: 0 }; break;
      case 'aliento': b.act = { tipo: 'wind', t: 0.55, then: () => { const n = a.proyectiles, ang = Math.atan2(P.z - b.z, P.x - b.x); for (let k = 0; k < n; k++) shoot(b, b.x + Math.cos(b.ang) * head(b).r, b.z + Math.sin(b.ang) * head(b).r, ang + (n > 1 ? (k / (n - 1) - 0.5) * a.abanico : 0), a.velocidad, a.danio, 1.4); api.sfx('spit'); b.biteT = 0.4; } }; b.biteT = 0.6; break;
      case 'abanico': b.act = { tipo: 'wind', t: 0.45, then: () => { const n = a.proyectiles, ang = Math.atan2(P.z - b.z, P.x - b.x); for (let k = 0; k < n; k++) shoot(b, b.x, b.z, ang + (k / (n - 1) - 0.5) * a.abanico, a.velocidad, a.danio, 1.8); api.sfx('spit'); } }; break;
      case 'rastroLava': b.lavaT = a.duracion; b.lavaK = a.duracion / a.charcos; b.lavaA = a; break;
      case 'lluviaMagma': case 'mortero': {
        for (let k = 0; k < a.golpes; k++) {
          const ang = rand(TAU), d = k === 0 ? 0 : rand(2, a.dispersion), x = P.x + Math.cos(ang) * d + P.vx * 0.4, z = P.z + Math.sin(ang) * d + P.vz * 0.4;
          setTimeout(() => {}, 0);
          teleCircle(x, z, a.radio, a.aviso + k * 0.12, () => { if (b.state === 'gone') return; hitArea(b, x, z, a.radio, a.danio); api.sfx('boom'); if (a.charco) hazard(b, x, z, a.radio * 0.9, a.charco.dps, a.charco.duracion); });
        }
        if (b.sac) b.biteT = 1; api.sfx('spit'); break;
      }
      case 'andanada': {
        const pus = b.parts.filter((s) => s.zone === 'pustula' && s.up); let k = 0;
        for (const s of pus) for (let j = 0; j < a.porPustula; j++) { const d = k++ * 0.06; b.queue = b.queue || []; b.queue.push({ t: d, fn: () => { const ang = Math.atan2(P.z - s.t.z, P.x - s.t.x) + rand(-0.25, 0.25); shoot(b, s.t.x, s.t.z, ang, a.velocidad, a.danio, s.r + 0.6); } }); }
        api.sfx('spit'); break;
      }
      case 'embestida': {
        const T = teleRect(hx, hz, toP, a.distancia, head(b).r * 2.2, a.aviso);
        b.act = { tipo: 'aim', t: a.aviso, ang: toP, then: () => { b.act = { tipo: 'charge', ang: toP, left: a.distancia, spd: a.velocidad, dmg: a.danio }; api.sfx('dash'); } }; b.biteT = a.aviso + 0.6; void T; break;
      }
      case 'enjambre': {
        const from = b.def.forma === 'estrella' ? b.parts.filter((s) => s.zone === 'brazo' && s.k === s.arm.segs.length - 1 && s.arm.alive) : b.parts.filter((s) => s.zone === 'pustula' || s.zone === 'cuerpo');
        const src = from.length ? from : b.parts;
        for (let k = 0; k < a.crias; k++) { const s = src[k % src.length]; api.spawnEnemy(pickW(a.tipos), s.t.x + rand(-1, 1), s.t.z + rand(-1, 1)); }
        api.emit(b.x, 1, b.z, 20, [b.mats.glowC, 0x1a0a22], { speed: 4, up: 5, life: 0.6 }); api.sfx('nest'); break;
      }
      case 'golpeBrazo': {
        const alive = b.arms.filter((x) => x.alive).sort((p, q) => Math.abs(angDiff(p.a + b.rot, toP)) - Math.abs(angDiff(q.a + b.rot, toP)));
        const n = Math.min(alive.length, Math.round(rand(a.brazos[0], a.brazos[1] + 0.49)));
        b.frozen = a.aviso + 0.5;
        for (let k = 0; k < n; k++) {
          const arm = alive[k], ang = arm.a + b.rot; arm.liftT = a.aviso; arm.liftTarget = 0.7;
          teleRect(b.x, b.z, ang, a.largo, a.ancho, a.aviso + k * 0.15, () => {
            if (b.state !== 'hunt' && b.state !== 'idle') return; arm.liftT = 0.3; arm.liftTarget = -0.12;
            if (inRect(P.x, P.z, b.x, b.z, ang, a.largo, a.ancho)) api.hurtPlayer(a.danio * b.dm, 'hit');
            for (let d = 2; d < a.largo; d += 2.5) { const x = b.x + Math.cos(ang) * d, z = b.z + Math.sin(ang) * d; api.emit(x, 0.4, z, 5, [b.mats.glowC, 0x3a1c22, 0x6b625c], { speed: 4, up: 6, life: 0.6, size: 0.26 }); api.hitStructures(x, z, a.ancho / 2, a.danio * b.dm * 2); }
            api.sfx('boom'); G.shake = Math.max(G.shake, 0.45);
          });
        }
        break;
      }
      case 'giro': b.spinT = a.duracion; b.spinA = a; api.sfx('wave'); break;
      case 'esporas': {
        if (!a.espiral) { for (let k = 0; k < a.proyectiles; k++) shoot(b, b.x, b.z, (k / a.proyectiles) * TAU + b.rot, a.velocidad, a.danio, 1.6, 4); api.sfx('spit'); }
        else b.burst = { left: a.proyectiles, t: 0, ang: rand(TAU), a };
        break;
      }
      case 'cargas': b.act = { tipo: 'chargeSeq', a, n: a.veces, t: 0 }; nextCharge(b); break;
      case 'pisoton': b.act = { tipo: 'wind', t: a.aviso, then: () => { hitArea(b, b.x, b.z, a.radio, a.danio); api.sfx('boom'); G.shake = Math.max(G.shake, 0.4); } }; teleCircle(b.x, b.z, a.radio, a.aviso, null); break;
      case 'parpadeo': {
        api.emit(b.x, 1.5, b.z, 24, [b.mats.glowC, 0xffffff], { speed: 5, up: 3, life: 0.5 }); b.root.visible = false;
        const ang = rand(TAU), d = rand(a.distancia[0], a.distancia[1]), x = P.x + Math.cos(ang) * d, z = P.z + Math.sin(ang) * d;
        b.act = { tipo: 'blink', t: 0.6, x, z }; teleCircle(x, z, a.radio, 0.6, () => { b.x = x; b.z = z; b.root.visible = true; hitArea(b, x, z, a.radio, a.danio); api.sfx('zap'); });
        break;
      }
      case 'grietas':
        for (let k = 0; k < a.cantidad; k++) { const ang = rand(TAU), d = k === 0 ? 0 : rand(2, a.dispersion), x = P.x + Math.cos(ang) * d, z = P.z + Math.sin(ang) * d; teleCircle(x, z, a.radio, a.aviso, () => { hazard(b, x, z, a.radio, a.dps, a.duracion); api.sfx('zap'); }, b.mats.glowC); }
        break;
    }
  }
  function nextCharge(b) {
    const A = b.act, a = A.a, ang = Math.atan2(P.z - b.z, P.x - b.x);
    teleRect(b.x, b.z, ang, a.distancia, b.def.radio * 2, a.aviso);
    A.sub = 'aim'; A.t = a.aviso; A.ang = ang; b.ang = ang;
  }

  /* ---------- comportamiento ---------- */
  function steer(b, tx, tz, spd, turn, dt) {
    const want = Math.atan2(tz - b.z, tx - b.x); b.ang += clamp(angDiff(b.ang, want), -turn * dt, turn * dt);
    b.x += Math.cos(b.ang) * spd * dt; b.z += Math.sin(b.ang) * spd * dt;
  }
  function playerInTerritory(b, mul = 1) { return hyp(P.x - b.lair.x, P.z - b.lair.z) < b.terr * mul; }
  function structureTarget(b) { // estructuras dentro del territorio
    let best = null, bd = Infinity;
    for (const s of api.structures()) { const d = hyp(s.x - b.lair.x, s.z - b.lair.z); if (d < b.terr && d < bd) { bd = d; best = s; } }
    return best;
  }
  function updateWormBoss(b, dt) {
    const V = b.def.velocidad, A = b.act;
    // altura: emerger con salto, sumergirse, quedarse en superficie
    if (b.vy !== 0 || b.y > 0.01) { b.vy -= 30 * dt; b.y += b.vy * dt; if (b.y <= 0 && b.vy < 0) { b.y = 0; b.vy = 0; } }
    if (A && A.tipo === 'dive') {
      A.t += dt;
      if (!A.under) { b.y = Math.max(-head(b).r * 3.2, b.y - dt * 7); steer(b, A.tx, A.tz, V.caza * 1.1, V.giro * 1.4, dt); if (b.y <= -head(b).r * 3) A.under = true; }
      else if (!A.tele) {
        A.tx = P.x; A.tz = P.z; if (b.colossus && A.structure) { A.tx = A.structure.x; A.tz = A.structure.z; }
        steer(b, A.tx, A.tz, V.bajoTierra, V.giro * 3, dt);
        if (Math.random() < dt * 30) api.emit(b.x + rand(-1, 1), 0.2, b.z + rand(-1, 1), 2, [0x5a4a3a, 0x2a1a14, b.mats.glowC], { speed: 2, up: 4, life: 0.6, size: 0.25 });
        if (hyp(A.tx - b.x, A.tz - b.z) < 2 || A.t > 5) {
          A.tele = true; const x = A.tx, z = A.tz, a = A.a;
          teleCircle(x, z, a.radio, a.aviso, () => {
            b.x = x; b.z = z; b.y = -head(b).r * 2; b.vy = 17; b.act = null; b.biteT = 1.2;
            hitArea(b, x, z, a.radio, a.danio); api.sfx('boom'); api.sfx('nest'); G.shake = Math.max(G.shake, b.colossus ? 0.9 : 0.5);
          });
        }
      } else { // bajo el aviso, rondando sin salir
        b.ang += dt * 3; b.x += Math.cos(b.ang) * 1.5 * dt; b.z += Math.sin(b.ang) * 1.5 * dt;
        if (Math.random() < dt * 30) api.emit(A.tx + rand(-1.5, 1.5), 0.2, A.tz + rand(-1.5, 1.5), 2, [0x5a4a3a, b.mats.glowC], { speed: 3, up: 5, life: 0.5, size: 0.22 });
      }
      return;
    }
    if (A && A.tipo === 'aim') { A.t -= dt; b.ang += clamp(angDiff(b.ang, A.ang), -4 * dt, 4 * dt); b.x += Math.cos(b.ang) * 0.6 * dt; b.z += Math.sin(b.ang) * 0.6 * dt; if (A.t <= 0) A.then(); return; }
    if (A && A.tipo === 'charge') {
      const st = Math.min(A.left, A.spd * dt); A.left -= st; b.ang = A.ang; b.x += Math.cos(A.ang) * st; b.z += Math.sin(A.ang) * st; b.chargeDmg = A.dmg;
      if (Math.random() < dt * 40) api.emit(b.x, 0.3, b.z, 2, [0x5a4a3a, b.mats.glowC], { speed: 3, up: 3, life: 0.4 });
      api.hitStructures(b.x, b.z, head(b).r + 0.5, A.dmg * b.dm * dt * 4);
      if (A.left <= 0) { b.act = null; b.chargeDmg = 0; }
      return;
    }
    if (A && A.tipo === 'wind') { A.t -= dt; steer(b, P.x, P.z, V.patrulla * 0.4, V.giro, dt); if (A.t <= 0) { b.act = null; A.then(); } return; }
    // moverse
    const hunting = b.state === 'hunt';
    if (b.y < 0) b.y = Math.min(0, b.y + dt * 6);
    if (hunting) {
      const d = hyp(P.x - b.x, P.z - b.z);
      if (d < 4 && Math.random() < dt) { b.goal = null; } // pasa de largo y se da la vuelta, como un gusano
      steer(b, P.x, P.z, d < 6 ? V.caza * 0.8 : V.caza, V.giro, dt);
    } else if (b.state === 'raze' && b.structure) {
      steer(b, b.structure.x, b.structure.z, V.caza * 0.8, V.giro, dt);
      if (hyp(b.structure.x - b.x, b.structure.z - b.z) < head(b).r + b.structure.r + 0.6) { b.biteT = 0.3; b.structT -= dt; if (b.structT <= 0) { b.structT = 0.5; api.hitStructures(b.x, b.z, head(b).r + 1, b.def.contacto * b.dm * 2); api.emit(b.x, 0.8, b.z, 8, [b.mats.glowC, 0x4a4b5e], { speed: 4, up: 4, life: 0.5 }); } }
    } else {
      b.goalT -= dt;
      if (!b.goal || b.goalT <= 0 || hyp(b.goal[0] - b.x, b.goal[1] - b.z) < 3) { const a = rand(TAU), r = rand(0.2, 0.8) * (b.terr || 8); b.goal = [b.lair.x + Math.cos(a) * r, b.lair.z + Math.sin(a) * r]; b.goalT = 8; }
      steer(b, b.goal[0], b.goal[1], V.patrulla, V.giro, dt);
    }
    if (b.lavaT > 0) { b.lavaT -= dt; b.lavaK -= dt; if (b.lavaK <= 0) { const a = b.lavaA; b.lavaK = a.duracion / a.charcos; const s = b.parts[1 + Math.floor(rand(b.parts.length - 2))]; if (s.up) hazard(b, s.t.x, s.t.z, a.radio, a.dps, 7); } }
  }
  function updateStarBoss(b, dt) {
    const V = b.def.velocidad;
    if (b.frozen > 0) b.frozen -= dt;
    if (b.y < 0) b.y = Math.min(0, b.y + dt * 5);
    if (b.spinT > 0) { b.spinT -= dt; b.rot += b.spinA.velocidad * dt; steer(b, P.x, P.z, V.caza * 1.4, 3, dt); if (Math.random() < dt * 20) { const arm = b.arms[Math.floor(rand(b.arms.length))]; if (arm.alive) { const s = arm.segs[arm.segs.length - 1]; api.emit(s.t.x, 0.4, s.t.z, 2, [b.mats.glowC, 0x6b625c], { speed: 3, up: 3, life: 0.5 }); } } return; }
    if (b.frozen > 0) return;
    b.rot += V.giro * dt * (b.state === 'hunt' ? 1 : 0.5);
    const tx = b.state === 'hunt' ? P.x : b.state === 'raze' && b.structure ? b.structure.x : b.goal?.[0] ?? b.lair.x, tz = b.state === 'hunt' ? P.z : b.state === 'raze' && b.structure ? b.structure.z : b.goal?.[1] ?? b.lair.z;
    const d = hyp(tx - b.x, tz - b.z);
    if (b.state !== 'hunt' && b.state !== 'raze') { b.goalT -= dt; if (!b.goal || b.goalT <= 0 || d < 2) { const a = rand(TAU), r = rand(0.1, 0.5) * b.terr; b.goal = [b.lair.x + Math.cos(a) * r, b.lair.z + Math.sin(a) * r]; b.goalT = 10; } }
    if (d > 6) { const sp = b.state === 'hunt' ? V.caza : V.patrulla; b.x += ((tx - b.x) / d) * sp * dt; b.z += ((tz - b.z) / d) * sp * dt; }
    if (b.state === 'raze' && b.structure && d < 10) { b.structT -= dt; if (b.structT <= 0) { b.structT = 1; api.hitStructures(b.structure.x, b.structure.z, 3, b.def.contacto * b.dm * 3); } }
    if (b.burst) { const B = b.burst; B.t -= dt; while (B.t <= 0 && B.left > 0) { B.t += 0.05; B.ang += B.a.espiral * 0.12; for (const o of [0, Math.PI]) shoot(b, b.x, b.z, B.ang + o, B.a.velocidad, B.a.danio, 1.6, 4); B.left -= 2; } if (B.left <= 0) b.burst = null; }
  }
  function updateBodyBoss(b, dt) {
    const V = b.def.velocidad, A = b.act;
    if (b.growT > 0) { b.growT -= dt; b.root.scale.setScalar(clamp(1 - b.growT / 0.6, 0.05, 1)); }
    b.moving = false;
    if (b.stunT > 0) { b.stunT -= dt; if (Math.random() < dt * 8) api.emit(b.x + rand(-1, 1), b.def.radio * 2.2, b.z + rand(-1, 1), 1, [0xffe46a, 0xffffff], { speed: 1, up: 1, life: 0.5, size: 0.14 }); return; }
    if (A && A.tipo === 'wind') { A.t -= dt; if (A.t <= 0) { b.act = null; A.then(); } return; }
    if (A && A.tipo === 'blink') { A.t -= dt; if (A.t <= 0) b.act = null; return; }
    if (A && A.tipo === 'chargeSeq') {
      if (A.sub === 'aim') { A.t -= dt; b.body.position.z = -Math.abs(Math.sin(G.time * 20)) * 0.2; if (A.t <= 0) { A.sub = 'go'; A.left = A.a.distancia; api.sfx('dash'); } return; }
      const st = Math.min(A.left, A.a.velocidad * dt); A.left -= st; b.x += Math.cos(A.ang) * st; b.z += Math.sin(A.ang) * st; b.moving = true; b.chargeDmg = A.a.danio;
      if (!api.walkable(b.x, b.z)) { b.x -= Math.cos(A.ang) * st; b.z -= Math.sin(A.ang) * st; A.left = 0; G.shake = Math.max(G.shake, 0.4); api.sfx('boom'); }
      api.hitStructures(b.x, b.z, b.def.radio + 0.4, A.a.danio * b.dm * dt * 4);
      if (Math.random() < dt * 40) api.emit(b.x, 0.3, b.z, 2, [0x8a6a4a, b.mats.glowC], { speed: 3, up: 3, life: 0.4 });
      if (A.left <= 0) { b.chargeDmg = 0; A.n--; if (A.n > 0) nextCharge(b); else { b.act = null; b.stunT = A.a.aturdido; b.stunMul = A.a.multAturdido; api.dmgNum(b.x, b.def.radio * 2.4, b.z, '¡Aturdido!', 'big'); } }
      return;
    }
    const d = hyp(P.x - b.x, P.z - b.z), want = V.distancia || 0;
    b.ang = Math.atan2(P.z - b.z, P.x - b.x);
    let mx = 0, mz = 0;
    if (d > want + 1.5) { mx = Math.cos(b.ang); mz = Math.sin(b.ang); } else if (want && d < want - 2) { mx = -Math.cos(b.ang); mz = -Math.sin(b.ang); }
    if (want) { const s = Math.sin(G.time * 0.7 + b.maxHp) > 0 ? 1 : -1; mx += -Math.sin(b.ang) * 0.5 * s; mz += Math.cos(b.ang) * 0.5 * s; }
    const ml = hyp(mx, mz);
    if (ml > 0.01) { const nx = b.x + (mx / ml) * V.caza * dt, nz = b.z + (mz / ml) * V.caza * dt; if (api.walkable(nx, nz) || b.def.flota) { b.x = nx; b.z = nz; b.moving = true; } }
  }

  /* ---------- daño recibido ---------- */
  function damage(t, dmg, crit = false) {
    const b = t.owner, part = t.part;
    if (!b || b.state === 'dying' || b.state === 'gone' || b.state === 'emerge' || !part.up) return;
    const Z = b.def.danioZonas || {};
    let m = 1;
    if (b.def.forma === 'estrella') m = part.zone === 'centro' ? Math.min(1.25, Z.centroConBrazos + Z.porBrazoPerdido * b.arms.filter((a) => !a.alive).length) : Z.brazo;
    else if (b.def.forma === 'gusano') m = Z[part.zone] ?? 1;
    if (b.stunT > 0) m *= b.stunMul || 1.5;
    const d = Math.min(dmg * m, b.maxHp * GEN.golpeMaximo);
    b.hp -= d; b.flash = 0.08; b.hitT = 4;
    if (b.state === 'idle' || b.state === 'raze') b.state = 'hunt';
    if (part.arm) { part.arm.hp -= d; if (part.arm.alive && part.arm.hp <= 0) loseArm(b, part.arm); }
    api.dmgNum(t.x, 1.4 + t.r * 1.2, t.z, Math.round(d), crit || m >= 1.5 ? 'big' : '');
    api.sfx('hit');
    if (b.hp <= 0) die(b);
  }
  function loseArm(b, arm) {
    arm.alive = false;
    for (const s of arm.segs) api.emit(s.t.x, 1, s.t.z, 14, [b.mats.glowC, 0x3a1c22, 0x6b625c], { speed: 5, up: 6, life: 0.8, size: 0.3 });
    api.banner('¡Brazo arrancado!', `${b.def.nombre}: su centro queda más expuesto`, true, 1.8); api.sfx('nest'); G.shake = Math.max(G.shake, 0.6);
  }
  function die(b) {
    b.state = 'dying'; b.dieT = 0; b.act = null; b.spinT = 0;
    if (b.colossus) { G.flash = 0.6; G.shake = 1; api.sfx('horn'); }
  }
  function updateDying(b, dt) {
    b.dieT += dt; const n = b.parts.length, per = (b.colossus ? 2.4 : 0.8) / n;
    while ((b.dieK || 0) < n && b.dieT > (b.dieK || 0) * per) {
      const s = b.parts[b.def.forma === 'gusano' ? n - 1 - (b.dieK || 0) : b.dieK || 0]; b.dieK = (b.dieK || 0) + 1;
      api.emit(s.t.x, 1, s.t.z, b.colossus ? 30 : 18, [b.mats.glowC, 0xffffff, 0x2a1a14], { speed: 7, up: 8, life: 0.9, size: 0.32 }); api.ring(s.t.x, s.t.z, s.r * 2.5, b.mats.glowC, 0.5); api.sfx('boom');
      if (s.g !== b.root) s.g.visible = false; G.shake = Math.max(G.shake, b.colossus ? 0.5 : 0.3);
    }
    if (b.dieK >= n) { reward(b); remove(b); }
  }
  function reward(b) {
    const R = b.def.recompensa, e = 1 + (G.evo || 0), x = b.x, z = b.z;
    for (let k = 0; k < R.cofres; k++) { const a = (k / R.cofres) * TAU; api.dropGem(x + Math.cos(a) * 2, z + Math.sin(a) * 2, 0, 'chest'); }
    for (let k = 0; k < R.gemas; k++) api.dropGem(x + rand(-3, 3), z + rand(-3, 3), 6 * e, 'big');
    api.dropGem(x, z + 1, 0, 'heart');
    api.earn(Math.round(R.esencia * e)); api.earnEcos(R.ecos); api.purifyCircle(x, z, R.purifica);
    api.ring(x, z, R.purifica, 0x5cf2c8, 1); api.emit(x, 1.5, z, 80, [0x5cf2c8, 0xffd36a, 0xffffff], { speed: 10, up: 10, life: 1.2, size: 0.3 });
    api.dmgNum(x, 3.5, z, `+${Math.round(R.esencia * e)} esencia`, 'ess');
    if (b.colossus) {
      const T = R.trofeo; P.dmgMul += T.danio; P.maxHp += T.vida; P.hp += T.vida; S.trophies.push(T.nombre); S.killed.push(b.def.id);
      if (b.lair) b.lair.done = true;
      api.banner(`¡${b.def.nombre} abatido!`, `Trofeo: ${T.nombre} · +${Math.round(T.danio * 100)} % de daño y +${T.vida} de vida máxima para el resto de la partida`, true, 4);
      api.sfx('clear'); api.sfx('nest'); G.flash = 0.9;
    } else {
      api.banner(`¡${b.def.nombre} derrotada!`.replace('derrotada', b.def.id === 'larva' || b.def.id === 'ariete' ? 'derrotado' : 'derrotada'), `+${R.cofres} cofre · ${Math.round(R.esencia * e)} esencia · ${R.ecos} ecos`, true, 2.2);
      api.sfx('clear');
    }
    G.bossKills = (G.bossKills || 0) + 1;
  }
  function remove(b) {
    b.state = 'gone';
    if (b.root) scene.remove(b.root); for (const s of b.parts) scene.remove(s.g);
    bosses.splice(bosses.indexOf(b), 1);
  }

  /* ---------- bucle ---------- */
  function update(dt) {
    // despertar colosos cuando su región se abre
    wakeT -= dt;
    if (wakeT <= 0) { wakeT = 1; for (const L of lairs) if (!L.boss && !L.done && !api.locked(L.x, L.z)) wake(L); }
    // minijefes errantes
    if (G.phase !== 'build') {
      miniT -= dt;
      if (miniT <= 0) {
        const e = G.evo || 0; miniT = lerp(MJ.intervalo[0], MJ.intervalo[1], clamp(e * 2, 0, 1));
        if (bosses.filter((b) => b.mini).length < MJ.maximo) spawnRandomMini();
      }
    }
    for (const b of [...bosses]) {
      if (b.state === 'dying') { updateDying(b, dt); continue; }
      if (b.state === 'emerge') {
        b.emergeT -= dt;
        if (!b.burst0) { b.burst0 = true; api.emit(b.x, 0.5, b.z, 60, [b.mats.glowC, 0x5a4a3a, 0x2a1a14], { speed: 8, up: 10, life: 1.1, size: 0.35 }); api.ring(b.x, b.z, 8, b.mats.glowC, 0.8); if (b.def.forma === 'gusano') { b.vy = 18; b.y = -5; } }
        if (b.def.forma === 'estrella') { b.y = Math.min(0, b.y + dt * 5); if (Math.random() < dt * 30) api.emit(b.x + rand(-5, 5), 0.3, b.z + rand(-5, 5), 2, [0x5a4a3a, b.mats.glowC], { speed: 3, up: 5, life: 0.6, size: 0.25 }); }
        if (b.emergeT <= 0) b.state = 'idle';
      }
      // estado: territorio (colosos) o caza (minijefes)
      if (b.colossus && b.state !== 'emerge') {
        if (b.hitT > 0) b.hitT -= dt;
        const inT = playerInTerritory(b, b.state === 'hunt' ? b.def.persecucion : 1);
        if (inT || b.hitT > 0) b.state = 'hunt';
        else { const s = structureTarget(b); if (s) { b.state = 'raze'; b.structure = s; } else { b.state = 'idle'; b.structure = null; } }
        if (hyp(b.x - b.lair.x, b.z - b.lair.z) > b.terr * 1.6 && b.state !== 'hunt') b.state = 'idle';
      }
      b.cds.forEach((v, i) => { b.cds[i] = v - dt; }); b.gap -= dt; if (b.biteT > 0) b.biteT -= dt;
      if (b.queue) { for (const q of b.queue) q.t -= dt; for (const q of b.queue.filter((q) => q.t <= 0)) q.fn(); b.queue = b.queue.filter((q) => q.t > 0); }
      if (b.def.forma === 'gusano') updateWormBoss(b, dt); else if (b.def.forma === 'estrella') updateStarBoss(b, dt); else updateBodyBoss(b, dt);
      // atacar
      if ((b.state === 'hunt' || b.state === 'raze') && !b.act && b.gap <= 0 && !(b.spinT > 0) && !(b.frozen > 0) && !(b.stunT > 0)) {
        const tx = b.state === 'raze' && b.structure ? b.structure.x : P.x, tz = b.state === 'raze' && b.structure ? b.structure.z : P.z;
        const o = pickAttack(b, hyp(tx - b.x, tz - b.z));
        if (o && (b.state === 'hunt' || o[0].tipo === 'emboscada' || o[0].tipo === 'golpeBrazo')) { startAttack(b, o[0], o[1], tx, tz); if (b.act && b.act.tipo === 'dive' && b.state === 'raze') b.act.structure = b.structure; }
      }
      // contacto con el cuerpo
      b.contactT -= dt;
      if (b.state !== 'emerge') for (const s of b.parts) {
        if (!s.up || (s.arm && !s.arm.alive)) continue;
        const dx = P.x - s.t.x, dz = P.z - s.t.z, d = hyp(dx, dz), R = s.r + 0.45;
        if (d < R) {
          const dmg = b.chargeDmg || (b.spinT > 0 ? b.spinA.danio : b.def.contacto);
          if (b.contactT <= 0) { api.hurtPlayer(dmg * b.dm, 'hit'); b.contactT = 0.6; }
          if (d > 0.01 && !api.flying()) { const push = (R - d) * 0.6; const nx = P.x + (dx / d) * push, nz = P.z + (dz / d) * push; if (api.walkableP(nx, nz)) { P.x = nx; P.z = nz; } }
        }
      }
      if (b.def.forma === 'gusano') layoutWorm(b, dt); else if (b.def.forma === 'estrella') layoutStar(b, dt); else layoutBody(b, dt);
    }
    updateTeles(dt); updateShots(dt);
    // cámara: más lejos con un coloso cerca
    let z = 1;
    for (const b of bosses) if (b.state !== 'gone' && hyp(b.x - P.x, b.z - P.z) < GEN.barraDistancia) z = Math.max(z, b.colossus ? GEN.zoomCamara : GEN.zoomMinijefe);
    zoomNow = lerp(zoomNow, z, 1 - Math.exp(-dt * 1.5));
    updateBar();
  }
  function spawnRandomMini(id = null) {
    const e = G.evo || 0, list = MJ.tipos.filter((t) => (id ? t.id === id : t.desde <= e));
    if (!list.length) return null;
    let r = rand(list.reduce((a, t) => a + t.peso, 0)), def = list[0]; for (const t of list) { r -= t.peso; if (r <= 0) { def = t; break; } }
    for (let k = 0; k < 30; k++) { const a = rand(TAU), d = id ? 12 : rand(MJ.distancia[0], MJ.distancia[1]), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (api.walkable(x, z)) return spawnMini(def, x, z); }
    return null;
  }

  /* ---------- barra del jefe (HUD) ---------- */
  const css = document.createElement('style');
  css.textContent = `
#boss-bar{position:fixed;left:50%;bottom:116px;transform:translateX(-50%);width:min(620px,52vw);z-index:6;pointer-events:none;font-family:'Barlow',sans-serif;color:#e8e6f0;text-align:center;transition:opacity .3s}
#boss-bar[hidden]{display:block;opacity:0}
#boss-bar .bb-name{font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:20px;letter-spacing:.06em;text-transform:uppercase;text-shadow:0 2px 6px #000}
#boss-bar .bb-name small{display:block;font-family:'Barlow',sans-serif;font-weight:500;font-size:12px;letter-spacing:.02em;text-transform:none;color:#b8b2c8;margin-top:1px}
#boss-bar .bb-track{position:relative;height:10px;margin-top:6px;background:rgba(10,8,18,.85);border:1px solid rgba(255,255,255,.14);border-radius:2px;overflow:hidden}
#boss-bar .bb-lag,#boss-bar .bb-fill{position:absolute;inset:0;transform-origin:left}
#boss-bar .bb-lag{background:#e8d6a0;opacity:.55}
#boss-bar .bb-fill{background:linear-gradient(#ff5a5a,#b0203a)}
#boss-bar.mini .bb-fill{background:linear-gradient(#ffb347,#c06a18)}
#boss-bar .bb-mark{position:absolute;top:0;bottom:0;left:50%;width:1px;background:rgba(255,255,255,.45)}
#boss-bar .bb-sub{font-size:12px;color:#b8b2c8;margin-top:4px;min-height:15px}
.ind.colossus::before{background:#ff3a3a;filter:drop-shadow(0 0 8px #ff3a3a);transform:scale(1.7)}
.ind.miniboss::before{background:#ffb347;filter:drop-shadow(0 0 6px #ffb347);transform:scale(1.3)}`;
  document.head.appendChild(css);
  const bar = document.createElement('div'); bar.id = 'boss-bar'; bar.hidden = true;
  bar.innerHTML = '<div class="bb-name"><span></span><small></small></div><div class="bb-track"><i class="bb-lag"></i><i class="bb-fill"></i><em class="bb-mark"></em></div><div class="bb-sub"></div>';
  document.body.appendChild(bar);
  const bb = { name: bar.querySelector('.bb-name span'), title: bar.querySelector('.bb-name small'), fill: bar.querySelector('.bb-fill'), lag: bar.querySelector('.bb-lag'), sub: bar.querySelector('.bb-sub'), mark: bar.querySelector('.bb-mark'), lagV: 1, cur: null };
  function updateBar() {
    let best = null, bd = Infinity;
    if (G.state === 'play' || G.state === 'paused' || G.state === 'choice' || G.state === 'levelup')
      for (const b of bosses) { if (b.state === 'gone') continue; const d = hyp(b.x - P.x, b.z - P.z) - (b.colossus ? 10 : 0); if (d < GEN.barraDistancia && (b.state === 'hunt' || b.hitT > 0 || b.state === 'dying' || b.mini) && d < bd) { bd = d; best = b; } }
    bar.hidden = !best; if (!best) { bb.cur = null; return; }
    if (bb.cur !== best) { bb.cur = best; bb.lagV = best.hp / best.maxHp; bb.name.textContent = best.def.nombre; bb.title.textContent = best.def.titulo; bar.classList.toggle('mini', best.mini); bb.mark.hidden = !best.colossus; }
    const f = Math.max(0, best.hp / best.maxHp); bb.lagV = Math.max(f, bb.lagV - 0.004); bb.fill.style.transform = `scaleX(${f})`; bb.lag.style.transform = `scaleX(${bb.lagV})`;
    let sub = `${Math.ceil(Math.max(0, best.hp)).toLocaleString('es')} / ${Math.round(best.maxHp).toLocaleString('es')}`;
    if (best.def.forma === 'estrella') sub += ` · brazos: ${best.arms.filter((a) => a.alive).length}/${best.arms.length} (arráncalos para exponer el ojo)`;
    else if (best.def.id === 'espinado') sub += ' · golpea las pústulas brillantes: el caparazón aguanta mucho';
    else if (best.def.id === 'ceniza') sub += ' · la cola y la cabeza son sus puntos débiles';
    else if (best.stunT > 0) sub += ' · ¡aturdido! recibe el doble';
    if (best.colossus && f < 0.5) sub += ' · furioso';
    bb.sub.textContent = best.state === 'dying' ? 'Se derrumba…' : sub;
  }

  /* ---------- minimapa e indicadores ---------- */
  function drawMinimap(ctx, c, sc) {
    for (const L of lairs) {
      if (L.done) continue;
      const awake = !!L.boss, x = c + L.x * sc, y = c + L.z * sc;
      ctx.save(); ctx.setLineDash(awake ? [] : [3, 3]); ctx.strokeStyle = awake ? `rgba(255,58,58,${0.55 + Math.sin(G.time * 4) * 0.25})` : 'rgba(255,90,90,.35)'; ctx.lineWidth = awake ? 1.5 : 1;
      ctx.beginPath(); ctx.arc(x, y, L.def.territorio * sc, 0, TAU); ctx.stroke(); ctx.restore();
      if (awake) { const b = L.boss; ctx.fillStyle = '#ff3a3a'; ctx.beginPath(); ctx.arc(c + b.x * sc, c + b.z * sc, 4, 0, TAU); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke(); }
      else { ctx.fillStyle = 'rgba(255,90,90,.5)'; ctx.font = 'bold 9px Barlow, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('?', x, y + 3); }
    }
    for (const b of bosses) if (b.mini && b.state !== 'gone') { const x = c + b.x * sc, y = c + b.z * sc; ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke(); }
  }
  function marks() { const m = []; for (const b of bosses) if (b.state !== 'gone' && b.state !== 'dying') m.push([b.x, b.z, b.colossus ? 'colossus' : 'miniboss']); return m; }

  /* ---------- objetivos visibles ---------- */
  function targets() { const out = []; for (const b of bosses) { if (b.state !== 'hunt' && b.state !== 'idle' && b.state !== 'raze') continue; for (const s of b.parts) if (s.up && !(s.arm && !s.arm.alive)) out.push(s.t); } return out; }

  function clear() {
    for (const b of [...bosses]) remove(b);
    for (const T of teles) killTele(T); teles = [];
    for (const s of shots) scene.remove(s.m); shots = [];
    for (const h of hazards) { scene.remove(h.m); h.m.material.dispose(); } hazards = [];
    bosses = []; miniT = MJ.primero; zoomNow = 1; S.killed = []; S.trophies = []; bar.hidden = true;
    placeLairs();
  }
  placeLairs();

  return {
    update, damage, targets, clear, drawMinimap, marks, zoom: () => zoomNow, S,
    get bosses() { return bosses; }, get lairs() { return lairs; },
    wakeAll: () => { for (const L of lairs) if (!L.boss && !L.done) wake(L, false); return 'Despiertos'; },
    colossusHere: (id) => { const L = lairs.find((l) => l.def.id === id); if (!L) return 'no existe'; if (L.boss) remove(L.boss); L.done = false; L.boss = null; const sv = { x: L.x, z: L.z }; L.x = P.x + 16; L.z = P.z; wake(L); L.boss.lair = { x: L.x, z: L.z }; L.x = sv.x; L.z = sv.z; return L.def.nombre; },
    miniHere: (id) => { const b = spawnRandomMini(id); return b ? b.def.nombre : 'sin sitio'; },
    hurtNearest: (f = 0.5) => { let best = null, bd = Infinity; for (const b of bosses) { const d = hyp(b.x - P.x, b.z - P.z); if (b.state !== 'dying' && d < bd) { bd = d; best = b; } } if (!best) return 'ninguno'; best.hp -= best.maxHp * f; if (best.hp <= 0) die(best); return `${best.def.nombre}: ${Math.round(best.hp)}`; },
    status: () => bosses.map((b) => `${b.def.nombre} ${b.state} ${Math.round(b.hp)}/${Math.round(b.maxHp)}`).join(' · ') || 'ninguno',
  };
}
