// Materials: wood with moss and a wet line, translucent leaves, plus the leaf atlas and tileable surfaces they use.
import * as THREE from 'three';
import { U, rng, lerp } from '../shared.js';
import { Geo, V, curve } from './geo.js';
import { bakeMaterial } from './bake.js';

export const WIND = { uTime: U.uTime, uWind: U.uWind };
// insert code into a built-in material: { pars, vert (after begin_vertex), fpars, map (after map), rough, frag: [[from, to], ...] }
export function patch(mat, key, o) {
  mat.customProgramCacheKey = () => 'scenery-' + key;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, WIND, o.uniforms);
    s.vertexShader = 'uniform float uTime;uniform vec3 uWind;\n' + (o.pars || '') + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vert || ''));
    if (o.nvert) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.nvert);
    let f = s.fragmentShader;
    f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + (o.map || '')).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.rough || ''));
    for (const [a, b] of o.frag || []) f = f.replace(a, b);
    s.fragmentShader = (o.fpars || '') + '\n' + f;
  };
  return mat;
}

// ---- tileable surfaces ----
export const SURF = {
  bark: /* glsl */`float W(vec2 u){return pf(u,vec2(4.,2.));}
float H(vec2 u){vec2 q=u+vec2(W(u)*.09,W(u.yx+.3)*.05);float r=ridge(q,vec2(9.,2.));vec3 c=cell(q,vec2(14.,5.));
 float fine=pf(u,vec2(48.,20.)),h=r*.55+smoothstep(0.,.35,c.y-c.x)*.28+fine*.22;float wr=pn(q*vec2(6.,46.),vec2(6.,46.));return h-.10*smoothstep(.55,.9,wr);}
vec3 C(vec2 u,float h){float a=pf(u+.37,vec2(3.,3.)),l=pf(u+.71,vec2(5.,5.)),s=pf(u,vec2(60.,40.));
 vec3 c=mix(vec3(.055,.042,.032),vec3(.30,.265,.22),smoothstep(.25,.85,h));c=mix(c,c*vec3(1.15,.92,.72),smoothstep(.45,.7,a)*.7);
 float li=smoothstep(.56,.66,l+(s-.5)*.22)*smoothstep(.35,.6,h);c=mix(c,vec3(.44,.46,.38),li*.75);float g=smoothstep(.6,.72,pf(u+.13,vec2(4.,6.))+(s-.5)*.2);c=mix(c,vec3(.16,.19,.08),g*.55);return c*(.8+.4*s);}`,
  dead: /* glsl */`vec2 Q(vec2 u){return u+vec2(pn(u*vec2(2.,2.),vec2(2.))*.07+pn(u*vec2(7.,3.)+4.,vec2(7.,3.))*.014,0.);} // the grain wanders
float K(vec2 q){float a=pn(q*vec2(24.,2.),vec2(24.,2.)),b=pn(q*vec2(52.,4.)+5.,vec2(52.,4.)),c=pn(q*vec2(110.,9.)+9.,vec2(110.,9.));return max(smoothstep(.76,.93,a),max(.75*smoothstep(.76,.95,b),.45*smoothstep(.75,.95,c)));}
float H(vec2 u){vec2 q=Q(u);float g=pn(q*vec2(150.,7.),vec2(150.,7.))*.5+pn(q*vec2(300.,16.),vec2(300.,16.))*.3+pn(q*vec2(40.,2.),vec2(40.,2.))*.7;return g*.30+.5-K(q)*.62;}
vec3 C(vec2 u,float h){vec2 q=Q(u);float a=pf(u+.2,vec2(4.,2.)),s=pn(q*vec2(120.,6.),vec2(120.,6.))*.6+pn(q*vec2(34.,2.),vec2(34.,2.))*.4,k=K(q);vec3 c=mix(vec3(.20,.178,.152),vec3(.47,.445,.40),s);c=mix(c,vec3(.33,.255,.18),smoothstep(.42,.75,a)*.65);c*=.85+.3*pf(u+.6,vec2(3.,5.));return mix(c,vec3(.03,.024,.019),k*.93);}`,
  stone: /* glsl */`float H(vec2 u){vec3 c=cell(u+pf(u,vec2(4.))*.22,vec2(3.));return pf(u,vec2(6.))*.6+pf(u,vec2(40.))*.36+smoothstep(0.,.10,c.y-c.x)*.07;}
vec3 C(vec2 u,float h){float s=pf(u,vec2(64.)),l=pf(u+.4,vec2(6.));vec3 c=mix(vec3(.10,.095,.088),vec3(.30,.285,.26),smoothstep(.3,.9,h));c*=.75+.5*s;c=mix(c,vec3(.42,.43,.35),smoothstep(.58,.66,l+(s-.5)*.25)*.7);return mix(c,vec3(.36,.24,.09),smoothstep(.66,.7,pf(u+.8,vec2(7.))+(s-.5)*.2)*.7);}`,
  noise: /* glsl */`float H(vec2 u){return 0.;}vec3 C(vec2 u,float h){return vec3(pf(u,vec2(8.)),pn(u*24.,vec2(24.))*.55+pn(u*61.,vec2(61.))*.45,0.);}`,
  thatch: /* glsl */`float H(vec2 u){float s=0.,a=.5;vec2 p=vec2(38.,3.);for(int i=0;i<3;i++){vec2 q=u+vec2(pn(u*vec2(5.,4.)+float(i)*3.,vec2(5.,4.))*.05,0.);s+=a*(1.-abs(2.*pn(q*p,p)-1.));p*=vec2(1.8,1.6);a*=.6;}return s;}
vec3 C(vec2 u,float h){float s=pn(u*vec2(90.,5.),vec2(90.,5.)),b=pf(u,vec2(5.,3.));vec3 c=mix(vec3(.07,.055,.035),mix(vec3(.36,.29,.17),vec3(.30,.27,.22),b),smoothstep(.2,.85,h));return c*(.65+.7*s);}`,
};

