// A common kingfisher, built feather by feather. Local frame: +x bill, +y back, +z the bird's right.
import * as THREE from 'three';
import { rng, noise, smooth, mix } from './noise.js';
import { hazed, TRANSLUCENT } from './sky.js';
import { paint } from './foliage.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = (r, g, b) => new THREE.Color(r, g, b);

function contourTexture() { // soft body feather: downy base, loose barbs, rounded tip
  return paint(128, 128, g => {
    const R = rng(5); g.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 230; i++) {
      const t = i / 230, y = 4 + t * 100, s = i % 2 ? 1 : -1, w = 50 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.72)) ** 0.7, l = 62 + R() * 34 + t * 18;
      g.strokeStyle = `rgba(${l * 2.3 | 0},${l * 2.3 | 0},${l * 2.3 | 0},1)`; g.lineWidth = 1.5 + R() * 1.2; g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * w * 0.6, y + 7, 64 + s * w * (0.9 + R() * 0.12), y + 14 + R() * 8 - t * 4); g.stroke();
    }
    g.strokeStyle = 'rgba(235,235,235,.5)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(64, 2); g.lineTo(64, 102); g.stroke();
  }, [170, 170, 170]);
}
function flightTexture() { // stiff asymmetric vane: u < .35 is the coloured outer web
  return paint(96, 384, g => {
    const R = rng(9), rx = 32;
    for (let y = 6; y < 374; y += 0.8) {
      const t = y / 378, tip = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.86) / 0.14) ** 2)), root = smooth(0, 0.1, t), wl = 26 * tip * root, wr = 58 * tip * root, n = R() * 24;
      const a = 200 + n, b = 92 + n + 20 * Math.sin(y * 0.5) * 0.4;
      g.lineWidth = 1.3; g.strokeStyle = `rgb(${a | 0},${a | 0},${a | 0})`; g.beginPath(); g.moveTo(rx, y); g.lineTo(rx - wl, Math.min(381, y + 9)); g.stroke();
      if (R() < 0.992) { g.strokeStyle = `rgb(${b | 0},${b | 0},${b | 0})`; g.beginPath(); g.moveTo(rx, y); g.lineTo(rx + wr, Math.min(381, y + 16)); g.stroke(); }
    }
    g.strokeStyle = 'rgb(58,48,42)'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(rx, 0); g.lineTo(rx, 366); g.stroke();
  }, [110, 110, 110]);
}
function featherGeometry(ny, curl, camber) {
  const g = new THREE.PlaneGeometry(1, 1, 2, ny); g.translate(0, 0.5, 0); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, -curl * y * y - camber * x * x * 4); }
  g.computeVertexNormals(); return g;
}
function featherMaterial(map, { irid = 1, trans = 0.35, cut = 0.45, rough = 0.5 } = {}) {
  return hazed(new THREE.MeshStandardMaterial({ map, alphaTest: cut, alphaToCoverage: true, side: THREE.DoubleSide, roughness: rough, envMapIntensity: 1.15 }), {
    // Structural blue: hue slides from cobalt to cyan with viewing angle; orange pigment stays put.
    color: `float blueish = smoothstep(0.02, 0.25, diffuseColor.b - diffuseColor.r);`,
    normal: `{ float nv = abs(dot(normalize(normal), normalize(vViewPosition))); vec3 shift = mix(vec3(0.55, 1.35, 1.18), vec3(1.0, 0.86, 1.08), smoothstep(0.25, 0.95, nv)); diffuseColor.rgb *= mix(vec3(1.0), shift, blueish * ${irid.toFixed(2)}); roughnessFactor = mix(roughnessFactor + 0.22, roughnessFactor - 0.08, blueish); }`,
    light: TRANSLUCENT(trans.toFixed(2)),
  });
}

