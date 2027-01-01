// Everything that flies without feathers. Same frame as the birds: +x nose, +y up, about one unit long.
import * as THREE from 'three';
import { smooth, mix, noise } from './noise.js';
import { hazed } from './sky.js';
import { V } from './bird.js';

export const mat = (color, o = {}) => hazed(new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, side: THREE.DoubleSide, ...o }));
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
const ball = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = mesh(new THREE.SphereGeometry(r, 28, 20), m, x, y, z); o.scale.set(sx, sy, sz); return o; };
const rod = (a, b, r, m) => { const d = b.clone().sub(a), o = mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), m); o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o; };
// Smooth hull through [x, centre, half height, half width] rows, coloured per point.
function hull(rows, paint, m, na = 40, nx = 72) {
  const pos = [], col = [], idx = [], n = rows.length, at = (i, k) => rows[Math.max(0, Math.min(n - 1, i))][k];
  for (let i = 0; i <= nx; i++) { const f = i / nx * (n - 1), q = Math.min(n - 2, Math.floor(f)), t = f - q, [x, c, h, w] = [0, 1, 2, 3].map(k => { const a = at(q - 1, k), b = at(q, k), d = at(q + 1, k), e = at(q + 2, k); return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3); });
    for (let j = 0; j < na; j++) { const a = j / na * 6.2832, s = Math.sin(a); pos.push(x, c + s * Math.max(0.002, h), Math.cos(a) * Math.max(0.002, w)); const k = paint(x, s, a); col.push(k.r, k.g, k.b); } }
  for (let i = 0; i < nx; i++) for (let j = 0; j < na; j++) { const a = i * na + j, b = i * na + (j + 1) % na; idx.push(a, a + na, b, b, a + na, b + na); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); m.vertexColors = true; m.color.set(0xffffff); return new THREE.Mesh(g, m);
}
// Flat wing with a rounded outline and real thickness. Points are [x, z].
function slab(pts, thick, m, curve = true) { const s = new THREE.Shape(); if (curve) s.setFromPoints(new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), true, 'catmullrom', 0.25).getPoints(70)); else s.setFromPoints(pts.map(p => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.4, bevelSize: thick * 0.5, bevelSegments: 2, curveSegments: 8 }); g.rotateX(Math.PI / 2); return new THREE.Mesh(g, m); }
const fire = (r, len, c = 0xff9a3c) => { const g = new THREE.Group(); for (const [k, col, i] of [[1, c, 2.2], [0.55, 0xfff0c0, 4]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(r * k, len * (0.6 + k * 0.4), 16, 1, true).translate(0, -len * 0.3 - len * k * 0.2, 0).rotateZ(-Math.PI / 2), hazed(new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(i), transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }))); g.add(m); } return g; };

class Craft {
  constructor(cfg) {
    this.group = new THREE.Group(); this.body = new THREE.Group(); this.group.add(this.body); this.cfg = cfg; this.energy = 0; this.t = 0; this.soar = 0;
    this.a = new THREE.Color(cfg.a); this.b = new THREE.Color(cfg.b); this.c = new THREE.Color(cfg.c); this.fat = cfg.size ?? 1; this.nose = cfg.nose ?? 1; this.wing = cfg.wing ?? 1; this.build();
    this.group.traverse(o => { if (o.isMesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; o.frustumCulled = false; } });
  }
  add(...o) { this.body.add(...o); return o[0]; }
  flap() { this.energy = 1; this.beat = 0; }
  pose(dt, vy, dead = 0, hold = 0) { this.t += dt; this.beat = (this.beat ?? 9) + dt; this.energy = Math.max(0, this.energy - dt * 2.2); this.soar = mix(this.soar, hold, 1 - Math.exp(-dt * 10)); this.move(dt, vy, dead); }
}