/* Wood, stone and earth. Geometry attributes: color (tint), aux (moss 0..1; negative = keep dry, no wet line). */
export function woodMaterial(tex, key, noise, { rough = .86, wet = .22, normal = 1.1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex.map, normalMap: tex.normalMap, normalScale: new THREE.Vector2(normal, normal), roughness: rough, vertexColors: true });
  return patch(m, 'wood-' + key, { uniforms: { uNz: { value: noise } },
    pars: 'attribute float aux;varying vec3 vW;varying vec3 vWN;varying float vMoss;', vert: 'vW=(modelMatrix*vec4(transformed,1.)).xyz;vWN=mat3(modelMatrix)*normal;vMoss=aux;',
    fpars: 'varying vec3 vW;varying vec3 vWN;varying float vMoss;uniform sampler2D uNz;float gWet=0.,gMoss=0.;',
    map: `{vec2 nq=vW.xz+vW.y*vec2(.61,.47);float n=texture2D(uNz,nq*.31).r,f=texture2D(uNz,nq.yx*1.9).g;
 gMoss=smoothstep(.42,.72,vWN.y*.42+n*.75+(f-.5)*.22+max(vMoss,0.)*.62-.42)*step(.001,vMoss);
 vec3 mc=mix(vec3(.030,.048,.010),vec3(.125,.160,.030),clamp(f*.75+n*.5-.15,0.,1.));
 diffuseColor.rgb=mix(diffuseColor.rgb,mc,gMoss*.92);
 float w=step(0.,vMoss);gWet=w*smoothstep(${wet.toFixed(2)},${(wet * .25).toFixed(2)},vW.y+(n-.5)*.16);
 float alg=w*smoothstep(${(wet * 2.4).toFixed(2)},${(wet * .8).toFixed(2)},vW.y+(n-.5)*.3);
 diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.70,.42),alg*.7);diffuseColor.rgb*=1.-.55*gWet;}`,
    rough: 'roughnessFactor=mix(roughnessFactor,.97,gMoss);roughnessFactor=mix(roughnessFactor,.34,gWet);',
  });
}

