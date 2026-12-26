// Everything built or wooded: Fig island, the dead snag, logs and rocks, perches, the landing, the far horizon, and small ambient life.
import * as THREE from 'three';
import { quality, rng, lerp, clamp, smooth } from './shared.js';
import { createBaker } from './scenery/bake.js';
import { Geo, V, curve } from './scenery/geo.js';
import { SURF, woodMaterial, leafMaterial, leafAtlas } from './scenery/mats.js';
import * as T from './scenery/trees.js';
import { createPerches } from './scenery/perches.js';
import { createLanding } from './scenery/landing.js';
import { createHorizon } from './scenery/horizon.js';
import { createAmbient } from './scenery/ambient.js';

// how far (metres to the edge, at normal zoom) a thing is drawn at all, and how far it still shows in the water. The papyrus hides most of it beyond that.
const RANGE = [['island', 1e9, 82], ['far-trees', 1e9, 1e9], ['hills', 1e9, 1e9], ['snag', 125, 60], ['weaver', 125, 60], ['nests', 70, 40], ['log', 75, 45], ['rocks', 75, 40], ['kfreed', 70, 45], ['gonolek', 70, 45], ['frogleaf', 45, 25], ['dew', 14, 0], ['firestones', 45, 0], ['landing-plain', 85, 50], ['', 130, 75]];

export async function create({ scene, camera, layout, view }) {
  const q = quality.level, baker = createBaker(view.renderer), root = new THREE.Group(); root.name = 'scenery'; scene.add(root);
  const size = q === 2 ? 1024 : 512, asize = q === 2 ? 2048 : 1024;
  const tex = {}; await Promise.all(Object.keys(SURF).map(async k => { tex[k] = await baker.surface(k === 'noise' ? 256 : k === 'thatch' ? size / 2 : size, SURF[k], { bark: 2.6, dead: 2.2, stone: 3, thatch: 3.2 }[k] || 1); })); const nz = tex.noise.map;
  const atlas = leafAtlas(baker, asize);
  const mat = { bark: woodMaterial(tex.bark, 'bark', nz), dead: woodMaterial(tex.dead, 'dead', nz), stone: woodMaterial(tex.stone, 'stone', nz, { wet: .16, normal: 1.4 }), thatch: woodMaterial(tex.thatch, 'thatch', nz, { rough: .95 }), leaf: leafMaterial(atlas, { size: asize }), blade: leafMaterial({}, { key: 'blade', flip: true, rough: .5, thin: 1.1 }) };
  mat.thatch.side = THREE.DoubleSide;
  const culled = [];
  const add = (geo, material, { cast = true, layer = 0, name = '', parent = root } = {}) => {
    if (!geo.verts) return null; const m = new THREE.Mesh(geo.build(), material); m.name = name; m.castShadow = cast && !quality.lite; m.receiveShadow = true; m.layers.set(layer); if (material.userData.depth) m.customDepthMaterial = material.userData.depth; m.matrixAutoUpdate = false; parent.add(m);
    m.geometry.computeBoundingSphere(); const R = RANGE.find(([k]) => name.startsWith(k)); if (R && (!layer || quality.lite)) culled.push({ m, s: m.geometry.boundingSphere, far: R[1] * (quality.lite ? .5 : [.7, .85, 1][q]), mirror: layer ? -1e9 : R[2] * (quality.lite ? .3 : [.6, .8, 1][q]) }); return m;
  };
  const ctx = { q, baker, tex, atlas, mat, add, root, scene, camera, layout, view, detail: quality.lite ? .18 : [.35, .62, 1][q] };
  const tick = () => new Promise(r => setTimeout(r, 0)); // keep the loading screen alive between steps

  const boughs = createIsland(ctx); await tick();
  const perches = createPerches(ctx); await tick();
  const landing = createLanding(ctx); await tick();
  if (!layout.OBSTACLES.some(o => o.jetty)) layout.OBSTACLES.push(...landing.obstacles.map(o => ({ ...o, jetty: true }))); // the canoe bumps into the jetty
  const horizon = createHorizon(ctx); await tick();
  const ambient = createAmbient(ctx, { landing });

  let far = false; for (const c of culled) c.isle = quality.lite && c.m.name.startsWith('island'); // lite: a far island is a handful of painted trees
  const cull = () => {
    const e = camera.matrixWorld.elements, x = e[12], y = e[13], z = e[14], zoom = Math.min(1, Math.tan(camera.fov * Math.PI / 360) / .577); // a long lens sees further
    if (quality.lite) { const d = Math.hypot(x - layout.ISLAND.x, z - layout.ISLAND.z) * zoom; far = d > (far ? 88 : 94); horizon.island.userData.eye = far; }
    for (const c of culled) { if (c.isle) { c.m.visible = !far; c.m.layers.mask = 2; continue; } const dx = c.s.center.x - x, dy = c.s.center.y - y, dz = c.s.center.z - z, d = (Math.sqrt(dx * dx + dy * dy + dz * dz) - c.s.radius) * zoom;
      c.m.visible = d < c.far * (c.m.visible ? 1.05 : 1); const near = d < c.mirror * (c.m.layers.mask === 1 ? 1.05 : 1); c.m.layers.mask = near ? 1 : 2; }
  };
  return { boughs, ...perches, landing, ambient, root, update(dt, t, env) { cull(); landing.update(dt, t, env); horizon.update(dt, t, env); ambient.update(dt, t, env); } };
}

