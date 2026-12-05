# Fase 5 · Ataques por contaminación y grandes oleadas

## Qué hay
- **Ataques por contaminación** (como en Factorio): cada nido acumula la contaminación que le llega de tus estructuras (cuanto más cerca, más). Al pasar su umbral manda un grupo de ataque hacia la estructura que más le contamina. Ya no atacan por temporizador.
- **Grandes oleadas programadas**: la primera a los 3,5 minutos y luego cada 4,5 minutos, bajando hasta 2,5 con la evolución (revisión: antes 9 y 8 min, demasiado tiempo sin nada que hacer). Arriba se ve siempre "gran oleada en m:ss".
- **Aviso de 30 s**: cuenta atrás roja en pantalla, dirección de llegada ("desde el noreste"), tamaño previsto, flecha en el borde, círculo en el minimapa y anillos rojos en el punto de llegada. La oleada sale de la frontera de tu terreno explorado en esa dirección (abre la niebla si hace falta).
- **Tamaño de la oleada** = base + evolución + nidos activos + **tu territorio** (más regiones = oleadas más grandes, para frenar al que va primero). Con evolución alta trae élites y un jefe.
- **Recompensa al superarla**: cofre (dos cada 5 oleadas), esencia, reparación de núcleos, curación y la bendición del núcleo (mejora a elegir).
- **IA de asalto**: los grupos van primero a por las torres y morteros que tengan cerca del camino y golpean los muros con los que se topan. Si hay un hueco, pasan hasta tus núcleos y balizas (los edificios de producción). Una base bien cerrada aguanta; una con huecos cae.

## Cómo probar
- **F1** → *Fase 5 · Ataques y oleadas*: gran oleada en 30 s (con aviso), gran oleada ya, ataque del nido más cercano, llenar la contaminación de los nidos, ver estado (próxima oleada, dirección, tamaño previsto, contaminación de cada nido).

## Datos para ajustar (`data/oleadas.json`)
| Clave | Qué |
|---|---|
| `contaminacionNidos` | alcance, umbral por tamaño de nido, tamaño de los grupos, excavadores |
| `oleadas.primera`, `intervalo`, `aviso` | cuándo llegan y cuánto avisan |
| `oleadas.tamano` | fórmula del tamaño (base, evolución, nidos, territorio) |
| `oleadas.recompensa` | cofres, esencia, curación, reparación y bendición |
| `oleadas.llegada.angulo` | margen de dirección |
| `ia` | radio en el que buscan torretas y qué cuenta como torreta |
| `data/evolucion.json → contaminacion` | cuánto contamina cada estructura |

## Avisos
- Las torres y morteros ahora atraen a los grupos: protegerlas con muros importa más.
- Cada estructura que construyes contamina: más base = más ataques y evolución más rápida.
