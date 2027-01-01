// Original generative score in D: warm pads, a soft plucked melody and a low pulse.
// Phrases are made up as you play, then repeated and varied so they feel like a tune.
// `level` (0 to 4) adds layers as a run goes on. Level 5 is a boss fight: a driving low pulse and a busier drum.
import { rng, mix } from './noise.js';

const STEP = 60 / 74 / 4; // one sixteenth note
const hz = m => 440 * 2 ** ((m - 69) / 12), PENTA = [2, 4, 6, 9, 11]; // D E F# A B, which also fits the scoring notes
const CHORDS = [[43, 62, 66, 69, 74], [43, 59, 66, 69, 74], [42, 62, 66, 69, 76], [47, 62, 66, 69, 73], [40, 59, 62, 66, 71], [40, 62, 67, 69, 74], [45, 62, 64, 69, 74], [45, 61, 64, 69, 76]];
const RHYTHMS = [[0, 6, 8, 14, 20], [0, 3, 6, 12, 22], [4, 8, 10, 16, 24], [0, 8, 11, 14, 16, 26]];
const snap = (m, set) => { let best = m, d = 99; for (let k = m - 6; k <= m + 6; k++) if (set.includes(((k % 12) + 12) % 12) && Math.abs(k - m) < d) { best = k; d = Math.abs(k - m); } return best; };

export class Music {
  constructor(ctx, out, noise, seed = 1) {
    this.c = ctx; this.noise = noise; this.R = rng(seed); this.level = 0; this.step = 0; this.next = ctx.currentTime + 0.15;
    const g = k => { const n = ctx.createGain(); n.gain.value = k; return n; };
    this.bus = g(0.0001); this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 5200; this.tone.Q.value = 0.3; this.bus.connect(this.tone).connect(out);
    this.bus.gain.setTargetAtTime(1, ctx.currentTime, 1.2);
    const n = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, n, ctx.sampleRate); // a wide, soft valley reverb
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch), r = rng(seed + 50 + ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += (r() * 2 - 1 - lp) * mix(0.55, 0.06, t); d[i] = lp * (1 - t) ** 3.2 * Math.min(1, i / 500); } }
    const cv = ctx.createConvolver(); cv.buffer = ir; this.wet = g(0.55); this.wet.connect(cv).connect(this.bus);
    this.padF = ctx.createBiquadFilter(); this.padF.type = 'lowpass'; this.padF.frequency.value = 900; this.padF.connect(this.bus); this.padF.connect(this.wet);
    this.compose();
  }
  set(level) { this.level = level; this.padF.frequency.setTargetAtTime(800 + level * 260, this.c.currentTime, 1.5); }
  // Muffle the music for a moment after a crash, then let it open again.
  dip(on) { const t = this.c.currentTime; this.tone.frequency.cancelScheduledValues(t); this.tone.frequency.setTargetAtTime(on ? 650 : 5200, t, on ? 0.18 : 0.7); }
  compose() { // motif A, answer, motif B, A again with a resting end
    const make = () => { let m = 74 + Math.floor(this.R() * 5); return RHYTHMS[Math.floor(this.R() * RHYTHMS.length)].map(s => { m += Math.round((this.R() - 0.5) * 7); m = Math.max(69, Math.min(86, m)); return [s, m]; }); };
    if (!this.a || this.R() < 0.55) this.a = make(); const b = make(); this.phrase = [this.a, this.a.map(([s, m]) => [s, m - 2]), b, this.a.slice(0, 3)];
  }
  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  osc(type, f, t, end, to, detune = 0) { const o = this.c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(to); o.start(t); o.stop(end); }
  pluck(t, m, v, len = 1.5, pan = 0) { const c = this.c, f = hz(m), g = c.createGain(), b = c.createGain(), p = c.createStereoPanner(); this.env(g, t, 0.006, v, len); this.env(b, t, 0.003, v * 0.32, len * 0.16); p.pan.value = pan; g.connect(p); b.connect(p); p.connect(this.bus); p.connect(this.wet); this.osc('sine', f, t, t + len + 0.05, g); this.osc('triangle', f, t, t + len + 0.05, g, 5); this.osc('sine', f * 3.01, t, t + len * 0.2 + 0.05, b); }
  pad(t, notes, len) { for (const m of notes) { const g = this.c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.030, t + 1.1); g.gain.setValueAtTime(0.030, t + len - 0.3); g.gain.linearRampToValueAtTime(0.0001, t + len + 1.4); g.connect(this.padF); this.osc('triangle', hz(m), t, t + len + 1.45, g, -6); this.osc('sawtooth', hz(m), t, t + len + 1.45, g, 6); } }
  bass(t, m, v, len) { const g = this.c.createGain(); this.env(g, t, 0.03, v, len); g.connect(this.bus); this.osc('sine', hz(m), t, t + len + 0.1, g); this.osc('triangle', hz(m + 12), t, t + len + 0.1, g); }
  beat(t, v) { const o = this.c.createOscillator(), g = this.c.createGain(); o.frequency.setValueAtTime(105, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.12); this.env(g, t, 0.004, v, 0.22); o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.3); }
  shake(t, v) { const s = this.c.createBufferSource(), f = this.c.createBiquadFilter(), g = this.c.createGain(); s.buffer = this.noise; f.type = 'highpass'; f.frequency.value = 6500; this.env(g, t, 0.012, v, 0.06); s.connect(f).connect(g).connect(this.bus); s.start(t, this.R() * 2, 0.12); }
  schedule(until) {
    if (this.next < this.c.currentTime - 0.2) this.next = this.c.currentTime + 0.05; // woke from the background
    while (this.next < until) {
      const s = this.step++, t = this.next + (this.R() - 0.5) * 0.008 + 0.005, i = s % 16, bar = Math.floor(s / 16) % 8, ch = CHORDS[bar], L = this.level, R = this.R; this.next += STEP;
      if (s % 128 === 0 && s) this.compose();
      if (i === 0) this.pad(t, ch.slice(1), STEP * 16);
      if (L > 0 && (i === 0 || (i === 10 && L > 1))) this.bass(t, ch[0], i ? 0.10 : 0.17, i ? 0.9 : 1.9);
      const half = Math.floor(bar / 2), at = (bar % 2) * 16 + i; // melody, snapped to the harmony on strong beats
      for (const [k, m] of this.phrase[half]) if (k === at && (L > 0 || R() < 0.6)) { const n = snap(m, k % 8 === 0 ? ch.slice(1).map(x => x % 12) : PENTA); this.pluck(t, n, 0.125 + R() * 0.03, 1.9, (R() - 0.5) * 0.4); if (L > 3 && k % 8 === 0) this.pluck(t + STEP, n + 12, 0.03, 1.3, 0.4); }
      if (L > 1 && i % 2 === 0) this.pluck(t, ch[1 + [0, 2, 1, 3, 2, 1, 3, 2][i / 2]], 0.030 + (i % 8 === 0 ? 0.012 : 0), 0.7, i % 4 ? -0.45 : 0.45);
      if (L > 1 && i % (L > 4 ? 4 : 8) === 0) this.beat(t, L > 4 ? 0.26 : 0.20); if (L > 4 && i % 2 === 0) this.bass(t, ch[0] + (i % 8 === 6 ? 12 : 0), i % 4 ? 0.06 : 0.10, 0.16); if (L > 2 && i % 2 === 0) this.shake(t, i % 4 === 2 ? 0.030 : 0.012);
    }
  }
}
