export const ease = {
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  in: (t) => t * t,
  linear: (t) => t,
};

const active = new Set();
export const clock = { speed: 1 };
// The stage sleeps when nothing changes. Whoever changes something without a tween has to wake it up
export const loop = { wake() {} };
export const isMoving = () => active.size > 0;

// Runs step(0..1) over the given seconds and resolves at the end
export function tween(seconds, step, curve = ease.out) {
  return new Promise((resolve) => {
    active.add({ time: 0, seconds: Math.max(seconds, 1e-4), step, curve, resolve });
    loop.wake();
  });
}
export const wait = (seconds) => tween(seconds, () => {});

export function updateTweens(dt) {
  for (const t of [...active]) {
    t.time += dt * clock.speed;
    const k = Math.min(1, t.time / t.seconds);
    t.step(t.curve(k));
    if (k === 1) {
      active.delete(t);
      t.resolve();
    }
  }
}

// Moves an object to a pose. A newer move on the same object replaces the older one
export function moveTo(object, { position, quaternion, scale }, seconds = 0.35, { arc = 0, curve = ease.out } = {}) {
  const token = (object.userData.move = {});
  const from = { p: object.position.clone(), q: object.quaternion.clone(), s: object.scale.x };
  return tween(seconds, (k) => {
    if (object.userData.move !== token) return;
    if (position) {
      object.position.lerpVectors(from.p, position, k);
      object.position.y += Math.sin(k * Math.PI) * arc;
    }
    if (quaternion) object.quaternion.slerpQuaternions(from.q, quaternion, k);
    if (scale) object.scale.setScalar(from.s + (scale - from.s) * k);
  }, curve);
}
