// Textures made on the GPU: tileable bark and wood, leaf sprays rendered from real leaf geometry, tree impostors.
import * as THREE from 'three';
import { rng } from '../shared.js';

// tileable noise: every lookup takes the period of its lattice
const TILE_GLSL = /* glsl */`
uniform int uOct;uniform sampler2D uRnd; // random numbers from a texture: far quicker to compile than arithmetic hashes
float h21(vec2 p){return texelFetch(uRnd,ivec2(mod(p,256.)),0).r;}
vec2 h22(vec2 p){return texelFetch(uRnd,ivec2(mod(p+71.,256.)),0).gb;}
float pn(vec2 p,vec2 per){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(mod(i,per)),h21(mod(i+vec2(1,0),per)),f.x),mix(h21(mod(i+vec2(0,1),per)),h21(mod(i+vec2(1),per)),f.x),f.y);}
float pf(vec2 uv,vec2 per){float s=0.,a=.5;for(int i=0;i<uOct+1;i++){s+=a*pn(uv*per,per);per*=2.;a*=.5;}return s/.97;}
float ridge(vec2 uv,vec2 per){float s=0.,a=.5;for(int i=0;i<uOct;i++){s+=a*(1.-abs(2.*pn(uv*per,per)-1.));per*=2.;a*=.5;}return s/.94;}
vec3 cell(vec2 uv,vec2 per){vec2 p=uv*per,i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,per),o=h22(c)-f+g;float d=dot(o,o);if(d<a){b=a;a=d;id=h21(c+3.3);}else if(d<b)b=d;}
 return vec3(sqrt(a),sqrt(b),id);}
`;
const RND = { value: (() => { const d = new Uint8Array(256 * 256 * 4), r = rng(9); for (let i = 0; i < d.length; i++) d[i] = r() * 256; const t = new THREE.DataTexture(d, 256, 256); t.needsUpdate = true; return t; })() };
const VS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

export function createBaker(renderer) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(); quad.frustumCulled = false; qs.add(quad);
  const clear = new THREE.Color(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // draw with the renderer's state put back afterwards
  function draw(rt, scene, camera, col, alpha, viewport) {
    const old = renderer.getRenderTarget(), oa = renderer.getClearAlpha(), ac = renderer.autoClear, sa = renderer.shadowMap.autoUpdate; renderer.getClearColor(clear);
    renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.autoClear = false;
    if (col !== undefined) { renderer.setClearColor(col, alpha); renderer.clear(); }
    if (viewport) { rt.viewport.set(...viewport); renderer.setRenderTarget(rt); }
    renderer.render(scene, camera);
    if (viewport) rt.viewport.set(0, 0, rt.width, rt.height);
    renderer.setRenderTarget(old); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sa; renderer.setClearColor(clear, oa);
  }
  const target = (w, h, srgb, o = {}) => { const rt = new THREE.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, ...o }); rt.texture.anisotropy = aniso; return rt; };

  const pass = (rt, fragmentShader, uniforms) => { quad.material = new THREE.ShaderMaterial({ vertexShader: VS, depthTest: false, uniforms, fragmentShader }); draw(rt, qs, cam); quad.material.dispose(); };
  // body defines  float H(vec2 uv)  and  vec3 C(vec2 uv, float h).  Resolves to { map, normalMap } that tile. One expensive shader (compiled in the background), then two trivial ones.
  async function surface(size, body, bump = 1) {
    const raw = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    const mesh = new THREE.Mesh(quad.geometry, new THREE.ShaderMaterial({ vertexShader: VS, depthTest: false, uniforms: { uRnd: RND, uOct: { value: 4 } }, fragmentShader: `varying vec2 vUv;${TILE_GLSL}${body}\nvoid main(){float h=H(vUv);gl_FragColor=vec4(C(vUv,h),h);}` })), sc = new THREE.Scene(), old = renderer.getRenderTarget(); mesh.frustumCulled = false; sc.add(mesh);
    renderer.setRenderTarget(raw); const ready = renderer.compileAsync(sc, cam); renderer.setRenderTarget(old); await ready; draw(raw, sc, cam); mesh.material.dispose();
    const make = (srgb, main) => { const rt = target(size, size, srgb); rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping; pass(rt, `varying vec2 vUv;uniform sampler2D t;void main(){vec4 c=texture2D(t,vUv);${main}}`, { t: { value: raw.texture } }); return rt.texture; };
    const e = (1 / size).toFixed(7), k = (bump * size / 100).toFixed(3);
    const out = { map: make(true, 'gl_FragColor=vec4(c.rgb,1.);'), normalMap: make(false, `vec3 n=normalize(vec3((c.a-texture2D(t,vUv+vec2(${e},0.)).a)*${k},(c.a-texture2D(t,vUv+vec2(0.,${e})).a)*${k},1.));gl_FragColor=vec4(n*.5+.5,1.);`) };
    raw.dispose(); return out;
  }

  /* Render little scenes into the cells of an atlas, colour and normal.
     background: colour that bleeds in at leaf edges; null stores premultiplied colour and normal (divide by alpha when reading).
     cells: [{ x, y, w, h (pixels), scene, camera }]. Meshes must use bakeMaterial(). */
  function atlas(w, h, cells, background) {
    const out = {};
    for (const mode of [0, 1]) {
      const rt = target(w, h, mode === 0, { depthBuffer: true, samples: 4 });
      cells.forEach((c, i) => {
        c.scene.traverse(o => { if (o.isMesh) o.material.uniforms.uMode.value = mode; });
        if (i === 0) draw(rt, new THREE.Scene(), cam, background === null ? new THREE.Color(0, 0, 0) : mode ? new THREE.Color(.5, .5, 1) : background, 0);
        draw(rt, c.scene, c.camera, undefined, 0, [c.x, c.y, c.w, c.h]);
      });
      out[mode ? 'normalMap' : 'map'] = rt.texture;
    }
    return out;
  }
  return { surface, atlas };
}

/* Material used only while baking. body computes `vec3 col` and `float a` from vUv, vCol, vPos.
   Backfaces keep a front-facing normal so a leaf seen from behind still lights well. */
export const bakeMaterial = (body = 'col=vCol;', uniforms = {}) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { uMode: { value: 0 }, uRnd: RND, uOct: { value: 4 }, ...uniforms },
  vertexShader: `attribute vec3 color;varying vec2 vUv;varying vec3 vCol,vN,vPos;void main(){vUv=uv;vCol=color;vPos=position;vN=mat3(modelViewMatrix)*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform float uMode;varying vec2 vUv;varying vec3 vCol,vN,vPos;${Object.keys(uniforms).map(k => `uniform ${uniforms[k].type || 'sampler2D'} ${k};`).join('')}${TILE_GLSL}
void main(){vec3 col=vec3(1.),n=normalize(vN);float a=1.;if(n.z<0.)n=-n;${body}
 if(a<.5)discard; gl_FragColor=uMode<.5?vec4(col,1.):vec4(n*.5+.5,1.);}`,
});