// Body profile: x, centre height, half height, half width
const PROF = [[-0.345, 0.030, 0.012, 0.016], [-0.30, 0.022, 0.040, 0.046], [-0.22, 0.008, 0.080, 0.080], [-0.12, -0.006, 0.118, 0.112], [-0.02, -0.010, 0.140, 0.130], [0.07, -0.002, 0.139, 0.128], [0.15, 0.022, 0.122, 0.111], [0.215, 0.042, 0.113, 0.101], [0.275, 0.048, 0.103, 0.091], [0.325, 0.043, 0.079, 0.070], [0.362, 0.033, 0.046, 0.042], [0.385, 0.028, 0.022, 0.022]];
function prof(x) {
  let i = 0; while (i < PROF.length - 2 && x > PROF[i + 1][0]) i++;
  const p = k => PROF[Math.max(0, Math.min(PROF.length - 1, k))], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2), t = Math.min(1, Math.max(0, (x - b[0]) / (c[0] - b[0])));
  return [1, 2, 3].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3));
}
function surf(x, a, out = V()) { const [c, h, w] = prof(x); return out.set(x, c + Math.sin(a) * h, Math.cos(a) * w); }
function surfN(x, a) { const e = 0.004, p = surf(x, a), dx = surf(x + e, a).sub(p), da = surf(x, a + 0.02).sub(p); const n = dx.cross(da).normalize(); const [c] = prof(x); if (n.y * (p.y - c) + n.z * p.z < 0) n.negate(); return n; }

const BLUE = C(0.010, 0.145, 0.34), TEAL = C(0.008, 0.25, 0.36), CYAN = C(0.02, 0.56, 0.78), ORANGE = C(0.66, 0.185, 0.022), RUST = C(0.50, 0.115, 0.014), WHITE = C(0.80, 0.74, 0.64), DARK = C(0.030, 0.034, 0.045);
function plumage(x, a, R) { // pattern of a male Alcedo atthis
  const s = Math.sin(a), y = prof(x)[0] + s * prof(x)[1], j = (R() - 0.5) * 0.02, X = x + j, S = s + j * 3; let c;
  const line = mix(0.34, 0.06, smooth(-0.3, 0.1, X)); // where blue back meets orange flank
  if (X > 0.15) {
    const eye = 0.058 + (X - 0.25) * 0.05;
    if (y > eye + 0.022) c = (R() < 0.34 ? CYAN.clone().multiplyScalar(0.75) : BLUE.clone());                // spangled crown
    else if (y > eye - 0.040) c = X > 0.315 ? ORANGE.clone() : X > 0.215 ? (X > 0.29 ? DARK.clone() : ORANGE.clone()) : WHITE.clone(); // lores, ear coverts, neck flash
    else if (y > eye - 0.072 && X < 0.33) c = TEAL.clone().multiplyScalar(0.85);                              // moustache stripe
    else c = WHITE.clone();                                                                                  // throat
  } else if (S > 0.90) c = CYAN.clone().multiplyScalar(0.9 + R() * 0.3);                                      // electric back stripe
  else if (S > line) c = TEAL.clone().lerp(BLUE, R() * 0.7);
  else { c = ORANGE.clone().lerp(RUST, smooth(-0.2, -1, S) * 0.3 + R() * 0.35); if (X > 0.10) c.lerp(WHITE, smooth(0.10, 0.17, X) * smooth(0.0, -0.5, S)); }
  return c.multiplyScalar(0.86 + R() * 0.28);
}

const M = new THREE.Matrix4(), tx = V(), ty = V(), tz = V();
function place(mesh, i, pos, dir, nrm, w, l) { // feather lying along dir, facing nrm
  ty.copy(dir).normalize(); tx.crossVectors(ty, nrm).normalize(); tz.crossVectors(tx, ty);
  M.makeBasis(tx.multiplyScalar(w), ty.multiplyScalar(l), tz.multiplyScalar(l)); M.setPosition(pos); mesh.setMatrixAt(i, M);
}

