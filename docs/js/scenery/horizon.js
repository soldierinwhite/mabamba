// Beyond the papyrus: lone trees, palms and islands of forest as lit impostors, and three ranges of soft hills.
import * as THREE from 'three';
import { U, rng, lerp, clamp, smooth, noise2, quality } from '../shared.js';
import { Geo, V } from './geo.js';
import { bakeMaterial } from './bake.js';
import { patch, LEAF_LIGHT } from './mats.js';
import * as T from './trees.js';

export function createHorizon({ q, baker, tex, atlas, layout, root, camera }) {
  // ---- photograph a few of our own trees from the side, colour and normal ----
  const flat = () => 0, S = q === 2 ? 512 : 256, kinds = [
    { w: 19, h: 19, make: (o, r) => T.fig(o, { x: 0, z: 0, h: 15, spread: 8.4, rnd: r, height: flat, detail: .5, far: true }) },
    { w: 14, h: 14, make: (o, r) => T.tree(o, { x: 0, z: 0, h: 11, spread: 6, rnd: r, height: flat, kind: 'flat', detail: .9, bright: 1.05 }) },
    { w: 19, h: 19, make: (o, r) => T.tree(o, { x: 0, z: 0, h: 17, spread: 4.6, rnd: r, height: flat, kind: 'tall', cell: 'fig', detail: 1 }) },
    { w: 13, h: 13, make: (o, r) => T.tree(o, { x: 0, z: 0, h: 11, spread: 4.4, rnd: r, height: flat, kind: 'round', detail: 1 }) },
    { w: 12, h: 12, make: (o, r) => T.phoenix(o, { x: 0, z: 0, h: 9, stems: 5, rnd: r, height: flat, detail: .8 }) },
    { w: 15, h: 15, make: (o, r) => T.raphia(o, { x: 0, z: 0, h: 12.5, rnd: r, height: flat, detail: 1 }) },
    { w: 34, h: 17, wide: 2, make: (o, r) => { T.fig(o, { x: -7, z: -2, h: 14, spread: 7.5, rnd: r, height: flat, detail: .5, far: true }); T.tree(o, { x: 3, z: 1, h: 15.5, spread: 4.8, rnd: r, height: flat, kind: 'tall', cell: 'fig', detail: .8 }); T.tree(o, { x: 9.5, z: -1, h: 12, spread: 5, rnd: r, height: flat, kind: 'round', detail: .8 }); T.phoenix(o, { x: 14, z: 2, h: 8, stems: 4, rnd: r, height: flat, detail: .6 }); T.tree(o, { x: -14, z: 1, h: 8.5, spread: 3, rnd: r, height: flat, kind: 'round', detail: .8 }); for (let i = 0; i < 16; i++) T.shrub(o, { x: lerp(-15, 15, (i + r()) / 16), z: 3 * r(), h: lerp(2.2, 4.5, r()), w: 2.6, rnd: r, height: flat, k: 8, cell: i % 2 ? 'fig' : 'fine', bright: .85 }); } },
  ];
  const sample = t => bakeMaterial('vec4 m=texture2D(uMap,vUv,-1.6);col=m.rgb*vCol;a=m.a;', { uMap: { value: t } });
  let cx = 0, cy = 0; const W = S * 4, H = S * 2, cells = kinds.map((k, i) => {
    const o = { wood: new Geo(), leaf: new Geo() }; k.make(o, rng(700 + i * 13)); const sc = new THREE.Scene(); sc.add(new THREE.Mesh(o.wood.build(), sample(tex.bark.map)), new THREE.Mesh(o.leaf.build(), sample(atlas.map))); sc.children.forEach(m => { m.frustumCulled = false; const b = (m.geometry.computeBoundingBox(), m.geometry.boundingBox); if (!b.isEmpty()) { k.w = Math.max(k.w, 2.06 * Math.max(-b.min.x, b.max.x)); k.h = Math.max(k.h, b.max.y * 1.03); } }); const hw = k.w / 2 * .98; // the frame grows until the whole crown fits
    const cam = new THREE.OrthographicCamera(-hw, hw, k.h * .99, 0, -60, 60), w = S * (k.wide || 1); if (cx + w > W) { cx = 0; cy += S; } const c = { x: cx, y: cy, w, h: S, scene: sc, camera: cam }; k.uv = [cx / W, cy / H, w / W, S / H]; cx += w; return c;
  });
  const imp = baker.atlas(W, H, cells, null); cells.forEach(c => c.scene.children.forEach(m => m.geometry.dispose()));

  // ---- place them ----
  const r = rng(31), P = [], A = { pos: [], cell: [], size: [], tint: [] }, { shore, zoneAt } = layout;
  const put = (x, z, k, s) => { const K = kinds[k], f = r() < .5, u = K.uv, t = lerp(.78, 1.18, r()), y = (r() - .5) * .16; A.pos.push(x, -.3, z); A.cell.push(f ? u[0] + u[2] : u[0], u[1], f ? -u[2] : u[2], u[3]); A.size.push(K.w * s, K.h * s * lerp(.92, 1.1, r())); A.tint.push(t * (1 + y), t, t * (1 - y)); P.push([x, z]); };
  const apart = (x, z, d) => P.every(([a, b]) => (a - x) ** 2 + (b - z) ** 2 > d * d), pick = [0, 1, 1, 2, 3, 3, 4, 4, 4, 5, 5, 1];
  // chosen by eye for the first view from the landing, the lily lagoon, the crossroads and the hippo pool
  for (const [x, z, k, s] of [[-30, 126, 1, 1.15], [-37, 141, 3, 1.1], [30, 119, 0, .95], [34, 152, 5, 1.1], [27, 45, 1, 1.1], [-25, 42, 0, 1], [45, 52, 4, 1.1], [-33, 52, 4, .9], [24, -12, 1, 1], [-26, -14, 2, .9], [-60, 78, 1, 1.1], [-150, 74, 0, 1], [-72, 6, 4, 1.1], [-66, 12, 3, .9]]) if (shore(x, z) > 13) put(x, z, k, s);
  for (let i = 0, n = 0, N = [46, 70, 96][q]; i < 6000 && n < N; i++) { const x = lerp(-245, 245, r()), z = lerp(-245, 245, r()), s = shore(x, z); if (s < 24 || zoneAt(x, z) !== 'papyrus' || !apart(x, z, 15)) continue; const k = pick[r() * pick.length | 0]; put(x, z, k, lerp(.75, 1.12, r())); n++; if (r() < .35) { const a = r() * 6.28; put(x + Math.cos(a) * 6, z + Math.sin(a) * 6, pick[r() * pick.length | 0], lerp(.55, .85, r())); } }
  // islands of forest, each a loose crowd
  for (const [x, z, R, n] of [[-205, 150, 46, 11], [212, -122, 42, 10], [-185, -150, 40, 9], [70, -236, 44, 10], [190, 178, 44, 10], [-75, 262, 60, 12], [262, 40, 50, 9], [-262, -20, 50, 9], [-60, -330, 90, 12], [330, -260, 90, 12], [-360, 240, 110, 14], [120, 390, 110, 14]]) for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (shore(X, Z) < 26) continue; put(X, Z, r() < .62 ? 6 : r() * 4 | 0, lerp(.85, 1.25, r())); }
  for (let i = 0; i < [40, 70, 110][q]; i++) { const a = r() * 6.283, d = lerp(270, 640, r()); put(Math.cos(a) * d, Math.sin(a) * d, r() < .45 ? 6 : pick[r() * pick.length | 0], lerp(.8, 1.4, r())); }

  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const inst = (n, a, s) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a), s)); inst('iPos', A.pos, 3); inst('iCell', A.cell, 4); inst('iSize', A.size, 2); inst('iTint', A.tint, 3); g.instanceCount = P.length;
  const m = patch(new THREE.MeshStandardMaterial({ map: imp.map, alphaTest: .42, alphaToCoverage: true, roughness: .85 }), 'impostor', {
    uniforms: { uNrm: { value: imp.normalMap } }, pars: 'attribute vec3 iPos,iTint;attribute vec4 iCell;attribute vec2 iSize;varying vec3 vR,vF,vT;varying float vFlip;',
    vert: `{vec2 d=normalize(cameraPosition.xz-iPos.xz);vF=vec3(d.x,0.,d.y);vR=vec3(d.y,0.,-d.x);vT=iTint;vFlip=sign(iCell.z);vMapUv=iCell.xy+uv*iCell.zw;
 float lean=uWind.z*.012*sin(uTime*.7+iPos.x)*position.y;transformed=iPos+vR*(position.x+lean)*iSize.x+vec3(0.,position.y*iSize.y,0.);}`,
    fpars: 'uniform sampler2D uNrm;varying vec3 vR,vF,vT;varying float vFlip;float gThin=.8;',
    map: `diffuseColor.rgb*=vT/max(diffuseColor.a,.04);{vec2 a=dFdx(vMapUv)*${W}.,b=dFdy(vMapUv)*${W}.;diffuseColor.a*=1.+.28*max(0.,.5*log2(max(dot(a,a),dot(b,b))));}`,
    frag: [['#include <lights_physical_pars_fragment>', LEAF_LIGHT], ['#include <normal_fragment_begin>', 'float faceDirection=1.;vec4 nq=texture2D(uNrm,vMapUv);vec3 nt=nq.xyz/max(nq.a,.04)*2.-1.;vec3 normal=normalize(mat3(viewMatrix)*(vR*nt.x*vFlip+vec3(0.,nt.y,0.)+vF*max(nt.z,.05)));vec3 nonPerturbedNormal=normal;']],
  });
  const trees = new THREE.Mesh(g, m); trees.frustumCulled = false; trees.name = 'far-trees'; root.add(trees);
  let island = null; if (quality.lite) { // the whole of Fig island as painted trees, shown until you come near
    const I = layout.ISLAND; for (const k in A) A[k].length = 0; let n = 0; const one = (x, z, k, s) => { put(x, z, k, s); A.pos[A.pos.length - 2] = layout.height(x, z) - .4; n++; };
    for (const [x, z, h] of layout.SITES.figTrees) one(x, z, 0, h / 15);
    for (let i = 0; i < 26; i++) { const a = (i + r() * .7) / 26 * 6.283, d = i % 2 ? 30 : 21; one(I.x + Math.cos(a) * d, I.z + Math.sin(a) * d, i % 2 ? [3, 4, 5, 3][i >> 1 & 3] : [2, 3, 0][i % 3], i % 2 ? lerp(.45, .75, r()) : lerp(.65, .85, r())); }
    const g2 = g.clone(); for (const [k, a, s] of [['iPos', A.pos, 3], ['iCell', A.cell, 4], ['iSize', A.size, 2], ['iTint', A.tint, 3]]) g2.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), s)); g2.instanceCount = n;
    island = new THREE.Mesh(g2, m); island.name = 'far-island'; island.frustumCulled = false; root.add(island);
    island.onBeforeRender = (r, s, c) => { g2.instanceCount = c === camera && !island.userData.eye ? 0 : n; }; // near the island the eye gets the real trees, the reflection keeps the painted ones
  }

  // ---- hills: old, rounded, the farther the bluer ----
  const hg = new Geo(), HILLS = [[600, 14, 34, 3.1, 11], [860, 30, 66, 5.7, 7], [1180, 70, 96, 9.3, 5]], N = quality.lite ? 72 : [120, 200, 280][q], HV = quality.lite ? 3 : 6;
  HILLS.forEach(([R, lo, amp, s, f], k) => {
    const h = a => { const X = Math.cos(a) * f * .5 + s, Z = Math.sin(a) * f * .5 + s * 2; let v = 0; for (const [w, o] of [[1, 0], [.45, 4.1], [.16, 9.7]]) v += w * (1 - Math.pow(Math.abs(noise2(X * (1 + o * .55) + o, Z * (1 + o * .55)) * 2 - 1), 1.5)); return lo + amp * smooth(.45, 1.55, v) * (.75 + .5 * noise2(X * .7 + 3, Z * .7)); };
    hg.loft(N, HV, (u, v, o) => { const a = u * Math.PI * 2, H = h(a), t = v; const rr = R + t * H * 2.2; o.set(Math.cos(a) * rr, -4 + (H + 4) * Math.sin(t * Math.PI / 2) * (1 - .12 * Math.pow(1 - t, 2) * noise2(a * 60, t * 4)), Math.sin(a) * rr); }, { uv: [Math.round(R / 90), 2], col: [[.050, .075, .030], [.050, .073, .038], [.050, .070, .046]][k], dir: -1 });
  });
  const hm = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 'hills', { pars: 'varying vec3 vW;', vert: 'vW=position;', fpars: 'uniform sampler2D uNz;varying vec3 vW;', uniforms: { uNz: { value: tex.noise.map } },
    map: '{float n=texture2D(uNz,vW.xz*.0021+vW.y*.004).r,f=texture2D(uNz,vec2(atan(vW.z,vW.x)*14.,vW.y*.05)).g;float c=texture2D(uNz,vec2(atan(vW.z,vW.x)*5.,vW.y*.012)).r;diffuseColor.rgb*=mix(vec3(.55,.66,.52),vec3(1.55,1.35,.85),smoothstep(.40,.60,n*.5+c*.5))*(.45+1.1*f)*(.7+.6*c);}' });
  hm.defines = { ...hm.defines, FOG_THIN: '' }; // less haze than their distance would give, or they would vanish
  const hills = new THREE.Mesh(hg.build(), hm); hills.name = 'hills'; hills.frustumCulled = false; root.add(hills);
  return { trees, hills, island, update() {} };
}
