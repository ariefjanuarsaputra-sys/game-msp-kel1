/* ============================================================
 * PANEN KILAT — mini game tebas untuk showcase PBL MSP
 * ------------------------------------------------------------
 * Aturan main:
 *   - 60 detik, tiga fase iklim (2024 -> 2050-an -> 2080-an)
 *   - Polong beterbangan dari bawah; tahan klik lalu geser untuk menebas
 *   - Kena polong  : +0,05 t/ha
 *   - Kena bunga   : -0,15 t/ha (calon polong hilang) + kombo hangus
 *   - Kena batu    : -0,10 t/ha + kombo hangus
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

const W0 = 1280;
const H0 = 720;
let W = W0;
let H = H0;
let scaleY = 1;   // rasio tinggi arena terhadap 720 (untuk fisika di HP tegak)

const CFG = {
  duration: 60000,

  startYield: 4.60,
  podGain: 0.04,
  flowerPenalty: 0.15,
  rockPenalty: 0.10,
  minYield: 2.0,
  maxYield: 7.0,
  target: 7.0,

  gravity: 1180,

  phases: [
    {
      name: "Baseline 2024", sub: "CO₂ 402 ppm · cuaca normal", sky: "w1",
      spawnEvery: 700, burst: [1, 2], speed: 1.0,
      mix: { pod: 0.80, flower: 0.11, rock: 0.09 }
    },
    {
      name: "2050-an", sub: "CO₂ 502 ppm · suhu +0,9 °C", sky: "w2",
      spawnEvery: 620, burst: [1, 2, 2], speed: 1.07,
      mix: { pod: 0.70, flower: 0.16, rock: 0.14 }
    },
    {
      name: "2080-an", sub: "CO₂ 702 ppm · suhu +2,9 °C", sky: "w3",
      spawnEvery: 520, burst: [1, 2, 2, 3], speed: 1.15,
      mix: { pod: 0.62, flower: 0.19, rock: 0.19 }
    }
  ]
};

/* ---------------- elemen ---------------- */
const $ = (id) => document.getElementById(id);
const els = {
  stage: $("stage"),
  sky: $("sky"),
  canvas: $("canvas"),
  hud: $("hud"),
  timebar: $("timebar"),
  phaseLabel: $("phase-label"),
  phaseSub: $("phase-sub"),
  yieldValue: $("yield-value"),
  podsCount: $("pods-count"),
  combo: $("combo"),
  timer: $("timer"),
  mute: $("mute"),
  timebarFill: $("timebar-fill"),
  banner: $("banner"),
  bannerTitle: $("banner-title"),
  bannerSub: $("banner-sub"),
  hint: $("hint"),
  flash: $("flash"),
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
  endPods: $("end-pods"),
  endCombo: $("end-combo"),
  endMiss: $("end-miss"),
  playerName: $("player-name"),
  boardList: $("board-list")
};

const ctx = els.canvas.getContext("2d");

/* ---------------- state ---------------- */
const state = {
  mode: "idle",          // idle | playing | ended | demo
  session: 0,
  startedAt: 0,
  phase: 0,
  yield: CFG.startYield,
  pods: 0,
  mistakes: 0,
  combo: 0,
  bestCombo: 0,
  saved: false,

  spawnAt: 0,
  objects: [],
  particles: [],
  floats: [],
  slashes: [],
  trail: [],
  slicing: false,
  lastPointer: null,
  swipeCount: 0,
  goldShown: false,
  shake: 0,
  demoFx: false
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
    // HP tegak: kanvas mengisi seluruh layar dengan arena memanjang ke bawah.
    els.stage.style.transform = "none";
    const vw = els.stage.clientWidth || window.innerWidth || 390;
    const vh = els.stage.clientHeight || window.innerHeight || 844;
    W = 720;
    H = Math.max(900, Math.round(720 * (vh / Math.max(1, vw))));
    scaleY = H / H0;
  } else {
    W = W0;
    H = H0;
    scaleY = 1;
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    els.stage.style.transform = "scale(" + scale + ")";
  }
  els.canvas.width = W;
  els.canvas.height = H;
}
window.addEventListener("resize", fitStage);
window.addEventListener("orientationchange", fitStage);
fitStage();

