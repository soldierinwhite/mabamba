// Common reed frog: thumbnail-sized, true to scale, on upright leaves at the edge of the pool in the narrows.
import * as THREE from 'three';
import * as K from './kit.js';
import { sheet, tube, merge, sculpt, skinMat, eyes, part, mix, col, standIn, apparent } from './beastkit.js';
import { quality, clamp, lerp, smooth, damp, rng, NOISE_GLSL, U } from '../shared.js';

const PI = Math.PI, mm = .001, { wob } = K;
const cone = (a, ra, b, rb, o) => K.cone(a.map(v => v * mm), ra * mm, b.map(v => v * mm), rb * mm, { ...o, k: (o.k ?? 1.5) * mm }), ell = (c, r, o) => K.ell(c.map(v => v * mm), r.map(v => v * mm), { ...o, k: (o.k ?? 1.5) * mm });
const at = (x, y, z) => [x * mm, y * mm, z * mm];

// ---------- model: millimetres, +z head, +y the back, belly on y = 0 ----------
const makeRig = () => K.makeRig({
  hips: { at: at(0, 6, -11) }, torso: { at: at(0, 7.5, -3), parent: 'hips' }, head: { at: at(0, 10.5, 5.5), parent: 'torso' }, throat: { at: at(0, 7.6, 9), parent: 'head' },
  'arm.L': { at: at(6.5, 7.5, 4), parent: 'torso', mirror: true }, 'fore.L': { at: at(12.5, 5.5, .5), parent: 'arm.L', mirror: true }, 'hand.L': { at: at(13, 1.8, 8.5), parent: 'fore.L', mirror: true },
  'thigh.L': { at: at(4.5, 6, -12), parent: 'hips', mirror: true }, 'shank.L': { at: at(14.5, 5.5, -4.5), parent: 'thigh.L', mirror: true }, 'foot.L': { at: at(8.5, 3, -16.5), parent: 'shank.L', mirror: true },
  'lid.L': { at: at(6.6, 13.4, 10), parent: 'head', mirror: true },
});
// vertex colour carries masks for the pattern shader: r = back (patterned), g = red limbs, b = soft shading
const MASK = (back, red) => new THREE.Color().setRGB(back, red, 1);
const BACK = MASK(1, 0), RED = MASK(0, 1), ARM = MASK(.85, .25);

const PATTERN = `${NOISE_GLSL}
uniform vec3 uCream,uInk,uRed;uniform float uMorph;
vec3 pattern(vec3 p,vec3 k){vec3 q=p*1000.;vec3 w=vec3(vn3(q*.35+3.),vn3(q*.35+19.),vn3(q*.35+37.))-.5;float ax=abs(q.x)+w.x*1.6,ink;
vec3 belly=vec3(.80,.66,.56);
if(uMorph<.5){float n=vn3(q*vec3(.62,.5,.36)+w*3.);ink=smoothstep(.055,.035,abs(n-.5))+smoothstep(.70,.735,vn3(q*.42+w*2.+51.));}          // marbled
else if(uMorph<1.5){float s=min(abs(ax),abs(ax-5.8));ink=smoothstep(.75,1.05,s+w.y*.35);float d=vn3(q*.95+7.);ink*=1.-smoothstep(.74,.8,d);}    // cream stripes on black
else{float n=vn3(q*.72+w);ink=smoothstep(.71,.76,n);}                                                                                   // spotted
ink=clamp(ink,0.,1.);
vec3 c=mix(uCream*(.86+.28*vn3(q*.5)),uInk,ink);
float rim=uMorph>1.5?smoothstep(.60,.71,vn3(q*.72+w))*(1.-ink):0.;c=mix(c,uRed*.8,rim*.7);
vec3 r=mix(uRed,uRed*vec3(1.25,2.1,1.6),vn3(q*.6+11.)*.7)*(.8+.35*vn3(q*2.3));
return mix(mix(belly,r,smoothstep(.25,.75,k.g)),c,smoothstep(.35,.6,k.r))*k.b;}`;
const MORPHS = [ // cream-and-black marbling; three stripes; yellow-green with spots
  { uMorph: 0, uCream: '#f0dc86', uInk: '#0c0a08', uRed: '#9c3512' }, { uMorph: 1, uCream: '#f3e9b4', uInk: '#17110b', uRed: '#a8430f' }, { uMorph: 2, uCream: '#b9cc4a', uInk: '#1c0f0a', uRed: '#8f3012' },
];

