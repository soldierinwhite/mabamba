// Boots the game, owns the clock and the game state, and wires the modules together.
import * as THREE from 'three';
import { U, quality, rng, clamp, lerp, angleDelta } from './shared.js';
import * as layout from './layout.js';
import { SPECIES, byId, lower } from './species.js';
import { createPhotographer } from './photo.js';
import { createApp } from './app.js';
import { createPad, pad } from './pad.js';
import { shelf, clean, toFile, fromFile } from './trips.js';

const Q = new URLSearchParams(location.search), DEV = Q.has('dev'); // ?dev&hour=8&cam=x,y,z,tx,ty,tz&fov=40&only=render,flora&q=2
const only = Q.get('only')?.split(','), KEY = 'mabamba.v1';
const load = async (path, name) => { if (only && !only.includes(name)) return null; if (!DEV) return import(path); try { return await import(path); } catch (e) { console.error('module', name, e.message); return null; } };
// The save: a small record under KEY, and each picture under its own key, so that a full storage can only ever cost pictures, never progress.
const LEVELS = { low: 0, medium: 1, high: 2 }, num = (x, d) => Number.isFinite(x) ? x : d;
const PIC = KEY + '.', BLANK = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640"><rect width="960" height="640" fill="#1a2a22"/><text x="480" y="330" fill="#cfe0d4" font-family="sans-serif" font-size="40" text-anchor="middle">The browser had no room for this picture</text></svg>');
const put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }, forget = k => { try { localStorage.removeItem(k); } catch {} };
const kept = new Map(), SIZES = [[960, 0], [720, .8], [480, .7], [300, .6]]; let fit = 0, keeping = Promise.resolve(); // fit: how small pictures must be to find room
async function shrink(url, [w, q]) { if (!q) return url; const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = Math.min(w, i.width); c.height = Math.round(c.width * i.height / i.width); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); }
async function keepPictures(photos) {
  const fresh = Object.keys(photos).filter(id => photos[id].url !== BLANK && kept.get(id) !== photos[id].url);
  for (const id of fresh) {
    const url = photos[id].url; kept.set(id, url);
    while (photos[id]?.url === url && !put(PIC + id, await shrink(url, SIZES[fit]))) {
      if (++fit >= SIZES.length) { fit = SIZES.length - 1; forget(PIC + id); break; } // no room at all: the score is still safe
      for (const o in photos) if (o !== id && photos[o].url !== BLANK) put(PIC + o, await shrink(photos[o].url, SIZES[fit])); // make room by storing everything smaller
    }
    if (!photos[id]) forget(PIC + id); // started over meanwhile
  }
}
const store = {
  read() { try { const o = JSON.parse(localStorage.getItem(KEY)) || {}; for (const id in o.photos) { const p = o.photos[id]; if (!byId[id] || !p || typeof p !== 'object') { delete o.photos[id]; continue; } if (!p.url) { p.url = localStorage.getItem(PIC + id) || BLANK; kept.set(id, p.url); } } return o; } catch { return {}; } },
  write(o) { const slim = JSON.stringify({ ...o, photos: Object.fromEntries(Object.entries(o.photos).map(([id, { url, ...p }]) => [id, p])) }); let ok = put(KEY, slim);
    for (const id in o.photos) if (!ok) { forget(PIC + id); kept.delete(id); fit = Math.max(fit, 1); ok = put(KEY, slim); } // progress first, pictures second
    keeping = keeping.then(() => keepPictures(o.photos)).catch(e => console.warn('picture not stored', e)); return ok; },
  clear() { forget(KEY); for (const s in byId) forget(PIC + s); kept.clear(); fit = 0; },
};
const saved = store.read(); if (!(Number.isFinite(saved.pos?.x) && Number.isFinite(saved.pos?.z) && Number.isFinite(saved.pos?.heading))) saved.pos = null;
const calm = matchMedia('(prefers-reduced-motion: reduce)'), fingers = () => !pad.on && (matchMedia('(pointer: coarse)').matches || !!document.querySelector('.pl-touch'));
function fail(text) { const f = document.getElementById('fail'); f.hidden = false; f.querySelector('p').textContent = text; const b = f.querySelector('button'); b.onclick = () => location.reload(); b.focus(); }
const game = window.game = { hour: num(saved.hour, 6.4), day: num(saved.day, 1), photos: saved.photos || {}, seen: saved.seen || {}, shots: num(saved.shots, 0), finished: saved.finished || false, kept: !!saved.kept, mode: 'title', settings: { quality: 'auto', sound: true, ...saved.settings } };
if (Q.has('hour')) game.hour = +Q.get('hour');
const tick = () => new Promise(r => setTimeout(r, 0));

