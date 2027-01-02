// The five boss games. Each one asks for something different:
//   hen     bouncing eggs close off the top, then the bottom, and golden ones show the way through
//   cow     the camera swings behind you, and you steer left and right through what he beams down
//   dragon  fireballs to weave around
//   duck    he tows you on water skis, and you jump
//   toucan  every flap fires a seed, and you blast a way through walls of fruit
// An attack is a list of things, each [what, x, y, z, size]. Everything in the list is solid.

export const HEN = 0, DUCK = 1, TOUCAN = 2, COW = 3, DRAGON = 4;
export const STYLE = { [COW]: 'tilt', [DUCK]: 'ski', [TOUCAN]: 'seeds' };
// Room around each fight: between attacks, before the first and after the last.
export const PACE = { [HEN]: [1.24, 0, 0], [COW]: [1.30, 11, 9], [DRAGON]: [1.13, 0, 0], [DUCK]: [1.15, 5, 3], [TOUCAN]: [1.12, 1, 0] };
export const FLOOR = 0.78, LANE = 3.3, CRUISE = 3.1; // height on skis, how far you can steer, flying height while steering
export const THROW = i => i === COW ? 25 : i === DUCK ? 11 : 9.6;
const R = Math.random;

// Where the way through is for each attack: 'low' is under the eggs, 'high' over them, 'mid' between. It always moves, so nowhere stays safe.
const EGGS = ['low', 'high', 'low', 'mid', 'high', 'low', 'high', 'mid'];
// The eggs that close off the rest, by height as they reach you, and the golden egg in the open part. 0 is an egg just hitting the water.
const SHUT = { low: [[4.7, 6.2, 7.7, 9.2], 2.4], high: [[0, 2.0, 3.4, 4.7], 7.3], mid: [[0, 2.3, 7.1, 8.6], 4.7] };
export const PRIZE = 5; // golden eggs caught for a bubble shield
// Fireballs as [how far ahead of the last one, height, size, sway].
const FIRE = [[[0, 'you', 0.46, 0]], [[0, 'you', 0.46, 0]], [[0, 'you', 0.46, 1.0]], [[0, 'you', 0.43, 0], [0, 'far', 0.43, 0]], [[0, 4.8, 0.66, 1.6]], [[1.0, 'you', 0.44, 0], [0, 'far', 0.44, 0.5]], [[0, 'you', 0.41, 0], [0, 'up', 0.41, 0], [0, 'down', 0.41, 0]], [[0, 'you', 0.76, 0.4]]];
// What floats past the skis, as [how far ahead, what, height]. Bubbles hang where a jump would take you.
const SKI = [[[0, 'duckling', 0.40]], [[0, 'duckling', 0.40]], [[0.75, 'duckling', 0.40], [0, 'duckling', 0.40]], [[0, 'bubble', 2.65]], [[0, 'duckling', 0.40], [0, 'duckling', 1.08]], [[1.5, 'duckling', 0.40], [0.75, 'duckling', 0.40], [0, 'duckling', 0.40]], [[0, 'bubble', 2.5], [0, 'bubble', 3.5]], [[0.75, 'duckling', 0.40], [0, 'duckling', 0.40], [0, 'duckling', 1.08]]];
// Walls of fruit as [soft fruit in the window (99 for all of it), how far it sways]. Melons shrug seeds off.
const FRUIT = [[99, 0], [99, 0], [5, 0], [4, 0], [99, 0.5], [5, 0.25], [5, 0.25], [4, 0.25]];
const ROWS = 11, GAP = 0.9; // fruit in a wall, and the space between them

