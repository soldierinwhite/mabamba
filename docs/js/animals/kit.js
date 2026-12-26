// Modelling kit. Animals are sculpted as smooth unions of simple solids (a signed distance field),
// meshed with surface nets, coloured and skinned from the same solids.
// Convention: metres, +y up, the animal faces +z, its own left is +x, origin on the ground between the feet.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE_GLSL, U, noise2, quality } from '../shared.js';
export { mergeGeometries, noise2 };

const col = c => c instanceof THREE.Color ? c : new THREE.Color(c); // hex/css are sRGB in, linear stored

// ---------- solids ----------
// common options: { color, bone, k: blend radius (m), sub: true to carve away, flat: [sx,sy,sz] squash about the start point }
export const cone = (a, ra, b, rb, o = {}) => ({ t: 0, a, ra, b, rb, ...o });               // round cone (capsule with two radii)
export const ball = (c, r, o = {}) => ({ t: 0, a: c, ra: r, b: c, rb: r, ...o });
export const ell = (c, r, o = {}) => ({ t: 1, c, r, ...o });                                // ellipsoid; o.rot = [x,y,z] euler radians
export const chain = (pts, o = {}) => {                                                    // pts: [[x,y,z,r], ...]; o.bones/o.colors: one per segment (optional)
  const out = [];
  for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i];
    out.push(cone(p.slice(0, 3), p[3], q.slice(0, 3), q[3], { ...o, bone: o.bones ? o.bones[i - 1] : o.bone, color: o.colors ? o.colors[i - 1] : o.color })); }
  return out;
};
export const mirror = prims => prims.flat(9).flatMap(p => { // adds the x-mirrored copy; bone names ending .L become .R
  const m = v => v && [-v[0], v[1], v[2]], q = { ...p, a: m(p.a), b: m(p.b), c: m(p.c) };
  if (p.rot) q.rot = [p.rot[0], -p.rot[1], -p.rot[2]];
  if (p.bone) q.bone = p.bone.replace(/\.L$/, '.R');
  return [p, q];
});

function compile(prims) {
  return prims.flat(9).map(p => {
    const o = { ...p, k: p.k ?? 0.02, col: col(p.color ?? '#888') };
    if (p.t === 1) {
      const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(p.rot || [0, 0, 0]))).transpose().elements;
      const m = Math.min(...p.r), [cx, cy, cz] = p.c, [rx, ry, rz] = p.r;
      o.d = (x, y, z) => { x -= cx; y -= cy; z -= cz;
        const X = e[0] * x + e[4] * y + e[8] * z, Y = e[1] * x + e[5] * y + e[9] * z, Z = e[2] * x + e[6] * y + e[10] * z;
        const A = X / rx, B = Y / ry, C = Z / rz, D = A / rx, E = B / ry, G = C / rz, k0 = Math.sqrt(A * A + B * B + C * C), k1 = Math.sqrt(D * D + E * E + G * G);
        return k0 < 1e-6 ? -m : k0 * (k0 - 1) / k1; };
    } else {
      const f = p.flat || [1, 1, 1], fm = Math.min(...f), [ax, ay, az] = p.a;
      const bx = (p.b[0] - ax) / f[0], by = (p.b[1] - ay) / f[1], bz = (p.b[2] - az) / f[2], l2 = bx * bx + by * by + bz * bz, ra = p.ra, rb = p.rb;
      o.d = (x, y, z) => { x = (x - ax) / f[0]; y = (y - ay) / f[1]; z = (z - az) / f[2];
        const t = l2 < 1e-12 ? 0 : Math.max(0, Math.min(1, (x * bx + y * by + z * bz) / l2));
        x -= bx * t; y -= by * t; z -= bz * t; return (Math.sqrt(x * x + y * y + z * z) - ra - (rb - ra) * t) * fm; };
    }
    return o;
  });
}
function bounds(ps, pad) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const add = (c, r) => { for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c[i] - r[i]); hi[i] = Math.max(hi[i], c[i] + r[i]); } };
  for (const p of ps) if (!p.sub) {
    if (p.t === 1) { const m = Math.max(...p.r); add(p.c, p.rot ? [m, m, m] : p.r); }
    else { const f = p.flat || [1, 1, 1]; add(p.a, f.map(s => s * p.ra)); add(p.b, f.map(s => s * p.rb)); }
  }
  return [lo.map(v => v - pad), hi.map(v => v + pad)];
}
function field(ps, x, y, z) {
  let d = 1e9;
  for (let i = 0; i < ps.length; i++) { const p = ps[i], e = p.d(x, y, z), k = p.k;
    if (p.sub) { const h = Math.max(k - Math.abs(-e - d), 0) / (k || 1); d = Math.max(d, -e) + h * h * k * .25; }
    else { const h = Math.max(k - Math.abs(e - d), 0) / (k || 1); d = Math.min(d, e) - h * h * k * .25; } }
  return d;
}

