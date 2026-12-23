// Sitatunga: a shaggy bull with spiral horns and a rufous female, browsing in the flooded glade.
import * as THREE from 'three';
import { clamp, damp, smooth, lerp, angleDelta, noise2, rng, quality } from '../shared.js';
import { ell, ball, cone, chain, mirror, makeRig, toBone, wob, blinker } from './kit.js';
import { sculpt, repaint, melt, Splash, LV, coat, bare, merge, tube, flip, earShape, eyePair, blades, dress, pixel, Leg, Gait, spring, V } from './coat.js';

// ---------- anatomy (metres, shoulder 1.15) ----------
const HP = [0, 1.455, .73], HF = [0, -.42, .907], HU = [0, .907, .42];     // head frame: poll, forward along the nose, up out of the forehead
const H = (u, v, w = 0) => [w, HP[1] + HF[1] * u + HU[1] * v, HP[2] + HF[2] * u + HU[2] * v];
const HR = Math.atan2(.42, .907);
const JOINTS = {
  hips: { at: [0, .98, -.36] }, chest: { at: [0, .98, .04], parent: 'hips' }, neck1: { at: [0, 1.04, .32], parent: 'chest' }, neck2: { at: [0, 1.25, .53], parent: 'neck1' }, head: { at: [0, 1.445, .72], parent: 'neck2' },
  jaw: { at: H(.05, -.045), parent: 'head' }, 'ear.L': { at: H(-.005, .028, .052), parent: 'head', mirror: true }, 'lid.L': { at: H(.118, .024, .0500), parent: 'head', mirror: true }, tail: { at: [0, 1.06, -.72], parent: 'hips' },
  'f1.L': { at: [.105, .92, .25], parent: 'chest', mirror: true }, 'f2.L': { at: [.115, .67, .18], parent: 'f1.L', mirror: true }, 'f3.L': { at: [.105, .40, .225], parent: 'f2.L', mirror: true }, 'f4.L': { at: [.105, .115, .215], parent: 'f3.L', mirror: true },
  'h1.L': { at: [.095, .96, -.47], parent: 'hips', mirror: true }, 'h2.L': { at: [.12, .69, -.37], parent: 'h1.L', mirror: true }, 'h3.L': { at: [.11, .465, -.645], parent: 'h2.L', mirror: true }, 'h4.L': { at: [.11, .125, -.60], parent: 'h3.L', mirror: true },
};
const cache = {}, raw = {}, once = (k, f) => raw[k] ??= f();   // legs and head have the same shape in both sexes: sculpted once, painted twice
function geometry(bull) {
  const key = bull ? 'bull' : 'cow'; if (cache[key]) return cache[key];
  const rig = makeRig(JOINTS), rand = rng(bull ? 41 : 42), nk = bull ? 1 : .8, C = new THREE.Color();
  const base = new THREE.Color(bull ? '#5a4a3a' : '#84502e'), dark = new THREE.Color(bull ? '#3b2e24' : '#5a2c14'), pale = new THREE.Color(bull ? '#8a745d' : '#c98d58'), white = new THREE.Color('#efe6d6');
  const seg = (x, y, z, ax, ay, az, r) => Math.hypot(x - ax, y - ay, z - az) < r;
  // body colour at a rest-space point; hard edges are broken up with noise so that marks look like hair, not paint
  const bodyColor = (c, x, y, z) => {
    const ax = Math.abs(x), nn = noise2(x * 60 + y * 41, z * 60 + 3) - .5, n2 = noise2(z * 9 + 5, y * 9 + x * 7) - .5;
    c.copy(base).lerp(dark, clamp(smooth(1.02, 1.17, y) * (z < .3 ? .45 : 0) + n2 * .35, 0, .8)).lerp(pale, clamp(smooth(.86, .68, y) * smooth(.62, .5, y - .16) * (ax < .1 ? .7 : .15), 0, .8));
    if (z > .25 && y > 1) c.lerp(dark, bull ? .22 : 0);
    if (y < .72) c.lerp(dark, smooth(.74, .42, y) * (bull ? .85 : .55));
    // stripes down the flanks, a line of spots along the flank and on the haunch
    const ph = (z + .62 + (y - .9) * .07 + noise2(y * 7, z * 3) * .035) / .125, st = Math.abs(ph - Math.round(ph)) * .125, on = z > -.68 && z < .22 && y > .80 && y < 1.13;
    let w = on ? smooth(.013, .004, st + nn * .009) * smooth(1.14, 1.08, y) * smooth(.80, .88, y) * (.35 + .65 * noise2(z * 14, y * 11)) * (bull ? .42 : .95) : 0;
    for (const [sy, sz, r] of SPOTS) w = Math.max(w, smooth(r, r * .55, Math.hypot(y - sy, z - sz) + nn * .012) * (ax > .05 ? 1 : 0) * (bull ? .6 : 1));
    // two white throat patches, white on the inner legs and bands above the hooves
    if (z > .34) w = Math.max(w, smooth(.062, .045, Math.hypot(x * .8, y - .93, z - .51) + nn * .02), smooth(.056, .04, Math.hypot(x * .75, y - 1.255, z - .685) + nn * .02));
    if (y < .75) w = Math.max(w, smooth(.03, .02, Math.abs(y - .17) + nn * .012) * .8, ax < .1 ? smooth(.09, .05, Math.abs(y - .60)) * .7 : 0, smooth(.03, .015, Math.abs(y - .36) + nn * .012) * (ax < .105 ? .7 : 0));
    if (y < .075) { c.set('#17110d'); w = 0; }
    c.lerp(white, clamp(w));
    return c;
  };
  const headColor = (c, x, y, z) => {
    const dy = y - HP[1], dz = z - HP[2], u = dy * HF[1] + dz * HF[2], v = dy * HU[1] + dz * HU[2], ax = Math.abs(x), nn = noise2(x * 130 + v * 90, u * 130) - .5;
    c.copy(base).lerp(dark, (bull ? .35 : 0) + smooth(.16, .29, u) * (v > .012 ? .55 : .1) + (bull ? .25 : .0) * smooth(.02, .05, v)).multiplyScalar(1 + nn * .25);
    if (v < -.035) c.lerp(pale, .5);
    let w = 0; // chevron between the eyes, two cheek spots, white lips and chin
    if (v > .0) w = smooth(.0085, .004, Math.abs(u - .150 + ax * .75) + nn * .006) * smooth(.052, .04, ax) * smooth(.006, .015, ax);
    w = Math.max(w, smooth(.0135, .009, Math.hypot(u - .165, v + .012) + nn * .005) * (ax > .02 ? 1 : 0), smooth(.011, .007, Math.hypot(u - .125, v + .028) + nn * .005) * (ax > .02 ? 1 : 0));
    w = Math.max(w, smooth(.275, .30, u) * smooth(-.006, -.016, v) * .95, smooth(-.045, -.06, v) * smooth(.12, .2, u) * .8);
    c.lerp(white, clamp(w));
    if (u > .318 && v > -.014) c.lerp(C.set('#0d0b0a'), smooth(.316, .326, u + nn * .006));     // wet black nose
    const e = Math.hypot(u - .118, v - .024); if (ax > .03) c.lerp(C.set('#0e0907'), smooth(.026, .019, e) * .9); // dark eye rim
    return c;
  };
  const SPOTS = [[.93, -.60, .02], [.99, -.56, .016], [.87, -.56, .018], [.91, -.51, .015], [.83, -.63, .015], [.97, -.64, .015], [.82, -.18, .014], [.815, -.05, .015], [.82, .07, .013], [.83, -.31, .013], [.88, .29, .015], [.94, .33, .013]];

  const trunk = [
    ell([0, .915, .10], [.185, .255, .40], { bone: 'chest', k: .1 }), ell([0, .865, -.20], [.195, .215, .36], { bone: 'hips', k: .1 }), ell([0, .965, -.50], [.165, .20, .25], { bone: 'hips', k: .1 }),
    cone([0, 1.075, .22], .075, [0, 1.10, -.42], .085, { bone: 'chest', k: .09 }), cone([0, 1.09, -.3], .08, [0, 1.02, -.66], .075, { bone: 'hips', k: .08 }),
    cone([0, .97, .32], .15 * nk, [0, 1.22, .52], .098 * nk, { bone: 'neck1', k: .1 }), cone([0, 1.22, .52], .098 * nk, [0, 1.42, .70], .074, { bone: 'neck2', k: .06 }),
    mirror([
      ell([.10, .86, .25], [.075, .19, .12], { bone: 'f1.L', k: .07, rot: [.25, 0, 0] }), cone([.115, .78, .2], .068, [.115, .64, .18], .045, { bone: 'f1.L', k: .05 }),
      ell([.095, .83, -.47], [.092, .21, .17], { bone: 'h1.L', k: .08, rot: [-.3, 0, 0] }), cone([.115, .74, -.40], .085, [.12, .66, -.40], .06, { bone: 'h1.L', k: .06 }),
    ]),
  ];
  const limbs = [
    chain([[.115, .70, .185, .05], [.110, .56, .20, .034], [.105, .42, .223, .025]], { bone: 'f2.L', k: .02 }), ell([.105, .40, .228], [.026, .036, .028], { bone: 'f3.L', k: .015 }),
    cone([.105, .38, .223], .021, [.105, .15, .215], .0175, { bone: 'f3.L', k: .012 }), ell([.105, .118, .213], [.024, .028, .027], { bone: 'f4.L', k: .014 }),
    chain([[.12, .67, -.40, .058], [.115, .56, -.53, .038], [.11, .475, -.635, .026]], { bone: 'h2.L', k: .02 }), cone([.11, .50, -.625], .012, [.113, .60, -.535], .012, { bone: 'h2.L', k: .03 }), ell([.11, .462, -.645], [.024, .036, .031], { bone: 'h3.L', k: .015 }),
    cone([.11, .44, -.64], .023, [.11, .16, -.605], .0185, { bone: 'h3.L', k: .012 }), ell([.11, .127, -.602], [.025, .029, .028], { bone: 'h4.L', k: .014 }),
    // long splayed hooves: two banana shaped toes, and the dew claws behind
    [['f4.L', .105, .213], ['h4.L', .11, -.602]].map(([bone, x, z]) => [-1, 1].map(s => [
      cone([x + s * .010, .105, z + .012], .017, [x + s * .020, .045, z + .055], .0155, { bone, k: .008 }), chain([[x + s * .021, .036, z + .058, .0185], [x + s * .032, .018, z + .115, .0145], [x + s * .037, .012, z + .175, .006]], { bone, k: .006, color: '#17110d' }),
      cone([x + s * .017, .10, z - .024], .010, [x + s * .023, .062, z - .046], .006, { bone, k: .006, color: '#17110d' })])),
  ];
  const tail = chain([[0, 1.05, -.71, .035], [0, .95, -.775, .026], [0, .82, -.80, .016]], { bone: 'tail', k: .03 });
  const E = [HR, 0, 0];
  const skull = [
    ell(H(.035, .004), [.058, .060, .082], { rot: E, bone: 'head', k: .03 }), cone(H(.09, .002), .050, H(.27, -.004), .035, { bone: 'head', k: .035, flat: [.9, 1, 1] }), ell(H(.303, -.004), [.033, .029, .038], { rot: E, bone: 'head', k: .018 }),
    cone(H(.06, .036), .024, H(.27, .017), .015, { bone: 'head', k: .03 }), cone(H(-.05, -.02), .07, H(.03, -.01), .05, { bone: 'head', k: .04 }),
    mirror([ball(H(.110, .034, .033), .030, { bone: 'head', k: .018 }), ell(H(.09, -.030, .030), [.022, .036, .055], { rot: E, bone: 'head', k: .03 }), ball(H(.118, .024, .056), .0165, { sub: true, k: .008 }),
      ell(H(.329, .006, .017), [.011, .013, .012], { rot: E, bone: 'head', k: .008 }), ell(H(.340, .005, .021), [.0045, .008, .010], { rot: [HR, .5, 0], sub: true, k: .004 })]),
    cone(H(.24, -.026, -.05), .003, H(.24, -.026, .05), .003, { sub: true, k: .004 }), cone(H(.34, -.022, 0), .003, H(.19, -.028, .05), .0028, { sub: true, k: .004 }), cone(H(.34, -.022, 0), .003, H(.19, -.028, -.05), .0028, { sub: true, k: .004 }),
    cone(H(.06, -.050), .036, H(.275, -.034), .019, { bone: 'jaw', k: .02 }), ell(H(.288, -.034), [.021, .012, .030], { rot: E, bone: 'jaw', k: .012 }),
  ];
  const cell = LV(.038, .034, .028), lc = LV(.0190, .0153, .0118), hc = LV(.0110, .0088, .0064);
  const comb = (x, y, z) => y < .62 && z < .5 ? [0, -1, -.05] : z > .3 && y > .9 ? [x * .5, -.75, -.7] : [x * 1.2, -.85, -.65];
  const headComb = (x, y, z) => { const u = (y - HP[1]) * HF[1] + (z - HP[2]) * HF[2]; return u > .02 ? [x * 2, -HF[1] - .1, -HF[2]] : [x * 3, -.7, -.8]; };
  const headLen = (x, y, z) => { const dy = y - HP[1], dz = z - HP[2], u = dy * HF[1] + dz * HF[2], v = dy * HU[1] + dz * HU[2]; return Math.hypot(u - .118, v - .024) < .026 && Math.abs(x) > .034 ? 0 : lerp(.34, .13, smooth(.02, .22, u)); };
  const torsoLen = (x, y, z) => smooth(.60, .76, y) * (1 - smooth(.70, .78, z)) * (z > .3 ? 1.1 : 1);
  const trunkGeo = coat(sculpt([...trunk, ...tail], { cell, rig, spread: .035, paint: bodyColor }), { comb, len: torsoLen });
  const legGeo = coat(repaint(once('limbs', () => sculpt(limbs, { cell: lc, rig, spread: .022 })), bodyColor), { comb, len: () => 0, rough: (x, y) => y < .07 ? .35 : .85, hair: (x, y) => smooth(.05, .09, y) });
  const headGeo = coat(repaint(once('skull', () => sculpt(skull, { cell: hc, rig, spread: .012 })), headColor), { comb: headComb, len: () => 1, rough: (x, y, z, c) => c.r + c.g + c.b < .02 ? .28 : .8, hair: (x, y, z, c) => c.r + c.g + c.b < .02 ? .05 : 1 });
  const shellGeo = quality.level ? merge([trunkGeo.clone(), coat(repaint(once('fur', () => sculpt(skull, { cell: .0135, rig, spread: .012 })), headColor), { comb: headComb, len: (x, y, z, c) => c.r + c.g + c.b < .02 ? 0 : headLen(x, y, z) * (bull ? 1 : 1.35), hair: 2.6 })]) : null;

  const horn = s => { const pts = [], n = LV(18, 26, 34); for (let i = 0; i <= n; i++) { const t = i / n, w = .026 + .105 * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 1.15 + .03 * t * t, f = -.045 * Math.sin(t * Math.PI * 1.9) + .07 * t * t, b = H(.035 - .14 * t + f, .036 + .516 * t, 0); pts.push([s * w, b[1], b[2], .0235 * (1 - t) ** .72 + .0035]); }
    return bare(tube(pts, { sides: 12, rig, bone: 'head', ridge: (t, a) => { const k = s * t * 8.5 + (s > 0 ? 2.2 : .94); return 1 + (.34 * Math.max(0, Math.cos(a - k)) ** 5 + .12 * Math.max(0, Math.cos(a - k + 2.6)) ** 5 + .055 * Math.sin(t * 95) * (1 - t) ** 2) * (1 - t * .8); }, color: t => C.set('#6b563f').lerp(new THREE.Color('#33271c'), Math.sin(t * 40) * .3 + .3).lerp(new THREE.Color('#e9dcc0'), smooth(.90, .96, t)) }), .38); };
  const ears = [1, -1].map(s => bare(earShape({ at: H(-.012, .022, s * .048), dir: [s * .92, .42, -.22], face: [s * .35, .05, 1], len: .165, wid: .098, cup: .62, inner: '#c9a992', outer: bull ? '#4b3a2c' : '#8a4a22', rim: '#2a1c14', rig, bone: s > 0 ? 'ear.L' : 'ear.R' }), .8));
  const eyes = eyePair(rig, [1, -1].map(s => ({ at: H(.118, .024, s * .0500), dir: [s * .92, .10, .42], bone: 'head', lid: s > 0 ? 'lid.L' : 'lid.R', open: .34, low: 1.05, color: bull ? '#1d130c' : '#3a1c0c' })), .0185, { iris: '#2b160a', pupil: 'bar', pupilSize: .5 });
  // hair: shaggy coat, long fringe on throat and chest, fine face hair, white ear tufts, lashes
  const root = merge([trunkGeo.clone(), headGeo.clone()]), tmp = new THREE.Color(), up = V(), extra = [];
  for (const s of [1, -1]) {
    const e = rig.index(s > 0 ? 'ear.L' : 'ear.R'), hd = rig.index('head');
    for (let i = 0; i < 46; i++) { const t = .05 + rand() * .62, q = rand() * 2 - 1, o = H(-.012, .022, s * .048); extra.push({ at: [o[0] + s * .15 * t, o[1] + .062 * t + q * .03, o[2] - .02 * t - .008], dir: [s * (.55 + rand() * .4), .35 - q * .55, .35 + rand() * .3], up: [0, 0, 1], len: .035 + rand() * .03, wid: .0022, lift: .2, color: '#d9cbb8', index: e, soft: 0 }); }
    for (let i = 3; i < 16; i++) { const a = -.55 + i / 15 * 1.25; extra.push({ at: H(.118 + Math.sin(a) * .017, .024 + Math.cos(a) * .0125, s * (.0665 - Math.abs(a) * .003)), dir: [s, .15, Math.sin(a) * .8 + .3], up: [0, 1, 0], len: .014, wid: .0013, lift: .5, color: '#0a0706', index: hd, soft: 0 }); }
    for (let i = 0; i < 9; i++) extra.push({ at: H(.285 + rand() * .035, -.018 + rand() * .012, s * .025), dir: [s * .8, -.35 + rand() * .3, .4], len: .045 + rand() * .025, wid: .0009, lift: .1, color: '#1a1512', index: hd, soft: .1 });
  }
  const blade = blades(root, LV(1350, 3350, 9500), rand, (x, y, z, n) => {
    const u = (y - HP[1]) * HF[1] + (z - HP[2]) * HF[2], onHead = u > -.02 && z > .6 && y > 1.12;
    if (onHead) { headColor(tmp, x, y, z); if (tmp.r + tmp.g + tmp.b < .025) return null; if (Math.hypot(u - .118, (y - HP[1]) * HU[1] + (z - HP[2]) * HU[2] - .024) < .024 && Math.abs(x) > .035) return null; const l = lerp(.022, .011, smooth(.05, .22, u)); return { len: l * (.7 + rand() * .6), wid: .0017, lift: .5, sink: -.06, color: tmp.clone(), soft: 0, dark: .8 }; }
    bodyColor(tmp, x, y, z); let len = .048 + .03 * noise2(x * 12, z * 12 + y * 9), soft = .12, wid = .0056, lift = .34;
    if (z > .28 && y > .85) { const throat = clamp(-n.y * .6 + n.z * .75, 0, 1); len = lerp(.04, bull ? .088 : .05, throat); soft = .22 + throat * .35; }             // neck and chest fringe
    if (n.y < -.45 && y < .85) { len = bull ? .07 : .045; soft = .4; }                                                                                             // belly
    if (z < -.70) { len = .075; soft = .35; }                                                                                                                     // tail
    if (n.y > .75 && y > 1.08) { len *= bull ? 1.35 : 1; if (Math.abs(x) < .018 && z < .3) tmp.lerp(white, bull ? .25 : .1); }                                        // dorsal crest
    return { len: len * (bull ? 1 : .72) * (.7 + rand() * .65), wid, lift, color: tmp.clone(), soft, dark: .62 };
  }, { extra, weight: (x, y, z) => z > .62 && y > 1.12 ? 2.4 : z > .28 && y > .85 ? 1.5 : 1 });
  const body = merge([trunkGeo.clone(), legGeo, flip(legGeo, rig), headGeo, ears, eyes.lids, bull ? [horn(1), horn(-1)] : []]);
  return cache[key] = { body, far: melt(body, .045), farAt: 17, shell: shellGeo, blade, eyes, bladeShadow: false };
}

