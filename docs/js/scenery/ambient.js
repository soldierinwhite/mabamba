// Small life that keeps the swamp breathing: dragonflies, butterflies, midges, dust, fireflies, flocks, swallows,
// a weaver colony over the water, a hovering pied kingfisher and jumping fish. Insects move on the GPU, birds on the CPU.
import * as THREE from 'three';
import { U, rng, lerp, clamp, smooth, damp, angleDelta, noise2, quality } from '../shared.js';
import { Geo, V, curve } from './geo.js';
import { patch, WIND } from './mats.js';
import * as T from './trees.js';

const TAU = Math.PI * 2, fogU = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
const RAND = 'vec3 rnd(float n){return fract(sin(vec3(n,n+1.7,n+4.3)*vec3(12.9898,78.233,37.719))*vec3(43758.5,22578.1,19642.3))*2.-1.;}\n';
const PV = '\n#include <fog_pars_vertex>\n', FV = '\n#include <fog_vertex>\n', PF = '\n#include <fog_pars_fragment>\n', FF = '\n#include <fog_fragment>\n';
const LIT = 'uniform vec3 uSunDir,uSunColor,uSkyColor;vec3 lit(vec3 c,vec3 n){return c*(uSkyColor*(.75+.25*n.y)+uSunColor*(max(dot(n,uSunDir),0.)*.32+.05));}\n';

