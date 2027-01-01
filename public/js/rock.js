import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, noise, fbm, ridge, cracks, smooth, mix } from './noise.js';
import { hazed, TRANSLUCENT } from './sky.js';
import { foliageAtlas } from './foliage.js';

// Tileable limestone: normal.xy, height, tint.
function rockTexture(N = 512) {
  const h = new Float32Array(N * N), px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, wx = noise(u * 6, v * 6, 4, 6) * 0.05, wy = noise(u * 6, v * 6, 8, 6) * 0.05;
    const cr = smooth(0, 0.07, cracks((u + wx) * 5, (v + wy) * 5, 5, 3)), cr2 = smooth(0, 0.10, cracks((u + wy) * 15, (v + wx) * 15, 15, 5));
    const pit = smooth(0.15, 0.6, noise(u * 42, v * 42, 6, 42));
    h[y * N + x] = fbm(u * 5, v * 5, 1, 6, 5) * 1.1 + ridge(u * 9, v * 9, 2, 4, 9) * 0.55 + cr * 0.20 + cr2 * 0.10 - pit * 0.22;
  }
  let lo = 9, hi = -9; for (const q of h) { lo = Math.min(lo, q); hi = Math.max(hi, q); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const g = (a, b) => h[((b + N) % N) * N + (a + N) % N], i = (y * N + x) * 4, c = v => 128 + 127 * Math.max(-1, Math.min(1, v));
    px[i] = c((g(x - 1, y) - g(x + 1, y)) * 3.2); px[i + 1] = c((g(x, y - 1) - g(x, y + 1)) * 3.2);
    px[i + 2] = 255 * (g(x, y) - lo) / (hi - lo); px[i + 3] = c(fbm(x / N * 4, y / N * 4, 21, 5, 4) * 1.7);
  }
  const t = new THREE.DataTexture(px, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

const TRI = /* glsl */`
uniform sampler2D tRock; uniform mat3 normalMatrix; varying vec3 vO, vON; varying float vAO, vWy;
vec4 tri(vec3 p, vec3 w){ return texture2D(tRock, p.zy) * w.x + texture2D(tRock, p.xz) * w.y + texture2D(tRock, p.xy) * w.z; }
vec3 triN(vec3 p, vec3 n, vec3 w, float s){
  vec2 a = (texture2D(tRock, p.zy).xy * 2.0 - 1.0) * s, b = (texture2D(tRock, p.xz).xy * 2.0 - 1.0) * s, c = (texture2D(tRock, p.xy).xy * 2.0 - 1.0) * s;
  return normalize(vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c, 0.0) * w.z + n);
}
float gGreen, gH;`;

function rockMaterial(tex, far) {
  const S = far ? '0.055' : '0.42', S2 = far ? '0.21' : '1.55';
  return hazed(new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0, envMapIntensity: far ? 0.8 : 0.75 }), {
    uniforms: { tRock: { value: tex } },
    vertex: 'attribute float ao; varying vec3 vO, vON; varying float vAO, vWy;',
    vbody: 'vO = position; vON = normal; vAO = ao; vWy = (modelMatrix * vec4(position, 1.0)).y;',
    frag: TRI,
    color: /* glsl */`
      vec3 on = normalize(vON), w = pow(abs(on), vec3(4.0)); w /= w.x + w.y + w.z;
      vec4 A = tri(vO * ${S}, w), B = tri(vO * ${S2} + 0.37, w), M = tri(vO * ${far ? '0.013' : '0.085'} + 0.71, w);
      gH = A.z * 0.6 + B.z * 0.4;
      vec3 rk = mix(vec3(0.27, 0.245, 0.205), vec3(0.63, 0.575, 0.48), smoothstep(0.25, 0.75, gH));
      rk = mix(rk, vec3(0.52, 0.33, 0.17), smoothstep(0.50, 0.80, M.w) * 0.60);            // iron staining
      float streak = texture2D(tRock, vec2(atan(on.z, on.x) * 0.9 + vO.x * 0.12, vO.y * ${far ? '0.004' : '0.03'})).w;
      rk *= mix(1.0, 0.36, smoothstep(0.52, 0.74, streak) * (1.0 - smoothstep(0.35, 0.8, on.y)));  // dark water streaks
      rk = mix(rk, vec3(0.70, 0.68, 0.61), smoothstep(0.62, 0.78, B.w) * 0.35);            // pale lichen
      float up = on.y + (gH - 0.5) * 0.7 + (M.w - 0.5) * 0.7;
      ${far ? `gGreen = smoothstep(0.10, 0.42, up + 0.10);
      vec3 gr = mix(vec3(0.022, 0.045, 0.014), vec3(0.115, 0.150, 0.042), smoothstep(0.2, 0.8, B.z * 0.6 + A.w * 0.4));`
      : `gGreen = smoothstep(0.42, 0.85, up) * 0.9 + smoothstep(0.60, 0.8, M.w * 0.6 + B.w * 0.4) * 0.35;
      vec3 gr = mix(vec3(0.045, 0.062, 0.016), vec3(0.165, 0.185, 0.050), B.z);`}
      rk = mix(rk, gr, clamp(gGreen, 0.0, 1.0));
      float wet = 1.0 - smoothstep(${far ? '0.3, 1.6' : '0.10, 0.62'}, vWy + (A.z - 0.5) * 0.5);
      rk = mix(rk, rk * vec3(0.30, 0.34, 0.26), wet);
      diffuseColor.rgb = rk * vAO * mix(0.55, 1.15, smoothstep(0.15, 0.6, gH));`,
    normal: /* glsl */`
      { vec3 tn = triN(vO * ${S}, on, w, ${far ? '0.9' : '0.95'}); tn = triN(vO * ${S2} + 0.37, tn, w, ${far ? '0.8' : '0.6'}); normal = normalize(normalMatrix * tn); }
      roughnessFactor = mix(0.95, 0.30, wet);`,
  });
}

