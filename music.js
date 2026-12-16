/* ============================================================
 * MUSIK LATAR — chiptune Web Audio untuk menu & keempat game
 * ------------------------------------------------------------
 * Tanpa file audio eksternal: seluruh nada, bass, dan drum
 * disintesis langsung di browser (offline, cocok untuk file://).
 *
 * Aturan autoplay browser: bunyi baru boleh keluar setelah ada
 * klik / tombol. Modul ini mencoba memutar otomatis, lalu menunggu
 * interaksi pertama. Selama belum berbunyi, muncul chip kecil
 * "♪ Klik di mana saja untuk menyalakan musik".
 *
 * Mute bersama (menu + semua game) ada di localStorage "buncis.muted".
 * ============================================================ */
"use strict";

(function () {
  const MUTE_KEY = "buncis.muted";
  const BPM = 138;
  const STEP = 60 / BPM / 4;       // satu step 1/16-an (detik)
  const LOOKAHEAD = 0.18;          // jadwalkan nada sejauh ini ke depan
  const MASTER_VOL = 0.9;

  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* 8 bar, birama 4/4. chord = 3 nada oktaf 4, bass = MIDI,
   * melodi = 8 nada 1/8-an per bar. */
  const BARS = [
    { chord: [60, 64, 67], bass: 48, melody: [76, 79, 84, 79, 76, 79, 81, 79] }, // C
    { chord: [59, 62, 67], bass: 43, melody: [74, 79, 83, 79, 74, 79, 81, 83] }, // G
    { chord: [57, 60, 64], bass: 45, melody: [72, 76, 81, 76, 72, 76, 79, 76] }, // Am
    { chord: [57, 60, 65], bass: 41, melody: [72, 77, 81, 77, 72, 77, 79, 77] }, // F
    { chord: [60, 64, 67], bass: 48, melody: [76, 79, 84, 79, 84, 79, 76, 79] }, // C
    { chord: [59, 62, 67], bass: 43, melody: [74, 79, 83, 79, 86, 83, 81, 79] }, // G
    { chord: [57, 60, 65], bass: 41, melody: [72, 77, 81, 84, 81, 77, 79, 81] }, // F
    { chord: [59, 62, 67], bass: 43, melody: [71, 74, 79, 83, 86, 83, 79, 74] }  // G
  ];
  const BASS_PATTERN = [0, 0, 12, 0, 0, 12, 7, 12];
  const TOTAL_STEPS = BARS.length * 16;

  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let timer = 0;
  let step = 0;
  let nextTime = 0;
  let running = false;
  let unlocked = false;
  let muted = readMuted();
  let hintEl = null;
  let styleEl = null;

  function readMuted() {
    try { return localStorage.getItem(MUTE_KEY) === "1"; } catch (e) { return false; }
  }

  function saveMuted() {
    try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (e) { /* mode privat */ }
  }

  /* ---------------- chip pengingat klik ---------------- */
  function ensureHint() {
    if (hintEl) return hintEl;
    if (!document.body) return null;
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.textContent =
        "@keyframes gmPulse{0%,100%{opacity:.72;transform:translate(-50%,0)}" +
        "50%{opacity:1;transform:translate(-50%,-3px)}}";
      document.head.appendChild(styleEl);
    }
    hintEl = document.createElement("div");
    hintEl.id = "gm-hint";
    hintEl.setAttribute("role", "status");
    hintEl.textContent = "♪ Klik di mana saja untuk menyalakan musik";
    hintEl.style.cssText = [
      "position:fixed", "top:10px", "left:50%", "transform:translate(-50%,0)",
      "z-index:2147483000", "display:none", "padding:8px 18px", "border-radius:999px",
      "background:rgba(24,20,12,.86)", "color:#fff",
      "font:700 13px/1.2 'Segoe UI',system-ui,-apple-system,Arial,sans-serif",
      "letter-spacing:.2px", "box-shadow:0 8px 24px rgba(0,0,0,.32)",
      "pointer-events:none", "white-space:nowrap", "animation:gmPulse 1.6s ease-in-out infinite"
    ].join(";");
    document.body.appendChild(hintEl);
    return hintEl;
  }

  function showHint() {
    if (muted || unlocked) return;
    const el = ensureHint();
    if (el) el.style.display = "block";
  }

  function hideHint() {
    if (hintEl) hintEl.style.display = "none";
  }

  /* ---------------- audio graph ---------------- */
  function ensureCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; return null; }

    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOL;
    master.connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 0.35);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    ctx.onstatechange = () => {
      if (ctx && ctx.state === "running" && !muted) onRunning();
    };
    return ctx;
  }

  function onRunning() {
    if (muted || !ctx || ctx.state !== "running") return;
    unlocked = true;
    hideHint();
    startScheduler();
  }

  function tryStart() {
    if (muted) return;
    const c = ensureCtx();
    if (!c) return;
    if (c.state === "running") { onRunning(); return; }
    try {
      const p = c.resume();
      if (p && typeof p.then === "function") {
        p.then(() => {
          if (ctx && ctx.state === "running") onRunning();
          else showHint();
        }).catch(() => showHint());
      }
    } catch (e) { /* abaikan */ }
    if (c.state !== "running") showHint();
  }

  function unlock() {
    if (muted) return;
    tryStart();
  }

  function onGesture() {
    if (!running) unlock();
  }

  ["pointerdown", "keydown", "touchstart"].forEach((ev) => {
    window.addEventListener(ev, onGesture, { capture: true, passive: true });
  });

  /* ---------------- instrumen ---------------- */
  function tone(type, freq, t, dur, vol) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  function noise(t, dur, vol, filterType, freq) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  function kick(t) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(155, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.1);
    g.gain.setValueAtTime(0.17, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + 0.17);
  }

  /* ---------------- pola musik ---------------- */
  function scheduleStep(s, t) {
    const barIdx = Math.floor(s / 16) % BARS.length;
    const pos = s % 16;
    const bar = BARS[barIdx];

    // Drum: kick tiap ketukan, snare di ketukan 2 & 4, hi-hat 1/8-an
    if (pos % 4 === 0) kick(t);
    if (pos === 4 || pos === 12) noise(t, 0.1, 0.055, "bandpass", 1900);
    if (pos % 2 === 0) {
      const off = pos % 4 === 2;
      noise(t, off ? 0.035 : 0.022, off ? 0.032 : 0.016, "highpass", 7200);
    }
    // Roll snare di ujung bar terakhir sebelum balik ke bar pertama
    if (barIdx === BARS.length - 1 && pos >= 13) {
      noise(t, 0.07, 0.02 + (pos - 13) * 0.012, "bandpass", 2300);
    }

    if (pos % 2 === 0) {
      const eighth = pos / 2;

      // Bass bouncy
      tone("triangle", midi(bar.bass + BASS_PATTERN[eighth]), t, 0.18, 0.105);

      // Arpeggio lembut
      const arp = [bar.chord[0] + 12, bar.chord[1] + 12, bar.chord[2] + 12, bar.chord[1] + 12];
      tone("triangle", midi(arp[eighth % 4]), t, 0.13, 0.024);

      // Melodi utama (square)
      const mel = bar.melody[eighth];
      if (mel) tone("square", midi(mel), t, 0.2, 0.042);
    }
  }

  function scheduler() {
    if (!running || !ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    if (nextTime < now - 0.3) nextTime = now + 0.06;
    let guard = 0;
    while (nextTime < now + LOOKAHEAD && guard++ < 16) {
      scheduleStep(step, nextTime);
      step = (step + 1) % TOTAL_STEPS;
      nextTime += STEP;
    }
  }

  function startScheduler() {
    if (running || !ctx || ctx.state !== "running" || muted) return;
    running = true;
    nextTime = ctx.currentTime + 0.08;
    timer = setInterval(scheduler, 30);
    scheduler();
  }

  function stopScheduler() {
    if (timer) clearInterval(timer);
    timer = 0;
    running = false;
  }

  /* ---------------- API publik ---------------- */
  function setMuted(v) {
    v = !!v;
    if (muted === v) {
      if (!v) tryStart();
      return;
    }
    muted = v;
    saveMuted();
    if (muted) {
      stopScheduler();
      hideHint();
      if (master && ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    } else {
      if (master && ctx) master.gain.setTargetAtTime(MASTER_VOL, ctx.currentTime, 0.02);
      // unmute terjadi karena klik tombol → gesture masih aktif, boleh langsung bunyi
      tryStart();
    }
  }

  window.GameMusic = {
    start: tryStart,
    unlock: unlock,
    setMuted: setMuted,
    toggle() { setMuted(!muted); return muted; },
    isMuted() { return muted; },
    isPlaying() { return running; },
    debug() {
      return {
        muted: muted,
        running: running,
        unlocked: unlocked,
        ctx: ctx ? ctx.state : "none",
        step: step
      };
    }
  };

  function init() {
    if (muted) return;
    tryStart();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
