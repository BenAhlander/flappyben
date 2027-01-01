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
  flap(kind = 'bird') {
    if (kind === 'duck') { this.tone(620, 1250, 0.07, 0.10, 0, 'triangle'); this.tone(1150, 720, 0.09, 0.08, 0.075, 'triangle'); return; }
    if (kind === 'engine') { for (let i = 0; i < 6; i++) this.tone(112 + i * 5, 66, 0.05, 0.16, i * 0.036, 'sawtooth', false); this.hiss(700, 300, 0.24, 0.2, 0.7); return; }
    if (kind === 'jet') { this.hiss(420, 1500, 0.34, 0.42, 0.6); this.hiss(160, 90, 0.4, 0.5, 0.7); return; }
    if (kind === 'fizz') { this.hiss(2600, 5200, 0.3, 0.16, 0.5); this.tone(240, 520, 0.14, 0.07, 0, 'triangle'); return; }
    if (kind === 'paper') { this.hiss(2100, 900, 0.10, 0.34, 0.6); this.hiss(3800, 2200, 0.05, 0.12, 0.6, 0.05); return; }
    this.hiss(380, 190, 0.13, 0.55, 0.9); this.hiss(1500, 600, 0.07, 0.10, 0.7, 0.02); this.hiss(320, 170, 0.11, 0.26, 0.9, 0.15); }
  call() { this.tone(5200, 6300, 0.09, 0.07); this.tone(5500, 6500, 0.11, 0.08, 0.16); this.tone(5000, 6100, 0.08, 0.05, 0.32); }
  pass(n, clean) { const s = [0, 2, 4, 7, 9][n % 5], f = 587 * 2 ** (s / 12); this.tone(f, f * 0.998, 0.55, 0.13); this.tone(f * 2.76, f * 2.75, 0.20, 0.035); if (clean) this.tone(f * 1.5, f * 1.498, 0.8, 0.055, 0.09); }
  // Boss voices, all synthesised: a hen, a squeaky toy and a croaking toucan.
  boss(kind, what) {
    const big = what === 'in' || what === 'down', n = what === 'in' ? 4 : what === 'down' ? 5 : what === 'hurt' ? 2 : 1;
    if (kind === 'hen') { for (let i = 0; i < n; i++) { const last = big && i === n - 1, f = (last ? 620 : 380) * (what === 'down' ? 1 - i * 0.1 : 1), at = i * 0.15; this.tone(f, f * (last ? 1.5 : 1.25), last ? 0.34 : 0.09, 0.15, at, 'sawtooth'); this.hiss(1300, 900, last ? 0.3 : 0.08, 0.12, 3, at); } }
    if (kind === 'duck') for (let i = 0; i < n; i++) { const d = big ? 0.24 : 0.13; this.tone(310, 720, d * 0.55, 0.2, i * d * 1.3, 'triangle'); this.tone(700, what === 'down' ? 180 : 340, d * 0.6, 0.17, i * d * 1.3 + d * 0.5, 'triangle'); }
    if (kind === 'toucan') for (let i = 0; i < n * 2; i++) { const f = what === 'down' ? 520 - i * 38 : 300 + (i % 2) * 90; this.tone(f, f * 0.72, 0.1, 0.15, i * 0.11, 'sawtooth'); this.hiss(1000, 700, 0.08, 0.16, 5, i * 0.11); }
    if (what === 'throw') this.hiss(kind === 'duck' ? 300 : 500, kind === 'duck' ? 2400 : 1300, 0.45, 0.22, 0.6);
  }
  win() { [74, 78, 81, 86, 90].forEach((m, i) => { const f = 440 * 2 ** ((m - 69) / 12); this.tone(f, f * 0.999, i === 4 ? 1.3 : 0.45, 0.12, 0.12 + i * 0.11, 'triangle'); this.tone(f * 2, f * 1.998, 0.4, 0.04, 0.12 + i * 0.11); }); }
  hit() { this.tone(150, 46, 0.2, 0.7, 0, 'sine', false); this.hiss(900, 260, 0.12, 0.7, 0.6); this.hiss(3400, 1500, 0.35, 0.07, 0.7, 0.05); }
  splash() { this.hiss(900, 380, 0.6, 0.75, 0.4); this.hiss(4200, 1900, 0.45, 0.20, 0.5, 0.02, 'highpass'); for (let i = 0; i < 6; i++) this.tone(500 + Math.random() * 500, 900 + Math.random() * 900, 0.06, 0.05, 0.25 + Math.random() * 0.6, 'sine', false); }
}
