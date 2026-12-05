/* Modelos 3D low-poly de las armas.
   Cada arma de data/armas.json tiene su receta en data/modelos-armas.json (tipo, medidas, colores, adornos).
   Los modelos se construyen con piezas simples de Three.js, sin archivos externos.

   Cómo se usa:
   - buildWeaponModel(id) → THREE.Group listo para poner en la mano (eje y orientación "canónicos" del tipo).
   - holdPose(id) → posición y giro para colocarlo en la mano del jugador (data/modelos-armas.json → poses).
   - renderWeaponIcon(id, px) → dataURL PNG del arma con la cámara y la luz fijas de los iconos
     (data/modelos-armas.json → icono). Así todos los iconos salen con el mismo encuadre y la misma luz. */
import { DATA } from './data.js';

let THREE = null;
export function initWeaponModels(three) { THREE = three; }

const M = () => DATA['modelos-armas'];
const recipe = (id) => M().armas[id] || M().armas[M().porDefecto];
const TAU = Math.PI * 2;

/* ---------- materiales ---------- */
const mats = new Map();
function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!mats.has(key)) {
    const c = new THREE.Color(color);
    const opt = { color: c, flatShading: true };
    if (o.brillo) { opt.emissive = new THREE.Color(o.brillo); opt.emissiveIntensity = o.fuerza ?? M().brillo.intensidad; }
    if (o.opacidad !== undefined) { opt.transparent = true; opt.opacity = o.opacidad; opt.depthWrite = false; }
    mats.set(key, new THREE.MeshLambertMaterial(opt));
  }
  return mats.get(key);
}
// los materiales con animación (arcoíris) no se comparten
function ownMat(color, o = {}) { const m = mat(color, o).clone(); m.userData.own = true; return m; }

let GLOWTEX = null;
function glowTex() {
  if (GLOWTEX) return GLOWTEX;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); GLOWTEX = new THREE.CanvasTexture(c); return GLOWTEX;
}
function glow(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(color), transparent: true, opacity: M().brillo.halo, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); s.userData.glow = true; return s;
}

