'use client';
import { useEffect, useState } from 'react';
import { useStore } from './store';
let deferred: any = null; const subs = new Set<() => void>();
export function Pwa() {
  const { t } = useStore(), [off, setOff] = useState(false), [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    const f = () => setOff(!navigator.onLine); f(); addEventListener('online', f); addEventListener('offline', f);
    const bip = (e: Event) => { e.preventDefault(); deferred = e; subs.forEach((s) => s()); }; addEventListener('beforeinstallprompt', bip);
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').then((r) => { const w = () => { const n = r.installing; n?.addEventListener('statechange', () => { if (n.state === 'installed' && navigator.serviceWorker.controller) setWaiting(n); }); }; if (r.waiting && navigator.serviceWorker.controller) setWaiting(r.waiting); r.addEventListener('updatefound', w); }).catch(() => {});
      const had = !!navigator.serviceWorker.controller; let done = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !done) { done = true; location.reload(); } });
    }
    return () => { removeEventListener('online', f); removeEventListener('offline', f); removeEventListener('beforeinstallprompt', bip); };
  }, []);
  if (!off && !waiting) return null;
  return <div role="status" className="fixed inset-x-0 bottom-0 z-50 bg-warnbg px-4 py-3 text-center text-warn">{off ? t.offline : <>{t.update} <button className="link ms-2 font-bold" onClick={() => waiting!.postMessage('SKIP_WAITING')}>{t.updateBtn}</button></>}</div>;
}
export function InstallButton({ label }: { label: string }) {
  const [can, setCan] = useState(false);
  useEffect(() => { const s = () => setCan(!!deferred); s(); subs.add(s); return () => { subs.delete(s); }; }, []);
  return can ? <button className="btn btn-line btn-sm mt-5" onClick={async () => { deferred.prompt(); await deferred.userChoice; deferred = null; setCan(false); }}>{label}</button> : null;
}
