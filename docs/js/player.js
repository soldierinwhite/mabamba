// You: canoe physics, stroke animation, looking around, the raised camera, and all input (mouse, keyboard, touch).
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, angleDelta } from './shared.js';
import { pad } from './pad.js';
import { buildCanoe, beam, HALF, EYE_Z, EYE_Y } from './canoe.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { sin, cos, abs, hypot, PI } = Math;
const FOV = 62, FOV_RAISE = 30, FOV_MAX = 42, FOV_MIN = 4.5;      // degrees
const CRUISE = 2.4, HARD = 3.6, BACK = 1.3, NUDGE = .8;           // m/s
const DRAG = .5, PULL = .42;                                      // 1/s; fraction of the stroke cycle with the blade in the water
const YAW_MAX = 150 * PI / 180, PITCH = [-50 * PI / 180, 65 * PI / 180];

// Stroke keys on the right-hand side: [phase, grip xyz, blade-end xyz] relative to the eye's z, y above the water. Mirrored for the left.
const KEYS = [
  [0,    .16, .93, -.44,   .58, -.40, -1.12],  // catch
  [.21,  .25, .92, -.48,   .70, -.52, -.52],   // pull
  [.42,  .22, .84, -.48,   .78, -.36,  .06],   // exit
  [.58,  .08, .76, -.42,  1.20,  .08, -.34],   // swing out, feathered
  [.72,  .05, .80, -.40,  1.12,  .30, -1.00],  // the dripping blade comes forward through the edge of the picture
  [.86,  .07, .88, -.42,   .86,  .30, -1.42],  // reach
];
const REST = [-.17, .65, -.22, .62, .40, -1.55];                  // shaft lying over the right rail beside the foredeck, blade dripping

// The nearest place where the whole canoe floats free. A saved position may be on land, inside a log, or not a number at all.
function openWater(layout, x, z, heading) {
  if (!isFinite(x) || !isFinite(z) || x == null || z == null || hypot(x, z) > layout.WORLD * 1.5) ({ x, z } = layout.START); if (!isFinite(heading)) heading = 0;
  const free = (x, z, h) => { for (let d = -HALF; d <= HALF; d += HALF / 4) { const px = x - sin(h) * d, pz = z - cos(h) * d; if (layout.shore(px, pz) > (abs(d) < 1 ? -.9 : -.35)) return false; for (const o of layout.OBSTACLES) if (hypot(px - o.x, pz - o.z) < o.r + .7) return false; } return true; };
  for (let r = 0; r < 90; r += .8) for (let i = 0, n = r ? Math.ceil(r * 5) : 1; i < n; i++) { const a = i / n * 2 * PI, px = x + sin(a) * r, pz = z + cos(a) * r; if (layout.shore(px, pz) > -.9) continue;
    for (const dh of [0, .4, -.4, .8, -.8, 1.2, -1.2, PI / 2]) if (free(px, pz, heading + dh)) return { x: px, z: pz, heading: heading + dh }; }
  return { x: layout.START.x, z: layout.START.z, heading: layout.START.heading };
}

