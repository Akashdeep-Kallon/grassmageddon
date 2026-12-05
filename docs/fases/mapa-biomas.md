# Mapa con biomas

## Qué hay
- **6 biomas** (data/biomas.json): Pradera de flores (centro), Bosque profundo, Arboleda otoñal, Ruinas antiguas, Ciénaga y Campos de cristal. Cada región hexagonal recibe uno según su ángulo alrededor del núcleo; el giro de los sectores cambia en cada carga. Los bordes entre biomas ondulan en vez de seguir los lados de los hexágonos.
- **Suelo** por bioma: dos tonos mezclados con ruido, manchas (musgo, hojarasca, losas de piedra en las ruinas), caminos teñidos y charcas en la ciénaga (una lámina de agua animada con orillas curvas).
- **17 adornos** instanciados: árboles, pinos, árboles muertos, arbustos, flores, helechos, setas, setas luminosas, rocas, rocas grandes, juncos, nenúfares, cristales grandes y pequeños, columnas, columnas caídas y tumbas. Árboles, pinos, columnas, rocas grandes y cristales grandes **bloquean el paso** (enjambre y guardiana) y no dejan construir encima.
- **9 monumentos**, uno en la mayoría de regiones: círculo de menhires, pozo, árbol ancestral, árbol muerto gigante, arco ceremonial con farolillos, torre en ruinas, arco roto, estatua de la guardiana y geoda de cristal. Bloquean el paso y tienen luces animadas.
- **Forma**: fuera del mapa hay acantilados en terrazas, cubiertos con la vegetación del bioma vecino. En el lado de la cámara (sur) son bajos para no tapar a la guardiana.
- **Luciérnagas** con el color de cada bioma.
- **Transparencia**: árboles y monumentos se difuminan con tramado cuando tapan a la guardiana.
- La corrupción **marchita** flores, arbustos, helechos, setas y juncos, y **seca** las charcas.
- El rótulo de zona del HUD (antes fijo, "Páramo Marchito") muestra el bioma donde está la guardiana.

## Para otros sistemas
- `BIO.biomeOf(hexIdx)` → id del bioma de una región. `BIO.biomeAtTile(i)` → id del bioma de una casilla.
- `BIO.blocked[i]` casillas bloqueadas por decoración (se copian en `solid` al empezar partida). `BIO.near[i]` casillas junto a algo grande: no poner encima nidos, vetas ni puntos de interés. `BIO.water[i]` charcas.

## Cómo probar
- Abrir el juego, F1 para el panel. En consola: `__UN.newGame(); __UN.claimAll(200)` y en fase de construcción rueda + Shift para alejar la cámara.

## Datos
- Todo en data/biomas.json: colores, densidades por casilla, qué adornos y monumentos tiene cada bioma, probabilidad de monumento, altura y pendiente de los acantilados.