export class Bird {
  constructor() {
    const g = this.group = new THREE.Group(), body = this.body = new THREE.Group(); g.add(body);
    const R = rng(3), contour = contourTexture(), flight = flightTexture(); this.maps = { contour };
    this.buildBody(body, R, contour); this.buildHead(body, R); this.buildTail(body, R, flight);
    this.buildWings(body, R, contour, flight);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    this.phase = 0; this.soar = 0; this.energy = 0; this.spread = 1; this.pose(0, 0);
  }
  buildBody(body, R, map) {
    const nx = 60, na = 32, pos = [], col = [], idx = [], R2 = rng(8);
    for (let i = 0; i <= nx; i++) for (let j = 0; j < na; j++) { const x = mix(-0.345, 0.385, i / nx), a = j / na * 6.2832, p = surf(x, a), n = surfN(x, a); p.addScaledVector(n, -0.008); pos.push(p.x, p.y, p.z); const c = plumage(x, a, R2).multiplyScalar(0.55); col.push(c.r, c.g, c.b); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < na; j++) { const a = i * na + j, b = i * na + (j + 1) % na; idx.push(a, a + na, b, b, a + na, b + na); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    body.add(new THREE.Mesh(g, hazed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }))));
    const list = [];
    for (let x = -0.325; x < 0.372;) { // shingled rows, bill to tail
      const head = smooth(0.08, 0.27, x), len = mix(0.088, 0.026, head) * (x < -0.24 ? 0.8 : 1), wid = mix(0.056, 0.019, head), [, h, w] = prof(x), n = Math.ceil(Math.PI * (h + w) / (wid * 0.50)), off = R() * 6;
      for (let k = 0; k < n; k++) { const a = off + (k + (R() - 0.5) * 0.5) / n * 6.2832, xx = x + (R() - 0.5) * 0.008; if (Math.abs(xx - 0.272) < 0.021 && Math.abs(surf(xx, a).y - 0.066) < 0.021) continue; list.push([xx, a, len * (0.85 + R() * 0.3), wid * (0.9 + R() * 0.2)]); }
      x += len * 0.26;
    }
    const m = new THREE.InstancedMesh(featherGeometry(3, 0.10, 0.10), featherMaterial(map, { trans: 0.15, rough: 0.55 }), list.length);
    list.forEach(([x, a, l, w], i) => {
      const p = surf(x, a), n = surfN(x, a), q = surf(x - 0.012, a), d = q.sub(p).normalize(); d.addScaledVector(n, 0.13 + R() * 0.08).addScaledVector(V(0, Math.cos(a), -Math.sin(a)), (R() - 0.5) * 0.18).normalize();
      n.addScaledVector(d, -n.dot(d)).normalize(); place(m, i, p.addScaledVector(n, -0.002), d, n, w, l); m.setColorAt(i, plumage(x - l * 0.35, a, R));
    });
    body.add(m);
  }
  buildHead(body, R) {
    // dagger bill: two mandibles with a visible gape line
    const mand = (up) => {
      const N = 26, A = 14, pos = [], idx = [], L = 0.255, x0 = 0.352;
      for (let i = 0; i <= N; i++) for (let j = 0; j <= A; j++) { const t = i / N, k = (1 - t) ** 0.82, a = j / A * Math.PI, h = (up ? 0.026 : -0.019) * k, w = 0.021 * k + 0.0012, y = 0.030 - t * 0.014 + (up ? 0.0012 : -0.0012); pos.push(x0 + t * L, y + Math.sin(a) ** 0.85 * h, Math.cos(a) * w); }
      for (let i = 0; i < N; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, c = a + A + 1; up ? idx.push(a, c, a + 1, a + 1, c, c + 1) : idx.push(a, a + 1, c, a + 1, c + 1, c); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const horn = (c) => hazed(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.3, side: THREE.DoubleSide }));
    body.add(new THREE.Mesh(mand(true), horn(0x15161a)), new THREE.Mesh(mand(false), horn(0x2a1a17)));
    const iris = hazed(new THREE.MeshPhysicalMaterial({ color: 0x0d0503, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2 })), lid = hazed(new THREE.MeshStandardMaterial({ color: 0x0c0b0b, roughness: 0.6 }));
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0205, 24, 18), iris); e.position.set(0.272, 0.066, s * 0.0795); const r = new THREE.Mesh(new THREE.TorusGeometry(0.0195, 0.0036, 8, 28), lid); r.position.set(0.272, 0.066, s * 0.0865); r.rotation.y = s * 0.28; body.add(e, r); }
    const foot = hazed(new THREE.MeshStandardMaterial({ color: 0xb8321a, roughness: 0.55 }));
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.0065, 0.045, 4, 8), foot); t.position.set(-0.135 - k * 0.006, -0.132, s * (0.040 + (k - 1) * 0.012)); t.rotation.z = 1.35 + k * 0.12; body.add(t); }
  }
  buildTail(body, R, map) {
    const n = 12, m = this.tail = new THREE.InstancedMesh(featherGeometry(5, 0.04, 0.05), featherMaterial(map, { irid: 0.8 }), n);
    for (let i = 0; i < n; i++) m.setColorAt(i, BLUE.clone().multiplyScalar(1.3 + R() * 0.3)); body.add(m);
  }
  buildWings(body, R, contour, flight) {
    const F = this.F = [], K = this.K = []; // flight feathers, coverts: {bone, t, len, wid, ang(0 back..1 along hand), lift, under}
    for (let i = 0; i < 10; i++) { const t = i / 9; F.push({ b: 2, t: 0.08 + t * 0.9, len: 0.245 + 0.105 * Math.sin((0.25 + t * 0.62) * Math.PI) , wid: 0.050 - t * 0.008, ang: 0.16 + t * 0.78, lift: 0.0015 * i, c: DARK.clone().lerp(TEAL, 0.32 + 0.1 * R()) }); }
    for (let i = 0; i < 12; i++) { const t = i / 11; F.push({ b: 1, t: 0.02 + t * 0.98, len: 0.205 + t * 0.03, wid: 0.056, ang: t * 0.14 - 0.02, lift: -0.0015 * (12 - i), c: DARK.clone().lerp(TEAL, 0.5 + 0.1 * R()) }); }
    for (let i = 0; i < 5; i++) { const t = i / 4; F.push({ b: 0, t: 0.15 + t * 0.85, len: 0.185 + t * 0.02, wid: 0.060, ang: -0.05, lift: -0.02, c: DARK.clone().lerp(TEAL, 0.65) }); }
    const row = (b, n, len, wid, back, lift, ang, col, under) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; K.push({ b, t: t + (R() - 0.5) * 0.02, back: back + (R() - 0.5) * 0.005, len: len * (0.9 + R() * 0.2), wid, ang: ang * t, lift, under, c: col(R) }); } };
    const cov = R => TEAL.clone().lerp(BLUE, R()).multiplyScalar(0.85 + R() * 0.3), les = R => (R() < 0.30 ? CYAN.clone().multiplyScalar(0.8) : BLUE.clone().lerp(TEAL, R() * 0.8)), un = R => ORANGE.clone().lerp(WHITE, 0.25 + R() * 0.3);
    for (const [b, n, a] of [[0, 7, 0], [1, 11, 0.1], [2, 9, 0.75]]) {
      row(b, n, 0.125, 0.048, 0.004, 0.006, a, cov); row(b, n + 1, 0.085, 0.038, -0.012, 0.011, a, cov); row(b, n + 3, 0.058, 0.030, -0.024, 0.015, a * 0.8, les); row(b, n + 4, 0.044, 0.026, -0.036, 0.016, a * 0.6, les); row(b, n + 5, 0.034, 0.022, -0.046, 0.012, a * 0.4, les);
      row(b, n, 0.115, 0.050, 0.0, -0.008, a, un, 1); row(b, n + 2, 0.070, 0.038, -0.022, -0.013, a * 0.8, un, 1); row(b, n + 3, 0.045, 0.030, -0.040, -0.010, a * 0.5, un, 1);
    }
    const fm = featherMaterial(flight, { irid: 0.7, trans: 0.75, rough: 0.48 }), cm = featherMaterial(contour, { trans: 0.35 }), fg = featherGeometry(6, 0.07, 0.10), cg = featherGeometry(3, 0.10, 0.08);
    this.wings = [-1, 1].map(s => { const f = new THREE.InstancedMesh(fg, fm, F.length), k = new THREE.InstancedMesh(cg, cm, K.length); F.forEach((e, i) => f.setColorAt(i, e.c)); K.forEach((e, i) => k.setColorAt(i, e.c)); f.instanceMatrix.setUsage(THREE.DynamicDrawUsage); k.instanceMatrix.setUsage(THREE.DynamicDrawUsage); body.add(f, k); return { s, f, k }; });
  }
  flap() { this.energy = 1; this.phase = Math.floor(this.phase / 6.2832 + 0.35) * 6.2832 + 0.35; }
  // Three-bone wing: downstroke fully spread, upstroke folded at the wrist, hand lagging the arm.
  pose(dt, vy, dead = 0, hold = 0) {
    this.soar = mix(this.soar, hold, 1 - Math.exp(-dt * 11)); const so = this.soar; // held: wings locked wide
    this.energy = Math.max(0, this.energy - dt * 1.9); const e = this.energy;
    this.phase += dt * mix(5.5, 33, smooth(0, 0.55, e)); const ph = this.phase, amp = mix(mix(0.22, 0.05, so), 1, smooth(0, 0.5, e));
    const st = l => Math.cos(ph - l), up = Math.max(0, -Math.sin(ph - 0.2)) * amp, glide = (1 - smooth(-7, -1, vy)) * (1 - smooth(0, 0.5, e)) * (1 - so);
    const a1 = 0.16 + so * 0.06 + st(0) * 0.78 * amp + glide * 0.42 + dead * 0.3, a2 = a1 * 0.45 + st(0.55) * 0.50 * amp + glide * 0.15 - 0.04, a3 = a2 * 0.5 + st(1.15) * 0.62 * amp + glide * 0.25, fold = Math.min(1, up * 0.62 + glide * 0.5 + dead * 0.7);
    const len = [0.115, 0.165, 0.110], sweep = [mix(-0.10, -0.55, fold), mix(0.22, 0.62, fold), mix(-0.12, -1.15, fold)], el = [a1, a2, a3], back = V(), dir = V(), pos = V();
    for (const { s, f, k } of this.wings) {
      const J = [V(0.085, 0.062, s * 0.088)], D = [], N = [];
      for (let b = 0; b < 3; b++) { const d = V(Math.sin(sweep[b]), Math.sin(el[b]) * Math.cos(sweep[b]), s * Math.cos(el[b]) * Math.cos(sweep[b])); D.push(d); J.push(J[b].clone().addScaledVector(d, len[b])); const pitch = -Math.sin(ph) * 0.28 * amp * (b + 1) / 3; back.set(-Math.cos(pitch), -Math.sin(pitch) - 0.05, 0); const n = V().crossVectors(d, back).multiplyScalar(-s).normalize(); if (n.y * Math.cos(el[b]) + -s * n.z * Math.sin(el[b]) < 0) n.negate(); N.push(n); }
      const put = (mesh, e, i, covert) => {
        const b = e.b, t = e.t, n = tmpN.copy(N[b]); if (b < 2 && t > 0.5) n.lerp(N[b + 1], (t - 0.5) * 1).normalize(); if (b > 0 && t < 0.5) n.lerp(N[b - 1], (0.5 - t) * 1).normalize();
        const spanD = tmpS.copy(D[b]); back.set(-1, -0.04, 0).addScaledVector(n, -n.dot(back)).normalize();
        const open = b === 2 ? 1 - fold * 0.35 : 1; dir.copy(back).multiplyScalar(Math.cos(e.ang * 1.5708 * open)).addScaledVector(spanD, Math.sin(e.ang * 1.5708 * open)); dir.addScaledVector(n, -n.dot(dir)).normalize();
        pos.copy(J[b]).addScaledVector(D[b], t * len[b]); if (covert) pos.addScaledVector(back, e.back + 0.012);
        pos.addScaledVector(n, e.lift); if (e.under) n.negate(); place(mesh, i, pos, dir, n, e.wid * (s > 0 === !e.under ? -1 : 1) * (covert ? 1 : 1), e.len);
      };
      this.F.forEach((e, i) => put(f, e, i, false)); this.K.forEach((e, i) => put(k, e, i, true)); f.instanceMatrix.needsUpdate = k.instanceMatrix.needsUpdate = true;
    }
    const fan = Math.max(mix(0.20, 0.50, smooth(0, 0.7, e)), so * 0.62), n = this.tail.count;
    for (let i = 0; i < n; i++) { const q = (i / (n - 1) - 0.5) * 2; place(this.tail, i, pos.set(-0.275, 0.034 - Math.abs(q) * 0.008, q * 0.026), dir.set(-1, 0.02 + vy * 0.008, q * fan), tmpN.set(0, 1, q * 0.12), 0.036 * (q < 0 ? 1 : -1), 0.175 - Math.abs(q) * 0.016); }
    this.tail.instanceMatrix.needsUpdate = true;
  }
}
const tmpN = V(), tmpS = V();

