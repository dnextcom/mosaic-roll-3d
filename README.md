# Biscuit

Roguelike de dados mediterráneo para móvil. Coloca dados en el tablero, forma combos y supera el objetivo de cada ronda.

```
npm install
npm run dev       # juego en http://localhost:5173, también desde el móvil en la misma red
npm test          # reglas
npm run sim       # simulaciones de equilibrio
npm run build     # versión final en dist/
```

- `src/core`: reglas puras, sin interfaz. Todos los números están en `catalog.js`. `project.js` aplica los dados únicos y las casillas especiales, `scoring.js` puntúa, `kiln.js` es el horno, `run.js` la partida y `progress.js` lo que se desbloquea.
- `src/scene`: escena 3D (Three.js). `src/ui`: marcadores, horno, catálogo y menús.
- `src/sim`: bots y simulaciones para equilibrar bolsas y niveles.
- `assets/README.md`: contrato de modelos y dibujos. `assets/blender` genera los modelos (`BLENDER=blender assets/blender/build.sh`) y `assets/tiles` los azulejos (`node assets/tiles/build.mjs`).
- `scripts/`: partidas automáticas en Chromium contra el puerto 8090. `touch.mjs` recorre el juego con toques y `run.mjs` juega varias rondas (`BAG=relics LEVEL=5 ROUNDS=6`).
- `test/fixtures/legacy-plays.json`: jugadas puntuadas por el juego original, del que vienen azulejos, dados únicos, recetas, bolsas y niveles. Si un cambio las rompe, esas piezas han dejado de hacer lo mismo.

Con `?todo` en la dirección se abren todas las bolsas y niveles para probarlos, sin guardar lo que se gane.

Android, con Java 21 y el SDK instalados: `npm run build && npx cap sync android && cd android && ./gradlew assembleDebug`.

Publicado en el puerto 8090 con nginx. Sirve `dist/`, así que basta con `npm run build` para actualizarlo:

```
docker run -d --name biscuit --restart unless-stopped -p 8090:80 \
  -v "$PWD/dist:/usr/share/nginx/html:ro" -v "$PWD/deploy/nginx.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.27-alpine
```
