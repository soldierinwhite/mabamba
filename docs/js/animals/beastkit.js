// Extra modelling helpers shared by hippo.js, croc.js and frog.js (skinned sheets, tubes, eyes, spray).
import * as THREE from 'three';
import * as K from './kit.js';
import { U, quality } from '../shared.js';

const put = (g, n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(a instanceof Array ? new Float32Array(a) : a, k));
const C = new Map(); export const col = c => { if (c.isColor) return c; if (!C.has(c)) C.set(c, new THREE.Color(c)); return C.get(c); };
export const mix = (a, b, t) => new THREE.Color().copy(col(a)).lerp(col(b), t);

/* Parametric sheet: f(u,v) -> [x,y,z], u and v 0..1. color: css or (u,v)=>Color.
   weight: bone name or (u,v)=>[[bone,w],...]. flip turns the face over. */
export function sheet(nu, nv, f, { color = '#888', rig, weight, flip = false } = {}) {
  const P = [], Cs = [], I = [], SI = [], SW = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv; P.push(...f(u, v)); const c = col(typeof color === 'function' ? color(u, v) : color); Cs.push(c.r, c.g, c.b);
    if (rig) { const w = typeof weight === 'function' ? weight(u, v) : [[weight, 1]]; for (let q = 0; q < 4; q++) { SI.push(w[q] ? rig.index(w[q][0]) : 0); SW.push(w[q] ? w[q][1] : 0); } }
    if (i && j) { const a = (j - 1) * (nu + 1) + i - 1, b = a + 1, c2 = a + nu + 1, d = c2 + 1; flip ? I.push(a, c2, b, b, c2, d) : I.push(a, b, c2, b, d, c2); }
  }
  const g = new THREE.BufferGeometry(); put(g, 'position', P, 3); put(g, 'color', Cs, 3); g.setIndex(I); g.computeVertexNormals();
  if (rig) { put(g, 'skinIndex', new Uint16Array(SI), 4); put(g, 'skinWeight', SW, 4); }
  return g;
}
/* Tapered tube through pts [[x,y,z,r],...], closed at the end: tusks, teeth, claws, tongues. flat squashes along `up`. */
export function tube(pts, { sides = 7, color = '#eee', tip, rig, bone, flat = 1, up } = {}) {
  if (!up) { const q = [0, 1, 2].map(k => Math.abs(pts[pts.length - 1][k] - pts[0][k])), i = q.indexOf(Math.min(...q)); up = [0, 0, 0]; up[i] = 1; } // a side axis that never lines up with the tube
  const n = pts.length - 1, V = pts.map(p => new THREE.Vector3(...p)), d = new THREE.Vector3(), s = new THREE.Vector3(), u = new THREE.Vector3();
  return sheet(sides, n, (a, b) => {
    const i = Math.round(b * n), p = V[i]; d.copy(V[Math.min(n, i + 1)]).sub(V[Math.max(0, i - 1)]).normalize();
    s.set(...up); s.cross(d).normalize(); u.crossVectors(d, s);
    const w = a * Math.PI * 2, r = pts[i][3]; return [0, 1, 2].map(k => p.getComponent(k) + (s.getComponent(k) * Math.cos(w) + u.getComponent(k) * Math.sin(w) * flat) * r);
  }, { color: tip ? (a, b) => mix(color, tip, b) : color, rig, weight: bone });
}
export const merge = list => { list = list.flat(9).filter(Boolean); for (const g of list) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k); return K.mergeGeometries(list); };
// an eyeball mapped like kit.eye(), with only as many triangles as the quality level can show
export function eyeBall(r) {
  const n = [12, 16, 24][quality.level], g = new THREE.SphereGeometry(r, n, n * .75), p = g.attributes.position, uv = g.attributes.uv, lim = v => .5 + Math.max(-.5, Math.min(.5, v));
  for (let i = 0; i < p.count; i++) { const f = p.getZ(i) > -r * .2 ? .5 / (r * .98) : 9; uv.setXY(i, lim(p.getX(i) * f), lim(p.getY(i) * f)); }
  return g;
}
// eyeballs as one skinned mesh. list: [{ at, yaw, pitch, bone, r }]
export function eyes(list, rig, look) {
  let mat; const gs = list.map(e => { const g = eyeBall(e.r); mat ??= K.eye(e.r, look).material; g.rotateX(-(e.pitch || 0)).rotateY(e.yaw || 0).translate(...e.at); return K.toBone(g, rig, e.bone); });
  return { geo: K.mergeGeometries(gs), mat };
}
// a skinned mesh that can be frustum culled: give the sphere that always contains it (model space)
export function part(geo, rig, mat, centre, radius, shadow = true) {
  const m = K.skinned(geo, rig, mat); m.frustumCulled = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(...centre), radius); m.castShadow = shadow; return m;
}

