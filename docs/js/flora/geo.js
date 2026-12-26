// Plant geometry. Every vertex: position, normal, uv, color (linear, multiplies the texture) and aK (meaning depends on the shader).
import * as THREE from 'three';
import { rng, lerp, clamp, quality } from '../shared.js';

const col = new THREE.Color();
export const lin = hex => { col.set(hex); return [col.r, col.g, col.b]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Build {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.k = []; this.i = []; }
  v(p, n, u, v, c, k0, k1) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.k.push(k0, k1); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // flat strip along points. width(t), colour(t), bend(t) -> aK; fold lifts the edges to make a shallow V
  strip(pts, width, colour, bend, { side, uv = SOLID, fold = 0, up = 0.35 } = {}) {
    const n = pts.length - 1; let pa, pb, pm; const T = V(), S = V(), N = V(), A = V(), M = V();
    for (let j = 0; j <= n; j++) {
      const t = j / n, w = width(t) / 2, c = colour(t), k = bend(t, pts[j]); T.subVectors(pts[Math.min(n, j + 1)], pts[Math.max(0, j - 1)]).normalize();
      S.copy(side || V(-T.z, 0, T.x)).addScaledVector(T, -S.dot(T)).normalize(); N.crossVectors(S, T).normalize(); if (N.y < 0 && !side) N.negate();
      const sn = N.clone().addScaledVector(V(0, 1, 0), up).normalize(), vv = lerp(uv[1], uv[3], t);
      if (w < 1e-5) { const a = this.v(pts[j], sn, (uv[0] + uv[2]) / 2, vv, c, k, 0); if (j) { fold ? (this.tri(pa, pm, a), this.tri(pm, pb, a)) : this.tri(pa, pb, a); } pa = pb = pm = a; continue; }
      const a = this.v(A.copy(pts[j]).addScaledVector(S, -w).addScaledVector(N, fold * w), sn.clone().addScaledVector(S, fold * 0.9).normalize(), uv[0], vv, c, k, 0);
      const m = fold ? this.v(M.copy(pts[j]), sn, (uv[0] + uv[2]) / 2, vv, mix3(c, [c[0] * 1.35, c[1] * 1.3, c[2] * 1.2], 0.6), k, 0) : -1;
      const b = this.v(A.copy(pts[j]).addScaledVector(S, w).addScaledVector(N, fold * w), sn.clone().addScaledVector(S, -fold * 0.9).normalize(), uv[2], vv, c, k, 0);
      if (j) { if (fold) { this.quad(pa, pm, m, a); this.quad(pm, pb, b, m); } else this.quad(pa, pb, b, a); }
      pa = a; pb = b; pm = m;
    }
  }
  geo() {
    const { p, n, i } = this; // make every triangle face the way its normals point
    for (let t = 0; t < i.length; t += 3) { const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      if ((uy * vz - uz * vy) * (n[a] + n[b] + n[c]) + (uz * vx - ux * vz) * (n[a + 1] + n[b + 1] + n[c + 1]) + (ux * vy - uy * vx) * (n[a + 2] + n[b + 2] + n[c + 2]) < 0) { const x = i[t + 1]; i[t + 1] = i[t + 2]; i[t + 2] = x; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 2)); g.setIndex(this.i); return g;
  }
}
export const SOLID = [0.56, 0.06, 0.565, 0.065]; // white block of the papyrus atlas
const arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

