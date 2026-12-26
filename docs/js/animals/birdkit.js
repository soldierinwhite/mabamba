// Shared by the eagle, jacana, kingfisher and gonolek.
// A bird is drawn as side-view outlines (Loft), dressed row by row with real overlapping vanes that follow the skin (coat),
// and given wings whose every feather knows two places: folded on the flank and spread in flight (one morph target).
// The whole bird is two draw calls: plumage, and "horn" (bill, legs, claws, eyes).
import * as THREE from 'three';
import { U, quality, clamp, lerp, smooth, damp, NOISE_GLSL, rng } from '../shared.js';
import { makeRig, legIK } from './kit.js';

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const C = c => c instanceof THREE.Color ? c : new THREE.Color(c);
export const mixc = (a, b, t) => C(a).clone().lerp(C(b), clamp(t));
const cr = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); // Catmull-Rom

// ---------- surfaces ----------  at(q, phi, out): q runs along in station units, phi 0 = dorsal, PI = ventral, positive on the bird's left
class Surface {
  // a table of the surface, so thousands of feathers can look it up instead of re-deriving it
  bake() { if (this.tab) return this; const nq = this.nq = Math.ceil(this.n * 9), na = this.na = 48, T = new Float32Array((nq + 1) * na * 11), o = { p: V(), n: V(), t: V() }; let k = 0;
    for (let j = 0; j <= nq; j++) for (let i = 0; i < na; i++) { this.frame(j / nq * this.n, i / na * 2 * PI, o); T[k++] = o.p.x; T[k++] = o.p.y; T[k++] = o.p.z; T[k++] = o.n.x; T[k++] = o.n.y; T[k++] = o.n.z; T[k++] = o.t.x; T[k++] = o.t.y; T[k++] = o.t.z; T[k++] = o.dq; T[k++] = o.dp; }
    this.tab = T; return this; }
  look(q, phi, o) { const T = this.tab, na = this.na; const fq = clamp(q / this.n, 0, 1) * this.nq, j = Math.min(this.nq - 1, fq | 0), v = fq - j; let fa = phi / (2 * PI); fa = (fa - Math.floor(fa)) * na; const i = Math.min(na - 1, fa | 0), u = fa - i, i2 = (i + 1) % na;
    const a = (j * na + i) * 11, b = (j * na + i2) * 11, c = a + na * 11, d = b + na * 11, wa = (1 - u) * (1 - v), wb = u * (1 - v), wc = (1 - u) * v, wd = u * v, g = k => T[a + k] * wa + T[b + k] * wb + T[c + k] * wc + T[d + k] * wd;
    o.p.set(g(0), g(1), g(2)); o.n.set(g(3), g(4), g(5)).normalize(); (o.t ||= V()).set(g(6), g(7), g(8)).normalize(); o.dq = g(9); o.dp = g(10); return o; }
  frame(q, phi, o) { if (this.tab) return this.look(q, phi, o); // o: { p, n, dq, dp }  position, outward normal, metres per unit of q and of phi
    const e = .02, m = this.n; const qa = Math.max(0, q - e), qb = Math.min(m, q + e);
    this.at(q, phi, o.p); this.at(qa, phi, A); this.at(qb, phi, B); B.sub(A).divideScalar(qb - qa || 1); o.dq = B.length() || 1e-5;
    this.at(q, phi - .05, A); this.at(q, phi + .05, D); D.sub(A).multiplyScalar(10); o.dp = D.length() || 1e-6;
    o.t = (o.t || V()).copy(B).divideScalar(o.dq);
    this.mid(q, A); E.copy(o.p).sub(A); o.n.crossVectors(B, D); if (o.n.lengthSq() < 1e-18) o.n.copy(E); if (o.n.dot(E) < 0) o.n.negate(); o.n.normalize(); return o;
  }
}
const A = V(), B = V(), D = V(), E = V();
export class Loft extends Surface { // stations [topY, topZ, botY, botZ, halfWidth, widest 0..1 = .5, squareness = 1]
  constructor(st, unit = 1, x = 0) { super(); this.s = st.map(r => [r[0] * unit, r[1] * unit, r[2] * unit, r[3] * unit, r[4] * unit, r[5] ?? .5, r[6] ?? 1]); this.n = st.length - 1; this.x = x; this.g = new Float64Array(7); }
  get(q) { const s = this.s, n = this.n; q = clamp(q, 0, n); const i = Math.min(n - 1, q | 0), t = q - i, a = s[Math.max(0, i - 1)], b = s[i], c = s[i + 1], d = s[Math.min(n, i + 2)]; for (let k = 0; k < 7; k++) this.g[k] = cr(a[k], b[k], c[k], d[k], t); return this.g; }
  at(q, phi, o) { const g = this.get(q), c = Math.cos(phi), s = Math.sin(phi), e = g[6], cc = Math.sign(c) * Math.abs(c) ** e, ss = Math.sign(s) * Math.abs(s) ** e, my = lerp(g[2], g[0], g[5]), mz = lerp(g[3], g[1], g[5]), k = Math.abs(cc);
    return o.set(this.x + Math.max(g[4], 1e-5) * ss, cc > 0 ? my + (g[0] - my) * k : my + (g[2] - my) * k, cc > 0 ? mz + (g[1] - mz) * k : mz + (g[3] - mz) * k); }
  mid(q, o) { const g = this.get(q); return o.set(this.x, lerp(g[2], g[0], g[5]), lerp(g[3], g[1], g[5])); }
}
export class Tube extends Surface { // points [x, y, z, r]; optional ref = side axis
  constructor(pts, unit = 1, ref = [1, 0, 0]) { super(); this.s = pts.map(p => p.map(v => v * unit)); this.n = pts.length - 1; this.ref = V(...ref); this.c = V(); this.T = V(); this.X = V(); this.Y = V(); }
  get(q) { const s = this.s, n = this.n; q = clamp(q, 0, n); const i = Math.min(n - 1, q | 0), t = q - i, a = s[Math.max(0, i - 1)], b = s[i], c = s[i + 1], d = s[Math.min(n, i + 2)], f = k => cr(a[k], b[k], c[k], d[k], t);
    this.c.set(f(0), f(1), f(2)); this.T.set(c[0] - b[0], c[1] - b[1], c[2] - b[2]).normalize(); if (t < .5 && i) { D2.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); this.T.lerp(D2, .5 - t); } else if (t > .5 && i < n - 1) { D2.set(d[0] - c[0], d[1] - c[1], d[2] - c[2]).normalize(); this.T.lerp(D2, t - .5); }
    this.Y.crossVectors(this.ref, this.T).normalize(); this.X.crossVectors(this.T, this.Y).normalize(); return Math.max(1e-5, f(3)); }
  at(q, phi, o) { const r = this.get(q); return o.copy(this.c).addScaledVector(this.X, Math.sin(phi) * r).addScaledVector(this.Y, -Math.cos(phi) * r); }
  mid(q, o) { this.get(q); return o.copy(this.c); }
}
const D2 = V();
export const span = list => q => { // bone weights along a surface: [[q, bone], ...] ascending
  let i = 0; while (i < list.length - 1 && list[i + 1][0] <= q) i++;
  if (i === list.length - 1 || q <= list[0][0]) return [list[q <= list[0][0] ? 0 : i][1], 1]; const t = smooth(list[i][0], list[i + 1][0], q); return [list[i][1], 1 - t, list[i + 1][1], t]; };

