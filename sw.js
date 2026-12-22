/* Service worker VEMS. Cache 'vems-v4-centre'. Naik versi nama cache bila ubah senarai precache. */
const CACHE = 'vems-v4-centre';
const SB_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.min.js';
const PRECACHE = ['./', 'index.html', 'vems.css', 'centre.js', 'config.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', SB_JS];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(PRECACHE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => /^vems-v/.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const rangkaiFirst = async req => {
  const c = await caches.open(CACHE);
  try {
    const r = await fetch(req);
    if (r && r.ok) c.put(req, r.clone());
    return r;
  } catch (err) {
    const m = await c.match(req, {ignoreSearch: true});
    if (m) return m;
    if (req.mode === 'navigate') { const i = await c.match('index.html'); if (i) return i; }
    throw err;
  }
};

const cacheFirst = async req => {
  const c = await caches.open(CACHE);
  const m = await c.match(req);
  if (m) return m;
  const r = await fetch(req);
  if (r && r.ok) c.put(req, r.clone());
  return r;
};

/* Notifikasi push: payload {tajuk, teks, url} dari vems_notif.py */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = {teks: e.data ? e.data.text() : ''}; }
  e.waitUntil(self.registration.showNotification(d.tajuk || 'VEMS', {
    body: d.teks || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: {url: d.url || './'}
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(ws => {
    for (const w of ws) {
      if (w.url.startsWith(self.registration.scope) && 'focus' in w) {
        if ('navigate' in w) w.navigate(url).catch(() => {});
        return w.focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.hostname.endsWith('.supabase.co')) return; /* JANGAN cache data/auth Supabase */
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    e.respondWith(rangkaiFirst(req)); return;
  }
  if (u.origin === location.origin) {
    /* config.js network-first juga: kalau Arif ubah url/key, jangan tersangkut versi lama */
    e.respondWith(/\/(config\.js|centre\.js|vems\.css)$/.test(u.pathname) ? rangkaiFirst(req) : cacheFirst(req)); return;
  }
  if (req.url === SB_JS) e.respondWith(cacheFirst(req));
});
