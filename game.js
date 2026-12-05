import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { DATA } from './js/data.js';
import { newLoadout, addUltCharge, ultReady, unlockAccessorySlot, unlockByItem, checkMilestones, syncSlots } from './js/loadout.js';
import { initLoadoutHud, renderLoadoutHud, updateLoadoutHud } from './js/hud.js';
import { addDebugSection, debugOpen, toggleDebug } from './js/debug.js';
import { createArsenal } from './js/arsenal.js';
import { openOffer, offerOpen, offerKey } from './js/offer.js';
import { createChests, newChestState } from './js/chests.js';
import { createEconomy, newLedger, econName } from './js/economy.js';
import { createAbilities, newAbilityState } from './js/abilities.js';
import { createItems, newItemState } from './js/items.js';
import { createBombs, newBombState } from './js/bombs.js';
import { createBiomes } from './js/biomes.js';
import { createWorld } from './js/mundo.js';
import { createDios, newDiosState } from './js/dios.js';
import { createAntiguas } from './js/antiguas.js';
import { createColossi } from './js/colosos.js';
import { initWeaponModels, buildWeaponModel, tickWeaponModel, disposeWeaponModel, holdPose, attackAnim } from './js/weapon-models.js';
initWeaponModels(THREE);
import { createBestiary } from './js/bestiario.js';

/* =====================================================================
   GRASSMAGEDDON — defensa de núcleos roguelike en territorio hexagonal,
   low poly + post pixel art
   ===================================================================== */

/* ---------------- config ---------------- */
const GRID = DATA.evolucion.mapa.casillas; // tiles per side of the square grid (data/evolucion.json)
const TILE = 1.4;                // world units per tile
const MARGIN = 12;               // decorative terrain tiles outside the grid
const HEX_R = 11;                // hex region circumradius (world)
const HEX_RINGS = DATA.evolucion.mapa.anillos; // rings of hex regions around the home hex (data/evolucion.json)
const MAIN_PLAZA = 2.4;          // plaza radius around the main core (tiles), never corrupts
const OUT_PLAZA = 1.7;           // plaza radius around an outpost core (tiles)
const MAX_ENEMIES = 230;
const SQ3 = Math.sqrt(3);
const LOCKED = 0, WILD = 1, CLAIMED = 2;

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
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = randi(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ---------------- saved settings + records (per browser) ---------------- */
function loadJSON(key, defaults) { try { return Object.assign({}, defaults, JSON.parse(localStorage.getItem(key) || '{}')); } catch (e) { return { ...defaults }; } }
function saveJSON(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* storage blocked: keep in memory */ } }
const REC_DEF = { runs: 0, bestWave: 0, bestTime: 0, bestLevel: 0, nests: 0, kills: 0, essence: 0, top: [] };
const SET = loadJSON('un.settings', { sound: true, shake: true, dmg: true });
let REC = loadJSON('un.records', REC_DEF);
/* la tienda de Mejoras y las semillas se quitaron: el progreso permanente es el Círculo antiguo (js/antiguas.js) */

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
  seed: ['....gg..', '...gGg..', '..gGg...', '...b....', '..bbb...', '.bbybb..', '.bbbbb..', '..bbb...'],
  extractor: ['...yy...', '..ywyy..', '...yy...', '.ssyyss.', '.skooks.', '.sk..ks.', '.skkkks.', 'ssssssss'],
  escudo: ['.cccccc.', 'c......c', '..cccc..', '.c....c.', '...ss...', '...ss...', '..ssss..', '.kkkkkk.'],
  tower: ['...cc...', '..cwcc..', '...cc...', '..ssss..', '..skks..', '..ssss..', '.ssssss.', '.kkkkkk.'],
  beacon: ['...yy...', '..ywwy..', '...yy...', '..s..s..', '...ss...', '...ss...', '..ssss..', '.kkkkkk.'],
  wall: ['........', 'g.G.g.G.', 'bbbbbbbb', 'bkbbbkbb', 'bbbbbbbb', 'bbbkbbbk', 'bbbbbbbb', '........'],
  trap: ['........', '........', '.s..s..s', '.s..s..s', 'ss.ss.ss', 'kkkkkkkk', '........', '........'],
  nest: ['...rr...', '..rRRr..', '.PprrpP.', 'PPpRRpPP', 'PPPPPPPP', '.kPPPPk.', '..kkkk..', '........'],
  crawler: ['........', '.P....P.', '..PPPP..', '.PrPPrP.', 'PPPPPPPP', '.P.PP.P.', 'P..PP..P', '........'],
  brute: ['..r..r..', '.PPPPPP.', 'PPrPPrPP', 'PPPPPPPP', 'kPPPPPPk', 'kPPPPPPk', '.PP..PP.', '.kk..kk.'],
  spitter: ['...pp...', '..pwpp..', '..pppp..', '.PPPPPP.', '.PrPPrP.', '..PPPP..', '.P.PP.P.', 'P..PP..P'],
  hex: ['..CCCC..', '.CccccC.', 'CccccccC', 'CccwwccC', 'CccwwccC', 'CccccccC', '.CccccC.', '..CCCC..'],
  trophy: ['yyyyyyyy', 'yoyywyoy', '.yyywyy.', '..yyyy..', '...yy...', '...yy...', '..oooo..', '.oooooo.'],
  essence: ['...yy...', '..ywyy..', '.ywyyyy.', 'ywyyyyyo', 'yyyyyyyo', '.yyyyoo.', '..yyyo..', '...oo...'],
};
const iconCache = {};
function iconURL(name) {
  if (iconCache[name]) return iconCache[name];
  if (name === 'vela') { const c = document.createElement('canvas'); c.width = c.height = 16; paintVela(c.getContext('2d')); return (iconCache[name] = c.toDataURL()); }
  const rows = ICONS[name]; const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) { g.fillStyle = PAL[ch]; g.fillRect(x, y, 1, 1); } }));
  return (iconCache[name] = c.toDataURL());
}
const VELA_ROWS = [
  '......PPPP......', '....PPPPPPPP....', '...PPPPPPPPPP...', '..PPPPkkkkPPPP..', '..PPPkkkkkkPPP..', '.PPPkkkkkkkkPPP.',
  '.PPPkkckkckkPPP.', '.PPPkkckkckkPPP.', '.PPPkkkkkkkkPPP.', '.PPPPkkkkkkPPPP.', '..PPPPkkkkPPPP..', '..sPPPPPPPPPPs..',
  '.sssPPPPPPPPsss.', 'sssssPPooPPsssss', 'ssssssPooPssssss', 'ssssssssssssssss'];
const VELA_PAL = { P: '#463a66', k: '#0d0b18', c: '#7ffcff', s: '#2c3550', o: '#ffb347' };
function paintVela(g) { g.clearRect(0, 0, 16, 16); VELA_ROWS.forEach((row, y) => [...row].forEach((ch, x) => { if (VELA_PAL[ch]) { g.fillStyle = VELA_PAL[ch]; g.fillRect(x, y, 1, 1); } })); }
function drawVelaTo(id) { const c = $(id); if (c) paintVela(c.getContext('2d')); }
function drawPortrait() { drawVelaTo('portrait'); }

/* ---------------- audio (tiny synth) ---------------- */
const Snd = { ctx: null, master: null, muted: false, last: {}, noise: null };
function initAudio() {
  if (Snd.ctx) { if (Snd.ctx.state === 'suspended') Snd.ctx.resume(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext; Snd.ctx = new AC();
    Snd.master = Snd.ctx.createGain(); Snd.master.gain.value = 0.32; Snd.master.connect(Snd.ctx.destination);
    const len = Snd.ctx.sampleRate * 0.6; Snd.noise = Snd.ctx.createBuffer(1, len, Snd.ctx.sampleRate);
    const d = Snd.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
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
    case 'horn': tone(98, 0, 'sawtooth', 0.5, 0.06); tone(146.8, 0, 'sawtooth', 0.5, 0.04, 0.08); break;
    case 'clear': [392, 494, 587, 784, 988].forEach((f, i) => tone(f, 0, 'triangle', 0.3, 0.08, i * 0.09)); break;
    case 'core': tone(220, 110, 'square', 0.2, 0.06); break;
    case 'spit': tone(500, 200, 'sine', 0.1, 0.04); break;
    case 'coin': tone(1320, 0, 'triangle', 0.08, 0.035); tone(1760, 0, 'triangle', 0.1, 0.03, 0.06); break;
    case 'lost': tone(300, 60, 'sawtooth', 0.8, 0.12); noise(0.6, 0.2, 600); break;
  }
}

/* ---------------- renderer + post (outline, tone, vignette) ---------------- */
const canvas = $('game');
const RQ = DATA.hud.render; // image quality knobs (data/hud.json → render)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = RQ.sombrasSuaves ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;

const scene = new THREE.Scene();
const SKY = 0x0b0c1a;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 30, 60);

const camera = new THREE.PerspectiveCamera(34, 1, 2, 120);
const CAM_OFF = new THREE.Vector3(0, 22, 16);
const camTarget = new THREE.Vector3(0, 0, 4);

let rt = null;
const postMat = new THREE.ShaderMaterial({
  uniforms: { tColor: { value: null }, tDepth: { value: null }, res: { value: new THREE.Vector2(320, 180) }, edgePx: { value: 1 }, quant: { value: RQ.tramado }, cNear: { value: camera.near }, cFar: { value: camera.far }, hurt: { value: 0 }, flash: { value: 0 }, flashCol: { value: new THREE.Color(0.5, 1, 0.9) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 res; uniform float edgePx; uniform float quant; uniform float cNear; uniform float cFar; uniform float hurt; uniform float flash; uniform vec3 flashCol;
    varying vec2 vUv;
    float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * cNear * cFar / (cFar + cNear - z * (cFar - cNear)); }
    float bayer(vec2 p){
      int x = int(mod(p.x, 4.0)); int y = int(mod(p.y, 4.0)); int i = x + y * 4;
      float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
      return m[i] / 16.0;
    }
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main(){
      vec2 px = edgePx / res;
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
      if (quant > 0.0) col = floor(col * quant + bayer(gl_FragCoord.xy)) / quant;
      gl_FragColor = vec4(col, 1.0);
    }`,
  depthTest: false, depthWrite: false,
});
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));

let LW = 320, LH = 180;
// renders at the screen's real resolution (times devicePixelRatio, capped), so fullscreen stays sharp
function resize() {
  const w = innerWidth, h = innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, RQ.pixelRatioMax) * RQ.resolucion;
  LW = Math.max(140, Math.round(w * dpr)); LH = Math.max(100, Math.round(h * dpr));
  renderer.setSize(LW, LH, false);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  if (rt) rt.dispose();
  rt = new THREE.WebGLRenderTarget(LW, LH, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: RQ.msaa });
  rt.depthTexture = new THREE.DepthTexture(LW, LH);
  postMat.uniforms.tColor.value = rt.texture; postMat.uniforms.tDepth.value = rt.depthTexture;
  postMat.uniforms.res.value.set(LW, LH);
  postMat.uniforms.edgePx.value = Math.max(1, RQ.contornoPx * dpr);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

/* ---------------- lights ---------------- */
scene.add(new THREE.HemisphereLight(0x6a78c8, 0x24122e, 1.15));
const moon = new THREE.DirectionalLight(0x9fb4ff, 1.5);
moon.castShadow = true; moon.shadow.mapSize.set(RQ.sombraMapa, RQ.sombraMapa);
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
function colorByHeight(geo, stops) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); let k = 0; while (k < stops.length - 2 && y > stops[k + 1][0]) k++;
    const [y0, c0] = stops[k], [y1, c1] = stops[k + 1]; tmp.copy(c0).lerp(c1, clamp((y - y0) / (y1 - y0 || 1), 0, 1));
    c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}

/* ---------------- hex regions (pointy-top, axial coordinates) ---------------- */
const HEX_DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const hexes = []; const hexKey = new Map();
for (let q = -HEX_RINGS; q <= HEX_RINGS; q++) for (let r = -HEX_RINGS; r <= HEX_RINGS; r++) {
  const s = -q - r, ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(s)); if (ring > HEX_RINGS) continue;
  hexKey.set(q + ',' + r, hexes.length);
  hexes.push({ idx: hexes.length, q, r, ring, x: HEX_R * (SQ3 * q + (SQ3 / 2) * r), z: HEX_R * 1.5 * r, state: LOCKED, nb: [], tiles: [], fog: null, fogA: 0.82 });
}
for (const h of hexes) for (const [dq, dr] of HEX_DIRS) { const k = hexKey.get(h.q + dq + ',' + (h.r + dr)); if (k !== undefined) h.nb.push(k); }
function hexFrac(x, z) { const q = ((SQ3 / 3) * x - z / 3) / HEX_R, r = ((2 / 3) * z) / HEX_R; return [q, r, -q - r]; }
function hexAt(x, z) {
  const [q, r, s] = hexFrac(x, z); let rq = Math.round(q), rr = Math.round(r); const rs = Math.round(s);
  const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
  const k = hexKey.get(rq + ',' + rr); return k === undefined ? -1 : k;
}
function hexFracDist(x, z) { const [q, r, s] = hexFrac(x, z); return Math.max(Math.abs(q), Math.abs(r), Math.abs(s)); }

/* ---------------- tiles ---------------- */
const NT = GRID * GRID;
const tx = (i) => ((i % GRID) - GRID / 2 + 0.5) * TILE;
const tz = (i) => (((i / GRID) | 0) - GRID / 2 + 0.5) * TILE;
function tileAt(x, z) { const gx = Math.floor(x / TILE + GRID / 2), gz = Math.floor(z / TILE + GRID / 2); if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) return -1; return gz * GRID + gx; }
const tdist = new Float32Array(NT), hexOf = new Int16Array(NT).fill(-1), inMap = new Uint8Array(NT);
const plaza = new Uint8Array(NT), passable = new Uint8Array(NT);
for (let i = 0; i < NT; i++) {
  const x = tx(i), z = tz(i); tdist[i] = Math.hypot(x, z) / TILE;
  const h = hexAt(x, z); hexOf[i] = h; if (h >= 0) { inMap[i] = 1; hexes[h].tiles.push(i); }
}
let passCount = 1;
function refreshPassable() { passCount = 0; for (let i = 0; i < NT; i++) { passable[i] = inMap[i] && hexes[hexOf[i]].state !== LOCKED && !solid[i] ? 1 : 0; passCount += passable[i]; } }
const canCorrupt = (i) => i >= 0 && passable[i] === 1 && plaza[i] === 0;
const walkable = (x, z) => { const i = tileAt(x, z); return i >= 0 && passable[i] === 1; };
// Vela can vault over walls (the swarm cannot): wall tiles count as walkable for her
const onWall = (x, z) => { const i = tileAt(x, z); return i >= 0 && !!tileB[i] && tileB[i].type === 'wall'; };
const walkableP = (x, z) => walkable(x, z) || onWall(x, z);

/* ---------------- biomes (data/biomas.json, js/biomes.js) ---------------- */
const PATH_ANG = [0.35, 2.45, 4.35]; // three dirt paths wind out from the core
function isPath(x, z, w = 0.9) { const d = Math.hypot(x, z) / TILE, ang = Math.atan2(z, x); for (const pa of PATH_ANG) if (Math.abs(angDiff(ang, pa + Math.sin(d * 0.35) * 0.18)) * d < w) return true; return false; }
const BIO = createBiomes({ THREE, D: DATA.biomas, hexes, hexAt, hexFracDist, HEX_R, HEX_RINGS, NT, GRID, TILE, tx, tz, inMap, hexOf, tdist, MAIN_PLAZA, isPath });

/* ---------------- terrain mesh ---------------- */
const GW = GRID + MARGIN * 2;
function vHeight(vx, vz) {
  const wx = (vx - MARGIN - GRID / 2) * TILE, wz = (vz - MARGIN - GRID / 2) * TILE;
  let h = (hash2(vx, vz) - 0.5) * 0.16;
  if (hexAt(wx, wz) < 0) h += BIO.outerHeight(wx, wz, hexFracDist(wx, wz), hash2(vx + 7, vz + 3)); // terraced cliffs around the playable hexes
  return h;
}
function vHeightWorld(x, z) { return vHeight(Math.round(x / TILE + GRID / 2 + MARGIN), Math.round(z / TILE + GRID / 2 + MARGIN)); }
const healthy = new Float32Array(NT * 3), healthy0 = new Float32Array(NT * 3), blighted = new Float32Array(NT * 3);
const quadOf = new Int32Array(NT).fill(-1);
const terrainGeo = new THREE.BufferGeometry();
const plazaStone = [new THREE.Color(0x4a4a5c), new THREE.Color(0x3d3e50)];
{
  const pos = new Float32Array(GW * GW * 18), col = new Float32Array(GW * GW * 18);
  const C = (hex) => new THREE.Color(hex);
  const corrA = C(0x2a1233), corrB = C(0x3a1840), vein = C(0x5e1530), tmp = new THREE.Color();
  let q = 0;
  for (let b = 0; b < GW; b++) for (let a = 0; a < GW; a++, q++) {
    const corners = [[a, b], [a, b + 1], [a + 1, b], [a + 1, b], [a, b + 1], [a + 1, b + 1]];
    let hmin = Infinity, hmax = -Infinity;
    corners.forEach(([vx, vz], k) => {
      const h = vHeight(vx, vz); hmin = Math.min(hmin, h); hmax = Math.max(hmax, h);
      pos[q * 18 + k * 3] = (vx - MARGIN - GRID / 2) * TILE; pos[q * 18 + k * 3 + 1] = h; pos[q * 18 + k * 3 + 2] = (vz - MARGIN - GRID / 2) * TILE;
    });
    const gx = a - MARGIN, gz = b - MARGIN, inGrid = gx >= 0 && gz >= 0 && gx < GRID && gz < GRID, i = inGrid ? gz * GRID + gx : -1;
    const r = hash2(a * 13, b * 7);
    const wx = (gx - GRID / 2 + 0.5) * TILE, wz = (gz - GRID / 2 + 0.5) * TILE, d = Math.hypot(wx, wz) / TILE;
    if (i >= 0 && inMap[i]) {
      if (d < MAIN_PLAZA) tmp.copy(plazaStone[(gx + gz) & 1]).multiplyScalar(0.9 + r * 0.2);
      else BIO.groundColor(i, r, isPath(wx, wz), tmp);
    } else BIO.outerColor(wx, wz, hmin, hmax, r, tmp);
    for (let k = 0; k < 6; k++) { col[q * 18 + k * 3] = tmp.r; col[q * 18 + k * 3 + 1] = tmp.g; col[q * 18 + k * 3 + 2] = tmp.b; }
    if (i >= 0) {
      quadOf[i] = q; healthy[i * 3] = tmp.r; healthy[i * 3 + 1] = tmp.g; healthy[i * 3 + 2] = tmp.b;
      const cc = r > 0.88 ? vein : corrA.clone().lerp(corrB, hash2(a, b * 3));
      blighted[i * 3] = cc.r; blighted[i * 3 + 1] = cc.g; blighted[i * 3 + 2] = cc.b;
    }
  }
  healthy0.set(healthy);
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  terrainGeo.computeVertexNormals();
}
const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
terrain.receiveShadow = true; scene.add(terrain);
const tColAttr = terrainGeo.attributes.color;
const abyss = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), basic(SKY)); abyss.rotation.x = -Math.PI / 2; abyss.position.y = -0.4; scene.add(abyss);

/* hex borders: each region outlined slightly inset, so neighbours read as separate cells */
const HEX_COL = { [CLAIMED]: new THREE.Color(0x5cf2c8), [WILD]: new THREE.Color(0xa05cff), [LOCKED]: new THREE.Color(0x2c2640) };
const hexLineGeo = new THREE.BufferGeometry();
{
  const pos = new Float32Array(hexes.length * 6 * 2 * 3);
  hexes.forEach((h, n) => {
    for (let k = 0; k < 6; k++) {
      for (let e = 0; e < 2; e++) {
        const a = ((60 * (k + e) - 30) * Math.PI) / 180, o = ((n * 6 + k) * 2 + e) * 3;
        pos[o] = h.x + Math.cos(a) * HEX_R * 0.965; pos[o + 1] = 0.13; pos[o + 2] = h.z + Math.sin(a) * HEX_R * 0.965;
      }
    }
  });
  hexLineGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  hexLineGeo.setAttribute('lcol', new THREE.BufferAttribute(new Float32Array(pos.length), 3));
}
// the borders stay hidden: they only show in a circle around the guardian, and flash map-wide when a region changes hands
const hexLineMat = new THREE.ShaderMaterial({
  uniforms: { uP: { value: new THREE.Vector3() }, uFlash: { value: 0 }, uOn: { value: 0 }, uAll: { value: 0 } },
  vertexShader: 'attribute vec3 lcol; varying vec3 vC; varying vec3 vW; void main(){ vC = lcol; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'uniform vec3 uP; uniform float uFlash; uniform float uOn; uniform float uAll; varying vec3 vC; varying vec3 vW; void main(){ float d = distance(vW.xz, uP.xz); float a = (max(smoothstep(8.5, 2.5, d) * 0.8, uAll) + uFlash) * uOn; if (a < 0.02) discard; gl_FragColor = vec4(vC * (1.0 + uFlash * 0.6), clamp(a, 0.0, 1.0)); }',
  transparent: true, depthWrite: false,
});
const hexLines = new THREE.LineSegments(hexLineGeo, hexLineMat);
hexLines.frustumCulled = false; hexLines.renderOrder = 4; scene.add(hexLines); // drawn after the fog, so locked borders show through it in the build phase
function colorHexLines() {
  const a = hexLineGeo.attributes.lcol.array;
  hexes.forEach((h, n) => { const c = HEX_COL[h.state]; for (let v = 0; v < 12; v++) { const o = (n * 12 + v) * 3; a[o] = c.r; a[o + 1] = c.g; a[o + 2] = c.b; } });
  hexLineGeo.attributes.lcol.needsUpdate = true;
}
/* fog of war: drifting violet mist over locked regions. A per-tile mask (smoothly
   filtered, then warped by noise) shapes it, so the edges curl instead of following
   straight hexagon sides; two layers at different heights scroll apart for depth. */
const fogMask = new Uint8Array(NT);
const fogTex = new THREE.DataTexture(fogMask, GRID, GRID, THREE.RedFormat, THREE.UnsignedByteType);
fogTex.magFilter = fogTex.minFilter = THREE.LinearFilter; fogTex.needsUpdate = true;
for (let i = 0; i < NT; i++) if (!inMap[i]) fogMask[i] = 150; // a softer haze over the cliffs past the map
const FOG_EXT = GRID * TILE;
function makeFogLayer(y, scale, speed, alpha, seed) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { tMask: { value: fogTex }, uT: { value: 0 }, uExt: { value: FOG_EXT }, uScale: { value: scale }, uSpeed: { value: speed }, uAlpha: { value: alpha }, uSeed: { value: seed } },
    vertexShader: 'varying vec2 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform sampler2D tMask; uniform float uT; uniform float uExt; uniform float uScale; uniform float uSpeed; uniform float uAlpha; uniform float uSeed;
      varying vec2 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int k = 0; k < 4; k++) { v += a * n(p); p = p * 2.03 + 17.0; a *= 0.5; } return v; }
      float mask(vec2 w){ vec2 uv = w / uExt + 0.5; float o = 1.2 / uExt;
        return (texture2D(tMask, uv).r * 2.0 + texture2D(tMask, uv + vec2(o, 0)).r + texture2D(tMask, uv - vec2(o, 0)).r + texture2D(tMask, uv + vec2(0, o)).r + texture2D(tMask, uv - vec2(0, o)).r) / 6.0; }
      void main(){
        vec2 p = vW * uScale + uSeed;
        vec2 flow = vec2(uT * uSpeed, -uT * uSpeed * 0.6);
        float big = fbm(p + flow);
        float fine = fbm(p * 3.1 - flow * 1.8 + big * 2.0);
        // curl the border: sample the mask through a slowly moving noise warp
        vec2 warp = (vec2(fbm(vW * 0.13 + flow * 2.0 + 3.1 + uSeed), fbm(vW * 0.13 - flow * 2.0 + 8.4 + uSeed)) - 0.5) * 8.0;
        float edge = smoothstep(0.05, 0.65, mask(vW + warp));
        float clumps = 0.4 + 0.8 * smoothstep(0.3, 0.75, big);
        float dens = smoothstep(0.1, 0.85, edge * clumps * (0.65 + 0.55 * fine));
        if (dens < 0.01) discard;
        vec3 deep = vec3(0.018, 0.012, 0.035), mid = vec3(0.06, 0.035, 0.1), lit = vec3(0.16, 0.09, 0.24);
        vec3 col = mix(deep, mid, smoothstep(0.3, 0.8, big));
        col = mix(col, lit, smoothstep(0.6, 0.9, fine) * 0.7);
        col += vec3(0.16, 0.03, 0.12) * edge * (1.0 - edge) * 3.0 * fine; // faint ember glow where the mist curls
        gl_FragColor = vec4(col, dens * uAlpha);
      }`,
    transparent: true, depthWrite: false,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(FOG_EXT + MARGIN * TILE * 2, FOG_EXT + MARGIN * TILE * 2).rotateX(-Math.PI / 2), mat);
  m.position.y = y; m.renderOrder = 3; m.frustumCulled = false; scene.add(m);
  return mat;
}
const fogLayers = [makeFogLayer(0.9, 0.09, 0.07, 0.95, 0), makeFogLayer(2.6, 0.14, 0.12, 0.6, 41.7)];
function writeFogHex(h) {
  const v = Math.round((h.fogA / 0.82) * 255);
  for (const i of h.tiles) fogMask[i] = v;
  fogTex.needsUpdate = true;
}

/* ---------------- corruption spikes + grass tufts (instanced) ---------------- */
const spikeGeo = colorByHeight(new THREE.ConeGeometry(0.22, 1, 4, 2).translate(0, 0.5, 0), [[0, new THREE.Color(0x1a0a22)], [0.5, new THREE.Color(0x3a1a4a)], [1, new THREE.Color(0xff2a4a)]]);
const spikeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x1a0410 });
const SPT = 3;
const spikeBase = new Int32Array(NT).fill(-1);
let spikeCount = 0; for (let i = 0; i < NT; i++) if (inMap[i]) { spikeBase[i] = spikeCount; spikeCount += SPT; }
const spikes = new THREE.InstancedMesh(spikeGeo, spikeMat, spikeCount);
spikes.frustumCulled = false; spikes.castShadow = true; spikes.receiveShadow = true;
const spikeP = new Float32Array(spikeCount * 6);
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
for (let i = 0; i < NT; i++) if (inMap[i] && tdist[i] >= MAIN_PLAZA && !BIO.blocked[i] && hash2(i, 91) < BIO.grassDens(i)) tuftOf[i] = tuftCount++;
const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount); tufts.frustumCulled = false;
const tuftP = new Float32Array(tuftCount * 4);
{
  const tc = new THREE.Color();
  for (let i = 0; i < NT; i++) {
    const t = tuftOf[i]; if (t < 0) continue;
    tuftP[t * 4] = rand(-0.4, 0.4) * TILE; tuftP[t * 4 + 1] = rand(-0.4, 0.4) * TILE; tuftP[t * 4 + 2] = rand(TAU); tuftP[t * 4 + 3] = rand(0.7, 1.4);
    BIO.tuftColor(i, Math.random, tc); tufts.setColorAt(t, tc);
  }
}
scene.add(tufts);

/* ---------------- corruption state ---------------- */
const corr = new Uint8Array(NT), cv = new Float32Array(NT), bless = new Float32Array(NT);
const clist = new Int32Array(NT), cpos = new Int32Array(NT).fill(-1); let ccount = 0;
const animTiles = new Set(), blessTiles = new Set();
let terrainDirty = false, spikesDirty = false, tuftsDirty = false;

function corrupt(i) {
  if (!canCorrupt(i) || corr[i] || bless[i] > 0) return false;
  corr[i] = 1; cpos[i] = ccount; clist[ccount++] = i; animTiles.add(i); return true;
}
function purify(i, b = 0) {
  if (i < 0 || !inMap[i]) return false;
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
  ensureFlow();
  for (let k = 0; k < n; k++) {
    if (!ccount) return;
    const i = clist[randi(ccount)], gx = i % GRID, gz = (i / GRID) | 0, d = randi(4);
    const nx = gx + (d === 0) - (d === 1), nz = gz + (d === 2) - (d === 3);
    if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
    const j = nz * GRID + nx; if (!canCorrupt(j) || corr[j]) continue;
    // the blight creeps along the same paths the swarm uses: toward the cores
    if (Math.random() < (flow[j] < flow[i] ? G.inward : 0.28)) corrupt(j);
  }
}
const blessCol = new THREE.Color(0x2fd0b0), fogCol = new THREE.Color(0x0d0b16);
function writeTile(i) {
  const q = quadOf[i]; if (q < 0) return;
  const v = cv[i], b = Math.min(1, bless[i] / 3) * 0.45, st = inMap[i] ? hexes[hexOf[i]].state : CLAIMED;
  let r = lerp(healthy[i * 3], blighted[i * 3], v), g = lerp(healthy[i * 3 + 1], blighted[i * 3 + 1], v), bl = lerp(healthy[i * 3 + 2], blighted[i * 3 + 2], v);
  if (st === WILD && !plaza[i]) { r *= 0.92; g *= 0.8; bl *= 0.72; }
  else if (st === LOCKED) { r = lerp(r, fogCol.r, 0.72); g = lerp(g, fogCol.g, 0.72); bl = lerp(bl, fogCol.b, 0.72); }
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
  const s = plaza[i] ? 0.0001 : Math.max(0.0001, 1 - cv[i] * 1.4), o = t * 4;
  dummy.position.set(tx(i) + tuftP[o], 0, tz(i) + tuftP[o + 1]); dummy.rotation.set(0, tuftP[o + 2], 0); dummy.scale.set(s, s * tuftP[o + 3], s);
  dummy.updateMatrix(); tufts.setMatrixAt(t, dummy.matrix); tuftsDirty = true;
}
function writeDecor(i) { writeTuft(i); BIO.wither(i, plaza[i] ? 0 : cv[i]); }
function updateTiles(dt) {
  for (const i of blessTiles) { bless[i] -= dt; if (bless[i] <= 0) { bless[i] = 0; blessTiles.delete(i); } writeTile(i); }
  for (const i of animTiles) {
    const t = corr[i];
    cv[i] = t ? Math.min(1, cv[i] + dt * 2.4) : Math.max(0, cv[i] - dt * 3.2);
    writeTile(i); writeSpikes(i); writeDecor(i);
    if (cv[i] === t) animTiles.delete(i);
  }
  for (const h of hexes) { // fog lifts when a region opens
    const target = h.state === LOCKED ? 0.82 : 0;
    if (h.fogA !== target) { h.fogA = target > h.fogA ? Math.min(target, h.fogA + dt * 2) : Math.max(target, h.fogA - dt * 0.6); writeFogHex(h); }
  }
  for (const f of fogLayers) f.uniforms.uT.value += dt;
  BIO.update(dt, P.x, P.z);
  if (terrainDirty) { tColAttr.needsUpdate = true; terrainDirty = false; }
  if (spikesDirty) { spikes.instanceMatrix.needsUpdate = true; spikesDirty = false; }
  if (tuftsDirty) { tufts.instanceMatrix.needsUpdate = true; tuftsDirty = false; }
}
function resetCorruption() {
  for (let i = 0; i < NT; i++) { corr[i] = 0; cv[i] = 0; bless[i] = 0; cpos[i] = -1; }
  ccount = 0; animTiles.clear(); blessTiles.clear();
}
function rewriteAllTiles() {
  for (let i = 0; i < NT; i++) if (inMap[i]) { writeTile(i); writeSpikes(i); writeDecor(i); }
  tColAttr.needsUpdate = true; spikes.instanceMatrix.needsUpdate = true; tufts.instanceMatrix.needsUpdate = true;
}

/* ---------------- flow field toward the cores (what the swarm follows) ---------------- */
const FLOW_INF = 65535;
const flow = new Uint16Array(NT).fill(FLOW_INF), flowNext = new Int32Array(NT).fill(-1);
const bfsQ = new Int32Array(NT);
function buildFlow(fl, nxt, isSource) {
  fl.fill(FLOW_INF); let qh = 0, qt = 0;
  for (let i = 0; i < NT; i++) if (passable[i] && isSource(i)) { fl[i] = 0; bfsQ[qt++] = i; }
  while (qh < qt) {
    const i = bfsQ[qh++], gx = i % GRID, gz = (i / GRID) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = gx + (d === 0) - (d === 1), nz = gz + (d === 2) - (d === 3);
      if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
      const n = nz * GRID + nx; if (!passable[n] || fl[n] !== FLOW_INF) continue;
      fl[n] = fl[i] + 1; bfsQ[qt++] = n;
    }
  }
  for (let i = 0; i < NT; i++) {
    nxt[i] = -1; if (!passable[i] || fl[i] === 0) continue;
    const gx = i % GRID, gz = (i / GRID) | 0; let best = -1, bv = fl[i];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue; const nx = gx + dx, nz = gz + dz; if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
      const n = nz * GRID + nx; if (!passable[n]) continue;
      if (dx && dz && (!passable[gz * GRID + nx] || !passable[nz * GRID + gx])) continue;
      if (fl[n] < bv) { bv = fl[n]; best = n; }
    }
    nxt[i] = best;
  }
}
/* one field toward every core (corruption + stray units) and one per core (raids aimed at a chosen core);
   rebuilt at most once per frame, since a capture changes the map several times in a row */
let flowDirty = true;
function refreshFlow() { flowDirty = true; }
function ensureFlow() {
  if (!flowDirty) return; flowDirty = false;
  buildFlow(flow, flowNext, (i) => plaza[i] === 1);
  for (const c of cores) {
    if (!c.flow) { c.flow = new Uint16Array(NT); c.next = new Int32Array(NT); }
    const r2 = (c.plazaR * TILE) ** 2;
    buildFlow(c.flow, c.next, (i) => { const dx = tx(i) - c.x, dz = tz(i) - c.z; return dx * dx + dz * dz <= r2; });
  }
}

/* ---------------- decor: biomes, landmarks, cliffs (js/biomes.js) ---------------- */
const staticColliders = [];
BIO.buildDecor({ scene, staticColliders, heightAt: vHeightWorld, glowTex: GLOW });
{
  const stoneMat = lam(0x4a4b5e);
  const runeMat = basic(0x5cf2c8);
  for (let k = 0; k < 4; k++) { // ward obelisks guarding the home core
    const a = (k * TAU) / 4 + Math.PI / 4, d = 6.6, g = new THREE.Group();
    const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.45, 2.4, 4), stoneMat); ob.position.y = 1.2; ob.rotation.y = Math.PI / 4; g.add(ob);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.05), runeMat); rune.position.set(0, 1.4, 0.3); g.add(rune);
    g.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); g.rotation.y = -a - Math.PI / 2; shadowAll(g); scene.add(g);
    staticColliders.push({ x: g.position.x, z: g.position.z, r: 0.55 });
  }
}

/* ---------------- cores (home core + beacons placed by the player) ---------------- */
const cores = [];
let mainCore = null;
const G_CORE = { regen: 0, aura: 0 }; // shared upgrades from the "Vínculo del Núcleo" relic
function buildCoreMesh(main) {
  const g = new THREE.Group(), s = main ? 1 : 0.62;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4 * s, 2.8 * s, 0.5, 8), lam(main ? 0x383a4c : 0x3a3450)); base.position.y = 0.25; g.add(base);
  const step = new THREE.Mesh(new THREE.CylinderGeometry(1.5 * s, 1.85 * s, 0.5, 8), lam(0x47495d)); step.position.y = 0.72; g.add(step);
  const runeMat = basic(0x5cf2c8), pillars = main ? 8 : 5;
  for (let k = 0; k < pillars; k++) {
    const a = (k * TAU) / pillars, h = (1 + (k % 2) * 0.7) * (main ? 1 : 0.8);
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.38 * s + 0.1, h, 0.38 * s + 0.1), lam(main ? 0x30324a : 0x3a2a4a)); pil.position.set(Math.cos(a) * 2.55 * s, h / 2 + 0.3, Math.sin(a) * 2.55 * s); pil.rotation.y = -a; g.add(pil);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.4 * s + 0.1), runeMat); r.position.set(Math.cos(a) * 2.36 * s, h * 0.6 + 0.3, Math.sin(a) * 2.36 * s); r.rotation.y = -a; g.add(r);
  }
  shadowAll(g, true, true);
  const crystalMat = new THREE.MeshLambertMaterial({ color: 0x7dfff0, emissive: 0x20c0a0, emissiveIntensity: 1, flatShading: true });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.85 * (main ? 1 : 0.75), 0), crystalMat); crystal.scale.set(1, 1.8, 1); crystal.castShadow = true; g.add(crystal);
  const baseY = main ? 2.9 : 2.1; crystal.position.y = baseY;
  const shards = new THREE.Group(); for (let k = 0; k < (main ? 3 : 2); k++) { const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.22 * s + 0.05, 0), crystalMat); sh.position.set(Math.cos((k * TAU) / 3) * 1.4 * s, 0, Math.sin((k * TAU) / 3) * 1.4 * s); sh.scale.y = 1.6; shards.add(sh); }
  shards.position.y = baseY; g.add(shards);
  const beamH = main ? 18 : 9;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * s, 0.9 * s, beamH, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0x5cf2c8, transparent: true, opacity: main ? 0.09 : 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = beamH / 2; g.add(beam);
  g.add(glowDisc(0x5cf2c8, 12 * s, main ? 0.45 : 0.35));
  return { g, crystal, crystalMat, shards, baseY };
}
function recomputePlazas() {
  plaza.fill(0);
  for (const c of cores) forTilesInCircle(c.x, c.z, c.plazaR * TILE, (i) => { if (inMap[i]) plaza[i] = 1; });
  for (const c of cores) { c.ring = []; forTilesInCircle(c.x, c.z, (c.plazaR + 1.6) * TILE, (i) => { if (inMap[i] && !plaza[i]) c.ring.push(i); }); }
}
function addCore(x, z, main) {
  const parts = buildCoreMesh(main); parts.g.position.set(x, 0, z); scene.add(parts.g);
  const maxHp = main ? 1000 : 300;
  const c = { x, z, main, hp: maxHp, maxHp, r: main ? 2.8 : 1.8, plazaR: main ? MAIN_PLAZA : OUT_PLAZA, rate: main ? 1.5 : 0.75, hurtT: 0, tickT: rand(0.5), acc: 0, choked: false, auraT: 0, parts, ring: [], born: 0, hex: hexAt(x, z) };
  cores.push(c); if (main) mainCore = c;
  if (!main) { // pave the plaza where the nest stood
    forTilesInCircle(x, z, OUT_PLAZA * TILE, (i) => { if (!inMap[i]) return; const st = plazaStone[i & 1]; healthy[i * 3] = st.r; healthy[i * 3 + 1] = st.g; healthy[i * 3 + 2] = st.b; purify(i, 0); });
  }
  recomputePlazas(); refreshFlow();
  forTilesInCircle(x, z, (c.plazaR + 2) * TILE, (i) => { if (inMap[i]) { writeTile(i); writeTuft(i); } });
  return c;
}
function removeCore(c) {
  scene.remove(c.parts.g); cores.splice(cores.indexOf(c), 1);
  recomputePlazas(); refreshFlow();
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
  // el farol cuelga del cinturón (mano izquierda); la mano derecha lleva el arma equipada
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.32, 4), lam(0x5a3a26)); staff.position.set(0.5, 1.0, 0.12);
  const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), basic(0xffc46a)); lamp.position.set(0.5, 0.74, 0.12);
  const cage = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.22, 0.19), new THREE.MeshLambertMaterial({ color: 0x23232f, wireframe: true })); cage.position.copy(lamp.position);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.42), lam(0x3a3150)); pad.position.y = 1.18;
  playerMesh.add(cloak, trim, hood, face, e1, e2, staff, lamp, cage, pad);
  shadowAll(playerMesh); face.castShadow = false;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 20), new THREE.MeshBasicMaterial({ color: 0x5cf2c8, transparent: true, opacity: 0.5, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08;
  const body = new THREE.Group(); while (playerMesh.children.length) body.add(playerMesh.children[0]);
  playerMesh.add(body, ring, glowDisc(0xffa64a, 4, 0.25));
  // mano del arma: hand (anima los ataques) → grip (pose de agarre del tipo de arma) → modelo
  const hand = new THREE.Group(); hand.position.set(...DATA['modelos-armas'].mano.posicion); hand.rotation.order = 'YXZ';
  const grip = new THREE.Group(); hand.add(grip); body.add(hand);
  Object.assign(pParts, { body, lamp, ring, hand, grip, weapon: null });
  scene.add(playerMesh);
}

/* ---------------- entity pools / fx ---------------- */
let enemies = [], nests = [], bolts = [], ebullets = [], shells = [], gems = [], rings = [], zaps = [], blades = [], groups = [], parties = [];

const PMAX = 900;
const parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), PMAX);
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
  nestQuota: 0, nestsSpawned: 0, nestsKilled_wave: 0, pendingNests: 0, nestTimer: 0, spreadRate: 1, inward: 0.8, spreadAcc: 0,
  kills: 0, nestsKilled: 0, streak: 0, streakT: 0, shake: 0, hurt: 0, flash: 0, pendingLevels: 0, blessing: false,
  essence: 0, recorded: false, dmgTaken: {}, coreDmg: {}, mapT: 0, hudT: 0, toastT: 0, firstRaid: false,
};

/* ---------------- arsenal (fase 2): armas, clases, accesorios, reliquias ---------------- */
const ico = (n) => `assets/iconos/${n}.svg`;
/* ---------------- arma en la mano (modelos 3D de js/weapon-models.js) ---------------- */
const held = { id: null, anim: null, t: 0, pose: null };
function setHeldWeapon(id) {
  if (held.id === id && pParts.weapon) return;
  disposeWeaponModel(pParts.weapon); pParts.weapon = null; held.id = id; held.anim = null;
  if (!id) return;
  const m = buildWeaponModel(id), pose = holdPose(id); held.pose = pose;
  pParts.grip.position.set(...pose.pos); pParts.grip.rotation.set(...pose.rot); pParts.grip.scale.setScalar(DATA['modelos-armas'].mano.escala);
  pParts.grip.add(m); pParts.weapon = m;
}
function startWeaponAnim(def, cd) {
  if (!pParts.weapon || def.id !== held.id) return;
  const a = attackAnim(def.id, def.ataque);
  held.anim = { ...a, t: 0, dur: Math.min(a.dur, cd * 0.9), flip: held.anim && a.name === 'tajo' ? !held.anim.flip : false };
}
function updateHeldWeapon(dt) {
  const h = pParts.hand, H = DATA['modelos-armas'].mano, rest = held.pose?.brazo || [0, 0, 0];
  held.t += dt;
  let yaw = rest[1], pitch = rest[0], roll = rest[2], dz = 0, dy = held.pose?.flota ? Math.sin(held.t * 2.5) * 0.06 : 0;
  const a = held.anim;
  if (a) {
    a.t += dt; const p = Math.min(1, a.t / a.dur), k = Math.sin(p * Math.PI), e = 1 - (1 - p) * (1 - p);
    switch (a.name) {
      case 'tajo': case 'lanzar': { const s = a.flip ? -1 : 1; yaw += s * (a.yawDesde + (a.yawHasta - a.yawDesde) * e); pitch += a.pitch * k; break; }
      case 'estocada': pitch += a.pitch * Math.min(1, k * 2); dz += a.avance * k; break;
      case 'latigazo': pitch += (a.pitchDesde + (a.pitchHasta - a.pitchDesde) * e) * Math.min(1, k * 3); break;
      case 'retroceso': case 'tensar': dz -= a.atras * k; pitch += a.pitch * k; break;
      case 'conjuro': case 'pagina': pitch += a.pitch * k; dz += a.avance * k; break;
    }
    if (p >= 1) held.anim = null;
  }
  h.rotation.set(pitch, yaw, roll); h.position.set(H.posicion[0], H.posicion[1] + dy, H.posicion[2] + dz);
  tickWeaponModel(pParts.weapon, G.time || held.t, dt);
}

const ARS = createArsenal({ THREE, scene, P, G, onEquip: (w) => setHeldWeapon(w?.id || null), onAttack: startWeaponAnim, enemies: () => enemies, nests: () => nestsAndBosses(), nearestTargets, damageEnemy, damageNest, emit, ring, zap, sfx, purifyCircle, dmgNum, banner });
const rarName = (r) => ARS.C.rarezas[r];
setHeldWeapon(DATA.clases.armaInicial); // el guardián ya lleva el arma inicial en el menú
const ECO = createEconomy({ G, players: () => [P] });
/* ---------------- habilidades de movimiento (fase 7) ---------------- */
const ABL = createAbilities({ P, G, ARS, get keys() { return keys; }, enemies: () => enemies, nests: () => nestsAndBosses(), buildings: () => buildings, walkableP: (x, z) => walkableP(x, z), flyable: (x, z) => { const i = tileAt(x, z); return i >= 0 && inMap[i] && hexes[hexOf[i]].state !== LOCKED; },
  emit, ring, zap, sfx, purifyCircle, dmgNum, toast: (t) => toast(t), aim: () => { const l = Math.hypot(inputX, inputZ); return l > 0.1 ? [inputX / l, inputZ / l] : [Math.sin(P.rot), Math.cos(P.rot)]; }, inEnemyTerritory: () => false, onMove: (id) => ITM.onMove(id) });
/* ---------------- objetos pasivos (fase 8) ---------------- */
const ITM = createItems({ THREE, scene, P, G, ARS, syncSlots, enemies: () => enemies, buildings: () => buildings, cores: () => cores, damageEnemy, emit, ring, zap, dmgNum, sfx, banner, toast: (t) => toast(t),
  addLevels: (n) => { for (let k = 0; k < n; k++) gainXp(P.xpNext - P.xp); },
  resetCooldowns: () => { P.abil.cd = {}; P.abil.charges = {}; P.dashCharges = dashMax(); P.dashCd = 0; },
  onStats: () => applyBaseItems() });
/* ---------------- bombas (fase 9) ---------------- */
const BMB = createBombs({ THREE, scene, P, G, targets: (x, z, r, n) => nearestTargets(x, z, r, n), damageEnemy, damageNest, applyStatus: (t, e) => ARS.applyStatus(t, e), emit, ring, zap, sfx, toast: (t) => toast(t), purifyCircle,
  cores: () => cores, buildings: () => buildings, damageBuilding: (b, d) => damageBuilding(b, d), hurtCore: (c, d) => hurtCore(c, d, 'bomb'), hurtPlayer: (d, src) => hurtPlayer(d, src), evoAdd: (v) => evoAdd(v),
  spend: (v) => ECO.spend(P, 'bombas', v),
  aimPoint: () => { const w = B.mx >= 0 ? mouseWorld() : null; return w || [P.x + Math.sin(P.rot) * 8, P.z + Math.cos(P.rot) * 8]; },
  shields: () => buildings.filter((b) => b.type === 'escudo').map((b) => Object.assign(b, { shR: DATA.bombas.escudo.radio[b.lvl - 1], recarga: DATA.bombas.escudo.recarga[b.lvl - 1], owner: 'P', cd: b.cd || 0 })),
  payShield: () => ECO.trySpend(P, 'energia', DATA.bombas.escudo.energia),
  siren: () => { if (!Snd.ctx || Snd.muted) return; tone(520, 900, 'sawtooth', 0.42, 0.035); tone(900, 520, 'sawtooth', 0.42, 0.035, 0.45); },
  boom: (n) => { if (!Snd.ctx || Snd.muted) return; tone(90, 28, 'sine', 0.8 + n * 0.3, 0.35); tone(60, 20, 'triangle', 1 + n * 0.3, 0.25, 0.05); } });
/* ---------------- el dios antiguo Ur-Hesh: apuestas (data/dios.json) ---------------- */
const DIOS = createDios({ THREE, scene, P, G, ARS, ABL, ITM, BMB, ECO, get keys() { return keys; }, enemies: () => enemies, nests: () => nests, cores: () => cores, buildings: () => buildings, colliders: () => staticColliders,
  removeBuilding: (b) => removeBuilding(b), loseCore: (c) => hurtCore(c, c.hp + 1, 'bomb'), hurtCore: (c, d) => hurtCore(c, d, 'bomb'), spawnEnemy: (t, x, z, o) => spawnEnemy(t, x, z, o), spawnNest: () => spawnEvoNest(), evoAdd: (v) => { G.evo = Math.min(1, (G.evo || 0) + v); },
  bigWaveNow: (extra) => { G.mareaExtra = extra; if (G.phase === 'invasion') G.bigT = Math.min(G.bigT, OL.oleadas.aviso + 1); },
  emit, ring, zap, sfx, tone: (...a) => { if (Snd.ctx && !Snd.muted) tone(...a); }, banner, toast: (t) => toast(t), dmgNum, purifyCircle, heal: (v) => ITM.heal(v), walkable: (x, z) => walkable(x, z), toScreen: (x, y, z) => toScreen(x, y, z), playerMesh,
  aimPoint: () => { const w = B.mx >= 0 ? mouseWorld() : null; return w || [P.x + Math.sin(P.rot) * 8, P.z + Math.cos(P.rot) * 8]; }, aim: () => { const l = Math.hypot(inputX, inputZ); return l > 0.1 ? [inputX / l, inputZ / l] : [Math.sin(P.rot), Math.cos(P.rot)]; },
  renderLoadout: () => renderLoadout(), renderBombHud: (f) => renderBombHud(f), gameOver: (r) => gameOver(r), refillDash: () => { P.dashCharges = dashMax(); } });
/* ---------------- reliquias antiguas y círculo (V) ---------------- */
const ANT = createAntiguas({ THREE, scene, P, G, ARS, recompute: () => ITM.recompute(), walkable: (x, z) => walkable(x, z), spawnEnemy: (t, x, z, o) => spawnEnemy(t, x, z, o), targets: (x, z, r, n) => nearestTargets(x, z, r, n),
  ring, zap, emit, dmgNum, sfx, banner, toast: (t) => toast(t), tone: (...a) => { if (Snd.ctx && !Snd.muted) tone(...a); }, clearKeys: () => keys.clear(),
  onBag: () => renderCircHud(), onChange: () => { if (G.state === 'title') renderMenuStats(); else { renderLoadout(); renderCircHud(); } } });
function renderCircHud() {
  if (!P.antig) return;
  let el = $('circ-hud'); if (!el) { el = document.createElement('button'); el.id = 'circ-hud'; el.type = 'button'; el.title = 'Círculo antiguo · V'; el.onclick = () => { if (G.state === 'play') ANT.open(); }; $('hud').appendChild(el); }
  const sd = ANT.senda(), n = ANT.bag(), c = sd.clases.length ? ARS.C.colores[sd.clases[0]] : '#c8c8d0';
  el.style.setProperty('--sc', c);
  el.innerHTML = `<img src="assets/iconos/pentacle.svg" alt=""><span><small>Círculo · ${ANT.total()}/${ANT.D.capacidad}</small><b>${sd.titulo}</b></span>${n ? `<i>${n}</i>` : ''}<kbd>V</kbd>`;
  el.classList.toggle('has', n > 0);
  const tag = document.querySelector('#hud-player .ptag'); if (tag) tag.textContent = sd.titulo;
}
/* taller de bombas (T) */
/* jefes colosales y minijefes (js/colosos.js, data/colosos.json) */
function nestsAndBosses() { const t = COL.targets(); return t.length ? nests.concat(t) : nests; }
function hitStructures(x, z, r, d) {
  for (const c of [...cores]) if (Math.hypot(c.x - x, c.z - z) < r + c.r) hurtCore(c, d * (c.main ? 0.5 : 1), 'jefe');
  for (const b of [...buildings]) if (Math.hypot(b.x - x, b.z - z) < r + b.size * TILE * 0.5) damageBuilding(b, d);
}
const COL = createColossi({ THREE, scene, P, G, hexes, locked: (x, z) => { const i = hexAt(x, z); return i < 0 || hexes[i].state === LOCKED; }, walkable: (x, z) => walkable(x, z), walkableP: (x, z) => walkableP(x, z), flying: () => ABL.flying(),
  hurtPlayer, hitStructures, structures: () => [...cores.filter((c) => !c.main).map((c) => ({ x: c.x, z: c.z, r: c.r })), ...buildings.map((b) => ({ x: b.x, z: b.z, r: b.size * TILE * 0.5 }))],
  spawnEnemy: (type, x, z) => spawnEnemy(type, x, z, { mode: 'aggro', delay: 0.3 }), emit, ring, dmgNum, sfx, banner, dropGem, earn: (v) => ECO.earn(P, 'jefes', v), earnEcos: (n) => ABL.earnEcos(n, true), purifyCircle: (x, z, r) => purifyCircle(x, z, r, 10) });
function tallerOpen() { const r = $('taller'); return !!r && !r.hidden; }
function openTaller() {
  if (G.state !== 'play' && G.state !== 'choice') return;
  let root = $('taller'); if (!root) { root = document.createElement('div'); root.id = 'taller'; root.className = 'screen'; document.body.appendChild(root); }
  if (G.state === 'play') { G.tallerPrev = 'play'; G.state = 'choice'; keys.clear(); }
  const D = BMB.D, S = P.bombs, rows = [1, 2, 3, 4, 5].map((n) => {
    const open = BMB.tierOpen(n), need = Math.round(D.nivelesPorEvolucion[n - 1] * 100);
    const cards = D.lista.filter((b) => b.nivel === n).map((b) => {
      const why = BMB.craftReason(b), have = S.inv[b.id] || 0;
      return `<div class="ab-card bm-card${open ? '' : ' locked'}${S.sel === b.id && have ? ' sel' : ''}" style="--rc:${ARS.C.coloresRareza[Math.min(5, b.nivel)]}">
        <div class="ab-head"><span class="ab-ico" style="border-color:${ARS.C.coloresRareza[Math.min(5, b.nivel)]}"><img src="assets/iconos/${b.icono}.svg" alt=""></span><div><div class="ab-lv">Nivel ${b.nivel} · llevas ${have} de ${b.max}</div><h3>${b.nombre}</h3></div></div>
        <p class="ab-style">${b.desc}</p>
        <div class="bm-cost"><span>${b.coste.esencia} esencia</span>${b.coste.fragmentos ? `<span>${b.coste.fragmentos} fragmentos</span>` : ''}</div>
        <div class="ab-btns"><button class="of-btn${why ? '' : ' primary'}" data-craft="${b.id}" ${why ? 'disabled' : ''}>Fabricar</button>${have ? `<button class="of-btn ab-slot${S.sel === b.id ? ' on' : ''}" data-sel="${b.id}">${S.sel === b.id ? 'Seleccionada' : 'Seleccionar'}</button>` : ''}</div>${why ? `<p class="ab-now dim">${why}</p>` : ''}</div>`;
    }).join('');
    return `<div class="bm-row"><h3>Nivel ${n} ${open ? '' : `<em>· se desbloquea al ${need} % de evolución</em>`}${D.recargaGlobal.niveles.includes(n) ? '<em> · recarga compartida ' + D.recargaGlobal.segundos + ' s</em>' : ''}</h3><div class="ab-grid">${cards}</div></div>`;
  }).join('');
  root.innerHTML = `<div class="ab-box"><header><h2>Taller de bombas</h2><p><span class="ab-ecos">${Math.floor(G.essence)} esencia · ${G.fragmentos || 0} fragmentos</span> · Evolución ${Math.round(G.evo * 100)} % · Q lanza, Tab cambia. Máximo ${D.maxNivel5} de nivel 5.${S.gcd > 0 ? ` · Bombas pesadas en recarga: ${Math.ceil(S.gcd)} s` : ''}</p></header>${rows}<div class="of-actions"><button class="of-btn primary" id="bm-close">Volver <kbd>T</kbd></button></div></div>`;
  root.hidden = false;
  root.querySelectorAll('[data-craft]').forEach((b) => (b.onclick = () => { const r = BMB.craft(b.dataset.craft); if (!r) { sfx('coin'); renderBombHud(true); } else toast(r); openTaller(); }));
  root.querySelectorAll('[data-sel]').forEach((b) => (b.onclick = () => { P.bombs.sel = b.dataset.sel; renderBombHud(true); openTaller(); }));
  $('bm-close').onclick = () => closeTaller();
}
function closeTaller() { const r = $('taller'); if (r) r.hidden = true; if (G.state === 'choice' && G.tallerPrev) { G.state = 'play'; G.tallerPrev = null; } }
let bombHudT = 0, bombHudKey = '';
function renderBombHud(force = false) {
  let el = $('bomb-hud'); if (!el) { el = document.createElement('div'); el.id = 'bomb-hud'; el.title = 'Bombas · Q lanzar · Tab cambiar · T taller'; el.onclick = () => openTaller(); $('hud').appendChild(el); }
  const h = BMB.hud(), key = JSON.stringify([h.sel?.id, h.sel?.n, h.sel?.locked, Math.ceil(h.sel?.gcd || 0), h.others.map((o) => o.id + o.n)]);
  if (!force && key === bombHudKey) return; bombHudKey = key;
  el.innerHTML = `<span class="bh-lbl">Bombas</span>` + (h.sel
    ? `<div class="bh-sel${h.sel.locked || h.sel.gcd > 0 ? ' off' : ''}" style="--rc:${ARS.C.coloresRareza[Math.min(5, h.sel.nivel)]}"><img src="assets/iconos/${h.sel.icono}.svg" alt=""><b>${h.sel.n}</b>${h.sel.gcd > 0 ? `<i>${Math.ceil(h.sel.gcd)}</i>` : ''}<kbd>Q</kbd></div><div class="bh-name">${h.sel.nombre}<small>Nivel ${h.sel.nivel}${h.sel.locked ? ' · bloqueada' : ''}</small></div>${h.others.slice(0, 3).map((o) => `<div class="bh-mini"><img src="assets/iconos/${o.icono}.svg" alt=""><b>${o.n}</b></div>`).join('')}${h.others.length > 3 ? `<span class="bh-more">+${h.others.length - 3}</span>` : ''}${h.others.length ? '<kbd class="bh-tab">Tab</kbd>' : ''}`
    : `<div class="bh-empty">Taller <kbd>T</kbd></div>`);
}
/** Objetos de base: vida de los muros según los objetos (se reajusta al coger uno). */
function applyBaseItems() { const m = 1 + ARS.gs('vidaMuros'); for (const b of buildings) if (b.type === 'wall' && DEF.wall.hp) { const f = b.hp / b.maxHp, mx = Math.round(DEF.wall.hp[b.lvl - 1] * m); b.maxHp = mx; b.hp = mx * f; } }
/* ventana de habilidades (H): desbloquear, mejorar y equipar con Ecos */
function openAbilities() {
  if (G.state !== 'play' && G.state !== 'choice') return;
  let root = $('abil'); if (!root) { root = document.createElement('div'); root.id = 'abil'; root.className = 'screen'; document.body.appendChild(root); }
  if (G.state === 'play') { G.abilPrev = 'play'; G.state = 'choice'; keys.clear(); }
  const S = P.abil, cls = ARS.cls(), slots = P.loadout.abilities.filter((a) => a.tecla !== 'Space'), have = new Set(P.loadout.accessories.map((a) => a.id));
  const cards = ABL.D.lista.map((h) => {
    const l = ABL.level(h.id), max = h.niveles.length, cost = ABL.nextCost(h.id), cur = l ? h.niveles[l - 1] : null, nxt = l < max ? h.niveles[l] : null;
    const eq = P.loadout.abilities.find((a) => a.id === h.id || (h.id === 'embestida' && a.tecla === 'Space' && a.id === 'dash'));
    const combo = ABL.D.combos.filter((c) => c.habilidad === h.id), mine = combo.find((c) => c.clase === cls);
    const syn = ABL.D.sinergias.filter((x) => x.habilidad === h.id);
    return `<div class="ab-card${l ? '' : ' locked'}">
      <div class="ab-head"><div class="ab-ico"><img src="assets/iconos/${h.icono}.svg" alt=""></div><div><span class="ab-lv">${l ? `Nivel ${l} de ${max}` : 'Bloqueada'}${h.ranura === 'Space' ? ' · Espacio' : h.ranura === 'hold' ? ' · se mantiene' : ''}</span><h3>${cur?.nombre || h.niveles[0].nombre || h.nombre}</h3></div></div>
      <p class="ab-style">${h.estilo}</p>
      ${cur ? `<p class="ab-now">${cur.desc}</p>` : `<p class="ab-now dim">${h.niveles[0].desc}</p>`}
      ${nxt && l ? `<p class="ab-next">Siguiente: ${nxt.nombre ? nxt.nombre + '. ' : ''}${nxt.desc}</p>` : ''}
      ${mine ? `<p class="ab-combo on">Combo con tu clase: <b>${mine.nombre}</b>. ${mine.desc}</p>` : combo.length ? `<p class="ab-combo">Combos: ${combo.map((c) => `${ARS.C.nombres[c.clase]} (${c.nombre})`).join(', ')}</p>` : ''}
      ${syn.length ? `<p class="ab-syn">${syn.map((x) => `<span class="${have.has(x.accesorio) ? 'on' : ''}">${ARS.ACC[x.accesorio]?.nombre || x.accesorio}: ${x.desc}</span>`).join('')}</p>` : ''}
      <div class="ab-btns">
        ${cost !== null ? `<button class="of-btn${S.ecos >= cost ? ' primary' : ''}" data-up="${h.id}" ${S.ecos >= cost ? '' : 'disabled'}>${l ? 'Mejorar' : 'Desbloquear'} · ${cost} ecos</button>` : ABL.divineNext(h.id) ? '<span class="ab-max">Último nivel: solo apostando con Ur-Hesh</span>' : '<span class="ab-max">Al máximo</span>'}
        ${l && h.ranura !== 'Space' ? slots.map((sl) => `<button class="of-btn ab-slot${eq && eq.tecla === sl.tecla ? ' on' : ''}" data-eq="${h.id}" data-k="${sl.tecla}">${sl.etiqueta}</button>`).join('') : ''}
      </div></div>`;
  }).join('');
  root.innerHTML = `<div class="ab-box"><header><h2>Habilidades</h2><p><b class="ab-ecos">${S.ecos} ecos</b> · se ganan destruyendo nidos, superando oleadas, cazando élites y subiendo de nivel. Equipa en Shift, F y C.</p></header>
    <div class="ab-grid">${cards}</div><div class="of-actions"><button class="of-btn primary" id="ab-close">Volver <kbd>H</kbd></button></div></div>`;
  root.hidden = false;
  root.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => { if (ABL.upgrade(b.dataset.up)) { sfx('level'); if (b.dataset.up === 'embestida') P.dashCharges = dashMax(); const sl = P.loadout.abilities.find((a) => !a.id && a.tecla !== 'Space'); if (ABL.level(b.dataset.up) === 1 && sl && b.dataset.up !== 'embestida') ABL.equip(b.dataset.up, sl.tecla); renderLoadout(); openAbilities(); } }));
  root.querySelectorAll('[data-eq]').forEach((b) => (b.onclick = () => { ABL.equip(b.dataset.eq, b.dataset.k); renderLoadout(); openAbilities(); }));
  $('ab-close').onclick = closeAbilities;
}
function closeAbilities() { const r = $('abil'); if (r) r.hidden = true; if (G.state === 'choice' && G.abilPrev) { G.state = 'play'; G.abilPrev = null; } }
const abilOpen = () => !!$('abil') && !$('abil').hidden;
/* ---------------- cofres (fase 3) ---------------- */
const CH = createChests({ P, G, ARS, ico, tone: (...a) => { if (Snd.ctx && !Snd.muted) tone(...a); }, sfx, onGain: (n, why) => { if (!why) return; toast(`${why}: +${n} ${n === 1 ? 'cofre' : 'cofres'} · pulsa G para abrirlo`); sfx('level'); const b = $('chest-btn'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } });
/* mapa vivo: expansión por oleada, alfas, santuarios, retos, eventos y cofres físicos (js/mundo.js, data/mundo.json) */
const MUN = createWorld({ THREE, scene, P, G, CH, ECO, EV: DATA.evolucion, hexes, HEX_R, LOCKED, WILD, hexAt, setHexState: (h, st) => setHexState(h, st), walkable: (x, z) => walkable(x, z),
  freeSpot: (x, z) => { const i = tileAt(x, z); return i >= 0 && passable[i] === 1 && !BIO.near[i] && !tileB[i] && !plaza[i] && !staticColliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1.5); },
  cores: () => cores, nests: () => nests, enemies: () => enemies, gems: () => gems, spawnEnemy: (...a) => spawnEnemy(...a), pickType: (...a) => pickType(...a), dropGem: (...a) => dropGem(...a),
  emit, ring, dmgNum, sfx, banner: (...a) => banner(...a), toast: (t) => toast(t), toScreen, shadowAll,
  canOpen: () => G.state === 'play' && !G.building && !offerOpen() && !CH.isOpen() && !abilOpen() && !tallerOpen(),
  openChest: () => openChest(),
  inGrace: () => inGrace(),
  blessing: (name) => { if (G.state !== 'play' || offerOpen() || CH.isOpen()) { G.pendingLevels = (G.pendingLevels || 0) + 1; return; } openLevelUp(true); $('lu-eyebrow').textContent = name; $('lu-title').textContent = 'Don del santuario'; } });
function openChest(force = null) {
  if (G.state !== 'play' || offerOpen() || CH.isOpen()) return 'Ahora no se puede';
  if (P.cofres.n <= 0 && force === null) { toast('No tienes cofres. Se ganan destruyendo nidos, superando grandes oleadas, matando élites y conquistando regiones.'); return 'Sin cofres'; }
  if (P.cofres.n > 0) P.cofres.n--;
  keys.clear(); G.state = 'choice';
  CH.spin((res) => { G.state = 'play'; deliverChest(res); }, force);
  return 'Girando';
}
function deliverChest(res) {
  const bomb = BMB.fromChest(res.rar); if (bomb) { setTimeout(() => banner(`Bomba: ${bomb.nombre}`, `Nivel ${bomb.nivel} · Q para lanzarla`, true, 2.4), 2600); renderBombHud(true); }
  if (res.corazon) { const r = unlockByItem(P.loadout, 'corazon_demoniaco'); if (r) banner('Corazón demoníaco', r.texto, true, 2.4); }
  const next = () => { if (P.cofres.n > 0) toast(`Te quedan ${P.cofres.n} ${P.cofres.n === 1 ? 'cofre' : 'cofres'} · G para abrir`); };
  if (res.tipo === 'arma') offerWeapon(res.weapon, next);
  else if (res.tipo === 'accesorio') offerAccessory(res.id, next);
  else offerRelic(res.id, next);
}
/** Receta de fusión para dos armas (en cualquier orden), o null. */
const fusionOf = (a, b) => a && b && CH.CF.fusiones.recetas.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a)) || null;
const prefixScore = (id) => Object.entries(ARS.PRE[id]?.mods || {}).reduce((t, [k, v]) => t + (k === 'variacion' ? 0.05 : v), 0);
function weaponCard(w, tag, vs) {
  if (!w) return null; const d = ARS.W[w.id], p = ARS.PRE[w.prefijo], dmg = ARS.hitDamage(w), aps = ARS.attacksPerSec(w);
  const cmp = (a, b) => (vs ? (a > b * 1.001 ? true : a < b * 0.999 ? false : undefined) : undefined);
  const vd = vs && ARS.hitDamage(vs), va = vs && ARS.attacksPerSec(vs);
  const mods = Object.entries(p?.mods || {}).map(([k, v]) => `${k === 'variacion' ? 'daño ±' : (v > 0 ? '+' : '') }${Math.round(v * 100)}% ${({ danio: 'daño', vel: 'velocidad', critico: 'crítico', area: 'área', empuje: 'empuje', velProyectil: 'vel. proyectil', variacion: '' })[k] ?? k}`).join(', ');
  return { tag, name: ARS.weaponName(w), rar: d.rareza, rarName: rarName(d.rareza), icon: ico(d.icono), cls: ARS.C.nombres[d.clase], clsColor: ARS.C.colores[d.clase],
    rows: [['Daño por golpe', Math.round(dmg), cmp(dmg, vd)], ['Ataques por segundo', aps.toFixed(1).replace('.', ','), cmp(aps, va)], ['Daño por segundo aprox.', Math.round(dmg * aps * (d.n || 1)), cmp(dmg * aps * (d.n || 1), vs ? vd * va * (ARS.W[vs.id].n || 1) : 0)], ['Prefijo', p?.nombre ? `${p.nombre} (${mods})` : 'Ninguno'], ['Definitivo', d.definitivo.nombre]],
    text: d.efecto, foot: `Basada en ${d.original}` };
}
const gearCard = (def, tag, extra = '') => def && { tag, name: def.nombre, rar: def.rareza, rarName: rarName(def.rareza), icon: ico(def.icono), cls: ARS.C.nombres[def.clase], clsColor: ARS.C.colores[def.clase], text: def.efecto + extra, foot: def.clase !== 'any' && def.clase !== ARS.cls() ? 'No es de tu clase actual: no rinde hasta que lleves un arma de esa clase.' : `Basado en ${def.original}` };
function choose(then) { const prev = G.state; G.state = 'choice'; return (fn) => () => { G.state = prev === 'choice' ? 'play' : prev; fn(); renderLoadout(); then?.(); if (G.state === 'play' && G.pendingLevels > 0 && !offerOpen()) { G.pendingLevels--; openLevelUp(false); } }; }
function scrap(rar, what) { const f = ARS.scrapValue(rar); G.fragmentos = (G.fragmentos || 0) + f; toast(`${what} desguazado: +${f} fragmentos`); sfx('pickup'); }
/** Arma nueva: quedártela (sustituye a la actual) o desguazarla. */
function offerWeapon(w, then) {
  const cur = P.loadout.weapon, d = ARS.W[w.id], go = choose(then);
  const fu = fusionOf(cur?.id, w.id), fr = G.fragmentos || 0;
  const actions = [{ label: 'Equipar', key: 'E', code: 'KeyE', primary: !fu, fn: go(() => { const old = ARS.equipWeapon(w); if (old) scrap(ARS.W[old.id].rareza, 'Arma anterior'); }) },
              { label: `Desguazar (+${ARS.scrapValue(d.rareza)} fragmentos)`, key: 'Q', code: 'KeyQ', fn: go(() => scrap(d.rareza, 'Arma')) }];
  if (fu) {
    const pf = prefixScore(cur.prefijo) >= prefixScore(w.prefijo) ? cur.prefijo : w.prefijo, res = ARS.makeWeapon(fu.resultado, pf), ok = fr >= fu.coste;
    if (!ok) actions[0].primary = true;
    actions.unshift({ label: ok ? `Fusionar en ${ARS.weaponName(res)} (${fu.coste} fragmentos)` : `Fusión: faltan ${fu.coste - fr} fragmentos`, key: 'F', code: 'KeyF', primary: ok, disabled: !ok,
      fn: go(() => { G.fragmentos -= fu.coste; ARS.equipWeapon(res); banner('¡Fusión!', `${ARS.W[cur.id].nombre} + ${d.nombre} = ${ARS.weaponName(res)}`, true, 2.6); sfx('nest'); G.flash = 0.5; }) });
  }
  openOffer({ title: fu ? 'Arma nueva · fusión posible' : 'Arma nueva', sub: fu ? `Receta: ${ARS.W[fu.a].nombre} + ${ARS.W[fu.b].nombre} = ${ARS.W[fu.resultado].nombre}. Tienes ${fr} fragmentos.` : 'Solo puedes llevar una. La clase la decide el arma.', cards: [weaponCard(cur, 'Equipada'), weaponCard(w, 'Nueva', cur)], actions });
}
function offerAccessory(id, then) {
  const r = ARS.addAccessory(id), def = ARS.ACC[id];
  if (r === 'nuevo' || r === 'subido') { renderLoadout(); toast(r === 'nuevo' ? `Accesorio: ${def.nombre}` : `${def.nombre} sube de nivel`); then?.(); return r; }
  if (r === 'max') { scrap(def.rareza, def.nombre); then?.(); return r; }
  const go = choose(then);
  openOffer({ title: 'Accesorio nuevo', sub: 'No te quedan ranuras: sustituye uno o desguázalo.', cards: [gearCard(def, 'Nuevo')],
    actions: [...P.loadout.accessories.map((a, i) => ({ label: `Sustituir ${ARS.ACC[a.id].nombre}`, key: String(i + 1), code: 'Digit' + (i + 1), fn: go(() => { scrap(ARS.ACC[a.id].rareza, ARS.ACC[a.id].nombre); ARS.replaceAccessory(i, id); }) })),
              { label: `Desguazar (+${ARS.scrapValue(def.rareza)})`, key: 'Q', code: 'KeyQ', primary: true, fn: go(() => scrap(def.rareza, def.nombre)) }] });
  return r;
}
function offerRelic(id, then) {
  const cur = P.loadout.relic, def = ARS.REL[id];
  if (!cur) { ARS.equipRelic(id); renderLoadout(); toast(`Reliquia: ${def.nombre}`); then?.(); return; }
  const go = choose(then); // solo al abrir la ventana: antes congelaba la partida con la primera reliquia
  openOffer({ title: 'Reliquia nueva', sub: 'Sustituye a la armadura: solo una a la vez.', cards: [gearCard(ARS.REL[cur.id], 'Equipada'), gearCard(def, 'Nueva')],
    actions: [{ label: 'Equipar', key: 'E', code: 'KeyE', primary: true, fn: go(() => { scrap(ARS.REL[cur.id].rareza, 'Reliquia anterior'); ARS.equipRelic(id); }) },
              { label: `Desguazar (+${ARS.scrapValue(def.rareza)})`, key: 'Q', code: 'KeyQ', fn: go(() => scrap(def.rareza, def.nombre)) }] });
}

/* ---------------- upgrades ---------------- */
const WEAPONS = {
  bolt: { name: 'Orbe Arcano', icon: 'bolt', lv: [{ cd: 0.85, dmg: 14, n: 1, p: 0 }, { cd: 0.8, dmg: 15, n: 2, p: 0 }, { cd: 0.75, dmg: 17, n: 2, p: 1 }, { cd: 0.7, dmg: 20, n: 3, p: 1 }, { cd: 0.6, dmg: 25, n: 4, p: 2 }],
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
  bond: { name: 'Vínculo del Núcleo', icon: 'bond', desc: 'Todos tus núcleos se reparan 1,5/s y purifican la corrupción que los rodea.', apply: () => { G_CORE.regen += 1.5; G_CORE.aura += 1; } },
  amp: { name: 'Amplitud', icon: 'amp', desc: '+12% área de armas y del definitivo.', apply: () => { P.area *= 1.12; } },
};
const MAX_LV = 5; // tope de nivel del arma y de acumulaciones de cada objeto

function rollOptions(blessing = false) {
  const pool = [];
  // fase 1: una sola arma (la equipada); solo se ofrece su mejora. En la fase 2 las armas salen de cofres.
  for (const id in WEAPONS) {
    const l = P.weapons[id] || 0;
    if (l === 0) continue;
    if (l < MAX_LV) pool.push({ kind: 'weapon', id, lvl: l + 1, w: (l === 0 ? 1.1 : 1.6) * ITM.D.oferta.pesoMejoraArma * 20 });
  }
  // fase 8: los objetos pasivos (data/objetos.json) sustituyen a los 9 objetos de la fase 1
  for (const o of ITM.offerPool(blessing)) pool.push(o);
  const out = [];
  while (out.length < 3 && pool.length) {
    const tot = pool.reduce((a, o) => a + o.w, 0); let r = rand(tot), k = 0;
    while (k < pool.length - 1 && r > pool[k].w) { r -= pool[k].w; k++; }
    out.push(pool.splice(k, 1)[0]);
  }
  while (out.length < 3) out.push({ kind: 'heal', id: 'potion', lvl: 0 });
  return out;
}
function applyOption(o) {
  if (o.kind === 'weapon') { P.weapons[o.id] = o.lvl; if (!(o.id in P.wt)) P.wt[o.id] = 0.3; if (o.id === 'orbit') rebuildBlades(); }
  else if (o.kind === 'passive') { P.passives[o.id] = o.lvl; PASSIVES[o.id].apply(); }
  else if (o.kind === 'item') { ITM.give(o.id); }
  else { P.hp = Math.min(P.maxHp, P.hp + 40); for (const c of cores) c.hp = Math.min(c.maxHp, c.hp + 60); }
  renderLoadout();
}
let luOptions = [];
function openLevelUp(blessing = false) {
  G.state = 'levelup'; G.blessing = blessing; luOptions = rollOptions(blessing);
  $('levelup').querySelector('.lu').classList.toggle('bless', blessing);
  $('lu-eyebrow').textContent = blessing ? `Gran oleada ${G.bigN || ''} superada` : `Nivel ${P.level}`;
  $('lu-title').textContent = blessing ? 'Bendición del Núcleo' : '¡Subes de nivel!';
  $('lu-sub').textContent = blessing ? 'El núcleo te ofrece un don · teclas 1, 2, 3' : 'Elige una mejora · teclas 1, 2, 3';
  const wrap = $('lu-cards'); wrap.innerHTML = '';
  luOptions.forEach((o, k) => {
    const it = o.kind === 'item' ? ITM.BY[o.id] : null;
    const def = it ? { name: it.nombre, icon: null } : o.kind === 'weapon' ? WEAPONS[o.id] : o.kind === 'passive' ? PASSIVES[o.id] : { name: 'Elixir de Savia', icon: 'potion' };
    const desc = it ? it.desc : o.kind === 'weapon' ? def.desc[o.lvl - 1] : o.kind === 'passive' ? def.desc : 'Cura 40 de vida y repara 60 cada núcleo.';
    const cls = o.kind === 'heal' ? 'heal' : it ? 'item' : o.kind === 'passive' ? 'relic' : o.lvl > 1 ? 'w-up' : '';
    const rar = it ? `${rarName(it.rareza)} · ` : '';
    const tag = o.kind === 'heal' ? 'Consumible' : o.lvl === 1 ? (o.kind === 'weapon' ? '¡Arma nueva!' : `${rar}Objeto nuevo`) : it ? `${rar}x${o.lvl - 1} → x${o.lvl}` : o.kind === 'passive' ? `Acumulación ${o.lvl - 1} → ${o.lvl}` : `Nivel ${o.lvl - 1} → ${o.lvl}`;
    const mx = it ? it.max : MAX_LV;
    const pips = o.kind === 'heal' || (it && mx > 10) ? '<span></span>' : `<span class="lc-pips">${Array.from({ length: mx }, (_, j) => `<i class="${j < o.lvl - 1 ? 'on' : j === o.lvl - 1 ? 'new' : ''}"></i>`).join('')}</span>`;
    const b = document.createElement('button'); b.className = 'lcard ' + cls; b.type = 'button'; b.id = 'lu-card-' + k;
    if (it) b.style.setProperty('--lc', ARS.C.coloresRareza[it.rareza]);
    const img = it ? `assets/iconos/${it.icono}.svg` : iconURL(def.icon);
    b.innerHTML = `<span class="lc-top"><span${it ? ' class="svg"' : ''}><img src="${img}" alt=""></span></span><span class="lc-tag">${tag}</span><h3>${def.name}</h3><p>${desc}</p>${pips}<span class="lc-key">Tecla ${k + 1}</span>`;
    b.addEventListener('click', () => pickOption(k));
    wrap.appendChild(b);
  });
  $('levelup').hidden = false; sfx('level');
  setTimeout(() => $('lu-card-0')?.focus({ preventScroll: true }), 50);
}
function pickOption(k) {
  if (G.state !== 'levelup') return;
  applyOption(luOptions[k]); $('levelup').hidden = true; G.state = 'play';
  if (G.blessing) G.blessing = false;
  if (G.pendingLevels > 0) { G.pendingLevels--; openLevelUp(false); }
}

/* ---------------- player helpers ---------------- */
function resetPlayer() {
  Object.assign(P, {
    x: 0, z: 6.5, vx: 0, vz: 0, rot: Math.PI, hp: 120, maxHp: 120, speed: 6.2, dmgMul: 1, cdMul: 1, area: 1, pickup: 3.2, corrRes: 0, regen: 0.5,
    level: 1, xp: 0, xpNext: 8, iframe: 0, dashT: 0, dashCd: 0, dashX: 0, dashZ: 1, corrTick: 0, walk: 0,
    weapons: {}, passives: {}, wt: {}, loadout: newLoadout(), cofres: newChestState(), econ: newLedger(), abil: newAbilityState(), items: newItemState(), bombs: newBombState(), ig: {}, ib: {}, ibT: {}, itemHp: 0, tb: {}, tbT: {}, flyT: 0, air: 0, dashCharges: 1, buffT: 0, beetles: 0, dodgeCd: 0, ultMinions: 0, dios: newDiosState(), dg: {},
  });
}
const xpFor = (l) => Math.floor(5 + l * 4 + l * l * 0.6);
function gainXp(v) {
  P.xp += v;
  while (P.xp >= P.xpNext) { P.xp -= P.xpNext; P.level++; ITM.onLevel(); ABL.earnEcos(DATA.habilidades.ecos.nivel); P.xpNext = xpFor(P.level); if (G.state === 'play') openLevelUp(false); else G.pendingLevels++; }
}
function hurtPlayer(d, src = 'hit') {
  if (G.state !== 'play') return;
  if (src === 'hit' && (P.iframe > 0 || P.dashT > 0)) return;
  if (src === 'hit' && ITM.blockHit()) { P.iframe = 0.4; return; }
  d = ITM.taken(ARS.mitigate(d, src));
  if (d <= 0) { if (src === 'hit') P.iframe = 0.4; return; }
  P.hp -= d; G.hurt = Math.min(1, G.hurt + 0.6); G.dmgTaken[src] = (G.dmgTaken[src] || 0) + d;
  dmgNum(P.x, 2.2, P.z, '-' + Math.round(d), src === 'corr' ? 'corr' : 'hurt');
  if (src === 'hit') { P.iframe = 0.7 * (1 + ARS.gs('iframes')); G.shake = Math.max(G.shake, 0.35); sfx('hurt'); } else sfx('corr');
  if (P.hp <= 0 && ITM.cheatDeath()) return;
  if (P.hp <= 0 && DIOS.cheatDeath()) return;
  if (P.hp <= 0) { P.hp = 0; gameOver('player'); return; }
  if (src === 'hit') { ITM.onHurt(d); MUN.onHurt(); }
}
function hurtCore(c, d, src = 'swarm') {
  if (c.main) G.coreDmg[src] = (G.coreDmg[src] || 0) + d;
  c.hp -= d; c.hurtT = 0.4;
  if (c.hp <= 0) {
    c.hp = 0;
    if (c.main) { gameOver('core'); return; }
    // an outpost falls: the swarm takes it back and a nest grows from its ruins
    emit(c.x, 1.5, c.z, 50, [0x5cf2c8, 0x8c4dff, 0xd02a55], { speed: 7, up: 8, life: 1, size: 0.25 });
    ring(c.x, c.z, 6, 0xd02a55, 0.6);
    const h = hexes[c.hex]; removeCore(c);
    if (h && !cores.some((o) => o.hex === h.idx)) setHexState(h, WILD);
    const n = spawnNest(c.x, c.z, false);
    n.hp = n.maxHp * 0.7; n.guardT = 0;
    for (let k = 0; k < 3 + Math.floor(G.wave / 2); k++) { const a = (k * TAU) / 4; spawnEnemy(pickType(false, n.tier), c.x + Math.cos(a) * 2.5, c.z + Math.sin(a) * 2.5, { mode: 'guard', nest: n, home: [c.x, c.z], delay: 0.5 + k * 0.1 }); }
    snapTerritory('Baliza perdida');
    banner('El enjambre ha tomado una baliza', 'Ahora es un nido: destrúyelo y recuperarás la baliza', false, 2.6); sfx('lost'); G.shake = 0.6;
  }
}

/* ---------------- regions ---------------- */
function setHexState(h, st) {
  h.state = st; G.lineFlash = 1; refreshPassable(); refreshFlow(); colorHexLines();
  for (const i of h.tiles) writeTile(i);
}
function nearestCore(x, z) { let best = null, bd = Infinity; for (const c of cores) { const d = Math.hypot(c.x - x, c.z - z) - c.r; if (d < bd) { bd = d; best = c; } } return best; }

/* ---------------- enemies (Factorio-like swarm) ---------------- */
const EDEF = {
  crawler: { hp: 16, spd: 3.6, r: 0.42, dmg: 6, core: 2, xp: 1, color: 0x3b1f4a },
  spitter: { hp: 26, spd: 2.7, r: 0.48, dmg: 8, core: 3, xp: 2, color: 0x2e2a52 },
  brute: { hp: 120, spd: 1.75, r: 0.95, dmg: 18, core: 8, xp: 6, color: 0x2a1a33 },
};
const enemyPool = { crawler: [], spitter: [], brute: [] };
const eyeMat = basic(0xff2a4a);
const geoCache = {
  crawlerBody: new THREE.IcosahedronGeometry(0.45, 0), leg: new THREE.BoxGeometry(0.07, 0.07, 0.55), eye: new THREE.BoxGeometry(0.09, 0.07, 0.05),
  spitterBody: new THREE.OctahedronGeometry(0.5, 0), sac: new THREE.IcosahedronGeometry(0.3, 0), bruteBody: new THREE.DodecahedronGeometry(0.95, 0), arm: new THREE.BoxGeometry(0.3, 0.9, 0.3),
};
/* bestiario: especies nuevas, sus ataques y los afijos de élite (js/bestiario.js + data/enemigos.json) */
const BEST = createBestiary({ THREE, scene, P, G, enemies: () => enemies, cores: () => cores, buildings: () => buildings, spawnEnemy: (t, x, z, o) => spawnEnemy(t, x, z, o),
  hurtPlayer: (d, src) => hurtPlayer(d, src), hurtCore: (c, d) => hurtCore(c, d), damageBuilding: (b, d) => damageBuilding(b, d), emit, ring, dmgNum, sfx, toast: (t) => toast(t),
  walkable: (x, z) => walkable(x, z), pushPlayer: (dx, dz) => pushPlayer(dx, dz), shadowAll, spikeGeo, spikeMat });
Object.assign(EDEF, BEST.edefs()); for (const k in EDEF) enemyPool[k] ||= [];
window.BEST = BEST;
function buildEnemy(type) {
  if (BEST.isSpecies(type)) return BEST.build(type);
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const mat = new THREE.MeshLambertMaterial({ color: EDEF[type].color, flatShading: true, emissive: 0x000000 });
  const legs = [];
  if (type === 'crawler') {
    const b = new THREE.Mesh(geoCache.crawlerBody, mat); b.scale.set(1, 0.65, 1.25); b.position.y = 0.42; body.add(b);
    for (let k = 0; k < 4; k++) { const l = new THREE.Mesh(geoCache.leg, mat); l.position.set(k < 2 ? -0.38 : 0.38, 0.22, k % 2 ? -0.2 : 0.2); l.rotation.y = Math.PI / 2; body.add(l); legs.push(l); }
    const s = new THREE.Mesh(spikeGeo, spikeMat); s.scale.set(0.8, 0.5, 0.8); s.position.set(0, 0.6, -0.1); s.rotation.x = -0.5; body.add(s);
    const e1 = new THREE.Mesh(geoCache.eye, eyeMat); e1.position.set(-0.13, 0.5, 0.52); const e2 = e1.clone(); e2.position.x = 0.13; body.add(e1, e2);
  } else if (type === 'spitter') {
    const b = new THREE.Mesh(geoCache.spitterBody, mat); b.scale.set(0.9, 1.3, 0.9); b.position.y = 0.95; body.add(b);
    const sac = new THREE.Mesh(geoCache.sac, basic(0xb44cff)); sac.position.set(0, 1.35, -0.15); body.add(sac); legs.push(sac);
    const e1 = new THREE.Mesh(geoCache.eye, eyeMat); e1.position.set(0, 1.05, 0.42); body.add(e1);
    for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(geoCache.leg, mat); t.rotation.x = Math.PI / 2; t.position.set(Math.cos(k * 2.1) * 0.25, 0.3, Math.sin(k * 2.1) * 0.25); body.add(t); legs.push(t); }
  } else {
    const b = new THREE.Mesh(geoCache.bruteBody, mat); b.scale.set(1.05, 0.95, 0.9); b.position.y = 1.05; body.add(b);
    for (let k = 0; k < 2; k++) { const a = new THREE.Mesh(geoCache.arm, mat); a.position.set(k ? 1.0 : -1.0, 0.75, 0.2); body.add(a); legs.push(a); }
    for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(spikeGeo, spikeMat); s.scale.set(1.4, 0.9, 1.4); s.position.set(rand(-0.5, 0.5), 1.7, rand(-0.6, 0)); s.rotation.set(-0.4, 0, rand(-0.4, 0.4)); body.add(s); }
    const e1 = new THREE.Mesh(geoCache.eye, eyeMat); e1.scale.setScalar(1.6); e1.position.set(-0.25, 1.25, 0.85); const e2 = e1.clone(); e2.position.x = 0.25; body.add(e1, e2);
  }
  shadowAll(g);
  return { g, body, mat, legs };
}
function pickType(boss, tier = 1) { // tier = tamaño del nido + 1 (data/evolucion.json → nidos.tamanos[].tipos)
  const sp = BEST.pick(tier); if (sp) return sp; // especies nuevas según data/enemigos.json → mezcla
  const T = EV.nidos.tamanos[Math.max(0, Math.min(EV.nidos.tamanos.length - 1, tier - 1))].tipos, ks = Object.keys(T);
  let r = rand(ks.reduce((a, k) => a + T[k], 0)); for (const k of ks) { r -= T[k]; if (r <= 0) return k; } return 'crawler';
}
/* modes: guard (garrison) · gather (forming a raid) · attack (marching on a core) · aggro (hunting the guardian) · expand (founding a nest)
   actions (e.act), always telegraphed: wind → lunge (crawler) or charge (brute) → stun (brute that missed) */
function spawnEnemy(type, x, z, o = {}) {
  if (enemies.length >= MAX_ENEMIES) return null;
  if (!walkable(x, z) && o.home) { x = o.home[0]; z = o.home[1]; }
  const d = EDEF[type], EE = EV.enemigos, ev = G.evo || 0;
  const rank = o.rank || (o.nest?.def && Math.random() < o.nest.def.elite ? 'elite' : null), R = rank ? EE[rank] : null;
  const m = enemyPool[type].pop() || buildEnemy(type);
  m.g.visible = true; m.g.position.set(x, 0, z); m.g.scale.setScalar(0.05); scene.add(m.g);
  if (R) m.mat.color.setHex(rank === 'jefe' ? 0x6a2a10 : 0x5a4a18);
  const hpm = (1 + ev * EE.vidaPorEvolucion) * (R ? R.vida : 1), dm = (1 + ev * EE.danioPorEvolucion) * (R ? R.danio : 1);
  const e = { type, m, x, z, vx: 0, vz: 0, kx: 0, kz: 0, r: d.r * (R ? R.escala : 1), sc: R ? R.escala : 1, rank, glow: rank === 'jefe' ? 0x803010 : rank ? 0x5a4000 : 0, hp: d.hp * hpm, maxHp: d.hp * hpm, spd: d.spd * (1 + ev * EE.velocidadPorEvolucion) * rand(0.9, 1.1), dmg: d.dmg * dm, coreDmg: d.core * dm, xp: d.xp * (R ? R.xp : 1), flash: 0, atk: rand(1), shoot: rand(1, 2.5), orbHit: 0, ph: rand(TAU), rot: 0,
    spawnT: o.delay ?? 0.35, spawnMax: o.delay ?? 0.35, mode: o.mode || 'attack', back: o.mode || 'attack', nest: o.nest || null, group: o.group || null, raid: o.raid || null, target: o.target || null, party: o.party || null, dest: o.dest || null,
    gx: x, gz: z, wanderT: 0, dead: false, slot: rand(-1, 1), cd: rand(1, 3), act: null, actT: 0, ax: 0, az: 0, tele: null, strafe: Math.random() < 0.5 ? -1 : 1, strafeT: rand(1, 2.5), helpT: 0 };
  if (e.mode === 'guard' && e.nest) e.nest.guards++;
  enemies.push(e);
  BEST.onSpawn(e, o);
  emit(x, 0.4, z, 6, [0x8c4dff, 0x2a1233], { speed: 2, up: 3, life: 0.5 });
  return e;
}
function killEnemy(e, idx, drop = true) {
  e.dead = true;
  if (e.tele) { scene.remove(e.tele); e.tele = null; }
  BEST.onDeath(e, drop);
  if (e.nest && (e.mode === 'guard' || e.back === 'guard')) e.nest.guards = Math.max(0, e.nest.guards - 1);
  emit(e.x, 0.6, e.z, e.type === 'brute' ? 22 : 10, [0x8c4dff, 0xd02a55, 0x1a0a22], { speed: e.type === 'brute' ? 6 : 4, up: 5, life: 0.7, size: e.type === 'brute' ? 0.3 : 0.18 });
  if (drop) { dropGem(e.x, e.z, e.xp); if (Math.random() < 0.025) dropGem(e.x + 0.4, e.z, 0, 'heart'); if (Math.random() < (e.rank ? EV.enemigos[e.rank].cofre : CH.CF.fuentes.elite[e.type] || 0) * (1 + ARS.gs('cofreElite'))) { MUN.dropChest(e.x - 0.4, e.z, 'elite', 'Botín de élite'); ring(e.x, e.z, 2, 0xffd36a, 0.6); dmgNum(e.x, 2.4, e.z, '¡Cofre!', 'ess'); } }
  scene.remove(e.m.g); e.m.g.visible = false; e.m.mat.emissive.setHex(0); if (e.rank) e.m.mat.color.setHex(EDEF[e.type].color); e.m.body.scale.set(1, 1, 1); e.m.body.rotation.y = 0; enemyPool[e.type].push(e.m);
  enemies[idx] = enemies[enemies.length - 1]; enemies.pop();
  if (drop) { G.kills++; sfx('kill'); onKillStreak(); ARS.onKill(e); ABL.onKill(); ITM.onKill(e); MUN.onKill(e); DIOS.onKill(e); ANT.onKill(e); if (e.rank) ABL.earnEcos(DATA.habilidades.ecos[e.rank] || 0, true); }
}
function alertPack(e) { // a hurt unit calls the ones around it onto the guardian
  if (G.time < e.helpT) return; e.helpT = G.time + 1;
  for (const o of enemies) {
    if (o === e || o.mode === 'aggro' || o.act) continue;
    if (Math.abs(o.x - e.x) < 7 && Math.abs(o.z - e.z) < 7) { o.back = o.mode; o.mode = 'aggro'; }
  }
}
function damageEnemy(e, dmg, kx = 0, kz = 0, crit = false) {
  if (e.bs || e.shHp > 0 || e.hidden) { dmg = BEST.onDamage(e, dmg); if (dmg <= 0) return; }
  const stunned = e.act === 'stun';
  if (stunned) dmg *= 1.5; // a brute that missed its charge is wide open
  e.hp -= dmg; e.flash = 0.12;
  if (e.act !== 'charge') { e.kx += kx; e.kz += kz; }
  if (e.mode === 'guard' || e.mode === 'gather' || e.mode === 'expand') { e.back = e.mode; e.mode = 'aggro'; }
  alertPack(e);
  dmgNum(e.x, 1.6 + e.r, e.z, Math.round(dmg), crit || stunned ? 'big' : '');
  sfx('hit');
}
function rollDmg(base) { const crit = Math.random() < 0.08, d = base * P.dmgMul * (crit ? 2 : 1) * rand(0.92, 1.08); return [d, crit]; }

/* ---------------- nests ---------------- */
const nestMats = { mound: lam(0x2a1236), chunk: lam(0x3a1a48), sac: basic(0xff2a55), sacBoss: basic(0xffa040), flash: basic(0xffffff) };
function buildNest(boss, s = boss ? 1.6 : 1) {
  const g = new THREE.Group();
  const mound = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25 * s, 0), nestMats.mound); mound.scale.y = 0.55; mound.position.y = 0.25 * s; g.add(mound);
  for (let k = 0; k < 7; k++) { const c = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.3, 0.55) * s, 0), nestMats.chunk); const a = (k * TAU) / 7 + rand(0.4); c.position.set(Math.cos(a) * 1.15 * s, 0.15, Math.sin(a) * 1.15 * s); c.rotation.set(rand(3), rand(3), 0); g.add(c); }
  for (let k = 0; k < 9; k++) { const sp = new THREE.Mesh(spikeGeo, spikeMat); const a = (k * TAU) / 9 + rand(0.3); sp.position.set(Math.cos(a) * 0.95 * s, 0.2, Math.sin(a) * 0.95 * s); sp.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); sp.scale.set(1.3 * s, rand(1.3, 2.3) * s, 1.3 * s); g.add(sp); }
  const sac = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55 * s, 1), boss ? nestMats.sacBoss : nestMats.sac); sac.position.y = 0.95 * s; g.add(sac);
  shadowAll(g); sac.castShadow = false;
  g.add(glowDisc(boss ? 0xffa040 : 0xff2a55, 5 * s, 0.22));
  const bar = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2.2 * s, 0.22), basic(0x0b0918, { depthTest: false, transparent: true }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(2.2 * s, 0.22), basic(boss ? 0xffb347 : 0xef4b5f, { depthTest: false, transparent: true }));
  fg.position.z = 0.01; bg.renderOrder = 10; fg.renderOrder = 11; bar.add(bg, fg); bar.position.y = 2.5 * s; g.add(bar);
  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9 * s, 1), new THREE.MeshBasicMaterial({ color: 0xff6a8a, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true }));
  shield.position.y = 0.6 * s; shield.visible = false; g.add(shield);
  return { g, sac, bar, fg, shield, w: 2.2 * s };
}
/** size: índice de data/evolucion.json → nidos.tamanos (0 pequeño … 3 colmena). true = colmena (compatibilidad). */
function spawnNest(x, z, size = 0) {
  if (size === true) size = EV.nidos.tamanos.length - 1; if (size === false) size = 0;
  const def = EV.nidos.tamanos[size], boss = !!def.jefe, sc = def.escala;
  const m = buildNest(boss, sc);
  m.g.position.set(x, 0, z); m.g.scale.setScalar(0.01); scene.add(m.g);
  const hp = def.vida * (1 + (G.evo || 0) * EV.nidos.vidaPorEvolucion);
  const n = { isNest: true, boss, def, size, sc, m, x, z, hex: hexAt(x, z), r: 1.3 * sc, hp, maxHp: hp, flash: 0, guards: 0, guardT: 1, raidT: rand(30, 40), alarm: 0, corrT: 0, grow: 0, age: 0, tier: size + 1, expandT: rand(45, 60), passive: inGrace() };
  if (def.jefe) n.bossPending = true;
  nests.push(n);
  corruptCircle(x, z, (boss ? 4.5 : 3.2) * TILE);
  emit(x, 0.5, z, 30, [0xff2a55, 0x8c4dff, 0x1a0a22], { speed: 6, up: 7, life: 0.9, size: 0.25 });
  G.nestsSpawned++;
  return n;
}
function damageNest(n, dmg, crit = false) {
  if (n.colo) return COL.damage(n, dmg, crit);
  if (n.shieldT > 0) dmg *= 0.3; // frenzy carapace
  n.hp -= dmg; n.flash = 0.12; n.alarm = 5;
  dmgNum(n.x, 2.6, n.z, Math.round(dmg), n.shieldT > 0 ? 'corr' : crit ? 'big' : '');
  sfx('hit');
  if (!n.frenzy && n.hp > 0 && n.hp < n.maxHp * 0.35) enterFrenzy(n);
}
/* frenzy: a badly hurt nest hardens its shell for a few seconds, spits out a brood, calls every
   unit nearby onto the guardian and starts pulsing shockwaves (each one announced by a red ring) */
function enterFrenzy(n) {
  n.frenzy = true; n.shieldT = 3.5; n.pulseT = 2.5; n.warned = false;
  banner('¡El nido entra en frenesí!', 'Su caparazón resiste unos segundos · esquiva las ondas', false, 2);
  sfx('horn'); sfx('boom'); G.shake = Math.max(G.shake, 0.5);
  ring(n.x, n.z, 9, 0xff2a55, 0.6); emit(n.x, 1, n.z, 30, [0xff2a55, 0xffb347, 0x8c4dff], { speed: 8, up: 7, life: 0.8, size: 0.24 });
  corruptCircle(n.x, n.z, 5 * TILE);
  const brood = 3 + Math.floor(G.wave / 2) + (n.boss ? 3 : 0);
  for (let k = 0; k < brood; k++) { const a = (k / brood) * TAU; spawnEnemy(pickType(n.boss, n.tier), n.x + Math.cos(a) * (n.r + 1.2), n.z + Math.sin(a) * (n.r + 1.2), { mode: 'aggro', nest: n, home: [n.x, n.z], delay: 0.2 + k * 0.08 }); }
  for (const e of enemies) if (e.mode !== 'aggro' && Math.hypot(e.x - n.x, e.z - n.z) < 28) { e.back = e.mode; e.mode = 'aggro'; }
}
/* a destroyed nest is gone for good: crystals, a burst of purity and one beacon (baliza) to place
   between hordes. The brood inside bursts out and goes for your cores. */
function destroyNest(n, idx) {
  const s = n.boss ? 1.6 : 1;
  emit(n.x, 1, n.z, n.boss ? 90 : 55, [0xff2a55, 0x8c4dff, 0xffb347, 0x1a0a22], { speed: 9, up: 9, life: 1.1, size: 0.3 });
  emit(n.x, 1, n.z, 30, [0x5cf2c8, 0xffffff], { speed: 7, up: 6, life: 1, size: 0.18, grav: 2 });
  ring(n.x, n.z, 7 * s, 0xffd36a, 0.7); ring(n.x, n.z, 4 * s, 0xff2a55, 0.4);
  for (let k = 0; k < (n.boss ? 10 : 5); k++) dropGem(n.x + rand(-1.5, 1.5), n.z + rand(-1.5, 1.5), n.boss ? 8 : 4, 'big');
  if (Math.random() < 0.5 || n.boss) dropGem(n.x, n.z + 1.5, 0, 'heart');
  scene.remove(n.m.g); nests.splice(idx, 1);
  // its guards and any group still forming go for your cores
  for (const e of enemies) if (e.nest === n) { e.nest = null; if (e.mode === 'guard' || e.mode === 'gather') e.mode = 'attack'; e.back = 'attack'; }
  purifyCircle(n.x, n.z, HEX_R * 0.8, 6);
  G.posts = (G.posts || 0) + 1;
  snapTerritory(n.boss ? 'Colmena Madre destruida' : 'Nido destruido');
  // retaliation: the brood hatches around the remains
  const brood = Math.min(30, Math.round((3 + G.wave * 1.5) * (0.6 + 0.4 * (n.sc || 1))));
  for (let k = 0; k < brood; k++) {
    const a = (k / brood) * TAU + rand(0.3), d = rand(4.5, 7);
    spawnEnemy(k % 4 === 3 && G.wave >= 2 ? 'spitter' : k % 7 === 6 && G.wave >= 3 ? 'brute' : 'crawler', n.x + Math.cos(a) * d, n.z + Math.sin(a) * d, { mode: 'attack', delay: 0.6 + k * 0.06, home: [n.x + Math.cos(a) * 3, n.z + Math.sin(a) * 3] });
  }
  ABL.earnEcos(n.boss ? DATA.habilidades.ecos.colmena : DATA.habilidades.ecos.nido, true); evoAdd(EV.evolucion.porNido); G.nestsKilled++; G.nestsKilled_wave++; G.shake = 0.7; G.flash = 0.5; sfx('nest'); sfx('horn');
  ANT.onNest(n);
  { const nc = n.boss ? CH.CF.fuentes.colmena + Math.round(ARS.gs('cofresColmena')) : CH.CF.fuentes.nido; if (nc > 0) MUN.dropChest(n.x, n.z, n.boss ? 'alfa' : 'normal', n.boss ? 'Colmena Madre' : 'Nido destruido', nc); MUN.onNest(n); }
  if (n.boss && Math.random() < CH.CF.corazonDemoniaco.colmena) { const r = unlockByItem(P.loadout, 'corazon_demoniaco'); if (r) { renderLoadout(); setTimeout(() => banner('Corazón demoníaco', r.texto, true, 2.4), 2700); } }
  banner(n.boss ? '¡Colmena Madre destruida!' : '¡Nido destruido!', `+1 baliza (tienes ${G.posts}) · colócala con B · sus crías contraatacan`, true, 2.6);
}
function nestsIn(h) { let k = 0; for (const n of nests) if (n.hex === h.idx) k++; return k; }
/* where nests grow: in the six regions around the home one, but on their outer side, never pressed
   against the life core (NEST_BAND, distance to it). Once those regions are yours they move out. */
const NEST_BAND = [17, 27];
function pickNestSpot(boss = false) {
  const open = (h) => h.state !== LOCKED;
  const base = hexes.filter((h) => h.ring >= 1 && MUN.allowed(h) && h.state !== CLAIMED && !cores.some((c) => c.hex === h.idx) && (h.state === WILD || h.nb.some((k) => open(hexes[k]))));
  const ang = (o) => Math.atan2(o.z - mainCore.z, o.x - mainCore.x);
  const distC = (x, z) => Math.hypot(x - mainCore.x, z - mainCore.z);
  for (const [lo, hi] of [NEST_BAND, [NEST_BAND[0], 36], [NEST_BAND[0], 48], [0, 999]]) {
    const cand = base.filter((h) => distC(h.x, h.z) - HEX_R * 0.9 <= hi);
    if (!cand.length) continue;
    const score = (h) => {
      let s = nests.length ? (0.9 * Math.min(...nests.map((n) => Math.abs(angDiff(ang(n), ang(h)))))) / Math.PI : 0.45; // a new side: attacks come from several directions
      if (h.nb.some((k) => cores.some((c) => !c.main && c.hex === k))) s += 0.5; // pressure on a beacon
      if (h.state === WILD) s += 0.25;
      if (Math.hypot(h.x - P.x, h.z - P.z) < 14) s -= 0.6; // not right on top of the guardian
      return s - 0.9 * nestsIn(h) - (distC(h.x, h.z) / 60) * 0.5 + rand(0, 0.45);
    };
    for (const h of cand) h._s = score(h);
    cand.sort((a, b) => b._s - a._s);
    for (const h of cand.slice(0, 4)) {
      const wasLocked = h.state === LOCKED;
      if (wasLocked) setHexState(h, WILD); // the blight tears the fog open
      for (let t = 0; t < 60; t++) {
        const a = rand(TAU), d = rand(0, HEX_R * 0.8), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d, dc = distC(x, z);
        if (dc < lo || dc > hi || hexAt(x, z) !== h.idx || !walkable(x, z) || Math.hypot(x - P.x, z - P.z) < 9) continue;
        if (nests.some((n) => Math.hypot(n.x - x, n.z - z) < 7) || cores.some((c) => Math.hypot(c.x - x, c.z - z) < 8)) continue;
        return [x, z];
      }
      if (wasLocked) setHexState(h, LOCKED);
    }
  }
  const pool = base.length ? base : hexes.filter((h) => h.ring >= 1 && !cores.some((c) => c.hex === h.idx));
  if (pool.length) { const h = pool[0]; if (h.state === LOCKED) setHexState(h, WILD); return [h.x, h.z]; }
  // the whole map is yours: the blight still breaks through, somewhere inside your territory away from the cores
  for (const h of shuffle(hexes.filter((x) => x.ring >= 1))) {
    for (let t = 0; t < 30; t++) {
      const a = rand(TAU), d = rand(0, HEX_R * 0.8), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
      if (walkable(x, z) && Math.hypot(x - P.x, z - P.z) > 9 && cores.every((c) => Math.hypot(c.x - x, c.z - z) > 7) && !tileB[tileAt(x, z)]) return [x, z];
    }
  }
  return null;
}
/* raids choose their target: the core that makes the most essence, the closest and the most damaged */
function pickRaidTarget(n) {
  let best = null, bs = -Infinity;
  for (const c of cores) {
    const d = Math.hypot(c.x - n.x, c.z - n.z);
    const s = (((c.main ? 1.8 : 1) * (0.6 + c.rate)) / (1 + d / 25)) * (1.6 - c.hp / c.maxHp) + rand(0, 0.25);
    if (s > bs) { bs = s; best = c; }
  }
  return best;
}
function startRaid(n, forced = null) {
  const target = forced || pickRaidTarget(n); if (!target) return;
  const dx = target.x - n.x, dz = target.z - n.z, d = Math.hypot(dx, dz) || 1;
  let rx = n.x + (dx / d) * (n.r + 3.2), rz = n.z + (dz / d) * (n.r + 3.2);
  if (!walkable(rx, rz)) { rx = n.x; rz = n.z; }
  const GR = OL.contaminacionNidos.grupo, CN = OL.contaminacionNidos;
  const size = Math.min(GR.maximo, Math.round((GR.base + G.wave * GR.porAmenaza + defensePower() * GR.porDefensa) * n.def.grupo * (1 + ARS.gs('enemigos'))));
  // con amenaza alta algunos grupos excavan bajo tu territorio y salen junto al núcleo de vida
  const burrow = G.wave >= CN.excavarDesdeAmenaza && Math.random() < Math.min(CN.excavarMax, CN.excavarProb * G.wave);
  const tgt = burrow ? mainCore : target;
  const g = { nest: n, x: rx, z: rz, t: 4, launched: false, target: tgt, burrow, cx: rx, cz: rz, n: 0, alive: size };
  groups.push(g);
  for (let k = 0; k < size; k++) spawnEnemy(pickType(n.boss, n.tier), n.x + rand(-1, 1), n.z + rand(-1, 1), { mode: 'gather', nest: n, group: g, raid: g, target: tgt, delay: 0.3 + k * 0.08, home: [n.x, n.z] });
  emit(n.x, 1, n.z, 14, [0xff2a55, 0x8c4dff], { speed: 4, up: 6, life: 0.7 });
}
function updateGroups(dt) {
  for (let k = groups.length - 1; k >= 0; k--) {
    const g = groups[k];
    if (!g.launched) {
      g.t -= dt;
      if (g.t <= 0) {
        g.launched = true;
        if (g.burrow) { startBurrow(g); continue; }
        for (const e of enemies) if (e.group === g) { if (e.mode === 'gather') e.mode = 'attack'; if (e.back === 'gather') e.back = 'attack'; e.group = null; }
        const where = !cores.includes(g.target) ? 'tus núcleos' : g.target.main ? 'el núcleo de vida' : 'una baliza';
        toast(`${G.firstRaid ? 'Un grupo de ataque marcha hacia' : '¡Primer ataque! Un grupo marcha hacia'} ${where}`); G.firstRaid = true; sfx('horn');
      }
    } else if (g.buried) updateBurrow(g, dt);
    else if (g.alive <= 0) groups.splice(k, 1);
  }
}
/* burrowing raid: the pack vanishes into the ground at its nest and, after a while, bursts out
   of a crack next to the life core. The crack shows up a few seconds before they surface. */
function burrowExit() {
  for (let t = 0; t < 40; t++) {
    const a = rand(TAU), d = rand(7, 11), x = mainCore.x + Math.cos(a) * d, z = mainCore.z + Math.sin(a) * d;
    if (walkable(x, z) && Math.hypot(x - P.x, z - P.z) > 3) return [x, z];
  }
  return [mainCore.x + 8, mainCore.z];
}
const crackMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
function startBurrow(g) {
  g.buried = []; [g.ex, g.ez] = burrowExit(); g.digT = 5 + Math.hypot(g.ex - g.x, g.ez - g.z) / 14;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i]; if (e.group !== g) continue;
    emit(e.x, 0.3, e.z, 6, [0x4a3a2c, 0x2a1e1c, 0x8c4dff], { speed: 2.5, up: 4, life: 0.6 });
    scene.remove(e.m.g); e.group = null; e.mode = e.back = 'attack'; e.target = mainCore; e.act = null;
    if (e.tele) { scene.remove(e.tele); e.tele = null; }
    enemies[i] = enemies[enemies.length - 1]; enemies.pop(); g.buried.push(e);
  }
  toast('¡Un grupo excava bajo tierra hacia el núcleo de vida!'); G.firstRaid = true; sfx('horn');
}
function updateBurrow(g, dt) {
  g.digT -= dt;
  if (g.digT < 3.2 && !g.crack) {
    // a fissure: jagged glowing cracks radiating from the spot, a thin ring at their reach and a soft glow
    const grp = new THREE.Group(), pts = [];
    for (let k = 0; k < 8; k++) {
      let a = (k / 8) * TAU + rand(-0.2, 0.2), x = 0, z = 0;
      for (let s = 0; s < 4; s++) { const r = (s + 1) * rand(0.6, 0.8); const nx = Math.cos(a) * r, nz = Math.sin(a) * r; pts.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(nx, 0, nz)); x = nx; z = nz; a += rand(-0.5, 0.5); }
    }
    grp.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffb347, transparent: true })));
    const rim = new THREE.Mesh(new THREE.RingGeometry(2.85, 3.05, 40), crackMat); rim.rotation.x = -Math.PI / 2; grp.add(rim);
    const glow = glowDisc(0xff8a30, 5, 0.45); glow.position.y = 0; grp.add(glow);
    grp.position.set(g.ex, 0.14, g.ez); scene.add(grp); g.crack = grp; sfx('boom');
  }
  if (g.crack) {
    g.crack.scale.setScalar(0.5 + (1 - Math.max(0, g.digT) / 3.2) * 0.6); crackMat.opacity = 0.35 + Math.abs(Math.sin(G.time * 10)) * 0.4;
    if (Math.random() < dt * 20) emit(g.ex + rand(-2, 2), 0.2, g.ez + rand(-2, 2), 1, [0x4a3a2c, 0x2a1e1c], { speed: 1, up: 3, life: 0.5 });
  }
  if (g.digT > 0) return;
  g.buried.forEach((e, i) => {
    const a = rand(TAU), d = rand(0, 2.5); let x = g.ex + Math.cos(a) * d, z = g.ez + Math.sin(a) * d;
    if (!walkable(x, z)) { x = g.ex; z = g.ez; }
    e.x = x; e.z = z; e.vx = e.vz = e.kx = e.kz = 0; e.spawnT = e.spawnMax = 0.3 + i * 0.04;
    e.m.g.position.set(x, 0, z); scene.add(e.m.g); enemies.push(e);
  });
  emit(g.ex, 0.5, g.ez, 40, [0x4a3a2c, 0x2a1e1c, 0xff2a55, 0x8c4dff], { speed: 7, up: 8, life: 0.9, size: 0.25 });
  ring(g.ex, g.ez, 5, 0xffb347, 0.5); sfx('boom'); if (Math.hypot(P.x - g.ex, P.z - g.ez) < 18) G.shake = Math.max(G.shake, 0.5);
  if (g.crack) { scene.remove(g.crack); g.crack = null; }
  g.buried = null; g.alive = 1;
}
/* spores: from horde 2 the blight also rains down inside your territory, near the life core */
let spores = [];
function dropSpores() {
  for (let t = 0; t < 40; t++) {
    const a = rand(TAU), d = rand(6, 13), x = mainCore.x + Math.cos(a) * d, z = mainCore.z + Math.sin(a) * d, i = tileAt(x, z);
    if (!canCorrupt(i)) continue;
    spores.push({ x, z, t: 1.8 }); ring(x, z, 3.2, 0x8c4dff, 1.6);
    toast('Esporas de la plaga caen cerca del núcleo de vida'); return;
  }
}
function updateSpores(dt) {
  for (let k = spores.length - 1; k >= 0; k--) {
    const sp = spores[k]; sp.t -= dt;
    if (Math.random() < 0.7) emit(sp.x + rand(-2, 2), 9, sp.z + rand(-2, 2), 2, [0x8c4dff, 0xd02a55, 0xc07bff], { speed: 0.3, up: 0, grav: 7, life: 1.3, size: 0.14 });
    if (sp.t <= 0) { corruptCircle(sp.x, sp.z, 2.4 * TILE); emit(sp.x, 0.3, sp.z, 18, [0x8c4dff, 0xd02a55], { speed: 4, up: 3, life: 0.6 }); sfx('corr'); spores.splice(k, 1); }
  }
}
/* expansion: an old nest sends a party to found a colony in a neighbouring region; kill it on the way */
function startExpansion(n) {
  const h0 = hexes[n.hex]; if (!h0) return;
  const cand = h0.nb.map((k) => hexes[k]).filter((h) => h.ring >= 1 && MUN.allowed(h) && Math.hypot(h.x - mainCore.x, h.z - mainCore.z) - HEX_R * 0.9 <= NEST_BAND[1] + 12 && h.state !== CLAIMED && !cores.some((c) => c.hex === h.idx) && nestsIn(h) === 0 && !parties.some((p) => p.hex === h.idx));
  if (!cand.length) return;
  const toCore = (h) => { const c = nearestCore(h.x, h.z); return c ? Math.hypot(c.x - h.x, c.z - h.z) : 0; };
  cand.sort((a, b) => toCore(a) - toCore(b)); // they creep toward your cores
  const h = Math.random() < 0.7 ? cand[0] : cand[randi(cand.length)];
  if (h.state === LOCKED) setHexState(h, WILD);
  const a = rand(TAU), d = rand(0, HEX_R * 0.35); let x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
  if (!walkable(x, z)) { x = h.x; z = h.z; }
  const p = { x, z, hex: h.idx, t: 24 };
  parties.push(p);
  const size = 3 + Math.floor(G.wave / 2);
  for (let k = 0; k < size; k++) spawnEnemy(k % 3 === 2 && G.wave >= 2 ? 'spitter' : 'crawler', n.x + rand(-1, 1), n.z + rand(-1, 1), { mode: 'expand', party: p, dest: [x, z], delay: 0.3 + k * 0.1, home: [n.x, n.z] });
  toast('¡El enjambre se expande! Caza al grupo antes de que funde un nido'); sfx('horn');
}
function updateParties(dt) {
  for (let k = parties.length - 1; k >= 0; k--) {
    const p = parties[k]; p.t -= dt;
    let alive = 0, arrived = false;
    for (const e of enemies) if (e.party === p) { alive++; if (Math.hypot(e.x - p.x, e.z - p.z) < 2) arrived = true; }
    if (!alive) { parties.splice(k, 1); toast('Has detenido una expansión del enjambre'); continue; }
    if (arrived || p.t <= 0) {
      parties.splice(k, 1);
      const n = spawnNest(p.x, p.z, false);
      for (const e of enemies) if (e.party === p) { e.party = null; e.dest = null; e.nest = n; e.mode = 'guard'; e.back = 'guard'; n.guards++; }
      banner('Ha brotado un nido nuevo', 'El enjambre ha fundado una colonia', false, 1.8);
    }
  }
}
function updateNests(dt) {
  const pollution = 1 + 0.1 * (cores.length - 1);
  for (let k = nests.length - 1; k >= 0; k--) {
    const n = nests[k], s = n.sc || 1;
    n.grow = Math.min(1, n.grow + dt * 2); n.m.g.scale.setScalar(easeBack(n.grow));
    n.m.sac.scale.setScalar((n.frenzy ? 1.25 : 1) + Math.sin(G.time * (n.frenzy ? 14 : n.boss ? 5 : 4) + k) * (n.frenzy ? 0.22 : 0.12));
    n.flash = Math.max(0, n.flash - dt); n.alarm = Math.max(0, n.alarm - dt);
    n.m.sac.material = n.flash > 0 ? nestMats.flash : n.frenzy || n.boss || n.tier >= 3 ? nestMats.sacBoss : nestMats.sac;
    n.m.fg.scale.x = Math.max(0.001, n.hp / n.maxHp); n.m.fg.position.x = (-(1 - n.m.fg.scale.x) * n.m.w) / 2;
    n.m.bar.quaternion.copy(camera.quaternion);
    if (n.hp <= 0) { destroyNest(n, k); continue; }
    if (G.phase !== 'invasion') continue;
    if (n.frenzy) {
      n.shieldT = Math.max(0, n.shieldT - dt);
      n.m.shield.visible = n.shieldT > 0;
      if (n.shieldT > 0) { n.m.shield.rotation.y += dt * 2; n.m.shield.material.opacity = 0.2 + Math.abs(Math.sin(G.time * 8)) * 0.25; }
      n.pulseT -= dt;
      if (n.pulseT < 0.9 && !n.warned) { n.warned = true; ring(n.x, n.z, 7.5, 0xff2a55, 0.9); }
      if (n.pulseT <= 0) {
        n.pulseT = 4; n.warned = false;
        ring(n.x, n.z, 7.5, 0xffffff, 0.3); emit(n.x, 0.5, n.z, 26, [0xff2a55, 0x8c4dff], { speed: 14, up: 1.5, life: 0.45, grav: 0 });
        const d = Math.hypot(P.x - n.x, P.z - n.z);
        if (d < 7.5 && P.dashT <= 0) { hurtPlayer(8 + G.wave * 2); pushPlayer(((P.x - n.x) / (d || 1)) * 2.5, ((P.z - n.z) / (d || 1)) * 2.5); }
        sfx('boom');
      }
    }
    // fase 4: el tamaño lo decide la evolución al nacer (data/evolucion.json); la colmena trae a su jefe
    n.age += dt;
    if (n.bossPending && n.grow >= 1) { n.bossPending = false; const a = rand(TAU); spawnEnemy('brute', n.x + Math.cos(a) * (n.r + 1.5), n.z + Math.sin(a) * (n.r + 1.5), { mode: 'guard', nest: n, home: [n.x, n.z], rank: 'jefe' }); }
    n.corrT -= dt;
    if (n.corrT <= 0) { n.corrT = 0.3 / n.tier / (n.frenzy ? 2 : 1); const a = rand(TAU), d = rand(1, 4.5 * s); corrupt(tileAt(n.x + Math.cos(a) * d * TILE, n.z + Math.sin(a) * d * TILE)); }
    const cap = Math.min(16, n.def.guardias + Math.floor(G.wave / 4) + (n.frenzy ? 3 : 0));
    n.guardT -= dt;
    if (n.guardT <= 0 && n.guards < cap) { n.guardT = n.frenzy ? 1.6 : 3.2; const a = rand(TAU); spawnEnemy(pickType(n.boss, n.tier), n.x + Math.cos(a) * (n.r + 1), n.z + Math.sin(a) * (n.r + 1), { mode: 'guard', nest: n, home: [n.x, n.z] }); }
    if (n.passive) { if (inGrace()) continue; n.passive = false; }
    // fase 5: el nido acumula la contaminación que le llega y, al pasar su umbral, ataca la fuente
    const CN = OL.contaminacionNidos; let got = 0, src = null, best = 0;
    const add = (o, rate) => { const d = Math.hypot(o.x - n.x, o.z - n.z), f = rate * Math.max(0, 1 - d / CN.alcance); got += f; if (f > best) { best = f; src = o; } };
    for (const c of cores) add(c, c.main ? EV.contaminacion.nucleo : EV.contaminacion.baliza);
    for (const b of buildings) { const r = EV.contaminacion[b.type] || 0; if (r) add(b, r); }
    n.poll = (n.poll || 0) + got * dt; n.pollSrc = src; n.umbral = CN.umbralBase * (1 + CN.porTamano * n.size);
    if (n.poll >= n.umbral) { n.poll -= n.umbral; startRaid(n, src && (cores.includes(src) ? src : nearestCore(src.x, src.z))); }
    n.expandT -= dt;
    if (n.expandT <= 0) { n.expandT = rand(45, 60); if (n.age > 35 && nests.length + parties.length < nestCap()) startExpansion(n); }
  }
}

/* ---------------- pickups ---------------- */
const gemGeo = new THREE.OctahedronGeometry(0.17, 0), gemBigGeo = new THREE.OctahedronGeometry(0.3, 0), heartGeo = new THREE.IcosahedronGeometry(0.25, 0);
const gemMats = { small: basic(0x5cf2c8), big: basic(0xffb347), heart: basic(0xff4b6b), chest: basic(0xffd36a) }, chestGeo = new THREE.BoxGeometry(0.6, 0.45, 0.42);
function dropGem(x, z, v, kind = 'small') {
  if (gems.length > 350 && kind !== 'chest') { const g = gems[randi(gems.length)]; if (g.kind !== 'chest') g.v += v; return; }
  const m = new THREE.Mesh(kind === 'big' ? gemBigGeo : kind === 'heart' ? heartGeo : kind === 'chest' ? chestGeo : gemGeo, gemMats[kind]);
  m.position.set(x, 0.4, z); scene.add(m);
  gems.push({ m, x, z, v, kind, mag: false, sp: 0, t: rand(TAU), vy: 3, y: 0.4 });
}
function updateGems(dt) {
  const pr = P.pickup * (1 + ARS.gs('recogida'));
  for (let k = gems.length - 1; k >= 0; k--) {
    const g = gems[k]; g.t += dt;
    if (g.vy !== 0) { g.y += g.vy * dt; g.vy -= 12 * dt; if (g.y <= 0.4) { g.y = 0.4; g.vy = 0; } }
    const dx = P.x - g.x, dz = P.z - g.z, d = Math.hypot(dx, dz);
    if (!g.mag && (d < pr || G.phase === 'purging' || G.phase === 'calm')) g.mag = true;
    if (g.mag) { g.sp = Math.min(26, g.sp + 30 * dt); g.x += (dx / (d || 1)) * g.sp * dt; g.z += (dz / (d || 1)) * g.sp * dt; }
    if (d < 0.6) {
      if (g.kind === 'chest') CH.give(1, 'Botín de élite');
      else if (g.kind === 'heart') { const h = Math.round(ITM.heal(18)); dmgNum(P.x, 2.2, P.z, '+' + h, 'heal'); }
      else gainXp(g.v * (1 + ARS.gs('experiencia')));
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
  for (const e of enemies) { if (e.hidden) continue; const d = Math.hypot(e.x - x, e.z - z); if (d < maxR) list.push([d, e]); }
  for (const n of nests) { const d = Math.hypot(n.x - x, n.z - z) - n.r * 0.5; if (d < maxR) list.push([preferNest ? d - 100 : d, n]); }
  for (const n of COL.targets()) { const d = Math.hypot(n.x - x, n.z - z) - n.r * 0.5; if (d < maxR) list.push([d, n]); }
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
      // when a nest is in range, every other volley (or the last orb of each volley) goes for it
      const nest = nearestTargets(P.x, P.z, 13, 1, true)[0];
      if (nest && nest.isNest && !ts.includes(nest)) { P.boltAlt = !P.boltAlt; if (st.n > 1 || P.boltAlt || !ts.length) { if (ts.length >= st.n) ts.pop(); ts.push(nest); } }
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
      for (let k = enemies.length - 1; k >= 0; k--) { const e = enemies[k], d = Math.hypot(e.x - P.x, e.z - P.z); if (d < r + e.r) { const [dm, c] = rollDmg(st.dmg); damageEnemy(e, dm, ((e.x - P.x) / (d || 1)) * 5, ((e.z - P.z) / (d || 1)) * 5, c); } }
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
        const t = ts[k % ts.length], ex = t.x + (k >= ts.length ? rand(-2, 2) : 0), ez = t.z + (k >= ts.length ? rand(-2, 2) : 0);
        const m = new THREE.Mesh(shellGeo, shellMat); scene.add(m);
        shells.push({ m, sx: P.x, sz: P.z, ex, ez, t: 0, dur: 0.8, dmg: st.dmg, r: st.r * P.area });
      }
      sfx('shoot'); P.wt[id] = st.cd * P.cdMul;
    }
  }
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
function explode(x, z, r, dmg, color = [0xff9a3a, 0xffd36a, 0x3a1a10], raw = false) {
  const roll = (v) => (raw ? [v, false] : rollDmg(v));
  ring(x, z, r, 0xffa040, 0.35); emit(x, 0.5, z, 22, color, { speed: r * 3, up: 6, life: 0.6, size: 0.22 });
  for (let k = enemies.length - 1; k >= 0; k--) { const e = enemies[k], d = Math.hypot(e.x - x, e.z - z); if (d < r + e.r) { const [dm, c] = roll(dmg); damageEnemy(e, dm, ((e.x - x) / (d || 1)) * 6, ((e.z - z) / (d || 1)) * 6, c); } }
  if (!raw) for (const n of nests) if (Math.hypot(n.x - x, n.z - z) < r + n.r) { const [dm, c] = roll(dmg); damageNest(n, dm, c); }
  purifyCircle(x, z, r * 0.9, 3); G.shake = Math.max(G.shake, 0.25); sfx('boom');
}
function updateProjectiles(dt) {
  for (let k = bolts.length - 1; k >= 0; k--) {
    const b = bolts[k]; b.life -= dt; b.x += b.vx * dt; b.z += b.vz * dt; b.m.position.set(b.x, 1.1, b.z); b.m.rotation.y += dt * 12;
    let dead = b.life <= 0;
    if (!dead) {
      for (const e of enemies) { if (b.hit.has(e)) continue; if (Math.hypot(e.x - b.x, e.z - b.z) < e.r + 0.28) { const [dm, c] = b.raw ? [b.dmg, false] : rollDmg(b.dmg); damageEnemy(e, dm, b.vx * 0.12, b.vz * 0.12, c); b.hit.add(e); if (b.p-- <= 0) { dead = true; break; } } }
      if (!dead && !b.raw) for (const n of nests) if (Math.hypot(n.x - b.x, n.z - b.z) < n.r + 0.2) { const [dm, c] = rollDmg(b.dmg); damageNest(n, dm, c); dead = true; break; }
      if (dead) emit(b.x, 1.1, b.z, 4, [0x9ffcff, 0xffffff], { speed: 2.5, up: 2, life: 0.25, size: 0.12 });
    }
    if (dead) { scene.remove(b.m); bolts[k] = bolts[bolts.length - 1]; bolts.pop(); }
  }
  for (let k = shells.length - 1; k >= 0; k--) {
    const s = shells[k]; s.t += dt / s.dur; const t = Math.min(1, s.t);
    s.m.position.set(lerp(s.sx, s.ex, t), 1 + 4 * 3 * t * (1 - t), lerp(s.sz, s.ez, t)); s.m.rotation.x += dt * 8;
    if (Math.random() < 0.5) emit(s.m.position.x, s.m.position.y, s.m.position.z, 1, [0xff9a3a, 0x555566], { speed: 0.3, up: 0.3, life: 0.35, grav: -1, size: 0.12 });
    if (t >= 1) { explode(s.ex, s.ez, s.r, s.dmg, undefined, s.raw); scene.remove(s.m); shells.splice(k, 1); }
  }
  for (let k = ebullets.length - 1; k >= 0; k--) {
    const b = ebullets[k]; b.life -= dt; b.x += b.vx * dt; b.z += b.vz * dt; b.m.position.set(b.x, 1.1, b.z);
    let dead = b.life <= 0;
    if (!dead && Math.hypot(P.x - b.x, P.z - b.z) < 0.6) { hurtPlayer(b.dmg); dead = true; }
    if (!dead) for (const c of cores) if (Math.hypot(c.x - b.x, c.z - b.z) < c.r + 0.3) { hurtCore(c, b.dmg); dead = true; break; }
    if (dead) { emit(b.x, 1.1, b.z, 5, [0xc04cff, 0x2a1233], { speed: 2, up: 2, life: 0.3 }); scene.remove(b.m); ebullets[k] = ebullets[ebullets.length - 1]; ebullets.pop(); }
  }
}

/* =====================================================================
   DEFENSES — built between hordes with essence, Clash of Clans style:
   a build phase with a visible grid, square footprints that snap to it,
   a green/red ghost, drag to move, walls that join up, tap to upgrade/sell
   ===================================================================== */
const DEF = {
  tower: { name: 'Torre de Cristal', icon: 'tower', size: 2, cost: [50, 75, 115], hp: [130, 180, 240], range: [8, 9, 10], dmg: [10, 14, 19], rate: [0.8, 0.7, 0.6],
    desc: 'Dispara rayos de cristal al enemigo o nido más cercano.' },
  mortar: { name: 'Mortero de Raíz', icon: 'mortar', size: 2, cost: [90, 135, 200], hp: [150, 210, 280], range: [12, 13, 14], minR: 3, dmg: [26, 36, 50], rate: [3.2, 2.9, 2.6], splash: [2.2, 2.5, 2.8],
    desc: 'Lanza bombas lentas con daño en área a los grupos. No puede disparar de cerca.' },
  beacon: { name: 'Faro Purificador', icon: 'beacon', size: 2, cost: [70, 105, 155], hp: [110, 150, 200], range: [5, 6, 7], rate: [3, 2.7, 2.4], slow: [0.35, 0.42, 0.5],
    desc: 'Limpia la corrupción a su alrededor y ralentiza al enjambre.' },
  wall: { name: 'Muro de Zarzas', icon: 'wall', size: 1, cost: [3, 8, 14], hp: [160, 270, 420],
    desc: 'Bloquea el paso: el enjambre lo rodea o lo rompe, y se pincha al golpearlo.' },
  trap: { name: 'Trampa de Espinas', icon: 'trap', size: 1, cost: [30, 45, 70], dmg: [40, 60, 85], range: [1.6, 1.8, 2], rate: [4, 3.5, 3],
    desc: 'Escondida en el suelo: estalla cuando pasa el enjambre y se rearma sola.' },
};
{ const X = DATA.economia.extractor; DEF.extractor = { name: X.nombre, icon: 'extractor', size: 2, cost: X.coste, hp: X.vida, ritmo: X.ritmo, desc: 'Saca esencia de una veta de savia de tu territorio hasta agotarla. Varios en la misma región rinden menos.' }; }
{ const X = DATA.bombas.escudo; DEF.escudo = { name: X.nombre, icon: 'escudo', size: 2, cost: X.coste, hp: X.vida, range: X.radio, desc: X.desc }; }
const DEF_KEYS = Object.keys(DEF);
const MAX_BLV = 3;
const solid = new Uint8Array(NT);          // tiles a building blocks (everything but traps)
const tileB = new Array(NT).fill(null);    // which building sits on each tile
let buildings = [];
/* ---------- vetas de savia (fase 6): el recurso del mapa, limitado por región ---------- */
let veins = [];
const veinGeo = new THREE.OctahedronGeometry(0.45, 0), veinMat = lam(0xffb347), veinDry = lam(0x4a3a2c);
function seedVeins() {
  for (const v of veins) scene.remove(v.g); veins = [];
  const V = DATA.economia.vetas;
  for (const h of hexes) {
    const n = h.ring === 0 ? 1 : V.porRegion[0] + randi(V.porRegion[1] - V.porRegion[0] + 1);
    for (let k = 0; k < n; k++) for (let t = 0; t < 30; t++) {
      const i = h.tiles[randi(h.tiles.length)], x = tx(i), z = tz(i);
      if (BIO.near[i] || BIO.water[i]) continue;
      if (Math.hypot(x - h.x, z - h.z) > HEX_R * 0.7 || (h.ring === 0 && Math.hypot(x - h.x, z - h.z) < 6.5) || veins.some((o) => Math.hypot(o.x - x, o.z - z) < 6)) continue;
      const g = new THREE.Group();
      for (let c = 0; c < 4; c++) { const m = new THREE.Mesh(veinGeo, veinMat); m.position.set(rand(-0.6, 0.6), 0.3, rand(-0.6, 0.6)); m.scale.set(rand(0.6, 1), rand(1, 1.8), rand(0.6, 1)); m.rotation.set(rand(-0.3, 0.3), rand(TAU), rand(-0.3, 0.3)); g.add(m); }
      g.add(glowDisc(0xffb347, 3.2, 0.28)); g.position.set(x, 0, z); scene.add(g); shadowAll(g);
      const amt = rand(V.cantidad[0], V.cantidad[1]) + V.porAnillo * Math.max(0, h.ring - 1);
      veins.push({ x, z, hex: h.idx, left: amt, max: amt, g }); break;
    }
  }
}
function veinLook(v) { v.g.traverse((m) => { if (m.isMesh && m.geometry === veinGeo) m.material = veinDry; }); v.g.children.forEach((m) => { if (!m.isMesh || m.geometry !== veinGeo) m.visible = false; }); }
function veinNear(x, z) { let best = null, bd = DATA.economia.extractor.radioVeta; for (const v of veins) { const d = Math.hypot(v.x - x, v.z - z); if (v.left > 0 && d < bd && !buildings.some((b) => b.vein === v)) { bd = d; best = v; } } return best; }
/* mantenimiento del territorio, ayuda al último y panel de economía */
function repairCost(b) { return Math.max(1, Math.ceil(ECO.E.reparacion.factor * b.invested * (1 - b.hp / b.maxHp) * (1 - Math.min(0.24, ARS.gs('descuentoReparar'))))); }
function updateEconomy(dt) {
  const up = ECO.upkeepPerMin(claimedRegions()) / 60 * dt;
  if (up > 0) { const paid = Math.min(up, Math.max(0, G.essence)); ECO.spend(P, 'mantenimiento', paid); if (paid < up && !G.broke) { G.broke = true; banner('Sin esencia', 'No llegas al mantenimiento: tus torres se quedan sin energía', false, 2.4); } else if (paid >= up) G.broke = false; }
  P.suerteAyuda = underdogNow().suerte;
  G.econT = (G.econT || 0) - dt; if (G.econT <= 0) { G.econT = 0.5; renderEconPanel(); }
}
function renderEconPanel() {
  const el = $('econ-panel'); if (!el || el.hidden) return;
  const m = ECO.perMinute(P), f = (v) => Math.round(v).toLocaleString('es'), reg = claimedRegions(), ud = underdogNow();
  const rows = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div><span>${econName(k)}</span><b>${f(v)}</b></div>`).join('') || '<div><span>—</span><b>0</b></div>';
  const ex = buildings.filter((b) => b.type === 'extractor');
  el.innerHTML = `<h4>Economía · Vela <small>por minuto (últimos ${ECO.E.panel.ventana} s)</small></h4>
    <div class="ec-cols"><section><h5>Ingresos <b class="up">+${f(m.inTotal)}</b></h5>${rows(m.in)}</section><section><h5>Gastos <b class="down">−${f(m.outTotal)}</b></h5>${rows(m.out)}</section></div>
    <div class="ec-net">Neto <b class="${m.net >= 0 ? 'up' : 'down'}">${m.net >= 0 ? '+' : '−'}${f(Math.abs(m.net))} /min</b> · Esencia ${f(G.essence)}</div>
    <div class="ec-foot">Territorio ${reg} regiones · mantenimiento ${f(ECO.upkeepPerMin(reg))}/min (${ECO.E.mantenimiento.base} × ${Math.max(0, reg - ECO.E.mantenimiento.gratis)}^${ECO.E.mantenimiento.exponente})<br>Extractores ${ex.length} · vetas con savia ${veins.filter((v) => v.left > 0).length}/${veins.length} · ayuda al último ${ud.activo ? 'activa' : 'inactiva (solo)'}</div>`;
}

const B = { placing: null, ghost: null, fp: null, reason: '', sel: null, selRing: null, zoom: 1.7, zoomNow: 1, yaw: 0, yawNow: 0, rotDrag: false, camX: 0, camZ: 0, mx: -1, my: -1, down: false, drag: null, dragMoved: false, grid: null, paintLast: -1 };

/* ---------- models (low poly, with a dirt pad under each like a CoC building plot) ---------- */
const defMats = { amber: basic(0xffb347), stone: lam(0x4a4b5e), dark: lam(0x2c2d3c), wood: lam(0x4a3426), thorn: lam(0x3f7a38), iron: lam(0x3a3a48), pad: lam(0x3a3024) };
const LV_COL = [[0x7dfff0, 0x20c0a0], [0xa8d8ff, 0x3a7ae0], [0xffd36a, 0xc08020]];
function buildDefenseMesh(type) {
  const d = DEF[type], g = new THREE.Group(), S = d.size * TILE;
  let head = null, cm = null, spikes = null, arms = null;
  if (type !== 'trap') { const pad = new THREE.Mesh(new THREE.BoxGeometry(S * 0.98, 0.1, S * 0.98), defMats.pad); pad.position.y = 0.05; g.add(pad); }
  if (type === 'tower' || type === 'beacon' || type === 'mortar') cm = new THREE.MeshLambertMaterial({ color: LV_COL[0][0], emissive: LV_COL[0][1], flatShading: true });
  if (type === 'tower') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.6, 6), defMats.stone); base.position.y = 0.4;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 1.5, 6), defMats.dark); shaft.position.y = 1.4;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.7, 0.28, 6), defMats.stone); top.position.y = 2.25;
    head = new THREE.Group(); head.position.y = 2.75;
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), cm); cr.scale.y = 1.5;
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.95), defMats.iron); barrel.position.set(0, -0.1, 0.45);
    head.add(cr, barrel); g.add(base, shaft, top, head);
  } else if (type === 'mortar') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 2.1), defMats.stone); base.position.y = 0.45;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.45, 8), defMats.dark); rim.position.y = 1.0;
    head = new THREE.Group(); head.position.y = 1.25;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 1.3, 8), defMats.iron); barrel.rotation.x = 0.75; barrel.position.set(0, 0.35, 0.25);
    const ember = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), cm); ember.position.set(0, 0.8, 0.7);
    head.add(barrel, ember); g.add(base, rim, head);
  } else if (type === 'beacon') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.2, 0.5, 8), defMats.stone); base.position.y = 0.35;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.6, 6), defMats.dark); pillar.position.y = 1.85;
    for (let k = 0; k < 4; k++) { const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.08), defMats.iron); const a = (k * TAU) / 4; rib.position.set(Math.cos(a) * 0.32, 3.35, Math.sin(a) * 0.32); g.add(rib); }
    head = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), cm); head.position.y = 3.35; head.scale.y = 1.4;
    g.add(base, pillar, head, glowDisc(0x7dfff0, 5, 0.3));
  } else if (type === 'wall') {
    // a CoC-style wall: a post, plus arms that appear toward neighbouring walls so they read as one wall
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.15, 0.62), defMats.wood); post.position.y = 0.6; post.userData.w = true; g.add(post);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.72), defMats.stone); cap.position.y = 1.22; g.add(cap);
    arms = [];
    for (let k = 0; k < 4; k++) {
      const arm = new THREE.Group(), dx = [1, 0, -1, 0][k], dz = [0, 1, 0, -1][k];
      const slab = new THREE.Mesh(new THREE.BoxGeometry(dx ? TILE / 2 : 0.5, 0.85, dz ? TILE / 2 : 0.5), defMats.wood);
      slab.position.set((dx * TILE) / 4, 0.45, (dz * TILE) / 4); slab.userData.w = true; arm.add(slab);
      const th = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 4), defMats.thorn); th.position.set((dx * TILE) / 4, 1.05, (dz * TILE) / 4); th.rotation.z = dx * 0.5; th.rotation.x = -dz * 0.5; arm.add(th);
      arm.visible = false; g.add(arm); arms.push(arm);
    }
    for (let k = 0; k < 3; k++) { const th = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 4), defMats.thorn); th.position.set(rand(-0.2, 0.2), 1.45, rand(-0.2, 0.2)); th.rotation.set(rand(-0.4, 0.4), 0, rand(-0.4, 0.4)); g.add(th); }
  } else if (type === 'escudo') { // escudo antimisiles: base blindada, mástil y un plato de radar que gira
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.2, 0.7, 8), defMats.stone); base.position.y = 0.4;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.2, 6), defMats.iron); mast.position.y = 1.8;
    head = new THREE.Group(); head.position.y = 3.0;
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 8, 0, Math.PI * 2, 0, Math.PI / 3), defMats.iron); dish.rotation.x = Math.PI * 0.6; head.add(dish);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: 0x7ffcff })); tip.position.set(0, 0.35, 0.5); head.add(tip);
    g.add(base, mast, head, glowDisc(0x7ffcff, 4, 0.18));
  } else if (type === 'extractor') { // una bomba de savia: base, torre y un cristal ámbar que gira mientras extrae
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 2.0), defMats.stone); base.position.y = 0.3;
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 1.2, 8), defMats.iron); tank.position.set(-0.45, 1.1, 0.35);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.9, 0.25), defMats.dark); frame.position.set(0.45, 1.5, -0.3);
    head = new THREE.Group(); head.position.set(0.45, 2.5, -0.3);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), defMats.amber); gem.scale.y = 1.4; head.add(gem);
    g.add(base, tank, frame, head);
  } else { // trap: a plate with spikes that stay sunk until something steps on it
    const plate = new THREE.Mesh(new THREE.BoxGeometry(TILE * 0.85, 0.08, TILE * 0.85), defMats.iron); plate.position.y = 0.05; g.add(plate);
    spikes = new THREE.Group(); spikes.position.y = 0.05;
    for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.6, 4), defMats.iron); sp.position.set(k === 4 ? 0 : (k % 2 ? 0.3 : -0.3), 0.3, k === 4 ? 0 : (k < 2 ? 0.3 : -0.3)); spikes.add(sp); }
    spikes.scale.y = 0.2; g.add(spikes);
  }
  shadowAll(g);
  let bar = null, fg = null; const w = Math.max(1.4, S * 0.8);
  if (type !== 'trap') {
    bar = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.18), basic(0x0b0918, { depthTest: false, transparent: true }));
    fg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.18), basic(0x5cf2c8, { depthTest: false, transparent: true }));
    fg.position.z = 0.01; bg.renderOrder = 10; fg.renderOrder = 11; bar.add(bg, fg); bar.position.y = type === 'wall' ? 1.9 : type === 'beacon' ? 4.2 : 3.4; bar.visible = false; g.add(bar);
  }
  return { g, head, cm, spikes, arms, bar, fg, w };
}
function setLevelLook(b) {
  const p = b.parts, c = LV_COL[b.lvl - 1];
  if (p.cm) { p.cm.color.setHex(c[0]); p.cm.emissive.setHex(c[1]); }
  p.g.scale.setScalar(1 + 0.05 * (b.lvl - 1));
  if (b.type === 'wall') p.g.traverse((m) => { if (m.isMesh && m.userData.w) m.material = [defMats.wood, defMats.stone, defMats.iron][b.lvl - 1]; });
}
function updateWallArms() {
  for (const b of buildings) if (b.type === 'wall') {
    const i = b.tiles[0], gx = i % GRID, gz = (i / GRID) | 0;
    [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dz], k) => { const nx = gx + dx, nz = gz + dz; const n = nx >= 0 && nz >= 0 && nx < GRID && nz < GRID ? tileB[nz * GRID + nx] : null; b.parts.arms[k].visible = !!n && n.type === 'wall'; });
  }
}

/* ---------- footprint + rules ---------- */
function footprint(wx, wz, size) {
  const gx = Math.round(wx / TILE + GRID / 2 - size / 2), gz = Math.round(wz / TILE + GRID / 2 - size / 2), tiles = [];
  for (let dz = 0; dz < size; dz++) for (let dx = 0; dx < size; dx++) { const x = gx + dx, z = gz + dz; tiles.push(x < 0 || z < 0 || x >= GRID || z >= GRID ? -1 : z * GRID + x); }
  return { tiles, x: (gx + size / 2 - GRID / 2) * TILE, z: (gz + size / 2 - GRID / 2) * TILE, size };
}
/* how much you may build grows with your territory, like the limits per town hall in Clash of Clans */
function defLimit(type) {
  const r = hexes.filter((h) => h.state === CLAIMED).length - 1;
  return { tower: 2 + r, mortar: 1 + Math.floor(r / 2), beacon: 1 + Math.floor(r / 2), wall: 64 + 16 * r, trap: 3 + r, extractor: ECO.E.extractor.limiteBase + ECO.E.extractor.limitePorRegion * r, escudo: DATA.bombas.escudo.limite + Math.floor(r / DATA.bombas.escudo.limitePorRegiones) }[type];
}
const defCount = (type) => buildings.filter((b) => b.type === type).length;
/* beacons (balizas): one charge per destroyed nest, placed between hordes in a region next to your
   territory, one per region. Each one claims its region, earns essence and opens the fog around it,
   but it is one more thing to defend — and each structure costs more than the last one. */
const POST = { name: 'Baliza', icon: 'bond', hp: 300, rate: 0.75, desc: 'Reclama la región donde la pongas: genera esencia, abre las regiones vecinas y sube el límite de defensas. Si el enjambre la destruye, se convierte en un nido.' };
const SHOP_KEYS = ['post', ...DEF_KEYS];
const PRICE_GROW = { tower: 0.3, mortar: 0.35, beacon: 0.3, wall: 0.02, trap: 0.2, extractor: 0.25, escudo: 0.6 };
const postPrice = () => 40 + 30 * (cores.length - 1);
function priceOf(type) { return type === 'post' ? postPrice() : Math.round(DEF[type].cost[0] * (1 + PRICE_GROW[type] * defCount(type))); }
function postReason(x, z) {
  const i = tileAt(x, z); if (i < 0 || !inMap[i]) return 'Fuera del páramo';
  const h = hexes[hexOf[i]];
  if (h.state === CLAIMED) return 'Esta región ya es tuya: una baliza por región';
  if (!MUN.allowed(h)) return 'Más allá del velo: se abrirá al superar la próxima gran oleada';
  if (h.state === LOCKED || !h.nb.some((k) => hexes[k].state === CLAIMED)) return 'Solo en regiones junto a tu territorio';
  if (nests.some((n) => n.hex === h.idx)) return 'Hay un nido en esta región';
  if (Math.hypot(x - h.x, z - h.z) > HEX_R * 0.62) return 'Acércala al centro de la región';
  let busy = false; forTilesInCircle(x, z, (OUT_PLAZA + 0.6) * TILE, (t) => { if (t >= 0 && tileB[t]) busy = true; });
  if (busy) return 'Hay una defensa en medio';
  for (const c of staticColliders) if (Math.hypot(c.x - x, c.z - z) < c.r + 2) return 'Ese espacio ya está ocupado';
  if (!G.posts) return 'No te quedan balizas: destruye nidos';
  if (G.essence < postPrice()) return 'Te falta esencia';
  return '';
}
function placePost(x, z) {
  const h = hexes[hexAt(x, z)], cost = postPrice();
  ECO.spend(P, 'construir', cost); G.posts--;
  purifyCircle(x, z, HEX_R * 0.6, 6);
  setHexState(h, CLAIMED);
  let opened = 0; for (const k of h.nb) if (hexes[k].state === LOCKED) { setHexState(hexes[k], WILD); opened++; }
  const c = addCore(x, z, false); c.born = 1;
  ring(x, z, 7, 0x5cf2c8, 0.7); emit(x, 1, z, 40, [0x5cf2c8, 0xffffff, 0xffd36a], { speed: 7, up: 7, life: 1, size: 0.2 });
  sfx('nest'); G.flash = 0.3; G.shake = 0.3;
  snapTerritory('Baliza colocada'); buildGrid();
  toast(`Región reclamada${opened ? ` · ${opened} ${opened === 1 ? 'región nueva' : 'regiones nuevas'} a la vista` : ''}`);
}
function makePostGhost() {
  const g = new THREE.Group(), m = buildCoreMesh(false);
  m.g.traverse((o) => { if (o.isMesh) { o.material = ghostOk; o.castShadow = false; } });
  const pad = new THREE.Mesh(new THREE.CircleGeometry(OUT_PLAZA * TILE + 0.5, 28), padOk); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.14;
  g.add(m.g, pad); g.userData = { model: m.g, pad }; scene.add(g); return g;
}
const atLimit = (type) => defCount(type) >= defLimit(type);
function defensePower() { let p = 0; for (const b of buildings) if (b.type === 'tower' || b.type === 'mortar') p += b.lvl * (b.type === 'mortar' ? 1.5 : 1); else if (b.type === 'beacon') p += 0.5 * b.lvl; return p; }
function placeReason(fp, ignore = null) {
  for (const i of fp.tiles) {
    if (i < 0 || !inMap[i] || hexes[hexOf[i]].state !== CLAIMED) return 'Solo puedes construir en tus regiones';
    if (plaza[i]) return 'Demasiado cerca de un núcleo';
    if (tileB[i] && tileB[i] !== ignore) return 'Ese espacio ya está ocupado';
    if (cv[i] > 0.3) return 'Hay corrupción: púrgala antes';
  }
  if (fp.tiles.includes(tileAt(P.x, P.z))) return 'Vela está en medio';
  for (const c of staticColliders) if (Math.hypot(c.x - fp.x, c.z - fp.z) < c.r + fp.size * TILE * 0.5) return 'Ese espacio ya está ocupado';
  return '';
}

/* ---------- build / move / upgrade / sell ---------- */
function occupy(b, on) {
  for (const i of b.tiles) { tileB[i] = on ? b : null; if (b.type !== 'trap') solid[i] = on ? 1 : 0; }
  if (b.type !== 'trap') { refreshPassable(); refreshFlow(); }
  updateWallArms();
}
function placeBuilding(type, fp, paid = DEF[type].cost[0]) {
  const d = DEF[type], parts = buildDefenseMesh(type);
  parts.g.position.set(fp.x, 0, fp.z); scene.add(parts.g);
  const b = { type, lvl: 1, x: fp.x, z: fp.z, tiles: fp.tiles, size: d.size, rad: d.size * TILE * 0.5, hp: d.hp ? d.hp[0] : 1, maxHp: d.hp ? d.hp[0] : 1, cd: rand(0.5), parts, invested: paid, armed: true, popT: 0, hurtT: 0, born: 0 };
  if (type === 'extractor') b.vein = veinNear(fp.x, fp.z);
  buildings.push(b); G.built = (G.built || 0) + 1; occupy(b, true); setLevelLook(b);
  emit(fp.x, 0.4, fp.z, 12, [0x8a6a4a, 0x5cf2c8], { speed: 3, up: 3, life: 0.5 }); sfx('coin');
  return b;
}
function removeBuilding(b) { scene.remove(b.parts.g); occupy(b, false); buildings.splice(buildings.indexOf(b), 1); if (B.sel === b) selectBuilding(null); }
function damageBuilding(b, d) {
  b.hp -= d; b.hurtT = 0.25;
  if (b.hp <= 0) {
    emit(b.x, 0.8, b.z, b.size * 14, [0x4a4b5e, 0x3a3024, 0x7dfff0], { speed: 5, up: 5, life: 0.8, size: 0.22 });
    sfx('boom'); removeBuilding(b);
    if (b.type !== 'wall') toast(`El enjambre ha destruido una ${DEF[b.type].name.toLowerCase()}`);
  }
}
function upgradeBuilding(b) {
  const cost = DEF[b.type].cost[b.lvl];
  if (b.lvl >= MAX_BLV || G.essence < cost) return;
  ECO.spend(P, 'mejorar', cost); b.invested += cost; b.lvl++;
  if (DEF[b.type].hp) { b.maxHp = Math.round(DEF[b.type].hp[b.lvl - 1] * (b.type === 'wall' ? 1 + ARS.gs('vidaMuros') : 1)); b.hp = b.maxHp; }
  setLevelLook(b); ring(b.x, b.z, b.rad + 1.2, 0xffd36a, 0.5); emit(b.x, 1.5, b.z, 16, [0xffd36a, 0xffffff], { speed: 3, up: 5, life: 0.7 }); sfx('level');
  selectBuilding(b); renderShop();
}
function sellBuilding(b) {
  const refund = Math.floor(b.invested * 0.6);
  ECO.earn(P, 'ventas', refund); dmgNum(b.x, 2, b.z, '+' + refund, 'ess'); sfx('coin'); removeBuilding(b); renderShop();
}

/* ---------- ghosts, grid, selection ---------- */
const ghostOk = new THREE.MeshBasicMaterial({ color: 0x7dfff0, transparent: true, opacity: 0.55, depthWrite: false });
const ghostBad = new THREE.MeshBasicMaterial({ color: 0xff4060, transparent: true, opacity: 0.55, depthWrite: false });
const padOk = new THREE.MeshBasicMaterial({ color: 0x5cf2c8, transparent: true, opacity: 0.35, depthWrite: false });
const padBad = new THREE.MeshBasicMaterial({ color: 0xff2a4a, transparent: true, opacity: 0.4, depthWrite: false });
const rangeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
function rangeRing(r) { const m = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.1, r - 0.1), r, 56), rangeMat); m.rotation.x = -Math.PI / 2; m.position.y = 0.16; return m; }
function makeGhost(type, lvl = 1) {
  const d = DEF[type], g = new THREE.Group(), model = buildDefenseMesh(type);
  model.g.traverse((m) => { if (m.isMesh) { m.material = ghostOk; m.castShadow = false; } });
  if (model.bar) model.bar.visible = false;
  if (model.arms) model.arms.forEach((a) => (a.visible = false));
  if (model.spikes) model.spikes.scale.y = 1;
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(d.size * TILE, d.size * TILE), padOk); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.14;
  g.add(model.g, pad);
  if (d.range) { const rr = rangeRing(d.range[lvl - 1]); g.add(rr); if (d.minR) g.add(rangeRing(d.minR)); }
  g.userData = { model: model.g, pad };
  scene.add(g); return g;
}
function tintGhost(g, ok) { g.userData.model.traverse((m) => { if (m.isMesh) m.material = ok ? ghostOk : ghostBad; }); g.userData.pad.material = ok ? padOk : padBad; }
function buildGrid() { // faint tile grid over the land you can build on, only shown in the build phase
  if (B.grid) { scene.remove(B.grid); B.grid.geometry.dispose(); }
  const pts = [];
  for (let i = 0; i < NT; i++) {
    if (!inMap[i] || hexes[hexOf[i]].state !== CLAIMED || plaza[i]) continue;
    const x0 = tx(i) - TILE / 2, z0 = tz(i) - TILE / 2, x1 = x0 + TILE, z1 = z0 + TILE;
    pts.push(x0, 0.12, z0, x1, 0.12, z0, x0, 0.12, z0, x0, 0.12, z1);
    const gx = i % GRID, gz = (i / GRID) | 0;
    const e = gx + 1 < GRID ? i + 1 : -1, s = gz + 1 < GRID ? i + GRID : -1;
    if (e < 0 || !inMap[e] || hexes[hexOf[e]].state !== CLAIMED || plaza[e]) pts.push(x1, 0.12, z0, x1, 0.12, z1);
    if (s < 0 || !inMap[s] || hexes[hexOf[s]].state !== CLAIMED || plaza[s]) pts.push(x0, 0.12, z1, x1, 0.12, z1);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  B.grid = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xd8f8ff, transparent: true, opacity: 0.16, depthWrite: false }));
  scene.add(B.grid);
}
function cancelPlace() {
  if (B.ghost) { scene.remove(B.ghost); B.ghost = null; }
  if (B.drag) { B.drag.parts.g.visible = true; B.drag = null; }
  B.placing = null; B.fp = null; $('build-tip').hidden = true; renderShop();
}
function startPlace(type) {
  if (!inBuild()) return;
  const nope = () => { sfx('hurt'); const c = $('shop-' + type); c?.classList.remove('nope'); void c?.offsetWidth; c?.classList.add('nope'); };
  if (type === 'post') {
    if (!G.posts) { toast('No te quedan balizas: cada nido que destruyas te da una'); nope(); return; }
    if (G.essence < postPrice()) { toast(`Te falta esencia: la baliza cuesta ${postPrice()}`); nope(); return; }
    cancelPlace(); selectBuilding(null); B.placing = 'post'; B.ghost = makePostGhost(); renderShop(); return;
  }
  const cost = priceOf(type);
  if (atLimit(type)) { toast(`Límite de ${DEF[type].name.toLowerCase()}: ${defLimit(type)}. Coloca balizas para reclamar más regiones.`); sfx('hurt'); return; }
  if (G.essence < cost) { toast(`Te falta esencia: ${DEF[type].name} cuesta ${cost}`); sfx('hurt'); const c = $('shop-' + type); c?.classList.remove('nope'); void c?.offsetWidth; c?.classList.add('nope'); return; }
  cancelPlace(); selectBuilding(null);
  B.placing = type; B.ghost = makeGhost(type); renderShop();
}
function selectBuilding(b) {
  B.sel = b;
  if (B.selRing) { scene.remove(B.selRing); B.selRing = null; }
  const panel = $('build-info');
  document.body.classList.toggle('selecting', !!b);
  if (!b) { panel.hidden = true; return; }
  const d = DEF[b.type], l = b.lvl, nx = Math.min(MAX_BLV, l + 1), maxed = l >= MAX_BLV;
  if (d.range) { B.selRing = rangeRing(d.range[l - 1]); B.selRing.position.set(b.x, 0.16, b.z); scene.add(B.selRing); }
  const row = (label, arr, fmt = (v) => v) => arr ? `<div class="bi-row"><span>${label}</span><b>${fmt(arr[l - 1])}${maxed ? '' : ` <em>→ ${fmt(arr[nx - 1])}</em>`}</b></div>` : '';
  const upCost = maxed ? 0 : d.cost[l], refund = Math.floor(b.invested * 0.6);
  panel.innerHTML = `<div class="bi-head"><div class="bi-ico"><img src="${iconURL(d.icon)}" alt=""></div><div><h3>${d.name}</h3><span class="bi-lv">Nivel ${l} de ${MAX_BLV}</span></div><button class="bi-x" type="button" id="bi-close" aria-label="Cerrar">×</button></div>
    <p class="bi-desc">${d.desc}</p>
    ${d.hp ? `<div class="bi-row"><span>Vida</span><b>${Math.ceil(b.hp)} / ${b.maxHp}${maxed ? '' : ` <em>→ ${d.hp[nx - 1]}</em>`}</b></div>` : ''}
    ${b.type === 'extractor' ? `<div class="bi-row"><span>Produce</span><b>${(extractorRate(b) * 60).toFixed(0)} /min</b></div><div class="bi-row"><span>Veta</span><b>${b.vein ? Math.ceil(b.vein.left) : 0}</b></div>` : ''}${row('Daño', d.dmg)}${row('Alcance', d.range)}${row('Cadencia', d.rate, (v) => v.toFixed(1) + ' s')}${row('Ralentiza', d.slow, (v) => Math.round(v * 100) + '%')}
    <div class="bi-btns">
      <button class="bbtn up" type="button" id="bi-up" ${maxed || G.essence < upCost ? 'disabled' : ''}>${maxed ? 'Nivel máximo' : `Mejorar <span class="ess"><img src="${iconURL('essence')}" alt="">${upCost}</span>`}</button>
      ${b.hp < b.maxHp ? `<button class="bbtn up" type="button" id="bi-fix" ${G.essence < repairCost(b) ? 'disabled' : ''}>Reparar <span class="ess"><img src="${iconURL('essence')}" alt="">${repairCost(b)}</span></button>` : ''}
      <button class="bbtn sell" type="button" id="bi-sell">Vender <span class="ess"><img src="${iconURL('essence')}" alt="">+${refund}</span></button>
    </div>
    <p class="bi-hint">Arrastra el edificio para moverlo</p>`;
  panel.hidden = false;
  $('bi-close').onclick = () => selectBuilding(null);
  $('bi-up').onclick = () => upgradeBuilding(b);
  $('bi-sell').onclick = () => sellBuilding(b);
  if ($('bi-fix')) $('bi-fix').onclick = () => { if (ECO.trySpend(P, 'reparar', repairCost(b))) { b.hp = b.maxHp; sfx('coin'); selectBuilding(b); } };
}
const shopDrag = { on: false, x: 0, s: 0, moved: false };
function shopMore(k) {
  if (k === 'post') {
    const n = cores.length - 1, price = postPrice();
    return `<span class="sc-more"><span><span class="sc-tag">Una por región · 1 por nido destruido</span><span class="sc-desc">${POST.desc}</span>
    <span class="sc-tab two"><span>Esencia</span><b class="c">+${String(POST.rate).replace('.', ',')}/s</b><span>Vida</span><b>${POST.hp}</b><span>Coste ahora</span><b class="c">${price}</b><span>La siguiente</span><b class="c">${price + 30}</b></span>
    <span class="sc-lim${G.posts ? '' : ' full'}">${G.posts ? `Tienes ${G.posts} para colocar · ${n} ${n === 1 ? 'colocada' : 'colocadas'}` : 'Destruye nidos para conseguir balizas'}</span></span></span>`;
  }
  const d = DEF[k], num = (v) => String(v).replace('.', ',');
  const cost = [priceOf(k), d.cost[1], d.cost[2]];
  const rows = [['Coste', cost, (v) => v, 'c'], ['Vida', d.hp, num], ['Daño', d.dmg, num], ['Alcance', d.range, num], ['Área', d.splash, num], ['Cadencia', d.rate, (v) => num(v.toFixed(1)) + ' s'], ['Ralentiza', d.slow, (v) => Math.round(v * 100) + '%']].filter((r) => r[1]);
  const owned = defCount(k), lim = defLimit(k), full = owned >= lim;
  return `<span class="sc-more"><span><span class="sc-tag">Tamaño ${d.size}×${d.size} · cada una cuesta más</span><span class="sc-desc">${d.desc}</span>
    <span class="sc-tab"><span></span><em>Nueva</em><em>Nv 2</em><em>Nv 3</em>${rows.map(([l, a, f, c]) => `<span>${l}</span>${a.map((v) => `<b class="${c || ''}">${f(v)}</b>`).join('')}`).join('')}</span>
    <span class="sc-lim${full ? ' full' : ''}">${full ? 'Límite alcanzado: coloca balizas' : `Puedes construir ${lim - owned} más · la siguiente costará ${Math.round(d.cost[0] * (1 + PRICE_GROW[k] * (owned + 1)))}`}</span></span></span>`;
}
function renderShop() {
  const shop = $('shop'); if (!shop) return;
  shop.parentElement.parentElement.style.setProperty('--n', SHOP_KEYS.length);
  shop.innerHTML = SHOP_KEYS.map((k, n) => {
    const post = k === 'post', d = post ? POST : DEF[k], cost = priceOf(k);
    const owned = post ? 0 : defCount(k), lim = post ? 0 : defLimit(k), full = post ? !G.posts : owned >= lim, poor = G.essence < cost || full;
    return `<button class="scard${post ? ' post' : ''}${B.placing === k ? ' on' : ''}${poor ? ' poor' : ''}" type="button" id="shop-${k}" data-b="${k}">
      <span class="sc-key">${n + 1}</span><span class="sc-own${full ? ' full' : ''}">${post ? '×' + (G.posts || 0) : `${owned}/${lim}`}</span>
      <span class="sc-art"><img src="${iconURL(d.icon)}" alt="" draggable="false"></span>
      <span class="sc-name">${d.name}</span>${shopMore(k)}
      <span class="sc-cost"><img src="${iconURL('essence')}" alt="" draggable="false">${cost}</span></button>`;
  }).join('');
  shop.querySelectorAll('[data-b]').forEach((c) => c.addEventListener('click', () => { if (shopDrag.moved) return; B.placing === c.dataset.b ? cancelPlace() : startPlace(c.dataset.b); }));
  const on = shop.querySelector('.scard.on'); if (on) shopReveal(on);
  syncShopArrows();
  $('build-ess').textContent = Math.floor(G.essence).toLocaleString('es');
}
function shopReveal(el) {
  const s = $('shop'), l = el.offsetLeft, r = l + el.offsetWidth;
  if (l < s.scrollLeft) s.scrollTo({ left: l, behavior: 'smooth' });
  else if (r > s.scrollLeft + s.clientWidth) s.scrollTo({ left: r - s.clientWidth, behavior: 'smooth' });
}
function syncShopArrows() {
  const s = $('shop'); $('shop-prev').disabled = s.scrollLeft <= 2; $('shop-next').disabled = s.scrollLeft + s.clientWidth >= s.scrollWidth - 2;
  if (!s.querySelector('.scard:hover')) $('shop-wrap').classList.toggle('fits', $('shop-prev').disabled && $('shop-next').disabled);
}
function shopStep(dir) { const s = $('shop'), c = s.querySelector('.scard'); s.scrollBy({ left: dir * (c ? c.offsetWidth + 8 : 120), behavior: 'smooth' }); }
$('shop-prev').addEventListener('click', () => shopStep(-1));
$('shop-next').addEventListener('click', () => shopStep(1));
$('shop').addEventListener('scroll', syncShopArrows);
addEventListener('resize', () => { if (!$('build-ui').hidden) syncShopArrows(); });
$('shop').addEventListener('transitionend', syncShopArrows);
$('shop').addEventListener('wheel', (e) => { if ($('shop').scrollWidth <= $('shop').clientWidth + 2) return; e.preventDefault(); $('shop').scrollBy({ left: e.deltaY + e.deltaX, behavior: 'smooth' }); }, { passive: false });
$('shop').addEventListener('pointerdown', (e) => { if (e.button !== 0) return; Object.assign(shopDrag, { on: true, x: e.clientX, s: $('shop').scrollLeft, moved: false }); });
addEventListener('pointermove', (e) => {
  if (!shopDrag.on) return; const dx = e.clientX - shopDrag.x;
  if (!shopDrag.moved && Math.abs(dx) > 6) { shopDrag.moved = true; $('shop').classList.add('dragging'); }
  if (shopDrag.moved) $('shop').scrollLeft = shopDrag.s - dx;
});
addEventListener('pointerup', () => { if (!shopDrag.on) return; shopDrag.on = false; $('shop').classList.remove('dragging'); setTimeout(() => (shopDrag.moved = false), 0); });

/* ---------- build phase ---------- */
/** Modo construcción: la fase inicial o B durante la partida (fase 4). */
const inBuild = () => G.phase === 'build' || G.building;
function enterBuild() {
  G.phase = 'build'; B.camX = P.x; B.camZ = P.z;
  for (const b of buildings) { b.hp = b.maxHp; b.armed = true; } // everything is repaired between hordes
  document.body.classList.add('building'); $('build-ui').hidden = false; $('calm-timer').hidden = true;
  $('btn-wave').innerHTML = '¡Empezar!<kbd>Enter</kbd>';
  $('build-title').textContent = 'Prepara tu base';
  $('build-sub').textContent = `El mundo está quieto hasta que empieces. Después tendrás ${Math.round(EV.gracia.duracion / 60)} minutos de calma antes de que los nidos ataquen.`;
  buildGrid(); renderShop(); selectBuilding(null); drawMinimap(); updateBuildSide(); requestAnimationFrame(() => { $('shop').scrollLeft = 0; syncShopArrows(); });
}
function exitBuild() {
  if (G.phase !== 'build' && !G.building) return;
  cancelPlace(); selectBuilding(null);
  if (B.grid) B.grid.visible = false;
  document.body.classList.remove('building'); $('build-ui').hidden = true;
  if (G.building) { G.building = false; return; }
  startLive();
}
/** Fase 4: construir sin parar el mundo (va a cámara lenta, data/evolucion.json → construccion). */
function toggleBuild() {
  if (G.state !== 'play') return;
  if (G.building || G.phase === 'build') { exitBuild(); return; }
  G.building = true; B.camX = P.x; B.camZ = P.z; keys.clear();
  if (EV.construccion.reparaAlEntrar) for (const b of buildings) { b.hp = b.maxHp; b.armed = true; }
  document.body.classList.add('building'); $('build-ui').hidden = false; $('calm-timer').hidden = true;
  $('btn-wave').innerHTML = 'Volver a la acción<kbd>B</kbd>';
  $('build-title').textContent = 'Construcción'; $('build-sub').textContent = 'El mundo sigue en marcha, a cámara lenta. Pulsa B o Enter para volver.';
  buildGrid(); renderShop(); selectBuilding(null); drawMinimap(); updateBuildSide();
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitV = new THREE.Vector3();
function mouseWorld() {
  if (B.mx < 0) return null;
  ndc.set((B.mx / innerWidth) * 2 - 1, -(B.my / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(groundPlane, hitV) ? [hitV.x, hitV.z] : null;
}
function updateBuild(dt) {
  // camera: WASD / arrows pan, the wheel zooms
  let ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  let iz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  const cy = Math.cos(B.yawNow), sy = Math.sin(B.yawNow), mvx = ix * cy + iz * sy, mvz = -ix * sy + iz * cy; // pan relative to the rotated view
  const CAM_LIM = (GRID * TILE) / 2 - 8; B.camX = clamp(B.camX + mvx * 24 * dt * B.zoom * 0.6, -CAM_LIM, CAM_LIM); B.camZ = clamp(B.camZ + mvz * 24 * dt * B.zoom * 0.6, -CAM_LIM, CAM_LIM);
  const w = mouseWorld(), tip = $('build-tip');
  const type = B.drag ? B.drag.type : B.placing;
  if (type === 'post' && w && B.ghost) {
    const i = tileAt(w[0], w[1]), x = i >= 0 ? tx(i) : w[0], z = i >= 0 ? tz(i) : w[1], reason = postReason(x, z);
    B.fp = { x, z, post: true }; B.reason = reason;
    B.ghost.position.set(x, 0, z); tintGhost(B.ghost, !reason);
    if (reason) { tip.hidden = false; tip.textContent = reason; tip.style.transform = `translate(${B.mx + 16}px, ${B.my + 14}px)`; } else tip.hidden = true;
  } else if (type && w && B.ghost) {
    const fp = footprint(w[0], w[1], DEF[type].size);
    const reason = placeReason(fp, B.drag) || (type === 'extractor' && !veinNear(fp.x, fp.z) ? 'Ponlo junto a una veta de savia (cristales ámbar)' : '') || (!B.drag && atLimit(type) ? 'Límite alcanzado: coloca balizas' : '') || (!B.drag && G.essence < priceOf(type) ? 'Te falta esencia' : '');
    B.fp = fp; B.reason = reason;
    B.ghost.position.set(fp.x, 0, fp.z); tintGhost(B.ghost, !reason);
    if (reason) { tip.hidden = false; tip.textContent = reason; tip.style.transform = `translate(${B.mx + 16}px, ${B.my + 14}px)`; } else tip.hidden = true;
  }
  if (B.grid) B.grid.visible = true;
  $('build-ess').textContent = Math.floor(G.essence).toLocaleString('es');
  B.sideT = (B.sideT || 0) - dt; if (B.sideT <= 0) { B.sideT = 0.2; updateBuildSide(); }
}
function updateBuildSide() {
  $('bs-core-fill').style.transform = `scaleX(${mainCore.hp / mainCore.maxHp})`; $('bs-core-text').textContent = `${Math.ceil(mainCore.hp)} / ${mainCore.maxHp}`;
  const reg = hexes.filter((h) => h.state === CLAIMED).length;
  $('bs-facts').innerHTML = [[reg, reg === 1 ? 'Región' : 'Regiones'], [G.posts || 0, G.posts === 1 ? 'Baliza' : 'Balizas'], [buildings.length, 'Defensas']].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
  const g = $('bs-map').getContext('2d'); g.clearRect(0, 0, 140, 140); g.drawImage(mm, 0, 0, 140, 140);
}
function tryPlaceHere() {
  const type = B.placing; if (!type || !B.fp) return false;
  if (B.reason) { sfx('hurt'); return false; }
  if (type === 'post') { placePost(B.fp.x, B.fp.z); cancelPlace(); return true; }
  const cost = priceOf(type);
  ECO.spend(P, 'construir', cost); placeBuilding(type, B.fp, cost);
  // walls and traps keep the tool in hand, like painting walls in Clash of Clans
  if ((type === 'wall' || type === 'trap') && G.essence >= priceOf(type) && !atLimit(type)) renderShop(); else cancelPlace();
  return true;
}
canvas.addEventListener('mousemove', (e) => {
  B.mx = e.clientX; B.my = e.clientY;
  if (!inBuild() || G.state !== 'play') return;
  if (B.down && B.placing === 'wall') { const w = mouseWorld(); if (w) { const i = tileAt(w[0], w[1]); if (i !== B.paintLast) { updateBuild(0); if (!B.reason) { B.paintLast = i; tryPlaceHere(); } } } }
  if (B.down && B.drag && !B.dragMoved) { B.dragMoved = true; B.drag.parts.g.visible = false; B.ghost = makeGhost(B.drag.type, B.drag.lvl); selectBuilding(null); }
});
canvas.addEventListener('mousedown', (e) => {
  if (!inBuild() || G.state !== 'play') return;
  if (e.button === 2) { cancelPlace(); selectBuilding(null); return; }
  if (e.button !== 0) return;
  B.down = true; B.mx = e.clientX; B.my = e.clientY; B.paintLast = -1;
  updateBuild(0);
  if (B.placing) { if (tryPlaceHere() && B.fp) B.paintLast = B.fp.tiles[0]; return; }
  const w = mouseWorld(); const i = w ? tileAt(w[0], w[1]) : -1;
  const b = i >= 0 ? tileB[i] : null;
  if (b) { B.drag = b; B.dragMoved = false; } else selectBuilding(null);
});
addEventListener('mouseup', () => {
  if (!B.down) return; B.down = false;
  const b = B.drag; if (!b) return;
  if (!B.dragMoved) { B.drag = null; selectBuilding(b); sfx('pickup'); return; }
  updateBuild(0);
  if (B.fp && !B.reason) { // move it: free the old plot, take the new one
    occupy(b, false); b.tiles = B.fp.tiles; b.x = B.fp.x; b.z = B.fp.z; b.parts.g.position.set(b.x, 0, b.z); occupy(b, true);
    emit(b.x, 0.4, b.z, 10, [0x8a6a4a, 0x5cf2c8], { speed: 3, up: 3, life: 0.5 }); sfx('pickup');
  } else sfx('hurt');
  b.parts.g.visible = true; scene.remove(B.ghost); B.ghost = null; B.drag = null; $('build-tip').hidden = true; selectBuilding(b);
});
canvas.addEventListener('contextmenu', (e) => { if (inBuild()) e.preventDefault(); });
// wheel turns the camera around the base; Shift + wheel zooms; holding the wheel and dragging also turns it
// the camera only turns in quarter turns (four views of the base): one wheel flick = 90 degrees
function turnCam(dir) { B.yaw = Math.round(B.yaw / (Math.PI / 2)) * (Math.PI / 2) + dir * (Math.PI / 2); sfx('pickup'); }
let wheelAcc = 0, wheelLock = 0;
canvas.addEventListener('wheel', (e) => {
  if (!inBuild() || G.state !== 'play') return; e.preventDefault();
  if (e.shiftKey || e.ctrlKey) { B.zoom = clamp(B.zoom + (e.deltaY || e.deltaX) * 0.0012, 1.1, 2.6); return; }
  const now = performance.now(); if (now < wheelLock) return;
  wheelAcc += e.deltaY; if (Math.abs(wheelAcc) >= 40) { turnCam(Math.sign(wheelAcc)); wheelAcc = 0; wheelLock = now + 380; }
}, { passive: false });
canvas.addEventListener('mousedown', (e) => { if (e.button === 1 && inBuild()) { B.rotDrag = e.clientX; e.preventDefault(); } });
addEventListener('mousemove', (e) => { if (B.rotDrag !== false && Math.abs(e.clientX - B.rotDrag) > 90) { turnCam(Math.sign(e.clientX - B.rotDrag)); B.rotDrag = e.clientX; } });
addEventListener('mouseup', (e) => { if (e.button === 1) B.rotDrag = false; });

/* ---------- defenses at work (during a horde) ---------- */
function targetFrom(x, z, range, minR = 0) {
  let best = null, bd = range;
  for (const e of enemies) { if (e.spawnT > 0) continue; const d = Math.hypot(e.x - x, e.z - z); if (d < bd && d >= minR) { bd = d; best = e; } }
  return best; // nests are left alone on purpose: only Vela can destroy them
}
function nearestTurret(x, z) { let best = null, bd = Infinity; for (const b of buildings) { if (!OL.ia.objetivosDefensa.includes(b.type)) continue; const d = Math.hypot(b.x - x, b.z - z) - b.rad; if (d < bd) { bd = d; best = b; } } return best; }
function nearestSolid(x, z) { let best = null, bd = Infinity; for (const b of buildings) { if (b.type === 'trap') continue; const d = Math.hypot(b.x - x, b.z - z) - b.rad; if (d < bd) { bd = d; best = b; } } return best; }
function updateBuildings(dt) {
  const fighting = G.phase === 'invasion' && G.state === 'play';
  for (let k = buildings.length - 1; k >= 0; k--) {
    const b = buildings[k], d = DEF[b.type], l = b.lvl - 1, p = b.parts;
    b.born = Math.min(1, b.born + dt * 3); if (b.born < 1) p.g.scale.setScalar(easeBack(b.born) * (1 + 0.05 * l));
    b.hurtT = Math.max(0, b.hurtT - dt);
    if (p.bar) { p.bar.visible = b.hp < b.maxHp; p.fg.scale.x = Math.max(0.001, b.hp / b.maxHp); p.fg.position.x = (-(1 - p.fg.scale.x) * p.w) / 2; p.bar.quaternion.copy(camera.quaternion); }
    if (p.cm) p.cm.emissiveIntensity = b.hurtT > 0 ? 3 : 1;
    if (b.type === 'beacon' && p.head) { p.head.rotation.y += dt; p.head.position.y = 3.35 + Math.sin(G.time * 2 + k) * 0.1; }
    if (b.type === 'trap') { b.popT = Math.max(0, b.popT - dt); p.spikes.scale.y = b.popT > 0 ? 1 : b.armed ? 0.2 : 0.05; }
    if (b.type === 'escudo') { b.cd = Math.max(0, (b.cd || 0) - dt); if (p.head) p.head.rotation.y += dt * (b.cd > 0 ? 0.3 : 1.6); continue; }
    if (!fighting) { if (b.type === 'tower' && p.head) p.head.rotation.y += dt * 0.4; continue; }
    if (b.type === 'tower' || b.type === 'mortar') {
      b.cd -= dt;
      const t = targetFrom(b.x, b.z, d.range[l], d.minR || 0);
      if (t && p.head) p.head.rotation.y += angDiff(p.head.rotation.y, Math.atan2(t.x - b.x, t.z - b.z)) * Math.min(1, dt * 10);
      if (t && b.cd <= 0) {
        if (!ECO.trySpend(P, 'energia', ECO.E.energia[b.type] || 0)) { b.cd = 0.5; b.noPower = true; continue; }
        b.noPower = false; b.cd = d.rate[l] / (1 + ARS.gs('velTorretas'));
        if (b.type === 'tower') {
          const a = Math.atan2(t.z - b.z, t.x - b.x), m = new THREE.Mesh(boltGeo, boltMat); m.position.set(b.x, 2.7, b.z); scene.add(m);
          bolts.push({ m, x: b.x + Math.cos(a) * 0.6, z: b.z + Math.sin(a) * 0.6, vx: Math.cos(a) * 18, vz: Math.sin(a) * 18, dmg: d.dmg[l] * (1 + ARS.gs('danioDefensas')), p: 0, life: d.range[l] / 18 + 0.25, hit: new Set(), raw: true });
          sfx('shoot');
        } else { // aim at the thick of the pack
          let ex = t.x, ez = t.z, bestN = 0;
          for (const e of enemies) { const dd = Math.hypot(e.x - b.x, e.z - b.z); if (dd > d.range[l] || dd < d.minR) continue; let n = 0; for (const o of enemies) if (Math.abs(o.x - e.x) < 2.5 && Math.abs(o.z - e.z) < 2.5) n++; if (n > bestN) { bestN = n; ex = e.x; ez = e.z; } }
          const m = new THREE.Mesh(shellGeo, shellMat); scene.add(m);
          shells.push({ m, sx: b.x, sz: b.z, ex, ez, t: 0, dur: 1.0, dmg: d.dmg[l] * (1 + ARS.gs('danioDefensas')), r: d.splash[l], raw: true });
          sfx('shoot');
        }
      }
    } else if (b.type === 'beacon') {
      b.cd -= dt;
      if (b.cd <= 0) {
        b.cd = d.rate[l] / (1 + ARS.gs('velTorretas')); const r = d.range[l];
        if (!ECO.trySpend(P, 'energia', ECO.E.energia.beacon || 0)) { b.noPower = true; continue; } b.noPower = false;
        purifyCircle(b.x, b.z, r, 4); ring(b.x, b.z, r, 0xa8fff0, 0.6);
        for (const e of enemies) if (Math.hypot(e.x - b.x, e.z - b.z) < r) { e.slowT = 1.6; e.slowMul = 1 - d.slow[l]; }
      }
    } else if (b.type === 'extractor') {
      const v = Math.min(b.vein ? b.vein.left : 0, extractorRate(b) * dt);
      if (p.head) p.head.rotation.y += dt * (v > 0 ? 3 : 0.2);
      if (v > 0) { b.vein.left -= v; ECO.earn(P, 'extractores', v); b.acc = (b.acc || 0) + v; if (b.acc >= 5) { b.acc -= 5; dmgNum(b.x, 3, b.z, '+5', 'ess'); } if (b.vein.left <= 0) { veinLook(b.vein); toast('Una veta de savia se ha agotado'); } }
    } else if (b.type === 'trap') {
      if (!b.armed) { b.cd -= dt; if (b.cd <= 0) b.armed = true; continue; }
      if (enemies.some((e) => e.spawnT <= 0 && Math.hypot(e.x - b.x, e.z - b.z) < 0.9) && ECO.trySpend(P, 'energia', ECO.E.energia.trap || 0)) {
        b.armed = false; b.cd = d.rate[l]; b.popT = 0.5;
        for (let j = enemies.length - 1; j >= 0; j--) { const e = enemies[j]; if (Math.hypot(e.x - b.x, e.z - b.z) < d.range[l]) damageEnemy(e, d.dmg[l]); }
        ring(b.x, b.z, d.range[l], 0xc8c8d8, 0.3); emit(b.x, 0.4, b.z, 12, [0xc8c8d8, 0xff2a55], { speed: 4, up: 5, life: 0.5 }); sfx('hit');
      }
    }
  }
}

/* ---------------- abilities ---------------- */
const dashMax = () => ABL.dashCharges() + ARS.gs('dashCargas');
function dashRecharge(dt) { if (P.dashCharges >= dashMax()) { P.dashCd = 0; return; } if (P.dashCd <= 0) P.dashCd = dashCdMax(); P.dashCd -= dt; if (P.dashCd <= 0) { P.dashCharges++; P.dashCd = P.dashCharges < dashMax() ? dashCdMax() : 0; } }
function doDash() {
  if (G.state !== 'play' || inBuild() || P.dashCharges <= 0) return;
  P.dashCharges--; P.dashHit = new Set();
  let dx = inputX, dz = inputZ; const l = Math.hypot(dx, dz);
  if (l < 0.1) { dx = Math.sin(P.rot); dz = Math.cos(P.rot); } else { dx /= l; dz /= l; }
  P.dashX = dx; P.dashZ = dz; P.dashT = 0.17 * (1 + ARS.gs('dashDist')); if (P.dashCd <= 0) P.dashCd = dashCdMax(); P.iframe = 0.3;
  if (ABL.onDash(dx, dz)) P.dashT = 0;
  emit(P.x, 0.5, P.z, 12, [0x5cf2c8, 0xffffff], { speed: 3, up: 2, life: 0.4 }); sfx('dash');
}
const dashCdMax = () => ABL.dashCd() * P.cdMul;
/* definitivo (R): se carga haciendo daño; cada arma trae el suyo (data/armas.json) y todos limpian la corrupción */
function doUltimate(free = false) {
  if (G.state !== 'play' || inBuild()) return;
  const L = P.loadout; if (!free && !ultReady(L)) { if (L.ult.charge > 0) sfx('pickup'); return; }
  L.ult.charge = 0; ARS.castUltimate(); ITM.onUlt();
}

/* ---------------- evolución y nidos (fase 4, data/evolucion.json) ---------------- */
const EV = DATA.evolucion;
const lerpA = (a, t) => a[0] + (a[1] - a[0]) * t;
const inGrace = () => G.phase === 'invasion' && G.waveTime < EV.gracia.duracion;
function evoAdd(v) { G.evo = Math.min(1, G.evo + v * (1 - G.evo)); }
function pollutionRate() { const C = EV.contaminacion; let p = 0; for (const c of cores) p += c.main ? C.nucleo : C.baliza; for (const b of buildings) p += C[b.type] || 0; return p * Math.max(0.3, 1 + ARS.gs('contaminacion')); }
const nestCap = () => (inGrace() ? EV.gracia.nidosMax : Math.round(lerpA(EV.nidos.maximo, G.evo || 0)));
const nestRadius = () => EV.nidos.radioInicial + (G.evo || 0) * (EV.nidos.radioMax - EV.nidos.radioInicial);
function structDist(x, z) { let d = Infinity; for (const c of cores) d = Math.min(d, Math.hypot(c.x - x, c.z - z)); for (const b of buildings) d = Math.min(d, Math.hypot(b.x - x, b.z - z)); return d; }
/** Sitio para un nido: a [lo, hi] m de tu estructura más cercana, nunca en territorio reclamado. Si no cabe, el más cercano a esa banda. */
function findNestSpot(lo, hi) {
  const ok = [], ang = (x, z) => Math.atan2(z - mainCore.z, x - mainCore.x); let best = null, bs = Infinity;
  for (let t = 0; t < 400 && ok.length < 14; t++) {
    const i = randi(NT); if (!inMap[i] || solid[i] || BIO.near[i] || tileB[i] || plaza[i]) continue;
    const h = hexes[hexOf[i]]; if (!h || h.state === CLAIMED || h.ring === 0 || !MUN.allowed(h) || cores.some((c) => c.hex === h.idx)) continue;
    const x = tx(i), z = tz(i);
    if (nests.some((n) => Math.hypot(n.x - x, n.z - z) < EV.nidos.separacion) || Math.hypot(P.x - x, P.z - z) < 10) continue;
    const d = structDist(x, z), off = d < lo ? (lo - d) * 2 : d > hi ? d - hi : 0;
    if (off === 0) ok.push([x, z, h]); else if (off < bs) { bs = off; best = [x, z, h]; }
  }
  if (!ok.length) return best;
  // un lado nuevo: los ataques llegan desde varias direcciones
  const sc = (c) => (nests.length ? Math.min(...nests.map((n) => Math.abs(angDiff(ang(n.x, n.z), ang(c[0], c[1]))))) : 1) + rand(0, 0.6);
  return ok.sort((a, b) => sc(b) - sc(a))[0];
}
function pickNestSize() {
  const T = EV.nidos.tamanos, ok = T.map((t, i) => (G.evo >= t.desde ? t.peso : 0));
  let r = rand(ok.reduce((a, b) => a + b, 0)); for (let i = 0; i < T.length; i++) { r -= ok[i]; if (r <= 0) return i; } return 0;
}
function spawnEvoNest(force = null) {
  const grace = inGrace(), N = EV.nidos;
  let lo, hi; if (grace) [lo, hi] = EV.gracia.radio; else { lo = nestRadius() * (1 + rand(-N.variacion, N.variacion)); hi = lo + N.banda; }
  const spot = findNestSpot(lo, hi); if (!spot) return null;
  const size = force ?? (grace ? 0 : pickNestSize());
  if (spot[2].state === LOCKED) setHexState(spot[2], WILD);
  const n = spawnNest(spot[0], spot[1], size);
  banner(n.def.jefe ? '¡Una Colmena ha despertado!' : `Ha brotado un ${n.def.nombre.toLowerCase()}`, `${Math.round(structDist(n.x, n.z))} m de tu base${grace ? ' · durante la calma no ataca' : ''} · la flecha roja lo marca`, false, 2);
  if (n.def.jefe) sfx('horn');
  return n;
}
function startLive() {
  G.phase = 'invasion'; G.waveTime = 0; G.pressure = 1; G.nestT = EV.gracia.primerNido; G.bigN = 0; G.bigActive = null; scheduleBigWave(true); G.graceOn = true; G.sporeT = rand(40, 60);
  G.spreadRate = 1.2; G.inward = 0.8; G.wave = 1;
  banner('¡A defender!', `${Math.round(EV.gracia.duracion / 60)} minutos de calma: solo nidos pequeños cerca. Constrúyete una base (B).`, true, 3);
  sfx('wave'); $('calm-timer').hidden = true; snapTerritory('Comienza');
}
function updateEvolution(dt) {
  const E = EV.evolucion, pr = pollutionRate();
  G.pollution = pr; G.pollTotal = (G.pollTotal || 0) + pr * dt;
  evoAdd(E.porSegundo * dt + E.porContaminacion * pr * dt);
  G.wave = 1 + Math.floor(G.evo * EV.amenaza.niveles);
  const grace = inGrace(), CR = EV.corrupcion, active = nests.filter((n) => !n.passive).length;
  G.spreadRate = grace ? 0 : CR.base + CR.porNido * active; G.inward = lerpA(CR.haciaNucleo, G.evo);
  // tu territorio se cura poco a poco
  G.healAcc = (G.healAcc || 0) + dt * CR.curacionTerritorio;
  while (G.healAcc >= 1 && ccount) { G.healAcc--; const i = clist[randi(ccount)]; const h = hexes[hexOf[i]]; if (h && h.state === CLAIMED) purify(i, 0); }
  if (G.graceOn && !grace) { G.graceOn = false; banner('Se acabó la calma', 'Los nidos ya pueden mandar grupos contra tu base', false, 2.8); sfx('horn'); }
  G.nestT -= dt;
  if (G.nestT <= 0) {
    const cap = nestCap();
    G.nestT = grace ? 35 : lerpA(EV.nidos.intervalo, G.evo) * rand(0.8, 1.2);
    if (nests.length + parties.length < cap) spawnEvoNest();
  }
}

/* ---------------- grandes oleadas (fase 5, data/oleadas.json) ---------------- */
const OL = DATA.oleadas;
const DIRS = ['el este', 'el sureste', 'el sur', 'el suroeste', 'el oeste', 'el noroeste', 'el norte', 'el noreste'];
const dirName = (a) => DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
function bigWaveSize() {
  const T = OL.oleadas.tamano, reg = claimedRegions(), act = nests.filter((n) => !n.passive).length;
  return Math.min(T.maximo, Math.round((T.base + G.evo * T.porEvolucion + act * T.porNido + Math.pow(reg, T.expTerritorio) * T.porRegion) * (1 + ARS.gs('enemigos')) * (1 + (G.mareaExtra || 0))));
}
/** Punto de llegada: la región de la frontera (sin reclamar, junto a terreno abierto) más lejana en esa dirección. Abre la niebla si hace falta. */
function arrivalPoint(a) {
  const ang = (h) => Math.abs(angDiff(a, Math.atan2(h.z - mainCore.z, h.x - mainCore.x))), open = (h) => h.state !== LOCKED;
  const front = hexes.filter((h) => h.ring >= 1 && MUN.allowed(h) && h.state !== CLAIMED && !cores.some((c) => c.hex === h.idx) && (open(h) || h.nb.some((k) => open(hexes[k]))));
  if (!front.length) return [mainCore.x + Math.cos(a) * 12, mainCore.z + Math.sin(a) * 12];
  let lim = (OL.oleadas.llegada.angulo * Math.PI) / 180, cand = [];
  while (!cand.length && lim < 4) { cand = front.filter((h) => ang(h) < lim); lim *= 1.6; }
  const h = cand.sort((x, y) => Math.hypot(y.x - mainCore.x, y.z - mainCore.z) - Math.hypot(x.x - mainCore.x, x.z - mainCore.z))[0];
  if (h.state === LOCKED) setHexState(h, WILD);
  for (let t = 0; t < 40; t++) { const r = rand(0, HEX_R * 0.6), b = rand(TAU), x = h.x + Math.cos(b) * r, z = h.z + Math.sin(b) * r; if (walkable(x, z)) return [x, z]; }
  return [h.x, h.z];
}
function scheduleBigWave(first = false) {
  const O = OL.oleadas; G.bigT = first ? O.primera : lerpA(O.intervalo, G.evo); G.bigWarn = false; G.bigDir = rand(TAU); G.bigAt = null;
}
function launchBigWave() {
  const n = bigWaveSize(), [ax, az] = G.bigAt || arrivalPoint(G.bigDir);
  const g = { nest: null, x: ax, z: az, t: 2, launched: false, target: mainCore, burrow: false, cx: ax, cz: az, n: 0, alive: n, big: true };
  groups.push(g); G.bigN = (G.bigN || 0) + 1; G.bigActive = g;
  const tier = EV.nidos.tamanos.reduce((t, d, i) => (G.evo >= d.desde ? i : t), 0) + 1;
  for (let k = 0; k < n; k++) {
    const rank = k === 0 && G.evo >= OL.oleadas.jefeDesdeEvolucion ? 'jefe' : Math.random() < OL.oleadas.eliteExtra + EV.nidos.tamanos[tier - 1].elite ? 'elite' : null;
    spawnEnemy(rank === 'jefe' ? 'brute' : pickType(false, tier), ax + rand(-2.5, 2.5), az + rand(-2.5, 2.5), { mode: 'gather', group: g, raid: g, target: mainCore, delay: 0.3 + k * 0.05, rank, home: [ax, az] });
  }
  ring(ax, az, 6, 0xff2a55, 1); emit(ax, 1, az, 40, [0xff2a55, 0x8c4dff], { speed: 6, up: 7, life: 0.9 });
  banner(`¡Gran oleada ${G.bigN}!`, `${n} enemigos llegan desde ${dirName(G.bigDir)}`, false, 2.6); sfx('wave'); sfx('horn'); G.shake = 0.4;
  $('calm-timer').hidden = true; scheduleBigWave(); G.mareaExtra = 0;
}
function bigWaveCleared() {
  const R = OL.oleadas.recompensa; G.bigActive = null; ABL.earnEcos(DATA.habilidades.ecos.oleada, true); ITM.onBigWave();
  const ess = R.esencia[0] + R.esencia[1] * G.wave; ECO.earn(P, 'oleadas', ess); dmgNum(mainCore.x, 5, mainCore.z, '+' + ess, 'ess');
  for (const c of cores) c.hp = Math.min(c.maxHp, c.hp + c.maxHp * R.reparaNucleos);
  const heal = Math.round(P.maxHp * R.curaJugador); P.hp = Math.min(P.maxHp, P.hp + heal);
  { const nc = R.cofres + (G.bigN % 5 === 0 ? R.cofresCada5 : 0); if (nc > 0) MUN.dropChest(P.x + 2, P.z + 1, 'oleada', `Gran oleada ${G.bigN} superada`, nc); }
  const grew = MUN.expand();
  if (!grew) banner('¡Oleada superada!', `+${ess} esencia · tus núcleos se reparan · un cofre te espera`, true, 2.4); sfx('clear');
  if (R.bendicion && G.state === 'play' && !offerOpen() && !CH.isOpen()) openLevelUp(true);
}
function updateBigWaves(dt) {
  if (inGrace() && G.waveTime < OL.oleadas.primera - OL.oleadas.aviso) { G.bigT -= dt; return; }
  G.bigT -= dt;
  const el = $('calm-timer');
  if (G.bigT <= OL.oleadas.aviso) {
    if (!G.bigWarn) { G.bigWarn = true; G.bigAt = arrivalPoint(G.bigDir); banner('Se acerca una gran oleada', `Llegará desde ${dirName(G.bigDir)} en ${OL.oleadas.aviso} s`, false, 2.4); sfx('horn'); }
    el.hidden = false; el.classList.add('bigwave');
    el.innerHTML = `Gran oleada en ${Math.ceil(Math.max(0, G.bigT))} s<small>Desde ${dirName(G.bigDir)} · unos ${bigWaveSize()} enemigos</small>`;
    if (G.bigAt && Math.random() < dt * 3) ring(G.bigAt[0], G.bigAt[1], 5, 0xff2a55, 0.6);
  }
  if (G.bigT <= 0) { el.classList.remove('bigwave'); launchBigWave(); }
  if (G.bigActive && G.bigActive.launched && G.bigActive.alive <= 0) bigWaveCleared();
}

/* ---------------- waves ---------------- */
function startWave(n) {
  G.wave = n; G.phase = 'invasion'; G.waveTime = 0; G.pressure = 1; G.pressureWarned = false;
  G.nestQuota = Math.min(n, 8); G.nestsSpawned = 0; G.nestsKilled_wave = 0;
  G.spreadRate = 1.2 + n * 0.45; G.inward = Math.min(0.95, 0.78 + n * 0.025);
  // half the nests appear at once, the rest break out during the horde
  const first = n === 1 ? 1 : Math.ceil(G.nestQuota / 2);
  G.pendingNests = G.nestQuota - first; G.nestTimer = rand(18, 24); G.sporeT = rand(20, 30);
  let made = 0;
  for (let s = 0; s < first; s++) {
    const boss = n % 5 === 0 && s === 0, spot = pickNestSpot(boss); if (!spot) { G.pendingNests = 0; break; }
    spawnNest(spot[0], spot[1], boss); made++;
  }
  const sub = n % 5 === 0 ? 'Una Colmena Madre ha despertado en la frontera' : made === 1 ? 'Un nido ha brotado más allá de tu territorio' : `${made} nidos han brotado más allá de tu territorio`;
  banner(`Horda ${n}`, G.pendingNests ? `${sub} · llegarán ${G.pendingNests} más` : sub, false, 2.6);
  sfx('wave'); $('calm-timer').hidden = true;
  snapTerritory(`Horda ${n}`);
}
function beginPurge() {
  G.phase = 'purging'; G.purgeT = 0;
  for (const c of cores) c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.2);
  const loot = 30 + 10 * G.wave; ECO.earn(P, 'oleadas', loot); CH.give(CH.CF.fuentes.hordaSuperada, `Horda ${G.wave} superada`); dmgNum(mainCore.x, 5, mainCore.z, '+' + loot, 'ess');
  const heal = Math.round(P.maxHp * 0.35); P.hp = Math.min(P.maxHp, P.hp + heal); dmgNum(P.x, 2.4, P.z, '+' + heal, 'heal');
  banner('¡Horda superada!', 'Los núcleos empujan la corrupción hacia atrás', true, 2.4); sfx('clear');
  for (const b of ebullets) scene.remove(b.m); ebullets = []; groups = []; parties = []; spores = []; BEST.clear();
}
function updateWave(dt) {
  if (G.phase === 'invasion') {
    G.waveTime += dt;
    // nobody wins by waiting behind walls: past a grace time (longer when the horde brings more nests) the swarm gets angrier and angrier
    updateEvolution(dt); updateBigWaves(dt); updateEconomy(dt); G.pressure = 1;
    G.spreadAcc += dt * G.spreadRate * Math.sqrt(Math.min(ccount, EV.corrupcion?.tope ?? 1e9) + 12) * Math.min(3, G.pressure);
    const steps = Math.floor(G.spreadAcc); G.spreadAcc -= steps; spreadStep(steps);
    if (false) { // fase 4: los nidos los pone updateEvolution según la evolución
      G.nestTimer -= dt;
      if (G.nestTimer <= 0) {
        G.pendingNests--; G.nestTimer = rand(18, 26);
        const spot = pickNestSpot(false);
        if (spot) { spawnNest(spot[0], spot[1], false); banner('Un nido ha brotado', G.pendingNests ? `Quedan ${G.pendingNests} por llegar` : 'Las flechas rojas marcan dónde', false, 1.6); }
      }
    }
    if (G.wave >= 3 && !inGrace()) { G.sporeT -= dt; if (G.sporeT <= 0) { G.sporeT = Math.max(16, 34 - G.wave * 1.5) * rand(0.8, 1.2); dropSpores(); } }
    updateSpores(dt);
    // the horde is over once every nest is destroyed and the last of the swarm is dead (buried raids included)
    // fase 4: ya no hay hordas que terminen; el tiempo sigue (las grandes oleadas llegan en la fase 5)
  } else if (G.phase === 'purging') {
    G.purgeT += dt; const dur = 3, t = Math.min(1, G.purgeT / dur), R = t * 60;
    if (Math.random() < 0.5) ring(mainCore.x, mainCore.z, R * TILE, 0x5cf2c8, 0.3);
    for (let k = ccount - 1; k >= 0; k--) { const i = clist[k]; if (tdist[i] < R) purify(i, 0); }
    if (t >= 1) { G.phase = 'reward'; openLevelUp(true); }
  } else if (G.phase === 'calm') {
    G.calmT -= dt;
    const el = $('calm-timer'); el.hidden = false; el.innerHTML = `Siguiente horda en ${Math.ceil(Math.max(0, G.calmT))}<small>Pulsa Enter para empezar ya</small>`;
    if (G.calmT <= 0) startWave(G.wave + 1);
  }
}

/* ---------------- enemy AI ---------------- */
const hashGrid = new Map();
function steerFlow(e) { // follow the flow field toward its target core (or the nearest one)
  if (e.target && !cores.includes(e.target)) e.target = null;
  const nxt = e.target && e.target.next ? e.target.next : flowNext;
  const i = tileAt(e.x, e.z), n = i >= 0 ? nxt[i] : -1;
  if (n >= 0) { const dx = tx(n) - e.x, dz = tz(n) - e.z, d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d]; }
  const c = e.target || nearestCore(e.x, e.z); if (!c) return [0, 0];
  const dx = c.x - e.x, dz = c.z - e.z, d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d];
}
function pushPlayer(dx, dz) { if (walkable(P.x + dx, P.z)) P.x += dx; if (walkable(P.x, P.z + dz)) P.z += dz; }
// red strip on the ground: where a brute is about to charge
const teleGeo = new THREE.PlaneGeometry(1.7, 1).translate(0, 0.5, 0).rotateX(-Math.PI / 2);
const teleMat = new THREE.MeshBasicMaterial({ color: 0xff2a4a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
function updateEnemies(dt) {
  hashGrid.clear();
  for (const e of enemies) { const key = (Math.floor(e.x / 2) + 64) * 256 + (Math.floor(e.z / 2) + 64); let a = hashGrid.get(key); if (!a) hashGrid.set(key, (a = [])); a.push(e); }
  // raid centroids, so a raid marches as one pack
  for (const g of groups) { g.cx = 0; g.cz = 0; g.n = 0; g.alive = 0; }
  for (const e of enemies) if (e.raid) { e.raid.alive++; if (e.mode === 'attack') { e.raid.cx += e.x; e.raid.cz += e.z; e.raid.n++; } }
  for (const g of groups) if (g.n) { g.cx /= g.n; g.cz /= g.n; }
  teleMat.opacity = 0.25 + Math.abs(Math.sin(G.time * 14)) * 0.3;
  const threat = Math.max(0.4, 1 + ARS.gs('amenaza'));
  for (let k = enemies.length - 1; k >= 0; k--) {
    const e = enemies[k];
    if (e.hp <= 0) { killEnemy(e, k, true); continue; }
    e.spawnT = Math.max(0, e.spawnT - dt); e.cd = Math.max(0, e.cd - dt); e.slowT = (e.slowT || 0) - dt;
    const dpx = P.x - e.x, dpz = P.z - e.z, dp = Math.hypot(dpx, dpz) || 0.001;
    let dx = 0, dz = 0, spdMul = 1, stop = false, atCore = null, atB = null, direct = null;
    // ---- committed, telegraphed actions ----
    if (e.act) {
      e.actT -= dt;
      if (e.act === 'wind') {
        stop = true;
        if (e.type === 'crawler') { e.ax = dpx / dp; e.az = dpz / dp; } // crawlers keep tracking you until they jump
        if (e.actT <= 0) {
          e.act = e.type === 'brute' ? 'charge' : 'lunge'; e.actT = e.type === 'brute' ? 0.7 : 0.26;
          if (e.tele) { scene.remove(e.tele); e.tele = null; }
          sfx('dash');
        }
      } else if (e.act === 'lunge' || e.act === 'charge') {
        const sp = e.act === 'charge' ? 14 : 11; direct = [e.ax * sp, e.az * sp];
        if (dp < e.r + 0.55 && P.dashT <= 0 && P.iframe <= 0) { hurtPlayer(e.dmg * (e.act === 'charge' ? 1.6 : 1.1)); if (e.act === 'charge') pushPlayer(e.ax * 1.8, e.az * 1.8); }
        if (e.act === 'charge' && Math.random() < 0.6) emit(e.x, 0.3, e.z, 1, [0x3a1a48, 0x8c4dff], { speed: 1, up: 1.5, life: 0.4 });
        if (e.actT <= 0) { e.act = e.type === 'brute' ? 'stun' : null; e.actT = 1.0; e.cd = e.type === 'brute' ? rand(4, 6) : rand(2.5, 4); }
      } else if (e.act === 'stun') { stop = true; if (e.actT <= 0) e.act = null; }
    }
    const bctl = e.bs ? BEST.act(e, dt, dp) : null;
    if (!e.act) {
      // ---- decide ----
      if (e.mode === 'guard') {
        if (!e.nest || e.nest.hp <= 0) { e.mode = e.back = 'attack'; }
        else if (dp < Math.max(8, e.aggroR || 0) * threat || (e.nest.alarm > 0 && dp < 16)) { e.back = 'guard'; e.mode = 'aggro'; }
      } else if (e.mode === 'gather' || e.mode === 'attack') {
        if (dp < (e.type === 'brute' ? 4 : e.aggroR || 6.5) * threat) { e.back = e.mode; e.mode = 'aggro'; }
      } else if (e.mode === 'expand') {
        if (dp < 5) { e.back = 'expand'; e.mode = 'aggro'; }
      } else if (e.mode === 'aggro') {
        const leash = e.back === 'guard' && e.nest ? Math.hypot(e.x - e.nest.x, e.z - e.nest.z) > 18 : false;
        if (dp > 14 || leash) e.mode = (e.back === 'guard' && !e.nest) || (e.back === 'expand' && !e.party) || (e.back === 'gather' && !e.group) ? 'attack' : e.back;
      }
      // ---- steer ----
      if (e.mode === 'aggro') {
        // close in along an arc, each unit on its own side, so the pack surrounds the guardian instead of queueing
        const base = Math.atan2(dpz, dpx), wrap = e.slot * clamp((dp - 1.5) / 6, 0, 1) * 1.1;
        dx = Math.cos(base + wrap); dz = Math.sin(base + wrap);
        if (e.type === 'spitter') {
          if (dp < 5) { dx = -dpx / dp; dz = -dpz / dp; }
          else if (dp < 8.5) { e.strafeT -= dt; if (e.strafeT <= 0) { e.strafeT = rand(1.2, 2.6); e.strafe *= -1; } dx = (-dpz / dp) * e.strafe; dz = (dpx / dp) * e.strafe; spdMul = 0.6; }
        } else if (e.type === 'crawler' && e.cd <= 0 && e.spawnT <= 0 && dp > 1.8 && dp < 4.2) {
          e.act = 'wind'; e.actT = 0.38; stop = true;
        } else if (e.type === 'brute' && e.cd <= 0 && e.spawnT <= 0 && dp > 3.5 && dp < 10) {
          e.act = 'wind'; e.actT = 0.85; stop = true; e.ax = dpx / dp; e.az = dpz / dp;
          const m = new THREE.Mesh(teleGeo, teleMat); m.position.set(e.x, 0.16, e.z); m.rotation.y = Math.atan2(-e.ax, -e.az); m.scale.set(1, 1, 10.8); scene.add(m); e.tele = m;
        }
        if (e.bs) { const s = BEST.steer(e, dt, dpx, dpz, dp, dx, dz); if (s) { [dx, dz, spdMul, stop] = s; } }
      } else if (e.mode === 'guard') {
        e.wanderT -= dt;
        if (e.wanderT <= 0) { e.wanderT = rand(2, 4.5); const a = rand(TAU), d = rand(e.nest.r + 1, e.nest.r + 4); e.gx = e.nest.x + Math.cos(a) * d; e.gz = e.nest.z + Math.sin(a) * d; }
        const ddx = e.gx - e.x, ddz = e.gz - e.z, dd = Math.hypot(ddx, ddz);
        if (dd > 0.5) { dx = ddx / dd; dz = ddz / dd; spdMul = 0.4; } else stop = true;
      } else if (e.mode === 'gather') {
        const g = e.group; if (!g) { e.mode = 'attack'; continue; }
        const ddx = g.x - e.x, ddz = g.z - e.z, dd = Math.hypot(ddx, ddz);
        if (dd > 1.6) { dx = ddx / dd; dz = ddz / dd; spdMul = 0.8; } else stop = true;
      } else if (e.mode === 'expand') {
        if (!e.dest) { e.mode = 'attack'; continue; }
        const ddx = e.dest[0] - e.x, ddz = e.dest[1] - e.z, dd = Math.hypot(ddx, ddz);
        if (dd > 0.6) { dx = ddx / dd; dz = ddz / dd; spdMul = 1.05; } else stop = true;
      } else { // attack: bite whatever core it bumps into, otherwise march on its target as a pack
        const c = nearestCore(e.x, e.z), reach = e.type === 'spitter' ? 5.5 : e.reachC || 0.35;
        if (c && Math.hypot(c.x - e.x, c.z - e.z) < c.r + e.r + reach) { atCore = c; stop = true; dx = c.x - e.x; dz = c.z - e.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
        else {
          // walled off from its target? break through the nearest structure. Brutes go for structures anyway.
          const ti2 = tileAt(e.x, e.z), fl = e.target && e.target.flow ? e.target.flow : flow, stuck = ti2 < 0 || fl[ti2] === FLOW_INF;
          const bb = buildings.length ? nearestSolid(e.x, e.z) : null, bd = bb ? Math.hypot(bb.x - e.x, bb.z - e.z) - bb.rad : 99, bl = bb ? bd + bb.rad || 1 : 1;
          const tur = e.raid && buildings.length ? nearestTurret(e.x, e.z) : null, td = tur ? Math.hypot(tur.x - e.x, tur.z - e.z) - tur.rad : 99;
          if (tur && td < OL.ia.radioTorretas) { const tl = td + tur.rad || 1; dx = (tur.x - e.x) / tl; dz = (tur.z - e.z) / tl; if (td < e.r + 0.5) { atB = tur; stop = true; } }
          else if (bb && bd < e.r + 0.5 && (stuck || e.type === 'brute' || e.hitsBuild || (e.raid && bb.type === 'wall'))) { atB = bb; stop = true; dx = (bb.x - e.x) / bl; dz = (bb.z - e.z) / bl; }
          else if (bb && ((e.type === 'brute' && bd < 7) || (stuck && bd < 14))) { dx = (bb.x - e.x) / bl; dz = (bb.z - e.z) / bl; }
          else {
            [dx, dz] = steerFlow(e);
            const g = e.raid;
            if (g && g.n > 2) {
              const ox = e.x - g.cx, oz = e.z - g.cz, od = Math.hypot(ox, oz), ahead = ox * dx + oz * dz;
              if (od > 4) { dx = dx * 0.6 - (ox / od) * 0.4; dz = dz * 0.6 - (oz / od) * 0.4; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
              spdMul = ahead > 2 ? 0.7 : ahead < -2 ? 1.25 : 1;
            }
          }
        }
      }
    }
    if (bctl) { if (bctl.direct) direct = bctl.direct; if (bctl.stop) stop = true; if (bctl.spdMul) spdMul *= bctl.spdMul; if (bctl.noCore) { atCore = null; atB = null; } }
    if (e.taunt && G.time < e.taunt.until) { const tdx = e.taunt.x - e.x, tdz = e.taunt.z - e.z, tl = Math.hypot(tdx, tdz) || 1; dx = tdx / tl; dz = tdz / tl; atCore = null; atB = null; stop = tl < e.r + 0.6; }
    // ---- act ----
    if (atCore) {
      e.atk -= dt;
      if (e.bs && BEST.coreAttack(e, atCore)) { /* las especies a distancia disparan sus ataques al núcleo */ }
      else if (e.atk <= 0) {
        if (e.type === 'spitter') { e.atk = rand(2.2, 2.8); const m = new THREE.Mesh(ebGeo, ebMat); scene.add(m); ebullets.push({ m, x: e.x, z: e.z, vx: dx * 7, vz: dz * 7, dmg: e.coreDmg, life: 2.2 }); sfx('spit'); }
        else if (e.type === 'brute') { // ground slam: hits the core hard and anyone standing next to it
          e.atk = 1.6; hurtCore(atCore, e.coreDmg * 1.6); ring(e.x + dx * 0.8, e.z + dz * 0.8, 2.6, 0xd02a55, 0.35);
          if (Math.hypot(P.x - e.x, P.z - e.z) < 2.8) hurtPlayer(e.dmg * 0.8);
          sfx('boom');
        } else { e.atk = 1; hurtCore(atCore, e.coreDmg); emit(e.x + dx * 0.6, 1, e.z + dz * 0.6, 4, [0x5cf2c8, 0xd02a55], { speed: 2, life: 0.3 }); sfx('core'); }
      }
    }
    if (atB) {
      e.atk -= dt;
      if (e.atk <= 0) {
        e.atk = e.type === 'brute' ? 1.4 : 1; damageBuilding(atB, e.dmg * (e.type === 'brute' ? 1.3 : 0.6));
        emit(e.x + dx * 0.6, 0.8, e.z + dz * 0.6, 3, [0x8a6a4a, 0xd02a55], { speed: 2, life: 0.3 });
        if (atB.type === 'wall' && atB.hp > 0) damageEnemy(e, 2 + atB.lvl * 2); // thorns
      }
    }
    // spitters lead their shots and, later on, fire in bursts of three
    if (e.type === 'spitter' && e.mode === 'aggro' && dp < 9.5) {
      e.shoot -= dt;
      if (e.shoot <= 0) {
        e.shoot = rand(2, 2.8); const tt = dp / 7, ax = P.x + P.vx * tt * 0.85 - e.x, az = P.z + P.vz * tt * 0.85 - e.z, nb = G.wave >= 4 ? 3 : 1;
        for (let b = 0; b < nb; b++) { const ang = Math.atan2(az, ax) + (b - (nb - 1) / 2) * 0.2; const m = new THREE.Mesh(ebGeo, ebMat); scene.add(m); ebullets.push({ m, x: e.x, z: e.z, vx: Math.cos(ang) * 7, vz: Math.sin(ang) * 7, dmg: e.dmg, life: 2.2 }); }
        sfx('spit');
      }
    }
    // ---- move ----
    const ti = tileAt(e.x, e.z), onC = ti >= 0 && cv[ti] > 0.5;
    if (direct) { e.vx = direct[0]; e.vz = direct[1]; }
    else {
      const spd = stop ? 0 : e.spd * spdMul * (onC ? 1.15 : 1) * (e.spawnT > 0 ? 0.2 : 1) * (e.slowT > 0 ? e.slowMul : 1) * (e.hasteT > G.time ? e.hasteMul : 1);
      e.vx = lerp(e.vx, dx * spd, Math.min(1, dt * 8)); e.vz = lerp(e.vz, dz * spd, Math.min(1, dt * 8));
    }
    const cx = Math.floor(e.x / 2), cz = Math.floor(e.z / 2);
    let sx = 0, sz = 0;
    if (!direct) for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const a = hashGrid.get((cx + ox + 64) * 256 + (cz + oz + 64)); if (!a) continue;
      for (const o of a) { if (o === e) continue; const ddx = e.x - o.x, ddz = e.z - o.z, d2 = ddx * ddx + ddz * ddz, rr = e.r + o.r; if (d2 < rr * rr && d2 > 0.0001) { const d = Math.sqrt(d2), push = (rr - d) * 0.5 * (o.type === 'brute' && e.type !== 'brute' ? 1.6 : 1); sx += (ddx / d) * push; sz += (ddz / d) * push; } }
    }
    const mx = (e.vx + e.kx) * dt + sx, mz = (e.vz + e.kz) * dt + sz;
    const free = !walkable(e.x, e.z); // somehow off the walkable map: let it walk back in
    const okx = free || walkable(e.x + mx, e.z), okz = free || walkable(e.x, e.z + mz);
    if (okx) e.x += mx; if (okz) e.z += mz;
    if (direct && (!okx || !okz)) { e.actT = 0; e.bumped = true; } // a charge ends when it hits the fog wall
    e.kx *= Math.pow(0.002, dt); e.kz *= Math.pow(0.002, dt);
    for (const c of cores) { const ddx = e.x - c.x, ddz = e.z - c.z, d = Math.hypot(ddx, ddz), m = c.r + e.r * 0.5; if (d < m && d > 0.001) { e.x = c.x + (ddx / d) * m; e.z = c.z + (ddz / d) * m; if (e.act === 'charge') e.actT = 0; } }
    if (dp < e.r + 0.45 && e.spawnT <= 0 && !e.act && !e.hidden && !(e.bs?.s && e.bs.s.contacto === false)) hurtPlayer(e.dmg);
    // ---- look ----
    e.flash = Math.max(0, e.flash - dt);
    const windGlow = e.act === 'wind' && Math.sin(G.time * 30) > 0;
    e.m.mat.emissive.setHex(e.flash > 0 ? 0xffffff : windGlow ? 0xff2040 : e.act === 'stun' ? 0x303070 : e.glow);
    const mv = Math.hypot(e.vx, e.vz);
    const face = e.act ? Math.atan2(e.ax, e.az) : e.mode === 'aggro' ? Math.atan2(dpx, dpz) : atCore ? Math.atan2(dx, dz) : Math.atan2(e.vx, e.vz);
    if (mv > 0.2 || e.mode === 'aggro' || atCore || e.act) e.rot += angDiff(e.rot, face) * Math.min(1, dt * 10);
    e.ph += dt * (4 + mv * 2.5);
    e.m.g.position.set(e.x, 0, e.z); e.m.g.rotation.y = e.rot;
    e.m.g.scale.setScalar((e.spawnT > 0 ? Math.max(0.05, 1 - e.spawnT / Math.max(0.35, e.spawnMax)) : 1) * e.sc);
    e.m.body.scale.y = e.act === 'wind' ? 0.78 : 1;
    e.m.body.rotation.y = e.act === 'stun' ? G.time * 6 : 0;
    if (e.tele) e.tele.position.set(e.x, 0.16, e.z);
    if (e.type === 'crawler') { e.m.body.position.y = e.act === 'lunge' ? 0.35 : Math.abs(Math.sin(e.ph * 2)) * 0.12; e.m.legs.forEach((l, i) => (l.rotation.x = Math.sin(e.ph * 2 + i * 1.6) * 0.6)); }
    else if (e.type === 'spitter') { e.m.body.position.y = Math.sin(e.ph) * 0.15; e.m.legs[0].scale.setScalar(1 + Math.sin(e.ph * 2) * 0.2 + (e.shoot < 0.4 ? 0.4 : 0)); }
    else if (e.type === 'brute') { e.m.body.position.y = Math.abs(Math.sin(e.ph)) * 0.1; e.m.body.rotation.z = Math.sin(e.ph) * 0.08; e.m.legs.forEach((l, i) => (l.rotation.x = Math.sin(e.ph + i * Math.PI) * 0.5 + (atCore && e.atk < 0.25 ? -1.2 : 0) + (e.act === 'charge' ? -0.9 : 0))); }
    if (e.bs || e.m.anim) BEST.look(e, dt);
  }
}

/* ---------------- player update ---------------- */
const keys = new Set();
let inputX = 0, inputZ = 0;
const ABL_FLY = (x, z) => { const i = tileAt(x, z); return i >= 0 && inMap[i] && hexes[hexOf[i]].state !== LOCKED; };
function updatePlayer(dt) {
  let ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  let iz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
  inputX = ix; inputZ = iz;
  const ti = tileAt(P.x, P.z), onC = ti >= 0 && cv[ti] > 0.5;
  const flying = ABL.flying() || DIOS.flying();
  if (ABL.move(dt)) { /* deslizamiento, gancho, salto o cohete */ }
  else if (DIOS.move(dt)) { /* cometa de Ur-Hesh */ }
  else if (P.dashT > 0) {
    P.dashT -= dt; P.vx = P.dashX * 23; P.vz = P.dashZ * 23;
    if (Math.random() < 0.8) emit(P.x, 0.6, P.z, 1, [0x5cf2c8, 0x2c3550], { speed: 0.5, up: 0.5, life: 0.35, grav: 0, size: 0.25 });
    if (ARS.gs('dashDanio')) for (const e of enemies) if (!P.dashHit.has(e) && Math.hypot(e.x - P.x, e.z - P.z) < e.r + 1) { P.dashHit.add(e); ARS.hit(e, (ARS.weaponDef()?.danio || 5) * ARS.C.escalaDanio * ARS.gs('dashDanio'), { kb: 8 }); }
  } else {
    const sp = P.speed * (1 + ARS.gs('velMov')) * (onC && !flying ? 0.82 : 1) * ABL.speedMul() * BEST.playerSpeed();
    P.vx = lerp(P.vx, ix * sp, Math.min(1, dt * 14)); P.vz = lerp(P.vz, iz * sp, Math.min(1, dt * 14));
  }
  // locked regions are walls of fog
  const nx = P.x + P.vx * dt, nz = P.z + P.vz * dt, pad = 0.35;
  const wk = flying ? ABL_FLY : walkableP, free = !wk(P.x, P.z);
  if (free || wk(nx + Math.sign(P.vx) * pad, P.z)) P.x = nx; else P.vx = 0;
  if (free || wk(P.x, nz + Math.sign(P.vz) * pad)) P.z = nz; else P.vz = 0;
  const up = onWall(P.x, P.z) ? 1.3 : 0, wasUp = P.hop > 0.6;
  P.hop = lerp(P.hop || 0, up, Math.min(1, dt * 14));
  if (wasUp && P.hop <= 0.6) emit(P.x, 0.2, P.z, 8, [0x8a6a4a, 0x5cf2c8], { speed: 2, up: 2, life: 0.4 }); // landing dust
  for (const c of cores) { const dx = P.x - c.x, dz = P.z - c.z, dd = Math.hypot(dx, dz), rr = c.r + 0.35; if (dd < rr) { P.x = c.x + (dx / (dd || 1)) * rr; P.z = c.z + (dz / (dd || 1)) * rr; } }
  for (const c of staticColliders) { const dx = P.x - c.x, dz = P.z - c.z, dd = Math.hypot(dx, dz), rr = c.r + 0.4; if (dd < rr) { P.x = c.x + (dx / (dd || 1)) * rr; P.z = c.z + (dz / (dd || 1)) * rr; } }
  if (!(P.dashT > 0 && ARS.gs('dashMuros')) && !flying) for (const n of nests) { const dx = P.x - n.x, dz = P.z - n.z, dd = Math.hypot(dx, dz), rr = n.r + 0.35; if (dd < rr) { P.x = n.x + (dx / (dd || 1)) * rr; P.z = n.z + (dz / (dd || 1)) * rr; } }
  const mv = Math.hypot(P.vx, P.vz);
  if (mv > 0.3) P.rot += angDiff(P.rot, Math.atan2(P.vx, P.vz)) * Math.min(1, dt * 14);
  P.walk += dt * mv * 1.6;
  playerMesh.position.set(P.x, 0, P.z);
  pParts.body.rotation.y = P.rot; pParts.body.position.y = Math.abs(Math.sin(P.walk)) * 0.1 + (P.hop || 0) + (P.air || 0) + (P.flyT > 0 ? 0.6 + Math.sin(G.time * 4) * 0.1 : 0); pParts.body.rotation.z = Math.sin(P.walk) * 0.06 * Math.min(1, mv / 4);
  pParts.ring.rotation.z += dt; pParts.body.visible = !(P.iframe > 0 && P.dashT <= 0 && Math.floor(G.time * 20) % 2 === 0);
  lantern.position.set(P.x + Math.sin(P.rot + 0.9) * 0.55, 2.2, P.z + Math.cos(P.rot + 0.9) * 0.55);
  updateHeldWeapon(dt);
  lantern.intensity = 6 + Math.sin(G.time * 13) * 0.4 + Math.sin(G.time * 7.3) * 0.4;
  P.iframe = Math.max(0, P.iframe - dt);
  const rg = P.regen + ARS.gs('regen'); if (rg > 0) ITM.heal(rg * dt);
  dashRecharge(dt); ABL.update(dt); ITM.update(dt); BMB.update(dt); DIOS.update(dt);
  P.corrTick -= dt;
  if (P.corrTick <= 0) {
    P.corrTick = 0.5;
    if (onC && P.dashT <= 0 && !flying && G.phase === 'invasion') { hurtPlayer((1.2 + G.wave * 0.3) * (1 - P.corrRes), 'corr'); emit(P.x, 0.2, P.z, 4, [0xd02a55, 0x8c4dff], { speed: 1.5, up: 3, life: 0.4 }); }
  }
}

/* ---------------- cores update (visuals, blight damage, essence) ---------------- */
function updateCores(dt) {
  for (let k = cores.length - 1; k >= 0; k--) {
    const c = cores[k], p = c.parts;
    p.crystal.rotation.y += dt * 0.8; p.crystal.position.y = p.baseY + Math.sin(G.time * 1.6 + k) * 0.15;
    p.shards.rotation.y -= dt * 1.4; p.shards.position.y = p.baseY + Math.sin(G.time * 1.6 + k + 1) * 0.2;
    c.hurtT = Math.max(0, c.hurtT - dt);
    if (c.born > 0) { c.born = Math.max(0, c.born - dt * 1.5); p.g.scale.setScalar(easeBack(1 - c.born)); }
    const hpf = c.hp / c.maxHp;
    p.crystalMat.emissive.setHex(c.hurtT > 0 ? 0xc0203a : c.choked ? 0x6a3a8a : 0x20c0a0); p.crystalMat.emissiveIntensity = 0.4 + hpf * 0.8;
    if (c.main) { coreLight.intensity = (c.hurtT > 0 ? 4 : 9) * (0.5 + hpf * 0.5) + Math.sin(G.time * 3) * 0.6; coreLight.color.setHex(c.hurtT > 0 ? 0xff3a5a : 0x5cf2c8); }
    if (G.state !== 'play') continue;
    // corrupted tiles touching the plaza drain the core and choke its essence
    c.tickT -= dt;
    if (c.tickT <= 0) {
      c.tickT = 0.5; let n = 0; for (const i of c.ring) if (corr[i] && cv[i] > 0.6) n++;
      c.choked = n > 0;
      if (n > 0) { hurtCore(c, n * (0.2 + G.wave * 0.035) * (c.main ? 1 : 0.7), 'blight'); if (Math.random() < 0.3) sfx('core'); if (c.hp <= 0) continue; }
    }
    // every core defends itself with a short ray: enough to hold off a few stragglers, not a full raid
    c.zapT = (c.zapT ?? rand(1)) - dt;
    if (c.zapT <= 0) {
      const range = c.main ? 7.5 : 5.5; let best = null, bd = range;
      for (const e of enemies) { const d = Math.hypot(e.x - c.x, e.z - c.z) - c.r; if (d < bd && e.spawnT <= 0) { bd = d; best = e; } }
      c.zapT = best ? (c.main ? 1.1 : 1.6) : 0.25;
      if (best) { damageEnemy(best, (c.main ? 12 : 7) * (1 + 0.2 * (G.wave - 1))); zap([{ x: c.x, z: c.z }, { x: best.x, z: best.z }], 0x7dfff0); sfx('zap'); }
    }
    if (G_CORE.regen > 0) c.hp = Math.min(c.maxHp, c.hp + G_CORE.regen * dt);
    if (G_CORE.aura > 0 && G.phase === 'invasion') {
      c.auraT -= dt;
      if (c.auraT <= 0) { c.auraT = 0.9 / G_CORE.aura; const i = c.ring.find((t) => corr[t]); if (i !== undefined) { purify(i, 4); emit(tx(i), 0.4, tz(i), 4, [0x5cf2c8], { speed: 1, up: 3, life: 0.4 }); } }
    }
    // essence: the game's currency, produced by every core that is not under attack or choked by the blight
    if (c.hurtT <= 0 && !c.choked && G.phase === 'invasion') {
      const v = coreRate(c) * dt; ECO.earn(P, 'nucleos', v); c.acc += v;
      if (c.acc >= 5) { c.acc -= 5; dmgNum(c.x, p.baseY + 2, c.z, '+5', 'ess'); if (Math.hypot(c.x - P.x, c.z - P.z) < 14) sfx('coin'); }
    }
  }
}
const essenceRate = () => cores.reduce((a, c) => a + (c.hurtT <= 0 && !c.choked ? coreRate(c) : 0), 0) + buildings.reduce((a, b) => a + (b.type === 'extractor' ? extractorRate(b) : 0), 0);
/* fase 6: producción con rendimientos decrecientes (data/economia.json) */
function coreRate(c) { const E = ECO.E.produccion, outs = cores.length - 1; return c.main ? E.nucleo * underdogNow().recursos : (E.baliza / (1 + E.decrecienteBalizas * Math.max(0, outs - 1))) * underdogNow().recursos; }
const underdogNow = () => ECO.underdog(P, () => claimedRegions());
function extractorRate(b) {
  if (!b.vein || b.vein.left <= 0) return 0;
  const X = ECO.E.extractor, all = buildings.filter((o) => o.type === 'extractor'), same = all.filter((o) => hexAt(o.x, o.z) === hexAt(b.x, b.z));
  const k = same.indexOf(b);
  return X.ritmo[b.lvl - 1] * Math.pow(X.decrecienteRegion, Math.max(0, k)) / (1 + X.decrecienteGlobal * Math.max(0, all.length - 1)) * underdogNow().recursos * (1 + ARS.gs('extraccion'));
}

/* ---------------- fx update ---------------- */
function updateFx(dt) {
  for (let k = rings.length - 1; k >= 0; k--) {
    const r = rings[k]; r.t += dt; const t = r.t / r.dur;
    r.m.scale.setScalar(Math.max(0.01, r.r * (1 - Math.pow(1 - Math.min(1, t), 3)))); r.m.material.opacity = Math.max(0, 1 - t) * 0.9;
    if (t >= 1) { scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); rings.splice(k, 1); }
  }
  for (let k = zaps.length - 1; k >= 0; k--) { const z = zaps[k]; z.t -= dt; z.line.material.opacity = Math.max(0, z.t / 0.18); if (z.t <= 0) { scene.remove(z.line); z.line.geometry.dispose(); z.line.material.dispose(); zaps.splice(k, 1); } }
  if (Math.random() < dt * 14) emit(camTarget.x + rand(-16, 16), rand(0.2, 2), camTarget.z + rand(-12, 12), 1, [0xff7a3a, 0xffb347], { speed: 0.4, up: 0.6, life: 2.4, grav: -0.3, size: 0.09 });
  for (const c of cores) if (Math.random() < dt * (c.main ? 6 : 2)) emit(c.x + rand(-2, 2), rand(1, 3), c.z + rand(-2, 2), 1, [0x5cf2c8, 0xa8fff0], { speed: 0.6, up: 1, life: 2, grav: -0.5, size: 0.1 });
  // motes drifting out of the fog
  if (Math.random() < dt * 10) {
    const x = camTarget.x + rand(-20, 20), z = camTarget.z + rand(-16, 12), i = tileAt(x, z);
    if (i < 0 || fogMask[i] > 120) emit(x, rand(2.6, 3.6), z, 1, [0x9a5cff, 0x5a2a8a, 0xd06aff], { speed: 0.3, up: 0.3, life: 3, grav: -0.15, size: 0.1 });
  }
  G.lineFlash = Math.max(0, (G.lineFlash || 0) - dt * 0.5);
  hexLineMat.uniforms.uFlash.value = G.lineFlash * G.lineFlash * 0.7;
  hexLineMat.uniforms.uOn.value = G.state === 'title' || G.state === 'over' ? 0 : 1;
  // build phase: every hexagon border shows and the fog thins out so the whole map reads at a glance
  const editing = inBuild() && (G.state === 'play' || G.state === 'paused');
  G.hexAll = lerp(G.hexAll || 0, editing ? 0.85 : 0, Math.min(1, dt * 6)); hexLineMat.uniforms.uAll.value = G.hexAll;
  fogLayers.forEach((f, k) => (f.uniforms.uAlpha.value = [0.95, 0.6][k] * (1 - 0.5 * G.hexAll)));
  hexLineMat.uniforms.uP.value.set(P.x, 0, P.z);
  updateParticles(dt); updateDmgNums(dt);
  G.shake = Math.max(0, G.shake - dt * 1.8); G.hurt = Math.max(0, G.hurt - dt * 1.6); G.flash = Math.max(0, G.flash - dt * 2.2);
  if (G.streakT > 0) { G.streakT = Math.max(0, G.streakT - dt); if (G.streakT === 0) endStreak(); }
  updateStreakFx(dt);
}

/* ---------------- camera ---------------- */
let titleAng = 0, titleShift = 0;
function updateCamera(dt) {
  if (G.state === 'title') {
    titleAng += dt * 0.06; const r = 26;
    titleShift = lerp(titleShift, document.getElementById('scr-menu').hidden ? 0 : 1, 1 - Math.exp(-dt * 3));
    const d = 5.5 * titleShift * Math.min(1.4, innerWidth / innerHeight / 1.78), ox = -Math.sin(titleAng) * d, oz = Math.cos(titleAng) * d; // camera-left of the core
    camTarget.set(0, 0, 0); camera.position.set(Math.cos(titleAng) * r + ox, 17, Math.sin(titleAng) * r + oz); camera.lookAt(ox, 1.5, oz);
    scene.fog.near = 30; scene.fog.far = 60; B.zoomNow = 1;
  } else {
    const k = 1 - Math.exp(-dt * 7), building = inBuild() && G.state !== 'over';
    B.zoomNow = lerp(B.zoomNow, building ? B.zoom : 1, 1 - Math.exp(-dt * 5)); const Z = B.zoomNow * (building ? 1 : COL.zoom());
    if (!building) B.yaw = Math.round(B.yaw / TAU) * TAU; // back to the normal view for the horde
    B.yawNow = lerp(B.yawNow, B.yaw, 1 - Math.exp(-dt * 8)); const oy = Math.sin(B.yawNow) * CAM_OFF.z * Z, oz = Math.cos(B.yawNow) * CAM_OFF.z * Z;
    camTarget.x = lerp(camTarget.x, building ? B.camX : P.x, k); camTarget.z = lerp(camTarget.z, building ? B.camZ : P.z, k);
    const s = SET.shake ? G.shake * G.shake * 0.8 : 0;
    camera.position.set(camTarget.x + oy + rand(-s, s), CAM_OFF.y * Z + rand(-s, s), camTarget.z + oz);
    scene.fog.near = 30 * Z; scene.fog.far = 60 * Z;
    const ext = 24 * Z; if (moon.shadow.camera.right !== ext) { Object.assign(moon.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext }); moon.shadow.camera.updateProjectionMatrix(); }
    camera.lookAt(camTarget.x, 0.6, camTarget.z);
  }
  moon.position.set(camTarget.x + 14, 30, camTarget.z + 6); moon.target.position.set(camTarget.x, 0, camTarget.z); moon.target.updateMatrixWorld();
}

/* ---------------- HUD ---------------- */
const hud = { hpFill: $('hp-fill'), hpText: $('hp-text'), xpFill: $('xp-fill'), lvl: $('lvl-badge'), wavePill: $('wave-pill'), timer: $('timer'), phase: $('phase-pill'), corePill: $('core-pill'), corePct: $('core-pct'), coreFill: $('core-fill'), coreWarn: $('core-warn'), nestMini: $('nest-mini'), rec: $('hb-rec'), streak: $('streak'), streakN: $('streak-n'), essText: $('essence-text'), essRate: $('essence-rate') };
function weaponView() {
  const w = P.loadout.weapon; if (!w) return null; const d = ARS.W[w.id];
  return { name: ARS.weaponName(w), icon: ico(d.icono), rar: d.rareza, clase: `${ARS.C.rarezas[d.rareza]} · ${ARS.C.nombres[d.clase]}`, clsColor: ARS.C.colores[d.clase], desc: `${d.efecto}\nDefinitivo: ${d.definitivo.nombre}` };
}
const gearView = (def, extra = {}) => def && { name: def.nombre, icon: ico(def.icono), rar: def.rareza, off: def.clase !== 'any' && def.clase !== ARS.cls(), desc: `${ARS.C.rarezas[def.rareza]} · ${ARS.C.nombres[def.clase]}\n${def.efecto}`, ...extra };
function itemViews() { return [...Object.keys(P.passives).map((id) => ({ name: PASSIVES[id].name, icon: PASSIVES[id].icon, n: P.passives[id], max: MAX_LV, desc: PASSIVES[id].desc })), ...ITM.views()]; }
function renderLoadout() {
  const L = P.loadout;
  renderLoadoutHud(L, { weapon: weaponView(), relic: L.relic && gearView(ARS.REL[L.relic.id]), accessories: L.accessories.map((a) => gearView(ARS.ACC[a.id], { level: a.nivel })), items: itemViews() });
}
const claimedRegions = () => hexes.filter((h) => h.state === CLAIMED).length;
let lastCoreHp = 0;
const corrPct = () => Math.round((ccount / Math.max(1, passCount)) * 100);
let zoneT = 0, zoneEl = null;
function updateHud(dt) {
  bombHudT -= dt; if (bombHudT <= 0) { bombHudT = 0.25; renderBombHud(); }
  zoneT -= dt; if (zoneT <= 0) { zoneT = 0.3; zoneEl ||= document.querySelector('#hud .hb-zone'); const zn = BIO.biomeName(P.x, P.z); if (zoneEl && zoneEl.textContent !== zn) zoneEl.textContent = zn; } // the biome the guardian stands in
  hud.hpFill.style.transform = `scaleX(${P.hp / P.maxHp})`; hud.hpText.textContent = `${Math.ceil(P.hp)} / ${P.maxHp}`;
  hud.xpFill.style.transform = `scaleX(${P.xp / P.xpNext})`; hud.lvl.textContent = P.level;
  const cf = mainCore.hp / mainCore.maxHp;
  hud.coreFill.style.transform = `scaleX(${cf})`; hud.corePct.textContent = Math.max(0, Math.ceil(cf * 100)) + '%';
  const ah = ABL.hudCds(); updateLoadoutHud(P.loadout, { dash: [P.dashCharges > 0 ? 0 : P.dashCd, dashCdMax()], ...ah.cds }, { dash: P.dashCharges, ...ah.charges });
  hud.essText.textContent = Math.floor(G.essence).toLocaleString('es');
  G.hudT -= dt; if (G.hudT > 0) return; G.hudT = 0.1;
  hud.corePill.classList.toggle('low', cf < 0.35);
  const opened = checkMilestones(P.loadout, { regiones: claimedRegions() });
  if (opened) { renderLoadout(); banner('Nueva ranura de accesorio', opened.texto, true, 2.4); sfx('level'); }
  const hitos = CH.CF.fuentes.hitosRegiones, reg = claimedRegions();
  while (P.cofres.hitos < hitos.length && reg >= hitos[P.cofres.hitos]) { P.cofres.hitos++; MUN.dropChest(P.x + 1.5, P.z, 'normal', `${hitos[P.cofres.hitos - 1]} regiones`, 1 + Math.round(ARS.gs('cofresHito'))); }
  const cb = $('chest-btn'); cb.hidden = P.cofres.n <= 0; $('chest-n').textContent = P.cofres.n; $('chest-pity').textContent = CH.pityDue() ? 'Épico garantizado' : `Épico en ${CH.pityLeft()}`;
  const coresHp = cores.reduce((a, c) => a + c.hp, 0);
  if (coresHp < lastCoreHp - 0.5) { hud.corePill.classList.remove('hurt'); void hud.corePill.offsetWidth; hud.corePill.classList.add('hurt'); }
  lastCoreHp = coresHp;
  const hurtOuts = cores.filter((c) => !c.main && c.hurtT > 0).length;
  hud.coreWarn.hidden = !hurtOuts; if (hurtOuts) hud.coreWarn.textContent = hurtOuts === 1 ? '¡Una baliza bajo ataque!' : `¡${hurtOuts} balizas bajo ataque!`;
  hud.essRate.textContent = `+${essenceRate().toFixed(1).replace('.', ',')}/s`;
  hud.wavePill.textContent = `Evolución ${Math.round((G.evo || 0) * 100)} %`;
  hud.timer.textContent = fmtTime(G.phase === 'calm' ? G.calmT : G.waveTime);
  hud.rec.textContent = REC.bestWave ? `Récord: horda ${REC.bestWave}` : 'Sin récord todavía';
  const ph = G.building ? ['CONSTRUYENDO', 'calm'] : inGrace() ? [`CALMA ${fmtTime(EV.gracia.duracion - G.waveTime)}`, 'calm'] : G.phase === 'invasion' ? ['INVASIÓN', ''] : G.phase === 'build' ? ['CONSTRUCCIÓN', 'calm'] : G.phase === 'calm' ? ['CALMA', 'calm'] : ['PURIFICANDO', 'purge'];
  hud.phase.textContent = ph[0]; hud.phase.className = 'pill phase ' + ph[1];
  hud.nestMini.textContent = G.phase !== 'invasion' ? '' : `${nests.length} ${nests.length === 1 ? 'nido' : 'nidos'} · amenaza ${G.wave} · ${G.bigActive ? `oleada ${G.bigN} en curso (${G.bigActive.alive})` : `gran oleada en ${fmtTime(G.bigT)}`}`;
}
let toastTimer = null;
function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200); }

/* minimap: the whole hex map */
const mm = $('minimap'), mctx = mm.getContext('2d');
const mmBuf = document.createElement('canvas'); mmBuf.width = mmBuf.height = GRID; const mbctx = mmBuf.getContext('2d'); const mmImg = mbctx.createImageData(GRID, GRID);
function drawMinimap() {
  const d = mmImg.data;
  for (let i = 0; i < NT; i++) {
    const o = i * 4;
    if (!inMap[i]) { d[o + 3] = 0; continue; }
    const st = hexes[hexOf[i]].state;
    if (st === LOCKED) { d[o] = 18; d[o + 1] = 15; d[o + 2] = 28; }
    else if (plaza[i]) { d[o] = 90; d[o + 1] = 92; d[o + 2] = 112; }
    else if (corr[i]) { const v = hash2(i, 3) > 0.8; d[o] = v ? 190 : 120; d[o + 1] = v ? 30 : 28; d[o + 2] = v ? 70 : 120; }
    else if (bless[i] > 0) { d[o] = 50; d[o + 1] = 170; d[o + 2] = 145; }
    else if (st === CLAIMED) { d[o] = 36; d[o + 1] = 96; d[o + 2] = 74; }
    else { d[o] = 44; d[o + 1] = 54; d[o + 2] = 36; }
    d[o + 3] = 255;
  }
  mbctx.putImageData(mmImg, 0, 0);
  const W = mm.width, c = W / 2, sc = (W / 2 - 2) / ((GRID * TILE) / 2);
  mctx.clearRect(0, 0, W, W); mctx.save(); mctx.beginPath(); mctx.arc(c, c, W / 2, 0, TAU); mctx.clip();
  mctx.fillStyle = '#08070f'; mctx.fillRect(0, 0, W, W);
  mctx.imageSmoothingEnabled = false; const full = GRID * TILE * sc; mctx.drawImage(mmBuf, c - full / 2, c - full / 2, full, full);
  mctx.fillStyle = '#ff4b6b'; for (const e of enemies) mctx.fillRect(c + e.x * sc - 1, c + e.z * sc - 1, 2, 2);
  const pulse = 2.5 + Math.sin(G.time * 6) * 1;
  for (const n of nests) { mctx.fillStyle = n.boss ? '#ffb347' : '#ff2a55'; mctx.beginPath(); mctx.arc(c + n.x * sc, c + n.z * sc, pulse + (n.boss ? 1.5 : 0), 0, TAU); mctx.fill(); mctx.strokeStyle = '#000'; mctx.lineWidth = 1; mctx.stroke(); }
  if (G.bigWarn && G.bigAt && G.bigT > 0) { mctx.strokeStyle = '#ff2a55'; mctx.lineWidth = 2; mctx.beginPath(); mctx.arc(c + G.bigAt[0] * sc, c + G.bigAt[1] * sc, 5 + pulse, 0, TAU); mctx.stroke(); }
  for (const b of buildings) { mctx.fillStyle = b.type === 'wall' ? '#a08a6a' : b.type === 'trap' ? '#6a6a7a' : '#a8fff0'; const s = b.size; mctx.fillRect(c + b.x * sc - s, c + b.z * sc - s, s * 2, s * 2); }
  for (const k of cores) { const s = k.main ? 4.5 : 3, x = c + k.x * sc, y = c + k.z * sc; mctx.fillStyle = k.hurtT > 0 ? '#ff6b7d' : '#5cf2c8'; mctx.beginPath(); mctx.moveTo(x, y - s); mctx.lineTo(x + s * 0.8, y); mctx.lineTo(x, y + s); mctx.lineTo(x - s * 0.8, y); mctx.fill(); }
  MUN.drawMini(mctx, c, sc, G.time);
  COL.drawMinimap(mctx, c, sc);
  const px = c + P.x * sc, pz = c + P.z * sc; mctx.save(); mctx.translate(px, pz); mctx.rotate(-P.rot + Math.PI);
  mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.moveTo(0, -4.5); mctx.lineTo(3.5, 3.5); mctx.lineTo(-3.5, 3.5); mctx.closePath(); mctx.fill(); mctx.strokeStyle = '#000'; mctx.stroke(); mctx.restore();
  mctx.restore();
}

/* off-screen markers: red for nests, teal for cores under attack */
const indLayer = $('indicators'); const indPool = [];
for (let k = 0; k < 16; k++) { const el = document.createElement('div'); el.className = 'ind'; el.hidden = true; indLayer.appendChild(el); indPool.push(el); }
function updateIndicators() {
  let k = 0;
  const marks = [];
  if (G.state === 'play' || G.state === 'levelup') {
    for (const n of nests) marks.push([n.x, n.z, n.boss ? 'boss' : '']);
    for (const c of cores) if (c.hurtT > 0) marks.push([c.x, c.z, 'core']);
    for (const g of groups) if (g.buried) marks.push([g.ex, g.ez, 'burrow']); else if (g.launched && g.n) marks.push([g.cx, g.cz, 'raid']);
    for (const p of parties) marks.push([p.x, p.z, 'expand']);
    marks.push(...COL.marks());
    if (G.bigWarn && G.bigAt && G.bigT > 0) marks.push([G.bigAt[0], G.bigAt[1], 'raid big']);
    marks.push(...MUN.marks());
    marks.push(...ANT.marks());
  }
  for (const [x, z, cls] of marks) {
    if (k >= indPool.length) break;
    const [sx, sy, sz] = toScreen(x, 1, z), W = innerWidth, H = innerHeight, m = 46;
    if (sz < 1 && sx > m && sx < W - m && sy > m + 60 && sy < H - m) continue;
    let dx = sx - W / 2, dy = sy - H / 2; if (sz > 1) { dx = -dx; dy = -dy; }
    const s = Math.min((W / 2 - m) / Math.abs(dx || 1e-3), (H / 2 - m) / Math.abs(dy || 1e-3));
    const el = indPool[k++]; el.hidden = false; el.className = 'ind ' + cls;
    el.style.transform = `translate(${W / 2 + dx * s}px, ${H / 2 + dy * s}px) rotate(${Math.atan2(dy, dx)}rad)`;
  }
  for (; k < indPool.length; k++) indPool[k].hidden = true;
}

let bannerTimer = null;
function banner(title, sub = '', good = false, dur = 2) {
  const b = $('banner'); b.querySelector('h2').textContent = title; b.querySelector('p').textContent = sub;
  b.className = 'show' + (good ? ' good' : ''); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => (b.className = good ? 'good' : ''), dur * 1000);
}

/* ---------------- game flow ---------------- */
function clearEntities() {
  ARS.clear(); ABL.clear(); ITM.clear(); BMB.clear(); DIOS.clear(); ANT.clear(); COL.clear(); const ch = $('circ-hud'); if (ch) ch.remove();
  for (const b of buildings) scene.remove(b.parts.g); buildings = []; solid.set(BIO.blocked); tileB.fill(null); // trees, ruins and landmarks block like buildings
  leaveBuildUi();
  for (let k = enemies.length - 1; k >= 0; k--) killEnemy(enemies[k], k, false);
  for (const n of nests) scene.remove(n.m.g); nests = [];
  for (const list of [bolts, ebullets, shells, gems]) for (const o of list) scene.remove(o.m);
  for (const g of groups) { if (g.crack) scene.remove(g.crack); if (g.buried) for (const e of g.buried) enemyPool[e.type].push(e.m); }
  bolts = []; ebullets = []; shells = []; gems = []; groups = []; parties = []; spores = []; BEST.clear();
  for (const r of rings) scene.remove(r.m); rings = []; for (const z of zaps) scene.remove(z.line); zaps = [];
}
/* home region claimed, the six around it open, the rest under fog */
function initMap() {
  for (const c of [...cores]) if (!c.main) { scene.remove(c.parts.g); cores.splice(cores.indexOf(c), 1); }
  if (!mainCore) addCore(0, 0, true);
  Object.assign(mainCore, { hp: mainCore.maxHp, hurtT: 0, choked: false, acc: 0 });
  healthy.set(healthy0);
  for (const h of hexes) { h.state = h.ring === 0 ? CLAIMED : h.ring === 1 ? WILD : LOCKED; h.fogA = h.state === LOCKED ? 0.82 : 0; writeFogHex(h); }
  G_CORE.regen = 0; G_CORE.aura = 0; seedVeins();
  resetCorruption(); refreshPassable(); recomputePlazas(); refreshFlow(); colorHexLines(); rewriteAllTiles();
}
function newGame() {
  for (const m of titleNests) scene.remove(m.g); titleNests.length = 0;
  clearEntities(); initMap(); resetPlayer(); mainCore.maxHp = 1000; mainCore.hp = mainCore.maxHp; DIOS.newRun(); ANT.newRun(); ARS.equipWeapon(ARS.makeWeapon(ANT.startWeapon(), 'normal'));
  lastCoreHp = mainCore.hp;
  Object.assign(G, { evo: EV.evolucion.inicial, building: false, pollTotal: 0, pollution: 0, nestT: 0, graceOn: false, state: 'play', phase: 'build', wave: 0, time: 0, waveTime: 0, calmT: 0, kills: 0, nestsKilled: 0, nestsKilled_wave: 0, nestQuota: 0, nestsSpawned: 0, pendingNests: 0, posts: 0, streak: 0, streakT: 0, pendingLevels: 0, blessing: false, shake: 0, hurt: 0, essence: 0, firstRaid: false, recorded: false, dmgTaken: {}, coreDmg: {}, history: [], bestStreak: 0, built: 0 });
  setRecapPlaying(false);
  camTarget.set(P.x, 0, P.z);
  ['gameover', 'pause', 'levelup'].forEach((id) => ($(id).hidden = true)); G.broke = false;
  hideMenu();
  $('hud').hidden = false; renderLoadout(); renderCircHud();
  MUN.reset();
  G.essence = 260; enterBuild(); // enough to ring the core with walls, or a few towers: your call
  banner('Defiende el núcleo', 'Construye tus primeras defensas', true, 2.2);
}
function gameOver(reason) {
  if (G.state === 'over') return;
  G.state = 'over'; $('hud').hidden = true; $('calm-timer').hidden = true; leaveBuildUi();
  $('go-title').textContent = reason === 'core' ? 'El núcleo ha sido corrompido' : reason === 'dios' ? 'Ur-Hesh se ha cobrado la partida' : 'La guardiana ha caído';
  $('go-sub').textContent = reason === 'core' ? 'La plaga cubrió el núcleo de vida. El páramo se apaga.' : reason === 'dios' ? 'Lo apostaste todo y el Dios Bajo la Hierba ganó. Volverá a esperarte.' : 'Sin nadie que lo defienda, el núcleo no resistirá mucho más.';
  snapTerritory(reason === 'core' ? 'El núcleo cae' : 'La guardiana cae');
  const maxReg = Math.max(...G.history.map((h) => h.claimed));
  const prevBest = REC.bestWave; recordRun();
  const S = [['Tiempo', 'hourglass', Math.floor(G.time), fmtTime, '#ffd36a'], ['Nivel', 'bolt', P.level, null, '#ffb347'], ['Regiones máximas', 'hex', maxReg, null, '#5cf2c8'], ['Nidos destruidos', 'nest', G.nestsKilled, null, '#ff3d68'],
    ['Enemigos abatidos', 'crawler', G.kills, null, '#9a62ff'], ['Mejor racha', 'nova', G.bestStreak || 0, (v) => 'x' + v, '#ff9a3a'], ['Defensas construidas', 'tower', G.built || 0, null, '#9be86a'], ['Corrupción final', 'purge', corrPct(), (v) => v + '%', '#c07bff']];
  $('go-stats').innerHTML = S.map(([l, ic, , , c], i) => `<div class="go-stat" style="--i:${i};--sc:${c}"><img src="${iconURL(ic)}" alt=""><b id="go-s${i}">0</b><span>${l}</span></div>`).join('');
  S.forEach(([, , v, f], i) => countUp($('go-s' + i), v, f ? (x) => f(Math.round(x)) : undefined, 1000, 450 + i * 60));
  countUp($('go-wave'), G.wave, undefined, 900, 250);
  $('go-wave-sub').textContent = G.wave > prevBest && G.wave > 1 ? '¡Tu mejor marca!' : `Récord: horda ${REC.bestWave}`;
  countUp($('go-seeds'), P.antig?.halladas || 0, (x) => Math.round(x), 1100, 500);
  $('go-seed-total').textContent = `Senda: ${ANT.senda().titulo} · ${ANT.bag()} en la bolsa para el círculo`;
  const ash = $('go-ash'); if (!ash.childElementCount) ash.innerHTML = Array.from({ length: 26 }, () => `<i style="--x:${(Math.random() * 100).toFixed(1)}%;--s:${(2 + Math.random() * 4).toFixed(1)}px;--d:${(6 + Math.random() * 8).toFixed(1)}s;--t:${(-Math.random() * 12).toFixed(1)}s;--dx:${(Math.random() * 80 - 40).toFixed(0)}px"></i>`).join('');
  $('go-scrub').max = G.history.length - 1; buildRecapBars(); drawRecap(0); setTimeout(() => setRecapPlaying(true), 400);
  const rec = $('go-record'); rec.hidden = !(G.wave > prevBest && G.wave > 1); rec.textContent = `¡Nuevo récord: horda ${G.wave}!`;
  $('gameover').hidden = false; sfx('lost'); setTimeout(() => $('btn-retry').focus({ preventScroll: true }), 50);
  for (const el of indPool) el.hidden = true;
}
function countUp(el, to, fmt = (v) => Math.round(v).toLocaleString('es'), dur = 1000, delay = 0) {
  el.textContent = fmt(0); const t0 = performance.now() + delay;
  const step = (t) => { const k = clamp((t - t0) / dur, 0, 1); el.textContent = fmt(to * (1 - Math.pow(1 - k, 3))); if (k < 1 && !$('gameover').hidden) requestAnimationFrame(step); else el.textContent = fmt(to); };
  requestAnimationFrame(step);
}
function togglePause(force) {
  if (G.state === 'play' && force !== false) { G.state = 'paused'; renderPause(); $('pause').hidden = false; $('btn-resume').focus({ preventScroll: true }); }
  else if (G.state === 'paused' && force !== true) { G.state = 'play'; $('pause').hidden = true; PANELS.forEach((id) => ($(id).hidden = true)); }
}
function recordRun() {
  if (G.recorded || G.wave < 1) return; G.recorded = true;
  REC.runs++; REC.bestWave = Math.max(REC.bestWave, G.wave); REC.bestTime = Math.max(REC.bestTime, Math.floor(G.time));
  REC.bestLevel = Math.max(REC.bestLevel, P.level); REC.nests += G.nestsKilled; REC.kills += G.kills;
  REC.top = [...(REC.top || []), { w: G.wave, t: Math.floor(G.time), k: G.kills, n: G.nestsKilled, l: P.level }].sort((a, b) => b.w - a.w || b.k - a.k).slice(0, 6);
  saveJSON('un.records', REC);
}

/* ---------------- start flow: tap screen → main menu → run ---------------- */
const PANELS = ['scr-arsenal', 'scr-guide', 'scr-settings'];
function leaveBuildUi() { cancelPlace(); selectBuilding(null); if (B.grid) B.grid.visible = false; document.body.classList.remove('building'); $('build-ui').hidden = true; }
function hideMenu() { ['scr-menu', 'topbar', 'credits-line', ...PANELS].forEach((id) => ($(id).hidden = true)); }
const titleFor = (w) => (w < 3 ? 'Guardiana novata' : w < 6 ? 'Guardiana del páramo' : w < 10 ? 'Azote de la plaga' : 'Leyenda del núcleo');
function renderMenuStats() {
  const r = REC, top = r.top || [];
  $('menu-top').innerHTML = top.length
    ? top.map((x, i) => `<li class="gb-run r${i + 1}"><span class="gb-rank">${i + 1}</span><span><b>Horda ${x.w}</b><small>${fmtTime(x.t)} · nivel ${x.l} · ${x.n} ${x.n === 1 ? 'nido' : 'nidos'}</small></span><span class="gb-k">${x.k.toLocaleString('es')}<small>bajas</small></span></li>`).join('')
    : '<li class="gb-empty"><b>Aún no hay partidas</b>Juega una y tu mejor resultado aparecerá aquí.</li>';
  $('menu-stats').innerHTML = [['Partidas', r.runs], ['Mejor horda', r.bestWave], ['Nidos destruidos', r.nests], ['Enemigos abatidos', r.kills]]
    .map(([l, v]) => `<div><b>${(+v || 0).toLocaleString('es')}</b><span>${l}</span></div>`).join('');
  $('pill-best').textContent = ANT.state().halladas.toLocaleString('es'); $('pill-wave').textContent = 'Horda ' + r.bestWave;
  const goal = r.bestWave + 1;
  $('goal-title').textContent = r.bestWave ? `Llega a la horda ${goal}` : 'Supera tu primera horda';
  $('goal-num').textContent = `${r.bestWave} / ${goal}`; $('goal-bar').style.width = (r.bestWave / goal) * 100 + '%';
  const sd = ANT.senda(), C = ANT.state();
  $('side-up').textContent = `${C.bolsa.length ? C.bolsa.length + ' por sacrificar · ' : ''}${sd.titulo}`;
  $('gh-stats').innerHTML = ANT.EJ.map((e) => `<div class="gh-stat"><img src="assets/iconos/${e.icono}.svg" alt="" style="filter:drop-shadow(0 0 2px ${e.color})"><span>${e.nombre}</span><b class="${C.ejes[e.id] ? 'up' : ''}">${C.ejes[e.id]}</b></div>`).join('');
  $('tb-title').textContent = sd.clases.length ? sd.titulo : titleFor(r.bestWave);
}
function showMenu() {
  G.state = 'title'; PANELS.forEach((id) => ($(id).hidden = true));
  $('scr-menu').hidden = false; $('topbar').hidden = false; $('credits-line').hidden = false;
  renderMenuStats(); syncSoundBtn(); drawVelaTo('tb-portrait');
  setTimeout(() => document.querySelector('.gm-play')?.focus({ preventScroll: true }), 30);
}
function openPanel(id) {
  if (G.state === 'title') $('scr-menu').hidden = true;
  PANELS.forEach((p) => ($(p).hidden = p !== id));
  setTimeout(() => $(id).querySelector('[data-back], #gd-next')?.focus({ preventScroll: true }), 30);
}
function closePanel() {
  PANELS.forEach((p) => ($(p).hidden = true));
  if (G.state === 'paused') { renderPause(); $('btn-resume').focus({ preventScroll: true }); } else showMenu();
}
function leaveTap() {
  if ($('tap-start').hidden) return;
  initAudio(); applySound(); $('tap-start').hidden = true; showMenu(); sfx('level');
}
function backToMenu() {
  if (G.state === 'play' || G.state === 'paused' || G.state === 'levelup') recordRun();
  ['gameover', 'pause', 'levelup', 'hud', 'calm-timer'].forEach((id) => ($(id).hidden = true));
  for (const el of indPool) el.hidden = true;
  clearEntities(); seedTitleScene(); rebuildBlades();
  G.state = 'title'; G.hurt = 0; G.flash = 0; showMenu();
}
function applySound() { Snd.muted = !SET.sound; if (Snd.master) Snd.master.gain.value = Snd.muted ? 0 : 0.32; syncSoundBtn(); }
function syncSoundBtn() { $('btn-sound').textContent = SET.sound ? 'Sonido: sí' : 'Sonido: no'; $('set-sound').checked = SET.sound; }
/* arsenal: one encyclopedia with four tabs */
const SWARM_INFO = [
  ['crawler', 'Rastrero', 'Rápido', 'Corre en manada. Se agacha un instante, parpadea en rojo y salta sobre ti.'],
  ['spitter', 'Escupidor', 'A distancia', 'Se mueve de lado y dispara a donde vas a estar. Desde la horda 4, en ráfagas de tres.'],
  ['brute', 'Bruto', 'Duro', 'Marca una franja roja y carga en línea recta. Si falla, queda aturdido. Golpea núcleos y defensas.'],
  ['nest', 'Nido', 'Objetivo', 'Cría enemigos y extiende la corrupción. Evoluciona, se expande y entra en frenesí. Destrúyelo y ganarás una baliza.'],
  ['nest', 'Colmena Madre', 'Jefe · cada 5 hordas', 'Un nido enorme y dorado que cría brutos y aguanta mucho más.'],
];
SWARM_INFO.push(...BEST.info(), BEST.affixInfo());
const ARS_MENU = {
  weapons: { lead: 'Solo llevas <b>un arma</b> y ella decide tu clase. Salen de los cofres con un <b>prefijo aleatorio</b>, y cada una trae su <b>definitivo</b> (R).', c: 'var(--c-teal)', items: () => Object.values(ARS.W).map((w) => [ico(w.icono), w.nombre, `${ARS.C.rarezas[w.rareza]} · ${ARS.C.nombres[w.clase]}`, `${w.efecto}. Definitivo: ${w.definitivo.nombre}.`]) },
  relics: { lead: 'Accesorios (5 ranuras, hasta 7) y reliquias (1). Los de clase solo rinden con un arma de esa clase; los universales siempre. Un accesorio repetido sube de nivel.', c: 'var(--c-violet)', items: () => [...Object.values(ARS.REL), ...Object.values(ARS.ACC)].map((a) => [ico(a.icono), a.nombre, `${ARS.C.rarezas[a.rareza]} · ${ARS.C.nombres[a.clase]}`, a.efecto]) },
  builds: { lead: 'Se construyen en cualquier momento pulsando <b>B</b>, con la <b>esencia</b> de tus núcleos y suben hasta nivel 3. Cuántas puedes tener depende de tus regiones, y <b>cada estructura nueva cuesta más</b> que la anterior.', c: 'var(--c-green)', items: () => [[POST.icon, POST.name, '1 por nido destruido', POST.desc], ...DEF_KEYS.map((k) => [DEF[k].icon, DEF[k].name, `Desde ${DEF[k].cost[0]} de esencia`, DEF[k].desc])] },
  antiguas: { lead: 'Reliquias antiguas: se encuentran en el mapa y se sacrifican en el <b>Círculo antiguo</b> (V). Cada una despierta uno o dos ejes del círculo.', c: 'var(--c-green)', items: () => ANT.D.lista.map((r) => [ico(r.icono), r.nombre, `${ARS.C.rarezas[r.rareza]} · ${Object.entries(r.afinidad).map(([k, v]) => `+${v} ${ANT.EJ.find((e) => e.id === k).nombre}`).join(' · ')}`, r.lore]) },
  swarm: { lead: 'Conoce a la plaga antes de que ella te conozca a ti.', c: 'var(--c-crimson)', items: () => SWARM_INFO },
};
function buildArsenal(tab = 'weapons') {
  const a = ARS_MENU[tab];
  $('ars-tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $('ars-lead').innerHTML = a.lead;
  $('ars-list').innerHTML = a.items().map(([icon, name, tag, desc]) => `<div class="acard" style="--ac:${a.c}"><span><img src="${icon.includes('/') ? icon : iconURL(icon)}" alt=""></span><div><b>${name}</b><em>${tag}</em><p>${desc}</p></div></div>`).join('');
}
$('ars-tabs').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { buildArsenal(b.dataset.tab); sfx('pickup'); }));

/* =====================================================================
   GUIDE — chapters with an illustrated slide each step
   ===================================================================== */
const GCH = [
  { name: 'Lo básico', ico: 'bond', c: '#2fd3a8', bg: '#1d4a40' },
  { name: 'La horda', ico: 'nest', c: '#ff4d6d', bg: '#4a1a2c' },
  { name: 'El territorio', ico: 'hex', c: '#9a5cff', bg: '#2c1f52' },
  { name: 'El enjambre', ico: 'crawler', c: '#ff9a3a', bg: '#4a2a14' },
  { name: 'Construcción', ico: 'tower', c: '#6fd24a', bg: '#1f4218' },
  { name: 'Reliquias', ico: 'purge', c: '#4f8bff', bg: '#1d2a5a' },
];
// art items: [icon, x%, y%, size px, label, class] or {t: 'big'|'chip'|'key'|'hex', v, x, y, c}
const GUIDE = [
  { ch: 0, title: 'Defiende el núcleo de vida', lead: 'El <b>núcleo de vida</b> está en el centro del páramo. Si se apaga, la partida termina. Vela, la guardiana, es la única que puede salvarlo.',
    pts: [['dash', 'Muévete con <b>WASD</b>. Tus armas disparan solas.'], ['bond', 'El núcleo genera <b>esencia</b> y se defiende con un rayo corto, pero no aguanta solo.'], ['heart', 'Si Vela cae, también se acaba la partida: cuida tu vida.']],
    art: [['bond', 50, 42, 120, 'Núcleo de vida', 'pulse'], ['vela', 25, 74, 80, 'Vela', 'bob'], ['crawler', 80, 72, 56, '', 'bob'], ['crawler', 72, 18, 44, '', 'bob']] },
  { ch: 0, title: 'Embestida y definitivo', lead: 'Dos botones que te sacarán de más de un apuro.',
    pts: [['dash', '<b>Embestida</b> (Espacio): un acelerón en el que nada te toca. Úsala para esquivar cargas.'], ['purge', '<b>Definitivo</b> (R): se carga haciendo daño. Al lanzarlo arrasa, empuja al enjambre y limpia la corrupción.'], ['hourglass', 'La barra del definitivo está bajo tu arma, abajo en el centro.']],
    art: [['dash', 30, 40, 96, '', 'bob'], { t: 'key', v: 'Espacio', x: 30, y: 72 }, ['purge', 70, 40, 110, '', 'pulse'], { t: 'key', v: 'R', x: 70, y: 72 }] },
  { ch: 0, title: 'Cristales y niveles', lead: 'Los enemigos sueltan <b>cristales</b>. Recógelos para subir de nivel y elegir una mejora.',
    pts: [['salt', 'Pasa cerca de los cristales: se acercan solos.'], ['edge', 'Cada nivel eliges 1 de 3 cartas: armas nuevas, mejoras o reliquias.'], ['bolt', 'Hasta <b>4 armas</b> y <b>5 reliquias</b>, cada una hasta nivel 5.']],
    art: [['salt', 22, 30, 44, '', 'bob'], ['salt', 38, 62, 36, '', 'bob'], ['salt', 16, 70, 40, '', 'bob'], ['vela', 52, 46, 84, '', ''], { t: 'chip', v: '¡Nivel 3!', x: 52, y: 16 }, ['bolt', 80, 30, 52, 'Arma', ''], ['heart', 80, 68, 52, 'Reliquia', '']] },
  { ch: 1, title: 'Hordas y nidos', lead: 'Cada horda trae <b>nidos</b>: uno en la primera y uno más en cada horda. Brotan en las regiones de alrededor y no paran de criar.',
    pts: [['nest', 'Los nidos extienden la corrupción y sueltan enemigos.'], ['trophy', 'La horda termina cuando destruyes todos sus nidos y acabas con el enjambre.'], ['potion', 'Al terminar, la corrupción retrocede, Vela se cura y eliges una bendición.']],
    art: [['nest', 20, 44, 56, 'Horda 1', 'bob'], ['nest', 50, 44, 72, 'Horda 2', 'bob'], ['nest', 80, 44, 92, 'Horda 3', 'bob'], { t: 'chip', v: '+1 nido por horda', x: 50, y: 82 }] },
  { ch: 1, title: 'Destruye los nidos', lead: 'Cada nido que destruyes te da <b>una baliza</b> para colocar entre hordas.',
    pts: [['bond', 'La baliza reclama la región donde la pongas y genera esencia.'], ['hex', 'Solo una por región, y junto a tu territorio. Al ponerla se abren las regiones vecinas.'], ['crawler', 'Al morir el nido, sus crías salen de los restos y van a por tus núcleos.']],
    art: [['nest', 24, 46, 96, 'Nido', 'pulse'], { t: 'chip', v: '→', x: 50, y: 46 }, ['bond', 76, 46, 96, '+1 baliza', 'bob'], ['crawler', 64, 80, 40, '', 'bob'], ['crawler', 88, 78, 40, '', 'bob']] },
  { ch: 1, title: 'Frenesí', lead: 'Cuando a un nido le queda poca vida, se defiende con todo.',
    pts: [['nest', 'Endurece su <b>caparazón</b> unos segundos y apenas recibe daño.'], ['brute', 'Suelta crías y llama a todo el enjambre cercano.'], ['purge', 'Lanza <b>ondas de choque</b>: el anillo rojo avisa justo antes. Aléjate.']],
    art: [{ t: 'hex', x: 50, y: 48, c: 'rgba(255,77,109,.25)', s: 230 }, ['nest', 50, 48, 120, '', 'pulse'], { t: 'chip', v: '35% de vida', x: 50, y: 84 }] },
  { ch: 2, title: 'Regiones y niebla', lead: 'El páramo son <b>37 regiones hexagonales</b>. Empiezas con la tuya y solo puedes pisar las seis de alrededor.',
    pts: [['hex', 'Turquesa: tus regiones. Violeta: la frontera. Oscuro: niebla.'], ['nest', 'Los nidos se abren paso entre la niebla.'], ['bond', 'Al colocar balizas, la niebla se levanta y tu territorio crece.']],
    art: [{ t: 'hex', x: 50, y: 50, c: '#2fd3a8' }, { t: 'hex', x: 50, y: 25, c: '#6a3ac8' }, { t: 'hex', x: 50, y: 75, c: '#6a3ac8' }, { t: 'hex', x: 29, y: 37, c: '#6a3ac8' }, { t: 'hex', x: 71, y: 37, c: '#6a3ac8' }, { t: 'hex', x: 29, y: 63, c: '#6a3ac8' }, { t: 'hex', x: 71, y: 63, c: '#6a3ac8' }, { t: 'hex', x: 8, y: 50, c: '#141024' }, { t: 'hex', x: 92, y: 50, c: '#141024' }, { t: 'hex', x: 8, y: 24, c: '#141024' }, { t: 'hex', x: 92, y: 76, c: '#141024' }, ['bond', 50, 50, 44, '', 'pulse']] },
  { ch: 2, title: 'La corrupción', lead: 'La plaga avanza <b>casilla a casilla</b> hacia tus núcleos, siguiendo los mismos caminos que el enjambre.',
    pts: [['nova', 'Pisarla quema a Vela y la frena.'], ['purge', 'Límpiala con el definitivo, la Nova Sagrada, las bombas o el Faro Purificador.'], ['bond', 'Si toca la plaza de un núcleo, le hace daño y deja de dar esencia.']],
    art: [{ t: 'chip', v: 'Corrupción', x: 26, y: 22, c: '#ff4d6d' }, ['nest', 22, 56, 80, '', 'pulse'], ['purge', 58, 56, 72, '', 'bob'], ['bond', 84, 56, 72, '', '']] },
  { ch: 2, title: 'Esencia y balizas perdidas', lead: 'Tu núcleo y tus balizas generan <b>esencia</b> durante cada horda, mientras no los ataquen ni los rodee la corrupción.',
    pts: [['essence', 'La esencia se gasta en defensas entre hordas.'], ['nest', 'Si el enjambre destruye una baliza, se convierte en un nido.'], ['heart', 'Si cae el núcleo de vida, se acaba todo.']],
    art: [['essence', 50, 42, 120, '', 'bob'], { t: 'chip', v: '+1,5 / s', x: 50, y: 80, c: '#ffd36a' }] },
  { ch: 3, title: 'Conoce al enjambre', lead: 'Tres tipos de crías, y todas avisan antes de atacar.',
    pts: [['crawler', '<b>Rastrero</b>: rápido; se agacha y salta sobre ti.'], ['spitter', '<b>Escupidor</b>: mantiene la distancia y apunta a donde vas.'], ['brute', '<b>Bruto</b>: marca una franja roja y carga. Esquívala y quedará aturdido.']],
    art: [['crawler', 20, 46, 72, 'Rastrero', 'bob'], ['spitter', 50, 46, 80, 'Escupidor', 'bob'], ['brute', 80, 46, 96, 'Bruto', 'bob']] },
  { ch: 3, title: 'Ataques organizados', lead: 'El enjambre no ataca al azar: elige el núcleo que más le conviene y marcha en grupo.',
    pts: [['crawler', 'Cada nido tiene guarnición y manda <b>grupos de ataque</b>: flechas naranjas.'], ['trophy', 'Desde la horda 3, algunos excavan y salen junto al núcleo de vida: flecha amarilla.'], ['nest', 'Los nidos viejos evolucionan y mandan colonos a fundar nidos nuevos: flecha violeta.']],
    art: [{ t: 'chip', v: '➤ Ataque', x: 30, y: 26, c: '#ff9a3a' }, { t: 'chip', v: '➤ Excavan', x: 70, y: 46, c: '#ffd36a' }, { t: 'chip', v: '➤ Colonos', x: 34, y: 70, c: '#c07bff' }, ['bond', 80, 80, 56, '', 'pulse']] },
  { ch: 3, title: 'La plaga se impacienta', lead: 'Si tardas demasiado en una horda, el enjambre se enfada. Más tiempo de margen cuantos más nidos trae.',
    pts: [['hourglass', 'Pasado el margen, aparece un aviso y la presión no deja de subir.'], ['brute', 'Los ataques son más grandes, más frecuentes y la corrupción corre más.'], ['bond', 'Esperar tras tus muros no funciona: ve a por los nidos.']],
    art: [['hourglass', 50, 42, 120, '', 'pulse'], { t: 'chip', v: 'Presión ×3', x: 50, y: 82, c: '#ff4d6d' }] },
  { ch: 4, title: 'Fase de construcción', lead: 'Al empezar el mundo está quieto para que montes tu base. Luego pulsa <b>B</b> cuando quieras para <b>construir</b>: el mundo sigue, a cámara lenta.',
    pts: [['tower', 'Elige una defensa en la tienda y colócala sobre la cuadrícula.'], ['gear', 'Arrastra para mover; toca un edificio para mejorarlo o venderlo.'], ['trophy', 'Pulsa <b>¡Empezar!</b> cuando estés listo. Tendrás unos minutos de calma.']],
    art: [['tower', 14, 44, 60, '50', ''], ['mortar', 32, 44, 60, '90', ''], ['beacon', 50, 44, 60, '70', ''], ['wall', 68, 44, 60, '3', ''], ['trap', 86, 44, 60, '30', ''], { t: 'chip', v: '¡Empezar horda!', x: 50, y: 82, c: '#6fd24a' }] },
  { ch: 4, title: 'Defensas y límites', lead: 'Las defensas protegen tus núcleos, pero la victoria sigue siendo cosa de Vela.',
    pts: [['tower', 'Torres y morteros no dañan nidos: solo Vela puede destruirlos.'], ['wall', 'Vela salta sus muros; el enjambre los rodea o los rompe.'], ['hex', 'Cuantas más regiones reclamas, más defensas puedes tener.']],
    art: [['tower', 30, 42, 100, 'Torre', 'bob'], ['wall', 62, 52, 64, '', ''], ['wall', 74, 52, 64, '', ''], ['vela', 68, 26, 64, '¡Salto!', 'bob']] },
  { ch: 4, title: '¿Más balizas o mejor defensa?', lead: 'Cada baliza da esencia, pero es un punto más que defender. Y <b>cada estructura nueva cuesta más</b> que la anterior.',
    pts: [['essence', 'Muchas balizas: más esencia por horda, pero un territorio grande y difícil de cubrir.'], ['wall', 'Pocas balizas: menos esencia, pero una zona pequeña y bien protegida.'], ['nest', 'Una baliza que cae se convierte en nido. Tú decides cuánto arriesgar.']],
    art: [['bond', 26, 40, 84, 'Baliza', 'bob'], { t: 'chip', v: '+0,75/s', x: 26, y: 78, c: '#ffd36a' }, ['tower', 74, 40, 84, '', ''], { t: 'chip', v: '50 → 65 → 80', x: 74, y: 78, c: '#ff9a3a' }] },
  { ch: 5, title: 'Racha', lead: 'Encadena bajas en menos de 2,5 segundos y la racha subirá de nivel con su propio color.',
    pts: [['bolt', 'Racha, <b>¡Imparable!</b>, <b>¡Masacre!</b> y <b>¡Leyenda!</b>'], ['nova', 'Cada nivel nuevo trae un destello y un anillo alrededor de Vela.'], ['essence', 'Una racha de x10 o más te da esencia al terminar.']],
    art: [{ t: 'big', v: '×25', x: 50, y: 42 }, { t: 'chip', v: '¡Masacre!', x: 50, y: 78, c: '#ff4d6d' }] },
  { ch: 5, title: 'Reliquias antiguas', lead: 'Vela se hace más fuerte con <b>reliquias antiguas</b>. Brillan con un haz de luz: síguelo.',
    pts: [['nest', 'Las sueltan élites, jefes y nidos. La Colmena Madre siempre deja una.'], ['hex', 'Las <b>ruinas</b> aparecen en el mapa: quédate dentro para excavar mientras despiertan sus guardianes.'], ['trophy', 'Las <b>hazañas</b> (bajas, nidos, rachas, aguantar sin golpes…) también regalan una.']],
    art: [['purge', 34, 44, 110, '', 'pulse'], ['nest', 74, 40, 70, '', 'bob'], { t: 'chip', v: '¡Reliquia antigua!', x: 50, y: 84, c: '#ffd36a' }] },
  { ch: 5, title: 'El Círculo antiguo', lead: 'Pulsa <b>V</b> para abrir el círculo y sacrificar reliquias. Se guarda entre partidas.',
    pts: [['bolt', 'Seis ejes: Furia, Puntería, Arcano y Legión deciden tu <b>senda</b> (tu clase); Viento y Raíz te hacen más ágil y resistente.'], ['nova', 'Cada eje despierta <b>sellos</b> a 5, 12, 20 y 30 puntos. Los de 20 desatan poderes propios.'], ['hex', 'El círculo tiene capacidad limitada: si está lleno, lo nuevo resta del eje opuesto. Así puedes cambiar de senda.']],
    art: [['hex', 50, 44, 130, '', 'pulse'], { t: 'key', v: 'V', x: 50, y: 84 }] },
];
const GD = { i: 0, then: null, seen: new Set() };
function artHTML(a) {
  if (Array.isArray(a)) {
    const [ico, x, y, s, label, cls] = a;
    return `<div class="ga ${cls || ''}" style="left:${x}%;top:${y}%"><img src="${iconURL(ico)}" alt="" style="width:${s}px;height:${s}px">${label ? `<span class="ga-l">${label}</span>` : ''}</div>`;
  }
  const pos = `left:${a.x}%;top:${a.y}%`;
  if (a.t === 'big') return `<div class="ga" style="${pos}"><span class="ga-big">${a.v}</span></div>`;
  if (a.t === 'chip') return `<div class="ga" style="${pos}"><span class="ga-chip" style="${a.c ? `border-color:${a.c};color:${a.c}` : ''}">${a.v}</span></div>`;
  if (a.t === 'key') return `<div class="ga" style="${pos}"><span class="ga-key">${a.v}</span></div>`;
  if (a.t === 'hex') return `<div class="ga" style="${pos}"><span class="ga-hex" style="background:${a.c};${a.s ? `width:${a.s}px;height:${a.s * 0.88}px` : ''}"></span></div>`;
  return '';
}
function renderGuide() {
  const s = GUIDE[GD.i], ch = GCH[s.ch], gd = $('gd');
  GD.seen.add(GD.i);
  gd.style.setProperty('--pc', ch.c); gd.style.setProperty('--pd', ch.bg); gd.style.setProperty('--tc', ch.c);
  $('gd-tabs').innerHTML = GCH.map((c, k) => {
    const idx = GUIDE.filter((g) => g.ch === k).map((g) => GUIDE.indexOf(g));
    const done = idx.every((n) => GD.seen.has(n)) && k !== s.ch;
    return `<button class="gd-tab${k === s.ch ? ' on' : ''}${done ? ' done' : ''}" type="button" data-ch="${k}" style="--tc:${c.c}" title="${c.name}"><img src="${iconURL(c.ico)}" alt=""><span>${c.name}</span></button>`;
  }).join('');
  $('gd-tabs').querySelectorAll('[data-ch]').forEach((b) => b.addEventListener('click', () => { GD.i = GUIDE.findIndex((g) => g.ch === +b.dataset.ch); renderGuide(); sfx('pickup'); }));
  const art = $('gd-art'); art.style.setProperty('--ac-bg', ch.bg); art.style.backgroundColor = ch.bg; art.innerHTML = s.art.map(artHTML).join('');
  $('gd-chap-ico').src = iconURL(ch.ico); $('gd-chap').textContent = `Capítulo ${s.ch + 1} · ${ch.name}`;
  const inCh = GUIDE.filter((g) => g.ch === s.ch); $('gd-count').textContent = `${inCh.indexOf(s) + 1}/${inCh.length}`;
  $('gd-title').textContent = s.title; $('gd-lead').innerHTML = s.lead;
  $('gd-points').innerHTML = s.pts.map(([ico, html]) => `<li><span><img src="${iconURL(ico)}" alt=""></span><div>${html}</div></li>`).join('');
  $('gd-dots').innerHTML = GUIDE.map((g, k) => `<i class="${k === GD.i ? 'now' : GD.seen.has(k) ? 'seen' : ''}" style="--dc:${GCH[g.ch].c}"></i>`).join('');
  $('gd-step').textContent = `${GD.i + 1} / ${GUIDE.length}`;
  $('gd-back').disabled = GD.i === 0;
  const last = GD.i === GUIDE.length - 1;
  $('gd-next').textContent = last ? (GD.then === 'play' ? '¡A jugar!' : 'Terminar') : 'Siguiente';
}
function openGuide(then = null) { GD.i = 0; GD.then = then; GD.seen = new Set(); openPanel('scr-guide'); renderGuide(); }
function guideStep(d) {
  if (d > 0 && GD.i === GUIDE.length - 1) { closeGuide(); return; }
  GD.i = clamp(GD.i + d, 0, GUIDE.length - 1); renderGuide(); sfx('pickup');
}
function closeGuide() {
  SET.guideSeen = true; saveJSON('un.settings', SET);
  const then = GD.then; GD.then = null;
  if (then === 'play') { $('scr-guide').hidden = true; initAudio(); applySound(); newGame(); } else closePanel();
}
$('gd-next').addEventListener('click', () => guideStep(1));
$('gd-back').addEventListener('click', () => guideStep(-1));
$('gd-skip').addEventListener('click', closeGuide);

/* =====================================================================
   PAUSE — the run at a glance
   ===================================================================== */
function renderPause() {
  drawVelaTo('ps-portrait'); $('ps-lvl').textContent = P.level;
  const ph = G.phase === 'build' ? 'construcción' : G.phase === 'invasion' ? 'invasión' : 'calma';
  $('ps-where').textContent = `Horda ${G.wave} · ${ph}`;
  $('ps-hp').style.transform = `scaleX(${P.hp / P.maxHp})`; $('ps-hp-t').textContent = `${Math.ceil(P.hp)} / ${P.maxHp}`;
  $('ps-xp').style.transform = `scaleX(${P.xp / P.xpNext})`; $('ps-xp-t').textContent = `${Math.floor(P.xp)} / ${P.xpNext}`;
  const tiles = [['Tiempo', fmtTime(G.time)], ['Bajas', G.kills.toLocaleString('es')], ['Nidos destruidos', G.nestsKilled], ['Mejor racha', 'x' + (G.bestStreak || 0)],
    ['Esencia', `${Math.floor(G.essence)} · +${essenceRate().toFixed(1).replace('.', ',')}/s`], ['Balizas', `${cores.length - 1} · ${G.posts || 0} libres`], ['Regiones', hexes.filter((h) => h.state === CLAIMED).length], ['Corrupción', corrPct() + '%'], ['Senda', ANT.senda().titulo], ['Círculo', `${ANT.total()} / ${ANT.D.capacidad} runas`]];
  $('ps-tiles').innerHTML = tiles.map(([l, v]) => `<div class="ps-tile"><b>${v}</b><span>${l}</span></div>`).join('');
  const item = (icon, name, lv, desc) => `<div class="ps-item"><span><img src="${iconURL(icon)}" alt=""></span><div><b>${name}<em>Nv ${lv}</em></b><p>${desc}</p></div></div>`;
  const wk = Object.keys(P.weapons), rk = Object.keys(P.passives);
  $('ps-wn').textContent = `· ${ARS.C.nombres[ARS.cls()]}`; $('ps-rn').textContent = `${rk.length + ITM.owned().length}`;
  const L = P.loadout, gi = (def, lv) => `<div class="ps-item"><span><img src="${ico(def.icono)}" alt=""></span><div><b>${def.nombre}<em>${rarName(def.rareza)}${lv > 1 ? ' · Nv ' + lv : ''}</em></b><p>${def.efecto}</p></div></div>`;
  $('ps-weapons').innerHTML = (L.weapon ? `<div class="ps-item"><span><img src="${ico(ARS.W[L.weapon.id].icono)}" alt=""></span><div><b>${ARS.weaponName(L.weapon)}<em>${rarName(ARS.W[L.weapon.id].rareza)}</em></b><p>${ARS.W[L.weapon.id].efecto} · Definitivo: ${ARS.W[L.weapon.id].definitivo.nombre}</p></div></div>` : '')
    + (L.relic ? gi(ARS.REL[L.relic.id]) : '') + L.accessories.map((a) => gi(ARS.ACC[a.id], a.nivel)).join('');
  const iv = ITM.owned().map((id) => { const o = ITM.BY[id]; return `<div class="ps-item"><span><img src="assets/iconos/${o.icono}.svg" alt=""></span><div><b>${o.nombre}<em>${rarName(o.rareza)} · x${ITM.count(id)}</em></b><p>${o.desc}</p></div></div>`; }).join('');
  $('ps-relics').innerHTML = rk.length || iv ? rk.map((id) => item(PASSIVES[id].icon, PASSIVES[id].name, P.passives[id], PASSIVES[id].desc)).join('') + iv : '<p class="ps-empty">Aún no llevas objetos. Aparecen en las cartas al subir de nivel y se acumulan sin ocupar ranura.</p>';
  const pct = (v) => Math.round(v * 100) + '%';
  const rows = [
    ['Vida máxima', P.maxHp, 120, (v) => v],
    ['Daño', ARS.stats().multDanio, 1, pct],
    ['Velocidad de ataque', ARS.stats().velAtaque, 1, pct],
    ['Crítico', ARS.stats().critico, 0.08, pct],
    ['Defensa', ARS.gs('defensa'), 0, (v) => v],
    ['Recarga', P.cdMul, 1, pct, true],
    ['Área', P.area, 1, pct],
    ['Velocidad', P.speed / 6.2, 1, pct],
    ['Radio de recogida', P.pickup, 3.2, (v) => v.toFixed(1)],
    ['Regeneración', P.regen, 0.5, (v) => v.toFixed(1) + '/s'],
    ['Resistencia a la corrupción', P.corrRes, 0, pct],
    ['Reparación de núcleos', G_CORE.regen, 0, (v) => v.toFixed(1) + '/s'],
  ];
  $('ps-stats').innerHTML = rows.map(([l, v, base, f, lower]) => {
    const better = lower ? v < base - 1e-6 : v > base + 1e-6, worse = lower ? v > base + 1e-6 : v < base - 1e-6;
    return `<div class="ps-stat"><span>${l}</span><b class="${better ? 'up' : worse ? 'down' : ''}">${f(v)}</b></div>`;
  }).join('');
}
$('btn-pguide').addEventListener('click', () => { openGuide(null); });
$('btn-psettings').addEventListener('click', () => { openSettings(); });

/* ---------------- menu wiring ---------------- */
function openSettings() { $('set-shake').checked = SET.shake; $('set-dmg').checked = SET.dmg; syncSoundBtn(); $('set-msg').textContent = ''; openPanel('scr-settings'); }
document.querySelectorAll('img[data-ico]').forEach((i) => (i.src = iconURL(i.dataset.ico)));
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
  const go = b.dataset.go; sfx('pickup');
  if (go === 'play') { if (!SET.guideSeen) openGuide('play'); else { initAudio(); applySound(); newGame(); } }
  else if (go === 'circulo') ANT.open();
  else if (go === 'arsenal') { buildArsenal(b.dataset.tab || 'weapons'); openPanel('scr-arsenal'); }
  else if (go === 'guide') openGuide(null);
  else if (go === 'settings') openSettings();
}));
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', closePanel));
$('set-guide').addEventListener('click', () => openGuide(null));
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
  try { stage.r = new THREE.WebGLRenderer({ canvas: $('menu-partner'), antialias: true, alpha: true }); } catch (e) { return; }
  stage.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, RQ.pixelRatioMax)); stage.r.setSize(260, 200, false);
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

/* ---------------- input (keyboard and mouse) ---------------- */
addEventListener('keydown', (e) => {
  if (e.target?.closest?.('#debug') || debugOpen() && e.code.startsWith('Digit')) return;
  if (e.repeat && (e.code === 'Space' || e.code === 'KeyR')) return;
  if (!$('tap-start').hidden) { if (!['Tab', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'ControlLeft', 'MetaLeft'].includes(e.code)) { e.preventDefault(); leaveTap(); } return; }
  const openP = PANELS.find((id) => !$(id).hidden);
  if (openP) {
    if (openP === 'scr-guide') { if (e.code === 'ArrowRight') guideStep(1); else if (e.code === 'ArrowLeft') guideStep(-1); else if (e.code === 'Escape') closeGuide(); }
    else if (e.code === 'Escape') closePanel();
    return;
  }
  if (ANT.isOpen()) { ANT.key(e); return; }
  if (G.state === 'title') { if (e.code === 'Escape' && $('scr-menu').hidden) showMenu(); return; }
  if (CH.isOpen()) { CH.key(e.code); e.preventDefault(); return; }
  if (DIOS.isOpen()) { DIOS.key(e.code); e.preventDefault(); return; }
  if (abilOpen()) { if (e.code === 'KeyH' || e.code === 'Escape') closeAbilities(); e.preventDefault(); return; }
  if (tallerOpen()) { if (e.code === 'KeyT' || e.code === 'Escape') closeTaller(); e.preventDefault(); return; }
  if (offerOpen()) { if (offerKey(e.code)) e.preventDefault(); return; }
  keys.add(e.code);
  if (G.state === 'levelup' && ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].includes(e.code)) { pickOption(+e.code.slice(-1) - 1); e.preventDefault(); return; }
  if (e.code === 'KeyB' && G.state === 'play' && G.phase !== 'build') { toggleBuild(); return; }
  if (G.state === 'play' && (G.phase === 'build' || G.building)) {
    const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'].indexOf(e.code);
    if (n >= 0 && SHOP_KEYS[n]) { const t = SHOP_KEYS[n]; if (B.placing === t) cancelPlace(); else startPlace(t); return; }
    if (e.code === 'Enter') { e.preventDefault(); exitBuild(); return; }
    if (e.code === 'KeyQ' || e.code === 'KeyE') { turnCam(e.code === 'KeyQ' ? -1 : 1); return; }
    if (e.code === 'Escape' && (B.placing || B.sel)) { cancelPlace(); selectBuilding(null); return; }
    if (e.code === 'Space') e.preventDefault();
  }
  if (e.code === 'KeyE' && G.state === 'play' && !G.building && G.phase !== 'build' && DIOS.nearAltar()) { DIOS.open(); return; }
  if (DIOS.silenced() && G.state === 'play' && ['Space', 'KeyX', 'KeyZ', ...P.loadout.abilities.map((a) => a.tecla)].includes(e.code)) { e.preventDefault(); if (!e.repeat) toast('Silencio: Ur-Hesh te ha quitado las habilidades'); return; }
  if ((e.code === 'KeyX' || e.code === 'KeyZ') && G.state === 'play' && !G.building && G.phase !== 'build' && !e.repeat) { DIOS.use(e.code === 'KeyX' ? 0 : 1); e.preventDefault(); }
  if (e.code === 'Space') { e.preventDefault(); doDash(); }
  if (e.code === 'KeyR') doUltimate();
  if (e.code === 'KeyE' && G.state === 'play' && !G.building && G.phase !== 'build' && !e.repeat) { if (MUN.interact()) e.preventDefault(); }
  if (G.state === 'play' && !G.building && G.phase !== 'build') { const sl = P.loadout.abilities.find((a) => a.tecla === e.code && a.tecla !== 'Space' && a.id); if (sl && !e.repeat) { ABL.use(sl.id); e.preventDefault(); } }
  if (e.code === 'KeyH' && G.state === 'play') { openAbilities(); return; }
  if (e.code === 'KeyT' && G.state === 'play') { openTaller(); return; }
  if (e.code === 'KeyV' && G.state === 'play') { ANT.open(); return; }
  if (G.state === 'play' && !G.building && G.phase !== 'build') { if (e.code === 'KeyQ' && !e.repeat) { if (BMB.use()) renderBombHud(true); } if (e.code === 'Tab') { e.preventDefault(); BMB.cycle(e.shiftKey ? -1 : 1); renderBombHud(true); } }
  if (e.code === 'KeyG' && G.state === 'play') openChest();
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
  if (e.code === 'KeyM') { SET.sound = !SET.sound; saveJSON('un.settings', SET); applySound(); }
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); togglePause(true); });

/* ---------------- debug (F1): fase 2 ---------------- */
addDebugSection('Fase 7 · Habilidades', [
  { label: 'Abrir ventana de habilidades (H)', fn: () => { toggleDebug(false); openAbilities(); return 'Abierta'; } },
  { label: '+50 ecos', fn: () => { P.abil.ecos += 50; return 'Ecos: ' + P.abil.ecos; } },
  { label: 'Desbloquear todas al máximo', fn: () => { for (const h of ABL.D.lista) P.abil.owned[h.id] = h.niveles.length; P.dashCharges = dashMax(); renderLoadout(); return 'Hecho'; } },
  { label: 'Equipar', input: 'text', placeholder: 'id:tecla (gancho:KeyF, salto:ShiftLeft, parpadeo:KeyC)', list: () => ABL.D.lista.map((h) => h.id), fn: (v) => { const [id, k] = v.split(':').map((x) => x.trim()); if (!ABL.BY[id]) return 'Ids: ' + Object.keys(ABL.BY).join(', '); if (!ABL.level(id)) P.abil.owned[id] = 1; const ok = ABL.equip(id, k || 'ShiftLeft'); renderLoadout(); return ok ? `${ABL.BY[id].nombre} en ${k || 'ShiftLeft'}` : 'Tecla: ShiftLeft, KeyF o KeyC'; } },
  { label: 'Nivel de embestida', input: 'number', placeholder: '1 a 5', fn: (v) => { P.abil.owned.embestida = Math.max(1, Math.min(5, +v | 0)); P.dashCharges = dashMax(); return ABL.BY.embestida.niveles[P.abil.owned.embestida - 1].nombre; } },
  { label: 'Ver combos de mi clase', fn: () => ({ clase: ARS.C.nombres[ARS.cls()], combos: ABL.D.combos.filter((c) => c.clase === ARS.cls()).map((c) => `${ABL.BY[c.habilidad].nombre}: ${c.nombre}`) }) },
]);
addDebugSection('Fase 8 · Objetos', [
  { label: 'Dar objeto', input: 'text', placeholder: 'id o nombre (orbe_vida, puerro, Piedra solar…)', list: () => ITM.D.lista.map((o) => o.id), fn: (v) => { const q = String(v).trim().toLowerCase(); const o = ITM.BY[q] || ITM.D.lista.find((x) => x.nombre.toLowerCase() === q || x.original.toLowerCase() === q || x.nombre.toLowerCase().includes(q)); if (!o) return 'No existe'; const n = ITM.give(o.id); renderLoadout(); return n ? `${o.nombre} x${n}` : `${o.nombre} ya está al máximo`; } },
  { label: '10 objetos al azar', fn: () => { const out = []; for (let k = 0; k < 10; k++) { const pool = ITM.offerPool(false); let r = Math.random() * pool.reduce((a, o) => a + o.w, 0); const o = pool.find((x) => (r -= x.w) <= 0) || pool[0]; if (o) { ITM.give(o.id); out.push(ITM.BY[o.id].nombre); } } renderLoadout(); return out.join(', '); } },
  { label: 'Uno de cada rareza', fn: () => { for (let r = 0; r < 5; r++) { const c = ITM.D.lista.filter((o) => o.rareza === r); ITM.give(c[(Math.random() * c.length) | 0].id); } renderLoadout(); return ITM.owned().length + ' objetos distintos'; } },
  { label: 'Quitar todos', fn: () => { P.items.n = {}; P.items.uses = {}; ITM.recompute(); ITM.buildOrbits(); renderLoadout(); return 'Sin objetos'; } },
  { label: 'Abrir subida de nivel', fn: () => { if (!dbgInPlay()) return 'Empieza una partida'; toggleDebug(false); openLevelUp(false); return 'Abierta'; } },
  { label: 'Ver estadísticas de objetos', fn: () => Object.fromEntries(Object.entries(P.ig || {}).map(([k, v]) => [k, +(+v).toFixed(3)])) },
  { label: 'Ver cambios respecto a PokeBonk', fn: () => ITM.D.eliminados.map((e) => `${e.original} → ${e.ahora}: ${e.que.replace('REHECHO: ', '')}`) },
]);
addDebugSection('Mapa vivo', MUN.debug);
addDebugSection('Ur-Hesh · Apuestas', [
  { label: 'Abrir el altar desde aquí', fn: () => { if (!dbgInPlay()) return 'Empieza una partida'; toggleDebug(false); DIOS.open(); return 'Abierto'; } },
  { label: 'Ir al altar', fn: () => { const c = staticColliders.find((x) => x.altar); if (!c) return 'Sin altar'; P.x = c.x; P.z = c.z + 2.2; return 'Delante del altar'; } },
  { label: 'Dar don o ascensión', input: 'text', placeholder: 'juicio, meteoro, singularidad, avatar, reloj, marea, legion, tormenta, cometa, resurreccion, hambre, ojo, raiz, codicia, sello, gancho…', list: () => [...Object.keys(DIOS.DON), ...Object.keys(DIOS.D.ascensiones.precio)], fn: (v) => { const id = String(v).trim(); if (DIOS.D.ascensiones.precio[id] && ABL.level(id) < ABL.BY[id].niveles.length - 1) P.abil.owned[id] = ABL.BY[id].niveles.length - 1; DIOS.grant(id); renderLoadout(); return DIOS.DON[id] ? `${DIOS.DON[id].nombre} rango ${DIOS.rank(id)}` : `${id} nivel ${ABL.level(id)}`; } },
  { label: 'Todos los dones activos (rango 3)', fn: () => { for (const d of DIOS.D.dones.lista) { while (DIOS.rank(d.id) < Math.min(3, d.max || 3)) DIOS.grant(d.id); } return 'Hecho: X y Z llevan los primeros'; } },
  { label: 'Maldición', input: 'text', placeholder: 'marea, plaga, furia, hambre, ceguera, silencio, pobreza, juicio, sangria, olvido, eclipse', list: () => DIOS.D.maldiciones.lista.map((c) => c.id), fn: (v) => { const [id, g] = String(v).split(':'); if (!DIOS.D.maldiciones.lista.find((c) => c.id === id)) return 'No existe'; DIOS.curse(id.trim(), +(g || 0)); return 'Lanzada ' + id; } },
  { label: 'La próxima apuesta gana', fn: () => { DIOS.force('win'); return 'Ganará'; } },
  { label: 'La próxima apuesta pierde', fn: () => { DIOS.force('lose'); return 'Perderá'; } },
  { label: 'Ver lo apostable y su favor', fn: () => DIOS.stakes().map((x) => `${x.cat} · ${x.nombre}: ${Math.round(x.favor)}`) },
]);
addDebugSection('Jefes colosales y minijefes', [
  { label: 'Despertar los 3 colosos', fn: () => COL.wakeAll() },
  { label: 'Devorador de Ceniza aquí', fn: () => COL.colossusHere('ceniza') },
  { label: 'Leviatán Espinado aquí', fn: () => COL.colossusHere('espinado') },
  { label: 'Estrella Abisal aquí', fn: () => COL.colossusHere('estrella') },
  { label: 'Minijefe: Larva', fn: () => COL.miniHere('larva') },
  { label: 'Minijefe: Matriarca', fn: () => COL.miniHere('matriarca') },
  { label: 'Minijefe: Ariete', fn: () => COL.miniHere('ariete') },
  { label: 'Minijefe: Tejedora', fn: () => COL.miniHere('tejedora') },
  { label: 'Quitar 50 % al jefe más cercano', fn: () => COL.hurtNearest(0.5) },
  { label: 'Estado de los jefes', fn: () => COL.status() },
]);
addDebugSection('Bestiario', [
  { label: 'Todas las especies aquí', fn: () => { const L = Object.values(BEST.SP).filter((s) => !s.cria); L.forEach((s, k) => { const a = (k / L.length) * TAU, d = DATA.enemigos.debug.distancia; spawnEnemy(s.id, P.x + Math.cos(a) * d, P.z + Math.sin(a) * d, { mode: 'aggro', delay: 0.2 }); }); return `Vienen ${L.length}`; } },
  { label: 'Élite con afijos aleatorios', fn: () => { const L = Object.keys(EDEF), t = L[Math.floor(Math.random() * L.length)], e = spawnEnemy(t, P.x + 7, P.z, { mode: 'aggro', rank: 'elite' }); return e ? e.bs.afx.map((a) => a.nombre).join(', ') : 'Lleno'; } },
  { label: 'Aparecer', input: 'text', placeholder: 'especie (p. ej. hilandera)', list: () => Object.keys(EDEF), fn: (v) => { const e = spawnEnemy(v.trim(), P.x + 7, P.z, { mode: 'aggro', delay: 0.2 }); return e ? 'Viene ' + v : 'No existe'; } },
  { label: 'Subir evolución +10 %', fn: () => { evoAdd(0.1); return 'Evolución ' + Math.round(G.evo * 100) + ' %'; } },
]);
addDebugSection('Fase 9 · Bombas', [
  { label: 'Abrir taller (T)', fn: () => { toggleDebug(false); openTaller(); return 'Abierto'; } },
  { label: 'Evolución al 100 % (todos los niveles)', fn: () => { G.evo = 1; return 'Evolución 100 %'; } },
  { label: '+2000 esencia y +100 fragmentos', fn: () => { ECO.earn(P, 'debug', 2000); G.fragmentos = (G.fragmentos || 0) + 100; return 'Hecho'; } },
  { label: 'Dar una de cada', fn: () => { for (const b of BMB.D.lista) BMB.add(b.id, 1); renderBombHud(true); return BMB.owned().map((b) => b.nombre).join(', '); } },
  { label: 'Dar bomba', input: 'text', placeholder: 'id (granada, dinamita, mina, bomba, relampago, meteorito, rayo, antimateria, nuclear, zar)', list: () => BMB.D.lista.map((b) => b.id), fn: (v) => { const b = BMB.BY[String(v).trim()]; if (!b) return 'Ids: ' + Object.keys(BMB.BY).join(', '); BMB.add(b.id, 1); P.bombs.sel = b.id; renderBombHud(true); return b.nombre; } },
  { label: 'Quitar recarga de bombas pesadas', fn: () => { P.bombs.gcd = 0; return 'Lista'; } },
  { label: 'Bomba rival sobre tu base (contrajuego)', input: 'text', placeholder: 'meteorito, antimateria o nuclear', fn: (v) => { const b = BMB.BY[String(v).trim() || 'meteorito']; if (!b) return 'Id no válido'; const t = buildings.find((o) => o.type !== 'wall') || mainCore; BMB.launch(b, 'rival', t.x, t.z + 30, t.x + 2, t.z + 2); toggleDebug(false); return `${b.nombre} enemiga sobre ${t.type ? DEF[t.type].name : 'el núcleo'}`; } },
  { label: 'Poner escudo antimisiles junto al núcleo', fn: () => { for (const [dx, dz] of [[6, 0], [-6, 0], [0, -6], [6, -6], [-6, -6]]) { const fp = footprint(mainCore.x + dx, mainCore.z + dz, 2); if (!placeReason(fp)) { placeBuilding('escudo', fp, 0); return 'Escudo colocado'; } } return 'No hay sitio'; } },
  { label: 'Ver reglas', fn: () => ({ niveles: BMB.D.nivelesPorEvolucion.map((v, i) => `N${i + 1}: ${Math.round(v * 100)} %`), recargaPesadas: BMB.D.recargaGlobal.segundos + ' s', maxNivel5: BMB.D.maxNivel5, zonaProtegida: BMB.D.zonaProtegida.radio + ' m', recargaAhora: Math.ceil(P.bombs.gcd) }) },
]);
addDebugSection('Fase 6 · Economía', [
  { label: 'Panel de economía sí/no', fn: () => { const el = $('econ-panel'); el.hidden = !el.hidden; renderEconPanel(); return el.hidden ? 'Oculto' : 'Visible arriba a la izquierda'; } },
  { label: '+500 esencia', fn: () => { ECO.earn(P, 'debug', 500); return 'Esencia: ' + Math.floor(G.essence); } },
  { label: 'Dar regiones', input: 'number', placeholder: 'cuántas regiones vecinas reclamar', fn: (v) => { let n = Math.max(1, +v | 0), k = 0; while (k < n) { const h = hexes.find((x) => x.state !== CLAIMED && x.nb.some((j) => hexes[j].state === CLAIMED)); if (!h) break; setHexState(h, CLAIMED); k++; } refreshPassable(); refreshFlow(); colorHexLines(); return `${k} regiones · mantenimiento ${Math.round(ECO.upkeepPerMin(claimedRegions()))}/min`; } },
  { label: 'Extractor en la veta más cercana', fn: () => { const v = veins.filter((x) => x.left > 0 && hexes[x.hex].state === CLAIMED && !buildings.some((b) => b.vein === x)).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; if (!v) return 'No hay vetas libres en tu territorio (da regiones primero)'; for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2]]) { const fp = footprint(v.x + dx, v.z + dz, 2); if (!placeReason(fp)) { placeBuilding('extractor', fp, 0); return 'Extractor colocado: ' + (extractorRate(buildings[buildings.length - 1]) * 60).toFixed(0) + '/min'; } } return 'No cabe'; } },
  { label: 'Reparar todo gratis', fn: () => { for (const b of buildings) b.hp = b.maxHp; return 'Reparado'; } },
  { label: 'Ver números', fn: () => { const m = ECO.perMinute(P); return { ingresosMin: Math.round(m.inTotal), gastosMin: Math.round(m.outTotal), netoMin: Math.round(m.net), produccion: +(essenceRate() * 60).toFixed(0) + '/min', mantenimiento: Math.round(ECO.upkeepPerMin(claimedRegions())) + '/min', totales: P.econ.total }; } },
]);
addDebugSection('Fase 5 · Ataques y oleadas', [
  { label: 'Gran oleada en 30 s', fn: () => { if (G.phase !== 'invasion') return 'Empieza la partida primero'; G.waveTime = Math.max(G.waveTime, EV.gracia.duracion); G.bigT = OL.oleadas.aviso + 0.1; return 'Aviso en marcha'; } },
  { label: 'Gran oleada ya', fn: () => { if (G.phase !== 'invasion') return 'Empieza la partida primero'; launchBigWave(); return `Oleada ${G.bigN}`; } },
  { label: 'Ataque del nido más cercano', fn: () => { const n = nests.slice().sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; if (!n) return 'No hay nidos'; startRaid(n); return 'Atacan desde ' + n.def.nombre; } },
  { label: 'Llenar contaminación de los nidos', fn: () => { for (const n of nests) n.poll = n.umbral || 999; return nests.length + ' nidos a punto de atacar'; } },
  { label: 'Ver estado', fn: () => ({ siguienteOleada: fmtTime(G.bigT), desde: dirName(G.bigDir), tamanoPrevisto: bigWaveSize(), oleadasSuperadas: G.bigN || 0, enCurso: G.bigActive ? G.bigActive.alive : 0, nidos: nests.map((n) => `${n.def.nombre}: ${Math.round(n.poll || 0)}/${Math.round(n.umbral || 0)} contaminación`) }) },
]);
addDebugSection('Fase 4 · Evolución y nidos', [
  { label: 'Forzar evolución', input: 'number', placeholder: '0 … 1 (0,5 = 50 %)', fn: (v) => { G.evo = Math.max(0, Math.min(1, +String(v).replace(',', '.') || 0)); return 'Evolución ' + Math.round(G.evo * 100) + ' %'; } },
  { label: '+10 % evolución', fn: () => { G.evo = Math.min(1, G.evo + 0.1); return 'Evolución ' + Math.round(G.evo * 100) + ' %'; } },
  { label: 'Saltar la calma', fn: () => { if (G.phase !== 'invasion') return 'Empieza la partida primero (Enter)'; G.waveTime = Math.max(G.waveTime, EV.gracia.duracion); return 'Calma terminada'; } },
  { label: 'Nido ahora', input: 'number', placeholder: 'tamaño 0 pequeño … 3 colmena (vacío = según evolución)', fn: (v) => { if (G.phase !== 'invasion') return 'Empieza la partida primero'; const n = spawnEvoNest(v === '' ? null : Math.max(0, Math.min(3, +v | 0))); return n ? `${n.def.nombre} a ${Math.round(structDist(n.x, n.z))} m` : 'No hay sitio'; } },
  { label: 'Ver radio de aparición', fn: () => { const r = nestRadius(); ring(mainCore.x, mainCore.z, r, 0xff2a55, 3); ring(mainCore.x, mainCore.z, r + EV.nidos.banda, 0xffb347, 3); return `Radio mínimo ${r.toFixed(1)} m (±${EV.nidos.variacion * 100} %) · banda +${EV.nidos.banda} m`; } },
  { label: 'Avanzar 60 s', fn: () => { if (G.phase !== 'invasion') return 'Empieza la partida primero'; for (let k = 0; k < 60 * 20; k++) tick(1 / 20, performance.now(), true); return 'Evolución ' + Math.round(G.evo * 100) + ' %'; } },
  { label: 'Élite y jefe aquí', fn: () => { spawnEnemy('crawler', P.x + 6, P.z, { mode: 'aggro', rank: 'elite' }); spawnEnemy('brute', P.x - 7, P.z, { mode: 'aggro', rank: 'jefe' }); return 'Vienen'; } },
  { label: 'Ver estado', fn: () => ({ evolucion: +(G.evo * 100).toFixed(1) + ' %', amenaza: G.wave, contaminacionPorSeg: +(G.pollution || 0).toFixed(2), contaminacionTotal: Math.round(G.pollTotal || 0), calma: inGrace() ? fmtTime(EV.gracia.duracion - G.waveTime) : 'no', radioMin: +nestRadius().toFixed(1), nidos: nests.map((n) => `${n.def.nombre} ${Math.round(structDist(n.x, n.z))} m${n.passive ? ' (pasivo)' : ''}`), siguienteNido: Math.ceil(G.nestT) + ' s' }) },
]);
addDebugSection('Fase 3 · Cofres', [
  { label: '+1 cofre', fn: () => { CH.give(1); return 'Cofres: ' + P.cofres.n; } },
  { label: '+10 cofres', fn: () => { CH.give(10); return 'Cofres: ' + P.cofres.n; } },
  { label: 'Abrir cofre de rareza', input: 'number', placeholder: '0 común … 5 mítico', fn: (v) => { if (debugOpen()) toggleDebug(false); return openChest(Math.max(0, Math.min(5, +v | 0))); } },
  { label: 'Simular 100 cofres', fn: () => { const s = CH.simulate(100), N = ARS.C.rarezas; return { rarezas: Object.fromEntries(N.map((n, i) => [n, s.hist[i]])), tipos: s.tipos, rachaSinEpicoMax: s.maxDry, probabilidades: CH.odds(false).map((p, i) => N[i] + ' ' + (p * 100).toFixed(1) + '%').join(' · ') }; } },
  { label: 'Simular 10.000 cofres (%)', fn: () => { const s = CH.simulate(10000); return ARS.C.rarezas.map((n, i) => `${n} ${(s.hist[i] / 100).toFixed(2)}%`).join(' · ') + ` · racha máx. sin Épico ${s.maxDry}`; } },
  { label: 'Suerte extra', input: 'number', placeholder: 'puntos (tope en cofres.json)', fn: (v) => { P.suerteExtra = +v || 0; return 'Suerte efectiva: ' + CH.luck(); } },
  { label: 'Pity a punto (19)', fn: () => { P.cofres.pity = CH.CF.pity.cada - 1; return 'El próximo cofre garantiza Épico o mejor'; } },
  { label: '+100 fragmentos', fn: () => { G.fragmentos = (G.fragmentos || 0) + 100; return 'Fragmentos: ' + G.fragmentos; } },
  { label: 'Probar fusión', input: 'text', placeholder: 'id1+id2 (muramasa+volcan)', fn: (v) => { const [a, b] = v.split('+').map((x) => x.trim()); if (!ARS.W[a] || !ARS.W[b]) return 'Ids de arma'; ARS.equipWeapon(ARS.makeWeapon(a)); renderLoadout(); if (debugOpen()) toggleDebug(false); offerWeapon(ARS.makeWeapon(b)); return fusionOf(a, b) ? 'Receta encontrada' : 'Esa pareja no tiene receta'; } },
  { label: 'Ver estado de cofres', fn: () => ({ ...P.cofres, suerte: CH.luck(), garantia: CH.pityDue() ? 'próximo' : 'en ' + CH.pityLeft(), fragmentos: G.fragmentos || 0 }) },
]);
addDebugSection('Armas 3D', [
  { label: 'Abrir la armería 3D (todos los modelos)', fn: () => { window.open('armeria.html', '_blank'); return 'Abierta en otra pestaña'; } },
  { label: 'Equipar arma', input: 'text', placeholder: 'id (cenit, tsunami, ultimo_prisma…)', list: () => Object.keys(ARS.W), fn: (v) => { const id = String(v).trim(); if (!ARS.W[id]) return 'Id desconocido'; ARS.equipWeapon(ARS.makeWeapon(id)); renderLoadout(); return 'Equipada ' + ARS.W[id].nombre; } },
  { label: 'Siguiente arma de la lista', fn: () => { const ids = Object.keys(ARS.W), i = (ids.indexOf(P.loadout.weapon?.id) + 1) % ids.length; ARS.equipWeapon(ARS.makeWeapon(ids[i])); renderLoadout(); return ARS.W[ids[i]].nombre; } },
]);
addDebugSection('Fase 2 · Armas, clases y equipo', [
  { label: 'Dar arma', input: 'text', placeholder: 'id o id:prefijo (hoja_terra:legendaria)', list: () => Object.keys(ARS.W), fn: (v) => {
    const [id, pf] = v.trim().split(':'); const w = ARS.makeWeapon(id, pf || undefined); if (!w) return 'No existe. Ids: ' + Object.keys(ARS.W).join(', ');
    if (G.state !== 'play') return 'Empieza una partida'; offerWeapon(w); return ARS.weaponName(w); } },
  { label: 'Arma aleatoria de rareza', input: 'number', placeholder: '0 común … 5 mítico', fn: (v) => {
    const L = Object.values(ARS.W).filter((w) => w.rareza === +v); if (!L.length) return 'Rareza 0-5'; const w = ARS.makeWeapon(L[randi(L.length)].id); offerWeapon(w); return ARS.weaponName(w); } },
  { label: 'Dar accesorio', input: 'text', placeholder: 'id de accesorio', list: () => Object.keys(ARS.ACC), fn: (id) => (ARS.ACC[id] ? offerAccessory(id) : 'No existe') },
  { label: 'Dar reliquia antigua', input: 'text', placeholder: 'id o rareza 0-5', list: () => Object.keys(ANT.BY), fn: (id) => { const r = ANT.drop(P.x + 2, P.z, 'mundo', /^[0-5]$/.test(id) ? +id : id || null); return r.nombre; } },
  { label: 'Abrir círculo', fn: () => { ANT.open(); return 'Abierto'; } },
  { label: 'Dar reliquia', input: 'text', placeholder: 'id de reliquia', list: () => Object.keys(ARS.REL), fn: (id) => { if (!ARS.REL[id]) return 'No existe'; offerRelic(id); return ARS.REL[id].nombre; } },
  { label: 'Probar los 4 definitivos', fn: () => { const ids = ['hoja_terra', 'tsunami', 'ultimo_prisma', 'terraprisma']; const w = ARS.makeWeapon(ids[(G.dbgU = ((G.dbgU || 0) + 1) % 4)], 'normal'); ARS.equipWeapon(w); renderLoadout(); P.loadout.ult.charge = P.loadout.ult.max; return 'Equipada ' + ARS.weaponName(w) + ': pulsa R'; } },
  { label: 'Horda de prueba (20)', fn: () => { for (let k = 0; k < 20; k++) { const a = (k / 20) * TAU; spawnEnemy(k % 7 ? 'crawler' : 'brute', P.x + Math.cos(a) * 9, P.z + Math.sin(a) * 9, { mode: 'aggro', delay: 0.2 }); } return 'Vienen 20'; } },
  { label: 'Invencible sí/no', fn: () => { P.god = !P.god; if (P.god) { P.maxHp = P.hp = 99999; } else { P.maxHp = 120; P.hp = 120; } return P.god ? 'Invencible' : 'Normal'; } },
  { label: 'Ver estadísticas', fn: () => ({ ...ARS.stats(), arma: P.loadout.weapon && ARS.weaponName(P.loadout.weapon), fragmentos: G.fragmentos || 0 }) },
]);

/* ---------------- debug (F1): fase 1 ---------------- */
const dbgInPlay = () => G.state === 'play' || G.state === 'paused' || G.state === 'levelup';
addDebugSection('Fase 1 · HUD y definitivo', [
  { label: 'Llenar definitivo', fn: () => { P.loadout.ult.charge = P.loadout.ult.max; return 'Definitivo lleno: pulsa R'; } },
  { label: 'Lanzar definitivo gratis', fn: () => { doUltimate(true); return 'Lanzado'; } },
  { label: 'Abrir ranura 6 (Corazón demoníaco)', fn: () => { const r = unlockByItem(P.loadout, 'corazon_demoniaco'); renderLoadout(); return r ? r.texto : 'Ya estaba abierta'; } },
  { label: 'Abrir ranura 7 (hito)', fn: () => { const r = unlockAccessorySlot(P.loadout, 7); renderLoadout(); return r ? r.texto : 'Ya estaba abierta'; } },
  { label: 'Subir de nivel', fn: () => { if (!dbgInPlay()) return 'Empieza una partida'; gainXp(P.xpNext - P.xp); return 'Nivel ' + P.level; } },
  { label: '+500 esencia', fn: () => { ECO.earn(P, 'debug', 500); return 'Esencia: ' + Math.floor(G.essence); } },
  { label: 'Curar todo', fn: () => { P.hp = P.maxHp; for (const c of cores) c.hp = c.maxHp; return 'Vida y núcleos al máximo'; } },
  { label: 'Dar objeto', input: 'text', placeholder: 'id de objeto (heart, boots…)', list: () => Object.keys(PASSIVES), fn: (id) => {
    if (!PASSIVES[id]) return 'No existe: ' + Object.keys(PASSIVES).join(', ');
    const l = P.passives[id] || 0; if (l >= MAX_LV) return 'Ya está al máximo';
    applyOption({ kind: 'passive', id, lvl: l + 1 }); return `${PASSIVES[id].name} x${l + 1}`; } },
  { label: 'Ver equipo', fn: () => ({ arma: weaponView()?.name, ranurasAccesorio: P.loadout.accSlots, abiertas: Object.keys(P.loadout.unlocked), definitivo: Math.round(P.loadout.ult.charge) + '/' + P.loadout.ult.max, objetos: P.passives }) },
]);
$('btn-resume').addEventListener('click', () => togglePause(false));
$('chest-btn').addEventListener('click', () => openChest());
$('ability-slots').addEventListener('click', () => { if (G.state === 'play') openAbilities(); });
$('btn-restart').addEventListener('click', () => newGame());
$('btn-retry').addEventListener('click', () => newGame());
$('btn-menu').addEventListener('click', backToMenu);
$('btn-wave').addEventListener('click', exitBuild);
$('btn-quit').addEventListener('click', backToMenu);

/* ---------------- title backdrop ---------------- */
const titleNests = [];
function seedTitleScene() {
  for (const m of titleNests) scene.remove(m.g); titleNests.length = 0;
  initMap();
  const ring2 = hexes.filter((h) => h.ring === 2);
  G.inward = 0.85; G.wave = 1;
  for (let s = 0; s < 3; s++) {
    const h = ring2[s * 4]; h.state = WILD; h.fogA = 0; writeFogHex(h); refreshPassable(); refreshFlow(); colorHexLines();
    corruptCircle(h.x, h.z, 4 * TILE);
    const m = buildNest(s === 0); m.g.position.set(h.x, 0, h.z); m.bar.visible = false; scene.add(m.g); titleNests.push(m);
  }
  spreadStep(14000);
  for (let i = 0; i < NT; i++) if (corr[i]) cv[i] = 1;
  animTiles.clear(); rewriteAllTiles();
  resetPlayer(); playerMesh.position.set(0, 0, 5); pParts.body.rotation.y = 0.4;
}

/* =====================================================================
   TERRITORY RECAP — snapshots of the map through the run, replayed on the
   game-over screen as an animated hex map with a timeline
   ===================================================================== */
function snapTerritory(label) {
  if (!G.history) G.history = [];
  if (G.history.length > 240) G.history.splice(1, 1);
  G.history.push({ wave: G.wave, t: G.time, label, st: hexes.map((h) => h.state), cores: cores.map((c) => [c.x, c.z, c.main ? 1 : 0]), nests: nests.map((n) => [n.x, n.z, n.boss ? 1 : 0]), claimed: hexes.filter((h) => h.state === CLAIMED).length });
}
const recap = { frame: 0, playing: true, timer: null };
function drawRecap(k) {
  const H = G.history; if (!H || !H.length) return;
  k = clamp(k, 0, H.length - 1); recap.frame = k;
  const s = H[k], prev = k > 0 ? H[k - 1] : null, cvs = $('go-canvas'), g = cvs.getContext('2d'), W = cvs.width, c = W / 2, sc = (W / 2 - 10) / 66;
  g.clearRect(0, 0, W, W);
  const grd = g.createRadialGradient(c, c, 10, c, c, W / 2); grd.addColorStop(0, '#1a1430'); grd.addColorStop(1, '#07060e'); g.fillStyle = grd; g.fillRect(0, 0, W, W);
  const fill = { [CLAIMED]: '#1f6a56', [WILD]: '#3a2a5a', [LOCKED]: '#120f1e' }, line = { [CLAIMED]: '#5cf2c8', [WILD]: '#8c4dff', [LOCKED]: '#2a2440' };
  hexes.forEach((h, n) => {
    const st = s.st[n], fresh = prev && prev.st[n] !== st && st === CLAIMED;
    g.beginPath();
    for (let j = 0; j < 6; j++) { const a = ((60 * j - 30) * Math.PI) / 180, x = c + (h.x + Math.cos(a) * HEX_R * 0.94) * sc, y = c + (h.z + Math.sin(a) * HEX_R * 0.94) * sc; j ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath(); g.fillStyle = fresh ? '#3fb894' : fill[st]; g.fill();
    g.lineWidth = fresh ? 2.5 : 1.2; g.strokeStyle = fresh ? '#ffffff' : line[st]; g.stroke();
  });
  for (const [x, z, boss] of s.nests) { g.fillStyle = boss ? '#ffb347' : '#ff2a55'; g.beginPath(); g.arc(c + x * sc, c + z * sc, boss ? 5 : 3.5, 0, TAU); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke(); }
  for (const [x, z, main] of s.cores) {
    const r = main ? 7 : 4.5, px = c + x * sc, py = c + z * sc;
    g.fillStyle = '#5cf2c8'; g.beginPath(); g.moveTo(px, py - r); g.lineTo(px + r * 0.75, py); g.lineTo(px, py + r); g.lineTo(px - r * 0.75, py); g.closePath(); g.fill();
    g.strokeStyle = main ? '#ffd36a' : '#07060e'; g.lineWidth = main ? 2 : 1; g.stroke();
  }
  $('go-frame').textContent = `${s.label} · ${fmtTime(s.t)}`;
  $('go-claimed').textContent = `${s.claimed} ${s.claimed === 1 ? 'región' : 'regiones'}`;
  $('go-scrub').value = k;
}
function playRecap() {
  clearTimeout(recap.timer);
  if (!recap.playing || $('gameover').hidden) return;
  const H = G.history || [];
  const next = recap.frame >= H.length - 1 ? 0 : recap.frame + 1;
  drawRecap(next);
  recap.timer = setTimeout(playRecap, next === H.length - 1 ? 2200 : 650);
}
function setRecapPlaying(on) { recap.playing = on; $('go-play').textContent = on ? 'Pausa' : 'Reproducir'; if (on) playRecap(); else clearTimeout(recap.timer); }
function buildRecapBars() {
  const by = new Map();
  for (const s of G.history || []) by.set(s.wave, Math.max(by.get(s.wave) || 0, s.claimed));
  const max = Math.max(1, ...by.values());
  $('go-bars').innerHTML = [...by.entries()].filter(([w]) => w > 0).map(([w, v]) => `<div class="gb" title="Horda ${w}: ${v} regiones"><i style="height:${Math.max(6, (v / max) * 100)}%"><b>${v}</b></i><span>${w}</span></div>`).join('') || '<p class="msub">Aún no habías empezado ninguna horda.</p>';
}
$('go-scrub').addEventListener('input', (e) => { setRecapPlaying(false); drawRecap(+e.target.value); });
$('go-play').addEventListener('click', () => setRecapPlaying(!recap.playing));

/* =====================================================================
   STREAK — tiers with their own colour, name, burst and aura
   ===================================================================== */
const STREAK_TIERS = [
  { at: 3, name: 'Racha', col: 0xffe08a },
  { at: 10, name: '¡Imparable!', col: 0xff9a3a },
  { at: 25, name: '¡Masacre!', col: 0xff3a7a },
  { at: 50, name: '¡Leyenda!', col: 0x5cf2c8 },
];
const streakTier = (n) => { let t = -1; STREAK_TIERS.forEach((s, i) => { if (n >= s.at) t = i; }); return t; };
function onKillStreak() {
  const prevTier = streakTier(G.streak);
  G.streak = G.streakT > 0 ? G.streak + 1 : 1; G.streakT = 2.5; G.bestStreak = Math.max(G.bestStreak || 0, G.streak);
  const t = streakTier(G.streak);
  const el = $('streak'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  if (t > prevTier && t >= 1) { // a new tier: a burst in the middle of the screen, a ring around Vela and a rising chord
    const tier = STREAK_TIERS[t], burst = $('streak-burst');
    burst.textContent = `${tier.name} x${G.streak}`; burst.dataset.tier = t; burst.classList.remove('go'); void burst.offsetWidth; burst.classList.add('go');
    ring(P.x, P.z, 5 + t * 1.5, tier.col, 0.6); ring(P.x, P.z, 3, 0xffffff, 0.35);
    emit(P.x, 1, P.z, 24 + t * 8, [tier.col, 0xffffff], { speed: 7, up: 6, life: 0.8, size: 0.2 });
    postMat.uniforms.flashCol.value.setHex(tier.col); G.flash = Math.max(G.flash, 0.35);
    if (Snd.ctx && !Snd.muted) [0, 4, 7, 12].forEach((s, i) => tone(330 * Math.pow(2, (s + t * 2) / 12), 0, 'square', 0.14, 0.06, i * 0.05));
  }
}
function endStreak() {
  if (G.streak >= 10) { // cash in a long streak for a little essence
    const bonus = Math.floor(G.streak / 5); ECO.earn(P, 'racha', bonus);
    dmgNum(P.x, 2.8, P.z, `Racha x${G.streak} · +${bonus}`, 'ess');
  }
  G.streak = 0;
}
function updateStreakFx(dt) {
  const t = G.streakT > 0 ? streakTier(G.streak) : -1, el = $('streak');
  el.dataset.tier = t; el.style.opacity = t >= 0 ? 1 : 0;
  if (t >= 0) { $('streak-label').textContent = STREAK_TIERS[t].name; $('streak-n').textContent = 'x' + G.streak; $('streak-bar').style.transform = `scaleX(${G.streakT / 2.5})`; }
  // aura: embers rising around Vela while the streak is hot; the ground ring takes the tier colour
  const ringMat = pParts.ring.material;
  if (t >= 1) {
    ringMat.color.setHex(STREAK_TIERS[t].col); ringMat.opacity = 0.6 + Math.sin(G.time * 12) * 0.2;
    if (Math.random() < dt * (8 + t * 8)) emit(P.x + rand(-0.7, 0.7), 0.3, P.z + rand(-0.7, 0.7), 1, [STREAK_TIERS[t].col, 0xffffff], { speed: 0.4, up: 3, life: 0.7, grav: -1, size: 0.12 });
  } else { ringMat.color.setHex(0x5cf2c8); ringMat.opacity = 0.5; postMat.uniforms.flashCol.value.setRGB(0.5, 1, 0.9); }
}

/* ---------------- main loop ---------------- */
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  tick(dt, now);
}
// debug hook: step the simulation without relying on requestAnimationFrame
window.__UN = { BEST, MUN, BIO, DIOS, ANT, COL, CAM_OFF, setHeldWeapon, ff: (s) => { for (let k = 0; k < s / 0.05; k++) tick(0.05, performance.now(), true); }, G, P, B, DEF, ARS, CH, ECO, ABL, ITM, BMB, openTaller, closeTaller, renderBombHud, openAbilities, closeAbilities, openChest, get veins() { return veins; }, claimAll: (n) => { let k = 0; while (k < n) { const h = hexes.find((x) => x.state !== CLAIMED && x.nb.some((j) => hexes[j].state === CLAIMED)); if (!h) break; setHexState(h, CLAIMED); k++; } refreshPassable(); refreshFlow(); return claimedRegions(); }, placeAt: (type, x, z) => { const fp = footprint(x, z, DEF[type].size); const r = placeReason(fp) || (type === 'extractor' && !veinNear(fp.x, fp.z) ? 'sin veta' : ''); if (!r) placeBuilding(type, fp, DEF[type].cost[0]); return r || 'ok'; }, extractorRate, renderEconPanel, offerWeapon, offerAccessory, offerRelic, renderLoadout, newGame: () => newGame(), levelUp: () => openLevelUp(false), over: (r) => gameOver(r), pause: () => togglePause(true), defLimit, onWall, cores, hexes, keys, get buildings() { return buildings; }, place: (type, x, z) => { const fp = footprint(x, z, DEF[type].size), r = placeReason(fp); if (!r) placeBuilding(type, fp); return r || 'ok'; }, exitBuild: () => exitBuild(), corrAt: (x, z) => { const i = tileAt(x, z); return i >= 0 && cv[i] > 0.5; }, spawn: (type, x, z, mode = 'aggro') => spawnEnemy(type, x, z, { mode, delay: 0.1 }), get enemies() { return enemies; }, get groups() { return groups; }, get nests() { return nests; }, get corruption() { return ccount / Math.max(1, passCount); },
  step(sec) { const n = Math.round(sec * 60); for (let k = 0; k < n; k++) tick(1 / 60, performance.now(), k < n - 1); } };
function tick(dt, now, skipDraw = false) {
  ensureFlow();
  if (G.state === 'play') {
    G.time += dt;
    if (G.phase === 'build') { updateBuild(dt); updateGems(dt); updateBuildings(dt); ANT.update(dt); }
    else {
      const w = G.building ? EV.construccion.velocidadMundo : 1, sd = dt * w;
      if (G.building) updateBuild(dt); else updatePlayer(dt);
      const sw = sd * DIOS.swarmTime(); // reloj detenido y furia de Ur-Hesh
      if (sd > 0) { updateWave(sd); if (sw > 0) { updateNests(sw); updateGroups(sw); updateParties(sw); updateEnemies(sw); COL.update(sw); BEST.update(sw); } ARS.update(sd); updateProjectiles(sd); updateGems(sd); updateBuildings(sd); MUN.update(sd); ANT.update(sd); }
    }
  } else if (G.state === 'title') {
    for (const m of titleNests) m.sac.scale.setScalar(1 + Math.sin(now / 250) * 0.12);
  }
  if (G.state === 'play') DIOS.updateAltar(dt);
  if (G.state !== 'paused') { updateCores(dt); updateTiles(dt); updateFx(G.state === 'levelup' || G.state === 'choice' ? 0 : dt); }
  updateCamera(dt);
  if (G.state === 'play' || G.state === 'levelup' || G.state === 'paused' || G.state === 'choice') {
    updateHud(dt); updateIndicators(); MUN.hud(dt, G.state === 'play' && G.phase !== 'build' && !G.building);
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
initLoadoutHud(iconURL); $('weapon-card').addEventListener('click', () => doUltimate()); $('ess-ico').src = iconURL('essence'); $('build-ess-ico').src = iconURL('essence');
document.documentElement.style.setProperty('--ico-cursor', `url(${iconURL('cursor')})`);
$('pill-ico').style.backgroundImage = `url(${iconURL('purge')})`;
resize();
addCore(0, 0, true);
seedTitleScene();
initStage(); renderMenuStats(); syncSoundBtn();
requestAnimationFrame(frame);
