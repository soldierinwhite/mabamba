// Trees, palms and undergrowth. Every maker appends to out = { wood: Geo, leaf: Geo }.
import * as THREE from 'three';
import { lerp, clamp, smooth, noise2, quality } from '../shared.js';
import { V, curve } from './geo.js';
import { CELL } from './mats.js';

const n = V(), a1 = V(), a2 = V(), p = V(), TAU = Math.PI * 2, UP = V(0, 1, 0);
const tint = (r, b = 1, w = .12) => { const k = b * (1 + (r() - .5) * w * 2), y = (r() - .5) * w; return [k * (1 + y), k, k * (1 - y)]; };

/* A domed leaf card: a seven-sided outline that hugs the round spray, so little transparent area is drawn.
   shadeN(point, out) gives the lighting normal, so many cards light up as one soft mass. */
export function card(g, c, dir, s, roll, cell, col, flex, shadeN, dome = .1, sides = quality.lite ? 5 : 7) {
  const [u0, v0, uw, vh] = CELL[cell]; n.copy(dir).normalize(); a1.crossVectors(Math.abs(n.y) > .95 ? V(1, 0, 0) : UP, n).normalize(); a2.crossVectors(n, a1);
  const put = (x, y, z, k) => { p.copy(c).addScaledVector(a1, x * s).addScaledVector(a2, y * s).addScaledVector(n, z * s); const N = shadeN(p); return g.vert(p.x, p.y, p.z, N.x, N.y, N.z, u0 + uw * (.5 + .5 * (x * Math.cos(roll) - y * Math.sin(roll))), v0 + vh * (.5 + .5 * (x * Math.sin(roll) + y * Math.cos(roll))), typeof col === 'function' ? col(p, k) : col, flex); };
  const m = put(0, 0, dome, 0), f = g.verts; for (let i = 0; i < sides; i++) { const a = i / sides * TAU; put(Math.cos(a) * .97, Math.sin(a) * .97, 0, 1); }
  for (let i = 0; i < sides; i++) g.i.push(m, f + i, f + (i + 1) % sides);
}

// arching strip from the frond or liana cells. path: Vector3[]; width in metres. fold makes a shallow V.
export function frond(g, path, width, cell, col, flex, side = null, fold = .35) {
  const [u0, v0, uw, vh] = CELL[cell], N = path.length, S = V(), T = V(), Q = V(), base = g.verts;
  for (let i = 0; i < N; i++) {
    T.subVectors(path[Math.min(N - 1, i + 1)], path[Math.max(0, i - 1)]).normalize(); if (side) S.copy(side); else S.crossVectors(T, UP); if (S.lengthSq() < 1e-4) S.set(1, 0, 0); S.addScaledVector(T, -S.dot(T)).normalize(); Q.crossVectors(S, T);
    const t = i / (N - 1), c = typeof col === 'function' ? col(t) : col, fx = flex * t * t;
    for (const k of [-1, 0, 1]) { p.copy(path[i]).addScaledVector(S, k * width * .5).addScaledVector(Q, -Math.abs(k) * width * .5 * fold); a1.copy(Q).addScaledVector(S, k * .45).normalize(); g.vert(p.x, p.y, p.z, a1.x, a1.y, a1.z, u0 + uw * t, v0 + vh * (.5 + k * .49), c, fx); }
  }
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < 2; k++) { const a = base + i * 3 + k; g.i.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
}

