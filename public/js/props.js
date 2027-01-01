// Silly things for the boss fights, built from simple shapes with colour painted on the corners.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from './craft.js';
import { noise, mix, smooth } from './noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), E = new THREE.Euler(), Q = new THREE.Quaternion(), M = new THREE.Matrix4();
// One part: geometry, colour (or a function of position giving a colour), position, scale, rotation.
function part(g, col, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) {
  g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); const at = g.attributes.position, c = [], k = new THREE.Color();
  for (let i = 0; i < at.count; i++) { typeof col === 'function' ? col(at.getX(i), at.getY(i), at.getZ(i), k) : k.set(col); c.push(k.r, k.g, k.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g.applyMatrix4(M.compose(V(...p), Q.setFromEuler(E.set(...r)), V(...s)));
}
const ball = (n = 18) => new THREE.SphereGeometry(1, n, n * 0.7 | 0), join = list => mergeGeometries(list);
const BLACK = 0x0b0b0d, WHITE = 0xf6f2ea, PINK = 0xe79a96;
const hide = (x, y, z, k) => k.set(noise(x * 1.7 + 3, y * 1.7, z * 1.7 + 8) > 0.12 ? 0x17161a : WHITE);

// A chick sitting in its broken shell.
export const chick = () => join([
  part(new THREE.SphereGeometry(1, 28, 12, 0, 6.2832, 1.7, 1.45), (x, y, z, k) => k.set(0xf2e6cf), [0, 0.05, 0], [0.98, 1.2, 0.98]),
  part(ball(22), (x, y, z, k) => k.set(0xffd02e).multiplyScalar(0.9 + noise(x * 9, y * 9, z * 9) * 0.25), [0, 0.02, 0], [0.84, 0.86, 0.84]), part(ball(20), 0xffd734, [0, 0.72, 0], [0.56, 0.52, 0.56]),
  part(new THREE.ConeGeometry(1, 2, 12), 0xf07a1a, [-0.38, 0.68, 0.42], [0.15, 0.16, 0.12], [Math.PI / 2, 0, 0.72]), ...[-1, 1].map(s => part(ball(10), BLACK, [-0.26 + s * 0.20 * 0.75, 0.86, 0.40 + s * 0.20 * 0.55], [0.085, 0.11, 0.085])),
  ...[-1, 1].map(s => part(ball(12), 0xf6bd1e, [s * 0.66, 0.30, s * 0.42 + 0.1], [0.16, 0.34, 0.30], [0.4, 0, s * -0.9]))]);
// A whole cow, about two units long.
export const cow = () => join([
  part(ball(26), hide, [0.08, 0, 0], [0.86, 0.52, 0.50]), part(ball(18), hide, [-0.78, 0.34, 0], [0.30, 0.27, 0.25]), part(ball(16), PINK, [-1.02, 0.24, 0], [0.16, 0.17, 0.22]), part(ball(14), PINK, [0.34, -0.50, 0], [0.24, 0.18, 0.22]),
  ...[[-0.42, 1], [-0.42, -1], [0.56, 1], [0.56, -1]].flatMap(([x, s]) => [part(new THREE.CylinderGeometry(0.1, 0.085, 0.62, 10), WHITE, [x, -0.62, s * 0.25], [1, 1, 1], [s * -0.25, 0, x > 0 ? 0.35 : -0.35]), part(new THREE.CylinderGeometry(0.1, 0.11, 0.13, 10), BLACK, [x + (x > 0 ? 0.13 : -0.13), -0.95, s * 0.33])]),
  ...[-1, 1].flatMap(s => [part(ball(12), WHITE, [-0.92, 0.47, s * 0.15], [0.085, 0.10, 0.085]), part(ball(8), BLACK, [-0.99, 0.48, s * 0.17], [0.04, 0.05, 0.045]), part(new THREE.ConeGeometry(0.05, 0.2, 10), 0xe9dcc0, [-0.72, 0.64, s * 0.14], [1, 1, 1], [s * 0.35, 0, 0]), part(ball(10), 0x17161a, [-0.66, 0.44, s * 0.32], [0.07, 0.07, 0.15]), part(ball(6), 0x7a3b3b, [-1.16, 0.27, s * 0.08], [0.025, 0.035, 0.03])]),
  part(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 6), WHITE, [1.0, -0.02, 0], [1, 1, 1], [0, 0, 0.35]), part(ball(8), 0x17161a, [1.12, -0.38, 0], [0.08, 0.13, 0.08])].map(g => g.scale(0.92, 0.92, 0.92)));
