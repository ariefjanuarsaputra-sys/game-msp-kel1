/* ============================================================
 * ULAT BUNCIS — mini game ular-ularan untuk showcase PBL MSP
 * ------------------------------------------------------------
 * Aturan main:
 *   - 60 detik, ulat berjalan di ladang 28 x 14 petak
 *   - Panah / WASD (atau geser mouse) untuk berbelok
 *   - Makan polong buncis: +1 polong, ulat bertambah 2 ruas
 *   - Tiap 4 dan 9 polong, fase iklim naik -> langit berubah & ulat makin cepat
 *   - Nabrak dinding atau badan sendiri = permainan selesai
 *   - Skor = jumlah polong yang dimakan (ditampilkan juga setara t/ha panen hilang)
 *
 * Angka acuan diambil dari laporan (bukan komputasi ulang):
 *   M0 baseline 5,68 t/ha · M3 6,19 t/ha · M4 5,44 t/ha
 *   Cekaman panas 13 hari, panen M4 turun 4,2% dari M0.
 * File simulator (sim_engine.js dll.) tidak diubah dan tidak dipanggil.
 * ============================================================ */
"use strict";

const params = new URLSearchParams(location.search);
const DEV = params.has("dev");
const DEV_MODE = params.get("dev");
const SKIP_COUNT = DEV && DEV_MODE !== "count"; // mode uji: lewati 3-2-1

const W0 = 1280;
const H0 = 720;
let W = W0;
let H = H0;
let COLS = 28;
let ROWS = 14;
let CELL = 36;
let BX = (W - COLS * CELL) / 2;   // 136
let BY = 150;
const TAU = Math.PI * 2;

const CFG = {
  duration: 60000,
  startLen: 4,
  grow: 2,
  baseSpeed: 6.4,       // petak per detik
  speedPerPod: 0.3,
  maxSpeed: 12,
  lossPerPod: 0.05,     // ilustrasi: t/ha panen hilang per polong (dari acuan laporan)
  phases: [
    { at: 0, name: "Baseline 2024", sub: "CO₂ 402 ppm · cuaca normal", sky: "w1", short: "2024" },
    { at: 4, name: "2050-an", sub: "CO₂ 502 ppm · suhu +0,9 °C", sky: "w2", short: "2050-an" },
    { at: 9, name: "2080-an", sub: "CO₂ 702 ppm · suhu +2,9 °C", sky: "w3", short: "2080-an" }
  ]
};

const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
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
  podsValue: $("pods-value"),
  lenCount: $("len-count"),
  timer: $("timer"),
  mute: $("mute"),
  timebarFill: $("timebar-fill"),
  banner: $("banner"),
  bannerTitle: $("banner-title"),
  bannerSub: $("banner-sub"),
  hint: $("hint"),
  flash: $("flash"),
  dpad: $("dpad"),
  countdown: $("countdown"),
  countdownNum: $("countdown-num"),
  countdownLabel: $("countdown-label"),
  overlayStart: $("overlay-start"),
  overlayEnd: $("overlay-end"),
  overlayPause: $("overlay-pause"),
  overlayBoard: $("overlay-board"),
  btnStart: $("btn-start"),
  btnBoardStart: $("btn-board-start"),
  btnSave: $("btn-save"),
  btnAgain: $("btn-again"),
  btnBoardEnd: $("btn-board-end"),
  btnCloseBoard: $("btn-close-board"),
  btnResume: $("btn-resume"),
  endPods: $("end-pods"),
  endLoss: $("end-loss"),
  endBadge: $("end-badge"),
  endNote: $("end-note"),
  endLen: $("end-len"),
  endTime: $("end-time"),
  endPhase: $("end-phase"),
  playerName: $("player-name"),
  boardList: $("board-list")
};

const ctx = els.canvas.getContext("2d");