/* A pool of water drops and mist puffs: one draw call, free while idle. */
export function createSpray(scene, max = 220) {
  const pos = new Float32Array(max * 3), dat = new Float32Array(max * 3), vel = new Float32Array(max * 4), life = new Float32Array(max * 2).fill(0), g = new THREE.BufferGeometry();
  put(g, 'position', pos, 3); put(g, 'aDat', dat, 3);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uSunColor: U.uSunColor, uSkyColor: U.uSkyColor, uH: { value: 720 } },
    vertexShader: `attribute vec3 aDat;uniform float uH;varying vec2 vD;
#include <fog_pars_vertex>
void main(){vD=aDat.yz;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;gl_PointSize=max(1.2,aDat.x*projectionMatrix[1][1]*uH/-mvPosition.z);if(aDat.y<=0.)gl_Position=vec4(2.,2.,2.,1.);
vec3 transformed=position;vec4 worldPosition=modelMatrix*vec4(position,1.);
#include <fog_vertex>
}`,
    fragmentShader: `uniform vec3 uSunColor,uSkyColor;varying vec2 vD;
#include <common>
#include <fog_pars_fragment>
void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float a=mix(smoothstep(1.,.25,r),pow(1.-r,1.6)*.05,vD.y)*vD.x;
vec3 c=uSkyColor*.9+uSunColor*mix(.05+.12*smoothstep(.6,0.,length(q-vec2(-.3,-.35))),.045,vD.y);
gl_FragColor=vec4(c,a);
#include <fog_fragment>
}` });
  const m = new THREE.Points(g, mat); m.frustumCulled = false; m.visible = false; m.layers.set(1); m.renderOrder = 6; scene.add(m);
  m.onBeforeRender = r => { mat.uniforms.uH.value = r.getRenderTarget()?.height * .5 || innerHeight * .5; };
  let next = 0, live = 0; const R = () => Math.random() * 2 - 1;
  return {
    /* n drops from (x,y,z) with mean velocity (vx,vy,vz) and random spread; size in metres; mist 0..1 = soft, slow, rising */
    emit(x, y, z, vx, vy, vz, spread, n, size, time = 1, mist = 0) {
      for (; n > 0; n--) { const i = next = (next + 1) % max; const age = Math.random() * .12;
        vel[i * 4] = vx + R() * spread; vel[i * 4 + 1] = vy + R() * spread * .7; vel[i * 4 + 2] = vz + R() * spread; vel[i * 4 + 3] = mist;
        pos[i * 3] = x + R() * .03 + vel[i * 4] * age; pos[i * 3 + 1] = y + vel[i * 4 + 1] * age; pos[i * 3 + 2] = z + R() * .03 + vel[i * 4 + 2] * age;   // spread along the path, so a burst never shows as a clump
        life[i * 2] = life[i * 2 + 1] = time * (.6 + Math.random() * .6); dat[i * 3] = size * (.4 + 1.6 * Math.random() ** 3); dat[i * 3 + 2] = mist; }
      live = Math.max(live, time * 1.3); m.visible = true;
    },
    update(dt) {
      if (live <= 0) { m.visible = false; return; } live -= dt;
      for (let i = 0; i < max; i++) { if (life[i * 2] <= 0) { dat[i * 3 + 1] = 0; continue; }
        const mi = vel[i * 4 + 3], dr = Math.exp(-dt * (mi > .5 ? 2.6 : .5)); life[i * 2] -= dt;
        vel[i * 4 + 1] -= dt * (mi > .5 ? .5 : 9.8); for (let q = 0; q < 3; q++) { vel[i * 4 + q] *= dr; pos[i * 3 + q] += vel[i * 4 + q] * dt; }
        if (pos[i * 3 + 1] < 0) life[i * 2] = 0; const k = life[i * 2] / life[i * 2 + 1]; dat[i * 3 + 1] = mi > .5 ? k : Math.min(1, k * 3) * .8; if (mi > .5) dat[i * 3] += dt * .5; }
      g.attributes.position.needsUpdate = g.attributes.aDat.needsUpdate = true;
    },
  };
}