// ---------- geometry collector ----------
export class Builder {
  constructor(rig, morphs = 0) { this.rig = rig; this.P = []; this.N = []; this.C = []; this.F = []; this.T = []; this.L = []; this.SI = []; this.SW = []; this.I = []; this.late = []; this.M = Array.from({ length: morphs }, () => ({ p: [], n: [] })); }
  get count() { return this.P.length / 3; }
  vert(p, n, c, f, tip, len, w) { // w: ['bone', weight, 'bone2', weight2]
    this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.C.push(c.r, c.g, c.b); this.F.push(f[0], f[1], f[2], f[3]); this.T.push(tip ? tip[0] : 0, tip ? tip[1] : 0, tip ? tip[2] : 0, tip ? tip[3] : 9); this.L.push(len);
    this.SI.push(this.rig.index(w[0]), w[2] ? this.rig.index(w[2]) : 0, 0, 0); this.SW.push(w[1], w[3] || 0, 0, 0); for (const m of this.M) { m.p.push(0, 0, 0); m.n.push(0, 0, 0); } }
  morph(k, i, p, n) { const m = this.M[k], a = i * 3; m.p[a] = p.x - this.P[a]; m.p[a + 1] = p.y - this.P[a + 1]; m.p[a + 2] = p.z - this.P[a + 2]; m.n[a] = n.x - this.N[a]; m.n[a + 1] = n.y - this.N[a + 1]; m.n[a + 2] = n.z - this.N[a + 2]; }
  grid(base, nu, nv, wrap = false) { // nu columns, nv rows; picks the winding that agrees with the normals
    const P = this.P, N = this.N, v = (i, o) => o.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); let vote = 0;
    const cell = (i, j) => [base + j * nu + i, base + j * nu + (i + 1) % nu, base + (j + 1) * nu + i, base + (j + 1) * nu + (i + 1) % nu], cols = wrap ? nu : nu - 1;
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < cols; i += Math.max(1, cols >> 2)) { const [a, b, c] = cell(i, j); v(a, A); v(b, B).sub(A); v(c, D).sub(A); B.cross(D); const l = B.length(); if (l > 1e-14) vote += (B.x * N[a * 3] + B.y * N[a * 3 + 1] + B.z * N[a * 3 + 2]) / l; }
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < cols; i++) { const [a, b, c, d] = cell(i, j); vote > 0 ? this.I.push(a, b, c, b, d, c) : this.I.push(a, c, b, b, c, d); }
  }
  build() {
    this.lite = this.I.length; for (const i of this.late) this.I.push(i); // contour feathers come last, so distant birds can skip them
    const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k));
    A('position', this.P, 3); A('normal', this.N, 3); A('color', this.C, 3); A('aF', this.F, 4); A('aTip', this.T, 4); A('aL', this.L, 1); A('skinWeight', this.SW, 4); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.SI), 4)); g.setIndex(this.I);
    if (this.M.length) { g.morphTargetsRelative = true; for (const k of ['p', 'n']) g.morphAttributes[k === 'p' ? 'position' : 'normal'] = this.M.map(m => new THREE.BufferAttribute(new Float32Array(m[k]), 3)); }
    return g;
  }
}
const f0 = { p: V(), n: V() }, f1 = { p: V(), n: V() }, p0 = V(), n0 = V(), s0 = V();

/* skin(b, surface, { bones(q), color(q,phi,p), nu, nv, mode, rough, q0, q1 })  plain closed skin. mode: 0 matt skin under the feathers; horn meshes use rough + mode (see hornMaterial) */
export function skin(b, S, { bones, color, nu = 16, nv = 24, mode = 0, rough = .8, q0 = 0, q1 = S.n, inset = 0 }) {
  const base = b.count;
  for (let j = 0; j < nv; j++) { const q = lerp(q0, q1, j / (nv - 1)), w = bones(q);
    for (let i = 0; i < nu; i++) { const phi = i / nu * PI * 2; S.frame(q, phi, f0); if (inset) f0.p.addScaledVector(f0.n, -Math.min(inset, f0.dp * .5)); const c = C(color(q, phi > PI ? phi - 2 * PI : phi, f0.p)); b.vert(f0.p, f0.n, c, [rough, q, phi, mode], null, 0, w); } }
  b.grid(base, nu, nv, true);
}

/* patch: a thin sheet of bare skin lying on a surface, e.g. the face of an eagle. phi(q), half(q) */
export function patch(b, S, { q0, q1, phi, half, h = .001, color, bone = 'head', rough = .55, nu = 9, nv = 12, side = 1 }) {
  const base = b.count; for (let j = 0; j < nv; j++) { const q = lerp(q0, q1, j / (nv - 1)), hw = half(q); for (let i = 0; i < nu; i++) { const u = i / (nu - 1) * 2 - 1; S.frame(q, (phi(q) + u * hw) * side, f0); f0.p.addScaledVector(f0.n, h * (1 - u ** 4) - .0008); b.vert(f0.p, f0.n, C(color), [rough, 0, 0, 0], null, 0, [bone, 1]); } } b.grid(base, nu, nv); }
const WID = [.5, .95, 1, .92, .5], profile = v => { const x = clamp(v) * 4, i = Math.min(3, x | 0); return lerp(WID[i], WID[i + 1], x - i); };
/* coat(b, surface, { q0, q1, gap, bones, paint })  shingled contour feathers, laid from q0 to q1 along the surface.
   paint(q, phi, p) => null | { c, tip, tipAt 0..1, len, wid, lift, turn, kind (1 soft contour, 3 iridescent, 4 crisp tips), seg }  metres; q,phi taken at the visible tip end */
