// The bosses themselves: who they are, how they move, and everything they throw. The rules of each fight are in fights.js.
// An attack is a "gate" at a place along the level. Getting past it scores a point and hurts the boss.
import * as THREE from 'three';
import { Flyer, fresh } from './flyer.js';
import { mat } from './craft.js';
import { Saucer, addEyes, addBrows, bossHat, chick, cow, hay, duckling, face, star, friedEgg } from './props.js';
import { hazed, shared } from './sky.js';
import { Dragon, fireGeometry, fireMaterial } from './dragon.js';
import { HEN, DUCK, TOUCAN, COW, DRAGON, STYLE, THROW, FLOOR, aim, plan, things, blast, path, BAT } from './fights.js';
import { noise, rng, smooth, mix } from './noise.js';

export const EVERY = 30, FIGHT = 8; // points between bosses, attacks in a fight
export const isBoss = i => i >= EVERY && i % EVERY < FIGHT; // is the i-th obstacle of a run a boss attack?
const ORDER = [0, 3, 4, 1, 2]; // who comes when: hen, cow, dragon, duck, toucan
export const kindAt = n => ORDER[(Math.floor(n / EVERY) - 1) % ORDER.length];
// The last three attacks of a fight are the angry ones.
export const KINDS = [
  { name: 'Big Bertha', hint: 'Dodge, or tap to swing your bat', end: 'Bertha is over easy', sound: 'hen', hat: 'helmet', cfg: { ...fresh('chicken'), a: '#a4501f', b: '#d9924a', size: 1.25, eyes: true }, say: ['My omelette revenge!', 'Eggs-cuse me?!', 'Now I’m hard-boiled!', 'I’ve flown the coop!'] },
  { name: 'Admiral Squeak', hint: 'Tap to jump. Tap twice to jump higher', end: 'The Admiral has sprung a leak', sound: 'duck', hat: 'captain', cfg: { ...fresh('duck'), size: 1.15, eyes: true }, say: ['Prepare to be squeaky clean!', 'Quack shot!', 'Ducklings, attack!', 'Pffffffbbbt!'] },
  { name: 'Tropical Tony', hint: 'Every flap fires a seed. Blast through!', end: 'Tony is seeing stars', sound: 'toucan', cfg: { ...fresh('toucan'), nose: 1.35, hat: 'propeller', eyes: true }, say: ['Toucan play that game!', 'Orange you scared?', 'This is bananas!', 'Mango down!'] },
  { name: 'Captain Moo', hint: 'Steer through the gaps', end: 'Captain Moo has left the barn', sound: 'cow', say: ['Take me to your feeder!', 'Mooo-ve it!', 'Udder destruction!', 'Beam me up! Beam me up!'] },
  { name: 'Lord Heartburn', hint: 'Weave around the fireballs', end: 'Lord Heartburn is burnt out', sound: 'dragon', say: ['I had the spicy nachos!', 'Pardon my breath!', 'EXTRA hot sauce!', 'I need an antacid…'] },
];
const NAMES = ['fire', 'ember', 'egg', 'chick', 'orange', 'melon', 'face', 'bubble', 'duckling', 'hay', 'cow', 'star', 'drop', 'dot'];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random;
const FLY = 0.8, Z = -5.2, SEA = -22; // seconds a throw takes, depth of most bosses, depth of the raft

