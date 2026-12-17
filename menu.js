/* ============================================================
 * Layar menu: skala panggung, rekor, dan pintasan keyboard
 * ============================================================ */
"use strict";

const stage = document.getElementById("stage");
const fmt = (n) => Number(n).toFixed(2).replace(".", ",");
const PORTRAIT_MQ = window.matchMedia("(orientation: portrait) and (max-width: 900px)");

function fitStage() {
  if (PORTRAIT_MQ.matches) {
    // Di HP tegak panggung mengalir penuh lewat CSS (tanpa skala).
    stage.style.transform = "none";
    return;
  }
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  stage.style.transform = "scale(" + scale + ")";
}
window.addEventListener("resize", fitStage);
window.addEventListener("orientationchange", fitStage);
fitStage();

function topScore(key, field) {
  try {
    const list = JSON.parse(localStorage.getItem(key));
    if (!Array.isArray(list) || !list.length) return null;
    return list.reduce((best, row) =>
      Number(row[field]) > Number(best[field]) ? row : best, list[0]);
  } catch (e) {
    return null;
  }
}

const recJaga = document.getElementById("rec-jaga");
const recKilat = document.getElementById("rec-kilat");
const recUlat = document.getElementById("rec-ulat");

const jaga = topScore("jagabuncis.lb.v1", "yield");
if (jaga) recJaga.textContent = "Rekor " + fmt(jaga.yield) + " t/ha · " + jaga.name;

const kilat = topScore("panenkilat.lb.v1", "yield");
if (kilat) recKilat.textContent = "Rekor " + fmt(kilat.yield) + " t/ha · " + kilat.name;

const ulat = topScore("ulatbuncis.lb.v1", "pods");
if (ulat) recUlat.textContent = "Rekor " + ulat.pods + " polong · " + ulat.name;

const recSusun = document.getElementById("rec-susun");
const susun = topScore("susunbuncis.lb.v1", "pods");
if (susun) recSusun.textContent = "Rekor " + susun.pods + " polong · " + susun.name;

const targets = {
  "1": "jaga-buncis/index.html",
  "2": "panen-kilat/index.html",
  "3": "ulat-buncis/index.html",
  "4": "susun-buncis/index.html"
};

window.addEventListener("keydown", (e) => {
  const url = targets[e.key];
  if (url) location.href = url;
});

/* ---------------- tombol musik menu ---------------- */
const musicBtn = document.getElementById("music-mute");

function paintMusicBtn() {
  if (!musicBtn || !window.GameMusic) return;
  const muted = GameMusic.isMuted();
  musicBtn.textContent = muted ? "🔇" : "🔊";
  musicBtn.title = muted ? "Nyalakan musik" : "Matikan musik";
  musicBtn.setAttribute("aria-label", muted ? "Nyalakan musik" : "Matikan musik");
}

paintMusicBtn();
if (musicBtn) {
  musicBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!window.GameMusic) return;
    GameMusic.toggle();
    paintMusicBtn();
  });
}
