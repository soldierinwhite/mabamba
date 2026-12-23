// Nile crocodile: a 3.6 m basker on the mud bank, and a smaller one cruising the bend.
import * as THREE from 'three';
import * as K from './kit.js';
import { sheet, tube, merge, sculpt, skinMat, eyes, part, mix, col, createSpray, fromCanoe, standIn, apparent } from './beastkit.js';
import { quality, clamp, lerp, smooth, damp, angleDelta } from '../shared.js';

const { cone, ell, ball, chain, mirror, wob } = K, PI = Math.PI, H = -.062;      // H lowers the head so the chin rests on the mud
export const SWIM_LINE = .40;                // model height of the water when only eyes, nostrils and a few scutes show

const makeRig = () => K.makeRig({
  hips: { at: [0, .18, -.2] }, chest: { at: [0, .18, .5], parent: 'hips' }, neck: { at: [0, .17, .98], parent: 'chest' }, head: { at: [0, .18 + H, 1.2], parent: 'neck' }, jaw: { at: [0, .16 + H, 1.235], parent: 'head' },
  tail1: { at: [0, .15, -.45], parent: 'hips' }, tail2: { at: [0, .12, -.8], parent: 'tail1' }, tail3: { at: [0, .1, -1.13], parent: 'tail2' }, tail4: { at: [0, .08, -1.47], parent: 'tail3' },
  'arm.L': { at: [.25, .17, .82], parent: 'chest', mirror: true }, 'hand.L': { at: [.45, .12, .71], parent: 'arm.L', mirror: true }, 'leg.L': { at: [.22, .17, -.17], parent: 'hips', mirror: true }, 'foot.L': { at: [.46, .15, .02], parent: 'leg.L', mirror: true },
  'lid.L': { at: [.07, .259 + H, 1.392], parent: 'head', mirror: true },
});
const OLIVE = '#44453a', DARK = '#181915', FLANK = '#6c684b', BELLY = '#b3a680', MUD = '#7c7567', FLESH = '#e8ac74', DEEP = '#d5824f';

// half width of the upper jaw along the head: two swellings with a notch between, as in the living animal
const jawX = z => { const t = clamp((1.755 - z) / .5); return .02 + .044 * Math.sqrt(clamp(t / .07)) + .022 * Math.exp(-(((t - .44) / .13) ** 2)) - .017 * Math.exp(-(((t - .235) / .045) ** 2)) + .062 * smooth(.45, 1, t) + .012 * t; };
const lipY = z => { const t = clamp((1.755 - z) / .5); return .147 + H - .010 * Math.sin(t * 13.5 - .6) * (1 - t * .4) - .012 * smooth(.6, 1, t); };      // the wavy smile

const paint = (c, x, y, z, nx, ny, nz) => {
  const n = K.noise2(x * 11 + 30, z * 11 + y * 9), n2 = K.noise2(x * 43 + 9, z * 43 + y * 37), ax = Math.abs(x);
  const band = z < 1 ? smooth(.35, .75, Math.sin(z * 19 + Math.sin(x * 9) * .7) * .5 + .5 + (n - .5) * .7) : 0;                                              // dark saddles and tail rings
  const top = smooth(-.25, .65, ny + (n - .5) * .3);
  c.copy(col(FLANK)).lerp(col(OLIVE), top).lerp(col(BELLY), smooth(-.1, -.75, ny) * .9).lerp(col(DARK), band * (.38 + .5 * top) * (z < -.4 ? 1.1 : .8));
  if (z > 1.15) c.lerp(col(DARK), smooth(.5, .72, n2) * .45 * top);                                                                                         // freckled snout
  c.lerp(col(MUD), clamp(smooth(.16, .03, y + (n - .5) * .14) * .85 + smooth(.62, .75, n) * .3 * top) * (ny > -.6 ? 1 : .4));                                    // dried mud
  c.multiplyScalar(.82 + n2 * .36);
};
const rows = (x, y, z) => { // transverse rows of plates on back, flanks and tail
  const s = z < .95 ? 1 : 0, g = Math.abs(((z / .072) % 1 + 1) % 1 - .5) * 2; return s * (smooth(.75, 1, g) * .006 - .002) + (K.noise2(x * 60 + 9, z * 60 + y * 50) - .5) * .004;
};

