// Game controllers and the remote of a television. In a browser they are read through the Gamepad API,
// in the small Android app through the app itself, which also knows the remote.
// Buttons are numbered as in the standard gamepad: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 10 and 11 the sticks, 12 to 15 the d-pad. 16 is OK on a remote.
const app = window.MabambaApp, native = !!app?.pad, tv = (() => { try { return !!app?.tv?.(); } catch { return false; } })();
const XBOX = { a: 'A', b: 'B', x: 'X', y: 'Y', l1: 'LB', r1: 'RB', l2: 'LT', r2: 'RT', view: 'View', menu: 'Menu' };
const PLAY = { a: 'Cross', b: 'Circle', x: 'Square', y: 'Triangle', l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', view: 'Create', menu: 'Options' };

// on: the player is using a controller or a remote right now, so the texts name its buttons
export const pad = { on: false, tv, remote: false, name: XBOX };
const said = () => dispatchEvent(new Event('pad-change'));
function using(on, remote = false, id = '') {
  const name = /sony|dualsense|dualshock|playstation|wireless controller|054c/i.test(id) && !/xbox/i.test(id) ? PLAY : XBOX;
  if (pad.on === on && (!on || pad.remote === remote && pad.name === name)) return;
  pad.on = on; if (on) { pad.remote = remote; pad.name = name; } document.documentElement.classList.toggle('pad', on); said();
}
if (tv) { document.documentElement.classList.add('tv'); let id = ''; try { id = app.padName(); } catch {} using(true, !id, id); }

// What the texts say. Every row is [keys, what they do]; the first five also stand on the title screen.
export function padKeys() {
  const n = pad.name; return pad.remote
    ? [[['Arrows'], 'Paddle and steer'], [['OK'], 'Raise the camera, then take the picture'], [['Hold OK'], 'Open the notebook. With the camera up: zoom'], [['Back'], 'Lower the camera, close the notebook']]
    : [[['Left stick'], 'Paddle and steer'], [['Right stick'], 'Look around'], [[n.a], 'Raise the camera, then take the picture'], [[n.l1, n.r1], 'Zoom the lens'], [[n.b], 'Lower the camera'],
      [[n.l2], 'Hold to raise the camera'], [[n.r2], 'Paddle hard. Fast, but loud'], [[n.x], 'Ask Nakato for a hint'], [[n.y], 'Open the notebook'], [[n.view], 'Rest and let time pass'], [['Press right stick'], 'Look straight ahead']];
}

const { abs, hypot, min, max } = Math, sign = Math.sign;
// a stick as a direction and a strength: nothing near the middle, fine near it, everything at the rim
function round(x, y, dead, power) { const l = hypot(x, y); if (l < dead) return [0, 0]; const k = min(1, (l - dead) / (.95 - dead)) ** power / l; return [x * k, y * k]; }

// The player picks up the mouse, the keyboard or the screen again. Listening starts here, before the notebook does, which keeps its keys to itself.
const away = e => { if (e.isTrusted && pad.on && !(tv && e.type === 'keydown' && e.key.length > 1)) using(false); }; // on a television only a letter means a keyboard: a remote has many other keys
addEventListener('keydown', away, true); addEventListener('pointerdown', away, true); addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && hypot(e.movementX, e.movementY) > 6) away(e); }, true);