/* ---------------- suara ---------------- */
const audio = (() => {
  let actx = null;
  let muted = localStorage.getItem("buncis.muted") === "1";

  function ac() {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { actx = new AC(); } catch (e) { return null; }
    }
    if (actx.state === "suspended") actx.resume();
    return actx;
  }

  function blip(freq, dur, opts) {
    if (muted) return;
    const c = ac();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    const opt = opts || {};
    o.type = opt.type || "triangle";
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (opt.to) o.frequency.exponentialRampToValueAtTime(opt.to, c.currentTime + dur);
    g.gain.setValueAtTime(opt.vol || 0.04, c.currentTime);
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
      if (!muted) blip(760, 0.08);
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
    slice() { blip(720, 0.055, { type: "triangle", vol: 0.045, to: 1500 }); },
    bad() { blip(240, 0.16, { type: "sawtooth", vol: 0.05, to: 120 }); },
    rock() { blip(140, 0.22, { type: "square", vol: 0.055, to: 70 }); },
    gold() {
      [880, 1180, 1568].forEach((f, i) =>
        setTimeout(() => blip(f, 0.1, { vol: 0.05 }), i * 70));
    },
    wave() {
      blip(520, 0.12, { vol: 0.045 });
      setTimeout(() => blip(780, 0.15, { vol: 0.045 }), 120);
    },
    start() { blip(660, 0.09); setTimeout(() => blip(990, 0.12), 90); },
    end() {
      [523, 659, 784, 1046].forEach((f, i) =>
        setTimeout(() => blip(f, 0.14, { vol: 0.05 }), i * 110));
    }
  };
})();

/* ---------------- papan skor ---------------- */
const LB_KEY = "panenkilat.lb.v1";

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
      '<span class="lb-sub">' + (row.pods || 0) + ' polong</span>';
    li.querySelector(".lb-name").textContent = row.name;
    els.boardList.appendChild(li);
  });
}

/* ---------------- objek ---------------- */
function buildRockShape(r) {
  const n = 7;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.72 + Math.random() * 0.42);
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.88]);
  }
  return pts;
}

function makeObject(type, x, y) {
  const o = {
    type: type, x: x, y: y, vx: 0, vy: 0, g: CFG.gravity,
    rot: Math.random() * Math.PI * 2, spin: 0,
    dead: false
  };
  if (type === "pod") {
    o.len = 100;
    o.wid = 44;
  } else if (type === "flower") {
    o.hitR = 35;
  } else {
    o.hitR = 32;
    o.shape = buildRockShape(30);
  }
  return o;
}

function spawnObject(offsetX) {
  const ph = CFG.phases[state.phase];
  const r = Math.random();
  const type = r < ph.mix.pod ? "pod"
    : r < ph.mix.pod + ph.mix.flower ? "flower"
      : "rock";

  const x = clamp(170 + Math.random() * (W - 340) + offsetX, 110, W - 110);
  const y = H + 70 + Math.random() * 50;

  const o = makeObject(type, x, y);
  const g = CFG.gravity * ph.speed * scaleY;
  const rise = (430 + Math.random() * 140) * scaleY;   // tinggi lompatan, aman di bawah HUD
  o.g = g;
  o.vy = -Math.sqrt(2 * g * rise);
  o.vx = (W / 2 - x) * (0.10 + Math.random() * 0.16);
  o.spin = (Math.random() - 0.5) * 5;

  state.objects.push(o);
}

function spawnBurst(now) {
  const ph = CFG.phases[state.phase];
  const count = rand(ph.burst);
  const spread = 96;
  for (let i = 0; i < count; i++) {
    spawnObject((i - (count - 1) / 2) * spread * (Math.random() < 0.5 ? -1 : 1));
  }
  state.spawnAt = now + ph.spawnEvery * (0.8 + Math.random() * 0.55);
}

/* ---------------- tebasan ---------------- */
function segCircle(ax, ay, bx, by, cx, cy, r) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 0) t = ((cx - ax) * dx + (cy - ay) * dy) / len2;
  t = clamp(t, 0, 1);
  const px = ax + dx * t;
  const py = ay + dy * t;
  const ex = cx - px;
  const ey = cy - py;
  return ex * ex + ey * ey <= r * r;
}

