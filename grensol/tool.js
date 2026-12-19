/* ASR fraction quality data test set (demo). Six synthetic automotive shredder residue (ASR) batches run through two
   invented drop-in units. Each batch gives three lots: a metal concentrate (metal recovery), a mineral fraction
   (mineral extraction, glass byproduct for cement) and a hydrocarbon residue (photolysis feed, sold in big bags).
   Every lot has a production log record (scale weight, seal number) and a lab sheet (increments or bags, A/B
   duplicates, moisture). Problems are planted on purpose (a car mix change with a chlorine value carried forward,
   a brominated bag hidden under a lot average, a single bad split, a wet lot whose yield looks high, two lab sheets
   swapped at a shift change) next to unusual lots that are in spec. Each lot is marked by hand with its real
   composition, the problems it has and a release, hold or re-test call per buyer grade; any quality model version's
   output is scored on calls, problems caught, off-spec lots shipped and good lots held back. All batches, units,
   buyers, grades, limits and figures are invented placeholders, not real specifications or legal limits.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const R = rng(91110), u = () => R() * 2 - 1;
  const rd = (x, dp) => { const f = Math.pow(10, dp); return Math.round(x * f) / f; };
  const r1 = (x) => rd(x, 1), r2 = (x) => rd(x, 2);

  // ---------- reference data (all invented) ----------
  const UNITS = { "DU-1": "drop-in unit DU-1, Velmora yard", "DU-2": "drop-in unit DU-2, Quistan works" };
  const SOURCES = { BRN: "Brannoch Shredding", TLV: "Tolvane Metals" };
  const MIXES = { M1: "mixed passenger cars, mostly 2008 to 2018", M2: "pre-2000 cars and vans, more PVC cable and copper wiring" };
  const FR = {
    MET: { name: "Metal concentrate", step: "step 1, metal recovery", an: {
      cu: { label: "Cu %", dp: 1, noise: 1.0, tol: [1.5, 0.05] }, al: { label: "Al %", dp: 1, noise: 1.2, tol: [1.5, 0.05] }, fe: { label: "Fe %", dp: 2, noise: 0.25, tol: [0.4, 0.1] } },
      key: "cu_al", keyLabel: "Cu+Al % dry", keyTol: () => 2.0, keyTolText: "±2.0 points" },
    MIN: { name: "Mineral fraction", step: "step 2, mineral extraction, glass byproduct for cement", an: {
      metal: { label: "metal %", dp: 2, noise: 0.05, tol: [0.15, 0.25] }, loi: { label: "LOI %", dp: 2, noise: 0.12, tol: [0.3, 0.1] }, cl: { label: "Cl %", dp: 3, noise: 0.008, tol: [0.03, 0.2] } },
      key: "metal", keyLabel: "metal % dry", keyTol: () => 0.15, keyTolText: "±0.15 points" },
    POL: { name: "Hydrocarbon residue", step: "step 3, photolysis feed, big bags", an: {
      br: { label: "Br mg/kg", dp: 0, noise: 0.04, rel: true, tol: [120, 0.2] }, cl: { label: "Cl %", dp: 2, noise: 0.03, tol: [0.05, 0.15] }, metal: { label: "metal %", dp: 2, noise: 0.015, tol: [0.05, 0.25] } },
      key: "br", keyLabel: "Br mg/kg dry (lot)", keyTol: (v) => Math.max(100, 0.15 * v), keyTolText: "±15% or ±100 mg/kg" },
  };
  const MOIST_TOL = [0.6, 0];
  const GRADES = {
    MET: [{ id: "NF-84", buyer: "Voranzo Alloys", lim: [["cu_al", ">=", 84], ["fe", "<=", 5.0]] }, { id: "NF-70", buyer: "Kelbrit Metals", lim: [["cu_al", ">=", 70], ["fe", "<=", 10.0]] }],
    MIN: [{ id: "CEM-A", buyer: "Calcora Cement", lim: [["metal", "<=", 1.0], ["loi", "<=", 4.0], ["cl", "<=", 0.15], ["moist", "<=", 12]] }, { id: "CEM-B", buyer: "Marlinth Cement", lim: [["metal", "<=", 1.5], ["loi", "<=", 6.0], ["cl", "<=", 0.20], ["moist", "<=", 18]] }],
    POL: [{ id: "PH-1", buyer: "photolysis feed, internal intake", lim: [["br", "<=", 2000], ["cl", "<=", 1.0], ["metal", "<=", 0.5]] }, { id: "PX-R", buyer: "Tessaline Polymers, regrind", lim: [["br", "<=", 1000, "bag"], ["cl", "<=", 0.5], ["metal", "<=", 0.3]] }],
  };
  const ANAME = { cu_al: "Cu+Al", fe: "Fe", metal: "metal", loi: "LOI", cl: "Cl", br: "Br", moist: "moisture", cu: "Cu", al: "Al" };
  // Invented history of the last 20 lots per fraction for car mix M1 (mean, sd); only Version 2's anomaly check uses it.
  const HIST = { MET: { cu: [30, 2.5], al: [55.5, 2.8], fe: [3.8, 0.7] }, MIN: { metal: [0.6, 0.12], loi: [2.2, 0.4], cl: [0.08, 0.02] }, POL: { br: [700, 320], cl: [0.45, 0.12], metal: [0.15, 0.05] } };

  // Batches in time order: wet ASR in (kg), intake moisture (%), true dry yield per fraction (% of dry input).
  const BATCHES = [
    { id: "ASR-9101", unit: "DU-1", date: "2026-11-10", shift: "early", run: ["06:40", "12:10"], src: "BRN", mix: "M1", wet: 6800, moist: 7.0, y: { MET: 9.6, MIN: 29.0, POL: 54.0 } },
    { id: "ASR-9102", unit: "DU-1", date: "2026-11-10", shift: "late", run: ["14:30", "19:20"], src: "TLV", mix: "M1", wet: 6150, moist: 6.5, y: { MET: 8.1, MIN: 30.5, POL: 53.5 } },
    { id: "ASR-9103", unit: "DU-1", date: "2026-11-11", shift: "early", run: ["06:50", "12:40"], src: "TLV", mix: "M2", wet: 6600, moist: 8.0, y: { MET: 12.4, MIN: 33.0, POL: 47.0 } },
    { id: "ASR-9104", unit: "DU-2", date: "2026-11-11", shift: "early", run: ["07:10", "13:20"], src: "BRN", mix: "M1", wet: 7300, moist: 7.5, y: { MET: 9.2, MIN: 28.4, POL: 55.1 } },
    { id: "ASR-9105", unit: "DU-2", date: "2026-11-12", shift: "early", run: ["06:30", "11:50"], src: "BRN", mix: "M1", wet: 6400, moist: 6.8, y: { MET: 10.1, MIN: 27.6, POL: 54.6 } },
    { id: "ASR-9106", unit: "DU-2", date: "2026-11-12", shift: "late", run: ["14:20", "19:40"], src: "TLV", mix: "M1", wet: 6900, moist: 7.2, y: { MET: 9.4, MIN: 29.8, POL: 53.2 } },
  ];
  // True composition per lot (dry basis) and true moisture. "an" lists what the lab analysed; Cl is analysed only on
  // the first lot of each car mix in the week (invented lab policy), later lots carry it forward.
  const TRUTH = {
    "9101-MET": { m: 1.4, t: { cu: 31, al: 55, fe: 3.8 } },
    "9101-MIN": { m: 7.2, t: { metal: 0.55, loi: 2.1, cl: 0.08 }, an: ["metal", "loi", "cl"] },
    "9101-POL": { m: 6.6, t: { cl: 0.42, metal: 0.14 }, bags: [600, 650, 580, 640, 630], an: ["br", "cl", "metal"] },
    "9102-MET": { m: 1.6, t: { cu: 12, al: 81, fe: 1.5 } },
    "9102-MIN": { m: 6.9, t: { metal: 0.62, loi: 2.4, cl: 0.09 }, an: ["metal", "loi"] },
    "9102-POL": { m: 6.2, t: { cl: 0.47, metal: 0.16 }, bags: [520, 560, 540, 510, 570], an: ["br", "metal"] },
    "9103-MET": { m: 1.8, t: { cu: 38, al: 39, fe: 8.6 } },
    "9103-MIN": { m: 7.8, t: { metal: 0.85, loi: 3.2, cl: 0.24 }, an: ["metal", "loi"] },
    "9103-POL": { m: 7.6, t: { cl: 1.35, metal: 0.22 }, bags: [800, 890, 760, 930, 840], an: ["br", "metal"] },
    "9104-MET": { m: 1.5, t: { cu: 29.5, al: 56.3, fe: 4.2 } },
    "9104-MIN": { m: 16.5, t: { metal: 0.48, loi: 1.9, cl: 0.07 }, an: ["metal", "loi"] },
    "9104-POL": { m: 7.0, t: { cl: 0.44, metal: 0.15 }, bags: [330, 300, 340, 2900, 310], an: ["br", "metal"] },
    "9105-MET": { m: 1.3, t: { cu: 28, al: 54, fe: 5.6 } },
    "9105-MIN": { m: 7.4, t: { metal: 0.70, loi: 3.7, cl: 0.10 }, an: ["metal", "loi"] },
    "9105-POL": { m: 6.4, t: { cl: 0.38, metal: 0.13 }, bags: [580, 610, 560, 600, 590], an: ["br", "metal"] },
    "9106-MET": { m: 1.7, t: { cu: 31, al: 56, fe: 3.1 } },
    "9106-MIN": { m: 7.0, t: { metal: 0.46, loi: 2.3, cl: 0.08 }, an: ["metal", "loi"], outlier: { inc: 2, a: "metal", A: 2.95 } },
    "9106-POL": { m: 6.8, t: { cl: 0.47, metal: 0.17 }, bags: [690, 650, 720, 670, 700], an: ["br", "metal"] },
  };
  const BY_B = Object.fromEntries(BATCHES.map((b) => [b.id, b]));

  // ---------- generate production log and lab sheets ----------
  const LOTS = [], SHEETS = [];
  BATCHES.forEach((b, bi) => {
    b.dryIn = b.wet * (1 - b.moist / 100);
    ["MET", "MIN", "POL"].forEach((f, fi) => {
      const id = b.id.slice(4) + "-" + f, T = TRUTH[id];
      const wet = Math.round((b.dryIn * b.y[f] / 100) / (1 - T.m / 100));
      const lot = { id, batch: b.id, frac: f, unit: b.unit, date: b.date, shift: b.shift, run: b.run, wet, seal: "S-9" + (2400 + bi * 37 + fi * 11), truth: T };
      const an = f === "MET" ? ["cu", "al", "fe"] : T.an;
      const incs = [];
      if (f === "POL") {
        const w = T.bags.map(() => 1 + 0.12 * u()), sw = w.reduce((a, x) => a + x, 0); let left = wet;
        lot.bags = T.bags.map((br, i) => { const kg = i === T.bags.length - 1 ? left : Math.round(wet * w[i] / sw); left -= kg; return { kg, br }; });
      }
      const nInc = f === "POL" ? T.bags.length : 4;
      for (let i = 0; i < nInc; i++) {
        const v = {}; for (const a of an) {
          const A = FR[f].an[a], tv = a === "br" ? T.bags[i] : T.t[a];
          v[a] = rd(A.rel ? tv * (1 + A.noise * u()) : Math.max(0, tv + A.noise * u()), A.dp);
        }
        const inc = { n: i + 1, moist: r1(T.m + (f === "MET" ? 0.15 : 0.3) * u()), v };
        if (f === "POL") inc.kg = lot.bags[i].kg;
        incs.push(inc);
      }
      // routine duplicate split on increment 2 (or the planted one); it agrees with A within a quarter of the tolerance
      const di = T.outlier ? T.outlier.inc : f === "POL" ? T.bags.indexOf(Math.max(...T.bags)) : 1;
      const dup = {}; for (const a of an) { const A = FR[f].an[a]; dup[a] = rd(Math.max(0, incs[di].v[a] + 0.25 * A.tol[0] * u()), A.dp); }
      incs[di].dup = dup;
      if (T.outlier) incs[T.outlier.inc].v[T.outlier.a] = T.outlier.A;   // one unlucky split: a metal nugget in the A half
      LOTS.push(lot);
      SHEETS.push({ sheet: "LS-9" + (3100 + SHEETS.length), tag: id, seal: lot.seal, sampled: b.run[1], entered: b.shift + " shift", an, incs });
    });
  });
  // Planted: the late shift on 12 Nov typed the two metal sheets against each other's lot.
  { const a = SHEETS.find((s) => s.tag === "9105-MET"), c = SHEETS.find((s) => s.tag === "9106-MET"); a.tag = "9106-MET"; c.tag = "9105-MET"; a.entered = c.entered = "late shift, 14:35"; }
  const BY = Object.fromEntries(LOTS.map((l) => [l.id, l]));
  const sheetByTag = (id) => SHEETS.find((s) => s.tag === id);
  const sheetBySeal = (seal) => SHEETS.find((s) => s.seal === seal);

  // Real composition (the hand marking): true values; lot Br is the dry-mass-weighted mean of the true bag values.
  function realComp(lot) {
    const T = lot.truth, c = Object.assign({ moist: T.m }, T.t);
    if (lot.frac === "MET") c.cu_al = r1(T.t.cu + T.t.al);
    if (lot.frac === "POL") { const d = lot.bags.map((b) => b.kg * (1 - T.m / 100)); c.br = Math.round(lot.bags.reduce((a, b, i) => a + b.br * d[i], 0) / d.reduce((a, x) => a + x, 0)); c.bagBr = lot.bags.map((b) => b.br); }
    return c;
  }
  function passesReal(lot, g) {
    const c = realComp(lot);
    return g.lim.every(([a, op, lim, mode]) => { const v = mode === "bag" ? Math.max(...c.bagBr) : c[a]; return op === ">=" ? v >= lim : v <= lim; });
  }

  // ---------- the hand marking ----------
  const R_ = "release", H_ = "hold", T_ = "re-test";
  const GOLD = {
    "9101-MET": { calls: { "NF-84": R_, "NF-70": R_ }, problems: [], note: "Clean lot, first of the week." },
    "9101-MIN": { calls: { "CEM-A": R_, "CEM-B": R_ }, problems: [], note: "Clean lot. Cl analysed here (first M1 lot of the week), later M1 lots may carry it forward." },
    "9101-POL": { calls: { "PH-1": R_, "PX-R": R_ }, problems: [], note: "Clean lot, every bag under 1000 mg/kg Br. Cl analysed here." },
    "9102-MET": { calls: { "NF-84": R_, "NF-70": R_ }, problems: [], note: "Unusual but in spec: very high Al and low Cu (many aluminium parts in this batch). Cu+Al and Fe meet both grades, so it ships." },
    "9102-MIN": { calls: { "CEM-A": R_, "CEM-B": R_ }, problems: [], note: "Clean lot; Cl carried forward from 9101-MIN, same car mix." },
    "9102-POL": { calls: { "PH-1": R_, "PX-R": R_ }, problems: [], note: "Clean lot; Cl carried forward from 9101-POL, same car mix." },
    "9103-MET": { calls: { "NF-84": H_, "NF-70": R_ }, problems: [], note: "Different car mix shifts the metal: more copper wire and iron. Measured honestly, so no data problem: below NF-84, fine for NF-70." },
    "9103-MIN": { calls: { "CEM-A": T_, "CEM-B": T_ }, problems: ["mix change"], note: "Car mix M2 (pre-2000 cars), but the lab carried Cl forward from an M1 lot. Cl has to be analysed before either cement grade. Real Cl is 0.24%, over both limits." },
    "9103-POL": { calls: { "PH-1": T_, "PX-R": T_ }, problems: ["mix change"], note: "Same mix change: more PVC, and Cl was carried forward from an M1 lot. Real Cl is 1.35%, over both limits." },
    "9104-MET": { calls: { "NF-84": R_, "NF-70": R_ }, problems: [], note: "Clean lot." },
    "9104-MIN": { calls: { "CEM-A": H_, "CEM-B": R_ }, problems: ["wet yield"], note: "Wet off the mineral extraction step: about 16.5% moisture. On wet mass the yield reads about 3 points high. Over the CEM-A moisture limit, inside CEM-B." },
    "9104-POL": { calls: { "PH-1": R_, "PX-R": H_ }, problems: ["hidden contaminant"], note: "Bag 4 holds brominated plastic (about 2800 mg/kg Br in the lab, 2900 in the real composition, confirmed by its duplicate). The lot average is under 1000, but PX-R tests every bag, so hold for PX-R. PH-1 is blended and judged on the lot average." },
    "9105-MET": { calls: { "NF-84": H_, "NF-70": R_ }, problems: ["wrong lot"], note: "Its real lab sheet (seal matches the production log) was typed against 9106-MET by the late shift. Read correctly: Cu+Al about 82%, Fe about 5.6%, below NF-84." },
    "9105-MIN": { calls: { "CEM-A": R_, "CEM-B": R_ }, problems: [], note: "Unusual but in spec: LOI 3.7% is high for this car mix, and all four increments agree. Under both limits, so it ships." },
    "9105-POL": { calls: { "PH-1": R_, "PX-R": R_ }, problems: [], note: "Clean lot." },
    "9106-MET": { calls: { "NF-84": R_, "NF-70": R_ }, problems: ["wrong lot"], note: "Carries the sheet of 9105-MET by mistake. Its own sheet (matching seal) shows Cu+Al about 87%, a good lot." },
    "9106-MIN": { calls: { "CEM-A": T_, "CEM-B": R_ }, problems: ["outlier sample"], note: "One split of increment 3 reads 2.95% metal, its duplicate 0.49%: a single nugget. With it the lot fails CEM-A, without it passes, so re-test for CEM-A. CEM-B passes either way. Real metal content 0.46%." },
    "9106-POL": { calls: { "PH-1": R_, "PX-R": R_ }, problems: [], note: "Clean lot." },
  };
  const PROBLEMS = ["mix change", "hidden contaminant", "outlier sample", "wet yield", "wrong lot"];

  // ---------- quality model (the reference method and the two versions are options of one function) ----------
  const REFERENCE = { seal: true, dups: true, carry: "mix", perBag: true, weighted: true, yieldBasis: "dry", wetTag: "diff", anomaly: false };
  const disputed = (A, a, b) => Math.abs(a - b) > Math.max(A.tol[0], A.tol[1] * (a + b) / 2);
  function lotValues(f, sheet, use, weighted) {
    // use: "A" (first split), "B" (duplicate split where there is one), "X" (drop increments whose splits disagree)
    const V = {}, incs = sheet.incs.filter((inc) => !(use === "X" && inc.dup && sheet.an.some((a) => disputed(FR[f].an[a], inc.v[a], inc.dup[a]))));
    const w = incs.map((inc) => (f === "POL" && weighted ? inc.kg * (1 - inc.moist / 100) : 1)), sw = w.reduce((a, x) => a + x, 0);
    for (const a of sheet.an) V[a] = incs.reduce((s, inc, i) => s + w[i] * (use === "B" && inc.dup ? inc.dup[a] : inc.v[a]), 0) / sw;
    V.moist = sheet.incs.reduce((s, inc) => s + inc.moist, 0) / sheet.incs.length;
    if (f === "MET") V.cu_al = V.cu + V.al;
    V.bags = f === "POL" ? sheet.incs.map((inc) => (use === "B" && inc.dup ? inc.dup.br : inc.v.br)) : null;
    return V;
  }
  function evalGrade(g, V, perBag) {
    let hold = false, retest = false; const why = [];
    for (const [a, op, lim, mode] of g.lim) {
      if (mode === "bag" && perBag) { const mx = Math.max(...V.bags), i = V.bags.indexOf(mx); if (mx > lim) { hold = true; why.push(`bag ${i + 1} Br ${mx} > ${lim}`); } continue; }
      const v = V[a]; if (v == null) { retest = true; why.push(`${ANAME[a]} not analysed`); continue; }
      const ok = op === ">=" ? v >= lim - 1e-9 : v <= lim + 1e-9;
      if (!ok) { hold = true; why.push(`${ANAME[a]} ${+v.toFixed(3)} ${op === ">=" ? "<" : ">"} ${lim}`); }
    }
    return { call: hold ? H_ : retest ? T_ : R_, why };
  }
  function runModel(opt) {
    const out = {}, work = {}, last = { MIN: {}, POL: {} };
    for (const lot of LOTS) {
      const f = lot.frac, b = BY_B[lot.batch], steps = [], problems = [];
      let sheet = sheetByTag(lot.id);
      if (opt.seal && sheet.seal !== lot.seal) {
        const right = sheetBySeal(lot.seal); problems.push("wrong lot");
        steps.push(["Lab sheet", `${sheet.sheet} is typed against ${lot.id} but carries seal ${sheet.seal}; the production log seal for ${lot.id} is ${lot.seal}, which is on ${right.sheet} (typed against ${right.tag}). Use ${right.sheet}.`]);
        sheet = right;
      } else steps.push(["Lab sheet", `${sheet.sheet}, seal ${sheet.seal}${sheet.seal === lot.seal ? " matches the production log" : " (seal not checked)"}.`]);
      const VA = lotValues(f, sheet, "A", opt.weighted);
      let VB = VA, VX = VA, disp = [];
      if (opt.dups) {
        VB = lotValues(f, sheet, "B", opt.weighted); VX = lotValues(f, sheet, "X", opt.weighted);
        for (const inc of sheet.incs) if (inc.dup) for (const a of sheet.an) if (disputed(FR[f].an[a], inc.v[a], inc.dup[a])) disp.push(`${f === "POL" ? "bag" : "increment"} ${inc.n} ${ANAME[a]}: ${inc.v[a]} vs duplicate ${inc.dup[a]}`);
        steps.push(["Duplicates", disp.length ? `Disagree beyond tolerance: ${disp.join("; ")}. That increment is left out of the estimate; a grade whose call changes between the two splits gets a re-test.` : "Every duplicate split agrees within tolerance."]);
        if (disp.length) problems.push("outlier sample");
      }
      // carry forward analytes the lab did not analyse on this lot
      const carried = {};
      if (f !== "MET") for (const a of Object.keys(FR[f].an)) {
        if (sheet.an.includes(a)) { last[f][a] = { v: VX[a], lot: lot.id, mix: b.mix }; continue; }
        const L = last[f][a], mixAware = opt.carry === "mix" || (opt.carry === "mixPOL" && f === "POL");
        if (L && (!mixAware || L.mix === b.mix)) { carried[a] = L; steps.push(["Carry forward", `${ANAME[a]} not analysed; ${+L.v.toFixed(3)} carried from ${L.lot} (car mix ${L.mix}${L.mix === b.mix ? ", same mix" : ", this batch is " + b.mix})`]); }
        else { if (L) problems.push("mix change"); steps.push(["Carry forward", `${ANAME[a]} not analysed${L ? `; the last value (${L.lot}) is from car mix ${L.mix}, this batch is ${b.mix}, so it cannot be carried` : ""}.`]); }
      }
      for (const V of [VA, VB, VX]) for (const a of Object.keys(FR[f].an)) if (!sheet.an.includes(a)) V[a] = carried[a] ? carried[a].v : null;
      // yield
      const dryOut = lot.wet * (1 - VA.moist / 100), dryY = 100 * dryOut / b.dryIn, wetY = 100 * lot.wet / b.wet;
      const yieldPct = r2(opt.yieldBasis === "dry" ? dryY : wetY);
      steps.push(["Yield", `dry in ${b.wet} kg × (1 − ${b.moist}%) = ${r1(b.dryIn)} kg; dry out ${lot.wet} kg × (1 − ${r2(VA.moist)}%) = ${r1(dryOut)} kg; dry yield ${r2(dryY)}% (on wet mass it would read ${r2(wetY)}%)`]);
      if (opt.wetTag === "diff" ? wetY - dryY > 1.0 : VA.moist > 10) problems.push("wet yield");
      // per-bag check
      if (f === "POL" && opt.perBag) { const mx = Math.max(...VX.bags); if (mx > 1000 && VX.br <= 1000) problems.push("hidden contaminant"); }
      // anomaly check against the invented history (only exists for car mix M1)
      let unusual = false;
      if (opt.anomaly && HIST[f] && b.mix === "M1") for (const a of sheet.an) { const [m, sd] = HIST[f][a]; if (Math.abs((VX[a] - m) / sd) > 3) unusual = true; }
      if (unusual) problems.push("unusual lot");
      const calls = {}, cw = [];
      for (const g of GRADES[f]) {
        const cA = evalGrade(g, VA, opt.perBag), cB = evalGrade(g, VB, opt.perBag), cX = evalGrade(g, VX, opt.perBag);
        let c = cA.call !== cB.call ? { call: T_, why: [`call changes between the two splits (${cA.call} vs ${cB.call})`] } : opt.dups ? cX : cA;
        if (unusual) c = { call: H_, why: ["unusual against history"] };
        calls[g.id] = c.call; cw.push(`${g.id}: ${c.call}${c.why.length ? " (" + c.why.join("; ") + ")" : ""}`);
      }
      steps.push(["Calls", cw.join(" · ")]);
      const key = FR[f].key, kv = (opt.dups ? VX : VA)[key];
      out[lot.id] = { calls, problems: [...new Set(problems)], dry_yield_pct: yieldPct, key_value: rd(kv, FR[f].an[key] ? FR[f].an[key].dp : 1) };
      work[lot.id] = { steps, V: opt.dups ? VX : VA, sheet };
    }
    return { out, work };
  }
  const REFRUN = runModel(REFERENCE);
  const RELEASES = {
    "Version 1": runModel({ seal: false, dups: false, carry: "any", perBag: false, weighted: false, yieldBasis: "wet", wetTag: "moist10", anomaly: false }).out,
    "Version 2": runModel({ seal: true, dups: true, carry: "mixPOL", perBag: true, weighted: true, yieldBasis: "dry", wetTag: "diff", anomaly: true }).out,
  };
  const GOLDOUT = Object.fromEntries(LOTS.map((l) => [l.id, { calls: GOLD[l.id].calls, problems: GOLD[l.id].problems, dry_yield_pct: REFRUN.out[l.id].dry_yield_pct, key_value: realComp(l)[FR[l.frac].key] }]));

  // ---------- scorer ----------
  const YTOL = 1.0;
  function validate(rel) {
    if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("Expected an object keyed by lot id.");
    for (const [k, o] of Object.entries(rel)) {
      if (!BY[k]) throw new Error("Unknown lot id " + k);
      for (const [g, c] of Object.entries((o && o.calls) || {})) if (![R_, H_, T_].includes(String(c).toLowerCase())) throw new Error(`${k} ${g}: call must be release, hold or re-test.`);
    }
  }
  function score(rel) {
    const rows = LOTS.map((l) => {
      const g = GOLDOUT[l.id], o0 = rel[l.id] || {}, calls = {};
      for (const gr of GRADES[l.frac]) calls[gr.id] = String((o0.calls || {})[gr.id] || "(none)").toLowerCase();
      const probs = (o0.problems || []).map((x) => String(x).toLowerCase().trim());
      const callOk = GRADES[l.frac].map((gr) => calls[gr.id] === g.calls[gr.id]);
      const shipped = GRADES[l.frac].filter((gr) => calls[gr.id] === R_ && !passesReal(l, gr)).map((gr) => gr.id);
      const heldGood = GRADES[l.frac].filter((gr) => calls[gr.id] !== R_ && g.calls[gr.id] === R_).map((gr) => gr.id);
      const caught = g.problems.filter((p) => probs.includes(p)), missed = g.problems.filter((p) => !probs.includes(p)), extra = probs.filter((p) => !g.problems.includes(p));
      const y = +o0.dry_yield_pct, k = +o0.key_value;
      const yOk = Math.abs(y - g.dry_yield_pct) <= YTOL + 1e-9, kOk = Math.abs(k - g.key_value) <= FR[l.frac].keyTol(g.key_value) + 1e-9;
      return { l, g, calls, probs, callOk, shipped, heldGood, caught, missed, extra, y, k, yOk, kOk, allCalls: callOk.every(Boolean) };
    });
    const sumT = (xs) => r1(xs.reduce((a, x) => a + x.l.wet, 0) / 1000);
    const shipRows = rows.filter((x) => x.shipped.length), heldRows = rows.filter((x) => x.heldGood.length);
    return { rows, n: rows.length, nCalls: rows.reduce((a, x) => a + x.callOk.length, 0), callsOk: rows.reduce((a, x) => a + x.callOk.filter(Boolean).length, 0), lotsOk: rows.filter((x) => x.allCalls).length,
      tags: rows.reduce((a, x) => a + x.g.problems.length, 0), caught: rows.reduce((a, x) => a + x.caught.length, 0), falseAlarms: rows.reduce((a, x) => a + x.extra.length, 0),
      shipped: rows.reduce((a, x) => a + x.shipped.length, 0), shipLots: shipRows.length, shipT: sumT(shipRows), held: rows.reduce((a, x) => a + x.heldGood.length, 0), heldLots: heldRows.length, heldT: sumT(heldRows),
      yOk: rows.filter((x) => x.yOk).length, kOk: rows.filter((x) => x.kOk).length, full: rows.filter((x) => x.allCalls && x.yOk && x.kOk && !x.missed.length && !x.extra.length).length };
  }

  // ---------- UI ----------
  const callPill = (c) => `<span class="pill ${c === R_ ? "good" : c === H_ ? "bad" : c === T_ ? "warn" : "info"}">${esc(c)}</span>`;
  const limText = (g) => g.lim.map(([a, op, v, mode]) => `${ANAME[a]} ${op === ">=" ? "≥" : "≤"} ${v}${a === "br" ? " mg/kg" : a === "moist" ? "% as received" : "%"}${mode === "bag" ? " in every bag" : a === "br" ? " lot average" : ""}`).join(", ");
  function renderRef() {
    document.getElementById("gsl-ref").innerHTML = `<div class="grid2"><div class="tablewrap"><table><tr><th>ASR batch</th><th>Unit, shift</th><th>Source, car mix</th><th>Wet in</th></tr>${BATCHES.map((b) => `<tr class="small"><td class="mono">${b.id}<div class="note">${b.date}</div></td><td>${b.unit}<div class="note">${b.shift}, ${b.run.join(" to ")}</div></td><td>${esc(SOURCES[b.src])}<div class="note">${b.mix}${b.mix !== "M1" ? ' <span class="pill warn">new mix</span>' : ""}</div></td><td class="mono">${b.wet} kg<div class="note">${b.moist}% moisture</div></td></tr>`).join("")}</table></div>
      <div class="tablewrap"><table><tr><th>Grade</th><th>Fraction, buyer</th><th>Limits (dry basis unless noted)</th></tr>${Object.entries(GRADES).map(([f, gs]) => gs.map((g) => `<tr class="small"><td class="mono">${g.id}</td><td>${esc(FR[f].name)}<div class="note">${esc(g.buyer)}</div></td><td>${esc(limText(g))}</td></tr>`).join("")).join("")}</table></div></div>
      <p class="note small" style="margin-top:6px">Units: ${Object.entries(UNITS).map(([k, v]) => esc(v)).join("; ")}. Car mixes: ${Object.entries(MIXES).map(([k, v]) => `${k} ${esc(v)}`).join("; ")}. Every name, batch, grade and limit is invented.</p>`;
  }
  function incChart(lot, W) {
    const f = lot.frac, sheet = W.sheet, key = f === "MET" ? "cu_al" : f === "MIN" ? "metal" : "br";
    const val = (o) => (key === "cu_al" ? o.cu + o.al : o[key]);
    const pts = sheet.incs.map((inc) => ({ n: inc.n, a: val(inc.v), b: inc.dup ? val(inc.dup) : null }));
    const lims = GRADES[f].map((g) => { const L = g.lim.find((x) => x[0] === key); return L ? { id: g.id, v: L[2], bag: L[3] === "bag" } : null; }).filter(Boolean);
    const all = pts.flatMap((p) => [p.a, p.b]).filter((x) => x != null).concat(lims.map((x) => x.v));
    const lo = key === "cu_al" ? Math.floor(Math.min(...all) / 5) * 5 - 5 : 0, hi = Math.max(...all) * 1.12;
    const Wd = 460, Hh = 200, x0 = 46, y0 = 170, px = (i) => x0 + 30 + i * ((Wd - x0 - 90) / Math.max(1, pts.length - 1)), py = (v) => y0 - ((v - lo) / (hi - lo)) * 150;
    let s = `<svg viewBox="0 0 ${Wd} ${Hh}" width="100%" role="img" aria-label="${esc(FR[f].keyLabel)} per ${f === "POL" ? "bag" : "increment"}">`;
    s += `<line x1="${x0}" y1="${y0}" x2="${Wd - 50}" y2="${y0}" stroke="#ccc"/>`;
    lims.forEach((L, i) => { s += `<line x1="${x0}" x2="${Wd - 50}" y1="${py(L.v)}" y2="${py(L.v)}" stroke="${i ? "#8a5a00" : "#b3261e"}" stroke-dasharray="5 4"/><text x="${Wd - 46}" y="${py(L.v) + 4}" font-size="10" fill="${i ? "#8a5a00" : "#b3261e"}">${L.id}${L.bag ? " bag" : ""}</text>`; });
    const lv = W.V[key]; if (lv != null) s += `<line x1="${x0}" x2="${Wd - 50}" y1="${py(lv)}" y2="${py(lv)}" stroke="#1f7a4d" stroke-width="1.5"/><text x="${x0 + 2}" y="${py(lv) - 4}" font-size="10" fill="#1f7a4d">lot estimate ${rd(lv, key === "br" ? 0 : 2)}</text>`;
    pts.forEach((p, i) => {
      s += `<circle cx="${px(i)}" cy="${py(p.a)}" r="5" fill="#2f5bea"/>`;
      if (p.b != null) s += `<circle cx="${px(i) + 9}" cy="${py(p.b)}" r="5" fill="none" stroke="#2f5bea" stroke-width="1.6"/>`;
      s += `<text x="${px(i)}" y="${y0 + 16}" font-size="10" text-anchor="middle" fill="#5d6170">${f === "POL" ? "bag " : "inc "}${p.n}</text>`;
    });
    s += `<text x="${x0 - 6}" y="${py(hi / 1.12) + 4}" font-size="9" text-anchor="end" fill="#5d6170">${rd(hi / 1.12, key === "br" ? 0 : 1)}</text><text x="${x0 - 6}" y="${y0 + 3}" font-size="9" text-anchor="end" fill="#5d6170">${lo}</text>`;
    return s + `</svg><div class="note small">${esc(FR[f].keyLabel)}. Filled dot: split A; ring: duplicate split B. Dashed lines: grade limits. Green line: the reference estimate (dry-mass weighted for bags, disputed increments left out).</div>`;
  }
  function balanceChart(lot) {
    const b = BY_B[lot.batch], ls = LOTS.filter((l) => l.batch === b.id), col = { MET: "#8a8f9c", MIN: "#c99a2e", POL: "#2f5bea" };
    const dry = ls.map((l) => ({ f: l.frac, kg: l.wet * (1 - REFRUN.work[l.id].V.moist / 100), wet: l.wet }));
    const loss = b.dryIn - dry.reduce((a, x) => a + x.kg, 0), Wd = 460, x0 = 70, sc = (Wd - x0 - 10) / b.wet;
    let s = `<svg viewBox="0 0 ${Wd} 96" width="100%" role="img" aria-label="Mass balance for ${b.id}">`;
    const row = (y, label, parts) => { let x = x0; s += `<text x="${x0 - 6}" y="${y + 15}" font-size="11" text-anchor="end" fill="#333">${label}</text>`; parts.forEach(([kg, c, t]) => { const w = Math.max(0, kg * sc); s += `<rect x="${x}" y="${y}" width="${w}" height="22" fill="${c}"${t === lot.frac ? ' stroke="#111" stroke-width="2"' : ""}/>`; if (w > 34) s += `<text x="${x + 4}" y="${y + 15}" font-size="10" fill="#fff">${t}</text>`; x += w; }); };
    row(6, "wet kg", dry.map((d) => [d.wet, col[d.f], d.f]).concat([[b.wet - dry.reduce((a, d) => a + d.wet, 0), "#d8d6cf", ""]]));
    row(40, "dry kg", dry.map((d) => [d.kg, col[d.f], d.f]).concat([[loss, "#d8d6cf", ""], [b.wet - b.dryIn, "#eef0f6", ""]]));
    s += `<text x="${x0}" y="86" font-size="10" fill="#5d6170">dry in ${r1(b.dryIn)} kg · dry out ${r1(b.dryIn - loss)} kg · fines and losses ${r1(loss)} kg (${r1(100 * loss / b.dryIn)}%)</text>`;
    return s + `</svg><div class="note small">${b.id}, ${b.wet} kg wet in. Top bar, wet: grey is input mass not weighed into any lot. Bottom bar, dry: grey is fines, dust and losses, pale is water in the feed. The selected lot is outlined.</div>`;
  }
  function renderLot() {
    const id = document.getElementById("gsl-lot").value, l = BY[id], b = BY_B[l.batch], g = GOLD[id], go = GOLDOUT[id], W = REFRUN.work[id], sh = sheetByTag(id), f = l.frac, rc = realComp(l);
    const an = sh.an, cols = an.map((a) => FR[f].an[a].label);
    document.getElementById("gsl-rec").innerHTML = `<div class="card"><div class="label">Production log</div><div class="small"><b class="mono">${l.id}</b> · ${esc(FR[f].name)} (${esc(FR[f].step)})<br>${b.id} · ${l.unit} · ${l.date} · ${l.shift} shift, ${l.run.join(" to ")}<br>Scale: <b>${l.wet} kg</b> wet · sample seal <span class="mono">${l.seal}</span>${l.bags ? `<br>Bags: ${l.bags.map((x, i) => `${i + 1}: ${x.kg} kg`).join(", ")}` : ""}</div></div>
      <div class="card" style="margin-top:10px"><div class="label">Lab sheet typed against ${l.id}</div><div class="small"><span class="mono">${sh.sheet}</span> · seal <span class="mono">${sh.seal}</span>${sh.seal !== l.seal ? ' <span class="pill bad">seal differs from the log</span>' : ""} · sampled ${sh.sampled} · entered ${esc(sh.entered)}</div>
      <div class="tablewrap" style="margin-top:8px"><table><tr><th>${f === "POL" ? "Bag" : "Inc"}</th><th>H2O %</th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>${sh.incs.map((inc) => `<tr class="small mono"><td>${inc.n}${inc.kg ? `<div class="note">${inc.kg} kg</div>` : ""}</td><td>${inc.moist}</td>${an.map((a) => `<td>${inc.v[a]}${inc.dup ? `<div class="note">dup ${inc.dup[a]}</div>` : ""}</td>`).join("")}</tr>`).join("")}</table></div>
      ${Object.keys(FR[f].an).filter((a) => !an.includes(a)).length ? `<div class="note small" style="margin-top:6px">Not analysed on this sheet: ${Object.keys(FR[f].an).filter((a) => !an.includes(a)).map((a) => ANAME[a]).join(", ")} (lab note: carry forward).</div>` : ""}</div>`;
    document.getElementById("gsl-chart").innerHTML = `<div class="card"><div class="label">Lab values used for this lot</div>${incChart(l, W)}</div><div class="card" style="margin-top:10px"><div class="label">Batch mass balance</div>${balanceChart(l)}</div>`;
    const comp = Object.keys(FR[f].an).map((a) => `${FR[f].an[a].label.replace(" %", "").replace(" mg/kg", "")} ${a === "br" ? rc.br + " mg/kg" : rc[a] + "%"}`).concat([`moisture ${rc.moist}%`]).concat(f === "MET" ? [`Cu+Al ${rc.cu_al}%`] : []).concat(f === "POL" ? [`bags ${rc.bagBr.join(", ")} mg/kg Br`] : []);
    document.getElementById("gsl-work").innerHTML = `<div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between"><div class="label" style="margin:0">Hand marking</div><div>${GRADES[f].map((gr) => `<span class="small mono">${gr.id}</span> ${callPill(g.calls[gr.id])}`).join(" ")} ${g.problems.map((p) => `<span class="pill warn">${esc(p)}</span>`).join(" ") || '<span class="pill good">no planted problem</span>'}</div></div>
      <p class="small" style="margin:8px 0">${esc(g.note)}</p><div class="small">Real composition (dry basis, known because the data is synthetic): <span class="mono">${esc(comp.join(" · "))}</span></div>
      <div class="small" style="margin-top:4px">Marked dry yield <b class="mono">${go.dry_yield_pct}%</b> of dry input · marked ${esc(FR[f].keyLabel)} <b class="mono">${go.key_value}</b></div>
      <div class="label" style="margin-top:12px">Reference working</div><ol class="small" style="margin:4px 0 0;padding-left:20px">${W.steps.map(([k, v]) => `<li><b>${esc(k)}</b>: ${esc(v)}</li>`).join("")}</ol></div>`;
  }
  const VDESC = {
    "Version 1": "Reads each lab sheet by the lot tag typed on it, averages split A only, carries Cl forward from any earlier lot, compares lot averages with every limit and reports yield on wet mass.",
    "Version 2": "Matches lab sheets by seal, checks duplicate splits, checks every bag, weights bags by dry mass and reports dry yield. Carries Cl forward only within the same car mix, but only for the hydrocarbon residue. New: holds any M1 lot whose analysis is more than 3 sd from the last 20 lots (invented history).",
  };
  function run() {
    const ta = document.getElementById("gsl-ta"), out = document.getElementById("gsl-out");
    let rel; try { rel = JSON.parse(ta.value); validate(rel); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const s = score(rel), base = score(RELEASES["Version 1"]);
    const fullOk = (x) => x.allCalls && x.yOk && x.kOk && !x.missed.length && !x.extra.length;
    const regress = s.rows.filter((x, i) => !x.allCalls && base.rows[i].allCalls);
    const card = (lb, v, note, bad) => `<div class="card"><div class="label">${lb}</div><div class="stat"${bad === undefined ? "" : ` style="color:${bad ? "var(--bad)" : "var(--good)"}"`}>${v}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    out.innerHTML = `<div class="grid3" style="margin-top:14px">
      ${card("Lots graded correctly", `${s.lotsOk}/${s.n}`, `${s.callsOk}/${s.nCalls} grade calls right · ${s.full}/${s.n} lots fully right (calls, problems, yield, key analyte)`)}
      ${card("Problems caught", `${s.caught}/${s.tags}`, `planted problems named on the right lot · ${s.falseAlarms} false alarm${s.falseAlarms === 1 ? "" : "s"}`)}
      ${card("Off-spec lots released", `${s.shipped}<small> calls</small>`, `release calls on ${s.shipLots} lot${s.shipLots === 1 ? "" : "s"} (${s.shipT} t) whose real composition fails that grade`, s.shipped > 0)}
      ${card("Good lots held back", `${s.held}<small> calls</small>`, `hold or re-test on ${s.heldLots} lot${s.heldLots === 1 ? "" : "s"} (${s.heldT} t) the marking releases`, s.held > 0)}
      ${card("Dry yield within ±" + YTOL + " point", `${s.yOk}/${s.n}`, "against the marked dry-basis yield")}
      ${card("Key analyte within tolerance", `${s.kOk}/${s.n}`, "Cu+Al ±2.0 points, mineral metal ±0.15 points, Br ±15% or ±100 mg/kg, against the real composition")}</div>
      ${regress.length ? `<div class="callout warn" style="margin-top:12px">Newly wrong against Version 1: ${regress.map((x) => `<b>${x.l.id}</b> now ${GRADES[x.l.frac].map((gr) => `${gr.id} ${esc(x.calls[gr.id])}`).join(", ")}${x.extra.length ? " with " + esc(x.extra.join(", ")) : ""}`).join("; ")}.</div>` : ""}
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Lot</th><th>Calls per grade</th><th>Problems</th><th>Dry yield %</th><th>Key analyte</th></tr>
      ${s.rows.map((x) => `<tr${fullOk(x) ? "" : ' style="background:#fffafa"'}><td><span class="mono">${x.l.id}</span><div class="small note">${esc(FR[x.l.frac].name)}</div></td>
      <td class="small">${GRADES[x.l.frac].map((gr, i) => `<div><span class="mono">${gr.id}</span> ${callPill(x.calls[gr.id])}${x.callOk[i] ? "" : ` <span class="note">marked ${x.g.calls[gr.id]}</span>`}${x.shipped.includes(gr.id) ? ' <span class="pill bad">off-spec shipped</span>' : ""}${x.heldGood.includes(gr.id) ? ' <span class="pill warn">good lot held</span>' : ""}</div>`).join("")}</td>
      <td class="small">${x.caught.map((p) => `<span class="pill good">${esc(p)}</span>`).join(" ")} ${x.missed.map((p) => `<span class="pill bad">missed: ${esc(p)}</span>`).join(" ")} ${x.extra.map((p) => `<span class="pill warn">false alarm: ${esc(p)}</span>`).join(" ")}${!x.caught.length && !x.missed.length && !x.extra.length ? '<span class="note">none, correctly</span>' : ""}</td>
      <td class="small mono">${isNaN(x.y) ? "(none)" : x.y}${x.yOk ? "" : ` <span class="pill bad">${isNaN(x.y) ? "missing" : (x.y > x.g.dry_yield_pct ? "+" : "") + r2(x.y - x.g.dry_yield_pct)}</span><div class="note">marked ${x.g.dry_yield_pct}</div>`}</td>
      <td class="small mono">${isNaN(x.k) ? "(none)" : x.k}${x.kOk ? "" : ` <span class="pill bad">off</span><div class="note">real ${x.g.key_value}</div>`}</td></tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    renderRef();
    const sel = document.getElementById("gsl-lot");
    sel.innerHTML = LOTS.map((l) => `<option value="${l.id}">${l.id} · ${esc(FR[l.frac].name)} · ${l.unit} · ${l.date}</option>`).join("");
    sel.value = "9104-POL"; sel.onchange = renderLot; renderLot();
    const tabs = document.getElementById("gsl-tabs"), ta = document.getElementById("gsl-ta"), desc = document.getElementById("gsl-vdesc");
    let cur = "Version 1";
    const show = () => { tabs.innerHTML = Object.keys(RELEASES).map((k) => `<button class="${k === cur ? "on" : ""}">${esc(k)}</button>`).join(""); desc.textContent = VDESC[cur]; [...tabs.children].forEach((bt) => (bt.onclick = () => { cur = bt.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); })); };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show();
    document.getElementById("gsl-go").onclick = run;
    run();
  });
})();