// ---------- fast sculpt ----------
/* Same idea and conventions as kit.sculpt (smooth unions, surface nets, colours and bone weights from the solids) but tuned for speed:
   no Math.hypot, solids culled per block, normals taken from the mesh. box: [lo, hi] limits the region, so one set of solids can be meshed
   fine in one place and coarse in another with surfaces that meet. */
export function sculpt(prims, { cell, displace, paint, rig, spread = cell * 2.5, colorSpread = cell * 1.2, box } = {}) {
  if (quality.lite && !box) cell *= 1.35; // (boxed pieces must meet their neighbours exactly)
  const ps = prims.flat(9).map(p => compile(p, rig)), kmax = Math.max(...ps.map(p => p.k)), pad = cell * 2.5 + kmax * .3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of ps) if (!p.sub) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.lo[i] - pad); hi[i] = Math.max(hi[i], p.hi[i] + pad); }
  if (box) for (let i = 0; i < 3; i++) { lo[i] = Math.max(lo[i], box[0][i]); hi[i] = Math.min(hi[i], box[1][i]); }
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1, nxy = nx * ny;
  if (nxy * nz > 6e6) throw new Error(`sculpt: grid ${nx}x${ny}x${nz}`);
  const D = new Float32Array(nxy * nz), B = 6, half = B * cell * .87, ds = new Float64Array(ps.length), blocks = [];
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const cx = lo[0] + (i + 2.5) * cell, cy = lo[1] + (j + 2.5) * cell, cz = lo[2] + (k + 2.5) * cell; let m = 1e9;
    for (let q = 0; q < ps.length; q++) { const d = ps[q].d(cx, cy, cz); ds[q] = d; if (!ps[q].sub && d < m) m = d; }
    const c1 = Math.min(nz, k + B), b1 = Math.min(ny, j + B), a1 = Math.min(nx, i + B);
    let solid = m < -half * 1.7 - cell * 4; if (solid) for (let q = 0; q < ps.length; q++) if (ps[q].sub && ds[q] < half * 2 + ps[q].k) { solid = false; break; }
    if (solid || m > half * 1.5 + kmax * .4 + cell) { for (let c = k; c < c1; c++) for (let b = j; b < b1; b++) D.fill(m, i + nx * b + nxy * c, a1 + nx * b + nxy * c); continue; }
    const near = ps.filter((p, q) => p.sub ? ds[q] < half * 1.5 + p.k + cell * 4 : ds[q] < m + half * 2.4 + p.k), n = near.length; blocks.push([i, j, k, near]);
    for (let c = k; c < c1; c++) for (let b = j; b < b1; b++) for (let a = i, o = i + nx * b + nxy * c; a < a1; a++, o++) {
      const x = lo[0] + a * cell, y = lo[1] + b * cell, z = lo[2] + c * cell; let d = 1e9;
      for (let q = 0; q < n; q++) { const p = near[q], e = p.d(x, y, z), kk = p.k; let h;
        if (p.sub) { h = kk - Math.abs(e + d); d = Math.max(d, -e); if (h > 0) d += h * h / kk * .25; } else { h = kk - Math.abs(e - d); d = Math.min(d, e); if (h > 0) d -= h * h / kk * .25; } }
      const free = (Math.abs(d) / cell - 4) * .6 | 0;                // far from the surface: the next few cells cannot reach it either
      if (displace && free <= 0) d += displace(x, y, z);
      D[o] = d; for (let q = free; q > 0 && a + 1 < a1; q--) { a++; D[++o] = d; }
    }
  }
  const skin = cell * 3.5, id = new Int32Array(nxy * nz).fill(-1), P = [], I = [], own = [], O = [0, 1, nx, nx + 1, nxy, nxy + 1, nxy + nx, nxy + nx + 1], v = new Float64Array(8);
  for (const [i0, j0, k0, near] of blocks) for (let k = k0; k < Math.min(nz - 1, k0 + B); k++) for (let j = j0; j < Math.min(ny - 1, j0 + B); j++) for (let i = i0; i < Math.min(nx - 1, i0 + B); i++) {
    const o = i + nx * j + nxy * k; if (D[o] > skin || D[o] < -skin) continue; let mask = 0; for (let q = 0; q < 8; q++) if ((v[q] = D[o + O[q]]) < 0) mask |= 1 << q;
    if (mask === 0 || mask === 255) continue; let n = 0, X = 0, Y = 0, Z = 0;
    for (let q = 0; q < 7; q++) for (let ax = 1; ax < 8; ax <<= 1) { if (q & ax) continue; const e = v[q], f = v[q | ax]; if (e < 0 === f < 0) continue; const t = e / (e - f); n++; X += (q & 1) + (ax === 1 ? t : 0); Y += (q >> 1 & 1) + (ax === 2 ? t : 0); Z += (q >> 2 & 1) + (ax === 4 ? t : 0); }
    id[o] = P.length / 3; P.push(lo[0] + (i + X / n) * cell, lo[1] + (j + Y / n) * cell, lo[2] + (k + Z / n) * cell); own.push(near);
  }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); };
  for (const [i0, j0, k0] of blocks) for (let k = Math.max(1, k0); k < Math.min(nz - 1, k0 + B); k++) for (let j = Math.max(1, j0); j < Math.min(ny - 1, j0 + B); j++) for (let i = Math.max(1, i0); i < Math.min(nx - 1, i0 + B); i++) {
    const o = i + nx * j + nxy * k, s = D[o] < 0; if (D[o] > skin || D[o] < -skin) continue;
    if (s !== D[o + 1] < 0) quad(id[o - nx - nxy], id[o - nxy], id[o], id[o - nx], s);
    if (s !== D[o + nx] < 0) quad(id[o - 1 - nxy], id[o - 1], id[o], id[o - nxy], s);
    if (s !== D[o + nxy] < 0) quad(id[o - 1 - nx], id[o - nx], id[o], id[o - 1], s);
  }
  const g = new THREE.BufferGeometry(), pos = new Float32Array(P), nv = pos.length / 3; put(g, 'position', pos, 3); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal.array, cs = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), c = new THREE.Color(), bw = new Float64Array(rig ? rig.names.length : 1), reach = 6.5 * Math.max(spread, colorSpread);
  for (let q = 0; q < nv; q++) {
    const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2], near = own[q]; let m = 1e9, r = 0, gg = 0, b = 0, w = 0;
    for (let i = 0; i < near.length; i++) if (!near[i].sub) { ds[i] = near[i].d(x, y, z); if (ds[i] < m) m = ds[i]; }
    bw.fill(0);
    for (let i = 0; i < near.length; i++) { const p = near[i]; if (p.sub) continue; const e = ds[i] - m; if (e > reach) continue; const a = Math.exp(-e / colorSpread); r += p.col.r * a; gg += p.col.g * a; b += p.col.b * a; w += a; if (rig) { const h = Math.exp(-e / spread); if (h > bw[p.bi]) bw[p.bi] = h; } }
    c.setRGB(r / w, gg / w, b / w); if (paint) paint(c, x, y, z, N[q * 3], N[q * 3 + 1], N[q * 3 + 2]); cs[q * 3] = c.r; cs[q * 3 + 1] = c.g; cs[q * 3 + 2] = c.b;
    if (rig) { let s = 0; for (let i = 0; i < 4; i++) { let t = 0; for (let h = 1; h < bw.length; h++) if (bw[h] > bw[t]) t = h; if (bw[t] < .002) break; si[q * 4 + i] = t; sw[q * 4 + i] = bw[t]; s += bw[t]; bw[t] = 0; } for (let i = 0; i < 4; i++) sw[q * 4 + i] /= s; }
  }
  put(g, 'color', cs, 3); if (rig) { put(g, 'skinIndex', si, 4); put(g, 'skinWeight', sw, 4); }
  return g;
}
const EU = new THREE.Euler(), M4 = new THREE.Matrix4();
class Solid { // one class for both kinds keeps the inner loop monomorphic
  d(x, y, z) {
    if (this.ell) { x -= this.x; y -= this.y; z -= this.z; const e = this.e, X = (e[0] * x + e[1] * y + e[2] * z) * this.ix, Y = (e[3] * x + e[4] * y + e[5] * z) * this.iy, Z = (e[6] * x + e[7] * y + e[8] * z) * this.iz, k = Math.sqrt(X * X + Y * Y + Z * Z);
      const a = X * this.ix, b = Y * this.iy, c = Z * this.iz; return k < 1e-6 ? -this.min : k * (k - 1) / Math.sqrt(a * a + b * b + c * c); }
    x = (x - this.x) * this.ix; y = (y - this.y) * this.iy; z = (z - this.z) * this.iz; let t = (x * this.bx + y * this.by + z * this.bz) * this.il; t = t < 0 ? 0 : t > 1 ? 1 : t;
    x -= this.bx * t; y -= this.by * t; z -= this.bz * t; return (Math.sqrt(x * x + y * y + z * z) - this.ra - this.dr * t) * this.min;
  }
}
function compile(p, rig) {
  const o = new Solid(), f = p.t === 1 ? p.r : p.flat || [1, 1, 1], a = p.t === 1 ? p.c : p.a; o.ell = p.t === 1; o.k = p.k ?? .02; o.sub = !!p.sub; o.col = col(p.color ?? '#888'); o.bi = rig ? rig.index(p.bone || rig.names[0]) : 0;
  o.x = a[0]; o.y = a[1]; o.z = a[2]; o.ix = 1 / f[0]; o.iy = 1 / f[1]; o.iz = 1 / f[2]; o.min = Math.min(...f);
  const q = M4.makeRotationFromEuler(EU.set(...(p.rot || [0, 0, 0]))).elements; o.e = [q[0], q[1], q[2], q[4], q[5], q[6], q[8], q[9], q[10]]; // columns = local axes
  const b = p.b || a; o.bx = (b[0] - a[0]) * o.ix; o.by = (b[1] - a[1]) * o.iy; o.bz = (b[2] - a[2]) * o.iz; const l = o.bx ** 2 + o.by ** 2 + o.bz ** 2; o.il = l > 1e-14 ? 1 / l : 0; o.ra = p.ra || 0; o.dr = (p.rb || 0) - o.ra;
  if (o.ell) { const m = Math.max(...f), r = p.rot ? [m, m, m] : f; o.lo = a.map((v, i) => v - r[i]); o.hi = a.map((v, i) => v + r[i]); }
  else { o.lo = a.map((v, i) => Math.min(v - p.ra * f[i], b[i] - p.rb * f[i])); o.hi = a.map((v, i) => Math.max(v + p.ra * f[i], b[i] + p.rb * f[i])); }
  return o;
}

