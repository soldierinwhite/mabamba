// African jacana: chestnut, gold and blue, strolling over the lily pads on absurd toes. Raises its wings; flutters off with dangling legs.
import { THREE, V, Loft, Tube, skin, coat, wings, tail, bill, eyes, foot, patch, span, assemble, gaze, tracker, createSpray, Leg, yawTo, turn, wrap, mixc, clamp, lerp, smooth, damp, rng, quality } from './birdkit.js';
import { blinker, wob } from './kit.js';

const CHEST = '#5a2310', CHEST2 = '#7f3616', DARK = '#35140a', WHITE = '#f2ede1', GOLD = '#dd9a1c', GOLD2 = '#f0c04a', BLACK = '#0d0b0e', BLUE = '#7fb2dc', LEG = '#6f7d84', PI = Math.PI, U1 = .01;
export const LEN = { a: .073, b: .078 };

export function buildModel({ stage = true } = {}) {
  const bird = assemble({ name: 'jacana',
    radius: .45, leg: { at: [.017, .142, -.008], ...LEN },
    joints: { body: { at: [0, .155, -.015], parent: 'root' }, chest: { at: [0, .175, .035], parent: 'body' }, neck: { at: [0, .200, .068], parent: 'chest' }, neck2: { at: [0, .222, .074], parent: 'neck' }, head: { at: [0, .240, .078], parent: 'neck2' }, jaw: { at: [0, .2435, .098], parent: 'head' }, tail: { at: [0, .146, -.115], parent: 'body' },
      'wing.L': { at: [.026, .184, .028], parent: 'chest', mirror: true }, 'arm.L': { at: [.026 + .045 * .92, .184, .028 - .045 * .38], parent: 'wing.L', mirror: true }, 'hand.L': { at: [.026 + .045 * .92 + .056 * .94, .184, .0109 + .056 * .34], parent: 'arm.L', mirror: true } },
    feather: { trans: .6, rough: .62, ao: .45 }, horn: { iris: '#3a1c0c', pupil: .55, lid: '#7f8fa0' },
    build(P, H) {
      const body = new Loft([[25.05, 11.0, 24.05, 10.9, .42], [25.8, 10.4, 23.5, 10.4, .84], [26.25, 9.2, 23.0, 9.7, 1.10], [26.1, 7.8, 22.4, 9.0, 1.15], [25.0, 6.5, 21.4, 8.6, 1.08], [23.3, 5.5, 19.9, 8.4, 1.18], [21.5, 4.0, 17.8, 8.7, 1.6], [20.2, 1.6, 15.1, 8.4, 2.45], [19.7, -1.3, 13.0, 6.0, 3.2], [19.0, -4.5, 12.1, 2.4, 3.45], [17.8, -8.0, 12.2, -2, 3.0], [16.2, -11, 13.0, -6.5, 2.1], [14.9, -13, 13.7, -10.4, 1.0]], U1);
      const bb = span([[2.7, 'head'], [4, 'neck2'], [5.3, 'neck'], [7, 'chest'], [8.8, 'body'], [11, 'body'], [11.9, 'tail']]);
      const col = (q, ph) => { const a = Math.abs(ph), stripe = q < 1.6 ? .75 : q < 5.5 ? lerp(1.12, .72, smooth(1.6, 5, q)) : .72 * (1 - smooth(5.4, 6.6, q));
        if (q < 6.6 && a < stripe) return BLACK; if (q > .75 && q < 3.2 && a > lerp(1.18, 1.0, smooth(1.5, 3, q)) && a < lerp(1.52, 1.35, smooth(1, 3, q))) return BLACK;                       // nape stripe, line through the eye
        const e = q + .5 * (1 - smooth(1.1, 2.1, a)); if (e < 4.9) return WHITE; if (e < 7.3 && q < 7.4) return mixc(WHITE, GOLD, smooth(4.9, 6.2, e)); return a > 1.35 ? CHEST : CHEST2; };
      skin(P, body, { bones: bb, color: col, nu: 18, nv: 34, inset: .0018 });
      coat(P, body, { q0: .35, q1: 12, gap: q => q < 1.6 ? .0019 : q < 5.5 ? .0030 : .0072, bones: bb, ruffle: .16, paint(q, ph, p) { const a = Math.abs(ph), c = col(q, ph), grow = smooth(.3, 6, q), body = smooth(5.6, 7.6, q), n = Math.sin(p.x * 900 + p.z * 500) * .5 + .5;
        if (q < 2.05 && q > 1.1 && Math.abs(a - 1.36) < .20) return null; if (q < 1.35 && a < .8) return null;                                  // eye, and the bare shield
        const chest = c === CHEST || c === CHEST2;
        return { c: chest ? mixc(c, DARK, n * .3) : c, tip: chest ? '#96491f' : c === BLACK ? '#23222c' : c === WHITE ? null : mixc(c, GOLD2, .6), tipAt: .82, len: lerp(lerp(.006, .013, grow), .030, body), wid: lerp(lerp(.0032, .0062, grow), .0145, body), lift: lerp(.0008, .0018, body), stand: q > 5 && q < 7 ? .04 : 0 }; } });
      for (const s of [1, -1]) { const S = s > 0 ? '.L' : '.R', th = new Tube([[1.5 * s, 15.6, -.8, 1.5], [1.7 * s, 14, -.8, 1.55], [1.7 * s, 12.2, -.8, 1.15], [1.7 * s, 10.6, -.8, .7], [1.7 * s, 9.4, -.8, .42]], U1), w = () => ['hip' + S, 1]; skin(P, th, { bones: w, color: () => CHEST, nu: 10, nv: 8, inset: .0014 }); coat(P, th, { q0: .1, q1: 3.8, gap: .0062, bones: w, paint: () => ({ c: CHEST, tip: '#96491f', tipAt: .8, len: .018, wid: .0095, lift: .0015 }) }); }
      tail(P, { at: [0, .143, -.117], dir: [0, -.22, -1], up: [0, 1, -.22], n: 8, len: i => .042 - i * i * .008, wid: .015, root: .3, closed: .09, open: .45, paint: () => ({ c: CHEST, tip: CHEST2, tipAt: .6 }) });
      const fold = new Loft([[19.9, 4.2, 16.0, 6.9, 2.0], [20.25, 1.6, 14.8, 5.8, 2.95], [20.0, -1.5, 13.9, 3.2, 3.5], [19.3, -5.0, 13.5, -.4, 3.55], [18.1, -8.4, 13.5, -4.4, 3.05], [16.6, -11.4, 13.4, -8.4, 2.2], [15.2, -13.8, 13.2, -11.8, 1.3], [14.1, -15.8, 13.2, -14.6, .5]], U1);
      wings(P, { shoulder: [.026, .184, .028], arm: .045, fore: .056, hand: .036, thick: .0075, fold, cover: 18, tipAngle: .28, prim: { n: 10, len: t => t < .75 ? lerp(.075, .105, t / .75) : lerp(.105, .090, (t - .75) / .25), wid: .0195 }, sec: { n: 11, len: t => lerp(.070, .074, t), wid: .0205 }, tert: 3, closed: .92,
        lay: { less: [.06, .30], med: .42, great: .56, sec: [.88, .78], prim: [.80, .97], phi: [.45, 1.55], secPhi: [.45, 1.45] },
        paint: (k, i) => k === 'prim' ? { c: mixc(CHEST, DARK, .35), tip: '#1c100c', tipAt: .82 } : k === 'sec' || k === 'tert' ? { c: CHEST2, tip: k === 'tert' ? '#96491f' : '#3a1a10', tipAt: k === 'tert' ? .9 : .9 } : k[0] === 'u' ? { c: mixc(CHEST, CHEST2, .5), tip: '#96491f', tipAt: .8 } : { c: mixc(CHEST, CHEST2, .45), tip: '#9c5025', tipAt: .82 } });
      // blue bill and the shield that runs up over the forehead
      const tipc = mixc(BLUE, '#4f6f8e', .7), B2 = (q, k) => mixc(BLUE, tipc, smooth(k, k + 2, q));
      bill(H, new Loft([[25.12, 10.7, 24.38, 10.7, .40], [25.08, 11.3, 24.36, 11.3, .32], [24.95, 12.1, 24.34, 12.1, .24], [24.75, 12.9, 24.26, 12.9, .17], [24.46, 13.55, 24.12, 13.5, .10], [24.12, 13.9, 24.07, 13.87, .012]].map(r => [...r, .3]), U1), { bone: 'head', rough: .35, color: (q, ph) => Math.abs(ph) > 2.6 ? '#9a7a80' : B2(q, 2.4) });
      bill(H, new Loft([[24.44, 10.6, 23.86, 10.6, .37], [24.41, 11.3, 23.90, 11.3, .29], [24.38, 12.1, 23.97, 12.1, .21], [24.29, 12.9, 24.02, 12.9, .13], [24.13, 13.55, 24.06, 13.55, .02]].map(r => [...r, .7]), U1), { bone: 'jaw', rough: .35, color: q => B2(q, 1.6) });
      patch(H, body, { q0: .02, q1: 2.35, phi: () => 0, half: q => .78 * Math.sqrt(Math.max(.02, 1 - (q / 2.4) ** 2.6)), h: .0019, color: mixc(BLUE, '#a9cde8', .35), rough: .42, nu: 13, nv: 16 });
      for (const s of [1, -1]) skin(H, new Tube([[.27 * s, 24.78, 11.55, .015], [.285 * s, 24.74, 11.75, .045], [.25 * s, 24.7, 11.95, .015]], U1), { bones: () => ['head', 1], color: () => '#1b2a38', nu: 6, nv: 5, rough: .9 });
      eyes(H, { at: [.00985, .2478, .0985], r: .0029, out: [1, .08, .38], squash: .45, lidRing: '#15121a', ringR: 1.2 });
      const h = .142; for (const s of [1, -1]) { const S = s > 0 ? '.L' : '.R', x = .017 * s; skin(H, new Tube([[x, h - LEN.a + .024, -.008, .0036], [x, h - LEN.a + .006, -.008, .0030], [x, h - LEN.a, -.008, .0036]]), { bones: () => ['hip' + S, 1], color: () => LEG, nu: 8, nv: 8, rough: .5, mode: 2 });
        skin(H, new Tube([[x, h - LEN.a + .001, -.008, .0036], [x, h - LEN.a - .010, -.008, .0027], [x, h - LEN.a - .05, -.008, .0024], [x, h - LEN.a - LEN.b, -.008, .0030]]), { bones: () => ['ankle' + S, 1], color: () => LEG, nu: 8, nv: 14, rough: .5, mode: 2 });
        foot(H, { at: [x, h - LEN.a - LEN.b, -.008], bone: 'foot' + S, color: LEG, clawColor: '#4a4a48', nu: 7, toes: [{ a: 0, len: .066, r: .0021, claw: .016, hook: -.05 }, { a: .52, len: .058, r: .0020, claw: .015, hook: -.05 }, { a: -.52, len: .058, r: .0020, claw: .015, hook: -.05 }, { a: PI + .1 * s, len: .030, r: .0021, claw: .044, hook: -.12 }].map(t => ({ ...t, arch: .05, drop: -.0004 })) }); }
    } });
  const { b, group, rig } = bird, G = gaze(rng(31), { yaw: .8, pitch: .25, every: 1.3, rate: 20 }), blink = blinker(1, 3.8);
  /* s.feet: ground targets in group space, set by walk() below. s.phase advances with distance walked */
  const s = { fly: 0, raise: 0, peck: 0, step: 0, phase: 0, alert: 0, ph: 0, ground: 0 }, q = new THREE.Quaternion(), ey = new THREE.Euler(), STRIDE = .16;
  function update(dt, t) {
    const F = s.fly, P = 1 - F, R = s.raise; s.ph += dt * 38; const g = G.update(dt), st = Math.sin(s.ph), w = 1 - Math.max(s.peck, R * .6), mv = clamp(s.step * 4);
    const thrust = Math.sin(s.phase * 4 * PI) * mv, peck = s.peck;                                   // the head bobs twice per stride
    b.body.rotation.set(lerp(wob(t, .6) * .015 + peck * .42 - R * .16 - s.alert * .14, .22, F), Math.sin(s.phase * 2 * PI) * .05 * mv, Math.sin(s.phase * 2 * PI) * .04 * mv); b.body.position.set(0, rig.rest.body.y - .010 + Math.abs(Math.sin(s.phase * 2 * PI)) * .003 * mv - peck * .022 + R * .008 + s.alert * .006 - F * st * .012, rig.rest.body.z);
    const br = Math.sin(t * 3.4) * .01; b.chest.rotation.x = br; b.chest.scale.setScalar(1 + br * .6);
    const up = s.alert * .3 + R * .15; b.neck.rotation.set(peck * 1.05 + thrust * .20 - up * .4 + F * .35, g.yaw * .3 * w, 0); b.neck2.rotation.set(peck * .75 - thrust * .12 - up * .3 + F * .1, g.yaw * .3 * w, 0); b.head.rotation.set(peck * -.45 - thrust * .09 + up * .6 + g.pitch * w - F * .5, g.yaw * .5 * w, g.roll * .6 * w);
    b.jaw.rotation.x = Math.max(0, Math.sin(t * 9)) * .16 * peck + R * .10 * (.5 + .5 * Math.sin(t * 13));
    const open = Math.max(smooth(0, .7, F), smooth(0, .75, R));
    bird.wing(open, Math.max(F * .8, R * .7), lerp(lerp(.1, 1.18 + Math.sin(t * 2.2) * .03, smooth(.25, 1, R)), .15 + st * .95, F), lerp(R * .12, Math.sin(s.ph - .9) * .5, F), F * Math.cos(s.ph) * .3 - R * .10, 0, F * -.15 * Math.cos(s.ph) + R * .03);
    b.tail.rotation.x = -.05 - R * .3 + F * .1 + wob(t, 1.1) * .03;
    for (const S of ['.L', '.R']) { const k = S === '.L' ? 1 : -1;
      if (F > .5) { const sw = Math.sin(t * 7 + k) * .08; bird.tuck(S, .85 + sw, .15, .7); continue; }          // legs trail and dangle
      const p = (s.phase + (k > 0 ? 0 : .5)) % 1, sw = p < .4 ? p / .4 : 0, z = p < .4 ? lerp(-.5, .5, smooth(0, 1, sw)) : lerp(.5, -.5, (p - .4) / .6), lift = Math.sin(sw * PI) * .028 * mv; // swing, then stance
      ey.set(Math.sin(sw * PI) * .75 * mv, .12 * k, 0); q.setFromEuler(ey); bird.plant(S, .017 * k, s.ground + .0026 + lift, .012 + z * STRIDE * .6 * mv + (1 - mv) * k * .012, q); }
    bird.blink(blink(t));
  }
  return { ...bird, s, G, update, STRIDE, setAction(n) { Object.assign(s, { fly: 0, raise: 0, peck: 0, step: 0 }, { special: { raise: 1 }, fly: { fly: 1 }, peck: { peck: 1 }, walk: { step: .3, phase: .2 } }[n]); } };
}

