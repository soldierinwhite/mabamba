// Procedural textures for the plants, with alpha-coverage-preserving mip chains (so thin rays neither vanish nor shimmer).
import * as THREE from 'three';
import { rng, clamp, lerp } from '../shared.js';

// Build a texture from RGBA bytes (row 0 = bottom). Colour is averaged by alpha, bled into the empty texels,
// and the alpha of every mip is rescaled so the share of texels above `cut` stays what it is at full size.
export function mipTexture(data, w, h, cut = 0.4, { aniso = 4, keep = 1 } = {}) {
  const lv = [{ d: new Float32Array(data), w, h }];
  const hist = d => { const c = new Float32Array(257); for (let i = 3; i < d.length; i += 4) c[Math.max(0, d[i]) | 0]++; for (let i = 254; i >= 0; i--) c[i] += c[i + 1]; return { c, n: d.length / 4 }; }; // share of texels with alpha >= i
  const want = hist(lv[0].d), W0 = want.c[Math.ceil(cut * 255)] / want.n;
  while (w > 1 || h > 1) {
    const s = lv[lv.length - 1], nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), d = new Float32Array(nw * nh * 4), sx = w > 1 ? 1 : 0, sy = h > 1 ? 1 : 0;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let q = 0; q < 4; q++) { const i = ((y * (1 + sy) + (q >> 1) * sy) * w + x * (1 + sx) + (q & 1) * sx) * 4, al = s.d[i + 3] + 0.01; r += s.d[i] * al; g += s.d[i + 1] * al; b += s.d[i + 2] * al; a += al; }
      const o = (y * nw + x) * 4; d[o] = r / a; d[o + 1] = g / a; d[o + 2] = b / a; d[o + 3] = a / 4 - 0.01;
    }
    lv.push({ d, w: nw, h: nh }); w = nw; h = nh;
  }
  for (let l = lv.length - 2; l >= 0; l--) { // push colour outwards from the coarse levels
    const f = lv[l], c = lv[l + 1];
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const i = (y * f.w + x) * 4, a = f.d[i + 3]; if (a > 60) continue; const j = (Math.min(y >> 1, c.h - 1) * c.w + Math.min(x >> 1, c.w - 1)) * 4, k = a / 60; for (let m = 0; m < 3; m++) f.d[i + m] = c.d[j + m] * (1 - k) + f.d[i + m] * k; }
  }
  const mips = lv.map((l, n) => {
    let k = 1;
    if (n && keep) { const q = hist(l.d); let i = 255; while (i > 1 && q.c[i] / q.n < W0 * keep) i--; k = clamp(cut * 255 / i, 0.8, 5); }
    const u = new Uint8ClampedArray(l.d); if (k !== 1) for (let i = 3; i < u.length; i += 4) u[i] = l.d[i] * k;
    return { data: new Uint8Array(u.buffer), width: l.w, height: l.h };
  });
  const t = new THREE.DataTexture(mips[0].data, mips[0].width, mips[0].height);
  t.mipmaps = mips; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}
