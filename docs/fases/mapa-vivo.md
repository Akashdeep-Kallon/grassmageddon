# Mapa vivo · el páramo se expande y se llena de cosas que hacer

Inspirado en las partidas de Megabonk y PokeBonk (mapas con santuarios, cofres por todas partes, alfas territoriales y retos), con nombres y diseño propios.

## Qué hay
- **El páramo se expande con cada gran oleada.** Empiezas con la base y el primer anillo de regiones. Más allá hay un **velo** de luz que no se puede cruzar (ni tú, ni nidos, ni balizas, ni oleadas). Cada gran oleada superada abre el anillo siguiente (5 anillos en total) con un aviso grande, esencia y cosas nuevas que descubrir.
- **Ritmo más rápido.** Calma de 75 s (antes 5 min), primera gran oleada a los 2:30 (antes 9:00) y luego cada 3 min bajando a 2 min (antes 8 → 4).
- **Cofres físicos en el mapa.** Todas las recompensas en cofre caen en el suelo con un haz de luz, marca en el minimapa y flecha en el borde de la pantalla. Al tocarlos se abre la ruleta al momento. Cada tipo de cofre tiene su color y **suerte extra**:
  - Cofre (nido, hitos de regiones, libres por el mapa), de élite, del reto, del desafío, de la oleada, del alfa (+10 suerte, x2 en las colmenas y tótems), **fugaz** (desaparece en 45 s) y **sellado** (cuesta esencia, cada uno sube el precio de los siguientes, tecla E).
- **Alfas.** Enemigos enormes de color violeta con nombre propio ("Colmillo de Ceniza", "Madre Espina"…), aura y barra de vida. Vigilan su guarida y te persiguen si te acercas. Sueltan un cofre del alfa y mucha esencia. Aparecen en cada anillo nuevo, en eventos y en los tótems.
- **Santuarios y altares** (tecla **E** al lado; el aviso aparece abajo):
  - **Santuario de carga**: quédate dentro del círculo 6 s y elige una mejora.
  - **Altar del desafío**: invoca una horda alrededor; acábala a tiempo y gana un cofre del desafío.
  - **Ídolo de la codicia**: más esencia por enemigo, pero te caen manadas cada 22 s. Se acumula.
  - **Pozo de savia**: atrae toda la experiencia del mapa.
  - **Tótem del alfa**: despierta un alfa ahí mismo; su cofre vale doble.
- **Vasijas** por todo el mapa: se rompen al tocarlas o al pasar con la embestida. Sueltan esencia, experiencia, curación, un imán o, a veces, un cofre. Las que tienen cristal dan el triple.
- **Retos** (panel a la derecha): siempre hay uno activo. "Abate 25 enemigos en 45 s", "Abate 20 sin recibir daño", "Rompe 5 vasijas", "Destruye un nido", "Abate élites", "Activa santuarios", "Consigue una racha", "Derrota a un alfa". Al cumplirlo cae un cofre del reto a tus pies. Crecen con cada anillo abierto. Durante la calma solo salen los que se pueden hacer sin muchos enemigos.
- **Eventos del mapa** cada 75–120 s: **lluvia de savia** (caen cristales de experiencia del cielo), **cofre fugaz** (lejos, 45 s para llegar), **alfa errante** y **plaga dorada** (te rodea una manada de élites que sueltan esencia).

## Cómo probar
- Juega normal: en el primer minuto ya tienes vasijas, un santuario de carga, un altar, un alfa y un cofre sellado cerca. Muévete con WASD, E para usar altares y cofres sellados.
- **F1** → *Mapa vivo*: expandir el páramo, alfa cerca, cofre a tus pies (por tipo), reto nuevo, cumplir reto, lanzar evento, poner un santuario, ver el estado del mapa.
- Consola: `__UN.MUN` (estado en `__UN.MUN.S`).

## Datos para ajustar (`data/mundo.json`)
| Clave | Qué |
|---|---|
| `expansion` | anillo inicial, anillos por oleada, esencia al expandir, colores y alto del velo |
| `poblacion` | cuántas vasijas, santuarios, altares, cofres y alfas salen en cada anillo, separación |
| `cofres` | abrir al recoger, radio, tipos (color, suerte extra, tamaño, caducidad), precio del cofre sellado |
| `vasijas` | radio, botín por pesos, esencia, experiencia, curación, cristales |
| `santuarios` | carga (radio, tiempo), desafío (enemigos, tiempo, élites), codicia, pozo, tótem |
| `alfas` | rango (vida, daño, escala, xp), tipos, esencia, cofres, nombres |
| `retos` | lista con n y tiempo por anillo, pausa, recompensa, retos de la calma |
| `eventos` | cada cuánto, lista con pesos y parámetros |
| `reliquias` | probabilidad de soltar una reliquia antigua por fuente (si el sistema de reliquias antiguas está presente: `window.ANTIGUAS.drop`) |

También cambian: `data/evolucion.json` (mapa de 5 anillos y 152 casillas, calma de 75 s y primer nido a los 12 s, del hilo de errores) y `data/oleadas.json` (primera gran oleada a 150 s, intervalo 180 → 120 s).

## Decisiones y avisos
- El "número de horda" sigue siendo la gran oleada: **cada gran oleada superada = el mapa crece un anillo**. Si prefieres que crezca al empezar la oleada o por tiempo, se cambia en el código de `bigWaveCleared`.
- Los cofres ya no se suman solos al contador: hay que ir a por ellos. La tecla G sigue sirviendo para los que guardaste (si tocas un cofre mientras hay otra ventana abierta, va al contador).
- Los cofres de colmena ahora caen como cofres del alfa (más suerte).
- Archivos: `js/mundo.js` (todo el sistema) y ganchos pequeños en `game.js` (filtro de anillo en nidos, balizas y oleadas; cofres físicos; tecla E; minimapa e indicadores; panel F1).
