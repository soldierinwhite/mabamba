# Mabamba photo safari: module contract
First-person 3D browser game. You sit in the bow of a wooden canoe in a papyrus swamp in Uganda (Mabamba Bay, Lake Victoria) and photograph 12 animals. It must look stunning: think of a BBC wildlife film at dawn, mist, low gold light, dark tannin water, walls of papyrus. Realistic proportions and light, no cartoon look, no low-poly look.

Plain ES modules, three.js **0.169** from the import map, no build step, no external images/sounds/models: everything is procedural (geometry, canvas textures, GLSL, WebAudio). No fetch. The published page runs in a sandboxed iframe (pointer lock may be refused; no alert/confirm/prompt). Readable, commented, compact code.

Read first: `docs/js/shared.js` (shared uniforms, rng, noise), `docs/js/layout.js` (the map: shore(), height(), zoneAt(), SITES), `docs/js/species.js`, `docs/js/main.js` (how you are called; you may not edit it). Animals also: `docs/js/animals/kit.js`.
**Edit only your own files.** If you believe a shared file has a bug, say so in your final report; don't change it.

## Conventions
Metres. Water surface y=0. North -z, east +x. heading/yaw 0 faces -z, positive turns left. Animals are modelled facing +z. Seated eye height about 1.15.
Layers: 0 = everywhere; 1 = main view only (use for small stuff that need not appear in the water reflection). Lighting is done by render.js only: one shadow-casting DirectionalLight + ambient/environment. Never add lights (exceptions: emissive materials).
Materials: MeshStandard/Physical, HDR linear, no tone mapping in your shaders (render.js draws to a float target and tone maps at the end). Every ShaderMaterial needs `fog:true`, the fog uniforms and `#include <fog_pars_vertex>/<fog_vertex>/<fog_pars_fragment>/<fog_fragment>` so distance haze matches; render.js patches those ShaderChunks globally for coloured height mist. For patched built-in materials set customProgramCacheKey.
Wind: use U.uTime, U.uWind. Alpha-tested foliage: `alphaTest` + `alphaToCoverage:true` (the main target is 4x MSAA), and give a matching customDepthMaterial if it casts shadows.
`quality.level` 0/1/2: scale counts and texture sizes at creation. Budget at level 2 at 1080p on a GTX 1650: 60 fps with everything on; total ~1.5M triangles and ~250 draw calls in the main view, so instance, merge, chunk for frustum culling, and LOD. Level 0 must run on an Intel UHD 630 at 30 fps.
No per-frame allocations in hot loops.

## render.js  `guessQuality()`, `createView({canvas,scene,camera})` returns
`renderer`, `setHour(h)` (5.9..21.3: sun path, colours, fog, sky, exposure, U.* uniforms), `render(dt)`, `resize(w,h)`, `ripple(x,z,radius,strength)` (rings on the water, strength 0..1), `setLens(null | {focus:metres,fov})` (depth of field for the raised telephoto camera, creamy bokeh; null = off), `capture(w,h)` -> JPEG data URL of the current view cropped to w:h without UI, synchronous, with DOF and grading, `probe(points: Vector3[])` -> Promise<Float32Array> scene depth (metres along the view axis) in the last frame at each point's screen position (no hit = 1e4), without stalling, `setQuality(0..2)`, `adapt(-1|+1)` (dynamic resolution step).
## flora.js / scenery.js  `create({scene,camera,layout,view})` -> `{ update(dt,t,env) }`
## pad.js  Game controllers and TV remotes. `pad.on` while one is in use (the texts then name its buttons), `pad.tv` in the app on a television. Reads `MabambaApp.pad()` in the app (android/.../Pad.java), the Gamepad API elsewhere.
`quality.lite` (with level 0): the version for televisions, no shadows, no multisampling, about 60k to 100k triangles. See it with `?lite=1`.

