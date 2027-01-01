// Original generative score: a bright, driving adventure theme in D that builds as a run goes on,
// and a darker, faster one in D minor for boss fights. Melodies are made up as you play, then repeated and varied.
// `level`: 0 is the title screen, 1 to 4 add drums, bass, arpeggio and lead, 5 is a boss.
import { rng, mix } from './noise.js';

const hz = m => 440 * 2 ** ((m - 69) / 12);
// Each bar: bass note, then the chord.
const HERO = [[38, 62, 66, 69, 74], [45, 61, 64, 69, 76], [47, 62, 66, 71, 74], [43, 62, 67, 71, 74], [38, 62, 66, 69, 78], [42, 61, 66, 69, 76], [43, 62, 67, 71, 79], [45, 61, 64, 69, 76]];
const DARK = [[38, 62, 65, 69, 74], [38, 62, 65, 69, 74], [34, 62, 65, 70, 74], [36, 60, 64, 67, 72], [38, 62, 65, 69, 77], [43, 62, 67, 70, 74], [34, 62, 65, 70, 77], [33, 61, 64, 69, 73]];
const BRIGHT = [2, 4, 6, 9, 11], SHADY = [2, 5, 7, 9, 0];
const RHYTHMS = [[0, 3, 6, 8, 11, 14, 16, 22], [0, 2, 4, 7, 10, 12, 16, 19, 22], [0, 4, 6, 8, 12, 14, 16, 20, 24], [0, 3, 6, 10, 12, 16, 19, 22, 26]];
const GALLOP = [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1];
const snap = (m, set) => { let best = m, d = 99; for (let k = m - 6; k <= m + 6; k++) if (set.includes(((k % 12) + 12) % 12) && Math.abs(k - m) < d) { best = k; d = Math.abs(k - m); } return best; };

