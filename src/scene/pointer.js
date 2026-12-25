import * as THREE from 'three';

const DRAG_AT = 7;
// Milliseconds that a finger has to stay for a thing to tell what it is
const HOLD = 420;

// One finger input for every view. Each view lists what can be touched as
// { point, reach, tap, info, drag: { start, move, end } }, so targets are as big as a fingertip
export class Pointer {
  constructor(stage) {
    this.stage = stage;
    this.targets = () => [];
    this.enabled = true;
    this.onIdleTap = () => {};
    this.onDown = () => {};
    const { canvas } = stage;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e, true));
    // Without this, phones follow each touch with a click that lands on whatever the touch has just opened
    canvas.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
  }

  hit(x, y) {
    const { stage } = this;
    const right = new THREE.Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0);
    let best = null;
    for (const target of this.targets()) {
      const at = stage.toScreen(target.point);
      const edge = stage.toScreen(target.point.clone().addScaledVector(right, target.reach));
      const reach = Math.max(22, Math.abs(edge.x - at.x));
      const near = Math.hypot(at.x - x, at.y - y) / reach;
      if (near <= 1.1 && (!best || near < best.near)) best = { near, target };
    }
    return best?.target ?? null;
  }

  down(e) {
    if (this.held) return;
    if (!this.enabled) return this.onIdleTap();
    this.onDown();
    const target = this.hit(e.clientX, e.clientY);
    this.held = { id: e.pointerId, target, x: e.clientX, y: e.clientY, dragging: false };
    this.stage.canvas.setPointerCapture(e.pointerId);
    if (target?.info) this.held.timer = setTimeout(() => { this.held.told = true; target.info(); }, HOLD);
  }

  move(e) {
    const { held } = this;
    if (held?.told) return;
    if (!held || held.id !== e.pointerId || !held.target?.drag) return;
    if (!held.dragging && Math.hypot(e.clientX - held.x, e.clientY - held.y) > DRAG_AT) {
      held.dragging = true;
      clearTimeout(held.timer);
      held.target.drag.start?.();
    }
    if (held.dragging) held.target.drag.move(e.clientX, e.clientY);
  }

  up(e, cancelled = false) {
    const { held } = this;
    if (!held || held.id !== e.pointerId) return;
    this.held = null;
    clearTimeout(held.timer);
    if (held.told) return;
    if (held.dragging) held.target.drag.end(e.clientX, e.clientY, cancelled);
    else if (!cancelled) held.target ? held.target.tap?.() : this.onIdleTap();
  }
}
