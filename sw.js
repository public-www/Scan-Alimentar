/* Service worker Scan Alimentar — generat de tools/build-data.js. Nu edita sw.js direct. */
const VERSION = "1.2.1-609d6b47459c";
const CACHE = "scan-alimentar-" + VERSION;
const VENDOR = "scan-alimentar-vendor-5.1.1-zx2.2.4";
const CORE = ["./", "index.html", "confidentialitate.html", "engine.js", "data.json", "version.json", "manifest.webmanifest",
  "assets/logo.png", "assets/favicon.png", "assets/emblem.webp", "assets/emblem-sm.webp", "assets/photo-guide.webp",
  "assets/icon-192.png", "assets/icon-512.png", "vendor/fonts/archivo-latin-standard-normal.woff2", "vendor/fonts/archivo-latin-ext-standard-normal.woff2"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== VENDOR).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("message", e => { if (e.data === "SKIP_WAITING") self.skipWaiting(); });

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return; // API-ul Claude, Open Food Facts și alte domenii trec direct
  if (url.pathname.includes("/vendor/")) { // fișiere fixe, versionate în cale: întâi din cache
    e.respondWith(caches.open(VENDOR).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  // restul: întâi din rețea (ca actualizările să ajungă imediat), cu rezervă din cache când nu e internet
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match("index.html"))));
});
