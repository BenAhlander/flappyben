// Flappy Ben score server. One Durable Object holds the whole leaderboard in SQLite.
//   GET  /api/top    -> { top: [{ name, score, flyer }] }            ten best, one row per username
//   POST /api/run    -> { run }                               call when a run begins
//   POST /api/faceoff { owner } -> { top }                    removes the face from that device's scores
//   POST /api/flyer  { name, score, flyer, owner } -> { top }   adds a character to a score that has none
//   POST /api/player { name } -> { player: { name, score, flyer } | null }   a username's best, for a returning player
//   POST /api/score  { run, name, score, flyer, owner } -> { top }          call when it ends
import { DurableObject } from 'cloudflare:workers';

const TOP = 10, HOUR = 3600e3;
const SECONDS_PER_PILLAR = 0.9; // the game never sends pillars faster than this
const clean = s => [...String(s ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();
// The flyer that set a score: a recipe the game draws a picture from. Known fields only.
// `face` is a small JPEG thumbnail, sent when the player has saved a selfie after the game's notice.
const RIDES = ['kingfisher', 'toucan', 'flamingo', 'owl', 'chicken', 'penguin', 'duck', 'paper', 'biplane', 'jet'], HATS = ['none', 'party', 'top', 'crown', 'propeller', 'halo'];
const flyerOf = f => {
  if (!f || typeof f !== 'object' || !RIDES.includes(f.ride)) return null; const hex = v => (/^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '#888888'), num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 1);
  const face = typeof f.face === 'string' && f.face.length < 12000 && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(f.face) ? { face: f.face } : {};
  return JSON.stringify({ ride: f.ride, a: hex(f.a), b: hex(f.b), c: hex(f.c), size: num(f.size, 0.8, 1.35), nose: num(f.nose, 0.6, 1.8), wing: num(f.wing, 0.75, 1.35), hat: HATS.includes(f.hat) ? f.hat : 'none', eyes: f.eyes === true, rider: f.rider === true, ...face });
};
// A random id kept on the player's device. It is never sent back out.
const ownerOf = v => (typeof v === 'string' && /^[0-9a-f]{32}$/.test(v) ? v : null);
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const board = env.BOARD.get(env.BOARD.idFromName('main')), route = req.method + ' ' + url.pathname.slice(4);
    try {
      if (route === 'GET /top') return json({ top: await board.top() });
      if (!['POST /run', 'POST /score', 'POST /faceoff', 'POST /flyer', 'POST /player'].includes(route)) return json({ error: 'not found' }, 404);
      if (+(req.headers.get('content-length') || 0) > 16000) return json({ error: 'too large' }, 413);
      const ip = req.headers.get('cf-connecting-ip') || 'local', r = route === 'POST /run' ? await board.begin(ip) : route === 'POST /faceoff' ? await board.faceOff(ip, await req.json().catch(() => null)) : route === 'POST /player' ? await board.player(ip, await req.json().catch(() => null)) : route === 'POST /flyer' ? await board.addFlyer(ip, await req.json().catch(() => null)) : await board.submit(ip, await req.json().catch(() => null));
      return json(r.body, r.status);
    } catch (e) { console.error(e); return json({ error: 'unavailable' }, 503); }
  },
};