function hitsObject(o, a, b) {
  if (o.type === "pod") {
    const c = Math.cos(o.rot) * 21;
    const s = Math.sin(o.rot) * 21;
    return segCircle(a.x, a.y, b.x, b.y, o.x + c, o.y + s, 26) ||
      segCircle(a.x, a.y, b.x, b.y, o.x - c, o.y - s, 26);
  }
  return segCircle(a.x, a.y, b.x, b.y, o.x, o.y, o.hitR);
}

function sliceSegment(a, b) {
  if (state.mode !== "playing") return;
  let gained = 0;

  for (const o of state.objects) {
    if (o.dead) continue;
    if (!hitsObject(o, a, b)) continue;
    o.dead = true;
    onSlice(o, a, b);
    if (o.type === "pod") gained++;
  }

  if (gained) {
    state.swipeCount += gained;
    if (state.pods > 0) hide(els.hint);
    if (state.swipeCount >= 3 && !state.goldShown) {
      state.goldShown = true;
      addFloat({
        x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 36,
        text: "TEBASAN EMAS ×" + state.swipeCount, kind: "gold", life: 1100, size: 30
      });
      audio.gold();
    }
  }
}

function onSlice(o, a, b) {
  state.slashes.push({ a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, t: performance.now() });

  if (o.type === "pod") {
    state.pods++;
    state.combo++;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    state.yield = clamp(state.yield + CFG.podGain, CFG.minYield, CFG.maxYield);
    burst(o, "#9ad86d", 9);
    addFloat({ x: o.x, y: o.y, text: "+" + fmt(CFG.podGain), kind: "good", life: 780, size: 24 });
    audio.slice();
  } else if (o.type === "flower") {
    state.mistakes++;
    state.combo = 0;
    state.yield = clamp(state.yield - CFG.flowerPenalty, CFG.minYield, CFG.maxYield);
    burst(o, "#fff0c8", 12);
    addFloat({ x: o.x, y: o.y, text: "−" + fmt(CFG.flowerPenalty) + " bunga", kind: "bad", life: 1000, size: 26 });
    flashScreen();
    audio.bad();
  } else {
    state.mistakes++;
    state.combo = 0;
    state.yield = clamp(state.yield - CFG.rockPenalty, CFG.minYield, CFG.maxYield);
    burst(o, "#cfc9bf", 12);
    addFloat({ x: o.x, y: o.y, text: "−" + fmt(CFG.rockPenalty) + " batu", kind: "bad", life: 1000, size: 26 });
    state.shake = 1;
    audio.rock();
  }

  updateHUD();
}

/* ---------------- efek ---------------- */
function burst(o, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 110 + Math.random() * 340;
    state.particles.push({
      x: o.x, y: o.y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0.5 + Math.random() * 0.45,
      ttl: 0.95,
      size: 3 + Math.random() * 5,
      color: Math.random() < 0.28 ? "#ffffff" : color,
      gravity: 1500
    });
  }
}

function addFloat(f) {
  state.floats.push({
    x: f.x, y: f.y, text: f.text, kind: f.kind,
    life: f.life, ttl: f.life, size: f.size
  });
}

function flashScreen() {
  els.flash.classList.remove("on");
  void els.flash.offsetWidth;
  els.flash.classList.add("on");
}

/* ---------------- HUD ---------------- */
function updateHUD() {
  els.yieldValue.innerHTML = fmt(state.yield) + " <span>t/ha</span>";
  els.yieldValue.classList.toggle("top", state.yield >= CFG.maxYield - 0.001);
  els.podsCount.textContent = state.pods;
  els.combo.textContent = "×" + state.combo;
  els.combo.classList.toggle("hot", state.combo >= 5);
}

function applyPhase(i) {
  const ph = CFG.phases[i];
  els.sky.className = ph.sky;
  els.phaseLabel.textContent = ph.name;
  els.phaseSub.textContent = ph.sub;
  els.timebarFill.className = i === 0 ? "" : "p" + i;
}

let bannerTimer = 0;
function showBanner(i) {
  const ph = CFG.phases[i];
  els.bannerTitle.textContent = "Fase " + (i + 1) + " — " + ph.name;
  els.bannerSub.textContent = ph.sub;
  els.banner.classList.remove("hidden");
  els.banner.classList.remove("pop");
  void els.banner.offsetWidth;
  els.banner.classList.add("pop");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => els.banner.classList.add("hidden"), 2400);
}