/* ---------- piezas ---------- */
const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o; };
const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
const cyl = (rt, rb, h, seg, m, x, y, z) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);
const ball = (r, m, x, y, z, det = 0) => mesh(new THREE.IcosahedronGeometry(r, det), m, x, y, z);
const gem = (r, m, x, y, z) => { const o = mesh(new THREE.OctahedronGeometry(r, 0), m, x, y, z); o.scale.y = 1.5; return o; };
function extrude(points, depth, m) {
  const sh = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2); return new THREE.Mesh(g, m);
}
function tube(pts, r, m, seg = 5) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, pts.length * 4), r, seg, false), m);
}
function star(r, depth, m, puntas = 5) {
  const p = []; for (let k = 0; k < puntas * 2; k++) { const a = (k / (puntas * 2)) * TAU + Math.PI / 2, rr = k % 2 ? r * 0.45 : r; p.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  return extrude(p, depth, m);
}
const mark = (o, tag) => { o.userData[tag] = true; return o; };

/* colores de la receta, con los valores por defecto del tipo */
function colors(r) {
  const d = M().coloresPorDefecto, c = { ...d, ...(r.c || {}) };
  const glowOn = !!c.brillo;
  return {
    c,
    hoja: mat(c.hoja, glowOn && r.hojaBrilla !== false ? { brillo: c.brillo, fuerza: M().brillo.hoja } : {}),
    filo: mat(c.filo, glowOn ? { brillo: c.brillo, fuerza: M().brillo.filo } : {}),
    metal: mat(c.guarda), mango: mat(c.mango), madera: mat(c.madera || c.mango),
    gema: mat(c.gema, { brillo: c.brillo || c.gema, fuerza: M().brillo.gema }),
    detalle: mat(c.detalle || c.filo, glowOn ? { brillo: c.brillo, fuerza: M().brillo.filo } : {}),
  };
}

/* ---------- tipos ---------- */
// Espada: hoja a lo largo de +Y desde la guarda (y = 0); el mango baja por -Y.
function espada(r, K) {
  const g = new THREE.Group();
  const L = r.largo ?? 1, w = r.ancho ?? 0.16, curva = r.curva ?? 0, ondas = r.ondas ?? 0, punta = r.punta ?? 0.16, taper = r.estrecha ?? 0.25, grosor = r.grosor ?? 0.05;
  const N = 10, left = [], right = [];
  for (let k = 0; k <= N; k++) {
    const t = k / N, y = t * L * (1 - punta);
    const cx = curva * L * t * t, hw = (w / 2) * (1 - taper * t) + Math.sin(t * Math.PI * 4) * ondas * (k > 0 && k < N ? 1 : 0);
    left.push([cx - hw, y]); right.push([cx + hw * (r.unFilo ? 0.6 : 1), y]);
  }
  const tipX = curva * L;
  const pts = [...left, [tipX + (r.unFilo ? w * 0.25 : 0), L], ...right.reverse()];
  const blade = extrude(pts, grosor, K.hoja); g.add(blade);
  // filo central (nervio)
  const rid = []; for (let k = 0; k <= N; k++) { const t = k / N, y = t * L * (1 - punta) * 0.96; rid.push([curva * L * t * t - w * 0.09, y]); }
  const ridR = rid.map(([x, y]) => [x + w * 0.18, y]).reverse();
  const nerv = extrude([...rid, ...ridR], grosor * 1.4, K.filo); nerv.position.y = 0.02; g.add(nerv);
  // guarda
  const gw = r.guarda ?? w * 2.6;
  if (r.guardaForma === 'disco') { const d = cyl(gw * 0.4, gw * 0.4, 0.05, 8, K.metal, 0, -0.02, 0); g.add(d); }
  else if (r.guardaForma === 'alas') {
    for (const s of [-1, 1]) { const a = extrude([[0, 0], [s * gw * 0.6, 0.12], [s * gw * 0.55, -0.02], [s * 0.04, -0.06]], 0.07, K.metal); a.position.y = -0.02; g.add(a); }
  } else g.add(box(gw, 0.07, 0.1, K.metal, 0, -0.03, 0));
  if (r.gemaGuarda !== false) g.add(gem(0.045, K.gema, 0, -0.03, 0.06));
  // mango y pomo
  const mL = r.mango ?? 0.26;
  g.add(cyl(0.035, 0.04, mL, 6, K.mango, 0, -0.07 - mL / 2, 0));
  g.add(ball(0.055, K.metal, 0, -0.09 - mL, 0));
  g.userData.punta = new THREE.Vector3(tipX, L, 0);
  return g;
}

function bumeran(r, K) {
  const g = new THREE.Group(), L = r.largo ?? 0.55, w = r.ancho ?? 0.12;
  const arm = (s) => extrude([[0, 0], [s * L, L * 0.55], [s * (L - w * 0.7), L * 0.55 + w], [0, w * 1.4]], 0.05, K.hoja);
  g.add(arm(1), arm(-1));
  const tip1 = gem(0.04, K.gema, L * 0.92, L * 0.6, 0.03), tip2 = tip1.clone(); tip2.position.x *= -1;
  g.add(tip1, tip2, box(w * 1.2, w * 0.8, 0.07, K.filo, 0, w * 0.6, 0));
  g.position.y = -0.1; const o = new THREE.Group(); o.add(g); return o;
}

function mangual(r, K) {
  const g = new THREE.Group(), mL = r.mango ?? 0.4;
  g.add(cyl(0.04, 0.045, mL, 6, K.mango, 0, mL / 2 - 0.1, 0), ball(0.06, K.metal, 0, mL - 0.08, 0));
  const chain = []; const n = r.eslabones ?? 6;
  for (let k = 0; k < n; k++) { const l = mesh(new THREE.TorusGeometry(0.04, 0.012, 4, 6), mat(K.c.cadena || K.c.guarda), 0.05 + k * 0.025, mL - 0.12 - k * 0.07, 0); l.rotation.y = (k % 2) * Math.PI / 2; chain.push(l); }
  g.add(...chain);
  const head = new THREE.Group(); head.position.set(0.05 + n * 0.025, mL - 0.18 - n * 0.07, 0);
  const R = r.radio ?? 0.16; head.add(ball(R, K.hoja, 0, 0, 0, 0));
  const ico = new THREE.IcosahedronGeometry(R, 0), p = ico.attributes.position, seen = new Set();
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i), k = v.toArray().map((x) => x.toFixed(2)).join(); if (seen.has(k)) continue; seen.add(k);
    const sp = mesh(new THREE.ConeGeometry(0.035, 0.12, 4), K.filo); sp.position.copy(v.clone().multiplyScalar(1.15)); sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); head.add(sp);
  }
  mark(head, 'balancea'); g.add(head);
  return g;
}

