/* =====================================================================
   Biomas del mapa: cada región hexagonal recibe un bioma (data/biomas.json)
   que pinta el suelo, da forma a los acantilados de fuera y siembra la
   decoración (árboles, flores, cristales, ruinas…) y los monumentos.

   Uso desde game.js, en dos pasos:
     const BIO = createBiomes({...});   // antes de construir la malla del terreno
     BIO.buildDecor({...});             // cuando ya existen la escena y los colisionadores
   Todo lo que bloquea el paso queda en BIO.blocked (casillas) y en
   staticColliders; BIO.near marca las casillas junto a algo grande, para no
   poner encima nidos, vetas ni puntos de interés.
   ===================================================================== */
const TAU = Math.PI * 2;
/* see-through: anything tall standing between the camera and the guardian dithers away around her */
const FADE = { uP: { value: null } };
function fadeMat(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFadeP = FADE.uP;
    sh.vertexShader = 'varying vec3 vFadeW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vec4 fw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n fw = instanceMatrix * fw;\n#endif\n vFadeW = (modelMatrix * fw).xyz;');
    sh.fragmentShader = 'uniform vec3 uFadeP; varying vec3 vFadeW;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec2 fg = vec2(vFadeW.x, vFadeW.z - vFadeW.y * 0.727) - vec2(uFadeP.x, uFadeP.z - 0.8);
      float fk = (1.0 - smoothstep(1.6, 3.2, length(fg))) * step(0.9, vFadeW.y) * smoothstep(-0.3, 0.6, vFadeW.z - uFadeP.z);
      if (fk > 0.01) { vec2 fp = mod(floor(gl_FragCoord.xy), 4.0); float bay = mod(fp.x * 2.0 + fp.y * 3.0 + fp.x * fp.y, 4.0) / 4.0 + mod(fp.x + fp.y * 2.0, 4.0) / 16.0; if (bay < fk * 0.85) discard; }`);
  };
  mat.customProgramCacheKey = () => 'fade';
  return mat;
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function hashI(x, y, s) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295; }
function vnoise(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z); let fx = x - xi, fz = z - zi; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hashI(xi, zi, s), b = hashI(xi + 1, zi, s), c = hashI(xi, zi + 1, s), d = hashI(xi + 1, zi + 1, s);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
function fbm(x, z, s) { return vnoise(x, z, s) * 0.62 + vnoise(x * 2.1 + 5.3, z * 2.1 - 2.7, s + 11) * 0.38; }
function mulberry(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function createBiomes(ctx) {
  const { THREE, D, hexes, hexAt, hexFracDist, HEX_R, HEX_RINGS, NT, GRID, TILE, tx, tz, inMap, hexOf, tdist, MAIN_PLAZA, isPath } = ctx;
  const SEED = (Math.random() * 1e9) | 0;
  const R = mulberry(SEED);
  const C = (h) => new THREE.Color(h);

  /* ---------- biome table ---------- */
  const ids = Object.keys(D.biomas);
  const BIOMES = ids.map((id) => {
    const b = D.biomas[id];
    return { id, raw: b, nombre: b.nombre, s0: C(b.suelo[0]), s1: C(b.suelo[1]), mancha: C(b.mancha), umbral: b.umbralMancha ?? 0.6, losas: !!b.losas, camino: C(b.camino),
      roca: b.roca.map(C), agua: b.agua ? { umbral: b.agua.umbral, color: C(b.agua.color), brillo: C(b.agua.brillo) } : null, hierba: b.hierba, decor: b.decor || [], exterior: b.exterior || [], luc: b.luciernagas, monumentos: b.monumentos || [] };
  });
  const byId = Object.fromEntries(BIOMES.map((b, k) => [b.id, k]));
  const orden = D.orden.map((id) => byId[id]);
  const rot = R() * TAU, sector = TAU / orden.length;
  const sectorBiome = (ang) => orden[Math.floor((((ang + rot) % TAU) + TAU) % TAU / sector) % orden.length];

  const hexBiome = new Uint8Array(hexes.length);
  for (const h of hexes) hexBiome[h.idx] = h.ring === 0 ? byId[D.inicio] : sectorBiome(Math.atan2(h.z, h.x) + (hashI(h.q, h.r, SEED) - 0.5) * 0.7);

  const W = D.bordeOndulado;
  function biomeIdxAt(x, z) { // borders wander instead of following straight hexagon sides
    const wx = x + (fbm(x * 0.07, z * 0.07, SEED + 1) - 0.5) * 2 * W, wz = z + (fbm(x * 0.07, z * 0.07, SEED + 2) - 0.5) * 2 * W;
    let h = hexAt(wx, wz);
    if (h < 0) { const k = (HEX_RINGS / Math.max(0.01, hexFracDist(wx, wz))) * 0.97; h = hexAt(wx * k, wz * k); }
    return h < 0 ? sectorBiome(Math.atan2(z, x)) : hexBiome[h];
  }

  /* ---------- per-tile data ---------- */
  const tileBiome = new Uint8Array(NT), water = new Uint8Array(NT), blocked = new Uint8Array(NT), near = new Uint8Array(NT), clearZone = new Uint8Array(NT);
  const forTiles = (x, z, r, fn) => {
    const g0x = Math.max(0, Math.floor((x - r) / TILE + GRID / 2)), g1x = Math.min(GRID - 1, Math.floor((x + r) / TILE + GRID / 2));
    const g0z = Math.max(0, Math.floor((z - r) / TILE + GRID / 2)), g1z = Math.min(GRID - 1, Math.floor((z + r) / TILE + GRID / 2));
    for (let gz = g0z; gz <= g1z; gz++) for (let gx = g0x; gx <= g1x; gx++) { const i = gz * GRID + gx; const dx = tx(i) - x, dz = tz(i) - z; if (dx * dx + dz * dz <= r * r) fn(i); }
  };

  // landmarks are planned first so the ground (water) and the small decor keep clear of them
  const M = D.monumentos, landmarks = [], used = {};
  for (const h of hexes) {
    if (h.ring === 0 || R() > M.prob) continue;
    const list = BIOMES[hexBiome[h.idx]].monumentos; if (!list.length) continue;
    let x = h.x, z = h.z;
    for (let t = 0; t < 12; t++) { const a = R() * TAU, d = R() * M.desplazamiento * HEX_R; x = h.x + Math.cos(a) * d; z = h.z + Math.sin(a) * d; if (!isPath(x, z, 4)) break; }
    const least = Math.min(...list.map((t) => used[t] || 0)), opts = list.filter((t) => (used[t] || 0) === least), type = opts[(R() * opts.length) | 0]; used[type] = least + 1; // spread the variety
    landmarks.push({ type, x, z, rot: R() * TAU, hex: h.idx, biome: hexBiome[h.idx] });
  }
  for (const L of landmarks) forTiles(L.x, L.z, 4.2, (i) => { clearZone[i] = 1; });

  for (let i = 0; i < NT; i++) {
    if (!inMap[i]) continue;
    const x = tx(i), z = tz(i), b = biomeIdxAt(x, z); tileBiome[i] = b;
    const A = BIOMES[b].agua;
    if (A && !clearZone[i] && tdist[i] > MAIN_PLAZA + 4 && hexes[hexOf[i]].ring > 0 && !isPath(x, z, 1.6) && fbm(x * 0.1, z * 0.1, SEED + 5) > A.umbral) water[i] = 1;
  }

  /* ---------- colours ---------- */
  const esc = D.escalaManchas;
  function groundColor(i, r, onPath, out) {
    const x = tx(i), z = tz(i), B = BIOMES[tileBiome[i]];
    const n = fbm(x / esc, z / esc, SEED + 3);
    out.copy(B.s0).lerp(B.s1, clamp(n * 1.15 - 0.05, 0, 1) * 0.92 + r * 0.08);
    const m = fbm(x / (esc * 0.7) + 40, z / (esc * 0.7), SEED + 4);
    if (m > B.umbral) {
      if (B.losas) { const gx = Math.floor(x / TILE), gz = Math.floor(z / TILE); out.copy(B.mancha).multiplyScalar(((gx + gz) & 1 ? 1.04 : 0.95) * (0.9 + hashI(gx, gz, 9) * 0.16)); if (hashI(gx, gz, 13) < 0.18) out.lerp(B.s1, 0.6); }
      else out.lerp(B.mancha, smooth(B.umbral, B.umbral + 0.2, m) * 0.7);
    }
    if (B.agua && (water[i] || nearWater(i))) out.lerp(B.agua.color, water[i] ? 0.55 : 0.25).multiplyScalar(0.8); // mud bank under the water sheet
    else if (onPath) out.copy(B.camino).multiplyScalar(0.85 + r * 0.3);
    return out.multiplyScalar(0.96 + r * 0.08);
  }
  const X = D.exterior;
  const camSide = (x, z) => clamp(z / (Math.hypot(x, z) || 1), 0, 1) * clamp((z - 20) / 30, 0, 1);
  function outerHeight(wx, wz, fd, r) { // terraced cliffs outside the playable hexes
    const e = (fd - (HEX_RINGS + 0.33)) * HEX_R * Math.sqrt(3);
    if (e <= 0) return 0;
    const cam = camSide(wx, wz); // the camera looks north: cliffs on the south side stay low so they never hide the guardian
    const n = fbm(wx * 0.05, wz * 0.05, SEED + 6), raw = Math.min(X.alturaMax * (1 - cam * 0.6), e * X.pendiente * (0.55 + n * 0.9) * (1 - cam * 0.65) + 0.4);
    const k = Math.floor(raw / X.escalon), f = raw / X.escalon - k;
    return (k + smooth(0.72, 1, f)) * X.escalon + (r - 0.5) * 0.12;
  }
  function outerColor(wx, wz, hmin, hmax, r, out) {
    const B = BIOMES[biomeIdxAt(wx, wz)], hm = (hmin + hmax) / 2;
    if (hmax - hmin > 0.45) { out.copy(B.roca[Math.floor(hm / 0.55) & 1]).multiplyScalar(0.78 + r * 0.22 + Math.min(hm, 8) * 0.025); return out; }
    const n = fbm(wx / esc, wz / esc, SEED + 3);
    out.copy(B.s0).lerp(B.s1, n).multiplyScalar(0.8 + r * 0.15 - Math.min(hm, 8) * 0.015);
    if (B.agua && hm < 0.2 && n > 0.6) out.copy(B.agua.color);
    return out;
  }
  function tuftColor(i, rnd, out) { const H = BIOMES[tileBiome[i]].hierba; return out.setHSL(H.tono[0] + rnd() * (H.tono[1] - H.tono[0]), H.sat, H.luz[0] + rnd() * (H.luz[1] - H.luz[0])); }
  const grassDens = (i) => (water[i] ? 0 : BIOMES[tileBiome[i]].hierba.dens);

  /* ---------- decor (built later, once the scene exists) ---------- */
  const small = { mesh: [], idx: [], p: [], tileStart: new Int32Array(NT).fill(-1), next: [] }; // withering decor, chained per tile
  const dirty = new Set();
  let waterMat = null, waterTex = null, fireMat = null; const waterMask = new Uint8Array(NT);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), v4 = new THREE.Vector3(), s4 = new THREE.Vector3();

  function buildDecor(c2) {
    const { scene, staticColliders, heightAt, glowTex } = c2;
    const types = makeTypes(THREE);
    const place = {}; // tipo -> placements
    const add = (tipo, o) => (place[tipo] ||= []).push(o);
    const pick = (a) => a[(R() * a.length) | 0];
    const mark = (x, z, r) => { forTiles(x, z, r + 0.25, (i) => { blocked[i] = 1; }); forTiles(x, z, r + 2.6, (i) => { near[i] = 1; }); staticColliders.push({ x, z, r }); };

    const glowList = [];
    /* landmarks */
    for (const L of landmarks) {
      const B = BIOMES[L.biome], fol = (B.decor.find((d) => d.tipo === 'arbol' || d.tipo === 'pino') || { colores: ['#3f8a3e'] }).colores;
      const built = LANDMARKS[L.type](THREE, R, { fol: fol.map(C), glowTex });
      built.g.position.set(L.x, 0, L.z); built.g.rotation.y = L.rot; scene.add(built.g);
      mergeStatic(THREE, built.g);
      const cs = Math.cos(L.rot), sn = Math.sin(L.rot);
      for (const s of built.solids) mark(L.x + s.x * cs + s.z * sn, L.z - s.x * sn + s.z * cs, s.r);
      L.mesh = built.g; L.anim = built.anim;
      if (built.glow) glowList.push({ x: L.x, y: 0, z: L.z, s: built.glow[0], c: C(built.glow[1]) });
    }

    /* inside the map */
    const minBlock = MAIN_PLAZA + 4.5;
    for (let i = 0; i < NT; i++) {
      if (!inMap[i] || tdist[i] < MAIN_PLAZA + 1.2 || clearZone[i] || blocked[i]) continue;
      const B = BIOMES[tileBiome[i]], x = tx(i), z = tz(i), ring = hexes[hexOf[i]].ring;
      for (const d of B.decor) {
        const T = types[d.tipo]; if (!T) continue;
        if (d.enAgua ? !water[i] : water[i]) continue;
        if (d.orilla && !hasWaterNear(i)) continue;
        let dens = d.dens;
        if (d.agrupado) dens *= clamp((fbm(x * 0.085, z * 0.085, SEED + 7) - 0.38) * 3.4, 0, 2.4);
        if (T.block) {
          if (ring === 0 || tdist[i] < minBlock || isPath(x, z, 1.4)) continue;
          let crowd = false; forTiles(x, z, T.block + 1.6, (j) => { if (blocked[j]) crowd = true; }); if (crowd) continue;
        }
        if (R() >= dens) continue;
        const j = T.block ? 0.15 : 0.42, px = x + (R() - 0.5) * 2 * j * TILE, pz = z + (R() - 0.5) * 2 * j * TILE;
        const s = (T.scale[0] + R() * (T.scale[1] - T.scale[0])) * (d.escala ? d.escala[0] + R() * (d.escala[1] - d.escala[0]) : 1);
        add(d.tipo, { x: px, y: 0, z: pz, ry: R() * TAU, tx: (R() - 0.5) * T.tilt, tz: (R() - 0.5) * T.tilt, s, sy: s * (T.sy ? T.sy[0] + R() * (T.sy[1] - T.sy[0]) : 1), c: C(pick(d.colores)), tile: T.small ? i : -1 });
        if (T.block) { mark(px, pz, T.block * s); break; }
      }
    }

    /* outside: decor on the terraces */
    const EXT = (GRID / 2) * TILE + 16, step = 1.3;
    for (let z = -EXT; z <= EXT; z += step) for (let x = -EXT; x <= EXT; x += step) {
      const px = x + (R() - 0.5) * step, pz = z + (R() - 0.5) * step;
      if (hexAt(px, pz) >= 0) continue;
      const e = (hexFracDist(px, pz) - (HEX_RINGS + 0.33)) * HEX_R * Math.sqrt(3); if (e < 3.5 || e > 34 || (camSide(px, pz) > 0.5 && e < 20)) continue;
      if (R() > X.densidadAdornos * (e < 20 ? 1 : 0.6)) continue;
      const y = heightAt(px, pz); if (Math.abs(heightAt(px + 0.9, pz) - y) > 0.3 || Math.abs(heightAt(px, pz + 0.9) - y) > 0.3) continue;
      const B = BIOMES[biomeIdxAt(px, pz)], tot = B.exterior.reduce((a, d) => a + d.dens, 0); let roll = R() * tot, d = B.exterior[0];
      for (const o of B.exterior) { roll -= o.dens; if (roll <= 0) { d = o; break; } }
      if (!d) continue; const T = types[d.tipo]; if (!T) continue;
      const s = (T.scale[0] + R() * (T.scale[1] - T.scale[0])) * (0.95 + R() * 0.45);
      add(d.tipo, { x: px, y: y - 0.05, z: pz, ry: R() * TAU, tx: (R() - 0.5) * T.tilt, tz: (R() - 0.5) * T.tilt, s, sy: s * (T.sy ? T.sy[0] + R() * (T.sy[1] - T.sy[0]) : 1), c: C(pick(d.colores)), tile: -1 });
    }

    /* instanced meshes */
    for (const [tipo, list] of Object.entries(place)) {
      const T = types[tipo];
      const meshes = T.parts.map((P) => {
        const im = new THREE.InstancedMesh(P.geo, P.glow ? matGlow : matLit, list.length);
        im.castShadow = !!T.shadow && !P.glow; im.receiveShadow = false; im.frustumCulled = false; scene.add(im); return im;
      });
      const col = new THREE.Color();
      list.forEach((o, k) => {
        compose(o, 1); const jit = 0.88 + R() * 0.24;
        T.parts.forEach((P, pi) => { meshes[pi].setMatrixAt(k, m4); col.copy(P.tint ? o.c : WHITE).multiplyScalar(jit); meshes[pi].setColorAt(k, col); });
        if (T.glowDisc) glowList.push({ x: o.x, y: o.y, z: o.z, s: T.glowDisc * o.s, c: o.c });
        if (o.tile >= 0) { const n = small.mesh.length; small.mesh.push(meshes); small.idx.push(k); small.p.push(o); small.next.push(small.tileStart[o.tile]); small.tileStart[o.tile] = n; }
      });
      meshes.forEach((m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
    }

    /* soft additive glow under crystals and glowing mushrooms */
    if (glowList.length) {
      const gm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), glowList.length);
      gm.frustumCulled = false; gm.renderOrder = 2;
      const col = new THREE.Color();
      glowList.forEach((o, k) => { m4.makeScale(o.s, 1, o.s).setPosition(o.x, o.y + 0.07, o.z); gm.setMatrixAt(k, m4); gm.setColorAt(k, col.copy(o.c).multiplyScalar(0.24)); });
      scene.add(gm);
    }

    /* water: one sheet over the whole map, cut by a filtered per-tile mask so the shores curve */
    let any = false; for (let i = 0; i < NT; i++) if (water[i]) { waterMask[i] = 255; any = true; }
    if (any) {
      waterTex = new THREE.DataTexture(waterMask, GRID, GRID, THREE.RedFormat, THREE.UnsignedByteType);
      waterTex.magFilter = waterTex.minFilter = THREE.LinearFilter; waterTex.needsUpdate = true;
      const A = BIOMES[byId.pantano]?.agua || { color: C('#163a3e'), brillo: C('#7ae0d0') }, EXTW = GRID * TILE;
      waterMat = new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, tMask: { value: waterTex }, uExt: { value: EXTW }, cA: { value: A.color.clone() }, cB: { value: A.brillo } },
        vertexShader: 'varying vec2 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uT; uniform sampler2D tMask; uniform float uExt; uniform vec3 cA; uniform vec3 cB; varying vec2 vW;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
          void main(){
            vec2 warp = (vec2(n(vW * 0.35), n(vW * 0.35 + 7.3)) - 0.5) * 1.6;
            float m = texture2D(tMask, (vW + warp) / uExt + 0.5).r;
            if (m < 0.45) discard;
            float edge = smoothstep(0.45, 0.62, m);
            float r1 = sin(vW.x * 1.9 + uT * 1.1 + sin(vW.y * 0.7 + uT * 0.4) * 2.0), r2 = sin(vW.y * 2.3 - uT * 0.9 + sin(vW.x * 0.6) * 2.0);
            float s = smoothstep(0.86, 1.0, r1 * r2);
            vec3 col = mix(cA, cB, 0.03 + s * 0.45 + (1.0 - edge) * 0.18);
            gl_FragColor = vec4(col, 0.82);
          }`,
        transparent: true, depthWrite: false,
      });
      const wm = new THREE.Mesh(new THREE.PlaneGeometry(EXTW, EXTW).rotateX(-Math.PI / 2), waterMat); wm.position.y = 0.04; wm.renderOrder = 1; wm.frustumCulled = false; scene.add(wm);
    }

    /* fireflies */
    const fp = [], fc = [], fph = [];
    for (let i = 0; i < NT; i++) {
      if (!inMap[i]) continue; const L = BIOMES[tileBiome[i]].luc; if (!L || R() > L.dens) continue;
      const c = C(L.color); fp.push(tx(i) + (R() - 0.5) * TILE, 0.5 + R() * 1.6, tz(i) + (R() - 0.5) * TILE); fc.push(c.r, c.g, c.b); fph.push(R() * 100);
    }
    if (fp.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); g.setAttribute('ph', new THREE.Float32BufferAttribute(fph, 1));
      fireMat = new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 } },
        vertexShader: `uniform float uT; attribute float ph; attribute vec3 color; varying vec3 vC; varying float vB;
          void main(){
            vec3 p = position + vec3(sin(uT * 0.37 + ph) * 0.9, sin(uT * 0.9 + ph * 2.3) * 0.35, cos(uT * 0.29 + ph * 1.7) * 0.9);
            vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
            vB = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uT * 2.1 + ph * 5.0), 3.0); vC = color;
            gl_PointSize = max(2.0, 70.0 / -mv.z);
          }`,
        fragmentShader: 'varying vec3 vC; varying float vB; void main(){ vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(q)); gl_FragColor = vec4(vC * vB * a * 1.6, 1.0); }',
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const pts = new THREE.Points(g, fireMat); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
    }
    return { landmarks: landmarks.length };
  }
  const WHITE = new THREE.Color(1, 1, 1);
  const matLit = fadeMat(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  FADE.uP.value = new THREE.Vector3(0, 0, -999);
  const matGlow = new THREE.MeshBasicMaterial({ vertexColors: true });
  function nearWater(i) { return hasWaterNear(i); }
  function hasWaterNear(i) { const gx = i % GRID, gz = (i / GRID) | 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const x = gx + dx, z = gz + dz; if (x >= 0 && z >= 0 && x < GRID && z < GRID && water[z * GRID + x]) return true; } return false; }
  function compose(o, k) {
    e4.set(o.tx, o.ry, o.tz); q4.setFromEuler(e4); v4.set(o.x, o.y, o.z); s4.set(o.s * k, o.sy * k, o.s * k);
    m4.compose(v4, q4, s4);
  }

  /* corruption withers flowers, bushes and ferns, and clouds the water */
  function wither(i, v) {
    for (let n = small.tileStart[i]; n >= 0; n = small.next[n]) {
      compose(small.p[n], Math.max(0.0001, 1 - v * 1.4));
      for (const m of small.mesh[n]) { m.setMatrixAt(small.idx[n], m4); dirty.add(m); }
    }
    if (waterTex && water[i]) { waterMask[i] = Math.round(255 * (1 - v * 0.75)); waterTex.needsUpdate = true; } // the blight drains the ponds
  }
  let T = 0;
  function update(dt, px, pz) {
    T += dt; FADE.uP.value.set(px, 0, pz);
    if (waterMat) waterMat.uniforms.uT.value = T;
    if (fireMat) fireMat.uniforms.uT.value = T;
    for (const L of landmarks) if (L.anim) L.anim(T);
    for (const m of dirty) m.instanceMatrix.needsUpdate = true; dirty.clear();
  }
  const biomeName = (x, z) => BIOMES[biomeIdxAt(x, z)].nombre;
  const biomeOf = (hexIdx) => BIOMES[hexBiome[hexIdx]].id;
  return { SEED, tileBiome, water, blocked, near, landmarks, groundColor, outerHeight, outerColor, tuftColor, grassDens, buildDecor, wither, update, biomeName, biomeOf, biomeAtTile: (i) => BIOMES[tileBiome[i]].id };
}

