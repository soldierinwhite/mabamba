// Every sound in the game, synthesised. Calls are drawn once into buffers by an OfflineAudioContext (cheap to play afterwards),
// then placed in space. The swamp bed changes with the hour. Nothing happens before start().
const { sin, cos, exp, random, PI, min, max, abs, pow } = Math;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const R = (a, b) => a + (b - a) * random(), pick = a => a[random() * a.length | 0];
const SR = 44100, ROLL = 1.25; // sample rate of everything drawn; how fast loudness falls with distance

// ================= little synthesis kit (works in any BaseAudioContext) =================
let NOISE = null;
function noise() { if (!NOISE) { NOISE = new AudioBuffer({ length: SR * 3, sampleRate: SR, numberOfChannels: 1 }); const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1; } return NOISE; }
// curve: number, or [[time, value], ...]; exponential between positive values, linear otherwise
function curve(p, v, x = false) { if (typeof v === 'number') { p.value = v; return; } p.setValueAtTime(v[0][1], max(0, v[0][0])); for (let i = 1; i < v.length; i++) { const [t, y] = v[i]; x && y > 0 && v[i - 1][1] > 0 ? p.exponentialRampToValueAtTime(y, t) : p.linearRampToValueAtTime(y, t); } }
const span = a => [a[0][0], a[a.length - 1][0]];
const gain = (c, out, g) => { const n = c.createGain(); curve(n.gain, g); n.connect(out); return n; };
const filt = (c, out, type, f, q = 1, g = 0) => { const n = c.createBiquadFilter(); n.type = type; curve(n.frequency, f, true); n.Q.value = q; n.gain.value = g; n.connect(out); return n; };
// pitched voice: f pitch curve, a loudness curve, vib [rate, cents-ish fraction], rough [rate, depth] amplitude flutter
function tone(c, out, { type = 'sine', f, a, vib, rough }) {
  if (c.later?.(a[0][0], () => tone(c, out, { type, f, a, vib, rough }))) return; const [t0, t1] = span(a), o = c.createOscillator(), g = gain(c, out, a); o.type = type; curve(o.frequency, f, true); let dst = g;
  if (rough) { dst = gain(c, g, 1 - rough[1] / 2); const l = c.createOscillator(); l.type = 'triangle'; l.frequency.value = rough[0]; l.connect(gain(c, dst.gain, rough[1] / 2)); l.start(t0); l.stop(t1); }
  if (vib) { const l = c.createOscillator(); l.frequency.value = vib[0]; l.connect(gain(c, o.frequency, vib[1])); l.start(t0); l.stop(t1); }
  o.connect(dst); o.start(t0); o.stop(t1 + .01);
}
// filtered noise
function hiss(c, out, { a, type = 'bandpass', f, q = 1, rough }) {
  if (c.later?.(a[0][0], () => hiss(c, out, { a, type, f, q, rough }))) return; const [t0, t1] = span(a), s = c.createBufferSource(); s.buffer = noise(); s.loop = true; let d = gain(c, out, a);
  if (rough) { const m = gain(c, d, 1 - rough[1] / 2), l = c.createOscillator(); l.frequency.value = rough[0]; l.connect(gain(c, m.gain, rough[1] / 2)); l.start(t0); l.stop(t1); d = m; }
  s.connect(filt(c, d, type, f, q)); s.start(t0, random() * 2.5); s.stop(t1 + .01);
}
// throat: a buzzing source plus breath, through parallel formants [[Hz, Q, gain], ...]
function voice(c, out, { type = 'sawtooth', f, a, form, breath = .1, vib, rough }) {
  const inp = c.createGain(); for (const [hz, q, g] of form) inp.connect(filt(c, gain(c, out, g), 'bandpass', hz, q));
  tone(c, inp, { type, f, a, vib, rough }); if (breath) hiss(c, inp, { a: a.map(([t, v]) => [t, v * breath * 3]), type: 'bandpass', f: form[0][0] * 1.6, q: .4 });
}
const hit = (t, g, d, atk = .002) => [[t, 0], [t + atk, g], [t + d * .35, g * .28], [t + d, 0]];                                    // percussive envelope
const drip = (c, out, t, f, g) => tone(c, out, { f: [[t, f], [t + .05, f * 1.9]], a: hit(t, g, .07) });
function kalimba(c, out, t, f, g = .3) { // a steel tine over a gourd
  tone(c, out, { f, a: [[t, 0], [t + .004, g], [t + .25, g * .42], [t + .9, g * .12], [t + 2.2, 0]] });
  tone(c, out, { f: f * 2.003, a: [[t, 0], [t + .003, g * .16], [t + .35, 0]] });
  tone(c, out, { f: f * 5.41, a: [[t, 0], [t + .002, g * .20], [t + .09, 0]] });
  tone(c, out, { type: 'triangle', f: f * .5, a: [[t, 0], [t + .01, g * .10], [t + .5, 0]] });
  hiss(c, out, { f: 950, q: 2, a: hit(t, g * .5, .03) });
}
const N = { F2: 87.31, C3: 130.81, D3: 146.83, F3: 174.61, G3: 196, A3: 220, C4: 261.63, D4: 293.66, F4: 349.23, G4: 392, A4: 440, C5: 523.25, D5: 587.33, F5: 698.46, G5: 783.99 };

