# Fase 6 · Economía

## Qué hay
- **Libro de cuentas por jugador**: cada esencia que entra o sale queda apuntada por categoría (núcleo y balizas, extractores, oleadas, ventas, racha / construir, mejorar, reparar, energía, mantenimiento). Preparado para el co-op: cada jugador lleva el suyo.
- **Vetas de savia**: el recurso del mapa, de 1 a 2 por región (una en tu región inicial), más ricas cuanto más lejos. Se agotan.
- **Extractor de savia** (tecla 7 al construir): va junto a una veta de tu territorio y saca esencia hasta agotarla. **Rendimientos decrecientes**: el 2.º extractor de la misma región rinde un 60 %, el 3.º un 36 %…, y cada extractor de más en el mapa resta un 5 % a todos. Las balizas también rinden un poco menos cuanto más tienes.
- **Mantenimiento creciente**: cada región reclamada cuesta por minuto `5 × territorio^1.2` (la inicial es gratis). Con 3 regiones son ~11/min; con 10, ~70/min.
- **Energía de las defensas**: cada disparo de torre o mortero, cada pulso de faro y cada trampa gastan un poco de esencia. Sin esencia, no disparan.
- **Reparar**: ya no se repara gratis. Selecciona un edificio dañado en modo construcción y pulsa *Reparar* (coste según lo invertido y la vida que falta).
- **Ayuda al último**: +15 % de recursos y +3 de suerte en cofres para el jugador con menos territorio. Solo se activa con 2 o más jugadores; en solitario no hace nada.
- **Panel de economía**: ingresos y gastos por minuto por categoría, neto, mantenimiento con su fórmula, extractores y vetas.

## Cómo probar
- **F1** → *Fase 6 · Economía*: panel de economía sí/no (aparece arriba a la izquierda y se actualiza solo), +500 esencia, dar regiones (para ver subir el mantenimiento), extractor en la veta más cercana, reparar todo gratis, ver números.

## Datos para ajustar (`data/economia.json`)
| Clave | Qué |
|---|---|
| `mantenimiento` | base, exponente (1,2) y regiones gratis |
| `energia` | esencia por disparo o pulso de cada defensa |
| `reparacion.factor` | cuánto cuesta reparar |
| `produccion` | esencia del núcleo y de las balizas, y su rendimiento decreciente |
| `extractor` | coste, vida, ritmo por nivel, radio de veta, rendimientos decrecientes y límite |
| `vetas` | cuántas por región y cuánta savia |
| `ayudaUltimo` | bonus y desde cuántos jugadores se activa |

## Avisos
- **Afecta al combate**: las torres ahora gastan esencia al disparar. Si te quedas a cero por el mantenimiento, tu base deja de defenderse. Hay que equilibrar expansión y defensa.
- Las vetas se ven a través de la niebla para que sepas hacia dónde expandirte.
