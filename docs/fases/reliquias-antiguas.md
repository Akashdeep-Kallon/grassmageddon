# Reliquias antiguas y Círculo antiguo

Sustituye a la tienda de **Mejoras** y a las **semillas** (quitadas del menú, del fin de partida y de la guía).
Vela es el único personaje: se mejora sacrificando reliquias antiguas en el Círculo antiguo, que se guarda entre partidas.

## Cómo se juega
- **Dónde salen las reliquias**: élites (12 %), jefes (60 %), nidos (30 %), Colmena Madre (siempre, rareza alta),
  **ruinas** que aparecen en el mapa durante la partida (quédate dentro 7 s para excavar; despiertan guardianes) y
  **hazañas** por partida (150 y 700 bajas, 3 y 10 nidos, racha 60, 75 s sin golpes, nivel 15, 12 minutos, 3 ruinas).
  En el suelo brillan con un haz del color de su rareza y salen en los indicadores del borde de la pantalla.
- **Círculo (tecla V, o "Círculo antiguo" en el menú)**: 6 ejes. Furia (cuerpo a cuerpo), Puntería (a distancia),
  Arcano (magia) y Legión (invocación) deciden la **senda** de Vela; Viento (movimiento) y Raíz (vida y defensa) son universales.
  Cada punto da estadísticas pequeñas y cada eje despierta **sellos** a 5, 12, 20 y 30. Los de 20 y 30 de los ejes de clase
  disparan poderes automáticos: onda de furia, saetas de luz, rayo en cadena y lluvia de espíritus.
- **Capacidad**: 60 runas en total, 30 por eje. Con el círculo lleno, lo nuevo resta del eje opuesto
  (Furia↔Arcano, Puntería↔Legión, Viento↔Raíz). Así se puede reconducir la clase.
- **Senda**: el eje de clase más alto (mínimo 5) da título, +15 % de daño a esa clase, aura del color de la clase y el
  **arma inicial** de las siguientes partidas. Si el segundo llega al 70 % del primero, senda doble (+8 % a cada una).
  Los cofres también tiran armas de tu senda.
- **Ofrendas de equipo**: en partida también se pueden sacrificar accesorios y la reliquia de set equipados.

## Encaje con la ranura de reliquia del HUD
La ranura "Reliquia" del HUD sigue siendo para las reliquias de set (las antiguas armaduras de Terraria).
Las reliquias antiguas no se equipan: van a la bolsa y al círculo. El chip "Círculo" del HUD (bajo el retrato) muestra
la senda y cuántas hay por sacrificar.

## Datos
Todo en `data/antiguas.json`: `persistente`, `capacidad`, `topeEje`, ejes con `porPunto` y `sellos`, `senda`,
`fuentes`, `ruinas`, `hazanas` y la `lista` de 27 reliquias. Código en `js/antiguas.js`.

## Para otros sistemas
`window.ANTIGUAS.drop(x, z, motivo, rareza?)` suelta una reliquia en el mapa; `count()`, `take(n)`, `give(rareza|id)`,
`state()`, `senda()`. Panel de depuración (F1): "Dar reliquia antigua" y "Abrir círculo".
