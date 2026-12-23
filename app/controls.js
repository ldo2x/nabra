"use strict";
/* The moving parts of the window, from docs/design/style-v4/app.js: one spring, one lamp,
   the logo whose slits are a meter, and the slider. No app state here. */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const h = (tag, cls, ...kids) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.append(...kids);
  return el;
};
const button = (cls, text) => { const b = h("button", "btn lit " + cls, h("span", "", text)); light(b); return b; };

/* ---------- one spring ---------- */
const K = 170, C = 24;                        /* settles in about 0.6 s */
const spring = (x = 0) => ({ x, v: 0, to: x });
function step(s, dt, slow = 1) {              /* slow stretches the same curve in time */
  if (still) { s.x = s.to; s.v = 0; return s.x; }
  if (s.x === s.to && s.v === 0) return s.x;
  dt /= slow;
  for (let n = Math.ceil(dt * 240), d = dt / n, i = 0; i < n; i++) { s.v += (K * (s.to - s.x) - C * s.v) * d; s.x += s.v * d; }
  if (Math.abs(s.to - s.x) < 1e-3 && Math.abs(s.v) < 1e-2) { s.x = s.to; s.v = 0; }
  return s.x;
}
{
  const s = spring(0), pts = [0]; s.to = 1;
  for (let i = 0; i < 38; i++) {
    for (let j = 0; j < 4; j++) { s.v += (K * (1 - s.x) - C * s.v) / 240; s.x += s.v / 240; }
    pts.push(+s.x.toFixed(4));
  }
  pts[pts.length - 1] = 1;
  if (CSS.supports("transition-timing-function", "linear(0, 1)")) document.documentElement.style.setProperty("--spring", `linear(${pts})`);
}
const tickers = new Set();
const tick = (f) => { tickers.add(f); return () => tickers.delete(f); };

/* ---------- the logo: the slits are the meter ---------- */
let voiceLevel = 0;                           /* 0 to 1, set by app.js */
let voiceParts = null;                        /* while the user listens: high, middle and low, 0 to 1 */
$$("[data-word]").forEach((el, i) => {
  const L = LOGO[el.dataset.word];
  const [x, y, w, ht] = L.box.split(" ").map(Number);
  const area = `x="${x - 9}" y="${y - 9}" width="${w + 18}" height="${ht + 18}"`;
  el.innerHTML = `<svg viewBox="${L.box}" preserveAspectRatio="xMaxYMid meet" role="img" aria-label="نبرة">
    <defs><mask id="slit${i}" maskUnits="userSpaceOnUse" ${area}><rect ${area} fill="#fff"/><g stroke="#000" stroke-width="${L.w}" stroke-linecap="round">${
      L.slits.map(([cx, cy, hw]) => `<line x1="${cx - hw}" x2="${cx + hw}" y1="${cy}" y2="${cy}"/>`).join("")}</g></mask></defs>
    <path fill="#D6DADD" mask="url(#slit${i})" d="${L.d}"/></svg>`;
  if (!("live" in el.dataset) || still) return;
  const lines = $$("line", el), s = L.slits.map(() => spring(1)), reach = [0.72, 1, 0.84];
  let t = 0;
  tick((dt) => {
    t += dt;
    lines.forEach((ln, j) => {
      const wob = 0.82 + 0.18 * Math.sin(t * (7 + j * 2.3) + j * 2);
      s[j].to = voiceParts ? 0.2 + 0.86 * voiceParts[j] : 0.42 + clamp(voiceLevel * reach[j] * wob, 0, 0.68);
      const [cx, , hw] = L.slits[j], len = (hw * step(s[j], dt)).toFixed(1);
      if (ln._len === len) return;
      ln._len = len;
      ln.setAttribute("x1", cx - len); ln.setAttribute("x2", cx + +len);
    });
  });
});

/* ---------- the light ----------
   One lamp for the window. The field and every control read the same position. */
const lamp = { x: spring(innerWidth / 2), y: spring(innerHeight * 0.3), on: spring(0), hot: spring(0), focus: null, raw: [0, 0] };
const surfaces = new Set();
const litEye = new IntersectionObserver((es) => es.forEach((e) => { if (e.target._lit) e.target._lit.seen = e.isIntersecting; }), { rootMargin: "80px" });
function light(el) {
  if (el._lit) return;
  const plate = h("i", "plate");
  plate.setAttribute("aria-hidden", "true");
  el.prepend(plate);
  surfaces.add((el._lit = { el, hot: spring(0), dx: spring(0), dy: spring(0), seen: false, far: true, r: null }));
  litEye.observe(el);
}
/* call before dropping a node from the page */
const unlight = (root) => [root, ...$$(".lit", root)].forEach((el) => { if (el._lit) { litEye.unobserve(el); surfaces.delete(el._lit); el._lit = null; } });

