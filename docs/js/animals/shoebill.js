// The shoebill, star of the swamp. Also exports the bird toolkit (feather cards, folding wings, planted legs) that crane.js uses.
import * as THREE from 'three';
import { cone, ball, ell, chain, mirror, sculpt, makeRig, toBone, tint, skinned, hide, eye, wob, mergeGeometries } from './kit.js';
import { U, quality, rng, clamp, lerp, smooth, damp, angleDelta, NOISE_GLSL } from '../shared.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = c => c instanceof THREE.Color ? c : new THREE.Color(c);

// ---------------------------------------------------------------- bird toolkit
// smooth curve through [[x, y], ...] (Catmull-Rom on uneven knots)
export const curve = pts => x => {
  const n = pts.length; if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n - 1][0]) return pts[n - 1][1];
  let i = 1; while (pts[i][0] < x) i++;
  const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], h = x1 - x0, t = (x - x0) / h;
  const m = k => k <= 0 || k >= n - 1 ? 0 : (pts[k + 1][1] - pts[k - 1][1]) / (pts[k + 1][0] - pts[k - 1][0]);
  const a = i - 1 === 0 ? (y1 - y0) / h : m(i - 1), b = i === n - 1 ? (y1 - y0) / h : m(i), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * a + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * b;
};
// surface from a function f(u, v) -> [x, y, z] sampled on a grid. uv order decides the winding.
export function loft(nu, nv, f, color = '#888') {
  const P = [], I = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) P.push(...f(i / nu, j / nv));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return tint(g, color);
}

// round tube through [[x, y, z, r], ...]; ridge(k, a) scales the radius (k 0..1 along, a angle). Cheap legs, toes and necks.
export function tube(pts, sides = 8, color = '#888', sub = 3, ridge) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], p[2])), false, 'centripetal'), n = (pts.length - 1) * sub, fr = c.computeFrenetFrames(n, false), P = V();
  const g = loft(n, sides, (u, v) => { const i = Math.round(u * n), k = i / sub, a = Math.min(k | 0, pts.length - 2), w = k - a, e = w * w * (3 - 2 * w), an = v * Math.PI * 2; c.getPoint(u, P); const r = lerp(pts[a][3], pts[a + 1][3], e) * (ridge ? ridge(u, an) : 1), N = fr.normals[i], B = fr.binormals[i], x = Math.cos(an) * r, y = Math.sin(an) * r;
    return [P.x + N.x * x + B.x * y, P.y + N.y * x + B.y * y, P.z + N.z * x + B.z * y]; }, color);
  const nn = g.attributes.normal, S = sides; for (let i = 0; i <= n; i++) { const a = i * (S + 1), b = a + S, x = nn.getX(a) + nn.getX(b), y = nn.getY(a) + nn.getY(b), z = nn.getZ(a) + nn.getZ(b), l = Math.hypot(x, y, z) || 1; nn.setXYZ(a, x / l, y / l, z / l); nn.setXYZ(b, x / l, y / l, z / l); } // weld the seam
  return g;
}

/* vanes(list): like kit.feathers but every vertex knows where it sits on its feather, so the shader can draw barbs, shaft and a crisp pale fringe.
   each: { at, dir, up, len, wid, color, edge, fringe 0..1, curl, cup, shape: 'covert' | 'lance' | 'flight', seg, si:[4], sw:[4], asym } */
const PROFILE = {
  covert: t => (.45 + .55 * smooth(0, .4, t)) * (t > .55 ? Math.sqrt(Math.max(0, 1 - ((t - .55) / .45) ** 2)) : 1),
  lance: t => (.4 + .6 * smooth(0, .3, t)) * (t > .3 ? 1 - ((t - .3) / .7) ** 1.7 : 1),
  flight: t => (.5 + .5 * smooth(0, .3, t)) * (t > .8 ? Math.sqrt(Math.max(0, 1 - ((t - .8) / .2) ** 2)) : 1),
};
export function vanes(list) {
  const P = [], N = [], K = [], E = [], F = [], SI = [], SW = [], I = [], d = V(), u = V(), s = V(), p = V(), n = V(), at = V();
  for (const f of list) {
    d.fromArray(f.dir).normalize(); u.fromArray(f.up); u.addScaledVector(d, -u.dot(d)).normalize(); s.crossVectors(u, d); at.fromArray(f.at);
    const seg = f.seg || 4, base = P.length / 3, prof = PROFILE[f.shape || 'covert'], c = C(f.color), e = C(f.edge || f.color), cup = f.cup ?? .3, curl = f.curl || 0;
    for (let i = 0; i <= seg; i++) { const q = i / seg, t = 1 - (1 - q) ** 1.75, w = f.wid * .5 * prof(t);
      for (let j = -1; j <= 1; j++) { const wj = w * j * (f.asym ? (j < 0 ? 1 - f.asym : 1 + f.asym) : 1);
        p.copy(at).addScaledVector(d, f.len * t).addScaledVector(s, wj).addScaledVector(u, -curl * t * t - Math.abs(j) * cup * w * .5);
        n.copy(u).addScaledVector(s, j * cup).addScaledVector(d, curl / f.len * 1.5 * t).normalize();
        P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); K.push(c.r, c.g, c.b); E.push(e.r, e.g, e.b); F.push(t, j, f.len, f.fringe ?? .6);
        if (f.si) { SI.push(...f.si); SW.push(...f.sw); } }
      if (i) for (let j = 0; j < 2; j++) { const a = base + (i - 1) * 3 + j; if (i < seg) I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); else I.push(a, base + i * 3 + 1, a + 1); } }
  }
  const g = new THREE.BufferGeometry(), A = (k, a, z) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), z));
  A('position', P, 3); A('normal', N, 3); A('color', K, 3); A('aE', E, 3); A('aF', F, 4);
  if (SI.length) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(SI), 4)); A('skinWeight', SW, 4); }
  g.setIndex(I); return g;
}
// thru: how much sunlight shines through the vane when the sun is behind it
export function featherMat({ thru = .25, shaft = .35, roughness = .72, root = .5 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, side: THREE.DoubleSide }), u = { uThru: { value: thru }, uShaft: { value: shaft }, uRoot: { value: root }, uSunDir: U.uSunDir, uSunColor: U.uSunColor };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aE;attribute vec4 aF;varying vec3 vE;varying vec4 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE=aE;vF=aF;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vE;varying vec4 vF;uniform float uThru,uShaft,uRoot;uniform vec3 uSunDir,uSunColor;')
      .replace('#include <color_fragment>', `#include <color_fragment>
{float t=vF.x,s=abs(vF.y),L=vF.z,q=(t-s*.16)*L*1700.;
float bf=1.-smoothstep(1.2,3.,fwidth(q));
diffuseColor.rgb*=1.+(sin(q)*.07+sin(q*.21+vF.y*2.)*.06)*bf;
float e=max(smoothstep(.55,.97,s),smoothstep(.86,.985,t));e*=smoothstep(.12,.4,t);
diffuseColor.rgb=mix(diffuseColor.rgb,vE,e*vF.w);
diffuseColor.rgb*=1.-uShaft*(1.-smoothstep(.03,.12,s))*(1.-t*.5);
diffuseColor.rgb*=mix(uRoot,1.,smoothstep(.05,.55,t));if(!gl_FrontFacing)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.465,.50),.5*smoothstep(.012,.16,dot(diffuseColor.rgb,vec3(.33)))); // paler underneath, but black quills stay black
}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{vec3 Ls=normalize((viewMatrix*vec4(uSunDir,0.)).xyz);reflectedLight.directDiffuse+=diffuseColor.rgb*uSunColor*uThru*max(0.,dot(-normal,Ls))*pow(max(0.,dot(-normalize(vViewPosition),Ls)),2.);}`); };
  m.customProgramCacheKey = () => 'vane'; return m;
}
/* cover a sculpted, skinned geometry with feathers: Poisson-disc sampling of its own vertices.
   pick(x,y,z, nx,ny,nz) -> null or feather fields + { gap: spacing in metres, flow: [x,y,z], lift: 0..1 } */
