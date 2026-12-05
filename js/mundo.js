/* Mapa vivo: el páramo se expande un anillo por cada gran oleada superada y se llena de cosas que hacer.
   - Velo: más allá del anillo límite no se puede pasar (ni nidos, ni balizas, ni oleadas).
   - Puntos de interés por anillo: vasijas, santuarios de carga, altares (desafío, codicia, imán, alfa), cofres sellados y libres.
   - Alfas: enemigos territoriales enormes que vigilan su guarida y sueltan un cofre de alfa.
   - Retos: siempre hay uno activo; al cumplirlo cae un cofre a tus pies.
   - Eventos: lluvia de savia, cofre fugaz, alfa errante, plaga dorada.
   - Todas las recompensas en cofre caen en el mapa como objetos físicos (dropChest).
   Todos los números en data/mundo.json. Todo va por jugador (P) para el co-op futuro. */
import { DATA } from './data.js';

const TAU = Math.PI * 2, SQ3 = Math.sqrt(3);
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const randi = (n) => (Math.random() * n) | 0;
const hexCol = (s) => parseInt(String(s).replace('#', ''), 16);
const at = (arr, i) => arr[Math.max(0, Math.min(arr.length - 1, i))];
function pickW(obj) { const ks = Object.keys(obj); let r = rand(ks.reduce((a, k) => a + obj[k], 0)); for (const k of ks) { r -= obj[k]; if (r <= 0) return k; } return ks[0]; }

