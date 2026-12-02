// (plantilla del motor: montar.js rellena edimburgo-2026 y mx674v1p; cada viaje solo borra sus propias cachés)
// Funciona sin conexión: guarda la app, el mapa propio, las fuentes, la audioguía grabada y las teselas ya vistas.
const CACHE = "viajes-edimburgo-2026-mx674v1p";
const AUDIO = "viajes-edimburgo-2026-audio-8738f26c";
const CORE = ["./", "index.html", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-180.png", "datos/mapa.json",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("viajes-edimburgo-2026-") && k !== CACHE && k !== AUDIO).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

// audio: guarda el MP3 completo y responde también a peticiones por rangos (Safari las usa siempre)
async function audioResponse(req) {
  const url = new URL(req.url); url.search = "";
  const cache = await caches.open(AUDIO);
  let full = await cache.match(url.href);
  if (!full) {
    try { const r = await fetch(url.href); if (r.ok && r.status === 200) { await cache.put(url.href, r.clone()); full = r; } else return r; }
    catch (e) { return new Response("", { status: 504 }); }
  }
  const range = req.headers.get("range");
  if (!range) return full;
  const buf = await full.clone().arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  const start = m[1] ? +m[1] : 0, end = m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), { status: 206, headers: {
    "Content-Type": "audio/mpeg", "Content-Range": `bytes ${start}-${end}/${buf.byteLength}`, "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes" } });
}

self.addEventListener("fetch", e => {
  const req = e.request; if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.hostname.includes("routing.openstreetmap.de") || u.hostname.includes("nominatim") || u.hostname.includes("open-meteo") || u.hostname.includes("ntfy.sh")) return; // siempre en vivo
  if (u.origin === location.origin && u.pathname.includes("/audio/") && u.pathname.endsWith(".mp3")) { e.respondWith(audioResponse(req)); return; }
  if (u.hostname.includes("tile.openstreetmap.org")) {
    e.respondWith(caches.open("tiles").then(c => c.match(req).then(r => r || fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  const cacheable = u.origin === location.origin || u.hostname.includes("cdnjs") || u.hostname.includes("fonts.");
  if (u.hostname.includes("fonts.gstatic") || u.hostname.includes("cdnjs")) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { if (res.ok) { const cl = res.clone(); caches.open(CACHE).then(c => c.put(req, cl)); } return res; })));
    return;
  }
  e.respondWith(fetch(req).then(res => { if (res.ok && res.status === 200 && cacheable) { const cl = res.clone(); caches.open(CACHE).then(c => c.put(req, cl)); } return res; })
    .catch(() => caches.match(req).then(r => r || (req.mode === "navigate" ? caches.match("index.html").then(x => x || caches.match("./")) : undefined))));
});
