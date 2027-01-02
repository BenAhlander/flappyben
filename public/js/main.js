import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Sky, shared, SUN, SUN_COLOR, HAZE } from './sky.js';
import { Water } from './water.js';
import { buildRocks } from './rock.js';
import { Debris, contourTexture } from './bird.js';
import { Flyer } from './flyer.js';
import { Shop, savedFlyer, savedFace } from './shop.js';
import { Board } from './board.js';
import { Portraits } from './portrait.js';
import { Boss, EVERY, FIGHT, isBoss, kindAt } from './boss.js';
import { BAT, PACE, FLOOR, LANE, CRUISE, COW, wheel } from './fights.js';
import { Powers, SNITCH } from './power.js';
import { Sound } from './audio.js';
import { fbm, smooth, mix } from './noise.js';

const $ = id => document.getElementById(id), T = window.__test || {};
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get(k = 'best') { try { return +localStorage.getItem('halcyon.' + k) || 0; } catch { return 0; } }, set(v, k = 'best') { try { localStorage.setItem('halcyon.' + k, v); } catch {} } };

// ---- tuning (world units; the bird is about one unit long) ----
const CEIL = 9.7, SPACING = 4.7, FLAP = 5.8;
const G = 21, HANG = 0.68, MAXFALL = -9.5;  // gravity eases near the top of each arc, so the bird hangs for a beat
const SINK = 2.5, GLIDE = 7;                // holding: sink speed the wings settle to, and how quickly they catch the air
// The world keeps getting faster, and obstacles move apart to match, so there is always the same time between two of them.
const baseAt = n => 3.25 + Math.min(1, n / 45) * 1.15, speedAt = n => baseAt(n) + 1.7 * (1 - Math.exp(-Math.max(0, n - 12) / 75)), spaceAt = n => SPACING * speedAt(n) / baseAt(n), rushAt = n => (speedAt(n) - baseAt(n)) / 1.7;
const gapAt = n => 3.15 - Math.min(1, n / 40) * 0.70;

// Grandpa mode: slower, roomier, a free shield at the start and after every boss, more powerups. Its scores never reach the leaderboard.
const GRANDPA = { pace: 0.85, room: 0.70, ball: 0.85, treat: 7, notes: ['Easy does it!', 'Mind the hip!', 'Back in my day…', 'Steady, sonny!'] };