// Arco: palas a lo largo de Y, la curva hacia +Z (hacia el objetivo); la cuerda en z = 0.
function arco(r, K) {
  const g = new THREE.Group(), L = r.largo ?? 1.2, k = r.curva ?? 0.28, h = L / 2;
  const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * 2 - 1; pts.push([0, t * h, k * (1 - t * t) + (Math.abs(t) > 0.8 ? -0.05 * (Math.abs(t) - 0.8) * 10 : 0)]); }
  g.add(tube(pts, r.grosor ?? 0.04, K.madera, 5));
  const ends = [pts[0], pts[8]];
  g.add(tube([ends[0], [0, 0, 0.0], ends[1]], 0.008, mat(K.c.cuerda || '#e8e0c8'), 3));
  g.add(cyl(0.05, 0.05, 0.2, 6, K.mango, 0, 0, k));
  for (const e of ends) g.add(gem(0.045, K.gema, e[0], e[1], e[2]));
  if (r.adorno === 'alas') for (const s of [-1, 1]) { const w = extrude([[0, 0], [0.25, 0.08], [0.2, -0.02], [0.28, -0.08], [0.02, -0.06]], 0.03, K.filo); w.rotation.y = Math.PI / 2; w.scale.x = 1; w.position.set(0, s * h * 0.55, k * 0.7); w.rotation.z = s > 0 ? 0.3 : -0.3; g.add(w); }
  if (r.adorno === 'aletas') for (const s of [-1, 1]) { const f = extrude([[0, 0], [0.18, 0.1], [0.04, 0.16]], 0.03, K.filo); f.rotation.y = -Math.PI / 2; f.position.set(0, s * h * 0.5, k * 0.75); f.scale.y = s; g.add(f); }
  if (r.flecha) { const a = cyl(0.012, 0.012, 0.9, 4, mat(K.c.cuerda || '#e8e0c8'), 0, 0, 0.3); a.rotation.x = Math.PI / 2; g.add(a); const p = mesh(new THREE.ConeGeometry(0.04, 0.12, 4), K.gema, 0, 0, 0.78); p.rotation.x = Math.PI / 2; g.add(p); }
  return g;
}

// Arma de fuego: el cañón apunta a +Z, la empuñadura baja por -Y desde el origen.
function arma(r, K) {
  const g = new THREE.Group();
  const bl = r.cuerpo ?? 0.4, bh = r.alto ?? 0.16, bw = r.ancho ?? 0.11, cl = r.canon ?? 0.35, cr = r.radioCanon ?? 0.042;
  const body = box(bw, bh, bl, K.hoja, 0, bh / 2, bl * 0.2); g.add(body);
  const grip = box(bw * 0.8, 0.24, 0.09, K.mango, 0, -0.08, 0); grip.rotation.x = -0.25; g.add(grip);
  // cañones
  const n = r.n ?? 1, z0 = bl * 0.7, barrels = new THREE.Group(); barrels.position.set(0, bh * 0.55, z0);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, off = n > 2 ? 0.045 : n === 2 ? 0.04 : 0;
    const b = cyl(cr, cr, cl, 6, K.metal, n === 2 ? (i ? off : -off) : Math.cos(a) * off, n > 2 ? Math.sin(a) * off : 0, cl / 2); b.rotation.x = Math.PI / 2; barrels.add(b);
  }
  if (n > 2) mark(barrels, 'gira');
  g.add(barrels);
  if (r.boca === 'campana') { const b = cyl(cr * 3, cr * 1.4, 0.14, 8, K.detalle, 0, bh * 0.55, z0 + cl); b.rotation.x = Math.PI / 2; g.add(b); }
  if (r.boca === 'anillo') for (let i = 0; i < 3; i++) { const t = mesh(new THREE.TorusGeometry(cr * 2.2 - i * 0.008, 0.014, 4, 8), K.detalle, 0, bh * 0.55, z0 + cl * (0.45 + i * 0.25)); g.add(t); }
  if (r.boca === 'esfera') g.add(ball(cr * 2.4, K.gema, 0, bh * 0.55, z0 + cl));
  if (r.culata) g.add(box(bw * 0.9, bh * 1.3, r.culata, K.madera, 0, bh * 0.1, -r.culata / 2 - bl * 0.25));
  if (r.mira) { const s = cyl(0.03, 0.03, 0.26, 6, K.metal, 0, bh + 0.05, bl * 0.25); s.rotation.x = Math.PI / 2; g.add(s, gem(0.022, K.gema, 0, bh + 0.05, bl * 0.25 + 0.14)); }
  if (r.cargador) g.add(box(bw * 0.6, 0.18, 0.08, K.metal, 0, -0.07, bl * 0.42));
  if (r.aleta) { const f = extrude([[0, 0], [0.12, 0.17], [0.22, 0]], bw * 0.4, K.detalle); f.rotation.y = -Math.PI / 2; f.position.set(0, bh, bl * 0.05); g.add(f); g.add(gem(0.022, mat('#101018'), bw / 2, bh * 0.6, bl * 0.6), gem(0.022, mat('#101018'), -bw / 2, bh * 0.6, bl * 0.6)); }
  if (r.adorno === 'alas') for (const s of [-1, 1]) { const w = extrude([[0, 0], [0.22, 0.12], [0.18, 0.02], [0.24, -0.04], [0.02, -0.03]], 0.03, K.detalle); w.rotation.set(0, s > 0 ? 0 : Math.PI, 0.3); w.position.set(s * bw / 2, bh * 0.7, 0); g.add(w); }
  if (r.adorno === 'estrella') { const s = star(0.09, 0.04, K.gema); s.rotation.y = Math.PI / 2; s.position.set(bw / 2 + 0.02, bh * 0.5, bl * 0.2); g.add(s); }
  if (r.adorno === 'espiral') { const s = mesh(new THREE.TorusGeometry(0.08, 0.018, 4, 10), K.gema, 0, bh * 0.55, z0 + cl * 0.6); g.add(s); mark(s, 'gira'); }
  if (r.adorno === 'tubos') for (const s of [-1, 1]) { const t = cyl(0.025, 0.025, bl * 0.8, 6, K.detalle, s * (bw / 2 + 0.02), bh * 0.8, bl * 0.25); t.rotation.x = Math.PI / 2; g.add(t); }
  g.add(box(bw * 1.02, 0.03, bl * 0.8, K.detalle, 0, bh * 0.75, bl * 0.2));
  g.userData.punta = new THREE.Vector3(0, bh * 0.55, z0 + cl);
  return g;
}

