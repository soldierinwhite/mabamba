// A pair of grey crowned cranes: feeding, watching, calling, and now and then dancing.
import * as THREE from 'three';
import { cone, ball, ell, chain, mirror, sculpt, makeRig, toBone, tint, skinned, hide, eye, mergeGeometries } from './kit.js';
import { U, quality, rng, clamp, lerp, smooth, damp, angleDelta } from '../shared.js';
import { curve, tube, vanes, featherMat, plumage, inset, foldSurface, makeWings, makeFeet, timeline, blinks } from './shoebill.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c);
const FW = V(0, .247, .969), UPN = V(0, .969, -.247), BC = V(0, .60, -.03), HIP = V(0, .58, 0);
const COL = { skin: '#ada69b', /* seen only between the feathers, in their shade: warm, so that it does not read as blue cuts */ body: '#96979a', neck: '#b5b7b8', edge: '#d2d7d8', white: '#bfc1ba', straw: '#bb9750', chestnut: '#4b2216', black: '#101113' };
const EYE = [.0186, 1.0495, .2005];
let shared = null; // both birds use the same geometry and materials

function wingList(R) {
  const L = [], fold = foldSurface({ C: BC, F: FW, N: UPN, f0: .15, f1: -.40, X: .120, D: .122, sag: -.02, prof: curve([[0, .74], [.18, .97], [.4, 1.0], [.65, .74], [.85, .46], [1.05, .22]]), top: u => lerp(34, 8, smooth(.1, .6, u)), low: u => lerp(124, 100, smooth(.4, 1, u)) });
  const lead = curve([[.08, 0], [.30, .065], [.53, -.03], [.70, .035]]), shade = (c, k = .16) => C(c).multiplyScalar(1 - k / 2 + R() * k), add = (f, o) => L.push({ f, ...o });
  for (let i = 0; i < 10; i++) { const k = i / 9, x = .50 + k * .19; const f = fold(.40 + k * .06, .55 - k * .6, -.012 - k * .002, -.3, 0); f.dir[1] -= .16; add(f, { x, c: lead(x) + .012, n: -.003 * k, psi: .10 + k * 1.10, len: .32 + .10 * Math.sin(k * 2.6) - k * .05, wid: .054, shape: 'flight', seg: 6, asym: -.45, curl: .008, color: shade(COL.black), edge: '#2a2c30', fringe: .3, lag: .5 }); }
  for (let i = 0; i < 13; i++) { const k = i / 12, x = .50 - k * .38; const f = fold(.38 - k * .04, .84 - k * 1.5, -.010 + k * .003, .1, .02); f.dir[1] -= .13 + R() * .05; f.dir[0] += (R() - .5) * .05; add(f, { x, c: lead(x) + .015, n: 0, psi: .08 - k * .14, len: .23 + k * .03 + R() * .035, wid: .056, shape: 'flight', seg: 5, curl: .016, color: shade(COL.chestnut, .3), edge: '#6a3a26', fringe: .35 }); }
  const row = (n, u, h, c, nn, len, wid, col, wrap = -.05, x0 = .10, x1 = .66) => { for (let i = 0; i < n; i++) { const k = (i + .5) / n, x = lerp(x1, x0, k), j = R() - .5; add(fold(u + j * .02, .98 - k * 1.9 + j * .06, h, -.1, .07), { x, c: lead(x) + c, n: nn, wrap, psi: .05 + smooth(.46, .68, x) * .7, len: len * (.92 + R() * .16), wid, seg: 4, curl: .008, color: shade(typeof col === 'function' ? col(k) : col, .1), edge: '#e6e4da', fringe: .6 }); } };
  // straw-gold plumes over the inner secondaries, loose and drooping
  for (let i = 0; i < 18; i++) { const k = i / 17, x = lerp(.34, .09, k), f = fold(.24 + R() * .08, .95 - k * 1.55, .006 + R() * .006, .35, .05); f.dir[1] -= .22; add(f, { x, c: lead(x) + .05, n: .008, psi: .02, wrap: -.03, len: .20 + R() * .07, wid: .020, shape: 'lance', seg: 5, curl: .02, color: shade(i % 4 === 3 ? '#d9bd7c' : COL.straw, .3), edge: '#e2c684', fringe: .5 }); }
  row(13, .26, .005, .010, .006, .135, .050, k => k < .75 ? COL.white : '#cbb277'); row(12, .18, .010, .000, .011, .105, .048, COL.white, -.06); row(11, .10, .014, -.010, .013, .085, .044, COL.white, -.03); row(10, .03, .015, -.022, .008, .070, .040, '#c9ccc8', .12); row(9, -.03, .012, -.030, -.004, .060, .038, '#a9b2b8', .5);
  for (let i = 0; i < 11; i++) { const x = lerp(.11, .64, i / 10); add(fold(.2, .7 - i * .13, -.028, 0, -.05), { x, c: lead(x) - .028, n: -.008, wrap: -.05, psi: .05 + smooth(.46, .68, x) * .7, len: .15, wid: .064, seg: 4, curl: 0, color: '#d2d2ca', edge: '#efece2', fringe: .3 }); }
  return L;
}
const RIG = () => makeRig({
  hips: { at: HIP.toArray() }, tail: { at: [0, .57, -.20], parent: 'hips' },
  n1: { at: [0, .655, .125], parent: 'hips' }, n2: { at: [0, .755, .180], parent: 'n1' }, n3: { at: [0, .855, .182], parent: 'n2' }, n4: { at: [0, .945, .168], parent: 'n3' }, head: { at: [0, 1.028, .172], parent: 'n4' }, jaw: { at: [0, 1.036, .200], parent: 'head' }, gular: { at: [0, 1.022, .196], parent: 'head' },
  'lid.L': { at: EYE, parent: 'head', mirror: true },
  'tibia.L': { at: [.056, .53, .0], parent: 'hips', mirror: true }, 'tarsus.L': { at: [.056, .285, .0], parent: 'tibia.L', mirror: true }, 'foot.L': { at: [.056, .016, .0], parent: 'tarsus.L', mirror: true }, 'toes.L': { at: [.056, .012, .010], parent: 'foot.L', mirror: true },
});