/* Branch network: nodes know their distance from the root, and every leaf puff is joined to the best node. */
class Skeleton {
  constructor(out, rnd, col, sides = 7) { this.o = out; this.r = rnd; this.col = col; this.nodes = []; this.sides = sides; }
  limb(pts, r0, r1, { moss = .3, sides = this.sides, from = 0, knob = .06, pw = .8, radii } = {}) {
    const ph = this.r() * 9, R = radii ? t => radii[Math.round(t * (pts.length - 1))] : t => lerp(r0, r1, Math.pow(t, pw)); let d = from;
    this.o.wood.tube(pts, R, { sides, col: this.col, moss, knob: (a, t) => 1 + knob * Math.sin(a * 2 + t * 7 + ph) + knob * .6 * Math.sin(a * 3 - t * 13 + ph), uOff: this.r() });
    pts.forEach((q, i) => { if (i) d += q.distanceTo(pts[i - 1]); if (i > 0) this.nodes.push({ p: q, r: R(i / (pts.length - 1)), d }); });
  }
  join(target, tipR = .012, { sag = .1, n = 5, moss = .1, grow = .013 } = {}) {
    let best = null, bs = 1e9; for (const q of this.nodes) { const L = q.p.distanceTo(target), s = L + q.d * .22 + Math.max(0, q.p.y - target.y) * .9; if (s < bs && q.r > tipR) { bs = s; best = q; } }
    if (!best) return null; const L = best.p.distanceTo(target), r = this.r, mid = best.p.clone().lerp(target, .5).add(V((r() - .5) * L * .22, L * sag * (r() + .3), (r() - .5) * L * .22));
    this.limb(curve([best.p, mid, target], n), Math.min(best.r * .72, tipR + L * grow), tipR, { sides: Math.max(quality.lite ? 3 : 4, this.sides - 3), from: best.d, moss, pw: .6 }); return best;
  }
}

/* Foliage puff: a handful of cards in a flattened ball. crown: { c, r } used for lighting normal and inner darkness. */
function puff(out, c, R, k, size, cell, crown, rnd, { bright = 1, flex = .7, flat = .62, blocked, wild = 1 } = {}) {
  const N = V(), shade = q => N.set((q.x - c.x) / R * .55 + (q.x - crown.c.x) / crown.r * .8 + (rnd() - .5) * .16, (q.y - c.y) / R * .7 + (q.y - crown.c.y) / crown.h * .55 + .34, (q.z - c.z) / R * .55 + (q.z - crown.c.z) / crown.r * .8 + (rnd() - .5) * .16).normalize();
  const tn = tint(rnd, bright, .15), dir = V(), pos = V();
  for (let i = 0; i < k; i++) {
    const a = rnd() * TAU, y = lerp(-.55, 1, (i + rnd()) / k), w = Math.sqrt(Math.max(0, 1 - y * y)) * (.75 + .3 * rnd()), sh = lerp(1, lerp(.45, 1.35, rnd()), wild - 1 > 0 ? 1 : 0); dir.set(Math.cos(a) * w, y, Math.sin(a) * w); pos.set(c.x + dir.x * R * sh, c.y + dir.y * R * flat * sh, c.z + dir.z * R * sh);
    if (blocked?.(pos, size * .5)) continue;
    dir.y = dir.y * .8 + .28; dir.x += (rnd() - .5) * wild; dir.z += (rnd() - .5) * wild;
    card(out.leaf, pos, dir, size * lerp(.8, 1.15, rnd()) * .5, rnd() * TAU, cell, q => { const ao = clamp(.42 + .42 * (q.y - c.y + R * flat) / (2 * R * flat) + .3 * Math.hypot(q.x - crown.c.x, (q.y - crown.c.y) * crown.r / crown.h, q.z - crown.c.z) / crown.r, .3, 1.12); return [tn[0] * ao, tn[1] * ao, tn[2] * ao]; }, flex, shade);
  }
}

/* A great strangler fig: buttressed trunk wrapped in fused roots, spreading limbs, hanging roots, layered crown.
   boughs: [{ p: [x, y, z] top of the perch, dir: [x, z], back, fwd }] become level limbs. blocked(pos, r): keep this air open. */