/* sculpt(prims, { cell, displace, paint, rig, spread })
   cell      grid size in metres. Aim for 15k-45k triangles: roughly (largest dimension) / 110.
   displace  (x,y,z) => metres added to the distance (+ thins, - swells). Keep below ~1.5 cells in size. Wrinkles, scutes, folds.
   paint     (color, x,y,z, nx,ny,nz) => void. Mutate the THREE.Color (linear) for stripes, countershading, spots.
   rig       from makeRig(); vertices are weighted to the bones named on the solids.
   spread    how far bone influence bleeds across joints in metres (default 2.5 cells).
   Returns BufferGeometry with position, normal, color (+ skinIndex, skinWeight). */
export function sculpt(prims, { cell = 0.02, displace, paint, rig, spread, colorSpread } = {}) {
  if (quality.lite) cell *= 1.35;
  const ps = compile(prims), kmax = Math.max(...ps.map(p => p.k)), [lo, hi] = bounds(ps, cell * 2.5 + kmax * .3);
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  if (nx * ny * nz > 9e6) throw new Error(`sculpt: grid ${nx}x${ny}x${nz} too fine, raise cell`);
  const D = new Float32Array(nx * ny * nz), B = 6, hd = B * cell * 0.87, at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const cx = lo[0] + (i + B / 2) * cell, cy = lo[1] + (j + B / 2) * cell, cz = lo[2] + (k + B / 2) * cell;
    let m = 1e9; const ds = ps.map(p => { const d = p.d(cx, cy, cz); if (!p.sub) m = Math.min(m, d); return d; });
    const far = m > hd * 2.2 + kmax * 1.5 + cell * 2;
    const near = far ? null : ps.filter((p, q) => p.sub ? ds[q] < hd * 2.2 + p.k * 2 : ds[q] < m + hd * 4.4 + kmax * 2);
    for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) {
      if (far) { D[at(a, b, c)] = m; continue; }
      const x = lo[0] + a * cell, y = lo[1] + b * cell, z = lo[2] + c * cell;
      let d = field(near, x, y, z); if (displace && Math.abs(d) < cell * 5) d += displace(x, y, z); D[at(a, b, c)] = d;
    }
  }
  // surface nets
  const id = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, X = 0, Y = 0, Z = 0, mask = 0; const o = at(i, j, k);
    const v = [D[o], D[o + 1], D[o + nx], D[o + nx + 1], D[o + nx * ny], D[o + nx * ny + 1], D[o + nx * ny + nx], D[o + nx * ny + nx + 1]];
    for (let q = 0; q < 8; q++) if (v[q] < 0) mask |= 1 << q;
    if (mask === 0 || mask === 255) continue;
    for (let q = 0; q < 8; q++) for (let ax = 1; ax < 8; ax <<= 1) { const r = q | ax; if (r === q) continue;
      if ((v[q] < 0) !== (v[r] < 0)) { const t = v[q] / (v[q] - v[r]); n++;
        X += (q & 1) + (ax === 1 ? t : 0); Y += (q >> 1 & 1) + (ax === 2 ? t : 0); Z += (q >> 2 & 1) + (ax === 4 ? t : 0); } }
    id[o] = P.length / 3; P.push(lo[0] + (i + X / n) * cell, lo[1] + (j + Y / n) * cell, lo[2] + (k + Z / n) * cell);
  }
  const quad = (a, b, c, d, f) => f ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c);
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = at(i, j, k), s = D[o] < 0, y = nx, z = nx * ny;
    if (s !== D[o + 1] < 0) quad(id[o - y - z], id[o - z], id[o], id[o - y], s);
    if (s !== D[o + y] < 0) quad(id[o - 1 - z], id[o - 1], id[o], id[o - z], s);
    if (s !== D[o + z] < 0) quad(id[o - 1 - y], id[o - y], id[o], id[o - 1], s);
  }
  const nv = P.length / 3, pos = new Float32Array(P), nor = new Float32Array(nv * 3), cs = new Float32Array(nv * 3), si = rig && new Uint16Array(nv * 4), sw = rig && new Float32Array(nv * 4);
  let close = ps; const F = (x, y, z) => field(close, x, y, z) + (displace ? displace(x, y, z) : 0), e = cell * .7, sp = spread ?? cell * 2.5, csp = colorSpread ?? cell * 1.2, c = new THREE.Color();
  const solid = ps.filter(p => !p.sub);
  for (let v = 0; v < nv; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let m = 1e9; const all = ps.map(p => { const d = p.d(x, y, z); if (!p.sub && d < m) m = d; return d; }), reach = kmax * 1.5 + e * 3; close = ps.filter((p, q) => all[q] < (p.sub ? p.k * 1.5 + e * 3 : m + reach)); // only solids that can touch this vertex
    let gx = F(x + e, y, z) - F(x - e, y, z), gy = F(x, y + e, z) - F(x, y - e, z), gz = F(x, y, z + e) - F(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1;
    gx /= l; gy /= l; gz /= l; nor[v * 3] = gx; nor[v * 3 + 1] = gy; nor[v * 3 + 2] = gz;
    const ds = all.filter((_, q) => !ps[q].sub);
    let r = 0, g = 0, b = 0, w = 0; const bw = {};
    for (let q = 0; q < solid.length; q++) { const dd = ds[q] - m;
      const wc = Math.exp(-dd / csp); if (wc > 1e-3) { r += solid[q].col.r * wc; g += solid[q].col.g * wc; b += solid[q].col.b * wc; w += wc; }
      if (rig) { const wb = Math.exp(-dd / sp); if (wb > 1e-3) { const n = solid[q].bone || rig.names[0]; bw[n] = Math.max(bw[n] || 0, wb); } } }
    c.setRGB(r / w, g / w, b / w); if (paint) paint(c, x, y, z, gx, gy, gz);
    cs[v * 3] = c.r; cs[v * 3 + 1] = c.g; cs[v * 3 + 2] = c.b;
    if (rig) { const top = Object.entries(bw).sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, t) => a + t[1], 0);
      top.forEach(([n, wt], q) => { si[v * 4 + q] = rig.index(n); sw[v * 4 + q] = wt / s; }); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(cs, 3));
  if (rig) { geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
  geo.setIndex(I); return geo;
}

