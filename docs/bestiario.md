# Bestiario: muchos enemigos y formas de atacar (en curso)

Rama: `claude/project-thread-o1r72a` (sale de main con la fase 9).

## Qué hay
- `data/enemigos.json`: 31 especies nuevas (27 normales + 4 crías), 20 tipos de ataque configurables, 4 estados para el jugador (lento, veneno, quemadura, aturdido) y 18 afijos de élite estilo Diablo (veloz, blindado, regenerador, vampírico, ardiente, gélido, explosivo, espinoso, artillero, tormenta, invocador, protector, teleportador, magnético, furioso, gigante, divisor, venenoso).
- `js/bestiario.js`: cuerpos low-poly por forma (insecto, orbe, babosa, gelatina, araña, hongo, erizo, volador, espectro, ojo, torre, mantis, escarabajo, gusano, planta, coloso, colmena, medusa, cristal, tótem), movimientos (zigzag, distancia, orbitar, saltarín, enraizado), motor de ataques por datos con aviso en el suelo, proyectiles propios, charcos, ondas, rayos y efectos.
- Tipos de ataque: disparo (ráfaga, bumerán, guiado, gancho que te arrastra, telaraña), escupir, anillo, espiral (doble), chorro, mortero, rayo (varias direcciones, que te sigue, deja agrietado), carga (varias veces), salto, onda expansiva, explotar, emerger bajo tierra, parpadeo con golpe, línea de púas, tormenta de relámpagos, drenar, invocar, curar, escudo, reanimar.
- Afijos: cualquier enemigo con rango (`elite`, `jefe`, `alfa`) lleva 1-2 (+1 con evolución ≥ 35 %), con etiqueta sobre la cabeza.
- `BEST.cast(enemigo, ataqueDef, objetivo)` lanza cualquier ataque desde cualquier enemigo (pensado para los jefes).
- Ganchos en game.js: EDEF/enemyPool/buildEnemy, pickType (mezcla especies según `mezcla.proporcion` y `desde`), spawnEnemy (onSpawn), killEnemy (onDeath), damageEnemy (onDamage), nearestTargets (ignora enterrados), updateEnemies (act/steer/coreAttack/look, aggroR, reachC, hitsBuild, hasteT), updatePlayer (velocidad por ralentización), tick (BEST.update), limpiezas (BEST.clear), enciclopedia Enjambre, panel F1 → "Bestiario".
- Aviso "Nueva especie" la primera vez que una especie te persigue en la partida.

## Probado
- Las 27 especies aparecen desde el panel F1 y todos los tipos de ataque se disparan sin errores de consola (prueba con Playwright).

## Falta
- Probar una partida larga real (la prueba de simulación con evolución alta se cortó a medias) y equilibrar números: daño, cadencias, `mezcla.proporcion`, `desde` y `peso` de cada especie.
- Revisar a ojo cada cuerpo en el juego (la Avispa y el Tejedor se retocaron; el Mastodonte bajó a escala 1,7).
- `BEST.CAST` es un contador de depuración de ataques lanzados; se puede quitar.
- Los jefes y minijefes son del hilo "Crear 3 jefes colosales y minijefes"; los alfas del mapa pueden usar estas especies en data/mundo.json → alfas.tipos (no usar las crías: burbujita, gota, arañita).
- Publicar una versión jugable.
