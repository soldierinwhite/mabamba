// Hippopotamus: a pod of five. The bull yawns and mock-charges, the calf shadows its mother.
import * as THREE from 'three';
import * as K from './kit.js';
import { sheet, tube, merge, sculpt, skinMat, eyes, part, mix, col, createSpray, fromCanoe, standIn, apparent } from './beastkit.js';
import { quality, clamp, lerp, smooth, damp, angleDelta } from '../shared.js';

const { cone, ell, ball, mirror, wob } = K, PI = Math.PI;
export const WATERLINE = 1.17;            // model height of the water surface when the hippo rests with its head level

// ---------- model (a 3.5 m bull; others are scaled) ----------
const makeRig = () => K.makeRig({
  hips: { at: [0, .95, -.6] }, chest: { at: [0, .95, .45], parent: 'hips' }, neck: { at: [0, .98, .9], parent: 'chest' }, head: { at: [0, 1.04, 1.27], parent: 'neck' },
  jaw: { at: [0, .985, 1.33], parent: 'head' }, 'lid.L': { at: [.176, 1.236, 1.51], parent: 'head', mirror: true }, 'ear.L': { at: [.19, 1.25, 1.27], parent: 'head', mirror: true }, 'nos.L': { at: [.11, 1.16, 1.97], parent: 'head', mirror: true },
  'fore.L': { at: [.36, .62, .6], parent: 'chest', mirror: true }, 'hind.L': { at: [.36, .62, -.85], parent: 'hips', mirror: true }, tail: { at: [0, 1.0, -1.28], parent: 'hips' },
});
const HIDE = '#444149', DARK = '#28262b', PINK = '#83666c', FLESH = '#bc7a80', GUM = '#d0928f', IVORY = '#e2d3ac';

const paintSkin = (c, x, y, z, nx, ny, nz) => { // purplish grey-brown fading to pink at the eyes, ears, lips, chin and belly
  const ax = Math.abs(x), n = K.noise2(x * 9 + 40, z * 9 + y * 7), n2 = K.noise2(x * 31 + 7, z * 31 + y * 29);
  c.copy(col(HIDE)).lerp(col(DARK), smooth(.3, 1, ny) * .55 + (n - .5) * .35);
  let p = 0;
  if (z > 1.1) {
    p = Math.max(p, (1 - smooth(.034, .075, Math.hypot(ax - .186, y - 1.238, z - 1.51))) * .8);           // eye ring
    p = Math.max(p, (1 - smooth(.03, .09, Math.hypot(ax - .2, y - 1.25, z - 1.26))) * .5);               // ear base
    p = Math.max(p, smooth(1.03, .86, y + (n - .5) * .12) * smooth(1.2, 1.5, z) * .68);                  // lips and chin
    p = Math.max(p, smooth(.15, .25, ax) * smooth(1.14, .98, y) * smooth(1.3, 1.6, z) * .45);
  }
  p = Math.max(p, smooth(.72, .45, y) * (z < 1.1 ? .35 : .8));
  p *= .72 + n * .5; c.lerp(col(PINK), clamp(p));
  if (p > .15) c.multiplyScalar(1 - smooth(.62, .8, n2) * .45);                                          // freckles
  c.multiplyScalar((.88 + n2 * .22) * (z < 1.1 ? lerp(.45, 1, smooth(.55, 1.05, y)) : 1));   // legs and belly stay in the murk
};
const flesh = (c, k) => c.lerp(col(FLESH), k);

const folds = (x, y, z) => { // thick skin rolling at the neck, creases on cheek and shoulder
  const w = Math.exp(-(((z - 1.0) / .2) ** 2)), s = Math.sin((z + Math.abs(x) * .18 - (y - 1) * .22) * 44 + Math.sin(x * 7) * .5);
  const w2 = Math.exp(-(((z - .15) / .5) ** 2)) * .5, s2 = Math.sin((z * .8 + y * .5) * 26 + Math.sin(x * 6 + y * 5));
  return -(Math.abs(s) ** .6 - .6) * .014 * w * smooth(-.5, .3, z - .5) - s2 * .004 * w2 + (K.noise2(x * 14 + 50, z * 14 + y * 11) - .5) * .006;
};

