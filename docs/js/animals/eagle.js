// African fish eagle on the dead tree by Fig island. Calls with the head thrown back, circles, stoops on a fish and eats it on the perch.
import { THREE, V, Loft, Tube, skin, coat, wings, tail, bill, eyes, foot, patch, span, assemble, gaze, fish, PERCH, tracker, createSpray, Leg, yawTo, turn, wrap, mixc, clamp, lerp, smooth, damp, rng, quality } from './birdkit.js';
import { blinker, wob } from './kit.js';

const WHITE = '#ebe7dc', CREAM = '#d9d0bd', RUFOUS = '#642a12', RUFOUS2 = '#83411f', BLACK = '#15110e', BROWN = '#2e211a', YELLOW = '#e8a91c', HORN = '#23262b';
const ragged = (p, s = 38) => Math.sin(p.x * s * 2.1 + p.y * s) * Math.sin(p.y * s * 1.7 - p.z * s * 1.3) * .5;

export function buildModel({ stage = true } = {}) {
  const bird = assemble({ name: 'eagle',
    radius: 1.5, leg: { at: [.052, .25, -.005], a: .135, b: .125 },
    joints: { body: { at: [0, .25, -.04], parent: 'root' }, chest: { at: [0, .40, -.01], parent: 'body' }, neck: { at: [0, .49, .03], parent: 'chest' }, head: { at: [0, .583, .055], parent: 'neck' }, jaw: { at: [0, .575, .115], parent: 'head' }, tail: { at: [0, .135, -.15], parent: 'body' },
      'wing.L': { at: [.07, .445, .005], parent: 'chest', mirror: true }, 'arm.L': { at: [.07 + .166, .445, -.063], parent: 'wing.L', mirror: true }, 'hand.L': { at: [.07 + .166 + .226, .445, .019], parent: 'arm.L', mirror: true } },
    feather: { trans: .55, rough: .7 }, horn: { iris: '#4a2a12', pupil: .52, lid: '#d9b56a' },
    build(P, H) {
      const body = new Loft([[.603, .142, .562, .138, .017], [.628, .124, .548, .134, .030], [.645, .088, .536, .114, .040], [.641, .044, .518, .098, .045], [.612, .004, .486, .096, .050], [.566, -.024, .443, .104, .062], [.505, -.054, .383, .114, .080], [.435, -.086, .313, .108, .091], [.355, -.118, .243, .086, .091], [.275, -.146, .188, .046, .078], [.205, -.162, .152, -.005, .056], [.155, -.172, .128, -.062, .034], [.118, -.180, .108, -.125, .014]]);
      const bb = span([[2.2, 'head'], [4.2, 'neck'], [6.2, 'chest'], [8.2, 'body'], [11, 'body'], [11.8, 'tail']]);
      const col = (q, ph, p) => { const a = Math.abs(ph), r = ragged(p) * 1.1, w = lerp(6.3, 7.0, smooth(.8, 2.6, a)); if (q + r * .7 < w) return a < .7 && q > 4.6 ? mixc(WHITE, CREAM, .5) : WHITE;
        if (q > 11.2) return WHITE; return a < 1.25 ? mixc(BLACK, BROWN, .5 + r) : mixc(RUFOUS, RUFOUS2, .5 + r); };
      skin(P, body, { bones: bb, color: col, nu: 20, nv: 34, inset: .006 });
      const gape = (q, a) => q < 1.15 && a > .6 && a < 2.5;
      coat(P, body, { q0: .25, q1: 12, gap: q => q < 1.6 ? .0062 : q < 3 ? .0085 : q < 5 ? .0125 : .0175, bones: bb, ruffle: .16, paint(q, ph, p) { const a = Math.abs(ph); if (gape(q, a) || (q < 1.75 && Math.abs(a - 1.2) < .42)) return null;
        const c = col(q, ph, p), white = c === WHITE || q < 6; const neck = smooth(2.4, 5, q) * (1 - smooth(6, 7.5, q));
        return { c, tip: white ? (q > 4.8 ? '#f3efe6' : null) : a < 1.25 ? '#3b2c22' : '#94512b', tipAt: .86, len: lerp(q < 1.8 ? .017 : q < 3 ? .027 : .052, .07, smooth(3, 6, q)) , wid: q < 1.8 ? .009 : q < 3 ? .013 : lerp(.017, .036, smooth(4.2, 7, q)), lift: q < 2 ? .0018 : .0025 + neck * .003, stand: neck * .05 }; } });
      // feathered thighs
      for (const s of [1, -1]) { const S = s > 0 ? '.L' : '.R', th = new Tube([[.045 * s, .275, .0, .045], [.052 * s, .23, .0, .048], [.053 * s, .175, 0, .037], [.052 * s, .13, 0, .026], [.052 * s, .092, 0, .017], [.052 * s, .070, 0, .012]]), w = span([[2.4, 'hip' + S], [3.5, 'ankle' + S]]);
        skin(P, th, { bones: w, color: () => RUFOUS, nu: 12, nv: 10, inset: .004 }); coat(P, th, { q0: .1, q1: 4.8, gap: q => lerp(.014, .009, q / 5), bones: w, paint: (q, ph, p) => ({ c: mixc(RUFOUS, RUFOUS2, .5 + ragged(p)), tip: '#94512b', tipAt: .86, len: lerp(.05, .024, q / 5), wid: .02, lift: .004 }) }); }
      tail(P, { at: [0, .142, -.150], dir: [0, -.93, -.38], up: [0, .38, -.93], n: 12, len: i => .245 - i * i * .02, wid: .052, root: .30, closed: .10, open: .62, droop: .006, paint: () => ({ c: WHITE }) });
      const fold = new Loft([[.505, -.02, .42, .095, .078], [.475, -.062, .345, .108, .099], [.405, -.103, .262, .085, .108], [.322, -.138, .178, .035, .103], [.232, -.172, .098, -.028, .086], [.13, -.202, .03, -.095, .06], [.03, -.232, -.04, -.165, .036], [-.075, -.262, -.105, -.225, .014]]);
      wings(P, { shoulder: [.07, .445, .005], arm: .18, fore: .24, hand: .17, thick: .022, fold, cover: 26, tipAngle: .12,
        prim: { n: 10, len: t => t < .7 ? lerp(.34, .47, t / .7) : lerp(.47, .36, (t - .7) / .3), wid: .068, finger: t => t > .35 ? .7 : 1 }, sec: { n: 13, len: t => lerp(.29, .315, t), wid: .072 }, tert: 4, closed: .8,
        lay: { less: [.05, .25], med: .36, great: .49, sec: [.74, .62], prim: [.70, .985] },
        paint: (k, i, r) => k === 'less' ? { c: mixc(RUFOUS, BLACK, clamp((r < 1 ? .5 : .1) - (i - .3) * .5)), tip: r < 1 ? '#7a4222' : '#965430', tipAt: .8 } : k === 'umed' || k === 'uless' ? { c: mixc(RUFOUS, RUFOUS2, (i * 5.1) % 1), tip: '#94512b', tipAt: .85 } : k === 'ugreat' ? { c: mixc(BLACK, RUFOUS, .35) } : k === 'med' ? { c: BLACK, tip: '#6b4c38', tipAt: .86 } : { c: mixc(BLACK, BROWN, .35), tip: k === 'great' ? '#5f4636' : '#4a372b', tipAt: k === 'great' ? .88 : .955 } });
      // bill: yellow cere and face, slate hook
      const mouth = '#b5564a', up = new Loft([[.606, .122, .570, .112, .021], [.604, .140, .5695, .132, .0175], [.6035, .153, .5690, .150, .0155], [.598, .168, .5685, .166, .0125], [.586, .182, .564, .179, .0095], [.570, .1905, .5535, .1835, .006], [.555, .190, .546, .185, .003], [.5435, .1865, .543, .186, .0006]]), low = new Loft([[.5725, .112, .556, .112, .0175], [.5715, .135, .5555, .132, .0145], [.5705, .153, .5565, .150, .0118], [.5695, .167, .559, .164, .0085], [.5665, .177, .563, .175, .002]]);
      for (const S of [up, low]) for (const r of S.s) { for (const k of [0, 2]) r[k] = .5735 + (r[k] - .5735) * .84 + (S === low ? .0016 : 0); for (const k of [1, 3]) r[k] = .125 + (r[k] - .125) * .93; r[4] *= .9; }
      const cere = (q, a) => mixc(YELLOW, HORN, smooth(2.05, 2.35, q + (a < .6 ? -.15 : .1)));
      bill(H, up, { bone: 'head', nu: 18, nv: 30, rough: .3, color: (q, ph) => { const a = Math.abs(ph); return a > 2.5 ? mouth : mixc(cere(q, a), '#4b5058', smooth(3, 5, q) * .4); } });
      bill(H, low, { bone: 'jaw', nu: 16, nv: 16, rough: .32, color: (q, ph) => Math.abs(ph) < .5 ? mouth : cere(q + .4, 1.4) });
      for (const s of [1, -1]) skin(H, new Tube([[.0140 * s, .590, .143, .0005], [.0148 * s, .5885, .146, .0024], [.0142 * s, .586, .149, .0005]]), { bones: () => ['head', 1], color: () => '#2b1a08', nu: 8, nv: 6, rough: .8 });
      // bare yellow skin from cere to eye
      for (const side of [1, -1]) { patch(H, body, { q0: .1, q1: 1.95, side, phi: q => lerp(1.45, 1.16, smooth(.2, 1.3, q)), half: q => .60 * (1 - smooth(.6, 1.7, q)) + .12, color: mixc(YELLOW, '#d08f1c', .35), h: .0016, nv: 14 }); }
      eyes(H, { at: [.0365, .6005, .1085], r: .0098, out: [1, .06, .42], squash: .55, lidRing: '#c79a34', ringR: 1.3 });
      for (const s of [1, -1]) { const S = s > 0 ? '.L' : '.R'; skin(H, new Tube([[.052 * s, .09, 0, .0125], [.052 * s, .06, 0, .0118], [.052 * s, .02, 0, .012], [.052 * s, -.008, 0, .0125]]), { bones: () => ['ankle' + S, 1], color: () => YELLOW, nu: 12, nv: 12, rough: .5, mode: 2 });
        foot(H, { at: [.052 * s, -.004, 0], bone: 'foot' + S, color: C2, clawColor: '#14130f', toes: [{ a: 0, arch: .16, len: .066, r: .0082, claw: .028, hook: .8 }, { a: .5, arch: .16, len: .056, r: .0078, claw: .026, hook: .8 }, { a: -.5, arch: .16, len: .056, r: .0078, claw: .026, hook: .8 }, { a: PI, arch: .2, len: .042, r: .0085, claw: .032, hook: .8 }] }); }
    } });
  const { b, group, rig } = bird, G = gaze(rng(4), { yaw: 1.15, pitch: .3, every: 2.2, rate: 14 }), blink = blinker(2, 4.5), prey = fish(.26, { back: '#2f3628', side: '#7d8470', belly: '#b7b199' }); prey.visible = false; group.add(prey);
  if (stage) group.add(new THREE.Mesh(new THREE.CylinderGeometry(.17, .2, 1.4, 24).translate(0, -.7, 0), new THREE.MeshStandardMaterial({ color: '#8d8272', roughness: .95 })));
  // s: what the bird is doing, blended by whoever drives it
  const s = { fly: 0, flap: 0, glide: 1, legs: 0, call: 0, eat: 0, fan: .1, bank: 0, pitch: 0, tuck: 0, ph: 0, prey: 0, look: null }, q = new THREE.Quaternion();
  function update(dt, t) {
    const F = s.fly, P = 1 - F; s.ph += dt * lerp(12.5, 15, s.legs) * (s.flap > .02 ? 1 : .3); const g = G.update(dt), breathe = Math.sin(t * 1.9) * .012, st = Math.sin(s.ph), eatBob = s.eat * (.5 + .5 * Math.sin(t * 3.1)) * smooth(-.4, .3, Math.sin(t * .9));
    const pitch = lerp(.04 + wob(t, .5) * .02 + s.eat * .78 - s.call * .22, 1.34 - s.legs * .72 + s.pitch, F);
    b.body.rotation.set(pitch, 0, 0); b.body.position.set(wob(t, .31) * .006 * P, rig.rest.body.y - (.066 + s.eat * .02) * P + F * -.02 - s.flap * st * .035 * F, rig.rest.body.z - s.eat * .03 * P);
    b.chest.rotation.x = breathe * P + s.eat * .34; b.chest.scale.setScalar(1 + breathe * .8 * P);
    const back = s.call * (.95 + .08 * Math.sin(t * 7)), gy = g.yaw * (1 - Math.max(s.call, s.eat)) * lerp(1, .35, F), gp = g.pitch * (1 - Math.max(s.call, s.eat)) * lerp(1, .5, F);
    b.neck.rotation.set(-back * .75 + s.eat * (.62 - eatBob * .42) + gp * .3 - F * .52, gy * .42, 0); b.head.rotation.set(-back * .85 + s.eat * (.14 - eatBob * .5) + gp * .7 - F * .62 + F * s.legs * .4, gy * .58, g.roll * P * .6 * (1 - s.call));
    b.jaw.rotation.x = -.07 + Math.max(s.call * (.38 + .14 * Math.sin(t * 19)), s.eat * .3 * (1 - eatBob)); bird.u.uPuff.value = s.call * .05 + .01;
    const open = smooth(0, .8, F), amp = s.flap, up = .12 + amp * (st * .62 + .08) + (1 - amp) * (.05 + wob(t, .9) * .025), hand = amp * (Math.sin(s.ph - 1) * .55 - .05) + (1 - amp) * .10 - s.tuck * .15;
    bird.wing(open * (1 - s.tuck * .34) * (1 - amp * .10 * smooth(.1, .9, Math.cos(s.ph))), s.fan, up + s.tuck * .28, hand, amp * Math.cos(s.ph) * .22 - .04, s.tuck * .25, lerp(.10, -.12 * Math.cos(s.ph), amp));
    b.tail.rotation.x = lerp(.02 * wob(t, .7), .20 - s.legs * .5, F); b.tail.rotation.y = F * s.bank * .2;
    if (F < .5) { q.identity(); bird.plant('.L', .056, .011, .0, q); bird.plant('.R', -.056, .011, .0, q); }
    else for (const S of ['.L', '.R']) { const k = s.legs, o = Math.sin(t * 9 + (S === '.L' ? 0 : 2)) * .03; bird.tuck(S, lerp(.30, -1.9, k) + o, lerp(.2, .35, k), lerp(.7, -.35, k)); }
    prey.visible = s.prey > .5; if (prey.visible) { if (F < .5) { prey.position.set(.03, .022, .072); prey.rotation.set(0, 1.9 + Math.sin(t * 3) * .05, -1.4); } else { group.updateWorldMatrix(true, false); b.root.updateMatrixWorld(true); b['foot.L'].getWorldPosition(W1); b['foot.R'].getWorldPosition(W2); W1.add(W2).multiplyScalar(.5); group.worldToLocal(W1); prey.position.copy(W1).y -= .03; prey.rotation.set(-.1, Math.sin(t * 13) * .06, 0); } }
    bird.blink(blink(t));
  }
  const set = { idle: {}, call: { call: 1 }, special: { eat: 1, prey: 1 }, glide: { fly: 1, fan: .8 }, fly: { fly: 1, flap: 1, fan: .4 }, strike: { fly: 1, flap: .6, legs: 1, fan: 1, prey: 1 }, stoop: { fly: 1, tuck: 1, fan: 0 } };
  return { ...bird, s, prey, G, update, setAction(n) { Object.assign(s, { fly: 0, flap: 0, legs: 0, call: 0, eat: 0, fan: .05, bank: 0, tuck: 0, prey: 0 }, set[n]); } };
}
const C2 = YELLOW, PI = Math.PI, W1 = V(), W2 = V();