export function fig(out, { x, z, h, spread, rnd: r, height, boughs = [], blocked, detail = 1, far = false }) {
  const g0 = height(x, z), top = g0 + h * .34, crown = { c: V(x, g0 + h * .60, z), r: spread, h: h * .40 }, lean = V((r() - .5) * .9, 0, (r() - .5) * .9), H = h * .34;
  const nb = 7, but = Array.from({ length: nb }, (_, i) => ({ a: i / nb * TAU + (r() - .5) * .5, L: lerp(1.0, 2.3, r()) * h / 14, hb: lerp(1.5, 3.1, r()) * h / 14, w: lerp(.10, .17, r()) })), r0 = .052 * h, s0 = r() * 50;
  const axis = y => V(x + lean.x * Math.pow(Math.max(0, y / H), 1.6), g0 + y, z + lean.z * Math.pow(Math.max(0, y / H), 1.6));
  const RAD = (a, y) => { const t = clamp(y / H), core = r0 * lerp(1.12, .86, t) * (1 + .22 * smooth(.75, 1, t)); let k = 1 + .10 * Math.sin(a * 5 + y * .9 + s0) + .075 * Math.sin(a * 9 - y * 1.7 + s0) + .10 * (noise2(a * 3 + s0, y * 1.1) - .5), e = 0;
    for (const b of but) { const c = b.a + .12 * Math.sin(y * 1.3 + b.L * 9), d = Math.abs(((a - c) % TAU + TAU * 1.5) % TAU - Math.PI), f = clamp(1 - y / b.hb), rad = b.L * Math.pow(f, 2.3); e = Math.max(e, rad * Math.exp(-Math.pow(d / (b.w * (1 + 1.2 * (1 - f))), 2))); } return core * k + e; };
  const wc = [1, 1, 1], nu = far ? 18 : Math.round(lerp(40, 84, detail)), nv = far ? 8 : Math.round(lerp(16, 30, detail)), o = out.wood;
  o.loft(nu, nv, (u, v, q) => { const top = Math.max(0, (v - .9) / .1), y = lerp(-.7, H + r0 * .5, Math.pow(v, 1.25)), a = u * TAU, A = axis(Math.max(0, y)), R = RAD(a, Math.max(0, y)) * Math.sqrt(Math.max(0, 1 - top * top)); q.set(A.x + Math.cos(a) * R, g0 + y, A.z + Math.sin(a) * R); }, { uv: [Math.round(r0 * 7), H / 1.1], col: (u, v) => { const k = lerp(.62, 1, smooth(0, .4, v)); return [k, k, k]; }, moss: (u, v) => lerp(.95, .35, v), dir: 1 });
  // roots that hug the trunk, then run out over the ground
  const nr = far ? 0 : Math.round(12 * detail) + 3;
  for (let i = 0; i < nr; i++) {
    const a0 = r() * TAU, sw = (r() - .5) * 2.4, f = r() * 9, rr = lerp(.05, .13, r()) * h / 14, pts = [], run = lerp(1.5, 5, r()), amp = lerp(.05, .28, r());
    for (let k = 0; k <= 12; k++) { const y = H * 1.02 * (1 - k / 12), a = a0 + sw * k / 12 + amp * Math.sin(y * 1.9 + f), R = RAD(a, y) + rr * .25, A = axis(y); pts.push(V(A.x + Math.cos(a) * R, A.y, A.z + Math.sin(a) * R)); }
    const e = pts[12], ea = a0 + sw + amp * Math.sin(f); for (let k = 1; k <= 7; k++) { const s = k / 7 * run, a = ea + .5 * Math.sin(s * 1.3 + f) * .5, q = V(e.x + Math.cos(a) * s, 0, e.z + Math.sin(a) * s); q.y = height(q.x, q.z) + rr * lerp(.4, -.9, k / 7); pts.push(q); }
    o.tube(pts, t => rr * (t < .62 ? lerp(.55, 1.05, t / .62) : lerp(1.05, .3, (t - .62) / .38)), { sides: 6, col: tint(r, .92, .08), moss: (u, t) => t * .85, uOff: r() });
  }
  const S = new Skeleton(out, r, wc, far ? 5 : detail > .6 ? 9 : 7);
  // perches first: level limbs that everything else gives way to
  for (const b of boughs) {
    const P = V(...b.p), d = V(b.dir[0], 0, b.dir[1]).normalize(), rad = t => lerp(.150, .098, t), At = V().copy(P).addScaledVector(d, -b.back), Bt = V().copy(P).addScaledVector(d, b.fwd);
    const lv = []; for (let k = 0; k <= 8; k++) { const q = At.clone().lerp(Bt, k / 8); q.y -= rad(k / 8) * .985; lv.push(q); }
    const E = lv[8], tipA = V().copy(E).addScaledVector(d, 1.5).add(V(0, .55, 0)), tipB = E.clone().addScaledVector(d, 1.0).add(V(d.z * 1.1, -.25, -d.x * 1.1));
    const st = axis(clamp(P.y - g0 - .9, H * .55, H * .97)), m = st.clone().lerp(lv[0], .5); m.y = lerp(st.y, lv[0].y, .62) - .05; m.addScaledVector(d, -.35);
    const pre = curve([st, m, lv[0].clone().addScaledVector(d, -.55).setY(lv[0].y - .03), lv[0]], 11).slice(0, -1), post = curve([E, E.clone().addScaledVector(d, .7).add(V(0, .12, 0)), tipA], 5).slice(1), np = pre.length;
    // one tube from trunk to tip; on the level part the radius is exact, so the top is where the feet go
    S.limb([...pre, ...lv, ...post], null, 0, { radii: [...pre.map((_, i) => lerp(.40, .152, Math.pow(i / np, .55))), ...lv.map((_, i) => rad(i / 8)), ...post.map((_, i) => lerp(.09, .03, (i + 1) / 5))], moss: .55, sides: quality.lite ? 7 : 14, knob: .015 });
    S.limb(curve([E, E.clone().lerp(tipB, .5), tipB], 4), .06, .02, { sides: 6 });
    for (const [tp, sz] of [[tipA.add(V(0, .3, 0)), 1.2], [tipB, .95]]) puff(out, tp, .7, 5, sz, 'fig', crown, r, { flex: .6 });
    for (const s of [.18, .55]) { const w = lv[Math.round(s * 8)], e = w.clone().add(V(-d.z * 1.3, 1.6, d.x * 1.3).multiplyScalar(Math.sign(b.behind ?? 1))); S.limb(curve([w, w.clone().lerp(e, .5).add(V(0, .25, 0)), e], 5), .05, .016, { sides: 5 }); puff(out, e, .8, 6, 1.2, 'fig', crown, r, {}); }
    b.a = [At.x, At.y, At.z]; b.b = [Bt.x, Bt.y, Bt.z];
  }
  // main limbs
  const nl = 7, off = r() * TAU;
  for (let i = 0; i < nl; i++) {
    const a = off + i / nl * TAU + (r() - .5) * .5, L = spread * lerp(.62, .85, r()), hi = i % 3 === 0, st = axis(H * lerp(.72, 1, r())), e = V(x + Math.cos(a) * L * (hi ? .55 : 1), g0 + h * (hi ? .84 : lerp(.55, .68, r())), z + Math.sin(a) * L * (hi ? .55 : 1));
    const m1 = st.clone().lerp(e, .33).add(V((r() - .5) * 1.0, h * .05, (r() - .5) * 1.0)), m2 = st.clone().lerp(e, .7).add(V((r() - .5) * 1.2, h * .035, (r() - .5) * 1.2)); if (!hi && blocked?.(m2, .5)) { e.y += 2.2; m2.y += 1.8; }
    S.limb(curve([st, m1, m2, e], far ? 7 : 12), .021 * h * lerp(.8, 1.15, r()), .05, { moss: .5, knob: .09 });
  }
  // crown: puffs spread evenly over the dome, some inside
  const want = far ? 34 : Math.round(lerp(44, 82, detail)), pts = []; let tries = 0;
  while (pts.length < want && tries++ < 4000) {
    const a = r() * TAU, y = lerp(-.42, 1, Math.pow(r(), .8)), w = Math.sqrt(1 - Math.min(1, y * y)), k = lerp(.72, 1, Math.sqrt(r())) * (1 + .16 * Math.sin(a * 3 + s0) + .1 * Math.sin(a * 5 + s0 * 2)), q = V(x + Math.cos(a) * w * spread * k, crown.c.y + y * crown.h * k, z + Math.sin(a) * w * spread * k);
    if (blocked?.(q, 1.2) || pts.some(s => s.distanceTo(q) < spread * .235 * (1 + (far ? .3 : 0)))) continue; pts.push(q);
  }
  pts.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  const cards = far ? 7 : Math.round(lerp(7, 12, detail)), size = far ? (quality.lite ? 3.1 : 2.5) : lerp(2.3, 1.75, detail);
  for (const q of pts) { S.join(q, .014, { sag: .12, n: far ? 3 : 5 }); puff(out, q, spread * .185, cards, size, 'fig', crown, r, { bright: lerp(.92, 1.08, r()), blocked }); }
  // hanging roots
  if (!far) { const cand = S.nodes.filter(q => q.r > .05 && q.p.y > g0 + 3 && Math.hypot(q.p.x - x, q.p.z - z) > 1.6);
    for (let i = 0; i < 26 * detail && cand.length; i++) { const b = cand[r() * cand.length | 0].p, k = 1 + (r() * 4 | 0), full = r() < .38; if (blocked?.(b.clone().setY(b.y - 1.5), .3)) continue;
      for (let j = 0; j < k; j++) { const s = V(b.x + (r() - .5) * .35, b.y - .02, b.z + (r() - .5) * .35), gy = height(s.x, s.z), L = full ? s.y - gy + .2 : (s.y - gy) * lerp(.25, .8, r()), w = lerp(.008, full ? .045 : .016, r() * r()), dx = (r() - .5) * .5, dz = (r() - .5) * .5, P = []; for (let q = 0; q <= 6; q++) { const t = q / 6; P.push(V(s.x + dx * t + .05 * Math.sin(t * 9 + j), s.y - L * t, s.z + dz * t + .05 * Math.cos(t * 8 + j))); }
        o.tube(P, t => w * lerp(1, full ? 1.4 : .35, t), { sides: 4, col: tint(r, .8, .15), moss: .15, uOff: r() }); } } }
  return { crown, nodes: S.nodes, top };
}