// Loose feathers and water drops for the crash.
export class Debris {
  constructor(map) {
    this.n = 26; this.f = new THREE.InstancedMesh(featherGeometry(4, 0.25, 0.1), featherMaterial(map, { trans: 0.5 }), this.n); this.fp = []; const R = Math.random;
    for (let i = 0; i < this.n; i++) this.f.setColorAt(i, (R() < 0.45 ? ORANGE : R() < 0.5 ? CYAN : TEAL).clone());
    this.dn = 90; this.d = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), hazed(new THREE.MeshStandardMaterial({ color: 0xcfe2df, roughness: 0.05, metalness: 0.25, envMapIntensity: 1.6 })), this.dn); this.dp = [];
    for (const m of [this.f, this.d]) { m.frustumCulled = false; m.visible = false; }
  }
  burst(p, n, vx) { const R = () => Math.random() - 0.5; this.f.visible = true; for (let i = 0; i < n; i++) this.fp[i] = { p: p.clone().add(V(R() * 0.2, R() * 0.2, R() * 0.2)), v: V(R() * 4 + vx, R() * 3 + 1.2, R() * 4 + 0.6), r: V(R() * 6, R() * 6, R() * 6), w: V(R() * 9, R() * 9, R() * 9), s: 0.06 + Math.random() * 0.06, k: Math.random() * 6 }; this.fp.length = n; }
  splash(x, z, amp) { this.d.visible = true; for (let i = 0; i < this.dn; i++) { const a = Math.random() * 6.283, q = Math.random(), sp = (0.35 + q * 1.5) * amp; this.dp[i] = { p: V(x + Math.cos(a) * 0.12, 0.02, z + Math.sin(a) * 0.12), v: V(Math.cos(a) * sp + 0.5, (1.6 + Math.random() * 3.6) * amp * (1.1 - q * 0.5), Math.sin(a) * sp), s: 0.008 + Math.random() ** 3 * 0.030 }; } }
  update(dt) {
    const q = new THREE.Quaternion(), e = new THREE.Euler(), s = V(); let live = false;
    for (let i = 0; i < this.n; i++) { const f = this.fp[i]; if (!f) { M.makeScale(0, 0, 0); } else { f.k += dt * 3; f.v.multiplyScalar(Math.exp(-dt * 2.6)); f.v.y -= dt * 1.9; f.v.x += Math.sin(f.k) * dt * 1.6; if (f.p.y > 0.01) { f.p.addScaledVector(f.v, dt); f.r.addScaledVector(f.w, dt * Math.min(1, f.v.length())); } else f.r.set(-1.57, 0, f.r.z); M.compose(f.p, q.setFromEuler(e.set(f.r.x, f.r.y, f.r.z)), s.set(f.s * 0.6, f.s, f.s)); live = true; } this.f.setMatrixAt(i, M); }
    this.f.instanceMatrix.needsUpdate = true; if (!live) this.f.visible = false; live = false;
    for (let i = 0; i < this.dn; i++) { const d = this.dp[i]; if (!d || d.p.y < -0.05) M.makeScale(0, 0, 0); else { d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt); const st = 1 + Math.min(1.6, Math.abs(d.v.y) * 0.25); M.makeScale(d.s, d.s * st, d.s).setPosition(d.p); live = true; } this.d.setMatrixAt(i, M); }
    this.d.instanceMatrix.needsUpdate = true; if (!live) this.d.visible = false;
  }
  clear() { this.fp.length = this.dp.length = 0; }
}