function build() {
  const lv = quality.level, R = rng(31), rig = RIG(), h = 'hips', ax = (f, n, x = 0) => V(x, 0, 0).add(BC).addScaledVector(FW, f).addScaledVector(UPN, n).toArray();
  const neckPts = [[0, .650, .115, .062], [0, .705, .160, .046], [0, .760, .182, .035], [0, .855, .184, .0265], [0, .945, .170, .0225], [0, 1.030, .172, .0215]];
  const bodyG = sculpt([
    ell(ax(0, 0), [.098, .100, .185], { rot: [-.25, 0, 0], color: COL.skin, bone: h, k: .05 }), ell(ax(.08, -.02), [.090, .088, .11], { rot: [-.4, 0, 0], color: COL.skin, bone: h, k: .06 }),
    cone(ax(-.10, .01), .070, ax(-.24, .02), .030, { color: COL.skin, bone: h, k: .05 }),
    chain(neckPts, { bones: ['n1', 'n1', 'n2', 'n3', 'n4'], color: COL.skin, k: .03 }),
    mirror([cone([.054, .56, 0], .050, [.056, .46, 0], .034, { color: COL.skin, bone: 'tibia.L', k: .04 }), cone([.056, .46, 0], .034, [.056, .36, 0], .0125, { color: COL.skin, bone: 'tibia.L', k: .02 })]),
  ], { cell: [.017, .0145, .0125][lv], rig, spread: .03 });
  // head: black velvet cap, white cheek, red over it. The pattern is painted by position
  const hd = 'head', blk = C(COL.black), wht = C('#dddcd4'), red = C('#a80f12'), hg = sculpt([
    ell([0, 1.047, .188], [.0225, .0245, .036], { color: COL.black, bone: hd, k: .015 }), ell([0, 1.064, .200], [.0175, .0145, .022], { color: COL.black, bone: hd, k: .012 }),
    mirror([ell([.0125, 1.043, .184], [.0110, .017, .021], { color: COL.black, bone: hd, k: .010 })]), cone([0, 1.035, .172], .021, [0, .985, .169], .0235, { color: COL.neck, bone: 'n4', k: .02 }),
    ell([0, 1.028, .204], [.012, .010, .018], { color: COL.black, bone: hd, k: .01 }),
  ], { cell: [.0052, .0042, .0036][lv], rig, spread: .010, paint: (c, x, y, z) => { if (y < 1.012) return; c.copy(blk);
    const a = Math.abs(x), cheek = Math.hypot((y - 1.040) / .0165, (z - .180) / .0165), top = Math.hypot((y - 1.0600) / .0065, (z - .181) / .0135); if (a > .011) { c.lerp(wht, smooth(1.08, .88, cheek)); c.lerp(red, smooth(1.12, .85, top)); } if (y < 1.022) c.lerp(C(COL.neck), smooth(1.022, 1.012, y)); } });
  const legs = [], put = (g, b) => legs.push(toBone(g, rig, b)), sd = [5, 6, 8][lv], lc = '#17181a';
  for (const [s, sf] of [[1, '.L'], [-1, '.R']]) { const X = .056 * s;
    put(tube([[X, .39, 0, .015], [X, .335, 0, .0088], [X, .300, 0, .0085], [X, .285, -.001, .0125], [X, .270, 0, .009]], sd, lc, 2), 'tibia' + sf);
    put(tube([[X, .298, 0, .0085], [X, .285, -.001, .0128], [X, .264, 0, .0085], [X, .15, 0, .0068], [X, .04, 0, .0074], [X, .016, .001, .0108], [X, .006, .003, .006]], sd, lc, lv ? 4 : 2), 'tarsus' + sf);
    for (const [a, l, b] of [[-.42, .068, 'toes'], [.02, .086, 'toes'], [.46, .072, 'toes'], [Math.PI - .3, .032, 'foot']]) { const sx = Math.sin(a) * s, cz = Math.cos(a), p = (d, y, r) => [X + sx * d, y, cz * d + .002, r]; put(tube([p(-.002, .011, .006), p(l * .3, .0085, .0060), p(l * .6, .0072, .0048), p(l * .88, .0065, .0040), p(l + .004, .0055, .0030), p(l + .016, .0015, .0005)], Math.max(5, sd - 2), lc, 2), b + sf); } }
  // feathers
  const F = [], gap = lv ? 1 : 1.35, bid = b => ({ si: [rig.index(b), 0, 0, 0], sw: [1, 0, 0, 0] });
  F.push(...plumage(bodyG, 8, (x, y, z, nx, ny, nz) => {
    if (y < .50 && Math.abs(x) > .02 && z > -.09 && z < .09) return y < .375 ? null : { gap: .018 * gap, len: .045, wid: .027, color: COL.body, flow: [0, -1, -.2], lift: .08, edge: COL.edge, fringe: .35, seg: 3, high: .005 };
    if (y > .995) return null;
    if (y > .70 && z > .08) { const k = smooth(.70, .95, y); return { gap: lerp(.017, .0125, k) * gap, len: lerp(.085, .042, k), wid: lerp(.023, .0155, k), shape: 'lance', flow: [x * .5, -1, nz > 0 ? .1 : -.25], lift: .07, high: .004, edge: '#c9d1d5', fringe: .5, seg: 3, color: C(COL.body).lerp(C(COL.neck), k) }; }
    if (nz > -.1 && ny < .75 && z > .02) return { gap: .0185 * gap, len: .125, wid: .025, shape: 'lance', flow: [x * .8, -1, -.35], lift: .08, curl: .01, edge: '#ced4d6', fringe: .55, seg: 4, color: '#929396' }; // long breast plumes
    if (ny > .2) return { gap: .020 * gap, len: .115, wid: .026, shape: 'lance', flow: [x * .4, -.2, -1], lift: .06, edge: COL.edge, fringe: .5, seg: 4, color: '#909194' };
    return { gap: .024 * gap, len: .075, wid: .034, flow: [0, -.6, -1], lift: .06, edge: COL.edge, fringe: .4, seg: 3, color: '#9c9da0' };
  }));
  F.push(...plumage(hg, 4, (x, y, z) => y > 1.019 ? null : { gap: .0095, len: .036, wid: .0145, shape: 'lance', flow: [0, -1, 0], lift: .06, high: .003, edge: '#c9d1d5', fringe: .45, seg: 3, color: COL.neck }));
  for (let i = 0; i < 12; i++) { const k = (i - 5.5) / 5.5; F.push({ at: ax(-.21, .03 - Math.abs(k) * .01, k * .022), dir: [k * .14, -.60, -.8], up: [k * .3, .9, -.4], len: .19, wid: .044, shape: 'flight', seg: 4, color: '#15161a', edge: '#2d3036', fringe: .4, ...bid('tail') }); }
  inset(bodyG, (x, y) => y < .50 && Math.abs(x) > .02 ? .003 : y > .8 ? .003 : lerp(.010, .004, smooth(.66, .8, y)));
  // bill, wattle, lids
  const horn = [], hb = (g, b) => horn.push(toBone(g, rig, b)), lc2 = '#3a3d40';
  hb(tube([[0, 1.0465, .206, .0095], [0, 1.0455, .224, .0078], [0, 1.0425, .244, .0056], [0, 1.0385, .262, .0032], [0, 1.0365, .270, .0008]], 10, lc2, 3), hd);
  hb(tube([[0, 1.0380, .206, .0080], [0, 1.0378, .224, .0060], [0, 1.0370, .244, .0040], [0, 1.0360, .262, .0014]], 8, '#33363a', 3), 'jaw');
  { const g = new THREE.SphereGeometry(1, 14, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), w = 1 + smooth(.4, -.8, y) * .35 - smooth(-.7, -1, y) * .25; p.setXYZ(i, p.getX(i) * .0085 * w, 1.008 + y * .0195, .197 + p.getZ(i) * .0105 * w); } g.deleteAttribute('uv'); g.computeVertexNormals(); hb(tint(g, '#a30c10'), 'gular'); }
  const lid = s => { const g = new THREE.SphereGeometry(.0071, 12, 6, 0, 6.2832, 0, 1.571); g.translate(s * EYE[0], EYE[1], EYE[2]); g.deleteAttribute('uv'); return toBone(tint(g, '#2a2c30'), rig, s > 0 ? 'lid.L' : 'lid.R'); };
  // crown: stiff straw-gold bristles, each twisted, in a dome behind the cap
  const cr = [], nb = [90, 160, 260][lv];
  for (let i = 0; i < nb; i++) { const u = (i + .5) / nb, a = i * 2.39996, el = Math.acos(1 - u * .93), l = (.088 + R() * .026) * (1 - .12 * u), d = V(Math.sin(el) * Math.cos(a), Math.cos(el), Math.sin(el) * Math.sin(a)); d.applyAxisAngle(V(1, 0, 0), -.62).normalize();
    const o = V(d.x * .010, 1.058 + d.y * .006, .167 + d.z * .010), b = V((R() - .5) * .006, (R() - .5) * .006, (R() - .5) * .006), m = o.clone().addScaledVector(d, l * .5).add(b), e = o.clone().addScaledVector(d, l), r = lv ? .00062 : .0010;
    const g = tube([[...o.toArray(), r], [...m.toArray(), r * 1.05], [...e.toArray(), r * .55]], 3, C(['#d8a43c', '#e6bd62', '#c98f2c'][i % 3]), 1), c = g.attributes.color; for (let q = 0; q < 4; q++) c.setXYZ(8 + q, .16, .09, .03); cr.push(g); }
  const crown = toBone(mergeGeometries(cr), rig, hd);
  const cm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45 });
  cm.onBeforeCompile = s => { Object.assign(s.uniforms, { uSunDir: U.uSunDir, uSunColor: U.uSunColor }); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunDir,uSunColor;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{vec3 Ls=normalize((viewMatrix*vec4(uSunDir,0.)).xyz);float b=max(0.,dot(-normalize(vViewPosition),Ls));reflectedLight.directDiffuse+=diffuseColor.rgb*uSunColor*(.10+.75*b*b*b);}`); };
  cm.customProgramCacheKey = () => 'cranecrown';
  return { soft: mergeGeometries([bodyG, hg]), hard: mergeGeometries([...legs, ...horn]), plum: vanes(F), lids: mergeGeometries([lid(1), lid(-1)]), crown, wl: wingList(R),
    mSkin: hide({ detail: 'smooth', scale: .02, bump: 0, vary: .15, roughness: .95 }), mHorn: hide({ detail: 'scales', scale: .006, bump: .08, vary: .3, roughness: .5 }), mF: featherMat({ shaft: .10, thru: .42, root: .88 }), mW: featherMat({ thru: .6, shaft: .28 }), cm };
}

const STEP = 1.05; // seconds in the air for one leap
const DANCE = timeline([ // everything but the leaps
  [0, {}], [.7, { n: .6, hp: -.1 }], [1.5, { pitch: .42, np: 1.0, hp: .95, y: -.04, open: .25, a1: .1, tw: -.2 }], [2.0, { pitch: .10, np: .2, hp: .2, y: -.09, open: .8, a1: -.1, tw: -.35 }],
  [2.4, { n: 1, hp: -.35, open: 1, a1: .5, tw: -.25 }], [3.3, { n: .7, hp: -.15, open: 1, a1: .6, y: -.07, tw: -.3 }], [4.0, { pitch: .40, np: .95, hp: .9, open: .7, a1: .35, tw: -.4 }],
  [4.8, { n: .8, hp: -.2, open: .95, a1: .5, tw: -.3 }], [6.2, { n: .7, hp: -.1, open: .95, a1: .45, y: -.03, tw: -.3 }], [6.7, { n: .3, hp: .2, open: .9, a1: 0, y: -.10, tw: -.3 }],
  [7.1, { n: 1, hp: -.4, open: 1, a1: .5, tw: -.25 }], [8.0, { n: .5, hp: 0, open: 1, a1: .3, y: -.09, tw: -.3 }], [8.4, { n: 1, hp: -.4, open: 1, a1: .6, tw: -.25 }], [9.1, { n: .7, hp: 0, open: .9, a1: .4, y: -.05, tw: -.3 }],
  [9.9, { pitch: .45, np: 1.05, hp: 1.0, open: .35, a1: .15, tw: -.3 }], [10.8, { n: .5, hp: -.1 }],
]);
const LEAPS = [[2.05, .95], [6.85, 1.0], [8.05, .6]]; // start, height
const RATE = { y: 9, z: 9, pitch: 8, roll: 5, n: 4, np: 7, yaw: 5, hp: 8, hr: 5, jaw: 18, open: 7, a1: 18, a2: 18, tw: 8, side: 5, gul: 5 };

export function buildModel(seed = 1) {
  const S = shared ||= build(), group = new THREE.Group(), rig = RIG(), b = rig.b, rnd = rng(900 + seed); group.add(rig.root);
  const mk = (g, m) => { const o = skinned(g, rig, m); group.add(o); return o; }, lids = mk(S.lids, S.mHorn); mk(S.soft, S.mSkin); mk(S.hard, S.mHorn); mk(S.plum, S.mF).castShadow = false; mk(S.crown, S.cm); lids.castShadow = lids.visible = false;
  const wings = makeWings(S.wl, { rest: HIP, S: ax0(.10, .05, .085), wrist: .53, back: FW.clone().negate().toArray(), up: UPN.toArray(), mat: S.mW }); b.hips.add(wings);
  const eyes = [1, -1].map(s => { const e = eye(.0068, { iris: '#a9b9bd', pupilSize: .46, rim: '#181818' }); e.position.set(s * EYE[0], EYE[1], EYE[2]).sub(V(0, 1.028, .172)); e.rotation.y = s * 1.25; e.castShadow = false; e.layers.set(1); b.head.add(e); return e; });
  const feet = makeFeet(rig, group, { half: .055, ank: .016, yaw: .1 }); feet.reset();
  const P = {}, Q = {}, wp = { open: 0, a1: 0, a2: 0, tw: 0 }, blink = blinks(4, .16), trail = V(); for (const c in RATE) P[c] = Q[c] = 0; for (const n of ['n1', 'n2', 'n3', 'n4']) b[n].rotation.order = 'YXZ';
  let act = 'idle', auto = 'feed', at = rnd() * 3, sub = 0, peck = 0, fly = 0, phase = 0, jump = 0, called = 0;
  const M = { group, rig, feet, eyes, look: { yaw: 0, pitch: 0 }, vel: { x: 0, z: 0 }, special: false, flying: false, flare: 0, glide: 0, lag: 0, onCall: null, onStamp: null, get action() { return act; }, get time() { return at; }, get air() { return jump; },
    setAction(a) { if (a === act && a !== 'special') return; act = a; at = 0; called = 0; },
    update(dt, t) {
      at += dt; for (const c in Q) Q[c] = 0; let a = act, k = 1, dur = .48, stride = .30, lift = .10; M.special = false; jump = 0;
      if (a === 'idle') { sub -= dt; if (sub < 0) { const r = rnd(); auto = r < .55 ? 'feed' : r < .8 ? 'look' : 'preen'; sub = auto === 'feed' ? 4 + rnd() * 5 : auto === 'look' ? 3 + rnd() * 4 : 4 + rnd() * 3; } a = auto; }
      const sp = Math.hypot(M.vel.x, M.vel.z);
      if (a === 'feed') { // bill to the ground, quick jabs, one foot stamping to stir up insects
        peck -= dt; if (peck < -.35) peck = .5 + rnd() * 1.4; const jab = peck < 0 ? Math.sin(-peck / .35 * Math.PI) : 0, scan = Math.sin(t * .7 + seed) * .35;
        Q.pitch = .72 + jab * .16; Q.np = 2.0 + jab * .2; Q.hp = 1.2 + jab * .25; Q.y = -.08 - jab * .045; Q.yaw = scan * (1 - jab); Q.jaw = jab * .25; k = 1.8;
        if (sp < .02 && Math.sin(t * .5 + seed * 2) > .55) { const f = feet.F[(t * .1 | 0) % 2], o = feet.F[(t * .1 | 0) % 2 ^ 1]; if (f.k >= 1 && o.k >= 1) { f.k = 0; f.dur = .34; f.lift = .07; f.from.copy(f.p); f.to.copy(f.p); f.y0 = f.yaw; } }
      } else if (a === 'look') { Q.n = .8; Q.hp = -.02; const s = Math.floor(t * .55 + seed * 3.7); Q.yaw = M.look.w ? clamp(M.look.yaw, -1.6, 1.6) : (Math.sin(s * 12.9) * 43758.5 % 1) * 1.1; k = 1.4; }
      else if (a === 'walk') { Q.n = .25; Q.np = .12; Q.hp = .08; const s = Math.sin(t * 6.5); Q.z = .012 * s; Q.pitch = .04; }
      else if (a === 'preen') { const s = Math.sin(at * 5) * smooth(.8, 1.2, at); Q.side = 1; Q.np = 1.75 + s * .06; Q.hp = 1.15 + s * .14; Q.yaw = 2.5 + s * .08; Q.jaw = .10 + .10 * s; Q.open = .06; Q.a1 = .1; Q.pitch = -.05; }
      else if (a === 'call') { const c = smooth(.4, .7, at) * smooth(3.4, 3.1, at), hoot = c * (.5 + .5 * Math.sin(at * 9)); Q.n = 1; Q.hp = -.55 * c; Q.np = -.12 * c; Q.jaw = hoot * .32; Q.gul = c * (.7 + .5 * hoot); if (!called && at > .5) { called = 1; M.onCall?.(); } }
      else if (a === 'special') { const d = Math.max(0, at - M.lag); DANCE(d, Q); k = 1.7; dur = .24; stride = .30; lift = .12; M.special = at > 1 && at < 10.6;
        for (const [s, h] of LEAPS) { const u = (d - s) / (STEP * Math.sqrt(h)); if (u > 0 && u < 1) { jump = 4 * u * (1 - u) * h; Q.a1 = .25 + .75 * Math.cos(u * 9.4); Q.a2 = -.45 * Math.sin(u * 9.4 + .6); Q.y = 0; } }
        if (!jump && Q.open > .7) { Q.a1 += Math.sin(at * 7) * .16; Q.a2 -= Math.cos(at * 7) * .14; }
        Q.yaw = clamp(M.look.yaw, -1.2, 1.2) * .7; if (!called && at > 2.2 + M.lag * 2.4) { called = 1; M.onCall?.(); } if (at > 11.6) M.setAction('idle'); }
      fly = damp(fly, M.flying ? 1 : 0, 5, dt); if (fly < .002) fly = 0;
      if (fly) { phase += dt * 17; const w = Math.sin(phase), to = (c, v) => { Q[c] = lerp(Q[c], v, fly); }; k = 2; to('pitch', .18 - M.flare * .7); to('np', .75 - M.flare * .5); to('hp', .15); to('n', .6); to('yaw', 0); to('side', 0); to('a1', lerp(.18 + w * .62, .10, M.glide)); to('a2', lerp(Math.cos(phase) * .40 - .18, -.05, M.glide)); to('tw', Math.cos(phase) * .2 - M.flare * .3); to('y', -w * .03 * (1 - M.glide)); Q.open = Math.max(Q.open, smooth(.1, .7, fly)); }
      for (const c in P) P[c] = damp(P[c], Q[c], RATE[c] * k * (a === 'preen' ? .5 : 1), dt);
      const air = smooth(.02, .16, jump), sq = clamp((feet.spread - .11) * .22, 0, .06) * (1 - fly) * (1 - air), H = b.hips, br = Math.sin(t * 2.1 + seed);
      H.position.set(feet.sway * .014, HIP.y - .012 + P.y - sq + jump + br * .001, P.z); H.rotation.set(P.pitch, 0, P.roll - feet.sway * .03);
      const y = P.yaw, n = P.n, np = P.np, w = Math.sin(t * .9 + seed) * .012;
      const sd = P.side, mx = (a, c) => lerp(a, c, sd); // preening swings the neck round from its base
      b.n1.rotation.set(np * mx(.34, .06) - n * .16, y * mx(.18, .52), 0); b.n2.rotation.set(np * mx(.32, .34) + n * .02, y * mx(.22, .22), 0); b.n3.rotation.set(np * mx(.22, .38) + n * .10, y * mx(.22, .10), 0); b.n4.rotation.set(np * mx(.12, .22) + n * .04 + w, y * mx(.16, .06), 0);
      b.head.rotation.set(P.hp - P.pitch - np, y * .22, P.hr, 'YXZ'); b.jaw.rotation.x = P.jaw; b.gular.scale.set(1 + P.gul * .9, 1 + P.gul * .35, 1 + P.gul * .9); b.tail.rotation.x = P.open * -.15;
      wp.open = P.open < .004 ? 0 : P.open; wp.a1 = P.a1; wp.a2 = P.a2; wp.tw = P.tw; wings.pose(wp, wp);
      trail.set(0, H.position.y - (fly > .3 ? .02 : .47), fly > .3 ? -.55 : -.06 + .05 * Math.sin(at * 12)); feet.update(dt, { vx: M.vel.x, vz: M.vel.z, dur, stride, lift, fly: Math.max(fly, air), trail });
      const bl = blink(t); lids.visible = bl > .02; if (lids.visible) { b['lid.L'].rotation.set(-.2 + bl * 1.7, 1.25, 0, 'YXZ'); b['lid.R'].rotation.set(-.2 + bl * 1.7, -1.25, 0, 'YXZ'); }
    } };
  return M;
}
const ax0 = (f, n, x) => V(x, 0, 0).add(BC).addScaledVector(FW, f).addScaledVector(UPN, n).toArray();
// ---------------------------------------------------------------- the pair in the meadow
export function create({ layout, sites, rng: R, sound, ripple }) {
  const Y = V(0, 1, 0), m4 = new THREE.Matrix4(), ok = (x, z) => layout.shore(x, z) > 1.3 && layout.zoneAt(x, z) === 'meadow', gy = layout.height;
  const REST = [[0, 1.05, .19, 'head'], [0, 1.036, .265, 'head'], [0, .88, .183, 'n3'], [0, .68, .13, 'n1'], [0, .60, -.03, 'hips'], [0, .56, -.30, 'hips'], [.056, .28, 0, 'tarsus.L']];
  const home = V((sites.cranes[0][0] + sites.cranes[1][0]) / 2, 0, (sites.cranes[0][1] + sites.cranes[1][1]) / 2), far = [[66, 91], [62, 97], [63, 80]].map(p => V(p[0], 0, p[1]));
  // the pair acts as one: feeding side by side, both alert, both gone, or dancing together
  const pair = { mode: 'feed', t: 0, next: 18 + R() * 14, alarm: 0, centre: home.clone(), away: 0, D: 99, alert: 0 }, birds = [];
  const pick = b => { for (let i = 0; i < 14; i++) { const a = R() * 6.283, r = .8 + R() * 2.6, x = pair.centre.x + Math.cos(a) * r, z = pair.centre.z + Math.sin(a) * r, o = birds[1 - b.i].g.position; if (ok(x, z) && Math.hypot(x - o.x, z - o.z) > 1.3) { b.to = { x, z }; return; } } };
  const turn = (b, yaw, rate, dt) => { const e = angleDelta(b.g.rotation.y, yaw); b.g.rotation.y += clamp(e, -rate * dt, rate * dt); return e; };
  const go = (b, x, z, sp, dt) => { const g = b.g.position, dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz), v = b.M.vel; if (d < .08) { v.x = v.z = 0; return true; } const e = turn(b, Math.atan2(dx, dz), 1.9, dt), s = Math.abs(e) > .8 ? 0 : Math.min(sp, d * 2 + .08), r = b.g.rotation.y; v.x = damp(v.x, Math.sin(r) * s, 5, dt); v.z = damp(v.z, Math.cos(r) * s, 5, dt); return false; };
  const setMode = m => { pair.mode = m; pair.t = 0; for (const b of birds) { b.to = null; b.wait = R() * 2; b.M.vel.x = b.M.vel.z = 0; } };
  function fleeTo(c, scared) { pair.centre.copy(c); for (const b of birds) { b.fly = null; const a = b.i * Math.PI + .5; b.dest = V(c.x + Math.cos(a) * 1.1, 0, c.z + Math.sin(a) * 1.1); b.dest.y = gy(b.dest.x, b.dest.z); b.delay = .1 + b.i * .45; } setMode('fly'); if (scared) { window.game?.fled?.('The crane'); } sound('crane', birds[0].g.position, 1); }
  function think(dt, t, env) { // once per frame, for both
    const pl = env.player, noise = pl.noise || 0; pair.t += dt; pair.D = Math.min(...birds.map(b => Math.hypot(pl.pos.x - b.g.position.x, pl.pos.z - b.g.position.z)));
    pair.alarm = clamp(pair.alarm + ((noise > .45 ? (noise - .38) * smooth(24, 6, pair.D) * .8 : 0) + (pair.D < 3.5 ? .3 : 0) - (noise < .3 ? .12 : .04)) * dt, 0, 1.2);
    if (pair.mode === 'fly') { if (birds.every(b => !b.dest)) setMode('feed'); return; }
    if (pair.alarm > 1) { pair.alarm = .2; pair.away = 45; fleeTo(far[R() * 3 | 0], true); return; }
    if (pair.away > 0 && pair.mode !== 'dance' && pair.mode !== 'gather' && (pair.away -= dt) <= 0) { if (pair.alarm < .1) { fleeTo(home, false); return; } pair.away = 5; }
    pair.next -= pair.D < 60 ? dt : dt * .25;
    if (pair.mode === 'feed') {
      if (pair.alarm > .4) setMode('alert');
      else if (pair.next < 0) { setMode('gather'); pair.next = 26 + R() * 22; const a = birds[0].g.position, b = birds[1].g.position, s = V().subVectors(b, a), d = V(pl.pos.z - a.z, 0, a.x - pl.pos.x).normalize(); if (d.dot(s) < 0) d.negate(); // side by side as the player sees them, so that neither hides the other
        pair.c = V().addVectors(a, b).multiplyScalar(.5); if (!ok(pair.c.x, pair.c.z)) pair.c.copy(home); birds.forEach((q, i) => q.to = { x: pair.c.x + d.x * (i ? .85 : -.85), z: pair.c.z + d.z * (i ? .85 : -.85) }); }
    } else if (pair.mode === 'alert') { if (pair.alarm < .25 && pair.t > 3) setMode('feed'); }
    else if (pair.mode === 'gather') { if ((birds.every(b => !b.to) && pair.t > 1.5) || pair.t > 14) { pair.mode = 'dance'; pair.t = 0; birds.forEach(b => { b.to = null; b.M.lag = b.i * .55; b.M.setAction('special'); }); } }
    else if (pair.mode === 'dance' && pair.t > 11.8) setMode('feed');
  }
  function move(b, dt, t, env) {
    const { M, g } = b, p = g.position, o = birds[1 - b.i].g.position, pl = env.player.pos, toMate = Math.atan2(o.x - p.x, o.z - p.z), v = M.vel;
    M.look.w = 0;
    if (pair.mode === 'fly') { if (b.dest) wingIt(b, dt); return; }
    if (pair.mode === 'dance') { M.look.yaw = angleDelta(g.rotation.y, toMate); const s = pair.t - .3, circ = smooth(4.7, 5.1, s) * smooth(6.7, 6.3, s) + smooth(9.0, 9.2, s) * smooth(9.9, 9.6, s); // circle each other, wings spread
      const sp = circ * .85, gap = Math.hypot(o.x - p.x, o.z - p.z), a = toMate + 1.35 - clamp((gap - 1.7) * .8, -.5, .5); turn(b, circ > .2 ? toMate + .75 : toMate, 2.4, dt); v.x = Math.sin(a) * sp; v.z = Math.cos(a) * sp; if (!ok(p.x + v.x * .4, p.z + v.z * .4)) v.x = v.z = 0; }
    else if (pair.mode === 'alert') { v.x = v.z = 0; M.setAction('look'); M.look.w = 1; M.look.yaw = angleDelta(g.rotation.y, Math.atan2(pl.x - p.x, pl.z - p.z)); if (Math.abs(M.look.yaw) > 1.3) turn(b, Math.atan2(pl.x - p.x, pl.z - p.z), 1.2, dt); }
    else if (b.to) { M.setAction(pair.mode === 'gather' ? 'walk' : b.stalk ? 'feed' : 'walk'); if (go(b, b.to.x, b.to.z, b.stalk && pair.mode === 'feed' ? .16 : .42, dt)) { b.to = null; b.wait = 5 + R() * 8; if (pair.mode === 'feed') { const r = R(); M.setAction(r < .58 ? 'feed' : r < .74 ? 'look' : r < .90 ? 'preen' : 'call'); } } }
    else if (pair.mode === 'gather') { v.x = v.z = 0; turn(b, toMate, 1.6, dt); M.setAction('look'); M.look.w = 1; M.look.yaw = angleDelta(g.rotation.y, toMate); }
    else if ((b.wait -= dt) < 0) { b.stalk = R() < .45; pick(b); if (!b.to) b.wait = 4; }
    p.x += v.x * dt; p.z += v.z * dt; p.y = damp(p.y, gy(p.x, p.z), 6, dt);
  }
  function wingIt(b, dt) { const { M, g } = b; if ((b.delay -= dt) > 0) { M.setAction('look'); return; }
    const f = b.fly ||= { a: g.position.clone(), k: 0, len: g.position.distanceTo(b.dest) }, dir = Math.atan2(b.dest.x - f.a.x, b.dest.z - f.a.z); if (!f.k) { M.setAction('look'); sound('wings', g.position, .8); }
    M.flying = true; turn(b, dir, 3, dt); const k = f.k = Math.min(1, f.k + dt / (1.3 + f.len / 6.5)), e = k < .5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2; g.position.lerpVectors(f.a, b.dest, e); g.position.y += Math.sin(Math.PI * k) ** .8 * Math.min(3.6, 1 + f.len * .16);
    M.flare = smooth(.7, .92, k); M.glide = smooth(.5, .6, k) * smooth(.8, .72, k); if (k > .95) M.flying = false; if (k >= 1) { b.dest = b.fly = null; M.flare = M.glide = 0; M.feet.reset(); } }
  sites.cranes.forEach(([x, z], i) => {
    const M = buildModel(1 + i * 1.7), g = M.group, pts = REST.map(() => V()), b = { i, M, g, to: null, wait: 2 + i * 3, dest: null }; birds.push(b);
    g.scale.setScalar(i ? .96 : 1); g.position.set(x, gy(x, z), z); g.rotation.y = -1.2 + i * 1.9; M.feet.ground = gy; M.feet.reset(); M.onCall = () => sound('crane', g.position, 1);
    b.a = { group: g, M, visible: 1, size: 1.05, special: false,
      points() { REST.forEach((r, q) => pts[q].set(r[0], r[1], r[2]).applyMatrix4(m4.multiplyMatrices(M.rig.b[r[3]].matrixWorld, M.rig.skeleton.boneInverses[M.rig.index(r[3])]))); return pts; },
      facing: o => o.set(0, 0, 1).transformDirection(M.rig.b.head.matrixWorld),
      update(dt, t, env) { if (!i) think(dt, t, env); move(b, dt, t, env); M.update(dt, t); b.a.special = M.special && pair.mode === 'dance'; for (const e of M.eyes) e.visible = !(b.a.dist > 45); } };
  });
  return birds.map(b => b.a);
}
