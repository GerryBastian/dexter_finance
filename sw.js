// Cache shell aplikasi agar Dexter Finance bisa dibuka offline (PWA).
// Halaman diambil dari jaringan dulu supaya deploy baru langsung terlihat; API tidak pernah di-cache.
const CACHE = 'dexter-v10';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icons/favicon-dompet.svg?v=3', './icons/favicon-dompet.png?v=3', './icons/icon-192.png', './icons/apple-touch-icon.png', './assets/vendor/lucide-0.460.0.min.js'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  // Hanya respons sukses yang disimpan: 404/500 sesaat saat deploy tidak boleh menjadi salinan offline.
  const keep = (req, r) => { if (r && (r.status === 200 || r.type === 'opaque')) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); } return r; };
  if (e.request.mode === 'navigate' && url.origin === location.origin) {
    // Offline atau sinyal sangat lambat (4 detik): buka salinan tersimpan supaya tetap bisa mencatat.
    const net = fetch(e.request).then(r => keep(e.request, r));
    const saved = () => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('./index.html'));
    const slow = new Promise(ok => setTimeout(ok, 4000)).then(saved).then(r => r || net);
    e.waitUntil(net.catch(() => {}));
    e.respondWith(Promise.race([net, slow]).catch(saved));
  } else if (url.origin === location.origin && url.pathname.includes('/assets/vendor/')) {
    // Nama filenya memuat versi, jadi salinan tersimpan selalu benar: pakai itu dulu supaya aplikasi langsung terbuka.
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(r2 => keep(e.request, r2))));
  } else if (url.origin === location.origin) {
    e.respondWith(fetch(e.request).then(r => keep(e.request, r)).catch(() => caches.match(e.request)));
  } else {
    // Pustaka dari CDN (jsPDF untuk laporan PDF, ExcelJS) ikut disimpan supaya tetap jalan saat offline.
    const lib = /(^|\.)(cdnjs\.cloudflare\.com|unpkg\.com|cdn\.jsdelivr\.net)$/.test(url.hostname);
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(r2 => lib ? keep(e.request, r2) : r2)));
  }
});

// Push notification: pantun & motivasi terjadwal dari server.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = {body: e.data ? e.data.text() : ''}; }
  e.waitUntil(self.registration.showNotification(d.title || 'Dexter', {
    body: d.body || '', icon: './icons/icon-192.png', badge: './icons/icon-192.png', tag: d.tag || 'dexter', data: {url: d.url || './#home'},
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data?.url || './#home';
  e.waitUntil(clients.matchAll({type: 'window', includeUncontrolled: true}).then(ws => {
    // Buka halaman tujuan notifikasi (mis. #home) juga saat aplikasi sudah terbuka.
    const w = ws.find(x => 'focus' in x);
    return w ? (w.navigate ? w.navigate(url).catch(() => w) : Promise.resolve(w)).then(x => (x || w).focus()) : clients.openWindow(url);
  }));
});
