import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loop } from './tween.js';

const models = import.meta.glob('../../assets/models/*.glb', { query: '?url', import: 'default', eager: true });
const art = import.meta.glob('../../assets/tiles/*.svg', { query: '?url', import: 'default', eager: true });
const byName = (files) => Object.fromEntries(Object.entries(files).map(([path, url]) => [path.match(/([^/]+)\.\w+$/)[1], url]));

const modelUrls = byName(models);
const artUrls = byName(art);
const loaded = {};

// What the title shows. The rest arrives while the player looks at it
const FIRST = ['patio', 'kiln', 'stall', 'table', 'chisel'];
const loader = new GLTFLoader();
const load = (names) => Promise.all(names.map(async (name) => {
  const { scene } = await loader.loadAsync(modelUrls[name]);
  scene.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  loaded[name] = scene;
}));
export const loadTitle = () => load(FIRST);
export const loadRest = () => load(Object.keys(modelUrls).filter((name) => !FIRST.includes(name)));

export const allModels = () => Object.values(loaded);
export const hasModel = (name) => name in loaded;
export const model = (name) => loaded[name].clone();
export const artUrl = (id) => artUrls[id];

const textures = new Map();
export function artTexture(id) {
  if (!artUrls[id]) return null;
  if (!textures.has(id)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.flipY = false;
    const image = new Image();
    image.onload = () => {
      canvas.getContext('2d').drawImage(image, 0, 0, 256, 256);
      texture.needsUpdate = true;
      loop.wake();
    };
    image.src = artUrls[id];
    textures.set(id, texture);
  }
  return textures.get(id);
}
