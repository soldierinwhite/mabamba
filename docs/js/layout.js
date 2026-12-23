// The map. Pure data and functions, no rendering. Metres. Water surface is y = 0. North is -z, east is +x.
import { noise2, smooth, clamp } from './shared.js';

export const WORLD = 230;                // the playable area lies within +-WORLD
export const START = { x: 0, z: 172, heading: 0 }; // heading 0 faces north (-z); positive turns left (three.js rotation.y)

// water: lagoons are circles [x, z, r]; channels are polylines with a half width
export const LAGOONS = [
  [0, 176, 12], [0, 92, 30], [22, 84, 20], [-22, 98, 18], [0, 18, 14], [-105, 45, 30], [-125, 30, 22],
  [-138, -12, 15], [-92, -76, 11], [-38, -168, 16], [98, -95, 17], [-4, -40, 7],
];
export const CHANNELS = [
  { hw: 5,   p: [[0, 178], [-6, 150], [4, 125], [0, 100]] },
  { hw: 4.5, p: [[0, 65], [-5, 48], [2, 30], [0, 18]] },
  { hw: 4.5, p: [[0, 18], [-40, 26], [-70, 40], [-90, 45]] },
  { hw: 5,   p: [[-125, 15], [-140, -10], [-132, -35]] },
  { hw: 3.1, p: [[-132, -35], [-115, -60], [-92, -76], [-70, -100], [-50, -112], [-25, -105]] },
  { hw: 3.3, p: [[0, 18], [8, -10], [-4, -40], [6, -70], [-5, -95], [-25, -105]] },
  { hw: 3,   p: [[-25, -105], [-5, -118], [5, -135], [-5, -150], [-24, -160], [-38, -168]] },
  { hw: 4.5, p: [[0, 18], [40, 14], [68, 20]] },
  { hw: 4,   p: [[110, -26], [118, -55], [105, -80], [98, -95]] },
  { hw: 3.2, p: [[98, -95], [75, -110], [45, -105], [20, -112], [-5, -118]] },
];
export const ISLAND = { x: 110, z: 20, r: 34, moat: 12 };  // forest island and the ring of water round it

// land that is not papyrus: kind, centre, radius
export const ZONES = [
  { kind: 'meadow',   x: 56,   z: 88,   r: 20 },  // short green sedge; cranes
  { kind: 'mud',      x: -159, z: -12,  r: 13 },  // bare sloping bank; crocodile
  { kind: 'clearing', x: -46,  z: -186, r: 14 },  // low floating plants and shallow pools; shoebill
  { kind: 'clearing', x: -96,  z: -91,  r: 9 },   // flooded glade; sitatunga
  { kind: 'landing',  x: 0,    z: 194,  r: 14 },  // trodden grass, jetty, a few canoes
  { kind: 'forest',   x: ISLAND.x, z: ISLAND.z, r: ISLAND.r + 2 },
];
export const PLACES = [ // names shown to the player
  { name: 'Mabamba landing',  x: 0,    z: 176,  r: 22 }, { name: 'Lily lagoon',      x: 0,    z: 90,  r: 45 },
  { name: 'The crossroads',   x: 0,    z: 18,   r: 16 }, { name: 'Hippo pool',       x: -112, z: 40,  r: 42 },
  { name: 'Crocodile bend',   x: -140, z: -12,  r: 26 }, { name: 'Sitatunga reach',  x: -92,  z: -78, r: 32 },
  { name: 'Fig island',       x: 110,  z: 20,   r: 56 }, { name: 'Otter creek',      x: 98,   z: -92, r: 28 },
  { name: 'The narrows',      x: 0,    z: -55,  r: 34 }, { name: 'Shoebill clearing', x: -38, z: -172, r: 30 },
  { name: 'The maze',         x: 0,    z: -122, r: 36 },
];

