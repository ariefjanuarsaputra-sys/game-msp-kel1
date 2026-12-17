/* ============================================================
 * SUSUN BUNCIS — mini game puzzle ala Block Blast untuk showcase PBL MSP
 * ------------------------------------------------------------
 * Aturan main:
 *   - Papan 8 x 8 petak, tanpa timer
 *   - Tiap giliran dapat 3 potongan bentuk acak (garis, kotak, L, T, S, sudut)
 *   - Tarik potongan dari baki ke papan, atau ketuk potongan lalu ketuk petak
 *   - Baris / kolom penuh langsung dipanen:
 *       skor = jumlah petak unik yang dibersihkan x jumlah garis sekaligus
 *   - Baki diisi ulang setelah ketiga potongan terpakai
 *   - Permainan selesai kalau tidak ada potongan tersisa yang muat di papan
 *   - Fase iklim (2024 -> 2050-an -> 2080-an) naik mengikuti jumlah polong;
 *     hanya mengubah langit, tidak mengubah skor
 *
 * File simulator di luar folder game tidak dipanggil dan tidak diubah.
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

const COLS = 8;
const ROWS = 8;
let CELL = 52;
let BX = (W - COLS * CELL) / 2;   // 432 (landscape)
let BY = 112;

let TCELL = 28;
let SLOT_W = 320;
let SLOT_H = 152;
let SLOT_GAP = 24;
let SLOT_Y = 552;
let SLOT_X = [0, 1, 2].map((i) =>
  (W - (3 * SLOT_W + 2 * SLOT_GAP)) / 2 + i * (SLOT_W + SLOT_GAP));

const TAU = Math.PI * 2;

const CFG = {
  phases: [
    { at: 0, name: "Baseline 2024", sub: "CO₂ 402 ppm · cuaca normal", sky: "w1", short: "2024" },
    { at: 30, name: "2050-an", sub: "CO₂ 502 ppm · suhu +0,9 °C", sky: "w2", short: "2050-an" },
    { at: 80, name: "2080-an", sub: "CO₂ 702 ppm · suhu +2,9 °C", sky: "w3", short: "2080-an" }
  ]
};

const BADGES = [
  { min: 180, name: "Raja Panen" },
  { min: 100, name: "Ahli Bedeng" },
  { min: 50, name: "Petani Rapi" },
  { min: 20, name: "Penata Ladang" }
];

/* indeks 0 = kosong; 1..5 = warna ubin */
const PALETTE = [
  null,
  { main: "#7bc94f", light: "#b6e98d", dark: "#4c8f2f", edge: "#39711f" }, // hijau daun
  { main: "#f4b942", light: "#ffdb82", dark: "#c88d20", edge: "#9a6a11" }, // kuning polong
  { main: "#55a8dc", light: "#95d1f3", dark: "#3379a8", edge: "#245f86" }, // biru air
  { main: "#ee7a63", light: "#f9ab96", dark: "#bf523b", edge: "#953b29" }, // merah tanah
  { main: "#a77cdb", light: "#ceadf2", dark: "#7a52ab", edge: "#5b3b83" }  // ungu bunga
];

/* ---------------- bentuk potongan ---------------- */
function mk(id, weight, rows) {
  const cells = [];
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      if (rows[y][x] === "X") cells.push({ x: x, y: y });
    }
  }
  return { id: id, weight: weight, cols: rows[0].length, rows: rows.length, cells: cells };
}

const SHAPES = [
  // garis mendatar & tegak
  mk("H2", 8, ["XX"]),
  mk("H3", 7, ["XXX"]),
  mk("H4", 5, ["XXXX"]),
  mk("H5", 3, ["XXXXX"]),
  mk("V2", 8, ["X", "X"]),
  mk("V3", 7, ["X", "X", "X"]),
  mk("V4", 5, ["X", "X", "X", "X"]),
  mk("V5", 3, ["X", "X", "X", "X", "X"]),
  // kotak & persegi panjang
  mk("SQ2", 9, ["XX", "XX"]),
  mk("SQ3", 1.5, ["XXX", "XXX", "XXX"]),
  mk("R32", 2.5, ["XXX", "XXX"]),
  mk("R23", 2.5, ["XX", "XX", "XX"]),
  // sudut kecil 2x2 (3 sel), 4 arah
  mk("L3a", 4, ["XX", "X."]),
  mk("L3b", 4, ["XX", ".X"]),
  mk("L3c", 4, ["X.", "XX"]),
  mk("L3d", 4, [".X", "XX"]),
  // sudut besar 3x3 (5 sel), 4 arah
  mk("C5a", 2.2, ["XXX", "X..", "X.."]),
  mk("C5b", 2.2, ["XXX", "..X", "..X"]),
  mk("C5c", 2.2, ["X..", "X..", "XXX"]),
  mk("C5d", 2.2, ["..X", "..X", "XXX"]),
  // L / J (4 sel), 8 arah
  mk("L4a", 2.4, ["X.", "X.", "XX"]),
  mk("L4b", 2.4, [".X", ".X", "XX"]),
  mk("L4c", 2.4, ["XX", "X.", "X."]),
  mk("L4d", 2.4, ["XX", ".X", ".X"]),
  mk("L4e", 2.4, ["XXX", "X.."]),
  mk("L4f", 2.4, ["XXX", "..X"]),
  mk("L4g", 2.4, ["X..", "XXX"]),
  mk("L4h", 2.4, ["..X", "XXX"]),
  // T (4 sel), 4 arah
  mk("T4a", 2.4, ["XXX", ".X."]),
  mk("T4b", 2.4, [".X.", "XXX"]),
  mk("T4c", 2.4, ["X.", "XX", "X."]),
  mk("T4d", 2.4, [".X", "XX", ".X"]),
  // S / Z (4 sel), 4 arah
  mk("S4a", 2, [".XX", "XX."]),
  mk("S4b", 2, ["XX.", ".XX"]),
  mk("S4c", 2, ["X.", "XX", ".X"]),
  mk("S4d", 2, [".X", "XX", "X."])
];

