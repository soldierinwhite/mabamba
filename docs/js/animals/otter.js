// Spotted-necked otters: a family of three that hunts, plays and hauls out around the logs of Otter creek.
import * as THREE from 'three';
import { clamp, damp, smooth, lerp, angleDelta, noise2, rng, quality } from '../shared.js';
import { ell, ball, cone, chain, mirror, makeRig, wob, blinker } from './kit.js';
import { sculpt, melt, Splash, LV, coat, merge, flip, eyePair, blades, dress, pixel, Limb, spring, V } from './coat.js';

// ---------- anatomy (metres; nose at +0.36, tail tip at -0.71, spine at y = 0.125) ----------
const AX = .125;
const JOINTS = {
  chest: { at: [0, AX, .06] }, neck: { at: [0, .132, .145], parent: 'chest' }, head: { at: [0, .145, .222], parent: 'neck' }, jaw: { at: [0, .138, .262], parent: 'head' }, 'lid.L': { at: [.0275, .1625, .3045], parent: 'head', mirror: true },
  loin: { at: [0, AX, -.04], parent: 'chest' }, hips: { at: [0, .122, -.15], parent: 'loin' }, t1: { at: [0, .114, -.25], parent: 'hips' }, t2: { at: [0, .102, -.34], parent: 't1' }, t3: { at: [0, .085, -.44], parent: 't2' }, t4: { at: [0, .067, -.54], parent: 't3' }, t5: { at: [0, .053, -.63], parent: 't4' },
  'f1.L': { at: [.042, .108, .105], parent: 'chest', mirror: true }, 'f2.L': { at: [.060, .064, .074], parent: 'f1.L', mirror: true }, 'f3.L': { at: [.058, .020, .100], parent: 'f2.L', mirror: true },
  'h1.L': { at: [.040, .104, -.185], parent: 'hips', mirror: true }, 'h2.L': { at: [.064, .062, -.140], parent: 'h1.L', mirror: true }, 'h3.L': { at: [.062, .026, -.195], parent: 'h2.L', mirror: true },
};
const SPINE = ['chest', 'neck', 'head', 'loin', 'hips', 't1', 't2', 't3', 't4', 't5'], ARC = [0, .09, .17, -.10, -.21, -.31, -.40, -.50, -.60, -.69], UP = [-1, 0, 1, 0, 3, 4, 5, 6, 7, 8];
let cache;
function geometry() {
  if (cache) return cache;
  const rig = makeRig(JOINTS), rand = rng(77), C = new THREE.Color(), brown = new THREE.Color('#3c291d'), dark = new THREE.Color('#251911'), belly = new THREE.Color('#4a3527'), cream = new THREE.Color('#e6c599'), skin = new THREE.Color('#2a1d18');
  const color = (c, x, y, z) => {
    const nn = noise2(x * 210 + 7, z * 210 + y * 160) - .5, low = smooth(.150, .110, y + (z > .2 ? -.005 : 0));
    c.copy(brown).lerp(dark, clamp(smooth(.13, .175, y) * .55 + (noise2(z * 20, x * 20) - .5) * .3, 0, 1)).lerp(belly, low * .6);
    // throat and chest blotches: irregular islands, different on every side of the neck, ragged edge
    if (z > .02 && z < .335 && y < .150 && y > .066 && Math.abs(x) < .052) { const f = noise2(x * 62 + 11, z * 44 + 3) * .7 + noise2(x * 130 + 3, z * 110) * .3, reach = smooth(.02, .10, z) * smooth(lerp(.122, .148, smooth(.10, .24, z)), lerp(.104, .132, smooth(.10, .24, z)), y) ; c.lerp(cream, smooth(.50, .56, f * (.6 + .5 * reach) + nn * .05 + (z > .285 ? .16 : 0)) * reach); }
    if (z > .30 && y > .118 && y < .145) c.lerp(cream, smooth(.338, .325, z) * smooth(.146, .138, y) * .55);
    return c;
  };
  const E = 'head', torso = [
    ell([0, .128, .075], [.057, .054, .105], { bone: 'chest', k: .04 }), cone([0, .129, .04], .0535, [0, .125, -.06], .056, { bone: 'loin', k: .04 }), ell([0, .122, -.155], [.057, .054, .105], { bone: 'hips', k: .04 }),
    cone([0, .133, .125], .049, [0, .144, .225], .0435, { bone: 'neck', k: .03 }),
    chain([[0, .117, -.225, .040], [0, .109, -.29, .032], [0, .099, -.36, .0265], [0, .084, -.45, .021], [0, .066, -.55, .0155], [0, .052, -.64, .0105], [0, .043, -.705, .005]], { bones: ['t1', 't1', 't2', 't3', 't4', 't5'], k: .004, flat: [1.12, .9, 1] }),
    mirror([ell([.036, .108, .10], [.026, .036, .036], { bone: 'f1.L', k: .025 }), ell([.038, .100, -.170], [.031, .042, .050], { bone: 'h1.L', k: .03 })]),
  ];
  const head = [
    ell([0, .150, .262], [.0465, .0330, .056], { bone: E, k: .015 }), cone([0, .143, .20], .043, [0, .146, .24], .041, { bone: E, k: .02 }), ell([0, .1455, .315], [.0285, .0205, .032], { bone: E, k: .016 }),
    mirror([ell([.0135, .1395, .333], [.0165, .0135, .0165], { bone: E, k: .006 }), ell([.026, .142, .275], [.024, .023, .035], { bone: E, k: .018 }), ell([.021, .165, .294], [.011, .007, .015], { bone: E, k: .012 }), ball([.0285, .1620, .3075], .0062, { sub: true, k: .004 }),
      ell([.0440, .1690, .238], [.0125, .0140, .0058], { rot: [-.3, .55, -.45], bone: E, k: .003 }), ell([.0462, .1700, .2440], [.0084, .0096, .0045], { rot: [-.3, .55, -.45], sub: true, k: .003 }), ell([.0062, .1492, .3515], [.0022, .0024, .004], { rot: [0, .5, 0], sub: true, k: .002 })]),
    ell([0, .1508, .3465], [.0108, .0076, .0072], { bone: E, k: .003, color: '#120d0c' }), cone([0, .149, .35], .001, [0, .136, .351], .001, { sub: true, k: .003 }),
    cone([0, .1285, .270], .021, [0, .1275, .325], .0115, { bone: 'jaw', k: .006 }),
  ];
  const limb = [
    chain([[.046, .095, .100, .023], [.059, .064, .076, .0165], [.058, .026, .097, .0125]], { bones: ['f1.L', 'f2.L'], k: .012 }), chain([[.045, .098, -.170, .031], [.061, .066, -.143, .019], [.062, .030, -.190, .0125]], { bones: ['h1.L', 'h2.L'], k: .014 }),
    ell([.060, .0125, .116], [.0155, .0085, .019], { bone: 'f3.L', k: .008 }), chain([[.062, .022, -.193, .0125], [.066, .0105, -.162, .0115]], { bone: 'h3.L', k: .008 }), ell([.067, .0085, -.143], [.0185, .0065, .026], { bone: 'h3.L', k: .008 }),
    [-2, -1, 0, 1, 2].flatMap(i => [cone([.060 + i * .0055, .0095, .124], .0052, [.061 + i * .0092, .0062, .1465 - Math.abs(i) * .0035], .0040, { bone: 'f3.L', k: .004 }), cone([.067 + i * .0065, .0085, -.130], .0052, [.069 + i * .0120, .0055, -.098 - Math.abs(i) * .005], .0042, { bone: 'h3.L', k: .004 })]),
    ell([.061, .0062, .131], [.0195, .0028, .013], { bone: 'f3.L', k: .002 }), ell([.068, .0055, -.117], [.0245, .0028, .017], { bone: 'h3.L', k: .002 }),
  ];
  const comb = (x, y, z) => z > .30 ? [x * 9, .1, -1] : y < .06 && z > -.3 ? [0, -1, .1] : [x * 1.5, -.28, -1];
  const paw = (x, y, z) => smooth(.018, .034, y), nose = (x, y, z) => z > .3425 && y > .1445 && Math.abs(x) < .0108 ? 0 : 1, ear = (x, y, z) => smooth(.010, .016, Math.hypot(Math.abs(x) - .047, y - .172, z - .241)), eyeGap = (x, y, z) => smooth(.007, .012, Math.hypot(Math.abs(x) - .0285, y - .1625, z - .306)) * nose(x, y, z) * ear(x, y, z);
  const paint = (c, x, y, z) => { if (y < .03 && Math.abs(x) > .03) c.copy(skin); else color(c, x, y, z); };
  const paintHead = (c, x, y, z) => { color(c, x, y, z); if (!nose(x, y, z)) c.set('#0f0b0a'); else if (Math.hypot(Math.abs(x) - .0285, y - .1625, z - .306) < .014) c.lerp(C.set('#1a100b'), smooth(.0145, .0105, Math.hypot(Math.abs(x) - .0285, y - .1625, z - .306))); else if (Math.hypot(Math.abs(x) - .0465, y - .170, z - .2455) < .0105) c.set('#1c110c'); else if (z > .3 && y < .1415 && y > .134 && Math.abs(y - .1365 - Math.abs(x) * .12) < .0014) c.set('#1a100c'); };
  const furry = (x, y, z) => nose(x, y, z) * smooth(.010, .0145, Math.hypot(Math.abs(x) - .0285, y - .1625, z - .306)) * ear(x, y, z), ho = { comb, rough: (x, y, z) => nose(x, y, z) ? .72 : .3, hair: furry };   // bare, matt skin round the eyes and in the ears
  const tg = coat(sculpt(torso, { cell: LV(.0126, .0104, .0082), rig, spread: .03, paint: color }), { comb, len: (x, y, z) => z > .235 ? 0 : 1, rough: .72 });
  const hg = coat(sculpt(head, { cell: LV(.0060, .0048, .0036), rig, spread: .008, paint: paintHead }), { ...ho, len: eyeGap });
  const lg = coat(sculpt(limb, { cell: LV(.0074, .0060, .0045), rig, spread: .008, paint }), { comb, len: paw, rough: (x, y) => y < .02 ? .45 : .72, hair: paw });
  const sg = quality.level ? merge([coat(sculpt(torso, { cell: LV(.014, .013, .0115), rig, spread: .03, paint: color }), { comb, len: (x, y, z) => smooth(-.70, -.55, z) * .4 + .6 }), coat(sculpt(head, { cell: LV(.008, .0075, .0068), rig, spread: .008, paint: paintHead }), { comb, len: (x, y, z) => eyeGap(x, y, z) * lerp(.55, .22, smooth(.25, .33, z)), hair: 1.5 })]) : null;
  const eyes = eyePair(rig, [1, -1].map(s => ({ at: [s * .0275, .1625, .3045], dir: [s * .62, .28, .74], bone: E, lid: s > 0 ? 'lid.L' : 'lid.R', open: .42, low: .85, color: '#1b0f0a' })), .0066, { iris: '#2a1509', pupilSize: .55 });
  const extra = [], hd = rig.index(E), tmp = new THREE.Color();
  for (const s of [1, -1]) for (let i = 0; i < 17; i++) { const r = i / 16, a = rand(); extra.push({ at: [s * (.016 + r * .011), .144 - a * .011, .340 - r * .012], dir: [s * (.75 + r * .3), -.30 + (rand() - .4) * .55, .55 - r * .75], up: [0, 1, 0], len: .036 + rand() * .030, wid: .00085, lift: -.25, color: '#efe7da', index: hd, soft: .04 }); }
  const root = merge([tg.clone(), hg.clone(), lg.clone(), flip(lg, rig)]);
  const blade = blades(root, LV(1500, 3300, 8200), rand, (x, y, z, n) => {
    if (z > .235) { paintHead(tmp, x, y, z); if (tmp.r < .012) return null; const l = lerp(.013, .0055, smooth(.24, .325, z)); return { len: l * (.7 + rand() * .6), wid: .0013, lift: .32, color: tmp.clone(), soft: 0, dark: .97, vary: .16 }; }
    paint(tmp, x, y, z); const tail = z < -.25, limb = y < .07 && !tail; return { len: (limb ? .009 : tail ? .017 : .0205) * (.65 + rand() * .7), wid: .0022, lift: limb ? .2 : tail ? .34 : .42, color: tmp.clone(), soft: .06, dark: .92, vary: .2 };
  }, { extra, weight: (x, y, z) => z > .235 ? 2.6 : 1 });
  // the catch: a small tilapia
  const fishC = (c, x, y, z) => { const b = Math.abs(((z + .2) / .013) % 1 - .5); c.set('#8d9a8c').lerp(C.set('#dfe0d2'), smooth(.004, -.014, y)).lerp(C.set('#39443a'), smooth(.012, .022, y) * .8 + (b < .14 ? .16 : 0)); if (Math.hypot(y - .004, z - .052) < .0045) c.set('#0b0b0a'); };
  const fish = coat(sculpt([ell([0, 0, .008], [.010, .024, .052], { k: .004 }), cone([0, 0, -.03], .010, [0, 0, -.055], .005, { flat: [.6, 1.3, 1], k: .01 }), cone([0, .002, -.056], .004, [0, .018, -.080], .003, { flat: [.5, 1, 1], k: .008 }), cone([0, -.002, -.056], .004, [0, -.018, -.080], .003, { flat: [.5, 1, 1], k: .008 }), ell([0, .021, -.002], [.002, .013, .034], { k: .003 }), ell([0, -.020, -.012], [.002, .010, .018], { k: .003 })], { cell: LV(.0050, .0042, .0036), paint: fishC }), { len: () => 0, rough: .28, hair: 0 });
  const body = merge([tg, hg, lg, flip(lg, rig), eyes.lids]);
  return cache = { body, far: melt(body, .017), farAt: 12, shell: sg, blade, eyes, fish };
}