/* ---------------- state ---------------- */
const state = {
  mode: "idle",          // idle | playing | paused | ended | demo
  session: 0,
  startedAt: 0,
  pausedAt: 0,
  pods: 0,
  saved: false,

  body: [],
  dir: { x: 1, y: 0 },
  queue: [],
  growPending: 0,
  food: null,
  moveAcc: 0,
  stepMs: 1000 / CFG.baseSpeed,

  phase: 0,
  bestPhase: 0,
  hintHidden: false,

  particles: [],
  floats: [],
  shake: 0,
  swipe: null
};

let botThink = null;

/* ---------------- util ---------------- */
const fmt = (n) => n.toFixed(2).replace(".", ",");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hide = (el) => el.classList.add("hidden");
const show = (el) => el.classList.remove("hidden");

/* ---------------- panggung responsif ---------------- */
const PORTRAIT_MQ = window.matchMedia("(orientation: portrait) and (max-width: 900px)");

function fitStage() {
  const mobile = PORTRAIT_MQ.matches;
  const active = state.mode === "playing" || state.mode === "paused" || state.mode === "countdown";
  const sameGrid = (mobile && COLS === 14) || (!mobile && COLS === 28);

  // Saat ronde berjalan dan orientasi tidak berubah, biarkan tata letak stabil.
  if (active && sameGrid) return;

  if (mobile) {
    els.stage.style.transform = "none";
    const vw = els.stage.clientWidth || window.innerWidth || 390;
    const vh = els.stage.clientHeight || window.innerHeight || 844;
    W = 720;
    H = Math.max(900, Math.round(720 * (vh / Math.max(1, vw))));
    if (!active) { COLS = 14; ROWS = 28; }
    const topPad = 200;
    const bottomPad = 285;
    CELL = Math.max(16, Math.floor(Math.min((W - 40) / COLS, (H - topPad - bottomPad) / ROWS)));
    BX = Math.round((W - COLS * CELL) / 2);
    BY = Math.round(topPad + Math.max(0, (H - topPad - bottomPad - ROWS * CELL) / 2));
  } else {
    W = W0;
    H = H0;
    if (!active) { COLS = 28; ROWS = 14; }
    if (COLS === 28 && ROWS === 14) {
      CELL = 36;
      BX = (W - COLS * CELL) / 2;
      BY = 150;
    } else {
      const topPad = 150;
      const bottomPad = 50;
      CELL = Math.max(10, Math.floor(Math.min((W - 40) / COLS, (H - topPad - bottomPad) / ROWS)));
      BX = Math.round((W - COLS * CELL) / 2);
      BY = topPad;
    }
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
    eat() {
      blip(640, 0.07, { vol: 0.05 });
      setTimeout(() => blip(900, 0.09, { vol: 0.05 }), 55);
    },
    wave() {
      blip(520, 0.12, { vol: 0.045 });
      setTimeout(() => blip(780, 0.15, { vol: 0.045 }), 120);
    },
    death() { blip(320, 0.38, { type: "sawtooth", vol: 0.055, to: 70 }); },
    start() {
      blip(620, 0.08, { vol: 0.045 });
      setTimeout(() => blip(930, 0.11, { vol: 0.045 }), 90);
    },
    end() {
      [523, 659, 784, 1046].forEach((f, i) =>
        setTimeout(() => blip(f, 0.14, { vol: 0.05 }), i * 110));
    }
  };
})();

/* ---------------- papan skor ---------------- */
const LB_KEY = "ulatbuncis.lb.v1";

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
  list.sort((a, b) => (b.pods - a.pods) || (b.len - a.len) || (a.ts - b.ts));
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
      '<span class="lb-pods">' + row.pods + ' polong</span>' +
      '<span class="lb-sub">panjang ' + (row.len || 4) + '</span>';
    li.querySelector(".lb-name").textContent = row.name;
    els.boardList.appendChild(li);
  });
}

