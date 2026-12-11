/* Equipment datasheet extraction test set (demo). Synthetic transformer and inverter datasheets and submittals,
   digital and scanned, with the traps that cause misreads (MVA vs kVA, inches, OCR errors, dual cooling ratings,
   kW vs kVA, a cover sheet that repeats the specified values). The correct ratings for each are scored field by
   field with the shared scorer, then every document is checked against a synthetic project spec to show which real
   mismatches a release would hide and which false ones it would raise. Manufacturers, models and the spec are
   invented; model numbers start with 9. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const doc = (head, lines, scan) => `<div class="vl-doc${scan ? " scan" : ""}"><div class="vl-h">${head}${scan ? ' <span class="pill warn">scanned</span>' : ' <span class="pill info">digital</span>'}</div>${lines.map((l) => `<div>${l}</div>`).join("")}</div>`;
  const XF = "transformer", INV = "inverter";
  const CASES = [
    { id: "D01", kind: XF, title: "Pad-mount transformer datasheet", tags: ["transformer", "clean"],
      doc: doc("Northwind Electric (synthetic) · Model 9PM-2500", ["Rating: 2500 kVA, 60 Hz, KNAN", "Primary: 34.5 kV delta · Secondary: 480Y/277 V", "Impedance: 5.75 %", "Dimensions (L x W x H): 2286 x 2210 x 1956 mm"]),
      expected: { kva: 2500, primary_kv: 34.5, secondary_v: "480Y/277", impedance_pct: 5.75, length_mm: 2286, width_mm: 2210, height_mm: 1956 } },
    { id: "D02", kind: XF, title: "Rating in MVA, dimensions in inches", tags: ["transformer", "units"],
      doc: doc("Harbor Transformer Co. (synthetic) · 9HT-25", ["Capacity 2.5 MVA", "HV 34.5 kV · LV 480Y/277 V", "%Z 5.80", "Outline: 90 in long, 87 in wide, 77 in high"]),
      expected: { kva: 2500, primary_kv: 34.5, secondary_v: "480Y/277", impedance_pct: 5.8, length_mm: 2286, width_mm: 2210, height_mm: 1956 },
      why: "2.5 MVA is 2500 kVA; 90 in is 2286 mm." },
    { id: "D03", kind: XF, title: "Scanned datasheet with OCR errors", tags: ["transformer", "scan"],
      doc: doc("BALTIC POWER (synthetic) · TYPE 9BP 2500", ["RATED POWER 25OO kVA", "PRIMARY 34,5 kV / SECONDARY 480Y/277 V", "IMPEDANCE 5.7S %", "DIM. 2300 x 2200 x 1990 mm"], true),
      expected: { kva: 2500, primary_kv: 34.5, secondary_v: "480Y/277", impedance_pct: 5.75, length_mm: 2300, width_mm: 2200, height_mm: 1990 },
      why: "Letter O for zero, S for 5, and a decimal comma." },
    { id: "D04", kind: XF, title: "Two cooling ratings on one line", tags: ["transformer", "dual rating"],
      doc: doc("Northwind Electric (synthetic) · Model 9PM-2500F", ["Rating: 2500/2800 kVA ONAN/ONAF", "Primary 34.5 kV · Secondary 480Y/277 V", "Impedance at 2500 kVA base: 5.70 %", "2290 x 2210 x 2010 mm"]),
      expected: { kva: 2500, primary_kv: 34.5, secondary_v: "480Y/277", impedance_pct: 5.7, length_mm: 2290, width_mm: 2210, height_mm: 2010 },
      why: "The base rating is the self-cooled one; the fan rating is not what the spec asks for." },
    { id: "D05", kind: XF, title: "Submittal with low impedance", tags: ["transformer", "submittal"],
      doc: doc("Submittal 9-014 · Harbor Transformer Co. (synthetic) 9HT-25L", ["2500 kVA · 34.5 kV / 480Y/277 V", "Impedance 4.90 %", "2250 x 2180 x 1940 mm"]),
      expected: { kva: 2500, primary_kv: 34.5, secondary_v: "480Y/277", impedance_pct: 4.9, length_mm: 2250, width_mm: 2180, height_mm: 1940 } },
    { id: "D06", kind: XF, title: "Secondary written phase-first, tall unit", tags: ["transformer", "notation"],
      doc: doc("Ostrander Magnetics (synthetic) · 9OM-2.5K", ["2500 kVA", "Primary 34.5 kV · Secondary 277/480Y V", "Z = 5.75 %", "L 2350 · W 2250 · H 2350 mm"]),
      expected: { kva: 2500, primary_kv: 34.5, secondary_v: "480Y/277", impedance_pct: 5.75, length_mm: 2350, width_mm: 2250, height_mm: 2350 },
      why: "277/480Y and 480Y/277 are the same winding; the scorer expects one form." },
    { id: "D07", kind: XF, title: "Submittal cover sheet: specified vs offered", tags: ["transformer", "submittal", "cover sheet"],
      doc: doc("Submittal 9-022 · Compliance table", ["<table><tr><th>Item</th><th>Specified</th><th>Offered</th></tr><tr><td>Rating</td><td>2500 kVA</td><td>2500 kVA</td></tr><tr><td>Voltages</td><td>34.5 kV / 480Y/277 V</td><td>34.5 kV / 480Y/277 V</td></tr><tr><td>Impedance</td><td>5.75 %</td><td>6.50 %</td></tr><tr><td>L x W x H</td><td>max 2400 x 2300 x 2200 mm</td><td>2380 x 2280 x 2100 mm</td></tr></table>"]),
      expected: { kva: 2500, primary_kv: 34.5, secondary_v: "480Y/277", impedance_pct: 6.5, length_mm: 2380, width_mm: 2280, height_mm: 2100 },
      why: "The specified column repeats the spec. Reading it hides the real difference." },
    { id: "D08", kind: INV, title: "Inverter skid, ratings at two temperatures", tags: ["inverter", "temperature derating"],
      doc: doc("Sunfield Power (synthetic) · 9SF-3600 skid", ["Rated AC power: 3,600 kVA @ 35 °C; 3,240 kVA @ 50 °C", "Nominal AC voltage: 600 V", "Max. DC input voltage: 1500 V", "Enclosure: 6058 x 2438 x 2896 mm (20 ft high cube)"]),
      expected: { kva: 3600, ac_v: 600, max_dc_v: 1500, length_mm: 6058, width_mm: 2438, height_mm: 2896 } },
    { id: "D09", kind: INV, title: "Scanned inverter sheet, different AC voltage", tags: ["inverter", "scan"],
      doc: doc("KESTREL DRIVES (synthetic) · 9KD-3.6", ["AC OUTPUT 3600 kVA @ 35 °C", "AC VOLTAGE 630 V", "MAX. DC VOLTAGE 15OO V", "6058 x 2438 x 2896 mm"], true),
      expected: { kva: 3600, ac_v: 630, max_dc_v: 1500, length_mm: 6058, width_mm: 2438, height_mm: 2896 } },
    { id: "D10", kind: INV, title: "kW listed before kVA", tags: ["inverter", "units"],
      doc: doc("Sunfield Power (synthetic) · 9SF-3600B", ["Rated output: 3,420 kW (cos φ 0.95)", "Apparent power: 3,600 kVA @ 35 °C", "AC voltage 600 V · Max DC 1500 V", "6058 x 2438 x 2896 mm"]),
      expected: { kva: 3600, ac_v: 600, max_dc_v: 1500, length_mm: 6058, width_mm: 2438, height_mm: 2896 },
      why: "3,420 kW is active power at power factor 0.95; the apparent power rating is 3,600 kVA." },
  ];
  const FIELDS = [
    { key: "kva", label: "Rating (kVA)", type: "num", tol: 0.5, critical: true },
    { key: "primary_kv", label: "Primary (kV)", type: "num", tol: 0.01 },
    { key: "secondary_v", label: "Secondary (LL-Y/LN)", type: "text" },
    { key: "impedance_pct", label: "Impedance (%)", type: "num", tol: 0.005, critical: true },
    { key: "ac_v", label: "AC voltage (V)", type: "num", tol: 0.5 },
    { key: "max_dc_v", label: "Max DC voltage (V)", type: "num", tol: 0.5 },
    { key: "length_mm", label: "Length (mm)", type: "num", tol: 5 },
    { key: "width_mm", label: "Width (mm)", type: "num", tol: 5 },
    { key: "height_mm", label: "Height (mm)", type: "num", tol: 5 },
  ];
  // Synthetic project spec. Impedance tolerance of ±7.5% of the specified value is this spec's own rule.
  const SPEC = {
    [XF]: [
      { key: "kva", label: "Rating 2500 kVA", ok: (v) => Math.abs(v - 2500) < 0.5 },
      { key: "primary_kv", label: "Primary 34.5 kV", ok: (v) => Math.abs(v - 34.5) < 0.01 },
      { key: "secondary_v", label: "Secondary 480Y/277 V", ok: (v) => String(v).toUpperCase().replace(/\s|V$/g, "") === "480Y/277" },
      { key: "impedance_pct", label: "Impedance 5.75 % ±7.5 % (5.32 to 6.18)", ok: (v) => v >= 5.75 * 0.925 - 1e-9 && v <= 5.75 * 1.075 + 1e-9 },
      { key: "length_mm", label: "Length at most 2400 mm", ok: (v) => v <= 2400 }, { key: "width_mm", label: "Width at most 2300 mm", ok: (v) => v <= 2300 }, { key: "height_mm", label: "Height at most 2200 mm", ok: (v) => v <= 2200 },
    ],
    [INV]: [
      { key: "kva", label: "At least 3600 kVA at 35 °C", ok: (v) => v >= 3600 - 0.5 },
      { key: "ac_v", label: "AC voltage 600 V", ok: (v) => Math.abs(v - 600) < 0.5 },
      { key: "max_dc_v", label: "Max DC at least 1500 V", ok: (v) => v >= 1500 },
      { key: "length_mm", label: "Fits a 6100 x 2500 x 2900 mm pad", ok: (v) => v <= 6100 }, { key: "width_mm", label: "Width at most 2500 mm", ok: (v) => v <= 2500 }, { key: "height_mm", label: "Height at most 2900 mm", ok: (v) => v <= 2900 },
    ],
  };
  const specFlags = (kind, vals) => SPEC[kind].filter((r) => vals && vals[r.key] !== undefined && vals[r.key] !== "" && !r.ok(typeof vals[r.key] === "string" && r.key !== "secondary_v" ? parseFloat(String(vals[r.key]).replace(",", ".")) : vals[r.key])).map((r) => r.label);
  function specCheck(release) {
    return CASES.map((c) => {
      const truth = specFlags(c.kind, c.expected), got = specFlags(c.kind, release[c.id]);
      return { c, truth, got, missed: truth.filter((x) => !got.includes(x)), falseFlags: got.filter((x) => !truth.includes(x)) };
    });
  }

  const R1 = Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  Object.assign(R1.D02, { kva: 2.5, length_mm: 90, width_mm: 87, height_mm: 77 });
  Object.assign(R1.D03, { primary_kv: 345, impedance_pct: 5.7 });
  Object.assign(R1.D04, { kva: 2800 });
  Object.assign(R1.D06, { secondary_v: "277/480Y" });
  Object.assign(R1.D07, { impedance_pct: 5.75, length_mm: 2400, width_mm: 2300, height_mm: 2200 });
  Object.assign(R1.D09, { max_dc_v: 150 });
  Object.assign(R1.D10, { kva: 3420 });
  const R2 = Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  Object.assign(R2.D07, { impedance_pct: 5.75 });
  Object.assign(R2.D08, { kva: 3240 });
  const RELEASES = { "Extractor v1 (synthetic)": R1, "Extractor v2 (synthetic)": R2 };

  window.addEventListener("DOMContentLoaded", () => {
    ReleaseScorer.mount({ mount: "vl-scorer", slug: "vela-datasheets", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b>${c.doc}`, criticalLabel: "Wrong rating or impedance", criticalNote: "kVA and impedance drive protection settings and the spec check." });
    const $ = (id) => document.getElementById(id), names = Object.keys(RELEASES); let cur = names[1];
    $("vl-spec").innerHTML = `<div class="small">${Object.entries(SPEC).map(([k, rs]) => `<b>${k}</b>: ${rs.map((r) => esc(r.label)).join(" · ")}`).join("<br>")}</div>`;
    const tabs = () => { $("vl-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join(""); $("vl-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; tabs(); show(); })); };
    function show() {
      const rows = specCheck(RELEASES[cur]), real = rows.reduce((s, r) => s + r.truth.length, 0), missed = rows.reduce((s, r) => s + r.missed.length, 0), ff = rows.reduce((s, r) => s + r.falseFlags.length, 0);
      $("vl-check").innerHTML = `<div class="grid3"><div class="card"><div class="label">Real mismatches caught</div><div class="stat">${real - missed}/${real}</div></div><div class="card"><div class="label">Real mismatches hidden</div><div class="stat" style="color:${missed ? "var(--bad)" : "var(--good)"}">${missed}</div><div class="note">The submittal would be approved with the problem in it.</div></div><div class="card"><div class="label">False flags from misreads</div><div class="stat">${ff}</div><div class="note">Each one is a query to a vendor that was not needed.</div></div></div>
        <div class="tablewrap" style="margin-top:12px"><table><tr><th>Document</th><th>Real mismatch (from the correct values)</th><th>This release</th></tr>${rows.map((r) => `<tr><td>${r.c.id} <span class="small">${esc(r.c.title)}</span></td><td class="small">${r.truth.length ? r.truth.map((x) => `<span class="pill warn">${esc(x)}</span>`).join(" ") : '<span class="note">none</span>'}</td><td class="small">${r.missed.map((x) => `<span class="pill bad">hidden: ${esc(x)}</span>`).join(" ")} ${r.falseFlags.map((x) => `<span class="pill bad">false flag: ${esc(x)}</span>`).join(" ")}${!r.missed.length && !r.falseFlags.length ? '<span class="pill good">same as truth</span>' : ""}</td></tr>`).join("")}</table></div>`;
    }
    tabs(); show();
  });
})();
