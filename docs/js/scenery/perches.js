// The exact places animals use: the dead snag, logs, rocks, bent reeds, the frog's leaf, the gonolek's papyrus stems.
import * as THREE from 'three';
import { rng, lerp, clamp, smooth, noise2, quality } from '../shared.js';
import { Geo, V, curve } from './geo.js';
import { leaf, leafMaterial } from './mats.js';
import { liana } from './trees.js';

// The frog's leaf fills the photograph, so it gets a painting of its own: colour (alpha = nibbled margin) and a relief for ribs and veins. u runs across, v from the water to the tip.
function leafPainting(w, h) {
  const make = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }, [a, x] = make(), [b, y] = make(), r = rng(12), k = w / 1024, R = (p, q) => lerp(p, q, r());
  let g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, '#6d7a34'); g.addColorStop(.3, '#55812a'); g.addColorStop(.7, '#4c7f27'); g.addColorStop(.93, '#6c8b2f'); g.addColorStop(1, '#a5843f'); x.fillStyle = g; x.fillRect(0, 0, w, h); y.fillStyle = '#777'; y.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { const px = r() * w, py = r() * h, s = R(20, 120) * k; g = x.createRadialGradient(0, 0, 0, 0, 0, s); const c = r() < .5 ? '30,66,18' : '140,165,52'; g.addColorStop(0, `rgba(${c},${R(.05, .2)})`); g.addColorStop(1, `rgba(${c},0)`); x.save(); x.translate(px, py); x.scale(1, R(1, 3)); x.fillStyle = g; x.fillRect(-s, -s, 2 * s, 2 * s); x.restore(); } // uneven chlorophyll
  const line = (px, lw, col, rel, wob) => { for (const [q, c] of [[x, col], [y, rel]]) { q.strokeStyle = c; q.lineWidth = lw; q.beginPath(); for (let j = 0; j <= 24; j++) q.lineTo(px + Math.sin(j * .7 + px) * wob, j / 24 * h); q.stroke(); } };
  for (let i = 1; i < 60; i++) { const main = i % 5 === 0, px = i / 60 * w + R(-2, 2) * k; line(px + 2.5 * k, (main ? 5 : 2.4) * k, `rgba(24,52,14,${main ? .32 : .18})`, 'rgba(0,0,0,.28)', 1.5 * k); line(px, (main ? 4 : 1.6) * k, `rgba(164,190,92,${main ? .5 : .24})`, `rgba(255,255,255,${main ? .6 : .3})`, 1.5 * k); } // parallel veins
  for (let i = 0; i < 1500; i++) { const c = (r() * 60 | 0) / 60 * w, py = r() * h, l = w / 60; for (const [q, s] of [[x, `rgba(170,194,100,${R(.08, .24)})`], [y, 'rgba(255,255,255,.2)']]) { q.strokeStyle = s; q.lineWidth = 1.3 * k; q.beginPath(); q.moveTo(c, py); q.lineTo(c + l, py + 2 * k); q.stroke(); } } // cross veinlets
  for (const [q, c0, c1] of [[x, 'rgba(178,196,108,', 'rgba(36,66,18,'], [y, 'rgba(255,255,255,', 'rgba(0,0,0,']]) { g = q.createLinearGradient(w * .44, 0, w * .56, 0); [[0, c1 + '0)'], [.28, c1 + '.45)'], [.40, c0 + '.75)'], [.5, c0 + '.95)'], [.60, c0 + '.75)'], [.72, c1 + '.45)'], [1, c1 + '0)']].forEach(([t, c]) => g.addColorStop(t, c)); q.fillStyle = g; q.fillRect(w * .44, 0, w * .12, h); } // midrib
  for (const e of [0, 1]) { g = x.createLinearGradient(e * w, 0, e ? w * .95 : w * .05, 0); g.addColorStop(0, 'rgba(150,120,56,.9)'); g.addColorStop(.3, 'rgba(150,150,66,.5)'); g.addColorStop(1, 'rgba(150,160,70,0)'); x.fillStyle = g; x.fillRect(e ? w * .95 : 0, 0, w * .05, h); } // dry pale margin
  for (let i = 0; i < 46; i++) { const edge = r() < .5, px = edge ? (r() < .5 ? R(0, .12) : R(.88, 1)) * w : r() * w, py = r() * h, s = (r() < .2 ? R(12, 26) : R(3, 10)) * k; x.save(); x.translate(px, py); x.scale(1, R(.7, 1.3) * h / w / 12); g = x.createRadialGradient(0, 0, 0, 0, 0, s * 2.1); g.addColorStop(0, 'rgba(104,70,36,.95)'); g.addColorStop(.36, 'rgba(84,50,24,.95)'); g.addColorStop(.52, 'rgba(176,158,62,.65)'); g.addColorStop(1, 'rgba(160,170,70,0)'); x.fillStyle = g; x.fillRect(-s * 2.2, -s * 2.2, s * 4.4, s * 4.4); x.restore(); } // rust spots with a yellow halo
  for (const [e, v, s, n] of [[1, .24, 34, 5], [0, .47, 22, 4], [1, .66, 26, 3], [0, .12, 18, 3]]) for (const pass of [0, 1]) for (let i = 0; i < n; i++) { const px = e * w + (i % 2 ? 4 : -4) * k, py = v * h + (i - n / 2) * s * k * h / w / 14; x.globalCompositeOperation = pass ? 'destination-out' : 'source-over'; x.fillStyle = pass ? '#000' : '#86612f'; x.beginPath(); x.ellipse(px, py, (s + (i * 7 % 5) * 3 + (pass ? 0 : 8)) * k, (s + (pass ? 0 : 8)) * k * h / w / 9, 0, 0, 7); x.fill(); } // nibbled by grasshoppers
  x.globalCompositeOperation = 'source-over';
  const map = new THREE.CanvasTexture(a), bump = new THREE.CanvasTexture(b); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = bump.anisotropy = 8; return { map, bump };
}