// ================= the calls =================
// each: d seconds, v variants, ref (metres at which it is heard at full level), g level, r how far it throws into the reverb, s(c, out, variant)
export const CALLS = {
  jacana: { d: 1.5, v: 3, ref: 7, g: .5, s(c, o, k) { let t = .02; for (let i = 0; i < 8 + k; i++) { const e = 1 - i / 16, f = R(1240, 1340) * (1 - i * .018); voice(c, o, { f: [[t, f * 1.25], [t + .02, f], [t + .075, f * .72]], a: [[t, 0], [t + .008, .8 * e], [t + .05, .6 * e], [t + .08, 0]], form: [[2300, 3, 1], [3500, 5, .6], [1300, 4, .5]], rough: [92, .7] }); t += .112 + i * .006; } } },
  crane: { d: 3.4, v: 2, ref: 16, g: .8, r: .5, s(c, o, k) { // 'oo-wang', answered by the mate
    for (const [t, p, l] of [[.02, 1, 1], [1.42 + k * .1, .9, .7]]) { const oo = [[330, 3, 1], [660, 4, .45]], wang = [[820, 3, 1], [1560, 4, .8], [2700, 5, .35], [480, 3, .5]];
      voice(c, o, { type: 'triangle', f: [[t, 285 * p], [t + .10, 312 * p], [t + .30, 300 * p]], a: [[t, 0], [t + .05, .75 * l], [t + .24, .7 * l], [t + .32, 0]], form: oo, breath: .05 });
      voice(c, o, { f: [[t + .33, 400 * p], [t + .40, 588 * p], [t + .72, 560 * p], [t + 1.02, 470 * p]], a: [[t + .33, 0], [t + .37, 1.1 * l], [t + .62, .85 * l], [t + 1.04, 0]], form: wang, vib: [21, 9], rough: [34, .28], breath: .08 }); } } },
  crane_dance: { d: 2.8, v: 2, ref: 10, g: .6, r: .3, s(c, o) { let t = .02; for (let i = 0; i < 9; i++) { const hi = i % 3 !== 0, f = hi ? R(430, 540) : R(240, 280), d = hi ? .13 : .2; voice(c, o, { f: [[t, f * .8], [t + .03, f * 1.12], [t + d, f * .8]], a: [[t, 0], [t + .015, .9], [t + d * .6, .6], [t + d, 0]], form: [[hi ? 1100 : 560, 3, 1], [1900, 5, .5], [700, 3, .5]], rough: [44, .45] }); t += R(.2, .34); } } },
  hippo: { d: 4.6, v: 3, ref: 13, g: 1, r: .5, s(c, o, k) { // a long wheeze, then the famous chain of honks, felt in the hull
    const sh = c.createWaveShaper(), n = new Float32Array(257); for (let i = 0; i < 257; i++) n[i] = Math.tanh((i / 128 - 1) * 2.4) * .8; sh.curve = n; sh.connect(o); const F = [[190, 2, 1.2], [430, 3, .9], [860, 4, .35], [95, 1.5, .8]];
    voice(c, sh, { f: [[.02, 150], [.25, 232], [.8, 205], [1.15, 120]], a: [[.02, 0], [.12, .5], [.75, .8], [1.18, 0]], form: [[340, 2, 1], [760, 3, .7], [1500, 4, .3]], breath: .35, rough: [31, .5] });
    let t = 1.28; for (let i = 0; i < 5 + k; i++) { const l = 1 - i * .13, d = .26 - i * .008; voice(c, sh, { f: [[t, 82], [t + .05, 112], [t + d, 74]], a: [[t, 0], [t + .02, 1.1 * l], [t + d * .55, .8 * l], [t + d, 0]], form: F, breath: .2, rough: [27, .55] }); t += .43 + i * .025; } } },
  hippo_blow: { d: 1.5, v: 3, ref: 8, g: .7, s(c, o) { hiss(c, o, { f: [[0, 1500], [.12, 900], [1.1, 420]], q: .7, a: [[0, 0], [.03, 1], [.25, .7], [.7, .3], [1.25, 0]], rough: [24, .5] }); hiss(c, o, { type: 'highpass', f: 2600, a: [[0, 0], [.02, .35], [.35, .1], [.8, 0]] }); for (let i = 0; i < 9; i++) drip(c, o, .3 + random() * .8, R(260, 700), R(.05, .16)); } },
  eagle: { d: 3.6, v: 2, ref: 26, g: .85, r: .7, s(c, o, k) { // WHOW - kayow - kwow: a ringing yelp thrown back with the head
    const y = (t, d, a, b, z, l) => { const f = [[t, a], [t + d * .28, b], [t + d * .55, b * .96], [t + d, z]], e = [[t, 0], [t + .025, l], [t + d * .6, l * .85], [t + d, 0]]; tone(c, o, { f, a: e, vib: [27, 26] }); tone(c, o, { f: f.map(([t, v]) => [t, v * 2]), a: e.map(([t, v]) => [t, v * .30]) }); tone(c, o, { f: f.map(([t, v]) => [t, v * 3]), a: e.map(([t, v]) => [t, v * .10]) }); hiss(c, o, { f: b, q: 6, a: e.map(([t, v]) => [t, v * .35]) }); };
    y(.02, .52, 1150, 2060, 1320, .8); y(.62, .16, 1500, 2150, 1700, .5); y(.80, .36, 1650, 2320, 1250, .95); let t = 1.26; for (let i = 0; i < 4 + k; i++) { y(t, .25, 1450 - i * 40, 2080 - i * 95, 1180 - i * 40, .85 - i * .12); t += .315 + i * .02; } } },
  colobus: { d: 4.2, v: 2, ref: 22, g: .85, r: .6, s(c, o, k) { // rolling roar: a slow engine of croaks
    let t = .03; for (let p = 0; p < 3; p++) { const n = 17 - p * 3 + k; for (let i = 0; i < n; i++) { const u = i / n, l = sin(PI * min(1, u * 1.15 + .12)) * (1 - p * .18) + .08; voice(c, o, { f: [[t, 98], [t + .035, 70]], a: hit(t, l, .062, .004), form: [[460, 4, 1.2], [930, 5, .8], [1750, 5, .35], [210, 2, .6]], breath: .45 }); t += .047 + u * .036; } t += .2; } } },
  colobus_leap: { d: 1.6, v: 2, ref: 12, g: .6, s(c, o) { for (const [t, g] of [[.0, .5], [.42, 1]]) { hiss(c, o, { type: 'highpass', f: [[t, 1600], [t + .5, 3200]], a: hit(t, g * .6, .75, .02), rough: [38, .8] }); hiss(c, o, { f: 700, q: .8, a: hit(t, g * .5, .3, .01) }); for (let i = 0; i < 16; i++) { const q = t + random() * random() * .7; hiss(c, o, { f: R(2000, 6500), q: 3, a: hit(q, g * R(.2, .7), .018) }); } } tone(c, o, { type: 'triangle', f: [[.42, 150], [.6, 90]], a: hit(.42, .5, .2) }); } },
  croc_hiss: { d: 2.4, v: 2, ref: 6, g: .7, s(c, o) { hiss(c, o, { f: [[0, 2200], [.5, 3400], [2.2, 1700]], q: .55, a: [[0, 0], [.35, .8], [1.1, .7], [2.3, 0]] }); hiss(c, o, { type: 'highpass', f: 5200, a: [[0, 0], [.4, .25], [2.1, 0]] }); voice(c, o, { f: 46, a: [[.1, 0], [.6, .55], [1.7, .35], [2.3, 0]], form: [[160, 2, 1], [330, 3, .8]], rough: [17, .7] }); } },
  splash: { d: 1.8, v: 4, ref: 7, g: .75, s(c, o) { tone(c, o, { f: [[0, 190], [.12, 70]], a: hit(0, .7, .16) }); hiss(c, o, { type: 'lowpass', f: [[0, 5200], [.18, 2300], [1.0, 500]], a: [[0, 0], [.012, 1], [.12, .7], [.45, .25], [1.2, 0]] }); hiss(c, o, { type: 'highpass', f: 3400, a: [[.03, 0], [.09, .35], [.5, .1], [1.0, 0]] }); for (let i = 0; i < 20; i++) { const t = .12 + pow(random(), 1.4) * 1.4; drip(c, o, t, R(420, 1500), R(.05, .22) * (1.6 - t)); } } },
  plop: { d: .6, v: 4, ref: 5, g: .6, s(c, o) { tone(c, o, { f: [[0, 240], [.05, 300], [.13, R(620, 860)]], a: [[0, 0], [.008, .8], [.07, .6], [.15, 0]] }); hiss(c, o, { type: 'lowpass', f: 2200, a: hit(0, .3, .08) }); for (let i = 0; i < 3; i++) drip(c, o, R(.15, .45), R(700, 1500), R(.05, .15)); } },
  kingfisher: { d: .5, v: 3, ref: 9, g: .4, s(c, o, k) { for (let i = 0; i <= (k === 1 ? 1 : 0); i++) { const t = .01 + i * .17; tone(c, o, { f: [[t, 7100], [t + .03, 7900], [t + .10, 7300]], a: [[t, 0], [t + .012, .8], [t + .07, .7], [t + .11, 0]], vib: [70, 160] }); tone(c, o, { f: [[t, 3600], [t + .1, 3650]], a: [[t, 0], [t + .02, .1], [t + .1, 0]] }); } } },
  otter: { d: 1.5, v: 3, ref: 8, g: .5, s(c, o, k) { let t = .02; for (let i = 0; i < 3 + k; i++) { const d = R(.11, .2), f = R(2500, 3100); const F = [[t, f * .8], [t + d * .4, f * 1.35], [t + d, f * .9]], a = [[t, 0], [t + .015, .8], [t + d * .7, .6], [t + d, 0]]; tone(c, o, { f: F, a, vib: [48, 130] }); tone(c, o, { type: 'triangle', f: F.map(([t, v]) => [t, v * 2]), a: a.map(([t, v]) => [t, v * .22]) }); hiss(c, o, { f: f * 1.2, q: 4, a: a.map(([t, v]) => [t, v * .4]) }); t += d + R(.06, .16); } } },
  otter_crunch: { d: 1.5, v: 3, ref: 5, g: .5, s(c, o) { let t = .03; for (let b = 0; b < 5; b++) { for (let i = 0; i < 7; i++) { const q = t + random() * .09; hiss(c, o, { f: R(900, 4200), q: 5, a: hit(q, R(.4, 1), .016) }); } hiss(c, o, { type: 'lowpass', f: 700, a: hit(t, .5, .07) }); t += R(.2, .3); } } },
  gonolek: { d: 2.1, v: 3, ref: 11, g: .6, r: .5, s(c, o, k) { // yong-yong-yong, and the mate's dry answer
    let t = .02; const n = 2 + (k > 0); for (let i = 0; i < n; i++) { const F = [[t, 1240], [t + .05, 1010], [t + .13, 905], [t + .23, 960]], a = [[t, 0], [t + .02, .85], [t + .15, .8], [t + .25, 0]]; tone(c, o, { f: F, a }); tone(c, o, { f: F.map(([t, v]) => [t, v * 2.0]), a: a.map(([t, v]) => [t, v * .12]) }); tone(c, o, { f: F.map(([t, v]) => [t, v * 3.0]), a: a.map(([t, v]) => [t, v * .04]) }); t += .31; }
    t += .03; for (let i = 0; i < 2; i++) { hiss(c, o, { f: [[t, 3600], [t + .16, 2700]], q: 2.6, a: [[t, 0], [t + .01, .75], [t + .13, .5], [t + .17, 0]], rough: [74, .95] }); t += .24; } } },
  frog: { d: .55, v: 5, ref: 5, g: .35, r: .4, s(c, o, k) { const f = 2720 + k * 135; tone(c, o, { f: [[.005, f * .93], [.03, f], [.4, f * .995]], a: [[.005, 0], [.012, .8], [.05, .45], [.18, .1], [.45, 0]] }); tone(c, o, { f: f * 2.76, a: [[.005, 0], [.010, .14], [.07, 0]] }); tone(c, o, { f: f * 1.5, a: [[.005, 0], [.014, .06], [.12, 0]] }); } },
  sitatunga: { d: 2.0, v: 2, ref: 16, g: .8, r: .5, s(c, o, k) { let t = .02; for (let i = 0; i < 2 + k; i++) { voice(c, o, { f: [[t, 175], [t + .05, 262], [t + .24, 150]], a: [[t, 0], [t + .012, 1.1], [t + .12, .7], [t + .27, 0]], form: [[620, 3, 1], [1250, 4, .7], [2300, 4, .3], [330, 2, .5]], breath: .5, rough: [58, .5] }); t += R(.6, .78); } } },
  rustle: { d: 1.5, v: 4, ref: 6, g: .45, s(c, o) { hiss(c, o, { f: [[0, 2600], [.5, 4200], [1.3, 2400]], q: .7, a: [[0, 0], [.15, .5], [.5, .6], [.8, .25], [1.4, 0]], rough: [R(9, 15), .7] }); for (let i = 0; i < 26; i++) { const t = random() * 1.2; hiss(c, o, { f: R(2500, 7500), q: 3, a: hit(t, R(.1, .5), R(.012, .05)) }); } for (let i = 0; i < 4; i++) hiss(c, o, { f: R(500, 900), q: 6, a: hit(random(), .5, .03) }); } },
  shoebill: { d: 2.3, v: 3, ref: 18, g: 1.2, r: .55, s(c, o, k) { // hollow bill clatter, a slow machine gun
    let t = .02; const n = 21 + k * 3; for (let i = 0; i < n; i++) { const u = i / n, l = (i < 2 ? .6 : 1) * (1 - u * .35) * R(.8, 1), p = R(.96, 1.04); for (const [f, q, g, d] of [[610 * p, 9, 2.4, .05], [1130 * p, 11, 2.1, .038], [1960 * p, 10, 1.2, .024], [330 * p, 6, 1.4, .05]]) hiss(c, o, { f, q, a: hit(t, g * l, d, .0012) }); hiss(c, o, { type: 'highpass', f: 3000, a: hit(t, .35 * l, .007, .0008) }); tone(c, o, { f: [[t, 640 * p], [t + .03, 560 * p]], a: hit(t, .35 * l, .04) }); t += .074 + u * u * .05 + R(0, .008); } } },
  wings: { d: 1.9, v: 3, ref: 7, g: .5, s(c, o) { let t = .01; for (let i = 0; i < 7; i++) { const l = 1 - i * .1; hiss(c, o, { f: [[t, 380], [t + .06, 950], [t + .15, 420]], q: .8, a: [[t, 0], [t + .05, l], [t + .16, 0]] }); hiss(c, o, { type: 'highpass', f: 3000, a: [[t, 0], [t + .05, .12 * l], [t + .1, 0]] }); t += .2 + i * .012; } } },
  bump: { d: .9, v: 3, ref: 4, g: .9, s(c, o) { tone(c, o, { f: [[0, 118], [.2, 78]], a: hit(0, 1, .3) }); for (const [f, g, d] of [[212, 1.6, .16], [365, 1.3, .1], [690, .8, .05]]) hiss(c, o, { f: f * R(.94, 1.06), q: 12, a: hit(0, g, d) }); hiss(c, o, { type: 'lowpass', f: 1400, a: hit(0, .3, .04) }); let t = R(.2, .3); voice(c, o, { f: [[t, 190], [t + .3, 250]], a: [[t, 0], [t + .1, .12], [t + .34, 0]], form: [[700, 8, 1], [1300, 9, .6]], rough: [41, 1], breath: 0 }); } },
  // ---- not animals on the list: the rest of the swamp ----
  dove: { d: 2.7, v: 2, ref: 14, g: .5, r: .7, s(c, o, k) { for (const [t, d, f] of [[.02, .3, 395], [.45, .32, 400], [.95, .13, 412], [1.13, .13, 408], [1.36, .15, 402], [1.56, .3, 385]]) { const p = k ? .93 : 1; tone(c, o, { f: [[t, f * .93 * p], [t + d * .3, f * p], [t + d, f * .95 * p]], a: [[t, 0], [t + d * .3, .7], [t + d * .7, .6], [t + d, 0]], rough: [23, .25] }); tone(c, o, { f: f * 2 * p, a: [[t, 0], [t + d * .4, .05], [t + d, 0]] }); } } },
  weaver: { d: 2.4, v: 3, ref: 9, g: .3, r: .4, s(c, o) { let t = .02; while (t < 2.1) { const f = R(2600, 5200), d = R(.03, .08); if (random() < .3) { for (let i = 0; i < 6; i++) { voice(c, o, { f: f * .3, a: hit(t, .5, .03), form: [[3300, 4, 1], [4700, 5, .7]] }); t += .034; } } else tone(c, o, { f: [[t, f], [t + d, f * R(.65, 1.4)]], a: hit(t, R(.3, .7), d + .02), vib: [90, 200] }); t += d + R(.02, .12); } } },
  toad: { d: .8, v: 3, ref: 7, g: .4, r: .4, s(c, o, k) { const p = 1 - k * .12; voice(c, o, { f: [[.02, 210 * p], [.35, 240 * p]], a: [[.02, 0], [.07, .8], [.3, .7], [.42, 0]], form: [[520 * p, 4, 1], [1150 * p, 5, .7]], rough: [52, .9], breath: .05 }); } },
  lap: { d: 1.1, v: 6, ref: 3, g: .3, s(c, o) { hiss(c, o, { type: 'lowpass', f: [[0, 300], [.2, 900], [.8, 300]], a: [[0, 0], [.16, .5], [.35, .25], [.9, 0]] }); for (let i = 0; i < 4; i++) { const t = R(.05, .6), f = R(240, 620); tone(c, o, { f: [[t, f], [t + .09, f * 1.5]], a: hit(t, R(.1, .35), .12, .015) }); } } },
  buzz: { d: 3.2, v: 4, ref: 3, g: .1, r: .1, s(c, o, k) { const f = [148, 205, 262, 118][k]; tone(c, o, { type: 'sawtooth', f: [[0, f * 1.04], [1.5, f * 1.06], [1.9, f * .95], [3.1, f * .92]], a: [[0, 0], [1.0, .12], [1.6, .9], [2.1, .2], [3.1, 0]], vib: [R(5, 9), f * .02], rough: [R(24, 40), .3] }); } }, // something small goes by
  creak: { d: 1.4, v: 5, ref: 3, g: .16, r: .3, s(c, o) { let t = .02; const f = R(420, 760), n = 7 + (random() * 9 | 0); for (let i = 0; i < n; i++) { hiss(c, o, { f: f * (1 + i * .02), q: 16, a: hit(t, sin(PI * (i + .5) / n), .035) }); t += R(.03, .085); } } }, // stems leaning on each other
  drip: { d: .3, v: 6, ref: 3, g: .3, s(c, o) { const f = R(1000, 2200); drip(c, o, .005, f, .7); drip(c, o, .02, f * .6, .3); } },
  // ---- the paddle and the camera ----
  stroke: { d: 1.5, v: 5, ref: 3, g: .5, s(c, o) { tone(c, o, { f: [[0, 230], [.1, 420]], a: hit(.0, .45, .15, .012) }); hiss(c, o, { type: 'lowpass', f: [[0, 1500], [.2, 650], [.8, 350]], a: [[0, 0], [.03, .55], [.25, .32], [.6, .22], [.95, 0]], rough: [R(6, 9), .4] }); for (let i = 0; i < 7; i++) drip(c, o, R(.05, .75), R(260, 700), R(.05, .2)); for (let i = 0; i < 6; i++) drip(c, o, .8 + i * .1 * R(.7, 1.3), R(900, 2100), .16 - i * .02); } },
  stroke_hard: { d: 1.4, v: 4, ref: 5, g: .8, s(c, o) { tone(c, o, { f: [[0, 170], [.13, 75]], a: hit(0, .8, .2) }); hiss(c, o, { type: 'lowpass', f: [[0, 4800], [.2, 1600], [.8, 400]], a: [[0, 0], [.012, 1], [.2, .5], [.55, .28], [.9, 0]] }); hiss(c, o, { type: 'highpass', f: 3000, a: [[0, 0], [.04, .3], [.4, 0]] }); for (let i = 0; i < 18; i++) drip(c, o, R(.08, 1.15), R(350, 1700), R(.08, .25)); } },
  shutter: { d: .42, v: 2, ref: 1, g: .55, s(c, o) { // mirror up, first curtain, second curtain, mirror down, a breath of film advance
    const clack = (t, g, f) => { hiss(c, o, { type: 'highpass', f: 2400, a: hit(t, g, .011, .0006) }); hiss(c, o, { f, q: 5, a: hit(t, g * 1.4, .022, .0008) }); tone(c, o, { f: [[t, 210], [t + .025, 120]], a: hit(t, g * .55, .035, .001) }); };
    clack(.004, .7, 1900); clack(.030, .4, 3300); clack(.088, 1, 2500); clack(.104, .45, 1500); for (let i = 0; i < 9; i++) hiss(c, o, { f: 3900 + i * 90, q: 7, a: hit(.15 + i * .0165, .16 * (1 - i * .05), .008, .0008) }); clack(.305, .16, 2100); } },
  raise: { d: .5, v: 2, ref: 1, g: .22, s(c, o) { hiss(c, o, { f: [[0, 900], [.2, 1900], [.35, 1100]], q: .7, a: [[0, 0], [.09, .5], [.3, 0]], rough: [30, .6] }); hiss(c, o, { f: 2600, q: 4, a: hit(.3, .8, .02) }); tone(c, o, { f: 320, a: hit(.3, .15, .04) }); } },
  lower: { d: .5, v: 2, ref: 1, g: .18, s(c, o) { hiss(c, o, { f: [[0, 1700], [.3, 700]], q: .7, a: [[0, 0], [.06, .5], [.34, 0]], rough: [26, .6] }); tone(c, o, { f: [[.3, 160], [.36, 110]], a: hit(.3, .5, .08) }); } },
  page: { d: .7, v: 3, ref: 1, g: .3, s(c, o) { hiss(c, o, { f: [[0, 1800], [.22, 4600], [.42, 2600]], q: .8, a: [[0, 0], [.10, .5], [.24, .7], [.45, 0]], rough: [47, .7] }); hiss(c, o, { type: 'lowpass', f: 900, a: hit(.4, .5, .08) }); for (let i = 0; i < 6; i++) hiss(c, o, { f: R(3000, 6000), q: 4, a: hit(R(.05, .4), .5, .012) }); } },
  tick: { d: 2.4, v: 1, ref: 1, g: .2, r: .5, s(c, o) { kalimba(c, o, .01, N.D5, .5); } },
  better: { d: 3, v: 1, ref: 1, g: .4, r: .6, s(c, o) { kalimba(c, o, .01, N.C5, .45); kalimba(c, o, .16, N.F5, .5); kalimba(c, o, .16, N.A4, .22); } },
  new: { d: 4, v: 1, ref: 1, g: .55, r: .7, s(c, o) { [[0, 'F4', .4], [0, 'F3', .35], [.17, 'A4', .42], [.34, 'C5', .45], [.60, 'F5', .5], [.60, 'A4', .25], [.62, 'C4', .25]].forEach(([t, n, g]) => kalimba(c, o, t + .01, N[n], g)); } },
};
// How animals sit in the landscape. near: metres within which the call is clear; past that it sinks into the swamp quickly.
// gap: seconds before the same species is heard again, [close by, far off]. Sounds without a gap are movements, never held back.
const FIELD = {
  jacana: { near: 5, gap: [9, 45] }, crane: { near: 8, gap: [10, 70] }, crane_dance: { near: 7, gap: [6, 45] }, hippo: { near: 7.5, gap: [8, 80] }, hippo_blow: { near: 5, gap: [5, 35] }, eagle: { near: 9, gap: [12, 80] },
  colobus: { near: 12, gap: [18, 90] }, croc_hiss: { near: 5, gap: [8, 40] }, kingfisher: { near: 5, gap: [5, 40] }, otter: { near: 6, gap: [4, 35] }, otter_crunch: { near: 3.5, gap: [.4, 9] }, gonolek: { near: 6, gap: [10, 60] },
  frog: { near: 3.5, gap: [1.2, 18] }, sitatunga: { near: 9, gap: [2, 25] }, shoebill: { near: 9, gap: [3, 60] },
  dove: { near: 8 }, weaver: { near: 5 }, toad: { near: 4 }, splash: { near: 4.5 }, wings: { near: 4 }, plop: { near: 3.5 }, rustle: { near: 4 }, colobus_leap: { near: 7 },
};
const FALL = 1.7, SOFT = .68, EXTRA = 2; // how fast an animal fades with distance; how loud it is at all; extra takes drawn of every call, so that repeats differ
const ALIAS = { croc: 'croc_hiss', flap: 'wings', splash_small: 'plop', gonolek_song: 'gonolek', clatter: 'shoebill', leap: 'colobus_leap', crunch: 'otter_crunch', blow: 'hippo_blow', hiss: 'croc_hiss', bark: 'sitatunga' };