function createIsland({ q, add, mat, layout, detail }) {
  const { SITES, ISLAND: I, height, shore } = layout, r = rng(4021);
  const chunks = Array.from({ length: quality.lite ? 2 : 4 }, () => ({ wood: new Geo(), leaf: new Geo() })), at = (x, z) => chunks[Math.floor((Math.atan2(z - I.z, x - I.x) / Math.PI + 1.25) * 2) % 4 % chunks.length];

  // keep the air open between the colobus boughs and the moat, where the player looks up from
  const lanes = SITES.colobusBranches.map(([x, y, z]) => { const l = Math.hypot(x - I.x, z - I.z); return { x, y, z, dx: (x - I.x) / l, dz: (z - I.z) / l }; });
  const blocked = (p, rad = 0) => lanes.some(b => { const X = p.x - b.x, Z = p.z - b.z, s = X * b.dx + Z * b.dz, w = Math.abs(X * b.dz - Z * b.dx); if (s < -1.3 || s > 24) return false; const y = lerp(b.y + .45, 1.2, clamp(s / 17)); return w < 3.4 + Math.max(0, s) * .2 + rad && Math.abs(p.y - y) < 1.45 + rad; });

  const inLane = (x, z, rad) => lanes.some(b => { const X = x - b.x, Z = z - b.z, s = X * b.dx + Z * b.dz; return s > -1.5 && s < 24 && Math.abs(X * b.dz - Z * b.dx) < 3.2 + Math.max(0, s) * .2 + rad; }); // no trunks in front of a perch

  // which tree carries which bough: the nearest, but the bough itself turns side-on to the moat
  const D = { 0: { tree: 0, dir: [-.62, .78], back: 2.4, fwd: 2.4 }, 1: { tree: 4, dir: [-.68, -.73], back: 1.4, fwd: 2.9 }, 2: { tree: 0, dir: [.66, -.75], back: 2.3, fwd: 2.6 } }, boughs = [];
  SITES.figTrees.forEach(([x, z, h], i) => {
    const mine = SITES.colobusBranches.map((p, k) => ({ p, ...D[k] })).filter(b => b.tree === i);
    T.fig(at(x, z), { x, z, h, spread: h * .60, rnd: rng(90 + i * 7), height, boughs: mine, blocked, detail, far: quality.lite });
    mine.forEach(b => { boughs[SITES.colobusBranches.indexOf(b.p)] = { a: b.a, b: b.b }; });
  });

  // forest between and around the figs
  const taken = SITES.figTrees.map(([x, z]) => [x, z, 4.2]), free = (x, z, d) => taken.every(([a, b, c]) => Math.hypot(a - x, b - z) > c + d);
  const n = quality.lite ? 7 : [9, 14, 20][q]; let made = 0;
  for (let k = 0; k < 400 && made < n; k++) {
    const a = r() * 6.283, R = lerp(12, 31, Math.sqrt(r())), x = I.x + Math.cos(a) * R, z = I.z + Math.sin(a) * R; if (!free(x, z, 1.6) || shore(x, z) < 2) continue; const edge = R > 25, h = edge ? lerp(5, 9, r()) : lerp(8, 13.5, r()); if (inLane(x, z, .8)) continue;
    taken.push([x, z, 2]); made++; const c = at(x, z);
    T.tree(c, { x, z, h, spread: h * lerp(.28, .4, r()), rnd: r, height, cell: r() < .6 ? 'fine' : 'fig', kind: edge ? 'round' : r() < .5 ? 'tall' : 'round', blocked, detail: detail * .8, bright: lerp(.85, 1.2, r()), lean: edge ? [Math.cos(a) * h * .12, Math.sin(a) * h * .12] : [0, 0] });
  }
  // the edge: palms, leaning trees over the water, shrubs, ferns
  const ring = quality.lite ? 27 : [34, 52, 76][q]; let palms = 0;
  for (let i = 0; i < ring; i++) {
    const a = (i + r() * .8) / ring * 6.283, dx = Math.cos(a), dz = Math.sin(a); let R = 26; while (R < 40 && shore(I.x + dx * R, I.z + dz * R) > .5) R += .25; const open = inLane(I.x + dx * (R - 2), I.z + dz * (R - 2), 2.2), w = open ? -1 : i % 9, X = (d) => I.x + dx * (R - d), Z = d => I.z + dz * (R - d), c = at(X(0), Z(0));
    if (w === 2 && free(X(2.2), Z(2.2), 1)) { T.phoenix(c, { x: X(2.2), z: Z(2.2), h: lerp(4.2, 7.5, r()), stems: 2 + (r() * 3 | 0), rnd: r, height, lean: [dx * 1.6, dz * 1.6], blocked, detail }); taken.push([X(2), Z(2), 1.6]); palms++; }
    else if (w === 6 && free(X(2.6), Z(2.6), 1)) { T.raphia(c, { x: X(2.6), z: Z(2.6), h: lerp(7, 9.5, r()), rnd: r, height, detail, blocked }); taken.push([X(2.6), Z(2.6), 2]); }
    else if (w === 4 && free(X(1.6), Z(1.6), .6)) { T.tree(c, { x: X(1.6), z: Z(1.6), h: lerp(4, 6, r()), spread: 2.3, rnd: r, height, kind: 'lean', lean: [dx * 3.4, dz * 3.4], blocked, detail: detail * .7, cell: 'fine' }); taken.push([X(1.6), Z(1.6), .8]); }
    const d = lerp(.7, 2.6, r()); T.shrub(c, { x: X(d), z: Z(d), h: open ? lerp(.5, 1, r()) : lerp(.9, 2.2, r()), w: lerp(.9, 1.5, r()), rnd: r, height, cell: r() < .55 ? 'broad' : r() < .5 ? 'fine' : 'fig', k: q ? 8 : quality.lite ? 4 : 5, blocked, bright: lerp(.8, 1.15, r()) });
    if (q && i % 2) { const e = lerp(3.5, 9, r()); T.shrub(c, { x: X(e), z: Z(e), h: lerp(1, 2, r()), w: 1.4, rnd: r, height, cell: 'broad', k: 6, blocked, bright: .75 }); }
    if (q && i % 2 === 0) { const x = X(.35), z = Z(.35); T.fern(c, { x, y: height(x, z) + .05, z, L: lerp(.8, 1.3, r()), rnd: r }); }
  }
  // dim undergrowth between the trunks, so the forest has depth
  for (let i = 0, k = quality.lite ? 10 : [16, 30, 46][q]; i < k; i++) { const a = r() * 6.283, R = 25 * Math.sqrt(r()), x = I.x + Math.cos(a) * R, z = I.z + Math.sin(a) * R, tall = !inLane(x, z, 1.5); if (!taken.slice(0, 5).every(([a, b]) => Math.hypot(a - x, b - z) > 2.2)) continue; T.shrub(at(x, z), { x, z, h: tall ? lerp(1.4, 3.6, r()) : .8, w: lerp(1.2, 2.2, r()), rnd: r, height, cell: r() < .5 ? 'broad' : 'fig', k: q ? 11 : 7, blocked, bright: lerp(.65, .9, r()) }); }
  // climbers slung between the big trees
  if (q) for (let i = 0; i < 9 * detail; i++) { const f = SITES.figTrees[i % 5], a = r() * 6.283, g = SITES.figTrees[(i + 1 + (r() * 3 | 0)) % 5], P = (t, h, l) => V(t[0] + Math.cos(a) * l, height(t[0], t[1]) + h, t[1] + Math.sin(a) * l), A = P(f, f[2] * .6, 3), B = P(g, g[2] * .55, 4); if (A.distanceTo(B) < 22 && !blocked(A.clone().lerp(B, .5).setY(5), 1)) T.liana(at(A.x, A.z), A, B, lerp(1.5, 4, r()), r); }
  chunks.forEach((c, i) => { add(c.wood, mat.bark, { name: 'island-wood' + i }); add(c.leaf, mat.leaf, { name: 'island-leaf' + i }); });
  return boughs;
}
