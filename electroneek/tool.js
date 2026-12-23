/* Invoice field checker (demo). Paste OCR text from an invoice (a made-up one is preloaded). Regex and simple
   heuristics pull vendor, date, line items and total, check that line items (plus tax) add up to the total, and send
   low-confidence or mismatched fields to a human review list. Heuristics only, no model. */
(function () {
  const $ = (id) => document.getElementById(id);
  const SAMPLE = "BRIGHTWATER OFFICE SUPPLY LLC\n1200 Harbor Rd, Suite 4\nINVOICE  No. BW-20931\nInvoice Date: 12/09/2026\nBill To: Quarry Lane Dental\n\nDescription            Qty   Unit     Amount\nCopy paper A4 (box)     4    32.50    130.00\nToner cartridge TN-760  2    68.00    136.00\nDesk organiser          3    14.9O     44.70\nShipping                1    18.00     18.00\n\nSubtotal                               328.70\nTax 8%                                  26.30\nTOTAL DUE                             $ 355.00\n";
  const num = (s) => { const fixed = s.replace(/O/g, "0").replace(/[,$\s]/g, ""); return { v: parseFloat(fixed), fixedO: /O/.test(s) }; };
  function extract(t) {
    const lines = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean), f = {}, review = [];
    const vend = lines.find((l) => /[A-Z]{3,}/.test(l) && !/invoice|bill to|date/i.test(l));
    f.vendor = { v: vend || "", conf: vend && /(LLC|INC|LTD|CO\b|CORP|GMBH)/i.test(vend) ? "high" : "low" };
    const dm = t.match(/(invoice\s*date|date)\s*[:\-]?\s*([0-9]{1,2}[\/.-][0-9]{1,2}[\/.-][0-9]{2,4}|[0-9]{4}-[0-9]{2}-[0-9]{2})/i);
    f.date = { v: dm ? dm[2] : "", conf: dm ? (/^\d{4}-/.test(dm[2]) ? "high" : "medium (day/month order assumed US)") : "low" };
    const items = [];
    lines.forEach((l) => { const m = l.match(/^(.+?)\s{2,}(\d+)\s+([\dO.,]+)\s+([\dO.,]+)$/); if (m) { const u = num(m[3]), a = num(m[4]), q = +m[2]; items.push({ d: m[1], q, u: u.v, a: a.v, ok: Math.abs(q * u.v - a.v) < 0.01, ocr: u.fixedO || a.fixedO }); } });
    f.items = items;
    const tot = t.match(/\b(total\s*due|grand\s*total|total)\s*[:\-]?\s*\$?\s*([\dO.,]+)/i); const tax = t.match(/tax[^\n]*?([\dO.,]+)\s*$/im);
    f.total = { v: tot ? num(tot[2]).v : NaN, conf: tot ? "high" : "low" }; f.tax = tax ? num(tax[1]).v : 0;
    const sum = items.reduce((s, x) => s + x.a, 0), expect = +(sum + f.tax).toFixed(2);
    f.sum = sum; f.expect = expect; f.match = Math.abs(expect - f.total.v) < 0.01;
    if (f.vendor.conf === "low") review.push("Vendor: no company suffix found, check the name");
    if (f.date.conf !== "high") review.push("Date: " + (f.date.v ? "ambiguous format " + f.date.v + ", confirm day and month" : "not found"));
    items.forEach((x) => { if (x.ocr) review.push("Line \u201c" + x.d + "\u201d: letter O read as zero, confirm the amount"); if (!x.ok) review.push("Line \u201c" + x.d + "\u201d: qty \u00d7 unit (" + (x.q * x.u).toFixed(2) + ") \u2260 amount " + x.a.toFixed(2)); });
    if (!items.length) review.push("No line items found");
    if (!f.match) review.push("Total: line items + tax = " + expect.toFixed(2) + " but the invoice says " + (isNaN(f.total.v) ? "nothing" : f.total.v.toFixed(2)));
    return { f, review };
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function render() {
    const { f, review } = extract($("iv-txt").value);
    $("iv-fields").innerHTML = '<div class="card"><div class="label">Vendor</div><b>' + esc(f.vendor.v || "—") + '</b><p class="note">confidence: ' + f.vendor.conf + '</p></div><div class="card"><div class="label">Date</div><b>' + esc(f.date.v || "—") + '</b><p class="note">confidence: ' + f.date.conf + '</p></div><div class="card"><div class="label">Total</div><b>' + (isNaN(f.total.v) ? "—" : f.total.v.toFixed(2)) + '</b><p class="note">items ' + f.sum.toFixed(2) + " + tax " + f.tax.toFixed(2) + " = " + f.expect.toFixed(2) + " · " + (f.match ? '<span class="iv-ok">matches</span>' : '<span class="iv-bad">mismatch</span>') + "</p></div>";
    $("iv-items").innerHTML = '<table class="iv-t"><thead><tr><th>Description</th><th>Qty</th><th>Unit</th><th>Amount</th><th>Check</th></tr></thead><tbody>' + f.items.map((x) => "<tr><td>" + esc(x.d) + "</td><td>" + x.q + "</td><td>" + x.u.toFixed(2) + "</td><td>" + x.a.toFixed(2) + "</td><td>" + (x.ok && !x.ocr ? '<span class="iv-ok">ok</span>' : '<span class="iv-bad">review</span>') + "</td></tr>").join("") + "</tbody></table>";
    $("iv-review").innerHTML = review.length ? "<ol>" + review.map((r) => "<li>" + esc(r) + "</li>").join("") + "</ol>" : '<p class="iv-ok">Nothing to review.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => { $("iv-txt").value = SAMPLE; $("iv-run").onclick = render; $("iv-reset").onclick = () => { $("iv-txt").value = SAMPLE; render(); }; render(); });
})();
