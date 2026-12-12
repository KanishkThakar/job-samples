/* Supplier feed mapping test set (demo). Three synthetic supplier feeds of fasteners with metric and inch sizes,
   abbreviations, missing fields and duplicates; the correct taxonomy node, size in mm, material and duplicate link for
   every row, computed from the true product behind it; and two versions of a small mapper, run live and scored per field.
   Suppliers, SKUs and products are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const IN = 25.4;                                 // mm per inch, exact
  const GAUGE = { 8: 0.164, 10: 0.19 };            // inch diameter of #8 and #10 screw sizes
  const NODES = { bolt: "Fasteners > Bolts > Hex bolts", wood: "Fasteners > Screws > Wood screws", mach: "Fasteners > Screws > Machine screws", nut: "Fasteners > Nuts > Hex nuts", washer: "Fasteners > Washers > Flat washers", anchor: "Fasteners > Anchors > Wedge anchors" };
  const MAT = { s304: "stainless 304", s316: "stainless 316", zinc: "zinc-plated steel", brass: "brass" };
  // The true products (sizes as stated by the maker, in their own unit).
  const P = {
    p1: { node: "bolt", d: [8, "mm"], l: [40, "mm"], m: "s304" }, p2: { node: "bolt", d: [5 / 16, "in"], l: [1.5, "in"], m: "s304" },
    p3: { node: "bolt", d: [10, "mm"], l: [60, "mm"], m: "zinc" }, p4: { node: "wood", d: [GAUGE[8], "in"], l: [1.25, "in"], m: "zinc" },
    p5: { node: "wood", d: [4, "mm"], l: [30, "mm"], m: "brass" }, p6: { node: "mach", d: [GAUGE[10], "in"], l: [0.75, "in"], m: "s316" },
    p7: { node: "mach", d: [5, "mm"], l: [16, "mm"], m: "s304" }, p8: { node: "nut", d: [8, "mm"], l: null, m: "s304" },
    p9: { node: "nut", d: [3 / 8, "in"], l: null, m: "zinc" }, p10: { node: "washer", d: [10, "mm"], l: null, m: "zinc" },
    p11: { node: "anchor", d: [3 / 8, "in"], l: [3, "in"], m: "zinc" }, p12: { node: "anchor", d: [12, "mm"], l: [100, "mm"], m: "zinc" },
  };
  const toMM = (v) => v == null ? null : +(v[1] === "in" ? v[0] * IN : v[0]).toFixed(3);
  // Feed rows: supplier A writes metric titles, B writes inch titles, C sends columns with a unit column and gaps.
  const R = (id, prod, title, cols, tags, why) => ({ id, prod, title, cols, tags, why });
  const ROWS = [
    R("A1", "p1", "HEX BOLT M8X40 SS304 50PC", null, ["metric"]), R("A2", "p3", "HEX BOLT M10X60 ZP 25PC", null, ["metric"]),
    R("A3", "p7", "MACH SCREW PAN M5X16 SS304 100PC", null, ["metric"]), R("A4", "p8", "HEX NUT M8 SS304 100PC", null, ["metric"]),
    R("A5", "p12", "WEDGE ANCHOR M12X100 ZP 20PC", null, ["metric", "category"], "No 'bolt' or 'screw' in the name."),
    R("A6", "p10", "FLAT WASHER M10 ZP 100PC", null, ["metric"]),
    R("B1", "p2", 'Hex Cap Screw 5/16"-18 x 1-1/2" 304 Stainless, box of 50', null, ["inch", "category"], "A hex cap screw belongs under hex bolts, not screws."),
    R("B2", "p4", 'Wood Screw #8 x 1-1/4" Zinc Plated (200)', null, ["inch"]), R("B3", "p6", 'Machine Screw #10-24 x 3/4" 316 SS (100)', null, ["inch"]),
    R("B4", "p9", 'Hex Nut 3/8"-16 Zinc (100)', null, ["inch"]), R("B5", "p11", 'Wedge Anchor 3/8" x 3" Zinc (25)', null, ["inch", "category"]),
    R("B6", "p2", 'Hex Cap Screw 5/16"-18 x 1-1/2" 304 Stainless, box of 50', null, ["duplicate"], "Same listing under a second SKU."),
    R("C1", "p1", null, { desc: "Bolt hex", size: "8", length: "40", unit: "mm", material: "" }, ["columns", "duplicate", "missing field"], "Material is blank; the duplicate of A1 supplies it."),
    R("C2", "p11", null, { desc: "Anchor wedge", size: "0.375", length: "3", unit: "in", material: "zinc" }, ["columns", "duplicate", "unit column"], "Inches, given only in the unit column."),
    R("C3", "p5", null, { desc: "Screw wood", size: "4", length: "30", unit: "mm", material: "brass" }, ["columns"]),
    R("C4", "p9", null, { desc: "Nut hex", size: "0.375", length: "", unit: "in", material: "zinc plated" }, ["columns", "duplicate", "unit column"]),
    R("C5", "p10", null, { desc: "Washer flat", size: "10", length: "", unit: "mm", material: "" }, ["columns", "duplicate", "missing field"]),
    R("C6", "p6", null, { desc: "Screw machine", size: "0.19", length: "0.75", unit: "in", material: "SS316" }, ["columns", "duplicate", "unit column"]),
  ];
  // Gold: from the true product. A row duplicates the first earlier row that sells the same product.
  const CASES = ROWS.map((r, i) => { const p = P[r.prod], first = ROWS.slice(0, i).find((x) => x.prod === r.prod);
    return { id: r.id, title: r.title || Object.entries(r.cols).map(([k, v]) => `${k}=${v || "(blank)"}`).join(" · "), tags: r.tags, why: r.why, row: r,
      expected: { node: NODES[p.node], diameter_mm: toMM(p.d), length_mm: toMM(p.l), material: MAT[p.m], dup_of: first ? first.id : "" } }; });

  // The mapper under test. v1 and v2 differ only in the options below.
  const frac = (s) => s.split(/[-\s]+/).reduce((a, t) => a + (t.includes("/") ? +t.split("/")[0] / +t.split("/")[1] : +t), 0);
  function parseRow(r, o) {
    const t = (r.title || `${r.cols.desc} ${r.cols.material}`).toLowerCase(); let node, d = null, l = null, m = null;
    const kw = [["washer", "washer"], ["nut", "nut"], ...(o.capScrew ? [["cap screw", "bolt"]] : []), ...(o.anchor ? [["anchor", "anchor"]] : []), ["wood", "wood"], ["screw", "mach"], ["bolt", "bolt"]];
    node = (kw.find(([k]) => t.includes(k)) || [0, "bolt"])[1];
    if (r.title) {
      let x;
      if ((x = t.match(/\bm(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?/))) { d = +x[1]; l = x[2] ? +x[2] : null; }
      else {
        if ((x = t.match(/#(\d+)/))) d = GAUGE[+x[1]] * IN; else if ((x = t.match(/(\d+\/\d+|\d+(?:\.\d+)?)"/))) d = frac(x[1]) * IN;
        if ((x = t.match(/x\s*(\d+-\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)"/))) l = frac(x[1]) * IN;
      }
    } else {
      const k = o.unitColumn && r.cols.unit === "in" ? IN : 1;
      d = +r.cols.size * k; l = r.cols.length ? +r.cols.length * k : null;
    }
    if (/ss304|304 stainless|\b304\b/.test(t)) m = MAT.s304; else if (/316/.test(t)) m = MAT.s316; else if (/\bzp\b|zinc/.test(t)) m = MAT.zinc; else if (/brass/.test(t)) m = MAT.brass;
    return { node: NODES[node], diameter_mm: d == null ? null : +d.toFixed(3), length_mm: l == null ? null : +l.toFixed(3), material: m, dup_of: "" };
  }
  function mapFeed(o) {
    const out = {}, seen = [];
    for (const r of ROWS) {
      const x = parseRow(r, o);
      const key = o.fuzzyDedupe ? `${x.node}|${Math.round(x.diameter_mm)}|${x.length_mm == null ? "-" : Math.round(x.length_mm / 10)}` : r.title || JSON.stringify(r.cols);
      const hit = seen.find((s) => s.key === key);
      if (hit) { x.dup_of = hit.id; if (o.enrich && !x.material) x.material = out[hit.id].material; } else seen.push({ key, id: r.id });
      out[r.id] = x;
    }
    return out;
  }
  const V1 = { capScrew: false, anchor: false, unitColumn: false, fuzzyDedupe: false, enrich: false };
  const V2 = { capScrew: true, anchor: true, unitColumn: true, fuzzyDedupe: true, enrich: true };
  const FIELDS = [
    { key: "node", label: "Taxonomy node", type: "label", critical: true },
    { key: "diameter_mm", label: "Diameter (mm)", type: "num", tol: 0.05, critical: true },
    { key: "length_mm", label: "Length (mm)", type: "num", tol: 0.1 },
    { key: "material", label: "Material", type: "label" },
    { key: "dup_of", label: "Duplicate of", type: "text" },
  ];
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ra-opts").innerHTML = `<div class="tablewrap"><table><tr><th>Mapper setting</th><th>v1</th><th>v2</th></tr>${[["capScrew", "“Hex cap screw” maps to hex bolts"], ["anchor", "Knows the word “anchor”"], ["unitColumn", "Reads the unit column"], ["enrich", "Fills a blank material from a duplicate"], ["fuzzyDedupe", "Finds duplicates by node + size (rounded), not by exact name"]].map(([k, t]) => `<tr><td>${t}</td><td>${V1[k] ? "yes" : "no"}</td><td>${V2[k] ? "yes" : "no"}</td></tr>`).join("")}</table></div>`;
    ReleaseScorer.mount({
      mount: "ra-scorer", slug: "rastro-mapping", cases: CASES.map(({ row, ...c }) => c), fields: FIELDS,
      releases: { "Mapper v1 (synthetic)": mapFeed(V1), "Mapper v2 (synthetic)": mapFeed(V2) },
      renderInput: (c) => `<b>Supplier ${c.id[0]}</b> <span class="mono">${esc(c.title)}</span>`,
      criticalLabel: "Wrong category or size", criticalNote: "A product in the wrong node, or with inches read as mm, goes live wrong.",
    });
  });
})();
