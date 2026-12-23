// Guereza colobus: a troop in the fig trees. Black, with a white cape, a white beard and a tail like a bell rope. They sit, feed, groom, and leap.
import * as THREE from 'three';
import { clamp, damp, smooth, lerp, angleDelta, noise2, rng, quality } from '../shared.js';
import { ell, ball, cone, chain, mirror, makeRig, wob, blinker, feathers } from './kit.js';
import { sculpt, repaint, melt, LV, coat, merge, flip, eyePair, blades, dress, pixel, Limb, spring, V } from './coat.js';

// ---------- anatomy: modelled sitting on a bough, origin on top of the wood under the seat (metres) ----------
const TY = [.075, -.045, -.17, -.295, -.42, -.54, -.65];
const JOINTS = {
  hips: { at: [0, .10, -.03] }, spine: { at: [0, .215, -.015], parent: 'hips' }, chest: { at: [0, .335, .012], parent: 'spine' }, neck: { at: [0, .445, .038], parent: 'chest' }, head: { at: [0, .495, .062], parent: 'neck' }, jaw: { at: [0, .520, .090], parent: 'head' }, 'lid.L': { at: [.0205, .5615, .1205], parent: 'head', mirror: true },
  'a1.L': { at: [.072, .390, .025], parent: 'chest', mirror: true }, 'a2.L': { at: [.162, .262, .010], parent: 'a1.L', mirror: true }, 'a3.L': { at: [.215, .116, .055], parent: 'a2.L', mirror: true },
  'l1.L': { at: [.055, .105, -.005], parent: 'hips', mirror: true }, 'l2.L': { at: [.128, .200, .180], parent: 'l1.L', mirror: true }, 'l3.L': { at: [.105, .032, .070], parent: 'l2.L', mirror: true },
  t1: { at: [0, TY[0], -.115], parent: 'hips' }, t2: { at: [0, TY[1], -.172], parent: 't1' }, t3: { at: [0, TY[2], -.185], parent: 't2' }, t4: { at: [0, TY[3], -.190], parent: 't3' }, t5: { at: [0, TY[4], -.192], parent: 't4' }, t6: { at: [0, TY[5], -.193], parent: 't5' },
};
const cache = {}; let sculpted;
function shapes(rig) { // the sculpting is shared by the adults and the white baby
  if (sculpted) return sculpted;
  const E = 'head', torso = [
    ell([0, .125, -.030], [.092, .085, .085], { bone: 'hips', k: .05 }), ell([0, .225, -.018], [.088, .105, .076], { bone: 'spine', k: .05 }), ell([0, .345, .010], [.084, .095, .070], { bone: 'chest', k: .05 }), cone([0, .425, .026], .056, [0, .500, .056], .046, { bone: 'neck', k: .03 }),
    mirror([ell([.066, .385, .018], [.036, .045, .040], { bone: 'a1.L', k: .03 }), cone([.05, .110, .0], .062, [.095, .160, .10], .046, { bone: 'l1.L', k: .03 })]),
    chain([[0, .085, -.095, .032], [0, .03, -.150, .021], [0, TY[1], -.172, .016], [0, TY[2], -.185, .014], [0, TY[3], -.190, .013], [0, TY[4], -.192, .012], [0, TY[6], -.193, .007]], { bones: ['t1', 't1', 't2', 't3', 't4', 't5'], k: .006 }),
  ];
  const head = [
    ell([0, .567, .070], [.049, .049, .053], { bone: E, k: .02 }), ell([0, .553, .098], [.041, .040, .028], { bone: E, k: .015 }), cone([-.020, .5755, .1165], .0085, [.020, .5755, .1165], .0085, { bone: E, k: .012 }),
    ell([0, .5285, .1220], [.0245, .0205, .0225], { bone: E, k: .013 }), cone([0, .562, .1225], .0065, [0, .541, .1435], .0098, { bone: E, k: .009 }), ell([0, .5365, .1420], [.0155, .0065, .0075], { bone: E, k: .006 }), ell([0, .5220, .1400], [.0165, .0060, .0070], { bone: E, k: .006 }),
    mirror([ball([.0205, .5615, .1240], .0100, { sub: true, k: .005 }), ball([.0068, .5345, .1500], .0030, { sub: true, k: .003 }), ell([.030, .5440, .1080], [.013, .015, .012], { bone: E, k: .012 }), ell([.0500, .5600, .062], [.006, .013, .010], { bone: E, k: .004 })]),
    cone([-.020, .5155, .1430], .0014, [.020, .5155, .1430], .0014, { sub: true, k: .002 }), ell([0, .5080, .1180], [.0190, .0085, .0210], { bone: 'jaw', k: .005 }), ell([0, .5085, .1370], [.0125, .0055, .0060], { bone: 'jaw', k: .004 }),
  ];
  const arm = [
    chain([[.074, .385, .024, .034], [.128, .310, .016, .027], [.162, .262, .011, .0215], [.187, .192, .031, .0195], [.213, .124, .053, .0125]], { bones: ['a1.L', 'a1.L', 'a2.L', 'a2.L'], k: .012 }), ell([.219, .094, .060], [.0165, .025, .0085], { bone: 'a3.L', k: .008 }),
    // four long hooked fingers and no thumb, like a hand of bananas
    [-1.5, -.5, .5, 1.5].map(i => chain([[.219 + i * .0080, .078, .062, .0055], [.219 + i * .0096, .046, .070, .0049], [.219 + i * .0096, .022, .062, .0043], [.219 + i * .0090, .010, .046, .0032]], { bone: 'a3.L', k: .0015 })),
  ], leg = [
    chain([[.070, .125, .040, .055], [.105, .170, .120, .044], [.126, .197, .172, .030], [.120, .130, .135, .0265], [.107, .045, .078, .0150]], { bones: ['l1.L', 'l1.L', 'l2.L', 'l2.L'], k: .015 }),
    chain([[.105, .026, .064, .0150], [.106, .016, .120, .0135], [.107, .012, .165, .0125]], { bone: 'l3.L', k: .008 }), [-1.5, -.5, .5, 1.5].map(i => chain([[.107 + i * .0070, .013, .170, .0058], [.107 + i * .0098, .010, .200, .0050], [.107 + i * .0104, -.006, .220, .0040]], { bone: 'l3.L', k: .0015 })), chain([[.092, .014, .110, .0075], [.074, .012, .140, .0060], [.066, .000, .155, .0045]], { bone: 'l3.L', k: .004 }),
  ];
  const o = { rig };
  return sculpted = { torso: sculpt(torso, { cell: LV(.0165, .0140, .0115), spread: .03, ...o }), head: sculpt(head, { cell: LV(.0062, .0050, .0038), spread: .008, ...o }), arm: sculpt(arm, { cell: LV(.0088, .0076, .0054), spread: .012, ...o }), leg: sculpt(leg, { cell: LV(.0105, .0086, .0064), spread: .012, ...o }), low: quality.level ? sculpt([...torso, arm[0], leg[0], flipPrims([arm[0], leg[0]])], { cell: LV(.02, .0185, .0165), spread: .025, ...o }) : null };
}
const flipPrims = l => mirror(l).filter((_, i) => i & 1);
const eyeD = (x, y, z) => Math.hypot(Math.abs(x) - .0205, y - .5615, z - .1215);
// how far a point of the head lies inside the bare face mask (1 = skin)
const mask = (x, y, z) => smooth(1.08, .94, Math.hypot(x / .0365, (y - .5465) / .0370)) * smooth(.088, .098, z);

