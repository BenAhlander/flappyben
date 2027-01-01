import { Music } from './music.js';
// Everything you hear is synthesised: no samples.
export class Sound {
  constructor() { this.mode = 0; this.level = 0; } // 0 music and effects, 1 effects only, 2 silent
  start() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC(), n = c.sampleRate * 3, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.out = c.createGain(); this.out.gain.value = this.mode === 2 ? 0 : 0.8; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    // short outdoor echo off the rock
    const e = this.echo = c.createDelay(1), fb = c.createGain(), lp = c.createBiquadFilter(), w = c.createGain(); e.delayTime.value = 0.23; fb.gain.value = 0.32; lp.frequency.value = 1900; w.gain.value = 0.22; e.connect(lp).connect(fb).connect(e); lp.connect(w).connect(this.out);
    this.bed(420, 0.5, 0.05, 0.13, 0.025); this.bed(950, 0.8, 0.016, 0.31, 0.010); c.resume?.().catch(() => {});
    this.mus = c.createGain(); this.mus.gain.value = this.mode ? 0 : 1.5; this.mus.connect(this.out); this.music = new Music(c, this.mus, b, Date.now() & 0xffff); this.music.set(this.level);
    const go = () => { if (c.state === 'running') this.music.schedule(c.currentTime + 0.5); }; go(); setInterval(go, 120);
    document.addEventListener('visibilitychange', () => { (document.hidden ? c.suspend() : c.resume()).catch(() => {}); });
    // air rushing past: follows flying speed
    const s = c.createBufferSource(), f = this.airF = c.createBiquadFilter(), g = this.airG = c.createGain(); s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.6; g.gain.value = 0; s.connect(f).connect(g).connect(this.out); s.start();
  }
  bed(freq, q, gain, rate, depth) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain; l.frequency.value = rate; lg.gain.value = depth; l.connect(lg).connect(g.gain); s.connect(f).connect(g).connect(this.out); s.start(); l.start(); }
  setMode(m) { this.mode = m; if (!this.ctx) return; const t = this.ctx.currentTime; this.out.gain.setTargetAtTime(m === 2 ? 0 : 0.8, t, 0.03); this.mus.gain.setTargetAtTime(m ? 0 : 1.5, t, 0.15); }
  layer(l) { if (l !== this.level) { this.level = l; this.music?.set(l); } }
  air(k) { if (this.ctx) { const t = this.ctx.currentTime; this.airG.gain.setTargetAtTime(k * 0.16, t, 0.09); this.airF.frequency.setTargetAtTime(380 + k * 900, t, 0.12); } }
  hiss(f0, f1, dur, gain, q = 0.8, delay = 0, type = 'bandpass') { const c = this.ctx; if (!c) return; const t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 2, dur + 0.05); }
  tone(f0, f1, dur, gain, delay = 0, type = 'sine', wet = true) { const c = this.ctx; if (!c) return; const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(this.out); if (wet) g.connect(this.echo); o.start(t); o.stop(t + dur + 0.02); }
  // A creature's voice: a buzzing source pushed through resonances, like a throat and a beak.
  voice({ f, dur, form, gain = 0.3, delay = 0, vib = 0, trem = 0, type = 'sawtooth' }) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(), end = t + dur + 0.05; o.type = type; o.frequency.setValueAtTime(f[0], t); f.slice(1).forEach((v, i) => o.frequency.exponentialRampToValueAtTime(v, t + dur * (i + 1) / (f.length - 1)));
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.05, dur * 0.2)); g.gain.setValueAtTime(gain, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lfo = (rate, depth, to, shape) => { const l = c.createOscillator(), a = c.createGain(); l.type = shape; l.frequency.value = rate; a.gain.value = depth; l.connect(a).connect(to); l.start(t); l.stop(end); }; let src = o; if (vib) lfo(vib, f[0] * 0.03, o.frequency, 'sine'); if (trem) { const m = c.createGain(); m.gain.value = 0.5; lfo(trem, 0.5, m.gain, 'square'); o.connect(m); src = m; }
    for (const [fr, q, k] of form) { const b = c.createBiquadFilter(), a = c.createGain(); b.type = 'bandpass'; b.frequency.value = fr; b.Q.value = q; a.gain.value = k; src.connect(b).connect(a).connect(g); } g.connect(this.out); g.connect(this.echo); o.start(t); o.stop(end);
  }
  drum(delay = 0, gain = 0.8) { this.tone(96, 34, 0.55, gain, delay); this.hiss(240, 90, 0.18, gain * 0.5, 0.7, delay, 'lowpass'); }
  brass(notes, dur, gain, delay = 0) { const c = this.ctx; if (!c) return; const t = c.currentTime + delay, lp = c.createBiquadFilter(), g = c.createGain(); lp.type = 'lowpass'; lp.Q.value = 1.2; lp.frequency.setValueAtTime(280, t); lp.frequency.exponentialRampToValueAtTime(1900, t + 0.09); lp.frequency.exponentialRampToValueAtTime(420, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); for (const m of notes) for (const d of [-7, 7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 440 * 2 ** ((m - 69) / 12); o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + dur + 0.05); } lp.connect(g); g.connect(this.out); g.connect(this.echo); }
  omen(k) { this.hiss(70, 120, 1.9, 0.5 + k * 0.25, 0.6, 0, 'lowpass'); this.drum(0, 0.35 + k * 0.2); this.drum(0.32, 0.25 + k * 0.2); }
  stinger() { [0, 0.16, 0.32].forEach((d, i) => this.drum(d, 0.55 + i * 0.15)); this.brass([38, 45, 50], 0.3, 0.06, 0); this.brass([38, 46, 50, 53], 1.5, 0.085, 0.32); this.hiss(5200, 2600, 1.1, 0.12, 0.4, 0.32, 'highpass'); }
  rage() { this.drum(0, 0.8); this.brass([39, 46, 51, 57], 0.9, 0.08, 0.02); }
  whistle(dur = 1.1, delay = 0) { this.voice({ f: [1650, 1500, 260], dur, form: [[900, 0.4, 1]], gain: 0.16, vib: 7, type: 'sine', delay }); } // something falling out of the sky
  pop(f = 1) { this.tone(260 * f, 1150 * f, 0.05, 0.16); }
  crack() { this.hiss(3800, 1900, 0.05, 0.35, 1.2); this.hiss(2600, 1200, 0.07, 0.25, 1.5, 0.05); this.tone(2700, 3500, 0.07, 0.05, 0.12); this.tone(2900, 3700, 0.08, 0.05, 0.22); }
  close() { this.hiss(500, 2600, 0.16, 0.34, 0.9); this.hiss(2400, 500, 0.22, 0.26, 0.9, 0.12); }
  power(kind) {
    if (kind === 'slow') { [86, 81, 78, 74].forEach((m, i) => this.tone(440 * 2 ** ((m - 69) / 12), 440 * 2 ** ((m - 70) / 12), 0.5, 0.1, i * 0.12, 'triangle')); for (let i = 0; i < 8; i++) this.hiss(i % 2 ? 2600 : 3400, 2400, 0.03, 0.2, 4, 0.5 + i * 0.45); }
    if (kind === 'shield') { this.tone(330, 990, 0.35, 0.12, 0, 'triangle'); this.tone(660, 1980, 0.45, 0.06, 0.06); }
    if (kind === 'tiny') { this.tone(1400, 260, 0.14, 0.13, 0, 'triangle'); this.tone(1900, 420, 0.14, 0.11, 0.12, 'triangle'); this.tone(2500, 700, 0.16, 0.1, 0.24, 'triangle'); }
    if (kind === 'grow') { this.tone(420, 1500, 0.2, 0.12, 0, 'triangle'); }
    if (kind === 'burst') { this.pop(0.7); this.hiss(5200, 1600, 0.3, 0.3, 0.6); this.tone(980, 240, 0.3, 0.14, 0.02, 'triangle'); }
  }
  dusk(night) { (night ? [62, 69, 74, 77] : [66, 69, 74, 81]).forEach((m, i) => { const f = 440 * 2 ** ((m - 69) / 12); this.tone(f, f * 0.999, 2.4, 0.06, i * 0.22); this.tone(f * 2.01, f * 2, 1.2, 0.018, i * 0.22); }); }
  // Crickets fade in after dark, with a frog now and then.
  night(k) {
    const c = this.ctx; if (!c) return; if (!this.cricket) { const g = this.cricket = c.createGain(); g.gain.value = 0; g.connect(this.out); for (const [f, r, s, a] of [[4350, 31, 1.3, 0.020], [4820, 27, 0.9, 0.013]]) { const o = c.createOscillator(), m = c.createGain(), n = c.createGain(), l = c.createOscillator(), l2 = c.createOscillator(), d = c.createGain(), d2 = c.createGain(); o.frequency.value = f; m.gain.value = 0.5; n.gain.value = 0; l.frequency.value = r; d.gain.value = 0.5; l2.frequency.value = s; d2.gain.value = a; l.connect(d).connect(m.gain); l2.connect(d2).connect(n.gain); o.connect(m).connect(n).connect(g); o.start(); l.start(); l2.start(); } }
    const t = c.currentTime; if (Math.abs(k - (this.nk ?? -1)) > 0.02) { this.nk = k; this.cricket.gain.setTargetAtTime(k, t, 0.4); } if (k > 0.8 && t > (this.frog || 0)) { if (this.frog) for (const d of [0, 0.19]) this.voice({ f: [105, 165], dur: 0.14, form: [[520, 4, 1], [1250, 5, 0.6]], gain: 0.10, trem: 38, delay: d }); this.frog = t + 4 + Math.random() * 6; }
  }
  flap(kind = 'bird') {
    if (kind === 'duck') { this.tone(620, 1250, 0.07, 0.10, 0, 'triangle'); this.tone(1150, 720, 0.09, 0.08, 0.075, 'triangle'); return; }
    if (kind === 'engine') { for (let i = 0; i < 6; i++) this.tone(112 + i * 5, 66, 0.05, 0.16, i * 0.036, 'sawtooth', false); this.hiss(700, 300, 0.24, 0.2, 0.7); return; }
    if (kind === 'jet') { this.hiss(420, 1500, 0.34, 0.42, 0.6); this.hiss(160, 90, 0.4, 0.5, 0.7); return; }
    if (kind === 'fizz') { this.hiss(2600, 5200, 0.3, 0.16, 0.5); this.tone(240, 520, 0.14, 0.07, 0, 'triangle'); return; }
    if (kind === 'paper') { this.hiss(2100, 900, 0.10, 0.34, 0.6); this.hiss(3800, 2200, 0.05, 0.12, 0.6, 0.05); return; }
    this.hiss(380, 190, 0.13, 0.8, 0.9); this.hiss(1500, 600, 0.07, 0.17, 0.7, 0.02); this.hiss(320, 170, 0.11, 0.26, 0.9, 0.15); }
  call() { this.tone(5200, 6300, 0.09, 0.07); this.tone(5500, 6500, 0.11, 0.08, 0.16); this.tone(5000, 6100, 0.08, 0.05, 0.32); }
  pass(n, clean, run = 0) { const s = this.level === 5 ? [0, 3, 5, 7, 10, 12, 15, 17, 19, 22][clean ? Math.min(9, run) : n % 5] : clean ? [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][Math.min(9, run)] : [0, 2, 4, 7, 9][n % 5], f = 587 * 2 ** (s / 12); // a run of perfect passes climbs the scale
    this.tone(f, f * 0.998, 0.55, 0.13); this.tone(f * 2.76, f * 2.75, 0.20, 0.035); if (clean) this.tone(f * 1.5, f * 1.498, 0.8, 0.055, 0.09); }
  // Boss voices, all synthesised: a hen, a squeaky toy and a croaking toucan.
  boss(kind, what) {
    const HEN = [[950, 4, 1], [1900, 5, 0.7]], MOO = [[330, 3, 1], [720, 4, 0.7], [1500, 5, 0.2]], V = (f, dur, form, gain, delay = 0, o = {}) => this.voice({ f, dur, form, gain: gain * 0.62, delay, ...o }), down = what === 'down', big = what === 'in' || what === 'rage';
    if (kind === 'hen') { if (what === 'throw') { V([430, 560, 400], 0.10, HEN, 0.7); this.pop(0.8); } else { const n = big ? 4 : down ? 6 : 1; for (let i = 0; i < n; i++) V([410 - (down ? i * 25 : 0), 560, 380], 0.09, HEN, 0.8, i * 0.13); V([520, 860, 700, 480], big ? 0.55 : 0.3, HEN, 1, n * 0.13, { vib: 11 }); } }
    if (kind === 'cow') { if (what === 'throw') { this.tone(300, 900, 0.3, 0.05, 0, 'triangle'); this.tone(310, 880, 0.3, 0.05, 0.02, 'triangle'); } else { V(big ? [105, 140, 132, 92] : down ? [170, 210, 120, 70] : [150, 190, 140], big ? 1.3 : down ? 1.5 : 0.4, MOO, 1, 0, { vib: 5 }); if (big) this.voice({ f: [620, 760, 620], dur: 1.2, form: [[700, 1, 1]], gain: 0.05, vib: 9, type: 'triangle' }); } }
    if (kind === 'duck') { const n = big ? 4 : down ? 0 : 1; for (let i = 0; i < n; i++) { const d = big ? 0.2 : 0.12; this.tone(330, 860, d * 0.5, 0.2, i * d * 1.3, 'triangle'); this.tone(840, 400, d * 0.6, 0.17, i * d * 1.3 + d * 0.5, 'triangle'); this.hiss(1800, 2600, d * 0.5, 0.10, 2, i * d * 1.3); } if (what === 'throw') this.hiss(260, 2600, 0.55, 0.32, 0.5); if (down) { V([150, 190, 120, 260, 90], 2.1, [[420, 2, 1], [1100, 3, 0.7]], 0.8, 0.35, { trem: 34 }); this.hiss(1500, 3800, 2.1, 0.16, 0.6, 0.35); } }
    if (kind === 'dragon') { const G = [[240, 2, 1], [620, 3, 0.8], [1400, 3, 0.3]]; if (what === 'throw') { this.hiss(180, 1500, 0.5, 0.6, 0.5); this.hiss(900, 300, 0.7, 0.3, 0.6, 0.2); V([95, 130, 70], 0.35, G, 0.7, 0, { trem: 27 }); } else if (down) { for (let i = 0; i < 3; i++) { this.hiss(900, 400, 0.14, 0.4, 1, i * 0.22); V([190, 120], 0.13, G, 0.7, i * 0.22); } this.hiss(2600, 900, 1.2, 0.2, 0.5, 0.7); } else if (big) { V([70, 120, 150, 62], 1.5, G, 1.2, 0, { trem: 31, vib: 6 }); this.hiss(160, 700, 1.3, 0.5, 0.5); } else { V([260, 420], 0.09, G, 0.9); this.tone(520, 880, 0.08, 0.10, 0.02, 'triangle'); } } // a hiccup when hurt
    if (kind === 'toucan') { const n = big ? 4 : down ? 5 : 1; for (let i = 0; i < n; i++) V(down ? [300 - i * 30, 170] : [210, 290, 200], 0.17, [[800, 3, 1], [1700, 4, 0.8]], 0.9, i * 0.2, { trem: 46 }); if (what === 'throw') this.hiss(500, 1500, 0.3, 0.25, 0.7); }
  }
  win() { [74, 78, 81, 86, 90].forEach((m, i) => { const f = 440 * 2 ** ((m - 69) / 12); this.tone(f, f * 0.999, i === 4 ? 1.3 : 0.45, 0.12, 0.12 + i * 0.11, 'triangle'); this.tone(f * 2, f * 1.998, 0.4, 0.04, 0.12 + i * 0.11); }); }
  hit() { this.tone(150, 46, 0.2, 0.7, 0, 'sine', false); this.hiss(900, 260, 0.12, 0.7, 0.6); this.hiss(3400, 1500, 0.35, 0.07, 0.7, 0.05); for (let i = 0; i < 9; i++) this.hiss(500 + Math.random() * 1500, 260, 0.05, 0.22 * (1 - i / 11), 2.5, 0.12 + i * 0.07 + Math.random() * 0.05); }
  splash() { this.hiss(900, 380, 0.6, 0.75, 0.4); this.hiss(4200, 1900, 0.45, 0.20, 0.5, 0.02, 'highpass'); for (let i = 0; i < 6; i++) this.tone(500 + Math.random() * 500, 900 + Math.random() * 900, 0.06, 0.05, 0.25 + Math.random() * 0.6, 'sine', false); }
}
