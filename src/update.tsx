import { useEffect, useState } from 'react';

/** Registers the offline service worker and shows a banner when a new version is ready. */
export function UpdateBanner() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (!('serviceWorker' in navigator) || location.protocol !== 'https:' && location.hostname !== 'localhost') return;
    let reloading = false;
    const hadController = !!navigator.serviceWorker.controller; // first install: no reload
    const onCtrl = () => { if (hadController && !reloading) { reloading = true; location.reload(); } };
    navigator.serviceWorker.addEventListener('controllerchange', onCtrl);
    navigator.serviceWorker.register('./sw.js').then(reg => {
      const watch = (w: ServiceWorker | null) => {
        if (!w) return;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) setWaiting(w); });
      };
      if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      const check = () => reg.update().catch(() => {});
      window.addEventListener('focus', check);
      setInterval(check, 30 * 60 * 1000);
    }).catch(() => { /* not allowed here (e.g. preview frame): app still works online */ });
    return () => navigator.serviceWorker.removeEventListener('controllerchange', onCtrl);
  }, []);
  if (!waiting) return null;
  return (
    <div className="update-banner" role="status">
      <span>A new version of DebtStrike is ready.</span>
      <button type="button" className="btn primary small" onClick={() => waiting.postMessage('skipWaiting')}>Update now</button>
    </div>
  );
}
