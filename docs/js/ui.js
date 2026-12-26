// Every 2D surface of the game: loading, title, HUD, viewfinder, photo results, captions, journal, finale.
// Look: a waterproof field notebook, and the painted lettering of Ugandan fishing canoes.
import { rng, clamp, lerp, smooth, noise2 } from './shared.js';
import { lower } from './species.js';
import { pad, padKeys } from './pad.js';

const FONTS = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:ital,wght@0,400;0,600;0,700;1,400&family=Kalam:wght@400;700&family=Lemon&display=swap';
const calm = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(pointer: coarse)');
const fingers = () => !pad.on && (touch.matches || !!document.querySelector('.pl-touch')); // player.js adds its touch controls on the first touch
const NS = 'http://www.w3.org/2000/svg';

// ---- small DOM helpers ----
function el(spec, props, ...kids) { // el('button.big', { onclick }, 'text', node)
  const [tag, ...cls] = spec.split('.'), n = document.createElement(tag || 'div'); if (cls.length) n.className = cls.join(' ');
  for (const k in props) { const v = props[k]; if (v === undefined || v === null) continue; if (k in n && !k.includes('-')) n[k] = v; else n.setAttribute(k, v); }
  n.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false)); return n;
}
function svg(markup, cls, box = '0 0 100 100') { // markup is always a constant from this file
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', box); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  if (cls) s.setAttribute('class', cls); s.innerHTML = markup; return s;
}
const flash = (n, cls) => { n.classList.remove(cls); void n.offsetWidth; n.classList.add(cls); }; // restart a CSS animation

// ---- the twelve silhouettes ----
// Outlines are point lists turned into smooth curves; "!" marks a sharp corner. line = [path, width].
function curve(s) {
  const p = s.trim().split(/\s+/).map(t => { const [x, y] = t.replace('!', '').split(',').map(Number); return { x, y, c: t.endsWith('!') }; }), n = p.length, r = v => Math.round(v * 10) / 10;
  let d = `M${p[0].x} ${p[0].y}`;
  for (let i = 0; i < n; i++) { const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], e = p[(i + 2) % n], k = .17;
    d += `C${r(b.x + (b.c ? 0 : (c.x - a.x) * k))} ${r(b.y + (b.c ? 0 : (c.y - a.y) * k))} ${r(c.x - (c.c ? 0 : (e.x - b.x) * k))} ${r(c.y - (c.c ? 0 : (e.y - b.y) * k))} ${c.x} ${c.y}`; }
  return d + 'Z';
}
const eye = (x, y, r = 1.6) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const mirror = s => { const h = s.trim().split(/\s+/); return [...h, ...h.slice(1, -1).reverse().map(t => { const c = t.endsWith('!'), [x, y] = t.replace('!', '').split(','); return `${100 - x},${y}${c ? '!' : ''}`; })].join(' '); };
const ART = {
  jacana: { fill: curve('60,26 66,21 72,23 83,30! 74,32 71,38 69,46 64,55 54,60 42,60 30,56 17,57! 20,49 30,43 42,40 52,38 57,32') + eye(68, 26),
    line: [['M55 58L65 71L61 88M46 58L38 72L28 85', 2.6], ['M61 88L91 90M61 88L86 82M61 88L42 91M28 85L52 87M28 85L46 79M28 85L6 88', 1.8], ['M3 95Q50 99 97 94', 2.4]] },
  crane: { fill: curve('57,18 63,15 68,18 78,22! 68,24 64,27 61,33 60,41 58,49 54,58 46,64 36,66 25,74 12,80! 16,68 21,57 31,48 43,45 49,40 52,33 53,25') + eye(63, 20, 1.4),
    line: [['M57 17L42 14M57 17L45 7M57 17L51 3M57 17L58 1.5M57 17L65 4M57 17L41 20', 1.7], ['M42 63L45 80L42 96M49 62L54 79L52 95', 2.4], ['M42 96h9M42 96l-6 2M52 95h9M52 95l-5 2', 1.8]] },
  hippo: { fill: [curve('7,48 13,37 28,30 46,29 58,32 68,31 77,31 81,35 87,42 95,47 97,56 93,64 84,65 76,63 71,67 71,75 70,86! 60,86! 59,75 50,77 40,76 35,76 34,86! 24,86! 23,73 13,67 7,58') + eye(77, 38, 1.5) + eye(92, 50, 1.2), curve('63,33 61,26 65,23 69,26 69,33!'), curve('72,33 72,27 76,26 78,31')],
    line: [['M8 47Q3 52 5 60', 2]] },
  eagle: { fill: [curve(mirror('50,21 55,22 58,27 57,34 57,40 65,38 76,29 87,22 97,20! 93,26! 99,30! 93,34! 98,39! 91,42! 94,48! 86,49! 86,55! 77,54 68,57 60,60 57,67 62,84! 56,82! 50,87!')), curve('55,22 62,23 67,28 65,34! 61,31 55,31')],
    line: [['M45 66v9l-4 3M45 75l2 4M55 66v9l4 3M55 75l-2 4', 1.8]] },
  colobus: { fill: [curve('52,15 58,9 67,10 71,15 75,19 77,24 73,28 66,29 66,35 70,41 73,50 69,54 60,55 46,55 34,55 26,49 25,39 31,29 42,21') + eye(69, 18, 1.4), curve('26,46 35,50 37,60 35,70 40,78 41,89 35,98 27,99 21,91 22,80 28,71 30,60')],
    line: [['M62 34Q74 38 82 52', 5], ['M4 60Q48 54 96 59', 4.6], ['M80 57L92 47', 2.4]] },
  croc: { fill: [curve('1,62! 14,61 28,55 42,51 56,51 65,49 69,45 74,47 84,42 98,34! 98,39! 90,47 81,54! 77,58! 88,62 99,64! 97,68! 84,69 70,69 58,71 40,72 24,70 12,67') + eye(70, 49.5, 1.4), 'M12 63l5-7 4 5 4-8 4 5 5-8 4 5 5-8 4 5 5-6 4 5 5-5 4 6zM95 41l-1 6-2-3-1 6-2-3-1 6-2-3zM86 63l1-6 2 5 1-5 2 6 1-5 2 6z'],
    line: [['M35 69L27 78H18M62 69L67 78H77', 4]] },
  kingfisher: { fill: curve('38,20! 47,17 57,18 64,25 70,30 97,40! 67,41 67,48 67,58 61,68 52,74 45,77 37,90! 33,86! 34,73 33,60 37,48 41,40 37,32 29,27!') + eye(58, 27, 2),
    line: [['M6 90Q46 84 93 62', 2.6], ['M50 73v7M56 71v6', 2]] },
  otter: { fill: [curve('49,8 53,8 60,6 68,9 74,14 78,20 73,25 64,27 63,34 67,43 71,57 72,71 70,82 77,89 81,95! 57,95! 48,90 36,92 20,96 3,95! 19,88 32,80 40,68 41,54 41,40 45,28 45,16 46,10') + eye(67, 15, 1.6), curve('80,28 86,32 88,40 85,49 89,56! 79,56! 82,49 78,40 78,32')],
    line: [['M58 42Q68 50 79 43', 5], ['M74 21l9 -2M74 23l8 2', 1.1]] },
  gonolek: { fill: curve('55,21 62,17 69,20 82,11! 73,25! 84,22! 72,31 70,39 70,48 65,58 55,64 45,68 36,80 25,97! 18,93! 24,75 31,58 39,43 47,33 51,26') + eye(63, 23, 1.6),
    line: [['M54 63l3 9M61 60l3 8', 2], ['M70 100Q66 82 46 62M70 100Q64 80 74 60M70 100Q72 80 92 66M70 100Q66 86 88 54', 1.5]] },
  frog: { fill: [curve('80,46 77,39 73,37 72,31 66,28 60,31 58,36 48,40 36,48 25,60 19,71 27,77 44,76 58,74 68,69 77,62 82,54') + eye(67, 34, 2.2) + curve('26,69 34,59 45,56 51,61! 44,59 36,62 28,71!'), 'M71 62a12.5 12.5 0 1 0 10 -13Z'],
    line: [['M27 75L9 82L31 85M60 71L60 83L72 84', 3.6], ['M3 93Q50 82 97 92', 3]] },
  sitatunga: { fill: curve('13,47 19,38 33,36 47,39 57,38 63,32 65,27 56,22! 67,22 74,21 81,28 89,34 87,39 79,40 74,43 72,51 69,59 65,65 66,78 65,94! 60,94! 59,79 57,66 45,67 33,64 31,73 33,81 30,94! 25,94! 26,81 21,71 16,61 13,54') + eye(75, 28, 1.4),
    line: [['M51 64L52 79L48 94M23 64L19 77L15 94', 3], ['M69 22C63 15 73 11 67 2M74 21C70 14 80 10 76 1', 2.6], ['M12 48L10 56', 2]] },
  shoebill: { fill: [curve('40,14! 47,9 56,8 63,11 69,16 79,19 89,25 96,34 96,44! 90,40 80,43 69,42 61,38 58,42 60,49 61,57 56,65 46,69 36,72 19,79! 24,66 29,55 36,45 42,36 44,27 44,18') + eye(60, 18, 2) + curve('67,28 79,30 92,36! 79,32.5 67,31!')],
    line: [['M45 67L45 95M54 64L57 94', 3], ['M45 95h12M45 95l-8 2M57 94h13M57 94l-7 2', 2]] },
};
const sil = (id, cls = '', sketch) => { // solid shape, or a pen drawing with hatching for animals not photographed yet
  const a = ART[id], pen = sketch ? 'stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"' : '';
  const body = [].concat(a.fill).map(d => `<path fill-rule="evenodd" fill="${sketch ? 'url(#hatch)' : 'currentColor'}" ${pen} d="${d}"/>`).join('');
  return svg(a.line.map(([d, w]) => `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="${sketch ? w * .62 : w}" d="${d}"/>`).join('') + body, `sil ${cls}`);
};

