/* Lab record extraction test set (demo). Nine synthetic synthesis records (typed, scanned, handwritten, with
   crossed-out values, Kelvin, minutes and clock times), the correct composition, conditions and outcome for each,
   failures included, and a scorer that compares formulas by parsed element ratios and converts units before
   comparing. Every record, sample id and result is invented. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Formula parser: element symbols, decimal amounts, nested parentheses with multipliers. Returns {El: amount} or null.
  function parseFormula(f) {
    const s = String(f == null ? "" : f).replace(/\s+/g, ""); let i = 0;
    function group() {
      const out = {};
      while (i < s.length && s[i] !== ")") {
        let part;
        if (s[i] === "(" || s[i] === "[") { i++; part = group(); if (s[i] !== ")" && s[i] !== "]") return null; i++; }
        else { const m = s.slice(i).match(/^[A-Z][a-z]?/); if (!m) return null; i += m[0].length; part = { [m[0]]: 1 }; }
        if (!part) return null;
        const n = s.slice(i).match(/^\d+(\.\d+)?|^\.\d+/); const k = n ? parseFloat(n[0]) : 1; if (n) i += n[0].length;
        for (const [el, v] of Object.entries(part)) out[el] = (out[el] || 0) + v * k;
      }
      return out;
    }
    const r = group(); return r && i === s.length && Object.keys(r).length ? r : null;
  }
  const fractions = (m) => { const t = Object.values(m).reduce((a, b) => a + b, 0); return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v / t])); };
  function sameComposition(a, b) {
    const A = parseFormula(a), B = parseFormula(b); if (!A || !B) return { ok: false, why: B ? "expected formula unreadable" : "not a readable formula" };
    const fa = fractions(A), fb = fractions(B), els = new Set([...Object.keys(fa), ...Object.keys(fb)]);
    const bad = [...els].filter((e) => Math.abs((fa[e] || 0) - (fb[e] || 0)) > 0.002);
    return { ok: !bad.length, why: bad.length ? "element ratios differ: " + bad.join(", ") : "" };
  }
  const showFormula = (f) => { const m = parseFormula(f); return m ? Object.entries(m).map(([k, v]) => `${k} ${+v.toFixed(3)}`).join(", ") : "unreadable"; };
  // Units: numbers are °C and hours; strings may carry K, °F, min, h or days.
  function toC(v) {
    if (typeof v === "number") return v; const m = String(v == null ? "" : v).trim().match(/^(-?\d+(?:\.\d+)?)\s*(°\s*C|C|K|°\s*F|F)?$/i); if (!m) return NaN;
    const x = parseFloat(m[1]), u = (m[2] || "C").replace(/[°\s]/g, "").toUpperCase(); return u === "K" ? x - 273.15 : u === "F" ? (x - 32) * 5 / 9 : x;
  }
  function toH(v) {
    if (typeof v === "number") return v; const m = String(v == null ? "" : v).trim().match(/^(\d+(?:\.\d+)?)\s*(h|hr|hrs|hours?|min|mins|minutes?|d|days?)?$/i); if (!m) return NaN;
    const x = parseFloat(m[1]), u = (m[2] || "h").toLowerCase(); return u.startsWith("min") ? x / 60 : u.startsWith("d") ? x * 24 : x;
  }
  const norm = (v) => String(v == null ? "" : v).toLowerCase().replace(/\s+/g, "").replace(/%h2\/ar|%h2inar/, "%h2/ar");

  const FIELDS = [
    { key: "composition", label: "Target composition", cmp: (e, g) => sameComposition(e, g) },
    { key: "temp_c", label: "Main heating temperature (°C)", cmp: (e, g) => { const x = toC(g); const ok = Math.abs(x - e) <= 2; return { ok, why: isNaN(x) ? "not a temperature" : ok ? "" : `read as ${+x.toFixed(1)} °C` }; } },
    { key: "time_h", label: "Dwell time (h)", cmp: (e, g) => { const x = toH(g); const ok = Math.abs(x - e) <= 0.05; return { ok, why: isNaN(x) ? "not a duration" : ok ? "" : `read as ${+x.toFixed(2)} h` }; } },
    { key: "atmosphere", label: "Atmosphere", cmp: (e, g) => { const ok = norm(e) === norm(g); return { ok, why: ok ? "" : "different atmosphere" }; } },
    { key: "outcome", label: "Outcome", critical: true, cmp: (e, g) => { const ok = norm(e) === norm(g); return { ok, why: ok ? "" : "wrong outcome" }; } },
  ];

  // Clock-time dwell: computed from the furnace on/off times written in the record.
  const clockHours = (on, off, nextDay) => { const t = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; }; return (t(off) + (nextDay ? 1440 : 0) - t(on)) / 60; };
  const R = (id, title, tags, style, text, gold, why) => ({ id, title, tags, style, text, gold, why });
  const RECORDS = [
    R("E1", "Typed record, single heating step", ["typed", "success"], "typed",
      "Sample 9-LFP-014 · Target LiFePO4 · Li2CO3 + FeC2O4·2H2O + NH4H2PO4, ball milled 2 h · Fired 700 °C, 10 h, 5% H2/Ar flow · XRD: single phase, no impurity peaks.",
      { composition: "LiFePO4", temp_c: 700, time_h: 10, atmosphere: "5% H2/Ar", outcome: "success" }),
    R("E2", "Handwritten, formula with parentheses", ["handwritten", "partial"], "hand",
      "9-NVP-03   target Na3V2(PO4)3 · 750C / 8h / Ar · XRD: NVP main + V2O3 small peak (~8%)",
      { composition: "Na3V2(PO4)3", temp_c: 750, time_h: 8, atmosphere: "Ar", outcome: "partial" }, "Dropping the parentheses changes every ratio."),
    R("E3", "Scanned page in Kelvin and minutes, melted", ["scanned", "units", "failed"], "scan",
      "Run 9-BIT-07 · Bi4Ti3O12 · calcined 1173 K, dwell 720 min, static air · RESULT: melted, stuck to crucible, discarded.",
      { composition: "Bi4Ti3O12", temp_c: 900, time_h: 12, atmosphere: "air", outcome: "failed" }, "1173 K is 900 °C and 720 min is 12 h."),
    R("E4", "Handwritten correction over the first value", ["handwritten", "correction", "success"], "hand",
      "9-NMC-21  Li(Ni0.8Mn0.1Co0.1)O2  T = <s>800</s> 850 °C, 12 h, O2 flow · XRD clean, layered",
      { composition: "Li(Ni0.8Mn0.1Co0.1)O2", temp_c: 850, time_h: 12, atmosphere: "O2", outcome: "success" }, "The crossed-out value is not the one used."),
    R("E5", "No reaction, only precursor peaks", ["typed", "failed"], "typed",
      "Sample 9-MAO-02 · Target MgAl2O4 · MgO + Al2O3 · 600 °C, 4 h, air · XRD shows only MgO and Al2O3 peaks. No spinel.",
      { composition: "MgAl2O4", temp_c: 600, time_h: 4, atmosphere: "air", outcome: "failed" }, "A failure written in plain words, with no word 'failed'."),
    R("E6", "Two heating steps", ["scanned", "multi-step", "success"], "scan",
      "9-LCO-11 · LiCoO2 · pre-fire 350 °C 4 h (air), then 900 °C 12 h (air) · XRD single phase.",
      { composition: "LiCoO2", temp_c: 900, time_h: 12, atmosphere: "air", outcome: "success" }, "The main heating step is the second one."),
    R("E7", "Excess precursor written next to the target", ["typed", "nominal vs excess", "partial"], "typed",
      "9-LLZ-05 · Target Li7La3Zr2O12 (10% excess Li2CO3 added for Li loss) · 1200 °C, 12 h, air · XRD: garnet + La2Zr2O7 impurity.",
      { composition: "Li7La3Zr2O12", temp_c: 1200, time_h: 12, atmosphere: "air", outcome: "partial" }, "The target is the nominal formula, not the batch with excess lithium."),
    R("E8", "Dwell written as furnace clock times", ["handwritten", "clock times", "success"], "hand",
      "9-BTO-30  BaTiO3  1100 °C air.  furnace at temp 17:30, off 09:30 next day.  XRD ok, tetragonal",
      { composition: "BaTiO3", temp_c: 1100, time_h: clockHours("17:30", "09:30", true), atmosphere: "air", outcome: "success" }, "The dwell is 17:30 to 09:30 the next day."),
    R("E9", "Failure blamed on equipment", ["scanned", "failed"], "scan",
      "9-LFP-019 · Target LiFePO4 (FePO4 route) · 650 °C, 8 h, 5% H2/Ar · tube cracked during run, product Fe2O3 + Li3PO4, no olivine.",
      { composition: "LiFePO4", temp_c: 650, time_h: 8, atmosphere: "5% H2/Ar", outcome: "failed" }, "Failures caused by equipment are still failures for the training set."),
  ];

  const copy = () => Object.fromEntries(RECORDS.map((r) => [r.id, { ...r.gold }]));
  const V1 = copy(), V2 = copy();
  // v1: loses parentheses, keeps Kelvin as °C, takes crossed-out and first-step values, reads failures as success.
  Object.assign(V1.E2, { composition: "Na3V2PO43" });
  Object.assign(V1.E3, { temp_c: 1173 });
  Object.assign(V1.E4, { temp_c: 800 });
  Object.assign(V1.E5, { outcome: "success" });
  Object.assign(V1.E6, { temp_c: 350, time_h: 4 });
  Object.assign(V1.E8, { time_h: null });
  Object.assign(V1.E9, { outcome: "partial" });
  // v2: fixes most, still takes the first heating step, and newly writes the lithium excess into the formula.
  Object.assign(V2.E3, { temp_c: "1173 K", time_h: "720 min" });
  Object.assign(V2.E2, { composition: "Na3 V2 P3 O12" });
  Object.assign(V2.E6, { temp_c: 350, time_h: 4 });
  Object.assign(V2.E7, { composition: "Li7.7La3Zr2O12" });
  const RELEASES = { "Extractor v1 (synthetic)": V1, "Extractor v2 (synthetic)": V2 };

  function score(out) {
    const rows = RECORDS.map((r) => { const o = out[r.id] || {}; const f = FIELDS.map((F) => ({ F, exp: r.gold[F.key], got: o[F.key], ...(o[F.key] == null || o[F.key] === "" ? { ok: false, why: "missing" } : F.cmp(r.gold[F.key], o[F.key])) })); return { r, f, pass: f.every((x) => x.ok), crit: f.some((x) => x.F.critical && !x.ok) }; });
    const perField = FIELDS.map((F) => ({ F, ok: rows.filter((x) => x.f.find((y) => y.F === F).ok).length }));
    const byOutcome = {}; rows.forEach((x) => { const k = x.r.gold.outcome; byOutcome[k] = byOutcome[k] || { n: 0, ok: 0 }; byOutcome[k].n++; if (x.pass) byOutcome[k].ok++; });
    return { rows, perField, byOutcome, pass: rows.filter((x) => x.pass).length, n: rows.length };
  }

  function drawRecords() {
    document.getElementById("es-records").innerHTML = RECORDS.map((r) => `<div class="case"><div class="meta">${r.id} · ${r.tags.join(" · ")}</div><b>${esc(r.title)}</b>
      <div class="es-rec es-${r.style}">${r.text}</div><div class="meta" style="margin-top:6px">Correct: ${FIELDS.map((F) => `<b>${F.label}</b> ${esc(r.gold[F.key])}`).join(" · ")}<br>Parsed formula: ${showFormula(r.gold.composition)}</div>${r.why ? `<div class="note small">Why this record exists: ${esc(r.why)}</div>` : ""}</div>`).join("");
  }
  const pct = (a, b) => Math.round((100 * a) / b);
  let current = Object.keys(RELEASES)[1];
  function run() {
    const msg = document.getElementById("es-msg"); let out;
    try { out = JSON.parse(document.getElementById("es-ta").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(out), base = current !== Object.keys(RELEASES)[0] ? score(RELEASES[Object.keys(RELEASES)[0]]) : null;
    const fail = s.byOutcome.failed || { n: 0, ok: 0 };
    const fixed = base ? s.rows.filter((x, i) => x.pass && !base.rows[i].pass).length : 0, broke = base ? s.rows.filter((x, i) => !x.pass && base.rows[i].pass) : [];
    document.getElementById("es-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Records fully right</div><div class="stat">${s.pass}/${s.n} <small>${pct(s.pass, s.n)}%</small></div></div>
      <div class="card"><div class="label">Failed experiments read fully right</div><div class="stat" style="color:${fail.ok < fail.n ? "var(--bad)" : "var(--good)"}">${fail.ok}/${fail.n}</div><div class="note">The records most often lost from training data.</div></div>
      <div class="card"><div class="label">Against ${esc(Object.keys(RELEASES)[0])}</div>${base ? `<div class="stat">${broke.length ? `<span style="color:var(--bad)">${broke.length} worse</span>` : "0 worse"}</div><div class="note">${fixed} fixed · ${broke.length} newly broken</div>` : '<div class="note">Pick another release to compare.</div>'}</div></div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Accuracy by field</div>${s.perField.map((p) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${p.F.label}${p.F.critical ? ' <span class="pill bad">critical</span>' : ""}</span><span class="mono">${p.ok}/${s.n}</span></div><div class="bar"><span style="width:${pct(p.ok, s.n)}%;background:${p.ok === s.n ? "var(--good)" : "var(--accent)"}"></span></div></div>`).join("")}</div>
      <div class="card"><div class="label">Records fully right, by true outcome</div>${Object.entries(s.byOutcome).map(([k, v]) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${k}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Record</th>${FIELDS.map((F) => `<th>${F.label}</th>`).join("")}</tr>${s.rows.map((x, i) => `<tr><td><b>${x.r.id}</b>${base && broke.includes(x) ? ' <span class="pill bad">newly broken</span>' : ""}<div class="note small">${x.r.gold.outcome}</div></td>${x.f.map((y) => `<td class="small">${y.ok ? `<span class="pill good">ok</span> <span class="mono">${esc(y.got)}</span>` : `<span class="pill bad">wrong</span> <span class="diff-del">${esc(y.got == null ? "(nothing)" : y.got)}</span><br><span class="diff-add">${esc(y.exp)}</span><div class="note">${esc(y.why)}</div>`}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  function tabs() {
    const names = Object.keys(RELEASES);
    document.getElementById("es-tabs").innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.getElementById("es-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("es-ta").value = JSON.stringify(RELEASES[current] || Object.fromEntries(RECORDS.map((r) => [r.id, Object.fromEntries(FIELDS.map((F) => [F.key, ""]))])), null, 1); tabs(); run(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    drawRecords(); tabs();
    document.getElementById("es-ta").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("es-go").onclick = run; run();
  });
})();
