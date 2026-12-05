/* Carga los archivos de datos de data/*.json antes de que arranque el juego.
   Todos los números de equilibrio viven ahí: para añadir un sistema, añade su nombre a FILES. */
const FILES = ['hud', 'clases', 'armas', 'prefijos', 'accesorios', 'reliquias', 'ataques', 'cofres', 'evolucion', 'oleadas', 'economia', 'habilidades', 'objetos', 'bombas', 'mundo', 'biomas', 'dios', 'antiguas', 'colosos', 'modelos-armas', 'enemigos'];
export const DATA = {};
await Promise.all(FILES.map(async (f) => {
  const r = await fetch(`data/${f}.json`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`No se pudo cargar data/${f}.json (${r.status})`);
  DATA[f] = await r.json();
}));