// ---- icons ----
const I = {
  star: '<path d="M50 6C55 20 59 31 63 37C71 38 84 38 95 40C86 50 76 57 71 63C74 73 77 84 78 95C67 89 58 82 50 77C41 83 31 90 21 94C24 83 27 73 29 63C21 56 12 48 5 39C17 37 29 38 37 36C42 28 46 17 50 6Z"/>',
  close: '<path d="M22 20Q50 46 79 81M80 21Q52 50 20 79" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"/>',
  tick: '<path d="M12 54Q26 66 36 84Q54 42 92 12" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>',
  back: '<path d="M62 14Q40 34 24 50Q42 66 63 86" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>',
  box: '<path d="M12 14Q50 9 88 13Q91 50 87 88Q50 91 13 87Q9 50 12 14Z" fill="none" stroke="currentColor" stroke-width="7"/>',
};
const icon = (n, cls = '') => svg(I[n], `ico ${cls}`);
const stars = (n, big) => { const s = el('span.stars' + (big ? '.xl' : ''), { role: 'img', 'aria-label': `${n} of 5 stars` }); for (let i = 0; i < 5; i++) { const k = icon('star', i < n ? 'on' : 'off'); k.style.setProperty('--i', i); s.append(k); } return s; };

// one papyrus head on its stalk, viewBox 0 0 100 200, base at (50,200)
function umbel(seed) {
  const r = rng(seed), top = 62, bend = (r() - .5) * 26; let d = `M50 200Q${50 - bend} 130 50 ${top}`, tips = '';
  for (let i = 0; i < 30; i++) { const a = lerp(-2.05, 2.05, (i + r() * .8) / 30), l = 34 + r() * 16, x = 50 + Math.sin(a) * l, y = top - Math.cos(a) * l * .95 + a * a * 5; d += `M50 ${top}Q${50 + Math.sin(a) * l * .45} ${top - Math.cos(a) * l * .75 - 5} ${x.toFixed(1)} ${y.toFixed(1)}`; }
  return `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>${tips}`;
}
// a painted canoe with two people: Nakato at the stern with a pole, you in the bow with the camera
const CANOE = `<path d="M43 74L20 2" stroke="#d9b679" stroke-width="2.4" stroke-linecap="round"/>
<path d="M39 74C37 62 38 50 42 43C40 38 42 32 47 32C52 32 53 38 51 42C57 47 58 60 57 74Z" fill="#f3f7ec"/><path d="M44 47Q37 46 33 41" stroke="#f3f7ec" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M41 35Q47 27 53 35L51 37Q47 34 42 37Z" fill="#e0a81c"/>
<path d="M146 76C144 66 146 58 151 55C149 49 152 44 157 44C162 44 164 50 161 55C166 59 167 68 166 76Z" fill="#c3d4c4"/><path d="M155 62L170 55" stroke="#c3d4c4" stroke-width="4.5" stroke-linecap="round"/><path d="M167 49h8v3h7v6h-15z" fill="#0b1812"/>
<path d="M2 56C34 76 170 78 222 48C214 72 200 88 182 92H34C18 88 8 74 2 56Z" fill="#1c8f8b"/><path d="M2 56C34 76 170 78 222 48L219 56C168 84 38 83 7 65Z" fill="#ffc62e"/>
<path d="M60 82l6-5 6 5-6 5zM84 83l6-5 6 5-6 5zM108 83l6-5 6 5-6 5zM132 82l6-5 6 5-6 5zM156 80l6-5 6 5-6 5z" fill="#f3f7ec"/>`;

