/* ============================================================
 * JAGA BUNCIS — mini game refleks untuk showcase PBL MSP
 * ------------------------------------------------------------
 * Aturan main:
 *   - 12 tanaman buncis, 3 gelombang (2024 -> 2050-an -> 2080-an)
 *   - Gangguan (panas / kering / hama) muncul di bedengan
 *   - Satu klik = tertangkal; kalau lolos, panen turun
 *   - Skor akhir dinyatakan dalam t/ha, dibandingkan acuan BPS 7,00
 *
 * Angka acuan diambil dari laporan (bukan komputasi ulang):
 *   M0 baseline 5,68 t/ha · M3 6,19 t/ha · M4 5,44 t/ha
 *   Cekaman panas 13 hari, panen M4 turun 4,2% dari M0.
 * File simulator (sim_engine.js dll.) tidak diubah dan tidak dipanggil.
 * ============================================================ */
"use strict";

const DEV = new URLSearchParams(location.search).has("dev");
const DEV_MODE = new URLSearchParams(location.search).get("dev");
const SKIP_COUNT = DEV && DEV_MODE !== "count"; // mode uji: lewati 3-2-1

const CFG = {
  startYield: 5.5,       // t/ha saat mulai
  yieldSave: 0.03,       // tiap gangguan tertangkal
  yieldMiss: -0.1,       // tiap gangguan lolos
  yieldDeath: -0.15,     // tiap tanaman mati (tambahan)
  minYield: 2.0,
  maxYield: 7.0,
  target: 7.0,           // acuan BPS
  plantHP: 3,
  threatLife: 1600,      // ms sebelum gangguan lolos

  waves: [
    {
      name: "Baseline 2024", sub: "CO₂ 402 ppm · cuaca normal", sky: "w1",
      duration: 15000, spawnEvery: 950, maxAlive: 2
    },
    {
      name: "2050-an", sub: "CO₂ 502 ppm · suhu +0,9 °C", sky: "w2",
      duration: 15000, spawnEvery: 700, maxAlive: 3
    },
    {
      name: "2080-an", sub: "CO₂ 702 ppm · suhu +2,9 °C", sky: "w3",
      duration: 15000, spawnEvery: 500, maxAlive: 4
    }
  ],

  types: [
    { icon: "☀️", label: "cekaman panas" },
    { icon: "💧", label: "kekeringan" },
    { icon: "🐛", label: "hama" }
  ]
};

/* ---------------- elemen ---------------- */
const $ = (id) => document.getElementById(id);
const els = {
  stage: $("stage"),
  sky: $("sky"),
  waveLabel: $("wave-label"),
  waveSub: $("wave-sub"),
  yieldValue: $("yield-value"),
  plantsLeft: $("plants-left"),
  combo: $("combo"),
  mute: $("mute"),
  progressFill: $("wave-progress-fill"),
  board: $("board"),
  banner: $("banner"),
  bannerTitle: $("banner-title"),
  bannerSub: $("banner-sub"),
  toast: $("toast"),
  hint: $("hint"),
  fx: $("fx-layer"),
  countdown: $("countdown"),
  countdownNum: $("countdown-num"),
  countdownLabel: $("countdown-label"),
  overlayStart: $("overlay-start"),
  overlayEnd: $("overlay-end"),
  overlayBoard: $("overlay-board"),
  btnStart: $("btn-start"),
  btnBoardStart: $("btn-board-start"),
  btnSave: $("btn-save"),
  btnAgain: $("btn-again"),
  btnBoardEnd: $("btn-board-end"),
  btnCloseBoard: $("btn-close-board"),
  endYield: $("end-yield-value"),
  endBarFill: $("end-bar-fill"),
  endBadge: $("end-badge"),
  endNote: $("end-note"),
  endSaves: $("end-saves"),
  endCombo: $("end-combo"),
  endPlants: $("end-plants"),
  playerName: $("player-name"),
  boardList: $("board-list")
};