export function plumage(geo, seed, pick) {
  const R = rng(seed), p = geo.attributes.position, nn = geo.attributes.normal, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, c = geo.attributes.color, n = p.count, G = .03, grid = new Map(), out = [];
  const order = new Uint32Array(n); for (let i = 0; i < n; i++) order[i] = i; for (let i = n - 1; i > 0; i--) { const j = R() * (i + 1) | 0, t = order[i]; order[i] = order[j]; order[j] = t; }
  const G2 = .06, cells = new Map(), d = V(), u = V(), key = (a, b, e) => (a + 512) * 1048576 + (b + 512) * 1024 + e + 512;
  for (let i = 0; i < n; i++) { const k = key(Math.floor(p.getX(i) / G2), Math.floor(p.getY(i) / G2), Math.floor(p.getZ(i) / G2)); cells.has(k) ? cells.get(k).push(i) : cells.set(k, [i]); }
  // height of a point above the skin, measured at the nearest vertex (99 if there is none close by)
  const above = (x, y, z) => { let m = 9, q = -1; const gx = Math.floor(x / G2), gy = Math.floor(y / G2), gz = Math.floor(z / G2);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) { const l = cells.get(key(gx + a, gy + b, gz + e)); if (l) for (const i of l) { const s = (p.getX(i) - x) ** 2 + (p.getY(i) - y) ** 2 + (p.getZ(i) - z) ** 2; if (s < m) { m = s; q = i; } } }
    return q < 0 ? 99 : (x - p.getX(q)) * nn.getX(q) + (y - p.getY(q)) * nn.getY(q) + (z - p.getZ(q)) * nn.getZ(q); };
  for (const i of order) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = pick(x, y, z, nn.getX(i), nn.getY(i), nn.getZ(i), R); if (!f) continue;
    const gx = Math.floor(x / G), gy = Math.floor(y / G), gz = Math.floor(z / G), r2 = f.gap * f.gap; let ok = true;
    for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1 && ok; b++) for (let e = -1; e <= 1 && ok; e++) { const l = grid.get(key(gx + a, gy + b, gz + e)); if (l) for (const o of l) if ((o[0] - x) ** 2 + (o[1] - y) ** 2 + (o[2] - z) ** 2 < r2) { ok = false; break; } }
    if (!ok) continue;
    const k = key(gx, gy, gz); grid.has(k) ? grid.get(k).push([x, y, z]) : grid.set(k, [[x, y, z]]);
    u.set(nn.getX(i), nn.getY(i), nn.getZ(i)); d.fromArray(f.flow); d.addScaledVector(u, -d.dot(u)); if (d.lengthSq() < 1e-4) continue;
    d.normalize(); d.x += (R() - .5) * .16; d.y += (R() - .5) * .16; 
    // lay the feather along the skin: a parabola that clears it at the middle and at the tip
    let lift = f.lift ?? .12, curl = f.curl || 0; const L = f.len, hgt = f.high ?? .007, h = k => above(x + d.x * L * k, y + d.y * L * k, z + d.z * L * k), h5 = h(.5), h1 = h(1);
    if (h5 < 90 && h1 < 90) { const a = hgt * .8 - h5, b = hgt - h1; curl = clamp(4 * a - 2 * b, -.35 * L, .4 * L); lift = Math.max((b + curl) / L, .05, (2 * a + curl * .5) / L); }
    d.addScaledVector(u, lift);
    const col = (f.color ? C(f.color) : new THREE.Color(c.getX(i), c.getY(i), c.getZ(i))).clone().multiplyScalar(.88 + R() * .24), off = f.off ?? -.002;
    out.push({ ...f, curl, at: [x + u.x * off, y + u.y * off, z + u.z * off], dir: d.toArray(), up: u.toArray(), color: col, len: f.len * (.9 + R() * .25), si: [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], sw: [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)] }); }
  return out;
}

// pull the skin in under its feathers, so that it stays hidden when the body bends
export function inset(geo, by) { const p = geo.attributes.position, n = geo.attributes.normal; for (let i = 0; i < p.count; i++) { const k = by(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, p.getX(i) - n.getX(i) * k, p.getY(i) - n.getY(i) * k, p.getZ(i) - n.getZ(i) * k); } }

/* the surface of a folded wing: u 0 shoulder .. 1 wing tip, v -1 along the spine .. 1 along the belly.
   returns at(u, v, h, dv, tilt) -> a feather root { at, dir, up } lying h above it, heading for the tip (dv: drift towards the belly) */
export function foldSurface({ C: c, F, N, f0, f1, X, D, prof, top, low, sag = 0 }) {
  const P = (u, v, h) => { const ph = lerp(top(u), low(u), (v + 1) / 2) * Math.PI / 180, r = prof(u); return V((X + h) * r * Math.sin(ph), 0, 0).add(c).addScaledVector(F, lerp(f0, f1, u)).addScaledVector(N, (D + h) * r * Math.cos(ph) + sag * smooth(.4, 1, u)); };
  return (u, v, h, dv = 0, tilt = .06) => { const e = .02, p = P(u, v, h), d = P(u + e, v + dv * e, h).sub(p).normalize(), up = P(u, v + e, h).sub(p).cross(d).normalize(); if (up.x < 0) up.negate(); d.addScaledVector(up, tilt); return { at: p.toArray(), dir: d.toArray(), up: up.toArray() }; };
}

/* Wings that really fold. Every flight feather and covert is one bone whose pose is blended between its place in the folded wing and its place in the spread wing.
   list (left wing): { f:{at,dir,up} folded pose in the space of `parent`, x span, c chord (back), n height, psi (0 points back, PI/2 points out), + vanes() fields }
   o: { parent: bone, rest: V3 of that bone in model space, S:[x,y,z] shoulder, wrist (span), back:[..], up:[..], arm:[[x0,c0,x1,c1,r],..], armColor } */
export function makeWings(list, o) {
  const back = V(...o.back).normalize(), up = V(...o.up).normalize(), S = V(...o.S).sub(o.rest), n = list.length, geos = [], M = new THREE.Matrix4(), sides = [];
  const a = V(), b = V(), c = V(), q = new THREE.Quaternion(), ONE = V(1, 1, 1), out = V(), nn = V(), d = V();
  const frame = (dir, u, qt) => { a.copy(dir).normalize(); b.copy(u).addScaledVector(a, -u.dot(a)).normalize(); c.crossVectors(b, a); M.makeBasis(c, b, a); return qt.setFromRotationMatrix(M); };
  const bones = [], inv = [], fold = [];
  for (const sd of [1, -1]) list.forEach(f => { const m = v => [v[0] * sd, v[1], v[2]], at = V(...m(f.f.at)).sub(o.rest), qf = frame(V(...m(f.f.dir)), V(...m(f.f.up)), new THREE.Quaternion()), id = bones.length;
    const B = new THREE.Bone(); B.matrixAutoUpdate = false; B.matrixWorld.compose(at, qf, ONE); bones.push(B); inv.push(B.matrixWorld.clone().invert()); fold.push({ at, q: qf.clone() });
    if (f.arm) return; geos.push({ ...f, at: at.toArray(), dir: m(f.f.dir), up: m(f.f.up), asym: f.asym ? f.asym * sd : 0, si: [id, 0, 0, 0], sw: [1, 0, 0, 0] }); });
  const mesh = new THREE.SkinnedMesh(vanes(geos), o.mat || featherMat({ thru: .5 }));
  const sk = new THREE.Skeleton(bones, inv); mesh.bindMode = THREE.DetachedBindMode; mesh.bind(sk, new THREE.Matrix4()); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.feathers = 1;
  const was = new Float32Array(6).fill(9), KEYS = ['open', 'a1', 'a2', 'tw'], root = V(), xs = o.S[0];
  // open 0..1, a1 shoulder lift, a2 extra bend at the wrist, tw twist (leading edge up +)
  mesh.pose = (L, Rr) => { let moved = false; for (let i = 0; i < 6; i++) { const x = i < 4 ? L[KEYS[i]] : Rr[KEYS[i - 4]]; if (Math.abs(x - was[i]) > .0006) moved = true; } if (!moved) return; was[0] = L.open; was[1] = L.a1; was[2] = L.a2; was[3] = L.tw; was[4] = Rr.open; was[5] = Rr.a1;
    for (let side = 0; side < 2; side++) { const P = side ? Rr : L, sd = side ? -1 : 1, op = P.open;
      const c1 = Math.cos(P.a1), s1 = Math.sin(P.a1), c2 = Math.cos(P.a1 + P.a2), s2 = Math.sin(P.a1 + P.a2), ct = Math.cos(P.tw), st = Math.sin(P.tw);
      for (let i = 0; i < n; i++) { const f = list[i], id = side * n + i, F = fold[id], B = bones[id];
        if (op < .001) { B.matrixWorld.compose(F.at, F.q, ONE); continue; }
        const hx = Math.min(f.x, o.wrist) - xs, tx = Math.max(0, f.x - o.wrist), h = smooth(o.wrist - .08, o.wrist + .08, f.x), ca = lerp(c1, c2, h), sa = lerp(s1, s2, h);
        out.set(sd * ca, 0, 0).addScaledVector(up, sa); nn.set(-sd * sa, 0, 0).addScaledVector(up, ca);
        d.copy(back).multiplyScalar(ct).addScaledVector(nn, -st); // chord direction with twist
        const px = hx * c1 + tx * c2, pn = hx * s1 + tx * s2;
        a.copy(S); a.x *= sd; a.x += sd * px; a.addScaledVector(up, pn).addScaledVector(d, f.c).addScaledVector(nn, f.n);
        const e = clamp(op * 1.15 - (f.lag || 0) * .15); root.copy(F.at).lerp(a, e);
        d.multiplyScalar(Math.cos(f.psi)).addScaledVector(out, Math.sin(f.psi)).addScaledVector(nn, (f.tilt || 0) + (f.wrap || 0)); // wrap: feathers rolled round the leading edge
        frame(d, nn, q); B.matrixWorld.compose(root, T.copy(F.q).slerp(q, e), ONE); } } };
  const T = new THREE.Quaternion(); return mesh;
}