// A limestone column. dir -1: rises from the water, tip at y = 0. dir +1: hangs from above, tip at y = 0.
function columnGeometry(seed, dir, L) {
  const A = 72, H = 150, pos = [], ao = [], idx = [], R = rng(seed), sx = R() * 90, sz = R() * 90;
  const radius = (t, th) => {
    const c = Math.cos(th), s = Math.sin(th), b = dir < 0 ? 0.56 + 0.26 * smooth(0, 7, t) : 0.44 + 0.46 * smooth(0, 7, t), k = Math.min(1, t / (dir < 0 ? 0.28 : 0.75)), cap = Math.sqrt(1 - (1 - k) ** 2);
    const fl = ridge(c * 1.7 + sx, s * 1.7 + sz, t * 0.22, 3) - 0.62, lump = fbm(c * 1.3 + sx, t * 0.8, s * 1.3 + sz, 4), led = noise(t * 2.6 + lump * 1.5, seed, 0.5), fine = fbm(c * 5 + sx, t * 3.4, s * 5 + sz, 3);
    return { r: Math.max(0.015, (b + fl * 0.42 + lump * 0.26 + led * 0.045 + fine * 0.09) * cap), occ: fl * 0.9 + lump * 0.5 + fine * 0.9 + led * 0.25 };
  };
  const axis = t => { const f = smooth(0, 3, t); return [noise(t * 0.33, seed, 1.5) * 0.24 * f, noise(t * 0.33, seed, 7.5) * 0.24 * f]; };
  for (let i = 0; i <= H; i++) {
    const t = L * (i / H) ** 1.55, [ax, az] = axis(t);
    for (let j = 0; j < A; j++) { const th = j / A * Math.PI * 2, { r, occ } = radius(t, th), x = ax + Math.cos(th) * r, z = az + Math.sin(th) * r; pos.push(x, dir * t + (t < 0.6 ? (1 - t / 0.6) * noise(x * 4, z * 4, seed) * 0.07 : 0), z); ao.push(mix(0.42, 1.12, smooth(-0.28, 0.16, occ))); }
  }
  for (let i = 0; i < H; i++) for (let j = 0; j < A; j++) { const a = i * A + j, b = i * A + (j + 1) % A, c = a + A, d = b + A; dir < 0 ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d); }
  // small stalactites around the hanging rim
  if (dir > 0) for (let n = 0; n < 9; n++) {
    const th = R() * 6.283, t0 = 0.22 + R() * 0.9, len = 0.14 + R() * 0.3, { r } = radius(t0, th), cx = Math.cos(th) * r * 0.82, cz = Math.sin(th) * r * 0.82, b0 = pos.length / 3, w = 0.05 + R() * 0.05;
    for (let i = 0; i <= 7; i++) for (let j = 0; j < 9; j++) { const k = i / 7, a = j / 9 * 6.283, q = w * (1 - k) ** 0.75 * (1 + 0.25 * noise(k * 6, j, n)) + 0.004; pos.push(cx + Math.cos(a) * q, t0 + 0.12 - k * (len + 0.12), cz + Math.sin(a) * q); ao.push(0.75 + k * 0.3); }
    for (let i = 0; i < 7; i++) for (let j = 0; j < 9; j++) { const a = b0 + i * 9 + j, b = b0 + i * 9 + (j + 1) % 9, c = a + 9, d = b + 9; idx.push(a, b, c, b, d, c); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('ao', new THREE.Float32BufferAttribute(ao, 1)); g.setIndex(idx); g.computeVertexNormals();
  // silhouette used for collisions: x-extent per slice where the bird actually flies
  const step = 0.08, prof = []; for (let i = 0; i < pos.length; i += 3) { if (Math.abs(pos[i + 2]) > 0.4) continue; const k = Math.floor(Math.abs(pos[i + 1]) / step); const p = prof[k] || (prof[k] = [9, -9]); p[0] = Math.min(p[0], pos[i]); p[1] = Math.max(p[1], pos[i]); }
  for (let k = 0; k < prof.length; k++) if (!prof[k]) prof[k] = prof[k - 1] || [0, 0];
  return { g, prof, step, radius, axis, R };
}

const P = new THREE.Vector3(), Xv = new THREE.Vector3(), Yv = new THREE.Vector3(), Nv = new THREE.Vector3();
class Cards {
  constructor() { this.p = []; this.n = []; this.uv = []; this.s = []; this.i = []; }
  // root at p, `up` is card direction, `nrm` shading normal; cell = atlas cell; hang flips sway weight
  add(p, right, up, w, h, nrm, cell, hang) {
    const b = this.p.length / 3, [cx, cy] = cell;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const k = hang ? v - 1 : v; this.p.push(p.x + right.x * (u - 0.5) * w + up.x * k * h, p.y + right.y * (u - 0.5) * w + up.y * k * h, p.z + right.z * (u - 0.5) * w + up.z * k * h);
      this.n.push(nrm.x, nrm.y, nrm.z); this.uv.push((cx + 0.006 + u * 0.988) * 0.5, (cy + 0.006 + v * 0.988) * 0.5); this.s.push(hang ? 1 - v : v);
    }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('sway', new THREE.Float32BufferAttribute(this.s, 1)); g.setIndex(this.i); return g; }
}