export function coat(b, S, { q0 = 0, q1 = S.n, gap, bones, paint, seed = 5, dense = 1, ruffle = .1 }) {
  const R = rng(seed), k = quality.lite ? 2.2 : [1.7, 1.28, 1][quality.level], solid = b.I; S.bake(); b.I = b.late; let q = q0, row = 0;
  while (q < q1) {
    S.frame(q, PI / 2, f0); const gp = (typeof gap === 'function' ? gap(q) : gap) * k, dq = gp / Math.max(f0.dq, 1e-4);
    let circ = 0; for (let i = 0; i < 12; i++) { S.frame(q, i / 12 * 2 * PI, f0); circ += f0.dp; } circ *= 2 * PI / 12;
    const n = Math.max(4, Math.round(circ / (gp * 1.05) * dense));
    for (let i = 0; i < n; i++) {
      const ph = ((i + (row & 1) * .5 + (R() - .5) * .3) / n) * 2 * PI - PI, qr = q + (R() - .5) * dq * .35;
      S.frame(qr, ph, f0); const o = paint(clamp(qr + dq * 1.4, 0, S.n), ph, f0.p); if (!o) continue;
      const len = (o.len ?? gp * 3) * (o.len ? k ** .5 : 1) * (.9 + R() * .2), wid = (o.wid ?? gp * 1.9) * (o.wid ? k : 1), lift = o.lift ?? gp * .22, seg = o.seg ?? (quality.level ? 3 : 2), sd = R(), tw = (R() - .5) * ruffle + (o.turn || 0) * Math.sign(ph), c = C(o.c), br = 1 + (R() - .5) * .14, col = { r: c.r * br, g: c.g * br, b: c.b * br };
      const tp = o.tip ? (t => [t.r * br, t.g * br, t.b * br, o.tipAt ?? .8])(C(o.tip)) : null, base = b.count; let qq = qr; const w = bones(qr);
      for (let j = 0; j <= seg; j++) { const v = j / seg, hw = wid * .5 * profile(v);
        for (let u = -1; u <= 1; u++) {
          S.frame(Math.min(qq, S.n), ph + tw * v, f1); const dp = clamp(u * hw / Math.max(f1.dp, wid * .25), -1.2, 1.2), over = Math.max(0, qq - S.n) * f1.dq; const tx = f1.t.x, ty = f1.t.y, tz = f1.t.z;
          S.frame(Math.min(qq, S.n), ph + tw * v + dp, f1); f1.t.set(tx, ty, tz);
          p0.copy(f1.p).addScaledVector(f1.n, lift * (.15 + v * .85) - u * u * wid * .05 + (o.stand || 0) * v * v * len).addScaledVector(f1.t, over);
          s0.crossVectors(f1.t, f1.n); // across; sign handled by dp
          n0.copy(f1.n).addScaledVector(f1.t, .22 * v - .05).addScaledVector(s0, -u * .22).normalize();
          b.vert(p0, n0, col, [u, v, sd, o.kind ?? 1], tp, len, w);
        }
        qq += len / seg / Math.max(f1.dq, 1e-4);
      }
      b.grid(base, 3, seg + 1);
    }
    q += dq; row++;
  }
  b.I = solid;
}

// one free vane in space; returns positions through cb(i, p, n). profile options: finger = narrowed outer half, lead = leading vane narrowness
function vane(f, cb) {
  const d = f.d, up = f.up, s = s0.crossVectors(up, d).normalize().clone(), seg = f.seg; let i = 0;
  for (let j = 0; j <= seg; j++) { const v = j / seg; let w = f.wid * .5 * (f.flight ? (v < .12 ? .45 + v * 4.6 : v > .84 ? 1 - (v - .84) * 2.6 : 1) : profile(v)); if (f.finger) w *= lerp(1, f.finger, smooth(.38, .62, v));
    for (let u = -1; u <= 1; u++) { const a = u * (u * f.side > 0 ? f.lead ?? 1 : 1);
      p0.copy(f.at).addScaledVector(d, f.len * v).addScaledVector(s, w * a + (f.sweep || 0) * v * v * f.side).addScaledVector(up, -(f.droop || 0) * v * v - u * u * w * .1);
      n0.copy(up).addScaledVector(s, u * .22).addScaledVector(d, (f.droop || 0) / f.len * 2 * v).normalize(); cb(i++, p0, n0, u, v); } }
}

/* wings(b, spec): both wings. spec:
   shoulder [x,y,z]; arm, fore, hand: bone lengths; fold: Loft the closed wing lies on; thick: metres of closed wing thickness
   prim { n, len(i 0..1), wid, finger(i) }, sec { n, len(i), wid }, paint(kind, i, row) => { c, tip, tipAt, kind }  kinds: prim sec tert great med less ugreat umed uless edge
   lay: overrides of where the closed feathers lie, in fractions of the fold loft and phi */
