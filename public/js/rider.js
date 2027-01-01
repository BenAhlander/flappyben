// The little human: rides birds, sits in cockpits, wears your selfie.
import * as THREE from 'three';
import { mix, smooth } from './noise.js';
import { hazed } from './sky.js';
import { V } from './bird.js';
import { mat } from './craft.js';

// Cartoon stand-in when there is no photo.
function cartoon() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#d99a6c'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(225,95,80,.35)'; for (const x of [62, 194]) { g.beginPath(); g.ellipse(x, 158, 24, 18, 0, 0, 7); g.fill(); }
  for (const x of [88, 168]) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, 112, 24, 28, 0, 0, 7); g.fill(); g.fillStyle = '#2a1c14'; g.beginPath(); g.ellipse(x + 3, 115, 12, 15, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 8, 108, 4.5, 0, 7); g.fill(); }
  g.strokeStyle = '#4a2c1a'; g.lineWidth = 9; g.lineCap = 'round'; for (const [a, b, d, e] of [[62, 78, 106, 72], [150, 72, 194, 78]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(d, e); g.stroke(); }
  g.fillStyle = '#c98658'; g.beginPath(); g.ellipse(128, 146, 13, 11, 0, 0, 7); g.fill(); g.fillStyle = '#6b1f1c'; g.beginPath(); g.arc(128, 172, 34, 0, Math.PI); g.fill(); g.fillStyle = '#fff'; g.fillRect(100, 172, 56, 9); return { canvas: c, skin: '#d99a6c' };
}
// Blend the photo into its own skin tone toward the edge, so the face melts into the head under the cap.
function blend(img) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, N, N);
  const px = [], d = g.getImageData(0, 0, N, N).data; for (const [cx, cy] of [[76, 150], [180, 150], [128, 66], [96, 172], [160, 172]]) for (let y = -7; y < 8; y += 2) for (let x = -7; x < 8; x += 2) { const i = ((cy + y) * N + cx + x) * 4; px.push([d[i], d[i + 1], d[i + 2]]); }
  px.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]); const mid = px.slice(px.length * 0.35 | 0, px.length * 0.75 | 0), avg = [0, 1, 2].map(k => mid.reduce((s, p) => s + p[k], 0) / mid.length | 0), skin = `rgb(${avg})`;
  const f = document.createElement('canvas'); f.width = f.height = N; const h = f.getContext('2d'); h.translate(128, 128); h.scale(0.86, 1.04); const gr = h.createRadialGradient(0, 0, 84, 0, 0, 122); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); h.fillStyle = gr; h.fillRect(-200, -200, 400, 400); h.setTransform(1, 0, 0, 1, 0, 0); h.globalCompositeOperation = 'source-in'; h.drawImage(c, 0, 0);
  g.fillStyle = skin; g.fillRect(0, 0, N, N); g.drawImage(f, 0, 0); return { canvas: c, skin };
}