/* A smaller tree. kind: 'round' dense crown, 'flat' umbrella acacia, 'tall' clear bole with a small high crown, 'lean' over the water */
export function tree(out, { x, z, h, spread, rnd: r, height, kind = 'round', cell = 'fine', lean = [0, 0], blocked, detail = 1, bright = 1, trunk }) {
  const g0 = height(x, z), K = { round: [.62, .38, -.7], flat: [.86, .13, -.2], tall: [.74, .26, -.6], lean: [.68, .28, -.5] }[kind], c = V(x + lean[0], g0 + h * K[0], z + lean[1]), crown = { c, r: spread, h: h * K[1] }, R0 = trunk ?? .017 * h + .03, S = new Skeleton(out, r, tint(r, .95, .1), detail > .6 ? 8 : 6);
  const tt = c.clone().add(V((r() - .5) * .6, kind === 'flat' ? -h * .02 : -h * .02, (r() - .5) * .6)), base = V(x, g0 - .35, z), bend = V((r() - .5) * h * .1, h * .3, (r() - .5) * h * .1);
  S.limb(curve([base, V(x, g0 + .3, z).add(V(lean[0] * .05, 0, lean[1] * .05)), base.clone().lerp(tt, .45).add(V(bend.x - lean[0] * .12, 0, bend.z - lean[1] * .12)), tt], 12), R0 * 1.35, R0 * .42, { moss: .6, knob: .08, pw: .7 });
  const ang = r() * TAU, nl = kind === 'flat' ? 6 : 4; for (let i = 0; i < nl; i++) { const n0 = S.nodes[Math.round(S.nodes.length * lerp(.5, .85, i / nl))] || S.nodes[3], a = ang + i / nl * TAU + r() * .5, e = V(c.x + Math.cos(a) * spread * .6, c.y + crown.h * (kind === 'flat' ? -.1 : lerp(-.4, .4, r())), c.z + Math.sin(a) * spread * .6), src = S.nodes.filter((q, j) => j < 12 && q.p.y > g0 + h * (kind === 'flat' ? .3 : .28)); const st = (src[i * src.length / nl | 0] || n0).p; S.limb(curve([st, st.clone().lerp(e, .5).add(V(0, h * .04, 0)), e], 6), R0 * .55, .025, { knob: .07 }); }
  const want = Math.round((kind === 'flat' ? 26 : 22) * lerp(.7, 1.15, detail)), pts = []; let tries = 0, gap = spread * (kind === 'flat' ? .3 : .34);
  while (pts.length < want && tries++ < 1500) { const a = r() * TAU, y = lerp(K[2], 1, r()), w = Math.sqrt(1 - y * y), k = lerp(kind === 'flat' ? .35 : .65, 1, Math.sqrt(r())), q = V(c.x + Math.cos(a) * w * spread * k, c.y + y * crown.h * k, c.z + Math.sin(a) * w * spread * k); if (blocked?.(q, .9) || pts.some(s => s.distanceTo(q) < gap)) continue; pts.push(q); }
  for (const q of pts) { S.join(q, .009, { n: 4 }); puff(out, q, spread * .27, Math.round(lerp(5, 9, detail)), spread * lerp(.56, .46, detail), cell, crown, r, { bright: bright * lerp(.9, 1.1, r()), flat: kind === 'flat' ? .4 : .7, blocked }); }
  return { crown, nodes: S.nodes };
}

