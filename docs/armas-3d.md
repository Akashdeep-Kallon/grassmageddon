# Armas 3D (hilo "Modelar las armas en 3D")

## Qué hay
- `js/weapon-models.js`: construye un modelo 3D low-poly para cada una de las 60 armas a partir de su receta.
- `data/modelos-armas.json`: recetas por id (tipo de pieza, medidas, colores, brillo), poses de agarre, animaciones de ataque, escala en la mano y cámara/luz fijas de los iconos.
- El jugador lleva el arma equipada en la mano derecha (game.js: `setHeldWeapon`, `startWeaponAnim`, `updateHeldWeapon`). Al atacar se anima: tajo, estocada, lanzar, latigazo, retroceso, tensar, conjuro, página. El farol pasa a colgar del cinturón.
- `js/arsenal.js` avisa al juego con `api.onEquip(w)` y `api.onAttack(w, cd)`.
- `renderWeaponIcon(id, px)` renderiza cualquier arma con la misma cámara y la misma luz (para sustituir los iconos 2D más adelante).
- `armeria.html`: galería de los 60 modelos con iconos renderizados, visor que gira y descarga PNG.
- Panel debug (F1) → "Armas 3D": abrir la armería, equipar un arma por id, pasar a la siguiente.

## Probado
- Las 60 armas equipadas en partida, atacando, sin errores en consola (Playwright, Three.js servido en local).

## Lo que falta
- Cambiar los iconos 2D del HUD, cofres y ofertas por los renders de `renderWeaponIcon` (decisión ya aprobada; no hecho).
- Ajuste fino de poses y tamaños por arma (arcos y látigos se leen algo finos desde la cámara de juego).
- Versión jugable publicada a medias: https://claude.ai/artifact/SBmcJNbAih9oX9ZMGe8u82 — se subieron 250 de 295 archivos; faltan los últimos 45 iconos SVG (de `spoon.svg` en adelante alfabéticamente), así que algunos iconos no cargan en esa página.