// A round bale, seen from the side it was rolled on.
export const hay = () => { const straw = (x, y, z, k) => { const r = Math.hypot(x, y), a = Math.atan2(y, x), s = Math.abs(z) > 0.49 ? Math.sin(r * 34 + a) * 0.5 + 0.5 : noise(a * 13, z * 5, 2) * 0.5 + 0.5; k.setRGB(mix(0.42, 0.86, s), mix(0.26, 0.62, s), mix(0.07, 0.22, s)).convertSRGBToLinear().multiplyScalar(1.25); };
  return join([part(new THREE.CylinderGeometry(1, 1, 1, 56, 10, true).rotateX(Math.PI / 2), straw, [0, 0, 0], [1, 1, 1.25]), ...[-1, 1].map(s => part(new THREE.RingGeometry(0.001, 1, 56, 26).rotateY(s > 0 ? 0 : Math.PI).translate(0, 0, s * 0.5), straw, [0, 0, 0], [1, 1, 1.25]))]); };
export const duckling = () => join([part(ball(20), 0xffcf24, [0.1, -0.12, 0], [0.82, 0.58, 0.62]), part(ball(12), 0xffcf24, [0.8, 0.12, 0], [0.28, 0.2, 0.24], [0, 0, 0.5]), part(ball(18), 0xffd638, [-0.38, 0.52, 0], [0.46, 0.44, 0.43]), part(ball(12), 0xf5791b, [-0.86, 0.46, 0], [0.24, 0.07, 0.22]), ...[-1, 1].flatMap(s => [part(ball(10), 0xffffff, [-0.62, 0.68, s * 0.24], [0.12, 0.14, 0.12]), part(ball(8), BLACK, [-0.71, 0.69, s * 0.27], [0.06, 0.08, 0.06])])]);
// An angry little face to stick on a piece of fruit. It looks along +z.
export const face = () => join([...[-1, 1].flatMap(s => [part(ball(14), 0xffffff, [s * 0.34, 0.20, 0.86], [0.24, 0.27, 0.13]), part(ball(10), BLACK, [s * 0.27, 0.15, 0.97], [0.10, 0.13, 0.06]), part(new THREE.BoxGeometry(0.52, 0.11, 0.10), BLACK, [s * 0.34, 0.50, 0.93], [1, 1, 1], [0, 0, s * 0.42])]), part(new THREE.TorusGeometry(0.28, 0.06, 8, 20, Math.PI), BLACK, [0, -0.52, 0.88]), ...[-1, 1].map(s => part(ball(8), BLACK, [s * 0.28, -0.52, 0.88], [0.06, 0.06, 0.06]))]);
export const star = () => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.45 : 1, a = i / 10 * 6.2832 + Math.PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return part(new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }), 0xffc61e); };
// What is left of Bertha: a fried egg, floating.
export function friedEgg() { const g = new THREE.Group(), w = new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), p = w.attributes.position; for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = 1 + Math.sin(a * 3 + 1) * 0.13 + Math.sin(a * 5) * 0.08; p.setXYZ(i, Math.cos(a) * r, -0.03, Math.sin(a) * r); } p.setY(0, 0.10); w.computeVertexNormals(); const y = new THREE.Mesh(ball(28), mat(0xffa713, { roughness: 0.15, clearcoat: 1 })); y.scale.set(0.42, 0.26, 0.42); y.position.set(0.08, 0.10, 0.05); g.add(new THREE.Mesh(w, mat(0xfffaf0, { roughness: 0.3, clearcoat: 0.6 })), y); return g; }