/* =====================================================================
   Decor shapes. Each type is one or more parts (an InstancedMesh each):
   tint parts take the colour from data/biomas.json, the rest keep their
   own vertex colours. block = radius that stops the swarm and the player.
   ===================================================================== */
function makeTypes(THREE) {
  const vc = (geo, c) => { geo = geo.index ? geo.toNonIndexed() : geo; const col = new THREE.Color(c), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = col.r; a[k * 3 + 1] = col.g; a[k * 3 + 2] = col.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
  const grad = (geo, lo = 0.6, hi = 1) => { geo = geo.index ? geo.toNonIndexed() : geo; geo.computeBoundingBox(); const bb = geo.boundingBox, p = geo.attributes.position, a = new Float32Array(p.count * 3); for (let k = 0; k < p.count; k++) { const t = (p.getY(k) - bb.min.y) / (bb.max.y - bb.min.y || 1), v = lo + (hi - lo) * t; a[k * 3] = a[k * 3 + 1] = a[k * 3 + 2] = v; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
  const merge = (list) => {
    list = list.map((g) => (g.index ? g.toNonIndexed() : g)); let n = 0; for (const g of list) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
    for (const g of list) { pos.set(g.attributes.position.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.computeVertexNormals(); return out;
  };
  const ico = (r, x, y, z, sy = 1) => new THREE.IcosahedronGeometry(r, 0).scale(1, sy, 1).translate(x, y, z);
  const BARK = 0x4a3426, STEM = 0x3f6a32;
  const R = mulberry(99);

  const treeFol = merge([ico(0.95, 0, 2.35, 0, 0.85), ico(0.72, 0.5, 1.95, 0.2, 0.9), ico(0.66, -0.45, 2.05, -0.28, 0.9), ico(0.58, 0.06, 2.95, 0.05)].map((g) => grad(g, 0.55, 1.05)));
  const trunk = merge([vc(new THREE.CylinderGeometry(0.13, 0.24, 1.9, 5).translate(0, 0.95, 0), BARK)]);
  const pineFol = merge([new THREE.ConeGeometry(1.0, 1.4, 7).translate(0, 1.35, 0), new THREE.ConeGeometry(0.8, 1.25, 7).translate(0, 2.05, 0), new THREE.ConeGeometry(0.55, 1.05, 7).translate(0, 2.72, 0)].map((g) => grad(g, 0.5, 1.05)));
  const pineTrunk = merge([vc(new THREE.CylinderGeometry(0.1, 0.17, 0.9, 5).translate(0, 0.45, 0), BARK)]);
  const branch = (k, y, len, lean) => new THREE.CylinderGeometry(0.035, 0.1, len, 4).translate(0, len / 2, 0).rotateZ(lean).rotateY(k).translate(0, y, 0);
  const dead = merge([new THREE.CylinderGeometry(0.11, 0.3, 3, 5).translate(0, 1.5, 0), branch(0.3, 1.5, 1.4, 0.95), branch(2.4, 2.0, 1.2, 0.85), branch(4.3, 2.5, 1.0, 0.7), branch(1.4, 2.9, 0.8, 0.5)].map((g) => grad(g, 0.7, 1.1)));
  const bush = merge([ico(0.5, 0, 0.32, 0, 0.75), ico(0.38, 0.36, 0.28, 0.1, 0.8), ico(0.34, -0.32, 0.26, -0.16, 0.8)].map((g) => grad(g, 0.55, 1.05)));
  const fl = [[0, 0], [0.18, 0.12], [-0.14, 0.15]];
  const flowerStem = merge(fl.map(([x, z], k) => vc(new THREE.CylinderGeometry(0.018, 0.022, 0.34 + k * 0.06, 3).translate(x, 0.17 + k * 0.03, z), STEM)));
  const flowerHead = merge(fl.map(([x, z], k) => vc(new THREE.OctahedronGeometry(0.085, 0).scale(1, 0.6, 1).translate(x, 0.36 + k * 0.06, z), 0xffffff)));
  const fern = merge([0, 1, 2, 3, 4, 5].map((k) => grad(new THREE.ConeGeometry(0.13, 0.75, 3).scale(1, 1, 0.3).translate(0, 0.37, 0).rotateZ(0.85 + (k % 2) * 0.2).rotateY(k * 1.05), 0.5, 1.05)));
  const shroomPos = [[0, 0, 1], [0.2, 0.1, 0.7], [-0.12, -0.16, 0.55]];
  const shroomStem = merge(shroomPos.map(([x, z, s]) => vc(new THREE.CylinderGeometry(0.04 * s, 0.06 * s, 0.26 * s, 5).translate(x, 0.13 * s, z), 0xe8dcc8)));
  const shroomCap = merge(shroomPos.map(([x, z, s]) => grad(new THREE.ConeGeometry(0.17 * s, 0.13 * s, 6).translate(x, 0.3 * s, z), 0.8, 1.05)));
  const rock = merge([grad(new THREE.IcosahedronGeometry(0.45, 0).scale(1, 0.6, 0.85).translate(0, 0.14, 0), 0.65, 1)]);
  const bigRock = merge([grad(ico(1.1, 0, 0.35, 0, 0.75), 0.6, 1), grad(ico(0.6, 0.85, 0.15, 0.3, 0.7), 0.6, 1)]);
  const reeds = merge([0, 1, 2, 3, 4].map((k) => grad(new THREE.ConeGeometry(0.03, 0.95 + (k % 3) * 0.2, 3).translate(0, 0.48, 0).rotateZ((k - 2) * 0.12).translate(Math.cos(k * 2.4) * 0.14, 0, Math.sin(k * 2.4) * 0.14), 0.6, 1.1)));
  const cattail = merge([1, 3].map((k) => vc(new THREE.CylinderGeometry(0.045, 0.045, 0.18, 5).translate(0, 0.98, 0).rotateZ((k - 2) * 0.12).translate(Math.cos(k * 2.4) * 0.14, 0, Math.sin(k * 2.4) * 0.14), 0x5a3a26)));
  const lily = merge([grad(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 8, 1, false, 0.3, TAU - 0.6).translate(0, 0.045, 0), 0.8, 1), grad(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 7, 1, false, 0.3, TAU - 0.6).translate(0.38, 0.045, 0.25), 0.8, 1)]);
  const lilyFlower = merge([vc(new THREE.OctahedronGeometry(0.09, 0).scale(1, 0.7, 1).translate(0.05, 0.1, -0.05), 0xffb8d8)]);
  const crystal = merge([new THREE.OctahedronGeometry(0.35, 0).scale(1, 2.8, 1).translate(0, 0.85, 0), new THREE.OctahedronGeometry(0.24, 0).scale(1, 2.3, 1).rotateZ(0.45).translate(0.42, 0.45, 0.1), new THREE.OctahedronGeometry(0.2, 0).scale(1, 2.1, 1).rotateZ(-0.5).rotateY(1.2).translate(-0.32, 0.38, -0.22)].map((g) => grad(g, 0.3, 1.0)));
  const crystalSmall = merge([new THREE.OctahedronGeometry(0.16, 0).scale(1, 2.4, 1).translate(0, 0.32, 0), new THREE.OctahedronGeometry(0.11, 0).scale(1, 2, 1).rotateZ(0.5).translate(0.16, 0.18, 0.05)].map((g) => grad(g, 0.3, 1.0)));
  const column = merge([grad(new THREE.BoxGeometry(0.95, 0.28, 0.95).translate(0, 0.14, 0), 0.6, 0.7), grad(new THREE.CylinderGeometry(0.32, 0.37, 2.4, 8).translate(0, 1.48, 0), 0.75, 1), grad(new THREE.BoxGeometry(0.85, 0.24, 0.85).translate(0, 2.8, 0), 0.95, 1.05)]);
  const fallen = merge([grad(new THREE.CylinderGeometry(0.32, 0.32, 1.9, 8).rotateZ(Math.PI / 2).translate(0, 0.3, 0), 0.6, 1), grad(new THREE.CylinderGeometry(0.33, 0.33, 0.55, 8).rotateX(0.3).translate(1.45, 0.3, 0.25), 0.6, 1), grad(new THREE.BoxGeometry(0.4, 0.25, 0.35).rotateY(0.6).translate(-1.3, 0.12, 0.4), 0.6, 1)]);
  const grave = merge([grad(new THREE.BoxGeometry(0.12, 0.8, 0.12).translate(0, 0.4, 0), 0.7, 1), grad(new THREE.BoxGeometry(0.5, 0.12, 0.12).translate(0, 0.55, 0), 0.9, 1), grad(new THREE.BoxGeometry(0.55, 0.7, 0.16).translate(0.7, 0.32, 0.2), 0.7, 1)]);
  void R;
  return {
    arbol: { parts: [{ geo: trunk }, { geo: treeFol, tint: true }], block: 0.42, scale: [0.85, 1.35], sy: [0.9, 1.2], tilt: 0.08, shadow: true },
    pino: { parts: [{ geo: pineTrunk }, { geo: pineFol, tint: true }], block: 0.4, scale: [0.85, 1.45], sy: [0.9, 1.4], tilt: 0.05, shadow: true },
    arbolMuerto: { parts: [{ geo: dead, tint: true }], block: 0.35, scale: [0.8, 1.3], sy: [0.85, 1.3], tilt: 0.25, shadow: true },
    arbusto: { parts: [{ geo: bush, tint: true }], scale: [0.7, 1.3], tilt: 0, small: true },
    flor: { parts: [{ geo: flowerStem }, { geo: flowerHead, tint: true }], scale: [0.8, 1.3], tilt: 0.2, small: true },
    helecho: { parts: [{ geo: fern, tint: true }], scale: [0.7, 1.3], tilt: 0.1, small: true },
    seta: { parts: [{ geo: shroomStem }, { geo: shroomCap, tint: true }], scale: [0.8, 1.6], tilt: 0.15, small: true },
    setaBrillo: { parts: [{ geo: shroomStem }, { geo: shroomCap, tint: true, glow: true }], scale: [0.8, 1.7], tilt: 0.15, small: true, glowDisc: 1.0 },
    roca: { parts: [{ geo: rock, tint: true }], scale: [0.6, 1.4], tilt: 0.3 },
    rocaGrande: { parts: [{ geo: bigRock, tint: true }], block: 1.0, scale: [0.8, 1.4], tilt: 0.2, shadow: true },
    junco: { parts: [{ geo: reeds, tint: true }, { geo: cattail }], scale: [0.8, 1.2], tilt: 0.1, small: true },
    nenufar: { parts: [{ geo: lily, tint: true }, { geo: lilyFlower }], scale: [0.7, 1.2], tilt: 0, small: true },
    cristal: { parts: [{ geo: crystal, tint: true, glow: true }], block: 0.5, scale: [0.9, 1.6], tilt: 0.2, glowDisc: 2.6 },
    cristalPequeno: { parts: [{ geo: crystalSmall, tint: true, glow: true }], scale: [0.8, 1.5], tilt: 0.3, glowDisc: 1.0 },
    columna: { parts: [{ geo: column, tint: true }], block: 0.5, scale: [0.9, 1.1], sy: [0.45, 1.05], tilt: 0.06, shadow: true },
    columnaCaida: { parts: [{ geo: fallen, tint: true }], scale: [0.9, 1.1], tilt: 0 },
    tumba: { parts: [{ geo: grave, tint: true }], scale: [0.9, 1.2], tilt: 0.25 },
  };
}

/* =====================================================================
   Landmarks: one big structure in most regions. Each returns its group,
   the solid circles (local coords) and, if it moves, an anim(t) function.
   ===================================================================== */
const lamC = (THREE, c, o = {}) => fadeMat(new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...o }));
const STONE = 0x6a6c7e, STONE_D = 0x55576a;
const LANDMARKS = {
  menhires(THREE, R) {
    const g = new THREE.Group(), solids = [], st = lamC(THREE, STONE), st2 = lamC(THREE, STONE_D), rune = new THREE.MeshBasicMaterial({ color: 0x5cf2c8 });
    const n = 7;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU, r = 3.1, h = 1.8 + R() * 1.4;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, h, 0.5), k % 2 ? st : st2); m.position.set(Math.cos(a) * r, h / 2 - 0.1, Math.sin(a) * r); m.rotation.set((R() - 0.5) * 0.2, -a, (R() - 0.5) * 0.25); g.add(m);
      if (k % 3 === 0) { const rr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.2), rune); rr.position.set(Math.cos(a) * (r - 0.27), h * 0.55, Math.sin(a) * (r - 0.27)); rr.rotation.y = -a; rr.userData.noShadow = true; g.add(rr); }
      solids.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: 0.45 });
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 2.4), st); lintel.position.set(Math.cos(0) * 3.1, 3.0, 0); g.add(lintel);
    const altar = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 0.45, 7), st2); altar.position.y = 0.22; g.add(altar);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), rune); orb.position.y = 1.0; orb.userData.noShadow = orb.userData.keep = true; g.add(orb);
    solids.push({ x: 0, z: 0, r: 0.8 });
    return { g, solids, glow: [5, 0x5cf2c8], anim: (t) => { orb.position.y = 1.0 + Math.sin(t * 1.6) * 0.15; orb.rotation.y = t; } };
  },
  pozo(THREE) {
    const g = new THREE.Group(), st = lamC(THREE, STONE), wood = lamC(THREE, 0x5a3a26), roof = lamC(THREE, 0x7a3a2a);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.9, 10), st); ring.position.y = 0.45; g.add(ring);
    const wtr = new THREE.Mesh(new THREE.CircleGeometry(0.85, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a5a68 })); wtr.position.y = 0.88; wtr.userData.noShadow = true; g.add(wtr);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.16), wood); p.position.set(s * 1.0, 1.4, 0); g.add(p); }
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.9, 4), roof); top.position.y = 2.9; top.rotation.y = Math.PI / 4; top.scale.z = 0.7; g.add(top);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.0, 5).rotateZ(Math.PI / 2), wood); bar.position.y = 2.1; g.add(bar);
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0xffc46a })); lamp.position.set(1.0, 1.9, 0.25); lamp.userData.noShadow = true; g.add(lamp);
    return { g, solids: [{ x: 0, z: 0, r: 1.25 }], glow: [3.5, 0xffc46a] };
  },
  arbolAncestral(THREE, R, o) {
    const g = new THREE.Group(), bark = lamC(THREE, 0x4a3426), lamp = new THREE.MeshBasicMaterial({ color: 0xffd08a });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.3, 6.2, 7), bark); trunk.position.y = 3.0; g.add(trunk);
    for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + R() * 0.4, r = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.4, 2.2, 5), bark); r.position.set(Math.cos(a) * 1.25, 0.35, Math.sin(a) * 1.25); r.rotation.set(0, -a, 0); r.rotateZ(1.25); g.add(r); }
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.5, b = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.32, 2.6, 5), bark); b.position.set(Math.cos(a) * 1.0, 5.6, Math.sin(a) * 1.0); b.rotation.set(Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8); g.add(b); }
    const fol = o.fol;
    const blobs = [[0, 7.6, 0, 2.9], [2.1, 6.8, 0.6, 2.1], [-1.9, 6.9, -0.7, 2.2], [0.5, 6.7, -2.0, 2.0], [-0.6, 6.6, 2.0, 2.0], [0.3, 9.1, 0.2, 1.7]];
    blobs.forEach(([x, y, z, r], k) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), lamC(THREE, fol[k % fol.length].clone().multiplyScalar(0.8 + (y - 6.5) * 0.12))); m.position.set(x, y, z); m.scale.y = 0.8; m.rotation.set(R(), R(), R()); g.add(m); });
    const lamps = [];
    for (let k = 0; k < 5; k++) { const a = R() * TAU, d = 1.6 + R() * 1.6, l = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), lamp); l.position.set(Math.cos(a) * d, 4.6 + R() * 1.2, Math.sin(a) * d); l.userData.noShadow = l.userData.keep = true; g.add(l); lamps.push([l, l.position.y, R() * 9]); }
    return { g, solids: [{ x: 0, z: 0, r: 1.35 }], glow: [7, 0xffd08a], anim: (t) => { for (const [l, y, p] of lamps) l.position.y = y + Math.sin(t * 1.3 + p) * 0.12; } };
  },
  arbolMuertoGigante(THREE, R) {
    const g = new THREE.Group(), bark = lamC(THREE, 0x3a2e2a), moss = lamC(THREE, 0x4a6a3a), glow = new THREE.MeshBasicMaterial({ color: 0xb8ff6a });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.1, 5.5, 6), bark); trunk.position.y = 2.6; trunk.rotation.z = 0.08; g.add(trunk);
    const lamps = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + R() * 0.5, len = 2.2 + R() * 1.6, y = 3.2 + R() * 2.2;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.25, len, 4).translate(0, len / 2, 0), bark); b.position.set(0, y, 0); b.rotation.set(0, -a, 0); b.rotateZ(-(0.9 + R() * 0.5)); g.add(b);
      const tip = new THREE.Vector3(0, len, 0).applyEuler(b.rotation).add(b.position);
      const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.02, 1.4, 3), moss); vine.position.set(tip.x, tip.y - 0.7, tip.z); vine.userData.noShadow = true; g.add(vine);
      if (k % 2 === 0) { const l = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glow); l.position.set(tip.x, tip.y - 1.5, tip.z); l.userData.noShadow = l.userData.keep = true; g.add(l); lamps.push([l, R() * 9]); }
    }
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU, r = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.35, 1.8, 4), bark); r.position.set(Math.cos(a) * 1.0, 0.3, Math.sin(a) * 1.0); r.rotation.set(0, -a, 0); r.rotateZ(1.2); g.add(r); }
    return { g, solids: [{ x: 0, z: 0, r: 1.1 }], glow: [6, 0xb8ff6a], anim: (t) => { for (const [l, p] of lamps) l.scale.setScalar(0.8 + Math.sin(t * 2 + p) * 0.25); } };
  },
  santuario(THREE, R) {
    const g = new THREE.Group(), red = lamC(THREE, 0x9a3a2a), dark = lamC(THREE, 0x2a2228), st = lamC(THREE, STONE), lampM = new THREE.MeshBasicMaterial({ color: 0xffc46a });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.4, 8), red); p.position.set(s * 1.7, 1.7, 0); g.add(p); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.3, 0.5), dark); top.position.y = 3.5; g.add(top);
    const top2 = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.22, 0.36), red); top2.position.y = 2.9; g.add(top2);
    const lamps = [];
    for (const s of [-1, 1]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 1.0, 6), st); base.position.set(s * 2.9, 0.5, 1.2); g.add(base);
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.4, 4), st); hood.position.set(s * 2.9, 1.55, 1.2); hood.rotation.y = Math.PI / 4; g.add(hood);
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), lampM); l.position.set(s * 2.9, 1.18, 1.2); l.userData.noShadow = l.userData.keep = true; g.add(l); lamps.push(l);
    }
    const steps = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.14, 1.6), st); steps.position.y = 0.07; steps.userData.noShadow = true; g.add(steps);
    return { g, solids: [{ x: -1.7, z: 0, r: 0.35 }, { x: 1.7, z: 0, r: 0.35 }, { x: -2.9, z: 1.2, r: 0.4 }, { x: 2.9, z: 1.2, r: 0.4 }], glow: [7, 0xffb050], anim: (t) => { lamps.forEach((l, k) => l.scale.setScalar(0.92 + Math.sin(t * 7 + k * 3) * 0.06)); } };
  },
  torre(THREE, R) {
    const g = new THREE.Group(), st = lamC(THREE, STONE), st2 = lamC(THREE, STONE_D), win = new THREE.MeshBasicMaterial({ color: 0xffb860 }), dark = lamC(THREE, 0x1a1820);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.95, 5.4, 9), st); body.position.y = 2.7; g.add(body);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.35, 9), st2); band.position.y = 5.5; g.add(band);
    for (let k = 0; k < 9; k++) { if (k === 2 || k === 3 || k === 6) continue; const a = (k / 9) * TAU, h = 0.5 + R() * 0.8, c = new THREE.Mesh(new THREE.BoxGeometry(0.8, h, 0.45), st); c.position.set(Math.cos(a) * 1.55, 5.7 + h / 2, Math.sin(a) * 1.55); c.rotation.y = -a; g.add(c); }
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.3), dark); door.position.set(0, 0.8, 1.85); g.add(door);
    for (const [y, a] of [[3.0, 0.9], [4.2, -1.2]]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 0.2), win); w.position.set(Math.sin(a) * 1.72, y, Math.cos(a) * 1.72); w.rotation.y = a; w.userData.noShadow = true; g.add(w); }
    for (let k = 0; k < 7; k++) { const a = R() * TAU, d = 2.3 + R() * 1.4, r = new THREE.Mesh(new THREE.BoxGeometry(0.4 + R() * 0.4, 0.3 + R() * 0.3, 0.35 + R() * 0.3), k % 2 ? st : st2); r.position.set(Math.cos(a) * d, 0.15, Math.sin(a) * d); r.rotation.set(R(), R(), R()); g.add(r); }
    return { g, solids: [{ x: 0, z: 0, r: 2.0 }], glow: [3, 0xffb860] };
  },
  arco(THREE, R) {
    const g = new THREE.Group(), st = lamC(THREE, STONE), st2 = lamC(THREE, STONE_D), ivy = lamC(THREE, 0x3f7a3a);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.85, s > 0 ? 4.2 : 2.6, 0.85), st); p.position.set(s * 2.0, (s > 0 ? 4.2 : 2.6) / 2, 0); g.add(p); }
    for (let k = 0; k < 5; k++) { const a = Math.PI * (k / 8), x = Math.cos(a) * 2.0, y = 4.2 + Math.sin(a) * 1.4; const b = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.8), k % 2 ? st : st2); b.position.set(x, y, 0); b.rotation.z = a + Math.PI / 2; g.add(b); }
    for (let k = 0; k < 5; k++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 0.5), st2); r.position.set(-1.0 + R() * 1.8, 0.2, (R() - 0.5) * 2.2); r.rotation.set(R(), R(), R()); g.add(r); }
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.9), ivy); v.position.set(2.02, 1.4, 0.02); v.scale.set(1.03, 1, 1.03); g.add(v);
    return { g, solids: [{ x: -2.0, z: 0, r: 0.6 }, { x: 2.0, z: 0, r: 0.6 }] };
  },
  estatua(THREE, R) {
    const g = new THREE.Group(), st = lamC(THREE, 0x7a7c8e), st2 = lamC(THREE, STONE_D), moss = lamC(THREE, 0x4a6a3a), glow = new THREE.MeshBasicMaterial({ color: 0x5cf2c8 });
    const ped = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.0, 2.0), st2); ped.position.y = 0.5; g.add(ped);
    const ped2 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.3, 1.6), st); ped2.position.y = 1.15; g.add(ped2);
    const fig = new THREE.Group(); fig.position.y = 1.3; fig.rotation.z = 0.06; g.add(fig);
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.6, 6), st); cloak.position.y = 1.3; fig.add(cloak);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 6), st); hood.position.y = 2.95; fig.add(hood);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.2, 5), st2); staff.position.set(0.75, 1.6, 0.2); fig.add(staff);
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), glow); lamp.position.set(0.75, 3.35, 0.2); lamp.userData.noShadow = lamp.userData.keep = true; fig.add(lamp);
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.35, 2.05), moss); m.position.y = 0.2; g.add(m);
    return { g, solids: [{ x: 0, z: 0, r: 1.35 }], glow: [4.5, 0x5cf2c8], anim: (t) => { lamp.rotation.y = t * 0.8; lamp.scale.setScalar(1 + Math.sin(t * 2) * 0.12); } };
  },
  geoda(THREE, R) {
    const g = new THREE.Group(), rock = lamC(THREE, 0x2e2c48), cols = [0x5cf2e8, 0xa08aff, 0xff7ad8];
    const base = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8, 0), rock); base.scale.set(1.2, 0.45, 1.2); base.position.y = 0.2; g.add(base);
    const shards = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + R() * 0.3, d = k === 0 ? 0 : 0.9 + R() * 0.9, h = k === 0 ? 4.2 : 1.6 + R() * 2.2;
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: cols[k % 3] })); m.scale.set(k === 0 ? 1.4 : 1, h, k === 0 ? 1.4 : 1);
      m.position.set(Math.cos(a) * d, h * 0.42, Math.sin(a) * d); m.rotation.set(Math.sin(a) * d * 0.25, R(), -Math.cos(a) * d * 0.25); m.userData.noShadow = true; g.add(m); shards.push(m);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.06, 4, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xa08aff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); ring.position.y = 2.4; ring.userData.noShadow = ring.userData.keep = true; g.add(ring);
    return { g, solids: [{ x: 0, z: 0, r: 1.7 }], glow: [9, 0xa08aff], anim: (t) => { ring.position.y = 2.4 + Math.sin(t * 0.9) * 0.4; ring.rotation.y = t * 0.3; } };
  },
};

/* bake a landmark's still parts into one mesh per material (a few draw calls instead of dozens) */
function mergeStatic(THREE, g) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), groups = new Map(), drop = [];
  g.traverse((o) => {
    if (!o.isMesh || o.userData.keep) return;
    const key = o.material.uuid + (o.userData.noShadow ? 'n' : 's');
    if (!groups.has(key)) groups.set(key, { mat: o.material, shadow: !o.userData.noShadow, geos: [] });
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    groups.get(key).geos.push(geo); drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  for (const { mat, shadow, geos } of groups.values()) {
    let n = 0; for (const q of geos) n += q.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let off = 0;
    for (const q of geos) { pos.set(q.attributes.position.array, off * 3); if (q.attributes.normal) nor.set(q.attributes.normal.array, off * 3); off += q.attributes.position.count; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = shadow; g.add(m);
  }
}