export function createAmbient(ctx) {
  const { q, add, mat, layout, root, camera, view, detail } = ctx, { shore, height, zoneAt, LAGOONS, WORLD } = layout, r = rng(777), cam = camera.position, LIGHT = { uSunDir: U.uSunDir, uSunColor: U.uSunColor, uSkyColor: U.uSkyColor }, updates = [];
  const px = { value: 540 }, sz2 = new THREE.Vector2();
  const visibleIf = (o, on) => { o.visible = on; };
  const sound = (n, p, v) => { try { globalThis.game?.sound?.play?.(n, p, v); } catch { } };

  /* Homes are spread over the whole map; only the nearest few are drawn. The list is refreshed when the player has moved. */
  function pool(homes, n, attr, reach) { const d = homes.map(h => ({ h, d: 0 })), at = V(1e9, 0, 0); return force => { if (!force && at.distanceToSquared(cam) < 20) return; at.copy(cam); for (const e of d) e.d = (e.h[0] - cam.x) ** 2 + (e.h[2] - cam.z) ** 2; d.sort((a, b) => a.d - b.d); let c = 0; for (; c < n && c < d.length && d[c].d < reach * reach; c++) attr.array.set(d[c].h, c * 4); attr.needsUpdate = true; return c; }; }
  const scatter = (n, test, y) => { const o = []; for (let i = 0; i < n * 60 && o.length < n; i++) { const x = lerp(-WORLD, WORLD, r()), z = lerp(-WORLD, WORLD, r()); if (test(x, z, shore(x, z))) o.push([x, y(x, z), z, r()]); } return o; };
  const instanced = (geo, n) => { const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const h = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('home', h); g.instanceCount = 0; return [g, h]; };

  // ---- dragonflies: hover, dart, hover ----
  {
    const n = quality.lite ? 5 : [10, 18, 30][q], body = new Geo(), wings = new Geo(), K = [.012, .012, .014];
    body.tube([V(0, 0, .010), V(0, .001, .001), V(0, 0, -.008), V(0, -.001, -.030), V(0, -.0005, -.047), V(0, 0, -.050)], [.0028, .0040, .0030, .0014, .0018, .0006], { sides: 6, col: (u, t) => t < .35 ? [.05, .16, .20] : (t * 14 % 1 < .3 ? K : [.02, .30, .55]) });
    body.loft(7, 5, (u, v, o) => { const p = (v - .5) * Math.PI; o.set(Math.cos(p) * Math.cos(u * TAU) * .0042, Math.sin(p) * .003, .0125 + Math.cos(p) * Math.sin(u * TAU) * .003); }, { col: [.10, .24, .10] });
    for (const s of [1, -1]) for (const [z, l, w, id] of [[.004, .037, .0085, 1], [-.003, .035, .0105, -1]]) { const R = []; for (let i = 0; i <= 5; i++) { const t = i / 5, c = z + t * .006 * id, h = w * Math.sin(Math.PI * Math.pow(lerp(.10, .97, t), .8)) * .5; R.push([V(s * (.002 + t * l), .003, c - h), V(s * (.002 + t * l), .003, c + h)]); } wings.strip(R, { moss: t => id * (.02 + t), nrm: V(0, 1, 0), u: [0, 1], v: [0, 1] }); }
    const MOVE = RAND + `attribute vec4 home;attribute float aux;uniform float uTime;varying vec3 vN,vP;varying vec2 vUv;
void main(){float per=2.1+home.w*2.2,k=uTime/per+home.w*97.,i=floor(k),f=fract(k),s=home.w*571.;vec3 a=rnd(i*1.37+s),b=rnd((i+1.)*1.37+s),c=rnd((i-1.)*1.37+s);
 float e=smoothstep(0.,.24,f);vec3 off=mix(a,b,e)*vec3(1.5,.28,1.5);off+=.018*vec3(sin(uTime*3.1+s),sin(uTime*4.3+s*2.),cos(uTime*2.7+s));
 vec2 d0=a.xz-c.xz,d1=b.xz-a.xz;float turn=smoothstep(-.02,.06,f);vec2 d=normalize(mix(normalize(d0),normalize(d1),turn)+1e-4);float pit=-.35*sin(e*3.1416);
 vec3 p=position;vUv=uv;if(aux!=0.){float w=abs(aux),fl=.55*sin(uTime*163.+sign(aux)*1.4+s);p.y+=abs(p.x)*fl*w;}
 p*=1.55;p=vec3(p.x,p.y*cos(pit)-p.z*sin(pit),p.y*sin(pit)+p.z*cos(pit));vec3 q=vec3(p.x*d.y+p.z*d.x,p.y,-p.x*d.x+p.z*d.y),n=vec3(normal.x*d.y+normal.z*d.x,normal.y,-normal.x*d.x+normal.z*d.y);
 vN=n;vP=home.xyz+off+q;vCol=color;vec4 mvPosition=viewMatrix*vec4(vP,1.);gl_Position=projectionMatrix*mvPosition;`;
    const homes = scatter([200, 300, 420][q], (x, z, s) => s < -.7 && s > -6, () => lerp(.35, .95, r())), VS = 'attribute vec3 color;varying vec3 vCol;\n' + PV + MOVE + FV + '}';
    const [g1, h1] = instanced(body.build(), n), [g2] = instanced(wings.build(), n); g2.setAttribute('home', h1); const fill = pool(homes, n, h1, 40);
    const m1 = new THREE.Mesh(g1, new THREE.ShaderMaterial({ fog: true, uniforms: { ...fogU(), ...LIGHT, uTime: U.uTime }, vertexShader: VS, fragmentShader: PF + LIT + 'varying vec3 vN,vP,vCol;void main(){vec3 n=normalize(vN),e=normalize(cameraPosition-vP);float sp=pow(max(dot(n,normalize(e+uSunDir)),0.),40.);gl_FragColor=vec4(lit(vCol,n)+uSunColor*sp*.35,1.);' + FF + '}' }));
    const m2 = new THREE.Mesh(g2, new THREE.ShaderMaterial({ fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...fogU(), ...LIGHT, uTime: U.uTime }, vertexShader: VS, fragmentShader: PF + LIT + `varying vec3 vN,vP,vCol;varying vec2 vUv;void main(){vec3 e=normalize(cameraPosition-vP),n=normalize(vN);float c=abs(dot(n,e));vec3 iri=.5+.5*cos(6.283*(c*1.6+vUv.y*.7+vec3(0.,.33,.67)));
 float vein=max(smoothstep(.75,1.,abs(fract(vUv.y*9.)-.5)*2.),smoothstep(.7,1.,abs(fract(vUv.x*5.)-.5)*2.)),st=smoothstep(.86,.90,vUv.y)*step(vUv.y,.97)*step(.6,vUv.x),sp=pow(max(dot(reflect(-e,n),uSunDir),0.),12.);
 gl_FragColor=vec4(uSkyColor*(.35+iri*.55)+uSunColor*(iri*.10+sp*.6)*(1.-st),clamp(.16+.30*vein+st*.8+sp*.4,0.,.9));if(st>.5)gl_FragColor.rgb*=.12;` + FF + '}' }));
    for (const m of [m1, m2]) { m.frustumCulled = false; m.layers.set(1); root.add(m); }
    updates.push((dt, t, env) => { const day = env.hour > 6.6 && env.hour < 18.9; visibleIf(m1, day); visibleIf(m2, day); const c = day ? fill() : undefined; if (c !== undefined) g1.instanceCount = g2.instanceCount = c; });
  }

  // ---- butterflies: African monarchs and a few pale grass butterflies ----
  {
    const n = quality.lite ? 5 : [8, 14, 24][q], c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    const half = (ox, a, b, edge, spot) => { x.save(); x.translate(ox, 0); // one wing pair, body at the left, head up
      const fore = () => { x.beginPath(); x.moveTo(2, 58); x.bezierCurveTo(30, 18, 82, 2, 120, 6); x.bezierCurveTo(126, 18, 112, 44, 92, 60); x.bezierCurveTo(60, 72, 24, 70, 2, 62); }, hind = () => { x.beginPath(); x.moveTo(2, 58); x.bezierCurveTo(40, 54, 86, 58, 92, 82); x.bezierCurveTo(88, 110, 58, 124, 34, 118); x.bezierCurveTo(14, 104, 4, 80, 2, 62); };
      hind(); x.fillStyle = edge; x.fill(); x.save(); x.clip(); x.translate(4, 60); x.scale(.86, .86); x.translate(-4, -58); hind(); x.fillStyle = b; x.fill(); x.restore(); fore(); x.fillStyle = edge; x.fill(); x.save(); x.clip(); x.translate(2, 58); x.scale(.93, .86); x.translate(-2, -56); fore(); x.fillStyle = a; x.fill(); if (spot) { x.setTransform(1, 0, 0, 1, ox, 0); x.fillStyle = edge; x.beginPath(); x.moveTo(74, 0); x.lineTo(128, 0); x.lineTo(128, 60); x.lineTo(92, 46); x.fill(); x.fillStyle = '#f5efe2'; for (const [u, v, s] of [[84, 14, 6], [90, 23, 6], [94, 33, 5], [108, 13, 3], [112, 22, 3], [106, 38, 2.5]]) { x.beginPath(); x.ellipse(u, v, s * 1.5, s * .8, -.6, 0, 7); x.fill(); } } x.restore();
      x.strokeStyle = spot ? 'rgba(50,20,5,.55)' : 'rgba(120,120,90,.35)'; x.lineWidth = 1.2; for (const [u, v] of [[70, 20], [92, 38], [88, 56], [78, 78], [62, 100], [38, 110]]) { x.beginPath(); x.moveTo(6, 60); x.quadraticCurveTo(u * .5, v * .5 + 28, u, v); x.stroke(); }
      if (spot) { x.fillStyle = '#f5efe2'; for (const [u, v] of [[86, 84], [82, 98], [72, 108], [58, 116], [42, 116]]) { x.beginPath(); x.arc(u, v, 1.8, 0, 7); x.fill(); } } x.restore(); };
    half(0, '#d8761c', '#cf6a18', '#1a120c', true); half(128, '#f1edcf', '#efe6ae', '#8d8a66', false); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    const g = new Geo(); for (const s of [1, -1]) g.strip([[V(0, .001, -.026), V(s * .042, .001, -.026)], [V(0, .001, .026), V(s * .042, .001, .026)]], { u: [.005, .495], nrm: V(0, 1, 0), moss: 1 }); g.tube([V(0, 0, .014), V(0, 0, .004), V(0, 0, -.016)], [.0012, .0024, .0009], { sides: 5, col: [.02, .016, .012], moss: 0 });
    const homes = scatter([140, 220, 320][q], (a, b, s) => { const z = zoneAt(a, b); return z === 'meadow' ? s > 0 && s < 24 : z === 'landing' ? s > .5 : z === 'forest' ? s < 6 && s > -2 : s > -2.5 && s < 0; }, (a, b) => Math.max(0, height(a, b)) + lerp(.7, 1.7, r())), [ig, h] = instanced(g.build(), n), fill = pool(homes, n, h, 34);
    const m = new THREE.Mesh(ig, new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide, uniforms: { ...fogU(), ...LIGHT, ...WIND, tMap: { value: tx } }, vertexShader: 'attribute vec4 home;attribute float aux;uniform float uTime;uniform vec3 uWind;varying vec2 vUv;varying vec3 vN,vP;varying float vB;\n' + PV + `
vec3 path(float t,float s){return vec3(sin(t*.43+s)*1.9+sin(t*1.13+s*2.)*.8,sin(t*.9+s*3.)*.32+sin(t*2.3+s)*.14,cos(t*.37+s*1.7)*1.9+cos(t*1.31+s)*.8);}
void main(){float s=home.w*91.,t=uTime*(.75+home.w*.5),gl=smoothstep(.2,.7,sin(t*.8+s*4.)),fp=uTime*(13.+home.w*4.)+s;vec3 c=home.xyz+path(t,s),d=path(t+.08,s)-path(t,s);c.y+=.05*sin(fp+1.6)*(1.-gl);
 float a=mix(sin(fp)*1.15+.25,.42+.1*sin(uTime*3.),gl);vec3 p=position*(.95+.3*fract(s)),n=vec3(0.,1.,0.);if(aux>.5){float sg=p.x<0.||(p.x==0.&&uv.x<0.)?-1.:1.,x=abs(p.x);p.x=sg*x*cos(a);p.y+=x*sin(a);n=vec3(-sg*sin(a),cos(a),0.);}
 vec2 e=normalize(d.xz+1e-4);p=vec3(p.x*e.y+p.z*e.x,p.y,-p.x*e.x+p.z*e.y);vN=vec3(n.x*e.y,n.y,-n.x*e.x);vB=aux;vUv=vec2(uv.x+step(.72,fract(home.w*7.3))*.5,uv.y);vP=c+p;
 vec4 mvPosition=viewMatrix*vec4(vP,1.);gl_Position=projectionMatrix*mvPosition;` + FV + '}', fragmentShader: PF + LIT + `uniform sampler2D tMap;varying vec2 vUv;varying vec3 vN,vP;varying float vB;void main(){vec3 n=normalize(vN),e=normalize(cameraPosition-vP);if(dot(n,e)<0.)n=-n;vec4 c=vB>.5?texture2D(tMap,vUv):vec4(.015,.012,.01,1.);if(c.a<.5)discard;
 vec3 o=lit(c.rgb,n);if(dot(n,uSunDir)<0.)o+=c.rgb*uSunColor*.16*-dot(n,uSunDir);gl_FragColor=vec4(o,1.);` + FF + '}' }));
    m.frustumCulled = false; m.layers.set(1); root.add(m); updates.push((dt, t, env) => { const day = env.hour > 7 && env.hour < 18.4; m.visible = day; const k = day ? fill() : undefined; if (k !== undefined) ig.instanceCount = k; });
  }

  const points = (n, attrs, mat, layer = 1) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); for (const k in attrs) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(attrs[k][0]), attrs[k][1])); const p = new THREE.Points(g, mat); p.frustumCulled = false; p.layers.set(layer); root.add(p); return p; };
  const R4 = n => Array.from({ length: n * 4 }, () => r());

  // ---- dust and pollen drifting round the boat, bright against the sun ----
  if (!quality.lite) {
    const n = [110, 240, 400][q], u = { ...fogU(), ...LIGHT, ...WIND, uPx: px, uA: { value: 1 } };
    const p = points(n, { s: [R4(n), 4] }, new THREE.ShaderMaterial({ fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, defines: { FOG_ADDITIVE: 1 }, uniforms: u, vertexShader: 'attribute vec4 s;uniform float uTime,uPx;uniform vec3 uWind;varying float vA;\nuniform vec3 uSunDir;' + PV + `void main(){vec3 B=vec3(16.,4.2,16.),c=cameraPosition;c.y=2.2;vec3 w=s.xyz*B+vec3(uWind.x,0.,uWind.y)*uTime*(.10+.12*s.w)+vec3(sin(uTime*.31+s.w*40.),sin(uTime*.23+s.x*50.)*.6,cos(uTime*.27+s.y*30.))*.35;
 w=mod(w-c+B*.5,B)-B*.5+c;vec4 mvPosition=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mvPosition;float d=-mvPosition.z,z=(.0035+.006*s.w*s.w)*uPx*projectionMatrix[1][1]/max(d,.1);gl_PointSize=clamp(z,1.4,14.);
 float g=max(dot(normalize(w-cameraPosition),uSunDir),0.);vA=(.03+.9*pow(g,6.))*min(1.,z/1.4)*smoothstep(.5,1.6,d)*smoothstep(8.,4.5,length(w-c))*(.6+.4*sin(uTime*(1.+s.y*2.)+s.x*60.));` + FV + '}', fragmentShader: PF + 'uniform vec3 uSunColor;uniform float uA;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(uSunColor*vec3(1.,.93,.75)*vA*uA*.22*smoothstep(1.,.1,d),1.);' + FF + '}' }));
    updates.push((dt, t, env) => { u.uA.value = 1 - U.uNight.value; p.visible = u.uA.value > .05; });
  }
  // ---- midges: dancing columns over the water in the low sun ----
  if (!quality.lite) {
    const k = 5, n = [24, 50, 80][q] * k, a = R4(n), id = Array.from({ length: n }, (_, i) => i % k), C = Array.from({ length: k }, () => new THREE.Vector4()), homes = scatter(260, (x, z, s) => s < -.8 && s > -2.6, () => lerp(1.3, 2.1, r())), u = { ...fogU(), ...LIGHT, uTime: U.uTime, uPx: px, uC: { value: C }, uA: { value: 0 } };
    const p = points(n, { s: [a, 4], id: [id, 1] }, new THREE.ShaderMaterial({ fog: true, transparent: true, depthWrite: false, uniforms: u, vertexShader: `attribute vec4 s;attribute float id;uniform float uTime,uPx;uniform vec4 uC[${k}];uniform vec3 uSunDir;varying float vA,vG;\n` + PV + `void main(){vec4 c=uC[int(id+.5)];float t=uTime*(1.6+s.w*1.8);vec3 o=vec3(sin(t*1.7+s.x*60.)*sin(t*.41+s.y*20.),sin(t*2.9+s.y*50.)*.6+sin(t*.6+s.z*30.)*.8,cos(t*1.9+s.z*60.)*sin(t*.53+s.x*20.));o*=vec3(.42,.62,.42)*(.4+.9*s.w);
 vec3 w=c.xyz+o;vec4 mvPosition=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mvPosition;float z=.0075*uPx*projectionMatrix[1][1]/max(-mvPosition.z,.2);gl_PointSize=clamp(z,1.5,9.);vA=min(1.,z/1.5)*c.w;vG=pow(max(dot(normalize(w-cameraPosition),uSunDir),0.),3.);` + FV + '}', fragmentShader: PF + LIT + 'uniform float uA;varying float vA,vG;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(uSkyColor*.10,uSunColor*.42,vG),smoothstep(1.,.35,d)*vA*uA*(.45+.5*vG));' + FF + '}' }));
    const at = V(1e9, 0, 0); updates.push((dt, t, env) => { const h = env.hour, w = Math.max(smooth(5.9, 6.3, h) * (1 - smooth(8, 9, h)), smooth(16.6, 17.4, h) * (1 - smooth(19, 19.5, h))); u.uA.value = w; p.visible = w > .02; if (!p.visible || at.distanceToSquared(cam) < 30) return; at.copy(cam); homes.sort((a, b) => (a[0] - cam.x) ** 2 + (a[2] - cam.z) ** 2 - (b[0] - cam.x) ** 2 - (b[2] - cam.z) ** 2); C.forEach((c, i) => { const h = homes[i * 2]; c.set(h[0], h[1], h[2], 1); }); });
  }
  // ---- fireflies: slow soft pulses over the papyrus and the water ----
  {
    const n = [1500, 3200, 5200][q], hs = scatter(n, (x, z, s) => s > -3 && s < 6 && noise2(x * .06 + 40, z * .06) > .28 + .3 * r(), (x, z) => { const s = shore(x, z); return s < 0 ? lerp(.3, 2.6, r()) : r() < .6 ? lerp(4.0, 5.6, r()) : lerp(.6, 3.5, r()); }), u = { ...fogU(), uTime: U.uTime, uPx: px, uA: { value: 0 } };
    const p = points(hs.length, { h: [hs.flat(), 4] }, new THREE.ShaderMaterial({ fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, defines: { FOG_ADDITIVE: 1 }, uniforms: u, vertexShader: 'attribute vec4 h;uniform float uTime,uPx,uA;varying float vB;\n' + PV + `void main(){float s=h.w*311.,t=uTime*(.8+.4*fract(s));vec3 w=h.xyz+vec3(sin(t*.37+s)+.4*sin(t*.91+s*2.),.35*sin(t*.53+s*3.),cos(t*.33+s*1.3)+.4*cos(t*.83+s))*.7;
 float k=fract(uTime*(.16+.10*fract(s*1.7))+fract(s*3.1)+.12*sin(h.x*.09+h.z*.07));vB=smoothstep(0.,.07,k)*smoothstep(.34,.10,k)*(.75+.25*sin(k*50.))*uA*smoothstep(fract(s*5.3)*.9,fract(s*5.3)*.9+.1,uA);
 vec4 mvPosition=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*mvPosition;float d=max(-mvPosition.z,.3),z=.20*uPx*projectionMatrix[1][1]/d;gl_PointSize=vB<.004?0.:clamp(z,10.,90.);vB*=min(1.,z/10.+.35)*smoothstep(.4,1.5,d);if(vB<.004)gl_Position=vec4(2.,2.,2.,1.);` + FV + '}', fragmentShader: PF + 'varying float vB;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float c=exp(-d*d*13.);gl_FragColor=vec4((mix(vec3(.55,1.,.10),vec3(1.,1.,.45),c)*c*7.+vec3(.45,1.,.08)*exp(-d*d*4.)*.32*(1.-d))*vB,1.);' + FF + '}' }), 0);
    p.renderOrder = 6; updates.push((dt, t, env) => { u.uA.value = smooth(19.15, 20.0, env.hour) + (1 - smooth(5.9, 6.2, env.hour)) * .5; p.visible = u.uA.value > .01; });
  }

  // ---- birds: one light mesh a kind, wings bent in the vertex shader ----
  const birdMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, side: THREE.DoubleSide }), 'bird', { pars: 'attribute float aux;attribute vec2 flap;', vert: `if(aux>0.){float sg=transformed.x<0.?-1.:1.,x=abs(transformed.x),fo=flap.y,a=flap.x*(.75+.45*aux)*(1.-fo);x*=mix(1.,.20,fo);transformed.z-=fo*aux*.55*abs(position.x);transformed.x=sg*(x*cos(a)+fo*.006);transformed.y+=x*sin(a)-fo*aux*.012;}` });
  /* o: { L body length, B body radius, span, chord, sweep, tail, neck, bill, cols:{ back, belly, wing, tip, head, bill, tail } } */
  function birdGeo(o) {
    const g = new Geo(), c = o.cols, zz = t => lerp(-.46, .5, t) * o.L, F = o.fine ? 1 : 0, N = F ? 24 : 13, hc = .895, hw = Math.max(.09, o.head / o.L * .95);
    g.loft(F ? 16 : 10, N, (u, v, p) => { const a = u * TAU, R = o.B * Math.pow(Math.sin(Math.PI * Math.pow(v, .8) * .96 + .04), .8) * lerp(1, o.neck ? .45 : 1, smooth(.62, .9, v)), hd = o.head * Math.sqrt(Math.max(0, 1 - ((v - hc) / hw) ** 2)); p.set(Math.cos(a) * Math.max(R, hd), Math.sin(a) * Math.max(R, hd) * .95 + (o.rise || 0) * smooth(.6, .95, v), zz(v)); }, { col: (u, v) => v > hc - hw * .7 ? (Math.sin(u * TAU) > (o.mask ?? 2) ? c.head : c.face || c.head) : Math.sin(u * TAU) > -.15 ? c.back : c.belly, dir: -1 });
    g.tube([V(0, (o.rise || 0), zz(.97)), V(0, (o.rise || 0) - .002, zz(1) + o.bill)], [o.head * .5, .001], { sides: 5, col: c.bill });
    if (o.eye) for (const s of [1, -1]) g.loft(8, 5, (u, v, p) => { const a = (v - .5) * Math.PI, R = o.head * .17; p.set(s * (o.head * .86 + Math.sin(a) * R * .6), (o.rise || 0) + o.head * .28 + Math.cos(a) * Math.cos(u * TAU) * R, zz(hc + .02) + Math.cos(a) * Math.sin(u * TAU) * R); }, { col: o.eye, dir: s });
    for (const s of [1, -1]) { const R = [], WN = F ? 12 : 6; for (let i = 0; i <= WN; i++) { const t = i / WN, x = o.B * .6 + t * (o.span / 2 - o.B * .6), le = .14 * o.L - o.sweep * Math.pow(t, 1.5) + .06 * o.span * Math.sin(t * 3.1) * .5, ch = o.chord * lerp(1, .12, Math.pow(t, o.point || 2.4)); R.push(s > 0 ? [V(s * x, .15 * o.B, le), V(s * x, .15 * o.B, le - ch)] : [V(s * x, .15 * o.B, le - ch), V(s * x, .15 * o.B, le)]); } g.strip(R, { nrm: V(0, 1, 0), moss: t => .02 + t, col: t => o.bars && Math.round(t * 12) % 3 === 1 ? c.belly : t > (o.tipAt ?? .6) ? c.tip : c.wing }); }
    const w = o.tail * .32; for (const s of [1, -1]) g.strip([[V(0, 0, zz(.10)), V(s * o.B * .5, 0, zz(.10))], [V(0, 0, zz(0) - o.tail * (o.fork ? .4 : .95)), V(s * w, 0, zz(0) - o.tail * (o.fork ? .55 : .9))], [V(s * w * (o.fork ? 1.0 : .3), 0, zz(0) - o.tail * (o.fork ? .8 : 1)), V(s * w * 1.12, 0, zz(0) - o.tail * (o.fork ? 1.25 : .97))]], { nrm: V(0, 1, 0), col: c.tail });
    return g.build();
  }
  const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), E4 = new THREE.Euler(0, 0, 0, 'YXZ'), ONE = V(1, 1, 1);
  function birds(geo, n, layer = 0) { const m = new THREE.InstancedMesh(geo, birdMat, n); m.frustumCulled = false; m.layers.set(layer); m.receiveShadow = false; const f = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); geo.setAttribute('flap', f); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); f.setUsage(THREE.DynamicDrawUsage); root.add(m);
    return { m, put(i, p, yaw, pitch, roll, flap, fold = 0) { E4.set(pitch, yaw, roll); M4.compose(p, Q4.setFromEuler(E4), ONE); M4.toArray(m.instanceMatrix.array, i * 16); f.array[i * 2] = flap; f.array[i * 2 + 1] = fold; }, done() { m.instanceMatrix.needsUpdate = true; f.needsUpdate = true; } }; }

  // splashes: three slots of ballistic drops
  const SP = [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, -99)), ns = [18, 28, 40][q], su = { ...fogU(), ...LIGHT, uTime: U.uTime, uPx: px, uS: { value: SP } }; let slot = 0;
  points(ns * 3, { s: [R4(ns * 3), 4], id: [Array.from({ length: ns * 3 }, (_, i) => i % 3), 1] }, new THREE.ShaderMaterial({ fog: true, transparent: true, depthWrite: false, uniforms: su, vertexShader: 'attribute vec4 s;attribute float id;uniform float uTime,uPx;uniform vec4 uS[3];varying float vA;\n' + PV + `void main(){vec4 c=uS[int(id+.5)];float t=uTime-c.w,a=s.x*6.283,v=.35+1.1*s.y*s.y,u=1.1+2.1*s.z;vec3 w=c.xyz+vec3(cos(a)*v*t,u*t-4.9*t*t,sin(a)*v*t);vA=step(0.,t)*step(-.02,w.y)*step(t,1.4);
 vec4 mvPosition=viewMatrix*vec4(w,1.);gl_Position=vA>0.?projectionMatrix*mvPosition:vec4(2.,2.,2.,1.);gl_PointSize=clamp((.008+.012*s.w)*uPx*projectionMatrix[1][1]/max(-mvPosition.z,.2),1.5,16.);` + FV + '}', fragmentShader: PF + LIT + 'varying float vA;void main(){vec2 q=gl_PointCoord-.5;float d=length(q)*2.;if(d>1.)discard;gl_FragColor=vec4(uSkyColor*(.7+.5*q.y)+uSunColor*(.10+.5*smoothstep(.45,.1,length(q-vec2(-.15,-.2)))),.75*smoothstep(1.,.6,d));' + FF + '}' })).renderOrder = 7;
  const splash = (x, z, s, vol) => { SP[slot].set(x, 0, z, U.uTime.value); slot = (slot + 1) % 3; view.ripple?.(x, z, .25 + s * .4, s); sound('splash', V(x, 0, z), vol); };

  // swallows hunt low over open water near the boat
  {
    const n = quality.lite ? 3 : [4, 7, 11][q], B = birds(birdGeo({ L: .15, B: .017, span: .33, chord: .052, sweep: .085, tail: .075, fork: true, head: .015, bill: .006, point: 1.6, mask: -.2, cols: { back: [.010, .018, .055], belly: [.52, .43, .34], wing: [.014, .018, .036], tip: [.010, .012, .022], head: [.010, .018, .055], face: [.30, .07, .025], bill: [.01, .01, .01], tail: [.012, .016, .036] } }), n);
    const S = Array.from({ length: n }, (_, i) => ({ p: V((r() - .5) * 40, 3 + r() * 3, 120 + r() * 30), yaw: r() * TAU, pitch: 0, roll: 0, goal: V(), wait: 0, ph: r() * 9, sp: lerp(8, 11.5, r()), glide: 0 })), fresh = s => { for (let k = 0; k < 14; k++) { const a = Math.random() * TAU, d = lerp(6, 38, Math.random()); s.goal.set(cam.x + Math.cos(a) * d, Math.random() < .55 ? lerp(.22, .9, Math.random()) : lerp(1.5, 7, Math.random()), cam.z + Math.sin(a) * d); if (shore(s.goal.x, s.goal.z) < -2.5) break; } s.wait = 5; };
    updates.push((dt, t, env) => { const on = env.hour > 6.1 && env.hour < 19; B.m.visible = on; if (!on) return;
      for (let i = 0; i < n; i++) { const s = S[i]; if ((s.p.x - cam.x) ** 2 + (s.p.z - cam.z) ** 2 > 8100) { const a = Math.random() * TAU; s.p.set(cam.x + Math.cos(a) * 70, 12, cam.z + Math.sin(a) * 70); fresh(s); } const dx = s.goal.x - s.p.x, dz = s.goal.z - s.p.z, D = Math.hypot(dx, dz); if (D < 2.5 || (s.wait -= dt) < 0) { if (s.goal.y < .35 && D < 2.5 && Math.random() < .5) { view.ripple?.(s.p.x, s.p.z, .12, .18); s.goal.y = 2; } fresh(s); }
        const e = clamp(angleDelta(s.yaw, Math.atan2(dx, dz)), -1, 1) * 2.7; s.yaw += e * dt; s.roll = damp(s.roll, clamp(-e * .55, -1.15, 1.15), 6, dt); const sh = shore(s.p.x + Math.sin(s.yaw) * 4, s.p.z + Math.cos(s.yaw) * 4), y = sh > -1.2 ? Math.max(5.6, s.goal.y) : s.goal.y, vy = clamp((y - s.p.y) * 1.4, -4, 5); s.pitch = damp(s.pitch, -vy / s.sp, 5, dt); s.p.x += Math.sin(s.yaw) * s.sp * dt; s.p.z += Math.cos(s.yaw) * s.sp * dt; s.p.y += vy * dt; s.p.y = Math.max(.16, s.p.y);
        s.glide = damp(s.glide, Math.sin(t * .9 + s.ph) > .1 || vy < -1 ? 1 : 0, 6, dt); B.put(i, s.p, s.yaw, s.pitch, s.roll, lerp(Math.sin(t * 38 + s.ph) * .75 + .1, .10, s.glide)); } B.done(); });
  }

  // flocks crossing the sky: cattle egrets in a loose line, long-tailed cormorants in a V
  {
    const n = [9, 14, 19][q], mk = (o) => birds(birdGeo(o), n), W = [.80, .79, .74], K = [.018, .018, .017];
    const eg = mk({ L: .52, B: .065, span: .92, chord: .20, sweep: .06, tail: .09, head: .042, bill: .06, rise: .02, tipAt: 2, point: 3, cols: { back: W, belly: W, wing: W, tip: W, head: W, bill: [.60, .38, .05], tail: W } }), co = mk({ L: .60, B: .060, span: .95, chord: .16, sweep: .10, tail: .19, neck: true, head: .036, bill: .05, rise: .03, cols: { back: K, belly: K, wing: [.030, .028, .025], tip: K, head: K, bill: [.35, .25, .05], tail: K } });
    const F = { on: false, next: 5, t: 0, o: V(), yaw: 0, sp: 11, m: eg, v: false }, p = V(), J = Array.from({ length: n }, () => [r(), r(), r(), r() * 9]); eg.m.visible = co.m.visible = false;
    const out = { launch(kind, dist, alt) { const a = Math.random() * TAU, side = (dist ?? lerp(45, 150, Math.random())) * (Math.random() < .5 ? 1 : -1); F.yaw = a; F.o.set(cam.x - Math.sin(a) * 330 + Math.cos(a) * side, alt ?? lerp(24, 52, Math.random()), cam.z - Math.cos(a) * 330 - Math.sin(a) * side); F.v = kind ?? Math.random() < .45; F.m = F.v ? co : eg; F.sp = F.v ? 14 : 10.5; F.on = true; F.t = 0; eg.m.visible = !F.v; co.m.visible = F.v; }, F }; updates.flock = out;
    updates.push((dt, t, env) => { if (!F.on) { if ((F.next -= dt) < 0 && env.hour > 6 && env.hour < 19.4) out.launch(); return; } F.t += dt; if (F.t * F.sp > 680) { F.on = false; F.next = lerp(25, 80, Math.random()); eg.m.visible = co.m.visible = false; return; }
      const s = Math.sin(F.yaw), c = Math.cos(F.yaw); for (let i = 0; i < n; i++) { const j = J[i], w = i % 2 ? 1 : -1, k = (i + 1) >> 1, wob = Math.sin(t * .35 + j[3]) * .8, back = F.v ? k * 1.7 + j[0] * .5 : i * 1.9 + j[0] * 1.6, lat = F.v ? w * k * 1.35 + wob * .3 : Math.sin(i * .55 + t * .16) * 3.4 + (j[1] - .5) * 2.6 + wob * .5, up = F.v ? Math.sin(t * .3 + i * .4) * .4 : Math.sin(i * .8 + t * .22) * 1.3 + (j[2] - .5) * 1.4, d = F.t * F.sp - back;
        p.set(F.o.x + s * d + c * lat, F.o.y + up, F.o.z + c * d - s * lat); const gl = F.v ? smooth(.55, .8, Math.sin(t * .5 - k * .35)) : 0; F.m.put(i, p, F.yaw + .05 * Math.cos(t * .35 + j[3]), 0, .06 * wob, lerp(Math.sin(t * (F.v ? 24 : 17) + j[3]) * .55 + .08, .08, gl)); } F.m.done(); });
  }

  // weaver colonies: a tree leaning over the water, hung with woven nests
  {
    const sites = [], place = (x, z) => { for (let i = 0; i < 80; i++) { const e = 1.3 - shore(x, z); if (Math.abs(e) < .08) break; const [nx, nz] = layout.shoreNormal(x, z); x -= nx * e * .6; z -= nz * e * .6; } return [x, z]; };
    for (const [ax, az, h] of [[-6, 134, 6.8], [66, 25, 6.8], [-82, 34, 6.2]].slice(0, q ? 3 : 2)) {
      const wood = new Geo(), leaf = new Geo(), nests = new Geo(), [x, z] = place(ax, az), [nx, nz] = layout.shoreNormal(x, z), R = rng(ax * 7 + 900), tr = T.tree({ wood, leaf }, { x, z, h, spread: 2.6, rnd: R, height, kind: 'lean', cell: 'fine', lean: [nx * 3.3, nz * 3.3], detail: .75 * detail + .2, bright: 1.05, trunk: .13, blocked: p => p.y < h * .60 && shore(p.x, p.z) < -.2 }), S = { p: V(x + nx * 2.5, 3, z + nz * 2.5), nests: [], perch: [] };
      const c = tr.nodes.filter(n => shore(n.p.x, n.p.z) < -.35 && n.r < .06 && n.p.y < h * .74), want = [8, 12, 17][q]; for (let k = 0; k < 200 && S.nests.length < want && c.length; k++) { const n = c[R() * c.length | 0].p, L = lerp(.25, 1.0, R()), b = V(n.x + (R() - .5) * .25, n.y - L, n.z + (R() - .5) * .25); if (b.y < 1.25 || S.nests.some(o => o.p.distanceTo(b) < .30)) continue;
        const s = lerp(1.15, 1.5, R()), a = R() * TAU, dry = R(), col = (u, v) => { const k = lerp(.7, 1.15, noise2(u * 26 + k0, v * 22)); return [lerp(.62, 1.35, dry) * k, lerp(.95, 1.10, dry) * k, lerp(.35, .62, dry) * k]; }, k0 = R() * 50; wood.tube([n, V(lerp(n.x, b.x, .7), lerp(n.y, b.y, .5), lerp(n.z, b.z, .7)), V(b.x, b.y + .07, b.z)], .0035, { sides: 4, col: [.5, .5, .3], moss: -1 });
        nests.loft(q ? 16 : 10, q ? 10 : 7, (u, v, o) => { const t = v * Math.PI, w = u * TAU, rr = .072 * s * Math.pow(Math.sin(t), .7) * (1 + .10 * (noise2(u * 18 + k0, v * 14) - .5)); o.set(b.x + Math.cos(w) * rr, b.y + Math.cos(t) * .082 * s - (v > .7 ? .02 * (v - .7) : 0), b.z + Math.sin(w) * rr); }, { uv: [2, .35], col, moss: -1, dir: -1 });
        const m = V(b.x + Math.cos(a) * .045 * s, b.y - .02, b.z + Math.sin(a) * .045 * s), e = V(m.x + Math.cos(a) * .02, b.y - .115 * s, m.z + Math.sin(a) * .02); nests.tube([m, m.clone().lerp(e, .6), e], [.034, .033, .029], { sides: 11, col: (u, v) => col(u, v * .4), moss: -1, tile: .5 }); nests.loft(10, 1, (u, v, o) => o.set(e.x + Math.cos(u * TAU) * .028 * v, e.y + .004, e.z + Math.sin(u * TAU) * .028 * v), { col: [.03, .025, .02], moss: -1, dir: 1 });
        for (let j = 0; j < 7 * detail; j++) { const q0 = R() * TAU, y = (R() - .6) * .09, A = V(b.x + Math.cos(q0) * .068 * s, b.y + y, b.z + Math.sin(q0) * .068 * s), E = A.clone().add(V(Math.cos(q0) * .025, -.02 - R() * .05, Math.sin(q0) * .025)); nests.tube([A, A.clone().lerp(E, .5).add(V(0, .006, 0)), E], .0011, { sides: 3, col: [1.1, 1, .6], moss: -1 }); }
        S.nests.push({ p: b, e, a }); }
      S.perch = c.filter(n => n.p.y > 2).sort((a, b) => a.r - b.r).slice(0, 12).map(n => n.p.clone().add(V(0, n.r * 1.5 + .026, 0))); sites.push(S); // feet on the bark, not in it
      add(wood, mat.bark, { name: 'weaver-wood' }); add(leaf, mat.leaf, { name: 'weaver-leaf' }); add(nests, mat.thatch, { name: 'nests' });
    }
    const n = [2, 4, 5][q], Y = [.62, .42, .015], B = birds(birdGeo({ fine: 1, eye: [.30, .05, .01], L: .125, B: .021, span: .23, chord: .055, sweep: .02, tail: .042, head: .0155, bill: .014, rise: .006, mask: .55, tipAt: .55, cols: { back: [.36, .32, .04], belly: Y, wing: [.20, .19, .05], tip: [.05, .045, .03], head: Y, face: [.02, .016, .012], bill: [.02, .02, .02], tail: [.17, .16, .04] } }), n * sites.length);
    const D = sites.flatMap(S => Array.from({ length: n }, () => ({ S, p: (S.perch[r() * S.perch.length | 0] || S.p).clone(), from: V(), to: V(), t: 1, d: 1, hold: r() * 3, yaw: r() * TAU, cling: false, nest: null, ph: r() * 9 }))), v = V();
    updates.push((dt, t, env) => { const day = env.hour > 6.2 && env.hour < 18.9; B.m.visible = day && sites.some(S => S.p.distanceToSquared(cam) < (quality.lite ? 700 : 8100)); if (!B.m.visible) return;
      D.forEach((b, i) => { if (b.t < 1) { b.t = Math.min(1, b.t + dt / b.d); const e = b.t; v.lerpVectors(b.from, b.to, e); v.y += Math.sin(e * Math.PI) * .35 * b.d; b.yaw += angleDelta(b.yaw, Math.atan2(v.x - b.p.x, v.z - b.p.z)) * Math.min(1, dt * 10); if (b.t > .9 && b.cling) b.yaw += angleDelta(b.yaw, Math.atan2(-Math.cos(b.nest.a), -Math.sin(b.nest.a))) * Math.min(1, dt * 14); b.p.copy(v); B.put(i, b.p, b.yaw, e > .85 && b.cling ? -(e - .85) * 6 : -.15, 0, Math.sin(t * 62 + b.ph) * .95); return; }
        b.hold -= dt; if (b.hold < 0) { b.from.copy(b.p); b.cling = Math.random() < .68; if (b.cling) { b.nest = b.S.nests[Math.random() * b.S.nests.length | 0]; b.to.set(b.nest.e.x + Math.cos(b.nest.a) * .045, b.nest.e.y + .01, b.nest.e.z + Math.sin(b.nest.a) * .045); } else { b.to.copy(b.S.perch[Math.random() * b.S.perch.length | 0] || b.S.p); } b.d = Math.max(.35, b.from.distanceTo(b.to) / 3.2); b.t = 0; b.hold = lerp(1.6, 6, Math.random()); }
        const fl = b.cling && Math.sin(t * 1.3 + b.ph) > .25; B.put(i, b.p, b.yaw + (b.cling ? 0 : Math.round(Math.sin(t * .8 + b.ph) * 1.6) * .5), b.cling ? -.95 + .1 * Math.sin(t * 7 + b.ph) : -.35 + .05 * Math.round(Math.sin(t * 2.1 + b.ph) * 2), b.cling ? .15 * Math.sin(t * 2 + b.ph) : 0, fl ? .5 + Math.sin(t * 60) * .55 : 0, fl ? .25 : 1); }); B.done(); });
  }

  // a pied kingfisher hovers over the lagoon, drops, and starts again
  {
    const Wt = [.72, .71, .68], K = [.02, .02, .022], B = birds(birdGeo({ fine: 1, bars: 1, eye: [.01, .01, .01], L: .22, B: .030, span: .46, chord: .085, sweep: .03, tail: .075, head: .026, bill: .062, rise: .012, mask: .3, tipAt: .45, cols: { back: [.16, .16, .16], belly: Wt, wing: K, tip: [.30, .30, .29], head: K, face: Wt, bill: K, tail: [.35, .35, .34] } }), 1), k = { p: V(0, 6, 95), h: V(0, 6, 95), s: 'hover', t: 4, yaw: 0, pitch: 0 }, far = LAGOONS.filter(l => l[2] > 13);
    const spot = () => { const L = far.reduce((a, b) => Math.hypot(a[0] - cam.x, a[1] - cam.z) < Math.hypot(b[0] - cam.x, b[1] - cam.z) ? a : b); for (let i = 0; i < 20; i++) { const a = Math.random() * TAU, d = Math.random() * L[2] * .8; k.h.set(L[0] + Math.cos(a) * d, lerp(4.5, 7, Math.random()), L[1] + Math.sin(a) * d); if (k.h.distanceTo(cam) > 14 && shore(k.h.x, k.h.z) < -3) break; } };
    updates.push((dt, t, env) => { const on = env.hour > 6.4 && env.hour < 18.7; B.m.visible = on; if (!on) return; k.t -= dt; let fl = Math.sin(t * 52) * .85 + .15, fo = 0;
      if (k.s === 'move') { const d = k.p.distanceTo(k.h), sp = Math.min(9, 1.5 + d * 1.6); if (d > 130) k.p.copy(k.h).setY(9); if (d < .3) { k.s = 'hover'; k.t = lerp(4, 9, Math.random()); } else { k.yaw += angleDelta(k.yaw, Math.atan2(k.h.x - k.p.x, k.h.z - k.p.z)) * Math.min(1, dt * 5); k.p.lerp(k.h, Math.min(1, sp * dt / d)); k.pitch = damp(k.pitch, -.1, 5, dt); fl = Math.sin(t * 34) * .8; } }
      else if (k.s === 'hover') { k.pitch = damp(k.pitch, -.75, 4, dt); k.p.y = k.h.y + .05 * Math.sin(t * 2.3); k.p.x = k.h.x + .06 * Math.sin(t * 1.1); if (k.t < 0) { if (Math.random() < .6) { k.s = 'dive'; k.v = 0; } else { spot(); k.s = 'move'; } } }
      else if (k.s === 'dive') { k.v += 11 * dt; k.p.y -= k.v * dt; k.pitch = damp(k.pitch, 1.45, 9, dt); fl = .4; fo = smooth(1, 4, k.v); if (k.p.y < -.05) { splash(k.p.x, k.p.z, .7, .35); k.s = 'under'; k.t = .7; } }
      else if (k.t < 0) { k.p.y = .1; splash(k.p.x, k.p.z, .35, .15); spot(); k.s = 'move'; k.pitch = -.6; }
      if (k.s === 'under') k.p.y = -.6; B.put(0, k.p, k.yaw, k.pitch, 0, fl, fo); B.done(); }); spot(); k.p.copy(k.h);
  }

  // a tilapia jumps now and then
  {
    const g = new Geo(), fishCol = (u, v) => { const s = Math.sin(u * TAU); return s > .3 ? [.09, .10, .07] : s > -.5 ? [.42, .43, .38] : [.60, .56, .46]; };
    g.loft(10, 10, (u, v, o) => { const a = u * TAU, k = Math.pow(Math.sin(Math.PI * Math.pow(v, .75) * .93 + .06), .8); o.set(Math.cos(a) * .022 * k, Math.sin(a) * .055 * k, lerp(-.10, .11, v)); }, { col: fishCol, dir: -1 }); g.strip([[V(0, .012, -.095), V(0, -.012, -.095)], [V(0, .05, -.15), V(0, -.05, -.15)]], { col: [.16, .15, .10] }); g.strip([[V(0, .045, .05), V(0, .075, .03)], [V(0, .04, -.06), V(0, .07, -.075)]], { col: [.14, .13, .09] });
    const m = new THREE.Mesh(g.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .22, metalness: .25, side: THREE.DoubleSide })); m.frustumCulled = false; m.visible = false; m.name = 'fish'; root.add(m); let next = 7, T0 = 0, v0 = 0, yaw = 0; const o = V(), dir = V();
    const jump = (x, z) => { o.set(x, -.08, z); yaw = Math.random() * TAU; v0 = lerp(2.4, 3.4, Math.random()); T0 = 0; m.visible = true; splash(x, z, .3, .18); }; updates.fish = jump;
    updates.push((dt, t) => { if (!m.visible) { if ((next -= dt) > 0) return; next = lerp(14, 34, Math.random()); camera.getWorldDirection(dir); const a = Math.atan2(dir.x, dir.z) + (Math.random() - .5) * 1.5, d = lerp(9, 26, Math.random()), x = cam.x + Math.sin(a) * d, z = cam.z + Math.cos(a) * d; if (shore(x, z) < -2) jump(x, z); else next = 2; return; }
      T0 += dt; const y = v0 * T0 - 4.9 * T0 * T0, h = 1.1 * T0; m.position.set(o.x + Math.sin(yaw) * h, o.y + y, o.z + Math.cos(yaw) * h); m.rotation.set(-Math.atan2(v0 - 9.8 * T0, 1.1), yaw, Math.sin(T0 * 22) * .35, 'YXZ'); if (y < -.02 && T0 > .1) { m.visible = false; splash(m.position.x, m.position.z, .65, .4); } });
  }

  return { flock: updates.flock, jump: updates.fish, splash, update(dt, t, env) { view.renderer.getDrawingBufferSize(sz2); px.value = sz2.y / 2; for (const u of updates) u(dt, t, env); } };
}