function geometry(baby) {
  const key = baby ? 'baby' : 'adult'; if (cache[key]) return cache[key];
  const rig = makeRig(JOINTS), S = shapes(rig), rand = rng(baby ? 9 : 8), C = new THREE.Color(), tmp = new THREE.Color();
  const black = new THREE.Color(baby ? '#c9c4b9' : '#111013'), white = new THREE.Color(baby ? '#d2cdc2' : '#c6c1b5'), skin = new THREE.Color(baby ? '#8d6f66' : '#37322f');
  const isTail = (y, z) => z < -.13 && y < .02, tuft = y => smooth(-.20, -.30, y);
  const color = (c, x, y, z) => { c.copy(black); const n = noise2(x * 70 + 9, y * 70 + z * 50) - .5; if (isTail(y, z)) c.lerp(white, tuft(y + n * .05)); else c.multiplyScalar(1 + n * .5); };
  // white brow band, cheeks and beard round the face; black cap
  const headColor = (c, x, y, z) => { const n = noise2(x * 160 + 5, y * 160 + z * 90) - .5, r = Math.hypot(x / .0365, (y - .5465) / .0370), low = smooth(.605, .588, y + n * .008 + (z < .07 ? (.07 - z) * 1.2 : 0)) * smooth(.045, .062, z + (y < .545 ? .02 : 0)); c.copy(black).lerp(white, clamp(low)); const m = mask(x, y, z); c.lerp(skin, m); if (m > .4) { c.multiplyScalar(1 + n * .5); if (y < .53 && z > .125) c.lerp(C.set(baby ? '#7d5c55' : '#26211f'), .6); } if (eyeD(x, y, z) < .0125) c.set('#0e0b0a'); };
  const limbColor = (c, x, y, z) => { c.copy(bareLimb(x, y, z) ? skin : black); if (bareLimb(x, y, z)) c.multiplyScalar(.6); };
  const bareLimb = (x, y, z) => (Math.abs(x) > .185 && y < .118) || (y < .024 && z > .05 && Math.abs(x) > .05);
  const paint = repaint;
  const comb = (x, y, z) => isTail(y, z) ? [0, -1, 0] : y < .26 && z > .03 ? [x, -1, -.2] : [x * 2, -1, -.35];
  const headComb = (x, y, z) => { const dx = x, dy = y - .5465; return z > .085 || y < .54 ? [dx * 26, dy * 20 - .25, -.75] : [x * 6, -.35, -1]; };
  const tg = coat(paint(S.torso, color), { comb, rough: .75 }), hg = coat(paint(S.head, headColor), { comb: headComb, len: (x, y, z) => 1 - mask(x, y, z), rough: (x, y, z) => mask(x, y, z) > .5 ? .5 : .75, hair: (x, y, z) => 1 - mask(x, y, z) }), [ag, lg] = [S.arm, S.leg].map(g => coat(paint(g, limbColor), { comb, len: (x, y, z) => bareLimb(x, y, z) ? 0 : 1, rough: (x, y, z) => bareLimb(x, y, z) ? .5 : .75, hair: (x, y, z) => bareLimb(x, y, z) ? 0 : 1 }));
  const shell = S.low ? coat(paint(S.low, (c, x, y, z) => bareLimb(x, y, z) ? limbColor(c, x, y, z) : color(c, x, y, z)), { comb, len: (x, y, z) => bareLimb(x, y, z) ? 0 : isTail(y, z) ? .5 : (Math.abs(x) > .125 || (Math.abs(x) > .085 && z > .05) ? .55 : 1) }) : null;
  const eyes = eyePair(rig, [1, -1].map(s => ({ at: [s * .0205, .5615, .1205], dir: [s * .20, -.02, 1], bone: 'head', lid: s > 0 ? 'lid.L' : 'lid.R', open: .34, low: .95, color: baby ? '#7a5d55' : '#231e1c' })), .0082, { iris: '#4a2610', pupilSize: .46, rim: '#120a06' });
  // the cape: long silky white hair hung in a U from the shoulders, down the flanks and round the small of the back
  const extra = [], capeN = LV(320, 620, 1150), U = [[.082, .425, -.005, 'chest'], [.100, .375, -.030, 'chest'], [.104, .315, -.050, 'spine'], [.102, .250, -.066, 'spine'], [.092, .185, -.085, 'hips'], [.066, .140, -.103, 'hips'], [.030, .122, -.112, 'hips'], [0, .118, -.114, 'hips']];
  for (let i = 0; i < capeN; i++) { const q = rand() * (U.length - 1.001), k = q | 0, f = q - k, a = U[k], b = U[k + 1], s = i & 1 ? 1 : -1, j = () => (rand() - .5), x = lerp(a[0], b[0], f), z = lerp(a[2], b[2], f), side = 1 - q / 7;
    extra.push({ at: [s * (x + j() * .010), lerp(a[1], b[1], f) + j() * .03, z + j() * .016], dir: [s * (.30 * side + j() * .30), -1, -.28 - .25 * (1 - side) + j() * .3], up: [s * side, .2, -.5], len: (baby ? .07 : lerp(.155, .235, Math.sin(q / 7 * Math.PI))) * (.72 + rand() * .5), wid: .0040, lift: .22, dark: .78, color: C.copy(white).multiplyScalar(.82 + rand() * .3).clone(), index: rig.index(a[3]), soft: .62 }); }
  // the tail tuft: a bell of white hair over the last forty centimetres
  const tn = LV(240, 500, 950), tb = ['t3', 't4', 't5', 't6']; for (let i = 0; i < tn; i++) { const y = lerp(-.235, TY[6], Math.pow(rand(), .85)), a = rand() * 6.283, k = y > TY[3] ? 0 : y > TY[4] ? 1 : y > TY[5] ? 2 : 3, w = Math.sin(clamp((-y - .2) / .48) * Math.PI * .85 + .25); extra.push({ at: [Math.cos(a) * .010, y, -.191 + Math.sin(a) * .010], dir: [Math.cos(a) * (.34 + .25 * rand()), -1, Math.sin(a) * (.34 + .25 * rand())], up: [Math.cos(a), .3, Math.sin(a)], len: (baby ? .05 : .085 + .075 * w) * (.7 + rand() * .55), wid: .0040, lift: .30, dark: .8, color: C.copy(white).multiplyScalar(.8 + rand() * .3).clone(), index: rig.index(tb[k]), soft: .42 }); }
  // beard and cheeks
  const bn = LV(180, 340, 640), hd = rig.index('head'); for (let i = 0; i < bn; i++) { const a = -Math.PI * .5 + (rand() - .5) * Math.PI * 1.62, cx = Math.cos(a), cy = Math.sin(a), side = Math.abs(cx), low = clamp(-cy); extra.push({ at: [cx * (.038 + rand() * .008), .545 + cy * (.036 + rand() * .008), .096 - rand() * .024 + low * .006], dir: [cx * 1.0, cy * .8 - .30, -.55 * side + (rand() - .5) * .3], up: [cx * .2, .2, 1], len: lerp(.026, .040, side * smooth(-.6, .3, -cy)) * (1 + low * .75) * (.7 + rand() * .55), wid: .0026, lift: .22, dark: .82, color: C.copy(white).multiplyScalar(.82 + rand() * .3).clone(), index: hd, soft: .06 }); }
  for (let i = extra.length - 1; i > 0; i--) { const j = rand() * (i + 1) | 0, t = extra[i]; extra[i] = extra[j]; extra[j] = t; }
  const root = merge([tg.clone(), hg.clone(), lg.clone(), flip(lg, rig), ag.clone(), flip(ag, rig)]);
  const blade = blades(root, LV(620, 1500, 3200), rand, (x, y, z, n, c) => {
    if (y > .50 && z > -.02 && Math.abs(x) < .06) { headColor(tmp, x, y, z); if (mask(x, y, z) > .1) return null; const cap = y > .59; return { len: (cap ? .015 : .024) * (.7 + rand() * .6), wid: .0022, lift: cap ? .5 : .4, color: tmp.clone(), soft: .02, dark: .8 }; }
    if (isTail(y, z)) return { len: .03 * (.7 + rand() * .6), wid: .003, lift: .3, soft: .2 }; const arm = Math.abs(x) > .095; return { len: (arm ? .030 : .046) * (.7 + rand() * .6), wid: .0036, lift: .34, soft: .25, dark: .7 };
  }, { extra, weight: (x, y, z) => y > .50 && z > -.02 ? 2 : 1 });
  blade.userData.min = 0;
  const body = merge([tg, hg, lg, flip(lg, rig), ag, flip(ag, rig), eyes.lids]);
  return cache[key] = { body, far: melt(body, .024), farAt: 13, shell, blade, eyes, bladeShadow: false };
}
let sprigGeo; // the leaves they eat
const sprig = () => sprigGeo ??= feathers([...Array(6)].map((_, i) => ({ at: [0, .01 * i, 0], dir: [Math.cos(i * 2.1), .7, Math.sin(i * 2.1)], up: [-Math.cos(i * 2.1) * .6, 1, -Math.sin(i * 2.1) * .6], len: .06, wid: .026, color: '#42641f', tip: '#6b8f33', curl: .012, seg: 3 })));
let leafMat;

