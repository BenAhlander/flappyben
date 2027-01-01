// Powerups: a pocket watch that slows time, a bubble shield that takes one crash, and a potion that makes you tiny.
// Each floats between two pillars inside a bubble and starts as soon as you touch it.
import * as THREE from 'three';
import { mat } from './craft.js';
import { hazed } from './sky.js';
import { noise } from './noise.js';

export const KINDS = { slow: ['Slow time', 4, '#8fd8ff'], shield: ['Bubble shield', 0, '#ffd9f2'], tiny: ['Tiny', 6, '#b6f09c'] };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random;
const film = tint => hazed(new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, roughness: 0.03, envMapIntensity: 1.5, depthWrite: false }), { uniforms: { uTint: { value: new THREE.Color(tint) } }, frag: 'uniform vec3 uTint;', normal: '{ float nv = abs(dot(normalize(normal), normalize(vViewPosition))); float rim = pow(max(1.0 - nv, 0.0), 1.7); diffuseColor.rgb = mix(uTint, 0.62 + 0.38 * cos(6.283 * (nv * 2.1 + vec3(0.0, 0.33, 0.67))), 0.4); diffuseColor.a = 0.16 + 0.84 * rim; totalEmissiveRadiance += uTint * rim * 0.55; }' });

function watch() {
  const g = new THREE.Group(), gold = mat(0xf0b440, { metalness: 1, roughness: 0.2, clearcoat: 0.5 }), add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; }, ink = mat(0x17181c);
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 48).rotateX(Math.PI / 2), gold, 0, -0.03); add(new THREE.CylinderGeometry(0.17, 0.17, 0.075, 48).rotateX(Math.PI / 2), mat(0xfbf7ec, { roughness: 0.3 }), 0, -0.03); add(new THREE.TorusGeometry(0.05, 0.014, 10, 28), gold, 0, 0.23); add(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 14), gold, 0, 0.18);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, t = add(new THREE.BoxGeometry(0.010, i % 3 ? 0.02 : 0.036, 0.004), ink, Math.sin(a) * 0.14, -0.03 + Math.cos(a) * 0.14, 0.039); t.rotation.z = -a; }
  const hand = (l, w) => { const o = add(new THREE.BoxGeometry(w, l, 0.005).translate(0, l / 2 - 0.01, 0), ink, 0, -0.03, 0.043); return o; }; g.userData.hands = [hand(0.12, 0.012), hand(0.08, 0.017)]; return g;
}
function shield() { const g = new THREE.Group(), s = new THREE.Shape(); s.moveTo(0, 0.22); s.quadraticCurveTo(0.1, 0.17, 0.19, 0.17); s.quadraticCurveTo(0.2, -0.1, 0, -0.23); s.quadraticCurveTo(-0.2, -0.1, -0.19, 0.17); s.quadraticCurveTo(-0.1, 0.17, 0, 0.22); const geo = d => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 20 }).translate(0, 0, -d / 2), a = new THREE.Mesh(geo(0.04), mat(0xdfe6ec, { metalness: 1, roughness: 0.22 })), b = new THREE.Mesh(geo(0.055), mat(0xe3468f, { roughness: 0.28, clearcoat: 1 })); b.scale.set(0.78, 0.78, 1); g.add(a, b); return g; }
function potion() { const g = new THREE.Group(), prof = [[0.001, -0.2], [0.12, -0.2], [0.155, -0.15], [0.15, -0.05], [0.06, 0.07], [0.055, 0.15], [0.072, 0.165]].map(p => new THREE.Vector2(...p)), b = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), new THREE.MeshPhysicalMaterial({ color: 0xe9fff0, transparent: true, opacity: 0.35, roughness: 0.03, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false })); b.renderOrder = 1; const l = new THREE.Mesh(new THREE.LatheGeometry([[0.001, -0.185], [0.11, -0.185], [0.14, -0.145], [0.137, -0.055], [0.10, -0.005], [0.001, -0.005]].map(p => new THREE.Vector2(...p)), 40), mat(0x58d436, { roughness: 0.15, emissive: 0x2f9a16, emissiveIntensity: 0.7 })), c = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.05, 0.07, 20), mat(0xa9743f, { roughness: 0.9 })); c.position.y = 0.19; g.add(l, c, b); return g; }

