import * as THREE from 'three';

// Things in this layer are still nearly all the time: the table, the board, the shop, the patio
const STILL = 1;
const WARMING = 5;
const MASK = { moving: 1, still: 1 << STILL, all: 1 | (1 << STILL) };

// Marks what does not move. except: names of the parts inside that do
export function still(object, except = []) {
  const mark = (o) => {
    if (except.includes(o.name)) return;
    o.layers.set(STILL);
    o.children.forEach(mark);
  };
  mark(object);
  return object;
}

const covering = () => {
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  return triangle;
};
const FLAT = 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }';

// Light is by far the most expensive thing to draw, and nearly all of it falls on what never moves. So that part is
// painted once, with the sun and again without it, and kept. After that each frame is that picture, darkened where the
// moving things cast their shadow, with those things on top. It looks the same and costs a fraction
export class Painter {
  constructor(renderer, scene, camera, sun) {
    Object.assign(this, { renderer, scene, camera, sun });
    scene.traverse((o) => { if (o.isLight) o.layers.enableAll(); });
    // Kept as the screen shows it, so that every material needs a single program whether it is painted here or there
    const target = (filter) => {
      const t = new THREE.WebGLRenderTarget(4, 4, { magFilter: filter, minFilter: filter, colorSpace: THREE.SRGBColorSpace });
      t.isXRRenderTarget = true;
      // Without this, the smoothed picture and the one it ends up in have different formats and nothing is seen
      t.texture.internalFormat = 'RGBA8';
      return t;
    };
    this.lit = target(THREE.NearestFilter);
    this.lit.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.unlit = target(THREE.LinearFilter);
    this.rough = target(THREE.LinearFilter);

    const back = new THREE.ShaderMaterial({
      lights: true, toneMapped: false, depthFunc: THREE.AlwaysDepth,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), lit: { value: this.lit.texture }, unlit: { value: this.unlit.texture }, depth: { value: this.lit.depthTexture }, size: { value: new THREE.Vector2() }, unproject: { value: new THREE.Matrix4() } },
      vertexShader: FLAT,
      fragmentShader: `
        #include <common>
        #include <lights_pars_begin>
        #include <shadowmap_pars_fragment>
        uniform sampler2D lit, unlit;
        uniform highp sampler2D depth;
        uniform vec2 size;
        uniform mat4 unproject;
        #ifdef USE_SHADOWMAP
          uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
        #endif
        void main() {
          ivec2 at = ivec2(gl_FragCoord.xy);
          float z = texelFetch(depth, at, 0).r;
          gl_FragDepth = z;
          gl_FragColor = vec4(texelFetch(lit, at, 0).rgb, 1.0);
          #ifdef USE_SHADOWMAP
            vec2 uv = gl_FragCoord.xy / size;
            vec4 world = unproject * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0);
            DirectionalLightShadow s = directionalLightShadows[0];
            float light = getShadow(directionalShadowMap[0], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, directionalShadowMatrix[0] * vec4(world.xyz / world.w, 1.0));
            if (light < 1.0) gl_FragColor.rgb = mix(min(gl_FragColor.rgb, texture2D(unlit, uv).rgb), gl_FragColor.rgb, light);
          #endif
        }`,
    });
    this.back = new THREE.Mesh(covering(), back);
    this.back.receiveShadow = true;
    this.back.renderOrder = -1000;
    this.back.frustumCulled = this.back.visible = false;
    scene.add(this.back);

    this.copy = new THREE.Scene();
    this.copy.add(new THREE.Mesh(covering(), new THREE.ShaderMaterial({
      toneMapped: false, depthTest: false, depthWrite: false, uniforms: { map: { value: this.rough.texture }, size: { value: new THREE.Vector2() } },
      vertexShader: FLAT, fragmentShader: 'uniform sampler2D map; uniform vec2 size; void main() { gl_FragColor = vec4(texture2D(map, gl_FragCoord.xy / size).rgb, 1.0); }',
    })));
    this.copy.children[0].frustumCulled = false;

    this.seen = [];
    this.kept = false;
    // Sharpness while the camera travels
    this.haste = 1;
  }

  resize(samples) {
    const { width, height } = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.size = { width, height };
    if (this.lit.samples !== samples) { this.lit.dispose(); this.lit.samples = samples; }
    this.lit.setSize(width, height);
    this.unlit.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    this.setHaste(this.haste);
    this.back.material.uniforms.size.value.set(width, height);
    this.copy.children[0].material.uniforms.size.value.set(width, height);
    this.seen = [];
  }

  setHaste(haste) {
    this.haste = haste;
    if (this.size) this.rough.setSize(Math.ceil(this.size.width * haste), Math.ceil(this.size.height * haste));
  }

  // The first time a graphics chip meets a material or a picture it stops for a while. Better all of them before the
  // game starts, a few at a time, than each one in the middle of something
  async prepare(objects) {
    const { renderer, scene, camera } = this;
    const crowd = new THREE.Group();
    crowd.add(...objects);
    await renderer.compileAsync(crowd, camera, scene);
    // Many chips leave the hard work for the first time something is really drawn, however small
    const corner = new THREE.WebGLRenderTarget(4, 4, { colorSpace: THREE.SRGBColorSpace });
    corner.isXRRenderTarget = true;
    for (const object of [...crowd.children]) {
      object.traverse((o) => {
        o.layers.set(WARMING);
        o.frustumCulled = false;
      });
      scene.add(object);
      this.render(1 << WARMING, corner, true);
      scene.remove(object);
      await new Promise((r) => setTimeout(r, 4));
    }
    corner.dispose();
    // The shadows of all that are not the ones of the picture
    this.kept = false;
  }

  // Whether the camera or something still has changed since the last time
  changed() {
    const { scene, camera, sun, seen } = this;
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    let n = 0;
    let same = true;
    const note = (value) => { if (seen[n] !== value) { seen[n] = value; same = false; } n++; };
    const visit = (o) => {
      if (!o.visible) return;
      if (o.isMesh && o.layers.isEnabled(STILL)) {
        note(o.id);
        note(o.material.id);
        o.matrixWorld.elements.forEach(note);
      }
      o.children.forEach(visit);
    };
    visit(scene);
    camera.matrixWorld.elements.forEach(note);
    camera.projectionMatrix.elements.forEach(note);
    note(sun.position.x);
    note(sun.position.z);
    if (seen.length !== n) { seen.length = n; same = false; }
    return !same;
  }

  render(layers, target, shadows) {
    const { renderer, scene, camera } = this;
    camera.layers.mask = layers;
    renderer.shadowMap.needsUpdate = shadows;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    camera.layers.mask = MASK.all;
  }

  keep() {
    const { sun, camera } = this;
    this.render(MASK.still, this.lit, true);
    const { intensity } = sun;
    sun.intensity = 0;
    this.render(MASK.still, this.unlit, false);
    sun.intensity = intensity;
    this.back.material.uniforms.unproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    this.kept = true;
  }

  // shadows: whether something that casts them may have moved. Returns true if there is a better picture to come
  draw(shadows) {
    if (this.changed()) {
      this.kept = false;
      if (this.haste < 1) {
        this.render(MASK.all, this.rough, shadows);
        this.renderer.render(this.copy, this.camera);
      } else this.render(MASK.all, null, shadows);
      return true;
    }
    if (!this.kept) { this.keep(); shadows = true; }
    this.back.visible = true;
    this.render(MASK.moving, null, shadows);
    this.back.visible = false;
    return false;
  }
}