// ---------- rig ----------
/* makeRig({ hips:{at:[x,y,z]}, neck:{at,parent:'hips'}, ... })  joints at rest positions in model space, parents listed first.
   rig.b.neck is the THREE.Bone: animate .rotation (rest = 0) and .position (rest in rig.rest.neck). mirror:true on a '.L' joint also makes '.R'. */
export function makeRig(def) {
  const all = {}; for (const [n, d] of Object.entries(def)) { all[n] = d;
    if (d.mirror) all[n.replace(/\.L$/, '.R')] = { ...d, at: [-d.at[0], d.at[1], d.at[2]], parent: d.parent?.replace(/\.L$/, '.R') }; }
  const names = Object.keys(all), b = {}, rest = {};
  for (const n of names) { const o = new THREE.Bone(), d = all[n], p = d.parent && all[d.parent]; o.name = n;
    if (d.parent && !b[d.parent]) throw new Error(`rig: ${n} listed before its parent ${d.parent}`);
    o.position.set(...d.at); if (p) { o.position.sub(new THREE.Vector3(...p.at)); b[d.parent].add(o); }
    b[n] = o; rest[n] = o.position.clone(); }
  const root = b[names[0]]; for (const n of names) if (!all[n].parent && b[n] !== root) throw new Error(`rig: only one root allowed (${n})`);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(names.map(n => b[n]));
  return { names, b, rest, root, skeleton, index: n => { const i = names.indexOf(n); if (i < 0) throw new Error('rig: no bone ' + n); return i; } };
}
// Weight every vertex of a plain geometry (feathers, claws, horns, eyes) to one bone
export function toBone(geo, rig, bone) {
  const n = geo.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), b = rig.index(bone);
  for (let i = 0; i < n; i++) { si[i * 4] = b; sw[i * 4] = 1; }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return geo;
}
export function tint(geo, color) { // give a plain geometry one vertex colour
  const n = geo.attributes.position.count, a = new Float32Array(n * 3), c = col(color); for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
}
// Skinned mesh bound to the rig. Add the first one's rig.root to your group ONCE (group.add(rig.root)).
export function skinned(geo, rig, mat) {
  const m = new THREE.SkinnedMesh(geo, mat); m.bind(rig.skeleton, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
}

// ---------- feathers ----------
/* feathers(list, rig?)  one merged geometry of curved, double-sided vanes with a rachis ridge.
   each: { at:[x,y,z] root, dir:[..] towards the tip, up:[..] the outward face normal, len, wid,
           color, tip (tip colour), edge (rim colour), curl (metres the tip droops against up), cup (0..1 cross curve), point (0 round .. 1 sharp), seg (length segments, default 5), bone }
   Use hundreds for wings, tails, crests, mantles, shaggy coats. About 4*seg triangles each. */
export function feathers(list, rig) {
  const P = [], N = [], C = [], I = [], SI = [], SW = [], v = () => new THREE.Vector3();
  const c0 = new THREE.Color(), c1 = new THREE.Color(), ce = new THREE.Color(), c = new THREE.Color();
  for (const f of list) {
    const d = v().fromArray(f.dir).normalize(), u = v().fromArray(f.up || [0, 1, 0]); u.addScaledVector(d, -u.dot(d)).normalize(); const s = v().crossVectors(u, d);
    const seg = f.seg || 5, base = P.length / 3, pt = f.point ?? .4, curl = f.curl || 0, cup = f.cup ?? .25;
    c0.copy(col(f.color || '#888')); c1.copy(col(f.tip || f.color || '#888')); ce.copy(col(f.edge || f.tip || f.color || '#888'));
    for (let i = 0; i <= seg; i++) { const t = i / seg, w = f.wid * .5 * Math.pow(Math.sin(Math.PI * Math.min(1, .12 + t * .88 * (1 - pt * .12))), .55 + pt * .7) * (i === seg ? .12 : 1);
      for (let j = -1; j <= 1; j++) {
        const p = v().fromArray(f.at).addScaledVector(d, f.len * t).addScaledVector(s, w * j).addScaledVector(u, -curl * t * t - Math.abs(j) * cup * w * .6);
        const n = u.clone().addScaledVector(s, j * cup * .9).addScaledVector(d, curl / f.len * 2 * t).normalize();
        P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z);
        c.copy(c0).lerp(c1, Math.max(0, t * 1.5 - .5)); if (j) c.lerp(ce, .65); else c.multiplyScalar(.82); C.push(c.r, c.g, c.b);
        if (rig) { SI.push(rig.index(f.bone || rig.names[0]), 0, 0, 0); SW.push(1, 0, 0, 0); }
      }
      if (i) for (let j = 0; j < 2; j++) { const a = base + (i - 1) * 3 + j; I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
    }
  }
  const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k));
  A('position', P, 3); A('normal', N, 3); A('color', C, 3); if (rig) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(SI), 4)); A('skinWeight', SW, 4); }
  g.setIndex(I); return g;
}

