/* PO and invoice matching test set (demo). Ten synthetic sets of purchase order, delivery note(s) and invoice from
   made-up suppliers, with short deliveries, missing batch codes, price changes, poor scans, a split delivery, a
   spreadsheet with its columns in a different order and a delivery counted in cases. The true fields are written
   down for each set and a reference three-way match computes the correct result. Two synthetic releases (an
   extractor plus the same matcher) are scored for missed discrepancies, false alarms and misread fields.
   Suppliers, items, prices and codes are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PRICE_TOL = 0.01; // demo policy: invoice price within 1% of the PO price is a match
  const L = (sku, item, ordered, price, batchReq) => ({ sku, item, ordered, price, batchReq });
  // truth: per SKU [delivered units, batch codes, billed units, invoice unit price]
  const S = (id, title, tags, supplier, lines, dn, inv, truth, why) => ({ id, title, tags, supplier, lines, dn, inv, truth: Object.fromEntries(Object.entries(truth).map(([k, [delivered, batch, billed, price]]) => [k, { delivered, batch, billed, price }])), why });
  const SETS = [
    S("P1", "Clean dairy order", ["clean"], "Mollygrub Dairy", [L("SKU-9201", "Mozzarella 1 kg", 12, 8.4, true), L("SKU-9202", "Ricotta 500 g", 6, 3.1, true), L("SKU-9203", "Butter 250 g", 20, 2.05, true)],
      [{ kind: "PDF", head: ["SKU", "Qty", "Batch"], rows: [["SKU-9201", "12", "MG-24117"], ["SKU-9202", "6", "MG-24120"], ["SKU-9203", "20", "MG-24098"]] }],
      { kind: "PDF", head: ["SKU", "Qty", "Unit price"], rows: [["SKU-9201", "12", "8.40"], ["SKU-9202", "6", "3.10"], ["SKU-9203", "20", "2.05"]] },
      { "SKU-9201": [12, "MG-24117", 12, 8.4], "SKU-9202": [6, "MG-24120", 6, 3.1], "SKU-9203": [20, "MG-24098", 20, 2.05] }),
    S("P2", "Two boxes short, invoiced in full", ["short delivery"], "Zestorra Produce", [L("SKU-9101", "Tomatoes, 5 kg box", 10, 14.2, false), L("SKU-9102", "Basil, bunch", 15, 0.9, false)],
      [{ kind: "PDF", head: ["SKU", "Qty", "Batch"], rows: [["SKU-9101", "8", ""], ["SKU-9102", "15", ""]] }],
      { kind: "PDF", head: ["SKU", "Qty", "Unit price"], rows: [["SKU-9101", "10", "14.20"], ["SKU-9102", "15", "0.90"]] },
      { "SKU-9101": [8, "", 10, 14.2], "SKU-9102": [15, "", 15, 0.9] }),
    S("P3", "Price went up on the invoice", ["price change"], "Glossetta Oils", [L("SKU-9301", "Olive oil, 5 L", 4, 19.5, true)],
      [{ kind: "PDF", head: ["SKU", "Qty", "Batch"], rows: [["SKU-9301", "4", "GO-7731"]] }],
      { kind: "PDF", head: ["SKU", "Qty", "Unit price"], rows: [["SKU-9301", "4", "21.90 (list price was 19.50)"]] },
      { "SKU-9301": [4, "GO-7731", 4, 21.9] }, "The old price is printed next to the new one."),
    S("P4", "Cream delivered with no batch code", ["missing batch code"], "Mollygrub Dairy", [L("SKU-9201", "Mozzarella 1 kg", 6, 8.4, true), L("SKU-9204", "Cream 1 L", 8, 3.6, true)],
      [{ kind: "PDF", head: ["SKU", "Qty", "Batch"], rows: [["SKU-9201", "6", "MG-24131"], ["SKU-9204", "8", ""]] }],
      { kind: "PDF", head: ["SKU", "Qty", "Unit price"], rows: [["SKU-9201", "6", "8.40"], ["SKU-9204", "8", "3.60"]] },
      { "SKU-9201": [6, "MG-24131", 6, 8.4], "SKU-9204": [8, "", 8, 3.6] }, "The batch cell is empty; copying the code from the row above hides it."),
    S("P5", "Photo of a delivery note", ["poor scan"], "Mollygrub Dairy", [L("SKU-9203", "Butter 250 g", 10, 2.05, true)],
      [{ kind: "photo", head: ["SKU", "Qty", "Batch"], rows: [["SKU-9203", "1O", "MG-24I05"]], note: "Phone photo, low contrast. The quantity reads as 1O and the batch as MG-24I05; the supplier's codes are all digits after MG-." }],
      { kind: "PDF", head: ["SKU", "Qty", "Unit price"], rows: [["SKU-9203", "10", "2.05"]] },
      { "SKU-9203": [10, "MG-24105", 10, 2.05] }),
    S("P6", "Photo of an invoice with a smudged digit", ["poor scan"], "Glossetta Oils", [L("SKU-9302", "Sunflower oil, 10 L", 6, 11.75, true)],
      [{ kind: "PDF", head: ["SKU", "Qty", "Batch"], rows: [["SKU-9302", "6", "GO-7802"]] }],
      { kind: "photo", head: ["SKU", "Qty", "Unit price"], rows: [["SKU-9302", "6", "11.75"]], note: "The 6 is smudged and closes at the top like an 8. The invoice total, 70.50, is only right for 6." },
      { "SKU-9302": [6, "GO-7802", 6, 11.75] }),
    S("P7", "Order delivered in two drops", ["split delivery"], "Brumblesack Mills", [L("SKU-9401", "Flour, 25 kg sack", 20, 16.8, true)],
      [{ kind: "PDF", head: ["SKU", "Qty", "Batch"], rows: [["SKU-9401", "12", "BM-5520"]], note: "Delivery note 1 of 2" }, { kind: "PDF", head: ["SKU", "Qty", "Batch"], rows: [["SKU-9401", "8", "BM-5521"]], note: "Delivery note 2 of 2" }],
      { kind: "PDF", head: ["SKU", "Qty", "Unit price"], rows: [["SKU-9401", "20", "16.80"]] },
      { "SKU-9401": [20, "BM-5520; BM-5521", 20, 16.8] }),
    S("P8", "Price rounding inside tolerance", ["price change"], "Zestorra Produce", [L("SKU-9103", "Lemons, 1 kg", 10, 4.0, false)],
      [{ kind: "spreadsheet", head: ["SKU", "Qty", "Batch"], rows: [["SKU-9103", "10", ""]] }],
      { kind: "PDF", head: ["SKU", "Qty", "Unit price"], rows: [["SKU-9103", "10", "4.03"]] },
      { "SKU-9103": [10, "", 10, 4.03] }, "0.75% above the PO price: inside the 1% tolerance, so not a discrepancy."),
    S("P9", "Supplier spreadsheet with its own column order", ["spreadsheet layout"], "Glossetta Oils", [L("SKU-9303", "Balsamic vinegar, 1 L", 4, 9.0, true)],
      [{ kind: "PDF", head: ["SKU", "Qty", "Batch"], rows: [["SKU-9303", "4", "GO-7840"]] }],
      { kind: "spreadsheet", head: ["SKU", "Unit price", "Qty"], rows: [["SKU-9303", "9.00", "4"]] },
      { "SKU-9303": [4, "GO-7840", 4, 9.0] }, "Price comes before quantity in this supplier's export."),
    S("P10", "Delivered in cases of six, one case short", ["short delivery", "units"], "Fizzwold Drinks", [L("SKU-9501", "Sparkling water, 750 ml bottle", 72, 0.85, false)],
      [{ kind: "PDF", head: ["SKU", "Qty", "Batch"], rows: [["SKU-9501", "11 x 6", ""]] }],
      { kind: "PDF", head: ["SKU", "Qty", "Unit price"], rows: [["SKU-9501", "72", "0.85"]] },
      { "SKU-9501": [66, "", 72, 0.85] }, "11 cases of 6 is 66 bottles against 72 ordered and 72 invoiced."),
  ];
  const batches = (v) => String(v || "").split(/[;,|]/).map((x) => x.trim().toUpperCase()).filter(Boolean).sort();
  // Reference three-way match. opts.tol lets a release use a different price tolerance.
  function match(set, fields, tol) {
    const flags = [];
    for (const l of set.lines) {
      const f = fields[l.sku] || {}; const d = +f.delivered, b = +f.billed, p = +f.price;
      if (!(d >= l.ordered)) flags.push(`short delivery · ${l.sku}`);
      if (b > (isNaN(d) ? 0 : d)) flags.push(`billed more than delivered · ${l.sku}`);
      if (!(Math.abs(p - l.price) <= l.price * tol + 1e-9)) flags.push(`price change · ${l.sku}`);
      if (l.batchReq && !batches(f.batch).length) flags.push(`missing batch code · ${l.sku}`);
    }
    return flags;
  }
  const GOLD = Object.fromEntries(SETS.map((s) => [s.id, { lines: s.truth, flags: match(s, s.truth, PRICE_TOL) }]));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function release(edits, tol) {
    return Object.fromEntries(SETS.map((s) => { const lines = clone(s.truth); Object.entries(edits[s.id] || {}).forEach(([sku, e]) => Object.assign(lines[sku], e)); return [s.id, { lines, flags: match(s, lines, tol) }]; }));
  }
  const RELEASES = {
    "Release v1 (synthetic)": release({
      P4: { "SKU-9204": { batch: "MG-24131" } },
      P5: { "SKU-9203": { delivered: 1, batch: "MG-24I05" } },
      P7: { "SKU-9401": { delivered: 12, batch: "BM-5520" } },
    }, 0),
    "Release v2 (synthetic)": release({
      P3: { "SKU-9301": { price: 19.5 } },
      P9: { "SKU-9303": { billed: 9, price: 4.0 } },
      P10: { "SKU-9501": { delivered: 11 } },
    }, PRICE_TOL),
  };
  const NOTES = { "Release v1 (synthetic)": "Reads one delivery note per set, fills empty batch cells from the row above, takes characters as the OCR gives them, and compares prices exactly.", "Release v2 (synthetic)": "Reads every delivery note, leaves empty batch cells empty, fixes the photo misreads and uses the 1% tolerance, but takes the old price when two are printed, reads columns by position and does not convert cases to bottles." };
  function score(rel) {
    const rows = SETS.map((s) => {
      const g = GOLD[s.id], o = rel[s.id] || {}, ol = o.lines || {}, of = Array.isArray(o.flags) ? o.flags.map((x) => String(x).trim()) : [];
      const misreads = [];
      s.lines.forEach((l) => { const t = g.lines[l.sku], x = ol[l.sku] || {};
        if (+x.delivered !== t.delivered) misreads.push(`${l.sku} delivered: ${x.delivered ?? "nothing"} (is ${t.delivered})`);
        if (+x.billed !== t.billed) misreads.push(`${l.sku} invoiced qty: ${x.billed ?? "nothing"} (is ${t.billed})`);
        if (!(Math.abs(+x.price - t.price) < 0.005)) misreads.push(`${l.sku} invoice price: ${x.price ?? "nothing"} (is ${t.price.toFixed(2)})`);
        if (batches(x.batch).join() !== batches(t.batch).join()) misreads.push(`${l.sku} batch: ${x.batch || "(none)"} (is ${t.batch || "(none)"})`); });
      const missed = g.flags.filter((f) => !of.includes(f)), falseA = of.filter((f) => !g.flags.includes(f));
      return { s, g, o, of, misreads, missed, falseA, pass: !misreads.length && !missed.length && !falseA.length };
    });
    const sum = (k) => rows.reduce((a, r) => a + r[k].length, 0);
    return { rows, pass: rows.filter((r) => r.pass).length, missed: sum("missed"), falseA: sum("falseA"), misreads: sum("misreads"), resultRight: rows.filter((r) => !r.missed.length && !r.falseA.length).length };
  }
  const doc = (title, d) => `<div class="ps-doc ${d.kind === "photo" ? "ps-scan" : ""}"><div class="meta">${esc(title)} · ${d.kind}${d.note ? ` · ${esc(d.note)}` : ""}</div><table><tr>${d.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${d.rows.map((r) => `<tr>${r.map((c) => `<td class="mono">${esc(c) || '<span class="note">(blank)</span>'}</td>`).join("")}</tr>`).join("")}</table></div>`;
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const totalGold = SETS.reduce((a, s) => a + GOLD[s.id].flags.length, 0);
    $("ps-sets").innerHTML = `<p class="small">Rules: flag a short delivery when less arrived than was ordered, billing above what was delivered, an invoice price more than ${PRICE_TOL * 100}% from the PO price, and an empty batch code on a batch-tracked item. ${totalGold} discrepancies across ${SETS.filter((s) => GOLD[s.id].flags.length).length} of the ${SETS.length} sets.</p>` + SETS.map((s) => `<div class="case"><div class="meta">${s.id} · ${esc(s.supplier)} (invented) · ${s.tags.map(esc).join(" · ")}</div><b>${esc(s.title)}</b>${s.why ? ` <span class="note small">${esc(s.why)}</span>` : ""}
      <div class="ps-docs">${doc("Purchase order", { kind: "PDF", head: ["SKU", "Item", "Qty", "Unit price", "Batch tracked"], rows: s.lines.map((l) => [l.sku, l.item, String(l.ordered), l.price.toFixed(2), l.batchReq ? "yes" : "no"]) })}${s.dn.map((d, i) => doc(s.dn.length > 1 ? `Delivery note ${i + 1}` : "Delivery note", d)).join("")}${doc("Invoice", s.inv)}</div>
      <div class="small" style="margin-top:6px">Correct result: ${GOLD[s.id].flags.length ? GOLD[s.id].flags.map((f) => `<span class="pill bad">${esc(f)}</span>`).join(" ") : '<span class="pill good">match</span>'}</div></div>`).join("");
    const names = Object.keys(RELEASES); let cur = names[names.length - 1]; const tabs = $("ps-tabs"), ta = $("ps-ta");
    const fill = () => { ta.value = JSON.stringify(cur === "__own" ? Object.fromEntries(SETS.map((s) => [s.id, { lines: Object.fromEntries(s.lines.map((l) => [l.sku, { delivered: "", batch: "", billed: "", price: "" }])), flags: [] }])) : RELEASES[cur], null, 1); };
    const drawTabs = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`; };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (!b) return; cur = b.dataset.n; fill(); drawTabs(); run(); };
    const run = () => {
      let r; try { r = JSON.parse(ta.value); } catch (e) { $("ps-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const s = score(r), base = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      const tags = [...new Set(SETS.flatMap((x) => x.tags))].map((t) => { const xs = s.rows.filter((x) => x.s.tags.includes(t)); return [t, xs.filter((x) => x.pass).length, xs.length]; });
      $("ps-out").innerHTML = `${NOTES[cur] ? `<p class="small note">What this synthetic release does: ${esc(NOTES[cur])}</p>` : ""}<div class="grid3" style="margin-top:10px">
        <div class="card"><div class="label">Sets fully right</div><div class="stat">${s.pass}/${SETS.length}</div><div class="note">Match result right on ${s.resultRight}/${SETS.length}.${base ? ` Against ${esc(names[0])}: ${s.rows.filter((x, i) => !x.pass && base.rows[i].pass).length} newly broken, ${s.rows.filter((x, i) => x.pass && !base.rows[i].pass).length} fixed.` : ""}</div></div>
        <div class="card"><div class="label">Missed discrepancies · false alarms</div><div class="stat" style="color:${s.missed + s.falseA ? "var(--bad)" : "var(--good)"}">${s.missed} · ${s.falseA}</div><div class="note">Out of ${totalGold} real discrepancies. A miss lets a short or overpriced delivery through; a false alarm sends a correct one to a person.</div></div>
        <div class="card"><div class="label">Misread fields</div><div class="stat" style="color:${s.misreads ? "var(--bad)" : "var(--good)"}">${s.misreads}</div><div class="note">Delivered and invoiced quantities, price and batch codes, checked even when the match result happens to be right.</div></div></div>
        <div class="card" style="margin-top:14px"><div class="label">Sets fully right by case type</div>${tags.map(([t, a, b]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(t)}</span><span class="mono small">${a}/${b}</span></div><div class="bar"><span style="width:${Math.round(100 * a / b)}%;background:${a === b ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>
        <div style="margin-top:14px">${s.rows.filter((x) => !x.pass).map((x) => { const i = s.rows.indexOf(x); return `<div class="case fail"><div class="meta">${x.s.id} · ${x.s.tags.map(esc).join(" · ")} ${base && base.rows[i].pass ? '<span class="pill bad">newly broken</span>' : ""}</div><b>${esc(x.s.title)}</b>
          ${x.missed.map((f) => `<div class="small"><span class="pill bad">missed</span> ${esc(f)}</div>`).join("")}${x.falseA.map((f) => `<div class="small"><span class="pill warn">false alarm</span> ${esc(f)}</div>`).join("")}${x.misreads.map((f) => `<div class="small"><span class="pill info">misread</span> ${esc(f)}</div>`).join("")}</div>`; }).join("") || '<p class="small"><span class="pill good">every set right</span></p>'}</div>`;
    };
    $("ps-go").onclick = run; drawTabs(); fill(); run();
  });
})();
