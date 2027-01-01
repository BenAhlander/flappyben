// Flappy Ben score server. One Durable Object holds the whole leaderboard in SQLite.
//   GET  /api/top    -> { top: [{ name, score }] }            ten best, one row per username
//   POST /api/run    -> { run }                               call when a run begins
//   POST /api/score  { run, name, score } -> { top }          call when it ends
import { DurableObject } from 'cloudflare:workers';

const TOP = 10, HOUR = 3600e3;
const SECONDS_PER_PILLAR = 0.9; // the game never sends pillars faster than this
const clean = s => [...String(s ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const board = env.BOARD.get(env.BOARD.idFromName('main')), route = req.method + ' ' + url.pathname.slice(4);
    try {
      if (route === 'GET /top') return json({ top: await board.top() });
      if (route !== 'POST /run' && route !== 'POST /score') return json({ error: 'not found' }, 404);
      if (+(req.headers.get('content-length') || 0) > 1000) return json({ error: 'too large' }, 413);
      const ip = req.headers.get('cf-connecting-ip') || 'local', r = route === 'POST /run' ? await board.begin(ip) : await board.submit(ip, await req.json().catch(() => null));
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
  }
  // 60 calls a minute for each visitor address, kept in memory only.
  busy(ip) { const now = Date.now(); if (this.hits.size > 5000) this.hits.clear(); const h = this.hits.get(ip); if (!h || now - h.t > 60e3) { this.hits.set(ip, { t: now, n: 1 }); return false; } return ++h.n > 60; }
  top() { return this.sql.exec('SELECT name, score FROM scores ORDER BY score DESC, at LIMIT ?', TOP).toArray(); }
  begin(ip) {
    if (this.busy(ip)) return { status: 429, body: { error: 'slow down' } };
    const id = crypto.randomUUID(), now = Date.now(); if (Math.random() < 0.05) this.sql.exec('DELETE FROM runs WHERE began < ?', now - 24 * HOUR);
    this.sql.exec('INSERT INTO runs VALUES (?, ?)', id, now); return { status: 200, body: { run: id } };
  }
  submit(ip, b) {
    if (this.busy(ip)) return { status: 429, body: { error: 'slow down' } };
    const name = clean(b?.name), score = b?.score; if (!name || !Number.isInteger(score) || score < 1 || score > 100000 || typeof b.run !== 'string') return { status: 400, body: { error: 'bad score' } };
    const run = this.sql.exec('SELECT began FROM runs WHERE id = ?', b.run).toArray()[0]; if (!run) return { status: 409, body: { error: 'unknown run' } };
    const now = Date.now(); if ((now - run.began) / 1000 < score * SECONDS_PER_PILLAR) return { status: 409, body: { error: 'too fast' } };
    this.sql.exec('DELETE FROM runs WHERE id = ?', b.run); // each run counts once
    this.sql.exec('INSERT INTO scores VALUES (?1, ?2, ?3, ?4) ON CONFLICT (key) DO UPDATE SET name = ?2, score = ?3, at = ?4 WHERE ?3 > score', name.toLowerCase(), name, score, now);
    return { status: 200, body: { top: this.top() } };
  }
}
