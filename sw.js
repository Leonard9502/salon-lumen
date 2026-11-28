// Service worker de Salón Lumen
// - La página (index.html) se pide primero a internet, así las actualizaciones llegan siempre;
//   si no hay conexión, se abre la última copia guardada.
// - Los archivos de apoyo (íconos, Tailwind, Firebase SDK, tipografías) se guardan para abrir más rápido.
// - Nunca se guardan los datos de Firestore ni el inicio de sesión: esos siempre van directo a internet.
const CACHE = 'lumen-v1';

const CACHEABLE_HOSTS = [
  'cdn.tailwindcss.com',
  'www.gstatic.com',        // Firebase SDK (módulos)
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png']))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 1) La página: internet primero, copia guardada si no hay conexión
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // 2) Archivos propios y librerías conocidas: usar la copia guardada y refrescarla en segundo plano
  const sameOrigin = url.origin === self.location.origin;
  if (sameOrigin || CACHEABLE_HOSTS.includes(url.hostname)) {
    // El SDK de Firebase se pide desde gstatic; Firestore y Auth usan googleapis.com y no entran aquí
    event.respondWith(
      caches.match(req).then((cached) => {
        const network = fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
  // Todo lo demás (Firestore, inicio de sesión) pasa directo, sin guardarse
});
