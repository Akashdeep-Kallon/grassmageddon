# Fase 4 · Evolución, nidos y tiempo continuo

## Qué hay
- **Tiempo continuo** estilo Factorio: ya no hay "Horda 1, 2, 3…". Al empezar, el mundo está quieto mientras montas la base; al pulsar **¡Empezar!** el reloj corre sin parar.
- **Construir en cualquier momento** con **B**: el mundo sigue, a cámara lenta (30 %). Ya no se repara todo gratis al construir (la reparación llega con la economía, fase 6).
- **Calma inicial de 5 minutos**: solo nidos pequeños, cerca (12–20 m) y pasivos. La corrupción no avanza y nadie ataca tu base.
- **Factor de evolución** (0 → 100 %) visible arriba. Sube con el tiempo, con la **contaminación** de tus estructuras (núcleo, balizas, torres, morteros…) y un poco con cada nido destruido. Cuanto más alta, más despacio sube (como en Factorio).
- **Nidos cada vez más lejos**: `radioMin = radioInicial + evolución × (radioMax − radioInicial)` ±15 %, medido desde tu estructura más cercana. Nunca en territorio reclamado; buscan un lado nuevo para que los ataques lleguen desde varias direcciones.
- **Tamaños según la evolución**: pequeño → mediano (20 %) → grande (45 %) → colmena (70 %, con jefe). Cada uno con su vida, guardias, tamaño de grupo y mezcla de enemigos.
- **Enemigos que escalan** en vida, daño y velocidad con la evolución, y enemigos **élite** (dorados, más duros, 20 % de soltar cofre) y **jefes** (colmenas, sueltan cofre seguro).
- **Mapa más grande**: 4 anillos de regiones en vez de 3 (128 casillas de lado en vez de 100), para que los nidos puedan alejarse.
- La corrupción solo avanza con nidos activos y tu territorio reclamado la limpia poco a poco.

## Cómo probar
- Empieza partida: verás "CALMA 4:59" arriba y el primer nido pequeño a los 25 s.
- **F1** → *Fase 4 · Evolución y nidos*: forzar evolución, +10 %, saltar la calma, nido ahora (tamaño 0–3), ver el radio de aparición (anillos en el suelo), avanzar 60 s, sacar una élite y un jefe, ver estado (evolución, amenaza, contaminación, distancia de cada nido).

## Datos para ajustar (`data/evolucion.json`)
| Clave | Qué |
|---|---|
| `mapa` | anillos de regiones y casillas del mapa |
| `evolucion` | cuánto sube por segundo, por contaminación y por nido |
| `contaminacion` | contaminación por segundo de cada estructura |
| `gracia` | duración de la calma, nidos y radio durante ella, primer nido |
| `nidos` | radio inicial y máximo, variación, banda, separación, intervalo y máximo (al 0 % y al 100 %), tamaños |
| `enemigos` | escalado por evolución, élite y jefe |
| `corrupcion` | velocidad, tope, tendencia hacia tus núcleos y curación del territorio |
| `construccion` | velocidad del mundo al construir y si repara al entrar |

## Decisiones y avisos
- El documento pedía radios de 25 → 120 m; el mapa mide unos 85 m de radio, así que van 18 → 72 m. Si se agranda el mapa, se cambian en datos.
- **Afecta a otros sistemas**: el "número de horda" pasa a ser el **nivel de amenaza** (1 + evolución × 12), que siguen usando las fórmulas antiguas (esporas, crías, ataques). Los cofres por "horda superada" y la bendición del núcleo vuelven en la fase 5 con las grandes oleadas. Los récords siguen guardando el nivel de amenaza.
- Los ataques de los nidos aún van por temporizador; la fase 5 los cambia a contaminación acumulada.
