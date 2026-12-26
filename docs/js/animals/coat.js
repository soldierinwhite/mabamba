// Fur and leg tools shared by the mammals (otter.js, sitatunga.js, colobus.js).
// Each animal is four draw calls: body (skin, claws, horns, ears), instanced fur shells, hair blades, eyes.
import * as THREE from 'three';
import { NOISE_GLSL, U, clamp, damp, quality } from '../shared.js';
import { mergeGeometries, eye } from './kit.js';
import { sculpt, eyeBall } from './beastkit.js';                          // the fast sculptor: same options as kit.sculpt

const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _m = new THREE.Matrix4();
export const LV = (a, b, c) => [a, b, c][quality.level];                 // pick a value by quality level

// ---------- geometry ----------
export { sculpt };
/* Give a sculpted geometry its coat: comb(x,y,z) -> direction the hair lies, len(x,y,z,color) -> 0..1 fur length, rough, hair 0..1 (number or function; above 1 on a shell geometry = that much finer fur) */
export function coat(geo, { comb = () => [0, -.4, -1], len = () => 1, rough = .8, hair = 1 } = {}) {
  const p = geo.attributes.position, nr = geo.attributes.normal, c = geo.attributes.color, n = p.count, C = new Float32Array(n * 4), M = new Float32Array(n * 2), k = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i); k.setRGB(c.getX(i), c.getY(i), c.getZ(i));
    _a.fromArray(comb(x, y, z)); _b.fromBufferAttribute(nr, i); _a.addScaledVector(_b, -_a.dot(_b)); if (_a.lengthSq() < 1e-6) _a.set(0, -1, 0); _a.normalize();
    C[i * 4] = _a.x; C[i * 4 + 1] = _a.y; C[i * 4 + 2] = _a.z; C[i * 4 + 3] = len(x, y, z, k);
    M[i * 2] = typeof rough === 'function' ? rough(x, y, z, k) : rough; M[i * 2 + 1] = typeof hair === 'function' ? hair(x, y, z, k) : hair;
  }
  geo.setAttribute('aComb', new THREE.BufferAttribute(C, 4)); geo.setAttribute('aMat', new THREE.BufferAttribute(M, 2)); geo.deleteAttribute('uv'); return geo;
}
// a copy of a sculpted geometry with other colours: fn(color, x, y, z). Two sexes or ages can share one sculpting this way
export function repaint(geo, fn) {
  const g = geo.clone(), p = g.attributes.position, c = g.attributes.color, k = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(k, p.getX(i), p.getY(i), p.getZ(i)); c.setXYZ(i, k.r, k.g, k.b); } return g;
}
// A coarse copy for when the animal is only a few pixels tall: vertices that fall in the same cube of `size` metres melt into one
export function melt(geo, size) {
  const at = geo.attributes, p = at.position, n = p.count, key = new Map(), to = new Uint32Array(n), first = [], P = [], N = [], W = [];
  for (let i = 0; i < n; i++) {
    const k = (Math.floor(p.getX(i) / size) + 512) + 1024 * ((Math.floor(p.getY(i) / size) + 512) + 1024 * (Math.floor(p.getZ(i) / size) + 512)); let c = key.get(k);
    if (c === undefined) { key.set(k, c = first.length); first.push(i); P.push(0, 0, 0); N.push(0, 0, 0); W.push(0); }
    to[i] = c; P[c * 3] += p.getX(i); P[c * 3 + 1] += p.getY(i); P[c * 3 + 2] += p.getZ(i); N[c * 3] += at.normal.getX(i); N[c * 3 + 1] += at.normal.getY(i); N[c * 3 + 2] += at.normal.getZ(i); W[c]++;
  }
  const g = new THREE.BufferGeometry(), ix = geo.index.array, I = [];
  for (const [name, a] of Object.entries(at)) { const A = new a.array.constructor(first.length * a.itemSize); first.forEach((v, c) => { for (let q = 0; q < a.itemSize; q++) A[c * a.itemSize + q] = a.array[v * a.itemSize + q]; }); g.setAttribute(name, new THREE.BufferAttribute(A, a.itemSize, a.normalized)); }
  first.forEach((_, c) => { const l = Math.hypot(N[c * 3], N[c * 3 + 1], N[c * 3 + 2]); g.attributes.position.setXYZ(c, P[c * 3] / W[c], P[c * 3 + 1] / W[c], P[c * 3 + 2] / W[c]); if (l > .01) g.attributes.normal.setXYZ(c, N[c * 3] / l, N[c * 3 + 1] / l, N[c * 3 + 2] / l); });
  for (let i = 0; i < ix.length; i += 3) { const a = to[ix[i]], b = to[ix[i + 1]], c = to[ix[i + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  g.setIndex(I); return g;
}
export const bare = (geo, rough = .5) => coat(geo, { len: () => 0, rough, hair: 0 });   // skin, claw, horn: no fur
export const merge = list => mergeGeometries(list.flat(9).map(g => { if (g.attributes.uv) g.deleteAttribute('uv'); return g; }));
// Sculpt one side only: returns the mirrored copy with .L bones swapped for .R (saves half the sculpting time)
export function flip(geo, rig) {
  const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal, s = g.attributes.skinIndex, ix = g.index.array, map = rig.names.map(k => rig.names.indexOf(k.replace(/\.L$/, '.R')));
  for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); for (let k = 0; k < 4; k++) s.array[i * 4 + k] = map[s.array[i * 4 + k]]; }
  if (g.attributes.aComb) { const c = g.attributes.aComb; for (let i = 0; i < c.count; i++) c.setX(i, -c.getX(i)); }
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } return g;
}
// tube along points [[x,y,z,r],...]; ridge(u, ang) scales the radius. Used for horns, tails, claws.
export function tube(pts, { sides = 8, ridge, color, rig, bone } = {}) {
  const P = [], N = [], C = [], I = [], n = pts.length, f = V(), s = V(), u = V(), p = V(), prev = V().set(0, 1, .01);
  for (let i = 0; i < n; i++) {
    f.fromArray(pts[Math.min(n - 1, i + 1)]).sub(_a.fromArray(pts[Math.max(0, i - 1)])).normalize();
    prev.addScaledVector(f, -prev.dot(f)).normalize(); u.copy(prev); s.crossVectors(f, u);
    const t = i / (n - 1), c = color(t);
    for (let j = 0; j < sides; j++) { const a = j / sides * Math.PI * 2, r = pts[i][3] * (ridge ? ridge(t, a) : 1); _b.copy(s).multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a));
      p.fromArray(pts[i]).addScaledVector(_b, r); P.push(p.x, p.y, p.z); N.push(_b.x, _b.y, _b.z); C.push(c.r, c.g, c.b); }
    if (i) for (let j = 0; j < sides; j++) { const a = (i - 1) * sides + j, b = (i - 1) * sides + (j + 1) % sides; I.push(a, b, a + sides, b, b + sides, a + sides); }
  }
  return finish(P, N, C, I, rig, bone, !!ridge);
}
function finish(P, N, C, I, rig, bone, renormal) {
  const g = new THREE.BufferGeometry(), A = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s)), n = P.length / 3;
  A('position', P, 3); A('normal', N, 3); A('color', C, 3); g.setIndex(I); if (renormal) g.computeVertexNormals();
  if (rig) { const q = new Uint16Array(n * 4), w = new Float32Array(n * 4), b = rig.index(bone); for (let i = 0; i < n; i++) { q[i * 4] = b; w[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(q, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); }
  return g;
}
/* A cupped, leaf-shaped ear with a thin rim. at root, dir to the tip, face the way the opening looks. Closed shell: inside and back have their own colours. */
export function earShape({ at, dir, face, len, wid, cup = .5, inner, outer, rim, rig, bone, seg = 9, round = .5 }) {
  const P = [], N = [], C = [], I = [], d = V().fromArray(dir).normalize(), f = V().fromArray(face); f.addScaledVector(d, -f.dot(d)).normalize(); const s = V().crossVectors(d, f), ci = new THREE.Color(inner), co = new THREE.Color(outer), cr = new THREE.Color(rim ?? outer), c = new THREE.Color(), J = 8;
  for (let side = 0; side < 2; side++) for (let i = 0; i <= seg; i++) for (let j = 0; j <= J; j++) {
    const t = i / seg, u = j / J * 2 - 1, w = wid * .5 * Math.pow(Math.sin(Math.PI * Math.min(.985, .16 + t * .84)), round) * (1 - .15 * t), th = .035 * wid * (1 - Math.abs(u)) * (side ? -1 : 1);
    _a.fromArray(at).addScaledVector(d, len * t).addScaledVector(s, w * u * (1 - .25 * u * u * cup)).addScaledVector(f, w * cup * (u * u * 1.3 - .75) * (1 - t * .55) + th - len * .06 * t * t);
    P.push(_a.x, _a.y, _a.z); _b.copy(f).multiplyScalar(side ? -1 : 1).addScaledVector(s, -u * cup * 1.3 * (side ? -1 : 1)).normalize(); N.push(_b.x, _b.y, _b.z);
    const e = Math.max(Math.abs(u) ** 5, t ** 9); c.copy(side ? co : ci).lerp(cr, e); if (!side) c.multiplyScalar(.45 + .55 * Math.min(1, t * 1.6 + Math.abs(u) * .4)); C.push(c.r, c.g, c.b);
    if (i < seg && j < J) { const a = side * (seg + 1) * (J + 1) + i * (J + 1) + j, b = a + J + 1; side ? I.push(a, b, a + 1, b, b + 1, a + 1) : I.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  return finish(P, N, C, I, rig, bone, false);
}
// Both eyeballs as one skinned draw call, plus eyelid caps for the body mesh. eyes: [{ at, dir, bone, lid }]
export function eyePair(rig, list, r, opt) {
  const e = eye(r, opt), geos = [], lids = [];
  for (const o of list) {
    const d = V().fromArray(o.dir).normalize(), q = _m.lookAt(d, _a.set(0, 0, 0), _b.set(0, 1, 0)).clone();
    const g = eyeBall(r).applyMatrix4(q).translate(...o.at); weigh(g, rig, o.bone); geos.push(g);
    const l = new THREE.SphereGeometry(r * 1.09, LV(10, 14, 16), LV(5, 6, 8), 0, Math.PI * 2, 0, 1.25).rotateX(-(o.open ?? .55)).applyMatrix4(q).translate(...o.at), n = l.attributes.position.count, C = new Float32Array(n * 3), c = new THREE.Color(o.color ?? '#1a120c');
    for (let i = 0; i < n; i++) c.toArray(C, i * 3); l.setAttribute('color', new THREE.BufferAttribute(C, 3)); weigh(l, rig, o.lid); lids.push(bare(l, .6));
    const lo = new THREE.SphereGeometry(r * 1.07, LV(9, 12, 14), LV(3, 4, 5), 0, Math.PI * 2, Math.PI - (o.low ?? 1.0), o.low ?? 1.0).rotateX(o.lowTilt ?? .22).applyMatrix4(q).translate(...o.at), m = lo.attributes.position.count, D = new Float32Array(m * 3);
    for (let i = 0; i < m; i++) c.toArray(D, i * 3); lo.setAttribute('color', new THREE.BufferAttribute(D, 3)); weigh(lo, rig, o.bone); lids.push(bare(lo, .6));
  }
  const axes = list.map(o => V().crossVectors(_a.set(0, 1, 0), _b.fromArray(o.dir)).normalize());
  return { geo: mergeGeometries(geos), mat: e.material, lids, blink(k) { list.forEach((o, i) => rig.b[o.lid].quaternion.setFromAxisAngle(axes[i], k * (o.shut ?? 1.15))); } };
}
function weigh(g, rig, bone) { const n = g.attributes.position.count, q = new Uint16Array(n * 4), w = new Float32Array(n * 4), b = rig.index(bone); for (let i = 0; i < n; i++) { q[i * 4] = b; w[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(q, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); return g; }

/* Hair blades: real tapered strands rooted on a coated geometry, in random order so that drawing the first part thins them evenly.
   each(x,y,z,n:Vector3,color) -> null | { len, wid, lift 0..1, color?, dir?:[x,y,z], soft 0..1 } ; weight(x,y,z) relative density */
export function blades(geo, count, rand, each, { seg = 2, weight, extra = [] } = {}) {
  const p = geo.attributes.position, nr = geo.attributes.normal, cc = geo.attributes.color, cb = geo.attributes.aComb, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, ix = geo.index.array, nt = ix.length / 3, acc = new Float32Array(nt); let sum = 0;
  for (let i = 0; i < nt; i++) { const a = ix[i * 3], b = ix[i * 3 + 1], c = ix[i * 3 + 2]; _a.fromBufferAttribute(p, a); _b.fromBufferAttribute(p, b).sub(_a); _c.fromBufferAttribute(p, c).sub(_a); let w = _b.cross(_c).length();
    if (weight) w *= weight((p.getX(a)), p.getY(a), p.getZ(a)); sum += w; acc[i] = sum; }
  const P = [], N = [], C = [], R = [], S = [], SI = [], SW = [], I = [], at = V(), n = V(), d = V(), s = V(), col = new THREE.Color();
  const put = (o, idx, wts) => {
    const base = P.length / 3, lift = o.lift ?? .3, L = o.len, dark = o.dark ?? .6;
    for (let i = 0; i <= seg; i++) { const t = i / seg, w = o.wid * .5 * (i === seg ? 0 : t < .3 ? .75 + t : 1.1 - t * .5), h = L * lift * (t - .55 * t * t), q = L * t * (1 - lift * .3), g = i === seg ? 1 : 2;
      for (let j = 0; j < g; j++) { P.push(at.x + d.x * q + n.x * h, at.y + d.y * q + n.y * h, at.z + d.z * q + n.z * h); N.push(n.x + d.x * .25 * t, n.y + d.y * .25 * t, n.z + d.z * .25 * t); const k = dark + (1.12 - dark) * t; C.push(col.r * k, col.g * k, col.b * k);
        R.push(at.x, at.y, at.z, t * (o.soft ?? .3)); const e = j ? w : -w; S.push(s.x * e, s.y * e, s.z * e); for (let k = 0; k < 4; k++) { SI.push(idx[k]); SW.push(wts[k]); } }
      if (i) { const a = base + (i - 1) * 2; i === seg ? I.push(a, a + 1, a + 2) : I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  };
  for (const o of extra) { at.fromArray(o.at); d.fromArray(o.dir).normalize(); n.fromArray(o.up || [0, 1, 0]); n.addScaledVector(d, -n.dot(d)).normalize(); s.crossVectors(n, d); col.set(o.color); put({ dark: 1, ...o }, [o.index, 0, 0, 0], [1, 0, 0, 0]); }
  for (let q = 0; q < count; q++) {
    const r = rand() * sum; let lo = 0, hi = nt - 1; while (lo < hi) { const m = (lo + hi) >> 1; acc[m] < r ? lo = m + 1 : hi = m; }
    let u = rand(), v = rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const a = ix[lo * 3], b = ix[lo * 3 + 1], c = ix[lo * 3 + 2], w = 1 - u - v, f = (A, k) => A.array[a * A.itemSize + k] * w + A.array[b * A.itemSize + k] * u + A.array[c * A.itemSize + k] * v;
    if (f(cb, 3) < .08) continue;
    at.set(f(p, 0), f(p, 1), f(p, 2)); n.set(f(nr, 0), f(nr, 1), f(nr, 2)).normalize(); col.setRGB(f(cc, 0), f(cc, 1), f(cc, 2));
    const o = each(at.x, at.y, at.z, n, col); if (!o) continue; if (o.color) col.set(o.color);
    if (o.dir) d.fromArray(o.dir).normalize(); else d.set(f(cb, 0), f(cb, 1), f(cb, 2));
    if (!o.free) d.addScaledVector(n, -d.dot(n)); d.x += (rand() - .5) * .34; d.y += (rand() - .5) * .34; d.z += (rand() - .5) * .34; d.normalize();
    s.crossVectors(n, d).normalize(); _a.copy(n).multiplyScalar((rand() - .5) * 1.5); s.add(_a).normalize(); { const y = o.vary ?? .5; col.multiplyScalar(.97 + (rand() - .5) * y); }
    const k = w > u && w > v ? a : u > v ? b : c; if (!o.free) at.addScaledVector(n, -o.len * (o.sink ?? .03));
    put(o, si.array.subarray(k * 4, k * 4 + 4), sw.array.subarray(k * 4, k * 4 + 4));
  }
  const g = new THREE.BufferGeometry(), A = (k, a, z) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), z));
  A('position', P, 3); A('normal', N, 3); A('color', C, 3); A('aRoot', R, 4); A('aSide', S, 3); A('skinWeight', SW, 4); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(SI), 4)); g.setIndex(I);
  g.userData.min = extra.length * (seg * 2 - 1) * 3; return g;
}

// ---------- materials ----------
// Kajiya-Kay highlight along the hair and light glowing through the fringe when the sun is behind the animal
const HAIRLIGHT = /* glsl */`#include <lights_fragment_begin>
#if NUM_DIR_LIGHTS > 0
{vec3 hT=normalize(vTan+vec3(1e-5)),hL=directLight.direction,hV=geometryViewDir;float hth=dot(hT,normalize(hL+hV));float hs=sqrt(max(0.,1.-hth*hth));
float hw=smoothstep(-.15,.7,dot(geometryNormal,hL))*vHair;
reflectedLight.directSpecular+=directLight.color*hw*(uSheen*pow(hs,mix(46.,110.,uWet))+diffuseColor.rgb*.32*pow(hs,10.));
float hb=pow(clamp(dot(-hV,hL)*.5+.5,0.,1.),3.)*pow(1.-clamp(abs(dot(geometryNormal,hV)),0.,1.),2.);
reflectedLight.directDiffuse+=directLight.color*hb*uRim*vHair*(diffuseColor.rgb+.02);}
#endif`;
const WETGLSL = /* glsl */`float wl=max(uWet,(1.-smoothstep(0.,.07,vWy+(vn3(vRest*38.)-.5)*.07))*uWater);`;
const VHEAD = '#include <common>\nvarying vec3 vRest,vTan;varying float vWy,vHair;';
const FHEAD = `#include <common>\nvarying vec3 vRest,vTan;varying float vWy,vHair;uniform float uWet,uWater,uRim,uTime;uniform vec3 uSheen;${NOISE_GLSL}`;
// uniforms shared by the three fur materials of one animal
export const furUniforms = ({ sheen = [.05, .045, .04], rim = 1.2, scale = 90, wet = 0, water = 1, length = .02, density = 500, tip = 1.3 } = {}) => ({
  uWet: { value: wet }, uWater: { value: water }, uRim: { value: rim }, uSheen: { value: new THREE.Vector3(...sheen) }, uTime: U.uTime, uScale: { value: scale },
  uLen: { value: length }, uDen: { value: density }, uTip: { value: tip }, uLayers: { value: 12 }, uFlow: { value: new THREE.Vector3(0, -1, 0) }, uWide: { value: 1 } });

function bodyMat(u) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', VHEAD + 'varying float vRo;varying vec3 vCb;attribute vec4 aComb;attribute vec2 aMat;')
      .replace('#include <project_vertex>', `#include <project_vertex>
vRest=position;vCb=aComb.xyz;vRo=aMat.x;vHair=aMat.y;vec4 tn=vec4(aComb.xyz,0.);
#ifdef USE_SKINNING
tn=skinMatrix*tn;
#endif
vTan=(modelViewMatrix*tn).xyz;vWy=(modelMatrix*vec4(transformed,1.)).y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FHEAD + `varying float vRo;varying vec3 vCb;uniform float uScale;
float strands(vec3 p,vec3 c){vec3 w=c*c;w*=w;w/=w.x+w.y+w.z+1e-4;return vn3(p*vec3(.12,1.,1.))*w.x+vn3(p*vec3(1.,.12,1.))*w.y+vn3(p*vec3(1.,1.,.12))*w.z;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${WETGLSL}vec3 q=vRest*uScale;float fd=1.-smoothstep(.25,1.1,length(fwidth(vRest))*uScale);
float rl=strands(q*2.6,vCb)*.62+strands(q*6.,vCb)*.38;float rlf=mix(vn3(q*.55)*.5+.25,rl,vHair*fd);
diffuseColor.rgb*=1.+vHair*((rlf-.5)*1.5+(vn3(vRest*uScale*.16)-.5)*.35)+(1.-vHair)*(rlf-.5)*.35;diffuseColor.rgb*=1.-wl*.42*vHair;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(vRo,mix(.34,.2,rlf),wl*(.25+.75*vHair));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);vec2 dh=vec2(dFdx(rlf),dFdy(rlf))*mix(.12,.34,vHair)*fd/uScale;vec3 r1=cross(dy,normal),r2=cross(normal,dx);float dt=dot(dx,r1);normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2));}`)
      .replace('#include <lights_fragment_begin>', HAIRLIGHT); };
  m.customProgramCacheKey = () => 'coat-body'; return m;
}
function shellMat(u) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', VHEAD + 'varying float vH,vLen,vDen;attribute vec4 aComb;attribute vec2 aMat;uniform float uLen,uLayers,uTime,uWet;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vRest=position;vLen=aComb.w;vHair=1.;vDen=max(1.,aMat.y);vH=(float(gl_InstanceID)+1.)/uLayers;float fl=uLen*aComb.w,lie=mix(.8,1.,uWet);
transformed+=normalize(normal)*(fl*vH*mix(1.-.42*vH,.45,uWet)+uLen*.10*smoothstep(.06,.3,aComb.w))+aComb.xyz*fl*vH*vH*lie+vec3(sin(uTime*1.3+position.z*9.),0.,cos(uTime*1.1+position.x*9.))*.04*vH*vH*fl;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vec4 tn=vec4(aComb.xyz*mix(.35+vH,1.,uWet)+normal*mix(1.1-vH,.4,uWet),0.);   // wet hair all lies one way, so the layers shine alike
#ifdef USE_SKINNING
tn=skinMatrix*tn;
#endif
vTan=(modelViewMatrix*tn).xyz;vWy=(modelMatrix*vec4(transformed,1.)).y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FHEAD + 'varying float vH,vLen,vDen;uniform float uDen,uTip,uLayers;')
      .replace('#include <color_fragment>', `#include <color_fragment>
