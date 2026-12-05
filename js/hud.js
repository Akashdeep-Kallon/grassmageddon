/* HUD de equipo: arma (R) con su definitivo, reliquia, accesorios, habilidades y objetos pasivos.
   Solo dibuja: el estado vive en el loadout del jugador (js/loadout.js). */
import { DATA } from './data.js';
import { lockedReason, ultPct, ultReady } from './loadout.js';

const $ = (id) => document.getElementById(id);
let icon = () => '';
const el = {};

export function initLoadoutHud(iconURL) {
  icon = iconURL;
  Object.assign(el, {
    wpSlot: $('wp-slot'), wpIco: $('wp-ico'), wpLv: $('wp-lv'), wpName: $('wp-name'), wpClass: $('wp-class'),
    ultFill: $('ult-fill'), ultLabel: $('ult-label'), wpCard: $('weapon-card'),
    relic: $('relic-slot'), acc: $('acc-slots'), accCount: $('acc-count'), abil: $('ability-slots'), items: $('item-strip'),
  });
}

const tip = (name, desc) => `${name}${desc ? '\n' + desc : ''}`;
const src = (n) => (n && n.includes('/') ? n : icon(n));
const rar = (o) => (o && o.rar !== undefined ? ` rar r${o.rar}` : '');

/** weapon: { name, icon, level, clase, desc } · relic / accessories: { name, icon, level, desc } · items: [{ name, icon, n, max, desc }] */
export function renderLoadoutHud(L, { weapon, relic, accessories = [], items = [] }) {
  // arma + definitivo
  el.wpSlot.classList.toggle('empty', !weapon);
  if (weapon) {
    el.wpIco.src = src(weapon.icon); el.wpSlot.className = 'slot weapon' + rar(weapon); el.wpClass.style.color = weapon.clsColor || ''; el.wpIco.hidden = false;
    el.wpLv.textContent = weapon.level ?? ''; el.wpName.textContent = weapon.name; el.wpClass.textContent = weapon.clase || '';
    el.wpCard.title = tip(weapon.name, weapon.desc);
  } else { el.wpIco.hidden = true; el.wpName.textContent = 'Sin arma'; el.wpClass.textContent = ''; }

  // reliquia
  el.relic.className = 'slot relic' + (relic ? rar(relic) + (relic.off ? ' off' : '') : ' empty');
  el.relic.innerHTML = relic ? `<img src="${src(relic.icon)}" alt="">` : '';
  el.relic.title = relic ? tip(relic.name, relic.desc) : 'Reliquia: vacía';

  // accesorios: abiertos, vacíos y bloqueados
  const max = DATA.hud.accesorios.ranurasMaximas;
  el.acc.innerHTML = '';
  for (let k = 0; k < max; k++) {
    const d = document.createElement('div'), a = accessories[k];
    if (k >= L.accSlots) { d.className = 'slot locked'; d.title = `Ranura ${k + 1} bloqueada\n${lockedReason(k + 1)}`; }
    else if (a) { d.className = 'slot' + rar(a) + (a.off ? ' off' : ''); d.innerHTML = `<img src="${src(a.icon)}" alt="">${a.level > 1 ? `<span class="lv">${a.level}</span>` : ''}`; d.title = tip(a.name, a.desc); }
    else { d.className = 'slot empty'; d.title = `Ranura ${k + 1}: vacía`; }
    el.acc.appendChild(d);
  }
  el.accCount.textContent = `${accessories.length}/${L.accSlots}`;

  // habilidades de movimiento
  el.abil.innerHTML = '';
  for (const h of L.abilities) {
    const d = document.createElement('div');
    d.className = 'slot ability-slot' + (h.id ? '' : ' locked');
    d.dataset.key = h.tecla;
    d.innerHTML = `${h.id ? `<img src="${src(h.icono)}" alt=""><span class="cd"></span><b class="chg"></b>` : ''}<kbd>${h.etiqueta}</kbd>`;
    d.title = h.id ? `${h.nombre} (${h.etiqueta})` : `Habilidad por desbloquear (${h.etiqueta})`;
    el.abil.appendChild(d);
  }

  // objetos pasivos: se acumulan sin ocupar ranura
  el.items.innerHTML = items.map((it) => `<div class="item${it.max && it.n >= it.max ? ' maxed' : ''}${rar(it.rareza !== undefined ? { rar: it.rareza } : null)}" title="${tip(it.name, it.desc).replace(/"/g, '&quot;')}"><img src="${src(it.icon)}" alt=""><span>${it.n}</span></div>`).join('');
  el.items.hidden = !items.length;
}

/** Barras que cambian cada fotograma: definitivo y recargas. cds: { [abilityId]: [restante, total] } */
export function updateLoadoutHud(L, cds, charges = {}) {
  const p = ultPct(L), ready = ultReady(L);
  el.ultFill.style.transform = `scaleX(${p})`;
  el.ultLabel.textContent = ready ? '¡Definitivo listo!' : `Definitivo ${Math.floor(p * 100)}%`;
  el.wpCard.classList.toggle('ready', ready);
  for (const d of el.abil.children) {
    const h = L.abilities.find((a) => a.tecla === d.dataset.key), cd = h && cds[h.id];
    const c = d.querySelector('.cd'); if (c && cd) c.style.setProperty('--p', cd[1] ? cd[0] / cd[1] : 0);
    const ch = d.querySelector('.chg'); if (ch && h) { const n = charges[h.id]; ch.textContent = n > 1 ? n : ''; }
  }
}