/* ---------------- logika ular ---------------- */
function resetGame() {
  state.body = [];
  const startX = 6;
  const startY = Math.floor(ROWS / 2);
  for (let i = 0; i < CFG.startLen; i++) {
    state.body.push({ x: startX - i, y: startY });
  }
  state.dir = { x: 1, y: 0 };
  state.queue = [];
  state.growPending = 0;
  state.pods = 0;
  state.moveAcc = 0;
  state.stepMs = 1000 / CFG.baseSpeed;
  spawnFood();
}

function spawnFood() {
  const occupied = new Uint8Array(COLS * ROWS);
  for (const s of state.body) occupied[s.y * COLS + s.x] = 1;

  const free = [];
  for (let i = 0; i < occupied.length; i++) if (!occupied[i]) free.push(i);
  if (!free.length) { state.food = null; return; }

  const cell = free[Math.floor(Math.random() * free.length)];
  state.food = { x: cell % COLS, y: Math.floor(cell / COLS) };
}

function pushDir(d) {
  if (state.mode !== "playing") return;
  const last = state.queue.length
    ? state.queue[state.queue.length - 1]
    : state.dir;
  if (d.x === last.x && d.y === last.y) return;
  if (d.x === -last.x && d.y === -last.y) return;
  if (state.queue.length < 3) state.queue.push(d);
}

function setSpeed() {
  const sp = Math.min(CFG.maxSpeed, CFG.baseSpeed + state.pods * CFG.speedPerPod);
  state.stepMs = 1000 / sp;
}

function phaseIndexFor(pods) {
  let idx = 0;
  for (let i = 0; i < CFG.phases.length; i++) {
    if (pods >= CFG.phases[i].at) idx = i;
  }
  return idx;
}

function checkPhase() {
  const idx = phaseIndexFor(state.pods);
  if (idx !== state.phase) {
    state.phase = idx;
    state.bestPhase = Math.max(state.bestPhase, idx);
    applyPhase(idx);
    showBanner(idx);
    audio.wave();
  }
}

function moveSnake() {
  if (state.queue.length) state.dir = state.queue.shift();

  if (!state.hintHidden) {
    state.hintHidden = true;
    hide(els.hint);
  }

  const head = state.body[0];
  const nx = head.x + state.dir.x;
  const ny = head.y + state.dir.y;

  if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) {
    die("dinding");
    return;
  }

  const willGrow = !!(state.food && nx === state.food.x && ny === state.food.y);
  const solid = (willGrow || state.growPending > 0)
    ? state.body.length
    : state.body.length - 1;
  for (let i = 0; i < solid; i++) {
    if (state.body[i].x === nx && state.body[i].y === ny) {
      die("tubuh");
      return;
    }
  }

  state.body.unshift({ x: nx, y: ny });

  if (willGrow) {
    state.pods++;
    const fx = BX + nx * CELL + CELL / 2;
    const fy = BY + ny * CELL + CELL / 2;
    burstAt(fx, fy, "#9ad86d", 14);
    addFloat({ x: fx, y: fy - 16, text: "+1 polong", kind: "good", life: 760, size: 20 });
    audio.eat();

    state.growPending += CFG.grow - 1;
    spawnFood();
    setSpeed();
    checkPhase();
  } else if (state.growPending > 0) {
    state.growPending--;
  } else {
    state.body.pop();
  }

  updateHUD();
}

function die(reason) {
  if (state.mode !== "playing") return;
  const head = state.body[0];
  burstAt(BX + head.x * CELL + CELL / 2, BY + head.y * CELL + CELL / 2, "#8fd06c", 22);
  state.shake = 1;
  flashScreen();
  audio.death();
  finishGame(reason);
}