const TAU = Math.PI * 2, W = [1, 1, 1], n3 = (a, b, c) => noise2(a + c * 1.7, b - c * 1.3);

export function createPerches({ add, mat, layout, detail, q }) {
  const { SITES, height, shoreNormal, shore } = layout, out = { rockTops: [], frogLeaf: null };

  // ---- the bare snag: spiral grain, broken limbs, a flat broken top ----
  {
    const D = SITES.deadTree, [px, py, pz] = D.perch, g0 = height(D.x, D.z), g = new Geo(), r = rng(5), H = py - g0, top = .17;
    const axis = t => V(lerp(D.x, px, t) + .16 * Math.sin(t * 5.2) * (1 - t) * t * 4 * .8, lerp(g0, py, t), lerp(D.z, pz, t) + .13 * Math.sin(t * 6.4 + 1) * (1 - t) * t * 4 * .8);
    const rad = (a, t) => { const fl = Math.pow(1 - clamp(t / .16), 2.2); return lerp(.39, top, Math.pow(t, .9)) * (1 + .07 * Math.sin(a * 3 + t * 9) * (1 - t) + .045 * Math.sin(a * 7 - t * 14)) + fl * .42 * Math.pow(Math.abs(Math.sin(a * 2.5 + .6)), 1.6); };
    g.loft(Math.round(18 + 18 * detail), Math.round(24 + 26 * detail), (u, v, o) => { const t = v, a = u * TAU, A = axis(Math.max(0, t)), R = rad(a, t); o.set(A.x + Math.cos(a) * R, A.y - (v === 0 ? .5 : 0), A.z + Math.sin(a) * R); }, { uv: [2, H / 1.1], moss: (u, v) => v < .22 ? .25 * (1 - v / .22) : 0 });
    // the flat top, slightly dished, with a splinter ridge on the side away from the water
    const c = axis(1), m = g.vert(px, py, pz, 0, 1, 0, .3, .3, [.8, .72, .6]), f = g.verts; for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU, R = rad(a, 1); g.vert(c.x + Math.cos(a) * R, py, c.z + Math.sin(a) * R, 0, 1, 0, .3 + Math.cos(a) * .15, .3 + Math.sin(a) * .15, [.85, .78, .68], 0); } for (let i = 0; i < 14; i++) g.i.push(m, f + i + 1, f + i);
    const [wx, wz] = shoreNormal(D.x, D.z);
    for (let i = 0; i < 4; i++) { const a = Math.atan2(-wz, -wx) + (i - 1.5) * .42, R = rad(a, 1) * .92, b = V(c.x + Math.cos(a) * R, py - .1, c.z + Math.sin(a) * R); g.tube([b, b.clone().add(V(Math.cos(a) * .02, .16, Math.sin(a) * .02)), b.clone().add(V(Math.cos(a) * .05, .2 + .2 * r(), Math.sin(a) * .05))], [.05, .035, .004], { sides: 4, tile: .5 }); }
    // limbs: long, twisted, broken; all of them end below or beside the perch
    const limb = (t, az, len, up, w, k = 0) => { const s = axis(t), d = V(Math.cos(az), up, Math.sin(az)).normalize(), side = V(-d.z, 0, d.x), pts = [s]; let p = s.clone(); const N = 9; for (let i = 1; i <= N; i++) { const e = i / N; p = p.clone().addScaledVector(d, len / N).addScaledVector(side, Math.sin(e * 5 + az * 3) * len * .025); d.y += (.10 - .05 * k) * (r() - .25); d.normalize(); pts.push(p); }
      const cv = curve(pts, 14), ph = r() * 9; g.tube(cv, u => w * lerp(1, .26, Math.pow(u, .7)), { sides: quality.lite ? (k ? 4 : 6) : k ? 6 : 9, knob: a => 1 + .07 * Math.sin(a * 3 + ph), capEnd: true });
      if (k < 2) for (let i = 0, c = 3 - k; i < c; i++) { const at = 4 + (i + r()) / c * 9 | 0, b = cv[at]; const dd = V(Math.cos(az + (i % 2 ? .9 : -.8)), .45 + r() * .5, Math.sin(az + (i % 2 ? .9 : -.8))).normalize(), l = len * lerp(.2, .42, r()); sub(b, dd, l, w * lerp(1, .26, at / 14) * .6, k + 1); } };
    const sub = (b, d, l, w, k) => { const s = V(-d.z, .2, d.x), P = curve([b, b.clone().addScaledVector(d, l * .5).addScaledVector(s, l * .1), b.clone().addScaledVector(d, l).addScaledVector(s, -l * .05)], 6); g.tube(P, u => Math.max(.007, w * lerp(1, .22, u)), { sides: quality.lite ? 3 : 5, capEnd: !quality.lite }); if (k < 3 && l > .5) for (let i = 0; i < 2; i++) { const p = P[2 + i * 2]; sub(p, d.clone().add(V((r() - .5) * 1.5, r() * .7, (r() - .5) * 1.5)).normalize(), l * .5, w * .5, k + 1); } };
    const wa = Math.atan2(wz, wx); limb(.46, wa + 1.25, 3.9, .42, .155); limb(.57, wa - 1.45, 3.4, .50, .14); limb(.70, wa + 2.2, 2.3, .55, .10); limb(.66, wa + 1.7, 1.5, .5, .07); limb(.34, wa - 2.3, 1.5, .4, .10); limb(.82, wa - 2.2, 1.1, .9, .06); limb(.79, wa + .9, .5, .35, .06, 2); limb(.25, wa + .3, .35, .2, .07, 2);
    add(g, mat.dead, { name: 'snag' });
  }

  // ---- logs: weathered, cracked, mossy above, dark at the water line ----
  SITES.logs.forEach((L, k) => {
    const g = new Geo(), r = rng(60 + k * 3), R0 = lerp(.27, .34, r()), dx = Math.sin(L.dir), dz = Math.cos(L.dir), S = k * 17.3;
    const rad = t => R0 * lerp(1.05, .82, t) * (1 + .10 * Math.sin(t * 9 + S)), bump = (a, t) => 1 + .09 * (n3(a * 1.6 + S, t * 7, 0) - .5) * 2 + .05 * Math.sin(a * 5 + t * 6);
    const pt = (a, t, sc, o) => { const e = rad(t), up = Math.sin(a), y = L.y - e + (up > 0 ? e * up * lerp(bump(a, t), 1, up * up * up) : e * up * bump(a, t)) * sc + (up > .5 ? 0 : 0), side = Math.cos(a) * e * bump(a, t) * sc, s = (t - .5) * L.len, bow = .10 * Math.sin(t * 3.1 + S); return o.set(L.x + dx * s + dz * (side + bow), y, L.z + dz * s - dx * (side + bow)); };
    const nu = Math.round(lerp(18, 34, detail)), nv = Math.round(lerp(22, 56, detail));
    // shell, then the ragged ends folding into a hollow
    g.loft(nu, nv, (u, v, o) => { const a = u * TAU, jag = (.03 + .07 * n3(a * 2.2 + S, 3, 1) + .018 * Math.sin(a * 6 + S)); let t = v; const e = jag / L.len * 2; t = lerp(-e, 1 + (.035 * Math.sin(a * 3 + S) + jag * 1.6) / L.len, v); pt(a, clamp(t), 1, o); const o2 = t < 0 ? t : t > 1 ? t - 1 : 0; o.x += dx * o2 * L.len; o.z += dz * o2 * L.len; }, { uv: [2, L.len / 1.1], moss: (u, v) => .30 + .7 * smooth(.45, .7, n3(v * 7 + S, 1, 2)), dir: -1, col: (u, v) => { const b = lerp(.72, 1, n3(v * 9, u * 5, 3)); return [b * .92, b * .86, b * .78]; } });
    for (const e of [0, 1]) g.loft(nu, 4, (u, v, o) => { const a = u * TAU, jag = (.03 + .07 * n3(a * 2.2 + S, 3, 1) + .018 * Math.sin(a * 6 + S)), sc = lerp(1, .12, Math.pow(v, .6)), dep = v * v * .22; pt(a, e, sc, o); const x = e ? .035 * Math.sin(a * 3 + S) + jag * 1.6 : -jag * 2, s = x * (1 - v * .6) + (e ? -dep : dep); o.x += dx * s; o.z += dz * s; }, { uv: [2, .4], col: (u, v) => { const b = lerp(.85, .10, Math.pow(v, .7)); return [b, b * .8, b * .6]; }, moss: .001, dir: e ? -1 : 1 });
    // broken branch stubs and a little snag
    for (let i = 0; i < 3; i++) { const t = [.2, .82, .55][i] + r() * .08, a = (i % 2 ? .14 : .86) * Math.PI + (r() - .5) * .5, b = pt(a, t, .8, V()).clone(), d = V(dz * Math.cos(a) + dx * (r() - .5), Math.sin(a) * .8 + .15, -dx * Math.cos(a) + dz * (r() - .5)).normalize(), l = [.75, .16, .1][i]; g.tube(curve([b, b.clone().addScaledVector(d, l * .5), b.clone().addScaledVector(d, l).add(V(0, .06 * l, 0))], 5), u => lerp([.06, .05, .055][i], [.012, .04, .045][i], u), { sides: 8, col: [.85, .8, .72], moss: .2, capEnd: true }); }
    add(g, mat.dead, { name: 'log' + k });
  });

  // ---- rocks ----
  {
    const g = new Geo(); SITES.rocks.forEach(([x, z, R], k) => {
      const rock = (cx, cz, rr, top, S, fine = 1) => { const v0 = g.verts; g.loft(Math.round((16 + 22 * detail) * fine), Math.round((10 + 12 * detail) * fine), (u, v, o) => { const a = u * TAU, p = lerp(-.42, .5, v) * Math.PI, c = Math.cos(p), y = Math.sin(p), X = Math.cos(a) * c, Z = Math.sin(a) * c; let d = 1 + (n3(X * 1.3 + S, Z * 1.3, y * 1.4) - .5) * .5 + (n3(X * 3.4, Z * 3.4 + S, y * 3) - .5) * .20 + (n3(X * 9, Z * 9 + S, y * 9) - .5) * .05; o.set(cx + X * rr * d, 0, cz + Z * rr * d * .82); const hh = top + .5 * rr; o.y = -.5 * rr + hh * (y > 0 ? Math.pow(y, .62) * lerp(Math.min(1, .25 + .75 * d), 1, y * y) : y * d); }, { uv: [Math.max(2, Math.round(rr * 4.5)), rr * 2.6], moss: (u, v) => v > .5 ? .25 + .45 * n3(u * 9 + S, v * 5, 1) : .1, dir: 1 });
        if (fine < 1) for (let i = v0; i < g.verts; i++) { const a = g.p[i * 3], b = g.p[i * 3 + 1], c = g.p[i * 3 + 2]; g.uv[i * 2] = (a + b * .5) * .8; g.uv[i * 2 + 1] = (c + b * .7) * .8; } }; // small ones take the pattern from above: no star at the top
      const top = R * .46; rock(x, z, R, top, k * 7.7 + 2); out.rockTops.push([x, top, z]);
      const r = rng(k + 3); for (let i = 0; i < 3; i++) { const a = r() * TAU, d = R * lerp(1.0, 1.35, r()), s = R * lerp(.22, .42, r()); rock(x + Math.cos(a) * d, z + Math.sin(a) * d, s, s * lerp(.15, .5, r()), k * 5 + i * 3.1, .45); }
    });
    add(g, mat.stone, { name: 'rocks' });
  }

  // ---- reeds: hollow jointed stems with sheathed blades ----
  const GREEN = [.17, .25, .065], STRAW = [.52, .43, .23], mix3 = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
  const reedStem = (g, pts, r0, r1, straw, seed) => { let len = 0; const L = pts.map((p, i) => i ? len += p.distanceTo(pts[i - 1]) : 0); g.tube(pts, t => { const i = Math.round(t * (pts.length - 1)); const k = Math.abs(((L[i] / .23 + seed) % 1) - .5) * 2; return lerp(r0, r1, t) * (1 + .22 * smooth(.88, 1, k)); }, { sides: 8, col: (u, t) => { const i = Math.round(t * (pts.length - 1)), k = Math.abs(((L[i] / .23 + seed) % 1) - .5) * 2, b = mix3(GREEN, STRAW, clamp(straw + (n3(L[i] * 5, seed, 0) - .5) * .5)); return b.map(v => v * (k > .9 ? .55 : lerp(.85, 1.12, n3(u * 8, L[i] * 14, seed)))); } }); };
  const blade = (g, p, az, l, w, rise, r, c = GREEN) => leaf(g, p, V(Math.cos(az), rise, Math.sin(az)).normalize(), V(0, 1, 0), l, w, { col: mix3(c, [.20, .26, .06], r() * .6), bend: lerp(.7, 1.5, r()), fold: .35, widest: .28, nu: 2, nv: 9, aux: .12 });
  SITES.kingfisherReeds.forEach(([x, y, z], k) => {
    const g = new Geo(), r = rng(300 + k), [nx, nz] = shoreNormal(x, z), tx = -nz, tz = nx, rP = .0085, yc = y - rP; // perch: level part runs along the bank, seen side-on from the open water
    const bed = Math.max(-1.6, height(x, z)), b = V(x - tx * .34 - nx * .16, bed, z - tz * .34 - nz * .16), k0 = V(x - tx * .20, yc - .035, z - tz * .20), up = curve([b, b.clone().lerp(k0, .5).add(V(tx * .03, 0, tz * .03)), k0], 26);
    const lvl = [V(x - tx * .155, yc - .004, z - tz * .155), ...[-.11, -.05, 0, .06, .12, .17].map(s => V(x + tx * s, yc, z + tz * s))], tail = curve([V(x + tx * .17, yc, z + tz * .17), V(x + tx * .30, yc - .02, z + tz * .30), V(x + tx * .42, yc - .13, z + tz * .42), V(x + tx * .47, yc - .34, z + tz * .47)], 9).slice(1);
    reedStem(g, [...up, ...lvl], .0125, rP, .55, k * .37); reedStem(g, [lvl[6], ...tail], rP, .004, .7, k); g.tube([k0, lvl[0], lvl[1]], [.0095, .0125, .0088], { sides: 7, col: [.30, .22, .09] });
    blade(g, tail[4], Math.atan2(tz, tx) + .4, .34, .022, -.5, r, STRAW); blade(g, up[17], Math.atan2(-tz, -tx) + .5, .55, .028, .7, r); blade(g, up[21], Math.atan2(-nz, -nx), .5, .026, .9, r);
    const N = Math.round(5 + 9 * detail); for (let i = 0; i < N; i++) { // the rest of the clump stands behind, towards the bank
      const s = lerp(-.75, .55, r()), d = lerp(.22, .95, r()), px = x + tx * s - nx * d, pz = z + tz * s - nz * d, h = lerp(1.3, 2.7, r()), la = r() * TAU, lx = Math.cos(la) * h * .12, lz = Math.sin(la) * h * .12, st = curve([V(px, Math.max(-1.6, height(px, pz)), pz), V(px + lx * .3, h * .5, pz + lz * .3), V(px + lx, h, pz + lz)], 16), dead = r() < .3; reedStem(g, st, .010, .0045, dead ? .95 : lerp(0, .5, r()), r());
      for (let j = 0; j < (dead ? 2 : 6); j++) { const p = st[5 + j * 2]; if (p.y > .12) blade(g, p, r() * TAU, lerp(.35, .62, r()), .026, lerp(.7, 1.7, r()), r, dead ? STRAW : GREEN); }
    }
    add(g, mat.blade, { name: 'kfreed' + k });
  });

  // ---- the frog's leaf: broad, upright, facing the open water, parallel-veined, with dew ----
  {
    const { x, y, z } = SITES.frogStem, [nx, nz] = shoreNormal(x, z), tx = -nz, tz = nx, g = new Geo(), dew = new Geo(), r = rng(44), bed = Math.max(-1.2, height(x, z));
    const plant = (cx, cz, fx, fz, H, w, bend, main) => { const sx = -fz, sz = fx, nv = main ? 48 : 22, nu = main ? 14 : 6, ph = cx * 7 + cz * 3, tw = main ? 0 : (r() - .5) * 1.6, from = main ? .7 : .55, y0 = main ? bed : Math.max(-1.2, height(cx, cz));
      const P = (u, v, o) => { const yy = lerp(y0, H, v), e = clamp((yy - .06) / (H - .06)), ww = lerp(.016, w, smooth(.0, .42, e)) * Math.pow(clamp((1 - e) / .5), .78) * (1 + .03 * Math.sin(e * 17 + ph)) + .001, side = (u - .5) * 2, cup = Math.abs(side), s = side * ww / 2, back = bend * Math.pow(clamp((e - from) / (1 - from)), 1.8);
        const f = 9.8 * s * s + .0045 * cup ** 4 * Math.sin(e * 23 + side * 1.7 + ph) * smooth(.1, .3, e), a = tw * e * e, c = Math.cos(a), d = Math.sin(a); // hollow like a gutter (the frog's feet count on it), margins wavy, the others twist
        o.set(cx + (sx * c + fx * d) * s + (fx * c - sx * d) * f - fx * back, yy - back * .5, cz + (sz * c + fz * d) * s + (fz * c - sz * d) * f - fz * back); };
      const c1 = mix3([.80, .82, .8], [1.25, 1.12, 1], r()), v0 = g.verts;
      g.loft(nu, nv, P, { closed: false, dir: 1, moss: main ? 0 : .05, col: (u, v) => { const t = lerp(.85, 1.12, n3(u * 6 + cx, v * 9, 0)) * lerp(.55, 1, smooth(.15, .5, v)); return c1.map(c => c * t); } });
      for (let i = v0; i < g.verts; i++) { const yy = lerp(y0, H, g.uv[i * 2 + 1]); g.uv[i * 2 + 1] = clamp((yy - .02) / (H - .02), .002, .998); if (!main && ph % 1 > .5) g.uv[i * 2] = 1 - g.uv[i * 2]; } const v1 = g.verts;
      g.tube([V(cx, y0, cz), V(cx - fx * .009, lerp(y0, H, .5), cz - fz * .009), V(cx - fx * .009, H * .62, cz - fz * .009)], [.012, .007, .002], { sides: 7, col: [.8, .8, .7] }); for (let i = v1; i < g.verts; i++) { g.uv[i * 2] = .47; g.uv[i * 2 + 1] = .4; } return P; };
    const main = plant(x, z, nx, nz, 1.02, .082, .17, true);
    for (let i = 0; i < 8; i++) { const s = (i % 2 ? 1 : -1) * lerp(.10, .55, r()), d = lerp(.06, .5, r()), a = Math.atan2(nz, nx) + (r() - .5) * 1.7; plant(x + tx * s - nx * d, z + tz * s - nz * d, Math.cos(a), Math.sin(a), lerp(.6, 1.35, r()), lerp(.045, .08, r()), lerp(.12, .4, r()), false); }
    const o = V(); for (let i = 0; i < 26; i++) { const v = lerp(.72, .97, r()), u = lerp(.1, .9, r()); main(u, v, o); if (Math.abs(o.y - y) < .045) continue; const R = lerp(.0009, .0024, r() * r()); dew.loft(8, 6, (a, b, q) => { const p = (b - .5) * Math.PI; q.set(o.x + Math.cos(a * TAU) * Math.cos(p) * R + nx * R * .4, o.y + Math.sin(p) * R, o.z + Math.sin(a * TAU) * Math.cos(p) * R + nz * R * .4); }, {}); }
    const art = leafPainting(q > 1 ? 1024 : 512, q > 1 ? 2048 : 1024), skin = leafMaterial({}, { key: 'frogleaf', flip: true, rough: .46, thin: 1.7 }); Object.assign(skin, { map: art.map, bumpMap: art.bump, bumpScale: .9, alphaTest: .5 });
    add(g, skin, { name: 'frogleaf' }); add(dew, new THREE.MeshPhysicalMaterial({ color: '#dfe8dc', roughness: .02, metalness: 0, transparent: true, opacity: .42, envMapIntensity: 2 }), { cast: false, layer: 1, name: 'dew' });
    out.frogLeaf = { p: [x, y, z], n: [nx, 0, nz], width: .066 };
  }

  // ---- papyrus with umbels at the gonolek's stems ----
  {
    const PG = [.075, .135, .030], PY = [.17, .20, .055];
    const umbel = (g, c, d, R, r, k) => { const S = V().crossVectors(d, V(.3, .1, 1)).normalize(), T = V().crossVectors(d, S), e = V(), a1 = V(), a2 = V();
      for (let i = 0; i < k; i++) { const a = i * 2.39996, t = Math.sqrt((i + .5) / k), inc = t * 1.75, l = R * lerp(.85, 1.1, r()); const s = Math.sin(inc), h = Math.cos(inc); e.copy(d).multiplyScalar(h).addScaledVector(S, Math.cos(a) * s).addScaledVector(T, Math.sin(a) * s); a1.copy(c).addScaledVector(e, l * .5); a1.y += .01; a2.copy(c).addScaledVector(e, l * .97); a2.y -= l * l * (.25 + .5 * t); g.tube([c.clone(), a1.clone(), a2.clone()], [.0016, .0012, .0007], { sides: 3, moss: .25, col: (u, v) => mix3(PG, v > .8 ? [.24, .19, .07] : PY, .25 + v * .6) }); }
      for (let i = 0; i < 6; i++) leaf(g, c.clone().addScaledVector(d, -.01), V().copy(d).multiplyScalar(.55).addScaledVector(S, Math.cos(i * 1.05)).addScaledVector(T, Math.sin(i * 1.05)).normalize(), d, .13, .02, { col: [.16, .12, .05], nu: 2, nv: 4, bend: .5, aux: .1 }); };
    const stem = (g, base, thru, top, r, k) => { const P = curve([base, ...(thru ? [thru] : []), top], 18), d = P[18].clone().sub(P[17]).normalize(); g.tube(P, t => lerp(.0155, .0065, t), { sides: 6, col: (u, t) => mix3([.13, .10, .045], PG, smooth(.02, .14, t)).map(v => v * lerp(.85, 1.2, u)) }); umbel(g, P[18], d, lerp(.24, .33, r()), r, k); };
    SITES.gonolekStems.forEach(([x, y, z], i) => { const g = new Geo(), r = rng(500 + i), [nx, nz] = shoreNormal(x, z), nr = Math.round(lerp(40, 105, detail)), lx = (r() - .5) * .22 + nx * .10, lz = (r() - .5) * .22 + nz * .10;
      stem(g, V(x - lx * .7, height(x, z) - .2, z - lz * .7), V(x, y, z), V(x + lx * 1.5, y + 1.35, z + lz * 1.5), r, nr);
      for (let k = 0, N = q ? 5 : 3; k < N; k++) { const a = Math.atan2(-nz, -nx) + lerp(-1.5, 1.5, (k + r()) / N), d = lerp(.35, .95, r()), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = lerp(2.4, 4, r()); stem(g, V(px, height(px, pz) - .2, pz), null, V(px + (r() - .5) * .7, h, pz + (r() - .5) * .7), r, Math.round(nr * .7)); }
      add(g, mat.blade, { name: 'gonolek' + i }); });
  }
  return out;
}