// ---------- materials ----------
/* hide({ detail, scale, bump, vary, roughness, wetY, ...MeshPhysicalMaterial options })
   Vertex-coloured PBR surface with procedural detail fixed to the rest pose.
   detail: 'skin' (fine wrinkles + pores), 'scales' (reptile plates), 'down' (soft overlapping body feathers), 'hair' (short directional coat), 'smooth' (bill, horn, wet frog)
   scale: size of the detail in metres (e.g. 0.02). bump: 0..1.5. vary: 0..1 brightness mottling. wetY: world height below which it looks wet and dark. side: THREE.DoubleSide for feathers. */
const KIND = { smooth: 0, skin: 1, scales: 2, down: 3, hair: 4 };
export function hide({ detail = 'skin', scale = 0.02, bump = 0.6, vary = 0.25, wetY = -99, sheen = 0, ...o } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, ...o });
  if (sheen) { m.sheen = sheen; m.sheenRoughness = .5; m.sheenColor = new THREE.Color(.5, .5, .5); }
  const u = m.userData.u = { uScale: { value: 1 / scale }, uBump: { value: bump }, uVary: { value: vary }, uWetY: { value: wetY } };
  m.defines = { ...m.defines, KIND: KIND[detail] };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;varying vec3 vWp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRest=position;vWp=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRest;varying vec3 vWp;uniform float uScale,uBump,uVary,uWetY;${NOISE_GLSL}
