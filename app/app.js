"use strict";
/* The Nabra window. All state lives in the app (Rust): it calls window.nabra.frame about ten
   times a second, and this page answers with commands (window.ipc.postMessage). */
const send = (cmd, arg) => window.ipc.postMessage(JSON.stringify(arg === undefined ? { cmd } : { cmd, arg }));
const label = (id, t) => setText($(id + " span"), t);
let snap = null, lastSent = null;

/* at most one message per setting per drawn frame, however fast the hand moves */
const waiting = new Map();
let flush = 0;
function queue(id, cmd, arg) {
  waiting.set(id, [cmd, arg]);
  if (!flush) flush = requestAnimationFrame(() => {
    flush = 0;
    waiting.forEach((m) => send(...m));
    waiting.clear();
  });
}

/* ---------- the sliders ---------- */
const DEFS = {
  nr: { label: "العزل", key: "strength", min: 0, max: 100, rest: 70, step: 1, unit: "بالمية" },
  in: { label: "مستوى المايك", key: "input_trim_db", min: -24, max: 24, rest: 0, step: 1, signed: true, unit: "ديسيبل" },
  level: { label: "تقريب الصوت", key: "level_amount", min: 0, max: 100, rest: 0, step: 1, unit: "بالمية" },
  out: { label: "علو صوتك", key: "output_gain_db", min: -12, max: 12, rest: 0, step: 1, signed: true, unit: "ديسيبل" },
  low: { label: "الثقل", key: "tone_low_db", min: -6, max: 6, rest: 0, step: 0.5, signed: true, unit: "ديسيبل" },
  mid: { label: "الدفا", key: "tone_mid_db", min: -4, max: 4, rest: 0, step: 0.5, signed: true, unit: "ديسيبل" },
  high: { label: "الوضوح", key: "tone_high_db", min: -6, max: 6, rest: 0, step: 0.5, signed: true, unit: "ديسيبل" },
  deess: { label: "تخفيف السين", key: "tone_deess", min: 0, max: 2, rest: 1, step: 0.05, mul: 100, unit: "بالمية" },
  comp: { label: "ثبات الصوت", key: "tone_comp", min: 0, max: 2, rest: 1, step: 0.05, mul: 100, unit: "بالمية" },
  ceil: { label: "سقف الصوت", key: "guard_ceiling_db", min: -40, max: 0, rest: -12, step: 1, signed: true, unit: "ديسيبل" },
  sharp: { label: "تهذيب الحدة", key: "guard_sharp", min: 0, max: 100, rest: 30, step: 1, unit: "بالمية" },
};
const sliders = {};
$$(".slider[data-k]").forEach((el) => {
  const d = DEFS[el.dataset.k];
  sliders[el.dataset.k] = makeSlider(el, { ...d, send: (v) => { showOff(el.dataset.k); queue(d.key, "Set", { key: d.key, value: v }); } });
});
$$(".lit").forEach(light);

/* ---------- presets: one strip, the ink moves to the chosen one ---------- */
const presets = (() => {
  const box = $("#presets"), seg = box.parentElement, ink = h("i", "ink");
  const X = spring(0), Y = spring(0), W = spring(0), O = spring(0), lean = spring(0);
  let btns = [], sig = "", cur = "", held = 0, fresh = true;
  const place = () => {
    const b = btns.find((b) => b.dataset.id === cur);
    O.to = b ? 1 : 0;
    if (b) {
      X.to = b.offsetLeft; Y.to = b.offsetTop; W.to = b.offsetWidth;
      if (fresh) { X.x = X.to; Y.x = Y.to; W.x = W.to; fresh = !W.to; }
    }
    btns.forEach((x, i) => { x.setAttribute("aria-checked", x === b); x.tabIndex = x === b || (!b && !i) ? 0 : -1; });
  };
  const pick = (id) => { cur = id; held = performance.now() + 700; place(); send("Preset", { id }); };
  seg._lit.each = (x, y, r, over) => {
    const lx = x - r.left - 5, ly = y - r.top - 5 + box.scrollTop;
    lean.to = over ? clamp((lx - X.x - W.x / 2) * 0.05, -5, 5) : 0;        /* the ink stretches towards the pointer */
    ink.style.setProperty("--ix", (lx - X.x).toFixed(1) + "px"); ink.style.setProperty("--iy", (ly - Y.x).toFixed(1) + "px");
  };
  tick((dt) => {
    if (refit) { fresh = true; place(); }
    else if (!fresh && [X, Y, W, O, lean].every((s) => s.x === s.to)) return;
    [X, Y, W, O, lean].forEach((s) => step(s, dt));
    ink.style.width = Math.max(0, W.x + Math.abs(lean.x)).toFixed(2) + "px";
    ink.style.transform = `translate(${(X.x + Math.min(0, lean.x)).toFixed(2)}px,${Y.x.toFixed(2)}px)`;
    ink.style.opacity = clamp(O.x, 0, 1).toFixed(3);
  });
  box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) pick(b.dataset.id); });
  box.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[e.key], i = btns.indexOf(e.target);
    if (!d || i < 0) return;
    e.preventDefault();
    const nx = btns[(i + d + btns.length) % btns.length];
    pick(nx.dataset.id); nx.focus();
  });
  return (s) => {
    const next = JSON.stringify(s.presets.map((p) => [p.id, p.name_ar]));
    const same = next === sig;
    if (!same) {
      sig = next;
      btns = s.presets.map((p) => {
        const b = h("button", "", p.name_ar);
        b.dataset.id = p.id; b.setAttribute("role", "radio");
        return b;
      });
      box.replaceChildren(ink, ...btns);
      fresh = true;
    }
    if (performance.now() > held && cur !== s.preset_id) cur = s.preset_id; else if (same) return;
    place();
  };
})();

/* ---------- the same choice in the settings, with a line about each ---------- */
const SHAPES = {
  natural: "صوتك زي ما هو، بس بدون ضجة",
  podcast: "دافي ومريح، للسوالف كل يوم",
  deep: "عميق وممتلي، زي المذيعين",
  soft: "مخملي، بدون أي حدة",
  crisp: "فاتح وكل حرف واضح، للألعاب",
};
const shapes = (() => {
  const box = $("#shapes");
  let sig = "", btns = [];
  box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) send("Preset", { id: b.dataset.id }); });
  box.addEventListener("keydown", (e) => {
    const d = { ArrowDown: 1, ArrowLeft: 1, ArrowUp: -1, ArrowRight: -1 }[e.key], i = btns.indexOf(e.target.closest("button"));
    if (!d || i < 0) return;
    e.preventDefault();
    const nx = btns[(i + d + btns.length) % btns.length];
    send("Preset", { id: nx.dataset.id }); nx.focus();
  });
  return (s) => {
    const next = JSON.stringify(s.presets.map((p) => [p.id, p.name_ar]));
    if (next !== sig) {
      sig = next;
      btns = s.presets.map((p) => {
        const b = h("button", "shape lit");
        b.dataset.id = p.id; b.setAttribute("role", "radio");
        b.append(h("b", "", p.name_ar), h("small", "", SHAPES[p.id] || "قالب أنت حفظته"));
        light(b);
        return b;
      });
      box.replaceChildren(...btns);
    }
    const none = !btns.some((b) => b.dataset.id === s.preset_id);
    btns.forEach((b, i) => { const on = b.dataset.id === s.preset_id; b.setAttribute("aria-checked", on); b.tabIndex = on || (none && !i) ? 0 : -1; });
  };
})();