function build(f) { // f: cell multiplier
  const rig = makeRig(), b = (o, bone) => ({ ...o, bone });
  const torso = [
    ell([0, .88, -.1], [.6, .56, 1.0], { bone: 'hips', k: .2 }), ell([0, .9, .52], [.5, .5, .5], { bone: 'chest', k: .25 }), ell([0, .9, -.82], [.53, .52, .5], { bone: 'hips', k: .2 }),
  ];
  const neck = [cone([0, .95, .72], .43, [0, .97, 1.08], .31, { bone: 'neck', k: .16 }), ell([0, .8, 1.02], [.28, .24, .3], { bone: 'neck', k: .14 })];
  const upper = [
    ell([0, 1.06, 1.33], [.245, .18, .25], { bone: 'head', k: .12 }),                                         // skull
    cone([0, 1.055, 1.42], .168, [0, 1.035, 1.8], .152, { bone: 'head', k: .1, flat: [1.42, 1, 1] }),            // bridge: broad, so that the raised jaw does not look waisted
    ell([0, 1.03, 1.93], [.24, .15, .17], { bone: 'head', k: .08 }),
    mirror([
      ell([.165, 1.02, 1.93], [.145, .16, .175], { bone: 'head', k: .07, rot: [0, .15, 0] }),                 // broad square muzzle
      ell([.205, .93, 1.92], [.095, .09, .17], { bone: 'head', k: .07, rot: [.1, .1, 0] }),                    // hanging lip
      cone([.235, .965, 1.82], .07, [.2, 1.0, 1.53], .075, { bone: 'head', k: .1 }),                           // lip line back to the corner
      ell([.2, .99, 1.36], [.12, .17, .2], { bone: 'head', k: .12 }),                                         // cheek
      cone([.12, 1.15, 1.36], .08, [.15, 1.18, 1.5], .075, { bone: 'head', k: .09 }),                         // brow running into the eye turret
      ell([.152, 1.215, 1.5], [.046, .055, .072], { bone: 'head', k: .07 }),
      ell([.105, 1.145, 1.965], [.068, .06, .092], { bone: 'nos.L', k: .06, rot: [0, .25, 0] }),              // nostril mounds
      ell([.118, 1.21, 1.965], [.012, .045, .044], { sub: true, k: .014, rot: [.25, .5, -.15] }),
      ell([.185, 1.205, 1.265], [.04, .042, .045], { bone: 'head', k: .07 }),                                    // ear pedestal
      ball([.176, 1.234, 1.51], .0335, { sub: true, k: .008 }),                                              // eye socket
    ]),
    ell([0, .90, 1.7], [.165, .085, .32], { sub: true, k: .05 }),                                             // palate
  ];
  const lower = [
    cone([-.15, .985, 1.33], .1, [.15, .985, 1.33], .1, { k: .05 }),
    ell([0, .835, 1.62], [.18, .085, .4], { k: .08 }), ell([0, .855, 1.9], [.23, .1, .155], { k: .08 }),
    mirror([cone([.17, .93, 1.36], .105, [.17, .865, 1.72], .085, { k: .08 }), cone([.17, .865, 1.72], .085, [.2, .865, 1.88], .1, { k: .08 }), ell([.2, .88, 1.92], [.095, .1, .125], { k: .06 })]),
    ell([0, .985, 1.69], [.14, .11, .35], { sub: true, k: .04 }),
  ].flat(9).map(p => b(p, 'jaw'));

  const legs = [mirror([cone([.35, .62, .6], .2, [.35, .1, .62], .115, { bone: 'fore.L', k: .12 }), ell([.35, .06, .66], [.14, .07, .16], { bone: 'fore.L', k: .05 }),
      cone([.33, .66, -.85], .25, [.36, .1, -.92], .115, { bone: 'hind.L', k: .14 }), ell([.36, .06, -.87], [.14, .07, .16], { bone: 'hind.L', k: .05 })]),
    cone([0, 1.05, -1.25], .06, [0, .7, -1.4], .025, { bone: 'tail', k: .08 })], all = [...torso, ...neck, ...upper, ...legs];
  // one set of solids, meshed coarsely behind the neck and finely in front of it
  const body = sculpt(all, { cell: .05 * f, rig, spread: .09, paint: paintSkin, displace: (x, y, z) => folds(x, y, z) + smooth(.985, 1.035, z) * .022, box: [[-9, -9, -9], [9, 9, 1.03 + .04 * f]] });
  const head = sculpt(all, { cell: .0178 * f, rig, spread: .09, displace: folds, box: [[-.5, .4, .985], [.5, 9, 9]], paint: (c, x, y, z, nx, ny, nz) => { paintSkin(c, x, y, z, nx, ny, nz);
      if (z > 1.36 && z < 2 && ny < -.1 && Math.abs(x) < .2 && y < 1.0) flesh(c, smooth(.2, .15, Math.abs(x)) * smooth(2, 1.95, z) * .95);
      if (z > 1.17 && z < 1.52 && y < 1.09 && y > .7 && Math.abs(x) < .2) flesh(c, smooth(.2, .15, Math.abs(x)) * .95).multiplyScalar(.8);  // throat, seen only in a yawn
      const s = Math.hypot(Math.abs(x) - .122, (y - 1.2) * .8, z - 2.0); if (s < .06 && y > 1.12) c.multiplyScalar(.12 + .88 * smooth(.014, .05, s)); } });
  const jaw = sculpt(lower, { cell: .0178 * f, rig, spread: .03, paint: (c, x, y, z, nx, ny, nz) => { paintSkin(c, x, y, z, nx, ny, nz); if (ny > .05 && Math.abs(x) < .2) flesh(c, smooth(.205, .16, Math.abs(x)) * smooth(2.03, 1.98, z)); if (z < 1.45 && y > .9 && Math.abs(x) < .17) flesh(c, .9).multiplyScalar(.75); } });

  // cheek: skin that stretches between the jaws when they part
  const cheek = s => [0, 1].map(inside => sheet(8, 10, (u, v) => { const z = lerp(1.34, 1.66, u), o = inside * -.02, bul = Math.sin(v * PI) * .02; return [s * (lerp(.225, .235, u) - Math.abs(v - .5) * .05 + o + bul), lerp(1.02, .9, v), z - Math.sin(v * PI) * .16 * u]; },
    { color: (u, v) => inside ? mix(FLESH, '#8e3f3c', .3 + .4 * (1 - u)) : mix(PINK, HIDE, .35 + .5 * (1 - u)), rig, weight: (u, v) => { const e = smooth(.02, .98, v); return [['head', 1 - e], ['jaw', e]]; }, flip: (s > 0) !== !!inside }));

  // ears: small, cupped, thick-rimmed, on their own bones
  const ear = s => { const V = (x, y, z) => new THREE.Vector3(s * x, y, z), ax = V(.42, .88, -.12).normalize(), w = V(.66, -.34, -.6), n = new THREE.Vector3(); w.addScaledVector(ax, -w.dot(ax)).normalize(); n.crossVectors(ax, w).multiplyScalar(s); // n: out of the cup, forwards and outwards
    return [0, 1].map(inside => sheet(8, 8, (u, v) => { const a = (u - .5) * 2, hw = .05 * Math.sin(PI * (.17 + v * .8)) ** .6 * (v > .99 ? .25 : 1), h = v * .118, deep = (1 - a * a) * .04 * Math.sin(PI * (.2 + v * .72)), t = inside ? .008 * (1 - a * a) * (1 - v ** 6) : 0;
      return [s * .188, 1.235, 1.262].map((c, i) => c + ax.getComponent(i) * h + w.getComponent(i) * a * hw + n.getComponent(i) * (t - deep + .012)); },
    { color: (u, v) => inside ? mix('#6e5355', '#2e2224', (1 - Math.abs(u - .5) * 1.8) * (1 - v * .6)) : mix(HIDE, PINK, .25 * v), rig, weight: s > 0 ? 'ear.L' : 'ear.R', flip: (s > 0) === !inside })); };
  // eyelids: a wrinkled hood over the ball; rotates shut
  const lid = s => sheet(10, 6, (u, v) => { const a = u * PI, e = lerp(-.1, 1.9, v), r = .0352 + (v > .9 ? -.002 : 0) + .002 * Math.sin(v * 9), q = [Math.cos(a), Math.sin(a) * Math.cos(e), Math.sin(a) * Math.sin(e)]; // hood axis along z, opening outwards
    return [s * (.176 + q[1] * r * .75 + q[2] * r * -.1 - .004), 1.236 + q[2] * r + .003, 1.51 + q[0] * r * 1.05]; }, { color: (u, v) => mix(PINK, HIDE, v * .7), rig, weight: s > 0 ? 'lid.L' : 'lid.R', flip: s < 0 });

  // bristles on the lips and chin
  const br = [], R = (i => () => (i = (i * 16807) % 2147483647) / 2147483647)(77), hp = head.attributes.position, hn = head.attributes.normal, jp = jaw.attributes.position, jn = jaw.attributes.normal;
  for (let i = 0, k = 0; f < 2 && i < 6000 && k < (quality.level ? 170 : 60); i++) { const j = i % 4 === 0, P = j ? jp : hp, N = j ? jn : hn, q = R() * P.count | 0, x = P.getX(q), y = P.getY(q), z = P.getZ(q), nx = N.getX(q), ny = N.getY(q), nz = N.getZ(q);
    if (z < 1.82 || y > 1.12 || Math.abs(x) < .06 && !j || ny < -.55 || (j && ny > 0) || nx * x < 0) continue; k++; const l = .018 + R() * .022, dx = nx + (R() - .5) * .5, dy = ny - .35, dz = nz + (R() - .5) * .3;
    br.push(tube([[x, y, z, .0014], [x + dx * l, y + dy * l, z + dz * l, .0002]], { sides: 3, color: '#8b7866', rig, bone: j ? 'jaw' : 'head' })); }
  const skin = merge([body, head, jaw, cheek(1), cheek(-1), ear(1), ear(-1), lid(1), lid(-1), br]);

  if (f > 2) return { skin };                                    // the stand-in for distance, shadow and reflection needs no teeth

  // mouth furniture, drawn only while the mouth is open
  const M = [], T = (pts, bone, o) => M.push(tube(pts, { sides: 9, color: '#b89a66', tip: IVORY, rig, bone, ...o }));
  for (const s of [1, -1]) {
    T([[s * .185, .92, 1.955, .04], [s * .2, .985, 1.972, .038], [s * .21, 1.035, 1.972, .034], [s * .216, 1.08, 1.96, .028], [s * .218, 1.115, 1.938, .02], [s * .215, 1.143, 1.905, .008], [s * .214, 1.146, 1.9, 0]], 'jaw');       // lower canines: great curved tusks
    T([[s * .048, .885, 1.98, .021], [s * .05, .915, 2.06, .02], [s * .053, .94, 2.13, .015], [s * .053, .946, 2.145, 0]], 'jaw');                        // lower incisors: forward pegs
    T([[s * .112, .895, 1.99, .015], [s * .118, .93, 2.045, .014], [s * .121, .95, 2.075, .009], [s * .121, .953, 2.082, 0]], 'jaw');
    T([[s * .165, .95, 1.86, .03], [s * .178, .87, 1.872, .028], [s * .182, .83, 1.86, .02], [s * .182, .822, 1.856, 0]], 'head');                      // upper canines
    T([[s * .05, .96, 1.97, .019], [s * .052, .865, 1.985, .017], [s * .052, .84, 1.982, 0]], 'head'); T([[s * .11, .95, 1.955, .017], [s * .114, .86, 1.965, .015], [s * .114, .842, 1.965, 0]], 'head');
    for (let i = 0; i < 5; i++) { const z = 1.46 + i * .068; T([[s * .132, .9, z, .026], [s * .132, .93, z, .029], [s * .132, .943, z, .019], [s * .132, .936, z, 0]], 'jaw', { sides: 7, color: '#b99b6c' }); T([[s * .135, .99, z, .026], [s * .135, .955, z, .028], [s * .135, .942, z, .017], [s * .135, .947, z, 0]], 'head', { sides: 7, color: '#b99b6c' }); }
  }
  for (const s of [1, -1]) for (const [x, y, z, bone, r] of [[.188, .905, 1.985, 'jaw', .05], [.05, .9, 1.995, 'jaw', .035], [.113, .9, 1.995, 'jaw', .03], [.168, .925, 1.862, 'head', .046], [.05, .935, 1.97, 'head', .034], [.11, .925, 1.955, 'head', .031]]) // swollen gums
    M.push(K.toBone(K.tint(new THREE.SphereGeometry(r, 10, 7).scale(1, .62, 1).translate(s * x, y, z), GUM), rig, bone));
  M.push(sheet(10, 14, (u, v) => { const a = (u - .5) * 2, w = .1 * Math.min(1, Math.sin(PI * (.12 + v * .86)) ** .5 * 1.05); return [a * w, .895 + .035 * (1 - a * a) + .012 * Math.sin(v * 3) - .02 * (Math.abs(a) < .12 ? 1 : 0) * .4 - (Math.abs(a) > .99 ? .03 : 0), lerp(1.4, 1.93, v)]; }, { color: (u, v) => mix('#b75a58', '#dd938a', v * .7 + .3 * Math.abs(u - .5)), rig, weight: 'jaw', flip: true })); // tongue
  for (let i = 0; i < 8; i++) M.push(tube([[-.12, .986, 1.5 + i * .055, .004], [0, .992, 1.485 + i * .055, .011], [.12, .986, 1.5 + i * .055, .004]], { sides: 6, color: '#c9756b', rig, bone: 'head' })); // palate ridges
  const mouth = merge(M);
  return { skin, mouth };
}
const hideMat = () => skinMat({ kind: 'skin', size: .26, bump: .04, vary: .5, roughness: .42, wetY: .035, envMapIntensity: 1.15 });
let cache = null;
function shared() {
  if (cache) return cache;
  const lv = quality.level, near = build([2.0, 1.45, 1][lv]), far = build([3.6, 3.1, 2.6][lv]), rig = makeRig();
  const e = eyes([1, -1].map(s => ({ at: [s * .174, 1.236, 1.51], yaw: s * 1.15, pitch: .22, r: .032, bone: 'head' })), rig, { iris: '#4a2c14', pupil: 'bar', pupilSize: .5, rim: '#0c0706' });
  e.mat.roughness = .22; e.mat.clearcoat = .4;
  return cache = { near, far, eyeGeo: e.geo, eyeMat: e.mat,
    skinMat: hideMat(), lowMat: hideMat(),
    mouthMat: skinMat({ kind: 'skin', size: .2, bump: .008, vary: .35, roughness: .3, sub: .4 }) };
}

