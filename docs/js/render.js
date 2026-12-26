// Renderer, light, atmosphere, water and picture finishing. See CONTRACT.md for the API.
// Frame: rings -> (reflection) -> shadow + scene into a multisampled float target; the water draws itself first among the
// transparent objects and resolves the opaque picture just before that, for refraction -> post.
import * as THREE from 'three';
import { FOG } from './render/fog.js';            // must stay first: patches the shader chunks
export { lean } from './render/fog.js';
import { U, quality } from './shared.js';
import { P, palette } from './render/palette.js';
import { createSky } from './render/sky.js';
import { createWater } from './render/water.js';
import { createRipples } from './render/ripples.js';
import { createPost } from './render/post.js';
import { target, warmPasses } from './render/pass.js';

// the name of the graphics card, or nothing if there is no WebGL 2
export function card() {
  let name = ''; try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); name = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); } catch {} return name;
}
// The smallest chips, as in televisions and streaming sticks, get a lighter swamp still (quality.lite). An Nvidia Shield does not need it.
export const guessLite = tv => { const n = card(); return tv ? !/tegra/i.test(n) : /mali-g[35]\d\b|mali-[4t]|powervr|videocore|adreno.*\b[345]0\d\b/i.test(n); };
export function guessQuality() {
  const name = card(); if (!name) return 0;
  const touch = matchMedia?.('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
  if (/swiftshader|llvmpipe|basic render|software|(u?hd) graphics|intel.*\bhd\b|mali-[gt]?[3-6]\d\b|adreno.*[3-5]\d\d|powervr|videocore|tegra/i.test(name)) return 0;
  if (/or similar/i.test(name) && !/intel/i.test(name)) return 2;   // Firefox names a whole class of cards after an old one; adapt() sorts it out
  if (touch) return /apple|adreno.*[78]\d\d|immortalis|mali-g7[12]\d|xclipse/i.test(name) ? 1 : 0;
  if (/intel|iris|apple|adreno|radeon(\(tm\))?( rx)? vega \d+ graphics|radeon(\(tm\))? graphics|radeon(\(tm\))? \d+m\b|mobile|geforce (mx|gt )|gtx (6|7|9[0-5])\d/i.test(name)) return 1;
  return 2;
}
// per level: pixel ratio cap, samples, shadow map size, half width of the shadow box, reflection scale, reflection distance, frames in a cycle of reflection and shadow updates
const CFG = [
  { dpr: 1, ms: 2, sm: 1024, box: 26, refl: .30, far: 90, every: 2 },
  { dpr: 1.25, ms: 4, sm: 1536, box: 30, refl: .40, far: 130, every: 2 },
  { dpr: 1.5, ms: 4, sm: 2048, box: 34, refl: .5, far: 200, every: 1 },
];
const LITE = { dpr: 1, ms: 0, sm: 512, box: 22, refl: .30, far: 60, every: 3, wide: 1.2 }; // television sticks: one sample, no shadows, no copy in the middle of the frame
const LSTEPS = [[1, 1, 1], [.89, 1, .89], [.78, 1, .78], [.667, 1, .667], [.56, 1, .56]]; // of 540 lines: 540, 480, 420, 360, 300
const FULL_STEPS = [[1, 0, 1], [.87, 0, 1], [.75, 0, .9], [.66, 1, .8], [.6, 2, .75]]; // render scale, dropped features (1 shafts, 2 slower shadow and reflection), scale of the canvas itself on low

export function createView({ canvas, scene, camera }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  renderer.autoClear = false; renderer.info.autoReset = false; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the finishing pass encodes by itself
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 0);
  const gl = renderer.getContext();
  // a lost context (driver reset, too many tabs) stops drawing; main.js listens to these and tells the player
  let gone = false; canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (gone) return; gone = true; dispatchEvent(new Event('gl-lost')); }); canvas.addEventListener('webglcontextrestored', () => dispatchEvent(new Event('gl-restored')));
  scene.fog = new THREE.FogExp2(0x889999, 0); scene.fog.density = FOG;

  const sun = new THREE.DirectionalLight(0xffffff, 1), hemi = new THREE.HemisphereLight(0xffffff, 0x223311, .15); scene.add(sun, sun.target, hemi);
  const F32 = renderer.extensions.has('EXT_color_buffer_float'); // without it: no packed float target, and depth is read back in bytes
  let STEPS = FULL_STEPS, level = -1, cfg, sky, water, ripples, post, main, W = 1, H = 1, vw = innerWidth, vh = innerHeight, step = 0, frame = 0, lens = null, hour = 7, clock = 0, clearAir = 0;

  function build(l) {
    if (sky) { scene.remove(sky.dome, water.mesh); sky.dispose(); water.dispose(); ripples.dispose(); post.dispose(); }
    level = l; cfg = quality.lite ? LITE : CFG[l]; STEPS = quality.lite ? LSTEPS : FULL_STEPS; sun.castShadow = !quality.lite; // read here, not at import: main.js sets the flag later
    renderer.shadowMap.type = l ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    ripples = createRipples({ renderer, level: l }); sky = createSky({ renderer, level: l }); water = createWater({ renderer, level: l, sky, ripples }); post = createPost({ renderer, level: l, bytes: !F32 });
    scene.add(sky.dome, water.mesh); if (!quality.lite) water.mesh.onBeforeRender = grabOpaque;
    const s = sun.shadow; s.map?.dispose(); s.map = null; s.mapSize.set(cfg.sm, cfg.sm); Object.assign(s.camera, { left: -cfg.box, right: cfg.box, top: cfg.box, bottom: -cfg.box, near: 1, far: 340 }); s.camera.updateProjectionMatrix(); s.normalBias = .035; s.bias = -.0004;
  }
  // copy the opaque picture and its depth out of the multisampled buffer while it is still being drawn
  function grabOpaque() {
    const p = renderer.properties.get(main); if (renderer.getRenderTarget() !== main || !p.__webglMultisampledFramebuffer) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, p.__webglMultisampledFramebuffer); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, p.__webglFramebuffer);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, p.__webglMultisampledFramebuffer);
  }
  function size(w, h, ms = cfg.ms) { // internal picture size
    W = Math.max(64, w | 0); H = Math.max(64, h | 0); main?.depthTexture.dispose(); main?.dispose();
    main = target(W, H, { depthBuffer: true, samples: ms, ...(level || !F32 ? {} : { format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' }) }); // low: a packed float format, half the bandwidth
    main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    post.resize(W, H); water.resize(W * cfg.refl, H * cfg.refl); frame = 0;
  }
  const resize = (w = vw, h = vh) => { back = null; vw = Math.max(1, w); vh = Math.max(1, h); const k = level ? 1 : STEPS[step][2]; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cfg.dpr, quality.lite ? 540 / vh : 9) * k); renderer.setSize(vw, vh, false); const c = renderer.domElement, s = STEPS[step][0] / k; size(c.width * s, c.height * s); };

  const lx = new THREE.Vector3(), ly = new THREE.Vector3(), c = new THREE.Vector3(), fwd = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function placeSun() { // the box leans ahead of the camera and moves in whole texels, so shadow edges never crawl
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); const ahead = lens ? Math.min(90, Math.max(cfg.box * .6, lens.focus)) : cfg.box * .66; c.copy(camera.position).addScaledVector(fwd, ahead); c.y = 0;
    const d = P.lightDir, tx = cfg.box * 2 / cfg.sm; lx.crossVectors(UP, d).normalize(); ly.crossVectors(d, lx); const a = c.dot(lx), b = c.dot(ly), e = c.dot(d);
    c.set(0, 0, 0).addScaledVector(lx, Math.round(a / tx) * tx).addScaledVector(ly, Math.round(b / tx) * tx).addScaledVector(d, Math.round(e)); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(d, 170); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  }
  let litHour = -9, back = null; const seenDir = new THREE.Vector3();
  function setHour(h) {
    hour = h; palette(h); U.uSunDir.value.copy(P.lightDir); U.uSunColor.value.copy(P.sun); U.uNight.value = P.night; U.uSkyColor.value.copy(P.mid).lerp(P.zen, .4).lerp(P.hor, .25).multiplyScalar(P.env);
    if (Math.abs(h - litHour) > .004) { litHour = h; sun.color.copy(P.sun); sun.intensity = 1; hemi.color.copy(P.mid).lerp(P.zen, .6); hemi.groundColor.copy(P.hor).multiplyScalar(.2); hemi.intensity = .55; FOG.set([hemi.color.r * .55, hemi.color.g * .55, hemi.color.b * .55, 0, hemi.groundColor.r * .55, hemi.groundColor.g * .55, hemi.groundColor.b * .55, 0], 48); } // the light creeps in small steps
    scene.environmentIntensity = FOG[51] = P.env; scene.fog.color.copy(P.hor);
    FOG.set([P.glowDir.x, P.glowDir.y, P.glowDir.z, clock, P.hor.r, P.hor.g, P.hor.b, P.haze * (1 - .6 * clearAir), P.glow.r, P.glow.g, P.glow.b, 1 / 28, P.mist.r, P.mist.g, P.mist.b, P.md * (1 - .86 * clearAir), P.mh, P.bank, 26, P.mg, U.uWind.value.x * clock * .22, U.uWind.value.y * clock * .22, 0, 0]);
  }
  function drawScene(dt) {
    const drop = STEPS[step][1]; clock += dt; clearAir += ((lens ? 1 : 0) - clearAir) * (1 - Math.exp(-dt * 5)); // the lens cuts through some of the mist, or photographs would be milky
    frame++; renderer.info.reset(); FOG[3] = clock;
    const every = cfg.every + (drop > 1 ? 1 : 0); let turn = every > 1 && frame > 2 ? frame % every : -1; if (quality.lite) { camera.getWorldDirection(fwd); if (fwd.dot(seenDir) < .994) turn = 0; if (turn < 1) seenDir.copy(fwd); } /* a quick turn of the head needs a fresh reflection */ // reflection on one frame, shadow and sky on the next, so frames cost the same
    sky.update(hour, dt, scene, camera, H, turn === 0); ripples.update(dt, U.uPlayer.value.x, U.uPlayer.value.z, camera); placeSun();
    if (camera.position.y > .02 && turn < 1) water.reflect(scene, camera, cfg.far, cfg.wide);
    if (!quality.lite && (turn < 0 || turn === 1)) renderer.shadowMap.needsUpdate = true;
    water.prepare(camera, W, H); water.u.tScene.value = main.texture; water.u.tDepth.value = main.depthTexture;
    renderer.setRenderTarget(main); renderer.setClearColor(0, 0); renderer.clear(true, true, false); renderer.render(scene, camera);
    post.skip = quality.lite && !lens && turn >= 0 && turn !== 2; post.raysOn = drop < 1 && level > 0 || drop < 1 && level === 0 && step === 0; post.process(main, camera, lens?.focus, dt);
    lastVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }
  const lastVP = new THREE.Matrix4(), FULL = new THREE.Vector2(1, 1), crop = new THREE.Vector2(), sharp = () => [.13, .15, .17, .185, .19][step];
  function render(dt) { if (gone) return; if (back) { const b = back; back = null; size(b[0], b[1]); } drawScene(dt); post.finish(null, FULL, sharp(), .18); }

  // ---- photographs ----
  let shot = null, buf = null, cv = null;
  function capture(w = 960, h = 640) {
    const a = camera.aspect, t = w / h; crop.set(Math.min(1, t / a), Math.min(1, a / t));
    if (quality.lite) { if (!back) { back = [W, H]; size(Math.round(h / crop.y * a), Math.round(h / crop.y), 4); drawScene(0); } shoot(w, h); } // the big picture stays until the next frame, for probe()
    else if (H * crop.y < h * .92) { const ow = W, oh = H; size(Math.round(h / crop.y * a), Math.round(h / crop.y)); drawScene(0); shoot(w, h); size(ow, oh); drawScene(0); } else shoot(w, h); // slow machines: one frame at photo size
    for (let y = 0, r = w * 4; y < h; y++) cv.img.data.set(buf.subarray((h - 1 - y) * r, (h - y) * r), y * r);
    cv.g.putImageData(cv.img, 0, 0); return cv.c.toDataURL('image/jpeg', .86);
  }
  function shoot(w, h) {
    if (!shot || shot.width !== w || shot.height !== h) { shot?.dispose(); shot = target(w, h, { type: THREE.UnsignedByteType }); buf = new Uint8Array(w * h * 4); const cc = document.createElement('canvas'); cc.width = w; cc.height = h; const g = cc.getContext('2d', { willReadFrequently: true }); cv = { c: cc, g, img: g.createImageData(w, h) }; }
    post.finish(shot, crop, .12, .14); // an unfinished probe() keeps its pixel buffer bound, and a direct read fails while one is
    const held = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    renderer.readRenderTargetPixels(shot, 0, 0, w, h, buf); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, held); renderer.setRenderTarget(null);
  }

  // ---- depth probe ----
  const pt = target(64, 1, { type: F32 ? THREE.FloatType : THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), q = new THREE.Vector4();
  async function probe(points) {
    const n = Math.min(64, points.length), out = new Float32Array(points.length).fill(1e4); if (!n) return out; if (!frame) return null; // no picture since the last change of size
    post.probe(pt, n, a => { for (let i = 0; i < 64; i++) { if (i < n) { q.set(points[i].x, points[i].y, points[i].z, 1).applyMatrix4(lastVP); a[i * 2] = q.w > 0 ? q.x / q.w * .5 + .5 : -1; a[i * 2 + 1] = q.y / q.w * .5 + .5; } else a[i * 2] = -1; } });
    renderer.setRenderTarget(null); const px = await renderer.readRenderTargetPixelsAsync(pt, 0, 0, 64, 1, F32 ? new Float32Array(256) : new Uint8Array(256)); for (let i = 0; i < n; i++) out[i] = F32 ? px[i * 4] : 2000 * (px[i * 4] / 255 + px[i * 4 + 1] / 65025 + px[i * 4 + 2] / 16581375); return out;
  }

  // ---- adaptation ----
  let ceiling = 0, regret = 0;
  function adapt(d) {
    if (d < 0) { if (step < STEPS.length - 1) { if (regret > 0) ceiling = step + 1; step++; resize(); } else if (level > 0) { step = 1; ceiling = 0; build(level - 1); resize(); setHour(hour); } regret = 0; } // a step up that failed is not tried again
    else if (step > ceiling) { step--; regret = 1; resize(); return true; }
  }
  if (!quality.level && (quality.lite || matchMedia?.('(pointer: coarse)').matches)) step = 2; // tablets start modestly and climb if they can
  build(quality.level); resize();

  // ---- start-up: shaders compile in parallel in the background while the rest of the world is being built ----
  const pending = new Set(warmPasses(renderer)), isReady = m => { const p = renderer.properties.get(m).programs; if (!p) return true; for (const x of p.values()) if (!x.isReady()) return false; return true; };
  const nap = () => new Promise(r => setTimeout(r, 15));
  // the sky must exist first, because materials compile differently once there is an environment map
  async function open() { while (![...pending].every(isReady)) await nap(); sky.update(hour, 0, scene, camera, H); warm(sky.dome); warm(water.mesh); }
  function warm(root) { for (const m of renderer.compile(root, camera, scene)) pending.add(m); }
  async function warmed(progress) { const n = pending.size; for (;;) { for (const m of pending) if (isReady(m)) pending.delete(m); progress?.(1 - pending.size / (n || 1)); if (!pending.size) return; await nap(); } }
  return {
    open, warm, warmed,
    renderer, setHour, render, resize, capture, probe, adapt, ripple: (x, z, r, s) => ripples.ripple(x, z, r, s), setLens: l => { lens = l; },
    setQuality(l) { l = Math.max(0, Math.min(2, l | 0)); if (l === level) { if (step) { step = ceiling = regret = 0; resize(); } return; } step = ceiling = regret = 0; build(l); resize(); setHour(hour); },
    meter() { const a = new Float32Array(4); renderer.readRenderTargetPixels(post.meter(), 0, 0, 1, 1, a); return a[0]; }, get stats() { return { level, step, W, H, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; }, sun, gl, refreshEnvironment: () => sky.environment(scene, hour),
  };
}