function build(f, detail) {
  const rig = makeRig(), up = (o, b) => ({ ...o, bone: b });
  const flat = [1.32, 1, 1], tl = [.78, 1.05, 1];
  // tail: many short segments, round at the root and blade-like at the tip
  const TZ = [-.15, -.34, -.53, -.73, -.94, -1.16, -1.39, -1.62, -1.84], TH = [.178, .16, .14, .122, .105, .088, .07, .05, .018], TW = [.21, .165, .13, .1, .076, .056, .038, .023, .008];
  const tail = TZ.slice(1).map((z, i) => { const a = TH[i], b = TH[i + 1], w = (TW[i] + TW[i + 1]) / (a + b); return cone([0, a + .008, TZ[i]], a, [0, b + .008, z], b, { bone: i < 1 ? 'hips' : i < 3 ? 'tail1' : i < 5 ? 'tail2' : i < 6 ? 'tail3' : 'tail4', k: .05, flat: [w, 1, 1] }); });
  const solids = [
    cone([0, .2, 1.02], .13, [0, .2, .72], .175, { bone: 'chest', k: .1, flat: [1.25, .95, 1] }), cone([0, .205, .72], .178, [0, .215, .28], .195, { bone: 'chest', k: .12, flat }), cone([0, .215, .28], .195, [0, .195, -.18], .172, { bone: 'hips', k: .12, flat }),
    ell([0, .075, .36], [.355, .135, .58], { bone: 'chest', k: .1 }),                                       // belly spreading on the ground: widest where it meets the mud
    ell([0, .07, -.16], [.265, .125, .40], { bone: 'hips', k: .09 }), ell([0, .085, 1.02], [.165, .10, .24], { bone: 'neck', k: .08 }),
    ...tail,
    cone([0, .185, 1.0], .12, [0, .185 + H * .8, 1.24], .1, { bone: 'neck', k: .08, flat: [1.3, .92, 1] }),
    mirror([
      ell([.125, .125, 1.1], [.075, .08, .15], { bone: 'neck', k: .07 }),                                    // jowls
      cone([.23, .17, .82], .07, [.45, .12, .71], .05, { bone: 'arm.L', k: .07 }), cone([.45, .12, .71], .05, [.5, .035, .87], .03, { bone: 'hand.L', k: .03 }), ell([.51, .024, .91], [.045, .022, .05], { bone: 'hand.L', k: .03 }),
      cone([.2, .17, -.17], .105, [.46, .15, .02], .068, { bone: 'leg.L', k: .08 }), cone([.46, .15, .02], .066, [.52, .045, -.18], .036, { bone: 'foot.L', k: .04 }), ell([.545, .025, -.1], [.045, .024, .1], { bone: 'foot.L', k: .03, rot: [0, .25, 0] }),
    ]),
  ];
  const y = v => v + H;
  const upper = [
    cone([0, y(.2), 1.22], .105, [0, y(.196), 1.4], .076, { k: .05, flat: [1.32, .72, 1] }),
    cone([0, y(.19), 1.36], .078, [0, y(.17), 1.66], .046, { k: .04, flat: [1.05, .62, 1] }), ell([0, y(.166), 1.69], [.06, .03, .062], { k: .03 }), ell([0, y(.194), 1.705], [.032, .02, .032], { k: .02 }),
    [...Array(11)].map((_, i) => { const z = 1.725 - i * .042, x = jawX(z); return mirror([ell([x - .016, lipY(z) + .017, z], [.017, .0165, .028], { k: .022 })]); }),       // lip with festoons
    mirror([
      ell([.085, y(.243), 1.275], [.045, .024, .07], { k: .03, rot: [.08, .2, 0] }),                         // flat skull table
      ell([.056, y(.252), 1.392], [.027, .031, .047], { k: .025 }), cone([.05, y(.247), 1.42], .014, [.026, y(.2), 1.6], .008, { k: .02 }),   // orbit, ridge down the snout
      ell([.108, y(.178), 1.25], [.056, .066, .1], { k: .05 }),
      ell([.013, y(.213), 1.713], [.005, .012, .010], { sub: true, k: .004, rot: [.3, .6, 0] }), ball([.078, y(.259), 1.392], .021, { sub: true, k: .004 }),
    ]),
    ell([0, y(.118), 1.5], [.05, .036, .2], { sub: true, k: .02 }),
  ].flat(9).map(o => up(o, 'head'));
  const lower = [
    cone([-.09, y(.16), 1.235], .036, [.09, y(.16), 1.235], .036, { k: .03 }), ell([0, y(.105), 1.3], [.1, .032, .12], { k: .04 }), ell([0, y(.108), 1.5], [.055, .022, .2], { k: .03 }), ell([0, y(.12), 1.68], [.042, .022, .05], { k: .03 }),
    mirror([cone([.098, y(.13), 1.25], .036, [.074, y(.123), 1.46], .03, { k: .03 }), cone([.074, y(.123), 1.46], .03, [.043, y(.127), 1.69], .024, { k: .03 })]),
    ell([0, y(.165), 1.5], [.045, .036, .22], { sub: true, k: .02 }),
  ].flat(9).map(o => up(o, 'jaw'));
  const all = [...solids, ...upper];
  const body = sculpt(all, { cell: .0225 * f, rig, spread: .055, paint, displace: (x, y, z) => rows(x, y, z) + smooth(1.056, 1.085, z) * .012, box: [[-9, -9, -9], [9, 9, 1.09 + .022 * f]] });
  const head = sculpt(all, { cell: .0096 * f, rig, spread: .055, box: [[-.26, -.05, 1.055], [.26, .4, 9]],
    displace: (x, y, z) => z < 1.2 ? 0 : (K.noise2(x * 90 + 50, z * 70 + y * 80) - .5) * .0045 - .002 * smooth(.6, 1, Math.sin(z * 95 + Math.abs(x) * 60)) * smooth(1.68, 1.4, z),
    paint: (c, x, y, z, nx, ny, nz) => { paint(c, x, y + .05, z, nx, ny, nz); const in_ = z > 1.24 && z < 1.67 && ny < -.1 && Math.abs(x) < jawX(z) - .016 && y < .2; if (in_) c.copy(col(FLESH)).multiplyScalar(2.9 + K.noise2(x * 80, z * 30) * .3); } });
  const jaw = sculpt(lower, { cell: .0096 * f, rig, spread: .02, displace: (x, y, z) => (K.noise2(x * 90 + 50, z * 70 + y * 80) - .5) * .003,
    paint: (c, x, y, z, nx, ny, nz) => { paint(c, x, y + .05, z, nx, ny, nz); c.lerp(col(BELLY), .35); if (z > 1.2 && z < 1.66 && ny > .15 && Math.abs(x) < jawX(z) - .03) c.copy(col(FLESH)).multiplyScalar(.8 + K.noise2(x * 80, z * 30) * .3); if (z < 1.27 && Math.abs(x) < .09) c.copy(col(DEEP)).multiplyScalar(.7); } });

  // find the body surface (and its bone weights) above a point, to seat the armour on it
  const P = body.attributes.position, N = body.attributes.normal, S = body.attributes.skinIndex, W = body.attributes.skinWeight;
  const seat = (x, z) => { let b = 0, bd = 1e9; for (let i = 0; i < P.count; i++) { if (N.getY(i) < .15) continue; const d = (P.getX(i) - x) ** 2 + (P.getZ(i) - z) ** 2 - P.getY(i) * .0005; if (d < bd) { bd = d; b = i; } } return b; };
  const wear = (g, i) => { const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let q = 0; q < n * 4; q++) { si[q] = S.array[i * 4 + q % 4]; sw[q] = W.array[i * 4 + q % 4]; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g; };
  const a0 = u => (u - .5) * 2, armour = [], keel = [0, .42, 1, .42, 0], tmp = new THREE.Color();
  const scute = (x, z, w, l, h) => { const i = seat(x, z), y0 = P.getY(i) + (N.getX(i) / -N.getY(i)) * (x - P.getX(i)), nx = N.getX(i), ny = N.getY(i), jit = K.noise2(x * 91 + 5, z * 77); h *= .8 + jit * .5;
    armour.push(wear(sheet(4, R, (u, v) => { const a = (u - .5) * 2, e = Math.sin(PI * Math.min(1, v * .98 + .01)) ** .6, r = keel[Math.round(u * 4)] * (v < .05 || v > .95 ? 0 : (.35 + .65 * smooth(0, .8, v))) * h + (e - .55) * .006, dx = a * w * .5 * (.7 + .3 * e); return [x + dx * ny + nx * r, y0 - dx * nx + ny * r, z + (.5 - v) * l]; },
      { color: (u, v) => { paint(tmp, x + a0(u) * w * .5, y0, z + (.5 - v) * l, 0, 1, 0); const k = keel[Math.round(u * 4)]; return tmp.clone().multiplyScalar(.62 + k * .55 + (v > .7 ? .1 : 0)); }, rig, weight: 'hips', flip: false }), i)); };
  const R = detail && quality.level ? 4 : 2;   // rows along a scute
  for (let q = 0; q < 19; q++) { const z = .96 - q * .072, w = z > .75 ? .8 : 1; for (const [x, s, h] of [[.041, .078, .017], [.122, .076, .021], [.195, .062, .011]]) if (!(z < -.2 && x > .15)) for (const g of [1, -1]) scute(g * x * w, z, s * w, .07, h); }
  for (const [x, z, s] of [[.045, 1.085, 1.1], [-.045, 1.085, 1.1], [.045, 1.02, 1.05], [-.045, 1.02, 1.05], [.125, 1.045, .8], [-.125, 1.045, .8]]) scute(x, z, .085 * s, .072, .027);            // nuchal shield
  const fin = (x, z, h, lean) => { const i = seat(x, z), y0 = P.getY(i) - .008; paint(tmp, x, y0 + .1, z, 0, 1, 0); const base = tmp.clone(); armour.push(wear(sheet(6, 3, (u, v) => { const a = u * PI * 2, k = (1 - v) ** .8; return [x + lean * v * h + Math.cos(a) * .011 * k, y0 + h * v, z - v * h * .55 + Math.sin(a) * .036 * k]; }, { color: (u, v) => mix(base, DARK, .25 + .3 * (1 - v)), rig, weight: 'hips', flip: true }), i)); };
  for (let q = 0; q < 10; q++) { const z = -.42 - q * .066, t = q / 9; for (const g of [1, -1]) fin(g * lerp(.085, .02, t), z, lerp(.035, .072, t), g * .45 * (1 - t * .5)); }                 // double crest
  for (let q = 0; q < 12; q++) { const z = -1.1 - q * .06; fin(0, z, lerp(.085, .03, (q / 11) ** 1.5), 0); }                                                                                  // single crest

  // fingers, toes, webs and claws
  const limbs = [], claws = [];
  for (const g of [1, -1]) for (const [bone, w, fan, web] of [['hand', [.51, .02, .925], [[-.75, .07], [-.35, .1], [.05, .11], [.45, .1], [.95, .075]], .35], ['foot', [.56, .02, -.03], [[-.45, .12], [-.12, .155], [.22, .16], [.58, .13]], .75]]) {
    const b = `${bone}.${g > 0 ? 'L' : 'R'}`, tipOf = ([a, l], k = 1) => [g * (w[0] + Math.sin(a) * l * k), .012, w[2] + Math.cos(a) * l * k]; let prev = null;
    for (const t of fan) { const e = tipOf(t), m = tipOf(t, .5); limbs.push(tube([[g * w[0], .022, w[2] - .02, .017], [m[0], .024, m[2], .0145], [e[0], .011, e[2], .009], [e[0], .01, e[2], 0]], { sides: 6, color: '#7d7258', tip: '#8f8370', rig, bone: b }));
      const c = tipOf(t, 1.24); claws.push(tube([[e[0], .014, e[2], .0075], [(e[0] + c[0]) / 2, .015, (e[2] + c[2]) / 2, .0055], [c[0], .003, c[2], 0]], { sides: 5, color: '#1d1a14', tip: '#5d5342', rig, bone: b }));
      if (prev) { const A = prev, z0 = [g * w[0], .016, w[2]]; for (const fl of [false, true]) limbs.push(sheet(4, 3, (u, v) => { const p = tipOf(A, web), q = tipOf(t, web), s = Math.sin(u * PI) * .16; return [0, 1, 2].map(i => i === 1 ? .013 + (fl ? -.001 : .001) : lerp(z0[i], lerp(p[i], q[i], u), v * (1 - s))); }, { color: '#7d7050', rig, weight: b, flip: fl })); } prev = t; } }

  limbs.push(tube([[0, .066, -1.52, .046], [0, .052, -1.64, .036], [0, .036, -1.76, .023], [0, .022, -1.86, .010], [0, .018, -1.9, 0]], { sides: 8, color: '#6c684b', tip: '#2c2b22', flat: 1, up: [1, 0, 0], rig, bone: 'tail4' }).applyMatrix4(new THREE.Matrix4().makeScale(.5, 1, 1)));   // tail tip
  // cheeks between the jaws, inner and outer
  const cheek = g => [0, 1].map(i => sheet(6, 8, (u, v) => { const z = lerp(1.24, 1.315, u); return [g * (jawX(z) - .012 - i * .006 - Math.abs(v - .5) * .012), lerp(y(.155), y(.128), v), z - Math.sin(v * PI) * .05 * u]; }, { color: i ? DEEP : mix(FLESH, FLANK, .4), rig, weight: (u, v) => [['head', 1 - v], ['jaw', v]], flip: (g > 0) !== !!i }));
  const lid = g => sheet(8, 5, (u, v) => { const a = u * PI, e = lerp(-.05, 1.9, v), r = .0212, q = [Math.cos(a), Math.sin(a) * Math.cos(e), Math.sin(a) * Math.sin(e)]; return [g * (.0745 + q[1] * r * .85), y(.259) + q[2] * r, 1.392 + q[0] * r * 1.15]; }, { color: (u, v) => mix(FLANK, DARK, v * .5), rig, weight: g > 0 ? 'lid.L' : 'lid.R', flip: g < 0 });

  const skin = merge([body, head, jaw, armour, limbs, cheek(1), cheek(-1), lid(1), lid(-1)]); if (!detail) return { skin };

  // interlocking teeth: uppers hang outside the lower jaw, lowers rise in the gaps, the fourth lower one fills the notch
  const M = [...claws], tooth = (x, y0, z, l, r, out, bone, g) => M.push(tube([[g * x, y0, z, r], [g * (x + out * .35), y0 + l * .55, z + .001, r * .78], [g * (x + out * .3), y0 + l, z - .001, 0]], { sides: 6, color: '#b39a68', tip: '#efe6cf', rig, bone }));
  for (const g of [1, -1]) {
    for (let i = 0; i < 17; i++) { const z = 1.738 - i * .0268 - (i > 4 ? .006 : 0), t = (1.755 - z) / .5; if (Math.abs(t - .235) < .035) continue; const big = .55 + .6 * Math.exp(-(((t - .43) / .08) ** 2)) + .35 * Math.exp(-(((t - .12) / .06) ** 2)) - .15 * t, j = K.noise2(i * 3.7, g * 5 + 9) * .25; tooth(jawX(z) - .007, lipY(z) + .007, z, -.031 * (big + j), .0062 * (.6 + big * .5), .005, 'head', g); }
    for (let i = 0; i < 15; i++) { const z = 1.725 - i * .0268, t = (1.755 - z) / .5, four = Math.abs(t - .235) < .03; const big = four ? 1.5 : .6 + .3 * K.noise2(i * 5.1, g * 3 + 2) - .2 * t; tooth(jawX(z) - (four ? .001 : .013), y(.137), z, .027 * big, .006 * (.65 + big * .45), four ? .006 : .002, 'jaw', g); }
  }
  M.push(sheet(8, 10, (u, v) => { const a = (u - .5) * 2, w = lerp(.062, .022, v) * Math.min(1, Math.sin(PI * (.15 + v * .83)) ** .5 * 1.1); return [a * w, y(.135) + .010 * (1 - a * a) - (Math.abs(a) > .99 ? .012 : 0), lerp(1.27, 1.66, v)]; }, { color: (u, v) => mix('#d08a5c', '#e8bd8c', v * .6 + .3 * Math.abs(u - .5)), rig, weight: 'jaw', flip: true }));
  M.push(sheet(8, 5, (u, v) => { const a = (u - .5) * 2; return [a * .085, y(.125) + v * .034 * (1 - a * a * .5), 1.3 - v * .018]; }, { color: (u, v) => mix(DEEP, '#e0a070', v), rig, weight: 'jaw' }));                 // the fold that seals the throat
  return { skin, mouth: merge(M) };
}
let cache = null;
function shared() {
  if (cache) return cache;
  const near = build([2.05, 1.5, 1][quality.level], true), far = build([3.3, 2.8, 2.3][quality.level], false), rig = makeRig();
  const e = eyes([1, -1].map(g => ({ at: [g * .073, .259 + H, 1.392], yaw: g * 1.2, pitch: .2, r: .0195, bone: 'head' })), rig, { iris: '#9a8a2c', pupil: 'slit', pupilSize: .55, rim: '#1a1608' });
  return cache = { near, far, eyeGeo: e.geo, eyeMat: e.mat, mouthMat: skinMat({ size: .08, bump: .003, vary: .2, roughness: .32, sub: .35 }) };
}

