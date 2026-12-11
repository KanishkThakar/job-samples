/* Scoped client module (demo): a document field extraction service, simulated in the browser. Rule-based
   extraction of invoice and contract fields, the same interface a FastAPI endpoint would expose, a test suite
   that runs on the page, switchable planted regressions to show the tests catch them, and a handover checklist
   built from the live test results. Every document, firm and number is invented. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DEFAULT = { dateOrder: "DMY", strictTotal: true, euroDecimal: true };
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const NUM_WORDS = { one: 1, two: 2, three: 3, six: 6, twelve: 12, fifteen: 15, eighteen: 18, thirty: 30, sixty: 60, ninety: 90 };
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null; };

  // ---- the module ----
  function parseDate(s, cfg = DEFAULT) {
    s = String(s || "").trim().replace(/(\d)(st|nd|rd|th)\b/gi, "$1");
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})\b/); if (m) return iso(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/); if (m) return cfg.dateOrder === "DMY" ? iso(+m[3], +m[2], +m[1]) : iso(+m[3], +m[1], +m[2]);
    m = s.match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})\b/); if (m && MONTHS[m[2].toLowerCase()]) return iso(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
    m = s.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/); if (m && MONTHS[m[1].toLowerCase()]) return iso(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
    return null;
  }
  function parseAmount(tok, cfg = DEFAULT) {
    let s = String(tok || "").replace(/INR|USD|EUR|GBP|Rs\.?|[₹$€£\s]/g, "");
    const neg = /^\(.*\)$/.test(s) || /^-/.test(s); s = s.replace(/[()-]/g, "");
    if (cfg.euroDecimal && /^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
    const n = parseFloat(s); return isNaN(n) ? null : neg ? -n : n;
  }
  const MONEY = /((?:INR|USD|EUR|GBP|Rs\.?|[₹$€£])\s?\(?-?\d[\d.,]*\d\)?)\s*$/;
  const CUR = [[/₹|\bRs\.?|\bINR\b/, "INR"], [/\$|\bUSD\b/, "USD"], [/€|\bEUR\b/, "EUR"], [/£|\bGBP\b/, "GBP"]];
  const addDays = (isoDate, n) => { const [y, m, d] = isoDate.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; };
  const numOrWord = (digits, word) => (digits ? +digits : NUM_WORDS[String(word || "").toLowerCase()] || null);

  function extract(text, cfg = DEFAULT) {
    const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const flat = lines.join(" ").replace(/\s+/g, " ");
    const find = (re) => { for (const l of lines) { const m = l.match(re); if (m) return m; } return null; };
    const warnings = [];
    const type = /\binvoice\b/i.test(flat) ? "invoice" : /\bagreement\b|\bcontract\b/i.test(flat) ? "contract" : "unknown";
    if (type === "invoice") {
      const f = {};
      f.vendor = (find(/^from\s*:\s*(.+)$/i) || [, lines[0]])[1];
      f.invoice_number = (find(/invoice\s*(?:no\.?|number|#)\s*[:#]?\s*([A-Z0-9][A-Z0-9/-]*)/i) || [])[1] || null;
      const d = find(/^(?:invoice\s+)?date\s*:\s*(.+)$/i); f.invoice_date = d ? parseDate(d[1], cfg) : null;
      const due = find(/^due\s*date\s*:\s*(.+)$/i), net = find(/\bnet\s*(\d+)\b/i);
      f.due_date = due ? parseDate(due[1], cfg) : net && f.invoice_date ? addDays(f.invoice_date, +net[1]) : null;
      const amt = (re, not) => { const l = lines.find((x) => re.test(x) && !(not && not.test(x)) && MONEY.test(x)); return l ? { v: parseAmount(l.match(MONEY)[1], cfg), l } : null; };
      const tot = cfg.strictTotal ? amt(/\b(amount due|total due|grand total)\b/i) || amt(/\btotal\b/i, /sub\s*-?total|previous|paid/i) : amt(/total/i);
      const sub = amt(/sub\s*-?total/i), tax = amt(/\b(gst|vat|tax)\b/i);
      f.total = tot ? tot.v : null; f.subtotal = sub ? sub.v : null; f.tax = tax ? tax.v : null;
      const curSrc = tot ? tot.l : flat; f.currency = (CUR.find(([re]) => re.test(curSrc)) || [, null])[1];
      if (f.total == null) warnings.push("no total found");
      if (f.subtotal != null && f.tax != null && f.total != null && Math.abs(f.subtotal + f.tax - f.total) > 0.01) warnings.push(`subtotal + tax = ${(f.subtotal + f.tax).toFixed(2)} but total = ${f.total.toFixed(2)}`);
      if (!f.invoice_number) warnings.push("no invoice number");
      return { doc_type: type, fields: f, warnings };
    }
    if (type === "contract") {
      const f = {};
      const eff = flat.match(/(?:as of|effective(?: date)?(?: is)?|dated)[:\s]+(\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4}|[A-Za-z]+\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/i);
      f.effective_date = eff ? parseDate(eff[1], cfg) : null;
      const p = flat.match(/between\s+(.+?)\s*\(["“][^"”]+["”]\)\s*,?\s*and\s+(.+?)\s*\(["“]/i);
      f.parties = p ? [p[1].trim(), p[2].trim()] : [];
      const t = flat.match(/(?:period|term) of\s+(?:([a-z-]+)\s+)?(?:\((\d+)\)\s+|(\d+)\s+)?months/i);
      f.term_months = t ? numOrWord(t[2] || t[3], t[1]) : null;
      const n = flat.match(/(?:([a-z-]+)\s+)?(?:\((\d+)\)\s+|(\d+)\s+)?days['’]?\s+(?:prior\s+)?written notice/i);
      f.notice_days = n ? numOrWord(n[2] || n[3], n[1]) : null;
      const g = flat.match(/governed by the laws of\s+(.+?)[.;]/i); f.governing_law = g ? g[1].trim() : null;
      if (f.parties.length !== 2) warnings.push("could not find both parties");
      if (!f.effective_date) warnings.push("no effective date");
      return { doc_type: type, fields: f, warnings };
    }
    return { doc_type: "unknown", fields: {}, warnings: ["not an invoice or a contract"] };
  }

  // ---- sample documents (invented) ----
  const DOCS = {
    D1: `NORTHWIND SHELVING WORKS
Tax Invoice
Invoice No: 9INV-2026-0412
Invoice Date: 04/11/2026
Bill To: Harbourline Foods Pvt Ltd
Steel shelving units x4        ₹ 48,000.00
Installation                    ₹ 6,500.00
Subtotal                       ₹ 54,500.00
GST 18%                         ₹ 9,810.00
Total Due                      ₹ 64,310.00
Payment terms: Net 30`,
    D2: `From: Copperleaf Analytics Inc.
INVOICE
Invoice #: 9-55120
Date: Nov 9, 2026
Due Date: Dec 9, 2026
Previous balance                 $1,200.00
Dashboard build, phase 2        $11,280.50
Total this invoice              $11,280.50
Amount due                      $12,480.50`,
    D3: `Atelier Brume SARL
Facture / Invoice
Invoice number: 9FR-7781
Date: 2026-10-28
Sous-total / Subtotal          EUR 2.900,00
VAT 20%                          EUR 580,00
Total                          EUR 3.480,00`,
    D4: `MASTER SERVICES AGREEMENT
This Agreement is entered into as of 1st December 2026 between Harbourline Foods Private Limited ("Client") and Quillstone Data Services LLP ("Provider").
The Agreement shall continue for a period of twelve (12) months from the Effective Date.
Either party may terminate this Agreement on thirty (30) days' written notice.
This Agreement is governed by the laws of India.`,
    D5: `SOFTWARE MAINTENANCE CONTRACT
Effective Date: March 3, 2027. This contract is made between Tallow & Finch Ltd (“Customer”) and Orbisoft Systems Ltd (“Vendor”).
Initial term of 24 months, renewing yearly unless either party gives sixty (60) days' prior written notice.
This contract shall be governed by the laws of England and Wales.`,
    D6: `Weekly stand-up notes, 3 Nov 2026
Agreed: ship the export button before Friday.`,
  };
  const GOLD = {
    D1: { doc_type: "invoice", vendor: "NORTHWIND SHELVING WORKS", invoice_number: "9INV-2026-0412", invoice_date: "2026-11-04", due_date: "2026-12-04", currency: "INR", subtotal: 54500, tax: 9810, total: 64310 },
    D2: { doc_type: "invoice", vendor: "Copperleaf Analytics Inc.", invoice_number: "9-55120", invoice_date: "2026-11-09", due_date: "2026-12-09", currency: "USD", total: 12480.5 },
    D3: { doc_type: "invoice", vendor: "Atelier Brume SARL", invoice_number: "9FR-7781", invoice_date: "2026-10-28", currency: "EUR", subtotal: 2900, tax: 580, total: 3480 },
    D4: { doc_type: "contract", effective_date: "2026-12-01", parties: ["Harbourline Foods Private Limited", "Quillstone Data Services LLP"], term_months: 12, notice_days: 30, governing_law: "India" },
    D5: { doc_type: "contract", effective_date: "2027-03-03", parties: ["Tallow & Finch Ltd", "Orbisoft Systems Ltd"], term_months: 24, notice_days: 60, governing_law: "England and Wales" },
    D6: { doc_type: "unknown" },
  };

  // ---- test suite ----
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const T = [];
  const unit = (group, name, fn, exp) => T.push({ group, name, run: (cfg) => { const got = fn(cfg); return { ok: same(got, exp), got, exp }; } });
  [["04/11/2026", "2026-11-04", "day-first numeric date"], ["2026-10-28", "2026-10-28", "ISO date"], ["1st December 2026", "2026-12-01", "ordinal day and month name"], ["Mar 3, 2027", "2027-03-03", "month-name-first date"], ["31/02/2026", null, "impossible date is rejected"]]
    .forEach(([s, e, n]) => unit("parseDate", `${n}: "${s}"`, (cfg) => parseDate(s, cfg), e));
  [["₹ 64,310.00", 64310, "rupee amount"], ["Rs. 1,23,456.50", 123456.5, "Indian digit grouping"], ["EUR 3.480,00", 3480, "European decimal comma"], ["$12,480.50", 12480.5, "dollar amount"], ["(250.00)", -250, "credit in brackets"]]
    .forEach(([s, e, n]) => unit("parseAmount", `${n}: "${s}"`, (cfg) => parseAmount(s, cfg), e));
  for (const [id, g] of Object.entries(GOLD)) for (const [k, v] of Object.entries(g))
    unit(`extract ${id}`, `${id} ${k}`, (cfg) => { const r = extract(DOCS[id], cfg); return k === "doc_type" ? r.doc_type : r.fields[k] === undefined ? null : r.fields[k]; }, v);
  unit("behaviour", "D1 has no arithmetic warning (54,500 + 9,810 = 64,310)", (cfg) => extract(DOCS.D1, cfg).warnings, []);
  unit("behaviour", "unknown document returns a warning, not an error", (cfg) => extract(DOCS.D6, cfg).warnings.length > 0, true);
  unit("behaviour", "same input gives the same output (no hidden state)", (cfg) => same(extract(DOCS.D2, cfg), extract(DOCS.D2, cfg)), true);

  const BUGS = {
    none: { label: "No regression (module as delivered)", cfg: {} },
    subtotal: { label: "Planted: total regex also matches “Subtotal”", cfg: { strictTotal: false } },
    mdy: { label: "Planted: dates read month-first", cfg: { dateOrder: "MDY" } },
    comma: { label: "Planted: decimal comma not handled", cfg: { euroDecimal: false } },
  };
  function runSuite(bug) { const cfg = { ...DEFAULT, ...BUGS[bug].cfg }; const t0 = performance.now(); const res = T.map((t) => ({ t, ...t.run(cfg) })); return { res, ms: performance.now() - t0 }; }
  const show = (v) => (v === undefined ? "(nothing)" : JSON.stringify(v));

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("sr-bug").innerHTML = Object.entries(BUGS).map(([k, b]) => `<option value="${k}">${esc(b.label)}</option>`).join("");
    $("sr-bug").value = "none";
    $("sr-doc").innerHTML = Object.keys(DOCS).map((k) => `<option value="${k}">${k}: ${esc(DOCS[k].split("\n")[0])}</option>`).join("");
    $("sr-doc").value = "D1";
    const api = () => { const bug = $("sr-bug").value; const t0 = performance.now(); let r; try { r = extract($("sr-in").value, { ...DEFAULT, ...BUGS[bug].cfg }); } catch (e) { r = { error: String(e.message) }; } $("sr-api").textContent = `200 OK · ${(performance.now() - t0).toFixed(1)} ms\n` + JSON.stringify(r, null, 2); };
    const suite = () => {
      const { res, ms } = runSuite($("sr-bug").value); const fails = res.filter((r) => !r.ok), groups = [...new Set(T.map((t) => t.group))];
      $("sr-tests").innerHTML = `<div class="row" style="justify-content:space-between"><div class="stat" style="color:${fails.length ? "var(--bad)" : "var(--good)"}">${res.length - fails.length}/${res.length} <small>tests pass · ${ms.toFixed(1)} ms</small></div></div>
        ${fails.map((r) => `<div class="case fail"><div class="meta">${esc(r.t.group)}</div><b>${esc(r.t.name)}</b><div class="small">expected <span class="diff-add mono">${esc(show(r.exp))}</span> got <span class="diff-del mono">${esc(show(r.got))}</span></div></div>`).join("")}
        <details style="margin-top:8px"><summary>All tests by group</summary><div class="tablewrap" style="margin-top:8px"><table><tr><th>Group</th><th>Passing</th><th>Tests</th></tr>${groups.map((g) => { const rs = res.filter((r) => r.t.group === g); return `<tr><td class="mono">${esc(g)}</td><td class="mono">${rs.filter((r) => r.ok).length}/${rs.length}</td><td class="small">${rs.map((r) => `<span class="pill ${r.ok ? "good" : "bad"}" title="${esc(r.t.name)}">${esc(r.t.name.replace(/^D\d /, ""))}</span>`).join(" ")}</td></tr>`; }).join("")}</table></div></details>`;
      const items = [
        [fails.length === 0, `Test suite: ${res.length - fails.length}/${res.length} passing${$("sr-bug").value === "none" ? "" : ", with a planted regression: not ready to hand over"}`],
        [true, "Interface: extract(text) returns {doc_type, fields, warnings}; the same shape a POST /extract endpoint returns"],
        [true, `Configuration: date order ${DEFAULT.dateOrder}, strict total label, decimal comma on. Each setting has tests that fail if it is flipped`],
        [true, "Unknown documents return doc_type \"unknown\" with a warning instead of an error"],
        [true, "No network calls, no stored state, no credentials in the module"],
        [true, "Known limits written down: text input only (no OCR), one date order per deployment, English and French labels only"],
      ];
      $("sr-hand").innerHTML = items.map(([ok, t]) => `<div class="small" style="margin:6px 0"><span class="pill ${ok ? "good" : "bad"}">${ok ? "done" : "blocked"}</span> ${esc(t)}</div>`).join("");
      api();
    };
    $("sr-doc").onchange = () => { $("sr-in").value = DOCS[$("sr-doc").value]; api(); };
    $("sr-bug").onchange = suite; $("sr-run").onclick = suite; $("sr-post").onclick = api;
    $("sr-in").value = DOCS.D1; suite();
  });
})();