// ---- papyrus ----
// Stem vertices: position.xz = ring offset (unit radius), aK = (t, 0). Umbel vertices: position in units of the umbel radius, aK = (1, 1).
export function papyrusStem(b, segs, green = lin('#7a9345'), base = lin('#5b4a26')) {
  const rows = []; for (let j = 0; j <= segs; j++) { const t = j / segs, c = t < 0.12 ? mix3(base, green, t / 0.12) : mix3(green, lin('#93a955'), t), row = []; for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; row.push(b.v(V(Math.cos(a), 0, Math.sin(a)), V(Math.cos(a), 0, Math.sin(a)), SOLID[0], SOLID[1], c, t, 0)); } rows.push(row); }
  for (let j = 0; j < segs; j++) for (let i = 0; i < 3; i++) b.quad(rows[j][i], rows[j + 1][i], rows[j + 1][(i + 1) % 3], rows[j][(i + 1) % 3]);
}
export function papyrusUmbel(b, q, seed = 4) {
  // Fans of rays standing in vertical planes through the axis (a full starburst from every side), a skirt of drooping fans for the view from below, and loose bundles.
  const R = rng(seed), planes = [3, 4, 5][q], fans = [3, 4, 4][q], na = 2, nr = 2; let s = 0;
  const fan = (dirAt, len, dr, dark) => {
    const uq = s++ % 2 * 0.5, fl = R() < 0.5, rows = [];
    for (let j = 0; j <= nr; j++) { const v = [0, 0.5, 1][j], row = []; for (let a = 0; a <= na; a++) { const u = a / na; if (!j && a) { row.push(row[0]); continue; }
      const d = dirAt(u), rr = v * len * (a === 1 ? 1.03 : 0.98), p = d.clone().multiplyScalar(rr); p.y -= dr * rr * rr * (1 - 0.6 * Math.max(0, d.y)); const nn = d.clone().addScaledVector(V(0, 1, 0), 0.25).normalize(), sh = (0.5 + 0.5 * v) * dark;
      row.push(b.v(p, j ? nn : V(0, 1, 0), uq + (fl ? 1 - u : u) * 0.5, 0.503 + v * 0.494, [sh, sh, sh], 1, 1)); } rows.push(row); }
    for (let j = 0; j < nr; j++) for (let a = 0; a < na; a++) { const A = rows[j][a], B = rows[j][a + 1], C = rows[j + 1][a + 1], D = rows[j + 1][a]; if (!j) b.tri(A, C, D); else b.quad(A, B, C, D); }
  };
  for (let i = 0; i < planes; i++) { const az = (i + R() * 0.4) / planes * Math.PI, lo = -0.85 - R() * 0.6, hi = Math.PI + 0.85 + R() * 0.6, tw = (R() - 0.5) * 0.5;
    for (let k = 0; k < fans; k++) { const e0 = lerp(lo, hi, k / fans), e1 = lerp(lo, hi, (k + 1) / fans), len = 0.88 + R() * 0.16, t = tw + (R() - 0.5) * 0.35; fan(u => { const e = lerp(e0 - 0.05, e1 + 0.05, u), z = Math.sin(e) > 0.96 ? 0 : t * Math.cos(e); return V(Math.cos(e) * Math.cos(az) - z * Math.sin(az), Math.sin(e), Math.cos(e) * Math.sin(az) + z * Math.cos(az)).normalize(); }, len, 0.3 + R() * 0.16, 1); } }
  for (let i = 0, n = [3, 4, 5][q]; i < n; i++) { const az = (i + R() * 0.3) / n * 6.283, w = 6.283 / n * 0.55, el = -0.12 + R() * 0.3; fan(u => V(Math.cos(el) * Math.cos(az + (u - 0.5) * 2 * w), Math.sin(el), Math.cos(el) * Math.sin(az + (u - 0.5) * 2 * w)), 0.95, 0.42, 0.85); }
  for (let i = 0, n = [0, 5, 10][q]; i < n; i++) {
    const az = R() * 7, e = -0.35 + R() * 1.6, l = 0.92 + R() * 0.24, dr = 0.3 + R() * 0.3, k = i % 8, u0 = k / 16, S = V(-Math.sin(az), 0, Math.cos(az)).multiplyScalar(0.09), rows = [], d = V(Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az));
    for (let j = 0; j <= 2; j++) { const p = d.clone().multiplyScalar(j / 2 * l); p.y -= dr * p.lengthSq(); const o = S.clone().multiplyScalar(0.2 + 0.8 * j / 2), nn = d.clone().add(V(0, 0.2, 0)).normalize(); rows.push([b.v(p.clone().sub(o), nn, u0 + 0.002, 0.004 + j / 2 * 0.49, [1, 1, 1], 1, 1), b.v(p.clone().add(o), nn, u0 + 0.0605, 0.004 + j / 2 * 0.49, [1, 1, 1], 1, 1)]); }
    for (let j = 0; j < 2; j++) b.quad(rows[j][0], rows[j][1], rows[j + 1][1], rows[j + 1][0]);
  }
}
export const papyrusNear = q => { const b = new Build(); papyrusStem(b, q > 1 ? 5 : 4); papyrusUmbel(b, q); return b.geo(); };
export const papyrusBall = q => { const b = new Build(); papyrusUmbel(b, Math.max(1, q)); return b.geo(); };
export function papyrusMid(segs = 3) { // camera-facing ribbon + ball card. position.x = -1..1 across; aK as above; ball uv 0..1
  const b = new Build(), g = lin('#7a9345'), N = V(0, 0, 1); let pa, pb;
  for (let j = 0; j <= segs; j++) { const t = j / segs, c = mix3(t < 0.1 ? lin('#5b4a26') : g, lin('#93a955'), t), x = b.v(V(-1, 0, 0), N, 0, 0, c, t, 0), y = b.v(V(1, 0, 0), N, 0, 0, c, t, 0); if (j) b.quad(pa, pb, y, x); pa = x; pb = y; }
  const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => b.v(V(x, y, 0), N, x * 0.5 + 0.5, y * 0.5 + 0.5, [1, 1, 1], 1, 1)); b.quad(...q); return b.geo();
}
export function card() { const b = new Build(), N = V(0, 0, 1), q = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([x, y]) => b.v(V(x, y, 0), N, x * 0.5 + 0.5, y, [1, 1, 1], y, 0)); b.quad(...q); return b.geo(); }

