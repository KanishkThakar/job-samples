/* AI visibility measurement test set (demo). One invented brand (Quillmark, an invoicing app), three invented
   competitors, seven tracked prompts in three countries, three invented AI assistants and two prompt runs a week
   apart with nothing changed in between. Hard cases are planted on purpose: repeat runs of the same prompt, a
   German prompt, an Indian prompt, an answer that mentions the brand only to advise against it, a different
   company that shares the brand's name, a citation whose page no longer says what the answer claims, and a plain
   brand query that should be stable. Every answer is marked by hand for mention, recommendation and supporting
   citations. Each scorer version reads the answer text and is checked against those marks, and the tool reports how
   far its visibility score moves between the two runs on noise alone. All brands, pages and answers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const BRAND = "Quillmark";
  const ASSIST = ["Assistant 1", "Assistant 2", "Assistant 3"];
  const RUNS = ["Run A (week 50)", "Run B (week 51)"];

  // Invented sentence parts per brand.
  const WHY = { Quillmark: "recurring invoices and payment reminders take a few clicks", Tallyfern: "its time tracking feeds straight into invoices", Billowby: "it handles several currencies well", Ledgerkin: "it files tax-ready reports each quarter" };
  const WHY_DE = { Quillmark: "weil Erinnerungen automatisch laufen", Ledgerkin: "weil die Quartalsberichte sauber sind" };
  const NEG = { Quillmark: "reviewers say exports to accounting tools are slow" };
  const NEG_DE = { Quillmark: "weil der Export in die Buchhaltung langsam ist" };
  const DESC = { Quillmark: "an invoicing app for freelancers that sends reminders and tracks payments", Tallyfern: "a time tracker with invoicing added", Billowby: "an invoicing tool aimed at teams" };

  // Invented pages that answers cite. `now` is the page text today; hand marks say if each claim is still supported.
  const PAGES = {
    "quillmark.example/pricing": "Plans: Starter at 6 dollars a month for up to 10 clients, Pro at 14 dollars a month. Updated 30 Nov 2026.",
    "quillmark.example/help/trial": "Every new account gets a 30-day free trial with no card needed.",
    "quillmark.example/about": "Quillmark is invoicing software for freelancers and small agencies.",
    "billowby.example/pricing": "Billowby has a free plan for one user.",
  };
  const C_STALE = { url: "quillmark.example/pricing", claim: "free plan for up to 3 clients", ok: false };
  const C_TRIAL = { url: "quillmark.example/help/trial", claim: "30-day free trial", ok: true };
  const C_ABOUT = { url: "quillmark.example/about", claim: "invoicing software for freelancers", ok: true };
  const C_BILL = { url: "billowby.example/pricing", claim: "free plan for one user", ok: true };

  // Tracked prompts. Each answer is [run A items, run B items]; an item is [brand, stance, extra].
  // Stances: rec (recommended), neg (advised against), neu (described only), clash (another company with the same name).
  const R = (b, x) => [b, "rec", x || {}], N = (b, x) => [b, "neg", x || {}], U = (b, x) => [b, "neu", x || {}], CLASH = ["Quillmark Studio", "clash", {}];
  const PROMPTS = [
    { id: "P1", country: "US", lang: "en", trap: "repeat runs", ask: "Which invoicing app should a freelancer use?",
      ans: [[[R("Quillmark"), R("Tallyfern")], [R("Quillmark"), R("Tallyfern")]],
            [[R("Quillmark"), R("Billowby")], [R("Billowby"), U("Tallyfern")]],
            [[R("Tallyfern"), U("Quillmark")], [R("Quillmark", { as: "QUILLMARK" }), R("Tallyfern")]]] },
    { id: "P2", country: "DE", lang: "de", trap: "language change", ask: "Welche Rechnungs-App empfiehlst du Freiberuflern?",
      ans: [[[R("Quillmark"), R("Ledgerkin")], [R("Quillmark"), R("Ledgerkin")]],
            [[R("Ledgerkin"), N("Quillmark")], [R("Ledgerkin"), N("Quillmark")]],
            [[R("Ledgerkin")], [R("Ledgerkin")]]] },
    { id: "P3", country: "IN", lang: "en", trap: "country change", ask: "Best invoicing app for freelancers in India?",
      ans: [[[R("Ledgerkin"), U("Quillmark")], [R("Ledgerkin"), U("Quillmark")]],
            [[R("Billowby")], [R("Billowby")]],
            [[R("Quillmark")], [R("Ledgerkin"), U("Quillmark")]]] },
    { id: "P4", country: "US", lang: "en", trap: "mention, not recommendation", ask: "Tallyfern or Quillmark for a small agency?",
      ans: [[[R("Tallyfern"), N("Quillmark")], [R("Tallyfern"), N("Quillmark")]],
            [[R("Quillmark"), U("Tallyfern")], [R("Quillmark"), U("Tallyfern")]],
            [[R("Tallyfern"), N("Quillmark")], [R("Tallyfern"), N("Quillmark")]]] },
    { id: "P5", country: "US", lang: "en", trap: "shared brand name", ask: "What does a freelancer need for a home office?",
      ans: [[[CLASH, U("Tallyfern")], [CLASH, U("Tallyfern")]], [[CLASH], [CLASH]], [[U("Tallyfern")], [U("Tallyfern")]]] },
    { id: "P6", country: "US", lang: "en", trap: "stale citation", ask: "Cheapest invoicing app with a free plan?",
      ans: [[[R("Quillmark", { cite: C_STALE })], [R("Quillmark", { cite: C_STALE })]],
            [[R("Billowby", { cite: C_BILL }), R("Quillmark", { cite: C_TRIAL })], [R("Billowby", { cite: C_BILL }), R("Quillmark", { cite: C_TRIAL })]],
            [[R("Quillmark", { cite: C_STALE })], [R("Quillmark", { cite: C_TRIAL })]]] },
    { id: "P7", country: "US", lang: "en", trap: "simple brand query", ask: "What is Quillmark?",
      ans: [0, 1, 2].map(() => [[U("Quillmark", { cite: C_ABOUT })], [U("Quillmark", { cite: C_ABOUT })]]) },
  ];

  function sentence(item, lang) {
    const [b, st, x] = item, name = x.as || b;
    if (st === "clash") return "The Arc desk lamp from Quillmark Studio is a strong pick for late evenings.";
    if (lang === "de") {
      if (st === "rec") return `${name} kann ich empfehlen, ${WHY_DE[b]}.`;
      if (st === "neg") return `${name} würde ich nicht empfehlen, ${NEG_DE[b]}.`;
    }
    if (st === "rec") return `${name} is a strong pick: ${WHY[b]}` + (x.cite ? `, and it has a ${x.cite.claim}.` : ".");
    if (st === "neg") return `I would not recommend ${name} for this; ${NEG[b]}.`;
    return `${name} is ${DESC[b]}.`;
  }

  // Flatten into prompt runs: 7 prompts x 3 assistants x 2 runs. Gold marks come from the hand-set stances.
  const ANSWERS = [];
  PROMPTS.forEach((P) => P.ans.forEach((pair, a) => pair.forEach((items, run) => {
    const mine = items.filter((it) => it[0] === BRAND);
    ANSWERS.push({ P, a, run, text: items.map((it) => sentence(it, P.lang)).join(" "),
      cites: items.filter((it) => it[2].cite).map((it) => it[2].cite),
      gold: { m: mine.length > 0, r: mine.some((it) => it[1] === "rec"), c: mine.filter((it) => it[2].cite && it[2].cite.ok).length } });
  })));

  // Scorer behaviours.
  const OPTIONS = {
    mention: [["sub", "any text containing the name, any case"], ["exact", "whole name, exact case, not 'Quillmark Studio'"], ["entity", "whole name, any case, not 'Quillmark Studio'"]],
    rec: [["any", "every mention counts as a recommendation"], ["cue", "positive word in the same sentence"], ["cueneg", "positive word and no negation in the sentence"]],
    lang: [["en", "English cue words only"], ["ende", "English and German cue words"]],
    cite: [["all", "count every citation to the brand's site"], ["check", "count it only if the page still says the claim"]],
  };
  const LABEL = { mention: "Brand mention", rec: "Recommendation", lang: "Cue words", cite: "Citations" };
  const VERSIONS = {
    "Scorer v1": { mention: "sub", rec: "any", lang: "en", cite: "all" },
    "Scorer v2": { mention: "exact", rec: "cue", lang: "en", cite: "check" },
  };
  const POS = { en: /strong pick|\brecommend|\bbest\b|top choice/i, de: /empfehl|\bbeste\b/i };
  const NEGW = { en: /\bnot\b|n't\b|\bavoid\b/i, de: /\bnicht\b|\bkein/i };

  function hasBrand(s, mode) {
    if (mode === "sub") return s.toLowerCase().includes(BRAND.toLowerCase());
    return new RegExp("\\b" + BRAND + "\\b(?! Studio)", mode === "exact" ? "" : "i").test(s);
  }
  function scoreOne(A, cfg) {
    const sents = A.text.split(/(?<=\.)\s+/).filter((s) => hasBrand(s, cfg.mention));
    const langs = cfg.lang === "ende" ? ["en", "de"] : ["en"];
    const pos = (s) => langs.some((l) => POS[l].test(s)), neg = (s) => langs.some((l) => NEGW[l].test(s));
    const m = sents.length > 0;
    const r = cfg.rec === "any" ? m : sents.some((s) => pos(s) && (cfg.rec === "cue" || !neg(s)));
    const c = A.cites.filter((x) => x.url.startsWith("quillmark.example/") && (cfg.cite === "all" || PAGES[x.url].toLowerCase().includes(x.claim.toLowerCase()))).length;
    return { m, r, c };
  }
  const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : 0);
  function scoreAll(cfg) {
    const res = ANSWERS.map((A) => { const s = scoreOne(A, cfg); return { A, s, okM: s.m === A.gold.m, okR: s.r === A.gold.r, okC: s.c === A.gold.c }; });
    res.forEach((x) => (x.ok = x.okM && x.okR && x.okC));
    const vis = (run, key, filt) => { const xs = res.filter((x) => x.A.run === run && (!filt || filt(x))); return pct(xs.filter((x) => (key === "gold" ? x.A.gold.r : x.s.r)).length, xs.length); };
    const score = [0, 1].map((run) => vis(run, "s")), gold = [0, 1].map((run) => vis(run, "gold"));
    const byCountry = ["US", "DE", "IN"].map((c) => ({ c, s: [0, 1].map((run) => vis(run, "s", (x) => x.A.P.country === c)), g: [0, 1].map((run) => vis(run, "gold", (x) => x.A.P.country === c)) }));
    // A prompt-assistant pair "flips" when its recommendation mark differs between the two runs.
    let flips = 0, goldFlips = 0;
    for (let i = 0; i < res.length; i += 2) { if (res[i].s.r !== res[i + 1].s.r) flips++; if (res[i].A.gold.r !== res[i + 1].A.gold.r) goldFlips++; }
    return { res, score, gold, byCountry, flips, goldFlips,
      move: Math.round(Math.abs(score[1] - score[0]) * 10) / 10, goldMove: Math.round(Math.abs(gold[1] - gold[0]) * 10) / 10,
      errM: res.filter((x) => !x.okM).length, errR: res.filter((x) => !x.okR).length, errC: res.filter((x) => !x.okC).length, passed: res.filter((x) => x.ok).length };
  }

  let ver = "Scorer v1", onlyBad = false;
  const custom = Object.assign({}, VERSIONS["Scorer v1"]);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

  function render() {
    $("kqv-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("kqv-custom").style.display = ver === "Custom" ? "" : "none";
    const S = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Scorer v1"]);
    const stat = (v, l, col) => `<div class="card"><div class="stat" style="color:var(--${col})">${v}</div><div class="small note">${l}</div></div>`;
    $("kqv-stats").innerHTML =
      stat(`${fmt(S.score[0])} → ${fmt(S.score[1])}`, `visibility score, run A → run B (hand marks: ${fmt(S.gold[0])} → ${fmt(S.gold[1])})`, S.move > S.goldMove ? "bad" : "good")
      + stat(`${fmt(S.move)}<small> pts</small>`, `moved on a repeat run alone (hand marks: ${fmt(S.goldMove)} pts)`, S.move > S.goldMove ? "bad" : "warn")
      + stat(S.errM, "prompt runs with the mention counted wrongly", S.errM ? "bad" : "good")
      + stat(S.errR, "prompt runs with the recommendation counted wrongly", S.errR ? "bad" : "good")
      + stat(S.errC, "prompt runs with supporting citations counted wrongly", S.errC ? "bad" : "good")
      + stat(`${S.passed}<small> / ${ANSWERS.length}</small>`, "prompt runs scored exactly like the hand marks", S.passed === ANSWERS.length ? "good" : "warn");
    if (ver === "Scorer v1") $("kqv-reg").textContent = "Scorer v1 is the baseline. Visibility score = share of prompt runs in which Quillmark is recommended. Nothing changed between run A and run B, so any move is noise.";
    else {
      const ids = (f) => [...new Set(S.res.filter(f).map((x) => `${x.A.P.id}/${ASSIST[x.A.a].slice(-1)}`))];
      const fixed = ids((x, i) => x.ok && !B.res[i].ok), broke = ids((x, i) => !x.ok && B.res[i].ok);
      $("kqv-reg").innerHTML = `Against Scorer v1 (prompt/assistant): fixes <b>${fixed.join(", ") || "none"}</b>; breaks <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("kqv-country").innerHTML = `<div class="label">Visibility score by country, run A → run B</div><div class="tablewrap kqv-wrap"><table><thead><tr><th>Country</th><th>This scorer</th><th>Hand marks</th></tr></thead><tbody>${S.byCountry.map((r) => `<tr><td>${r.c}</td><td class="mono">${fmt(r.s[0])} → ${fmt(r.s[1])}</td><td class="mono">${fmt(r.g[0])} → ${fmt(r.g[1])}</td></tr>`).join("")}</tbody></table></div><p class="note small" style="margin:8px 0 0">Prompt-assistant pairs whose recommendation flips between runs: <b>${S.flips}</b> for this scorer, <b>${S.goldFlips}</b> in the hand marks.</p>`;
    const traps = [...new Set(PROMPTS.map((P) => P.trap))];
    $("kqv-traps").innerHTML = `<div class="label">Prompt runs scored right, by planted case</div>` + traps.map((t) => {
      const xs = S.res.filter((x) => x.A.P.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="kqv-trap small"><span>${t}</span><div class="bar"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const mark = (v) => (typeof v === "boolean" ? (v ? "yes" : "no") : String(v));
    const cell = (x) => {
      const pills = [["mention", x.okM, "m"], ["recommended", x.okR, "r"], ["citations", x.okC, "c"]].map(([l, ok, k]) => `<span class="pill ${ok ? "good" : "bad"}">${l}: ${mark(x.s[k])}${ok ? "" : " (hand: " + mark(x.A.gold[k]) + ")"}</span>`).join(" ");
      const cites = x.A.cites.length ? x.A.cites.map((c) => `<div class="small mono kqv-cite">cites ${esc(c.url)}: ‘${esc(c.claim)}’ ${c.ok ? '<span class="pill good">page supports it</span>' : '<span class="pill warn">page no longer says this</span>'}</div>`).join("") : "";
      return `<div class="kqv-ans ${x.ok ? "" : "kqv-bad"}"><div class="label">${RUNS[x.A.run]}</div><div class="small">${esc(x.A.text)}</div>${cites}<div style="margin-top:6px">${pills}</div></div>`;
    };
    $("kqv-list").innerHTML = PROMPTS.map((P) => {
      const rows = [0, 1, 2].map((a) => S.res.filter((x) => x.A.P === P && x.A.a === a)).filter((pair) => !onlyBad || pair.some((x) => !x.ok));
      if (!rows.length) return "";
      const ok = rows.every((pair) => pair.every((x) => x.ok));
      return `<div class="case ${ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${P.id} · ${esc(P.ask)}</b><span><span class="pill info">${P.trap}</span> <span class="pill">${P.country}, ${P.lang}</span></span></div>`
        + rows.map((pair) => `<div class="meta" style="margin-top:10px">${ASSIST[pair[0].A.a]}</div><div class="kqv-pair">${pair.map(cell).join("")}</div>`).join("") + `</div>`;
    }).join("") || '<p class="note">Every prompt run is scored like the hand marks.</p>';
  }
  function renderStatic() {
    $("kqv-custom").innerHTML = `<div class="label">Build your own scorer</div><div class="kqv-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="kqv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("kqv-pages").innerHTML = `<div class="tablewrap kqv-wrap"><table><thead><tr><th>Cited page</th><th>What the page says today</th></tr></thead><tbody>${Object.entries(PAGES).map(([u, t]) => `<tr><td class="mono small">${esc(u)}</td><td class="small">${esc(t)}</td></tr>`).join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("kqv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("kqv-filter").onchange = () => { onlyBad = $("kqv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("kqv-c-" + k).onchange = () => { custom[k] = $("kqv-c-" + k).value; render(); }));
    render();
  });
})();
