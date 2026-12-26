// The water: one plane at y = 0. Planar reflection + refraction through tannin-dark water, moved by wind ripples, canoe wakes and rings.
import * as THREE from 'three';
import { U, quality } from '../shared.js';
import { shore, height } from '../layout.js';
import { FN, FOG, FOG_GLSL } from './fog.js';
import { P } from './palette.js';
import { pass, draw, target, v } from './pass.js';

// a tile of 48 periodic waves: slopes in rg, squared slope in b (gives the roughness that mipmapping would lose), soft noise in a
function waveTile(renderer, N) {
  const waves = []; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 48; i++) { const k = 2 + Math.pow(r(), 1.5) * 26, a = (r() + r() - 1) * 1.9 + .6; let x = Math.round(Math.cos(a) * k), y = Math.round(Math.sin(a) * k); if (!x && !y) x = 3; const l = Math.hypot(x, y); waves.push(new THREE.Vector4(x, y, r() * 6.283, .42 / Math.pow(l, .35))); }
  const m = pass(`uniform vec4 w[48]; float h(vec2 p){ return fract(sin(dot(mod(p, 8.), vec2(12.9898, 78.233))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
    void main(){ vec2 s = vec2(0.); for (int i = 0; i < 48; i++) { float p = dot(w[i].xy, vUv) * 6.2831853 + w[i].z; s += normalize(w[i].xy) * w[i].w * (cos(p) + .35 * cos(2. * p + 1.)); }
      s *= .30; gl_FragColor = vec4(s, dot(s, s), n(vUv * 8.) * .65 + n(vUv * 8. * 2.) * .35); }`, { w: v(waves) });
  const t = target(N, N, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: N > 256 ? 8 : 2 }); draw(renderer, m, t); m.dispose(); return t;
}
function shoreMap() { // distance to the bank, 0..1 = 0..12 m of open water
  const N = 512, d = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) d[j * N + i] = Math.max(0, Math.min(255, 32 - shore(i - 255.5, j - 255.5) / 12 * 223));
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const FRAG = /* glsl */`
uniform sampler2D tRefl, tScene, tDepth, tWave, tShore, uSim, uRing; uniform mat4 uReflVP; uniform vec4 uSimC, uRingC, uF[${FN}]; uniform vec2 uRes, uNF; uniform vec3 uSunL, uSunCol, uMurk, uWindV; uniform float uT, uReflPx, uFocal;
varying vec3 vW;
${FOG_GLSL}
float viewZ(float z) { return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
vec2 zRange(vec2 p) { vec2 o = .75 / uRes, q = vec2(o.x, -o.y); float a = texture2D(tDepth, p + o).r, b = texture2D(tDepth, p - o).r, c = texture2D(tDepth, p + q).r, d = texture2D(tDepth, p - q).r; return vec2(min(min(a, b), min(c, d)), max(max(a, b), max(c, d))); }
void main() {
  vec3 rel = vW - cameraPosition; float dist = length(rel); vec3 V = -rel / dist; vec2 p = vW.xz;
  float open = clamp((texture2D(tShore, p / 512. + .5).r * 255. - 32.) / 223. * 12., 0., 12.);

  // ---- waves ----
  vec2 wd = uWindV.xy; vec4 big = texture2D(tWave, p / 71. + wd * uT * .006), a = texture2D(tWave, p / 2.3 + wd * uT * .055 + .3), b = texture2D(tWave, mat2(.8, .6, -.6, .8) * p / 6.1 - vec2(wd.y, -wd.x) * uT * .021 + wd * uT * .03), sw = texture2D(tWave, p.yx / 19. + wd * uT * .017);
  float gust = smoothstep(.42, .72, big.a + (uWindV.z - .5) * .35), shelter = mix(.10, 1., smoothstep(2.5, 11., open));     // channels lie like glass, cat's paws cross the lagoons
  float amp = .008 + uWindV.z * shelter * (.012 + .085 * gust);
  vec2 s = (a.rg * .55 + b.rg * .7) * amp + sw.rg * (.006 + amp * .16);
  float var = max(0., (a.b - dot(a.rg, a.rg)) * .30 + (b.b - dot(b.rg, b.rg)) * .49) * amp * amp;                          // slope variance hidden below the pixel
  // ---- rings and wakes ----
  vec2 su = (p - uSimC.xy) / uSimC.z + .5, se = abs(su - .5);
  #ifdef SIM
  if (max(se.x, se.y) < .495) { float e = uSimC.w, i = .5 / (e * uSimC.z); s += vec2(texture2D(uSim, su + vec2(e, 0.)).r - texture2D(uSim, su - vec2(e, 0.)).r, texture2D(uSim, su + vec2(0., e)).r - texture2D(uSim, su - vec2(0., e)).r) * i * (1. - smoothstep(.42, .495, max(se.x, se.y))); }
  #endif
  vec2 ru = (p - uRingC.xy) / uRingC.z + .5, re = abs(ru - .5); if (max(re.x, re.y) < .5) s += texture2D(uRing, ru).rg;
  vec3 n = normalize(vec3(-s.x, 1., -s.y));

  // ---- what lies under the surface ----
  vec2 uv = gl_FragCoord.xy / uRes; float zw = 1. / gl_FragCoord.w, z0 = viewZ(texture2D(tDepth, uv).r), under = max(0., z0 - zw);
  vec3 vn = (viewMatrix * vec4(n.x, 0., n.z, 0.)).xyz; vec2 off = vn.xy * vec2(uRes.y / uRes.x, 1.) * min(under, 1.2) * uFocal * .30 / zw;
  vec2 uv2 = clamp(uv + off, vec2(.001), vec2(.999)); vec2 zr = zRange(uv2); if (viewZ(zr.x) < zw + .02) { uv2 = uv; zr = zRange(uv); } float z1 = viewZ(zr.y); // the picture is antialiased and depth is not: the deepest neighbour keeps silhouettes from glowing
  float ray = max(0., z1 - zw) * dist / zw, deep = ray * V.y, path = min(ray, deep * 1.5 + .12);                            // rays bend down into the water
  vec3 trans = exp(-path * vec3(1.05, 1.75, 3.3));                                                                       // tea-coloured
  vec3 body = texture2D(tScene, uv2).rgb * trans + uMurk * (1. - exp(-path * 1.1));

  // ---- reflection ----
  float cosV = max(dot(n, V), .02), fres = .02 + .98 * pow(clamp(1. - cosV, 0., 1.), 5.) / (1. + var * 90.);
  vec3 R = reflect(-V, n); R.y = abs(R.y) + .004; R = normalize(R);
  float hit = 9. + dist * .10; vec4 q = uReflVP * vec4(vW + R * hit, 1.); vec2 ruv = clamp(q.xy / q.w * .5 + .5, .002, .998);                 // assume the reflected thing stands ~9 m behind the surface
  float rough = sqrt(var) + amp * .10, blur = clamp(rough * 2.4 * uReflPx, 0., 14.);
  vec4 refl;
  #ifdef TALL                                                                                                           // rough water smears reflections vertically
    float lod = log2(1. + blur * .5), dy = blur * uFocal / uReflPx * .55; refl = textureLod(tRefl, ruv, lod) * .4 + textureLod(tRefl, ruv + vec2(0., dy), lod) * .3 + textureLod(tRefl, ruv - vec2(0., dy), lod) * .3;
  #else
    refl = texture2D(tRefl, ruv);
  #endif
  vec3 mir = refl.rgb; float seen = 1. - refl.a;
  // sun or moon on the water: tight lobe, widened by hidden slopes; reeds in the reflection block it
  float al = .00022 + var * 1.6 + amp * amp * .05; vec3 h = normalize(uSunL + V); float t2 = (1. - dot(h, n) * dot(h, n)) / max(1e-4, dot(h, n) * dot(h, n));
  float spec = exp(-t2 / al) / (al * 3.14159) * .25; float fs = .02 + .98 * pow(clamp(1. - dot(h, V), 0., 1.), 5.);
  vec3 sun = uSunCol * min(spec * fs, 9.) * seen * smoothstep(0., .02, uSunL.y);

  float edge = smoothstep(0., .10, deep);                                                                              // the film thins out at the bank
  vec3 col = mix(body, mir, fres * mix(.35, 1., edge)) + sun * edge;
  vec4 fg = atmosphere(cameraPosition, rel, uF);
  gl_FragColor = vec4(mix(col, fg.rgb, fg.a), 1.);
}`;