// Bastón y varita: palo a lo largo de +Y, cabeza arriba; se agarra por el origen.
function baston(r, K, corto) {
  const g = new THREE.Group(), L = r.largo ?? (corto ? 0.6 : 1.35), base = corto ? -0.15 : -L * 0.45;
  g.add(cyl(0.045, 0.055, L, 6, K.madera, 0, base + L / 2, 0));
  if (!corto) for (const y of [0.15, 0.55]) g.add(cyl(0.06, 0.06, 0.05, 6, K.metal, 0, base + L * y, 0));
  g.add(cyl(0.05, 0.05, 0.08, 6, K.metal, 0, base + L - 0.02, 0));
  const top = base + L + 0.02, head = new THREE.Group(); head.position.y = top; g.add(head);
  cabeza(r.cabeza || 'gema', r, K, head);
  if (!corto) g.add(cyl(0.05, 0.04, 0.06, 6, K.metal, 0, base, 0));
  g.userData.punta = new THREE.Vector3(0, top + 0.15, 0);
  return g;
}
function cabeza(tipo, r, K, h) {
  const s = r.escalaCabeza ?? M().escalaCabeza;
  h.scale.setScalar(s);
  const flotante = (o) => { o.position.y += 0.18 * s; mark(o, 'flota'); return o; };
  switch (tipo) {
    case 'gema': { for (const a of [-1, 0, 1]) { const p = mesh(new THREE.ConeGeometry(0.03, 0.18, 4), K.metal, a * 0.06, 0.06, 0); p.rotation.z = -a * 0.4; h.add(p); } h.add(flotante(gem(0.09 * s, K.gema, 0, 0, 0))); break; }
    case 'orbe': { h.add(cyl(0.09, 0.03, 0.08, 6, K.metal, 0, 0.02, 0)); h.add(mark(ball(0.1 * s, K.gema, 0, 0.14, 0, 1), 'flota')); break; }
    case 'chispa': { h.add(mark(star(0.09 * s, 0.04, K.gema), 'gira')); h.children[0].position.y = 0.08; break; }
    case 'espinas': { for (let i = 0; i < 6; i++) { const p = mesh(new THREE.ConeGeometry(0.025, 0.2, 4), K.gema, Math.cos(i) * 0.04, 0.05 + i * 0.03, Math.sin(i) * 0.04); p.rotation.set(Math.sin(i * 2) * 0.8, 0, Math.cos(i * 2) * 0.8); h.add(p); } break; }
    case 'flor': { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, p = ball(0.06 * s, K.gema, Math.cos(a) * 0.08, 0.08, Math.sin(a) * 0.08); p.scale.set(1.4, 0.5, 1.4); h.add(p); } h.add(ball(0.05 * s, mat(K.c.detalle || '#ffd84a', { brillo: '#ffd84a' }), 0, 0.1, 0)); break; }
    case 'estrella': { const st = star(0.13 * s, 0.05, K.gema); st.position.y = 0.14; h.add(mark(st, 'gira')); break; }
    case 'nebulosa': { h.add(mark(ball(0.08 * s, K.gema, 0, 0.14, 0, 1), 'flota')); for (let i = 0; i < 3; i++) { const t = mesh(new THREE.TorusGeometry(0.13 + i * 0.03, 0.012, 4, 10), K.detalle, 0, 0.14, 0); t.rotation.set(i * 1.1, i * 0.7, 0); h.add(mark(t, 'gira')); } break; }
    case 'pajaro': { const b = ball(0.08 * s, K.gema, 0, 0.1, 0); b.scale.set(1, 0.9, 1.3); h.add(b, ball(0.05, K.gema, 0, 0.17, 0.06)); const pico = mesh(new THREE.ConeGeometry(0.02, 0.06, 4), mat('#ff9a3a'), 0, 0.17, 0.12); pico.rotation.x = Math.PI / 2; h.add(pico); for (const sd of [-1, 1]) { const w = box(0.12, 0.02, 0.08, K.detalle, sd * 0.09, 0.12, -0.01); w.rotation.z = sd * 0.4; h.add(w); } break; }
    case 'aguijon': { const b = ball(0.08 * s, K.gema, 0, 0.12, 0); b.scale.y = 1.5; h.add(b); for (let i = 0; i < 3; i++) h.add(cyl(0.083, 0.083, 0.025, 6, mat(K.c.rayas || '#202020'), 0, 0.07 + i * 0.05, 0)); h.add(mesh(new THREE.ConeGeometry(0.03, 0.12, 4), mat('#202020'), 0, 0.3, 0)); break; }
    case 'cuernos': { h.add(ball(0.08 * s, K.gema, 0, 0.1, 0)); for (const sd of [-1, 1]) { const c = mesh(new THREE.ConeGeometry(0.03, 0.16, 4), mat('#2a1a1a'), sd * 0.07, 0.2, 0); c.rotation.z = -sd * 0.5; h.add(c); } h.add(mark(glow(K.c.brillo || K.c.gema, 0.4), 'flota')); break; }
    case 'arana': { h.add(ball(0.08 * s, K.gema, 0, 0.1, 0)); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, l = box(0.16, 0.015, 0.015, mat('#1a1a1a'), Math.cos(a) * 0.1, 0.12, Math.sin(a) * 0.1); l.rotation.y = -a; l.rotation.z = 0.5; h.add(l); } break; }
    case 'ojo': { const e = ball(0.1 * s, mat('#f4f0f0'), 0, 0.13, 0, 1); h.add(e); h.add(ball(0.045, K.gema, 0, 0.13, 0.075), ball(0.02, mat('#101010'), 0, 0.13, 0.11)); break; }
    case 'pluma': { for (const sd of [-1, 0, 1]) { const p = extrude([[0, 0], [0.04, 0.12], [0, 0.3], [-0.04, 0.12]], 0.02, K.gema); p.rotation.z = sd * 0.35; h.add(p); } break; }
    case 'aleta': { const f = extrude([[-0.1, 0], [0.12, 0], [-0.04, 0.26]], 0.04, K.gema); h.add(f, ball(0.06, K.detalle, 0, 0.02, 0)); break; }
    case 'espada': { const sw = espada({ largo: 0.36, ancho: 0.08, guarda: 0.14, mango: 0.06, gemaGuarda: false }, K); sw.position.y = 0.2; sw.scale.setScalar(s); h.add(mark(sw, 'gira')); break; }
    case 'dragon': { const hd = box(0.12, 0.1, 0.2, K.gema, 0, 0.1, 0.03); h.add(hd, box(0.08, 0.04, 0.12, K.gema, 0, 0.06, 0.15)); for (const sd of [-1, 1]) { const c = mesh(new THREE.ConeGeometry(0.02, 0.14, 4), K.detalle, sd * 0.04, 0.2, -0.05); c.rotation.x = -0.6; h.add(c); h.add(box(0.025, 0.025, 0.02, mat('#ffffff', { brillo: '#ffffff' }), sd * 0.061, 0.12, 0.08)); } break; }
    case 'luna': { const m = mesh(new THREE.TorusGeometry(0.1, 0.035, 4, 10, Math.PI * 1.3), K.gema, 0, 0.14, 0); h.add(mark(m, 'gira')); break; }
  }
  if (K.c.brillo) h.add(mark(glow(K.c.brillo, 0.55 * s), 'flotaHalo'));
}

