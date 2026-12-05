# Fase 7 · Habilidades de movimiento

## Qué hay
- **Nuevo recurso: ecos.** Se ganan destruyendo nidos (2, colmena 6), superando grandes oleadas (5), cazando élites (1) y jefes (4) y al subir de nivel (1). Empiezas con 10. Sirven solo para desbloquear y mejorar habilidades, así no compiten con la esencia de la base.
- **Ventana de habilidades (tecla H** o clic en las ranuras de abajo a la derecha): desbloquear, mejorar y equipar en Shift, F o C. Espacio es siempre la embestida.
- **Árbol de la embestida (Espacio), 5 niveles:** básica → doble (2 cargas) → ígnea (rastro de fuego) → perforante (atraviesa y daña) → salto de fase (teletransporte en línea con fuego).
- **9 habilidades más, 3 niveles cada una, cada una con su forma de jugar:**
  - **Esprint** (se mantiene): corre más mientras te dure el aguante. Para recorrer el mapa.
  - **Deslizamiento**: a ras de suelo, derriba lo que pillas y al máximo aturde.
  - **Gancho**: se engancha a estructuras, nidos o enemigos hacia donde miras y cruza el terreno (vuela por encima de muros y agua).
  - **Salto** (el antiguo salto en 2D): pasa por encima de muros y enemigos y cae con una onda.
  - **Parpadeo**: teletransporte instantáneo que deja un señuelo que atrae al enjambre y al máximo explota.
  - **Paso sombrío**: apareces a la espalda del enemigo más cercano y tu siguiente golpe es crítico. Si matas en 2 s, se recarga.
  - **Salto cohete**: explota bajo tus pies y sales disparado hacia atrás. Para huir haciendo daño.
  - **Ancla temporal**: marca un punto y vuelve a él recuperando la vida perdida.
  - **Levitar**: flotas unos segundos por encima de todo y la corrupción no te daña.
- **Combos clase × habilidad (16):** si tu arma es de esa clase, la habilidad gana un efecto extra. Ej.: cuerpo a cuerpo + gancho = *Tajo enganchado* (crítico garantizado al llegar); magia + parpadeo = *Estela arcana*; invocación + embestida = *Estampida* (tus esbirros pegan más). Se ven en amarillo en la ventana.
- **Sinergias con accesorios (7):** los accesorios de movimiento no duplican las habilidades, las mejoran. Botas de Hermes y Terraspark dan más aguante al esprint, las alas más tiempo de levitar, la nube en una botella y el globo rojo mejoran el salto, las botas cohete el salto cohete y el escudo de Cthulhu duplica el daño del deslizamiento.
- **Contrajuego PvP (preparado, inactivo):** las habilidades de escape recargan ×1,5 dentro de territorio enemigo. En co-op y solitario no se aplica.

## Cómo probar
- **H** abre la ventana. Al empezar tienes 10 ecos: desbloquea, por ejemplo, el gancho (se equipa solo en la primera ranura libre) y pruébalo con Shift.
- **F1** → *Fase 7 · Habilidades*: abrir ventana, +50 ecos, desbloquear todo al máximo, equipar `id:tecla` (p. ej. `gancho:KeyF`), nivel de embestida, ver combos.

## Datos para ajustar (`data/habilidades.json`)
| Clave | Qué |
|---|---|
| `ecos` | cuántos ecos da cada fuente y con cuántos empiezas |
| `lista[].coste` | ecos por nivel |
| `lista[].niveles[]` | recarga, distancia, duración, daño, cargas y efectos de cada nivel |
| `combos` | efecto extra por clase (explosión, buff, rastro, multiplicador, cura) |
| `sinergias` | qué accesorio mejora qué habilidad y cuánto |
| `pvp` | multiplicador de recarga en territorio enemigo y qué cuenta como escape |

Los iconos se generan con `tools/gen_fase7.py` (fuera del repo); si los cambias a mano, edita la clave `icono`.

## Avisos
- **Afecta al combate**: paso sombrío y los combos de crítico se suman al crítico del arsenal (`P.tb`), así que suben el DPS de verdad. Si el melé queda demasiado fuerte, baja los buffs de los combos antes que el arma.
- **Afecta a los nidos y la corrupción**: levitando o en el gancho no chocas con nidos ni te daña la corrupción. Es intencionado (habilidades de escape), pero limita su duración si se abusa.
- El señuelo del parpadeo hace que los enemigos cercanos dejen de perseguirte; también los de las oleadas.
- Las ranuras Shift, F y C están vacías hasta que desbloqueas algo. El antiguo "salto" del diseño en 2D ahora es una habilidad aparte; en 3D usará altura real.
