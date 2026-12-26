"use strict";
/* What each control does, in a small card beside it after the pointer (or the keyboard) rests
   there. A press hides it until the pointer leaves. Every control needs a line here. */
const SLIDER_TIPS = {
  nr: "يشيل الضجة حولك: مكيف، مروحة، كيبورد. كل ما رفعته شال أكثر، وصوتك يبقى زي ما هو.",
  level: "يرفع صوتك لما تبعد عن المايك، ويخليه على مستوى واحد. على 0 يكون مطفي.",
  out: "كم يوصل صوتك عالي للناس. ارفعه إذا قالوا صوتك واطي، ونزّله إذا قالوا عالي.",
  in: "يرفع أو ينزّل المايك نفسه قبل التنظيف. نبرة تضبطه لحالها، فخله على 0 إلا إذا احتجت.",
  low: "يزيد عمق الصوت وضخامته. نزّله إذا كان صوتك مكتوم أو ثقيل.",
  mid: "يزيد دفا الصوت وامتلاءه. نزّله إذا حسيته محشور.",
  high: "يزيد وضوح الحروف. نزّله إذا كان صوتك حاد ومزعج.",
  deess: "يخفف صفير حرف السين والشين. ارفعه إذا السين تصفّر في الأذن.",
  comp: "يقرّب بين الهمس والصوت العالي عشان يطلع كلامك ثابت.",
  ceil: "أعلى صوت يوصل لأذنك. الصوت العالي ينزل له بدون ما يتغير شكله، والأوطى منه ما ينلمس. إذا نزّلته كثير يصير كل شي واطي.",
  sharp: "يخفف الصوت الحاد لما يطلع فجأة، زي الصفير والصرخة. الأغاني والكلام ما يلمسهم.",
};
const PRESET_TIPS = {
  podcast: "صوت هادي ودافي. مناسب للسوالف كل يوم. ويحسّن مايكك لحاله أول ما تتكلم.",
  crisp: "صوت خفيف وفاتح، وكل حرف واضح. مناسب للألعاب والقروبات.",
  deep: "صوت عميق وممتلي، زي المذيعين.",
  soft: "صوت مخملي، بدون أي حدة ولا صفير.",
  natural: "صوت مايكك زي ما هو، مع تنظيف الضجة بس.",
};
const SESSION_TIPS = {
  "إلغاء": "يوقف ويرجّعك للنافذة بدون ما يحفظ شي.",
  "إيقاف": "يوقف التشغيل ويرجّعك للنافذة.",
  "إغلاق": "يرجّعك للنافذة.",
  "تمام": "يرجّعك للنافذة.",
  "أعد المعايرة": "يبدأ المعايرة من أولها.",
  "شغّل مرة ثانية": "يعيد لك صوتك قبل التنظيف وبعده.",
  "جرّب مرة ثانية": "يسجّل صوتك من جديد.",
};
const pressed = (el) => el.getAttribute("aria-pressed") === "true";
/* the first match wins; a value is a line, or a function of the matched control */
const TIPS = [
  ["#w-min", "تصغير"],
  ["#w-max", () => (root.classList.contains("maxed") ? "استعادة" : "تكبير")],
  ["#w-close", "يقفل النافذة بس. نبرة تكمل شغلها جنب الساعة."],
  ["#upd", () => ["ينزّل النسخة الجديدة ويشغّلها.", ...((lastSent && lastSent.update && lastSent.update.notes) || [])].join("\n")],
  ["#people", "كم واحد يستخدم نبرة، ومين متصل الحين. تطلع لك أنت بس."],
  ["#gear", "المايك، والتشغيل مع ويندوز، وشكل صوتك، والاختصارات."],
  ["#micname", (el) => "نبرة تسمعك من هذا المايك:\n" + el.textContent],
  ["#tab-mic", "صوتك اللي يوصل للناس."],
  ["#tab-ear", "الصوت اللي يوصل لأذنك، وصوت كل تطبيق."],
  ["#presets button", (el) => PRESET_TIPS[el.dataset.id] || "قالب أنت حفظته."],
  [".app .slider", "صوت هذا التطبيق لحاله. نبرة تحفظه ويبقى بعد إعادة التشغيل."],
  [".app .btn[aria-pressed]", (el) => (pressed(el) ? "مثبّت. اضغط إذا تبغى تفكّه." : "يثبّت الصوت على هذا المستوى، ولو غيّره ويندوز ترجّعه نبرة.")],
  [".app .btn", "ينسى المستوى المحفوظ لهذا التطبيق."],
  [".slider[data-k]", (el) => SLIDER_TIPS[el.dataset.k]],
  ["#hear", (el) => (pressed(el) ? "يوقف سماع صوتك." : "تسمع صوتك مباشرة بعد التنظيف، زي ما يسمعونك الناس. البس السماعة عشان ما يصفّر. التأخير البسيط هنا طبيعي.")],
  ["#mute", (el) => (pressed(el) ? "المايك مكتوم الحين. اضغط عشان يسمعونك." : "يقطع صوتك عن كل البرامج. الاختصار يشتغل حتى وأنت داخل اللعبة.")],
  ["#guard", "تنزّل أي صوت عالي فجأة، زي الانفجار والصياح، قبل ما يوصل لأذنك."],
  ["#guard-setup", "يحمّل جهاز السماعة ويثبّته. تحتاجه الحماية عشان تشتغل."],
  ["#guard-restart,#cable-restart", "يعيد تشغيل جهازك عشان يكتمل التثبيت. احفظ شغلك قبل."],
  ["#gout", "السماعة اللي تبغى تسمع منها والحماية شغّالة."],
  ["#guard-rename", "يخلي اسمها في ويندوز «نبرة» بدل اسم الشركة."],
  ["[data-raw]", "نفس الصوت بدون حماية. ينزل بمستوى سماعتك الحين، فوطّها إذا كانت عالية."],
  ["[data-test]", "يشغّل الصوت مع الحماية. لازم تكون الحماية شغّالة."],
  [".shape", (el) => PRESET_TIPS[el.dataset.id] || "قالب أنت حفظته."],
  ["#g-fine summary", "تعديل دقيق: الثقل، والدفا، والوضوح، والسين، والثبات. ما تحتاجه إذا أعجبك شكل جاهز."],
  ["#ask-yes", () => ask.which === "wrong_output" ? "يفتح إعدادات الصوت في ويندوز، وأنت تختار سماعتك." : "يسويها لك الحين."],
  ["#ask-no", "يخفي البطاقة وما يغيّر شي."],
  ["#us-csv", "يحفظ أرقام المستخدمين في ملف ويفتحه."],
  ["#us-list input", "اكتب اسم صاحب الجهاز عشان تعرفه. يطلع لك أنت بس."],
  ["#micsel", "المايك الحقيقي اللي تتكلم فيه. «تلقائي» يمشي مع مايك ويندوز."],
  ["#rename", "يخلي اسم المايك في ويندوز «نبرة» بدل اسم الشركة."],
  ["#defmic", "البرامج اللي على المايك الافتراضي تاخذ صوتك من نبرة لحالها."],
  ["#autostart", "تشتغل نبرة لحالها أول ما تفتح الجهاز، بدون ما تطلع النافذة."],
  ["#g-tone summary", "أشكال جاهزة لصوتك، وتحتها تحكم متقدم."],
  ["#g-more summary", "أشياء ما تحتاجها كل يوم: المعايرة، والاختصارات، والسجلات."],
  ["#save-open", "يحفظ إعدادات صوتك الحالية كقالب باسمك."],
  ["#presetname", "الاسم اللي بيطلع بين القوالب."],
  ["#save-ok", "يحفظ القالب."],
  ["#save-cancel", "يرجع بدون حفظ."],
  ["#ab", "يسجّل صوتك 6 ثواني ويشغّله لك قبل التنظيف وبعده."],
  ["#cal", "يضبط نبرة على صوتك ومايكك وغرفتك. تاخذ أقل من نص دقيقة."],
  ["#byp", "يوصّل صوت المايك زي ما هو بدون تنظيف. يفيدك عشان تعرف الفرق."],
  ["#hk-mute", "اختصار يكتم المايك من أي مكان. اضغط هنا، وبعدها اضغط الأزرار اللي تبغاها مع بعض."],
  ["#hk-bypass", "اختصار يوقف التنظيف ويرجّعه. اضغط هنا، وبعدها اضغط الأزرار اللي تبغاها مع بعض."],
  ["#g-report summary", "إذا صار شي غلط، أرسله من هنا ونبرة تفحص جهازك وتقول لك وش لقت."],
  ["#rp-kinds .btn", "اختر أقرب وصف للمشكلة."],
  ["#rp-text", "اكتب متى تصير ومع أي برنامج. اختياري، بس يساعد كثير."],
  ["#rp-send", "يفحص الصوت في جهازك 8 ثواني ويرسل النتيجة. أرسله والمشكلة تصير."],
  ["[data-tip=see]", "يفتح كل تفاصيل البلاغ في ملف."],
  ["[data-tip=done]", "ينقل البلاغ لآخر القائمة، أو يرجّعه."],
  ["#logs", "ملفات تسجّل وش صار في البرنامج. نحتاجها إذا طلعت مشكلة."],
  ["#cable-setup", "يحمّل مايك نبرة ويثبّته لك."],
  ["#session .btn", (el) => SESSION_TIPS[el.textContent.trim()]],
  [".foot .side[data-on=mic] .meter", "يتحرك مع صوتك. إذا ما تحرك وأنت تتكلم، تأكد من المايك."],
  [".foot .side[data-on=ear] .meter", "كم صوت جهازك عالي الحين. يتحرك إذا الحماية شغّالة."],
];
const tip = (() => {
  const REST = 600, NEXT = 180;               /* the first card waits; the next ones come quicker */
  const box = h("div", "tip");
  box.id = "tip"; box.setAttribute("role", "tooltip");
  document.body.append(box);
  let el = null, text = "", timer = 0, open = false, closed = -1e9;
  const find = (node) => {
    if (!node || !node.closest) return null;
    for (const [sel, t] of TIPS) { const m = node.closest(sel); if (m) return [m, t]; }
    return null;
  };
  const words = (m, t) => (typeof t === "function" ? t(m) : t) || "";
  function place() {
    const r = el.getBoundingClientRect(), w = box.offsetWidth, ht = box.offsetHeight, gap = 12, m = 10;
    /* beside the whole column, so the card never covers the next control */
    const col = el.closest(".column,.drawer"), c = col && col.getBoundingClientRect();
    let x, y, side = "";
    if (c && c.left - gap - w >= m) { x = c.left - gap - w; side = "left"; }
    else if (c && c.right + gap + w <= innerWidth - m) { x = c.right + gap; side = "right"; }
    if (side) y = r.top + r.height / 2 - ht / 2;
    else {
      x = r.left + r.width / 2 - w / 2;
      const under = r.bottom + gap + ht <= innerHeight - m;
      y = under ? r.bottom + gap : r.top - gap - ht; side = under ? "under" : "over";
    }
    box.dataset.side = side;
    box.style.left = clamp(x, m, innerWidth - w - m).toFixed(0) + "px";
    box.style.top = clamp(y, m, innerHeight - ht - m).toFixed(0) + "px";
  }
  function show(t) {
    if (!el || !el.isConnected || !el.getClientRects().length || !(text = words(el, t))) return;
    box.textContent = text;
    place();
    open = true;
    box.classList.add("show");
  }
  function hide() {
    clearTimeout(timer);
    if (open) closed = performance.now();
    open = false;
    box.classList.remove("show");
  }
  function rest(hit) {
    if ((hit && hit[0]) === el) return;
    hide();
    el = hit && hit[0];
    if (!hit) return;
    timer = setTimeout(show, performance.now() - closed < 400 ? NEXT : REST, hit[1]);
  }
  /* the element under the pointer, since a switched-off button sends no events of its own */
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && !e.buttons) rest(find(document.elementFromPoint(e.clientX, e.clientY))); }, { passive: true, capture: true });
  document.documentElement.addEventListener("pointerleave", () => rest(null));
  addEventListener("focusin", (e) => {
    const hit = find(e.target);
    if (!hit) return;
    e.target.setAttribute("aria-description", words(...hit));
    if (e.target.matches(":focus-visible") && !e.target.matches("input,select")) rest(hit);
  });
  addEventListener("focusout", () => rest(null));
  /* once used, the card stays away until the pointer leaves the control */
  for (const t of ["pointerdown", "keydown", "wheel", "blur", "resize"]) addEventListener(t, hide, { passive: true, capture: true });
  document.addEventListener("scroll", hide, { passive: true, capture: true });
  /* the control may vanish under a resting pointer, or its words may change */
  setInterval(() => {
    if (!open) return;
    const hit = el.isConnected && el.getClientRects().length && !el.closest("[inert]") && find(el);
    if (!hit) return rest(null);
    const t = words(...hit);
    if (t !== text) { box.textContent = text = t; place(); }
  }, 300);
  return { find };
})();