/* ---------------- efek ---------------- */
function burstAt(cx, cy, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU;
    const sp = 90 + Math.random() * 300;
    state.particles.push({
      x: cx, y: cy,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 50,
      life: 0.45 + Math.random() * 0.4,
      ttl: 0.85,
      size: 3 + Math.random() * 4.5,
      color: Math.random() < 0.3 ? "#f6e27a" : color,
      gravity: 1300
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
  els.podsValue.innerHTML = state.pods + " <span>polong</span>";
  els.lenCount.textContent = String(state.body.length);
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
  fitStage(); // sinkronkan orientasi ladang sebelum ronde baru
  hide(els.overlayStart);
  hide(els.overlayEnd);
  hide(els.overlayPause);
  hide(els.overlayBoard);
  hide(els.banner);
  hide(els.hint);

  state.session++;
  const session = state.session;
  state.mode = "countdown";
  state.startedAt = 0;
  state.saved = false;
  state.phase = 0;
  state.bestPhase = 0;
  state.hintHidden = false;
  state.particles = [];
  state.floats = [];
  state.shake = 0;
  state.swipe = null;

  resetGame();
  updateHUD();

  els.btnSave.disabled = false;
  els.btnSave.textContent = "Simpan skor";
  els.timebarFill.style.width = "100%";
  els.timer.textContent = "60";
  els.timer.classList.remove("low");
  els.hud.classList.remove("idle");
  els.timebar.classList.remove("idle");

  applyPhase(0);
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

  applyPhase(0);
  showBanner(0);

  show(els.hint);
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => {
    if (session === state.session) hide(els.hint);
  }, 5000);

  audio.start();
}

function pauseGame() {
  if (state.mode !== "playing") return;
  state.mode = "paused";
  state.pausedAt = performance.now();
  state.swipe = null;
  show(els.overlayPause);
  els.btnResume.focus({ preventScroll: true });
}

function resumeGame() {
  if (state.mode !== "paused") return;
  state.startedAt += performance.now() - state.pausedAt;
  state.mode = "playing";
  hide(els.overlayPause);
  blurFocus();
}

function finishGame(reason) {
  if (state.mode !== "playing") return;
  state.mode = "ended";
  state.swipe = null;

  const alive = Math.max(0, Math.round((performance.now() - state.startedAt) / 1000));
  const survived = clamp(alive, 0, CFG.duration / 1000);

  hide(els.hint);
  hide(els.banner);
  hide(els.overlayPause);
  if (window.GameCountdown) GameCountdown.cancel();
  els.hud.classList.add("idle");
  els.timebar.classList.add("idle");

  const pods = state.pods;
  els.endPods.textContent = String(pods);
  els.endBadge.textContent = badgeFor(pods);
  els.endLoss.textContent = "≈ " + fmt(pods * CFG.lossPerPod) + " t/ha panen hilang";
  els.endLen.textContent = String(state.body.length);
  els.endTime.textContent = String(survived);
  els.endPhase.textContent = CFG.phases[state.bestPhase].short;
  els.endNote.textContent = noteFor(pods, reason);
  els.playerName.value = localStorage.getItem("ulatbuncis.name") || "";

  show(els.overlayEnd);
  audio.end();
}

function badgeFor(pods) {
  if (pods >= 20) return "Ulat Raksasa";
  if (pods >= 12) return "Ulat Rakus";
  if (pods >= 7) return "Ulat Lapar";
  if (pods >= 3) return "Ulat Cerdik";
  return "Ulat Pemula";
}

function noteFor(pods, reason) {
  const parts = [];
  if (reason === "dinding") {
    parts.push("Menabrak dinding kebun — ulat berhenti.");
  } else if (reason === "tubuh") {
    parts.push("Menabrak tubuhnya sendiri — makin panjang, makin sulit berbelok.");
  } else {
    parts.push("Waktu habis — ulat kenyang.");
  }
  if (pods >= 12) {
    parts.push("Ulat raksasa! Makin rakus, makin cepat pula geraknya saat suhu naik.");
  }
  parts.push("Setiap polong yang dimakan = " + fmt(CFG.lossPerPod) +
    " t/ha panen yang hilang (" + fmt(pods * CFG.lossPerPod) + " t/ha).");
  parts.push("Di laporan, hama dan 13 hari cekaman panas sama-sama menekan hasil 4,2% pada skenario 2080-an.");
  return parts.join(" ");
}

/* ---------------- loop utama ---------------- */
function tick(dt, now) {
  const elapsed = now - state.startedAt;
  const left = Math.max(0, CFG.duration - elapsed);

  els.timer.textContent = String(Math.ceil(left / 1000));
  els.timer.classList.toggle("low", left <= 10000);
  els.timebarFill.style.width = (left / CFG.duration) * 100 + "%";

  state.moveAcc += dt * 1000;
  let guard = 0;
  while (state.moveAcc >= state.stepMs && state.mode === "playing" && guard++ < 4) {
    if (botThink) botThink();
    state.moveAcc -= state.stepMs;
    moveSnake();
  }
  if (state.mode !== "playing") return;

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
    f.y -= 48 * dt;
    f.life -= dt * 1000;
  }
  if (state.floats.length) {
    state.floats = state.floats.filter((f) => f.life > 0);
  }

  state.shake = Math.max(0, state.shake - dt * 4);

  if (left <= 0) finishGame("habis");
}

