// Plant materials: MeshStandardMaterial with the instance transform, wind, soft foliage normals and light shining through leaves patched in.
// Instances are plain attributes iA = (x, y, z, size) and iB (per kind, see below); meshes stay at the origin, so local space is world space.
import * as THREE from 'three';
import { U } from '../shared.js';
import { LEAN, SKY_LIGHT } from '../render/fog.js';

export const FU = { uTime: U.uTime, uWind: U.uWind, uCam: { value: new THREE.Vector3() }, uPx: { value: 0.001 }, uZoom: { value: 1 }, uFar: { value: 50 }, uWaves: { value: 1 }, uCut: { value: 1 } };
const sunFace = { value: new THREE.Vector3() };
export const syncFace = () => sunFace.value.copy(FU.uCam.value).addScaledVector(U.uSunDir.value, 4000);

const COMMON = /* glsl */`
attribute vec4 iA,iB; attribute vec2 aK; varying vec4 vFx; // vFx: translucency, ambient occlusion, solid (no texture), dryness
uniform float uTime,uPx,uZoom,uFar,uWaves; uniform vec3 uWind,uCam,uFace;
float hs(float s,float k){return fract(sin(s*k)*437.585);}
vec2 windAt(vec2 p,float s,float t){ vec2 d=uWind.xy; float a=dot(p,d);
 float g=(.5+.5*sin(a*.17-t*.95+sin(p.x*.071+p.y*.053)*2.2))*(.6+.4*sin(a*.43-t*1.7+s*.7)), f=sin(t*(1.5+hs(s,7.3)*1.2)+s*61.8+a*.5);
 return (d*(g*.8+f*.2+.08)+vec2(-d.y,d.x)*(sin(t*1.25+s*111.)*.17+.12*sin(a*.3-t*.6)))*uWind.z; }
`;
// papyrus: iA = root + height, iB = (lean x, lean z at the top in metres, floor: 0..15 light depth + fract: dryness, seed)
const PAPY = /* glsl */`
float h=iA.w, seed=iB.w, deep=floor(iB.z)/15., dry=fract(iB.z)/.95, tt=aK.x; vec2 w0=windAt(iA.xz,seed,uTime), w=w0*h*.085, sl=iB.xy*tt*tt+w*tt*tt;
vec3 P=iA.xyz+vec3(sl.x,h*tt-.5*dot(sl,sl)/h,sl.y); float dist=distance(iA.xyz+vec3(0,h*.5,0),uCam)/uZoom;
float R=(.19+.1*hs(seed,31.7))*(.8+.4*hs(seed,83.1))*smoothstep(.6,3.2,h), young=step(hs(seed,57.1),.16)*(1.-dry), open=mix(1.,.3,young); vec2 slope=2.*(iB.xy+w)/h;
vec3 pC=mix(vec3(.8,.9,.72),vec3(1.2,1.1,1.02),hs(seed,17.3)); pC=mix(pC,vec3(1.0,1.12,.9),young); vec3 pN;
`;
const VERT = {
  near: PAPY + /* glsl */`
if(aK.y<.5){ float r=max(mix(.016,.0078,tt)*(.75+.55*hs(seed,3.9))*h*.25,dist*uPx*.45); P.xz+=position.xz*r; pN=normalize(vec3(normal.x,-dot(slope,normal.xz)*.5,normal.z)); }
else { float a=seed*61.; mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a)); vec3 u=position; float l=length(u); u.xz=m*u.xz*open; u.y=mix(l*.97,u.y,open)-dry*.55*dot(u.xz,u.xz);
 { float sm=length(slope)+1e-4, an=min(sm,1.1); vec3 ax=vec3(slope.y,0.,-slope.x)/sm; u=u*cos(an)+cross(ax,u)*sin(an)+ax*dot(ax,u)*(1.-cos(an)); } vec2 wl=windAt(iA.xz,seed,uTime-.45); u.xz+=(wl-w0)*l*l*1.1; u.y+=sin(uTime*3.1+seed*90.+position.x*4.)*.018*l*uWind.z;
 P+=u*R; pN=normalize(vec3(m*normal.xz,normal.y).xzy+vec3(0,.12,0)); }
vFx=vec4(aK.y<.5?.12:1., aK.y<.5?mix(1.,deep,.65)*(.42+.58*smoothstep(.0,.7,tt)):mix(1.,deep,.45)*(.62+.38*smoothstep(-.6,.5,pN.y+length(position)-.5)), 1.-aK.y, dry);`,
  mid: PAPY + /* glsl */`
vec3 f=uFace-P; vec2 fh=normalize(f.xz); vec3 rt=vec3(fh.y,0,-fh.x);
if(aK.y<.5){ float r=max(mix(.016,.0078,tt)*(.75+.55*hs(seed,3.9))*h*.25,dist*uPx*.55); P+=rt*position.x*r; pN=normalize(vec3(fh.x,.1,fh.y)*.6+rt*position.x*.75); }
else { vec3 v=normalize(f), up=cross(v,rt); up*=sign(up.y); float o=mix(.88+.26*hs(seed,43.7),.55,young), ra=(hs(seed,13.9)-.5)*.7; vec2 bx=mat2(cos(ra),sin(ra),-sin(ra),cos(ra))*position.xy; P+=(rt*bx.x*o+up*(bx.y+.02))*R*1.12; pN=normalize(v*.35+rt*position.x*.8+up*position.y*.8+vec3(0,.3,0));
#ifdef USE_MAP
 vMapUv.x=(floor(hs(seed,71.3)*3.999)+clamp(uv.x,.004,.996))*.25;
#endif
}
vFx=vec4(aK.y<.5?.12:1., aK.y<.5?mix(1.,deep,.65)*(.42+.58*smoothstep(.0,.7,tt)):mix(1.,deep,.45)*(.78+.22*position.y), 1.-aK.y, dry);`,
  // wall impostor: iB = (yaw, kind: 0 backdrop that is always there, 1 front row that grows in with distance, width, seed)
  card: /* glsl */`
float h=iA.w, seed=iB.w; vec2 w=windAt(iA.xz,seed,uTime); vec3 P=iA.xyz; float dist=distance(P,uCam)/uZoom; vec2 n=vec2(sin(iB.x),cos(iB.x));
float grow=smoothstep(uFar*.62,uFar*.92,dist+(hs(seed,9.)-.5)*uFar*.2); vec2 fc=normalize(uFace.xz-P.xz); if(iB.y>.5&&iB.y<1.5) n=fc; else { if(dot(n,fc)<0.) n=-n; n=normalize(mix(n,fc,.15+.8*grow)); grow=1.; }
vec3 rt=vec3(n.y,0,-n.x); P+=rt*position.x*iB.z*.5; float yy=mix(iB.y>1.5||(iB.y<.5&&dist>uFar*1.15)?.5:0.,1.,position.y); P.y+=yy*h*1.1*mix(.72,1.,grow); P.xz+=w*h*.07*yy*yy; if(grow<.01) P=vec3(0,-50,0);
vec3 pN=normalize(vec3(n.x,.55,n.y)+rt*position.x*.55), pC=mix(vec3(.84,.92,.78),vec3(1.14,1.06,1.),hs(seed,17.3))*mix(.24,1.,iB.y>.5&&iB.y<1.5?1.:smoothstep(3.,34.,dist)); // close by, the backdrop is only the dark between the stems
float front=step(.6,iB.y)*step(iB.y,1.4); pC*=1.+front*.7*(1.-smoothstep(.15,.6,yy)); // the front row stands in the light down to the water
vFx=vec4(.75*smoothstep(.45,.75,yy),mix(mix(.55,.92,front),1.,smoothstep(.1,.8,yy))*mix(mix(.35,1.,smoothstep(4.,16.,dist)),1.,front),0.,0.);
#ifdef USE_MAP
vMapUv=vec2((floor(hs(seed,71.3)*3.999)+(hs(seed,5.7)>.5?uv.x:1.-uv.x)*.994+.003)*.25,yy);
#endif
#ifdef FADE
vFade=iB.y>.5&&iB.y<1.5?grow:1.;
#endif`,
  // everything else: iB = (yaw, tilt, colour mix 0..1 towards uAlt, seed). aK.x = sway in metres at size 1
  plant: /* glsl */`
float seed=iB.w, s=iA.w, dist=distance(iA.xyz,uCam)/uZoom, far=uRange*(.35+.65*hs(seed,91.7)); s*=1.-smoothstep(.8,1.,dist/far);
float c=cos(iB.x), sn=sin(iB.x); vec3 q=position*s, pN=normal; q.x+=q.y*iB.y; q=vec3(c*q.x+sn*q.z,q.y,-sn*q.x+c*q.z); pN=vec3(c*pN.x+sn*pN.z,pN.y,-sn*pN.x+c*pN.z);
q.xz+=windAt(iA.xz,seed,uTime)*aK.x*iA.w*uSway; vec3 P=iA.xyz+q; float b=.84+.32*hs(seed,17.3); vec3 pC=mix(vec3(1),uAlt,iB.z)*vec3(b*(.94+.12*hs(seed,5.1)),b,b*.95);
vFx=vec4(uTrans,mix(.45,1.,smoothstep(0.,.45,position.y)),aK.y,0.);`,
  // floating: iB = (yaw, tilt, colour mix, seed); rides the ripples
  float: /* glsl */`
float seed=iB.w, s=iA.w, dist=distance(iA.xyz,uCam)/uZoom, far=uRange*(.35+.65*hs(seed,91.7)); s*=1.-smoothstep(.85,1.,dist/far);
float c=cos(iB.x), sn=sin(iB.x); vec3 q=position*s, pN=normal; float rr=aK.x, curl=max(0.,hs(seed,41.)-.62)*uCurl; q.y+=curl*s*rr*rr*max(0.,position.x*cos(seed*40.)+position.z*sin(seed*40.)-.35);
q=vec3(c*q.x+sn*q.z,q.y,-sn*q.x+c*q.z); pN=vec3(c*pN.x+sn*pN.z,pN.y,-sn*pN.x+c*pN.z); vec2 p=iA.xz+q.xz*.8; float t=uTime*uWaves;
vec2 tl=vec2(cos(p.x*1.9+t*1.3+seed*3.),cos(p.y*2.3-t*1.1+seed*5.))*.016+vec2(iB.y,-iB.y)*.5; q.y+=dot(tl,q.xz)+.004*sin(iA.x*.9+t*1.1)+.003*sin(iA.z*1.3-t*.9); pN=normalize(pN+vec3(-tl.x,0,-tl.y)*2.5);
q.xz+=vec2(sin(t*.31+seed*70.),cos(t*.27+seed*50.))*.02; vec3 P=iA.xyz+q; float b=.7+.5*hs(seed,17.3); vec3 pC=vec3(b*(.86+.3*hs(seed,5.1)),b,b*.95); pC=mix(pC,uAlt*b,aK.y>.5?1.-iB.z:iB.z*(1.-uPetal)); if(aK.y>.5&&iB.z>.5) pC=vec3(b*.5+.5);
vFx=vec4(uTrans,uPetal>.5?1.:mix(.7,1.,rr),0.,0.);`,
};