// absolute pitch of each spine joint (nose down positive), in SPINE order, and how high the spine rides over the group origin
const POSE = {
  swim:  { p: [-.14, -.42, .04, -.10, -.04, .02, .05, .06, .06, .06], y: -.040 },
  under: { p: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], y: 0 },
  peri:  { p: [-1.05, -1.05, -.06, -1.12, -1.0, -.8, -.7, -.6, -.5, -.4], y: -.105 },
  stand: { p: [-.16, -.52, .03, .10, .20, -.16, -.28, -.24, -.08, .02], y: .128 },
  watch: { p: [-.62, -.95, .02, -.42, -.12, -.05, -.16, -.20, -.10, 0], y: .158 },
  lie:   { p: [-.06, -.36, .10, .03, .03, .03, -.10, -.16, -.10, 0], y: .064 },
  rub:   { p: [.30, .28, .10, .12, -.22, -.10, -.18, -.15, 0, .1], y: .090 },
  eat:   { p: [-.54, .06, .64, -.26, .0, .02, -.12, -.16, -.10, 0], y: .112 },
  float: { p: [.10, .62, 1.15, .02, -.04, -.08, -.10, -.10, -.06, 0], y: -.012 },
};
export function buildModel({ seed = 1, scale = 1 } = {}) {
  const parts = geometry(), rig = makeRig(JOINTS), b = rig.b, group = new THREE.Group(), body = new THREE.Group();
  const D = dress(rig, parts, { length: .0115, density: 620, scale: 420, sheen: [.05, .042, .035], rim: 1.2, tip: 1.12, wet: 1 }, { layers: LV(0, 6, 9), center: [0, .1, -.1], radius: 1 });
  const fish = new THREE.Mesh(parts.fish, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .3, clearcoat: .6, clearcoatRoughness: .2, iridescence: .4 })); fish.castShadow = true; fish.visible = false;
  body.add(rig.root, ...D.meshes, fish); body.scale.setScalar(scale); group.add(body);
  const arms = [new Limb(rig, ['f1.L', 'f2.L', 'f3.L'], [.6, .1, -.8]), new Limb(rig, ['f1.R', 'f2.R', 'f3.R'], [-.6, .1, -.8])], legs = [new Limb(rig, ['h1.L', 'h2.L', 'h3.L'], [.5, .1, .9]), new Limb(rig, ['h1.R', 'h2.R', 'h3.R'], [-.5, .1, .9])];
  const M = { group, body, rig, D, scale, act: 'swim', speed: 0, turn: 0, lookYaw: 0, lookPitch: 0, wet: 1, slope: null, holdFish: false, onLand: false, chewing: 0, stride: 0, shake: 0 };
  const cur = M.cur = { p: POSE.swim.p.slice(), y: POSE.swim.y, roll: 0, yaw: 0, hy: 0, hp: 0, wet: 1 }, blink = blinker(seed, 3.5), tgt = V(), ax = V(), q = new THREE.Quaternion(), flat = new THREE.Quaternion(), eu = new THREE.Euler(), abs = new Array(10).fill(0); let reach = 0;
  const ACT = { idle: 'stand', special: 'eat' };
  M.setAction = a => { M.act = ACT[a] || a; M.demo = true; M.onLand = !['swim', 'under', 'peri', 'float', 'porpoise'].includes(M.act); M.holdFish = M.act === 'eat' || M.act === 'float'; M.speed = M.act === 'swim' ? .8 : 0; M.wet = M.onLand ? .45 : 1; };
  M.setAction('idle'); M.demo = false;
  M.update = (dt, t) => {
    const A = M.act, P = POSE[A] || POSE.under, k = A === 'under' ? 9 : 5, f = 1 - Math.exp(-k * dt), eating = A === 'eat' || A === 'float';
    if (M.demo && A === 'porpoise') { const ph = t * 5; M.slope = a => .75 * Math.sin(ph + a * 5.2); cur.y = .09 * Math.cos(ph); }
    M.stride += dt * (M.speed * (M.onLand ? 15 : 7) + (M.onLand ? 0 : 2.2)); const st = M.stride;
    for (let i = 0; i < 10; i++) cur.p[i] += (P.p[i] - cur.p[i]) * f; if (!(M.demo && M.slope)) cur.y += (P.y - cur.y) * f;
    cur.roll = damp(cur.roll, A === 'float' ? Math.PI : 0, A === 'float' ? 5 : 7, dt); cur.yaw = damp(cur.yaw, clamp(M.turn * .35, -.5, .5), 5, dt); cur.hy = damp(cur.hy, clamp(M.lookYaw, -1.5, 1.5), 5, dt); cur.hp = damp(cur.hp, M.lookPitch, 5, dt); D.u.uWet.value = cur.wet = damp(cur.wet, M.wet, M.wet > cur.wet ? 12 : .22, dt);
    // spine: either follows the arc of a roll, or holds a pose with a swimming or walking wave on top
    const breath = Math.sin(t * 2.6 + seed), going = clamp(M.speed / .5);
    for (let i = 0; i < 10; i++) { const a = ARC[i], tail = clamp((-a - .1) / .6);
      abs[i] = M.slope && A !== 'swim' ? M.slope(a) : cur.p[i] + (M.onLand ? (i > 2 && i < 5 ? Math.sin(st * 2) * .16 * going : 0) + (i > 4 ? wob(t, .9, seed + a * 3) * .05 * tail : 0) : (.03 + .10 * tail) * Math.sin(st * 1.6 + a * 7) * (A === 'float' ? .5 : 1)); }
    // shaking dry: a quick twist that runs from the head to the tail
    if (M.shake > 0) M.shake = Math.max(0, M.shake - dt); const sh = M.shake > 0 ? Math.sin(Math.PI * clamp(M.shake / 1.25)) : 0;
    for (let i = 0; i < 10; i++) { const j = b[SPINE[i]], u = UP[i], a = ARC[i], ph = Math.sin(t * 52 + a * 9) * sh * (i === 2 ? .55 : i < 3 ? .34 : .30), up = u >= 0 ? Math.sin(t * 52 + ARC[u] * 9) * sh * (u === 2 ? .55 : u < 3 ? .34 : .30) : 0;
      const yw = i === 0 ? 0 : i === 1 ? cur.hy * .4 + cur.yaw * .5 : i === 2 ? cur.hy * .6 + cur.yaw * .3 : -cur.yaw * (i < 5 ? .55 : .42) + (M.onLand && i > 4 ? wob(t, .7, seed + i) * .07 + (A === 'rub' ? .1 * Math.sin(t * 3) : 0) : 0);
      j.rotation.set(abs[i] - (u >= 0 ? abs[u] : 0) + (i === 2 ? cur.hp : 0), yw, ph - up, 'YXZ'); }
    if (A === 'rub') { b.neck.rotation.y += Math.sin(t * 4.2) * .35; b.neck.rotation.z += Math.sin(t * 4.2 + .6) * .5; b.chest.rotation.y = Math.sin(t * 4.2) * .12; }
    const br = 1 + breath * .012; b.chest.scale.set(br, br, 1);
    const cp = t * 12, bite = eating ? smooth(-.35, .1, Math.sin(t * 1.15 + seed)) : 0; b.jaw.rotation.x = bite * (.13 + .13 * Math.sin(cp)) + (A === 'watch' || A === 'stand' ? Math.max(0, breath) * .02 : 0); if (eating) { b.head.rotation.z += .16 * Math.sin(t * .8) + Math.sin(cp * .5) * .035 * bite; b.head.rotation.x += Math.sin(cp) * .02 * bite; }
    body.position.y = cur.y - AX * scale + (A === 'float' || A === 'swim' ? Math.sin(t * 1.7 + seed) * .006 : 0) + breath * .001;
    // rolling on to the back turns about the spine, not about the feet
    body.rotation.z = cur.roll; body.position.x = Math.sin(cur.roll) * AX * scale; body.position.y += (1 - Math.cos(cur.roll)) * AX * scale;
    const bl = blink(t); for (const s of ['L', 'R']) b['lid.' + s].quaternion.setFromAxisAngle(ax.set(.74, 0, s === 'L' ? -.62 : .62).normalize(), Math.max(bl, sh > .1 ? .8 : 0) * 1.1);
    group.updateMatrixWorld(true);
    // paws
    const holding = M.holdFish && eating, lift = bite * .008 * Math.sin(cp * .5); reach = damp(reach, holding ? 1 : 0, 6, dt); for (const k of ['f1.L', 'f1.R']) b[k].position.copy(rig.rest[k]).add(ax.set(0, -.006 * reach, .030 * reach)); if (holding) group.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, arm = arms[i], leg = legs[i], ph = st * (M.onLand ? 2 : 1.6) + i * (M.onLand ? .7 : Math.PI);
      if (holding) { // forepaws clasp the fish under the chin
        tgt.set(s * .017, -.052 + lift, .070).applyMatrix4(b.head.matrixWorld); flat.setFromEuler(eu.set(-1.35, s * .5, s * -.9)); arm.solve(tgt, false, ax.set(s * .8, -.75, -.1), flat);
      } else if (!M.onLand) { const kick = Math.sin(ph); tgt.set(s * .050, -.036 + .010 * kick, .030 + .022 * Math.cos(ph)); flat.setFromEuler(eu.set(1.5, 0, 0)); arm.solve(tgt, true, ax.set(s * .6, .3, -.5), flat);
      } else plant(arm, s * .056 * scale, .148 + (A === 'watch' ? -.05 : 0) + (A === 'lie' || A === 'rub' ? .045 : 0), ph);
      if (!M.onLand) { const kick = Math.sin(ph * (A === 'float' ? .4 : 1)); if (A === 'float') tgt.set(s * .062, -.030 + .012 * kick, -.13); else tgt.set(s * .055, -.026 + .030 * kick, -.150); flat.setFromEuler(eu.set(A === 'float' ? -.5 : 2.4 + kick * .5, 0, 0)); leg.solve(tgt, true, ax.set(s * .7, .2, .5), flat); }
      else plant(leg, s * .064 * scale, -.190 + (A === 'watch' ? .03 : 0) + (A === 'lie' || A === 'eat' ? -.01 : 0), ph + 2.2);
    }
    if ((fish.visible = holding)) { tgt.set(0, -.046 + lift, .088).applyMatrix4(b.head.matrixWorld); body.worldToLocal(tgt); fish.position.copy(tgt); fish.quaternion.copy(b.head.getWorldQuaternion(q)); body.getWorldQuaternion(flat).invert(); fish.quaternion.premultiply(flat).multiply(q.setFromEuler(eu.set(.25 + .1 * Math.sin(t * .8), 1.35, 1.2))); }
    D.u.uFlow.value.set(0, cur.roll > 1.5 ? 1 : -1, -clamp(M.speed * .5));
  };
  function plant(limb, x, z, ph) { // a foot on the ground of the group, stepping when the otter walks
    const sp = clamp(M.speed / .4), s = Math.max(0, Math.sin(ph)); tgt.set(x, .020 * scale + s * .022 * sp, z * scale + Math.cos(ph) * .045 * sp).applyMatrix4(group.matrixWorld);
    limb.a.parent.getWorldQuaternion(flat).invert().multiply(group.getWorldQuaternion(q)); limb.solve(tgt, false, limb.pole, flat);
  }
  return M;
}