/* ---------------- alur permainan ---------------- */
let hintTimer = 0;

function blurFocus() {
  if (document.activeElement && document.activeElement.blur) {
    document.activeElement.blur();
  }
}

function startGame() {
  hide(els.overlayStart);
  hide(els.overlayEnd);
  hide(els.overlayBoard);
  hide(els.banner);
  hide(els.hint);

  state.session++;
  const session = state.session;
  state.mode = "countdown";
  state.startedAt = 0;
  state.phase = 0;
  state.yield = CFG.startYield;
  state.pods = 0;
  state.mistakes = 0;
  state.combo = 0;
  state.bestCombo = 0;
  state.saved = false;
  state.objects = [];
  state.particles = [];
  state.floats = [];
  state.slashes = [];
  state.trail = [];
  state.slicing = false;
  state.lastPointer = null;
  state.swipeCount = 0;
  state.goldShown = false;
  state.shake = 0;
  state.spawnAt = 0;

  els.btnSave.disabled = false;
  els.btnSave.textContent = "Simpan skor";
  els.endBarFill.style.width = "0%";
  els.timebarFill.style.width = "100%";
  els.timer.textContent = "60";
  els.timer.classList.remove("low");
  els.hud.classList.remove("idle");
  els.timebar.classList.remove("idle");

  applyPhase(0);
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
  if (session !== state.session || state.mode !== "countdown") return;
  state.mode = "playing";
  state.startedAt = performance.now();
  state.spawnAt = state.startedAt + 650;

  showBanner(0);
  show(els.hint);
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => hide(els.hint), 4500);

  audio.start();
}

function finishGame() {
  if (state.mode !== "playing") return;
  state.mode = "ended";
  state.slicing = false;
  state.trail = [];
  state.objects = [];
  state.particles = [];
  state.floats = [];
  state.slashes = [];

  hide(els.hint);
  hide(els.banner);
  els.hud.classList.add("idle");
  els.timebar.classList.add("idle");

  const y = state.yield;
  els.endYield.textContent = fmt(y);
  els.endBadge.textContent = badgeFor(y);
  els.endPods.textContent = String(state.pods);
  els.endCombo.textContent = String(state.bestCombo);
  els.endMiss.textContent = String(state.mistakes);
  els.endNote.textContent = noteFor(y, state.mistakes);
  els.playerName.value = localStorage.getItem("panenkilat.name") || "";
  els.endBarFill.style.width = clamp((y / 7.5) * 100, 0, 100) + "%";

  show(els.overlayEnd);
  audio.end();
}

function badgeFor(y) {
  if (y >= 6.8) return "Juara Panen";
  if (y >= 6.3) return "Ahli Iklim";
  if (y >= 5.8) return "Petani Adaptif";
  if (y >= 5.2) return "Petani Tangguh";
  return "Petani Pemula";
}

function noteFor(y, mistakes) {
  const parts = [];
  if (y >= CFG.target) {
    parts.push("Panen menembus acuan BPS 7,00 t/ha — panen penuh.");
  } else if (y >= 6.19) {
    parts.push("Panen setara puncak skenario M3 (6,19 t/ha).");
  } else if (y >= 5.68) {
    parts.push("Panen masih di atas baseline 2024 (5,68 t/ha).");
  } else {
    parts.push("Panen di bawah baseline 2024 (5,68 t/ha) — banyak calon polong yang hilang.");
  }

  if (mistakes === 0) {
    parts.push("Tanpa salah tebas: bunga terjaga.");
  } else {
    parts.push(mistakes + " salah tebas — bunga yang tertebas sama dengan calon polong yang hilang.");
  }

  parts.push("Di laporan, 13 hari cekaman panas menurunkan hasil 4,2% pada skenario 2080-an.");
  return parts.join(" ");
}