// ---------- skin material ----------
/* A tileable relief map (height, gradient, blotches) made once per kind and mip-mapped, so it never sparkles at a distance
   and costs a few texture reads instead of dozens of noise evaluations. */
const reliefs = {};
function relief(kind, n = quality.level ? 256 : 128) {
  if (reliefs[kind]) return reliefs[kind];
  const H = new Float32Array(n * n), L = new Float32Array(n * n), wrap = (a, m) => a < 0 ? a + m : a >= m ? a - m : a;
  const rnd = (a, b, s) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + s * 974711 | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const table = (m, s) => { const T = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) T[j * m + i] = rnd(i, j, s); return T; };
  const noise = (m, s) => { const T = table(m, s); return (x, y) => { let i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); i = wrap(i, m); j = wrap(j, m); const b = i + 1 === m ? 0 : i + 1, d = j + 1 === m ? 0 : j + 1; return (T[j * m + i] * (1 - u) + T[j * m + b] * u) * (1 - v) + (T[d * m + i] * (1 - u) + T[d * m + b] * u) * v; }; };
  const cells = (m, s, jit) => { const X = table(m, s), Y = table(m, s + 1); return (x, y) => { const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) { const o = wrap(j + r, m) * m + wrap(i + q, m), dx = i + q + .5 + (X[o] - .5) * jit - x, dy = j + r + .5 + (Y[o] - .5) * jit - y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.sqrt(b) - Math.sqrt(a); }; };
  const n8 = noise(8, 3), n8b = noise(8, 9), n4 = noise(4, 7), n9 = noise(9, 8), n21 = noise(21, 8), fine = noise(kind === 'skin' ? 64 : 45, 2), big = cells(kind === 'skin' ? 9 : kind === 'scales' ? 9 : 20, 5, kind === 'scales' ? .55 : 1), small = cells(22, 6, 1);
  const st = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = j / n, o = j * n + i, w = (n8(x * 8, y * 8) - .5) * .9, w2 = (n8b(x * 8, y * 8) - .5) * .9;
    if (kind === 'skin') H[o] = st(0, .22, big(x * 9 + w, y * 9 + w2)) * .5 + st(0, .3, small(x * 22 + w * 2, y * 22 + w2 * 2)) * .3 + fine(x * 64, y * 64) * .2;
    else if (kind === 'scales') H[o] = st(.02, .4, big(x * 9 + w * .3, y * 9 + w2 * .3)) * .8 + fine(x * 45, y * 45) * .2;
    else H[o] = st(0, .5, big(x * 20, y * 20)) * .55 + fine(x * 45, y * 45) * .45; // moist
    L[o] = n4(x * 4, y * 4) * .55 + n9(x * 9, y * 9) * .3 + n21(x * 21, y * 21) * .15; }
  const d = new Uint8Array(n * n * 4), h = (i, j) => H[wrap(j, n) * n + wrap(i, n)];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = (j * n + i) * 4; d[o] = h(i, j) * 255; d[o + 1] = clamp8(127.5 + (h(i + 1, j) - h(i - 1, j)) * 255); d[o + 2] = clamp8(127.5 + (h(i, j + 1) - h(i, j - 1)) * 255); d[o + 3] = L[o / 4] * 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return reliefs[kind] = t;
}
const clamp8 = v => v < 0 ? 0 : v > 255 ? 255 : v;
/* skinMat({ kind:'skin'|'scales'|'moist', size, bump, vary, wetY, sub, ...MeshStandardMaterial options })
   size: metres covered by one repeat of the relief. wetY: world height below which the skin is wet (uniform m.userData.u.uWetY).
   sub: light that seeps through thin wet skin (frogs, gums), 0..1.
   pattern: GLSL `vec3 pattern(vec3 rest, vec3 vertexColour)` that turns the vertex colour into the skin colour per pixel; uniforms: extra. key: cache key for it. */