// ---------- the living model ----------
export function buildModel({ sex = 'bull', seed = 1 } = {}) {
  const bull = sex === 'bull', parts = geometry(bull), rig = makeRig(JOINTS), b = rig.b, group = new THREE.Group(), body = new THREE.Group(), S = bull ? 1 : .84;
  const D = dress(rig, parts, { length: bull ? .032 : .022, density: 170, scale: 150, sheen: bull ? [.05, .045, .04] : [.06, .048, .035], rim: 1.5, tip: bull ? 1.18 : 1.3 }, { layers: LV(0, 6, 9), center: [0, .9, .1], radius: 1.7 });
  body.add(rig.root, ...D.meshes); body.scale.setScalar(S); group.add(body);
  const legs = [['h', 'L'], ['f', 'L'], ['h', 'R'], ['f', 'R']].map(([k, s]) => new Leg(rig, [1, 2, 3, 4].map(i => `${k}${i}.${s}`)));
  const homes = [[.10, -.60], [.095, .215], [-.10, -.60], [-.095, .215]].map(h => h.map(v => v * S));
  const M = { group, body, rig, D, bull, S, pose: { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 }, ground: () => 0, onStep: null, neck: .1, neckTo: .1, yaw: 0, yawTo: 0, tiltTo: 0, tilt: 0, earMode: 0, chew: 0, bound: false, stare: 0, y: 0, bob: 0, treadmill: false, act: 'idle' };
  M.gait = new Gait(homes, (x, z) => M.ground(x, z)); const WALK = { off: [0, .22, .5, .72], duty: .66, stride: .84 * S, lift: .15 }, BOUND = { off: [0, .52, .06, .58], duty: .36, stride: 2.5 * S, lift: .26 };
  const blink = blinker(seed, 4.5), ear = [{ x: 0, v: 0, to: 0, n: 0 }, { x: 0, v: 0, to: 0, n: 0 }], tgt = V(), pitch = { x: 0, v: 0 }, lift = { x: 0, v: 0 }, roll = { x: 0, v: 0 }; let swish = 0, swishAt = 3, legReach = 0;
  M.setAction = a => { M.act = a; M.treadmill = a === 'special' || a === 'walk' || a === 'bound'; M.neckTo = a === 'alert' || a === 'bound' ? -.32 : a === 'idle' ? .1 : a === 'graze' ? 1.15 : .02; M.chew = a === 'idle' || a === 'graze' ? 1 : 0; M.earMode = a === 'alert' ? 1 : 0; M.demoSpeed = a === 'bound' ? 5.5 : .55; M.bound = a === 'bound'; };
  M.setAction('idle');
  M.update = (dt, t) => {
    const p = M.pose, g = M.gait; if (M.treadmill) { p.vz = M.demoSpeed; p.vx = 0; p.z += p.vz * dt; }
    g.mode = M.bound ? BOUND : WALK; g.step(dt, p.x, p.z, p.yaw, p.vx, p.vz, M.onStep);
    const f = g.feet, hindY = (f[0].p.y + f[2].p.y) / 2, foreY = (f[1].p.y + f[3].p.y) / 2, sp = Math.hypot(p.vx, p.vz), c = g.clock;
    // trunk: follows the mean footing, breathes, sways over the planted legs; in a bound it rocks and leaves the ground
    let gy = Math.min(M.ground(p.x, p.z) + .02, (M.ground(f[0].p.x, f[0].p.z) + M.ground(f[2].p.x, f[2].p.z) + M.ground(f[1].p.x, f[1].p.z) + M.ground(f[3].p.x, f[3].p.z)) / 4), pt = clamp((M.ground(f[0].p.x, f[0].p.z) - M.ground(f[1].p.x, f[1].p.z)) * .7, -.16, .16);
    if (M.bound) { const a = c * Math.PI * 2; gy += .10 + .16 * Math.sin(a * 1 + .6); pt += .20 * Math.sin(a - 1.0); } else if (sp > .05) gy += Math.sin(c * Math.PI * 4) * .012 - .015;
    M.neckTo > .7 && (gy -= .03 * smooth(.6, 1.1, M.neck));
    spring(lift, gy, 160, 22, dt); spring(pitch, pt, 120, 18, dt); spring(roll, sp > .05 ? Math.sin(c * Math.PI * 2 + .6) * .028 : wob(t, .33, seed) * .012, 40, 10, dt);
    body.position.y = lift.x + Math.sin(t * 1.9 + seed) * .002; b.hips.rotation.set(pitch.x, 0, roll.x); b.chest.rotation.set(M.bound ? .16 * Math.sin(c * Math.PI * 2 + .5) : Math.sin(t * 1.9 + seed) * .006, clamp(M.yaw * .08, -.08, .08), -roll.x * 1.4);
    const br = 1 + Math.sin(t * 1.9 + seed) * .008; b.chest.scale.set(br, 1, 1);
    // neck and head: nod with the stride, look where asked
    M.neck = damp(M.neck, M.neckTo, M.neckTo < M.neck ? 4.5 : 1.8, dt); M.yaw = damp(M.yaw, M.yawTo, 2.6, dt); M.tilt = damp(M.tilt, M.tiltTo, 3, dt);
    const nod = sp > .05 && !M.bound ? Math.sin(c * Math.PI * 4 + .5) * .045 : M.bound ? Math.sin(c * Math.PI * 2 + 2) * .12 : wob(t, .5, seed) * .012, n = M.neck + nod, yw = clamp(M.yaw, -1.9, 1.9);
    b.neck1.rotation.set(n * .75, yw * .32, 0, 'YXZ'); b.neck2.rotation.set(n * .4, yw * .33, 0, 'YXZ'); b.head.rotation.set(-n * (n < 0 ? .72 : .36) - pitch.x * .6 + M.tilt + (M.act === 'alert' || M.stare ? -.02 : wob(t, .7, seed + 2) * .02), yw * .36, -yw * .06 + M.earMode * .0, 'YXZ');
    const cp = t * 5.2, chewing = M.chew * smooth(-.2, .25, Math.sin(t * .42 + seed)); b.jaw.rotation.set(chewing * (.03 + .03 * Math.sin(cp)), chewing * Math.sin(cp + 1.1) * .05, 0);
    // ears swivel on their own; alert ears both point at the sound
    ear.forEach((e, i) => { const s = i ? -1 : 1; if (t > e.n) { e.n = t + .5 + Math.random() * 3; e.to = (Math.random() - .5) * 1.5; if (Math.random() < .3) e.v += (Math.random() < .5 ? -1 : 1) * 14; } spring(e, M.earMode ? s * -.42 : s * (e.to - .15), 90, 11, dt); const q = b[i ? 'ear.R' : 'ear.L']; q.rotation.set(M.earMode ? -.05 : Math.abs(e.x) * .12, e.x, s * (M.earMode ? .22 : M.bound ? -.4 : -.06 + e.x * s * .12)); });
    if (t > swishAt) { swishAt = t + 2 + Math.random() * 7; swish = 1; } swish = damp(swish, 0, 1.6, dt); b.tail.rotation.set(M.bound ? -1.2 : pitch.x * -.5 + .04, 0, Math.sin(t * 9) * swish * .55 + wob(t, 1.1, seed) * .05);
    { const k = M.stare ? 0 : blink(t); for (const s of ['L', 'R']) b['lid.' + s].quaternion.setFromAxisAngle(tgt.set(.42, 0, s === 'L' ? -.92 : .92).normalize(), k * 1.15); }
    // legs: feet live in the world, the body frame is only a view of it
    group.updateMatrixWorld(true); const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
    for (let i = 0; i < 4; i++) { const q = f[i], dx = q.p.x - p.x, dz = q.p.z - p.z, fold = q.swing ? -Math.sin(Math.PI * q.s) * (i & 1 ? 1.15 : .55) : 0, toe = q.swing ? Math.sin(Math.PI * q.s) * .75 : 0;
      tgt.set(dx * cy - dz * sy, q.p.y + legs[i].ankle * S, dx * sy + dz * cy).applyMatrix4(group.matrixWorld);
      legs[i].solve(tgt, fold, toe, pitch.x + (i & 1 ? b.chest.rotation.x : 0)); }
    D.u.uFlow.value.set(-roll.v * .4, -1, -clamp(sp * .12, 0, .7));
  };
  return M;
}

