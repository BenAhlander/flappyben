// The sky is ray-marched once at load (atmospheric scattering plus lit volumetric clouds)
// into textures, so it costs almost nothing per frame afterwards. Day is ready at load.
// Sunset and night are baked in small pieces while the title screen is up, then the game cross-fades between them.
import * as THREE from 'three';
import { smooth, mix } from './noise.js';

const dir = (x, y, z) => new THREE.Vector3(x, y, z).normalize(), at = (az, el) => dir(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
export const DAY_SUN = dir(0.80, 0.42, 0.20), DAY_COLOR = new THREE.Color(1.0, 0.79, 0.56);
export const SUN = DAY_SUN.clone(), SUN_COLOR = DAY_COLOR.clone(); // the light in use now
const c3 = (r, g, b) => new THREE.Vector3(r, g, b);
// light: where the key light comes from. disc: where the sun or moon stands in the sky.
const STAGES = [
  { light: DAY_SUN, disc: DAY_SUN, col: [1.0, 0.79, 0.56], power: 4.6, env: 0.85, exposure: 1, night: 0, gain: c3(1, 1, 1), cCi: c3(1.25, 1.125, 1.0), cSun: c3(2.5, 2.0, 1.5), a0: c3(0.24, 0.296, 0.384), a1: c3(0.40, 0.48, 0.60), cHz: c3(0.341, 0.33, 0.3135), glow: c3(9, 6.75, 4.5) },
  { light: dir(0.80, 0.26, -0.10), disc: at(0.10, 0.20), col: [1.0, 0.43, 0.17], power: 5.4, env: 0.95, exposure: 0.98, night: 0, gain: c3(0.34, 0.155, 0.135), cCi: c3(1.30, 0.36, 0.25), cSun: c3(2.6, 0.72, 0.26), a0: c3(0.17, 0.085, 0.16), a1: c3(0.26, 0.15, 0.28), cHz: c3(0.36, 0.105, 0.075), glow: c3(14, 5.5, 1.8) },
  { light: dir(-0.45, 0.62, 0.22), disc: at(0.145, 0.215), col: [0.50, 0.68, 1.0], power: 1.0, env: 1.5, exposure: 1.5, night: 1, gain: c3(1, 1, 1), cCi: c3(0.085, 0.12, 0.20), cSun: c3(0.36, 0.46, 0.66), a0: c3(0.018, 0.028, 0.055), a1: c3(0.035, 0.05, 0.09), cHz: c3(0.022, 0.045, 0.080), glow: c3(1.2, 1.5, 2.0) },
];
export const PANO = /* glsl */`
const float PAZ = 1.45, PEL = 1.25;
vec2 panoUV(vec3 d){ float az = atan(d.x, -d.z), el = asin(clamp(d.y, 0.0, 1.0)); return vec2(clamp(az / PAZ * 0.5 + 0.5, 0.002, 0.998), clamp(sqrt(el / PEL), 0.004, 0.998)); }
vec3 panoDir(vec2 uv){ float az = (uv.x - 0.5) * 2.0 * PAZ, el = uv.y * uv.y * PEL; return vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el)); }`;

const SKY = /* glsl */`
precision highp float;
uniform vec3 sun, cCi, cSun, a0, a1, cHz, glow, gain; uniform float equi, steps, night; varying vec2 vUv;
${PANO}
const float R0 = 6360e3, R1 = 6420e3;
vec2 sph(vec3 o, vec3 d, float r){ float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c; if (h < 0.0) return vec2(1e9, -1e9); h = sqrt(h); return vec2(-b - h, -b + h); }
const vec3 BR = vec3(5.5e-6, 13.0e-6, 22.4e-6); const float BM = 9e-6;
vec3 atmo(vec3 d){
  vec3 o = vec3(0.0, R0 + 20.0, 0.0); float tm = sph(o, d, R1).y, ds = tm / 20.0, t = 0.0, or_ = 0.0, om = 0.0; vec3 sr = vec3(0.0), sm = vec3(0.0);
  for (int i = 0; i < 20; i++) {
    vec3 p = o + d * (t + ds * 0.5); float h = length(p) - R0, hr = exp(-h / 8e3) * ds, hm = exp(-h / 1.2e3) * ds; or_ += hr; om += hm;
    float js = sph(p, sun, R1).y / 6.0, jr = 0.0, jm = 0.0;
    for (int j = 0; j < 6; j++) { float jh = length(p + sun * js * (float(j) + 0.5)) - R0; jr += exp(-jh / 8e3) * js; jm += exp(-jh / 1.2e3) * js; }
    vec3 a = exp(-(BR * (or_ + jr) + BM * 1.1 * (om + jm))); sr += a * hr; sm += a * hm; t += ds;
  }
  float mu = dot(d, sun), g = 0.76, pr = 0.0597 * (1.0 + mu * mu), pm = 0.1194 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  return 15.0 * (sr * BR * pr + sm * BM * pm);
}
float hash(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p, int n){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { if (i >= n) break; s += a * vn(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
const float H0 = 1300.0, H1 = 3300.0;
float dens(vec3 p, float h, int det){
  float hf = (h - H0) / (H1 - H0); if (hf < 0.0 || hf > 1.0) return 0.0;
  float big = vn(p * 0.00016 + 3.7), b = fb(p * vec3(0.00052, 0.0007, 0.00052) + 40.0, 3) / 0.875;
  float d = b * 0.72 + big * 0.42 - 0.60 - hf * 0.30; d *= smoothstep(0.0, 0.09, hf);
  if (d <= -0.12) return 0.0;
  d -= (1.0 - fb(p * 0.0031 + 9.0, det)) * 0.20 - 0.09;
  return clamp(d * 7.0, 0.0, 1.0);
}
void main(){
  vec3 d = panoDir(vUv);
  if (equi > 0.5) { float a = (vUv.x - 0.5) * 6.2831853, e = (vUv.y - 0.5) * 3.14159265; d = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)); }
  float below = d.y; vec3 v = normalize(vec3(d.x, max(d.y, 0.004), d.z));
  vec3 base = atmo(v) * gain; if (night > 0.5) base = dot(base, vec3(0.3, 0.5, 0.2)) * vec3(0.022, 0.040, 0.085) + vec3(0.010, 0.019, 0.042); vec3 col = base;
  // thin high cirrus
  float tc = 9000.0 / (v.y + 0.07); vec2 c = v.xz * tc * 0.00011; c = mat2(0.86, 0.5, -0.5, 0.86) * c; c.y *= 3.2;
  float ci = smoothstep(0.46, 0.95, fb(vec3(c + fb(vec3(c * 0.8, 2.0), 3) * 1.6, 5.0), 6)) * smoothstep(0.02, 0.25, v.y);
  col = mix(col, cCi, ci * 0.5);
  // volumetric cumulus
  float dy = v.y, t0 = -R0 * dy + sqrt(R0 * R0 * dy * dy + 2.0 * R0 * H0), t1 = -R0 * dy + sqrt(R0 * R0 * dy * dy + 2.0 * R0 * H1);
  t1 = min(t1, t0 + 14000.0); float ds = (t1 - t0) / steps, t = t0 + ds * hash(vec3(gl_FragCoord.xy, 3.0)), T = 1.0; vec3 L = vec3(0.0); float mu = dot(v, sun);
  float ph = mix(0.9, 1.9, pow(max(mu, 0.0), 6.0)); float wd = 0.0, ws = 0.0;
  for (int i = 0; i < 96; i++) {
    if (float(i) >= steps || T < 0.02) break;
    vec3 p = v * t; float h = p.y + dot(p.xz, p.xz) / (2.0 * R0), de = dens(p, h, 5);
    if (de > 0.0) {
      float od = 0.0, s = 70.0; vec3 q = p; for (int j = 0; j < 5; j++) { q += sun * s; od += dens(q, q.y + dot(q.xz, q.xz) / (2.0 * R0), 2) * s; s *= 1.7; }
      float hf = (h - H0) / (H1 - H0), lit = exp(-od * 0.0042) * 0.8 + exp(-od * 0.0009) * 0.2;
      vec3 amb = mix(a0, a1, hf);
      vec3 S = cSun * lit * ph * (1.0 - 0.45 * exp(-de * 5.0)) + amb;
      float a = 1.0 - exp(-de * ds * 0.0062); L += T * a * S; wd += t * a * T; ws += a * T; T *= 1.0 - a;
    }
    t += ds;
  }
  if (ws > 0.0) { float far = exp(-(wd / ws) * 0.000042); L = mix(base * (1.0 - T), L, far); col = col * T + L; }
  // soft marine haze at the horizon
  col = mix(col, base * 0.55 + cHz, exp(-max(d.y, 0.0) * 13.0) * 0.75);
  if (equi > 0.5) { if (below < 0.0) col = mix(col * 0.55, vec3(0.035, 0.085, 0.085) * (1.0 - night * 0.85), smoothstep(0.0, -0.35, below)); col += glow * smoothstep(0.985, 0.998, dot(d, sun)); }
  gl_FragColor = vec4(min(col, vec3(40.0)), 1.0);
}`;

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), cam = new THREE.Camera();
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const half = THREE.DataUtils, blendShader = () => new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vD; uniform samplerCube a, b; uniform float k, lod; void main(){ vec3 d = normalize(vD); gl_FragColor = mix(textureLod(a, d, lod), textureLod(b, d, lod), k); }', uniforms: { a: { value: null }, b: { value: null }, k: { value: 0 }, lod: { value: 0 } }, side: THREE.BackSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending });

export class Sky {
  constructor(renderer, quality) { this.r = renderer; this.q = quality; this.pano = []; this.env = []; this.strips = []; this.t = -1; this.night = 0; this.exposure = 1; this.power = 4.6; this.envPower = 0.85; }
  async bake(i, nx, ny, size, progress, wait = 8) {
    const { r: renderer, q: quality } = this, G = STAGES[i], u = { sun: { value: G.disc }, equi: { value: 0 }, steps: { value: 56 * Math.min(1, quality) + 8 }, night: { value: G.night } }; for (const k of ['cCi', 'cSun', 'a0', 'a1', 'cHz', 'glow', 'gain']) u[k] = { value: G[k] };
    const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: SKY, uniforms: u, depthTest: false }), rt = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const W = Math.round(size * quality), pano = rt(W, W / 2), env = rt(512, 256); env.texture.mapping = THREE.EquirectangularReflectionMapping; env.texture.wrapS = THREE.RepeatWrapping;
    // Small tiles spread over frames keep a phone GPU responsive while this bakes.
    const tiles = async (target, nx, ny, a, b) => {
      const w = target.width / nx, h = target.height / ny; target.scissorTest = true;
      for (let n = 0; n < nx * ny; n++) {
        target.scissor.set(Math.floor((n % nx) * w), Math.floor((n / nx | 0) * h), Math.ceil(w) + 1, Math.ceil(h) + 1);
        const auto = renderer.autoClear; renderer.autoClear = false; quad.material = mat; renderer.setRenderTarget(target); renderer.render(quad, cam); renderer.setRenderTarget(null); renderer.autoClear = auto;
        if (n % 2 || wait > 8) { progress(a + (b - a) * (n + 1) / (nx * ny)); await new Promise(r => setTimeout(r, wait)); }
      }
      target.scissorTest = false;
    };
    await tiles(pano, nx, ny, 0, 0.85);
    const px = new Uint16Array(W * 4); await renderer.readRenderTargetPixelsAsync(pano, 0, Math.round(Math.sqrt(0.03 / 1.25) * W / 2), W, 1, px);
    const hz = new Float32Array(64 * 4); // heavily blurred horizon colour, so haze never streaks
    for (let i = 0; i < 64; i++) for (let k = 0; k < 4; k++) { let a = 0, b = 0; for (let x = 0; x < W; x += 4) { const g = Math.exp(-(((x / W - (i + 0.5) / 64) / 0.09) ** 2)); a += g * half.fromHalfFloat(px[x * 4 + k]); b += g; } hz[i * 4 + k] = a / b; }
    u.equi.value = 1; u.steps.value = 24; await tiles(env, 4, 2, 0.85, 1);
    const pm = new THREE.PMREMGenerator(renderer); this.env[i] = pm.fromEquirectangular(env.texture); this.strips[i] = hz; this.pano[i] = pano.texture; env.dispose(); mat.dispose(); pm.dispose();
    if (i === 0) this.open();
  }
  open() {
    const strip = this.strip = new THREE.DataTexture(new Uint16Array(64 * 4), 64, 1, THREE.RGBAFormat, THREE.HalfFloatType); strip.minFilter = strip.magFilter = THREE.LinearFilter; shared.uHaze.value = strip;
    const e = this.env[0], b = this.mixed = new THREE.WebGLCubeRenderTarget(e.width, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: e.texture.minFilter, magFilter: e.texture.magFilter, generateMipmaps: false }); b.texture.mipmaps.push(...e.texture.mipmaps.map(m => ({ ...m }))); b.texture.isPMREMTexture = true;
    this.cube = new THREE.CubeCamera(1, 10, b); this.box = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), blendShader()); this.mixedAt = -1;
    this.u = { uA: { value: this.pano[0] }, uB: { value: this.pano[0] }, uK: { value: 0 }, uHaze: shared.uHaze, uTime: shared.uTime, uDisc: shared.uDisc, uSunA: { value: 0 }, uMoonA: { value: 0 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: this.u,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 100.0, 1.0); gl_Position = p.xyww; gl_Position.z *= 0.99999; }',
      fragmentShader: `varying vec3 vD; uniform sampler2D uA, uB, uHaze; uniform float uK, uTime, uSunA, uMoonA; uniform vec3 uDisc; ${PANO}
        float h3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){
          vec3 d = normalize(vD); vec2 u = panoUV(d); vec3 c = mix(texture2D(uA, u).rgb, texture2D(uB, u).rgb, uK); float L = dot(c, vec3(0.3, 0.5, 0.2));
          float a = acos(clamp(dot(d, uDisc), -1.0, 1.0));
          if (uMoonA > 0.0) {
            float clear = smoothstep(0.16, 0.05, L) * uMoonA; vec3 st = vec3(0.0);
            for (int k = 0; k < 2; k++) { float s = k == 0 ? 95.0 : 210.0; vec3 q = d * s, i = floor(q); float h = h3(i + float(k) * 7.0); if (h > 0.955) { vec3 o = fract(q) - 0.5 - (vec3(h3(i + 3.0), h3(i + 5.0), h3(i + 9.0)) - 0.5) * 0.5; float m = (h - 0.955) / 0.045; st += exp(-dot(o, o) * (k == 0 ? 90.0 : 46.0)) * (0.25 + m * m * 2.2) * (0.72 + 0.28 * sin(uTime * (1.5 + m * 3.0) + h * 900.0)) * mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.85, 0.65), h3(i + 2.0)); } }
            float bw = dot(d, normalize(vec3(0.55, 0.62, 0.35))) * 4.5, band = exp(-bw * bw); st += band * vec3(0.045, 0.05, 0.085) * (0.3 + 1.4 * n3(d * 9.0) * n3(d * 27.0)) * 1.6;
            c += st * clear * smoothstep(0.0, 0.16, d.y);
            float R = 0.046, e = a / R; vec3 o = (d - uDisc) / R; float sea = n3(o * 1.7 + 4.0) * 0.6 + n3(o * 4.3) * 0.3 + n3(o * 11.0) * 0.12;
            c += uMoonA * vec3(0.30, 0.38, 0.52) * (0.35 * exp(-a * 9.0) + 0.5 * exp(-a * 30.0));
            c = mix(c, vec3(1.15, 1.08, 0.94) * mix(0.55, 1.15, smoothstep(0.35, 0.68, sea)) * (1.0 - 0.3 * e * e), smoothstep(1.02, 0.97, e) * uMoonA);
          }
          if (uSunA > 0.0) c += uSunA * (vec3(9.0, 4.6, 1.7) * smoothstep(0.036, 0.032, a) + vec3(1.0, 0.30, 0.07) * (0.34 * exp(-a * 7.0) + 0.9 * exp(-a * 26.0)));
          gl_FragColor = vec4(mix(c, texture2D(uHaze, u).rgb, exp(-max(d.y, 0.0) * 16.0)), 1.0);
        }`,
    })); this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.set(0);
  }
  get last() { return this.env[1] ? this.env[2] ? 2 : 1 : 0; } // how far into the evening we can go yet
  // 0 is day, 1 sunset, 2 night. Anything between is a cross-fade.
  set(t) {
    t = Math.max(0, Math.min(this.last, t)); if (Math.abs(t - this.t) < 1e-4) return; this.t = t; const i = Math.min(1, Math.floor(t)), k = t - i, A = STAGES[i], B = STAGES[i + 1], j = this.env[i + 1] ? i + 1 : i, sm = k * k * (3 - 2 * k), n = (a, b) => mix(a, b, sm);
    this.u.uA.value = this.pano[i]; this.u.uB.value = this.pano[j]; this.u.uK.value = sm; const d = this.strip.image.data, a = this.strips[i], b = this.strips[j]; for (let q = 0; q < d.length; q++) d[q] = half.toHalfFloat(mix(a[q], b[q], sm)); this.strip.needsUpdate = true;
    SUN.lerpVectors(A.light, B.light, sm).normalize(); this.power = n(A.power, B.power); SUN_COLOR.setRGB(...[0, 1, 2].map(q => n(A.col[q], B.col[q]))); this.night = i === 1 ? sm : 0; this.exposure = n(A.exposure, B.exposure); this.envPower = n(A.env, B.env);
    shared.uSunCol.value.copy(SUN_COLOR).multiplyScalar(this.power / 4.6); shared.uNight.value = this.night;
    const D = shared.uDisc.value; if (t <= 1) D.lerpVectors(DAY_SUN, STAGES[1].disc, smooth(0, 0.6, t)).normalize(); else if (t < 1.5) D.copy(at(0.10, 0.20 - (t - 1) * 0.42)); else D.copy(at(0.145, 0.215 - (2 - t) * 0.14));
    this.u.uSunA.value = smooth(0.62, 1, t) * smooth(1.48, 1.1, t); this.u.uMoonA.value = smooth(1.5, 1.95, t); shared.uGlint.value.copy(SUN_COLOR).multiplyScalar(t <= 1 ? 1 - 0.72 * smooth(0.2, 0.8, t) : t < 1.5 ? 0.28 * (1.5 - t) * 2 : (t - 1.5) * 0.11);
    if (sm === 0) { this.envMap = this.env[i].texture; return; } if (sm === 1) { this.envMap = this.env[j].texture; return; }
    this.envMap = this.mixed.texture; if (Math.abs(t - this.mixedAt) < 0.02) return; this.mixedAt = t; // the reflections follow in small steps, one blend for each level of blur
    const m = this.box.material.uniforms, T = this.mixed, r = this.r, auto = r.autoClear; r.autoClear = false; m.a.value = this.env[i].texture; m.b.value = this.env[j].texture; m.k.value = sm;
    for (let l = 0; l < T.texture.mipmaps.length; l++) { const z = T.width >> l; m.lod.value = l; this.cube.activeMipmapLevel = l; T.viewport.set(0, 0, z, z); this.cube.update(r, this.box); } T.viewport.set(0, 0, T.width, T.height); r.autoClear = auto;
  }
}