// Libro de hechizos: de pie, mirando a +Z, con un emblema en la tapa.
function libro(r, K) {
  const g = new THREE.Group(), w = 0.32, hgt = 0.42, d = 0.1;
  g.add(box(w, hgt, d, K.hoja, 0, 0, 0));
  g.add(box(w - 0.03, hgt - 0.04, d * 1.1, mat('#efe6cf'), 0.02, 0, 0));
  g.add(box(0.04, hgt + 0.01, d + 0.01, K.metal, -w / 2, 0, 0));
  for (const y of [-1, 1]) g.add(box(w * 0.25, 0.04, d + 0.01, K.metal, w / 2 - w * 0.12, y * (hgt / 2 - 0.03), 0));
  const em = new THREE.Group(); em.position.z = d / 2 + 0.012; g.add(em);
  switch (r.emblema) {
    case 'gota': { const b = ball(0.06, K.gema, 0, -0.02, 0); const c = mesh(new THREE.ConeGeometry(0.06, 0.1, 6), K.gema, 0, 0.06, 0); em.add(b, c); break; }
    case 'guadana': { const s = mesh(new THREE.TorusGeometry(0.08, 0.02, 3, 8, Math.PI * 1.1), K.gema); s.rotation.z = 0.6; em.add(s, box(0.02, 0.2, 0.02, K.metal, 0.02, -0.02, 0)); break; }
    case 'cristal': { for (const a of [-0.4, 0, 0.4]) { const c = gem(0.05, K.gema, a * 0.12, 0, 0); c.rotation.z = a; em.add(c); } break; }
    case 'cuchillas': { const t = mesh(new THREE.TorusGeometry(0.07, 0.012, 3, 12), K.gema); em.add(t); for (let i = 0; i < 4; i++) { const b = extrude([[0, 0.02], [0.1, 0], [0, -0.02]], 0.01, K.gema); b.rotation.z = (i / 4) * TAU; em.add(b); } mark(em, 'giraZ'); break; }
    case 'orbe': em.add(ball(0.07, K.gema, 0, 0, 0, 1)); break;
    case 'luna': { const m = mesh(new THREE.TorusGeometry(0.07, 0.025, 3, 10, Math.PI * 1.25), K.gema); m.rotation.z = 0.9; em.add(m); break; }
    default: em.add(star(0.08, 0.02, K.gema));
  }
  if (K.c.brillo) g.add(mark(glow(K.c.brillo, 0.6), 'flotaHalo'));
  return g;
}

