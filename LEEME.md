# GRASSMAGEDDON — versión web

Contenido:

- `index.html`: la página del juego.
- `game.js`: todo el código del juego.

Three.js y las fuentes se cargan desde internet (jsDelivr y Google Fonts), así que no hace falta nada más.

> Abrir `index.html` con doble clic no funciona, porque el navegador bloquea `game.js` desde `file://`. Hay que servirlo desde una web, o en local con `python -m http.server`.

## Opción A: itch.io (la más fácil para compartir con amigos)

1. Entra en https://itch.io y crea una cuenta, o inicia sesión.
2. Arriba a la derecha, abre tu nombre → **Upload new project**.
3. Rellena estos campos:
   - **Title:** GRASSMAGEDDON
   - **Kind of project:** HTML
   - **Uploads:** sube `grassmageddon-web.zip` y marca *This file will be played in the browser*.
   - **Embed options:** 1280 × 720 y marca *Fullscreen button*. Es un juego para PC (teclado), así que deja *Mobile friendly* sin marcar.
   - **Visibility:**
     - *Restricted*: solo entran quienes tengan la contraseña o la clave de descarga. Va bien para amigos.
     - *Public*: lo puede ver todo el mundo.
4. Pulsa **Save** y comparte el enlace `https://TU-USUARIO.itch.io/grassmageddon`.

## Opción B: GitHub Pages (como pokesurvivor)

1. Crea un repositorio nuevo, por ejemplo `grassmageddon`.
2. Sube `index.html` y `game.js` a la raíz.
3. Ve a **Settings → Pages**. En *Source* elige *Deploy from a branch*, rama `main` y carpeta `/ (root)`.
4. En uno o dos minutos estará en `https://TU-USUARIO.github.io/grassmageddon/`.

## Probar en local

```
python -m http.server 8000
```

Después abre http://localhost:8000 en el navegador.