/* ---------------- menggambar ---------------- */
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function cellCenter(x, y) {
  return {
    x: BX + x * CELL + CELL / 2,
    y: BY + y * CELL + CELL / 2
  };
}

function drawBoard() {
  const w = COLS * CELL;
  const h = ROWS * CELL;

  ctx.save();
  ctx.shadowColor = "rgba(36, 48, 24, 0.22)";
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 12;
  rr(BX - 10, BY - 10, w + 20, h + 20, 26);
  ctx.fillStyle = "#f8f3df";
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = "rgba(35, 48, 31, 0.055)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 1; c < COLS; c++) {
    const x = BX + c * CELL + 0.5;
    ctx.moveTo(x, BY + 4);
    ctx.lineTo(x, BY + h - 4);
  }
  for (let r = 1; r < ROWS; r++) {
    const y = BY + r * CELL + 0.5;
    ctx.moveTo(BX + 4, y);
    ctx.lineTo(BX + w - 4, y);
  }
  ctx.stroke();

  rr(BX - 10, BY - 10, w + 20, h + 20, 26);
  ctx.strokeStyle = "rgba(35, 48, 31, 0.13)";
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawPodShape(len, wid) {
  const r = wid / 2;
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, "#a4de78");
  g.addColorStop(0.45, "#6dbb4e");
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
  ctx.strokeStyle = "rgba(47, 107, 42, 0.78)";
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = "#2f6b2a";
  ctx.lineWidth = 2;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(i * 7.5, 0, 4.2, -1.1, 1.1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.moveTo(-len / 2 + 7, -r + 4);
  ctx.lineTo(len / 2 - 8, -r + 4);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-len / 2 + 1, 0);
  ctx.lineTo(-len / 2 - 5, -2.5);
  ctx.strokeStyle = "#2f6b2a";
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

function drawFood(now) {
  if (!state.food) return;
  const c = cellCenter(state.food.x, state.food.y);
  const pulse = 1 + Math.sin(now / 240) * 0.06;

  ctx.beginPath();
  ctx.arc(c.x, c.y, 19 * pulse, 0, TAU);
  ctx.fillStyle = "rgba(124, 180, 66, 0.16)";
  ctx.fill();

  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(-0.5 + Math.sin(now / 640) * 0.1);
  ctx.scale(pulse, pulse);
  drawPodShape(32, 19);
  ctx.restore();
}

