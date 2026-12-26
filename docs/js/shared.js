// Values every module may read. Only main.js and render.js write to them.
import * as THREE from 'three';

// V8's Math.hypot is several times slower than a plain square root, and sculpting the animals calls it tens of millions of times.
// The scale here never comes near overflow, so the simple form is safe.
Math.hypot = (a = 0, b = 0, c = 0, d = 0) => Math.sqrt(a * a + b * b + c * c + d * d);

export const U = {                       // shared uniforms: reference these objects directly in materials
  uTime:     { value: 0 },               // seconds
  uWind:     { value: new THREE.Vector3(0.8, 0.6, 0.5) }, // xz direction (unit) in .xy, strength 0..1 in .z
  uSunDir:   { value: new THREE.Vector3(0.4, 0.3, 0.5).normalize() }, // towards the sun (or the moon at night)
  uSunColor: { value: new THREE.Color(1, 0.9, 0.7) },
  uSkyColor: { value: new THREE.Color(0.5, 0.6, 0.7) },   // ambient sky colour
  uNight:    { value: 0 },               // 0 day .. 1 night
  uPlayer:   { value: new THREE.Vector3() },
};

export const quality = { level: 2, lite: false };     // 0 low, 1 medium, 2 high. Set before modules are created.

// deterministic random
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const angleDelta = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

// 2D value noise, 0..1
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const h = (a, b) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
}

// GLSL noise helpers for shaders
export const NOISE_GLSL = /* glsl */`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
#if defined(STANDARD) && defined(NOISE_MAP)
uniform sampler2D uNoise3; // one texture read instead of eight hashes, see lean() in render/fog.js
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 q=textureLod(uNoise3,(i.xy+vec2(37.,17.)*i.z+f.xy+.5)/256.,0.).rg;return mix(q.x,q.y,f.z);}
#else
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
#endif
float fbm3(vec3 p){return vn3(p)*.5+vn3(p*2.03+7.1)*.27+vn3(p*4.1+3.7)*.15+vn3(p*8.3+1.3)*.08;}
`;
