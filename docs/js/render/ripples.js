// Interactive water: a height-field simulation around the player (levels 1-2) and a wider map of analytic rings for everything further out.
// Both give slopes that the water shader adds to its waves, so reflections bend over them.
import * as THREE from 'three';
import { pass, draw, target, v } from './pass.js';

const MAXR = 40, MAXS = 48;
function quads(n, attrs, vertexShader, fragmentShader, uniforms) { // additive instanced quads on the xz plane, drawn straight into a target
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const buf = {}; for (const a of attrs) g.setAttribute(a, buf[a] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
  m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return { g, buf, s, m };
}
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export function createRipples({ renderer, level }) {
  const simN = [0, 384, 512][level], simW = [0, 24, 30][level], mapN = [512, 768, 1024][level], mapW = [64, 100, 120][level], rg = { format: THREE.RGFormat };
  // ---- far rings ----
  const map = target(mapN, mapN, rg), mapC = v(new THREE.Vector4(0, 0, mapW, 0));
  const rings = quads(MAXR, ['a', 'b'], `attribute vec4 a, b; uniform vec4 uC; varying vec2 vP; varying vec4 vB;
    void main(){ float R = a.z; vP = position.xy * R; vB = b; vec2 w = a.xy + vP; gl_Position = vec4((w - uC.xy) / uC.z * 2., 0., 1.); }`,
    `varying vec2 vP; varying vec4 vB; // b: radius of the front, wave number, slope amplitude, width
    void main(){ float r = length(vP), x = (r - vB.x) / vB.w; float s = -vB.z * sin((r - vB.x) * vB.y) * exp(-x * x) * smoothstep(0., .15, r); gl_FragColor = vec4(vP / max(r, 1e-3) * s, 0., 1.); }`, { uC: mapC });
  const live = []; let mapDirty = true;
  // ---- near simulation ----
  let S0 = simN ? target(simN, simN, rg) : null, S1 = simN ? target(simN, simN, rg) : null; const simC = v(new THREE.Vector4(1e5, 1e5, simW || 1, simN ? 1 / simN : 1)), simT = v(S0?.texture || map.texture);
  const step = simN && pass(`uniform sampler2D uS; uniform vec2 uShift; uniform float uTx;
    void main(){ vec2 p = vUv + uShift; if (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) { gl_FragColor = vec4(0.); return; }
      vec2 c = texture2D(uS, p).rg; float l = texture2D(uS, p - vec2(uTx, 0.)).r, r = texture2D(uS, p + vec2(uTx, 0.)).r, d = texture2D(uS, p - vec2(0., uTx)).r, u = texture2D(uS, p + vec2(0., uTx)).r;
      float dg = texture2D(uS, p + vec2(uTx)).r + texture2D(uS, p - vec2(uTx)).r + texture2D(uS, p + vec2(uTx, -uTx)).r + texture2D(uS, p + vec2(-uTx, uTx)).r;
      float lap = (l + r + d + u) * .6667 + dg * .1667 - c.r * 3.3335;
      vec2 e = abs(vUv - .5) * 2.; float edge = 1. - smoothstep(.86, 1., max(e.x, e.y)) * .12;
      float vel = (c.g + lap * .13) * .9935; float h = (c.r + vel) * .9985 * edge; gl_FragColor = vec4(h, vel * edge, 0., 1.); }`, { uS: v(null), uShift: v(new THREE.Vector2()), uTx: v(1 / simN) });
  const drops = simN && quads(MAXS, ['a'], `attribute vec4 a; uniform vec4 uC; varying vec2 vP; varying float vA; void main(){ vP = position.xy * 2.6; vA = a.w; gl_Position = vec4((a.xy + vP * a.z - uC.xy) / uC.z * 2., 0., 1.); }`,
    `varying vec2 vP; varying float vA; void main(){ float r = dot(vP, vP); gl_FragColor = vec4(vA * (1. - r) * exp(-r), 0., 0., 1.); }`, { uC: simC });
  const pend = [], PULSE = [-1, .85, -.6, .35]; let nd = 0, acc = 0, calm = 9; const tx = simN ? simW / simN : 1;

  function ripple(x, z, radius = .3, strength = .5) {
    strength = Math.min(1.5, strength); if (!(strength > .003)) return;
    if (simN && Math.max(Math.abs(x - simC.value.x), Math.abs(z - simC.value.y)) < simW * .42) {
      for (let k = 0; k < 4 && pend.length < 220; k++) pend.push({ x, z, r: Math.min(1.4, Math.max(.10, radius * .6)), a: strength * PULSE[k] * Math.min(.06, .016 + radius * .036), t: k * .15 }); calm = 0; // a short train of alternating pushes
      return;
    }
    if (live.length >= MAXR) live.shift();
    live.push({ x, z, r: Math.min(2, radius), s: strength, t: 0 });
  }
  return {
    ripple, uniforms: { uSim: simT, uSimC: simC, uRing: v(map.texture), uRingC: mapC },
    update(dt, px, pz, camera) {
      // rings: one additive quad each
      for (let i = live.length - 1; i >= 0; i--) if ((live[i].t += dt) > 5.5) live.splice(i, 1);
      if (live.length || mapDirty) {
        const e = camera.matrixWorld.elements, c = mapC.value, f = mapW / mapN, l = Math.hypot(e[8], e[10]) || 1; c.x = Math.round((camera.position.x - e[8] / l * mapW * .36) / f) * f; c.y = Math.round((camera.position.z - e[10] / l * mapW * .36) / f) * f;
        const A = rings.buf.a.array, B = rings.buf.b.array; let i = 0;
        for (const q of live) { const front = q.r * .5 + q.t * .85, width = .28 + q.r * .45 + q.t * .16, k = 6.283 / Math.max(.34, q.r * .8 + .16); A[i] = q.x; A[i + 1] = q.z; A[i + 2] = front + width * 2.4; B[i] = front; B[i + 1] = k; B[i + 2] = q.s * .34 * Math.min(1, q.t * 5 + .2) * Math.exp(-q.t * .55) / Math.sqrt(1 + front * .6); B[i + 3] = width; i += 4; }
        rings.g.instanceCount = live.length; rings.buf.a.needsUpdate = rings.buf.b.needsUpdate = true;
        renderer.setRenderTarget(map); renderer.setClearColor(0, 0); renderer.clear(true, false, false); if (live.length) renderer.render(rings.s, cam); mapDirty = live.length > 0;
      }
      if (!simN) return;
      calm += dt; acc = Math.min(acc + dt, .05); const c = simC.value; if (calm > 14) { if (Math.abs(px - c.x) + Math.abs(pz - c.y) > 2) { c.x = Math.round(px / tx) * tx; c.y = Math.round(pz / tx) * tx; } return; } // still water costs nothing
      let first = true;
      while (acc >= 1 / 60) { acc -= 1 / 60;
        const nx = first ? Math.round(px / tx) * tx : c.x, nz = first ? Math.round(pz / tx) * tx : c.y; step.uniforms.uShift.value.set((nx - c.x) / simW, (nz - c.y) / simW); c.x = nx; c.y = nz; first = false;
        step.uniforms.uS.value = S0.texture; draw(renderer, step, S1); const t = S0; S0 = S1; S1 = t;
        for (let i = pend.length - 1; i >= 0; i--) { const q = pend[i]; if ((q.t -= 1 / 60) <= 0 && nd < MAXS) { const j = nd++ * 4, a = drops.buf.a.array; a[j] = q.x; a[j + 1] = q.z; a[j + 2] = q.r; a[j + 3] = q.a; pend[i] = pend[pend.length - 1]; pend.pop(); } }
        if (nd) { drops.g.instanceCount = nd; drops.buf.a.needsUpdate = true; renderer.setRenderTarget(S0); renderer.render(drops.s, cam); nd = 0; }
      }
      simT.value = S0.texture;
    },
    dispose() { map.dispose(); S0?.dispose(); S1?.dispose(); rings.g.dispose(); rings.m.material.dispose(); drops && (drops.g.dispose(), drops.m.material.dispose()); step && step.dispose(); },
  };
}