function drawSnake() {
  const body = state.body;
  if (!body.length) return;

  for (let i = body.length - 1; i >= 1; i--) {
    const c = cellCenter(body[i].x, body[i].y);
    const t = 1 - (i - 1) / Math.max(1, body.length - 1);
    const r = 11.5 + 4 * t;
    const odd = i % 2 === 0;

    const g = ctx.createRadialGradient(
      c.x - r * 0.35, c.y - r * 0.4, r * 0.15,
      c.x, c.y, r
    );
    if (odd) {
      g.addColorStop(0, "#96d474");
      g.addColorStop(0.6, "#63b251");
      g.addColorStop(1, "#43893a");
    } else {
      g.addColorStop(0, "#8bcb69");
      g.addColorStop(0.6, "#57a446");
      g.addColorStop(1, "#3a7d31");
    }

    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "#2f6b2a";
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  const head = body[0];
  const hc = cellCenter(head.x, head.y);
  const dx = state.dir.x;
  const dy = state.dir.y;
  const px = -dy;
  const py = dx;
  const hr = 17;

  // antena
  for (const side of [-1, 1]) {
    const bx = hc.x + dx * 9 + px * side * 8;
    const by = hc.y + dy * 9 + py * side * 8;
    const tx = bx + dx * 13 + px * side * 4;
    const ty = by + dy * 13 + py * side * 4;

    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(tx, ty);
    ctx.strokeStyle = "#2f6b2a";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(tx, ty, 3, 0, TAU);
    ctx.fillStyle = "#f2a03d";
    ctx.fill();
    ctx.strokeStyle = "#b06f17";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // kepala
  const hg = ctx.createRadialGradient(hc.x - 6, hc.y - 7, 3, hc.x, hc.y, hr);
  hg.addColorStop(0, "#b5e78e");
  hg.addColorStop(0.55, "#77c45c");
  hg.addColorStop(1, "#4a943d");
  ctx.beginPath();
  ctx.arc(hc.x, hc.y, hr, 0, TAU);
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.strokeStyle = "#2f6b2a";
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // mata
  for (const side of [-1, 1]) {
    const ex = hc.x + dx * 5 + px * side * 6.5;
    const ey = hc.y + dy * 5 + py * side * 6.5;

    ctx.beginPath();
    ctx.arc(ex, ey, 4.6, 0, TAU);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ex + dx * 1.6, ey + dy * 1.6, 2.3, 0, TAU);
    ctx.fillStyle = "#1c2a18";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ex + dx * 1.2 - 0.8, ey + dy * 1.2 - 0.8, 0.8, 0, TAU);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fill();
  }
}

function drawParticles() {
  for (const p of state.particles) {
    const a = clamp(p.life / p.ttl, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.6), 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloats() {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const f of state.floats) {
    const a = clamp(f.life / f.ttl, 0, 1);
    ctx.globalAlpha = a;
    const fsize = Math.round(f.size * (W < 1000 ? 1.45 : 1));
    ctx.font = "800 " + fsize + "px 'Segoe UI', system-ui, sans-serif";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 253, 240, 0.9)";
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.kind === "bad" ? "#b03a2e" : "#2f7a28";
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function render(now) {
  ctx.clearRect(0, 0, W, H);
  drawBoard();

  if (state.shake > 0) {
    const s = state.shake * 8;
    ctx.save();
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }

  drawFood(now);
  drawSnake();
  drawParticles();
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
  render(now);
}, 16);

/* ---------------- masukan pemain ---------------- */
const KEY_DIRS = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", W: "up", s: "down", S: "down",
  a: "left", A: "left", d: "right", D: "right"
};