/* ---------------- loop utama ---------------- */
function tick(dt, now) {
  const elapsed = now - state.startedAt;
  const left = Math.max(0, CFG.duration - elapsed);

  els.timer.textContent = String(Math.ceil(left / 1000));
  els.timer.classList.toggle("low", left <= 10000);
  els.timebarFill.style.width = (left / CFG.duration) * 100 + "%";

  const nextPhase = elapsed < 20000 ? 0 : elapsed < 40000 ? 1 : 2;
  if (nextPhase !== state.phase) {
    state.phase = nextPhase;
    applyPhase(nextPhase);
    showBanner(nextPhase);
    audio.wave();
  }

  if (now >= state.spawnAt) spawnBurst(now);

  for (const o of state.objects) {
    o.vy += o.g * dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.rot += o.spin * dt;
    if (o.y > H + 180) o.dead = true;
  }
  if (state.objects.some((o) => o.dead)) {
    state.objects = state.objects.filter((o) => !o.dead);
  }

  for (const p of state.particles) {
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  if (state.particles.length) {
    state.particles = state.particles.filter((p) => p.life > 0);
  }

  for (const f of state.floats) {
    f.y -= 54 * dt;
    f.life -= dt * 1000;
  }
  if (state.floats.length) {
    state.floats = state.floats.filter((f) => f.life > 0);
  }

  if (state.slashes.length) {
    state.slashes = state.slashes.filter((s) => now - s.t < 200);
  }

  state.shake = Math.max(0, state.shake - dt * 4);

  if (left <= 0) finishGame();
}

/* ---------------- menggambar ---------------- */
function drawPod() {
  const len = 100;
  const wid = 44;
  const r = wid / 2;

  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, "#a4de78");
  g.addColorStop(0.42, "#6dbb4e");
  g.addColorStop(1, "#3d7a30");

  ctx.beginPath();
  ctx.moveTo(-len / 2 + r, -r);
  ctx.lineTo(len / 2 - r, -r);
  ctx.arc(len / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(-len / 2 + r, r);
  ctx.arc(-len / 2 + r, 0, r, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();

  ctx.globalAlpha = 0.3;
  ctx.strokeStyle = "#2f6b2a";
  ctx.lineWidth = 3;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(i * 24, 0, 11, -1.15, 1.15);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.moveTo(-len / 2 + 20, -r + 10);
  ctx.lineTo(len / 2 - 24, -r + 10);
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-len / 2 + 2, 0);
  ctx.lineTo(-len / 2 - 13, -7);
  ctx.strokeStyle = "#2f6b2a";
  ctx.lineWidth = 5;
  ctx.stroke();
}

function drawFlower() {
  const petals = 5;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2 - Math.PI / 2;
    const px = Math.cos(a) * 17;
    const py = Math.sin(a) * 17;
    ctx.beginPath();
    ctx.ellipse(px, py, 15, 12, a, 0, Math.PI * 2);
    ctx.fillStyle = "#fff8e8";
    ctx.fill();
    ctx.strokeStyle = "rgba(212,178,110,0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fillStyle = "#ffc93c";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-2.5, -2.5, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.fill();
}

function drawRock(o) {
  const pts = o.shape;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();

  const g = ctx.createLinearGradient(-20, -25, 18, 26);
  g.addColorStop(0, "#b9b3a8");
  g.addColorStop(0.5, "#948d81");
  g.addColorStop(1, "#6b655c");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(60,54,46,0.55)";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(-7, -9, 7, 4.5, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fill();
}

function drawObjects() {
  for (const o of state.objects) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.rot);
    ctx.shadowColor = "rgba(40, 30, 12, 0.28)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;

    if (o.type === "pod") drawPod();
    else if (o.type === "flower") drawFlower();
    else drawRock(o);

    ctx.restore();
  }
}

