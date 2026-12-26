// Atmosphere shared by every material. Importing this file patches three's fog chunks (do it before any material compiles).
// All values travel in one vec4 array inside the standard `fogDensity` uniform, so built-in materials need no onBeforeCompile.
import * as THREE from 'three';
import { quality } from '../shared.js';

export const FN = 14, FOG = new Float32Array(FN * 4);  // vec4s, layout below
export const FOG_GLSL = /* glsl */`
// [0] glow direction xyz, time   [1] haze rgb, haze density      [2] glow rgb, 1/haze scale height
// [3] mist rgb, mist density     [4] 1/mist scale height, bank strength, near fade distance, mist glow   [5] wind drift xz, -, -
// [6..11] sky light arriving from +x -x +y -y +z -z   [12] light from above, strength of the sky light   [13] light from below   (6 and up: lean materials only)
vec3 hazeColor(vec3 dir, vec4 F[${FN}]) {
  float c = max(dot(dir, F[0].xyz), 0.), c2 = c * c, c8 = c2 * c2 * c2 * c2;
  return mix(F[1].rgb, F[2].rgb, c2 * .34 + c8 * .42 + c8 * c8 * c8 * .24);
}
float fogAnti(float y, float k) { return sign(y) * (1. - exp(-k * abs(y))) / k; }        // integral of exp(-k|y|); |y| makes mirrored views work
float fogPath(float y0, float y1, float d, float k) { float dy = y1 - y0; return abs(dy) < .02 ? d * exp(-k * abs(y0)) : d * (fogAnti(y1, k) - fogAnti(y0, k)) / dy; }
// returns colour in rgb and opacity in a. rel = vector from the camera to the point
vec4 atmosphere(vec3 cam, vec3 rel, vec4 F[${FN}]) {
  float d = length(rel); vec3 dir = rel / max(d, 1e-3); float y1 = cam.y + rel.y;
  float haze = F[1].w * fogPath(cam.y, y1, d, F[2].w);
  // drifting banks: two warped sine fields, sampled part of the way along the ray
  vec2 p = cam.xz + rel.xz * (.85 - .25 * smoothstep(10., 60., d)) - F[5].xy; float t = F[0].w;
  float n = sin(p.x * .13 + 1.9 * sin(p.y * .061 + t * .021)) * sin(p.y * .117 - t * .03 + 1.6 * sin(p.x * .053)) + .5 * sin(p.x * .31 + p.y * .23 + t * .07 + 1.3 * sin(p.y * .19));
  float m = F[3].w * max(0., 1. + F[4].y * n) * smoothstep(0., F[4].z, d), mist = m * fogPath(cam.y, y1, d, F[4].x) ;
  float c = max(dot(dir, F[0].xyz), 0.); c *= c;
  vec3 mcol = F[3].rgb + F[2].rgb * F[4].w * (.25 * c + .75 * c * c * c * c);
  float tau = haze + mist;
  return vec4(mix(hazeColor(dir, F), mcol, mist / max(tau, 1e-5)), 1. - exp(-tau));
}`;