/* ---------- two pages: the mic, and listening ---------- */
let page = "mic";
function openPage(id) {
  page = id;
  $("#win").dataset.page = id;
  $$("[data-on]").forEach((el) => (el.hidden = el.dataset.on !== id));
  $$("#tabs button").forEach((b) => { const on = b.dataset.page === id; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
  refit = true;
  if (snap) renderTop(snap, lastSent);
}
$$("#tabs button").forEach((b) => (b.onclick = () => openPage(b.dataset.page)));
$("#tabs").addEventListener("keydown", (e) => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  e.preventDefault();
  openPage(page === "mic" ? "ear" : "mic");
  $("#tab-" + page).focus();
});

/* ---------- status ---------- */
const STATES = {
  running: ["شغّالة على", "ok"],
  muted: ["المايك مكتوم", "mute"],
  bypassed: ["بدون معالجة", "warn"],
  no_cable: ["ما فيه كيبل وهمي", "mute"],
  no_mic: ["ما فيه مايك متصل", "mute"],
  silent_mic: ["المايك ما يرسل صوت", "warn"],
  fallback: ["شغّالة على مايك بديل", "warn"],
};
function renderTop(s, f) {
  let [text, dot] = STATES[s.state] || ["…", ""], name = s.mic && s.state !== "no_mic" ? s.mic.name : "";
  if (s.state === "running" && !s.mic) text = "شغّالة";
  if (page === "ear") {
    const g = s.guard;
    [text, dot] = g.problem ? ["حماية السمع وقفت", "warn"] : g.active ? ["حماية السمع شغّالة", "ok"] : ["حماية السمع مطفية", ""];
    name = "";
  }
  setText($("#state"), text);
  setText($("#micname"), name);
  $("#dot").className = "dot " + dot;
  $("#win").dataset.state = s.state;
  const u = f.update, upd = $("#upd");
  upd.hidden = !u;
  if (u) { label("#upd", u.busy ? "جاري التحديث…" : "تحديث جاهز: " + u.version); upd.disabled = !!u.busy; }
  const muted = !!s.settings.muted;
  label("#mute", muted ? "فك الكتم" : "كتم");
  $("#mute").setAttribute("aria-pressed", muted);
  setText($("#hk-m"), s.settings.hotkey_mute || "");
  const hear = $("#hear"), live = !!s.listening;
  hear.disabled = !s.can_listen;
  hear.setAttribute("aria-pressed", live);
  label("#hear", live ? "وقّف السماع" : "اسمع نبرتك");
  setText($("#hear-help"), !live ? "تسمع صوتك مباشرة بعد التعديلات. ممكن يتأخر شوي، عادي." : muted ? "المايك مكتوم. فك الكتم عشان تسمع نفسك." : "الموج صوتك، والحبيبات ضجة. وقّفها قبل التسجيل.");
  renderDoing(s, live && !muted);
  $("#shared").hidden = !s.cable_shared;
}

/* ---------- what the sliders are doing now, while the user hears themself ---------- */
/* A slider can be right and change nothing: a quiet room has no noise to take, and a near
   voice needs no lift. This says which, once a second so it can be read. */
const doing = { cut: 0, floor: 0, gain: 0, at: 0, on: false };
function renderDoing(s, on) {
  const el = $("#hear-now"), now = performance.now(), st = s.settings;
  el.hidden = !on;
  if (!on) { doing.on = false; return; }
  if (!doing.on) Object.assign(doing, { on: true, cut: 0, floor: 0, gain: 0, at: now });
  /* the cut shows in the pauses, the lift shows in the words: keep the peaks, let go slowly */
  doing.cut = Math.max(s.denoise_reduction_db || 0, doing.cut - 0.4);
  doing.floor = Math.min(s.input_peak_db, doing.floor + 0.4);
  doing.gain = Math.max(s.level_gain_db || 0, doing.gain - 0.3);
  if (now - doing.at < 1000 && el.textContent) return;
  doing.at = now;
  const n = (v) => "\u2066" + Math.round(v) + "\u2069";
  if (st.bypass) return setText(el, "المعالجة موقفة، تسمع المايك زي ما هو.");
  const cut = !st.strength ? "العزل مطفي" : doing.floor < -62 ? "غرفتك هادية، ما فيه ضجة تنشال" : "العزل شايل " + n(doing.cut) + " ديسيبل من الضجة";
  const near = !st.level_amount ? "التقريب مطفي" : doing.gain < 1.5 ? "صوتك قريب، ما يحتاج تقريب" : "التقريب رافع صوتك " + n(doing.gain) + " ديسيبل";
  setText(el, cut + ".\n" + near + ".");
}

/* ---------- the suggestion card ---------- */
const SUGGEST = {
  default_mic: "تبغى «نبرة» يصير المايك الأساسي في جهازك؟",
  guard_resume: "حماية السمع كانت شغّالة. تبغى أشغّلها؟ صوت الجهاز بيمر من نبرة.",
  wrong_output: "صوت جهازك رايح لجهاز نبرة الداخلي «لا تختاره»، وهذا يقطّع الصوت. اختر سماعتك من إعدادات الصوت.",
  wrong_app: (s) => appName(s.wrong_app || "") + " يطلّع صوته على جهاز نبرة الداخلي «لا تختاره»، وهذا يقطّع الصوت. افتح إعداداته واختر سماعتك.",
};
const YES = { wrong_output: "افتح إعدادات الصوت" };
const appName = (key) => ({ "discord.exe": "الدسكورد" })[key] || "\u2068" + key.replace(/\.exe$/i, "") + "\u2069";
const ask = { which: null, answered: null, at: 0 };
function renderAsk(s) {
  const which = SUGGEST[s.suggest] ? s.suggest : null;
  /* an answered card stays away, unless Windows refused and the app still asks */
  if (which !== ask.answered || performance.now() - ask.at > 4000) ask.answered = null;
  ask.which = ask.answered ? null : which;
  if (ask.which) {
    const t = SUGGEST[ask.which];
    setText($("#ask-t"), typeof t === "string" ? t : t(s));
    label("#ask-yes", YES[ask.which] || "نعم");
    $("#ask-yes").hidden = ask.which === "wrong_app"; /* only the app itself can change it */
  }
  $("#ask").classList.toggle("below", !ask.which);
  $("#ask").inert = !ask.which;
}
const answer = (yes) => {
  if (!ask.which) return;
  send("Suggest", { which: ask.which, yes });
  ask.answered = ask.which; ask.at = performance.now();
  if (snap) renderAsk(snap);
};
$("#ask-yes").onclick = () => answer(true);
$("#ask-no").onclick = () => answer(false);

/* ---------- lists of devices ---------- */
function fillSelect(sel, auto, items, id) {
  if (document.activeElement === sel && sel._open) return;
  const gone = id && !items.some((o) => o.id === id);
  const sig = JSON.stringify([items.map((o) => [o.id, o.name]), gone && id]);
  if (sig !== sel._sig) {
    sel._sig = sig;
    const opt = (v, t) => { const o = h("option", "", t); o.value = v; return o; };
    sel.replaceChildren(opt("", auto), ...items.map((o) => opt(o.id, o.name)), ...(gone ? [opt(id, "جهاز غير موصول")] : []));
  }
  if (sel.value !== (id || "")) sel.value = id || "";
}
for (const [id, cmd] of [["#micsel", "PickMic"], ["#gout", "PickGuardOut"]]) {
  const sel = $(id);
  sel.addEventListener("pointerdown", () => (sel._open = true));
  sel.addEventListener("keydown", () => (sel._open = true));
  sel.addEventListener("blur", () => (sel._open = false));
  sel.addEventListener("change", () => { send(cmd, { id: sel.value || null }); setTimeout(() => (sel._open = false), 700); });
}

/* ---------- settings ---------- */
const HOTKEYS = [["#hk-mute", "mute", "hotkey_mute", "الكتم"], ["#hk-bypass", "bypass", "hotkey_bypass", "التجاوز"]];
const check = (id, on) => $(id).setAttribute("aria-checked", !!on);
function renderSettings(s, f) {
  fillSelect($("#micsel"), "تلقائي (مايك ويندوز)", s.mics, s.settings.mic_id);
  for (const [id, , key, word] of HOTKEYS) {
    if (document.activeElement !== $(id)) $(id).value = s.settings[key];
    setText($(id + "-err"), s.hotkey_failures.some((x) => x.includes(word)) ? "هذا الاختصار مشغول في برنامج ثاني" : "");
  }
  check("#autostart", s.settings.autostart);
  check("#defmic", s.default_mic);
  label("#rename", s.name_reverted ? "اسم المايك رجع، اضغط لإعادته" : "سمِّ المايك نبرة");
  $("#rename").hidden = !!s.mic_named;
  $("#rename").classList.toggle("bright", !!s.name_reverted);
  setText($("#lat"), s.latency_ms > 0 ? `التأخير ${Math.round(s.latency_ms)} ملّي ثانية` : "التأخير غير معروف الحين");
  setText($("#ver"), "الإصدار " + f.version);
}
/* A shortcut is pressed, not typed. It is read from the key's place on the keyboard, so it is
   the same with the keyboard set to Arabic, where typing M gives another letter. */
const MODS = /^(Control|Alt|Shift|Meta|OS)/;
function comboOf(e) {
  const mods = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift"].filter(Boolean);
  if (!e.code || MODS.test(e.code)) return { text: mods.concat("…").join("+") };
  const key = e.code.replace(/^(Key|Digit)/, "");
  return { text: mods.concat(key).join("+"), ok: /^F\d+$/.test(key) || e.ctrlKey || e.altKey };
}
for (const [id, which] of HOTKEYS) {
  const inp = $(id), back = () => { if (snap) inp.value = snap.settings["hotkey_" + which]; };
  let done = false;
  inp.readOnly = true;
  inp.onfocus = () => { done = false; inp.value = "اضغط الأزرار"; };
  inp.onblur = () => { if (!done) back(); };
  inp.onkeydown = (e) => {
    if (e.key === "Tab" && !e.ctrlKey && !e.altKey) return;
    e.stopPropagation();
    e.preventDefault();
    if (e.repeat) return;
    if (e.key === "Escape") { inp.blur(); return; }
    const c = comboOf(e);
    inp.value = c.text;
    if (c.ok) { done = true; send("Hotkey", { which, combo: c.text }); inp.blur(); }
    else if (!c.text.endsWith("…")) inp.value = "ابدأ بـ Ctrl أو Alt";
  };
  inp.onkeyup = (e) => { if (!done && MODS.test(e.code)) inp.value = "اضغط الأزرار"; };
}

/* ---------- hearing guard ---------- */
const GUARD_PROBLEMS = {
  no_device: "ما فيه جهاز السماعة. جهّزه من الزر تحت.",
  output_gone: "السماعة اللي تشغّل عليها انقطعت. رجّعت صوت ويندوز لوضعه، وأسألك إذا رجعت.",
  switch_failed: "ويندوز ما قبل يغيّر جهاز الصوت. جرّب مرة ثانية.",
  start_failed: "ما قدرت أفتح الصوت على هذي السماعة. جرّب سماعة ثانية من القائمة.",
  user_moved: "غيّرت جهاز الصوت، فوقّفت الحماية.",
};
function renderGuard(s, f) {
  const g = s.guard, st = $("#guard-stat");
  check("#guard", g.on);
  let msg = "مطفية. صوت التطبيقات يطلع بدون سقف.";
  if (g.problem) msg = GUARD_PROBLEMS[g.problem] || "الحماية وقفت. جرّب تشغّلها مرة ثانية.";
  else if (g.on && g.active) msg = "شغّالة. تنزّل العالي بس، والباقي زي ما هو." + (g.latency_ms > 0 ? ` التأخير ${Math.round(g.latency_ms)} ملّي ثانية.` : "");
  else if (g.on) msg = "أجهّز الحماية…";
  setText(st, msg);
  st.classList.toggle("warn", !!g.problem);
  $("#guard-body").classList.toggle("dim", !g.on);
  $("#guard-body").hidden = $("#guard-tests").hidden = !g.device;
  $$("[data-test]").forEach((b) => (b.disabled = !g.active));
  fillSelect($("#gout"), "تلقائي (السماعة قبل التشغيل)", g.outputs, g.out_id);
  $("#guard-box").hidden = g.device;
  renderSetup("guard", f.guard_setup, "جهّز السماعة");
  $("#guard-rename").hidden = !(g.device && !g.named);
  $("#guard-rename").disabled = !!f.guard_renaming;
}

/* ---------- one-click install of a virtual device ---------- */
const SETUP = {
  downloading: (p) => `أحمّل الكيبل… ${Math.round(p)}٪`,
  extracting: () => "أفك الضغط…",
  verifying: () => "أتأكد من توقيع الملف…",
  installing: () => "أثبّت الجهاز. وافق على رسالة ويندوز، وإذا طلع مثبّت اضغط تثبيت…",
  checking: () => "أنتظر ظهور الكيبل…",
  restart: () => "لازم تعيد تشغيل الجهاز عشان يكتمل التثبيت.",
};
function renderSetup(id, s, start) {
  s = s || { phase: "idle", pct: 0 };
  const known = SETUP[s.phase], busy = !!known && s.phase !== "restart", failed = s.phase === "failed";
  const msg = failed ? s.error : known ? known(s.pct || 0) : "";
  const st = $(`#${id}-status`), prog = $(`#${id}-prog`);
  st.hidden = !msg;
  st.classList.toggle("warn", failed);
  setText(st, msg || "");
  prog.hidden = !busy;
  prog.classList.toggle("wait", s.phase !== "downloading");
  prog.firstElementChild.style.width = s.phase === "downloading" ? s.pct + "%" : "";
  $(`#${id}-setup`).hidden = busy || s.phase === "restart";
  label(`#${id}-setup`, failed ? "جرّب مرة ثانية" : start);
  $(`#${id}-restart`).hidden = s.phase !== "restart";
}

/* ---------- per-app volumes ---------- */
const appRows = new Map();
function renderApps(s) {
  const box = $("#apps"), apps = s.apps, keys = apps.map((a) => a.key);
  appRows.forEach((r, k) => { if (!keys.includes(k)) { r.slider.drop(); unlight(r.el); r.el.remove(); appRows.delete(k); } });
  for (const a of apps) {
    let r = appRows.get(a.key);
    if (!r) {
      const el = h("div", "app"), sl = h("div", "slider"), lock = button("small", "ثبّت"), drop = button("small", "احذف");
      const name = a.key === "@system" ? "أصوات ويندوز" : a.key.replace(/\.exe$/i, "");
      el.dataset.app = a.key;
      el.append(sl, lock, drop);
      lock.setAttribute("aria-label", "ثبّت مستوى " + name); drop.setAttribute("aria-label", "احذف " + name);
      const slider = makeSlider(sl, { label: name, min: 0, max: 100, step: 1, unit: "بالمية", send: (v) => queue("app:" + a.key, "AppVolume", { app: a.key, value: v }) });
      r = { el, lock, drop, slider };
      lock.onclick = () => { const x = snap.apps.find((y) => y.key === a.key); if (x) send("AppLock", { app: a.key, on: !x.lock }); };
      drop.onclick = () => send("AppForget", { app: a.key });
      appRows.set(a.key, r);
      box.append(el);
    }
    r.slider.sync(a.volume);
    r.lock.setAttribute("aria-pressed", !!a.lock);
    r.drop.hidden = a.running;
    r.el.classList.toggle("idle", !a.running);
  }
  if ([...box.children].some((c, i) => c.dataset.app !== keys[i]) && ![...appRows.values()].some((r) => r.slider.busy)) box.append(...keys.map((k) => appRows.get(k).el));
  setText($("#apps-help"), apps.length ? "الأسماء الباهتة تطبيقات محفوظة وغير شغّالة. «ثبّت» يرجّع الصوت لو غيّره ويندوز." : "ما فيه تطبيق يشغّل صوت الحين.");
}

/* ---------- the owner's numbers (supabase/usage.sql) ---------- */
let usageAsked = 0;
function askUsage() {
  usageAsked = performance.now();
  if (!$("#us-sums").children.length) setText($("#us-say"), "أجيب الأرقام…");
  send("Usage");
}
setInterval(() => { if (pane === "people" && !document.hidden && performance.now() - usageAsked > 55000) askUsage(); }, 5000);
$("#us-csv").onclick = () => { setText($("#us-say"), "أجهّز الملف…"); send("UsageExport"); };
const since = (s) => s < 3600 ? `قبل ${Math.max(1, Math.round(s / 60))} دقيقة` : s < 86400 ? `قبل ${Math.round(s / 3600)} ساعة` : `قبل ${Math.round(s / 86400)} يوم`;
const ltr = (v) => `\u2066${v}\u2069`;
const spent = (m) => m < 60 ? `${m} دقيقة` : `${Math.round(m / 60)} ساعة`;
const DOING = { muted: "كاتم المايك", bypassed: "بدون معالجة", no_cable: "ما جهّز المايك", no_mic: "بدون مايك", silent_mic: "المايك ساكت", fallback: "على مايك بديل" };
const presetName = (id) => id === "custom" ? "قالب خاص" : (snap.presets.find((p) => p.id === id) || {}).name_ar || id || "غير معروف";
function renderUsage(u) {
  if (u.exported !== undefined) { setText($("#us-say"), "انفتح الملف في برنامج الجداول"); return; }
  setText($("#us-say"), u.error || (u.total ? "" : "ما وصل أي جهاز للحين."));
  if (u.error) return;
  renderReports(u.reports || []);
  const tile = (n, t, c = "") => h("div", c, h("b", "", String(n)), t);
  $("#us-sums").replaceChildren(tile(u.online, "متصل الحين", "now"), tile(u.week, "آخر أسبوع"), tile(u.total, "من البداية"));
  $("#us-body").hidden = !u.total;
  const top = Math.max(1, ...u.days.map((d) => d.users));
  $("#us-days").replaceChildren(...u.days.map((d) => {
    const i = h("i"); i.style.setProperty("--h", (d.users / top) * 100 + "%");
    i.title = `${d.day}: ${d.users} جهاز، ${spent(d.minutes)}`; return i;
  }));
  $("#us-days").setAttribute("aria-label", `أعلى يوم ${top} جهاز، واليوم ${u.days.at(-1).users}`);
  const wk = u.installs.filter((x) => x.seen_secs < 604800), n = wk.length || 1;
  const pct = (k) => `${k} من ${wk.length} (${ltr(Math.round((k / n) * 100) + "%")})`;
  const most = (key, name) => { const c = {}; wk.forEach((x) => (c[x[key]] = (c[x[key]] || 0) + 1)); return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${name(k)} (${v})`).join("، ") || "0"; };
  const mix = (k, v) => h("div", "mix", h("span", "", k), h("b", "", v));
  $("#us-mix").replaceChildren(mix("القوالب", most("preset", presetName)), mix("النسخ", most("version", ltr)),
    mix("تقريب الصوت", pct(wk.filter((x) => x.leveler).length)), mix("حماية السمع", pct(wk.filter((x) => x.guard).length)), mix("ما جهّزوا المايك", pct(wk.filter((x) => x.state === "no_cable").length)));
  if ($("#us-list").contains(document.activeElement)) return;      /* a name is being written */
  $("#us-list").replaceChildren(...u.installs.map((x) => {
    const inp = h("input"), dot = h("i", "dot" + (x.online ? " ok" : ""));
    inp.value = x.label || ""; inp.placeholder = "جهاز " + x.n; inp.maxLength = 40; inp.setAttribute("aria-label", "اسم صاحب جهاز " + x.n);
    inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Escape") inp.value = x.label || ""; if (e.key === "Enter" || e.key === "Escape") inp.blur(); };
    inp.onchange = () => send("UsageLabel", { id: x.id, name: inp.value.trim() });
    return h("div", "who", h("div", "", dot, inp, h("span", "", x.online ? "متصل" : since(x.seen_secs))),
      h("p", "", [DOING[x.state], presetName(x.preset), `شغّلها ${spent(x.minutes)}`, `نسخة ${ltr(x.version || "؟")}`, `أول مرة ${since(x.first_secs)}`].filter(Boolean).join("، ")));
  }));
}

/* ---------- «بلّغ عن مشكلة» (problem.rs) ---------- */
let rpKind = "", rpShown = "";
for (const b of $$("#rp-kinds .btn")) b.onclick = () => { rpKind = b.dataset.kind; renderReport(lastSent && lastSent.report); };
$("#rp-text").onkeydown = (e) => e.stopPropagation();
$("#rp-send").onclick = () => send("Report", { kind: rpKind, text: $("#rp-text").value });
function renderReport(r) {
  const phase = (r && r.phase) || "idle", busy = phase === "checking" || phase === "sending";
  for (const b of $$("#rp-kinds .btn")) b.setAttribute("aria-pressed", b.dataset.kind === rpKind);
  $("#rp-send").disabled = busy || !rpKind;
  const key = JSON.stringify(r || {});
  if (key === rpShown) return;
  rpShown = key;
  const say = { checking: "أفحص جهازك…", sending: "أرسل البلاغ…", done: `وصل البلاغ، رقمه ${ltr(r && r.number)}. شكرًا لك.`, failed: "ما قدرت أرسله. تأكد من النت وجرّب مرة ثانية." }[phase];
  const found = (r && r.found) || [];
  $("#rp-say").replaceChildren(...(say ? [h("p", "help" + (phase === "failed" ? " warn" : ""), say)] : []),
    ...(found.length ? [h("p", "lab", "هذا اللي طلع في الفحص:"), ...found.map((t) => h("p", "found", t))] : []));
  if (phase === "done") { $("#rp-text").value = ""; rpKind = ""; for (const b of $$("#rp-kinds .btn")) b.setAttribute("aria-pressed", false); $("#rp-send").disabled = true; }
}
/* the owner's list */
const KIND = { hear: "يسمع كهرب أو تقطيع", heard: "الناس يسمعونه غلط", mic: "المايك ما يشتغل", other: "شي ثاني" };
const FOUND = { bluetooth_mic: "مايك بلوتوث", output_is_cable: "الصوت رايح للكيبل", listening: "«اسمع نبرتك» شغّال", slow_pc: "المعالجة ثقيلة عليه", busy_pc: "الجهاز مشغول", voice_cut: "صوته انقطع", cable_shared: "الكيبل مشترك" };
function renderReports(list) {
  const open = list.filter((r) => !r.done).length;
  $("#people > span:not(.plate)").textContent = open ? `المستخدمين (${open})` : "المستخدمين";
  $("#us-reports").hidden = !list.length;
  $("#rp-list").replaceChildren(...list.map((r) => {
    const d = r.data || {}, found = (d.found || []).map((c) => FOUND[c] || c);
    const see = button("small", "التفاصيل"), done = button("small", r.done ? "رجّعه" : "خلصت");
    see.dataset.tip = "see"; done.dataset.tip = "done";
    see.onclick = () => send("ReportOpen", { id: r.id });
    done.onclick = () => send("ReportDone", { id: r.id, done: !r.done });
    return h("div", "report" + (r.done ? " done" : ""),
      h("b", "", KIND[r.kind] || r.kind), h("p", "", `${r.label || (r.n ? "جهاز " + r.n : "جهاز جديد")}، ${since(r.secs)}، نسخة ${ltr(d.version || "؟")}`),
      ...(r.words ? [h("blockquote", "", r.words)] : []),
      h("p", "", found.length ? "الفحص: " + found.join("، ") : "الفحص ما لقى سبب واضح"), h("div", "row", see, done));
  }));
}

/* ---------- calibration and before/after ---------- */
const db = (v) => { const n = +v.toFixed(1); return `\u2066${n < 0 ? "−" : n > 0 ? "+" : ""}${Math.abs(n)}\u2069`; };   /* kept left to right in the Arabic line */
const act = (text, fn, cls = "") => { const b = button(cls, text); b.onclick = fn; return b; };
const row = (...b) => h("div", "row", ...b);
const cancel = (t = "إلغاء", cls = "") => act(t, () => send("CancelSession"), cls);
const stage = (names, on) => h("ol", "stage", ...names.map((t, i) => h("li", i === on ? "on" : i < on ? "past" : "", t)));
const line = (k, v) => h("div", "", h("span", "", k), h("b", "", v));
const big = (t) => h("div", "large", t);
const count = () => h("div", "count");
const level = () => h("div", "level", h("i"));
function sessionBody(x) {
  const title = (t) => { const e = h("h2", "", t); e.id = "session-h"; return e; };
  if (x.kind === "calibrate") {
    const at = (i) => stage(["اسكت", "تكلم", "النتيجة"], i), t = title("معايرة المايك");
    switch (x.phase) {
      case "silence": return [t, at(0), big("اسكت 3 ثواني"), h("p", "", "لا تتكلم ولا تحرّك شي، أسمع ضجة الغرفة بس."), count(), level(), row(cancel())];
      case "prompt": return [t, at(1), big("استعد"), h("p", "", "بعد لحظات اقرأ هذي الجملة بصوتك العادي."), h("blockquote", "", x.sentence), count(), row(cancel())];
      case "speech": return [t, at(1), big("تكلم 10 ثواني"), h("blockquote", "", x.sentence), count(), level(), row(cancel())];
      case "done": {
        const r = x.result;
        return [title("انحفظت المعايرة لهذا المايك"), at(2), h("div", "result",
          line("تعديل مستوى الصوت", db(r.gain) + " ديسيبل"), line("مستوى الضجة", db(r.noise) + " ديسيبل"), line("مستوى الكلام", db(r.speech) + " ديسيبل"),
          ...(r.cuts.length ? r.cuts.map((c) => line(`عند ${Math.round(c.freq)} هرتز`, db(c.gain) + " ديسيبل")) : [line("ما احتاج صوتك أي قطع", "")])),
          row(cancel("تمام", "bright"))];
      }
      default: return [title("ما تمت المعايرة"), h("p", "", x.error || ""), row(act("أعد المعايرة", () => send("StartCalibration"), "bright"), cancel("إغلاق"))];
    }
  }
  const at = (i) => stage(["سجّل", "قبل", "بعد"], i), t = title("قبل / بعد");
  switch (x.phase) {
    case "recording": return [t, at(0), big("تكلم الحين"), h("p", "", "أسجّل صوتك 6 ثواني، وبعدها تسمع الفرق."), count(), level(), row(cancel())];
    case "processing": return [t, at(0), big("أعالج الصوت…"), row(cancel())];
    case "before": return [t, at(1), big("هذا صوتك قبل…"), row(cancel("إيقاف"))];
    case "after": return [t, at(2), big("وهذا بعد…"), row(cancel("إيقاف"))];
    case "done": return [t, at(2), big("سمعت الفرق؟"), row(act("شغّل مرة ثانية", () => send("ReplayAb"), "bright"), cancel("تمام"))];
    default: return [title("ما تم الاختبار"), h("p", "", x.error || ""), row(act("جرّب مرة ثانية", () => send("StartAb"), "bright"), cancel("إغلاق"))];
  }
}
let sessionKey = "", sessionLevel = 0;
function renderSession(x) {
  const card = $("#session");
  sessionLevel = x && x.level !== undefined ? clamp((x.level + 60) / 60, 0, 1) : 0;
  const key = x ? x.kind + ":" + x.phase : "";
  if (key !== sessionKey) {
    sessionKey = key;
    if (!x) return;                           /* keep the last words while it fades out */
    unlight(card);
    card.replaceChildren(...sessionBody(x));
    const b = $(".btn", card);
    setTimeout(() => b.isConnected && b.focus({ preventScroll: true }), 0);
  }
  const c = $(".count", card);
  if (x && c && x.remaining !== undefined) setText(c, String(Math.ceil(x.remaining)));
}

/* ---------- screens over the window ---------- */
let over = "";
function renderOver(f) {
  const next = f.session ? "#ov-session" : snap.cable ? "" : "#ov-cable";
  if (next === over) return;
  over = next;
  for (const id of ["#ov-session", "#ov-cable"]) { $(id).classList.toggle("show", id === next); $(id).inert = id !== next; }
  $("#win").inert = !!next;
}

/* ---------- the drawer: advanced or settings ---------- */
let pane = "";
function openPane(id) {
  const from = pane;
  pane = id;
  $("#win").classList.toggle("open", !!id);
  $("#drawer").inert = !id;
  if (id) { $("#pane-set").hidden = id !== "gear"; $("#pane-people").hidden = id !== "people"; $("#drawer").scrollTop = 0; }
  if (id === "people") askUsage();
  for (const b of ["people", "gear"]) $("#" + b).setAttribute("aria-expanded", b === id);
  refit = true;
  if (!id && from) $("#" + from).focus({ preventScroll: true });
}
for (const b of ["people", "gear"]) $("#" + b).onclick = () => openPane(pane === b ? "" : b);
$$(".group").forEach((g) => g.addEventListener("toggle", () => { refit = true; if (g.open) g.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" }); }));

function openSave(on) {
  $("#save").hidden = !on; $("#save-open").hidden = on;
  if (on) { $("#presetname").value = ""; $("#presetname").focus(); }
}
$("#save-open").onclick = () => openSave(true);
$("#save-cancel").onclick = () => openSave(false);
$("#save-ok").onclick = () => {
  const name = $("#presetname").value.trim();
  if (!name) { toast("اكتب اسم للقالب"); $("#presetname").focus(); return; }
  send("SavePreset", { name });
  openSave(false);
};
$("#presetname").onkeydown = (e) => {
  e.stopPropagation();
  if (e.key === "Enter") $("#save-ok").click(); else if (e.key === "Escape") { openSave(false); $("#save-open").focus(); }
};

/* ---------- the title bar ----------
   The page draws it. Any empty spot at the top drags the window, a double click fills the
   screen, and the top edge resizes (Windows handles the other three edges). */
const root = document.documentElement;
$("#w-min").onclick = () => send("Win", "Minimize");
$("#w-max").onclick = () => send("Win", "Maximize");
$("#w-close").onclick = () => send("Hide");
const barHeight = () => $(".bar").offsetHeight || 64;
const topEdge = (e) => e.clientY > 5 || root.classList.contains("maxed") ? "" : e.clientX < 12 ? "nw" : e.clientX > innerWidth - 12 ? "ne" : "n";
let edge = "";
document.addEventListener("pointermove", (e) => {
  const now = e.buttons ? "" : topEdge(e);
  if (now === edge) return;
  if (edge) root.classList.remove("edge-" + edge);
  if (now) root.classList.add("edge-" + now);
  edge = now;
});
document.addEventListener("mousedown", (e) => {
  if (e.button !== 0) return;
  const side = topEdge(e);
  if (side) { e.preventDefault(); e.stopPropagation(); send("Win", { n: "Top", nw: "TopLeft", ne: "TopRight" }[side]); return; }
  if (e.clientY > barHeight() || e.target.closest("button,input,select,.slab,.drawer,.panel")) return;
  e.preventDefault();
  send("Win", e.detail === 2 ? "Maximize" : "Drag");
}, true);
const away = () => root.classList.toggle("away", !document.hasFocus());
addEventListener("focus", away); addEventListener("blur", away);
function maximised(on) {
  if (root.classList.contains("maxed") === on) return;
  root.classList.toggle("maxed", on);
  $("#w-max").setAttribute("aria-label", on ? "استعادة" : "تكبير");
}

openPage("mic");

/* ---------- plain buttons ---------- */
const on = (id, fn) => ($(id).onclick = () => snap && fn(snap));
on("#mute", (s) => send("Mute", !s.settings.muted));
on("#hear", (s) => send("Listen", !s.listening));
on("#byp", (s) => send("Bypass", !s.settings.bypass));
on("#guard", (s) => send("Guard", !s.guard.on));
on("#autostart", (s) => send("Autostart", !s.settings.autostart));
on("#defmic", (s) => send("DefaultMic", !s.default_mic));
for (const [id, cmd] of [["#ab", "StartAb"], ["#cal", "StartCalibration"], ["#upd", "InstallUpdate"], ["#rename", "RenameMic"], ["#logs", "OpenLogs"],
  ["#cable-setup", "SetupCable"], ["#cable-restart", "RestartWindows"],
  ["#guard-setup", "SetupGuard"], ["#guard-restart", "RestartWindows"], ["#guard-rename", "RenameGuard"]]) $(id).onclick = () => send(cmd);
$$("[data-test]").forEach((b) => (b.onclick = () => send("GuardTest", { which: b.dataset.test, raw: "raw" in b.dataset })));
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (over === "#ov-session") send("CancelSession"); else if (pane && !over) openPane(""); else send("Hide");
});
document.addEventListener("contextmenu", (e) => { if (!e.target.closest("input")) e.preventDefault(); });

let toastTimer = 0;
function toast(t) {
  const el = $("#toast");
  el.textContent = t;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}

/* ---------- live levels ---------- */
const lv = { in: spring(0), out: spring(0), gpk: spring(0), boost: spring(0), ses: spring(0) };
const unit = (v, floor) => clamp(((v ?? -120) - floor) / -floor, 0, 1);
function readLevels(s) {
  const muted = s.state === "muted", g = s.guard;
  lv.in.to = muted ? 0 : unit(s.input_peak_db, -54);
  lv.out.to = muted ? 0 : unit(s.output_peak_db, -54);
  lv.gpk.to = g.active ? unit(g.peak_db, -40) : 0;
  lv.boost.to = s.settings.level_amount > 0 && !muted ? clamp((s.level_gain_db || 0) / 15, 0, 1) : 0;
  lv.ses.to = sessionLevel;
}
const bars = [["#m-in", "in"], ["#m-out", "out"], ["#m-gpk", "gpk"]].map(([id, k]) => [$(id), k]);
let shownBoost = "";
tick((dt) => {
  Object.values(lv).forEach((s) => step(s, dt, s.to > s.x ? 0.5 : 1.3));        /* quick rise, gentle fall */
  const put = (el, v) => { const t = `scaleX(${clamp(v, 0, 1).toFixed(3)})`; if (el._t !== t) el.style.transform = el._t = t; };
  bars.forEach(([el, k]) => put(el, lv[k].x));
  const ses = $("#session .level i");
  if (ses) put(ses, lv.ses.x);
  const b = clamp(lv.boost.x, 0, 1).toFixed(2);
  if (b !== shownBoost) sliders.level.slab.style.setProperty("--boost", (shownBoost = b));
  voiceLevel = clamp(lv.out.x, 0, 1);
});

/* ---------- the field behind it all ----------
   Calmer than on the design board: little noise removal ruffles the sheet but never shouts. */
const fl = Object.fromEntries(["calm", "on", "gain", "near", "warm", "low", "high", "hiss", "even", "soft", "bright", "ceil", "sharp", "ear"].map((k) => [k, spring(k === "on" ? 1 : 0)]));
/* A setting under the hand shows what it does at full size for a moment, then settles. */
const fx = Object.fromEntries(["nr", "level", "out", "low", "mid", "high", "deess", "comp", "ceil", "sharp", "preset"].map((k) => [k, { s: spring(0), until: 0 }]));
function showOff(k) { if (k === "in") k = "out"; if (fx[k]) fx[k].until = performance.now() + 1300; }
/* each preset has its own cloth: [warm, wide folds, fine threads, satin, light] */
const CLOTH = { natural: [0, 0, 0, 0, 0], podcast: [0.85, 0.2, 0, 0.3, 0], deep: [0.25, 1.5, -0.4, -0.2, -0.24], soft: [0.1, -0.3, -0.6, 1, 0.14], crisp: [-0.85, -0.5, 1, -0.4, 0.06] };
let clothOf = null, markScale = "";
let field = null, minimised = false, drawEvery = 1, turn = 0;
const canvas = $("#stage");
function makeField() {
  try {
    field = new Field(canvas, 0.55);
    field.v.T = 31;
    field.size(innerWidth, innerHeight);
    document.documentElement.classList.remove("nogl");
  } catch (e) {
    console.warn(e);
    field = null;
    document.documentElement.classList.add("nogl");
  }
}
makeField();
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); field = null; document.documentElement.classList.add("nogl"); });
canvas.addEventListener("webglcontextrestored", makeField);
/* The sound the user hears of themself: 32 bands kept and 32 removed, about 30 times a
   second. A steady clock lays them down as moments, so uneven arrival does not show. */
const BANDS = 32, MOMENTS = 30;
const heard = { to: new Float32Array(BANDS * 2), x: new Float32Array(BANDS * 2), pairs: new Uint8Array(BANDS * 2), at: 0, column: 0, part: 0, phase: 0, show: spring(0), key: "" };
const hearing = () => !!(snap && snap.listening);
const part = (from, to) => { let m = 0; for (let i = from; i < to; i++) m = Math.max(m, heard.x[i]); return m; };
tick((dt) => {
  if (!hearing() && heard.show.x < 0.004) { voiceParts = null; return; }
  if (performance.now() - heard.at > 250) heard.to.fill(0);
  for (let i = 0; i < BANDS * 2; i++) heard.x[i] += (heard.to[i] - heard.x[i]) * (1 - Math.exp(-dt * (heard.to[i] > heard.x[i] ? 45 : 16)));
  voiceParts = [part(21, 32), part(10, 21), part(0, 10)];
  heard.phase = (heard.phase + dt * 13) % (Math.PI * 2);
  for (heard.part += dt * MOMENTS; heard.part >= 1; heard.part--) {
    heard.column = (heard.column + 1) % 64;
    for (let i = 0; i < BANDS; i++) { heard.pairs[i * 2] = heard.x[i] * 255; heard.pairs[i * 2 + 1] = heard.x[i + BANDS] * 255; }
    if (field) field.moment(heard.column, heard.pairs);
  }
});
function placeSound(v, dt) {
  const box = $(".view-mark svg").getBoundingClientRect();
  heard.show.to = hearing() && box.width ? 1 : 0;
  v.heard = still ? 0 : clamp(step(heard.show, dt, 1.6), 0, 1);
  v.head = heard.column + heard.part; v.phase = heard.phase;
  if (!box.width) return;
  v.OX = (box.left + box.width / 2) / innerWidth; v.OY = 1 - (box.top + box.height / 2) / innerHeight;
  v.OR = (box.height / innerHeight) * 0.42 * v.Z;
}

let lastLook = "";
function drawField(dt, force) {
  if (!field) return;
  const v = field.v, s = snap;
  placeSound(v, dt);
  if (s) {
    const st = s.settings, raw = st.bypass, tone = (x, m) => (raw ? 0 : clamp((x || 0) / m, -1, 1));
    const [warm, wide, fine, satin, bright] = (!raw && CLOTH[s.preset_id]) || CLOTH.natural;
    if (clothOf !== null && clothOf !== s.preset_id) showOff("preset");
    clothOf = s.preset_id;
    fl.calm.to = raw ? 0 : st.strength / 100;
    fl.near.to = raw ? 0 : (st.level_amount || 0) / 100;
    fl.low.to = clamp(wide * 0.7 + tone(st.tone_low_db, 6), -1, 1.3);
    fl.high.to = clamp(fine * 0.7 + tone(st.tone_high_db, 6), -1, 1.3);
    fl.hiss.to = raw ? 0.5 : 1 - clamp((st.tone_deess ?? 1) / 2, 0, 1);
    fl.even.to = raw ? 0 : clamp((st.tone_comp ?? 1) / 2, 0, 1);
    fl.soft.to = satin;
    fl.bright.to = bright;
    fl.ear.to = page === "ear" ? 1 : 0;
    fl.ceil.to = clamp(((st.guard_ceiling_db ?? -12) + 40) / 40, 0, 1);
    fl.sharp.to = clamp((st.guard_sharp || 0) / 100, 0, 1);
    fl.on.to = s.state === "muted" || s.state === "no_mic" ? 0 : 1;
    fl.gain.to = clamp((st.output_gain_db + 12) / 24, 0, 1);
    fl.warm.to = clamp(warm + tone(st.tone_mid_db, 4), -1, 1);
  }
  Object.values(fl).forEach((x) => step(x, dt, 1.5));
  const now = performance.now(), a = {};
  for (const k in fx) { fx[k].s.to = fx[k].until > now ? 1 : 0; a[k] = still ? 0 : clamp(step(fx[k].s, dt, fx[k].s.to ? 0.7 : 2), 0, 1); }
  const live = clamp(lv.in.x, 0, 1), on = clamp(fl.on.x, 0, 1);
  if (!still) v.T += dt * (0.03 + 0.97 * on) * (0.5 + (1 - fl.calm.x) * 0.9) * (1 + live * 0.7);
  if (!still) v.ring = (v.ring + dt * (2.2 + 2.4 * fl.gain.x)) % (Math.PI * 200);
  const near = clamp(fl.near.x, 0, 1), scale = (0.84 + 0.36 * near).toFixed(3);
  if (scale !== markScale) $(".view-mark svg").style.transform = `scale(${(markScale = scale)})`;
  v.Z = 1.5 - 0.62 * near;
  v.C = clamp(fl.calm.x, 0, 1); v.LI = 0.6 + fl.bright.x + fl.gain.x * 0.65 + a.out * (fl.gain.x - 0.5) * 0.5; v.TE = clamp(fl.warm.x * (0.75 + 0.5 * a.mid), -1.2, 1.2);
  v.tone = [fl.low.x, fl.high.x, fl.hiss.x, fl.even.x];
  v.acts = [a.nr, Math.max(a.out, a.comp, a.preset * 0.6, a.level * 0.5), a.deess, a.comp];
  v.big = [a.low, a.high]; v.soft = clamp(fl.soft.x, -1, 1); v.gain = fl.gain.x;
  v.ear = [clamp(fl.ear.x, 0, 1), fl.ceil.x, fl.sharp.x, Math.max(a.ceil, a.sharp)]; v.ON = on; v.L = still ? 0 : live * 0.8;
  v.MX = lamp.x.x / innerWidth; v.MY = 1 - lamp.y.x / innerHeight; v.MZ = still ? 0 : clamp(lamp.on.x, 0, 1) * 0.8; v.H = lamp.hot.x;
  if (still) {                                /* a still picture, painted again only when it changes */
    const look = [v.C, v.LI, v.TE, v.ON, v.Z, v.soft, ...v.tone, ...v.ear].map((n) => n.toFixed(3)).join();
    if (look === lastLook && !force) return;
    lastLook = look;
  } else if (!force && ++turn % drawEvery) return;
  field.draw(still ? 0.37 : undefined);
}

/* ---------- one clock ----------
   60 a second at most, half that when another window has the focus, and after ten seconds
   without it the field stops: the controls then move only as frames arrive. Nothing runs
   while the window is hidden or minimised. */
let raf = 0, last = 0, slow = 0, touched = performance.now();
const visible = () => !document.hidden && !minimised && innerWidth > 0;
const watched = (now) => document.hasFocus() || now - touched < 10000 || hearing();
function advance(dt) { tickers.forEach((f) => f(dt)); refit = false; }
function loop(now) {
  raf = 0;
  if (!visible() || !watched(now)) return;
  raf = requestAnimationFrame(loop);
  const gap = now - last;
  if (gap < (document.hasFocus() ? 15.5 : 31)) return;
  last = now;
  const dt = clamp(gap / 1000, 0.001, 0.05);
  advance(dt);
  drawField(dt);
  if (!document.hasFocus() || gap > 500) return;
  slow = clamp(slow + (gap > 30 ? 1 : -0.5), 0, 60);
  if (slow < 45 || !field) return;
  slow = 0;                                   /* drop resolution first, then every other picture */
  if (field.res > 0.2) { field.res *= 0.75; field.size(innerWidth, innerHeight); } else drawEvery = Math.min(4, drawEvery * 2);
}
function wake() { touched = performance.now(); if (!raf && visible()) raf = requestAnimationFrame(loop); }
["pointermove", "pointerdown", "keydown", "focus"].forEach((t) => addEventListener(t, wake, { passive: true }));
document.addEventListener("visibilitychange", wake);
addEventListener("resize", () => {
  refit = true;
  if (!innerWidth) return;
  if (field) { field.size(innerWidth, innerHeight); drawField(0.001, true); }
  wake();
});
document.fonts.ready.then(() => (refit = true));
wake();

/* ---------- a frame from the app ---------- */
let lastFrame = performance.now();
window.nabra = {
  sound(a) {
    heard.at = performance.now();
    for (let i = 0; i < BANDS * 2; i++) heard.to[i] = a[i] / 99;
  },
  frame(f, min = false, max = false) {
    maximised(max);
    const now = performance.now(), dt = clamp((now - lastFrame) / 1000, 0.001, 0.2);
    lastFrame = now;
    if (min !== minimised) { minimised = min; if (!min) wake(); }
    snap = f.snap; lastSent = f;
    (f.toasts || []).forEach(toast);
    if (!visible()) return;
    $("#people").hidden = !f.owner;
    if (f.owner && !usageAsked) askUsage();       /* the count of new reports on the button */
    renderReport(f.report);
    if (f.usage) renderUsage(f.usage);
    renderTop(snap, f);
    presets(snap);
    shapes(snap);
    for (const k in sliders) sliders[k].sync(snap.settings[DEFS[k].key] ?? DEFS[k].rest);
    renderAsk(snap);
    check("#byp", snap.settings.bypass);
    setText($("#hk-b"), snap.settings.hotkey_bypass || "");
    renderGuard(snap, f);
    renderApps(snap);
    renderSettings(snap, f);
    renderSetup("cable", f.cable_setup, "جهّز المايك");
    renderSession(f.session);
    renderOver(f);
    readLevels(snap);
    if (!raf) { if (watched(now)) raf = requestAnimationFrame(loop); else advance(dt); }
  },
};
