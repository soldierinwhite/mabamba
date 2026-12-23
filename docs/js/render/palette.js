// The look of the day: hand-tuned keyframes, interpolated by hour. Colours are sRGB hex times a linear gain; scene values are pre-exposed (white is about 1).
import * as THREE from 'three';
const RISE = 5.85, SET = 18.95, TILT = 0.38;        // sun crosses the northern half of the sky (June), so it never stands dead overhead
//        zenith            mid sky           horizon haze      glow round sun    sun light         clouds lit        clouds shade      mist
const K = [
  { h: 5.9,  zen: ['#3a5a90', 0.32], mid: ['#8a8cae', 0.42], hor: ['#c6a4ac', 0.5], glow: ['#ffa468', 0.95], sun: ['#ff8a4a', 1.1], lit: ['#f5a88c', 0.9], shd: ['#6a6c8c', 0.36], mist: ['#a9a4ba', 0.46],
    env: 0.86, haze: .0034, md: .058, mh: .55, bank: .55, mg: 0.42, cover: 0.37, ex: 1.6, sh: [.92, .97, 1.10], hi: [1.05, .99, .93], sat: 0.98, murk: .7 },
  { h: 6.5,  zen: ['#4a76b2', 0.44], mid: ['#b4b0ba', 0.56], hor: ['#d8c0b4', 0.62], glow: ['#ffb872', 1.3], sun: ['#ffa65c', 3.3], lit: ['#ffc391', 1.15], shd: ['#8c84a2', .46], mist: ['#c0b8c0', 0.52],
    env: 0.84, haze: .0028, md: 0.034, mh: .50, bank: .60, mg: 0.52, cover: 0.37, ex: 1.5, sh: [.92, .98, 1.08], hi: [1.05, 1.0, .92], sat: 1.0, murk: .85 },
  { h: 7.5,  zen: ['#4d7cc0', .55], mid: ['#a4bcd4', 0.66], hor: ['#dcd2c0', 0.72], glow: ['#ffca88', 1.4], sun: ['#ffb972', 5.4], lit: ['#ffe2bc', 1.20], shd: ['#8f9ab4', .56], mist: ['#c6c8cc', 0.58],
    env: 0.76, haze: .0028, md: 0.017, mh: .46, bank: .65, mg: 0.42, cover: 0.38, ex: 1.28, sh: [.93, .99, 1.06], hi: [1.04, 1.0, .94], sat: 1.0, murk: .95 },
  { h: 9,    zen: ['#3f74c0', .58], mid: ['#86aed8', .70], hor: ['#d6dcd2', .74], glow: ['#fff0cc', 1.05], sun: ['#ffdcaa', 5.4], lit: ['#fff4e2', 1.25], shd: ['#8ea2c0', .62], mist: ['#d8dcd0', .60],
    env: 0.61, haze: .0022, md: 0.005, mh: .42, bank: .6, mg: .16, cover: 0.39, ex: 1.12, sh: [.95, 1.0, 1.04], hi: [1.02, 1.0, .96], sat: 1.0, murk: 1 },
  { h: 12.4, zen: ['#2f67b8', .56], mid: ['#6f9fd6', .68], hor: ['#c3d4de', .72], glow: ['#fffaec', .92], sun: ['#fff3dc', 5.3], lit: ['#ffffff', 1.25], shd: ['#8b9cb8', .60], mist: ['#ccd8d8', .58],
    env: .60, haze: .0018, md: .002, mh: .4, bank: .5, mg: .08, cover: 0.41, ex: 1.0, sh: [.96, 1.0, 1.04], hi: [1.02, 1.0, .97], sat: 1.02, murk: 1 },
  { h: 15.5, zen: ['#3368b4', .54], mid: ['#7fa8d2', .68], hor: ['#d8d6c4', .72], glow: ['#fff0c8', 1.05], sun: ['#ffe8bc', 5.0], lit: ['#fff6e2', 1.25], shd: ['#8c9ab4', .58], mist: ['#d6d6c6', .58],
    env: 0.56, haze: .0020, md: .002, mh: .4, bank: .5, mg: .10, cover: 0.42, ex: 1.04, sh: [.96, 1.0, 1.04], hi: [1.03, 1.0, .96], sat: 1.02, murk: 1 },
  { h: 17.3, zen: ['#4270ae', .50], mid: ['#a6b2c4', 0.6], hor: ['#d6c8b4', 0.68], glow: ['#ffc26a', 1.40], sun: ['#ffbe6c', 5.0], lit: ['#ffe0a8', 1.25], shd: ['#8c8ea6', .52], mist: ['#c4bfb4', 0.52],
    env: 0.66, haze: .0026, md: .004, mh: .42, bank: .5, mg: 0.34, cover: 0.41, ex: 1.24, sh: [.93, .99, 1.07], hi: [1.06, 1.0, .91], sat: 1.02, murk: .95 },
  { h: 18.2, zen: ['#466aa4', 0.44], mid: ['#96a0b8', 0.52], hor: ['#ccae9c', 0.6], glow: ['#ffae58', 1.45], sun: ['#ff9a48', 3.3], lit: ['#ffbc80', 1.25], shd: ['#80789a', .44], mist: ['#b0a4a4', 0.46],
    env: 0.74, haze: 0.0022, md: 0.005, mh: .45, bank: .55, mg: 0.36, cover: 0.4, ex: 1.5, sh: [.93, .98, 1.06], hi: [1.07, .99, .90], sat: 1.0, murk: .9 },
  { h: 18.75, zen: ['#2f5a94', 0.33], mid: ['#6f84a8', 0.4], hor: ['#b0929a', 0.46], glow: ['#ff8c3c', 1.45], sun: ['#ff8c48', 1.6], lit: ['#ffa468', 1.1], shd: ['#5a627a', 0.3], mist: ['#7c82a0', 0.32],
    env: 0.95, haze: 0.0024, md: 0.01, mh: .48, bank: .55, mg: 0.26, cover: 0.39, ex: 1.85, sh: [.94, .98, 1.06], hi: [1.07, .98, .91], sat: 1.0, murk: .7 },
  { h: 19.1, zen: ['#24407a', 0.26], mid: ['#4c6490', 0.28], hor: ['#7a7494', 0.32], glow: ['#f08a50', 0.8], sun: ['#e0604a', .22], lit: ['#c87c78', 0.55], shd: ['#3e4068', .22], mist: ['#5a6690', 0.27],
    env: 1.35, haze: .0034, md: .016, mh: .5, bank: .55, mg: 0.18, cover: 0.38, ex: 2.35, sh: [.93, .98, 1.08], hi: [1.04, .98, .97], sat: 1.0, murk: .5 },
  { h: 19.5, zen: ['#182c54', 0.21], mid: ['#30486e', 0.23], hor: ['#52648a', 0.23], glow: ['#60709a', 0.25], sun: ['#8fb0e8', 0.4], lit: ['#6a80b0', .28], shd: ['#26365c', .16], mist: ['#465a86', .20],
    env: 1.2, haze: .0032, md: .018, mh: .52, bank: .6, mg: .14, cover: 0.35, ex: 2.2, sh: [.92, .98, 1.12], hi: [1.0, 1.0, 1.02], sat: 0.88, murk: .32 },
  { h: 21.3, zen: ['#14264a', 0.21], mid: ['#294870', 0.25], hor: ['#48628a', 0.25], glow: ['#6e8cba', .30], sun: ['#a8c4f0', 1.0], lit: ['#8aa4d2', .34], shd: ['#22345a', .15], mist: ['#58749a', 0.24],
    env: 1.05, haze: .0030, md: .024, mh: .5, bank: .65, mg: .20, cover: 0.35, ex: 2.0, sh: [.92, .98, 1.10], hi: [1.0, 1.0, 1.03], sat: 0.86, murk: .32 },
];
const COL = ['zen', 'mid', 'hor', 'glow', 'sun', 'lit', 'shd', 'mist'], NUM = ['env', 'haze', 'md', 'mh', 'bank', 'mg', 'cover', 'ex', 'sat', 'murk'];
for (const k of K) for (const c of COL) k[c] = new THREE.Color(k[c][0]).multiplyScalar(k[c][1]);

