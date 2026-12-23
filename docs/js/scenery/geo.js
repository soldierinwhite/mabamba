// Small modelling helpers: everything is appended to a Geo and merged into one draw call.
import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), t1 = V(), t2 = V(), t3 = V();

export class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.m = []; this.i = []; }
  get verts() { return this.p.length / 3; }
  vert(x, y, z, nx, ny, nz, u, v, c, m = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, v); this.c.push(c[0], c[1], c[2]); this.m.push(m); return this.p.length / 3 - 1; }

  /* Grid surface. fn(u, v, out) places the point for u,v in 0..1; u runs round when closed.
     col, moss: value or (u, v, point) => value. Normals follow the surface, dir -1 turns them inside out. */
  loft(nu, nv, fn, { closed = true, uv = [1, 1], uv0 = [0, 0], col = [1, 1, 1], moss = 0, dir = 1 } = {}) {
    const P = [], w = nu + 1, base = this.verts, n = V();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const o = V(); if (closed && i === nu) o.copy(P[j * w]); else fn(i / nu, j / nv, o); P.push(o); }
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = P[j * w + (i ? i - 1 : closed ? nu - 1 : 0)], b = P[j * w + (i < nu ? i + 1 : closed ? 1 : nu)], c = P[Math.max(0, j - 1) * w + i], d = P[Math.min(nv, j + 1) * w + i], q = P[j * w + i];
      n.crossVectors(t1.subVectors(d, c), t2.subVectors(b, a)); if (n.lengthSq() < 1e-14) n.copy(t1).normalize(); n.normalize().multiplyScalar(dir);
      const u = i / nu, v = j / nv; this.vert(q.x, q.y, q.z, n.x, n.y, n.z, uv0[0] + u * uv[0], uv0[1] + v * uv[1], typeof col === 'function' ? col(u, v, q) : col, typeof moss === 'function' ? moss(u, v, q) : moss);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * w + i, b = a + 1, c = a + w, d = c + 1; dir > 0 ? this.i.push(a, c, b, b, c, d) : this.i.push(a, b, c, b, d, c); }
    return this;
  }

  // Tube along points [Vector3], r: number, array or (t) => radius. knob(ang, t) multiplies the radius.
  tube(pts, r, { sides = 6, col = [1, 1, 1], moss = 0, knob, capEnd = false, capStart = false, tile = 1.1, uOff = 0, flat = 1 } = {}) {
    const n = pts.length, R = i => typeof r === 'function' ? r(i / (n - 1)) : r[i] ?? r, N = V(), B = V(), T = V(), base = this.verts, w = sides + 1;
    let len = 0, rm = 0; for (let i = 0; i < n; i++) rm = Math.max(rm, R(i)); const nu = Math.max(1, Math.round(rm * 6.283 / tile * 1.0));
    for (let i = 0; i < n; i++) {
      T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      if (i === 0) { N.crossVectors(Math.abs(T.y) > .9 ? t1.set(1, 0, 0) : UP, T).normalize(); } else { len += pts[i].distanceTo(pts[i - 1]); N.addScaledVector(T, -N.dot(T)).normalize(); }
      B.crossVectors(T, N);
      const rr = R(i), t = i / (n - 1), slope = (R(Math.min(n - 1, i + 1)) - R(Math.max(0, i - 1))) / (pts[Math.min(n - 1, i + 1)].distanceTo(pts[Math.max(0, i - 1)]) || 1);
      for (let k = 0; k <= sides; k++) {
        const a = k % sides / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a) * flat, q = knob ? rr * knob(a, t) : rr;
        t3.set(N.x * c + B.x * s, N.y * c + B.y * s, N.z * c + B.z * s);
        const px = pts[i].x + t3.x * q, py = pts[i].y + t3.y * q, pz = pts[i].z + t3.z * q; t3.addScaledVector(T, -slope).normalize();
        this.vert(px, py, pz, t3.x, t3.y, t3.z, uOff + k / sides * nu, len / tile, typeof col === 'function' ? col(k / sides, t, pts[i]) : col, typeof moss === 'function' ? moss(k / sides, t, pts[i]) : moss);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const a = base + i * w + k, b = a + 1, c = a + w, d = c + 1; this.i.push(a, b, c, b, d, c); }
    const cap = (i, sgn) => { const o = base + i * w, c = pts[i], cc = typeof col === 'function' ? col(0, i / (n - 1), c) : col; T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize().multiplyScalar(sgn);
      const m = this.vert(c.x, c.y, c.z, T.x, T.y, T.z, .5, .5, cc, 0), first = this.verts; for (let k = 0; k <= sides; k++) { const q = (o + k) * 3, a = k / sides * 6.283; this.vert(this.p[q], this.p[q + 1], this.p[q + 2], T.x, T.y, T.z, .5 + Math.cos(a) * rm / tile, .5 + Math.sin(a) * rm / tile, cc, 0); }
      for (let k = 0; k < sides; k++) sgn > 0 ? this.i.push(m, first + k, first + k + 1) : this.i.push(m, first + k + 1, first + k); };
    if (capEnd) cap(n - 1, 1); if (capStart) cap(0, -1);
    return this;
  }

  // Box with its own axes; uv in metres / tile along the longest side, so planks show their grain
  box(c, sx, sy, sz, { rot = null, col = [1, 1, 1], moss = 0, tile = 1.1, grain = null, bevel = 0 } = {}) {
    const q = new THREE.Quaternion(); if (rot) q.setFromEuler(rot.isEuler ? rot : new THREE.Euler(...rot)); const h = [sx / 2, sy / 2, sz / 2], long = grain ?? (sx > sy && sx > sz ? 0 : sy > sz ? 1 : 2), o = Math.abs(c.x * 7.3 + c.z * 3.1 + c.y * 5.7) % 1;
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3, id = [];
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const l = [0, 0, 0]; l[ax] = s * h[ax]; l[a1] = u * h[a1]; l[a2] = v * h[a2];
        const uv = a1 === long ? [l[a2], l[a1]] : [l[a1], l[a2]]; t1.set(...l).applyQuaternion(q).add(c); const nn = [0, 0, 0]; nn[ax] = s; t2.set(...nn).applyQuaternion(q);
        id.push(this.vert(t1.x, t1.y, t1.z, t2.x, t2.y, t2.z, uv[0] / tile + o, uv[1] / tile + o * 3, col, moss));
      }
      s > 0 ? this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]) : this.i.push(id[0], id[2], id[1], id[0], id[3], id[2]);
    }
    return this;
  }

  // flat quad or strip: rows of [left, right] points, two-sided material expected
  strip(rows, { col = [1, 1, 1], u = [0, 1], v = [0, 1], moss = 0, nrm = null } = {}) {
    const base = this.verts, n = rows.length;
    for (let i = 0; i < n; i++) { const [a, b] = rows[i], c = rows[Math.min(n - 1, i + 1)], d = rows[Math.max(0, i - 1)]; t1.subVectors(b, a); t2.subVectors(c[0], d[0]); t3.crossVectors(t1, t2).normalize(); if (nrm) t3.copy(nrm);
      const vv = v[0] + (v[1] - v[0]) * i / (n - 1), cc = typeof col === 'function' ? col(i / (n - 1)) : col, mm = typeof moss === 'function' ? moss(i / (n - 1)) : moss;
      this.vert(a.x, a.y, a.z, t3.x, t3.y, t3.z, u[0], vv, cc, mm); this.vert(b.x, b.y, b.z, t3.x, t3.y, t3.z, u[1], vv, cc, mm); }
    for (let i = 0; i < n - 1; i++) { const a = base + i * 2; this.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry(), f = (a, s) => new THREE.BufferAttribute(new Float32Array(a), s);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aux', f(this.m, 1));
    g.setIndex(new THREE.BufferAttribute(this.verts > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

// smooth path through control points
export function curve(ctrl, n) { const c = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal'), out = []; for (let i = 0; i <= n; i++) out.push(c.getPoint(i / n)); return out; }