/* ---------------- state ---------------- */
const state = {
  running: false,
  paused: true,
  session: 0,
  wave: 0,
  waveEndsAt: 0,
  nextSpawnAt: 0,
  yield: CFG.startYield,
  combo: 0,
  bestCombo: 0,
  saves: 0,
  misses: 0,
  deaths: 0,
  saved: false,
  plants: [],
  threats: new Set()
};

/* ---------------- util ---------------- */
const fmt = (n) => n.toFixed(2).replace(".", ",");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hide = (el) => el.classList.add("hidden");
const show = (el) => el.classList.remove("hidden");
const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];

/* ---------------- panggung responsif ---------------- */
const PORTRAIT_MQ = window.matchMedia("(orientation: portrait) and (max-width: 900px)");

function fitStage() {
  if (PORTRAIT_MQ.matches) {
    // Di HP tegak panggung mengisi layar penuh lewat CSS (tanpa skala).
    els.stage.style.transform = "none";
    return;
  }
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  els.stage.style.transform = "scale(" + scale + ")";
}
window.addEventListener("resize", fitStage);
window.addEventListener("orientationchange", fitStage);
fitStage();

/* ---------------- suara ---------------- */
const audio = (() => {
  let ctx = null;
  let muted = localStorage.getItem("buncis.muted") === "1";

  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function blip(freq, dur, opts) {
    if (muted) return;
    const c = ac();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    const opt = opts || {};
    o.type = opt.type || "square";
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (opt.to) o.frequency.exponentialRampToValueAtTime(opt.to, c.currentTime + dur);
    g.gain.setValueAtTime(opt.vol || 0.045, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur + 0.02);
  }

  return {
    isMuted: () => muted,
    toggle() {
      muted = !muted;
      localStorage.setItem("buncis.muted", muted ? "1" : "0");
      if (!muted) blip(720, 0.08);
      return muted;
    },
    count(n) {
      if (n > 0) {
        blip(380 + (3 - n) * 90, 0.14, { type: "square", vol: 0.055 });
      } else {
        blip(784, 0.12, { type: "square", vol: 0.06 });
        setTimeout(() => blip(1046, 0.26, { type: "square", vol: 0.06 }), 110);
      }
    },
    save() { blip(680, 0.07); },
    combo() {
      blip(880, 0.08);
      setTimeout(() => blip(1180, 0.1), 70);
    },
    miss() { blip(200, 0.16, { type: "sawtooth", vol: 0.055, to: 120 }); },
    death() { blip(150, 0.3, { type: "triangle", vol: 0.07, to: 70 }); },
    wave() {
      blip(520, 0.12, { type: "triangle" });
      setTimeout(() => blip(780, 0.16, { type: "triangle" }), 120);
    },
    end() {
      [523, 659, 784, 1046].forEach((f, i) =>
        setTimeout(() => blip(f, 0.14, { type: "triangle", vol: 0.05 }), i * 110));
    }
  };
})();

/* ---------------- papan skor ---------------- */
const LB_KEY = "jagabuncis.lb.v1";

function loadLB() {
  try {
    const raw = JSON.parse(localStorage.getItem(LB_KEY));
    return Array.isArray(raw) ? raw : [];
  } catch (e) {
    return [];
  }
}

function saveLB(list) {
  try {
    localStorage.setItem(LB_KEY, JSON.stringify(list.slice(0, 5)));
  } catch (e) { /* penyimpanan penuh / mode privat */ }
}

function addScore(entry) {
  const list = loadLB();
  list.push(entry);
  list.sort((a, b) => (b.yield - a.yield) || (b.combo - a.combo) || (a.ts - b.ts));
  saveLB(list);
}

