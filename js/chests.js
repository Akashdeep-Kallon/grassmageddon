/* Cofres (fase 3): tirada de rareza con suerte y pity, contenido (arma, accesorio o reliquia)
   y la ruleta horizontal estilo caja de CS. Todo va por jugador (P.cofres) para el co-op futuro.
   La ruleta es solo presentación: el premio se decide ANTES de girar, con las probabilidades que se enseñan. */
import { DATA } from './data.js';

export function newChestState() { return { n: 0, pity: 0, abiertos: 0, hist: [0, 0, 0, 0, 0, 0], hitos: 0 }; }

/** api: { P, G, ARS, ico, tone, sfx } */
export function createChests(api) {
  const { P, ARS } = api, CF = DATA.cofres, NR = CF.rarezas.pesos.length;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const rarNames = () => ARS.C.rarezas, rarCols = () => ARS.C.coloresRareza;

  /* ---------- probabilidades ---------- */
  const luck = () => Math.min(CF.suerte.tope, CF.suerte.base + ARS.gs('suerte') + (P.suerteExtra || 0) + (P.suerteAyuda || 0));
  /** Pesos normalizados (0..1) por rareza. forced = solo rarezas >= pity.rarezaMin. */
  function odds(forced = pityDue()) {
    const L = luck(), w = CF.rarezas.pesos.map((p, i) => (forced && i < CF.pity.rarezaMin ? 0 : p * (1 + L * CF.suerte.porPunto * i)));
    const t = w.reduce((a, b) => a + b, 0); return w.map((x) => x / t);
  }
  const pityEvery = () => Math.max(5, CF.pity.cada - Math.round(P.ig?.pity || 0)); // los objetos (pepita grande) acortan la garantía
  const pityDue = () => P.cofres.pity >= pityEvery() - 1;
  const pityLeft = () => Math.max(1, pityEvery() - P.cofres.pity);
  function pickW(ws) { let r = Math.random() * ws.reduce((a, b) => a + b, 0); for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0) return i; } return ws.length - 1; }
  function rollRarity() { return pickW(odds()); }

  /* ---------- contenido ---------- */
  const pools = {
    arma: Object.values(ARS.W), accesorio: Object.values(ARS.ACC), reliquia: Object.values(ARS.REL),
  };
  /** Un objeto de ese tipo y rareza; si no hay de esa rareza baja (y si no, sube) hasta encontrar. */
  function pickItem(tipo, rar, filter = () => true) {
    for (let d = 0; d < NR; d++) for (const r of [rar - d, rar + d]) {
      const list = pools[tipo].filter((x) => x.rareza === r && filter(x)); if (list.length) return list[Math.floor(Math.random() * list.length)];
    }
    return pools[tipo][0];
  }
  function rollContent(rar) {
    const c = CF.contenido, tipo = ['arma', 'accesorio', 'reliquia'][pickW([c.arma, c.accesorio, c.reliquia])];
    if (tipo === 'arma') {
      const own = (window.ANTIGUAS?.senda().clases[0]) || ARS.cls(), mine = Math.random() < c.armaPropia;
      const def = pickItem('arma', rar, (x) => (mine ? x.clase === own : x.clase !== own));
      return { tipo, rar, id: def.id, def, weapon: ARS.makeWeapon(def.id) };
    }
    const def = pickItem(tipo, rar); return { tipo, rar, id: def.id, def };
  }
  /** Gasta un cofre y decide el premio. force = rareza fija (debug). */
  function openOne(force = null) {
    const S = P.cofres, rar = force ?? rollRarity();
    S.pity = rar >= CF.pity.rarezaMin ? 0 : S.pity + 1; S.abiertos++; S.hist[rar]++;
    const res = rollContent(rar);
    res.corazon = rar === NR - 1 && !P.loadout.unlocked[6] && Math.random() < DATA.cofres.corazonDemoniaco.enMitico;
    return res;
  }
  /** Debug: simula n aperturas sin tocar tu partida. */
  function simulate(n) {
    const keep = P.cofres; P.cofres = newChestState(); const hist = [0, 0, 0, 0, 0, 0], tipos = { arma: 0, accesorio: 0, reliquia: 0 };
    let maxDry = 0, dry = 0;
    for (let k = 0; k < n; k++) { const r = openOne(); hist[r.rar]++; tipos[r.tipo]++; dry = r.rar >= CF.pity.rarezaMin ? 0 : dry + 1; maxDry = Math.max(maxDry, dry); }
    P.cofres = keep; return { hist, tipos, maxDry };
  }
  function give(n = 1, why = '') { P.cofres.n += n; api.onGain?.(n, why); }

  /* ---------- ruleta ---------- */
  let root = null, anim = null;
  const isOpen = () => !!root && !root.hidden;
  function build() {
    root = document.createElement('div'); root.id = 'chest'; root.className = 'screen'; root.hidden = true; document.body.appendChild(root);
    root.addEventListener('click', (e) => { if (e.target.closest('.ch-odds-t')) { root.classList.toggle('show-odds'); return; } if (!e.target.closest('.ch-side')) skip(); });
  }
  function itemIcon(tipo, def) { return api.ico(def.icono); }
  function cellHTML(it, win = false) {
    return `<div class="ch-cell r${it.rar}${win ? ' win' : ''}" style="width:${CF.ruleta.anchoCasilla - 8}px"><div class="ch-ico"><img src="${esc(itemIcon(it.tipo, it.def))}" alt=""></div><span>${esc(it.def.nombre)}</span><i></i></div>`;
  }
  function oddsHTML() {
    const o = odds(false), forced = pityDue();
    return `<div class="ch-side"><button class="ch-odds-t" type="button">Probabilidades</button><div class="ch-odds">
      ${o.map((p, i) => `<div class="ch-orow r${i}"><b></b><span>${esc(rarNames()[i])}</span><em>${(p * 100).toFixed(p < 0.1 ? 1 : 0).replace('.', ',')} %</em></div>`).join('')}
      <p>Suerte ${luck()} / ${CF.suerte.tope} · ${forced ? '<strong>Este cofre garantiza Épico o mejor</strong>' : `Épico o mejor garantizado en ${pityLeft()} cofres`}</p>
      <p class="dim">Contenido: arma ${CF.contenido.arma} % · accesorio ${CF.contenido.accesorio} % · reliquia ${CF.contenido.reliquia} %. Las armas son de tu clase el ${Math.round(CF.contenido.armaPropia * 100)} % de las veces.</p>
    </div></div>`;
  }
  /** Abre la ruleta: decide el premio, gira y llama a done(res). */
  function spin(done, force = null) {
    if (!root) build();
    const R = CF.ruleta, forced = pityDue(), res = openOne(force), base = odds(false);
    // casillas de relleno: tiradas reales con las probabilidades sin pity (así la tira "se ve" como las odds)
    const cells = [];
    for (let k = 0; k < R.casillas; k++) { const r = pickW(base), tipo = ['arma', 'accesorio', 'reliquia'][pickW([CF.contenido.arma, CF.contenido.accesorio, CF.contenido.reliquia])]; cells.push({ tipo, rar: r, def: pickItem(tipo, r) }); }
    // señuelos: algo muy bueno justo al lado del premio, para el "¡casi!"
    for (let s = 0; s < R.senuelos; s++) { const pos = R.ganadora + (s % 2 ? -1 : 1) * (1 + Math.floor(s / 2)), r = Math.random() < 0.3 ? 5 : 4, tipo = 'arma'; cells[pos] = { tipo, rar: r, def: pickItem(tipo, r) }; }
    cells[R.ganadora] = res;
    root.className = 'screen'; root.hidden = false;
    root.innerHTML = `<div class="ch-box">
      <header><span class="ch-eyebrow">${forced ? 'Garantía activada' : `Cofre ${P.cofres.abiertos}`}</span><h2>Cofre del guardián</h2><p>${P.cofres.n > 0 ? `Te quedan ${P.cofres.n}` : 'Era el último'} · clic o Espacio para saltar</p></header>
      <div class="ch-reel"><div class="ch-strip">${cells.map((c, i) => cellHTML(c, i === R.ganadora)).join('')}</div><div class="ch-mark"></div></div>
      <div class="ch-result"></div>
    </div>${oddsHTML()}`;
    const strip = root.querySelector('.ch-strip'), reel = root.querySelector('.ch-reel'), cw = R.anchoCasilla;
    const center = reel.clientWidth / 2, jitter = (Math.random() - 0.5) * cw * 0.7;
    const end = R.ganadora * cw + cw / 2 + jitter - center, t0 = performance.now(), dur = R.duracion * 1000;
    let lastCell = -1;
    anim = { res, done, end, strip, finished: false, dur, t0 };
    const ease = (t) => 1 - Math.pow(1 - t, 4.2);
    const stepF = (now) => {
      if (!anim || anim.finished) return;
      const t = Math.min(1, (now - anim.t0) / anim.dur), x = ease(t) * end;
      strip.style.transform = `translateX(${-x}px)`;
      const cell = Math.floor((x + center) / cw);
      if (cell !== lastCell) { lastCell = cell; api.tone?.(1500 + Math.random() * 200, 900, 'square', 0.025, 0.05 + 0.05 * (1 - t)); }
      if (t >= 1) land(); else requestAnimationFrame(stepF);
    };
    requestAnimationFrame(stepF);
    api.tone?.(220, 440, 'sawtooth', 0.35, 0.12);
  }
  function skip() {
    if (!anim) return;
    if (anim.finished) { finish(); return; }
    anim.t0 = performance.now() - anim.dur * 0.97; // salta al final del giro
  }
  function land() {
    const { res, strip, end } = anim; anim.finished = true;
    strip.style.transform = `translateX(${-end}px)`;
    const cols = rarCols(), r = res.rar;
    root.classList.add('landed', 'r' + r); root.style.setProperty('--rc', cols[r]);
    // sonido por rareza: cuanto más rara, más notas y más agudas
    const notes = [[330], [330, 440], [392, 523], [440, 554, 659], [523, 659, 784, 1046], [523, 659, 784, 1046, 1318]][r];
    notes.forEach((f, i) => api.tone?.(f, f * 1.01, r >= 4 ? 'triangle' : 'sine', 0.35 + i * 0.05, 0.16, i * 0.09));
    if (r >= 4) api.sfx?.('nest');
    const tipoTxt = { arma: 'Arma', accesorio: 'Accesorio', reliquia: 'Reliquia' }[res.tipo];
    root.querySelector('.ch-result').innerHTML = `<span class="ch-rar">${esc(rarNames()[r])} · ${tipoTxt}</span><b>${esc(res.weapon ? ARS.weaponName(res.weapon) : res.def.nombre)}</b>${res.corazon ? '<em>¡Y un Corazón demoníaco! Se abre la 6.ª ranura de accesorio</em>' : ''}<button class="of-btn primary" type="button">Continuar <kbd>Espacio</kbd></button>`;
    root.querySelector('.ch-result button').addEventListener('click', (e) => { e.stopPropagation(); finish(); });
    anim.ready = performance.now() + 350;
  }
  function finish() {
    if (!anim || !anim.finished || performance.now() < (anim.ready || 0)) return;
    const { res, done } = anim; anim = null; root.hidden = true; done(res);
  }
  /** Teclas mientras la ruleta está abierta. Devuelve true si la usa. */
  function key(code) {
    if (!isOpen()) return false;
    if (code === 'Space' || code === 'Enter' || code === 'KeyG') { skip(); return true; }
    if (code === 'KeyO') { root.classList.toggle('show-odds'); return true; }
    return true; // la ruleta se traga las demás teclas
  }

  return { odds, luck, pityLeft, pityDue, rollRarity, rollContent, openOne, simulate, give, spin, isOpen, key, CF };
}
