/* Arabic and English retail question test set (demo). One invented sports chain (Rimalo Sports) with three branch
   tills and an online store, 21 days of seeded sales rows and a returns log, and six questions asked in both English
   and Arabic. Hard cases planted on purpose: "last week" when the chain's week starts on Sunday, a branch spelled three
   ways across the tills, sales with VAT in the till and without it in finance, an Arabic question with an English
   product name, returns posted a week after the sale, and a plain unit count that should be easy. Each question is
   marked by hand with the right period, branches, VAT basis and returns basis; the gold number is summed from the rows
   with that spec. A rule set (the "release") parses each question, answers it and shows its working; the tool scores
   wrong numbers, wrong steps and pairs where the two languages disagree. All data is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r2 = (v) => Math.round(v * 100) / 100;
  const sar = (v) => "SAR " + v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const VAT = 0.15; // simplified placeholder rate
  const TODAY = 22; // 22 Dec 2026, a Tuesday
  const DOW = (d) => (1 + d) % 7; // 1 Dec 2026 is a Tuesday: 0 = Sunday
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const day = (d) => DAYS[DOW(d)] + " " + d + " Dec";

  const BRANCHES = { Nakheel: ["Nakheel", "Al Nakheel", "النخيل"], Marjan: ["Marjan"], Sahra: ["Sahra"], Online: ["Online store"] };
  const PRODUCTS = [{ sku: "SR-01", en: "Strido Runner", ar: "حذاء سترايدو", price: 345 }, { sku: "LS-03", en: "Loopa sock 3 pack", ar: "جوارب لوبا 3 قطع", price: 46 }];
  // Seeded rows: one till row per day, branch and product, gross including VAT. Nakheel tills spell the branch three ways.
  const ROWS = [], RETURNS = [];
  (function gen() {
    const R = rng(9917);
    for (let d = 1; d <= 21; d++) for (const b of Object.keys(BRANCHES)) for (const p of PRODUCTS) {
      const units = Math.floor(R() * (p.sku === "SR-01" ? 9 : 14)) + 1, sp = BRANCHES[b];
      ROWS.push({ d, branch: b, spelled: sp[Math.floor(R() * sp.length)], sku: p.sku, units, gross: units * p.price });
      if (R() < 0.18) { const u = Math.min(units, 1 + Math.floor(R() * 2)); RETURNS.push({ sale: d, post: d + 5 + Math.floor(R() * 4), branch: b, sku: p.sku, units: u, gross: u * p.price }); }
    }
  })();

  // Each question: the hand-marked spec (gold) and what the question says in each language.
  const Q = [
    { id: "Q1", tag: "plain unit count", gold: { metric: "units", from: 1, to: 7, branch: "all", sku: "SR-01" },
      en: { text: "How many Strido Runner pairs did all branches sell from 1 to 7 December?", period: [1, 7], branch: "all", product: ["Strido Runner", "en"] },
      ar: { text: "كم زوجًا من حذاء سترايدو باعت كل الفروع من 1 إلى 7 ديسمبر؟", period: [1, 7], branch: "all", product: ["حذاء سترايدو", "ar"] } },
    { id: "Q2", tag: "last week, Sunday start", gold: { metric: "sales", from: 13, to: 19, branch: "all", tax: "excl" },
      en: { text: "What were net sales excluding VAT across all branches last week?", period: "last week", branch: "all", tax: "excl" },
      ar: { text: "كم كان صافي المبيعات بدون ضريبة القيمة المضافة في كل الفروع الأسبوع الماضي؟", period: "last week", branch: "all", tax: "excl" } },
    { id: "Q3", tag: "branch spelled three ways", gold: { metric: "sales", from: 1, to: 14, branch: "Nakheel", tax: "excl" },
      en: { text: "Net sales excluding VAT at the Nakheel branch from 1 to 14 December?", period: [1, 14], branch: "Nakheel", tax: "excl" },
      ar: { text: "صافي مبيعات فرع النخيل بدون ضريبة القيمة المضافة من 1 إلى 14 ديسمبر؟", period: [1, 14], branch: "Nakheel", tax: "excl" } },
    { id: "Q4", tag: "tax in, as the till shows", gold: { metric: "sales", from: 1, to: 7, branch: "Marjan", tax: "incl" },
      en: { text: "Sales including VAT at the Marjan branch from 1 to 7 December, as the till shows them?", period: [1, 7], branch: "Marjan", tax: "incl" },
      ar: { text: "مبيعات فرع المرجان شاملة ضريبة القيمة المضافة من 1 إلى 7 ديسمبر كما تظهر في الكاشير؟", period: [1, 7], branch: "Marjan", tax: "incl" } },
    { id: "Q5", tag: "English product in Arabic", gold: { metric: "units", from: 8, to: 14, branch: "Marjan", sku: "SR-01" },
      en: { text: "How many Strido Runner pairs did Marjan sell from 8 to 14 December?", period: [8, 14], branch: "Marjan", product: ["Strido Runner", "en"] },
      ar: { text: "كم زوج Strido Runner باع فرع المرجان من 8 إلى 14 ديسمبر؟", period: [8, 14], branch: "Marjan", product: ["Strido Runner", "mixed"] } },
    { id: "Q6", tag: "returns posted late", gold: { metric: "sales", from: 6, to: 12, branch: "all", tax: "excl", returns: "sale" },
      en: { text: "Net sales excluding VAT after returns, for sales made 6 to 12 December, all branches?", period: [6, 12], branch: "all", tax: "excl", returns: true },
      ar: { text: "صافي المبيعات بدون الضريبة بعد المرتجعات، للمبيعات من 6 إلى 12 ديسمبر في كل الفروع؟", period: [6, 12], branch: "all", tax: "excl", returns: true } }
  ];

  const OPTIONS = {
    week: [["sun", "Week starts Sunday (chain setting)"], ["mon", "Week starts Monday"], ["lang", "Monday in English, Sunday in Arabic"]],
    branch: [["alias", "Match every spelling in the branch list"], ["exact", "Match the ERP spelling only"]],
    tax: [["ask", "Use the VAT basis the question asks for"], ["excl", "Always remove VAT"], ["asis", "Sum till amounts as recorded"]],
    mixed: [["keep", "Keep Latin product names inside Arabic questions"], ["translate", "Translate the whole Arabic question first"]],
    returns: [["sale", "Take returns off the week of the sale"], ["post", "Take returns off the week they were posted"]]
  };
  const LABEL = { week: "Last week", branch: "Branch names", tax: "VAT", mixed: "Mixed-language questions", returns: "Returns" };
  const RELEASES = {
    "Release A": { week: "mon", branch: "exact", tax: "asis", mixed: "keep", returns: "post" },
    "Release B": { week: "lang", branch: "alias", tax: "ask", mixed: "translate", returns: "sale" }
  };
  const custom = { week: "sun", branch: "alias", tax: "ask", mixed: "keep", returns: "sale" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  // Gold: sum the rows with the hand-marked spec.
  function gold(q) {
    const g = q.gold, inB = (r) => g.branch === "all" || r.branch === g.branch, inP = (d) => d >= g.from && d <= g.to;
    if (g.metric === "units") return ROWS.filter((r) => inB(r) && inP(r.d) && r.sku === g.sku).reduce((s, r) => s + r.units, 0);
    let v = ROWS.filter((r) => inB(r) && inP(r.d)).reduce((s, r) => s + r.gross, 0);
    if (g.returns) v -= RETURNS.filter((r) => inB(r) && inP(r.sale)).reduce((s, r) => s + r.gross, 0);
    return r2(g.tax === "excl" ? v / (1 + VAT) : v);
  }
  // The release: parse one language version, answer from the rows and record each step of its working.
  function answer(q, lang, o) {
    const t = q[lang], steps = [], key = {};
    let from, to;
    if (t.period === "last week") {
      const start = o.week === "sun" || (o.week === "lang" && lang === "ar") ? 0 : 1;
      let s = TODAY; while (DOW(s) !== start) s--; from = s - 7; to = s - 1;
      steps.push(`'last week' = ${day(from)} to ${day(to)} (week starts ${start ? "Monday" : "Sunday"})`);
    } else { [from, to] = t.period; steps.push(`period ${day(from)} to ${day(to)}`); }
    key.period = from + "-" + to;
    let spellings = null;
    if (t.branch !== "all") { spellings = o.branch === "alias" ? BRANCHES[t.branch] : [t.branch]; steps.push(`branch ${t.branch}: till spellings ${spellings.map((x) => "'" + x + "'").join(", ")}`); key.branch = spellings.length + "/" + BRANCHES[t.branch].length; }
    else steps.push("all branches and the online store");
    const inB = (r) => !spellings || spellings.includes(r.spelled), inP = (d) => d >= from && d <= to;
    if (t.product) {
      const [name, script] = t.product;
      const p = script === "mixed" && o.mixed === "translate" ? null : PRODUCTS.find((x) => x.en === name || x.ar === name);
      steps.push(p ? `product ${p.sku} '${name}'` : `product '${name}' translated, no catalogue match`); key.product = p ? p.sku : "none";
      const rows = ROWS.filter((r) => p && r.sku === p.sku && inB(r) && inP(r.d));
      const v = rows.reduce((s, r) => s + r.units, 0);
      steps.push(`${rows.length} till rows, ${v} units`);
      return { value: v, units: true, steps, key };
    }
    const rows = ROWS.filter((r) => inB(r) && inP(r.d));
    let v = rows.reduce((s, r) => s + r.gross, 0);
    steps.push(`${rows.length} till rows, gross ${sar(v)} including VAT`);
    if (t.returns) {
      const ret = RETURNS.filter((r) => (!spellings || BRANCHES[r.branch].some((x) => spellings.includes(x))) && inP(o.returns === "sale" ? r.sale : r.post));
      const rv = ret.reduce((s, r) => s + r.gross, 0); v -= rv; key.returns = o.returns;
      steps.push(`minus ${ret.length} returns by ${o.returns === "sale" ? "sale" : "posting"} date, ${sar(rv)} = ${sar(v)}`);
    }
    const basis = o.tax === "ask" ? t.tax : o.tax === "excl" ? "excl" : "asis";
    if (basis === "excl") { v = v / (1 + VAT); steps.push(`VAT removed: / 1.15 = ${sar(v)}`); } else if (basis === "incl") steps.push("kept including VAT, as asked");
    else steps.push("summed as recorded, VAT basis not checked");
    key.tax = basis;
    return { value: r2(v), units: false, steps, key };
  }
  // Gold key: the steps a careful analyst takes for this question.
  function goldKey(q) {
    const g = q.gold, k = { period: g.from + "-" + g.to };
    if (g.branch !== "all") k.branch = BRANCHES[g.branch].length + "/" + BRANCHES[g.branch].length;
    if (g.sku) k.product = g.sku; if (g.returns) k.returns = g.returns; if (g.tax) k.tax = g.tax;
    return k;
  }
  function run(o) {
    return Q.map((q) => {
      const gv = gold(q), gk = JSON.stringify(goldKey(q)), out = {};
      for (const lang of ["en", "ar"]) { const a = answer(q, lang, o); out[lang] = Object.assign(a, { numOk: Math.abs(a.value - gv) < 0.005, stepOk: JSON.stringify(a.key) === gk }); }
      return { q, gv, en: out.en, ar: out.ar, agree: Math.abs(out.en.value - out.ar.value) < 0.005, ok: out.en.numOk && out.ar.numOk && out.en.stepOk && out.ar.stepOk };
    });
  }
  const API = { ROWS, RETURNS, Q, RELEASES, OPTIONS, custom, gold, answer, run, VAT };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "Q2";
  function render() {
    $("dju-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("dju-custom").style.display = ver === "Custom" ? "" : "none";
    const R = run(optsFor(ver)), A = run(RELEASES["Release A"]);
    const cnt = (f) => R.reduce((s, r) => s + (f(r.en) ? 1 : 0) + (f(r.ar) ? 1 : 0), 0);
    const wn = cnt((a) => !a.numOk), ws = cnt((a) => !a.stepOk), dis = R.filter((r) => !r.agree).length, ok = R.filter((r) => r.ok).length;
    const st = (label, val, bad, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${bad ? "bad" : "good"}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("dju-stats").innerHTML = st("Question pairs fully right", ok, ok < R.length, "of " + R.length + " (both languages)") + st("Wrong numbers", wn, wn, "of " + R.length * 2 + " answers") + st("Wrong steps", ws, ws, "answers whose working differs from the hand-marked steps") + st("Pairs that disagree", dis, dis, "English and Arabic give different numbers");
    const worse = R.filter((r, i) => !r.ok && A[i].ok).map((r) => r.q.id), better = R.filter((r, i) => r.ok && !A[i].ok).map((r) => r.q.id);
    $("dju-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("dju-list").innerHTML = R.map((r) => { const n = [r.en, r.ar].filter((a) => !a.numOk || !a.stepOk).length; return `<button class="case ${n ? "fail" : "pass"}" data-k="${r.q.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.q.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.q.id}</b> <span class="meta">${esc(r.q.tag)}</span><br><span class="pill ${n ? "bad" : "good"}">${n ? n + " of 2 answers wrong" : "both right"}</span>${r.agree ? "" : ' <span class="pill warn">languages disagree</span>'}</button>`; }).join("");
    const x = R.find((r) => r.q.id === sel), fmt = (a) => (a.units ? a.value + " units" : sar(a.value)), gfmt = x.q.gold.metric === "units" ? x.gv + " units" : sar(x.gv);
    const side = (lang, a) => `<div class="card dju-side"><div class="label">${lang === "en" ? "English" : "Arabic"}</div><p${lang === "ar" ? ' dir="rtl" lang="ar"' : ""}>${esc(x.q[lang].text)}</p><div class="stat"><span class="pill ${a.numOk ? "good" : "bad"}" style="font-size:inherit">${fmt(a)}</span></div><ol class="small">${a.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol><span class="pill ${a.stepOk ? "good" : "warn"}">${a.stepOk ? "steps match" : "steps differ"}</span></div>`;
    const g = x.q.gold;
    $("dju-detail").innerHTML = `<div class="label">${x.q.id}: ${esc(x.q.tag)}</div><div class="dju-pair">${side("en", x.en)}${side("ar", x.ar)}</div>
      <p class="small">Hand-marked answer: <b>${gfmt}</b> (${day(g.from)} to ${day(g.to)}, ${g.branch === "all" ? "all branches" : g.branch + " under every spelling"}${g.tax ? ", " + (g.tax === "excl" ? "excluding" : "including") + " VAT" : ""}${g.returns ? ", returns by sale date" : ""}).</p>
      <div class="dju-wrap"><table style="min-width:520px"><thead><tr><th>Sale day</th><th>Posted</th><th>Branch</th><th>SKU</th><th>Units</th><th>Gross</th></tr></thead><tbody>${RETURNS.filter((r) => r.sale >= 4 && r.sale <= 14).map((r) => `<tr><td>${day(r.sale)}</td><td>${day(r.post)}</td><td>${r.branch}</td><td class="mono">${r.sku}</td><td>${r.units}</td><td>${sar(r.gross)}</td></tr>`).join("")}</tbody></table></div><p class="small">Returns log, sales from 4 to 14 Dec. ${ROWS.length} till rows and ${RETURNS.length} returns in the sample chain.</p>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("dju-custom").innerHTML = `<div class="label">Build your own rule set</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="dju-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("dju-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("dju-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("dju-c-" + k).onchange = () => { custom[k] = $("dju-c-" + k).value; render(); }));
    render();
  });
})();
