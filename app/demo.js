"use strict";
/* The window on the site is the released one, file for file. This stands in for the app behind it:
   it answers the page's messages and feeds it a made-up voice. Nothing here touches a real device. */
(() => {
  const dev = (id, name) => ({ id, name });
  const preset = (id, name_ar) => ({ id, name_ar, builtin: true });
  const LOOK = {
    natural: { strength: 70, tone_low_db: 0, tone_mid_db: 0, tone_high_db: 0 },
    podcast: { strength: 78, tone_low_db: 2, tone_mid_db: 1, tone_high_db: 1.5 },
    deep: { strength: 74, tone_low_db: 4.5, tone_mid_db: 1.5, tone_high_db: -1 },
    soft: { strength: 64, tone_low_db: 1, tone_mid_db: 1.5, tone_high_db: -3 },
    crisp: { strength: 88, tone_low_db: -1.5, tone_mid_db: 0, tone_high_db: 4 },
  };
  const snap = {
    state: "running", preset_id: "natural",
    presets: [preset("natural", "طبيعي"), preset("podcast", "هادي"), preset("deep", "فخم"), preset("soft", "ناعم"), preset("crisp", "كرسبي")],
    mic: dev("m1", "مايك السماعة"), mic_fallback: false, mics: [dev("m1", "مايك السماعة"), dev("m2", "مايك المكتب")],
    calibrated: true, cable: true, name_reverted: false, mic_named: true, cable_shared: false, latency_ms: 110,
    input_peak_db: -40, denoise_reduction_db: 0, output_peak_db: -40, level_gain_db: 0, suggest: null, default_mic: false, can_listen: true, listening: false,
    settings: { ...LOOK.natural, input_trim_db: 0, output_gain_db: 0, bypass: false, muted: false, tone_deess: 1, tone_comp: 1,
      guard_ceiling_db: -12, guard_sharp: 30, level_amount: 40, mic_id: null, autostart: true, hotkey_mute: "Ctrl+Alt+Shift+M", hotkey_bypass: "Ctrl+Alt+Shift+B" },
    hotkey_failures: [],
    guard: { on: true, active: true, problem: null, device: true, named: true, ceiling_db: -12, sharp: 30, out_id: null, outputs: [dev("o1", "السماعة"), dev("o2", "السبيكر")], peak_db: -40, gr_db: 0, latency_ms: 18 },
    apps: [["Discord.exe", 80, true], ["chrome.exe", 45, false], ["@system", 30, false]].map(([key, volume, lock]) => ({ key, volume, lock, saved: true, running: true })),
  };
  const idle = { phase: "idle", pct: 0, error: "" };
  const f = { snap, session: null, toasts: [], version: "0.1.0-beta.11", update: null, cable_setup: idle, guard_setup: idle, guard_renaming: false, owner: false };
  const s = snap.settings, app = (a) => snap.apps.find((x) => x.key === a.app);
  const does = {
    Set: (a) => (s[a.key] = a.value),
    Mute: (a) => { s.muted = a; snap.state = a ? "muted" : s.bypass ? "bypassed" : "running"; },
    Bypass: (a) => { s.bypass = a; snap.state = s.muted ? "muted" : a ? "bypassed" : "running"; },
    Preset: (a) => { snap.preset_id = a.id; Object.assign(s, LOOK[a.id] || {}); },
    SavePreset: (a) => { snap.presets.push({ id: "n" + Date.now(), name_ar: a.name, builtin: false }); f.toasts.push("انحفظ القالب"); },
    Guard: (a) => (snap.guard.on = snap.guard.active = a),
    Suggest: (a) => { snap.suggest = null; if (a.yes) snap.default_mic = true; },
    Listen: (a) => (snap.listening = a),
    DefaultMic: (a) => (snap.default_mic = a),
    Autostart: (a) => (s.autostart = a),
    PickMic: (a) => { s.mic_id = a.id; snap.mic = snap.mics.find((m) => m.id === a.id) || snap.mics[0]; },
    PickGuardOut: (a) => (snap.guard.out_id = a.id),
    Hotkey: (a) => (s["hotkey_" + a.which] = a.combo),
    AppVolume: (a) => (app(a).volume = a.value),
    AppLock: (a) => (app(a).lock = a.on),
    AppForget: (a) => (snap.apps = snap.apps.filter((x) => x.key !== a.app)),
    CancelSession() {}, Hide() {}, Win(a) { if (["Minimize", "Maximize", "Close"].includes(a)) does.other(); },
    other: () => { if (!f.toasts.length) f.toasts.push("هذي تشتغل في البرنامج نفسه"); },
  };
  window.ipc = { postMessage(text) { const m = JSON.parse(text); (does[m.cmd] || does.other)(m.arg); } };

  let t = 0, seen = true;
  new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(document.documentElement);
  setInterval(() => {
    if (!seen || document.hidden || !window.nabra) return;
    t += 0.1;
    const talk = Math.sin(t * 0.8) > -0.5 ? Math.abs(Math.sin(t * 5.3) * Math.sin(t * 2.1 + 0.7)) : 0;
    snap.input_peak_db = -44 + 34 * talk; snap.output_peak_db = s.muted ? -120 : -42 + 34 * talk;
    snap.denoise_reduction_db = s.bypass ? 0 : (s.strength / 5) * (0.8 + 0.2 * Math.sin(t));
    snap.level_gain_db = (s.level_amount / 100) * 14 * (0.6 + 0.4 * Math.sin(t * 0.7));
    snap.guard.peak_db = -34 + 24 * talk; snap.guard.gr_db = Math.max(0, snap.guard.peak_db - s.guard_ceiling_db);
    window.nabra.frame(JSON.parse(JSON.stringify(f)), false);
    f.toasts = [];
  }, 100);
  /* the same made-up talker as a shape, 30 times a second: vowels low, an «s» high, a fan behind.
     Isolation moves the fan from what is heard to what was taken away. */
  let u = 0;
  const bump = (i, c, w) => Math.exp(-(((i - c) / w) ** 2));
  setInterval(() => {
    if (!snap.listening || s.muted || !seen || document.hidden || !window.nabra) return;
    u += 0.033;
    const word = Math.max(0, Math.sin(u * 5.2)) * (Math.sin(u * 0.9) > -0.35 ? 1 : 0), hiss = Math.sin(u * 2.1) > 0.8, off = s.bypass ? 0 : s.strength / 100;
    const loud = Math.max(0.3, 0.75 + s.output_gain_db / 30 + (s.bypass ? 0 : s.level_amount / 400));
    window.nabra.sound(Array.from({ length: 64 }, (_, n) => {
      const i = n % 32, fan = 0.55 * bump(i, 9, 9) * (0.8 + 0.2 * Math.random());
      const said = hiss ? 0.8 * bump(i, 28, 4) : bump(i, 4 + 2 * Math.sin(u), 3) + 0.7 * bump(i, 13 + 3 * Math.sin(u * 1.7), 3);
      return Math.round(99 * Math.min(1, n < 32 ? Math.max(word * said * loud, fan * (1 - off) * 0.6) : fan * off * 1.2));
    }));
  }, 33);
  /* the app asks before it touches a device; so does the demo, once */
  setTimeout(() => (snap.suggest = "default_mic"), 6000);
})();
