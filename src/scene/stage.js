import * as THREE from 'three';
import { Painter } from './painter.js';
import { LEVELS, Watch, clampLevel, hasteFor, levelFor, probe, ratioFor } from './quality.js';
import { ease, isMoving, loop, tween, updateTweens } from './tween.js';

const FOV = 32;
// How much the interface grows on a tablet, as in style.css
const LARGE = 1.4;
const WINGS = { left: 196, right: 268 };
// Milliseconds between frames when idle with kiln embers showing, and how long they keep flickering before 0 FPS sleep
const CALM = 1000 / 6;
const PATIENCE = 15000;

// A tiny late-afternoon patio, only used to light and reflect on the glazes
export function buildEnvironment(renderer) {
  const scene = new THREE.Scene();
  const box = (color, power, [x, y, z], [w, h, d]) => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    scene.add(mesh);
  };
  scene.background = new THREE.Color('#7f8a94');
  box('#8c7c6c', 0.5, [0, -4, 0], [30, 0.2, 30]);
  box('#efe0c6', 0.9, [0, 0, -9], [22, 9, 0.2]);
  box('#c9b08c', 0.5, [10, 0, 0], [0.2, 9, 20]);
  box('#ffe8cc', 13, [-7, 6, 3], [2.4, 2.4, 0.2]);
  box('#cfe0f0', 2.2, [0, 9, 2], [12, 0.2, 8]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(scene, 0.03);
  pmrem.dispose();
  return texture;
}