export class Rider {
  constructor(img, jacket, seated) {
    const { canvas, skin } = img ? blend(img) : cartoon(), tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; this.tex = tex;
    const g = this.group = new THREE.Group(); this.turn = new THREE.Group(); this.turn.rotation.y = Math.PI / 2; g.add(this.turn); // built facing +z, sits facing the nose
    const leather = mat(0x5a3319, { roughness: 0.62, clearcoat: 0.15 }), fleece = mat(0xe9dcc3, { roughness: 1 }), coat = mat(jacket, { roughness: 0.7 }), sk = mat(skin, { roughness: 0.6 }), brass = mat(0xc79a45, { metalness: 1, roughness: 0.3 }), boot = mat(0x2a1a12, { roughness: 0.6 }), jean = mat(0x2f4668, { roughness: 0.9 });
    const m = (geo, mt, x, y, z, p = this.turn) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); p.add(o); return o; };
    m(new THREE.CapsuleGeometry(0.046, 0.062, 6, 18), coat, 0, 0.072, 0); m(new THREE.TorusGeometry(0.036, 0.016, 10, 22).rotateX(Math.PI / 2), fleece, 0, 0.128, 0);
    if (!seated) for (const s of [-1, 1]) { const l = m(new THREE.CapsuleGeometry(0.021, 0.085, 4, 12), jean, s * 0.066, 0.005, 0.022); l.rotation.set(-0.55, 0, s * 0.62); const b = m(new THREE.CapsuleGeometry(0.021, 0.035, 4, 12), boot, s * 0.103, -0.055, 0.058); b.rotation.x = Math.PI / 2 - 0.2; }
    this.arms = [-1, 1].map(s => { const a = new THREE.Group(); a.position.set(s * 0.05, 0.108, 0); this.turn.add(a); m(new THREE.CapsuleGeometry(0.0165, 0.085, 4, 12).translate(0, -0.05, 0), coat, 0, 0, 0, a); m(new THREE.SphereGeometry(0.02, 14, 10), sk, 0, -0.112, 0, a); return [s, a]; });
    // head: the photo is projected straight on from the front
    const head = this.head = new THREE.Group(); head.position.y = 0.142; this.turn.add(head); const R = 0.096, hg = new THREE.SphereGeometry(R, 48, 36); hg.scale(0.92, 1.1, 0.95); const p = hg.attributes.position, uv = hg.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (z > -0.01) uv.setXY(i, 0.5 + x / (R * 0.92) * 0.5, 0.5 + y / (R * 1.1) * 0.5); else uv.setXY(i, 0.01, 0.01); }
    const H = this.H = R * 1.1, face = hazed(new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.62, envMapIntensity: 1.1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16 })); m(hg, face, 0, H * 0.95, 0, head);
    const nose = m(new THREE.SphereGeometry(0.0001), sk, 0, 0, 0, head); nose.visible = false;
    const cap = m(new THREE.SphereGeometry(R * 1.07, 40, 24, 0, Math.PI * 2, 0, 1.72), leather, 0, H * 0.95, 0, head); cap.scale.set(0.95, 1.1, 0.98); cap.rotation.x = -0.66;
    const brim = m(new THREE.TorusGeometry(R * 1.045, 0.0055, 8, 48), fleece, 0, H * 0.95, 0, head); brim.scale.set(0.95, 1.1, 1); brim.rotation.x = Math.PI / 2 - 0.66; brim.position.add(V(0, -0.15 * R * Math.cos(0.66) * 1.1, 0.15 * R * Math.sin(0.66)));
    for (const s of [-1, 1]) { const f = m(new THREE.SphereGeometry(0.030, 16, 12), leather, s * R * 0.93, H * 0.82, 0.004, head); f.scale.set(0.5, 1.15, 0.9); const gl = new THREE.Group(); gl.position.set(s * 0.036, H * 1.60, R * 0.77); gl.rotation.set(-0.72, s * 0.28, 0); head.add(gl); m(new THREE.TorusGeometry(0.027, 0.0065, 10, 26), brass, 0, 0, 0, gl); const gs = m(new THREE.SphereGeometry(0.0265, 18, 10, 0, 6.3, 0, 1.2).rotateX(Math.PI / 2), mat(0x9fd3e6, { roughness: 0.03, clearcoat: 1, metalness: 0.3, envMapIntensity: 2 }), 0, 0, -0.008, gl); gs.scale.z = 0.5; }
    this.hat = new THREE.Group(); this.hat.position.set(0, H * 1.98, -0.012); head.add(this.hat);
    // scarf streaming behind
    this.sg = new THREE.PlaneGeometry(1, 1, 16, 1); this.scarf = m(this.sg, mat(0xd8432f, { roughness: 0.85 }), 0, 0.128, -0.03); this.scarf.frustumCulled = false;
    // parachute, packed until needed
    const ch = this.chute = new THREE.Group(); ch.visible = false; ch.position.y = 0.14; const dome = new THREE.SphereGeometry(0.34, 40, 14, 0, Math.PI * 2, 0, 1.25), q = dome.attributes.position, col = []; for (let i = 0; i < q.count; i++) { const k = Math.floor((Math.atan2(q.getZ(i), q.getX(i)) / 6.2832 + 0.5) * 8 + 1e-4) % 2; const cc = new THREE.Color(k ? 0xfaf3e6 : 0xd8432f); col.push(cc.r, cc.g, cc.b); } dome.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); dome.scale(1, 0.72, 1);
    const dm = new THREE.Mesh(dome, mat(0xffffff, { vertexColors: true, roughness: 0.8 })); dm.position.y = 0.36; ch.add(dm); const ls = []; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; ls.push(0, 0, 0, Math.cos(a) * 0.32, 0.435, Math.sin(a) * 0.32); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(ls, 3)); ch.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xcfc6b4 }))); g.add(ch);
    g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
    this.b = 0; this.bv = 0; this.pv = 0; this.t = 0; this.up = 0; this.free = null; this.look = -0.8;
  }
  // Bobble-head spring, hands in the air on big drops, always half-turned to the camera.
  pose(dt, vy) {
    dt = Math.min(dt, 0.05); this.t += dt; const acc = (vy - this.pv) * 0.9; this.pv = vy; this.bv += -acc * 0.55 - this.b * 190 * dt; this.bv *= Math.exp(-dt * 7); this.b = Math.max(-0.5, Math.min(0.5, this.b + this.bv * dt));
    const h = this.head, drop = smooth(-3.5, -7, vy) * 0 + (1 - smooth(-7, -3, vy)); this.up = mix(this.up, this.free ? 1 : drop, 1 - Math.exp(-dt * 9)); h.rotation.set(this.b * 0.7 - 0.05 - drop * 0.15, this.look + Math.sin(this.t * 0.9) * 0.16, Math.sin(this.t * 1.7) * 0.05 + this.b * 0.3); h.scale.set(1 + this.b * 0.18, 1 - this.b * 0.25, 1 + this.b * 0.18);
    for (const [s, a] of this.arms) a.rotation.set(mix(-1.05, -2.9 + Math.sin(this.t * 16 + s) * 0.16, this.up), 0, s * mix(0.12, 0.42, this.up));
    const p = this.sg.attributes.position; for (let i = 0; i <= 16; i++) for (let j = 0; j < 2; j++) { const k = i / 16, l = k * 0.26, w = Math.sin(this.t * 11 - k * 7) * 0.035 * k; p.setXYZ(j * 17 + i, w * 0.9 + 0.01, (j ? -0.016 : 0.016) * (1 - k * 0.2) + w - vy * 0.006 * k * k, -l); } p.needsUpdate = true; this.sg.computeVertexNormals();
    if (this.free) { const f = this.free; f.t += dt; const open = smooth(0.35, 0.8, f.t); this.chute.visible = f.t > 0.35; this.chute.scale.set(open, 0.4 + open * 0.6, open); f.v.y += (-9 - f.v.y * open * 15) * dt; f.v.x *= Math.exp(-dt * 1.2); this.group.position.addScaledVector(f.v, dt); this.group.position.y = Math.max(0.12, this.group.position.y); this.group.rotation.set(0, 0, Math.sin(f.t * 2.2) * 0.22 * open + (1 - open) * f.t * 9); }
  }
  eject(scene, vx) { const p = new THREE.Vector3(); this.group.getWorldPosition(p); const s = this.group.getWorldScale(new THREE.Vector3()).x; scene.add(this.group); this.group.position.copy(p); this.group.scale.setScalar(s); this.free = { v: V(vx * 0.3 + 0.3, 4.4, 0.35), t: 0 }; }
}
