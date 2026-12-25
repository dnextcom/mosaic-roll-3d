import * as THREE from 'three';
import { model, hasModel } from './assets.js';
import { Die } from './dice.js';
import { buildCell } from './props.js';
import { buildEnvironment } from './stage.js';

const SIZE = 132;
const done = new Map();
let studio = null;

// A small renderer of its own, with the light of the patio, that only lives while there are portraits to take
function openStudio() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  const scene = new THREE.Scene();
  scene.environment = buildEnvironment(renderer);
  scene.environmentIntensity = 0.9;
  const sun = new THREE.DirectionalLight('#ffe6c4', 2.4);
  sun.position.set(-3, 6, 4);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  camera.position.set(1.05, 2.9, 2.6);
  camera.lookAt(0, -0.02, 0);
  return { renderer, scene, camera };
}

// source: { die }, { cell } or { model }
function pose(source) {
  if (source.die) {
    const die = new Die({ uid: 0, ...source.die });
    die.quaternion.copy(die.poseFor());
    return die;
  }
  const object = source.cell ? buildCell({ mod: source.cell }) : model(source.model);
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  object.position.sub(box.getCenter(new THREE.Vector3()));
  const holder = new THREE.Group().add(object);
  holder.scale.setScalar(1.15 / Math.max(size.x, size.y, size.z));
  return holder;
}

// Image of a thing for the catalogue. Taken one per frame, so that opening the catalogue does not freeze the phone
const waiting = [];
function work() {
  const job = waiting.shift();
  if (!job) {
    studio?.renderer.dispose();
    studio?.renderer.forceContextLoss();
    studio = null;
    return;
  }
  studio ??= openStudio();
  const { renderer, scene, camera } = studio;
  const object = pose(job.source);
  scene.add(object);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/webp', 0.9);
  scene.remove(object);
  if (job.source.die) object.remove();
  done.set(job.key, url);
  job.images.forEach((image) => { image.src = url; });
  requestAnimationFrame(work);
}

export function portrait(source) {
  if (source.model && !hasModel(source.model)) return null;
  const image = new Image(SIZE, SIZE);
  image.alt = '';
  const key = JSON.stringify(source);
  if (done.has(key)) image.src = done.get(key);
  else {
    const same = waiting.find((job) => job.key === key);
    if (same) same.images.push(image);
    else if (waiting.push({ key, source, images: [image] }) === 1 && !studio) requestAnimationFrame(work);
  }
  return image;
}
