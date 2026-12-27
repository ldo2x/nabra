"use strict";
/* The Nabra page. Light, spring, logo and sliders come from app/controls.js, the same code the window runs.
   Every sound is a recording (sounds/CREDITS.md), and nothing plays before a click. */
const root = document.documentElement;
$$(".lit").forEach(light);

/* ---------- sound ---------- */
const AC = window.AudioContext || window.webkitAudioContext;
const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
let ctx = null;
const audio = () => { ctx ??= new AC(); if (ctx.state === "suspended") ctx.resume(); return ctx; };
const clips = {};
const load = (n) => (clips[n] ??= fetch(`sounds/${n}.mp3?v=17`)
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
  .then((b) => new OAC(1, 1, 48000).decodeAudioData(b))
  .catch((e) => { delete clips[n]; throw e; }));
/* loudness of what is playing now, 0 to 1 */
function ear(an) {
  const buf = new Float32Array(an.fftSize);
  return () => { an.getFloatTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v)); return m; };
}
const near = (el, fn) => new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: "600px" }).observe(el);

/* ---------- waves ---------- */
const BAR = 3, GAP = 2;
function fit(cv) {
  const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * d), ht = Math.round(cv.clientHeight * d);
  if (cv.width !== w || cv.height !== ht) { cv.width = w; cv.height = ht; }
  return { c: cv.getContext("2d"), w, ht, d };
}
function peaks(data, n) {
  const out = new Float32Array(n), k = data.length / n;
  for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.floor(i * k), e = Math.floor((i + 1) * k); j < e; j++) m = Math.max(m, Math.abs(data[j])); out[i] = m; }
  return out;
}
const count = (cv) => Math.max(1, Math.floor(cv.clientWidth / (BAR + GAP)));
function bars(c, n, d, ht, color, at) {
  c.fillStyle = color; c.beginPath();
  for (let i = 0; i < n; i++) { const y = Math.max(1.5 * d, at(i) * ht * 0.48); c.roundRect(i * (BAR + GAP) * d, ht / 2 - y, BAR * d, y * 2, 1.5 * d); }
  c.fill();
}

/* ---------- several takes of one recording ----------
   They run on one clock, so changing the take only crossfades and never loses the place. */
