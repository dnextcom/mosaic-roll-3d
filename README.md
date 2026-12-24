# Biscuit

Roguelike de dados mediterráneo para móvil. Coloca dados en el tablero, forma combos y supera el objetivo de cada ronda.

```
npm install
npm run dev       # juego en http://localhost:5173, también desde el móvil en la misma red
npm test          # reglas
npm run sim       # simulaciones de equilibrio
npm run build     # versión final en dist/
```

- `src/core`: reglas puras, sin interfaz. Todos los números están en `catalog.js`.
- `src/scene`: escena 3D (Three.js). `src/ui`: marcadores y menús.
- `assets/blender`: scripts que generan los modelos. `BLENDER=blender assets/blender/build.sh` los rehace.
- `assets/tiles`: dibujos de los azulejos. `node assets/tiles/build.mjs` los rehace.
- `scripts/`: partidas automáticas en Chromium contra el puerto 8090.

Android, con Java 21 y el SDK instalados: `npm run build && npx cap sync android && cd android && ./gradlew assembleDebug`.

Publicado en el puerto 8090 con nginx. Sirve `dist/`, así que basta con `npm run build` para actualizarlo:

```
docker run -d --name biscuit --restart unless-stopped -p 8090:80 \
  -v "$PWD/dist:/usr/share/nginx/html:ro" -v "$PWD/deploy/nginx.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.27-alpine
```