/* two-bone leg with its foot nailed to a point. All positions in the group's space. seg: { up, lo } lengths; back: pole direction for the ankle */
const k0 = V(), dd = V(), pole = V(), xax = V(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qH = new THREE.Quaternion(), qF = new THREE.Quaternion(), mB = new THREE.Matrix4(), yy = V(), zz = V();
const aim = (from, to, q) => { yy.copy(from).sub(to).normalize(); xax.crossVectors(yy, zz.copy(pole).negate()).normalize(); zz.crossVectors(xax, yy); mB.makeBasis(xax, yy, zz); return q.setFromRotationMatrix(mB); };
const an = V();
export function plantLeg(rig, side, foot, footPitch, footYaw, toes) {
  const b = rig.b, up = b['tibia' + side], lo = b['tarsus' + side], ft = b['foot' + side], A = lo.position.length(), Bl = ft.position.length(), hips = rig.root;
  k0.copy(up.position).applyQuaternion(hips.quaternion).add(hips.position); dd.copy(foot).sub(k0);
  let D = dd.length(); const mx = (A + Bl) * .998; if (D > mx) { dd.multiplyScalar(mx / D); D = mx; } D = Math.max(D, Math.abs(A - Bl) * 1.02 + .02);
  dd.normalize(); qH.copy(hips.quaternion); pole.set(0, 0, -1).applyQuaternion(qF.setFromAxisAngle(yy.set(0, 1, 0), footYaw)); if (dd.y > -.45) pole.set(0, 1, -.2); // trailing legs in flight: ankle up
  pole.addScaledVector(dd, -pole.dot(dd)).normalize();
  const x = (A * A + D * D - Bl * Bl) / (2 * D), h = Math.sqrt(Math.max(0, A * A - x * x));
  an.copy(k0).addScaledVector(dd, x).addScaledVector(pole, h); const end = dd.multiplyScalar(D).add(k0);
  aim(k0, an, qA); aim(an, end, qB); up.quaternion.copy(qH).invert().multiply(qA); lo.quaternion.copy(qA).invert().multiply(qB);
  qF.setFromEuler(eu.set(footPitch, footYaw, 0, 'YXZ')); ft.quaternion.copy(qB).invert().multiply(qF); b['toes' + side].rotation.x = toes;
}
const eu = new THREE.Euler();

/* Feet that stay where they were put down. The group moves over them; a foot steps when it is left behind.
   update(dt, { vx, vz (group velocity, world), dur, stride, lift, fly 0..1, trail: V3 foot position behind the body in flight }) */
export function makeFeet(rig, group, { half, ank = .02, yaw = .12, ground = () => 0 }) {
  const F = ['.L', '.R'].map((s, i) => ({ s, sx: i ? -1 : 1, p: V(), from: V(), to: V(), k: 1, dur: 1, yaw: 0, y0: 0, loc: V(), lift: 0 })), home = V(), Y = V(0, 1, 0);
  const S = { F, sway: 0, spread: 0, ground, onStep: null,
    reset() { for (const f of F) { f.k = 1; f.p.set(f.sx * half, 0, 0).applyAxisAngle(Y, group.rotation.y).add(group.position); f.p.y = S.ground(f.p.x, f.p.z); f.yaw = group.rotation.y; } },
    update(dt, o) { const { vx = 0, vz = 0, dur = .6, stride = .3, lift = .1, fly = 0, trail } = o, sp = Math.hypot(vx, vz), r = group.rotation.y;
      for (let i = 0; i < 2; i++) { const f = F[i], g = F[1 - i]; home.set(f.sx * half, 0, 0).applyAxisAngle(Y, r).add(group.position);
        if (f.k >= 1 && fly < .5) { const ex = f.p.x - home.x, ez = f.p.z - home.z, err = Math.hypot(ex, ez), behind = sp > .02 ? -(ex * vx + ez * vz) / sp : 0;
          if (g.k >= .92 && (sp > .02 ? behind > stride * .42 || err > stride * .9 : err > .045 || Math.abs(angleDelta(f.yaw, r)) > .3)) { f.k = 0; f.dur = sp > .02 ? Math.min(dur, stride * .5 / sp) : dur; f.from.copy(f.p); f.y0 = f.yaw; f.lift = lift;
            const a = sp > .02 ? f.dur + stride * .45 / sp : 0; f.to.set(home.x + vx * a, 0, home.z + vz * a); f.to.y = S.ground(f.to.x, f.to.z); } }
        if (f.k < 1) { f.k = Math.min(1, f.k + dt / f.dur); const k = f.k, e = k * k * (3 - 2 * k); f.p.lerpVectors(f.from, f.to, e); f.p.y += Math.sin(Math.PI * k) * f.lift; f.yaw = f.y0 + angleDelta(f.y0, r) * e; if (f.k >= 1) S.onStep?.(f.p); }
        if (fly > .5) { f.k = 1; f.p.copy(home); f.p.y = S.ground(home.x, home.z); f.yaw = r; } }
      const a = F[0], b = F[1]; S.sway = damp(S.sway, a.k < 1 ? -1 : b.k < 1 ? 1 : 0, 5, dt); S.spread = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z);
      for (const f of F) { const air = f.k < 1 ? Math.sin(Math.PI * f.k) : 0; f.loc.copy(f.p).sub(group.position).applyAxisAngle(Y, -r); f.loc.y += ank;
        if (fly > 0) { home.copy(trail); home.x += f.sx * half * .6; f.loc.lerp(home, smooth(0, 1, fly)); }
        plantLeg(rig, f.s, f.loc, f.k < 1 ? air * .75 + fly : fly * 1.5, f.sx * yaw + angleDelta(r, f.yaw), Math.max(air, fly) * .75); } } };
  return S;
}
// key poses: [[time, { channel: value }], ...] eased from one to the next; a channel that is left out returns to 0
export const timeline = keys => { const ch = [...new Set(keys.flatMap(k => Object.keys(k[1])))];
  return (t, out) => { let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++; const [t0, a] = keys[i], [t1, b] = keys[Math.min(i + 1, keys.length - 1)], u = t1 > t0 ? clamp((t - t0) / (t1 - t0)) : 1, e = u * u * (3 - 2 * u); for (const c of ch) out[c] = lerp(a[c] || 0, b[c] || 0, e); return out; }; };
// drops of water thrown from a point in group space
export function makeDrops(n = 60) {
  const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#dfe8e6', roughness: .08, transparent: true, opacity: .7 }), n), D = [...Array(n)].map(() => ({ p: V(), v: V(), r: 0 })), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(), up = V(0, 1, 0), d = V(); let next = 0;
  m.frustumCulled = false; m.visible = false; m.layers.set(1);
  m.burst = (x, y, z, k, power = 1, spread = 1) => { m.visible = true; for (let i = 0; i < k; i++) { const o = D[next++ % n], a = Math.random() * 6.283, h = Math.random(); o.p.set(x + Math.cos(a) * .10 * spread, y, z + Math.sin(a) * .10 * spread); o.v.set(Math.cos(a) * (.4 + h * 1.3) * power * spread, (1.2 + Math.random() * 2.4) * power, Math.sin(a) * (.4 + h * 1.3) * power * spread); o.r = .002 + Math.random() ** 3 * .010; } };
  m.step = (dt, floor = 0) => { if (!m.visible) return; let live = 0; for (let i = 0; i < n; i++) { const o = D[i]; if (o.r) { o.v.y -= 9.8 * dt; o.p.addScaledVector(o.v, dt); if (o.p.y < floor) o.r = 0; else live++; } const l = o.v.length(); s.set(o.r, o.r * (1 + l * .5), o.r); q.setFromUnitVectors(up, d.copy(o.v).multiplyScalar(1 / (l || 1))); m.setMatrixAt(i, M4.compose(o.p, q, s)); } m.instanceMatrix.needsUpdate = true; if (!live) m.visible = false; };
  return m;
}
export const blinks = (every, len) => { let next = 2, t0 = -9; return t => { if (t > next) { t0 = t; next = t + every * (.5 + Math.random()); } const u = (t - t0) / len; return u < 1 && u > 0 ? Math.sin(u * Math.PI) ** .6 : 0; }; };

// ---------------------------------------------------------------- the bird
const FW = V(0, .644, .765), UPN = V(0, .765, -.644), BC = V(0, .70, -.03); // body frame: forward along the spine, dorsal normal, centre
const SL = { body: '#66778c', back: '#5a6b7e', wing: '#5d6e82', flight: '#333d4a', head: '#5b6d82', belly: '#8593a3', edge: '#a3b3c4', dark: '#2f363e' };
const EYE = [.0405, 1.1105, .1625], GAZE = .66, GZ = V(Math.sin(GAZE), .04, Math.cos(GAZE)).normalize(); // eyeball centre and the yaw it looks along: outward, yet far enough forward to stare past the bill

