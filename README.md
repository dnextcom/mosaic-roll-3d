# Bescuit

Roguelike de dados mediterráneo para móvil. Coloca dados en el tablero, forma combos y supera el objetivo de cada ronda.

```
npm install
npm run dev       # juego en http://localhost:5173, también desde el móvil en la misma red
npm test          # reglas
npm run sim       # simulaciones de equilibrio
npm run builds    # compara las formas de jugar con el mismo oro
npm run build     # versión final en dist/
```

- `src/core`: reglas puras, sin interfaz. Todos los números están en `catalog.js`. `project.js` aplica los dados únicos y las casillas especiales, `scoring.js` puntúa, `kiln.js` es el horno, `run.js` la partida, `lesson.js` el tutorial y `progress.js` lo que se desbloquea.
- `src/scene`: escena 3D (Three.js). Para gastar poca batería solo dibuja mientras algo se mueve: si cambias algo sin `tween` o `moveTo`, llama a `loop.wake()`. `painter.js` pinta una sola vez lo que está quieto (marcado con `still()`) y en cada imagen solo dibuja lo que se mueve. `quality.js` mide el aparato y elige la calidad.
- `src/ui`: marcadores, horno, catálogo, tutorial y menús. `src/audio.js`: efectos. `src/music.js`: música, «The vale path», de [Umbría](https://umbriamusic.bandcamp.com/).
- `src/i18n.js` y `src/lang`: idiomas. Los textos se escriben en español y son la clave de sus traducciones; las frases con valores usan ``msg`Ronda ${1}` ``. `test/lang.test.js` avisa si falta alguna.
- `src/sim`: bots y simulaciones para equilibrar bolsas y niveles.
- `assets/README.md`: contrato de modelos y dibujos. `assets/blender` genera los modelos (`BLENDER=blender assets/blender/build.sh`) `assets/tiles` los azulejos (`node assets/tiles/build.mjs`) y `assets/ui` los marcos de los carteles (`node assets/ui/build.mjs`) y `assets/bosses` los emblemas de los jefes (`node assets/bosses/build.mjs`).
- `scripts/`: partidas automáticas en Chromium contra el puerto 8090. Usan el chip gráfico; con `SOFT=1`, dibujo por software. `touch.mjs` recorre el juego con toques (`SIZE=800x1280` para otra pantalla) y `run.mjs` juega varias rondas (`BAG=relics LEVEL=5 ROUNDS=6`).
- `test/fixtures/legacy-plays.json`: jugadas puntuadas por el juego original, del que vienen azulejos, dados únicos, recetas, bolsas y niveles. Si un cambio las rompe, esas piezas han dejado de hacer lo mismo.

Con `?todo` en la dirección se abren todas las bolsas y niveles para probarlos, sin guardar lo que se gane. Con `?lang=es`, `ca`, `en` o `fr` se fuerza un idioma. Con `?quality=0` a `4` se fuerza un nivel de calidad. Con `?notips` no salen el tutorial ni las explicaciones de la primera vez.

Android: al subir una etiqueta `v0.4.0`, `.github/workflows/android.yml` compila la app con esa versión, la firma y la envía a la beta abierta de Google Play. Lanzándolo a mano desde la pestaña Actions solo la compila. La firma y el acceso a Google Play son secretos del repositorio. El icono y la pantalla de carga salen de `python3 assets/icon/build.py`. En local hacen falta Node 22, Java 21 y el SDK: `npm run build && npx cap sync android && cd android && ./gradlew assembleDebug`.

Cuando Google Play tiene una versión nueva, la portada de la app lo avisa y la descarga mientras se juega (`src/update.js` y `UpdatePlugin.java`). Solo funciona en la app instalada desde Google Play.

Publicado en el puerto 8090 con nginx. Sirve `dist/`, así que basta con `npm run build` para actualizarlo:

```
docker run -d --name bescuit --restart unless-stopped -p 8090:80 \
  -v "$PWD/dist:/usr/share/nginx/html:ro" -v "$PWD/deploy/nginx.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.27-alpine
```