export class Music {
  constructor(ctx, out, noise, seed = 1) {
    this.c = ctx; this.noise = noise; this.R = rng(seed); this.level = 0; this.step = 0; this.next = ctx.currentTime + 0.15; this.crash = false;
    const g = k => { const n = ctx.createGain(); n.gain.value = k; return n; }, filter = (type, f) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; return n; };
    this.bus = g(0.0001); this.tone = filter('lowpass', 9000); this.tone.Q.value = 0.3; this.bus.connect(this.tone).connect(out); this.bus.gain.setTargetAtTime(1, ctx.currentTime, 0.8);
    const n = Math.floor(ctx.sampleRate * 1.9), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch), r = rng(seed + 50 + ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += (r() * 2 - 1 - lp) * mix(0.6, 0.08, t); d[i] = lp * (1 - t) ** 3.2 * Math.min(1, i / 400); } }
    const cv = ctx.createConvolver(); cv.buffer = ir; this.wet = g(0.42); this.wet.connect(cv).connect(this.bus);
    this.duck = g(1); this.duck.connect(this.bus); this.duck.connect(this.wet); // pads and arpeggio breathe with the kick drum
    this.padF = filter('lowpass', 1000); this.padF.connect(this.duck); this.arpF = filter('lowpass', 2200); this.arpF.Q.value = 2; this.arpF.connect(this.duck); this.lowF = filter('lowpass', 520); this.lowF.Q.value = 3; this.lowF.connect(this.bus);
    const d = this.echo = ctx.createDelay(1), fb = g(0.34), lp = filter('lowpass', 2600); d.delayTime.value = 0.375; d.connect(lp).connect(fb).connect(d); lp.connect(this.duck);
    this.compose();
  }
  get stepLen() { return 60 / (this.level === 5 ? 138 : this.level ? 122 : 104) / 4; }
  set(level) { const was = this.level; if (level === was) return; this.level = level; const t = this.c.currentTime; this.padF.frequency.setTargetAtTime(900 + level * 330, t, 0.8); this.arpF.frequency.setTargetAtTime(1500 + level * 800, t, 0.8); this.lowF.frequency.setTargetAtTime(level === 5 ? 1050 : 480 + level * 90, t, 0.3); this.echo.delayTime.setValueAtTime(this.stepLen * 3, t); if (level > was) this.crash = true; if (level === 5 || was === 5) { this.step = 0; this.crash = true; this.compose(true); } }
  // Muffle the music for a moment after a crash, then let it open again.
  dip(on) { const t = this.c.currentTime; this.tone.frequency.cancelScheduledValues(t); this.tone.frequency.setTargetAtTime(on ? 650 : 9000, t, on ? 0.18 : 0.5); }
  compose(all) { // motif, answer, motif, a climb to the top
    const make = () => { let m = 76 + Math.floor(this.R() * 5); return RHYTHMS[Math.floor(this.R() * RHYTHMS.length)].map(s => { m += Math.round((this.R() - 0.45) * 6); m = Math.max(71, Math.min(86, m)); return [s, m]; }); };
    if (all || !this.a || this.R() < 0.5) this.a = make(); const b = make(); this.phrase = [this.a, this.a.map(([s, m], i) => [s, i > 4 ? m + 3 : m]), b, this.a.map(([s, m], i) => [s, m + Math.min(7, i)])];
  }
  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  osc(type, f, t, end, to, detune = 0) { const o = this.c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(to); o.start(t); o.stop(end); return o; }
  burst(t, type, f, q, v, d, a = 0.002) { const s = this.c.createBufferSource(), b = this.c.createBiquadFilter(), g = this.c.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q; this.env(g, t, a, v, d); s.connect(b).connect(g).connect(this.bus); s.start(t, this.R() * 2, d + a + 0.05); return g; }
  kick(t, v) { const g = this.c.createGain(), o = this.osc('sine', 150, t, t + 0.34, g); o.frequency.setValueAtTime(165, t); o.frequency.exponentialRampToValueAtTime(43, t + 0.11); this.env(g, t, 0.002, v, 0.28); g.connect(this.bus); this.burst(t, 'highpass', 2500, 0.5, v * 0.16, 0.02); const k = this.duck.gain; k.setTargetAtTime(0.42, t, 0.008); k.setTargetAtTime(1, t + 0.06, 0.09); }
  snare(t, v) { const g = this.c.createGain(), o = this.osc('triangle', 210, t, t + 0.16, g); o.frequency.exponentialRampToValueAtTime(150, t + 0.09); this.env(g, t, 0.001, v * 0.7, 0.11); g.connect(this.bus); const n = this.burst(t, 'bandpass', 2300, 0.5, v, 0.17); n.connect(this.wet); this.burst(t + 0.012, 'highpass', 5200, 0.5, v * 0.35, 0.10); }
  hat(t, v, open) { this.burst(t, 'highpass', 8200, 0.7, v, open ? 0.16 : 0.035); }
  tom(t, f, v) { const g = this.c.createGain(), o = this.osc('sine', f, t, t + 0.4, g); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.26); this.env(g, t, 0.002, v, 0.32); g.connect(this.bus); g.connect(this.wet); this.burst(t, 'bandpass', f * 4, 1, v * 0.25, 0.05); }
  bass(t, m, v, len) { const g = this.c.createGain(); this.env(g, t, 0.004, v, len); g.connect(this.lowF); this.osc('sawtooth', hz(m), t, t + len + 0.05, g, -5); this.osc('square', hz(m), t, t + len + 0.05, g, 5); const s = this.c.createGain(); this.env(s, t, 0.004, v * 0.9, len); s.connect(this.bus); this.osc('sine', hz(m), t, t + len + 0.05, s); }
  pluck(t, m, v, len, pan = 0) { const c = this.c, g = c.createGain(), p = c.createStereoPanner(); this.env(g, t, 0.003, v, len); p.pan.value = pan; g.connect(p).connect(this.arpF); this.osc('sawtooth', hz(m), t, t + len + 0.05, g, 4); this.osc('triangle', hz(m + 12), t, t + len + 0.05, g, -4); }
  lead(t, m, v, len) { const c = this.c, g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.5; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(1500, t + len); this.env(g, t, 0.008, v, len); f.connect(g); g.connect(this.bus); g.connect(this.wet); g.connect(this.echo); for (const d of [-9, 0, 9]) this.osc('sawtooth', hz(m), t, t + len + 0.06, f, d); this.osc('triangle', hz(m + 12), t, t + len + 0.06, f); }
  pad(t, notes, len, v) { for (const m of notes) { const g = this.c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + len * 0.18); g.gain.setValueAtTime(v, t + len * 0.85); g.gain.linearRampToValueAtTime(0.0001, t + len * 1.25); g.connect(this.padF); this.osc('sawtooth', hz(m), t, t + len * 1.3, g, -8); this.osc('sawtooth', hz(m), t, t + len * 1.3, g, 8); } }
  stab(t, notes, v) { const g = this.c.createGain(), f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3400, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.3); this.env(g, t, 0.006, v, 0.32); f.connect(g); g.connect(this.bus); g.connect(this.wet); for (const m of notes) { this.osc('sawtooth', hz(m - 12), t, t + 0.4, f, -8); this.osc('sawtooth', hz(m - 12), t, t + 0.4, f, 8); } }
  schedule(until) {
    if (this.next < this.c.currentTime - 0.2) this.next = this.c.currentTime + 0.05; // woke from the background
    while (this.next < until) {
      const S = this.stepLen, s = this.step++, t = this.next + 0.005, i = s % 16, bar = Math.floor(s / 16) % 8, L = this.level, boss = L === 5, ch = (boss ? DARK : HERO)[bar], scale = boss ? SHADY : BRIGHT, R = this.R, fill = bar % 4 === 3 && i >= 12; this.next += S;
      if (s % 128 === 0 && s) this.compose();
      if (this.crash && i % 4 === 0) { this.crash = false; this.burst(t, 'highpass', 4800, 0.4, 0.12, 1.3).connect(this.wet); }
      if (i === 0) this.pad(t, ch.slice(1), S * 16, boss ? 0.013 : L ? 0.016 : 0.022);
      // drums
      if (L && (boss ? [0, 3, 6, 8, 11, 14].includes(i) : i % 4 === 0 || (L > 3 && i === 14 && bar % 2))) this.kick(t, boss ? 0.34 : L > 1 ? 0.32 : 0.24);
      if (L > 1 && (i === 4 || i === 12)) this.snare(t, L > 2 ? 0.17 : 0.10); if (L > 2 && fill && i !== 12) this.snare(t, 0.06 + (i - 12) * 0.03);
      if (L > 1 && (L > 2 || i % 2 === 0)) this.hat(t, i % 4 === 2 ? 0.075 : i % 2 ? 0.022 : 0.036, i % 4 === 2 && L > 2);
      if (boss && (fill || (bar % 2 && i > 9 && i % 2 === 0))) this.tom(t, [180, 150, 125, 95][i % 4], 0.22);
      // bass: bouncing octaves, or a gallop for a boss
      if (boss ? GALLOP[i] : L > 1 ? i % 2 === 0 : L && i % 4 === 2) this.bass(t, ch[0] + (boss ? (i % 8 === 7 ? 12 : 0) : i % 4 === 2 ? 12 : 0), boss ? 0.085 : 0.075, S * (boss ? 0.8 : 1.5));
      // arpeggio
      if (!L ? i % 2 === 0 : L > 1 || i % 2 === 0) { const k = [0, 2, 1, 3, 2, 3, 1, 2][(L ? i : i / 2) % 8]; this.pluck(t, ch[1 + k] + (L > 3 && i % 8 > 4 ? 12 : 0), (L ? 0.026 : 0.034) * (i % 4 ? 0.8 : 1.15), L ? S * 1.7 : 0.5, i % 4 < 2 ? -0.4 : 0.4); }
      if (boss && (i === 0 || i === 6 || (i === 12 && bar % 2))) this.stab(t, ch.slice(1, 4), 0.050);
      // the tune
      const at = (bar % 2) * 16 + i; if (L !== 1 || bar % 4 > 1) for (const [k, m] of this.phrase[Math.floor(bar / 2)]) if (k === at) { const n = snap(m - (boss ? 0 : 0), k % 8 === 0 ? ch.slice(1).map(x => x % 12) : scale); if (L > 2) this.lead(t, n, boss ? 0.034 : 0.036, S * 3.4); else this.pluck(t, n, L ? 0.05 : 0.045, 0.7, 0); if (L > 3 && !boss && k % 8 === 0) this.lead(t, n - 5 + (snap(n - 5, scale) - (n - 5)), 0.018, S * 3); }
    }
  }
}