function prisma(r, K) {
  const g = new THREE.Group();
  const p = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.42, 3), ownMat(K.c.hoja, { brillo: K.c.brillo || K.c.hoja, fuerza: 0.6, opacidad: 0.85 }), 0, 0.12, 0);
  p.userData.arcoiris = true; mark(p, 'gira'); g.add(p);
  const inner = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 3), mat('#ffffff', { brillo: '#ffffff' }), 0, 0.12, 0); g.add(mark(inner, 'gira'));
  g.add(glow('#ffffff', 0.7)); g.children[2].position.y = 0.12;
  return g;
}

// Látigo: mango a lo largo de +Y; la tralla cae en curva hacia +Z y abajo.
function latigo(r, K) {
  const g = new THREE.Group(), mL = r.mango ?? 0.26;
  g.add(cyl(0.035, 0.045, mL, 6, K.mango, 0, mL / 2 - 0.06, 0), ball(0.05, K.metal, 0, -0.08, 0), cyl(0.05, 0.04, 0.05, 6, K.metal, 0, mL - 0.05, 0));
  const n = r.segmentos ?? (r.vertebras || r.arcoiris ? 14 : 9), pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([Math.sin(t * 5) * 0.06, mL - 0.05 + Math.sin(t * Math.PI) * 0.35 - t * 0.55, t * 0.55]); }
  const lash = new THREE.Group(); g.add(lash);
  if (r.vertebras || r.arcoiris) {
    for (let i = 1; i <= n; i++) {
      const [x, y, z] = pts[i], rr = 0.045 * (1 - i / n * 0.4);
      const v = r.arcoiris ? ball(rr * 1.2, ownMat('#ff0000', { brillo: '#ff0000', fuerza: 0.5 }), x, y, z) : box(rr * 2.4, rr * 1.4, rr * 2.4, K.hoja, x, y, z);
      if (r.arcoiris) v.material.userData.hue = i / n;
      lash.add(v);
    }
    if (r.arcoiris) mark(lash, 'arcoirisLatigo');
  } else lash.add(tube(pts, 0.03, K.hoja, 5));
  if (r.espinas) for (let i = 2; i < n; i += 1) { const [x, y, z] = pts[i]; const s = mesh(new THREE.ConeGeometry(0.018, 0.07, 3), K.filo, x + 0.02, y + 0.02, z); s.rotation.z = -0.8; lash.add(s); }
  const [tx, ty, tz] = pts[n];
  if (r.punta === 'bola') { lash.add(ball(0.07, K.gema, tx, ty, tz)); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, c = mesh(new THREE.ConeGeometry(0.02, 0.07, 3), K.filo, tx + Math.cos(a) * 0.07, ty + Math.sin(a) * 0.07, tz); c.rotation.z = a - Math.PI / 2; lash.add(c); } }
  else if (r.punta === 'petardo') { const p = cyl(0.04, 0.04, 0.13, 6, K.gema, tx, ty, tz); p.rotation.x = 0.8; lash.add(p, mark(glow('#ffb03a', 0.25), 'chispa')); lash.children[lash.children.length - 1].position.set(tx, ty + 0.08, tz + 0.04); }
  else lash.add(gem(0.04, K.gema, tx, ty, tz));
  return g;
}