function build(f) {
  const rig = makeRig(), solids = [
    ell([0, 7.4, -2.5], [8.2, 5.6, 11], { bone: 'torso', color: BACK, k: 3 }), ell([0, 6.3, -10.5], [6.6, 4.8, 6.4], { bone: 'hips', color: BACK, k: 4 }),
    ell([0, 10.2, 7.5], [7.7, 4.5, 7], { bone: 'head', color: BACK, k: 4 }), ell([0, 9.7, 12.6], [5.4, 3.3, 4.4], { bone: 'head', color: BACK, k: 3 }), ell([0, 7.4, 9], [5.6, 2.6, 5], { bone: 'throat', color: BACK, k: 2.5 }),
    K.mirror([
      ell([5.6, 12.9, 9.8], [3.3, 3.2, 3.9], { bone: 'head', color: BACK, k: 1.6 }), ell([6.7, 13.4, 10], [2.75, 2.75, 2.75], { sub: true, k: .3 }),
      cone([6, 7.6, 4], 2.4, [12.5, 5.5, .5], 1.55, { bone: 'arm.L', color: ARM, k: 2.4 }), cone([12.5, 5.5, .5], 1.6, [13, 1.9, 8.5], 1.15, { bone: 'fore.L', color: ARM, k: 1 }),
      cone([4.5, 6, -12], 3.1, [14.5, 5.5, -4.5], 2.2, { bone: 'thigh.L', color: RED, k: 1.6 }), cone([14.5, 5.4, -4.7], 2.2, [8.8, 3, -16.5], 1.25, { bone: 'shank.L', color: ARM, k: .5 }), cone([8.8, 3, -16.5], 1.25, [15, 1.4, -17.5], 1.15, { bone: 'foot.L', color: RED, k: .7 }),
      ell([13.1, 1.5, 9.4], [1.5, .9, 1.7], { bone: 'hand.L', color: RED, k: .8 }),
    ]),
  ];
  const body = sculpt(solids, { cell: .00052 * f, rig, spread: 1.6 * mm, colorSpread: .45 * mm, displace: (x, y, z) => (K.noise2(x * 1500 + 90, z * 1500 + y * 1400) - .5) * .00022,
    paint: (c, x, y, z, nx, ny) => { const X = Math.abs(x) / mm, Y = y / mm, Z = z / mm; let sh = 1;
      if (Z > -16 && X < 9) c.r *= smooth(-.55, -.2, ny + (Y - 7) * .03);                                    // pale belly
      const n = Math.hypot(X - 1.9, Y - 11.4, Z - 15.6); if (n < .7) sh *= .25 + .75 * smooth(.25, .7, n);     // nostrils
      const mth = Math.abs(Y - 8.7 - Math.max(0, 14 - Z) * .05); if (Z > 6.5 && X > 1 && mth < .5 && ny < .5) sh *= .45 + .55 * smooth(.05, .5, mth); // mouth line
      c.b = sh; } });
  const parts = [body];
  const digits = (g, bone, c, list) => { for (const [a, l] of list) { const e = [c[0] + Math.sin(a) * l, .7, c[2] + Math.cos(a) * l], p = [[g * c[0], c[1], c[2], .8], [g * (c[0] + e[0]) / 2, 1.3, (c[2] + e[2]) / 2, .5], [g * e[0], .7, e[2], .46]];
    parts.push(tube(p.map(q => q.map(v => v * mm)), { sides: 6, color: RED, rig, bone }));
    parts.push(K.toBone(K.tint(new THREE.SphereGeometry(1.15 * mm, 9, 6).scale(1, .5, 1.05).translate(g * e[0] * mm, .62 * mm, e[2] * mm), RED), rig, bone)); } };
  for (const g of [1, -1]) { const s = g > 0 ? 'L' : 'R'; digits(g, 'hand.' + s, [13.1, 1.4, 9.6], [[-.75, 4], [-.15, 5.2], [.4, 5.6], [1.05, 4.4]]); digits(g, 'foot.' + s, [15, 1.4, -17.5], [[.35, 4], [.8, 5.6], [1.25, 7], [1.75, 6.4], [2.4, 4.4]]);
    const lid = sheet(9, 8, (u, v) => { const a = u * PI, e = lerp(1.3, 2.7, v), r = 2.86, q = [Math.cos(a), Math.sin(a) * Math.cos(e), Math.sin(a) * Math.sin(e)]; return at(g * (6.55 + q[1] * r * .98), 13.4 + q[2] * r, 10 + q[0] * r * 1.02); }, { color: BACK, rig, weight: 'lid.' + s, flip: g < 0 }); parts.push(lid); }
  return merge(parts);
}
let cache = null;
function shared() {
  if (cache) return cache;
  const rig = makeRig(), e = eyes([1, -1].map(g => ({ at: at(g * 6.6, 13.4, 10), yaw: g * 1.12, pitch: .42, r: 2.7 * mm, bone: 'head' })), rig, { iris: '#a8742a', pupil: 'bar', pupilSize: .5, rim: '#1a0d06' });
  const sac = new THREE.SphereGeometry(1, 36, 26);
  return cache = { near: build([1.5, 1.2, 1][quality.level]), far: build(2.6), eyeGeo: e.geo, eyeMat: e.mat, sac };
}
function sacMaterial() { // thin stretched skin: clear in the middle, denser and glowing at the rim, with fine vessels
  const m = new THREE.MeshPhysicalMaterial({ color: '#e9cf86', roughness: .16, transparent: true, side: THREE.FrontSide, envMapIntensity: 1.3, clearcoat: .6, clearcoatRoughness: .1 });
  m.onBeforeCompile = s => { s.uniforms.uSunDir = U.uSunDir; s.uniforms.uSunColor = U.uSunColor;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest;uniform vec3 uSunDir,uSunColor;${NOISE_GLSL}`)
      .replace('#include <opaque_fragment>', `float fr=1.-saturate(dot(normal,normalize(vViewPosition)));vec3 q=vRest*4.+fbm3(vRest*3.)*2.;float ves=smoothstep(.05,.0,abs(vn3(q)-.5))*.5;
float back=pow(saturate(dot(-normal,normalize((viewMatrix*vec4(uSunDir,0.)).xyz))*.6+.45),2.);outgoingLight+=vec3(.95,.62,.22)*uSunColor*back*(.10+.22*fr);outgoingLight*=1.-ves*vec3(.25,.5,.55);
diffuseColor.a=clamp(.17+.72*pow(fr,1.35)+ves*.3,0.,.96);
#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'frogsac'; return m;
}

export function buildModel({ morph = 0 } = {}) {
  const S = shared(), rig = makeRig(), B = rig.b, group = new THREE.Group(), c = at(0, 7, 0), r = 40 * mm, u = {};
  for (const [k, v] of Object.entries(MORPHS[morph])) u[k] = { value: typeof v === 'string' ? new THREE.Color(v) : v };
  const make = () => skinMat({ kind: 'moist', size: 11 * mm, bump: .0005, vary: .12, roughness: .27, sub: .5, envMapIntensity: 1.2, pattern: PATTERN, uniforms: u, key: 'frog' });
  const skin = part(S.near, rig, make(), c, r), low = part(S.far, rig, make(), c, r), ball = part(S.eyeGeo, rig, S.eyeMat, c, r, false), sac = new THREE.Mesh(S.sac, sacMaterial());
  low.visible = false; sac.visible = false; sac.castShadow = false; group.add(rig.root, skin, low, ball); B.head.add(sac);
  const seed = Math.random() * 100 + morph * 7, blink = K.blinker(seed, 6), NOTE = .42;
  let placed = false, setFar = f => { low.visible = f; skin.visible = !f; };
  const M = {
    inWorld(cam) { placed = true; setFar = standIn(skin, low, cam); ball.layers.set(1); sac.layers.set(1); },
    group, rig, action: 'idle', at: 0, special: false, hold: 5, sacSize: 0, stretch: 0, look: 0, crouch: 0, cup: 0, onNote: null, note: -1,
    setAction(n) { M.action = n; M.at = 0; M.note = -1; },
    lod(d) { setFar(d > 1.6); if (d > 14) low.visible = false; else if (placed) low.visible = true; ball.visible = d < 5; },
    update(dt, t) {
      M.at += dt; let s = 0, pulse = 0;
      if (M.action === 'special') { const a = M.at; s = smooth(0, .7, a) * (1 - smooth(M.hold + .5, M.hold + 1, a));
        const n = Math.floor((a - .6) / NOTE), ph = ((a - .6) / NOTE) % 1; if (a > .6 && a < M.hold + .4) { pulse = Math.exp(-ph * 5) * Math.sin(Math.min(1, ph * 9) * PI * .5); if (n !== M.note) { M.note = n; M.onNote?.(n); } } if (a > M.hold + 1.1) M.setAction('idle'); }
      M.special = s > .5; const e = M.sacSize = s * (.80 + .22 * pulse + Math.sin(t * 9) * .008); sac.visible = s > .02;
      const R = 8.8 * mm * e; sac.scale.set(R * 1.06, R * .98, R); sac.position.set(0, (-2.6 - 4.6 * e) * mm, (6.0 + 3.6 * e) * mm);
      const br = Math.sin(t * 13 + seed) * (.5 + .5 * Math.sin(t * .9 + seed)) * (1 - s);                      // quick flutter of the throat
      B.throat.scale.set(1 + br * .035, 1 + br * .13, 1); B.throat.position.y = rig.rest.throat.y - br * .25 * mm;
      const b = 1 + Math.sin(t * 2.1 + seed) * .012 + pulse * -.03; B.torso.scale.set(b, b, 1);
      const L = M.stretch, C = M.crouch;                                                                        // leap: hind legs unfold
      B.hips.rotation.x = -.05 - .13 * s + C * .1 - L * .1; B.torso.rotation.set(-.05 - .12 * s, wob(t, .3, seed) * .02, 0);
      B.head.rotation.set(-.06 - .2 * s - pulse * .05 + wob(t, .23, seed + 4) * .02, M.look, 0);
      for (const [g, k] of [[1, 'L'], [-1, 'R']]) { B['thigh.' + k].rotation.y = g * L * 1.75; B['shank.' + k].rotation.y = g * -L * 2.5; B['foot.' + k].rotation.y = g * L * 1.5; B['thigh.' + k].rotation.x = .16 * s; B['thigh.' + k].rotation.z = g * M.cup; B['arm.' + k].rotation.set(.1 * s, g * -L * .9, g * (L * -.2 - .5 * s + M.cup)); B['fore.' + k].rotation.set(.3 * s, g * L * .7, g * .5 * s); }
      const bl = Math.max(blink(t * .7), C * .6, pulse * .25); B['lid.L'].rotation.z = -bl * 1.35; B['lid.R'].rotation.z = bl * 1.35;
    },
  };
  return M;
}

// ---------- in the world ----------
export function create(ctx) {
  const { scene, layout, sites, rng: R, sound } = ctx, S = sites.frogStem, [nx, nz] = layout.shoreNormal(S.x, S.z), out = [], blades = [], Y = new THREE.Vector3(0, 1, 0);
  // leaves: the first is the scenery's; the others are small ones of our own, turned so a frog can be seen in profile
  const spots = [{ x: S.x, z: S.z, y: S.y, n: Math.atan2(nx, nz), own: false, half: .028, lo: .54, hi: .70, morph: 0, roll: .5 }];
  for (const [along, turn, y, morph, roll, h] of [[.62, -.85, .5, 1, .1, .74], [-.7, .9, .66, 2, -.15, .92], [1.3, .55, .74, 0, .2, 1.0]].slice(0, quality.level ? 3 : 2)) {
    let x = S.x - nz * along, z = S.z + nx * along; for (let i = 0; i < 40; i++) { const e = -.55 - layout.shore(x, z); if (Math.abs(e) < .03) break; const [a, b] = layout.shoreNormal(x, z); x -= a * e * .6; z -= b * e * .6; }
    const n = Math.atan2(nx, nz) + turn; spots.push({ x, z, y, n, own: true, half: .019, lo: y - .07, hi: y + .07, morph, roll }); const bed = layout.height(x, z);
    const c1 = col('#4f7a26').clone().multiplyScalar(.8 + R() * .3), T = [Math.cos(n), -Math.sin(n)], N = [Math.sin(n), Math.cos(n)], lean = (R() - .5) * .1;
    for (const back of [false, true]) blades.push(sheet(8, 22, (u, v) => { const yy = lerp(bed, h, v), e = clamp((yy + .05) / (h + .05)), w = lerp(.012, .052, smooth(0, .5, e)) * Math.min(1, ((1 - e) / .28) ** .6) + .001, s = (u - .5) * w, c = Math.abs(u - .5) * 2, f = .002 * c * c - .1 * Math.max(0, (e - .8) / .2) ** 1.8 - (back ? .0012 : 0); return [x + T[0] * s + N[0] * f + lean * Math.max(0, e - .85), yy, z + T[1] * s + N[1] * f]; },
      { color: (u, v) => c1.clone().multiplyScalar((.88 + .12 * Math.cos((u - .5) * 50)) * lerp(.55, 1.05, smooth(.3, .6, v)) * (Math.abs(u - .5) < .07 ? 1.35 : 1) * (back ? .85 : 1)), flip: back }));
  }
  const leaves = new THREE.Mesh(K.mergeGeometries(blades), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, side: THREE.FrontSide })); leaves.castShadow = leaves.receiveShadow = true; scene.add(leaves);

  let turn = 6 + R() * 6; const callers = [];                       // the males take turns
  spots.forEach((p, i) => {
    const M = buildModel({ morph: p.morph }), g = (M.inWorld(ctx.camera), M.group), N = new THREE.Vector3(), H = new THREE.Vector3(), X = new THREE.Vector3(), T = new THREE.Vector3(), m4 = new THREE.Matrix4(), head = new THREE.Vector3();
    const pts = [...Array(7)].map(() => new THREE.Vector3()), local = [at(0, 11, 11), at(0, 9, 16), at(0, 9, 0), at(0, 7, -14), at(13, 3, 8), at(-13, 3, 8), at(0, 12, 4)];
    const s = { y: p.y, u: 0, roll: p.roll, phi: 0, y0: p.y, u0: 0, r0: p.roll, y1: p.y, u1: 0, r1: p.roll, p0: 0, p1: 0, hop: 1, len: 1, walk: false, wait: 5 + R() * 12, hide: 0, calm: 0 };
    const go = (y, u, roll, phi, len, walk) => { s.y0 = s.y; s.u0 = s.u; s.r0 = s.roll; s.p0 = s.phi; s.y1 = clamp(y, p.lo, p.hi); s.u1 = u; s.r1 = roll; s.p1 = phi; s.hop = 0; s.len = len; s.walk = walk; };
    M.onNote = n => { if (a.dist < 70) sound('frog', g.position, clamp(1.1 - a.dist / 70) * (n === 0 ? 1 : .8)); };
    const place = () => { const q = p.n + s.phi, c = Math.cos(q), d = Math.sin(q), edge = Math.sin(s.phi); N.set(d, 0, c); T.set(Math.cos(p.n), 0, -Math.sin(p.n)); X.set(c, 0, -d);
      H.copy(Y).multiplyScalar(Math.cos(s.roll)).addScaledVector(X, Math.sin(s.roll)); X.crossVectors(N, H); m4.makeBasis(X, N, H); g.quaternion.setFromRotationMatrix(m4);
      const lift = s.walk ? .0006 : Math.sin(PI * s.hop) * .03 * (s.hop < 1 ? 1 : 0); g.position.set(p.x, s.y, p.z).addScaledVector(T, s.u + edge * (p.half + .012)).addScaledVector(N, (p.own ? .0022 : .0024 + 9 * s.u * s.u) + lift); };
    const a = { group: g, special: false, visible: 1, size: .035, dist: 99, model: M,
      points() { g.updateWorldMatrix(true, false); local.forEach((l, k) => pts[k].set(...l).applyMatrix4(g.matrixWorld)); return pts; },
      facing: v => v.copy(N).addScaledVector(H, .3),
      update(dt, t, env) {
        const d = a.dist; M.lod(apparent(d, ctx.camera)); a.visible = s.phi > 1.6 || d > 45 ? 0 : 1; if (d > 60) return;
        const P = env.player, near = Math.hypot(P.pos.x - p.x, P.pos.z - p.z), scare = (near < 5 && P.noise > .62) || (near < 1.9 && P.speed > .9);
        if (s.hop < 1) { s.hop = Math.min(1, s.hop + dt / s.len); const k = s.walk ? smooth(0, 1, s.hop) : s.hop; s.y = lerp(s.y0, s.y1, k); s.u = lerp(s.u0, s.u1, k); s.roll = lerp(s.r0, s.r1, k); s.phi = lerp(s.p0, s.p1, k); M.stretch = s.walk ? Math.abs(Math.sin(s.hop * PI * 3)) * .22 : Math.sin(PI * Math.min(1, s.hop * 1.1)); M.crouch = 0; if (s.hop === 1) { M.stretch = 0; s.wait = 7 + R() * 14; } }
        else if (scare && s.phi < 1) { if (M.action === 'special') M.setAction('idle'); s.hide = 6 + R() * 7; go(s.y - .01, 0, s.roll * .3, PI, .28, false); if (near < 4) window.game?.fled?.('The frog'); }
        else if (s.phi > 1) { s.hide -= scare ? -dt : dt; if (s.hide < 0) go(s.y + .01, 0, p.roll, 0, 1.5, true); }
        else if (M.action === 'idle') { s.wait -= dt; M.crouch = damp(M.crouch, s.wait < .35 && s.next === 'hop' ? 1 : 0, 12, dt); s.next ??= R() < .35 ? 'hop' : 'walk';
          if (s.wait < 0) { const hop = s.next === 'hop'; s.next = null; go(s.y + (R() - .5) * (hop ? .09 : .02), (R() - .5) * p.half * .5, p.roll + (R() - .5) * (hop ? .9 : .5), 0, hop ? .2 : 1.1, !hop); } }
        M.look = damp(M.look, wob(t, .25, i * 5) > .5 ? .22 : wob(t, .25, i * 5) < -.5 ? -.22 : 0, 5, dt);
        M.update(dt, t); place(); a.special = M.special && s.phi < 1;
      },
      call() { if (s.hop < 1 || s.phi > .5 || M.action !== 'idle') return false; s.wait = 8; M.hold = 4.2 + R() * 1.8; M.setAction('special'); return true; } };
    M.cup = p.own ? .05 : .2;                                         // hands and feet follow the hollow of the leaf
    place(); callers.push(a); out.push(a);
  });
  // one voice every 8 to 16 seconds; the frog on the marked leaf calls most often
  const first = out[0], up = first.update; first.update = (dt, t, env) => { up(dt, t, env); if (first.dist > 65) return; if ((turn -= dt) < 0) { const c = R() < .45 ? first : callers[R() * callers.length | 0]; turn = c.call() ? 8 + R() * 8 : 1.5; } };
  return out;
}