// objects that must exist at exact places. flora.js builds the scenery; animals rely on the perch points.
// y is the top of the perch, where feet go. dir is the heading (rotation.y) the object runs along.
export const SITES = {
  deadTree:   { x: 71, z: 47, perch: [71.4, 9.2, 47.2] },          // tall bare snag on the moat's outer shore; fish eagle
  eagleWater: { x: 72, z: 34 },                                    // where the eagle fishes
  figTrees:   [ [100, 6, 13], [118, 10, 15], [108, 30, 16], [126, 28, 12], [92, 24, 12] ], // x, z, height
  colobusBranches: [ [91, 7.0, 13], [89, 6.2, 22], [101, 8.2, -4] ],   // x, y, z: tops of stout horizontal boughs reaching out over the west and north shore
  logs: [                                                          // floating or half-sunk logs: x, z, length, dir, top y
    { x: 90,  z: -103, len: 5.5, dir: 0.5,  y: 0.32 }, { x: 105, z: -88, len: 4.5, dir: -0.9, y: 0.28 },
    { x: -128, z: 47,  len: 5,   dir: 0.2,  y: 0.25 },
  ],
  rocks: [ [108, -101, 1.3], [110, -98, 0.9], [86, -92, 1.0] ],    // x, z, radius; otter creek
  kingfisherReeds: [ [7.2, 0.95, 46], [-2.5, 1.05, -14], [13, 0.9, -72], [80, 0.95, -103] ], // x, y, z: bent reed stems over the water, perch at y
  frogStem:   { x: -9.8, y: 0.62, z: -42.5 },                      // upright broad reed leaf, west edge of the pool in the narrows
  gonolekStems: [ [2.5, 1.9, -58], [-1.8, 2.1, -64], [11, 2.0, -66], [2, 1.8, -98], [-12, 2.0, -97] ], // papyrus stems at the channel edge
  shoebill:   { x: -45, z: -181.5 },
  shoebillAlt:{ x: -53, z: -174 },
  sitatunga:  [ [-97, -87.5], [-101, -90], [-93, -89] ],
  cranes:     [ [46, 86], [49, 90] ],
  jacanas:    [ [-14, 106], [18, 98], [28, 80], [-20, 88] ],
  hippos:     [ [-112, 50], [-118, 44], [-108, 40], [-121, 52], [-114, 56] ],
  croc:       { x: -151.5, z: -12, heading: Math.PI / 2 * 0.8 },   // lies on the mud, head towards the water (+x)
  crocWater:  { x: -138, z: -20 },
  otters:     [ [90, -103], [98, -95], [108, -99] ],
  papyrusIslets: [ [-6, 80, 3.2], [14, 104, 2.4], [-104, 30, 3] ], // small round papyrus clumps standing in lagoons: x, z, r (solid)
};

