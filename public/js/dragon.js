// Lord Heartburn: a round dragon with tiny wings and far too much hot sauce. Nose along +x, about 1.3 units long.
import * as THREE from 'three';
import { mat } from './craft.js';
import { hazed } from './sky.js';
import { noise, mix, smooth } from './noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Dragon {
  constructor() {
    this.group = new THREE.Group(); const b = this.body = new THREE.Group(); this.group.add(b); this.energy = 0; this.t = 0; this.mats = []; const M = (c, o) => { const m = mat(c, o); this.mats.push([m, m.color.clone()]); return m; };
    const add = (p, g, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); p.add(o); return o; }, ball = (n = 28) => new THREE.SphereGeometry(1, n, n * 0.7 | 0);
    // scales: overlapping rows that catch the light
    const hide = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 }); this.mats.push([hide, hide.color.clone()]);
    hazed(hide, { vertex: 'attribute vec2 skin; varying vec2 vS;', vbody: 'vS = skin;', frag: 'varying vec2 vS; float gS;', color: 'vec2 q = vS * vec2(34.0, 9.0); q.y += 0.5 * mod(floor(q.x), 2.0); vec2 f = fract(q) - vec2(0.0, 0.5); gS = smoothstep(0.55, 0.15, length(vec2(f.x * 0.55, f.y))); diffuseColor.rgb *= 0.45 + 0.75 * gS;', normal: 'roughnessFactor = mix(0.75, 0.3, gS);' });
    const red = new THREE.Color(0xc62a1c), dark = new THREE.Color(0x6e1020), belly = new THREE.Color(0xf0c070), sweep = (pts, rad, na = 36, n = 90) => {
      const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), pos = [], col = [], sk = [], ix = [], k = new THREE.Color(), rc = new THREE.CatmullRomCurve3(rad.map((r, i) => V(i, r, 0)));
      for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPoint(t), d = c.getTangent(t), r = Math.max(0.003, rc.getPoint(t).y), nx = -d.y, ny = d.x; for (let j = 0; j <= na; j++) { const a = j / na * 6.2832, u = Math.sin(a), w = Math.cos(a); pos.push(p.x + nx * u * r, p.y + ny * u * r, p.z + w * r); const under = smooth(-0.35, -0.62, u); k.copy(red).lerp(dark, smooth(0.2, 1, u) * 0.6 + noise(t * 30, a * 2, 3) * 0.15).lerp(belly, under); col.push(k.r, k.g, k.b); sk.push(t, j / na * 2); } }
      for (let i = 0; i < n; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, e = a + na + 1; ix.push(a, e, a + 1, a + 1, e, e + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('skin', new THREE.Float32BufferAttribute(sk, 2)); g.setIndex(ix); g.computeVertexNormals(); return [g, c, rc];
    };
    const [torso, path, rad] = sweep([[-0.86, 0.20, 0], [-0.66, 0.02, 0], [-0.40, -0.06, 0], [-0.12, -0.04, 0], [0.10, 0.02, 0], [0.24, 0.16, 0], [0.34, 0.30, 0]], [0.008, 0.045, 0.115, 0.205, 0.185, 0.105, 0.085]); hide.side = THREE.DoubleSide; add(b, torso, hide);
    const spike = M(0xf0b24a, { roughness: 0.45 }); for (let i = 0; i < 15; i++) { const t = 0.05 + i / 15 * 0.9, p = path.getPoint(t), d = path.getTangent(t), r = rad.getPoint(t).y, s = add(b, new THREE.ConeGeometry(0.026, 0.085, 4), spike, p.x - d.y * (r + 0.025), p.y + d.x * (r + 0.025), 0, 1, 0.7 + Math.sin(t * 3.1) * 0.7, 0.5); s.rotation.z = Math.atan2(d.y, d.x) + 0.35; }
    const tip = add(b, new THREE.ConeGeometry(0.06, 0.13, 4), spike, -0.90, 0.25, 0, 1, 1, 0.35); tip.rotation.z = 0.75;
    // wings much too small for the job
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.05, 0.20); sh.lineTo(-0.04, 0.37); sh.quadraticCurveTo(-0.10, 0.25, -0.17, 0.28); sh.quadraticCurveTo(-0.16, 0.16, -0.24, 0.13); sh.quadraticCurveTo(-0.16, 0.06, -0.15, -0.01); sh.closePath(); const skinM = M(0xe8863a, { roughness: 0.6, side: THREE.DoubleSide, emissive: 0x5a1606, emissiveIntensity: 0.5 }), bone = M(0x7a1420, { roughness: 0.5 });
    this.wings = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(-0.05, 0.11, s * 0.13); const w = new THREE.Group(); w.rotation.x = s * 1.1; p.add(w); add(w, new THREE.ShapeGeometry(sh, 8), skinM); for (const [x, y] of [[0.05, 0.20], [-0.04, 0.37], [-0.17, 0.28], [-0.24, 0.13]]) { const l = Math.hypot(x, y), o = add(w, new THREE.CapsuleGeometry(0.009, l, 4, 8), bone, x / 2, y / 2, 0); o.rotation.z = -Math.atan2(x, y); } b.add(p); return [s, p]; });
    // stubby limbs, one of them holding the sauce
    const limb = M(0xb02318, { roughness: 0.5 }), claw = M(0xf6ead0, { roughness: 0.3 }); for (const s of [-1, 1]) { add(b, ball(), limb, -0.22, -0.20, s * 0.13, 0.085, 0.075, 0.06); add(b, ball(18), limb, -0.17, -0.27, s * 0.14, 0.075, 0.035, 0.05); for (let k = -1; k < 2; k++) add(b, new THREE.ConeGeometry(0.011, 0.04, 8).rotateZ(-1.57), claw, -0.095, -0.275, s * 0.14 + k * 0.026); const a = add(b, new THREE.CapsuleGeometry(0.028, 0.10, 6, 12), limb, 0.17, -0.03, s * 0.15); a.rotation.z = -1.1; }
    const sauce = new THREE.Group(); sauce.position.set(0.27, 0.0, 0.17); sauce.rotation.z = -0.3; b.add(sauce); add(sauce, new THREE.LatheGeometry([[0.001, -0.07], [0.036, -0.07], [0.036, 0.03], [0.014, 0.06], [0.013, 0.085]].map(p => new THREE.Vector2(...p)), 28), M(0xd81e0c, { roughness: 0.08, clearcoat: 1, emissive: 0x500600 })); add(sauce, new THREE.CylinderGeometry(0.018, 0.018, 0.032, 18), M(0x2f9e3c, { roughness: 0.4 }), 0, 0.098); add(sauce, new THREE.CylinderGeometry(0.0368, 0.0368, 0.05, 28, 1, true), M(0xfff3d6, { roughness: 0.7 }), 0, -0.022); add(sauce, new THREE.SphereGeometry(0.014, 14, 10), M(0xe8320f), 0, -0.022, 0.032, 0.8, 1.2, 0.4);
    // head
    const h = this.head = new THREE.Group(); h.position.set(0.38, 0.36, 0); b.add(h); const hm = M(0xc62a1c, { roughness: 0.4, clearcoat: 0.35 }), pale = M(0xf0c070, { roughness: 0.5 }), black = M(0x120808); add(h, ball(36), hm, 0, 0.02, 0, 0.145, 0.125, 0.125); add(h, ball(36), hm, 0.16, -0.01, 0, 0.145, 0.066, 0.094); for (const s of [-1, 1]) { add(h, ball(16), hm, 0.265, 0.035, s * 0.045, 0.034, 0.03, 0.028); add(h, ball(10), black, 0.293, 0.045, s * 0.048, 0.01, 0.013, 0.011); const n = new THREE.CatmullRomCurve3([V(0, 0, 0), V(-0.06, 0.08, s * 0.02), V(-0.16, 0.11, s * 0.05), V(-0.22, 0.17, s * 0.06)]), g = new THREE.TubeGeometry(n, 20, 0.027, 12); const p = g.attributes.position; for (let i = 0; i <= 20; i++) { const q = n.getPointAt(i / 20), f = 1 - i / 20 * 0.92; for (let j = 0; j <= 12; j++) { const k = i * 13 + j; p.setXYZ(k, q.x + (p.getX(k) - q.x) * f, q.y + (p.getY(k) - q.y) * f, q.z + (p.getZ(k) - q.z) * f); } } g.computeVertexNormals(); add(h, g, claw, -0.05, 0.10, s * 0.06); const ear = add(h, new THREE.ConeGeometry(0.045, 0.14, 4), skinM, -0.10, 0.03, s * 0.13, 1, 1, 0.35); ear.rotation.set(s * 1.0, 0, 0.9); }
    const teeth = (p, y, up, n) => { for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const c = add(p, new THREE.ConeGeometry(0.0125, 0.042, 8), claw, 0.10 + i * 0.055, y, s * (0.078 - i * i * 0.006)); if (!up) c.rotation.x = Math.PI; } }; teeth(h, -0.066, false, 4);
    const jaw = this.jaw = new THREE.Group(); jaw.position.set(0.03, -0.045, 0); h.add(jaw); add(jaw, ball(30), hm, 0.11, -0.035, 0, 0.145, 0.038, 0.082); add(jaw, ball(24), pale, 0.10, -0.05, 0, 0.135, 0.034, 0.072); add(jaw, ball(20), M(0xf08a92, { roughness: 0.25 }), 0.12, -0.006, 0, 0.10, 0.014, 0.045); teeth(jaw, 0.005, true, 3); const snag = add(jaw, new THREE.ConeGeometry(0.018, 0.075, 8), claw, 0.215, 0.025, 0.055); snag.rotation.z = -0.25;
    this.glow = new THREE.Mesh(ball(20), new THREE.MeshBasicMaterial({ color: 0x000000 })); this.glow.position.set(0.10, -0.045, 0); this.glow.scale.set(0.10, 0.032, 0.06); h.add(this.glow);
    this.eyeAt = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(0.075, 0.115, s * 0.068); g.rotation.y = s > 0 ? 0.75 : Math.PI - 0.75; h.add(g); return g; });
    b.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
  }
  flap() { this.energy = 1; }
  // 0 is healthy, 1 is burnt to a crisp
  char(k) { if (k === this.soot) return; this.soot = k; for (const [m, c] of this.mats) m.color.copy(c).multiplyScalar(1 - k * 0.94); }
  pose(dt) {
    this.t += dt; this.energy = Math.max(0, this.energy - dt * 1.7); const t = this.t, e = smooth(0, 0.7, this.energy); for (const [s, p] of this.wings) p.rotation.x = s * (Math.sin(t * 24) * 0.75 - 0.1); // flapping for dear life
    this.body.position.y = Math.sin(t * 24) * 0.008; this.body.rotation.z = Math.sin(t * 2.1) * 0.05; this.jaw.rotation.z = -0.10 - e * 0.62 - Math.abs(Math.sin(t * 3)) * 0.05; this.head.rotation.z = e * 0.16 + Math.sin(t * 2.6) * 0.07; this.glow.material.color.setRGB(0.5 + e * 9, 0.12 + e * 3.4, 0.02 + e * 0.5).multiplyScalar(1 - (this.soot || 0));
  }
}