${WETGLSL}{float dn=uDen*vDen;vec3 q=vRest*dn;q+=(vec3(vn3(q*.21),vn3(q*.21+31.7),vn3(q*.21+77.1))-.5)*7.;vec3 i=floor(q),f=fract(q)-.5;float r=h31(i);f+=(vec3(fract(r*17.),fract(r*41.),fract(r*89.))-.5)*.5;float cl=vn3(vRest*dn*mix(.16,.1,wl));
float hgt=(.4+.6*r)*(.55+.6*cl)*(1.-wl*.35*(1.-cl));float px=length(fwidth(q)),rad=.78*(1.-vH/hgt*.72),a=clamp((rad-length(f))/max(px,.12)+.5,0.,1.),far=smoothstep(.55,1.5,px); // strands finer than a pixel melt into an even, soft coat
a=mix(a,clamp((.72*(.80+.16*cl)-vH)*3.,0.,1.)*.8,far);
float film=wl*step(vH,1.2/uLayers);a=max(a,film);                             // a wet coat is slicked down: its lowest layer closes over the skin
if(vLen<.06||(film<.5&&((far<.5&&vH>hgt)||a<.12)))discard;diffuseColor.a=a;
diffuseColor.rgb*=mix(mix(mix(.5,.98,wl),uTip,vH),mix(.85,uTip,vH),far)*(.8+.4*mix(r,.5+(cl-.5)*.35,far))*(1.-wl*.42);}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.9,.3,wl);')
      .replace('#include <lights_fragment_begin>', HAIRLIGHT); };
  m.customProgramCacheKey = () => 'coat-shell'; return m;
}
function bladeMat(u) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', VHEAD + 'attribute vec4 aRoot;attribute vec3 aSide;uniform vec3 uFlow;uniform float uWide,uTime,uWet;')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
{vec3 rs=(skinMatrix*vec4(aRoot.xyz,1.)).xyz,dv=transformed-rs;float L=length(dv);
if(L>1e-5){vec3 dn=dv/L;float g=sin(uTime*2.1+aRoot.x*23.+aRoot.y*17.)*.5+sin(uTime*1.3+aRoot.z*11.)*.5;dv=normalize(dn+(uFlow+vec3(g*.12,0.,g*.09))*aRoot.w*1.6)*L*(1.-.12*uWet);}
vTan=(modelViewMatrix*vec4((L>1e-5?dv/L:-objectNormal.zxy)*mix(.8,1.,uWet)+objectNormal*mix(.65,.4,uWet),0.)).xyz;   // leaning outwards like the shells, so that blades and shells shine alike
transformed=rs+dv+mat3(skinMatrix)*aSide*uWide;}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRest=position;vHair=1.;vWy=(modelMatrix*vec4(transformed,1.)).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', FHEAD)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${WETGLSL}diffuseColor.rgb*=1.-wl*.42;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.8,.25,wl);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_begin>', HAIRLIGHT); };
  m.customProgramCacheKey = () => 'coat-blade'; return m;
}

