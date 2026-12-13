// Uygulama dosyalarını telefonda saklar; data.json her zaman önce internetten istenir.
const SURUM = 'bm-v1';
const DOSYALAR = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SURUM).then((c) => c.addAll(DOSYALAR)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SURUM).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('data.json')) return; // veri: uygulama kendisi yönetir
  // Uygulama dosyaları: önce internet, olmazsa saklanan kopya
  e.respondWith(
    fetch(e.request).then((r) => {
      const kopya = r.clone();
      caches.open(SURUM).then((c) => c.put(e.request, kopya));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
