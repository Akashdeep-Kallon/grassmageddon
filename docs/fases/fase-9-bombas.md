# Fase 9 · Bombas

## Qué hay
- **10 bombas en 5 niveles**, consumibles y caras:
  | Nivel | Bomba | Qué hace |
  |---|---|---|
  | 1 | Granada | Barata, mecha corta, radio pequeño. |
  | 1 | Dinamita | Mecha larga, mucho daño a nidos (x2). |
  | 2 | Dinamita terrestre | Mina: se entierra donde cae y estalla al pasar el enjambre (hasta 6 puestas). |
  | 2 | Bomba | Gran radio y purifica la corrupción. |
  | 3 | Relámpago | Aturde 3 s todo en 8 m y salta en cadena. |
  | 3 | Meteorito | Retardada: marca un punto, su sombra avisa y cae 3,5 s después. |
  | 4 | Rayo térmico | Haz desde el cielo que sigue a tu ratón 5 s y lo quema todo. |
  | 4 | Antimateria | Borra los nidos de un plumazo (a las colmenas les quita 2/3). |
  | 5 | Bomba nuclear | Sirena, cuenta atrás de 6 s, hongo y radiación 30 s. |
  | 5 | Bomba del Zar | Cuenta atrás de 9 s y 30 m de radio. Medio mapa. |
- **Desbloqueo por evolución del enjambre**: nivel 1 desde el principio, 2 al 12 %, 3 al 30 %, 4 al 55 % y 5 al 75 %. Puedes guardarlas antes, pero no lanzarlas.
- **Cómo se consiguen**: se fabrican en el **taller (T)** con esencia y **fragmentos** (los que da desguazar en los cofres), o salen de regalo en cofres **Legendarios** (35 %, nivel 3-4) y **Míticos** (siempre, nivel 4-5).
- **Límites**: cada bomba tiene un máximo en la mochila (las grandes, 1) y **como mucho 2 de nivel 5** entre las dos.
- **Recarga global por jugador**: las de nivel 4 y 5 comparten 150 s de recarga.
- **Avisos** en las grandes: sombra en el suelo con borde que parpadea más rápido al acercarse, **sirena** (nivel 5) y **cuenta atrás** arriba en pantalla.
- **Zona protegida**: en 10 m alrededor de cada núcleo y baliza, las de nivel 4 y 5 no dañan estructuras ni núcleos (y la onda y la radiación no te dañan a ti ahí).
- **Fuego amigo (co-op)**: tus bombas nunca dañan tu base ni la de tus aliados. La onda de las de nivel 5 te quita media vida si te pilla fuera de una zona protegida, y la radiación te hace daño: hay que lanzarlas lejos.
- **Contrajuego: Escudo antimisiles** (tecla 8 al construir, 900 de esencia, 1 por base y otro cada 8 regiones). Derriba en el aire una bomba enemiga de nivel 3 o más que caiga en su radio (14-20 m) cada 25-40 s, gastando energía. Ya funciona contra bombas de otros jugadores (preparado para el multijugador); en solitario puedes probarlo con el panel F1.

## Teclas (propuesta)
| Tecla | Acción |
|---|---|
| **Q** | Lanzar la bomba seleccionada hacia el ratón (sin ratón, hacia donde miras) |
| **Tab** / Shift+Tab | Cambiar de bomba |
| **T** | Taller de bombas (o clic en el panel de bombas) |

No ocupan ranura: el panel de bombas va abajo a la derecha, junto a las habilidades, con la seleccionada, su cantidad, la recarga y las demás en pequeño. Q y E siguen girando la cámara en modo construcción (allí no se lanzan bombas).

## Cómo probar
- **F1** → *Fase 9 · Bombas*: abrir taller, evolución al 100 %, +2000 esencia y +100 fragmentos, dar una de cada, dar bomba por id, quitar la recarga, **bomba rival sobre tu base** (meteorito, antimateria o nuclear) y **poner escudo antimisiles junto al núcleo** para ver cómo la derriba, ver reglas.

## Datos para ajustar (`data/bombas.json`)
| Clave | Qué |
|---|---|
| `nivelesPorEvolucion` | evolución necesaria para cada nivel |
| `escalaEvolucion` | cuánto sube el daño con la evolución (para que sigan siendo útiles) |
| `recargaGlobal` | niveles que la comparten y segundos |
| `maxNivel5` | cuántas de nivel 5 puedes llevar |
| `zonaProtegida` | radio y niveles afectados |
| `fuegoAmigo` | si dañan tu base, y cuánto te quita la onda de nivel 5 |
| `cofres` | probabilidad y niveles en cofres Legendarios y Míticos |
| `escudo` | coste, vida, radio, recarga, nivel mínimo que intercepta, límite y energía |
| `lista[]` | coste (esencia y fragmentos), máximo, alcance, mecha, retraso, radio, daño, daño a nidos, aturdir, radiación… |

Generador: `tools/gen_fase9.py` (fuera del repo).

## Avisos
- **Afecta a la evolución**: la radiación sube un poco la evolución del enjambre mientras dura (`radiacion.evolucion`). Una nuclear mal tirada acelera la partida.
- **Afecta a la economía**: los fragmentos ahora compiten entre fusiones (fase 3) y bombas.
- **Afecta a los nidos**: la antimateria y las de nivel 5 pueden limpiar una zona entera de nidos. Por eso van tarde (55 % y 75 % de evolución) y con recarga larga.
- El escudo antimisiles en solitario no tiene a quién derribar todavía (el enjambre no lanza bombas). Si más adelante queréis que el enjambre tenga "artillería" en evolución alta, el escudo ya sirve.