/* Put the pieces on a rig. parts: { body, far (coarse body for pixels wider than farAt mm), shell, blade, eyes:{geo,mat} } geometries (shared between individuals).
   Returns { meshes, u, lod(px) } where px is the size in metres of one screen pixel at the animal. */
export function dress(rig, parts, opt, { layers = LV(0, 7, 10), center = [0, .5, 0], radius = 2 } = {}) {
  const u = furUniforms(opt), meshes = [], sphere = new THREE.Sphere(new THREE.Vector3(...center), radius), full = layers;
  const add = (geo, mat, cast, layer) => { const m = new THREE.SkinnedMesh(geo, mat); m.bind(rig.skeleton, new THREE.Matrix4()); m.castShadow = cast; m.receiveShadow = true; m.boundingSphere = sphere; m.layers.set(layer); meshes.push(m); return m; };
  const body = add(parts.body, bodyMat(u), true, 0); let shell, blade, eyes;
  if (parts.eyes) eyes = add(parts.eyes.geo, parts.eyes.mat, false, 1);
  if (parts.shell && layers) { const g = new THREE.InstancedBufferGeometry(); g.index = parts.shell.index; for (const k in parts.shell.attributes) g.setAttribute(k, parts.shell.attributes[k]); g.instanceCount = layers; shell = add(g, shellMat(u), false, 1); }
  if (parts.blade) { const g = new THREE.BufferGeometry(); g.index = parts.blade.index; for (const k in parts.blade.attributes) g.setAttribute(k, parts.blade.attributes[k]); blade = add(g, bladeMat(u), !!parts.bladeShadow && quality.level > 0, 0); }
  const total = parts.blade?.index.count ?? 0, keep = parts.blade?.userData.min ?? 0;
  const o = { meshes, u, body, shell, blade, lod(px) {
    const mm = px * 1000, tiny = !!parts.far && mm > parts.farAt; body.geometry = tiny ? parts.far : parts.body; if (eyes) eyes.visible = !tiny; // detail follows apparent size, so the telephoto lens gets the full coat
    if (shell) { const n = mm < 1.7 ? full : mm < 3.6 ? Math.ceil(full * .65) : mm < 9 ? Math.ceil(full * .35) : 0; shell.visible = n > 0; shell.geometry.instanceCount = n; u.uLayers.value = Math.max(1, n); }
    if (blade) { const f = parts.thin === false ? (mm > 30 ? .4 : 1) : clamp(1.25 - mm / 16, .12, 1); blade.geometry.setDrawRange(0, Math.max(keep, Math.floor(total * f / 3) * 3)); u.uWide.value = Math.max(1, .75 / Math.sqrt(f), mm / 3.2); }
  } };
  o.lod(.001); return o;
}
export const pixel = (camera, dist) => dist * Math.tan(camera.fov * Math.PI / 360) * 2 / (quality.lite ? 540 : 1080);

