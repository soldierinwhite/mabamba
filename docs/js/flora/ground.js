// The ground and the lake bed: one adaptive mesh in chunks, with a procedural material that knows peat, mud, meadow, forest floor and landing.
import * as THREE from 'three';
import { U, smooth, lerp } from '../shared.js';
import { LEAN } from '../render/fog.js';
import { groundTexture } from './tex.js';

export function createGround(layout, level) {
  const T = 8, HALF = 256, NT = 2 * HALF / T, CH = 8, { ZONES } = layout; // tiles of 8 m, chunks of 8x8 tiles
  const near = (x, z) => ZONES.some(s => Math.hypot(x - s.x, z - s.z) < s.r + 7);
  const res = new Uint8Array(NT * NT); // quads per tile side
  for (let j = 0; j < NT; j++) for (let i = 0; i < NT; i++) { const x = -HALF + (i + 0.5) * T, z = -HALF + (j + 0.5) * T, s = Math.abs(layout.shore(x, z)); res[j * NT + i] = s < 6 || (near(x, z) && s < 30) ? (level ? 8 : 4) : s < 16 ? 2 : 1; }
  const R = (i, j) => i < 0 || j < 0 || i >= NT || j >= NT ? 1 : res[j * NT + i];
  const KIND = { mud: 0, meadow: 1, forest: 2, landing: 3, clearing: 4 }, w = new Float32Array(5);
  // every vertex sits on a whole metre: remember heights and zones there
  const M = 516, hm = new Float32Array(M * M).fill(NaN), km = new Int8Array(M * M).fill(-2), ix = v => Math.max(0, Math.min(M - 1, Math.round(v) + HALF + 1));
  const ht = (x, z) => { const k = ix(z) * M + ix(x), v = hm[k]; return v === v ? v : hm[k] = layout.height(x, z); };
  const kind = (x, z) => { const k = ix(z) * M + ix(x); return km[k] > -2 ? km[k] : km[k] = KIND[layout.zoneAt(x, z)] ?? -1; };
  const add = (k, v) => { if (k >= 0) w[k] += v; }, zones = (x, z) => { w.fill(0); if (!near(x, z)) return; add(kind(x, z), 0.4); add(kind(x + 1, z), 0.15); add(kind(x - 1, z), 0.15); add(kind(x, z + 1), 0.15); add(kind(x, z - 1), 0.15); };
  const tex = [groundTexture('mat', 256), groundTexture('mud', 256)];
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  mat.onBeforeCompile = s => {
    s.uniforms.gMat = { value: tex[0] }; s.uniforms.gMud = { value: tex[1] };
    s.vertexShader = 'attribute vec4 aZ; attribute float aC; varying vec4 vZ; varying float vC; varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvZ=aZ; vC=aC; vW=position;');
    s.fragmentShader = `varying vec4 vZ; varying float vC; varying vec3 vW; uniform sampler2D gMat,gMud; vec3 gN; float gR,gA;\n` + s.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
vec2 p=vW.xz; mat2 rt=mat2(.8,.6,-.6,.8); vec4 a=texture2D(gMat,p*.42), b=texture2D(gMat,rt*p*.115+.3), m=texture2D(gMud,rt*p*.29), m2=texture2D(gMud,p*.043+.5);
float big=b.b*.6+m2.b*.4; vec4 z=clamp((vZ+(a.b-.5)*.5*step(.01,vZ))*1.6-.3,0.,1.); float wet=1.-smoothstep(-.02,.3,vW.y+(big-.5)*.16);
vec3 c=mix(vec3(.020,.0135,.007),vec3(.062,.043,.02),big); c=mix(c,mix(vec3(.075,.052,.024),vec3(.16,.12,.058),b.a),a.a*.85); // peat and matted roots
c=mix(c,mix(vec3(.02,.026,.009),vec3(.055,.075,.02),a.b)*(1.+a.a),vC*.7);
gN=vec3((a.rg-.5)*1.6+(b.rg-.5)*.7,0.); gR=.95; float dryM=1.-smoothstep(.0,.9,wet);
vec3 mud=mix(vec3(.052,.036,.023),vec3(.165,.128,.09),clamp(smoothstep(.12,1.3,vW.y)*.8+(big-.5)*.5+m.b*.22-.05,0.,1.)); mud*=1.-m.a*.72*smoothstep(.12,.7,vW.y); mud*=.75+.5*m.b;
vec3 mN=vec3((m.rg-.5)*2.6*(.55+.45*smoothstep(.0,.7,vW.y))+(a.rg-.5)*.3,0.); float mR=mix(.24,.88,smoothstep(.05,.75,vW.y+(m.b-.5)*.5));
c=mix(c,mud,z.x); gN=mix(gN,mN,z.x); gR=mix(gR,mR,z.x);
c=mix(c,mix(vec3(.026,.046,.010),vec3(.074,.128,.026),a.b*.6+big*.5)+a.a*vec3(.030,.036,.008),z.y);
vec3 lit=mix(vec3(.024,.015,.008),vec3(.115,.066,.030),a.a*(.35+.65*b.b)+a.b*.2); lit=mix(lit,vec3(.03,.045,.012),smoothstep(.62,.75,m2.b)*.6); c=mix(c,lit,z.z);
vec3 tr=mix(vec3(.12,.062,.032),vec3(.30,.175,.095),big*.7+m.b*.35)*(1.-m.a*.18); tr=mix(tr,vec3(.075,.085,.026)*(.7+a.a),smoothstep(.45,.62,big+(a.b-.5)*.35)*.75); c=mix(c,tr,z.w); gN=mix(gN,mN*.6+gN*.4,z.w);
c=mix(c,c*vec3(.42,.40,.38),wet*(1.-.4*z.x)); gR=mix(gR,.32,wet*.75);
float deep=smoothstep(-.05,-.9,vW.y); c=mix(c,mix(vec3(.012,.012,.005),vec3(.034,.032,.011),a.b*.5+b.b*.5),smoothstep(.0,-.25,vW.y)); c*=1.-.55*deep; float uw=smoothstep(.02,-.06,vW.y); gR=mix(gR,1.,uw); gN*=1.-.7*uw; diffuseColor.rgb=c; gA=.55+.45*a.b;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(gN.x,0.,gN.y,0.)).xyz);')
      .replace('#include <aomap_fragment>', 'float gk=mix(.38,1.,clamp(vZ.x+vZ.y+vZ.w+vC+vZ.z*.55,0.,1.))*gA; reflectedLight.indirectDiffuse*=gk; reflectedLight.indirectSpecular*=gk*gk; if(vW.y<-.03) reflectedLight.directSpecular=reflectedLight.indirectSpecular=vec3(0.);');
    if (LEAN.on) { // the deep lake bed is all but black under brown water: one colour will do
      s.uniforms.uSunColor = U.uSunColor; s.uniforms.uSunDir = U.uSunDir;
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 uSunColor,uSunDir;\nvoid main() {\nif(vW.y<-.4){ gl_FragColor=vec4(vec3(.013,.012,.005)*(skyLight(vec3(0.,1.,0.),fogDensity)*fogDensity[12].w+uSunColor*max(uSunDir.y,0.)*RECIPROCAL_PI),1.); return; }');
    }
  };
  mat.customProgramCacheKey = () => 'floraGround';
  const group = new THREE.Group(); group.name = 'ground'; let tris = 0;
  for (let cj = 0; cj < NT; cj += CH) for (let ci = 0; ci < NT; ci += CH) {
    const P = [], N = [], Z = [], C = [], I = [];
    for (let j = cj; j < cj + CH; j++) for (let i = ci; i < ci + CH; i++) {
      const n = R(i, j), x0 = -HALF + i * T, z0 = -HALF + j * T, d = T / n, base = P.length / 3;
      const edge = (nb, along, q, f) => { if (nb >= n) return f(q); const k = n / nb, a = Math.floor(q / k) * k, t = (q - a) / k; return t ? lerp(f(a), f(a + k), t) : f(q); }; // meet the coarser neighbour's straight edge
      for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) {
        const x = x0 + a * d, z = z0 + b * d; let y;
        const hx = q => ht(x0 + q * d, z), hz = q => ht(x, z0 + q * d);
        if (b === 0) y = edge(R(i, j - 1), 0, a, hx); else if (b === n) y = edge(R(i, j + 1), 0, a, hx); else if (a === 0) y = edge(R(i - 1, j), 0, b, hz); else if (a === n) y = edge(R(i + 1, j), 0, b, hz); else y = ht(x, z);
        const e = 1, nx = ht(x - e, z) - ht(x + e, z), nz = ht(x, z - e) - ht(x, z + e), l = Math.hypot(nx, 2 * e, nz); zones(x, z);
        P.push(x, y, z); N.push(nx / l, 2 * e / l, nz / l); Z.push(w[0], w[1], w[2], w[3]); C.push(w[4]);
      }
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const k = base + b * (n + 1) + a; I.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aZ', new THREE.Float32BufferAttribute(Z, 4)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 1)); g.setIndex(I); tris += I.length / 3;
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
    if (!Z.some(v => v > 0)) m.layers.set(1); // plain swamp floor hides behind the papyrus: no need to mirror it
  }
  group.userData.tris = tris; return group;
}
