/* Sourced figure test set (demo). A small synthetic data room (two quarterly filings of an invented listed company,
   management accounts and a customer memo), nine IC-memo questions, the correct figure, document and page for each,
   computed from the same numbers the pages are printed from, and two synthetic releases scored on figure and on
   citation. The company and every number are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const n0 = (v) => v.toLocaleString("en-US");
  // The numbers behind the pages (USD thousands unless stated).
  const Q3 = { rev: 48210, cor: 29760, opex: 12940, ni: 3960, ind: 31450, mun: 16760, cash: 22140, debt: 35600, draw: 8000 };
  const Q3PY = { rev: 42870, cor: 27110, opex: 11780, ni: 2870 };
  const Q2 = { rev: 45630, cor: 28740, opex: 12170, ni: 3410, ind: 29980, mun: 15650, cash: 19870, debt: 35600 };
  const MA = { arr: 12400, cust: 418, octRev: 16920, backlog: 61300, munBacklog: 24800 };
  const CC = { top1: 14, top10: 47 };
  const gp = (x) => x.rev - x.cor, oi = (x) => gp(x) - x.opex;
  const tbl = (head, rows) => `<table class="vs-t"><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="mono"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</table>`;
  const filing = (q, label, py, end) => [
    `<b>Calder Pumps Ltd</b> (synthetic company)<br>Quarterly report for the quarter ended ${end}<br>${label}`,
    `<b>Highlights</b><br>Revenue for the quarter was $${(q.rev / 1000).toFixed(1)} million${py ? `, up ${Math.round((100 * (q.rev - py.rev)) / py.rev)}% from $${(py.rev / 1000).toFixed(1)} million a year earlier` : ""}. Operating income was $${(oi(q) / 1000).toFixed(1)} million.`,
    `<b>Condensed income statement</b> (USD thousands)` + tbl(["", label].concat(py ? ["Same quarter last year"] : []), [["Revenue", "rev"], ["Cost of revenue", "cor"], ["Gross profit", gp], ["Operating expenses", "opex"], ["Operating income", oi], ["Net income", "ni"]].map(([l, k]) => [l, ...[q].concat(py ? [py] : []).map((x) => n0(typeof k === "function" ? k(x) : x[k]))])),
    `<b>Segment revenue</b> (USD thousands)` + tbl(["Segment", label], [["Industrial", n0(q.ind)], ["Municipal", n0(q.mun)], ["Total", n0(q.ind + q.mun)]]),
    `<b>Condensed balance sheet</b> at ${end} (USD thousands)` + tbl(["", ""], [["Cash and equivalents", n0(q.cash)], ["Total debt", n0(q.debt)]]),
  ];
  const DOCS = {
    D1: { name: "Calder Pumps quarterly report Q3 FY2026", pages: [...filing(Q3, "Q3 FY2026", Q3PY, "30 Sep 2026"), `<b>Note 7. Subsequent event</b><br>On 15 Oct 2026 the company drew a further $${(Q3.draw / 1000).toFixed(1)} million on its existing term loan. No other borrowings changed.`] },
    D2: { name: "Calder Pumps quarterly report Q2 FY2026", pages: filing(Q2, "Q2 FY2026", null, "30 Jun 2026") },
    D3: { name: "Data room: management accounts, October 2026", pages: [`<b>KPI summary</b><br>Annual recurring revenue from service contracts: $${(MA.arr / 1000).toFixed(1)}m<br>Customers with a service contract: ${MA.cust}`, `<b>October 2026 P&amp;L</b> (USD thousands)` + tbl(["", "Oct 2026"], [["Revenue", n0(MA.octRev)]]), `<b>Order backlog at 31 Oct 2026</b> (USD thousands)` + tbl(["", ""], [["Total backlog", n0(MA.backlog)], ["of which municipal", n0(MA.munBacklog)]])] },
    D4: { name: "Data room: customer concentration memo", pages: [`<b>Largest customer</b><br>The largest customer, a regional water utility, accounted for ${CC.top1}% of FY2025 revenue.`, `<b>Top ten customers</b><br>The ten largest customers accounted for ${CC.top10}% of revenue in the nine months to 30 Sep 2026.`] },
  };
  const r1 = (x) => Math.round(x * 10) / 10;
  const Q = (id, q, tags, expected, why) => ({ id, title: q, tags, expected, why });
  const CASES = [
    Q("F1", "Revenue for Q3 FY2026, exact figure, USD thousands", ["filing", "rounded vs exact"], { figure: Q3.rev, doc: "D1", page: 3 }, "The highlights page rounds to $48.2 million; the exact figure is in the income statement."),
    Q("F2", "Gross margin for Q3 FY2026, %", ["filing", "computed"], { figure: r1((100 * gp(Q3)) / Q3.rev), doc: "D1", page: 3 }),
    Q("F3", "Revenue growth, Q3 FY2026 over the same quarter last year, %", ["filing", "computed"], { figure: r1((100 * (Q3.rev - Q3PY.rev)) / Q3PY.rev), doc: "D1", page: 3 }, "The exact growth comes from the income statement; the highlights page only gives a rounded percentage."),
    Q("F4", "Industrial segment revenue for Q3 FY2026, USD thousands", ["filing", "last quarter trap"], { figure: Q3.ind, doc: "D1", page: 4 }, "The Q2 report has the same table on the same page with last quarter's number."),
    Q("F5", "Cash and equivalents at 30 Sep 2026, USD thousands", ["filing", "last quarter trap"], { figure: Q3.cash, doc: "D1", page: 5 }),
    Q("F6", "Total debt after the October 2026 drawdown, USD thousands", ["filing", "computed"], { figure: Q3.debt + Q3.draw, doc: "D1", page: 6 }, "The balance sheet is at 30 Sep; the note on page 6 adds the October drawdown."),
    Q("F7", "Service contract ARR, USD thousands", ["data room"], { figure: MA.arr, doc: "D3", page: 1 }),
    Q("F8", "Municipal order backlog at 31 Oct 2026, USD thousands", ["data room"], { figure: MA.munBacklog, doc: "D3", page: 3 }),
    Q("F9", "Share of revenue from the top ten customers, nine months to 30 Sep 2026, %", ["data room"], { figure: CC.top10, doc: "D4", page: 2 }, "Page 1 gives the largest single customer, for a different period."),
  ];
  const FIELDS = [
    { key: "figure", label: "Figure", type: "num", tol: 0.05, critical: true },
    { key: "doc", label: "Cited document", type: "label" },
    { key: "page", label: "Cited page", type: "num", tol: 0 },
  ];
  const base = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const R1 = base();
  Object.assign(R1.F1, { figure: 48200, page: 2 }); Object.assign(R1.F3, { figure: 12, page: 2 }); Object.assign(R1.F4, { figure: Q2.ind, doc: "D2" });
  Object.assign(R1.F6, { figure: Q3.debt, page: 5 }); Object.assign(R1.F8, { page: 1 }); Object.assign(R1.F9, { figure: CC.top1, page: 1 });
  const R2 = base();
  Object.assign(R2.F7, { page: 2 }); Object.assign(R2.F8, { page: 1 });
  const RELEASES = { "Memo agent v1 (synthetic)": R1, "Memo agent v2 (synthetic)": R2 };
  function citeTable() {
    const S = window.ReleaseScorer;
    return `<table><tr><th>Release</th><th>Figure and citation right</th><th>Right figure, wrong page</th><th>Right document, wrong page</th><th>Wrong document</th><th>Wrong figure</th></tr>${Object.entries(RELEASES).map(([n, rel]) => {
      const rows = CASES.map((c) => { const o = rel[c.id] || {}; const fig = S.compare(FIELDS[0], c.expected.figure, o.figure).ok, doc = String(o.doc).trim().toUpperCase() === c.expected.doc, page = +o.page === c.expected.page; return { fig, doc, page }; });
      const k = (f) => rows.filter(f).length;
      return `<tr><td>${esc(n)}</td><td class="mono">${k((r) => r.fig && r.doc && r.page)}/${rows.length}</td><td class="mono">${k((r) => r.fig && r.doc && !r.page)}</td><td class="mono">${k((r) => r.doc && !r.page)}</td><td class="mono">${k((r) => !r.doc)}</td><td class="mono">${k((r) => !r.fig)}</td></tr>`;
    }).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById("vs-doc"), view = document.getElementById("vs-pages");
    sel.innerHTML = Object.entries(DOCS).map(([k, d]) => `<option value="${k}">${k} · ${esc(d.name)} (${d.pages.length} pages)</option>`).join(""); sel.value = "D1";
    const show = () => (view.innerHTML = DOCS[sel.value].pages.map((p, i) => `<div class="case"><div class="meta">${sel.value} · page ${i + 1}</div><div class="small">${p}</div></div>`).join(""));
    sel.oninput = show; show();
    document.getElementById("vs-cite").innerHTML = citeTable();
    ReleaseScorer.mount({
      mount: "vs-scorer", slug: "vectorshift-sourced-figures", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b>`, criticalLabel: "Wrong figures", criticalNote: "A figure that differs from the source by more than rounding to the stated precision.",
    });
  });
})();