const hyp = Math.hypot;
function seg(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz));
  return hyp(px - a[0] - dx * t, pz - a[1] - dz * t);
}
// signed distance to the shore: negative on water, positive on land (approximate metres)
function shoreExact(x, z) {
  let d = 1e9;
  for (const [cx, cz, r] of LAGOONS) d = Math.min(d, hyp(x - cx, z - cz) - r);
  for (const c of CHANNELS) for (let i = 1; i < c.p.length; i++) d = Math.min(d, seg(x, z, c.p[i - 1], c.p[i]) - c.hw);
  const ri = hyp(x - ISLAND.x, z - ISLAND.z);
  d = Math.min(d, Math.abs(ri - ISLAND.r - ISLAND.moat / 2) - ISLAND.moat / 2);
  const w = smooth(-14, -2, d);        // ragged edges, open middle
  d += ((noise2(x * 0.16, z * 0.16) - 0.5) * 2.4 + (noise2(x * 0.5 + 9, z * 0.5) - 0.5) * 1.1) * w;
  for (const [cx, cz, r] of SITES.papyrusIslets) d = Math.max(d, r - hyp(x - cx, z - cz));
  return d;
}
const N = 512, SPAN = 512, HALF = SPAN / 2, grid = new Float32Array((N + 1) * (N + 1)); // 1 m cells
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) grid[j * (N + 1) + i] = shoreExact(i - HALF, j - HALF);
export function shore(x, z) {
  const fx = clamp(x + HALF, 0, N - 0.001), fz = clamp(z + HALF, 0, N - 0.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * (N + 1) + i;
  return (grid[k] * (1 - u) + grid[k + 1] * u) * (1 - v) + (grid[k + N + 1] * (1 - u) + grid[k + N + 2] * u) * v;
}
export function shoreNormal(x, z) { // unit vector pointing from land to open water
  const e = 0.8, gx = shore(x + e, z) - shore(x - e, z), gz = shore(x, z + e) - shore(x, z - e), l = hyp(gx, gz) || 1;
  return [-gx / l, -gz / l];
}
export function zoneAt(x, z) { // 'papyrus' unless inside a zone
  for (const s of ZONES) if (hyp(x - s.x, z - s.z) + (noise2(x * 0.3, z * 0.3) - 0.5) * 3 < s.r) return s.kind;
  return 'papyrus';
}
export function height(x, z) { // ground or lake bed
  const s = shore(x, z);
  if (s < 0) return -0.12 - smooth(0, 7, -s) * 1.7 - smooth(0, 1.2, -s) * 0.25;
  const k = zoneAt(x, z);
  if (k === 'forest') return -0.12 + smooth(0, 3, s) * 0.8 + smooth(2, 16, s) * 2.4 + noise2(x * 0.2, z * 0.2) * 0.3;
  if (k === 'mud') return -0.12 + s * 0.11 + noise2(x * 0.8, z * 0.8) * 0.06;
  if (k === 'clearing') return -0.12 + smooth(0, 10, s) * 0.16 + (noise2(x * 0.45, z * 0.45) - 0.5) * 0.18;
  if (k === 'landing') return -0.12 + smooth(0, 5, s) * 0.8 + smooth(4, 14, s) * 0.5;
  return -0.12 + smooth(0, 1.5, s) * 0.3 + noise2(x * 0.3, z * 0.3) * 0.12;
}
export const isWater = (x, z) => shore(x, z) < 0;
export function placeAt(x, z) {
  let best = null, bd = 0;
  for (const p of PLACES) { const d = 1 - hyp(x - p.x, z - p.z) / p.r; if (d > bd) { bd = d; best = p.name; } }
  return best;
}
// solid things the canoe bumps into (the shore itself is handled through shore())
export const OBSTACLES = [
  ...SITES.logs.flatMap(l => [-0.35, 0, 0.35].map(k => ({ x: l.x + Math.sin(l.dir) * l.len * k, z: l.z + Math.cos(l.dir) * l.len * k, r: 0.55 }))),
  ...SITES.rocks.map(([x, z, r]) => ({ x, z, r })),
];

// slide a point along the shore gradient until shore() equals target (so perches really sit at the water's edge)
function snap(x, z, target) {
  for (let i = 0; i < 60; i++) { const e = target - shore(x, z); if (Math.abs(e) < 0.05) break; const [nx, nz] = shoreNormal(x, z), s = clamp(e, -1, 1) * 0.7; x -= nx * s; z -= nz * s; }
  return [x, z];
}
for (const p of SITES.kingfisherReeds) [p[0], p[2]] = snap(p[0], p[2], -0.9);
for (const p of SITES.gonolekStems) [p[0], p[2]] = snap(p[0], p[2], 0.35);
[SITES.frogStem.x, SITES.frogStem.z] = snap(SITES.frogStem.x, SITES.frogStem.z, -0.5);
[SITES.croc.x, SITES.croc.z] = snap(SITES.croc.x - 3, SITES.croc.z, 3);
SITES.rocks.forEach((p, i) => { [p[0], p[1]] = snap(p[0], p[1], i === 1 ? -1.2 : -2.2); });
SITES.sitatunga = SITES.sitatunga.map(p => snap(p[0], p[1], 3));
SITES.cranes = SITES.cranes.map((p, i) => snap(p[0], p[1], 4 + i * 2.5));