// Hats that bosses wear. Base at y = 0, about 0.13 wide, like the ones in the shop.
export function bossHat(kind) {
  const g = new THREE.Group(), m = (geo, mt, y = 0, x = 0, z = 0) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  if (kind === 'helmet') { const k = mat(0x4d5a33, { roughness: 0.75 }); m(new THREE.SphereGeometry(0.092, 32, 16, 0, 6.2832, 0, 1.65), k, -0.012).scale.set(1.12, 1.05, 1.0); m(new THREE.TorusGeometry(0.098, 0.009, 8, 40).rotateX(Math.PI / 2), k, -0.018).scale.x = 1.1; const e = m(new THREE.SphereGeometry(0.03, 20, 14), mat(0xf7efe0, { roughness: 0.4 }), 0.03, 0.02, 0.083); e.scale.set(0.8, 1.05, 0.35); for (const s of [-1, 1]) m(new THREE.CapsuleGeometry(0.006, 0.09, 4, 8), mat(0x5a3b20), -0.06, 0.045, s * 0.082).rotation.z = 0.35; }
  if (kind === 'captain') { const w = mat(0xf7f7f4, { roughness: 0.55 }), n = mat(0x142848, { roughness: 0.6 }), y = mat(0xf0b93a, { metalness: 1, roughness: 0.25 }); m(new THREE.CylinderGeometry(0.072, 0.07, 0.035, 36), n, 0.018); m(new THREE.TorusGeometry(0.0715, 0.005, 8, 40).rotateX(Math.PI / 2), y, 0.035); const t = m(new THREE.SphereGeometry(0.108, 36, 16), w, 0.064, -0.008); t.scale.y = 0.33; const v = m(new THREE.CylinderGeometry(0.085, 0.09, 0.007, 30, 1, false, 0.45, 2.24), mat(0x0c0d10, { roughness: 0.12, clearcoat: 1 }), 0.004, 0.022); v.rotation.z = -0.2; const a = m(new THREE.SphereGeometry(0.02, 16, 12), y, 0.05, 0.088); a.scale.set(0.35, 1, 0.9); }
  return g;
}

