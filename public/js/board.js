// Leaderboard: one row per typed username, holding that name's best score.
// Shared scores live in the page's database. Every score is also kept on this device,
// so the board still works for visitors who may read the shared one but not save to it.
// When the page names a score server (<meta name="halcyon-api">), that replaces the database.
const API = document.querySelector('meta[name="halcyon-api"]')?.content || '', TOP = 10;
import { recipe, rideName } from './portrait.js';
const $ = id => document.getElementById(id);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export const cleanName = s => [...String(s ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();
const keyOf = n => 'n' + [...new TextEncoder().encode(n.toLowerCase())].map(b => b.toString(16).padStart(2, '0')).join('');

export class Board {
  constructor(pics, flyer) {
    this.pics = pics; this.flyer = flyer; // flyer() gives the recipe in use now
    this.name = cleanName(read('halcyon.name', '')); this.local = read('halcyon.board', {}); this.shared = []; this.state = 'connecting'; this.pending = null; this.queue = Promise.resolve();
    const inp = $('name'); inp.value = this.name;
    inp.addEventListener('input', () => write('halcyon.name', cleanName(inp.value))); // survives a reload mid-typing
    inp.addEventListener('blur', () => this.commit());
    $('nameform').addEventListener('submit', e => { e.preventDefault(); inp.blur(); });
    $('open').addEventListener('click', () => this.toggle(true)); $('close').addEventListener('click', () => this.toggle(false));
    this.owner = read('halcyon.owner', ''); if (!this.owner) { this.owner = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); write('halcyon.owner', this.owner); } // lets this device undo its own pictures
    this.render(); this.connect();
  }
  get isOpen() { return !$('board').hidden; }
  toggle(on) { $('board').hidden = !on; if (on) { if (API) this.refresh(); this.render(); $('close').focus(); } else $('open').focus(); }
  commit() { this.name = cleanName($('name').value); $('name').value = this.name; write('halcyon.name', this.name); if (this.name && this.pending !== null) { const s = this.pending; this.pending = null; this.record(s, this.pendingFlyer); } this.render(); this.lookUp(); }
  // A name already on the leaderboard means that player is back, whatever browser this is. Asked once for each name typed;
  // a lookup that fails is tried again at the next chance. onPlayer(player or null, key, key of the name used before).
  async lookUp() {
    const name = this.name, k = name && keyOf(name); if (!API || !name || this.looking === k || read('halcyon.known', '') === k) return; this.looking = k;
    try {
      const { player: p } = await this.ask('/player', { name }); if (this.name !== name) return;
      const was = read('halcyon.known', ''), mine = this.local[k]; write('halcyon.known', k);
      if (p && Number.isFinite(p.score) && !(mine?.score >= p.score)) { this.local[k] = { name, score: p.score, flyer: p.flyer, saved: true }; write('halcyon.board', this.local); }
      if (p) { this.hello = k; this.best = this.local[k].score; } this.onPlayer?.(p && { score: this.best, flyer: p.flyer }, k, was); this.render();
    } catch {} finally { if (this.looking === k) this.looking = null; }
  }
  // Called when a run begins. The server times each run so that impossible scores are refused.
  start() { this.run = null; this.hello = null; this.lookUp(); if (API) { const p = this.ask('/run', {}).then(r => r.run).catch(() => null); this.run = p; } }
  async ask(path, body) { const r = await fetch(API + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}); if (!r.ok) throw { code: r.status >= 400 && r.status < 500 && r.status !== 429 ? 'refused' : 'unavailable' }; return r.json(); }
  take(list) { this.shared = list.filter(r => typeof r.name === 'string' && Number.isFinite(r.score)).map(r => ({ key: keyOf(cleanName(r.name)), name: cleanName(r.name) || 'Unnamed', score: Math.floor(r.score), flyer: r.flyer })); this.state = 'live'; }
  async refresh() { try { this.take((await this.ask('/top')).top); } catch { if (this.state !== 'live') this.state = 'offline'; } this.render(); }
  // Taking a photo away also takes it off every score this device has set. Retried later if the board can't be reached.
  removeFace() { this.pendingFlyer && delete this.pendingFlyer.face; for (const r of Object.values(this.local)) if (r.flyer) delete r.flyer.face; write('halcyon.board', this.local); write('halcyon.faceoff', true); this.sync(); }
  async takeDown() {
    if (!read('halcyon.faceoff', false)) return;
    if (API) this.take((await this.ask('/faceoff', { owner: this.owner })).top);
    else for (const k of Object.keys(this.local)) { const ref = this.db.doc('scores/' + k), now = await ref.get(), d = now.exists && now.data(); if (d && d.owner === this.owner && d.flyer?.face) { const { face, ...flyer } = d.flyer; await ref.set({ ...d, flyer }); } }
    write('halcyon.faceoff', false); this.render();
  }
  // Called when a run ends.
  finish(score) { this.pending = null; const f = recipe(this.flyer()); if (this.name) this.record(score, f); else if (score > 0) { this.pending = score; this.pendingFlyer = f; } this.render(); }
  clearPending() { this.pending = null; }
  record(score, flyer) {
    if (score < 1) return; const k = keyOf(this.name), old = this.local[k];
    if (!old || score > old.score) { this.local[k] = { name: this.name, score, flyer, saved: false }; if (API) { const row = this.local[k]; Promise.resolve(this.run).then(id => { row.run = id; write('halcyon.board', this.local); this.sync(); }); } write('halcyon.board', this.local); }
    else { const r = this.shared.find(r => r.key === k); if (r && !r.flyer) this.fill(k, this.name, score, flyer, r.score); } // an older score with no character yet: playing again under that name gives it one
    this.sync();
  }
  // Scores saved before characters were recorded. This device knows it set one when its own score matches the board's.
  async fill(k, name, score, flyer, best) {
    try {
      if (API) this.take((await (score === best ? this.ask('/flyer', { name, score, flyer, owner: this.owner }) : this.ask('/score', { run: await this.run, name, score, flyer, owner: this.owner }))).top);
      else if (this.db && this.canWrite) { const ref = this.db.doc('scores/' + k), now = await ref.get(), d = now.exists && now.data(); if (d && !d.flyer) await ref.set({ ...d, flyer, owner: this.owner }); }
      this.render();
    } catch {}
  }
  async fillOld() { for (const r of [...this.shared]) { const mine = this.local[r.key]; if (!r.flyer && mine && mine.score === r.score) await this.fill(r.key, mine.name, r.score, mine.flyer ||= recipe(this.flyer()), r.score); } write('halcyon.board', this.local); }
  async connect() {
    if (API) { this.canWrite = true; await this.refresh(); await this.sync(); this.fillOld(); this.lookUp(); return; }
    const slow = setTimeout(() => { if (this.state === 'connecting') { this.state = 'offline'; this.render(); } }, 10000);
    try {
      const db = await window.claude?.use?.('db'); if (!db) { this.state = 'offline'; clearTimeout(slow); return this.render(); }
      this.db = db; const user = await window.claude.use('user'), can = user ? await user.can('data.write') : null; this.canWrite = can !== false;
      db.collection('scores').orderBy('score', 'desc').limit(TOP).onSnapshot(s => {
        this.shared = s.docs.map(d => ({ key: d.id, ...d.data() })).filter(r => typeof r.name === 'string' && Number.isFinite(r.score)).map(r => ({ key: r.key, name: cleanName(r.name) || 'Unnamed', score: Math.floor(r.score), flyer: r.flyer }));
        if (!s.metadata.fromCache) { clearTimeout(slow); this.state = 'live'; if (!this.filled) { this.filled = true; this.sync().then(() => this.fillOld()); } } this.render();
      }, () => { clearTimeout(slow); this.state = 'offline'; this.render(); });
      this.sync();
    } catch { clearTimeout(slow); this.state = 'offline'; this.render(); }
  }
  sync() { this.queue = this.queue.then(() => this.push()).catch(() => {}); return this.queue; }
  async push() {
    if (API) {
      await this.takeDown();
      for (const [k, r] of Object.entries(this.local)) {
        if (r.saved || r.refused || !r.run) continue;
        try { this.take((await this.ask('/score', { run: r.run, name: r.name, score: r.score, flyer: r.flyer, owner: this.owner })).top); r.saved = true; } catch (e) { if (e?.code !== 'refused') break; r.refused = true; }
        write('halcyon.board', this.local);
      }
      return this.render();
    }
    if (!this.db || !this.canWrite) return; await this.takeDown();
    for (const [k, r] of Object.entries(this.local)) {
      if (r.saved) continue;
      try { const ref = this.db.doc('scores/' + k), now = await ref.get(), top = now.exists ? now.data().score : 0; if (!(top >= r.score)) await ref.set({ name: r.name, score: r.score, ...(r.flyer && { flyer: r.flyer }), owner: this.owner, at: new Date().toISOString() }); if (this.local[k] === r) { r.saved = true; write('halcyon.board', this.local); } }
      catch (e) { if (e?.code === 'invalid_argument') { this.canWrite = false; } break; } // not allowed to save here: keep it on this device
    }
    this.render();
  }
  // The ten best names, then this player's own line if it falls outside them.
  rows() {
    const me = this.name ? keyOf(this.name) : '', m = new Map(this.shared.map(r => [r.key, { ...r }]));
    for (const [k, r] of Object.entries(this.local)) { const s = m.get(k); if ((!s || r.score > s.score) && (!r.saved || this.state !== 'live')) m.set(k, { key: k, name: r.name, score: r.score, flyer: r.flyer, here: !r.saved }); }
    const all = [...m.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).map((r, i) => ({ ...r, rank: i + 1 })), top = all.slice(0, TOP), mine = all.find(r => r.key === me) || (this.local[me] && { key: me, ...this.local[me] });
    if (mine && !top.some(r => r.key === me)) top.push({ ...mine, rank: '' });
    return top;
  }
  // Everyone else on the board, lowest score first.
  rivals() { const me = this.name ? keyOf(this.name) : ''; return this.shared.filter(r => r.key !== me && r.score > 0).sort((a, b) => a.score - b.score); }
  // The flyer that set the score. Older scores with none recorded show the kingfisher everyone starts with.
  picture(r) {
    const s = document.createElement('span'); s.className = 'p'; const f = r.flyer && typeof r.flyer === 'object' ? r.flyer : recipe(null);
    this.pics.get(f).then(u => { if (!u) { s.textContent = [...r.name][0].toUpperCase(); return; } const i = new Image(); i.alt = rideName(f); i.src = u; s.append(i); }); return s;
  }
  render() {
    const all = this.rows(), me = this.name ? keyOf(this.name) : '', rank = all.findIndex(r => r.key === me);
    const draw = (el, rows) => el.replaceChildren(...rows.map(r => { const li = document.createElement('li'); if (r.key === me) li.className = 'me'; for (const [c, t] of [['r', r.rank], ['p', r], ['n', r.name], ['s', r.score]]) { if (c === 'p') { li.append(this.picture(r)); continue; } const s = document.createElement('span'); s.className = c; s.textContent = t; li.append(s); } return li; }));
    draw($('full'), all);
    const top = all.slice(0, 3); if (rank > 2) top.push(all[rank]); draw($('top'), top);
    $('empty').hidden = all.length > 0;
    const onlyHere = all.some(r => r.here);
    $('note').textContent = this.state === 'connecting' ? 'Connecting to the shared leaderboard' : this.state === 'offline' ? 'The shared leaderboard isn’t available here. These scores are saved on this device.' : onlyHere && !this.canWrite ? 'Your own scores are saved on this device only.' : 'Top 10. Best score for each username.';
    $('namelabel').textContent = this.pending !== null ? 'Type a username to save this score' : this.hello && this.hello === me ? `Welcome back! Your best is ${Math.max(this.best, this.local[me]?.score || 0)}` : 'Username';
  }
}