function skin(w, h, f) { // small painted texture: f(u, v) gives [r, g, b] in 0..1
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = f(x / w, y / h), i = (y * w + x) * 4; for (let k = 0; k < 3; k++) im.data[i + k] = 255 * Math.min(1, Math.max(0, q[k])); im.data[i + 3] = q[3] === undefined ? 255 : 255 * Math.min(1, Math.max(0, q[3])); }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export class Boss {
  constructor(scene, snd, water, debris) {
    Object.assign(this, { scene, snd, water, debris, gates: [], ease: 1, pz: 0, mode: null, beaten: 0, t: 0, hurt: 0, hp: 0 }); this.pos = V(); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler();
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
    this.dot = inst(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), 120, false); this.fire = inst(fireGeometry(), fireMaterial(shared.uTime), 30, false); this.ember = inst(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.75, 0.1) }), 200, false);
    this.yolk = friedEgg(); this.yolk.visible = false; this.yolk.scale.setScalar(1.9); this.scene.add(this.yolk);
    // water skis, and the rope he tows you with
    this.rig = new THREE.Group(); const plank = new THREE.BoxGeometry(1.25, 0.035, 0.13, 12, 1, 1), pp = plank.attributes.position; for (let i = 0; i < pp.count; i++) { const u = pp.getX(i); if (u > 0.3) pp.setY(i, pp.getY(i) + (u - 0.3) ** 2 * 1.6); } plank.computeVertexNormals();
    for (const z of [-0.15, 0.15]) { const o = new THREE.Mesh(plank, mat(0xe8352c, { roughness: 0.25, clearcoat: 1 })), leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.36, 8), mat(0xffd23c, { roughness: 0.4 })); o.position.set(0.08, -0.52, z); leg.position.set(0, -0.34, z * 0.8); o.castShadow = leg.castShadow = true; this.rig.add(o, leg); }
    // the player's bat, held by the end of the handle
    const ash = mat(0xffffff, { vertexColors: true, roughness: 0.35, clearcoat: 0.6 }), bg = new THREE.LatheGeometry([[0.001, 0], [0.052, 0.005], [0.052, 0.03], [0.026, 0.06], [0.028, 0.34], [0.05, 0.56], [0.082, 0.82], [0.088, 1.02], [0.07, 1.12], [0.001, 1.15]].map(p => new THREE.Vector2(...p)), 24), bp = bg.attributes.position, bc = []; for (let i = 0; i < bp.count; i++) { const y = bp.getY(i), c = y < 0.36 ? [0.10, 0.10, 0.12] : y > 0.78 && y < 0.84 ? [0.75, 0.08, 0.05] : [0.78, 0.50, 0.24]; bc.push(...c); } bg.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
    this.bat = new THREE.Mesh(bg, ash); this.bat.castShadow = true; this.bat.frustumCulled = false; this.bat.visible = false; this.scene.add(this.bat); this.swung = 9; this.home = [];
    // the raft and its slingshot
    const wood = mat(0x8a5a30, { roughness: 0.85 }), log = (r, l) => new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.12, l, 14), wood), raft = this.raft = new THREE.Group();
    for (let i = 0; i < 7; i++) { const o = log(0.34, 8.4); o.rotation.z = Math.PI / 2; o.position.set(1.4 + (i % 2) * 0.25, 0.22, (i - 3) * 0.66); raft.add(o); } for (const x of [-1.6, 4.4]) { const o = log(0.12, 4.8); o.rotation.x = Math.PI / 2; o.position.set(x, 0.62, 0); raft.add(o); }
    const limb = (a, b, r) => { const o = log(r, a.distanceTo(b)); o.position.lerpVectors(a, b, 0.5); o.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); raft.add(o); }; const fork = V(0, 2.5, 0); this.tips = [V(-0.95, 4.5, 0.2), V(0.95, 4.5, 0.2)]; limb(V(0, 0.3, 0), fork, 0.27); for (const t of this.tips) limb(fork, t, 0.2);
    this.bands = [0, 1].map(() => { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 8).translate(0, 0.5, 0), mat(0xc22f25, { roughness: 0.6 })); raft.add(o); return o; }); raft.traverse(o => { o.frustumCulled = false; if (o.isMesh) o.castShadow = true; }); raft.visible = false; this.scene.add(raft);
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 6).translate(0, 0.5, 0), mat(0xfff3c4, { roughness: 0.8 })); this.rope.frustumCulled = false; this.rig.visible = this.rope.visible = false; this.scene.add(this.rig, this.rope); this.seeds = []; this.last = { z: 0 };
    await step(1);
  }
  get kind() { return KINDS[this.i]; }
  // How the player moves right now: 'tilt', 'ski', 'seeds', or nothing special.
  get style() { const m = this.mode; return m === 'on' || (m === 'in' && this.t > 0.5) || (m === 'down' && this.i === COW && this.t < 1.5) ? STYLE[this.i] : undefined; }
  reset() { this.mode = null; this.gates.length = this.seeds.length = 0; this.last.z = 0; this.home.length = 0; this.beaten = 0; this.angry = false; this.line = null; this.yolk.visible = this.raft.visible = false; this.rode = false; for (const f of this.birds) f.group.visible = false; this.draw(0); this.ui(null); }
  // Called while the level is being laid out, well before the fight starts.
  add(x, mid, index) { const i = kindAt(index), k = index % EVERY, g = { hot: k >= FIGHT - 3, x, mid, i, t: -1, k, ph: R() * 6.28, done: false, near: 9, rot: Array.from({ length: 12 }, () => [R() * 6, R() * 6, R() * 2 - 1]) }; plan(g, this.last, this.ease); this.gates.push(g); }
  swing() { if (this.swung < BAT.rest) return; this.swung = 0; this.snd.hiss(500, 1700, 0.13, 0.16); }
  seed(x, y) { if (this.seeds.length < 12) this.seeds.push({ x: x + 0.5, y: y + 0.05, t: 0 }); this.snd.tone(900, 420, 0.07, 0.10, 0, 'triangle'); }
  say(i, secs = 1.9) { this.line = { text: this.kind.say[i], t: this.i === DRAGON && i ? 1.3 : secs }; }
  enter(n) { this.i = kindAt(n); this.knocks = 0; this.swung = 9; this.batted = false; this.angry = false; this.shock = 0; this.spinA = 0; this.yolk.visible = false; this.say(0, 2.4); this.snd.stinger(); this.quake = 1; this.mode = 'in'; this.t = 0; this.hp = FIGHT; this.hurt = 0; this.vy = 0; this.birds.forEach((f, i) => { f.group.visible = i === this.i; f.char?.(0); }); this.snd.boss(this.kind.sound, 'in'); this.ui(this.kind.name, this.kind.hint); }
  // One attack dodged.
  hit() {
    this.hp--; this.hurt = this.shock = 1; if (this.hp > 0) { if (this.hp === 3) { this.angry = true; this.quake = 0.8; this.snd.rage(); this.snd.boss(this.kind.sound, 'rage'); this.say(2); } else { this.snd.boss(this.kind.sound, 'hurt'); if (this.hp === 6) this.say(1); } this.ui(); return; }
    this.angry = false; this.line = null; this.quake = 1; if (this.i !== DUCK) this.snd.whistle(1.2, 0.45);
    this.mode = 'down'; this.t = 0; this.beaten++; this.vy = 3; this.size = 1; this.a = 2.2; this.sunk = false; this.snd.boss(this.kind.sound, 'down'); this.snd.win(); this.debris.burst(this.pos, 26, 0.5); this.ui(this.kind.end, `“${this.kind.say[3]}”`); }
  // Is there anything solid here? Also remembers how close each attack came.
  hits(x, y, r, z = 0) {
    if (this.mode === 'down') return false; for (const g of this.gates) { if (g.t < FLY * 0.7 || g.x < x - 4) continue; for (const [what, bx, by, bz, br] of things(g, this.px, this.clock, this.ease)) { if (Math.abs(bx - x) > 1.6) continue; const q = Math.hypot(bx - x, (by - y) / (what === 'egg' ? 1.2 : 1), bz - z) - br * (what === 'fire' ? 0.80 : 0.86) - r; if (q < 0) return true; g.near = Math.min(g.near, q); } }
    return false;
  }
  // Fixed step. Returns the attacks that were just passed.
  tick(dt, x, y = 5) {
    this.px = x; this.clock = (this.clock || 0) + dt; const out = [];
    for (const g of this.gates) {
      if (g.t < 0 && g.x - x < THROW(g.i) && this.mode) { g.t = 0; aim(g, y, this.ease, [this.slingX ?? 3.7, 4.3, SEA]); if (g.i === HEN) { this.snd.tone(140, 620, 0.16, 0.26, 0, 'triangle'); this.snd.hiss(700, 2400, 0.22, 0.25); this.twang = 1; } this.snd.boss(KINDS[g.i].sound, 'throw'); this.birds[g.i].flap(); this.lunge = 1; }
      else if (g.t >= 0) g.t += dt;
      if (g.i === HEN && g.list && this.swung < BAT.hit && this.mode === 'on' && !g.done) for (const [what, bx, by, bz, br, q] of things(g, x, this.clock, this.ease)) if (bx > x - 0.2 && Math.abs(bz) < 1.2 && Math.hypot(bx - x - 0.4, by - y) - br < BAT.reach / this.ease) { // cracked it
        q.taken = true; this.knocks++; this.snd.tone(1250, 420, 0.07, 0.3, 0, 'square'); this.snd.hiss(3200, 900, 0.08, 0.4); this.pow.burst(bx - 0.3, by, 20, '#fff2c0', 4); this.quake = 0.45; if (what === 'self') { this.batted = true; g.done = true; out.push(g); } else this.home.push({ what, x: bx, y: by, r: br, t: 0 }); this.onKnock?.(this.knocks, what === 'self'); }
      if (!g.done && g.x < x - (g.i === HEN ? 1.5 : 0)) { g.done = true; out.push(g); }
    }
    this.swung += dt; for (const q of [...this.home]) if ((q.t += dt) > 0.5) { this.home.splice(this.home.indexOf(q), 1); if (this.mode === 'on' && !this.rode) { this.hurt = this.shock = 1; this.snd.tone(420, 120, 0.16, 0.2, 0, 'triangle'); this.snd.boss('hen', 'hurt'); this.pow.burst(this.pos.x, this.pos.y + 1, 14, '#ffd35a', 3); } }
    for (const q of [...this.seeds]) { q.t += dt; q.x += dt * 17; let dead = q.t > 0.75; if (!dead && this.mode === 'on') for (const g of this.gates) { if (g.i !== TOUCAN || g.t < FLY * 0.7 || q.x < g.x - 0.6 || q.x > g.x + 0.6) continue; const b = blast(g, q.x, q.y, x, this.clock, this.ease); if (!b) continue; dead = true; if (b.hard) { this.snd.tone(1900, 1700, 0.08, 0.10); this.pow.burst(q.x - 0.3, q.y, 5, '#e8ffd0', 1.6); } else { this.snd.pop(0.8 + R() * 0.5); this.snd.hiss(1800, 500, 0.14, 0.16); this.pow.burst(q.x, q.y, 16, '#ffab2e', 3.4); } break; } if (dead) this.seeds.splice(this.seeds.indexOf(q), 1); }
    while (this.gates.length && this.gates[0].x < x - 20) this.gates.shift(); return out;
  }
  // Every drawn frame: the boss itself, then everything it has thrown. `wide` is the camera's shape, `vis` how far we can see ahead.
  draw(dt, x = 0, wide = 1, camera = null) {
    const f = this.birds[this.i], c = this.clock || 0; let stars = 0; const I = this.i;
    const sets = Object.fromEntries(NAMES.map(n => [n, 0])), put = (name, px, py, pz, r, a = 0, b = 0, cc = 0, sq = 0) => { const o = this[name]; if (sets[name] >= o.count0) return; this.m.compose(tv.set(px, py, pz), this.q.setFromEuler(this.e.set(a, b, cc)), ts.set(r * (1 + sq), r * (1 - sq), r * (1 + sq))); o.setMatrixAt(sets[name]++, this.m); };
    if (this.mode && f) {
      this.t += dt; this.hurt = Math.max(0, this.hurt - dt * 2.6); this.shock = Math.max(0, (this.shock || 0) - dt * 1.1); this.lunge = Math.max(0, (this.lunge || 0) - dt * 2.2); this.heat = mix(this.heat || 0, this.angry ? 1 : 0, 1 - Math.exp(-dt * 4));
      const g = f.group, w = smooth(0.6, 1.5, wide), t = this.t, s = [5.0, 7.2, 3.9, 7.0, 3.7][I] * mix(0.86, 1.12, w) * (1 + this.heat * 0.14), P = this.pos;
      const home = I === COW ? V(19, 7.4 + Math.sin(c * 1.4) * 0.3, Math.sin(c * 0.8) * 1.6) : I === HEN ? V(mix(6.6, 11.5, w), 2.35 + Math.abs(Math.sin(c * 3)) * 0.12 + this.lunge * 0.9, SEA) : I === DUCK ? V(mix(2.5, 6.0, w), 1.05, Z - 0.8) : V(mix(1.9, 5.4, w), (I === 4 ? mix(5.1, 5.9, w) : mix(6.9, 6.6, w)) + Math.sin(c * 1.4) * 0.3, Z), k = 1 - Math.min(1, t / 1.5), wild = this.heat * 0.07;
      if (this.mode === 'in') { const e = k * k * (1 + 1.6 * k) - Math.sin(Math.min(1, t / 1.5) * Math.PI) * 0.10; P.set(x + home.x + e * 11, home.y + (I === 1 ? 0 : e * 3), home.z - e * 5); if (I === COW) { P.x = x + home.x; P.z = home.z + Math.sin(k * 9) * k * 7; P.y = home.y + k * 9; } if (t > 1.6) this.mode = 'on'; } // the saucer drops in from above, swinging
      if (this.mode === 'on') P.set(x + home.x + this.hurt * 0.35 - this.lunge * 0.3 + Math.sin(c * 31) * wild, home.y + this.hurt * 0.25 + Math.sin(c * 37) * wild, home.z);
      if (I === HEN && !(this.mode === 'down')) { // the raft keeps pace; for the last shot she is the shot
        this.slingX = home.x - 2.9; this.raft.visible = true; this.raft.position.set(P.x - 2.9 - (this.mode === 'on' ? this.hurt * 0.35 - this.lunge * 0.3 : 0), Math.sin(c * 1.7) * 0.06, SEA); this.raft.rotation.z = Math.sin(c * 1.3) * 0.015; if (Math.floor(c * 1.5) !== this.rip) { this.rip = Math.floor(c * 1.5); this.water.ripple(this.raft.position.x - 2, SEA + 1.5, 1.1); }
        const last = this.gates.find(q => q.i === HEN && q.k === FIGHT - 1), q = last?.list?.[0]; this.rode = !!q; if (q && !q.taken) { const [x1, y1, z1] = path(q, 1 - (last.x - this.px) / THROW(HEN)); P.set(x + x1, y1, z1); }
        else if (last && this.hp === 1 && last.x - this.px < THROW(HEN) + 5) { const j = smooth(5, 1.5, last.x - this.px - THROW(HEN)); P.x = mix(P.x, x + this.slingX, j); P.y += j * 1.6 + Math.sin(j * Math.PI) * 1.6; P.z -= j * 1.2; } // hops into the sling
        this.twang = Math.max(0, (this.twang || 0) - dt * 2.2); const next = this.gates.find(q => q.i === HEN && q.t < 0), pull = next && this.mode === 'on' ? smooth(7, 0.8, next.x - this.px - THROW(HEN)) : 0, pz = -pull * 2.2 + Math.sin(this.twang * 26) * this.twang * 0.7, pouch = tv.set(0, 4.3 - pull * 0.7, pz).clone(); this.bands.forEach((o, n) => { const A = this.tips[n]; o.position.copy(A); ts.copy(pouch).sub(A); o.scale.set(1, ts.length(), 1); o.quaternion.setFromUnitVectors(UP, ts.normalize()); });
        if (pull > 0.05 && next.k < FIGHT - 1) put(next.k === 1 || next.k === 3 || next.k > 4 ? 'chick' : 'egg', this.raft.position.x, pouch.y + 0.1, SEA + pz, 0.5 * Math.min(1, pull * 4), 0, -0.9, 0);
      } else if (this.raft && I === HEN && this.raft.position.x < x - 16) this.raft.visible = false;
      const down = this.mode === 'down', turn = I === HEN ? -0.5 : I === COW ? Math.PI : I === DUCK ? -0.35 : Math.PI + 0.62; let rx = Math.sin(c * 1.7) * 0.07, ry = turn + Math.sin(c * 0.9) * 0.08 - (this.rode && I === HEN && !down ? c * 9 : 0), rz = (I === 1 ? Math.sin(c * 1.9) * 0.05 : 0.08) + this.hurt * 0.18 - this.lunge * 0.12, sz = this.rode && I === HEN ? 0.62 : 1;
      if (down) {
        const end = () => { this.mode = null; g.visible = false; this.ui(null); };
        if (I === 4) f.char(smooth(0, 0.35, t)); if (I === 0 || I === 2 || I === 4) { // hangs in the air a moment, then drops like a stone
          const hang = 0.55; if (this.batted && I === HEN && t < 1.1) { P.x += dt * 9; P.y += dt * 7; } P.x += dt * (I === HEN ? 8.2 : t < hang ? 3.6 : 2.2); if (I === HEN && P.z > -7) P.z -= dt * 7; /* she bounces off thin air and tumbles past */ if (t > hang) { this.vy = Math.max(-11, this.vy - 15 * dt); P.y += (this.sunk ? -1.3 : this.vy) * dt; } else this.vy = 0; ry += t > hang ? (t - hang) * 6 : 0; rz -= t > hang ? (t - hang) * 3.2 : Math.sin(t * 40) * 0.12;
          for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + t * 6; put('star', P.x + Math.cos(a) * s * 0.34 + (I ? -0.9 : 0.8), P.y + s * 0.34 + Math.sin(a * 2) * 0.1, P.z + 0.5 + Math.sin(a) * s * 0.34, 0.20, 0, a, t * 3); }
          if (P.y < 0.5 && !this.sunk) { this.sunk = true; this.splash(2.4); this.quake = 0.9; if (I === 0) { this.yolk.visible = true; this.yolk.position.set(P.x + 0.4, 0.06, P.z + 1.4); } } if (P.y < -3.5) end();
        } else if (I === 1) { // a burst balloon: round and round, shrinking, until it is gone
          this.a += dt * (5 + Math.sin(t * 7) * 6); const v = smooth(0.2, 0.6, t) * 7.5; P.x += (Math.cos(this.a) * v + 3.4) * dt; P.y = Math.max(0.6, P.y + (Math.sin(this.a) * v + 2.6 * smooth(0.3, 1, t)) * dt); sz = mix(1, 0.16, smooth(0.3, 2.5, t)) * (1 + Math.sin(t * 50) * 0.05); rz = this.a; if (t > 0.3 && Math.floor(t * 30) % 2) put('drop', P.x - Math.cos(this.a) * 0.9 * sz, P.y - Math.sin(this.a) * 0.9 * sz, P.z, 0.10); if (t > 2.7) { this.snd.pop(1.6); this.debris.burst(P, 10, 0.5); end(); }
        } else { // the saucer spins up and shoots off to become a star
          const up = smooth(0.7, 1.7, t); P.x += dt * (4.2 + up * 90); P.y += dt * up * 16; ry += t * t * 9; rz = Math.sin(t * 22) * 0.35 * (1 - up); if (t > 1.5) { const q = Math.max(0, 1 - Math.abs(t - 1.7) * 5); put('star', P.x, P.y, P.z, q * 5, 0, -Math.PI / 2, t * 4); if (!this.sunk) { this.sunk = true; this.snd.tone(2300, 2300, 1.1, 0.11); this.snd.tone(3450, 3450, 0.9, 0.05, 0.04); } g.visible = false; } if (t > 2.0) end();
        }
      }
      const sq = 1 + Math.sin(this.hurt * 12) * this.hurt * 0.14, flash = this.lunge * 0.07; g.position.copy(P); g.scale.set(s * (sq + flash) * sz, s * (2 - sq + flash) * sz, s * sq * sz); g.rotation.set(rx, ry, rz, 'YZX');
      const shock = down ? 1 : Math.min(1, this.shock * 1.6); for (const b of f.brows) { b.b.position.set(0, b.k * mix(1.05 - this.heat * 0.25, 1.75, shock), b.k * 0.42); b.b.rotation.z = b.s * mix(0.30 + this.heat * 0.28, -0.35, shock) * (I === 3 ? -1 : 1); b.g.scale.setScalar(1 + shock * 0.45); }
      if (I !== 1 && I < 3 && f.energy < 0.3 && !down) f.flap(); f.pose(dt * (I === 1 || I > 2 ? 1 : 0.55 + this.heat * 0.3), down ? -5 : 0, down ? 1 : 0, 0); // big wings beat slowly
      if (I === 1 && !down && Math.floor(c * 1.2) !== this.rip) { this.rip = Math.floor(c * 1.2); this.water.ripple(P.x - 1, P.z + 1.5, 0.7); }
      this.bubble_at = [P.x + (I === 1 ? -0.8 : 0), P.y + s * [0.42, 0.44, 0.40, 0.50, 0.62][I] * sz, P.z];
    }
    for (const g of this.gates) {
      if (g.t < 0 || g.x < x - 9 - 8 * Math.max(0, wide - 1)) continue; const k = Math.min(1, g.t / FLY), e = 1 - (1 - k) ** 2, out = this.mode === 'down' && I !== TOUCAN ? Math.max(0, 1 - this.t * 3) : 1; if (k === 0 || out <= 0) continue;
      g.from ||= this.pos.clone().add([V(-1.2, 0, 0.8), V(-2, 0, 0.8), V(-1.4, 0, 0.8), V(0, -1, 0), V(-2.2, 0.9, 0.8)][g.i]);
      things(g, this.px, c, this.ease).forEach(([what, bx, by, bz, r], j) => {
        if (what === 'self') return; if (g.i === HEN) { const p = [bx, by, bz], sp = g.t * 7; if (what === 'egg') put('egg', ...p, r, 0, j, sp); else put('chick', ...p, r * 1.1, 0, Math.PI, Math.sin(g.t * 20 + j) * 0.25); return; }
        const [a, b, v] = g.rot[j % 12], arc = g.i === DRAGON ? 0 : Math.sin(k * Math.PI) * 1.1, X = mix(g.from.x, bx, e), Y = mix(g.from.y, by, e) + arc, Z0 = mix(g.from.z, bz, e), rr = r * mix(0.35, 1, e) * out;
        if (what === 'fire') { put('fire', X, Y, Z0, rr * 1.12, g.t * 2 + j, 0, 0); for (let n = 0; n < 9; n++) { const u = (n * 0.618 + g.t * 1.7 + j * 0.3) % 1, a = n * 2.4 + j; put('ember', X + 0.5 + u * 2.8, Y + Math.sin(a) * r * (0.5 + u) + u * 0.5, Z0 + Math.cos(a) * r * (0.5 + u), (0.055 - u * 0.05) * out); } }
        else if (what === 'bubble') put('bubble', X, Y, Z0, rr);
        else if (what === 'duckling') { put('duckling', X, Y + Math.sin(g.t * 7 + j) * 0.04, Z0, rr * 1.12, 0, Math.PI + 0.35 + Math.sin(g.t * 2 + a) * 0.2, Math.sin(g.t * 7 + a) * 0.14); if (by < 0.6 && Math.floor(g.t * 2 + j) !== g['r' + j]) { g['r' + j] = Math.floor(g.t * 2 + j); this.water.ripple(bx, 0, 0.35); } }
        else if (what === 'cow') { const rock = Math.sin(g.t * 2.2 + a) * 0.25; put('cow', X, Y, Z0, rr * 1.12, rock * 0.6, Math.PI / 2 + (j % 2 ? 0.3 : -0.3) + (1 - e) * 9, rock); }
        else if (what === 'hay') put('hay', X, Y, Z0, rr * 1.06, 0, Math.PI / 2 + Math.sin(g.t + b) * 0.3, g.t * v * 1.6 + a);
        else { const spin = g.t * v * 2.2; put(what === 'face' ? 'orange' : what, X, Y, Z0, rr, what === 'face' ? 0 : a + spin, b, 0); if (what === 'face') put('face', X, Y, Z0, rr, 0.05, -0.45 + Math.sin(g.t * 3 + a) * 0.12, Math.sin(g.t * 11 + a) * 0.12); }
      });
    }
    if (this.mode === 'on' && I === HEN) for (const g of this.gates) if (g.i === HEN && g.t >= 0) for (const q of g.list) for (let n = 0; n < 22; n++) { const u = n / 21, s = Math.max(q.s ?? 0, 0) + 0.05 + u * (1.12 - (q.s ?? 0)); if (s > 1.12 || s < 0.3 || q.taken || (q.s ?? 0) > 1) continue; const [X, Y, Z0] = path(q, s); put('dot', x + X, Y, Z0, 0.055 * Math.min(1, g.t * 4)); } // dotted lines show where each shot is going
    for (const q of this.home || []) { const k = q.t / 0.5; put(q.what, mix(q.x, this.pos.x, k), mix(q.y, this.pos.y + 1, k) + Math.sin(k * Math.PI) * 2.2, mix(0, this.pos.z, k * k), q.r, 0, 0, -k * 26); }
    if (this.bat) { this.bat.visible = !!camera && this.style === 'bat'; if (this.bat.visible) { const t = this.swung, a = t < 0.13 ? mix(0.9, -2.5, smooth(0, 0.13, t)) : mix(-2.5, 0.9, smooth(0.2, BAT.rest, t)), y = this.py ?? 5, k = this.small ?? 1; this.bat.position.set(x + 0.12 * k, y - 0.02, 0.34 * k); this.bat.rotation.set(0.12, 0, a); this.bat.scale.setScalar(0.95 * k); if (t < 0.2) for (let n = 0; n < 9; n++) { const b = a + n * 0.16; if (b < 0.9) put('dot', x + 0.12 - Math.sin(b) * 1.02, y + Math.cos(b) * 1.02, 0.34, 0.045 * (1 - n / 9)); } } }
    for (const q of this.seeds || []) for (let n = 0; n < 4; n++) put('ember', q.x - n * 0.16, q.y, 0, 0.10 - n * 0.02);
    if (this.rig) { const ski = !!camera && this.style === 'ski'; this.rig.visible = this.rope.visible = ski; if (ski) { const y = this.py ?? 1, up = y - FLOOR; this.rig.position.set(x, y, 0); this.rig.rotation.z = Math.min(0.3, up * 0.16); tv.set(x + 0.42, y + 0.02, 0); ts.set(this.pos.x - 1.6, 1.6, this.pos.z + 1).sub(tv); const L = ts.length(); this.rope.position.copy(tv); this.rope.scale.set(1, L, 1); this.rope.quaternion.setFromUnitVectors(UP, ts.normalize());
      if (up < 0.05) for (let n = 0; n < 26; n++) { const u = (n * 0.618 + c * 2.6) % 1, sd = n % 2 ? 1 : -1; put('drop', x - 0.3 - u * 1.5, 0.12 + u * (0.5 + (n % 4) * 0.16) * (1 - u) * 3, sd * (0.15 + u * 0.55), (0.02 + (n % 3) * 0.014) * (1 - u * 0.5)); } } }
    if (this.yolk?.visible) { this.yolk.position.y = 0.06 + Math.sin(c * 2) * 0.03; this.yolk.rotation.y += dt * 0.3; this.yolk.position.x += dt * 0.5; }
    for (const n of NAMES) { const o = this[n]; if (!o) continue; o.visible = sets[n] > 0; o.count = sets[n]; o.instanceMatrix.needsUpdate = true; }
    // speech bubble
    const el = document.getElementById('say'), L = this.line; if (L) { L.t -= dt; if (L.t <= 0 || !camera || !this.bubble_at) { this.line = null; el.hidden = true; } else if (this.t > 0.7 || this.mode !== 'in') { if (el.textContent !== L.text) el.textContent = L.text; el.hidden = false; const W = innerWidth, hw = el.offsetWidth / 2 + 10, bird = (tv.set(x, 4.8, 0).project(camera).x * 0.5 + 0.5) * W + 34 - (this.i === COW ? 9999 : 0); tv.set(...this.bubble_at).project(camera); const clear = this.i === COW ? hw : W >= 700 ? W / 2 + 85 + hw : Math.min(W - hw, bird + hw); /* never over the score or the player */ el.style.transform = `translate(${Math.max(clear, Math.min(W - hw, (tv.x * 0.5 + 0.5) * W))}px, ${Math.max(innerWidth < 700 && innerHeight > 480 ? 8.5 * innerHeight / 100 + 84 + el.offsetHeight : el.offsetHeight + 8, this.i === HEN ? 0 : (0.5 - tv.y * 0.5) * innerHeight)}px) translate(-50%, -100%)`; } } else if (!el.hidden) el.hidden = true;
  }
  splash(a) { this.snd.splash(); this.debris.splash(this.pos.x, this.pos.z, a); this.water.ripple(this.pos.x, this.pos.z, 2.5); }
  ready() { for (const n of NAMES) this[n].count0 = this[n].count; }
  // Show everything for one frame while loading, so nothing has to be prepared in the middle of a run.
  warm(on) { for (const f of this.birds) f.group.visible = on; this.rig.visible = this.rope.visible = this.raft.visible = this.bat.visible = on; this.yolk.visible = on; for (const n of NAMES) { this[n].visible = on; this[n].count = on ? 1 : 0; } }
  ui(title, hint) { // name card, then a small energy bar
    const $ = id => document.getElementById(id), on = !!this.mode && this.mode !== 'down'; $('boss').hidden = !on; if (on) { $('bossname').textContent = this.kind.name; $('energy').firstElementChild.style.width = this.hp / FIGHT * 100 + '%'; }
    if (title === undefined) return; const c = $('card'); c.classList.remove('go'); if (!title) return; c.children[0].textContent = title; c.children[1].textContent = hint; void c.offsetWidth; c.classList.add('go');
  }
}
const tv = V(), ts = V(), UP = V(0, 1, 0);
