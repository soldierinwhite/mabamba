// The ground and the swamp plants. Papyrus is the signature: single plants near the canoe (real stems, umbels of curved ray fans),
// the same plants as camera-facing ribbons + photographed umbels further out, and wall impostors photographed from the near plants beyond that.
// All instances live in 8 m cells; once the camera moves or turns, the visible ones are copied into a few instance buffers (one draw call each).
import * as THREE from 'three';
import { quality, rng, noise2, clamp, lerp, smooth } from './shared.js';
import { papyrusAtlas, padTexture, mipTexture } from './flora/tex.js';
import * as G from './flora/geo.js';
import { FU, plantMaterial, plantDepth, bakeMaterial, syncFace } from './flora/mat.js';
import { createGround } from './flora/ground.js';

const CELL = 8, HALF = 256, NC = 2 * HALF / CELL, hyp = Math.hypot, STRIDE = 8;
const fract = x => x - Math.floor(x), hs = (s, k) => fract(Math.sin(s * k) * 437.585); // same hash as the shaders
let PADS = null; // cell -> [{x,z,r}]
export function padsNear(x, z, r, out = []) { // lily pads whose centre lies within r of a point
  out.length = 0; if (!PADS) return out;
  for (let j = Math.floor((z - r) / 4); j <= Math.floor((z + r) / 4); j++) for (let i = Math.floor((x - r) / 4); i <= Math.floor((x + r) / 4); i++) { const c = PADS.get(i * 1000 + j); if (c) for (const p of c) if (hyp(p.x - x, p.z - z) < r) out.push(p); }
  return out;
}

// ---- instance buffers ----
class Layer { // one draw call: base geometry + instance data
  constructor(geo, mat, cap, { shadow, layer = 0, name, receive = true, parent }) {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    this.cap = cap; this.data = new Float32Array(cap * STRIDE); this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    const m = this.mesh = new THREE.Mesh(g, mat); m.frustumCulled = false; m.name = 'flora-' + name; m.matrixAutoUpdate = false; m.layers.set(layer); m.receiveShadow = receive; if (shadow) { m.castShadow = true; m.customDepthMaterial = shadow; }
    this.n = 0; this.lost = 0; this.tris = geo.index.count / 3; parent.add(m);
  }
  push(a, o) { if (this.n >= this.cap) { this.lost++; return; } const d = this.data; let k = this.n++ * STRIDE; for (let i = 0; i < STRIDE; i++) d[k++] = a[o + i]; }
  done() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true; } }
}
class Field { // plants sorted into cells
  constructor(recs, tall) {
    const n = recs.length / STRIDE, cnt = new Uint32Array(NC * NC + 1), key = i => clamp((recs[i * STRIDE] + HALF) / CELL | 0, 0, NC - 1) + NC * clamp((recs[i * STRIDE + 2] + HALF) / CELL | 0, 0, NC - 1);
    for (let i = 0; i < n; i++) cnt[key(i) + 1]++; for (let i = 0; i < NC * NC; i++) cnt[i + 1] += cnt[i];
    const at = cnt.slice(), d = this.d = new Float32Array(recs.length); for (let i = 0; i < n; i++) { const o = at[key(i)]++ * STRIDE; for (let k = 0; k < STRIDE; k++) d[o + k] = recs[i * STRIDE + k]; }
    this.start = cnt; this.n = n; this.tall = tall;
    this.h = new Float32Array(n); for (let i = 0; i < n; i++) this.h[i] = 0.35 + 0.65 * hs(d[i * STRIDE + 7], 91.7); // how far out this one is still drawn
  }
}

