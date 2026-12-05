# Fase 8 · Objetos pasivos

## Qué hay
- **Los 132 objetos de PokeBonk adaptados** (`data/objetos.json`). Cada uno tiene nombre de nuestro universo y guarda el original en `original` (p. ej. *Life Orb* → **Orbe vital**). 35 comunes, 34 poco comunes, 27 raros, 22 épicos y 14 legendarios.
- **Se acumulan sin ocupar ranura** hasta su máximo y se ven en la **tira de objetos** (debajo de tu retrato), con el marco de su rareza. Pasa el ratón para leerlos. El panel de pausa también los lista.
- **Cómo se consiguen**: en las cartas al subir de nivel (sustituyen a los 9 objetos de la fase 1) y en la **Bendición** de cada gran oleada, que no ofrece comunes. La **suerte** inclina hacia rarezas altas igual que en los cofres.
- **Efectos reales, no solo estadísticas**: rayos que caen solos, piedras que hacen explotar a los quemados, congelados o mojados, el puerro (¡Bonk! x8), remates, sombras que maldicen, caparazones que giran, catalejo que marca al más fuerte, pesca, grieta que atrae, dragón de piedra en picado, revivir, sobrevivir a 1 de vida, escudo cada 14 s, tiempo detenido…
- **Mantenidos con su contrapartida**: Orbe vital (+30 % daño, -10 % vida), Cinta / Gafas elegidas (+35 % daño, -8 % vel. de ataque), Barrita de furia (más daño cuanta menos vida, recibes +10 %), Brazal de entrenamiento, Flauta blanca, Repelente.
- **Nuevos estados**: enraizado, dormido, maldito y retroceso (en `data/clases.json → estados`).

### Equivalencias aplicadas
| PokeBonk | GRASSMAGEDDON |
|---|---|
| Pokédólares | esencia (solo ingresos de núcleos, extractores, oleadas y racha) |
| Poké Balls, tragaperras, Meowth | cofres (garantía) y reparaciones |
| Ultimate | definitivo (R) |
| Deslizamiento | cualquier habilidad de movimiento (fase 7) |
| Salto extra | +1 carga de embestida (se guarda `saltoExtra` para el 3D) |
| Alfas de apoyo | esbirros |
| Físico / especial | cuerpo a cuerpo + distancia / magia |
| Objetos de tipo | elementos: Carbón (fuego), Agua mística, Hielo eterno, Imán (rayo), Púa venenosa, Pluma de icor; Pañuelo de seda para armas sin elemento. Cada uno x1,4 a ese elemento y 10 % de aplicarlo en cualquier golpe. |
| Estados | estados de arma (quemadura, veneno, congelación, parálisis, mojado, icor + los 4 nuevos) |

Los tipos que no tenían elemento equivalente pasan a clase (Cinturón negro, Colmillo de dragón, Cuchara torcida, Polvo de plata), a estado (Sello maldito), a daño a nidos (Gafas negras) o a **objetos de base** (abajo).

### Objetos de base (nuevos)
- **Pico de vigía**: torres y morteros disparan +12 % más rápido.
- **Piedra dura**: muros con +20 % de vida (también los que ya tienes).
- **Semilla milagro**: tus estructuras contaminan -10 % (el enjambre evoluciona más lento).
- **Arena fina**: extractores +15 %.
- **Capa metálica**: edificios y núcleos se reparan solos 0,4 % de su vida por segundo.
- Además: **Dientes de oro** abarata reparar y la **Varita zahorí** da cofres en los hitos de regiones y +10 % a los extractores.

### Qué pasó con los que no encajaban
| Original | Ahora | Qué hace |
|---|---|---|
| Eviolite | Ámbar de crecimiento | Gran bonus de defensa y vida mientras el enjambre está por debajo del 50 % de evolución; pequeño después. |
| Max Ether | Bolsillo extra | +1 ranura de accesorio (tope 7). |
| TM Case | Estuche de ecos | +50 % de ecos para las habilidades. |
| Secret Key | Llave de la colmena | +1 cofre por colmena destruida. |
| Dowsing Machine | Varita zahorí | +1 cofre por hito de regiones, extractores +10 %. |
| Master Ball | Esfera maestra | +25 % de daño; la captura garantizada pasa a +10 de suerte. |
| Card Key | Tarjeta llave | Élites +50 % de probabilidad de cofre. |

## Cómo probar
- Sube de nivel jugando: las cartas ya muestran objetos con su rareza.
- **F1** → *Fase 8 · Objetos*: dar objeto (por id, nombre o nombre original), 10 al azar, uno de cada rareza, quitar todos, abrir subida de nivel, ver estadísticas sumadas, ver la lista de cambios.

## Datos para ajustar (`data/objetos.json`)
| Clave | Qué |
|---|---|
| `oferta.pesos` | probabilidad de cada rareza en las cartas |
| `oferta.suerteInclina` | cuánto empuja la suerte hacia rarezas altas |
| `oferta.bendicionRarezaMin` | rareza mínima en la bendición |
| `topes` | límites de esquiva, robo de vida, cantidad de enemigos, contaminación y recarga |
| `lista[].mods` | estadísticas por unidad |
| `lista[].efecto` | efecto especial y sus números (prob, radio, daño, cada…) |
| `lista[].max` | acumulaciones máximas |
| `economia.json → bonusEsencia` | qué ingresos multiplican los objetos de esencia |

Generador: `tools/gen_fase8.py` (fuera del repo). Los iconos son de game-icons.net (CC BY), igual que el resto.

## Avisos
- **Mucho poder acumulado**: con 20-30 objetos el daño sube mucho. Si las oleadas se quedan cortas, sube `oleadas.tamano` o baja `oferta.pesos` de épicos y legendarios antes que tocar objetos sueltos.
- **Afecta a la base y a la evolución**: Semilla milagro y Flauta blanca / Repelente cambian cuántos enemigos y cuánta evolución hay. La contaminación tiene un tope de -70 %.
- **Afecta a los cofres**: Pepita grande acorta la garantía (mínimo cada 5 cofres) y la suerte de los objetos se suma a la de los cofres.
- Los objetos "una vez entre oleadas" (Faja de aguante, Ala de fénix) se recargan al superar una gran oleada.
- Los 9 objetos antiguos de la fase 1 siguen en el código para no romper partidas guardadas, pero ya no salen.
