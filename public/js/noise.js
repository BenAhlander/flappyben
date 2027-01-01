// Small deterministic noise toolkit shared by the geometry and texture generators.
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295; };
const q = t => t * t * t * (t * (t * 6 - 15) + 10), mix = (a, b, t) => a + (b - a) * t;
// Value noise in -1..1. `p` makes it tile in x and y.
export function noise(x, y, z = 0, p = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u = q(x - xi), v = q(y - yi), w = q(z - zi);
  const m = p ? a => ((a % p) + p) % p : a => a, x0 = m(xi), x1 = m(xi + 1), y0 = m(yi), y1 = m(yi + 1);
  return mix(mix(mix(h3(x0, y0, zi), h3(x1, y0, zi), u), mix(h3(x0, y1, zi), h3(x1, y1, zi), u), v),
    mix(mix(h3(x0, y0, zi + 1), h3(x1, y0, zi + 1), u), mix(h3(x0, y1, zi + 1), h3(x1, y1, zi + 1), u), v), w) * 2 - 1;
}
export function fbm(x, y, z = 0, oct = 4, p = 0) {
  let a = 0.5, s = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x, y, z + i * 17, p); x *= 2; y *= 2; z *= 2; p *= 2; a *= 0.5; }
  return s;
}
export const ridge = (x, y, z, oct = 4, p = 0) => {
  let a = 0.5, s = 0;
  for (let i = 0; i < oct; i++) { s += a * (1 - Math.abs(noise(x, y, z + i * 31, p))); x *= 2; y *= 2; z *= 2; p *= 2; a *= 0.5; }
  return s;
};
// Tileable distance-to-cell-edge noise, used for cracks.
export function cracks(x, y, p, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), m = a => ((a % p) + p) % p; let d1 = 9, d2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, d = Math.hypot(cx + h3(m(cx), m(cy), seed) - x, cy + h3(m(cx), m(cy), seed + 7) - y);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return d2 - d1;
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export { mix };