const TOTAL_WEIGHT = SHAPES.reduce((sum, s) => sum + s.weight, 0);

/* ---------------- elemen ---------------- */
const $ = (id) => document.getElementById(id);
const els = {
  stage: $("stage"),
  sky: $("sky"),
  canvas: $("canvas"),
  hud: $("hud"),
  phaseLabel: $("phase-label"),
  phaseSub: $("phase-sub"),
  podsValue: $("pods-value"),
  linesCount: $("lines-count"),
  mute: $("mute"),
  banner: $("banner"),
  bannerTitle: $("banner-title"),
  bannerSub: $("banner-sub"),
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
  endPods: $("end-pods"),
  endSummary: $("end-summary"),
  endBadge: $("end-badge"),
  endNote: $("end-note"),
  endLines: $("end-lines"),
  endCombo: $("end-combo"),
  endPhase: $("end-phase"),
  playerName: $("player-name"),
  boardList: $("board-list")
};

const ctx = els.canvas.getContext("2d");

/* ---------------- state ---------------- */
const state = {
  mode: "idle",          // idle | countdown | playing | ended | demo
  session: 0,
  pods: 0,
  lines: 0,
  bestCombo: 0,
  phase: 0,
  bestPhase: 0,
  saved: false,

  board: new Uint8Array(COLS * ROWS),
  tray: [null, null, null],
  selected: -1,
  hover: null,           // { x, y } petak yang ditunjuk mouse (untuk ghost)
  drag: null,            // potongan yang sedang ditarik
  press: null,           // tekanan jari/mouse yang belum jadi drag

  particles: [],
  floats: [],
  clearing: [],
  shake: 0,

  bannerTimer: 0,
  overTimer: 0
};

/* ---------------- util ---------------- */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hide = (el) => el.classList.add("hidden");
const show = (el) => el.classList.remove("hidden");

/* ---------------- panggung responsif ---------------- */
const PORTRAIT_MQ = window.matchMedia("(orientation: portrait) and (max-width: 900px)");