function columnPlants(c, dir) {
  const k = new Cards(), { R, radius, axis } = c, up = new THREE.Vector3(0, 1, 0);
  const at = (t, th, inset) => { const { r } = radius(t, th), [ax, az] = axis(t); P.set(ax + Math.cos(th) * r * inset, dir * t, az + Math.sin(th) * r * inset); Nv.set(Math.cos(th), 0.55, Math.sin(th)).normalize(); Xv.set(-Math.sin(th), 0, Math.cos(th)); };
  if (dir < 0) for (let i = 0; i < 26; i++) { const th = R() * 6.283, t = R() * 0.22; at(t, th, 0.55 + R() * 0.4); Yv.set(Math.cos(th) * 0.9, 0.55 + R() * 0.35, Math.sin(th) * 0.9).normalize(); Xv.applyAxisAngle(up, (R() - 0.5) * 1.6); const s = 0.22 + R() * 0.2; k.add(P, Xv, Yv, s * 1.25, s, Nv, R() < 0.68 ? [1, 0] : [1, 1], false); }
  for (let i = 0; i < (dir < 0 ? 16 : 30); i++) { // ledge shrubs
    const th = R() * 6.283, t = 0.7 + R() ** 1.3 * 7; at(t, th, 0.93); Yv.set(Math.cos(th), 0.5 + R() * 0.5, Math.sin(th)).normalize(); const s = 0.2 + R() * 0.28; for (let q = 0; q < 2; q++) { Xv.applyAxisAngle(Yv, 0.9 * q); k.add(P, Xv, Yv, s * 1.2, s, Nv, R() < 0.5 ? [1, 1] : [1, 0], false); }
  }
  for (let i = 0; i < (dir > 0 ? 15 : 6); i++) { // vines
    const th = R() * 6.283, t = dir > 0 ? 1.6 + R() * 5 : 0.25 + R() * 0.6; at(t, th, 1.05); Yv.set(Math.cos(th) * -0.03, 1, Math.sin(th) * -0.03); const h = dir > 0 ? Math.min(t - 0.55, 0.8 + R() * 1.3) : 0.6 + R() * 0.9; k.add(P, Xv, Yv, 0.42 + R() * 0.3, h, Nv, [0, 1], true);
  }
  return k.geometry();
}

