// Uygulama dosyalarını telefonda saklar; data.json her zaman önce internetten istenir.
// Bildirimler: GitHub'daki bildirim.py Firebase üzerinden veri mesajı yollar, burada gösterilir.
const SURUM = 'bm-v12.9.2';
const DOSYALAR = ['./', 'index.html', 'style.css', 'app.js', 'koruma.js', 'kayit.js', 'gosterge.js', 'grafik.js', 'hafta.js', 'kiyas_uzun.js', 'kiyas.js', 'nabiz.js', 'nabiz_ek.js', 'duzen.js', 'anlat.js', 'olay.js', 'tahmin.js', 'gecmisten.js', 'ev.js', 'ongoru.js', 'rapor.js', 'kriz.js', 'kriz_gecmis.json', 'olaylar.json', 'sektor_neden.json', 'rezerv.json', 'hane.js', 'takip.js', 'donem.js', 'golge.js', 'altinkural.js', 'defter.js', 'fikir.json', 'yanilgi.js', 'yanilgi.json', 'mercek.js', 'mercek.json', 'dene.js', 'arastir.js', 'arastir.json', 'kimlik.js', 'kimlik.json', 'sirket.js', 'sirket.json', 'ogren_veri.js', 'ogren.js', 'bul.js', 'gecmis.json', 'sonfiyat.json', 'kiyas.json', 'ogren_say.json', 'hafta.json', 'birlik.json', 'grafik.json', 'firebase.js', 'firebase-config.js', 'manifest.webmanifest', 'ivme-192.png', 'ivme-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SURUM).then((c) => c.addAll(DOSYALAR.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SURUM).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('data.json')) return; // veri: uygulama kendisi yönetir
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => {
      const kopya = r.clone();
      caches.open(SURUM).then((c) => c.put(e.request, kopya));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

self.addEventListener('push', (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (er) { p = { body: e.data ? e.data.text() : '' }; }
  const d = Object.assign({}, p.data || {}, p.notification || {}, p.title ? p : {});
  const baslik = d.title || 'İvme';
  e.waitUntil(self.registration.showNotification(baslik, {
    body: d.body || '', tag: d.tag || 'bm', renotify: true,
    icon: 'ivme-192.png', badge: 'ivme-192.png', data: { url: d.url || './#bugun' }
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const hedef = new URL((e.notification.data && e.notification.data.url) || './#bugun', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => {
    for (const w of ws) if (w.url.startsWith(self.registration.scope)) { w.navigate(hedef); return w.focus(); }
    return self.clients.openWindow(hedef);
  }));
});