async function boot() {
  const ui = (await load('./ui.js', 'ui'))?.createUI({ root: document.getElementById('ui'), species: SPECIES, layout, game }) ?? new Proxy({}, { get: () => () => {} });
  const times = window.bootTimes = []; let mark = performance.now();
  const step = async (p, s) => { times.push([s, Math.round(performance.now() - mark)]); mark = performance.now(); ui.loading(p, s); await tick(); await tick(); };
  await step(.03, 'Loading the light');
  const canvas = document.getElementById('view'), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .05, 1400); camera.layers.enable(1); scene.add(camera);
  const R = await import('./render.js');
  quality.level = Q.has('q') ? clamp(+Q.get('q') | 0, 0, 2) : LEVELS[game.settings.quality] ?? R.guessQuality(); if (pad.tv && game.settings.quality === 'auto' && !Q.has('q')) quality.level = 0;
  quality.lite = Q.has('lite') || !quality.level && game.settings.quality === 'auto' && !Q.has('q') && R.guessLite(pad.tv); if (quality.lite) quality.level = 0; if (!quality.level) R.lean();
  const view = R.createView({ canvas, scene, camera }); let dead = false; addEventListener('gl-lost', () => { dead = true; });
  const refit = () => { camera.aspect = Math.max(1, innerWidth) / Math.max(1, innerHeight); camera.updateProjectionMatrix(); view.resize(innerWidth, innerHeight); }; addEventListener('resize', refit); refit(); // from the start: windows change size while loading too
  view.setHour(game.hour); const lit = view.open();
  const sound = (await load('./audio.js', 'audio'))?.createAudio() ?? new Proxy({}, { get: () => () => {} }); sound.setMuted(!game.settings.sound);
  const updaters = [];
  for (const [p, label, name] of [[.12, 'Growing papyrus', 'flora'], [.3, 'Planting fig trees', 'scenery']]) { await step(p, label); const m = await load(`./${name}.js`, name); const o = await m?.create({ scene, camera, layout, view }); if (o) { updaters.push(o); game[name] = o; } }
  await step(.4, 'Painting the sky'); await lit; view.warm(scene);
  const animals = game.animals = [];
  await step(.55, 'Pushing off from the landing');
  const P = await load('./player.js', 'player');
  const player = P?.createPlayer({ scene, camera, canvas, layout, view, sound, start: saved.pos || layout.START }) ?? { pos: new THREE.Vector3(0, 0, 172), heading: 0, speed: 0, noise: 0, raised: false, update() {}, setEnabled() {} };
  const photo = createPhotographer({ camera, view, animals });
  Object.assign(game, { ui, view, sound, player, photo, scene, camera, layout, THREE });

  const save = () => { game.unsaved = !store.write({ hour: game.hour, day: game.day, photos: game.photos, seen: game.seen, shots: game.shots, finished: game.finished, kept: game.kept, settings: game.settings, pos: { x: player.pos.x, z: player.pos.z, heading: player.heading } }); };
  const count = () => SPECIES.filter(s => game.photos[s.id]).length;
  // an animal that cannot be loaded, or keeps failing, leaves the list, so the trip can still be finished
  function without(id) { if (only || game.photos[id]) return; const i = SPECIES.findIndex(s => s.id === id); if (i >= 0) { SPECIES.splice(i, 1); ui.drop(id); } }
  const lost = () => { if (game.lost) return; game.lost = true; save(); view.renderer.setAnimationLoop(null); if (document.pointerLockElement) document.exitPointerLock();
    // mostly a passing hiccup of the driver: start again by itself, but not over and over
    try { const k = 'mabamba.lost', ago = Date.now() - (+sessionStorage.getItem(k) || 0); if (!game.unsaved && ago > 12e4) { sessionStorage.setItem(k, Date.now()); location.reload(); return; } } catch {}
    fail(`The graphics card stopped drawing the picture. ${game.unsaved ? '' : 'Your photos are safe. '}Reload the page to carry on.`); };
  addEventListener('gl-lost', lost); if (dead) return lost();
  const setMode = m => { game.mode = m; player.setEnabled(m === 'play'); ui.mode(m); };

  // The animals are sculpted after the title is up, one at a time, and stay hidden until their shaders are compiled.
  async function wake(progress) {
    const hatched = []; mark = performance.now();
    const all = [...SPECIES];
    for (let i = 0; i < all.length; i++) {
      const s = all[i]; progress((i + .3) / all.length * .92, s); await new Promise(r => setTimeout(r, DEV ? 0 : 40)); const own = [];
      try { const m = await load(`./animals/${s.id}.js`, s.id); if (!m) { without(s.id); continue; } for (const a of m.create({ scene, camera, layout, sites: layout.SITES, rng: rng(100 + i), sound: (n, pos, vol = 1) => sound.play(n, pos, vol), ripple: view.ripple })) { a.id = s.id; a.size ??= s.size; a.group.visible = false; scene.add(a.group); view.warm(a.group); own.push(a); } }
      catch (e) { console.error(s.id, e.stack || e); for (const a of own) scene.remove(a.group); own.length = 0; without(s.id); }
      hatched.push(...own); times.push([s.id, Math.round(performance.now() - mark)]); mark = performance.now();
    }
    await view.warmed(p => progress(.92 + p * .08)); times.push(['animal shaders', Math.round(performance.now() - mark)]); for (const a of hatched) { a.dist = 200; animals.push(a); run(a, animals, 1 / 60); } await tick(); progress(1);
  }
  let awake = false, eager = false, wakeP = 0; // eager: Start was pressed before everyone was up

  // ---- photographs ----
  let shooting = false;
  async function blur(url, dx, dy) { // a camera in motion smears the picture along the way it moved
    const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'), g = c.getContext('2d'), n = 12; c.width = i.width; c.height = i.height;
    for (let k = 0; k < n; k++) { g.globalAlpha = 1 / (k + 1); const s = k / (n - 1) - .5, m = 1 + Math.max(Math.abs(dx) / c.width, Math.abs(dy) / c.height); g.drawImage(i, dx * s - c.width * (m - 1) / 2, dy * s - c.height * (m - 1) / 2, c.width * m, c.height * m); }
    return c.toDataURL('image/jpeg', .86);
  }
  const complete = () => count() === SPECIES.length && !game.finished;
  function finale() { if (!complete() || game.mode !== 'play' && game.mode !== 'journal') return; game.finished = true; save(); setMode('finale'); sound.ui('finale'); ui.finale(); }
  async function shutter() {
    if (shooting || game.mode !== 'play' || !player.raised) return; shooting = true;
    try { await picture(); } catch (e) { console.error(e.stack || e); } setTimeout(() => shooting = false, 350);
  }
  async function picture() {
    game.shots++; game.kept = false;
    sound.shutter(); ui.shutter(); const move = photo.shake * 13, { x, y } = photo.smear; let url = view.capture(960, 640); const r = await photo.judge(); /* judge measures before it waits, so the picture and the verdict belong together */ // pixels the view moves in a fiftieth of a second
    if (move > 6) url = await blur(url, x * Math.min(move, 36), y * Math.min(move, 36));
    if (r.ok) {
      const s = byId[r.id], old = game.photos[r.id], isNew = !old, best = isNew || r.score > old.score;
      if (best) game.photos[r.id] = { url, score: r.score, stars: r.stars, special: r.special || !!old?.special, notes: r.notes, day: game.day, hour: game.hour };
      else if (r.special) old.special = true;
      ui.photo({ ...r, url, species: s, isNew, best, count: count(), total: SPECIES.length }); sound.ui(isNew ? 'new' : best ? 'better' : 'tick');
      if (isNew && complete()) setTimeout(finale, 5200);
      else if (isNew && count() === 6) setTimeout(() => ui.say('Six already, halfway. The shy ones are further north, where the channels get thin.'), 6500);
    } else ui.miss({ ...r, url, species: r.id && byId[r.id] });
    save();
  }

  // ---- guide ----
  const GREET = {
    'Lily lagoon': 'Jacanas walk these lilies like a road. And look east, the green meadow. That is where the cranes feed.',
    'The crossroads': 'West goes to the hippos and the crocodile bank. East is Fig island. North, the narrow water. That is where the shy ones live.',
    'Hippo pool': 'Hippos. We go round the edge and give them room.', 'Crocodile bend': 'See the mud bank? Count the logs. Then count again.',
    'Fig island': 'Listen. The fish eagle likes the tall dead tree. And watch the branches for long white tails.',
    'Otter creek': 'Let the canoe drift here. Bubbles first, then the otter.', 'The narrows': 'So many small things in here. Blue on a bent reed. Red in the papyrus. And a frog no bigger than your thumbnail.',
    'Sitatunga reach': 'Paddle soft now. The sitatunga hears a drip from a paddle.', 'The maze': 'Keep to the open water and we will not lose the way. The clearing is north-west of here.',
    'Shoebill clearing': 'Bulwe. The shoebill. No splashing now. Let him decide we are only a log.',
  };
  let place = null, quiet = 0, scared = 0, coach = 3;
  const DIRS = ['north', 'north-west', 'west', 'south-west', 'south', 'south-east', 'east', 'north-east'];
  function guide(dt) {
    const p = layout.placeAt(player.pos.x, player.pos.z);
    if (p && p !== place) { place = p; ui.place(p); quiet = 0; if (GREET[p] && !game.seen[p]) { setTimeout(() => { if (place === p && game.mode === 'play' && !game.seen[p]) { game.seen[p] = 1; ui.say(GREET[p]); } }, 1600); } }
    quiet += dt; if (quiet > 100 && !player.raised) { quiet = 0; const h = hint(); if (h) ui.say(h); }
    scared -= dt; if (!count() && !game.seen.coach && (coach -= dt) < 0) { coach = .5; firstAnimal(); }
  }
  // the first animal within reach: say what it is, where it is and what to do
  function firstAnimal() {
    let best = null; for (const a of animals) if (a.dist < (quality.lite ? Math.max(14, Math.min(38, a.size * 55)) : 38) && a.dist > 3 && a.visible > .5 && !(best?.dist < a.dist) && openTo(a.group.position)) best = a; if (!best || player.raised) return; game.seen.coach = 1;
    const p = best.group.position, d = angleDelta(player.heading, Math.atan2(player.pos.x - p.x, player.pos.z - p.z)), side = Math.abs(d) < .35 ? 'ahead of us' : Math.abs(d) > 2.4 ? 'behind us' : d > 0 ? 'on the left' : 'on the right', name = lower(byId[best.id]);
    ui.say(`Look, ${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}, ${side}. Face it and ${pad.on ? `press ${pad.remote ? 'OK' : pad.name.a}` : fingers() ? 'tap the camera button' : 'press Space'} to raise your camera.`);
  }
  const openTo = p => { for (let k = .1; k < .9; k += .1) if (layout.shore(lerp(player.pos.x, p.x, k), lerp(player.pos.z, p.z, k)) > .8) return false; return true; }; // no wall of papyrus in between
  function firstLook() { if (count() || game.seen.lens) return; game.seen.lens = 1; ui.say(pad.on ? pad.remote ? 'Aim with the arrows, and hold OK to zoom. When the brackets turn yellow, press OK.' : `Zoom with ${pad.name.l1} and ${pad.name.r1}. When the brackets turn yellow, press ${pad.name.a}.` : fingers() ? 'Zoom with the slider. When the brackets turn yellow, press the big button.' : 'Zoom with the wheel. When the brackets turn yellow, click to take the picture.', true); }
  function hint() {
    const left = SPECIES.filter(s => !game.photos[s.id]); if (!left.length) { const s = SPECIES.find(s => !game.photos[s.id].special); return s ? `Every animal is in the notebook. We could still wait for a special moment: ${lower(s)}, ${s.special.toLowerCase()}.` : null; }
    const near = left.map(s => { const c = layout.PLACES.find(p => p.name === s.place); return { s, c, d: Math.hypot(c.x - player.pos.x, c.z - player.pos.z) }; }).sort((a, b) => a.d + a.s.level * 25 - b.d - b.s.level * 25)[0];
    if (near.d < near.c.r) return near.s.clue;
    const a = Math.atan2(-(near.c.x - player.pos.x), -(near.c.z - player.pos.z)), dir = DIRS[Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
    return `We still need the ${lower(near.s)}. ${near.c.name} is ${dir} of here.`;
  }
  game.fled = name => { if (scared > 0) return; scared = 25; ui.say(name ? `Gone. ${name} heard us. Slower next time.` : 'Gone. Slower next time.'); };

  // ---- input wiring ----
  const back = () => { if (game.mode === 'title') { const was = ui.reading?.(); ui.journal(false); return !!was; } if (game.mode === 'finale') { ui.closeFinale?.(); return true; } if (game.mode === 'journal') { journal(false); return true; } if (player.raised) { player.raise(false); return true; } save(); return false; }, app = createApp({ touch: fingers, back }); createPad({ game, back });
  let rest = 0;
  Object.assign(player, { onShutter: shutter, onRaise: up => { if (up) app.arm(); ui.camera(up); sound.ui(up ? 'raise' : 'lower'); if (up) firstLook(); }, onJournal: () => journal(true), onRest: () => { if (!rest && game.mode === 'play' && !player.raised) { rest = 1; ui.say('We sit a while. The swamp changes every hour.'); } }, onHint: () => { const h = hint(); if (h) ui.say(h); } });
  function journal(open) { if (open && game.mode === 'play') { setMode('journal'); app.arm(); sound.ui('page'); ui.journal(true); } else if (!open && game.mode === 'title') ui.journal(false); else if (!open && game.mode === 'journal') { ui.journal(false); sound.ui('page'); setMode('play'); if (fresh) { fresh = false; ui.say(WELCOME); } } }
  const WELCOME = 'Webale kujja, welcome. There are twelve animals to photograph. Paddle north along the channel, and I will tell you when we meet the first one.'; let fresh = false;
  Object.assign(ui, { // the UI calls these
    onStart: () => { sound.start(); app.start(); if (!awake) { eager = true; ui.waking(wakeP); return; } setMode('play'); fresh = false; ui.say(count() ? 'Welcome back. The water is still.' : WELCOME); if (complete()) setTimeout(finale, 2500); },
    onJournal: journal, onFinaleClose: () => { setMode('play'); save(); }, onHint: () => player.onHint(), onFinale: () => { if (game.mode === 'journal') { setMode('finale'); ui.finale(); } }, onReload: () => { save(); location.reload(); },
    onSetting: (k, x) => { game.settings[k] = x; if (k === 'sound') sound.setMuted(!x); if (k === 'quality' && !quality.lite) view.setQuality(x === 'auto' ? R.guessQuality() : LEVELS[x]); save(); },
  });
  // ---- trips: new game, save, load ----
  const IDS = SPECIES.map(s => s.id), current = () => ({ hour: game.hour, day: game.day, shots: game.shots, finished: game.finished, photos: { ...game.photos }, seen: { ...game.seen }, pos: { x: player.pos.x, z: player.pos.z, heading: player.heading } });
  function begin(trip) { // put the canoe into this trip, or at the landing at dawn of a new one
    const n = trip || { photos: {}, seen: {}, finished: false, shots: 0, day: 1, hour: 6.4, pos: null }, s = n.pos || layout.START;
    store.clear(); Object.assign(game, { photos: n.photos, seen: n.seen, finished: n.finished, shots: n.shots, day: n.day, hour: n.hour, kept: !!trip }); if (!trip) game.settings.hints = {};
    player.pos.set(s.x, 0, s.z); player.heading = s.heading; player.setLook?.(0, 0); player.noise = 0; place = null; quiet = scared = rest = 0; coach = 3; late = 0; fresh = !trip; save(); ui.renew(!trip);
    ui.journal(false); if (game.mode === 'title') { ui.onStart(); return; } setMode('play'); ui.say(trip ? 'Welcome back. The water is still.' : WELCOME); fresh = false; if (complete()) setTimeout(finale, 2500);
  }
  // Leaving a trip puts it on the shelf first. If that fails, the caller must ask before anything is lost.
  async function leave(force) { if (force || game.kept || !count()) return; try { await shelf.add(current()); game.kept = true; } catch (e) { console.warn('trip not kept', e); throw Object.assign(new Error('unsaved'), { unsaved: true }); } }
  ui.trips = {
    list: () => shelf.list(), remove: id => shelf.remove(id),
    async save() { await shelf.add(current()); game.kept = true; save(); },
    async fresh(force) { await leave(force); begin(null); },
    async load(id, force) { const t = clean(await shelf.get(id), IDS); await leave(force); begin(t); },
    async file(id) { return toFile(await shelf.get(id)); },
    async open(file) { await shelf.add(await fromFile(file, IDS)); }, // a file goes onto the shelf; loading it is a separate step
  };
  addEventListener('visibilitychange', () => document.hidden && save()); addEventListener('pagehide', save);
  window.claude?.hot?.snapshot?.(() => { save(); return {}; });

  // ---- clock and loop ----
  const env = { dt: 0, t: 0, hour: game.hour, player, cameraUp: false, wind: U.uWind.value };
  const cam = Q.get('cam')?.split(',').map(Number); let t = 0, last = performance.now(), titleT = 0, hud = 0;
  const DAY0 = 5.9, NIGHT = 21.3, faults = new Map(); let late = 0;
  function run(o, list, dt) { // one broken module must not stop the canoe: after a second of errors it is taken out
    try { o.update(dt, t, env); } catch (e) { const n = (faults.get(o) || 0) + 1; faults.set(o, n); if (n === 1) console.error(o.id || 'world', e.stack || e); if (n < 60) return; list.splice(list.indexOf(o), 1); if (o.group) { scene.remove(o.group); if (!list.some(a => a.id === o.id)) { without(o.id); if (count() && complete()) setTimeout(finale, 1500); } } }
  }
  // Low quality: an animal that would be a few pixels tall, or is well out of the picture, is not drawn (a longer lens brings it back)
  const ahead = new THREE.Vector3(), to = new THREE.Vector3();
  const walled = p => { if (p.y > 2) return false; const c = camera.position; for (let k = .05; k < .95; k += .05) { const x = lerp(c.x, p.x, k), z = lerp(c.z, p.z, k); if (layout.shore(x, z) > 4 && layout.zoneAt(x, z) === 'papyrus') return true; } return false; }; // lite: a thick stand of papyrus hides everything near the ground
  function worth(a, d) {
    if (d < 14) return true; const k = Math.tan(camera.fov * Math.PI / 360); if (quality.lite && (d * k > 66 || d > 45 && walled(a.group.position))) return false; if (a.size * 1.5 / (d * 2 * k) * 800 < (quality.lite ? 18 : 7)) return false;
    return to.copy(a.group.position).sub(camera.position).dot(camera.getWorldDirection(ahead)) > d * Math.cos(Math.min(1.5, Math.atan(k * Math.hypot(1, camera.aspect)) + .25));
  }
  // Lite: an animal is drawn a second time, in the water, only when it is close, and never into the shadow map
  function plain(a, d) {
    const near = d * Math.min(1, Math.tan(camera.fov * Math.PI / 360) / .6) < (a.near ? 27 : 24); if (a.near === near) return;
    a.lite ??= (() => { const l = []; a.group.traverse(o => { if (o.isMesh && o.layers.mask === 1) l.push(o); }); return l; })();
    a.near = near; a.group.traverse(o => { o.castShadow = false; }); for (const o of a.lite) o.layers.set(near ? 0 : 1);
  }
  function frame(dt) {
    t += dt; env.dt = dt; env.t = t; U.uTime.value = t;
    if (game.mode === 'play') { const rate = rest ? .42 * Math.sin(Math.min(1, rest) * Math.PI / 2) : game.hour > 19.4 ? .013 : .0115; game.hour += dt * rate; if (rest) { rest += dt; if (rest > 4) rest = 0; } }
    if (game.hour > 20.9 && late !== game.day && game.mode === 'play') { late = game.day; ui.say('It is late. We sleep soon, and go on at first light.'); }
    if (game.hour > NIGHT) { game.hour = DAY0; game.day++; ui.newDay(game.day); }
    env.hour = game.hour; view.setHour(game.hour);
    U.uWind.value.z = .35 + .3 * Math.sin(t * .11) + .15 * Math.sin(t * .37);
    player.update(dt, env); env.cameraUp = player.raised;
    if (cam) { camera.position.set(cam[0], cam[1], cam[2]); camera.lookAt(cam[3], cam[4], cam[5]); camera.fov = +Q.get('fov') || 55; camera.updateProjectionMatrix(); }
    else if (game.mode === 'title') { titleT += calm.matches ? 0 : dt; const a = Math.sin(titleT * .05) * .12; camera.position.set(-3 + a * 9, 1.5 + Math.sin(titleT * .13) * .12, 121); camera.lookAt(2 + a * 14, 2.7, 90); camera.fov = 52; camera.updateProjectionMatrix(); }
    U.uPlayer.value.copy(cam || game.mode === 'title' ? camera.position : player.pos);
    camera.updateMatrixWorld();
    for (const a of animals) { const d = a.group.position.distanceTo(camera.position); a.dist = d; a.group.visible = d < 190 && (quality.level > 0 || worth(a, d)); if (quality.lite) plain(a, d); if (d < 230) run(a, animals, dt); }
    for (const o of updaters) run(o, updaters, dt);
    photo.update(dt, player.raised && game.mode === 'play');
    view.setLens(player.raised && game.mode === 'play' ? { focus: photo.focus, fov: camera.fov } : null);
    env.bank = layout.shore(player.pos.x, player.pos.z); sound.update(dt, camera, env); // how near the reeds are, for the ear
    if (game.mode === 'play') { guide(dt); if ((hud -= dt) < 0) { hud = .1; const s = photo.subject; ui.hud({ hour: game.hour, day: game.day, heading: player.heading, look: player.look ?? player.heading, noise: player.noise, speed: player.speed, count: count(), pos: player.pos, fov: camera.fov, focus: photo.focus, state: photo.state, subject: s && s.clear > .3 && s.size > .025 ? { id: s.id, known: !!game.photos[s.id], size: s.size, special: !!s.a.special, x: s.cx, y: s.cy, w: s.w, h: s.h } : null }); } }
    view.render(dt);
  }
  // Ease quality down if the machine struggles. A step that buys no speed (a display held at 30 frames, a busy processor) is taken back.
  let slow = 0, frames = 0, before = 0, stuck = false, steady = 0;
  function pace(ms) {
    if (!awake || stuck || game.settings.quality !== 'auto' || Q.has('q') || document.hidden || ms > 250) return; // a hidden tab comes back with one endless frame
    const n = ms / 16.7, goal = quality.level ? 24 : 36; frames += n; if (frames < 90) return; slow = lerp(slow || ms, ms, Math.min(.2, .02 * n)); if (frames < 330) return; frames = 90; // counted in time, so a slow machine is helped as soon as a fast one
    const change = d => { view.adapt(d); frames = 0; slow = 0; steady = 0; };
    if (before) { const gain = 1 - slow / before; before = 0; if (gain < .08 && slow > goal) { stuck = true; return change(1); } }
    if (slow > goal) { before = slow; return change(-1); }
    steady = slow < 17.6 ? steady + 1 : 0; if (slow < 13 || steady > 14) { steady = 0; if (view.adapt(1)) { frames = 0; slow = 0; } }
  }
  game.step = s => { for (let e = s; e > 0; e -= 1 / 30) frame(1 / 30); }; // tests drive time by hand
  view.warm(scene); await step(.72, 'Waiting for sunrise'); await view.warmed(p => ui.loading(.72 + p * .26, 'Waiting for sunrise')); times.push(['shaders', Math.round(performance.now() - mark)]); mark = performance.now(); frame(1 / 60); view.setLens({ focus: 8, fov: 30 }); view.render(0); view.capture(960, 640); view.probe([new THREE.Vector3(0, 1, 90)]); view.setLens(null); await ui.warm?.();
  if (DEV) { await wake(() => {}); awake = true; if (Q.has('play')) { ui.title?.(false); setMode('play'); } else ui.mode('dev'); } else { setMode('title'); ui.title(true); }
  times.push(['first frame', Math.round(performance.now() - mark)]); ui.loading(1); window.ready = true;
  if (!Q.has('still')) { last = performance.now(); view.renderer.setAnimationLoop(now => { if (eager && !awake && now - last < 300) return; const ms = now - last; last = now; pace(ms); frame(clamp(ms / 1000, .001, .05)); }); }
  if (!awake) { await tick(); await wake(p => { wakeP = p; if (eager) ui.waking(p); }); awake = window.awake = true; ui.waking(1); if (eager) ui.onStart(); app.loaded(); }
}
boot().catch(e => { console.error(e.stack || e); fail(/webgl/i.test(e.message) ? 'This game needs WebGL 2. Turn on hardware acceleration in your browser, or try another browser.' : 'Something went wrong while loading. Reload the page to try again.'); });
