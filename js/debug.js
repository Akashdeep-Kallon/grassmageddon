/* Panel debug: F1 (o la tecla º) lo abre y lo cierra. Cada fase registra su sección con addDebugSection. */
const sections = [];
let root = null;

export function addDebugSection(title, items) {
  sections.push({ title, items });
  if (root && !root.hidden) render();
}
export const debugOpen = () => !!root && !root.hidden;

function render() {
  root.innerHTML = `<header><b>Debug</b><span>F1 para cerrar</span></header>`;
  for (const s of sections) {
    const sec = document.createElement('section');
    sec.innerHTML = `<h4>${s.title}</h4>`;
    for (const it of s.items) {
      if (it.input) {
        const row = document.createElement('div'); row.className = 'dbg-row';
        const inp = document.createElement('input'); inp.type = it.input; inp.value = it.value ?? ''; inp.placeholder = it.placeholder || '';
        if (it.list) { const dl = document.createElement('datalist'); dl.id = 'dl-' + Math.random().toString(36).slice(2); dl.innerHTML = it.list().map((v) => `<option value="${v}">`).join(''); row.appendChild(dl); inp.setAttribute('list', dl.id); }
        const b = document.createElement('button'); b.type = 'button'; b.textContent = it.label;
        b.onclick = () => report(it.fn(inp.value));
        inp.onkeydown = (e) => { if (e.key === 'Enter') b.click(); };
        row.append(inp, b); sec.appendChild(row);
      } else {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = it.label;
        b.onclick = () => report(it.fn());
        sec.appendChild(b);
      }
    }
    root.appendChild(sec);
  }
  const out = document.createElement('pre'); out.id = 'dbg-out'; root.appendChild(out);
}
function report(v) {
  const out = root.querySelector('#dbg-out');
  if (out && v !== undefined) out.textContent = typeof v === 'string' ? v : JSON.stringify(v, null, 1);
}
export function toggleDebug(force) {
  if (!root) { root = document.createElement('div'); root.id = 'debug'; root.hidden = true; document.body.appendChild(root); }
  root.hidden = force === undefined ? !root.hidden : !force;
  if (!root.hidden) render();
}
addEventListener('keydown', (e) => {
  if (e.code === 'F1' || e.code === 'Backquote') { e.preventDefault(); e.stopImmediatePropagation(); toggleDebug(); }
}, true);