// Aerial perspective: every material fades toward the actual sky colour behind it.
export const shared = { uHaze: { value: null }, uTime: { value: 0 }, uSunDir: { value: SUN }, uSunCol: { value: DAY_COLOR.clone() }, uDisc: { value: DAY_SUN.clone() }, uGlint: { value: DAY_COLOR.clone() }, uNight: { value: 0 } };
export const HAZE = /* glsl */`
uniform sampler2D uHaze; ${PANO}
vec3 horizon(vec3 v){ return texture2D(uHaze, panoUV(v)).rgb; }
vec3 haze(vec3 c, vec3 rel, float camY){
  float d = length(rel), y = rel.y; vec3 v = rel / d;
  float k = 0.012, ky = abs(y * k) < 0.001 ? 1.0 : (1.0 - exp(-y * k)) / (y * k);
  float m = 0.16, my = abs(y * m) < 0.001 ? 1.0 : (1.0 - exp(-y * m)) / (y * m);
  float od = d * (0.0030 * exp(-camY * k) * ky + 0.0038 * exp(-camY * m) * my);
  vec3 tr = exp(-od * vec3(0.86, 1.0, 1.18));
  vec3 sky = horizon(v);
  return c * tr + sky * (1.0 - tr);
}`;
export function hazed(mat, { vertex = '', vbody = '', frag = '', color = '', normal = '', light = '', uniforms = {} } = {}) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vRel; uniform float uTime;\n${vertex}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vbody}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRel = transpose(mat3(viewMatrix)) * mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRel; uniform float uTime; uniform vec3 uSunDir, uSunCol;\n${HAZE}\n${frag}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${light}`)
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = haze(gl_FragColor.rgb, vRel, cameraPosition.y);\n#include <tonemapping_fragment>');
  };
  mat.customProgramCacheKey = () => [vertex, vbody, frag, color, normal, light].join('|');
  return mat;
}
// Light passing through thin leaves and feathers.
export const TRANSLUCENT = k => `{ vec3 sv = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz); reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * ${k} * max(0.0, dot(-normal, sv)); }`;
