/* Service worker: guarda o aplicativo para abrir offline. */
const CACHE = "hebraico-v3";
const SHELL = [
  "/", "/manifest.webmanifest",
  "/css/app.css",
  "/js/app1.js", "/js/app2.js", "/js/app3.js",
  "/js/app4.js", "/js/app5.js", "/js/account.js", "/js/pwa.js",
  "/icons/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const fonts = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin !== location.origin && !fonts) return;
  if (url.pathname.startsWith("/api/")) return; // nunca guardar respostas da API
  // Stale-while-revalidate: responde do cache na hora e atualiza em segundo plano.
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: false });
      const net = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
          return res;
        })
        .catch(() => hit || (req.mode === "navigate" ? cache.match("/") : undefined));
      return hit || net;
    })
  );
});