function renderBoard() {
  const list = loadLB();
  els.boardList.innerHTML = "";
  if (!list.length) {
    const empty = document.createElement("li");
    empty.className = "board-empty";
    empty.style.display = "block";
    empty.textContent = "Belum ada skor — jadilah yang pertama.";
    els.boardList.appendChild(empty);
    return;
  }
  const medals = ["🥇", "🥈", "🥉", "4.", "5."];
  list.forEach((row, i) => {
    const li = document.createElement("li");
    li.innerHTML =
      '<span class="rank">' + medals[i] + '</span>' +
      '<span class="lb-name"></span>' +
      '<span class="lb-yield">' + fmt(row.yield) + ' t/ha</span>' +
      '<span class="lb-sub">combo ' + row.combo + '</span>';
    li.querySelector(".lb-name").textContent = row.name;
    els.boardList.appendChild(li);
  });
}

/* ---------------- papan permainan ---------------- */
function buildBoard() {
  els.board.innerHTML = "";
  state.plants = [];
  state.threats.clear();
  for (let i = 0; i < 12; i++) {
    const tile = document.createElement("div");
    tile.className = "tile";

    const plant = document.createElement("div");
    plant.className = "plant";
    plant.textContent = "🌿";
    tile.appendChild(plant);

    const plantState = { el: tile, plantEl: plant, hp: CFG.plantHP, dead: false, threat: null };
    tile._plant = plantState;
    tile.addEventListener("pointerdown", () => {
      if (plantState.threat) saveThreat(plantState.threat, plantState);
    });

    els.board.appendChild(tile);
    state.plants.push(plantState);
  }
}

function spawnThreat(now) {
  const free = state.plants.filter((p) => !p.dead && !p.threat);
  if (!free.length) return;
  const target = rand(free);
  const type = rand(CFG.types);

  const el = document.createElement("button");
  el.type = "button";
  el.className = "threat";
  el.setAttribute("aria-label", "Tangkal " + type.label);
  el.style.setProperty("--life", CFG.threatLife + "ms");
  el.innerHTML = '<span class="t-ico">' + type.icon + '</span><span class="t-bar"><i></i></span>';

  const threat = { el: el, type: type, born: now, tile: target };
  el.addEventListener("pointerdown", (ev) => {
    ev.stopPropagation();
    ev.preventDefault();
    saveThreat(threat, target, ev);
  });

  target.el.appendChild(el);
  target.threat = threat;
  state.threats.add(threat);
}

function removeThreat(threat, tile) {
  if (!state.threats.has(threat)) return false;
  threat.el.remove();
  if (tile) tile.threat = null;
  state.threats.delete(threat);
  return true;
}

function saveThreat(threat, tile, ev) {
  if (!removeThreat(threat, tile)) return;

  state.saves++;
  state.combo++;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  state.yield = clamp(state.yield + CFG.yieldSave, CFG.minYield, CFG.maxYield);

  floatText(tile, "+0,03", "gain");
  if (ev) ringAt(ev);
  audio.save();
  updateHUD();

  if (state.combo > 0 && state.combo % 5 === 0) {
    toast("PANEN EMAS ×" + state.combo);
    audio.combo();
  }
}

function expireThreat(threat) {
  if (!removeThreat(threat, threat.tile)) return;

  state.combo = 0;
  state.misses++;
  state.yield = clamp(state.yield + CFG.yieldMiss, CFG.minYield, CFG.maxYield);

  floatText(threat.tile, "−0,10", "loss");
  damagePlant(threat.tile);
  audio.miss();
  updateHUD();
}

function damagePlant(tile) {
  tile.hp = Math.max(0, tile.hp - 1);
  tile.el.classList.toggle("damaged", tile.hp === 2);
  tile.el.classList.toggle("critical", tile.hp === 1);

  if (tile.hp === 0 && !tile.dead) {
    tile.dead = true;
    tile.plantEl.textContent = "🥀";
    tile.el.classList.add("dead");
    state.deaths++;
    state.yield = clamp(state.yield + CFG.yieldDeath, CFG.minYield, CFG.maxYield);
    floatText(tile, "−0,15", "loss");
    audio.death();
    scheduleRespawn(tile);
  }
}