export const P = { sunDir: new THREE.Vector3(), moonDir: new THREE.Vector3(), lightDir: new THREE.Vector3(), glowDir: new THREE.Vector3(), night: 0, sh: new THREE.Vector3(), hi: new THREE.Vector3() };
for (const c of COL) P[c] = new THREE.Color();
const arc = (v, a) => v.set(Math.cos(a), Math.sin(a) * Math.cos(TILT), -Math.sin(a) * Math.sin(TILT));
const minElev = (out, d, e) => { out.copy(d); if (out.y < e) { const k = Math.sqrt((1 - e * e) / Math.max(1e-6, d.x * d.x + d.z * d.z)); out.set(d.x * k, e, d.z * k); } return out; };

export function palette(hour) {              // fills and returns P
  let i = 1; while (i < K.length - 1 && hour > K[i].h) i++;
  const a = K[i - 1], b = K[i], t = Math.min(1, Math.max(0, (hour - a.h) / (b.h - a.h)));
  for (const c of COL) P[c].lerpColors(a[c], b[c], t);
  for (const n of NUM) P[n] = a[n] + (b[n] - a[n]) * t;
  for (const n of ['sh', 'hi']) P[n].set(a[n][0] + (b[n][0] - a[n][0]) * t, a[n][1] + (b[n][1] - a[n][1]) * t, a[n][2] + (b[n][2] - a[n][2]) * t);
  arc(P.sunDir, (hour - RISE) / (SET - RISE) * Math.PI).normalize();
  P.moonDir.set(.62 - (hour - 19.2) * .10, .36 + (hour - 19.2) * .14, -.70).normalize(); // a high moon in the north-east, in front of a north-going canoe
  const moon = hour > 19.28;                 // the light swaps bodies while it is almost out
  P.night = Math.min(1, Math.max(0, (hour - 18.85) / .75)); P.night *= P.night * (3 - 2 * P.night);
  if (moon) P.sun.multiplyScalar(Math.min(1, (hour - 19.28) / .3)); else if (hour > 19.1) P.sun.multiplyScalar(Math.max(0, 1 - (hour - 19.1) / .18));
  minElev(P.lightDir, moon ? P.moonDir : P.sunDir, .07);
  P.glowDir.copy(hour > 19.5 ? P.moonDir : P.sunDir); if (hour <= 19.5) { P.glowDir.y = Math.max(P.glowDir.y, .0); P.glowDir.normalize(); }
  P.moonUp = Math.min(1, Math.max(0, (hour - 19) / .4));
  return P;
}
