import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

/* =====================================================================
   ÚLTIMO NÚCLEO — defensa de núcleo roguelike, low poly + post pixel art
   ===================================================================== */

/* ---------------- config ---------------- */
const GRID = 64;                 // tiles per side of the corruption grid
const TILE = 1.25;               // world units per tile
const MARGIN = 14;               // decorative terrain tiles outside the grid
const ARENA_T = 28.5;            // arena radius (tiles)
const ARENA_W = ARENA_T * TILE;  // arena radius (world)
const CORE_T = 2.7;              // plaza radius (tiles), never corrupts
const RING_T = 4.4;              // corrupted tiles inside this radius hurt the core
const MAX_ENEMIES = 170;

/* ---------------- utils ---------------- */
const $ = (id) => document.getElementById(id);
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const randi = (n) => (Math.random() * n) | 0;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash2(x, y) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295; }
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
function fmtTime(s) { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

/* ---------------- pixel icons ---------------- */
const PAL = { c: '#7ffcff', C: '#2fb8a0', w: '#ffffff', r: '#ef4b5f', R: '#8a1830', y: '#ffd36a', o: '#ff9a3a', p: '#a874ff', P: '#4a2a7a', g: '#6ee06a', G: '#2f8a3a', b: '#8a5a3a', s: '#c8c8d8', k: '#2a2440', B: '#5d7bff' };
const ICONS = {
  bolt: ['..cccc..', '.cwwccc.', 'cwwcccCc', 'cwccccCc', 'ccccccCc', 'cccccCCc', '.cCCCCc.', '..cccc..'],
  orbit: ['..ssss..', '.s....s.', 's......w', '.......s', '......s.', '.....b..', '....b...', '...b....'],
  nova: ['...y....', '.y.y.y..', '..yyy...', 'yyywyyy.', '..yyy...', '.y.y.y..', '...y....', '........'],
  chain: ['....yy..', '...yy...', '..yy....', '.yyyyy..', '...yy...', '..yy....', '.yy.....', '.y......'],
  mortar: ['.....o.y', '....o.y.', '...kk...', '..kkkk..', '.kkskkk.', '.kskkkk.', '.kkkkkk.', '..kkkk..'],
  heart: ['........', '.rr..rr.', 'rwrrrrrr', 'rrrrrrrr', 'rrrrrrrr', '.rrrrrr.', '..rrrr..', '...rr...'],
  boots: ['........', '..bbb...', '..bbb...', '..bbb...', '..bbbb..', '..bbbbbb', '.bbbbbbb', '.kkkkkkk'],
  edge: ['.......s', '......sw', '.....sw.', '....sw..', '.y.sw...', '..yw....', '.byy....', 'b..y....'],
  hourglass: ['.bbbbbb.', '.y....y.', '..yyyy..', '...yy...', '...yy...', '..y..y..', '.yyyyyy.', '.bbbbbb.'],
  magnet: ['.rr..ss.', '.rr..ss.', '.rr..rr.', '.rr..rr.', '.rr..rr.', '.rrrrrr.', '..rrrr..', '........'],
  salt: ['...ww...', '..wccw..', '..wccw..', '.wcccCw.', '.wccCCw.', '..wcCw..', '..wCCw..', '...ww...'],
  root: ['.....gg.', '...gggg.', '..ggGgg.', '.ggGgg..', '.gGgg...', '.Ggg....', 'G.......', 'b.......'],
  bond: ['...cc...', '..cwcc..', '.cwcccc.', 'cccccccC', '.ccccCC.', '..cccC..', '...cC...', '.kkkkkk.'],
  amp: ['p..pp..p', '.p....p.', '..pppp..', 'p.p..p.p', 'p.p..p.p', '..pppp..', '.p....p.', 'p..pp..p'],
  dash: ['........', '.c..c...', '..c..c..', '...c..c.', '...c..c.', '..c..c..', '.c..c...', '........'],
  purge: ['...cc...', '.c.cc.c.', '..cwwc..', 'cccwwccc', 'cccwwccc', '..cwwc..', '.c.cc.c.', '...cc...'],
  potion: ['...ss...', '...ss...', '..s..s..', '.srrrrs.', '.rrwrrr.', '.rrrrrr.', '.rrrrrr.', '..rrrr..'],
  cursor: ['cc......', 'cwc.....', 'cwwc....', 'cwwwc...', 'cwwwc...', 'cwwc....', 'cwc.....', 'cc......'],
  book: ['........', '.pppppp.', '.pwwwwps', '.ppppps.', '.pwwwwps', '.pppppps', '.pppppp.', '........'],
  gear: ['...ss...', '.s.ss.s.', '..ssss..', 'sss..sss', 'sss..sss', '..ssss..', '.s.ss.s.', '...ss...'],
};
const iconCache = {};
function iconURL(name) {
  if (iconCache[name]) return iconCache[name];
  const rows = ICONS[name]; const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) { g.fillStyle = PAL[ch]; g.fillRect(x, y, 1, 1); } }));
  return (iconCache[name] = c.toDataURL());
}
function drawPortrait() {
  const rows = [
    '......PPPP......', '....PPPPPPPP....', '...PPPPPPPPPP...', '..PPPPkkkkPPPP..', '..PPPkkkkkkPPP..', '.PPPkkkkkkkkPPP.',
    '.PPPkkckkckkPPP.', '.PPPkkckkckkPPP.', '.PPPkkkkkkkkPPP.', '.PPPPkkkkkkPPPP.', '..PPPPkkkkPPPP..', '..sPPPPPPPPPPs..',
    '.sssPPPPPPPPsss.', 'sssssPPooPPsssss', 'ssssssPooPssssss', 'ssssssssssssssss'];
  const pal = { P: '#463a66', k: '#0d0b18', c: '#7ffcff', s: '#2c3550', o: '#ffb347' };
  const g = $('portrait').getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
}

/* ---------------- saved settings + records (per browser) ---------------- */
function loadJSON(key, defaults) { try { return Object.assign({}, defaults, JSON.parse(localStorage.getItem(key) || '{}')); } catch (e) { return { ...defaults }; } }
function saveJSON(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* storage blocked: keep in memory */ } }
const REC_DEF = { runs: 0, bestWave: 0, bestTime: 0, bestLevel: 0, nests: 0, kills: 0 };
const SET = loadJSON('un.settings', { sound: true, shake: true, dmg: true });
let REC = loadJSON('un.records', REC_DEF);

/* ---------------- audio (tiny synth) ---------------- */
const Snd = { ctx: null, master: null, muted: false, last: {}, noise: null };
function initAudio() {
  if (Snd.ctx) { if (Snd.ctx.state === 'suspended') Snd.ctx.resume(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext; Snd.ctx = new AC();
    Snd.master = Snd.ctx.createGain(); Snd.master.gain.value = 0.32; Snd.master.connect(Snd.ctx.destination);
    const len = Snd.ctx.sampleRate * 0.6; Snd.noise = Snd.ctx.createBuffer(1, len, Snd.ctx.sampleRate);
    const d = Snd.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // ambient drone
    const lp = Snd.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    const dg = Snd.ctx.createGain(); dg.gain.value = 0.05; lp.connect(dg); dg.connect(Snd.master);
    [55, 55.6, 82.4].forEach((f) => { const o = Snd.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); });
    const lfo = Snd.ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = Snd.ctx.createGain(); lg.gain.value = 120; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  } catch (e) { Snd.ctx = null; }
}
function tone(f, f2, type, d, v, delay = 0) {
  const c = Snd.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
  o.connect(g); g.connect(Snd.master); o.start(t); o.stop(t + d + 0.03);
}
function noise(d, v, f, delay = 0, ftype = 'lowpass') {
  const c = Snd.ctx, t = c.currentTime + delay, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = Snd.noise; fl.type = ftype; fl.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
  s.connect(fl); fl.connect(g); g.connect(Snd.master); s.start(t); s.stop(t + d + 0.03);
}
function sfx(name) {
  if (!Snd.ctx || Snd.muted) return;
  const now = performance.now(); const gap = name === 'pickup' ? 35 : 55;
  if (now - (Snd.last[name] || 0) < gap) return; Snd.last[name] = now;
  switch (name) {
    case 'shoot': tone(900, 500, 'square', 0.06, 0.04); break;
    case 'hit': noise(0.05, 0.08, 2400); break;
    case 'kill': tone(320, 90, 'square', 0.12, 0.06); break;
    case 'pickup': tone(1100 + rand(300), 1800, 'sine', 0.05, 0.05); break;
    case 'level': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0, 'square', 0.12, 0.07, i * 0.07)); break;
    case 'hurt': tone(160, 70, 'sawtooth', 0.18, 0.12); noise(0.1, 0.1, 900); break;
    case 'corr': tone(110, 80, 'sawtooth', 0.12, 0.05); break;
    case 'nova': tone(300, 900, 'sine', 0.25, 0.08); noise(0.2, 0.05, 3000, 0, 'highpass'); break;
    case 'zap': noise(0.12, 0.1, 5000, 0, 'highpass'); tone(1400, 300, 'sawtooth', 0.1, 0.04); break;
    case 'boom': noise(0.45, 0.28, 500); tone(120, 40, 'sine', 0.4, 0.2); break;
    case 'nest': noise(0.9, 0.35, 380); tone(90, 30, 'sine', 0.8, 0.3); [392, 523, 659].forEach((f, i) => tone(f, 0, 'triangle', 0.25, 0.06, 0.2 + i * 0.08)); break;
    case 'purge': tone(200, 1200, 'sine', 0.5, 0.12); noise(0.5, 0.12, 4000, 0, 'highpass'); break;
    case 'dash': noise(0.15, 0.09, 1800, 0, 'bandpass'); break;
    case 'wave': tone(110, 0, 'sawtooth', 0.7, 0.09); tone(164.8, 0, 'sawtooth', 0.7, 0.07, 0.05); tone(55, 0, 'square', 0.9, 0.06); break;
    case 'clear': [392, 494, 587, 784, 988].forEach((f, i) => tone(f, 0, 'triangle', 0.3, 0.08, i * 0.09)); break;
    case 'core': tone(220, 110, 'square', 0.2, 0.06); break;
    case 'spit': tone(500, 200, 'sine', 0.1, 0.04); break;
  }
}

/* ---------------- renderer + pixel post ---------------- */
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;

const scene = new THREE.Scene();
const SKY = 0x0b0c1a;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 30, 58);

const camera = new THREE.PerspectiveCamera(34, 1, 2, 110);
const CAM_OFF = new THREE.Vector3(0, 22, 16);
const camTarget = new THREE.Vector3(0, 0, 4);