function fitStage() {
  if (PORTRAIT_MQ.matches) {
    // HP tegak: papan 8x8 besar di atas, baki 3 slot di bawah, kanvas memanjang.
    els.stage.style.transform = "none";
    const vw = els.stage.clientWidth || window.innerWidth || 390;
    const vh = els.stage.clientHeight || window.innerHeight || 844;
    W = 720;
    H = Math.max(1000, Math.round(720 * (vh / Math.max(1, vw))));
    const k = W / Math.max(1, vw); // satuan logis per piksel CSS

    // mulailah papan di bawah HUD
    let topPad = 196;
    try {
      const hr = els.hud.getBoundingClientRect();
      const sr = els.stage.getBoundingClientRect();
      if (hr.height > 0) topPad = Math.round((hr.bottom - sr.top) * k) + 18;
    } catch (e) { /* pakai cadangan */ }

    const side = 22;
    const gap = 16;
    SLOT_GAP = gap;
    SLOT_W = Math.floor((W - side * 2 - gap * 2) / 3);
    SLOT_H = 228;
    SLOT_X = [0, 1, 2].map((i) => side + i * (SLOT_W + SLOT_GAP));
    SLOT_Y = H - 70 - SLOT_H;

    TCELL = Math.max(14, Math.min(36, Math.floor((SLOT_W - 28) / 5)));
    CELL = Math.max(24, Math.min(
      Math.floor((W - side * 2) / COLS),
      Math.floor((SLOT_Y - topPad - 24) / ROWS)
    ));
    BX = Math.round((W - COLS * CELL) / 2);
    const free = Math.max(0, SLOT_Y - topPad - ROWS * CELL);
    BY = Math.round(topPad + free * 0.45);
  } else {
    // Desktop / tablet mendatar: panggung tetap 1280x720 seperti semula.
    W = W0;
    H = H0;
    CELL = 52;
    BX = (W - COLS * CELL) / 2;      // 432
    BY = 112;
    TCELL = 28;
    SLOT_W = 320;
    SLOT_H = 152;
    SLOT_GAP = 24;
    SLOT_Y = 552;
    SLOT_X = [0, 1, 2].map((i) =>
      (W - (3 * SLOT_W + 2 * SLOT_GAP)) / 2 + i * (SLOT_W + SLOT_GAP));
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
  let muted = false;
  try { muted = localStorage.getItem("buncis.muted") === "1"; } catch (e) { muted = false; }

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
      try { localStorage.setItem("buncis.muted", muted ? "1" : "0"); } catch (e) { /* mode privat */ }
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
    pick() {
      blip(540, 0.05, { vol: 0.035 });
    },
    place() {
      blip(310, 0.07, { vol: 0.045, to: 220 });
    },
    clear(lines) {
      const base = [523, 659, 784, 1046, 1318, 1568];
      const notes = Math.min(base.length, 2 + lines * 2);
      for (let i = 0; i < notes; i++) {
        setTimeout(() => {
          blip(base[i], lines >= 2 ? 0.16 : 0.12, {
            type: lines >= 2 ? "square" : "triangle",
            vol: 0.05
          });
        }, i * (lines >= 2 ? 58 : 50));
      }
    },
    deny() {
      blip(190, 0.14, { type: "sawtooth", vol: 0.05, to: 110 });
    },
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
const LB_KEY = "susunbuncis.lb.v1";
const NAME_KEY = "susunbuncis.name";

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
  list.sort((a, b) => (b.pods - a.pods) || (b.lines - a.lines) || (a.ts - b.ts));
  saveLB(list);
}

function getName() {
  try { return localStorage.getItem(NAME_KEY) || ""; } catch (e) { return ""; }
}

function saveName(name) {
  try { localStorage.setItem(NAME_KEY, name); } catch (e) { /* abaikan */ }
}

function renderBoard() {
  const list = loadLB();
  els.boardList.innerHTML = "";
  if (!list.length) {
    const empty = document.createElement("li");
    empty.className = "board-empty";
    empty.textContent = "Belum ada skor — jadilah yang pertama!";
    els.boardList.appendChild(empty);
    return;
  }
  const medals = ["🥇", "🥈", "🥉", "4.", "5."];
  list.slice(0, 5).forEach((row, i) => {
    const li = document.createElement("li");
    const pods = Number(row.pods) || 0;
    const lines = Number(row.lines) || 0;
    li.innerHTML =
      '<span class="rank">' + medals[i] + '</span>' +
      '<span class="lb-name"></span>' +
      '<span class="lb-pods">' + pods + ' polong</span>' +
      '<span class="lb-sub">' + lines + ' garis</span>';
    li.querySelector(".lb-name").textContent = row.name || "Tanpa Nama";
    els.boardList.appendChild(li);
  });
}

/* ---------------- logika papan ---------------- */
function makePieceById(id, color) {
  const sh = SHAPES.find((s) => s.id === id) || SHAPES[0];
  return { id: sh.id, cols: sh.cols, rows: sh.rows, cells: sh.cells, color: color };
}

function makePiece() {
  let r = Math.random() * TOTAL_WEIGHT;
  let sh = SHAPES[SHAPES.length - 1];
  for (const s of SHAPES) {
    r -= s.weight;
    if (r <= 0) { sh = s; break; }
  }
  const color = 1 + Math.floor(Math.random() * 5);
  return { id: sh.id, cols: sh.cols, rows: sh.rows, cells: sh.cells, color: color };
}

function fillTray() {
  state.tray = [makePiece(), makePiece(), makePiece()];
  state.selected = -1;
  state.hover = null;
  state.drag = null;
  state.press = null;
}

function canPlace(piece, ax, ay) {
  if (ax < 0 || ay < 0 || ax + piece.cols > COLS || ay + piece.rows > ROWS) return false;
  for (const c of piece.cells) {
    if (state.board[(ay + c.y) * COLS + (ax + c.x)]) return false;
  }
  return true;
}

function clampAnchor(piece, ax, ay) {
  return {
    x: clamp(ax, 0, COLS - piece.cols),
    y: clamp(ay, 0, ROWS - piece.rows)
  };
}

function anyMove() {
  for (let i = 0; i < 3; i++) {
    const p = state.tray[i];
    if (!p) continue;
    for (let ay = 0; ay <= ROWS - p.rows; ay++) {
      for (let ax = 0; ax <= COLS - p.cols; ax++) {
        if (canPlace(p, ax, ay)) return true;
      }
    }
  }
  return false;
}

function findLines() {
  const rowsDone = [];
  const colsDone = [];
  for (let y = 0; y < ROWS; y++) {
    let full = true;
    for (let x = 0; x < COLS; x++) {
      if (!state.board[y * COLS + x]) { full = false; break; }
    }
    if (full) rowsDone.push(y);
  }
  for (let x = 0; x < COLS; x++) {
    let full = true;
    for (let y = 0; y < ROWS; y++) {
      if (!state.board[y * COLS + x]) { full = false; break; }
    }
    if (full) colsDone.push(x);
  }
  return { rows: rowsDone, cols: colsDone };
}

function placePiece(slot, ax, ay) {
  if (state.mode !== "playing") return false;
  const p = state.tray[slot];
  if (!p) return false;
  if (!canPlace(p, ax, ay)) return false;

  for (const c of p.cells) {
    state.board[(ay + c.y) * COLS + (ax + c.x)] = p.color;
  }
  state.tray[slot] = null;
  state.selected = -1;
  state.hover = null;
  state.drag = null;
  state.press = null;

  audio.place();

  const full = findLines();
  const totalLines = full.rows.length + full.cols.length;

  if (totalLines > 0) {
    const mark = new Uint8Array(COLS * ROWS);
    for (const y of full.rows) {
      for (let x = 0; x < COLS; x++) mark[y * COLS + x] = 1;
    }
    for (const x of full.cols) {
      for (let y = 0; y < ROWS; y++) mark[y * COLS + x] = 1;
    }

    let cleared = 0;
    let sumX = 0;
    let sumY = 0;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const i = y * COLS + x;
        if (!mark[i]) continue;
        const color = state.board[i] || 1;
        state.board[i] = 0;
        state.clearing.push({ x: x, y: y, color: color, life: 0.34, ttl: 0.34 });
        burstAt(BX + x * CELL + CELL / 2, BY + y * CELL + CELL / 2, color, 4);
        cleared++;
        sumX += x;
        sumY += y;
      }
    }

    const gain = cleared * totalLines;
    state.pods += gain;
    state.lines += totalLines;
    if (totalLines > state.bestCombo) state.bestCombo = totalLines;
    state.shake = Math.min(1, 0.3 + totalLines * 0.22);

    const ccx = clamp(BX + (sumX / cleared + 0.5) * CELL, BX + 110, BX + COLS * CELL - 110);
    const ccy = clamp(BY + (sumY / cleared + 0.5) * CELL, BY + 60, BY + ROWS * CELL - 70);
    addFloat({ x: ccx, y: ccy, text: "+" + gain + " polong", kind: "good", life: 1100, size: 34 });
    if (totalLines >= 2) {
      addFloat({
        x: ccx, y: ccy + 36, text: "Combo ×" + totalLines + "!",
        kind: "combo", life: 1400, size: 28
      });
    }
    audio.clear(totalLines);
    checkPhase();
  }

  updateHUD();

  if (!state.tray[0] && !state.tray[1] && !state.tray[2]) fillTray();

  if (!anyMove()) {
    clearTimeout(state.overTimer);
    const session = state.session;
    state.overTimer = setTimeout(() => {
      state.overTimer = 0;
      if (session === state.session && state.mode === "playing") finishGame();
    }, 520);
  }
  return true;
}

function denyAt(ax, ay, piece) {
  audio.deny();
  state.shake = Math.max(state.shake, 0.35);
  const cx = BX + (ax + piece.cols / 2) * CELL;
  const cy = BY + (ay + piece.rows / 2) * CELL;
  addFloat({
    x: clamp(cx, BX + 100, BX + COLS * CELL - 100),
    y: clamp(cy, BY + 30, BY + ROWS * CELL - 30),
    text: "Tidak muat di sini",
    kind: "bad",
    life: 1100,
    size: 22
  });
}

