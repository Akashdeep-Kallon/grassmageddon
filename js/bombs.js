/* Bombas (fase 9): consumibles de nivel 1 a 5 que se fabrican en el taller (T) con esencia y fragmentos,
   o salen de cofres Legendarios y Míticos. Q lanza la seleccionada, Tab cambia de bomba.
   Los niveles se desbloquean con la evolución del enjambre; las de nivel 4 y 5 comparten una recarga global por jugador,
   no dañan nada dentro de la zona protegida de los núcleos y las grandes avisan (sombra, sirena y cuenta atrás).
   El escudo antimisiles (edificio) derriba en el aire las bombas enemigas de nivel 3 o más. Todo número: data/bombas.json. */
import { DATA } from './data.js';

export const newBombState = () => ({ inv: {}, sel: null, gcd: 0, made: 0 });

export function createBombs(api) {
  const { THREE, scene, P, G } = api;
  const D = DATA.bombas, BY = Object.fromEntries(D.lista.map((b) => [b.id, b]));
  const S = () => P.bombs;
  const hyp = Math.hypot, rand = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
  const active = [];   // bombas en vuelo, con mecha, minas, marcas retardadas, rayos y zonas de radiación
  const fx = [];       // mallas temporales (destellos, hongos)

  /* ---------- reglas ---------- */
  const tierOpen = (n) => (G.evo || 0) >= D.nivelesPorEvolucion[n - 1];
  const isHigh = (n) => D.recargaGlobal.niveles.includes(n);
  const scale = () => 1 + (G.evo || 0) * D.escalaEvolucion;
  const heldT5 = () => D.lista.filter((b) => b.nivel === 5).reduce((a, b) => a + (S().inv[b.id] || 0), 0);
  const protectedAt = (x, z) => api.cores().some((c) => hyp(c.x - x, c.z - z) < D.zonaProtegida.radio);
  function canHold(b) { const s = S(); if ((s.inv[b.id] || 0) >= b.max) return 'Ya llevas el máximo'; if (b.nivel === 5 && heldT5() >= D.maxNivel5) return `Máximo ${D.maxNivel5} bombas de nivel 5`; return ''; }
  function craftReason(b) {
    if (!tierOpen(b.nivel)) return `Nivel ${b.nivel}: se desbloquea al ${Math.round(D.nivelesPorEvolucion[b.nivel - 1] * 100)} % de evolución`;
    const h = canHold(b); if (h) return h;
    if (G.essence < b.coste.esencia) return 'Te falta esencia';
    if ((G.fragmentos || 0) < b.coste.fragmentos) return 'Te faltan fragmentos';
    return '';
  }
  function craft(id) {
    const b = BY[id]; const r = craftReason(b); if (r) return r;
    api.spend(b.coste.esencia); G.fragmentos = (G.fragmentos || 0) - b.coste.fragmentos;
    add(id, 1); S().made++; return '';
  }
  function add(id, n = 1) { const s = S(); s.inv[id] = Math.min(BY[id].max, (s.inv[id] || 0) + n); if (!s.sel || !s.inv[s.sel]) s.sel = id; }
  const owned = () => D.lista.filter((b) => S().inv[b.id] > 0);
  function cycle(dir = 1) { const o = owned(); if (!o.length) return; const i = o.findIndex((b) => b.id === S().sel); S().sel = o[(i + dir + o.length) % o.length].id; }
  /** Un cofre Legendario (4) o Mítico (5) puede traer una bomba de alto nivel. */
  function fromChest(rar) {
    const c = rar >= 5 ? D.cofres.mitico : rar >= 4 ? D.cofres.legendario : null; if (!c || Math.random() >= c.prob) return null;
    const pool = D.lista.filter((b) => c.niveles.includes(b.nivel) && !canHold(b)); if (!pool.length) return null;
    const b = pool[(Math.random() * pool.length) | 0]; add(b.id); return b;
  }

  /* ---------- mallas ---------- */
  const mat = (color, op = 1, add = false) => new THREE.MeshBasicMaterial({ color, transparent: op < 1 || add, opacity: op, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !add && op >= 1, side: THREE.DoubleSide });
  const shellMat = new THREE.MeshLambertMaterial({ color: 0x2a2833 }), redMat = new THREE.MeshLambertMaterial({ color: 0xb8322a }), fuseMat = mat(0xffd36a);
  function bombMesh(b) {
    const g = new THREE.Group();
    if (b.id === 'dinamita' || b.id === 'mina') { for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 6), redMat); s.position.x = (k - 1) * 0.2; s.rotation.z = Math.PI / 2 * (b.id === 'mina' ? 1 : 0); g.add(s); } }
    else { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28 + b.nivel * 0.05, 1), shellMat); g.add(s); }
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), fuseMat); spark.position.y = 0.35; g.add(spark); g.userData.spark = spark;
    scene.add(g); return g;
  }
  function disc(x, z, r, color, op, y = 0.15) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), mat(color, op)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m); return m; }
  function ringMesh(x, z, r, color, op) { const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.96, r, 64), mat(color, op, true)); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.2, z); scene.add(m); return m; }
  const drop = (m) => { if (!m) return; scene.remove(m); m.traverse?.((o) => { o.geometry?.dispose(); }); };

  /* ---------- uso ---------- */
  function aim(b) {
    const a = api.aimPoint(); let tx = a[0], tz = a[1];
    const dx = tx - P.x, dz = tz - P.z, d = hyp(dx, dz), R = b.alcance || 10;
    if (d > R) { tx = P.x + (dx / d) * R; tz = P.z + (dz / d) * R; }
    return [tx, tz];
  }
  function use() {
    const s = S(), b = BY[s.sel];
    if (G.state !== 'play' || G.building || G.phase === 'build') return false;
    if (!b || !(s.inv[b.id] > 0)) { api.toast('No llevas bombas: fabrícalas en el taller (T)'); return false; }
    if (!tierOpen(b.nivel)) { api.toast(`Las bombas de nivel ${b.nivel} aún no funcionan: el enjambre debe evolucionar más`); return false; }
    if (isHigh(b.nivel) && s.gcd > 0) { api.toast(`Recarga de bombas pesadas: ${Math.ceil(s.gcd)} s`); return false; }
    s.inv[b.id]--; if (isHigh(b.nivel)) s.gcd = D.recargaGlobal.segundos;
    if (!s.inv[b.id]) cycle(1);
    launch(b, 'P', P.x, P.z, ...aim(b));
    return true;
  }
  /** owner: 'P' (tú) o 'rival' (otro jugador, para probar el contrajuego). */
  function launch(b, owner, x0, z0, tx, tz) {
    if (b.tipo === 'lanzar' || b.tipo === 'mina') { active.push({ k: 'fly', b, owner, x0, z0, tx, tz, t: 0, dur: b.vuelo, m: bombMesh(b) }); api.sfx('shoot'); return; }
    if (b.tipo === 'retardada') return mark(b, owner, tx, tz);
    if (b.tipo === 'rayo') { const m = new THREE.Mesh(new THREE.CylinderGeometry(b.ancho * 0.7, b.ancho, 40, 16, 1, true), mat(0xff7a2f, 0.55, true)); m.position.set(tx, 20, tz); scene.add(m); const g = ringMesh(tx, tz, b.ancho * 1.6, 0xffc070, 0.9); active.push({ k: 'beam', b, owner, x: tx, z: tz, t: b.duracion, m, g, wait: b.aviso?.cuentaAtras || 0 }); countdown(b, b.aviso?.cuentaAtras || 0); return; }
  }
  function mark(b, owner, tx, tz) {
    const a = { k: 'mark', b, owner, x: tx, z: tz, t: b.retraso, max: b.retraso, sirenT: 0 };
    if (b.aviso?.sombra) { a.sh = disc(tx, tz, b.radio, 0x000000, 0.0); a.edge = ringMesh(tx, tz, b.radio, b.nivel >= 5 ? 0xff3030 : 0xffb040, 0.8); }
    a.rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 + b.nivel * 0.35, 0), b.id === 'antimateria' ? mat(0x9a50ff, 0.9, true) : new THREE.MeshLambertMaterial({ color: b.nivel >= 5 ? 0x5a5a62 : 0x6a3a22, emissive: 0x401000 }));
    a.rock.position.set(tx, 60, tz); scene.add(a.rock);
    active.push(a); countdown(b, b.aviso?.cuentaAtras || 0);
    if (owner !== 'P') api.toast(`¡${b.nombre} enemiga cayendo sobre tu territorio!`);
    // escudos antimisiles enemigos (del dueño del terreno) la derriban antes de caer
    if (b.nivel >= D.escudo.intercepta) for (const sh of api.shields()) if (sh.owner !== owner && sh.cd <= 0 && hyp(sh.x - tx, sh.z - tz) < sh.shR && api.payShield(sh)) { a.intercept = { sh, t: Math.min(1.2, b.retraso * 0.4) }; sh.cd = sh.recarga; break; }
  }
  let cdEl = null, cdT = 0;
  function countdown(b, secs) {
    if (!secs) return; cdT = secs;
    if (!cdEl) { cdEl = document.createElement('div'); cdEl.id = 'bomb-count'; document.body.appendChild(cdEl); }
    cdEl.dataset.name = b.nombre; cdEl.className = 'show' + (b.nivel >= 5 ? ' t5' : '');
  }

  /* ---------- explosión ---------- */
  function hitArea(x, z, r, dmg, b, owner) {
    const s = scale();
    for (const t of api.targets(x, z, r, 400)) {
      const d = hyp(t.x - x, t.z - z), f = 1 - 0.5 * Math.min(1, d / r), a = Math.atan2(t.z - z, t.x - x);
      if (t.isNest) {
        if (b.borraEstructuras) { if (t.boss) api.damageNest(t, t.maxHp * 0.66); else api.damageNest(t, t.hp + 1, true); }
        else api.damageNest(t, dmg * s * f * (b.danioNidos ?? 1));
      } else {
        api.damageEnemy(t, dmg * s * f, Math.cos(a) * 8 * f, Math.sin(a) * 8 * f, b.nivel >= 3);
        if (b.aturde) { t.act = 'stun'; t.actT = b.aturde; }
        if (b.estado) api.applyStatus(t, b.estado);
      }
    }
    // estructuras: en co-op tus bombas no dañan tu base; las del rival sí, salvo en la zona protegida si son de nivel 4-5
    if (owner !== 'P' || D.fuegoAmigo.estructurasPropias) {
      for (const bd of api.buildings()) { if (hyp(bd.x - x, bd.z - z) > r) continue; if (D.zonaProtegida.niveles.includes(b.nivel) && protectedAt(bd.x, bd.z)) continue; api.damageBuilding(bd, dmg * 0.5 * (b.borraEstructuras ? 99 : 1)); }
      for (const c of api.cores()) { if (hyp(c.x - x, c.z - z) > r) continue; if (D.zonaProtegida.niveles.includes(b.nivel)) continue; api.hurtCore(c, dmg * 0.15); }
    }
    // la onda de las de nivel 5 te alcanza si estás dentro
    if (b.nivel >= 5 && D.fuegoAmigo.jugador && hyp(P.x - x, P.z - z) < r && !protectedAt(P.x, P.z)) api.hurtPlayer(P.maxHp * D.fuegoAmigo.ondaJugador, 'bomb');
  }
  function explode(x, z, b, owner) {
    const r = b.radio;
    hitArea(x, z, r, b.danio, b, owner);
    if (b.purifica) api.purifyCircle(x, z, b.purifica, 4);
    if (b.cadenas) { const ts = api.targets(x, z, r, b.cadenas).filter((t) => !t.isNest); let px = x, pz = z; for (const t of ts) { api.zap([{ x: px, z: pz }, { x: t.x, z: t.z }], 0xffe46a); px = t.x; pz = t.z; } }
    if (b.radiacion) { const R = b.radiacion; active.push({ k: 'rad', b, owner, x, z, t: R.duracion, R, m: disc(x, z, R.radio, 0x3a9a2a, 0.1, 0.13), e: ringMesh(x, z, R.radio, 0x9aff6a, 0.6) }); }
    // efectos
    const big = b.nivel >= 4, col = b.id === 'relampago' ? 0xffe46a : b.id === 'antimateria' ? 0xa060ff : 0xffa040;
    api.ring(x, z, r, col, big ? 1.2 : 0.6); if (big) api.ring(x, z, r * 0.6, 0xffffff, 0.8);
    api.emit(x, 1, z, Math.min(160, 24 + r * 8), [col, 0xffffff, 0x3a2a2a], { speed: 4 + r, up: 6 + r * 0.6, life: 0.8 + r * 0.04, size: 0.2 + r * 0.01 });
    G.shake = Math.max(G.shake, Math.min(1.6, 0.3 + r * 0.06)); if (big) G.flash = Math.max(G.flash, b.nivel >= 5 ? 1 : 0.5);
    api.sfx(b.nivel >= 3 ? 'nest' : 'hit'); if (b.nivel >= 4) api.boom(b.nivel);
    if (b.nivel >= 5) mushroom(x, z, r);
    if (b.id === 'antimateria') { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat(0x5020a0, 0.5, true)); m.position.set(x, 0, z); scene.add(m); fx.push({ m, t: 1.2, max: 1.2, kind: 'implode' }); }
  }
  function mushroom(x, z, r) {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.2, r * 0.9, 16), mat(0xffb070, 0.85)); stem.position.y = r * 0.45; g.add(stem);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 0.42, 20, 12), mat(0xff8040, 0.85)); cap.position.y = r * 0.95; cap.scale.y = 0.6; g.add(cap);
    const base = new THREE.Mesh(new THREE.TorusGeometry(r * 0.5, r * 0.1, 8, 24), mat(0xc07050, 0.7)); base.rotation.x = Math.PI / 2; base.position.y = 0.6; g.add(base);
    g.position.set(x, 0, z); g.scale.setScalar(0.1); scene.add(g); fx.push({ m: g, t: 4, max: 4, kind: 'cloud' });
  }

  /* ---------- actualización ---------- */
  let sirenT = 0;
  function update(dt) {
    const s = S(); if (!s) return;
    if (s.gcd > 0) s.gcd = Math.max(0, s.gcd - dt);
    if (cdT > 0) { cdT -= dt; if (cdEl) { cdEl.textContent = `${cdEl.dataset.name} · ${Math.max(0, Math.ceil(cdT))}`; if (cdT <= 0) cdEl.className = ''; } }
    let siren = false;
    for (let i = active.length - 1; i >= 0; i--) {
      const a = active[i], b = a.b;
      if (a.k === 'fly') {
        a.t += dt; const f = Math.min(1, a.t / a.dur), h = Math.sin(f * Math.PI) * (2 + hyp(a.tx - a.x0, a.tz - a.z0) * 0.25);
        a.m.position.set(a.x0 + (a.tx - a.x0) * f, 0.5 + h, a.z0 + (a.tz - a.z0) * f); a.m.rotation.x += dt * 9;
        if (f >= 1) { a.k = b.tipo === 'mina' ? 'mine' : 'fuse'; a.x = a.tx; a.z = a.tz; a.t = b.tipo === 'mina' ? b.arma : b.mecha; a.m.rotation.set(0, 0, 0); a.m.position.y = 0.3; if (b.tipo === 'mina') { a.m.position.y = 0.08; a.m.scale.y = 0.4; enforceMines(); } }
      } else if (a.k === 'fuse') {
        a.t -= dt; const sp = a.m.userData.spark; sp.visible = Math.sin(G.time * (8 + 30 / Math.max(0.3, a.t))) > 0;
        if (Math.random() < dt * 20) api.emit(a.x, 0.7, a.z, 1, [0xffd36a, 0xff7a2f], { speed: 1.5, up: 2, life: 0.3, size: 0.08 });
        if (a.t <= 0) { drop(a.m); active.splice(i, 1); explode(a.x, a.z, b, a.owner); }
      } else if (a.k === 'mine') {
        if (a.t > 0) { a.t -= dt; continue; }
        a.m.userData.spark.visible = Math.sin(G.time * 4) > 0.6;
        if (api.targets(a.x, a.z, b.activa, 1).some((t) => !t.isNest)) { drop(a.m); active.splice(i, 1); explode(a.x, a.z, b, a.owner); }
      } else if (a.k === 'mark') {
        a.t -= dt; const f = 1 - a.t / a.max;
        if (a.sh) { a.sh.material.opacity = 0.12 + 0.4 * f; a.edge.material.opacity = 0.5 + 0.5 * Math.abs(Math.sin(G.time * (4 + f * 10))); }
        if (b.aviso?.sirena) siren = true;
        if (a.intercept) {
          a.intercept.t -= dt; const ix = a.intercept.sh;
          if (a.intercept.t <= 0) { api.zap([{ x: ix.x, z: ix.z }, { x: a.x, z: a.z }], 0x7ffcff); api.ring(a.x, a.z, 3, 0x7ffcff, 0.6); api.emit(a.x, 12, a.z, 40, [0x7ffcff, 0xffffff], { speed: 8, up: 2, life: 0.8 }); api.toast(`Escudo antimisiles: ${b.nombre} derribada`); clearMark(a); active.splice(i, 1); continue; }
        }
        const y = a.t < 1.2 ? Math.max(0, (a.t / 1.2) * 40) : 60; a.rock.position.y = y; a.rock.rotation.x += dt * 3;
        if (a.t <= 0) { clearMark(a); active.splice(i, 1); explode(a.x, a.z, b, a.owner); }
      } else if (a.k === 'beam') {
        if (a.wait > 0) { a.wait -= dt; a.m.material.opacity = 0.15; continue; }
        a.t -= dt; a.m.material.opacity = 0.45 + 0.15 * Math.sin(G.time * 30);
        if (a.owner === 'P') { const [tx, tz] = api.aimPoint(); const dx = tx - a.x, dz = tz - a.z, d = hyp(dx, dz), v = Math.min(d, 7 * b.giro * dt); if (d > 0.01) { a.x += (dx / d) * v; a.z += (dz / d) * v; } }
        a.m.position.set(a.x, 20, a.z); a.g.position.set(a.x, 0.2, a.z);
        a.tick = (a.tick || 0) - dt; if (a.tick <= 0) { a.tick = 0.2; hitArea(a.x, a.z, b.ancho * 1.6, b.dps * 0.2, b, a.owner); if (b.purifica) api.purifyCircle(a.x, a.z, b.purifica, 2); api.emit(a.x, 0.5, a.z, 6, [0xffa040, 0xffffff], { speed: 3, up: 4, life: 0.4 }); }
        if (a.t <= 0) { drop(a.m); drop(a.g); active.splice(i, 1); }
      } else if (a.k === 'rad') {
        a.t -= dt; const R = a.R; a.m.material.opacity = 0.08 + 0.04 * Math.sin(G.time * 3); a.e.material.opacity = 0.3 + 0.3 * Math.sin(G.time * 5);
        a.tick = (a.tick || 0) - dt;
        if (a.tick <= 0) {
          a.tick = 0.5;
          for (const t of api.targets(a.x, a.z, R.radio, 300)) if (!t.isNest) api.damageEnemy(t, R.dps * 0.5 * scale(), 0, 0, false); else api.damageNest(t, R.dps * 0.5 * scale());
          if (D.fuegoAmigo.jugador && hyp(P.x - a.x, P.z - a.z) < R.radio && !protectedAt(P.x, P.z)) api.hurtPlayer(R.dpsJugador * 0.5, 'bomb');
          if (Math.random() < 0.6) api.emit(a.x + rand(-R.radio, R.radio) * 0.6, 0.4, a.z + rand(-R.radio, R.radio) * 0.6, 3, [0x9aff6a], { speed: 0.6, up: 1.5, life: 1, size: 0.15 });
          api.evoAdd(R.evolucion * 0.5 / R.duracion);
        }
        if (a.t <= 0) { drop(a.m); drop(a.e); active.splice(i, 1); }
      }
    }
    if (siren) { sirenT -= dt; if (sirenT <= 0) { sirenT = 0.9; api.siren(); } } else sirenT = 0;
    for (let k = fx.length - 1; k >= 0; k--) {
      const f = fx[k]; f.t -= dt; const p = 1 - f.t / f.max;
      if (f.kind === 'cloud') { f.m.scale.setScalar(Math.min(1, 0.1 + p * 3)); f.m.traverse((o) => { if (o.material) o.material.opacity = 0.85 * Math.min(1, f.t / 1.5); }); }
      if (f.kind === 'implode') { f.m.scale.setScalar(Math.max(0.01, 1 - p)); }
      if (f.t <= 0) { drop(f.m); fx.splice(k, 1); }
    }
  }
  function clearMark(a) { drop(a.sh); drop(a.edge); drop(a.rock); }
  function enforceMines() { const ms = active.filter((a) => a.k === 'mine' && a.owner === 'P'); const lim = BY.mina.maxColocadas; while (ms.length > lim) { const a = ms.shift(); drop(a.m); active.splice(active.indexOf(a), 1); } }
  function clear() { for (const a of active) { drop(a.m); drop(a.g); drop(a.e); clearMark(a); } active.length = 0; for (const f of fx) drop(f.m); fx.length = 0; cdT = 0; if (cdEl) cdEl.className = ''; }

  /* ---------- HUD ---------- */
  function hud() {
    const s = S(), o = owned(), sel = BY[s.sel];
    return { sel: sel && s.inv[sel.id] > 0 ? { ...sel, n: s.inv[sel.id], locked: !tierOpen(sel.nivel), gcd: isHigh(sel.nivel) ? s.gcd : 0 } : null, others: o.filter((b) => b.id !== s.sel).map((b) => ({ ...b, n: s.inv[b.id] })) };
  }
  return { D, BY, use, launch, craft, craftReason, tierOpen, add, cycle, fromChest, update, clear, hud, owned, protectedAt, active: () => active };
}
