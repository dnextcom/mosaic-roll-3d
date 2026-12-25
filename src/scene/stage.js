import * as THREE from 'three';
import { ease, tween, updateTweens } from './tween.js';

const FOV = 32;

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
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#3a2c21');
    this.scene.environment = buildEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.75;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120);

    this.sun = new THREE.DirectionalLight('#ffe6c8', 2.9);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.radius = 4;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    Object.assign(this.sun.shadow.camera, { left: -6, right: 6, top: 7, bottom: -7, near: 1, far: 30 });
    this.scene.add(this.sun, this.sun.target);

    this.onFrame = [];
    this.view = null;
    this.quality = Math.min(devicePixelRatio, 2);
    this.slow = 0;
    addEventListener('resize', () => this.resize());
    this.resize();
    this.last = performance.now();
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  resize() {
    this.width = innerWidth;
    this.height = innerHeight;
    this.renderer.setPixelRatio(this.quality);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    if (this.view) this.apply(this.solve(this.view));
  }

  frame(now) {
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    // Phones that cannot keep up get a lower resolution instead of a slideshow
    this.slow = elapsed > 1 / 38 && elapsed < 0.5 ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow > 60 && this.quality > 1) {
      this.quality = Math.max(1, this.quality - 0.5);
      this.slow = 0;
      this.resize();
    }
    const dt = Math.min(elapsed, 0.05);
    updateTweens(dt);
    for (const f of this.onFrame) f(dt, now / 1000);
    this.renderer.render(this.scene, this.camera);
  }

  // Finds the camera pose where every corner of the view fits between the HUD margins
  solve({ corners, pitch, yaw = 0, top = 0, bottom = 0, side = 10 }) {
    const camera = this.camera.clone();
    const dir = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(-pitch, yaw, 0, 'YXZ'));
    const target = corners.reduce((sum, c) => sum.add(c), new THREE.Vector3()).divideScalar(corners.length);
    const limit = {
      x: 1 - (2 * side) / this.width,
      top: 1 - (2 * top) / this.height,
      bottom: -1 + (2 * bottom) / this.height,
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
      const dx = center.x * distance * tan * camera.aspect;
      const dy = (center.y - (limit.top + limit.bottom) / 2) * distance * tan;
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      target.addScaledVector(right, dx).addScaledVector(up, dy);
      distance *= Math.max(size.x / (2 * limit.x), size.y / (limit.top - limit.bottom));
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
    if (!seconds) return this.apply(to);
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