function checkPhase() {
  let np = 0;
  for (let i = CFG.phases.length - 1; i >= 0; i--) {
    if (state.pods >= CFG.phases[i].at) { np = i; break; }
  }
  if (np > state.bestPhase) state.bestPhase = np;
  if (np !== state.phase) {
    state.phase = np;
    applyPhase(np);
    showBanner(np);
  }
}

/* ---------------- HUD & fase ---------------- */
function updateHUD() {
  els.podsValue.innerHTML = state.pods + " <span>polong</span>";
  els.linesCount.textContent = String(state.lines);
}

function applyPhase(i) {
  const ph = CFG.phases[i];
  els.sky.className = ph.sky;
  els.phaseLabel.textContent = ph.name;
  els.phaseSub.textContent = ph.sub;
}

function showBanner(i) {
  const ph = CFG.phases[i];
  els.bannerTitle.textContent = "Fase " + (i + 1) + " — " + ph.name;
  els.bannerSub.textContent = ph.sub;
  els.banner.classList.remove("hidden", "pop");
  void els.banner.offsetWidth;
  els.banner.classList.add("pop");
  clearTimeout(state.bannerTimer);
  state.bannerTimer = setTimeout(() => els.banner.classList.add("hidden"), 2300);
}

/* ---------------- efek ---------------- */
function burstAt(cx, cy, colorIdx, n) {
  const pal = PALETTE[colorIdx] || PALETTE[1];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU;
    const sp = 70 + Math.random() * 240;
    state.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 60,
      life: 0.4 + Math.random() * 0.4,
      ttl: 0.8,
      size: 2.5 + Math.random() * 4,
      color: Math.random() < 0.35 ? pal.light : pal.main,
      gravity: 780
    });
  }
}

function addFloat(f) {
  state.floats.push({
    x: f.x, y: f.y, text: f.text, kind: f.kind,
    life: f.life, ttl: f.life, size: f.size
  });
}

/* ---------------- alur permainan ---------------- */
function blurFocus() {
  if (document.activeElement && document.activeElement.blur) {
    document.activeElement.blur();
  }
}

function resetGame() {
  state.board = new Uint8Array(COLS * ROWS);
  state.tray = [null, null, null];
  state.pods = 0;
  state.lines = 0;
  state.bestCombo = 0;
  state.phase = 0;
  state.bestPhase = 0;
  state.selected = -1;
  state.hover = null;
  state.drag = null;
  state.press = null;
  state.particles = [];
  state.floats = [];
  state.clearing = [];
  state.shake = 0;
  clearTimeout(state.overTimer);
  state.overTimer = 0;
  fillTray();
}

function startGame() {
  hide(els.overlayStart);
  hide(els.overlayEnd);
  hide(els.overlayBoard);
  hide(els.banner);
  clearTimeout(state.bannerTimer);
  state.bannerTimer = 0;

  state.session++;
  const session = state.session;
  state.mode = "countdown";
  state.saved = false;
  els.btnSave.disabled = false;
  els.btnSave.textContent = "Simpan skor";
  els.hud.classList.remove("idle");

  resetGame();
  updateHUD();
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
  showBanner(0);
  audio.start();
}

function finishGame() {
  if (state.mode !== "playing") return;
  state.mode = "ended";

  clearTimeout(state.overTimer);
  state.overTimer = 0;
  clearTimeout(state.bannerTimer);
  state.bannerTimer = 0;
  if (window.GameCountdown) GameCountdown.cancel();

  state.selected = -1;
  state.hover = null;
  state.drag = null;
  state.press = null;

  els.hud.classList.add("idle");
  hide(els.banner);

  const pods = state.pods;
  els.endPods.textContent = String(pods);
  els.endBadge.textContent = badgeFor(pods);
  els.endSummary.textContent = state.lines + " garis dipanen · combo terbaik ×" + state.bestCombo;
  els.endLines.textContent = String(state.lines);
  els.endCombo.textContent = "×" + state.bestCombo;
  els.endPhase.textContent = CFG.phases[state.bestPhase].short;
  els.endNote.textContent = noteFor(pods);
  els.playerName.value = getName();

  show(els.overlayEnd);
  audio.end();
}

function badgeFor(pods) {
  for (const b of BADGES) {
    if (pods >= b.min) return b.name;
  }
  return "Bibit Baru";
}

function noteFor(pods) {
  const parts = [];
  if (pods >= 100) {
    parts.push("Ladang panen raya! Susunan rapat dan combo besar bikin polong menumpuk.");
  } else if (pods >= 50) {
    parts.push("Panen melimpah! Simpan ruang di tengah supaya potongan besar tetap muat.");
  } else if (pods >= 20) {
    parts.push("Bedeng mulai terisi rapi. Coba panen dua garis sekaligus untuk bonus combo.");
  } else {
    parts.push("Tidak ada potongan yang muat lagi. Coba lagi dan dahulukan potongan besar.");
  }
  parts.push("Setiap petak garis penuh = 1 polong, dikali jumlah garis yang dipanen bersamaan.");
  parts.push("Fase iklim ikut naik seiring polong yang terkumpul.");
  return parts.join(" ");
}

function openBoard() {
  renderBoard();
  show(els.overlayBoard);
  els.btnCloseBoard.focus({ preventScroll: true });
}

