const CACHE = "savings-tracker-v12";
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "assets/fonts/instrument-sans-latin.woff2", "assets/fonts/fraunces-latin.woff2"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request, {cache:"no-cache"}).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, {ignoreSearch:true})));
});
self.addEventListener("notificationclick", e => {
  if (e.notification.tag !== "summary") e.notification.close();
  e.waitUntil(self.clients.matchAll({type:"window", includeUncontrolled:true}).then(l => l.length ? l[0].focus() : self.clients.openWindow("./index.html")));
});