function deck(box, names, cv, msg) {
  const d = { on: false, at: 0, buf: null, level: () => 0 }, btn = $(".play", box);
  let src = null, gain = null, t0 = 0, off = 0, dur = 1;
  const stop = () => { src?.forEach((s) => s.stop()); src = null; };
  d.pos = () => (d.on ? (ctx.currentTime - t0) % dur : off) / dur;
  d.ready = () => Promise.all(names.map(load)).then((b) => { d.buf ??= b; dur = Math.min(...b.map((x) => x.duration)); });
  function start() {
    stop();
    const c = audio();
    if (!gain) {
      const an = c.createAnalyser(); an.fftSize = 1024; an.connect(c.destination);
      d.level = ear(an);
      gain = names.map(() => { const g = c.createGain(); g.connect(an); return g; });
    }
    gain.forEach((g, i) => { g.gain.cancelScheduledValues(0); g.gain.value = i === d.at ? 0.85 : 0; });
    src = d.buf.map((b, i) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = dur; s.connect(gain[i]); s.start(0, off); return s; });
    t0 = c.currentTime - off;
  }
  d.play = async (on) => {
    if (on === d.on) return;
    if (on) {
      audio();
      try { await d.ready(); } catch { msg.textContent = "ما تحمّل التسجيل. تأكد من النت وجرّب مرة ثانية."; return; }
      if (d.on) return;
      hush(d); start(); d.on = true;
    } else { off = d.pos() * dur; d.on = false; stop(); }
    box.classList.toggle("on", on);
    btn.setAttribute("aria-label", on ? "أوقف" : "شغّل");
  };
  d.pick = (i) => { d.at = i; gain?.forEach((g, k) => g.gain.setTargetAtTime(k === i ? 0.85 : 0, ctx.currentTime, 0.02)); };
  const seek = (f) => { off = clamp(f, 0, 0.999) * dur; if (d.on) start(); };
  btn.onclick = () => d.play(!d.on);
  const to = (e) => { const r = cv.getBoundingClientRect(); seek((e.clientX - r.left) / r.width); };
  let drag = false;
  cv.addEventListener("pointerdown", (e) => { if (e.button || !d.buf) return; cv.setPointerCapture(e.pointerId); drag = true; to(e); });
  cv.addEventListener("pointermove", (e) => drag && to(e));
  ["pointerup", "pointercancel"].forEach((t) => cv.addEventListener(t, () => (drag = false)));
  cv.addEventListener("keydown", (e) => {
    const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (s) seek((d.pos() + s / dur + 1) % 1); else if (e.key === " ") d.play(!d.on); else return;
    e.preventDefault();
  });
  /* the wave: one take turns into the other */
  const mix = names.map(() => spring(0)); let pk = null, drawn = "", first = true;
  d.draw = (dt) => {
    mix.forEach((m, i) => { m.to = +(i === d.at); if (first) m.x = m.to; step(m, dt, 1.3); });
    first = false;
    const n = count(cv), p = d.pos(), key = [n, p.toFixed(4), ...mix.map((m) => m.x.toFixed(3)), !!d.buf].join();
    if (key === drawn) return;
    drawn = key;
    const { c, w, ht, d: px } = fit(cv);
    c.clearRect(0, 0, w, ht);
    if (!d.buf) return bars(c, n, px, ht, "rgba(143,158,168,.35)", () => 0);
    if (pk?.[0].length !== n) pk = d.buf.map((b) => peaks(b.getChannelData(0), n));
    const y = (i) => Math.max(0, pk.reduce((v, q, k) => v + q[i] * mix[k].x, 0));
    bars(c, n, px, ht, "rgba(143,158,168,.5)", y);
    c.save(); c.beginPath(); c.rect(0, 0, p * w, ht); c.clip(); bars(c, n, px, ht, "#F3F5F6", y); c.restore();
    c.fillStyle = "#fff"; c.fillRect(clamp(p * w - px, 0, w - 2 * px), 0, 2 * px, ht);
    cv.setAttribute("aria-valuenow", Math.round(p * 100));
  };
  return d;
}
/* one sound at a time */
const hush = (but) => { [ab, cp].forEach((d) => d !== but && d.play(false)); guard.stop(); };

/* ---------- before and after ---------- */
const ab = deck($("#ab"), ["before", "after"], $("#ab-wave"), $("#ab-msg"));
ab.used = false;
{
  const box = $("#ab"), play = ab.play;
  ab.play = (on) => { if (on) ab.used = true; return play(on); };
  $(".play", box).onclick = () => ab.play(!ab.on);

  /* the switch: the ink moves and leans to the pointer, as in the window */
  const seg = $("#ab-seg"), btns = $$("button", seg), ink = h("i", "ink"), X = spring(0), lean = spring(0);
  seg.append(ink);
  const pick = (v) => {
    ab.used = true; ab.pick(+(v === "after"));
    btns.forEach((b) => { const me = b.dataset.v === v; b.setAttribute("aria-checked", me); b.tabIndex = me ? 0 : -1; });
  };
  btns.forEach((b, i) => {
    b.onclick = () => pick(b.dataset.v);
    b.onkeydown = (e) => { if (/^Arrow/.test(e.key)) { e.preventDefault(); const o = btns[1 - i]; pick(o.dataset.v); o.focus(); } };
  });
  pick("before"); ab.used = false;
  seg._lit.each = (x, y, r, over) => {
    const lx = x - r.left;
    lean.to = over ? clamp((lx - X.x - seg.clientWidth / 4) * 0.05, -5, 5) : 0;
    ink.style.setProperty("--ix", (lx - X.x).toFixed(1) + "px"); ink.style.setProperty("--iy", (y - r.top - 5).toFixed(1) + "px");
    btns.forEach((b) => b.style.setProperty("--n", over ? clamp(1 - Math.abs(lx - b.offsetLeft - b.offsetWidth / 2) / b.offsetWidth, 0, 1).toFixed(2) : 0));
  };
  let placed = false;
  tick((dt) => {
    const b = btns[ab.at];
    X.to = b.offsetLeft; if (!placed || refit) { X.x = X.to; placed = true; }
    step(X, dt); step(lean, dt);
    ink.style.width = (b.offsetWidth + Math.abs(lean.x)).toFixed(1) + "px";
    ink.style.transform = `translateX(${(X.x + Math.min(0, lean.x)).toFixed(1)}px)`;
    ab.draw(dt);
  });
  ab.ready().catch(() => {});
  /* it loops, so it stops when its button is off the screen */
  new IntersectionObserver(([e]) => { if (!e.isIntersecting) { ab.play(false); if (ab.used) { pick("after"); } } }).observe(box);
}

