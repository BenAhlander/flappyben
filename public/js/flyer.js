// The player's own creation: a ride, its paint and shape, a hat, googly eyes, a trail and a rider.
import * as THREE from 'three';
import { mix } from './noise.js';
import { hazed } from './sky.js';
import { Bird, V } from './bird.js';
import { CRAFT, mat } from './craft.js';
import { Rider } from './rider.js';

export const RIDES = { // name, three starting colours, and what each paint pot covers
  kingfisher: ['Kingfisher', '#1690b8', '#d4771f', '#15161a', ['Back', 'Belly', 'Beak']], toucan: ['Toucan', '#111216', '#f2d24a', '#f08a1c', ['Feathers', 'Bib', 'Beak']],
  flamingo: ['Flamingo', '#f0667e', '#f9a8a4', '#f3dcc4', ['Back', 'Belly', 'Beak']], owl: ['Barn owl', '#b87d3c', '#f0e4cc', '#d9b28c', ['Back', 'Belly', 'Beak']], chicken: ['Chicken', '#f3ecdf', '#e2c9a4', '#d3261f', ['Feathers', 'Belly', 'Comb']],
  penguin: ['Rocket penguin', '#15181f', '#f2f1ea', '#f4a21c', ['Back', 'Belly', 'Feet']], duck: ['Rubber duck', '#ffc91f', '#e8503a', '#f47b1c', ['Rubber', 'Stripe', 'Beak']],
  paper: ['Paper plane', '#ffffff', '#ffffff', '#d8432f', ['Paper', null, 'Tip']], biplane: ['Biplane', '#b3231b', '#f2e6cc', '#1f4f7a', ['Body', 'Trim', 'Tail']], jet: ['Jet', '#dfe5ea', '#8d9aa6', '#e0402c', ['Body', 'Belly', 'Stripes']],
};
export const HATS = { none: 'No hat', party: 'Party hat', top: 'Top hat', crown: 'Crown', propeller: 'Propeller cap', halo: 'Halo' };
export const TRAILS = { none: 'No trail', rainbow: 'Rainbow', bubbles: 'Bubbles', confetti: 'Confetti', smoke: 'Smoke' };
export const fresh = (ride = 'kingfisher') => ({ ride, a: RIDES[ride][1], b: RIDES[ride][2], c: RIDES[ride][3], size: 1, nose: 1, wing: 1, hat: 'none', eyes: false, trail: 'none', rider: false });
const inRange = (v, d, lo, hi) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d), hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
export function tidy(c) { const d = fresh(c && Object.hasOwn(RIDES, c.ride) ? c.ride : 'kingfisher'); if (!c) return d; return { ...d, a: hex(c.a, d.a), b: hex(c.b, d.b), c: hex(c.c, d.c), size: inRange(c.size, 1, 0.8, 1.35), nose: inRange(c.nose, 1, 0.6, 1.8), wing: inRange(c.wing, 1, 0.75, 1.35), hat: Object.hasOwn(HATS, c.hat) ? c.hat : 'none', eyes: !!c.eyes, trail: Object.hasOwn(TRAILS, c.trail) ? c.trail : 'none', rider: !!c.rider }; }

