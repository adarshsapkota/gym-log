// Keeps the app shell available when the connection is weak. Data and media always come live from Supabase.
const CACHE = 'gym-log-v8';
const SHELL = ['./', './index.html', './config.js', './muscle-explorer.js', './motivational-quotes.js', './muscle-explorer.css', './assets/anatomy-front.png', './assets/anatomy-back.png', './manifest.json', './icon-192.png', './icon-512.png', './gym-background.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const mine = url.origin === self.location.origin || url.hostname === 'cdn.jsdelivr.net';
  if (!mine) return; // Supabase API and storage go straight to the network
  e.respondWith(
    fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
  );
});