// ---- the finale: about twenty seconds for two thumbs, twelve quavers to the bar ----
const SONG = [ // each bar: left thumb, right thumb. '.' rests
  ['F3 . . C4 . . A3 . . C4 . .', '. . A4 . . C5 . A4 . F4 . .'], ['F3 . . C4 . . A3 . . C4 . .', '. . A4 . C5 . D5 . C5 . A4 .'],
  ['D3 . . A3 . . F3 . . A3 . .', '. . F4 . . A4 . G4 . F4 . .'], ['C3 . . G3 . . C4 . . G3 . .', '. . G4 . A4 . C5 . A4 . G4 .'],
  ['F3 . . C4 . . A3 . . C4 . .', 'F5 . . C5 . A4 . C5 . D5 . .'], ['D3 . . A3 . . F3 . . A3 . .', 'F5 . . D5 . A4 . F4 . A4 . .'],
  ['C3 . . G3 . . C4 . . G3 . .', 'G4 . A4 . C5 . D5 . C5 . G4 .'], ['F3 . . C4 . . A3 . C4 . . .', 'A4 . . F4 . . . . . . . .'],
];
function playSong(c, out, t0) { const q = .19; SONG.forEach((bar, b) => bar.forEach((line, hand) => line.split(' ').forEach((n, i) => { if (n !== '.') { const slow = b === 7 ? i * i * .004 : 0; kalimba(c, out, t0 + (b * 12 + i) * q + slow + R(0, .012), N[n], (hand ? .34 : .26) * (i % 3 ? .85 : 1)); } }))); const e = t0 + 8 * 12 * q; [['F3', 0], ['C4', .07], ['F4', .14], ['A4', .21], ['F5', .30]].forEach(([n, d]) => kalimba(c, out, e + d, N[n], .3)); return e + 3; }