export function wings(b, sp) {
  const F = sp.fold, L = { sec: [.70, .60], secPhi: [.62, 1.62], prim: [.66, 1], primPhi: [1.62, 1.05], great: .47, med: .34, less: [.05, .27], phi: [.62, 1.8], ...sp.lay }, q = quality.level;
  const S = V(...sp.shoulder), El = S.clone().add(V(sp.arm * .92, 0, -sp.arm * .38)), W = El.clone().add(V(sp.fore * .94, 0, sp.fore * .34)), T = W.clone().add(V(sp.hand * .98, 0, -sp.hand * .2)), th = sp.thick;
  // u: 0 shoulder, 1 elbow, 2 wrist, 3 tip
  const bone = (u, o) => u < 1 ? o.lerpVectors(S, El, u) : u < 2 ? o.lerpVectors(El, W, u - 1) : o.lerpVectors(W, T, u - 2);
  const ang = u => u < 2 ? lerp(1.72, 1.42, u / 2) : lerp(1.36, sp.tipAngle ?? .2, ((u - 2)) ** 1.1); // direction of the feathers there, measured from +x towards the tail
  const wt = (u, s) => u < 1.7 ? (u < .8 ? ['wing' + s, 1] : ['wing' + s, 1 - smooth(.8, 1.2, u), 'arm' + s, smooth(.8, 1.2, u)]) : ['arm' + s, 1 - smooth(1.7, 2.1, u), 'hand' + s, smooth(1.7, 2.1, u)];
  F.bake(); const list = [], R = rng(9); let foldLen = 0; for (let i = 0; i < 20; i++) { F.frame((i + .5) / 20 * F.n, 1.2, f0); foldLen += f0.dq * F.n / 20; }
  const lay = { great: (L.great - L.med) * 2.1, med: (L.med - L.less[1]) * 2.3, less: (L.less[1] - L.less[0]) / 5 * 3 }; // closed length of each tier, as a fraction of the closed wing
  const add = (kind, i, row, u, o) => list.push({ kind, i, row, u, ...o });
  const np = sp.prim.n, ns = sp.sec.n, nt = sp.tert ?? 3;
  for (let i = 0; i < np; i++) { const t = i / (np - 1); add('prim', t, 0, 2.05 + t * .9, { len: sp.prim.len(t), wid: sp.prim.wid * (1 - t * .15), finger: sp.prim.finger?.(t), lead: .55, y: -.1 + t * .1, seg: q ? 7 : 4, flight: true, f: [lerp(L.prim[0], L.prim[1], t), lerp(L.primPhi[0], L.primPhi[1], t), .1 + t * .06] }); }
  for (let i = 0; i < ns + nt; i++) { const t = i / (ns + nt - 1); add(i < nt ? 'tert' : 'sec', t, 0, .35 + t * 1.65, { len: sp.sec.len(t), wid: sp.sec.wid * (i < nt ? 1.15 : 1), lead: .75, y: -.05, seg: q ? 5 : 3, flight: true, f: [lerp(L.sec[0], L.sec[1], t), lerp(L.secPhi[0], L.secPhi[1], t), .55 - t * .25] }); }
  const flen = u => u > 2 ? sp.prim.len((u - 2.05) / .9) : sp.sec.len(clamp((u - .35) / 1.65)), k = [.62, .8, 1][q];
  const rowOf = (kind, n, frac, ahead, y, fs, h, under) => { n = Math.round(n * k); for (let i = 0; i < n; i++) { const t = (i + .5 + (R() - .5) * .25) / n, u = .12 + t * 2.75; const pcov = u > 2.02, low = i & 1;
      add(kind, t, 0, u, { len: Math.min(flen(u) * frac, sp.sec.len(.5) * frac * 1.25) * (.93 + R() * .14), wid: (sp.arm + sp.fore + sp.hand) / n * 1.75, y, ahead, seg: q ? 3 : 2, under, f: [(pcov ? fs + .06 : fs) + (R() - .5) * .03, pcov ? lerp(L.phi[1] - .12, L.phi[1] + .12, (u - 2) / 1) : lerp(L.phi[0], L.phi[1], t / .7), low ? h - .2 : h, (L.phi[1] - L.phi[0]) / (n * .7) * 5.2] }); } };
  const N = sp.cover ?? 24;
  rowOf('great', N, .46, .1, .25, L.great, .72); rowOf('med', N, .31, .2, .5, L.med, .86);
  const nl = 6; for (let r = 0; r < nl; r++) rowOf('less', N * 1.25, .17, .3 + r * .14, .74 + .07 * r, lerp(L.less[1], L.less[0], r / (nl - 1)), .94 + r * .03);
  rowOf('ugreat', N * .8, .42, .1, -.3, L.great, .05, true); rowOf('umed', N * .8, .27, .24, -.5, L.med, .04, true); rowOf('uless', N * .8, .18, .5, -.66, L.less[1], .03, true);
  const up = V(), at = V(), d = V(), FL = F.n;
  for (const sgn of [1, -1]) { const side = sgn > 0 ? '.L' : '.R';
    for (const f of list) {
      const pt = sp.paint(f.kind, f.i, f.row), c = C(pt.c), br = 1 + (R() - .5) * .1, col = { r: c.r * br, g: c.g * br, b: c.b * br }, tp = pt.tip ? [...C(pt.tip).toArray(), pt.tipAt ?? .8] : null, base = b.count, w = wt(f.u, side), sd = R(), flight = f.flight ? 2 : pt.kind ?? 1;
      // closed: follow the fold loft from root to tip
      const [ft, ph, h0, dphi] = f.f, h = f.under ? -.7 : h0, fp = []; const tipQ = ft * FL, seg = f.seg, clen = lay[f.kind] ? lay[f.kind] * foldLen * (.92 + R() * .16) : f.len * (sp.closed ?? 1); F.frame(tipQ * .6, 1.2, f0); let dqs = clen / f0.dq; const wid = f.flight ? f.wid * .95 : Math.min(f.wid * 1.1, dphi * f0.dp);
      for (let j = 0; j <= seg; j++) { const v = j / seg, qv = Math.max(.02, tipQ - dqs * (1 - v)), phi = ph + (f.flight ? .22 * (1 - v) : .06 * (1 - v)), hw = wid * .5 * (f.flight ? (v > .8 ? 1 - (v - .8) * 2.6 : 1) : profile(v));
        F.frame(qv, phi, f0); const dph = clamp(hw / Math.max(f0.dp, wid * .3), 0, .9);
        for (let u = -1; u <= 1; u++) { F.frame(qv, phi + u * dph, f1); const n = f1.n.clone().addScaledVector(f1.t, .2 * v).addScaledVector(s0.crossVectors(f1.t, f1.n), -u * .16).normalize(), p = f1.p.clone().addScaledVector(f1.n, th * ((h + (f.flight ? 0 : .22 * v) - .06 * u * u) * smooth(0, .2, qv / FL) - 1.6 * (1 - smooth(0, .17, qv / FL)) - .5 * smooth(L.phi[1] - .12, L.phi[1] + .15, phi) - .9 * (1 - smooth(L.phi[0] - .2, L.phi[0] + .22, phi + u * dph)))); fp.push([p, n, u, v]); } }
      for (const [p, n, u, v] of fp) { if (sgn < 0) { p.x = -p.x; n.x = -n.x; } b.vert(p, n, col, [u, v, sd, flight], tp, f.len, w); }
      // spread
      const a = ang(f.u); d.set(Math.cos(a), 0, -Math.sin(a)); bone(f.u, at); at.y += f.y * th; const r = th * lerp(1.1, .5, f.u / 3); if (f.ahead) at.addScaledVector(V(0, 0, 1), f.ahead * r * 2.2 - r * .4).y -= Math.max(0, f.ahead - .55) * Math.sign(f.y) * r * 1.2;
      up.set(0, f.under ? -1 : 1, 0); const lean = f.under ? -.03 : -.02; d.y = lean; d.normalize(); at.addScaledVector(d, -f.len * .04);
      vane({ ...f, at, d, up, side: f.under ? -1 : 1, droop: f.len * (f.under ? -.04 : .06), sweep: f.kind === 'prim' ? f.len * -.06 : 0 }, (i, p, n) => { if (sgn < 0) { p.x = -p.x; n.x = -n.x; } b.morph(0, base + i, p, n); });
      // closed winding decides the index; for the spread pose both faces show and the normals agree
      b.grid(base, 3, seg + 1);
    }
    // the arm itself: hidden inside the flank when closed
    const base = b.count, nu = 8, nv = 13; for (let j = 0; j < nv; j++) { const u = j / (nv - 1) * 2.96, r = th * lerp(1.05, .32, u / 3) * (j === nv - 1 ? .1 : 1), w = wt(u, side); bone(u, at);
      for (let i = 0; i < nu; i++) { const a = i / nu * 2 * PI, n = V(0, Math.sin(a), Math.cos(a)), p = at.clone().addScaledVector(n, r * .8); p.z += r * .25; const c = C(sp.paint(Math.sin(a) > -.2 ? 'less' : 'uless', u / 3, 0).c);
        F.frame(FL * .3, 1.2, f0); F.mid(FL * .3, A); const h = V().lerpVectors(A, f0.p, .3); h.x *= sgn; b.vert(h, n, c, [0, .7, 0, 0], null, 0, w); p.x *= sgn; b.morph(0, b.count - 1, p, n); } }
    b.grid(base, nu, nv, true); // degenerate when closed: harmless
    if (sgn > 0) { const I = b.I, m = nu * (nv - 1) * 6; fixWind(b, I.length - m, m); } else { const m = nu * (nv - 1) * 6; fixWind(b, b.I.length - m, m); }
  }
  return { S, El, W };
}
function fixWind(b, start, n) { // orient triangles by the spread pose
  const g = (i, o) => o.set(b.P[i * 3] + b.M[0].p[i * 3], b.P[i * 3 + 1] + b.M[0].p[i * 3 + 1], b.P[i * 3 + 2] + b.M[0].p[i * 3 + 2]);
  for (let k = start; k < start + n; k += 3) { const [i, j, l] = [b.I[k], b.I[k + 1], b.I[k + 2]]; g(i, A); g(j, B).sub(A); g(l, D).sub(A); B.cross(D); if (B.x * b.N[i * 3] + B.y * b.N[i * 3 + 1] + B.z * b.N[i * 3 + 2] < 0) { b.I[k + 1] = l; b.I[k + 2] = j; } }
}