const BUILD = { espada, bumeran, mangual, arco, arma, baston: (r, K) => baston(r, K, false), varita: (r, K) => baston(r, K, true), libro, prisma, latigo };

/* ---------- adornos comunes ---------- */
function adornos(r, K, g) {
  if (r.adorno === 'estrella' && r.tipo === 'espada') { const s = star(0.11, 0.04, K.gema); s.position.y = 0.02; s.position.z = 0.05; g.add(s); }
  if (r.adorno === 'gato' && r.tipo === 'espada') { const mL = r.mango ?? 0.26, y = -0.12 - mL; const h = ball(0.08, mat(K.c.gema), 0, y, 0); g.add(h); for (const s of [-1, 1]) g.add(mesh(new THREE.ConeGeometry(0.035, 0.07, 4), mat(K.c.gema), s * 0.05, y - 0.06, 0)); g.children.at(-1).rotation.z = Math.PI; g.children.at(-2).rotation.z = Math.PI; }
  if (r.adorno === 'hojas' && r.tipo === 'espada') for (const s of [-1, 1]) { const l = extrude([[0, 0], [s * 0.12, 0.05], [s * 0.2, 0.0], [s * 0.1, -0.03]], 0.02, K.filo); l.position.y = -0.03; g.add(l); }
  if (r.adorno === 'espectros') {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU, sw = espada({ largo: 0.6, ancho: 0.1, guarda: 0.18, mango: 0.12, gemaGuarda: false }, { ...K, hoja: mat(['#ff7a5a', '#5ac8ff', '#9be86a'][i], { brillo: ['#ff7a5a', '#5ac8ff', '#9be86a'][i], fuerza: 0.6, opacidad: 0.7 }), filo: mat('#ffffff', { opacidad: 0.6 }), metal: mat('#e0e0ff', { opacidad: 0.6 }), mango: mat('#e0e0ff', { opacidad: 0.6 }) });
      sw.scale.setScalar(0.9); sw.userData.orbita = { a, r: 0.42, y: 0.55 }; sw.position.set(Math.cos(a) * 0.42, 0.55, Math.sin(a) * 0.42); g.add(sw);
    }
  }
  if (K.c.brillo && r.tipo === 'espada' && r.halo !== false) { const h = glow(K.c.brillo, (r.largo ?? 1) * 0.9); h.position.y = (r.largo ?? 1) * 0.55; h.material.opacity *= 0.6; g.add(h); }
}

/* ---------- API ---------- */
export function buildWeaponModel(id) {
  const r = recipe(id), K = colors(r);
  const g = (BUILD[r.tipo] || espada)(r, K);
  adornos(r, K, g);
  if (r.arcoiris) g.traverse((o) => { if (o.isMesh && (o.material === K.hoja || o.material === K.gema)) { o.material = ownMat(K.c.hoja, { brillo: K.c.hoja, fuerza: 0.5 }); o.material.userData.hue = Math.random(); o.userData.arcoiris = true; } });
  const root = new THREE.Group(); root.add(g); root.scale.setScalar(r.escala ?? 1);
  root.userData = { id, tipo: r.tipo, receta: r, punta: g.userData.punta || new THREE.Vector3(0, 1, 0) };
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return root;
}