export class Leaderboard extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.hits = new Map();
    this.sql.exec(`CREATE TABLE IF NOT EXISTS scores (key TEXT PRIMARY KEY, name TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS by_score ON scores (score DESC, at);
      CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, began INTEGER NOT NULL);`);
    for (const col of ['flyer', 'owner']) if (!this.sql.exec("SELECT 1 FROM pragma_table_info('scores') WHERE name = ?", col).toArray().length) this.sql.exec(`ALTER TABLE scores ADD COLUMN ${col} TEXT`); // boards made before flyers were saved
  }
  // 60 calls a minute for each visitor address, kept in memory only.
  busy(ip) { const now = Date.now(); if (this.hits.size > 5000) this.hits.clear(); const h = this.hits.get(ip); if (!h || now - h.t > 60e3) { this.hits.set(ip, { t: now, n: 1 }); return false; } return ++h.n > 60; }
  top() { return this.sql.exec('SELECT name, score, flyer FROM scores ORDER BY score DESC, at LIMIT ?', TOP).toArray().map(r => ({ name: r.name, score: r.score, ...(r.flyer && { flyer: JSON.parse(r.flyer) }) })); }
  begin(ip) {
    if (this.busy(ip)) return { status: 429, body: { error: 'slow down' } };
    const id = crypto.randomUUID(), now = Date.now(); if (Math.random() < 0.05) this.sql.exec('DELETE FROM runs WHERE began < ?', now - 24 * HOUR);
    this.sql.exec('INSERT INTO runs VALUES (?, ?)', id, now); return { status: 200, body: { run: id } };
  }
  // Typing a username carries on as that player, from any browser. Their selfie is left out: only the flyer travels.
  player(ip, b) {
    if (this.busy(ip)) return { status: 429, body: { error: 'slow down' } }; const name = clean(b?.name); if (!name) return { status: 400, body: { error: 'bad name' } };
    const r = this.sql.exec("SELECT name, score, json_remove(flyer, '$.face') AS flyer FROM scores WHERE key = ?", name.toLowerCase()).toArray()[0];
    return { status: 200, body: { player: r ? { name: r.name, score: r.score, ...(r.flyer && { flyer: JSON.parse(r.flyer) }) } : null } };
  }
  faceOff(ip, b) {
    if (this.busy(ip)) return { status: 429, body: { error: 'slow down' } }; const owner = ownerOf(b?.owner); if (!owner) return { status: 400, body: { error: 'bad owner' } };
    this.sql.exec("UPDATE scores SET flyer = json_remove(flyer, '$.face') WHERE owner = ? AND flyer IS NOT NULL", owner); return { status: 200, body: { top: this.top() } };
  }
  // Scores set before characters were saved. Only fills an empty one, and only for someone who knows the exact score.
  addFlyer(ip, b) {
    if (this.busy(ip)) return { status: 429, body: { error: 'slow down' } }; const name = clean(b?.name), flyer = flyerOf(b?.flyer); if (!name || !flyer || !Number.isInteger(b.score)) return { status: 400, body: { error: 'bad flyer' } };
    this.sql.exec('UPDATE scores SET flyer = ?, owner = ? WHERE key = ? AND score = ? AND flyer IS NULL', flyer, ownerOf(b.owner), name.toLowerCase(), b.score); return { status: 200, body: { top: this.top() } };
  }
  submit(ip, b) {
    if (this.busy(ip)) return { status: 429, body: { error: 'slow down' } };
    const name = clean(b?.name), score = b?.score; if (!name || !Number.isInteger(score) || score < 1 || score > 100000 || typeof b.run !== 'string') return { status: 400, body: { error: 'bad score' } };
    const run = this.sql.exec('SELECT began FROM runs WHERE id = ?', b.run).toArray()[0]; if (!run) return { status: 409, body: { error: 'unknown run' } };
    const now = Date.now(); if ((now - run.began) / 1000 < score * SECONDS_PER_PILLAR) return { status: 409, body: { error: 'too fast' } };
    this.sql.exec('DELETE FROM runs WHERE id = ?', b.run); // each run counts once
    this.sql.exec('INSERT INTO scores (key, name, score, at, flyer, owner) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (key) DO UPDATE SET name = ?2, score = ?3, at = ?4, flyer = COALESCE(?5, flyer), owner = ?6 WHERE ?3 > score', name.toLowerCase(), name, score, now, flyerOf(b.flyer), ownerOf(b.owner));
    this.sql.exec('UPDATE scores SET flyer = ?, owner = ? WHERE key = ? AND flyer IS NULL', flyerOf(b.flyer), ownerOf(b.owner), name.toLowerCase()); // an older score gets its character on the next run
    return { status: 200, body: { top: this.top() } };
  }
}