export class Stage {
  // level: 0 (battery saver), 1 (standard optimized), or null to pick automatically
  constructor(canvas, level = null) {
    this.canvas = canvas;
    this.auto = level === null;
    this.speed = level === 0 ? 6 : probe();
    this.level = level === null ? levelFor(this.speed, this.screen) : clampLevel(level);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: LEVELS[this.level].samples > 0,
      powerPreference: this.level === 0 ? 'low-power' : 'default',
    });
    this.renderer.debug.checkShaderErrors = import.meta.env?.DEV ?? false;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#3a2c21');
    this.scene.environment = buildEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.75;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120);

    this.sun = new THREE.DirectionalLight('#ffe6c8', 2.9);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    // Enough for the whole length of the table
    Object.assign(this.sun.shadow.camera, { left: -7.4, right: 7.4, top: 7, bottom: -6, near: 1, far: 30 });
    this.scene.add(this.sun, this.sun.target);

    this.onFrame = [];
    // Each one says whether it has something that glows right now
    this.glows = [];
    this.view = null;
    this.painter = new Painter(this.renderer, this.scene, this.camera, this.sun);
    this.watch = new Watch();
    this.setLevel(this.level);
    this.frames = 0;
    this.last = this.touched = performance.now();
    this.until = 0;
    this.awake = this.lively = this.unfinished = false;
    this.nap = null;
    // Tablets short of memory take the picture away from a game in the background. All of it is saved, so it starts again
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    // Unless it has just started: then it would never stop starting
    canvas.addEventListener('webglcontextrestored', () => { if (performance.now() > 20000) location.reload(); else this.wake(500); });
    loop.wake = () => this.wake();
    addEventListener('resize', () => { this.resize(); this.wake(); });
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'click', 'keydown']) {
      addEventListener(type, (e) => { if (type !== 'pointermove' || e.buttons) { this.touched = performance.now(); this.wake(400); } });
    }
    document.addEventListener('visibilitychange', () => this.wake(200));
  }

  get screen() { return { width: innerWidth, height: innerHeight, ratio: devicePixelRatio }; }

  // null goes back to finding it out
  chooseLevel(level) {
    this.auto = level === null;
    this.setLevel(level ?? levelFor(this.speed, this.screen));
    this.wake(200);
  }

  setLevel(level) {
    this.level = clampLevel(level);
    const { shadow } = LEVELS[this.level];
    if (this.sun.shadow.mapSize.x !== shadow) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.mapSize.set(shadow, shadow);
    }
    // Always sync radius (Three.js starts at mapSize 512 with radius 1)
    this.sun.shadow.radius = shadow / 256;
    this.resize();
    this.painter.setHaste(hasteFor(this.speed, this.level, this.screen));
  }

  // A board game is still most of the time and phones live on a battery, so it only draws while something
  // moves, a moment after every touch, and a few times per second if something glows
  wake(milliseconds = 60) {
    this.until = Math.max(this.until, performance.now() + milliseconds);
    // Between two calm frames there is a long wait, and a touch cannot wait
    if (this.awake && !this.nap) return;
    clearTimeout(this.nap);
    if (!this.awake) this.last = performance.now() - 1000 / 60;
    this.awake = true;
    this.next();
  }

  next() {
    this.nap = null;
    requestAnimationFrame((now) => this.tick(now));
  }

  tick(now) {
    const mode = LEVELS[this.level];
    const lively = isMoving() || now < this.until || this.unfinished;
    const calm = !lively && mode.embers && now - this.touched < PATIENCE && this.glows.some((glow) => glow());
    if (!lively && !calm) { this.awake = false; return; }
    if (lively) this.next(); else this.nap = setTimeout(() => this.next(), CALM);
    // Caps to ~60 FPS in standard mode (45 on 90 Hz) and ~30 FPS in battery saver
    if (lively && now - this.last < mode.lively) return;
    this.frame(now, lively);
    this.lively = lively;
  }

  resize() {
    this.width = innerWidth;
    this.height = innerHeight;
    this.renderer.setPixelRatio(ratioFor(this.level, this.screen));
    this.renderer.setSize(this.width, this.height, false);
    this.painter.resize(LEVELS[this.level].samples);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    if (this.view) this.apply(this.solve(this.view));
  }

  frame(now, lively) {
    const gap = now - this.last;
    this.last = now;
    this.frames++;
    // A device that cannot keep up gets a softer picture instead of a slideshow
    if (lively && this.lively && this.watch.add(gap)) this.relax();
    // After a long frame, things go on from where they should be. Only a stop is not made up for
    const dt = Math.min(gap / 1000, 0.12);
    updateTweens(dt);
    for (const f of this.onFrame) f(dt, now / 1000);
    this.unfinished = this.painter.draw(lively);
  }

  // First the camera travels with a rougher picture, and if that is not enough everything goes down a level
  relax() {
    const { painter } = this;
    if (painter.haste > 0.55 && !painter.kept) painter.setHaste(painter.haste * 0.75);
    else if (this.auto && this.level > 0) {
      this.speed *= 1.6;
      this.setLevel(this.level - 1);
      this.onRelax?.();
    }
  }

  // Finds the camera pose where every corner of the view fits between the HUD margins
  // whole: it has the screen for itself, whichever way it is held
  solve({ corners, pitch, yaw = 0, top = 0, bottom = 0, side = 10, whole = false }) {
    const camera = this.camera.clone();
    const dir = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(-pitch, yaw, 0, 'YXZ'));
    const target = corners.reduce((sum, c) => sum.add(c), new THREE.Vector3()).divideScalar(corners.length);
    const large = this.width >= 700 && this.height >= 700 ? LARGE : 1;
    // Lying down there is room at both sides, and the interface goes there
    const margin = this.width > this.height && !whole
      ? { left: WINGS.left * large, right: WINGS.right * large, top: 12, bottom: 12 }
      : { left: side, right: side, top: top * large, bottom: bottom * large };
    // However low the screen is, a good part of it is for the scene
    const most = this.height * (this.width > this.height ? 0.5 : 0.65);
    const squeeze = Math.min(1, most / (margin.top + margin.bottom));
    margin.top *= squeeze;
    margin.bottom *= squeeze;
    const limit = {
      left: -1 + (2 * margin.left) / this.width, right: 1 - (2 * margin.right) / this.width,
      top: 1 - (2 * margin.top) / this.height, bottom: -1 + (2 * margin.bottom) / this.height,
    };
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    let distance = 12;
    const v = new THREE.Vector3();
    for (let i = 0; i < 24; i++) {
      camera.position.copy(target).addScaledVector(dir, distance);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      const box = new THREE.Box2();
      for (const c of corners) {
        v.copy(c).project(camera);
        box.expandByPoint(new THREE.Vector2(v.x, v.y));
      }
      const size = box.getSize(new THREE.Vector2());
      const center = box.getCenter(new THREE.Vector2());
      const dx = (center.x - (limit.left + limit.right) / 2) * distance * tan * camera.aspect;
      const dy = (center.y - (limit.top + limit.bottom) / 2) * distance * tan;
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      target.addScaledVector(right, dx).addScaledVector(up, dy);
      distance *= Math.max(size.x / (limit.right - limit.left), size.y / (limit.top - limit.bottom));
    }
    return { position: camera.position.clone(), quaternion: camera.quaternion.clone(), target };
  }

  apply({ position, quaternion, target }) {
    this.camera.position.copy(position);
    this.camera.quaternion.copy(quaternion);
    this.light(target);
  }

  light(target) {
    this.sun.target.position.set(target.x, 0, target.z);
    this.sun.position.set(target.x - 6, 10, target.z + 2.5);
  }

  async show(view, seconds = 0.9) {
    this.view = view;
    const to = this.solve(view);
    const from = { p: this.camera.position.clone(), q: this.camera.quaternion.clone() };
    if (!seconds) { this.apply(to); this.wake(); return; }
    let lit = false;
    await tween(seconds, (k) => {
      this.camera.position.lerpVectors(from.p, to.position, k);
      this.camera.quaternion.slerpQuaternions(from.q, to.quaternion, k);
      if (k > 0.5 && !lit) { this.light(to.target); lit = true; }
    }, ease.inOut);
  }

  toScreen(point) {
    const v = point.clone().project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
  }

  // Where the ray under a screen point crosses the horizontal plane at the given height
  toPlane(x, y, height) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2), this.camera);
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
  }
}
