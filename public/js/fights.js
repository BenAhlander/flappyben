// The five boss games. Each one asks for something different:
//   hen     she fires eggs, chicks and finally herself at you from a far-off slingshot, and you have a bat
//   cow     the camera swings behind you, and you steer left and right through what he beams down
//   dragon  fireballs to weave around
//   duck    he tows you on water skis, and you jump
//   toucan  every flap fires a seed, and you blast a way through walls of fruit
// An attack is a list of things, each [what, x, y, z, size]. Everything in the list is solid.

export const HEN = 0, DUCK = 1, TOUCAN = 2, COW = 3, DRAGON = 4;
export const STYLE = { [HEN]: 'bat', [COW]: 'tilt', [DUCK]: 'ski', [TOUCAN]: 'seeds' };
// Room around each fight: between attacks, before the first and after the last.
export const PACE = { [HEN]: [1.20, 3, 0], [COW]: [1.30, 11, 9], [DRAGON]: [1.13, 0, 0], [DUCK]: [1.15, 5, 3], [TOUCAN]: [1.12, 1, 0] };
export const FLOOR = 0.78, LANE = 3.3, CRUISE = 3.1; // height on skis, how far you can steer, flying height while steering
const REACH = 11; // how far ahead of you a slingshot is let go
export const THROW = i => i === COW ? 25 : i === DUCK ? 11 : i === HEN ? REACH : 9.6;
const R = Math.random;

// What the slingshot fires, as [what, how far ahead of the last one it arrives, height, size]. 'three' is a chick that splits into three on the way.
const SHOTS = [[['egg', 0, 'you', 0.50]], [['chick', 0, 'you', 0.50]], [['egg', 2.4, 'you', 0.46], ['egg', 0, 'far', 0.46]], [['three', 0, 'you', 0.38]], [['egg', 0, 'you', 0.80]], [['chick', 2.4, 'you', 0.46], ['chick', 0, 'far', 0.46]], [['three', 0, 'you', 0.40]], [['self', 0, 'you', 1.05]]];
// The path of a shot, from the slingshot far away (s = 0) round to you (s = 1) and on past.
export function path(q, s) {
  const [sx, sy, sz] = q.from, v = Math.min(1, s), a = (1 - v) ** 3, b = 3 * v * (1 - v) ** 2, c = 3 * v * v * (1 - v), over = Math.max(0, s - 1), part = q.part * Math.min(1, Math.max(0, (s - 0.45) / 0.35)) ** 1.5;
  return [a * sx + b * (sx + 2.5) + c * 6 - over * 18, a * sy + b * (q.y + 4.5) + c * (q.y + 1.3) + v ** 3 * q.y - over * 4 - over * over * 14 + part, a * sz + b * sz * 0.6];
}
// The bat: how long a swing can hit, the rest before the next one, and how near the shot must be.
export const BAT = { hit: 0.16, rest: 0.40, reach: 0.95, prize: 3 }; // prize: hits for a bubble shield
// Fireballs as [how far ahead of the last one, height, size, sway].
const FIRE = [[[0, 'you', 0.46, 0]], [[0, 'you', 0.46, 0]], [[0, 'you', 0.46, 1.0]], [[0, 'you', 0.43, 0], [0, 'far', 0.43, 0]], [[0, 4.8, 0.66, 1.6]], [[1.0, 'you', 0.44, 0], [0, 'far', 0.44, 0.5]], [[0, 'you', 0.41, 0], [0, 'up', 0.41, 0], [0, 'down', 0.41, 0]], [[0, 'you', 0.76, 0.4]]];
// What floats past the skis, as [how far ahead, what, height]. Bubbles hang where a jump would take you.
const SKI = [[[0, 'duckling', 0.40]], [[0, 'duckling', 0.40]], [[0.75, 'duckling', 0.40], [0, 'duckling', 0.40]], [[0, 'bubble', 2.65]], [[0, 'duckling', 0.40], [0, 'duckling', 1.08]], [[1.5, 'duckling', 0.40], [0.75, 'duckling', 0.40], [0, 'duckling', 0.40]], [[0, 'bubble', 2.5], [0, 'bubble', 3.5]], [[0.75, 'duckling', 0.40], [0, 'duckling', 0.40], [0, 'duckling', 1.08]]];
// Walls of fruit as [soft fruit in the window (99 for all of it), how far it sways]. Melons shrug seeds off.
const FRUIT = [[99, 0], [99, 0], [5, 0], [4, 0], [99, 0.5], [5, 0.25], [5, 0.25], [4, 0.25]];
const ROWS = 11, GAP = 0.9; // fruit in a wall, and the space between them

// Called once, when the boss lets go of an attack.
export function aim(g, y, ease, from) {
  const at = Math.max(1.6, Math.min(7.8, y)), H = { you: at, far: at > 4.7 ? at - 3.1 : at + 3.1, up: at + 3.1, down: at - 3.1, low: 1.5, high: 6.0 };
  if (g.i === DRAGON) g.list = FIRE[g.k].map(([o, h, r, s]) => [o, H[h] ?? h, r * ease, s]);
  if (g.i === HEN) g.list = SHOTS[g.k].flatMap(([what, o, h, r]) => { const t = h === 'you' ? Math.max(1.3, Math.min(9.2, y)) : H[h]; return (what === 'three' ? [0, 1.9, -1.9] : [0]).map(part => ({ what: what === 'three' ? 'chick' : what, o, y: t, r: r * ease, part, from })); });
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
  if (g.i === HEN) for (const q of g.list || []) { if (q.taken) continue; q.s = Math.max(0, 1 - (d - q.o) / (REACH - q.o)); const [x, y, z] = path(q, q.s); out.push([q.what, px + x, y, z, q.r, q]); }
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