export class Powers {
  constructor(scene, snd) {
    Object.assign(this, { scene, snd, items: [], t: 0, left: {}, shield: false, inv: 0, bag: [] });
    const orb = new THREE.SphereGeometry(0.46, 36, 24), make = { slow: watch, shield, tiny: potion }; this.pool = {}; for (const k in KINDS) this.pool[k] = [0, 1].map(() => { const g = new THREE.Group(), i = make[k](); i.scale.setScalar(1.35); i.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = true; }); const b = new THREE.Mesh(orb, this['film_' + k] ||= film(KINDS[k][2])); b.renderOrder = 2; g.add(i, b); g.userData = { i, b }; g.visible = false; scene.add(g); return g; });
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 28), film('#ffd9f2')); this.bubble.renderOrder = 3; this.bubble.visible = false; scene.add(this.bubble);
    // sparks for pickups and perfect passes, and fireflies after dark
    const dot = (n, size) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { s: { value: size }, h: { value: 800 } }, vertexShader: 'attribute vec4 tone; varying vec4 vT; uniform float s, h; void main(){ vT = tone; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = s * h / -p.z; }', fragmentShader: 'varying vec4 vT; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vT.rgb * vT.a * (exp(-d * d * 5.0) - 0.0067) * 2.2, 1.0); }' }), p = new THREE.Points(g, m); p.frustumCulled = false; scene.add(p); return p; };
    this.sp = dot(90, 0.20); this.sparks = []; this.si = 0; this.fly = dot(46, 0.15); this.flies = Array.from({ length: 46 }, () => ({ x: R() * 24, y: 0.5 + R() * 6, z: -3 + R() * 4.5, a: R() * 9, s: 0.4 + R() }));
  }
  reset() { this.items.length = 0; this.left = {}; this.shield = false; this.inv = 0; this.bag = []; for (const k in this.pool) this.pool[k].forEach(g => { g.visible = false; g.userData.used = false; }); this.bubble.visible = false; this.sparks.length = 0; this.hud(); }
  get slow() { return this.left.slow > 0; }
  get tiny() { return this.left.tiny > 0; }
  // Every kind once, in a random order, before any of them comes round again.
  add(x, y) { if (!this.bag.length) this.bag = Object.keys(KINDS).sort(() => R() - 0.5); const kind = this.bag.pop(), g = this.pool[kind].find(g => !g.userData.used); if (!g) return; g.userData.used = true; this.items.push({ kind, x, y, g, a: R() * 6 }); }
  free(it) { it.g.visible = it.g.userData.used = false; this.items.splice(this.items.indexOf(it), 1); }
  burst(x, y, n, col, v = 3) { const c = new THREE.Color(col); for (let i = 0; i < n; i++) { const a = R() * 6.283, q = v * (0.4 + R() * 0.8); this.sparks[this.si = (this.si + 1) % 90] = { p: V(x, y, (this.z || 0) + 0.1), v: V(Math.cos(a) * q + 2.5, Math.sin(a) * q, (R() - 0.5) * 2), t: 0, l: 0.5 + R() * 0.5, c }; } }
  // Fixed step. Times run on the real clock, so slow motion doesn't stretch itself. Returns what was just picked up.
  tick(dt, real, x, y) {
    let got = null; for (const it of [...this.items]) { if (it.x < x - 14) { this.free(it); continue; } if (Math.hypot(it.x - x - 0.2, it.y - y) < 0.78) { got = it.kind; this.burst(it.x, it.y, 26, KINDS[got][2]); this.free(it); this.snd.power(got); if (got === 'shield') this.shield = true; else this.left[got] = KINDS[got][1]; this.hud(); } }
    for (const k in this.left) if (this.left[k] > 0) { this.left[k] -= real; if (this.left[k] <= 0) { this.left[k] = 0; if (k === 'tiny') this.snd.power('grow'); this.hud(); } } this.inv = Math.max(0, this.inv - dt); return got;
  }
  // A crash the shield can take. True means the run goes on.
  save(x, y) { if (!this.shield) return this.inv > 0; this.shield = false; this.inv = 1.3; this.snd.power('burst'); this.burst(x, y, 40, '#ffe3f6', 4.5); this.hud(); return true; }
  draw(dt, x, y, night, h) {
    this.t += dt; const t = this.t; for (const it of this.items) { const { i, b } = it.g.userData; it.g.visible = true; it.g.position.set(it.x, it.y + Math.sin(t * 2.2 + it.a) * 0.09, 0); i.rotation.set(0.1, Math.sin(t * 1.6 + it.a) * 0.7, Math.sin(t * 2.3) * 0.1); b.scale.setScalar(1 + Math.sin(t * 3 + it.a) * 0.03); if (i.userData.hands) i.userData.hands.forEach((q, n) => { q.rotation.z = -t * (n ? 0.5 : 5); }); }
    this.bubble.visible = this.shield; if (this.shield) { this.bubble.position.set(x + 0.05, y, this.z || 0); const w = Math.sin(t * 7) * 0.04; this.bubble.scale.set(1.12 + w, 1 - w, 1); }
    const g = this.sp.geometry.attributes; for (let i = 0; i < 90; i++) { const q = this.sparks[i]; if (!q || q.t > q.l) { g.tone.setW(i, 0); continue; } q.t += dt; q.v.multiplyScalar(Math.exp(-dt * 2.4)); q.v.y -= dt * 2; q.p.addScaledVector(q.v, dt); g.position.setXYZ(i, q.p.x, q.p.y, q.p.z); g.tone.setXYZW(i, q.c.r * 2, q.c.g * 2, q.c.b * 2, Math.max(0, 1 - q.t / q.l) ** 1.5); } g.position.needsUpdate = g.tone.needsUpdate = true; this.sp.visible = this.sparks.length > 0; this.sp.material.uniforms.h.value = this.fly.material.uniforms.h.value = h;
    const f = this.fly.geometry.attributes; this.fly.visible = night > 0.4; if (this.fly.visible) { this.flies.forEach((q, i) => { let X = q.x + Math.sin(t * 0.5 * q.s + q.a) * 0.8; X = x - 9 + ((X - x + 9) % 24 + 24) % 24; f.position.setXYZ(i, X, q.y + Math.sin(t * 0.8 * q.s + q.a * 2) * 0.5, q.z); const e = Math.max(0, noise(t * 0.7 * q.s, i * 3.7, 1) * 2.2 + 0.25) * (night - 0.4) * 1.3; f.tone.setXYZW(i, 0.95, 1.1, 0.28, Math.min(1.3, e)); }); f.position.needsUpdate = f.tone.needsUpdate = true; }
    for (const el of document.querySelectorAll('#power i')) { const k = el.dataset.k; if (KINDS[k][1]) el.style.width = this.left[k] / KINDS[k][1] * 100 + '%'; }
  }
  hud() { const on = Object.keys(KINDS).filter(k => (k === 'shield' ? this.shield : this.left[k] > 0)); document.getElementById('power').replaceChildren(...on.map(k => { const d = document.createElement('div'), b = document.createElement('b'), i = document.createElement('i'); b.textContent = KINDS[k][0]; i.dataset.k = k; i.style.background = KINDS[k][2]; d.append(i, b); return d; })); }
  warm(on) { for (const k in this.pool) this.pool[k][0].visible = on; this.bubble.visible = on; }
}