export function skinMat({ kind = 'skin', size = .3, bump = 1, vary = .3, wetY = -99, sub = 0, pattern, uniforms, key = '', ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, ...o });
  const u = m.userData.u = { uRel: { value: relief(kind) }, uInv: { value: 1 / size }, uBump: { value: bump }, uVary: { value: vary }, uWetY: { value: wetY }, uSub: { value: sub }, ...uniforms };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest,vRn;varying float vWy;').replace('#include <project_vertex>', '#include <project_vertex>\nvRest=position;vRn=normal;vWy=(modelMatrix*vec4(transformed,1.)).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRest,vRn;varying float vWy;uniform sampler2D uRel;uniform float uInv,uBump,uVary,uWetY,uSub;float specularGain=1.;\n${pattern || ''}`)
      .replace('#include <color_fragment>', `${pattern ? 'diffuseColor.rgb=pattern(vRest,vColor);' : '#include <color_fragment>'}
vec3 rw=pow(abs(vRn),vec3(4.));rw/=rw.x+rw.y+rw.z;vec3 rp=vRest*uInv;
vec4 rx=texture2D(uRel,rp.zy),ry=texture2D(uRel,rp.xz),rz=texture2D(uRel,rp.xy);
float rh=dot(rw,vec3(rx.r,ry.r,rz.r)),rb=dot(rw,vec3(texture2D(uRel,rp.zy*.23).a,texture2D(uRel,rp.xz*.23).a,texture2D(uRel,rp.xy*.23).a));
vec3 rg=vec3(0.,rx.b-.5,rx.g-.5)*rw.x+vec3(ry.g-.5,0.,ry.b-.5)*rw.y+vec3(rz.g-.5,rz.b-.5,0.)*rw.z;
diffuseColor.rgb*=1.+uVary*((rb-.5)*2.+(rh-.62)*.55);
float wet=1.-smoothstep(uWetY,uWetY+.07,vWy+(rb-.5)*.09);float under=smoothstep(.0,-.1,vWy);diffuseColor.rgb*=(1.-wet*.42)*(1.-under*.6);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(clamp(roughnessFactor*(1.18-.3*rh),.04,1.),.27,wet*.8);roughnessFactor=mix(roughnessFactor,1.,under);specularGain=1.-under;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition),r1=cross(dy,normal),r2=cross(normal,dx);float dt=dot(dx,r1);
vec3 gr=sign(dt)*(dot(rg,dFdx(vRest))*r1+dot(rg,dFdy(vRest))*r2)*uBump;normal=normalize(abs(dt)*normal-gr);}`)
      
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular*=specularGain;reflectedLight.indirectSpecular*=specularGain;')
      .replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*uSub*.22*pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.);\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'beastskin' + key; return m;
}