// The lite surface: blended over what is already drawn instead of reading a copy of it, so a tile-based chip never has to write the picture out half-way.
// How deep the water is comes from a map of the bed; the mist is worked out per corner of a ring mesh.
const VERT_LITE = /* glsl */`uniform vec4 uF[${FN}]; varying vec3 vW; varying vec4 vFog; ${FOG_GLSL}
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vFog = atmosphere(cameraPosition, w.xyz - cameraPosition, uF); gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG_LITE = /* glsl */`
uniform sampler2D tRefl, tWave, tShore, uRing; uniform mat4 uReflVP; uniform vec4 uRingC; uniform vec3 uSunL, uSunCol, uMurk, uWindV; uniform float uT;
varying vec3 vW; varying vec4 vFog;
void main() {
  vec3 rel = vW - cameraPosition; float dist = length(rel); vec3 V = -rel / dist; vec2 p = vW.xz, wd = uWindV.xy;
  vec2 bank = texture2D(tShore, p / 512. + .5).rg; float open = clamp((bank.r * 255. - 32.) / 223. * 12., 0., 12.), deep = bank.g * 2.;
  float gust = smoothstep(.42, .72, texture2D(tWave, p / 71. + wd * uT * .006).a + (uWindV.z - .5) * .35);
  vec3 a = texture2D(tWave, p / 2.3 + wd * uT * .055 + .3).rgb, b = texture2D(tWave, mat2(.8, .6, -.6, .8) * p / 6.1 - vec2(wd.y, -wd.x) * uT * .021 + wd * uT * .03).rgb;
  float amp = .008 + uWindV.z * mix(.10, 1., smoothstep(2.5, 11., open)) * (.012 + .085 * gust);
  vec2 s = (a.rg * .55 + b.rg * .7) * amp + b.gr * (.004 + amp * .10); float var = max(0., (a.b - dot(a.rg, a.rg)) * .30 + (b.b - dot(b.rg, b.rg)) * .49) * amp * amp;
  vec2 ru = (p - uRingC.xy) / uRingC.z + .5, re = abs(ru - .5); if (max(re.x, re.y) < .5) s += texture2D(uRing, ru).rg;
  vec3 n = normalize(vec3(-s.x, 1., -s.y));
  float path = min(deep / max(V.y, .05), deep * 1.5 + .12), trans = exp(-path * 1.6);                               // tea-coloured, one shade for all colours
  float cosV = max(dot(n, V), .02), f = 1. - cosV, f2 = f * f, fres = (.02 + .98 * f2 * f2 * f / (1. + var * 90.)) * mix(.35, 1., smoothstep(0., .10, deep));
  vec3 R = reflect(-V, n); R.y = abs(R.y) + .004; R = normalize(R); vec4 q = uReflVP * vec4(vW + R * (9. + dist * .10), 1.);
  vec4 refl = texture2D(tRefl, clamp(q.xy / q.w * .5 + .5, .002, .998));
  float al = .00022 + var * 1.6 + amp * amp * .05; vec3 h = normalize(uSunL + V); float c = dot(h, n), t2 = (1. - c * c) / max(1e-4, c * c), g = 1. - clamp(dot(h, V), 0., 1.), g2 = g * g;
  vec3 sun = uSunCol * min(exp(-t2 / al) / (al * 3.14159) * .25 * (.02 + .98 * g2 * g2 * g), 9.) * (1. - refl.a) * smoothstep(0., .02, uSunL.y) * smoothstep(0., .10, deep);
  float clear = 1. - vFog.a; vec3 own = uMurk * (1. - exp(-path * 1.1)) * (1. - fres) + refl.rgb * fres + sun;
  gl_FragColor = vec4(own * clear + vFog.rgb * vFog.a, trans * (1. - fres) * clear);                                 // alpha: how much of the picture below stays
}`;
function bedMap() { // r: distance to the bank as in shoreMap(), g: depth of the bed, 0..1 = 0..2 m
  const N = 512, d = new Uint8Array(N * N * 2); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = (j * N + i) * 2, x = i - 255.5, z = j - 255.5; d[k] = Math.max(0, Math.min(255, 32 - shore(x, z) / 12 * 223)); d[k + 1] = Math.max(0, Math.min(255, -height(x, z) / 2 * 255)); }
  const t = new THREE.DataTexture(d, N, N, THREE.RGFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
function ringMesh(n = 48) { // flat rings around the eye: small ones near, wide ones far away
  const P = [0, 0, 0], I = []; let r = 1.5, k = 0; for (; r < 1200; r *= 1.3, k++) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let i = 0; i < n; i++) I.push(0, 1 + (i + 1) % n, 1 + i); for (let j = 0; j < k - 1; j++) for (let i = 0; i < n; i++) { const a = 1 + j * n + i, b = 1 + j * n + (i + 1) % n; I.push(a, b, a + n, b, b + n, a + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
}

export function createWater({ renderer, level, sky, ripples }) {
  const lite = quality.lite, wave = waveTile(renderer, level ? 512 : 256), sh = lite ? bedMap() : shoreMap();
  const u = { tRefl: v(null), tScene: v(null), tDepth: v(null), tWave: v(wave.texture), tShore: v(sh), uReflVP: v(new THREE.Matrix4()), uF: v(FOG),
    uRes: v(new THREE.Vector2()), uNF: v(new THREE.Vector2()), uSunL: v(P.lightDir), uSunCol: v(new THREE.Color()), uMurk: v(new THREE.Color()), uWindV: U.uWind, uT: U.uTime, uReflPx: v(500), uFocal: v(1), ...ripples.uniforms };
  const mat = lite ? new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT_LITE, fragmentShader: FRAG_LITE, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, side: THREE.DoubleSide }) : new THREE.ShaderMaterial({ uniforms: u, fragmentShader: FRAG, vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', transparent: true, blending: THREE.NoBlending, depthWrite: true, defines: level ? { SIM: 1, TALL: 1 } : {} });
  const mesh = new THREE.Mesh(lite ? ringMesh() : new THREE.PlaneGeometry(1600, 1600, 8, 8).rotateX(-Math.PI / 2), mat); mesh.layers.set(1); mesh.renderOrder = -1000; mesh.frustumCulled = false; mesh.name = 'water';

  // ---- planar reflection ----
  let refl = null; const rc = new THREE.PerspectiveCamera(); rc.matrixAutoUpdate = rc.matrixWorldAutoUpdate = false; const M = new THREE.Matrix4().makeScale(1, -1, 1), FL = new THREE.Matrix4().makeScale(-1, 1, 1), pl = new THREE.Vector4(), q4 = new THREE.Vector4(), vm = new THREE.Matrix4();
  return {
    mesh, u, get target() { return refl; },
    resize(w, h) { refl?.dispose(); refl = target(w, h, { depthBuffer: true, generateMipmaps: level > 0, minFilter: level ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter }); u.tRefl.value = refl.texture; },
    // world mirrored in y, then the picture mirrored in x so that triangle winding stays intact
    reflect(scene, camera, far, wide = 1.06) {
      rc.matrixWorld.multiplyMatrices(M, camera.matrixWorld).multiply(FL); rc.matrixWorldInverse.copy(rc.matrixWorld).invert(); rc.matrixWorld.decompose(rc.position, rc.quaternion, rc.scale);
      const k = Math.tan(camera.fov * Math.PI / 360) * camera.near; rc.near = camera.near; rc.far = far; const kk = k * wide;      // slightly wider, so bent rays still land inside
      rc.projectionMatrix.makePerspective(-kk * camera.aspect, kk * camera.aspect, kk, -kk, rc.near, far);
      u.uReflVP.value.multiplyMatrices(rc.projectionMatrix, rc.matrixWorldInverse);
      // oblique near plane along the surface (Lengyel)
      const e = rc.matrixWorldInverse.elements, y = -.015; pl.set(e[4], e[5], e[6], -y - 0); pl.w = -(e[4] * (e[12] + e[4] * y) + e[5] * (e[13] + e[5] * y) + e[6] * (e[14] + e[6] * y));
      const p = rc.projectionMatrix.elements; q4.set((Math.sign(pl.x) + p[8]) / p[0], (Math.sign(pl.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); pl.multiplyScalar(2 / pl.dot(q4)); p[2] = pl.x; p[6] = pl.y; p[10] = pl.z + 1; p[14] = pl.w;
      rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert(); rc.layers.set(0);
      sky.setMask(0, 0); mesh.visible = false; const off = lite ? scene.children.filter(o => o.visible && o.isGroup && o.position.lengthSq() > 1 && o.position.distanceToSquared(camera.position) > 900) : []; for (const o of off) o.visible = false; // lite: animals beyond 30 m leave no reflection
      renderer.setRenderTarget(refl); renderer.clear(true, true, false); renderer.render(scene, rc); mesh.visible = true; for (const o of off) o.visible = true; sky.setMask(1, 1);
    },
    prepare(camera, w, h) {
      u.uRes.value.set(w, h); u.uNF.value.set(camera.near, camera.far); u.uFocal.value = .5 / Math.tan(camera.fov * Math.PI / 360) * 1; u.uReflPx.value = refl.height * u.uFocal.value;
      u.uSunCol.value.copy(P.sun).multiplyScalar(1); u.uMurk.value.setRGB(.016, .0115, .0045).multiplyScalar(P.murk); mesh.position.set(Math.round(camera.position.x), 0, Math.round(camera.position.z));
    },
    dispose() { refl?.dispose(); wave.dispose(); sh.dispose(); mat.dispose(); mesh.geometry.dispose(); },
  };
}
