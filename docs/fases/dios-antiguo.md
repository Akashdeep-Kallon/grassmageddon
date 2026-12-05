# Ur-Hesh, el Dios Bajo la Hierba (apuestas)

Las habilidades increíbles ya no se compran: se ganan apostando con un dios antiguo.

## Qué hay
- **Altar de Ur-Hesh** junto al núcleo (al norte). Acércate y pulsa **E** (fuera de la fase de construcción). El ojo del altar te sigue con la mirada.
- **La apuesta.** A la izquierda pones sobre la piedra lo que quieras (hasta 12 cosas). A la derecha eliges el premio. En el centro, una ruleta circular: la zona dorada es tu probabilidad.
  - Probabilidad = favor apostado / (favor + precio del premio), entre el 3 % y el 95 %.
  - **Si ganas conservas todo lo apostado** y te llevas el premio. Si pierdes, Ur-Hesh se lo queda todo.
  - **Doble o nada:** al ganar un don puedes jugártelo al 50 % para subirlo un rango. Si pierdes, el don vuelve a como estaba antes de ganarlo.
  - **Racha de derrotas:** cada derrota seguida da +12 % de favor a la siguiente (hasta +60 %). Se borra al ganar.
  - **Capricho del dios:** cada 2,5 min Ur-Hesh codicia una cosa concreta de lo que llevas y la paga ×1,75.
  - La aguja se para a veces justo al borde de la zona dorada ("¡casi!").
- **Lo que se puede apostar** (se genera con lo que tienes, así que nunca se acaba):
  - *Recursos:* 25 %, 50 % o toda tu esencia, fragmentos, ecos, cofres sin abrir, cada pila de bombas y, si existe el círculo antiguo, reliquias antiguas.
  - *Cuerpo* (para el resto de la partida, con 2 o 3 grados): vida máxima, daño, velocidad, crítico, defensa, curación, velocidad de ataque, suerte y tus ojos (pierdes el minimapa).
  - *Equipo:* tu arma (vuelves a la inicial), su prefijo, cada accesorio y tu reliquia.
  - *Objetos:* cada objeto pasivo con todas sus unidades.
  - *Poderes:* cada habilidad de movimiento y cada don que ya tengas (puedes apostar un don para ganar otro).
  - *Dominio:* cada baliza (cae y se vuelve nido), cada tipo de defensa (se derrumban todas) y el 30 % de la vida del núcleo.
  - *Maldiciones* (grados I, II y III): Marea (la gran oleada llega ya y más grande), Plaga (+evolución), Furia (enjambre más rápido), Hambre (sin curación), Ceguera (oscuridad y sin mapa), Silencio (sin habilidades ni dones), Pobreza (−esencia), Heraldo (aparecen jefes a tu lado), Sangría (pierdes vida, sin matarte), Olvido (pierdes cosas al azar) y Eclipse (brotan nidos).
  - *Alma:* **tu partida**. Si pierdes, se acaba.
- **Premios:**
  - **9 dones activos** (tecla **X**, y **Z** con el Segundo sello): Juicio de Ur-Hesh (rayos del cielo), Singularidad (agujero negro donde apuntas), Avatar del dios (gigante e invulnerable con pisotones), Reloj detenido (congela al enjambre), Meteoro primigenio, Marea de raíces (onda que purifica todo), Legión de ecos (fantasmas que disparan), Cadena de tormenta y Cometa.
  - **5 dones pasivos:** Segunda piel (resucitas), Hambre del vacío (cada muerte cura y puede estallar), Ojo abierto (crítico), Raíz eterna (purificas al andar) y Codicia del dios (esencia y suerte).
  - **Segundo sello:** abre la tecla Z.
  - **Ascensiones:** el último nivel de cada habilidad de movimiento (Salto de fase de la embestida y el nivel 3 de las demás) ya no se compra con ecos; solo lo da Ur-Hesh. En la ventana H pone "Último nivel: solo apostando con Ur-Hesh".
  - Los dones tienen rangos I, II y III, y siguen subiendo sin tope (IV, V…): +20 % de poder por rango y el precio sube ×1,45.
- **HUD:** panel "Dones" encima de las bombas con X / Z, su recarga y las maldiciones activas con su tiempo.

## Cómo probar
- Empieza partida, sal de la construcción y camina al altar (al norte del núcleo). Pulsa **E**.
- **F1 → Ur-Hesh · Apuestas:** abrir el altar desde cualquier sitio, ir al altar, dar un don o ascensión, todos los dones a rango 3, lanzar una maldición (`id` o `id:grado`, p. ej. `furia:2`), forzar que la próxima apuesta gane o pierda y ver todo lo apostable con su favor.
- En consola: `__UN.DIOS`.

## Datos para ajustar (`data/dios.json`)
| Clave | Qué |
|---|---|
| `altar` | dónde está el altar y a qué distancia se puede usar |
| `reglas` | probabilidad mínima y máxima, racha de derrotas, capricho, doble o nada, duración del giro y "casi" |
| `humor` | frases del dios |
| `valores` | cuánto favor da cada cosa apostada |
| `cuerpo.lista` | qué partes del cuerpo se apuestan, sus grados y su favor |
| `maldiciones` | grados y cada maldición con su favor, duración y potencia |
| `dones.lista[].rangos` | precio, recarga y números de cada rango |
| `dones.rangoInfinito` | cómo crecen los rangos del IV en adelante |
| `ascensiones.precio` | precio de la ascensión de cada habilidad |

## Avisos
- **Cambia la fase 7:** el último nivel de las habilidades de movimiento sale de `ecos` y pasa al dios. Si quieres volver atrás, borra la habilidad de `ascensiones.precio`.
- **Apostar la partida** termina la partida al perder (pantalla "Ur-Hesh se ha cobrado la partida").
- Los dones y lo perdido son de esta partida; no se guardan entre partidas.
- Con el reloj detenido el enjambre no se mueve, pero los proyectiles que ya iban por el aire siguen.
- `js/arsenal.js` suma `P.dg` en `gs()` y `js/economy.js` suma `P.dg.esencia` a los ingresos: así entran los dones pasivos, lo que pierdes del cuerpo y la Pobreza.
