// Sky: gradient, ray-marched cumulus and cirrus are baked into a panorama a strip at a time (two finished panoramas are cross-faded,
// so a whole volumetric sky costs a fraction of a millisecond per frame). The dome adds sun, moon and stars at full resolution.
import * as THREE from 'three';
import { U, NOISE_GLSL, quality } from '../shared.js';
import { FN, FOG, FOG_GLSL, LEAN } from './fog.js';
import { P } from './palette.js';
import { pass, draw, target, v } from './pass.js';

// panorama mapping: u = azimuth, v = sqrt(elevation), which spends the pixels near the horizon
export const PANO_GLSL = /* glsl */`
vec2 panoUv(vec3 d) { return vec2(atan(d.z, d.x) * .15915494 + .5, sqrt(clamp(asin(clamp(d.y, 0., 1.)) * .63661977, 0., 1.))); }
vec4 pano(sampler2D a, sampler2D b, float k, vec3 d) { vec2 p = panoUv(d); return mix(textureLod(a, p, 0.), textureLod(b, p, 0.), k); }
`;
const BAKE = /* glsl */`
uniform vec3 uZen, uMid, uLit, uShd, uSun, uGlowDir; uniform float uJ, uCover, uT, uNight; uniform vec4 uF[${FN}];
${NOISE_GLSL}${FOG_GLSL}
const float BASE = 1.25, TOP = 2.30;                                  // cloud layer, km
float shell(float y, float h) { float a = h / 6371.; return (2. * h + h * a) / (y + sqrt(y * y + 2. * a + a * a)); } // distance to height h on a round earth
float dens(vec3 p, float hi) {                                       // p.y 0..1 through the layer
  #ifdef NOISE_MAP
  const vec2 AT = vec2(247., 260.);
  #else
  const vec2 AT = vec2(63., 28.);
  #endif
  vec2 w = p.xz + AT + vec2(uT * .004, uT * .0014);                // the offset picks a good sky for the opening view north
  float cov = vn3(vec3(w * .19, 3.)) * .42 + vn3(vec3(w * .60, 9.)) * .42 + vn3(vec3(w * 1.5, 5.)) * .16;
  cov = smoothstep(1. - uCover - .13, 1. - uCover + .22, cov);
  if (cov < .01) return 0.;
  float hgt = smoothstep(0., .10, p.y) * (1. - smoothstep(.05 + .7 * cov * cov, .30 + .9 * cov, p.y)); // stronger cells tower higher
  if (hgt <= 0.) return 0.;
  vec3 q = vec3(w.x, p.y * (TOP - BASE), w.y) * 2.1; q += (vn3(q * .9 + 4.) - .5) * .5;
  #define BL(x) (1. - abs(2. * vn3(x) - 1.))                          // billows give the cauliflower
  float n = vn3(q) * .40 + BL(q * 1.9 + 5.) * .24 + BL(q * 4.1 + 2.) * .14;
  if (hi >= 0.) { n += BL(q * 8.6 + vec3(uT * .01)) * .085; n += hi > .02 ? mix(.045, BL(q * 17. + 1.) * .05 + vn3(q * 34.) * .03, hi) : .045; } else n += .075; // hi: fine detail, faded out where it would be smaller than a texel
  return clamp((n - (1. - cov * hgt * .575)) * 5., 0., 1.);
}
void main() {
  float az = (vUv.x - .5) * 6.2831853, el = vUv.y * vUv.y * 1.5707963; vec3 d = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el));
  vec3 flatD = normalize(vec3(d.x, .0, d.z)); float c = max(dot(d, uGlowDir), 0.), y = d.y;
  vec3 hz = hazeColor(normalize(vec3(d.x, uGlowDir.y * .6, d.z)), uF);
  vec3 col = mix(hz, uMid, 1. - exp(-y * 6.5)); col = mix(col, uZen, 1. - exp(-y * 1.7));
  float cg = max(dot(flatD, normalize(vec3(uGlowDir.x, 0., uGlowDir.z) + 1e-4)), 0.);
  col += uF[2].rgb * (exp(-y * 9.) * cg * cg * .14 + pow(c, 14.) * .16 + pow(c, 90.) * .30 + pow(c, 700.) * .6);
  float T = 1.;
  // cirrus
  { float t = shell(max(y, .0), 9.); vec2 p = d.xz * t * .055 + uT * .0004; p = mat2(.8, .6, -.6, .8) * p; vec2 q = p * vec2(.55, 2.6);
    float w = vn3(vec3(p * 1.3, 4.)), n = fbm3(vec3(q + w * 1.5, 1.7)) * .65 + fbm3(vec3(q * vec2(2.5, 3.2) + w * 3., 8.)) * .35;
    float a = smoothstep(.50, .86, n) * smoothstep(.35, .7, w) * .62 * exp(-t * .008);
    vec3 cc = mix(uLit * .95, uF[2].rgb * 1.25, pow(c, 5.) * .8); col = mix(col, cc, a); T *= 1. - a * .55; }
  // cumulus
  if (y > .003) {
    float t0 = shell(y, BASE), t1 = min(shell(y, TOP), t0 + 14.); const int N = STEPS; float dt = (t1 - t0) / float(N), tr = 1., first = -1.;
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec3 acc = vec3(0.); vec3 L = normalize(vec3(uSun.xyz.x, max(uSun.y, -.02), uSun.z));
    float g = dot(d, L), ph = .55 + .35 * g * g + 1.5 * pow(max(g, 0.), 6.) + 3.2 * pow(max(g, 0.), 60.);
    for (int i = 0; i < N; i++) {
      float t = t0 + (float(i) + fract(j + uJ) * .4) * dt; vec3 w = d * t; float hy = w.y + dot(w.xz, w.xz) / 12742.; vec3 p = vec3(w.x, (hy - BASE) / (TOP - BASE), w.z);
      float n = dens(p, 1. - smoothstep(4., 13., t)); if (n < .01) continue; if (first < 0.) first = t;
      float s = 0.; vec3 lp = vec3(L.x, L.y / (TOP - BASE), L.z);
      s += dens(p + lp * .10, -1.) * .10; s += dens(p + lp * .28, -1.) * .2; s += dens(p + lp * .62, -1.) * .4; s += dens(p + lp * 1.3, -1.) * .5;
      float lit = exp(-s * 5.) * .8 + exp(-s * 1.2) * .2, powder = 1. - .55 * exp(-n * 3.);
      vec3 e = uLit * lit * ph * powder + uShd * (.62 + .55 * clamp(p.y * 1.6, 0., 1.)) + uF[1].rgb * .10 * (1. - p.y);
      float a = 1. - exp(-n * dt * 7.); acc += tr * a * e; tr *= 1. - a; if (tr < .02) { tr = 0.; break; }
    }
    if (first > 0.) { float f = exp(-first * .020), o = 1. - tr; acc = mix(col * o, acc, f); col = col * tr + acc; T *= tr; } // distance haze
  }
  col = mix(hz, col, smoothstep(0., .055, y) * .75 + .25 * smoothstep(0., .16, y));
  gl_FragColor = vec4(max(col, 0.), T);
}`;

