/* Manufacturing ERP costing and inventory test set (demo). An invented small shop (Brindlecott Fixtures) with five
   purchased parts, two products with bills of materials and routings, four work orders, labour entries, an outside
   service, a late scrap entry and two sales order shipments, posted to a small general ledger with moving average
   costs. Hard cases are planted on purpose: a BOM revised while a work order is open, scrap recorded after the
   finished goods were received, a part bought by the length and used by the metre, a partial shipment against a
   back-ordered sales order, labour entered against the wrong operation and then corrected, and a clean order.
   Every case has hand-checked stock levels and costs. Each release is a set of posting behaviours; the page runs
   all 32 transactions through it and reports wrong costs, stock drift and unbalanced postings, and which behaviour
   caused each failure. Shop, parts, products and prices are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Money is rounded to cents, halves away from zero.
  const r2 = (x) => (x < 0 ? -1 : 1) * Math.round(Math.abs(x) * 100 + 1e-6) / 100;
  const q4 = (x) => Math.round(x * 10000) / 10000;

  const ITEMS = {
    "RM-TUBE": { name: "Steel tube 25 mm", uom: "m", buy: "m", per: 1 }, "RM-PLATE": { name: "Seat plate", uom: "ea", buy: "ea", per: 1 },
    "RM-SCREW": { name: "M6 screw", uom: "ea", buy: "ea", per: 1 }, "RM-BRACE": { name: "Cross brace", uom: "ea", buy: "ea", per: 1 },
    "RM-ROD": { name: "Threaded rod M8", uom: "m", buy: "length (3 m)", per: 3 },
    "FG-ST1": { name: "Shop stool ST-1", uom: "ea" }, "FG-SB2": { name: "Shelf bracket SB-2", uom: "ea" },
  };
  const OPS = { 10: { name: "Cut", rate: 30.0 }, 20: { name: "Weld", rate: 42.5 }, 30: { name: "Assemble", rate: 28.25 } };
  const OVERHEAD = 12.25; // per labour hour
  const BOMS = {
    "FG-ST1": { A: [["RM-TUBE", 2.4], ["RM-PLATE", 1], ["RM-SCREW", 8]], B: [["RM-TUBE", 2.0], ["RM-PLATE", 1], ["RM-SCREW", 8], ["RM-BRACE", 2]] },
    "FG-SB2": { A: [["RM-ROD", 0.25], ["RM-SCREW", 4]] },
  };
  const ACCTS = { 1300: "Raw materials", 1350: "Work in progress", 1400: "Finished goods", 2100: "Accounts payable", 5000: "Cost of goods sold", 5100: "Applied labour", 5150: "Applied overhead", 5400: "Scrap expense" };
  // The 32 transactions, in posting order.
  const TX = [
    { t: "RCV", po: "PO-801", item: "RM-TUBE", qty: 100, price: 4.5 }, { t: "RCV", po: "PO-802", item: "RM-PLATE", qty: 60, price: 5.25 },
    { t: "RCV", po: "PO-803", item: "RM-SCREW", qty: 600, price: 0.06 }, { t: "RCV", po: "PO-804", item: "RM-BRACE", qty: 40, price: 1.8 },
    { t: "RCV", po: "PO-805", item: "RM-ROD", qty: 4, price: 9.0 },
    { t: "REL", wo: "WO-101", item: "FG-ST1", qty: 20 },
    { t: "LAB", wo: "WO-101", op: 10, h: 2.0 }, { t: "LAB", wo: "WO-101", op: 20, h: 5.0 }, { t: "LAB", wo: "WO-101", op: 30, h: 3.0 },
    { t: "BOM", item: "FG-ST1", rev: "B", note: "adds two cross braces, tube cut to 2.0 m" },
    { t: "RCV", po: "PO-806", item: "RM-TUBE", qty: 50, price: 4.8 },
    { t: "CMP", wo: "WO-101", qty: 20 },
    { t: "REL", wo: "WO-102", item: "FG-SB2", qty: 40 },
    { t: "LAB", wo: "WO-102", op: 10, h: 1.5 }, { t: "LAB", wo: "WO-102", op: 20, h: 4.0 },
    { t: "OSV", wo: "WO-102", vendor: "Grellford Plating", what: "zinc plating", qty: 40, price: 1.1 },
    { t: "CMP", wo: "WO-102", qty: 40 },
    { t: "REL", wo: "WO-103", item: "FG-ST1", qty: 10 },
    { t: "LAB", wo: "WO-103", op: 10, h: 1.0 }, { t: "LAB", wo: "WO-103", op: 20, h: 2.0 },
    { t: "LAB", wo: "WO-103", op: 20, h: 2.5, note: "entered against Weld by mistake" },
    { t: "LAB", wo: "WO-103", op: 20, h: -2.5, note: "correction: reverse the Weld entry" }, { t: "LAB", wo: "WO-103", op: 30, h: 2.5, note: "correction: post to Assemble" },
    { t: "CMP", wo: "WO-103", qty: 10 },
    { t: "SCR", wo: "WO-101", item: "FG-ST1", qty: 2, note: "found damaged at inspection, after receipt to stock" },
    { t: "SHP", so: "SO-501", item: "FG-ST1", ordered: 30, qty: 24, note: "6 back-ordered" },
    { t: "SHP", so: "SO-502", item: "FG-SB2", ordered: 40, qty: 40 },
    { t: "REL", wo: "WO-104", item: "FG-ST1", qty: 5 },
    { t: "LAB", wo: "WO-104", op: 10, h: 1.0 }, { t: "LAB", wo: "WO-104", op: 20, h: 1.0 }, { t: "LAB", wo: "WO-104", op: 30, h: 1.0 },
    { t: "CMP", wo: "WO-104", qty: 5 },
  ].map((x, i) => Object.assign({ id: "T" + String(i + 1).padStart(2, "0") }, x));
  const txIndex = (pred) => TX.findIndex(pred);
  const AFTER_SCRAP = txIndex((x) => x.t === "SCR"), AFTER_SHIP = txIndex((x) => x.so === "SO-501");

  // Hand-checked values. kind: cost or stock. at: snapshot index (end of run when absent).
  const CASES = [
    { name: "BOM revised mid-order", why: "WO-101 was released on revision A; revision B was saved before it finished, so WO-101 still backflushes A.", checks: [
      { id: "c1", kind: "cost", label: "WO-101 unit cost", get: (s) => s.wo["WO-101"].unit, exp: 40.7575, fmt: "u4" },
      { id: "c2", kind: "stock", label: "RM-BRACE on hand at end", get: (s) => s.inv["RM-BRACE"].qty, exp: 10, fmt: "q", uom: "ea" },
      { id: "c3", kind: "stock", label: "RM-TUBE on hand at end", get: (s) => s.inv["RM-TUBE"].qty, exp: 72, fmt: "q", uom: "m" }] },
    { name: "late scrap entry", why: "Two stools were scrapped after WO-101 and WO-103 were received, so the scrap comes out of finished stock at the moving average of 41.782.", checks: [
      { id: "c4", kind: "stock", label: "FG-ST1 on hand after the scrap", at: AFTER_SCRAP, get: (s) => s.inv["FG-ST1"].qty, exp: 28, fmt: "q", uom: "ea" },
      { id: "c5", kind: "cost", label: "Scrap expense posted", get: (s) => s.tb[5400] || 0, exp: 83.56, fmt: "m" }] },
    { name: "unit-of-measure conversion", why: "Threaded rod is bought by the 3 m length and used by the metre: 4 lengths are 12 m at 3.00 per metre.", checks: [
      { id: "c6", kind: "cost", label: "WO-102 unit cost", get: (s) => s.wo["WO-102"].unit, exp: 9.1495, fmt: "u4" },
      { id: "c7", kind: "stock", label: "RM-ROD on hand at end", get: (s) => s.inv["RM-ROD"].qty, exp: 2, fmt: "q", uom: "m" }] },
    { name: "partial shipment", why: "SO-501 ordered 30 stools and shipped 24; 6 stay back-ordered and only 24 leave stock.", checks: [
      { id: "c8", kind: "cost", label: "Cost of goods sold for SO-501", get: (s) => s.so["SO-501"].cogs, exp: 1002.77, fmt: "m" },
      { id: "c9", kind: "stock", label: "FG-ST1 on hand after SO-501", at: AFTER_SHIP, get: (s) => s.inv["FG-ST1"].qty, exp: 4, fmt: "q", uom: "ea" },
      { id: "c10", kind: "stock", label: "SO-501 quantity back-ordered", get: (s) => s.so["SO-501"].back, exp: 6, fmt: "q", uom: "ea" }] },
    { name: "misposted labour", why: "2.5 h went to Weld instead of Assemble on WO-103; the correction reverses it and reposts it, so the net is 1.0 h Cut, 2.0 h Weld, 2.5 h Assemble.", checks: [
      { id: "c11", kind: "cost", label: "WO-103 labour and overhead", get: (s) => s.wo["WO-103"].conv, exp: 253.01, fmt: "m" },
      { id: "c12", kind: "cost", label: "WO-103 unit cost", get: (s) => s.wo["WO-103"].unit, exp: 43.831, fmt: "u4" }] },
    { name: "clean order", why: "WO-104 is released on revision B with whole-hour labour; plates and screws are used the same way by both revisions.", checks: [
      { id: "c13", kind: "cost", label: "WO-104 unit cost", get: (s) => s.wo["WO-104"].unit, exp: 46.03, fmt: "u4" },
      { id: "c14", kind: "stock", label: "RM-PLATE on hand at end", get: (s) => s.inv["RM-PLATE"].qty, exp: 25, fmt: "q", uom: "ea" },
      { id: "c15", kind: "stock", label: "RM-SCREW on hand at end", get: (s) => s.inv["RM-SCREW"].qty, exp: 160, fmt: "q", uom: "ea" }] },
  ];
  // Hand-checked trial balance at the end (debit positive, credit negative).
  const TB_EXPECT = { 1300: 496.05, 1350: 0, 1400: 397.28, 2100: -1193.0, 5000: 1368.75, 5100: -858.63, 5150: -294.01, 5400: 83.56 };

  const CORRECT = { bom: "released", uom: "convert", scrap: "adjust_fg", ship: "shipped", labour: "signed", rounding: "lines" };
  const VERSIONS = {
    "Build 41": { bom: "current", uom: "purchase_qty", scrap: "adjust_fg", ship: "ordered", labour: "drop_negative", rounding: "separate" },
    "Build 42": { bom: "released", uom: "convert", scrap: "wo_only", ship: "shipped", labour: "drop_negative", rounding: "lines" },
  };
  const OPTIONS = {
    bom: [["released", "backflush the revision the order was released on"], ["current", "backflush the current revision"]],
    uom: [["convert", "convert receipts to the stock unit"], ["purchase_qty", "store the purchase quantity as stock units"]],
    scrap: [["adjust_fg", "late scrap comes out of finished stock"], ["wo_only", "late scrap only changes the work order count"]],
    ship: [["shipped", "relieve stock by the shipped quantity"], ["ordered", "relieve stock by the ordered quantity"]],
    labour: [["signed", "post negative correction lines"], ["drop_negative", "drop negative labour lines"]],
    rounding: [["lines", "WIP debit is the sum of the rounded lines"], ["separate", "WIP debit rounded on its own"]],
  };
  const LABEL = { bom: "BOM revision", uom: "Unit of measure", scrap: "Late scrap", ship: "Shipments", labour: "Labour corrections", rounding: "Posting rounding" };
  let custom = Object.assign({}, VERSIONS["Build 42"]);

  // Posting engine: moving average inventory, work order costing and a journal per transaction.
  function run(cfg) {
    const inv = {}, wo = {}, so = {}, journals = [], snaps = [], bomRev = { "FG-ST1": "A", "FG-SB2": "A" };
    Object.keys(ITEMS).forEach((k) => (inv[k] = { qty: 0, value: 0, last: 0 }));
    const receive = (k, qty, value) => { const it = inv[k]; it.qty = q4(it.qty + qty); it.value = r2(it.value + value); if (it.qty > 0) it.last = it.value / it.qty; };
    const issue = (k, qty) => { const it = inv[k], avg = it.qty > 0 ? it.value / it.qty : it.last, val = qty === it.qty ? it.value : r2(qty * avg); it.qty = q4(it.qty - qty); it.value = r2(it.value - val); return val; };
    const post = (x, lines) => journals.push({ tx: x.id, lines: lines.filter((l) => l[1] || l[2]) });
    for (const x of TX) {
      if (x.t === "RCV") {
        const value = r2(x.qty * x.price), qty = cfg.uom === "convert" ? x.qty * ITEMS[x.item].per : x.qty;
        receive(x.item, qty, value); post(x, [[1300, value, 0], [2100, 0, value]]);
      } else if (x.t === "BOM") bomRev[x.item] = x.rev;
      else if (x.t === "REL") wo[x.wo] = { item: x.item, qty: x.qty, rev: bomRev[x.item], mat: 0, conv: 0, osv: 0, good: 0, total: 0, unit: null, hours: {} };
      else if (x.t === "LAB" && x.h < 0 && cfg.labour === "drop_negative") post(x, []);
      else if (x.t === "LAB") {
        const rate = OPS[x.op].rate, lab = r2(x.h * rate), oh = r2(x.h * OVERHEAD), dr = cfg.rounding === "lines" ? r2(lab + oh) : r2(x.h * (rate + OVERHEAD));
        wo[x.wo].conv = r2(wo[x.wo].conv + dr); wo[x.wo].hours[x.op] = q4((wo[x.wo].hours[x.op] || 0) + x.h);
        post(x, [[1350, dr > 0 ? dr : 0, dr < 0 ? -dr : 0], [5100, lab < 0 ? -lab : 0, lab > 0 ? lab : 0], [5150, oh < 0 ? -oh : 0, oh > 0 ? oh : 0]]);
      } else if (x.t === "OSV") { const v = r2(x.qty * x.price); wo[x.wo].osv = r2(wo[x.wo].osv + v); post(x, [[1350, v, 0], [2100, 0, v]]); }
      else if (x.t === "CMP") {
        const w = wo[x.wo], rev = cfg.bom === "released" ? w.rev : bomRev[w.item], lines = [];
        w.used = rev; w.issued = [];
        BOMS[w.item][rev].forEach(([k, per]) => { const qty = q4(per * x.qty), v = issue(k, qty); w.mat = r2(w.mat + v); w.issued.push([k, qty, v]); lines.push([1300, 0, v]); });
        post(x, [[1350, r2(w.mat), 0]].concat(lines));
        w.good = x.qty; w.total = r2(w.mat + w.conv + w.osv); w.unit = q4(w.total / x.qty);
        receive(w.item, x.qty, w.total); post({ id: x.id }, [[1400, w.total, 0], [1350, 0, w.total]]);
      } else if (x.t === "SCR") {
        wo[x.wo].scrapped = x.qty;
        if (cfg.scrap === "adjust_fg") { const v = issue(x.item, x.qty); post(x, [[5400, v, 0], [1400, 0, v]]); } else post(x, []);
      } else if (x.t === "SHP") {
        const relieve = cfg.ship === "shipped" ? x.qty : x.ordered, v = issue(x.item, relieve);
        so[x.so] = { ordered: x.ordered, shipped: relieve, back: x.ordered - relieve, cogs: v }; post(x, [[5000, v, 0], [1400, 0, v]]);
      }
      snaps.push(state());
    }
    function state() {
      const tb = {};
      journals.forEach((j) => j.lines.forEach(([a, d, c]) => (tb[a] = r2((tb[a] || 0) + d - c))));
      return JSON.parse(JSON.stringify({ inv, wo, so, tb }));
    }
    const fin = snaps[snaps.length - 1];
    const unbalanced = journals.filter((j) => Math.abs(j.lines.reduce((t, l) => t + l[1] - l[2], 0)) > 0.001);
    return { snaps, fin, journals, unbalanced };
  }

  const same = (c, v) => v !== null && v !== undefined && Math.abs(v - c.exp) < (c.fmt === "u4" ? 0.00005 : 0.005);
  function evaluate(cfg) {
    const R = run(cfg), res = [];
    CASES.forEach((cs) => cs.checks.forEach((c) => { const s = c.at === undefined ? R.fin : R.snaps[c.at], v = c.get(s); res.push({ cs, c, v, ok: same(c, v) }); }));
    return { R, res };
  }
  function scoreAll(cfg) {
    const E = evaluate(cfg), n = (f) => E.res.filter(f).length;
    // Attribution: run the correct behaviours with one wrong behaviour at a time and see which checks it breaks.
    const solo = {};
    Object.keys(CORRECT).filter((k) => cfg[k] !== CORRECT[k]).forEach((k) => { const one = evaluate(Object.assign({}, CORRECT, { [k]: cfg[k] })); solo[k] = { checks: one.res.filter((r) => !r.ok).map((r) => r.c.id), unb: one.R.unbalanced.length }; });
    E.res.forEach((r) => (r.causes = Object.keys(solo).filter((k) => solo[k].checks.indexOf(r.c.id) >= 0)));
    const ledgerOk = E.R.unbalanced.length === 0;
    return { E, solo, wrongCosts: n((r) => !r.ok && r.c.kind === "cost"), drift: n((r) => !r.ok && r.c.kind === "stock"), unbalanced: E.R.unbalanced.length, ledgerOk,
      passed: n((r) => r.ok) + (ledgerOk ? 1 : 0), total: E.res.length + 1 };
  }

  // Rendering.
  let ver = "Build 41", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const money = (v) => (v === null || v === undefined ? "(no value)" : (v < 0 ? "-" : "") + Math.abs(v).toFixed(2));
  const fmtV = (c, v) => (v === null || v === undefined ? "(no value)" : c.fmt === "u4" ? v.toFixed(4) : c.fmt === "m" ? money(v) : `${q4(v)} ${c.uom}`);
  function render() {
    $("xkb-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("xkb-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Build 41"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("xkb-stats").innerHTML = stat(A.wrongCosts, `wrong cost${A.wrongCosts === 1 ? "" : "s"}`, A.wrongCosts) + stat(A.drift, `stock or order quantit${A.drift === 1 ? "y" : "ies"} that drifted`, A.drift)
      + stat(A.unbalanced, `unbalanced posting${A.unbalanced === 1 ? "" : "s"}`, A.unbalanced)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === A.total ? "good" : "warn"})">${A.passed}<small> / ${A.total}</small></div><div class="small note">hand-checked values right (including every journal balancing)</div></div>`;
    if (ver === "Build 41") $("xkb-reg").textContent = "Build 41 is the baseline. A check passes when the release's value equals the hand-checked one to the cent (unit costs to 4 decimals).";
    else {
      const ids = (S) => S.E.res.filter((r) => r.ok).map((r) => r.c.id).concat(S.ledgerOk ? ["ledger"] : []);
      const a = ids(A), b = ids(B), fixed = a.filter((x) => b.indexOf(x) < 0), broke = b.filter((x) => a.indexOf(x) < 0);
      $("xkb-reg").innerHTML = `Against Build 41: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("xkb-traps").innerHTML = `<div class="label">Checks passed, by planted case</div>` + CASES.map((cs) => {
      const xs = A.E.res.filter((r) => r.cs === cs), p = xs.filter((r) => r.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${cs.name}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("") + `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">every journal balances</span><div class="bar" style="flex:1"><span style="width:${A.ledgerOk ? 100 : 0}%;background:var(--good)"></span></div><span class="mono">${A.ledgerOk ? "1/1" : "0/1"}</span></div>`;
    const tb = A.E.R.fin.tb;
    $("xkb-tb").innerHTML = `<div class="label">Trial balance at the end (debit +, credit -)</div><div class="tablewrap"><table><thead><tr><th>Account</th><th>Right</th><th>${esc(ver)}</th></tr></thead><tbody>${Object.keys(ACCTS).map((a) => {
      const v = tb[a] || 0, ok = Math.abs(v - TB_EXPECT[a]) < 0.005;
      return `<tr><td class="small"><span class="mono">${a}</span> ${ACCTS[a]}</td><td class="small mono">${money(TB_EXPECT[a])}</td><td class="small mono${ok ? "" : " xkb-bad"}">${money(v)}</td></tr>`; }).join("")}</tbody></table></div>
      <div class="note small" style="margin-top:6px">Sum of all balances: ${money(r2(Object.values(tb).reduce((t, v) => t + v, 0)))} (0.00 when every journal balances).${A.unbalanced ? ` Unbalanced: ${A.E.R.unbalanced.map((j) => j.tx).join(", ")}.` : ""}</div>`;
    const lbl = (k) => LABEL[k].toLowerCase();
    $("xkb-cases").innerHTML = CASES.map((cs) => {
      const xs = A.E.res.filter((r) => r.cs === cs), allOk = xs.every((r) => r.ok);
      if (onlyBad && allOk) return "";
      return `<div class="case ${allOk ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${esc(cs.name)}</b><span class="pill ${allOk ? "good" : "bad"}">${xs.filter((r) => r.ok).length}/${xs.length} checks right</span></div>
        <div class="note small" style="margin:4px 0">${esc(cs.why)}</div><div class="tablewrap"><table><thead><tr><th>Check</th><th>Right</th><th>${esc(ver)}</th><th>Caused by</th></tr></thead><tbody>${xs.map((r) => `<tr>
          <td class="small"><span class="mono">${r.c.id}</span> ${esc(r.c.label)} <span class="pill ${r.c.kind === "cost" ? "info" : "warn"}">${r.c.kind}</span></td><td class="small mono">${fmtV(r.c, r.c.exp)}</td>
          <td class="small mono${r.ok ? "" : " xkb-bad"}">${fmtV(r.c, r.v)}</td><td class="small">${r.ok ? '<span class="note">none</span>' : r.causes.length ? esc(r.causes.map(lbl).join(", ")) : "a mix of behaviours"}</td></tr>`).join("")}</tbody></table></div></div>`;
    }).join("") || '<p class="note">Every case is right for this release.</p>';
    const W = A.E.R.fin.wo;
    $("xkb-wos").innerHTML = `<div class="tablewrap"><table><thead><tr><th>Work order</th><th>Revision used</th><th>Material</th><th>Labour and overhead</th><th>Outside service</th><th>Total</th><th>Good</th><th>Unit cost</th></tr></thead><tbody>${Object.keys(W).map((k) => { const w = W[k];
      return `<tr><td class="small mono">${k} ${w.item}</td><td class="small mono">${w.used || "none"}</td><td class="small mono">${money(w.mat)}</td><td class="small mono">${money(w.conv)}</td><td class="small mono">${money(w.osv)}</td><td class="small mono">${money(w.total)}</td><td class="small mono">${w.good}</td><td class="small mono">${w.unit === null ? "(no value)" : w.unit.toFixed(4)}</td></tr>`; }).join("")}</tbody></table></div>
      <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Item</th><th>On hand</th><th>Value</th></tr></thead><tbody>${Object.keys(ITEMS).map((k) => { const it = A.E.R.fin.inv[k];
      return `<tr><td class="small"><span class="mono">${k}</span> ${esc(ITEMS[k].name)}</td><td class="small mono${it.qty < 0 ? " xkb-bad" : ""}">${q4(it.qty)} ${ITEMS[k].uom}</td><td class="small mono">${money(it.value)}</td></tr>`; }).join("")}</tbody></table></div>`;
    $("xkb-journal").innerHTML = `<pre class="mono small xkb-pre">${esc(A.E.R.journals.map((j) => `${j.tx}  ${j.lines.length ? j.lines.map(([a, d, c]) => `${a} ${d ? "Dr " + d.toFixed(2) : "Cr " + c.toFixed(2)}`).join("  ") : "(nothing posted)"}`).join("\n"))}</pre>`;
  }
  function txText(x) {
    if (x.t === "RCV") return `Receive ${x.po}: ${x.qty} ${ITEMS[x.item].buy} of ${x.item} at ${x.price.toFixed(2)} per ${ITEMS[x.item].buy}`;
    if (x.t === "REL") return `Release ${x.wo}: ${x.qty} x ${x.item}`;
    if (x.t === "LAB") return `Labour ${x.wo}: op ${x.op} ${OPS[x.op].name}, ${x.h} h${x.note ? " (" + x.note + ")" : ""}`;
    if (x.t === "BOM") return `Save ${x.item} BOM revision ${x.rev} (${x.note})`;
    if (x.t === "CMP") return `Complete ${x.wo}: ${x.qty} good, backflush components`;
    if (x.t === "OSV") return `Outside service ${x.wo}: ${x.what} by ${x.vendor}, ${x.qty} at ${x.price.toFixed(2)}`;
    if (x.t === "SCR") return `Scrap ${x.qty} x ${x.item} against ${x.wo} (${x.note})`;
    return `Ship ${x.so}: ${x.qty} of ${x.ordered} x ${x.item}${x.note ? " (" + x.note + ")" : ""}`;
  }
  function renderStatic() {
    $("xkb-custom").innerHTML = `<div class="label">Build your own posting behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="xkb-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const bom = Object.keys(BOMS).map((p) => Object.keys(BOMS[p]).map((r) => `${p} rev ${r}: ${BOMS[p][r].map(([k, q]) => `${q} ${ITEMS[k].uom} ${k}`).join(", ")}`).join("<br>")).join("<br>");
    $("xkb-data").innerHTML = `<div class="grid2"><div><div class="label">Transactions in posting order (invented)</div><ol class="small mono" style="padding-left:22px;margin:4px 0">${TX.map((x) => `<li>${esc(x.id)} ${esc(txText(x))}</li>`).join("")}</ol></div>
      <div><div class="label">Bills of materials</div><div class="small mono">${bom}</div><div class="label" style="margin-top:10px">Routing rates</div><div class="small mono">${Object.keys(OPS).map((o) => `op ${o} ${OPS[o].name}: ${OPS[o].rate.toFixed(2)} per hour`).join("<br>")}<br>overhead: ${OVERHEAD.toFixed(2)} per labour hour</div>
      <div class="label" style="margin-top:10px">Costing rules used here</div><ul class="small" style="padding-left:18px;margin:4px 0"><li>Moving average cost per item; an issue that empties stock takes the remaining value.</li><li>Components are backflushed when a work order completes.</li><li>Each labour line is rounded to the cent; the WIP debit is their sum.</li><li>Finished goods are received at the work order's total cost.</li></ul><p class="note small">Simplified rules for an invented shop.</p></div></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("xkb-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("xkb-filter").onchange = () => { onlyBad = $("xkb-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("xkb-c-" + k).onchange = () => { custom[k] = $("xkb-c-" + k).value; render(); }));
    render();
  });
})();
