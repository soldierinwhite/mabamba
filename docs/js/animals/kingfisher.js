// Malachite kingfisher: a spark of blue on a bent reed. Watches the water, dives, beats a fish on the perch.
import { THREE, V, Loft, Tube, skin, coat, wings, tail, bill, eyes, foot, span, assemble, gaze, tracker, createSpray, Leg, yawTo, turn, wrap, fish, PERCH, mixc, clamp, lerp, smooth, damp, rng, quality } from './birdkit.js';
import { blinker, wob } from './kit.js';

const BLUE = '#1226b4', DEEP = '#0b1470', COBALT = '#2f63ff', TURQ = '#3fc6cf', RUFOUS = '#c8560f', RUF2 = '#e0791f', CREAM = '#efe6d2', BILL = '#e2330f', FOOT = '#e0421a', NIGHT = '#070a1e', PI = Math.PI, U1 = .01;

export function buildModel({ stage = true } = {}) {
  const bird = assemble({ name: 'kingfisher',
    radius: .2, shadow: false, leg: { at: [.0062, .021, .001], a: .013, b: .0085 },
    joints: { body: { at: [0, .026, -.004], parent: 'root' }, chest: { at: [0, .046, .001], parent: 'body' }, neck: { at: [0, .060, .002], parent: 'chest' }, head: { at: [0, .069, .004], parent: 'neck' }, jaw: { at: [0, .0725, .017], parent: 'head' }, tail: { at: [0, .012, -.026], parent: 'body' },
      'wing.L': { at: [.013, .056, -.001], parent: 'chest', mirror: true }, 'arm.L': { at: [.013 + .015 * .92, .056, -.001 - .015 * .38], parent: 'wing.L', mirror: true }, 'hand.L': { at: [.013 + .015 * .92 + .019 * .94, .056, -.0067 + .019 * .34], parent: 'arm.L', mirror: true } },
    feather: { irid: [BLUE, COBALT], trans: .35, rough: .55, barb: .8, ao: .42 }, horn: { iris: '#1c0f08', pupil: .62, lid: '#7a3a12' },
    build(P, H) {
      const body = new Loft([[7.75, 2.35, 7.0, 2.35, .36], [8.3, 1.95, 6.6, 2.05, .82], [8.85, 1.1, 6.2, 1.75, 1.22], [8.95, .15, 5.8, 1.6, 1.42], [8.45, -.75, 5.2, 1.65, 1.46], [7.4, -1.25, 4.3, 1.85, 1.56], [6.1, -1.6, 3.1, 1.95, 1.72], [4.8, -2.0, 1.95, 1.65, 1.66], [3.5, -2.35, 1.15, .9, 1.32], [2.4, -2.6, .82, 0, .88], [1.6, -2.75, .82, -1.1, .52], [1.15, -2.9, .8, -2.2, .22]], U1);
      const bb = span([[2.6, 'head'], [4.2, 'neck'], [5.4, 'chest'], [7.4, 'body'], [10, 'body'], [10.8, 'tail']]);
      // zones: crest (shaggy, barred), cheek rufous, white throat and white flash behind the cheek, blue back, orange belly
      const zone = (q, ph) => { const a = Math.abs(ph); if (q < 4.3 && a < lerp(1.22, .95, smooth(1, 4, q))) return 'crest'; if (a < 1.12) return 'back'; if (q < 4.3 && a > 2.2 + q * .05) return 'white'; if (q > 3.7 && q < 5.5 && a < 1.75) return 'white';  return q < 4.4 ? 'cheek' : 'belly'; };
      const base = { crest: NIGHT, back: DEEP, white: CREAM, cheek: RUFOUS, belly: RUFOUS };
      skin(P, body, { bones: bb, color: (q, ph) => base[zone(q, ph)], nu: 18, nv: 30, inset: .0009 });
      coat(P, body, { q0: .15, q1: 11, gap: q => q < 1.2 ? .00095 : q < 4 ? .0014 : .00235, bones: bb, ruffle: .2, paint(q, ph, p) { const a = Math.abs(ph), z = zone(q, ph), n = Math.sin(p.x * 2100 + p.y * 900) * .5 + .5;
        if (q < 2.1 && q > 1 && Math.abs(a - 1.32) < .20) return null;                       // the eye
        if (q < 1.35 && Math.abs(a - 1.5) < .3) return { c: '#120a10', len: .003, wid: .0016, lift: .0002 }; // dark loral line
        const grow = smooth(.3, 3, q);
        if (z === 'crest') return { c: NIGHT, tip: mixc(TURQ, '#59a9f0', n * .6), tipAt: .67, kind: 4, len: lerp(.0042, .0120, grow), wid: lerp(.0017, .0027, grow), lift: .0005, stand: smooth(1.5, 3.6, q) * (a < .8 ? .20 : .06), turn: .05 };
        if (z === 'back') return { c: q > 8.5 ? '#1c52e8' : BLUE, tip: q < 6 ? '#2e5cf2' : '#2a6cff', tipAt: .72, kind: 3, len: lerp(.007, .0085, grow), wid: .0042, lift: .0005 };
        if (z === 'white') return { c: a > 2 ? mixc(CREAM, '#e9a55c', smooth(3.1, 4.4, q) * (.4 + n * .6)) : CREAM, tip: '#fbf6ea', tipAt: .8, len: lerp(.0045, .0085, grow), wid: lerp(.002, .0036, grow), lift: .0005 };
        return { c: mixc(RUFOUS, RUF2, n * .7 + (a > 2.4 ? .25 : 0)), tip: z === 'cheek' ? '#d96a1a' : '#eb9440', tipAt: .82, len: lerp(.0036, .009, grow), wid: lerp(.0017, .0042, grow), lift: .0005 }; } });
      for (const s of [1, -1]) { const S = s > 0 ? '.L' : '.R', th = new Tube([[.55 * s, 2.5, .1, .5], [.62 * s, 2.0, .1, .55], [.62 * s, 1.5, .1, .4], [.62 * s, 1.0, .1, .2]], U1), w = () => ['hip' + S, 1]; skin(P, th, { bones: w, color: () => RUFOUS, nu: 8, nv: 6, inset: .0004 }); coat(P, th, { q0: .1, q1: 2.8, gap: .0022, bones: w, paint: () => ({ c: RUFOUS, tip: '#eb9440', len: .006, wid: .003, lift: .0005 }) }); }
      tail(P, { at: [0, .0135, -.0265], dir: [0, -.92, -.40], up: [0, .40, -.92], n: 8, len: i => .0215 - i * i * .003, wid: .0052, root: .22, closed: .07, open: .5, paint: () => ({ c: DEEP, tip: '#1a3fd0', tipAt: .5 }) });
      const fold = new Loft([[6.75, -1.0, 5.0, .9, 1.42], [6.2, -1.55, 4.1, .95, 1.70], [5.0, -1.98, 2.9, .65, 1.76], [3.7, -2.35, 1.9, .05, 1.50], [2.6, -2.62, 1.1, -.75, 1.12], [1.6, -2.85, .55, -1.55, .76], [.55, -3.12, .1, -2.3, .5], [-.1, -3.3, -.2, -2.85, .24]], U1);
      const spot = '#54a5ff';
      wings(P, { shoulder: [.013, .056, -.001], arm: .015, fore: .019, hand: .013, thick: .0036, fold, cover: 13, tipAngle: .3, prim: { n: 9, len: t => t < .75 ? lerp(.027, .037, t / .75) : lerp(.037, .031, (t - .75) / .25), wid: .0072 }, sec: { n: 9, len: t => lerp(.022, .025, t), wid: .0074 }, tert: 3, closed: .86,
        lay: { less: [.06, .24], med: .34, great: .47, sec: [.72, .62], prim: [.68, .96], phi: [.62, 1.72] },
        paint: (k, i, r) => k === 'less' || k === 'med' ? { c: '#1422a0', tip: mixc(spot, '#2c5cf0', (i * 13.7 + r * .37) % 1), tipAt: .83, kind: 3 } : k === 'great' ? { c: '#121a7c', tip: '#3d74f0', tipAt: .88, kind: 3 } : k[0] === 'u' ? { c: '#b9602a', tip: '#d98a4a' } : k === 'prim' ? { c: '#161a36' } : { c: '#1a2cae', tip: '#3a6cf0', tipAt: .9 } });
      // dagger bill
      const orange = mixc(BILL, '#ff7a2a', .25);
      bill(H, new Loft([[7.78, 2.1, 7.36, 2.1, .40], [7.74, 2.6, 7.34, 2.6, .33], [7.62, 3.4, 7.31, 3.4, .25], [7.47, 4.4, 7.27, 4.4, .165], [7.33, 5.3, 7.225, 5.3, .085], [7.225, 5.95, 7.205, 5.95, .012]].map(r => [7.36 + (r[0] - 7.36) * .88, r[1], 7.36 + (r[2] - 7.36) * .88, r[3], r[4] * .88, .3]), U1), { bone: 'head', nu: 14, nv: 22, rough: .28, color: (q, ph) => Math.abs(ph) > 2.7 ? '#c2401e' : mixc(BILL, orange, Math.abs(ph) / 2) });
      bill(H, new Loft([[7.42, 2.05, 6.98, 2.05, .36], [7.39, 2.6, 7.03, 2.6, .30], [7.34, 3.4, 7.07, 3.4, .225], [7.285, 4.4, 7.115, 4.4, .145], [7.235, 5.2, 7.15, 5.2, .075], [7.205, 5.82, 7.19, 5.82, .012]].map(r => [7.36 + (r[0] - 7.36) * .88, r[1], 7.36 + (r[2] - 7.36) * .88, r[3], r[4] * .88, .7]), U1), { bone: 'jaw', nu: 14, nv: 20, rough: .28, color: (q, ph) => Math.abs(ph) < .5 ? '#c2401e' : orange });
      eyes(H, { at: [.0098, .0768, .0160], r: .0027, out: [1, .08, .45], squash: .42, lidRing: '#1a0d10', ringR: 1.22 });
      for (const s of [1, -1]) { const S = s > 0 ? '.L' : '.R'; skin(H, new Tube([[.0062 * s, .0095, .001, .0011], [.0062 * s, .005, .001, .00095], [.0062 * s, -.0003, .001, .0011]]), { bones: () => ['ankle' + S, 1], color: () => FOOT, nu: 8, nv: 8, rough: .5 });
        foot(H, { at: [.0062 * s, -.0005, .001], bone: 'foot' + S, grip: .0085, color: FOOT, clawColor: '#2a1512', mode: 0, nu: 6, toes: [{ a: .1, len: .0088, r: .00085, claw: .0024 }, { a: -.22, len: .0084, r: .0008, claw: .0022 }, { a: .5, len: .006, r: .0007, claw: .002 }, { a: PI, len: .0052, r: .0009, claw: .0024 }] }); }
    } });
  const { b, group, rig } = bird, G = gaze(rng(8), { yaw: .9, pitch: .25, every: 1.4, rate: 26 }), blink = blinker(1, 3.5), prey = fish(.034, { back: '#5b6a62', side: '#cfd6d4', deep: .9 }); prey.visible = false; b.head.add(prey);
  if (stage) group.add(PERCH(.0085, .33, '#7d8a45'));
  const s = { fly: 0, legs: 0, prey: 0, beat: 0, watch: 0, crest: 0, dive: 0, bob: 0, ph: 0, turn: 0 }, q = new THREE.Quaternion(); let beatT = 0;
  function update(dt, t) {
    const F = s.fly, P = 1 - F; s.ph += dt * 62; const g = G.update(dt), st = Math.sin(s.ph); beatT = s.beat > .5 ? beatT + dt : 0;
    const cyc = beatT % 2.6, hit = s.beat * (cyc < 1.5 ? Math.max(0, Math.sin(cyc / .5 * PI * 2 - PI / 2) * .5 + .5) : 0), side = Math.sin(beatT * .4) > 0 ? 1 : -1, bob = s.bob;
    b.body.rotation.set(lerp(-.04 + s.watch * .22 + bob * -.10 + hit * .22, lerp(1.02, 1.55, s.dive), F), 0, hit * .10 * side * P); b.body.position.set(0, rig.rest.body.y - .0050 * P + bob * .0035 - hit * .003, rig.rest.body.z + s.watch * .002 * P);
    const br = Math.sin(t * 5.2) * .012; b.chest.rotation.x = br; b.chest.scale.setScalar(1 + br * .7);
    const w = 1 - Math.max(s.beat * (cyc < 1.6 ? 1 : .3), s.watch * .75), gy = g.yaw * w * P, gp = g.pitch * w * P;
    b.neck.rotation.set(gp * .3 + s.watch * .22 - F * .4 + hit * .35 - bob * .12, gy * .4 + hit * .35 * side, 0); b.head.rotation.set(gp * .7 + s.watch * .42 - F * lerp(.5, 1.05, s.dive) + hit * .55 + bob * .12 - s.beat * .08, gy * .6 + hit * .7 * side, g.roll * w * P * .7);
    b.jaw.rotation.x = s.prey > .5 ? .13 : 0; prey.visible = s.prey > .5; prey.position.set(0, .0036, .036); prey.rotation.set(0, PI / 2 + Math.sin(t * 11) * .03, .12 + Math.sin(t * 23) * .05);
    bird.u.uPuff.value = .05 + s.crest * .1; const open = smooth(0, .7, F) * (1 - s.dive * .8);
    bird.wing(open, F * (1 - s.dive) * .6, .15 + st * .95 * (1 - s.dive), Math.sin(s.ph - .9) * .5, Math.cos(s.ph) * .3, 0, -.15 * Math.cos(s.ph));
    b.tail.rotation.x = .12 * F + bob * -.35 - hit * .2;
    if (F < .5) { const c = Math.cos(s.turn) * .0068, z = Math.sin(s.turn) * .0068; q.set(0, Math.sin(s.turn / 2), 0, Math.cos(s.turn / 2)); bird.plant('.L', c, .0008, .0012 - z, q); bird.plant('.R', -c, .0008, .0012 + z, q); } else for (const S of ['.L', '.R']) bird.tuck(S, .3, .3, .8);
    bird.blink(blink(t));
  }
  const set = { idle: {}, watch: { watch: 1 }, special: { prey: 1, beat: 1 }, fly: { fly: 1 }, dive: { fly: 1, dive: 1 } };
  return { ...bird, s, prey, G, update, setAction(n) { Object.assign(s, { fly: 0, prey: 0, beat: 0, watch: 0, dive: 0 }, set[n]); } };
}