function makeHat(kind) { // base at y = 0, about 0.13 wide
  const g = new THREE.Group(), m = (geo, mt, y = 0, x = 0, z = 0) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); g.add(o); return o; };
  if (kind === 'party') { const n = 60, geo = new THREE.ConeGeometry(0.06, 0.17, 40, n, true), p = geo.attributes.position, col = []; for (let i = 0; i < p.count; i++) { const k = Math.floor((Math.atan2(p.getZ(i), p.getX(i)) / 6.283 * 2 + p.getY(i) * 26 + 40)) % 2, c = new THREE.Color(k ? 0xf4518c : 0xffd23c); col.push(c.r, c.g, c.b); } geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); m(geo, mat(0xffffff, { vertexColors: true, roughness: 0.45 }), 0.075); for (let i = 0; i < 14; i++) { const s = m(new THREE.ConeGeometry(0.004, 0.05, 5), mat(i % 2 ? 0x3cc8e8 : 0xffffff), 0.165); s.rotation.set(Math.sin(i * 2.4) * 1.5, 0, Math.cos(i * 2.4) * 1.5); } }
  if (kind === 'top') { const k = mat(0x17171b, { roughness: 0.5, sheen: 1, sheenColor: new THREE.Color(0x667) }); m(new THREE.CylinderGeometry(0.062, 0.055, 0.12, 32), k, 0.062); m(new THREE.CylinderGeometry(0.096, 0.096, 0.007, 36), k, 0.004); m(new THREE.CylinderGeometry(0.0575, 0.0565, 0.022, 32), mat(0xb3231b), 0.02); }
  if (kind === 'crown') { const k = mat(0xf0b93a, { metalness: 1, roughness: 0.22 }); m(new THREE.CylinderGeometry(0.066, 0.058, 0.04, 32, 1, true), k, 0.02); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, s = m(new THREE.ConeGeometry(0.017, 0.05, 4), k, 0.062, Math.cos(a) * 0.064, Math.sin(a) * 0.064); s.rotation.y = -a; m(new THREE.SphereGeometry(0.0085, 12, 8), mat([0xd81f3a, 0x2a7de0, 0x2fb56a][i % 3], { roughness: 0.05, clearcoat: 1 }), 0.02, Math.cos(a) * 0.064, Math.sin(a) * 0.064); } }
  if (kind === 'propeller') { for (let i = 0; i < 6; i++) { const s = m(new THREE.SphereGeometry(0.064, 8, 12, i / 6 * 6.283, 1.0472, 0, 1.57), mat([0xe8503a, 0xffd23c, 0x2f8fe0][i % 3], { roughness: 0.7 }), 0); s.scale.y = 0.75; } const p = g.userData.spin = new THREE.Group(); p.position.y = 0.072; g.add(p); m(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 8), mat(0xb8bcc2, { metalness: 1 }), 0.058); for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.004, 0.022), mat(0x35c26b)); b.position.x = s * 0.038; b.rotation.x = s * 0.4; p.add(b); } }
  if (kind === 'halo') m(new THREE.TorusGeometry(0.066, 0.008, 12, 48).rotateX(Math.PI / 2), hazed(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.1, 0.9) })), 0.07);
  return g;
}