## player.js  `createPlayer({scene,camera,canvas,layout,view,sound,start})` -> `{ pos:Vector3, heading, look (yaw of the view), speed, noise 0..1, raised, update(dt,env), setEnabled(bool), onShutter,onRaise,onJournal,onRest,onHint (assigned by main) }`. Player owns the camera transform + fov while mode is 'play'.
## audio.js  `createAudio()` -> `{ start() (from a click), setMuted(b), play(name,pos|null,vol), shutter(), ui(name), paddle(strength,side), update(dt,camera,env) }`; must be safe before start().
## ui.js + style.css  `createUI({root,species,layout,game})` -> methods main.js calls: loading(p,label), title(show), mode(m), hud(o), camera(up), shutter(), photo(r), miss(r), say(text), place(name), journal(open), newDay(n), finale(); and main assigns onStart,onJournal(open),onFinaleClose,onHint,onReset,onSetting(k,v).
## animals/<id>.js
`buildModel()` -> `{ group, update(dt,t), setAction(name), ... }` (used by studio.html and by create). Always has action 'idle' and 'special'.
`create(ctx)` -> array of individuals `{ group, update(dt,t,env), points(), facing(out), special, visible, size }`.
 - ctx: { scene, camera, layout, sites (layout.SITES), rng, sound(name,pos,vol), ripple(x,z,r,strength) }
 - env: { dt, t, hour, player:{pos,speed,noise,heading}, cameraUp, wind }. main sets `a.dist` (to camera) and hides groups beyond 190 m; use dist for LOD (fur shells `.lod(dist)`, skip fine animation).
 - points(): 5-9 world Vector3 (reuse them) spread over the body, head FIRST; facing(out): world direction the animal faces; special: true while the behaviour named in species.js is on show; visible 0..1 (0 = submerged/hidden/away); size: approx body length in metres that should count for framing.
 - Behaviour must feel alive: breathing, blinking, weight shifts, head tracking, believable pauses, reaction to the player's noise and closeness (alert first, then flee, later return: never permanently gone). When an animal flees because of the player call `game.fled?.()` (window.game) once. The special behaviour must recur often enough to be caught by a patient player (every 25-60 s when undisturbed and the player is within ~60 m), last 3+ s, and be announced by a cue.
 - Feet/bellies must meet layout.height() or the water; use ctx.ripple when touching water; keep off the papyrus.

## Tools
A dev server is running at http://localhost:8765 (repo root). Do not start or stop it. Headless Chrome with GPU:
`python tools/shot.py "URL" --size 1280x720 until:window.ready shot:shots/<yourname>-x.png` (also `js:EXPR`, `wait:S`); prints page errors. Then Read the PNG to look at it. Keep each command under a minute; run independent shots in parallel (at most 3 at once, others share the GPU).
- Animal studio: `/docs/studio.html?m=shoebill&act=idle&t=2&yaw=35&pitch=8&dist=3&y=0.7&fov=30&water=0` (`x`,`z` look-at offsets; `step(seconds)` advances; `buildMs`, `tris` globals)
- In the world: `/docs/index.html?dev&still&hour=7.5&cam=x,y,z,tx,ty,tz&fov=50&q=2&only=render,flora,scenery,shoebill` (`only` limits modules; missing modules are skipped; `game.step(2)` advances the world, `game.animals`, `game.player` for inspection; add `play` for play mode; without `still` it runs live).
Look at your work from several angles and distances, be your own harshest art director, compare with what you know of the real thing, and iterate until it would pass in a good commercial game. Then check for console errors and cost. Write only your files and shots/<yourname>-*. No git.
In `js:` steps use top-level await (`js:await foo()` or `js:(await import('./js/layout.js')).shore(0,0)`), not a returned promise.

## The bar (from the client, verbatim)
"Use the most excellent taste and make a product that really shows off all your amazing skills, while making sure it is performant on most personal computers."
Both halves are hard requirements. Performance budgets for the main view, whole scene:
| level | triangles | draw calls | target |
| 2 high | 1.5M | 250 | 60 fps 1080p GTX 1650 |
| 1 medium | 700k | 180 | 60 fps 1080p on a recent integrated GPU |
| 0 low | 300k | 120 | 30 fps 900p on Intel UHD 630 |
Shares at level 2: flora 700k tris/70 calls, scenery 300k/50, all visible animals 300k/60, canoe 40k/12. Scale by quality.level at creation. Each animal model: at most 60k base triangles at level 2, 30k at level 1, 18k at level 0 (raise sculpt `cell`), fur shells 14/8/0 layers; `buildModel` under 400 ms. Overdraw from alpha-tested foliage is the biggest cost on integrated GPUs: tight card outlines, few layers, opaque geometry near the camera.