// Karst tower for the far distance: sheer flanks, rounded jungle crown.
function islandGeometry(seed) {
  const A = 72, H = 46, pos = [], ao = [], idx = [], sx = seed * 13.7;
  const rad = (v, th) => { const c = Math.cos(th), s = Math.sin(th); const prof = v < 0.72 ? 1 - v * 0.30 : 0.784 * Math.sqrt(Math.max(0, 1 - ((v - 0.72) / 0.28) ** 2)); return prof * (1 + fbm(c * 1.2 + sx, s * 1.2, v * 1.1, 4) * 0.75 + (ridge(c * 2.6 + sx, s * 2.6, v * 0.9, 4) - 0.6) * 0.42); };
  for (let i = 0; i <= H; i++) for (let j = 0; j < A; j++) { const v = i / H, th = j / A * 6.2832, r = Math.max(0.002, rad(v, th)), y = v * (1 + fbm(Math.cos(th) * 1.5 * r + sx, Math.sin(th) * 1.5 * r, 3, 3) * 0.55 * v) - 0.02; pos.push(Math.cos(th) * r, y, Math.sin(th) * r); ao.push(mix(0.5, 1.1, smooth(-0.25, 0.2, (ridge(Math.cos(th) * 2.6 + sx, Math.sin(th) * 2.6, v * 0.9, 4) - 0.6) * 1.3))); }
  for (let i = 0; i < H; i++) for (let j = 0; j < A; j++) { const a = i * A + j, b = i * A + (j + 1) % A, c = a + A, d = b + A; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('ao', new THREE.Float32BufferAttribute(ao, 1)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// Tree crowns for the islands. The camera always looks the same way, so flat cards read as full trees.
function islandTrees(g, sx, sy, seed, size) {
  const R = rng(seed), k = new Cards(), p = g.attributes.position, n = g.attributes.normal, r = new THREE.Vector3(1, 0, 0), u = new THREE.Vector3(0, 1, 0);
  for (let t = 0, c = 0; t < 12000 && c < 1300; t++) {
    const i = Math.floor(R() * p.count), ny = n.getY(i) * sx / sy, y = p.getY(i); if (n.getZ(i) < -0.35 || y < 0.03) continue;
    if (ny + noise(p.getX(i) * 4, y * 5, p.getZ(i) * 4 + seed) * 0.35 < 0.24 && !(y < 0.10 && R() < 0.5)) continue; c++;
    P.set(p.getX(i) * sx, p.getY(i) * sy, p.getZ(i) * sx); const s = size * (0.6 + R() * 0.9); Nv.set(n.getX(i) * 0.7 + (R() - 0.5) * 0.7, 0.75 + R() * 0.3, n.getZ(i) * 0.6 + 0.3).normalize();
    P.y -= s * 0.35; P.z += s * 0.15; k.add(P, r, u, s * 1.25 * (R() < 0.5 ? -1 : 1), s, Nv, [0, 0], false);
  }
  return k.geometry();
}

export async function buildRocks(tick) {
  const tex = rockTexture(); await tick(0.25); const atlas = foliageAtlas(); await tick(0.4);
  const near = rockMaterial(tex, false), far = rockMaterial(tex, true);
  const leafMat = (sway, trans) => hazed(new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.38, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.9 }), {
    vertex: 'attribute float sway;', vbody: sway ? `vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz; transformed += vec3(sin(uTime * 1.9 + wp.x * 2.0 + wp.y * 1.3), 0.35 * sin(uTime * 2.7 + wp.y * 3.0), cos(uTime * 1.5 + wp.x * 2.3)) * sway * sway * ${sway};` : '',
    normal: 'normal = normalize(vNormal);', light: TRANSLUCENT(trans),
  });
  const plantMat = leafMat('0.035', '0.9'), treeMat = leafMat('', '0.5'), lower = [], upper = [];
  for (let i = 0; i < 4; i++) {
    for (const [arr, dir, L] of [[lower, -1, 9.5], [upper, 1, 11]]) { const c = columnGeometry(101 + i * 37 + (dir > 0 ? 500 : 0), dir, L); arr.push({ rock: c.g, plants: columnPlants(c, dir), prof: c.prof, step: c.step }); }
    await tick(0.4 + i * 0.12);
  }
  const islands = [];
  const LAYERS = [ // z, width scale, height, how many, spacing
{ z: -85, w: 7, h: 17, n: 4, gap: 62, tree: 1.25 }, { z: -150, w: 14, h: 32, n: 5, gap: 66, tree: 1.9 }, { z: -280, w: 24, h: 58, n: 6, gap: 92, tree: 3.4 }, { z: -520, w: 44, h: 92, n: 7, gap: 150, tree: 6.5 }];
  const geos = [1, 2, 3, 4].map(islandGeometry); const R = rng(77), group = new THREE.Group();
  for (const [li, l] of LAYERS.entries()) for (let i = 0; i < l.n; i++) {
    const g = geos[(i + li) % 4], s = 0.7 + R() * 0.6, w = l.w * s, h = l.h * (0.65 + R() * 0.6), o = new THREE.Group();
    const gg = g.clone(); gg.scale(w, h, w); gg.computeVertexNormals(); o.add(new THREE.Mesh(gg, far), new THREE.Mesh(islandTrees(g, w, h, li * 10 + i, l.tree), treeMat));
    // baked attribute scale keeps rock texture the same size on every tower
    o.position.set((i - l.n / 2 + 0.5) * l.gap + (R() - 0.5) * l.gap * 0.5 + li * 9, 0, l.z + (R() - 0.5) * l.w); o.userData.span = l.n * l.gap; group.add(o); islands.push(o);
  }
  await tick(1);
  return { near, plantMat, lower, upper, islands, group };
}
