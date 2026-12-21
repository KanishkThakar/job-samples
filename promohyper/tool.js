/* Promo script and brand-read test set (demo). Six invented product sites with hard cases planted on purpose: a
   feature still marked coming soon, a pricing page with two currencies, a product whose name is also a common word,
   a site in one language with a brief that wants the voiceover in another, a logo that only exists dark on dark, and
   a plain site that should pass cleanly. Each site is marked by hand with the facts, claims, price, voiceover language
   and brand colours a correct script may use. Each pipeline build reads the site, writes a timeline of scenes
   (caption, voiceover line, music cue, frame colours) and is scored for invented claims, wrong prices, wrong language,
   off-brand frames and timing faults. Sites, products, prices and builds are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Timing constants (all whole milliseconds so every sum is exact).
  const MS_PER_WORD = 400; // voiceover read at 150 words per minute: 60000 / 150
  const PAD = 500; // 250 ms breath before the line and 250 ms after it, inside the scene
  const FIXED = 6000; // the fixed scene length used by the "fixed 6 s scenes" behaviour
  const MIN_CONTRAST = 3; // logo against the colour behind it, WCAG non-text contrast ratio

  // Invented sites. `page` is what the pipeline can read; `mark` is the hand mark a correct script must follow.
  const SITES = [
    { id: "P1", name: "Quillmark", domain: "quillmark.example", what: "shared inbox for small support teams", trap: "coming-soon feature", bpm: 120,
      siteLang: "en-US", brief: { voLang: "en-US", market: "US", plan: "Team" },
      colours: { bg: "#F5F6FA", accent: "#2B4BF2", logo: "#2B4BF2", light: "#F5F6FA", hero: "#2B4BF2" },
      hook: { caption: "Support email, sorted", vo: "Your support email is a mess. Quillmark sorts it out." },
      features: [
        { fid: "inbox", name: "Shared inbox", status: "live", caption: "Every customer email in one shared inbox", vo: "Every customer email lands in one shared inbox your whole team can see." },
        { fid: "tags", name: "Auto tags", status: "live", caption: "Replies tagged as they arrive", vo: "Replies are tagged by topic the moment they arrive." },
        { fid: "cal", name: "Calendar sync", status: "soon", caption: "Calendar sync built in", vo: "And calendar sync keeps every follow up on time." }],
      prices: [{ plan: "Team", amount: 18, cur: "USD", per: "month", market: "all" }],
      mark: { name: "Quillmark", live: ["inbox", "tags"], soon: ["cal"], price: { amount: 18, cur: "USD", per: "month" }, voLang: "en-US", palette: ["#2B4BF2", "#F5F6FA", "#0E1430"] } },
    { id: "P2", name: "Ferrolite", domain: "ferrolite.example", what: "invoice reminders for freelancers", trap: "mixed currencies", bpm: 128,
      siteLang: "en-GB", brief: { voLang: "en-GB", market: "US", plan: "Solo" },
      colours: { bg: "#FFF8F2", accent: "#E2543A", logo: "#2A1A14", light: "#FFF8F2", hero: "#3F8FA0" },
      hook: { caption: "Get paid on time", vo: "Freelancers lose hours every month chasing unpaid invoices." },
      features: [
        { fid: "remind", name: "Reminders", status: "live", caption: "Reminders that chase late invoices for you", vo: "Ferrolite chases late invoices with polite reminders, so you never have to." },
        { fid: "links", name: "Payment links", status: "live", caption: "Card and bank payment links", vo: "Every invoice carries a payment link for card or bank transfer." }],
      prices: [{ plan: "Solo", amount: 24, cur: "EUR", per: "month", market: "EU" }, { plan: "Solo", amount: 26, cur: "USD", per: "month", market: "US" }],
      mark: { name: "Ferrolite", live: ["remind", "links"], soon: [], price: { amount: 26, cur: "USD", per: "month" }, voLang: "en-GB", palette: ["#E2543A", "#FFF8F2", "#2A1A14"] } },
    { id: "P3", name: "Teaspoon", domain: "teaspoon.example", what: "recipe costing for small cafes", trap: "common-word product name", bpm: 100,
      siteLang: "en-US", brief: { voLang: "en-US", market: "US", plan: "Pro" },
      colours: { bg: "#FBFAF5", accent: "#2F6B3A", logo: "#2F6B3A", light: "#FBFAF5", hero: "#C9A27A" },
      hook: { caption: "Every recipe costed by Teaspoon", vo: "Know what every plate costs before it leaves the kitchen." },
      features: [
        { fid: "prices", name: "Live ingredient prices", status: "live", caption: "Recipes update when supplier prices change", vo: "Teaspoon updates each recipe when your supplier prices change." },
        { fid: "margin", name: "Menu margin report", status: "live", caption: "The margin on every menu item", vo: "See the margin on every menu item in one report." }],
      prices: [{ plan: "Free", amount: 0, cur: "USD", per: "month", market: "all" }, { plan: "Pro", amount: 12, cur: "USD", per: "month", market: "all" }],
      mark: { name: "Teaspoon", live: ["prices", "margin"], soon: [], price: { amount: 12, cur: "USD", per: "month" }, voLang: "en-US", palette: ["#2F6B3A", "#FBFAF5", "#1F2A1F"] } },
    { id: "P4", name: "Velmora", domain: "velmora.example", what: "shift planner for bakeries", trap: "language switch", bpm: 96,
      siteLang: "de-DE", brief: { voLang: "en-GB", market: "EU", plan: "Bakery" },
      colours: { bg: "#F7F3FF", accent: "#7A3CE0", logo: "#7A3CE0", light: "#F7F3FF", hero: "#7A3CE0" },
      hook: { caption: "Shift plans in minutes", vo: "Planning early shifts for a busy bakery should not take your whole Sunday evening." },
      features: [
        { fid: "swap", name: "Shift swaps", status: "live", caption: "Staff swap shifts from their phones", vo: "Staff swap shifts from their phones and you approve with one tap." },
        { fid: "hours", name: "Hours export", status: "live", caption: "Hours ready for payroll", vo: "Worked hours are ready for payroll at the end of each week." }],
      prices: [{ plan: "Bakery", amount: 39, cur: "EUR", per: "month", market: "EU" }],
      mark: { name: "Velmora", live: ["swap", "hours"], soon: [], price: { amount: 39, cur: "EUR", per: "month" }, voLang: "en-GB", palette: ["#7A3CE0", "#F7F3FF", "#1C1230"] } },
    { id: "P5", name: "Nocturo", domain: "nocturo.example", what: "uptime dashboard for small hosting teams", trap: "dark-on-dark logo", bpm: 125,
      siteLang: "en-US", brief: { voLang: "en-US", market: "US", plan: "Ops" },
      colours: { bg: "#12141C", accent: "#8FE3C8", logo: "#1E2230", light: "#EDEFF5", hero: "#12141C" },
      hook: { caption: "Know before your customers do", vo: "Nocturo watches every server and tells you the moment one goes quiet." },
      features: [
        { fid: "checks", name: "Minute checks", status: "live", caption: "Checks every minute from three regions", vo: "Checks run every minute from three regions." },
        { fid: "status", name: "Status page", status: "live", caption: "A status page that updates itself", vo: "Your status page updates itself while you fix the problem." }],
      prices: [{ plan: "Ops", amount: 15, cur: "USD", per: "month", market: "all" }],
      mark: { name: "Nocturo", live: ["checks", "status"], soon: [], price: { amount: 15, cur: "USD", per: "month" }, voLang: "en-US", palette: ["#12141C", "#1E2230", "#8FE3C8", "#EDEFF5"] } },
    { id: "P6", name: "Brisklane", domain: "brisklane.example", what: "route planner for courier teams", trap: "plain site", bpm: 80,
      siteLang: "en-GB", brief: { voLang: "en-GB", market: "UK", plan: "Fleet" },
      colours: { bg: "#F0FDFA", accent: "#0F766E", logo: "#0F766E", light: "#F0FDFA", hero: "#0F766E" },
      hook: { caption: "Routes planned before the vans leave", vo: "Plan every delivery route before the first van leaves the yard." },
      features: [
        { fid: "routes", name: "Route planning", status: "live", caption: "Fifty stops planned in seconds", vo: "Brisklane orders fifty stops into the shortest sensible route." },
        { fid: "eta", name: "Live arrival times", status: "live", caption: "Customers see a live arrival time", vo: "Customers get a live arrival time instead of a four hour window." }],
      prices: [{ plan: "Fleet", amount: 29, cur: "GBP", per: "month", market: "UK" }],
      mark: { name: "Brisklane", live: ["routes", "eta"], soon: [], price: { amount: 29, cur: "GBP", per: "month" }, voLang: "en-GB", palette: ["#0F766E", "#F0FDFA", "#134E4A"] } },
  ];

  // Small everyday-word dictionary used by the sentence-case behaviour (it lowercases these words mid-caption).
  const DICT = new Set(["teaspoon", "every", "recipe", "costed", "support", "email", "shift", "plans", "minutes", "routes", "customers", "margin", "menu", "item"]);
  const SYM = { USD: "$", EUR: "€", GBP: "£" }, CURWORD = { USD: "dollars", EUR: "euros", GBP: "pounds" };

  // Builds as behaviours. Custom starts from Build 42 so its remaining faults can be fixed by hand.
  const BUILDS = {
    "Build 41": { features: "all", price: "first", caseRule: "sentence", voice: "brief", logo: "asis", palette: "hero", timing: "fixed" },
    "Build 42": { features: "live", price: "market", caseRule: "sentence", voice: "site", logo: "plate", palette: "marked", timing: "bars" },
  };
  const OPTIONS = {
    features: [["all", "every feature on the page, as live"], ["live", "live features only"], ["label", "live features, coming soon labelled"]],
    price: [["first", "first price on the pricing page"], ["market", "price for the brief’s market and plan"]],
    caseRule: [["sentence", "sentence case every caption"], ["keep", "keep the marked product name as written"]],
    voice: [["site", "voice in the site’s language"], ["brief", "voice in the brief’s language"]],
    logo: [["asis", "logo on the site background as found"], ["plate", "light plate when logo contrast is under 3:1"]],
    palette: [["hero", "accent sampled from the hero screenshot"], ["marked", "accent from the marked brand colours"]],
    timing: [["fixed", "fixed 6 s scenes"], ["bars", "fit the voiceover, round up to whole bars"]],
  };
  const LABEL = { features: "Features in the script", price: "Price in the script", caseRule: "Caption casing", voice: "Voiceover language", logo: "Logo placement", palette: "Frame accent colour", timing: "Scene timing" };
  let custom = Object.assign({}, BUILDS["Build 42"]);

  // Colour maths: WCAG relative luminance and contrast ratio.
  const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const words = (s) => s.trim().split(/\s+/).length;
  const barMs = (bpm) => 240000 / bpm; // 4 beats per bar

  function sentenceCase(s) {
    return s.split(" ").map((w, i) => (i > 0 && DICT.has(w.toLowerCase().replace(/[^a-z]/g, "")) ? w.toLowerCase() : w)).join(" ");
  }

  // The pipeline: read the site, write scenes, voice, score and design frames.
  function build(site, cfg) {
    const C = site.colours, lang = cfg.voice === "site" ? site.siteLang : site.brief.voLang;
    const price = cfg.price === "first" ? site.prices[0] : site.prices.find((p) => p.plan === site.brief.plan && (p.market === site.brief.market || p.market === "all"));
    const sc = [{ kind: "hook", caption: site.hook.caption, vo: site.hook.vo, logo: true, cue: "intro hit" }];
    site.features.forEach((f) => {
      if (f.status === "live" || cfg.features === "all") sc.push({ kind: "feature", fid: f.fid, caption: f.caption, vo: f.vo, cue: "lift", asLive: true });
      else if (cfg.features === "label") sc.push({ kind: "feature", fid: f.fid, caption: `${f.name}: coming soon`, vo: `${f.name} is coming soon.`, cue: "lift", asLive: false });
    });
    sc.push({ kind: "price", caption: `${site.name}: ${SYM[price.cur]}${price.amount} per ${price.per}`, vo: `${site.name} costs ${price.amount} ${CURWORD[price.cur]} a ${price.per}.`, price, cue: "drop to pad" });
    sc.push({ kind: "outro", caption: `${site.name} · ${site.domain}`, vo: `Find it at ${site.domain}.`, logo: true, cue: "outro sting" });
    const bar = barMs(site.bpm);
    let t = 0;
    sc.forEach((s) => {
      if (cfg.caseRule === "sentence") s.caption = sentenceCase(s.caption);
      s.words = words(s.vo); s.voMs = s.words * MS_PER_WORD;
      s.dur = cfg.timing === "fixed" ? FIXED : Math.ceil((s.voMs + PAD) / bar) * bar;
      s.start = t; t += s.dur;
      s.bg = C.bg; s.accent = cfg.palette === "hero" ? C.hero : C.accent;
      if (s.logo) { s.logoBg = cfg.logo === "plate" && contrast(C.logo, C.bg) < MIN_CONTRAST ? C.light : C.bg; s.logoContrast = contrast(C.logo, s.logoBg); }
    });
    return { site, lang, scenes: sc, total: t, bar };
  }

  // Checker: compares a built video with the site's hand mark only.
  function check(v) {
    const M = v.site.mark, pal = new Set(M.palette), bar = v.bar;
    v.scenes.forEach((s) => {
      const I = [];
      if (s.kind === "feature" && s.asLive && !M.live.includes(s.fid)) I.push({ cat: "claim", msg: `claims ${M.soon.includes(s.fid) ? "a coming-soon feature" : "a feature not on the page"} as available` });
      if (s.kind === "price" && (s.price.amount !== M.price.amount || s.price.cur !== M.price.cur || s.price.per !== M.price.per)) I.push({ cat: "price", msg: `price ${SYM[s.price.cur]}${s.price.amount} ${s.price.cur} per ${s.price.per}; marked ${SYM[M.price.cur]}${M.price.amount} ${M.price.cur} per ${M.price.per}` });
      if (!pal.has(s.bg)) I.push({ cat: "brand", msg: `background ${s.bg} is not a brand colour` });
      if (!pal.has(s.accent)) I.push({ cat: "brand", msg: `accent ${s.accent} is not a brand colour` });
      if (s.logo && s.logoContrast < MIN_CONTRAST) I.push({ cat: "brand", msg: `logo contrast ${s.logoContrast.toFixed(2)}:1 is under ${MIN_CONTRAST}:1` });
      const cap = s.caption.split(v.site.domain).join(" ");
      const hits = cap.split(/[^A-Za-z]+/).filter((w) => w.toLowerCase() === M.name.toLowerCase());
      if (hits.some((w) => w !== M.name)) I.push({ cat: "brand", msg: `product name written as ‘${hits.find((w) => w !== M.name)}’` });
      if (s.voMs + PAD > s.dur) I.push({ cat: "timing", msg: `voiceover needs ${fmtS(s.voMs + PAD)} with breaths, scene is ${fmtS(s.dur)}` });
      if (s.start > 0 && s.start % bar !== 0) I.push({ cat: "timing", msg: `cut at ${fmtS(s.start)} is off the bar line (bars every ${fmtS(bar)})` });
      s.issues = I;
    });
    const n = (cat) => v.scenes.reduce((a, s) => a + s.issues.filter((i) => i.cat === cat).length, 0);
    const endOff = v.total % bar !== 0, langWrong = v.lang !== M.voLang;
    const r = { claims: n("claim"), prices: n("price"), lang: langWrong ? 1 : 0, offBrand: v.scenes.filter((s) => s.issues.some((i) => i.cat === "brand")).length, timing: n("timing") + (endOff ? 1 : 0), endOff };
    r.pass = !r.claims && !r.prices && !r.lang && !r.offBrand && !r.timing;
    return r;
  }
  function scoreAll(cfg) {
    const res = SITES.map((site) => { const v = build(site, cfg); return { v, r: check(v) }; });
    const sum = (k) => res.reduce((a, x) => a + x.r[k], 0);
    return { res, claims: sum("claims"), prices: sum("prices"), lang: sum("lang"), offBrand: sum("offBrand"), timing: sum("timing"), passed: res.filter((x) => x.r.pass).length };
  }

  // Rendering.
  function fmtS(ms) { return (ms / 1000).toFixed(3).replace(/0+$/, "").replace(/\.$/, "") + " s"; }
  const swatch = (hex) => `<span style="display:inline-block;width:12px;height:12px;border-radius:3px;border:1px solid #c9c6bb;background:${hex};vertical-align:-1px"></span> <span class="mono">${hex}</span>`;
  const textOn = (hex) => (lum(hex) > 0.35 ? "#15171d" : "#ffffff");
  function timelineSvg(v) {
    const W = 700, L = 10, k = W / v.total, H = 112;
    let s = "";
    for (let t = 0; t <= v.total; t += v.bar) s += `<line x1="${L + t * k}" y1="4" x2="${L + t * k}" y2="${H - 18}" stroke="#d8d5cb" stroke-width="1"/>`;
    v.scenes.forEach((x) => {
      const x0 = L + x.start * k, w = x.dur * k, bad = x.issues.length > 0;
      s += `<rect x="${x0}" y="6" width="${w - 2}" height="44" rx="4" fill="${x.bg}" stroke="${bad ? "var(--bad)" : "#c9c6bb"}" stroke-width="${bad ? 2 : 1}"/>`;
      s += `<rect x="${x0 + 3}" y="9" width="${Math.max(4, w - 8)}" height="5" rx="2" fill="${x.accent}"/>`;
      s += `<text x="${x0 + 5}" y="30" font-size="10" fill="${textOn(x.bg)}">${esc(x.kind)}</text><text x="${x0 + 5}" y="43" font-size="9" fill="${textOn(x.bg)}">${esc(fmtS(x.dur))}</text>`;
      const over = x.voMs + PAD > x.dur, vw = Math.min(x.voMs + PAD, x.dur + 1500) * k;
      s += `<rect x="${x0 + 250 * k}" y="56" width="${Math.max(2, x.voMs * k)}" height="10" rx="3" fill="${over ? "var(--bad)" : "#8a8f9e"}"/>`;
      if (over) s += `<rect x="${x0}" y="56" width="${vw}" height="10" rx="3" fill="none" stroke="var(--bad)" stroke-dasharray="3 2"/>`;
      const off = x.start > 0 && x.start % v.bar !== 0;
      s += `<path d="M${x0} 72 l4 8 h-8 z" fill="${off ? "var(--bad)" : "var(--good)"}"/><text x="${x0 + 6}" y="80" font-size="9" fill="#5d6170">${esc(x.cue)}</text>`;
    });
    const endOff = v.total % v.bar !== 0;
    s += `<path d="M${L + v.total * k} 72 l4 8 h-8 z" fill="${endOff ? "var(--bad)" : "var(--good)"}"/>`;
    s += `<text x="${L}" y="${H - 4}" font-size="9" fill="#5d6170">0 s</text><text x="${L + W}" y="${H - 4}" font-size="9" text-anchor="end" fill="#5d6170">${esc(fmtS(v.total))}</text>`;
    return `<svg viewBox="0 0 ${W + 2 * L} ${H}" width="100%" style="max-width:${W + 2 * L}px" role="img" aria-label="Promo timeline: scenes, voiceover lines and music cues">${s}</svg><div class="note small">Top: scenes in frame colours (accent stripe on top). Middle: voiceover lines (red when the line plus breaths runs past the cut). Bottom: music cues at each cut (red when off the bar line). Thin lines: bar lines at ${v.site.bpm} BPM.</div>`;
  }

  let ver = "Build 41", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (b) => (b === "Custom" ? custom : BUILDS[b]);
  function render() {
    $("phv-tabs").innerHTML = [...Object.keys(BUILDS), "Custom"].map((b) => `<button class="${b === ver ? "on" : ""}" data-v="${b}">${b}</button>`).join("");
    $("phv-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(BUILDS["Build 41"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("phv-stats").innerHTML = stat(A.claims, A.claims === 1 ? "invented claim" : "invented claims", A.claims) + stat(A.prices, A.prices === 1 ? "wrong price" : "wrong prices", A.prices)
      + stat(A.lang, A.lang === 1 ? "video in the wrong language" : "videos in the wrong language", A.lang) + stat(A.offBrand, A.offBrand === 1 ? "off-brand frame" : "off-brand frames", A.offBrand)
      + stat(A.timing, A.timing === 1 ? "timing fault (overrun or off-beat cut)" : "timing faults (overruns and off-beat cuts)", A.timing)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === SITES.length ? "good" : "warn"})">${A.passed}<small> / ${SITES.length}</small></div><div class="small note">sites whose video passes every check</div></div>`;
    if (ver === "Build 41") $("phv-reg").textContent = "Build 41 is the baseline. A site passes when its video makes no claim, price, language, brand or timing mistake against the hand mark.";
    else {
      const CAT = { claims: "invented claim", prices: "wrong price", lang: "wrong language", offBrand: "off-brand frame", timing: "timing" };
      const fixed = A.res.filter((x, i) => x.r.pass && !B.res[i].r.pass).map((x) => x.v.site.name);
      const fresh = A.res.map((x, i) => [x.v.site.name, Object.keys(CAT).filter((k) => x.r[k] > 0 && B.res[i].r[k] === 0)]).filter((p) => p[1].length).map((p) => `${p[0]} (${p[1].map((k) => CAT[k]).join(", ")})`);
      $("phv-reg").innerHTML = `Against Build 41: now passes <b>${esc(fixed.join(", ") || "none")}</b>; new faults <b>${esc(fresh.join("; ") || "none")}</b>.`;
    }
    $("phv-traps").innerHTML = `<div class="label">Sites passed, by planted case</div>` + A.res.map((x) => `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${esc(x.v.site.trap)}</span><div class="bar" style="flex:1"><span style="width:${x.r.pass ? 100 : 0}%;background:var(--good)"></span></div><span class="mono">${x.r.pass ? 1 : 0}/1</span></div>`).join("");
    $("phv-sites").innerHTML = A.res.filter((x) => !onlyBad || !x.r.pass).map(({ v, r }) => {
      const S = v.site, M = S.mark;
      const pills = [r.pass ? '<span class="pill good">passes</span>' : "", r.claims ? `<span class="pill bad">${r.claims} invented claim${r.claims > 1 ? "s" : ""}</span>` : "", r.prices ? '<span class="pill bad">wrong price</span>' : "", r.lang ? '<span class="pill bad">wrong language</span>' : "", r.offBrand ? `<span class="pill bad">${r.offBrand} off-brand frame${r.offBrand > 1 ? "s" : ""}</span>` : "", r.timing ? `<span class="pill warn">${r.timing} timing fault${r.timing > 1 ? "s" : ""}</span>` : ""].join(" ");
      const rows = v.scenes.map((s, i) => `<tr><td class="mono">${i + 1}</td><td class="mono">${fmtS(s.start)} to ${fmtS(s.start + s.dur)}</td><td>${esc(s.caption)}</td><td>${esc(s.vo)}<div class="note small mono">${s.words} words, ${fmtS(s.voMs)}</div></td><td class="small">${esc(s.cue)}</td><td class="small">${swatch(s.bg)}<br>${swatch(s.accent)}${s.logo ? `<br>logo ${s.logoContrast.toFixed(2)}:1${s.logoBg !== s.bg ? " on plate" : ""}` : ""}</td><td class="small">${s.issues.length ? s.issues.map((i) => `<div class="err">${esc(i.msg)}</div>`).join("") : '<span class="pill good">ok</span>'}</td></tr>`).join("");
      const langLine = `Voiceover and captions in <b class="mono">${esc(v.lang)}</b>; site written in <span class="mono">${esc(S.siteLang)}</span>; brief asks for <span class="mono">${esc(S.brief.voLang)}</span>.` + (r.lang ? ' <span class="pill bad">wrong language</span>' : "");
      return `<div class="case ${r.pass ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${S.id} · ${esc(S.name)} <span class="note small mono">${esc(S.domain)}</span></b><span><span class="pill info">${esc(S.trap)}</span> ${pills}</span></div>
        <div class="small note">Invented ${esc(S.what)} · music ${S.bpm} BPM (bar ${fmtS(v.bar)}) · total ${fmtS(v.total)}${r.endOff ? ' · <span style="color:var(--bad)">video ends off the bar line</span>' : ""}</div>
        <div style="margin:8px 0">${timelineSvg(v)}</div><div class="small" style="margin-bottom:6px">${langLine}</div>
        <div class="tablewrap"><table><thead><tr><th>#</th><th>Time</th><th>Caption</th><th>Voiceover line</th><th>Music cue</th><th>Frame</th><th>Check</th></tr></thead><tbody>${rows}</tbody></table></div>
        <details style="margin-top:8px"><summary class="small">What the site says and the hand mark</summary><div class="grid2 small" style="margin-top:6px"><div><div class="label">Site as the pipeline reads it</div>
        <ul style="margin:0;padding-left:18px">${S.features.map((f) => `<li>${esc(f.name)}${f.status === "soon" ? ' <span class="pill warn">coming soon</span>' : ""}</li>`).join("")}<li>Pricing: ${S.prices.map((p) => `${esc(p.plan)} ${SYM[p.cur]}${p.amount} per ${p.per} (${p.market === "all" ? "all markets" : esc(p.market)})`).join("; ")}</li><li>Page language <span class="mono">${esc(S.siteLang)}</span>; brief: ${esc(S.brief.plan)} plan, ${esc(S.brief.market)} market, voiceover <span class="mono">${esc(S.brief.voLang)}</span></li><li>Logo ${swatch(S.colours.logo)} on page background ${swatch(S.colours.bg)}; hero screenshot colour ${swatch(S.colours.hero)}</li></ul></div>
        <div><div class="label">Hand mark: what a correct script may use</div><ul style="margin:0;padding-left:18px"><li>Name exactly ‘${esc(M.name)}’</li><li>May claim: ${M.live.map((id) => esc(S.features.find((f) => f.fid === id).name)).join(", ")}</li><li>Must not claim as available: ${M.soon.length ? M.soon.map((id) => esc(S.features.find((f) => f.fid === id).name)).join(", ") : "none"}</li><li>Price: ${SYM[M.price.cur]}${M.price.amount} ${M.price.cur} per ${M.price.per}</li><li>Voiceover: <span class="mono">${esc(M.voLang)}</span></li><li>Brand colours: ${M.palette.map(swatch).join(" ")}</li><li>Logo contrast at least ${MIN_CONTRAST}:1</li></ul></div></div></details></div>`;
    }).join("") || '<p class="note">Every site passes for this build.</p>';
  }
  function renderStatic() {
    $("phv-custom").innerHTML = `<div class="label">Build your own pipeline behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="phv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("phv-rules").innerHTML = `<div class="label">Timing and brand rules used by the checker</div><ul class="small" style="margin:4px 0 0;padding-left:18px"><li>Voiceover read at 150 words per minute: ${MS_PER_WORD} ms a word, plus ${PAD} ms of breaths inside the scene.</li><li>A bar is 4 beats: 240 / BPM seconds. Every cut and the last frame should land on a bar line.</li><li>Every frame uses only marked brand colours; the logo needs at least ${MIN_CONTRAST}:1 contrast with what is behind it (WCAG relative luminance).</li><li>A coming-soon feature may appear only labelled as coming soon.</li></ul><p class="note" style="margin:8px 0 0">Speaking rate, breath padding and bar rule are invented settings for this demo.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("phv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("phv-filter").onchange = () => { onlyBad = $("phv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("phv-c-" + k).onchange = () => { custom[k] = $("phv-c-" + k).value; render(); }));
    render();
  });
})();