// Dead stalks and collapsed sheaths heaped at the foot of the wall. About 1.6 m wide.
export function thatch(q, seed = 21) {
  const b = new Build(), R = rng(seed), n = [10, 17, 25][q], C = ['#8a6c3d', '#9a7f4c', '#77592f', '#a58a58', '#6b5130', '#7d7142'].map(lin); // local +z points to the water: stay short on that side
  for (let i = 0; i < n; i++) {
    const x = (R() - 0.5) * 1.5, z = -0.35 + (R() - 0.5) * 0.8, a = R() * 7, l = 0.4 + R() * 0.75, e = R() < 0.65 ? 0.05 + R() * 0.3 : 0.5 + R() * 0.45, brk = 0.3 + R() * 0.4, c = C[i % 6], c2 = mix3(c, [0.035, 0.024, 0.013], 0.5), w = 0.012 + R() * 0.012, y0 = R() * 0.2, zk = Math.sin(a) > 0 ? 0.3 : 0.8;
    const f = t => { const s = t * l, s2 = Math.max(0, t - brk) * l; return V(x + Math.cos(a) * Math.cos(e) * s, y0 + Math.sin(e) * s - s2 * s2 * (0.5 + e * 0.6), z + Math.sin(a) * Math.cos(e) * s * zk); }; // sags in a curve, no kinks
    b.strip([f(0), f(brk), f(brk + (1 - brk) * 0.5), f(1)], t => w * (1.3 - t * 0.8), t => mix3(c2, c, clamp(0.25 + f(t).y * 1.5)), (t, p) => p.y * 0.05);
    if (i % 5 < 2) { const h = 0.35 + R() * 0.5, o = R() * 7, d = lin('#6b5a30'); b.strip([0, 0.5, 1].map(t => V(x + Math.cos(o) * t * t * 0.25, t * h, z + Math.sin(o) * t * t * 0.25)), t => 0.05 * (1 - t * t), t => mix3(lin('#33261a'), d, t), (t, p) => p.y * 0.05, { side: V(-Math.sin(o), 0, Math.cos(o)), fold: 0.5 }); }
  }
  return b.geo();
}

