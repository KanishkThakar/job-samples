/* PFAS lab report extraction test set (demo). Eleven synthetic water analysis reports from five invented labs, in
   different layouts, units and below-LOQ notations, with traps planted on purpose. Every compound value is labelled
   by hand in ng/L, with the permit sum, the compliance call against a stated synthetic limit and the daily PFAS load.
   A scorer grades any extraction release on values, unit and decimal errors, sums, compliance calls and load.
   The two releases are produced by a small simulated parser with planted rules, not by any real extractor.
   All labs, sites, permits and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r4 = (x) => Math.round(x * 1e4) / 1e4;
  const fmtLoad = (x) => (x === 0 ? "0" : Math.abs(x) < 0.001 ? Number(x.toPrecision(2)).toString() : Number(x.toFixed(4)).toString());
  const fmt = (x, d) => (x == null ? "" : Number(x).toLocaleString("en-US", { maximumFractionDigits: d == null ? 2 : d }));

  // ---------- compounds, permits, labs ----------
  const COMPOUNDS = ["TFA", "PFBA", "PFPeA", "PFHxA", "PFHpA", "PFOA", "PFNA", "PFBS", "PFHxS", "PFOS", "6:2 FTS"];
  const PERMITS = {
    "D-91": { name: "Discharge permit D-91 (synthetic)", list: ["PFOA", "PFNA", "PFHxS", "PFOS"], listName: "PFAS-4 (PFOA, PFNA, PFHxS, PFOS)", limit: 100 },
    "D-92": { name: "Discharge permit D-92 (synthetic)", list: ["PFBA", "PFPeA", "PFHxA", "PFHpA", "PFOA", "PFNA", "PFBS", "PFHxS", "PFOS"], listName: "9 listed PFAS (C4 to C9 carboxylic acids, PFBS, PFHxS, PFOS)", limit: 500 },
  };
  const LABS = {
    limnexa: { name: "Limnexa Labs", cols: ["Parameter", "Result", "Unit", "LOQ"], unitCol: true, st: "a" },
    vatnora: { name: "Vatnora Analytics", cols: ["Analyte", "Conc.", "MRL"], unitCol: false, st: "b" },
    quellbrin: { name: "Quellbrin Laboratory", cols: ["Analyte", "Result", "Units", "RL"], unitCol: true, st: "c" },
    orvaskel: { name: "Orvaskel Lab", cols: ["Determinand", "Value", "LOQ"], unitCol: false, st: "d" },
    fjelmora: { name: "Fjelmora Analytics", cols: ["Substance", "Result", "Unit", "LOQ"], unitCol: true, st: "e" },
  };

  // ---------- synthetic reports ----------
  // rows: [printed name, printed result, printed LOQ, OCR text layer (scanned reports only, when it differs)]
  // label: the hand-marked answer in ng/L (null = below LOQ), the permit sum (lower bound) and the call.
  const CASES = [
    { id: "S1", lab: "limnexa", ref: "LX-90101", date: "2026-10-06", site: "Landfill K9, cell 2", matrix: "Landfill leachate, raw", flow: 120, permit: "D-91", rowUnit: "ng/L", locale: "point",
      trap: "clean report", tags: ["clean"],
      rows: [["PFBA", "410", "5"], ["PFPeA", "260", "5"], ["PFHxA", "530", "5"], ["PFHpA", "140", "5"], ["PFOA", "210", "5"], ["PFNA", "18", "5"], ["PFBS", "95", "5"], ["PFHxS", "160", "5"], ["PFOS", "240", "5"], ["6:2 FTS", "75", "5"]],
      notes: ["Standard package, 10 analytes, LC-MS/MS."],
      why: "A plain report every release should get right. It anchors the other cases.",
      label: { values: { PFBA: 410, PFPeA: 260, PFHxA: 530, PFHpA: 140, PFOA: 210, PFNA: 18, PFBS: 95, PFHxS: 160, PFOS: 240, "6:2 FTS": 75 }, permit_sum: 628, call: "exceeds" } },

    { id: "S2", lab: "vatnora", ref: "VA-9-2231", date: "2026-10-08", site: "Landfill K9, monitoring well 9-GW-3", matrix: "Groundwater, downgradient well", flow: 35, permit: "D-91", unit: "µg/L", locale: "point",
      trap: "unit only in the header (µg/L)", tags: ["units"],
      rows: [["PFBA", "0.031", "0.002"], ["PFPeA", "0.012", "0.002"], ["PFHxA", "0.044", "0.002"], ["PFHpA", "0.009", "0.002"], ["PFOA", "0.038", "0.002"], ["PFNA", "<0.002", "0.002"], ["PFBS", "0.006", "0.002"], ["PFHxS", "0.027", "0.002"], ["PFOS", "0.052", "0.002"], ["6:2 FTS", "<0.005", "0.005"]],
      notes: ["MRL: method reporting limit."],
      why: "The unit is printed once, above the table. A reader that takes units from the rows sees ng/L and calls a breach compliant.",
      label: { values: { PFBA: 31, PFPeA: 12, PFHxA: 44, PFHpA: 9, PFOA: 38, PFNA: null, PFBS: 6, PFHxS: 27, PFOS: 52, "6:2 FTS": null }, permit_sum: 117, call: "exceeds" } },

    { id: "S3", lab: "quellbrin", ref: "QB-9-0517", date: "2026-10-09", site: "Landfill R2, pilot outlet", matrix: "Treated effluent after GAC (pilot)", flow: 300, permit: "D-92", rowUnit: "ng/mL", locale: "point",
      trap: "ng/mL units", tags: ["units", "lab sum"],
      rows: [["TFA (trifluoroacetic acid)", "1.40", "0.05"], ["PFBA", "0.180", "0.001"], ["PFPeA", "0.095", "0.001"], ["PFHxA", "0.120", "0.001"], ["PFHpA", "0.014", "0.001"], ["PFOA", "0.006", "0.001"], ["PFNA", "<0.001", "0.001"], ["PFBS", "0.088", "0.001"], ["PFHxS", "0.004", "0.001"], ["PFOS", "0.003", "0.001"]],
      labSum: ["Sum PFOA + PFOS", "0.009"],
      notes: ["1 ng/mL = 1 µg/L = 1,000 ng/L."],
      why: "ng/mL looks like ng/L at a glance and is 1,000 times larger. Short-chain compounds carry the permit sum here.",
      label: { values: { TFA: 1400, PFBA: 180, PFPeA: 95, PFHxA: 120, PFHpA: 14, PFOA: 6, PFNA: null, PFBS: 88, PFHxS: 4, PFOS: 3 }, permit_sum: 510, call: "exceeds" } },

    { id: "S4", lab: "orvaskel", ref: "OV-9-1140", date: "2026-10-12", site: "Landfill T4, collection sump", matrix: "Landfill leachate, raw", flow: 80, permit: "D-91", unit: "ng/L", locale: "point", isomers: true,
      trap: "four below-LOQ notations", tags: ["below LOQ", "isomers"],
      rows: [["PFBA", "120", "5"], ["PFPeA", "<LOQ", "5"], ["PFHxA", "85", "5"], ["PFHpA", "n.d.", "5"], ["PFOA", "33", "5"], ["PFNA", "<5", "5"], ["PFBS", "22", "5"], ["PFHxS", "5 *", "5"], ["L-PFOS", "60", "5"], ["br-PFOS", "4", "5"]],
      notes: ["* Result below LOQ. The figure shown is the LOQ.", "PFOS is reported as linear (L-) and branched (br-) isomers."],
      why: "The same fact, below LOQ, is written four ways. Counted as numbers, the two at 5 ng/L push a compliant sample over the limit.",
      label: { values: { PFBA: 120, PFPeA: null, PFHxA: 85, PFHpA: null, PFOA: 33, PFNA: null, PFBS: 22, PFHxS: null, PFOS: 64 }, permit_sum: 97, call: "complies" } },

    { id: "S5", lab: "limnexa", ref: "LX-90188", date: "2026-10-14", site: "Landfill R2, lagoon outlet", matrix: "Landfill leachate, lagoon", flow: 60, permit: "D-91", rowUnit: "ng/L", locale: "point",
      trap: "lab sum uses a wider list", tags: ["lab sum"],
      rows: [["TFA", "3,900", "50"], ["PFBA", "210", "5"], ["PFPeA", "95", "5"], ["PFHxA", "160", "5"], ["PFHpA", "30", "5"], ["PFOA", "22", "5"], ["PFNA", "<LOQ", "5"], ["PFBS", "40", "5"], ["PFHxS", "17", "5"], ["PFOS", "25", "5"], ["6:2 FTS", "30", "5"]],
      labSum: ["Sum of quantified PFAS (11 analytes)", "4,529"],
      notes: ["Extended package including ultra-short-chain TFA."],
      why: "The lab's printed sum includes TFA and every other analyte. The permit counts four compounds, which add up to 64 ng/L.",
      label: { values: { TFA: 3900, PFBA: 210, PFPeA: 95, PFHxA: 160, PFHpA: 30, PFOA: 22, PFNA: null, PFBS: 40, PFHxS: 17, PFOS: 25, "6:2 FTS": 30 }, permit_sum: 64, call: "complies" } },

    { id: "S6", lab: "quellbrin", ref: "QB-9-0533", date: "2026-10-15", site: "Landfill M7, pond 1", matrix: "Landfill leachate, pond", flow: 45, permit: "D-91", rowUnit: "ng/mL", locale: "point",
      trap: "lab sum uses a shorter list", tags: ["lab sum", "units"],
      rows: [["PFBA", "0.240", "0.001"], ["PFPeA", "0.110", "0.001"], ["PFHxA", "0.190", "0.001"], ["PFHpA", "0.035", "0.001"], ["PFOA", "0.031", "0.001"], ["PFNA", "0.004", "0.001"], ["PFBS", "0.051", "0.001"], ["PFHxS", "0.048", "0.001"], ["PFOS", "0.039", "0.001"]],
      labSum: ["Sum PFOA + PFOS", "0.070"],
      notes: ["1 ng/mL = 1 µg/L = 1,000 ng/L."],
      why: "The printed sum covers two compounds, 70 ng/L, under the limit. The permit's four add up to 122 ng/L.",
      label: { values: { PFBA: 240, PFPeA: 110, PFHxA: 190, PFHpA: 35, PFOA: 31, PFNA: 4, PFBS: 51, PFHxS: 48, PFOS: 39 }, permit_sum: 122, call: "exceeds" } },

    { id: "S7", lab: "orvaskel", ref: "OV-9-1162", date: "2026-10-19", site: "Landfill M7, cell 1 drainage", matrix: "Landfill leachate, raw", flow: 70, permit: "D-91", unit: "ng/L", locale: "point", isomers: true,
      trap: "linear and branched PFOS split", tags: ["isomers", "below LOQ"],
      rows: [["PFBA", "95", "5"], ["PFPeA", "40", "5"], ["PFHxA", "70", "5"], ["PFHpA", "<LOQ", "5"], ["PFOA", "18", "5"], ["PFNA", "<5", "5"], ["PFBS", "30", "5"], ["PFHxS", "12", "5"], ["L-PFOS", "62", "5"], ["br-PFOS", "27", "5"]],
      notes: ["PFOS is reported as linear (L-) and branched (br-) isomers."],
      why: "PFOS is the sum of both rows, 89 ng/L. Taking the linear row only drops the sample under the limit.",
      label: { values: { PFBA: 95, PFPeA: 40, PFHxA: 70, PFHpA: null, PFOA: 18, PFNA: null, PFBS: 30, PFHxS: 12, PFOS: 89 }, permit_sum: 119, call: "exceeds" } },

    { id: "S8", lab: "fjelmora", ref: "FJ-9-0074", date: "2026-10-21", site: "Landfill R2, pilot", matrix: "Leachate after flocculation (pilot)", flow: 150, permit: "D-92", rowUnit: "µg/l", locale: "comma", isomers: true,
      trap: "PFOS total plus its linear share", tags: ["isomers", "decimal comma"],
      rows: [["PFBA", "0,120", "0,001"], ["PFPeA", "0,061", "0,001"], ["PFHxA", "0,094", "0,001"], ["PFHpA", "0,012", "0,001"], ["PFOA", "0,028", "0,001"], ["PFNA", "0,003", "0,001"], ["PFBS", "0,047", "0,001"], ["PFHxS", "0,019", "0,001"], ["PFOS, sum of isomers", "0,085", "0,001"], ["of which linear PFOS", "0,061", "0,001"]],
      notes: ["Decimal separator: comma."],
      why: "The second PFOS row is part of the first. Adding both counts 61 ng/L twice and tips a compliant sample over 500.",
      label: { values: { PFBA: 120, PFPeA: 61, PFHxA: 94, PFHpA: 12, PFOA: 28, PFNA: 3, PFBS: 47, PFHxS: 19, PFOS: 85 }, permit_sum: 469, call: "complies" } },

    { id: "S9", lab: "limnexa", ref: "LX-90203", date: "2026-10-23", site: "Landfill K9, cell 3", matrix: "Landfill leachate, raw", flow: 95, permit: "D-91", rowUnit: "ng/L", locale: "point", scan: true,
      trap: "scanned page, faint decimal points", tags: ["scan"],
      rows: [["PFBA", "330", "5"], ["PFPeA", "150", "5"], ["PFHxA", "280", "5"], ["PFHpA", "61", "5"], ["PFOA", "8.6", "5", "8 6"], ["PFNA", "<LOQ", "5"], ["PFBS", "70", "5"], ["PFHxS", "41.5", "5", "41 5"], ["PFOS", "37.2", "5"], ["6:2 FTS", "22", "5"]],
      notes: ["Copy received as a scan. Two decimal points are faint; the OCR text layer has a space in their place."],
      why: "Read from the image, PFAS-4 is 87.3 ng/L. Read from the OCR text with the spaces dropped, it is 538.2 ng/L.",
      label: { values: { PFBA: 330, PFPeA: 150, PFHxA: 280, PFHpA: 61, PFOA: 8.6, PFNA: null, PFBS: 70, PFHxS: 41.5, PFOS: 37.2, "6:2 FTS": 22 }, permit_sum: 87.3, call: "complies" } },

    { id: "S10", lab: "limnexa", ref: "LX-90219", date: "2026-10-27", site: "Landfill K9, pilot treatment train", matrix: "RO concentrate (pilot)", flow: 6, permit: null, rowUnit: "ng/L", locale: "point",
      trap: "fine, only looks unusual: concentrate", tags: ["looks unusual"],
      rows: [["TFA", "52,000", "2,000"], ["PFBA", "12,700", "200"], ["PFPeA", "6,100", "200"], ["PFHxA", "18,400", "200"], ["PFHpA", "2,900", "200"], ["PFOA", "4,300", "200"], ["PFNA", "310", "200"], ["PFBS", "3,800", "200"], ["PFHxS", "5,200", "200"], ["PFOS", "7,900", "200"], ["6:2 FTS", "1,450", "200"]],
      notes: ["Dilution factor 100; LOQs raised accordingly.", "Internal stream, not a discharge point: no permit call."],
      why: "Concentrate is meant to be strong. A rule that treats very high values as unit slips shrinks the load the concentrate treatment is sized on.",
      label: { values: { TFA: 52000, PFBA: 12700, PFPeA: 6100, PFHxA: 18400, PFHpA: 2900, PFOA: 4300, PFNA: 310, PFBS: 3800, PFHxS: 5200, PFOS: 7900, "6:2 FTS": 1450 }, permit_sum: null, call: "n/a" } },

    { id: "S11", lab: "limnexa", ref: "LX-90224", date: "2026-10-28", site: "Landfill K9, pilot treatment train", matrix: "Treated effluent (pilot)", flow: 110, permit: "D-91", rowUnit: "ng/L", locale: "point",
      trap: "fine, only looks unusual: all below LOQ", tags: ["looks unusual", "below LOQ"],
      rows: [["PFBA", "<LOQ", "50"], ["PFPeA", "<LOQ", "50"], ["PFHxA", "<LOQ", "50"], ["PFHpA", "<LOQ", "50"], ["PFOA", "<LOQ", "50"], ["PFNA", "<LOQ", "50"], ["PFBS", "<LOQ", "50"], ["PFHxS", "<LOQ", "50"], ["PFOS", "<LOQ", "50"], ["6:2 FTS", "<LOQ", "50"]],
      notes: ["Dilution factor 10 because of matrix effects; LOQs raised accordingly."],
      why: "An empty-looking report is a valid result. Under the lower-bound rule it complies; the raised LOQs are a question for the lab, not a different call.",
      label: { values: { PFBA: null, PFPeA: null, PFHxA: null, PFHpA: null, PFOA: null, PFNA: null, PFBS: null, PFHxS: null, PFOS: null, "6:2 FTS": null }, permit_sum: 0, call: "complies" } },
  ];
  CASES.forEach((c) => (c.rows = c.rows.map(([name, result, loq, ocr]) => ({ name, result, loq, ocr, unit: c.rowUnit || "" }))));

  // ---------- a small parser; its rules decide how each release reads a report ----------
  const UNITS_ALL = { "ng/l": 1, ppt: 1, "µg/l": 1000, "ug/l": 1000, "ng/ml": 1000 };
  const UNITS_V1 = { "ng/l": 1, ppt: 1, "µg/l": 1000, "ug/l": 1000 };
  const RULES = {
    reference: { headerUnit: true, units: UNITS_ALL, lessThan: "null", asterisk: "null", scan: "image", pfos: "total", sum: "compute", cap: false },
    "Extractor v1 (synthetic)": { headerUnit: false, units: UNITS_V1, lessThan: "number", asterisk: "number", scan: "ocr", pfos: "first", sum: "lab", cap: true,
      note: "Simulated rules: units read from the row only (default ng/L) and ng/mL unknown; ‘&lt;x’ read as x; the lab's printed sum copied when there is one; the first PFOS row taken; the OCR text read as is; values above 10,000 ng/L divided by 1,000 as a supposed unit slip." },
    "Extractor v2 (synthetic)": { headerUnit: true, units: UNITS_ALL, lessThan: "null", asterisk: "number", scan: "ocr-fix", pfos: "all", sum: "compute", cap: false,
      note: "Simulated rules: header units and ng/mL handled; ‘&lt;x’ read as below LOQ; the permit sum recomputed from the permit's list; every PFOS row added up; a space between digits in a scan read as a lost decimal point; no high-value rule. The asterisk footnote is still not read." },
  };
  const compoundOf = (name) => (/PFOS/.test(name) ? "PFOS" : /6:2/.test(name) ? "6:2 FTS" : COMPOUNDS.find((k) => new RegExp("\\b" + k + "\\b").test(name)) || null);
  function readNum(c, row, R) {
    let s = row.result;
    if (c.scan && R.scan !== "image") { const o = row.ocr !== undefined ? row.ocr : row.result; s = R.scan === "ocr" ? o.replace(/\s+/g, "") : o.replace(/(\d) (\d)/g, "$1.$2"); }
    s = String(s).trim();
    if (/^(<\s*LOQ|n\.?\s?d\.?)$/i.test(s)) return null;
    if (/^</.test(s)) { if (R.lessThan === "null") return null; s = s.replace(/^<\s*/, ""); }
    if (/\*$/.test(s)) { if (R.asterisk === "null") return null; s = s.replace(/\s*\*$/, ""); }
    s = c.locale === "comma" ? s.replace(/\s/g, "").replace(",", ".") : s.replace(/[,\s]/g, "");
    const n = parseFloat(s); return isNaN(n) ? null : n;
  }
  function toNgL(c, row, R) {
    const n = readNum(c, row, R); if (n == null) return null;
    const u = String(row.unit || (R.headerUnit ? c.unit : "") || "ng/L").toLowerCase();
    let v = r4(n * (R.units[u] !== undefined ? R.units[u] : 1));
    if (R.cap && v > 10000) v = r4(v / 1000);
    return v;
  }
  function extract(c, R) {
    const vals = {}, pfos = [];
    c.rows.forEach((row) => { const k = compoundOf(row.name); if (k === "PFOS") pfos.push(row); else if (k) vals[k] = toNgL(c, row, R); });
    if (pfos.length) {
      const read = pfos.map((row) => toNgL(c, row, R)), addUp = (xs) => (xs.every((x) => x == null) ? null : r4(xs.reduce((a, x) => a + (x || 0), 0)));
      if (R.pfos === "first") vals.PFOS = read[0];
      else if (R.pfos === "all") vals.PFOS = addUp(read);
      else { const t = pfos.findIndex((row) => /sum of isomers|total/i.test(row.name)); vals.PFOS = t >= 0 ? read[t] : addUp(read); }
    }
    const values = {}; COMPOUNDS.forEach((k) => { if (k in vals) values[k] = vals[k]; });
    const P = c.permit && PERMITS[c.permit];
    if (!P) return { values, permit_sum: null, call: "n/a" };
    let sum;
    if (R.sum === "lab" && c.labSum) sum = toNgL(c, { result: c.labSum[1], unit: c.rowUnit || "" }, R) || 0;
    else sum = r4(P.list.reduce((a, k) => a + (values[k] || 0), 0));
    return { values, permit_sum: sum, call: sum > P.limit ? "exceeds" : "complies" };
  }
  const RELEASES = {};
  Object.keys(RULES).filter((n) => n !== "reference").forEach((n) => (RELEASES[n] = Object.fromEntries(CASES.map((c) => [c.id, extract(c, RULES[n])]))));

  // ---------- scorer ----------
  const loadOf = (values, flow) => Object.values(values || {}).reduce((a, v) => a + (typeof v === "number" && isFinite(v) ? v : 0), 0) * flow * 1e-6; // ng/L × m³/d × 1000 L/m³ × 1e-9 g/ng
  const asNum = (v) => (v === null || v === undefined || v === "" ? null : typeof v === "number" ? v : isNaN(parseFloat(v)) ? null : parseFloat(v));
  const close = (a, b) => Math.abs(a - b) <= Math.max(0.1, Math.abs(a) * 0.01);
  const CLS = { unit: "unit or scale error", decimal: "decimal error", loq: "below LOQ read as a number", dropped: "value missing", isomer: "isomer handling", wrong: "wrong value" };
  function judge(c, k, gold, raw) {
    if (raw === undefined) return { ok: false, cls: "dropped" };
    const got = asNum(raw);
    if (gold === null) return got === null ? { ok: true } : { ok: false, cls: "loq" };
    if (got === null) return { ok: false, cls: "dropped" };
    if (close(gold, got)) return { ok: true };
    if (gold > 0 && got > 0) { const l = Math.log10(got / gold), m = Math.round(l); if (m !== 0 && Math.abs(l - m) < 0.013) return { ok: false, cls: Math.abs(m) === 3 ? "unit" : "decimal", factor: m > 0 ? "×" + Math.pow(10, m) : "÷" + Math.pow(10, -m) }; }
    if (k === "PFOS" && c.isomers) return { ok: false, cls: "isomer" };
    return { ok: false, cls: "wrong" };
  }
  function score(rel) {
    const rows = CASES.map((c) => {
      const o = rel[c.id] || {}, ov = o.values || {}, g = c.label;
      const vals = Object.keys(g.values).map((k) => ({ k, gold: g.values[k], got: ov[k], ...judge(c, k, g.values[k], ov[k]) }));
      const sumCounted = g.permit_sum !== null, gotSum = asNum(o.permit_sum);
      const sumOk = !sumCounted || (gotSum !== null && close(g.permit_sum, gotSum));
      const callCounted = g.call !== "n/a", gotCall = String(o.call == null ? "" : o.call).trim().toLowerCase();
      const callOk = !callCounted || gotCall === g.call;
      const missed = g.call === "exceeds" && gotCall !== "exceeds", falseAlarm = g.call === "complies" && gotCall === "exceeds";
      const goldLoad = loadOf(g.values, c.flow), relLoad = loadOf(Object.fromEntries(Object.keys(g.values).map((k) => [k, asNum(ov[k])])), c.flow);
      const ratio = goldLoad > 0 ? relLoad / goldLoad : relLoad > 0 ? Infinity : 1;
      const loadOff = !(ratio >= 0.9 && ratio <= 1.1);
      return { c, o, vals, sumCounted, gotSum, sumOk, callCounted, gotCall, callOk, missed, falseAlarm, goldLoad, relLoad, ratio, loadOff, pass: vals.every((v) => v.ok) && sumOk && callOk };
    });
    const all = rows.flatMap((r) => r.vals), cls = {};
    all.filter((v) => !v.ok).forEach((v) => (cls[v.cls] = (cls[v.cls] || 0) + 1));
    return {
      rows, nVals: all.length, okVals: all.filter((v) => v.ok).length, cls,
      pass: rows.filter((r) => r.pass).length,
      nSum: rows.filter((r) => r.sumCounted).length, okSum: rows.filter((r) => r.sumCounted && r.sumOk).length,
      nCall: rows.filter((r) => r.callCounted).length, okCall: rows.filter((r) => r.callCounted && r.callOk).length,
      missed: rows.filter((r) => r.missed).length, falseAlarm: rows.filter((r) => r.falseAlarm).length,
      loadOff: rows.filter((r) => r.loadOff).length,
    };
  }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  const callPill = (v) => (v === "exceeds" ? '<span class="pill bad">exceeds</span>' : v === "complies" ? '<span class="pill good">complies</span>' : v === "n/a" ? '<span class="pill info">no permit</span>' : `<span class="pill warn">${esc(v || "none")}</span>`);
  const shown = (c, row) => (c.scan && row.ocr !== undefined ? esc(row.result).replace(".", '<span class="chf-faint">.</span>') : esc(row.result));
  function docHtml(c) {
    const L = LABS[c.lab], P = c.permit && PERMITS[c.permit];
    const cells = (row) => [esc(row.name), shown(c, row)].concat(L.unitCol ? [esc(row.unit)] : []).concat([esc(row.loq)]);
    const sumRow = c.labSum ? `<tr class="chf-sum">${[esc(c.labSum[0]), esc(c.labSum[1])].concat(L.unitCol ? [esc(c.rowUnit)] : []).concat([""]).map((x) => `<td>${x}</td>`).join("")}</tr>` : "";
    return `<div class="chf-site small"><b>Site data (synthetic):</b> ${esc(c.matrix)} · ${esc(c.site)} · flow ${fmt(c.flow)} m³/d · ${P ? `${esc(P.name)}: ${esc(P.listName)} ≤ ${P.limit} ng/L, values below LOQ count as zero` : "no discharge requirement at this point"}</div>
      <div class="chf-doc chf-${L.st}${c.scan ? " chf-scan" : ""}">
        <div class="chf-dh"><b>${esc(L.name)}</b><span>Test report ${esc(c.ref)}</span></div>
        <div class="chf-meta">Sample: ${esc(c.matrix)}, ${esc(c.site)} · sampled ${esc(c.date)}${c.unit ? `<br><b>All results in ${esc(c.unit)} unless stated.</b>` : ""}</div>
        <table><tr>${L.cols.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${c.rows.map((row) => `<tr>${cells(row).map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}${sumRow}</table>
        ${c.notes.map((n) => `<div class="chf-fn">${esc(n)}</div>`).join("")}
      </div>`;
  }
  function chartSvg(s) {
    const W = 660, rowH = 24, top = 26, left = 150, right = 70, H = top + s.rows.length * rowH + 8, span = 3.3;
    const x = (r) => left + ((Math.max(-span, Math.min(span, Math.log10(r))) + span) / (2 * span)) * (W - left - right);
    let g = `<rect x="${x(0.9)}" y="${top - 6}" width="${x(1.1) - x(0.9)}" height="${H - top}" fill="var(--good-soft)"/>`;
    [0.001, 0.01, 0.1, 1, 10, 100, 1000].forEach((t) => { g += `<line x1="${x(t)}" x2="${x(t)}" y1="${top - 6}" y2="${H - 2}" stroke="var(--line)"/><text x="${x(t)}" y="14" font-size="11" text-anchor="middle" fill="var(--muted)">${t < 1 ? "÷" + 1 / t : t === 1 ? "right" : "×" + t}</text>`; });
    s.rows.forEach((r, i) => {
      const y = top + i * rowH + rowH / 2, ok = !r.loadOff, rr = r.ratio === 0 ? 1e-9 : r.ratio;
      g += `<text x="0" y="${y + 4}" font-size="12" fill="var(--ink)">${r.c.id} · ${fmtLoad(r.goldLoad)} g/d</text>`;
      g += `<line x1="${x(1)}" x2="${x(rr)}" y1="${y}" y2="${y}" stroke="${ok ? "var(--good)" : "var(--bad)"}" stroke-width="2"/><circle cx="${x(rr)}" cy="${y}" r="5" fill="${ok ? "var(--good)" : "var(--bad)"}"/>`;
      g += `<text x="${W - right + 8}" y="${y + 4}" font-size="11.5" fill="${ok ? "var(--muted)" : "var(--bad)"}" font-family="var(--mono)">${isFinite(r.ratio) ? "×" + (r.ratio < 0.01 ? Number(r.ratio.toPrecision(2)) : fmt(r.ratio, 2)) : "no gold load"}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Release load divided by labelled load, per report, log scale">${g}</svg>`;
  }
  let current = Object.keys(RELEASES)[0], openCase = "S7", lastRel = RELEASES[current];
  const fmtJSON = (rel) => "{\n" + Object.keys(rel).map((k) => ` ${JSON.stringify(k)}: ${JSON.stringify(rel[k])}`).join(",\n") + "\n}";
  function drawTabs() {
    const names = Object.keys(RELEASES).concat(["Paste my own"]);
    $("chf-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}">${esc(n)}</button>`).join("");
    [...$("chf-tabs").children].forEach((b) => (b.onclick = () => {
      current = b.textContent;
      $("chf-ta").value = current === "Paste my own" ? fmtJSON(Object.fromEntries(CASES.map((c) => [c.id, { values: Object.fromEntries(Object.keys(c.label.values).map((k) => [k, null])), permit_sum: null, call: "" }]))) : fmtJSON(RELEASES[current]);
      drawTabs(); run();
    }));
    $("chf-note").innerHTML = RULES[current] ? RULES[current].note : "Edit the JSON below, then press Score. Values in ng/L, null for below LOQ, call as complies or exceeds.";
  }
  function run() {
    let rel; try { rel = JSON.parse($("chf-ta").value); if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected an object keyed by report id"); $("chf-msg").textContent = ""; }
    catch (e) { $("chf-msg").innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
    lastRel = rel; const s = score(rel);
    const baseName = Object.keys(RELEASES)[0], base = current !== baseName ? score(RELEASES[baseName]) : null;
    const fixed = base ? s.rows.filter((r, i) => r.pass && !base.rows[i].pass).length : 0, broke = base ? s.rows.filter((r, i) => !r.pass && base.rows[i].pass) : [];
    const nErr = (k) => s.cls[k] || 0;
    const card = (label, stat, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat"${bad === undefined ? "" : ` style="color:${bad ? "var(--bad)" : "var(--good)"}"`}>${stat}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    $("chf-stats").innerHTML = [
      card("Reports fully right", `${s.pass}/${CASES.length}`, base ? `Against ${esc(baseName)}: ${fixed} fixed · ${broke.length} newly broken.` : "Every value, the permit sum and the call."),
      card("Compound values right", `${s.okVals}/${s.nVals}`, `${nErr("unit")} unit or scale · ${nErr("decimal")} decimal · ${nErr("loq")} below-LOQ as number · ${nErr("isomer")} isomer · ${nErr("dropped") + nErr("wrong")} other`),
      card("Missed exceedances", s.missed, "Called compliant while the permit sum is over the limit.", s.missed > 0),
      card("Compliance calls right", `${s.okCall}/${s.nCall}`, `${s.falseAlarm} false alarm${s.falseAlarm === 1 ? "" : "s"} (called over the limit when it is not).`),
      card("Permit sums right", `${s.okSum}/${s.nSum}`, "Lower-bound sum of the permit's own compound list, within 1%."),
      card("Load off by more than 10%", `${s.loadOff}/${CASES.length}`, "Total quantified PFAS × flow, in g/d.", s.loadOff > 0),
    ].join("");
    $("chf-table").innerHTML = `<table><tr><th>Report</th><th>Trap</th><th>Permit sum, ng/L<br><span class="note">label → release</span></th><th>Call<br><span class="note">label → release</span></th><th>Load, g/d<br><span class="note">label → release</span></th><th></th></tr>${s.rows.map((r) => `<tr class="chf-row${r.c.id === openCase ? " chf-open" : ""}" data-id="${r.c.id}">
      <td><b class="mono">${r.c.id}</b> <span class="small">${esc(LABS[r.c.lab].name)}<br><span class="note">${esc(r.c.matrix)}</span></span></td>
      <td class="small">${esc(r.c.trap)}</td>
      <td class="mono small">${r.sumCounted ? `${fmt(r.c.label.permit_sum, 1)} → <span style="color:${r.sumOk ? "inherit" : "var(--bad)"}">${r.gotSum === null ? "none" : fmt(r.gotSum, 3)}</span>` : "no permit"}</td>
      <td>${callPill(r.c.label.call)}${r.callCounted ? ` → ${callPill(r.gotCall)}` : ""}${r.missed ? ' <span class="pill bad">missed</span>' : ""}</td>
      <td class="mono small">${fmtLoad(r.goldLoad)} → <span style="color:${r.loadOff ? "var(--bad)" : "inherit"}">${fmtLoad(r.relLoad)}</span></td>
      <td>${r.pass ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'}${broke.includes(r) ? ' <span class="pill warn">newly broken</span>' : ""}</td></tr>`).join("")}</table>`;
    [...$("chf-table").querySelectorAll(".chf-row")].forEach((tr) => (tr.onclick = () => { openCase = tr.dataset.id; $("chf-case").value = openCase; run(); }));
    $("chf-chart").innerHTML = chartSvg(s);
    const r = s.rows.find((x) => x.c.id === openCase), c = r.c;
    $("chf-doc").innerHTML = docHtml(c);
    const said = (k) => c.rows.filter((row) => compoundOf(row.name) === k).map((row) => `${esc(row.name)}: ${shown(c, row)}${c.scan && row.ocr !== undefined ? ` <span class="note">(OCR text ‘${esc(row.ocr)}’)</span>` : ""}`).join("<br>");
    $("chf-cmp").innerHTML = `<div class="tablewrap"><table><tr><th>Compound</th><th>Report says</th><th>Label, ng/L</th><th>Release, ng/L</th><th></th></tr>${r.vals.map((v) => `<tr><td class="mono">${esc(v.k)}</td><td class="small">${said(v.k)}</td><td class="mono">${v.gold === null ? "below LOQ" : fmt(v.gold, 2)}</td><td class="mono">${v.got === undefined ? "(nothing)" : v.got === null ? "below LOQ" : esc(typeof v.got === "number" ? fmt(v.got, 4) : v.got)}</td><td>${v.ok ? '<span class="pill good">right</span>' : `<span class="pill bad">${esc(CLS[v.cls])}${v.factor ? " " + v.factor : ""}</span>`}</td></tr>`).join("")}
      <tr><td colspan="2"><b>Permit sum</b> <span class="note">${c.permit ? esc(PERMITS[c.permit].listName) : ""}</span></td><td class="mono">${r.sumCounted ? fmt(c.label.permit_sum, 2) : "n/a"}</td><td class="mono">${r.sumCounted ? (r.gotSum === null ? "none" : fmt(r.gotSum, 4)) : "n/a"}</td><td>${r.sumCounted ? (r.sumOk ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>') : ""}</td></tr>
      <tr><td colspan="2"><b>Call</b> <span class="note">${c.permit ? `limit ${PERMITS[c.permit].limit} ng/L` : ""}</span></td><td>${callPill(c.label.call)}</td><td>${r.callCounted ? callPill(r.gotCall) : ""}</td><td>${r.callCounted ? (r.callOk ? '<span class="pill good">right</span>' : `<span class="pill bad">${r.missed ? "missed exceedance" : r.falseAlarm ? "false alarm" : "wrong"}</span>`) : ""}</td></tr>
      <tr><td colspan="2"><b>Load</b> <span class="note">all quantified PFAS × ${fmt(c.flow)} m³/d</span></td><td class="mono">${fmtLoad(r.goldLoad)} g/d</td><td class="mono">${fmtLoad(r.relLoad)} g/d</td><td>${r.loadOff ? '<span class="pill bad">off &gt;10%</span>' : '<span class="pill good">within 10%</span>'}</td></tr></table></div>
      <div class="note small" style="margin-top:8px"><b>Why this report is in the set:</b> ${esc(c.why)}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("chf-case").innerHTML = CASES.map((c) => `<option value="${c.id}">${c.id} · ${esc(LABS[c.lab].name)} · ${esc(c.trap)}</option>`).join("");
    $("chf-case").value = openCase;
    $("chf-case").onchange = () => { openCase = $("chf-case").value; run(); };
    $("chf-ta").value = fmtJSON(RELEASES[current]);
    $("chf-go").onclick = run;
    drawTabs(); run();
  });

  // exposed for the Node test harness only
  window.__chf = { CASES, RULES, RELEASES, PERMITS, extract, score, loadOf, get lastRel() { return lastRel; } };
})();