async function boot() {
  const canvas = $('view'), bar = $('bar'), step = async (a, b, t) => { bar.style.width = (a + (b - a) * t) * 100 + '%'; await new Promise(r => setTimeout(r, 0)); };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setPixelRatio(1);

  const sky = new Sky(renderer, T.quality || 1); await sky.bake(0, 8, 6, 2048, t => { bar.style.width = t * 45 + '%'; }); const dayEnv = sky.envMap;
  const scene = new THREE.Scene(); scene.environment = dayEnv; scene.environmentIntensity = 0.85; scene.add(sky.dome);
  const rocks = await buildRocks(t => step(0.45, 0.85, t)); scene.add(rocks.group);
  const water = new Water(); scene.add(water.mesh); await step(0, 1, 0.9);
  const mine = savedFlyer(), bird = new Flyer(scene, mine, await savedFace()), debris = new Debris(contourTexture()); debris.paint(bird.colors); scene.add(debris.f, debris.d);
  const sun = new THREE.DirectionalLight(SUN_COLOR, 4.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 50 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; scene.add(sun, sun.target);

  const snd = new Sound(), boss = new Boss(scene, snd, water, debris); await boss.build(t => step(0.9, 0.95, t)); boss.ready(); const pow = boss.pow = new Powers(scene, snd);

  // drifting mist just above the water
  const mist = new THREE.Group(); {
    const n = 96, px = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * 2 - 1, v = y / n * 2 - 1, e = Math.max(0, 1 - Math.hypot(u, v)); px[(y * n + x) * 4 + 3] = 255 * Math.min(1, Math.max(0, e * 1.5 * (0.5 + fbm(u * 3, v * 3, 4, 4) * 1.1))); }
    const t = new THREE.DataTexture(px, n, n); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...shared, t: { value: t } }, vertexShader: 'varying vec2 vUv; varying vec3 vR; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vR = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vR; uniform sampler2D t; ${HAZE} void main(){ vec3 s = horizon(normalize(vR)); gl_FragColor = vec4(s * 1.02, texture2D(t, vUv).a * 0.42); }` });
    for (let i = 0; i < 9; i++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m), z = [-14, -24, -40][i % 3]; q.scale.set(-z * 1.3, -z * 0.16, 1); q.position.set(i * 9, -z * 0.045, z); q.userData.span = 81; mist.add(q); }
  } scene.add(mist);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.3, 2500);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera)); const bloom = new UnrealBloomPass(new THREE.Vector2(64, 64), 0.16, 0.7, 1.15); composer.addPass(bloom);
  { const m = bloom.materialHighPassFilter; m.fragmentShader = m.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); if (!(texel.r + texel.g + texel.b < 1e4)) texel = vec4(0.0);'); } // one bad pixel must never spread over the screen

  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uTime: shared.uTime, flash: { value: 0 }, expo: { value: 1 }, asp: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime, flash, asp, expo;
    vec3 aces(vec3 c){ c = mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777) * c; c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081); return clamp(mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602) * c, 0.0, 1.0); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb; if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.5); vec2 q = (vUv - 0.5) * vec2(min(asp, 1.0), min(1.0 / asp, 1.0));
      c *= 1.30 * expo * vec3(1.03, 1.0, 0.96) * (1.0 - dot(q, q) * 0.75); c = aces(c + flash * 0.5);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.17); c = mix(c * vec3(0.97, 1.0, 1.035), c * vec3(1.03, 1.0, 0.965), smoothstep(0.1, 0.8, l));
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; gl_FragColor = vec4(c + g * 0.022, 1.0);
    }` }); composer.addPass(grade);

  // ---- quality follows the device ----
  let scale = Math.min(window.devicePixelRatio || 1, 2) * (T.scale || 1), W = 1, H = 1;
  const resize = () => { W = canvas.clientWidth || 1; H = canvas.clientHeight || 1; const w = Math.round(W * scale), h = Math.round(H * scale); renderer.setSize(w, h, false); composer.setPixelRatio(1); composer.setSize(w, h); bloom.setSize(w >> 1, h >> 1); water.resize(w * 0.5, h * 0.5); camera.aspect = W / H; camera.updateProjectionMatrix(); grade.uniforms.asp.value = W / H; };
  new ResizeObserver(resize).observe(canvas); resize();

  // ---- columns ----
  const cols = Array.from({ length: 9 }, () => { const mk = a => a.map(v => { const g = new THREE.Group(), r = new THREE.Mesh(v.rock, rocks.near), p = new THREE.Mesh(v.plants, rocks.plantMat); r.castShadow = r.receiveShadow = p.castShadow = p.receiveShadow = true; g.add(r, p); g.visible = false; scene.add(g); return g; }); return { lo: mk(rocks.lower), hi: mk(rocks.upper), on: false }; });
  let nextX = 0, count = 0, lastMid = 4.8;
  let flit = SNITCH.first; // the pillar the next snitch hides beside
  let treat = 7; // the obstacle the next powerup floats in front of
  const spawn = () => { const foe = isBoss(count), c = cols.find(c => !c.on); if (!c && !foe) return false; const pace = foe && PACE[kindAt(count)]; if (foe && count % EVERY === 0) nextX += 6.5 * spaceAt(count) / SPACING + pace[1]; const gap = gapAt(count) + (S.easy ? GRANDPA.room : 0), lo = 1.35 + gap / 2, hi = 8.5 - gap / 2;  const was = lastMid; let m; do m = lo + Math.random() * (hi - lo); while (Math.abs(m - lastMid) > 3.3 - rushAt(count) * 0.5); lastMid = m;
    if (foe) { boss.add(nextX, m, count); nextX += spaceAt(count) * pace[0]; if (++count % EVERY === FIGHT) { nextX += 4.5 + pace[2]; treat = count + 3; } return true; } // open air before and after a fight
    if (count >= treat && count % EVERY !== FIGHT) { pow.add(nextX - spaceAt(count) / 2, Math.max(2.2, Math.min(7.6, (was + m) / 2 + (Math.random() - 0.5) * 1.2))); treat = count + (S.easy ? GRANDPA.treat : 11) + (Math.random() * 5 | 0); }
    Object.assign(c, { on: true, x: nextX, yl: m - gap / 2, yh: m + gap / 2, il: Math.random() * 4 | 0, ih: Math.random() * 4 | 0, done: false, out: [false, false] }); if (count >= flit && count % EVERY > FIGHT - (count < EVERY ? EVERY : 0) && count % EVERY < EVERY - 3 && !pow.hunt) { pow.hide(c.x, m, [c.yl - 0.5, c.yh + 0.5].filter(y => y > 0.9 && y < 9)); flit = count + SNITCH.every + (Math.random() * SNITCH.spread | 0); } c.lo.forEach((g, i) => { g.visible = i === c.il; g.position.set(c.x, c.yl, 0); }); c.hi.forEach((g, i) => { g.visible = i === c.ih; g.position.set(c.x, c.yh, 0); }); nextX += spaceAt(count); count++; return true; };
  const clearCols = () => { for (const c of cols) { c.on = false; [...c.lo, ...c.hi].forEach(g => g.visible = false); } boss.reset(); pow.reset(); };

  // ---- state ----
  const pics = new Portraits(renderer, dayEnv), board = new Board(pics, () => ({ ...bird.cfg, face: bird.rider && shop.thumb })), S = { mode: 'menu', x: 0, y: 4.9, px: 0, py: 4.9, vy: 0, held: false, lift: 0, mom: 0, lead: 0, n: 0, easy: !!store.get('grandpa'), best: 0, pitch: 0, roll: 0, slow: 0, deadT: 0, hero: 1, shake: 0, wet: false, t: 0, spin: 0, sky: 0, run: 0, small: 1, seen: 0, z: 0, zv: 0, chase: 0, jumps: 0, want: 0, ask: false };
  pics.allowed = () => S.mode !== 'play' && S.mode !== 'dead';
  const show = m => { document.body.dataset.mode = m; };
  const setScore = () => { $('score').textContent = S.n; };
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) { $('go').textContent = 'Click or press space to fly, hold to glide'; $('again').textContent = 'Click or press space to fly again'; }
  const ease = on => { S.easy = on; S.best = store.get(on ? 'gbest' : 'best'); const el = $('grandpa'); el.textContent = `Grandpa mode ${on ? 'on' : 'off'}`; el.setAttribute('aria-pressed', on); $('best0').textContent = on ? `Slower and roomier, no leaderboard${S.best ? `. Best ${S.best}` : ''}` : S.best ? `Best ${S.best}` : ''; };
  ease(S.easy); $('grandpa').addEventListener('click', () => { ease(!S.easy); store.set(S.easy ? 1 : 0, 'grandpa'); $('grandpa').blur(); });
  const cushion = () => { if (S.easy) pow.gain(); };
  const soundLabel = () => { $('mute').textContent = ['Music on', 'Effects only', 'Sound off'][snd.mode]; };
  try { snd.mode = +localStorage.getItem('halcyon.sound') % 3 || 0; } catch {} soundLabel();
  const shop = new Shop(mine, bird.face, (c, f) => { bird.build(c, f); debris.paint(bird.colors); bird.flap(); snd.flap(bird.sound); }, () => { S.mode = 'menu'; owed = null; show('menu'); });
  shop.onRemove = () => board.removeFace();
  // A returning player gets their best score and flyer back. A flyer just built in this browser is kept, unless it belongs to another name.
  let owed = null; const hangar = () => { try { return JSON.parse(localStorage.getItem('halcyon.hangar')) || {}; } catch { return {}; } }, dress = () => { if (owed) { const c = owed; owed = null; shop.wear(c); } };
  board.onPlayer = (p, key, was) => {
    const h = hangar(), built = localStorage.getItem('halcyon.flyer'); if (was) { h[was] = { trail: bird.cfg.trail, ...(owed || bird.cfg), face: undefined }; try { localStorage.setItem('halcyon.hangar', JSON.stringify(h)); } catch {} } owed = null; if (!p) return;
    const best = was ? p.score : Math.max(p.score, store.get()); store.set(best); if (!S.easy) { S.best = best; $('best0').textContent = `Best ${best}`; if (S.mode === 'dead' || S.mode === 'over') $('best').textContent = S.n >= best ? 'New best' : `Best ${best}`; }
    if (was || !built) owed = h[key] || p.flyer || null; if (S.mode === 'menu') dress();
  };
  $('create').addEventListener('click', () => { snd.start(); if (S.mode === 'over') { clearCols(); debris.clear(); bird.reset(); S.y = S.py = 4.9; S.pitch = 0; S.wet = false; snd.music?.dip(false); } dress(); S.mode = 'shop'; shop.draw(); show('shop'); $('create').blur(); });
  function begin() { dress(); bird.reset(); board.clearPending(); if (!S.easy) board.start(); clearCols(); boss.ease = S.easy ? GRANDPA.ball : 1; debris.clear(); count = T.from || 0; treat = count + 7; flit = count + SNITCH.first; lastMid = 4.8; nextX = S.x + 9.5; const n0 = count; for (let i = 0; i < 6; i++) spawn(); Object.assign(S, { mode: 'play', n: n0, vy: 0, wet: false, slow: 0, spin: 0, lift: 0, mom: 0, run: 0, seen: 0, z: 0, pz: 0, zv: 0, jumps: 0, want: 0, chase: 0, camZ: 0, ask: false }); steer.at = 0; S.rival = null; note(''); rival(); cushion(); if (S.y < 3 || S.y > 7) S.y = 4.9; S.px = S.x; S.py = S.y; snd.layer(1); snd.music?.dip(false); setScore(); show('play'); if (bird.sound === 'bird') snd.call(); flap(); }
  function flap() {
    if (boss.style === 'ski') { if (S.jumps > 1) { S.want = 0.14; return; } S.vy = S.jumps ? 8.2 : 9.6; S.lift = 0; S.jumps++; S.want = 0; bird.flap(); snd.flap(bird.sound); if (S.jumps === 1) { snd.hiss(900, 2600, 0.16, 0.2); water.ripple(S.x, 0, 0.6); } return; }
    if (boss.style === 'tilt') { bird.flap(); return; }
    if (boss.style === 'bat') boss.swing();
    if (boss.style === 'seeds') boss.seed(S.x, S.y);
    S.vy = Math.max(S.vy, FLAP * 0.72); S.lift = 0.06; // answers at once, then swells
    bird.flap(); snd.flap(bird.sound); if (S.y < 1.5) water.ripple(S.x, 0.1, 0.35); }
  function press() { snd.start(); if (S.mode === 'menu') begin(); else if (S.mode === 'play') flap(); else if (S.mode === 'over' && S.deadT > 0.9) { S.y = 4.9; S.pitch = 0; begin(); } }
  function crash(splash) { S.mode = 'dead'; S.held = false; snd.air(0); snd.music?.dip(true); snd.layer(0); S.deadT = 0; S.shake = calm ? 0 : 1; S.slow = splash ? 0 : 0.22; if (!splash) { debris.burst(bird.group.position, 22, 0.5); snd.hit(); bird.eject(2); S.vy = 2.2; S.spin = -5; } const rec = S.n > S.best; if (rec) { S.best = S.n; store.set(S.best, S.easy ? 'gbest' : 'best'); } $('final').textContent = S.n; $('word').textContent = (S.n === 1 ? 'point' : 'points') + (boss.beaten ? `, ${boss.beaten} boss${boss.beaten > 1 ? 'es' : ''} beaten` : ''); $('best').textContent = (S.easy ? 'Grandpa mode: ' : '') + (rec ? 'New best' : `Best ${S.best}`).replace(/^./, c => S.easy ? c.toLowerCase() : c); if (S.easy) $('word').textContent += ', not on the leaderboard'; else board.finish(S.n); { const r = ahead(); $('chase').textContent = r && S.n > 0 ? `${r.score - S.n + 1} more to pass ${r.name}` : ''; } show('dead'); }
  // ---- steering, for the fight seen from behind: a tilted phone, the mouse, a dragging finger or the arrow keys ----
  const steer = { at: 0, tilt: null, keys: 0, drag: null, asked: false }, touch = matchMedia('(pointer: coarse)').matches;
  const onTilt = e => { const k = wheel(e); if (k !== null) steer.tilt = k; }, listen = () => addEventListener('deviceorientation', onTilt);
  const needsAsk = () => touch && !steer.asked && steer.tilt === null && typeof window.DeviceOrientationEvent?.requestPermission === 'function'; if (touch) listen();
  const askDone = () => { $('ask').hidden = true; S.ask = false; S.held = false; steer.tilt = null; $('card').children[1].textContent = steerHint(); };
  const steerHint = () => !touch ? 'Steer with the mouse or the arrow keys' : steer.tilt !== null || steer.granted ? 'Tilt your phone to steer' : 'Drag to steer';
  $('asktilt').addEventListener('click', async () => { steer.asked = true; try { if (await DeviceOrientationEvent.requestPermission() === 'granted') steer.granted = true; } catch {} askDone(); });
  $('askdrag').addEventListener('click', () => { steer.asked = true; askDone(); });
  addEventListener('pointermove', e => { if (boss.style !== 'tilt') return; if (e.pointerType === 'mouse') steer.at = Math.max(-1, Math.min(1, (e.clientX / innerWidth * 2 - 1) * 1.5)); else if (steer.drag !== null && steer.tilt === null) { steer.at = Math.max(-1, Math.min(1, steer.at + (e.clientX - steer.drag) / Math.min(innerWidth, 520) * 3.2)); steer.drag = e.clientX; } });
  addEventListener('pointerdown', e => { steer.drag = e.clientX; }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { steer.drag = null; });
  const keyDir = { ArrowLeft: -1, a: -1, A: -1, ArrowRight: 1, d: 1, D: 1 }; addEventListener('keydown', e => { if (keyDir[e.key] && S.mode === 'play') { e.preventDefault(); steer.keys = keyDir[e.key]; } }); addEventListener('keyup', e => { if (keyDir[e.key] === steer.keys) steer.keys = 0; });
  // ---- the next name on the leaderboard to beat ----
  const ahead = () => S.easy ? null : board.rivals().find(r => r.score >= S.n) || null;
  const rival = () => { const r = ahead(), el = $('rival'); if (S.rival && !S.easy && S.n > S.rival.score) { note(`You passed ${S.rival.name}!`, true); snd.brass([62, 69, 74], 0.5, 0.05); pow.burst(S.x, S.y, 30, '#ffd98a', 4); } S.rival = r; el.textContent = r ? `Next to beat: ${r.name}, ${r.score}` : ''; el.hidden = !r || !!boss.mode; };
  const note = (text, loud) => { const el = $('note2'); el.classList.remove('go'); if (!text) return; el.textContent = text; void el.offsetWidth; el.classList.toggle('loud', !!loud); el.classList.add('go'); };
  // Something may end the run: a shield can take it instead.
  pow.onCatch = () => { note('Invincible!', true); S.shake = calm ? 0 : 0.6; if (!calm) S.slow = 0.10; };
  const smash = (c, i) => { c.out[i] = true; (i ? c.hi : c.lo).forEach(g => { g.visible = false; }); pow.smash(c.x, S.y); snd.hit(); snd.drum(0, 0.9); S.shake = calm ? 0 : 1; note('Smash!', true); };
  const strike = splash => { if (pow.gold) { if (splash) { S.vy = 8.5; S.lift = 0; S.y = S.py = 0.35; snd.splash(); debris.splash(S.x, 0.15, 0.8); } return; } const held = pow.shields > 0, safe = pow.inv > 0; if ((splash && !held) || !pow.save(S.x, S.y)) return crash(splash); if (held && (splash || !safe)) { S.vy = splash ? 8.5 : Math.max(S.vy, 2.5); S.lift = 0; S.shake = calm ? 0 : 0.7; note(pow.shields ? `Saved! ${pow.shields} shield${pow.shields > 1 ? 's' : ''} left` : 'Saved!', true); if (splash) { S.y = S.py = 0.35; snd.splash(); debris.splash(S.x, 0.15, 0.8); } } };
  // A boss's attack dodged. Perfect streaks carry over a fight.
  const dodge = g => { S.n++; setScore(); snd.pass(S.n, false, 0); if (g.near < 0.30 && !pow.gold && pow.inv <= 0) { note(S.easy ? GRANDPA.notes[S.n % GRANDPA.notes.length] : 'Phew!'); snd.close(); } after(); };
  boss.onKnock = (n, her) => { if (!calm) S.slow = her ? 0.35 : 0.06; if (n === BAT.prize && pow.gain()) { snd.power('shield'); note('Free bubble shield!', true); } else note(her ? 'Out of the park!' : n < BAT.prize ? `Home run! ${n} of ${BAT.prize}` : 'Home run!', true); };
  const point = (mid, lo, hi) => { S.n++; setScore(); const clean = Math.abs(S.y - mid) < 0.36, room = Math.min(hi - S.y, S.y - lo); S.run = clean ? S.run + 1 : 0; snd.pass(S.n, clean, S.run - 1); if (clean) pow.burst(S.x, S.y, Math.min(24, 6 + S.run * 3), '#ffd98a', 2.2); if (S.run > 1) note(`Perfect ×${S.run}`, S.run > 3); else if (room < 0.34 && !pow.gold && pow.inv <= 0) { note(S.easy ? GRANDPA.notes[S.n % GRANDPA.notes.length] : 'Phew!'); snd.close(); } after(); };
  const after = () => { const left = EVERY - S.n % EVERY; if (left === 2 || left === 1) { snd.omen(2 - left); if (left === 1 && !calm) S.shake = 0.5; } if (S.n % EVERY === 0) { boss.enter(S.n); if (boss.i === COW) { steer.at = 0; if (needsAsk()) { S.ask = true; $('ask').hidden = false; } else $('card').children[1].textContent = steerHint(); } } rival(); snd.layer(boss.mode && boss.mode !== 'down' ? 5 : S.n < 3 ? 1 : S.n < 8 ? 2 : S.n < 16 ? 3 : 4); };
  const hits = (x, y, r, smash) => { if (!smash && boss.hits(x, y, r, S.z)) return true; for (const c of cols) { if (!c.on || Math.abs(c.x - x) > 2.2) continue; for (const [v, base, d] of [[rocks.lower[c.il], c.yl, -1], [rocks.upper[c.ih], c.yh, 1]]) if (!c.out[(d + 1) / 2]) for (let dy = -r; dy <= r; dy += 0.05) { const t = (y + dy - base) * d; if (t < 0) continue; const p = v.prof[Math.min(v.prof.length - 1, t / v.step | 0)], e = Math.sqrt(r * r - dy * dy); if (x + e > c.x + p[0] + 0.05 && x - e < c.x + p[1] - 0.05) { if (smash) smash(c, (d + 1) / 2); return true; } } } return false; };

  addEventListener('pointerdown', e => { if (board.isOpen) { if (e.target.id === 'board') board.toggle(false); return; }
    if (S.mode === 'shop' || S.ask || e.target.closest('button,form')) return; if (document.activeElement === $('name')) { e.preventDefault(); $('name').blur(); return; } // first tap outside only finishes typing
    if (e.isPrimary) { S.held = true; press(); } });
  addEventListener('keydown', e => { if (board.isOpen) { if (e.key === 'Escape') board.toggle(false); return; } if (S.mode === 'shop') { if (e.key === 'Escape') shop.busy ? shop.shut() : $('done').click(); return; } if (e.repeat || S.ask || e.target.closest?.('button,input')) return; if ([' ', 'ArrowUp', 'w', 'W', 'Enter'].includes(e.key)) { e.preventDefault(); S.held = true; press(); } if (e.key === 'm' && S.mode !== 'play') $('mute').click(); });
  for (const n of ['pointerup', 'pointercancel', 'keyup', 'blur']) addEventListener(n, () => { S.held = false; });
  $('mute').addEventListener('click', () => { snd.setMode((snd.mode + 1) % 3); soundLabel(); try { localStorage.setItem('halcyon.sound', snd.mode); } catch {} $('mute').blur(); });

  function tick(dt) { // fixed step
    S.px = S.x; S.py = S.y; S.pz = S.z;
    if (S.mode === 'menu' || S.mode === 'shop') { S.x += 3.0 * dt; S.y = 4.9 + Math.sin(S.t * 1.5) * 0.16; S.vy = Math.cos(S.t * 1.5) * 0.24; if (Math.sin(S.t * 1.5) < -0.3 && bird.energy < 0.25) bird.flap(); return; }
    if (S.mode === 'over') return;
    const play = S.mode === 'play', v0 = S.vy;
    const style = play ? boss.style : undefined; S.want = Math.max(0, S.want - dt);
    { const on = style === 'tilt'; if (on && steer.tilt !== null) steer.at = mix(steer.at, steer.tilt, 1 - Math.exp(-dt * 18)); /* sensors are jumpy */ else if (on && steer.keys) steer.at = Math.max(-1, Math.min(1, steer.at + steer.keys * dt * 2.6)); S.pz = S.z; if (play) { const w = on ? 11 : 5; S.zv += ((on ? steer.at * LANE : 0) - S.z) * w * w * dt - 2 * w * S.zv * dt; } else S.zv *= Math.exp(-dt * 3); S.z += S.zv * dt; /* a soft spring, so turns ease in and out */ if (S.was === 'tilt' && !on && play) { S.vy = FLAP; note('Tap to fly!', true); } if (S.was === 'ski' && style !== 'ski' && play) { S.vy = 9; S.jumps = 0; note('Tap to fly!', true); } S.was = style; }
    if (style === 'tilt') { const y0 = S.y; S.y = mix(S.y, CRUISE, 1 - Math.exp(-dt * 3)); S.vy = (S.y - y0) / dt; S.lift = 0; if (bird.energy < 0.2) bird.flap(); }
    else if (S.lift > 0) { S.lift -= dt; S.vy += FLAP * 0.28 / 0.06 * dt; }
    else if (play && S.held && S.vy < -SINK * 0.4) S.vy += (-SINK - S.vy) * (1 - Math.exp(-dt * GLIDE));
    else S.vy = Math.max(MAXFALL, S.vy - G * (style === 'ski' ? 1.25 : mix(HANG, 1, smooth(0.4, 2.6, Math.abs(S.vy)))) * dt);
    if (style !== 'tilt') S.y += (v0 + S.vy) * 0.5 * dt;
    if (style === 'ski' && S.y <= FLOOR) { if (S.vy < -3) { snd.hiss(700, 300, 0.18, 0.3); water.ripple(S.x, 0, 0.9); } S.y = FLOOR; S.vy = 0; S.jumps = 0; if (S.want > 0) flap(); }
    // momentum: dives build a little speed, climbs and time spend it
    S.mom = mix(S.mom, Math.max(-0.07, Math.min(0.13, -S.vy * 0.02)), 1 - Math.exp(-dt * 2.2)); const v = speedAt(S.n) * (1 + S.mom);
    if (S.mode === 'play') {
      S.x += v * dt; if (S.y > CEIL) { S.y = CEIL; S.vy = Math.min(0, S.vy); }
      for (const c of cols) { if (c.on && !c.done && c.x < S.x) { c.done = true; point((c.yl + c.yh) / 2, c.yl, c.yh); } if (c.on && c.x < S.x - 9 - 8 * Math.max(0, camera.aspect - 1)) { c.on = false; [...c.lo, ...c.hi].forEach(g => g.visible = false); } }
      for (const g of boss.tick(dt, S.x, S.y)) { boss.hit(); if (boss.mode === 'down') { S.slow = calm ? 0 : 0.5; cushion(); } dodge(g); }
      while (nextX < S.x + (boss.mode && boss.i === COW ? 40 : 16 + 10 * Math.max(0, camera.aspect - 1)) && spawn());
      const z = pow.tiny ? 0.5 : 1, cs = Math.cos(S.pitch) * z, sn = Math.sin(S.pitch) * z; if (pow.tick(dt, pow.slow ? dt / 0.55 : dt, S.x, S.y, S.easy) === 'shield') note(pow.full ? 'Shields are full' : pow.shields > 1 ? `${pow.shields} shields` : 'Bubble shield'); if (pow.gold) { hits(S.x + 0.35, S.y, 0.32, smash); pow.inv = 0; if (pow.left.gold < 0.05) pow.inv = 0.5; } if (!T.god && !pow.gold && !(pow.inv > 0) && (hits(S.x + cs * 0.02, S.y + sn * 0.02, 0.115 * z) || hits(S.x + cs * 0.27, S.y + sn * 0.27, 0.075 * z) || hits(S.x + cs * 0.5, S.y + sn * 0.5, 0.02))) strike(false);
    } else { S.x += 0.7 * dt * (S.wet ? 0 : 1); }
    if (S.y < 0.12 && !S.wet) { if (S.mode === 'play') { if (T.god) S.vy = 6; else strike(true); } if (S.mode === 'play') return; S.wet = true; snd.splash(); debris.splash(S.x, S.z + 0.15, calm ? 0.6 : 1); water.ripple(S.x, S.z + 0.15, 1.5); S.vy *= 0.25; }
    if (S.wet) S.vy = mix(S.vy, -1.0, 0.03);
  }

  // Islands on the near side, which only the view from behind can see.
  const wings = rocks.islands.slice(0, 9).map((o, i) => { const g = new THREE.Group(); for (const m of o.children) g.add(new THREE.Mesh(m.geometry, m.material)); g.rotation.y = Math.PI * 0.75; g.position.set(i * 24, 0, 34 + (i * 37 % 60)); g.visible = false; scene.add(g); return g; });
  const look = new THREE.Vector3(), pA = new THREE.Vector3(), pB = new THREE.Vector3(), lA = new THREE.Vector3(), lB = new THREE.Vector3(); let camY = 0;
  function frame(dt) {
    S.t += dt; shared.uTime.value = S.t;
    if (S.mode === 'dead') { S.deadT += dt; if (S.deadT > 1.0 && (S.wet || S.deadT > 2)) { S.mode = 'over'; show('over'); } } else if (S.mode === 'over') S.deadT += dt;
    const dead = S.mode === 'dead' || S.mode === 'over', want = dead ? S.pitch + S.spin * dt : Math.max(-1.15, Math.min(0.55, S.vy > 0 ? S.vy * 0.075 : S.vy * 0.095));
    S.pitch = dead ? want : mix(S.pitch, want, 1 - Math.exp(-dt * (S.vy > 0 ? 13 : 6)));
    bird.group.position.set(S.x, S.y, S.z); pow.z = S.z; boss.py = S.y; boss.small = S.small; S.small = mix(S.small, pow.tiny && S.mode === 'play' ? 0.5 : 1, 1 - Math.exp(-dt * 12)); bird.group.scale.setScalar(S.small * (pow.tiny && pow.left.tiny < 1.2 ? 1 + 0.14 * Math.sin(S.t * 26) : 1)); bird.group.visible = S.y > -0.6 && !(pow.inv > 0 && Math.sin(S.t * 42) > 0.4);
    S.bank = mix(S.bank || 0, Math.max(-0.9, Math.min(0.9, S.zv * 0.13)), 1 - Math.exp(-dt * 10)); bird.group.rotation.set(mix(0.30, 0, S.chase) + S.bank + Math.sin(S.t * 1.3) * 0.05 + (dead ? S.deadT * 1.5 : 0), mix(-0.10, -S.zv * 0.03, S.chase), S.pitch, 'YZX'); bird.pose(dt, S.vy, dead ? 1 : 0, S.mode === 'play' && S.held && S.vy < 1 ? 1 : 0); if (S.mode === 'play') snd.air(Math.min(1, Math.max(0.12, -S.vy / 9 + S.mom * 2))); if (boss.quake) { if (!calm) S.shake = Math.max(S.shake, boss.quake); boss.quake = 0; } boss.draw(dt, S.x, camera.aspect, S.mode === 'play' ? camera : null); pow.draw(dt, S.x, S.y, sky.night, H * scale / 0.63); debris.update(dt);
    for (const o of rocks.islands) { const lim = -o.position.z * 0.9 * Math.max(1, camera.aspect) * 0.5 + 60; if (o.position.x < S.x - Math.min(lim, o.userData.span / 2)) o.position.x += o.userData.span; }
    for (const o of wings) { while (o.position.x < S.x - 30) o.position.x += 216; }
    for (const q of mist.children) { q.position.x -= dt * 0.25; if (q.position.x < S.x - 40) q.position.x += q.userData.span; }

    // camera: close hero shot on the title, then a smooth pull back to the playing view
    const portrait = smooth(1.15, 0.6, camera.aspect), target = S.mode === 'menu' || S.mode === 'shop' ? 1 : 0; S.hero = mix(S.hero, target, 1 - Math.exp(-dt * 3.2)); const h = smooth(0, 1, S.hero), D = 17.6, ahead = mix(2.6, 1.35, portrait);
    camY = mix(camY, (S.y - 4.6) * 0.06, 1 - Math.exp(-dt * 2)); const sh = (S.shake = Math.max(0, S.shake - dt * 2.4)) ** 2 * 0.12;
    pB.set(S.x + ahead - 1.7, 4.35 + camY, D); S.lead = mix(S.lead, S.mode === 'play' ? S.mom * 2.6 : 0, 1 - Math.exp(-dt * 1.6)); pB.x += S.lead; pB.z += S.lead * 1.2; S.rush = mix(S.rush || 0, S.mode === 'menu' || S.mode === 'shop' ? 0 : rushAt(S.n), 1 - Math.exp(-dt * 1.2)); pB.x += S.rush * 0.55; pB.z += S.rush * 1.5; /* see further ahead at speed */ lB.set(S.x + ahead + S.lead + S.rush * 0.55, 4.15 + camY * 0.6, 0);
    S.shop = mix(S.shop || 0, S.mode === 'shop' ? 1 : 0, 1 - Math.exp(-dt * 5)); const sp = S.shop, hd = mix(mix(3.4, 4.3, portrait), mix(3.1, 4.1, portrait), sp), az = mix(0.455, 0.35 + Math.sin(S.t * 0.35) * 0.32, sp);
    pA.set(S.x + Math.sin(az) * hd, S.y + 0.42, Math.cos(az) * hd); lA.set(S.x + mix(mix(-1.0, 0.08, portrait), mix(0.62, 0, portrait), sp), S.y - mix(mix(0.02, 0.06, portrait), mix(-0.1, 0.52, portrait), sp), 0);
    camera.position.lerpVectors(pB, pA, h); look.lerpVectors(lB, lA, h);
    { // the steering fight is seen from behind
      const on = boss.style === 'tilt' && (S.mode === 'play' || S.mode === 'dead' || S.mode === 'over'); S.chase = Math.max(0, Math.min(1, S.chase + (on ? dt : -dt) / 1.25)); const k = S.chase * S.chase * (3 - 2 * S.chase); for (const o of wings) o.visible = k > 0.02;
      S.camZ = mix(S.camZ || 0, S.z, 1 - Math.exp(-dt * 7)); if (k > 0) { pA.set(S.x - 4.4, 4.9 + (S.y - CRUISE) * 0.3, S.camZ * 0.78); lA.set(S.x + 9, 3.3, S.camZ * 0.66); camera.position.lerp(pA, k); look.lerp(lA, k); }
      const fov = mix(35, mix(56, 74, portrait), k); if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); } }
    camera.position.x += Math.sin(S.t * 91) * sh; camera.position.y += Math.sin(S.t * 77) * sh; camera.lookAt(look); if (S.chase > 0 && !calm) camera.rotateZ(-S.bank * 0.16 * S.chase); camera.updateMatrixWorld();

    { // one long evening: day, sunset for the first boss, twilight for the second, night for the third, then morning
      const m = S.n < 98 ? S.n : (S.n - 98) % 90 + 8, home = S.mode === 'menu' || S.mode === 'shop', aim = home ? 0 : T.sky ?? (m < 12 ? 0 : m < 46 ? 1 : m < 70 ? 1.5 : 2), d = aim - S.sky, rate = home ? 2.5 : d < 0 ? 0.55 : 0.16;
      S.sky = Math.min(sky.last, S.sky + Math.sign(d) * Math.min(Math.abs(d), dt * rate)); sky.set(S.sky); snd.night(S.mode === 'over' ? 0 : sky.night); if (S.mode === 'play' && aim > S.seen && S.sky > aim - 0.45) { S.seen = aim; snd.dusk(aim > 1); } else if (aim === 0) S.seen = 0; scene.environment = sky.envMap; scene.environmentIntensity = sky.envPower; sun.color.copy(SUN_COLOR); sun.intensity = sky.power; grade.uniforms.expo.value = sky.exposure; bloom.strength = mix(0.16, 0.30, sky.night);
    }
    sun.target.position.set(S.x + 2, 4.5, 0); sun.position.copy(sun.target.position).addScaledVector(SUN, 25); water.mesh.position.x = Math.round(S.x);
    const cu = water.u.cols.value; cu.forEach((v3, i) => { const c = cols[i]; c && c.on ? v3.set(c.x, 0, 0.84) : v3.set(1e4, 0, 1); }); { let i = 0; for (const g of boss.gates) if (g.i === 1 && g.t >= 0) { while (i < 8 && cu[i].x < 9e3) i++; if (i < 8) cu[i].set(g.x, 0, 0.4); } }
    grade.uniforms.flash.value = S.mode === 'dead' && !calm && !S.wet ? Math.max(0, 0.22 - S.deadT) * 1.2 : 0;
    if (T.skip) return;
    renderer.info.reset(); water.reflect(renderer, scene, camera); composer.render(dt);
  }

  let acc = 0, last = 0, slowN = 0, seen = 0, sum = 0;
  const advance = dt => { if (S.ask) dt = 1e-6; S.pace = mix(S.pace ?? 1, (pow.slow && S.mode === 'play' ? 0.55 : 1) * (S.easy && S.mode === 'play' ? GRANDPA.pace : 1), 1 - Math.exp(-dt * 9)); const k = S.slow > 0 ? 0.18 : S.pace; S.slow = Math.max(0, S.slow - dt); acc += dt * k; while (acc >= 1 / 120) { tick(1 / 120); acc -= 1 / 120; }
    const x = S.x, y = S.y, z = S.z, a = acc * 120; S.z = mix(S.pz ?? z, z, a); S.x = mix(S.px, x, a); S.y = mix(S.py, y, a); frame(dt * k); S.x = x; S.y = y; S.z = z; }; // draw between physics steps, so motion is even at any frame rate
  const loop = now => { requestAnimationFrame(loop); if (document.hidden) { last = now; return; } const raw = (now - last) / 1000; last = now; advance(Math.min(0.05, raw));
    // drop or raise resolution until frames arrive on time
    if (raw < 0.2 && ++seen > 30) { sum += raw; if (++slowN === 50) { const avg = sum / 50; if (avg > 0.0215 && scale > 0.75) { scale = Math.max(0.75, scale * 0.84); resize(); seen = 0; } slowN = 0; sum = 0; } } };
  await step(0, 1, 0.95); boss.warm(true); pow.warm(true); renderer.compile(scene, camera); camera.lookAt(0, 5, 0); water.reflect(renderer, scene, camera); composer.render(0.016); boss.warm(false); pow.warm(false); advance(0.016); await step(0, 1, 1); show('menu');
  const evening = (async () => { for (const i of [1, 2]) await sky.bake(i, 16, 10, 1536, () => {}, T.manual ? 9 : 24); })().catch(e => console.error(e)); // the game runs on while these are painted
  if (T.manual) Object.assign(window, { __g: { S, advance, press, renderer, cols, bird, resize, camera, crash, shop, board, boss, sky, evening, pow, strike, scene, steer, THREE } }); else requestAnimationFrame(t => { last = t; loop(t); });
}

boot().catch(e => { console.error(e); $('load').textContent = 'This needs WebGL 2. Please try a newer browser, or turn on hardware acceleration.'; });
