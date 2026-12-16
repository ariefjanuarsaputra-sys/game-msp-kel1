/* ============================================================
 * GameCountdown — aba-aba "3 · 2 · 1 · Mulai!" sebelum ronde
 * ------------------------------------------------------------
 * Pemakaian:
 *   GameCountdown.run({
 *     el, numEl, labelEl,
 *     instant: SKIP_COUNT,      // true = lewati (mode uji)
 *     onStep: (n) => ... ,      // 3, 2, 1, lalu 0 untuk "Mulai!"
 *     onDone: () => ...         // ronde benar-benar dimulai
 *   });
 * ============================================================ */
"use strict";

(function () {
  const STEP_MS = 760;   // lama tiap angka 3 / 2 / 1
  const GO_MS = 620;     // lama tulisan "Mulai!"

  let token = 0;
  let timer = 0;
  let currentEl = null;

  function run(opts) {
    const my = ++token;
    clearTimeout(timer);
    timer = 0;

    const el = opts.el;
    const numEl = opts.numEl;
    const labelEl = opts.labelEl;
    currentEl = el || null;

    function finish() {
      if (el) el.classList.add("hidden");
      if (opts.onDone) opts.onDone();
    }

    if (opts.instant || !el || !numEl) {
      finish();
      return;
    }

    el.classList.remove("hidden");
    const label = opts.label || "Bersiap…";
    const goLabel = opts.goLabel || "Ayo mulai!";
    if (labelEl) labelEl.textContent = label;

    const seq = [3, 2, 1, 0];
    let i = 0;

    function next() {
      if (my !== token) return;
      const n = seq[i++];
      numEl.classList.remove("pop", "go");
      void numEl.offsetWidth;
      if (n === 0) {
        numEl.textContent = opts.goText || "Mulai!";
        numEl.classList.add("go", "pop");
        if (labelEl) labelEl.textContent = goLabel;
      } else {
        numEl.textContent = String(n);
        numEl.classList.add("pop");
        if (labelEl) labelEl.textContent = label;
      }
      if (opts.onStep) opts.onStep(n);
      if (n > 0) {
        timer = setTimeout(next, STEP_MS);
      } else {
        timer = setTimeout(() => {
          if (my !== token) return;
          finish();
        }, GO_MS);
      }
    }

    next();
  }

  function cancel() {
    token++;
    clearTimeout(timer);
    timer = 0;
    if (currentEl) currentEl.classList.add("hidden");
  }

  window.GameCountdown = { run: run, cancel: cancel };
})();
