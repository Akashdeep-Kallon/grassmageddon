# Jefes colosales y minijefes

Tres colosos territoriales (inspirados en los gusanos gigantes de Factorio: viven en su territorio, solo atacan si entras o construyes dentro) y cuatro minijefes errantes. Diseños propios, con las imágenes de referencia del usuario como guía de estilo (gusanos con caparazón por bandas y grietas que brillan, estrella de cinco brazos).

## Colosos
Duermen en un anillo exterior del mapa y **despiertan cuando su región deja de estar bajo la niebla** (al expandirte hacia ellos). Su territorio aparece desde el principio en el minimapa como un círculo rojo discontinuo con "?"; al despertar, el círculo late y hay una flecha roja grande en el borde de la pantalla.

| Coloso | Anillo | Cómo pelea | Punto débil |
|---|---|---|---|
| **Devorador de Ceniza** | 2 | Se hunde y sale debajo de ti (círculo rojo de aviso), escupe un abanico de bolas de fuego, deja charcos de lava con el cuerpo y, por debajo del 50 %, hace llover magma. | Cabeza y cola (el cuerpo aguanta más). |
| **Leviatán Espinado** | 3 | Andanadas de púas desde sus pústulas, embestidas en línea recta (franja roja de aviso), emboscadas bajo tierra y, herido, revienta pústulas que sueltan crías. | Las **pústulas** rosas reciben x2,2; el caparazón solo x0,45. |
| **Estrella Abisal** | 4 | Levanta brazos y los estampa en franjas, gira con los brazos como aspas, dispara anillos y espirales de esporas y cría enjambres. | **Arráncale los brazos** (cada uno tiene su vida): cada brazo perdido expone más el ojo central. |

- Si construyes balizas o edificios dentro de su territorio, el coloso va a por ellos aunque no estés.
- Te persigue mientras estés en su territorio (un 20–25 % más allá si ya te está cazando). Si le pegas desde fuera, también te caza un rato.
- Al morir: cofres en el suelo (4/5/6), mucha esencia, ecos, gemas grandes, purifica una zona enorme y te da un **trofeo permanente** para la partida (+12/15/20 % de daño y +20/30/40 de vida máxima).
- La cámara se aleja un poco al pelear contra un coloso para que se vea entero.

## Minijefes
Aparecen lejos de ti y te persiguen: el primero a los 2:30 y luego cada 200 s bajando a 110 s según la evolución (como mucho 2 a la vez). Barra naranja abajo, rombo naranja en el minimapa.

- **Larva Colosal**: un gusano pequeño que se entierra y sale debajo de ti, y escupe fuego.
- **Matriarca Escupidora**: se queda a distancia, lanza morteros de ácido que dejan charcos y abanicos de proyectiles; cría escupidores.
- **Ariete de Quitina** (desde evolución 10 %): embiste tres veces seguidas (franja de aviso) y se queda **aturdido** 2,6 s recibiendo el doble; si estás cerca, da un pisotón.
- **Tejedora del Vacío** (desde evolución 25 %): se teletransporta a tu lado, teje espirales de proyectiles y abre grietas que dañan.

Recompensa: 1 cofre en el suelo, esencia, ecos, gemas grandes y purifica alrededor.

## Cómo probar
- **F1 → Jefes colosales y minijefes**: despertar los 3 colosos, poner cada coloso a tu lado, poner cada minijefe, quitar 50 % al jefe más cercano, estado.
- Consola: `__UN.COL` (`__UN.COL.status()`, `__UN.COL.bosses`, `__UN.COL.lairs`).

## Datos (`data/colosos.json`)
| Clave | Qué |
|---|---|
| `general` | tope de daño por golpe (para que las bombas no los borren de un toque), zoom de cámara, escalado de vida y daño con la evolución, distancia de la barra |
| `colosos[]` | nombre, anillo y ángulo de la guarida, radio del territorio, vida, daño por contacto, colores, cuerpo (segmentos, radios, púas, pústulas, brazos), velocidades, multiplicador de daño por zona, lista de ataques (cd, peso, aviso, radio, daño, `desde` = fracción de vida perdida para desbloquearlo) y recompensa con trofeo |
| `minijefes` | primer minijefe, intervalo, máximo a la vez, distancia de aparición y los 4 tipos (`desde` = evolución mínima) |

## Archivos
- `js/colosos.js`: todo el sistema (modelos, IA, ataques, avisos, proyectiles, charcos, barra del jefe, minimapa).
- Ganchos pequeños en `game.js`: objetivos para armas/bombas (`nestsAndBosses`, `nearestTargets`, `damageNest`), actualización, limpieza, minimapa, indicadores, zoom de cámara y panel F1.
- `js/data.js` (carga `colosos`) y `js/economy.js` (categoría de ingresos "Jefes").

## Avisos
- Hilo de enemigos: cuando su motor de ataques (`BEST.cast`) esté en main, se pueden pasar ataques de aquí a ese motor. Ahora este módulo no depende de él.
- Hilo del mapa vivo (alfas, velo por anillos): los colosos despiertan cuando su región se abre, así que encajan con el velo. Los alfas son enemigos normales agrandados; los minijefes de aquí tienen modelo y ataques propios.

## Estado al parar (5 dic) y lo que falta
- Hecho, probado y subido en la rama `claude/project-thread-gtpx8z` (PR #7 contra main).
- Falta: equilibrar vida y daño en partidas reales (ahora la vida es una estimación: 6000 / 10000 / 15000 x (1 + evolución x 2)); que un minijefe acompañe a cada gran oleada; pasar ataques al motor `BEST.cast` del hilo de enemigos cuando esté en main; revisar que encaja con el velo por anillos del mapa vivo al fusionar.
- La página jugable con jefes quedó a medio publicar (artifact "GRASSMAGEDDON · jefes colosales": faltan los archivos de código y datos, así que todavía no arranca). Hay que volver a publicar los 44 archivos que faltan (data/, js/, game.js y los últimos iconos).