// Called once, when the boss lets go of an attack.
export function aim(g, y, ease) {
  const at = Math.max(1.6, Math.min(7.8, y)), H = { you: at, far: at > 4.7 ? at - 3.1 : at + 3.1, up: at + 3.1, down: at - 3.1, low: 1.5, high: 6.0 };
  if (g.i === DRAGON) g.list = FIRE[g.k].map(([o, h, r, s]) => [o, H[h] ?? h, r * ease, s]);
  if (g.i === HEN) { const [shut, open] = SHUT[EGGS[g.k]]; g.list = [...shut, open].map((h, j) => ({ gold: j === shut.length, o: j === shut.length ? 0 : (j % 2) * 0.35, len: 10 + (j % 3), r: j === shut.length ? 0.42 : 0.52 * ease, top: h || 4, p: h ? 0.5 : 0, n: null })); }
}
// Called while the level is laid out.
export function plan(g, last, ease) {
  if (g.i === COW) { let c; do c = (R() * 2 - 1) * 2.7; while (Math.abs(c - last.z) < 1.3 || Math.abs(c - last.z) > 3.4); last.z = g.hole = c; g.wide = (g.k < 2 ? 2.9 : g.k < 5 ? 2.4 : 2.6) / ease; g.few = g.k === 0 || g.k === 3; }
  if (g.i === TOUCAN) { const [soft, sway] = FRUIT[g.k], n = soft + (ease < 1 && soft < 9 ? 1 : 0), mid = Math.round((g.mid - 0.5) / GAP), lo = mid - (n >> 1); g.sway = sway; g.fruit = []; for (let j = 0; j < ROWS; j++) g.fruit.push({ j, hard: soft < 99 && (j < lo || j >= lo + n), gone: false }); }
}
// Where everything in an attack is right now. d is how far the attack still has to travel.
export function things(g, px, clock, ease) {
  const d = g.x - px, out = [];
  if (g.i === DRAGON) for (const [i, [off, y, r, sway]] of (g.list || []).entries()) out.push(['fire', px + d * 1.05 - off, Math.max(0.9, Math.min(8.9, y + Math.sin(d * 0.75 + g.ph + i * 2) * sway)), 0, r]);
  if (g.i === HEN) for (const q of g.list || []) { const X = d * 1.10 - q.o, p = q.p + X / q.len, b = p - Math.floor(p); q.floor = Math.floor(p); if (!q.taken) out.push([q.gold ? 'gold' : g.hatched ? 'chick' : 'egg', px + X, q.r * 1.15 + (q.top - q.r * 1.15) * 4 * b * (1 - b), 0, q.r, q]); }
  if (g.i === DUCK) for (const [off, what, y] of SKI[g.k]) out.push([what, g.x - off, y + (what === 'bubble' ? Math.sin(clock * 3 + g.ph) * 0.12 : 0), 0, (what === 'bubble' ? 0.46 : 0.42) * ease]);
  if (g.i === TOUCAN) for (const q of g.fruit) if (!q.gone) out.push([q.hard ? 'melon' : g.hot ? 'face' : 'orange', g.x + Math.sin(q.j * 2.3 + g.ph) * 0.08, 0.5 + q.j * GAP + Math.sin(clock * 1.8 + g.ph) * g.sway, 0, q.hard ? 0.45 : 0.43, q]);
  if (g.i === COW) { const c = g.hole + (g.hot ? Math.sin(clock * 1.5 + g.ph) * 0.55 : 0);
    if (g.few) for (const s of [-1, 1]) out.push(['cow', g.x, CRUISE, c + s * (g.wide / 2 + 0.5), 0.56]); // a pair to slip between, or go around
    else for (const s of [-1, 1]) for (let j = 0, z = g.wide / 2 + 0.45; z < 8 && Math.abs(c + s * z) < 5.2; j++, z += 0.98) out.push([g.hot || (j + g.k) % 3 === 0 ? 'cow' : 'hay', g.x, CRUISE, c + s * z, 0.48]); }
  return out;
}
// Seeds blow a hole: the fruit they meet and its soft neighbours.
export function blast(g, x, y, px, clock, ease) { let best = null, bd = 9; for (const t of things(g, px, clock, ease)) { const q = Math.abs(t[2] - y); if (Math.abs(t[1] - x) < 0.45 && q < 0.62 && q < bd) { best = t; bd = q; } } if (!best) return null; const c = best[5]; if (c.hard) return { hard: true, y: best[2] }; const list = things(g, px, clock, ease).filter(t => !t[5].hard && Math.abs(t[5].j - c.j) <= 1); for (const t of list) t[5].gone = true; return { list }; }
// How far a phone is turned like a steering wheel, from -1 to 1, however it is held.
export function wheel(e) { if (e.beta == null || e.gamma == null) return null; const k = Math.PI / 180, x = -Math.cos(e.beta * k) * Math.sin(e.gamma * k), y = Math.sin(e.beta * k), a = (screen.orientation?.angle ?? window.orientation ?? 0) * k, s = -(x * Math.cos(a) - y * Math.sin(a)); return Math.max(-1, Math.min(1, Math.sign(s) * Math.max(0, Math.abs(s) - 0.03) / 0.28)); }