export function buildModel({ baby = false, seed = 1, scale = baby ? .40 : 1 } = {}) {
  const parts = geometry(baby), rig = makeRig(JOINTS), b = rig.b, group = new THREE.Group(), body = new THREE.Group();
  const D = dress(rig, parts, { length: .024, density: 420, scale: 260, sheen: baby ? [.03, .03, .03] : [.012, .0125, .014], rim: baby ? .6 : 1.4, tip: baby ? 1.05 : 1.3, water: 0 }, { layers: baby ? LV(0, 4, 6) : LV(0, 5, 7), center: [0, .1, 0], radius: 1.15 });
  leafMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide }); const leaf = new THREE.Mesh(sprig(), leafMat); leaf.visible = false; leaf.layers.set(1);
  body.add(rig.root, ...D.meshes, leaf); body.scale.setScalar(scale); group.add(body);
  const arms = ['L', 'R'].map((s, i) => new Limb(rig, [`a1.${s}`, `a2.${s}`, `a3.${s}`], [i ? -.7 : .7, -.3, -.6])), legs = ['L', 'R'].map((s, i) => new Limb(rig, [`l1.${s}`, `l2.${s}`, `l3.${s}`], [i ? -.55 : .55, .55, .7]));
  // act: sit | feed | groom | hug | cling | crouch | fly | roar. lookYaw/lookPitch steer the head. vel is the world velocity, which the cape and tail feel.
  const M = { group, body, rig, D, scale, act: 'sit', lookYaw: 0, lookPitch: 0, vel: V(), fly: 0, crouch: 0, lean: 0, demo: false };
  const ACT = { idle: 'feed', special: 'fly' }; M.setAction = a => { M.act = ACT[a] || a; M.demo = true; }; M.setAction('idle'); M.demo = false;
  const s1 = { x: 0, v: 0 }, s2 = { x: 0, v: 0 }, bob = { x: 0, v: 0 }, cur = { pitch: .06, y: 0, hy: 0, hp: 0, jaw: 0, spine: 0 }, wrist = [V(), V()], foot = [V(), V()], tgt = V(), ax = V(), dir = V(), q = new THREE.Quaternion(), hq = new THREE.Quaternion(), eu = new THREE.Euler(), blink = blinker(seed * 1.3, 3.8), flow = V().set(0, -1, 0), want = V();
  [1, -1].forEach((s, i) => { wrist[i].set(s * .10, .10, .16); foot[i].set(s * .105, .032, .07); });
  const hq2 = new THREE.Quaternion(), damp2 = (a, b, dt) => damp(a, b, 6, dt); let turned = 1.05;
  M.update = (dt, t) => {
    let A = M.act; const S = seed * 7.3;
    if (M.demo && A === 'fly') { const c = (t % 2.2) / 2.2; M.crouch = c < .32 ? Math.sin(c / .32 * Math.PI) : c > .82 ? 1 - (c - .82) / .18 : 0; M.fly = clamp((c - .32) / .5); const air = M.fly > 0 && M.fly < 1; body.position.y = air ? 4 * .8 * M.fly * (1 - M.fly) : 0; M.vel.set(0, air ? 4.2 - 8.4 * M.fly : 0, air ? 5 : 0); if (!air) A = 'crouch'; }
    const fly = A === 'fly', f = fly ? M.fly : 0, feed = A === 'feed', cyc = (t * .24 + seed * .37) % 1, reach = feed ? smooth(.04, .20, cyc) * smooth(.36, .22, cyc) : 0, eat = feed ? smooth(.30, .42, cyc) * smooth(1, .93, cyc) : 0;
    // trunk: upright on the bough; stretched level in the leap, swinging the feet forward to land
    const pitchTo = fly ? lerp(1.30, .35, smooth(.45, 1, f)) : A === 'crouch' ? .55 * M.crouch + .12 : A === 'groom' ? .30 : A === 'roar' ? -.10 : A === 'cling' ? .02 : .15 + reach * .10 + M.lean; cur.pitch = damp(cur.pitch, pitchTo, fly ? 13 : 5, dt);
    spring(bob, A === 'crouch' ? -M.crouch * .075 : 0, 150, 13, dt); const br = Math.sin(t * 1.7 + S);
    b.hips.position.set(0, rig.rest.hips.y + bob.x + (fly ? .06 : 0), rig.rest.hips.z + (fly ? 0 : cur.pitch * .02)); b.hips.rotation.set(cur.pitch * .72, 0, wob(t, .4, S) * .012);
    b.spine.rotation.set(cur.pitch * .16 + (A === 'groom' ? .15 : fly ? 0 : .10), wob(t, .23, S) * .06, 0); b.chest.rotation.set(cur.pitch * .10 + br * .010 + (A === 'groom' ? .12 : 0), wob(t, .29, S + 2) * .07 + reach * -.25, 0); b.chest.scale.set(1 + br * .010, 1, 1 + br * .014);
    cur.hy = damp(cur.hy, clamp(M.lookYaw, -1.35, 1.35) * (1 - eat * .4), 4.5, dt); cur.hp = damp(cur.hp, clamp(M.lookPitch, -.7, .8) + (A === 'groom' || A === 'hug' ? .28 : 0) + eat * .10, 4, dt); const total = b.hips.rotation.x + b.spine.rotation.x + b.chest.rotation.x, lvl = -total * (fly ? .82 : .9);
    b.neck.position.copy(rig.rest.neck).add(ax.set(0, fly ? -.012 : -.042, fly ? 0 : .020)); b.neck.rotation.set(lvl * .55 + cur.hp * .35, cur.hy * .4, 0, 'YXZ'); b.head.rotation.set(lvl * .45 + cur.hp * .65 + (A === 'roar' ? -.35 : 0), cur.hy * .6, -cur.hy * .08 + wob(t, .5, S + 4) * .04, 'YXZ');
    const chew = eat * smooth(.42, .5, cyc); cur.jaw = damp(cur.jaw, A === 'roar' ? .42 : chew * (.09 + .09 * Math.sin(t * 13)), 18, dt); b.jaw.rotation.set(cur.jaw, chew * Math.sin(t * 6.5) * .06, 0); b.jaw.position.copy(rig.rest.jaw);
    const k = Math.max(blink(t), 0); for (const s of ['L', 'R']) b['lid.' + s].quaternion.setFromAxisAngle(ax.set(1, 0, s === 'L' ? -.2 : .2).normalize(), k * 1.15);
    // tail and cape hang, swing after the body moves, and stream behind in a leap
    group.getWorldQuaternion(q); want.copy(M.vel).multiplyScalar(-.32); want.y = -1 - M.vel.y * .22; want.applyQuaternion(hq.copy(q).invert()); dir.copy(want).normalize();
    spring(s1, Math.atan2(-dir.z, Math.max(.05, -dir.y)) - b.hips.rotation.x, fly ? 90 : 26, fly ? 11 : 3.2, dt); spring(s2, Math.asin(clamp(dir.x, -.95, .95)) - b.hips.rotation.z + wob(t, .8, S) * .035, fly ? 90 : 26, fly ? 11 : 3.2, dt);
    for (let i = 1; i <= 6; i++) { const w = i === 1 ? .62 : .085, lag = Math.sin(t * 1.25 - i * .7 + S) * .014 * i; b['t' + i].rotation.set(clamp(s1.x, -1.9, 2.1) * w + lag - s1.v * .004 * i, 0, clamp(s2.x, -1.2, 1.2) * w + lag * .6 - s2.v * .004 * i); }
    flow.lerp(want, 1 - Math.exp(-(fly ? 14 : 6) * dt)); D.u.uFlow.value.copy(flow);
    group.updateMatrixWorld(true);
    // hands and feet, in the frame of the animal (y = 0 is the top of the bough)
    const inv = group.matrixWorld;
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, lead = i === (seed | 0) % 2; let rate = 9;
      if (fly) { const a = smooth(0, .22, f), land = smooth(.55, 1, f); ax.set(s * lerp(.10, .20, Math.sin(Math.PI * f)), lerp(.30, .10, land) + .06 * a, lerp(.12, .52, a) - land * .18); rate = 22; tgt.set(s * lerp(.09, .13, Math.sin(Math.PI * f)), lerp(.02, .10, a) - land * .12, lerp(.02, -.36, a) + land * .62); }
      else { tgt.set(s * .135, .030, .035); // feet turned out, gripping the bough on either side
        if (A === 'crouch') { ax.set(s * .095, .045, .215); rate = 14; } else if (feed && lead) { ax.set(s * .10, .13, .19).lerp(wrist2.set(s * .22, .50, .27), reach); if (eat > 0) ax.lerp(wrist2.set(s * .046, .388 + Math.sin(t * 6.5) * .004 * chew, .185), eat); }
        else if (A === 'groom') { const w = Math.sin(t * 5.5 + i * 2) * .014; ax.set(s * (i ? .045 : .070), .235 + w, .165 + w * .6); } else if (A === 'hug') ax.set(s * .055, .21 + br * .003, .175); else if (A === 'cling') { ax.set(s * .15, .40, .13); tgt.set(s * .15, .10, .13); }
        else ax.set(s * .085, .215 + i * .012, .172); }
      wrist[i].lerp(ax, 1 - Math.exp(-rate * dt)); foot[i].lerp(tgt, 1 - Math.exp(-(fly ? 20 : 12) * dt));
      const grip = A === 'crouch' || fly ? -.2 : feed && lead ? lerp(-.35, -1.9, Math.max(eat, reach * .7)) : A === 'cling' ? -1.6 : -.25; hq.setFromEuler(eu.set(grip - total, 0, s * (feed && lead ? -.5 * eat : 0), 'XYZ')); arms[i].solve(tgt.copy(wrist[i]).multiplyScalar(scale).setY(tgt.y + body.position.y).applyMatrix4(inv), false, feed && lead ? wrist2.set(s * .75, -1, -.15) : arms[i].pole, hq);
      turned = A === 'cling' ? 0 : damp2(turned, fly ? 0 : 1.05, dt); hq.setFromEuler(eu.set(-b.hips.rotation.x, 0, 0)).multiply(hq2.setFromEuler(eu.set(fly ? lerp(2.7, -.4, smooth(.35, .85, f)) : .10, s * turned, 0, 'YXZ'))); legs[i].solve(tgt.copy(foot[i]).multiplyScalar(scale).setY(tgt.y + body.position.y).applyMatrix4(inv), false, legs[i].pole, hq);
      if (lead) { leaf.visible = feed && cyc > .19 && cyc < .80; if (leaf.visible) { leaf.position.copy(wrist[i]); leaf.position.y += .055; leaf.position.z += .012; leaf.rotation.set(-.5, t * .1, s * .5); leaf.scale.setScalar(1.15 - eat * smooth(.42, .8, cyc) * .6); } }
    }
  };
  return M;
}
const wrist2 = V();