float cell3(vec3 p){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z);vec3 o=vec3(h31(i+g),h31(i+g+17.3),h31(i+g+41.7));float d=length(g+o*.8-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}
float relief(vec3 p){
#if KIND==1
 return fbm3(p*vec3(1.,2.2,1.))*.7+smoothstep(0.,.35,cell3(p*1.6))*.35;
#elif KIND==2
 return smoothstep(0.,.3,cell3(p))*.8+vn3(p*3.)*.15;
#elif KIND==3
 vec3 q=p*vec3(1.,.6,.45);return smoothstep(0.,.5,cell3(q))*.5+vn3(vec3(p.x*7.,p.y*1.2,p.z*.8))*.4;
#elif KIND==4
 return vn3(vec3(p.x*3.,p.y*.7,p.z*.45)+fbm3(p*.2)*2.)*.6+vn3(vec3(p.x*8.,p.y*1.6,p.z*.9))*.4;
#else
 return fbm3(p)*.3;
#endif
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float rlf=relief(vRest*uScale);float detFade=1.-smoothstep(.35,1.4,length(fwidth(vRest))*uScale);
diffuseColor.rgb*=1.+uVary*((fbm3(vRest*uScale*.23)-.5)*1.2+(rlf-.5)*.9*detFade);
float wet=1.-smoothstep(uWetY,uWetY+.05,vWp.y+(vn3(vRest*uScale*.5)-.5)*.05);diffuseColor.rgb*=1.-wet*.45;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor*(1.08-.25*rlf*detFade),.12,wet*.85);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);vec2 dh=vec2(dFdx(rlf),dFdy(rlf))*uBump*detFade/uScale*.55;vec3 r1=cross(dy,normal),r2=cross(normal,dx);float dt=dot(dx,r1);vec3 gr=sign(dt)*(dh.x*r1+dh.y*r2);normal=normalize(abs(dt)*normal-gr);}`);
  };
  m.customProgramCacheKey = () => 'hide' + KIND[detail];
  return m;
}

/* fur(mesh, { length, layers, density, comb:[x,y,z], color, tip, bald })
   Shell fur over a skinned or plain mesh made with sculpt(). Adds the shells to mesh.parent-to-be: returns a Group-free array; add each with group.add.
   length metres. density strands per metre (e.g. 700 for a 0.7 m animal). comb: rest-space direction the hair lies along (default back and down).
   tip: colour multiplier at the tips (default 1.35). bald: (x,y,z,vertexColor)=>0..1 length factor (0 on nose, eyelids, hands).
   Returned array has .lod(distance): call it every frame or so; shells switch off when far. */
export function fur(mesh, { length = 0.02, layers = 14, density = 600, comb = [0, -0.5, -0.8], tip = 1.35, bald, roughness = 0.85 } = {}) {
  const g = mesh.geometry, n = g.attributes.position.count, len = new Float32Array(n), p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < n; i++) len[i] = bald ? bald(p.getX(i), p.getY(i), p.getZ(i), new THREE.Color(c.getX(i), c.getY(i), c.getZ(i))) : 1;
  g.setAttribute('aFur', new THREE.BufferAttribute(len, 1));
  const shells = [];
  for (let L = 1; L <= layers; L++) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness }), h = L / layers;
    const u = { uH: { value: h }, uLen: { value: length }, uDen: { value: density }, uComb: { value: new THREE.Vector3(...comb) }, uTip: { value: tip }, uTime: U.uTime };
    m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFur;uniform float uH,uLen,uTime;uniform vec3 uComb;varying vec3 vRest;varying float vFur;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vRest=position;vFur=aFur;vec3 cb=uComb-objectNormal*dot(uComb,objectNormal);
transformed+=(normalize(normal)*uH*(1.-.35*uH*length(cb))+cb*uH*uH*.9+vec3(sin(uTime*1.3+position.z*9.),0.,cos(uTime*1.1+position.x*9.))*.05*uH*uH)*uLen*aFur;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest;varying float vFur;uniform float uH,uDen,uTip;${NOISE_GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
{vec3 q=vRest*uDen;vec3 i=floor(q),f=fract(q)-.5;float r=h31(i);float clump=vn3(vRest*uDen*.12);
float hgt=(.35+.65*r)*(.6+.55*clump);if(vFur<.05||uH>hgt||length(f)>.72*(1.-uH/hgt*.75))discard;
diffuseColor.rgb*=mix(.5,uTip,uH)*(.82+.36*r);}`); };
    m.customProgramCacheKey = () => 'furshell';
    let s; if (mesh.isSkinnedMesh) { s = new THREE.SkinnedMesh(g, m); s.bind(mesh.skeleton, mesh.bindMatrix); } else { s = new THREE.Mesh(g, m); }
    s.receiveShadow = true; s.castShadow = false; s.frustumCulled = false; s.layers.set(1); shells.push(s);
  }
  shells.lod = d => shells.forEach((s, i) => { s.visible = d < 18 || (d < 45 && i % 2 === 1) || (d < 80 && i % 5 === 4); });
  return shells;
}

