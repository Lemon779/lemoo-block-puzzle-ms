// Service worker — offline thật (persona coverage 22/12/2026): precache
// shell, cache-first asset đã nạp, network-first điều hướng + fallback
// index khi offline. Bump VERSION khi đổi shell.
const VERSION = "block-puzzle-v1.0.1-20261229b";
const SHELL = ["./","index.html","privacy.html","manifest.webmanifest","src/main.js","src/core.js","src/meta.js","src/analytics.js","src/levels.js","src/solver.js","src/i18n.js","src/cc0.js","src/forge.js","src/journey.js","src/shop.js","src/store-target.js","src/billing.js","src/monetization.js","src/store-bridge.js","src/digital-goods.js","src/economy-balance.js"]; // perf r2 25/12: precache du module transitive
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(
    ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (e.request.headers.has("range")) return; // Perf r2 24/12: 206 khong vao cache
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).then((r) => {
      const copy = r.clone();
      caches.open(VERSION).then((c) => c.put("index.html", copy));
      return r;
    }).catch(() => caches.match("index.html")));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
    if (r.status === 200 && /\.(webp|png|jpg|svg|js|css|json|webmanifest)$/.test(url.pathname)) {
      const copy = r.clone();
      caches.open(VERSION).then((c) => c.put(e.request, copy));
    }
    return r;
  })));
});