// ---- words ----
const clock = h => { const m = Math.round(((h % 24) * 60) / 5) * 5, H = Math.floor(m / 60) % 24; return `${H % 12 || 12}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`; };
const LEVEL = ['', 'Easy to find', 'Takes some looking', 'Needs patience', 'Hard to find', 'The hardest of all'];
const WHEN = { frog: 'Any hour. They call loudest after dusk.', sitatunga: 'Dawn and dusk.', eagle: 'Daylight. Listen for the call.', hippo: 'Any hour.', croc: 'The warm middle of the day.', shoebill: 'Daylight, and no hurry.' };
const DIR16 = ['north', 'north-west', 'west', 'south-west', 'south', 'south-east', 'east', 'north-east'];
const facing = a => DIR16[Math.round((((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
const sizeTarget = s => s.size < .05 ? .2 : s.size < .2 ? .34 : s.size < .5 ? .4 : .46; // same numbers as photo.js
const KEYS = () => pad.on ? padKeys() : fingers()
  ? [[['Left pad'], 'Paddle and steer'], [['Drag'], 'Look around'], [['Camera'], 'Raise it, then press the shutter'], [['Slider'], 'Zoom, or pinch'], [['Speech bubble'], 'Ask Nakato for a hint'], [['Clock'], 'Rest and let time pass']]
  : [[['W', 'A', 'S', 'D'], 'Paddle and steer'], [['Mouse'], 'Look around'], [['Space'], 'Raise or lower the camera'], [['Click'], 'Take the picture'], [['Wheel'], 'Zoom the lens'],
    [['Right click'], 'Hold to raise the camera'], [['Shift'], 'Paddle hard. Fast, but loud'], [['R'], 'Rest and let time pass'], [['H'], 'Ask Nakato for a hint'], [['J', 'Tab'], 'Open the notebook'], [['Arrows'], 'Aim the raised camera, or turn notebook pages']];
const keyRow = ([k, text]) => el('li', {}, el('span.keys', {}, k.map(t => el('kbd', {}, t))), el('span', {}, text));

export function createUI({ root, species, layout, game }) {
  const sheet = el('link', { rel: 'stylesheet', crossOrigin: 'anonymous', href: FONTS }), fontsIn = new Promise(ok => { sheet.onload = ok; }); document.head.append(sheet);
  const withFont = (font, text, fn) => fontsIn.then(() => document.fonts.load(font, text)).then(fn).catch(() => {}); // canvas lettering waits for the real face
  const byId = Object.fromEntries(species.map(s => [s.id, s])), ui = {};
  root.append(svg('<defs><pattern id="hatch" width="6" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(-52)"><rect width="6" height="3.4" fill="#f4f8f3"/><path d="M0 1q3 .5 6 0" stroke="#2d4a63" stroke-width=".7" fill="none" opacity=".75"/></pattern></defs>', 'defs', '0 0 10 10'));
  const have = () => species.filter(s => game.photos[s.id]).length;
  const call = (n, ...a) => ui[n]?.(...a);
  const dl = { api: null }; // the host page may offer downloads
  (async () => { try { const d = await window.claude?.use?.('downloads'); if (d && typeof d.save === 'function') dl.api = d; } catch {} })();
  const toApp = ({ filename, data }) => new Promise((ok, no) => { const r = new FileReader(); r.onerror = no; r.onload = () => { window.onMabambaSaved = y => { window.onMabambaSaved = null; y ? ok() : no(new Error('not saved')); }; window.MabambaApp.save(filename, data.type || 'application/octet-stream', r.result.split(',')[1]); }; r.readAsDataURL(data); }); // the Android app asks the player where to put the file
  if (window.top === window && !pad.tv) dl.api = { async save({ filename, data }) { if (window.MabambaApp) return toApp({ filename, data }); const a = el('a', { href: URL.createObjectURL(data), download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } }; // on its own page: an ordinary download

  // ==== loading ====
  const load = (() => {
    const fill = el('.ld-canoe', {}, svg(CANOE, '', '0 0 224 100')), run = el('.ld-run', {}, fill), text = el('p.ld-label', {}, 'Loading'), reeds = [];
    const bank = el('.ld-bank', {}); for (let i = 0; i < 15; i++) { const r = rng(40 + i * 7), n = el('.ld-reed', {}, svg(umbel(11 + i), '', '0 0 100 200')); n.style.cssText = `left:${(i + .5) / 15 * 100 + (r() - .5) * 3}%;height:${58 + r() * 42}%;--lean:${(r() - .5) * 9}deg;opacity:${.55 + r() * .45}`; reeds.push(n); bank.append(n); }
    const bar = el('.ld-track', { role: 'progressbar', 'aria-label': 'Loading', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, bank, el('.ld-water'), run);
    const box = el('section.loading', {}, el('.ld-in', {}, bar, text)); root.append(box);
    return (p, label) => { if (!box.isConnected) return; run.style.transform = `translateX(${p * 100}%)`; bar.setAttribute('aria-valuenow', Math.round(p * 100)); if (label) text.textContent = label;
      reeds.forEach((n, i) => n.classList.toggle('up', p > (i + .2) / 15)); if (p >= 1) { box.classList.add('gone'); setTimeout(() => box.remove(), calm.matches ? 50 : 900); } };
  })();
  load(0);

  // ==== HUD ====
  const marks = {}, sunDot = el('i.sun-dot'), timeText = el('b'), dayText = el('span');
  const arc = el('.arc', {}, svg('<path d="M4 34A32 30 0 0 1 68 34" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="1 4.6" stroke-linecap="round"/><path d="M0 35H72" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>', '', '0 0 72 38'), sunDot);
  const PX = 2.6, strip = el('.strip'), nose = el('.nose', {}, svg('<path d="M50 4C70 34 70 66 50 96C30 66 30 34 50 4Z" fill="currentColor"/>')), placeName = el('.place', { 'aria-live': 'polite' });
  { let m = ''; const L = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }; for (let d = -120; d <= 480; d += 15) { const x = (d + 120) * PX, t = L[(d + 360) % 360], big = d % 90 === 0; m += t ? `<text x="${x}" y="17" text-anchor="middle" class="${big ? 'card' : ''}">${t}</text>` : `<path d="M${x} 8v8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`; } const s = svg(m, '', `0 0 ${600 * PX} 24`); s.setAttribute('width', 600 * PX); s.setAttribute('height', 24); strip.append(s); }
  const markRow = el('.marks', {}, species.map(s => marks[s.id] = sil(s.id, 'mark'))), countText = el('span.count');
  const book = el('button.book', { type: 'button', tabIndex: -1, title: 'Open the notebook', onclick: () => { book.blur(); call('onJournal', true); } }, markRow, countText);
  const rings = [0, 1, 2].map(i => el('i.ring.r' + i)), noiseText = el('span');
  const noiseBox = el('.noise', {}, el('.rings', {}, rings, svg('<path d="M4 50C30 34 70 34 96 50C70 66 30 66 4 50Z" fill="currentColor"/>')), noiseText);
  const hintBox = el('ul.hints'), caption = el('.caption', { 'aria-live': 'polite' }, el('b', {}, 'Nakato'), el('p'));
  const hudBox = el('.hud', { hidden: true }, el('.shade-top'), el('.time', {}, arc, el('.time-t', {}, timeText, dayText)), el('.compass', {}, el('.window', {}, strip), nose, placeName), book, noiseBox, hintBox);

  // ==== viewfinder ====
  const mm = el('b'), focusText = el('span'), focusDot = el('i'), subj = el('.subj', {}, el('i'), el('i'), el('i'), el('i')), subjName = el('.subj-name'), sizeText = el('span'), sizePin = el('i.pin'), moment = el('.moment', {}, 'Special moment, shoot now');
  const finder = el('.finder', {}, el('.frame', {}, el('.thirds'), el('i.c.tl'), el('i.c.tr'), el('i.c.bl'), el('i.c.br'), subj, subjName, moment,
    el('.read', {}, el('.mm', {}, mm, ' mm'), el('.focus', {}, focusDot, focusText), el('.size', {}, el('.track', {}, el('i.good'), sizePin), sizeText))));
  const blades = el('.blades', { 'aria-hidden': 'true' }, el('i'), el('i'));
  const printBox = el('.prints', { role: 'status' }), dayCard = el('.day', { hidden: true, role: 'status' });
  root.append(hudBox, finder, blades, printBox, caption, dayCard);

  // key hints: shown until each has been used once
  const used = { ...game.settings.hints }; let camUp = false, hintKey = '';
  const did = k => { if (used[k]) return; used[k] = 1; call('onSetting', 'hints', { ...used }); drawHints(); };
  function drawHints() {
    const t = fingers(), b = pad.name, all = pad.on ? camUp ? [['zoom', pad.remote ? 'Hold OK' : `${b.l1} ${b.r1}`, 'Zoom'], ['shoot', pad.remote ? 'OK' : b.a, 'Take the picture'], ['lower', pad.remote ? 'Back' : b.b, 'Lower the camera']]
        : [['paddle', pad.remote ? 'Arrows' : 'Left stick', 'Paddle and steer'], ...(pad.remote ? [] : [['look', 'Right stick', 'Look around']]), ['raise', pad.remote ? 'OK' : b.a, 'Raise the camera'], ['journal', pad.remote ? 'Hold OK' : b.y, 'Open the notebook']]
      : camUp ? [['zoom', t ? 'Slider' : 'Wheel', 'Zoom'], ['shoot', t ? 'Big button' : 'Click', 'Take the picture'], ['lower', t ? 'Arrow' : 'Space', 'Lower the camera']]
      : [['paddle', t ? 'Left pad' : 'W A S D', 'Paddle and steer'], ['look', t ? 'Drag' : 'Mouse', 'Look around'], ['raise', t ? 'Camera' : 'Space', 'Raise the camera'], ['journal', t ? 'Book' : 'J', 'Open the notebook']];
    const now = all.filter(h => !used[h[0]]), key = now.map(h => h[0]).join() + camUp; if (key === hintKey) return; hintKey = key;
    for (const li of [...hintBox.children]) if (!now.some(h => h[0] === li.dataset.k)) { li.classList.add('out'); setTimeout(() => li.remove(), 500); }
    for (const [k, keys, text] of now) if (![...hintBox.children].some(li => li.dataset.k === k && !li.classList.contains('out'))) { const li = keyRow([keys === 'W A S D' || keys === `${b.l1} ${b.r1}` ? keys.split(' ') : [keys], text]); li.dataset.k = k; hintBox.append(li); }
  }

  function drawMarks(fresh) { const n = have(); for (const s of species) { const on = !!game.photos[s.id]; marks[s.id].classList.toggle('on', on); if (s.id === fresh) flash(marks[s.id], 'pop'); } countText.textContent = `${n} of ${species.length}`; book.setAttribute('aria-label', `Open the notebook. ${n} of ${species.length} animals photographed`); }

  const last = {}, set = (k, v, fn) => { if (last[k] !== v) { last[k] = v; fn(v); } }; // touch the DOM only when something changed
  let bearing = null, look0 = null, travelled = 0;
  const slide = (n, x, jump) => { n.style.transition = jump ? 'none' : ''; n.style.transform = `translateX(${x.toFixed(1)}px)`; };
  function hud(o) {
    set('clock', clock(o.hour), v => timeText.textContent = v); set('day', o.day, v => dayText.textContent = `Day ${v}`);
    const night = o.hour < 6.2 || o.hour > 18.9, f = clamp(night ? (o.hour > 12 ? (o.hour - 18.9) / 4 : .9) : (o.hour - 6.2) / 12.7);
    set('night', night, v => arc.classList.toggle('night', v)); set('sun', Math.round(f * 200), () => sunDot.style.transform = `translate(${(36 - Math.cos(f * Math.PI) * 32).toFixed(1)}px,${(34 - Math.sin(f * Math.PI) * 30).toFixed(1)}px)`);
    const deg = ((-o.look * 180 / Math.PI) % 360 + 360) % 360, jump = bearing === null || Math.abs(deg - bearing) > 180;
    if (bearing === null || Math.abs(deg - bearing) > .15) { bearing = deg; slide(strip, -(deg + 120) * PX, jump); }
    let rel = (((o.look - o.heading) * 180 / Math.PI) % 360 + 540) % 360 - 180; set('nose', Math.round(clamp(rel * PX, -124, 124)), v => { nose.style.transform = `translateX(${v}px)`; nose.style.opacity = Math.abs(v) > 120 ? .5 : 1; });
    const n = clamp(o.noise); rings.forEach((r, i) => set('ring' + i, Math.round(clamp(n * 3.2 - i * .95 + .12) * 20) / 20, v => { r.style.opacity = v; r.style.transform = `scale(${(.55 + v * .45).toFixed(2)})`; }));
    set('noise', n < .12 ? 'Silent' : n < .38 ? 'Quiet' : n < .68 ? 'They can hear you' : 'Loud', v => { noiseText.textContent = v; noiseBox.classList.toggle('loud', v === 'Loud'); });
    // hints learn from what the player does
    if (o.speed > .25) { travelled += o.speed * .1; if (travelled > 4) did('paddle'); } if (look0 === null) look0 = o.look - o.heading; else if (Math.abs(o.look - o.heading - look0) > .5) did('look');
    if (camUp) finderUpdate(o);
  }
  let fov0 = 0, settled = false; // the lens glides to its first zoom by itself; only a change after that is the player's
  function finderUpdate(o) {
    const W = innerWidth, H = innerHeight, fh = Math.min(H, W / 1.5), fw = fh * 1.5, focal = 12 / (Math.tan(o.fov * Math.PI / 360) * fh / H);
    const moved = fov0 ? Math.abs(o.fov - fov0) : 9; if (settled && moved > 1) did('zoom'); if (moved < .02) settled = true; fov0 = o.fov;
    set('mm', Math.round(focal / 5) * 5, v => mm.textContent = v);
    const s = o.subject, sp = s && byId[s.id], st = !s ? 'none' : o.state;
    set('state', st, v => { finder.dataset.state = v; focusText.textContent = v === 'locked' ? 'Sharp' : v === 'focusing' ? 'Focusing' : 'No animal in view'; });
    set('special', !!s?.special, v => finder.classList.toggle('special', v));
    if (!s) return;
    const x = (1 + s.x) * fw / 2, y = (1 - s.y) * fh / 2, bx = clamp(s.w * fw / 2 + 14, 22, fw * .47), by = clamp(s.h * fh / 2 + 14, 22, fh * .47);
    subj.style.transform = `translate(${(x - bx).toFixed(1)}px,${(y - by).toFixed(1)}px)`; subj.style.width = `${(bx * 2).toFixed(1)}px`; subj.style.height = `${(by * 2).toFixed(1)}px`;
    const below = y + by + 34 < fh - (talking ? 176 : 64); // the name goes above the animal when the space below is taken
    subjName.style.transform = `translate(${clamp(x, 90, fw - 90).toFixed(1)}px,${(below ? y + by + 6 : Math.max(8, y - by - 32)).toFixed(1)}px) translateX(-50%)`;
    set('sname', s.known ? sp.name : 'Unknown animal', v => subjName.textContent = v);
    const q = smooth(.02, sizeTarget(sp), s.size), big = s.size > 1.05; // where on the scale: 0..1 too small..ideal, beyond = too close
    set('pin', Math.round((big ? 1 : clamp(s.size / sizeTarget(sp) * .72, 0, .9)) * 100), v => sizePin.style.transform = `translateX(${v}px)`);
    set('stext', big ? 'Too close' : q > .85 ? 'Fills the frame' : q > .5 ? 'Good size' : q > .16 ? 'A bit small' : 'Too far', v => { sizeText.textContent = v; });
  }

  function camera(up) {
    camUp = up; hudBox.classList.toggle('cam', up); finder.classList.toggle('on', up); root.classList.toggle('cam', up);
    if (up) { did('raise'); fov0 = 0; settled = false; last.state = last.special = undefined; finder.dataset.state = 'none'; finder.classList.remove('special'); } else if (used.raise) did('lower');
    drawHints();
  }

  // draw the viewfinder once, unseen, while the title card is still loading: the first real raise would stutter otherwise
  async function warm() { const h = hudBox.hidden; hudBox.hidden = false; hudBox.style.opacity = '.004'; hudBox.classList.add('cam'); finder.classList.add('on'); root.classList.add('cam'); for (let i = 0; i < 3; i++) await new Promise(r => { setTimeout(r, 120); requestAnimationFrame(() => setTimeout(r, 0)); }); hudBox.classList.remove('cam'); finder.classList.remove('on'); root.classList.remove('cam'); hudBox.style.opacity = ''; hudBox.hidden = h; }

  // ==== photo results ====
  let printTimer = 0, dropTimer = 0;
  function dismiss() { clearTimeout(printTimer); const old = printBox.firstElementChild; if (!old || old.classList.contains('out')) return; old.classList.add('out'); clearTimeout(dropTimer); dropTimer = setTimeout(() => old.remove(), 450); }
  const clearWay = () => { if (talking && innerWidth < 621) hush(); }; // phones: the caption would touch the print
  function photo(r) {
    did('shoot'); clearWay(); clearTimeout(printTimer); clearTimeout(dropTimer);
    const s = r.species, tag = r.isNew ? 'New' : r.best ? 'Better than your last' : null;
    printBox.replaceChildren(el('article.print' + (r.isNew ? '.new' : ''), {},
      el('.shot', {}, el('img', { src: r.url, alt: `Your photo: ${lower(s)}` }), el('.dev'), tag && el('span.tag', {}, tag)),
      el('.words', {}, el('h2', {}, s.name), el('p.latin', { lang: 'la' }, s.latin), stars(r.stars, true),
        el('p.notes', {}, (r.notes || []).slice(0, 3).join('. ') + '.'), r.isNew ? el('p.fact', {}, s.fact) : !r.best && el('p.fact', {}, 'You keep the earlier one. It is still the best.'))));
    drawMarks(r.isNew ? s.id : null); printTimer = setTimeout(dismiss, r.isNew ? 6200 : 4600);
  }
  function miss(r) {
    did('shoot'); clearWay(); clearTimeout(printTimer); clearTimeout(dropTimer);
    const s = r.species, n = s && game.photos[s.id] ? `The ${lower(s)}` : 'The animal';
    const [a, b] = { far: [`${n} is too small`, 'Zoom in, or drift closer.'], hidden: [`${n} is behind the reeds`, 'Move a little to one side.'], empty: ['Nobody in this one', 'Wait until the brackets close on an animal.'] }[r.why] || ['Not this time', 'Try again.'];
    printBox.replaceChildren(el('article.print.miss', {}, el('.shot', {}, el('img', { src: r.url, alt: '' }), el('.dev')), el('.words', {}, el('h2', {}, a), el('p.fact', {}, b)))); printTimer = setTimeout(dismiss, 2600);
  }

  // ==== Nakato's captions, one at a time ====
  const queue = []; let talking = null, talkTimer = 0;
  function say(text, now) { if (!text || talking === text || queue.includes(text)) return; if (now) { queue.length = 0; if (talking) hush(); } queue.push(text); if (queue.length > 3) queue.shift(); next(); } // now: this line replaces whatever was being said
  function next() { if (talking || !queue.length || mode !== 'play') return; if (printBox.querySelector('.print:not(.out)')) { setTimeout(next, 600); return; } // one thing at a time: the picture first
    talking = queue.shift(); caption.lastChild.textContent = talking; caption.classList.add('on'); talkTimer = setTimeout(hush, clamp(1700 + talking.length * 58, 3000, 9500)); }
  function hush() { clearTimeout(talkTimer); caption.classList.remove('on'); talkTimer = setTimeout(() => { talking = null; next(); }, 420); }

  // ==== settings block, used on the title and in the notebook ====
  function choice(label, key, options) {
    const row = el('.seg', { role: 'group', 'aria-label': label }), draw = () => row.replaceChildren(...options.map(([v, t]) => el('button', { type: 'button', 'aria-pressed': String(game.settings[key] === v), onclick: e => { call('onSetting', key, v); game.settings[key] = v; const i = options.findIndex(o => o[0] === v); draw(); if (e.detail === 0 || document.activeElement === document.body) row.children[i].focus(); } }, t)));
    draw(); return el('.setting', {}, el('span', {}, label), row);
  }
  // most of a quality change shows at once; what was planted and sculpted while loading stays as it is until a reload
  const quality0 = game.settings.quality;
  function qualitySetting() {
    const box = choice('Picture quality', 'quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]), note = el('p.reload', { role: 'status' });
    const draw = () => note.replaceChildren(...(game.settings.quality === quality0 ? [] : ['Takes full effect after a reload. ', el('button.txt', { type: 'button', onclick: () => call('onReload') }, 'Reload now')]));
    box.addEventListener('click', e => { if (!note.contains(e.target)) draw(); }); draw(); box.append(note); return box;
  }
  function renew(hints) { sel = null; lastNew = null; travelled = 0; look0 = null; hintKey = ''; if (hints) for (const k in used) delete used[k]; queue.length = 0; if (talking) hush(); dismiss(); drawMarks(); } // another trip: forget what belonged to the last one
  const settings = () => [qualitySetting(), choice('Sound', 'sound', [[true, 'On'], [false, 'Off']])];

  // ==== title: the side of the canoe, name painted on the planks ====
  let titleBox = null, titleSize = null, goBtn = null, goText = 'Start';
  function waking(p, name) { if (goBtn) { goBtn.disabled = p < 1; goBtn.textContent = p < 1 ? `Waking the animals, ${Math.round(p * 100)}%` : goText; } }
  function title(show) {
    if (!show) { if (titleBox) { const b = titleBox; titleBox = null; titleSize?.disconnect(); b.classList.add('gone'); b.inert = true; setTimeout(() => b.remove(), calm.matches ? 50 : 1100); } return; }
    titleBox?.remove(); titleSize?.disconnect(); const n = have(), started = n > 0 || game.shots > 0, cv = el('canvas', { 'aria-hidden': 'true' }), h1 = el('h1', {}, 'Mabamba');
    const go = el('button.go', { type: 'button', onclick: () => { document.activeElement?.blur(); call('onStart'); } }, goText = started ? 'Continue' : 'Start');
    goBtn = go; const hull = el('.hull', {}, cv, el('.hull-in', {}, el('.left', {}, h1, el('p.sub', {}, 'A photo safari by canoe'), el('.act', {}, go, el('.prog', {}, started && el('p', {}, `Day ${game.day}, ${n} of ${species.length} animals`), el('.pick', {}, started && el('button.txt', { type: 'button', onclick: e => leaveBy(e.currentTarget.closest('.prog'), f => ui.trips.fresh(f)) }, 'New game'), el('button.txt', { type: 'button', onclick: () => { page = 'trips'; journal(true, true); } }, 'Load a trip'))))),
      el('.right', {}, el('ul.controls', {}, KEYS().slice(0, fingers() ? 4 : 5).map(keyRow)), el('.opts', {}, settings()))));
    titleBox = el('section.title', { 'aria-label': 'Mabamba, a photo safari by canoe' }, hull); root.append(titleBox);
    let queued = 0; const draw = () => { queued = 0; if (hull.isConnected) paintHull(cv, hull, h1); }, later = () => { if (!queued) queued = requestAnimationFrame(draw); };
    titleSize = new ResizeObserver(later); titleSize.observe(hull); draw(); withFont('80px Lemon', 'Mabamba', later); go.focus({ preventScroll: true });
  }

  // ==== the notebook ====
  let jr = null, openedAt = 0, page = 'animals', sel = null, mapBase = null;
  function journal(open, only) { // only: just the trips, over the title
    if (!open) { if (jr) { const b = jr.box; jr = null; b.classList.add('gone'); b.inert = true; setTimeout(() => b.remove(), calm.matches ? 20 : 260); document.activeElement?.blur(); if (pad.on && titleBox && !goBtn.disabled) goBtn.focus(); } return; }
    if (!only) did('journal'); if (document.pointerLockElement) document.exitPointerLock(); openedAt = performance.now(); if (jr) jr.box.remove();
    const pages = only ? [['trips', 'Trips']] : [['animals', 'Animals'], ['map', 'Map'], ['trips', 'Trips'], ['help', ['Controls', el('span', {}, ' and settings')]]], body = el('.pages');
    const tabs = el('nav.tabs', { 'aria-label': 'Notebook pages' }, pages.map(([id, t]) => el('button', { type: 'button', onclick: () => turn(id, true) }, t)));
    const box = el('section.journal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Field notebook', onclick: e => { if (e.target === box) shut(); } }, el('.cover', {}, tabs, el('button.x', { type: 'button', 'aria-label': 'Close the notebook', onclick: shut }, icon('close')), body));
    jr = { box, body, tabs, pages }; root.append(box); sel = sel && byId[sel] ? sel : species[0].id; if (lastNew) { sel = lastNew; lastNew = null; } turn(page); (body.querySelector('[aria-current=true]') || tabs.children[pages.findIndex(p => p[0] === page)]).focus({ preventScroll: true });
  }
  let lastNew = null;
  const shut = () => call('onJournal', false);
  function turn(id, anim) {
    page = id; jr.pages.forEach(([p], i) => { const b = jr.tabs.children[i]; if (p === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    jr.body.className = `pages p-${id}`; jr.body.replaceChildren(...{ animals: animalsPage, map: mapPage, help: helpPage, trips: tripsPage }[id]()); jr.body.scrollTop = 0; if (id === 'map') placeMap(); if (anim) flash(jr.body, 'turn');
  }
  const tape = () => [el('i.tape.a'), el('i.tape.b')];
  function animalsPage() {
    const right = el('.page.detail', { id: 'entry', 'aria-live': 'polite' }), grid = el('.grid', { role: 'list' });
    const show = (id, open) => { sel = id; for (const b of grid.querySelectorAll('button')) b.setAttribute('aria-current', String(b.dataset.id === id)); right.replaceChildren(...detail(byId[id])); right.scrollTop = 0; if (open) { jr.body.classList.add('one'); jr.body.scrollTop = 0; if (narrow()) right.querySelector('.back').focus({ preventScroll: true }); } };
    species.forEach((s, i) => { const p = game.photos[s.id]; grid.append(el('div', { role: 'listitem' }, el('button.entry' + (p ? '.has' : ''), { type: 'button', 'aria-controls': 'entry', onclick: () => show(s.id, true), onfocus: () => { if (!narrow() && sel !== s.id) show(s.id); }, 'data-id': s.id, style: `--tilt:${[-1.6, 1.1, -.5, 1.8, -1.1, .7][i % 6]}deg` },
      el('span.pic', {}, p ? el('img', { src: p.url, alt: '', loading: 'lazy' }) : sil(s.id, '', true), p && el('i.tape.a')), el('span.nm', {}, el('b', {}, s.name), p ? stars(p.stars) : null, el('small', {}, p ? s.latin : s.clue))))); });
    const n = have(); show(sel);
    return [el('.page.list', {}, el('header', {}, el('h2', {}, 'Animals of Mabamba'), el('p.hand', {}, n === species.length ? el('button.txt', { type: 'button', onclick: () => call('onFinale') }, 'See them all on one sheet') : `${n} photographed, ${species.length - n} to go`)), grid), right];
  }
  const narrow = () => innerWidth < 860;
  function detail(s) {
    const p = game.photos[s.id], tick = (on, a, b) => el('p.tick' + (on ? '.on' : ''), {}, el('span.tb', {}, icon('box'), on && icon('tick')), el('span', {}, el('b', {}, a), ` ${b}`));
    const where = el('dl', {}, el('dt', {}, 'Where'), el('dd', {}, s.place), el('dt', {}, 'When'), el('dd', {}, WHEN[s.id] || 'Daylight, morning is best.'), !p && el('dt', {}, 'How hard'), !p && el('dd', {}, LEVEL[s.level]));
    return [el('button.txt.back', { type: 'button', onclick: () => { jr.body.classList.remove('one'); jr.body.querySelector(`[data-id=${s.id}]`).focus(); } }, icon('back'), 'All animals'),
      el('figure.big' + (p ? '' : '.none'), {}, p ? el('img', { src: p.url, alt: `Your best photo: ${lower(s)}` }) : sil(s.id, '', true), tape()),
      el('.head', {}, el('div', {}, el('h2', {}, s.name), el('p.latin', { lang: 'la' }, s.latin)), p && el('.score', {}, stars(p.stars, true), el('p', {}, `${p.score} points`))),
      p ? el('p.hand', {}, `${(p.notes || []).join(', ').replace(/, (\w)/g, (m, c) => ', ' + c.toLowerCase())}. Day ${p.day}, ${clock(p.hour)}.`) : el('p.hand', {}, s.clue),
      p && el('p.fact', {}, s.fact), tick(!!p?.special, s.special, p?.special ? 'caught on camera' : 'still to catch'), where,
      p && dl.api && saveButton('Save photo', `mabamba-${s.id}.jpg`, () => p.url)].filter(Boolean);
  }
  const toBlob = url => { const [h, b] = url.split(','), bin = atob(b), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: h.match(/data:([^;]+)/)?.[1] || 'image/jpeg' }); };
  const saveButton = (label, filename, url) => { const b = el('button.paint.small', { type: 'button', onclick: async () => { b.disabled = true; try { await dl.api.save({ filename, data: toBlob(await url()) }); b.textContent = 'Saved'; } catch { b.textContent = 'Could not save'; } setTimeout(() => { b.disabled = false; b.textContent = label; }, 2200); } }, label); return b; };

  // ---- map ----
  const MAP = { x0: -188, x1: 172, z0: -212, z1: 214 }; MAP.r = (MAP.z1 - MAP.z0) / (MAP.x1 - MAP.x0);
  const you = () => ({ x: game.player?.pos.x ?? layout.START.x, z: game.player?.pos.z ?? layout.START.z, a: game.player?.heading ?? 0 });
  function mapPage() {
    const y = you(), at = layout.placeAt(y.x, y.z);
    return [el('.page.mapwrap', {}, el('canvas.map', { role: 'img', 'aria-label': `Hand-drawn map of the swamp. You are ${at ? 'at ' + at : 'between places'}, facing ${facing(y.a)}.` })),
      el('.page.places', {}, el('header', {}, el('h2', {}, 'Where they live'), el('p.hand', {}, `${at ? `We are at ${at.replace(/^The /, 'the ')}` : 'We are between places'}, facing ${facing(y.a)}.`)),
        el('ul', {}, layout.PLACES.map(p => [p, species.filter(s => s.place === p.name)]).filter(e => e[1].length).map(([p, list]) => el('li', {}, el('h3', {}, p.name), el('div', {}, list.map(s => { const on = !!game.photos[s.id]; return el('button.chip' + (on ? '.on' : ''), { type: 'button', onclick: () => { sel = s.id; turn('animals', true); jr.body.classList.add('one'); (narrow() ? jr.body.querySelector('.back') : jr.body.querySelector(`[data-id=${s.id}]`)).focus(); } }, sil(s.id, '', !on), el('span', {}, s.name)); }))))))];
  }
  function placeMap() {
    const cv = jr.body.querySelector('canvas'), wrap = cv.parentElement, cs = getComputedStyle(wrap), aw = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), ah = narrow() ? 1e4 : wrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const w = Math.floor(Math.min(aw, ah / MAP.r)), h = Math.floor(w * MAP.r), k = Math.min(2, devicePixelRatio || 1); if (w < 40) return;
    cv.width = w * k; cv.height = h * k; cv.style.width = `${w}px`; cv.style.height = `${h}px`;
    if (!mapBase || mapBase.width !== cv.width) mapBase = drawMap(layout, MAP, w, h, k);
    const g = cv.getContext('2d'), y = you(), s = w / (MAP.x1 - MAP.x0); g.drawImage(mapBase, 0, 0); g.scale(k, k); g.translate((y.x - MAP.x0) * s, (y.z - MAP.z0) * s); g.rotate(-y.a); const z = clamp(w / 480, .75, 1.2); g.scale(z, z);
    g.beginPath(); g.moveTo(0, -15); g.quadraticCurveTo(8, -2, 0, 14); g.quadraticCurveTo(-8, -2, 0, -15); g.fillStyle = '#c21f35'; g.strokeStyle = '#eef4ee'; g.lineWidth = 3; g.stroke(); g.fill();
    g.rotate(y.a); g.beginPath(); g.ellipse(0, 0, 21, 20, .3, .2, 6.1); g.strokeStyle = '#c21f35'; g.lineWidth = 1.8; g.stroke();
  }
  withFont('700 16px Kalam', 'Lily', () => { mapBase = null; if (jr && page === 'map') placeMap(); });

  // ---- trips ----
  // run a step that leaves the current trip; if that trip could not be kept, ask first
  async function leaveBy(box, go) {
    const old = [...box.childNodes], back = () => { box.replaceChildren(...old); if (pad.on) box.querySelector('button:not(:disabled)')?.focus(); }; for (const b of box.querySelectorAll('button')) b.disabled = true;
    try { await go(false); } catch (e) { const ask = e.unsaved, stay = el('button.txt', { type: 'button', onclick: back }, ask ? 'Stay on this trip' : 'Back');
      box.replaceChildren(el('.over', {}, el('span', { role: 'alert' }, ask ? 'This browser could not keep your current trip. Go on and lose its photos?' : 'That trip could not be opened.'), ask && el('button.txt.danger', { type: 'button', onclick: () => go(true).catch(back) }, 'Lose them'), stay)); stay.focus(); }
    for (const b of old.flatMap(n => [...(n.querySelectorAll?.('button') || [])])) b.disabled = false;
  }
  const when = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  function tripsPage() {
    const n = have(), playing = game.mode !== 'title', status = el('p.note', { role: 'status' }), list = el('ul.trips'), tell = t => { status.textContent = t; };
    const pick = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => { const f = pick.files[0]; pick.value = ''; if (!f) return; try { await ui.trips.open(f); await draw(); tell('Added to your saved trips. Press Load to play it.'); } catch { tell('That file is not a Mabamba trip, or there was no room for it.'); } } });
    const working = async (b, job, ok, bad) => { b.disabled = true; try { await job(); await draw(); tell(ok); } catch (e) { console.warn(e); tell(bad); } b.disabled = false; if (pad.on && jr && !jr.box.contains(document.activeElement)) (b.isConnected ? b : list.querySelector('button') || left.querySelector('button'))?.focus(); };
    function row(c) {
      const acts = el('.acts'), label = `Day ${c.day}, ${c.count} of ${species.length} animals`;
      const idle = () => acts.replaceChildren(el('button.paint.small', { type: 'button', 'aria-label': `Load the trip: ${label}`, onclick: () => leaveBy(acts, f => ui.trips.load(c.id, f)) }, 'Load'),
        ...(dl.api ? [el('button.txt', { type: 'button', onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await dl.api.save({ filename: `mabamba-day-${c.day}-${c.count}-animals.json`, data: await ui.trips.file(c.id) }); tell('Saved to a file. Open it on another device with Load from a file.'); } catch { tell('The file was not saved.'); } b.disabled = false; } }, 'Save to a file')] : []),
        el('button.txt', { type: 'button', onclick: () => { acts.replaceChildren(el('button.txt.danger', { type: 'button', onclick: e => working(e.currentTarget, () => ui.trips.remove(c.id), 'Trip deleted.', 'It could not be deleted.') }, 'Delete for good'), el('button.txt', { type: 'button', onclick: () => { idle(); acts.lastChild.focus(); } }, 'Keep it')); acts.lastChild.focus(); } }, 'Delete')); idle();
      return el('li', {}, c.cover ? el('img', { src: c.cover, alt: '' }) : el('span.blank', {}, sil('shoebill', '', true)), el('div', {}, el('b', {}, label), el('small', {}, `${c.stars} ${c.stars === 1 ? 'star' : 'stars'}. Saved ${when(c.at)}`), acts));
    }
    async function draw() { try { const all = await ui.trips.list(); list.replaceChildren(...(all.length ? all.map(row) : [el('li.none', {}, 'Nothing saved yet. Trips you save, and trips you leave for a new game, are kept here.')])); } catch { list.replaceChildren(el('li.none', {}, 'This browser does not let the game keep saved trips.')); } }
    draw(); const left = el('.now');
    if (playing || n) left.append(el('p', {}, `Day ${game.day}, ${clock(game.hour)}. ${n} of ${species.length} animals in the notebook.`), el('.tools', {}, el('button.paint', { type: 'button', onclick: e => working(e.currentTarget, () => ui.trips.save(), 'Trip saved.', 'This browser could not save the trip.') }, 'Save this trip'), el('button.paint.small', { type: 'button', onclick: () => leaveBy(left, f => ui.trips.fresh(f)) }, 'New game')));
    else left.append(el('p', {}, 'No trip under way.'));
    return [el('.page', {}, el('h2', {}, 'This trip'), left, status, el('p.hand', {}, 'The game remembers where you are by itself. Save a trip to come back to this very moment. A new game keeps the old trip for you.'),
      ...(pad.tv ? [] : [el('h3', {}, 'From another device'), el('p', {}, 'Save a trip to a file there, then open that file here.'), el('button.paint.small', { type: 'button', onclick: () => pick.click() }, 'Load from a file'), pick])), // a television has no files to choose from
      el('.page', {}, el('h2', {}, 'Saved trips'), list)];
  }

  // ---- controls and settings ----
  function helpPage() {
    return [el('.page', {}, el('h2', {}, 'In the canoe'), el('ul.controls.paper', {}, KEYS().map(keyRow)), el('p.hand', {}, 'Go slowly near animals. Every splash carries over the water.'),
      el('.doodle', { 'aria-hidden': 'true' }, [3, 8, 5, 12, 6, 9, 4].map((n, i) => { const u = svg(umbel(n + 20), '', '0 0 100 200'); u.style.height = `${60 + n * 3.4}%`; return u; }), svg(CANOE, 'boat', '0 0 224 100'))),
      el('.page', {}, el('h2', {}, 'Settings'), settings(), game.unsaved && el('p.note', {}, 'This browser does not let the game store anything, so this trip ends when you close the page.'),
        el('h3', {}, 'What makes a good picture'), el('p.hand', {}, 'Fill the frame, wait for a sharp focus, keep the reeds out of the way and catch the face. A special moment lifts any picture.'),
        el('h3', {}, 'This trip'), el('p', {}, `Day ${game.day}, ${clock(game.hour)}. ${game.shots} ${game.shots === 1 ? 'picture' : 'pictures'} taken, ${have()} of ${species.length} animals in the notebook.`), el('button.txt', { type: 'button', onclick: () => turn('trips', true) }, 'New game, save or load'))];
  }

  // ==== finale: the contact sheet ====
  let fin = null;
  function finale() {
    if (document.pointerLockElement) document.exitPointerLock(); fin?.remove(); dismiss(); openedAt = performance.now();
    const got = species.filter(s => game.photos[s.id]), P = s => game.photos[s.id], total = got.reduce((n, s) => n + P(s).stars, 0), avg = got.length ? total / got.length : 0, best = got.reduce((a, s) => !a || P(s).score > P(a).score ? s : a, null);
    const big = el('img'), cap = el('figcaption'), tools = el('.tools');
    const show = s => { big.src = P(s).url; big.alt = `Your photo: ${lower(s)}`; cap.replaceChildren(el('b', {}, s.name), ` ${s === best ? 'Your best picture, ' : ''}${P(s).score} points`); for (const b of sheet.querySelectorAll('button')) b.setAttribute('aria-current', String(b.dataset.id === s.id));
      tools.replaceChildren(el('button.paint', { type: 'button', onclick: close }, 'Back on the water'), ...(dl.api ? [saveButton('Save photo', `mabamba-${s.id}.jpg`, () => P(s).url), saveButton('Save contact sheet', 'mabamba-contact-sheet.jpg', () => sheetImage(got.map(x => [x, P(x)]), best))] : [])); };
    const close = () => { const b = fin; if (!b) return; fin = null; b.classList.add('gone'); b.inert = true; setTimeout(() => b.remove(), calm.matches ? 20 : 500); document.activeElement?.blur(); call('onFinaleClose'); };
    const sheet = el('.sheet', {}, got.map((s, i) => el('button.neg' + (s === best ? '.best' : ''), { type: 'button', 'data-id': s.id, style: `--i:${i}`, onclick: () => show(s), onfocus: () => show(s) }, el('img', { src: P(s).url, alt: '' }), el('span', {}, s.name), stars(P(s).stars), s === best && svg('<path d="M12 18C40 2 82 4 94 26C104 52 88 88 52 94C20 98 0 78 4 46C6 30 16 14 34 9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>', 'ringed'))));
    sheet.querySelector('.ringed')?.setAttribute('preserveAspectRatio', 'none');
    const line = avg >= 4 ? 'You waited when it mattered, and it shows. These belong on a wall.' : avg >= 3 ? 'You were patient, and the swamp answered. Come back for the light, it is different every morning.' : 'You met every one of them. The next time they will sit still for you a little longer.';
    fin = el('section.finale', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Every animal photographed' }, el('.fin-in', {}, el('.story', {}, el('h1', {}, species.length === 12 ? 'All twelve' : 'Every one'), el('p.hand', {}, `Webale nnyo. ${line}`, el('span', {}, 'Nakato')),
      el('figure', {}, big, cap), el('p.sum', {}, [[total, `of ${got.length * 5} stars`], [avg.toFixed(1), 'average'], [game.shots, 'pictures taken']].map(([a, b]) => el('span', {}, el('b', {}, `${a}`), b))), tools), sheet));
    fin.close = close; root.append(fin); if (best) show(best); else tools.append(el('button.paint', { type: 'button', onclick: close }, 'Back on the water')); tools.firstChild.focus({ preventScroll: true });
  }
  async function sheetImage(list, best) { // one JPEG with all the pictures, for "Save contact sheet"
    const W = 1800, m = 40, cw = (W - m * 5) / 4, ch = cw / 1.5, H = 170 + 3 * (ch + 74) + m, c = el('canvas', { width: W, height: H }), g = c.getContext('2d');
    g.fillStyle = '#0d1512'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffc62e'; g.font = '72px Lemon, serif'; g.fillText('Mabamba', m, 112); g.fillStyle = '#e8f0ea'; g.font = '30px Kalam, cursive'; g.textAlign = 'right'; g.fillText('A photo safari by canoe', W - m, 108); g.textAlign = 'left';
    for (let i = 0; i < list.length; i++) { const [s, p] = list[i], im = new Image(); im.src = p.url; await im.decode(); const x = m + (i % 4) * (cw + m), y = 160 + Math.floor(i / 4) * (ch + 74); g.drawImage(im, x, y, cw, ch); g.fillStyle = '#e8f0ea'; g.font = '26px "Atkinson Hyperlegible Next", sans-serif'; g.fillText(s.name, x, y + ch + 38); if (s === best) { g.strokeStyle = '#e0324a'; g.lineWidth = 7; g.beginPath(); g.ellipse(x + cw / 2, y + ch / 2, cw * .53, ch * .56, -.04, .3, 6.4); g.stroke(); } }
    return c.toDataURL('image/jpeg', .9);
  }

  // ==== new day ====
  let dayTimer = 0;
  function newDay(n) { dayCard.hidden = false; dayCard.replaceChildren(el('i.sunrise'), el('h2', {}, `Day ${n}`), el('p', {}, 'First light over the papyrus')); flash(dayCard, 'on'); clearTimeout(dayTimer); dayTimer = setTimeout(() => { dayCard.hidden = true; }, 5200); }

  // ==== place names ====
  let placeTimer = 0;
  function place(name) { placeName.textContent = name || ''; flash(placeName, 'arrive'); clearTimeout(placeTimer); placeTimer = setTimeout(() => placeName.classList.remove('arrive'), 5200); }

  // ==== mode and keyboard ====
  let mode = 'boot';
  function setMode(m) {
    mode = m; root.dataset.mode = m; if (page === 'trips') page = 'animals'; hudBox.hidden = m !== 'play'; if (m !== 'title') title(false); if (m !== 'journal' && jr) journal(false); if (m !== 'play') { if (camUp) camera(false); dismiss(); if (talking) hush(); }
    if (m === 'finale') queue.length = 0; if (m === 'dev') { load(1); root.querySelector('.loading')?.remove(); } if (m === 'play') { drawMarks(); drawHints(); setTimeout(next, 500); }
  }
  function step(dir) { // arrow keys: jump to the nearest control in that direction
    const box = fin || jr?.box || titleBox; if (!box) return; const now = document.activeElement, all = [...box.querySelectorAll('button:not(:disabled)')].filter(b => b.offsetParent !== null || b.getClientRects().length); if (!all.includes(now)) return all[0]?.focus();
    const a = now.getBoundingClientRect(), ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2, h = dir === 'ArrowLeft' || dir === 'ArrowRight', sgn = dir === 'ArrowRight' || dir === 'ArrowDown' ? 1 : -1; let best = null, bd = 1e9;
    for (const b of all) { if (b === now) continue; const r = b.getBoundingClientRect(), dx = (r.left + r.right) / 2 - ax, dy = (r.top + r.bottom) / 2 - ay, along = (h ? dx : dy) * sgn, off = Math.abs(h ? dy : dx); if (along < 6) continue; const d = along + off * 2.6; if (d < bd) { bd = d; best = b; } }
    if (!best) return; best.focus(); best.onfocus?.(); best.scrollIntoView({ block: 'nearest' }); // onfocus by hand too: browsers skip it while the window itself lacks focus
  }
  addEventListener('keydown', e => { // capture phase, so the canoe never sees keys meant for the notebook
    if (!jr && !fin) return; if (e.timeStamp <= openedAt) return; // the very key press that opened it
    const k = e.key;
    if (jr && (k === 'Escape' || k === 'Tab' || k.toLowerCase() === 'j') && !e.repeat) { if (k === 'Escape' && narrow() && jr.body.classList.contains('one') && page === 'animals') jr.body.querySelector('.back').click(); else shut(); }
    else if (fin && k === 'Escape') fin.close(); else if (fin && k === 'Tab') { const all = [...fin.querySelectorAll('button:not(:disabled)')], i = all.indexOf(document.activeElement), n = (i + (e.shiftKey ? -1 : 1) + all.length) % all.length; all[n].focus(); }
    else if (k.startsWith('Arrow')) step(k); else if (k === 'Enter' || k === ' ' || k.startsWith('Page') || k === 'Home' || k === 'End' || e.ctrlKey || e.metaKey) { e.stopImmediatePropagation(); return; }
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  // the same surfaces, driven by a controller
  const place0 = () => fin || jr?.box || titleBox;
  const waiting = () => place0() === titleBox && goBtn?.disabled; // Start was pressed: do not wander off to New game
  function press() { const box = place0(), b = document.activeElement; if (!box) return; if (box.contains(b) && b.tagName === 'BUTTON') { if (!b.disabled) b.click(); const at = place0(); if (!at || at.contains(document.activeElement)) return; } if (!waiting()) step('ArrowDown'); }
  function tab(d) { if (!jr || jr.pages.length < 2) return; const i = jr.pages.findIndex(p => p[0] === page), n = (i + d + jr.pages.length) % jr.pages.length; jr.tabs.children[n].click(); jr.tabs.children[n].focus(); }
  function scroll(y) { const box = place0(); if (!box) return; const can = n => n.scrollHeight > n.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(n).overflowY); let n = page === 'animals' && jr?.box === box && !narrow() ? jr.body.querySelector('.detail') : document.activeElement; while (n && box.contains(n) && !can(n)) n = n.parentElement; if (!n || !box.contains(n)) n = [...box.querySelectorAll('.page:last-child,.pages,.page,.hull,.fin-in')].find(can) || (can(box) ? box : null); if (n) n.scrollTop += y; }
  addEventListener('pad-change', () => { hintKey = ''; hintBox.replaceChildren(); drawHints(); const list = titleBox?.querySelector('.controls'); if (list) list.replaceChildren(...KEYS().slice(0, fingers() ? 4 : 5).map(keyRow)); if (jr && page === 'help') jr.body.querySelector('.controls').replaceChildren(...KEYS().map(keyRow)); if (pad.on && place0() && !place0().contains(document.activeElement)) step('ArrowDown'); });
  addEventListener('resize', () => { if (jr && page === 'map') placeMap(); });
  touch.addEventListener?.('change', () => { hintKey = ''; hintBox.replaceChildren(); drawHints(); });

  function drop(id) { marks[id]?.remove(); delete marks[id]; if (sel === id) sel = null; drawMarks(); }
  return Object.assign(ui, { drop, loading: load, title, waking, mode: setMode, hud, camera, warm, shutter() { flash(blades, 'go'); }, photo(r) { if (r.isNew) lastNew = r.species.id; photo(r); }, miss, say, place, journal, newDay, finale, closeFinale: () => fin?.close(), renew, reading: () => !!jr, step, press, tab, scroll });
}

// ---- painted canoe side ----
// Turquoise planks, a yellow rail, a band of lozenges, sign lettering with a drop shade, then years of wear.
function paintHull(cv, host, h1) {
  const W = host.clientWidth, H = host.clientHeight, k = Math.min(1.75, devicePixelRatio || 1); if (!W || !H) return; cv.width = W * k; cv.height = H * k;
  const g = cv.getContext('2d'), r = rng(7), wide = W > 760, px = wide ? W * .985 : W * 1.12, rise = wide ? Math.min(96, H * .24) : 40; g.scale(k, k); g.lineJoin = 'round';
  const top = x => { const u = clamp(x / px); return 6 + rise * (1 - Math.pow(u, 3.2)) * (.8 + .2 * u) - rise * .2 * Math.pow(1 - u, 2); }; // the sheer line, rising to the bow
  const stem = y => px - Math.pow(clamp((y - 6) / H), .8) * Math.min(120, W * .1);
  const along = (off, x0 = -10, x1 = px) => { g.beginPath(); for (let x = x0; x <= x1; x += 12) g.lineTo(x, top(x) + off); g.lineTo(x1 + 6, top(x1) + off - 1); };
  g.save(); g.beginPath(); for (let x = -10; x <= px; x += 8) g.lineTo(x, top(x)); g.lineTo(px, 6); for (let y = 6; y <= H + 10; y += 10) g.lineTo(stem(y), y); g.lineTo(-10, H + 10); g.closePath(); g.clip();
  const body = g.createLinearGradient(0, 0, 0, H); body.addColorStop(0, '#1d8f8a'); body.addColorStop(.45, '#147370'); body.addColorStop(1, '#0b4a4a'); g.fillStyle = body; g.fillRect(0, 0, W, H);
  // brush marks along the planks
  for (let i = 0; i < W * H / 420; i++) { const x = r() * W, y = r() * H, l = 30 + r() * 170; g.strokeStyle = r() < .5 ? `rgba(190,240,225,${.02 + r() * .045})` : `rgba(4,30,32,${.03 + r() * .07})`; g.lineWidth = .6 + r() * 2.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (top(x + l) - top(x)) * .8); g.stroke(); }
  const rail = wide ? 13 : 10, band = wide ? 34 : 26;
  for (let y = rail + band + 64; y < H + rise; y += wide ? 92 : 104) { along(y); g.strokeStyle = 'rgba(3,26,28,.55)'; g.lineWidth = 2.4; g.stroke(); along(y + 2.6); g.strokeStyle = 'rgba(170,230,215,.16)'; g.lineWidth = 1.4; g.stroke(); }
  // rail and lozenge band
  along(rail / 2); g.strokeStyle = '#f4b91f'; g.lineWidth = rail; g.stroke(); along(1); g.strokeStyle = '#ffe08a'; g.lineWidth = 2; g.stroke();
  along(rail + band / 2 + 3); g.strokeStyle = '#10251b'; g.lineWidth = band; g.stroke(); along(rail + band + 6); g.strokeStyle = '#eef4e6'; g.lineWidth = 3.5; g.stroke();
  const lw = band * 1.5; for (let x = lw * .3, i = 0; x < px; x += lw, i++) { const y = top(x) + rail + band / 2 + 3, s = Math.atan2(top(x + 5) - top(x - 5), 10), b = band * .36, j = () => (r() - .5) * 1.6; g.save(); g.translate(x, y); g.rotate(s);
    g.fillStyle = i % 2 ? '#eef4e6' : '#ffc62e'; g.beginPath(); g.moveTo(-lw * .4 + j(), j()); g.lineTo(j(), -b + j()); g.lineTo(lw * .4 + j(), j()); g.lineTo(j(), b + j()); g.fill(); g.fillStyle = i % 2 ? '#147370' : '#c21f35'; g.beginPath(); g.ellipse(0, 0, b * .42, b * .36, 0, 0, 7); g.fill(); g.restore(); }
  // the name
  const box = h1.getBoundingClientRect(), hb = cv.getBoundingClientRect(), cs = getComputedStyle(h1), fs = parseFloat(cs.fontSize), sc = hb.width / W || 1, tx = (box.left - hb.left) / sc, ty = (box.top - hb.top) / sc + fs * .86; g.font = `${fs}px Lemon, "Arial Black", sans-serif`; g.textBaseline = 'alphabetic';
  let x = tx; [...'Mabamba'].forEach((c, i) => { const w = g.measureText(c).width; g.save(); g.translate(x, ty + [0, 1, -1.5, .5, 1, -1, 0][i] * fs * .012); g.rotate([-.006, .012, -.01, .006, -.008, .012, -.012][i]);
    for (let d = fs * .085; d > 0; d -= .8) { g.fillStyle = '#0a201c'; g.fillText(c, d, d); }
    const f = g.createLinearGradient(0, -fs * .8, 0, 0); f.addColorStop(0, '#ffd65a'); f.addColorStop(.55, '#ffc21f'); f.addColorStop(1, '#f0a512'); g.fillStyle = f; g.fillText(c, 0, 0); g.restore(); x += w - fs * .004; });
  // wear: paint rubbed through to old wood along the rail, the seams and the stem, and long scratches
  const chip = (cx, cy, s) => { const n = 7 + (r() * 4 | 0), ang = Math.atan2(top(cx + 5) - top(cx - 5), 10); g.save(); g.translate(cx, cy); g.rotate(ang); g.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.283, q = s * (.5 + r() * .7); g.lineTo(Math.cos(a) * q * 3.4, Math.sin(a) * q * .55); } g.closePath(); g.fillStyle = 'rgba(214,235,214,.5)'; g.translate(0, -.8); g.fill(); g.translate(0, .8); g.fillStyle = r() < .6 ? '#4a3c2c' : '#35302a'; g.fill(); g.restore(); };
  for (let i = 0; i < W / 9; i++) { const cx = r() * px; chip(cx, top(cx) + (r() * r()) * 14, 1 + r() * 3.4); }
  for (let y = rail + band + 64; y < H + rise; y += wide ? 92 : 104) for (let i = 0; i < W / 26; i++) { const cx = r() * px; if (noise2(cx * .012, y) < .45) continue; chip(cx, top(cx) + y + (r() - .5) * 7, .8 + r() * 3); }
  for (let i = 0; i < 26; i++) { const y = 6 + r() * H; chip(stem(y) - r() * r() * 20, y, .8 + r() * 2.2); }
  for (let i = 0; i < W * H / 9000; i++) chip(r() * W, r() * H, .4 + r() * r() * 1.5);
  g.strokeStyle = 'rgba(220,240,225,.13)'; g.lineWidth = .8; for (let i = 0; i < W / 40; i++) { const a = r() * W, b = r() * H, l = 20 + r() * 90; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + l * .5, b + (r() - .5) * 10, a + l, b + (r() - .5) * 14); g.stroke(); }
  // light from above, damp below
  const lit = g.createLinearGradient(0, H * .62, 0, H); lit.addColorStop(0, 'rgba(6,24,20,0)'); lit.addColorStop(1, 'rgba(6,24,20,.72)'); g.fillStyle = lit; g.fillRect(0, 0, W, H); g.restore();
}

