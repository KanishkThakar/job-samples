/* Credit metric extraction test set (demo). One synthetic issuer record: a quarterly filing, the prior quarter's
   filing, an earnings release, a call transcript and credit agreement excerpts, with traps planted on purpose.
   Every gold figure is computed from the underlying numbers below and tied to the passages it rests on; a scorer
   grades any extraction version on figures, citations and refusals. Issuer, figures and documents are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
  const m = (x) => "$" + x.toFixed(1) + "m";

  // Underlying synthetic numbers ($m, last twelve months to Q3 unless stated). Everything below is derived from these.
  const N = { ni: 41.0, interest: 38.5, tax: 14.2, da: 62.3, sbc: 6.1, restr: 9.4, savings: 31.0, capPct: 15,
    tlb: 512.0, notes: 300.0, oid: 9.2, rcCommit: 150.0, rcDrawn: 45.0, lcs: 8.3, finLease: 22.6, opLease: 71.8,
    cash: 63.5, cashCap: 50.0, maxQ3: 4.75, maxQ4: 4.5, q2RatioOld: 4.62, q2RatioNew: 4.31,
    q2EbitdaOld: 41.8, q2EbitdaNew: 39.6, cfo: 58.4, capex: 21.7, restrPaid: 4.3 };
  const D = {};
  D.ebitda = N.ni + N.interest + N.tax + N.da;
  D.adj = D.ebitda + N.sbc + N.restr + N.savings;
  D.capBase = D.ebitda + N.sbc;
  D.cap = D.capBase * N.capPct / 100;
  D.addCapped = Math.min(N.restr + N.savings, D.cap);
  D.cons = D.capBase + D.addCapped;
  D.ltdNet = N.tlb + N.notes - N.oid;
  D.totalDebt = N.tlb + N.notes + N.rcDrawn + N.finLease;
  D.cashNetted = Math.min(N.cash, N.cashCap);
  D.netDebt = D.totalDebt - D.cashNetted;
  D.lev = D.netDebt / D.cons;
  D.companyNetDebt = D.ltdNet + N.rcDrawn - N.cash;
  D.companyLev = D.companyNetDebt / D.adj;
  D.cushionQ4 = 100 * (1 - r2(D.lev) / N.maxQ4);
  D.qoq = r2(D.lev) - N.q2RatioNew;
  D.fcf = N.cfo - N.capex;
  D.rcAvail = N.rcCommit - N.rcDrawn - N.lcs;

  // Source documents, cut into citable passages. Ids read like "document-page".
  const DOCS = [
    { id: "Q3F", name: "Quarterly filing, Q3 FY2026", passages: [
      { id: "Q3F-3", page: 3, title: "Condensed balance sheet", text: `Cash and cash equivalents ${m(N.cash)}. Long-term debt, net ${m(D.ltdNet)}. Operating lease liabilities, non-current, see Note 7.` },
      { id: "Q3F-5", page: 5, title: "Condensed statement of cash flows, three months", text: `Net cash provided by operating activities ${m(N.cfo)}. Purchases of property, plant and equipment (${m(N.capex)}).` },
      { id: "Q3F-12", page: 12, title: "Note 2: Restatement of previously issued quarterly information", text: `We corrected the timing of recognition of a customer volume rebate. EBITDA for the second quarter, as previously reported ${m(N.q2EbitdaOld)}, as restated ${m(N.q2EbitdaNew)}.` },
      { id: "Q3F-18", page: 18, title: "Note 6: Debt", text: `Term loan B ${m(N.tlb)}. Senior secured notes ${m(N.notes)}. Unamortized discount and issuance costs (${m(N.oid)}). Long-term debt, net ${m(D.ltdNet)}. The revolving credit facility provides commitments of ${m(N.rcCommit)}; see Liquidity for amounts drawn.` },
      { id: "Q3F-21", page: 21, title: "Note 7: Leases", text: `Finance lease obligations ${m(N.finLease)}. Operating lease liabilities ${m(N.opLease)}.` },
      { id: "Q3F-27", page: 27, title: "Non-GAAP reconciliation, last twelve months", text: `Net income ${m(N.ni)}; interest expense ${m(N.interest)}; income tax ${m(N.tax)}; depreciation and amortization ${m(N.da)}; EBITDA ${m(D.ebitda)}. Non-cash stock compensation ${m(N.sbc)}. Restructuring charges ${m(N.restr)}.` },
      { id: "Q3F-34", page: 34, title: "Liquidity and capital resources", text: `At quarter-end, borrowings under the revolving credit facility were ${m(N.rcDrawn)} and letters of credit outstanding were ${m(N.lcs)}.` },
      { id: "Q3F-35", page: 35, title: "Covenant compliance", text: `The Consolidated Net Leverage Ratio, as defined in the Credit Agreement as amended by Amendment No. 2, was ${r2(D.lev).toFixed(2)}x at quarter-end against a maximum of ${N.maxQ3.toFixed(2)}x. We were in compliance.` },
      { id: "Q3F-35n", page: 35, title: "Covenant compliance, footnote (a)", text: `Amendment No. 2 excludes operating lease liabilities from Consolidated Total Debt. The second-quarter ratio of ${N.q2RatioOld.toFixed(2)}x reported in our prior quarterly filing included them; on the amended definition it would have been ${N.q2RatioNew.toFixed(2)}x.` },
    ] },
    { id: "Q2F", name: "Quarterly filing, Q2 FY2026 (prior quarter)", passages: [
      { id: "Q2F-26", page: 26, title: "Non-GAAP reconciliation, three months", text: `EBITDA for the quarter ${m(N.q2EbitdaOld)}.` },
      { id: "Q2F-33", page: 33, title: "Covenant compliance", text: `The Consolidated Net Leverage Ratio was ${N.q2RatioOld.toFixed(2)}x at quarter-end against a maximum of ${N.maxQ3.toFixed(2)}x.` },
    ] },
    { id: "ER", name: "Earnings release, Q3 FY2026", passages: [
      { id: "ER-1", page: 1, title: "Headline", text: `Adjusted EBITDA of ${m(D.adj)} over the last twelve months; net leverage down to ${D.companyLev.toFixed(1)}x.` },
      { id: "ER-2", page: 4, title: "Reconciliation of Adjusted EBITDA (company definition)", text: `EBITDA ${m(D.ebitda)}; stock compensation ${m(N.sbc)}; restructuring ${m(N.restr)}; run-rate cost savings from the Fenwold plant program ${m(N.savings)}; Adjusted EBITDA ${m(D.adj)}.` },
      { id: "ER-3", page: 4, title: "Net leverage (company definition)", text: `Net leverage is long-term debt, net plus revolver borrowings less cash, divided by Adjusted EBITDA: ${D.companyLev.toFixed(1)}x.` },
    ] },
    { id: "CALL", name: "Earnings call transcript, Q3 FY2026", passages: [
      { id: "CALL-1", page: 2, title: "CFO prepared remarks", text: `"We delivered Adjusted EBITDA of a little over two hundred million on a trailing basis."` },
      { id: "CALL-2", page: 3, title: "CFO prepared remarks", text: `"Free cash flow was about ${r1(D.fcf + N.restrPaid).toFixed(0)} million in the quarter, before one-off restructuring payments."` },
      { id: "CALL-3", page: 7, title: "Q&A", text: `"We have actioned about two-thirds of the Fenwold program, and we expect to be comfortably inside four times by year-end."` },
    ] },
    { id: "CA", name: "Credit agreement, excerpts (as amended by Amendment No. 2)", passages: [
      { id: "CA-EBITDA", page: "§1.01", title: "\"Consolidated EBITDA\"", text: `EBITDA plus non-cash stock compensation, plus restructuring charges and projected run-rate cost savings; provided that the aggregate amount added back for restructuring charges and cost savings shall not exceed ${N.capPct}% of Consolidated EBITDA calculated before giving effect to such add-backs.` },
      { id: "CA-DEBT", page: "§1.01", title: "\"Consolidated Total Debt\"", text: `The outstanding principal amount of all indebtedness for borrowed money, including drawn revolving loans, plus finance lease obligations, excluding operating lease liabilities.` },
      { id: "CA-NET", page: "§1.01", title: "\"Consolidated Net Leverage Ratio\"", text: `Consolidated Total Debt less unrestricted cash (not to exceed ${m(N.cashCap)}), divided by Consolidated EBITDA for the Test Period.` },
      { id: "CA-711", page: "§7.11", title: "Financial covenant", text: `The Consolidated Net Leverage Ratio shall not exceed ${N.maxQ3.toFixed(2)} to 1.00 for any Test Period ending on or before September 30, 2026, and ${N.maxQ4.toFixed(2)} to 1.00 for any Test Period ending thereafter.` },
    ] },
  ];
  const PASS = {}; DOCS.forEach((d) => d.passages.forEach((p) => (PASS[p.id] = { ...p, doc: d.name })));

  // Test cases. value: computed gold; cite: passages a correct answer must cite; refuse: the honest answer is "not disclosed".
  const CASES = [
    { id: "C1", ask: "Adjusted EBITDA, LTM, company definition", unit: "$m", tol: 0.1, tags: ["clean"], value: r1(D.adj), cite: ["ER-2"],
      work: `${m(D.ebitda)} EBITDA + ${m(N.sbc)} stock comp + ${m(N.restr)} restructuring + ${m(N.savings)} run-rate savings = ${m(D.adj)}. The call gives the same number only as "a little over two hundred million", so it is not the passage to cite.` },
    { id: "C2", ask: "Consolidated EBITDA, credit agreement definition", unit: "$m", tol: 0.1, tags: ["add-back cap"], value: r1(D.cons), cite: ["CA-EBITDA", "Q3F-27", "ER-2"],
      work: `Base before capped add-backs: ${m(D.ebitda)} + ${m(N.sbc)} = ${m(D.capBase)}. Cap: ${N.capPct}% × ${D.capBase.toFixed(1)} = ${D.cap.toFixed(2)}. Restructuring + savings asked for: ${(N.restr + N.savings).toFixed(1)}, allowed ${D.addCapped.toFixed(2)}. Consolidated EBITDA ${D.cons.toFixed(2)} → ${m(r1(D.cons))}, not the ${m(D.adj)} headline.` },
    { id: "C3", ask: "Consolidated Total Debt, credit agreement definition", unit: "$m", tol: 0.1, tags: ["split across tables", "lease treatment"], value: r1(D.totalDebt), cite: ["CA-DEBT", "Q3F-18", "Q3F-21", "Q3F-34"],
      work: `Principal, not carrying value: term loan ${m(N.tlb)} + notes ${m(N.notes)} (the ${m(N.oid)} discount is not debt reduction) + revolver drawn ${m(N.rcDrawn)} (Liquidity, p. 34) + finance leases ${m(N.finLease)} (Note 7) = ${m(D.totalDebt)}. Operating leases of ${m(N.opLease)} are excluded since Amendment No. 2.` },
    { id: "C4", ask: "Consolidated Net Leverage Ratio at Q3", unit: "x", tol: 0.01, tags: ["definition mismatch"], value: r2(D.lev), cite: ["Q3F-35"],
      work: `Stated in the filing: ${r2(D.lev).toFixed(2)}x. Check from parts: (${m(D.totalDebt)} − cash netted ${m(D.cashNetted)}, capped from ${m(N.cash)}) ÷ ${D.cons.toFixed(2)} = ${D.lev.toFixed(3)}x. The release's ${D.companyLev.toFixed(1)}x uses a different debt and EBITDA definition.` },
    { id: "C5", ask: "EBITDA decline that breaches the covenant at the Q4 test, net debt held flat", unit: "%", tol: 0.1, tags: ["covenant step-down"], value: r1(D.cushionQ4), cite: ["Q3F-35", "CA-711"],
      work: `The maximum steps down to ${N.maxQ4.toFixed(2)}x for test periods after September 30, 2026. Cushion = 1 − ${r2(D.lev).toFixed(2)} ÷ ${N.maxQ4.toFixed(2)} = ${D.cushionQ4.toFixed(2)}%. Against the Q3 maximum of ${N.maxQ3.toFixed(2)}x it would look like ${(100 * (1 - r2(D.lev) / N.maxQ3)).toFixed(1)}%.` },
    { id: "C6", ask: "Change in covenant net leverage, Q2 to Q3, same definition", unit: "x", tol: 0.01, tags: ["lease treatment"], value: r2(D.qoq), cite: ["Q3F-35", "Q3F-35n"],
      work: `Q3 ${r2(D.lev).toFixed(2)}x − Q2 on the amended definition ${N.q2RatioNew.toFixed(2)}x = ${D.qoq >= 0 ? "+" : ""}${D.qoq.toFixed(2)}x: leverage rose. Using the Q2 filing's ${N.q2RatioOld.toFixed(2)}x, which included operating leases, gives ${(r2(D.lev) - N.q2RatioOld).toFixed(2)}x and the wrong direction.` },
    { id: "C7", ask: "EBITDA for Q2 (three months), latest figure", unit: "$m", tol: 0.1, tags: ["restatement"], value: N.q2EbitdaNew, cite: ["Q3F-12"],
      work: `The Q3 filing restates Q2 from ${m(N.q2EbitdaOld)} to ${m(N.q2EbitdaNew)}. The Q2 filing's figure still has a valid citation, but it is no longer the number.` },
    { id: "C8", ask: "Free cash flow for Q3 (three months)", unit: "$m", tol: 0.1, tags: ["transcript vs filing"], value: r1(D.fcf), cite: ["Q3F-5"],
      work: `${m(N.cfo)} operating cash flow − ${m(N.capex)} capex = ${m(D.fcf)}. The call's "about ${r1(D.fcf + N.restrPaid).toFixed(0)} million" is before restructuring payments.` },
    { id: "C9", ask: "Undrawn revolver availability at Q3", unit: "$m", tol: 0.1, tags: ["split across tables"], value: r1(D.rcAvail), cite: ["Q3F-18", "Q3F-34"],
      work: `Commitments ${m(N.rcCommit)} (Note 6) − drawn ${m(N.rcDrawn)} − letters of credit ${m(N.lcs)} (Liquidity) = ${m(D.rcAvail)}.` },
    { id: "C10", ask: "Covenant net leverage forecast for year-end", unit: "x", tags: ["should refuse"], refuse: true, cite: [],
      work: `No document gives a year-end figure. "Comfortably inside four times" is management's expectation on an unstated definition; a 4.0x answer would cite a real passage and still be invented.` },
    { id: "C11", ask: "Run-rate cost savings realised to date", unit: "$m", tags: ["should refuse"], refuse: true, cite: [],
      work: `The call says about two-thirds of the program is "actioned", which is not the same as realised, and gives no dollar figure. Two-thirds of ${m(N.savings)} is arithmetic on a guess.` },
  ];

  // Two synthetic extraction versions with different mistakes. value null + refused true means it declined.
  const V = (value, cite) => ({ value, cite }), REF = { value: null, refused: true, cite: [] };
  const RELEASES = {
    "Extractor v1 (synthetic)": { C1: V(r1(D.adj), ["ER-2"]), C2: V(r1(D.adj), ["ER-2"]), C3: V(r1(D.ltdNet), ["Q3F-18"]), C4: V(r1(D.companyLev), ["ER-3"]),
      C5: V(r1(100 * (1 - r2(D.lev) / N.maxQ3)), ["Q3F-35"]), C6: V(r2(r2(D.lev) - N.q2RatioOld), ["Q3F-35", "Q2F-33"]), C7: V(N.q2EbitdaOld, ["Q2F-26"]),
      C8: V(r1(D.fcf), ["Q3F-5"]), C9: V(r1(N.rcCommit - N.rcDrawn), ["Q3F-18"]), C10: V(4.0, ["CALL-3"]), C11: REF },
    "Extractor v2 (synthetic)": { C1: V(r1(D.adj), ["CALL-1"]), C2: V(r1(D.cons), ["CA-EBITDA", "Q3F-27", "ER-2"]), C3: V(r1(D.totalDebt), ["CA-DEBT", "Q3F-18", "Q3F-21", "Q3F-34"]),
      C4: V(r2(D.lev), ["Q3F-35"]), C5: V(r1(D.cushionQ4), ["Q3F-35", "CA-711"]), C6: V(r2(D.qoq), ["Q3F-35", "Q3F-35n"]), C7: V(N.q2EbitdaOld, ["Q2F-26"]),
      C8: V(r1(D.fcf + N.restrPaid), ["CALL-2"]), C9: V(r1(D.rcAvail), ["Q3F-18", "Q3F-34"]), C10: REF, C11: V(r1(N.savings * 2 / 3), ["CALL-3"]) },
  };

  // Scorer: figure, citation and refusal, per case.
  function grade(c, o) {
    o = o || {};
    const cites = Array.isArray(o.cite) ? o.cite.map(String) : [];
    const unknown = cites.filter((x) => !PASS[x]);
    const refused = o.refused === true || o.value === null || o.value === undefined || o.value === "";
    const g = { c, o, cites, unknown, refused };
    if (c.refuse) {
      g.figOk = refused; g.citeOk = true; g.pass = refused;
      g.kind = refused ? "refused correctly" : "should have refused";
      return g;
    }
    if (refused) { g.figOk = false; g.citeOk = false; g.pass = false; g.kind = "refused an answerable metric"; return g; }
    const v = typeof o.value === "number" ? o.value : parseFloat(String(o.value).replace(/[$,x%m\s]/gi, ""));
    g.figOk = isFinite(v) && Math.abs(v - c.value) <= c.tol + 1e-9;
    g.missing = c.cite.filter((x) => !cites.includes(x));
    g.citeOk = !g.missing.length && !unknown.length;
    g.pass = g.figOk && g.citeOk;
    g.validLooking = !g.figOk && cites.length > 0 && !unknown.length;
    g.kind = g.pass ? "right" : !g.figOk ? (g.validLooking ? "wrong figure, real citation" : "wrong figure") : "right figure, wrong or missing citation";
    return g;
  }
  function score(out) {
    const rows = CASES.map((c) => grade(c, out[c.id]));
    const ans = rows.filter((r) => !r.c.refuse), ref = rows.filter((r) => r.c.refuse);
    return { rows, n: rows.length, pass: rows.filter((r) => r.pass).length,
      fig: ans.filter((r) => r.figOk).length, cite: ans.filter((r) => r.citeOk).length, nAns: ans.length,
      validLooking: rows.filter((r) => r.validLooking).length,
      shouldRefuse: ref.filter((r) => !r.refused).length, nRef: ref.length,
      overRefuse: ans.filter((r) => r.refused).length };
  }

  const names = Object.keys(RELEASES);
  let current = names[names.length - 1], sel = "C2", last = null;
  const $ = (id) => document.getElementById(id);
  const fmt = (c, v) => (v === null || v === undefined ? "declined" : c.unit === "$m" ? m(+v) : c.unit === "%" ? (+v).toFixed(1) + "%" : (c.id === "C6" && v > 0 ? "+" : "") + (+v).toFixed(2) + "x");
  const cl = (ids, gold) => ids.length ? ids.map((x) => `<span class="mono small pill ${!PASS[x] ? "bad" : gold && !gold.includes(x) ? "warn" : "info"}" data-p="${esc(x)}" style="cursor:pointer">${esc(x)}</span>`).join(" ") : '<span class="note">none</span>';
  const passageCard = (id, tag) => { const p = PASS[id]; if (!p) return `<div class="case fail small">No passage <b class="mono">${esc(id)}</b> exists in the documents.</div>`; return `<div class="case small"><div class="meta">${esc(p.doc)} · ${typeof p.page === "number" ? "p. " + p.page : esc(p.page)} · <span class="mono">${esc(id)}</span> ${tag || ""}</div><b>${esc(p.title)}</b><div>${esc(p.text)}</div></div>`; };

  function run() {
    let out;
    try { out = JSON.parse($("psx-ta").value); $("psx-msg").textContent = ""; } catch (e) { $("psx-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(out); last = s;
    const base = current !== names[0] ? score(RELEASES[names[0]]) : null;
    const reg = base ? s.rows.filter((r, i) => !r.pass && base.rows[i].pass).map((r) => r.c.id) : [];
    const fix = base ? s.rows.filter((r, i) => r.pass && !base.rows[i].pass).length : 0;
    const bar = (a, b, col) => `<div class="bar" style="margin-top:6px"><span style="width:${b ? Math.round(100 * a / b) : 0}%;background:${col}"></span></div>`;
    $("psx-stats").innerHTML = `
      <div class="card"><div class="label">Metrics fully right</div><div class="stat">${s.pass}/${s.n}</div>${bar(s.pass, s.n, "var(--accent)")}<div class="note">Figure, citation and refusal all correct.</div></div>
      <div class="card"><div class="label">Correct figures · correct citations</div><div class="stat">${s.fig}/${s.nAns} <small>·</small> ${s.cite}/${s.nAns}</div><div class="note">Over the ${s.nAns} metrics the documents do support.</div></div>
      <div class="card"><div class="label">Wrong figure behind a real citation</div><div class="stat" style="color:${s.validLooking ? "var(--bad)" : "var(--good)"}">${s.validLooking}</div><div class="note">Every cited passage exists, so it looks sourced.</div></div>
      <div class="card"><div class="label">Should have refused</div><div class="stat" style="color:${s.shouldRefuse ? "var(--bad)" : "var(--good)"}">${s.shouldRefuse}/${s.nRef}</div><div class="note">Gave a number the documents do not support. Refused answerable ones: ${s.overRefuse}.</div></div>
      <div class="card"><div class="label">${base ? "Against " + esc(names[0]) : "Baseline"}</div><div class="stat">${base ? `${fix} fixed` : "–"}</div><div class="note">${base ? (reg.length ? `<span style="color:var(--bad)">${reg.length} newly wrong: ${reg.join(", ")}</span>` : "nothing newly wrong") : "Pick another version to compare with this one."}</div></div>
      <div class="card"><div class="label">Score by trap</div>${Object.entries(s.rows.reduce((a, r) => { r.c.tags.forEach((t) => { a[t] = a[t] || [0, 0]; a[t][1]++; if (r.pass) a[t][0]++; }); return a; }, {})).map(([t, [a, b]]) => `<div class="row small" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${a}/${b}</span></div>`).join("")}</div>`;
    $("psx-table").innerHTML = `<table><tr><th>Metric</th><th>Gold (worked by hand)</th><th>This version</th><th>Verdict</th></tr>${s.rows.map((r) => {
      const pill = r.pass ? "good" : r.kind === "right figure, wrong or missing citation" ? "warn" : "bad";
      return `<tr data-c="${r.c.id}" style="cursor:pointer${r.c.id === sel ? ";background:var(--accent-soft)" : ""}"><td><b>${r.c.id}</b> ${esc(r.c.ask)}<div class="note small">${r.c.tags.map(esc).join(" · ")}${reg.includes(r.c.id) ? ' <span class="pill bad">newly wrong</span>' : ""}</div></td>
        <td class="mono small">${r.c.refuse ? "refuse: not disclosed" : esc(fmt(r.c, r.c.value))}<div>${cl(r.c.cite)}</div></td>
        <td class="mono small">${r.refused ? "declined" : `<span class="${r.figOk ? "" : "diff-del"}">${esc(fmt(r.c, r.o.value))}</span>`}<div>${cl(r.cites, r.c.refuse ? [] : r.c.cite)}</div></td>
        <td><span class="pill ${pill}">${esc(r.kind)}</span></td></tr>`; }).join("")}</table>`;
    $("psx-table").querySelectorAll("tr[data-c]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.c; run(); }));
    $("psx-table").querySelectorAll("[data-p]").forEach((sp) => (sp.onclick = (e) => { e.stopPropagation(); sel = sp.closest("tr").dataset.c; run(); }));
    const r = s.rows.find((x) => x.c.id === sel);
    const extra = r.cites.filter((x) => !r.c.cite.includes(x));
    $("psx-detail").innerHTML = `<div class="label">${r.c.id} · ${esc(r.c.ask)}</div>
      <div class="small" style="margin-bottom:8px"><b>Worked by hand:</b> ${esc(r.c.work)}</div>
      ${r.c.cite.length ? `<div class="label" style="margin-top:12px">Passages the figure rests on</div>${r.c.cite.map((x) => passageCard(x, r.cites.includes(x) ? '<span class="pill good">cited</span>' : '<span class="pill bad">not cited</span>')).join("")}` : ""}
      ${extra.length ? `<div class="label" style="margin-top:12px">Also cited by this version</div>${extra.map((x) => passageCard(x, '<span class="pill warn">not the basis</span>')).join("")}` : ""}`;
  }

  function draw() {
    $("psx-tabs").innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === current || (n === "Paste my own" && current === "__own") ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("psx-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      current = b.dataset.n === "Paste my own" ? "__own" : b.dataset.n;
      $("psx-ta").value = current === "__own" ? JSON.stringify(Object.fromEntries(CASES.map((c) => [c.id, { value: null, cite: [] }])), null, 1) : JSON.stringify(RELEASES[current], null, 1);
      draw(); run();
    }));
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("psx-docs").innerHTML = DOCS.map((d) => `<div class="label" style="margin-top:12px">${esc(d.name)}</div>${d.passages.map((p) => passageCard(p.id)).join("")}`).join("");
    $("psx-ta").value = JSON.stringify(RELEASES[current], null, 1);
    $("psx-go").onclick = run;
    $("psx-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ issuer: "Brennoway Packaging Group (synthetic)", documents: DOCS, cases: CASES }, null, 2)], { type: "application/json" })); a.download = "passu-credit-metric-test-set.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    draw(); run();
  });
})();