// ---------- life in the glade ----------
const GLADE = { x: -96, z: -91, r: 9 }, POOL = { x: -92, z: -76 };
export function create({ scene, camera, layout, sites, rng: rand, sound, ripple }) {
  const { shore, height, shoreNormal } = layout, splash = new Splash(scene), pair = [];
  // the wading line: ordered points in knee to belly deep water along the open front of the glade
  const edge = []; for (let a = 0; a < 6.283; a += .045) for (let r = 3; r < 22; r += .25) { const x = POOL.x + Math.cos(a) * r, z = POOL.z + Math.sin(a) * r; if (shore(x, z) > -1.15) { if (Math.hypot(x - GLADE.x, z - GLADE.z) < 10.8) edge.push([x, z]); break; } }
  const outer = sites.sitatunga.map(([x, z]) => { const [nx, nz] = shoreNormal(x, z); return [x + nx * 2.9, z + nz * 2.9]; }), inner = sites.sitatunga;
  const away = (() => { const d = Math.hypot(GLADE.x - POOL.x, GLADE.z - POOL.z); return [(GLADE.x - POOL.x) / d, (GLADE.z - POOL.z) / d]; })();
  const prime = h => (h >= 5.9 && h < 9) || (h >= 16.5 && h < 19.3), v = V();

  for (const sex of ['bull', 'cow']) {
    const i = pair.length, M = buildModel({ sex, seed: i * 1.7 + 1 }), P = M.pose, st = { mode: 'feed', t: 0, until: 6 + i * 5, tx: 0, tz: 0, speed: 0, neckAt: 0, wadeAt: 12 + i * 22, path: null, k: 0, fear: 0, wake: 0, hide: 0, gone: 0, spot: i };
    [P.x, P.z] = i ? inner[1] : outer[0]; P.yaw = rand() * 6; st.tx = P.x; st.tz = P.z;
    const pts = Array.from({ length: 8 }, V), a = { group: M.group, special: false, visible: 1, size: i ? 1.2 : 1.4, model: M, state: st };
    M.ground = height; M.setAction('idle');
    M.onStep = (p, leg) => { if (p.y < 0) { const hard = M.bound; ripple(p.x, p.z, hard ? 1.1 : .55, hard ? .8 : .28); if (hard) { splash.at(p.x, .02, p.z, 1.5, 9, P.vx * .25, P.vz * .25); if (leg & 1) sound('splash', v.set(p.x, 0, p.z).clone(), .8); } else { splash.at(p.x, .01, p.z, .32, 3); if (leg === 1 && st.mode === 'wade') sound('splash', v.set(p.x, 0, p.z).clone(), .16); } } };
    const go = (x, z) => { st.tx = x; st.tz = z; };
    const spot = hour => { const open = prime(hour) || rand() < .25, s = (open ? outer : inner)[st.spot = (st.spot + 1 + (rand() * 2 | 0)) % 3]; return [s[0] + (rand() - .5) * 1.2, s[1] + (rand() - .5) * 1.2]; };
    const set = (m, t) => { st.mode = m; st.t = 0; M.bound = m === 'flee'; M.stare = m === 'alert' ? 1 : 0; M.earMode = m === 'alert' || m === 'flee' ? 1 : 0; M.act = m; if (t) st.until = t; };
    // walk or bound towards the goal; returns the distance left
    const steer = (dt, top) => {
      const dx = st.tx - P.x, dz = st.tz - P.z, d = Math.hypot(dx, dz); let want = Math.atan2(dx, dz);
      if (d < .22) { st.speed = damp(st.speed, 0, 6, dt); } else { const e = angleDelta(P.yaw, want), rate = M.bound ? 4.5 : 1.15; P.yaw += clamp(e, -rate * dt, rate * dt); st.speed = damp(st.speed, top * clamp(1.15 - Math.abs(e) * .7, .12, 1) * clamp(d * 1.4, .25, 1), M.bound ? 3.5 : 2.2, dt); }
      P.vx = Math.sin(P.yaw) * st.speed; P.vz = Math.cos(P.yaw) * st.speed; P.x += P.vx * dt; P.z += P.vz * dt; return d;
    };
    a.update = (dt, t, env) => {
      if (a.dist > 110 && (a.held = (a.held || 0) + dt) < .1) return; if (a.held) { dt = a.held; a.held = 0; }   // far off: ten updates a second are plenty
      const pl = env.player, dx = pl.pos.x - P.x, dz = pl.pos.z - P.z, d = Math.hypot(dx, dz), loud = pl.noise * smooth(55, 10, d), toYou = clamp(angleDelta(P.yaw, Math.atan2(dx, dz)), -1.75, 1.75);
      st.t += dt; let left = 0; a.special = false; M.tiltTo = 0;
      // fear rises with noise and closeness and drains slowly in silence
      const threat = loud > .24 ? loud : d < 5 ? .5 : 0; st.fear = clamp(st.fear + (threat > 0 ? threat * .5 : -.16) * dt, 0, 1.4);
      if (st.mode === 'feed' || st.mode === 'wade') {
        if (threat > 0 && st.fear > .05) { set('alert'); st.calm = 0; sound('rustle', M.group.position.clone(), .15); }
      }
      if (st.mode === 'feed') {
        left = steer(dt, .55); const still = left < .3;
        if (still && t > st.neckAt) { const r = rand(); M.neckTo = r < .5 ? 1.12 : r < .78 ? .5 : .02; M.yawTo = (rand() - .5) * (r < .78 ? .9 : 2.2); st.neckAt = t + (r < .78 ? 4 + rand() * 5 : 2.5 + rand() * 3.5); } else if (!still) { M.neckTo = .12; M.yawTo = 0; }
        M.chew = still ? (M.neckTo > 1 ? .5 : 1) : 0;
        if (still && st.t > st.until) { go(...spot(env.hour)); st.t = 0; st.until = 12 + rand() * 16; }
        if (t > st.wadeAt && d < 75 && edge.length > 6) { // walk out along the pool edge
          const n = edge.length, e0 = edge[0], e1 = edge[n - 1], fwd = Math.hypot(e0[0] - P.x, e0[1] - P.z) < Math.hypot(e1[0] - P.x, e1[1] - P.z); st.path = fwd ? edge.slice() : edge.slice().reverse(); st.k = 0; let best = 1e9; const half = Math.ceil(n * .45); for (let q = 0; q < half; q++) { const w = Math.hypot(st.path[q][0] - P.x, st.path[q][1] - P.z); if (w < best) { best = w; st.k = q; } }
          set('wade'); go(...st.path[st.k]); }
      } else if (st.mode === 'wade') {
        left = steer(dt, .62); M.neckTo = .1 + .25 * smooth(.2, .8, Math.sin(t * .35 + i)); M.yawTo = clamp(toYou, -.7, .7) * smooth(.3, .9, Math.sin(t * .27)); M.chew = 0;
        if (left < .7) { if (st.k < st.path.length - 1) go(...st.path[++st.k]); else { go(...spot(env.hour)); set('feed', 14 + rand() * 10); st.wadeAt = t + (prime(env.hour) ? 22 : 34) + rand() * 18; } }
        a.special = st.mode === 'wade' && height(P.x, P.z) < -.2 && st.speed > .12;
        if ((st.wake -= dt) < 0 && height(P.x, P.z) < -.15) { st.wake = .45; ripple(P.x + Math.sin(P.yaw) * .5, P.z + Math.cos(P.yaw) * .5, .9, .22); }
      } else if (st.mode === 'alert') { // freeze and stare; decide after three seconds
        st.speed = damp(st.speed, 0, 5, dt); P.vx = Math.sin(P.yaw) * st.speed; P.vz = Math.cos(P.yaw) * st.speed; P.x += P.vx * dt; P.z += P.vz * dt;
        M.neckTo = -.3; M.yawTo = toYou; M.chew = 0; st.calm = threat > 0 ? 0 : (st.calm || 0) + dt;
        if ((st.t > 3 && threat > .28 && st.fear > .45) || (st.t > 1.7 && (loud > .85 || d < 3.2))) {
          for (const o of pair) if (o.state.mode !== 'flee' && o.state.mode !== 'gone') o.bolt(o === a ? 0 : .25); sound('sitatunga', M.group.position.clone(), 1); window.game?.fled?.('The sitatunga');
        } else if (st.calm > 4) { set('feed', 10); st.neckAt = 0; st.wadeAt = Math.max(st.wadeAt, t + 8); }
      } else if (st.mode === 'flee') {
        if (st.t > st.lag) { left = steer(dt, 5.6); if (Math.random() < dt * 5 && height(P.x, P.z) > -.1) sound('rustle', M.group.position.clone(), .6); }
        M.neckTo = -.12; M.yawTo = 0; const k = shore(P.x, P.z); if (left && (left < 1.2 || st.t > 7)) { set('gone', 60 + rand() * 30); a.visible = 0; } else a.visible = 1 - smooth(8, 13, k + Math.max(0, Math.hypot(P.x - GLADE.x, P.z - GLADE.z) - GLADE.r));
      } else if (st.mode === 'gone') {
        P.vx = P.vz = st.speed = 0; M.neckTo = 0; if (st.t > st.until && loud < .4 && d > 4) { set('feed', 16); go(...inner[i]); a.visible = 1; st.fear = 0; st.wadeAt = t + 22 + rand() * 20; }
      }
      // keep the two apart
      const o = pair[1 - i]; if (o && st.mode !== 'gone') { const q = o.model.pose, ex = P.x - q.x, ez = P.z - q.z, w = Math.hypot(ex, ez); if (w < 1.7 && w > .01) { P.x += ex / w * (1.7 - w) * dt * 1.2; P.z += ez / w * (1.7 - w) * dt * 1.2; } }
      M.group.position.set(P.x, 0, P.z); M.group.rotation.y = P.yaw; M.group.userData.gone = st.mode === 'gone';
      for (const m of M.D.meshes) m.userData.off = st.mode === 'gone'; M.body.visible = st.mode !== 'gone';
      if (st.mode !== 'gone') { M.update(dt, t); M.D.lod(pixel(camera, a.dist ?? 30)); }
      if (!i) splash.update(dt);
    };
    a.bolt = lag => { set('flee'); st.lag = lag; const w = 13 + rand() * 4, s = (i ? -1 : 1) * 4; go(GLADE.x + away[0] * w - away[1] * s, GLADE.z + away[1] * w + away[0] * s); };
    a.wadeNow = () => { st.wadeAt = 0; }; a.edge = edge;
    const b = M.rig.b, at = (o, x, y, z, out) => out.set(x, y, z).applyMatrix4(o.matrixWorld);
    a.points = () => { at(b.head, 0, -.04, .16, pts[0]); at(b.head, 0, .03, .02, pts[1]); at(b.neck2, 0, 0, .02, pts[2]); at(b.neck1, 0, 0, 0, pts[3]); at(b.chest, 0, .08, .1, pts[4]); at(b.hips, 0, .06, .1, pts[5]); at(b.hips, 0, .04, -.24, pts[6]); at(b.chest, 0, -.12, .28, pts[7]); return pts; };
    a.facing = out => out.set(0, 0, 1).transformDirection(b.head.matrixWorld);
    pair.push(a);
  }
  return pair;
}