/* tail(b, { at, dir, up, n, len(i -1..1), wid, closed, open: half fan angles, bone, paint(i) })  morph 1 spreads it */
export function tail(b, sp) {
  const at = V(...sp.at), dir = V(...sp.dir).normalize(), up0 = V(...sp.up), up = up0.addScaledVector(dir, -up0.dot(dir)).normalize(), side = V().crossVectors(up, dir), R = rng(3);
  const lay = (j, open) => { const i = j / (sp.n - 1) * 2 - 1, a = i * (open ? sp.open : sp.closed), d = dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)), h = (1 - Math.abs(i)) * sp.wid * .16, roof = open ? .12 : .45;
    return { at: at.clone().addScaledVector(side, i * sp.wid * (sp.root ?? .5)).addScaledVector(up, h - i * i * sp.wid * (open ? .1 : .3)), d, up: up.clone().addScaledVector(side, i * roof).addScaledVector(d, 0).normalize(), len: sp.len(i), wid: sp.wid, side: Math.sign(i) || 1, lead: .8, droop: sp.droop || 0, seg: quality.level ? 6 : 4, flight: true }; };
  for (let j = 0; j < sp.n; j++) { const i = j / (sp.n - 1) * 2 - 1, pt = sp.paint(i), c = C(pt.c), base = b.count, sd = R(), f = lay(j, false), tp = pt.tip ? [...C(pt.tip).toArray(), pt.tipAt ?? .85] : null;
    vane(f, (k, p, n, u, v) => b.vert(p, n, c, [u, v, sd, 2], tp, f.len * .5, [sp.bone || 'tail', 1])); vane(lay(j, true), (k, p, n) => b.morph(1, base + k, p, n)); b.grid(base, 3, f.seg + 1); }
}

