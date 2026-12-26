// The canoe, its cargo, the paddle and the paddler's arms. Used by player.js only.
// Canoe space: metres, bow towards -z, x right, y = 0 the resting waterline, origin amidships.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sculpt, cone, ell, chain, mergeGeometries } from './animals/kit.js';
import { U, NOISE_GLSL, quality, clamp, lerp, smooth } from './shared.js';

export const HALF = 3.25, EYE_Z = -1.33, EYE_Y = 1.15, PADDLE = 1.52; // half length, seat position, eye height, paddle length
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------- one material for everything on board ----------
// aP = (metres along the grain, metres across it, seed, paint coordinate), aK = surface kind
export const WOOD = 0, ROPE = 1, CLOTH = 2, ENAMEL = 3, BILGE = 4, SKIN = 5, PLASTIC = 6, WEAVE = 7;
const NOPAINT = -99;
function surfaceMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: 0 });
  const wet = m.userData.wet = { value: 0 };                         // 0..1, how freshly wet the blade is
  m.onBeforeCompile = s => {
    s.uniforms.uTime = U.uTime; s.uniforms.uWet = wet;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP;attribute float aK;varying vec4 vP;varying float vK;varying vec3 vL;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=aP;vK=aK;vL=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vP;varying float vK;varying vec3 vL;uniform float uTime,uWet;float sH,sR,sFine;${NOISE_GLSL}
vec3 wood(vec3 tint,out float h,out float r){
  float a=vP.x,c=vP.y,s=vP.z*13.7,fw=length(fwidth(vP.xy));float f1=1.-smoothstep(.0012,.006,fw),f2=1.-smoothstep(.0004,.002,fw);
  // a few knots push the grain lines aside
  vec2 kq=vec2(a*1.15+s,c*4.+s*.37),ki=floor(kq),kf=fract(kq)-.5;float kr=h31(vec3(ki,s));vec2 kd=(kf-(vec2(kr,fract(kr*7.))-.5)*.5)/vec2(1.15,4.);
  float kn=length(kd*vec2(.55,1.)),knot=kr>.62?1.-smoothstep(.006,.05,kn):0.;
  float warp=vn3(vec3(a*1.4,c*7.,s))*2.2+knot*2.;
  float g=vn3(vec3(a*1.7,c*46.+warp*2.4,s)),g2=vn3(vec3(a*4.,c*130.+warp*5.,s+4.)),g3=vn3(vec3(a*17.,c*620.,s+8.));
  float ridge=1.-abs(vn3(vec3(a*.9,c*30.+warp,s+9.))*2.-1.),crack=smoothstep(.935,.985,ridge)*smoothstep(.42,.62,vn3(vec3(a*1.3,c*9.,s+20.)))*f1;
  float v=g*.55+mix(.5,g2,f1)*.3+mix(.5,g3,f2)*.15;
  v=clamp((v-.5)*1.55+.5,0.,1.);vec3 col=mix(vec3(.075,.043,.025),vec3(.36,.235,.14),v);
  col=mix(col,vec3(.33,.30,.255)*(.62+.6*v),smoothstep(.38,.72,vn3(vec3(a*.8,c*5.,s+31.))+ (v-.5)*.35)*.72);   // sun-silvered patches
  col*=.72+.56*vn3(vec3(a*2.6,c*8.,s+50.));
  float ring=.5+.5*sin(kn*700.)*(1.-smoothstep(.0008,.003,fw));col=mix(col,vec3(.07,.036,.02)*(1.+ring*f1),smoothstep(.45,1.,knot)*.85);
  col*=1.-crack*.85;h=(g2*.0007+g3*.00025*f2+g*.0006)*f1-crack*.0014*(1.-smoothstep(.00025,.0009,fw));r=.86-.12*v;return col*tint;}
vec4 paint(out float lift){ // rgb, coverage. Hand-painted: wavy edges, brush marks, chips along the grain
  float a=vP.x,c=vP.y,p=vP.w,s=vP.z,fw=length(fwidth(vP.xy));lift=0.;if(p<-50.)return vec4(0.);
  float w=(vn3(vec3(c*26.,s,2.))-.5)*.022+(vn3(vec3(c*90.,s,5.))-.5)*.006;vec3 red=vec3(.27,.050,.032),yel=vec3(.54,.27,.03),tur=vec3(.030,.185,.185),cre=vec3(.46,.40,.30),col;float th=.44,on=1.;
  if(p<20.){p+=w;col=p<.42?red:p<.455?cre:p<.60?yel:p<1.55?tur:p<1.59?cre:p<1.70?yel:tur;th=p<1.70?.42:mix(.5,.66,clamp((p-1.7)*.9,0.,1.));if(p>2.9)on=0.;}
  else if(p<40.){p+=w*.7-30.;col=p<.16?red:p<.178?cre:p<.235?yel:tur;on=p<.235||(p>.60&&p<.64)?1.:0.;th=.40;}
  else if(p<60.){col=tur;p-=50.;th=.50;}
  else {col=p<70.?tur*.9:cre;th=.36;}
  float n=vn3(vec3(a*7.,c*20.,s+3.))*.5+vn3(vec3(a*22.,c*85.,s+6.))*.32+vn3(vec3(a*70.,c*260.,s))*.18;
  float m=smoothstep(th-.03-fw,th+.012+fw,n)*on,rim=smoothstep(th-.02,th+.06,n);
  float br=vn3(vec3(a*5.,c*300.,s+11.));col*=(.74+.35*br)*(.72+.5*vn3(vec3(a*3.,c*6.,s+13.)));col=mix(cre*.8,col,rim); // chalky primer shows at the chips
  float gr=vn3(vec3(a*2.1,c*5.,s+17.)),st=vn3(vec3(a*1.2,c*95.,s+19.));col=mix(col,vec3(dot(col,vec3(.35,.45,.2)))*vec3(1.25,1.1,.95),.06+.2*gr);col*=mix(1.,.5,smoothstep(.55,.85,st)*.8)*mix(1.,.55,smoothstep(.5,.8,gr)*.7); // sun-faded, with grime along the grain
lift=(m*.0009+br*.00012*m)*(1.-smoothstep(.0004,.0014,fw));return vec4(col,m);}
`).replace('#include <color_fragment>', `#include <color_fragment>
sH=0.;sR=.8;sFine=1.;float kk=floor(vK+.5);
if(kk<.5){float h,r,l;vec3 c=wood(diffuseColor.rgb,h,r);vec4 p=paint(l);c=mix(c,p.rgb,p.a);r=mix(r,.62,p.a);sH=h+l;
  float wn=vn3(vL*vec3(9.,30.,9.)),damp=0.;
  if(vP.w>20.&&vP.w<40.){damp=uWet*(1.-smoothstep(.45,.62,vP.w-30.+wn*.1));}
  else{damp=(1.-smoothstep(.05,.13,vL.y+(wn-.5)*.06-abs(vL.z)*.0));float alg=1.-smoothstep(.02,.09,abs(vL.y-.01)+(wn-.5)*.05);if(vP.w>-50.&&vP.w<20.)c=mix(c,vec3(.045,.06,.018),alg*.7);}
  c*=1.-damp*.52;r=mix(r,.24,damp*.9);diffuseColor.rgb=c;sR=r;}
else if(kk<1.5){float q=vP.x*150.+vP.y*6.2832,st=abs(sin(q*1.5)),fb=vn3(vec3(vP.x*420.,vP.y*30.,3.));diffuseColor.rgb*=(.32+.8*st)*(.75+.5*fb);sH=st*.0022+fb*.0004;sR=.93;}
else if(kk<2.5){vec2 q=vP.xy*2300.;float f=1.-smoothstep(.0002,.0007,length(fwidth(vP.xy)));float wv=(sin(q.x)*sin(q.y)*.5+.5);float d=fbm3(vL*7.);diffuseColor.rgb*=mix(.8,.62+.4*wv,f)*(.66+.68*d);sH=wv*.00012*f+vn3(vL*vec3(20.,20.,30.))*.0034+vn3(vL*vec3(52.,52.,74.))*.0007;sR=.92;}
else if(kk<3.5){float ch=smoothstep(.70,.73,vn3(vL*95.)*.6+vn3(vL*31.+4.)*.4);diffuseColor.rgb=mix(diffuseColor.rgb*(.86+.2*fbm3(vL*60.)),vec3(.05,.035,.03),ch);sH=-ch*.0008;sR=mix(.16,.7,ch);}
else if(kk<4.5){float n=vn3(vec3(vL.xz*16.,uTime*.7))+vn3(vec3(vL.zx*31.+3.,uTime*1.1))*.4;diffuseColor.rgb*=.8+.4*vn3(vL*14.);sH=n*.0008;sR=.24;}
else if(kk<5.5){float f=1.-smoothstep(.0004,.0016,length(fwidth(vL)));float p=vn3(vL*vec3(900.,900.,700.)),b=fbm3(vL*38.);
  if(vP.w>.5){diffuseColor.rgb*=.92+.16*b;sR=.36;} // a finger nail
  else{diffuseColor.rgb*=.90+.20*b+(p-.5)*.12*f;sH=(p*.00010+vn3(vL*vec3(330.,330.,210.))*.00016)*f;sR=.56+.10*p;}}
else if(kk<6.5){float d=fbm3(vL*13.),gm=smoothstep(.45,.75,fbm3(vL*vec3(9.,4.,9.)+3.)),sc=smoothstep(.62,.7,vn3(vL*vec3(40.,160.,40.)));diffuseColor.rgb*=.66+.5*d-sc*.14;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.05,.03),gm*.55);sR=.42+.3*d;sH=-sc*.0002;}
else {vec2 q=vP.xy*vec2(95.,70.);float od=mod(floor(q.y),2.)*.5;float w=abs(sin((q.x+od)*3.1416))*(.4+.6*abs(sin(q.y*3.1416)));float band=step(.5,fract(vP.y*7.));diffuseColor.rgb*=(.35+.85*w)*mix(vec3(1.),vec3(.5,.22,.14),band*vP.w);sH=w*.003;sR=.86;}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=sR;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);float nv=abs(dot(normal,normalize(vViewPosition)));vec2 dh=vec2(dFdx(sH),dFdy(sH))*smoothstep(.02,.3,nv);dh*=min(1.,.42*nv*min(length(dx),length(dy))/(length(dh)+1e-9));vec3 r1=cross(dy,normal),r2=cross(normal,dx);float dt=dot(dx,r1);if(abs(dt)>1e-14)normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2));}`);
  };
  m.customProgramCacheKey = () => 'canoe';
  return m;
}

// ---------- geometry builder ----------
const col = (c => x => c.set(x))(new THREE.Color());
class Build {
  P = []; N = []; C = []; A = []; K = []; I = [];
  vert(p, n, c, a, k) { this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.C.push(c.r, c.g, c.b); this.A.push(...a); this.K.push(k); }
  // parametric patch. fn(u,v) -> Vector3, u and v in 0..1; out: a direction (Vector3) or function giving the outward side
  patch(fn, nu, nv, out, { kind = WOOD, color = '#fff', seed = 0, ap, shade } = {}) {
    const base = this.P.length / 3, c = col(color).clone(), e = 1e-3, L = fn(0, .5).distanceTo(fn(1, .5)), W = fn(.5, 0).distanceTo(fn(.5, 1)) || .1; let flip = null;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, p = fn(u, v);
      const du = fn(Math.min(1, u + e), v).sub(fn(Math.max(0, u - e), v)), dv = fn(u, Math.min(1, v + e)).sub(fn(u, Math.max(0, v - e))), n = du.cross(dv), o = typeof out === 'function' ? out(p, u, v) : out;
      if (n.lengthSq() < 1e-18) n.copy(o); n.normalize(); // where a board is pinched to nothing
      const f = n.dot(o) < 0; if (f) n.negate(); if (i === nu >> 1 && j === nv >> 1) flip = f;
      const cc = shade ? c.clone().multiplyScalar(shade(u, v, p)) : c; this.vert(p, n, cc, ap ? ap(u, v, p) : [u * L, v * W, seed, NOPAINT], kind); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i * (nv + 1) + j, b = a + nv + 1; flip ? this.I.push(a, a + 1, b, a + 1, b + 1, b) : this.I.push(a, b, a + 1, a + 1, b, b + 1); }
    return this;
  }
  // any three.js geometry, placed by a matrix
  geo(g, m, { kind = WOOD, color = '#fff', seed = 0, ap, paint = NOPAINT, shade } = {}) {
    const base = this.P.length / 3, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, a = V(), b = V(), nm = new THREE.Matrix3().getNormalMatrix(m), c = col(color).clone(), gc = g.attributes.color;
    for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(n, i); const q = ap ? ap(a, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, b) : [a.x, a.y + a.z, seed, paint]; if (gc) c.fromBufferAttribute(gc, i);
      const cc = shade ? c.clone().multiplyScalar(shade(a, b)) : c; this.vert(a.applyMatrix4(m), b.applyMatrix3(nm).normalize(), cc, q, kind); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.I.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.I.push(base + i);
    return this;
  }
  // plank: length along local x, height y, depth z
  plank(at, [l, h, d], rot = [0, 0, 0], o = {}) {
    const g = new RoundedBoxGeometry(l, h, d, quality.level ? 2 : 1, Math.min(h, d) * (o.round ?? .28));
    return this.geo(g, new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), V(1, 1, 1)), { ...o, ap: p => [p.x, p.z + p.y * .8, o.seed || at[2] * 3.1 + at[0], o.paint ?? NOPAINT] });
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k));
    f('position', this.P, 3); f('normal', this.N, 3); f('color', this.C, 3); f('aP', this.A, 4); f('aK', this.K, 1); g.setIndex(this.I); return g;
  }
}

// ---------- hull lines ----------
export const beam = z => { const n = clamp(Math.abs(z) / HALF); return .022 + .503 * Math.pow(Math.max(0, 1 - Math.pow(n, z < 0 ? 2.2 : 2.7)), .92); }; // half width at the gunwale
export const sheer = z => { const n = z / HALF; return .315 + (n < 0 ? .30 : .17) * Math.pow(Math.abs(n), 3.2); };                                       // gunwale height
const floorY = z => .062 + (z < 0 ? .30 : .2) * Math.pow(Math.abs(z / HALF), 7);
const chine = z => beam(z) * (.60 + .1 * Math.abs(z / HALF));
const keel = z => -.13 + .42 * Math.pow(Math.abs(z / HALF), 5);

function buildHull(b, q) {
  const lt = quality.lite, NV = lt ? 2 : 4, NU = lt ? 14 : [22, 32, 42][q], zAt = u => lerp(-HALF, HALF, u);
  // sides: two broad strakes, each lapping the one below like clinker; v = 0 at the chine
  const side = (sx, v, z, inner, lap) => { const B = beam(z), F = chine(z), yb = inner ? floorY(z) - .02 : keel(z), G = sheer(z) - .004;
    const x = lerp(F, B, Math.pow(v, .72)) + lap - (inner ? .021 : 0) + Math.sin(v * Math.PI) * .012; return V(sx * Math.max(.003, x), lerp(yb, G, v), z); };
  for (const sx of [-1, 1]) for (const [k, v0, v1] of [[0, 0, .54], [1, .5, 1]]) {
    const sd = sx * 1.7 + k * 5.3, ap = (u, v, p) => [p.z, v * .19 + k, sd, NOPAINT];
    b.patch((u, v) => side(sx, lerp(v0, v1, v), zAt(u), false, (k ? .012 : 0) + (1 - v) * .008), NU, NV, V(sx, -.1, 0), { ap: (u, v, p) => [p.z, v * .19 + k, sd, k ? p.z + HALF : NOPAINT], color: k ? '#fff' : '#b8a898' });
    b.patch((u, v) => side(sx, lerp(v0, v1, v), zAt(u), true, (k ? .004 : -.006) + v * .004), NU, NV, V(-sx, .1, 0), { ap, color: '#cdbfae', shade: (u, v) => k ? .8 + .2 * v : .42 + .4 * v });
  }
  b.patch((u, v) => { const z = zAt(u); return V(lerp(-1, 1, v) * chine(z), keel(z) - .03 * Math.sin(v * Math.PI), z); }, NU, NV, V(0, -1, 0), { color: '#6b5c50' });
  // gunwale rails: a rounded capping strip, painted long ago
  for (const sx of [-1, 1]) b.patch((u, v) => { const z = zAt(u), a = v * Math.PI * 1.7 - .35 * Math.PI, w = .026, B = beam(z) - .004;
    return V(sx * Math.max(.0, B + Math.cos(a) * w), sheer(z) + .004 + Math.sin(a) * .019, z); }, NU, lt ? 4 : [6, 8, 10][q], (p, u) => V(p.x - sx * beam(zAt(u)), (p.y - sheer(zAt(u))) * 1.4, 0), { ap: (u, v, p) => [p.z, v * .1, sx * 2.2, p.z + HALF], color: '#e6d9c8' });
  // stem and stern posts
  for (const e of [-1, 1]) { const z = e * (HALF - .012), y0 = keel(z) - .05, y1 = sheer(z) + .10; b.plank([0, (y0 + y1) / 2, z], [y1 - y0, .05, .05], [0, 0, Math.PI / 2], { seed: e * 9, paint: e < 0 ? .2 : NOPAINT, round: .4 }); }
  // floor: dark bilge, a film of water, four worn boards with gaps between them
  b.patch((u, v) => { const z = zAt(lerp(.05, .95, u)); return V(lerp(-1, 1, v) * chine(z), floorY(z) - .012, z); }, 12, 2, V(0, 1, 0), { color: '#33281f' });
  b.patch((u, v) => { const z = lerp(-2.35, 2.3, u); return V(lerp(-1, 1, v) * (chine(z) + .02), .058, z); }, 14, 2, V(0, 1, 0), { kind: BILGE, color: '#241a10' });
  for (let i = 0; i < 4; i++) { const w = .128, x0 = (i - 1.5) * .139, z0 = -2.42 + [.18, 0, .03, .22][i], z1 = 2.35 - [.1, 0, .06, .16][i];
    b.patch((u, v) => { const z = lerp(z0, z1, u), a = v * 2 - 1, lim = chine(z) - .012, x = clamp(x0 + a * w * .5, -lim, lim); return V(x, .075 + floorY(z) - .062 - Math.pow(Math.abs(a), 8) * .012 + Math.sin(z * 1.7 + i * 2) * .003, z); }, lt ? 8 : 20, lt ? 2 : 6, V(0, 1, 0), { ap: (u, v, p) => [p.z, p.x, i * 3.3 + 1, NOPAINT], color: i % 2 ? '#c9b7a3' : '#dccbb6' }); }
  // ribs
  for (let i = 0; i < 9; i++) { const z = -2.35 + i * .585 + .02 * Math.sin(i * 9); for (const sx of [-1, 1])
    b.patch((u, v) => { const a = (v * 1.5 - .25) * Math.PI, p = side(sx, u, z, true, 0), zz = z - Math.cos(a) * .017; p.x -= sx * (.004 + Math.max(0, Math.sin(a)) * .021); p.z = zz; return p; }, lt ? 3 : 7, lt ? 4 : 6, (p, u, v) => V(-sx * (.3 + Math.sin((v * 1.5 - .25) * Math.PI)), 0, -Math.cos((v * 1.5 - .25) * Math.PI)), { ap: (u, v, p) => [u * .4, v * .06, i + sx * .3, NOPAINT], color: '#a89684' }); }
  // thwarts and the seat, their ends tucked under the rail
  const thwart = (z, y, d, h, o) => b.plank([0, y, z], [(beam(z) - .012) * 2, h, d], [0, 0, 0], o);
  thwart(-2.02, .285, .13, .026, { seed: 4.4, color: '#f0e2cf' }); thwart(EYE_Z + .10, .27, .26, .03, { seed: 7.1, color: '#e2d2bd' }); thwart(.55, .28, .15, .028, { seed: 2.9 }); thwart(2.0, .30, .24, .03, { seed: 5.9 });
  // foredeck: five narrow boards following the sheer, and an upright coaming facing you
  const D0 = -3.2, D1 = -2.42; for (let i = 0; i < 5; i++) b.patch((u, v) => { const z = lerp(D0, D1 + [.0, .012, -.004, .008, .003][i], u), B = beam(z) - .012, t = (i + .035 + v * .93) / 5 * 2 - 1, e = Math.pow(Math.abs(v * 2 - 1), 10) * .006; return V(t * B, sheer(z) + .012 + .02 * (1 - t * t) - e, z); }, lt ? 5 : 14, lt ? 2 : 6, V(0, 1, 0), { ap: (u, v, p) => [p.z, p.x, i * 2.7 + .4, p.z + HALF], color: '#f1e6d6' });
  b.patch((u, v) => { const x = lerp(-1, 1, u) * (beam(D1) - .008), t = x / beam(D1); return V(x, lerp(sheer(D1) - .165, sheer(D1) + .046 * (1 - t * t * .35), v), D1 + .02); }, 10, 3, V(0, 0, 1), { ap: (u, v, p) => [p.x, p.y, 3.3, 65], color: '#fff' });
  b.patch((u, v) => { const x = lerp(-1, 1, u) * (beam(D1) - .008), t = x / beam(D1); return V(x, sheer(D1) + .046 * (1 - t * t * .35) + .003, lerp(D1 - .012, D1 + .02, v)); }, 10, 2, V(0, 1, 0), { ap: (u, v, p) => [p.x, p.z, 3.8, 65], color: '#fff' });
  b.patch((u, v) => { const x = lerp(-1, 1, u) * (beam(D1) - .008), t = x / beam(D1); return V(x, lerp(sheer(D1), sheer(D1) + .046 * (1 - t * t * .35) + .003, v), D1 - .012); }, 10, 1, V(0, 0, -1), { ap: (u, v, p) => [p.x, p.y, 3.3, 65], color: '#fff' });
  // iron nails along the laps and through the deck
  const nail = new THREE.SphereGeometry(.0052, 6, 4), one = V(1, .5, 1), qn = new THREE.Quaternion(); if (q) {
    for (const x of [-.8, -.4, 0, .4, .8]) for (const z of [-2.5, -2.56]) b.geo(nail, new THREE.Matrix4().compose(V(x * (beam(z) - .012), sheer(z) + .012 + .02 * (1 - x * x), z), qn, one), { kind: PLASTIC, color: '#3a2418' });
    for (const sx of [-1, 1]) for (let i = 0; i < 17; i++) { const z = -2.35 + i * .2925; b.geo(nail, new THREE.Matrix4().compose(V(sx * (beam(z)), sheer(z) + .024, z), qn, one), { kind: PLASTIC, color: '#40281a' }); }
  }
}

// ---------- cargo ----------
const tube = (pts, r, seg, rad, closed) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, rad, closed);
const I4 = new THREE.Matrix4();
function buildCargo(b, q) {
  const lt = quality.lite, rad = lt ? 3 : [5, 6, 8][q];
  // painter: a loose coil on the foredeck, made fast through the stem
  const c = [], cz = -2.72, cy = z => sheer(z) + .032; for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * Math.PI * 2 * 5.3, up = t > .62 ? 1 : 0, r = (up ? .076 + (t - .62) * .09 : .118 - t * .082) + .003 * Math.sin(i * 1.3), z = cz + Math.sin(a) * r * .96; c.push(V(Math.cos(a) * r + .006 * Math.sin(a * .37), cy(z) + .012 + smooth(.56, .68, t) * .021 + .0015 * Math.sin(i * 2.3), z)); }
  const last = c[c.length - 1]; c.push(V(last.x + .03, cy(cz) + .05, cz - .1), V(.045, cy(-2.98) + .012, -2.98), V(.02, cy(-3.1) + .012, -3.10), V(0, cy(-3.2) + .03, -3.2), V(-.035, cy(-3.24) - .05, -3.235), V(0, cy(-3.24) - .1, -3.29), V(.035, cy(-3.24) - .04, -3.24), V(.004, cy(-3.2) + .045, -3.195));
  const g = tube(c, .0105, lt ? 96 : [130, 180, 230][q], rad); let len = 0; for (let i = 1; i < c.length; i++) len += c[i].distanceTo(c[i - 1]);
  b.geo(g, I4, { kind: ROPE, color: '#b89a6a', ap: (p, u, v) => [u * len, v, 0, 0] });
  // waterproof camera bag: waxed canvas, flap, webbing straps, lying behind the thwart
  const M = new THREE.Matrix4().compose(V(-.10, .185, -2.225), new THREE.Quaternion().setFromEuler(new THREE.Euler(-.10, .16, .02)), V(1, 1, 1)), bag = '#6d6440', web = '#2a2118';
  const box = (l, h, d, r, x, y, z, o, s = 3) => { const e = new RoundedBoxGeometry(l, h, d, lt ? 1 : s, r); b.geo(e, new THREE.Matrix4().makeTranslation(x, y, z).premultiply(M), { kind: CLOTH, ap: p => [p.x + p.z, p.y + p.z, 0, 0], ...o }); };
  box(.27, .19, .165, .045, 0, 0, 0, { color: bag }); box(.284, .055, .178, .026, 0, .082, .0, { color: '#7a7048' }); box(.278, .105, .02, .009, 0, .055, .085, { color: '#7a7048' });
  box(.15, .075, .028, .012, 0, -.048, .086, { color: '#5f5738' }); for (const x of [-.075, .075]) { box(.022, .165, .008, .003, x, .035, .0975, { color: web }, 1); box(.022, .008, .175, .003, x, .112, 0, { color: web }, 1); box(.030, .024, .008, .003, x, -.012, .102, { color: '#b08a4a', kind: ENAMEL }, 1); }
  { const s = tube([V(-.135, .06, 0), V(-.17, .115, .02), V(-.10, .152, .05), V(.02, .142, .035), V(.11, .15, -.01), V(.168, .11, -.01), V(.137, .05, 0)], .008, lt ? 12 : 28, lt ? 3 : 5); s.scale(1, 1, 1.7); b.geo(s, M, { kind: CLOTH, color: web, ap: (p, u, v) => [u * .4, v * .05, 0, 0] }); }
  // enamel mug, standing on the thwart
  const mug = new THREE.LatheGeometry([[0, .003], [.034, .003], [.0385, .008], [.0405, .03], [.0415, .074], [.0435, .0765], [.0432, .079], [.0395, .076], [.0385, .03], [.036, .012], [0, .011]].map(p => new THREE.Vector2(...p)), lt ? 12 : [16, 24, 32][q]), mm = new THREE.Matrix4().makeRotationY(.6).setPosition(.215, .298, -2.02);
  const blue = p => p.y > .0725; { const n = mug.attributes.position, a = new Float32Array(n.count * 3), w = new THREE.Color('#ece8dc'), bl = new THREE.Color('#123a78'); for (let i = 0; i < n.count; i++) (n.getY(i) > .0725 ? bl : w).toArray(a, i * 3); mug.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
  b.geo(mug, mm, { kind: ENAMEL }); b.geo(tube([V(.040, .062, 0), V(.062, .064, 0), V(.071, .045, 0), V(.062, .024, 0), V(.040, .022, 0)], .0042, lt ? 8 : 16, lt ? 4 : 6), mm, { kind: ENAMEL, color: '#123a78' });
  b.geo(new THREE.CircleGeometry(.0385, 20).rotateX(-Math.PI / 2).translate(0, .058, 0), mm, { kind: BILGE, color: '#52260c' });
  // stern: a yellow jerrycan (no boat in Uganda is without one) and a papyrus basket
  const J = new THREE.Matrix4().compose(V(.10, .262, 1.42), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, .5, 0)), V(1, 1, 1)), jc = '#c08a12', part = (l, h, d, r, x, y, z, c = jc, rot = 0) => b.geo(new RoundedBoxGeometry(l, h, d, lt ? 1 : 3, r), new THREE.Matrix4().makeRotationZ(rot).setPosition(x, y, z).premultiply(J), { kind: PLASTIC, color: c });
  part(.26, .34, .17, .045, 0, 0, 0); part(.20, .03, .035, .014, -.01, .225, 0); part(.03, .07, .035, .013, -.10, .195, 0); part(.03, .07, .035, .013, .06, .195, 0, jc, .35); part(.2, .2, .178, .03, 0, -.02, 0); b.geo(new THREE.CylinderGeometry(.027, .027, .045, 14), new THREE.Matrix4().makeRotationZ(-.35).setPosition(.105, .19, 0).premultiply(J), { kind: PLASTIC, color: '#7c1a10' });
  b.geo(new THREE.LatheGeometry([[0, .0], [.12, 0], [.15, .03], [.175, .12], [.185, .2], [.192, .205], [.18, .21], [.168, .12], [.14, .035], [0, .02]].map(p => new THREE.Vector2(...p)), lt ? 12 : [18, 26, 36][q]), new THREE.Matrix4().setPosition(-.17, .08, .98), { kind: WEAVE, color: '#c2a163', ap: (p, u, v) => [u * 1.1, v * .55, 0, 1] });
  b.geo(new THREE.SphereGeometry(.15, lt ? 10 : 18, lt ? 5 : 10).scale(1, .38, 1), new THREE.Matrix4().setPosition(-.17, .235, .98), { kind: CLOTH, color: '#7d2f1c', ap: p => [p.x, p.z, 0, 0] });
}

// the boat's name, lettered by hand on the coaming
function namePlate(mat) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 128px "Trebuchet MS","Gill Sans",sans-serif'; [...'BULWE'].forEach((ch, i) => { x.save(); x.translate(72 + i * 92, 84 + [2, -3, 1, -1, 3][i]); x.rotate([-.03, .02, -.015, .03, -.02][i]); x.fillText(ch, 0, 0); x.restore(); });
  x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { const r = Math.random(); x.globalAlpha = .55 + r * .4; x.beginPath(); x.ellipse(Math.random() * 512, Math.random() * 160, 2 + r * 7, .6 + r * 1.6, (Math.random() - .5) * .3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(.38, .119), new THREE.MeshStandardMaterial({ color: '#d9bd84', alphaMap: t, map: null, transparent: false, alphaTest: .4, alphaToCoverage: true, roughness: .75, polygonOffset: true, polygonOffsetFactor: -2 }));
  // alphaMap reads green, so paint coverage must be in the colour, not the alpha
  x.globalCompositeOperation = 'destination-over'; x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, 512, 160); t.needsUpdate = true;
  m.position.set(0, sheer(-2.4) - .058, -2.3985); m.layers.set(1); return m;
}

// ---------- paddle: origin at the grip end, blade towards -y, blade face towards +-z ----------
function buildPaddle(q) {
  const b = new Build(), L = PADDLE, B0 = L - .60; // blade starts here
  const prof = y => { // [half width, half thickness]
    if (y < .035) { const t = Math.sqrt(Math.max(0, 1 - (1 - y / .035) ** 2)); return [.0002 + .0258 * t, .0002 + .022 * t]; }
    if (y < .09) { const t = (y - .035) / .055; return [lerp(.026, .0158, t * t * (3 - 2 * t)), lerp(.0222, .0158, t * t * (3 - 2 * t))]; }
    const carve = y > .60 && y < .68 ? .0016 * Math.max(0, Math.sin((y - .60) / .08 * Math.PI * 8)) : 0; if (y < B0) return [.0158 - carve, .0158 - carve];
    const t = (y - B0) / (L - B0), w = Math.pow(Math.sin(Math.PI * Math.pow(t, .74)), .72) * .088; return [Math.max(w, .0158 * (1 - t)) + .0008, lerp(.0158, .0045, Math.pow(t, .6))]; };
  const skin = (u, a) => { const y = u < .2 ? Math.pow(u / .2, 2.3) * .1 : u < .5 ? lerp(.1, B0, (u - .2) / .3) : lerp(B0, L, (u - .5) / .5), [w, d] = prof(y), t = clamp((y - B0) / .2), cx = Math.cos(a), cs = Math.sin(a);
    return V(cx * w, -y, lerp(cs, cs * (.35 + .65 * Math.pow(1 - Math.min(1, Math.abs(cx)), 1.2) * 1.5), t) * d); };
  for (const f of [0, 1]) b.patch((u, v) => skin(u, (v + f) * Math.PI), quality.lite ? 26 : [36, 56, 72][q], quality.lite ? 4 : [5, 7, 9][q], (p, u, v) => V(Math.cos((v + f) * Math.PI), u < .001 ? 50 : 0, Math.sin((v + f) * Math.PI) * 4), { ap: (u, v, p) => [p.y, p.x, 5.1, 30 + L + p.y], color: '#f4dcc0' }); // the same grain on both faces, so that no seam shows along the shaft
  return b.build();
}

// ---------- arms ----------
// Rest pose: a fist closed round the y axis (thumb towards +y, the grip end), forearm along +z. This is the right hand; the left is mirrored.
const WR = [.018, -.004, .082], FORE = .255, UPPER = .30, EL = [WR[0], WR[1], WR[2] + FORE];
const SKINC = '#533121', PALM = '#94634a', KNUCK = '#3a2114', NAIL = '#7f5644', KHAKI = '#6f6448';
// fingers: y along the shaft, radius, reach (how far the joints stand off the shaft), curl of the tip
const FINGERS = [[.0305, .0110, 1.00, 0], [.0110, .0113, 1.05, .0015], [-.0085, .0109, 1.01, 0], [-.0268, .0096, .90, -.002]];
let armBase = null;
function armGeometry(side, q) {
  if (side > 0) return armBase;
  const cell = [.0060, .0045, .0036][q], rough = [.0168, .0143, .0126][q], P = [], k = { bone: 'hand', color: SKINC }, w = WR;
  // back of the hand: four long bones fanning out from the wrist, with the flesh of the palm underneath
  for (const [y, r] of FINGERS) P.push(cone([.0215, y * .62 - .002, .074], .0135, [.0345, y, .008], r * 1.06, { ...k, k: .012 }));
  P.push(ell([.012, -.022, .050], [.014, .021, .030], { ...k, k: .016 }), ell([.0045, .026, .052], [.0155, .018, .026], { ...k, k: .016, rot: [.25, -.45, 0] })); // heel and ball of the thumb
  // each finger: long bone, middle bone, tip, folded round a 32 mm shaft with a definite knee at every joint
  for (const [y, r, s, c] of FINGERS) P.push(...chain([[.0345, y, .008, r * 1.06], [.0215 * s, y, -.0295 * s, r * .97], [-.0085, y - .0005, -.0245 * s, r * .88], [-.0245, y - .001, -.0065 + c, r * .76]], { ...k, k: .0055, colors: [SKINC, SKINC, SKINC] }));
  P.push(...chain([[.010, .031, .060, .0145], [-.0125, .0445, .036, .0128], [-.0270, .0485, .008, .0104], [-.0215, .0475, -.0155, .0086]], { ...k, k: .007 }));  // thumb
  P.push(...chain([[.0215, -.002, .070, .0215], [w[0], w[1], w[2] + .006, .0218], [w[0], w[1], w[2] + .046, .0222]], { ...k, k: .014, bones: ['hand', 'fore'], flat: [1, 1.18, 1] }), ell([w[0] + .015, w[1] - .014, w[2] + .012], [.0085, .009, .011], { k: .010, bone: 'fore', color: SKINC }));
  const rig = { names: ['hand', 'fore', 'upper'], index: n => ['hand', 'fore', 'upper'].indexOf(n) };
  const crease = new THREE.Color(KNUCK), pal = new THREE.Color(PALM), g2 = (x, s) => Math.exp(-x * x / (2 * s * s));
  const fine = (x, y, z) => { // tendons on the back of the hand, folds over the joints, a couple of veins (metres; + is inwards)
    let d = 0; const back = smooth(.016, .024, x) * smooth(.004, .016, z) * (1 - smooth(.066, .085, z)), t = clamp((z - .008) / .066);
    for (const [fy, r] of FINGERS) { d -= .0011 * back * g2(y - lerp(fy, fy * .55 - .001, t), .0021);
      if (Math.abs(y - fy) < .0105) d += .00045 * g2(x - .0225 - (z + .030) * .3, .006) * smooth(-.024, -.030, z) * Math.sin((x - z) * 2600) ; }
    d -= .0007 * back * g2(y - .004 - .008 * Math.sin(z * 75), .0014);
    return d; };
  const hand = sculpt(P, { cell, rig, spread: .014, colorSpread: .003, displace: fine,
    paint: (c, x, y, z, nx, ny, nz) => { const out = Math.hypot(x - .002, z) ; let j = 0;
      for (const [fy, r, s] of FINGERS) j = Math.max(j, g2(y - fy, .006) * Math.max(g2(Math.hypot(x - .0215 * s - .004, z + .0295 * s + .006), .0065), .8 * g2(Math.hypot(x - .043, z - .004), .008)));
      c.lerp(crease, .5 * j); const inner = smooth(-.030, .030, z) * (1 - smooth(.055, .085, z)) * (1 - smooth(-.6, .3, nx)) * .55; c.lerp(pal, Math.max(inner, .7 * (1 - smooth(.017, .022, out)))); } });
  const f = (z, r, dx = 0, dy = 0) => [w[0] + dx, w[1] + dy, w[2] + z, r];
  const fore = sculpt(chain([f(.056, .0226), f(.10, .0305, .002, -.002), f(.150, .0350, .003, -.003), f(.172, .029, .003, -.003)], { k: .004, color: SKINC, bone: 'fore', flat: [1, 1.16, 1] }), { cell: rough * .7, rig });
  const nails = new Build(), nail = new THREE.SphereGeometry(1, [7, 9, 12][q], [5, 6, 8][q]), Q = new THREE.Quaternion(), O = V(), T = V(), U3 = V();
  const addNail = (at, along, out, l, wd) => { T.set(...along).normalize(); O.set(...out); O.addScaledVector(T, -O.dot(T)).normalize(); U3.crossVectors(O, T); nails.geo(nail, new THREE.Matrix4().compose(V(...at), Q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(U3, O, T)), V(wd, .0032, l)), { kind: SKIN, color: NAIL, ap: p => [p.x, p.z, 0, 1] }); };
  for (const [y, r, s, c] of FINGERS) { const n = V(-.78, 0, -.62), rr = r * .80 - .0025; addNail([-.0205 + n.x * rr, y - .001, -.0115 + c + n.z * rr], [-.62, 0, .78], [n.x, 0, n.z], r * .64, r * .57); }
  addNail([-.0232 - .0079, .0490, -.0085], [.24, -.04, -1], [-1, .25, -.24], .0078, .0064);
  // sleeve, rolled above the wrist in three thick turns; continues as the upper arm
  const E = EL, cl = { color: KHAKI, bone: 'fore' }, roll = [];
  for (const [z, r, s] of [[.140, .0405, .0082], [.157, .0430, .0100], [.176, .0430, .0100]]) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, a2 = (i + 1) / 8 * 6.2832, p = t => [w[0] + Math.cos(t) * r, w[1] + Math.sin(t) * r * 1.06, w[2] + z + .005 * Math.sin(t * 2 + z * 99)]; roll.push(cone(p(a), s, p(a2), s, { ...cl, k: .004, color: '#7a6e50' })); }
  const sleeve = sculpt([...roll, cone([w[0], w[1], w[2] + .170], .0415, E, .043, { ...cl, k: .012 }), cone(E, .043, [E[0], E[1], E[2] + UPPER + .20], .056, { color: KHAKI, bone: 'upper', k: .03 })],
    { cell: rough, rig, spread: .03, displace: (x, y, z) => { const e = Math.exp(-((z - E[2]) ** 2) / .012); return -.0075 * e * Math.sin(z * 78 + y * 40 + x * 20) - .0042 * Math.sin(z * 41 + x * 60 + y * 34) * (z > w[2] + .2 ? 1 : .2); } });
  // woven bracelet: three plaited cords
  const parts = [hand, fore, sleeve].map((g, i) => { const n = g.attributes.position, a = new Float32Array(n.count * 4), kd = new Float32Array(n.count).fill(i > 1 ? CLOTH : SKIN); for (let j = 0; j < n.count; j++) { a[j * 4] = n.getZ(j); a[j * 4 + 1] = Math.atan2(n.getY(j) - w[1], n.getX(j) - w[0]) * .055; } g.setAttribute('aP', new THREE.BufferAttribute(a, 4)); g.setAttribute('aK', new THREE.BufferAttribute(kd, 1)); return g; });
  const bb = new Build(), cords = ['#c8381c', '#e0a21a', '#121110']; for (let s = 0; s < 3; s++) { const pts = []; for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832, ph = a * 11 + s * 2.0944; pts.push(V(w[0] + .001 + Math.cos(a) * (.0262 + .0018 * Math.cos(ph * 2)), w[1] + Math.sin(a) * (.0290 + .0018 * Math.cos(ph * 2)), w[2] + .044 + .0052 * Math.sin(ph))); } bb.geo(tube(pts, .0026, quality.lite ? 44 : [72, 108, 144][q], quality.lite ? 3 : 5, true), I4, { kind: ROPE, color: cords[s], ap: (p, u, v) => [u * .05, v, 0, 0] }); }
  [nails, bb].forEach((o, bone) => { const g = o.build(), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = bone; sw[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); parts.push(g); });
  armBase = mergeGeometries(parts); const g = armBase.clone();   // sculpted once; the left arm is the mirror image
  { for (const at of ['position', 'normal']) { const p = g.attributes[at]; for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i)); } const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } }
  return g;
}

// legs, so that looking down is not looking at nothing: worn olive trousers, kneeling low on the seat
function legsGeometry(q) {
  const T = '#4a4a36', S = '#7d6f4a', P = [ell([0, .50, EYE_Z + .13], [.165, .24, .125], { color: S, k: .05 })];
  for (const s of [-1, 1]) P.push(...chain([[s * .105, .375, EYE_Z + .10, .092], [s * .165, .425, EYE_Z - .16, .082], [s * .205, .425, EYE_Z - .37, .068]], { k: .05, color: T }), ...chain([[s * .205, .42, EYE_Z - .37, .062], [s * .20, .27, EYE_Z - .36, .060], [s * .185, .13, EYE_Z - .30, .054]], { k: .03, color: T }));
  const g = sculpt(P, { cell: quality.lite ? .040 : [.032, .028, .025][q], displace: (x, y, z) => -.007 * Math.exp(-((z - EYE_Z + .28) ** 2) / .012) * Math.sin(z * 95 + y * 60) - .004 * Math.sin(z * 30 + x * 44 + y * 20) });
  const n = g.attributes.position, a = new Float32Array(n.count * 4); for (let j = 0; j < n.count; j++) { a[j * 4] = n.getZ(j); a[j * 4 + 1] = n.getX(j) + n.getY(j); } g.setAttribute('aP', new THREE.BufferAttribute(a, 4)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(n.count).fill(CLOTH), 1)); return g;
}

// ---------- assembly ----------
const qa = new THREE.Quaternion(), mB = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), S = V(), W = V(), E = V(), D = V(), Pn = V(), HP = V();
export function buildCanoe() {
  const q = quality.level, group = new THREE.Group(), mat = surfaceMaterial(); group.name = 'canoe';
  const hb = new Build(); buildHull(hb, q); const hull = new THREE.Mesh(hb.build(), mat); hull.castShadow = hull.receiveShadow = true;
  const cb = new Build(); buildCargo(cb, q); const cargo = new THREE.Mesh(cb.build(), mat); cargo.castShadow = cargo.receiveShadow = true; cargo.layers.set(1);
  const legs = new THREE.Mesh(legsGeometry(q), mat); legs.castShadow = legs.receiveShadow = true; legs.layers.set(1);
  // the paddle has its own material instance so that its wetness can change
  const pm = surfaceMaterial(), paddle = new THREE.Mesh(buildPaddle(q), pm); paddle.castShadow = paddle.receiveShadow = true;
  const arms = new THREE.Group(), hands = [-1, 1].map(side => {
    const bones = [new THREE.Bone(), new THREE.Bone(), new THREE.Bone()]; bones[1].position.set(WR[0] * side, WR[1], WR[2]); bones[2].position.set(EL[0] * side, EL[1], EL[2]); bones.forEach(b => { arms.add(b); b.updateMatrixWorld(true); });
    const m = new THREE.SkinnedMesh(armGeometry(side, q), mat); m.bind(new THREE.Skeleton(bones), new THREE.Matrix4()); m.frustumCulled = false; m.receiveShadow = true; /* casting would only give self-shadow noise this close to the eye */ m.layers.set(1); arms.add(m); return { side, bones, m }; });
  if (quality.lite) for (const m of [hull, cargo, legs, paddle]) { m.castShadow = false; m.layers.set(1); }
  group.add(hull, cargo, legs, namePlate(), paddle, arms);

  const setBasis = (bone, y, z) => { X.crossVectors(y, z).normalize(); Y.crossVectors(z, X); mB.makeBasis(X, Y, z); bone.quaternion.setFromRotationMatrix(mB); };
  /* place(grip, dir, roll, tl, tr): grip end position, unit direction towards the blade, blade roll (rad), distance of each hand from the grip end */
  function place(grip, dir, roll, tl, tr, bodyX) {
    Y.copy(dir).negate(); Z.set(0, 0, 1).addScaledVector(Y, -Y.z).normalize(); X.crossVectors(Y, Z); mB.makeBasis(X, Y, Z); paddle.quaternion.setFromRotationMatrix(mB); qa.setFromAxisAngle(HP.set(0, 1, 0), roll); paddle.quaternion.multiply(qa); paddle.position.copy(grip);
    for (const h of hands) { const s = h.side, [hand, fore, upper] = h.bones, along = s < 0 ? tl : tr;
      HP.copy(dir).multiplyScalar(along).add(grip); S.set(s * .19 + bodyX, .90, EYE_Z + .06);
      Pn.copy(dir).negate();                                          // hand's own y axis
      for (let it = 0; it < 3; it++) {                                // wrist depends on the elbow and the elbow on the wrist: settle in three passes
        if (!it) E.set(S.x + s * .16, .62, S.z - .08);
        Z.copy(E).sub(HP); Z.addScaledVector(Pn, -Z.dot(Pn)).normalize(); setBasis(hand, Pn, Z);
        W.set(WR[0] * s, WR[1], WR[2]).applyQuaternion(hand.quaternion).add(HP);
        D.copy(W).sub(S); let d = D.length(); const max = (FORE + UPPER) * .985; if (d > max) { S.addScaledVector(D, (d - max) / d); d = max; } D.normalize();
        const a = (d * d + UPPER * UPPER - FORE * FORE) / (2 * d), r = Math.sqrt(Math.max(0, UPPER * UPPER - a * a));
        E.set(s * .42, -1, .25); E.addScaledVector(D, -E.dot(D)).normalize().multiplyScalar(r).addScaledVector(D, a).add(S);
      }
      hand.position.copy(HP); fore.position.copy(W); Y.set(0, 1, 0).applyQuaternion(hand.quaternion); HP.copy(Y); Z.copy(E).sub(W).normalize(); setBasis(fore, HP, Z);
      upper.position.copy(E); HP.set(0, 1, 0).applyQuaternion(fore.quaternion); Z.copy(S).sub(E).normalize(); setBasis(upper, HP, Z);
    }
  }
  return { group, hull, cargo, legs, paddle, arms, place, wet: pm.userData.wet };
}