/* ---------- Nabra beside the others ---------- */
const cp = deck($("#vs"), ["cmp-raw", "cmp-nabra", "cmp-rnnoise", "cmp-deepfilter"], $("#vs-wave"), $("#vs-msg"));
{
  const box = $("#vs"), rows = $$("[role=radio]", box);
  const pick = (i) => { cp.pick(i); rows.forEach((r, k) => { r.setAttribute("aria-checked", k === i); r.tabIndex = k === i ? 0 : -1; }); };
  rows.forEach((r, i) => {
    r.onclick = () => pick(i);
    r.onkeydown = (e) => {
      const s = { ArrowDown: 1, ArrowLeft: 1, ArrowUp: -1, ArrowRight: -1 }[e.key];
      if (s) { e.preventDefault(); const k = (i + s + rows.length) % rows.length; pick(k); rows[k].focus(); }
    };
  });
  pick(0);
  tick(cp.draw);
  near(box, () => cp.ready().catch(() => {}));
  new IntersectionObserver(([e]) => { if (!e.isIntersecting) cp.play(false); }).observe(box);
}

/* ---------- hearing guard ----------
   The app's own limiter (crates/dsp/src/guard.rs), step for step. It turns the sound down and never cuts its tops off,
   so the light wave has the shape of the dark one, which is the recording. */