// ---------- materials ----------
const GEOM = 'varying vec4 vF;varying vec4 vTip;varying vec3 vR;varying float vL;';
/* plumage({ irid:[colourA, colourB], gloss, trans })  barbs, shafts, frayed edges, light shining through thin vanes, optional structural colour */
export function plumage({ irid, rough = .72, trans = .5, barb = 1, ao = .5 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, side: THREE.DoubleSide, alphaTest: .4, alphaToCoverage: true });
  const u = m.userData.u = { uTime: U.uTime, uWind: U.uWind, uBend: { value: 0 }, uPuff: { value: 0 }, uTrans: { value: trans }, uBarb: { value: barb }, uAo: { value: ao }, uIrA: { value: C(irid?.[0] ?? '#000').clone() }, uIrB: { value: C(irid?.[1] ?? '#000').clone() }, uWet: { value: 0 } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aF;attribute vec4 aTip;attribute float aL;uniform float uTime,uBend,uPuff;uniform vec3 uWind;${GEOM}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vF=aF;vTip=aTip;vR=position;vL=aL;float vv=aF.y*aF.y*aL;
if(aF.w>1.5&&aF.w<2.5)transformed.y+=uBend*vv;else transformed+=objectNormal*vv*(uPuff+uWind.z*.035*sin(uTime*(5.+aF.z*4.)+aF.z*40.));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GEOM}uniform float uTrans,uBarb,uAo,uWet;uniform vec3 uIrA,uIrB;${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float isF=step(.5,vF.w),fl=step(1.5,vF.w)*step(vF.w,2.5),au=abs(vF.x),nb=mix(26.,70.,fl);
float bx=vF.y*nb-au*mix(7.,9.,fl)+vF.z*9.,fw=fwidth(bx),bf=1.-smoothstep(.25,.9,fw);           // barbs run forward and out from the shaft
float bi=floor(bx),bn=h31(vec3(bi,vF.z*91.,sign(vF.x)*3.)),bl=abs(fract(bx)-.5)*2.;
float ty=max(0.,(vF.y-mix(.55,.86,fl))/mix(.45,.14,fl)),edge=1.-length(vec2(mix(au,au*au,fl),ty));                       // rounded outline
float slit=fl*smoothstep(.93,.99,vn3(vec3(vF.y*13.+vF.z*50.,vF.z*77.,sign(vF.x)*5.)))*smoothstep(.45,1.,au);
diffuseColor.a=mix(1.,smoothstep(0.,mix(.16,.06,fl),edge-(bn-.35)*mix(.30,.05,fl)*bf+.015)*(1.-slit),isF);
float sf=vF.w>.5&&vF.w<1.5?.2:.05;diffuseColor.rgb=mix(diffuseColor.rgb,vTip.rgb,isF*smoothstep(-sf,sf,vF.y-vTip.w+(bn-.5)*.035+au*au*.16*(1.-fl)));
float shade=mix(1.-uAo,1.,smoothstep(.15,.8,vF.y))*mix(1.,.88+.12*smoothstep(0.,.3,edge),1.-fl);
shade*=1.+uBarb*bf*((bn-.5)*.24+(bl-.5)*.16);float shaft=fl*(1.-smoothstep(.015,.05,au));shade*=1.-shaft*.4;
diffuseColor.rgb*=mix(.7,shade,isF)*(1.-uWet*.4);float irz=step(2.5,vF.w)*step(vF.w,3.5);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.45,fl*.6);roughnessFactor=mix(roughnessFactor,.25,uWet*.7);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if(fl<.5)normal*=faceDirection;
if(irz>.5){float nv=abs(dot(normal,normalize(vViewPosition)));float sp=h31(vec3(bi,vF.z*50.,1.));diffuseColor.rgb=mix(diffuseColor.rgb,mix(uIrA,uIrB,clamp(pow(1.-nv,1.3)+sp*.4*bf,0.,1.)),.62*(1.-smoothstep(-.05,.05,vF.y-vTip.w)));}`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
#if NUM_DIR_LIGHTS>0
{float back=max(0.,dot(-normal,directLight.direction));reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*RECIPROCAL_PI*uTrans*isF*(back*(.35+.65*fl)+.12);reflectedLight.indirectDiffuse*=1.+.35*isF; // down scatters light within itself
if(irz>.5){float h=max(0.,dot(normal,normalize(directLight.direction+geometryViewDir)));reflectedLight.directSpecular+=directLight.color*uIrB*(pow(h,14.)*.30+pow(h,60.)*.5*h31(vec3(bi,vF.z*30.,4.)));}}
#endif`); };
  m.customProgramCacheKey = () => 'plume2'; return m;
}
/* horn: bill, legs, claws, eyes. aF = (roughness, a, b, mode): 0 horn, 1 eye (a,b = position on the disc), 2 scaled leg (a along, b round) */
export function hornMaterial({ iris = '#5a3a18', pupil = .5, lid = '#888', ring = '#0a0705' } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4 });
  const u = m.userData.u = { uIris: { value: C(iris).clone() }, uLid: { value: C(lid).clone() }, uRing: { value: C(ring).clone() }, uPupil: { value: pupil }, uBlink: { value: 0 } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aF;varying vec4 vF;varying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=aF;vR=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vF;varying vec3 vR;uniform vec3 uIris,uLid,uRing;uniform float uPupil,uBlink;float gEye=0.;${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float rgh=vF.x,mm=vF.w;
if(mm>.5&&mm<1.5){float r=length(vF.yz),a=atan(vF.z,vF.y);float px=fwidth(r)+.01;gEye=1.;rgh=.06;
 vec3 ir=uIris*(.75+.5*vn3(vec3(a*7.,r*3.,1.)))*(.65+.6*smoothstep(uPupil,.95,r));
 diffuseColor.rgb=mix(vec3(.004),ir,smoothstep(uPupil-px,uPupil+px,r));diffuseColor.rgb=mix(diffuseColor.rgb,uRing,smoothstep(.86-px,.9+px,r));
 float ld=smoothstep(-px,px,vF.z*.95-mix(1.15,-1.15,uBlink));diffuseColor.rgb=mix(diffuseColor.rgb,uLid,ld);rgh=mix(rgh,.6,ld);gEye=1.-ld;}
else if(mm>1.5){float ro=vF.y*2.;float br=floor(vF.z*1.2732+.5);float e=abs(fract(ro+mod(br,2.)*.5)-.5)*2.;float f=1.-smoothstep(.3,1.2,fwidth(ro));diffuseColor.rgb*=1.-f*.4*smoothstep(.72,1.,e);diffuseColor.rgb*=.9+.2*vn3(vR*900.);}
else diffuseColor.rgb*=.88+.24*vn3(vR*700.);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=rgh;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if(gEye>.5){vec3 rf=reflect(-normalize(vViewPosition),normal);float hl=smoothstep(.955,.98,dot(rf,normalize(vec3(-.35,.75,.55))))+.25*smoothstep(.9,1.,dot(rf,normalize(vec3(.5,-.3,.8))));gEye=hl;}`)
      .replace('#include <opaque_fragment>', `outgoingLight+=vec3(1.,.98,.94)*gEye*(ambientLightColor*.32+.05*step(.001,gEye));
#ifdef USE_ENVMAP
outgoingLight+=vec3(gEye*.7)*getIBLIrradiance(vec3(0.,1.,0.));
#endif
#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'horn2'; return m;
}

// ---------- horn parts ----------
/* mandible(b, stations (as Loft), { bone, color(q,phi), mouth, rough })  phi past the cutting edge is the inside of the mouth */
export function bill(b, S, { bone, color, rough = .35, nu = 14, nv = 18 }) { skin(b, S, { bones: () => [bone, 1], color, nu, nv, rough, mode: 0 }); }
export function eyes(b, { at, r, bone = 'head', out = [1, .12, .35], squash = .55, lidRing, ringR = 1.28 }) {
  for (const s of [1, -1]) { const c = V(at[0] * s, at[1], at[2]), z = V(out[0] * s, out[1], out[2]).normalize(), x = V(0, 1, 0).cross(z).normalize(), y = V().crossVectors(z, x);
    const cap = (R, z0, col, mode, amax, nv, rough) => { const base = b.count, nu = 20; for (let j = 0; j < nv; j++) { const t = j / (nv - 1) * amax; for (let i = 0; i < nu; i++) { const a = i / nu * 2 * PI, sx = Math.sin(t) * Math.cos(a), sy = Math.sin(t) * Math.sin(a), cz = Math.cos(t), n = V().addScaledVector(x, sx).addScaledVector(y, sy).addScaledVector(z, cz * (mode === 1 ? .8 : 1)).normalize(); b.vert(c.clone().addScaledVector(x, sx * R).addScaledVector(y, sy * R).addScaledVector(z, cz * R * squash + z0), n, col, mode === 1 ? [.06, sx * 1.04, sy * 1.04, 1] : [rough, 0, 0, 0], null, 0, [bone, 1]); } } b.grid(base, nu, nv, true); };
    cap(r, 0, C('#fff'), 1, PI * .5, 7);
    if (lidRing) { const base = b.count, nu = 24, nv = 6; for (let j = 0; j < nv; j++) { const a = j / nv * 2 * PI; for (let i = 0; i < nu; i++) { const g = i / nu * 2 * PI, dirx = Math.cos(g), diry = Math.sin(g), rr = r * (ringR + 1) / 2 * .98, tr = r * (ringR - .9) * .5, n = V().addScaledVector(x, dirx * Math.cos(a)).addScaledVector(y, diry * Math.cos(a)).addScaledVector(z, Math.sin(a)).normalize(); b.vert(c.clone().addScaledVector(x, dirx * rr).addScaledVector(y, diry * rr).addScaledVector(n, tr).addScaledVector(z, -r * .02), n, C(lidRing), [.65, 0, 0, 0], null, 0, [bone, 1]); } } b.grid(base, nu, nv, true); const I = b.I, m = nu, l = (nv - 1) * nu; for (let i = 0; i < nu; i++) { const a = base + l + i, a2 = base + l + (i + 1) % nu, c0 = base + i, c1 = base + (i + 1) % nu; tri(b, a, a2, c0); tri(b, a2, c1, c0); } }
  }
}
function tri(b, i, j, k) { const P = b.P, N = b.N; A.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); B.set(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]).sub(A); D.set(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]).sub(A); B.cross(D); B.x * N[i * 3] + B.y * N[i * 3 + 1] + B.z * N[i * 3 + 2] > 0 ? b.I.push(i, j, k) : b.I.push(i, k, j); }
/* foot(b, { at, side, bone, toes:[{ a: heading, len, r, claw, up }], grip: perch radius (0 = flat), color, clawColor })  toes start at the foot joint */
export function foot(b, { at, bone, toes, grip = 0, color, clawColor, nu = 8, mode = 2, pad = 1 }) {
  for (const t of toes) { const n = 7, ca = Math.cos(t.a), sa = Math.sin(t.a), pts = [], R = grip + t.r;
    for (let i = 0; i <= n; i++) { const l = t.len * i / n, r = t.r * (i === 0 ? 1.1 : (1 - .35 * i / n)) * (1 + .13 * Math.cos(i * PI)) * pad; let f, y;
      if (grip) { const g = Math.min(l / R, 2.5); f = Math.sin(g) * R; y = (Math.cos(g) - 1) * R; } else { f = l; y = Math.sin(i / n * PI) * t.len * (t.arch ?? .05) - (t.drop || 0) * i / n; }
      pts.push([at[0] + sa * l * (grip ? .6 : 1), at[1] + y, at[2] + ca * (grip ? f * Math.sign(1) : f), Math.max(r, t.r * .3)]); }
    skin(b, new Tube(pts, 1, Math.abs(sa) > .9 ? [0, 0, 1] : [1, 0, 0]), { bones: () => [bone, 1], color: () => color, nu, nv: 15, rough: .55, mode });
    const e = pts[n], pr = pts[n - 1], dx = e[0] - pr[0], dy = e[1] - pr[1], dz = e[2] - pr[2], l = Math.hypot(dx, dy, dz) || 1, cl = t.claw, hook = t.hook ?? .5, cp = [];
    for (let i = 0; i <= 5; i++) { const v = i / 5, along = cl * v, dn = cl * hook * v * v; let ox = dx / l * along, oy = dy / l * along, oz = dz / l * along; if (grip) { const s = ca >= 0 ? 1 : -1; oy -= dn * Math.max(0, -Math.cos(2.5)) * .2; oz -= s * dn * .8; oy -= dn * .35; } else oy -= dn; cp.push([e[0] + ox, e[1] + oy, e[2] + oz, t.r * .72 * (1 - v * .94)]); }
    skin(b, new Tube(cp, 1, Math.abs(sa) > .9 ? [0, 0, 1] : [1, 0, 0]), { bones: () => [bone, 1], color: () => clawColor, nu: 6, nv: 7, rough: .25, mode: 0 }); }
}