export const LEAF_LIGHT = /* glsl */`#include <lights_physical_pars_fragment>
#undef RE_Direct
void RE_Direct_Leaf(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
 RE_Direct_Physical(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
 float back=clamp(-dot(geometryNormal,directLight.direction)*.6+.4,0.,1.),glow=pow(clamp(dot(-geometryViewDir,directLight.direction),0.,1.),5.);
 reflectedLight.directDiffuse+=directLight.color*material.diffuseColor*vec3(1.25,1.15,.42)*(back*.16+glow*.42)*gThin;}
#define RE_Direct RE_Direct_Leaf`;
export const SWAY = 'float ph=dot(transformed.xz,vec2(.35,.27));transformed.xz+=uWind.xy*(aux*uWind.z*(.13*sin(uTime*1.1+ph)+.05*sin(uTime*2.7+ph*2.3)));transformed+=normal*(aux*uWind.z*.035*sin(uTime*4.6+ph*9.+transformed.y*7.));';

/* Leaf cards and thin green things. aux = how freely it moves. Normals are used as given on both faces (canopies light as a mass). */
export function leafMaterial(o, { key = 'leaf', thin = 1, flip = false, cut = .4, size = 2048, rough = .52 } = {}) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: rough, vertexColors: true, ...(o.map ? { map: o.map, normalMap: o.normalMap, normalScale: new THREE.Vector2(.9, .9), alphaTest: cut, alphaToCoverage: true } : {}) });
  patch(m, key + size, {
    pars: 'attribute float aux;', vert: SWAY, fpars: `float gThin=${thin.toFixed(2)};\n`,
    map: o.map ? `{vec2 a=dFdx(vMapUv)*${size.toFixed(1)},b=dFdy(vMapUv)*${size.toFixed(1)};diffuseColor.a*=1.+.24*max(0.,.5*log2(max(dot(a,a),dot(b,b))));
 vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));diffuseColor.a*=smoothstep(.06,.30,abs(dot(fn,normalize(vViewPosition))));}` /* cards seen edge-on would smear */ : '',
    frag: [['#include <lights_physical_pars_fragment>', LEAF_LIGHT], ...(flip ? [] : [['#include <normal_fragment_begin>', `float faceDirection=1.;vec3 normal=normalize(vNormal);
#ifdef USE_NORMALMAP_TANGENTSPACE
mat3 tbn=getTangentFrame(-vViewPosition,normal,vNormalMapUv);
#endif
vec3 nonPerturbedNormal=normal;`]])],
  });
  if (o.map) { const d = m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: o.map, alphaTest: cut }); patch(d, key + 'depth', { pars: 'attribute float aux;', vert: SWAY }); }
  return m;
}

// ---- leaf atlas ----
export const CELL = { fig: [0, .5, .5, .5], fine: [.5, .5, .5, .5], broad: [0, 0, .5, .5], raphia: [.5, .375, .5, .125], phoenix: [.5, .25, .5, .125], fern: [.5, .125, .5, .125], liana: [.5, 0, .5, .125] };

const q1 = new THREE.Quaternion(), ax = V(), tmp = V();
// one curved, folded leaf blade. profile: where along the length it is widest (0..1)
export function leaf(g, base, dir, up, L, W, { col, bend = .3, fold = .25, widest = .4, nu = 4, nv = 7, uvOff = 0, twist = 0, aux = 0 } = {}) {
  const T = dir.clone().normalize(), S = V().crossVectors(up, T).normalize(), N = V().crossVectors(T, S); if (twist) { S.applyAxisAngle(T, twist); N.applyAxisAngle(T, twist); }
  const pw = Math.log(.5) / Math.log(widest);
  g.loft(nu, nv, (u, v, o) => { const w = W * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(Math.max(v, .004), pw))), .85) * (u - .5), a = bend * v;
    o.copy(base).addScaledVector(T, L * v * Math.cos(a * .7)).addScaledVector(N, -L * v * Math.sin(a) + Math.abs(u - .5) * 2 * fold * Math.abs(w)).addScaledVector(S, w); }, { closed: false, col, moss: aux, uv0: [uvOff, 0] });
}
const G = (r, a, b) => { const t = r(); return a.map((x, i) => lerp(x, b[i], t)); };

