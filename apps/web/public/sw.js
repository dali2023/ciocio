/* Réseau d'abord pour les pages publiques, cache pour les fichiers statiques. API, panier, commande, compte et back-office : jamais en cache. */
const V = 'cc-v1', PRIVATE = /^\/(api|admin)|\/(panier|commander|commande|demande|desabonnement|compte|reservation|reserver|paiement-test)(\/|$)/;
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(['/offline.html', '/images/logo.png']))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api')) return;
  if (/^\/(_next\/static|images|icons)\//.test(u.pathname)) {
    e.respondWith(caches.match(e.request).then((h) => h || fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); } return r; }))); return;
  }
  if (e.request.mode !== 'navigate') return;
  const offline = () => caches.match('/offline.html');
  if (PRIVATE.test(u.pathname)) { e.respondWith(fetch(e.request).catch(offline)); return; }
  e.respondWith(fetch(e.request).then((r) => { if (r.ok && !r.redirected) { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request).then((h) => h || offline())));
});
