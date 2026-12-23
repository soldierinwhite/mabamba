// Tablets and phones: full screen, a screen that stays awake, the Android back button, and playing offline once installed.
const quiet = p => { try { Promise.resolve(p).catch(() => {}); } catch {} };
const installed = () => ['fullscreen', 'standalone'].some(m => matchMedia(`(display-mode: ${m})`).matches);

export function createApp({ touch, back }) {
  const framed = window.top !== window; let lamp = null, armed = false, begun = false;
  async function stayAwake() { if (window.MabambaApp) { window.MabambaApp.awake(begun); return; } if (lamp || !begun || document.hidden || !navigator.wakeLock) return; try { lamp = await navigator.wakeLock.request('screen'); lamp.addEventListener('release', () => { lamp = null; }); } catch {} }
  document.addEventListener('visibilitychange', stayAwake);
  // Back lowers the camera or closes the notebook. With nothing left to close, it leaves the game as usual.
  // The small Android app asks for that itself. A browser needs an entry in its history to come back from, and skips one that was not added by a touch.
  const asks = !!window.MabambaApp?.asksBack; if (asks) window.mabambaBack = () => !!back();
  const arm = () => { if (!armed && !framed && !asks && touch()) { armed = true; history.pushState({ canoe: 1 }, ''); } };
  if (!framed) addEventListener('popstate', () => { armed = false; if (back()) addEventListener('pointerup', arm, { once: true }); });
  if (!framed && navigator.serviceWorker && isSecureContext) quiet(navigator.serviceWorker.register('sw.js'));
  return {
    arm,
    start() { // called from a tap, which is what full screen needs
      begun = true; stayAwake(); const root = document.documentElement;
      if (touch() && !window.MabambaApp && !installed() && !document.fullscreenElement && root.requestFullscreen) try { root.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch {}
    },
    loaded() { if (!framed && navigator.serviceWorker) quiet(navigator.serviceWorker.ready.then(r => r.active?.postMessage({ keep: [new URL('./', location.href).href, location.origin + location.pathname, ...new Set(performance.getEntriesByType('resource').map(e => e.name).filter(n => n.startsWith('http')))] }))); },
  };
}