/* ---------------- menggambar ---------------- */
function rr(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTile(px, py, size, ci, alpha) {
  const pal = PALETTE[ci];
  if (!pal) return;
  const pad = Math.max(1.5, size * 0.055);
  const x = px + pad;
  const y = py + pad;
  const s = size - pad * 2;
  const r = Math.max(4, s * 0.24);
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * (alpha == null ? 1 : alpha);

  // alas bawah (bayangan tebal)
  ctx.fillStyle = pal.dark;
  rr(x, y + s * 0.07, s, s * 0.93, r);
  ctx.fill();

  // muka ubin
  const g = ctx.createLinearGradient(0, y, 0, y + s);
  g.addColorStop(0, pal.light);
  g.addColorStop(0.45, pal.main);
  g.addColorStop(1, pal.dark);
  ctx.fillStyle = g;
  rr(x, y, s, s * 0.93, r);
  ctx.fill();
  ctx.strokeStyle = pal.edge;
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.stroke();

  // kilau atas
  ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
  rr(x + s * 0.16, y + s * 0.12, s * 0.5, s * 0.14, s * 0.07);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
  ctx.beginPath();
  ctx.arc(x + s * 0.28, y + s * 0.44, s * 0.055, 0, TAU);
  ctx.fill();

  ctx.globalAlpha = prev;
}

function drawPiece(ox, oy, cell, piece, alpha) {
  for (const c of piece.cells) {
    drawTile(ox + c.x * cell, oy + c.y * cell, cell, piece.color, alpha);
  }
}

function drawBoard() {
  const bw = COLS * CELL;
  const bh = ROWS * CELL;

  // panel papan
  ctx.save();
  ctx.shadowColor = "rgba(30, 44, 24, 0.28)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  rr(BX - 12, BY - 12, bw + 24, bh + 24, 28);
  ctx.fillStyle = "#f8f4e6";
  ctx.fill();
  ctx.restore();

  rr(BX - 12, BY - 12, bw + 24, bh + 24, 28);
  ctx.strokeStyle = "rgba(35, 48, 31, 0.14)";
  ctx.lineWidth = 3;
  ctx.stroke();

  // lubang petak
  const holePad = Math.max(1.5, CELL * 0.04);
  const holeR = Math.max(4, CELL * 0.21);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      rr(BX + x * CELL + holePad, BY + y * CELL + holePad, CELL - holePad * 2, CELL - holePad * 2, holeR);
      ctx.fillStyle = "rgba(35, 48, 31, 0.075)";
      ctx.fill();
    }
  }

  // ubin yang sudah tersusun
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const v = state.board[y * COLS + x];
      if (v) drawTile(BX + x * CELL, BY + y * CELL, CELL, v, 1);
    }
  }

  // ubin yang baru dipanen (mengecil lalu hilang)
  for (const c of state.clearing) {
    const t = clamp(c.life / c.ttl, 0, 1);
    const s = CELL * (0.28 + t * 0.82);
    const cx = BX + c.x * CELL + CELL / 2;
    const cy = BY + c.y * CELL + CELL / 2;
    drawTile(cx - s / 2, cy - s / 2 - (1 - t) * 12, s, c.color, t);
  }
}

function drawWatermark(now) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.globalAlpha = 0.24;

  ctx.font = "140px 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
  ctx.fillText("🫛", 212, 276 + Math.sin(now / 900) * 4);
  ctx.fillText("🧩", 1068, 276 + Math.cos(now / 1000) * 4);

  ctx.fillStyle = "#2f6b2a";
  ctx.font = "900 32px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("SUSUN", 212, 380);
  ctx.fillText("BUNCIS", 1068, 380);

  ctx.fillStyle = "#55684c";
  ctx.font = "800 13px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("PAPAN 8×8", 212, 408);
  ctx.fillText("3 POTONGAN", 1068, 408);
  ctx.restore();
}

function drawTray(now) {
  for (let i = 0; i < 3; i++) {
    const dragging = state.drag && state.drag.slot === i;
    const selected = state.selected === i && !dragging;
    const x = SLOT_X[i];
    const y = SLOT_Y;

    ctx.save();
    if (selected) {
      ctx.shadowColor = "rgba(63, 143, 181, 0.5)";
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;
    } else {
      ctx.shadowColor = "rgba(30, 44, 24, 0.16)";
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
    }
    rr(x, y, SLOT_W, SLOT_H, 24);
    ctx.fillStyle = selected ? "#fffdf3" : "rgba(250, 246, 233, 0.92)";
    ctx.fill();
    ctx.restore();

    rr(x, y, SLOT_W, SLOT_H, 24);
    ctx.strokeStyle = selected ? "#3f8fb5" : "rgba(35, 48, 31, 0.11)";
    ctx.lineWidth = selected ? 3 : 2;
    ctx.stroke();

    const p = state.tray[i];
    if (!p || dragging) continue;

    if (selected) {
      const lift = 5 + Math.sin(now / 260) * 2;
      drawPiece(
        x + (SLOT_W - p.cols * TCELL) / 2,
        y + (SLOT_H - p.rows * TCELL) / 2 - lift,
        TCELL, p, 1
      );
    } else {
      drawPiece(
        x + (SLOT_W - p.cols * TCELL) / 2,
        y + (SLOT_H - p.rows * TCELL) / 2,
        TCELL, p, 1
      );
    }
  }
}

function currentGhost() {
  if (state.drag) {
    if (!state.drag.onBoard) return null;
    return {
      piece: state.drag.piece,
      ax: state.drag.ax,
      ay: state.drag.ay,
      valid: state.drag.valid
    };
  }
  if (state.selected >= 0 && state.hover) {
    const p = state.tray[state.selected];
    if (!p) return null;
    const a = clampAnchor(p, state.hover.x, state.hover.y);
    return { piece: p, ax: a.x, ay: a.y, valid: canPlace(p, a.x, a.y) };
  }
  return null;
}

function drawGhostLayer() {
  const g = currentGhost();
  if (!g) return;
  const p = g.piece;

  const gp = Math.max(1.5, CELL * 0.04);
  const gr = Math.max(4, CELL * 0.21);
  for (const c of p.cells) {
    const x = BX + (g.ax + c.x) * CELL;
    const y = BY + (g.ay + c.y) * CELL;
    rr(x + gp, y + gp, CELL - gp * 2, CELL - gp * 2, gr);
    ctx.fillStyle = g.valid ? "rgba(124, 208, 88, 0.42)" : "rgba(192, 57, 43, 0.32)";
    ctx.fill();
    ctx.strokeStyle = g.valid ? "rgba(32, 104, 28, 0.98)" : "rgba(192, 57, 43, 0.95)";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  drawPiece(BX + g.ax * CELL, BY + g.ay * CELL, CELL, p, g.valid ? 0.56 : 0.25);

  if (!g.valid) {
    ctx.strokeStyle = "rgba(192, 57, 43, 0.92)";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    for (const c of p.cells) {
      const cx = BX + (g.ax + c.x) * CELL + CELL / 2;
      const cy = BY + (g.ay + c.y) * CELL + CELL / 2;
      const r = 9;
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - r);
      ctx.lineTo(cx + r, cy + r);
      ctx.moveTo(cx + r, cy - r);
      ctx.lineTo(cx - r, cy + r);
      ctx.stroke();
    }
  }
}

