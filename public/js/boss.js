// Boss fights. Every 30 points one of five giants replaces the next eight pillars.
// Bosses fly behind the lane and never touch the player. Only what they throw is solid.
// Every attack is a "gate": a wall across the lane with one gap, placed at the same rhythm as the pillars.
import * as THREE from 'three';
import { Flyer, fresh } from './flyer.js';
import { mat } from './craft.js';
import { Saucer, addEyes, addBrows, bossHat, chick, cow, hay, duckling, face, star, friedEgg } from './props.js';
import { hazed, shared } from './sky.js';
import { Dragon, fireGeometry, fireMaterial } from './dragon.js';
import { noise, rng, smooth, mix } from './noise.js';

export const EVERY = 30, FIGHT = 8; // points between bosses, attacks in a fight
export const isBoss = i => i >= EVERY && i % EVERY < FIGHT; // is the i-th obstacle of a run a boss attack?
const ORDER = [0, 3, 4, 1, 2]; // who comes when: hen, cow, dragon, duck, toucan
const kindAt = n => ORDER[(Math.floor(n / EVERY) - 1) % ORDER.length];
// gap makes one boss easier or harder on its own. The last three attacks of a fight are the angry ones.
export const KINDS = [
  { name: 'Big Bertha', hint: 'Duck under the falling eggs', end: 'Bertha is over easy', sound: 'hen', gap: 0.2, hat: 'helmet', cfg: { ...fresh('chicken'), a: '#a4501f', b: '#d9924a', size: 1.25, eyes: true }, say: ['My omelette revenge!', 'Eggs-cuse me?!', 'Now I’m hard-boiled!', 'I’m scrambled!'] },
  { name: 'Admiral Squeak', hint: 'Fly over the water spouts', end: 'The Admiral has sprung a leak', sound: 'duck', gap: 0.30, hat: 'captain', cfg: { ...fresh('duck'), size: 1.15, eyes: true }, say: ['Prepare to be squeaky clean!', 'Quack shot!', 'Ducklings, attack!', 'Pffffffbbbt!'] },
  { name: 'Tropical Tony', hint: 'Time the swaying fruit', end: 'Tony is seeing stars', sound: 'toucan', gap: 0, cfg: { ...fresh('toucan'), nose: 1.35, hat: 'propeller', eyes: true }, say: ['Toucan play that game!', 'Orange you scared?', 'This is bananas!', 'Mango down!'] },
  { name: 'Captain Moo', hint: 'Slip through as the gap opens', end: 'Captain Moo has left the barn', sound: 'cow', gap: 0, say: ['Take me to your feeder!', 'Mooo-ve it!', 'Udder destruction!', 'Beam me up! Beam me up!'] },
  // No walls here: the sky is open and the fireballs are all there is to dodge.
  { name: 'Lord Heartburn', hint: 'Weave around the fireballs', end: 'Lord Heartburn is burnt out', sound: 'dragon', gap: 0, say: ['I had the spicy nachos!', 'Pardon my breath!', 'EXTRA hot sauce!', 'I need an antacid…'] },
];
// Volleys, as [how far ahead of the last ball, height, size, sway]. A height of 'you' is aimed at where the player is when it leaves his mouth.
const VOLLEYS = [[[0, 'you', 0.46, 0]], [[0, 'you', 0.46, 0]], [[0, 'you', 0.46, 1.0]], [[0, 'you', 0.43, 0], [0, 'far', 0.43, 0]], [[0, 4.8, 0.66, 1.6]], [[1.0, 'you', 0.44, 0], [0, 'far', 0.44, 0.5]], [[0, 'you', 0.41, 0], [0, 'up', 0.41, 0], [0, 'down', 0.41, 0]], [[0, 'you', 0.76, 0.4]]];
const NAMES = ['fire', 'ember','egg', 'chick', 'orange', 'melon', 'face', 'bubble', 'duckling', 'hay', 'cow', 'star', 'drop'];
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
    this.birds = []; for (const k of KINDS) {
      let f; if (k.cfg) { f = new Flyer(this.scene, k.cfg, null); f.brows = addBrows(f.eyes.map(e => ({ g: e.b.parent, k: e.k }))); if (k.hat) { const r = f.ride, h = bossHat(k.hat), A = r.anchors.hat; h.position.copy(A.p); h.scale.setScalar(A.s * (k.hat === 'helmet' ? 1.12 : 1.1)); h.rotation.z = A.r; (r.sq || r.body).add(h); } }
      else { f = k.sound === 'dragon' ? new Dragon() : new Saucer(); this.scene.add(f.group); f.brows = addBrows(addEyes(f.eyeAt, k.sound === 'dragon' ? 0.056 : 0.27)); }
      f.group.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); f.group.visible = false; this.birds.push(f); await step(this.birds.length / 6);
    }
    const ball = new THREE.SphereGeometry(1, 32, 24), speck = rng(4), dots = Array.from({ length: 260 }, () => [speck(), speck(), 0.002 + speck() ** 3 * 0.011]);
    const egg = ball.clone(), p = egg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - y * 0.13; p.setXYZ(i, p.getX(i) * k, y * 1.24, p.getZ(i) * k); } egg.computeVertexNormals();
    const eggSkin = skin(256, 128, (u, v) => { const n = noise(u * 24, v * 12, 2, 24) * 0.03; let c = [0.95 + n, 0.89 + n, 0.79 + n]; for (const [x, y, r] of dots) if (Math.hypot((u - x) * 2, v - y) < r * 1.6) c = [0.62, 0.43, 0.28]; return c; });
    const orange = skin(256, 128, (u, v) => { const pit = noise(u * 90, v * 45, 5, 90) * 0.10, b = noise(u * 5, v * 3, 7, 5) * 0.08, s = smooth(0.045, 0.02, v); return lerp3([0.96 + pit, 0.50 + pit + b, 0.07], [0.25, 0.36, 0.10], s); });
    const melon = skin(256, 128, (u, v) => { const s = Math.abs(Math.sin((u + noise(u * 9, v * 14, 3, 9) * 0.018) * Math.PI * 9)), t = smooth(0.35, 0.75, s + noise(u * 30, v * 20, 1, 30) * 0.2); return lerp3([0.08, 0.23, 0.08], [0.46, 0.66, 0.28], t); });
    const NV = 'float nv = abs(dot(normalize(normal), normalize(vViewPosition)));'; // 1 facing us, 0 at the rim
    const bubble = hazed(new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, roughness: 0.03, envMapIntensity: 1.5, depthWrite: false }), { normal: `{ ${NV} float rim = pow(max(1.0 - nv, 0.0), 1.7); diffuseColor.rgb = mix(vec3(0.75, 0.9, 1.0), 0.62 + 0.38 * cos(6.283 * (nv * 2.1 + vec3(0.0, 0.33, 0.67))), 0.65); diffuseColor.a = 0.20 + 0.80 * rim; }` });
    const inst = (g, m, n, shade = true) => { const o = new THREE.InstancedMesh(g, m, n); o.castShadow = o.receiveShadow = shade; o.frustumCulled = false; o.visible = false; this.scene.add(o); return o; };
    this.egg = inst(egg, mat(0xffffff, { map: eggSkin, roughness: 0.42, side: THREE.FrontSide }), 56); this.orange = inst(ball, mat(0xffffff, { map: orange, bumpMap: orange, bumpScale: 1.5, roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.4, side: THREE.FrontSide }), 56);
    this.melon = inst(ball, mat(0xffffff, { map: melon, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.FrontSide }), 56); this.bubble = inst(ball, bubble, 56, false);
    this.drop = inst(new THREE.SphereGeometry(1, 8, 6), mat(0xe4f1f0, { roughness: 0.08, envMapIntensity: 1.5, side: THREE.FrontSide }), 240, false);
    const toy = mat(0xffffff, { vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }); this.chick = inst(chick(), toy, 56); this.cow = inst(cow(), toy, 56); this.hay = inst(hay(), toy, 56); this.duckling = inst(duckling(), toy, 12); this.face = inst(face(), toy, 56); this.star = inst(star(), mat(0xffffff, { vertexColors: true, metalness: 0.4, roughness: 0.25, emissive: 0xffa818, emissiveIntensity: 0.5 }), 12);
    this.fire = inst(fireGeometry(), fireMaterial(shared.uTime), 30, false); this.ember = inst(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.75, 0.1) }), 200, false);
    this.yolk = friedEgg(); this.yolk.visible = false; this.yolk.scale.setScalar(1.9); this.scene.add(this.yolk);
    // water spout: two skins of streaky white water sliding upwards
    const streak = skin(128, 256, (u, v) => { const n = noise(u * 14, v * 4, 1, 14) * 0.5 + noise(u * 30, v * 9, 6, 30) * 0.4 + 0.5; const k = 0.72 + n * 0.3; return [k * 0.95, k, k, 0.42 + n * 0.75]; }); streak.wrapT = THREE.MirroredRepeatWrapping; this.streak = streak;
    const tube = new THREE.CylinderGeometry(1, 1, 1, 28, 24, true); tube.translate(0, 0.5, 0); const q = tube.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i), r = 0.30 + 0.16 * smooth(0.25, 0, y) + 0.10 * smooth(0.8, 1, y), w = 1 + noise(q.getX(i) * 2, y * 9, q.getZ(i) * 2) * 0.13; q.setX(i, q.getX(i) * r * w); q.setZ(i, q.getZ(i) * r * w); } tube.computeVertexNormals();
    const wm = hazed(new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: streak, transparent: true, roughness: 0.18, envMapIntensity: 1.4, depthWrite: false, side: THREE.DoubleSide }), { normal: `{ ${NV} float w = smoothstep(0.35, 1.1, diffuseColor.a); diffuseColor.rgb = mix(vec3(0.16, 0.42, 0.42), vec3(0.95, 1.0, 1.0), w); diffuseColor.a = mix(0.34, 0.92, w) * smoothstep(0.02, 0.45, nv) * smoothstep(1.0, 0.86, vMapUv.y); }` }); this.spouts = Array.from({ length: 5 }, () => { const g = new THREE.Group(), a = new THREE.Mesh(tube, wm), b = new THREE.Mesh(tube, wm); b.scale.set(0.72, 0.97, 0.72); b.rotation.y = 2; a.frustumCulled = b.frustumCulled = false; g.add(b, a); g.visible = false; this.scene.add(g); return g; });
    await step(1);
  }
  get kind() { return KINDS[this.i]; }
  reset() { this.mode = null; this.gates.length = 0; this.beaten = 0; this.angry = false; this.line = null; this.yolk.visible = false; for (const f of this.birds) f.group.visible = false; this.draw(0); this.ui(null); }
  // Called while the level is being laid out, well before the fight starts.
  add(x, mid, gap, index) { const i = kindAt(index), k = index % EVERY; this.gates.push({ hot: k >= FIGHT - 3, x, mid, gap: gap + KINDS[i].gap, i, t: -1, k: index % EVERY, ph: R() * 6.28, done: false, rot: Array.from({ length: 12 }, () => [R() * 6, R() * 6, R() * 2 - 1]) }); }
  say(i, secs = 1.9) { this.line = { text: this.kind.say[i], t: this.i === 4 && i ? 1.3 : secs }; }
  enter(n) { this.i = kindAt(n); this.angry = false; this.shock = 0; this.spinA = 0; this.yolk.visible = false; this.say(0, 2.4); this.snd.stinger(); this.quake = 1; this.mode = 'in'; this.t = 0; this.hp = FIGHT; this.hurt = 0; this.vy = 0; this.birds.forEach((f, i) => { f.group.visible = i === this.i; f.char?.(0); }); this.snd.boss(this.kind.sound, 'in'); this.ui(this.kind.name, this.kind.hint); }
  // One attack dodged.
  hit() {
    this.hp--; this.hurt = this.shock = 1; if (this.hp > 0) { if (this.hp === 3) { this.angry = true; this.quake = 0.8; this.snd.rage(); this.snd.boss(this.kind.sound, 'rage'); this.say(2); } else { this.snd.boss(this.kind.sound, 'hurt'); if (this.hp === 6) this.say(1); } this.ui(); return; }
    this.angry = false; this.line = null; this.quake = 1; if (this.i !== 1) this.snd.whistle(1.2, 0.45);
    this.mode = 'down'; this.t = 0; this.beaten++; this.vy = 3; this.size = 1; this.a = 2.2; this.sunk = false; this.snd.boss(this.kind.sound, 'down'); this.snd.win(); this.debris.burst(this.pos, 26, 0.5); this.ui(this.kind.end, `“${this.kind.say[3]}”`); }
  // Where the gap is right now. `d` is how far the wall still has to travel to the player.
  edges(g, d = g.x - this.px) {
    let m = g.mid, low = 0; if (g.i === 4) return [-9, 19];
    if (g.i === 0) m += Math.max(-0.7, Math.min(1.9, d * 0.215)); // eggs keep falling
    if (g.i === 2) m += Math.sin(this.clock * 2.0 + g.ph) * 0.42; // fruit sways
    if (g.i === 3) { const w = g.gap * mix(0.16, 0.98, smooth(4.6, 0.7, d)); return [m - w / 2, m + w / 2]; } // the wall pulls apart
    if (g.i === 1) low = smooth(6.2, 2.4, d); // spouts have stopped rising well before you arrive
    const lo = m - g.gap / 2, hi = m + g.gap / 2; return [g.i === 1 ? mix(0.5, lo, low) : lo, hi];
  }
  radius(g, j) { return g.i === 0 ? 0.40 : g.i === 1 ? 0.40 + (j % 3) * 0.03 : (j + g.k) % 3 ? 0.40 : 0.46; }
  // Fireballs of a volley, as [x, y, r]. They drift in at about the pace the world goes by, so there is time to read them.
  balls(g, d = g.x - this.px) { return g.fire ? g.fire.map(([off, y, r, sway], i) => [this.px + d * 1.05 - off, Math.max(0.9, Math.min(8.9, y + Math.sin(d * 0.75 + g.ph + i * 2) * sway)), r]) : []; }
  light(g, y) { const at = Math.max(1.6, Math.min(7.8, y)), H = { you: at, far: at > 4.7 ? at - 3.1 : at + 3.1, up: at + 3.1, down: at - 3.1 }; g.fire = VOLLEYS[g.k % VOLLEYS.length].map(([o, h, r, s]) => [o, H[h] ?? h, r * (this.ease || 1), s]); }
  // The things in a wall, as [x, y, r, above?]. Centres start at the edge of the gap and go outwards.
  each(g, f) { if (g.i === 4) return; const [lo, hi] = this.edges(g), up = g.i === 0 ? 0.5 : 0; let j = 0; for (let y = hi + (up || this.radius(g, 0)); y < 11; y += STEP) { f(g.x + (j ? Math.sin(j * 2.3 + g.ph) * 0.1 : 0), y, this.radius(g, j), j); j++; } if (g.i !== 1) { let n = 6; for (let y = lo - (up || this.radius(g, 6)); y > -0.5; y -= STEP) { f(g.x + (n > 6 ? Math.sin(n * 2.3 + g.ph) * 0.1 : 0), y, this.radius(g, n), n); n++; } } }
  hits(x, y, r) {
    for (const g of this.gates) { if (g.i === 4) { if (g.t >= 0 && this.mode !== 'down') for (const [bx, by, br] of this.balls(g)) { const q = Math.hypot(bx - x, by - y) - br * 0.80 - r; if (q < 0 && g.t > FLY * 0.7) return true; g.near = Math.min(g.near ?? 9, q); } continue; } if (g.t < FLY || Math.abs(g.x - x) > 1) continue; let bad = false; const tall = g.i === 0 ? 1.22 : 1; this.each(g, (bx, by, br) => { if (Math.hypot(bx - x, (by - y) / tall) < br * 0.94 + r) bad = true; }); if (g.i === 1 && Math.abs(g.x - x) < 0.30 + r && y - r < this.edges(g)[0] - 0.06) bad = true; if (bad) return true; }
    return false;
  }
  // Fixed step. Returns how many walls were passed.
  tick(dt, x, y = 5) {
    this.px = x; this.clock = (this.clock || 0) + dt; const out = [];
    for (const g of this.gates) { if (g.t < 0 && g.x - x < THROW && this.mode) { g.t = 0; if (g.i === 4) this.light(g, y); this.snd.boss(KINDS[g.i].sound, 'throw'); this.birds[g.i].flap(); this.lunge = 1; if (g.i === 1) this.water.ripple(g.x, 0, 1.2); } else if (g.t >= 0) { g.t += dt; if (g.hot && g.i === 0 && !g.hatched && g.x - x < 4.6) { g.hatched = g.t; this.snd.crack(); } } if (!g.done && g.x < x) { g.done = true; out.push(g); } }
    while (this.gates.length && this.gates[0].x < x - 20) this.gates.shift(); return out;
  }
  // Every drawn frame: the boss itself, then everything it has thrown. `wide` is the camera's shape, `vis` how far we can see ahead.
  draw(dt, x = 0, wide = 1, camera = null) {
    const f = this.birds[this.i], c = this.clock || 0; let stars = 0; const I = this.i;
    const sets = Object.fromEntries(NAMES.map(n => [n, 0])), put = (name, px, py, pz, r, a = 0, b = 0, cc = 0) => { const o = this[name]; if (sets[name] >= o.count0) return; this.m.compose(tv.set(px, py, pz), this.q.setFromEuler(this.e.set(a, b, cc)), ts.setScalar(r)); o.setMatrixAt(sets[name]++, this.m); };
    if (this.mode && f) {
      this.t += dt; this.hurt = Math.max(0, this.hurt - dt * 2.6); this.shock = Math.max(0, (this.shock || 0) - dt * 1.1); this.lunge = Math.max(0, (this.lunge || 0) - dt * 2.2); this.heat = mix(this.heat || 0, this.angry ? 1 : 0, 1 - Math.exp(-dt * 4));
      const g = f.group, w = smooth(0.6, 1.5, wide), t = this.t, s = [3.6, 7.2, 3.9, 4.0, 3.7][I] * mix(0.86, 1.12, w) * (1 + this.heat * 0.14), P = this.pos;
      const home = I === 1 ? V(mix(1.9, 5.2, w), 1.05, Z - 0.8) : V(mix(1.9, 5.4, w), (I === 4 ? mix(5.1, 5.9, w) : mix(6.9, 6.6, w)) + Math.sin(c * 1.4) * 0.3, Z), k = 1 - Math.min(1, t / 1.5), wild = this.heat * 0.07;
      if (this.mode === 'in') { const e = k * k * (1 + 1.6 * k) - Math.sin(Math.min(1, t / 1.5) * Math.PI) * 0.10; P.set(x + home.x + e * 11, home.y + (I === 1 ? 0 : e * 3), home.z - e * 5); if (I === 3) { P.x = x + home.x + Math.sin(k * 9) * k * 5; P.y = home.y + k * 7; } if (t > 1.6) this.mode = 'on'; } // the saucer drops in from above, swinging
      if (this.mode === 'on') P.set(x + home.x + this.hurt * 0.35 - this.lunge * 0.3 + Math.sin(c * 31) * wild, home.y + this.hurt * 0.25 + Math.sin(c * 37) * wild, home.z);
      const down = this.mode === 'down', turn = I === 0 ? -0.5 : I === 3 ? -0.9 : Math.PI + 0.62; let rx = Math.sin(c * 1.7) * 0.07, ry = turn + Math.sin(c * 0.9) * 0.08, rz = (I === 1 ? Math.sin(c * 1.9) * 0.05 : 0.08) + this.hurt * 0.18 - this.lunge * 0.12, sz = 1;
      if (down) {
        const end = () => { this.mode = null; g.visible = false; this.ui(null); };
        if (I === 4) f.char(smooth(0, 0.35, t)); if (I === 0 || I === 2 || I === 4) { // hangs in the air a moment, then drops like a stone
          const hang = 0.55; P.x += dt * (t < hang ? 3.6 : 2.2); if (t > hang) { this.vy = Math.max(-11, this.vy - 15 * dt); P.y += (this.sunk ? -1.3 : this.vy) * dt; } else this.vy = 0; ry += t > hang ? (t - hang) * 6 : 0; rz -= t > hang ? (t - hang) * 3.2 : Math.sin(t * 40) * 0.12;
          for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + t * 6; put('star', P.x + Math.cos(a) * s * 0.34 + (I ? -0.9 : 0.8), P.y + s * 0.34 + Math.sin(a * 2) * 0.1, P.z + 0.5 + Math.sin(a) * s * 0.34, 0.20, 0, a, t * 3); }
          if (P.y < 0.5 && !this.sunk) { this.sunk = true; this.splash(2.4); this.quake = 0.9; if (I === 0) { this.yolk.visible = true; this.yolk.position.set(P.x + 0.4, 0.06, P.z + 1.4); } } if (P.y < -3.5) end();
        } else if (I === 1) { // a burst balloon: round and round, shrinking, until it is gone
          this.a += dt * (5 + Math.sin(t * 7) * 6); const v = smooth(0.2, 0.6, t) * 7.5; P.x += (Math.cos(this.a) * v + 3.4) * dt; P.y = Math.max(0.6, P.y + (Math.sin(this.a) * v + 2.6 * smooth(0.3, 1, t)) * dt); sz = mix(1, 0.16, smooth(0.3, 2.5, t)) * (1 + Math.sin(t * 50) * 0.05); rz = this.a; if (t > 0.3 && Math.floor(t * 30) % 2) put('drop', P.x - Math.cos(this.a) * 0.9 * sz, P.y - Math.sin(this.a) * 0.9 * sz, P.z, 0.10); if (t > 2.7) { this.snd.pop(1.6); this.debris.burst(P, 10, 0.5); end(); }
        } else { // the saucer spins up and shoots off to become a star
          const up = smooth(0.7, 1.7, t); P.x += dt * 4.2; P.y = Math.min(9.6, P.y + dt * (up * 9)); P.z -= dt * up * 60; ry += t * t * 9; rz = Math.sin(t * 22) * 0.35 * (1 - up); if (t > 1.9) { const q = Math.max(0, 1 - Math.abs(t - 2.1) * 5); put('star', x + home.x + 1.2, 9.2, -6, q * 0.7, 0, 0, t * 4); if (!this.sunk) { this.sunk = true; this.snd.tone(2300, 2300, 1.1, 0.11); this.snd.tone(3450, 3450, 0.9, 0.05, 0.04); } g.visible = false; } if (t > 2.4) end();
        }
      }
      const sq = 1 + Math.sin(this.hurt * 12) * this.hurt * 0.14, flash = this.lunge * 0.07; g.position.copy(P); g.scale.set(s * (sq + flash) * sz, s * (2 - sq + flash) * sz, s * sq * sz); g.rotation.set(rx, ry, rz, 'YZX');
      const shock = down ? 1 : Math.min(1, this.shock * 1.6); for (const b of f.brows) { b.b.position.set(0, b.k * mix(1.05 - this.heat * 0.25, 1.75, shock), b.k * 0.42); b.b.rotation.z = b.s * mix(0.30 + this.heat * 0.28, -0.35, shock) * (I === 3 ? -1 : 1); b.g.scale.setScalar(1 + shock * 0.45); }
      if (I !== 1 && I < 3 && f.energy < 0.3 && !down) f.flap(); f.pose(dt * (I === 1 || I > 2 ? 1 : 0.55 + this.heat * 0.3), down ? -5 : 0, down ? 1 : 0, 0); // big wings beat slowly
      if (I === 1 && !down && Math.floor(c * 1.2) !== this.rip) { this.rip = Math.floor(c * 1.2); this.water.ripple(P.x - 1, P.z + 1.5, 0.7); }
      this.bubble_at = [P.x + (I === 1 ? -0.8 : 0), P.y + s * [0.42, 0.44, 0.40, 0.50, 0.62][I] * sz, P.z];
    }
    let sp = 0; for (const g of this.gates) {
      if (g.t < 0 || g.x < x - 9 - 8 * Math.max(0, wide - 1)) continue; const k = Math.min(1, g.t / FLY), e = 1 - (1 - k) ** 2; if (k === 0) continue; g.from ||= this.pos.clone().add(V(g.i === 0 ? -1.2 : g.i === 3 ? 0 : g.i === 4 ? -2.2 : -1.4, g.i === 4 ? 0.9 : g.i === 1 ? 1.6 : g.i === 3 ? -1 : 0, 0.8)); const hop = g.hatched ? Math.min(1, (g.t - g.hatched) * 5) : 0;
      if (g.i === 4) { const out = this.mode === 'down' ? Math.max(0, 1 - this.t * 3) : 1; if (out > 0) this.balls(g).forEach(([bx, by, r], j) => { const X = mix(g.from.x, bx, e), Y = mix(g.from.y, by, e), Z0 = mix(g.from.z, 0, e), rr = r * mix(0.3, 1, e) * out; put('fire', X, Y, Z0, rr * 1.12, g.t * 2 + j, 0, 0); for (let n = 0; n < 9; n++) { const u = (n * 0.618 + g.t * 1.7 + j * 0.3) % 1, a = n * 2.4 + j; put('ember', X + 0.5 + u * 2.8, Y + Math.sin(a) * r * (0.5 + u) + u * 0.5, Z0 + Math.cos(a) * r * (0.5 + u), (0.055 - u * 0.05) * out); } }); continue; }
      this.each(g, (bx, by, r, j) => {
        const [a, b, v] = g.rot[j % 12]; let px = mix(g.from.x, bx, e), py = mix(g.from.y, by, e) + Math.sin(k * Math.PI) * 1.1, pz = mix(g.from.z, 0, e), rr = r * mix(0.35, 1, e);
        if (g.i === 0) { const spin = (1 - e) * 7 * v + v * 0.25; if (g.hatched) put('chick', px, py + Math.sin(hop * Math.PI) * 0.12, pz, rr * 1.04, 0, Math.sin(g.t * 9 + a) * 0.25, Math.sin(g.t * 13 + a) * 0.13); else put('egg', px, py, pz, rr, spin, b, spin * 0.5 + (g.hot && k === 1 ? Math.sin(g.t * 46 + a) * 0.10 : 0)); }
        else if (g.i === 1) put('bubble', px, py + Math.sin(g.t * 2 + a) * 0.04, pz, rr);
        else if (g.i === 3) { const rock = Math.sin(g.t * 2.2 + a) * 0.3; if (g.hot || (j + g.k) % 3 === 0) put('cow', px, py, pz, rr * 1.12, rock * 0.6, (j % 2 ? 0 : Math.PI) + Math.sin(g.t + a) * 0.5 + (1 - e) * 9, rock); else put('hay', px, py, pz, rr * 1.08, 0, 0.35 + Math.sin(g.t + b) * 0.3, g.t * v * 1.6 + a); }
        else { const spin = g.t * v * 2.2, calm = g.hot ? 0 : 1; put((j + g.k) % 3 ? 'orange' : 'melon', px, py, pz, rr, (a + spin) * calm, b, spin * 0.6 * calm); if (g.hot) put('face', px, py, pz, rr, 0.05, -0.45 + Math.sin(g.t * 3 + a) * 0.12, Math.sin(g.t * 11 + a) * 0.12); }
      });
      if (g.i === 1 && sp < this.spouts.length) { const [top] = this.edges(g), o = this.spouts[sp++], lid = g.hot ? 0.42 : 0, h = Math.max(0.05, (top - 0.12) * smooth(0, 1, g.t / FLY)); o.visible = true; o.position.set(g.x, -0.05, 0); o.scale.set(1, Math.max(0.05, h - lid), 1); o.rotation.y = g.t * 2.4; if (lid && h > 0.5) put('duckling', g.x, h - 0.16 + Math.sin(g.t * 9) * 0.03, 0, 0.44, 0, -0.5 + Math.sin(g.t * 2) * 0.3, Math.sin(g.t * 7) * 0.16);
        for (let j = 0; j < 70; j++) { const u = (j * 0.618 + g.t * 1.25) % 1, a = j * 2.4, out = 0.12 + (j % 5) * 0.12, y = h - lid - 0.15 + u * (0.5 + (j % 3) * 0.2) - u * u * 2.3; if (y > 0) put('drop', g.x + Math.cos(a) * (0.12 + out * u * 1.6), y - 0.12, Math.sin(a) * (0.12 + out * u * 1.6), (j % 7 ? 0.018 + (j % 4) * 0.014 : 0.10) * (1 - u * 0.4)); } if (Math.floor(g.t * 2) !== g.rip) { g.rip = Math.floor(g.t * 2); this.water.ripple(g.x, 0, 0.6); } }
    }
    for (; sp < this.spouts?.length; sp++) this.spouts[sp].visible = false; if (this.streak) this.streak.offset.y = -(c * 1.1) % 2; if (this.yolk?.visible) { this.yolk.position.y = 0.06 + Math.sin(c * 2) * 0.03; this.yolk.rotation.y += dt * 0.3; this.yolk.position.x += dt * 0.5; }
    for (const n of NAMES) { const o = this[n]; if (!o) continue; o.visible = sets[n] > 0; o.count = sets[n]; o.instanceMatrix.needsUpdate = true; }
    // speech bubble
    const el = document.getElementById('say'), L = this.line; if (L) { L.t -= dt; if (L.t <= 0 || !camera || !this.bubble_at) { this.line = null; el.hidden = true; } else if (this.t > 0.7 || this.mode !== 'in') { if (el.textContent !== L.text) el.textContent = L.text; el.hidden = false; const W = innerWidth, hw = el.offsetWidth / 2 + 10, bird = (tv.set(x, 4.8, 0).project(camera).x * 0.5 + 0.5) * W + 34; tv.set(...this.bubble_at).project(camera); const clear = W >= 700 ? W / 2 + 85 + hw : Math.min(W - hw, bird + hw); /* never over the score or the player */ el.style.transform = `translate(${Math.max(clear, Math.min(W - hw, (tv.x * 0.5 + 0.5) * W))}px, ${Math.max(innerWidth < 700 && innerHeight > 480 ? 8.5 * innerHeight / 100 + 84 + el.offsetHeight : el.offsetHeight + 8, (0.5 - tv.y * 0.5) * innerHeight)}px) translate(-50%, -100%)`; } } else if (!el.hidden) el.hidden = true;
  }
  splash(a) { this.snd.splash(); this.debris.splash(this.pos.x, this.pos.z, a); this.water.ripple(this.pos.x, this.pos.z, 2.5); }
  ready() { for (const n of NAMES) this[n].count0 = this[n].count; }
  // Show everything for one frame while loading, so nothing has to be prepared in the middle of a run.
  warm(on) { for (const f of this.birds) f.group.visible = on; for (const g of this.spouts) g.visible = on; this.yolk.visible = on; for (const n of NAMES) { this[n].visible = on; this[n].count = on ? 1 : 0; } }
  ui(title, hint) { // name card, then a small energy bar
    const $ = id => document.getElementById(id), on = !!this.mode && this.mode !== 'down'; $('boss').hidden = !on; if (on) { $('bossname').textContent = this.kind.name; $('energy').firstElementChild.style.width = this.hp / FIGHT * 100 + '%'; }
    if (title === undefined) return; const c = $('card'); c.classList.remove('go'); if (!title) return; c.children[0].textContent = title; c.children[1].textContent = hint; void c.offsetWidth; c.classList.add('go');
  }
}
const tv = V(), ts = V();
