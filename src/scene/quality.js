// Two tuned modes: battery saver and an already-optimized standard mode (4x MSAA without wasting 5M px / 2048 shadows).
// The DOM interface is always drawn sharp at native resolution.
export const LEVELS = [
  { name: 'Ahorro de batería', pixels: 0.55e6, samples: 0, shadow: 512, lively: 31, embers: false },
  { name: 'Estándar', pixels: 1.6e6, samples: 4, shadow: 1024, lively: 14, embers: true },
];
const TOP = LEVELS.length - 1;
const MAX_RATIO = 2;
// Milliseconds that a million pixels take on a graphics chip whose probe takes one: with everything lit, and with
// what is still already painted
const LIT = 6.5;
const KEPT = 2.2;
// Of the 16 there are for each frame
const ROOM = 10;

export const clampLevel = (level) => Math.max(0, Math.min(TOP, Number(level) || 0));
export const ratioFor = (level, { width, height, ratio }) => Math.min(ratio, MAX_RATIO, Math.sqrt(LEVELS[clampLevel(level)].pixels / (width * height)));
const million = (level, screen) => (screen.width * screen.height * ratioFor(level, screen) ** 2) / 1e6;

// speed: what probe() measured. Picks standard mode if the device has headroom, otherwise battery saver
export function levelFor(speed, screen) {
  let level = 0;
  while (level < TOP && million(level + 1, screen) * KEPT * speed <= ROOM) level++;
  return level;
}
// The camera travels with everything lit, so then the picture is as sharp as there is time for
export function hasteFor(speed, level, screen) {
  const haste = Math.sqrt((ROOM + 3) / (million(clampLevel(level), screen) * LIT * speed));
  return haste >= 0.9 ? 1 : Math.max(0.4, haste);
}

// Steps down when the frames of a device keep coming late, and says when it does. A single slow one means nothing
export class Watch {
  constructor() { this.late = 0; this.count = 0; }

  // gap: milliseconds since the frame before, when both were in a hurry
  add(gap) {
    if (gap > 500) return false;
    this.count++;
    if (gap > 25) this.late++;
    if (this.count < 45) return false;
    const slow = this.late > this.count * 0.5;
    this.late = this.count = 0;
    return slow;
  }
}

// Times a small drawing with sums like the ones of the light of the scene. In milliseconds, less is better
export function probe() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return Infinity;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, 'in vec2 p; out vec3 n; void main() { n = vec3(p, 1.0); gl_Position = vec4(p, 0.0, 1.0); }'],
    [gl.FRAGMENT_SHADER, `in vec3 n; out vec4 color; uniform float t;
      void main() {
        vec3 sum = vec3(0.0);
        vec3 v = normalize(n);
        for (int i = 0; i < 14; i++) {
          vec3 l = normalize(vec3(sin(t + float(i)), cos(t), 1.0) + sum * 0.01);
          vec3 h = normalize(l + v);
          float a = 0.1 + 0.05 * float(i);
          float d = dot(v, h) * dot(v, h) * (a * a - 1.0) + 1.0;
          sum += a / (d * d + 0.1) * pow(1.0 - max(dot(l, h), 0.0), 5.0) * sqrt(abs(l) + 0.1);
        }
        color = vec4(sum, 1.0);
      }`],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, `#version 300 es\nprecision highp float;\n${source}`);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const time = gl.getUniformLocation(program, 't');
  const pixel = new Uint8Array(4);
  let best = Infinity;
  const until = performance.now() + 160;
  // Phones take a moment to wake up their graphics chip, so the best one counts
  for (let i = 0; i < 60 && (performance.now() < until || i < 3); i++) {
    const start = performance.now();
    for (let k = 0; k < 4; k++) {
      gl.uniform1f(time, i + k * 0.1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    if (i) best = Math.min(best, (performance.now() - start) / 4);
  }
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return best;
}