/* Tanaman yang mati tumbuh lagi sebagai bibit setelah beberapa detik,
   supaya papan tidak kosong dan permainan tetap seru sampai gelombang akhir. */
function scheduleRespawn(tile) {
  const session = state.session;
  setTimeout(() => {
    if (session !== state.session) return;
    if (!state.running || !tile.el.isConnected) return;
    tile.dead = false;
    tile.hp = 2;
    tile.plantEl.textContent = "🌱";
    tile.el.classList.remove("dead", "critical");
    tile.el.classList.add("damaged");
    updateHUD();
    setTimeout(() => {
      if (session === state.session && !tile.dead) tile.plantEl.textContent = "🌿";
    }, 1200);
  }, 3200);
}

/* ---------------- efek visual ---------------- */
function stagePoint(ev) {
  const rect = els.stage.getBoundingClientRect();
  const layoutW = els.stage.offsetWidth || 1280;
  const layoutH = els.stage.offsetHeight || 720;
  const sx = layoutW ? rect.width / layoutW : 1;
  const sy = layoutH ? rect.height / layoutH : 1;
  return {
    x: (ev.clientX - rect.left) / sx,
    y: (ev.clientY - rect.top) / sy
  };
}

function ringAt(ev) {
  const p = stagePoint(ev);
  const ring = document.createElement("span");
  ring.className = "fx-ring";
  ring.style.left = p.x + "px";
  ring.style.top = p.y + "px";
  els.fx.appendChild(ring);
  setTimeout(() => ring.remove(), 520);
}

function floatText(tile, text, kind) {
  const f = document.createElement("span");
  f.className = "fx-float " + kind;
  f.textContent = text;
  f.style.left = 50 + (Math.random() * 10 - 5) + "%";
  tile.el.appendChild(f);
  setTimeout(() => f.remove(), 920);
}

function toast(text) {
  els.toast.textContent = text;
  els.toast.classList.remove("show");
  void els.toast.offsetWidth;
  els.toast.classList.add("show");
}

/* ---------------- HUD ---------------- */
function updateHUD() {
  els.yieldValue.innerHTML = fmt(state.yield) + " <span>t/ha</span>";
  els.combo.textContent = "COMBO ×" + state.combo;
  els.combo.classList.toggle("hot", state.combo >= 5);
  const alive = state.plants.filter((p) => !p.dead).length;
  els.plantsLeft.textContent = "🌿 " + alive;
}

/* ---------------- alur gelombang ---------------- */
function blurFocus() {
  if (document.activeElement && document.activeElement.blur) {
    document.activeElement.blur();
  }
}

function startGame() {
  hide(els.overlayStart);
  hide(els.overlayEnd);
  hide(els.overlayBoard);
  hide(els.hint);
  hide(els.banner);

  state.session++;
  const session = state.session;
  state.running = true;
  state.paused = true;
  state.wave = 0;
  state.waveEndsAt = 0;
  state.nextSpawnAt = 0;
  state.yield = CFG.startYield;
  state.combo = 0;
  state.bestCombo = 0;
  state.saves = 0;
  state.misses = 0;
  state.deaths = 0;
  state.saved = false;

  state.threats.forEach((th) => th.el.remove());
  state.threats.clear();
  buildBoard();

  els.btnSave.disabled = false;
  els.btnSave.textContent = "Simpan skor";
  els.progressFill.style.width = "100%";
  els.progressFill.dataset.wave = "0";
  els.endBarFill.style.width = "0%";
  els.waveLabel.textContent = "Bersiap…";
  els.waveSub.textContent = "Jaga 12 tanaman buncis";
  els.sky.className = "w1";
  updateHUD();

  blurFocus();

  if (window.GameCountdown) {
    GameCountdown.run({
      el: els.countdown,
      numEl: els.countdownNum,
      labelEl: els.countdownLabel,
      instant: SKIP_COUNT,
      onStep: (n) => audio.count(n),
      onDone: () => beginRound(session)
    });
  } else {
    beginRound(session);
  }
}