// ---------- assembly ----------
/* assemble({ name, joints, leg:{ at, a, b }, build(plume, horn), feather, horn, radius })  -> bird */
const SHARED = new Map();
export function assemble({ name, joints, leg, build, feather, horn, radius, shadow = true }) {
  const def = { root: { at: [0, 0, 0] }, ...joints }, [hx, hy, hz] = leg.at;
  Object.assign(def, { 'hip.L': { at: [hx, hy, hz], parent: 'body', mirror: true }, 'ankle.L': { at: [hx, hy - leg.a, hz], parent: 'hip.L', mirror: true }, 'foot.L': { at: [hx, hy - leg.a - leg.b, hz], parent: 'ankle.L', mirror: true } });
  const rig = makeRig(def), key = name + quality.level; // birds of one kind share their geometry
  let G = SHARED.get(key); if (!G) { const pb = new Builder(rig, 2), hb = new Builder(rig); build(pb, hb, rig); G = { plume: pb.build(), horn: hb.build(), lite: pb.lite }; G.full = G.plume.index.count; SHARED.set(key, G); }
  const group = new THREE.Group(), mk = (geo, mat) => { const m = new THREE.SkinnedMesh(geo, mat); m.bind(rig.skeleton, new THREE.Matrix4()); m.castShadow = shadow; m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(V(0, hy, 0), radius); group.add(m); return m; };
  const plume = mk(G.plume, plumage(feather)), bones = mk(G.horn, hornMaterial(horn)), b = rig.b, u = plume.material.userData.u, hu = bones.material.userData.u;
  let shown = G.full; plume.onBeforeRender = () => { G.plume.drawRange.count = shown; };
  group.add(rig.root); plume.morphTargetInfluences = [0, 0]; for (const s of ['.L', '.R']) b['hip' + s].rotation.order = 'ZXY';
  const qb = new THREE.Quaternion(), qi = new THREE.Quaternion(), q1 = new THREE.Quaternion(), eu = new THREE.Euler(), v = V(), I = V();
  const bird = { group, rig, b, plume, horn: bones, u, hu, leg,
    /* put a foot at (x,y,z) in group space with orientation quaternion q (null = hang loose). Call after the body has been posed. */
    plant(side, x, y, z, q) { const h = b['hip' + side], k = b['ankle' + side], f = b['foot' + side], body = b.body;
      qi.copy(body.quaternion).invert(); v.set(x, y, z).sub(body.position).applyQuaternion(qi).sub(h.position);
      const L = Math.hypot(v.x, v.y); const [a, c] = legIK(-L, v.z, leg.a, leg.b, -1); h.rotation.set(a, 0, Math.atan2(v.x, -v.y)); k.rotation.x = c;
      if (q) { q1.copy(body.quaternion).multiply(h.quaternion).multiply(k.quaternion).invert().multiply(q); f.quaternion.copy(q1); } },
    tuck(side, hip, knee, ft) { const s = side === '.L' ? 1 : -1; b['hip' + side].rotation.set(hip, 0, .06 * s); b['ankle' + side].rotation.set(knee, 0, 0); b['foot' + side].rotation.set(ft, 0, 0); },
    /* open 0..1, fan 0..1, flap: shoulder angle (+up), hand: extra angle at the wrist, twist, sweep */
    wing(open, fan, flap = 0, hand = 0, twist = 0, sweep = 0, bend = 0) { plume.morphTargetInfluences[0] = open; plume.morphTargetInfluences[1] = fan; u.uBend.value = bend * open;
      for (const s of ['.L', '.R']) { const k = s === '.L' ? 1 : -1; b['wing' + s].rotation.set((twist - b.body.rotation.x - b.chest.rotation.x) * open, sweep * k * open, flap * k * open); b['arm' + s].rotation.set(0, 0, hand * .35 * k * open); b['hand' + s].rotation.set(0, sweep * -.6 * k * open, hand * .65 * k * open); } },
    blink(x) { hu.uBlink.value = x; },
    // detail by how large the bird is on screen; returns that size (fraction of frame height)
    lod(size, dist, fov) { const s = size / (Math.max(dist, .2) * 2 * Math.tan(fov * PI / 360)); plume.visible = s > .0012; bones.visible = s > (quality.lite ? .02 : .0012); shown = s > (quality.lite ? .07 : .03) ? G.full : G.lite; return s; } };
  return bird;
}