export async function create({ scene, camera, layout, view }) {
  const q = quality.level, { SITES, CHANNELS, ZONES, LAGOONS, ISLAND, shore, shoreNormal, zoneAt, height } = layout, root = new THREE.Group(); root.name = 'flora'; scene.add(root);
  const T0 = performance.now(), marks = {}, mark = k => { marks[k] = Math.round(performance.now() - T0); };
  const tick = () => new Promise(r => setTimeout(r, 0)), DENS = [0.55, 0.8, 1][q];
  const lite = quality.lite, NEAR = lite ? 4.2 : [6.5, 9.5, 13][q], MID = lite ? 26 : [30, 42, 58][q], EDGE = lite ? 105 : 250, SHADOW = [0, 20, 30][q];
  root.add(createGround(layout, q)); mark('ground'); await tick();

  // ---- where things may grow ----
  const segd = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)); return hyp(x - a[0] - dx * t, z - a[1] - dz * t); };
  const LANES = [...CHANNELS.flatMap(c => c.p.slice(1).map((b, i) => [c.p[i], b])), [[0, 100], [3, 82]], [[3, 82], [0, 65]], [[2, 92], [24, 88]], [[24, 88], [35, 88]], [[0, 96], [-22, 100]], [[-90, 45], [-118, 36]], [[-118, 36], [-125, 15]], [[0, 178], [0, 184]]];
  const lane = (x, z) => { const k = (Math.round(z) + HALF) * 513 + Math.round(x) + HALF; let v = laneM[k]; if (v !== v) v = laneM[k] = lane0(Math.round(x), Math.round(z)); return v > 4 ? v : lane0(x, z); }; // coarse memory, exact near the lanes
  const laneM = new Float32Array(513 * 513).fill(NaN), lane0 = (x, z) => { let d = 99; for (const [a, b] of LANES) d = Math.min(d, segd(x, z, a, b)); const r = Math.abs(hyp(x - ISLAND.x, z - ISLAND.z) - ISLAND.r - ISLAND.moat / 2); return Math.min(d, r); };
  const sb = SITES.shoebill, sa = SITES.shoebillAlt, near = (x, z, p, r) => hyp(x - p[0], z - p[1]) < r;
  const sight = [[[sb.x, sb.z], [-38, -168], 4], [[sa.x, sa.z], [-38, -168], 3.5], ...SITES.sitatunga.map(p => [p, [-91, -77], 2.4])]; // open views from the water to the shy ones
  const inSight0 = (x, z) => sight.some(([a, b, w]) => segd(x, z, a, b) < w);
  const perches = [...SITES.kingfisherReeds.map(p => [p[0], p[2], 1.5]), ...SITES.gonolekStems.map(p => [p[0], p[2], 1.1]), [SITES.frogStem.x, SITES.frogStem.z, 1.0]].map(([x, z, r]) => { const [nx, nz] = shoreNormal(x, z); return { x, z, r, nx, nz }; });
  // 0 = keep out (at the perch or between it and the water), 1 = free, between = stand upright
  const perchGap0 = (x, z) => { let k = 1; for (const p of perches) { const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz); if (d > 3.4) continue; const f = dx * p.nx + dz * p.nz, s = Math.abs(dx * p.nz - dz * p.nx); if (d < 0.45 || (f > -0.12 && s < p.r)) return 0; k = Math.min(k, 0.4); } return k; };
  const zedge = (x, z) => { let e = 99; for (const s of ZONES) { const d = hyp(x - s.x, z - s.z); if (d < s.r + 20) e = Math.min(e, d + (noise2(x * 0.3, z * 0.3) - 0.5) * 3 - s.r); } if (bk(x, z)) { for (const [a, b, w] of sight) e = Math.min(e, segd(x, z, a, b) - w); e = Math.min(e, hyp(x - sb.x, z - sb.z) - 6, hyp(x - sa.x, z - sa.z) - 5); for (const p of SITES.sitatunga) e = Math.min(e, hyp(x - p[0], z - p[1]) - 3.4); } return e; }; // distance out of the special zones
  const busy = new Uint8Array(NC * NC * 16), bk = (x, z) => busy[((z + HALF) >> 1) * NC * 4 + ((x + HALF) >> 1)]; // 2 m squares where the exact tests below matter at all
  const block0 = (x, z) => near(x, z, [SITES.deadTree.x, SITES.deadTree.z], 1.5) || near(x, z, [sb.x, sb.z], 6) || near(x, z, [sa.x, sa.z], 5) || SITES.sitatunga.some(p => near(x, z, p, 3.4)) || inSight0(x, z);

  for (let j = 0; j < NC * 4; j++) for (let i = 0; i < NC * 4; i++) { const x = i * 2 - HALF + 1, z = j * 2 - HALF + 1; if (perches.some(p => near(x, z, [p.x, p.z], 5)) || hyp(x - sb.x, z - sb.z) < 24 || SITES.sitatunga.some(p => near(x, z, p, 20)) || near(x, z, [SITES.deadTree.x, SITES.deadTree.z], 4)) busy[j * NC * 4 + i] = 1; }
  const block = (x, z) => bk(x, z) && block0(x, z), perchGap = (x, z) => bk(x, z) ? perchGap0(x, z) : 1, inSight = (x, z) => bk(x, z) && inSight0(x, z);

  // ---- papyrus: walk the map in 1 m squares, plant only where the wall can be seen (first metres behind any open edge) ----
  const R = rng(77), stems = [], cards = [], heaps = [], put = (a, x, y, z, s, b0, b1, b2) => a.push(x, y, z, s, b0, b1, b2, R());
  const tallAt = (x, z) => 3.35 + 1.35 * noise2(x * 0.075 + 40, z * 0.075) + 0.35 * (noise2(x * 0.4, z * 0.4) - 0.5);
  const DEEP = 3.3, per = 12.5 * DENS, rows = [0, 1].map(kind => ({ kind, want: [], have: new Set() }));
  const behindPerch = (x, z) => bk(x, z) && perches.some(p => near(x, z, [p.x, p.z], 6)) ? 0.5 : 0; // no front row at a perch, so the backdrop keeps its full height at any distance
  for (let j = -236; j < 236; j++) for (let i = -236; i < 236; i++) {
    const cx = i + 0.5, cz = j + 0.5, s = shore(cx, cz); if (s < -0.8) continue; const ze = zedge(cx, cz); if (ze < -0.8) continue; const e = Math.min(s, ze);
    if (e > DEEP + 1) { // deep swamp: only the crowns of a few rows ever show
      if (e < 60 && ((i * 7 + j * 13) & 63) < (e < 14 ? 7 : 1.2) && !block(cx, cz)) { const [nx, nz] = shoreNormal(cx, cz); put(cards, cx + R(), 0.05, cz + R(), (tallAt(cx, cz) + 0.5) * (0.98 + R() * 0.12), Math.atan2(nx, nz) + (R() - 0.5) * 1.2, 2, 3 + R()); }
      continue;
    }
    let m = per * lerp(1, 0.42, smooth(0.6, DEEP, e)) * (0.7 + 0.6 * noise2(cx * 0.55, cz * 0.55)); m = Math.floor(m + R()); const H0 = tallAt(cx, cz), [nx, nz] = shoreNormal(cx, cz);
    for (let k = 0; k < m; k++) {
      const x = i + R(), z = j + R(), s = shore(x, z), e = Math.min(s, ze > 9 ? 99 : zedge(x, z)); if (e < 0.04 || e > DEEP || block(x, z)) continue; const g = perchGap(x, z); if (!g) continue;
      const front = 1 - smooth(0.2, 1.3, e), H = H0 + (R() - 0.5) * 0.3, r = R(), dead = R() < 0.1 + front * 0.05, wet = s < 1.6 ? 1 : 0;
      let h = H * (front && r < 0.46 ? 0.3 + R() * 0.55 : 0.8 + R() * 0.28), l = 0.12 + R() * R() * 0.8 + front * wet * (R() < 0.3 ? 0.5 + R() * 0.75 : 0.18), a = R() * 6.283, lx = Math.cos(a) * l * 0.6 + nx * l * front * wet, lz = Math.sin(a) * l * 0.6 + nz * l * front * wet;
      if (dead) { h *= 0.55 + R() * 0.35; const b = 0.4 + R() * 0.8; lx = lx * 0.5 + Math.cos(a) * b * 0.8 + nx * front * 0.35; lz = lz * 0.5 + Math.sin(a) * b * 0.8 + nz * front * 0.35; }
      { const ll = hyp(lx, lz), mx = 0.29 * h + (dead ? 0.2 : 0.1); if (ll > mx) { lx *= mx / ll; lz *= mx / ll; } } // nobody lies flat across the channel
      if (g < 1) { lx *= 0.12; lz *= 0.12; }
      const deep = Math.round(15 * lerp(1, 0.3, smooth(0.1, 2.4, e)));
      put(stems, x, height(x, z) - 0.06, z, Math.min(h, 4.75), lx, lz, deep + (dead ? 0.55 + R() * 0.38 : R() < 0.1 ? 0.25 : R() * 0.06));
    }
    // wall impostors: a backdrop just behind the plants, and a front row that takes over in the distance
    if (e > 0 && !block(cx, cz)) {
      const [nx, nz] = ze < s ? zoneNormal(cx, cz) : shoreNormal(cx, cz), yaw = Math.atan2(nx, nz);
      if (e > DEEP - 1.1 && e < DEEP + 0.4) { rows[0].want.push([cx, cz, yaw]); if (R() < 0.85) { rows[0].have.add(i * 1000 + j); put(cards, cx, -0.05, cz, tallAt(cx, cz) * (0.94 + R() * 0.12), yaw + (R() - 0.5) * 0.5, behindPerch(cx, cz), 3.5); } }
      if (e < 1.35 && perchGap(cx, cz) === 1) { rows[1].want.push([cx, cz, yaw]); if (R() < 0.72) { rows[1].have.add(i * 1000 + j); put(cards, cx, -0.08, cz, tallAt(cx, cz) * (0.8 + R() * 0.26), yaw, 1, 2.3 + R() * 0.9); } }
      if (e < 1.5 && R() < 0.95 && perchGap(cx, cz) === 1) put(heaps, cx + (R() - 0.5) * 0.4, height(cx, cz) - 0.05, cz + (R() - 0.5) * 0.4, 0.75 + R() * 0.45, Math.atan2(-nz, nx) + Math.PI / 2 + (R() - 0.5), 0, R());
    }
  }
  { // chance leaves holes in the two rows of impostors: wherever none stands within reach, add one
    const R2 = rng(78);
    for (const { kind, want, have } of rows) for (const [x, z, yaw] of want) {
      const i = x - 0.5, j = z - 0.5; const reach = kind ? 0.95 : 1.4, tx = Math.cos(yaw) * 0.5, tz = -Math.sin(yaw) * 0.5; // both halves of this metre of bank must be covered
      const covered = s => { for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) if (have.has((i + a) * 1000 + j + b) && hyp(a - tx * s, b - tz * s) < reach) return true; return false; }; if (covered(-1) && covered(1)) continue;
      have.add(i * 1000 + j); cards.push(x, -0.08, z, tallAt(x, z) * (0.86 + R2() * 0.2), yaw, kind || behindPerch(x, z), kind ? 2.7 + R2() * 0.5 : 3.5, R2());
    }
  }
  function zoneNormal(x, z) { let b = null, bd = 1e9; for (const s of ZONES) { const d = hyp(x - s.x, z - s.z) - s.r; if (d < bd) { bd = d; b = s; } } const l = hyp(b.x - x, b.z - z) || 1; return [(b.x - x) / l, (b.z - z) / l]; }
  mark('papyrus'); await tick();

  // ---- everything lower ----
  const tufts = [], swards = [], sedges = [], arums = [], reeds = [], ferns = [], cabbages = [], pads = [], lilies = []; PADS = new Map(); const RS = rng(79);
  const patch = (x, z, f, o) => noise2(x * f + o, z * f - o);
  const flowerSpots = []; let padSeed = 0;
  const addPad = (x, z, r, pack) => {
    const key = Math.floor(x / 4) * 1000 + Math.floor(z / 4); for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { const c = PADS.get(key + di * 1000 + dj); if (c) for (const p of c) if (hyp(p.x - x, p.z - z) < (p.r + r) * pack) return false; }
    let c = PADS.get(key); if (!c) PADS.set(key, c = []); c.push({ x, z, r }); put(pads, x, 0.006 + (padSeed++ % 9) * 0.0022, z, r, R() * 6.283, (R() - 0.5) * 0.05, R() < 0.12 ? 0.5 + R() * 0.5 : R() * 0.35); return true;
  };
  const LILY = LAGOONS.slice(1, 4), clearOf = (x, z) => SITES.hippos.some(p => near(x, z, p, 5)) || SITES.otters.some(p => near(x, z, p, 3)) || SITES.logs.some(l => near(x, z, [l.x, l.z], l.len * 0.55)) || SITES.rocks.some(p => near(x, z, p, p[2] + 0.6)) || near(x, z, [0, 178], 9) || near(x, z, [SITES.croc.x + 5, SITES.croc.z], 6);
  // jacana lawns first, so they get the best of it
  for (const [jx, jz] of SITES.jacanas) for (let k = 0; k < 800; k++) { const a = R() * 6.283, d = Math.sqrt(R()) * 4.6, x = jx + Math.cos(a) * d, z = jz + Math.sin(a) * d; if (shore(x, z) < -0.35 && lane(x, z) > 1.5) addPad(x, z, 0.1 + R() * 0.11, 0.76); }
  for (let j = -200; j < 192; j++) for (let i = -172; i < 172; i++) {
    const cx = i + 0.5, cz = j + 0.5, s0 = shore(cx, cz); if (s0 > 0.9 && s0 < 60 && near(cx, cz, [ISLAND.x, ISLAND.z], 36)) { // forest edge
      if (s0 < 9) { if (R() < 0.5 * DENS) put(ferns, cx + R(), height(cx, cz) - 0.03, cz + R(), 0.6 + R() * 0.65, R() * 6.3, 0, R() * 0.6); if (s0 < 5 && R() < 0.14) put(arums, cx, height(cx, cz) - 0.05, cz, 0.7 + R() * 0.6, R() * 6.3, 0, R() * 0.6); if (R() < 0.5) put(tufts, cx + R(), height(cx, cz) - 0.04, cz + R(), 0.3 + R() * 0.4, R() * 6.3, 0, R() * 0.35); }
      continue;
    }
    if (s0 < -9 && !LILY.some(([x, z, r]) => near(cx, cz, [x, z], r))) continue;
    let zone = s0 > -0.5 ? zoneAt(cx, cz) : null; if (zone === 'papyrus' && s0 > 0 && s0 < 25 && block(cx, cz)) zone = 'clearing'; // the views cut through the papyrus carry the same low growth
    if (zone === 'meadow' || zone === 'landing') { // short sedge lawn; trodden bare in the middle of the landing
      const land = zone === 'landing', bare = land ? smooth(0.4, 0.62, patch(cx, cz, 0.35, 3)) * smooth(196 + 9, 196, cz) : 0;
      for (let k = 0, n = (land ? 7 : 9) * DENS; k < n; k++) { const x = i + R(), z = j + R(), s = shore(x, z); if (s < 0.1 || R() < bare) continue; const crane = SITES.cranes.some(p => near(x, z, p, 3)); put(tufts, x, height(x, z) - 0.03, z, (land ? 0.14 + R() * 0.2 : 0.2 + R() * 0.26 + 0.18 * patch(x, z, 0.25, 9)) * (crane ? 0.7 : 1), R() * 6.3, 0, 0.55 + R() * 0.45); }
      if (!land && RS() < (s0 < 6 ? 0.8 : 0.4)) swards.push(cx + RS() - 0.5, height(cx, cz) - 0.04, cz + RS() - 0.5, 0.36 + RS() * 0.2, RS() * 6.3, 0, 0.25 + RS() * 0.75, RS()); // wide tufts that keep the meadow green from across the lagoon
      if (!land && R() < 0.09) put(sedges, cx, height(cx, cz) - 0.03, cz, 0.45 + R() * 0.35, R() * 6.3, 0, 0.5 + R() * 0.5);
      continue;
    }
    if (zone === 'clearing') { // quaking mat of low plants around shallow pools, ankle to knee high
      const shy = Math.min(hyp(cx - sb.x, cz - sb.z), hyp(cx - sa.x, cz - sa.z), ...SITES.sitatunga.map(p => hyp(cx - p[0], cz - p[1]))), low = shy < 4 || inSight(cx, cz), p = patch(cx, cz, 0.3, 21);
      for (let k = 0, n = (low ? 8 : 9) * DENS * (0.45 + p); k < n; k++) { const x = i + R(), z = j + R(); if (shore(x, z) > 0.05) put(tufts, x, height(x, z) - 0.04, z, low ? 0.13 + R() * 0.17 : 0.3 + R() * 0.32, R() * 6.3, 0, 0.1 + R() * 0.6); }
      if (!low && p > 0.4 && R() < 0.5) put(sedges, cx, height(cx, cz) - 0.04, cz, 0.45 + R() * 0.35, R() * 6.3, 0, R() * 0.7);
      for (let k = 0; k < 3; k++) if (R() < 1.5 * DENS * p) put(cabbages, cx + R(), Math.max(0, height(cx, cz)) + 0.01, cz + R(), 0.05 + R() * 0.075, R() * 6.3, 0, R());
      if (!low && R() < 0.07) put(arums, cx, height(cx, cz) - 0.06, cz, 0.42 + R() * 0.2, R() * 6.3, 0, R());
      if (s0 > 0) continue;
    }
    if (zone === 'mud') { if (s0 > 6 && R() < 0.35 * smooth(6, 12, s0)) put(tufts, cx, height(cx, cz) - 0.03, cz, 0.12 + R() * 0.2, R() * 6.3, 0, R() * 0.5); continue; }
    if (s0 > 1.2) continue;
    // shore fringe: grass hanging over the water, ferns, broad leaves, bulrush
    const x = cx + R() - 0.5, z = cz + R() - 0.5, s = shore(x, z), wide = LAGOONS.some(([a, b, r]) => r > 13 && near(x, z, [a, b], r + 3)), low = inSight(x, z) || perchGap(x, z) < 1 || SITES.jacanas.some(p => near(x, z, p, 5)) && s < -1.5;
    if (s > -0.45 && s < 0.7) {
      const [nx, nz] = shoreNormal(x, z), yaw = Math.atan2(-nz, nx), y = Math.max(-0.3, height(x, z)) - 0.03, slim = lerp(0.5, 1, smooth(1.6, 3, lane(x, z))); // short where the canoe brushes past
      for (let k = 0, m = 2 * DENS + R(); k < m; k++) { const a = (R() - 0.5) * 1.3, b = (R() - 0.5) * 0.5; put(sedges, x - nz * a + nx * b, y, z + nx * a + nz * b, low ? 0.25 : (0.5 + R() * R() * 1.1) * slim, yaw + (R() - 0.5) * 1.2, low ? 0 : 0.15 + R() * 0.5, R() * 0.7); }
      if (!low && R() < 0.6 * DENS) put(ferns, x + nx * -0.2, y + 0.1, z + nz * -0.2, 0.55 + R() * 0.6, yaw + (R() - 0.5), 0.2 * R(), R() * 0.5);
      if (!low && patch(x, z, 0.11, 60) > 0.6 && R() < 0.42 && lane(x, z) > 3) put(arums, x, y - 0.05, z, 0.75 + R() * 0.65, yaw + (R() - 0.5) * 2, 0.12, R() * 0.8);
      if (!low && wide && patch(x, z, 0.08, 90) > 0.66 && R() < 0.8) put(reeds, x, y - 0.1, z, 1.7 + R() * 0.8, R() * 6.3, 0, R() * 0.6);
    }
    if (s > -0.25 || clearOf(cx, cz)) continue;
    // floating plants, always leaving a lane to paddle
    const ln = lane(cx, cz), edge = smooth(-5, -0.8, s0), inLily = LILY.some(([a, b, r]) => near(cx, cz, [a, b], r - 0.5)), gap = 1 - smooth(1.6, 2.5, ln);
    if (gap > 0.95) continue;
    const pn = patch(cx, cz, 0.13, 7) * 0.7 + patch(cx, cz, 0.45, 5) * 0.3, dens = (inLily ? smooth(0.4, 0.62, pn + edge * 0.14) * 7.5 : smooth(0.52, 0.72, pn) * edge * 4) * (1 - gap) * lerp(0.75, 1, DENS);
    for (let k = 0, n = Math.floor(dens + R()); k < n; k++) { const x = i + R(), z = j + R(), r = 0.095 + 0.095 * R() + (inLily ? 0.02 * R() : 0); if (shore(x, z) < -0.3 && lane(x, z) > 1.7 && addPad(x, z, r, 0.84) && inLily && R() < 0.1) flowerSpots.push([x, z]); }
    if (!inLily && dens > 1 && R() < 0.12) flowerSpots.push([cx, cz]);
    if (patch(cx, cz, 0.16, 33) > (inLily ? 0.66 : 0.52) && s0 > -3.2) for (let k = 0, n = 5 * DENS * edge * (1 - gap); k < n; k++) { const x = i + R(), z = j + R(); if (shore(x, z) < -0.2 && lane(x, z) > 1.75) put(cabbages, x, 0.008, z, 0.045 + R() * R() * 0.1, R() * 6.3, 0, R()); }
  }
  // flowers stand between the pads: mostly blue-violet, some white (colour mix > .5 = white)
  for (const [x, z] of flowerSpots) for (let k = 0, n = 1 + (R() * 1.6 | 0); k < n; k++) { const a = R() * 6.3, d = 0.18 + R() * 0.3; put(lilies, x + Math.cos(a) * d, 0.09 + R() * 0.1, z + Math.sin(a) * d, 0.055 + R() * 0.028, R() * 6.3, (R() - 0.5) * 0.2, R() < 0.28 ? 1 : R() * 0.35); }
  mark('low'); await tick();

  // ---- textures, impostors, materials ----
  const atlas = papyrusAtlas(q ? 1024 : 512), CUT = 0.38; mark('atlas'); const { wall, ball } = bake(view.renderer, atlas, q); mark('bake'); await tick();
  const range = v => ({ value: v * (lite ? .62 : 1) }), rr = { tuft: range([22, 32, 48][q]), sward: range([95, 110, 130][q]), sedge: range([30, 48, 75][q]), arum: range([30, 45, 65][q]), reed: range([45, 70, 100][q]), fern: range([22, 32, 45][q]), pad: range([60, 85, 120][q]), cab: range([18, 26, 36][q]), lily: range([30, 45, 65][q]), heap: range([15, 26, 40][q]) };
  const M = {
    near: plantMaterial({ vert: 'near', map: atlas, cut: CUT, soft: true, rough: 0.92 }), mid: plantMaterial({ vert: 'mid', map: ball, cut: CUT, soft: true, rough: 0.95 }), card: plantMaterial({ vert: 'card', map: wall, cut: CUT, soft: true, rough: 1, fade: true }),
    tuft: plantMaterial({ vert: 'plant', soft: true, rough: 0.75, trans: 0.45, range: rr.tuft, alt: [1.12, 1.06, 0.9] }), sedge: plantMaterial({ vert: 'plant', soft: true, rough: 0.7, trans: 0.7, range: rr.sedge, alt: [1.5, 1.15, 0.8] }),
    sward: plantMaterial({ vert: 'plant', soft: true, rough: 0.8, trans: 0.5, range: rr.sward, alt: [1.1, 1.08, 0.85] }),
    arum: plantMaterial({ vert: 'plant', vein: 1, rough: 0.42, trans: 0.7, range: rr.arum, alt: [1.3, 1.25, 0.8] }), reed: plantMaterial({ vert: 'plant', soft: true, rough: 0.7, trans: 0.5, range: rr.reed, alt: [1.3, 1.1, 0.8] }),
    fern: plantMaterial({ vert: 'plant', map: atlas, cut: CUT, rough: 0.75, trans: 0.7, range: rr.fern, alt: [1.35, 1.2, 0.7] }), heap: plantMaterial({ vert: 'plant', rough: 0.95, trans: 0.2, range: rr.heap, alt: [0.8, 0.75, 0.7] }),
    pad: plantMaterial({ vert: 'float', map: padTexture(q ? 512 : 256), rough: 0.3, trans: 0.25, range: rr.pad, alt: [1.45, 0.8, 0.45], curl: 0.55, under: '1.5,.55,.6' }), cab: plantMaterial({ vert: 'float', rough: 0.8, trans: 0.45, range: rr.cab, alt: [1.25, 1.12, 0.75] }),
    lily: plantMaterial({ vert: 'float', soft: true, rough: 0.55, trans: 0.9, range: rr.lily, alt: [0.24, 0.25, 0.92], petal: 1 }),
  };
  const D = q ? { mid: plantDepth({ vert: 'mid', map: ball, cut: 0.62 }), card: plantDepth({ vert: 'card', map: wall, cut: CUT }), arum: plantDepth({ vert: 'plant', range: rr.arum }), reed: plantDepth({ vert: 'plant', range: rr.reed }) } : {};
  const L = (geo, mat, cap, o) => new Layer(geo, mat, cap, { parent: root, ...o }), mid = G.papyrusMid(lite ? 2 : 3);
  const near0 = L(G.papyrusNear(q), M.near, [700, 1500, 3000][q], { name: 'papyrus-near' }), near1 = L(mid, M.mid, [1600, 3000, 6500][q], { name: 'papyrus-stand-in', shadow: D.mid }), mid1 = L(mid, M.mid, [4500, 9000, 17000][q], { name: 'papyrus-mid' }), wallL = L(G.card(), M.card, 8000, { name: 'papyrus-wall', shadow: D.card });
  // the detailed plants are for the eye only; reflection and shadows use their two-card stand-ins
  let eyeN = 0; near0.mesh.onBeforeRender = (r, s, c) => { near0.g.instanceCount = c === camera ? near0.n : 0; };
  for (const l of [mid1, wallL]) l.mesh.onBeforeRender = (r, s, c) => { FU.uCut.value = c === camera && !quality.lite ? 1 : 1.5; }; // the reflection has no multisampling: thin the umbels there
  near1.mesh.onBeforeRender = (r, s, c) => { near1.g.instanceCount = c === camera ? 0 : eyeN; FU.uCut.value = c === camera && !quality.lite ? 1 : 1.5; }; near1.mesh.onBeforeShadow = () => { near1.g.instanceCount = near1.n; };
  const seg = [2, 3, 3][q], simple = [
    [tufts, [[1, L(G.grass([8, 10, 12][q], seg - 1, 3, { spread: 0.45, w: 0.03, r0: 0.42, root: '#2a3a14', tip: '#72893a' }), M.tuft, [2500, 6000, 12000][q], { name: 'grass', layer: 1 })]], rr.tuft, 0.6],
    [swards, [[1, L(G.grass([11, 14, 18][q], 2, 6, { spread: 0.7, w: 0.07, r0: 1.5, root: '#36491c', tip: '#7d9c40' }), M.sward, 1200, { name: 'sward', layer: 1 })]], rr.sward, 0.6],
    [sedges, [[1, L(G.grass([10, 14, 18][q], seg, 5, { spread: 0.62, w: 0.026, r0: 0.16, root: '#26331a', tip: '#7f9b46', heads: 6 }), M.sedge, [900, 2200, 4500][q], { name: 'sedge', layer: lite ? 1 : 0 })]], rr.sedge, 1],
    [arums, [[1, L(G.arum(q), M.arum, 700, { name: 'arum', shadow: D.arum })]], rr.arum, 1.3],
    [reeds, [[1, L(G.typha(q), M.reed, 700, { name: 'bulrush', shadow: D.reed })]], rr.reed, 2.5],
    [ferns, [[1, L(G.fern(q), M.fern, [500, 1000, 1800][q], { name: 'fern', layer: lite ? 1 : 0 })]], rr.fern, 1.2],
    [heaps, [[1, L(G.thatch(q), M.heap, [400, 800, 1200][q], { name: 'thatch', layer: 1 })]], rr.heap, 1.2],
    [cabbages, [[0.4, L(G.pistia(q), M.cab, [500, 1000, 2200][q], { name: 'pistia', layer: 1 })], [1, L(G.pistia(0), M.cab, [1200, 2200, 4500][q], { name: 'pistia-far', layer: 1 })]], rr.cab, 0.2],
    [pads, [[0.13, L(G.pad(q > 1 ? 26 : 18, 2), M.pad, [900, 1500, 2600][q], { name: 'pads', layer: 1 })], [1, L(G.pad(lite ? 7 : 9, 1), M.pad, [5000, 9000, 16000][q], { name: 'pads-far', layer: 1 })]], rr.pad, 0.2],
    [lilies, [[0.24, L(G.lily(q), M.lily, 500, { name: 'lilies' })], [1, L(G.lily(0), M.lily, 1200, { name: 'lilies-far', layer: lite ? 1 : 0 })]], rr.lily, 0.3],
  ].map(([recs, lods, range, tall]) => { if (lite && lods.length > 1) lods.shift()[1].mesh.removeFromParent(); return { f: new Field(recs, tall), lods, range }; }); // lite: one simple shape at every distance
  const fStem = new Field(stems, 5), fCard = new Field(cards, 5.4);

  mark('fields');
  // ---- choose what to draw ----
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), cells = [], order = [], last = { x: 1e9, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 0, fov: 0, asp: 0 };
  const wide = new THREE.PerspectiveCamera(); wide.matrixAutoUpdate = false;
  for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) { const c = { k: j * NC + i, x: -HALF + (i + 0.5) * CELL, z: -HALF + (j + 0.5) * CELL, d: 0, seen: false }; const k = c.k; if (fStem.start[k + 1] > fStem.start[k] || fCard.start[k + 1] > fCard.start[k] || simple.some(s => s.f.start[k + 1] > s.f.start[k])) cells.push(c); }
  const byDist = (a, b) => a.d - b.d, CR = CELL * 0.7072;
  function rebuild() {
    const p = camera.position, z = clamp(Math.tan(0.54) / Math.tan(camera.fov * Math.PI / 360), 1, [1.6, 2.2, 3][q]), nearR = NEAR * Math.min(z, 1.5), midR = MID * z; FU.uZoom.value = z;
    wide.fov = Math.min(150, camera.fov + 9); wide.aspect = camera.aspect * 1.06; wide.near = 0.05; wide.far = 600; wide.updateProjectionMatrix(); frustum.setFromProjectionMatrix(pm.multiplyMatrices(wide.projectionMatrix, camera.matrixWorldInverse));
    order.length = 0; for (const c of cells) { c.d = hyp(c.x - p.x, c.z - p.z); if (c.d > EDGE * z) continue; sph.center.set(c.x, 2.2, c.z); sph.radius = CR + 2.6; c.seen = frustum.intersectsSphere(sph); if (c.seen || c.d < SHADOW + CR) order.push(c); }
    order.sort(byDist);
    near0.n = near1.n = mid1.n = wallL.n = 0; const S = fStem.d, C = fCard.d, m = camera.matrixWorld.elements, fl = hyp(m[8], m[10]) || 1, fx = -m[8] / fl, fz = -m[10] / fl, steep = Math.abs(m[9]) > 0.6;
    const slope = steep ? 1e6 : Math.tan(Math.min(1.5, Math.atan(Math.tan(wide.fov * Math.PI / 360) * wide.aspect) + Math.abs(m[9]) * 0.5)), out = (dx, dz, r) => Math.abs(dx * fz - dz * fx) > Math.max(0, dx * fx + dz * fz) * slope + r; // outside the view wedge, seen from above
    for (const c of order) { if (c.d > midR * 1.12 + CR) break; if (!c.seen) continue; // front to back, so hidden fragments fail the depth test early
      for (let i = fStem.start[c.k] * 8, e = fStem.start[c.k + 1] * 8; i < e; i += 8) { const dx = S[i] - p.x, dz = S[i + 2] - p.z, d = Math.sqrt(dx * dx + dz * dz), h = S[i + 7]; if (d > midR * 1.12 || out(dx, dz, 1.6)) continue; if (d < nearR * (0.86 + 0.28 * h)) { near0.push(S, i); near1.push(S, i); } else if (d < midR * (0.88 + 0.24 * fract(h * 57.3))) mid1.push(S, i); } }
    eyeN = near1.n;
    if (SHADOW) for (const c of order) { if (c.d > SHADOW + CR) break; for (let i = fStem.start[c.k] * 8, e = fStem.start[c.k + 1] * 8; i < e; i += 8) { const d = hyp(S[i] - p.x, S[i + 2] - p.z); if (d < SHADOW && !(c.seen && d < nearR * (0.86 + 0.28 * S[i + 7]) && !out(S[i] - p.x, S[i + 2] - p.z, 1.6))) near1.push(S, i); } }
    for (const c of order) for (let i = fCard.start[c.k] * 8, e = fCard.start[c.k + 1] * 8; i < e; i += 8) if (C[i + 5] !== 1 || hyp(C[i] - p.x, C[i + 2] - p.z) > midR * 0.5) wallL.push(C, i);
    FU.uFar.value = MID; near0.done(); near1.done(); mid1.done(); wallL.done();
    for (const s of simple) { const F = s.f.d, st = s.f.start, far = s.range.value * z; for (const l of s.lods) l[1].n = 0;
      for (const c of order) { if (c.d > far + CR) break; if (!c.seen) continue; for (let i = st[c.k] * 8, e = st[c.k + 1] * 8; i < e; i += 8) { const dx = F[i] - p.x, dz = F[i + 2] - p.z, d = Math.sqrt(dx * dx + dz * dz), h = F[i + 7]; if (d > far * s.f.h[i >> 3] || out(dx, dz, 1)) continue; for (const l of s.lods) if (d < far * l[0] * (l[0] === 1 ? 1 : 0.85 + 0.3 * h)) { l[1].push(F, i); break; } } }
      for (const l of s.lods) l[1].done(); }
  }
  const all = [near0, near1, mid1, wallL, ...simple.flatMap(s => s.lods.map(l => l[1]))];
  const chunks = root.children[0].children; if (lite) for (const m of chunks) { m.geometry.computeBoundingSphere(); m.layers.set(1); }
  function update() {
    if (lite) for (const m of chunks) { const s = m.geometry.boundingSphere, c = s.center; m.visible = hyp(c.x - camera.position.x, c.z - camera.position.z) - s.radius < 34 * FU.uZoom.value; } // farther ground is hidden by papyrus or black under water
    const p = camera.position, r = camera.quaternion, a = last; FU.uCam.value.copy(p); syncFace(); FU.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / (view.renderer.domElement.height || 1080);
    if (hyp(p.x - a.x, p.y - a.y, p.z - a.z) < 0.45 && Math.abs(r.x * a.qx + r.y * a.qy + r.z * a.qz + r.w * a.qw) > 0.9997 && Math.abs(camera.fov - a.fov) < 0.8 && camera.aspect === a.asp) return;
    a.x = p.x; a.y = p.y; a.z = p.z; a.qx = r.x; a.qy = r.y; a.qz = r.z; a.qw = r.w; a.fov = camera.fov; a.asp = camera.aspect; camera.updateMatrixWorld(); rebuild();
  }
  const stats = () => ({ marks, plants: { stems: fStem.n, cards: fCard.n, tufts: tufts.length / 8, sedges: sedges.length / 8, arums: arums.length / 8, reeds: reeds.length / 8, ferns: ferns.length / 8, pads: pads.length / 8, cabbages: cabbages.length / 8, lilies: lilies.length / 8 }, ground: root.children[0].userData.tris, drawn: Object.fromEntries(all.map(l => [l.mesh.name.slice(6), [l.n, Math.round(l.n * l.tris), l.lost]])) });
  return { update, padsNear, root, stats, rebuild };
}