function beginRound(session) {
  if (!state.running || session !== state.session) return;
  showBanner(0, () => startWave(0));
}

function showBanner(index, done) {
  const wave = CFG.waves[index];
  const session = state.session;
  state.paused = true;
  els.bannerTitle.textContent = "Gelombang " + (index + 1) + " — " + wave.name;
  els.bannerSub.textContent = wave.sub;
  show(els.banner);
  els.banner.classList.remove("pop");
  void els.banner.offsetWidth;
  els.banner.classList.add("pop");

  const delay = DEV ? 600 : 2300;
  setTimeout(() => {
    if (session !== state.session) return;
    hide(els.banner);
    if (done) done();
  }, delay);
}

function startWave(index) {
  if (!state.running) return;
  const wave = CFG.waves[index];
  state.wave = index;
  state.paused = false;
  state.waveEndsAt = performance.now() + wave.duration;
  state.nextSpawnAt = performance.now() + 500;

  els.sky.className = wave.sky;
  els.waveLabel.textContent = "Gelombang " + (index + 1) + " · " + wave.name;
  els.waveSub.textContent = wave.sub;
  els.progressFill.style.width = "100%";
  els.progressFill.dataset.wave = String(index);

  if (index === 0) {
    show(els.hint);
    setTimeout(() => hide(els.hint), 4200);
  }
}

function endWave() {
  state.paused = true;
  state.threats.forEach((th) => {
    th.el.remove();
    if (th.tile) th.tile.threat = null;
  });
  state.threats.clear();

  if (state.wave >= CFG.waves.length - 1) {
    finishGame();
    return;
  }

  const next = state.wave + 1;
  audio.wave();
  showBanner(next, () => startWave(next));
}

function finishGame() {
  state.running = false;

  const alive = state.plants.filter((p) => !p.dead).length;
  const y = state.yield;

  els.endYield.textContent = fmt(y);
  els.endBadge.textContent = badgeFor(y);
  els.endSaves.textContent = String(state.saves);
  els.endCombo.textContent = String(state.bestCombo);
  els.endPlants.textContent = alive + "/12";
  els.endNote.textContent = noteFor(y, state.deaths);
  els.playerName.value = localStorage.getItem("jagabuncis.name") || "";
  els.endBarFill.style.width = clamp((y / 7.5) * 100, 0, 100) + "%";

  show(els.overlayEnd);
  audio.end();
}

function badgeFor(y) {
  if (y >= 6.8) return "Juara 2080";
  if (y >= 6.3) return "Ahli Iklim";
  if (y >= 5.8) return "Petani Adaptif";
  if (y >= 5.2) return "Petani Tangguh";
  return "Petani Pemula";
}

function noteFor(y, deaths) {
  if (deaths === 0 && y >= 6.3) {
    return "Hampir sempurna! Tetap ingat: pada skenario 2080-an cekaman panas menekan hasil 4,2% " +
      "dibanding baseline — panas lebih menentukan daripada tambahan CO₂.";
  }
  return "Skenario 2080-an memangkas hasil 4,2% dibanding baseline: 13 hari cekaman panas " +
    "lebih menentukan daripada tambahan CO₂.";
}

/* ---------------- loop utama ---------------- */
function step(ts) {
  const wave = CFG.waves[state.wave];
  const left = state.waveEndsAt - ts;

  els.progressFill.style.width = clamp((left / wave.duration) * 100, 0, 100) + "%";

  if (ts >= state.nextSpawnAt && state.threats.size < wave.maxAlive) {
    spawnThreat(ts);
    state.nextSpawnAt = ts + wave.spawnEvery * (0.75 + Math.random() * 0.6);
  }

  Array.from(state.threats).forEach((th) => {
    if (ts - th.born >= CFG.threatLife) expireThreat(th);
  });

  if (left <= 0) endWave();
}

setInterval(() => {
  if (!state.running || state.paused) return;
  step(performance.now());
}, 30);