const DOME = /* glsl */`
uniform sampler2D uA, uB; uniform float uK, uNight, uPix, uMoonUp, uMask, uDisc; uniform vec3 uSunD, uSunC, uMoonD, uHaze; uniform vec4 uF[${FN}]; varying vec3 vD;
${PANO_GLSL}${NOISE_GLSL}${FOG_GLSL}
void main() {
  vec3 d = normalize(vD); vec4 s = pano(uA, uB, uK, d); vec3 col = s.rgb; float T = s.a;
  if (d.y < .0) col = mix(col, hazeColor(normalize(vec3(d.x, uF[0].y * .6, d.z)), uF), smoothstep(0., -.02, d.y));
  if (uDisc > .5) {
    float a = acos(clamp(dot(d, uSunD), -1., 1.)), r = .0105, e = max(uPix, .0006), k = 1. - smoothstep(r - e, r + e, a);   // a slightly generous sun
    col += uSunC * k * T * T * (.55 + .45 * sqrt(max(0., 1. - a * a / (r * r)))) * smoothstep(-.012, .004, d.y);
    if (uNight > .01) {
      vec3 g = d * 170., id = floor(g), f = fract(g) - .5; float h = h31(id + 3.1); vec3 o = vec3(h31(id + 1.7), h31(id + 5.3), h31(id + 9.1)) * .6 - .3;
      float ds = length((f - o) - d * dot(f - o, d)) / 170., sz = max(.0007, uPix * .75), st = smoothstep(sz * 1.6, 0., ds) * step(.925, h) * (.06 + 1.6 * pow(h31(id + 7.7), 14.)) * min(1., .0011 / sz * .9);
      float mw = vn3(d * 2.4 + 4.) * smoothstep(.45, 0., abs(dot(d, normalize(vec3(.6, .35, .72))))) ; mw *= .4 + .6 * fbm3(d * 9.);
      float tw = .75 + .25 * sin(uF[0].w * (2. + 3. * h) + h * 50.);
      col += (vec3(.85, .92, 1.1) * st * tw * 2.4 + vec3(.55, .62, .85) * mw * .035) * T * T * uNight * smoothstep(.02, .22, d.y);
      float ma = acos(clamp(dot(d, uMoonD), -1., 1.)), mr = .0175; vec3 mx = normalize(cross(vec3(0, 1, 0), uMoonD)), my = cross(uMoonD, mx); vec2 mp = vec2(dot(d, mx), dot(d, my)) / mr;
      if (ma < mr * 1.1) { float m = 1. - smoothstep(mr - e, mr + e, ma), z = sqrt(max(0., 1. - dot(mp, mp))); float sea = smoothstep(.42, .66, vn3(vec3(mp * 1.7, 2.)) * .7 + vn3(vec3(mp * 4., 5.)) * .3), cr = vn3(vec3(mp * 11., 1.));
        col = mix(col, vec3(1.5, 1.45, 1.32) * (.72 + .28 * z) * (1. - sea * .42) * (.88 + .2 * cr), m * T * uMoonUp); }
      col += vec3(.30, .38, .52) * (exp(-ma * 26.) * .55 + exp(-ma * 7.) * .16) * (.35 + .65 * T) * uMoonUp * uNight;
    }
  }
  gl_FragColor = vec4(col + (h31(vec3(gl_FragCoord.xy, 1.)) - .5) * .004 * (.3 + col), uMask);
}`;

