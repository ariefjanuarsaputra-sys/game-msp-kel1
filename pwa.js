/* ============================================================
 * PWA — daftar service worker (offline) + tombol "Pasang ke
 * layar utama" (Add to Home Screen).
 * Dipakai di menu (pwa.js) dan keempat game (../pwa.js).
 * ============================================================ */
"use strict";

(function () {
  const script = document.currentScript;
  const root = script ? new URL(".", script.src) : new URL("./", location.href);

  /* ----- offline: daftarkan service worker di folder game/ ----- */
  const canSW = "serviceWorker" in navigator &&
    (location.protocol === "https:" ||
      location.hostname === "localhost" ||
      location.hostname === "127.0.0.1");

  if (canSW) {
    window.addEventListener("load", () => {
      try {
        navigator.serviceWorker
          .register(new URL("sw.js", root).href, { scope: root.href })
          .catch(() => { /* browser lama / mode privat: abaikan */ });
      } catch (e) { /* abaikan */ }
    });
  }

  /* ----- tombol pasang (hanya ada di menu) ----- */
  const btn = document.getElementById("btn-install");
  const tip = document.getElementById("install-tip");
  if (!btn) return;

  let deferred = null;
  const standalone =
    (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
    window.navigator.standalone === true;

  function isIOS() {
    const ua = navigator.userAgent || "";
    const iPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
    return /iPhone|iPad|iPod/.test(ua) || iPadOS;
  }

  function hideBtn() { btn.classList.add("hidden"); }
  function showBtn() { if (!standalone) btn.classList.remove("hidden"); }

  function showTip() {
    if (!tip) return;
    tip.classList.remove("hidden");
    clearTimeout(showTip.timer);
    showTip.timer = setTimeout(() => tip.classList.add("hidden"), 9000);
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    showBtn();
  });

  window.addEventListener("appinstalled", () => {
    deferred = null;
    hideBtn();
    if (tip) tip.classList.add("hidden");
  });

  // iPhone / iPad (Safari tidak punya prompt otomatis): tampilkan tombol + petunjuk
  if (!standalone && isIOS()) showBtn();

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (deferred) {
      const p = deferred;
      deferred = null;
      try { p.prompt(); } catch (err) { showBtn(); return; }
      const choice = p.userChoice;
      if (choice && typeof choice.then === "function") {
        choice.then((res) => {
          if (res && res.outcome === "accepted") hideBtn();
        }).catch(() => showBtn());
      }
    } else {
      showTip();
    }
  });

  if (tip) {
    tip.addEventListener("click", () => tip.classList.add("hidden"));
  }
})();