const C = THREE.ShaderChunk;
C.fog_pars_vertex = `#ifdef USE_FOG
  varying vec3 vFogRel;
#endif`;
C.fog_vertex = `#ifdef USE_FOG
  vFogRel = mvPosition.xyz * mat3(viewMatrix);
  #ifdef FOG_THIN
    vFogRel *= .60;
  #endif
#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying vec3 vFogRel;
  #ifdef FOG_EXP2
    uniform vec4 fogDensity[${FN}];
    ${FOG_GLSL}
  #endif
#endif`;
// additive materials should set defines:{FOG_ADDITIVE:1}: they are only dimmed, never tinted
C.fog_fragment = `#if defined(USE_FOG) && defined(FOG_EXP2)
  { vec4 fogA = atmosphere(cameraPosition, vFogRel, fogDensity);
  #ifdef FOG_ADDITIVE
    gl_FragColor.rgb *= 1. - fogA.a;
  #elif defined(PREMULTIPLIED_ALPHA)
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogA.rgb * gl_FragColor.a, fogA.a);
  #else
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogA.rgb, fogA.a);
  #endif
  }
#endif`;
// shadows fade out at the edge of the shadow box instead of ending in a line; the plain PCF type becomes a cheap 2x2 bilinear filter
C.shadowmap_pars_fragment = C.shadowmap_pars_fragment
  .replace('return mix( 1.0, shadow, shadowIntensity );', 'vec2 eg = abs( shadowCoord.xy - 0.5 ) * 2.0; return mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.82, 0.98, max( eg.x, eg.y ) ) ) );')
  .replace(/(#if defined\( SHADOWMAP_TYPE_PCF \))[\s\S]*?(#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \))/, `$1
      vec2 texelSize = vec2( 1.0 ) / shadowMapSize, uv = shadowCoord.xy, f = fract( uv * shadowMapSize + 0.5 ); uv -= f * texelSize;
      shadow = mix( mix( texture2DCompare( shadowMap, uv, shadowCoord.z ), texture2DCompare( shadowMap, uv + vec2( texelSize.x, 0.0 ), shadowCoord.z ), f.x ),
        mix( texture2DCompare( shadowMap, uv + vec2( 0.0, texelSize.y ), shadowCoord.z ), texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ), f.x ), f.y );
    $2`);

// ---- lean materials, for tablets and small graphics chips (quality 0) ----
// There a lit, misted pixel of a reed costs more than everything else in the picture. So the mist is worked out per corner instead of per pixel,
// and soft light from the sky comes from six colours instead of a filtered map. Call lean() before any material compiles.
export const LEAN = { on: false };
export const SKY_LIGHT = /* glsl */`vec3 skyLight(vec3 n, vec4 F[${FN}]) { vec3 q = n * n; return q.x * F[n.x > 0. ? 6 : 7].rgb + q.y * F[n.y > 0. ? 8 : 9].rgb + q.z * F[n.z > 0. ? 10 : 11].rgb; }`;
export function lean() {
  if (LEAN.on) return; LEAN.on = true;
  if (quality.lite) C.alphatest_fragment = '#ifdef USE_ALPHATEST\nif ( diffuseColor.a < alphaTest + .5 * fwidth( diffuseColor.a ) ) discard;\n#endif'; // one sample per pixel: a plain cut
  // the 3D noise behind wood, paint and skin becomes a texture: red is one slice, green the next one up (the same grid, moved by 37, 17)
  const N = 256, a = new Uint8Array(N * N), d = new Uint8Array(N * N * 2); let s = 9; for (let i = 0; i < a.length; i++) { s = (s * 16807) % 2147483647; a[i] = s >> 11; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { d[(y * N + x) * 2] = a[y * N + x]; d[(y * N + x) * 2 + 1] = a[(y + 17) % N * N + (x + 37) % N]; }
  const t = new THREE.DataTexture(d, N, N, THREE.RGFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; LEAN.noise = t;
  for (const k of ['standard', 'physical']) THREE.ShaderLib[k].uniforms.uNoise3 = { value: t }; C.common += '\n#define NOISE_MAP';
  C.fog_pars_vertex = `#ifdef USE_FOG
  varying vec4 vFog;
  #ifdef FOG_EXP2
    uniform vec4 fogDensity[${FN}];
    ${FOG_GLSL}
  #endif
#endif`;
  C.fog_vertex = `#if defined(USE_FOG) && defined(FOG_EXP2)
  { vec3 fogRel = mvPosition.xyz * mat3(viewMatrix);
  #ifdef FOG_THIN
    fogRel *= .60;
  #endif
  vFog = atmosphere(cameraPosition, fogRel, fogDensity); }
#endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG
  varying mediump vec4 vFog;
#endif`;
  C.fog_fragment = C.fog_fragment.replace('vec4 fogA = atmosphere(cameraPosition, vFogRel, fogDensity);', 'vec4 fogA = vFog;');
  C.envmap_physical_pars_fragment = `#if defined(USE_ENVMAP) && defined(USE_FOG)
  uniform vec4 fogDensity[${FN}];
  ${SKY_LIGHT}
#endif
` + C.envmap_physical_pars_fragment
    .replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );', `#ifdef USE_FOG
      vec4 envMapColor = vec4( skyLight( worldNormal, fogDensity ), 1.0 );
    #else
      vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
    #endif`)
    .replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', `vec4 envMapColor = vec4( 1.0 );
    #ifdef USE_FOG
      if ( roughness > 0.45 ) envMapColor.rgb = skyLight( reflectVec, fogDensity ); else
    #endif
      envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );`);
}