let sheet; // ruled notebook page with a doodle
function notebook() {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(90,80,60,${Math.random() * 0.05})`; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
  g.strokeStyle = 'rgba(70,120,190,.55)'; g.lineWidth = 2; for (let y = 26; y < 512; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  g.strokeStyle = 'rgba(215,60,70,.7)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(66, 0); g.lineTo(66, 512); g.stroke();
  g.strokeStyle = '#2b3f7a'; g.lineWidth = 4; g.lineCap = 'round'; const star = (x, y, r) => { g.beginPath(); for (let i = 0; i <= 5; i++) { const a = i * 2.513 - 1.57; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.stroke(); }; star(150, 330, 34); star(330, 400, 22); g.beginPath(); for (let x = 190; x < 430; x += 3) g.lineTo(x, 300 + Math.sin(x * 0.09) * 13); g.stroke();
  g.fillStyle = '#2b3f7a'; g.font = '700 34px "Comic Sans MS", "Marker Felt", cursive'; g.fillText('see me after class', 96, 470);
  sheet = new THREE.CanvasTexture(c); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 8; return sheet;
}
class Paper extends Craft {
  build() {
    const g = this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(36 * 3); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const uv = []; for (const s of [0, 1]) for (const t of [[0.5, 1], [0.5, 0], [0.36, 0], [0.5, 1], [0.36, 0], [0, 0.02], [0.5, 1], [0.44, 0.5], [0.22, 0.5], [0.5, 1], [0.36, 0], [0.43, 0.36], [0.5, 1], [0.5, 1], [0.5, 1], [0.5, 1], [0.5, 1], [0.5, 1]]) uv.push(s ? 1 - t[0] : t[0], t[1]);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.add(new THREE.Mesh(g, mat(this.a, { map: notebook(), roughness: 0.92, flatShading: true }))); const tip = this.add(mesh(new THREE.ConeGeometry(0.018 * this.nose, 0.07 * this.nose, 8).rotateZ(-Math.PI / 2), mat(this.c, { roughness: 0.6 }), 0.5, 0, 0)); tip.scale.z = 0.6;
    const clip = mat(0xb9bec4, { metalness: 1, roughness: 0.25 }); for (const r of [0.03, 0.02]) { const o = this.add(mesh(new THREE.TorusGeometry(r, 0.0035, 8, 24), clip, 0.19, -0.05, 0.012)); o.scale.set(1.9, 0.8, 1); }
    this.anchors = { hat: { p: V(0.12, 0.03, 0), s: 0.9, r: 0 }, eyes: { p: [0.27, 0.012, 0.03], s: 0.036 }, seat: V(-0.13, -0.045, 0), tail: V(-0.42, 0, 0), pilot: 'sit' }; this.sound = 'paper'; this.colors = [this.a, this.a, this.c];
  }
  move(dt, vy, dead) {
    const e = this.energy, flex = Math.sin(Math.min(1, this.beat * 4) * Math.PI) * 0.75 * e, di = 0.12 + flex + this.soar * 0.06 + Math.sin(this.t * 17) * 0.02 * (1 + Math.max(0, -vy) * 0.25), W = 0.36 * this.wing, P = this.pos, N = [0.5, 0, 0]; let i = 0; const put = (...v) => { for (const q of v) { P[i++] = q[0]; P[i++] = q[1]; P[i++] = q[2]; } };
    for (const s of [1, -1]) { const K = [-0.42, -0.15 * this.fat, 0], F = [-0.44, 0.012, s * 0.036 * this.fat], T = [-0.44, 0.012 + Math.sin(di) * W, s * (0.036 + Math.cos(di) * W)], m = (a, b, k, y = 0) => a.map((q, j) => q + (b[j] - q) * k + (j === 1 ? y : 0));
      put(N, K, F, N, F, T); const f = m(N, F, 0.96, 0.006), t = m(N, T, 0.62, 0.007), u = m(f, t, 0.4, 0.004); put(N, m(N, F, 0.62, 0.006), t, N, f, u); put(N, N, N, N, N, N); }
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals(); this.body.rotation.x = Math.sin(this.t * 2.1) * 0.10 + (dead ? this.t * 2 : 0);
  }
}

class Duck extends Craft {
  build() {
    const rub = mat(this.a, { roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 }), bk = mat(this.c, { roughness: 0.25, clearcoat: 0.8 }), blk = mat(0x0a0a0c, { roughness: 0.08, clearcoat: 1 }), wht = mat(0xffffff, { roughness: 0.2 }), f = this.fat;
    this.sq = new THREE.Group(); this.add(this.sq); const A = (...o) => this.sq.add(...o);
    A(hull([[-0.36, 0.14, 0.004, 0.006], [-0.33, 0.11, 0.04, 0.05], [-0.25, 0.03, 0.1 * f, 0.12 * f], [-0.1, -0.03, 0.15 * f, 0.18 * f], [0.05, -0.03, 0.155 * f, 0.18 * f], [0.16, -0.01, 0.12 * f, 0.14 * f], [0.23, 0.01, 0.05, 0.06], [0.25, 0.01, 0.004, 0.004]], () => this.a, mat(0xffffff, { roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 })));
    A(ball(0.135, rub, 0.13, 0.19, 0), ball(0.05 * this.nose, bk, 0.13 + 0.125 + 0.03 * this.nose, 0.185, 0, 1.25, 0.34, 1.15), ball(0.045 * this.nose, bk, 0.13 + 0.12 + 0.02 * this.nose, 0.163, 0, 1.0, 0.3, 1));
    for (const s of [-1, 1]) { A(ball(0.027, wht, 0.215, 0.225, s * 0.078, 0.7, 1.1, 0.6), ball(0.018, blk, 0.228, 0.226, s * 0.086, 0.7, 1.1, 0.6)); }
    this.w = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(0.02, 0.03, s * 0.16 * f); const w = ball(0.11, rub, -0.06, 0, s * 0.05 * this.wing, 1.15 * this.wing, 0.2, 0.75 * this.wing); p.add(w); A(p); return [s, p]; });
    A(mesh(new THREE.TorusGeometry(0.182 * f, 0.006, 8, 48).rotateX(Math.PI / 2), mat(this.b, { roughness: 0.3 }), -0.02, -0.035, 0)); this.sq.children.at(-1).scale.x = 1.42;
    this.anchors = { hat: { p: V(0.12, 0.318, 0), s: 1.1, r: -0.1 }, eyes: { p: [0.215, 0.228, 0.085], s: 0.05 }, seat: V(-0.13, 0.11 * f, 0), tail: V(-0.34, 0, 0) }; this.sound = 'duck'; this.colors = [this.a, this.c];
  }
  move(dt) { const k = Math.sin(this.t * 34) * this.energy * 0.16; this.sq.scale.set(1 + k, 1 - k, 1 + k * 0.6); for (const [s, p] of this.w) p.rotation.x = -s * (0.15 + Math.sin(this.t * 30) * 0.95 * this.energy + this.soar * 0.3); this.sq.rotation.x = Math.sin(this.t * 2) * 0.08; }
}

class Penguin extends Craft {
  build() {
    const f = this.fat, dark = this.a, white = this.b, yel = this.c;
    this.add(hull([[-0.34, 0.01, 0.01, 0.02], [-0.3, 0.005, 0.05, 0.06], [-0.2, 0, 0.11 * f, 0.115 * f], [-0.05, -0.005, 0.14 * f, 0.145 * f], [0.08, 0.005, 0.125 * f, 0.13 * f], [0.17, 0.03, 0.1, 0.1], [0.25, 0.045, 0.1, 0.098], [0.32, 0.045, 0.078, 0.076], [0.355, 0.04, 0.035, 0.035], [0.365, 0.04, 0.004, 0.004]],
      (x, s, a) => { const n = noise(x * 60, a * 14) * 0.06, belly = x < 0.15 ? s < 0.05 + n : false, patch = x > 0.17 && x < 0.27 && Math.abs(s + 0.12) < 0.42 + n; return (patch ? white.clone().lerp(yel, smooth(0.25, 0.17, x) * 0.0 + 0.55) : belly ? white : x > 0.1 && x < 0.18 && s < -0.5 ? yel.clone().lerp(white, 0.5) : dark).clone().multiplyScalar(0.95 + n); }, mat(0xffffff, { roughness: 0.42, sheen: 0.6, sheenRoughness: 0.4, sheenColor: new THREE.Color(0x8fa6c0) }), 56, 110));
    const bk = mat(0x17181c, { roughness: 0.35 }), ft = mat(yel, { roughness: 0.55 }), eye = mat(0x120806, { roughness: 0.04, clearcoat: 1 });
    const bill = this.add(mesh(new THREE.ConeGeometry(0.024, 0.13 * this.nose, 14).rotateZ(-Math.PI / 2), bk, 0.35 + 0.06 * this.nose, 0.033, 0)); bill.scale.y = 0.8;
    for (const s of [-1, 1]) { this.add(ball(0.016, eye, 0.298, 0.075, s * 0.083)); const t = this.add(ball(0.04, ft, -0.35, -0.03, s * 0.055, 1.5, 0.35, 0.85)); t.rotation.z = 0.25; }
    const fl = mat(dark.clone().multiplyScalar(1.1), { roughness: 0.45 }); this.w = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(0.1, 0.03, s * 0.115 * f); const w = slab([[0.03, 0], [0.045, s * 0.1], [-0.02, s * 0.24], [-0.06, s * 0.27], [-0.065, s * 0.2], [-0.05, s * 0.06], [-0.045, 0]].map(([x, z]) => [x * 1.1, z * this.wing]), 0.012, fl); p.add(w); this.add(p); return [s, p]; });
    // two fizzy-drink bottle rockets, held on with string
    const pop = mat(0x3fae5a, { roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.72 }), lab = mat(0xf4efe4, { roughness: 0.7 }), cap = mat(0xd8432f, { roughness: 0.4 }), str = mat(0xc9b48a, { roughness: 0.9 }); this.jets = [];
    for (const s of [-1, 1]) { const z = s * (0.155 * f), y = -0.055; const b = new THREE.Mesh(new THREE.LatheGeometry([[0.002, 0.15], [0.03, 0.145], [0.046, 0.12], [0.047, -0.06], [0.042, -0.09], [0.016, -0.135], [0.016, -0.16]].map(p => new THREE.Vector2(...p)), 24).rotateZ(-Math.PI / 2), pop); b.position.set(-0.08, y, z); const l = mesh(new THREE.CylinderGeometry(0.0482, 0.0482, 0.09, 24, 1, true).rotateZ(Math.PI / 2), lab, -0.06, y, z), c = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.022, 16).rotateZ(Math.PI / 2), cap, -0.245, y, z), j = fire(0.03, 0.26, 0x9fe0ff); j.position.set(-0.26, y, z); this.jets.push(j); this.add(b, l, c, j); }
    for (const x of [-0.13, 0.0]) { const t = this.add(mesh(new THREE.TorusGeometry(0.15 * f, 0.005, 6, 40).rotateY(Math.PI / 2), str, x, -0.01, 0)); t.scale.z = 1.25; }
    this.anchors = { hat: { p: V(0.245, 0.143, 0), s: 0.9, r: -0.25 }, eyes: { p: [0.298, 0.085, 0.082], s: 0.042 }, seat: V(-0.06, 0.13 * f, 0), tail: V(-0.3, -0.05, 0) }; this.sound = 'fizz'; this.colors = [this.a, this.b, this.c];
  }
  move() { for (const [s, p] of this.w) p.rotation.x = -s * (-0.25 + Math.sin(this.t * 38) * 0.8 * this.energy + this.soar * 0.25); for (const j of this.jets) { const k = 0.25 + this.energy * 1.1 + Math.sin(this.t * 60) * 0.1; j.scale.set(k, 0.5 + k * 0.6, 0.5 + k * 0.6); } this.body.rotation.x = Math.sin(this.t * 1.7) * 0.12; }
}

class Biplane extends Craft {
  build() {
    const f = this.fat, P = o => mat(this.a, { roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2, ...o }), cream = mat(this.b, { roughness: 0.5, clearcoat: 0.3 }), wood = mat(0x7a4a22, { roughness: 0.45, clearcoat: 0.5 }), steel = mat(0xb8bcc2, { metalness: 1, roughness: 0.28 }), black = mat(0x141416, { roughness: 0.6 }), W = this.wing;
    const band = new THREE.Color(this.b); this.add(hull([[-0.43, 0.03, 0.012, 0.01], [-0.3, 0.02, 0.035 * f, 0.03 * f], [-0.1, 0.005, 0.07 * f, 0.062 * f], [0.08, 0, 0.088 * f, 0.082 * f], [0.24, 0, 0.09 * f, 0.088 * f], [0.3, 0, 0.088 * f, 0.088 * f]], x => (x < -0.17 && x > -0.22 ? band : this.a), mat(0xffffff, { roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 }), 36, 110));
    this.add(mesh(new THREE.CylinderGeometry(0.098 * f, 0.092 * f, 0.085, 40, 1, true).rotateZ(-Math.PI / 2), steel, 0.315, 0, 0), mesh(new THREE.CircleGeometry(0.094 * f, 32).rotateY(Math.PI / 2), black, 0.3, 0, 0));
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; const c = this.add(mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.05, 10), steel, 0.318, Math.sin(a) * 0.055 * f, Math.cos(a) * 0.055 * f)); c.rotation.x = Math.PI / 2 - a; }
    this.add(mesh(new THREE.ConeGeometry(0.03 * this.nose, 0.07 * this.nose, 20).rotateZ(-Math.PI / 2), cream, 0.355 + 0.035 * this.nose, 0, 0));
    this.prop = new THREE.Group(); this.prop.position.set(0.362, 0, 0); for (const s of [1, -1]) { const b = slab([[0, 0], [0.018, 0.06], [0.02, 0.14], [0, 0.18], [-0.014, 0.12], [-0.012, 0.03]].map(([x, z]) => [x, z * s]), 0.006, wood); b.rotation.z = Math.PI / 2 + 0.3 * s; this.prop.add(b); } this.add(this.prop);
    this.blur = this.add(mesh(new THREE.CircleGeometry(0.185, 40).rotateY(Math.PI / 2), hazed(new THREE.MeshBasicMaterial({ color: 0xcfc8ba, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })), 0.365, 0, 0));
    const wing = (x, y, half, ch, m) => { const w = slab([[x + ch, -half], [x + ch, 0], [x + ch, half], [x + ch * 0.4, half * 1.06], [x - ch * 0.8, half * 1.03], [x - ch, half * 0.9], [x - ch, 0], [x - ch, -half * 0.9], [x - ch * 0.8, -half * 1.03], [x + ch * 0.4, -half * 1.06]], 0.011, m); w.position.y = y; this.add(w); return w; };
    wing(0.15, 0.185, 0.40 * W, 0.072, P()); wing(0.11, -0.035, 0.36 * W, 0.066, P()); wing(-0.38, 0.045, 0.145, 0.04, cream);
    for (const s of [-1, 1]) { for (const x of [0.09, 0.18]) { this.add(rod(V(x - 0.02, -0.04, s * 0.27 * W), V(x, 0.18, s * 0.29 * W), 0.005, wood), rod(V(x, 0.07, s * 0.05), V(x, 0.18, s * 0.08), 0.005, wood)); } this.add(rod(V(0.12, -0.04, s * 0.08), V(0.13, 0.18, s * 0.28 * W), 0.0014, steel), rod(V(0.12, 0.17, s * 0.09), V(0.11, -0.04, s * 0.27 * W), 0.0014, steel)); const wh = new THREE.Group(); wh.position.set(0.19, -0.165 * f, s * 0.085); wh.add(mesh(new THREE.TorusGeometry(0.036, 0.013, 12, 28), black), mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 20).rotateX(Math.PI / 2), cream)); this.add(wh, rod(V(0.15, -0.06, s * 0.045), V(0.19, -0.165 * f, s * 0.07), 0.006, steel), rod(V(0.24, -0.06, s * 0.045), V(0.19, -0.165 * f, s * 0.07), 0.006, steel));
      const disc = mesh(new THREE.CircleGeometry(0.05, 32).rotateX(-Math.PI / 2), mat(this.c, { roughness: 0.4 }), 0.14, 0.192, s * 0.28 * W), star = mesh(new THREE.CircleGeometry(0.024, 5).rotateX(-Math.PI / 2), cream, 0.14, 0.194, s * 0.28 * W); this.add(disc, star); }
    const fin = slab([[-0.33, 0.03], [-0.38, 0.13], [-0.43, 0.16], [-0.47, 0.12], [-0.465, 0.02], [-0.42, 0.01]], 0.009, mat(this.c, { roughness: 0.35, clearcoat: 0.6 })); fin.rotation.x = -Math.PI / 2; fin.position.z = -0.0045; this.add(fin);
    this.add(mesh(new THREE.TorusGeometry(0.056 * f, 0.008, 10, 28).rotateX(Math.PI / 2), mat(0x3b2415, { roughness: 0.7 }), -0.05, 0.072 * f, 0)); const ws = this.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 20, 1, true, Math.PI * 0.2, Math.PI * 0.6), mat(0xdfefff, { transparent: true, opacity: 0.3, roughness: 0.02 }), -0.035, 0.1 * f, 0)); ws.rotation.z = 0.25;
    this.anchors = { hat: { p: V(-0.05, 0.085 * f, 0), s: 0.8, r: 0 }, eyes: { p: [0.27, 0.055 * f, 0.085 * f], s: 0.05 }, seat: V(-0.065, -0.02, 0), tail: V(-0.45, 0.03, 0), pilot: 'sit' }; this.sound = 'engine'; this.colors = [this.a, this.b, this.c];
  }
  move(dt, vy, dead) { this.prop.rotation.x += dt * (dead ? 4 : 24 + this.energy * 50); this.blur.material.opacity = dead ? 0.02 : 0.12 + this.energy * 0.14; this.body.rotation.x = Math.sin(this.t * 1.6) * 0.07; this.body.position.y = Math.sin(this.t * 55) * 0.0012; }
}

class Jet extends Craft {
  build() {
    const f = this.fat, n = this.nose, W = this.wing, gl = o => mat(this.a, { roughness: 0.28, metalness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15, ...o }), dark = mat(0x1b1d22, { roughness: 0.5, metalness: 0.6 }), ac = mat(this.c, { roughness: 0.3, clearcoat: 0.8 });
    this.add(hull([[-0.42, 0, 0.058, 0.07], [-0.3, 0, 0.075 * f, 0.09 * f], [-0.1, 0, 0.082 * f, 0.1 * f], [0.1, 0, 0.078 * f, 0.085 * f], [0.26, -0.005, 0.055, 0.056], [0.38 + 0.05 * (n - 1), -0.012, 0.028, 0.028], [0.44 + 0.13 * (n - 1), -0.016, 0.01, 0.01], [0.46 + 0.16 * (n - 1), -0.017, 0.001, 0.001]],
      (x, s) => (x > 0.33 ? this.c : Math.abs(s - 0.1) < 0.16 && x > -0.36 ? this.c : s < -0.35 ? this.b : this.a), mat(0xffffff, { roughness: 0.28, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.15 }), 64, 140));
    this.add(rod(V(0.455 + 0.16 * (n - 1), -0.017, 0), V(0.52 + 0.16 * (n - 1), -0.017, 0), 0.0025, dark));
    for (const s of [-1, 1]) { const w = slab([[0.12, s * 0.07], [-0.17, s * 0.4 * W], [-0.27, s * 0.41 * W], [-0.29, s * 0.07]], 0.012, gl(), false); w.position.y = -0.012; const e = slab([[-0.3, s * 0.06], [-0.43, s * 0.2], [-0.485, s * 0.2], [-0.45, s * 0.05]], 0.009, gl(), false), r = rod(V(-0.1, -0.018, s * 0.41 * W), V(-0.33, -0.018, s * 0.41 * W), 0.011, ac), fin = slab([[-0.2, 0], [-0.37, 0.17], [-0.45, 0.17], [-0.42, 0]], 0.01, s > 0 ? ac : ac, false); fin.rotation.x = -Math.PI / 2 + s * 0.28; fin.position.set(0, 0.055 * f, s * 0.062); this.add(w, e, r, fin); const it = this.add(mesh(new THREE.BoxGeometry(0.16, 0.06, 0.036), gl(), 0.02, -0.01, s * 0.1 * f)); this.add(mesh(new THREE.BoxGeometry(0.004, 0.05, 0.028), dark, 0.1, -0.01, s * 0.1 * f)); it.rotation.z = 0.03; }
    this.add(mesh(new THREE.CylinderGeometry(0.064, 0.05, 0.08, 32, 1, true).rotateZ(-Math.PI / 2), mat(0x6d665e, { metalness: 1, roughness: 0.35 }), -0.45, 0, 0), mesh(new THREE.CircleGeometry(0.055, 24).rotateY(-Math.PI / 2), hazed(new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.1, 0.35) })), -0.44, 0, 0)); this.jet = fire(0.052, 0.42); this.jet.position.set(-0.48, 0, 0); this.add(this.jet);
    this.add(ball(0.125, mat(0xbfe2ff, { transparent: true, opacity: 0.20, roughness: 0.02, clearcoat: 1, envMapIntensity: 2.2, side: THREE.FrontSide, depthWrite: false }), 0.12, 0.10, 0, 1.45, 1.35, 0.92), ball(0.07, dark, 0.1, 0.045, 0, 1.7, 0.6, 0.95));
    this.anchors = { hat: { p: V(0.1, 0.26, 0), s: 0.7, r: 0 }, eyes: { p: [0.27, 0.035, 0.05], s: 0.045 }, seat: V(0.1, -0.02, 0), tail: V(-0.5, 0, 0), pilot: 'sit', headScale: 0.82 }; this.sound = 'jet'; this.colors = [this.a, this.b, this.c];
  }
  move(dt, vy, dead) { const k = dead ? 0.05 : 0.35 + this.energy * 0.95 + Math.sin(this.t * 70) * 0.06; this.jet.scale.set(k, 0.65 + k * 0.35, 0.65 + k * 0.35); this.body.rotation.x = Math.sin(this.t * 1.5) * 0.09 + this.energy * 0.12; }
}
export const CRAFT = { penguin: Penguin, duck: Duck, paper: Paper, biplane: Biplane, jet: Jet };