const DOME_LITE = /* glsl */`
uniform sampler2D uA, uB; uniform float uK, uNight, uPix, uMoonUp, uMask, uDisc; uniform vec3 uSunD, uSunC, uMoonD; varying vec3 vD; varying vec2 vP;
${NOISE_GLSL}
void main() {
  vec4 s = mix(texture2D(uA, vP), texture2D(uB, vP), uK); vec3 col = s.rgb; float T = s.a;
  if (uDisc > .5) {
    vec3 d = normalize(vD), q = d - uSunD; float a = length(q), e = max(uPix, .0006);
    col += uSunC * (1. - smoothstep(.0105 - e, .0105 + e, a)) * T * T * smoothstep(-.012, .004, d.y);
    if (uNight > .01) {
      vec3 g = d * 170., id = floor(g), f = fract(g) - .5; float h = h31(id + 3.1);
      if (h > .925) { float r = h31(id + 7.7), r2 = r * r, r4 = r2 * r2, ds = length(f - d * dot(f, d)) / 170., sz = max(.0007, uPix * .75); col += vec3(1.2, 1.3, 1.55) * smoothstep(sz * 1.6, 0., ds) * (.06 + 1.6 * r4 * r4 * r4 * r2) * min(1., .001 / sz) * T * T * uNight * smoothstep(.02, .22, d.y); }
      float ma = length(d - uMoonD); col = mix(col, vec3(1.3, 1.25, 1.14), (1. - smoothstep(.0175 - e, .0175 + e, ma)) * T * uMoonUp);
      col += vec3(.30, .38, .52) * (exp(-ma * 26.) * .55 + exp(-ma * 7.) * .16) * (.35 + .65 * T) * uMoonUp * uNight;
    }
  }
  gl_FragColor = vec4(col, uMask);
}`;
// a dome whose corners carry the panorama coordinate, so no pixel needs an arc tangent; a skirt below the horizon keeps the haze colour
function domeGeometry(n = 48, m = 20) {
  const P = [], T = [], I = []; for (let j = -1; j <= m; j++) for (let i = 0; i <= n; i++) { const v = Math.max(0, j) / m, e = j < 0 ? -1.5 : v * v * Math.PI / 2, a = (i / n - .5) * Math.PI * 2; P.push(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); T.push(i / n, v); }
  for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g;
}