// nearest point of the canoe's centre line to (x,z): fills out with [distance, dx, dz] pointing from the canoe to the point
const CANOE = 3.1;
export function fromCanoe(player, x, z, out) {
  const h = player.heading || 0, fx = -Math.sin(h), fz = -Math.cos(h), dx = x - player.pos.x, dz = z - player.pos.z, a = Math.max(-CANOE, Math.min(CANOE, dx * fx + dz * fz)), ex = dx - fx * a, ez = dz - fz * a, l = Math.sqrt(ex * ex + ez * ez) || 1e-3;
  out[0] = l; out[1] = ex / l; out[2] = ez / l; return out;
}

/* Level of detail with a stand-in. `near` is drawn for the main camera only; the cheap `low` mesh does the shadow and the reflection,
   and takes over in the main view when the animal is small on screen. low needs its own material. Returns set(isFar). */
export function standIn(near, low, camera) {
  let far = false; near.layers.set(1); near.castShadow = false; low.visible = true; const m = low.material;
  low.onBeforeRender = (r, s, cam) => { const on = far || cam !== camera; m.colorWrite = m.depthWrite = on; };
  return f => { far = f; near.visible = !f; };
}
// distance corrected for zoom: what matters is size on screen
export const apparent = (d, camera) => d * Math.tan(camera.fov * Math.PI / 360) * (quality.lite ? 2.9 : 1.66);