window.addEventListener("keydown", (e) => {
  const tag = (document.activeElement && document.activeElement.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA") return;

  const key = KEY_DIRS[e.key];
  if (key) {
    e.preventDefault();
    if (state.mode === "playing") pushDir(DIRS[key]);
    return;
  }

  if (e.code === "Space" || e.key === "Enter") {
    if (!els.overlayBoard.classList.contains("hidden")) return; // biarkan tombol Tutup bekerja
    if (state.mode === "paused") {
      e.preventDefault();
      resumeGame();
      return;
    }
    if (!els.overlayStart.classList.contains("hidden") ||
        !els.overlayEnd.classList.contains("hidden")) {
      e.preventDefault();
      startGame();
    }
    return;
  }

  if (e.key === "p" || e.key === "P") {
    e.preventDefault();
    if (state.mode === "playing") pauseGame();
    else if (state.mode === "paused") resumeGame();
    return;
  }

  if (e.key === "Escape") {
    if (!els.overlayBoard.classList.contains("hidden")) {
      hide(els.overlayBoard);
    } else if (state.mode === "paused") {
      resumeGame();
    }
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && state.mode === "playing") pauseGame();
});

/* geser mouse / sentuhan di ladang */
els.canvas.addEventListener("pointerdown", (ev) => {
  state.swipe = { x: ev.clientX, y: ev.clientY };
});

els.canvas.addEventListener("pointermove", (ev) => {
  if (!state.swipe || state.mode !== "playing") return;
  const dx = ev.clientX - state.swipe.x;
  const dy = ev.clientY - state.swipe.y;
  if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
  if (Math.abs(dx) > Math.abs(dy)) {
    pushDir(dx > 0 ? DIRS.right : DIRS.left);
  } else {
    pushDir(dy > 0 ? DIRS.down : DIRS.up);
  }
  state.swipe = { x: ev.clientX, y: ev.clientY };
});

function endSwipe() { state.swipe = null; }
els.canvas.addEventListener("pointerup", endSwipe);
els.canvas.addEventListener("pointercancel", endSwipe);
window.addEventListener("blur", endSwipe);

/* tombol panah di layar (tablet / layar sentuh) */
if (els.dpad) {
  Array.prototype.forEach.call(els.dpad.querySelectorAll("[data-dir]"), (btn) => {
    const dir = DIRS[btn.getAttribute("data-dir")];
    const release = () => btn.classList.remove("pressed");
    btn.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      btn.classList.add("pressed");
      if (state.mode === "playing") pushDir(dir);
    });
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointercancel", release);
    btn.addEventListener("pointerleave", release);
    btn.addEventListener("click", (ev) => ev.preventDefault());
    btn.addEventListener("contextmenu", (ev) => ev.preventDefault());
  });
}