// draw a call into a mono buffer, peak-normalised
export async function renderCall(name, k = 0) {
  const s = CALLS[name], c = new OfflineAudioContext(1, Math.ceil(s.d * SR), SR); s.s(c, c.destination, k % s.v); const b = await c.startRendering(), d = b.getChannelData(0); let p = 0; for (let i = 0; i < d.length; i++) p = max(p, abs(d[i]));
  const g = p > 0 ? .9 / p : 0, tail = min(d.length, 900); for (let i = 0; i < d.length; i++) d[i] *= g; for (let i = 0; i < tail; i++) d[d.length - 1 - i] *= i / tail; b.rawPeak = p; return b;
}

// ================= beds: seamless stereo loops =================
// drawn off the main thread; whatever rings past the end is folded back onto the beginning
async function loop(D, T, fn, SR = 44100) {
  const c = new OfflineAudioContext(2, (D + T) * SR | 0, SR), n = D * SR | 0, bag = []; let now = false;
  // hundreds of small sounds: build each one just before its moment, so that only the few that are sounding cost anything (where the browser can pause a drawing)
  if (c.suspend) c.later = (t, f) => !now && t > 1.1 && (bag[t - .1 | 0] ||= []).push(f) > 0;
  fn(c); now = true; bag.forEach((fs, i) => c.suspend(i).then(() => { for (const f of fs) f(); c.resume(); })); const b = await c.startRendering(), o = new AudioBuffer({ length: n, sampleRate: SR, numberOfChannels: 2 }); let p = 1e-6;
  for (let ch = 0; ch < 2; ch++) { const s = b.getChannelData(ch), d = o.getChannelData(ch); for (let i = 0; i < s.length; i++) d[i % n] += s[i]; for (let i = 0; i < n; i++) p = max(p, abs(d[i])); }
  for (let ch = 0; ch < 2; ch++) { const d = o.getChannelData(ch); for (let i = 0; i < n; i++) d[i] *= .8 / p; } return o;
}
const panned = (c, v) => { const p = c.createStereoPanner(); p.pan.value = v; p.connect(c.destination); return p; };
// a dozen crickets, each with its own pitch, rhythm and place; every rhythm divides the loop
const crickets = () => loop(6, .2, c => { for (let q = 0; q < 13; q++) { const trill = q > 9, o = c.createOscillator(), a = c.createGain(), g = R(.15, 1) ** 2; o.frequency.value = R(3700, 5300); o.connect(a); a.connect(panned(c, R(-1, 1))); a.gain.value = 0;
  const n = trill ? Math.round(R(38, 55)) * 6 : Math.round(R(1.2, 3.2) * 6), per = 6 / n, pulses = trill ? 1 : 2 + (random() * 4 | 0), off = trill ? 0 : random() * per * .5, len = trill ? per * .5 : .013;
  for (let e = 0; e < n; e++) for (let u = 0; u < pulses; u++) { const t = off + e * per + u * .021, l = g * (trill ? .35 * (.55 + .45 * sin(e / n * 12.566 + q)) : 1); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(l, t + len * .5); a.gain.linearRampToValueAtTime(0, t + len); } o.start(); } });