// ---- hand-drawn map ----
function drawMap(layout, M, w, h, k) {
  const cv = document.createElement('canvas'); cv.width = w * k; cv.height = h * k; const g = cv.getContext('2d'), W = cv.width, H = cv.height, im = g.createImageData(W, H), d = im.data, s = W / (M.x1 - M.x0), r = rng(5);
  const WASH = { papyrus: [176, 200, 146], meadow: [207, 219, 140], mud: [205, 184, 146], clearing: [190, 214, 178], landing: [215, 207, 160], forest: [116, 156, 112] }, INK = [16, 37, 27];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = M.x0 + i / s, z = M.z0 + j / s, q = layout.shore(x, z), n = noise2(x * .05 + 3, z * .05), f = noise2(i * .35 / k, j * .35 / k), o = (j * W + i) * 4;
    let c, a; // colour and strength of the wash
    if (q < 0) { const e = smooth(-6, 0, q); c = [118, 190, 190]; a = .42 + e * .5 + (n - .5) * .3; }
    else { c = WASH[q < 14 || n > .4 ? layout.zoneAt(x, z) : 'papyrus']; const e = 1 - smooth(0, 5, q); a = .62 + (n - .5) * .75 + e * .25 - smooth(18, 48, q) * .55; }
    const rim = Math.min(x - M.x0, M.x1 - x, z - M.z0, M.z1 - z) + (noise2(x * .11, z * .11) - .5) * 16; a *= smooth(2, 13, rim); a = clamp(a + (f - .5) * .1);
    // ink: the shoreline, and two fainter lines following it in the water
    const wob = (noise2(x * .35, z * .35) - .5) * .7, line = Math.max(1 - smooth(.35, .95 + 1.1 / s, Math.abs(q + wob * .5)), q < 0 ? (1 - smooth(.1, .3 + .9 / s, Math.abs(q + 2.6 + wob))) * .34 : 0, q < 0 ? (1 - smooth(.1, .3 + .9 / s, Math.abs(q + 5.8 + wob * 2))) * .18 : 0) * smooth(2, 13, rim) * (.62 + n * .5);
    const ink = clamp(line), A = a + ink - a * ink; if (A > .004) { for (let b = 0; b < 3; b++) d[o + b] = (c[b] * a * (1 - ink) + INK[b] * ink) / A; d[o + 3] = A * 255; } // clear where the page shows
  }
  g.putImageData(im, 0, 0); g.scale(k, k); const sc = w / (M.x1 - M.x0), X = x => (x - M.x0) * sc, Z = z => (z - M.z0) * sc; g.lineCap = 'round';
  // little pen marks for what grows there
  const step = 11 / sc; for (let z = M.z0 + 12; z < M.z1 - 8; z += step) for (let x = M.x0 + 12; x < M.x1 - 10; x += step) {
    const px = x + (r() - .5) * step * .8, pz = z + (r() - .5) * step * .8, q = layout.shore(px, pz); if (q < 3 || q > 46) continue; const kind = layout.zoneAt(px, pz), a = X(px), b = Z(pz), fade = 1 - smooth(20, 46, q); g.strokeStyle = `rgba(24,56,38,${.62 * fade})`; g.lineWidth = .9; g.beginPath();
    if (kind === 'papyrus') { if (r() < .35) continue; g.moveTo(a, b + 5); g.lineTo(a, b - 1); for (let i = -2; i <= 2; i++) { g.moveTo(a, b - 1); g.lineTo(a + i * 1.7, b - 5 + Math.abs(i) * 1.2); } }
    else if (kind === 'forest') { g.fillStyle = 'rgba(44,88,56,.55)'; g.moveTo(a + 5, b); for (let i = 1; i <= 8; i++) g.lineTo(a + Math.cos(i * .785) * (4 + r() * 1.8), b + Math.sin(i * .785) * (3.6 + r() * 1.6)); g.fill(); }
    else if (kind === 'mud') { for (let i = 0; i < 3; i++) { const u = a + (r() - .5) * 9, v = b + (r() - .5) * 9; g.moveTo(u, v); g.lineTo(u + .6, v); } }
    else { g.moveTo(a - 3, b); g.lineTo(a - 4, b - 4); g.moveTo(a, b); g.lineTo(a, b - 5); g.moveTo(a + 3, b); g.lineTo(a + 4, b - 4); }
    g.stroke();
  }
  // names, nudged off the water where there is room
  const SHIFT = { 'Mabamba landing': [46, 2], 'Lily lagoon': [-52, 30], 'The crossroads': [30, 17], 'Hippo pool': [2, 42], 'Crocodile bend': [10, -22], 'Sitatunga reach': [-34, -28], 'Fig island': [0, 46], 'Otter creek': [10, -28], 'The narrows': [44, 6], 'Shoebill clearing': [46, -22], 'The maze': [46, -20] };
  const size = clamp(w / 27, 13, 18); g.font = `700 ${size}px Kalam, cursive`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const p of layout.PLACES) { const o = SHIFT[p.name] || [0, 0], tw = g.measureText(p.name).width / 2 + 6, a = clamp(X(p.x + o[0]), tw, w - tw), b = Z(p.z + o[1]); g.strokeStyle = 'rgba(236,243,236,.88)'; g.lineWidth = 5; g.strokeText(p.name, a, b); g.fillStyle = '#10251b'; g.fillText(p.name, a, b); }
  // north arrow and scale
  const nx = w - 34, ny = h - 66; g.strokeStyle = g.fillStyle = '#10251b'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(nx, ny + 26); g.lineTo(nx, ny - 8); g.stroke(); g.beginPath(); g.moveTo(nx, ny - 18); g.lineTo(nx + 6, ny - 3); g.lineTo(nx, ny - 7); g.lineTo(nx - 6, ny - 3); g.fill(); g.fillText('N', nx, ny - 28);
  const L = 100 * sc; g.beginPath(); g.moveTo(20, h - 26); g.lineTo(20 + L, h - 26); g.moveTo(20, h - 31); g.lineTo(20, h - 21); g.moveTo(20 + L, h - 31); g.lineTo(20 + L, h - 21); g.stroke(); g.font = `400 ${Math.max(13, size - 2)}px Kalam, cursive`; g.fillText('100 metres', 20 + L / 2, h - 40);
  return cv;
}