export function buildModel() {
  const S = shared(), rig = makeRig(), B = rig.b, group = new THREE.Group(), c = [0, .15, 0], r = 2.5;
  const make = () => skinMat({ kind: 'scales', size: .17, bump: .018, vary: .55, roughness: .72, wetY: .02 }), mat = make(), lowMat = make(); lowMat.userData.u.uWetY = mat.userData.u.uWetY;
  const skin = part(S.near.skin, rig, mat, c, r), low = part(S.far.skin, rig, lowMat, c, r), mouth = part(S.near.mouth, rig, S.mouthMat, c, r, false), ball = part(S.eyeGeo, rig, S.eyeMat, c, r, false);
  low.visible = false; group.add(rig.root, skin, low, mouth, ball);
  const seed = Math.random() * 100, blink = K.blinker(seed, 9);
  let setFar = f => { low.visible = f; skin.visible = !f; };
  const M = {
    inWorld(cam) { setFar = standIn(skin, low, cam); ball.layers.set(1); mouth.layers.set(1); },
    group, rig, mat, action: 'idle', at: 0, gape: 0, special: false, swim: 0, crawl: 0, turn: 0, look: 0, lift: 0, ph: 0, hold: 8,
    setAction(n) { M.action = n; M.at = 0; if (n === 'swim') M.swim = 1; },
    lod(d) { setFar(d > 13); mouth.visible = d < 32; ball.visible = d < 35; },
    update(dt, t) {
      M.at += dt; let o = 0;
      if (M.action === 'special') { o = smooth(0, 1.9, M.at) * (1 - smooth(M.hold + 1.9, M.hold + 3, M.at)); if (M.at > M.hold + 3.1) M.setAction('idle'); }
      M.gape = o; M.special = o > .55;
      const sw = M.swim, cr = M.crawl; M.ph += dt * (cr * 7 + sw * (1.6 + M.speed * 2.2 || 1.6)); const p = M.ph, A = cr * .16 + sw * .1;      // body wave
      const br = Math.sin(t * .9 + seed), breath = 1 + Math.max(0, br) ** 2 * .018 * (1 - sw);
      B.chest.scale.set(breath, breath, 1); B.neck.scale.set(1 / breath, 1 / breath, 1);
      B.chest.rotation.set(-M.lift * .1 - sw * .13, Math.sin(p) * A * .5 + M.turn * .3, 0);
      B.neck.rotation.set(-.12 * o - M.lift * .18 - sw * .12, -Math.sin(p) * A * .5 + M.look * .4 + M.turn * .3, 0);
      B.head.rotation.set(-.3 * o + M.lift * .06 + sw * .29 + wob(t, .3, seed) * .006, M.look * .6 - Math.sin(p) * A * .3, 0);
      B.jaw.rotation.x = .62 * o + o * Math.sin(t * 1.1) * .015;
      for (let i = 1; i < 5; i++) B['tail' + i].rotation.y = Math.sin(p - i * .85) * A * (.7 + i * .35) + .11 * (1 - cr) * (1 - sw) * Math.sin(seed + i * .9) + wob(t, .2, seed + i) * .012 - M.turn * .25;
      const st = Math.sin(p), ct = Math.cos(p), sl = sw;               // legs paddle on mud, trail along the flanks in water
      for (const [g, k] of [[1, 'L'], [-1, 'R']]) { const s = st * g, q = ct * g;
        B['arm.' + k].rotation.set(0, g * (s * .5 * cr + sl * .9), g * (Math.max(0, q) * .25 * cr - sl * .35)); B['hand.' + k].rotation.set(0, g * (-s * .3 * cr + sl * 1.1), 0);
        B['leg.' + k].rotation.set(0, g * (-s * .5 * cr + sl * 1.0), g * (Math.max(0, -q) * .25 * cr - sl * .3)); B['foot.' + k].rotation.set(0, g * (s * .3 * cr + sl * .5), 0); }
      const bl = Math.max(blink(t * .5) , o * .25); B['lid.L'].rotation.z = -bl * 1.3; B['lid.R'].rotation.z = bl * 1.3;
    },
  };
  M.speed = 0; return M;
}