// ---------- behaviour helpers ----------
// Birds hold their gaze still, then snap it to the next thing. look.update returns through .yaw .pitch .roll
export function gaze(R, { yaw = .9, pitch = .3, every = 1.6, rate = 22 } = {}) {
  const g = { yaw: 0, pitch: 0, roll: 0, ty: 0, tp: 0, tr: 0, next: 0, hold: 0,
    at(y, p, hold = .5) { g.ty = y; g.tp = p; g.tr = 0; g.hold = hold; },
    update(dt) { if ((g.hold -= dt) < 0 && (g.next -= dt) < 0) { g.next = every * (.35 + R() * 1.5); g.ty = (R() * 2 - 1) * yaw; g.tp = (R() * 2 - 1) * pitch; g.tr = (R() - .5) * .45; }
      g.yaw = damp(g.yaw, g.ty, rate, dt); g.pitch = damp(g.pitch, g.tp, rate, dt); g.roll = damp(g.roll, g.tr, rate * .7, dt); return g; } };
  return g;
}
// silver fish, nose towards +z, for eagle and kingfisher
export function fish(len, { back = '#3f4a42', side = '#b9c0bd', belly = '#e8e6da', fin = '#8d7f62', deep = 1 } = {}) {
  const rig = { index: () => 0 }, b = new Builder(rig), l = len, d = deep * .16, S = new Loft([[.004, .5, -.006, .5, .008], [.05 * deep, .43, -.045 * deep, .43, .035], [d * .62, .3, -d * .6, .3, .062], [d * .8, .12, -d * .78, .12, .07], [d * .62, -.1, -d * .62, -.1, .052], [d * .33, -.27, -d * .33, -.27, .026], [d * .24, -.36, -d * .24, -.36, .012]], l);
  skin(b, S, { bones: () => ['x', 1], color: (q, ph) => { const a = Math.abs(ph); return a < .9 ? mixc(back, side, (a - .45) / .45) : mixc(side, belly, (a - 1.3) / 1); }, nu: 16, nv: 20, rough: .22 });
  const fin1 = (pts, c) => { const base = b.count, n = V(1, 0, 0); pts.forEach(([z, y], i) => b.vert(V((i % 2) * .001 * l, y * l, z * l), n, C(c), [.45, 0, 0, 0], null, 0, ['x', 1])); for (let i = 0; i < pts.length - 2; i++) { b.I.push(base + i, base + i + 1, base + i + 2, base + i, base + i + 2, base + i + 1); } };
  fin1([[-.34, .04], [-.34, -.04], [-.42, .1], [-.42, -.1], [-.52, .15], [-.45, 0], [-.52, -.15]], fin); fin1([[.2, d * .74], [.12, d * 1.35], [0, d * .7], [-.05, d * 1.2], [-.16, d * .5], [-.18, d * .8]], fin); fin1([[-.05, -d * .65], [-.12, -d * 1.1], [-.2, -d * .4]], fin);
  for (const s of [1, -1]) { const base = b.count, c = V(s * .036 * l, .012 * l, .4 * l); for (let i = 0; i < 9; i++) { const a = i ? (i - 1) / 8 * 2 * PI : 0, r = i ? .022 : 0; b.vert(c.clone().add(V((i ? 0 : .006) * s * l, Math.sin(a) * r * l, Math.cos(a) * r * l)), V(s, 0, 0), C('#fff'), [.06, i ? Math.cos(a) : 0, i ? Math.sin(a) : 0, 1], null, 0, ['x', 1]); } for (let i = 1; i <= 8; i++) tri(b, base, base + i, base + i % 8 + 1); }
  const g = b.build(); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); const m = new THREE.Mesh(g, hornMaterial({ iris: '#c8b870', pupil: .55 })); m.castShadow = false; m.receiveShadow = true; return m;
}
export const PERCH = (r, len, color = '#6b5a45') => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20).rotateZ(PI / 2).translate(0, -r, 0), new THREE.MeshStandardMaterial({ color, roughness: .95 })); m.receiveShadow = true; return m; };
export { THREE, V, clamp, lerp, smooth, damp, rng, U, quality };

// ---------- moving through the world ----------
// cubic Hermite flight leg: leaves with one velocity, arrives with another
export class Leg {
  constructor() { this.a = V(); this.b = V(); this.va = V(); this.vb = V(); this.pos = V(); this.vel = V(); this.T = 1; this.t = 0; this.done = true; }
  go(a, va, b, vb, T) { this.a.copy(a); this.b.copy(b); this.va.copy(va); this.vb.copy(vb); this.T = T; this.t = 0; this.done = false; return this; }
  update(dt) { this.t = Math.min(this.T, this.t + dt); const T = this.T, u = this.t / T, u2 = u * u, u3 = u2 * u; this.done = u >= 1;
    for (const k of ['x', 'y', 'z']) { const a = this.a[k], b = this.b[k], m = this.va[k] * T, n = this.vb[k] * T; this.pos[k] = a * (2 * u3 - 3 * u2 + 1) + m * (u3 - 2 * u2 + u) + b * (3 * u2 - 2 * u3) + n * (u3 - u2); this.vel[k] = (a * (6 * u2 - 6 * u) + m * (3 * u2 - 4 * u + 1) + b * (6 * u - 6 * u2) + n * (3 * u2 - 2 * u)) / T; }
    return u; }
}
// drops thrown up where a bird hits the water
let dropGeo, dropMat;
export function createSpray(scene, n = 36) {
  dropGeo ??= new THREE.IcosahedronGeometry(1, 1); dropMat ??= new THREE.MeshStandardMaterial({ color: '#e8eeee', roughness: .1, transparent: true, opacity: .6 });
  const m = new THREE.InstancedMesh(dropGeo, dropMat, n), d = Array.from({ length: n }, () => ({ p: V(), v: V(), r: 0 })), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(), Y = V(0, 1, 0), dir = V(); let t = 9; m.visible = false; m.frustumCulled = false; m.layers.set(1); scene.add(m);
  return { burst(x, z, power, vx = 0, vz = 0) { t = 0; m.visible = true; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, out = (.2 + Math.random() ** .7 * .9) * power, e = d[i]; e.p.set(x + Math.cos(a) * power * .05, .01, z + Math.sin(a) * power * .05); e.v.set(Math.cos(a) * out * .75 + vx * Math.random(), out * (1 + Math.random() * 1.3), Math.sin(a) * out * .75 + vz * Math.random()); e.r = power * (.0016 + Math.random() ** 4 * .0065); } },
    update(dt) { if (!m.visible) return; t += dt; let live = 0; for (let i = 0; i < n; i++) { const e = d[i]; e.v.y -= 9.8 * dt; e.p.addScaledVector(e.v, dt); const r = e.p.y > 0 ? e.r : 0; if (r) live++; const sp = e.v.length(); Q.setFromUnitVectors(Y, dir.copy(e.v).divideScalar(sp || 1)); S.set(r, r * (1 + sp * .18), r); m.setMatrixAt(i, M.compose(e.p, Q, S)); } m.instanceMatrix.needsUpdate = true; if (!live || t > 3) m.visible = false; } };
}
// world points on named bones, first one = head; and the way the bird faces
export function tracker(model, list) {
  const pts = list.map(() => V()), L = list.map(([n, x, y, z]) => ({ b: model.b[n], v: V(x, y, z).sub(restOf(model.rig, n)) })), f = V();
  return { points() { model.group.updateWorldMatrix(true, false); for (let i = 0; i < L.length; i++) { L[i].b.updateWorldMatrix(true, false); pts[i].copy(L[i].v).applyMatrix4(L[i].b.matrixWorld); } return pts; },
    facing(out) { const h = model.b.head; h.updateWorldMatrix(true, false); f.setFromMatrixColumn(h.matrixWorld, 2); f.y = 0; const e = model.group.matrixWorld.elements; out.set(e[8] + f.x * 1.5, 0, e[10] + f.z * 1.5); return out.normalize(); } };
}
function restOf(rig, n) { const v = rig.rest[n].clone(); let p = rig.b[n].parent; while (p && p.isBone) { v.add(rig.rest[p.name]); p = p.parent; } return v; } // joint position in model space
export const yawTo = (dx, dz) => Math.atan2(dx, dz);
export const turn = (a, b, rate, dt) => { let d = (b - a) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return a + d * (1 - Math.exp(-rate * dt)); };
export const wrap = d => { d %= 2 * PI; return d > PI ? d - 2 * PI : d < -PI ? d + 2 * PI : d; };