export function buildModel() {
  const S = shared(), rig = makeRig(), B = rig.b, group = new THREE.Group(), c = [0, .95, .4], r = 2.6;
  const skin = part(S.near.skin, rig, S.skinMat, c, r), low = part(S.far.skin, rig, S.lowMat, c, r), mouth = part(S.near.mouth, rig, S.mouthMat, c, r, false), ball = part(S.eyeGeo, rig, S.eyeMat, c, r, false);
  low.visible = mouth.visible = false; group.add(rig.root, skin, low, mouth, ball);
  const seed = Math.random() * 100, blink = K.blinker(seed, 5), ear = [0, 0], earT = [2 + seed % 3, 4 + seed % 5];
  let setFar = f => { low.visible = f; skin.visible = !f; };
  const M = {
    inWorld(cam) { setFar = standIn(skin, low, cam); ball.layers.set(1); },
    group, rig, open: 0, special: false, yaw: 0, pitch: 0, nostril: 0, rise: 0, onFlick: null, action: 'idle', at: 0,
    setAction(n) { M.action = n; M.at = 0; },
    lod(d) { setFar(d > 15); ball.visible = d < 45; },
    update(dt, t) {
      M.at += dt; let o = 0;
      if (M.action === 'special') { const a = M.at; o = smooth(0, 1.5, a) * (1 - smooth(4.9, 6.1, a)); if (a > 6.2) M.setAction('idle'); }
      M.open = o; M.special = o > .55; mouth.visible = o > .02;
      const shake = o * Math.sin(t * 17) * .012, sway = o * Math.sin(M.at * 1.5) * .12;
      M.rise = o;
      B.chest.rotation.x = -.20 * o + wob(t, .5, seed) * .006;
      B.neck.rotation.set(-.33 * o + M.pitch * .4 + wob(t, .43, seed) * .012, M.yaw * .45 + sway, 0);
      B.head.rotation.set(-.44 * o + shake + M.pitch * .6 + wob(t, .61, seed + 2) * .015, M.yaw * .55 + sway * .5, wob(t, .37, seed) * .02 + sway * .4);
      B.jaw.rotation.x = 1.92 * o + shake * 1.5 + Math.max(0, wob(t, .9, seed)) * .012 * (1 - o);
      const s = 1 + Math.sin(t * 1.1 + seed) * .012; B.chest.scale.set(s, s, 1); B.neck.scale.set(1 / s, 1 / s, 1);     // breathing
      const bl = Math.max(blink(t), o * .75); B['lid.L'].rotation.z = -bl * 1.25; B['lid.R'].rotation.z = bl * 1.25;
      const n = 1 + M.nostril * .3; B['nos.L'].scale.set(n, 1 + M.nostril * .12, n); B['nos.R'].scale.copy(B['nos.L'].scale);
      for (let i = 0; i < 2; i++) { // ears: idle twitch, now and then a fast spin that flings water
        earT[i] -= dt; if (earT[i] < 0) { ear[i] = .55; earT[i] = 2 + Math.random() * 7; if (Math.random() < .5) { ear[1 - i] = .55; } M.onFlick?.(i); }
        ear[i] = Math.max(0, ear[i] - dt); const e = ear[i] > 0 ? Math.sin(ear[i] * 46) * smooth(0, .15, ear[i]) : 0, g = i ? -1 : 1;
        B[i ? 'ear.R' : 'ear.L'].rotation.set(e * .5 + .3 * o, g * (e * .8 + wob(t, .8, i * 3 + seed) * .15), g * (e * .3 - .25 * o)); }
      B.tail.rotation.z = wob(t, 2, seed) * .2;
    },
  };
  return M;
}

