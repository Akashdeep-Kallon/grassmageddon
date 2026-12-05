# Fase 3 · Cofres estilo caja de CS

## Qué hay
- **Cofres** que solo se ganan jugando: nido destruido (+1), Colmena Madre (+2), horda superada (+1), hitos de regiones conquistadas (2, 4, 6, 9, 12…) y botín raro de élite (un cofre dorado que suelta un enemigo; los brutos tienen más probabilidad).
- **Ruleta horizontal**: tira de 56 casillas que frena poco a poco con un clic por casilla, señuelos legendarios o míticos junto al premio para el "¡casi!", fondo y sonido según la rareza. Se salta con clic o Espacio.
- **El premio se decide antes de girar** con las probabilidades que se enseñan a la derecha (en pantallas estrechas, botón "Probabilidades" o tecla O).
- **Rarezas del PDF**: 50 / 26 / 13 / 7 / 3 / 1 %. La **suerte** sube las raras y tiene tope (25 puntos → mítico 3,2 %).
- **Garantía (pity)**: si llevas 19 cofres sin Épico o mejor, el 20.º lo garantiza. El HUD muestra cuántos faltan.
- **Contenido**: arma 50 %, accesorio 30 %, reliquia 20 %. El 60 % de las armas son de tu clase.
- **Fusiones estilo Terraria** (15 recetas): si llevas un arma y el cofre te da su pareja, puedes fusionarlas pagando fragmentos (tecla F). La fusión hereda el mejor prefijo.
- **Corazón demoníaco**: sale de la primera Colmena Madre (y con un 50 % en cofres míticos) y abre la 6.ª ranura de accesorio.
- La ventana de **subida de nivel** usa ya el estilo de PC del resto (Barlow, paneles oscuros finos).

## Cómo probar
- En partida, botón **Cofres** abajo a la derecha o tecla **G**.
- **F1** → sección *Fase 3 · Cofres*: +1 / +10 cofres, abrir cofre de una rareza, **simular 100 y 10.000 cofres** (reparto real y racha máxima sin Épico), suerte extra, poner la garantía a punto, +100 fragmentos, probar fusión (`muramasa+volcan`), ver estado.

## Datos para ajustar (`data/cofres.json`)
| Clave | Qué |
|---|---|
| `rarezas.pesos` | probabilidad base de cada rareza |
| `suerte.porPunto`, `suerte.tope` | cuánto mejora cada punto y el máximo |
| `pity.cada`, `pity.rarezaMin` | cada cuántos cofres y qué rareza se garantiza |
| `contenido` | reparto arma / accesorio / reliquia y % de armas de tu clase |
| `fuentes` | cofres por nido, colmena, horda, hitos de regiones y probabilidad de élite por enemigo |
| `corazonDemoniaco` | de dónde sale el corazón |
| `ruleta` | casillas, ganadora, duración, ancho y señuelos |
| `fusiones.recetas` | parejas, resultado y coste en fragmentos |

## Efectos en otros sistemas
- Mientras giras o eliges, el juego está en pausa. Los niveles que ganes en ese momento se abren al cerrar la ventana.
- Los fragmentos (de desguazar) ahora sirven para fusionar. En la fase 6 tendrán más usos.
- Las fuentes "horda superada" y "hitos" se adaptarán cuando las hordas pasen a tiempo continuo (fases 4 y 5).