/** Anima las piezas sueltas (cabezas que flotan, cañones que giran, arcoíris). t = segundos de juego. */
export function tickWeaponModel(root, t, dt) {
  if (!root) return;
  root.traverse((o) => {
    const u = o.userData;
    if (u.flota) o.position.y = (u.y0 ??= o.position.y) + Math.sin(t * 3) * 0.025;
    if (u.flotaHalo) o.material.opacity = M().brillo.halo * (0.75 + Math.sin(t * 4) * 0.25);
    if (u.gira) o.rotation.y += dt * 2.2;
    if (u.giraZ) o.rotation.z += dt * 2.5;
    if (u.balancea) o.rotation.z = Math.sin(t * 5) * 0.3;
    if (u.chispa) o.scale.setScalar(0.18 + Math.random() * 0.12);
    if (u.orbita) { const a = u.orbita.a + t * 1.6; o.position.set(Math.cos(a) * u.orbita.r, u.orbita.y + Math.sin(t * 2 + u.orbita.a) * 0.05, Math.sin(a) * u.orbita.r); o.rotation.y = -a; }
    if (o.isMesh && o.material?.userData?.own && o.material.userData.hue !== undefined) { const h = (o.material.userData.hue + t * 0.25) % 1; o.material.color.setHSL(h, 0.85, 0.6); o.material.emissive?.setHSL(h, 0.9, 0.35); }
    if (o.isMesh && o.userData.arcoiris && o.material.emissive) { const h = (t * 0.2) % 1; o.material.emissive.setHSL(h, 0.9, 0.35); }
  });
}

export function disposeWeaponModel(root) {
  root?.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.userData?.own) o.material.dispose(); } if (o.isSprite) o.material.dispose(); });
  root?.parent?.remove(root);
}

/** Pose de agarre: dónde y cómo va el modelo en la mano, según su tipo (data/modelos-armas.json → poses). */
export function holdPose(id) { const r = recipe(id), p = M().poses[r.tipo] || M().poses.espada; return { ...p, ...(r.pose || {}) }; }
/** Animación de ataque para el arma (tajo, estocada, retroceso, conjuro, latigazo, lanzar). */
export function attackAnim(id, ataque) {
  const r = recipe(id), D = M();
  const cuerpo = ['espada', 'bumeran', 'mangual', 'latigo'].includes(r.tipo);
  const name = r.animacion || (cuerpo ? D.animacionPorAtaque[ataque] || 'tajo' : D.animacionPorTipo[r.tipo] || 'retroceso');
  return { name, ...D.animaciones[name] };
}

/* ---------- iconos renderizados (misma cámara y luz para todos) ---------- */
let icon = null;
function iconStage() {
  if (icon) return icon;
  const I = M().icono;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(I.luzCielo, I.luzSuelo, I.intensidadAmbiente));
  const d = new THREE.DirectionalLight(I.luzClave, I.intensidadClave); d.position.set(...I.posicionLuz); scene.add(d);
  const rim = new THREE.DirectionalLight(I.luzContra, I.intensidadContra); rim.position.set(...I.posicionContra); scene.add(rim);
  const cam = new THREE.PerspectiveCamera(I.fov, 1, 0.05, 50);
  icon = { r, scene, cam, holder: new THREE.Group() }; scene.add(icon.holder);
  return icon;
}
/** Renderiza el arma con el encuadre fijo de los iconos y devuelve un PNG (dataURL). */
export function renderWeaponIcon(id, px = 128, t = 0) {
  const S = iconStage(), I = M().icono, r = recipe(id);
  const m = buildWeaponModel(id); tickWeaponModel(m, t, 0);
  const pose = { ...I.poses[r.tipo], ...(r.poseIcono || {}) };
  m.rotation.set(...(pose.rot || [0, 0, 0]));
  S.holder.add(m); m.updateMatrixWorld(true);
  // encuadre: centra la caja y ajusta la distancia para que quepa con el mismo margen
  const box = new THREE.Box3(); m.traverse((o) => { if (o.isMesh) box.expandByObject(o); });
  const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  m.position.sub(c);
  const rad = Math.max(sz.x, sz.y) / 2, dist = rad / Math.tan((I.fov * Math.PI) / 360) * I.margen;
  const dir = new THREE.Vector3(...I.direccionCamara).normalize();
  S.cam.position.copy(dir.multiplyScalar(dist)); S.cam.lookAt(0, 0, 0);
  S.r.setSize(px, px, false); S.r.render(S.scene, S.cam);
  const url = S.r.domElement.toDataURL('image/png');
  disposeWeaponModel(m);
  return url;
}