// ---------- life in the fig trees ----------
export function create({ scene, camera, layout, sites, rng: rand, sound }) {
  const I = layout.ISLAND, G = 9.8, troop = [];
  // the boughs as lines along the top of the wood; scenery.js gives the real limbs (line along the top of the wood)
  const D = [[-.62, .78, 2.4, 2.4], [-.68, -.73, 1.4, 2.9], [.66, -.75, 2.3, 2.6]], real = window.game?.scenery?.boughs;
  const boughs = sites.colobusBranches.map((p, i) => { const [dx, dz, back, fwd] = D[i], l = Math.hypot(dx, dz), r = real?.[i], a = V(), b = V();
    if (r?.a && r?.b) { a.fromArray(r.a); b.fromArray(r.b); } else { a.set(p[0] - dx / l * back, p[1], p[2] - dz / l * back); b.set(p[0] + dx / l * fwd, p[1], p[2] + dz / l * fwd); }
    const out = Math.atan2(p[0] - I.x, p[2] - I.z), side = Math.atan2(b.z - a.z, -(b.x - a.x)), face = Math.abs(angleDelta(side, out)) < Math.PI / 2 ? side : side + Math.PI; return { a, b, len: a.distanceTo(b), face, out }; });
  const spotAt = (k, s, o) => o.lerpVectors(boughs[k].a, boughs[k].b, s);
  // who sits where: bough, place along it, habit
  // Two of them leap for the camera: one over the gap between the western boughs, one along the northern bough, which stands clear against the sky from the west moat.
  const cast = [{ k: 0, s: .16, act: 'feed' }, { k: 0, s: .42, act: 'hug', baby: true }, { k: 2, s: .62, act: 'feed', leaper: true, sky: true }, { k: 0, s: .93, act: 'feed', leaper: true }, { k: 1, s: .13, act: 'groom' }].slice(0, quality.level ? 5 : 4);
  const shared = { roar: 6 + rand() * 10, alarm: 0 }, tmp = V(), from = V();
  cast.forEach((c, i) => {
    const M = buildModel({ seed: i * 1.9 + 1, scale: [1.05, .95, .97, 1, .96][i] }), g = M.group, B = boughs[c.k], st = { mode: 'sit', t: 0, k: c.k, s: c.s, habit: c.act, until: 5 + rand() * 9, gaze: 0, gx: 0, gy: 0, next: c.sky ? 30 : c.leaper ? 14 : 30 + rand() * 40, hops: [], a: V(), b: V(), v: V(), T: 1, rest: 0 };
    spotAt(c.k, c.s, g.position); g.rotation.y = st.yaw = B.face + (rand() - .5) * .5; M.act = c.act === 'groom' ? 'sit' : c.act;
    let kid = null; if (c.baby) { kid = buildModel({ baby: true, seed: 3 }); kid.act = 'cling'; kid.group.rotation.y = Math.PI; g.add(kid.group); for (const n of ['t2', 't3', 't4', 't5', 't6']) kid.rig.b[n].scale.setScalar(.86); }
    const pts = Array.from({ length: 8 }, V), a = { group: g, special: false, visible: 1, size: .75, model: M, state: st, kid };
    const others = (k, s) => troop.some(o => o !== a && o.state.k === k && Math.abs(o.state.s - s) * boughs[k].len < .75);
    // one leap: crouch, spring, land. The flight is a true ballistic arc between the two places.
    const plan = (k, s) => { spotAt(k, s, st.b); st.a.copy(g.position); const d = Math.hypot(st.b.x - st.a.x, st.b.z - st.a.z), h = Math.max(0, st.b.y - st.a.y) + .15 + d * .068 + (c.sky && d > 2 ? .3 : 0), up = Math.sqrt(2 * h / G), dn = Math.sqrt(2 * (h + st.a.y - st.b.y) / G); st.T = up + dn; st.v.set((st.b.x - st.a.x) / st.T, up * G, (st.b.z - st.a.z) / st.T); st.nk = k; st.ns = s; st.big = d; st.head = Math.atan2(st.v.x, st.v.z); st.mode = 'crouch'; st.t = 0; st.dip = d > 2 ? .85 : .42; sound('rustle', g.position.clone(), d > 2 ? .35 : .15); };
    const next = () => { while (st.hops.length) { const [k, s] = st.hops.shift(); if (!others(k, s)) { plan(k, s); return true; } } return false; };
    // the great leap over the gap between the two western boughs, with a hop along the wood before or after
    const show = () => { if (c.sky) { const [from, to] = st.s > .5 ? [.95, .07] : [.07, .95]; st.hops = Math.abs(st.s - from) > .1 ? [[2, from], [2, to]] : [[2, to]]; st.show = true; if (!next()) st.show = false; return; }
      const to = st.k === 0 ? 1 : 0, low = k => k ? .36 : .66; st.hops = st.s < .85 ? [[st.k, .96]] : [[st.k, low(st.k)], [st.k, .96]]; st.hops.push([to, .96], [to, low(to)]); st.show = true; if (!next()) st.show = false; };
    a.leap = show;
    a.update = (dt, t, env) => {
      if (a.dist > 110 && (a.held = (a.held || 0) + dt) < .1) return; if (a.held) { dt = a.held; a.held = 0; }   // far off: ten updates a second are plenty
      const pl = env.player, dx = pl.pos.x - g.position.x, dz = pl.pos.z - g.position.z, d = Math.hypot(dx, dz), loud = pl.noise * smooth(55, 14, d); st.t += dt; M.vel.set(0, 0, 0);
      if (!i) { shared.alarm = Math.max(0, shared.alarm - dt); if (loud > .5 && shared.alarm <= 0 && d < 45) { shared.alarm = 18; sound('colobus', g.position.clone(), .35); troop.forEach((o, n) => { if (o.state.mode === 'sit') { o.state.stare = 4 + n * .7; if (n === 3) o.state.next = Math.min(o.state.next, 2.5); } }); }
        const h = env.hour, dawn = h < 7.4 ? 1 : h > 17.6 && h < 19 ? .4 : 0; if (dawn && d < 170 && (shared.roar -= dt * dawn) < 0 && st.mode === 'sit') { shared.roar = 42 + rand() * 40; st.roar = 4.2; sound('colobus', g.position.clone(), 1); } }
      if (st.mode === 'sit') {
        const near = d < 60; st.stare = Math.max(0, (st.stare || 0) - dt); st.roar = Math.max(0, (st.roar || 0) - dt);
        if ((st.gaze -= dt) < 0) { st.gaze = 1.6 + rand() * 4; const you = near && rand() < .42; st.you = you; st.gx = (rand() - .5) * 1.9; st.gy = (rand() - .35) * .5; }
        if (st.t > st.until) { st.t = 0; st.until = 6 + rand() * 11; const r = rand(); M.act = c.baby ? (r < .6 ? 'hug' : 'feed') : r < .5 ? 'feed' : r < .75 ? 'groom' : 'sit'; if (rand() < .4) st.yaw = boughs[st.k].face + (rand() - .5) * .7; }
        const act = M.act; if (st.roar > 0) M.act = 'roar'; else if (act === 'roar') M.act = 'sit';
        if (st.you || st.stare > 0) { M.lookYaw = clamp(angleDelta(g.rotation.y, Math.atan2(dx, dz)), -1.3, 1.3); M.lookPitch = clamp(Math.atan2(g.position.y + .5 - 1, d) * .9, -.1, .8); if (st.stare > 0 && M.act === 'groom') M.act = 'sit'; } else { M.lookYaw = st.gx; M.lookPitch = st.gy; }
        g.rotation.y = damp(g.rotation.y, st.yaw, 3, dt); a.special = st.rest > 0; st.rest -= dt; M.crouch = damp(M.crouch, 0, 5, dt);
        if (c.leaper) { if (d < 75) st.next -= dt; if (st.next < 0) { st.next = 32 + rand() * 20; show(); } }
        else if (!c.baby && d < 75 && (st.next -= dt) < 0) { st.next = 35 + rand() * 45; const s = clamp(st.s + (rand() < .5 ? -1 : 1) * (.18 + rand() * .15), .08, st.k === 0 ? .30 : st.k === 1 ? .24 : .85); if (!others(st.k, s) && Math.abs(s - st.s) > .06) { st.hops = [[st.k, s]]; next(); } }
      } else if (st.mode === 'crouch') { // sink, bounce on the bough, sink again, go
        const u = clamp(st.t / st.dip); a.special = !!st.show; M.act = 'crouch'; M.crouch = st.big > 2 ? Math.max(Math.sin(clamp(u / .45) * Math.PI) * .55, smooth(.45, .85, u)) : smooth(0, .8, u); M.lookYaw = 0; M.lookPitch = .1; g.rotation.y += angleDelta(g.rotation.y, st.head) * (1 - Math.exp(-(st.big > 2 ? 9 : 16) * dt));
        if (u >= 1) { st.mode = 'fly'; st.t = 0; from.copy(st.a); if (st.big > 1.6) sound('colobus_leap', g.position.clone(), clamp(st.big / 5, .35, 1)); }
      } else if (st.mode === 'fly') {
        const q = Math.min(st.t, st.T), u = q / st.T; a.special = !!st.show; M.act = 'fly'; M.fly = u; M.crouch = 0; M.lookPitch = 0; g.rotation.y += angleDelta(g.rotation.y, st.head) * (1 - Math.exp(-14 * dt)); g.position.set(st.a.x + st.v.x * q, st.a.y + st.v.y * q - G / 2 * q * q, st.a.z + st.v.z * q); M.vel.set(st.v.x, st.v.y - G * q, st.v.z);
        if (u >= 1) { g.position.copy(st.b); st.k = st.nk; st.s = st.ns; st.mode = 'land'; st.t = 0; sound('rustle', g.position.clone(), clamp(st.big / 6, .15, .7)); }
      } else { // land: fold, bounce, look round; then the next leap, or settle
        a.special = !!st.show; M.act = 'crouch'; const hold = st.hops.length ? .55 : .8; M.crouch = Math.exp(-st.t * 4) * Math.abs(Math.cos(st.t * 8)); if (st.t > hold && !(st.hops.length && next())) { st.mode = 'sit'; st.t = 0; st.until = 4 + rand() * 5; M.act = 'sit'; st.yaw = boughs[st.k].face + (rand() - .5) * .5; st.yaw = g.rotation.y + angleDelta(g.rotation.y, st.yaw); if (st.show) { st.rest = 1; st.show = false; } }
      }
      M.update(dt, t); const px = pixel(camera, a.dist ?? 40); M.D.lod(px);
      if (kid) { kid.group.position.set(0, .115 + M.rig.b.hips.position.y - M.rig.rest.hips.y, .165); kid.lookYaw = wob(t, .5, 2) * 1.2; kid.lookPitch = wob(t, .37, 5) * .3; kid.body.visible = px < .03; if (kid.body.visible) { kid.update(dt, t); kid.D.lod(px); } }
    };
    const b = M.rig.b, at = (o, x, y, z, out) => out.set(x, y, z).applyMatrix4(o.matrixWorld);
    a.points = () => { at(b.head, 0, .05, .08, pts[0]); at(b.head, 0, .10, .01, pts[1]); at(b.chest, 0, .02, .07, pts[2]); at(b.spine, 0, 0, .07, pts[3]); at(b['l2.L'], 0, 0, .02, pts[4]); at(b['l2.R'], 0, 0, .02, pts[5]); at(b.t3, 0, 0, 0, pts[6]); at(b.t5, 0, 0, 0, pts[7]); return pts; };
    a.facing = out => out.set(0, 0, 1).transformDirection(b.head.matrixWorld);
    troop.push(a);
  });
  return troop;
}
