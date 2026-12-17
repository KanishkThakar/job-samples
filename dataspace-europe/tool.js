/* Data offering quality checks (demo). Six synthetic farm-data offerings wait to be published on a data marketplace.
   Each has DCAT-AP style metadata, an IDS style usage policy and a sample of the actual data. The checker tests the
   metadata against a simplified rule list, compares the declared schema, units, update frequency, time span and
   regions with the sample, and writes a short fix list for the data holder. Defects are planted on purpose and the
   page reports how many the checker finds. All data is generated in the browser from a fixed seed.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const AS_OF = "2026-12-15";
  const DAY = 86400000;
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const ms = (d) => Date.parse(d + "T00:00:00Z");
  // A subset of the EU frequency vocabulary, with the period in days used to compare against the sample.
  const FREQ = { DAILY: 1, WEEKLY: 7, MONTHLY: 30, QUARTERLY: 91, ANNUAL: 365, IRREG: null };
  const REGIONS = ["Central Finland", "Pirkanmaa", "South Ostrobothnia", "Uusimaa", "North Savo"];

  const meta = (o) => Object.assign({
    "dct:title": "", "dct:description": "", "dcat:keyword": [], "dcat:theme": "AGRI",
    "dct:publisher": "", "dcat:contactPoint": { "vcard:hasEmail": "" },
    "dct:accrualPeriodicity": "", "dct:temporal": { start: "", end: "" }, "dct:spatial": [],
    "dcat:distribution": { "dcat:accessURL": "", "dct:format": "CSV", "dct:license": "" },
    "ids:provider": "", "ids:usagePolicy": null, schema: [],
  }, o);
  const policy = { permittedPurpose: ["advisory services", "research"], redistribution: false, duration: "P1Y" };

  function dates(start, stepDays, n, r, skip) { const out = []; let t = ms(start); for (let i = 0; i < n; i++) { if (!(skip && r() < skip)) out.push(iso(t)); t += stepDays * DAY; } return out; }

  function build() {
    const r = rng(41526); const pick = (a) => a[Math.floor(r() * a.length)];
    const O = [];
    // 1. Yield maps: declared kg/ha, delivered t/ha.
    O.push({ id: "yield", holder: "Peltonix Fields (fictional)", planted: ["D3"],
      meta: meta({ "dct:title": "Field yield maps, harvest 2026", "dct:description": "Per-field grain yield and harvest moisture from combine yield monitors on 40 member farms, cleaned and aggregated per field parcel after harvest.", "dcat:keyword": ["yield", "harvest", "cereals", "field parcel"], "dct:publisher": "Peltonix Fields (fictional)", "dcat:contactPoint": { "vcard:hasEmail": "mailto:data@peltonix.example" }, "dct:accrualPeriodicity": "ANNUAL", "dct:temporal": { start: "2026-07-15", end: "2026-10-31" }, "dct:spatial": ["Central Finland", "Pirkanmaa"], "dcat:distribution": { "dcat:accessURL": "https://market.example/offers/9101/data.csv", "dct:format": "CSV", "dct:license": "CC-BY-4.0" }, "ids:provider": "urn:example:participant:9101", "ids:usagePolicy": policy,
        schema: [{ name: "field_id", type: "string", required: true }, { name: "harvest_date", type: "date", required: true }, { name: "crop", type: "string", required: true }, { name: "yield", type: "number", unit: "kg/ha", min: 500, max: 12000, required: true }, { name: "moisture_pct", type: "number", unit: "%", min: 8, max: 35 }, { name: "region", type: "string", required: true }] }),
      rows: Array.from({ length: 40 }, (_, i) => ({ field_id: `F-9${String(100 + i)}`, harvest_date: iso(ms("2026-08-10") + Math.floor(r() * 50) * DAY), crop: pick(["barley", "oats", "wheat", "rye"]), yield: +(2.5 + 5 * r()).toFixed(2), moisture_pct: +(14 + 8 * r()).toFixed(1), region: pick(["Central Finland", "Pirkanmaa"]) })) });
    // 2. Milking robot yields: declared DAILY, exported weekly; one declared column missing, one undeclared column added.
    O.push({ id: "milk", holder: "Maitovo Dairy Group (fictional)", planted: ["D1", "D5"],
      meta: meta({ "dct:title": "Milking robot daily yields", "dct:description": "Daily milk volume, cow count and average fat content per farm, read from milking robots and summed per day before upload.", "dcat:keyword": ["dairy", "milking robot", "milk yield"], "dct:publisher": "Maitovo Dairy Group (fictional)", "dcat:contactPoint": { "vcard:hasEmail": "mailto:robotdata@maitovo.example" }, "dct:accrualPeriodicity": "DAILY", "dct:temporal": { start: "2026-06-01", end: "2026-12-31" }, "dct:spatial": ["North Savo"], "dcat:distribution": { "dcat:accessURL": "https://market.example/offers/9102/data.csv", "dct:format": "CSV", "dct:license": "Provider terms v2 (fictional)" }, "ids:provider": "urn:example:participant:9102", "ids:usagePolicy": policy,
        schema: [{ name: "farm_id", type: "string", required: true }, { name: "date", type: "date", required: true }, { name: "cow_count", type: "number", min: 1, max: 600, required: true }, { name: "milk_l", type: "number", unit: "l", min: 0, max: 30000, required: true }, { name: "avg_fat_pct", type: "number", unit: "%", min: 2, max: 7 }, { name: "avg_protein_pct", type: "number", unit: "%", min: 2, max: 5 }, { name: "region", type: "string" }] }),
      rows: dates("2026-06-05", 7, 28, r).flatMap((d) => ["D-9201", "D-9202"].map((f) => { const c = 40 + Math.floor(r() * 80); return { farm_id: f, date: d, cow_count: c, milk_l: Math.round(c * (26 + 8 * r())), avg_fat_pct: +(3.8 + 0.8 * r()).toFixed(2), robot_serial: "RB-9" + Math.floor(1000 + 8999 * r()), region: "North Savo" }; })) });
    // 3. Grain lots: no licence, no contact, periodicity not from the vocabulary, protein often empty.
    O.push({ id: "grain", holder: "Jyvixa Grain Co-op (fictional)", planted: ["M4", "M5", "M8", "D4"],
      meta: meta({ "dct:title": "Grain lot quality: moisture, protein, hectolitre weight", "dct:description": "Lab results for grain lots offered by co-op members, one row per sampled lot, for buyers who want to assemble an even-quality batch.", "dcat:keyword": ["grain", "quality", "protein", "lot"], "dct:publisher": "Jyvixa Grain Co-op (fictional)", "dcat:contactPoint": { "vcard:hasEmail": "" }, "dct:accrualPeriodicity": "whenever lots are sampled", "dct:temporal": { start: "2026-08-01", end: "2026-12-31" }, "dct:spatial": ["Central Finland", "South Ostrobothnia"], "dcat:distribution": { "dcat:accessURL": "https://market.example/offers/9103/data.csv", "dct:format": "CSV", "dct:license": "" }, "ids:provider": "urn:example:participant:9103", "ids:usagePolicy": policy,
        schema: [{ name: "lot_id", type: "string", required: true }, { name: "sampled_on", type: "date", required: true }, { name: "crop", type: "string", required: true }, { name: "moisture_pct", type: "number", unit: "%", min: 8, max: 30, required: true }, { name: "protein_pct", type: "number", unit: "% of dry matter", min: 7, max: 20, required: true }, { name: "hectolitre_kg", type: "number", unit: "kg/hl", min: 50, max: 85 }, { name: "region", type: "string", required: true }] }),
      rows: Array.from({ length: 45 }, (_, i) => ({ lot_id: `L-9${300 + i}`, sampled_on: iso(ms("2026-08-20") + Math.floor(r() * 110) * DAY), crop: pick(["barley", "oats", "wheat"]), moisture_pct: +(12 + 7 * r()).toFixed(1), protein_pct: i % 11 === 3 || i % 11 === 7 ? "" : +(10 + 4 * r()).toFixed(1), hectolitre_kg: +(58 + 20 * r()).toFixed(1), region: pick(["Central Finland", "South Ostrobothnia"]) })) });
    // 4. Vegetation index: values outside the declared -1..1 range, and a region not in the declared coverage.
    O.push({ id: "ndvi", holder: "Satelvo Imaging (fictional)", planted: ["D3", "D7"],
      meta: meta({ "dct:title": "Weekly vegetation index per field parcel", "dct:description": "NDVI per field parcel from cloud-free satellite images, one value per parcel per week, for growth monitoring and yield forecasting services.", "dcat:keyword": ["NDVI", "satellite", "crop growth", "field parcel"], "dct:publisher": "Satelvo Imaging (fictional)", "dcat:contactPoint": { "vcard:hasEmail": "mailto:support@satelvo.example" }, "dct:accrualPeriodicity": "WEEKLY", "dct:temporal": { start: "2026-05-01", end: "2026-09-30" }, "dct:spatial": ["Central Finland", "Pirkanmaa"], "dcat:distribution": { "dcat:accessURL": "https://market.example/offers/9104/data.csv", "dct:format": "CSV", "dct:license": "CC-BY-4.0" }, "ids:provider": "urn:example:participant:9104", "ids:usagePolicy": policy,
        schema: [{ name: "field_id", type: "string", required: true }, { name: "date", type: "date", required: true }, { name: "ndvi", type: "number", min: -1, max: 1, required: true }, { name: "region", type: "string", required: true }] }),
      rows: dates("2026-05-04", 7, 21, r).flatMap((d, w) => ["F-9401", "F-9402", "F-9403"].map((f, j) => ({ field_id: f, date: d, ndvi: w === 9 && j === 1 ? 1.31 : w === 14 && j === 0 ? -1.2 : +(0.2 + 0.6 * Math.sin(Math.PI * w / 21) + 0.05 * r()).toFixed(3), region: j === 2 ? "South Ostrobothnia" : "Central Finland" }))) });
    // 5. Weather summaries: clean control offering.
    O.push({ id: "weather", holder: "Saapex Farm Network (fictional)", planted: [],
      meta: meta({ "dct:title": "On-farm weather station daily summaries", "dct:description": "Daily minimum and maximum temperature, rainfall and leaf wetness hours from weather stations on member farms, checked for sensor dropouts before upload.", "dcat:keyword": ["weather", "rainfall", "temperature", "plant disease risk"], "dct:publisher": "Saapex Farm Network (fictional)", "dcat:contactPoint": { "vcard:hasEmail": "mailto:weather@saapex.example" }, "dct:accrualPeriodicity": "DAILY", "dct:temporal": { start: "2026-04-01", end: "2026-12-31" }, "dct:spatial": ["Pirkanmaa"], "dcat:distribution": { "dcat:accessURL": "https://market.example/offers/9105/data.csv", "dct:format": "CSV", "dct:license": "CC-BY-4.0" }, "ids:provider": "urn:example:participant:9105", "ids:usagePolicy": policy,
        schema: [{ name: "station_id", type: "string", required: true }, { name: "date", type: "date", required: true }, { name: "t_min_c", type: "number", unit: "°C", min: -45, max: 35, required: true }, { name: "t_max_c", type: "number", unit: "°C", min: -40, max: 40, required: true }, { name: "rain_mm", type: "number", unit: "mm", min: 0, max: 150, required: true }, { name: "leaf_wet_h", type: "number", unit: "h", min: 0, max: 24 }, { name: "region", type: "string", required: true }] }),
      rows: dates("2026-11-15", 1, 30, r).map((d, i) => { const lo = -8 + 10 * r() - i * 0.2; return { station_id: "W-9501", date: d, t_min_c: +lo.toFixed(1), t_max_c: +(lo + 2 + 5 * r()).toFixed(1), rain_mm: +(r() < 0.6 ? 0 : 12 * r()).toFixed(1), leaf_wet_h: Math.floor(24 * r()), region: "Pirkanmaa" }; }) });
    // 6. Carbon estimates: thin description, no keywords, no usage policy, and the data stopped a year ago.
    O.push({ id: "carbon", holder: "Hiilomo Advisory (fictional)", planted: ["M2", "M7", "I1", "D6"],
      meta: meta({ "dct:title": "Farm carbon balance estimates", "dct:description": "Carbon balance per farm.", "dcat:keyword": [], "dct:publisher": "Hiilomo Advisory (fictional)", "dcat:contactPoint": { "vcard:hasEmail": "mailto:info@hiilomo.example" }, "dct:accrualPeriodicity": "MONTHLY", "dct:temporal": { start: "2025-01-01", end: "2026-12-31" }, "dct:spatial": ["Uusimaa", "Pirkanmaa"], "dcat:distribution": { "dcat:accessURL": "https://market.example/offers/9106/data.csv", "dct:format": "CSV", "dct:license": "CC-BY-NC-4.0" }, "ids:provider": "urn:example:participant:9106", "ids:usagePolicy": null,
        schema: [{ name: "farm_id", type: "string", required: true }, { name: "month", type: "date", required: true }, { name: "net_t_co2e", type: "number", unit: "t CO2e", min: -500, max: 2000, required: true }, { name: "method", type: "string" }, { name: "region", type: "string", required: true }] }),
      rows: Array.from({ length: 12 }, (_, m) => ["C-9601", "C-9602"].map((f, j) => ({ farm_id: f, month: `2025-${String(m + 1).padStart(2, "0")}-01`, net_t_co2e: Math.round(-40 + 220 * r()), method: "model v3 (fictional)", region: j ? "Pirkanmaa" : "Uusimaa" }))).flat() });
    return O;
  }

  // Profile the sample the way the checker sees it.
  function profile(rows) {
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))]; const P = {};
    for (const c of cols) {
      const v = rows.map((r) => r[c]); const empty = v.filter((x) => x === "" || x === null || x === undefined).length;
      const filled = v.filter((x) => !(x === "" || x === null || x === undefined));
      const nums = filled.map(Number).filter((x) => isFinite(x));
      const isDate = filled.length && filled.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x)));
      P[c] = { n: v.length, empty, numRate: filled.length ? nums.length / filled.length : 0, min: nums.length ? Math.min(...nums) : null, max: nums.length ? Math.max(...nums) : null, nums, isDate, values: [...new Set(filled.map(String))] };
    }
    return P;
  }
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

  // Rules: id, severity, source, test(meta, rows, profile) → null (pass) or { msg, fix }.
  const SEV = { blocker: 25, fix: 10, suggestion: 3 };
  const RULES = [
    ["M1", "blocker", "DCAT-AP mandatory", "Title", (m) => (!String(m["dct:title"] || "").trim() ? { msg: "No title.", fix: "Add a title that names the data and its period." } : null)],
    ["M2", "fix", "DCAT-AP mandatory", "Description", (m) => { const d = String(m["dct:description"] || "").trim(); return d.length < 80 ? { msg: d ? `Description is ${d.length} characters; a buyer cannot tell how the data is made.` : "No description.", fix: "Describe in 2 to 3 sentences what one row is, where the data comes from and how it is processed (at least 80 characters)." } : null; }],
    ["M3", "blocker", "DCAT-AP mandatory", "Distribution access URL", (m) => (!(m["dcat:distribution"] || {})["dcat:accessURL"] ? { msg: "Distribution has no access URL.", fix: "Add the access URL of the distribution." } : null)],
    ["M4", "blocker", "DCAT-AP recommended, required here", "Licence", (m) => (!String((m["dcat:distribution"] || {})["dct:license"] || "").trim() ? { msg: "No licence on the distribution.", fix: "Add a licence or your own terms to the distribution; buyers skip offerings with unknown terms." } : null)],
    ["M5", "fix", "DCAT-AP recommended, required here", "Contact point", (m) => (!/^mailto:[^@\s]+@[^@\s]+$/.test(String(((m["dcat:contactPoint"] || {})["vcard:hasEmail"]) || "")) ? { msg: "No contact email.", fix: "Add a contact email (mailto:) so buyers can ask about the data before they buy." } : null)],
    ["M6", "suggestion", "DCAT-AP recommended", "Publisher", (m) => (!String(m["dct:publisher"] || "").trim() ? { msg: "No publisher.", fix: "Name the publisher." } : null)],
    ["M7", "suggestion", "DCAT-AP recommended", "Keywords and theme", (m) => ((m["dcat:keyword"] || []).length < 3 || !m["dcat:theme"] ? { msg: `${(m["dcat:keyword"] || []).length} keyword(s).`, fix: "Add at least 3 keywords buyers would search for, and a theme." } : null)],
    ["M8", "fix", "DCAT-AP (frequency vocabulary)", "Update frequency", (m) => (!(m["dct:accrualPeriodicity"] in FREQ) ? { msg: `Update frequency ‘${m["dct:accrualPeriodicity"] || "(empty)"}’ is not a vocabulary value.`, fix: `Use one of ${Object.keys(FREQ).join(", ")} (IRREG if lots arrive irregularly).` } : null)],
    ["M9", "fix", "DCAT-AP recommended, required here", "Time span and regions declared", (m) => (!(m["dct:temporal"] || {}).start || !(m["dct:temporal"] || {}).end || !(m["dct:spatial"] || []).length ? { msg: "Temporal or spatial coverage missing.", fix: "Declare the time span (start, end) and the regions the data covers." } : null)],
    ["I1", "blocker", "IDS usage policy", "Usage policy", (m) => { const p = m["ids:usagePolicy"]; return !p || !(p.permittedPurpose || []).length ? { msg: "No usage policy with permitted purposes.", fix: "Attach a usage policy: permitted purposes, whether buyers may pass the data on, and how long they may keep it." } : null; }],
    ["I2", "fix", "IDS participant", "Provider identifier", (m) => (!String(m["ids:provider"] || "").trim() ? { msg: "No provider participant identifier.", fix: "Add the provider's participant identifier." } : null)],
    ["D1", "fix", "Data vs declaration", "Columns match the schema", (m, rows, P) => { const dec = (m.schema || []).map((c) => c.name); const miss = dec.filter((c) => !(c in P)), extra = Object.keys(P).filter((c) => !dec.includes(c)); return miss.length || extra.length ? { msg: [miss.length ? `declared but missing: ${miss.join(", ")}` : "", extra.length ? `in the data but not declared: ${extra.join(", ")}` : ""].filter(Boolean).join("; ") + ".", fix: `Make the schema and the export agree${miss.length ? `: remove ${miss.join(", ")} from the schema or add it to the export` : ""}${extra.length ? `${miss.length ? ", and" : ":"} declare ${extra.join(", ")} or drop it` : ""}.` } : null; }],
    ["D2", "fix", "Data vs declaration", "Types", (m, rows, P) => { const bad = (m.schema || []).filter((c) => P[c.name] && ((c.type === "number" && P[c.name].numRate < 0.98) || (c.type === "date" && !P[c.name].isDate))); return bad.length ? { msg: `Values do not match the declared type in ${bad.map((c) => c.name).join(", ")}.`, fix: "Fix the export so numbers are plain numbers and dates are YYYY-MM-DD, or correct the declared types." } : null; }],
    ["D3", "fix", "Data vs declaration", "Values inside declared range and unit", (m, rows, P) => {
      const issues = [];
      for (const c of m.schema || []) {
        const p = P[c.name]; if (!p || c.type !== "number" || c.min === undefined) continue;
        const out = p.nums.filter((x) => x < c.min || x > c.max);
        if (!out.length) continue;
        const med = median(p.nums); let hint = "";
        if (out.length / p.nums.length > 0.8) for (const f of [1000, 0.001, 100, 0.01]) { if (med * f >= c.min && med * f <= c.max) { hint = ` Values look ${f > 1 ? f + "× smaller" : 1 / f + "× larger"} than the declared unit ${c.unit || ""}${c.unit === "kg/ha" && f === 1000 ? " (t/ha?)" : ""}.`; break; } }
        issues.push(`${c.name}: ${out.length} of ${p.nums.length} values outside ${c.min} to ${c.max}${c.unit ? " " + c.unit : ""} (e.g. ${out.slice(0, 2).join(", ")}).${hint}`);
      }
      return issues.length ? { msg: issues.join(" "), fix: "Correct the unit or range in the schema if the data is right, or fix the out-of-range values before publishing." } : null;
    }],
    ["D4", "fix", "Data vs declaration", "Required columns filled", (m, rows, P) => { const bad = (m.schema || []).filter((c) => c.required && P[c.name] && P[c.name].empty / P[c.name].n > 0.02).map((c) => `${c.name} ${Math.round((100 * P[c.name].empty) / P[c.name].n)}% empty`); return bad.length ? { msg: bad.join(", ") + ".", fix: "Fill the required values, or mark the column optional and say in the description why values are missing." } : null; }],
    ["D5", "fix", "Data vs declaration", "Observed update frequency", (m, rows, P) => {
      const per = FREQ[m["dct:accrualPeriodicity"]]; const dc = (m.schema || []).find((c) => c.type === "date"); if (!per || !dc || !P[dc.name]) return null;
      const ds = P[dc.name].values.map(ms).sort((a, b) => a - b); if ((ds[ds.length - 1] - ds[0]) / DAY < 2 * per) return null; // span too short to measure
      const gaps = ds.slice(1).map((d, i) => (d - ds[i]) / DAY); const g = median(gaps);
      return g > per * 1.5 || g < per / 1.5 ? { msg: `Declared ${m["dct:accrualPeriodicity"]} (every ${per} day${per === 1 ? "" : "s"}), but dates in the sample are a median ${g} days apart.`, fix: `Declare the frequency the data really has${g >= 6 && g <= 8 ? " (WEEKLY)" : ""}, or export daily records.` } : null;
    }],
    ["D6", "fix", "Data vs declaration", "Time span and freshness", (m, rows, P) => {
      const dc = (m.schema || []).find((c) => c.type === "date"); const T = m["dct:temporal"] || {}; if (!dc || !P[dc.name] || !T.start) return null;
      const ds = P[dc.name].values.slice().sort(); const lo = ds[0], hi = ds[ds.length - 1]; const out = [];
      if (lo < T.start || (T.end && hi > T.end)) out.push(`sample runs ${lo} to ${hi}, outside the declared ${T.start} to ${T.end}`);
      const per = FREQ[m["dct:accrualPeriodicity"]];
      const due = Math.min(ms(AS_OF), T.end ? ms(T.end) : Infinity);
      if (per && per < 365 && (due - ms(hi)) / DAY > per * 1.5 + 7) out.push(`newest record is ${hi}, ${Math.round((ms(AS_OF) - ms(hi)) / DAY)} days before ${AS_OF}, though the offering says ${m["dct:accrualPeriodicity"]} updates`);
      return out.length ? { msg: out.join("; ") + ".", fix: "Upload the missing period or narrow the declared time span and frequency to what is really delivered." } : null;
    }],
    ["D7", "fix", "Data vs declaration", "Regions inside declared coverage", (m, rows, P) => { const dec = m["dct:spatial"] || []; if (!P.region || !dec.length) return null; const extra = P.region.values.filter((v) => !dec.includes(v)); return extra.length ? { msg: `Sample has rows for ${extra.join(", ")}, not in the declared coverage (${dec.join(", ")}).`, fix: `Add ${extra.join(", ")} to the declared regions, or remove those rows if they should not be sold.` } : null; }],
  ];

  function check(o, metaObj) {
    const P = profile(o.rows); const found = [];
    for (const [id, sev, src, name, fn] of RULES) { let r; try { r = fn(metaObj, o.rows, P); } catch (e) { r = { msg: "Could not run: " + e.message, fix: "Check the metadata structure." }; } found.push({ id, sev, src, name, pass: !r, ...(r || {}) }); }
    const fails = found.filter((f) => !f.pass); const score = Math.max(0, 100 - fails.reduce((s, f) => s + SEV[f.sev], 0));
    const status = fails.some((f) => f.sev === "blocker") ? "blocked" : fails.some((f) => f.sev === "fix") ? "needs fixes" : "ready";
    return { found, fails, score, status, P };
  }

  const OFFERS = build();
  const state = { sel: 0, edits: {} };
  const metaOf = (i) => (state.edits[i] ? state.edits[i] : OFFERS[i].meta);
  const pillFor = (s) => `<span class="pill ${s === "ready" ? "good" : s === "blocked" ? "bad" : "warn"}">${s}</span>`;

  function selfTest() {
    let planted = 0, hit = 0, extra = 0;
    for (const o of OFFERS) { const ids = check(o, o.meta).fails.map((f) => f.id); planted += o.planted.length; hit += o.planted.filter((p) => ids.includes(p)).length; extra += ids.filter((x) => !o.planted.includes(x)).length; }
    return { planted, hit, extra };
  }

  function render() {
    const res = OFFERS.map((o, i) => check(o, metaOf(i)));
    document.getElementById("dse-list").innerHTML = OFFERS.map((o, i) => `<button class="case ${res[i].status === "ready" ? "pass" : "fail"}" data-i="${i}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;${i === state.sel ? "outline:2px solid var(--accent);" : ""}">
      <div class="row" style="justify-content:space-between"><b class="small">${esc(metaOf(i)["dct:title"] || "(untitled)")}</b>${pillFor(res[i].status)}</div>
      <div class="meta">${esc(o.holder)} · ${o.rows.length} sample rows · score ${res[i].score}${state.edits[i] ? " · edited" : ""}</div></button>`).join("");
    const T = selfTest();
    document.getElementById("dse-self").innerHTML = `Self-test on the original metadata: the checker finds <b>${T.hit} of ${T.planted}</b> planted defects with <b>${T.extra}</b> extra flag${T.extra === 1 ? "" : "s"}. Counts: ${res.filter((r) => r.status === "ready").length} ready, ${res.filter((r) => r.status === "needs fixes").length} need fixes, ${res.filter((r) => r.status === "blocked").length} blocked.`;
    const o = OFFERS[state.sel], R = res[state.sel];
    document.getElementById("dse-head").innerHTML = `<div class="row" style="justify-content:space-between"><div><b>${esc(metaOf(state.sel)["dct:title"])}</b><div class="note small">${esc(o.holder)} · as of ${AS_OF}</div></div><div>${pillFor(R.status)} <span class="small">score ${R.score}/100</span></div></div>`;
    document.getElementById("dse-fix").innerHTML = R.fails.length ? `<div class="label">Fix list for the data holder</div><ol class="small" style="margin:6px 0 0;padding-left:20px">${R.fails.sort((a, b) => SEV[b.sev] - SEV[a.sev]).map((f) => `<li><span class="pill ${f.sev === "blocker" ? "bad" : f.sev === "fix" ? "warn" : "info"}">${f.sev}</span> ${esc(f.fix)}</li>`).join("")}</ol>` : '<div class="callout">No issues found. This offering can be published.</div>';
    document.getElementById("dse-checks").innerHTML = `<table><thead><tr><th>Check</th><th>Rule source</th><th>Result</th></tr></thead><tbody>${R.found.map((f) => `<tr><td class="small"><span class="mono">${f.id}</span> ${esc(f.name)}</td><td class="small note">${esc(f.src)}</td><td class="small">${f.pass ? '<span class="pill good">pass</span>' : `<span class="pill ${f.sev === "blocker" ? "bad" : f.sev === "fix" ? "warn" : "info"}">${f.sev}</span> ${esc(f.msg)}`}</td></tr>`).join("")}</tbody></table>`;
    const cols = Object.keys(R.P);
    document.getElementById("dse-sample").innerHTML = `<div class="label">Sample profile (${o.rows.length} rows)</div><table><thead><tr><th>column</th><th>empty</th><th>min</th><th>max</th><th>first values</th></tr></thead><tbody>${cols.map((c) => { const p = R.P[c]; return `<tr><td class="mono small">${esc(c)}</td><td class="small">${p.empty}</td><td class="small">${p.isDate ? esc(p.values.slice().sort()[0]) : p.min ?? ""}</td><td class="small">${p.isDate ? esc(p.values.slice().sort().pop()) : p.max ?? ""}</td><td class="small note">${esc(o.rows.slice(0, 3).map((r) => r[c]).join(" · "))}</td></tr>`; }).join("")}</tbody></table>`;
    const ta = document.getElementById("dse-meta"); if (ta.dataset.for !== String(state.sel)) { ta.value = JSON.stringify(metaOf(state.sel), null, 1); ta.dataset.for = String(state.sel); }
  }

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("dse-list").addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) { state.sel = +b.dataset.i; document.getElementById("dse-err").textContent = ""; render(); } });
    document.getElementById("dse-run").onclick = () => {
      const err = document.getElementById("dse-err");
      try { const m = JSON.parse(document.getElementById("dse-meta").value); if (!m || typeof m !== "object") throw new Error("not an object"); state.edits[state.sel] = m; err.textContent = ""; render(); }
      catch (e) { err.textContent = "Metadata is not valid JSON: " + e.message; }
    };
    document.getElementById("dse-reset").onclick = () => { delete state.edits[state.sel]; document.getElementById("dse-meta").dataset.for = ""; document.getElementById("dse-err").textContent = ""; render(); };
    document.getElementById("dse-dl").onclick = () => {
      const out = OFFERS.map((o, i) => { const r = check(o, metaOf(i)); return { offering: metaOf(i)["dct:title"], holder: o.holder, status: r.status, score: r.score, fixes: r.fails.map((f) => ({ check: f.id, severity: f.sev, problem: f.msg, fix: f.fix })) }; });
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ as_of: AS_OF, offerings: out }, null, 1)], { type: "application/json" })); a.download = "offering_fix_lists.json"; a.click();
    };
    render();
  });
})();