const cicadas = () => loop(7, 0, c => { for (let q = 0; q < 5; q++) { const o = c.createOscillator(), m = c.createOscillator(), am = c.createGain(), sw = c.createGain(), sweep = new Float32Array(128), n = 1 + (random() * 2 | 0), ph = random() * 6.28; for (let i = 0; i < 128; i++) sweep[i] = pow(.5 + .5 * sin(6.28319 * n * i / 127 + ph), 2.5);
  o.frequency.value = Math.round(R(4300, 6400)); m.frequency.value = Math.round(R(60, 110)); am.gain.value = .55; m.connect(gain(c, am.gain, .45)); m.connect(gain(c, o.frequency, m.frequency.value * 1.6)); o.connect(am); am.connect(sw); sw.gain.setValueCurveAtTime(sweep, 0, 7); sw.connect(panned(c, R(-.9, .9))); o.start(); m.start(); } });
// reed frogs by the hundred: small glass bells at every distance, in waves that rise and die away
const chorus = () => loop(21, 1.2, c => { for (let q = 0; q < 26; q++) { const f = R(2500, 3500), per = R(.6, 1.7), ph = random() * 6.283, w = 1 + (random() * 3 | 0), near = random() ** 3 * .6, lp = filt(c, panned(c, R(-1, 1)), 'lowpass', 2600 + near * 6000, .5);
  for (let t = random() * per; t < 20.9; t += per * R(.9, 1.15)) { const up = .5 + .5 * sin(t / 21 * 6.283 * w + ph); if (random() > up * 1.1) continue; const g = (.06 + near * .5) * R(.6, 1) * (.3 + .7 * up), o = t + R(0, .03); tone(c, lp, { f: [[o, f * .95], [o + .025, f]], a: [[o, 0], [o + .007, g], [o + .05, g * .5], [o + .3, 0]] }); } } });