export function create({ scene, camera, layout, sites, rng: R, sound, ripple }) {
  const m = buildModel({ stage: false }), { group, s, G } = m, trk = tracker(m, [['head', 0, .078, .012], ['chest', 0, .055, .003], ['body', 0, .03, -.003], ['tail', 0, .002, -.03], ['jaw', 0, .073, .04]]);
  const spray = createSpray(scene, 48), leg = new Leg(), reeds = sites.kingfisherReeds.map(([x, y, z]) => { const [nx, nz] = layout.shoreNormal(x, z); return { p: V(x, y, z), nx, nz, yaw: yawTo(nx, nz) }; });
  const v = V(), v2 = V(), O = V(), O2 = V(), vel = V(), plunge = V(); group.rotation.order = 'YXZ';
  let at = 0, state = 'perch', T = 5, yaw = reeds[0].yaw, face = yaw, slope = 0, bank = 0, tries = 0, away = 0, bobT = 2, watch = 0;
  group.position.copy(reeds[0].p);
  const side = () => reeds[at].yaw + (R() < .5 ? -1 : 1) * (.35 + R() * .5); // the perch runs along the bank: the feet stay square to it while the body turns
  face = yaw = side();
  // where the player will find it: the nearest reed, with a strong preference for one ahead
  function best(P, not) { const p = P.pos, h = P.heading, lead = P.speed > .4 ? 30 : 5; /* a canoe under way finds it ahead, a resting one close by */ let b = 0, bs = 1e9; for (let i = 0; i < reeds.length; i++) { if (i === not) continue; const dx = reeds[i].p.x - p.x, dz = reeds[i].p.z - p.z, d = Math.hypot(dx, dz), ahead = (dx * -Math.sin(h) + dz * -Math.cos(h)) / (d || 1); const sc = d - ahead * lead + (d < 3.5 ? 40 : 0); if (sc < bs) { bs = sc; b = i; } } return b; }
  function spark(p) { // low and fast over the water, away from the canoe and out of sight round the bend
    const r = reeds[at], tx = -r.nz, tz = r.nx, k = (r.p.x - p.x) * tx + (r.p.z - p.z) * tz > 0 ? 1 : -1; let x = r.p.x + r.nx * 1.8, z = r.p.z + r.nz * 1.8, dx = tx * k, dz = tz * k;
    for (let i = 0; i < 18; i++) { x += dx; z += dz; const sh = layout.shore(x, z); if (sh > -1.4) { const [nx, nz] = layout.shoreNormal(x, z); x += nx * (sh + 1.4); z += nz * (sh + 1.4); } if (i === 7) O2.set(x, .35, z); }
    v2.set(x, .5, z); leg.go(group.position, v.set(r.nx * 4 + dx * 3, -1.2, r.nz * 4 + dz * 3), O2, O.copy(v2).sub(O2).setY(0).setLength(11), group.position.distanceTo(O2) / 9); plunge.copy(v2); state = 'flee'; s.prey = 0; sound('kingfisher', group.position, .8); }
  function arrive(i) { at = i; const r = reeds[i], sgn = R() < .5 ? 1 : -1; let x = r.p.x + r.nx * 2 - r.nz * sgn * 11, z = r.p.z + r.nz * 2 + r.nx * sgn * 11; const sh = layout.shore(x, z); if (sh > -1) { const [nx, nz] = layout.shoreNormal(x, z); x += nx * (sh + 1); z += nz * (sh + 1); }
    group.position.set(x, .45, z); face = side(); v.set(r.p.x - x, 0, r.p.z - z).setLength(8); leg.go(group.position, v, r.p, O.set(-r.nx * .8, 1.1, -r.nz * .8), 1.7); state = 'return'; a.visible = 1; group.visible = true; sound('kingfisher', group.position, .5); }
  const a = { group, size: .13, special: false, visible: 1, points: trk.points, facing: trk.facing, state: () => state,
    update(dt, t, env) {
      spray.update(dt); const P = env.player, p = P.pos, r = reeds[at], d = Math.hypot(p.x - r.p.x, p.z - r.p.z); T -= dt; let F = 0, dive = 0;
      if (state === 'perch') {
        group.position.copy(r.p); bobT -= dt; if (bobT < 0) bobT = 1.2 + R() * 2.6; const b = bobT < .32 ? Math.sin(bobT / .32 * PI) : 0; s.bob = b; watch = damp(watch, T < 3.2 ? 1 : 0, 6, dt); yaw = turn(yaw, face, 9, dt); if (R() < dt * .12) face = side();
        if (d < 12 && P.speed > .3 && T > 3.2) G.at(clamp(wrap(yawTo(p.x - r.p.x, p.z - r.p.z) - yaw), -1.4, 1.4), .05, .5);                            // keeps an eye on the canoe
        if (d < 4 && (P.speed > .25 || P.noise > .12) || d < 2 || d < 10 && P.noise > .62) { window.game?.fled?.('The kingfisher'); spark(p); }
        else if (d > 75) { const b = best(P, -1); if (b !== at && Math.hypot(reeds[b].p.x - p.x, reeds[b].p.z - p.z) > 22) { at = b; group.position.copy(reeds[b].p); face = yaw = side(); T = 4; } }
        if (state === 'perch' && T < 0) { const b = d > 22 && P.noise < .15 ? best(P, -1) : at; if (b !== at && Math.hypot(reeds[b].p.x - p.x, reeds[b].p.z - p.z) < d - 14) spark(p); /* fishes near the canoe, not down the channel */ else if (d > 70) T = 5; else { tries++; const k = .9 + R() * .5, w = (R() - .5) * .7; plunge.set(r.p.x + r.nx * k - r.nz * w, 0, r.p.z + r.nz * k + r.nx * w); v.set(r.nx * 1.1, 1.0, r.nz * 1.1); leg.go(r.p, v, plunge, O.set(r.nx * .6, -5.5, r.nz * .6), .62); state = 'dive'; } }
      } else if (state === 'dive') { F = 1; dive = 1; leg.update(dt); vel.copy(leg.vel); group.position.copy(leg.pos); if (leg.done) { state = 'under'; T = .55; group.visible = false; a.visible = 0; ripple(plunge.x, plunge.z, .3, .8); spray.burst(plunge.x, plunge.z, 1.15); sound('plop', plunge, .7); } }
      else if (state === 'under') { group.visible = false; if (T < 0) { a.visible = 1; group.visible = true; s.prey = tries % 2 || R() < .5 ? 1 : 0; spray.burst(plunge.x, plunge.z, .8); ripple(plunge.x, plunge.z, .22, .5); face = side(); leg.go(plunge, v.set(r.nx * .4, 2.6, r.nz * .4), r.p, O.set(-r.nx * .7, .9, -r.nz * .7), .95); state = 'return'; } }
      else if (state === 'return') { F = 1; leg.update(dt); vel.copy(leg.vel); group.position.copy(leg.pos); if (leg.done) { group.position.copy(r.p); if (s.prey > .5) { state = 'feed'; T = 9.5; } else { state = 'perch'; T = 5 + R() * 5; } } }
      else if (state === 'feed') { group.position.copy(r.p); yaw = turn(yaw, face, 9, dt); s.beat = T > 1.2 ? 1 : 0; s.crest = 1; if (d < 3.2 && P.speed > .3 || d < 9 && P.noise > .7) { window.game?.fled?.('The kingfisher'); spark(p); s.beat = 0; } else if (T < 0) { s.prey = 0; s.beat = 0; s.crest = 0; state = 'perch'; T = 9 + R() * 6; } }
      else if (state === 'flee') { F = 1; leg.update(dt); vel.copy(leg.vel); group.position.copy(leg.pos); if (leg.done) { if (leg.b.distanceToSquared(plunge) > .01) leg.go(group.position, vel, plunge, O.copy(vel), group.position.distanceTo(plunge) / 11); else { state = 'gone'; T = 9 + R() * 5; a.visible = 0; } } }
      else if (state === 'gone') { group.visible = false; if (T < 0) { const b = best(P, d < 2.5 || P.noise > .3 ? at : -1), q = reeds[b].p, e = Math.hypot(q.x - p.x, q.z - p.z); if (e < 6 && (e < 2.5 || P.speed > .25 || P.noise > .15)) T = 2; else arrive(b); /* comes back as soon as the canoe lies still */ } }
      if (F) { const sp = Math.hypot(vel.x, vel.z); if (sp > .5 && !dive) { const h = Math.atan2(vel.x, vel.z), dy = wrap(h - yaw); yaw = turn(yaw, h, 14, dt); bank = damp(bank, clamp(-dy * 2, -.9, .9), 10, dt); } if (dive) yaw = turn(yaw, r.yaw, 10, dt); slope = damp(slope, dive ? clamp(-Math.atan2(vel.y, Math.max(sp, .4)), -.6, 1.3) : clamp(-vel.y * .12, -.5, .3), dive ? 14 : 8, dt); } else { slope = damp(slope, 0, 14, dt); bank = damp(bank, 0, 14, dt); }
      s.fly = damp(s.fly, F, F ? 22 : 14, dt); s.dive = damp(s.dive, dive, 9, dt); s.watch = state === 'perch' ? watch : damp(s.watch, 0, 6, dt);
      s.turn = F ? 0 : clamp(wrap(r.yaw - yaw), -1.1, 1.1); group.rotation.set(slope, yaw, bank); a.special = state === 'feed' && T > .3 && T < 9; a.size = lerp(.13, .2, s.fly);
      if (group.visible) { m.lod(.14, a.dist ?? 20, camera.fov); m.update(dt, t); }
    } };
  return [a];
}
