// Small pictures of flyers for the leaderboard. Scores carry only the flyer's recipe (ride, paint, hat...),
// and each player's device draws the picture from it. The recipe includes a thumbnail of the player's face only if
// they saved their selfie after the notice that it shows on the public leaderboard (see shop.js).
import * as THREE from 'three';
import { DAY_SUN as SUN, DAY_COLOR as SUN_COLOR } from './sky.js';
import { Flyer, RIDES, tidy } from './flyer.js';
import { loadImage } from './shop.js';

const N = 144, KEY = 'halcyon.pics2';
const safeFace = v => typeof v === 'string' && v.length < 12000 && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(v);
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length; };
export const recipe = c => { const { ride, a, b, c: c3, size, nose, wing, hat, eyes, rider } = tidy(c), r = v => Math.round(v * 100) / 100; return { ride, a, b, c: c3, size: r(size), nose: r(nose), wing: r(wing), hat, eyes, rider, ...(safeFace(c?.face) && { face: c.face }) }; };
export const rideName = c => RIDES[tidy(c).ride][0];

export class Portraits {
  constructor(renderer, env) {
    this.r = renderer; this.env = env; this.jobs = []; this.old = []; this.seen = new Map(); this.allowed = () => true;
    try { for (const [k, v] of JSON.parse(localStorage.getItem(KEY)) || []) if (typeof v === 'string' && v.startsWith('data:image/')) this.seen.set(k, Promise.resolve(v)); } catch {} this.done = [];
  }
  get(cfg) { const c = recipe(cfg), k = hash(JSON.stringify(c)); if (!this.seen.has(k)) this.seen.set(k, new Promise(ok => { this.jobs.push([c, k, ok]); this.run(); })); return this.seen.get(k); }
  stage() {
    const s = this.scene = new THREE.Scene(); s.environment = this.env; s.environmentIntensity = 1; const l = new THREE.DirectionalLight(SUN_COLOR, 4.6); // same light set-up as the game, so its shaders are reused
    l.castShadow = true; l.shadow.mapSize.set(512, 512); Object.assign(l.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 1, far: 9 }); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.01; l.target.position.set(0, 5, 0); l.position.copy(SUN).multiplyScalar(5).add(l.target.position); s.add(l, l.target);
    this.cam = new THREE.PerspectiveCamera(18, 1, 0.3, 50); this.rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, samples: 4 });
  }
  async run() {
    if (this.busy) return; this.busy = true;
    while (this.jobs.length) {
      await new Promise(r => setTimeout(r, 50)); if (!this.allowed()) { await new Promise(r => setTimeout(r, 300)); continue; } // never during a run
      const [c, k, ok] = this.jobs.shift(); try { const u = await this.draw(c); ok(u); this.done.push([k, u]); } catch (e) { console.error(e); this.seen.delete(k); ok(null); }
    }
    for (const f of this.old) { f.clear(f.group); } this.old = []; this.busy = false;
    try { const was = JSON.parse(localStorage.getItem(KEY)) || []; localStorage.setItem(KEY, JSON.stringify([...was, ...this.done].slice(-24))); } catch {} this.done = [];
  }
  async draw(c) {
    if (!this.scene) this.stage(); const f = new Flyer(this.scene, { ...c, trail: 'none' }, c.face ? await loadImage(c.face).catch(() => null) : null), { r, cam, rt } = this; this.old.push(f);
    f.group.position.y = 5; f.group.rotation.set(0.12, 0, 0.06); f.flap(); for (let i = 0; i < 6; i++) f.pose(0.03, 0.5, 0, 0);
    const high = f.rider ? 0.40 : c.hat !== 'none' ? 0.30 : 0.17, mid = (high - 0.17) / 2, span = Math.max(0.84, high + 0.36), d = span / 2 / Math.tan(Math.PI / 20), az = 0.62;
    cam.position.set(0.05 + Math.sin(az) * d, 5 + mid + d * 0.13, Math.cos(az) * d); cam.lookAt(0.05, 5 + mid, 0); cam.updateMatrixWorld();
    const col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), px = new Uint16Array(N * N * 4); r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.render(this.scene, cam); r.setRenderTarget(null); r.setClearColor(col, al); f.group.visible = false;
    await r.readRenderTargetPixelsAsync(rt, 0, 0, N, N, px);
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), im = g.createImageData(N, N), H = THREE.DataUtils.fromHalfFloat;
    const tone = v => { v = Math.max(0, v * 0.8); v = Math.min(1, v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14)); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = ((N - 1 - y) * N + x) * 4, o = (y * N + x) * 4, a = Math.min(1, H(px[i + 3])); if (a <= 0) continue; for (let q = 0; q < 3; q++) im.data[o + q] = tone(H(px[i + q]) / a); im.data[o + 3] = a * 255; }
    g.putImageData(im, 0, 0); return cv.toDataURL('image/png');
  }
}