function drawFloating() {
  const d = state.drag;
  if (!d) return;
  const w = d.piece.cols * CELL;
  const h = d.piece.rows * CELL;

  ctx.save();
  ctx.globalAlpha = d.onBoard ? 1 : 0.88;
  rr(d.fx + 6, d.fy + 10, w - 12, h - 10, 16);
  ctx.fillStyle = "rgba(20, 30, 16, 0.2)";
  ctx.fill();
  ctx.restore();

  drawPiece(d.fx, d.fy, CELL, d.piece, d.onBoard ? 1 : 0.88);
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
    const fsize = Math.round(f.size * (W < 1000 ? 1.35 : 1));
    ctx.font = "800 " + fsize + "px 'Segoe UI', system-ui, sans-serif";
    ctx.lineWidth = W < 1000 ? 6 : 5;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(255, 253, 240, 0.92)";
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.kind === "bad" ? "#b03a2e" : (f.kind === "combo" ? "#c25e00" : "#2f7a28");
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function render(now) {
  ctx.clearRect(0, 0, W, H);
  if (W >= 1000) drawWatermark(now);   // watermark hanya di panggung desktop

  ctx.save();
  if (state.shake > 0) {
    const s = state.shake * 6;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawBoard();
  drawGhostLayer();
  drawTray(now);
  drawFloating();
  drawParticles();
  drawFloats();
  ctx.restore();
}

function stepFx(dt) {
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
    f.y -= 46 * dt;
    f.life -= dt * 1000;
  }
  if (state.floats.length) {
    state.floats = state.floats.filter((f) => f.life > 0);
  }

  for (const c of state.clearing) c.life -= dt;
  if (state.clearing.length) {
    state.clearing = state.clearing.filter((c) => c.life > 0);
  }

  state.shake = Math.max(0, state.shake - dt * 3.2);
}

let lastTs = 0;
setInterval(() => {
  const now = performance.now();
  const dt = lastTs ? Math.min(0.05, (now - lastTs) / 1000) : 0.016;
  lastTs = now;
  stepFx(dt);
  render(now);
}, 16);

/* ---------------- masukan pemain ---------------- */
function canvasPos(ev) {
  const rect = els.canvas.getBoundingClientRect();
  const sx = rect.width ? W / rect.width : 1;
  const sy = rect.height ? H / rect.height : 1;
  return {
    x: (ev.clientX - rect.left) * sx,
    y: (ev.clientY - rect.top) * sy
  };
}

function slotAt(x, y) {
  for (let i = 0; i < 3; i++) {
    if (x >= SLOT_X[i] && x <= SLOT_X[i] + SLOT_W &&
        y >= SLOT_Y && y <= SLOT_Y + SLOT_H) return i;
  }
  return -1;
}

function cellAt(x, y) {
  const cx = Math.floor((x - BX) / CELL);
  const cy = Math.floor((y - BY) / CELL);
  if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) return null;
  return { x: cx, y: cy };
}

function updateDrag(px, py) {
  const d = state.drag;
  if (!d) return;
  const p = d.piece;
  const fw = p.cols * CELL;
  const fh = p.rows * CELL;

  if (d.touch) {
    // potongan diangkat di atas jari supaya tidak tertutup
    const lift = fh / 2 + (W < 1000 ? 84 : 36);
    d.fx = px - fw / 2;
    d.fy = py - lift;
  } else {
    d.fx = px - fw / 2;
    d.fy = py - fh / 2;
  }

  const rawAx = Math.round((d.fx - BX) / CELL);
  const rawAy = Math.round((d.fy - BY) / CELL);
  const a = clampAnchor(p, rawAx, rawAy);
  d.ax = a.x;
  d.ay = a.y;
  d.valid = canPlace(p, a.x, a.y);

  const pcx = d.fx + fw / 2;
  const pcy = d.fy + fh / 2;
  d.onBoard = pcx >= BX - CELL * 0.75 && pcx <= BX + COLS * CELL + CELL * 0.75 &&
              pcy >= BY - CELL * 0.75 && pcy <= BY + ROWS * CELL + CELL * 0.75;
}

els.canvas.addEventListener("pointerdown", (ev) => {
  if (state.mode !== "playing") return;
  if (ev.pointerType === "mouse" && ev.button !== 0) return;
  const pos = canvasPos(ev);
  const slot = slotAt(pos.x, pos.y);

  if (slot >= 0 && state.tray[slot]) {
    ev.preventDefault();
    state.press = {
      kind: "tray", slot: slot, x0: pos.x, y0: pos.y, pointerId: ev.pointerId
    };
    try { els.canvas.setPointerCapture(ev.pointerId); } catch (e) { /* abaikan */ }
    return;
  }

  const selectedPiece = state.selected >= 0 ? state.tray[state.selected] : null;
  const cell = cellAt(pos.x, pos.y);
  if (cell && selectedPiece) {
    ev.preventDefault();
    state.press = {
      kind: "cell", slot: state.selected, x0: pos.x, y0: pos.y, pointerId: ev.pointerId
    };
    state.hover = { x: cell.x, y: cell.y };
    try { els.canvas.setPointerCapture(ev.pointerId); } catch (e) { /* abaikan */ }
    return;
  }

  if (state.selected >= 0) {
    state.selected = -1;
    state.hover = null;
  }
});