// Fireballs: a boiling core with a tail streaming behind (+x).
export function fireGeometry() { const g = new THREE.SphereGeometry(1, 40, 30), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (x > 0) { const k = 1 - x * x * 0.45; p.setXYZ(i, x * 2.7, p.getY(i) * k, p.getZ(i) * k); } } g.computeVertexNormals(); return g; }
export const fireMaterial = time => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uTime: time }, vertexShader: 'varying vec3 vP, vN, vE; void main(){ vP = position; mat4 m = modelViewMatrix * instanceMatrix; vec4 p = m * vec4(position, 1.0); vN = normalize(mat3(m) * normal); vE = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec3 vP, vN, vE; uniform float uTime;
    float h(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
    void main(){ vec3 q = vec3(vP.x * 1.1 - uTime * 7.0, vP.yz * 2.2); float f = n(q) * 0.6 + n(q * 2.3 + 4.0) * 0.3 + n(q * 5.1) * 0.15, nv = abs(dot(vN, vE)), tail = smoothstep(0.1, 2.7, vP.x), k = nv * 1.15 + f * 0.9 - 0.42 - tail * 1.15;
      vec3 c = mix(vec3(0.9, 0.06, 0.01), vec3(1.55, 0.34, 0.03), smoothstep(0.0, 0.5, k)); c = mix(c, vec3(2.1, 1.15, 0.26), smoothstep(0.55, 1.15, k)); gl_FragColor = vec4(c, smoothstep(-0.05, 0.22, k)); }`,
});
