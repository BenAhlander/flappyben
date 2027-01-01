// Boss fights. Every 30 points one of three giants replaces the next eight pillars.
// Bosses fly behind the lane and never touch the player. Only what they throw is solid.
// Every attack is a "gate": a wall across the lane with one gap, placed at the same rhythm as the pillars.
import * as THREE from 'three';
import { Flyer, fresh } from './flyer.js';
import { mat } from './craft.js';
import { hazed } from './sky.js';
import { noise, rng, smooth, mix } from './noise.js';

export const EVERY = 30, FIGHT = 8; // points between bosses, attacks in a fight
export const isBoss = i => i >= EVERY && i % EVERY < FIGHT; // is the i-th obstacle of a run a boss attack?
export const KINDS = [
  { name: 'Big Bertha', hint: 'Duck under the falling eggs', end: 'Bertha is out of eggs', sound: 'hen', gap: 0, cfg: { ...fresh('chicken'), a: '#a4501f', b: '#d9924a', size: 1.25, eyes: true } },
  { name: 'Admiral Squeak', hint: 'Fly over the water spouts', end: 'The Admiral has sprung a leak', sound: 'duck', gap: -0.30, cfg: { ...fresh('duck'), size: 1.15, hat: 'top', eyes: true } },
  { name: 'Tropical Tony', hint: 'Time the swaying fruit', end: 'Tony is seeing stars', sound: 'toucan', gap: 0, cfg: { ...fresh('toucan'), nose: 1.35, hat: 'propeller', eyes: true } },
];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random;
const THROW = 9.6, FLY = 0.8, STEP = 0.96, Z = -5.2; // throw distance, seconds in the air, spacing of things in a wall, depth of the boss