/* ---------------- tombol ---------------- */
els.btnStart.addEventListener("click", startGame);
els.btnAgain.addEventListener("click", startGame);
els.btnResume.addEventListener("click", resumeGame);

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
  localStorage.setItem("ulatbuncis.name", name);

  addScore({
    name: name,
    pods: state.pods,
    len: state.body.length,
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

/* ---------------- tampilan awal (di belakang layar mulai) ---------------- */
resetGame();
updateHUD();

/* ---------------- mode uji (screenshot) ---------------- */
function demoBody() {
  const cells = [];
  const startX = Math.max(1, Math.floor(COLS * 0.18));
  const midX = Math.min(COLS - 3, Math.max(startX + 3, Math.floor(COLS * 0.5)));
  const endX = Math.min(COLS - 2, midX + Math.max(3, Math.floor(COLS * 0.3)));
  const y0 = Math.min(ROWS - 3, Math.floor(ROWS * 0.72));
  const y1 = Math.max(2, Math.floor(ROWS * 0.4));
  for (let x = startX; x <= midX; x++) cells.push({ x: x, y: y0 });
  for (let y = y0 - 1; y >= y1; y--) cells.push({ x: midX, y: y });
  for (let x = midX + 1; x <= endX; x++) cells.push({ x: x, y: y1 });
  return cells.reverse();
}

function makeBot() {
  function floodArea(sx, sy, occupied) {
    const seen = new Uint8Array(COLS * ROWS);
    const start = sy * COLS + sx;
    const stack = [start];
    seen[start] = 1;
    let count = 0;
    const cap = state.body.length + 20;
    while (stack.length) {
      const c = stack.pop();
      count++;
      if (count >= cap) break;
      const cx = c % COLS;
      const cy = (c / COLS) | 0;
      if (cx + 1 < COLS) {
        const n = c + 1;
        if (!seen[n] && !occupied[n]) { seen[n] = 1; stack.push(n); }
      }
      if (cx > 0) {
        const n = c - 1;
        if (!seen[n] && !occupied[n]) { seen[n] = 1; stack.push(n); }
      }
      if (cy + 1 < ROWS) {
        const n = c + COLS;
        if (!seen[n] && !occupied[n]) { seen[n] = 1; stack.push(n); }
      }
      if (cy > 0) {
        const n = c - COLS;
        if (!seen[n] && !occupied[n]) { seen[n] = 1; stack.push(n); }
      }
    }
    return count;
  }

  return function () {
    if (state.mode !== "playing") return;
    const head = state.body[0];
    const rev = { x: -state.dir.x, y: -state.dir.y };

    const occupied = new Uint8Array(COLS * ROWS);
    for (let i = 0; i < state.body.length; i++) {
      if (i === state.body.length - 1 && state.growPending === 0) continue;
      occupied[state.body[i].y * COLS + state.body[i].x] = 1;
    }

    let best = null;
    let bestScore = -Infinity;
    for (const d of [DIRS.up, DIRS.down, DIRS.left, DIRS.right]) {
      if (d.x === rev.x && d.y === rev.y) continue;
      const nx = head.x + d.x;
      const ny = head.y + d.y;
      if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
      if (occupied[ny * COLS + nx]) continue;

      const area = floodArea(nx, ny, occupied);
      const dist = state.food
        ? Math.abs(nx - state.food.x) + Math.abs(ny - state.food.y)
        : 0;
      const score = Math.min(area, state.body.length + 14) * 100 - dist * 3;
      if (score > bestScore) {
        bestScore = score;
        best = d;
      }
    }

    if (best) state.queue = [best];
  };
}

if (DEV) {
  window.addEventListener("load", () => {
    setTimeout(() => {
      if (DEV_MODE === "end") {
        startGame();
        state.startedAt = performance.now() - 43000;
        state.body = demoBody();
        state.dir = { x: 1, y: 0 };
        state.pods = 7;
        state.phase = 1;
        state.bestPhase = 1;
        finishGame("tubuh");
      } else if (DEV_MODE === "scene") {
        state.mode = "demo";
        state.body = demoBody();
        state.dir = { x: 1, y: 0 };
        state.pods = 7;
        state.phase = 1;
        state.bestPhase = 1;
        state.food = { x: Math.max(1, COLS - 4), y: Math.max(1, Math.floor(ROWS * 0.46)) };
        state.startedAt = performance.now() - 19000;
        applyPhase(1);
        updateHUD();
        els.hud.classList.remove("idle");
        els.timebar.classList.remove("idle");
        els.timebarFill.style.width = "68%";
        els.timer.textContent = "41";
        hide(els.overlayStart);
      } else if (DEV_MODE === "board") {
        hide(els.overlayStart);
        [
          { name: "Rani", pods: 18, len: 40, ts: Date.now() },
          { name: "Bagas", pods: 12, len: 28, ts: Date.now() + 1 },
          { name: "Nadia", pods: 8, len: 20, ts: Date.now() + 2 }
        ].forEach(addScore);
        openBoard();
      } else if (DEV_MODE === "auto") {
        startGame();
        botThink = makeBot();
        setTimeout(() => {
          if (state.mode === "ended" && !state.saved) {
            els.playerName.value = "Uji";
            els.btnSave.click();
          }
        }, 63000);
      } else if (DEV_MODE === "pause") {
        startGame();
        hide(els.banner);
        hide(els.hint);
        pauseGame();
      } else if (DEV_MODE === "on" || DEV_MODE === "count") {
        startGame();
      }
    }, 60);
  });
}