/* eye(r, { iris, pupil:'round'|'slit'|'bar', pupilSize 0..1, rim })  a wet eyeball Group looking along +z with a catch-light. */
export function eye(r, { iris = '#5a3a18', pupil = 'round', pupilSize = 0.45, rim = '#0a0806' } = {}) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), c = new THREE.Color(iris);
  x.fillStyle = rim; x.fillRect(0, 0, 128, 128);
  const g = x.createRadialGradient(64, 64, 8, 64, 64, 54); g.addColorStop(0, '#' + c.clone().multiplyScalar(1.5).getHexString()); g.addColorStop(.75, '#' + c.getHexString()); g.addColorStop(1, rim);
  x.fillStyle = g; x.beginPath(); x.arc(64, 64, 54, 0, 7); x.fill();
  x.globalAlpha = .25; x.strokeStyle = '#fff'; for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; x.beginPath(); x.moveTo(64 + Math.cos(a) * 22, 64 + Math.sin(a) * 22); x.lineTo(64 + Math.cos(a + .05) * 46, 64 + Math.sin(a + .05) * 46); x.stroke(); } x.globalAlpha = 1;
  x.fillStyle = '#020202'; x.beginPath(); const s = 54 * pupilSize; x.ellipse(64, 64, pupil === 'slit' ? s * .28 : pupil === 'bar' ? s * 1.3 : s, pupil === 'slit' ? s * 1.6 : pupil === 'bar' ? s * .5 : s, 0, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.arc(46, 44, 8, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(80, 84, 5, 0, 7); x.fill();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const geo = new THREE.SphereGeometry(r, 24, 18), p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) { const f = p.getZ(i) > -r * .2 ? .5 / (r * .98) : 9; uv.setXY(i, .5 + THREE.MathUtils.clamp(p.getX(i) * f, -.5, .5), .5 + THREE.MathUtils.clamp(p.getY(i) * f, -.5, .5)); }
  return new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: tex, roughness: .08, clearcoat: 1, clearcoatRoughness: .03 }));
}

// ---------- motion helpers ----------
export const wob = (t, f, ph = 0) => Math.sin(t * f + ph) * .6 + Math.sin(t * f * 1.73 + ph * 2.1) * .4;      // organic -1..1
export function blinker(seed = 0, every = 4) { let next = 1 + seed % 3, t0 = -9; return t => { if (t > next) { t0 = t; next = t + every * (.5 + Math.random()); } const u = (t - t0) / .16; return u < 1 ? Math.sin(u * Math.PI) : 0; }; } // 0 open .. 1 shut
/* two-bone IK for a leg in its local yz plane: returns [hip, knee] rotation.x. bend +1 knee forward (mammal fore/knee), -1 bird ankle back.
   dy (negative = down) and dz are the foot target relative to the hip; a, b the segment lengths; assumes the rest leg points straight down. */
export function legIK(dy, dz, a, b, bend = 1) {
  const D = Math.min(Math.hypot(dy, dz), (a + b) * .9995), k = Math.acos(THREE.MathUtils.clamp((a * a + b * b - D * D) / (2 * a * b), -1, 1)), h = Math.acos(THREE.MathUtils.clamp((a * a + D * D - b * b) / (2 * a * D), -1, 1));
  return [Math.atan2(-dz, -dy) - h * bend, (Math.PI - k) * bend];
}
