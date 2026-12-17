/* Service worker: guarda o aplicativo para abrir offline. */
const CACHE = "hebraico-v5";
const SHELL = [
  "/", "/manifest.webmanifest",
  "/css/base.css", "/css/noite.css", "/css/cartoes.css", "/css/marrom.css", "/css/tatil.css", "/css/learn.css", "/css/ajustes.css",
  "/js/learn/core.js", "/js/learn/sentences.js", "/js/learn/queue.js", "/js/learn/modes.js", "/js/learn/stats.js",
  "/js/learn/review.js", "/js/learn/quick.js", "/js/learn/progress.js", "/js/learn/reminders.js",
  "/js/app1.js", "/js/app2.js", "/js/app3.js",
  "/js/app4.js", "/js/app5.js", "/js/account.js", "/js/pwa.js", "/js/ajustes.js",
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

/* Lembrete diário (enviado pelo servidor). */
self.addEventListener("push", (e) => {
  e.waitUntil(self.registration.showNotification("Hora de estudar hebraico", {
    body: "Cinco minutos já ajudam. Que tal uma sessão rápida?",
    icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: "daily", data: { url: "/#rapido" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (list) => {
    for (const c of list) {
      try { await c.focus(); await c.navigate(url); return; } catch (_) {}
    }
    return self.clients.openWindow(url);
  }));
});