let rt = null;
const postMat = new THREE.ShaderMaterial({
  uniforms: { tColor: { value: null }, tDepth: { value: null }, res: { value: new THREE.Vector2(320, 180) }, cNear: { value: camera.near }, cFar: { value: camera.far }, hurt: { value: 0 }, flash: { value: 0 }, flashCol: { value: new THREE.Color(0.5, 1, 0.9) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 res; uniform float cNear; uniform float cFar; uniform float hurt; uniform float flash; uniform vec3 flashCol;
    varying vec2 vUv;
    float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * cNear * cFar / (cFar + cNear - z * (cFar - cNear)); }
    float bayer(vec2 p){
      int x = int(mod(p.x, 4.0)); int y = int(mod(p.y, 4.0)); int i = x + y * 4;
      float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
      return m[i] / 16.0;
    }
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main(){
      vec2 px = 1.0 / res;
      vec3 col = texture2D(tColor, vUv).rgb;
      float d  = lin(texture2D(tDepth, vUv).r);
      float d1 = lin(texture2D(tDepth, vUv + vec2(px.x, 0.0)).r);
      float d2 = lin(texture2D(tDepth, vUv - vec2(px.x, 0.0)).r);
      float d3 = lin(texture2D(tDepth, vUv + vec2(0.0, px.y)).r);
      float d4 = lin(texture2D(tDepth, vUv - vec2(0.0, px.y)).r);
      float mn = min(min(d1, d2), min(d3, d4));
      float edge = step(0.5 + d * 0.025, d - mn);
      col = mix(col, col * 0.22, edge * 0.9);
      col = aces(col * 1.25);
      col = pow(col, vec3(1.0 / 2.2));
      vec2 q = vUv - 0.5;
      col *= 1.0 - dot(q, q) * 1.25;
      col = mix(col, vec3(0.72, 0.05, 0.14), hurt * smoothstep(0.18, 0.75, length(q)) * 0.85);
      col += flash * flashCol * 0.6;
      float L = 22.0;
      col = floor(col * L + bayer(gl_FragCoord.xy)) / L;
      gl_FragColor = vec4(col, 1.0);
    }`,
  depthTest: false, depthWrite: false,
});
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));

let LW = 320, LH = 180;
function resize() {
  const w = innerWidth, h = innerHeight;
  const pix = Math.max(2, Math.round(Math.min(h, w * 0.75) / 330));
  LW = Math.max(140, Math.floor(w / pix)); LH = Math.max(100, Math.floor(h / pix));
  renderer.setSize(LW, LH, false);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  if (rt) rt.dispose();
  rt = new THREE.WebGLRenderTarget(LW, LH, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  rt.depthTexture = new THREE.DepthTexture(LW, LH);
  postMat.uniforms.tColor.value = rt.texture; postMat.uniforms.tDepth.value = rt.depthTexture;
  postMat.uniforms.res.value.set(LW, LH);
  camera.aspect = w / h; camera.fov = camera.aspect < 1 ? 34 / Math.max(0.55, camera.aspect) * 0.85 : 34; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

/* ---------------- lights ---------------- */
scene.add(new THREE.HemisphereLight(0x6a78c8, 0x24122e, 1.15));
const moon = new THREE.DirectionalLight(0x9fb4ff, 1.5);
moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024);
Object.assign(moon.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
moon.shadow.bias = -0.002;
scene.add(moon, moon.target);
const coreLight = new THREE.PointLight(0x5cf2c8, 9, 20, 1); coreLight.position.set(0, 3.2, 0); scene.add(coreLight);
const lantern = new THREE.PointLight(0xffa64a, 6, 11, 1); scene.add(lantern);

/* ---------------- materials + helpers ---------------- */
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...o });
const basic = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
const GLOW = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
function glowDisc(color, size, opacity = 0.6) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: GLOW, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.07; return m;
}
function shadowAll(o, cast = true, recv = false) { o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } }); return o; }
function mergeGeos(geos) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; parts.forEach((g) => (n += g.attributes.position.count));
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), hasCol = !!parts[0].attributes.color, col = hasCol ? new Float32Array(n * 3) : null;
  let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (hasCol) col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (hasCol) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
function colorByHeight(geo, stops) { // stops: [[y, Color], ...] ascending
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); let k = 0; while (k < stops.length - 2 && y > stops[k + 1][0]) k++;
    const [y0, c0] = stops[k], [y1, c1] = stops[k + 1]; tmp.copy(c0).lerp(c1, clamp((y - y0) / (y1 - y0 || 1), 0, 1));
    c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}

/* ---------------- tiles ---------------- */
const NT = GRID * GRID;
const tdist = new Float32Array(NT), valid = new Uint8Array(NT);
for (let i = 0; i < NT; i++) {
  const gx = i % GRID, gz = (i / GRID) | 0, dx = gx - GRID / 2 + 0.5, dz = gz - GRID / 2 + 0.5, d = Math.hypot(dx, dz);
  tdist[i] = d; valid[i] = d < ARENA_T && d >= CORE_T ? 1 : 0;
}
const tx = (i) => ((i % GRID) - GRID / 2 + 0.5) * TILE;
const tz = (i) => (((i / GRID) | 0) - GRID / 2 + 0.5) * TILE;
function tileAt(x, z) { const gx = Math.floor(x / TILE + GRID / 2), gz = Math.floor(z / TILE + GRID / 2); if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) return -1; return gz * GRID + gx; }
const ringTiles = []; for (let i = 0; i < NT; i++) if (valid[i] && tdist[i] < RING_T) ringTiles.push(i);
const validCount = valid.reduce((a, b) => a + b, 0);

/* ---------------- terrain mesh ---------------- */
const GW = GRID + MARGIN * 2;
function vHeight(vx, vz) {
  const gx = vx - MARGIN, gz = vz - MARGIN, wx = (gx - GRID / 2) * TILE, wz = (gz - GRID / 2) * TILE, d = Math.hypot(wx, wz);
  let h = (hash2(vx, vz) - 0.5) * 0.16; const edge = ARENA_W + 0.8;
  if (d > edge) { const t = Math.min(1, (d - edge) / 5); h += t * t * (2.2 + hash2(vx + 7, vz + 3) * 2.8) + t * hash2(vx * 3, vz) * 0.9; }
  return h;
}
const healthy = new Float32Array(NT * 3), blighted = new Float32Array(NT * 3);
const quadOf = new Int32Array(NT).fill(-1);
const terrainGeo = new THREE.BufferGeometry();
{
  const pos = new Float32Array(GW * GW * 18), col = new Float32Array(GW * GW * 18);
  const C = (hex) => new THREE.Color(hex);
  const grassA = C(0x26422a), grassB = C(0x33542f), dirt = C(0x4a3a2c), plaza = C(0x4a4a5c), plaza2 = C(0x3d3e50), rockA = C(0x2a2c3c), rockB = C(0x3f4356), moss = C(0x2c3d2e);
  const corrA = C(0x2a1233), corrB = C(0x3a1840), vein = C(0x5e1530), tmp = new THREE.Color();
  const pathAng = [0.35, 2.45, 4.35];
  let q = 0;
  for (let b = 0; b < GW; b++) for (let a = 0; a < GW; a++, q++) {
    const corners = [[a, b], [a, b + 1], [a + 1, b], [a + 1, b], [a, b + 1], [a + 1, b + 1]];
    let hsum = 0;
    corners.forEach(([vx, vz], k) => {
      const h = vHeight(vx, vz); hsum += h;
      pos[q * 18 + k * 3] = (vx - MARGIN - GRID / 2) * TILE; pos[q * 18 + k * 3 + 1] = h; pos[q * 18 + k * 3 + 2] = (vz - MARGIN - GRID / 2) * TILE;
    });
    const gx = a - MARGIN, gz = b - MARGIN, inGrid = gx >= 0 && gz >= 0 && gx < GRID && gz < GRID, i = inGrid ? gz * GRID + gx : -1;
    const r = hash2(a * 13, b * 7);
    const wx = (gx - GRID / 2 + 0.5) * TILE, wz = (gz - GRID / 2 + 0.5) * TILE, d = Math.hypot(wx, wz) / TILE;
    if (d < CORE_T) tmp.copy((gx + gz) % 2 ? plaza : plaza2).multiplyScalar(0.9 + r * 0.2);
    else if (d < ARENA_T) {
      tmp.copy(grassA).lerp(grassB, r);
      const ang = Math.atan2(wz, wx);
      for (const pa of pathAng) { const off = Math.abs(angDiff(ang, pa + Math.sin(d * 0.35) * 0.18)) * d; if (off < 0.9 && d < ARENA_T - 1.5) tmp.copy(dirt).multiplyScalar(0.85 + r * 0.3); }
    } else { const hh = hsum / 6; tmp.copy(rockA).lerp(rockB, clamp(hh / 4, 0, 1)); if (r > 0.7 && hh < 2) tmp.lerp(moss, 0.6); tmp.multiplyScalar(0.85 + r * 0.25); }
    for (let k = 0; k < 6; k++) { col[q * 18 + k * 3] = tmp.r; col[q * 18 + k * 3 + 1] = tmp.g; col[q * 18 + k * 3 + 2] = tmp.b; }
    if (i >= 0) {
      quadOf[i] = q; healthy[i * 3] = tmp.r; healthy[i * 3 + 1] = tmp.g; healthy[i * 3 + 2] = tmp.b;
      const cc = (r > 0.88 ? vein : corrA.clone().lerp(corrB, hash2(a, b * 3)));
      blighted[i * 3] = cc.r; blighted[i * 3 + 1] = cc.g; blighted[i * 3 + 2] = cc.b;
    }
  }
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  terrainGeo.computeVertexNormals();
}
const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
terrain.receiveShadow = true; scene.add(terrain);
const tColAttr = terrainGeo.attributes.color;
// dark floor far beyond the terrain so the horizon is never empty
const abyss = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), basic(0x0b0c1a)); abyss.rotation.x = -Math.PI / 2; abyss.position.y = -0.4; scene.add(abyss);

/* ---------------- corruption spikes + grass tufts (instanced) ---------------- */
const spikeGeo = colorByHeight(new THREE.ConeGeometry(0.2, 1, 4, 2).translate(0, 0.5, 0), [[0, new THREE.Color(0x1a0a22)], [0.5, new THREE.Color(0x3a1a4a)], [1, new THREE.Color(0xff2a4a)]]);
const spikeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x1a0410 });
const SPT = 3; // spikes per tile
const spikeBase = new Int32Array(NT).fill(-1);
let spikeCount = 0; for (let i = 0; i < NT; i++) if (valid[i]) { spikeBase[i] = spikeCount; spikeCount += SPT; }
const spikes = new THREE.InstancedMesh(spikeGeo, spikeMat, spikeCount);
spikes.frustumCulled = false; spikes.castShadow = true; spikes.receiveShadow = true;
const spikeP = new Float32Array(spikeCount * 6); // ox, oz, rotY, tiltX, tiltZ, height
const dummy = new THREE.Object3D();
{
  const tc = new THREE.Color();
  for (let i = 0; i < NT; i++) {
    if (spikeBase[i] < 0) continue;
    for (let k = 0; k < SPT; k++) {
      const s = spikeBase[i] + k, o = s * 6;
      spikeP[o] = rand(-0.5, 0.5) * TILE; spikeP[o + 1] = rand(-0.5, 0.5) * TILE; spikeP[o + 2] = rand(TAU);
      spikeP[o + 3] = rand(-0.35, 0.35); spikeP[o + 4] = rand(-0.35, 0.35); spikeP[o + 5] = k === 0 ? rand(1.0, 1.9) : rand(0.5, 1.2);
      tc.setScalar(rand(0.75, 1.25)); spikes.setColorAt(s, tc);
      dummy.position.set(tx(i), 0, tz(i)); dummy.scale.setScalar(0.0001); dummy.updateMatrix(); spikes.setMatrixAt(s, dummy.matrix);
    }
  }
}
scene.add(spikes);

const tuftGeo = mergeGeos([0, 1, 2].map((k) => colorByHeight(new THREE.ConeGeometry(0.06, 0.42, 3, 1).translate(0, 0.21, 0).rotateZ(0.35).rotateY(k * 2.1), [[0, new THREE.Color(0x1d3a20)], [0.42, new THREE.Color(0x7fb86a)]])));
const tuftMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const tuftOf = new Int32Array(NT).fill(-1); let tuftCount = 0;
for (let i = 0; i < NT; i++) if (valid[i] && hash2(i, 91) < 0.55) tuftOf[i] = tuftCount++;
const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount); tufts.frustumCulled = false;
const tuftP = new Float32Array(tuftCount * 4);
{
  const tc = new THREE.Color();
  for (let i = 0; i < NT; i++) {
    const t = tuftOf[i]; if (t < 0) continue;
    tuftP[t * 4] = rand(-0.4, 0.4) * TILE; tuftP[t * 4 + 1] = rand(-0.4, 0.4) * TILE; tuftP[t * 4 + 2] = rand(TAU); tuftP[t * 4 + 3] = rand(0.7, 1.4);
    tc.setHSL(0.27 + rand(0.06), 0.4, rand(0.35, 0.6)); tufts.setColorAt(t, tc);
  }
}
scene.add(tufts);

/* ---------------- corruption state ---------------- */
const corr = new Uint8Array(NT), cv = new Float32Array(NT), bless = new Float32Array(NT);
const clist = new Int32Array(NT), cpos = new Int32Array(NT).fill(-1); let ccount = 0;
const animTiles = new Set(), blessTiles = new Set();
let terrainDirty = false, spikesDirty = false, tuftsDirty = false;

function corrupt(i) {
  if (i < 0 || !valid[i] || corr[i] || bless[i] > 0) return false;
  corr[i] = 1; cpos[i] = ccount; clist[ccount++] = i; animTiles.add(i); return true;
}
function purify(i, b = 0) {
  if (i < 0 || !valid[i]) return false;
  if (b > 0 && bless[i] < b) { bless[i] = b; blessTiles.add(i); animTiles.add(i); }
  if (!corr[i]) return false;
  corr[i] = 0; const p = cpos[i], last = clist[--ccount]; clist[p] = last; cpos[last] = p; cpos[i] = -1; animTiles.add(i); return true;
}
function forTilesInCircle(x, z, r, fn) {
  const g0x = Math.max(0, Math.floor((x - r) / TILE + GRID / 2)), g1x = Math.min(GRID - 1, Math.floor((x + r) / TILE + GRID / 2));
  const g0z = Math.max(0, Math.floor((z - r) / TILE + GRID / 2)), g1z = Math.min(GRID - 1, Math.floor((z + r) / TILE + GRID / 2));
  for (let gz = g0z; gz <= g1z; gz++) for (let gx = g0x; gx <= g1x; gx++) { const i = gz * GRID + gx; const dx = tx(i) - x, dz = tz(i) - z; if (dx * dx + dz * dz <= r * r) fn(i, Math.sqrt(dx * dx + dz * dz)); }
}
function purifyCircle(x, z, r, b) { let n = 0; forTilesInCircle(x, z, r, (i) => { if (purify(i, b)) n++; }); return n; }
function corruptCircle(x, z, r) { forTilesInCircle(x, z, r, (i, d) => { if (d < r * 0.65 || Math.random() < 0.6) corrupt(i); }); }
function spreadStep(n) {
  for (let k = 0; k < n; k++) {
    if (!ccount) return;
    const i = clist[randi(ccount)], gx = i % GRID, gz = (i / GRID) | 0, d = randi(4);
    const nx = gx + (d === 0) - (d === 1), nz = gz + (d === 2) - (d === 3);
    if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
    const j = nz * GRID + nx; if (!valid[j] || corr[j]) continue;
    if (Math.random() < (tdist[j] < tdist[i] ? G.inward : 0.28)) corrupt(j);
  }
}
const tileTmp = new THREE.Color(), blessCol = new THREE.Color(0x2fd0b0);
function writeTile(i) {
  const q = quadOf[i]; if (q < 0) return;
  const v = cv[i], b = Math.min(1, bless[i] / 3) * 0.45;
  let r = lerp(healthy[i * 3], blighted[i * 3], v), g = lerp(healthy[i * 3 + 1], blighted[i * 3 + 1], v), bl = lerp(healthy[i * 3 + 2], blighted[i * 3 + 2], v);
  if (b > 0) { r = lerp(r, blessCol.r, b); g = lerp(g, blessCol.g, b); bl = lerp(bl, blessCol.b, b); }
  const a = tColAttr.array; for (let k = 0; k < 6; k++) { a[q * 18 + k * 3] = r; a[q * 18 + k * 3 + 1] = g; a[q * 18 + k * 3 + 2] = bl; }
  terrainDirty = true;
}
function easeBack(t) { const c = 1.9; return t <= 0 ? 0 : 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
function writeSpikes(i) {
  const base = spikeBase[i]; if (base < 0) return;
  const s = Math.max(0.0001, easeBack(cv[i])), x = tx(i), z = tz(i);
  for (let k = 0; k < SPT; k++) {
    const o = (base + k) * 6;
    dummy.position.set(x + spikeP[o], -0.05, z + spikeP[o + 1]); dummy.rotation.set(spikeP[o + 3], spikeP[o + 2], spikeP[o + 4]);
    dummy.scale.set(s, s * spikeP[o + 5], s); dummy.updateMatrix(); spikes.setMatrixAt(base + k, dummy.matrix);
  }
  spikesDirty = true;
}
function writeTuft(i) {
  const t = tuftOf[i]; if (t < 0) return;
  const s = Math.max(0.0001, 1 - cv[i] * 1.4), o = t * 4;
  dummy.position.set(tx(i) + tuftP[o], 0, tz(i) + tuftP[o + 1]); dummy.rotation.set(0, tuftP[o + 2], 0); dummy.scale.set(s, s * tuftP[o + 3], s);
  dummy.updateMatrix(); tufts.setMatrixAt(t, dummy.matrix); tuftsDirty = true;
}
function updateTiles(dt) {
  for (const i of blessTiles) { bless[i] -= dt; if (bless[i] <= 0) { bless[i] = 0; blessTiles.delete(i); } writeTile(i); }
  for (const i of animTiles) {
    const t = corr[i];
    cv[i] = t ? Math.min(1, cv[i] + dt * 2.4) : Math.max(0, cv[i] - dt * 3.2);
    writeTile(i); writeSpikes(i); writeTuft(i);
    if (cv[i] === t) animTiles.delete(i);
  }
  if (terrainDirty) { tColAttr.needsUpdate = true; terrainDirty = false; }
  if (spikesDirty) { spikes.instanceMatrix.needsUpdate = true; spikesDirty = false; }
  if (tuftsDirty) { tufts.instanceMatrix.needsUpdate = true; tuftsDirty = false; }
}
function resetCorruption() {
  for (let i = 0; i < NT; i++) { corr[i] = 0; cv[i] = 0; bless[i] = 0; cpos[i] = -1; if (valid[i]) { writeTile(i); writeSpikes(i); writeTuft(i); } }
  ccount = 0; animTiles.clear(); blessTiles.clear();
  tColAttr.needsUpdate = true; spikes.instanceMatrix.needsUpdate = true; tufts.instanceMatrix.needsUpdate = true;
}

/* ---------------- decor ---------------- */
const staticColliders = []; // {x,z,r}
{
  const R = mulberry32(7);
  const rockMat = lam(0x3a3e52), rockMat2 = lam(0x2c2f40), barkMat = lam(0x2a1e1c), ironMat = lam(0x23232f), stoneMat = lam(0x4a4b5e);
  for (let k = 0; k < 90; k++) {
    const a = R() * TAU, d = ARENA_W + 0.5 + R() * 9, s = 0.8 + R() * 2.2;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), R() < 0.5 ? rockMat : rockMat2);
    m.position.set(Math.cos(a) * d, vHeightWorld(Math.cos(a) * d, Math.sin(a) * d) + s * 0.25, Math.sin(a) * d);
    m.rotation.set(R() * 3, R() * 3, R() * 3); m.scale.set(1, 0.6 + R() * 0.6, 1); shadowAll(m, true, true); scene.add(m);
  }
  for (let k = 0; k < 22; k++) {
    const a = R() * TAU, d = ARENA_W + 1.5 + R() * 7, x = Math.cos(a) * d, z = Math.sin(a) * d, g = new THREE.Group();
    const h = 3 + R() * 3; const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, h, 5), barkMat); trunk.position.y = h / 2; g.add(trunk);
    for (let b = 0; b < 3; b++) { const br = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.12, 1.4 + R(), 4), barkMat); br.position.set(0, h * (0.5 + b * 0.15), 0); br.rotation.set(0.9 + R() * 0.4, R() * TAU, 0); br.translateY(0.6); g.add(br); }
    g.rotation.y = R() * TAU; g.rotation.z = (R() - 0.5) * 0.25; g.position.set(x, vHeightWorld(x, z) - 0.1, z); shadowAll(g); scene.add(g);
  }
  for (let k = 0; k < 9; k++) { // broken iron fences along the rim
    const a = R() * TAU, d = ARENA_W - 0.4 + R() * 1.2, g = new THREE.Group(), n = 4 + ((R() * 5) | 0);
    for (let p = 0; p < n; p++) { if (R() < 0.2) continue; const hh = 0.9 + R() * 0.7; const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, hh, 0.08), ironMat); post.position.set(p * 0.35, hh / 2, 0); post.rotation.z = (R() - 0.5) * 0.3; g.add(post); }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(n * 0.35, 0.07, 0.07), ironMat); rail.position.set(n * 0.175, 0.75, 0); rail.rotation.z = (R() - 0.5) * 0.15; g.add(rail);
    g.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); g.rotation.y = -a + Math.PI / 2; shadowAll(g); scene.add(g);
  }
  for (let k = 0; k < 14; k++) { // graves
    const a = R() * TAU, d = 9 + R() * (ARENA_W - 12), g = new THREE.Group();
    if (R() < 0.5) { const v = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), stoneMat); v.position.y = 0.4; const hz = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.12), stoneMat); hz.position.y = 0.55; g.add(v, hz); }
    else { const s = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.15), stoneMat); s.position.y = 0.3; g.add(s); }
    g.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); g.rotation.set((R() - 0.5) * 0.3, R() * TAU, (R() - 0.5) * 0.3); shadowAll(g); scene.add(g);
  }
  const runeMat = basic(0x5cf2c8);
  for (let k = 0; k < 4; k++) { // ward obelisks guarding the core
    const a = k * TAU / 4 + Math.PI / 4, d = 7.2, g = new THREE.Group();
    const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.45, 2.4, 4), stoneMat); ob.position.y = 1.2; ob.rotation.y = Math.PI / 4; g.add(ob);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.05), runeMat); rune.position.set(0, 1.4, 0.3); g.add(rune);
    g.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); g.rotation.y = -a - Math.PI / 2; shadowAll(g); scene.add(g);
    staticColliders.push({ x: g.position.x, z: g.position.z, r: 0.55 });
  }
}
function vHeightWorld(x, z) { return vHeight(Math.round(x / TILE + GRID / 2 + MARGIN), Math.round(z / TILE + GRID / 2 + MARGIN)); }

/* ---------------- core ---------------- */
const core = { hp: 500, maxHp: 500, regen: 0, aura: 0, auraT: 0, hurtT: 0, tickT: 0, group: new THREE.Group() };
const coreParts = {};
{
  const g = core.group;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 0.5, 8), lam(0x383a4c)); base.position.y = 0.25; g.add(base);
  const step = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.85, 0.5, 8), lam(0x47495d)); step.position.y = 0.72; g.add(step);
  const runeMat = basic(0x5cf2c8);
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8, h = 1 + (k % 2) * 0.7;
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.38, h, 0.38), lam(0x30324a)); pil.position.set(Math.cos(a) * 2.55, h / 2 + 0.3, Math.sin(a) * 2.55); pil.rotation.y = -a; g.add(pil);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.4), runeMat); r.position.set(Math.cos(a) * 2.36, h * 0.6 + 0.3, Math.sin(a) * 2.36); r.rotation.y = -a; g.add(r);
  }
  shadowAll(g, true, true);
  const crystalMat = new THREE.MeshLambertMaterial({ color: 0x7dfff0, emissive: 0x20c0a0, emissiveIntensity: 1, flatShading: true });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), crystalMat); crystal.scale.set(1, 1.8, 1); crystal.position.y = 2.9; crystal.castShadow = true; g.add(crystal);
  const shards = new THREE.Group(); for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), crystalMat); s.position.set(Math.cos(k * TAU / 3) * 1.4, 0, Math.sin(k * TAU / 3) * 1.4); s.scale.y = 1.6; shards.add(s); }
  shards.position.y = 2.9; g.add(shards);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.9, 18, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0x5cf2c8, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 9; g.add(beam);
  g.add(glowDisc(0x5cf2c8, 12, 0.45));
  Object.assign(coreParts, { crystal, crystalMat, shards, beam });
  scene.add(g);
}

/* ---------------- player ---------------- */
const P = {};
const playerMesh = new THREE.Group();
const pParts = {};
{
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.35, 6), lam(0x2c3550)); cloak.position.y = 0.68;
  const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.62, 0.12, 6), lam(0x5cf2c8, { emissive: 0x0d4a3e })); trim.position.y = 0.06;
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 6), lam(0x463a66)); hood.position.y = 1.62;
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.25, 6, 4), basic(0x0d0b18)); face.position.set(0, 1.42, 0.13);
  const eyeMat = basic(0x7ffcff);
  const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.05), eyeMat); e1.position.set(-0.09, 1.45, 0.36);
  const e2 = e1.clone(); e2.position.x = 0.09;
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.8, 4), lam(0x5a3a26)); staff.position.set(0.5, 0.95, 0.15);
  const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), basic(0xffc46a)); lamp.position.set(0.5, 1.95, 0.15);
  const cage = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.26), new THREE.MeshLambertMaterial({ color: 0x23232f, wireframe: true })); cage.position.copy(lamp.position);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.42), lam(0x3a3150)); pad.position.y = 1.18;
  playerMesh.add(cloak, trim, hood, face, e1, e2, staff, lamp, cage, pad);
  shadowAll(playerMesh); face.castShadow = false;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 20), new THREE.MeshBasicMaterial({ color: 0x5cf2c8, transparent: true, opacity: 0.5, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08;
  const body = new THREE.Group(); while (playerMesh.children.length) body.add(playerMesh.children[0]);
  playerMesh.add(body, ring, glowDisc(0xffa64a, 4, 0.25));
  Object.assign(pParts, { body, lamp, ring });
  scene.add(playerMesh);
}

/* ---------------- entity pools / fx ---------------- */
let enemies = [], nests = [], bolts = [], ebullets = [], shells = [], gems = [], rings = [], zaps = [], blades = [];

// particles: one instanced mesh of cubes
const PMAX = 900;
const parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), PMAX);
parts.frustumCulled = false; scene.add(parts);
const pd = { x: new Float32Array(PMAX), y: new Float32Array(PMAX), z: new Float32Array(PMAX), vx: new Float32Array(PMAX), vy: new Float32Array(PMAX), vz: new Float32Array(PMAX), life: new Float32Array(PMAX), max: new Float32Array(PMAX), size: new Float32Array(PMAX), grav: new Float32Array(PMAX) };
let pNext = 0;
{ const c = new THREE.Color(1, 1, 1); dummy.scale.setScalar(0); dummy.position.set(0, -50, 0); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); for (let i = 0; i < PMAX; i++) { parts.setMatrixAt(i, dummy.matrix); parts.setColorAt(i, c); } }
const pcol = new THREE.Color();
function emit(x, y, z, n, color, o = {}) {
  const spd = o.speed ?? 4, up = o.up ?? 3, life = o.life ?? 0.6, size = o.size ?? 0.16, grav = o.grav ?? 9;
  for (let k = 0; k < n; k++) {
    const i = pNext; pNext = (pNext + 1) % PMAX;
    const a = rand(TAU), s = rand(0.3, 1) * spd;
    pd.x[i] = x + rand(-0.15, 0.15); pd.y[i] = y; pd.z[i] = z + rand(-0.15, 0.15);
    pd.vx[i] = Math.cos(a) * s; pd.vz[i] = Math.sin(a) * s; pd.vy[i] = rand(0.3, 1) * up;
    pd.life[i] = pd.max[i] = life * rand(0.6, 1.2); pd.size[i] = size * rand(0.6, 1.3); pd.grav[i] = grav;
    pcol.set(Array.isArray(color) ? color[randi(color.length)] : color); parts.setColorAt(i, pcol);
  }
  parts.instanceColor.needsUpdate = true;
}
function updateParticles(dt) {
  for (let i = 0; i < PMAX; i++) {
    if (pd.life[i] <= 0) continue;
    pd.life[i] -= dt;
    if (pd.life[i] <= 0) { dummy.position.set(0, -50, 0); dummy.scale.setScalar(0); }
    else {
      pd.vy[i] -= pd.grav[i] * dt; pd.x[i] += pd.vx[i] * dt; pd.y[i] += pd.vy[i] * dt; pd.z[i] += pd.vz[i] * dt;
      if (pd.y[i] < 0.05) { pd.y[i] = 0.05; pd.vy[i] *= -0.3; pd.vx[i] *= 0.7; pd.vz[i] *= 0.7; }
      const s = pd.size[i] * Math.min(1, (pd.life[i] / pd.max[i]) * 1.6);
      dummy.position.set(pd.x[i], pd.y[i], pd.z[i]); dummy.scale.setScalar(s);
    }
    dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); parts.setMatrixAt(i, dummy.matrix);
  }
  parts.instanceMatrix.needsUpdate = true;
}
function ring(x, z, r, color, dur = 0.45, y = 0.12) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.scale.setScalar(0.1); scene.add(m);
  rings.push({ m, r, t: 0, dur });
}
function zap(points, color = 0xbfe8ff) {
  const pts = [];
  for (let k = 0; k < points.length - 1; k++) {
    const a = points[k], b = points[k + 1];
    for (let s = 0; s < 5; s++) { const t = s / 5; pts.push(new THREE.Vector3(lerp(a.x, b.x, t) + (s ? rand(-0.3, 0.3) : 0), 1 + (s ? rand(-0.3, 0.3) : 0), lerp(a.z, b.z, t) + (s ? rand(-0.3, 0.3) : 0))); }
  }
  const last = points[points.length - 1]; pts.push(new THREE.Vector3(last.x, 1, last.z));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true }));
  scene.add(line); zaps.push({ line, t: 0.18 });
}

/* damage numbers */
const fxLayer = $('fx-layer');
const dmgPool = []; for (let k = 0; k < 60; k++) { const el = document.createElement('div'); el.className = 'dmg'; el.hidden = true; fxLayer.appendChild(el); dmgPool.push({ el, t: 0, x: 0, y: 0, z: 0 }); }
let dmgNext = 0;
function dmgNum(x, y, z, text, cls = '') {
  if (!SET.dmg && (cls === '' || cls === 'big')) return;
  const d = dmgPool[dmgNext]; dmgNext = (dmgNext + 1) % dmgPool.length;
  d.el.textContent = text; d.el.className = 'dmg ' + cls; d.el.hidden = false; d.t = 0.75; d.x = x + rand(-0.3, 0.3); d.y = y; d.z = z + rand(-0.3, 0.3);
}
const projV = new THREE.Vector3();
function toScreen(x, y, z) { projV.set(x, y, z).project(camera); return [(projV.x * 0.5 + 0.5) * innerWidth, (-projV.y * 0.5 + 0.5) * innerHeight, projV.z]; }
function updateDmgNums(dt) {
  for (const d of dmgPool) {
    if (d.t <= 0) continue;
    d.t -= dt; d.y += dt * 1.6;
    if (d.t <= 0) { d.el.hidden = true; continue; }
    const [sx, sy] = toScreen(d.x, d.y, d.z);
    d.el.style.transform = `translate(${sx | 0}px, ${sy | 0}px) translate(-50%, -50%) scale(${d.t > 0.6 ? 1.3 : 1})`;
    d.el.style.opacity = Math.min(1, d.t * 3);
  }
}

/* ---------------- game state ---------------- */
const G = {
  state: 'title', phase: 'calm', wave: 0, time: 0, waveTime: 0, calmT: 0, purgeT: 0,
  nestQuota: 0, nestsSpawned: 0, nestTimer: 0, spreadRate: 1, inward: 0.8, spreadAcc: 0, nestCorrT: 0,
  kills: 0, nestsKilled: 0, streak: 0, streakT: 0, shake: 0, hurt: 0, flash: 0, pendingLevels: 0, blessing: false,
  bannerT: 0, mapT: 0, hudT: 0,
};

/* ---------------- upgrades ---------------- */
const WEAPONS = {
  bolt: { name: 'Orbe Arcano', icon: 'bolt', lv: [{ cd: 0.9, dmg: 12, n: 1, p: 0 }, { cd: 0.85, dmg: 14, n: 2, p: 0 }, { cd: 0.75, dmg: 17, n: 2, p: 1 }, { cd: 0.7, dmg: 20, n: 3, p: 1 }, { cd: 0.6, dmg: 25, n: 4, p: 2 }],
    desc: ['Dispara orbes al enemigo o nido más cercano.', '+1 orbe y más daño.', 'Los orbes atraviesan a 1 enemigo.', '+1 orbe y más daño.', '+1 orbe, atraviesan 2 y disparan más rápido.'] },
  orbit: { name: 'Hoces Errantes', icon: 'orbit', lv: [{ n: 2, dmg: 9, r: 2.3, s: 3.2 }, { n: 3, dmg: 11, r: 2.4, s: 3.3 }, { n: 3, dmg: 15, r: 2.7, s: 3.5 }, { n: 4, dmg: 17, r: 2.8, s: 3.6 }, { n: 5, dmg: 21, r: 3.0, s: 4.2 }],
    desc: ['Dos hoces giran a tu alrededor.', '+1 hoz.', 'Más daño y mayor radio.', '+1 hoz y más daño.', '+1 hoz y giran más rápido.'] },
  nova: { name: 'Nova Sagrada', icon: 'nova', lv: [{ cd: 3.6, dmg: 18, r: 3.6 }, { cd: 3.4, dmg: 23, r: 4.0 }, { cd: 3.0, dmg: 27, r: 4.4 }, { cd: 2.8, dmg: 33, r: 4.9 }, { cd: 2.4, dmg: 42, r: 5.5 }],
    desc: ['Pulso que daña y purifica la corrupción a tu alrededor.', 'Más radio y daño.', 'Más radio y más frecuente.', 'Más daño y radio.', 'Gran pulso: más radio y daño.'] },
  chain: { name: 'Rayo en Cadena', icon: 'chain', lv: [{ cd: 2.4, dmg: 18, j: 3 }, { cd: 2.2, dmg: 22, j: 4 }, { cd: 2.0, dmg: 26, j: 5 }, { cd: 1.8, dmg: 31, j: 6 }, { cd: 1.5, dmg: 37, j: 8 }],
    desc: ['Un rayo salta entre 3 enemigos.', '+1 salto y más daño.', '+1 salto y más frecuente.', '+1 salto y más daño.', '+2 saltos y mucho más frecuente.'] },
  mortar: { name: 'Mortero de Brasas', icon: 'mortar', lv: [{ cd: 3.0, dmg: 34, r: 2.4, n: 1 }, { cd: 2.8, dmg: 41, r: 2.7, n: 1 }, { cd: 2.6, dmg: 46, r: 2.8, n: 2 }, { cd: 2.4, dmg: 55, r: 3.1, n: 2 }, { cd: 2.0, dmg: 66, r: 3.5, n: 3 }],
    desc: ['Lanza bombas que priorizan los nidos y purifican al estallar.', 'Más daño y radio.', '+1 bomba.', 'Más daño y radio.', '+1 bomba y más frecuente.'] },
};
const PASSIVES = {
  heart: { name: 'Corazón Férreo', icon: 'heart', desc: '+20 de vida máxima y te cura 20.', apply: () => { P.maxHp += 20; P.hp += 20; } },
  boots: { name: 'Botas de Ceniza', icon: 'boots', desc: '+8% velocidad de movimiento.', apply: () => { P.speed *= 1.08; } },
  edge: { name: 'Filo Rúnico', icon: 'edge', desc: '+12% de daño en todas las armas.', apply: () => { P.dmgMul += 0.12; } },
  hourglass: { name: 'Reloj de Arena', icon: 'hourglass', desc: '-8% tiempo de recarga.', apply: () => { P.cdMul *= 0.92; } },
  magnet: { name: 'Imán de Almas', icon: 'magnet', desc: '+40% radio para recoger cristales.', apply: () => { P.pickup *= 1.4; } },
  salt: { name: 'Sal Bendita', icon: 'salt', desc: '-16% daño al pisar la corrupción.', apply: () => { P.corrRes = Math.min(0.85, P.corrRes + 0.16); } },
  root: { name: 'Raíz Vital', icon: 'root', desc: 'Regeneras 0,6 de vida por segundo.', apply: () => { P.regen += 0.6; } },
  bond: { name: 'Vínculo del Núcleo', icon: 'bond', desc: 'El núcleo se repara 1,5/s y purifica la corrupción que lo rodea.', apply: () => { core.regen += 1.5; core.aura += 1; } },
  amp: { name: 'Amplitud', icon: 'amp', desc: '+12% área de armas y Purga.', apply: () => { P.area *= 1.12; } },
};
const MAX_WEAPONS = 4, MAX_PASSIVES = 5, MAX_LV = 5;

function rollOptions() {
  const pool = [];
  for (const id in WEAPONS) {
    const l = P.weapons[id] || 0;
    if (l === 0 && Object.keys(P.weapons).length >= MAX_WEAPONS) continue;
    if (l < MAX_LV) pool.push({ kind: 'weapon', id, lvl: l + 1, w: l === 0 ? 1.1 : 1.6 });
  }
  for (const id in PASSIVES) {
    const l = P.passives[id] || 0;
    if (l === 0 && Object.keys(P.passives).length >= MAX_PASSIVES) continue;
    if (l < MAX_LV) pool.push({ kind: 'passive', id, lvl: l + 1, w: 1 });
  }
  const out = [];
  while (out.length < 3 && pool.length) {
    let tot = pool.reduce((a, o) => a + o.w, 0), r = rand(tot), k = 0;
    while (k < pool.length - 1 && r > pool[k].w) { r -= pool[k].w; k++; }
    out.push(pool.splice(k, 1)[0]);
  }
  while (out.length < 3) out.push({ kind: 'heal', id: 'potion', lvl: 0 });
  return out;
}
function applyOption(o) {
  if (o.kind === 'weapon') { P.weapons[o.id] = o.lvl; if (!(o.id in P.wt)) P.wt[o.id] = 0.3; if (o.id === 'orbit') rebuildBlades(); }
  else if (o.kind === 'passive') { P.passives[o.id] = o.lvl; PASSIVES[o.id].apply(); }
  else { P.hp = Math.min(P.maxHp, P.hp + 40); core.hp = Math.min(core.maxHp, core.hp + 60); }
  renderLoadout();
}
let luOptions = [];
function openLevelUp(blessing = false) {
  G.state = 'levelup'; G.blessing = blessing; luOptions = rollOptions();
  $('lu-title').textContent = blessing ? 'Bendición del Núcleo' : '¡Subes de nivel!';
  $('lu-sub').textContent = blessing ? 'La horda cae. El núcleo te ofrece un don · teclas 1, 2, 3' : `Nivel ${P.level} · elige una mejora · teclas 1, 2, 3`;
  const wrap = $('lu-cards'); wrap.innerHTML = '';
  luOptions.forEach((o, k) => {
    const def = o.kind === 'weapon' ? WEAPONS[o.id] : o.kind === 'passive' ? PASSIVES[o.id] : { name: 'Elixir de Savia', icon: 'potion' };
    const desc = o.kind === 'weapon' ? def.desc[o.lvl - 1] : o.kind === 'passive' ? def.desc : 'Cura 40 de vida y repara 60 el núcleo.';
    const tag = o.kind === 'heal' ? '<span class="tag new">Consumible</span>' : o.lvl === 1 ? `<span class="tag new">Nuevo · ${o.kind === 'weapon' ? 'arma' : 'pasiva'}</span>` : `<span class="tag">Nv ${o.lvl - 1} → ${o.lvl}</span>`;
    const b = document.createElement('button'); b.className = 'card'; b.type = 'button'; b.id = 'lu-card-' + k;
    b.innerHTML = `<div class="ico"><img src="${iconURL(def.icon)}" alt=""></div>${tag}<h3>${def.name}</h3><p>${desc}</p><span class="key">Tecla ${k + 1}</span>`;
    b.addEventListener('click', () => pickOption(k));
    wrap.appendChild(b);
  });
  $('levelup').hidden = false; sfx('level');
  setTimeout(() => $('lu-card-0')?.focus({ preventScroll: true }), 50);
}
function pickOption(k) {
  if (G.state !== 'levelup') return;
  applyOption(luOptions[k]); $('levelup').hidden = true; G.state = 'play';
  if (G.blessing) { G.blessing = false; G.phase = 'calm'; G.calmT = 10; }
  if (G.pendingLevels > 0) { G.pendingLevels--; openLevelUp(false); }
}

/* ---------------- player helpers ---------------- */
function resetPlayer() {
  Object.assign(P, {
    x: 0, z: 6.5, vx: 0, vz: 0, rot: Math.PI, hp: 100, maxHp: 100, speed: 6.2, dmgMul: 1, cdMul: 1, area: 1, pickup: 2.6, corrRes: 0, regen: 0, armor: 0,
    level: 1, xp: 0, xpNext: 8, iframe: 0, dashT: 0, dashCd: 0, dashX: 0, dashZ: 1, purgeCd: 4, corrTick: 0, walk: 0,
    weapons: { bolt: 1 }, passives: {}, wt: { bolt: 0.5 },
  });
}
const xpFor = (l) => Math.floor(7 + l * 5 + l * l * 0.7);
function gainXp(v) {
  P.xp += v;
  while (P.xp >= P.xpNext) { P.xp -= P.xpNext; P.level++; P.xpNext = xpFor(P.level); if (G.state === 'play') openLevelUp(false); else G.pendingLevels++; }
}
function hurtPlayer(d, src = 'hit') {
  if (G.state !== 'play') return;
  if (src === 'hit' && (P.iframe > 0 || P.dashT > 0)) return;
  P.hp -= d; G.hurt = Math.min(1, G.hurt + 0.6);
  dmgNum(P.x, 2.2, P.z, '-' + Math.round(d), src === 'corr' ? 'corr' : 'hurt');
  if (src === 'hit') { P.iframe = 0.55; G.shake = Math.max(G.shake, 0.35); sfx('hurt'); } else sfx('corr');
  if (P.hp <= 0) { P.hp = 0; gameOver('player'); }
}

/* ---------------- enemies ---------------- */
const EDEF = {
  crawler: { hp: 16, spd: 3.7, r: 0.42, dmg: 8, core: 6, xp: 1, color: 0x3b1f4a },
  spitter: { hp: 26, spd: 2.7, r: 0.48, dmg: 9, core: 5, xp: 2, color: 0x2e2a52 },
  brute: { hp: 120, spd: 1.75, r: 0.95, dmg: 20, core: 16, xp: 6, color: 0x2a1a33 },
};
const enemyPool = { crawler: [], spitter: [], brute: [] };
const eyeMat = basic(0xff2a4a);
const geoCache = {
  crawlerBody: new THREE.IcosahedronGeometry(0.45, 0), leg: new THREE.BoxGeometry(0.07, 0.07, 0.55), eye: new THREE.BoxGeometry(0.09, 0.07, 0.05),
  spitterBody: new THREE.OctahedronGeometry(0.5, 0), sac: new THREE.IcosahedronGeometry(0.3, 0), bruteBody: new THREE.DodecahedronGeometry(0.95, 0), arm: new THREE.BoxGeometry(0.3, 0.9, 0.3),
};
const spikeSmall = spikeGeo;
function buildEnemy(type) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const mat = new THREE.MeshLambertMaterial({ color: EDEF[type].color, flatShading: true, emissive: 0x000000 });
  const legs = [];
  if (type === 'crawler') {
    const b = new THREE.Mesh(geoCache.crawlerBody, mat); b.scale.set(1, 0.65, 1.25); b.position.y = 0.42; body.add(b);
    for (let k = 0; k < 4; k++) { const l = new THREE.Mesh(geoCache.leg, mat); l.position.set(k < 2 ? -0.38 : 0.38, 0.22, k % 2 ? -0.2 : 0.2); l.rotation.y = Math.PI / 2; body.add(l); legs.push(l); }
    const s = new THREE.Mesh(spikeSmall, spikeMat); s.scale.set(0.8, 0.5, 0.8); s.position.set(0, 0.6, -0.1); s.rotation.x = -0.5; body.add(s);
    const e1 = new THREE.Mesh(geoCache.eye, eyeMat); e1.position.set(-0.13, 0.5, 0.52); const e2 = e1.clone(); e2.position.x = 0.13; body.add(e1, e2);
  } else if (type === 'spitter') {
    const b = new THREE.Mesh(geoCache.spitterBody, mat); b.scale.set(0.9, 1.3, 0.9); b.position.y = 0.95; body.add(b);
    const sac = new THREE.Mesh(geoCache.sac, basic(0xb44cff)); sac.position.set(0, 1.35, -0.15); body.add(sac); legs.push(sac);
    const e1 = new THREE.Mesh(geoCache.eye, eyeMat); e1.position.set(0, 1.05, 0.42); body.add(e1);
    for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(geoCache.leg, mat); t.rotation.x = Math.PI / 2; t.position.set(Math.cos(k * 2.1) * 0.25, 0.3, Math.sin(k * 2.1) * 0.25); body.add(t); legs.push(t); }
  } else {
    const b = new THREE.Mesh(geoCache.bruteBody, mat); b.scale.set(1.05, 0.95, 0.9); b.position.y = 1.05; body.add(b);
    for (let k = 0; k < 2; k++) { const a = new THREE.Mesh(geoCache.arm, mat); a.position.set(k ? 1.0 : -1.0, 0.75, 0.2); body.add(a); legs.push(a); }
    for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(spikeSmall, spikeMat); s.scale.set(1.4, 0.9, 1.4); s.position.set(rand(-0.5, 0.5), 1.7, rand(-0.6, 0)); s.rotation.set(-0.4, 0, rand(-0.4, 0.4)); body.add(s); }
    const e1 = new THREE.Mesh(geoCache.eye, eyeMat); e1.scale.setScalar(1.6); e1.position.set(-0.25, 1.25, 0.85); const e2 = e1.clone(); e2.position.x = 0.25; body.add(e1, e2);
  }
  shadowAll(g);
  return { g, body, mat, legs };
}
function spawnEnemy(type, x, z) {
  if (enemies.length >= MAX_ENEMIES) return;
  const d = EDEF[type], w = G.wave;
  const m = enemyPool[type].pop() || buildEnemy(type);
  m.g.visible = true; m.g.position.set(x, 0, z); scene.add(m.g);
  const hpm = 1 + 0.26 * (w - 1);
  enemies.push({ type, m, x, z, vx: 0, vz: 0, kx: 0, kz: 0, r: d.r, hp: d.hp * hpm, maxHp: d.hp * hpm, spd: d.spd * (1 + 0.025 * (w - 1)) * rand(0.9, 1.1), dmg: d.dmg * (1 + 0.09 * (w - 1)), coreDmg: d.core * (1 + 0.1 * (w - 1)), xp: d.xp, flash: 0, atk: rand(1), shoot: rand(1, 2.5), orbHit: 0, ph: rand(TAU), rot: 0, spawnT: 0.35 });
  emit(x, 0.4, z, 6, [0x8c4dff, 0x2a1233], { speed: 2, up: 3, life: 0.5 });
}
function killEnemy(e, idx, drop = true) {
  emit(e.x, 0.6, e.z, e.type === 'brute' ? 22 : 10, [0x8c4dff, 0xd02a55, 0x1a0a22], { speed: e.type === 'brute' ? 6 : 4, up: 5, life: 0.7, size: e.type === 'brute' ? 0.3 : 0.18 });
  if (drop) { dropGem(e.x, e.z, e.xp); if (Math.random() < 0.012) dropGem(e.x + 0.4, e.z, 0, 'heart'); }
  scene.remove(e.m.g); e.m.g.visible = false; e.m.mat.emissive.setHex(0); enemyPool[e.type].push(e.m);
  enemies[idx] = enemies[enemies.length - 1]; enemies.pop();
  if (drop) {
    G.kills++; sfx('kill');
    G.streak = G.streakT > 0 ? G.streak + 1 : 1; G.streakT = 2.5;
  }
}
function damageEnemy(e, dmg, kx = 0, kz = 0, crit = false) {
  e.hp -= dmg; e.flash = 0.12; e.kx += kx; e.kz += kz;
  dmgNum(e.x, 1.6 + e.r, e.z, Math.round(dmg), crit ? 'big' : '');
  sfx('hit');
}
function rollDmg(base) { const crit = Math.random() < 0.08; return [base * P.dmgMul * (crit ? 2 : 1) * rand(0.92, 1.08), crit]; }

/* ---------------- nests ---------------- */
const nestMats = { mound: lam(0x2a1236), chunk: lam(0x3a1a48), sac: basic(0xff2a55), sacBoss: basic(0xffa040) };
function buildNest(boss) {
  const g = new THREE.Group(), s = boss ? 1.6 : 1;
  const mound = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25 * s, 0), nestMats.mound); mound.scale.y = 0.55; mound.position.y = 0.25 * s; g.add(mound);
  for (let k = 0; k < 7; k++) { const c = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.3, 0.55) * s, 0), nestMats.chunk); const a = k * TAU / 7 + rand(0.4); c.position.set(Math.cos(a) * 1.15 * s, 0.15, Math.sin(a) * 1.15 * s); c.rotation.set(rand(3), rand(3), 0); g.add(c); }
  for (let k = 0; k < 9; k++) { const sp = new THREE.Mesh(spikeGeo, spikeMat); const a = k * TAU / 9 + rand(0.3); sp.position.set(Math.cos(a) * 0.95 * s, 0.2, Math.sin(a) * 0.95 * s); sp.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); sp.scale.set(1.3 * s, rand(1.3, 2.3) * s, 1.3 * s); g.add(sp); }
  const sac = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55 * s, 1), boss ? nestMats.sacBoss : nestMats.sac); sac.position.y = 0.95 * s; g.add(sac);
  shadowAll(g); sac.castShadow = false;
  g.add(glowDisc(boss ? 0xffa040 : 0xff2a55, 5 * s, 0.22));
  // hp bar
  const bar = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2.2 * s, 0.22), basic(0x0b0918, { depthTest: false, transparent: true }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(2.2 * s, 0.22), basic(boss ? 0xffb347 : 0xef4b5f, { depthTest: false, transparent: true }));
  fg.position.z = 0.01; bg.renderOrder = 10; fg.renderOrder = 11; bar.add(bg, fg); bar.position.y = 2.5 * s; g.add(bar);
  return { g, sac, bar, fg, w: 2.2 * s };
}
function spawnNest(x, z, boss = false) {
  const m = buildNest(boss), w = G.wave;
  m.g.position.set(x, 0, z); m.g.scale.setScalar(0.01); scene.add(m.g);
  const hp = (150 + 65 * w) * (boss ? 4 : 1);
  nests.push({ isNest: true, boss, m, x, z, r: boss ? 2 : 1.3, hp, maxHp: hp, flash: 0, spawnT: rand(1.5, 3), corrT: 0, grow: 0 });
  corruptCircle(x, z, (boss ? 4.5 : 3.2) * TILE);
  emit(x, 0.5, z, 30, [0xff2a55, 0x8c4dff, 0x1a0a22], { speed: 6, up: 7, life: 0.9, size: 0.25 });
  G.nestsSpawned++;
}
function damageNest(n, dmg, crit = false) {
  n.hp -= dmg; n.flash = 0.12;
  dmgNum(n.x, 2.6, n.z, Math.round(dmg), crit ? 'big' : '');
  sfx('hit');
}
function killNest(n, idx) {
  const s = n.boss ? 1.6 : 1;
  emit(n.x, 1, n.z, n.boss ? 90 : 55, [0xff2a55, 0x8c4dff, 0xffb347, 0x1a0a22], { speed: 9, up: 9, life: 1.1, size: 0.3 });
  emit(n.x, 1, n.z, 30, [0x5cf2c8, 0xffffff], { speed: 7, up: 6, life: 1, size: 0.18, grav: 2 });
  ring(n.x, n.z, 7 * s, 0x5cf2c8, 0.7); ring(n.x, n.z, 4 * s, 0xff2a55, 0.4);
  purifyCircle(n.x, n.z, (n.boss ? 9 : 6) * TILE * 0.9, 7);
  for (let k = 0; k < (n.boss ? 10 : 5); k++) dropGem(n.x + rand(-1.5, 1.5), n.z + rand(-1.5, 1.5), n.boss ? 8 : 4, 'big');
  if (Math.random() < 0.5 || n.boss) dropGem(n.x, n.z + 1, 0, 'heart');
  scene.remove(n.m.g); nests.splice(idx, 1);
  G.nestsKilled++; G.shake = 0.7; G.flash = 0.5; sfx('nest');
  const left = G.nestQuota - G.nestsKilled_wave - 1; G.nestsKilled_wave++;
  banner(n.boss ? '¡Colmena Madre destruida!' : '¡Nido destruido!', left > 0 ? `La corrupción retrocede · quedan ${left}` : 'La corrupción retrocede', true, 1.6);
}
function findNestSpot() {
  const farFromNests = (x, z, m) => !nests.some((n) => Math.hypot(n.x - x, n.z - z) < m);
  // 1) inside existing corruption, 2) relaxed, 3) the rim spot farthest from every nest and from the player
  for (const [minT, minN] of [[9, 9], [6, 6]]) {
    for (let t = 0; t < 80 && ccount; t++) {
      const i = clist[randi(ccount)];
      if (tdist[i] < minT || tdist[i] > ARENA_T - 2) continue;
      const x = tx(i), z = tz(i);
      if (Math.hypot(x - P.x, z - P.z) < 9 || !farFromNests(x, z, minN)) continue;
      return [x, z];
    }
  }
  let best = null, bestScore = -1; const r = (ARENA_T - 3) * TILE;
  for (let t = 0; t < 24; t++) {
    const a = rand(TAU), x = Math.cos(a) * r, z = Math.sin(a) * r;
    let score = Math.hypot(x - P.x, z - P.z) * 0.5; for (const n of nests) score = Math.min(score, Math.hypot(n.x - x, n.z - z));
    if (score > bestScore) { bestScore = score; best = [x, z]; }
  }
  return best;
}

/* ---------------- pickups ---------------- */
const gemGeo = new THREE.OctahedronGeometry(0.17, 0), gemBigGeo = new THREE.OctahedronGeometry(0.3, 0), heartGeo = new THREE.IcosahedronGeometry(0.25, 0);
const gemMats = { small: basic(0x5cf2c8), big: basic(0xffb347), heart: basic(0xff4b6b) };
function dropGem(x, z, v, kind = 'small') {
  if (gems.length > 350) { // merge into an existing gem to stay cheap
    const g = gems[randi(gems.length)]; g.v += v; return;
  }
  const m = new THREE.Mesh(kind === 'big' ? gemBigGeo : kind === 'heart' ? heartGeo : gemGeo, gemMats[kind]);
  m.position.set(x, 0.4, z); scene.add(m);
  gems.push({ m, x, z, v, kind, mag: false, sp: 0, t: rand(TAU), vy: 3, y: 0.4 });
}
function updateGems(dt) {
  const pr = P.pickup;
  for (let k = gems.length - 1; k >= 0; k--) {
    const g = gems[k]; g.t += dt;
    if (g.vy !== 0) { g.y += g.vy * dt; g.vy -= 12 * dt; if (g.y <= 0.4) { g.y = 0.4; g.vy = 0; } }
    const dx = P.x - g.x, dz = P.z - g.z, d = Math.hypot(dx, dz);
    if (!g.mag && (d < pr || G.phase === 'purging' || G.phase === 'calm')) g.mag = true;
    if (g.mag) { g.sp = Math.min(22, g.sp + 30 * dt); g.x += (dx / (d || 1)) * g.sp * dt; g.z += (dz / (d || 1)) * g.sp * dt; }
    if (d < 0.6) {
      if (g.kind === 'heart') { const h = 18; P.hp = Math.min(P.maxHp, P.hp + h); dmgNum(P.x, 2.2, P.z, '+' + h, 'heal'); }
      else gainXp(g.v);
      sfx('pickup'); scene.remove(g.m); gems[k] = gems[gems.length - 1]; gems.pop(); continue;
    }
    g.m.position.set(g.x, g.y + Math.sin(g.t * 3) * 0.08, g.z); g.m.rotation.y = g.t * 2;
  }
}

/* ---------------- weapons ---------------- */
const boltGeo = new THREE.OctahedronGeometry(0.17, 0), boltMat = basic(0x9ffcff);
const bladeGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.55, 0.15, 0.7, 0.7); s.quadraticCurveTo(0.35, 0.3, 0, 0.12); return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false, curveSegments: 3 }).rotateX(-Math.PI / 2); })();
const bladeMat = new THREE.MeshLambertMaterial({ color: 0xd8dcff, emissive: 0x4050a0, flatShading: true, side: THREE.DoubleSide });
const shellGeo = new THREE.IcosahedronGeometry(0.22, 0), shellMat = basic(0xff9a3a);
const ebGeo = new THREE.IcosahedronGeometry(0.2, 0), ebMat = basic(0xc04cff);
function rebuildBlades() {
  blades.forEach((b) => scene.remove(b.m)); blades = [];
  const l = P.weapons.orbit; if (!l) return;
  const st = WEAPONS.orbit.lv[l - 1];
  for (let k = 0; k < st.n; k++) { const m = new THREE.Mesh(bladeGeo, bladeMat); m.castShadow = true; scene.add(m); blades.push({ m, k }); }
}
function nearestTargets(x, z, maxR, count, preferNest = false) {
  const list = [];
  for (const e of enemies) { const d = Math.hypot(e.x - x, e.z - z); if (d < maxR) list.push([d, e]); }
  for (const n of nests) { const d = Math.hypot(n.x - x, n.z - z) - n.r * 0.5; if (d < maxR) list.push([preferNest ? d - 100 : d, n]); }
  list.sort((a, b) => a[0] - b[0]);
  return list.slice(0, count).map((v) => v[1]);
}
function hitTarget(t, dmg, crit, kx = 0, kz = 0) { if (t.isNest) damageNest(t, dmg, crit); else damageEnemy(t, dmg, kx, kz, crit); }
function updateWeapons(dt) {
  for (const id in P.weapons) {
    const l = P.weapons[id], st = WEAPONS[id].lv[l - 1];
    if (id === 'orbit') continue;
    P.wt[id] -= dt; if (P.wt[id] > 0) continue;
    if (id === 'bolt') {
      const ts = nearestTargets(P.x, P.z, 15, st.n);
      if (!ts.length) { P.wt[id] = 0.12; continue; }
      for (let k = 0; k < st.n; k++) {
        const t = ts[k % ts.length], a = Math.atan2(t.z - P.z, t.x - P.x) + (k >= ts.length ? rand(-0.25, 0.25) : 0);
        const m = new THREE.Mesh(boltGeo, boltMat); m.position.set(P.x, 1.2, P.z); scene.add(m);
        bolts.push({ m, x: P.x + Math.cos(a) * 0.5, z: P.z + Math.sin(a) * 0.5, vx: Math.cos(a) * 17, vz: Math.sin(a) * 17, dmg: st.dmg, p: st.p, life: 1.1, hit: new Set() });
      }
      sfx('shoot'); P.wt[id] = st.cd * P.cdMul;
    } else if (id === 'nova') {
      const r = st.r * P.area;
      ring(P.x, P.z, r, 0xffe08a, 0.4); emit(P.x, 0.4, P.z, 16, [0xffe08a, 0xffffff], { speed: r * 2.4, up: 1, life: 0.35, grav: 0 });
      for (let k = enemies.length - 1; k >= 0; k--) { const e = enemies[k], d = Math.hypot(e.x - P.x, e.z - P.z); if (d < r + e.r) { const [dm, c] = rollDmg(st.dmg); damageEnemy(e, dm, (e.x - P.x) / (d || 1) * 5, (e.z - P.z) / (d || 1) * 5, c); } }
      for (const n of nests) if (Math.hypot(n.x - P.x, n.z - P.z) < r + n.r) { const [dm, c] = rollDmg(st.dmg); damageNest(n, dm, c); }
      purifyCircle(P.x, P.z, r * 0.85, 3.5);
      sfx('nova'); P.wt[id] = st.cd * P.cdMul;
    } else if (id === 'chain') {
      const first = nearestTargets(P.x, P.z, 9, 1)[0];
      if (!first) { P.wt[id] = 0.15; continue; }
      const pts = [{ x: P.x, z: P.z }], hit = new Set(); let cur = first, dmg = st.dmg;
      for (let j = 0; j < st.j && cur; j++) {
        hit.add(cur); pts.push({ x: cur.x, z: cur.z }); const [dm, c] = rollDmg(dmg); hitTarget(cur, dm, c); dmg *= 0.9;
        emit(cur.x, 1, cur.z, 4, [0xbfe8ff, 0xffffff], { speed: 3, up: 2, life: 0.25 });
        let best = null, bd = 5.5; for (const e of enemies) { if (hit.has(e)) continue; const d = Math.hypot(e.x - cur.x, e.z - cur.z); if (d < bd) { bd = d; best = e; } }
        cur = best;
      }
      zap(pts); sfx('zap'); P.wt[id] = st.cd * P.cdMul;
    } else if (id === 'mortar') {
      const ts = nearestTargets(P.x, P.z, 18, st.n, true);
      if (!ts.length) { P.wt[id] = 0.2; continue; }
      for (let k = 0; k < st.n; k++) {
        const t = ts[k % ts.length], tx_ = t.x + (k >= ts.length ? rand(-2, 2) : 0), tz_ = t.z + (k >= ts.length ? rand(-2, 2) : 0);
        const m = new THREE.Mesh(shellGeo, shellMat); scene.add(m);
        shells.push({ m, sx: P.x, sz: P.z, ex: tx_, ez: tz_, t: 0, dur: 0.8, dmg: st.dmg, r: st.r * P.area });
      }
      sfx('shoot'); P.wt[id] = st.cd * P.cdMul;
    }
  }
  // orbit blades
  if (P.weapons.orbit) {
    const st = WEAPONS.orbit.lv[P.weapons.orbit - 1], r = st.r * P.area;
    for (const b of blades) {
      const a = G.time * st.s + (b.k * TAU) / blades.length, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
      b.m.position.set(x, 0.9, z); b.m.rotation.y = -a - Math.PI / 2 + G.time * 10;
      for (const e of enemies) if (G.time > e.orbHit && Math.hypot(e.x - x, e.z - z) < e.r + 0.55) { e.orbHit = G.time + 0.4; const [dm, c] = rollDmg(st.dmg); damageEnemy(e, dm, Math.cos(a) * 3, Math.sin(a) * 3, c); }
      for (const n of nests) if (G.time > (n.orbHit || 0) && Math.hypot(n.x - x, n.z - z) < n.r + 0.5) { n.orbHit = G.time + 0.4; const [dm, c] = rollDmg(st.dmg); damageNest(n, dm, c); }
    }
  }
}
function explode(x, z, r, dmg, color = [0xff9a3a, 0xffd36a, 0x3a1a10]) {
  ring(x, z, r, 0xffa040, 0.35); emit(x, 0.5, z, 22, color, { speed: r * 3, up: 6, life: 0.6, size: 0.22 });
  for (let k = enemies.length - 1; k >= 0; k--) { const e = enemies[k], d = Math.hypot(e.x - x, e.z - z); if (d < r + e.r) { const [dm, c] = rollDmg(dmg); damageEnemy(e, dm, (e.x - x) / (d || 1) * 6, (e.z - z) / (d || 1) * 6, c); } }
  for (const n of nests) if (Math.hypot(n.x - x, n.z - z) < r + n.r) { const [dm, c] = rollDmg(dmg); damageNest(n, dm, c); }
  purifyCircle(x, z, r * 0.9, 3); G.shake = Math.max(G.shake, 0.25); sfx('boom');
}
function updateProjectiles(dt) {
  for (let k = bolts.length - 1; k >= 0; k--) {
    const b = bolts[k]; b.life -= dt; b.x += b.vx * dt; b.z += b.vz * dt; b.m.position.set(b.x, 1.1, b.z); b.m.rotation.y += dt * 12;
    let dead = b.life <= 0;
    if (!dead) {
      for (const e of enemies) { if (b.hit.has(e)) continue; if (Math.hypot(e.x - b.x, e.z - b.z) < e.r + 0.28) { const [dm, c] = rollDmg(b.dmg); damageEnemy(e, dm, b.vx * 0.12, b.vz * 0.12, c); b.hit.add(e); if (b.p-- <= 0) { dead = true; break; } } }
      if (!dead) for (const n of nests) if (Math.hypot(n.x - b.x, n.z - b.z) < n.r + 0.2) { const [dm, c] = rollDmg(b.dmg); damageNest(n, dm, c); dead = true; break; }
      if (dead) emit(b.x, 1.1, b.z, 4, [0x9ffcff, 0xffffff], { speed: 2.5, up: 2, life: 0.25, size: 0.12 });
    }
    if (dead) { scene.remove(b.m); bolts[k] = bolts[bolts.length - 1]; bolts.pop(); }
  }
  for (let k = shells.length - 1; k >= 0; k--) {
    const s = shells[k]; s.t += dt / s.dur; const t = Math.min(1, s.t);
    s.m.position.set(lerp(s.sx, s.ex, t), 1 + 4 * 3 * t * (1 - t), lerp(s.sz, s.ez, t)); s.m.rotation.x += dt * 8;
    if (Math.random() < 0.5) emit(s.m.position.x, s.m.position.y, s.m.position.z, 1, [0xff9a3a, 0x555566], { speed: 0.3, up: 0.3, life: 0.35, grav: -1, size: 0.12 });
    if (t >= 1) { explode(s.ex, s.ez, s.r, s.dmg); scene.remove(s.m); shells.splice(k, 1); }
  }
  for (let k = ebullets.length - 1; k >= 0; k--) {
    const b = ebullets[k]; b.life -= dt; b.x += b.vx * dt; b.z += b.vz * dt; b.m.position.set(b.x, 1.1, b.z);
    let dead = b.life <= 0;
    if (!dead && Math.hypot(P.x - b.x, P.z - b.z) < 0.6) { hurtPlayer(b.dmg); dead = true; }
    if (!dead && Math.hypot(b.x, b.z) < 3.2) { core.hp -= b.dmg; core.hurtT = 0.3; dead = true; }
    if (dead) { emit(b.x, 1.1, b.z, 5, [0xc04cff, 0x2a1233], { speed: 2, up: 2, life: 0.3 }); scene.remove(b.m); ebullets[k] = ebullets[ebullets.length - 1]; ebullets.pop(); }
  }
}

/* ---------------- abilities ---------------- */
function doDash() {
  if (G.state !== 'play' || P.dashCd > 0) return;
  let dx = inputX, dz = inputZ; const l = Math.hypot(dx, dz);
  if (l < 0.1) { dx = Math.sin(P.rot); dz = Math.cos(P.rot); } else { dx /= l; dz /= l; }
  P.dashX = dx; P.dashZ = dz; P.dashT = 0.17; P.dashCd = 1.9 * P.cdMul; P.iframe = 0.3;
  emit(P.x, 0.5, P.z, 12, [0x5cf2c8, 0xffffff], { speed: 3, up: 2, life: 0.4 }); sfx('dash');
}
function doPurge() {
  if (G.state !== 'play' || P.purgeCd > 0) return;
  const r = 6.5 * P.area;
  P.purgeCd = 16 * P.cdMul;
  purifyCircle(P.x, P.z, r, 10);
  ring(P.x, P.z, r, 0x5cf2c8, 0.6); ring(P.x, P.z, r * 0.6, 0xffffff, 0.45);
  emit(P.x, 0.5, P.z, 40, [0x5cf2c8, 0xffffff, 0xa8fff0], { speed: r * 2, up: 4, life: 0.7, grav: 2 });
  for (let k = enemies.length - 1; k >= 0; k--) { const e = enemies[k], d = Math.hypot(e.x - P.x, e.z - P.z); if (d < r) { const [dm, c] = rollDmg(40); damageEnemy(e, dm, (e.x - P.x) / (d || 1) * 14, (e.z - P.z) / (d || 1) * 14, c); } }
  for (const n of nests) if (Math.hypot(n.x - P.x, n.z - P.z) < r + n.r) { const [dm, c] = rollDmg(40); damageNest(n, dm, c); }
  for (let k = ebullets.length - 1; k >= 0; k--) { const b = ebullets[k]; if (Math.hypot(b.x - P.x, b.z - P.z) < r) { scene.remove(b.m); ebullets.splice(k, 1); } }
  G.flash = 0.6; G.shake = 0.4; sfx('purge');
}

/* ---------------- waves ---------------- */
function startWave(n) {
  G.wave = n; G.phase = 'invasion'; G.waveTime = 0;
  G.nestQuota = Math.min(2 + n, 9); G.nestsSpawned = 0; G.nestsKilled_wave = 0; G.nestTimer = 12;
  G.spreadRate = 4.4 + n * 0.8; G.inward = Math.min(0.95, 0.78 + n * 0.025);
  const seeds = Math.min(G.nestQuota, 2 + Math.floor((n - 1) / 2)), a0 = rand(TAU);
  for (let s = 0; s < seeds; s++) {
    const a = a0 + (s * TAU) / seeds + rand(-0.35, 0.35), r = (ARENA_T - 2.6) * TILE;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    corruptCircle(x, z, 3.5 * TILE);
    spawnNest(x * 0.94, z * 0.94, n % 5 === 0 && s === 0);
  }
  banner(`Horda ${n}`, n % 5 === 0 ? 'Una Colmena Madre ha despertado' : `${G.nestQuota} nidos emergerán de la corrupción`, false, 2.4);
  sfx('wave'); $('calm-timer').hidden = true;
}
function beginPurge() {
  G.phase = 'purging'; G.purgeT = 0;
  core.hp = Math.min(core.maxHp, core.hp + core.maxHp * 0.2);
  banner('¡Horda superada!', 'El núcleo empuja la corrupción hacia atrás', true, 2.4); sfx('clear');
  for (const b of ebullets) scene.remove(b.m); ebullets = [];
}
function updateWave(dt) {
  if (G.phase === 'invasion') {
    G.waveTime += dt;
    // corruption spreads faster the more of it there is (front grows), nests feed it locally
    G.spreadAcc += dt * G.spreadRate * Math.sqrt(ccount + 12);
    const steps = Math.floor(G.spreadAcc); G.spreadAcc -= steps; spreadStep(steps);
    G.nestTimer -= dt;
    if (G.nestTimer <= 0 && G.nestsSpawned < G.nestQuota) {
      const [x, z] = findNestSpot(); spawnNest(x, z, false); G.nestTimer = Math.max(7, 15 - G.wave * 0.7);
      banner('Un nido ha brotado', 'Sigue las flechas rojas', false, 1.4);
    }
    if (G.nestsSpawned >= G.nestQuota && nests.length === 0) beginPurge();
  } else if (G.phase === 'purging') {
    G.purgeT += dt; const dur = 2.6, t = Math.min(1, G.purgeT / dur), R = t * (ARENA_T + 1);
    // the cleansing wave expands from the core outward
    if (Math.random() < 0.5) ring(0, 0, R * TILE, 0x5cf2c8, 0.3);
    for (let k = ccount - 1; k >= 0; k--) { const i = clist[k]; if (tdist[i] < R) purify(i, 0); }
    for (let k = enemies.length - 1; k >= 0; k--) { const e = enemies[k]; if (Math.hypot(e.x, e.z) < R * TILE) killEnemy(e, k, true); }
    if (t >= 1) { G.phase = 'reward'; openLevelUp(true); }
  } else if (G.phase === 'calm') {
    G.calmT -= dt;
    const el = $('calm-timer'); el.hidden = false; el.innerHTML = `Siguiente horda en ${Math.ceil(G.calmT)}<small>Pulsa Enter para empezar ya</small>`;
    if (G.calmT <= 0) startWave(G.wave + 1);
  }
}
function updateNests(dt) {
  for (let k = nests.length - 1; k >= 0; k--) {
    const n = nests[k], s = n.boss ? 1.6 : 1;
    n.grow = Math.min(1, n.grow + dt * 2); n.m.g.scale.setScalar(easeBack(n.grow));
    const pulse = 1 + Math.sin(G.time * (n.boss ? 5 : 4) + k) * 0.12; n.m.sac.scale.setScalar(pulse);
    n.flash = Math.max(0, n.flash - dt); n.m.sac.material = n.flash > 0 ? gemMats.small : n.boss ? nestMats.sacBoss : nestMats.sac;
    n.m.fg.scale.x = Math.max(0.001, n.hp / n.maxHp); n.m.fg.position.x = -(1 - n.m.fg.scale.x) * n.m.w / 2;
    n.m.bar.quaternion.copy(camera.quaternion);
    if (n.hp <= 0) { killNest(n, k); continue; }
    if (G.phase !== 'invasion') continue;
    n.corrT -= dt;
    if (n.corrT <= 0) { n.corrT = 0.3; const a = rand(TAU), d = rand(1, 4.5 * s); corrupt(tileAt(n.x + Math.cos(a) * d * TILE, n.z + Math.sin(a) * d * TILE)); }
    n.spawnT -= dt;
    if (n.spawnT <= 0) {
      n.spawnT = Math.max(1.3, (n.boss ? 2.4 : 3.8) - G.wave * 0.13);
      const count = 1 + (Math.random() < 0.25 + G.wave * 0.05 ? 1 : 0) + (n.boss ? 1 : 0);
      for (let c = 0; c < count; c++) {
        const w = G.wave, wc = 10, ws = w >= 2 ? 2 + w * 0.6 : 0, wb = w >= 3 ? 0.8 + w * 0.35 : n.boss ? 2 : 0;
        const bb = n.boss ? wb * 3 : wb; let r = rand(wc + ws + bb);
        const type = r < wc ? 'crawler' : r < wc + ws ? 'spitter' : 'brute';
        const a = rand(TAU); spawnEnemy(type, n.x + Math.cos(a) * (n.r + 0.6), n.z + Math.sin(a) * (n.r + 0.6));
      }
      emit(n.x, 1, n.z, 8, [0xff2a55, 0x8c4dff], { speed: 3, up: 5, life: 0.6 });
    }
  }
}

/* ---------------- enemy AI ---------------- */
const hashGrid = new Map();
function updateEnemies(dt) {
  hashGrid.clear();
  for (const e of enemies) { const key = (Math.floor(e.x / 2) + 64) * 256 + (Math.floor(e.z / 2) + 64); let a = hashGrid.get(key); if (!a) hashGrid.set(key, (a = [])); a.push(e); }
  for (let k = enemies.length - 1; k >= 0; k--) {
    const e = enemies[k];
    if (e.hp <= 0) { killEnemy(e, k, true); continue; }
    e.spawnT = Math.max(0, e.spawnT - dt);
    const dpx = P.x - e.x, dpz = P.z - e.z, dp = Math.hypot(dpx, dpz), dc = Math.hypot(e.x, e.z);
    const chase = e.type === 'brute' ? dp < 4.5 : dp < 11;
    let tx_ = 0, tz_ = 0, stop = false;
    if (chase) {
      tx_ = dpx / (dp || 1); tz_ = dpz / (dp || 1);
      if (e.type === 'spitter') { if (dp < 5.5) { tx_ = -tx_; tz_ = -tz_; } else if (dp < 7.5) stop = true; }
    } else { tx_ = -e.x / (dc || 1); tz_ = -e.z / (dc || 1); if (dc < 3.0 + e.r) stop = true; }
    // attack core
    if (!chase && dc < 3.2 + e.r) {
      e.atk -= dt;
      if (e.atk <= 0) { e.atk = 1; core.hp -= e.coreDmg; core.hurtT = 0.3; emit(e.x - tx_ * 0.6, 1, e.z - tz_ * 0.6, 4, [0x5cf2c8, 0xd02a55], { speed: 2, life: 0.3 }); sfx('core'); }
    }
    // spitter fire
    if (e.type === 'spitter' && chase && dp < 9) {
      e.shoot -= dt;
      if (e.shoot <= 0) {
        e.shoot = rand(2.2, 3); const m = new THREE.Mesh(ebGeo, ebMat); scene.add(m);
        ebullets.push({ m, x: e.x, z: e.z, vx: (dpx / dp) * 7, vz: (dpz / dp) * 7, dmg: e.dmg, life: 2.2 }); sfx('spit');
      }
    }
    const ti = tileAt(e.x, e.z), onC = ti >= 0 && cv[ti] > 0.5;
    const spd = stop ? 0 : e.spd * (onC ? 1.15 : 1) * (e.spawnT > 0 ? 0.3 : 1);
    e.vx = lerp(e.vx, tx_ * spd, Math.min(1, dt * 8)); e.vz = lerp(e.vz, tz_ * spd, Math.min(1, dt * 8));
    // separation
    const cx = Math.floor(e.x / 2), cz = Math.floor(e.z / 2);
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const a = hashGrid.get((cx + ox + 64) * 256 + (cz + oz + 64)); if (!a) continue;
      for (const o of a) { if (o === e) continue; const dx = e.x - o.x, dz = e.z - o.z, d2 = dx * dx + dz * dz, rr = e.r + o.r; if (d2 < rr * rr && d2 > 0.0001) { const d = Math.sqrt(d2), push = (rr - d) * 0.5 * (o.type === 'brute' && e.type !== 'brute' ? 1.6 : 1); e.x += (dx / d) * push; e.z += (dz / d) * push; } }
    }
    e.x += (e.vx + e.kx) * dt; e.z += (e.vz + e.kz) * dt; e.kx *= Math.pow(0.002, dt); e.kz *= Math.pow(0.002, dt);
    // keep out of core + arena
    const dc2 = Math.hypot(e.x, e.z), minC = 2.9 + e.r * 0.5; if (dc2 < minC) { e.x *= minC / dc2; e.z *= minC / dc2; }
    if (dc2 > ARENA_W + 1) { e.x *= (ARENA_W + 1) / dc2; e.z *= (ARENA_W + 1) / dc2; }
    // contact damage
    if (dp < e.r + 0.45) hurtPlayer(e.dmg);
    // visuals
    e.flash = Math.max(0, e.flash - dt); e.m.mat.emissive.setHex(e.flash > 0 ? 0xffffff : 0x000000);
    const mv = Math.hypot(e.vx, e.vz); if (mv > 0.2 || chase) e.rot += angDiff(e.rot, chase ? Math.atan2(dpx, dpz) : Math.atan2(e.vx, e.vz)) * Math.min(1, dt * 10);
    e.ph += dt * (4 + mv * 2.5);
    e.m.g.position.set(e.x, 0, e.z); e.m.g.rotation.y = e.rot;
    const sc = e.spawnT > 0 ? 1 - e.spawnT / 0.35 : 1; e.m.g.scale.setScalar(Math.max(0.05, sc));
    if (e.type === 'crawler') { e.m.body.position.y = Math.abs(Math.sin(e.ph * 2)) * 0.12; e.m.legs.forEach((l, i) => (l.rotation.x = Math.sin(e.ph * 2 + i * 1.6) * 0.6)); }
    else if (e.type === 'spitter') { e.m.body.position.y = Math.sin(e.ph) * 0.15; e.m.legs[0].scale.setScalar(1 + Math.sin(e.ph * 2) * 0.2 + (e.shoot < 0.4 ? 0.4 : 0)); }
    else { e.m.body.position.y = Math.abs(Math.sin(e.ph)) * 0.1; e.m.body.rotation.z = Math.sin(e.ph) * 0.08; e.m.legs.forEach((l, i) => (l.rotation.x = Math.sin(e.ph + i * Math.PI) * 0.5 + (e.atk < 0.25 && !chase ? -1.2 : 0))); }
  }
}

/* ---------------- player update ---------------- */
const keys = new Set();
let inputX = 0, inputZ = 0, joyX = 0, joyZ = 0;
function updatePlayer(dt) {
  let ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  let iz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  ix += joyX; iz += joyZ; const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
  inputX = ix; inputZ = iz;
  const ti = tileAt(P.x, P.z), onC = ti >= 0 && cv[ti] > 0.5;
  if (P.dashT > 0) {
    P.dashT -= dt; P.vx = P.dashX * 23; P.vz = P.dashZ * 23;
    if (Math.random() < 0.8) emit(P.x, 0.6, P.z, 1, [0x5cf2c8, 0x2c3550], { speed: 0.5, up: 0.5, life: 0.35, grav: 0, size: 0.25 });
  } else {
    const sp = P.speed * (onC ? 0.82 : 1);
    P.vx = lerp(P.vx, ix * sp, Math.min(1, dt * 14)); P.vz = lerp(P.vz, iz * sp, Math.min(1, dt * 14));
  }
  P.x += P.vx * dt; P.z += P.vz * dt;
  const d = Math.hypot(P.x, P.z);
  if (d > ARENA_W - 0.5) { P.x *= (ARENA_W - 0.5) / d; P.z *= (ARENA_W - 0.5) / d; }
  if (d < 3.0) { P.x *= 3.0 / (d || 1); P.z *= 3.0 / (d || 1); }
  for (const c of staticColliders) { const dx = P.x - c.x, dz = P.z - c.z, dd = Math.hypot(dx, dz), rr = c.r + 0.4; if (dd < rr) { P.x = c.x + (dx / (dd || 1)) * rr; P.z = c.z + (dz / (dd || 1)) * rr; } }
  for (const n of nests) { const dx = P.x - n.x, dz = P.z - n.z, dd = Math.hypot(dx, dz), rr = n.r + 0.35; if (dd < rr) { P.x = n.x + (dx / (dd || 1)) * rr; P.z = n.z + (dz / (dd || 1)) * rr; } }
  const mv = Math.hypot(P.vx, P.vz);
  if (mv > 0.3) P.rot += angDiff(P.rot, Math.atan2(P.vx, P.vz)) * Math.min(1, dt * 14);
  P.walk += dt * mv * 1.6;
  playerMesh.position.set(P.x, 0, P.z);
  pParts.body.rotation.y = P.rot; pParts.body.position.y = Math.abs(Math.sin(P.walk)) * 0.1; pParts.body.rotation.z = Math.sin(P.walk) * 0.06 * Math.min(1, mv / 4);
  pParts.ring.rotation.z += dt; pParts.body.visible = !(P.iframe > 0 && P.dashT <= 0 && Math.floor(G.time * 20) % 2 === 0);
  lantern.position.set(P.x + Math.sin(P.rot + 0.9) * 0.55, 2.2, P.z + Math.cos(P.rot + 0.9) * 0.55);
  lantern.intensity = 6 + Math.sin(G.time * 13) * 0.4 + Math.sin(G.time * 7.3) * 0.4;
  P.iframe = Math.max(0, P.iframe - dt); P.dashCd = Math.max(0, P.dashCd - dt); P.purgeCd = Math.max(0, P.purgeCd - dt);
  if (P.regen > 0) P.hp = Math.min(P.maxHp, P.hp + P.regen * dt);
  // the blight burns whoever walks on it
  P.corrTick -= dt;
  if (P.corrTick <= 0) {
    P.corrTick = 0.5;
    if (onC && P.dashT <= 0 && G.phase === 'invasion') { hurtPlayer((2.5 + G.wave * 0.45) * (1 - P.corrRes), 'corr'); emit(P.x, 0.2, P.z, 4, [0xd02a55, 0x8c4dff], { speed: 1.5, up: 3, life: 0.4 }); }
  }
}

/* ---------------- core update ---------------- */
function updateCore(dt) {
  coreParts.crystal.rotation.y += dt * 0.8; coreParts.crystal.position.y = 2.9 + Math.sin(G.time * 1.6) * 0.15;
  coreParts.shards.rotation.y -= dt * 1.4; coreParts.shards.position.y = 2.9 + Math.sin(G.time * 1.6 + 1) * 0.2;
  core.hurtT = Math.max(0, core.hurtT - dt);
  const hpf = core.hp / core.maxHp;
  coreParts.crystalMat.emissive.setHex(core.hurtT > 0 ? 0xc0203a : 0x20c0a0); coreParts.crystalMat.emissiveIntensity = 0.4 + hpf * 0.8;
  coreLight.intensity = (core.hurtT > 0 ? 4 : 9) * (0.5 + hpf * 0.5) + Math.sin(G.time * 3) * 0.6;
  coreLight.color.setHex(core.hurtT > 0 ? 0xff3a5a : 0x5cf2c8);
  if (G.state !== 'play') return;
  // corrupted tiles touching the plaza drain the core
  core.tickT -= dt;
  if (core.tickT <= 0) {
    core.tickT = 0.5; let n = 0; for (const i of ringTiles) if (corr[i] && cv[i] > 0.6) n++;
    if (n > 0) { core.hp -= n * (0.45 + G.wave * 0.05); core.hurtT = 0.3; if (Math.random() < 0.4) sfx('core'); }
  }
  if (core.regen > 0) core.hp = Math.min(core.maxHp, core.hp + core.regen * dt);
  if (core.aura > 0 && G.phase === 'invasion') {
    core.auraT -= dt;
    if (core.auraT <= 0) { core.auraT = 0.9 / core.aura; let best = -1; for (let t = 0; t < 30; t++) { if (!ccount) break; const i = clist[randi(ccount)]; if (tdist[i] < 9) { best = i; break; } } if (best >= 0) { purify(best, 4); emit(tx(best), 0.4, tz(best), 4, [0x5cf2c8], { speed: 1, up: 3, life: 0.4 }); } }
  }
  if (core.hp <= 0) { core.hp = 0; gameOver('core'); }
}

/* ---------------- fx update ---------------- */
function updateFx(dt) {
  for (let k = rings.length - 1; k >= 0; k--) {
    const r = rings[k]; r.t += dt; const t = r.t / r.dur;
    r.m.scale.setScalar(Math.max(0.01, r.r * (1 - Math.pow(1 - Math.min(1, t), 3)))); r.m.material.opacity = Math.max(0, 1 - t) * 0.9;
    if (t >= 1) { scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); rings.splice(k, 1); }
  }
  for (let k = zaps.length - 1; k >= 0; k--) { const z = zaps[k]; z.t -= dt; z.line.material.opacity = Math.max(0, z.t / 0.18); if (z.t <= 0) { scene.remove(z.line); z.line.geometry.dispose(); z.line.material.dispose(); zaps.splice(k, 1); } }
  // ambient embers and spores
  if (Math.random() < dt * 14) emit(camTarget.x + rand(-16, 16), rand(0.2, 2), camTarget.z + rand(-12, 12), 1, [0xff7a3a, 0xffb347], { speed: 0.4, up: 0.6, life: 2.4, grav: -0.3, size: 0.09 });
  if (Math.random() < dt * 6) emit(rand(-3, 3), rand(1, 3), rand(-3, 3), 1, [0x5cf2c8, 0xa8fff0], { speed: 0.6, up: 1, life: 2, grav: -0.5, size: 0.1 });
  updateParticles(dt); updateDmgNums(dt);
  G.shake = Math.max(0, G.shake - dt * 1.8); G.hurt = Math.max(0, G.hurt - dt * 1.6); G.flash = Math.max(0, G.flash - dt * 2.2);
  G.streakT = Math.max(0, G.streakT - dt);
}

/* ---------------- camera ---------------- */
let titleAng = 0;
function updateCamera(dt) {
  if (G.state === 'title') {
    titleAng += dt * 0.06; const r = 26;
    camTarget.set(0, 0, 0); camera.position.set(Math.cos(titleAng) * r, 17, Math.sin(titleAng) * r); camera.lookAt(0, 1.5, 0);
  } else {
    const k = 1 - Math.exp(-dt * 7);
    camTarget.x = lerp(camTarget.x, P.x, k); camTarget.z = lerp(camTarget.z, P.z, k);
    const s = SET.shake ? G.shake * G.shake * 0.8 : 0;
    camera.position.set(camTarget.x + CAM_OFF.x + rand(-s, s), CAM_OFF.y + rand(-s, s), camTarget.z + CAM_OFF.z);
    camera.lookAt(camTarget.x, 0.6, camTarget.z);
  }
  moon.position.set(camTarget.x + 14, 30, camTarget.z + 6); moon.target.position.set(camTarget.x, 0, camTarget.z); moon.target.updateMatrixWorld();
}

/* ---------------- HUD ---------------- */
const hud = { hpFill: $('hp-fill'), hpText: $('hp-text'), xpFill: $('xp-fill'), lvl: $('lvl-badge'), wavePill: $('wave-pill'), timer: $('timer'), phase: $('phase-pill'), corrFill: $('corr-fill'), corrPct: $('corr-pct'), coreFill: $('core-fill'), coreText: $('core-text'), coreCard: $('core-card'), nestText: $('nest-text'), nestMini: $('nest-mini'), streak: $('streak'), streakN: $('streak-n'), kills: $('kills'), nk: $('nests-killed'), dashCd: document.querySelector('#ab-dash .cd'), purgeCd: document.querySelector('#ab-purge .cd'), abDash: $('ab-dash'), abPurge: $('ab-purge') };
function renderLoadout() {
  const ws = $('weapon-slots'), ps = $('passive-slots'); ws.innerHTML = ''; ps.innerHTML = '';
  const wk = Object.keys(P.weapons), pk = Object.keys(P.passives);
  for (let k = 0; k < MAX_WEAPONS; k++) { const id = wk[k]; const d = document.createElement('div'); d.className = 'slot' + (id ? '' : ' empty'); if (id) { d.innerHTML = `<img src="${iconURL(WEAPONS[id].icon)}" alt=""><span class="lv">${P.weapons[id]}</span>`; d.title = WEAPONS[id].name; } ws.appendChild(d); }
  for (let k = 0; k < MAX_PASSIVES; k++) { const id = pk[k]; const d = document.createElement('div'); d.className = 'slot' + (id ? '' : ' empty'); if (id) { d.innerHTML = `<img src="${iconURL(PASSIVES[id].icon)}" alt=""><span class="lv">${P.passives[id]}</span>`; d.title = PASSIVES[id].name; } ps.appendChild(d); }
}
let lastCoreHp = 0;
function updateHud(dt) {
  hud.hpFill.style.transform = `scaleX(${P.hp / P.maxHp})`; hud.hpText.textContent = `${Math.ceil(P.hp)} / ${P.maxHp}`;
  hud.xpFill.style.transform = `scaleX(${P.xp / P.xpNext})`; hud.lvl.textContent = P.level;
  hud.coreFill.style.transform = `scaleX(${core.hp / core.maxHp})`; hud.coreText.textContent = `${Math.ceil(core.hp)} / ${core.maxHp}`;
  hud.dashCd.style.setProperty('--p', P.dashCd / (1.9 * P.cdMul)); hud.purgeCd.style.setProperty('--p', P.purgeCd / (16 * P.cdMul));
  hud.abPurge.classList.toggle('ready', P.purgeCd <= 0);
  G.hudT -= dt; if (G.hudT > 0) return; G.hudT = 0.1;
  if (core.hp < lastCoreHp - 0.5) { hud.coreCard.classList.remove('hurt'); void hud.coreCard.offsetWidth; hud.coreCard.classList.add('hurt'); }
  lastCoreHp = core.hp;
  hud.wavePill.textContent = `HORDA ${G.wave}`;
  hud.timer.textContent = fmtTime(G.phase === 'calm' ? G.calmT : G.waveTime);
  const ph = G.phase === 'invasion' ? ['INVASIÓN', ''] : G.phase === 'calm' ? ['CALMA', 'calm'] : ['PURIFICANDO', 'purge'];
  hud.phase.textContent = ph[0]; hud.phase.className = 'pill phase ' + ph[1];
  const pct = Math.round((ccount / validCount) * 100); hud.corrFill.style.transform = `scaleX(${ccount / validCount})`; hud.corrPct.textContent = pct + '%';
  const remaining = Math.max(0, G.nestQuota - G.nestsKilled_wave);
  hud.nestText.textContent = G.phase === 'invasion' ? `Nidos ${nests.length} activos · ${remaining} por destruir` : 'Sin nidos';
  hud.nestMini.textContent = G.phase === 'invasion' ? `${remaining} nidos` : '—';
  hud.streak.style.opacity = G.streak >= 3 && G.streakT > 0 ? 1 : 0; hud.streakN.textContent = 'x' + G.streak;
  hud.kills.textContent = G.kills; hud.nk.textContent = G.nestsKilled;
}

/* minimap */
const mm = $('minimap'), mctx = mm.getContext('2d');
const mmBuf = document.createElement('canvas'); mmBuf.width = mmBuf.height = GRID; const mbctx = mmBuf.getContext('2d'); const mmImg = mbctx.createImageData(GRID, GRID);
function drawMinimap() {
  const d = mmImg.data;
  for (let i = 0; i < NT; i++) {
    const o = i * 4;
    if (tdist[i] >= ARENA_T) { d[o + 3] = 0; continue; }
    if (tdist[i] < CORE_T) { d[o] = 70; d[o + 1] = 72; d[o + 2] = 92; }
    else if (corr[i]) { const v = hash2(i, 3) > 0.8; d[o] = v ? 190 : 120; d[o + 1] = v ? 30 : 28; d[o + 2] = v ? 70 : 120; }
    else if (bless[i] > 0) { d[o] = 50; d[o + 1] = 170; d[o + 2] = 145; }
    else { d[o] = 34; d[o + 1] = 62; d[o + 2] = 40; }
    d[o + 3] = 255;
  }
  mbctx.putImageData(mmImg, 0, 0);
  const W = mm.width, c = W / 2, sc = (W / 2 - 4) / ARENA_W;
  mctx.clearRect(0, 0, W, W); mctx.save(); mctx.beginPath(); mctx.arc(c, c, W / 2, 0, TAU); mctx.clip();
  mctx.fillStyle = '#08070f'; mctx.fillRect(0, 0, W, W);
  mctx.imageSmoothingEnabled = false; const full = GRID * TILE * sc; mctx.drawImage(mmBuf, c - full / 2, c - full / 2, full, full);
  mctx.fillStyle = '#ff4b6b'; for (const e of enemies) mctx.fillRect(c + e.x * sc - 1, c + e.z * sc - 1, 2, 2);
  const pulse = 3 + Math.sin(G.time * 6) * 1.2;
  for (const n of nests) { mctx.fillStyle = n.boss ? '#ffb347' : '#ff2a55'; mctx.beginPath(); mctx.arc(c + n.x * sc, c + n.z * sc, pulse + (n.boss ? 2 : 0), 0, TAU); mctx.fill(); mctx.strokeStyle = '#000'; mctx.lineWidth = 1; mctx.stroke(); }
  mctx.fillStyle = '#5cf2c8'; mctx.beginPath(); mctx.moveTo(c, c - 5); mctx.lineTo(c + 4, c); mctx.lineTo(c, c + 5); mctx.lineTo(c - 4, c); mctx.fill();
  const px = c + P.x * sc, pz = c + P.z * sc; mctx.save(); mctx.translate(px, pz); mctx.rotate(-P.rot + Math.PI);
  mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.moveTo(0, -5); mctx.lineTo(4, 4); mctx.lineTo(-4, 4); mctx.closePath(); mctx.fill(); mctx.strokeStyle = '#000'; mctx.stroke(); mctx.restore();
  mctx.restore();
}

/* off-screen nest arrows */
const indLayer = $('indicators'); const indPool = [];
for (let k = 0; k < 12; k++) { const el = document.createElement('div'); el.className = 'ind'; el.hidden = true; indLayer.appendChild(el); indPool.push(el); }
function updateIndicators() {
  let k = 0;
  if (G.state === 'play' || G.state === 'levelup') for (const n of nests) {
    if (k >= indPool.length) break;
    const [sx, sy, sz] = toScreen(n.x, 1, n.z), W = innerWidth, H = innerHeight, m = 46;
    if (sz < 1 && sx > m && sx < W - m && sy > m + 60 && sy < H - m) continue;
    let dx = sx - W / 2, dy = sy - H / 2; if (sz > 1) { dx = -dx; dy = -dy; }
    const s = Math.min((W / 2 - m) / Math.abs(dx || 1e-3), (H / 2 - m) / Math.abs(dy || 1e-3));
    const el = indPool[k++]; el.hidden = false; el.className = 'ind' + (n.boss ? ' boss' : '');
    el.style.transform = `translate(${W / 2 + dx * s}px, ${H / 2 + dy * s}px) rotate(${Math.atan2(dy, dx)}rad)`;
  }
  for (; k < indPool.length; k++) indPool[k].hidden = true;
}

/* banner */
let bannerTimer = null;
function banner(title, sub = '', good = false, dur = 2) {
  const b = $('banner'); b.querySelector('h2').textContent = title; b.querySelector('p').textContent = sub;
  b.className = 'show' + (good ? ' good' : ''); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => (b.className = good ? 'good' : ''), dur * 1000);
}

/* ---------------- game flow ---------------- */
function clearEntities() {
  for (let k = enemies.length - 1; k >= 0; k--) killEnemy(enemies[k], k, false);
  for (const n of nests) scene.remove(n.m.g); nests = [];
  for (const list of [bolts, ebullets, shells, gems]) for (const o of list) scene.remove(o.m);
  bolts = []; ebullets = []; shells = []; gems = [];
  for (const r of rings) scene.remove(r.m); rings = []; for (const z of zaps) scene.remove(z.line); zaps = [];
}
function newGame() {
  for (const m of titleNests) scene.remove(m.g); titleNests.length = 0;
  clearEntities(); resetCorruption(); resetPlayer(); rebuildBlades();
  Object.assign(core, { hp: 500, maxHp: 500, regen: 0, aura: 0, hurtT: 0, tickT: 0 }); lastCoreHp = 500;
  Object.assign(G, { state: 'play', phase: 'calm', wave: 0, time: 0, waveTime: 0, calmT: 3, kills: 0, nestsKilled: 0, nestsKilled_wave: 0, nestQuota: 0, streak: 0, streakT: 0, pendingLevels: 0, blessing: false, shake: 0, hurt: 0 });
  camTarget.set(P.x, 0, P.z);
  ['gameover', 'pause', 'levelup'].forEach((id) => ($(id).hidden = true));
  hideMenu(); G.recorded = false;
  $('hud').hidden = false; renderLoadout();
  banner('Defiende el núcleo', 'La plaga despierta en los bordes del páramo', true, 2.2);
}
function gameOver(reason) {
  if (G.state === 'over') return;
  G.state = 'over'; $('hud').hidden = true; $('calm-timer').hidden = true;
  $('go-title').textContent = reason === 'core' ? 'El núcleo ha sido corrompido' : 'La guardiana ha caído';
  $('go-sub').textContent = reason === 'core' ? 'La plaga cubrió el último núcleo de vida. El páramo se apaga.' : 'Sin nadie que lo defienda, el núcleo no resistirá mucho más.';
  const st = [['Horda alcanzada', G.wave], ['Nidos destruidos', G.nestsKilled], ['Enemigos abatidos', G.kills], ['Nivel', P.level], ['Tiempo', fmtTime(G.time)], ['Corrupción final', Math.round((ccount / validCount) * 100) + '%']];
  $('go-stats').innerHTML = st.map(([l, v]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
  const prevBest = REC.bestWave; recordRun();
  const rec = $('go-record'); rec.hidden = !(G.wave > prevBest && G.wave > 1); rec.textContent = `¡Nuevo récord: horda ${G.wave}!`;
  $('gameover').hidden = false; sfx('hurt'); setTimeout(() => $('btn-retry').focus({ preventScroll: true }), 50);
  for (const el of indPool) el.hidden = true;
}
function togglePause(force) {
  if (G.state === 'play' && force !== false) { G.state = 'paused'; $('pause').hidden = false; $('btn-resume').focus({ preventScroll: true }); }
  else if (G.state === 'paused' && force !== true) { G.state = 'play'; $('pause').hidden = true; }
}

function recordRun() {
  if (G.recorded || G.wave < 1) return; G.recorded = true;
  REC.runs++; REC.bestWave = Math.max(REC.bestWave, G.wave); REC.bestTime = Math.max(REC.bestTime, Math.floor(G.time));
  REC.bestLevel = Math.max(REC.bestLevel, P.level); REC.nests += G.nestsKilled; REC.kills += G.kills; saveJSON('un.records', REC);
}

/* ---------------- start flow: tap screen → main menu → run ---------------- */
const PANELS = ['scr-arsenal', 'scr-guide', 'scr-settings'];
function hideMenu() { ['scr-menu', 'topbar', 'credits-line', ...PANELS].forEach((id) => ($(id).hidden = true)); }
function renderMenuStats() {
  const r = REC;
  $('menu-stats').innerHTML = r.runs
    ? `Partidas <b>${r.runs}</b> · Mejor horda <b>${r.bestWave}</b><br>Mejor tiempo <b>${fmtTime(r.bestTime)}</b> · Mejor nivel <b>${r.bestLevel}</b><br>Nidos destruidos <b>${r.nests.toLocaleString('es')}</b> · Abatidos <b>${r.kills.toLocaleString('es')}</b>`
    : 'Aún no has defendido el núcleo.<br>Tus récords aparecerán aquí.';
  $('pill-best').textContent = `Mejor horda ${r.bestWave}`;
  const stars = Math.min(5, 1 + Math.floor(r.bestWave / 3)); $('menu-stars').textContent = '★'.repeat(stars) + '☆'.repeat(5 - stars);
}
function showMenu() {
  G.state = 'title'; PANELS.forEach((id) => ($(id).hidden = true));
  $('scr-menu').hidden = false; $('topbar').hidden = false; $('credits-line').hidden = false;
  renderMenuStats(); syncSoundBtn();
  setTimeout(() => document.querySelector('#scr-menu .menu-item.play')?.focus({ preventScroll: true }), 30);
}
function openPanel(id) {
  $('scr-menu').hidden = true; PANELS.forEach((p) => ($(p).hidden = p !== id));
  setTimeout(() => $(id).querySelector('[data-back]')?.focus({ preventScroll: true }), 30);
}
function leaveTap() {
  if ($('tap-start').hidden) return;
  initAudio(); applySound(); $('tap-start').hidden = true; showMenu(); sfx('level');
}
function backToMenu() {
  if (G.state === 'play' || G.state === 'paused' || G.state === 'levelup') recordRun();
  ['gameover', 'pause', 'levelup', 'hud', 'calm-timer'].forEach((id) => ($(id).hidden = true));
  for (const el of indPool) el.hidden = true;
  clearEntities(); resetCorruption(); seedTitleScene(); rebuildBlades();
  G.state = 'title'; G.hurt = 0; G.flash = 0; showMenu();
}
function applySound() { Snd.muted = !SET.sound; if (Snd.master) Snd.master.gain.value = Snd.muted ? 0 : 0.32; syncSoundBtn(); }
function syncSoundBtn() { $('btn-sound').textContent = SET.sound ? 'Sonido: sí' : 'Sonido: no'; $('set-sound').checked = SET.sound; }
function buildArsenal() {
  const item = (icon, name, desc) => `<div class="aitem"><img src="${iconURL(icon)}" alt=""><div><b>${name}</b><span>${desc}</span></div></div>`;
  $('ars-weapons').innerHTML = Object.values(WEAPONS).map((w) => item(w.icon, w.name, w.desc[0])).join('');
  $('ars-passives').innerHTML = Object.values(PASSIVES).map((p) => item(p.icon, p.name, p.desc)).join('');
}
document.querySelectorAll('#scr-menu .menu-item').forEach((b) => {
  b.insertAdjacentHTML('afterbegin', `<span class="mi-ico"><img src="${iconURL(b.dataset.ico)}" alt=""></span>`);
  b.addEventListener('click', () => {
    const go = b.dataset.go; sfx('pickup');
    if (go === 'play') { initAudio(); applySound(); newGame(); }
    else if (go === 'arsenal') { buildArsenal(); openPanel('scr-arsenal'); }
    else if (go === 'guide') openPanel('scr-guide');
    else if (go === 'settings') { $('set-shake').checked = SET.shake; $('set-dmg').checked = SET.dmg; syncSoundBtn(); $('set-msg').textContent = ''; openPanel('scr-settings'); }
  });
});
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', showMenu));
$('tap-start').addEventListener('click', leaveTap);
$('btn-sound').addEventListener('click', () => { SET.sound = !SET.sound; saveJSON('un.settings', SET); applySound(); });
$('btn-full').addEventListener('click', () => {
  try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen()?.catch(() => {}); } catch (e) { /* not allowed here */ }
});
$('set-sound').addEventListener('change', (e) => { SET.sound = e.target.checked; saveJSON('un.settings', SET); applySound(); });
$('set-shake').addEventListener('change', (e) => { SET.shake = e.target.checked; saveJSON('un.settings', SET); });
$('set-dmg').addEventListener('change', (e) => { SET.dmg = e.target.checked; saveJSON('un.settings', SET); });
$('set-reset').addEventListener('click', () => { REC = { ...REC_DEF }; saveJSON('un.records', REC); renderMenuStats(); $('set-msg').textContent = 'Récords borrados.'; });

// the guardian turning slowly inside her frame, like a character select
const stage = { r: null, scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(30, 260 / 200, 0.5, 30), hero: null, t: 0 };
function initStage() {
  try { stage.r = new THREE.WebGLRenderer({ canvas: $('menu-partner'), antialias: false, alpha: true }); } catch (e) { return; }
  stage.r.setPixelRatio(1); stage.r.setSize(130, 100, false);
  stage.scene.add(new THREE.HemisphereLight(0x8a96e0, 0x2a1236, 1.8));
  const d = new THREE.DirectionalLight(0xbfd0ff, 1.8); d.position.set(3, 5, 4); stage.scene.add(d);
  const l = new THREE.PointLight(0xffa64a, 5, 6, 1); l.position.set(0.9, 2.2, 1.2); stage.scene.add(l);
  stage.hero = pParts.body.clone(); stage.hero.position.set(0, 0, 0); stage.hero.visible = true; stage.scene.add(stage.hero);
  stage.scene.add(glowDisc(0x5cf2c8, 2.6, 0.55));
  stage.cam.position.set(0, 1.45, 5.4); stage.cam.lookAt(0, 1.0, 0);
}
function renderStage(dt) {
  if (!stage.r || $('scr-menu').hidden) return;
  stage.t += dt; stage.hero.rotation.y = 0.35 + Math.sin(stage.t * 0.7) * 0.75; stage.hero.position.y = Math.abs(Math.sin(stage.t * 2.4)) * 0.05;
  stage.r.render(stage.scene, stage.cam);
}

/* ---------------- input ---------------- */
addEventListener('keydown', (e) => {
  if (e.repeat && (e.code === 'Space' || e.code === 'KeyR')) return;
  if (!$('tap-start').hidden) { if (!['Tab', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'ControlLeft', 'MetaLeft'].includes(e.code)) { e.preventDefault(); leaveTap(); } return; }
  if (G.state === 'title') { if (e.code === 'Escape' && $('scr-menu').hidden) showMenu(); return; }
  keys.add(e.code);
  if (G.state === 'levelup' && ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].includes(e.code)) { pickOption(+e.code.slice(-1) - 1); e.preventDefault(); return; }
  if (e.code === 'Space') { e.preventDefault(); doDash(); }
  if (e.code === 'KeyR') doPurge();
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
  if (e.code === 'KeyM') { SET.sound = !SET.sound; saveJSON('un.settings', SET); applySound(); }
  if (e.code === 'Enter' && G.state === 'play' && G.phase === 'calm' && G.wave > 0) G.calmT = 0;
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); togglePause(true); });
$('ab-dash').addEventListener('click', doDash); $('ab-purge').addEventListener('click', doPurge);
$('btn-resume').addEventListener('click', () => togglePause(false));
$('btn-restart').addEventListener('click', () => newGame());
$('btn-retry').addEventListener('click', () => newGame());
$('btn-menu').addEventListener('click', backToMenu);
$('btn-quit').addEventListener('click', backToMenu);
// touch joystick (left half of the screen)
const joy = $('joy'), joyKnob = joy.querySelector('i'); let joyId = null, joyOx = 0, joyOy = 0;
canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || joyId !== null || G.state !== 'play') return; joyId = e.pointerId; joyOx = e.clientX; joyOy = e.clientY; joy.style.display = 'block'; joy.style.left = joyOx + 'px'; joy.style.top = joyOy + 'px'; joyKnob.style.transform = ''; });
addEventListener('pointermove', (e) => { if (e.pointerId !== joyId) return; let dx = e.clientX - joyOx, dy = e.clientY - joyOy; const l = Math.hypot(dx, dy), m = 45; if (l > m) { dx *= m / l; dy *= m / l; } joyX = dx / m; joyZ = dy / m; joyKnob.style.transform = `translate(${dx}px, ${dy}px)`; });
const joyEnd = (e) => { if (e.pointerId !== joyId) return; joyId = null; joyX = joyZ = 0; joy.style.display = 'none'; };
addEventListener('pointerup', joyEnd); addEventListener('pointercancel', joyEnd);

/* ---------------- title backdrop ---------------- */
function seedTitleScene() {
  for (let s = 0; s < 4; s++) { const a = s * TAU / 4 + 0.4, r = (ARENA_T - 3) * TILE; corruptCircle(Math.cos(a) * r, Math.sin(a) * r, 4 * TILE); }
  G.inward = 0.85; spreadStep(26000);
  for (let i = 0; i < NT; i++) if (corr[i]) cv[i] = 1;
  for (let i = 0; i < NT; i++) if (valid[i]) { writeTile(i); writeSpikes(i); writeTuft(i); }
  animTiles.clear(); tColAttr.needsUpdate = spikes.instanceMatrix.needsUpdate = tufts.instanceMatrix.needsUpdate = true;
  G.wave = 1; for (let s = 0; s < 3; s++) { const a = s * 2.1 + 0.9, r = 20; const m = buildNest(s === 0); m.g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); m.bar.visible = false; scene.add(m.g); titleNests.push(m); }
  resetPlayer(); playerMesh.position.set(0, 0, 5); pParts.body.rotation.y = 0.4;
}
const titleNests = [];

/* ---------------- main loop ---------------- */
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  tick(dt, now);
}
// debug hook: step the simulation without relying on requestAnimationFrame
window.__UN = { G, P, core, get enemies() { return enemies; }, get nests() { return nests; }, get corruption() { return ccount / validCount; }, keys,
  step(sec) { const n = Math.round(sec * 60); for (let k = 0; k < n; k++) tick(1 / 60, performance.now(), k < n - 1); } };
function tick(dt, now, skipDraw = false) {
  if (G.state === 'play') {
    G.time += dt;
    updatePlayer(dt); updateWave(dt); updateNests(dt); updateEnemies(dt); updateWeapons(dt); updateProjectiles(dt); updateGems(dt);
  } else if (G.state === 'title') {
    for (const m of titleNests) m.sac.scale.setScalar(1 + Math.sin(now / 250) * 0.12);
  }
  if (G.state !== 'paused') { updateCore(dt); updateTiles(dt); updateFx(G.state === 'levelup' ? 0 : dt); }
  updateCamera(dt);
  if (G.state === 'play' || G.state === 'levelup' || G.state === 'paused') {
    updateHud(dt); updateIndicators();
    G.mapT -= dt; if (G.mapT <= 0) { G.mapT = 0.15; drawMinimap(); }
  }
  if (skipDraw) return;
  renderStage(dt);
  postMat.uniforms.hurt.value = G.hurt; postMat.uniforms.flash.value = G.flash;
  renderer.setRenderTarget(rt); renderer.render(scene, camera);
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}

/* ---------------- boot ---------------- */
drawPortrait();
$('ico-dash').src = iconURL('dash'); $('ico-purge').src = iconURL('purge');
document.documentElement.style.setProperty('--ico-cursor', `url(${iconURL('cursor')})`);
$('pill-ico').style.backgroundImage = `url(${iconURL('bond')})`;
resize();
seedTitleScene();
initStage(); renderMenuStats(); syncSoundBtn();
requestAnimationFrame(frame);