const LIGHT = /* glsl */`#include <lights_physical_pars_fragment>
varying vec4 vFx;
void RE_Direct_Leaf(const in IncidentLight L,const in vec3 p,const in vec3 n,const in vec3 v,const in vec3 cn,const in PhysicalMaterial m,inout ReflectedLight r){
 IncidentLight l=L; l.color*=mix(.35,1.,vFx.y);
#ifdef LITE
 r.directDiffuse+=l.color*saturate(dot(n,l.direction))*RECIPROCAL_PI*m.diffuseColor;
#else
 RE_Direct_Physical(l,p,n,v,cn,m,r);
#endif
 float back=saturate(.35-.65*dot(n,L.direction)), thru=pow(saturate(-dot(v,L.direction)),7.); // light coming through the leaf
 r.directDiffuse+=l.color*RECIPROCAL_PI*m.diffuseColor*vec3(.86,1.16,.42)*vFx.x*(back*.6+thru*2.2);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
`;
// foliage hides shadow-edge detail: four taps instead of three's soft filter
const SHADOW = /* glsl */`#include <shadowmap_pars_fragment>
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
float shadowLite(sampler2D m,vec2 z,float k,float bias,float rad,vec4 c){ c.xyz/=c.w; c.z+=bias; if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.;
 vec2 t=c.xy*z-.5, f=fract(t), e=1./z, b=(floor(t)+.5)*e; return mix(1.,mix(mix(texture2DCompare(m,b,c.z),texture2DCompare(m,b+vec2(e.x,0.),c.z),f.x),mix(texture2DCompare(m,b+vec2(0.,e.y),c.z),texture2DCompare(m,b+e,c.z),f.x),f.y),k); }
#define getShadow shadowLite
#endif
`;
const uniforms = o => ({ ...FU, uFace: o.depth ? sunFace : FU.uCam, uRange: o.range || (o.range = { value: 60 }), uAlt: { value: new THREE.Vector3(...(o.alt || [1, 1, 1])) }, uSway: { value: o.sway ?? 1 }, uTrans: { value: o.trans ?? 0.4 }, uCurl: { value: o.curl ?? 0 }, uPetal: { value: o.petal ?? 0 } });
const EXTRA = 'uniform float uRange,uSway,uTrans,uCurl,uPetal; uniform vec3 uAlt;\n#ifdef FADE\nvarying float vFade;\n#endif\n';