function drawParticles() {
  for (const p of state.particles) {
    const a = clamp(p.life / p.ttl, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSlashes(now) {
  for (const s of state.slashes) {
    const k = 1 - (now - s.t) / 200;
    if (k <= 0) continue;
    ctx.beginPath();
    ctx.moveTo(s.a.x, s.a.y);
    ctx.lineTo(s.b.x, s.b.y);
    ctx.strokeStyle = "rgba(255,255,255," + (0.9 * k).toFixed(3) + ")";
    ctx.lineWidth = 9 * k + 2;
    ctx.lineCap = "round";
    ctx.shadowColor = "rgba(255,220,120,0.9)";
    ctx.shadowBlur = 22 * k;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}

function drawTrail(now) {
  const pts = state.trail.filter((p) => now - p.t <= 165);
  if (pts.length < 2) return;

  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const a = Math.max(0, 1 - (now - p1.t) / 165);
    const w = 4 + 12 * (i / pts.length) * a;

    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.strokeStyle = "rgba(255,255,255," + (0.5 * a).toFixed(3) + ")";
    ctx.lineWidth = w;
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,214,102," + (0.85 * a).toFixed(3) + ")";
    ctx.lineWidth = Math.max(1, w * 0.45);
    ctx.stroke();
  }
}

function drawFloats() {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const f of state.floats) {
    const a = clamp(f.life / f.ttl, 0, 1);
    ctx.globalAlpha = a;
    const fsize = Math.round(f.size * (W < 1000 ? 1.35 : 1));
    ctx.font = "800 " + fsize + "px 'Segoe UI', system-ui, sans-serif";
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(30,24,12,0.4)";
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.kind === "bad" ? "#ff9d86"
      : f.kind === "gold" ? "#ffe066"
        : "#e2ffbd";
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function render(now) {
  ctx.clearRect(0, 0, W, H);

  if (state.shake > 0) {
    const s = state.shake * 9;
    ctx.save();
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }

  drawObjects();
  drawParticles();
  drawSlashes(now);
  drawTrail(now);
  drawFloats();

  if (state.shake > 0) ctx.restore();
}

let lastTs = 0;
setInterval(() => {
  const now = performance.now();
  if (state.mode === "playing") {
    const dt = lastTs ? Math.min(0.05, (now - lastTs) / 1000) : 0.016;
    lastTs = now;
    tick(dt, now);
  } else {
    lastTs = now;
  }
  if (state.mode === "demo" && state.demoFx) {
    // mode uji: jejak & kilat tebasan ditahan tetap segar agar bisa difoto
    state.trail.forEach((p) => { p.t = now; });
    state.slashes.forEach((s) => { s.t = now; });
  }
  render(now);
}, 16);

/* ---------------- masukan pemain ---------------- */
function canvasPoint(ev) {
  const r = els.canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - r.left) * (W / r.width),
    y: (ev.clientY - r.top) * (H / r.height)
  };
}

els.canvas.addEventListener("pointerdown", (ev) => {
  if (state.mode !== "playing") return;
  try { els.canvas.setPointerCapture(ev.pointerId); } catch (e) { /* abaikan */ }
  state.slicing = true;
  state.swipeCount = 0;
  state.goldShown = false;
  const p = canvasPoint(ev);
  state.trail = [{ x: p.x, y: p.y, t: performance.now() }];
  state.lastPointer = p;
  ev.preventDefault();
});

els.canvas.addEventListener("pointermove", (ev) => {
  if (!state.slicing || state.mode !== "playing") return;
  const p = canvasPoint(ev);
  const prev = state.lastPointer;
  const now = performance.now();

  state.trail.push({ x: p.x, y: p.y, t: now });
  if (state.trail.length > 26) state.trail.shift();

  if (prev) sliceSegment(prev, p);
  state.lastPointer = p;
  ev.preventDefault();
});

function endSwipe() {
  state.slicing = false;
  state.lastPointer = null;
}
els.canvas.addEventListener("pointerup", endSwipe);
els.canvas.addEventListener("pointercancel", endSwipe);
window.addEventListener("blur", endSwipe);

/* ---------------- tombol ---------------- */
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
  localStorage.setItem("panenkilat.name", name);

  addScore({
    name: name,
    yield: Number(state.yield.toFixed(2)),
    pods: state.pods,
    combo: state.bestCombo,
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
  const mode = new URLSearchParams(location.search).get("dev");

  window.addEventListener("load", () => {
    setTimeout(() => {
      if (mode === "end") {
        state.mode = "playing";
        state.startedAt = performance.now() - 55000;
        state.phase = 2;
        state.yield = 6.45;
        state.pods = 39;
        state.bestCombo = 14;
        state.mistakes = 2;
        applyPhase(2);
        updateHUD();
        finishGame();
      } else if (mode === "board") {
        hide(els.overlayStart);
        [
          { name: "Rani", yield: 6.85, pods: 45, combo: 21, ts: Date.now() },
          { name: "Bagas", yield: 6.42, pods: 37, combo: 16, ts: Date.now() + 1 },
          { name: "Nadia", yield: 5.97, pods: 30, combo: 11, ts: Date.now() + 2 }
        ].forEach(addScore);
        openBoard();
      } else if (mode === "scene") {
        state.mode = "demo";
        state.startedAt = performance.now();
        state.phase = 0;
        state.yield = 5.35;
        state.pods = 15;
        state.combo = 3;
        state.bestCombo = 6;
        applyPhase(0);
        updateHUD();
        hide(els.overlayStart);
        els.hud.classList.remove("idle");
        els.timebar.classList.remove("idle");
        const dx = W / W0;
        const dy = H / H0;
        const demo = [
          ["pod", 380 * dx, 300 * dy, -0.5],
          ["flower", 690 * dx, 400 * dy, 0.35],
          ["pod", 920 * dx, 290 * dy, 0.9],
          ["rock", 540 * dx, 520 * dy, 0.2]
        ];
        demo.forEach(([t, x, y, rot]) => {
          const o = makeObject(t, x, y);
          o.rot = rot;
          state.objects.push(o);
        });
      } else if (mode === "trail") {
        state.mode = "demo";
        state.demoFx = true;
        state.startedAt = performance.now();
        state.phase = 1;
        state.yield = 6.05;
        state.pods = 36;
        state.combo = 7;
        state.bestCombo = 9;
        applyPhase(1);
        updateHUD();
        els.hud.classList.remove("idle");
        els.timebar.classList.remove("idle");
        hide(els.overlayStart);

        const dx = W / W0;
        const dy = H / H0;
        const shape = [
          ["pod", 700 * dx, 330 * dy, -0.35],
          ["pod", 790 * dx, 510 * dy, 0.75],
          ["flower", 420 * dx, 545 * dy, 0.2],
          ["rock", 1000 * dx, 560 * dy, 1.0]
        ];
        shape.forEach(([t, x, y, rot]) => {
          const o = makeObject(t, x, y);
          o.rot = rot;
          state.objects.push(o);
        });

        const t0 = performance.now();
        state.trail = [
          { x: 290 * dx, y: 575 * dy }, { x: 350 * dx, y: 512 * dy }, { x: 420 * dx, y: 458 * dy },
          { x: 495 * dx, y: 410 * dy }, { x: 575 * dx, y: 368 * dy }, { x: 655 * dx, y: 340 * dy }
        ].map((p) => ({ x: p.x, y: p.y, t: t0 }));
        state.slashes.push({
          a: { x: 620 * dx, y: 348 * dy },
          b: { x: 790 * dx, y: 316 * dy },
          t: t0
        });
        addFloat({ x: 730 * dx, y: 282 * dy, text: "+" + fmt(CFG.podGain), kind: "good", life: 800, size: 26 });
        addFloat({ x: 430 * dx, y: 380 * dy, text: "TEBASAN EMAS ×3", kind: "gold", life: 1000, size: 30 });
        burst({ x: 700 * dx, y: 330 * dy }, "#9ad86d", 16);
      } else if (mode === "auto") {
        startGame();
        setInterval(() => {
          if (state.mode !== "playing") return;
          const pods = state.objects.filter((o) => o.type === "pod");
          if (!pods.length) return;
          const o = pods[Math.floor(Math.random() * pods.length)];
          swipeAt(o.x, o.y);
        }, 90);
        setTimeout(() => {
          if (state.mode === "ended") {
            els.playerName.value = "Uji";
            els.btnSave.click();
          }
        }, 61500);
      } else {
        startGame();
      }
    }, 60);
  });

  /* Bot memakai jalur masukan yang sama dengan pemain. */
  function swipeAt(sx, sy) {
    const r = els.canvas.getBoundingClientRect();
    const cx = r.left + (sx / W) * r.width;
    const cy = r.top + (sy / H) * r.height;
    const send = (type, x, y) => {
      els.canvas.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true,
        clientX: x, clientY: y, pointerId: 1, pointerType: "mouse", isPrimary: true
      }));
    };
    send("pointerdown", cx - 46, cy);
    send("pointermove", cx + 46, cy);
    send("pointerup", cx + 46, cy);
  }

  window.__panen = { state: state, CFG: CFG, startGame: startGame, finishGame: finishGame };
}
