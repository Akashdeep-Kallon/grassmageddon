# Fase 2 · Armas, clases, prefijos y definitivos

## Qué hay
- **Una sola arma a la vez.** Su clase (cuerpo a cuerpo, distancia, magia, invocación) es tu clase. 59 armas del PDF, renombradas, con el nombre original guardado en `original`.
- **8 tipos de ataque** (`ataque`): estocada, barrido, proyectil, lluvia, rayo, aura, látigo, esbirro. Cada arma ajusta los suyos con parámetros (`n`, `perfora`, `guiado`, `rebotes`, `vuelve`, `estado`…).
- **Prefijos estilo Terraria** (16, con peso de aparición). Hay positivos, negativos y "Inestable" (daño variable). El nombre concuerda con el género del arma.
- **Definitivo en R** por arma (9 arquetipos: torbellino, andanada, oleada de rayos, nova, lluvia, rayo gigante, tormenta, invocación, latigazo). Todos purifican alrededor. La rareza añade proyectiles e impactos. Se carga haciendo daño.
- **Accesorios (50)** y **reliquias (29, sustituyen a la armadura)**. Solo cuentan si coinciden con tu clase o son universales (los que no, se ven apagados en el HUD). Duplicados suben de nivel hasta 3.
- **Desguace:** las armas que no quieras dan fragmentos según rareza.
- **Maná eliminado:** sus bonos pasan a velocidad de ataque mágico. **Salto:** sus bonos pasan a cargas o distancia de embestida.
- Iconos provisionales de game-icons.net (CC BY 3.0, atribución en `assets/iconos/LEEME.md`) con marco por rareza.

## Cómo probar
1. `python -m http.server` y abrir `index.html`.
2. Empieza partida y pulsa **F1** (o `º`) para el panel debug, sección *Fase 2*:
   - *Dar arma*: escribe `cenit` o `hoja_terra:legendaria` y verás la ventana de comparar (E equipar, Q desguazar).
   - *Arma aleatoria por rareza*, *Dar accesorio*, *Dar reliquia*.
   - *Definitivo*: carga la barra al instante y prueba R.
   - *Horda de prueba (20)*, *Invencible*, *Ver estadísticas*.

## Datos para ajustar
| Archivo | Qué |
|---|---|
| `data/armas.json` | daño, cd, parámetros de ataque y definitivo de cada arma |
| `data/ataques.json` | valores por defecto de cada tipo de ataque y de cada definitivo |
| `data/prefijos.json` | peso y modificadores de cada prefijo |
| `data/accesorios.json`, `data/reliquias.json` | `mods` (estadísticas) y `especial` (efectos con lógica) |
| `data/clases.json` | escala de daño, crítico, defensa, estados, esbirros, duplicados, desguace, carga del definitivo, escalado del enemigo por minuto |

## Efectos en otros sistemas
- Las pasivas antiguas del level-up siguen funcionando y se suman a las del equipo.
- La defensa ahora reduce el daño recibido (mínimo 20 %). El daño enemigo crece un 6 % por minuto (`escaladoEnemigo`), pensado para cuando lleguen los cofres (fase 3).
- La embestida gana cargas y distancia con equipo; las torres ganan daño con `danioDefensas`.
- El daño de los enemigos y de los nidos no ha cambiado; el arma inicial es algo más débil que el antiguo set de armas automáticas hasta que encuentres otra.