// Phoenix reclinata: a clump of slender leaning stems, each with a fountain of arching fronds
export function phoenix(out, { x, z, h, stems = 4, rnd: r, height, lean = [0, 0], blocked, detail = 1 }) {
  const g0 = height(x, z), a0 = r() * TAU;
  for (let s = 0; s < stems; s++) {
    const a = a0 + s / stems * TAU + r(), hh = h * lerp(.5, 1, s ? r() : 1), out1 = hh * lerp(.08, .28, r()), tip = V(x + Math.cos(a) * out1 + lean[0], g0 + hh, z + Math.sin(a) * out1 + lean[1]), b = V(x + Math.cos(a) * .3, g0 - .3, z + Math.sin(a) * .3); if (blocked?.(tip, 1.2)) continue;
    out.wood.tube(curve([b, b.clone().lerp(tip, .5).add(V(Math.cos(a) * out1 * .35 - lean[0] * .1, -.1, Math.sin(a) * out1 * .35 - lean[1] * .1)), tip], 14), t => .075 + .02 * Math.sin(t * 90) * .5 + (t > .86 ? .035 : 0), { sides: 7, col: t => [.62, .55, .46], moss: .3 });
    const nf = Math.round(lerp(14, 26, detail)); for (let i = 0; i < nf; i++) palmLeaf(out, tip, r, i / nf, lerp(1.7, 2.3, r()), .62, 'phoenix', 1.25, detail);
    out.leaf; // dead fronds hanging under the crown
    for (let i = 0; i < 4; i++) { const q = r() * TAU, e = V(Math.cos(q) * .45, -1.2 - r() * .5, Math.sin(q) * .45).add(tip); frond(out.leaf, curve([tip, tip.clone().add(V(Math.cos(q) * .4, -.15, Math.sin(q) * .4)), e], 4), .4, 'phoenix', [2.6, 1.35, 1.0], .3); }
  }
}
function palmLeaf(out, tip, r, k, L, W, cell, arch, detail) {
  const a = k * 2.399 * 30 + r() * .4, e0 = lerp(1.35, -.15, Math.pow(k, .8)) + (r() - .5) * .2, d = V(Math.cos(a), 0, Math.sin(a)), pts = [tip.clone()], c = tip.clone(), n = detail > .6 ? 7 : 5; let e = e0;
  for (let i = 0; i < n; i++) { c.addScaledVector(d, Math.cos(e) * L / n); c.y += Math.sin(e) * L / n; e -= arch / n * (1.1 + .5 * Math.cos(e0)); pts.push(c.clone()); }
  const b = lerp(1.15, .72, k); frond(out.leaf, pts, W, cell, t => { const q = b * lerp(.6, 1.08, t); return [q * lerp(1, 1.12, k * t), q, q * .95]; }, 1.1, V(-d.z, 0, d.x), .5);
}
// Raphia: short stout trunk, enormous arching fronds
export function raphia(out, { x, z, h, rnd: r, height, detail = 1, blocked }) {
  const g0 = height(x, z), T = h * .28, tip = V(x + (r() - .5) * .4, g0 + T, z + (r() - .5) * .4);
  out.wood.tube(curve([V(x, g0 - .4, z), V(x, g0 + T * .5, z), tip], 8), t => lerp(.26, .2, t) + .02 * Math.sin(t * 60), { sides: 10, col: [.5, .42, .33], moss: .8 });
  const nf = Math.round(lerp(11, 17, detail)), L = h * .85; for (let i = 0; i < nf; i++) { const k = i / nf; if (blocked?.(V(tip.x, tip.y + L * .6, tip.z), 1)) break; palmLeaf(out, tip, r, k * .55, L * lerp(.75, 1, r()), 1.35, 'raphia', 1.25, 1); }
}
// low broad-leaved shrub or a clump of ferns
export function shrub(out, { x, z, h, w, rnd: r, height, cell = 'broad', k = 8, blocked, bright = 1 }) {
  const g0 = height(x, z), crown = { c: V(x, g0 + h * .3, z), r: w, h }; if (blocked?.(V(x, g0 + h, z), .4)) return;
  puff(out, V(x, g0 + h * .55, z), w * .7, k, Math.max(w, h) * .95, cell, crown, r, { flat: h / w * .62, flex: .35, bright, blocked, wild: 1.9 });
}
export function fern(out, { x, y, z, L, n = 9, rnd: r, bright = 1 }) {
  for (let i = 0; i < n; i++) { const a = i / n * TAU + r(), e = lerp(.4, 1.2, r()), l = L * lerp(.7, 1.1, r()), pts = []; const c = V(x, y, z); let q = e; pts.push(c.clone()); for (let k = 0; k < 4; k++) { c.add(V(Math.cos(a) * Math.cos(q) * l / 4, Math.sin(q) * l / 4, Math.sin(a) * Math.cos(q) * l / 4)); q -= .45; pts.push(c.clone()); } frond(out.leaf, pts, l * .26, 'fern', t => { const b = bright * lerp(.6, 1.1, t); return [b, b, b]; }, .5, V(-Math.sin(a), 0, Math.cos(a)), .15); }
}
// climber hanging between two points, dressed with leaves
export function liana(out, a, b, sag, r, leafy = .7, thick = .025) {
  const m = a.clone().lerp(b, .5); m.y -= sag; const pts = curve([a, a.clone().lerp(m, .55).add(V(0, -sag * .18, 0)), m, m.clone().lerp(b, .45).add(V(0, -sag * .18, 0)), b], 14); out.wood.tube(pts, t => thick, { sides: 5, col: [.7, .62, .5], moss: .4 });
  const L = Math.max(2, Math.round(a.distanceTo(b) / 1.6)); for (let i = 0; i < L; i++) if (r() < leafy) { const k = r() * (pts.length - 4) | 0, w = lerp(.35, .7, r()); if (r() < .5) frond(out.leaf, pts.slice(k, k + 4), w, 'liana', tint(r, .95), .3, V((r() - .5), .6, (r() - .5)).normalize(), .1); else { const s = pts[k], l = lerp(.6, 1.9, r()); frond(out.leaf, [s, s.clone().add(V(.05, -l * .35, .02)), s.clone().add(V(-.03, -l * .7, .05)), s.clone().add(V(.04, -l, 0))], w * .8, 'liana', tint(r, .95), .8, V(r() - .5, 0, r() - .5).normalize(), .15); } }
}