// ---------- legs ----------
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), T = V();
/* A mammal leg of three segments and a foot, posed so that the foot is where you ask. bones: [upper, lower, cannon, foot]; tip: rest point of the foot's end joint. */
export class Leg {
  constructor(rig, bones, side = 1) {
    this.b = bones.map(n => rig.b[n]); rig.root.updateMatrixWorld(true); const P = this.b.map(o => o.getWorldPosition(V()));
    this.len = []; this.phi = []; for (let i = 0; i < 3; i++) { const dy = P[i + 1].y - P[i].y, dz = P[i + 1].z - P[i].z; this.len.push(Math.hypot(dy, dz)); this.phi.push(Math.atan2(dz, -dy)); }
    this.rest = V().copy(P[3]).sub(P[0]); this.leg = Math.atan2(this.rest.z, -this.rest.y); this.bend = Math.sign(wrap(this.phi[1] - this.phi[0])) || 1; this.ankle = P[3].y; this.b[0].rotation.order = 'ZXY'; this.side = side;
  }
  // target: world position of the foot joint; fold: extra angle of the cannon (negative = heel up behind); toe: foot pitch. Parent matrices must be current.
  solve(target, fold = 0, toe = 0, bodyPitch = 0) {
    const b = this.b, [a, l, c] = this.len; T.copy(target); b[0].parent.worldToLocal(T).sub(b[0].position);
    const tilt = Math.atan2(T.x - this.rest.x, -T.y), dy = -Math.hypot(T.x - this.rest.x, T.y) * Math.sign(-T.y || 1), dz = T.z;
    const lean = wrap(Math.atan2(dz, -dy) - this.leg), pc = this.phi[2] + lean * .85 + fold, hy = dy + Math.cos(pc) * c, hz = dz - Math.sin(pc) * c;
    const D = clamp(Math.hypot(hy, hz), Math.abs(a - l) * 1.02, (a + l) * .999), A = Math.acos(clamp((a * a + D * D - l * l) / (2 * a * D), -1, 1)), K = Math.acos(clamp((a * a + l * l - D * D) / (2 * a * l), -1, 1));
    const p0 = Math.atan2(hz, -hy) - A * this.bend, p1 = p0 + (Math.PI - K) * this.bend, d0 = p0 - this.phi[0], d1 = p1 - this.phi[1], d2 = pc - this.phi[2];
    b[0].rotation.x = -wrap(d0); b[0].rotation.z = clamp(tilt, -.5, .5); b[1].rotation.x = -wrap(d1 - d0); b[2].rotation.x = -wrap(d2 - d1); b[3].rotation.x = wrap(d2) + toe - bodyPitch;
  }
}
// A two-bone limb free in 3D (arms, short legs): bones [upper, lower, hand]; pole = side the elbow points to, in the frame of the limb's parent
const X1 = V(), X2 = V(), X3 = V(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QC = new THREE.Quaternion(), M1 = new THREE.Matrix4(), PV = V();
const basis = (d, n, q) => { X1.copy(d).normalize(); X2.copy(n).addScaledVector(X1, -n.dot(X1)).normalize(); X3.crossVectors(X1, X2); return q.setFromRotationMatrix(M1.makeBasis(X1, X2, X3)); };
export class Limb {
  constructor(rig, bones, pole) {
    [this.a, this.b, this.c] = bones.map(n => rig.b[n]); this.u1 = this.b.position.clone(); this.u2 = this.c.position.clone(); this.l1 = this.u1.length(); this.l2 = this.u2.length(); this.pole = V().fromArray(pole);
    const n = V().crossVectors(this.u1, this.u2); if (n.lengthSq() < 1e-9) n.crossVectors(this.u1, this.pole); n.normalize();
    this.qa = basis(this.u1, n, new THREE.Quaternion()).invert(); this.qb = basis(this.u2, n, new THREE.Quaternion()).invert(); this.rest = V().copy(this.a.position).add(this.u1).add(this.u2); this.n = n; this.d = V(); this.e = V(); this.t = V(); this.hand = new THREE.Quaternion();
  }
  // target in world space, or in the parent bone's frame when local; hand: wanted orientation in the parent bone's frame
  solve(target, local = false, pole = this.pole, hand = null) {
    const t = this.t.copy(target), { l1, l2, d, e } = this; if (!local) this.a.parent.worldToLocal(t); t.sub(this.a.position);
    const D = clamp(t.length(), Math.abs(l1 - l2) * 1.05 + 1e-4, (l1 + l2) * .998); d.copy(t).normalize(); t.copy(d).multiplyScalar(D);
    const A = (l1 * l1 + D * D - l2 * l2) / (2 * D), h = Math.sqrt(Math.max(1e-9, l1 * l1 - A * A)); PV.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); e.copy(d).multiplyScalar(A).addScaledVector(PV, h);
    t.sub(e); PV.crossVectors(e, t).normalize(); basis(e, PV, QA).multiply(this.qa); basis(t, PV, QB).multiply(this.qb); this.a.quaternion.copy(QA); this.b.quaternion.copy(QC.copy(QA).invert().multiply(QB)); if (hand) this.c.quaternion.copy(QB.invert().multiply(hand));
  }
}
/* Footfall planner. Feet are planted in the world while the body moves over them.
   homes: [[x,z],...] in body space (LH, LF, RH, RF). step(dt, x, z, yaw, vx, vz, mode) */
