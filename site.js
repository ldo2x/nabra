(function () {
  'use strict';
  var root = document.documentElement, body = document.body;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s) { return document.querySelector(s); };

  var PRESETS = {
    pod:   { c: '#ff8a5b', iso: 0.6,  cap: 0.55, line: 'صوت دافئ وقريب، مثل الاستوديو' },
    crisp: { c: '#4f8cff', iso: 0.8,  cap: 0.5,  line: 'واضح وحاد، كل كلمة توصل' },
    lux:   { c: '#a77bf3', iso: 0.7,  cap: 0.65, line: 'عميق وثقيل، له حضور' },
    soft:  { c: '#4fd1c5', iso: 0.55, cap: 0.35, line: 'هادي ومريح، بدون حدّة' },
    nat:   { c: '#3fbf7f', iso: 0.45, cap: 0.8,  line: 'صوتك نفسه، بس نظيف' }
  };
  var S = { iso: 0.6, cap: 0.55, vol: 0.3, muted: false, byp: false, lim: true };

  /* ---------- helpers ---------- */
  function hash(n) { var x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function capLevel() { return Math.pow(10, (-18 + 16 * S.cap) / 20); } // linear 0.125..0.79
  function effIso() { return S.byp ? 0 : S.iso; }

  function makeLed(el, n) {
    var segs = [];
    for (var i = 0; i < n; i++) { var s = document.createElement('s'); el.appendChild(s); segs.push(s); }
    return segs;
  }
  function setLed(segs, level, gr) { // level 0..1
    var n = segs.length, on = Math.round(level * n);
    for (var i = 0; i < n; i++) {
      var s = segs[i], lit = gr ? i < on : i < on;
      s.className = lit ? 'on' + (i >= n - 2 ? ' r' : i >= n - 4 ? ' y' : '') : '';
    }
  }
  var isoLed = makeLed($('#f-iso .led'), 10), grLed = makeLed($('#f-cap .led'), 10);

  /* ---------- sliders (mouse, touch, keyboard) ---------- */
  function bindFader(el, key, onChange) {
    function set(v) {
      v = clamp(v, 0, 1); S[key] = v;
      el.style.setProperty('--v', v);
      el.setAttribute('aria-valuenow', Math.round(v * 100));
      onChange(v);
    }
    function fromY(e) {
      var r = el.querySelector('.rail').getBoundingClientRect();
      set(1 - (e.clientY - r.top) / r.height);
    }
    el.addEventListener('pointerdown', function (e) { el.setPointerCapture(e.pointerId); fromY(e); e.preventDefault(); });
    el.addEventListener('pointermove', function (e) { if (el.hasPointerCapture(e.pointerId)) fromY(e); });
    el.addEventListener('keydown', function (e) {
      var d = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05, PageUp: .1, PageDown: -.1 }[e.key];
      if (e.key === 'Home') set(0); else if (e.key === 'End') set(1); else if (d) set(S[key] + d); else return;
      e.preventDefault();
    });
    el.set = set; return set;
  }

  var setIso = bindFader($('#f-iso'), 'iso', function (v) { applyIso(); setLed(isoLed, v); redraw(); });
  var setCap = bindFader($('#f-cap'), 'cap', function () { applyCap(); redraw(); });

  var knob = $('#k-vol');
  function setVol(v) {
    S.vol = clamp(v, 0, 1);
    knob.style.setProperty('--r', (-135 + S.vol * 270) + 'deg');
    knob.setAttribute('aria-valuenow', Math.round(S.vol * 100));
    applyMaster();
  }
  var ky = null, kv = 0;
  knob.addEventListener('pointerdown', function (e) { knob.setPointerCapture(e.pointerId); ky = e.clientY; kv = S.vol; e.preventDefault(); });
  knob.addEventListener('pointermove', function (e) { if (ky !== null) setVol(kv + (ky - e.clientY) / 120); });
  knob.addEventListener('pointerup', function () { ky = null; });
  knob.addEventListener('pointercancel', function () { ky = null; });
  knob.addEventListener('keydown', function (e) {
    var d = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05 }[e.key];
    if (!d) return; setVol(S.vol + d); e.preventDefault();
  });

  /* ---------- page effects ---------- */
  function applyIso() { root.style.setProperty('--grain', (0.04 + 0.36 * (1 - effIso())).toFixed(3)); }
  function applyCap() { if (limiter && ctx) limiter.threshold.value = 20 * Math.log10(capLevel()); }
  function applyMaster() { if (master) master.gain.value = S.muted ? 0 : 0.01 + S.vol * 0.3; }

  var pads = [].slice.call(document.querySelectorAll('.pad'));
  function pickPreset(id, quiet) {
    var p = PRESETS[id];
    pads.forEach(function (b) { b.classList.toggle('on', b.dataset.p === id); b.setAttribute('aria-pressed', b.dataset.p === id); });
    root.style.setProperty('--acc', p.c);
    root.style.setProperty('--tint', p.c + '26');
    $('#mood').textContent = p.line;
    $('#deck').style.setProperty('--c', p.c);
    setIso(p.iso); setCap(p.cap);
  }
  pads.forEach(function (b) {
    b.style.setProperty('--c', PRESETS[b.dataset.p].c);
    b.addEventListener('click', function () { pickPreset(b.dataset.p); });
  });

  var bm = $('#b-mute'), bb = $('#b-byp');
  bm.addEventListener('click', function () {
    S.muted = !S.muted; bm.setAttribute('aria-pressed', S.muted); body.classList.toggle('muted', S.muted); applyMaster();
  });
  bb.addEventListener('click', function () {
    S.byp = !S.byp; bb.setAttribute('aria-pressed', S.byp); body.classList.toggle('byp', S.byp); applyIso(); redraw();
  });

  /* ---------- canvases ---------- */
  function mk(id) {
    var c = document.getElementById(id), o = { c: c, g: c.getContext('2d'), w: 0, h: 0, vis: false };
    function size() {
      var d = Math.min(devicePixelRatio || 1, 2), r = c.getBoundingClientRect();
      var w = Math.max(1, Math.floor(c.parentElement.clientWidth)), h = Math.max(1, Math.round(r.height));
      if (w === o.w && h === o.h) return;
      o.w = w; o.h = h;
      c.width = o.w * d; c.height = o.h * d; o.g.setTransform(d, 0, 0, d, 0, 0);
    }
    size();
    if (window.ResizeObserver) new ResizeObserver(function () { size(); redraw(); }).observe(c.parentElement);
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { o.vis = e[0].isIntersecting; kick(); }).observe(c);
    else o.vis = true;
    return o;
  }
  var A = mk('c-iso'), B = mk('c-cap');
  var T = 0, SPEED = 140, STEP = 3;

  function voice(t) {
    var env = clamp(0.5 + 0.7 * Math.sin(t * 2.3), 0.15, 1);
    return 0.5 * env * Math.sin(t * 44) * (0.7 + 0.3 * Math.sin(t * 9));
  }
  function noise(t) { return (hash(Math.floor(t * 700)) - 0.5) * 1.5; }
  function spike(t) {
    var P = 2.6, k = Math.floor(t / P), d = t - k * P;
    if (d > 0.4) return 0;
    var kind = hash(k + 3) > 0.5 ? 1 : 0.8;
    return kind * 1.9 * Math.exp(-d * 14) * Math.cos(d * 260) * (d < 0.01 ? d * 100 : 1);
  }
  function accent() { return getComputedStyle(root).getPropertyValue('--acc').trim() || '#ff8a5b'; }

  function drawIso() {
    var g = A.g, w = A.w, h = A.h, m = h / 2, iso = effIso(), acc = accent();
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#ffffff10'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, m); g.lineTo(w, m); g.stroke();
    var na = 1 - iso, i, x, t, v, y;
    g.beginPath();
    for (x = 0; x <= w; x += 2) {
      t = T - (w - x) / SPEED; v = voice(t) + noise(t) * na * 1.1; y = m - clamp(v, -1, 1) * m * 0.92;
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = 'rgba(200,200,205,' + (0.15 + 0.5 * na).toFixed(2) + ')'; g.lineWidth = 1; g.stroke();
    g.beginPath();
    for (x = 0; x <= w; x += 2) {
      t = T - (w - x) / SPEED; y = m - voice(t) * m * 0.92;
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = acc; g.lineWidth = 2; g.stroke();
  }

  var grLevel = 0, audioGR = 0;
  function drawCap() {
    var g = B.g, w = B.w, h = B.h, m = h / 2, c = S.byp ? 2 : capLevel(), acc = accent(), x, t, v, y, peak = 0;
    g.clearRect(0, 0, w, h);
    var cy = c >= 1 ? -9 : m - c * m * 0.92;
    g.beginPath();
    for (x = 0; x <= w; x += 2) {
      t = T - (w - x) / SPEED; v = voice(t) * 0.6 + spike(t);
      if (x > w - 40) peak = Math.max(peak, Math.abs(v));
      y = m - clamp(v, -1, 1) * m * 0.92; x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = 'rgba(200,200,205,.35)'; g.lineWidth = 1; g.stroke();
    g.beginPath();
    for (x = 0; x <= w; x += 2) {
      t = T - (w - x) / SPEED; v = clamp(voice(t) * 0.6 + spike(t), -c, c); y = m - clamp(v, -1, 1) * m * 0.92;
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = acc; g.lineWidth = 2; g.stroke();
    if (c < 1) {
      g.setLineDash([6, 5]); g.strokeStyle = '#e9e7e2'; g.lineWidth = 1.5; g.beginPath();
      g.moveTo(0, m - c * m * 0.92); g.lineTo(w, m - c * m * 0.92);
      g.moveTo(0, m + c * m * 0.92); g.lineTo(w, m + c * m * 0.92); g.stroke(); g.setLineDash([]);
    }
    var db = c < 1 && peak > c ? 20 * Math.log10(peak / c) : 0;
    grLevel = Math.max(db / 14, grLevel - 0.06); // fast attack, slow release
    var lvl = Math.max(grLevel, audioGR / 20);
    setLed(grLed, clamp(lvl, 0, 1), true);
  }

  function redraw() { if (reduce) { drawIso(); drawCap(); } }
  var last = 0, raf = 0;
  function frame(ts) {
    raf = 0;
    var dt = Math.min(0.05, (ts - last) / 1000); last = ts; T += dt;
    if (A.vis) drawIso();
    if (B.vis) drawCap();
    if ((A.vis || B.vis) && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function kick() {
    if (reduce) { T = 2.35; redraw(); return; }
    if (!raf && (A.vis || B.vis) && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  document.addEventListener('visibilitychange', kick);
  // drag the ceiling line on the canvas
  function capFromY(e) {
    var r = B.c.getBoundingClientRect(), m = r.height / 2, lvl = Math.abs(e.clientY - r.top - m) / (m * 0.92);
    lvl = clamp(lvl, 0.125, 0.79);
    setCap((20 * Math.log10(lvl) + 18) / 16);
  }
  B.c.addEventListener('pointerdown', function (e) { B.c.setPointerCapture(e.pointerId); capFromY(e); e.preventDefault(); });
  B.c.addEventListener('pointermove', function (e) { if (B.c.hasPointerCapture(e.pointerId)) capFromY(e); });

  /* ---------- sound (nothing plays until a click) ---------- */
  var ctx = null, master = null, limiter = null, pre = null, bus = null, grTimer = 0;
  function audio() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.connect(ctx.destination);
    limiter = ctx.createDynamicsCompressor();
    limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.12;
    bus = ctx.createGain(); // all test sounds land here
    pre = bus; routeLimiter();
    applyMaster(); applyCap();
    return true;
  }
  function routeLimiter() {
    bus.disconnect(); limiter.disconnect();
    if (S.lim) { bus.connect(limiter); limiter.connect(master); } else bus.connect(master);
  }
  function noiseBuf(sec) {
    var n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function boom(t) {
    var s = ctx.createBufferSource(); s.buffer = noiseBuf(1.4);
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(90, t + 1.2);
    var g = ctx.createGain(); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t);
    var o = ctx.createOscillator(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.8);
    var og = ctx.createGain(); og.gain.setValueAtTime(1, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    o.connect(og); og.connect(bus); o.start(t); o.stop(t + 1);
  }
  function shot(t) {
    var s = ctx.createBufferSource(); s.buffer = noiseBuf(0.3);
    var f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 600;
    var g = ctx.createGain(); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t);
    var o = ctx.createOscillator(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    var og = ctx.createGain(); og.gain.setValueAtTime(0.9, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(og); og.connect(bus); o.start(t); o.stop(t + 0.2);
  }
  function shriek(t) {
    var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(2600, t);
    var l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 9; lg.gain.value = 260; l.connect(lg); lg.connect(o.frequency);
    var g = ctx.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.03); g.gain.setValueAtTime(0.9, t + 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
    o.connect(g); g.connect(bus); o.start(t); l.start(t); o.stop(t + 0.9); l.stop(t + 0.9);
  }
  var SND = { boom: boom, shot: shot, shriek: shriek };
  function watchGR() {
    clearInterval(grTimer);
    var until = performance.now() + 1800;
    grTimer = setInterval(function () {
      audioGR = S.lim ? -limiter.reduction : 0;
      if (reduce) setLed(grLed, clamp(audioGR / 20, 0, 1), true);
      if (performance.now() > until) { clearInterval(grTimer); audioGR = 0; if (reduce) setLed(grLed, 0, true); }
    }, 50);
  }
  [].forEach.call(document.querySelectorAll('.snd'), function (b) {
    b.addEventListener('click', function () {
      if (S.muted || !audio()) return;
      applyMaster(); applyCap(); routeLimiter();
      SND[b.dataset.s](ctx.currentTime + 0.02);
      watchGR();
      b.classList.add('fire'); setTimeout(function () { b.classList.remove('fire'); }, 400);
    });
  });
  var bl = $('#b-lim');
  bl.addEventListener('click', function () {
    S.lim = !S.lim; bl.setAttribute('aria-checked', S.lim); bl.textContent = S.lim ? 'الحد: شغّال' : 'الحد: طافي';
    if (ctx) routeLimiter();
  });

  /* ---------- start ---------- */
  setVol(S.vol);
  pickPreset('pod');
  setLed(grLed, 0, true);
  kick();
})();