// ---- the slow layers. Drawn at half rate: nothing in them needs more, and they are long, so that no ear finds the seam ----
const HALF = 22050, hold = (D, T) => [[0, 0], [T * .5, .71], [T, 1], [D, 1], [D + T * .5, .71], [D + T, 0]]; // fades that sum to a steady level where the loop closes
const swell = (c, out, D, T, n, lo, ph) => { const g = c.createGain(), k = 256, v = new Float32Array(k); for (let i = 0; i < k; i++) { const u = i / (k - 1) * (D + T) / D * 6.28319; v[i] = lo + (1 - lo) * clamp(.5 + .32 * sin(u * n + ph) + .24 * sin(u * (n + 2) + ph * 2.3)); } g.gain.setValueCurveAtTime(v, 0, D + T); g.connect(out); return g; };
const hallOf = c => { const v = c.createConvolver(); v.normalize = false; v.buffer = impulse(c.sampleRate); v.connect(c.destination); return v; };
// wind over a mile of papyrus: broad soft air, different in each ear, with the mop heads brushing each other
const reeds = () => loop(29, 2, c => { for (const side of [-1, -.35, .35, 1]) { const p = panned(c, side * .9), ph = random() * 6; hiss(c, swell(c, p, 29, 2, 2, .25, ph), { f: R(330, 520), q: .5, a: hold(29, 2).map(([t, v]) => [t, v * .5]) }); hiss(c, swell(c, p, 29, 2, 3, .08, ph + .4), { f: R(1900, 2900), q: .6, a: hold(29, 2).map(([t, v]) => [t, v * .10]) }); }
  for (let b = 0; b < 15; b++) { const t0 = R(0, 27), p = panned(c, R(-1, 1)), l = R(.05, .2); for (let i = 0; i < 16; i++) hiss(c, p, { f: R(1800, 6500), q: 2.5, a: hit(t0 + random() * 1.6, l * R(.3, 1), R(.02, .07), .006) }); } }, HALF);
// small water: licks along a bank, bubbles let go from the mud
const water = () => loop(23, 2, c => { for (const s of [-.8, .8]) hiss(c, swell(c, panned(c, s), 23, 2, 2, .4, random() * 6), { type: 'lowpass', f: 330, q: .3, a: hold(23, 2).map(([t, v]) => [t, v * .16]) });
  for (let i = 0; i < 34; i++) { const t = R(0, 22.6), p = panned(c, R(-1, 1)), l = R(.08, .5), d = R(.35, .9); hiss(c, p, { type: 'lowpass', f: [[t, 280], [t + d * .3, R(600, 1100)], [t + d, 260]], a: [[t, 0], [t + d * .3, l * .5], [t + d, 0]] }); for (let k = 0; k < 3; k++) { const q = t + random() * d, f = R(260, 680); tone(c, p, { f: [[q, f], [q + .08, f * 1.45]], a: hit(q, l * R(.1, .5), .11, .014) }); } }
  for (let i = 0; i < 5; i++) { let t = R(0, 21); const p = panned(c, R(-.9, .9)), f = R(380, 620); for (let k = 0; k < 6; k++) { drip(c, p, t, f * R(.85, 1.25), R(.04, .13)); t += R(.05, .16); } } }, HALF);
// birds nobody could name, a long way off: each has a phrase of its own, softened by the air and the echo of the reeds
const birds = () => loop(41, 2.1, c => { const hall = hallOf(c); for (let q = 0; q < 11; q++) { const far = R(.12, .6), p = panned(c, R(-1, 1)), lp = filt(c, gain(c, p, far * .4), 'lowpass', 1500 + far * 2600, .4); lp.connect(gain(c, hall, far * .55)); const base = R(1100, 3300), notes = Array.from({ length: 2 + (random() * 4 | 0) }, () => [base * pick([.75, .84, 1, 1, 1.12, 1.26]), R(.08, .26), R(.85, 1.2), R(.03, .14)]), vib = [R(8, 30), base * R(.004, .03)];
  let t = R(0, 13); while (t < 37) { let u = t; for (const [f, d, bend, rest] of notes) { tone(c, lp, { f: [[u, f], [u + d, f * bend]], a: [[u, 0], [u + d * .25, .5], [u + d * .7, .4], [u + d, 0]], vib }); u += d + rest; } t = u + R(5, 15); } }
  for (let q = 0; q < 4; q++) { let t = R(0, 34); const f = R(330, 440), g = gain(c, hall, .16); for (let k = 0; k < 6; k++) { tone(c, g, { f: [[t, f * .95], [t + .08, f], [t + .26, f * .95]], a: [[t, 0], [t + .1, .6], [t + .28, 0]] }); t += R(.38, .46); } } }, HALF);
// the drowsy hum of midday: bees somewhere in the water lilies, grasshoppers scraping in the sedge
const noon = () => loop(17, 1, c => { for (let q = 0; q < 4; q++) { const f = R(170, 250); tone(c, filt(c, swell(c, panned(c, R(-1, 1)), 17, 1, 1 + q % 3, 0, q * 1.7), 'lowpass', 760, .5), { type: 'sawtooth', f, a: hold(17, 1).map(([t, v]) => [t, v * .16]), vib: [R(3, 6), f * .018] }); }
  for (let q = 0; q < 6; q++) { const p = panned(c, R(-1, 1)), f = R(5200, 8800), g = R(.05, .22); let t = R(0, 5); while (t < 16) { const n = 5 + (random() * 14 | 0); for (let k = 0; k < n && t < 16.8; k++) { hiss(c, p, { f, q: 5, a: hit(t, g * (.4 + .6 * k / n), .03, .008) }); t += .058; } t += R(1.8, 6); } } }, HALF);
// the deep of the night: toads and bigger things beyond the papyrus, run together into one low murmur
const deep = () => loop(33, 2.1, c => { const hall = hallOf(c), lp = filt(c, hall, 'lowpass', 620, .4), dry = filt(c, c.destination, 'lowpass', 420, .4); for (let q = 0; q < 9; q++) { const p = R(95, 215), g = R(.15, .55), o = c.createGain(); o.connect(gain(c, lp, g)); o.connect(gain(c, dry, g * .18)); let t = R(0, 6); while (t < 31) { const n = 1 + (random() * 5 | 0); for (let k = 0; k < n; k++) { tone(c, o, { type: 'sawtooth', f: [[t, p * .92], [t + .22, p]], a: [[t, 0], [t + .07, .5], [t + .2, .4], [t + .3, 0]], rough: [R(28, 46), .8] }); t += R(.36, .6); } t += R(2, 8); } }
  for (const s of [-.9, .9]) hiss(c, swell(c, panned(c, s), 33, 2.1, 1, .4, s * 2), { type: 'lowpass', f: 190, q: .3, a: hold(33, 2.1).map(([t, v]) => [t, v * .35]) }); }, HALF);
const BEDS = { crickets, cicadas, chorus, reeds, water, birds, noon, deep };
function impulse(SR = 44100) { // open water ringed by reeds: soft, wide, no early slap
  const n = SR * 2 | 0, b = new AudioBuffer({ length: n, sampleRate: SR, numberOfChannels: 2 }); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0, e = 0; for (let i = 0; i < n; i++) { const t = i / SR, a = .55 * exp(-t * 2.4) + .05; lp += ((random() * 2 - 1) - lp) * a; const v = lp * exp(-t * 2.5) * min(1, t * 60) * (1 - t / 2); d[i] = v; e += v * v; } const g = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= g; } return b;
}

