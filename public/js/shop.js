// The creator screen, and the selfie fitter. The full photo never leaves this browser. A small thumbnail of the
// fitted face goes out with a high score, and only for selfies saved after the notice below was shown.
import { RIDES, HATS, TRAILS, fresh, tidy } from './flyer.js';
const $ = id => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const load = k => { try { return localStorage.getItem(k); } catch { return null; } }, save = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } };
export function savedFlyer() { try { return tidy(JSON.parse(load('halcyon.flyer'))); } catch { return fresh(); } }
export const loadImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
export async function savedFace() { const s = load('halcyon.face'); if (!s?.startsWith('data:image/')) return null; try { return await loadImage(s); } catch { return null; } }

const NOTICE = 'Your face will show on the public leaderboard when you set a high score.';
const PAINT = ['#1690b8', '#2c4fd0', '#7a3fc4', '#e0418a', '#f0667e', '#d3261f', '#f08a1c', '#ffc91f', '#6fbf3a', '#1f8f6a', '#7a4a22', '#f3ecdf', '#8d9aa6', '#15181f'];
const TABS = { ride: 'Flyer', shape: 'Shape', paint: 'Paint', fun: 'Extras', you: 'You' };

export class Shop {
  constructor(cfg, face, onChange, onClose) {
    this.cfg = cfg; this.face = face; this.onChange = onChange; this.tab = 'ride'; let wait;
    this.change = (p, now = true) => { Object.assign(this.cfg, p); save('halcyon.flyer', JSON.stringify(this.cfg)); clearTimeout(wait); wait = setTimeout(() => onChange(this.cfg, this.face), now ? 0 : 90); };
    for (const [k, t] of Object.entries(TABS)) { const b = el('button', '', t); b.dataset.k = k; b.onclick = () => { this.tab = k; this.draw(); }; $('tabs').append(b); }
    $('surprise').onclick = () => { const R = a => a[Math.random() * a.length | 0], f = (a, b) => a + Math.random() * (b - a), ride = R(Object.keys(RIDES).filter(r => r !== this.cfg.ride)); this.change({ ride, a: R(PAINT), b: R(PAINT), c: R(PAINT), size: f(0.85, 1.3), nose: f(0.7, 1.7), wing: f(0.8, 1.3), hat: R(Object.keys(HATS)), eyes: Math.random() < 0.45, trail: R(Object.keys(TRAILS)), rider: !!this.face || Math.random() < 0.5 }); this.draw(); };
    $('facenote').textContent = NOTICE; this.thumb = face && load('halcyon.faceok') ? this.shrink(face) : null; $('done').onclick = onClose; this.fitter();
  }
  wear(c) { Object.assign(this.cfg, tidy({ trail: this.cfg.trail, ...c })); save('halcyon.flyer', JSON.stringify(this.cfg)); this.onChange(this.cfg, this.face); } // a returning player's flyer
  draw() {
    for (const b of $('tabs').children) b.setAttribute('aria-pressed', String(b.dataset.k === this.tab));
    const c = this.cfg, p = $('pane'), R = RIDES[c.ride], chips = (o, now, pick) => { const d = el('div', 'chips'); for (const [k, t] of Object.entries(o)) { const b = el('button', '', t); b.setAttribute('aria-pressed', String(k === String(now))); b.onclick = () => { pick(k); this.draw(); }; d.append(b); } return d; };
    const feathers = ['kingfisher', 'toucan', 'flamingo', 'owl', 'chicken'].includes(c.ride), craft = ['paper', 'biplane', 'jet'].includes(c.ride); p.replaceChildren();
    if (this.tab === 'ride') p.append(chips(Object.fromEntries(Object.entries(RIDES).map(([k, v]) => [k, v[0]])), c.ride, k => { const f = fresh(k); this.change({ ride: k, a: f.a, b: f.b, c: f.c }); }));
    if (this.tab === 'shape') for (const [k, t, lo, hi] of [['size', 'Chubbiness', 0.8, 1.35], ['nose', craft ? 'Nose' : 'Beak', 0.6, 1.8], ['wing', 'Wings', 0.75, 1.35]]) { const l = el('label', 'slide', t), i = el('input'); i.type = 'range'; i.id = 's-' + k; i.min = lo; i.max = hi; i.step = 0.01; i.value = c[k]; i.oninput = () => this.change({ [k]: +i.value }, false); l.append(i); p.append(l); }
    if (this.tab === 'paint') ['a', 'b', 'c'].forEach((k, n) => { if (!R[4][n]) return; const d = el('div', 'paint'); d.append(el('span', '', R[4][n])); const row = el('div', 'dots'); for (const h of [R[n + 1], ...PAINT.filter(x => x !== R[n + 1])]) { const b = el('button'); b.style.background = h; b.ariaLabel = `${R[4][n]} ${h}`; b.setAttribute('aria-pressed', String(h === c[k])); b.onclick = () => { this.change({ [k]: h }); for (const o of row.children) o.setAttribute?.('aria-pressed', String(o === b)); }; row.append(b); } const own = el('input'); own.type = 'color'; own.id = 'c-' + k; own.value = c[k]; own.ariaLabel = `${R[4][n]}, any colour`; own.oninput = () => this.change({ [k]: own.value }, false); row.append(own); d.append(row); p.append(d); });
    if (this.tab === 'fun') p.append(chips(HATS, c.hat, hat => this.change({ hat })), chips({ false: 'Normal eyes', true: 'Googly eyes' }, c.eyes, k => this.change({ eyes: k === 'true' })), chips(TRAILS, c.trail, trail => this.change({ trail })));
    if (this.tab === 'you') {
      const d = el('div', 'chips'), add = (t, f) => { const b = el('button', '', t); b.onclick = f; d.append(b); return b; };
      add(this.face ? 'Take a new selfie' : 'Take a selfie', () => this.camera()).className = 'go'; add('Choose a photo', () => $('pick').click());
      if (this.face) add('Remove my photo', () => { this.face = this.thumb = null; save('halcyon.face', null); save('halcyon.faceok', null); this.onRemove?.(); this.change({}); this.draw(); });
      p.append(d); if (!craft || !this.face) p.append(chips(craft ? { false: 'No pilot', true: 'Cartoon pilot' } : { false: 'No rider', true: this.face ? 'Ride along' : 'Cartoon rider' }, c.rider, k => this.change({ rider: k === 'true' })));
      p.append(el('p', '', this.face && !this.thumb ? 'This selfie is only on this device. Take or choose it again to show it on the leaderboard. New selfies appear there publicly when you set a high score.' : NOTICE + (this.face ? ' Removing your photo takes it off the leaderboard too.' : '')));
    }
  }
  // ---- selfie: live camera where it is allowed, otherwise the phone's own camera or a photo ----
  fitter() {
    const cv = $('crop'), g = cv.getContext('2d'), pts = new Map(); let gap = 0; this.view = { x: 0, y: 0, z: 1 };
    const paint = () => { const s = this.src; if (!s) return; const w = s.videoWidth || s.naturalWidth, h = s.videoHeight || s.naturalHeight; if (!w) return; const k = 480 / Math.min(w, h) * this.view.z, mx = Math.max(0, (w * k - 300) / 2), my = Math.max(0, (h * k - 380) / 2), v = this.view; v.x = Math.max(-mx, Math.min(mx, v.x)); v.y = Math.max(-my, Math.min(my, v.y)); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#10242b'; g.fillRect(0, 0, 480, 480); g.translate(240 + v.x, 240 + v.y); g.scale(this.live ? -k : k, k); g.drawImage(s, -w / 2, -h / 2); };
    this.paint = paint; const tick = () => { if (!this.live) return; paint(); requestAnimationFrame(tick); }; this.tick = tick;
    const zoom = z => { const n = Math.max(1, Math.min(4, z)), r = n / this.view.z; this.view.x *= r; this.view.y *= r; this.view.z = n; $('zoom').value = n; paint(); };
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; };
    cv.onpointermove = e => { const o = pts.get(e.pointerId); if (!o) return; const s = 480 / cv.clientWidth; if (pts.size === 1) { this.view.x += (e.clientX - o[0]) * s; this.view.y += (e.clientY - o[1]) * s; } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(this.view.z * d / gap); gap = d; } paint(); };
    cv.onpointerup = cv.onpointercancel = e => { pts.delete(e.pointerId); gap = 0; };
    $('zoom').oninput = e => zoom(+e.target.value); $('pick').onchange = $('snap').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) this.file(f); };
    $('shutter').onclick = () => { const v = this.src, c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const h = c.getContext('2d'); h.translate(c.width, 0); h.scale(-1, 1); h.drawImage(v, 0, 0); this.stop(); loadImage(c.toDataURL('image/jpeg', 0.92)).then(i => this.open(i, true)); };
    $('usephoto').onclick = () => this.use(); $('cancelphoto').onclick = () => this.shut();
  }
  async camera() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw 0; const s = this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } }, audio: false });
      const v = el('video'); v.playsInline = v.muted = true; v.srcObject = s; await v.play(); this.src = v; this.live = true; this.view = { x: 0, y: 0, z: 1.25 }; this.show(); this.tick();
    } catch { this.stop(); $('snap').click(); this.tip(); } // no live camera here: ask the phone's camera app or photo library instead
  }
  tip() { const p = $('pane'); if (this.tab === 'you' && !p.querySelector('.tip')) p.append(el('p', 'tip', 'If nothing opened, tap “Choose a photo”.')); }
  async file(f) { const u = URL.createObjectURL(f); try { this.open(await loadImage(u)); } catch { const p = el('p', 'tip', 'That photo couldn’t be read. Try a JPEG or PNG.'); $('pane').append(p); } }
  open(img, keep) { this.stop(); this.src = img; if (!keep) this.view = { x: 0, y: 0, z: 1.25 }; this.show(); this.paint(); }
  show() { $('zoom').value = this.view.z; $('shutter').hidden = !this.live; $('usephoto').hidden = this.live; $('fittip').textContent = this.live ? 'Camera is on. Fill the oval with your face.' : 'Drag and zoom until your face fills the oval.'; $('fit').hidden = false; }
  stop() { this.live = false; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; }
  shut() { this.stop(); this.src = null; $('fit').hidden = true; }
  shrink(img) { const c = document.createElement('canvas'); c.width = c.height = 96; c.getContext('2d').drawImage(img, 0, 0, 96, 96); return c.toDataURL('image/jpeg', 0.8); }
  async use() { const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage($('crop'), 90, 50, 300, 380, 0, 0, 256, 256); const d = c.toDataURL('image/jpeg', 0.9); this.shut(); this.face = await loadImage(d); save('halcyon.face', d); save('halcyon.faceok', '1'); this.thumb = this.shrink(this.face); this.change({ rider: true }); this.draw(); }
  get busy() { return !$('fit').hidden; }
}
