"use strict";
/* The identity page. Light, springs, sliders and logo are the app's own code (../app). */
const root = document.documentElement;
$$(".lit").forEach(light);
const seen = (el, fn, margin = "0px") => new IntersectionObserver((es) => es.forEach((e) => fn(e.isIntersecting)), { rootMargin: margin }).observe(el);
const slider = (id, d) => { let v = d.rest; const s = makeSlider($(id), { step: 1, ...d, rest: d.mark, send: (n) => { v = n; d.send?.(n); } }); s.sync(v); d.send?.(v); return s; };

/* ---------- the word becomes the logo ----------
   morph.js holds both outlines as matching points. The hole of the ة closes into the middle slit. */
const pill = ([cx, cy, hw], r, k) => {
  hw *= k; r *= k;
  return `M${cx - hw} ${cy - r}A${r} ${r} 0 0 0 ${cx - hw} ${cy + r}H${cx + hw}A${r} ${r} 0 0 0 ${cx + hw} ${cy - r}Z`;
};
const poly = (p) => { let d = "M"; for (let i = 0; i < p.length; i += 2) d += (i ? "L" : "") + p[i].toFixed(1) + " " + p[i + 1].toFixed(1); return d + "Z"; };
const [bx, by, bw, bh] = LOGO.word.box.split(" ").map(Number);
{
  const svg = $("#morph"), path = $("path", svg), fixed = MORPH.still.map(poly).join("");
  svg.setAttribute("viewBox", LOGO.word.box); svg.setAttribute("preserveAspectRatio", "xMaxYMid meet");
  svg.insertAdjacentHTML("afterbegin", `<defs><radialGradient id="lamp" gradientUnits="userSpaceOnUse" r="520"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#C6CDD2"/></radialGradient></defs>`);
  path.style.fill = "url(#lamp)";
  const m = spring(still ? 1 : 0), g = $("#lamp");
  let shown = -1, touched = still;
  const s = makeSlider($("#m-slide"), { label: "من الخط للشعار", min: 0, max: 100, step: 1, send: (n) => { touched = true; m.to = n / 100; } });
  s.sync(still ? 100 : 0);
  if (!still) document.fonts.ready.then(() => setTimeout(() => { if (!touched) { m.to = 1; } }, 1100));
  tick((dt) => {
    if (scrollY > innerHeight) return;
    const k = step(m, dt, touched ? 0.7 : 3.2);
    if (!touched) s.sync(Math.round(clamp(k, 0, 1) * 100));
    if (Math.abs(k - shown) > 0.0005) {
      shown = k;
      const open = clamp((k - 0.72) / 0.28, 0, 1);
      path.setAttribute("d", fixed + MORPH.pairs.map(([a, b]) => poly(a.map((v, i) => v + (b[i] - v) * k))).join("") + (open > 0.02 ? MORPH.slits.map((x) => pill(x, MORPH.r, open)).join("") : ""));
    }
    if (still) return;
    const r = svg.getBoundingClientRect(), z = Math.max(bw / r.width, bh / r.height);
    g.setAttribute("cx", bx + bw - (r.right - lamp.x.x) * z); g.setAttribute("cy", by + bh / 2 + (lamp.y.x - r.top - r.height / 2) * z); g.setAttribute("r", 200 + 420 * lamp.on.x);
  });
}

/* ---------- the right cut for the size ---------- */
const whole = (key) => { const L = LOGO[key]; return `<svg viewBox="${L.box}" role="img" aria-label="نبرة"><path fill="#D6DADD" fill-rule="evenodd" d="${L.d}${L.slits.map((x) => pill(x, L.w / 2, 1)).join("")}"/></svg>`; };
{
  const box = $("#fit"); let key = "";
  slider("#fit-w", { label: "العرض بالبكسل", min: 20, max: 360, rest: 260, send(w) {
    const k = w >= 120 ? "word" : w >= 48 ? "wordSmall" : "mark";
    box.style.width = w + "px";
    if (k === key) return;
    key = k; box.innerHTML = whole(k === "mark" ? "markSmall" : k);
    box.classList.toggle("tile", k === "mark");
    $$(".sizes div").forEach((d) => d.classList.toggle("now", d.dataset.k === k));
  } });
}

