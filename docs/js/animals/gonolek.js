// Papyrus gonolek: crimson, gold and black, clinging inside the papyrus. A pair sings a duet.
import { THREE, V, Loft, Tube, skin, coat, wings, tail, bill, eyes, foot, span, assemble, gaze, tracker, createSpray, Leg, yawTo, turn, wrap, mixc, clamp, lerp, smooth, damp, rng, quality } from './birdkit.js';
import { blinker, wob } from './kit.js';

const BLACK = '#0c0b0f', GLOSS = '#2a2c3c', GOLD = '#d99a12', GOLD2 = '#f0b92a', RED = '#a00c16', RED2 = '#c4231e', BUFF = '#e2cfae', WHITE = '#f1ece0', PI = Math.PI, U1 = .01;
const STEM = .011; // radius of the stem it holds

export function buildModel({ stage = true } = {}) {
  const bird = assemble({ name: 'gonolek',
    radius: .28, shadow: false, leg: { at: [.011, .036, .004], a: .021, b: .022 },
    joints: { body: { at: [0, .042, -.006], parent: 'root' }, chest: { at: [0, .066, .008], parent: 'body' }, neck: { at: [0, .084, .015], parent: 'chest' }, head: { at: [0, .096, .022], parent: 'neck' }, jaw: { at: [0, .0965, .036], parent: 'head' }, tail: { at: [0, .018, -.036], parent: 'body' },
      'wing.L': { at: [.018, .078, .006], parent: 'chest', mirror: true }, 'arm.L': { at: [.018 + .022 * .92, .078, .006 - .022 * .38], parent: 'wing.L', mirror: true }, 'hand.L': { at: [.018 + .022 * .92 + .026 * .94, .078, -.0024 + .026 * .34], parent: 'arm.L', mirror: true } },
    feather: { trans: .4, rough: .6, ao: .45 }, horn: { iris: '#f0e6a0', pupil: .40, lid: '#1a1614', ring: '#17120e' },
    build(P, H) {
      const body = new Loft([[10.15, 4.3, 9.35, 4.3, .42], [10.65, 3.85, 8.95, 3.95, .88], [11.1, 2.95, 8.5, 3.5, 1.24], [11.05, 1.85, 8.0, 3.3, 1.42], [10.35, .85, 7.3, 3.4, 1.55], [9.3, .1, 6.4, 3.5, 1.85], [8.1, -.75, 5.2, 3.4, 2.2], [6.8, -1.75, 3.9, 2.75, 2.32], [5.4, -2.6, 2.75, 1.6, 2.1], [4.1, -3.25, 1.95, .1, 1.62], [2.95, -3.65, 1.5, -1.45, 1.05], [2.1, -3.85, 1.4, -2.75, .5]], U1);
      const bb = span([[2.6, 'head'], [4.2, 'neck'], [5.6, 'chest'], [7.4, 'body'], [10, 'body'], [10.8, 'tail']]);
      const zone = (q, ph) => { const a = Math.abs(ph); if (q > .35 && q < 4.15 && a < lerp(.72, .95, smooth(.6, 2, q)) * (1 - smooth(3.2, 4.3, q) * .5)) return 'gold'; const w = q < 1 ? 1.95 : lerp(1.95, 1.42, smooth(2.6, 6.2, q)); if (a < w) return 'black'; return q > 8.8 + (a - 2.2) * .5 ? 'vent' : 'red'; };
      const base = { gold: GOLD, black: BLACK, red: RED, vent: BUFF };
      skin(P, body, { bones: bb, color: (q, ph) => base[zone(q, ph)], nu: 18, nv: 30, inset: .0013 });
      coat(P, body, { q0: .1, q1: 11, gap: q => q < 1.2 ? .0014 : q < 4 ? .0021 : .0035, bones: bb, ruffle: .22, paint(q, ph, p) { const a = Math.abs(ph), z = zone(q, ph), n = Math.sin(p.x * 1500 + p.y * 700) * .5 + .5, grow = smooth(.3, 4, q);
        if (q < 2.2 && q > 1.15 && Math.abs(a - 1.28) < .22) return null;
        const len = lerp(.0055, .015, grow), wid = lerp(.0026, .0066, grow), lift = .0009;
        if (z === 'gold') return { c: mixc(GOLD, '#b06a08', .25 * n), tip: GOLD2, tipAt: .7, len: lerp(.005, .0095, grow), wid: lerp(.0022, .0034, grow), lift, stand: .03 };
        if (z === 'red') return { c: mixc(RED, '#8e0a18', n * .5), tip: RED2, tipAt: .74, len, wid, lift, stand: q > 5 ? .02 : 0 };
        if (z === 'vent') return { c: BUFF, tip: WHITE, tipAt: .7, len: len * 1.1, wid, lift };
        return { c: BLACK, tip: GLOSS, tipAt: .84, len, wid, lift }; } });
      for (const s of [1, -1]) { const S = s > 0 ? '.L' : '.R', th = new Tube([[1.0 * s, 4.3, .4, 1.0], [1.12 * s, 3.4, .4, 1.0], [1.12 * s, 2.7, .4, .62], [1.1 * s, 2.0, .4, .34], [1.1 * s, 1.6, .4, .2]], U1), w = () => ['hip' + S, 1], c = q => q < 1.6 ? RED : BUFF; skin(P, th, { bones: w, color: c, nu: 10, nv: 8, inset: .0008 }); coat(P, th, { q0: .1, q1: 3.8, gap: .0034, bones: w, paint: q => ({ c: q < 1.7 ? RED : mixc(BUFF, '#a8906c', .4), tip: q < 1.7 ? RED2 : BUFF, tipAt: .7, len: lerp(.0105, .0045, q / 3.8), wid: lerp(.0055, .003, q / 3.8), lift: .0008 }) }); }
      tail(P, { at: [0, .0215, -.0365], dir: [0, -.84, -.54], up: [0, .54, -.84], n: 10, len: i => .082 - i * i * .016, wid: .0125, root: .24, closed: .055, open: .42, droop: .003, paint: () => ({ c: BLACK, tip: '#23232d', tipAt: .93 }) });
      const fold = new Loft([[8.9, .1, 6.7, 2.4, 1.72], [8.35, -.75, 5.6, 2.4, 2.25], [7.0, -1.8, 4.3, 1.85, 2.5], [5.6, -2.7, 3.05, .9, 2.32], [4.2, -3.4, 2.0, -.2, 1.86], [2.9, -3.95, 1.25, -1.5, 1.32], [1.7, -4.5, .6, -2.8, .84], [.7, -4.95, .05, -3.95, .4]], U1);
      wings(P, { shoulder: [.018, .078, .006], arm: .022, fore: .026, hand: .017, thick: .0048, fold, cover: 14, tipAngle: .45, prim: { n: 10, len: t => t < .6 ? lerp(.044, .054, t / .6) : lerp(.054, .036, (t - .6) / .4), wid: .0115 }, sec: { n: 9, len: t => lerp(.038, .042, t), wid: .0115 }, tert: 3, closed: .88,
        lay: { less: [.06, .25], med: .37, great: .50, sec: [.80, .72], prim: [.76, .97], phi: [.55, 1.75] },
        // the white bar: median coverts plus the edges of the inner secondaries
        paint: (k, i) => k === 'med' && i > .08 && i < .72 ? { c: WHITE, tip: '#ffffff', tipAt: .8, kind: 4 } : k === 'great' && i > .1 && i < .3 ? { c: BLACK, tip: WHITE, tipAt: .5, kind: 4 } : k[0] === 'u' ? { c: '#3a3a40', tip: '#77736c' } : { c: BLACK, tip: k === 'sec' || k === 'prim' ? '#2b2a33' : GLOSS, tipAt: k === 'sec' || k === 'prim' ? .95 : .82 } });
      // stout bill with a small hook
      const slate = '#0f1014';
      bill(H, new Loft([[10.32, 3.95, 9.72, 3.95, .50], [10.28, 4.45, 9.69, 4.45, .42], [10.15, 5.05, 9.66, 5.05, .32], [9.95, 5.55, 9.61, 5.55, .21], [9.70, 5.88, 9.50, 5.85, .10], [9.44, 5.95, 9.41, 5.92, .012]].map(r => [...r, .3]), U1), { bone: 'head', nu: 14, nv: 22, rough: .3, color: (q, ph) => Math.abs(ph) > 2.6 ? '#5a2a30' : slate });
      bill(H, new Loft([[9.76, 3.85, 9.24, 3.85, .45], [9.73, 4.45, 9.30, 4.45, .37], [9.70, 5.05, 9.39, 5.05, .27], [9.66, 5.5, 9.49, 5.5, .16], [9.60, 5.76, 9.57, 5.76, .02]].map(r => [...r, .7]), U1), { bone: 'jaw', nu: 14, nv: 18, rough: .3, color: (q, ph) => Math.abs(ph) < .5 ? '#5a2a30' : slate });
      for (const s of [1, -1]) skin(H, new Tube([[.34 * s, 10.05, 4.35, .02], [.36 * s, 10.02, 4.48, .055], [.33 * s, 9.98, 4.6, .02]], U1), { bones: () => ['head', 1], color: () => '#000', nu: 6, nv: 5, rough: .9 });
      eyes(H, { at: [.01115, .1012, .0338], r: .0031, out: [1, .08, .42], squash: .45, lidRing: '#141014', ringR: 1.2 });
      for (const s of [1, -1]) { const S = s > 0 ? '.L' : '.R'; skin(H, new Tube([[.011 * s, .0165, .004, .0019], [.011 * s, .005, .004, .0014], [.011 * s, -.0065, .004, .0016]]), { bones: () => ['ankle' + S, 1], color: () => '#3a4048', nu: 8, nv: 8, rough: .5, mode: 2 });
        foot(H, { at: [.011 * s, -.0075, .004], bone: 'foot' + S, grip: STEM, color: '#3a4048', clawColor: '#15120f', nu: 7, toes: [{ a: 0, len: .0185, r: .0015, claw: .006, hook: .9 }, { a: .5, len: .0145, r: .0013, claw: .005, hook: .9 }, { a: -.5, len: .0145, r: .0013, claw: .005, hook: .9 }, { a: PI, len: .0125, r: .0016, claw: .007, hook: .9 }] }); }
    } });
  const { b, group, rig } = bird, G = gaze(rng(21), { yaw: 1.2, pitch: .4, every: 1.1, rate: 24 }), blink = blinker(3, 3.2);
  if (stage) { const m = new THREE.Mesh(new THREE.CylinderGeometry(STEM * .9, STEM * 1.05, .6, 14).translate(0, .06, 0), new THREE.MeshStandardMaterial({ color: '#5d8a35', roughness: .6 })); m.position.z = .036; group.add(m); }
  // clinging: one foot above the other on an upright stem in front of the breast. stemX/stemZ: where that stem is in the bird's own space
  const s = { fly: 0, sing: 0, note: 0, ph: 0, flick: 0, lean: 0 }, qL = new THREE.Quaternion(), qR = new THREE.Quaternion(), ey = new THREE.Euler();
  function update(dt, t) {
    const F = s.fly, P = 1 - F; s.ph += dt * 55; const g = G.update(dt), st = Math.sin(s.ph), w = P * (1 - s.sing * .45), n = s.sing * s.note, fl = s.flick;
    b.body.rotation.set(lerp(-.16 - s.sing * .10 + wob(t, .7) * .02, .95, F), s.lean * .1 * P, wob(t, .43) * .03 * P); b.body.position.set(wob(t, .3) * .001, rig.rest.body.y - n * .001, rig.rest.body.z - .004 * P);
    const br = Math.sin(t * 5) * .012; b.chest.rotation.x = br - n * .05; b.chest.scale.setScalar(1 + br * .7 + n * .05); b.neck.scale.setScalar(1 + s.sing * .07 + n * .11); b.head.scale.setScalar(1 / b.neck.scale.x / b.chest.scale.x);
    b.neck.rotation.set(g.pitch * .3 * w - s.sing * .22 - F * .35, g.yaw * .42 * w, 0); b.head.rotation.set(g.pitch * .7 * w - s.sing * .16 - n * .14 - F * .45 + .12 * P, g.yaw * .58 * w, g.roll * w * .9);
    b.jaw.rotation.x = s.sing * .06 + n * .50; bird.u.uPuff.value = s.sing * .10 + n * .06 + .02;
    bird.wing(Math.max(smooth(0, .7, F), fl * .12), F * .8, .1 + st * .9 * F, Math.sin(s.ph - .9) * .5 * F, Math.cos(s.ph) * .3 * F, 0, -.12 * Math.cos(s.ph) * F);
    b.tail.rotation.set(.12 + fl * -.4 - n * .06 + F * .1, 0, 0);
    if (F < .5) { ey.set(-PI / 2 + .25, 0, .35); qL.setFromEuler(ey); ey.set(-PI / 2 - .05, 0, -.35); qR.setFromEuler(ey); bird.plant('.L', .004, .034, .0215, qL); bird.plant('.R', -.004, .014, .0205, qR); } else for (const S of ['.L', '.R']) bird.tuck(S, .3, .3, .8);
    bird.blink(blink(t));
  }
  return { ...bird, s, G, update, setAction(n) { Object.assign(s, { fly: 0, sing: 0, note: 0 }, { special: { sing: 1, note: 1 }, fly: { fly: 1 } }[n]); } };
}
export { STEM };