// Grass / sedge tuft of unit height
export function grass(blades, segs, seed, { spread = 0.5, w = 0.03, root = '#33421a', tip = '#8aa544', heads = 0, r0 = 0.1 } = {}) {
  const b = new Build(), R = rng(seed), a0 = lin(root), a1 = lin(tip);
  for (let i = 0; i < blades; i++) { const a = R() * 7, l = 0.55 + R() * 0.5, s = spread * (0.35 + R()), r = r0 * Math.sqrt(R()), br = 0.8 + R() * 0.4, o = R() * 7, c1 = [a1[0] * br * (0.9 + R() * 0.3), a1[1] * br, a1[2] * br];
    const head = heads && i < heads, pts = arc(segs, t => V(Math.cos(o) * r + Math.cos(a) * s * t * t, l * (t - 0.22 * s * t * t), Math.sin(o) * r + Math.sin(a) * s * t * t));
    b.strip(pts, t => w * (t > 0.99 ? 0 : 1 - t * t * 0.55), t => mix3(a0, c1, Math.min(1, t * 1.5)), t => t * t * 0.3, { up: 0.9 });
    if (head) { const p = pts[segs]; for (let k = 0; k < 5; k++) { const d = R() * 7, e = 0.012 + R() * 0.022; b.strip([V(p.x, p.y - 0.004, p.z), V(p.x + Math.cos(d) * e, p.y + 0.036 - k * 0.008, p.z + Math.sin(d) * e)], t => t ? 0 : 0.006, () => lin('#5a5432'), () => 0.3, { up: 0.9 }); } }
  }
  return b.geo();
}
// Broad arrow-shaped leaves on arching stalks (arum / Typhonodorum look). Unit height.
export function arum(q, seed = 7) {
  const b = new Build(), R = rng(seed), n = [4, 6, 8][q], G = lin('#5f8a30'), D = lin('#2c4a1c'), st = lin('#66803a'), rows = q > 1 ? 6 : 4;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + R() * 0.6, lean = 0.12 + R() * 0.42, h = 0.5 + R() * 0.42, L = 0.42 + R() * 0.2, W = L * 0.62, dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a)), f = t => dir.clone().multiplyScalar(0.03 + lean * t * t).setY(h * t);
    b.strip([f(0), f(0.4), f(0.75), f(1)], t => 0.03 * (1.2 - t * 0.6), t => mix3(D, st, t), t => t * t * 0.12, { side });
    const pt = f(1), pitch = 0.75 - R() * 0.9, c = mix3(D, G, 0.55 + R() * 0.5), prof = t => t < 0.22 ? 0.7 + t * 1.36 : Math.pow(Math.max(0, 1 - (t - 0.22) / 0.78), 0.72);
    const mid = t => pt.clone().addScaledVector(dir, L * (t - 0.2) * Math.cos(pitch - t * 1.3)).setY(pt.y + L * (t - 0.2) * Math.sin(pitch) - L * 0.42 * t * t + 0.03);
    let P = null; for (let j = 0; j <= rows; j++) { const t = j / rows, m = mid(t), w = W * prof(t) * 0.5, row = []; for (const s of [-1, -0.5, 0, 0.5, 1]) { const p = m.clone().addScaledVector(side, s * w); p.y += Math.abs(s) * w * 0.32 - (Math.abs(s) > 0.9 ? w * 0.13 * (1 + Math.sin(t * 19 + s * 3)) : 0); if (!j) p.addScaledVector(dir, -Math.abs(s) * L * 0.2); const nn = V(0, 1, 0).addScaledVector(side, -s * 0.45).addScaledVector(dir, 0.35 + t * 0.5).normalize(), k = s === 0 ? 1.45 : 0.82 + 0.3 * ((j + (s > 0 ? 1 : 0)) % 2); row.push(b.v(p, nn, 0, 0, [c[0] * k, c[1] * k, c[2] * k], 0.12 + t * 0.07, 2 + t * 9 - Math.abs(s) * 1.8)); }
      if (P) for (let s = 0; s < 4; s++) b.quad(P[s], P[s + 1], row[s + 1], row[s]); P = row; }
  }
  return b.geo();
}
// Bulrush: strap leaves and brown velvet heads. Unit height.
export function typha(q, seed = 9) {
  const b = new Build(), R = rng(seed), n = [7, 10, 14][q], a0 = lin('#4a5a2c'), a1 = lin('#7f9a4c');
  for (let i = 0; i < n; i++) { const a = R() * 7, s = 0.05 + R() * 0.24, l = 0.7 + R() * 0.32, r = 0.05 * R(), o = R() * 7, br = 0.75 + R() * 0.4, dry = R() < 0.18; b.strip(arc(4, t => V(Math.cos(o) * r + Math.cos(a) * s * t * t, l * (t - (dry ? 0.5 : 0.12) * s * 3 * Math.pow(t, 4)), Math.sin(o) * r + Math.sin(a) * s * t * t)), t => 0.011 * (t > 0.99 ? 0 : 1.1 - t * 0.6), t => { const c = dry ? mix3(lin('#6b5530'), lin('#b09a62'), t) : mix3(a0, a1, t); return [c[0] * br, c[1] * br, c[2] * br]; }, t => t * t * 0.16, { fold: quality.lite ? 0 : 0.25 }); }
  for (let i = 0; i < (quality.lite ? 1 : 3); i++) { const a = R() * 7, h = 0.82 + R() * 0.2, r = 0.05, bx = Math.cos(a) * r, bz = Math.sin(a) * r, seg = [[0, 0.0022, '#6c7c40'], [0.78, 0.002, '#7c8848'], [0.785, 0.0065, '#4a2c18'], [0.9, 0.007, '#5c371d'], [0.93, 0.005, '#4a2c18'], [0.935, 0.0014, '#a58a52'], [1, 0.0008, '#b89c62']]; let P = null;
    for (const [t, w, c] of seg) { const row = []; for (let k = 0; k < 4; k++) { const e = k * Math.PI / 2; row.push(b.v(V(bx * (1 + t) + Math.cos(e) * w, t * h, bz * (1 + t) + Math.sin(e) * w), V(Math.cos(e), 0.15, Math.sin(e)), 0, 0, lin(c), t * t * 0.13, 0)); } if (P) for (let k = 0; k < 4; k++) b.quad(P[k], row[k], row[(k + 1) % 4], P[(k + 1) % 4]); P = row; } }
  return b.geo();
}
// Fern: arching textured fronds. Unit height.
export function fern(q, seed = 13) {
  const b = new Build(), R = rng(seed), n = [5, 7, 9][q];
  for (let i = 0; i < n; i++) { const a = i / n * 6.28 + R() * 0.5, e = 0.55 + R() * 0.75, l = 0.85 + R() * 0.35, c = 0.75 + R() * 0.45, dr = 0.5 + R() * 0.35; b.strip(arc(3, t => V(Math.cos(a) * Math.cos(e) * l * t, l * (Math.sin(e) * t - dr * t * t * 0.75) + 0.02, Math.sin(a) * Math.cos(e) * l * t)), () => 0.38, t => [c * (0.5 + t * 0.5), c * (0.5 + t * 0.5), c * 0.5], t => t * t * 0.12, { side: V(-Math.sin(a), 0, Math.cos(a)), uv: [0.638, 0.003, 0.982, 0.488], fold: 0.22, up: 0.8 }); }
  return b.geo();
}
// Water cabbage: velvety ribbed rosette, unit radius
export function pistia(q, seed = 17) {
  const b = new Build(), R = rng(seed), n = [6, 9, 13][q], A = lin('#8fb06a'), D = lin('#4f7a3c');
  for (let i = 0; i < n; i++) { const a = i * 2.4 + R() * 0.3, f = i / n, e = 0.12 + f * 0.95, l = 0.98 - f * 0.5, dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a)), c = mix3(D, A, 0.35 + f * 0.6); let P = null;
    for (const [t, w] of [[0.05, 0.1], [0.55, 0.36], [0.9, 0.52], [1.02, 0.34]]) { const m = dir.clone().multiplyScalar(Math.cos(e) * l * t), row = []; m.y = Math.sin(e) * l * t * 0.9 - t * t * t * 0.14 + 0.03; const k = 0.55 + t * 0.55; [-1, 0, 1].forEach(s => { const p = m.clone().addScaledVector(side, s * w * l); p.y += Math.abs(s) * 0.09 * t; row.push(b.v(p, V(0, 1, 0).addScaledVector(side, -s * 0.5).addScaledVector(dir, -Math.sin(e) * 0.7).normalize(), 0, 0, [c[0] * k * (s ? 1 : 0.8), c[1] * k * (s ? 1 : 0.86), c[2] * k * (s ? 1 : 0.8)], 0, 0)); }); if (P) { b.quad(P[0], P[1], row[1], row[0]); b.quad(P[1], P[2], row[2], row[1]); } P = row; } }
  return b.geo();
}
// Lily pad, unit radius, notch towards +x, rim slightly curled. aK.x = radius (for the shader's ripple tilt)
export function pad(rim, rings) {
  const b = new Build(), W = [1, 1, 1], UP = V(0, 1, 0), c = b.v(V(0, 0, 0), UP, 0.5, 0.5, W, 0, 0); let P = null;
  for (let j = 1; j <= rings; j++) { const r = rings > 1 ? (j === rings ? 1 : 0.8) : 1, row = []; for (let i = 0; i <= rim; i++) { const f = i / rim, a = 0.1 + f * (Math.PI * 2 - 0.2), rr = r * (1 + 0.014 * Math.sin(a * 3) + (i === 0 || i === rim ? 0.02 : 0)), wav = j === rings && rings > 1 ? 0.03 + 0.035 * Math.sin(a * 4 + 1) : 0; row.push(b.v(V(Math.cos(a) * rr, wav, Math.sin(a) * rr), V(-Math.cos(a) * wav * 4, 1, -Math.sin(a) * wav * 4).normalize(), 0.5 + Math.cos(a) * r * 0.497, 0.5 + Math.sin(a) * r * 0.497, W, r, 0)); }
    for (let i = 0; i < rim; i++) P ? b.quad(P[i], row[i], row[i + 1], P[i + 1]) : b.tri(c, row[i], row[i + 1]); P = row; }
  return b.geo();
}
// Water lily flower on its stalk, unit = petal length ~ 7 cm. aK.y = 1 on petals (tinted per flower)
export function lily(q, seed = 19) {
  const b = new Build(), R = rng(seed), W = lin('#ffffff'), TH = lin('#c8cf9a'), Y = lin('#f2b52c');
  const stalk = [V(0.3, -2.2, 0), V(0.05, -0.8, 0), V(0, 0, 0)]; for (const s of quality.lite ? [] : [V(1, 0, 0), V(0, 0, 1)]) b.strip(stalk, () => 0.13, () => lin('#5f6b34'), () => 0, { side: s });
  for (const [n, e0, l, o] of q > 1 ? [[7, 0.32, 1.02, 0], [8, 0.62, 0.95, 0.4], [7, 0.98, 0.8, 0.1]] : q ? [[7, 0.35, 1, 0], [7, 0.8, 0.88, 0.4]] : [[quality.lite ? 6 : 8, 0.55, 1, 0]]) for (let i = 0; i < n; i++) {
    const a = (i + o + R() * 0.15) / n * 6.283, e = e0 + (R() - 0.5) * 0.12, d = V(Math.cos(a), 0, Math.sin(a)), n0 = b.p.length / 3;
    b.strip(arc(3, t => d.clone().multiplyScalar(0.06 + Math.cos(e) * l * t).setY(l * (Math.sin(e) * t + 0.2 * t * t * (1 - e * 0.5)))), t => 0.3 * [0.45, 1, 0.82, 0][Math.round(t * 3)], t => mix3(TH, W, clamp(t * 1.8)), () => 0, { side: V(-d.z, 0, d.x), fold: quality.lite ? 0 : 0.3, up: 0.6 });
    for (let k = n0; k < b.p.length / 3; k++) b.k[k * 2 + 1] = 1;
  }
  for (let i = 0, n = quality.lite ? 2 : [5, 9, 14][q]; i < n; i++) { const a = i * 2.4, r = 0.05 + 0.13 * i / n, x = Math.cos(a), z = Math.sin(a); b.strip([V(x * r, 0.05, z * r), V(x * (r + 0.05), 0.42, z * (r + 0.05)), V(x * r * 0.6, 0.52, z * r * 0.6)], t => 0.075 * (1.1 - t * 0.6), t => mix3(Y, lin('#d9902a'), t), () => 0, { side: V(-z, 0, x) }); }
  return b.geo();
}
export { V, mix3 };
