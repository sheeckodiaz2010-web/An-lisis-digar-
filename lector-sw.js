// Lector de Libros — service worker (repo compartido con análisis/launcher).
// Solo cachea archivos del lector; no intercepta index.html ni launcher.html,
// y al activarse solo borra cachés "lector-*" (nunca las de otras apps del
// mismo origen github.io, como POS/catálogo).
// Sube VERSION cuando publiques una versión nueva: el botón «Actualizar»
// solo aparece en la app cuando esta versión nueva ya se descargó.
const VERSION = "lector-v1";
const SHELL = [
  "./lector.html",
  "./lector.webmanifest",
  "./lector-icon.svg",
];
const CDN = [
  "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js",
];
const LECTOR_PATHS = new Set(SHELL.map((p) => new URL(p, self.location.href).pathname));

self.addEventListener("install", (event) => {
  // No skipWaiting aquí: la versión nueva espera a que Sergio toque Actualizar.
  event.waitUntil(
    caches.open(VERSION).then(async (cache) => {
      await cache.addAll(SHELL);
      await Promise.allSettled(CDN.map((url) => cache.add(url)));
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith("lector-") && k !== VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isCdn = url.hostname === "cdnjs.cloudflare.com";
  const isLector = url.origin === self.location.origin && LECTOR_PATHS.has(url.pathname);
  if (!isCdn && !isLector) return; // análisis, launcher y demás: sin tocar
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