export function createPlayer({ scene, camera, canvas, layout, view, sound, start }) {
  const model = buildCanoe(), g = model.group; g.rotation.order = 'YXZ'; scene.add(g);
  const home = openWater(layout, start.x, start.z, start.heading), pos = V(home.x, 0, home.z), P = { pos, heading: home.heading, look: home.heading, speed: 0, noise: 0, raised: false, model,
    onShutter() {}, onRaise() {}, onJournal() {}, onRest() {}, onHint() {} };
  let enabled = false, vx = 0, vz = 0, spin = 0, t = 0;

  // ================= input =================
  const keys = new Set(), touch = { x: 0, y: 0, on: false };
  let lookYaw = 0, lookPitch = -.075, wantYaw = 0, wantPitch = -.075, zoom = Math.log(FOV), zoomTo = Math.log(FOV_RAISE), denied = false, tries = 0, locked = false, holdRaise = false, pointerIn = false;
  const cur = { x: 0, y: 0, type: 'mouse' }, coarse = matchMedia('(pointer: coarse)').matches;
  const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyC', 'KeyF', 'Enter', 'NumpadEnter', 'KeyJ', 'Tab', 'KeyR', 'KeyH', 'KeyQ', 'KeyE', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'Escape']);
  const isUI = e => !!e.target?.closest?.('button,a,input,select,textarea,summary,dialog,[role=button],[role=slider],.pl-pad,.pl-zoom');

  function raise(up) {
    if (up === P.raised || (up && !enabled)) return;
    P.raised = up; if (up) zoomTo = Math.log(FOV_RAISE); touchUI?.sync(); P.onRaise(up);
  }
  const zoomBy = k => { zoomTo = clamp(zoomTo + k, Math.log(FOV_MIN), Math.log(FOV_MAX)); touchUI?.sync(); };
  function lookBy(dx, dy) { // pixels
    const k = .0023 * Math.min(1, Math.tan(camera.fov * PI / 360) / Math.tan(FOV * PI / 360));
    wantYaw = clamp(wantYaw - dx * k, -YAW_MAX, YAW_MAX); wantPitch = clamp(wantPitch - dy * k, PITCH[0], PITCH[1]);
  }
  const stick = { x: 0, y: 0, hard: false };
  function grab() { // ask for pointer lock; a sandboxed page may refuse, then dragging and the screen edges turn the view
    if (pad.on || coarse || locked || cur.type === 'touch' || (denied && tries > 4)) return; tries++;
    const no = () => { denied = true; };
    try { if (!canvas.requestPointerLock) return no(); const p = canvas.requestPointerLock(); p?.catch?.(no); } catch { no(); }
  }
  function release() { keys.clear(); stick.x = stick.y = 0; stick.hard = false; touch.x = touch.y = 0; touch.on = false; drag = null; if (holdRaise) { holdRaise = false; raise(false); } pinch.clear(); touchUI?.reset(); }
  document.addEventListener('pointerlockerror', () => { denied = true; });
  document.addEventListener('pointerlockchange', () => {
    const was = locked; locked = document.pointerLockElement === canvas; if (locked) { denied = false; tries = 0; }
    if (was && !locked && enabled) { release(); raise(false); }     // Esc
  });
  const on = (n, f, o) => addEventListener(n, f, o);
  on('keydown', e => {
    if (!enabled || e.ctrlKey || e.metaKey || e.altKey || !GAME_KEYS.has(e.code)) return; e.preventDefault(); if (e.repeat) return; keys.add(e.code);
    switch (e.code) {
      case 'Space': case 'KeyC': case 'KeyF': raise(!P.raised); break;
      case 'Enter': case 'NumpadEnter': if (P.raised) P.onShutter(); break;
      case 'KeyJ': case 'Tab': P.onJournal(); break;
      case 'KeyR': P.onRest(); break;
      case 'KeyH': P.onHint(); break;
      case 'Escape': raise(false); break;
    }
  });
  on('keyup', e => keys.delete(e.code));
  on('blur', release); document.addEventListener('visibilitychange', () => document.hidden && release());
  on('contextmenu', e => { if (enabled && !isUI(e)) e.preventDefault(); });
  on('wheel', e => { // a mouse wheel comes in notches of about 100, a trackpad in many small steps, a pinch as tiny steps with ctrl
    if (!enabled) return; e.preventDefault(); if (!P.raised) return; const d = e.deltaY * (e.deltaMode ? 33 : 1);
    zoomBy(e.ctrlKey && abs(d) < 50 ? clamp(d, -25, 25) * .012 : clamp(d, -120, 120) * (abs(d) < 50 ? .0011 : .0016)); }, { passive: false });

  let drag = null; const pinch = new Map(); let pinchD = 0;
  const down = e => {
    cur.type = e.pointerType; cur.x = e.clientX; cur.y = e.clientY; if (e.pointerType === 'touch') touchUI ??= makeTouchUI();
    if (!enabled || isUI(e)) return;
    if (e.pointerType === 'touch') { pinch.set(e.pointerId, [e.clientX, e.clientY]); pinchD = 0; if (pinch.size === 1) drag = { id: e.pointerId, moved: 0, t }; return; }
    if (e.button === 2) { holdRaise = true; raise(true); grab(); }
    else if (e.button === 0) { if (P.raised && (locked || holdRaise)) P.onShutter(); else { if (!P.raised) grab(); drag = { id: e.pointerId, moved: 0, t }; } }
  };
  on('pointerdown', down);
  on('pointermove', e => {
    cur.type = e.pointerType; const fresh = !pointerIn && e.pointerType !== 'touch'; pointerIn = true; // the first move after coming back into the window is a jump, not a gesture
    if (e.pointerType !== 'touch' && e.button >= 0) (e.buttons & [1, 4, 2][e.button] ? down : up)(e); // a second mouse button arrives as a move, not as a press
    if (!enabled || fresh) { cur.x = e.clientX; cur.y = e.clientY; return; }
    if (e.pointerType === 'touch') { const p = pinch.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
      if (pinch.size === 1) lookBy(dx * 1.9, dy * 1.9);
      else if (pinch.size === 2) { const [a, b] = [...pinch.values()], d = hypot(a[0] - b[0], a[1] - b[1]); if (pinchD && P.raised) zoomBy(-Math.log(d / pinchD) * 1.3); pinchD = d; } return; }
    const dx = locked ? e.movementX || 0 : e.clientX - cur.x, dy = locked ? e.movementY || 0 : e.clientY - cur.y; cur.x = e.clientX; cur.y = e.clientY;
    if (locked) { if (abs(dx) < 400 && abs(dy) < 400) lookBy(dx, dy); }                     // some browsers send one huge jump
    else if (drag || holdRaise || !isUI(e)) { if (drag) drag.moved += abs(dx) + abs(dy); lookBy(dx * 1.25, dy * 1.25); }   // a free cursor turns the view too, no button needed
  });
  const up = e => {
    if (e.pointerType === 'touch') { pinch.delete(e.pointerId); pinchD = 0; if (drag?.id === e.pointerId) drag = null; return; }
    if (e.button === 2) { if (holdRaise) { holdRaise = false; raise(false); } }
    else if (e.button === 0 && drag) { const click = drag.moved < 14 && t - drag.t < .5; drag = null; if (click && enabled && P.raised && e.type === 'pointerup') { P.onShutter(); } }
  };
  on('pointerup', up); on('pointercancel', up);
  document.documentElement.addEventListener('pointerleave', () => { pointerIn = false; });

  // ================= touch controls =================
  let touchUI = null;
  function makeTouchUI() {
    const root = document.getElementById('ui'); if (!root) return null;
    const st = document.createElement('style'); st.textContent = `
.pl-touch{position:absolute;inset:0;pointer-events:none;z-index:4;font:500 13px/1 system-ui,sans-serif;color:#f6ecd6;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;transition:opacity .25s}
#ui .pl-touch[hidden]{display:none}
.pl-touch button,.pl-pad,.pl-zoom{pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent;box-sizing:border-box}
#ui .pl-touch button{position:absolute;display:grid;place-items:center;margin:0;padding:0;border-radius:50%;border:1px solid rgba(246,236,214,.42);background:rgba(22,24,17,.42);color:inherit;box-shadow:0 2px 14px rgba(0,0,0,.22);transition:transform .12s,background .2s}
#ui .pl-touch button:active{transform:scale(.93);background:rgba(246,236,214,.24)}
.pl-touch svg{width:46%;height:46%;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.pl-pad{position:absolute;left:calc(22px + env(safe-area-inset-left));bottom:calc(24px + env(safe-area-inset-bottom));width:132px;height:132px;border-radius:50%;border:1px solid rgba(246,236,214,.34);background:radial-gradient(circle,rgba(22,24,17,.18) 40%,rgba(22,24,17,.44))}
.pl-pad::before{content:"";position:absolute;inset:12px;border-radius:50%;background:conic-gradient(from -8deg,rgba(246,236,214,.75) 0 16deg,transparent 16deg 82deg,rgba(246,236,214,.5) 82deg 98deg,transparent 98deg 172deg,rgba(246,236,214,.5) 172deg 188deg,transparent 188deg 262deg,rgba(246,236,214,.5) 262deg 278deg,transparent 278deg);-webkit-mask:radial-gradient(circle,transparent 48px,#000 49px 51px,transparent 52px);mask:radial-gradient(circle,transparent 48px,#000 49px 51px,transparent 52px)}
.pl-nub{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px;border-radius:50%;background:rgba(246,236,214,.30);border:1px solid rgba(246,236,214,.7);will-change:transform}
#ui .pl-touch .pl-cam{right:calc(22px + env(safe-area-inset-right));bottom:calc(30px + env(safe-area-inset-bottom));width:68px;height:68px}
#ui .pl-touch .pl-shot{right:calc(22px + env(safe-area-inset-right));bottom:calc(30px + env(safe-area-inset-bottom));width:82px;height:82px}
.pl-touch .pl-shot::after{content:"";width:60px;height:60px;border-radius:50%;background:#f6ecd6}
#ui .pl-touch .pl-low{right:calc(122px + env(safe-area-inset-right));bottom:calc(30px + env(safe-area-inset-bottom));width:52px;height:52px}
#ui .pl-touch .pl-book{right:calc(104px + env(safe-area-inset-right));bottom:calc(30px + env(safe-area-inset-bottom));width:52px;height:52px}
#ui .pl-touch .pl-ask{right:calc(30px + env(safe-area-inset-right));bottom:calc(116px + env(safe-area-inset-bottom));width:52px;height:52px}
#ui .pl-touch .pl-rest{right:calc(104px + env(safe-area-inset-right));bottom:calc(98px + env(safe-area-inset-bottom));width:52px;height:52px}
.pl-zoom{position:absolute;right:calc(38px + env(safe-area-inset-right));bottom:calc(134px + env(safe-area-inset-bottom));width:50px;height:min(150px,34vh)}
.pl-zoom::before{content:"";position:absolute;left:24px;top:8px;bottom:8px;width:2px;border-radius:2px;background:rgba(246,236,214,.5)}
.pl-zoom i{position:absolute;left:50%;width:30px;height:30px;margin:-15px;border-radius:50%;background:rgba(22,24,17,.62);border:1.5px solid #f6ecd6}
@media (max-height:430px) and (orientation:landscape){#ui .pl-touch .pl-low{right:calc(38px + env(safe-area-inset-right));bottom:auto;top:calc(18px + env(safe-area-inset-top))}}
#ui .pl-touch:not(.up) .pl-up,#ui .pl-touch.up .pl-down{display:none}`; document.head.append(st);
    const el = document.createElement('div'); el.className = 'pl-touch'; el.innerHTML = `
<div class="pl-pad" role="slider" aria-label="Paddle and steer" aria-valuenow="0"><div class="pl-nub"></div></div>
<button class="pl-cam pl-down" aria-label="Raise the camera"><svg viewBox="0 0 24 24"><path d="M3 8.5A1.5 1.5 0 0 1 4.500 7H7l1.500-2.500h7L17 7h2.500A1.500 1.500 0 0 1 21 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500z"/><circle cx="12" cy="12.700" r="3.600"/></svg></button>
<button class="pl-book pl-down" aria-label="Open the notebook"><svg viewBox="0 0 24 24"><path d="M6 3.500h12v17H6zM9 3.500v17M12 8h3.500M12 11.500h3.500"/><path d="M4.500 7H7M4.500 12H7M4.500 17H7"/></svg></button>
<button class="pl-ask pl-down" aria-label="Ask Nakato for a hint"><svg viewBox="0 0 24 24"><path d="M4 5h16v11h-8l-4.500 3.500V16H4z"/><path d="M10 8.700a2 2 0 1 1 2.900 1.800c-.6.300-.9.700-.9 1.300M12 13.900v.1"/></svg></button>
<button class="pl-rest pl-down" aria-label="Rest and let time pass"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/></svg></button>
<button class="pl-shot pl-up" aria-label="Take the photograph"></button>
<button class="pl-low pl-up" aria-label="Lower the camera"><svg viewBox="0 0 24 24"><path d="M6 9.500l6 6 6-6"/></svg></button>
<div class="pl-zoom pl-up" role="slider" aria-label="Zoom" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>`; root.append(el);
    const $ = s => el.querySelector(s), pad = $('.pl-pad'), nub = $('.pl-nub'), zm = $('.pl-zoom'), knob = $('.pl-zoom i'); el.querySelectorAll('button').forEach(b => b.tabIndex = -1);
    const tap = (s, f) => $(s).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); cur.type = e.pointerType; if (enabled) f(); });
    tap('.pl-cam', () => raise(true)); tap('.pl-low', () => raise(false)); tap('.pl-shot', () => P.onShutter()); tap('.pl-book', () => P.onJournal()); tap('.pl-ask', () => P.onHint()); tap('.pl-rest', () => P.onRest());
    const follow = (n, move, end) => { let id = null; n.addEventListener('pointerdown', e => { id = e.pointerId; try { n.setPointerCapture(id); } catch {} e.preventDefault(); move(e); });
      n.addEventListener('pointermove', e => e.pointerId === id && move(e)); for (const x of ['pointerup', 'pointercancel']) n.addEventListener(x, e => { if (e.pointerId === id) { id = null; end?.(); } }); };
    const home = () => { touch.x = touch.y = 0; touch.on = false; nub.style.transform = ''; };
    follow(pad, e => { if (!enabled) return; const r = pad.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46; const l = hypot(x, y); if (l > 1) { x /= l; y /= l; }
      nub.style.transform = `translate(${x * 40}px,${y * 40}px)`; const dead = v => abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84; touch.x = dead(x); touch.y = -dead(y); touch.on = true; }, home);
    follow(zm, e => { const r = zm.getBoundingClientRect(), k = clamp((e.clientY - r.top - 8) / (r.height - 16)); zoomTo = lerp(Math.log(FOV_MIN), Math.log(FOV_MAX), k); ui.sync(); });
    const ui = { el, reset: home, sync() { el.classList.toggle('up', P.raised); const k = (zoomTo - Math.log(FOV_MIN)) / (Math.log(FOV_MAX) - Math.log(FOV_MIN)); knob.style.top = `calc(8px + ${k} * (100% - 16px))`; zm.setAttribute('aria-valuenow', Math.round((1 - k) * 100)); el.hidden = !enabled; } };
    ui.sync(); return ui;
  }

  // a controller needs no buttons on the screen; a touch brings them back
  addEventListener('pad-change', () => { release(); if (pad.on) { if (locked) { locked = false; document.exitPointerLock?.(); } touchUI?.el.remove(); } else if (touchUI) document.getElementById('ui').append(touchUI.el); else if (coarse && enabled) touchUI = makeTouchUI(); touchUI?.sync(); });

  // ================= collision =================
  // Sample points along the canoe: [distance ahead of the centre, how far past the shoreline it may go]. Ends may nose into the reeds.
  const PROBES = [[0, -.75], [1.75, -.42], [-1.75, -.42], [HALF - .1, .12], [-HALF + .1, .22]];
  let bumpT = 0, brushT = 0; const jolt = { x: 0, z: 0, r: 0, vr: 0, vx: 0 };
  function bump(v, x, z, hard) {
    if (hard && v > .35 && bumpT <= 0) { bumpT = .9; sound.play('bump', V(x, .1, z), clamp(v / 2.4, .25, 1)); P.noise = clamp(P.noise + .22 + v * .12); jolt.vx += v * .5; jolt.vr += (Math.random() - .5) * v * .5; view.ripple?.(x, z, .7, clamp(v * .3, .1, .6)); }
    else if (!hard && v > .12 && brushT <= 0) { brushT = .8; sound.play('rustle', V(x, .5, z), clamp(v / 2, .12, .7)); P.noise = clamp(P.noise + .05 + v * .05); if (v > 1.1) { jolt.vx += v * .3; if (bumpT <= 0) { bumpT = .9; sound.play('bump', V(x, .1, z), clamp(v / 5, .1, .5)); } } }
  }
  function collide(dt, steer) {
    let hit = 0;
    for (let it = 0; it < 3; it++) for (const [d, limit] of PROBES) {
      const fx = -sin(P.heading), fz = -cos(P.heading), x = pos.x + fx * d, z = pos.z + fz * d, over = layout.shore(x, z) - limit; if (over <= 0) continue;
      const [nx, nz] = layout.shoreNormal(x, z), end = abs(d) > 0;
      const push = Math.min(over, .5) * (end ? .38 : .7); pos.x += nx * push; pos.z += nz * push;
      if (end) { const lever = (nx * -fz + nz * fx) * -Math.sign(d);  // which way the shore turns the canoe: + is left
        const turn = clamp(over, 0, .5) * lever * .22 * Math.min(1, 3 / abs(d)); if (!steer || Math.sign(turn) === Math.sign(steer)) { P.heading += turn * .5; } if (Math.sign(spin) !== Math.sign(turn) && !steer) spin *= .8; }
      const vn = vx * nx + vz * nz; if (vn < 0) { hit = Math.max(hit, -vn); vx -= nx * vn * (end ? .55 : 1); vz -= nz * vn * (end ? .55 : 1); if (it === 0) bump(-vn, x, z, layout.zoneAt(x - nx, z - nz) !== 'papyrus'); }
    }
    for (const o of layout.OBSTACLES) { const dx = o.x - pos.x, dz = o.z - pos.z; if (dx * dx + dz * dz > 25) continue;
      const fx = -sin(P.heading), fz = -cos(P.heading), a = clamp(dx * fx + dz * fz, -HALF + .15, HALF - .15), cx = pos.x + fx * a, cz = pos.z + fz * a; let nx = cx - o.x, nz = cz - o.z; const l = hypot(nx, nz) || 1e-3, over = o.r + beam(-a) * .85 - l; if (over <= 0) continue; nx /= l; nz /= l;
      pos.x += nx * over * .8; pos.z += nz * over * .8; P.heading += (nx * -fz + nz * fx) * -Math.sign(a) * Math.min(over, .2) * .12 * Math.min(1, abs(a));
      const vn = vx * nx + vz * nz; if (vn < 0) { vx -= nx * vn * 1.15; vz -= nz * vn * 1.15; bump(-vn, cx, cz, true); } }
    return hit;
  }

  // ================= strokes =================
  let ph = .82, stroking = false, side = 1, sb = 1, act = 0, count = 0, hard = false, wake = 0, dripT = 0, dripUntil = 0, sweepW = 0, strokeRoll = 0, bubbleT = 0; const wet = model.wet;
  const grip = V(), tip = V(), dir = V(), tipW = V(), ks = [0, 0, 0, 0, 0, 0];
  function strokeKey(p, out) { // periodic Catmull-Rom through KEYS
    const n = KEYS.length; let i = n - 1; for (let k = 0; k < n; k++) if (p >= KEYS[k][0]) i = k;
    const b = KEYS[i], c = KEYS[(i + 1) % n], a = KEYS[(i + n - 1) % n], d = KEYS[(i + 2) % n], span = (c[0] - b[0] + 1) % 1 || 1, u = ((p - b[0] + 1) % 1) / span, u2 = u * u, u3 = u2 * u;
    for (let k = 0; k < 6; k++) { const A = a[k + 1], B = b[k + 1], C = c[k + 1], D = d[k + 1]; out[k] = .5 * (2 * B + (C - A) * u + (2 * A - 5 * B + 4 * C - D) * u2 + (3 * B - A - 3 * C + D) * u3); }
  }
  function strokes(dt, thrust, steer, power) {
    const want = abs(thrust) > .05 || abs(steer) > .05, back = thrust < -.05; hard = want && power > 1.2 && thrust > 0;
    if (want && !stroking) { stroking = true; if (ph < PULL || ph > .9) ph = .8; count = 0; }
    const pull = ph < PULL; if (stroking) {
      const nextSide = abs(steer) > .05 && !(abs(thrust) > .05 && abs(steer) < .35) ? (steer > 0 ? 1 : -1) * (back ? -1 : 1) : count >= 4 ? -side : side; // left turn: blade on the right
      if (!pull && nextSide !== side && ph > .5 && ph < .84) { side = nextSide; count = 0; }
      const slow = P.raised ? .55 : 1, rate = (hard ? 1 / 1.0 : 1 / 1.55) * slow * (pull ? 1 : !want ? .8 : 1.05), hold = !pull && ph > .74 && abs(sb - side) > .25 ? .12 : 1; let np = ph + dt * rate * hold;
      if (!want && ph >= .58 && ph < .98) { stroking = false; np = ph; }
      if (ph < PULL && np >= PULL) { dripUntil = t + 2.6; splash(tipW, 5, .7); if (!P.raised) view.ripple?.(tipW.x, tipW.z, .5, .3); }
      if (np >= 1) { np -= 1; count++; const s = hard ? 1 : P.raised ? .22 : .5; sound.paddle(s, side); P.noise = clamp(P.noise + (hard ? .54 : P.raised ? .07 : .30)); wet.value = 1; view.ripple?.(tipW.x, tipW.z, hard ? .9 : .6, hard ? .75 : .4); if (!P.raised) splash(tipW, hard ? 14 : 6, hard ? 1.6 : 1); }
      ph = np;
    }
    act = damp(act, stroking ? 1 : 0, stroking ? 7 : 2.6, dt); sb = side > sb ? Math.min(side, sb + dt * 2.7) : Math.max(side, sb - dt * 2.7);
    sweepW = damp(sweepW, abs(steer) > .3 && abs(thrust) < .4 ? 1 : 0, 4, dt); wet.value = Math.max(0, wet.value - dt * .03);
    strokeRoll = damp(strokeRoll, stroking && pull ? side * sin(ph / PULL * PI) : 0, 6, dt);
    return stroking && ph < PULL ? sin(ph / PULL * PI) / (PULL * 2 / PI) : 0;   // averages to 1 over a cycle
  }
  function posePaddle(back) {
    const p = back ? (1 - ph + PULL) % 1 : ph; strokeKey(p, ks);
    const e = act * act * (3 - 2 * act), m = sb, wide = sweepW * .16 * e, over = 1 - m * m;                 // over: 1 when the paddle crosses the bow
    const mix = k => lerp(REST[k], ks[k], e);
    grip.set(mix(0) * m, mix(1) + over * -.02, EYE_Z + mix(2) - over * .05); tip.set((mix(3) + wide) * m, mix(4) + over * .42, EYE_Z + mix(5) - over * .42);
    grip.y += sin(t * .9) * .004 * (1 - e); dir.copy(tip).sub(grip).normalize();
    const feather = p > PULL ? smooth(PULL, .6, p) * (1 - smooth(.8, .99, p)) : 0, roll = lerp(-1.15, lerp(0, -1.25, feather), e) * m;
    // upper hand near the grip, lower hand down the shaft; they trade places while the blade crosses over
    const k = smooth(-.75, .75, m), lo = .44, hi = .075; model.place(grip, dir, roll, lerp(lo, hi, smooth(.1, .8, k)), lerp(hi, lo, smooth(.2, .9, k)), strokeRoll * .05);
    tipW.copy(dir).multiplyScalar(1.44).add(grip); g.localToWorld(tipW);
  }

  // drops: thrown at the catch, dripping from the blade afterwards
  const ND = 36, drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.0075, 1), new THREE.MeshStandardMaterial({ color: '#cfd6d2', roughness: .06, metalness: .35 }), ND), D = Array.from({ length: ND }, () => ({ p: V(), v: V(), s: 0 })), M4 = new THREE.Matrix4(); let di = 0;
  drops.frustumCulled = false; drops.layers.set(1); drops.count = 0; scene.add(drops);
  function splash(at, n, k) { for (let i = 0; i < n; i++) { const d = D[di = (di + 1) % ND], a = Math.random() * 6.283, r = Math.random(); d.p.set(at.x + cos(a) * .06, Math.max(.01, at.y), at.z + sin(a) * .06); d.v.set(cos(a) * r * .8 * k + vx * .5, (.7 + Math.random() * 1.3) * k, sin(a) * r * .8 * k + vz * .5); d.s = .5 + Math.random() * .8; } }
  function updateDrops(dt) {
    dripT -= dt; if (t < dripUntil && dripT <= 0 && !P.raised && !(stroking && ph < PULL)) { const left = (dripUntil - t) / 2.6; dripT = .05 + (1 - left) * .4 * (.4 + Math.random()); const d = D[di = (di + 1) % ND]; d.p.copy(tipW); d.p.y -= .01; d.v.set(vx * .6, 0, vz * .6); d.s = .6 + Math.random() * .5; }
    let n = 0; for (const d of D) { if (!d.s) continue; d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt);
      if (d.p.y < 0) { if (bubbleT <= 0) { view.ripple?.(d.p.x, d.p.z, .16, .16); bubbleT = .07; } d.s = 0; continue; }
      M4.makeScale(d.s, d.s * (1 + Math.min(2.2, abs(d.v.y) * .5)), d.s).setPosition(d.p); drops.setMatrixAt(n++, M4); }
    bubbleT -= dt; drops.count = n; drops.visible = n > 0; if (n) drops.instanceMatrix.needsUpdate = true;
  }

  // ================= update =================
  let pitch = 0, rollA = 0, bobV = 0, lastV = 0, sway = 0, eye = V(); const E3 = new THREE.Euler(0, 0, 0, 'YXZ');
  const has = (...k) => k.some(c => keys.has(c)) ? 1 : 0;
  function step(dt) {
    let thrust = 0, steer = 0, shift = 0;
    if (enabled) { const a = !P.raised; thrust = has('KeyW', a && 'ArrowUp') - has('KeyS', a && 'ArrowDown'); steer = has('KeyA', a && 'ArrowLeft') - has('KeyD', a && 'ArrowRight'); // with the camera up the arrows aim it
      shift = has('ShiftLeft', 'ShiftRight');
      if (stick.x || stick.y || stick.hard) { thrust = stick.hard ? Math.max(stick.y, abs(stick.x) < .3 && stick.y > -.1 ? 1 : stick.y) : stick.y; steer = -stick.x; shift = stick.hard; }
      if (touch.on) { thrust = touch.y; steer = -touch.x; if (thrust > .93) shift = 0; } }
    const top = P.raised ? NUDGE : thrust < 0 ? BACK : shift ? HARD : CRUISE, power = !P.raised && shift ? 1.5 : 1;
    const pull = strokes(dt, thrust, steer, power), fx = -sin(P.heading), fz = -cos(P.heading), rx = -fz, rz = fx;
    let vf = vx * fx + vz * fz, vs = vx * rx + vz * rz;
    vf += (thrust * top * DRAG * (power > 1 ? 1.1 : 1.03) * (1 + smooth(1.8, 0, abs(vf)) * .5) * (.4 + .6 * pull) + (abs(steer) > .1 && !thrust ? .05 * pull : 0)) * dt; vf *= Math.exp(-DRAG * dt * (thrust * vf < 0 ? 2.2 : 1)); vs *= Math.exp(-2.6 * dt);
    const turn = steer * (P.raised ? .26 : .60 + .07 * Math.min(2, abs(vf))) * (.72 + .28 * pull); spin = damp(spin, turn, abs(steer) > .05 ? 2.6 : 1.5, dt);
    vx = fx * vf + rx * vs; vz = fz * vf + rz * vs; pos.x += vx * dt; pos.z += vz * dt; P.heading += spin * dt;
    collide(dt, steer); P.speed = hypot(vx, vz);
    if (!(layout.shore(pos.x, pos.z) < .6) || !isFinite(P.heading)) { const o = openWater(layout, pos.x, pos.z, P.heading); pos.set(o.x, 0, o.z); P.heading = o.heading; vx = vz = spin = 0; }  // belt and braces: never ashore, never lost
    return thrust < 0;
  }
  function wakeRipples(dt) {
    if (P.speed < .25) return; wake -= dt * P.speed; if (wake > 0) return; wake = .62;
    const s = clamp(P.speed / HARD) * .5, fx = -sin(P.heading), fz = -cos(P.heading), d = 2.85;
    for (const k of [-1, 1]) view.ripple?.(pos.x + fx * d - fz * .2 * k, pos.z + fz * d + fx * .2 * k, .55 + P.speed * .12, .08 + s * .6);
    view.ripple?.(pos.x - fx * 3.1, pos.z - fz * 3.1, .7, .05 + s * .4);
  }

  let wasFov = 0, aim = 0;
  Object.assign(P, {
    setEnabled(b) {
      if (b === enabled) return; if (!b) { release(); if (P.raised) raise(false); enabled = false; if (locked) document.exitPointerLock?.(); }
      else { enabled = true; if (document.activeElement?.closest?.('button')) document.activeElement.blur(); if (coarse && !pad.on) touchUI ??= makeTouchUI(); grab(); } touchUI?.sync();
    },
    raise, zoomTo(f) { zoomTo = Math.log(clamp(f, FOV_MIN, FOV_MAX)); }, setLook(y, p) { lookYaw = wantYaw = y; lookPitch = wantPitch = p; }, press(code, down = true) { down ? keys.add(code) : keys.delete(code); },
    // for a controller: the stick paddles, x to the right and y ahead
    stick(x, y, hard) { stick.x = x; stick.y = y; stick.hard = hard; if (x || y) pointerIn = false; }, lookBy(dx, dy) { pointerIn = false; lookBy(dx, dy); }, zoomBy, centre() { wantYaw = 0; wantPitch = -.075; },
    debug: () => ({ enabled, locked, denied, ph, side, act, spin, vx, vz, pitch: lookPitch, yaw: lookYaw, touch: { ...touch }, keys: [...keys] }),
    update(dt, env) {
      t += dt; const wind = env?.wind?.z ?? .4;
      let back = false; for (let left = dt; left > 1e-5; left -= 1 / 60) back = step(Math.min(left, 1 / 60)); // fixed small steps keep the collisions calm
      P.noise = Math.max(0, P.noise * Math.exp(-dt / 1.05) - dt * .012); bumpT -= dt; brushT -= dt;

      // the boat on the water: long slow swell, squat under each stroke, lean in turns, a knock on impact
      const acc = (P.speed - lastV) / Math.max(dt, 1e-3); lastV = P.speed; jolt.vr += (-jolt.r * 42 - jolt.vr * 4.2) * dt; jolt.r += jolt.vr * dt; jolt.vx += (-jolt.x * 60 - jolt.vx * 6) * dt; jolt.x += jolt.vx * dt;
      const k = .7 + wind * .6; pitch = damp(pitch, clamp(acc * .0045, -.012, .012) + P.speed * .0016, 4, dt); rollA = damp(rollA, spin * .028 - strokeRoll * .021, 5, dt);
      const pRoll = rollA + (sin(t * .83) * .0062 + sin(t * 1.37 + 1) * .0036) * k + jolt.r * .3, pPitch = pitch + (sin(t * .61 + 2) * .0030 + sin(t * 1.13) * .0016) * k - jolt.x * .03, bob = (sin(t * .74) * .006 + sin(t * 1.21 + .5) * .004) * k + strokeRoll * strokeRoll * .004;
      g.position.set(pos.x, bob, pos.z); g.rotation.set(pPitch, P.heading, pRoll); g.updateMatrix(); g.updateMatrixWorld(true);
      const show = !P.raised; model.paddle.visible = model.arms.visible = show; posePaddle(back); if (show) { model.paddle.updateMatrixWorld(true); model.arms.updateMatrixWorld(true); }
      wakeRipples(dt); updateDrops(dt);

      // looking
      if (enabled) {
        if (!locked && denied && !drag && !holdRaise && pointerIn && cur.type !== 'touch') { // cursor near an edge turns the view
          const nx = cur.x / innerWidth * 2 - 1, ny = cur.y / innerHeight * 2 - 1, f = v => Math.sign(v) * Math.pow(clamp((abs(v) - .80) / .2), 1.6), s = camera.fov / FOV * 760 * dt; lookBy(f(nx) * s, f(ny) * s * .7); }
        if (P.raised) { const z = has('KeyE', 'Equal', 'NumpadAdd') - has('KeyQ', 'Minus', 'NumpadSubtract'); if (z) zoomBy(-z * dt * 1.15);
          const ax = has('ArrowRight') - has('ArrowLeft'), ay = has('ArrowDown') - has('ArrowUp'); aim = ax || ay ? Math.min(1, aim + dt * 1.1) : 0; if (aim) lookBy(ax * (90 + 520 * aim) * dt, ay * (90 + 380 * aim) * dt); }
      }
      lookYaw = damp(lookYaw, wantYaw, 26, dt); lookPitch = damp(lookPitch, wantPitch, 26, dt); P.look = P.heading + lookYaw;
      zoom = damp(zoom, P.raised ? zoomTo : Math.log(FOV), P.raised ? 9 : 11, dt); const fov = Math.exp(zoom), fr = fov * PI / 180;
      // hand-held sway: breathing plus tremor, much smaller when the canoe lies still
      const move = clamp(P.speed / 1.2 + abs(spin) * 1.5); sway = damp(sway, P.raised ? (.0013 + .010 * fr) * (1 + 2.2 * move) : .0012, 3, dt);
      const sx = (sin(t * .71) * .62 + sin(t * 1.63 + 1.3) * .28 + sin(t * 4.1) * .035) * sway, sy = (sin(t * 1.05 + .6) * .7 + sin(t * 1.9) * .2 + sin(t * 4.7 + 2) * .035) * sway;
      const steady = lerp(.32, .05, clamp((FOV - fov) / 32)), cy = cos(lookYaw), syw = sin(lookYaw);                    // your head stays level while the boat moves
      E3.set(clamp(lookPitch + sy + (pPitch * cy + pRoll * syw) * steady, -1.4, 1.4), P.look + sx, (pRoll * cy - pPitch * syw) * steady * 1.4);
      const lean = lookYaw * .035; eye.set(clamp(-syw * .10 - strokeRoll * -.012, -.13, .13), EYE_Y + (P.raised ? .03 : 0) + jolt.x * .02, EYE_Z - .02 * cy + abs(lean) * .3 - jolt.x * .05); // turning round leans you out a little
      camera.position.copy(eye).applyMatrix4(g.matrix); camera.quaternion.setFromEuler(E3);
      if (abs(fov - wasFov) > 1e-4 || abs(camera.fov - fov) > 1e-4) { camera.fov = wasFov = fov; camera.updateProjectionMatrix(); }
    },
  });
  return P;
}