export function createWorld(api) {
  const M = DATA.mundo, { THREE, scene, P, G, CH, ECO, hexes, HEX_R } = api;
  api.EV.enemigos.alfa = M.alfas.rango; // el rango 'alfa' lo usa spawnEnemy como 'elite' y 'jefe'
  const maxRing = () => Math.max(...hexes.map((h) => h.ring));
  let pois = [], chests = [], falling = [], alphas = [], curtain = null, labels = [], codiciaT = 0, eventT = 0, retoT = 0, lastReto = '', hudT = 0;
  const S = { limite: 0, bought: 0, codicia: 0, reto: null, evento: null, alfas: 0, abiertos: 0 };

  /* ---------- materiales y mallas ---------- */
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...o });
  const add = (c, o = 0.6) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
  const GEO = {
    vase: new THREE.LatheGeometry([[0, 0], [0.32, 0.02], [0.42, 0.25], [0.38, 0.55], [0.2, 0.72], [0.22, 0.85], [0, 0.85]].map(([x, y]) => new THREE.Vector2(x, y)), 7),
    crystal: new THREE.OctahedronGeometry(0.22, 0),
    base: new THREE.CylinderGeometry(1.25, 1.5, 0.45, 6),
    pillar: new THREE.CylinderGeometry(0.28, 0.4, 1.6, 6),
    orb: new THREE.OctahedronGeometry(0.42, 0),
    chest: new THREE.BoxGeometry(0.9, 0.55, 0.62), lid: new THREE.BoxGeometry(0.94, 0.22, 0.66), band: new THREE.BoxGeometry(0.16, 0.8, 0.7),
    beam: new THREE.CylinderGeometry(0.18, 0.55, 16, 8, 1, true).translate(0, 8, 0),
    disc: new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2),
    ring: new THREE.RingGeometry(0.94, 1, 40).rotateX(-Math.PI / 2),
    shard: new THREE.OctahedronGeometry(0.3, 0),
  };
  const MAT = { clay: lam(0x8a5a3a), clay2: lam(0x6e4a3a), stone: lam(0x4a4a5c), stone2: lam(0x3a3b4c), wood: lam(0x5a3a24), used: lam(0x2a2a34) };
  const disc = (color, r, o = 0.35) => { const m = new THREE.Mesh(GEO.disc, add(color, o)); m.scale.setScalar(r); m.position.y = 0.06; return m; };

  /* ---------- etiquetas en el mundo y aviso de tecla E ---------- */
  const layer = document.getElementById('fx-layer') || document.body;
  const css = document.createElement('style');
  css.textContent = `
  .mw-label{position:absolute;left:0;top:0;transform:translate(-50%,-100%);font:600 12px/1.2 var(--f-ui-c,"Barlow Condensed",sans-serif);letter-spacing:.06em;color:#e9e7e2;text-shadow:0 1px 3px #000,0 0 2px #000;white-space:nowrap;pointer-events:none;text-align:center}
  .mw-label small{display:block;font:500 11px/1.2 var(--f-ui,"Barlow",sans-serif);letter-spacing:0;color:#b9bac6}
  .mw-label.alfa{color:#d8b4ff;font-size:14px;text-transform:uppercase}
  .mw-label.alfa i{display:block;height:4px;margin-top:3px;background:rgba(0,0,0,.6);border:1px solid rgba(0,0,0,.8)}
  .mw-label.alfa i b{display:block;height:100%;background:linear-gradient(90deg,#8c4dff,#c07bff)}
  #mw-prompt{position:fixed;left:50%;bottom:132px;transform:translateX(-50%);padding:6px 14px;background:rgba(11,12,19,.88);border:1px solid rgba(255,255,255,.2);border-radius:4px;font:600 15px/1.2 var(--f-ui-c,"Barlow Condensed",sans-serif);letter-spacing:.04em;color:#e9e7e2;pointer-events:none;white-space:nowrap}
  #mw-prompt kbd{display:inline-block;min-width:20px;padding:0 5px;margin-right:8px;border:1px solid rgba(201,168,102,.6);border-radius:2px;color:#c9a866;font:700 13px/18px var(--f-ui-c,sans-serif);text-align:center}
  #mw-prompt.no kbd{border-color:rgba(255,80,100,.6);color:#ff8090}
  #mw-panel{display:grid;gap:6px;font-family:var(--f-ui,"Barlow",sans-serif);color:#e9e7e2;pointer-events:none}
  #mw-panel>div{background:rgba(11,12,19,.80);border:1px solid rgba(255,255,255,.10);border-radius:4px;padding:7px 10px}
  #mw-panel .eb{display:flex;justify-content:space-between;font:600 11px/1 var(--f-ui-c,sans-serif);letter-spacing:.12em;text-transform:uppercase;color:#8f919e}
  #mw-panel .eb b{color:#c9a866;letter-spacing:.06em}
  #mw-panel .tx{margin-top:5px;font:600 14px/1.2 var(--f-ui-c,sans-serif);letter-spacing:.02em}
  #mw-panel .bar{height:4px;margin-top:6px;background:rgba(0,0,0,.55);border:1px solid rgba(0,0,0,.7)}
  #mw-panel .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#4fd1b5,#9ff5e2);transition:width .2s}
  #mw-panel .sm{margin-top:4px;font-size:11px;color:#8f919e}
  #mw-panel .done{border-color:rgba(79,209,181,.6)} #mw-panel .fail{border-color:rgba(255,80,100,.5)}
  #mw-panel .fx{display:flex;flex-wrap:wrap;gap:4px} #mw-panel .fx span{font:600 11px/1 var(--f-ui-c,sans-serif);letter-spacing:.06em;padding:3px 6px;border-radius:2px;border:1px solid rgba(201,168,102,.45);color:#c9a866;background:rgba(201,168,102,.12)}
  body.building #mw-panel,body.building #mw-prompt{display:none!important}
  .ind.chest::before{background:#ffd36a;filter:drop-shadow(0 0 5px #ffd36a)}
  .ind.alpha::before{background:#c07bff;filter:drop-shadow(0 0 6px #c07bff);transform:scale(1.3)}
  .ind.shrine::before{background:#5cf2c8;filter:drop-shadow(0 0 4px #5cf2c8);transform:scale(.8)}`;
  document.head.appendChild(css);
  const prompt = document.createElement('div'); prompt.id = 'mw-prompt'; prompt.hidden = true; document.body.appendChild(prompt);
  const panel = document.createElement('div'); panel.id = 'mw-panel';
  panel.innerHTML = '<div id="mw-world"><div class="eb"><span>Páramo</span><b id="mw-ring"></b></div><div class="sm" id="mw-ring-sub"></div></div><div id="mw-reto"><div class="eb"><span>Reto</span><b id="mw-reto-t"></b></div><div class="tx" id="mw-reto-tx"></div><div class="bar"><i id="mw-reto-bar"></i></div><div class="sm" id="mw-reto-sm"></div></div><div id="mw-fx" class="fx" hidden></div>';
  (document.getElementById('hud-right') || document.body).appendChild(panel);
  const $ = (id) => document.getElementById(id);
  const labelPool = []; for (let k = 0; k < 14; k++) { const el = document.createElement('div'); el.className = 'mw-label'; el.hidden = true; layer.appendChild(el); labelPool.push(el); }

  /* ---------- velo del límite ---------- */
  const veloMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, c1: { value: new THREE.Color(hexCol(M.expansion.velo.color)) }, c2: { value: new THREE.Color(hexCol(M.expansion.velo.colorBorde)) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'uniform float t; uniform vec3 c1; uniform vec3 c2; varying vec2 vUv; varying vec3 vW; void main(){ float s=sin(vW.x*0.9+vW.z*0.7+t*1.6)*0.5+0.5; float st=step(0.82,fract((vW.x+vW.z)*0.35-t*0.25)); float a=(1.0-vUv.y)*(0.38+0.25*s)+st*(1.0-vUv.y)*0.25; vec3 c=mix(c1,c2,smoothstep(0.75,0.0,vUv.y)*0.6+st*0.3); gl_FragColor=vec4(c*a,a); }',
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  function buildCurtain() {
    if (curtain) { scene.remove(curtain); curtain.geometry.dispose(); curtain = null; }
    if (S.limite >= maxRing()) return;
    const H = M.expansion.velo.alto, pos = [], uv = [];
    for (const h of hexes) {
      if (h.ring !== S.limite) continue;
      for (let k = 0; k < 6; k++) {
        const a0 = ((60 * k + 30) * Math.PI) / 180, a1 = ((60 * (k + 1) + 30) * Math.PI) / 180, am = ((60 * k + 60) * Math.PI) / 180;
        const px = h.x + Math.cos(am) * HEX_R * SQ3 * 0.75, pz = h.z + Math.sin(am) * HEX_R * SQ3 * 0.75, nb = api.hexAt(px, pz);
        if (nb >= 0 && hexes[nb].ring <= S.limite) continue;
        const x0 = h.x + Math.cos(a0) * HEX_R, z0 = h.z + Math.sin(a0) * HEX_R, x1 = h.x + Math.cos(a1) * HEX_R, z1 = h.z + Math.sin(a1) * HEX_R;
        pos.push(x0, 0, z0, x1, 0, z1, x1, H, z1, x0, 0, z0, x1, H, z1, x0, H, z0);
        uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    curtain = new THREE.Mesh(g, veloMat); curtain.frustumCulled = false; curtain.renderOrder = 2; scene.add(curtain);
  }

  /* ---------- límite del mapa (lo consultan nidos, balizas y oleadas) ---------- */
  const allowed = (h) => !!h && h.ring <= S.limite;

  /* ---------- sitio libre en un anillo ---------- */
  function spotInRing(ring, minFromPlayer = 6, big = false) {
    const hs = hexes.filter((h) => h.ring === ring); if (!hs.length) return null;
    const sep0 = M.poblacion.separacion, sepBig = M.poblacion.separacionSantuarios, sep = big ? sepBig : sep0, far = M.poblacion.lejosDeNucleo;
    for (let t = 0; t < 120; t++) {
      const h = hs[randi(hs.length)], a = rand(TAU), d = Math.sqrt(Math.random()) * HEX_R * 0.78, x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
      if (!api.freeSpot(x, z)) continue;
      if (api.cores().some((c) => Math.hypot(c.x - x, c.z - z) < far)) continue;
      if (api.nests().some((n) => Math.hypot(n.x - x, n.z - z) < 6)) continue;
      if (pois.some((p) => Math.hypot(p.x - x, p.z - z) < (big && p.type !== 'vasija' ? sepBig : sep0)) || chests.some((c) => Math.hypot(c.x - x, c.z - z) < sep * 0.6)) continue;
      if (Math.hypot(P.x - x, P.z - z) < minFromPlayer) continue;
      return [x, z];
    }
    return null;
  }
  function spotNear(x0, z0, r0, r1) {
    for (let t = 0; t < 60; t++) { const a = rand(TAU), d = rand(r0, r1), x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d; const h = hexes[api.hexAt(x, z)]; if (allowed(h) && api.walkable(x, z)) return [x, z]; }
    return null;
  }

  /* ---------- cofres físicos ---------- */
  function chestMesh(kind) {
    const T = M.cofres.tipos[kind] || M.cofres.tipos.normal, col = hexCol(T.color), g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const trim = new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, flatShading: true });
    const b = new THREE.Mesh(GEO.chest, kind === 'sellado' ? MAT.stone : MAT.wood); b.position.y = 0.3; body.add(b);
    const lid = new THREE.Mesh(GEO.lid, kind === 'sellado' ? MAT.stone2 : MAT.wood); lid.position.y = 0.68; body.add(lid);
    for (const sx of [-0.3, 0.3]) { const s = new THREE.Mesh(GEO.band, trim); s.position.set(sx, 0.42, 0); body.add(s); }
    body.scale.setScalar(T.escala);
    const beam = new THREE.Mesh(GEO.beam, add(col, 0.18)); g.add(beam);
    const d = disc(col, 1.3 * T.escala, 0.3); g.add(d);
    api.shadowAll?.(body);
    return { g, body, beam, d, lid };
  }
  /** Deja un cofre en el mapa. n = cuántos cofres cuenta. why = texto del aviso. */
  function dropChest(x, z, kind = 'normal', why = '', n = 1) {
    if (!api.walkable(x, z)) { const s = spotNear(x, z, 0.5, 4); if (s) [x, z] = s; }
    const T = M.cofres.tipos[kind] || M.cofres.tipos.normal, m = chestMesh(kind);
    m.g.position.set(x, 0, z); m.g.rotation.y = rand(TAU); scene.add(m.g);
    const c = { x, z, kind, why, n, m, t: 0, y: 3, vy: 0, life: T.caduca || 0, price: 0 };
    if (kind === 'sellado') c.price = Math.round(M.cofres.sellado.precioBase * (1 + M.cofres.sellado.crecimiento * S.bought));
    chests.push(c);
    api.ring(x, z, 2.2, hexCol(T.color), 0.6);
    return c;
  }
  function removeChest(c) { scene.remove(c.m.g); chests.splice(chests.indexOf(c), 1); }
  function collectChest(c) {
    const T = M.cofres.tipos[c.kind] || M.cofres.tipos.normal;
    removeChest(c); S.abiertos++;
    api.emit(c.x, 1, c.z, 34, [hexCol(T.color), 0xffffff], { speed: 6, up: 7, life: 0.9, size: 0.2 });
    api.ring(c.x, c.z, 3, hexCol(T.color), 0.5); api.sfx('level');
    if (Math.random() < (M.reliquias[c.kind] || 0)) relic(c.x, c.z, T.nombre);
    if (M.cofres.abrirAlRecoger && api.canOpen()) {
      CH.give(c.n, ''); const keep = P.suerteExtra || 0; P.suerteExtra = keep + (T.suerte || 0);
      api.openChest(); P.suerteExtra = keep;
      const h2 = document.querySelector('#chest h2'); if (h2) { h2.textContent = T.nombre; h2.style.color = T.color; }
      if (c.n > 1) api.toast(`${T.nombre}: +${c.n - 1} ${c.n - 1 === 1 ? 'cofre más' : 'cofres más'} · G para abrir`);
    } else CH.give(c.n, c.why || T.nombre);
  }
  const relic = (x, z, why) => { try { window.ANTIGUAS?.drop?.(x, z, why); } catch (e) { /* sistema de reliquias ausente */ } };

  /* ---------- puntos de interés ---------- */
  function addVase(x, z) {
    const g = new THREE.Group(), v = new THREE.Mesh(GEO.vase, Math.random() < 0.5 ? MAT.clay : MAT.clay2); v.scale.setScalar(rand(0.85, 1.15)); g.add(v);
    const crystal = Math.random() < M.vasijas.cristal; if (crystal) { const c = new THREE.Mesh(GEO.crystal, add(0x5cf2c8, 0.9)); c.position.y = 0.95; g.add(c); g.userData.c = c; }
    g.position.set(x, 0, z); g.rotation.y = rand(TAU); api.shadowAll?.(g); scene.add(g);
    pois.push({ type: 'vasija', x, z, g, crystal, r: M.vasijas.radio });
  }
  function addShrine(type, x, z) {
    const D = M.santuarios[type], col = hexCol(D.color), g = new THREE.Group();
    const base = new THREE.Mesh(GEO.base, MAT.stone); base.position.y = 0.22; g.add(base);
    const pil = new THREE.Mesh(GEO.pillar, MAT.stone2); pil.position.y = 1.2; g.add(pil);
    const orbMat = new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.7, flatShading: true });
    const orb = new THREE.Mesh(GEO.orb, orbMat); orb.position.y = 2.6; g.add(orb);
    const glow = disc(col, 1.7, 0.12); g.add(glow);
    let zone = null; if (type === 'carga') { zone = new THREE.Mesh(GEO.ring, add(col, 0.55)); zone.scale.setScalar(D.radio); zone.position.y = 0.08; g.add(zone); }
    api.shadowAll?.(g); g.position.set(x, 0, z); scene.add(g);
    pois.push({ type, x, z, g, orb, orbMat, glow, zone, col, used: false, charge: 0, r: type === 'carga' ? D.radio : 2.2, solid: 1.3 });
  }
  function addSealed(x, z) { const c = dropChest(x, z, 'sellado', 'Cofre sellado'); c.y = 0; return c; }
  function populate(ring) {
    const PO = M.poblacion, cnt = (k) => Math.round(at(PO[k], ring));
    const place = (k, fn) => { const big = k !== 'vasijas'; for (let i = 0; i < cnt(k); i++) { const s = spotInRing(ring, 6, big); if (s) fn(s[0], s[1]); } };
    place('santuariosCarga', (x, z) => addShrine('carga', x, z));
    place('altaresDesafio', (x, z) => addShrine('desafio', x, z));
    place('altaresCodicia', (x, z) => addShrine('codicia', x, z));
    place('altaresIman', (x, z) => addShrine('iman', x, z));
    place('altaresAlfa', (x, z) => addShrine('alfa', x, z));
    place('cofresSellados', (x, z) => addSealed(x, z));
    place('cofresLibres', (x, z) => { const c = dropChest(x, z, 'normal', 'Cofre encontrado'); c.y = 0; });
    place('vasijas', (x, z) => addVase(x, z));
    for (let i = 0; i < cnt('alfas'); i++) spawnAlpha(ring);
  }

  /* ---------- alfas ---------- */
  function spawnAlpha(ring, at0 = null, cofres = M.alfas.cofres) {
    const s = at0 || spotInRing(ring, 14); if (!s) return null;
    const A = M.alfas, type = pickW(A.tipos), den = { x: s[0], z: s[1], r: 2.5, hp: 1, alarm: 0, guards: 0, isDen: true };
    const e = api.spawnEnemy(type, s[0], s[1], { mode: 'guard', nest: den, rank: 'alfa', delay: 0.8, home: s });
    if (!e) return null;
    const k = 1 + A.vidaPorAnillo * Math.max(0, ring - 1); e.hp *= k; e.maxHp *= k;
    e.alfa = { name: A.nombres[randi(A.nombres.length)], ring, cofres }; e.glow = hexCol(A.brillo); e.m.mat.color.setHex(hexCol(A.color));
    const aura = disc(0xc07bff, e.r * 2.2, 0.16); aura.position.set(s[0], 0.07, s[1]); scene.add(aura); e.alfa.aura = aura;
    api.ring(s[0], s[1], 5, 0xc07bff, 1); api.emit(s[0], 1, s[1], 40, [0xc07bff, 0x2a0a40], { speed: 6, up: 8, life: 1 });
    S.alfas++; alphas.push(e);
    return e;
  }

  /* ---------- expansión ---------- */
  function expand(silent = false) {
    if (S.limite >= maxRing()) return false;
    S.limite += M.expansion.porOleada; S.limite = Math.min(S.limite, maxRing());
    for (const h of hexes) if (h.ring <= S.limite && h.state === api.LOCKED) api.setHexState(h, api.WILD);
    for (let r = S.limite - M.expansion.porOleada + 1; r <= S.limite; r++) populate(r);
    buildCurtain();
    if (!silent) {
      const ess = M.expansion.esencia + M.expansion.esenciaPorAnillo * S.limite; ECO.earn(P, 'mundo', ess);
      api.banner('El páramo se expande', `Anillo ${S.limite} de ${maxRing()} · nuevos alfas, santuarios y cofres · +${ess} esencia`, true, 3.2);
      api.sfx('wave'); G.shake = Math.max(G.shake, 0.6); G.flash = 0.35;
      for (const h of hexes) if (h.ring === S.limite) api.emit(h.x, 1, h.z, 8, [0x8c4dff, 0x5cf2c8], { speed: 4, up: 6, life: 1.2 });
    }
    return true;
  }

  /* ---------- retos ---------- */
  const anyAlpha = () => alphas.some((e) => !e.dead);
  function newReto() {
    const calm = api.inGrace?.(), L = M.retos.lista.filter((r) => r.id !== lastReto && (!r.requiereAlfa || anyAlpha()) && (!calm || M.retos.enCalma.includes(r.id)));
    const d = L[randi(L.length)]; lastReto = d.id;
    const n = Math.max(1, Math.round(d.n + (d.porAnillo || 0) * Math.max(0, S.limite - 1)));
    S.reto = { d, n, prog: 0, t: d.t || 0, max: d.t || 0, state: 'on' };
  }
  function retoProg(id, v = 1, set = false) {
    const R = S.reto; if (!R || R.state !== 'on' || R.d.id !== id) return;
    R.prog = set ? Math.max(R.prog, v) : R.prog + v;
    if (R.prog >= R.n) {
      R.state = 'done'; R.prog = R.n; retoT = M.retos.pausa;
      const ess = M.retos.esencia + M.retos.esenciaPorAnillo * S.limite; ECO.earn(P, 'mundo', ess);
      const s = spotNear(P.x, P.z, 1.5, 3) || [P.x, P.z];
      dropChest(s[0], s[1], 'reto', 'Reto cumplido');
      if (Math.random() < M.reliquias.reto) relic(s[0], s[1], 'Reto cumplido');
      api.banner('¡Reto cumplido!', `${retoText(R)} · cofre a tus pies · +${ess} esencia`, true, 2.4); api.sfx('clear');
    }
  }
  const retoText = (R) => R.d.texto.replace('{n}', R.n).replace('{t}', R.max);
  function updateReto(dt) {
    const R = S.reto;
    if (!R || R.state !== 'on') { retoT -= dt; if (retoT <= 0) newReto(); return; }
    if (R.d.id === 'racha') retoProg('racha', G.streak || 0, true);
    if (R.max) { R.t -= dt; if (R.t <= 0 && R.state === 'on') { R.state = 'fail'; retoT = M.retos.pausa; api.toast(`Reto fallido: ${retoText(R)}`); } }
  }

  /* ---------- eventos ---------- */
  function startEvent(force = null) {
    const L = M.eventos.lista, d = force ? L.find((x) => x.id === force) : L[+pickW(Object.fromEntries(L.map((x, i) => [i, x.peso])))];
    if (!d) return 'No existe';
    if (d.id === 'lluvia') { S.evento = { d, t: d.dur, acc: 0 }; }
    else if (d.id === 'fugaz') {
      let s = null; for (let k = 0; k < 20 && !s; k++) { s = spotNear(P.x, P.z, d.dist[0], d.dist[1]); }
      if (!s) return 'Sin sitio'; dropChest(s[0], s[1], 'fugaz', 'Cofre fugaz');
    } else if (d.id === 'alfaErrante') { if (!spawnAlpha(Math.max(1, S.limite))) return 'Sin sitio'; }
    else if (d.id === 'plagaDorada') {
      const n = Math.round(d.n + d.porAnillo * Math.max(0, S.limite - 1));
      for (let k = 0; k < n; k++) { const a = (k / n) * TAU, x = P.x + Math.cos(a) * 9, z = P.z + Math.sin(a) * 9; if (!api.walkable(x, z)) continue; const e = api.spawnEnemy(api.pickType(false, 1 + Math.min(3, S.limite)), x, z, { mode: 'aggro', rank: 'elite', delay: 0.5 + k * 0.08, home: [P.x, P.z] }); if (e) e.mwGold = d.esencia; }
    }
    api.banner(d.nombre, d.texto, d.id !== 'plagaDorada', 2.6); api.sfx('horn');
    return d.nombre;
  }
  function updateEvent(dt) {
    eventT -= dt; if (eventT <= 0) { eventT = rand(...M.eventos.cada); startEvent(); }
    const E = S.evento; if (!E) return;
    E.t -= dt; E.acc -= dt;
    if (E.acc <= 0 && E.t > 0) {
      E.acc = E.d.cada; const s = spotNear(P.x, P.z, 1.5, E.d.radio);
      if (s) { const m = new THREE.Mesh(GEO.shard, add(0x5cf2c8, 0.95)); m.position.set(s[0], 16, s[1]); scene.add(m); const sh = disc(0x5cf2c8, 0.6, 0.4); sh.position.set(s[0], 0.06, s[1]); scene.add(sh); falling.push({ m, sh, x: s[0], z: s[1], y: 16 }); }
    }
    if (E.t <= 0) S.evento = null;
  }
  function updateFalling(dt) {
    for (let k = falling.length - 1; k >= 0; k--) {
      const f = falling[k]; f.y -= 18 * dt; f.m.position.y = Math.max(0.4, f.y); f.m.rotation.y += dt * 6; f.sh.scale.setScalar(0.6 + (f.y / 16) * 0.8);
      if (f.y <= 0.4) {
        scene.remove(f.m); scene.remove(f.sh); falling.splice(k, 1);
        api.dropGem(f.x, f.z, 3 + S.limite, 'big'); api.ring(f.x, f.z, 1.6, 0x5cf2c8, 0.4); api.emit(f.x, 0.5, f.z, 8, [0x5cf2c8, 0xffffff], { speed: 4, up: 4, life: 0.5 });
      }
    }
  }

  /* ---------- interacción (tecla E) y contacto ---------- */
  function nearInteract() {
    let best = null, bd = 2.6;
    for (const p of pois) { if (p.type === 'vasija' || p.type === 'carga' || p.used) continue; const d = Math.hypot(p.x - P.x, p.z - P.z) - 1.2; if (d < bd) { bd = d; best = p; } }
    for (const c of chests) { if (c.kind !== 'sellado') continue; const d = Math.hypot(c.x - P.x, c.z - P.z) - 0.6; if (d < bd) { bd = d; best = c; } }
    return best;
  }
  function interact() {
    const p = nearInteract(); if (!p) return false;
    if (p.kind === 'sellado') {
      if (!ECO.trySpend(P, 'mundo', p.price)) { api.toast(`Te falta esencia: el cofre sellado cuesta ${p.price}`); api.sfx('hurt'); return true; }
      S.bought++; for (const c of chests) if (c.kind === 'sellado') c.price = Math.round(M.cofres.sellado.precioBase * (1 + M.cofres.sellado.crecimiento * S.bought));
      collectChest(p); return true;
    }
    const D = M.santuarios[p.type]; p.used = true; dimShrine(p); retoProg('santuarios');
    if (p.type === 'desafio') {
      const n = Math.round(D.enemigos + D.porAnillo * Math.max(0, S.limite - 1)), list = [];
      for (let k = 0; k < n; k++) { const a = (k / n) * TAU + rand(0.2), x = p.x + Math.cos(a) * D.radio, z = p.z + Math.sin(a) * D.radio; if (!api.walkable(x, z)) continue; const e = api.spawnEnemy(api.pickType(false, 1 + Math.min(3, S.limite)), x, z, { mode: 'aggro', rank: Math.random() < D.elite ? 'elite' : null, delay: 0.6 + k * 0.05, home: [p.x, p.z] }); if (e) list.push(e); }
      p.trial = { list, t: D.tiempo + D.porAnilloTiempo * Math.max(0, S.limite - 1) };
      api.ring(p.x, p.z, D.radio, 0xff4b6b, 1); api.banner('¡Desafío!', `Acaba con ${list.length} enemigos en ${Math.round(p.trial.t)} s`, false, 2.2); api.sfx('horn');
    } else if (p.type === 'codicia') {
      S.codicia++; codiciaT = D.cadaManada;
      api.banner('Ídolo de la codicia', `Codicia x${S.codicia}: +${S.codicia * D.esenciaPorBaja} esencia por enemigo y manadas cada ${D.cadaManada} s`, true, 2.4); api.sfx('level');
    } else if (p.type === 'iman') {
      for (const g of api.gems()) if (g.kind !== 'chest') g.mag = true;
      api.ring(p.x, p.z, 30, 0x7fd0ff, 1); api.banner('Pozo de savia', 'Toda la experiencia del mapa viene hacia ti', true, 2); api.sfx('level');
    } else if (p.type === 'alfa') {
      const s = spotNear(p.x, p.z, 3, 5) || [p.x, p.z + 3];
      const e = spawnAlpha(Math.max(1, S.limite), s, D.cofres);
      if (e) { e.mode = 'aggro'; e.back = 'guard'; api.banner(`¡${e.alfa.name} despierta!`, 'Su cofre vale doble', false, 2.4); api.sfx('horn'); G.shake = 0.5; }
    }
    return true;
  }
  function dimShrine(p) { p.orbMat.emissiveIntensity = 0.05; p.orbMat.color.setHex(0x3a3a48); p.glow.visible = false; if (p.zone) p.zone.visible = false; }
  function breakVase(p) {
    pois.splice(pois.indexOf(p), 1); scene.remove(p.g);
    api.emit(p.x, 0.5, p.z, 14, [0x8a5a3a, 0x5a3a24, p.crystal ? 0x5cf2c8 : 0xc9a866], { speed: 4, up: 5, life: 0.6, size: 0.16 }); api.sfx('hit');
    const V = M.vasijas, what = p.crystal ? 'esencia' : pickW(V.botin);
    if (what === 'esencia') { const v = Math.round(rand(...V.esencia) + V.esenciaPorAnillo * S.limite) * (p.crystal ? 3 : 1); ECO.earn(P, 'mundo', v); api.dmgNum(p.x, 1.6, p.z, '+' + v, 'ess'); }
    else if (what === 'xp') api.dropGem(p.x, p.z, Math.round(rand(...V.xp)) + S.limite, 'big');
    else if (what === 'cura') api.dropGem(p.x, p.z, 0, 'heart');
    else if (what === 'iman') { for (const g of api.gems()) if (g.kind !== 'chest') g.mag = true; api.dmgNum(p.x, 1.6, p.z, '¡Imán!', 'ess'); }
    else if (what === 'cofre') { dropChest(p.x, p.z, 'normal', 'Cofre en una vasija'); api.dmgNum(p.x, 2, p.z, '¡Cofre!', 'ess'); }
    if (Math.random() < M.reliquias.vasija) relic(p.x, p.z, 'Vasija');
    retoProg('vasijas');
  }

  /* ---------- bucle ---------- */
  function update(dt) {
    S.t = (S.t || 0) + dt; veloMat.uniforms.t.value = S.t;
    // vasijas y santuarios de carga: por contacto
    const dashing = P.dashT > 0;
    for (let k = pois.length - 1; k >= 0; k--) {
      const p = pois[k], d = Math.hypot(p.x - P.x, p.z - P.z);
      if (p.type === 'vasija') { if (d < p.r + (dashing ? M.vasijas.radioEmbestida - p.r : 0)) breakVase(p); else if (p.crystal) p.g.userData.c.rotation.y += dt * 2; continue; }
      if (p.orb && !p.used) { p.orb.rotation.y += dt * 1.5; p.orb.position.y = 2.6 + Math.sin(S.t * 2 + p.x) * 0.15; }
      if (p.type === 'carga' && !p.used) {
        const D = M.santuarios.carga;
        if (d < D.radio) { p.charge += dt; if (Math.random() < dt * 12) api.emit(p.x + rand(-D.radio, D.radio) * 0.7, 0.2, p.z + rand(-D.radio, D.radio) * 0.7, 1, [p.col], { speed: 0.5, up: 4, life: 0.8 }); }
        else p.charge = Math.max(0, p.charge - D.pierde * dt);
        p.zone.material.opacity = 0.3 + 0.6 * (p.charge / D.tiempo); p.orbMat.emissiveIntensity = 0.5 + 1.5 * (p.charge / D.tiempo);
        if (p.charge >= D.tiempo) { p.used = true; dimShrine(p); retoProg('santuarios'); api.ring(p.x, p.z, D.radio * 1.6, p.col, 0.8); api.emit(p.x, 2.5, p.z, 40, [p.col, 0xffffff], { speed: 7, up: 8, life: 1 }); api.sfx('level'); api.blessing(D.nombre); }
      }
      if (p.trial) {
        p.trial.t -= dt; const alive = p.trial.list.filter((e) => !e.dead).length;
        if (alive === 0) { p.trial = null; dropChest(p.x, p.z + 2.2, 'desafio', 'Desafío superado'); if (Math.random() < M.reliquias.desafio) relic(p.x, p.z, 'Desafío'); api.banner('¡Desafío superado!', 'El altar te deja un cofre', true, 2.2); api.sfx('clear'); }
        else if (p.trial.t <= 0) { p.trial = null; api.toast('Desafío fallido: se acabó el tiempo'); }
      }
      if (p.solid && d < p.solid + 0.4) { const k2 = (p.solid + 0.4 - d) / (d || 1); P.x += (P.x - p.x) * k2; P.z += (P.z - p.z) * k2; }
    }
    // cofres
    for (let k = chests.length - 1; k >= 0; k--) {
      const c = chests[k]; c.t += dt;
      if (c.y > 0) { c.vy -= 30 * dt; c.y = Math.max(0, c.y + c.vy * dt); if (c.y === 0) { api.ring(c.x, c.z, 1.6, 0xffd36a, 0.4); api.emit(c.x, 0.3, c.z, 10, [0xffd36a, 0xffffff], { speed: 3, up: 3, life: 0.5 }); } }
      c.m.g.position.y = c.y; c.m.body.position.y = Math.sin(c.t * 2.2) * 0.05; c.m.beam.material.opacity = 0.12 + Math.sin(c.t * 3) * 0.06; c.m.d.material.opacity = 0.22 + Math.sin(c.t * 3) * 0.1;
      if (c.life) { c.life -= dt; if (c.life < 8) c.m.g.visible = Math.sin(c.t * 18) > -0.3; if (c.life <= 0) { removeChest(c); api.toast('El cofre fugaz se ha desvanecido'); continue; } }
      if (c.kind !== 'sellado' && c.y === 0 && Math.hypot(c.x - P.x, c.z - P.z) < M.cofres.radioRecoger) collectChest(c);
    }
    // alfas: aura y partículas
    for (let k = alphas.length - 1; k >= 0; k--) { const e = alphas[k]; if (e.dead || !api.enemies().includes(e)) { scene.remove(e.alfa.aura); alphas.splice(k, 1); continue; } e.alfa.aura.position.set(e.x, 0.07, e.z); if (Math.random() < dt * 8) api.emit(e.x + rand(-1, 1), 1 + rand(1.5), e.z + rand(-1, 1), 1, [0xc07bff, 0x6a1aa0], { speed: 0.6, up: 2, life: 0.7 }); }
    // codicia: manadas
    if (S.codicia > 0) { codiciaT -= dt; if (codiciaT <= 0) { codiciaT = M.santuarios.codicia.cadaManada; const n = S.codicia * M.santuarios.codicia.manadaPorNivel; for (let k = 0; k < n; k++) { const s = spotNear(P.x, P.z, 9, 13); if (s) api.spawnEnemy(api.pickType(false, 1 + Math.min(3, S.limite)), s[0], s[1], { mode: 'aggro', delay: 0.4 + k * 0.06, home: s }); } api.toast(`La codicia atrae una manada (${n})`); } }
    updateReto(dt); updateEvent(dt); updateFalling(dt);
  }

  /* ---------- HUD: panel, etiquetas y aviso ---------- */
  function hud(dt, playing) {
    hudT -= dt;
    // etiquetas (cada fotograma, siguen a la cámara)
    let k = 0;
    if (playing) {
      const put = (x, y, z, html, cls = '') => { if (k >= labelPool.length) return; const [sx, sy, sz] = api.toScreen(x, y, z); if (sz > 1 || sx < 20 || sy < 100 || sx > innerWidth - 240 || sy > innerHeight - 140) return; const el = labelPool[k++]; el.hidden = false; el.className = 'mw-label ' + cls; if (el._h !== html) { el.innerHTML = html; el._h = html; } el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`; };
      for (const e of api.enemies()) if (e.alfa && Math.hypot(e.x - P.x, e.z - P.z) < 22) put(e.x, 2.6 + e.r * 1.6, e.z, `Alfa · ${e.alfa.name}<i><b style="width:${Math.max(0, (e.hp / e.maxHp) * 100).toFixed(0)}%"></b></i>`, 'alfa');
      for (const p of pois) { if (p.type === 'vasija' || Math.hypot(p.x - P.x, p.z - P.z) > 12) continue; const D = M.santuarios[p.type]; put(p.x, 3.4, p.z, p.used ? `${D.nombre}<small>agotado</small>` : p.type === 'carga' ? `${D.nombre}<small>${p.charge > 0 ? Math.round((p.charge / D.tiempo) * 100) + ' %' : D.texto}</small>` : p.trial ? `${D.nombre}<small>${p.trial.list.filter((e) => !e.dead).length} enemigos · ${Math.ceil(p.trial.t)} s</small>` : D.nombre); }
      for (const c of chests) { if (Math.hypot(c.x - P.x, c.z - P.z) > 14) continue; const T = M.cofres.tipos[c.kind]; put(c.x, 2.2, c.z, c.kind === 'sellado' ? `${T.nombre}<small>${c.price} esencia</small>` : c.life ? `${T.nombre}<small>${Math.ceil(c.life)} s</small>` : T.nombre); }
    }
    for (; k < labelPool.length; k++) labelPool[k].hidden = true;
    // aviso de tecla E
    const n = playing ? nearInteract() : null;
    if (n) {
      const html = n.kind === 'sellado' ? `<kbd>E</kbd>Abrir cofre sellado · ${n.price} esencia` : `<kbd>E</kbd>${M.santuarios[n.type].texto.replace(/^E · /, '')}`;
      if (prompt._h !== html) { prompt.innerHTML = html; prompt._h = html; } prompt.classList.toggle('no', n.kind === 'sellado' && G.essence < n.price); prompt.hidden = false;
    } else prompt.hidden = true;
    if (hudT > 0) return; hudT = 0.2;
    panel.hidden = !playing;
    $('mw-ring').textContent = `Anillo ${S.limite} / ${maxRing()}`;
    $('mw-ring-sub').textContent = S.limite >= maxRing() ? 'Todo el páramo está abierto' : 'Se expande al superar la gran oleada';
    const R = S.reto, box = $('mw-reto');
    if (!R) { box.hidden = true; } else {
      box.hidden = false; box.className = R.state === 'done' ? 'done' : R.state === 'fail' ? 'fail' : '';
      $('mw-reto-tx').textContent = retoText(R);
      $('mw-reto-t').textContent = R.state === 'done' ? 'Cumplido' : R.state === 'fail' ? 'Fallido' : R.max ? `${Math.ceil(R.t)} s` : '';
      $('mw-reto-bar').style.width = `${Math.min(100, (R.prog / R.n) * 100)}%`;
      $('mw-reto-sm').textContent = R.state === 'on' ? `${Math.floor(R.prog)} / ${R.n} · premio: cofre del reto` : `Siguiente reto en ${Math.max(0, Math.ceil(retoT))} s`;
    }
    const fx = []; if (S.codicia) fx.push(`Codicia x${S.codicia}`); if (S.evento) fx.push(`${S.evento.d.nombre} ${Math.ceil(S.evento.t)} s`);
    const fxEl = $('mw-fx'); fxEl.hidden = !fx.length; fxEl.innerHTML = fx.map((t) => `<span>${t}</span>`).join('');
  }

  /* ---------- minimapa e indicadores ---------- */
  function drawMini(ctx, c, sc, t) {
    for (const p of pois) { if (p.type === 'vasija' || p.used) continue; ctx.fillStyle = M.santuarios[p.type].color; ctx.fillRect(c + p.x * sc - 2, c + p.z * sc - 2, 4, 4); }
    for (const ch of chests) { ctx.fillStyle = M.cofres.tipos[ch.kind].color; ctx.beginPath(); ctx.arc(c + ch.x * sc, c + ch.z * sc, 2.6 + Math.sin(t * 6) * 0.8, 0, TAU); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.stroke(); }
    for (const e of api.enemies()) if (e.alfa) { ctx.fillStyle = '#c07bff'; ctx.beginPath(); ctx.arc(c + e.x * sc, c + e.z * sc, 4, 0, TAU); ctx.fill(); ctx.strokeStyle = '#000'; ctx.stroke(); }
  }
  function marks() {
    const out = [];
    for (const ch of chests) if (ch.kind !== 'sellado') out.push([ch.x, ch.z, 'chest']);
    for (const e of api.enemies()) if (e.alfa && Math.hypot(e.x - P.x, e.z - P.z) < 45) out.push([e.x, e.z, 'alpha']);
    return out;
  }

  /* ---------- ganchos desde el juego ---------- */
  function onKill(e) {
    if (S.codicia) ECO.earn(P, 'mundo', S.codicia * M.santuarios.codicia.esenciaPorBaja);
    if (e.mwGold) { ECO.earn(P, 'mundo', e.mwGold); api.dmgNum(e.x, 2, e.z, '+' + e.mwGold, 'ess'); }
    retoProg('matanza'); retoProg('intocable');
    if (e.rank === 'elite' || e.rank === 'jefe') retoProg('elites');
    if (e.alfa) {
      scene.remove(e.alfa.aura); retoProg('alfa');
      const A = M.alfas, ess = A.esencia + A.esenciaPorAnillo * e.alfa.ring; ECO.earn(P, 'mundo', ess);
      dropChest(e.x, e.z, 'alfa', `Alfa ${e.alfa.name}`, e.alfa.cofres);
      if (Math.random() < M.reliquias.alfa) relic(e.x + 1, e.z, `Alfa ${e.alfa.name}`);
      api.banner('¡Alfa derrotado!', `${e.alfa.name} · cofre del alfa${e.alfa.cofres > 1 ? ` x${e.alfa.cofres}` : ''} · +${ess} esencia`, true, 2.6); api.sfx('nest'); G.shake = 0.6; G.flash = 0.4;
    }
  }
  function onHurt() { const R = S.reto; if (R && R.state === 'on' && R.d.id === 'intocable' && R.prog > 0) { R.prog = 0; api.toast('Reto: te han dado, la cuenta vuelve a 0'); } }
  function onNest(n) { retoProg('nidos'); }

  function clear() {
    for (const p of pois) scene.remove(p.g); for (const c of chests) scene.remove(c.m.g); for (const f of falling) { scene.remove(f.m); scene.remove(f.sh); }
    for (const e of alphas) scene.remove(e.alfa.aura);
    pois = []; chests = []; falling = []; alphas = [];
  }
  /** Partida nueva: llamar después de initMap (los anillos 0 y 1 ya abiertos). */
  function reset() {
    clear(); Object.assign(S, { limite: M.expansion.anilloInicial, bought: 0, codicia: 0, reto: null, evento: null, alfas: 0, abiertos: 0, t: 0 });
    for (const h of hexes) if (h.ring <= S.limite && h.state === api.LOCKED) api.setHexState(h, api.WILD);
    for (let r = 0; r <= S.limite; r++) populate(r);
    buildCurtain(); retoT = M.retos.primero; eventT = M.eventos.primero; codiciaT = 0;
  }

  const debug = [
    { label: 'Expandir el páramo', fn: () => (expand() ? `Anillo ${S.limite}` : 'Ya está todo abierto') },
    { label: 'Alfa cerca', fn: () => { const s = spotNear(P.x, P.z, 8, 12); const e = s && spawnAlpha(Math.max(1, S.limite), s); return e ? e.alfa.name : 'Sin sitio'; } },
    { label: 'Cofre a mis pies', input: 'text', placeholder: 'tipo: normal, elite, reto, desafio, alfa, oleada, fugaz, sellado', fn: (v) => { const k = M.cofres.tipos[v] ? v : 'normal'; dropChest(P.x + 2, P.z, k, 'Debug'); return k; } },
    { label: 'Reto nuevo', fn: () => { newReto(); return retoText(S.reto); } },
    { label: 'Cumplir reto', fn: () => { const R = S.reto; if (!R || R.state !== 'on') return 'No hay reto activo'; retoProg(R.d.id, R.n); return 'Hecho'; } },
    { label: 'Evento', input: 'text', placeholder: 'lluvia, fugaz, alfaErrante, plagaDorada', fn: (v) => startEvent(v || null) },
    { label: 'Santuario aquí', input: 'text', placeholder: 'carga, desafio, codicia, iman, alfa', fn: (v) => { const t = M.santuarios[v] ? v : 'carga'; addShrine(t, P.x + 3, P.z); return t; } },
    { label: 'Estado del mapa', fn: () => `anillo ${S.limite}/${maxRing()} · ${pois.filter((p) => p.type === 'vasija').length} vasijas · ${pois.filter((p) => p.type !== 'vasija' && !p.used).length} santuarios · ${chests.length} cofres · ${api.enemies().filter((e) => e.alfa).length} alfas · reto: ${S.reto ? retoText(S.reto) + ' ' + S.reto.state : '-'}` },
  ];

  return { M, S, allowed, expand, reset, clear, update, hud, interact, dropChest, onKill, onHurt, onNest, drawMini, marks, debug, startEvent, spawnAlpha, get chests() { return chests; }, get pois() { return pois; } };
}