export function createSky({ renderer, level }) {
  const lite = quality.lite, [W, H] = lite ? [1024, 256] : [[2048, 384], [2560, 512], [3584, 576]][level], opt = { wrapS: THREE.RepeatWrapping };
  let A = target(W, H, opt), B = target(W, H, opt), C = target(W, H, opt);
  const bakeF = new Float32Array(FOG.length), bake = pass(BAKE, { uZen: v(new THREE.Color()), uMid: v(new THREE.Color()), uLit: v(new THREE.Color()), uShd: v(new THREE.Color()), uSun: v(new THREE.Vector3()), uGlowDir: v(new THREE.Vector3()), uCover: v(.45), uT: v(0), uJ: v(0), uNight: v(0), uF: v(bakeF), uNoise3: v(LEAN.noise) }, { defines: { STEPS: lite ? 20 : [40, 54, 66][level], ...(lite ? { STANDARD: 1, NOISE_MAP: 1 } : {}) } });
  const u = { uA: v(null), uB: v(null), uK: v(1), uNight: v(0), uPix: v(.001), uMoonUp: v(0), uMask: v(1), uDisc: v(1), uSunD: v(new THREE.Vector3()), uSunC: v(new THREE.Color()), uMoonD: v(P.moonDir), uHaze: v(P.hor), uF: v(FOG) };
  const dome = new THREE.Mesh(lite ? domeGeometry() : new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ uniforms: u, side: lite ? THREE.DoubleSide : THREE.BackSide, depthWrite: false, fragmentShader: lite ? DOME_LITE : DOME,
    vertexShader: lite ? 'varying vec3 vD; varying vec2 vP; void main(){ vD = position; vP = uv; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 0.); gl_Position = p.xyww; }' : 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 0.); gl_Position = p.xyww; }' }));
  dome.frustumCulled = false; dome.renderOrder = 900; dome.name = 'sky';         // after the opaque scene, so hidden sky costs nothing

  let done = 0, edge = 0, rolling = false, envDue = false, span = 60, bakedHour = -9, lastHour = -9, clock = 0, rate = 0;
  function begin(hour) {
    const b = bake.uniforms; b.uZen.value.copy(P.zen); b.uMid.value.copy(P.mid); b.uLit.value.copy(P.lit); b.uShd.value.copy(P.shd); b.uCover.value = P.cover; b.uNight.value = P.night;
    b.uSun.value.copy(P.moonUp > .8 ? P.moonDir : P.sunDir); b.uGlowDir.value.copy(P.glowDir); b.uT.value = clock * .5 + hour * 90; b.uJ.value = b.uJ.value ? 0 : .5; bakeF.set(FOG); bakedHour = hour; done = edge = 0; span = rate > .05 ? [64, 48, 40][level] : lite ? 600 : [400, 280, 230][level];
  }
  function strip(x0, x1) { C.scissorTest = true; C.scissor.set(x0, 0, x1 - x0, H); draw(renderer, bake, C); }
  function swap() { const a = A; A = B; B = C; C = a; u.uA.value = A.texture; u.uB.value = B.texture; }
  // environment: a small cube of the panorama over dark swamp, prefiltered by PMREM into one reused target
  const cube = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cubeCam = new THREE.CubeCamera(.1, 10, cube), envScene = new THREE.Scene();
  const envU = { uA: u.uA, uB: u.uB, uK: u.uK, uGround: v(new THREE.Color()), uSunG: v(new THREE.Vector3()), uGlow: v(P.glow) };
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({ uniforms: envU, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D uA, uB; uniform float uK; uniform vec3 uGround; varying vec3 vD; ${PANO_GLSL}
    void main(){ vec3 d = normalize(vD); vec3 s = min(pano(uA, uB, uK, normalize(vec3(d.x, abs(d.y) + .02, d.z))).rgb, vec3(1.6)); // reeds hide the lowest sky; below lies dark water
      vec3 low = mix(uGround, s * .30, .35); gl_FragColor = vec4(mix(low, s, smoothstep(-.02, .30, d.y)), 1.); }` })));
  const pm = new THREE.PMREMGenerator(renderer); let envT = null, envHour = -9, pmHour = -9;
  // the same light boiled down to six colours, one per direction, for the lean materials; read back once per bake, without waiting for it except at the start
  let six = null, sixes = null, first = true;
  function sixColours() {
    six ||= pass(`uniform samplerCube tC; void main(){ int i = int(gl_FragCoord.x); float s = (i & 1) == 0 ? 1. : -1.; vec3 n = i < 2 ? vec3(s, 0., 0.) : i < 4 ? vec3(0., s, 0.) : vec3(0., 0., s), c = vec3(0.); float w = 0.;
      for (int k = 0; k < 192; k++) { float y = 1. - (float(k) + .5) / 96., r = sqrt(1. - y * y), a = float(k) * 2.39996323; vec3 d = vec3(cos(a) * r, y, sin(a) * r); float q = max(0., dot(d, n)); c += textureLod(tC, d, 2.).rgb * q; w += q; }
      gl_FragColor = vec4(sqrt(clamp(c / w * .5, 0., 1.)), 1.); }`, { tC: v(cube.texture) }); sixes ||= target(6, 1, { type: THREE.UnsignedByteType });
    draw(renderer, six, sixes); const px = new Uint8Array(24), keep = () => { for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) FOG[24 + i * 4 + k] = 2 * (px[i * 4 + k] / 255) ** 2; };
    if (first) { first = false; renderer.readRenderTargetPixels(sixes, 0, 0, 6, 1, px); keep(); } else renderer.readRenderTargetPixelsAsync(sixes, 0, 0, 6, 1, px).then(keep, () => {}); renderer.setRenderTarget(null);
  }
  function environment(scene, hour) {
    envU.uGround.value.copy(P.sun).multiplyScalar(.035).multiply(new THREE.Color(.8, 1, .45)).add(new THREE.Color().copy(P.hor).multiplyScalar(.07)); envHour = hour;
    cubeCam.update(renderer, envScene); if (!lite || !envT || Math.abs(hour - pmHour) > .7) { pmHour = hour; envT = pm.fromCubemap(cube.texture, envT); scene.environment = envT.texture; } if (LEAN.on) sixColours();
  }
  return {
    dome, u, get ready() { return bakedHour > 0; },
    // idle: this frame already pays for the reflection, so the baking waits for the next one
    update(hour, dt, scene, camera, pxH, idle) {
      rate += ((lastHour < 0 ? 0 : Math.abs(hour - lastHour) / Math.max(dt, 1e-3)) - rate) * .2; const jump = Math.abs(hour - lastHour) > .08; lastHour = hour; clock += dt;
      u.uNight.value = P.night; u.uMoonUp.value = P.moonUp; u.uSunD.value.copy(P.sunDir); const sunUp = Math.max(0, Math.min(1, (P.sunDir.y + .03) / .04));
      u.uSunC.value.copy(P.sun).multiplyScalar(8 * sunUp).addScalar(1.5 * sunUp); u.uPix.value = camera.fov * Math.PI / 180 / pxH;
      if (jump && bakedHour - hour > 12) { begin(hour); span = 30; rolling = true; }                 // a new day: the title card hides the picture while the dawn sky is baked
      else if (jump) { rolling = false; begin(hour); strip(0, W); swap(); begin(hour); u.uK.value = 1; u.uA.value = B.texture; environment(scene, hour); return; }
      if (!rolling) u.uK.value = Math.min(1, (done + 1) / span); done++;
      if (idle) return; if (envDue) { envDue = false; environment(scene, hour); return; }
      const n = Math.min(W, Math.ceil(W * done / span)); if (n > edge) { strip(edge, n); edge = n; }
      if (edge >= W) { swap(); if (rolling) { rolling = false; u.uA.value = B.texture; u.uK.value = 1; envDue = true; } else u.uK.value = 0; begin(hour); envDue ||= Math.abs(hour - envHour) > .12; }
    },
    environment, setMask(m, disc) { u.uMask.value = m; u.uDisc.value = disc; },
    dispose() { for (const t of [A, B, C, cube]) t.dispose(); envT?.dispose(); pm.dispose(); envScene.children[0].geometry.dispose(); envScene.children[0].material.dispose(); dome.geometry.dispose(); dome.material.dispose(); bake.dispose(); six?.dispose(); sixes?.dispose(); },
  };
}
