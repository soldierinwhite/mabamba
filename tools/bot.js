// test driver: bot('hippo', {dist, fov}) places the canoe on open water with a view of the animal, raises the camera and takes a picture
window.sleep = s => new Promise(r => setTimeout(r, s * 1000));
window.aim = (a, fovK) => { const p = game.player, T = game.THREE, pts = a.points(), c = new T.Vector3(); pts.forEach(q => c.add(q)); c.divideScalar(pts.length); c.lerp(pts[0], .25);
  const d = c.clone().sub(game.camera.position), yaw = Math.atan2(-d.x, -d.z), pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); let y = yaw - p.heading; y = Math.atan2(Math.sin(y), Math.cos(y)); p.setLook(y, pitch);
  let r = 0; pts.forEach(q => r = Math.max(r, q.distanceTo(c))); if (fovK) p.zoomTo(2 * Math.atan(r * fovK / d.length()) * 180 / Math.PI); return d.length(); };
window.bot = async (id, { dist = 10, k = 1.7, special = 0, quiet = 6, pick = 0, max = 40 } = {}) => {
  const L = game.layout, p = game.player, list = game.animals.filter(a => a.id === id), a = list[pick] || list[0]; if (!a) return 'no ' + id;
  await sleep(.3); const g = a.points()[0]; let best = null; // open water, wanted distance, clear side
  for (let i = 0; i < 72; i++) for (const m of [1, .75, 1.35, 1.8, 2.6]) { const x = g.x + Math.sin(i / 72 * 6.283) * dist * m, z = g.z + Math.cos(i / 72 * 6.283) * dist * m, s = L.shore(x, z); if (s > -1.6) continue; let land = 0; for (let q = .1; q < 1; q += .1) if (L.shore(x + (g.x - x) * q, z + (g.z - z) * q) > .6) land++; const c = land * 3 + Math.abs(m - 1) * 4 - Math.min(3, -s) * .3; if (!best || c < best.c) best = { c, x, z }; }
  p.pos.set(best.x, 0, best.z); p.heading = Math.atan2(-(g.x - best.x), -(g.z - best.z)); await sleep(1); p.raise(true);
  const t0 = performance.now(); let n = 0; while (performance.now() - t0 < max * 1000) { aim(a, k); await sleep(.05); n++; if ((performance.now() - t0) / 1000 > quiet && a.visible !== 0 && (!special || a.special)) break; }
  for (let i = 0; i < 24; i++) { aim(a, k); await sleep(.05); }
  const s = game.photo.subject, out = { id, dist: +aim(a, k).toFixed(1), fov: +game.camera.fov.toFixed(1), subj: s && { id: s.id, size: +s.size.toFixed(2), clear: +s.clear.toFixed(2) }, state: game.photo.state, special: !!a.special, waited: Math.round((performance.now() - t0) / 1000) };
  window.lastShot = null; const h = game.ui.photo, m = game.ui.miss; game.ui.photo = r => { window.lastShot = r; h(r); }; game.ui.miss = r => { window.lastShot = r; m(r); }; p.onShutter(); await sleep(1.2); const r = window.lastShot; out.result = r && { ok: r.ok, why: r.why, score: r.score, stars: r.stars, notes: r.notes }; window.lastUrl = r?.url; return JSON.stringify(out); };
window.showShot = async () => { const i = new Image(); i.src = lastUrl; i.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;object-fit:contain;background:#000;z-index:99'; document.body.append(i); await i.decode(); };