// ---------- life in the creek ----------
// Bubbles that rise ahead of a surfacing otter and burst: the cue the player learns to watch for
class Bubbles {
  constructor(scene, n = LV(26, 44, 60)) { this.n = n; this.b = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, r: 0, t: 9, life: 1 })); this.i = 0; this.live = 0; this.m = new THREE.Matrix4();
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, ...(quality.lite ? [5, 4] : [10, 7])), new THREE.MeshStandardMaterial({ color: '#cfd8d2', roughness: .04, metalness: .1, transparent: true, opacity: .5, depthWrite: false }), n); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.layers.set(1); scene.add(this.mesh); }
  add(x, z) { const o = this.b[this.i = (this.i + 1) % this.n]; o.x = x + (Math.random() - .5) * .16; o.z = z + (Math.random() - .5) * .16; o.r = .006 + Math.random() ** 2 * .017; o.t = 0; o.life = .7 + Math.random() * 1.3; this.live = 2.5; this.mesh.visible = true; }
  update(dt) { if (this.live <= 0) { this.mesh.visible = false; return; } this.live -= dt; for (let k = 0; k < this.n; k++) { const o = this.b[k]; o.t += dt; const u = o.t / o.life, s = u < 1 ? o.r * Math.min(1, u * 6) * (1 + (u > .93 ? (u - .93) * 6 : 0)) : 0; this.m.makeScale(s, s * .75, s).setPosition(o.x, s * .15 - .002, o.z); this.mesh.setMatrixAt(k, this.m); } this.mesh.instanceMatrix.needsUpdate = true; }
}
export function create({ scene, camera, layout, sites, rng: rand, sound, ripple }) {
  const { shore, shoreNormal, OBSTACLES } = layout, bubbles = new Bubbles(scene), splash = new Splash(scene), family = [], logs = sites.logs.slice(0, 2), taken = [null, null], C = { x: 98, z: -96 };
  // the crest of each log, read from the finished mesh when there is one (it bows a little), so that paws meet wood
  const crest = logs.map((L, k) => { const dx = Math.sin(L.dir), dz = Math.cos(L.dir), n = 24, bins = Array.from({ length: n }, () => ({ y: -9, w: 0 })), m = scene.getObjectByName('log' + k), p = m?.geometry?.attributes.position;
    if (p) for (let i = 0; i < p.count; i++) { const X = p.getX(i) - L.x, Z = p.getZ(i) - L.z, y = p.getY(i), s = (X * dx + Z * dz) / L.len + .5, b = bins[clamp(Math.round(s * (n - 1)), 0, n - 1)]; if (y > b.y && y < L.y + .035) { b.y = y; b.w = X * dz - Z * dx; } }
    bins.forEach(b => { if (b.y < L.y - .15) { b.y = L.y; b.w = 0; } });
    return (s, o) => { const t = clamp(s / L.len + .5) * (n - 1), i = Math.min(n - 2, t | 0), f = t - i, w = [i - 1, i, i + 1, i + 2].reduce((a, q) => a + bins[clamp(q, 0, n - 1)].w, 0) / 4, y = lerp(bins[i].y, bins[i + 1].y, f); o.x = L.x + dx * s + dz * w; o.z = L.z + dz * s - dx * w; o.y = y; return o; }; });
  const free = (x, z) => shore(x, z) < -1.3 && !OBSTACLES.some(o => Math.hypot(x - o.x, z - o.z) < o.r + .45);
  // random open water near a point
  const water = (cx, cz, r) => { for (let i = 0; i < 40; i++) { const a = rand() * 6.283, q = Math.sqrt(rand()) * r, x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q; if (free(x, z)) return [x, z]; } return [C.x, C.z]; };
  const say = (n, o, v) => sound(n, V().set(o.x, .1, o.z), v), tmp = V(), shared = { feast: 14, noisy: 0, last: null };

  [1, .93, .84].forEach((scale, i) => {
    const M = buildModel({ seed: i * 2.3 + 1, scale }), [x0, z0] = sites.otters[i], P = { x: x0, z: z0, yaw: rand() * 6, v: 0, y: -.7 }, st = { mode: 'under', t: 0, until: 1 + i * 1.7, gx: x0, gz: z0, wake: 0, bub: 0, log: -1, plan: null, seq: 0, crunch: 0, face: 0 };
    if (!free(P.x, P.z)) [P.x, P.z] = water(P.x, P.z, 5);
    const pts = Array.from({ length: 7 }, V), a = { group: M.group, special: false, visible: 0, size: .75 * scale, model: M, state: st, pos: P };
    const set = (m, until = 3) => { st.mode = m; st.t = 0; st.until = until; };
    const goal = (x, z) => { st.gx = x; st.gz = z; };
    // swim towards the goal, round logs, rocks and reeds; returns the distance left
    const swim = (dt, v, turn) => {
      let dx = st.gx - P.x, dz = st.gz - P.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      for (const o of OBSTACLES) { const ex = P.x - o.x, ez = P.z - o.z, w = Math.hypot(ex, ez), k = o.r + .75; if (w < k && w > .01 && d > .9) { const f = (k - w) / k * 4; dx += ex / w * f; dz += ez / w * f; if (w < o.r + .12) { P.x += ex / w * dt; P.z += ez / w * dt; } } }
      const sh = shore(P.x, P.z); if (sh > -1.3) { const [nx, nz] = shoreNormal(P.x, P.z), f = (sh + 1.3) * 2; dx += nx * f; dz += nz * f; if (sh > -.7) { P.x += nx * dt; P.z += nz * dt; } }
      const e = angleDelta(P.yaw, Math.atan2(dx, dz)), w = clamp(e * 2.4, -turn, turn); P.yaw += w * dt; M.turn = damp(M.turn, w * .5, 5, dt); P.v = damp(P.v, v * clamp(1.2 - Math.abs(e) * .5, .25, 1), 3, dt); P.x += Math.sin(P.yaw) * P.v * dt; P.z += Math.cos(P.yaw) * P.v * dt; return d;
    };
    const dive = (s, loud) => { if (st.log >= 0) { taken[st.log] = null; st.log = -1; } M.holdFish = false; a.special = false; M.act = 'porpoise'; M.onLand = false; set('roll', 1.15); st.under = s; st.y0 = P.y; if (P.v < .9) P.v = .9; if (loud) { splash.at(P.x, .02, P.z, 1.1, 16); say('splash', P, .7); ripple(P.x, P.z, 1.1, .7); } };
    a.scare = lag => { if (st.mode === 'under') { st.until = Math.max(st.until, 12); st.hush = 1; } else { st.fright = lag; } };
    a.feast = () => { shared.feast = 0; };
    a.update = (dt, t, env) => {
      if (a.dist > 110 && (a.held = (a.held || 0) + dt) < .1) return; if (a.held) { dt = a.held; a.held = 0; }   // far off: ten updates a second are plenty
      const pl = env.player, dx = pl.pos.x - P.x, dz = pl.pos.z - P.z, d = Math.hypot(dx, dz), loud = pl.noise * smooth(38, 7, d), calm = pl.noise < .16 && (pl.speed || 0) < .5, toYou = angleDelta(P.yaw, Math.atan2(dx, dz)); st.t += dt; a.special = false; st.wake -= dt;
      if (!i) { shared.feast -= d < 75 ? dt : 0; shared.noisy = Math.max(0, shared.noisy - dt); }
      if ((loud > .42 || (d < 2.2 && !calm)) && st.mode !== 'under' && shared.noisy <= 0) { shared.noisy = 6; family.forEach((o, k) => o.scare(k * .18)); say('otter', P, .7); if (d < 40) window.game?.fled?.('The otter'); }
      if (st.fright !== undefined && (st.fright -= dt) < 0) { st.fright = undefined; dive(13 + rand() * 7, true); st.hush = 1; }
      M.lookPitch = 0; let left = 0;

      if (st.mode === 'under') { // unseen; a trail of bubbles gives the path away for the last seconds
        M.act = 'under'; M.speed = 1; P.y = damp(P.y, -.75, 3, dt); left = swim(dt, left < 1 ? 1.1 : 1.5, 2.2); a.visible = 0; M.wet = 1; M.slope = null;
        const soon = st.until - st.t; if (soon < 3.4 && !st.hush && (st.bub -= dt) < 0) { st.bub = .05 + rand() * .11; bubbles.add(P.x, P.z); if (rand() < .16) ripple(P.x, P.z, .22, .16); if (rand() < .05) say('bubbles', P, .4); }
        if (st.t > st.until) {
          if (!free(P.x, P.z)) { st.until += .4; goal(...water(C.x, C.z, 7)); } else {
            st.hush = 0; P.y = -.30; ripple(P.x, P.z, .5, .4); say('otter_surface', P, .4); M.act = 'swim'; set('surface', 4 + rand() * 4);
            if (shared.feast < 0 && d < 75) { shared.feast = 24 + rand() * 16; st.plan = 'feast'; if (rand() < .55 || st.plan2 === 'float') { st.plan2 = null; M.act = 'float'; P.v = .1; set('float', 9 + rand() * 4); st.plan = null; } else { st.plan2 = 'float'; } }
            else if (calm && d < 32 && rand() < .36) st.plan = 'curious'; else st.plan = rand() < .38 ? 'log' : null;
            if (st.plan === 'log' || st.plan === 'feast') { const l = taken[0] === null && taken[1] === null ? (Math.hypot(P.x - logs[0].x, P.z - logs[0].z) < Math.hypot(P.x - logs[1].x, P.z - logs[1].z) ? 0 : 1) : taken[0] === null ? 0 : taken[1] === null ? 1 : -1; if (l < 0) { if (st.plan === 'feast') { M.act = 'float'; set('float', 9); } st.plan = null; } else { taken[l] = a; st.log = l; st.eat = st.plan === 'feast'; const L = logs[l], s = (rand() - .5) * L.len * .26, side = (P.x - L.x) * Math.cos(L.dir) - (P.z - L.z) * Math.sin(L.dir) > 0 ? 1 : -1; st.s = s; crest[l](s, tmp); st.lx = tmp.x; st.lz = tmp.z; st.ly = tmp.y; goal(st.lx + Math.cos(L.dir) * side * .85, st.lz - Math.sin(L.dir) * side * .85); set('tolog', 14); } }
            else if (st.plan === 'curious') { const k = 4.5 + i * 1.3, w = Math.atan2(P.x - pl.pos.x, P.z - pl.pos.z) + (rand() - .5); goal(pl.pos.x + Math.sin(w) * k, pl.pos.z + Math.cos(w) * k); st.until = 7; }
            else { const o = family[(i + 1) % 3]; if (o && o.state.mode === 'surface' && rand() < .5) { st.chase = o; st.until = 6; set('chase', 5 + rand() * 2); } else goal(...water(C.x, C.z, 11)); }
          }
        }
      } else if (st.mode === 'surface' || st.mode === 'tolog') {
        a.visible = smooth(-.16, -.02, P.y); P.y = damp(P.y, 0, 6, dt); M.act = 'swim'; M.slope = null; const near = st.plan === 'curious'; left = swim(dt, near ? .55 : .85, 1.8); M.speed = P.v; M.lookYaw = near || d < 14 ? clamp(toYou, -1, 1) : wob(t, .8, i * 4) * .4;
        if (st.mode === 'tolog') { if (left < .28 || (left < 1 && st.t > 9)) { set('climb', .95); st.from = [P.x, P.z, P.yaw]; const L = logs[st.log]; st.to = L.dir + (rand() < .5 ? Math.PI : 0) + (rand() - .5) * .10; if (Math.abs(angleDelta(P.yaw, st.to)) > 1.9) st.to += Math.PI; ripple(P.x, P.z, .8, .5); say('splash', P, .3); } else if (st.t > 14) { taken[st.log] = null; st.log = -1; dive(3); } }
        else if (near && (left < .7 || st.t > st.until)) { M.act = 'peri'; set('peri', 4 + rand() * 3); }
        else if (st.t > st.until || (!near && left < .6)) { dive(2.8 + rand() * 2.6); }
      } else if (st.mode === 'peri') { // head up like a periscope, staring at the canoe
        P.v = damp(P.v, 0, 4, dt); M.speed = .1; M.act = 'peri'; P.yaw += clamp(toYou, -1.2, 1.2) * dt * 1.6; M.lookYaw = clamp(toYou, -1.2, 1.2) + wob(t, 1.7, i) * .12; P.y = Math.sin(t * 2.2) * .015; if (st.wake < 0) { st.wake = .9; ripple(P.x, P.z, .4, .14); } if (st.t > st.until) { if (rand() < .4) say('otter', P, .4); dive(3 + rand() * 3); }
      } else if (st.mode === 'chase') { // porpoising after another one: in and out of the water in linked arcs
        const o = st.chase?.pos; if (o) goal(o.x - Math.sin(o.yaw) * .8, o.z - Math.cos(o.yaw) * .8); swim(dt, 1.9, 2.4); M.speed = 1.6; st.arc = (st.arc || 0) + P.v * dt * 4.2; const s0 = st.arc; M.act = 'porpoise'; M.slope = q => .72 * Math.sin(s0 + q * 4.2); P.y = .17 * Math.cos(s0) - .10; a.visible = smooth(-.24, -.05, P.y); const c = Math.cos(s0); if (st.pc < 0 !== c < 0) { splash.at(P.x + Math.sin(P.yaw) * .2, .01, P.z + Math.cos(P.yaw) * .2, .6, 6, Math.sin(P.yaw) * .6, Math.cos(P.yaw) * .6); ripple(P.x, P.z, .55, .4); say('splash', P, .22); } st.pc = c; if (st.t > st.until) { st.chase = null; dive(3 + rand() * 2); }
      } else if (st.mode === 'roll') { // the arched roll: head goes under, back follows, the tail comes last
        const u = clamp(st.t / st.until), w = 4.6; swim(dt, 1.15, .6); M.act = 'porpoise'; M.speed = 1; const ph = -.75 + u * 3.1; M.slope = q => { const k = clamp(ph + q * w, -1.1, 2.6); return .15 + 1.0 * Math.sin(clamp(k, -.9, 1.55)); };
        P.y = lerp(st.y0 ?? 0, 0, smooth(0, .15, u)) + .085 * Math.sin(Math.PI * clamp(u * 1.7)) - .62 * smooth(.42, 1, u); a.visible = 1 - smooth(.65, .95, u); if (u > .38 && !st.sp) { st.sp = 1; ripple(P.x + Math.sin(P.yaw) * .2, P.z + Math.cos(P.yaw) * .2, .7, .5); say('splash', P, .22); splash.at(P.x + Math.sin(P.yaw) * .22, .01, P.z + Math.cos(P.yaw) * .22, .45, 5); }
        if (u >= 1) { st.sp = 0; st.y0 = 0; M.slope = null; ripple(P.x, P.z, .6, .3); set('under', st.under || 4); goal(...(st.hush ? water(C.x + (C.x - pl.pos.x) * .5, C.z + (C.z - pl.pos.z) * .5, 9) : water(C.x, C.z, 11))); }
      } else if (st.mode === 'float') { // on its back with a fish
        a.visible = smooth(-.12, -.02, P.y); P.y = damp(P.y, 0, 4, dt); M.act = 'float'; M.speed = .12; M.holdFish = M.cur.roll > 2; P.v = damp(P.v, .06, 2, dt); P.yaw += dt * .10; P.x += Math.sin(P.yaw) * -P.v * dt; P.z += Math.cos(P.yaw) * -P.v * dt; M.lookYaw = 0; a.special = M.cur.roll > 2.6;
        if ((st.crunch -= dt) < 0 && a.special) { st.crunch = .55 + rand() * .7; say('otter_crunch', P, .7); } if (st.wake < 0) { st.wake = 1.1; ripple(P.x, P.z, .5, .16); } if (st.t > st.until) dive(3 + rand() * 3);
      } else if (st.mode === 'climb') { // heave out of the water on to the log
        const L = logs[st.log], u = clamp(st.t / st.until), k = smooth(0, 1, u); P.x = lerp(st.from[0], st.lx, k); P.z = lerp(st.from[1], st.lz, k); P.yaw = st.from[2] + angleDelta(st.from[2], Math.atan2(st.lx - st.from[0], st.lz - st.from[1])) * smooth(0, .3, u); P.y = lerp(0, st.ly, smooth(.1, .7, u)) + .07 * Math.sin(Math.PI * u); a.visible = 1; M.speed = .3; M.lookYaw = 0; M.turn = 0;
        if (u < .45) { M.act = 'porpoise'; M.onLand = false; M.slope = q => -.75 * smooth(-.35, .1, q) - .15; } else { M.slope = null; M.act = 'stand'; M.onLand = true; }
        if (u >= 1) { M.wet = 1; set('log', 99); st.seq = 0; st.next = .5; st.yaw0 = P.yaw; }
      } else if (st.mode === 'log') {
        a.visible = 1; const L = logs[st.log]; crest[st.log](st.s, tmp); P.x = damp(P.x, tmp.x, 10, dt); P.z = damp(P.z, tmp.z, 10, dt); P.y = damp(P.y, tmp.y - .004, 10, dt); M.onLand = true; M.slope = null; const turn = angleDelta(P.yaw, st.to); if (Math.abs(turn) > .06) { P.yaw += clamp(turn, -2.2 * dt, 2.2 * dt); M.speed = .3; } else M.speed = damp(M.speed, st.walk || 0, 6, dt);
        if (st.walk) { const dir = Math.cos(P.yaw - L.dir) > 0 ? 1 : -1; if (st.s * dir < L.len * .16) st.s += dir * st.walk * dt; else st.walk = 0; }
        const look = M.act === 'stand' || M.act === 'watch'; M.lookYaw = look ? (d < 30 && Math.sin(t * .45 + i) > -.2 ? clamp(toYou, -1.4, 1.4) : wob(t, .6, i * 3) * 1.1) : 0; M.holdFish = M.act === 'eat';
        if (M.act === 'eat') { a.special = st.t > .4; if ((st.crunch -= dt) < 0) { st.crunch = .5 + rand() * .7; say('otter_crunch', P, .8); } }
        if ((st.next -= dt) < 0) { const k = st.seq++; st.walk = 0;
          if (k === 0) { M.act = 'stand'; M.shake = 1.25; M.wet = .5; st.next = 1.5; for (let q = 0; q < 3; q++) splash.at(P.x, L.y + .15, P.z, .7, 8); say('otter_shake', P, .4); }
          else if (k === 1 && st.eat) { M.act = 'eat'; st.next = 10 + rand() * 4; st.eat = false; st.t = 0; }
          else if (k > 6 || (k > 4 && rand() < .4) || (k > 2 && loud > .25)) { M.holdFish = false; M.act = 'stand'; const s = rand() < .5 ? 1 : -1; st.leap = L.dir + s * Math.PI / 2; set('leap', .62); st.y0 = P.y; }
          else { const r = rand(); if (r < .3) { M.act = 'watch'; st.next = 3 + rand() * 3; } else if (r < .55) { M.act = 'rub'; st.next = 3 + rand() * 2; } else if (r < .75) { M.act = 'lie'; st.next = 5 + rand() * 4; } else { M.act = 'stand'; st.walk = rand() < .6 ? .28 : 0; st.next = 2.5 + rand() * 2; } } }
      } else if (st.mode === 'leap') { // slide off the log, nose first
        const u = clamp(st.t / st.until); P.yaw += angleDelta(P.yaw, st.leap) * (1 - Math.exp(-9 * dt)); const v = 1.5 * smooth(.1, .5, u); P.x += Math.sin(st.leap) * v * dt; P.z += Math.cos(st.leap) * v * dt; P.y = lerp(st.y0, -.12, u * u); M.act = 'porpoise'; M.onLand = u < .3; const k = u; M.slope = q => .95 * smooth(0, .5, k + q * .9); a.visible = 1;
        if (u >= 1) { taken[st.log] = null; st.log = -1; M.onLand = false; splash.at(P.x + Math.sin(P.yaw) * .2, .02, P.z + Math.cos(P.yaw) * .2, 1, 14); ripple(P.x, P.z, 1, .7); say('splash', P, .5); M.slope = null; P.v = 1.2; set('under', 3 + rand() * 3); goal(...water(C.x, C.z, 11)); }
      }
      if (st.wake < 0 && (st.mode === 'surface' || st.mode === 'tolog')) { st.wake = .13; ripple(P.x + Math.sin(P.yaw) * .30, P.z + Math.cos(P.yaw) * .30, .28, .15 + P.v * .16); }
      M.group.position.set(P.x, P.y, P.z); M.group.rotation.y = P.yaw; const show = a.visible > 0 || P.y > -.35; M.body.visible = show;
      if (show) { M.update(dt, t); M.D.lod(pixel(camera, a.dist ?? 30)); }
      if (!i) { bubbles.update(dt); splash.update(dt); }
    };
    const b = M.rig.b, at = (o, x, y, z, out) => out.set(x, y, z).applyMatrix4(o.matrixWorld), low = p => { if (p.y < .015) p.y = .015; };
    a.points = () => { at(b.head, 0, .02, .09, pts[0]); at(b.head, 0, .035, .03, pts[1]); at(b.neck, 0, .035, .02, pts[2]); at(b.chest, 0, .05, 0, pts[3]); at(b.loin, 0, .05, -.05, pts[4]); at(b.hips, 0, .05, -.02, pts[5]); at(b.t2, 0, .02, 0, pts[6]); if (M.cur.roll > 1.5) { at(b.head, 0, .0, .10, pts[0]); at(b.chest, 0, -.05, 0, pts[3]); at(b.loin, 0, -.05, -.05, pts[4]); at(b.hips, 0, -.05, 0, pts[5]); } if (!M.onLand) pts.forEach(low); return pts; };
    a.facing = out => out.set(0, 0, 1).transformDirection(b.head.matrixWorld);
    family.push(a);
  });
  return family;
}
