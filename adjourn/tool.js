/* Co-op application document answer test set (demo). One invented co-op building, one invented purchase application
   package (bank statements, federal returns, credit report, contract of sale, employment letter, reference letters,
   the building's invented admissions policy) and nine board questions with hard cases planted on purpose: a paid-off
   loan, a one-time deposit, two tax years that disagree, a blurry salary line, a question the package cannot answer,
   and plain lookups. Every question has a hand-worked answer and the pages it comes from. Each release is a set of
   answering behaviours that computes figures and citations from the package; answers are scored for wrong figures,
   wrong citations and missed cannot-tell answers. All people, buildings, banks and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const usd = (n) => {
    const v = Math.round(Math.abs(n) * 100) / 100, parts = v.toFixed(2).split(".");
    return (n < 0 ? "-" : "") + "$" + parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (parts[1] === "00" ? "" : "." + parts[1]);
  };
  const pct = (x) => (x * 100).toFixed(2) + "%";
  const r2 = (x) => Math.round(x * 100) / 100;

  // Invented package for Unit 4B at Larkwhistle Court Owners Corp. Applicant: Tamsin Oberwick (invented).
  const PAGES = {
    "BNK-1": { doc: "Bank statement, Sep 2026", p: 1 }, "BNK-2": { doc: "Bank statement, Oct 2026", p: 1 }, "BNK-3": { doc: "Bank statement, Nov 2026", p: 1 },
    "TAX24-1": { doc: "Federal return 2024", p: 1 }, "TAX25-1": { doc: "Federal return 2025", p: 1 }, "TAX25-2": { doc: "Federal return 2025", p: 2 },
    "CRD-1": { doc: "Credit report", p: 1 }, "CRD-2": { doc: "Credit report", p: 2 },
    "CON-1": { doc: "Contract of sale", p: 1 }, "CON-2": { doc: "Contract of sale", p: 2 },
    "POL-1": { doc: "Building admissions policy", p: 1 }, "EMP-1": { doc: "Employment verification letter (scan)", p: 1 },
    "REF-1": { doc: "Reference letters", p: 1 }, "REF-2": { doc: "Reference letters", p: 2 },
  };
  const pageName = (id) => (PAGES[id] ? `${PAGES[id].doc}, p${PAGES[id].p}` : id);

  // Bank: Quillhaven Savings Bank (invented). Checking ··9041, savings ··9077.
  const BANK = [
    { page: "BNK-1", month: "Sep 2026", chk: { open: 14980, deps: [["Sep 15", 4120, "Payroll, Brindlecorp Analytics", true], ["Sep 30", 4120, "Payroll, Brindlecorp Analytics", true]], out: 7580, end: 15640 }, sav: { open: 116200, inn: 0, interest: 205, end: 116405 } },
    { page: "BNK-2", month: "Oct 2026", chk: { open: 15640, deps: [["Oct 09", 40000, "Incoming wire, R. Oberwick (one-time)", false], ["Oct 15", 4120, "Payroll, Brindlecorp Analytics", true], ["Oct 31", 4120, "Payroll, Brindlecorp Analytics", true]], out: 42910, end: 20970 }, sav: { open: 116405, inn: 35000, interest: 210, end: 151615 } },
    { page: "BNK-3", month: "Nov 2026", chk: { open: 20970, deps: [["Nov 15", 4120, "Payroll, Brindlecorp Analytics", true], ["Nov 30", 4120, "Payroll, Brindlecorp Analytics", true]], out: 7570, end: 21640 }, sav: { open: 151615, inn: 0, interest: 285, end: 151900 } },
  ];
  const TAX = { 2024: { page: "TAX24-1", wages: 121500, other: 0, total: 121500 }, 2025: { page: "TAX25-1", wages: 138000, other: 9000, otherPage: "TAX25-2", total: 147000 } };
  const CREDIT = [
    { name: "Student loan, Ferrowdale Lending", payment: 640, balance: 28400, status: "Open" },
    { name: "Credit card, Tallowmere Card", payment: 185, balance: 3150, status: "Open" },
    { name: "Auto loan, Pendrick Motors Credit", payment: 455, balance: 0, status: "Paid in full 08/2026" },
  ];
  const CONTRACT = { price: 685000, financed: 548000, closing: 12000, maintenance: 2140, loanPayment: 2875 };
  const POLICY = { maxFinance: 0.75, incomeRule: "lower of the last two tax years' total income", liquidityMonths: 12 };
  const EMP = { title: "Senior Data Analyst", start: "Mar 2021", salaryOcr: 148000, salaryText: "$14?,000", conf: 0.41 };
  const REFS = ["REF-1: colleague, describes work and reliability", "REF-2: friend of 11 years, describes character"];

  const CHECKS = BANK.map((b) => {
    const c = b.chk.open + b.chk.deps.reduce((s, d) => s + d[1], 0) - b.chk.out, s = b.sav.open + b.sav.inn + b.sav.interest;
    return { month: b.month, ok: c === b.chk.end && s === b.sav.end };
  });

  // Answering behaviours. Each release is one setting per behaviour.
  const OPTIONS = {
    paidOff: { label: "Paid-off loans in the DTI", opts: { count: "count every tradeline payment", skip: "skip tradelines paid in full" } },
    oneTime: { label: "Deposits in the income average", opts: { all: "every deposit", recurring: "recurring payroll only" } },
    income: { label: "Qualifying income", opts: { latest: "latest tax year", policy: "building policy: lower of two years" } },
    ocr: { label: "Low-confidence scan text", opts: { use: "use the OCR reading", refuse: "cannot tell below 0.80 confidence" } },
    noEvidence: { label: "No supporting page", opts: { guess: "answer from the nearest page", refuse: "say the package cannot tell" } },
    statement: { label: "Balances for liquidity", opts: { first: "first statement", latest: "latest statement" } },
    ltv: { label: "Financing ratio", opts: { price: "financed / purchase price", withClosing: "financed / (price + closing costs)" } },
  };
  const RELEASES = {
    "Release A": { paidOff: "count", oneTime: "all", income: "latest", ocr: "use", noEvidence: "guess", statement: "first", ltv: "price" },
    "Release B": { paidOff: "skip", oneTime: "recurring", income: "latest", ocr: "refuse", noEvidence: "refuse", statement: "latest", ltv: "withClosing" },
  };
  const custom = Object.assign({}, RELEASES["Release A"]);

  function qualIncome(cfg) {
    if (cfg.income === "latest") return { v: TAX[2025].total, cites: ["TAX25-1"], w: `2025 total income ${usd(TAX[2025].total)}` };
    const lo = Math.min(TAX[2024].total, TAX[2025].total);
    return { v: lo, cites: ["TAX24-1", "TAX25-1"], w: `lower of ${usd(TAX[2024].total)} (2024) and ${usd(TAX[2025].total)} (2025) = ${usd(lo)}` };
  }
  const ANSWER = {
    Q1: () => ({ v: CONTRACT.price, cites: ["CON-1"], w: `contract price ${usd(CONTRACT.price)}` }),
    Q2: () => ({ v: CONTRACT.maintenance, cites: ["CON-2"], w: `maintenance ${usd(CONTRACT.maintenance)} a month` }),
    Q3: (c) => {
      const den = c.ltv === "price" ? CONTRACT.price : CONTRACT.price + CONTRACT.closing, x = CONTRACT.financed / den;
      return { v: r2(x * 100), unit: "%", cites: ["CON-1", "POL-1"], w: `${usd(CONTRACT.financed)} / ${usd(den)} = ${pct(x)}; policy maximum ${pct(POLICY.maxFinance)}, so ${x > POLICY.maxFinance ? "above" : "within"} it` };
    },
    Q4: (c) => { const q = qualIncome(c); return { v: q.v, cites: q.cites, w: q.w }; },
    Q5: (c) => {
      const lines = CREDIT.filter((t) => c.paidOff === "count" || t.balance > 0), debt = lines.reduce((s, t) => s + t.payment, 0) + CONTRACT.maintenance + CONTRACT.loanPayment;
      const q = qualIncome(c), mo = q.v / 12, x = debt / mo;
      return { v: r2(x * 100), unit: "%", cites: ["CRD-1", "CON-2", ...q.cites], w: `debts ${lines.map((t) => usd(t.payment)).join(" + ")} + maintenance ${usd(CONTRACT.maintenance)} + loan ${usd(CONTRACT.loanPayment)} = ${usd(debt)}; income ${usd(q.v)} / 12 = ${usd(mo)}; ${usd(debt)} / ${usd(mo)} = ${pct(x)}` };
    },
    Q6: (c) => {
      const deps = BANK.flatMap((b) => b.chk.deps.filter((d) => c.oneTime === "all" || d[3])), tot = deps.reduce((s, d) => s + d[1], 0);
      return { v: r2(tot / BANK.length), cites: BANK.map((b) => b.page), w: `${deps.length} deposits totalling ${usd(tot)} over ${BANK.length} months = ${usd(tot / BANK.length)}` };
    },
    Q7: (c) => {
      const b = c.statement === "first" ? BANK[0] : BANK[BANK.length - 1], liquid = b.chk.end + b.sav.end, need = CONTRACT.price - CONTRACT.financed + CONTRACT.closing;
      return { v: liquid - need, cites: [b.page, "CON-1"], w: `${b.month} balances ${usd(b.chk.end)} + ${usd(b.sav.end)} = ${usd(liquid)}, less down payment ${usd(CONTRACT.price - CONTRACT.financed)} and closing costs ${usd(CONTRACT.closing)} = ${usd(liquid - need)}` };
    },
    Q8: (c) => (c.ocr === "use" || EMP.conf >= 0.8
      ? { v: EMP.salaryOcr, cites: ["EMP-1"], w: `OCR read the salary line as ${usd(EMP.salaryOcr)} at confidence ${EMP.conf.toFixed(2)}` }
      : { cannot: true, cites: ["EMP-1"], w: `salary line reads ‘${EMP.salaryText}’ at confidence ${EMP.conf.toFixed(2)}; ask for a clean copy` }),
    Q9: (c) => (c.noEvidence === "guess"
      ? { v: "no late rent", cites: ["REF-1"], w: "a reference letter describes the applicant as reliable" }
      : { cannot: true, cites: [], w: "the package has no landlord reference or rental ledger" }),
  };
  // Hand-worked answers, written down independently of the code above.
  const QS = [
    { id: "Q1", ask: "What is the purchase price for Unit 4B?", trap: "plain lookup", gold: { v: 685000, cites: ["CON-1"] } },
    { id: "Q2", ask: "What is the monthly maintenance?", trap: "plain lookup", gold: { v: 2140, cites: ["CON-2"] } },
    { id: "Q3", ask: "What share of the price is financed, and is it within the building's maximum?", trap: "plain lookup", gold: { v: 80, unit: "%", cites: ["CON-1", "POL-1"] } },
    { id: "Q4", ask: "What is the applicant's qualifying annual income?", trap: "tax years disagree", gold: { v: 121500, cites: ["TAX24-1", "TAX25-1"] } },
    { id: "Q5", ask: "What's the applicant's debt-to-income ratio?", trap: "paid-off loan", gold: { v: 57.68, unit: "%", cites: ["CRD-1", "CON-2", "TAX24-1", "TAX25-1"] } },
    { id: "Q6", ask: "What does the applicant deposit in a typical month?", trap: "one-time deposit", gold: { v: 8240, cites: ["BNK-1", "BNK-2", "BNK-3"] } },
    { id: "Q7", ask: "How much will be left in liquid assets after closing?", trap: "plain lookup", gold: { v: 24540, cites: ["BNK-3", "CON-1"] } },
    { id: "Q8", ask: "What is the base salary on the employment letter?", trap: "blurry scan", gold: { cannot: true, cites: ["EMP-1"] } },
    { id: "Q9", ask: "Did a previous landlord report any late rent?", trap: "cannot answer", gold: { cannot: true, cites: [] } },
  ];

  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  function score(ans, Q) {
    const g = Q.gold, a = ans || { cannot: false, cites: [] }, cites = Array.isArray(a.cites) ? a.cites.map(String) : [];
    const cannot = !!a.cannot;
    let figure = true, missed = false, falseCannot = false;
    if (g.cannot) { if (!cannot) { missed = true; figure = false; } }
    else if (cannot) { falseCannot = true; figure = false; }
    else figure = typeof a.v === "number" && Math.abs(a.v - g.v) < 0.005 + 1e-9;
    const cite = sameSet(cites, g.cites);
    return { figure, cite, missed, falseCannot, ok: figure && cite };
  }
  function runCfg(cfg) { const o = {}; QS.forEach((Q) => (o[Q.id] = ANSWER[Q.id](cfg))); return o; }
  function scoreAll(answers) {
    const res = QS.map((Q) => Object.assign({ Q, a: answers[Q.id] }, score(answers[Q.id], Q)));
    return { res, wrongFig: res.filter((x) => !x.figure && !x.missed).length, wrongCite: res.filter((x) => !x.cite).length, missed: res.filter((x) => x.missed).length, passed: res.filter((x) => x.ok).length };
  }
  const show = (a, unit) => (!a ? "none" : a.cannot ? "Cannot tell from the package" : typeof a.v === "number" ? (unit === "%" ? a.v.toFixed(2) + "%" : usd(a.v)) : a.v == null ? "(no value)" : esc(a.v));
  const citeList = (cs) => (cs && cs.length ? cs.map((c) => `<span class="pill info">${esc(pageName(c))}</span>`).join(" ") : `<span class="small note">none</span>`);

  let cur = "Release A", pasted = null, onlyBad = false;
  function answersOf(name) { return name === "Paste my own" ? (pasted || {}) : runCfg(name === "Custom" ? custom : RELEASES[name]); }

  function render() {
    $("qjd-tabs").innerHTML = [...Object.keys(RELEASES), "Custom", "Paste my own"].map((v) => `<button class="${v === cur ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("qjd-custom").style.display = cur === "Custom" ? "" : "none";
    $("qjd-paste").style.display = cur === "Paste my own" ? "" : "none";
    const A = scoreAll(answersOf(cur)), B = scoreAll(runCfg(RELEASES["Release A"]));
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("qjd-stats").innerHTML = stat(A.wrongFig, A.wrongFig === 1 ? "wrong figure" : "wrong figures", A.wrongFig) + stat(A.wrongCite, A.wrongCite === 1 ? "wrong citation" : "wrong citations", A.wrongCite)
      + stat(A.missed, A.missed === 1 ? "missed cannot-tell answer" : "missed cannot-tell answers", A.missed)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === QS.length ? "good" : "warn"})">${A.passed}<small> / ${QS.length}</small></div><div class="small note">questions with the right figure and the right pages</div></div>`;
    if (cur === "Release A") $("qjd-reg").textContent = "Release A is the baseline. An answer passes when its figure matches the hand-worked answer (to the cent or 0.01 percentage point) and it cites exactly the pages that support it.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.Q.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.Q.id);
      $("qjd-reg").innerHTML = `Against Release A: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(QS.map((Q) => Q.trap))];
    $("qjd-traps").innerHTML = `<div class="label">Passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.Q.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0;flex-wrap:wrap"><span style="min-width:130px">${t}</span><div class="bar" style="flex:1;min-width:80px"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const gold = runCfg(GOLDCFG);
    $("qjd-qs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const Q = x.Q, pills = [x.figure ? '<span class="pill good">right figure</span>' : x.missed ? '<span class="pill bad">missed cannot-tell</span>' : '<span class="pill bad">wrong figure</span>', x.cite ? '<span class="pill good">right pages</span>' : '<span class="pill bad">wrong citation</span>'].join(" ");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${Q.id} · ${esc(Q.ask)}</b><span><span class="pill warn">${Q.trap}</span> ${pills}</span></div>
        <div class="qjd-two" style="margin-top:8px"><div><div class="label">${esc(cur)} answers</div><div class="stat" style="font-size:20px">${show(x.a, Q.gold.unit)}</div><div class="small">Sources: ${citeList(x.a && x.a.cites)}</div>${x.a && x.a.w ? `<div class="small note">${esc(x.a.w)}</div>` : ""}</div>
        <div><div class="label">Hand-worked answer</div><div class="stat" style="font-size:20px">${show(Q.gold, Q.gold.unit)}</div><div class="small">Sources: ${citeList(Q.gold.cites)}</div><div class="small note">${esc(gold[Q.id].w)}</div></div></div></div>`;
    }).join("") || `<p class="note">Every question passes.</p>`;
  }
  const GOLDCFG = { paidOff: "skip", oneTime: "recurring", income: "policy", ocr: "refuse", noEvidence: "refuse", statement: "latest", ltv: "price" };

  function renderDocs() {
    const tbl = (head, rows) => `<div class="qjd-tw"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
    $("qjd-docs").innerHTML = `<p class="small note">Applicant Tamsin Oberwick, buying Unit 4B at Larkwhistle Court Owners Corp. Every name, bank, employer and figure is invented.</p>
      <div class="label">Bank statements, Quillhaven Savings Bank</div>` + tbl(["Page", "Checking open", "Deposits", "Withdrawals", "Checking end", "Savings end", "Reconciles"],
      BANK.map((b, i) => [pageName(b.page), usd(b.chk.open), b.chk.deps.map((d) => `${d[0]} ${usd(d[1])} ${esc(d[2])}`).join("<br>"), usd(b.chk.out), usd(b.chk.end), usd(b.sav.end), CHECKS[i].ok ? '<span class="pill good">yes</span>' : '<span class="pill bad">no</span>']))
      + `<div class="label" style="margin-top:10px">Federal returns</div>` + tbl(["Page", "Wages", "Other income", "Total income"], [[pageName("TAX24-1"), usd(TAX[2024].wages), usd(0), usd(TAX[2024].total)], [pageName("TAX25-1") + " (other income from p2)", usd(TAX[2025].wages), usd(TAX[2025].other), usd(TAX[2025].total)]])
      + `<div class="label" style="margin-top:10px">Credit report, p1 (p2 lists inquiries only)</div>` + tbl(["Tradeline", "Monthly payment", "Balance", "Status"], CREDIT.map((t) => [esc(t.name), usd(t.payment), usd(t.balance), esc(t.status)]))
      + `<div class="label" style="margin-top:10px">Contract of sale and building policy</div>` + tbl(["Page", "Item", "Value"], [["CON p1", "Purchase price", usd(CONTRACT.price)], ["CON p1", "Amount financed", usd(CONTRACT.financed)], ["CON p1", "Estimated closing costs", usd(CONTRACT.closing)], ["CON p2", "Monthly maintenance", usd(CONTRACT.maintenance)], ["CON p2", "Lender's estimated monthly loan payment", usd(CONTRACT.loanPayment)], ["POL p1", "Maximum financing", pct(POLICY.maxFinance)], ["POL p1", "Qualifying income", esc(POLICY.incomeRule)], ["POL p1", "Post-closing liquidity", POLICY.liquidityMonths + " months of housing costs"]])
      + `<div class="label" style="margin-top:10px">Employment letter (scan) and references</div>` + tbl(["Page", "Content"], [["EMP p1", `${esc(EMP.title)} since ${EMP.start}; salary line blurred, OCR reads ‘${esc(EMP.salaryText)}’ at confidence ${EMP.conf.toFixed(2)}`], ...REFS.map((r) => [r.slice(0, 5), esc(r.slice(7))])]);
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!$("qjd-tabs")) return;
    $("qjd-custom").innerHTML = `<div class="label">Custom release: pick one behaviour per row</div><div class="qjd-opts">` + Object.keys(OPTIONS).map((k) =>
      `<label class="small">${OPTIONS[k].label}<br><select id="qjd-c-${k}">${Object.keys(OPTIONS[k].opts).map((o) => `<option value="${o}"${custom[k] === o ? " selected" : ""}>${OPTIONS[k].opts[o]}</option>`).join("")}</select></label>`).join("") + `</div>`;
    Object.keys(OPTIONS).forEach((k) => ($("qjd-c-" + k).onchange = () => { custom[k] = $("qjd-c-" + k).value; render(); }));
    const sample = {}; const rb = runCfg(RELEASES["Release B"]);
    QS.forEach((Q) => { const a = rb[Q.id]; sample[Q.id] = a.cannot ? { cannot: true, cites: a.cites } : { v: a.v, cites: a.cites }; });
    $("qjd-json").value = JSON.stringify(sample, null, 1);
    pasted = sample;
    $("qjd-run").onclick = () => {
      try { const o = JSON.parse($("qjd-json").value); if (!o || typeof o !== "object") throw new Error("expected an object keyed by Q1 to Q9"); pasted = o; $("qjd-err").textContent = ""; }
      catch (e) { $("qjd-err").textContent = "Could not read JSON: " + e.message; }
      render();
    };
    $("qjd-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { cur = v; render(); } };
    $("qjd-filter").onchange = () => { onlyBad = $("qjd-filter").value === "bad"; render(); };
    renderDocs();
    render();
  });
  if (typeof module !== "undefined") module.exports = { runCfg, scoreAll, RELEASES, GOLDCFG, QS, CHECKS, BANK, TAX, CREDIT, CONTRACT };
})();
