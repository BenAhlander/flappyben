import * as THREE from 'three';
import { noise, fbm } from './noise.js';
import { HAZE, shared } from './sky.js';

function rippleTexture() {
  const N = 256, h = new Float32Array(N * N), px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, wx = noise(u * 4, v * 4, 3, 4) * 0.12, wy = noise(u * 4, v * 4, 9, 4) * 0.12;
    h[y * N + x] = 1 - Math.abs(noise((u + wx) * 6, (v + wy) * 6, 1, 6)) + 0.5 * (1 - Math.abs(noise((u + wy) * 12, (v + wx) * 12, 5, 12))) + 0.5 * fbm(u * 16, v * 16, 2, 3, 16);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const g = (a, b) => h[((b + N) % N) * N + (a + N) % N], i = (y * N + x) * 4, dx = (g(x + 1, y) - g(x - 1, y)) * 5, dy = (g(x, y + 1) - g(x, y - 1)) * 5;
    px[i] = 128 + 127 * Math.max(-1, Math.min(1, dx)); px[i + 1] = 128 + 127 * Math.max(-1, Math.min(1, dy)); px[i + 2] = g(x, y) * 110; px[i + 3] = 255;
  }
  const t = new THREE.DataTexture(px, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export class Water {
  constructor() {
    this.rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, samples: 0 });
    this.cam = new THREE.PerspectiveCamera(); this.mat4 = new THREE.Matrix4(); this.next = 0;
    this.u = {
      ...shared, tRefl: { value: this.rt.texture }, tN: { value: rippleTexture() }, tm: { value: this.mat4 },
      rip: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)) }, cols: { value: Array.from({ length: 8 }, () => new THREE.Vector3(1e4, 0, 1)) },
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(3000, 2000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: 'varying vec3 vW; varying vec4 vP; uniform mat4 tm; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vP = tm * w; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`
        varying vec3 vW; varying vec4 vP; uniform sampler2D tRefl, tN; uniform float uTime; uniform vec3 uSunDir, uSunCol, uDisc, uGlint; uniform float uNight; uniform vec4 rip[6]; uniform vec3 cols[8];
        ${HAZE}
        vec2 n2(vec2 p){ return texture2D(tN, p).xy * 2.0 - 1.0; }
        void main(){
          vec3 rel = vW - cameraPosition; float d = length(rel); vec3 V = -rel / d; vec2 p = vW.xz; float t = uTime;
          vec2 n = n2(p * 0.021 + t * vec2(0.006, 0.004)) * 0.55 + n2(p * 0.067 - t * vec2(0.012, -0.007)) * 0.5
                 + n2(p * 0.19 + t * vec2(0.024, 0.031)) * 0.42 + n2(p * 0.53 - t * vec2(0.05, 0.02)) * 0.24;
          float calm = smoothstep(0.25, 0.7, texture2D(tN, p * 0.0043 + t * 0.0008).z); // patches of breeze
          n *= mix(0.055, 0.15, calm);
          float foam = 0.0;
          for (int i = 0; i < 6; i++) { vec2 q = p - rip[i].xy; float a = t - rip[i].z, r = length(q); if (a > 0.0 && a < 5.0) { float w = r - a * 1.5; float e = exp(-w * w * 5.0) * exp(-a * 1.1) * rip[i].w; n += q / (r + 0.05) * sin(w * 13.0) * e; foam += smoothstep(0.55, 0.0, r - a * 0.8) * exp(-a * 1.7) * max(rip[i].w - 0.4, 0.0) * smoothstep(0.35, 0.7, texture2D(tN, p * 0.9 + t * 0.03).z); } }
          for (int i = 0; i < 8; i++) { vec2 q = p - cols[i].xy; float r = length(q) - cols[i].z; if (r < 3.0) { n += q / (r + cols[i].z) * sin(r * 12.0 - t * 3.2 + texture2D(tN, p * 0.15).z * 5.0) * 0.06 * exp(-max(r, 0.0) * 1.6); foam += smoothstep(0.34, 0.0, r + (texture2D(tN, p * 0.6 + t * 0.02).z - 0.5) * 0.5) * 0.35; } }
          n *= 1.0 / (1.0 + d * 0.006);
          vec3 N = normalize(vec3(n.x, 1.0, n.y));
          float F = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0); F *= 0.94;
          vec2 uv = vP.xy / vP.w, o = n * vec2(0.55, 0.9) * min(1.0, 9.0 / d + 0.12);
          vec3 R = (texture2D(tRefl, clamp(uv + o, 0.002, 0.998)).rgb * 2.0 + texture2D(tRefl, clamp(uv + o * 1.9 + vec2(0.0, 0.004), 0.002, 0.998)).rgb + texture2D(tRefl, clamp(uv + o * 0.4, 0.002, 0.998)).rgb) * 0.25;
          // limestone lagoon: suspended silt scatters a milky jade
          float up = clamp(dot(N, uSunDir), 0.0, 1.0);
          vec3 body = mix(vec3(0.006, 0.050, 0.052), vec3(0.030, 0.170, 0.150), pow(max(V.y, 0.0), 0.6)) * (0.55 + up * 1.5) * mix(1.0, 0.16, uNight);
          body += vec3(0.02, 0.10, 0.08) * (1.0 - 0.9 * uNight) * max(0.0, n.x * 3.0 + 0.2);
          vec3 c = mix(body, R, F);
          vec3 H = normalize(V + uDisc); c += uGlint * pow(max(dot(N, H), 0.0), 900.0) * 26.0;
          c = mix(c, vec3(0.78, 0.80, 0.78) * mix(1.0, 0.25, uNight), clamp(foam, 0.0, 0.8));
          gl_FragColor = vec4(haze(c, rel, cameraPosition.y), 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false;
  }
  ripple(x, z, amp) { this.u.rip.value[this.next].set(x, z, shared.uTime.value, amp); this.next = (this.next + 1) % 6; }
  resize(w, h) { this.rt.setSize(Math.max(2, w | 0), Math.max(2, h | 0)); }
  // Render the scene from below the surface, clipped at the waterline.
  reflect(renderer, scene, cam) {
    const c = this.cam; c.position.copy(cam.position); c.position.y *= -1;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); f.y *= -1; u.y *= -1;
    c.up.copy(u); c.lookAt(f.add(c.position)); c.near = cam.near; c.far = cam.far; c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix);
    this.mat4.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.03).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = c.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q));
    e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.mesh.visible = false; const sm = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null);
    this.mesh.visible = true; renderer.shadowMap.autoUpdate = sm;
  }
}
