// The sky is ray-marched once at load (atmospheric scattering plus lit volumetric clouds)
// into textures, so it costs almost nothing per frame afterwards.
import * as THREE from 'three';

export const SUN = new THREE.Vector3(0.80, 0.42, 0.20).normalize();
export const SUN_COLOR = new THREE.Color(1.0, 0.79, 0.56);
export const PANO = /* glsl */`
const float PAZ = 1.45, PEL = 1.25;
vec2 panoUV(vec3 d){ float az = atan(d.x, -d.z), el = asin(clamp(d.y, 0.0, 1.0)); return vec2(clamp(az / PAZ * 0.5 + 0.5, 0.002, 0.998), clamp(sqrt(el / PEL), 0.004, 0.998)); }
vec3 panoDir(vec2 uv){ float az = (uv.x - 0.5) * 2.0 * PAZ, el = uv.y * uv.y * PEL; return vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el)); }`;

const SKY = /* glsl */`
precision highp float;
uniform vec3 sun; uniform float equi, steps; varying vec2 vUv;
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
  vec3 base = atmo(v), col = base;
  // thin high cirrus
  float tc = 9000.0 / (v.y + 0.07); vec2 c = v.xz * tc * 0.00011; c = mat2(0.86, 0.5, -0.5, 0.86) * c; c.y *= 3.2;
  float ci = smoothstep(0.46, 0.95, fb(vec3(c + fb(vec3(c * 0.8, 2.0), 3) * 1.6, 5.0), 6)) * smoothstep(0.02, 0.25, v.y);
  col = mix(col, vec3(1.0, 0.90, 0.80) * 1.25, ci * 0.5);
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
      vec3 amb = mix(vec3(0.30, 0.37, 0.48), vec3(0.50, 0.60, 0.75), hf) * 0.8;
      vec3 S = vec3(1.0, 0.80, 0.60) * 2.5 * lit * ph * (1.0 - 0.45 * exp(-de * 5.0)) + amb;
      float a = 1.0 - exp(-de * ds * 0.0062); L += T * a * S; wd += t * a * T; ws += a * T; T *= 1.0 - a;
    }
    t += ds;
  }
  if (ws > 0.0) { float far = exp(-(wd / ws) * 0.000042); L = mix(base * (1.0 - T), L, far); col = col * T + L; }
  // soft marine haze at the horizon
  col = mix(col, base * 0.55 + vec3(0.62, 0.60, 0.57) * 0.55, exp(-max(d.y, 0.0) * 13.0) * 0.75);
  if (equi > 0.5) { if (below < 0.0) col = mix(col * 0.55, vec3(0.035, 0.085, 0.085), smoothstep(0.0, -0.35, below)); col += vec3(1.0, 0.75, 0.5) * 9.0 * smoothstep(0.985, 0.998, dot(d, sun)); }
  gl_FragColor = vec4(min(col, vec3(40.0)), 1.0);
}`;

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), cam = new THREE.Camera();
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export async function bakeSky(renderer, quality, progress) {
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: SKY, uniforms: { sun: { value: SUN }, equi: { value: 0 }, steps: { value: 56 * Math.min(1, quality) + 8 } }, depthTest: false });
  const rt = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const W = Math.round(2048 * quality), pano = rt(W, W / 2), env = rt(512, 256);
  env.texture.mapping = THREE.EquirectangularReflectionMapping; env.texture.wrapS = THREE.RepeatWrapping;
  quad.material = mat; const auto = renderer.autoClear; renderer.autoClear = false;
  // Small tiles spread over frames keep a phone GPU responsive while this bakes.
  const tiles = async (target, nx, ny, a, b) => {
    const w = target.width / nx, h = target.height / ny; target.scissorTest = true;
    for (let i = 0; i < nx * ny; i++) {
      target.scissor.set(Math.floor((i % nx) * w), Math.floor((i / nx | 0) * h), Math.ceil(w) + 1, Math.ceil(h) + 1);
      renderer.setRenderTarget(target); renderer.render(quad, cam);
      if (i % 2) { renderer.setRenderTarget(null); progress(a + (b - a) * (i + 1) / (nx * ny)); await new Promise(r => setTimeout(r, 8)); }
    }
    target.scissorTest = false;
  };
  await tiles(pano, 8, 6, 0, 0.85);
  const px = new Uint16Array(W * 4); await renderer.readRenderTargetPixelsAsync(pano, 0, Math.round(Math.sqrt(0.03 / 1.25) * W / 2), W, 1, px);
  const hz = new Uint16Array(64 * 4); // heavily blurred horizon colour, so haze never streaks
  for (let i = 0; i < 64; i++) for (let k = 0; k < 4; k++) { let a = 0, b = 0; for (let x = 0; x < W; x += 4) { const g = Math.exp(-(((x / W - (i + 0.5) / 64) / 0.09) ** 2)); a += g * THREE.DataUtils.fromHalfFloat(px[x * 4 + k]); b += g; } hz[i * 4 + k] = THREE.DataUtils.toHalfFloat(a / b); }
  const strip = new THREE.DataTexture(hz, 64, 1, THREE.RGBAFormat, THREE.HalfFloatType); strip.minFilter = strip.magFilter = THREE.LinearFilter; strip.needsUpdate = true;
  mat.uniforms.equi.value = 1; mat.uniforms.steps.value = 24; await tiles(env, 4, 2, 0.85, 1);
  renderer.setRenderTarget(null); renderer.autoClear = auto;
  const pm = new THREE.PMREMGenerator(renderer), envMap = pm.fromEquirectangular(env.texture).texture;
  env.dispose(); mat.dispose(); pm.dispose();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uSky: { value: pano.texture }, uHaze: { value: strip } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 100.0, 1.0); gl_Position = p.xyww; gl_Position.z *= 0.99999; }',
fragmentShader: `varying vec3 vD; uniform sampler2D uSky, uHaze; ${PANO} void main(){ vec3 d = normalize(vD); vec2 u = panoUV(d); gl_FragColor = vec4(mix(texture2D(uSky, u).rgb, texture2D(uHaze, u).rgb, exp(-max(d.y, 0.0) * 16.0)), 1.0); }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -10;
  return { pano: pano.texture, strip, envMap, dome };
}

// Aerial perspective: every material fades toward the actual sky colour behind it.
export const shared = { uHaze: { value: null }, uTime: { value: 0 }, uSunDir: { value: SUN }, uSunCol: { value: SUN_COLOR } };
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