class Trail {
  constructor(scene) { this.scene = scene; this.kind = 'none'; this.i = 0; this.acc = 0; }
  set(kind) {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; } this.kind = kind; this.p = []; this.h = []; if (kind === 'none') return;
    if (kind === 'rainbow') { const N = this.N = 46, g = new THREE.BufferGeometry(), col = [], idx = [], al = []; for (let b = 0; b < 6; b++) for (let i = 0; i <= N; i++) for (let j = 0; j < 2; j++) { const c = new THREE.Color([0xe5352b, 0xf58a1f, 0xfbd52b, 0x3fb54a, 0x2c7fe0, 0x8a4bd0][b]).multiplyScalar(1.3); col.push(c.r, c.g, c.b, (1 - i / N) * 0.85); } for (let b = 0; b < 6; b++) for (let i = 0; i < N; i++) { const a = (b * (N + 1) + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * (N + 1) * 6), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); this.mesh = new THREE.Mesh(g, hazed(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }))); }
    else { const n = 70, geo = kind === 'confetti' ? new THREE.PlaneGeometry(1, 0.6) : new THREE.SphereGeometry(0.5, 14, 10), m = kind === 'bubbles' ? mat(0xe6f6ff, { transparent: true, opacity: 0.34, roughness: 0.02, iridescence: 1, iridescenceIOR: 1.4, clearcoat: 1, envMapIntensity: 2.2, side: THREE.FrontSide, depthWrite: false }) : kind === 'smoke' ? mat(0xf2efe9, { transparent: true, opacity: 0.3, roughness: 1, depthWrite: false, side: THREE.FrontSide }) : mat(0xffffff, { roughness: 0.5 }); this.mesh = new THREE.InstancedMesh(geo, m, n); const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < n; i++) { this.mesh.setMatrixAt(i, z); this.mesh.setColorAt(i, kind === 'confetti' ? new THREE.Color([0xf4518c, 0xffd23c, 0x3cc8e8, 0x6fd15a, 0xa06be8][i % 5]) : new THREE.Color(1, 1, 1)); } }
    this.mesh.frustumCulled = false; this.scene.add(this.mesh);
  }
  update(dt, at, on) {
    if (!this.mesh) return; const k = this.kind;
    if (k === 'rainbow') { if (on) { if (!this.h.length || at.x - this.h[0].x > 0.055 || at.x < this.h[0].x) { if (this.h.length && Math.abs(at.y - this.h[0].y) > 2) this.h.length = 0; this.h.unshift(at.clone()); } if (this.h.length > this.N + 1) this.h.length = this.N + 1; } else if (this.h.length) this.h.pop(); const p = this.mesh.geometry.attributes.position; for (let b = 0; b < 6; b++) for (let i = 0; i <= this.N; i++) { const q = i === 0 && on ? at : this.h[Math.min(i, this.h.length - 1)] || at, w = Math.sin(i * 0.4 - shTime(dt, this) * 5) * 0.012 * Math.min(1, i / 6); for (let j = 0; j < 2; j++) p.setXYZ((b * (this.N + 1) + i) * 2 + j, q.x, q.y + 0.075 - (b + j) * 0.025 + w, q.z - 0.02); } p.needsUpdate = true; return; }
    this.acc += dt * (on ? (k === 'smoke' ? 26 : k === 'confetti' ? 30 : 15) : 0); const R = Math.random, n = this.mesh.count; while (this.acc > 1) { this.acc--; this.p[this.i = (this.i + 1) % n] = { p: at.clone().add(V(0, (R() - 0.5) * 0.1, (R() - 0.5) * 0.14)), v: V(0.6 + R() * 0.5, (R() - 0.5) * 0.6, (R() - 0.5) * 0.5), s: k === 'bubbles' ? 0.03 + R() * 0.07 : k === 'smoke' ? 0.07 : 0.035 + R() * 0.02, t: 0, r: R() * 6 }; }
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = V(); for (let i = 0; i < n; i++) { const o = this.p[i]; if (!o) continue; o.t += dt; const life = k === 'smoke' ? 1.5 : 2.2, a = o.t / life; if (a >= 1) { s.set(0, 0, 0); this.p[i] = null; } else { o.v.multiplyScalar(Math.exp(-dt * 1.8)); o.v.y += dt * (k === 'confetti' ? -1.3 : 0.45); o.p.addScaledVector(o.v, dt); const z = k === 'smoke' ? o.s * (1 + a * 2.6) * (1 - a ** 3) : o.s * Math.min(1, o.t * 8) * (a > 0.94 ? 0 : 1); s.setScalar(z); } M.compose(o.p, q.setFromEuler(e.set(o.r + o.t * 5, o.r, k === 'confetti' ? o.t * 7 : 0)), s); this.mesh.setMatrixAt(i, M); } this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const shTime = (dt, o) => (o.tt = (o.tt || 0) + dt / 282);

export class Flyer {
  constructor(scene, cfg, face) { this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.trail = new Trail(scene); this.build(cfg, face); }
  get energy() { return this.ride.energy; }
  flap() { this.ride.flap(); }
  clear(o) { o.traverse(k => { if (k.isMesh || k.isLineSegments) { k.geometry.dispose(); k.material.dispose(); k.dispose?.(); } }); o.removeFromParent(); }
  build(cfg, face) {
    if (this.ride) this.clear(this.ride.group); if (this.rider) { this.clear(this.rider.group); this.rider.tex.dispose(); this.rider = null; }
    this.cfg = cfg; this.face = face; const r = this.ride = CRAFT[cfg.ride] ? new CRAFT[cfg.ride](cfg) : new Bird(cfg.ride, cfg), A = r.anchors, feathered = !CRAFT[cfg.ride]; this.group.add(r.group); this.sound = r.sound || 'bird'; this.feathered = feathered;
    this.colors = feathered ? [r.col.back, r.col.belly, r.shade.CYAN] : r.colors;
    if (cfg.rider || (A.pilot && face)) { const d = this.rider = new Rider(face, cfg.ride === 'biplane' || cfg.ride === 'paper' ? 0x7a4a26 : 0x2f6f5c, !!A.pilot && cfg.ride !== 'paper'); d.seat = A.seat; d.group.position.copy(A.seat); d.size = cfg.ride === 'flamingo' ? 0.92 : 1; d.group.scale.setScalar(d.size); d.hs = A.headScale || 1; r.body.add(d.group); if (d.hs !== 1) d.turn.scale.setScalar(d.hs); }
    this.spin = null; if (cfg.hat !== 'none') { const h = makeHat(cfg.hat); h.traverse(o => { if (o.isMesh) o.castShadow = true; }); this.spin = h.userData.spin; if (A.pilot && this.rider) this.rider.hat.add(h); else { h.position.copy(A.hat.p); h.scale.setScalar(A.hat.s); h.rotation.z = A.hat.r; (r.sq || r.body).add(h); } }
    this.eyes = []; if (cfg.eyes) for (const s of [-1, 1]) { const { p, s: k } = A.eyes, g = new THREE.Group(); g.position.set(p[0], p[1], s * p[2]); g.rotation.y = s > 0 ? 0.35 : Math.PI - 0.35; const w = new THREE.Mesh(new THREE.SphereGeometry(k, 24, 16), mat(0xffffff, { roughness: 0.08, clearcoat: 1 })), b = new THREE.Mesh(new THREE.SphereGeometry(k * 0.52, 20, 14), mat(0x08080a, { roughness: 0.1 })); w.scale.z = 0.42; b.scale.z = 0.3; b.position.z = k * 0.36; g.add(w, b); (r.sq || r.body).add(g); this.eyes.push({ b, k, x: 0, y: -1, vx: 0, vy: 0 }); }
    if (this.trail.kind !== cfg.trail) this.trail.set(cfg.trail); this.pv = 0; this.t = 0; this.tail = V();
  }
  pose(dt, vy, dead, hold) {
    this.t += dt; this.ride.pose(dt, vy, dead, hold); if (this.spin) this.spin.rotation.y += dt * (9 + this.energy * 40);
    const a = (vy - this.pv) * 0.35; this.pv = vy; for (const e of this.eyes) { e.vy += -a * 9 - 14 * dt; e.vx += (Math.sin(this.t * 9) * 5 - a * 5) * dt * 6; e.x += e.vx * dt * 4; e.y += e.vy * dt * 4; const r = Math.hypot(e.x, e.y); if (r > 1) { e.x /= r; e.y /= r; e.vx *= -0.35; e.vy *= -0.35; } e.b.position.x = e.x * e.k * 0.44; e.b.position.y = e.y * e.k * 0.44; }
    this.rider?.pose(dt, vy); this.group.updateMatrixWorld(); this.tail.copy(this.ride.anchors.tail); this.ride.body.localToWorld(this.tail); this.trail.update(dt, this.tail, !dead && this.group.visible);
  }
  eject(vx) { this.rider?.eject(this.scene, vx); }
  reset() { const d = this.rider; if (d?.free) { d.free = null; d.chute.visible = false; this.ride.body.add(d.group); d.group.position.copy(d.seat); d.group.rotation.set(0, 0, 0); d.group.scale.setScalar(d.size); } }
}