function billGeo() { // upper mandible with keel and hooked nail, lower mandible, palate. Rest space.
  const L = .232, z0 = .158, y0 = 1.082;
  const top = curve([[0, .038], [.18, .033], [.38, .032], [.58, .030], [.76, .020], [.88, .000], [.96, -.030], [1, -.066]]);
  const tom = curve([[0, -.012], [.14, -.026], [.34, -.036], [.56, -.034], [.74, -.030], [.86, -.034], [.95, -.048], [1, -.068]]);
  const wid = curve([[0, .050], [.16, .059], [.36, .0635], [.56, .060], [.74, .047], [.87, .028], [.95, .0125], [1, .0015]]);
  const zc = curve([[0, 0], [.5, .5], [.85, .90], [.95, .985], [1, .985]]);
  const nu = [20, 28, 40][quality.level], nv = [16, 24, 36][quality.level];
  const upper = loft(nu, nv, (u, v) => { const a = (v * 2 - 1), th = a * Math.PI / 2, s = Math.sin(th), k = Math.cos(th), w = wid(u), t = top(u), b = tom(u), H = t - b;
    let x = w * Math.sign(s) * Math.abs(s) ** .82 * (1 + .05 * Math.sin(k * 3)), y = b + H * k ** .78;
    const g = smooth(0, .1, u) * (1 - smooth(.86, 1, u)); y += (.0075 * Math.exp(-((a / .08) ** 2)) - .0045 * Math.exp(-(((Math.abs(a) - .26) / .1) ** 2))) * g; // keel and its two grooves
    return [x, y0 + y, z0 + zc(u) * L]; });
  const palate = loft(nu, 8, (u0, v) => { const u = u0 * .86, a = 1 - v * 2, w = wid(u) * .985 * (1 - .9 * smooth(.93, 1, u0)), b = tom(u) + .004 * smooth(.8, 1, u0); return [w * a, y0 + b + (1 - a * a) * Math.min(.02, (top(u) - b) * .5) * smooth(.9, .6, u), z0 + zc(u) * L - .004]; }, '#8d5a50');
  const bot = curve([[0, -.052], [.2, -.078], [.42, -.084], [.65, -.075], [.85, -.056], [1, -.037]]), lw = curve([[0, .046], [.2, .057], [.42, .060], [.64, .053], [.82, .037], [.94, .018], [1, .002]]);
  const lower = loft(nu, nv, (u, v) => { const a = 1 - v * 2, th = a * Math.PI / 2, s = Math.sin(th), k = Math.cos(th), U1 = u * .9, t = tom(U1) + .003, b = bot(u);
    return [lw(u) * Math.sign(s) * Math.abs(s) ** .8, y0 + t + (b - t) * k ** .85, z0 + U1 * L * .985]; });
  const floor = loft(nu, 8, (u, v) => { const a = v * 2 - 1, U1 = u * .9; return [lw(u) * .97 * a, y0 + tom(U1) + .002 - (1 - a * a) * .03 * smooth(1, .7, u) * smooth(0, .1, u), z0 + U1 * L * .985]; }, '#94594e');
  for (const g of [upper, lower]) { const c = g.attributes.color; for (let i = 0; i < c.count; i++) { const v = (i % (nv + 1)) / nv; c.setXYZ(i, 1, 1, .2 + .8 * smooth(0, .075, Math.min(v, 1 - v))); } } // blue channel: shade along the gape
  return { upper: mergeGeometries([upper, palate]), lower: mergeGeometries([lower, floor]) };
}
function billMat() { // straw to pinkish horn, irregular dark blotches stretched along the bill, darker nail
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, clearcoat: .25, clearcoatRoughness: .35, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest;${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float grain=0.;if(vColor.g>.2){vec3 p=vRest-vec3(0.,1.082,.158);float u=p.z/.23;
vec3 q=vec3(p.x*26.,p.y*30.,p.z*11.);float w=fbm3(q*1.3+3.)*2.2;
vec3 c=mix(vec3(.58,.43,.27),vec3(.55,.35,.27),smoothstep(.3,.7,fbm3(q*.6)));c=mix(c,vec3(.66,.55,.38),smoothstep(.45,.9,u)*.55);
grain=vn3(vec3(p.x*420.,p.y*420.,p.z*26.));c*=.86+.26*grain;
float b1=smoothstep(.47,.58,fbm3(q*1.0+w*.35+11.)),b2=smoothstep(.50,.60,fbm3(q*2.5+w*.5+27.));
c=mix(c,vec3(.13,.125,.12),b1*.66);c=mix(c,vec3(.11,.095,.085),b2*.6);
float sp=smoothstep(.70,.76,vn3(p*330.));c*=1.-sp*.35;
float nail=smoothstep(.83,.95,u);c=mix(c,vec3(.20,.135,.09),nail*.75);
c=mix(c,vec3(.33,.29,.24),.22);diffuseColor.rgb=c*mix(.22,1.,vColor.b);}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor+=.12*(grain-.5);'); };
  m.customProgramCacheKey = () => 'shoebillbill'; return m;
}

const foldAt = foldSurface({ C: BC, F: FW, N: UPN, f0: .205, f1: -.455, X: .155, D: .158, sag: .012, prof: curve([[0, .80], [.15, .96], [.35, 1.0], [.6, .74], [.8, .44], [1.05, .15]]), top: u => lerp(38, 10, smooth(.1, .6, u)), low: u => lerp(122, 104, smooth(.4, 1, u)) });
function wingList(R) {
  const L = [], add = (f, o) => L.push({ f, ...o, color: C(o.color).clone().multiplyScalar(.9 + R() * .2) });
  const lead = curve([[.1, .0], [.36, .075], [.64, -.035], [.82, .04]]); // leading edge of the spread arm: span -> chord
  for (let i = 0; i < 10; i++) { const k = i / 9; // primaries, inner to outer
    add(foldAt(.46 + k * .07, .62 - k * .85, -.018 - k * .003, -.5, .0), { x: .60 + k * .22, c: lead(.60 + k * .22) + .015, n: -.004 * i / 9, psi: .12 + k * 1.12, len: .37 + .13 * Math.sin(k * 2.5) - k * .05, wid: .068, shape: 'flight', seg: 6, asym: -.45, curl: .012, color: '#2b323b', edge: '#4d5863', fringe: .35, lag: .5 }); }
  for (let i = 0; i < 13; i++) { const k = i / 12; // secondaries and tertials, outer to inner
    add(foldAt(.40 - k * .03, .80 - k * 1.62, -.013 + k * .003, -.25 + k * .1, .015), { x: .60 - k * .46, c: lead(.60 - k * .46) + .02, n: 0, psi: .10 - k * .16, len: .29 + k * .03, wid: .07, shape: 'flight', seg: 6, asym: -.15, curl: .016, color: i > 8 ? '#465363' : '#36414f', edge: SL.edge, fringe: .55 }); }
  const row = (n, u, h, x0, x1, c, nn, len, wid, col, fr, seg = 5, wrap = -.05) => { for (let i = 0; i < n; i++) { const k = (i + .5) / n, x = lerp(x1, x0, k), j = R() - .5;
    add(foldAt(u + j * .022, .98 - k * 1.95 + j * .06, h, -.1, .07), { x, c: lead(x) + c, n: nn, wrap, psi: .05 + smooth(.55, .82, x) * .7, len: len * (.92 + R() * .16), wid, seg, curl: .010, color: col, edge: SL.edge, fringe: fr }); } };
  row(14, .30, .003, .12, .80, .012, .006, .165, .064, '#495868', .75, 5);   // greater coverts
  row(13, .215, .009, .12, .78, .004, .012, .125, .060, SL.wing, .8, 5, -.06);
  row(13, .145, .014, .12, .76, -.006, .015, .100, .055, SL.wing, .85, 5, -.06);
  row(12, .08, .018, .12, .74, -.016, .015, .088, .050, '#596a7e', .85, 5, -.02);
  row(11, .02, .019, .12, .72, -.028, .009, .080, .047, '#5e7085', .85, 5, .12);
  row(10, -.03, .014, .12, .70, -.036, -.006, .070, .045, '#5e7085', .8, 4, .5);
  for (let i = 0; i < 12; i++) { const k = i / 11, x = lerp(.14, .68, k); add(foldAt(.2, .7 - k * 1.3, -.030, 0, -.05), { x, c: lead(x) - .034, n: -.008, wrap: -.05, psi: .05 + smooth(.55, .82, x) * .7, len: .17, wid: .075, seg: 4, curl: 0, color: '#8593a2', edge: SL.edge, fringe: .4 }); } // under wing
  return L;
}

export function buildModel() {
  const lv = quality.level, R = rng(77), group = new THREE.Group();
  const rig = makeRig({
    hips: { at: [0, .66, -.03] }, tail: { at: [0, .50, -.22], parent: 'hips' },
    neck1: { at: [0, .85, .075], parent: 'hips' }, neck2: { at: [0, .96, .115], parent: 'neck1' }, head: { at: [0, 1.075, .095], parent: 'neck2' }, jaw: { at: [0, 1.074, .135], parent: 'head' },
    'lid.L': { at: EYE, parent: 'head', mirror: true },
    'tibia.L': { at: [.074, .56, .0], parent: 'hips', mirror: true }, 'tarsus.L': { at: [.074, .295, .0], parent: 'tibia.L', mirror: true }, 'foot.L': { at: [.074, .02, .0], parent: 'tarsus.L', mirror: true }, 'toes.L': { at: [.074, .014, .012], parent: 'foot.L', mirror: true },
  });
  group.add(rig.root);
  const h = 'hips', ax = (f, n, x = 0) => V(x, 0, 0).add(BC).addScaledVector(FW, f).addScaledVector(UPN, n).toArray();

  // --- body: coarse, it only has to carry the feathers
  const bodyG = sculpt([
    ell(ax(0, 0), [.132, .138, .225], { rot: [-.70, 0, 0], color: SL.body, bone: h, k: .06 }),
    ell(ax(.10, -.045), [.118, .115, .15], { rot: [-.70, 0, 0], color: SL.body, bone: h, k: .07 }),
    cone(ax(-.12, .0), .085, ax(-.30, .02), .035, { color: SL.belly, bone: h, k: .06 }),
    cone([0, .84, .065], .098, [0, .96, .105], .073, { color: SL.body, bone: 'neck1', k: .07 }),
    cone([0, .95, .105], .073, [0, 1.07, .088], .057, { color: SL.body, bone: 'neck2', k: .05 }),
    mirror([cone([.072, .60, -.0], .064, [.074, .46, -.0], .042, { color: SL.belly, bone: 'tibia.L', k: .05 }), cone([.074, .46, .0], .042, [.074, .345, .0], .017, { color: SL.belly, bone: 'tibia.L', k: .02 })]),
  ], { cell: [.029, .021, .0175][lv], rig, spread: .03, paint: (c, x, y, z, nx, ny, nz) => { if (z > .02 && nz > 0) c.lerp(C(SL.belly), .35 * smooth(.9, .6, y)); } });

  // --- head: finer. Heavy brow, deep cheeks round the gape, thick throat
  const hd = 'head', hc = SL.head;
  const headG = sculpt([
    ell([0, 1.112, .088], [.060, .052, .074], { color: hc, bone: hd, k: .03 }),
    ell([0, 1.120, .150], [.044, .030, .040], { color: hc, bone: hd, k: .03 }),
    mirror([
      cone([.022, 1.1310, .184], .0080, [.050, 1.1355, .160], .0112, { color: '#495868', bone: hd, k: .022 }),       // brow
      cone([.050, 1.1355, .160], .0112, [.056, 1.130, .125], .012, { color: hc, bone: hd, k: .02 }),
      ell([.044, 1.084, .150], [.0165, .016, .034], { color: '#6b7078', bone: hd, k: .018 }),     // cheek behind the gape
      ell([.036, 1.052, .118], [.024, .030, .048], { color: hc, bone: hd, k: .03 }),
      ball([EYE[0] + GZ.x * .010, EYE[1] + GZ.y * .010, EYE[2] + GZ.z * .010], .0128, { sub: true, k: .006 }),
    ]),
    ell([0, 1.035, .125], [.042, .032, .058], { color: '#77818b', bone: 'jaw', k: .03 }),         // pouch
    cone([0, 1.09, .075], .054, [0, 1.00, .095], .062, { color: hc, bone: 'neck2', k: .04 }),
  ], { cell: [.0094, .0071, .0059][lv], rig, spread: .012 });

  // --- legs and feet
  const lc = '#3a3e42', legParts = [], bone = (g, b) => legParts.push(toBone(g, rig, b)), sd8 = [5, 6, 9][lv];
  for (const [sg, sf] of [[1, '.L'], [-1, '.R']]) { const X = .074 * sg, scute = (u, a) => 1 + .035 * Math.sin(u * 150) * smooth(.2, .9, Math.cos(a));
    bone(tube([[X, .39, 0, .021], [X, .345, 0, .0135], [X, .312, 0, .0125], [X, .296, -.001, .0165], [X, .28, -.001, .0135]], sd8, lc, 2), 'tibia' + sf);
    bone(tube([[X, .312, 0, .0118], [X, .297, -.001, .0168], [X, .272, 0, .0125], [X, .16, 0, .0100], [X, .05, 0, .0108], [X, .022, .002, .0150], [X, .008, .004, .009]], sd8, lc, lv ? 6 : 3, lv > 1 ? scute : null), 'tarsus' + sf);
    const toe = (a, len, b, z0) => { const s = Math.sin(a) * sg, k = Math.cos(a), p = (d, y, r) => [X + s * d, y, z0 + k * d, r]; // knuckled toes with a long claw, no webbing
      bone(tube([p(-.004, .014, .008), p(.012, .015, .0105), p(len * .34, .0105, .0072), p(len * .40, .0115, .0095), p(len * .46, .0100, .0070), p(len * .70, .0085, .0060), p(len * .75, .0095, .0080), p(len * .80, .0085, .0058), p(len * .98, .0080, .0056)], sd8, lc, 2), b + sf);
      bone(tube([p(len * .95, .0095, .0052), p(len + .012, .0085, .0036), p(len + .027, .002, .0006)], 6, '#15120f', 2), b + sf); };
    [[-.30, .125], [.03, .160], [.36, .135]].forEach(([a, l]) => toe(a, l, 'toes', .006)); toe(Math.PI - .25, .078, 'foot', -.004); }
  const legG = mergeGeometries(legParts);
  // --- feathers growing from the sculpted skin
  const quillN = [1.75, 1.3, 1][lv], F = [];
  F.push(...plumage(bodyG, 3, (x, y, z, nx, ny, nz, r) => {
    const f = V(x, y, z).sub(BC), a = f.dot(FW), n = f.dot(UPN), side = Math.abs(x);
    if (y < .53 && side > .03 && z > -.10) return y < .36 ? null : { gap: .021 * quillN, len: .055, wid: .03, flow: [0, -1, -.15], lift: .10, edge: '#b9c1c6', fringe: .4, seg: 3, curl: .004 }; // trousers
    if (y > .86 && z > -.06 || y > .93) { const fr = nz > .1; // neck: lanceolate, longest at the front of the breast
      return { gap: .0205 * quillN, len: fr ? .105 : .07, wid: fr ? .031 : .036, shape: 'lance', flow: [x * 1.2, -1, fr ? .22 : -.5], lift: .10, curl: .010, edge: '#a4b4c5', fringe: .4, seg: 4, color: fr ? '#687c93' : '#5a6c80' }; }
    if (nz > .05 && n < .06) { const br = smooth(.62, .8, y); return { gap: .023 * quillN, len: lerp(.07, .125, br), wid: lerp(.040, .034, br), shape: br > .5 ? 'lance' : 'covert', flow: [x * .9, -1, -.12], lift: .09, curl: .010, edge: '#b0bfcd', fringe: .42, seg: 4, color: br > .5 ? '#6a7e95' : '#7e8d9e' }; } // breast and belly
    if (n > .02 && (side > .045 && a < .06)) return { gap: .028 * quillN, len: .085, wid: .046, high: .001, flow: [x * .5, -.644, -.765], lift: .05, edge: SL.back, fringe: .2, seg: 3, color: SL.back }; // flanks, hidden while the wing is shut
    if (n > .02) return { gap: .026 * quillN, len: .10, wid: .05, flow: [x * .5, -.644, -.765], lift: .08, curl: .008, edge: SL.edge, fringe: .75, seg: 4, color: SL.back }; // mantle
    return { gap: .030 * quillN, len: .08, wid: .045, high: .002, flow: [0, -.8, -.6], lift: .06, edge: '#b0bfcd', fringe: .5, seg: 3, color: '#7888a0' };
  }));
  inset(bodyG, (x, y) => y < .56 && Math.abs(x) > .03 ? .004 : .013);
  const bid = b => ({ si: [rig.index(b), 0, 0, 0], sw: [1, 0, 0, 0] });
  // scapulars: long feathers draped from the back over the root of the wing
  for (const s of [1, -1]) for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { const k = i / 5, p = foldAt(.05 + r * .085 + k * .03, -1.12 + k * .52, .017 - r * .002, .1, .05); const m = v => [v[0] * s, v[1], v[2]];
    F.push({ at: m(p.at), dir: m(p.dir), up: m(p.up), len: .105 + r * .02, wid: .052, seg: 4, curl: .012, color: C(SL.back).clone().multiplyScalar(.9 + R() * .2), edge: SL.edge, fringe: .8, ...bid(h) }); }
  // tail
  for (let i = 0; i < 12; i++) { const k = (i - 5.5) / 5.5; F.push({ at: ax(-.27, .035 - Math.abs(k) * .012, k * .028), dir: [k * .20, -.60, -.80], up: [k * .3, .8, -.6], len: .20 - Math.abs(k) * .015, wid: .055, shape: 'flight', seg: 5, color: '#39424c', edge: '#7b8791', fringe: .5, ...bid('tail') }); }
  // head: tiny close feathers, then the loose crest at the back
  if (lv) F.push(...plumage(headG, 5, (x, y, z, nx, ny, nz) => { const ex = Math.hypot(Math.abs(x) - EYE[0], y - EYE[1], z - EYE[2]); if (ex < .0185 || (z > .186 && y < 1.125) || (z > .150 && y < 1.100)) return null;
    if (y < 1.078) return { gap: lv > 1 ? .0135 : .017, high: .004, len: .05, wid: .022, shape: 'lance', flow: [x, -1, -.35], lift: .08, edge: '#9dadbd', fringe: .4, seg: 3, color: '#5a6b80' };
    return { gap: lv > 1 ? .0098 : .013, high: .0025, len: z > .12 ? .015 : .024, wid: .0125, shape: 'lance', flow: [x * .5, y > 1.09 ? .12 : -.7, -1], lift: .10, edge: '#8d99a4', fringe: .4, seg: 2, off: -.001 }; }));
  for (let i = 0; i < 26; i++) { const a = (R() - .5) * 2, b = R(); F.push({ at: [a * .020, 1.150 - b * .030, .036 - b * .018 - Math.abs(a) * .004], dir: [a * .22, .20 - b * .75, -1], up: [a * .2, 1, .3], len: .045 + R() * .030, wid: .017, shape: 'lance', seg: 4, curl: -.012 + R() * .016, cup: .4, color: C('#4d5d70').multiplyScalar(.85 + R() * .3), edge: '#8496a8', fringe: .35, ...bid(hd) }); }

  // --- horn: bill, claws are in the legs; eyelids
  const bg = billGeo(), lid = s => { const g = new THREE.SphereGeometry(.0150, 14, 7, 0, Math.PI * 2, 0, Math.PI * .5); g.translate(s * EYE[0], EYE[1], EYE[2]); g.deleteAttribute('uv'); return toBone(tint(g, '#7f8a92'), rig, s > 0 ? 'lid.L' : 'lid.R'); };
  const ring = s => { const g = new THREE.TorusGeometry(.0112, .0019, 6, 24).rotateX(-.04).rotateY(s * GAZE); g.translate(s * (EYE[0] + GZ.x * .0094), EYE[1] + GZ.y * .0094, EYE[2] + GZ.z * .0094); g.deleteAttribute('uv'); return toBone(tint(g, '#3d454d'), rig, hd); };
  const skin = hide({ detail: 'smooth', scale: .02, bump: 0, vary: .3, roughness: .9 });
  const soft = skinned(mergeGeometries([bodyG, headG, ring(1), ring(-1)]), rig, skin), legs = skinned(legG, rig, hide({ detail: 'scales', scale: .007, bump: .12, vary: .55, roughness: .6 }));
  const plum = skinned(vanes(F), rig, featherMat()), horn = skinned(mergeGeometries([toBone(bg.upper, rig, hd), toBone(bg.lower, rig, 'jaw')]), rig, billMat());
  const lids = skinned(mergeGeometries([lid(1), lid(-1)]), rig, hide({ detail: 'smooth', roughness: .5, vary: 0 })); lids.castShadow = false; lids.visible = false;
  plum.castShadow = false; // the body just under them throws the shadow, so the feathers do not speckle each other
  group.add(soft, legs, plum, horn, lids);
  const wl = wingList(R), wings = makeWings(wl, { rest: V(0, .66, -.03), S: ax(.13, .06, .10), wrist: .64, back: FW.clone().negate().toArray(), up: UPN.toArray() }); rig.b.hips.add(wings);
  const eyes = [1, -1].map(s => { const e = eye(.0145, { iris: '#bdb98f', pupilSize: .37, rim: '#1a1814' }); e.position.set(s * EYE[0], EYE[1], EYE[2]).sub(V(0, 1.075, .095)); e.rotation.set(-.04, s * GAZE, 0, 'YXZ'); rig.b.head.add(e); return e; });

  rig.b.head.scale.setScalar(1.12);
  const prize = catchMesh(); prize.visible = false; rig.b.head.add(prize);
  const drops = makeDrops(lv ? 110 : 40); group.add(drops);
  const feet = makeFeet(rig, group, { half: .082 }); feet.reset();
  return animate({ group, rig, wings, lids, eyes, prize, drops, feet });
}

// a marbled lungfish across the bill with a mop of water weed
function catchMesh() {
  const R = rng(9), parts = [], fish = tube([[-.21, -.012, -.01, .001], [-.15, -.012, .004, .010], [-.07, -.004, .012, .0185], [0, 0, .002, .0205], [.07, -.004, -.008, .0195], [.115, -.010, -.004, .0165], [.145, -.013, 0, .0125], [.158, -.014, 0, .004]], 10, '#4a4030', 4);
  const p = fish.attributes.position, c = fish.attributes.color, a = C('#3f3726'), b = C('#a08c62'), k = C('#000'); for (let i = 0; i < p.count; i++) { k.copy(a).lerp(b, smooth(.006, -.022, p.getY(i)) * .8).multiplyScalar(.6 + .8 * R() ** 2); c.setXYZ(i, k.r, k.g, k.b); } parts.push(fish);
  for (const s of [1, -1]) parts.push(tube([[.09, -.012, s * .012, .003], [.07, -.035, s * .03, .002], [.04, -.065, s * .036, .0006]], 5, '#4a4030', 3));
  for (let i = 0; i < 11; i++) { const x = (R() - .5) * .17, z = (R() - .5) * .05, l = .07 + R() ** 2 * .24, w = .0025 + R() * .005, sw = (R() - .5) * .10, col = ['#4c6a22', '#38521c', '#6d7f34', '#59502a'][i % 4];
    parts.push(loft(7, 1, (u, v) => [x + (v - .5) * w * 2 * (1 - u * .7) + sw * u * u, .012 - u * l + .018 * Math.sin(u * 3), z + Math.sin(u * 4 + i) * .012], col)); }
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .22, clearcoat: .8, clearcoatRoughness: .12, side: THREE.DoubleSide }), u = m.userData.u = { uTime: U.uTime, uWrig: { value: 1 } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWrig;').replace('#include <begin_vertex>', `#include <begin_vertex>
{float e=smoothstep(.02,.20,abs(position.x));transformed.z+=sin(position.x*22.-uTime*11.)*.05*e*uWrig;transformed.y+=(sin(position.x*13.+uTime*8.)*.03-.02)*e*uWrig;float h=smoothstep(-.02,-.25,position.y);transformed.x+=sin(uTime*2.3+position.y*14.)*.018*h;}`); };
  m.customProgramCacheKey = () => 'lungfish';
  const g = new THREE.Mesh(mergeGeometries(parts), m); g.castShadow = true; g.frustumCulled = false; return g;
}

const STRIKE = timeline([
  [0, { n: -.3, hp: .1 }],
  [1.3, { pitch: .26, np: .30, hp: .78, n: .5, z: .02, y: -.03 }],                                    // leans over the water
  [2.5, { pitch: .34, np: .38, hp: .92, n: .7, z: .03, y: -.04, hr: .10 }],
  [2.78, { pitch: .18, np: .10, hp: .72, n: -.2, y: -.09, open: .18, a1: .2 }],                       // coils
  [3.02, { pitch: .80, np: .70, hp: 1.15, z: .20, y: -.17, jaw: .62, n: .6, open: .80, a1: .95, a2: -.1, tail: -.3 }], // falls
  [3.18, { pitch: 1.12, np: .95, hp: 1.42, z: .27, y: -.33, jaw: .70, n: .9, open: .86, a1: .55, a2: .1, tail: -.4 }],
  [3.7, { pitch: 1.16, np: 1.0, hp: 1.50, z: .28, y: -.35, jaw: .08, n: .6, open: .80, a1: .30, a2: -.3, tail: -.2 }],
  [4.6, { pitch: 1.05, np: .90, hp: 1.42, z: .26, y: -.31, jaw: .20, n: .5, open: .74, a1: .42, a2: -.3 }],
  [5.4, { pitch: .42, np: .30, hp: .62, z: .10, y: -.08, jaw: .20, n: .3, open: .62, a1: .45, a2: -.2, tw: -.25 }],    // heaves up
  [6.3, { hp: .12, n: .3, jaw: .19, open: .10, a1: .1, tw: -.1 }],
  [6.8, { hp: .12, n: .25, jaw: .19 }],
  [10.6, { hp: .16, n: .15, jaw: .19 }],                                                              // holds it
  [11.0, { hp: -.50, n: .7, np: -.15, jaw: .46 }],                                                    // two gulps
  [11.3, { hp: -.38, n: .7, np: -.10, jaw: .16 }],
  [11.65, { hp: -.55, n: .8, np: -.15, jaw: .48 }],
  [12.0, { hp: -.40, n: .8, np: -.10, jaw: .02 }],
  [13.2, { hp: .06, n: -.1 }],
]);
const CLATTER = timeline([
  [0, {}], [.9, { n: .9, hp: -.35, np: -.1 }], [1.7, { pitch: .32, np: .55, hp: 1.05, n: .3, y: -.03, tail: .2 }], [2.9, { pitch: .36, np: .60, hp: 1.10, n: .3, y: -.03, tail: .2 }],
  [3.7, { n: .7, hp: -.15 }], [4.5, { pitch: .30, np: .5, hp: 1.0, n: .3, y: -.03, tail: .2 }], [5.5, { pitch: .30, np: .5, hp: 1.0, n: .3, y: -.03 }], [6.8, { n: -.1, hp: .08 }],
]);
const RATE = { x: 6, y: 9, z: 9, pitch: 9, roll: 4, n: 2.2, np: 9, yaw: 9, hp: 9, hr: 3, jaw: 22, open: 9, a1: 22, a2: 22, tw: 8, tail: 6 }, HEAD0 = V(0, 1.075, .095);

function animate({ group, rig, wings, lids, eyes, prize, drops, feet }) {
  const b = rig.b, P = {}, Q = {}, rnd = rng(4242), blink = blinks(7, .42), trail = V(), tip = V(), wp = { open: 0, a1: 0, a2: 0, tw: 0 };
  for (const c in RATE) P[c] = Q[c] = 0;
  let act = 'idle', at = 0, nextGaze = 3, gaze = { yaw: 0, hp: .1, n: -.3, hr: 0 }, stage = 0, drip = 0, fly = 0, phase = 0;
  const M = { group, rig, feet, eyes, look: { yaw: 0, pitch: 0 }, vel: { x: 0, z: 0 }, special: false, flying: false, flare: 0, glide: 0, water: 0, onSplash: null, onClatter: null,
    get action() { return act; }, get time() { return at; },
    setAction(a) { if (a === act && a !== 'special') return; act = a; at = 0; stage = 0; if (a === 'idle') nextGaze = 0; },
    tip: out => out.set(0, 1.03, .37).sub(HEAD0).applyMatrix4(b.head.matrixWorld),
    update(dt, t) {
      at += dt; for (const c in Q) Q[c] = 0; let quick = 1, headRate = .9, chatter = 0; M.special = false;
      const br = Math.sin(t * 1.5) * .5 + .5;
      if (act === 'idle' || act === 'walk') { // a statue. Now and then the head turns, very slowly, or tilts to put one eye on the water
        if (at > nextGaze) { nextGaze = at + 5 + rnd() * 11; const k = rnd(); gaze = k < .35 ? { yaw: 0, hp: .26, n: -.8, hr: 0 } : k < .6 ? { yaw: (rnd() - .5) * 1.5, hp: .10, n: -.3, hr: 0 } : k < .85 ? { yaw: (rnd() - .5) * .8, hp: .55, n: .1, hr: (rnd() - .5) * .5 } : { yaw: (rnd() - .5) * 2.0, hp: .0, n: .6, hr: 0 }; }
        Q.yaw = gaze.yaw; Q.hp = gaze.hp; Q.n = gaze.n; Q.hr = gaze.hr;
        if (act === 'walk') { Q.yaw *= .3; Q.hp = .5; Q.n = .5; Q.np = .22; Q.pitch = .14; Q.hr *= .3; }
      } else if (act === 'stare') { Q.yaw = clamp(M.look.yaw, -1.75, 1.75); Q.hp = M.look.pitch + .02; Q.n = .15 + .5 * smooth(6, 0, at); headRate = 1.15; Q.hr = Math.sin(at * .35) > .75 ? .16 : 0; }
      else if (act === 'special') { STRIKE(at, Q); quick = 2; headRate = at < 2.4 ? 1.6 : 16; M.special = at > 2.7 && at < 11.6;
        const thr = smooth(3.2, 3.5, at) * smooth(5.0, 4.5, at); Q.yaw += thr * Math.sin(at * 13) * .16; Q.roll += thr * Math.sin(at * 7) * .09; Q.a1 += thr * Math.sin(at * 9) * .22; Q.hr += smooth(5.8, 6, at) * smooth(6.9, 6.6, at) * Math.sin(at * 26) * .35;
        const chew = smooth(7.2, 7.4, at) * smooth(10.4, 10, at); Q.jaw += chew * Math.max(0, Math.sin(at * 3.1)) ** 6 * .12; Q.yaw += clamp(M.look.yaw, -1.4, 1.4) * .6 * smooth(7, 9, at) * smooth(10.6, 10, at); Q.hr += chew * Math.sin(at * .9) * .08;
        if (!stage && at > 3.10) { stage = 1; M.tip(tip); M.onSplash?.(tip, 1); group.worldToLocal(tip); drops.burst(tip.x, M.water, tip.z, 90, 1.15, 1.5); }
        if (stage && at < 4.7 && (drip -= dt) < 0) { drip = .16; M.tip(tip); M.onSplash?.(tip, .3); group.worldToLocal(tip); drops.burst(tip.x, M.water, tip.z, 9, .75, 1.6); }
        if (at > 5 && at < 9 && (drip -= dt) < 0) { drip = .10 + (at - 5) * .10; M.tip(tip); group.worldToLocal(tip); drops.burst(tip.x + (rnd() - .5) * .1, tip.y - .1, tip.z - .05, 1, -.02, .4); }
        if (at > 13.6) M.setAction('idle');
      } else if (act === 'clatter') { CLATTER(at, Q); quick = 1.4; headRate = 5; chatter = smooth(1.3, 1.6, at) * smooth(3.1, 2.8, at) + smooth(4.2, 4.5, at) * smooth(5.6, 5.3, at); Q.yaw = clamp(M.look.yaw, -1.2, 1.2) * .8 + chatter * Math.sin(at * 2.6) * .22;
        if (at > 1.35 && stage === 0) { stage = 1; M.onClatter?.(); }
        if (at > 7) M.setAction('idle'); }
      // flight is blended over everything else: spine level, neck tucked in, deep heavy beats
      fly = damp(fly, M.flying ? 1 : 0, M.flying ? 5 : 3.5, dt); if (fly < .002) fly = 0;
      if (fly) { phase += dt * 13; const w = Math.sin(phase), gl = M.glide, fl = M.flare, to = (c, v) => { Q[c] = lerp(Q[c], v, fly); }; quick = 2; headRate = 6;
        to('pitch', .72 - fl * .7); to('np', -.25); to('n', -.9); to('hp', .06); to('yaw', 0); to('a1', lerp(.22 + w * .62, .12, gl)); to('a2', lerp(Math.cos(phase) * .42 - .22, -.06, gl)); to('tw', Math.cos(phase) * .22 - fl * .3); to('tail', -.2 - fl * .5); to('y', -w * .035 * (1 - gl)); Q.open = Math.max(Q.open, smooth(.1, .7, fly)); }
      const slow = act === 'idle' && !fly ? .28 : quick;
      for (const c in P) P[c] = damp(P[c], Q[c], c === 'yaw' || c === 'hp' || c === 'hr' ? headRate : RATE[c] * slow, dt);
      // body and neck
      const sp = clamp((feet.spread - .16) * .22, 0, .06) * (1 - fly), h = b.hips, hd = b.head, n1 = b.neck1, n2 = b.neck2, r = rig.rest, ny = P.yaw;
      h.position.set(P.x + feet.sway * .020, .642 + P.y - sp + br * .0016, -.03 + P.z); h.rotation.set(P.pitch + br * .006, 0, P.roll - feet.sway * .03);
      n1.rotation.set(P.np * .5, ny * .16, 0); n2.position.set(0, r.neck2.y + P.n * .026, r.neck2.z - P.n * .006); n2.rotation.set(P.np * .5, ny * .30, 0);
      hd.position.set(0, r.head.y + P.n * .040, r.head.z - P.n * .008 + Math.max(0, -P.n) * .012); hd.rotation.set(P.hp - P.pitch - P.np, ny * .54, P.hr + Math.sin(t * .4) * .012, 'YXZ');
      b.jaw.rotation.x = P.jaw * .9 + chatter * .20 * Math.max(0, Math.sin(t * 52)); b.tail.rotation.x = P.tail + Math.sin(t * .8) * .01;
      wp.open = P.open < .004 ? 0 : P.open; wp.a1 = P.a1; wp.a2 = P.a2; wp.tw = P.tw; wings.pose(wp, wp);
      trail.set(0, h.position.y - .02, -.62); feet.update(dt, { vx: M.vel.x, vz: M.vel.z, dur: 1.15, stride: .34, lift: .11, fly, trail });
      // the pale third eyelid slides across; shut under water
      const bl = act === 'special' && at > 3 && at < 4.8 ? 1 : blink(t); lids.visible = bl > .02;
      if (lids.visible) { b['lid.L'].rotation.set(-.25 + bl * 1.72, GAZE, 0, 'YXZ'); b['lid.R'].rotation.set(-.25 + bl * 1.72, -GAZE, 0, 'YXZ'); }
      const hold = prize.visible = act === 'special' && at > 3.6 && at < 11.75;
      if (hold) { const sl = smooth(10.8, 11.7, at); prize.position.set(0, -.023, .25 - sl * .13); prize.rotation.y = .12 + sl * 1.2; prize.scale.setScalar(1 - sl * .35); prize.material.userData.u.uWrig.value = lerp(1, .35, smooth(6, 10, at)) * (.55 + .45 * Math.sin(at * 1.7)); }
      drops.step(dt, M.water - .02);
    } };
  return M;
}

// ---------------------------------------------------------------- life in the clearing
export function create({ layout, sites, rng: R, sound, ripple }) {
  const M = buildModel(), g = M.group, H = sites.shoebill, A = sites.shoebillAlt, v = V(), Y = V(0, 1, 0), m4 = new THREE.Matrix4();
  M.feet.ground = layout.height;
  const spots = [[H.x, H.z], [A.x, A.z], [-51, -192]].map(([x, z]) => V(x, layout.height(x, z), z)); // the pool's edge, the alternative, and one further back
  const faceWater = p => Math.atan2(-38 - p.x, -168 - p.z);
  g.position.copy(spots[0]); g.rotation.y = faceWater(g.position); M.feet.reset();
  let here = 0, yawT = g.rotation.y, away = 0, next = 16 + R() * 12, calm = 0, greeted = -60, alarm = 0, stareT = 0, stareNext = 6, walk = null, flight = null, stood = 0;
  const cue = { t: 9, x: 0, z: 0, n: 3 }; // rings where a fish comes up for air, just before the strike
  M.onSplash = (p, s) => { ripple?.(p.x, p.z, .25 + s * .5, s); if (s > .5) sound('splash', p, 1); };
  M.onClatter = () => sound('shoebill', g.position, 1); M.feet.onStep = p => { if (p.y < 0) ripple?.(p.x, p.z, .16, .18); };
  const pts = [...Array(7)].map(() => V()), REST = [[0, 1.10, .10, 'head'], [0, 1.05, .36, 'head'], [0, .92, .10, 'neck1'], [0, .76, .10, 'hips'], [0, .62, -.08, 'hips'], [0, .48, -.30, 'hips'], [.07, .30, 0, 'tarsus.L']];
  const stopWalk = () => { walk = null; M.vel.x = M.vel.z = 0; yawT = g.rotation.y; if (M.action === 'walk') M.setAction('idle'); };
  function takeOff(home) { stopWalk(); const to = home ? 0 : here === 0 ? 1 + (R() * 2 | 0) : 3 - here; flight = { a: g.position.clone(), b: spots[to], to, k: 0, wait: .45 }; flight.len = flight.a.distanceTo(flight.b); flight.T = 1.6 + flight.len / 5.5; M.setAction('stare'); if (!home) window.game?.fled?.('The shoebill'); }
  function flyOn(dt) { const f = flight, dir = Math.atan2(f.b.x - f.a.x, f.b.z - f.a.z), turn = angleDelta(g.rotation.y, dir); g.rotation.y += clamp(turn, -2.4 * dt, 2.4 * dt);
    if (f.wait > 0) { f.wait -= dt; if (f.wait <= 0) { M.flying = true; ripple?.(f.a.x, f.a.z, .5, .6); sound('wings', g.position, 1); } return; }
    const k = f.k = Math.min(1, f.k + dt / f.T), e = k < .5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2; g.position.lerpVectors(f.a, f.b, e); g.position.y += Math.sin(Math.PI * k) ** .8 * Math.min(4.2, 1.2 + f.len * .22);
    M.flare = smooth(.70, .92, k); M.glide = smooth(.5, .6, k) * smooth(.80, .72, k); if (k > .95) M.flying = false;
    if (k >= 1) { flight = null; here = f.to; M.flare = M.glide = 0; alarm = Math.min(alarm, .3); M.feet.reset(); yawT = faceWater(g.position); stareT = 8; stood = 0; next = Math.max(next, 18); ripple?.(f.b.x, f.b.z, .5, .5); } }
  function startWalk() { stood = 0; const s = spots[here]; for (let i = 0; i < 12; i++) { const q = R() * 6.283, r = .7 + R() * 1.3, x = s.x + Math.cos(q) * r, z = s.z + Math.sin(q) * r, h = layout.height(x, z); if (layout.shore(x, z) > .4 && h > -.16 && h < .12) { walk = { x, z }; M.setAction('walk'); return; } } }
  function stalk(dt) { const dx = walk.x - g.position.x, dz = walk.z - g.position.z; if (Math.hypot(dx, dz) < .06) { stopWalk(); yawT = faceWater(g.position) + (R() - .5) * .8; return; }
    const e = angleDelta(g.rotation.y, Math.atan2(dx, dz)), s = Math.abs(e) > .6 ? 0 : .13; g.rotation.y += clamp(e, -.45 * dt, .45 * dt); M.vel.x = damp(M.vel.x, Math.sin(g.rotation.y) * s, 3, dt); M.vel.z = damp(M.vel.z, Math.cos(g.rotation.y) * s, 3, dt); g.position.x += M.vel.x * dt; g.position.z += M.vel.z * dt; }

  const a = { group: g, M, visible: 1, size: 1.25, special: false,
    points() { REST.forEach((r, i) => pts[i].set(r[0], r[1], r[2]).applyMatrix4(m4.multiplyMatrices(M.rig.b[r[3]].matrixWorld, M.rig.skeleton.boneInverses[M.rig.index(r[3])]))); return pts; },
    facing: o => o.set(0, 0, 1).transformDirection(M.rig.b.head.matrixWorld),
    update(dt, t, env) {
      const pl = env.player, dx = pl.pos.x - g.position.x, dz = pl.pos.z - g.position.z, D = Math.hypot(dx, dz), noise = pl.noise || 0;
      M.water = -g.position.y; M.look.yaw = angleDelta(g.rotation.y, Math.atan2(dx, dz)); M.look.pitch = clamp(Math.atan2(g.position.y - .05, D), -.3, .3);
      const busy = M.action === 'special' || M.action === 'clatter';
      // nerves: noise counts for more the closer it is, and quiet water calms the bird again
      alarm = clamp(alarm + ((noise > .38 ? (noise - .3) * smooth(32, 7, D) * .75 : 0) + (D < 4.5 ? .35 : 0) - (noise < .25 ? .10 : .03)) * dt, 0, 1.2);
      calm = D < 30 && noise < .22 ? calm + dt : Math.max(0, calm - dt * 2);
      if (flight) flyOn(dt);
      else {
        if (here !== 0) { away += dt; if (away > 55 && alarm < .1 && !busy) { away = 0; takeOff(true); } } else away = 0;
        if (alarm > 1 && (!busy || M.time < 2)) { alarm = .3; takeOff(false); }
        next -= D < 60 ? dt : dt * .3; stareNext -= dt;
        if (!busy && !flight) {
          if (alarm > .3 && M.action !== 'stare') { stopWalk(); M.setAction('stare'); stareT = 5; }
          if (M.action === 'stare') { stareT -= dt; if (alarm > .3) stareT = Math.max(stareT, 2); if (stareT < 0) { M.setAction('idle'); stareNext = 14 + R() * 16; } }
          else if (M.action === 'idle') { stood += dt;
            if (next < 0 && alarm < .2) { M.setAction('special'); next = 27 + R() * 19; v.set(0, 0, .85).applyAxisAngle(Y, g.rotation.y).add(g.position); cue.x = v.x; cue.z = v.z; cue.t = .2; cue.n = 0; }
            else if (calm > 14 && t - greeted > 75) { greeted = t; M.setAction('clatter'); }
            else if (stareNext < 0 && D < 45) { M.setAction('stare'); stareT = 6 + R() * 7; }
            else if (stood > 17 && next > 9) startWalk(); }
        }
        if (cue.n < 3 && (cue.t -= dt) < 0) { cue.n++; cue.t = .8; ripple?.(cue.x + (R() - .5) * .2, cue.z + (R() - .5) * .2, .2, .2 + cue.n * .07); }
        if (walk) stalk(dt); else if (!flight) { const e = angleDelta(g.rotation.y, yawT); if (Math.abs(e) > .01) g.rotation.y += clamp(e, -.25 * dt, .25 * dt); }
        if (!flight) g.position.y = damp(g.position.y, layout.height(g.position.x, g.position.z), 3, dt);
      }
      M.update(dt, t); a.special = M.special; for (const e of M.eyes) e.visible = !(a.dist > 70);
    } };
  return [a];
}