/* ---------- clear space: one mic wide ---------- */
{
  const u = 226, svg = $("#space");
  svg.setAttribute("viewBox", `${bx - u} ${by - u} ${bw + 2 * u} ${bh + 2 * u}`);
  const mic = (x, y) => `<rect class="unit" x="${x + 8}" y="${y + 8}" width="${u - 16}" height="${u - 16}" rx="${u / 2 - 8}"/>`;
  svg.innerHTML = `<rect class="zone" x="${bx - u}" y="${by - u}" width="${bw + 2 * u}" height="${bh + 2 * u}"/><rect class="keep" x="${bx}" y="${by}" width="${bw}" height="${bh}"/>`
    + mic(bx - u, by + bh / 2 - u / 2) + mic(bx + bw, by + bh / 2 - u / 2) + mic(bx + bw / 2 - u / 2, by - u) + mic(bx + bw / 2 - u / 2, by + bh)
    + `<path class="ink" d="${LOGO.word.d}${LOGO.word.slits.map((x) => pill(x, LOGO.word.w / 2, 1)).join("")}"/>`;
}

/* ---------- colours copy themselves ---------- */
$$("[data-hex]").forEach((b) => {
  const hex = b.dataset.hex, t = $("bdi", b); let back = 0;
  t.textContent = hex; t.dir = "ltr"; t.lang = "en";
  if (!b.textContent.trim().startsWith("#")) b.setAttribute("aria-label", `انسخ ${$("b", b).textContent} ${hex}`);
  else b.setAttribute("aria-label", "انسخ " + hex);
  b.addEventListener("click", async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(hex); } catch { ok = false; }
    t.dir = ok ? "rtl" : "ltr"; t.textContent = ok ? "انتسخ" : hex;
    $("#copied").textContent = ok ? "" : `المتصفح منع النسخ. اكتبه بيدك: ${hex}`;
    clearTimeout(back); back = setTimeout(() => { t.dir = "ltr"; t.textContent = hex; }, 1400);
  });
});

/* ---------- the typeface ---------- */
slider("#try-w", { label: "الوزن", min: 200, max: 900, step: 10, rest: 200, send: (n) => ($("#try").style.fontWeight = n) });

/* ---------- the field ---------- */
const calm = spring(still ? 0.94 : 0.1), dim = spring(1);
let clean = 90, onCloth = false, sky = null, t = 0, frameNo = 0;
slider("#cloth-c", { label: "عزل الضجة", min: 0, max: 100, rest: 90, send: (n) => (clean = n) });
seen($("#cloth"), (on) => (onCloth = on), "-30% 0px");
const sheet = $("#sky");
function makeSky() {
  try { sky = new Field(sheet, 0.5); sky.v.Z = 1.35; sky.size(innerWidth, innerHeight); root.classList.remove("nogl"); }
  catch (e) { console.warn(e); sky = null; root.classList.add("nogl"); }
}
makeSky();
sheet.addEventListener("webglcontextlost", (e) => { e.preventDefault(); sky = null; root.classList.add("nogl"); });
sheet.addEventListener("webglcontextrestored", makeSky);
tick((dt) => {
  t += dt;
  calm.to = onCloth ? clean / 100 : t < 1.1 && !still ? 0.1 : 0.94;
  step(calm, dt, onCloth ? 1.2 : 2.4);
  dim.to = onCloth ? 1 : 1 - 0.72 * clamp(scrollY / (innerHeight * 0.85), 0, 1);
  step(dim, dt, 1.4);
  if (!sky) return;
  const v = sky.v;
  if (!still) v.T += dt * (0.55 + (1 - calm.x) * 1.1);
  v.C = clamp(calm.x, 0, 1); v.L = still ? 0 : 0.1 + 0.08 * Math.sin(t * 1.3); v.LI = 0.98 * dim.x;
  v.MX = lamp.x.x / innerWidth; v.MY = 1 - lamp.y.x / innerHeight; v.H = lamp.hot.x;
  v.MZ = still ? 0 : clamp(lamp.on.x, 0, 1) * (0.45 + 0.55 * dim.x + 0.35 * lamp.hot.x);
  if (frameNo++ % (scrollY > innerHeight && lamp.on.x < 0.01 && !onCloth ? 3 : 1) === 0) sky.draw();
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
const scrolled = () => root.classList.toggle("scrolled", scrollY > innerHeight * 0.6);
addEventListener("scroll", scrolled, { passive: true }); scrolled();