const LEAF_BODY = /* glsl */`float mid=abs(vUv.x-.5)*2.;float vein=abs(fract(vUv.y*uV-mid*1.7)-.5)*2.;
 col=vCol*(.86+.16*vein)*(1.+.5*smoothstep(.12,.0,mid)*step(0.,vUv.x));col*=.9+.25*pn(vPos.xy*31.+vPos.z*9.,vec2(999.));
 float d=smoothstep(uZ.x,uZ.y,vPos.z);col*=mix(.42,1.08,d);col=mix(col,col*vec3(1.35,1.05,.5),step(.93,h21(floor(vCol.xy*971.)))*.6);`;
export function leafAtlas(baker, size) {
  const h = size / 2, s = size / 8, cells = [], r = rng(77);
  const scene = (build, body, z, vein, cam) => { const g = new Geo(); build(g); const sc = new THREE.Scene(); const v = { value: vein, type: 'float' }; const m = new THREE.Mesh(g.build(), bakeMaterial(body, { uV: v, uZ: { value: new THREE.Vector2(...z), type: 'vec2' } })); m.frustumCulled = false; sc.add(m); return { scene: sc, camera: cam }; };
  const sq = new THREE.OrthographicCamera(-1, 1, 1, -1, -5, 5), st = new THREE.OrthographicCamera(0, 4, .5, -.5, -5, 5), Z = V(0, 0, 1);
  const twig = (g, a, b, w) => g.tube([a, a.clone().lerp(b, .5).add(V(0, 0, .03)), b], [w, w * .8, w * .4], { sides: 4, col: [.20, .15, .09] });
  // a spray of leaves filling a disc: twigs from the middle, leaves alternate along them, rosettes at the tips
  const spray = (twigs, per, L, W, c0, c1, o) => g => {
    for (let k = 0; k < twigs; k++) {
      const a = k / twigs * 6.283 * 1.0 + r() * .7, len = lerp(.35, .86, Math.sqrt(r())) - L * .35, z = (r() - .5) * .55, a0 = V((r() - .5) * .5, (r() - .5) * .5, z - .1), b = V(Math.cos(a) * len, Math.sin(a) * len, z + .1); twig(g, a0, b, .008);
      for (let i = 0; i < per; i++) {
        const t = lerp(.15, 1, (i + r() * .6) / per), p = a0.clone().lerp(b, t), side = i % 2 ? 1 : -1, da = a + side * lerp(1.25, .25, t * r()) + (r() - .5) * .5, l = L * lerp(.72, 1.15, r());
        const dir = V(Math.cos(da), Math.sin(da), (r() - .35) * .7); if (Math.hypot(p.x + dir.x * l, p.y + dir.y * l) > .97) p.multiplyScalar(.97 / Math.hypot(p.x + dir.x * l, p.y + dir.y * l) - .02);
        const base = p.clone().addScaledVector(dir, L * .12); g.tube([p, base], [.005, .004], { sides: 3, col: [.24, .26, .10] });
        leaf(g, base, dir, V((r() - .5) * 1.1, (r() - .5) * 1.1, 1).normalize(), l, W * lerp(.85, 1.15, r()), { col: G(r, c0, c1), bend: r() * .7, fold: .15 + r() * .3, ...o });
      }
    }
  };
  cells.push({ x: 0, y: h, w: h, h, ...scene(spray(17, 9, .235, .118, [.050, .105, .022], [.105, .175, .034], { widest: .45 }), LEAF_BODY, [-.32, .22], 9, sq) });
  cells.push({ x: h, y: h, w: h, h, ...scene(spray(34, 13, .125, .052, [.060, .115, .024], [.130, .190, .045], { widest: .5, nu: 2, nv: 4 }), LEAF_BODY, [-.32, .22], 6, sq) });
  cells.push({ x: 0, y: 0, w: h, h, ...scene(spray(9, 5, .46, .25, [.048, .110, .024], [.110, .200, .036], { widest: .38, nu: 6, nv: 10 }), LEAF_BODY, [-.32, .25], 11, sq) });
  // fronds: midrib along x, leaflets on both sides, root at x = 0
  const frond = (n, L, W, ang, droop, c0, c1, prof, rib = [.17, .16, .06]) => g => {
    g.tube([V(0, 0, 0), V(2, 0, .02), V(3.96, 0, 0)], [.026, .016, .004], { sides: 5, col: rib });
    for (let i = 0; i < n; i++) for (const s of [1, -1]) { const t = (i + .5 + (r() - .5) * .5) / n, x = .05 + t * 3.8, l = L * prof(t) * lerp(.88, 1.08, r()), a = lerp(ang, .35, t * t) + (r() - .5) * .16;
      if (l * Math.sin(a) > .49) continue; leaf(g, V(x, 0, 0), V(Math.cos(a), s * Math.sin(a), (r() - .5) * droop), V(0, s * (r() - .3) * .8, 1), l, W, { col: G(r, c0, c1), bend: droop * r(), fold: .5, widest: .35, nu: 2, nv: 5 }); }
  };
  const FB = LEAF_BODY.replace('.86+.16*vein', '1.');
  cells.push({ x: h, y: s * 3, w: h, h: s, ...scene(frond(66, .50, .060, 1.12, .5, [.050, .100, .022], [.105, .165, .034], t => .55 + .45 * Math.sin(Math.PI * Math.pow(t, .7))), FB, [-.3, .06], 1, st) });
  cells.push({ x: h, y: s * 2, w: h, h: s, ...scene(frond(84, .47, .040, 1.05, .35, [.075, .120, .040], [.130, .180, .060], t => .5 + .5 * Math.sin(Math.PI * Math.pow(t, .6))), FB, [-.3, .06], 1, st) });
  cells.push({ x: h, y: s, w: h, h: s, ...scene(g => { // fern: pinnae cut into small lobes
    g.tube([V(0, 0, 0), V(2, 0, 0), V(3.96, 0, 0)], [.018, .012, .003], { sides: 4, col: [.10, .09, .03] });
    for (let i = 0; i < 40; i++) for (const s of [1, -1]) { const t = (i + .5) / 40, l = .46 * Math.pow(Math.sin(Math.PI * Math.min(1, .18 + t * .82)), .8), d = V(.26, s * .96, 0).normalize(), p = V(.06 + t * 3.85, 0, 0);
      for (let k = 0; k < 9; k++) for (const e of [1, -1]) { const u = (k + .3) / 9, dd = V(d.x - e * s * d.y * .9, d.y + e * s * d.x * .9, .1 * (r() - .5)); leaf(g, p.clone().addScaledVector(d, l * u), dd, Z, .055 * (1.1 - u * .8), .040 * (1.1 - u * .7), { col: G(r, [.07, .15, .02], [.13, .23, .04]), nu: 2, nv: 3, bend: .2 }); } }
  }, FB, [-.3, .04], 1, st) });
  cells.push({ x: h, y: 0, w: h, h: s, ...scene(g => { // liana: a rope of heart-shaped leaves
    g.tube([V(0, 0, 0), V(1, .05, 0), V(2, -.05, 0), V(3, .04, 0), V(3.96, 0, 0)], [.02, .02, .017, .014, .006], { sides: 5, col: [.13, .10, .06] });
    for (let i = 0; i < 58; i++) { const t = r(), a = (r() < .5 ? 1 : -1) * lerp(.7, 1.5, r()); leaf(g, V(.05 + t * 3.75, 0, r() * .2 - .1), V(Math.cos(a), Math.sin(a), r() - .4), Z, .30 * lerp(.6, 1, r()), .19, { col: G(r, [.05, .12, .02], [.11, .20, .04]), widest: .3, bend: r() * .6 }); }
  }, LEAF_BODY, [-.35, .15], 8, st) });
  const a = baker.atlas(size, size, cells, new THREE.Color(.075, .125, .028)); cells.forEach(c => c.scene.children[0].geometry.dispose()); return a;
}