// ---------- in the world ----------
export function create(ctx) {
  const { scene, layout, sites, rng: R, sound, ripple } = ctx, spray = createSpray(scene, [140, 240, 380][quality.level]), pool = sites.crocWater, out = [], cn = [9, 0, 0], tmp = new THREE.Vector3();
  // the resting place: close to the water's edge and at an angle to it, so that a canoe in the bend sees the whole length of the animal, not just its snout
  const site = { x: sites.croc.x, z: sites.croc.z, heading: 0, nx: 1, nz: 0 };
  for (let i = 0; i < 40; i++) { const [nx, nz] = layout.shoreNormal(site.x, site.z), e = layout.shore(site.x, site.z) - 2.1; site.nx = nx; site.nz = nz; if (Math.abs(e) < .04) break; site.x += nx * e * .7; site.z += nz * e * .7; }
  site.heading = Math.atan2(site.nx, site.nz) + .98;
  const make = (k, cruiser) => {
    const M = buildModel(), g = M.group, B = M.rig.b, wet = M.mat.userData.u.uWetY; g.scale.setScalar(k); M.inWorld(ctx.camera); g.rotation.order = 'YXZ';
    const s = { x: cruiser ? pool.x + 3 : site.x, z: cruiser ? pool.z + 5 : site.z, yaw: cruiser ? 1 : site.heading, state: cruiser ? 'cruise' : 'bask', T: 0, v: 0, sink: 0, want: 0, sinkT: 25 + R() * 20, gape: 7 + R() * 6, gx: pool.x, gz: pool.z, pause: 0, wake: 0, y: 0, pitch: 0, roll: 0, alert: 0, inWater: cruiser, path: 0, dry: 1, turn: 0 };
    const line = -SWIM_LINE * k, ground = (x, z) => layout.height(x, z), pts = [...Array(7)].map(() => new THREE.Vector3());
    const LB = [['head', 0, .05, .2], ['head', 0, .01, .5], ['neck', 0, .13, .05], ['chest', 0, .2, 0], ['hips', 0, .17, 0], ['tail2', 0, .1, 0], ['tail4', 0, .05, -.1]], LW = [['head', 0, .06, .2], ['head', 0, .02, .5], ['head', .07, .07, .19], ['head', -.07, .07, .19], ['head', 0, .06, .05], ['neck', 0, .12, 0], ['chest', 0, .22, 0]];
    const pickGoal = () => { for (let i = 0; i < 12; i++) { const a = R() * 6.283, r = 3 + R() * 9, x = pool.x + Math.cos(a) * r, z = pool.z + Math.sin(a) * r; if (layout.shore(x, z) < -3) { s.gx = x; s.gz = z; return; } } s.gx = pool.x; s.gz = pool.z; };
    const steer = (gx, gz, sp, dt) => { const w = Math.atan2(gx - s.x, gz - s.z), e = angleDelta(s.yaw, w), st = clamp(e, -1, 1) * (s.v > .05 ? 1 : .2) * Math.min(1.3, .35 + sp); s.yaw += st * dt; s.turn = damp(s.turn, clamp(e, -.6, .6), 2, dt); return sp * clamp(1.15 - Math.abs(e) * .6, .25, 1); };
    const a = { group: g, special: false, visible: 1, size: 3.6 * k, dist: 99, model: M, state: s,
      points() { g.updateWorldMatrix(true, true); const L = s.inWater ? LW : LB; L.forEach(([b, x, y, z], q) => B[b].localToWorld(pts[q].set(x, y, z))); return pts; },
      facing: v => v.set(Math.sin(s.yaw), 0, Math.cos(s.yaw)),
      update(dt, t, env) {
        M.lod(apparent(a.dist, ctx.camera) / k); const P = env.player; fromCanoe(P, s.x + Math.sin(s.yaw) * k, s.z + Math.cos(s.yaw) * k, cn); const near = cn[0]; let v = 0, crawl = 0; s.T += dt;
        const shore = layout.shore(s.x, s.z);
        if (s.state === 'bask') {
          const wary = near < 14 || (P.noise > .5 && near < 24); s.alert = damp(s.alert, wary ? 1 : 0, 1.5, dt); M.look = damp(M.look, wary ? clamp(angleDelta(s.yaw, Math.atan2(P.pos.x - s.x, P.pos.z - s.z)), -.35, .35) : 0, 1.2, dt);
          if (M.action === 'idle' && (s.gape -= dt) < 0) { M.hold = 6.5 + R() * 3.5; M.setAction('special'); s.gape = M.hold + 16 + R() * 18; if (a.dist < 60) { B.head.getWorldPosition(tmp); sound('croc', tmp, .5); } }
          if (near < 7.5 || (P.noise > .6 && near < 17) || (P.noise > .85 && near < 24)) { s.state = 'slide'; s.T = 0; M.setAction('idle'); M.at = 99; window.game?.fled?.('The crocodile'); }
        } else if (s.state === 'slide') { // rise on the legs, swing round to the water, then toboggan down the bank on the belly
          M.look = damp(M.look, 0, 4, dt); const [nx, nz] = layout.shoreNormal(s.x, s.z), e = s.inWater ? 0 : angleDelta(s.yaw, Math.atan2(nx, nz)); if (s.T > .25) { s.yaw += clamp(e * 3, -2.4, 2.4) * dt; s.turn = clamp(e, -.8, .8); crawl = 1.5; } if (s.T > .45) v = lerp(1.2, 3.1, smooth(.4, 1.6, s.T)) * clamp(1.35 - Math.abs(e), .25, 1);
          if (shore < -1.7 * k - .8) { s.state = 'under'; s.T = 0; s.want = 1; pickGoal(); }
        } else if (s.state === 'under' || s.state === 'cruise') {
          if (s.state === 'under' && s.T > 5) { s.state = 'cruise'; s.T = 0; s.want = 0; s.sinkT = 30 + R() * 20; }
          const d = Math.hypot(s.gx - s.x, s.gz - s.z); if (s.pause > 0) s.pause -= dt; else if (d < 1.6) { pickGoal(); s.pause = 4 + R() * 12; }
          v = s.pause > 0 ? 0 : steer(s.gx, s.gz, s.state === 'under' ? 1.1 : .38, dt); M.look = damp(M.look, 0, 1, dt);
          s.sinkT -= dt; if (s.sinkT < 0 && s.state === 'cruise') { s.want = s.want ? 0 : 1; s.sinkT = s.want ? 5 + R() * 6 : 28 + R() * 25; }
          if (near < 5.5 && s.state === 'cruise') { s.want = 1; s.sinkT = Math.max(s.sinkT, 5); if (s.pause > 0) { s.pause = 0; pickGoal(); } }
          if (!cruiser && s.state === 'cruise' && s.T > 28 && Math.hypot(P.pos.x - site.x, P.pos.z - site.z) > 12 && P.noise < .5) { s.state = 'home'; s.T = 0; s.path = 0; s.want = 0; }
        } else if (s.state === 'home') { // swim to the foot of the bank, haul out, then swing round to face the water again
          const ox = site.x + site.nx * 7.5, oz = site.z + site.nz * 7.5; s.want = s.inWater && near < 6.5 ? 1 : 0;
          if (s.path === 0) { v = steer(ox, oz, .8, dt); if (Math.hypot(ox - s.x, oz - s.z) < 1.2) s.path = 1; }
          else if (s.path === 1) { v = steer(site.x, site.z, s.inWater ? .7 : .42, dt); if (!s.inWater) crawl = .7; if (Math.hypot(site.x - s.x, site.z - s.z) < .35 || s.T > 120) s.path = 2; }
          else { const e = angleDelta(s.yaw, site.heading); s.yaw += clamp(e, -.5, .5) * dt * .9 * Math.min(1, Math.abs(e) * 2 + .15); s.turn = clamp(e, -.8, .8); crawl = Math.min(.6, Math.abs(e)); s.x = damp(s.x, site.x, .6, dt); s.z = damp(s.z, site.z, .6, dt); if (Math.abs(e) < .04) { s.state = 'bask'; s.T = 0; s.gape = 8 + R() * 8; } }
          if (s.inWater ? near < 2.6 : near < 6 || (P.noise > .6 && near < 17)) { s.state = s.inWater ? 'under' : 'slide'; s.want = s.inWater ? 1 : 0; s.T = s.inWater ? 0 : .3; if (s.inWater) pickGoal(); }
        }
        s.v = damp(s.v, v, s.state === 'slide' ? 5 : 1.8, dt); let mx = Math.sin(s.yaw) * s.v * dt, mz = Math.cos(s.yaw) * s.v * dt;
        if (s.inWater && s.state !== 'home') { if (cn[0] < 2.6 + k) { const f = (2.6 + k - cn[0]) * dt * 1.6; mx += cn[1] * f; mz += cn[2] * f; } if (layout.shore(s.x + mx * 8 + Math.sin(s.yaw) * 1.8 * k, s.z + mz * 8 + Math.cos(s.yaw) * 1.8 * k) > -1 && s.state === 'cruise') { const [nx, nz] = layout.shoreNormal(s.x, s.z); s.gx = s.x + nx * 5; s.gz = s.z + nz * 5; mx *= .3; mz *= .3; } }
        s.x += mx; s.z += mz;
        // --- rest on whatever is higher: the mud or the water ---
        const c = Math.sin(s.yaw), d = Math.cos(s.yaw), f = 1.15 * k, y0 = Math.max(line, ground(s.x + c * f, s.z + d * f)), y1 = Math.max(line, ground(s.x, s.z)), y2 = Math.max(line, ground(s.x - c * f, s.z - d * f)), wasIn = s.inWater;
        s.inWater = y1 <= line + .02; const y = s.inWater ? Math.max((y0 + y2) / 2, y1) : (y0 + y1 * 2 + y2) / 4 - .03 * k, pitch = -Math.atan2(y0 - y2, 2 * f), roll = Math.atan2(Math.max(line, ground(s.x + d * .5 * k, s.z - c * .5 * k)) - Math.max(line, ground(s.x - d * .5 * k, s.z + c * .5 * k)), k); s.sink = damp(s.sink, s.want, s.want ? 1.4 : .6, dt);
        s.y = s.y === 0 ? y : damp(s.y, y, 9, dt); s.pitch = damp(s.pitch, pitch, 7, dt); s.roll = damp(s.roll, roll, 5, dt); M.swim = damp(M.swim, s.inWater ? 1 : 0, 3, dt); M.crawl = damp(M.crawl, crawl, 4, dt); M.speed = s.v; M.turn = damp(M.turn, s.turn, 2, dt); s.turn = damp(s.turn, 0, 1, dt);
        M.lift = damp(M.lift, s.state === 'slide' && !s.inWater ? 1 : s.alert * .35, 4, dt);
        g.position.set(s.x, s.y - s.sink * .3 * k + (s.inWater ? wob(t, .9, k * 9) * .006 : -.004 + M.crawl * .03), s.z); g.rotation.set(s.pitch - M.swim * .06, s.yaw, s.roll + M.crawl * Math.sin(M.ph) * .04);
        M.update(dt, t);
        s.dry = damp(s.dry, s.inWater ? 0 : 1, s.inWater ? 4 : .03, dt); wet.value = lerp(1.2, .03, smooth(0, .8, s.dry));          // wet back after a swim, drying slowly
        if (!wasIn && s.inWater && s.state === 'slide') { sound('splash', g.position, 1); for (const q of [-.6, 0, .6]) spray.emit(s.x + c * 1.2 + d * q, .05, s.z + d * 1.2 - c * q, c * 1.6 + d * q * 2, 2.6, d * 1.6 - c * q * 2, 1.4, 60, .012, 1.1); ripple(s.x + c, s.z + d, 1.7, 1); ripple(s.x + c * 1.8, s.z + d * 1.8, 1.0, .9); }
        if (s.state === 'slide' && s.v > 1.5 && s.T < 6) { const hx = s.x + c * 1.6, hz = s.z + d * 1.6; if (layout.shore(hx, hz) < 0 && Math.random() < dt * 30) { spray.emit(hx, .05, hz, c * 1.6, 1.6, d * 1.6, 1.2, 16, .010, .9); ripple(hx, hz, .7, .6); } }
        s.wake -= dt * (.6 + s.v * 3); if (s.wake < 0 && s.inWater && s.sink < .6 && a.dist < 80) { s.wake = .9; ripple(s.x + c * 1.62 * k, s.z + d * 1.62 * k, .22 + s.v * .25, .06 + s.v * .16); }
        a.visible = 1 - smooth(.3, .7, s.sink); a.special = M.special && s.state === 'bask'; a.size = (s.inWater ? 1.3 : 3.6) * k;
        if (!cruiser) spray.update(dt);
      } };
    out.push(a);
  };
  make(1, false); make(.62, true); return out;
}
