# Estado del proyecto (5 dic 2026)

Todo está en `main`. Juego web estático: `index.html` + `game.js` + `js/*.js` + `data/*.json` (sin build).
Para probarlo: `python -m http.server` en la raíz del repo y abre `index.html`. Panel de depuración: F1.

## Qué hay fusionado en main
- **Fases 1 a 9** (rama `fase-9-bombas`): HUD, armas con prefijos y definitivo (R), cofres con ruleta, evolución y nidos, grandes oleadas, economía, habilidades de movimiento (H), 132 objetos pasivos y bombas (T, Q, Tab). Detalle en `docs/fases/fase-N-*.md`.
- **Revisión de errores**: construir con B durante la partida, cuelgue con la primera reliquia de un cofre y ritmo inicial más rápido (calma de 75 s y primera gran oleada a los 3,5 min).
- **Imagen nítida** a resolución nativa con MSAA, sin pixelado (PR #1).
- **Mapa vivo** (`js/mundo.js`, `data/mundo.json`): el mapa se expande con cada gran oleada, con alfas, retos y cofres físicos en el mapa. Ver `docs/fases/mapa-vivo.md`.
- **Biomas y decoración** (`js/biomes.js`, `data/biomas.json`). Ver `docs/fases/mapa-biomas.md`.
- **Ur-Hesh, el dios antiguo** (`js/dios.js`, `data/dios.json`): altar con apuestas, dones y maldiciones. Teclas E, X y Z. Ver `docs/fases/dios-antiguo.md`.
- **Reliquias antiguas y Círculo antiguo** (`js/antiguas.js`, `data/antiguas.json`, tecla V). Sustituyen a la tienda de mejoras y a las semillas. Ver `docs/fases/reliquias-antiguas.md`.
- **Jefes colosales y minijefes** (`js/colosos.js`, `data/colosos.json`). Ver `docs/fases/jefes-colosales.md`.
- **Armas en 3D** empuñadas por el jugador (`js/weapon-models.js`, `data/modelos-armas.json`). Ver `docs/armas-3d.md`.
- **Bestiario de enemigos** (`js/bestiario.js`, `data/enemigos.json`). Ver `docs/bestiario.md`.

## Comprobado tras la fusión
- El juego arranca sin errores en consola.
- Se puede construir al principio y con B.
- Los cofres, equipar armas y el combate funcionan.
- Una partida de unos 2,5 min corre sin errores.

## Qué ha quedado a medias o sin probar a fondo
- Cada sistema se hizo en su propia rama a la vez. Al juntarlos se resolvieron conflictos en `game.js`, `js/data.js` y `js/economy.js`, siempre sumando las dos partes.
- **Sin probar a fondo juntos:**
  - Ur-Hesh, el mapa vivo, los colosos, el bestiario y las reliquias antiguas en la misma partida.
  - El equilibrio: hay muchas más fuentes de poder y de enemigos que antes.
- **La tecla E** la usan a la vez el altar de Ur-Hesh, que tiene prioridad si estás cerca, y los puntos de interés del mapa vivo.
- **El reloj de Ur-Hesh** detiene también a los colosos y al bestiario. Se decidió al fusionar.
- **Equilibrio del ritmo:** la primera gran oleada a los 3,5 min es dura si no has construido nada.
- **Textos antiguos:** pueden quedar algunos que hablan de "hordas".
- **Futuro pedido por el usuario:** paso a 3D estilo PokeBonk, co-op e iconos renderizados de modelos low-poly.
- **Ramas antiguas:** siguen en GitHub como historial (`fase-*`, `claude/project-thread-*`). Todo su contenido ya está en main.