export function create({ scene, camera, layout, sites, rng: R, sound, ripple }) {
  const m = buildModel({ stage: false }), { group, s, G } = m, trk = tracker(m, [['head', 0, .60, .09], ['chest', 0, .46, .02], ['body', 0, .30, -.03], ['tail', 0, .02, -.2], ['wing.L', .09, .36, -.05], ['wing.R', -.09, .36, -.05]]), tip = [m.b['hand.L'], m.b['hand.R']];
  const spray = createSpray(scene, 130), leg = new Leg(), PERCH = V(...sites.deadTree.perch), C = V(sites.eagleWater.x + 1, 15, sites.eagleWater.z + 2), RAD = 17, W = V(sites.eagleWater.x, .02, sites.eagleWater.z), v = V(), v2 = V(), O = V(), home = yawTo(60 - PERCH.x, 22 - PERCH.z);
  group.rotation.order = 'YXZ'; group.position.copy(PERCH); group.rotation.y = home;
  let state = 'perch', T = 9, yaw = home, face = home, bank = 0, slope = 0, speed = 0, callT = 0, nextCall = 5, ang = 0, rad = RAD, fled = false, look = 3, caught = false, stage = 0, eaten = 0;
  const vel = V();
  const cry = () => { callT = 2.6; sound('eagle', group.position, 1); };
  const enter = (n, t) => { state = n; T = t; };
  function launch(scared) { caught = false; s.prey = 0; fled = scared; v.set(Math.sin(yaw) * 5, 1.2, Math.cos(yaw) * 5); // fall forward off the perch, then climb into the circle
    ang = Math.atan2(PERCH.z - C.z, PERCH.x - C.x) + 1.1; v2.set(C.x + Math.cos(ang) * RAD, C.y - 2, C.z + Math.sin(ang) * RAD); leg.go(group.position, v, v2, O.set(-Math.sin(ang) * 8.5, .8, Math.cos(ang) * 8.5), 3.6); enter('launch', 0); }
  function stoop() { const tx = .35, tz = .937, d = 11.5; O.set(-tx * d, -.4, -tz * d); v2.copy(W); leg.go(group.position, vel, v2, O, Math.max(1.7, group.position.distanceTo(W) / 12.5)); enter('stoop', 0); }
  const a = { group, size: .72, special: false, visible: 1, points: trk.points, facing: trk.facing,
    update(dt, t, env) {
      spray.update(dt); const p = env.player.pos, d = Math.hypot(p.x - group.position.x, p.z - group.position.z), noise = env.player.noise, near = d < 125; T -= dt; callT -= dt; nextCall -= dt;
      let F = 1, flap = 0, legs = 0, tuck = 0, fan = .45, call = callT > 0 ? smooth(0, .3, callT) * smooth(2.6, 2.2, callT) : 0, eat = 0;
      if (state === 'perch' || state === 'eat' || state === 'settle') {
        F = 0; group.position.copy(PERCH); vel.set(0, 0, 0); bank = damp(bank, 0, 6, dt); slope = damp(slope, 0, 6, dt); yaw = turn(yaw, face, 3, dt);
        if ((look -= dt) < 0 && state === 'perch') { look = 6 + R() * 6; const to = yawTo(p.x - PERCH.x, p.z - PERCH.z); face = d < 90 ? home + clamp(wrap(to - home), -1.5, 1.5) * (.35 + R() * .6) : home + (R() - .5) * .8; if (d < 90) G.at(clamp(wrap(to - face), -1.3, 1.3), -.1, 2 + R() * 2); } // shifts on the snag, and gives the canoe a look
        if (d < 34 && noise > .3 && callT < 0) G.at(clamp(wrap(yawTo(p.x - PERCH.x, p.z - PERCH.z) - yaw), -1.3, 1.3), .35, 1.2);    // looks down at whoever is splashing
        if (state === 'eat') { eat = smooth(0, 1, 13 - T); if (T < 1.2) eat *= T / 1.2; eaten += dt; if (T <= 0) { s.prey = 0; caught = false; enter('perch', 9 + R() * 6); nextCall = 2; } }
        else if (state === 'settle') { if (T <= 0) { if (caught) { eaten = 0; enter('eat', 13); } else enter('perch', 13 + R() * 8); } }
        else { if (nextCall < 0) { cry(); nextCall = 11 + R() * 9; } if (T <= 0) { if (near) launch(false); else T = 6; } }
        if (d < 17 && noise > .55 && state !== 'eat') { launch(true); window.game?.fled?.('The fish eagle'); }
      } else {
        const heading = Math.atan2(vel.x, vel.z);
        if (state === 'circle') { ang += 8.6 / rad * dt; rad = damp(rad, RAD, .3, dt); const y = C.y + Math.sin(t * .35) * 1.6; v.set(C.x + Math.cos(ang) * rad, y, C.z + Math.sin(ang) * rad); vel.copy(v).sub(group.position).divideScalar(Math.max(dt, .001)); group.position.lerp(v, 1 - Math.exp(-6 * dt)); vel.clampLength(0, 10);
          flap = smooth(.55, .8, Math.sin(t * .55)); fan = .75; if (nextCall < 0) { cry(); nextCall = 9 + R() * 6; }
          if (T <= 0 && fled && (d < 26 && noise > .35)) T = 4; else if (T <= 0) { // start the stoop from the far side of the circle, flying the right way
            const w = wrap(Math.atan2(vel.x, vel.z) - Math.atan2(-.35, -.937)); if (fled) { fled = false; home1(); } else if (Math.abs(w) < 1.0 && group.position.distanceTo(W) > 16) stoop(); } }
        else { const u = leg.update(dt); group.position.copy(leg.pos); vel.copy(leg.vel);
          if (state === 'launch') { flap = 1; fan = .5; if (leg.done) enter('circle', fled ? 9 : 7 + R() * 4); }
          if (state === 'stoop') { tuck = smooth(.02, .2, u) * (1 - smooth(.62, .8, u)); legs = smooth(.66, .84, u); fan = legs; flap = legs * .35;
            if (leg.done) { s.prey = 1; caught = true; spray.burst(W.x, W.z, 3.2, vel.x * .35, vel.z * .35); ripple(W.x, W.z, 1.4, 1); sound('splash', W, .8); stage = 0; leg.go(group.position, v.copy(vel).multiplyScalar(.7).setY(2.2), v2.set(W.x - 1.5, 5.2, W.z - 13), O.set(5, 1.4, -2.5), 2.6); enter('carry', 0); } }
          if (state === 'carry') { flap = 1; legs = stage ? smooth(.72, .92, u) : .45 * (1 - u); fan = .4 + legs * .6; if (leg.done) { if (!stage) { stage = 1; leg.go(group.position, vel, PERCH, O.set(-.7, 1.5, 1.6), 3.6); } else { group.position.copy(PERCH); yaw = heading; face = home; enter('settle', 1.3); sound('flap', PERCH, .4); } } } }
        if (state !== 'settle') { const h2 = Math.atan2(vel.x, vel.z), sp = Math.hypot(vel.x, vel.z), dy = wrap(h2 - yaw); yaw = turn(yaw, h2, sp > 1 ? 7 : 2, dt); bank = damp(bank, clamp(-dy * 5.5, -1, 1) * (1 - legs * .8), 3 + legs * 5, dt); slope = damp(slope, clamp(-Math.atan2(vel.y, Math.max(sp, 3)) * .8, -.7, 1.05), 5, dt); } }
      const k = (key, x, r) => { s[key] = damp(s[key], x, r, dt); };
      k('fly', F, F ? 9 : 6); k('flap', flap, 4); k('legs', legs, 7); k('tuck', tuck, 5); k('fan', F ? fan : .04, 5); k('eat', eat, 5); s.call = call; s.bank = bank; s.pitch = 0;
      group.rotation.set(slope, yaw, bank);
      a.special = state === 'stoop' && leg.t > .4 || state === 'carry' && caught || caught && state === 'settle' || state === 'eat' && eaten < 9;
      a.size = lerp(.72, 1.15, s.fly); m.lod(1, a.dist ?? 50, camera.fov); m.update(dt, t);
    } };
  function home1() { leg.go(group.position, vel, PERCH, O.set(-.7, 1.5, 1.6), Math.max(3.2, group.position.distanceTo(PERCH) / 6)); stage = 1; caught = false; enter('carry', 0); }
  a.debug = { go: n => { if (n === 'stoop') { launch(false); leg.t = leg.T - .01; } T = 0; }, get state() { return state; } };
  return [a];
}
