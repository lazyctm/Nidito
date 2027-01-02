/* Fierro se mudó a /Fierro/: este service worker antiguo se borra solo. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('fierro')).map(k => caches.delete(k)))).then(() => self.registration.unregister())));
