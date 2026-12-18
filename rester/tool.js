/* Textile batch traceability checks (demo). Synthetic delivery notifications, gate receipts, warehouse storage batches,
   processing runs and output fiber lots, with problems planted on purpose. The checks flag each problem, follow every
   fiber lot back to its source deliveries by mass, and report yield and composition by supplier.
   All suppliers, waybills, weights and compositions are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r1 = (x) => Math.round(x * 10) / 10;
  const kg = (x) => Math.round(x).toLocaleString("en-US") + " kg";

  // ---------- Synthetic records ----------
  const N = (note, waybill, supplier, date, material, extra, type, pallets, kgs, origin) => ({ note, waybill, supplier, date, material, extra, type, pallets, kg: kgs, origin });
  const G = (receipt, waybill, date, gateKg, co, pes, el, other) => ({ receipt, waybill, date, gateKg, measured: { co, pes, el, other } });
  const DEFAULT = {
    suppliers: [
      { id: "S1", name: "Kestora Workwear Rental", kind: "workwear" },
      { id: "S2", name: "Linvatti Hotel Linen", kind: "flat linen and towels" },
      { id: "S3", name: "Pellora Garment Works", kind: "production side streams" },
      { id: "S4", name: "Omvira Uniform Service", kind: "uniforms" },
      { id: "S5", name: "Tessaly Laundry Partners", kind: "towels" },
    ],
    // Delivery notifications, one material row each, as sent before the shipment arrives.
    notes: [
      N("DN-9101", "WB-90411", "S1", "2026-11-02", "Cotton", ["Color"], "Post-Consumer", 4, 1200, "Rental pool K-1"),
      N("DN-9201", "WB-90412", "S2", "2026-11-02", "Cotton", ["White"], "Post-Consumer", 3, 820, "Hotel route L-1"),
      N("DN-9301", "WB-90413", "S3", "2026-11-03", "Polyester", ["Color", "Contains elastane"], "Pre-Consumer", 2, 520, "Cutting room P-1"),
      N("DN-9401", "WB-90414", "S4", "2026-11-03", "Cotton/Polyester", ["Color"], "Post-Consumer", 4, 1300, "Uniform pool O-1"),
      N("DN-9202", "WB-90415", "S2", "2026-11-04", "Polyester/Cotton", ["White"], "Post-Consumer", 2, 610, "Hotel route L-2"),
      N("DN-9501", "WB-90416", "S5", "2026-11-04", "Cotton", ["White"], "Post-Consumer", 2, 640, "Towel route T-1"),
      N("DN-9502", "WB-90416", "S5", "2026-11-04", "Cotton", ["White"], "Post-Consumer", 2, 640, "Towel route T-1"),
      N("DN-9102", "WB-90417", "S1", "2026-11-05", "Cotton", ["Color", "Elastane free"], "Post-Consumer", 3, 960, "Rental pool K-1"),
      N("DN-9302", "WB-90418", "S3", "2026-11-05", "Cotton", ["Color"], "Pre-Consumer", 3, 1040, "Cutting room P-1"),
      N("DN-9203", "WB-90419", "S2", "2026-11-06", "Cotton", ["White"], "Post-Consumer", 3, 790, ""),
      N("DN-9204", "WB-90422", "S2", "2026-11-10", "Cotton", ["White"], "Post-Consumer", 3, 840, "Hotel route L-1"),
      N("DN-9402", "WB-90423", "S4", "2026-11-11", "Polyester/Cotton", ["Color"], "Post-Consumer", 3, 870, "Uniform pool O-1"),
      N("DN-9503", "WB-90424", "S5", "2026-11-11", "Cotton", ["White"], "Post-Consumer", 2, 660, "Towel route T-1"),
      N("DN-9504", "WB-90428", "S5", "2026-11-11", "Cotton", ["White"], "Post-Consumer", 2, 660, "Towel route T-1"),
      N("DN-9103", "WB-90425", "S1", "2026-11-12", "Cotton/Polyester", ["Color"], "Post-Consumer", 3, 900, "Rental pool K-3"),
      N("DN-9205", "WB-90426", "S2", "2026-11-12", "Polyester/Cotton", ["White"], "Post-Consumer", 2, 600, "Hotel route L-2"),
      N("DN-9303", "WB-90427", "S3", "2026-11-13", "Polyester", ["Color"], "Pre-Consumer", 2, 480, "Cutting room P-1"),
      N("DN-9206", "WB-90430", "S2", "2026-11-16", "Cotton", ["White"], "Post-Consumer", 3, 800, ""),
    ],
    // Gate receipts: weighed at the gate, composition measured on a sample (percent by mass).
    receipts: [
      G("GR-9001", "WB-90411", "2026-11-02", 1188, 96, 3, 0, 1),
      G("GR-9002", "WB-90412", "2026-11-02", 815, 97, 2, 0, 1),
      G("GR-9003", "WB-90413", "2026-11-03", 516, 2, 91, 6, 1),
      G("GR-9004", "WB-90414", "2026-11-03", 1294, 52, 46, 0, 2),
      G("GR-9005", "WB-90415", "2026-11-04", 604, 35, 64, 0, 1),
      G("GR-9006", "WB-90416", "2026-11-04", 637, 98, 1, 0, 1),
      G("GR-9007", "WB-90417", "2026-11-05", 951, 66, 31, 2, 1),
      G("GR-9008", "WB-90418", "2026-11-05", 862, 95, 4, 0, 1),
      G("GR-9009", "WB-90419", "2026-11-06", 786, 95, 4, 0, 1),
      G("GR-9010", "WB-90422", "2026-11-10", 838, 96, 3, 0, 1),
      G("GR-9011", "WB-90423", "2026-11-11", 866, 33, 65, 0, 2),
      G("GR-9012", "WB-90428", "2026-11-11", 657, 97, 2, 0, 1),
      G("GR-9013", "WB-90425", "2026-11-12", 905, 58, 40, 0, 2),
      G("GR-9014", "WB-90426", "2026-11-12", 598, 38, 61, 0, 1),
      G("GR-9015", "WB-90427", "2026-11-13", 509, 2, 94, 3, 1),
      G("GR-9016", "WB-90430", "2026-11-16", 797, 96, 3, 0, 1),
    ],
    // Warehouse storage batches: deliveries merged or split by material. waybill null = source not recorded.
    batches: [
      { batch: "SB-9401", material: "Cotton, white", from: [{ waybill: "WB-90412", kg: 815 }, { waybill: "WB-90422", kg: 838 }] },
      { batch: "SB-9402", material: "Cotton, white", from: [{ waybill: "WB-90419", kg: 786 }, { waybill: "WB-90416", kg: 637 }] },
      { batch: "SB-9403", material: "Cotton, color", from: [{ waybill: "WB-90411", kg: 1188 }, { waybill: "WB-90417", kg: 951 }] },
      { batch: "SB-9404", material: "Polyester/Cotton", from: [{ waybill: "WB-90415", kg: 604 }, { waybill: "WB-90426", kg: 598 }, { waybill: "WB-90423", kg: 866 }] },
      { batch: "SB-9405", material: "Cotton/Polyester", from: [{ waybill: "WB-90414", kg: 700 }] },
      { batch: "SB-9406", material: "Cotton/Polyester", from: [{ waybill: "WB-90414", kg: 690 }, { waybill: "WB-90425", kg: 905 }] },
      { batch: "SB-9407", material: "Polyester, color", from: [{ waybill: "WB-90413", kg: 516 }, { waybill: "WB-90427", kg: 509 }, { waybill: null, kg: 140, memo: "sacks without ID-sticker found with the batch" }] },
      { batch: "SB-9408", material: "Cotton, color", from: [{ waybill: "WB-90418", kg: 862 }] },
      { batch: "SB-9409", material: "Cotton, white", from: [{ waybill: "WB-90424", kg: 660 }] },
      { batch: "SB-9410", material: "Cotton, white", from: [{ waybill: "WB-90430", kg: 797 }] },
    ],
    // Mechanical processing runs: storage batches in, fiber lots and process waste out.
    runs: [
      { run: "PR-951", date: "2026-11-17", inputs: [{ batch: "SB-9401", kg: 1653 }], outputs: [{ lot: "FL-9601", kg: 1420 }], waste: 233 },
      { run: "PR-952", date: "2026-11-18", inputs: [{ batch: "SB-9402", kg: 1423 }], outputs: [{ lot: "FL-9602", kg: 1210 }], waste: 213 },
      { run: "PR-953", date: "2026-11-19", inputs: [{ batch: "SB-9403", kg: 2139 }], outputs: [{ lot: "FL-9603", kg: 1500 }, { lot: "FL-9604", kg: 330 }], waste: 309 },
      { run: "PR-954", date: "2026-11-20", inputs: [{ batch: "SB-9404", kg: 2068 }], outputs: [{ lot: "FL-9605", kg: 1810 }], waste: 258 },
      { run: "PR-955", date: "2026-11-23", inputs: [{ batch: "SB-9405", kg: 700 }, { batch: "SB-9406", kg: 1595 }], outputs: [{ lot: "FL-9606", kg: 1990 }], waste: 305 },
      { run: "PR-956", date: "2026-11-24", inputs: [{ batch: "SB-9407", kg: 1165 }], outputs: [{ lot: "FL-9607", kg: 1010 }], waste: 155 },
      { run: "PR-957", date: "2026-11-25", inputs: [{ batch: "SB-9408", kg: 862 }, { batch: "SB-9409", kg: 660 }], outputs: [{ lot: "FL-9608", kg: 1300 }], waste: 222 },
    ],
    // Output fiber lots and the composition each product needs (null = no composition minimum).
    lots: [
      { lot: "FL-9601", product: "Spinnable fiber, recycled cotton, white", spec: { f: "co", min: 90 } },
      { lot: "FL-9602", product: "Spinnable fiber, recycled cotton, white", spec: { f: "co", min: 90 } },
      { lot: "FL-9603", product: "Spinnable fiber, recycled cotton, color", spec: { f: "co", min: 90 } },
      { lot: "FL-9604", product: "Short fiber for nonwoven", spec: null },
      { lot: "FL-9605", product: "Short fiber for nonwoven, PES/CO", spec: { f: "pes", min: 50 } },
      { lot: "FL-9606", product: "Spinnable fiber, CO/PES blend", spec: { f: "co", min: 50 } },
      { lot: "FL-9607", product: "Technical short fiber, polyester", spec: { f: "pes", min: 80 } },
      { lot: "FL-9608", product: "Spinnable fiber, recycled cotton, color", spec: { f: "co", min: 90 } },
    ],
  };
  // Declared material categories and the measured share each one implies. "pure" uses the slider value.
  const RULES = { "Cotton": { f: "co", min: "pure" }, "Polyester": { f: "pes", min: "pure" }, "Wool": { f: "other", min: "pure" }, "Cotton/Polyester": { f: "co", min: 50 }, "Polyester/Cotton": { f: "pes", min: 50 } };
  const FIB = { co: "cotton", pes: "polyester", el: "elastane", other: "other" };

  // ---------- Checks and tracing ----------
  function analyse(D, opt) {
    const issues = []; const add = (sev, check, record, supplier, detail, wb) => issues.push({ sev, check, record, supplier, detail, wb: wb || null });
    const sup = Object.fromEntries(D.suppliers.map((s) => [s.id, s]));
    const rcpt = {}; for (const g of D.receipts) rcpt[g.waybill] = g;
    // One entry per waybill; repeated notes for the same waybill are flagged and counted once.
    const wb = {}; const notesBy = {};
    for (const n of D.notes) (notesBy[n.waybill] = notesBy[n.waybill] || []).push(n);
    for (const [w, ns] of Object.entries(notesBy)) {
      const n = ns[0]; wb[w] = { ...n, notes: ns.map((x) => x.note), receipt: rcpt[w] || null, block: [], warn: [] };
      if (ns.length > 1) {
        const same = ns.every((x) => x.material === n.material && x.kg === n.kg && x.origin === n.origin);
        add(same ? "info" : "warn", "Duplicate delivery note", ns.map((x) => x.note).join(" + "), n.supplier, `${w} was notified ${ns.length} times${same ? " with identical rows; counted once" : " with different rows; first note used"}.`, w);
      }
    }
    for (const g of D.receipts) if (!wb[g.waybill]) { wb[g.waybill] = { waybill: g.waybill, supplier: null, material: "?", extra: [], kg: null, origin: "", notes: [], receipt: g, block: [], warn: [] }; add("bad", "Received without a delivery note", g.receipt, null, `${g.waybill} was weighed at the gate but no delivery note names it, so supplier and origin are unknown.`, g.waybill); wb[g.waybill].block.push("no delivery note"); }
    // Notes that look like the same shipment sent under two waybills, where only one arrived.
    const ws = Object.values(wb);
    for (const a of ws) {
      if (a.receipt || !a.supplier) continue;
      const twin = ws.find((b) => b !== a && b.receipt && b.supplier === a.supplier && b.date === a.date && b.material === a.material && b.kg === a.kg);
      if (twin) { add("warn", "Duplicate delivery note", `${a.notes.join(" + ")} / ${twin.notes.join(" + ")}`, a.supplier, `${a.waybill} and ${twin.waybill} match on supplier, date, material and ${a.kg} kg; only ${twin.waybill} arrived at the gate.`, a.waybill); a.dupOf = twin.waybill; }
      else add("info", "Notified, not received", a.notes.join(" + "), a.supplier, `${a.waybill} has a delivery note but no gate receipt yet.`, a.waybill);
      a.block.push(a.dupOf ? `no gate receipt (looks like a duplicate note of ${a.dupOf})` : "no gate receipt");
    }
    for (const a of ws) {
      if (!a.supplier) continue;
      if (!String(a.origin || "").trim()) { add("bad", "Missing origin", a.notes.join(" + "), a.supplier, `${a.waybill}: origin field is blank on the delivery note.`, a.waybill); a.block.push("origin blank on the delivery note"); }
      const g = a.receipt; if (!g) continue;
      const d = (g.gateKg - a.kg) / a.kg * 100;
      if (Math.abs(d) > opt.wtol) { add("warn", "Weight mismatch", `${a.waybill} / ${g.receipt}`, a.supplier, `Paperwork ${a.kg} kg, gate ${g.gateKg} kg (${d > 0 ? "+" : ""}${r1(d)}%, tolerance ±${opt.wtol}%).`, a.waybill); a.warn.push(`gate weight ${d > 0 ? "+" : ""}${r1(d)}% vs paperwork`); }
      const rule = RULES[a.material];
      if (rule) {
        const min = rule.min === "pure" ? opt.pure : rule.min; const got = g.measured[rule.f];
        if (got < min) { add("warn", "Declared vs measured composition", `${a.waybill} / ${g.receipt}`, a.supplier, `Declared ${a.material}; sample is ${got}% ${FIB[rule.f]} (needs at least ${min}%): ${fmtComp(g.measured)}.`, a.waybill); a.warn.push(`declared ${a.material}, measured ${got}% ${FIB[rule.f]}`); }
      }
      if ((a.extra || []).includes("Elastane free") && g.measured.el > 0.5) { add("warn", "Declared vs measured composition", `${a.waybill} / ${g.receipt}`, a.supplier, `Marked Elastane free; sample has ${g.measured.el}% elastane.`, a.waybill); a.warn.push(`marked Elastane free, ${g.measured.el}% elastane`); }
    }
    // Storage batches: unknown sources and splits that use more than arrived.
    const used = {}; const bmap = {};
    for (const b of D.batches) {
      bmap[b.batch] = b; b.total = b.from.reduce((s, x) => s + x.kg, 0);
      for (const x of b.from) {
        if (!x.waybill) { add("bad", "Merged batch with unknown source", b.batch, null, `${x.kg} kg in ${b.batch} has no waybill${x.memo ? ` (${x.memo})` : ""}.`); continue; }
        if (!wb[x.waybill]) { wb[x.waybill] = { waybill: x.waybill, supplier: null, material: "?", extra: [], kg: null, origin: "", notes: [], receipt: null, block: ["waybill not found in notes or receipts"], warn: [] }; add("bad", "Unknown waybill", b.batch, null, `${b.batch} names ${x.waybill}, which no note or receipt contains.`, x.waybill); }
        (used[x.waybill] = used[x.waybill] || []).push(`${b.batch} ${x.kg} kg`); wb[x.waybill].alloc = (wb[x.waybill].alloc || 0) + x.kg;
      }
      if (b.from.filter((x) => x.waybill).length > 1) b.merged = true;
    }
    for (const a of Object.values(wb)) {
      if ((used[a.waybill] || []).length > 1) a.split = true;
      if (a.receipt && a.alloc > a.receipt.gateKg * 1.01) { add("bad", "Split batches exceed delivery", a.waybill, a.supplier, `Split into ${used[a.waybill].join(" + ")} = ${a.alloc} kg, but the gate weighed ${a.receipt.gateKg} kg (${a.alloc - a.receipt.gateKg} kg more than arrived).`, a.waybill); a.block.push(`split parts total ${kg(a.alloc)}, gate weight ${kg(a.receipt.gateKg)}`); }
    }
    // Processing runs: mass balance.
    const lotRun = {};
    for (const r of D.runs) {
      r.inKg = r.inputs.reduce((s, x) => s + x.kg, 0); r.outKg = r.outputs.reduce((s, x) => s + x.kg, 0);
      const gap = r.inKg - r.outKg - (r.waste || 0);
      if (Math.abs(gap) > r.inKg * 0.02) add("warn", "Run mass balance", r.run, null, `Inputs ${r.inKg} kg, fiber ${r.outKg} kg, waste ${r.waste} kg: ${gap} kg unaccounted.`);
      for (const x of r.inputs) { const b = bmap[x.batch]; if (!b) add("bad", "Unknown storage batch", r.run, null, `${r.run} consumes ${x.batch}, which is not on record.`); else if (x.kg > b.total * 1.01) add("bad", "Run uses more than the batch holds", r.run, null, `${r.run} takes ${x.kg} kg of ${x.batch}, which holds ${b.total} kg.`); }
      for (const o of r.outputs) lotRun[o.lot] = r;
    }
    // Trace each lot back to deliveries: share lot mass by run inputs, then by batch sources.
    const lots = D.lots.map((L) => {
      const r = lotRun[L.lot]; const out = r ? r.outputs.find((o) => o.lot === L.lot).kg : 0; const src = {}; const path = { runs: [], batches: [] };
      if (r) {
        path.runs.push(r.run);
        for (const x of r.inputs) {
          const b = bmap[x.batch]; const share = out * x.kg / r.inKg; path.batches.push(x.batch);
          if (!b) { src["?" + x.batch] = (src["?" + x.batch] || 0) + share; continue; }
          for (const f of b.from) { const k = f.waybill || "?" + b.batch; src[k] = (src[k] || 0) + share * f.kg / b.total; }
        }
      }
      const reasons = []; let unk = 0; const comp = { co: 0, pes: 0, el: 0, other: 0 }; let known = 0;
      for (const [w, m] of Object.entries(src)) {
        if (w[0] === "?") { unk += m; reasons.push(`${kg(m)} comes from material in ${w.slice(1)} with no recorded source`); continue; }
        const a = wb[w];
        for (const why of a.block) reasons.push(`${w}: ${why} (${kg(m)} of this lot)`);
        if (a.receipt) { known += m; for (const f in comp) comp[f] += m * a.receipt.measured[f]; } else unk += m;
      }
      for (const f in comp) comp[f] = known ? comp[f] / known : NaN;
      const warns = Object.keys(src).filter((w) => w[0] !== "?" && wb[w].warn.length).map((w) => `${w}: ${wb[w].warn.join("; ")}`);
      let specOk = null;
      if (L.spec && known) specOk = comp[L.spec.f] >= L.spec.min;
      if (L.spec && specOk === false) add("warn", "Fiber lot below product spec", L.lot, null, `${L.product} needs at least ${L.spec.min}% ${FIB[L.spec.f]}; traced sources give ${r1(comp[L.spec.f])}%.`);
      if (!r) reasons.push("no processing run produced this lot");
      return { ...L, run: r, kg: out, src, reasons, traced: reasons.length === 0, unkShare: out ? unk / out : 0, comp, known, warns, specOk, path };
    });
    // Supplier view: delivered, processed and fiber out, shared by mass within each run.
    const S = {}; const row = (id) => (S[id] = S[id] || { id, name: id ? sup[id].name : "No recorded source", waybills: 0, missing: 0, declared: 0, gate: 0, blank: 0, compBad: 0, decl: {}, meas: { co: 0, pes: 0, el: 0, other: 0 }, measKg: 0, processed: 0, fiber: 0 });
    for (const a of Object.values(wb)) {
      if (!a.supplier) continue; const s = row(a.supplier); s.waybills++; if (!a.receipt) s.missing++; s.decl[a.material] = (s.decl[a.material] || 0) + 1;
      if (!String(a.origin || "").trim()) s.blank++;
      if (a.warn.some((w) => w.startsWith("declared") || w.startsWith("marked"))) s.compBad++;
      if (a.receipt) { s.gate += a.receipt.gateKg; s.declared += a.kg || 0; s.measKg += a.receipt.gateKg; for (const f in s.meas) s.meas[f] += a.receipt.gateKg * a.receipt.measured[f]; }
    }
    for (const r of D.runs) {
      const y = r.outKg / r.inKg;
      for (const x of r.inputs) { const b = bmap[x.batch]; if (!b) continue; for (const f of b.from) { const id = f.waybill && wb[f.waybill] ? wb[f.waybill].supplier : null; const s = row(id); const m = x.kg * f.kg / b.total; s.processed += m; s.fiber += m * y; } }
    }
    const sups = Object.values(S);
    for (const s of sups) for (const f in s.meas) s.meas[f] = s.measKg ? s.meas[f] / s.measKg : NaN;
    const stock = D.batches.filter((b) => !D.runs.some((r) => r.inputs.some((x) => x.batch === b.batch)));
    return { issues, wb, lots, sups, bmap, stock };
  }
  const fmtComp = (m) => ["co", "pes", "el", "other"].filter((f) => m[f] > 0.05).map((f) => `${r1(m[f])}% ${FIB[f]}`).join(", ");

  // ---------- Lineage graph ----------
  function graph(D, A, sel) {
    const lotOf = Object.fromEntries(A.lots.map((l) => [l.lot, l]));
    const runs = D.runs.map((r) => r.run);
    const bOrder = []; for (const r of D.runs) for (const x of r.inputs) if (!bOrder.includes(x.batch) && A.bmap[x.batch]) bOrder.push(x.batch);
    for (const b of D.batches) if (!bOrder.includes(b.batch)) bOrder.push(b.batch);
    const wOrder = []; for (const bn of bOrder) for (const f of A.bmap[bn].from) { const k = f.waybill || "?" + bn; if (!wOrder.includes(k)) wOrder.push(k); }
    for (const w of Object.keys(A.wb)) if (!wOrder.includes(w)) wOrder.push(w);
    const lots = D.runs.flatMap((r) => r.outputs.map((o) => o.lot)).filter((l) => lotOf[l]);
    const rowH = 25, Hh = Math.max(wOrder.length, lots.length) * rowH + 30, W = 900;
    const col = { w: [4, 178], b: [300, 96], r: [480, 70], l: [636, 260] };
    const pos = (list, k) => { const gap = (Hh - 30) / list.length; const p = {}; list.forEach((id, i) => (p[id] = 24 + gap * i + gap / 2)); return p; };
    const P = { w: pos(wOrder), b: pos(bOrder), r: pos(runs), l: pos(lots) };
    const L = lotOf[sel]; const hiW = new Set(L ? Object.keys(L.src) : []), hiB = new Set(L ? L.path.batches : []), hiR = new Set(L ? L.path.runs : []);
    let s = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Lineage from deliveries to fiber lots">`;
    [["w", "Deliveries (waybill)"], ["b", "Storage batches"], ["r", "Runs"], ["l", "Fiber lots (click one)"]].forEach(([c, t]) => (s += `<text x="${col[c][0]}" y="12" font-size="11" fill="#5d6170">${t}</text>`));
    const edge = (x1, y1, x2, y2, m, on) => { const mx = (x1 + x2) / 2; return `<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" fill="none" stroke="${on ? "#2f5bea" : "#cfccc2"}" stroke-opacity="${on ? 0.75 : 0.55}" stroke-width="${Math.max(1, m / 140).toFixed(1)}"/>`; };
    for (const bn of bOrder) for (const f of A.bmap[bn].from) { const k = f.waybill || "?" + bn; s += edge(col.w[0] + col.w[1], P.w[k], col.b[0], P.b[bn], f.kg, hiW.has(k) && hiB.has(bn)); }
    for (const r of D.runs) for (const x of r.inputs) if (P.b[x.batch] !== undefined) s += edge(col.b[0] + col.b[1], P.b[x.batch], col.r[0], P.r[r.run], x.kg, hiR.has(r.run) && hiB.has(x.batch));
    for (const r of D.runs) for (const o of r.outputs) if (P.l[o.lot] !== undefined) s += edge(col.r[0] + col.r[1], P.r[r.run], col.l[0], P.l[o.lot], o.kg, o.lot === sel);
    const box = (c, y, label, st, on, attr) => { const [fill, stroke] = st === "bad" ? ["#f8dcd8", "#b8433a"] : st === "warn" ? ["#f7ebcf", "#b07d1a"] : ["#e3efe6", "#4f8a63"]; return `<g ${attr || ""}><rect x="${col[c][0]}" y="${y - 9}" width="${col[c][1]}" height="18" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="${on ? 2.4 : 0.8}"/><text x="${col[c][0] + 6}" y="${y + 4}" font-size="11" fill="#22252d">${esc(label)}</text></g>`; };
    for (const k of wOrder) {
      if (k[0] === "?") { s += box("w", P.w[k], "no source recorded", "bad", hiW.has(k)); continue; }
      const a = A.wb[k]; const st = a.block.length ? "bad" : a.warn.length ? "warn" : "ok";
      s += box("w", P.w[k], `${k} · ${a.supplier ? D.suppliers.find((x) => x.id === a.supplier).name.split(" ")[0] : "?"}`, st, hiW.has(k));
    }
    for (const bn of bOrder) { const b = A.bmap[bn]; const st = b.from.some((f) => !f.waybill || A.wb[f.waybill].block.length) ? "bad" : b.from.some((f) => A.wb[f.waybill].warn.length) ? "warn" : "ok"; const inStock = A.stock.includes(b); s += box("b", P.b[bn], bn + (inStock ? " (stock)" : ""), st, hiB.has(bn)); }
    for (const r of runs) { const ls = A.lots.filter((l) => l.run && l.run.run === r); s += box("r", P.r[r], r, ls.some((l) => !l.traced) ? "bad" : ls.some((l) => l.warns.length || l.specOk === false) ? "warn" : "ok", hiR.has(r)); }
    for (const l of lots) { const x = lotOf[l]; s += box("l", P.l[l], `${l} · ${x.product.replace("Spinnable fiber", "Spinnable").replace("recycled ", "")}`, !x.traced ? "bad" : x.warns.length || x.specOk === false ? "warn" : "ok", l === sel, `data-lot="${l}" style="cursor:pointer"`); }
    return s + `</svg><div class="row small" style="gap:14px"><span class="pill good">clean</span><span class="pill warn">mismatch, still traceable</span><span class="pill bad">breaks traceability</span><span class="note">Line width is proportional to kg.</span></div>`;
  }

  // ---------- Rendering ----------
  let DATA = JSON.parse(JSON.stringify(DEFAULT)); let SEL = "FL-9606";
  const $ = (id) => document.getElementById(id);
  function render() {
    const opt = { wtol: +$("rst-wt").value, pure: +$("rst-pure").value };
    $("rst-wt-v").textContent = opt.wtol; $("rst-pure-v").textContent = opt.pure;
    const D = JSON.parse(JSON.stringify(DATA)); const A = analyse(D, opt);
    if (!A.lots.some((l) => l.lot === SEL)) SEL = A.lots[0] && A.lots[0].lot;
    $("rst-lot").innerHTML = A.lots.map((l) => `<option value="${esc(l.lot)}"${l.lot === SEL ? " selected" : ""}>${esc(l.lot)} · ${esc(l.product)}</option>`).join("");
    const traced = A.lots.filter((l) => l.traced), untr = A.lots.filter((l) => !l.traced);
    const fiber = A.lots.reduce((s, l) => s + l.kg, 0), fiberUn = untr.reduce((s, l) => s + l.kg, 0);
    const inKg = D.runs.reduce((s, r) => s + r.inputs.reduce((a, x) => a + x.kg, 0), 0);
    const nb = A.issues.filter((i) => i.sev === "bad").length, nw = A.issues.filter((i) => i.sev === "warn").length;
    $("rst-stats").innerHTML = `<div class="card"><div class="label">Fiber lots traced to source</div><div class="stat">${traced.length}/${A.lots.length}</div><div class="note">${kg(fiberUn)} of ${kg(fiber)} fiber cannot be traced back to deliveries.</div></div>
      <div class="card"><div class="label">Problems flagged</div><div class="stat">${nb} <small>break the trace</small> · ${nw} <small>mismatch</small></div><div class="note">Across ${Object.keys(A.wb).length} waybills, ${D.batches.length} storage batches and ${D.runs.length} runs.</div></div>
      <div class="card"><div class="label">Process yield, all runs</div><div class="stat">${r1(100 * fiber / inKg)}%</div><div class="note">${kg(fiber)} fiber from ${kg(inKg)} processed.${A.stock.length ? ` ${A.stock.map((b) => b.batch).join(", ")} still in stock.` : ""}</div></div>`;
    $("rst-graph").innerHTML = graph(D, A, SEL);
    // Selected lot trace.
    const L = A.lots.find((l) => l.lot === SEL);
    const srcRows = Object.entries(L.src).sort((a, b) => b[1] - a[1]).map(([w, m]) => {
      if (w[0] === "?") return `<tr><td class="mono">none</td><td>?</td><td>?</td><td class="mono">${kg(m)}</td><td>?</td><td><span class="pill bad">no source recorded in ${esc(w.slice(1))}</span></td></tr>`;
      const a = A.wb[w]; const s = a.supplier ? D.suppliers.find((x) => x.id === a.supplier).name : "?";
      return `<tr><td class="mono">${esc(w)}</td><td>${esc(s)}</td><td>${a.origin ? esc(a.origin) : '<span class="pill bad">blank</span>'}</td><td class="mono">${kg(m)}</td><td class="small">${a.receipt ? esc(fmtComp(a.receipt.measured)) : '<span class="pill bad">no gate receipt</span>'}</td><td class="small">${a.block.map((x) => `<span class="pill bad">${esc(x)}</span>`).join(" ")} ${a.warn.map((x) => `<span class="pill warn">${esc(x)}</span>`).join(" ")}${!a.block.length && !a.warn.length ? '<span class="pill good">ok</span>' : ""}</td></tr>`;
    }).join("");
    const chain = L.run ? `${L.lot} ← ${L.run.run} (${L.run.date}) ← ${L.path.batches.join(" + ")} ← ${Object.keys(L.src).map((w) => (w[0] === "?" ? "unrecorded material" : w)).join(", ")}` : `${L.lot}: no run`;
    $("rst-trace").innerHTML = `<div class="row" style="justify-content:space-between"><div class="label" style="margin:0">${esc(L.lot)} · ${esc(L.product)} · ${kg(L.kg)}</div>${L.traced ? '<span class="pill good">traced to source</span>' : '<span class="pill bad">cannot be traced</span>'}</div>
      <div class="mono small" style="margin:8px 0">${esc(chain)}</div>
      <div class="tablewrap"><table><tr><th>Waybill</th><th>Supplier</th><th>Origin</th><th>Share of lot</th><th>Measured (gate sample)</th><th>Status</th></tr>${srcRows}</table></div>
      <div class="small" style="margin-top:8px">Composition of traced sources: <b>${L.known ? esc(fmtComp(L.comp)) : "unknown"}</b>${L.unkShare > 0.0005 ? ` · <span class="pill warn">${r1(100 * L.unkShare)}% of the mass has no measured composition</span>` : ""}${L.spec ? ` · spec at least ${L.spec.min}% ${FIB[L.spec.f]}: ${L.specOk === null ? "cannot check" : L.specOk ? '<span class="pill good">meets</span>' : '<span class="pill warn">below</span>'}` : " · no composition spec"}</div>
      ${L.reasons.length ? `<div class="small" style="margin-top:8px"><b>Why it cannot be traced:</b><ul style="margin:4px 0 0 18px;padding:0">${L.reasons.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}`;
    $("rst-untr").innerHTML = untr.length ? untr.map((l) => `<div class="case" style="margin:6px 0;cursor:pointer" data-lot="${esc(l.lot)}"><b class="mono">${esc(l.lot)}</b> <span class="small">${esc(l.product)}, ${kg(l.kg)}</span><div class="small note">${esc(l.reasons.join(" · "))}</div></div>`).join("") : '<span class="pill good">every lot traces back to its deliveries</span>';
    const order = { bad: 0, warn: 1, info: 2 }; const supName = (id) => (id ? D.suppliers.find((x) => x.id === id).name : "");
    $("rst-issues").innerHTML = `<table><tr><th></th><th>Check</th><th>Record</th><th>Supplier</th><th>Detail</th></tr>${A.issues.slice().sort((a, b) => order[a.sev] - order[b.sev]).map((i) => `<tr><td><span class="pill ${i.sev === "bad" ? "bad" : i.sev === "warn" ? "warn" : "info"}">${i.sev === "bad" ? "breaks trace" : i.sev === "warn" ? "mismatch" : "note"}</span></td><td>${esc(i.check)}</td><td class="mono small">${esc(i.record)}</td><td class="small">${esc(supName(i.supplier))}</td><td class="small">${esc(i.detail)}</td></tr>`).join("")}</table>`;
    $("rst-sup").innerHTML = `<table><tr><th>Supplier</th><th>Waybills</th><th>Declared as</th><th>Paperwork kg (received)</th><th>Gate kg</th><th>Gate vs paper</th><th>Origin blank</th><th>Composition mismatches</th><th>Measured mix (gate samples)</th><th>Processed kg</th><th>Fiber out kg</th><th>Yield</th></tr>${A.sups.sort((a, b) => (a.id || "Z").localeCompare(b.id || "Z")).map((s) => {
      const d = s.declared ? (s.gate - s.declared) / s.declared * 100 : NaN;
      return `<tr><td>${esc(s.name)}</td><td class="mono">${s.waybills || ""}${s.missing ? ` <span class="pill warn">${s.missing} not received</span>` : ""}</td><td class="small">${esc(Object.entries(s.decl).map(([k, v]) => `${k} ×${v}`).join(", "))}</td><td class="mono">${s.declared ? Math.round(s.declared) : ""}</td><td class="mono">${s.gate ? Math.round(s.gate) : ""}</td><td class="mono">${isNaN(d) ? "" : (d > 0 ? "+" : "") + r1(d) + "%"}</td><td>${s.id ? (s.blank ? `<span class="pill bad">${s.blank} of ${s.waybills}</span>` : "0") : ""}</td><td>${s.id ? (s.compBad ? `<span class="pill warn">${s.compBad}</span>` : "0") : ""}</td><td class="small">${s.measKg ? esc(fmtComp(s.meas)) : ""}</td><td class="mono">${Math.round(s.processed)}</td><td class="mono">${Math.round(s.fiber)}</td><td class="mono">${s.processed ? r1(100 * s.fiber / s.processed) + "%" : ""}</td></tr>`;
    }).join("")}</table>`;
  }
  function pick(e) { const t = e.target.closest("[data-lot]"); if (t) { SEL = t.getAttribute("data-lot"); render(); } }
  window.addEventListener("DOMContentLoaded", () => {
    $("rst-ta").value = JSON.stringify(DATA, null, 1);
    ["rst-wt", "rst-pure"].forEach((id) => ($(id).oninput = render));
    $("rst-lot").onchange = () => { SEL = $("rst-lot").value; render(); };
    $("rst-graph").onclick = pick; $("rst-untr").onclick = pick;
    $("rst-go").onclick = () => {
      try { const d = JSON.parse($("rst-ta").value); for (const k of ["suppliers", "notes", "receipts", "batches", "runs", "lots"]) if (!Array.isArray(d[k])) throw new Error(`"${k}" must be a list`); DATA = d; render(); $("rst-msg").textContent = "Checks re-run on your edited records."; }
      catch (err) { $("rst-msg").textContent = "Could not use these records: " + err.message; }
    };
    $("rst-reset").onclick = () => { DATA = JSON.parse(JSON.stringify(DEFAULT)); $("rst-ta").value = JSON.stringify(DATA, null, 1); $("rst-msg").textContent = "Synthetic records restored."; render(); };
    $("rst-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ note: "Synthetic textile delivery and processing records with planted problems", records: DATA }, null, 2)], { type: "application/json" })); a.download = "rester-traceability-records.json"; a.click(); };
    render();
  });
})();