function limit(x, rate, db) {
  const n = x.length, c = 10 ** (db / 20), look = Math.round(rate * 0.005), hold = Math.round(rate * 0.03), coef = (ms) => Math.exp(-1 / (ms * 0.001 * rate));
  const y = new Float32Array(n), need = new Float32Array(n + look), rel = new Float32Array(look + 1).fill(1), q = new Int32Array(n + look), slow = coef(700);
  let head = 0, tail = 0, down = 0, busy = 0, back = 0, sum = look + 1;
  for (let i = 0; i < n + look; i++) {
    const p = i < n ? Math.abs(x[i]) : 0;
    need[i] = p > c ? c / p : 1;
    while (tail > head && need[q[tail - 1]] >= need[i]) tail--;
    q[tail++] = i;
    while (q[head] + look + hold < i) head++;
    const m = need[q[head]];
    busy = +(m < 0.9) + (busy - +(m < 0.9)) * slow;
    if (i % 32 === 0) back = coef(100 * 200 ** busy);
    down *= back;
    if (down < 0.005) down = 0;
    let g = 10 ** (-down / 20);
    if (m < g) { g = m; down = -20 * Math.log10(m); }
    const k = i % (look + 1);
    sum += g - rel[k]; rel[k] = g;
    if (i >= look) y[i - look] = clamp(x[i - look] * Math.min(1, sum / (look + 1)), -c, c);
  }
  return y;
}
const guard = { hit: 0, stop() {} };
{
  const cv = $("#gd-wave"), say = $("#gd-say"), sw = $("#gd-on"), btns = $$("[data-clip]");
  const S = { clip: "explosion", on: true, ceil: -12, vol: 20 };
  let buf = null, out = null, pkIn = null, pkOut = null, play = null, dirty = true, wait = 0;
  const cap = spring(1);
  const top = () => (S.on ? 10 ** (S.ceil / 20) : 1);
  const loud = () => (S.vol / 100) ** 2;
  const max = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  function render() {
    if (!buf) return;
    const x = buf.getChannelData(0);
    out = S.on ? limit(x, buf.sampleRate, S.ceil) : x;
    pkOut = null; dirty = true;
    const cut = Math.round(20 * Math.log10(max(buf.getChannelData(0)) / Math.max(max(out), 1e-6)));
    say.textContent = !S.on ? "بدون حماية، يوصل أذنك كامل." : cut > 0 ? `نبرة نزّلت أعلى صوت ${cut} ديسيبل، وشكله ما تغيّر.` : "كله تحت السقف، ما احتاج تنزيل.";
  }
  const changed = () => { cap.to = top(); dirty = true; clearTimeout(wait); wait = setTimeout(() => { render(); if (play) sound(ctx.currentTime - play.t0); }, 60); };
  async function choose(n) {
    S.clip = n;
    btns.forEach((b) => b.setAttribute("aria-current", b.dataset.clip === n));
    let b;
    try { b = await load(n); } catch { say.textContent = "ما تحمّل التسجيل. تأكد من النت وجرّب مرة ثانية."; return false; }
    if (S.clip !== n) return false;
    if (buf !== b) { buf = b; out = pkIn = pkOut = null; render(); }
    return true;
  }
  /* plays what the limiter gave from second `at`; a new ceiling fades over to its own take */
  function sound(at) {
    const b = ctx.createBuffer(1, out.length, buf.sampleRate), s = ctx.createBufferSource(), f = ctx.createGain(), now = ctx.currentTime;
    b.copyToChannel(out, 0); s.buffer = b;
    f.gain.setValueAtTime(at ? 0 : 1, now); f.gain.linearRampToValueAtTime(1, now + 0.02);
    s.connect(f); f.connect(play.an);
    if (play.s) { play.s.onended = null; play.f.gain.setValueAtTime(1, now); play.f.gain.linearRampToValueAtTime(0, now + 0.02); play.s.stop(now + 0.03); }
    play.s = s; play.f = f;
    s.onended = () => { play = null; guard.hit = 0; dirty = true; };
    s.start(0, at);
  }
  guard.stop = () => { if (play) { play.s.onended = null; play.s.stop(); play = null; guard.hit = 0; dirty = true; } };
  btns.forEach((b) => (b.onclick = async () => {
    const c = audio();
    hush();
    if (!(await choose(b.dataset.clip))) return;
    guard.stop();
    const an = c.createAnalyser(), g = c.createGain();
    an.fftSize = 1024; g.gain.value = loud();
    an.connect(g); g.connect(c.destination);
    play = { g, an, t0: c.currentTime, hear: ear(an) };
    sound(0);
  }));
  sw.onclick = () => { S.on = !S.on; sw.setAttribute("aria-checked", S.on); ceil.el.classList.toggle("off", !S.on); ceil.el.inert = !S.on; changed(); };
  const ceil = makeSlider($("#gd-ceil"), { label: "سقف الصوت", min: -40, max: 0, rest: -12, step: 1, signed: true, unit: "ديسيبل", send: (v) => { S.ceil = v; changed(); } });
  makeSlider($("#gd-vol"), { label: "صوت السماعة", min: 0, max: 100, rest: 20, step: 1, unit: "بالمية", send: (v) => { S.vol = v; if (play) play.g.gain.value = loud(); } });
  cap.x = cap.to = top();
  tick((dt) => {
    if (play) guard.hit = play.hear();
    if (cap.x !== cap.to) { step(cap, dt); dirty = true; }
    if (!dirty && !play && !refit) return;
    dirty = false;
    const n = count(cv), { c, w, ht, d } = fit(cv), k = clamp(cap.x, 0, 1);
    c.clearRect(0, 0, w, ht);
    if (!buf) return;
    if (pkIn?.length !== n) { pkIn = peaks(buf.getChannelData(0), n); pkOut = null; }
    if (out && pkOut?.length !== n) pkOut = peaks(out, n);
    bars(c, n, d, ht, "rgba(98,119,133,.55)", (i) => pkIn[i]);
    if (pkOut) bars(c, n, d, ht, "#D6DADD", (i) => Math.min(pkOut[i], k));
    c.fillStyle = "rgba(255,255,255," + (S.on ? 0.75 : 0.15) + ")";
    for (const y of [-1, 1]) c.fillRect(0, ht / 2 + y * k * ht * 0.48 - d / 2, w, d);
    if (play) { c.fillStyle = "#fff"; c.fillRect(clamp((ctx.currentTime - play.t0) / buf.duration, 0, 1) * w - d, 0, 2 * d, ht); }
  });
  near(cv, () => choose("explosion"));
}