export class Gait {
  constructor(homes, ground) { this.h = homes; this.ground = ground; this.clock = 0; this.feet = homes.map(() => ({ p: V(), from: V(), s: 0, swing: false, down: false, init: false })); this.mode = { off: [0, .25, .5, .75], duty: .66, stride: .95, lift: .12 }; }
  home(i, x, z, yaw, out) { const [hx, hz] = this.h[i], c = Math.cos(yaw), s = Math.sin(yaw); out.x = x + hx * c + hz * s; out.z = z - hx * s + hz * c; return out; }
  place(x, z, yaw) { this.feet.forEach((f, i) => { this.home(i, x, z, yaw, f.p); f.p.y = this.ground(f.p.x, f.p.z); f.swing = false; f.init = true; }); }
  step(dt, x, z, yaw, vx, vz, onDown) {
    if (!this.feet[0].init) this.place(x, z, yaw);
    const m = this.mode, sp = Math.hypot(vx, vz); let far = 0, busy = false;
    for (let i = 0; i < 4; i++) { const f = this.feet[i]; this.home(i, x, z, yaw, _a); far = Math.max(far, Math.hypot(_a.x - f.p.x, _a.z - f.p.z)); busy = busy || f.swing; }
    if (far > 2.5) { this.place(x, z, yaw); far = 0; } // moved elsewhere in one go: stand there, do not sweep the legs across the map
    // a foot left behind by a turn or a change of pace hurries the next step, so that no leg is dragged out
    let lag = 0; for (let i = 0; i < 4; i++) if (!this.feet[i].swing) { const f = this.feet[i]; this.home(i, x, z, yaw, _a); lag = Math.max(lag, Math.hypot(_a.x - f.p.x, _a.z - f.p.z)); }
    const lim = m.stride * m.duty * .52, rate = Math.max(sp / m.stride, busy ? .75 : far > .09 ? .6 : 0) * (1 + Math.min(2, Math.max(0, lag / lim - 1) * 5)); this.clock += rate * dt; this.rate = rate;
    for (let i = 0; i < 4; i++) { const f = this.feet[i], p = (this.clock + m.off[i]) % 1; f.down = false;
      if (p >= m.duty && rate > 0) {
        if (!f.swing) { f.swing = true; f.from.copy(f.p); }
        f.s = (p - m.duty) / (1 - m.duty); this.home(i, x, z, yaw, _a); const lead = m.duty / Math.max(rate, .3) * .5 + (1 - f.s) * (1 - m.duty) / Math.max(rate, .3); _a.x += vx * lead; _a.z += vz * lead; _a.y = this.ground(_a.x, _a.z);
        const e = f.s * f.s * (3 - 2 * f.s); f.p.lerpVectors(f.from, _a, e); f.p.y = f.from.y + (_a.y - f.from.y) * e + Math.sin(Math.PI * Math.pow(f.s, .8)) * m.lift;
      } else if (f.swing) { f.swing = false; f.s = 0; f.p.y = this.ground(f.p.x, f.p.z); f.down = true; onDown?.(f.p, i); }
    }
  }
}
// springy value(s): follow a target with overshoot, for tails, mantles and landing bounce
export const spring = (s, to, k, c, dt) => { dt = Math.min(dt, .033); s.v += ((to - s.x) * k - s.v * c) * dt; s.x += s.v * dt; return s.x; };
// Thrown water: a pool of stretched droplets, one draw call, hidden when dry
const DROP = new THREE.OctahedronGeometry(1, 1);
export class Splash {
  constructor(scene, n = LV(24, 48, 70)) {
    this.n = n; this.p = Array.from({ length: n }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, r: 0 })); this.i = 0; this.live = 0; this.o = new THREE.Object3D();
    this.mesh = new THREE.InstancedMesh(DROP, new THREE.MeshStandardMaterial({ color: '#dfe6e2', roughness: .06, transparent: true, opacity: .62 }), n); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.layers.set(1); scene.add(this.mesh);
  }
  at(x, y, z, power = 1, count = 14, vx = 0, vz = 0) { for (let k = 0; k < count; k++) { const d = this.p[this.i = (this.i + 1) % this.n], a = Math.random() * 6.283, s = Math.random(); d.x = x + Math.cos(a) * .05; d.z = z + Math.sin(a) * .05; d.y = y; d.vx = Math.cos(a) * s * power * 1.1 + vx; d.vz = Math.sin(a) * s * power * 1.1 + vz; d.vy = power * (1.2 + Math.random() * 1.9); d.r = (.0025 + Math.random() ** 3 * .0075) * Math.min(1.3, .55 + power * .45); } this.live = 1.8; this.mesh.visible = true; }
  update(dt) {
    if (this.live <= 0) { this.mesh.visible = false; return; } this.live -= dt; const o = this.o;
    for (let k = 0; k < this.n; k++) { const d = this.p[k]; if (d.y > -.05) { d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; } const v = Math.hypot(d.vx, d.vy, d.vz); o.position.set(d.x, d.y, d.z); _a.set(d.x + d.vx, d.y + d.vy, d.z + d.vz); o.up.set(0, 1, .01); o.lookAt(_a); o.scale.set(d.r, d.r, d.y > -.05 ? d.r * (1 + v * .5) : 0); o.updateMatrix(); this.mesh.setMatrixAt(k, o.matrix); }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
export { V, damp };
