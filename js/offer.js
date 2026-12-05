/* Ventana de elección (arma nueva, accesorio, reliquia): tarjetas comparadas y acciones con tecla.
   No sabe nada del juego: recibe tarjetas ya preparadas y funciones para cada acción. */
let root = null, keymap = {};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** card: { tag, name, rar (0-5), rarName, icon, cls, clsColor, rows: [[label, value, better?]], text, foot } */
function cardHTML(c) {
  if (!c) return '<div class="of-card empty"><span class="of-tag">Nada equipado</span></div>';
  const rows = (c.rows || []).map(([l, v, b]) => `<div class="of-row"><span>${esc(l)}</span><b class="${b === true ? 'up' : b === false ? 'down' : ''}">${esc(v)}</b></div>`).join('');
  return `<div class="of-card r${c.rar}">
    <span class="of-tag">${esc(c.tag)}</span>
    <div class="of-head"><div class="of-ico"><img src="${esc(c.icon)}" alt=""></div>
      <div><span class="of-rar">${esc(c.rarName)}${c.cls ? ` · <i style="color:${esc(c.clsColor)}">${esc(c.cls)}</i>` : ''}</span><h3>${esc(c.name)}</h3></div></div>
    ${rows}${c.text ? `<p>${esc(c.text)}</p>` : ''}${c.foot ? `<p class="of-foot">${esc(c.foot)}</p>` : ''}
  </div>`;
}

/** opts: { title, sub, cards: [card, card], actions: [{ label, key, code, primary, fn }] } */
export function openOffer(opts) {
  if (!root) { root = document.createElement('div'); root.id = 'offer'; root.className = 'screen'; root.hidden = true; document.body.appendChild(root); }
  keymap = {};
  root.innerHTML = `<div class="of-box"><header><h2>${esc(opts.title)}</h2>${opts.sub ? `<p>${esc(opts.sub)}</p>` : ''}</header>
    <div class="of-cards">${opts.cards.map(cardHTML).join('<div class="of-vs">→</div>')}</div>
    <div class="of-actions"></div></div>`;
  const bar = root.querySelector('.of-actions');
  for (const a of opts.actions) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'of-btn' + (a.primary ? ' primary' : '');
    b.innerHTML = `${esc(a.label)}${a.key ? `<kbd>${esc(a.key)}</kbd>` : ''}`;
    const run = () => { closeOffer(); a.fn(); };
    if (a.disabled) { b.disabled = true; bar.appendChild(b); continue; }
    b.addEventListener('click', run); bar.appendChild(b);
    if (a.code) keymap[a.code] = run;
  }
  root.hidden = false;
  setTimeout(() => bar.querySelector('.primary')?.focus({ preventScroll: true }), 30);
}
export function closeOffer() { if (root) root.hidden = true; keymap = {}; }
export const offerOpen = () => !!root && !root.hidden;
/** Devuelve true si la tecla era de la ventana. */
export function offerKey(code) { const f = keymap[code]; if (f) { f(); return true; } return false; }