/* switches: the knob leans to the pointer */
$$(".switch").forEach((b) => {
  const knob = $(".sw", b), kx = spring(0);
  b._lit.each = (x, y, r, over, dt) => { kx.to = over ? clamp((x - (r.left + 45)) * 0.02, -2, 3) : 0; knob.style.setProperty("--kx", step(kx, dt).toFixed(2) + "px"); };
});

/* ---------- the live window ----------
   Wide screens get the real page of the app in a frame; phones keep the picture. */
{
  const box = $(".frame"), wide = matchMedia("(min-width: 1000px)");
  const open = () => near(box, () => {
    if (!wide.matches || $("iframe", box)) return;
    const f = h("iframe");
    f.title = "نافذة نبرة للتجربة"; f.src = "app/index.html?v=13";
    f.onload = () => {
      setTimeout(() => { box.classList.add("live"); setTimeout(() => $("img", box).setAttribute("aria-hidden", "true"), 900); }, 500);
      /* one lamp: the page keeps following the pointer while it is over the frame */
      f.contentWindow.addEventListener("pointermove", (e) => { const r = f.getBoundingClientRect(); aim(r.left + e.clientX, r.top + e.clientY); }, { passive: true });
    };
    box.append(f);
  });
  open(); wide.addEventListener("change", open);
}

/* ---------- headings: the weight follows the pointer down the list ---------- */
if (!still) $$(".lines article").forEach((a) => {
  const t = $("h3", a), w = spring(240);
  a.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") w.to = 420; });
  a.addEventListener("pointerleave", () => (w.to = 240));
  tick((dt) => { if (w.x !== w.to) t.style.setProperty("--wg", step(w, dt).toFixed(0)); });
});

/* ---------- the big word under the lamp ---------- */
{
  const svg = $(".hero-word svg"), [bx, by, bw, bh] = LOGO.word.box.split(" ").map(Number);
  $("defs", svg).insertAdjacentHTML("beforeend", `<radialGradient id="lamp" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="520"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#C6CDD2"/></radialGradient>`);
  $("path", svg).setAttribute("fill", "url(#lamp)");
  const g = $("#lamp");
  if (!still) tick(() => {
    if (scrollY > innerHeight) return;
    const r = svg.getBoundingClientRect(), k = bh / r.height;
    g.setAttribute("cx", bx + bw - (r.right - lamp.x.x) * k); g.setAttribute("cy", by + (lamp.y.x - r.top) * k); g.setAttribute("r", 200 + 420 * lamp.on.x);
  });
}