// ---------- the pod ----------
const REACH = 2.15;                                                 // from the origin to the nose of a full-size animal
export function create(ctx) {
  const { scene, layout, sites, rng: R, sound, ripple } = ctx, spray = createSpray(scene, [160, 300, 480][quality.level]), out = [], tmp = new THREE.Vector3(), cn = [9, 0, 0];
  const pod = [ // site, size, heading, how much back shows, share of the yawns
    { at: 0, k: 1, yaw: .5, bull: true }, { at: 1, k: .86, yaw: 1.5 }, { at: 2, k: .84, yaw: -.7 }, { at: 3, k: .87, yaw: 2.2 }, { at: 3, k: .43, yaw: 2.0, calf: true },
  ];
  let yawnIn = 9, lastYawn = 0;
  pod.forEach((o, i) => {
    const M = buildModel(), g = M.group, k = o.k, home = sites.hippos[o.at], B = M.rig.b; g.scale.setScalar(k); M.inWorld(ctx.camera); g.rotation.order = 'YXZ';
    if (o.calf) for (const n of ['head']) B[n].scale.setScalar(1.12);
    const s = { x: home[0] + (o.calf ? 1.9 : 0), z: home[1] + (o.calf ? .4 : 0), yaw: o.yaw, hx: home[0], hz: home[1], sink: R() < .3 ? 1 : 0, want: 0, sinkT: 8 + R() * 20, blow: 2 + R() * 6, state: 'rest', T: 0, cool: 0, v: 0, wake: 0, back: (R() - .5) * .05, tx: null, tz: 0, up: 0, ey: 0 };
    const pts = [...Array(8)].map(() => new THREE.Vector3()), L = [['head', 0, .2, .3], ['head', 0, .12, .75], ['ear.L', .03, .06, 0], ['ear.R', -.03, .06, 0], ['neck', 0, .4, 0], ['chest', 0, .48, 0], ['hips', 0, .47, -.1], ['jaw', 0, .02, .6]];
    const nose = v => B.head.localToWorld(v.set(0, .17, .72)), blow = big => { M.nostril = 1; if (a.dist > 90) return; nose(tmp); sound('hippo_blow', tmp, big ? 1 : .55); const n = big ? 26 : 12, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw); spray.emit(tmp.x, Math.max(.05, tmp.y), tmp.z, fx * .7, 1.5, fz * .7, .75, n * 2, .13 * k, 1.4, 1); spray.emit(tmp.x, Math.max(.05, tmp.y), tmp.z, fx * .7, 1.5, fz * .7, 1, n * 2, .007, .9); ripple(tmp.x, tmp.z, .5 * k, big ? .6 : .3); };
    M.onFlick = q => { if (a.dist > 40 || s.sink > .3) return; B[q ? 'ear.R' : 'ear.L'].getWorldPosition(tmp); spray.emit(tmp.x, tmp.y + .05, tmp.z, 0, .8, 0, 1.3, 14, .005, .8); ripple(tmp.x, tmp.z, .25, .12); };
    const a = { group: g, special: false, visible: 1, size: 3.2 * k, dist: 99, model: M, state: s,
      points() { g.updateWorldMatrix(true, true); L.forEach(([b, x, y, z], q) => B[b].localToWorld(pts[q].set(x, y, z))); if (M.open < .3) pts[7].copy(pts[1]); return pts; },
      facing: v => v.set(Math.sin(s.yaw + M.yaw), 0, Math.cos(s.yaw + M.yaw)),
      yawn() { if (s.state !== 'rest' || s.sink > .2 || s.want || M.action !== 'idle') return false; M.setAction('special'); nose(tmp); sound('hippo', tmp, 1); return true; },
      update(dt, t, env) {
        M.lod(apparent(a.dist, ctx.camera) / k); const P = env.player; fromCanoe(P, s.x, s.z, cn); const near = cn[0], toP = Math.atan2(P.pos.x - s.x, P.pos.z - s.z), free = REACH * k + 1.3; let wantYaw = s.yaw, wantV = 0, dir = s.yaw, look = 0, rise = 0;
        s.T += dt; s.cool -= dt;
        // --- the bull's bluff: face the canoe, snort, surge forward, stop short, stare, sink away ---
        if (o.bull && s.state === 'rest' && near < 9.5 && s.cool < 0) { s.state = 'alert'; s.T = 0; s.want = 0; if (M.action === 'special') M.at = Math.max(M.at, 4.9); blow(true); }
        if (s.state === 'alert') { wantYaw = toP; rise = .5; if (s.T > 1.5 && Math.abs(angleDelta(s.yaw, toP)) < .35) { s.state = 'charge'; s.T = 0; nose(tmp); sound('hippo', tmp, 1); sound('splash', tmp, .8); } if (near > 14) s.state = 'rest'; }
        else if (s.state === 'charge') { wantYaw = dir = toP; rise = 1; wantV = near > free + 1.1 && s.T < 2.2 ? 3.4 : 0; if (wantV === 0) { s.state = 'stare'; s.T = 0; blow(true); sound('splash', tmp, 1); const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw); spray.emit(s.x + fx * 1.6, .1, s.z + fz * 1.6, fx * 1.2, 2.4, fz * 1.2, 1.7, 130, .012, 1.1); spray.emit(s.x + fx * 1.6, .1, s.z + fz * 1.6, fx * 1.5, 1.6, fz * 1.5, 1.6, 30, .25, 1, 1); ripple(s.x + fx * 1.8, s.z + fz * 1.8, 1.6, 1); } }
        else if (s.state === 'stare') { wantYaw = toP; rise = .45; if (s.T > 3.2) { s.state = 'rest'; s.cool = 24; s.want = 1; s.sinkT = 5; s.tx = null; } }
        else { // resting: sink and rise, drift home, keep clear of the canoe
          s.sinkT -= dt; if (s.sinkT < 0 && M.action === 'idle') { s.want = s.want ? 0 : 1; s.sinkT = s.want ? 5 + R() * (o.calf ? 5 : 11) : 16 + R() * 26; if (s.want) { nose(tmp); if (a.dist < 60) sound('hippo_blow', tmp, .25); } }
          if (!o.bull && near < 6.5 && !s.want) { s.want = 1; s.sinkT = 7 + R() * 5; if (M.action === 'special') M.setAction('idle'); }
          if (s.want && near < 7.5) s.sinkT = Math.max(s.sinkT, 2);                       // do not surface under the bow
          let gx = s.hx, gz = s.hz; if (o.calf) { const m = out[3].state, side = m.yaw + 1.35; gx = m.x + Math.sin(side) * 1.55; gz = m.z + Math.cos(side) * 1.55; }
          const dx = gx - s.x, dz = gz - s.z, d = Math.sqrt(dx * dx + dz * dz);
          if (d > (o.calf ? .5 : 1.2)) { wantV = Math.min(o.calf ? 1.1 : .7, d * .5); dir = Math.atan2(dx, dz); if (d > 1.6) wantYaw = dir; } else if (o.calf) wantYaw = out[3].state.yaw + .2; else wantYaw = o.yaw + Math.sin(t * .031 + i * 2) * .5;
          if (a.dist < 45 && (near < 16 || P.noise > .4)) look = clamp(angleDelta(s.yaw, toP), -.55, .55);
          if (M.action === 'special' && a.dist < 60) wantYaw = s.yaw + clamp(angleDelta(s.yaw, toP + .5), -.6, .6);
        }
        s.yaw += clamp(angleDelta(s.yaw, wantYaw), -1, 1) * (1 - Math.exp(-dt * (s.state === 'rest' ? .5 : 2.2)));
        s.v = damp(s.v, wantV, s.state === 'charge' ? 3 : 1.6, dt); let mx = Math.sin(dir) * s.v * dt, mz = Math.cos(dir) * s.v * dt;
        const hx = s.x + Math.sin(s.yaw) * REACH * .55 * k, hz = s.z + Math.cos(s.yaw) * REACH * .55 * k; fromCanoe(P, hx, hz, cn); const gap = REACH * .5 * k + 1.0; // never touch the canoe
        if (cn[0] < gap + 1.2) { const f = Math.min(1.2, (gap + 1.2 - cn[0])) * dt * 2.4; mx += cn[1] * f; mz += cn[2] * f; }
        for (const b of out) if (b !== a && !(o.calf && b === out[3]) && !(a === out[3] && b === out[4])) { const qx = s.x - b.state.x, qz = s.z - b.state.z, q = Math.sqrt(qx * qx + qz * qz) || 1, m = 3.4; if (q < m) { mx += qx / q * (m - q) * dt; mz += qz / q * (m - q) * dt; } }
        if (layout.shore(s.x + mx, s.z + mz) < -2.2 * k - .6) { s.x += mx; s.z += mz; } else { const [nx, nz] = layout.shoreNormal(s.x, s.z); s.x += nx * dt * .5; s.z += nz * dt * .5; }
        // --- pose ---
        const was = s.sink; s.sink = damp(s.sink, s.want, s.want ? .9 : 1.3, dt); s.up = damp(s.up, Math.max(rise, M.open), 2.6, dt); s.ey = damp(s.ey, look, 1.6, dt); M.yaw = s.ey; M.nostril = damp(M.nostril, s.sink > .4 ? -.6 : 0, 1.8, dt);
        const pitch = -.045 - s.back - s.up * .15 + wob(t, .6, i * 3) * .008 + s.sink * .05; g.rotation.set(pitch, s.yaw, wob(t, .47, i * 5) * .01); M.pitch = -pitch * .8 * (1 - s.up);
        g.position.set(s.x, (-WATERLINE + s.up * .4) * k - (Math.sin(-pitch) * 1.5 * k) + wob(t, .8, i * 2) * .012 - s.sink * .62 * k, s.z);
        M.update(dt, t); if (was > .45 && s.sink <= .45) { blow(false); ripple(s.x + Math.sin(s.yaw) * 1.6 * k, s.z + Math.cos(s.yaw) * 1.6 * k, 1.1 * k, .7); } if (was < .55 && s.sink >= .55) ripple(s.x + Math.sin(s.yaw) * 1.5 * k, s.z + Math.cos(s.yaw) * 1.5 * k, 1.3 * k, .55);
        s.blow -= dt; if (s.blow < 0) { s.blow = 7 + R() * 14; if (s.sink < .2 && M.action === 'idle' && s.state === 'rest') blow(false); }
        // rings where skin meets water; a bow wave when it surges
        s.wake -= dt * (1 + s.v * 5 + M.open * 4); if (s.wake < 0 && a.dist < 80 && s.sink < .8) { s.wake = 1.1 + R() * .8; const f = REACH * .82 * k; ripple(s.x + Math.sin(s.yaw) * f, s.z + Math.cos(s.yaw) * f, .45 * k + s.v * .12, .10 + s.v * .22 + M.open * .15); if (s.v < .3 && R() < .5) ripple(s.x, s.z, .9 * k, .1); }
        if (s.v > 1.6) { const c = Math.sin(s.yaw), d = Math.cos(s.yaw), n = Math.random() < dt * 60 ? 9 : 0; for (const q of [1, -1]) spray.emit(s.x + c * 1.75 * k + d * q * .35, .06, s.z + d * 1.75 * k - c * q * .35, c * s.v * .7 + d * q * 1.2, 1.3, d * s.v * .7 - c * q * 1.2, .8, n, .010, .8); }
        a.visible = 1 - smooth(.25, .6, s.sink); a.special = M.special;
        if (i === 0) { // one place to advance the shared things
          spray.update(dt); if (a.dist < 65) { yawnIn -= dt; if (yawnIn < 0) { const c = R() < .6 ? out[0] : out[1 + (R() * 3 | 0)]; yawnIn = c.yawn() ? 22 + R() * 16 : 2; } } }
      } };
    out.push(a);
  });
  return out;
}
