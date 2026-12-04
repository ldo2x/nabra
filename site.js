"use strict";
// Nabra site. Two demos built on real recordings; nothing is synthesized.
// A/B: two time-aligned files play together, a gain crossfade switches between them.
// Hearing guard: WebAudio limiter (ratio 20, knee 0, attack 1 ms) then a hard clamp.
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const AC = window.AudioContext || window.webkitAudioContext;
  const ar = s => String(s).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]).replace(".", "٫");
  const mmss = t => { t = Math.max(0, Math.floor(t)); return ar(String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0")); };
  const tHtml = (a, b) => '<bdi dir="ltr">' + mmss(a) + '</bdi> / <bdi dir="ltr">' + mmss(b) + "</bdi>";
  const dbHtml = db => '<bdi dir="ltr">' + (db <= -90 ? "−∞" : (db < 0 ? "−" : db > 0 ? "+" : "") + ar(Math.abs(db).toFixed(1))) + "</bdi> ديسيبل";
  const toDb = v => 20 * Math.log10(Math.max(v, 1e-6));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  // ---- loading and decoding (no gesture needed: offline context) ----------------------------
  const cache = {};
  function load(url) {
    if (!cache[url]) {
      cache[url] = fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(b => new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 48000).decodeAudioData(b));
    }
    return cache[url];
  }
  function lazy(el, fn) {
    if (!("IntersectionObserver" in window)) { fn(); return; }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: "400px" });
    io.observe(el);
  }

  // ---- canvas helpers ------------------------------------------------------------------------
  function fit(cv) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return { w, h, dpr };
  }
  // min/max per drawn column, from the decoded samples
  function peaks(data, cols) {
    const out = new Float32Array(cols * 2), step = data.length / cols;
    for (let c = 0; c < cols; c++) {
      let lo = 1, hi = -1;
      const a = Math.floor(c * step), b = Math.max(a + 1, Math.floor((c + 1) * step));
      for (let i = a; i < b && i < data.length; i++) { const v = data[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      out[c * 2] = lo; out[c * 2 + 1] = hi;
    }
    return out;
  }
  function bars(ctx, pk, w, h, color, from, to, gain, bw, gap) {
    ctx.fillStyle = color;
    const mid = h / 2, n = pk.length / 2, step = bw + gap;
    for (let x = from; x < to; x += step) {
      const c = Math.min(n - 1, Math.floor((x / w) * n));
      let lo = pk[c * 2] * gain, hi = pk[c * 2 + 1] * gain;
      const top = mid - hi * mid, bot = mid - lo * mid;
      ctx.fillRect(x, top, bw, Math.max(1, bot - top));
    }
  }

  // ======================= A/B =============================================================
  const ab = (() => {
    const cv = $("#ab-wave"), box = $("#ab-wave-box");
    if (!cv || !AC) return;
    const btnPlay = $("#ab-play"), bB = $("#ab-before"), bA = $("#ab-after"), timeEl = $("#ab-time"), msg = $("#ab-msg");
    const S = { buf: {}, which: "before", ready: false, playing: false, off: 0, t0: 0, ctx: null, src: null, g: null, raf: 0, pk: {}, pkW: 0 };
    const px = { bw: 2, gap: 1 };

    Promise.all([load("sounds/before.mp3"), load("sounds/after.mp3")]).then(([b, a]) => {
      S.buf = { before: b, after: a }; S.ready = true; S.dur = Math.min(b.duration, a.duration);
      draw();
    }).catch(() => { msg.textContent = "ما قدرت أحمّل المقطع. حدّث الصفحة وجرّب مرة ثانية."; });

    const pos = () => S.playing ? ((S.ctx.currentTime - S.t0) % S.dur) : S.off;

    function draw() {
      const { w, h, dpr } = fit(cv), ctx = cv.getContext("2d");
      ctx.clearRect(0, 0, w, h);
      const ink = css("--ink"), faint = css("--faint"), acc = css("--acc");
      ctx.fillStyle = css("--hair"); ctx.fillRect(0, Math.floor(h / 2), w, 1);
      if (!S.ready) return;
      const cols = Math.floor(w / ((px.bw + px.gap) * dpr));
      if (S.pkW !== w) { S.pk = { before: peaks(S.buf.before.getChannelData(0), cols), after: peaks(S.buf.after.getChannelData(0), cols) }; S.pkW = w; }
      const bw = px.bw * dpr, gap = px.gap * dpr;
      const pk = S.pk[S.which], p = pos() / S.dur, split = Math.round(p * w);
      bars(ctx, pk, w, h, faint, 0, w, 0.92, bw, gap);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, split, h); ctx.clip();
      bars(ctx, pk, w, h, S.which === "after" ? acc : ink, 0, w, 0.92, bw, gap);
      ctx.restore();
      ctx.fillStyle = ink; ctx.fillRect(Math.min(w - dpr, split), 0, dpr, h);
      cv.setAttribute("aria-valuenow", String(Math.round(p * 100)));
      timeEl.innerHTML = tHtml(pos(), S.dur || 0);
    }

    function tick() { draw(); if (S.playing) S.raf = requestAnimationFrame(tick); }

    function start(offset) {
      stopSources();
      if (!S.ctx) {
        S.ctx = new AC();
        const m = S.ctx.createGain(); m.gain.value = 0.85; m.connect(S.ctx.destination);
        S.g = { before: S.ctx.createGain(), after: S.ctx.createGain() };
        S.g.before.connect(m); S.g.after.connect(m);
      }
      if (S.ctx.state === "suspended") S.ctx.resume();
      S.g.before.gain.value = S.which === "before" ? 1 : 0;
      S.g.after.gain.value = S.which === "after" ? 1 : 0;
      S.src = ["before", "after"].map(k => {
        const s = S.ctx.createBufferSource(); s.buffer = S.buf[k]; s.loop = true; s.loopEnd = S.dur;
        s.connect(S.g[k]); s.start(0, offset); return s;
      });
      S.t0 = S.ctx.currentTime - offset;
    }
    function stopSources() { if (S.src) { S.src.forEach(s => { try { s.stop(); } catch (e) {} }); S.src = null; } }

    function setPlaying(on) {
      if (!S.ready) return;
      if (on) { start(S.off); S.playing = true; cancelAnimationFrame(S.raf); tick(); }
      else { S.off = pos(); S.playing = false; stopSources(); cancelAnimationFrame(S.raf); draw(); }
      btnPlay.setAttribute("aria-pressed", String(on));
      btnPlay.setAttribute("aria-label", on ? "أوقف" : "شغّل");
    }
    function pick(which) {
      if (S.which === which) return;
      S.which = which;
      bB.setAttribute("aria-pressed", String(which === "before"));
      bA.setAttribute("aria-pressed", String(which === "after"));
      if (S.playing) { // crossfade on the same clock: playback never restarts
        const t = S.ctx.currentTime, k = 0.012;
        S.g.before.gain.setTargetAtTime(which === "before" ? 1 : 0, t, k);
        S.g.after.gain.setTargetAtTime(which === "after" ? 1 : 0, t, k);
      } else draw();
    }
    function seek(frac) {
      frac = Math.max(0, Math.min(0.999, frac));
      S.off = frac * S.dur;
      if (S.playing) start(S.off); else draw();
    }

    btnPlay.addEventListener("click", () => setPlaying(!S.playing));
    bB.addEventListener("click", () => pick("before"));
    bA.addEventListener("click", () => pick("after"));
    cv.addEventListener("pointerdown", e => { const r = cv.getBoundingClientRect(); seek((e.clientX - r.left) / r.width); });
    cv.addEventListener("keydown", e => {
      const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (d) { e.preventDefault(); seek((pos() + d * 1) / S.dur); }
      else if (e.key === " " ) { e.preventDefault(); setPlaying(!S.playing); }
    });
    window.addEventListener("resize", () => { S.pkW = 0; draw(); });
    draw();
    return S;
  })();

  // ======================= hearing guard ==================================================
  (() => {
    const cv = $("#gd-wave");
    if (!cv || !AC) return;
    const ceilEl = $("#gd-ceil"), volEl = $("#gd-vol"), offEl = $("#gd-off");
    const ceilV = $("#gd-ceil-v"), volV = $("#gd-vol-v"), inEl = $("#gd-in"), outEl = $("#gd-out");
    const clipBtns = Array.from(document.querySelectorAll("[data-clip]"));
    const URLS = { explosion: "sounds/explosion.mp3", gunshot: "sounds/gunshot.mp3", scream: "sounds/scream.mp3" };
    const S = { clip: "explosion", buf: {}, ctx: null, play: null, raf: 0, out: null, tok: 0, t0: 0, pk: null, pkO: null, pkW: 0 };

    // The chain, used for both live playback and the offline render that draws the output.
    function chain(ctx, src, db, off) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = off ? 0 : db; comp.knee.value = 0; comp.ratio.value = off ? 1 : 20;
      comp.attack.value = 0.001; comp.release.value = 0.1;
      const ws = ctx.createWaveShaper(); ws.curve = clampCurve(off ? 1 : Math.pow(10, db / 20)); ws.oversample = "none";
      src.connect(comp); comp.connect(ws);
      return { comp, ws, out: ws };
    }
    function clampCurve(c) {
      const n = 4097, a = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; a[i] = Math.max(-c, Math.min(c, x)); }
      return a;
    }

    function render() {
      const buf = S.buf[S.clip]; if (!buf) return;
      const tok = ++S.tok;
      const oc = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, buf.length, buf.sampleRate);
      const s = oc.createBufferSource(); s.buffer = buf;
      chain(oc, s, Number(ceilEl.value), offEl.checked).out.connect(oc.destination);
      s.start();
      const done = r => { if (tok !== S.tok) return; S.out = r.getChannelData(0); S.pkO = null; readouts(); draw(); };
      const p = oc.startRendering();
      if (p && p.then) p.then(done); else oc.oncomplete = e => done(e.renderedBuffer);
    }
    function maxAbs(d) { let m = 0; for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > m) m = v; } return m; }
    function readouts() {
      const buf = S.buf[S.clip]; if (!buf) return;
      inEl.innerHTML = dbHtml(Math.round(toDb(maxAbs(buf.getChannelData(0))) * 10) / 10);
      outEl.innerHTML = S.out ? dbHtml(Math.round(toDb(maxAbs(S.out)) * 10) / 10) : "—";
    }

    function draw() {
      const buf = S.buf[S.clip];
      const { w, h, dpr } = fit(cv), ctx = cv.getContext("2d");
      ctx.clearRect(0, 0, w, h);
      const ink = css("--ink"), faint = css("--faint"), acc = css("--acc");
      const mid = h / 2;
      ctx.fillStyle = css("--hair"); ctx.fillRect(0, Math.floor(mid), w, 1);
      if (!buf) return;
      const bw = 2 * dpr, gap = 1 * dpr, cols = Math.floor(w / (bw + gap));
      if (S.pkW !== w || !S.pk || S.pkClip !== S.clip) { S.pk = peaks(buf.getChannelData(0), cols); S.pkW = w; S.pkClip = S.clip; S.pkO = null; }
      if (!S.pkO && S.out) S.pkO = peaks(S.out, cols);
      bars(ctx, S.pk, w, h, faint, 0, w, 0.96, bw, gap);
      if (S.pkO) bars(ctx, S.pkO, w, h, ink, 0, w, 0.96, bw, gap);
      // ceiling: lines at +/- ceiling, linear amplitude
      const c = offEl.checked ? 1 : Math.pow(10, Number(ceilEl.value) / 20), y = c * 0.96 * mid;
      ctx.fillStyle = acc;
      if (!offEl.checked) {
        for (const yy of [mid - y, mid + y]) for (let x = 0; x < w; x += 8 * dpr) ctx.fillRect(x, Math.round(yy), 5 * dpr, Math.max(1, dpr));
      }
      if (S.play) { const p = Math.min(1, (S.play.ctx.currentTime - S.t0) / buf.duration); ctx.fillStyle = ink; ctx.fillRect(Math.round(p * w), 0, dpr, h); }
    }
    function tick() { draw(); if (S.play) S.raf = requestAnimationFrame(tick); }

    function stopPlay() {
      if (S.play) { try { S.play.src.onended = null; S.play.src.stop(); } catch (e) {} S.play = null; }
      cancelAnimationFrame(S.raf); draw();
    }
    function play() {
      const buf = S.buf[S.clip]; if (!buf) return;
      stopPlay();
      if (!S.ctx) S.ctx = new AC();
      if (S.ctx.state === "suspended") S.ctx.resume();
      const ctx = S.ctx, src = ctx.createBufferSource(); src.buffer = buf;
      const ch = chain(ctx, src, Number(ceilEl.value), offEl.checked);
      const vol = ctx.createGain(); vol.gain.value = Math.pow(Number(volEl.value) / 100, 2);
      ch.out.connect(vol); vol.connect(ctx.destination);
      S.play = { ctx, src, ch, vol };
      S.t0 = ctx.currentTime;
      src.onended = () => { if (S.play && S.play.src === src) { S.play = null; cancelAnimationFrame(S.raf); draw(); } };
      src.start();
      tick();
    }
    function select(name) {
      S.clip = name;
      clipBtns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.clip === name)));
      S.out = null; S.pkO = null; S.pk = null;
      stopPlay();
      load(URLS[name]).then(b => { S.buf[name] = b; if (S.clip === name) { readouts(); draw(); render(); } });
    }
    function live() {
      if (!S.play) return;
      const db = Number(ceilEl.value), off = offEl.checked, ch = S.play.ch, t = S.play.ctx.currentTime;
      ch.comp.threshold.setValueAtTime(off ? 0 : db, t); ch.comp.ratio.setValueAtTime(off ? 1 : 20, t);
      ch.ws.curve = clampCurve(off ? 1 : Math.pow(10, db / 20));
    }
    let deb = 0;
    function changed() {
      const cv0 = Number(ceilEl.value);
      ceilV.innerHTML = '<bdi dir="ltr">' + (cv0 === 0 ? "" : "−") + ar(Math.abs(cv0)) + "</bdi> ديسيبل";
      volV.innerHTML = '<bdi dir="ltr">' + ar(volEl.value) + "٪</bdi>";
      live(); draw();
      clearTimeout(deb); deb = setTimeout(render, 70);
    }
    ceilEl.addEventListener("input", changed);
    offEl.addEventListener("change", () => { live(); changed(); });
    volEl.addEventListener("input", () => {
      volV.innerHTML = '<bdi dir="ltr">' + ar(volEl.value) + "٪</bdi>";
      if (S.play) S.play.vol.gain.value = Math.pow(Number(volEl.value) / 100, 2);
    });
    clipBtns.forEach(b => b.addEventListener("click", () => {
      if (S.clip !== b.dataset.clip) select(b.dataset.clip);
      // a click is the only thing that makes sound
      const go = () => play();
      if (S.buf[b.dataset.clip]) go(); else load(URLS[b.dataset.clip]).then(buf => { S.buf[b.dataset.clip] = buf; go(); });
    }));
    window.addEventListener("resize", () => { S.pkW = 0; draw(); });
    lazy($("#gd-wave-box"), () => select("explosion"));
    draw();
  })();
})();