const aim = (x, y) => { if (lamp.on.x < 0.02) { lamp.x.x = x; lamp.y.x = y; } lamp.raw = [x, y]; lamp.x.to = x; lamp.y.to = y; lamp.on.to = 1; };
["pointermove", "pointerdown"].forEach((t) => addEventListener(t, (e) => { lamp.focus = null; aim(e.clientX, e.clientY); }, { passive: true }));
["pointerup", "pointercancel"].forEach((t) => addEventListener(t, (e) => { if (e.pointerType !== "mouse") lamp.on.to = 0; }, { passive: true }));
document.documentElement.addEventListener("pointerleave", () => (lamp.on.to = 0));
/* keyboard: the lamp walks to the focused control */
addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible")) lamp.focus = e.target; });
addEventListener("focusout", () => { if (lamp.focus) { lamp.focus = null; lamp.on.to = 0; } });

let shownLight = "";
tick((dt) => {
  if (lamp.focus) {
    const r = lamp.focus.getBoundingClientRect(), p = lamp.focus._at ? lamp.focus._at() : 0.5;
    aim(r.right - r.width * p, r.top + r.height / 2);
  }
  /* the lamp trails by a hair: the same spring, run faster */
  const x = step(lamp.x, dt, 0.45), y = step(lamp.y, dt, 0.45), on = step(lamp.on, dt).toFixed(3);
  if (on !== shownLight) document.documentElement.style.setProperty("--light", (shownLight = on));
  const live = [...surfaces].filter((s) => s.seen);
  live.forEach((s) => (s.r = s.el.getBoundingClientRect()));     /* all reads first, then writes */
  const [px, py] = lamp.raw;
  let hottest = 0;
  live.forEach((s) => {
    const r = s.r, st = s.el.style;
    if (!r.width) return;
    const ddx = Math.max(r.left - x, 0, x - r.right), ddy = Math.max(r.top - y, 0, y - r.bottom);
    const over = lamp.on.to > 0 && px >= r.left && px <= r.right && py >= r.top && py <= r.bottom && !s.el.disabled;
    s.hot.to = over ? 1 : 0;
    const far = Math.hypot(ddx, ddy) > 460;
    if (far && s.far && s.hot.x === 0) return;
    s.far = far;
    const hot = step(s.hot, dt, 0.6), small = r.height < 90 && r.width < 460;
    if (small) hottest = Math.max(hottest, hot);
    const put = (k, v) => { if (s[k] !== v) st.setProperty(k, (s[k] = v)); };
    if (still) { put("--lx", over ? "50%" : "-999px"); put("--ly", "50%"); put("--hot", hot); return; }
    s.dx.to = over && small ? (clamp((x - r.left) / r.width, 0, 1) - 0.5) * 4 : 0;
    s.dy.to = over && small ? (clamp((y - r.top) / r.height, 0, 1) - 0.5) * 3 : 0;
    put("--lx", (x - r.left).toFixed(1) + "px"); put("--ly", (y - r.top).toFixed(1) + "px");
    put("--hot", hot.toFixed(3));
    put("--dx", step(s.dx, dt).toFixed(2) + "px"); put("--dy", step(s.dy, dt).toFixed(2) + "px");
    if (s.each) s.each(x, y, r, over, dt);
  });
  lamp.hot.to = hottest; step(lamp.hot, dt);
});

/* ---------- sliders. RTL: the value grows leftwards. ----------
   d: { label, min, max, rest, step, mul, signed, unit, send(v) }. `mul` turns the stored value into
   the number on screen. Frames call sync(); a value the hand just set is held for a moment. */