// Photograph umbels and stretches of wall with the detailed geometry: albedo + coverage, lit later by the material.
function bake(renderer, atlas, q) {
  const mat = bakeMaterial(atlas), R = rng(5), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
  const shoot = (geo, inst, W, H, w, h, cut, post, keep = 0.95) => { // W x H metres into w x h texels, four tiles side by side
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const d = new THREE.InstancedInterleavedBuffer(new Float32Array(inst), 8, 1); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(d, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(d, 4, 4)); g.instanceCount = inst.length / 8;
    const m = new THREE.Mesh(g, mat), rt = new THREE.WebGLRenderTarget(w, h, { generateMipmaps: false }), px = new Uint8Array(w * h * 4); m.frustumCulled = false; sc.clear(); sc.add(m); cam.left = 0; cam.right = W; cam.top = H[1]; cam.bottom = H[0]; cam.position.set(0, 0, 20); cam.updateProjectionMatrix();
    const old = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha(), ac = renderer.autoClear, sh = renderer.shadowMap.autoUpdate; renderer.getClearColor(cc); renderer.autoClear = true; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); renderer.setRenderTarget(old); renderer.setClearColor(cc, ca); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sh; rt.dispose(); g.dispose(); post?.(px, w, h);
    return mipTexture(px, w, h, cut, { aniso: 2, keep });
  };
  const ball = [], wall = [];
  // one ball per tile, tile width 2.24 radii (matches the mid-distance card)
  const pick = () => { let s; do s = R(); while (hs(s, 57.1) < 0.16); return s; };
  for (let i = 0; i < 4; i++) ball.push(i + 0.5, -3, 0, 4, 0, 0, 15, pick()); mat.uniforms.uBall.value = 0.5 / 1.12;
  const ballT = shoot(G.papyrusBall(q), ball, 4, [0.5, 1.5], 1024, 256, 0.4, (px, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = (x % h) / h - 0.5, v = y / h - 0.5, r = hyp(u, v) * 2, n = noise2(Math.atan2(v, u) * 11 + 40, (x / h | 0) * 9 + r * 1.5); if (r > 0.42 + 0.62 * n) px[(y * w + x) * 4 + 3] *= 0.12; else px[(y * w + x) * 4 + 3] *= 1 - 0.3 * smooth(0.3, 0.9, r); } }, 0.72); mat.uniforms.uBall.value = 0;
  const W = 3; for (let i = 0; i < 4; i++) for (let k = 0, n = 78; k < n; k++) { const z = R(), x = clamp((R() + R() + R()) / 3 * 1.5 - 0.25, 0.09, 0.91), h = lerp(3.0, 4.3, R()) * (z > 0.72 && R() < 0.4 ? 0.6 : 1), dead = R() < 0.12; wall.push((i + x) * W, -0.1, z * 1.6, h, (R() - 0.5) * (dead ? 1 : 0.35), 0.2, Math.round(lerp(4, 15, z)) + (dead ? 0.7 : R() * 0.05), R()); }
  const wallT = shoot(G.papyrusNear(q), wall, W * 4, [0, 4.6], q > 1 ? 2048 : 1024, q > 1 ? 1024 : 512, 0.4, (px, w, h) => { // close the gaps low down with the darkness of the stems behind
    const tw = w / 4; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4; if (px[k + 3]) continue; const u = (x % tw) / tw, st = noise2(x * 24 / tw, y * 0.012 + 3), top = 0.62 * smooth(0, 0.16, Math.min(u, 1 - u)) + 0.2 * (st - 0.5) + 0.1 * (noise2(x * 90 / tw, 7) - 0.5); if (y / h > top) continue; const b = 0.45 + 0.75 * st * st + 0.5 * y / h, t = smooth(0.24, 0.02, y / h + 0.16 * (st - 0.5)); px[k] = lerp(30, 88, t) * b; px[k + 1] = lerp(38, 70, t) * b; px[k + 2] = lerp(19, 36, t) * b; px[k + 3] = 255; }
  });
  return { ball: ballT, wall: wallT };
}
