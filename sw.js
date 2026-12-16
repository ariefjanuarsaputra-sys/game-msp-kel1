/* ============================================================
 * Service worker PBL MSP — cache offline untuk folder game/
 * ------------------------------------------------------------
 * Setelah kunjungan pertama (lewat https GitHub Pages atau
 * localhost), semua halaman, gaya, skrip, musik, dan ikon masuk
 * cache sehingga game tetap bisa dibuka tanpa internet.
 *
 * Kalau file game diubah dan ingin memaksa cache baru, ganti
 * angka versi di CACHE (mis. "buncis-pwa-v2").
 * ============================================================ */
"use strict";

const CACHE = "buncis-pwa-v2";

const ASSETS = [
  "./",
  "./index.html",
  "./menu.css",
  "./menu.js",
  "./music.js",
  "./fx.js",
  "./fx.css",
  "./pwa.js",
  "./manifest.webmanifest",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./jaga-buncis/index.html",
  "./jaga-buncis/style.css",
  "./jaga-buncis/game.js",
  "./panen-kilat/index.html",
  "./panen-kilat/style.css",
  "./panen-kilat/game.js",
  "./ulat-buncis/index.html",
  "./ulat-buncis/style.css",
  "./ulat-buncis/game.js",
  "./susun-buncis/index.html",
  "./susun-buncis/style.css",
  "./susun-buncis/game.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // ignoreSearch: URL ?dev=... tetap dapat versi cache yang sama
    const cached = await cache.match(req, { ignoreSearch: true });

    // Selalu coba perbarui cache di belakang layar (kalau online)
    const network = fetch(req).then((res) => {
      if (res && res.ok && res.type === "basic") {
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    }).catch(() => null);

    if (cached) return cached;
    const fresh = await network;
    if (fresh) return fresh;

    if (req.mode === "navigate") {
      const fallback = await cache.match("./index.html");
      if (fallback) return fallback;
    }
    return new Response("Offline", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  })());
});