/* ---------------- kontrol ---------------- */
els.btnStart.addEventListener("click", startGame);
els.btnAgain.addEventListener("click", startGame);

function openBoard() {
  renderBoard();
  show(els.overlayBoard);
  els.btnCloseBoard.focus({ preventScroll: true });
}

els.btnBoardStart.addEventListener("click", openBoard);
els.btnBoardEnd.addEventListener("click", openBoard);

els.btnCloseBoard.addEventListener("click", () => hide(els.overlayBoard));

els.btnSave.addEventListener("click", () => {
  if (state.saved) return;
  const name = (els.playerName.value.trim() || "Tanpa Nama").slice(0, 12);
  localStorage.setItem("jagabuncis.name", name);

  addScore({
    name: name,
    yield: Number(state.yield.toFixed(2)),
    combo: state.bestCombo,
    plants: state.plants.filter((p) => !p.dead).length,
    ts: Date.now()
  });

  state.saved = true;
  els.btnSave.disabled = true;
  els.btnSave.textContent = "Tersimpan ✓";
  openBoard();
});

els.mute.addEventListener("click", () => {
  const muted = audio.toggle();
  if (window.GameMusic) GameMusic.setMuted(muted);
  els.mute.textContent = muted ? "🔇" : "🔊";
  els.mute.title = muted ? "Nyalakan musik & suara" : "Matikan musik & suara";
});

if (audio.isMuted()) {
  els.mute.textContent = "🔇";
  els.mute.title = "Nyalakan musik & suara";
} else {
  els.mute.title = "Matikan musik & suara";
}

window.addEventListener("keydown", (e) => {
  if (e.code !== "Space") return;
  const tag = (document.activeElement && document.activeElement.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  if (!els.overlayBoard.classList.contains("hidden")) return;
  e.preventDefault();
  if (!els.overlayStart.classList.contains("hidden") || !els.overlayEnd.classList.contains("hidden")) {
    startGame();
  }
});

/* ---------------- mode uji (screenshot) ---------------- */
if (DEV) {
  window.addEventListener("load", () => {
    setTimeout(() => {
      const mode = new URLSearchParams(location.search).get("dev");
      if (mode === "end") {
        startGame();
        state.running = false;
        state.paused = true;
        state.yield = 5.82;
        state.saves = 47;
        state.bestCombo = 12;
        state.plants.forEach((p, i) => {
          if (i % 5 === 0) { p.dead = true; p.plantEl.textContent = "🥀"; p.el.classList.add("dead"); }
        });
        finishGame();
      } else if (mode === "board") {
        hide(els.overlayStart);
        [
          { name: "Rani", yield: 6.85, combo: 34, ts: Date.now() },
          { name: "Bagas", yield: 6.42, combo: 28, ts: Date.now() + 1 },
          { name: "Nadia", yield: 5.97, combo: 19, ts: Date.now() + 2 }
        ].forEach(addScore);
        openBoard();
      } else if (mode === "auto") {
        startGame();
        setInterval(() => {
          document.querySelectorAll(".threat").forEach((el) => {
            const r = el.getBoundingClientRect();
            el.dispatchEvent(new PointerEvent("pointerdown", {
              bubbles: true, cancelable: true,
              clientX: r.left + r.width / 2, clientY: r.top + r.height / 2
            }));
          });
        }, 150);
        setTimeout(() => {
          if (!state.running) {
            els.playerName.value = "Uji";
            els.btnSave.click();
          }
        }, 48000);
      } else if (mode === "threat") {
        startGame();
        state.paused = true;
        CFG.threatLife = 60000;
        [0, 4, 9].forEach(() => spawnThreat(performance.now()));
        document.querySelectorAll(".threat").forEach((el) => {
          el.style.animation = "none";
          el.style.opacity = "1";
          const bar = el.querySelector(".t-bar i");
          if (bar) { bar.style.animation = "none"; bar.style.transform = "scaleX(0.65)"; }
        });
      } else {
        startGame();
      }
    }, 60);
  });
}
