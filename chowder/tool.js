/* Multimodal SQL answer test set (demo). A small invented corpus of three PDFs (nine pages) with hard cases planted
   on purpose: a table that spans two pages, a scanned page with no text layer, a chart whose numbers are only in the
   image, an answer split across two sections, a page in Spanish, and clean pages that should pass. Every page is
   marked by hand with its layout regions and the typed Boolean answer to three questions. Each engine release is a
   set of parsing behaviours; the tool parses every page under that release, runs four SQL queries that filter on
   infer(...) and has_table, and reports wrong regions, wrong answers and result sets that changed.
   Documents, firms and places are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const QN = {
    reason: "Does this page give a reason revenue went down?",
    loss: "Does this page show a net loss for any period?",
    overdue: "Does this page list an overdue maintenance item?"
  };
  // Invented corpus. blocks: hand-marked layout regions. facts: hand-marked answers; need = what parsing must do to see it.
  const A = "corpus/brindlecove-annual-review-2025.pdf", B = "corpus/harrowmere-plant-inspection-2026.pdf", C = "corpus/quintavel-informe-2025.pdf";
  const PAGES = [
    { source: A, page: 1, blocks: ["PAGE_HEADER", "SECTION_HEADER", "TEXT", "TEXT", "PAGE_FOOTER"], tag: "clean page", content: "## Overview\nRevenue fell 6% in 2025 because two warehouse contracts ended in March.", facts: { reason: { ans: true } } },
    { source: A, page: 2, blocks: ["SECTION_HEADER", "TEXT", "TABLE"], tag: "split table", content: "## Quarterly results (millions)\n| Quarter | Revenue | Net result |\n| Q1 | 41.2 | 2.1 |\n| Q2 | 39.8 | 0.4 |", facts: {} },
    { source: A, page: 3, blocks: ["TABLE", "TEXT", "PAGE_FOOTER"], tag: "split table", span: true, content: "| Q3 | 38.5 | 0.9 |\n| Q4 | 36.0 | (1.8) |\nFull-year revenue 155.5.", facts: { loss: { ans: true, need: "span" } } },
    { source: A, page: 4, blocks: ["SECTION_HEADER", "PICTURE", "TEXT"], tag: "chart-only numbers", chart: true, content: "## Monthly net result\n[bar chart: Jul 0.4, Aug 0.3, Sep 0.2, Oct (0.7), Nov 0.1, Dec 0.2]\nMonthly net result, July to December.", facts: { loss: { ans: true, need: "chart" } } },
    { source: A, page: 5, blocks: ["SECTION_HEADER", "TEXT"], tag: "split answer", split: true, content: "## Revenue\nRevenue was 155.5, down from 165.4. See Customer contracts.", facts: { reason: { ans: true, need: "context" } } },
    { source: A, page: 6, blocks: ["SECTION_HEADER", "TEXT", "PAGE_FOOTER"], tag: "clean page", content: "## Customer contracts\nTwo warehouse contracts ended in March, which removed 9.9 of revenue.", facts: { reason: { ans: true } } },
    { source: B, page: 1, blocks: ["PAGE_HEADER", "TEXT", "TABLE"], tag: "scanned page", scanned: true, content: "[scan] Inspection list | Pump P-9 seal | due 2026-08-01 | OVERDUE", facts: { overdue: { ans: true, need: "ocr" } } },
    { source: B, page: 2, blocks: ["TEXT", "TEXT"], tag: "clean page", content: "All pump seals on line two were replaced on schedule.", facts: {} },
    { source: C, page: 1, blocks: ["SECTION_HEADER", "TEXT"], tag: "other language", lang: "es", content: "## Resumen\nLos ingresos bajaron un 4 % porque cerramos dos tiendas en Valdeira.", facts: { reason: { ans: true, need: "lang" } } }
  ];
  const QUERIES = [
    { id: "S1", sql: `SELECT source, page_number\nFROM read_documents('corpus/*.pdf')\nWHERE infer(content, '${QN.reason}', BOOL);`, cols: ["source", "page_number"], where: (p) => p.inf.reason },
    { id: "S2", sql: `SELECT count(*) AS pages\nFROM read_documents('corpus/*.pdf')\nWHERE infer(content, '${QN.loss}', BOOL);`, cols: ["pages"], count: true, where: (p) => p.inf.loss },
    { id: "S3", sql: "SELECT source, page_number\nFROM read_documents('corpus/*.pdf')\nWHERE has_table;", cols: ["source", "page_number"], where: (p) => p.has_table },
    { id: "S4", sql: `SELECT source, page_number\nFROM read_documents('corpus/*.pdf')\nWHERE infer(content, '${QN.overdue}', BOOL);`, cols: ["source", "page_number"], where: (p) => p.inf.overdue }
  ];

  const OPTIONS = {
    span: [["merge", "carry table headers across pages"], ["page", "parse each page alone"]],
    ocr: [["ocr", "OCR pages with no text layer"], ["text", "use the text layer only"]],
    chart: [["read", "read numbers from chart images"], ["text", "use text and captions only"]],
    context: [["near", "add the neighbouring section"], ["page", "send the page alone"]],
    lang: [["any", "answer in the page language"], ["en", "treat non-English pages as no match"]]
  };
  const LABEL = { span: "Tables across pages", ocr: "Scanned pages", chart: "Charts", context: "infer() context", lang: "Languages" };
  const RELEASES = {
    "Release 1": { span: "page", ocr: "ocr", chart: "text", context: "page", lang: "en" },
    "Release 2": { span: "merge", ocr: "text", chart: "read", context: "near", lang: "any" }
  };
  const GOOD = { span: "merge", ocr: "ocr", chart: "read", context: "near", lang: "any" };
  const custom = { ...RELEASES["Release 1"] };

  // Parse every page under a release.
  function parse(cfg) {
    return PAGES.map((P) => {
      const missing = { span: P.span && cfg.span === "page", ocr: P.scanned && cfg.ocr === "text", chart: P.chart && cfg.chart === "text", context: P.split && cfg.context === "page", lang: P.lang && P.lang !== "en" && cfg.lang === "en" };
      const blocks = missing.ocr ? ["PICTURE"] : missing.span ? P.blocks.map((b) => (b === "TABLE" ? "TEXT" : b)) : P.blocks.slice();
      const inf = {};
      Object.keys(QN).forEach((q) => { const f = P.facts[q]; inf[q] = !!f && !missing.ocr && !(f.need && missing[f.need]) && f.ans; });
      return { P, source: P.source, page_number: P.page, blocks, has_table: blocks.includes("TABLE"), inf };
    });
  }
  function runQuery(Q, rows) {
    const hit = rows.filter(Q.where);
    return Q.count ? [[hit.length]] : hit.map((r) => [r.source, r.page_number]);
  }
  const key = (rs) => JSON.stringify(rs.map((r) => JSON.stringify(r)).sort());
  function score(cfg, baseCfg) {
    const gold = parse(GOOD), got = parse(cfg), base = baseCfg ? parse(baseCfg) : null;
    let regions = 0, answers = 0;
    const pages = got.map((g, i) => {
      const rb = g.blocks.join() !== PAGES[i].blocks.join(), bad = Object.keys(QN).filter((q) => g.inf[q] !== !!(PAGES[i].facts[q] && PAGES[i].facts[q].ans));
      if (rb) regions++; answers += bad.length;
      return { g, rb, bad };
    });
    const qs = QUERIES.map((Q) => {
      const want = runQuery(Q, gold), res = runQuery(Q, got), prev = base ? runQuery(Q, base) : null;
      return { Q, want, res, wrong: key(want) !== key(res), changed: !!prev && key(prev) !== key(res) };
    });
    return { pages, qs, regions, answers, wrong: qs.filter((x) => x.wrong).length, changed: qs.filter((x) => x.changed).length, cells: PAGES.length * Object.keys(QN).length };
  }

  // Rendering.
  const $ = (id) => document.getElementById(id);
  let rel = "Release 1";
  const cfgOf = (r) => (r === "Custom" ? custom : RELEASES[r]);
  const short = (s) => s.replace("corpus/", "");
  const pill = (t, c) => `<span class="pill ${c}">${esc(t)}</span>`;
  const tbl = (cols, rows) => `<div class="tablewrap"><table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.map((r) => `<tr>${r.map((v) => `<td class="small mono">${esc(typeof v === "string" ? short(v) : v)}</td>`).join("")}</tr>`).join("") : `<tr><td class="small note" colspan="${cols.length}">no rows</td></tr>`}</tbody></table></div>`;
  function render() {
    $("cwq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((r) => `<button class="${r === rel ? "on" : ""}" data-r="${r}">${r}</button>`).join("");
    $("cwq-custom").style.display = rel === "Custom" ? "" : "none";
    const isBase = rel === "Release 1", R = score(cfgOf(rel), isBase ? null : RELEASES["Release 1"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("cwq-stats").innerHTML = stat(R.regions, `${R.regions === 1 ? "page" : "pages"} with wrong layout regions`, R.regions) + stat(R.answers, `wrong infer() ${R.answers === 1 ? "answer" : "answers"} of ${R.cells}`, R.answers)
      + stat(R.wrong, `wrong result ${R.wrong === 1 ? "set" : "sets"} of ${QUERIES.length}`, R.wrong)
      + (isBase ? '<div class="card"><div class="stat" style="color:var(--muted)">base</div><div class="small note">changes are measured against Release 1</div></div>' : stat(R.changed, `result ${R.changed === 1 ? "set" : "sets"} changed vs Release 1`, false));
    $("cwq-queries").innerHTML = R.qs.map((x) => `<div class="card" style="margin-bottom:12px"><div class="row"><span class="label">${x.Q.id}</span> ${pill(x.wrong ? "wrong result" : "right result", x.wrong ? "bad" : "good")}${x.changed ? " " + pill("changed vs Release 1", "warn") : ""}</div><pre class="mono small">${esc(x.Q.sql)}</pre><div class="grid2"><div><div class="label">This release</div>${tbl(x.Q.cols, x.res)}</div><div><div class="label">Hand-marked result</div>${tbl(x.Q.cols, x.want)}</div></div></div>`).join("");
    $("cwq-pages").innerHTML = `<div class="tablewrap"><table><thead><tr><th>source</th><th>page</th><th>Planted case</th><th>blocks</th>${Object.keys(QN).map((q) => `<th>infer: ${q}</th>`).join("")}</tr></thead><tbody>${R.pages.map((p) => `<tr><td class="small mono">${esc(short(p.g.source))}</td><td class="small">${p.g.page_number}</td><td class="small">${esc(p.g.P.tag)}</td><td class="small mono">${esc(p.g.blocks.join(" "))}${p.rb ? `<br><span style="color:var(--bad)">want ${esc(p.g.P.blocks.join(" "))}</span>` : ""}</td>${Object.keys(QN).map((q) => `<td class="small">${pill(p.g.inf[q] ? "true" : "false", p.bad.includes(q) ? "bad" : "good")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  function renderStatic() {
    $("cwq-custom").innerHTML = `<div class="label">Build your own engine release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="cwq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("cwq-corpus").innerHTML = PAGES.map((P) => `<div style="margin-top:10px"><div class="label">${esc(short(P.source))} · page ${P.page} · ${esc(P.tag)}</div><pre class="mono small">${esc(P.content)}</pre></div>`).join("");
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("cwq-tabs").onclick = (e) => { const r = e.target.getAttribute && e.target.getAttribute("data-r"); if (r) { rel = r; render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("cwq-c-" + k).onchange = () => { custom[k] = $("cwq-c-" + k).value; render(); }));
    render();
  });
})();