export function fromCanvas(c, cut, o) {
  const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data, d = new Uint8Array(s.length);
  for (let y = 0; y < h; y++) d.set(s.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
  return mipTexture(d, w, h, cut, o);
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

// Papyrus atlas, 2x2 tiles. uv (0..1, up): [0,.5]=fan A, [.5,.5]=fan B, [0,0]=ray strips (8 columns), [.5,0]=solid white + fern frond + small leaf.
// Fans are stored unrolled: x = angle, y = radius, so rays are near-vertical threads and no texel is wasted.
export function papyrusAtlas(size) {
  const [c, x] = canvas(size, size), T = size / 2, R = rng(11), r = (a, b) => a + (b - a) * R(); x.lineCap = 'round';
  const px = size / 1024;
  function ray(x0, y0, x1, y1, w, dark) { // one thread that splits near its tip and carries golden spikelets
    const f = r(0.58, 0.76), mx = lerp(x0, x1, f), my = lerp(y0, y1, f), hue = r(76, 98), L = r(36, 56) - dark;
    const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, hsl(hue - 4, 46, L + 4)); g.addColorStop(0.55, hsl(hue, 50, L)); g.addColorStop(1, hsl(hue - 12, 48, L + 8));
    x.strokeStyle = g; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo(lerp(x0, mx, 0.5) + r(-3, 3) * px, lerp(y0, my, 0.5), mx, my); x.stroke();
    const n = 2 + (R() * 2.4 | 0), len = Math.hypot(x1 - x0, y1 - y0) * (1 - f);
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * r(0.1, 0.22) + (x1 - x0) / (len * 8), l = len * r(0.7, 1.05), ex = mx + Math.sin(a) * l, ey = my - Math.cos(a) * l;
      x.lineWidth = w * 0.75; x.beginPath(); x.moveTo(mx, my); x.quadraticCurveTo(mx + Math.sin(a) * l * 0.4, my - l * 0.5, ex, ey); x.stroke();
      if (R() < 0.62) for (let k = 0, m = 2 + R() * 3; k < m; k++) { // spikelets
        const t = r(0.05, 0.5), sx = lerp(mx, ex, t), sy = lerp(my, ey, t), sa = a + (R() < 0.5 ? -1 : 1) * r(0.3, 0.7), sl = r(8, 15) * px;
        x.strokeStyle = hsl(r(34, 46), r(42, 56), r(34, 50)); x.lineWidth = w * r(0.8, 1.1); x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + Math.sin(sa) * sl, sy - Math.cos(sa) * sl); x.stroke();
      }
      x.strokeStyle = g;
    }
  }
  for (let q = 0; q < 2; q++) { // fans
    x.save(); x.beginPath(); x.rect(q * T, 0, T, T); x.clip();
    const n = 62; for (let i = 0; i < n; i++) { const back = i < n * 0.4, u = (R() * 0.94 + 0.03), len = 1 - 0.46 * R() * R() - r(0.01, 0.06); ray(q * T + u * T, T, q * T + clamp(u + r(-0.05, 0.05), 0.03, 0.97) * T, T * (1 - len), r(2.2, 3.4) * px, back ? 15 : 0); }
    const g = x.createLinearGradient(0, T, 0, T * 0.86); g.addColorStop(0, hsl(74, 45, 40)); g.addColorStop(0.5, hsl(74, 45, 40, 0.9)); g.addColorStop(1, hsl(74, 45, 40, 0)); x.fillStyle = g; x.fillRect(q * T, T * 0.85, T, T * 0.15); // dense heart
    x.restore();
  }
  for (let q = 0; q < 8; q++) { x.save(); x.beginPath(); x.rect(q * T / 8, T, T / 8, T); x.clip(); for (let i = 0; i < 2; i++) ray((q + 0.5) * T / 8, 2 * T, (q + r(0.4, 0.6)) * T / 8, T * 1.03, 3.6 * px, 0); x.restore(); }
  x.fillStyle = '#fff'; x.fillRect(T, T, T / 4, T / 4);
  // fern frond: right part of the tile, growing up
  { const cx = T * 1.62, y0 = T * 1.995, H = T * 0.96; for (let i = 0; i < 44; i++) { const t = i / 44, y = y0 - H * (0.06 + 0.94 * t), l = T * 0.34 * Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * t)), 0.8) * (t > 0.95 ? 0.5 : 1);
      for (const s of [-1, 1]) { x.fillStyle = hsl(r(84, 98), r(40, 52), r(24, 38)); const tx = cx + s * l, ty = y - l * 0.42; x.beginPath(); x.moveTo(cx, y + 5 * px); x.quadraticCurveTo(cx + s * l * 0.5, y + 7 * px - l * 0.12, tx, ty); x.quadraticCurveTo(cx + s * l * 0.45, y - 8 * px - l * 0.28, cx, y - 6 * px); x.fill(); } }
    x.strokeStyle = hsl(70, 40, 40); x.lineWidth = 4 * px; x.beginPath(); x.moveTo(cx, y0); x.lineTo(cx, y0 - H); x.stroke(); }
  return fromCanvas(c, 0.4, { keep: 0.8 });
}