els.canvas.addEventListener("pointermove", (ev) => {
  if (state.mode !== "playing") return;
  const pos = canvasPos(ev);
  const press = state.press;

  if (press && press.pointerId === ev.pointerId && press.kind === "tray") {
    if (!state.drag) {
      const dx = pos.x - press.x0;
      const dy = pos.y - press.y0;
      if (dx * dx + dy * dy > 49) {
        const piece = state.tray[press.slot];
        if (!piece) { state.press = null; return; }
        state.selected = -1;
        state.hover = null;
        state.drag = {
          slot: press.slot,
          piece: piece,
          touch: ev.pointerType !== "mouse",
          pointerId: ev.pointerId,
          fx: 0, fy: 0, ax: 0, ay: 0,
          valid: false, onBoard: false
        };
        updateDrag(pos.x, pos.y);
      }
    } else {
      updateDrag(pos.x, pos.y);
    }
    return;
  }

  if (press && press.pointerId === ev.pointerId && press.kind === "cell") {
    const dx = pos.x - press.x0;
    const dy = pos.y - press.y0;
    if (dx * dx + dy * dy > 100) state.press = null;
    return;
  }

  // ghost saat potongan sudah terpilih dan mouse bergerak di atas papan
  if (!state.drag && state.selected >= 0 && state.tray[state.selected] &&
      ev.pointerType === "mouse") {
    const cell = cellAt(pos.x, pos.y);
    state.hover = cell ? { x: cell.x, y: cell.y } : null;
  }
});

function finishPointer(ev, cancelled) {
  const press = state.press;
  if (!press) return;
  if (ev.pointerId != null && press.pointerId !== ev.pointerId) return;

  const pos = canvasPos(ev);
  state.press = null;
  try { els.canvas.releasePointerCapture(ev.pointerId); } catch (e) { /* abaikan */ }

  if (state.mode !== "playing") {
    state.drag = null;
    return;
  }

  if (state.drag) {
    const d = state.drag;
    if (!cancelled && d.onBoard) {
      if (d.valid) {
        placePiece(d.slot, d.ax, d.ay);
        return;
      }
      state.drag = null;
      denyAt(d.ax, d.ay, d.piece);
      return;
    }
    state.drag = null;
    return;
  }

  if (cancelled) return;

  if (press.kind === "tray") {
    const dx = pos.x - press.x0;
    const dy = pos.y - press.y0;
    if (dx * dx + dy * dy > 49) return;
    if (state.selected === press.slot) {
      state.selected = -1;
      state.hover = null;
    } else {
      state.selected = press.slot;
      state.hover = null;
      audio.pick();
    }
    return;
  }

  if (press.kind === "cell") {
    const slot = state.selected;
    const p = slot >= 0 ? state.tray[slot] : null;
    if (!p) return;
    const cell = cellAt(pos.x, pos.y);
    if (!cell) return;
    const a = clampAnchor(p, cell.x, cell.y);
    if (canPlace(p, a.x, a.y)) {
      placePiece(slot, a.x, a.y);
    } else {
      denyAt(a.x, a.y, p);
    }
  }
}

els.canvas.addEventListener("pointerup", (ev) => finishPointer(ev, false));
els.canvas.addEventListener("pointercancel", (ev) => finishPointer(ev, true));
els.canvas.addEventListener("pointerleave", () => {
  if (!state.drag && state.selected >= 0) state.hover = null;
});
els.canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

window.addEventListener("blur", () => {
  state.press = null;
  state.drag = null;
});