// Lean version of the soft plants: sun, sky and mist are worked out per corner; a pixel only looks up its texture and the shadow map.
const LEAN_VERT = /* glsl */`
{ vec3 N=normalize(pN), V=normalize(cameraPosition-P), l=uSunColor*mix(.35,1.,vFx.y)*RECIPROCAL_PI; float d=dot(N,uSunDir), back=saturate(.35-.65*d), thru=pow(saturate(-dot(V,uSunDir)),7.);
 vSun=l*(saturate(d)+vec3(.86,1.16,.42)*vFx.x*(back*.6+thru*2.2));
 vSky=1.35*vFx.y*(mix(fogDensity[13].rgb,fogDensity[12].rgb,.5*N.y+.5)*RECIPROCAL_PI+skyLight(N,fogDensity)*fogDensity[12].w); }
`;
function leanFragment(o) {
  return `varying mediump vec4 vFx; varying mediump vec3 vSun,vSky; uniform float uCut;
#ifdef FADE
varying mediump float vFade;
#endif
#include <common>
#include <packing>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
${o.vert === 'card' ? '' : SHADOW}
void main(){ vec4 diffuseColor=vec4(1.);
${o.map ? `diffuseColor=mix(texture2D(map,vMapUv),vec4(1.),step(.5,vFx.z));${o.fade ? 'diffuseColor.a*=smoothstep(0.,1.,vFade);' : ''}` : ''}
${o.cut ? `if(diffuseColor.a<uCut*${(o.cut * 0.7).toFixed(3)}) discard;
#ifdef ALPHA_TO_COVERAGE
diffuseColor.a=smoothstep(${(o.cut * 0.45).toFixed(3)},${(o.cut * 2).toFixed(3)},diffuseColor.a);
#endif` : ''}
diffuseColor.rgb*=vColor; diffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,vec3(.4,.5,.1))*vec3(1.6,1.12,.62),vFx.w);
float lit=1.;
${o.vert === 'card' ? '' : `#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
if(receiveShadow){ DirectionalLightShadow q=directionalLightShadows[0]; lit=getShadow(directionalShadowMap[0],q.shadowMapSize,q.shadowIntensity,q.shadowBias,q.shadowRadius,vDirectionalShadowCoord[0]); }
#endif`}
gl_FragColor=vec4(diffuseColor.rgb*(vSun*lit+vSky),diffuseColor.a);
#include <fog_fragment>
}`;
}

// o: { vert, map, cut, rough, alt, sway, trans, curl, range:{value}, soft: keep normals as given on back faces, under: tint of the underside, vein: aK.y runs along the leaf, one side vein per unit, side }
export function plantMaterial(o) {
  const m = new THREE.MeshStandardMaterial({ map: o.map || null, roughness: o.rough ?? 0.8, metalness: 0, side: o.side ?? THREE.DoubleSide, vertexColors: true, envMapIntensity: o.env ?? 1 });
  if (o.cut) { m.alphaTest = o.cut; m.alphaToCoverage = true; }
  if (o.fade) m.defines = { ...m.defines, FADE: '' };
  const un = uniforms(o);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, un);
    if (o.soft && LEAN.on) {
      Object.assign(s.uniforms, { uSunDir: U.uSunDir, uSunColor: U.uSunColor });
      s.vertexShader = COMMON + EXTRA + s.vertexShader.replace('#include <beginnormal_vertex>', VERT[o.vert] + '\nvColor.rgb*=pC; vec3 objectNormal=pN;').replace('#include <begin_vertex>', 'vec3 transformed=P;')
        .replace('#include <fog_pars_vertex>', '#include <fog_pars_vertex>\nuniform vec3 uSunDir,uSunColor; varying vec3 vSun,vSky;\n' + SKY_LIGHT).replace('#include <fog_vertex>', '#include <fog_vertex>\n' + LEAN_VERT);
      s.fragmentShader = leanFragment(o); return;
    }
    s.vertexShader = COMMON + EXTRA + s.vertexShader.replace('#include <beginnormal_vertex>', VERT[o.vert] + '\nvColor.rgb*=pC; vec3 objectNormal=pN;').replace('#include <begin_vertex>', 'vec3 transformed=P;');
    let f = 'uniform float uCut;\n' + (o.fade ? '#ifdef FADE\nvarying float vFade;\n#endif\n' : '') + s.fragmentShader.replace('#include <lights_physical_pars_fragment>', LIGHT).replace('#include <shadowmap_pars_fragment>', SHADOW);
    if (o.map) f = f.replace('#include <map_fragment>', `vec4 tx=texture2D(map,vMapUv); tx=mix(tx,vec4(1.),step(.5,vFx.z)); diffuseColor*=tx;${o.fade ? 'diffuseColor.a*=smoothstep(0.,1.,vFade);' : ''}`);
    f = f.replace('#include <color_fragment>', `diffuseColor.rgb*=vColor; diffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,vec3(.4,.5,.1))*vec3(1.6,1.12,.62),vFx.w);${o.vein ? 'float fw=fwidth(vFx.z), vv=abs(fract(vFx.z+.5)-.5)*2.; diffuseColor.rgb*=1.+(vec3(.55,.42,.3)*smoothstep(.80,.97,vv)-.16*smoothstep(.45,.80,vv))*(1.-smoothstep(.12,.4,fw));' : ''}${o.under ? `if(!gl_FrontFacing) diffuseColor.rgb*=vec3(${o.under});` : ''}`);
    if (o.soft) f = '#define LITE\n' + f.replace('#include <lights_fragment_maps>', '#ifdef USE_ENVMAP\niblIrradiance+=getIBLIrradiance(geometryNormal);\n#endif').replace('#include <lights_fragment_end>', 'reflectedLight.indirectDiffuse+=1.35*(irradiance+iblIrradiance)*BRDF_Lambert(material.diffuseColor);').replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;');
    if (o.cut) f = f.replace('#include <alphatest_fragment>', `if(diffuseColor.a<uCut*${(o.cut * 0.7).toFixed(3)}) discard;\n#ifdef ALPHA_TO_COVERAGE\ndiffuseColor.a=smoothstep(${(o.cut * 0.45).toFixed(3)},${(o.cut * (o.crisp ? 1.3 : 2)).toFixed(3)},diffuseColor.a);\n#endif`); // soft coverage: distant threads melt into a haze instead of clotting
    f = f.replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vFx.y; reflectedLight.indirectSpecular*=vFx.y*vFx.y;');
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'flora' + [o.vert, !!o.map, !!o.soft, o.under, !!o.fade, !!o.vein, LEAN.on].join();
  return m;
}
export function plantDepth(o) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: o.map || null, side: THREE.DoubleSide }); if (o.cut) m.alphaTest = o.cut;
  const un = uniforms({ ...o, depth: true });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, un); s.vertexShader = COMMON + EXTRA + s.vertexShader.replace('#include <begin_vertex>', VERT[o.vert].replace(/\bnormal\b/g, 'vec3(0,1,0)') + '\nvec3 transformed=P;'); s.fragmentShader = 'varying vec4 vFx;\n' + s.fragmentShader; if (o.map) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 tx=texture2D(map,vMapUv); diffuseColor*=mix(tx,vec4(1.),step(.5,vFx.z));'); };
  m.customProgramCacheKey = () => 'floraDepth' + [o.vert, !!o.map].join();
  return m;
}
// Unlit pass used once at start-up to photograph the detailed papyrus into the far-away impostors
export function bakeMaterial(map) {
  const still = { ...FU, uTime: { value: 0 }, uWind: { value: new THREE.Vector3(1, 0, 0) }, uCam: { value: new THREE.Vector3(0, 0, 0) }, uPx: { value: 0 }, uFace: FU.uCam, map: { value: map }, uBall: { value: 0 } };
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: still, vertexShader: COMMON + 'attribute vec3 color; varying vec2 vU; varying vec3 vC,vN; uniform float uBall; void main(){' + VERT.near.replace('if(aK.y<.5){ float r', 'if(uBall>0.) R=uBall; if(aK.y<.5){ float r') + 'vU=uv; vC=color*pC; vN=pN; gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}',
    fragmentShader: `varying vec4 vFx; varying vec2 vU; varying vec3 vC,vN; uniform sampler2D map; void main(){ vec4 t=mix(texture2D(map,vU),vec4(1.),step(.5,vFx.z)); if(t.a<.42) discard; vec3 c=t.rgb*vC; c=mix(c,dot(c,vec3(.4,.5,.1))*vec3(1.6,1.12,.62),vFx.w)*vFx.y; gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.);}` });
}
