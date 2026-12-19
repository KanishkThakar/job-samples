/* CO2 storage verification data test set (demo). Twelve synthetic CO2 curing runs from two invented precast plants:
   gas flow, chamber pressure, temperature and CO2 level every 10 minutes, the supply tank scale, batch records, mix
   recipes and a mass-gain sample. Problems are planted on purpose (a flow meter dropout, a run record duplicated after
   a restart, a wet mass-gain reading, a mid-week recipe change, an early stop that vents CO2, a sensor clock an hour
   behind) next to unusual runs that are valid. Each run is marked by hand with accept, flag or reject and the problems
   it has; the stored-CO2 and cement-saving figures come from the reference method below. Any verifier version's output
   is scored on decisions, problems caught, false alarms and figure error. All plants, runs, recipes and figures are
   invented; the method is a simplified placeholder, not a certification methodology. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r1 = (x) => Math.round(x * 10) / 10;
  const hm = (m) => { const d = ((m % 1440) + 1440) % 1440; return String(Math.floor(d / 60)).padStart(2, "0") + ":" + String(d % 60).padStart(2, "0"); };
  const STEP = 10;            // minutes per log row
  const M_CO2 = 0.04401;      // kg/mol
  const R_GAS = 8.314;        // J/(mol K)
  const P_AIR = 0.2;          // bar abs left in the chamber after the vacuum step (invented process setting)
  // Simplified placeholder thresholds (invented for this test set, not from any standard or methodology)
  const TH = { meterVsTank: 0.03, massCheck: 0.15, ventP: 1.5, flatP: 0.02, offsetMin: 10 };

  // ---------- plants, chambers, mixes (all invented) ----------
  const PLANTS = {
    P1: { name: "Varnholt Precast Works", note: "Sensor and production clocks agree." },
    P2: { name: "Kilnmere Blocks", note: "Maintenance log: sensor gateway replaced on 2026-11-11." },
  };
  const CHAMBERS = { "P1-C1": { plant: "P1", vfree: 14 }, "P1-C2": { plant: "P1", vfree: 18 }, "P2-C1": { plant: "P2", vfree: 22 } };
  const PRODUCTS = { "PB-80": "paving block 80 mm", "HB-200": "hollow block 200 mm", "KB-150": "kerb 150 mm" };
  // Reference mixes: the approved non-CO2-cured recipe for a product and strength class = the cement-saving baseline.
  const REF = { "PB-80|C35": 340, "PB-80|C30": 300, "HB-200|C20": 260, "KB-150|C40": 380 };
  const RECIPES = {
    "PB80-C35-CO2": { product: "PB-80", cls: "C35", cement: 290 },
    "PB80-C30-CO2": { product: "PB-80", cls: "C30", cement: 270, note: "used from 2026-11-11 after an order change" },
    "HB200-C20-CO2": { product: "HB-200", cls: "C20", cement: 225 },
    "KB150-C40-CO2": { product: "KB-150", cls: "C40", cement: 330 },
  };
  const WEEK_PLAN = { "PB-80": "C35", "HB-200": "C20", "KB-150": "C40" }; // week 46 plan: strength class per product

  // ---------- run specs: the physics truth each log is generated from ----------
  // H hold rows (flow on), S soak rows (valve shut, pressure falls), pEnd/tEnd chamber state before the vent,
  // upt = true kg CO2 bound per m3, gap = valve-shut rows inside the hold (valid), drop = meter rows that read zero
  // while gas flowed, clock = sensor clock minus true time (min), wet = mass gain weighed before drying.
  const SPECS = [
    { id: "RUN-9101", ch: "P1-C1", date: "2026-11-09", start: 360, recipe: "PB80-C35-CO2", vols: [5.2, 4.8, 5.0, 5.1], H: 12, S: 6, pEnd: 1.10, tEnd: 40, upt: 15.0 },
    { id: "RUN-9102", ch: "P1-C1", date: "2026-11-09", start: 840, recipe: "PB80-C35-CO2", vols: [5.0, 5.0, 4.9, 5.3], H: 12, S: 6, pEnd: 1.09, tEnd: 41, upt: 15.2, drop: [4, 9] },
    { id: "RUN-9103", ch: "P1-C2", date: "2026-11-10", start: 390, recipe: "HB200-C20-CO2", vols: [6.0, 6.2, 5.8, 6.1, 5.9], H: 10, S: 8, pEnd: 1.12, tEnd: 38, upt: 11.0 },
    { id: "RUN-9104", dupOf: "RUN-9103", restartAt: 450 },
    { id: "RUN-9105", ch: "P1-C1", date: "2026-11-10", start: 780, recipe: "PB80-C35-CO2", vols: [5.1, 5.2, 4.7, 5.0], H: 12, S: 6, pEnd: 1.11, tEnd: 40, upt: 14.8, wet: true },
    { id: "RUN-9106", ch: "P1-C1", date: "2026-11-12", start: 360, recipe: "PB80-C30-CO2", vols: [5.0, 5.1, 5.2, 4.9], H: 12, S: 6, pEnd: 1.10, tEnd: 39, upt: 14.6 },
    { id: "RUN-9107", ch: "P1-C2", date: "2026-11-12", start: 840, recipe: "HB200-C20-CO2", vols: [6.1, 5.9, 6.0, 6.0, 6.2], H: 9, S: 0, pEnd: 1.86, tEnd: 37, upt: 7.4, early: true },
    { id: "RUN-9108", ch: "P2-C1", date: "2026-11-10", start: 300, recipe: "KB150-C40-CO2", vols: [4.4, 4.6, 4.5, 4.5, 4.3], H: 14, S: 6, pEnd: 1.10, tEnd: 42, upt: 13.0, gap: [5, 7] },
    { id: "RUN-9109", ch: "P2-C1", date: "2026-11-12", start: 300, recipe: "KB150-C40-CO2", vols: [4.5, 4.4, 4.6, 4.5, 4.4], H: 14, S: 6, pEnd: 1.11, tEnd: 41, upt: 13.2, clock: -60 },
    { id: "RUN-9110", ch: "P2-C1", date: "2026-11-09", start: 300, recipe: "KB150-C40-CO2", vols: [4.6, 4.5, 4.4, 4.5, 4.5], H: 18, S: 8, pEnd: 1.08, tEnd: 44, upt: 22.0, trial: true },
    { id: "RUN-9111", ch: "P2-C1", date: "2026-11-13", start: 300, recipe: "KB150-C40-CO2", vols: [4.3, 4.6, 4.5, 4.4, 4.7], H: 14, S: 6, pEnd: 1.10, tEnd: 42, upt: 12.9, clock: -60 },
    { id: "RUN-9112", ch: "P1-C2", date: "2026-11-13", start: 600, recipe: "HB200-C20-CO2", vols: [2.4], H: 6, S: 4, pEnd: 1.12, tEnd: 36, upt: 10.6 },
  ];
  // Hand marking: decision and planted problems per run (figures come from the reference method).
  const GOLD = {
    "RUN-9101": { decision: "accept", problems: [], note: "Plain run." },
    "RUN-9102": { decision: "flag", problems: ["sensor dropout"], note: "Flow meter reads zero for an hour while pressure is held at set point: gas was flowing. The tank scale gives the injected mass; a person confirms before it is certified." },
    "RUN-9103": { decision: "accept", problems: [], note: "Plain run; RUN-9104 duplicates its batches." },
    "RUN-9104": { decision: "reject", problems: ["duplicate batch"], note: "Run record re-created after a controller restart at shift change; same five batches as RUN-9103, which already counts them." },
    "RUN-9105": { decision: "flag", problems: ["wet weight"], note: "Mass gain weighed 30 minutes after the cycle, not dried, so the cross-check cannot run. Gas balance figure held for a person." },
    "RUN-9106": { decision: "accept", problems: ["baseline change"], note: "Recipe changed mid-week to C30; the cement saving is measured against the C30 reference mix, not the week plan's C35." },
    "RUN-9107": { decision: "accept", problems: ["vented CO2"], note: "Cycle stopped early at end of shift; the chamber was vented near set point, so a large share of the injected gas left and is not stored." },
    "RUN-9108": { decision: "accept", problems: [], note: "Unusual but valid: the meter reads zero for 30 minutes because the valve was shut; pressure falls and the tank scale agrees with the meter." },
    "RUN-9109": { decision: "accept", problems: ["clock offset"], note: "Sensor clock one hour behind the production system since the gateway change; the log is shifted before the window is cut." },
    "RUN-9110": { decision: "accept", problems: [], note: "Unusual but valid: a long-cycle trial with high uptake per m3, confirmed by the dried mass gain and the tank scale." },
    "RUN-9111": { decision: "accept", problems: ["clock offset"], note: "Same one-hour sensor clock offset as RUN-9109." },
    "RUN-9112": { decision: "accept", problems: [], note: "Unusual but valid: a single rework batch with a short cycle." },
  };

  // ---------- generate logs ----------
  const ventKg = (p, co2, tC, vfree) => (p * 1e5 * vfree * co2 * M_CO2) / (R_GAS * (tC + 273.15));
  function build() {
    const R = rng(4471), runs = {};
    let batchNo = 9301;
    for (const sp of SPECS) {
      if (sp.dupOf) continue;
      const vol = r1(sp.vols.reduce((a, b) => a + b, 0)), vfree = CHAMBERS[sp.ch].vfree;
      const yEnd = (sp.pEnd - P_AIR) / sp.pEnd;
      const vent = ventKg(sp.pEnd, yEnd, sp.tEnd, vfree);
      const stored = sp.upt * vol * (0.98 + 0.04 * R());
      const inj = stored + vent;
      // hold-row weights: fast fill and uptake first, decaying; valve-shut rows get no gas
      const w = []; for (let k = 0; k < sp.H; k++) w.push(sp.gap && k >= sp.gap[0] && k <= sp.gap[1] ? 0 : Math.exp(-k / 4) + 0.25);
      const ws = w.reduce((a, b) => a + b, 0);
      const flows = w.map((x) => r1((inj * x) / ws));
      flows[flows.length - 1] = r1(flows[flows.length - 1] + inj - flows.reduce((a, b) => a + b, 0));
      const rows = []; let t = sp.start - 3 * STEP;
      const push = (o) => { rows.push({ t, ...o }); t += STEP; };
      for (let i = 0; i < 3; i++) push({ state: "idle", trueFlow: 0, p: 1.0, temp: r1(22 + R()), co2: 0 });
      push({ state: "vacuum", trueFlow: 0, p: P_AIR, temp: r1(23 + R()), co2: 0 });
      for (let k = 0; k < sp.H; k++) {
        const shut = !!(sp.gap && k >= sp.gap[0] && k <= sp.gap[1]);
        const temp = r1(26 + (12 * k) / Math.max(sp.H, 1) + R());
        push({ state: "hold", trueFlow: flows[k], p: shut ? Math.round((1.9 - 0.09 * (k - sp.gap[0] + 1)) * 100) / 100 : Math.round((1.9 + (R() - 0.5) * 0.01) * 1000) / 1000, temp, co2: Math.round(((1.9 - P_AIR) / 1.9) * 1000) / 10, shut });
      }
      for (let k = 0; k < sp.S; k++) {
        const pk = 1.9 - ((1.9 - sp.pEnd) * (k + 1)) / (sp.S + 1);
        push({ state: "soak", trueFlow: 0, p: Math.round(pk * 100) / 100, temp: r1(38 + R()), co2: Math.round(((pk - P_AIR) / pk) * 1000) / 10 });
      }
      push({ state: "vent", trueFlow: 0, p: sp.pEnd, temp: sp.tEnd, co2: Math.round(yEnd * 1000) / 10 });
      const end = t;
      for (let i = 0; i < 2; i++) push({ state: "idle", trueFlow: 0, p: 1.0, temp: r1(30 - 2 * i + R()), co2: 0 });
      rows.forEach((row, i) => {
        const k = i - 4; row.flow = row.trueFlow; // recorded flow
        if (sp.drop && row.state === "hold" && k >= sp.drop[0] && k <= sp.drop[1]) row.flow = 0;
        row.ts = row.t + (sp.clock || 0); // sensor timestamp
      });
      const batches = sp.vols.map((v) => ({ id: "B-" + batchNo++, vol: v }));
      const gain = r1((stored / vol) * (0.97 + 0.06 * R()) * (sp.wet ? 1.42 : 1));
      runs[sp.id] = { id: sp.id, ch: sp.ch, plant: CHAMBERS[sp.ch].plant, date: sp.date, recipe: sp.recipe, product: RECIPES[sp.recipe].product, batches, vol, rows, start: sp.start, end, tank0: 6000 + Math.round(800 * R()),
        sample: { gain, dried: !sp.wet, how: sp.wet ? "3 units weighed 30 min after the cycle, not dried" : "3 units oven-dried at 105 °C before and after" },
        note: sp.early ? "Cycle stopped by the operator at end of shift; chamber vented straight from hold." : sp.trial ? "Long-cycle trial requested by the plant manager." : sp.gap ? "Operator shut the CO2 valve for 30 minutes to change a gas hose." : sp.vols.length === 1 ? "Rework run for one batch." : "", truth: { stored, vent, inj } };
    }
    for (const sp of SPECS) {
      if (!sp.dupOf) continue;
      const o = runs[sp.dupOf];
      runs[sp.id] = { ...o, id: sp.id, start: sp.restartAt, note: "Run record re-created after a controller restart at shift change (" + hm(sp.restartAt) + ")." };
    }
    for (const r of Object.values(runs)) { // tank scale readings at production start and end (production clock)
      const cum = (tt) => r.rows.filter((x) => x.t < tt).reduce((a, x) => a + x.trueFlow, 0);
      r.tankBefore = Math.round(r.tank0 - cum(r.start)); r.tankAfter = Math.round(r.tank0 - cum(r.end));
    }
    return SPECS.map((s) => runs[s.id]);
  }
  const RUNS = build();
  const BY = Object.fromEntries(RUNS.map((r) => [r.id, r]));

  // ---------- verifier: reference method plus switches that reproduce common mistakes ----------
  // opt.align: detect and correct sensor clock offset; opt.vent: "ideal" (gas law) or a fixed kg allowance;
  // opt.dropout: "pressure" (zero flow at held pressure) or "anyZero"; opt.tank: fall back to the tank scale;
  // opt.dedupe: "batch" or "runid"; opt.dry: check the mass sample was dried; opt.baseline: "recipe" or "weekplan";
  // opt.outlier: flag uptake per m3 above 1.4x the product median.
  const REFERENCE = { align: true, vent: "ideal", dropout: "pressure", tank: true, dedupe: "batch", dry: true, baseline: "recipe", outlier: false };
  function verify(opt) {
    const seenBatch = new Set(), seenRun = new Set(), out = {}, work = {};
    for (const r of RUNS) {
      const W = { steps: [] }, problems = []; let decision = "accept";
      const dup = opt.dedupe === "batch" ? r.batches.some((b) => seenBatch.has(b.id)) : opt.dedupe === "runid" ? seenRun.has(r.id) : false;
      r.batches.forEach((b) => seenBatch.add(b.id)); seenRun.add(r.id);
      if (dup) { problems.push("duplicate batch"); out[r.id] = { decision: "reject", stored_kg: 0, cement_saving_kg: 0, problems }; W.steps.push(["Duplicate check", "batches " + r.batches.map((b) => b.id).join(", ") + " already counted in an earlier run: reject, nothing certified"]); work[r.id] = W; continue; }
      let off = 0;
      if (opt.align) {
        const vac = r.rows.find((x) => x.state === "vacuum");
        off = vac.ts - r.start; if (Math.abs(off) >= TH.offsetMin) problems.push("clock offset"); else off = 0;
        W.steps.push(["Clock alignment", off ? `vacuum step logged at ${hm(vac.ts)} sensor time, production start ${hm(r.start)}: sensor clock ${Math.abs(off)} min ${off < 0 ? "behind" : "ahead"}, log shifted` : "vacuum step at production start: no offset"]);
      }
      const win = r.rows.filter((x) => x.ts - off >= r.start && x.ts - off < r.end);
      const meter = r1(win.reduce((a, x) => a + x.flow, 0)), tank = r.tankBefore - r.tankAfter;
      let inj = meter; W.steps.push(["Injected, flow meter", `sum of ${win.length} rows from ${hm(r.start + off)} to ${hm(r.end + off - STEP)} sensor time = ${meter} kg`]);
      W.steps.push(["Injected, tank scale", `${r.tankBefore} − ${r.tankAfter} = ${tank} kg`]);
      const holdRows = win.filter((x) => x.state === "hold");
      const zeroHold = holdRows.filter((x) => x.flow === 0);
      const flatZero = zeroHold.filter((x) => { const i = r.rows.indexOf(x); return Math.abs(x.p - r.rows[i - 1].p) <= TH.flatP && x.p > 1.85; });
      if (opt.dropout === "anyZero" && zeroHold.length) { problems.push("sensor dropout"); decision = "flag"; }
      if (opt.dropout === "pressure" && flatZero.length) {
        problems.push("sensor dropout"); decision = "flag";
        if (opt.tank) inj = tank;
        W.steps.push(["Dropout", `${flatZero.length} rows read zero while pressure stayed at set point: injected taken from the tank scale (${tank} kg), run flagged`]);
      } else if (zeroHold.length) W.steps.push(["Zero-flow rows", `${zeroHold.length} rows read zero while pressure fell: valve shut, meter and tank agree within ${Math.round(Math.abs(meter - tank) / tank * 1000) / 10}%`]);
      const v = win.filter((x) => x.state === "vent").pop() || win[win.length - 1];
      let vent;
      if (opt.vent === "ideal") {
        vent = r1(ventKg(v.p, v.co2 / 100, v.temp, CHAMBERS[r.ch].vfree));
        W.steps.push(["Vented at end", `${v.p} bar abs × ${CHAMBERS[r.ch].vfree} m³ × ${v.co2}% CO2 at ${v.temp} °C → pV/RT × 44.01 g/mol = ${vent} kg`]);
        if (v.p >= TH.ventP) { problems.push("vented CO2"); W.steps.push(["Early vent", `vented at ${v.p} bar abs, before the soak drew the chamber down: ${vent} kg of the ${r1(inj)} kg injected left the chamber`]); }
      } else vent = opt.vent;
      const stored = r1(inj - vent);
      W.steps.push(["Stored CO2", `${r1(inj)} − ${vent} = ${stored} kg`]);
      if (opt.dry && !r.sample.dried) { problems.push("wet weight"); decision = "flag"; W.steps.push(["Mass-gain cross-check", "sample was not dried: no valid cross-check, run flagged"]); }
      else {
        const massStored = r1(r.sample.gain * r.vol), dev = (massStored - stored) / stored;
        W.steps.push(["Mass-gain cross-check", `${r.sample.gain} kg/m³ × ${r.vol} m³ = ${massStored} kg, ${dev >= 0 ? "+" : ""}${Math.round(dev * 1000) / 10}% against the gas balance (limit ±${TH.massCheck * 100}%)`]);
        if (Math.abs(dev) > TH.massCheck && decision !== "flag") { problems.push("mass mismatch"); decision = "flag"; }
      }
      if (opt.outlier) {
        const same = RUNS.filter((x) => x.product === r.product && !x.note.startsWith("Run record")).map((x) => x.sample.gain).sort((a, b) => a - b);
        const med = same[Math.floor(same.length / 2)];
        if (stored / r.vol > 1.4 * med) { problems.push("unusual uptake"); decision = "flag"; }
      }
      const rec = RECIPES[r.recipe], cls = opt.baseline === "recipe" ? rec.cls : WEEK_PLAN[r.product];
      const base = REF[r.product + "|" + cls], saving = r1((base - rec.cement) * r.vol);
      if (opt.baseline === "recipe" && rec.cls !== WEEK_PLAN[r.product]) problems.push("baseline change");
      W.steps.push(["Cement saving", `reference ${r.product} ${cls} ${base} kg/m³ − recipe ${r.recipe} ${rec.cement} kg/m³ = ${base - rec.cement} kg/m³ × ${r.vol} m³ = ${saving} kg`]);
      out[r.id] = { decision, stored_kg: stored, cement_saving_kg: saving, problems };
      work[r.id] = W;
    }
    return { out, work };
  }
  const REFRUN = verify(REFERENCE);
  const GOLDOUT = {};
  for (const r of RUNS) { const o = REFRUN.out[r.id]; GOLDOUT[r.id] = { decision: GOLD[r.id].decision, stored_kg: GOLD[r.id].decision === "reject" ? 0 : o.stored_kg, cement_saving_kg: GOLD[r.id].decision === "reject" ? 0 : o.cement_saving_kg, problems: GOLD[r.id].problems }; }
  const RELEASES = {
    "Version 1": verify({ align: false, vent: 20, dropout: "anyZero", tank: false, dedupe: "none", dry: false, baseline: "weekplan", outlier: false }).out,
    "Version 2": verify({ align: true, vent: "ideal", dropout: "pressure", tank: true, dedupe: "runid", dry: true, baseline: "recipe", outlier: true }).out,
  };

  // ---------- scorer ----------
  const tolStored = (g) => Math.max(5, 0.03 * Math.abs(g)), tolSaving = (g) => Math.max(1, 0.01 * Math.abs(g));
  function validate(rel) {
    if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("Expected an object keyed by run id.");
    for (const [k, o] of Object.entries(rel)) {
      if (!BY[k]) throw new Error("Unknown run id " + k);
      if (!["accept", "flag", "reject"].includes(String(o.decision).toLowerCase())) throw new Error(k + ": decision must be accept, flag or reject.");
    }
  }
  function score(rel) {
    const rows = RUNS.map((r) => {
      const g = GOLDOUT[r.id], o0 = rel[r.id];
      const o = o0 ? { decision: String(o0.decision).toLowerCase(), stored_kg: +o0.stored_kg || 0, cement_saving_kg: +o0.cement_saving_kg || 0, problems: (o0.problems || []).map((x) => String(x).toLowerCase().trim()) } : { decision: "(none)", stored_kg: 0, cement_saving_kg: 0, problems: [], absent: true };
      const caught = g.problems.filter((p) => o.problems.includes(p.toLowerCase()));
      const extra = o.problems.filter((p) => !g.problems.map((x) => x.toLowerCase()).includes(p));
      const dS = o.stored_kg - g.stored_kg, dC = o.cement_saving_kg - g.cement_saving_kg;
      return { r, g, o, decOk: o.decision === g.decision, caught, missed: g.problems.filter((p) => !caught.includes(p)), extra, dS, dC, sOk: Math.abs(dS) <= tolStored(g.stored_kg), cOk: Math.abs(dC) <= tolSaving(g.cement_saving_kg) };
    });
    const over = rows.filter((x) => x.o.decision === "accept" && (x.g.decision !== "accept" || !x.sOk)).reduce((a, x) => a + Math.max(0, x.o.stored_kg - (x.g.decision === "accept" ? x.g.stored_kg : 0)), 0);
    const held = rows.filter((x) => x.g.decision === "accept").reduce((a, x) => a + Math.max(0, x.g.stored_kg - (x.o.decision === "accept" ? x.o.stored_kg : 0)), 0);
    const certG = rows.filter((x) => x.g.decision === "accept").reduce((a, x) => a + x.g.stored_kg, 0);
    const certV = rows.filter((x) => x.o.decision === "accept").reduce((a, x) => a + x.o.stored_kg, 0);
    const cemG = rows.filter((x) => x.g.decision === "accept").reduce((a, x) => a + x.g.cement_saving_kg, 0);
    const cemV = rows.filter((x) => x.o.decision === "accept").reduce((a, x) => a + x.o.cement_saving_kg, 0);
    return { rows, decOk: rows.filter((x) => x.decOk).length, tags: rows.reduce((a, x) => a + x.g.problems.length, 0), caught: rows.reduce((a, x) => a + x.caught.length, 0),
      falseAlarms: rows.reduce((a, x) => a + x.extra.length, 0), sOk: rows.filter((x) => x.sOk).length, cOk: rows.filter((x) => x.cOk).length,
      maeS: r1(rows.reduce((a, x) => a + Math.abs(x.dS), 0) / rows.length), maeC: r1(rows.reduce((a, x) => a + Math.abs(x.dC), 0) / rows.length),
      over: r1(over), held: r1(held), certG: r1(certG), certV: r1(certV), cemG: r1(cemG), cemV: r1(cemV), full: rows.filter((x) => x.decOk && x.sOk && x.cOk && !x.missed.length && !x.extra.length).length };
  }

  // ---------- UI ----------
  const decPill = (d) => `<span class="pill ${d === "accept" ? "good" : d === "flag" ? "warn" : d === "reject" ? "bad" : "info"}">${esc(d)}</span>`;
  function renderRef() {
    document.getElementById("cbn-ref").innerHTML = `<div class="grid2"><div class="tablewrap"><table><tr><th>Plant</th><th>Chambers (free gas volume)</th><th>Note</th></tr>${Object.entries(PLANTS).map(([k, p]) => `<tr class="small"><td><b>${k}</b> ${esc(p.name)}</td><td class="mono">${Object.entries(CHAMBERS).filter(([, c]) => c.plant === k).map(([id, c]) => `${id} ${c.vfree} m³`).join("<br>")}</td><td>${esc(p.note)}</td></tr>`).join("")}</table></div>
      <div class="tablewrap"><table><tr><th>Mix</th><th>Product, class</th><th>Cement kg/m³</th></tr>${Object.entries(REF).map(([k, c]) => `<tr class="small"><td>reference (baseline)</td><td>${esc(k.replace("|", " "))}${WEEK_PLAN[k.split("|")[0]] === k.split("|")[1] ? ' <span class="pill info">week 46 plan</span>' : ""}</td><td class="mono">${c}</td></tr>`).join("")}${Object.entries(RECIPES).map(([k, x]) => `<tr class="small"><td class="mono">${k}</td><td>${x.product} ${x.cls}${x.note ? `<div class="note">${esc(x.note)}</div>` : ""}</td><td class="mono">${x.cement}</td></tr>`).join("")}</table></div></div>`;
  }
  function chart(r, off) {
    const rows = r.rows, W = 460, H = 190, x0 = 34, y0 = 160, n = rows.length, bw = (W - x0 - 30) / n;
    const fmax = Math.max(...rows.map((x) => x.trueFlow), 1);
    const px = (i) => x0 + i * bw, fy = (f) => y0 - (f / fmax) * 120, py = (p) => y0 - (p / 2) * 140;
    const winIdx = rows.map((x, i) => (x.ts - off >= r.start && x.ts - off < r.end ? i : -1)).filter((i) => i >= 0);
    const a = winIdx[0], b = winIdx[winIdx.length - 1];
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Chamber log for ${r.id}">`;
    if (winIdx.length) s += `<rect x="${px(a)}" y="18" width="${(b - a + 1) * bw}" height="${y0 - 18}" fill="#e8eefe"/><text x="${px(a) + 3}" y="14" font-size="10" fill="#2f5bea">production window${off ? " (shifted " + -off + " min)" : ""}</text>`;
    rows.forEach((x, i) => {
      const fl = x.flow, miss = x.trueFlow > 0 && x.flow === 0;
      if (fl > 0) s += `<rect x="${px(i) + 1}" y="${fy(fl)}" width="${bw - 2}" height="${y0 - fy(fl)}" fill="#8a8f9c"/>`;
      if (miss) s += `<rect x="${px(i) + 1}" y="${y0 - 6}" width="${bw - 2}" height="6" fill="#b3261e"/>`;
      if (x.state === "vent") s += `<text x="${px(i) + bw / 2}" y="${y0 + 12}" font-size="9" text-anchor="middle" fill="#8a5a00">vent</text>`;
      if (i % 3 === 0) s += `<text x="${px(i)}" y="${y0 + 26}" font-size="9" fill="#5d6170">${hm(x.ts)}</text>`;
    });
    s += `<polyline fill="none" stroke="#1f7a4d" stroke-width="2" points="${rows.map((x, i) => `${px(i) + bw / 2},${py(x.p)}`).join(" ")}"/>`;
    s += `<line x1="${x0}" y1="${y0}" x2="${W - 30}" y2="${y0}" stroke="#ccc"/><text x="2" y="${py(1.9) + 3}" font-size="9" fill="#1f7a4d">1.9 bar</text><text x="2" y="${py(1.0) + 3}" font-size="9" fill="#1f7a4d">1.0</text>`;
    return s + `</svg><div class="note small">Grey bars: flow meter (kg per 10 min). Green line: chamber pressure (bar abs). Red ticks: rows where the meter read zero while the tank scale shows gas leaving. Times are the sensor clock.</div>`;
  }
  function renderRun() {
    const id = document.getElementById("cbn-run").value, r = BY[id], g = GOLD[id], go = GOLDOUT[id], W = REFRUN.work[id];
    const vac = r.rows.find((x) => x.state === "vacuum"), off = Math.abs(vac.ts - r.start) >= TH.offsetMin && !r.note.startsWith("Run record") ? vac.ts - r.start : 0;
    document.getElementById("cbn-rec").innerHTML = `<div class="card"><div class="label">Batch record (production system)</div>
      <div class="small"><b>${r.id}</b> · ${esc(PLANTS[r.plant].name)} · chamber ${r.ch} · ${r.date}<br>Production window ${hm(r.start)} to ${hm(r.end)} · recipe <span class="mono">${r.recipe}</span> (${esc(PRODUCTS[r.product])})<br>
      Batches: ${r.batches.map((b) => `<span class="mono">${b.id}</span> ${b.vol} m³`).join(", ")} · total ${r.vol} m³<br>
      CO2 tank scale: ${r.tankBefore} kg at start, ${r.tankAfter} kg at end<br>Mass gain sample: <b>${r.sample.gain} kg/m³</b>, ${esc(r.sample.how)}${r.note ? `<br><span class="note">${esc(r.note)}</span>` : ""}</div></div>
      <details style="margin-top:10px"><summary class="small">Chamber log rows (${r.rows.length})</summary><div class="tablewrap" style="max-height:260px;overflow-y:auto;margin-top:8px"><table><tr><th>Sensor time</th><th>State</th><th>Flow kg</th><th>bar abs</th><th>°C</th><th>CO2 %</th></tr>${r.rows.map((x) => `<tr class="small mono"><td>${hm(x.ts)}</td><td>${x.state}</td><td>${x.flow}</td><td>${x.p}</td><td>${x.temp}</td><td>${x.co2}</td></tr>`).join("")}</table></div></details>`;
    document.getElementById("cbn-chart").innerHTML = `<div class="card"><div class="label">Chamber log</div>${chart(r, off)}</div>`;
    document.getElementById("cbn-work").innerHTML = `<div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between"><div class="label" style="margin:0">Hand marking and reference working</div><div>${decPill(g.decision)} ${g.problems.map((p) => `<span class="pill warn">${esc(p)}</span>`).join(" ") || '<span class="pill good">no planted problem</span>'}</div></div>
      <p class="small" style="margin:8px 0">${esc(g.note)}</p><div class="row small"><span>Marked stored CO2 <b class="mono">${go.stored_kg} kg</b></span><span>Marked cement saving <b class="mono">${go.cement_saving_kg} kg</b></span></div>
      <ol class="small" style="margin:10px 0 0;padding-left:20px">${W.steps.map(([k, v]) => `<li><b>${esc(k)}</b>: ${esc(v)}</li>`).join("")}</ol></div>`;
  }
  function figBar(s) {
    const W = 520, x0 = 150, items = [["Marked (gold)", s.certG, "#1f7a4d"], ["This version", s.certV, s.certV > s.certG + 5 ? "#b3261e" : "#2f5bea"]], mx = Math.max(s.certG, s.certV, 1), sc = (W - x0 - 80) / mx;
    return `<svg viewBox="0 0 ${W} 70" width="100%" role="img" aria-label="Stored CO2 on accepted runs">${items.map(([l, v, c], i) => `<text x="${x0 - 8}" y="${i * 32 + 20}" font-size="12.5" text-anchor="end" fill="#333">${l}</text><rect x="${x0}" y="${i * 32 + 6}" width="${Math.max(v * sc, 1)}" height="22" rx="4" fill="${c}"/><text x="${x0 + v * sc + 6}" y="${i * 32 + 21}" font-size="12.5" fill="#333">${v} kg</text>`).join("")}</svg>`;
  }
  function run() {
    const ta = document.getElementById("cbn-ta"), out = document.getElementById("cbn-out");
    let rel; try { rel = JSON.parse(ta.value); validate(rel); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const s = score(rel), base = score(RELEASES["Version 1"]), n = RUNS.length;
    const fullOk = (x) => x.decOk && x.sOk && x.cOk && !x.missed.length && !x.extra.length;
    const regress = s.rows.filter((x, i) => !fullOk(x) && fullOk(base.rows[i]));
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat"${bad === undefined ? "" : ` style="color:${bad ? "var(--bad)" : "var(--good)"}"`}>${v}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    out.innerHTML = `<div class="grid3" style="margin-top:14px">
      ${card("Runs judged correctly", `${s.decOk}/${n}`, `${s.full}/${n} fully right (decision, problems and both figures)`)}
      ${card("Problems caught", `${s.caught}/${s.tags}`, "planted problems named on the right run")}
      ${card("False alarms", s.falseAlarms, "problems named that the run does not have", s.falseAlarms > 0)}
      ${card("Stored CO2 within tolerance", `${s.sOk}/${n}`, `mean error ${s.maeS} kg per run (tolerance ±3% or ±5 kg)`)}
      ${card("Cement saving within tolerance", `${s.cOk}/${n}`, `mean error ${s.maeC} kg per run (tolerance ±1% or ±1 kg)`)}
      ${card("Certificate overstated by", `${s.over}<small> kg CO2</small>`, `stored CO2 accepted that the marking does not support. Also ${s.held} kg of marked CO2 withheld or understated`, s.over > 0)}</div>
      ${regress.length ? `<div class="callout warn" style="margin-top:12px">Newly wrong against Version 1: ${regress.map((x) => `<b>${x.r.id}</b> (${esc(GOLD[x.r.id].note.split(":")[0])}) now ${esc(x.o.decision)}${x.extra.length ? " with " + esc(x.extra.join(", ")) : ""}`).join("; ")}.</div>` : ""}
      <div class="card" style="margin-top:14px"><div class="label">Stored CO2 that would go on the certificate (accepted runs only)</div>${figBar(s)}<div class="note">Cement saving on accepted runs: ${s.cemV} kg, marked ${s.cemG} kg.</div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Run</th><th>Decision</th><th>Problems</th><th>Stored CO2 kg</th><th>Cement saving kg</th></tr>
      ${s.rows.map((x) => `<tr${fullOk(x) ? "" : ' style="background:#fffafa"'}><td><span class="mono">${x.r.id}</span><div class="small note">${esc(x.r.plant)} ${esc(x.r.product)}</div></td>
      <td class="small">${decPill(x.o.decision)}${x.decOk ? "" : `<div class="note">marked ${x.g.decision}</div>`}</td>
      <td class="small">${x.caught.map((p) => `<span class="pill good">${esc(p)}</span>`).join(" ")} ${x.missed.map((p) => `<span class="pill bad">missed: ${esc(p)}</span>`).join(" ")} ${x.extra.map((p) => `<span class="pill warn">false alarm: ${esc(p)}</span>`).join(" ")}${!x.caught.length && !x.missed.length && !x.extra.length ? '<span class="note">none, correctly</span>' : ""}</td>
      <td class="small mono">${x.o.stored_kg}${x.sOk ? "" : ` <span class="pill bad">${x.dS > 0 ? "+" : ""}${r1(x.dS)}</span><div class="note">marked ${x.g.stored_kg}</div>`}</td>
      <td class="small mono">${x.o.cement_saving_kg}${x.cOk ? "" : ` <span class="pill bad">${x.dC > 0 ? "+" : ""}${r1(x.dC)}</span><div class="note">marked ${x.g.cement_saving_kg}</div>`}</td></tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    renderRef();
    const sel = document.getElementById("cbn-run");
    sel.innerHTML = RUNS.map((r) => `<option value="${r.id}">${r.id} · ${esc(PLANTS[r.plant].name)} · ${r.ch} · ${r.date} · ${r.product}</option>`).join("");
    sel.value = RUNS[0].id; sel.onchange = renderRun; renderRun();
    const tabs = document.getElementById("cbn-tabs"), ta = document.getElementById("cbn-ta");
    let cur = "Version 1";
    const show = () => { tabs.innerHTML = Object.keys(RELEASES).map((k) => `<button class="${k === cur ? "on" : ""}">${esc(k)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); })); };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show();
    document.getElementById("cbn-go").onclick = run;
    run();
  });
})();