// ================= the engine =================
export function engine(ctx, bank, HR = true) {
  const node = (g, to) => { const n = ctx.createGain(); n.gain.value = g; n.connect(to); return n; };
  // master: gentle limiter, then a soft ceiling that cannot be passed
  const ceil = ctx.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; cv[i] = abs(x) < .7 ? x : Math.sign(x) * (.7 + .27 * Math.tanh((abs(x) - .7) / .27)); } ceil.curve = cv; ceil.connect(ctx.destination);
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = .003; lim.release.value = .18; lim.connect(ceil);
  const master = node(.72, lim), sfx = node(1, master), bed = node(.78, master), music = node(.32, master), verb = ctx.createConvolver(); verb.normalize = false; const room = () => { verb.buffer = bank.ir.sampleRate === ctx.sampleRate ? bank.ir : impulse(ctx.sampleRate); }; ctx.startRendering ? room() : setTimeout(room, 700); /* a convolver takes only its own rate; preparing it costs a few ms, so not in the same frame as the rest */ const wet = node(.55, verb); verb.connect(master);
  const musicWet = node(.5, wet); music.connect(musicWet);
  const L = ctx.listener, live = new Set(), last = {}, took = {}, at = { x: 0, y: 1, z: 0 };

  function shot(name, pos, vol = 1, { pan = 0, to = pan, rate = 1, send, when = 0, hrtf = true } = {}) {
    const s = CALLS[name], F = FIELD[name], ref = F?.near ?? s?.ref, roll = F ? FALL : ROLL, bufs = bank[name]; if (!s || !bufs?.length || !(vol > .004) || live.size > 40 || (pos && !isFinite(pos.x + pos.y + pos.z))) return null; const t = max(ctx.currentTime, when); if (t - (last[name] ?? -9) < .045) return null; last[name] = t; vol = min(vol, 1.5); // the same call twice at once would only add up to a spike
    const src = ctx.createBufferSource(); let b = pick(bufs); if (b === took[name] && bufs.length > 1) b = bufs[(bufs.indexOf(b) + 1) % bufs.length]; /* never the same take twice running */ src.buffer = took[name] = b; src.playbackRate.value = rate * (F ? R(.94, 1.06) : R(.975, 1.025));
    const g = ctx.createGain(); src.connect(g); let out = g, dist = 0; const nodes = [src, g];
    if (pos) { dist = Math.hypot(pos.x - at.x, pos.y - at.y, pos.z - at.z); if (dist > ref * 45) return null;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = F ? clamp(17000 * exp(-max(0, dist - ref) / (ref * 2.6)), 1500, 17000) : clamp(19000 * exp(-dist / 95), 1300, 19000); lp.Q.value = .3; const p = ctx.createPanner(); p.panningModel = HR && hrtf && dist < 60 ? 'HRTF' : 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = roll; p.maxDistance = 1e4; // air takes the treble first
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z); g.connect(lp); lp.connect(p); p.connect(sfx); out = lp; nodes.push(lp, p); }
    else if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; if (to !== pan) { p.pan.setValueAtTime(pan, t); p.pan.linearRampToValueAtTime(to, t + src.buffer.duration); } g.connect(p); p.connect(sfx); nodes.push(p); } else g.connect(sfx);
    g.gain.value = s.g * vol * (F ? SOFT : 1); const near = ref / (ref + roll * max(0, dist - ref)), k = (send ?? s.r ?? .18) * (pos ? near + (1 - near) * .35 * near ** .4 : 1); const w = node(k * .8, wet); out.connect(w); nodes.push(w); // far things are mostly echo
    live.add(src); src.onended = () => { live.delete(src); nodes.forEach(n => n.disconnect()); }; src.start(t); return src;
  }

  // beds
  // a layer still being drawn joins in when it is ready
  const bedLoop = (buf, chain) => { const g = node(0, chain || bed), s = ctx.createBufferSource(), name = typeof buf === 'string' ? buf : null; s.loop = true; s.connect(g); const go = b => { s.buffer = b; s.start(0, random() * b.duration); }; if (!name) go(buf); let on = !name; return { s, g, wake() { if (!on && bank[name]) { on = true; g.gain.cancelScheduledValues(0); g.gain.value = 0; go(bank[name]); } }, set(v, k = .8) { g.gain.setTargetAtTime(v, ctx.currentTime, k); } }; };
  const lowReeds = filt(ctx, bed, 'bandpass', 520, .5), highReeds = filt(ctx, bed, 'highpass', 3300, .4), hull = filt(ctx, bed, 'lowpass', 620, .6), hullHi = filt(ctx, bed, 'bandpass', 1500, .7);
  const W = { low: bedLoop(noise(), lowReeds), high: bedLoop(noise(), highReeds), hull: bedLoop(noise(), hull), hullHi: bedLoop(noise(), hullHi), cr: bedLoop('crickets'), ci: bedLoop('cicadas'), fr: bedLoop('chorus'), reeds: bedLoop('reeds'), water: bedLoop('water'), birds: bedLoop('birds'), noon: bedLoop('noon'), deep: bedLoop('deep') }; W.high.s.playbackRate.value = .83; W.hull.s.playbackRate.value = .7;

  // music: now and then a few notes, as if the guide had a kalimba in his lap
  const SC = ['F3', 'A3', 'C4', 'D4', 'F4', 'G4', 'A4', 'C5', 'D5', 'F5'].map(n => N[n]); let nextMusic = ctx.currentTime + 14, songUntil = 0;
  function pad(t, len) { for (const f of pick([[N.F2, N.C3, N.A3], [N.D3, N.A3, N.F3], [N.F2, N.C3, N.G3]])) for (const d of [-1, 1]) { const g = ctx.createGain(), lp = filt(ctx, g, 'lowpass', 520, .3), o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f * (1 + d * .0022); curve(g.gain, [[t, 0], [t + len * .4, .055], [t + len * .6, .05], [t + len, 0]]); g.connect(music); o.connect(lp); o.start(t); o.stop(t + len + .1); o.onended = () => g.disconnect(); } }
  function phrase(t) { const q = R(.27, .36); let i = 4 + (random() * 4 | 0), n = 6 + (random() * 6 | 0), at = t + 2; pad(t, 16); for (let k = 0; k < n; k++) { kalimba(ctx, music, at, SC[i], R(.22, .36) * (k === n - 1 ? 1.1 : 1)); if (random() < .3 && i > 3) kalimba(ctx, music, at + .012, SC[i - 3], .16); i = clamp(i + pick([-2, -1, -1, 1, 1, 2]), 1, 9); at += q * pick([1, 1, 2, 2, 3]); } kalimba(ctx, music, at + q, N.F4, .24); kalimba(ctx, music, at + q + .02, N.F3, .2); }

  // Who may call now? One voice at a time: close by an animal answers freely, far off the swamp leaves long silences between calls.
  const wait = {}; let hushT = 0;
  function may(name, pos) { const F = FIELD[name]; if (!F?.gap || !pos) return true; const now = ctx.currentTime, d = Math.hypot(pos.x - at.x, pos.y - at.y, pos.z - at.z), close = 1 - smooth(F.near * 1.2, F.near * 4, d);
    if (now < (wait[name] ?? 0) * (close > .5 ? 0 : 1) || now < (wait[name + '+'] ?? 0) || (close < .6 && now < hushT)) return false;
    wait[name] = now + (F.gap[0] + (F.gap[1] - F.gap[0]) * (1 - close)) * R(.75, 1.4); wait[name + '+'] = now + F.gap[0] * R(.8, 1.2); hushT = now + R(5, 12); return true; }

  let lapT = 1, birdT = 9, dripT = 5, toadT = 6, smallT = 7, gustT = 0, gust = .5, acc = 0; const pv = { x: 0, y: 0, z: 0 };
  const dawnOf = h => 1 - smooth(8.5, 11, h);
  function far(name, a, b, vol, h) { const an = random() * 6.283, d = R(a, b); pv.x = at.x + cos(an) * d; pv.y = h; pv.z = at.z + sin(an) * d; shot(name, pv, vol, { hrtf: false, rate: R(.94, 1.06) }); }
  return {
    master, live, shot,
    play(name, pos, vol = 1) { const n = CALLS[name] ? name : ALIAS[name]; if (n && may(n, pos)) shot(n, pos, vol, {}); },
    paddle(s, side) { shot(s > .8 ? 'stroke_hard' : 'stroke', null, s > .8 ? .55 : .35 + s * .6, { pan: (side || 0) * .5, rate: s < .3 ? 1.08 : 1 }); },
    ui(name) { if (name === 'finale') { songUntil = nextMusic = playSong(ctx, node(1.5, music), ctx.currentTime + .6) + 60; pad(ctx.currentTime + .3, 22); } else if (CALLS[name]) { shot(name, null, 1); if (name === 'new') nextMusic = max(nextMusic, ctx.currentTime + 25); } },
    update(dt, camera, env) {
      const e = camera.matrixWorld.elements, now = ctx.currentTime; at.x = e[12]; at.y = e[13]; at.z = e[14];
      if (L.positionX) { L.positionX.value = e[12]; L.positionY.value = e[13]; L.positionZ.value = e[14]; L.forwardX.value = -e[8]; L.forwardY.value = -e[9]; L.forwardZ.value = -e[10]; L.upX.value = e[4]; L.upY.value = e[5]; L.upZ.value = e[6]; } else { L.setPosition(e[12], e[13], e[14]); L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
      const h = env.hour, wind = env.wind?.z ?? .4, sp = env.player?.speed || 0;
      if ((gustT -= dt) < 0) { gustT = R(5, 14); gust = random() ** 1.4; } // the wind comes and goes, and everything it touches with it
      if ((acc += dt) > .2) { acc = 0; for (const n in W) W[n].wake(); const night = max(smooth(18.0, 19.5, h), 1 - smooth(5.9, 6.9, h)), day = smooth(7.5, 10.5, h) * (1 - smooth(16.5, 18.2, h)), dawn = smooth(5.7, 6.3, h) * (1 - smooth(8.5, 11, h)), dusk = smooth(16.2, 17.4, h) * (1 - smooth(18.3, 19.2, h));
        const bank = smooth(-11, -1.5, env.bank ?? -6), air = .35 + wind * .5 + gust * .5; // bank: 0 out on open water, 1 in against the reeds
        W.low.set(.03 + wind * wind * .10 + gust * .03, 3); W.high.set(.003 + wind * wind * .012, 3); W.reeds.set((.12 + bank * .07) * air, 3); W.water.set(.16 + bank * .08 + wind * .08, 2);
        W.hull.set(min(.34, pow(sp / 3.6, 1.4) * .34), .35); W.hullHi.set(min(.07, pow(sp / 3.6, 2) * .07), .35);
        W.birds.set(.09 * (1 - night) + dawn * .19 + dusk * .10, 4); W.noon.set(day * (.06 + bank * .06), 4); W.deep.set(night * .19, 4);
        W.cr.set(.008 + night * (.065 + bank * .03) + dusk * .022, 3); W.ci.set(day * .026 * (.35 + .65 * (.5 + .5 * sin(now * .05))), 3); W.fr.set(smooth(17.7, 19.4, h) * (.085 + bank * .05) + (1 - smooth(5.9, 6.5, h)) * .05, 3); }
      if ((lapT -= dt * (1 + sp * .7)) < 0) { lapT = R(1.1, 4); shot('lap', null, R(.2, .6) * (.6 + wind * .6), { pan: R(-.8, .8), rate: R(.75, 1.3) }); }
      if ((dripT -= dt) < 0) { dripT = R(5, 18); shot('drip', null, R(.1, .3), { pan: R(-.6, .6) }); }
      if ((smallT -= dt) < 0) { smallT = R(7, 20); const lit = 1 - max(smooth(18.2, 19, h), 1 - smooth(6, 7.5, h)), a = R(.4, 1), k = random(); // small things nearby
        if (k < .3 * lit) { const s = random() < .5 ? -1 : 1; shot('buzz', null, a * .7, { pan: -s, to: s, rate: R(.85, 1.2) }); } else if (k < .6) shot('creak', null, a * (.4 + gust * .6), { pan: R(-1, 1), rate: R(.8, 1.2) }); else far('plop', 9, 30, a * .8, 0); }
      if ((birdT -= dt) < 0) { const d = 1 - max(smooth(18.2, 19, h), 1 - smooth(5.9, 6.3, h)); birdT = R(26, 60) * (1.3 - dawnOf(h) * .5); if (random() < d) random() < .6 ? far('dove', 35, 90, R(.6, 1), 5) : far('weaver', 20, 50, R(.5, .9), 2.5); }
      if ((toadT -= dt) < 0) { const n = smooth(18.3, 19.6, h); toadT = R(9, 26); if (random() < n) far('toad', 14, 50, R(.5, 1), .1); }
      if (now > nextMusic) { nextMusic = now + R(55, 110); phrase(now + .1); }
    },
  };
}
export async function makeBank(b, only, extra = EXTRA) { // names in order of need; yields between jobs so that no frame is lost
  const ORDER = ['stroke', 'lap', 'shutter', 'raise', 'lower', 'splash', 'plop', 'rustle', 'bump', 'jacana', 'crane', ...Object.keys(CALLS)];
  for (const n of only || new Set(ORDER)) { const a = b[n] ||= []; for (let k = a.length, v = CALLS[n].v + (FIELD[n] ? extra : 0); k < v; k++) { try { a.push(await renderCall(n, k)); } catch { /* the sound is simply missing */ } } }
}