export function createPad({ game, back }) {
  const now = { axes: [0, 0, 0, 0], lt: 0, rt: 0, held: 0 }; let before = 0, last = performance.now(), byTrigger = false, going = 0, goT = 0, okT = null, idle = null, marked = null, was = '';
  // returns the buttons that went down since the last look
  function read() {
    if (native) {
      const v = app.pad().split(',').map(Number), kind = v[8]; // axes x4, triggers x2, held, pressed since last time, 1 remote or 2 controller if something was touched
      now.axes = v.slice(0, 4); now.lt = v[4]; now.rt = v[5]; now.held = v[6]; if (kind) using(true, kind === 1, kind === 2 ? app.padName() : ''); return v[7];
    }
    let g = null; try { for (const p of navigator.getGamepads?.() || []) if (p?.connected && p.buttons.length > 3 && (!g || p.timestamp > g.timestamp)) g = p; } catch {}
    now.axes = [0, 0, 0, 0]; now.lt = now.rt = 0; now.held = 0; if (!g) { before = 0; idle = null; return 0; }
    for (let i = 0; i < min(16, g.buttons.length); i++) if (g.buttons[i].pressed || g.buttons[i].value > .5) now.held |= 1 << i;
    now.axes = [0, 1, 2, 3].map(i => g.axes[i] || 0); now.lt = g.buttons[6]?.value || 0; now.rt = g.buttons[7]?.value || 0;
    if (idle !== g.id) { idle = g.id; before = now.held; } // held while it was plugged in: not a press
    const down = now.held & ~before; before = now.held; if (down || now.axes.some(a => abs(a) > .4)) using(true, false, g.id); return down;
  }
  function direction() {
    const h = now.held, [x, y] = now.axes; if (h & 0xf000) return h & 4096 ? 'ArrowUp' : h & 8192 ? 'ArrowDown' : h & 16384 ? 'ArrowLeft' : 'ArrowRight';
    if (max(abs(x), abs(y)) < .55) return ''; return abs(x) > abs(y) ? x > 0 ? 'ArrowRight' : 'ArrowLeft' : y > 0 ? 'ArrowDown' : 'ArrowUp';
  }
  function menus(down, dt) {
    const ui = game.ui, dir = direction() || (down & 0xf000 ? ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'][31 - Math.clz32(down & 0xf000) - 12] : '');
    if (dir !== going) { going = dir; goT = .42; if (dir) ui.step(dir); } else if (dir && (goT -= dt) < 0) { goT = .13; ui.step(dir); }
    if (down & (1 | 1 << 16)) return ui.press();
    if (down & 2 || (game.mode === 'journal' && down & (8 | 512))) return back();
    if (down & 16) ui.tab(-1); if (down & 32) ui.tab(1);
    const [, y] = round(now.axes[2], now.axes[3], .2, 1.4); if (y) ui.scroll(y * 1100 * dt);
  }
  function canoe(down, dt) {
    const p = game.player, h = now.held, up = p.raised, n = game.photo?.subject ? .6 : 1; // the view turns slower with an animal in the picture
    let [x, y] = round(now.axes[0], now.axes[1], .18, 1.25), [ax, ay] = round(now.axes[2], now.axes[3], .13, 1.8);
    const dx = (h & 32768 ? 1 : 0) - (h & 16384 ? 1 : 0), dy = (h & 8192 ? 1 : 0) - (h & 4096 ? 1 : 0);
    if (dx || dy) { if (up) { goT = min(1, goT + dt * 1.2); const s = .1 + .45 * goT; ax += dx * s; ay += dy * s; } else { x = dx; y = dy; } } else goT = 0; // the d-pad paddles, and aims the raised camera
    p.stick(x, -y, !up && now.rt > .5); if (ax || ay) p.lookBy(ax * 960 * n * dt, ay * 700 * n * dt);
    const z = (h & 32 ? 1 : 0) - (h & 16 ? 1 : 0); if (up && z) p.zoomBy(-z * dt * 1.25);
    // the left trigger holds the camera up, A leaves it up
    if (now.lt > .45 && !byTrigger && !up) { byTrigger = true; p.raise(true); } else if (byTrigger && now.lt < .25) { byTrigger = false; p.raise(false); }
    if (down & 1) up ? p.onShutter() : p.raise(true); else if (down & 128 && up) p.onShutter();
    if (down & 2 && up) p.raise(false); if (down & 2048) p.centre();
    if (down & 4) p.onHint(); if (down & 256) p.onRest();
    // OK on a remote: a short press for the camera, a long one for the notebook or the zoom
    if (down & 65536) okT = 0;
    if (okT !== null && h & 65536) { okT += dt; if (okT > .45) { if (up) p.zoomBy(-dt * .8); else { okT = null; return p.onJournal(); } } }
    else if (okT !== null) { const short = okT <= .45; okT = null; if (short) up ? p.onShutter() : p.raise(true); }
    if (down & (8 | 512)) p.onJournal();
  }
  function look() {
    requestAnimationFrame(look); const t = performance.now(), dt = min(.1, (t - last) / 1000); last = t;
    let down; try { down = read(); } catch { return; }
    const at = pad.on ? document.activeElement : null; if (at !== marked) { marked?.classList.remove('at'); marked = at; at?.classList.add('at'); } // not :focus, which needs the window itself to have the focus
    const fail = document.getElementById('fail'); if (!fail.hidden) { if (down & (1 | 1 << 16)) fail.querySelector('button').click(); return; }
    if (game.mode !== was) { was = game.mode; going = direction(); goT = was === 'play' ? 0 : 1e9; } // a stick still held from before is not a step in the menu
    if (!pad.on && byTrigger && now.lt < .25) { byTrigger = false; game.player?.raise(false); }
    if (!pad.on || !game.ui || !game.player) return;
    if (game.mode === 'play') canoe(down, dt); else { byTrigger = false; okT = null; menus(down, dt); }
  }
  requestAnimationFrame(look);
}