function skin(w, h, f) { // small painted texture: f(u, v) gives [r, g, b] in 0..1
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = f(x / w, y / h), i = (y * w + x) * 4; for (let k = 0; k < 3; k++) im.data[i + k] = 255 * Math.min(1, Math.max(0, q[k])); im.data[i + 3] = q[3] === undefined ? 255 : 255 * Math.min(1, Math.max(0, q[3])); }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export class Boss {
  constructor(scene, snd, water, debris) {
    Object.assign(this, { scene, snd, water, debris, gates: [], mode: null, beaten: 0, t: 0, hurt: 0, hp: 0 }); this.pos = V(); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler();
  }
  async build(step) {
    this.birds = []; for (const k of KINDS) { const f = new Flyer(this.scene, k.cfg, null); f.group.visible = false; this.birds.push(f); await step(this.birds.length / 4); }
    const ball = new THREE.SphereGeometry(1, 32, 24), speck = rng(4), dots = Array.from({ length: 260 }, () => [speck(), speck(), 0.002 + speck() ** 3 * 0.011]);
    const egg = ball.clone(), p = egg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - y * 0.13; p.setXYZ(i, p.getX(i) * k, y * 1.24, p.getZ(i) * k); } egg.computeVertexNormals();
    const eggSkin = skin(256, 128, (u, v) => { const n = noise(u * 24, v * 12, 2, 24) * 0.03; let c = [0.95 + n, 0.89 + n, 0.79 + n]; for (const [x, y, r] of dots) if (Math.hypot((u - x) * 2, v - y) < r * 1.6) c = [0.62, 0.43, 0.28]; return c; });
    const orange = skin(256, 128, (u, v) => { const pit = noise(u * 90, v * 45, 5, 90) * 0.10, b = noise(u * 5, v * 3, 7, 5) * 0.08, s = smooth(0.045, 0.02, v); return lerp3([0.96 + pit, 0.50 + pit + b, 0.07], [0.25, 0.36, 0.10], s); });
    const melon = skin(256, 128, (u, v) => { const s = Math.abs(Math.sin((u + noise(u * 9, v * 14, 3, 9) * 0.018) * Math.PI * 9)), t = smooth(0.35, 0.75, s + noise(u * 30, v * 20, 1, 30) * 0.2); return lerp3([0.08, 0.23, 0.08], [0.46, 0.66, 0.28], t); });
    const NV = 'float nv = abs(dot(normalize(normal), normalize(vViewPosition)));'; // 1 facing us, 0 at the rim
    const bubble = hazed(new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, roughness: 0.03, envMapIntensity: 1.5, depthWrite: false }), { normal: `{ ${NV} float rim = pow(1.0 - nv, 1.7); diffuseColor.rgb = mix(vec3(0.75, 0.9, 1.0), 0.62 + 0.38 * cos(6.283 * (nv * 2.1 + vec3(0.0, 0.33, 0.67))), 0.65); diffuseColor.a = 0.20 + 0.80 * rim; }` });
    const inst = (g, m, n, shade = true) => { const o = new THREE.InstancedMesh(g, m, n); o.castShadow = o.receiveShadow = shade; o.frustumCulled = false; o.visible = false; this.scene.add(o); return o; };
    this.egg = inst(egg, mat(0xffffff, { map: eggSkin, roughness: 0.42, side: THREE.FrontSide }), 56); this.orange = inst(ball, mat(0xffffff, { map: orange, bumpMap: orange, bumpScale: 1.5, roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.4, side: THREE.FrontSide }), 56);
    this.melon = inst(ball, mat(0xffffff, { map: melon, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.FrontSide }), 56); this.bubble = inst(ball, bubble, 56, false);
    this.drop = inst(new THREE.SphereGeometry(1, 8, 6), mat(0xe4f1f0, { roughness: 0.08, envMapIntensity: 1.5, side: THREE.FrontSide }), 240, false);
    // water spout: two skins of streaky white water sliding upwards
    const streak = skin(128, 256, (u, v) => { const n = noise(u * 14, v * 4, 1, 14) * 0.5 + noise(u * 30, v * 9, 6, 30) * 0.4 + 0.5; const k = 0.72 + n * 0.3; return [k * 0.95, k, k, 0.42 + n * 0.75]; }); streak.wrapT = THREE.MirroredRepeatWrapping; this.streak = streak;
    const tube = new THREE.CylinderGeometry(1, 1, 1, 28, 24, true); tube.translate(0, 0.5, 0); const q = tube.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i), r = 0.30 + 0.16 * smooth(0.25, 0, y) + 0.10 * smooth(0.8, 1, y), w = 1 + noise(q.getX(i) * 2, y * 9, q.getZ(i) * 2) * 0.13; q.setX(i, q.getX(i) * r * w); q.setZ(i, q.getZ(i) * r * w); } tube.computeVertexNormals();
    const wm = hazed(new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: streak, transparent: true, roughness: 0.18, envMapIntensity: 1.4, depthWrite: false, side: THREE.DoubleSide }), { normal: `{ ${NV} float w = smoothstep(0.35, 1.1, diffuseColor.a); diffuseColor.rgb = mix(vec3(0.16, 0.42, 0.42), vec3(0.95, 1.0, 1.0), w); diffuseColor.a = mix(0.34, 0.92, w) * smoothstep(0.02, 0.45, nv) * smoothstep(1.0, 0.86, vMapUv.y); }` }); this.spouts = Array.from({ length: 5 }, () => { const g = new THREE.Group(), a = new THREE.Mesh(tube, wm), b = new THREE.Mesh(tube, wm); b.scale.set(0.72, 0.97, 0.72); b.rotation.y = 2; a.frustumCulled = b.frustumCulled = false; g.add(b, a); g.visible = false; this.scene.add(g); return g; });
    await step(1);
  }
  get kind() { return KINDS[this.i]; }
  reset() { this.mode = null; this.gates.length = 0; this.beaten = 0; for (const f of this.birds) f.group.visible = false; this.draw(0); this.ui(null); }
  // Called while the level is being laid out, well before the fight starts.
  add(x, mid, gap, index) { const i = (Math.floor(index / EVERY) - 1) % KINDS.length; this.gates.push({ x, mid, gap: gap + KINDS[i].gap, i, t: -1, k: index % EVERY, ph: R() * 6.28, done: false, rot: Array.from({ length: 12 }, () => [R() * 6, R() * 6, R() * 2 - 1]) }); }
  enter(n) { this.i = (Math.floor(n / EVERY) - 1) % KINDS.length; this.mode = 'in'; this.t = 0; this.hp = FIGHT; this.hurt = 0; this.vy = 0; this.birds.forEach((f, i) => { f.group.visible = i === this.i; }); this.snd.boss(this.kind.sound, 'in'); this.ui(this.kind.name, this.kind.hint); }
  // One attack dodged.
  hit() { this.hp--; this.hurt = 1; if (this.hp > 0) { this.snd.boss(this.kind.sound, 'hurt'); this.ui(); return; } this.mode = 'down'; this.t = 0; this.beaten++; this.vy = this.i === 1 ? 0 : 3; this.sunk = false; this.snd.boss(this.kind.sound, 'down'); this.snd.win(); this.debris.burst(this.pos, 26, 0.5); this.ui(this.kind.end, ''); }
  // Where the gap is right now. `d` is how far the wall still has to travel to the player.
  edges(g, d = g.x - this.px) {
    let m = g.mid, low = 0;
    if (g.i === 0) m += Math.max(-0.7, Math.min(1.9, d * 0.215)); // eggs keep falling
    if (g.i === 2) m += Math.sin(this.clock * 2.0 + g.ph) * 0.42; // fruit sways
    if (g.i === 1) low = smooth(5.0, 1.0, d); // spouts keep rising until just before you arrive
    const lo = m - g.gap / 2, hi = m + g.gap / 2; return [g.i === 1 ? mix(0.5, lo, low) : lo, hi];
  }
  radius(g, j) { return g.i === 0 ? 0.40 : g.i === 1 ? 0.40 + (j % 3) * 0.03 : (j + g.k) % 3 ? 0.40 : 0.46; }
  // The things in a wall, as [x, y, r, above?]. Centres start at the edge of the gap and go outwards.
  each(g, f) { const [lo, hi] = this.edges(g), up = g.i === 0 ? 0.5 : 0; let j = 0; for (let y = hi + (up || this.radius(g, 0)); y < 11; y += STEP) { f(g.x + (j ? Math.sin(j * 2.3 + g.ph) * 0.1 : 0), y, this.radius(g, j), j); j++; } if (g.i !== 1) { let n = 6; for (let y = lo - (up || this.radius(g, 6)); y > -0.5; y -= STEP) { f(g.x + (n > 6 ? Math.sin(n * 2.3 + g.ph) * 0.1 : 0), y, this.radius(g, n), n); n++; } } }
  hits(x, y, r) {
    for (const g of this.gates) { if (g.t < FLY || Math.abs(g.x - x) > 1) continue; let bad = false; const tall = g.i === 0 ? 1.22 : 1; this.each(g, (bx, by, br) => { if (Math.hypot(bx - x, (by - y) / tall) < br * 0.94 + r) bad = true; }); if (g.i === 1 && Math.abs(g.x - x) < 0.30 + r && y - r < this.edges(g)[0] - 0.06) bad = true; if (bad) return true; }
    return false;
  }
  // Fixed step. Returns how many walls were passed.
  tick(dt, x) {
    this.px = x; this.clock = (this.clock || 0) + dt; const out = [];
    for (const g of this.gates) { if (g.t < 0 && g.x - x < THROW && this.mode) { g.t = 0; this.snd.boss(KINDS[g.i].sound, 'throw'); this.birds[g.i].flap(); this.lunge = 1; if (g.i === 1) this.water.ripple(g.x, 0, 1.2); } else if (g.t >= 0) g.t += dt; if (!g.done && g.x < x) { g.done = true; out.push(g); } }
    while (this.gates.length && this.gates[0].x < x - 20) this.gates.shift(); return out;
  }
  // Every drawn frame: the boss itself, then everything it has thrown. `wide` is the camera's shape, `vis` how far we can see ahead.
  draw(dt, x = 0, wide = 1) {
    const f = this.birds[this.i]; if (this.mode && f) {
      this.t += dt; this.hurt = Math.max(0, this.hurt - dt * 2.6); this.lunge = Math.max(0, (this.lunge || 0) - dt * 2.2); const g = f.group, w = smooth(0.6, 1.5, wide), t = this.t, s = [3.6, 7.2, 3.9][this.i] * mix(0.86, 1.12, w), c = this.clock || 0;
      const home = this.i === 1 ? V(mix(1.9, 5.2, w), 1.05, Z - 0.8) : V(mix(1.9, 5.4, w), mix(6.9, 6.6, w) + Math.sin(c * 1.4) * 0.3, Z), k = 1 - Math.min(1, t / 1.5);
      if (this.mode === 'in') { const e = k * k * (1 + 1.6 * k) - Math.sin(Math.min(1, t / 1.5) * Math.PI) * 0.10; this.pos.set(x + home.x + e * 11, home.y + (this.i === 1 ? 0 : e * 3), home.z - e * 5); if (t > 1.6) this.mode = 'on'; }
      if (this.mode === 'on') this.pos.set(x + home.x + this.hurt * 0.35 - this.lunge * 0.3, home.y + this.hurt * 0.25, home.z);
      if (this.mode === 'down') { this.pos.x += dt * (this.i === 1 ? 2.6 : 2.0); if (this.i === 1) { this.pos.y -= dt * (t > 0.7 ? 1.5 : 0); if (t > 0.5 && !this.sunk) { this.sunk = true; this.splash(1.4); } } else { this.vy -= 9 * dt; this.pos.y += this.vy * dt; if (this.pos.y < 0.5 && !this.sunk) { this.sunk = true; this.splash(2); } if (this.sunk) this.vy = mix(this.vy, -1.2, 0.2); } if (this.pos.y < -4) { this.mode = null; g.visible = false; this.ui(null); } }
      const down = this.mode === 'down', sq = 1 + Math.sin(this.hurt * 12) * this.hurt * 0.12, flash = this.lunge * 0.06;
      g.position.copy(this.pos); g.scale.set(s * (sq + flash), s * (2 - sq + flash) , s * sq); const turn = this.i === 0 ? -0.5 : Math.PI + 0.62;
      g.rotation.set(down && this.i === 1 ? 0 : Math.sin(c * 1.7) * 0.07, turn + Math.sin(c * 0.9) * 0.08 + (down && this.i !== 1 ? t * 5 : 0), (this.i === 1 ? Math.sin(c * 1.9) * 0.05 : 0.08) + this.hurt * 0.18 + (down ? (this.i === 1 ? smooth(0, 1.6, t) * 1.2 : -t * 2.4) : 0) - this.lunge * 0.12, 'YZX');
      if (f.energy < 0.3 && !down && this.i !== 1) f.flap(); f.pose(dt * (this.i === 1 ? 1 : 0.55), down ? -5 : 0, down ? 1 : 0, 0); // big wings beat slowly
      if (this.i === 1 && !down && Math.floor(c * 1.2) !== this.rip) { this.rip = Math.floor(c * 1.2); this.water.ripple(this.pos.x - 1, this.pos.z + 1.5, 0.7); }
    }
    const sets = { egg: 0, orange: 0, melon: 0, bubble: 0, drop: 0 }, put = (name, px, py, pz, r, a = 0, b = 0, cc = 0, sy = 1) => { const o = this[name]; if (sets[name] >= o.count0) return; this.m.compose(tv.set(px, py, pz), this.q.setFromEuler(this.e.set(a, b, cc)), ts.set(r, r * sy, r)); o.setMatrixAt(sets[name]++, this.m); };
    let sp = 0; for (const g of this.gates) {
      if (g.t < 0 || g.x < x - 9 - 8 * Math.max(0, wide - 1)) continue; const k = Math.min(1, g.t / FLY), e = 1 - (1 - k) ** 2, name = j => (g.i === 0 ? 'egg' : g.i === 1 ? 'bubble' : (j + g.k) % 3 ? 'orange' : 'melon'); if (k === 0) continue; g.from ||= this.pos.clone().add(V(g.i === 0 ? -1.2 : -1.4, g.i === 1 ? 1.6 : 0, 0.8));
      this.each(g, (bx, by, r, j) => { const [a, b, v] = g.rot[j % 12], spin = g.i === 1 ? 0 : g.i === 0 ? (1 - e) * 7 * v + v * 0.25 : g.t * v * 2.2, bob = g.i === 1 ? Math.sin(g.t * 2 + a) * 0.04 : 0; put(name(j), mix(g.from.x, bx, e), mix(g.from.y, by, e) + Math.sin(k * Math.PI) * 1.1 + bob, mix(g.from.z, 0, e), r * mix(0.35, 1, e), g.i === 0 ? spin : a + spin, b, g.i === 0 ? spin * 0.5 : spin * 0.6); });
      if (g.i === 1 && sp < this.spouts.length) { const [top] = this.edges(g), o = this.spouts[sp++], h = Math.max(0.05, (top - 0.12) * smooth(0, 1, g.t / FLY)); o.visible = true; o.position.set(g.x, -0.05, 0); o.scale.set(1, h, 1); o.rotation.y = g.t * 2.4; for (let j = 0; j < 70; j++) { const u = (j * 0.618 + g.t * 1.25) % 1, a = j * 2.4, out = 0.12 + (j % 5) * 0.12, y = h - 0.15 + u * (0.5 + (j % 3) * 0.2) - u * u * 2.3; if (y > 0) put('drop', g.x + Math.cos(a) * (0.12 + out * u * 1.6), y - 0.12, Math.sin(a) * (0.12 + out * u * 1.6), (j % 7 ? 0.018 + (j % 4) * 0.014 : 0.10) * (1 - u * 0.4)); } if (Math.floor(g.t * 2) !== g.rip) { g.rip = Math.floor(g.t * 2); this.water.ripple(g.x, 0, 0.6); } }
    }
    for (; sp < this.spouts?.length; sp++) this.spouts[sp].visible = false; if (this.streak) this.streak.offset.y = -((this.clock || 0) * 1.1) % 2;
    for (const n in sets) { const o = this[n]; if (!o) continue; o.visible = sets[n] > 0; o.count = sets[n]; o.instanceMatrix.needsUpdate = true; }
  }
  splash(a) { this.snd.splash(); this.debris.splash(this.pos.x, this.pos.z, a); this.water.ripple(this.pos.x, this.pos.z, 2.5); }
  ready() { for (const n of ['egg', 'orange', 'melon', 'bubble', 'drop']) this[n].count0 = this[n].count; }
  // Show everything for one frame while loading, so nothing has to be prepared in the middle of a run.
  warm(on) { for (const f of this.birds) f.group.visible = on; for (const g of this.spouts) g.visible = on; for (const n of ['egg', 'orange', 'melon', 'bubble', 'drop']) { this[n].visible = on; this[n].count = on ? 1 : 0; } }
  ui(title, hint) { // name card, then a small energy bar
    const $ = id => document.getElementById(id), on = !!this.mode && this.mode !== 'down'; $('boss').hidden = !on; if (on) { $('bossname').textContent = this.kind.name; $('energy').firstElementChild.style.width = this.hp / FIGHT * 100 + '%'; }
    if (title === undefined) return; const c = $('card'); c.classList.remove('go'); if (!title) return; c.children[0].textContent = title; c.children[1].textContent = hint; void c.offsetWidth; c.classList.add('go');
  }
}
const tv = V(), ts = V();