export function createAudio() {
  let ctx = null, eng = null, muted = false, starting = false;
  // drawing needs no permission to make noise, so it happens behind the loading screen; calls follow in order of need
  const bank = {}, ready = (async () => { bank.ir = impulse(48000); const draw = async n => { try { bank[n] = await BEDS[n](); } catch { /* one layer fewer */ } };
    await Promise.all([draw('crickets'), draw('cicadas')]); (async () => { await makeBank(bank, null, 0); for (const n of ['reeds', 'water', 'birds', 'chorus', 'deep', 'noon']) await draw(n); await makeBank(bank); })(); })(); ready.catch(() => {});
  const safe = f => (...a) => { if (eng && ctx.state === 'running') try { f(...a); } catch (e) { console.warn('audio', e.message); } };
  const fade = () => { if (eng) eng.master.gain.setTargetAtTime(muted ? 0 : .72, ctx.currentTime, .12); };
  document.addEventListener('visibilitychange', () => { if (!ctx) return; document.hidden ? ctx.suspend() : ctx.resume(); });
  for (const n of ['pointerdown', 'pointerup', 'keydown']) addEventListener(n, () => ctx && ctx.state !== 'running' && !document.hidden && ctx.resume(), true); // Safari says 'interrupted' after a phone call
  return {
    async start() {
      if (ctx) { ctx.resume(); return; } if (starting) return; starting = true;
      try {
        const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
        ctx = new A({ latencyHint: 'interactive' }); ctx.resume(); // the device's own rate: asking for another one blocks the page for 0.4 s
        await ready; const e = engine(ctx, bank); e.master.gain.value = 0; eng = e; fade();
      } catch (e) { console.warn('audio off:', e.message); }
    },
    setMuted(m) { muted = !!m; fade(); },
    play: safe((n, p, v) => muted || eng.play(n, p, v)), shutter: safe(() => muted || eng.shot('shutter', null, 1)), ui: safe(n => muted || eng.ui(n)), paddle: safe((s, d) => muted || eng.paddle(s, d)), update: safe((dt, cam, env) => eng.update(dt, cam, env)),
    get state() { return ctx?.state; },
  };
}
export const _beds = { ...BEDS, impulse }; // for tests