/* ---------- the field: noisy while you hear the noise, calm once Nabra is on ---------- */
const calm = spring(still ? 0.9 : 0.04), lvl = spring(0), dim = spring(1);
let quietAt = still ? 0 : performance.now() + 900, t = 0;
let sky = null;
const sheet = $("#sky");
function makeSky() {
  try { sky = new Field(sheet, 0.5); sky.v.Z = 1.35; sky.size(innerWidth, innerHeight); root.classList.remove("nogl"); }
  catch (e) { console.warn(e); sky = null; root.classList.add("nogl"); }
}
makeSky();
sheet.addEventListener("webglcontextlost", (e) => { e.preventDefault(); sky = null; root.classList.add("nogl"); });
sheet.addEventListener("webglcontextrestored", makeSky);
let frameNo = 0;
tick((dt) => {
  t += dt;
  const heard = ab.on ? ab.level() : cp.on ? cp.level() : 0, breath = 0.1 + 0.08 * Math.sin(t * 1.3);
  lvl.to = clamp(heard * 1.6, 0, 1) || (still ? 0 : breath);
  step(lvl, dt, lvl.to > lvl.x ? 0.4 : 1.2);
  voiceLevel = clamp(lvl.x, 0, 1);
  calm.to = guard.hit ? 0.92 - guard.hit * 0.8 : performance.now() < quietAt ? 0.04 : ab.used && ab.at === 0 ? 0.12 : 0.94;
  step(calm, dt, guard.hit ? 0.5 : 1.9);
  dim.to = 1 - 0.7 * clamp(scrollY / (innerHeight * 0.85), 0, 1);
  step(dim, dt);
  if (!sky) return;
  const v = sky.v;
  if (!still) v.T += dt * (0.55 + (1 - calm.x) * 1.1) * (1 + lvl.x * 0.5);
  v.C = clamp(calm.x, 0, 1); v.L = Math.max(lvl.x * 0.8, guard.hit); v.LI = 0.98 * dim.x + guard.hit * 0.25;
  v.MX = lamp.x.x / innerWidth; v.MY = 1 - lamp.y.x / innerHeight; v.H = lamp.hot.x;
  v.MZ = still ? 0 : clamp(lamp.on.x, 0, 1) * (0.45 + 0.55 * dim.x + 0.35 * lamp.hot.x);
  /* far down the page and untouched, every third picture is enough */
  if (frameNo++ % (scrollY > innerHeight && lamp.on.x < 0.01 && !guard.hit ? 3 : 1) === 0) sky.draw();
});

/* ---------- one clock; the field drops resolution before it drops frames ---------- */
let last = performance.now(), slow = 0;
requestAnimationFrame(function loop(now) {
  const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now;
  if (!document.hidden) {
    tickers.forEach((f) => f(dt));
    refit = false;
    slow = clamp(slow + (dt > 0.021 ? 1 : -0.5), 0, 60);
    if (slow >= 45 && sky && sky.res > 0.26) { slow = 0; sky.res *= 0.8; sky.size(innerWidth, innerHeight); }
  }
  requestAnimationFrame(loop);
});
addEventListener("resize", () => { refit = true; sky?.size(innerWidth, innerHeight); });
document.fonts.ready.then(() => (refit = true));
document.addEventListener("visibilitychange", () => { if (document.hidden) hush(); });
const scrolled = () => root.classList.toggle("scrolled", scrollY > innerHeight * 0.6);
addEventListener("scroll", scrolled, { passive: true }); scrolled();

/* ---------- the download goes straight to the newest installer ---------- */
fetch("https://api.github.com/repos/ldo2x/nabra/releases/latest").then((r) => (r.ok ? r.json() : null)).then((r) => {
  const a = r?.assets.find((x) => /^Nabra-Setup-.*\.exe$/.test(x.name));
  if (!a) return;
  $$("[data-get]").forEach((b) => (b.href = a.browser_download_url));
  $("[data-size]").textContent = Math.round(a.size / 1e6);
  $("[data-ver]").innerHTML = `النسخة <bdi dir="ltr"></bdi>`; $("[data-ver] bdi").textContent = r.tag_name.replace(/^v/, "");
}).catch(() => {});