/* ---------------- keyboard ---------------- */
window.addEventListener("keydown", (e) => {
  const tag = (document.activeElement && document.activeElement.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA") return;

  if (e.code === "Space" || e.key === "Enter") {
    if (!els.overlayBoard.classList.contains("hidden")) return; // biarkan tombol Tutup bekerja
    if (!els.overlayStart.classList.contains("hidden") ||
        !els.overlayEnd.classList.contains("hidden")) {
      e.preventDefault();
      startGame();
    }
    return;
  }

  if (e.key === "Escape") {
    if (!els.overlayBoard.classList.contains("hidden")) {
      hide(els.overlayBoard);
      blurFocus();
      return;
    }
    if (state.selected >= 0) {
      e.preventDefault();
      state.selected = -1;
      state.hover = null;
    }
  }
});

/* ---------------- tombol ---------------- */
els.btnStart.addEventListener("click", startGame);
els.btnAgain.addEventListener("click", startGame);
els.btnBoardStart.addEventListener("click", openBoard);
els.btnBoardEnd.addEventListener("click", openBoard);

els.btnCloseBoard.addEventListener("click", () => {
  hide(els.overlayBoard);
  blurFocus();
});

els.btnSave.addEventListener("click", () => {
  if (state.saved) return;
  const name = (els.playerName.value.trim() || "Tanpa Nama").slice(0, 12);
  saveName(name);
  addScore({
    name: name,
    pods: state.pods,
    lines: state.lines,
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

/* ---------------- bot (mode uji ?dev=auto) ---------------- */
function countFits(piece, board) {
  let n = 0;
  for (let ay = 0; ay <= ROWS - piece.rows; ay++) {
    for (let ax = 0; ax <= COLS - piece.cols; ax++) {
      let ok = true;
      for (const c of piece.cells) {
        if (board[(ay + c.y) * COLS + (ax + c.x)]) { ok = false; break; }
      }
      if (ok) n++;
    }
  }
  return n;
}

function evalMove(slot, ax, ay) {
  const p = state.tray[slot];
  const sim = new Uint8Array(state.board);
  for (const c of p.cells) sim[(ay + c.y) * COLS + (ax + c.x)] = 1;

  const fullRows = [];
  const fullCols = [];
  for (let y = 0; y < ROWS; y++) {
    let f = true;
    for (let x = 0; x < COLS; x++) if (!sim[y * COLS + x]) { f = false; break; }
    if (f) fullRows.push(y);
  }
  for (let x = 0; x < COLS; x++) {
    let f = true;
    for (let y = 0; y < ROWS; y++) if (!sim[y * COLS + x]) { f = false; break; }
    if (f) fullCols.push(x);
  }

  const lines = fullRows.length + fullCols.length;
  let cleared = 0;
  if (lines > 0) {
    const mark = new Uint8Array(COLS * ROWS);
    for (const y of fullRows) for (let x = 0; x < COLS; x++) mark[y * COLS + x] = 1;
    for (const x of fullCols) for (let y = 0; y < ROWS; y++) mark[y * COLS + x] = 1;
    for (let i = 0; i < COLS * ROWS; i++) {
      if (mark[i]) { sim[i] = 0; cleared++; }
    }
  }
  const gain = cleared * lines;

  // sisa potongan di baki setelah langkah ini
  const rest = [];
  for (let i = 0; i < 3; i++) {
    if (i !== slot && state.tray[i]) rest.push(state.tray[i]);
  }

  let fitCount = 0;
  if (rest.length) {
    for (const q of rest) fitCount += countFits(q, sim);
    if (fitCount === 0) return -1e9 + gain * 100;
  }

  let filled = 0;
  for (let i = 0; i < COLS * ROWS; i++) if (sim[i]) filled++;

  // penalti petak kosong terisolasi
  let lonely = 0;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (sim[y * COLS + x]) continue;
      let n = 0;
      if (x > 0 && !sim[y * COLS + x - 1]) n++;
      if (x < COLS - 1 && !sim[y * COLS + x + 1]) n++;
      if (y > 0 && !sim[(y - 1) * COLS + x]) n++;
      if (y < ROWS - 1 && !sim[(y + 1) * COLS + x]) n++;
      if (n === 0) lonely += 4;
      else if (n === 1) lonely += 1;
    }
  }

  // sedikit dorongan menyiapkan garis yang hampir penuh
  let near = 0;
  for (let y = 0; y < ROWS; y++) {
    let c = 0;
    for (let x = 0; x < COLS; x++) if (sim[y * COLS + x]) c++;
    if (c >= 5) near += (c - 4) * (c - 4) * 0.4;
  }
  for (let x = 0; x < COLS; x++) {
    let c = 0;
    for (let y = 0; y < ROWS; y++) if (sim[y * COLS + x]) c++;
    if (c >= 5) near += (c - 4) * (c - 4) * 0.4;
  }

  let val = gain * 100 + lines * 30 - filled * 0.8 - lonely * 2 + near * 1.5;
  if (rest.length) val += Math.min(fitCount, 12) * 0.5;
  if (!rest.length && filled > 50) val -= (filled - 50) * 2;
  return val;
}

function botChooseMove() {
  let best = null;
  let bestVal = -Infinity;
  for (let slot = 0; slot < 3; slot++) {
    const p = state.tray[slot];
    if (!p) continue;
    for (let ay = 0; ay <= ROWS - p.rows; ay++) {
      for (let ax = 0; ax <= COLS - p.cols; ax++) {
        if (!canPlace(p, ax, ay)) continue;
        const val = evalMove(slot, ax, ay);
        if (val > bestVal) {
          bestVal = val;
          best = { slot: slot, x: ax, y: ay };
        }
      }
    }
  }
  return best;
}

let botTimer = 0;

function botStep() {
  if (state.mode === "playing") {
    const mv = botChooseMove();
    if (mv) placePiece(mv.slot, mv.x, mv.y);
  } else if (state.mode === "ended" && !state.saved) {
    els.playerName.value = "Uji";
    els.btnSave.click();
    if (botTimer) {
      clearInterval(botTimer);
      botTimer = 0;
    }
  }
}

/* ---------------- mode uji (screenshot / otomatis) ---------------- */
function setupScene() {
  resetGame();
  clearTimeout(state.overTimer);
  state.overTimer = 0;
  state.mode = "demo";

  const colors = [1, 2, 3, 4, 5];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      let fill;
      if (y >= 6) fill = x !== 5;
      else if (x === 5) fill = true;
      else fill = !((x + y * 3) % 7 === 0) && !(x === 0 && y === 5) && !(x === 7 && y === 0);
      if (fill) state.board[y * COLS + x] = colors[(x + y * 2) % 5];
    }
  }

  state.tray[0] = makePieceById("V2", 3);
  state.tray[1] = makePieceById("H3", 2);
  state.tray[2] = makePieceById("SQ2", 5);
  state.selected = 0;
  state.hover = { x: 5, y: 6 };
  state.pods = 18;
  state.lines = 2;
  state.bestCombo = 2;
  state.phase = 0;
  state.bestPhase = 0;

  applyPhase(0);
  updateHUD();
  els.hud.classList.remove("idle");
  hide(els.overlayStart);
  hide(els.overlayEnd);
  hide(els.overlayBoard);
  hide(els.banner);
}

function setupEndDemo() {
  resetGame();
  const colors = [1, 2, 3, 4, 5];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (y < 2 && x > 4) continue;
      if ((x + y * 2) % 9 === 0) continue;
      state.board[y * COLS + x] = colors[(x * 3 + y * 2) % 5];
    }
  }
  state.pods = 124;
  state.lines = 11;
  state.bestCombo = 3;
  state.phase = 1;
  state.bestPhase = 1;
  state.tray = [
    makePieceById("L3a", 4),
    makePieceById("H2", 2),
    makePieceById("SQ2", 3)
  ];
  applyPhase(1);
  updateHUD();
}

if (DEV) {
  window.addEventListener("load", () => {
    setTimeout(() => {
      if (DEV_MODE === "end") {
        startGame();
        if (state.mode === "playing") {
          setupEndDemo();
          finishGame();
        }
      } else if (DEV_MODE === "scene") {
        setupScene();
      } else if (DEV_MODE === "board") {
        hide(els.overlayStart);
        [
          { name: "Rani", pods: 186, lines: 15, ts: Date.now() },
          { name: "Bagas", pods: 104, lines: 10, ts: Date.now() + 1 },
          { name: "Nadia", pods: 58, lines: 7, ts: Date.now() + 2 }
        ].forEach(addScore);
        openBoard();
      } else if (DEV_MODE === "auto") {
        startGame();
        botTimer = setInterval(botStep, 70);
      } else if (DEV_MODE === "on" || DEV_MODE === "count") {
        startGame();
      }
    }, 60);
  });
}