export function create({ scene, camera, layout, sites, rng: R, sound }) {
  // Each site: the open stem at the water's edge (scenery grows it) and a few culms of our own just inside the papyrus, where the pair skulks
  const spots = sites.gonolekStems.map(([x, y, z], i) => { const [nx, nz] = layout.shoreNormal(x, z), r = rng(500 + i), lx = (r() - .5) * .22 + nx * .10, lz = (r() - .5) * .22 + nz * .10; // the same draw as scenery/perches.js makes, to know how this stem leans
    const lean = new THREE.CatmullRomCurve3([V(x - lx * .7, layout.height(x, z) - .2, z - lz * .7), V(x, y, z), V(x + lx * 1.5, y + 1.35, z + lz * 1.5)], false, 'centripetal').getTangent(.5), at = (back, along, h, open) => ({ x: x - nx * back - nz * along, y: h, z: z - nz * back + nx * along, open }); return { x, z, nx, nz, lean: { x: lean.x / lean.y, z: lean.z / lean.y }, list: [{ x, y, z, open: 1 }, at(.22, .55, y - .25, .55), at(.62, -.42, y - .45, 0), at(.80, .28, y - .1, 0), at(1.15, -.1, y - .5, 0)] }; });
  const culm = new THREE.CylinderGeometry(.006, .012, 1, 7, 1, true).translate(0, .5, 0), cm = new THREE.InstancedMesh(culm, new THREE.MeshStandardMaterial({ color: '#4d7330', roughness: .65 }), spots.length * 4), M4 = new THREE.Matrix4(); let ci = 0;
  for (const sp of spots) for (const p of sp.list.slice(1)) { const g = layout.height(p.x, p.z) - .1; M4.makeScale(1, 3.3 + R() * .5, 1).setPosition(p.x, g, p.z); cm.setMatrixAt(ci++, M4); } cm.layers.set(1); cm.frustumCulled = false; cm.receiveShadow = true; if (quality.lite) { cm.computeBoundingSphere(); cm.frustumCulled = true; } scene.add(cm);
  let site = 0, songIn = 9, song = 0, shy = 0, away = 99; const eye = V(), birds = [], v = V(), v2 = V();
  const make = i => {
    const m = buildModel({ stage: false }), { group, s, G } = m, trk = tracker(m, [['head', 0, .101, .03], ['chest', 0, .068, .022], ['body', 0, .045, -.005], ['tail', 0, .0, -.05], ['tail', 0, -.04, -.075]]), leg = new Leg(); group.rotation.order = 'YXZ'; G.next = i * .7; let peek = 1 + i;
    const b = { m, s, group, k: i ? 2 : 1, yaw: 0, face: 0, T: 2 + i * 2, moving: false, noteT: 9, stay: 0 }, vel = V(), to = V(); let tx = 0, tz = 0, flick = 0;
    const seat = (k, o) => { const p = spots[site].list[k]; return o.set(p.x - Math.sin(b.face) * .034, p.y, p.z - Math.cos(b.face) * .034); };
    // cling side-on to the canoe (or to the open water when it is far), so the stem never stands between the bird and the camera
    const view = () => { const q = spots[site]; return away < 40 ? yawTo(eye.x - q.x, eye.z - q.z) : yawTo(q.nx, q.nz); };
    b.aim = () => { const c = view(), side = Math.sign(wrap(b.face - c)) || 1; b.face = c + (R() < .3 ? -side : side) * (1.5 + R() * .42); };
    b.hidden = () => { const e = Math.abs(wrap(b.face - view())); return e < 1.25 || e > 2.15; };
    b.go = k => { b.k = k; b.aim(); seat(k, to); const d = to.distanceTo(group.position); if (d < .02) return; const T = clamp(d / 3.2, .22, 3); v.copy(to).sub(group.position).divideScalar(T); v2.copy(v).multiplyScalar(.4); v2.y += .5; v.y += .6; leg.go(group.position, v, to, v2, T); b.moving = true; };
    b.place = () => { b.aim(); b.yaw = b.face; seat(b.k, group.position); b.moving = false; };
    b.note = () => { b.noteT = 0; sound('gonolek', group.position, i ? .75 : 1); };
    b.out = { group, size: .19, special: false, visible: 1, points: trk.points, facing: trk.facing, get dbg() { return { k: b.k, song, songIn, site, moving: b.moving }; }, sing: () => { songIn = 0; },
      update(dt, t, env) { if (!i) conduct(dt, env); b.T -= dt; b.stay -= dt; b.noteT += dt; flick = Math.max(0, flick - dt * 3); if (R() < dt * .35) flick = 1;
        if (b.moving) { leg.update(dt); group.position.copy(leg.pos); vel.copy(leg.vel); const h = Math.atan2(vel.x, vel.z); b.yaw = turn(b.yaw, leg.t / leg.T > .6 ? b.face : h, 12, dt); if (leg.done) { b.moving = false; flick = 1; } }
        else { if ((peek -= dt) < 0) { peek = 2.5 + R() * 3; if (b.hidden()) b.aim(); if (away < 40) G.at(clamp(wrap(yawTo(eye.x - group.position.x, eye.z - group.position.z) - b.yaw), -1.2, 1.2), 0, 1.3 + R() * 1.6); } b.yaw = turn(b.yaw, b.face, 8, dt); seat(b.k, v); group.position.lerp(v, 1 - Math.exp(-20 * dt)); if (b.T < 0 && !song) { // skulk, and now and then come out
            const other = birds[1 - i], open = !shy && R() < (b.k ? .5 : .0); let k = open && other.k !== 0 ? 0 : 1 + (R() * 4 | 0); if (k === other.k || k === b.k) k = b.k; if (k !== b.k) b.go(k); b.T = k === 0 ? 9 + R() * 6 : 2.5 + R() * 5; } }
        const singing = song > 0 && !b.moving; const u = b.noteT / .95; s.note = u < 1 ? Math.abs(Math.sin(u * PI * 3)) ** .7 * smooth(1, .85, u) : 0; s.sing = damp(s.sing, singing ? 1 : 0, 6, dt); s.fly = damp(s.fly, b.moving ? 1 : 0, 18, dt); s.flick = smooth(0, 1, flick);
        const l = spots[site].lean, on = b.k || b.moving ? 0 : 1, sy = Math.sin(b.yaw), cy = Math.cos(b.yaw); tx = damp(tx, on * (l.x * sy + l.z * cy), 9, dt); tz = damp(tz, on * (l.z * sy - l.x * cy), 9, dt); group.rotation.set(tx, b.yaw, tz); b.out.special = singing && s.sing > .5; m.lod(.18, b.out.dist ?? 20, camera.fov); m.update(dt, t); } };
    return b;
  };
  function conduct(dt, env) { // the pair acts as one: where to be, when to sing, when to vanish
    const P = env.player, p = P.pos, q = spots[site], d = away = Math.hypot(p.x - q.x, p.z - q.z); eye.copy(p); songIn -= dt; shy -= dt;
    if (d > 34) { let b = site, bs = d - 6; spots.forEach((o, k) => { const e = Math.hypot(o.x - p.x, o.z - p.z); if (e < bs && e > 16) { bs = e; b = k; } }); if (b !== site) { site = b; song = 0; for (const o of birds) o.place(); } }
    if (shy <= 0 && (d < 2.6 && P.speed > .35 || d < 11 && P.noise > .66)) { shy = 11 + R() * 6; song = 0; songIn = shy + 3 + R() * 4; birds[0].go(3); birds[1].go(4); birds[0].T = birds[1].T = shy * .8; window.game?.fled?.('The gonolek'); }
    if (song > 0) { const was = song; song -= dt; const beat = 1.25; const n0 = Math.floor((SONG - was) / beat), n1 = Math.floor((SONG - song) / beat); if (n1 !== n0 && song > .9) birds[n1 & 1].note(); if (song <= 0) { song = 0; songIn = 20 + R() * 14; birds[0].T = 4 + R() * 4; birds[1].T = 1.5 + R() * 3; } }
    else if (songIn < 0 && shy <= 0 && d < 75) { const lead = birds[1].k === 0 ? 1 : 0; if (birds[lead].k !== 0) { birds[lead].go(0); birds[lead].T = 20; } const o = birds[1 - lead]; if (o.k !== 1) { o.go(1); o.T = 20; } song = SONG; }
  }
  const SONG = 7.4; birds.push(make(0), make(1)); for (const b of birds) b.place();
  return birds.map(b => b.out);
}