// Lily pad: top view, green with pale radiating veins, blotches and a reddish rim. uv centre .5,.5
export function padTexture(size) {
  const [c, x] = canvas(size, size), R = rng(5), h = size / 2; const g = x.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, '#8fa04a'); g.addColorStop(0.12, '#5d7f33'); g.addColorStop(0.6, '#4b7230'); g.addColorStop(0.9, '#567131'); g.addColorStop(0.975, '#66692f'); g.addColorStop(1, '#6b5230'); x.fillStyle = g; x.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) { const a = R() * 7, d = Math.sqrt(R()) * h, s = R() * R() * h * 0.13 + 1; x.fillStyle = R() < 0.6 ? `rgba(40,66,26,${R() * 0.35})` : `rgba(122,104,46,${R() * 0.4})`; x.beginPath(); x.ellipse(h + Math.cos(a) * d, h + Math.sin(a) * d, s, s * (0.5 + R() * 0.5), a, 0, 7); x.fill(); }
  for (let i = 0; i < 26; i++) { const a = R() * 7, l = 0.05 + R() * 0.3; x.strokeStyle = `rgba(${105 + R() * 30 | 0},${48 + R() * 30 | 0},32,${0.15 + R() * 0.5})`; x.lineWidth = size * (0.006 + R() * 0.016); x.beginPath(); x.arc(h, h, h * 0.985, a, a + l); x.stroke(); }
  for (let i = 0; i < 22; i++) { const a = (i + R() * 0.4) / 22 * Math.PI * 2; x.strokeStyle = 'rgba(158,172,92,.5)'; x.lineWidth = size / 170; x.beginPath(); x.moveTo(h, h); const f = 0.62, ex = h + Math.cos(a) * h * f, ey = h + Math.sin(a) * h * f; x.lineTo(ex, ey); for (const s of [-0.11, 0.11]) { x.moveTo(ex, ey); x.lineTo(h + Math.cos(a + s) * h * 0.93, h + Math.sin(a + s) * h * 0.93); } x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// Tileable ground detail: rg = normal, b = height/fibre, a = cracks (mud) or litter mask.
export function groundTexture(kind, S = 256) {
  const R = rng(kind === 'mud' ? 3 : 8), H = new Float32Array(S * S), A = new Float32Array(S * S), W = i => ((i % S) + S) % S;
  const lat = n => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = R(); return (u, v) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (p, r) => g[((r % n) + n) % n * n + ((p % n) + n) % n]; return lerp(lerp(q(i, j), q(i + 1, j), s), lerp(q(i, j + 1), q(i + 1, j + 1), s), t); }; };
  const n1 = lat(5), n2 = lat(13), n3 = lat(37), n4 = lat(90);
  if (kind === 'mud') {
    const n = 8, P = []; for (let i = 0; i < n * n; i++) P.push([R(), R()]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, wx = u * n + (n2(u, v) - 0.5) * 0.7, wy = v * n + (n2(v, u) - 0.5) * 0.7, ci = Math.floor(wx), cj = Math.floor(wy); let a = 9, b = 9;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = P[(((cj + j) % n + n) % n) * n + ((ci + i) % n + n) % n], d = Math.hypot(ci + i + p[0] - wx, cj + j + p[1] - wy); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      const cr = 1 - clamp((b - a) / 0.085), k = y * S + x; A[k] = cr; H[k] = n1(u, v) * 0.9 + n2(u, v) * 0.4 + n3(u, v) * 0.14 + n4(u, v) * 0.05;
    }
    for (let q = 0; q < 26; q++) { // hoof and bird prints, pressed in with a raised lip
      const cx = R() * S, cy = R() * S, a = R() * 7, s = S * 0.017 * (0.8 + R() * 0.7);
      for (let j = -14; j < 15; j++) for (let i = -14; i < 15; i++) { const u = (Math.cos(a) * i + Math.sin(a) * j) / s, v = (-Math.sin(a) * i + Math.cos(a) * j) / s, d = Math.hypot(Math.abs(u) - 0.62, v * 0.62 + Math.abs(u) * 0.3); const k = W(cy + j | 0) * S + W(cx + i | 0); H[k] += d < 0.75 ? -0.34 : d < 1.35 ? 0.1 : 0; }
    }
  } else {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S; H[y * S + x] = n1(u, v) * 0.5 + n2(u, v) * 0.35 + n3(u, v) * 0.2 + n4(u, v) * 0.12; }
    for (let q = 0; q < S * 5; q++) { // matted fibres: roots, stalks, litter
      let x = R() * S, y = R() * S, a = R() * 6.28; const l = S * (0.05 + R() * 0.16), top = 0.75 + R() * 0.7, w = R() < 0.25 ? 2 : 1, cu = (R() - 0.5) * 0.05;
      for (let t = 0; t < l; t++) { x += Math.cos(a); y += Math.sin(a); a += cu; for (let i = 0; i < w; i++) { const k = W(y + i | 0) * S + W(x | 0); if (H[k] < top) { H[k] = top; A[k] = 0.25 + (q % 97) / 130; } } }
    }
  }
  const d = new Uint8Array(S * S * 4), z = kind === 'mud' ? 5 : 2.2; let lo = 1e9, hi = -1e9; for (const h of H) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, h = i => H[i] - (kind === 'mud' ? A[i] * 0.3 : 0), dx = (h(y * S + W(x - 1)) - h(y * S + W(x + 1))) * z, dy = (h(W(y - 1) * S + x) - h(W(y + 1) * S + x)) * z, l = Math.hypot(dx, dy, 1); d[k * 4] = 127.5 + 127 * dx / l; d[k * 4 + 1] = 127.5 + 127 * dy / l; d[k * 4 + 2] = 255 * (H[k] - lo) / (hi - lo); d[k * 4 + 3] = 255 * A[k]; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}
