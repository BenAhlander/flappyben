import * as THREE from 'three';
import { rng } from './noise.js';

// Paint leaves and feathers on a canvas, then bleed colour into transparent texels so edges stay clean.
export function paint(w, h, draw, fill) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); draw(g, w, h);
  const im = g.getImageData(0, 0, w, h), d = im.data; let r = 0, gr = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; n++; }
  const f = fill || [r / n, gr / n, b / n];
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; if (a < 0.75) for (let k = 0; k < 3; k++) d[i + k] = d[i + k] * a + f[k] * (1 - a); }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), w, h); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

function leaf(g, x, y, len, wid, ang, hue, sat, lum) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const gr = g.createLinearGradient(0, -wid, 0, wid); gr.addColorStop(0, `hsl(${hue},${sat}%,${lum * 1.25}%)`); gr.addColorStop(0.49, `hsl(${hue},${sat}%,${lum}%)`); gr.addColorStop(0.51, `hsl(${hue},${sat}%,${lum * 0.78}%)`); gr.addColorStop(1, `hsl(${hue},${sat}%,${lum * 0.9}%)`);
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.25, -wid, len * 0.7, -wid * 0.8, len, 0); g.bezierCurveTo(len * 0.7, wid * 0.8, len * 0.25, wid, 0, 0); g.fill();
  g.strokeStyle = `hsla(${hue - 8},${sat}%,${lum * 1.7}%,.55)`; g.lineWidth = Math.max(0.6, wid * 0.07); g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.95, 0); g.stroke(); g.restore();
}

// Atlas, 2 x 2: tree crown, fern / grass tuft, hanging vine, shrub sprig. Canvas row 0 is v = 0.
export function foliageAtlas() {
  return paint(1024, 1024, g => {
    const R = rng(11), S = 512, cell = (cx, cy, f) => { g.save(); g.beginPath(); g.rect(cx * S + 3, cy * S + 3, S - 6, S - 6); g.clip(); g.translate(cx * S, cy * S); f(); g.restore(); };
    cell(0, 0, () => { // crown: many small leaves, darker inside, brighter on top
      for (let i = 0; i < 1500; i++) { const a = R() * 6.283, lob = 1 + 0.18 * Math.sin(a * 5 + 1) + 0.1 * Math.sin(a * 9), r = Math.sqrt(R()) * 185 * lob, x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r * 0.88, k = i / 1500; leaf(g, x, y, 22 + R() * 20, 6 + R() * 5, R() * 6.283, 78 + R() * 34, 34 + R() * 22, 9 + k * 15 + (y - 256) * 0.022 + R() * 6); }
    });
    cell(1, 0, () => { // tuft, root at the bottom of the cell (v = 0)
      for (let i = 0; i < 120; i++) { const a = Math.PI / 2 + (R() - 0.5) * 2.5, L = 200 + R() * 260, x0 = 256 + (R() - 0.5) * 70, bend = (R() - 0.5) * 160 + Math.cos(a) * 130, x1 = x0 + Math.cos(a) * L * 0.5 + bend, y1 = Math.sin(a) * L; g.strokeStyle = `hsl(${62 + R() * 42},${32 + R() * 24}%,${14 + R() * 24}%)`; for (let s = 0; s < 6; s++) { const p = t => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * (x0 + Math.cos(a) * L * 0.4) + t * t * x1, 2 * t * (1 - t) * y1 * 0.9 + t * t * y1 * 0.86]; g.lineWidth = 7.5 * (1 - s / 6.4); g.lineCap = 'round'; g.beginPath(); g.moveTo(...p(s / 6)); g.lineTo(...p((s + 1) / 6)); g.stroke(); } }
    });
    cell(0, 1, () => { // vine, hanging from the top (v = 1) down
      for (let k = 0; k < 5; k++) { let x = 120 + k * 68, y = 508, ph = R() * 6; const end = 20 + R() * 190; g.strokeStyle = '#3a3320'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); const pts = []; while (y > end) { y -= 9; x += Math.sin(y * 0.03 + ph) * 1.8; g.lineTo(x, y); pts.push([x, y]); } g.stroke(); pts.forEach(([a, b], i) => { const f = 1 - i / pts.length * 0.5; for (let s = -1; s < 2; s += 2) if (R() < 0.85) leaf(g, a, b, (26 + R() * 22) * f, (9 + R() * 6) * f, -Math.PI / 2 + s * (0.5 + R() * 0.9), 74 + R() * 34, 36 + R() * 22, 14 + R() * 16); }); }
    });
    cell(1, 1, () => { // broad-leaved shrub sprig
      for (let i = 0; i < 120; i++) { const a = R() * Math.PI, L = 50 + R() * 300, x = 256 + Math.cos(a) * L * 0.72, y = 30 + Math.sin(a) * L; leaf(g, x, y, 62 + R() * 46, 17 + R() * 11, a + (R() - 0.5) * 1.5, 80 + R() * 30, 36 + R() * 22, 10 + i / 120 * 15 + R() * 8); }
    });
  });
}
