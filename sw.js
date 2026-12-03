/* v5 d92f43ab: la app se pide primero a la red (llegan las actualizaciones) y cae al caché sin señal.
   Las teselas del mapa las guarda la propia app; este archivo no toca otros dominios. */
const C = "aforos-shell-d92f43ab", FILES = ["./", "./index.html", "./app.js?v=d92f43ab", "./style.css?v=d92f43ab", "./config.js?v=d92f43ab", "./vendor/maplibre-gl.js", "./vendor/maplibre-gl.css", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./fonts/inter.woff2", "./fonts/ibm-plex-sans.woff2", "./fonts/source-sans-3.woff2", "./fonts/roboto-slab.woff2", "./fonts/jetbrains-mono.woff2", "./fonts/atkinson-400.woff2", "./fonts/atkinson-700.woff2"];
self.addEventListener("install", e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("aforos-shell-") && k !== C).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url); if (r.method !== "GET" || u.origin !== location.origin) return;
  const fixed = /\/(fonts|vendor)\//.test(u.pathname) || /\.png$/.test(u.pathname);
  const save = res => { if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); } return res; };
  if (fixed) { e.respondWith(caches.match(r).then(x => x || fetch(r).then(save))); return; }
  e.respondWith(fetch(r).then(save).catch(() => caches.match(r, {ignoreSearch: r.mode === "navigate"}).then(x => x || caches.match("./index.html"))));
});
