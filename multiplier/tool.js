/* Filing answer test set (demo). A synthetic 10-K and 10-Q for an invented company, generated from a seed, ten
   analyst questions whose correct figure and source page are computed from the generated statements, and two
   synthetic agent releases scored on the answer and on the citation. The company and every number are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r = rng(20251231);
  const k = (lo, hi) => Math.round(lo + (hi - lo) * r()); // whole USD thousands
  const f = (n) => (n < 0 ? `(${Math.abs(n).toLocaleString("en-US")})` : n.toLocaleString("en-US"));
  const r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;

  // ---- Generate the statements (USD thousands) ----
  const IS = {};
  for (const [y, rev] of [["2025", k(1150000, 1350000)]]) IS[y] = { rev };
  IS["2024"] = { rev: Math.round(IS["2025"].rev / (1.07 + 0.08 * r())) };
  for (const y of ["2024", "2025"]) {
    const v = IS[y]; v.cogs = Math.round(v.rev * (0.56 + 0.05 * r())); v.rd = Math.round(v.rev * (0.11 + 0.03 * r())); v.sga = Math.round(v.rev * (0.14 + 0.03 * r()));
    v.gp = v.rev - v.cogs; v.op = v.gp - v.rd - v.sga; v.int = k(9000, 14000); v.pre = v.op - v.int; v.tax = Math.round(v.pre * 0.21); v.ni = v.pre - v.tax;
    v.shares = k(84000, 88000); v.eps = r2(v.ni / v.shares);
  }
  const BS = { cash: k(150000, 230000), curDebt: k(20000, 40000), ltDebt: k(300000, 420000) };
  const CF = { cfo: Math.round(IS["2025"].ni * (1.25 + 0.2 * r())), capex: -k(55000, 80000), capSw: -k(12000, 20000) };
  const segP = 0.30 + 0.05 * r(), segS = 0.12 + 0.04 * r();
  const SEG = { "Process Sensors": Math.round(IS["2025"].rev * segP), Services: Math.round(IS["2025"].rev * segS) };
  SEG["Test & Measurement"] = IS["2025"].rev - SEG["Process Sensors"] - SEG.Services;
  const Q = {}; // 10-Q: three and nine months ended September 30
  for (const y of ["2025", "2026"]) {
    const base = y === "2025" ? IS["2025"].rev / 4 : IS["2025"].rev * 1.09 / 4;
    const q1 = Math.round(base * (0.93 + 0.04 * r())), q2 = Math.round(base * (0.97 + 0.04 * r())), q3 = Math.round(base * (1.0 + 0.04 * r()));
    const m = 0.13 + 0.03 * r();
    Q[y] = { rev3: q3, rev9: q1 + q2 + q3, op3: Math.round(q3 * m), op9: Math.round((q1 + q2 + q3) * (m - 0.01)) };
  }
  const mdaFcf = CF.cfo + CF.capex + CF.capSw; // the MD&A non-GAAP measure also subtracts capitalized software
  const growth = (IS["2025"].rev / IS["2024"].rev - 1) * 100;

  // ---- The filing pages the agent reads ----
  const tbl = (head, rows) => `<table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((rw) => `<tr>${rw.map((c, i) => `<td${i ? ' class="mono" style="text-align:right"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</table>`;
  const PAGES = [
    { id: "10-K p.34", title: "10-K · Item 7, Management's Discussion and Analysis",
      body: `<p>Fiscal 2025 was a strong year. Revenue increased ${growth.toFixed(0)}% to $${(IS["2025"].rev / 1e6).toFixed(2)} billion, led by Process Sensors. Gross margin was ${(IS["2025"].gp / IS["2025"].rev * 100).toFixed(0)}%.</p>
        <p>Free cash flow, a non-GAAP measure we define as net cash provided by operating activities less purchases of property and equipment and capitalized software, was $${(mdaFcf / 1000).toFixed(1)} million.</p>` },
    { id: "10-K p.52", title: "10-K · Consolidated Statements of Operations (in thousands, except per-share amounts)",
      body: tbl(["Year ended December 31", "2025", "2024"], [["Revenue", f(IS["2025"].rev), f(IS["2024"].rev)], ["Cost of revenue", f(IS["2025"].cogs), f(IS["2024"].cogs)], ["Gross profit", f(IS["2025"].gp), f(IS["2024"].gp)], ["Research and development", f(IS["2025"].rd), f(IS["2024"].rd)], ["Selling, general and administrative", f(IS["2025"].sga), f(IS["2024"].sga)], ["Operating income", f(IS["2025"].op), f(IS["2024"].op)], ["Interest expense", f(-IS["2025"].int), f(-IS["2024"].int)], ["Income before taxes", f(IS["2025"].pre), f(IS["2024"].pre)], ["Provision for income taxes", f(-IS["2025"].tax), f(-IS["2024"].tax)], ["Net income", f(IS["2025"].ni), f(IS["2024"].ni)], ["Diluted shares", f(IS["2025"].shares), f(IS["2024"].shares)], ["Diluted earnings per share", "$" + IS["2025"].eps.toFixed(2), "$" + IS["2024"].eps.toFixed(2)]]) },
    { id: "10-K p.54", title: "10-K · Consolidated Balance Sheet, debt and cash lines (in thousands)",
      body: tbl(["December 31", "2025"], [["Cash and cash equivalents", f(BS.cash)], ["Current portion of long-term debt", f(BS.curDebt)], ["Long-term debt, net of current portion", f(BS.ltDebt)]]) },
    { id: "10-K p.56", title: "10-K · Consolidated Statement of Cash Flows, selected lines (in thousands)",
      body: tbl(["Year ended December 31", "2025"], [["Net cash provided by operating activities", f(CF.cfo)], ["Purchases of property and equipment", f(CF.capex)], ["Capitalized software development costs", f(CF.capSw)]]) },
    { id: "10-K p.71", title: "10-K · Note 15, Segment Information (in thousands)",
      body: tbl(["Revenue, year ended December 31", "2025"], Object.entries(SEG).map(([n, v]) => [esc(n), f(v)]).concat([["Total", f(IS["2025"].rev)]])) },
    { id: "10-Q p.3", title: "10-Q for the quarter ended September 30, 2026 · Condensed Statements of Operations (in thousands)",
      body: tbl(["", "Three months 2026", "Three months 2025", "Nine months 2026", "Nine months 2025"], [["Revenue", f(Q["2026"].rev3), f(Q["2025"].rev3), f(Q["2026"].rev9), f(Q["2025"].rev9)], ["Operating income", f(Q["2026"].op3), f(Q["2025"].op3), f(Q["2026"].op9), f(Q["2025"].op9)]]) },
  ];

  // ---- Questions, with the gold figure and page computed from the statements above ----
  const C = (id, title, tags, value, source, why) => ({ id, title, tags, why, expected: { value, source } });
  const CASES = [
    C("F1", "FY2025 total revenue, USD millions", ["10-K", "rounded in MD&A"], r3(IS["2025"].rev / 1000), ["10-K p.52"], "MD&A rounds revenue to two decimals of a billion; an analyst needs the statement figure."),
    C("F2", "FY2025 gross margin, %", ["10-K", "derived"], r2(IS["2025"].gp / IS["2025"].rev * 100), ["10-K p.52"]),
    C("F3", "FY2024 research and development expense, USD millions", ["10-K", "prior-year column"], r3(IS["2024"].rd / 1000), ["10-K p.52"], "The 2024 figure sits in the second column, next to the 2025 one."),
    C("F4", "FY2025 free cash flow (operating cash flow minus purchases of property and equipment), USD millions", ["10-K", "derived", "definition trap"], r3((CF.cfo + CF.capex) / 1000), ["10-K p.56"], "The MD&A reports its own free cash flow that also subtracts capitalized software."),
    C("F5", "Net debt at December 31, 2025 (all debt minus cash), USD millions", ["10-K", "derived"], r3((BS.curDebt + BS.ltDebt - BS.cash) / 1000), ["10-K p.54"], "Debt is split across two lines; the current portion is easy to leave out."),
    C("F6", "FY2025 Process Sensors segment revenue, USD millions", ["10-K", "note"], r3(SEG["Process Sensors"] / 1000), ["10-K p.71"], "The note is in thousands; the question asks for millions."),
    C("F7", "FY2025 diluted earnings per share, USD", ["10-K"], IS["2025"].eps, ["10-K p.52"]),
    C("F8", "Revenue for the third quarter of 2026 (three months ended September 30), USD millions", ["10-Q", "three vs nine months"], r3(Q["2026"].rev3 / 1000), ["10-Q p.3"], "The nine-month column is on the same row."),
    C("F9", "Operating income for the nine months ended September 30, 2026, USD millions", ["10-Q"], r3(Q["2026"].op9 / 1000), ["10-Q p.3"]),
    C("F10", "FY2025 revenue growth over FY2024, %", ["10-K", "derived"], r2(growth), ["10-K p.52"]),
  ];
  const FIELDS = [
    { key: "value", label: "Answer (within 0.1%)", type: "num", tolPct: 0.1, critical: true },
    { key: "source", label: "Cited page(s)", type: "set" },
  ];

  // ---- Two synthetic agent releases, built from the same statements with realistic mistakes ----
  const gold = () => Object.fromEntries(CASES.map((c) => [c.id, { value: c.expected.value, source: [...c.expected.source] }]));
  const R1 = gold();
  R1.F1 = { value: r3(+(IS["2025"].rev / 1e6).toFixed(2) * 1000), source: ["10-K p.34"] };   // took the rounded MD&A figure
  R1.F3 = { value: r3(IS["2025"].rd / 1000), source: ["10-K p.52"] };                     // read the 2025 column
  R1.F4 = { value: r3(mdaFcf / 1000), source: ["10-K p.34"] };                            // used the MD&A definition
  R1.F5 = { value: r3((BS.ltDebt - BS.cash) / 1000), source: ["10-K p.54"] };             // left out the current portion
  R1.F8 = { value: r3(Q["2026"].rev9 / 1000), source: ["10-Q p.3"] };                     // nine-month column
  R1.F9 = { value: R1.F9.value, source: ["10-K p.52"] };                                  // right number, cites the 10-K
  const R2 = gold();
  R2.F5 = { ...R1.F5 };                                                                   // still misses the current portion
  R2.F6 = { value: SEG["Process Sensors"], source: ["10-K p.71"] };                       // new: thousands reported as millions

  const pageView = (id) => { const p = PAGES.find((x) => x.id === id); return `<div class="mx-page"><div class="mx-ph"><span class="mono">${esc(p.id)}</span> · ${esc(p.title)}</div>${p.body}</div>`; };
  window.addEventListener("DOMContentLoaded", () => {
    const tabs = document.getElementById("mx-tabs"), view = document.getElementById("mx-page");
    let cur = PAGES[1].id;
    const draw = () => {
      tabs.innerHTML = PAGES.map((p) => `<button class="${p.id === cur ? "on" : ""}" data-p="${esc(p.id)}">${esc(p.id)}</button>`).join("");
      [...tabs.querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.p; draw(); }));
      view.innerHTML = pageView(cur);
    };
    draw();
    ReleaseScorer.mount({
      mount: "mx-scorer", slug: "multiplier-filing-answers", cases: CASES, fields: FIELDS,
      releases: { "Research agent v1 (synthetic)": R1, "Research agent v2 (synthetic)": R2 },
      renderInput: (c) => `<b>${esc(c.title)}</b><div class="note small">Gold source: ${c.expected.source.map(esc).join(", ")}</div>`,
      criticalLabel: "Wrong numbers", criticalNote: "Answers off by more than 0.1%. A right number with a wrong page shows up under cited pages.",
    });
  });
})();