const PADY = .022;
export function create({ scene, camera, layout, sites, rng: R, sound, ripple }) {
  const birds = [], homes = sites.jacanas.map(([x, z]) => ({ x, z })), near = [], near2 = [];
  const pads = (x, z, r, out) => { const f = window.game?.flora?.padsNear; if (f) f(x, z, r, out); else out.length = 0; return out; };
  const crowded = (me, x, z) => birds.some(o => o !== me && Math.hypot(o.pos.x - x, o.pos.z - z) < .8);
  const landing = (h, me, o) => { for (let r = 3; r < 12; r += 3) { pads(h.x, h.z, r, near2); for (let k = 0; k < 8 && near2.length; k++) { const c = near2[R() * near2.length | 0]; if (c.r > .12 && layout.shore(c.x, c.z) < -.8 && !crowded(me, c.x, c.z)) { o.x = c.x; o.z = c.z; return o; } } } o.x = h.x + (R() - .5) * 2; o.z = h.z + (R() - .5) * 2; return o; };
  for (let i = 0; i < 3; i++) {
    const m = buildModel({ stage: false }), { group, s, G } = m, trk = tracker(m, [['head', 0, .245, .09], ['neck', 0, .205, .07], ['chest', 0, .16, .05], ['body', 0, .15, -.03], ['tail', 0, .145, -.14], ['foot.L', .017, 0, .03]]);
    const pos = V(), goal = V(), next = V(), leg = new Leg(), vel = V(), v = V(), v2 = V(), me = { pos }; birds.push(me); group.rotation.order = 'YXZ'; G.next = i;
    let home = i, state = 'stand', T = 1 + i, yaw = R() * 6, bank = 0, slope = 0, raiseIn = 9 + i * 11, pecks = 0, steps = 0, first = true, sp = 0, show = 0;
    const pick = () => { // a new place to stroll to, a few leaves away
      const h = homes[home]; pads(h.x, h.z, 6, near); const c = near.length ? near[R() * near.length | 0] : null; c && layout.shore(c.x, c.z) < -.6 ? goal.set(c.x, 0, c.z) : goal.set(h.x + (R() - .5) * 2.4, 0, h.z + (R() - .5) * 2.4); steps = 3 + (R() * 4 | 0); step(); };
    const step = () => { pads(pos.x, pos.z, 1.15, near); let b = null, bs = pos.distanceTo(goal) - .05; for (const c of near) { const d = Math.hypot(c.x - goal.x, c.z - goal.z), own = Math.hypot(c.x - pos.x, c.z - pos.z); if (own > .15 && d < bs && !crowded(me, c.x, c.z)) { bs = d; b = c; } } if (b) next.set(b.x + (R() - .5) * b.r * .5, 0, b.z + (R() - .5) * b.r * .5); else if (near.length) { state = 'stand'; T = .5 + R(); return; } else next.copy(goal); state = 'walk'; };
    const flee = (P, d) => { let b = -1, bs = -1e9; for (let k = 0; k < homes.length; k++) { if (k === home) continue; const h = homes[k], e = Math.hypot(h.x - P.pos.x, h.z - P.pos.z), l = Math.hypot(h.x - pos.x, h.z - pos.z); const sc = (e > 12 ? 40 : 0) - l - birds.filter(o => o !== me && o.home === k).length * 25; if (sc > bs) { bs = sc; b = k; } }
      home = me.home = b; landing(homes[b], me, goal); goal.y = PADY; const D = Math.hypot(goal.x - pos.x, goal.z - pos.z) || 1; v.set((goal.x - pos.x) / D * 4, Math.min(2.4, 9 / Math.max(1.6, D / 6)), (goal.z - pos.z) / D * 4); v2.set(v.x * .6, -.9, v.z * .6); leg.go(group.position, v, goal, v2, Math.max(1.6, D / 6)); state = 'fly'; sound('jacana', pos, .9); sound('flap', pos, .5); };
    me.home = i;
    const a = { group, size: .3, special: false, visible: 1, points: trk.points, facing: trk.facing, state: () => state, force: n => { if (n === 'raise') raiseIn = 0; if (n === 'fly') { state = 'flee'; } },
      update(dt, t, env) {
        if (first) { first = false; landing(homes[home], me, pos); pos.y = PADY; group.position.copy(pos); next.copy(pos); }
        const P = env.player, d = Math.hypot(P.pos.x - pos.x, P.pos.z - pos.z); T -= dt; raiseIn -= dt; show -= dt; let peck = 0, want = 0, F = 0, raise = 0, alert = 0;
        if (state !== 'fly') {
          if (d < 7 && P.speed > 1.1 || d < 2.6 && P.speed > .3 || d < 9 && P.noise > .68 || state === 'flee') { if (state !== 'flee' && d < 12) window.game?.fled?.('The jacana'); flee(P, d); }
          else if (d < 13 && P.speed > .7 && state !== 'raise') { alert = 1; G.at(clamp(wrap(yawTo(P.pos.x - pos.x, P.pos.z - pos.z) - yaw), -1.4, 1.4), 0, .4); if (state === 'walk') T = 1; }
          else if (raiseIn < 0 && state !== 'raise' && d < 70) { state = 'raise'; T = 4.6; raiseIn = 24 + R() * 20; sound('jacana', pos, .8); }
        }
        if (state === 'walk') { const dx = next.x - pos.x, dz = next.z - pos.z, l = Math.hypot(dx, dz); const h = yawTo(dx, dz), off = Math.abs(wrap(h - yaw)); yaw = turn(yaw, h, 5, dt); want = alert ? .0 : off > 1 ? .06 : .24; if (l < .05) { ripple(pos.x, pos.z, .16, .12); if (--steps <= 0 || pos.distanceTo(goal) < .3) { state = 'peck'; pecks = 1 + (R() * 3 | 0); T = .9; } else step(); } else if (sp > .01) { const k = Math.min(1, sp * dt / l); pos.x += dx * k; pos.z += dz * k; } }
        else if (state === 'peck') { const u = 1 - T / .9; peck = smooth(.1, .4, u) * smooth(1, .65, u); if (T < 0) { if (--pecks > 0) T = .9; else { state = 'stand'; T = 1 + R() * 3; } } }
        else if (state === 'stand') { if (T < 0) R() < .3 ? (state = 'peck', pecks = 1 + (R() * 2 | 0), T = .9) : pick(); }
        else if (state === 'raise') { raise = T > .5 && T < 4.3 ? 1 : 0; if (T < 0) { state = 'stand'; T = 1.5; } }
        else if (state === 'fly') { F = 1; const u = leg.update(dt); vel.copy(leg.vel); pos.copy(leg.pos); pos.y = Math.max(PADY, pos.y); const h = Math.atan2(vel.x, vel.z), dy = wrap(h - yaw); yaw = turn(yaw, h, 8, dt); bank = damp(bank, clamp(-dy * 2, -.6, .6), 6, dt); slope = damp(slope, clamp(-vel.y * .1, -.3, .2) - smooth(.85, 1, u) * .35, 6, dt); if (leg.done) { state = 'raise'; T = 1.7; ripple(pos.x, pos.z, .4, .4); raiseIn = Math.max(raiseIn, 12); } }
        if (state !== 'fly') { pos.y = PADY; bank = damp(bank, 0, 10, dt); slope = damp(slope, 0, 10, dt); }
        sp = damp(sp, want, 7, dt); s.step = sp; s.phase = (s.phase + sp * dt / m.STRIDE) % 1; s.fly = damp(s.fly, F, 12, dt); s.raise = damp(s.raise, raise, raise ? 6 : 5, dt); s.peck = damp(s.peck, peck, 14, dt); s.alert = damp(s.alert, alert, 6, dt);
        group.position.copy(pos); group.rotation.set(slope, yaw, bank); a.special = s.raise > .7; a.size = lerp(.3, .42, Math.max(s.raise, s.fly)); m.lod(.32, a.dist ?? 20, camera.fov); m.update(dt, t);
      } };
    me.a = a; group.position.set(homes[i].x, PADY, homes[i].z);
    me.out = a;
  }
  return birds.map(b => b.out);
}
