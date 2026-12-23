// Mabamba landing: jetty, painted canoes, a thatched shelter, nets, a hand-lettered sign and a small cooking fire.
import * as THREE from 'three';
import { U, rng, lerp, clamp, smooth, noise2 } from '../shared.js';
import { Geo, V, curve } from './geo.js';
import { patch, WIND } from './mats.js';

const TAU = Math.PI * 2;
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
// letters set one by one, a little uneven, like a brush would
function brush(x, text, cx, cy, size, color, r, shade) {
  x.save(); x.font = `900 ${size}px "Trebuchet MS","Gill Sans",Verdana,sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'left'; const ws = [...text].map(c => x.measureText(c).width * 1.06); let px = cx - ws.reduce((a, b) => a + b, 0) / 2;
  [...text].forEach((c, i) => { x.save(); x.translate(px + ws[i] / 2, cy + (r() - .5) * size * .09); x.rotate((r() - .5) * .07); x.scale(1 + (r() - .5) * .1, 1 + (r() - .5) * .12); if (shade) { x.fillStyle = shade; x.fillText(c, -ws[i] / 2 + size * .05, size * .05); } x.fillStyle = color; x.fillText(c, -ws[i] / 2, 0); x.lineWidth = size * .025; x.strokeStyle = color; x.strokeText(c, -ws[i] / 2, 0); x.restore(); px += ws[i]; }); x.restore();
}

const HULLS = [ // base, band, trim, accent, name
  ['#1f5fa8', '#f0c62e', '#e9e6da', '#c8372b', 'SSESE STAR'], ['#c9402c', '#f1eee2', '#1e5c96', '#f0c62e', 'WEBALE'],
  ['#2f7f4b', '#f3d44a', '#efeadb', '#b5321f', 'BULWE'], ['#e2a91f', '#20508c', '#c43a26', '#f2efe4', 'NALUBAALE'], ['#3a8fa5', '#efeadb', '#d8552c', '#1d3f6b', 'KATONDA MWEMA'],
];
function hullTexture(big) {
  const W = big ? 2048 : 1024, R = W / 10;
  return canvas(W, W / 2, (x) => {
    const r = rng(8);
    HULLS.forEach(([base, band, trim, accent, name], i) => {
      const y = i * R, h = R; x.save(); x.beginPath(); x.rect(0, y, W, h); x.clip(); x.translate(0, y);
      x.fillStyle = base; x.fillRect(0, 0, W, h); x.fillStyle = trim; x.fillRect(0, 0, W, h * .10); x.fillStyle = band; x.fillRect(0, h * .10, W, h * .10); x.fillStyle = accent; x.fillRect(0, h * .60, W, h * .05); x.fillStyle = trim; x.fillRect(0, h * .65, W, h * .035);
      const n = 26, w = W / n; for (let k = 0; k < n; k++) { if (Math.abs(k - n / 2) < 5.4 && k !== 0) continue; const a = k * w; // painted figures towards the ends
        if (i % 3 === 0) { x.fillStyle = k % 2 ? band : trim; x.beginPath(); x.moveTo(a, h * .59); x.lineTo(a + w / 2, h * .25 + r() * 3); x.lineTo(a + w, h * .59); x.fill(); }
        else if (i % 3 === 1) { x.fillStyle = k % 2 ? accent : trim; x.beginPath(); x.moveTo(a, h * .42); x.lineTo(a + w / 2, h * .24); x.lineTo(a + w, h * .42); x.lineTo(a + w / 2, h * .59); x.fill(); x.fillStyle = base; x.beginPath(); x.arc(a + w / 2, h * .42, h * .055, 0, 7); x.fill(); }
        else { x.fillStyle = k % 2 ? band : accent; x.save(); x.beginPath(); x.moveTo(a, h * .22); x.lineTo(a + w * .55, h * .22); x.lineTo(a + w * 1.05, h * .59); x.lineTo(a + w * .5, h * .59); x.fill(); x.restore(); } }
      brush(x, name, W / 2, h * .41, h * .27, band === '#f1eee2' ? band : trim, r, 'rgba(0,0,0,.35)');
      const g = x.createLinearGradient(0, h * .6, 0, h); g.addColorStop(0, 'rgba(38,28,18,0)'); g.addColorStop(.45, 'rgba(38,28,18,.75)'); g.addColorStop(1, 'rgba(28,22,16,.96)'); x.fillStyle = g; x.fillRect(0, 0, W, h);
      for (let k = 0; k < 90; k++) { x.fillStyle = `rgba(30,22,14,${.05 + r() * .12})`; const a = r() * W; x.fillRect(a, h * r() * .5, 1 + r() * 3, h * (.2 + r() * .5)); } // rain streaks
      x.restore();
    });
  });
}

export function createLanding(ctx) {
  const { q, add, mat, tex, layout, root, detail } = ctx, { height, shore } = layout, r = rng(1962);
  const shoreZ = x => { let z = 178; while (z < 200 && shore(x, z) < 0) z += .1; return z; }, G = (x, z) => height(x, z);
  const wood = new Geo(), plain = new Geo(), thatch = new Geo(), paint = new Geo(), W0 = [.62, .52, .42], pal = (s = .16) => { const k = lerp(1 - s, 1 + s, r()); return [W0[0] * k * 1.35, W0[1] * k * 1.35, W0[2] * k * 1.35]; };
  mat.plain ??= patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 }), 'plain', {});
  const hull = hullTexture(q === 2), paintMat = patch(new THREE.MeshStandardMaterial({ map: hull, vertexColors: true, roughness: .48 }), 'paint', {
    uniforms: { uWood: { value: tex.dead.map }, uNz: { value: tex.noise.map } }, pars: 'varying vec3 vW;', vert: 'vW=transformed;', fpars: 'uniform sampler2D uWood,uNz;varying vec3 vW;float gChip=0.;',
    map: `{vec2 w=vMapUv*vec2(1.6,5.2);vec3 wd=texture2D(uWood,w.yx).rgb;float n=texture2D(uNz,vMapUv*vec2(3.,9.)).r,f=texture2D(uNz,vMapUv*vec2(17.,60.)).g;gChip=smoothstep(.60,.68,n*.62+f*.30+(.30-wd.g)*.55+.06);
 diffuseColor.rgb*=.80+.4*n;diffuseColor.rgb=mix(diffuseColor.rgb,wd*.8,gChip);float mud=smoothstep(.30,-.05,vW.y-.25+n*.2)*.0;diffuseColor.rgb*=1.-mud;}`,
    rough: 'roughnessFactor=mix(roughnessFactor,.9,gChip);' });

  // ---- canoes ----
  const L = 6.4, half = [[1, 1], [.965, .72], [.90, .70], [.80, .40], [.70, .385], [.40, .05], [.0, 0]]; // plank-built section: x fraction, y fraction, with lapped strakes
  function canoe(k, M, dry = true) {
    const p = V(), beam = v => .50 * Math.pow(Math.max(0, Math.sin(Math.PI * lerp(.006, .994, v))), .62), top = v => .46 + .30 * Math.pow(Math.max(0, v - .5) * 2, 2.6) + .13 * Math.pow(Math.max(0, .5 - v) * 2, 2.6), keel = v => .16 * Math.pow(Math.abs(v - .5) * 2, 4), row = 1 - k / 5 * 1;
    const at = (v, s, h, inset = 0, up = 0) => V(s * Math.max(.004, (beam(v) - inset)) * h[0], keel(v) + (top(v) - keel(v)) * h[1] + up, (v - .5) * L * (1 + .035 * h[1])).applyMatrix4(M);
    const nv = Math.round(lerp(18, 36, detail)), h2 = u => { const e = u * (half.length - 1), i = Math.min(half.length - 2, e | 0); return [lerp(half[i][0], half[i + 1][0], e - i), lerp(half[i][1], half[i + 1][1], e - i)]; };
    for (const s of [1, -1]) {
      paint.loft(12, nv, (u, v, o) => o.copy(at(v, s, h2(u))), { closed: false, dir: s > 0 ? 1 : -1, uv0: [0, 0], col: [1, 1, 1] });
      const n = 13 * (nv + 1), b = paint.verts - n; for (let j = 0; j <= nv; j++) for (let i = 0; i <= 12; i++) { const c = (b + j * 13 + i) * 2, hh = 1 - h2(i / 12)[1]; paint.uv[c] = s > 0 ? 1 - j / nv : j / nv; paint.uv[c + 1] = 1 - (k + clamp(hh * .98 + .01)) / 5; }
      wood.loft(8, nv, (u, v, o) => o.copy(at(v, s, h2(u), .025, .02 * u)), { closed: false, dir: s > 0 ? -1 : 1, uv: [.8, L / 1.1], col: (u) => { const c = lerp(1.0, .55, u); return [c * .95, c * .82, c * .66]; }, moss: -1 });
      const rail = []; for (let j = 0; j <= 24; j++) rail.push(at(j / 24, s, [1, 1], .012, .008)); plain.tube(rail, .021, { sides: 6, col: new THREE.Color(HULLS[k][k % 2 ? 1 : 3]).toArray(), moss: 0 });
    }
    for (let i = 1; i < 9; i++) { const v = i / 9.0, P = []; for (let j = 0; j <= 12; j++) { const s = j < 6 ? 1 : -1, u = 1 - Math.abs(j - 6) / 6; P.push(at(v, s, h2(u), .045, .03)); } wood.tube(P, .017, { sides: 5, col: pal(), moss: -1 }); }
    for (const v of [.18, .38, .6, .8]) { const a = at(v, 1, [1, .86], .03), b = at(v, -1, [1, .86], .03), c = a.clone().lerp(b, .5), rot = new THREE.Euler().setFromRotationMatrix(M); wood.box(c, a.distanceTo(b), .028, .20, { rot, col: pal(), moss: -1 }); }
    for (const v of [1, 0]) { const P = [0, .3, .6, .85, 1, 1.12].map(h => at(v, 1, [0, h])), c = new THREE.Color(HULLS[k][2]).toArray(); plain.tube(P, t => lerp(.018, .034, t), { sides: 8, col: c, capEnd: true }); } // stem and stern post
    return { at };
  }
  const beached = (k, x, yaw, up, roll) => { // bow on the grass, stern at the water's edge
    const zs = shoreZ(x), dir = V(Math.sin(yaw), 0, Math.cos(yaw)), c = V(x, 0, zs + up), b = c.clone().addScaledVector(dir, L * .40), s = c.clone().addScaledVector(dir, -L * .40), yb = Math.max(-.08, G(b.x, b.z)), ys = Math.max(-.08, G(s.x, s.z)), ym = Math.max(-.08, G(c.x, c.z)); c.y = Math.max((yb + ys) / 2, ym) - .02;
    const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.atan2(yb - ys, L * .8), yaw, roll, 'YXZ')).setPosition(c); return canoe(k, M);
  };
  beached(0, -8.2, .22, 1.7, .10); beached(1, -5.9, .10, 2.3, -.07); beached(2, -3.7, -.08, 1.6, .12); beached(3, -1.3, .05, 2.6, -.05);

  // ---- jetty: round posts, uneven planks, a mooring rope ----
  const jx = 3.9, z1 = shoreZ(jx) + 1.7, z0 = shoreZ(jx) - 4.6, deck = Math.max(.52, G(jx, z1) + .06), posts = [];
  for (let z = z0 + .15, i = 0; z < z1; z += 1.55, i++) for (const s of [-1, 1]) { const x = jx + s * .62 + (r() - .5) * .05, t = i === 0 || r() < .3 ? .55 + r() * .25 : .06, b = Math.max(-1.9, G(x, z)) - .4; wood.tube([V(x + (r() - .5) * .08, b, z), V(x, deck - .2, z), V(x + (r() - .5) * .03, deck + t, z)], u => lerp(.075, .062, u), { sides: 9, col: pal(), moss: .55, capEnd: true, knob: a => 1 + .05 * Math.sin(a * 3 + z) }); posts.push(V(x, deck + t, z)); }
  for (const s of [-1, 1]) wood.box(V(jx + s * .56, deck - .085, (z0 + z1) / 2), .07, .11, z1 - z0 + .1, { col: pal(), moss: .1 });
  for (let z = z0; z < z1; ) { const w = lerp(.12, .19, r()), miss = r() < .03; if (!miss) wood.box(V(jx + (r() - .5) * .07, deck - .012 + (r() - .5) * .008, z + w / 2), 1.42 + r() * .14, .032, w - .012, { rot: [(r() - .5) * .03, (r() - .5) * .05, (r() - .5) * .02], col: pal(.24), moss: .06, grain: 0 }); z += w + .008; }
  { // the fifth canoe floats beside the jetty on its rope
    const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-.012, Math.PI + .06, .02, 'YXZ')).setPosition(jx + 1.42, -.13, z0 + 2.5), c = canoe(4, M), a = posts[2 + 1], b = c.at(.97, 1, [0, 1]); const p = posts.filter(p => p.x > jx).sort((m, n) => m.distanceTo(b) - n.distanceTo(b))[0]; plain.tube(curve([p.clone().setY(deck + .03), p.clone().lerp(b, .5).setY(deck - .28), b], 10), .012, { sides: 5, col: [.42, .36, .24] }); void a;
  }

  // ---- shelter ----
  const sx = 1.6, sz = shoreZ(1.6) + 8.6, sg = G(sx, sz), hx = 2.0, hzz = 1.5, eave = sg + 2.05;
  for (const a of [-1, 0, 1]) for (const b of [-1, 1]) { const x = sx + a * hx, z = sz + b * hzz; wood.tube(curve([V(x, G(x, z) - .3, z), V(x + (r() - .5) * .09, sg + 1, z + (r() - .5) * .09), V(x, eave + .22, z)], 7), u => lerp(.07, .055, u), { sides: 8, col: pal(), moss: .12, knob: k => 1 + .06 * Math.sin(k * 3 + a) }); }
  for (const b of [-1, 1]) wood.tube([V(sx - hx - .3, eave + .16, sz + b * hzz), V(sx + hx + .3, eave + .18, sz + b * hzz)], .05, { sides: 7, col: pal(), moss: -1 });
  for (let i = 0; i <= 8; i++) for (const b of [-1, 1]) { const x = sx + lerp(-hx + .1, hx - .1, i / 8); wood.tube([V(x, eave - .16, sz + b * (hzz + .45)), V(lerp(x, sx, .62), eave + 1.42, sz)], .026, { sides: 5, col: pal(), moss: -1 }); }
  const TH = 5, ns = Math.round(lerp(40, 96, detail)); for (let t = 0; t < TH; t++) { // overlapping courses of reed, ragged at each edge
    const v0 = t / TH, v1 = Math.min(1, (t + 1.75) / TH), J = Array.from({ length: ns }, () => r()); thatch.loft(ns, 4, (u, v, o) => { const w = lerp(v0, v1, v), a = u * TAU, ca = Math.cos(a), sa = Math.sin(a), e = Math.pow(Math.pow(Math.abs(ca), 5) + Math.pow(Math.abs(sa), 5), -.2), j = J[Math.round(u * ns) % ns], rag = (1 - v) * (j - .5) * .16, X = lerp(hx + .62, .72, w), Z = lerp(hzz + .66, .03, w), thick = .085 * (1 - v) + .012 * t + (noise2(u * 60, w * 9) - .5) * .05; o.set(sx + ca * e * (X + thick), eave - .20 + w * 1.92 + rag - (1 - v) * .015 + .06 * Math.sin(w * 3.1) + thick, sz + sa * e * (Z + thick)); }, { uv: [15, 1.6], col: (u, v) => { const b = lerp(.55, 1.12, smooth(0, .3, v)) * lerp(.85, 1.1, J[Math.round(u * ns) % ns]); return [b * 1.05, b, b * .92]; }, moss: (u, v) => t > 1 ? .18 : -1, dir: 1 }); }
  thatch.tube(curve([V(sx - .98, eave + 1.74, sz), V(sx - .5, eave + 1.80, sz), V(sx + .5, eave + 1.81, sz), V(sx + .98, eave + 1.74, sz)], 14), t => .13 * Math.pow(Math.sin(Math.PI * lerp(.12, .88, t)), .5) + .012 * Math.sin(t * 30), { sides: 10, col: [.8, .74, .62], moss: .2, capEnd: true, capStart: true });
  for (let i = 0, N = 420 * detail; i < N; i++) { const a = r() * TAU, ca = Math.cos(a), sa = Math.sin(a), e = Math.pow(Math.pow(Math.abs(ca), 5) + Math.pow(Math.abs(sa), 5), -.2), x = sx + ca * e * (hx + .70), z = sz + sa * e * (hzz + .73), y = eave - .16, l = lerp(.12, .34, r()), w = .008, b = V(-sa, 0, ca); const A = V(x, y + .1, z), T = V(x + ca * .05 + (r() - .5) * .08, y - l, z + sa * .05 + (r() - .5) * .08); thatch.strip([[A.clone().addScaledVector(b, -w), A.clone().addScaledVector(b, w)], [T.clone(), T.clone().addScaledVector(b, .003)]], { col: [1.1, .95, .7], v: [0, .3], u: [.2, .21], moss: -1 }); }
  // bench, paddles, jerrycans, a basket
  wood.box(V(sx, sg + .44, sz + 1.0), 2.7, .05, .30, { col: pal(), moss: -1 }); for (const s of [-1, 1]) wood.box(V(sx + s * 1.1, sg + .2, sz + 1.0), .09, .46, .26, { col: pal(), moss: -1 });
  const paddle = (b, t, c) => { plain.tube([b, t], .016, { sides: 7, col: [.42, .28, .15] }); const d = t.clone().sub(b).normalize(); plain.tube([0, .1, .25, .42, .5].map(k => b.clone().addScaledVector(d, .5 - k)), [.018, .05, .075, .06, .012], { sides: 8, flat: .16, col: c }); };
  paddle(V(sx - hx + .1, sg + .02, sz - hzz - .32), V(sx - hx - .02, sg + 1.75, sz - hzz - .07), [.62, .10, .05]); paddle(V(sx - hx + .32, sg + .02, sz - hzz - .36), V(sx - hx + .10, sg + 1.7, sz - hzz - .07), [.05, .16, .40]); paddle(V(sx + hx + .35, sg + .02, sz - .9), V(sx + hx + .07, sg + 1.72, sz - 1.32), [.70, .45, .04]);
  const jerry = (x, z, yaw, c) => { const y = G(x, z), C = Math.cos(yaw), S = Math.sin(yaw); plain.loft(16, 9, (u, v, o) => { const a = u * TAU + Math.PI / 4, e = Math.pow(Math.pow(Math.abs(Math.cos(a)), 6) + Math.pow(Math.abs(Math.sin(a)), 6), -1 / 6), k = v < .08 ? .94 + v * .75 : v > .8 ? 1 - smooth(.8, 1, v) * .42 : 1 - .012 * Math.cos(v * 40), px = Math.cos(a) * e * .085 * k, pz = Math.sin(a) * e * .145 * k; o.set(x + px * C + pz * S, y + v * .40, z - px * S + pz * C); }, { col: c, dir: 1 }); plain.tube(curve([V(x + S * .10, y + .39, z + C * .10), V(x + S * .07, y + .46, z + C * .07), V(x - S * .05, y + .46, z - C * .05), V(x - S * .08, y + .40, z - C * .08)], 8), .014, { sides: 6, col: c }); plain.tube([V(x + S * .10, y + .38, z + C * .10), V(x + S * .10, y + .44, z + C * .10)], .024, { sides: 8, col: [.04, .04, .04], capEnd: true }); };
  jerry(sx + 1.3, sz - 1.0, .4, [.82, .52, .02]); jerry(sx + .95, sz - .75, 1.3, [.86, .57, .03]); jerry(jx - .4, z1 + 1.0, .8, [.80, .50, .02]); jerry(sx + 1.7, sz - .55, 2.1, [.10, .22, .50]);
  const basket = (x, z, R, H) => { const y = G(x, z); for (const d of [1, -1]) thatch.loft(24, 8, (u, v, o) => { const a = u * TAU, k = R * lerp(.72, 1, Math.sin(v * 1.9) / .95) - (d < 0 ? .015 : 0) + .006 * Math.sin(u * TAU * 12 + Math.round(v * 8) * Math.PI); o.set(x + Math.cos(a) * k, y + v * H, z + Math.sin(a) * k); }, { uv: [3, .3], col: d > 0 ? [1.2, .95, .6] : [.5, .4, .25], moss: -1, dir: d }); }; basket(sx - .9, sz - .9, .26, .30); basket(jx - .95, z1 + .5, .22, .26);

  // ---- nets drying on poles ----
  const net = canvas(256, 256, (x, w) => { x.fillStyle = 'rgba(70,110,100,.02)'; x.fillRect(0, 0, w, w); x.strokeStyle = 'rgb(118,150,132)'; x.lineWidth = 5; x.lineCap = 'round'; const n = 6, s = w / n; for (let i = -n; i <= n * 2; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s + w, w); x.stroke(); x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s - w, w); x.stroke(); } }); net.wrapS = net.wrapT = THREE.RepeatWrapping;
  const netMat = patch(new THREE.MeshStandardMaterial({ map: net, alphaTest: .3, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true, roughness: .8 }), 'net', { pars: 'attribute float aux;', vert: 'transformed.xz+=uWind.xy*aux*uWind.z*.12*sin(uTime*1.3+position.x*1.1+position.y*.8);', map: 'diffuseColor.a*=1.+.5*max(0.,log2(max(length(dFdx(vMapUv)),length(dFdy(vMapUv)))*256.));' });
  const nets = new Geo(), nx0 = -11.2, npts = []; for (let i = 0; i < 4; i++) { const x = nx0 + i * 2.1 + (r() - .5) * .2, z = shoreZ(-7) + 7.6 + Math.sin(i * 1.3) * .4, g = G(x, z), t = V(x + (r() - .5) * .16, g + 1.95 + r() * .25, z + (r() - .5) * .1); wood.tube([V(x, g - .3, z), t.clone().lerp(V(x, g, z), .5), t], u => lerp(.045, .034, u), { sides: 7, col: pal(), moss: .1, capEnd: true }); npts.push(t.clone().add(V(0, -.12, 0))); }
  for (let i = 0; i < 3; i++) { const a = npts[i], b = npts[i + 1], sag = .34 + r() * .2, line = u => a.clone().lerp(b, u).add(V(0, -sag * 4 * u * (1 - u), 0)); plain.tube(Array.from({ length: 13 }, (_, k) => line(k / 12)), .008, { sides: 5, col: [.35, .32, .24] });
    nets.loft(16, 9, (u, v, o) => { const p = line(u), dr = lerp(1.05, 1.35, noise2(i * 3 + u * 2, 4)); o.set(p.x + .05 * Math.sin(u * 19 + v * 4), Math.max(G(p.x, p.z) + .06, p.y - v * dr), p.z + .10 * Math.sin(u * 23 + i) * v + .05 * Math.sin(u * 47) * v); }, { closed: false, uv: [7, 4], col: i === 1 ? [.8, 1, 1.25] : [1.1, .95, .75], moss: (u, v) => v * v });
    for (let k = 1; k < 8; k++) { const p = line(k / 8); plain.loft(8, 5, (u, v, o) => { const t = (v - .5) * Math.PI; o.set(p.x + Math.sin(t) * .05, p.y + Math.cos(t) * Math.cos(u * TAU) * .032, p.z + Math.cos(t) * Math.sin(u * TAU) * .032); }, { col: k % 2 ? [.72, .16, .06] : [.75, .70, .6], dir: -1 }); } }
  add(nets, netMat, { name: 'nets', layer: 1 });

  // ---- sign ----
  const signTex = canvas(1024, 512, (x, w, h) => { const s = rng(21); x.fillStyle = '#23573f'; x.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${s() < .5 ? '10,30,20' : '120,160,120'},${s() * .10})`; x.fillRect(0, s() * h, w, 1 + s() * 5); } x.strokeStyle = '#efe7cd'; x.lineWidth = 9; x.strokeRect(22, 24, w - 44, h - 48);
    brush(x, 'MABAMBA', w * .54, h * .30, 150, '#f4ecd2', s, 'rgba(0,0,0,.4)'); brush(x, 'canoe landing', w * .58, h * .60, 74, '#f2c53a', s); brush(x, 'go slowly, see more', w * .58, h * .81, 48, '#efe7cd', s);
    x.save(); x.translate(150, 402); x.scale(1.02, 1.02); x.fillStyle = '#efe7cd'; x.beginPath(); // a painted shoebill
    x.moveTo(-20, 0); x.lineTo(-14, -98); x.bezierCurveTo(-60, -108, -92, -92, -108, -62); x.bezierCurveTo(-104, -128, -72, -176, -18, -188); x.bezierCurveTo(-6, -214, -16, -238, 6, -256); x.bezierCurveTo(26, -270, 48, -262, 54, -244); x.lineTo(96, -222); x.bezierCurveTo(98, -206, 84, -204, 70, -208); x.bezierCurveTo(52, -206, 40, -206, 30, -200); x.bezierCurveTo(40, -160, 34, -120, 8, -100); x.lineTo(12, 0); x.lineTo(4, 0); x.lineTo(-3, -92); x.lineTo(-10, 0); x.fill(); x.fillStyle = '#23573f'; x.beginPath(); x.arc(38, -240, 5, 0, 7); x.fill(); x.restore();
    for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(95,80,62,${.3 + s() * .5})`; const e = s() < .5, a = s() * w; x.fillRect(e ? a : (s() < .5 ? s() * 40 : w - s() * 40), e ? (s() < .5 ? s() * 14 : h - s() * 14) : s() * h, 2 + s() * 12, 1 + s() * 3); } x.fillStyle = 'rgba(8,10,6,.8)'; x.fillRect(0, h * .475, w, 5); });
  const sgx = jx - 2.0, sgz = shoreZ(jx - 2.0) + 1.5, sgy = G(sgx, sgz), yaw = Math.PI + .10, F = V(Math.sin(yaw), 0, Math.cos(yaw)), Sx = V(Math.cos(yaw), 0, -Math.sin(yaw)), sg1 = new Geo(), sc = V(sgx, sgy + 1.28, sgz);
  for (const s of [-1, 1]) wood.tube([V(sgx, sgy - .3, sgz).addScaledVector(Sx, s * .56).addScaledVector(F, -.05), V(sgx, sgy + 1.78, sgz).addScaledVector(Sx, s * .57).addScaledVector(F, -.05)], .05, { sides: 8, col: pal(), moss: .15, capEnd: true });
  wood.box(sc.clone().addScaledVector(F, .008), 1.44, .72, .03, { rot: [0, yaw, 0], col: pal(), moss: -1 });
  { const a = sc.clone().addScaledVector(F, .025), P = (u, v) => a.clone().addScaledVector(Sx, u * .72).add(V(0, v * .36, 0)); sg1.strip([[P(-1, -1), P(1, -1)], [P(-1, 1), P(1, 1)]], { nrm: F }); }
  add(sg1, patch(new THREE.MeshStandardMaterial({ map: signTex, roughness: .7, normalMap: tex.dead.normalMap, normalScale: new THREE.Vector2(.5, .5), side: THREE.DoubleSide }), 'sign', {}), { cast: false, name: 'sign' });

  // ---- cooking fire ----
  const fx = -2.7, fz = shoreZ(-2.7) + 8.8, fy = G(fx, fz), stones = new Geo();
  for (let i = 0; i < 3; i++) { const a = i * 2.09 + .4; stones.loft(14, 9, (u, v, o) => { const p = (v - .5) * Math.PI, d = 1 + (noise2(u * 5 + i * 9, v * 4) - .5) * .35 * Math.cos(p); o.set(fx + Math.cos(a) * .24 + Math.cos(u * TAU) * Math.cos(p) * .13 * d, fy + .07 + Math.sin(p) * .13, fz + Math.sin(a) * .24 + Math.sin(u * TAU) * Math.cos(p) * .13 * d); }, { uv: [1, .5], moss: -1, col: (u, v) => { const k = lerp(.22, .5, v) * (1 - .25 * i / 2); return [k, k * .93, k * .87]; } }); }
  add(stones, mat.stone, { name: 'firestones' });
  plain.loft(24, 10, (u, v, o) => { const a = u * TAU, R = v < .12 ? v / .12 * .15 : v < .9 ? .15 + .05 * Math.sin((v - .12) * 2.4) : .20; o.set(fx + Math.cos(a) * R, fy + .20 + Math.max(0, v - .06) * .22, fz + Math.sin(a) * R); }, { col: (u, v) => v > .86 ? [.42, .42, .43] : [.05, .045, .04], dir: 1 });
  plain.loft(20, 2, (u, v, o) => { const a = u * TAU, R = .19 * v; o.set(fx + Math.cos(a) * R, fy + .39 + (1 - v) * .025, fz + Math.sin(a) * R); }, { col: [.36, .36, .37], dir: -1 });
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + r(), d = V(Math.cos(a), 0, Math.sin(a)); wood.tube([V(fx, fy + .06, fz).addScaledVector(d, .08), V(fx, fy + .05, fz).addScaledVector(d, .62 + r() * .2)], .028, { sides: 6, col: (u, t) => t < .3 ? [.08, .07, .06] : [.6, .45, .32], moss: -1, capEnd: true }); }
  const ember = new THREE.Mesh(new THREE.CircleGeometry(.17, 18).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: `varying vec2 vP;\n#include <fog_pars_vertex>\nvoid main(){vP=position.xz;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `uniform float uTime;varying vec2 vP;\n#include <fog_pars_fragment>\nvoid main(){float n=sin(vP.x*70.+uTime*.7)*sin(vP.y*63.-uTime*.9)+sin(vP.x*31.-vP.y*44.+uTime*1.7);float h=smoothstep(-.4,1.6,n)*smoothstep(.17,.03,length(vP))*(.8+.2*sin(uTime*7.));gl_FragColor=vec4(mix(vec3(.02),vec3(5.,1.0,.12),h),1.);\n#include <fog_fragment>\n}` })); ember.material.uniforms.uTime = U.uTime; ember.position.set(fx, fy + .05, fz); root.add(ember);

  // smoke: soft sprites that rise, widen and lean with the wind
  const N = [9, 14, 22][q], sg2 = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1); sg2.index = pl.index; sg2.setAttribute('position', pl.attributes.position); sg2.setAttribute('uv', pl.attributes.uv); sg2.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: N }, (_, i) => i / N)), 1)); sg2.instanceCount = N;
  const smoke = new THREE.Mesh(sg2, new THREE.ShaderMaterial({ fog: true, transparent: true, depthWrite: false, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...WIND, uNz: { value: tex.noise.map }, uSunColor: U.uSunColor, uSkyColor: U.uSkyColor, uAt: { value: V(fx, fy + .35, fz) } },
    vertexShader: `attribute float seed;uniform float uTime;uniform vec3 uWind,uAt;varying vec2 vUv;varying float vA,vS;\n#include <fog_pars_vertex>\nvoid main(){vUv=uv;float t=fract(seed+uTime*.085),s=mix(.16,1.75,pow(t,.8));vS=seed;vA=smoothstep(0.,.10,t)*pow(1.-t,1.5);
 vec3 c=uAt+vec3(0.,4.6*pow(t,.85),0.);c.xz+=uWind.xy*(uWind.z*.9+.25)*2.6*t*t+vec2(sin(t*7.+uTime*.5+seed*9.),cos(t*6.+uTime*.43))*.16*t;float a=seed*40.+t*1.3;vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy*s;
 vec4 mvPosition=viewMatrix*vec4(c,1.);mvPosition.xy+=q;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `uniform float uTime;uniform sampler2D uNz;uniform vec3 uSunColor,uSkyColor;varying vec2 vUv;varying float vA,vS;\n#include <fog_pars_fragment>\nvoid main(){vec2 p=vUv-.5;float d=length(p)*2.,n=texture2D(uNz,vUv*.33+vS*7.+uTime*.01).r;float a=smoothstep(1.,.15,d+(n-.5)*1.1)*vA*.30;if(a<.004)discard;gl_FragColor=vec4(uSkyColor*.75+uSunColor*.10,a);\n#include <fog_fragment>\n}` }));
  smoke.frustumCulled = false; smoke.layers.set(1); smoke.renderOrder = 5; root.add(smoke);

  add(wood, mat.dead, { name: 'landing-wood' }); add(paint, paintMat, { name: 'canoes' }); add(plain, mat.plain, { name: 'landing-plain' }); add(thatch, mat.thatch, { name: 'thatch' });
  const cam = ctx.camera.position;
  return { fire: [fx, fy, fz], jetty: { x: jx, z0, z1, y: deck }, obstacles: [0, .33, .66].map(k => ({ x: jx, z: z0 + (shoreZ(jx) - z0) * k + .3, r: .8 })).concat([{ x: jx + 1.42, z: z0 + 1, r: .6 }, { x: jx + 1.42, z: z0 + 3, r: .6 }]),
    update() { smoke.visible = Math.hypot(cam.x - fx, cam.z - fz) < 160; } };
}