// Captain Moo: a cow in a flying saucer. Behaves like the other rides.
export class Saucer {
  constructor() {
    this.group = new THREE.Group(); const b = this.body = new THREE.Group(); this.group.add(b); this.energy = 0; this.t = 0; const A = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = !m.transparent; o.receiveShadow = true; b.add(o); return o; };
    const prof = [[0.001, -0.13], [0.16, -0.13], [0.30, -0.085], [0.50, -0.02], [0.535, 0.0], [0.50, 0.025], [0.34, 0.075], [0.235, 0.105], [0.22, 0.10]].map(p => new THREE.Vector2(...p)); A(new THREE.LatheGeometry(prof, 72), mat(0xc9d2da, { metalness: 1, roughness: 0.2, clearcoat: 0.6, envMapIntensity: 1.3 }));
    A(new THREE.TorusGeometry(0.535, 0.012, 10, 80).rotateX(Math.PI / 2), mat(0x6b7782, { metalness: 1, roughness: 0.35 })); A(new THREE.CylinderGeometry(0.15, 0.10, 0.03, 40), mat(0x3a444e, { metalness: 1, roughness: 0.4 }), 0, -0.145);
    this.lamps = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * 6.2832; return A(new THREE.SphereGeometry(0.024, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.cos(a) * 0.435, 0.052, Math.sin(a) * 0.435); });
    const h = this.head = new THREE.Group(); h.position.set(0, 0.18, 0); h.scale.setScalar(0.2); b.add(h); const H = (r, m, x, y, z, sx, sy, sz) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; h.add(o); return o; }, coat = mat(0xffffff, { roughness: 0.9, vertexColors: true });
    const skull = new THREE.Mesh(part(ball(36), hide, [0, 0, 0], [0.66, 0.74, 0.62]), coat); h.add(skull, new THREE.Mesh(part(ball(24), hide, [-0.15, -0.95, 0], [0.5, 0.55, 0.5]), coat)); this.jaw = H(1, mat(PINK, { roughness: 0.45 }), 0.42, -0.38, 0, 0.42, 0.34, 0.50); const dark = mat(0x6b2f35); for (const s of [-1, 1]) { H(1, dark, 0.80, -0.30, s * 0.17, 0.05, 0.08, 0.06); H(1, mat(0x17161a, { roughness: 0.9 }), -0.12, 0.30, s * 0.78, 0.13, 0.15, 0.32).rotation.x = s * 0.35; const c = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 14), mat(0xe9dcc0, { roughness: 0.4 })); c.position.set(-0.05, 0.82, s * 0.36); c.rotation.x = s * 0.4; h.add(c); }
    const grass = this.grass = new THREE.Group(); grass.position.set(0.72, -0.55, 0.15); h.add(grass); for (let i = 0; i < 5; i++) { const g = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.7, 6), mat(0x58a02c)); g.position.set(0.15, -0.05, i * 0.06 - 0.1); g.rotation.z = -1.1 - i * 0.16; grass.add(g); }
    this.eyeAt = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(0.50, 0.24, s * 0.29); g.rotation.y = Math.PI / 2 - s * 0.35; h.add(g); return g; });
    const glass = A(new THREE.SphereGeometry(0.235, 40, 20, 0, 6.2832, 0, 1.62), new THREE.MeshPhysicalMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.20, roughness: 0.02, clearcoat: 1, envMapIntensity: 1.8, depthWrite: false }), 0, 0.10); glass.scale.y = 1.42; glass.renderOrder = 2;
    const beam = this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.62, 1.7, 40, 1, true).translate(0, -0.98, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vUv; uniform float k, t; void main(){ float s = 0.65 + 0.35 * sin(vUv.y * 42.0 + t * 9.0); gl_FragColor = vec4(vec3(0.35, 1.0, 0.55) * s * k * smoothstep(0.0, 0.7, vUv.y) * 0.26, 1.0); }' })); b.add(beam);
    b.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  }
  flap() { this.energy = 1; }
  pose(dt) { this.t += dt; this.energy = Math.max(0, this.energy - dt * 1.4); this.lamps.forEach((l, i) => l.material.color.setHSL((i % 3) / 3 + 0.02, 0.9, 0.5).multiplyScalar((Math.floor(this.t * 7) + i) % 3 ? 0.35 : 3.2)); this.jaw.position.y = -0.38 - Math.abs(Math.sin(this.t * 4.2)) * 0.09; this.jaw.position.z = Math.sin(this.t * 4.2) * 0.05; this.grass.rotation.z = Math.sin(this.t * 8.4) * 0.14; this.head.rotation.z = Math.sin(this.t * 2.1) * 0.07; this.beam.material.uniforms.t.value = this.t; this.beam.material.uniforms.k.value = 0.35 + smooth(0, 1, this.energy) * 1.2; }
}
// Googly eyes with eyebrows that can look angry or shocked.
export function addEyes(holders, k, scale = 1) { return holders.map((g, i) => { const w = new THREE.Mesh(new THREE.SphereGeometry(k, 24, 16), mat(0xffffff, { roughness: 0.08, clearcoat: 1 })), b = new THREE.Mesh(new THREE.SphereGeometry(k * 0.5, 20, 14), mat(0x08080a, { roughness: 0.1 })); w.scale.z = 0.45; b.scale.z = 0.3; b.position.z = k * 0.4; g.add(w, b); return { g, b, k }; }); }
export function addBrows(eyes) { return eyes.map(({ g, k }, i) => { const b = new THREE.Mesh(new THREE.CapsuleGeometry(k * 0.19, k * 1.5, 4, 10).rotateZ(Math.PI / 2), mat(0x120d0b, { roughness: 0.8 })); b.castShadow = true; g.add(b); return { b, g, k, s: i ? 1 : -1 }; }); }