const latin = (s) => s.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[٫,،]/g, ".").replace(/[−–]/g, "-").replace(/[٪%+\s]/g, "");
let refit = true;                             /* a new window size: place everything again */
function makeSlider(el, d) {
  const mul = d.mul || 1, span = d.max - d.min, digits = d.step * mul < 1 ? 1 : 0;
  const slab = h("div", "slab lit"), track = h("div", "track"), name = h("span", "name", d.label), num = h("button", "val");
  const lip = h("div", "lip"), fill = h("div", "fill");
  slab.append(fill, lip);
  if (d.rest > d.min && d.rest < d.max) {
    const mark = h("div", "rest");
    mark.style.right = ((d.rest - d.min) / span) * 100 + "%";
    slab.append(mark);
  }
  slab.append(track, name, num);
  el.replaceChildren(slab);
  Object.entries({ role: "slider", tabindex: 0, "aria-label": d.label, "aria-valuemin": d.min * mul, "aria-valuemax": d.max * mul }).forEach(([k, v]) => track.setAttribute(k, v));
  name.setAttribute("aria-hidden", "true"); name.dir = "auto";
  num.setAttribute("aria-label", "اكتب " + d.label);
  light(slab);
  let box = num, v = d.rest ?? d.min, drag = false, held = 0, shown = "", fresh = true;
  const pos = () => ((v - d.min) / span) * 100;
  const p = spring(pos()), mx = spring(0), grip = spring(0), dn = spring(0), dv = spring(0);
  const words = (x) => {
    const n = +(x * mul).toFixed(digits), abs = Math.abs(n).toFixed(digits && n % 1 ? 1 : 0);
    return (n < 0 ? "−" : n > 0 && d.signed ? "+" : "") + abs;
  };
  const show = (n) => {
    v = clamp(n, d.min, d.max);
    p.to = pos();
    const t = words(v);
    if (t === shown) return;
    shown = t; fresh = true;
    num.textContent = t;
    track.setAttribute("aria-valuenow", +(v * mul).toFixed(digits));
    track.setAttribute("aria-valuetext", t + " " + (d.unit || ""));
  };
  const user = (n) => {
    n = clamp(+(Math.round(n / d.step) * d.step).toFixed(4), d.min, d.max);
    held = performance.now() + 700;
    show(n);
    d.send(n);
  };
  show(v); p.x = p.to;
  track._at = () => p.x / 100;
  slab._lit.each = (x, y, r, over) => {
    const off = x - (r.right - (p.x / 100) * r.width);
    mx.to = over && !drag && Math.abs(off) < 60 ? clamp(off * 0.2, -6, 6) : 0;   /* the lip leans to the pointer */
    grip.to = drag ? 1 : over ? clamp(1 - Math.abs(off) / 90, 0, 0.7) : 0;
  };
  const stop = tick((dt) => {
    if (!fresh && !refit && [p, mx, grip, dn, dv].every((s) => s.x === s.to)) return;
    const w = slab.clientWidth;
    if (!w) return;                           /* in a closed pane */
    fresh = false;
    step(p, dt, drag ? 0.3 : 1);
    /* near the words the lip shortens and the words step up, so it never crosses a letter */
    const at = (clamp(p.x, 0, 100) / 100) * w, end = w - box.offsetWidth - 14;
    dn.to = at > 12 && at < name.offsetWidth + 30 ? 1 : 0; dv.to = at > end && at < w - 12 ? 1 : 0;
    const st = slab.style;
    st.setProperty("--dn", step(dn, dt).toFixed(3)); st.setProperty("--dv", step(dv, dt).toFixed(3));
    step(mx, dt); step(grip, dt, 0.7);
    st.setProperty("--p", clamp(p.x, 0, 100).toFixed(2) + "%");
    st.setProperty("--mx", mx.x.toFixed(2) + "px"); st.setProperty("--grip", clamp(grip.x, 0, 1).toFixed(3));
  });
  const from = (e) => { const r = track.getBoundingClientRect(); user(d.min + clamp((r.right - e.clientX) / r.width, 0, 1) * span); };
  track.addEventListener("pointerdown", (e) => { if (e.button) return; try { track.setPointerCapture(e.pointerId); } catch {} drag = true; from(e); });
  track.addEventListener("pointermove", (e) => drag && from(e));
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => track.addEventListener(t, () => (drag = false)));
  if (d.rest !== undefined) track.addEventListener("dblclick", () => user(d.rest));
  track.addEventListener("keydown", (e) => {
    const s = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (s) user(v + s * d.step * (e.shiftKey ? 10 : 1)); else if (e.key === "Home") user(d.min); else if (e.key === "End") user(d.max); else return;
    e.preventDefault();
  });
  /* a press on the number types; a drag that starts there moves the slider */
  let press = null, dragged = false;
  num.addEventListener("pointerdown", (e) => { press = e.button ? null : e.clientX; dragged = false; });
  num.addEventListener("pointermove", (e) => {
    if (press === null || !(e.buttons & 1) || Math.abs(e.clientX - press) < 4) return;
    press = null; dragged = drag = true;
    try { track.setPointerCapture(e.pointerId); } catch {}
    from(e);
  });
  num.addEventListener("click", (e) => {
    press = null;
    if (dragged && e.detail) { dragged = false; return; }
    const inp = h("input", "val");
    inp.inputMode = "decimal"; inp.maxLength = 6; inp.value = words(v).replace("−", "-"); inp.setAttribute("aria-label", d.label);
    num.replaceWith(inp); box = inp; inp.focus(); inp.select();
    let done = false;
    const close = (save, back) => {
      if (done) return;
      done = true;
      const t = latin(inp.value);
      inp.replaceWith(num); box = num;
      if (save && t && isFinite(+t) && t !== words(v).replace("−", "-").replace("+", "")) user(+t / mul);
      if (back) num.focus();
    };
    inp.addEventListener("blur", () => close(true));
    inp.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); close(true, true); }
      if (e.key === "Escape") close(false, true);
    });
  });
  return {
    el, slab,
    get busy() { return drag; },
    sync(n) { if (typeof n === "number" && !drag && box === num && performance.now() > held) show(n); },
    drop() { stop(); unlight(el); },
  };
}
