/* Home test result checks (demo). Reads a lab result file, kit records and orders as CSV, and flags results outside
   plausible ranges, unit mismatches (converting where the factor is standard), samples past their stability window,
   timestamps out of order and kits linked to the wrong order, then writes a per-batch report. The files are generated
   with a seeded generator and twelve known problems are planted, so the checks are scored against them. Patients,
   kits, orders, plausibility limits and stability windows are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // Conversions are the standard ones; plausibility limits and stability windows are invented for this sample.
  const ANALYTES = {
    HBA1C: { name: "HbA1c", unit: "mmol/mol", lo: 15, hi: 200, stab: 168, alt: { "%": (x) => (x - 2.15) * 10.929 }, gen: [32, 48], dp: 0 },
    TC: { name: "Total cholesterol", unit: "mmol/L", lo: 1, hi: 20, stab: 72, alt: { "mg/dL": (x) => x / 38.67 }, gen: [3.8, 6.5], dp: 1 },
    VITD: { name: "Vitamin D (25-OH)", unit: "nmol/L", lo: 5, hi: 400, stab: 120, alt: { "ng/mL": (x) => x * 2.496 }, gen: [30, 110], dp: 0 },
    TSH: { name: "TSH", unit: "mIU/L", lo: 0.01, hi: 100, stab: 96, alt: {}, gen: [0.6, 3.8], dp: 2 },
  };
  const KIT_TYPES = { "Diabetes check": ["HBA1C"], "Heart check": ["TC"], "Vitamin D": ["VITD"], Thyroid: ["TSH"], Wellness: ["HBA1C", "TC", "VITD"] };
  const pad = (n) => String(n).padStart(2, "0");
  const ts = (h) => { const d = new Date(Date.UTC(2026, 10, 20) + h * 3600e3); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
  const hrs = (s) => { const m = String(s).match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/); return m ? (Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) - Date.UTC(2026, 10, 20)) / 3600e3 : NaN; };
  // Generate 30 kits in 3 lab batches, then plant known problems. SEEDED maps "kit|analyte" to the expected check.
  function generate() {
    const r = rng(20261201), types = Object.keys(KIT_TYPES), kits = [], orders = [], res = [];
    for (let i = 0; i < 30; i++) {
      const type = types[i % types.length], kit = `K9-${10001 + i}`, order = `O9-${5001 + i}`, pt = `PT-9${String(4100 + i * 7)}`, by = 1950 + Math.floor(r() * 50);
      const disp = Math.floor(r() * 48), coll = disp + 24 + Math.floor(r() * 48) + r(), recv = coll + 18 + r() * 40;
      kits.push({ kit_id: kit, order_id: order, kit_type: type, dispatched: ts(disp) });
      orders.push({ order_id: order, patient_ref: pt, birth_year: by, kit_type: type });
      for (const a of KIT_TYPES[type]) { const A = ANALYTES[a]; res.push({ batch: `B9-${1201 + Math.floor(i / 10)}`, kit_id: kit, analyte: a, value: (A.gen[0] + r() * (A.gen[1] - A.gen[0])).toFixed(A.dp), unit: A.unit, collected_at: ts(coll), received_at: ts(recv), patient_ref: pt, birth_year: by }); }
    }
    const row = (kit, a) => res.find((x) => x.kit_id === kit && x.analyte === a), SEEDED = {};
    const plant = (kit, a, check, f) => { f(row(kit, a)); SEEDED[kit + "|" + a] = check; };
    plant("K9-10002", "TC", "unit", (x) => (x.value = "198")); // mg/dL figure written with mmol/L
    plant("K9-10003", "VITD", "unit", (x) => { x.value = "31"; x.unit = "ng/mL"; });
    plant("K9-10005", "HBA1C", "unit", (x) => { x.value = "6.1"; x.unit = "%"; });
    plant("K9-10009", "TSH", "range", (x) => (x.value = "0.002"));
    plant("K9-10011", "HBA1C", "range", (x) => (x.value = "260"));
    plant("K9-10012", "TC", "stability", (x) => (x.received_at = ts(hrs(x.collected_at) + 96)));
    plant("K9-10013", "VITD", "stability", (x) => (x.received_at = ts(hrs(x.collected_at) + 130)));
    plant("K9-10016", "HBA1C", "wrong order", (x) => { x.patient_ref = "PT-94282"; });
    plant("K9-10019", "TSH", "wrong order", (x) => { x.analyte = "HBA1C"; x.value = "41"; x.unit = "mmol/mol"; });
    SEEDED["K9-10019|HBA1C"] = SEEDED["K9-10019|TSH"]; delete SEEDED["K9-10019|TSH"];
    plant("K9-10022", "TC", "unknown kit", (x) => (x.kit_id = "K9-19022"));
    SEEDED["K9-19022|TC"] = SEEDED["K9-10022|TC"]; delete SEEDED["K9-10022|TC"];
    plant("K9-10024", "TSH", "time order", (x) => (x.collected_at = ts(hrs(kits[23].dispatched) - 20)));
    plant("K9-10030", "VITD", "wrong order", (x) => (x.birth_year = x.birth_year + 10));
    // Near misses that must NOT be flagged: inside the window by minutes, and values near (not past) the limits.
    row("K9-10007", "TC").received_at = ts(hrs(row("K9-10007", "TC").collected_at) + 71.75);
    row("K9-10029", "TSH").value = "0.02"; row("K9-10025", "HBA1C").value = "16";
    const csv = (rows) => { const k = Object.keys(rows[0]); return [k.join(",")].concat(rows.map((o) => k.map((x) => o[x]).join(","))).join("\n"); };
    return { results: csv(res), kits: csv(kits), orders: csv(orders), SEEDED };
  }
  const parse = (t) => { const ls = String(t).trim().split(/\r?\n/).filter(Boolean); const h = ls[0].split(",").map((x) => x.trim()); return ls.slice(1).map((l) => { const v = l.split(","); return Object.fromEntries(h.map((k, i) => [k, (v[i] || "").trim()])); }); };
  function check(files) {
    const R = parse(files.results), K = parse(files.kits), O = parse(files.orders);
    const kitBy = {}, dupKits = new Set(); K.forEach((k) => { if (kitBy[k.kit_id]) dupKits.add(k.kit_id); kitBy[k.kit_id] = k; });
    const ordBy = Object.fromEntries(O.map((o) => [o.order_id, o]));
    const rows = R.map((x) => {
      const issues = [], A = ANALYTES[x.analyte], k = kitBy[x.kit_id], o = k && ordBy[k.order_id]; let v = parseFloat(x.value), shown = null;
      if (!k) issues.push(["unknown kit", `kit ${x.kit_id} is not in the kit records`]);
      else {
        if (dupKits.has(x.kit_id)) issues.push(["wrong order", `kit ${x.kit_id} is registered to more than one order`]);
        if (!o) issues.push(["wrong order", `order ${k.order_id} not found`]);
        else {
          if (o.patient_ref !== x.patient_ref) issues.push(["wrong order", `lab file says ${x.patient_ref}, order ${o.order_id} is for ${o.patient_ref}`]);
          if (String(o.birth_year) !== String(x.birth_year)) issues.push(["wrong order", `birth year ${x.birth_year} on the sample, ${o.birth_year} on the order`]);
          if (o.kit_type !== k.kit_type) issues.push(["wrong order", `kit is a ${k.kit_type}, order is for ${o.kit_type}`]);
        }
        if (A && KIT_TYPES[k.kit_type] && !KIT_TYPES[k.kit_type].includes(x.analyte)) issues.push(["wrong order", `${A.name} is not part of a ${k.kit_type} kit`]);
      }
      if (!A) issues.push(["unit", `unknown analyte ${x.analyte}`]);
      else {
        if (x.unit !== A.unit) {
          if (A.alt[x.unit]) { v = A.alt[x.unit](v); shown = `${x.value} ${x.unit} is ${v.toFixed(A.dp)} ${A.unit}`; issues.push(["unit", `reported in ${x.unit}; ${shown}`]); }
          else issues.push(["unit", `unit ${x.unit} not recognised for ${A.name}`]);
        } else if ((v < A.lo || v > A.hi) && Object.entries(A.alt).some(([u, f]) => { const c = f(v); if (c >= A.lo && c <= A.hi) { shown = `${x.value} looks like ${u} (${c.toFixed(A.dp)} ${A.unit})`; return true; } return false; })) {
          issues.push(["unit", `${shown}, but the file says ${A.unit}`]); v = NaN;
        }
        if (!isNaN(v) && (v < A.lo || v > A.hi)) issues.push(["range", `${+v.toPrecision(4)} ${A.unit} is outside the plausible ${A.lo} to ${A.hi}`]);
        const c = hrs(x.collected_at), rc = hrs(x.received_at), age = rc - c;
        if (isNaN(c) || isNaN(rc)) issues.push(["time order", "timestamp missing or unreadable"]);
        else if (age < 0) issues.push(["time order", "received before it was collected"]);
        else if (age > A.stab) issues.push(["stability", `${age.toFixed(1)} h from collection to receipt; ${A.name} is stable for ${A.stab} h`]);
        if (k && hrs(x.collected_at) < hrs(k.dispatched)) issues.push(["time order", `collected ${x.collected_at}, before the kit was dispatched ${k.dispatched}`]);
      }
      return { x, issues };
    });
    const batches = [...new Set(rows.map((r) => r.x.batch))].map((b) => { const xs = rows.filter((r) => r.x.batch === b); const by = {}; xs.forEach((r) => [...new Set(r.issues.map((i) => i[0]))].forEach((t) => (by[t] = (by[t] || 0) + 1))); return { b, n: xs.length, held: xs.filter((r) => r.issues.length).length, by }; });
    return { rows, batches };
  }
  function evaluate(rep, SEEDED) {
    const key = (r) => r.x.kit_id + "|" + r.x.analyte; const found = [], missed = [], wrongKind = [], extra = [];
    for (const [k, kind] of Object.entries(SEEDED)) { const r = rep.rows.find((y) => key(y) === k); if (!r || !r.issues.length) missed.push(k); else if (!r.issues.some((i) => i[0] === kind)) wrongKind.push(k); else found.push(k); }
    rep.rows.forEach((r) => { if (r.issues.length && !SEEDED[key(r)]) extra.push(key(r)); });
    return { found, missed, wrongKind, extra, n: Object.keys(SEEDED).length };
  }
  const COL = { "unit": "#2f5bea", range: "#b3261e", stability: "#8a5a00", "wrong order": "#a15fb0", "unknown kit": "#5d6170", "time order": "#c08a2c" };
  function render(rep, ev) {
    const total = rep.rows.length, held = rep.rows.filter((r) => r.issues.length).length;
    return `<div class="grid3" style="margin-top:14px">
      <div class="card"><div class="label">Ready to release</div><div class="stat">${total - held}<small> of ${total} results</small></div><div class="note">${held} held for review</div></div>
      <div class="card"><div class="label">Planted problems found</div><div class="stat" style="color:${ev.missed.length || ev.wrongKind.length ? "var(--bad)" : "var(--good)"}">${ev.found.length}/${ev.n}</div><div class="note">${ev.missed.length} missed · ${ev.wrongKind.length} flagged for the wrong reason${ev.missed.length ? ": " + ev.missed.join(", ") : ""}</div></div>
      <div class="card"><div class="label">Flags on other rows</div><div class="stat" style="color:${ev.extra.length ? "var(--warn)" : "var(--good)"}">${ev.extra.length}</div><div class="note">${ev.extra.length ? esc(ev.extra.join(", ")) : "Near misses (71.75 h of a 72 h window, values just inside the limits) pass."}</div></div></div>
      <div class="label" style="margin-top:18px">Per-batch report</div>
      <div class="tablewrap"><table><tr><th>Batch</th><th>Results</th><th>Ready</th><th>Held</th><th>Held by reason</th></tr>${rep.batches.map((b) => `<tr><td class="mono">${esc(b.b)}</td><td class="mono">${b.n}</td><td class="mono">${b.n - b.held}</td><td class="mono">${b.held}</td><td><div class="bar" style="display:flex;margin:4px 0">${Object.entries(b.by).map(([t, c]) => `<span title="${esc(t)}" style="width:${(100 * c) / b.n}%;background:${COL[t] || "#888"}"></span>`).join("")}</div><span class="small">${Object.entries(b.by).map(([t, c]) => `${esc(t)} ${c}`).join(" · ") || "none"}</span></td></tr>`).join("")}</table></div>
      <div class="label" style="margin-top:18px">Held results</div>
      ${rep.rows.filter((r) => r.issues.length).map((r) => `<div class="case fail"><div class="meta">${esc(r.x.batch)} · ${esc(r.x.kit_id)} · ${esc(r.x.analyte)} · ${esc(r.x.value)} ${esc(r.x.unit)}</div>${r.issues.map((i) => `<div class="small"><span class="pill bad" style="background:#fff;border:1px solid ${COL[i[0]] || "#888"};color:${COL[i[0]] || "#888"}">${esc(i[0])}</span> ${esc(i[1])}</div>`).join("")}</div>`).join("")}`;
  }
  const reportCsv = (rep) => ["batch,kit_id,analyte,value,unit,status,reasons"].concat(rep.rows.map((r) => [r.x.batch, r.x.kit_id, r.x.analyte, r.x.value, r.x.unit, r.issues.length ? "hold" : "ready", `"${r.issues.map((i) => i[0] + ": " + i[1]).join("; ").replace(/"/g, '""')}"`].join(","))).join("\n");
  window.addEventListener("DOMContentLoaded", () => {
    const G = generate(), ids = { results: "pk-res", kits: "pk-kits", orders: "pk-ord" }, out = document.getElementById("pk-out");
    const reset = () => Object.entries(ids).forEach(([k, id]) => (document.getElementById(id).value = G[k]));
    let last = null;
    const run = () => { try { const files = Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, document.getElementById(id).value])); last = check(files); out.innerHTML = render(last, evaluate(last, G.SEEDED)); } catch (e) { out.innerHTML = `<p class="err">Could not read the files: ${esc(e.message)}</p>`; } };
    document.getElementById("pk-limits").innerHTML = `<div class="tablewrap"><table><tr><th>Analyte</th><th>Unit</th><th>Plausible range</th><th>Stable for</th><th>Converts from</th></tr>${Object.entries(ANALYTES).map(([k, a]) => `<tr><td><span class="mono">${k}</span> ${esc(a.name)}</td><td>${esc(a.unit)}</td><td>${a.lo} to ${a.hi}</td><td>${a.stab} h</td><td class="small">${Object.keys(a.alt).map(esc).join(", ") || "none"}</td></tr>`).join("")}</table></div>`;
    document.getElementById("pk-run").onclick = run;
    document.getElementById("pk-reset").onclick = () => { reset(); run(); };
    document.getElementById("pk-dl").onclick = () => { if (!last) run(); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([reportCsv(last)], { type: "text/csv" })); a.download = "physikit-batch-report.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    reset(); run();
  });
})();
