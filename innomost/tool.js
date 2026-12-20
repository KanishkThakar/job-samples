/* Betulin and suberin batch purity test set (demo). Sixteen synthetic process records from bark intake to purified
   betulin and suberin lots, at pilot scale and at production scale. Each record holds the intake (mill, moisture,
   wood mixed in), the ethanol extraction (solvent ratio set point and flowmeter, hold timer, probe time at
   temperature), crystallisation, drying (cake depth and time), the weighed lots and the lab panel. Traps are planted
   on purpose: bark from different mills, seasonal moisture, solvent ratio drift, a short temperature step, a lab
   result in the wrong unit, scale-up runs that differ from the pilot, and normal batches. The true lots come from
   a mass balance that closes by construction; each batch carries a hand mark (pass or fail and the reason) that the
   harness checks against the true lots. Quality check and prediction versions are scored on failed batches caught,
   good batches rejected, and per scale. Every constant of the process model and every spec is an invented,
   simplified placeholder, not data from any real plant. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);

  // ---------- Specs (simplified placeholders, not a customer, REACH or cosmetic-ingredient spec) ----------
  const SPEC = { bet: 98.0, sol: 0.5, sub: 85.0 }; // betulin purity % (dry basis), residual ethanol % w/w, suberin acid fraction purity %
  const U_BET = 0.2;                              // stated lab uncertainty on betulin purity (placeholder)

  // ---------- Process model (all constants invented) ----------
  const K = {
    tri: 0.035,     // other triterpenes per kg dry outer bark
    rhoE: 0.789,    // ethanol density, kg/L (real)
    csat: 0.05,     // betulin solubility scale, kg per kg liquor at reflux (placeholder)
    tauB: 40,       // betulin extraction time constant, min
    tauI: 10,       // impurity extraction time constant, min
    polO: 0.12, polW: 0.20, // polar compounds (phenolics, sugars) available per kg outer bark / per kg wood
    D: 1.076,       // ethanol diffusivity in the wet cake, cm²/h (fitted to the pilot dryer, placeholder)
    r0: 0.25,       // ethanol in the wet cake before drying, kg/kg
  };
  const SCALE = {
    pilot: { W: 120, rec: 0.88, carry: 1.0, lag: 10, label: "pilot" },
    production: { W: 2400, rec: 0.83, carry: 0.6, lag: 40, label: "production" },
  };
  const MILLS = {
    "Mill 9A": { cb: 0.25, cs: 0.42, note: "regular supplier, debarking drum" },
    "Mill 9B": { cb: 0.245, cs: 0.425, note: "regular supplier" },
    "Mill 9C": { cb: 0.24, cs: 0.41, note: "new supplier, ring debarker leaves more wood on the bark" },
  };
  // Liquor ethanol strength, w/w, from the ethanol dosed and the water the bark brings in.
  const strength = (Bd, R, Mw) => { const Me = K.rhoE * R * Bd; return Me / (Me + Mw); };
  // Mean residual ethanol after drying a cake of depth L cm for t h from the top (first diffusion mode, impermeable bottom).
  const rMean = (L, t) => K.r0 * (8 / Math.PI ** 2) * Math.exp(-(Math.PI ** 2) * K.D * t / (4 * L * L));
  // Ratio of the top-layer mean (depth d cm) to the whole-cake mean in the same first mode.
  const topRatio = (L, d) => (L / d) * (1 - Math.cos((Math.PI * d) / (2 * L)));

  // The full mass balance. Inputs are the true process conditions; every kg of dry bark ends up in exactly one output.
  function run(p, o) {
    o = o || {};
    const sc = SCALE[p.scale], mill = MILLS[p.mill];
    const cb = o.cb != null ? o.cb : mill.cb, cs = o.cs != null ? o.cs : mill.cs, rec = o.rec != null ? o.rec : sc.rec, carry = o.carry != null ? o.carry : sc.carry;
    const t = o.t != null ? o.t : p.tp, L = o.L != null ? o.L : p.L;
    const W = sc.W, Bd = W * (1 - p.m), O = Bd * (1 - p.w), Wd = Bd * p.w, Mw = W * p.m;
    const s = strength(Bd, p.R, Mw), Mliq = K.rhoE * p.R * Bd + Mw;
    const Bet0 = O * cb, Tri0 = O * K.tri, S0 = O * cs, Pol0 = K.polO * O + K.polW * Wd;
    const cap = K.csat * clamp((s - 0.6) / 0.35, 0, 1) ** 2 * Mliq;            // dissolved betulin the liquor can hold
    const Xeq = Math.min(0.97, cap / Bet0), X = Xeq * (1 - Math.exp(-t / K.tauB));
    const betEx = Bet0 * X, triEx = Tri0 * 0.95 * (1 - Math.exp(-t / K.tauI));
    const polEx = Pol0 * Math.min(1, ((1 - s) / 0.16) ** 2);                  // wetter liquor pulls out more of the polar compounds
    const betC = betEx * rec, triC = triEx * 0.06 * carry, polC = polEx * 0.03 * carry;
    const purity = (100 * betC) / (betC + triC + polC);
    const r = rMean(L, p.td), betLot = (betC + triC + polC) / (1 - r);         // the lot as packed includes the ethanol
    // Suberin: alkaline depolymerisation of the extracted bark. Unextracted betulin and wood fragments end up in the acid fraction.
    const su = 0.8 * S0, subWood = 0.1 * Wd, subBet = 0.6 * (Bet0 - betEx), subPhen = 0.03 * O;
    const subLot = su + subWood + subBet + subPhen, subPur = (100 * su) / subLot;
    const liquorSolids = betEx - betC + triEx - triC + polEx - polC;           // left in the mother liquor
    const spent = Bd - (betC + triC + polC) - liquorSolids - subLot;           // spent solids, by difference
    return { W, Bd, O, Wd, Mw, s, X, Xeq, Bet0, betEx, betC, triC, polC, purity, r, betLot, ethLot: betLot * r, su, subWood, subBet, subPhen, subLot, subPur, liquorSolids, spent,
      yWet: (1000 * betC) / W, yDry: (1000 * betC) / O, mb: [["Betulin lot (dry)", betC + triC + polC], ["Suberin lot", subLot], ["Mother liquor solids", liquorSolids], ["Spent bark solids", spent]] };
  }

  // ---------- The sixteen batches ----------
  // m moisture, w wood share of dry intake, Rset recipe solvent ratio (L ethanol per kg dry bark), R flowmeter,
  // hold logged timer at the 78 °C set point (min), tp probe time at or above 75 °C (min), L cake depth (cm), td drying time (h).
  // lab: planted lab error on betulin purity (pp), suberin purity (pp); unit: residual ethanol typed in ppm into the % field.
  const B = (id, scale, tag, title, mill, month, m, w, R, hold, tp, L, td, sample, lab, extra) => Object.assign({ id, scale, tag, title, mill, month, m, w, Rset: 8, R, hold, tp, L, td, sample, lab }, extra || {});
  const PLANS = [
    B("IB-9101", "pilot", "normal batch", "Standard run, autumn bark", "Mill 9A", "Oct", 0.32, 0.04, 8.0, 120, 110, 2.0, 8, "blended tray", { bet: 0.05, sub: 0.3 }),
    B("IB-9102", "pilot", "normal batch", "Standard run, second supplier", "Mill 9B", "Nov", 0.30, 0.05, 8.1, 120, 111, 2.0, 8, "blended tray", { bet: -0.06, sub: -0.2 }),
    B("IB-9103", "pilot", "bark from a different mill", "New mill, bark with 16 % wood", "Mill 9C", "Nov", 0.31, 0.16, 8.0, 120, 110, 2.0, 8, "blended tray", { bet: 0.04, sub: 0.3 }),
    B("IB-9104", "pilot", "bark from a different mill", "New mill, second delivery, 11 % wood", "Mill 9C", "Dec", 0.30, 0.11, 7.9, 120, 109, 2.0, 8, "blended tray", { bet: -0.03, sub: -0.2 }),
    B("IB-9105", "pilot", "seasonal moisture", "Spring thaw, bark at 52 % moisture", "Mill 9A", "Apr", 0.52, 0.04, 8.0, 120, 110, 2.0, 8, "blended tray", { bet: 0.08, sub: 0.2 }),
    B("IB-9106", "pilot", "seasonal moisture", "Rainy autumn week, bark at 46 % moisture", "Mill 9B", "Sep", 0.46, 0.045, 8.0, 120, 110, 2.0, 8, "blended tray", { bet: 0.2, sub: -0.1 }),
    B("IB-9107", "pilot", "seasonal moisture", "Frozen winter bark at 22 % moisture", "Mill 9A", "Jan", 0.22, 0.04, 8.0, 120, 110, 2.0, 8, "blended tray", { bet: -0.04, sub: 0.2 }),
    B("IB-9108", "pilot", "solvent ratio drift", "Dosing pump wearing, flowmeter reads low ratio", "Mill 9B", "Feb", 0.30, 0.045, 5.2, 120, 110, 2.0, 8, "blended tray", { bet: 0.1, sub: 0.3 }),
    B("IB-9109", "pilot", "short temperature step", "Steam valve fault, 35 min at temperature", "Mill 9A", "Feb", 0.31, 0.04, 8.0, 120, 35, 2.0, 8, "blended tray", { bet: -0.05, sub: -0.3 }),
    B("IB-9110", "pilot", "lab result in the wrong unit", "Residual ethanol typed in ppm", "Mill 9A", "Mar", 0.30, 0.04, 8.0, 120, 110, 2.0, 6.5, "blended tray", { bet: 0.03, sub: 0.1 }, { unit: true }),
    B("IB-9111", "pilot", "seasonal moisture", "Damp bark at 40 % moisture, lab reads low", "Mill 9B", "Mar", 0.40, 0.045, 8.0, 120, 110, 2.0, 8, "blended tray", { bet: -0.15, sub: 0.1 }),
    B("IB-9201", "production", "scale-up, normal batch", "First production campaign, standard recipe", "Mill 9A", "Oct", 0.31, 0.04, 8.0, 150, 110, 3.0, 16, "top port", { bet: 0.04, sub: 0.2 }),
    B("IB-9202", "production", "scale-up differs from pilot", "Deeper cake, dryer cycle kept short", "Mill 9B", "Nov", 0.30, 0.045, 8.0, 150, 110, 3.5, 15, "top port", { bet: -0.02, sub: -0.2 }),
    B("IB-9203", "production", "scale-up, normal batch", "Production campaign, winter bark", "Mill 9A", "Jan", 0.24, 0.04, 8.1, 150, 111, 3.0, 16, "top port", { bet: 0.06, sub: 0.1 }),
    B("IB-9204", "production", "scale-up differs from pilot", "Hold cut to 90 min, the big reactor heats slowly", "Mill 9B", "Feb", 0.30, 0.045, 8.0, 90, 45, 3.0, 16, "top port", { bet: -0.06, sub: 0.3 }),
    B("IB-9205", "production", "scale-up, normal batch", "Production run, bark from the new mill at 9 % wood", "Mill 9C", "Mar", 0.30, 0.09, 8.0, 150, 110, 3.0, 16, "top port", { bet: 0.02, sub: -0.1 }),
  ];
  const SAMPLE_DEPTH = 1.0; // cm scooped through the production dryer's top port

  // ---------- Truth, hand marks and the recorded data ----------
  const gauss = (r) => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) / Math.sqrt(0.5); };
  function failsOf(t) { const f = []; if (t.purity < SPEC.bet) f.push("betulin purity"); if (100 * t.r > SPEC.sol) f.push("residual ethanol"); if (t.subPur < SPEC.sub) f.push("suberin purity"); return f; }
  const WHY = {
    "IB-9101": () => "In spec on every parameter.",
    "IB-9102": () => "In spec on every parameter.",
    "IB-9103": (t) => `The ring debarker leaves ${f1(t.Wd)} kg of wood in ${f1(t.Bd)} kg of dry intake. Wood fragments carried into the suberin acid fraction take its purity to ${f1(t.subPur)} %. The betulin lot is fine at ${f2(t.purity)} %.`,
    "IB-9104": (t) => `More wood than the regular mills, but suberin purity is still ${f1(t.subPur)} % and betulin ${f2(t.purity)} %. In spec.`,
    "IB-9105": (t) => `Thaw water dilutes the liquor to ${f1(100 * t.s)} % ethanol. Less betulin dissolves (${f1(100 * t.X)} % extracted) and more polar compounds come with it, so betulin purity is ${f2(t.purity)} %. The betulin left in the bark takes suberin purity to ${f1(t.subPur)} %.`,
    "IB-9106": (t) => `The liquor drops to ${f1(100 * t.s)} % ethanol and betulin purity to ${f2(t.purity)} %, just under spec. The lab reads it within its stated ±${U_BET} pp.`,
    "IB-9107": (t) => `Dry bark means more dry mass per wet tonne, so yield per wet tonne is high, but the lots are in spec (betulin ${f2(t.purity)} %).`,
    "IB-9108": (t) => `The flowmeter shows ${f1(t.R)} L/kg against the 8 L/kg recipe. The liquor saturates, only ${f1(100 * t.X)} % of the betulin is extracted, betulin purity falls to ${f2(t.purity)} % and the betulin left in the bark takes suberin purity to ${f1(t.subPur)} %.`,
    "IB-9109": (t) => `The hold timer ran 120 min but the probe was at temperature for 35 min. ${f1(100 * t.X)} % of the betulin is extracted: betulin purity ${f2(t.purity)} %, suberin ${f1(t.subPur)} % because the unextracted betulin follows the bark.`,
    "IB-9110": (t) => `The lab typed ${Math.round(t.r * 1e6).toLocaleString("en-GB")} (ppm) into the % field. That is ${f2(100 * t.r)} %, under the ${SPEC.sol} % placeholder. In spec.`,
    "IB-9111": (t) => `The liquor holds ${f1(100 * t.s)} % ethanol and true betulin purity is ${f2(t.purity)} %, in spec. The lab result lands 0.15 pp low, inside its stated uncertainty.`,
    "IB-9201": (t) => `In spec. At production scale slower cooling gives purer crystals (${f2(t.purity)} %) but recovers less, so yield per kg of bark is below the pilot window.`,
    "IB-9202": (t) => `The cake is ${t.L} cm deep and dried for ${t.td} h. Mean residual ethanol is ${f2(100 * t.r)} %, over the ${SPEC.sol} % placeholder. The top-port scoop reads ${f2(100 * t.r * topRatio(t.L, SAMPLE_DEPTH))} % because the top layer dries first.`,
    "IB-9203": () => "In spec on every parameter.",
    "IB-9204": (t) => `The big reactor needs about 45 min to reach temperature, so a 90 min hold gives 45 min at temperature. Betulin purity is ${f2(t.purity)} % but ${f1(100 * (1 - t.X))} % of the betulin stays in the bark and suberin purity falls to ${f1(t.subPur)} %.`,
    "IB-9205": (t) => `More wood than the regular mills, still in spec (suberin ${f1(t.subPur)} %).`,
  };
  const BATCHES = PLANS.map((p, i) => {
    const r = rng(9101 + i * 97), n = () => gauss(r), t = Object.assign(run(p), { R: p.R, L: p.L, td: p.td });
    const fails = failsOf(t), wgh = () => 1 + 0.002 * n();
    const rSample = p.sample === "top port" ? t.r * topRatio(p.L, SAMPLE_DEPTH) : t.r;
    const solPct = 100 * rSample * (1 + 0.03 * n());
    const rec = {
      moisture: +(100 * p.m + 0.4 * n()).toFixed(1), wood: +(100 * p.w + 0.5 * n()).toFixed(1), wet: t.W,
      betLot: +(t.betLot * wgh()).toFixed(p.scale === "pilot" ? 2 : 1), subLot: +(t.subLot * wgh()).toFixed(p.scale === "pilot" ? 2 : 1),
      liquor: +(t.liquorSolids * wgh()).toFixed(2), spent: +(t.spent * wgh()).toFixed(1),
      labBet: +(t.purity + p.lab.bet).toFixed(2), labSub: +(t.subPur + p.lab.sub).toFixed(1),
      labSol: p.unit ? Math.round(solPct * 1e4) : +solPct.toFixed(2),
    };
    return { ...p, t, rec, gold: { pass: fails.length === 0, fails, why: WHY[p.id](t) } };
  });

  // ---------- Quality check and prediction versions ----------
  // Pilot windows, set by hand around the normal pilot batches IB-9101 and IB-9102 with a margin.
  const WIN_WET = [120, 145], WIN_DRY = [190, 207]; // kg betulin per tonne wet bark / per tonne dry outer bark (wood-free)
  const PROC = { R: [7.5, 8.5], s: 0.90, t: 100 };
  const VERSIONS = {
    v1: { src: "lab", units: false, guard: false, sol: "lab", yld: "wet", proc: "none", wood: false },
    v2: { src: "lab", units: true, guard: true, sol: "model", yld: "dry", proc: "measured", wood: false },
    v3: { src: "pred", units: false, guard: false, sol: "model", yld: "none", proc: "none", wood: false },
  };
  const NAMES = { v1: "Lab spec check v1", v2: "Lab + process check v2", v3: "Early prediction v3", own: "Your check" };
  const OPTS = [
    { k: "src", label: "Purity and residual ethanol come from", sel: [["lab", "the lab panel"], ["pred", "a process prediction, before the lab (pilot constants)"]] },
    { k: "units", label: "Unit sanity: a residual ethanol entry above 5 in the % field is read as ppm" },
    { k: "guard", label: `Guard band: betulin purity must read ≥ ${SPEC.bet + U_BET} % (spec plus the stated lab uncertainty)` },
    { k: "sol", label: "Residual ethanol", sel: [["lab", "lab scoop only"], ["model", "worse of lab and the drying model (time against cake depth²)"]] },
    { k: "yld", label: "Yield window from the pilot", sel: [["none", "no yield check"], ["wet", `betulin per tonne wet bark, ${WIN_WET[0]} to ${WIN_WET[1]} kg`], ["dry", `betulin per tonne dry outer bark, ${WIN_DRY[0]} to ${WIN_DRY[1]} kg`]] },
    { k: "proc", label: "Process window", sel: [["none", "none"], ["logged", "logged values: solvent set point, hold timer ≥ 100 min"], ["measured", "measured values: flowmeter ratio 7.5 to 8.5 L/kg, liquor ≥ 90 % ethanol, probe ≥ 100 min at temperature"]] },
    { k: "wood", label: "Reject intake with more than 10 % wood (pilot rule)" },
  ];
  // What a check can see: the record. Truth (b.t) is never read here except through recorded values.
  function check(b, o) {
    const rec = b.rec, why = [], flags = new Set();
    const Bd = rec.wet * (1 - rec.moisture / 100), Ow = Bd * (1 - rec.wood / 100), s = strength(Bd, b.R, rec.wet * rec.moisture / 100);
    let bet, sub, sol, solNote = "";
    if (o.src === "pred") {
      // Pilot model constants, logged hold minus the pilot heat-up lag, nominal mill composition, pilot cake depth.
      const pr = run({ ...b, m: rec.moisture / 100, w: rec.wood / 100 }, { cb: 0.25, cs: 0.42, rec: SCALE.pilot.rec, carry: 1, t: b.hold - SCALE.pilot.lag, L: 2.0 });
      bet = pr.purity; sub = pr.subPur; sol = 100 * pr.r; solNote = "predicted";
    } else {
      bet = rec.labBet; sub = rec.labSub; sol = rec.labSol;
      if (o.units && sol > 5) { why.push(`residual ethanol ${sol} read as ppm = ${f2(sol / 1e4)} %`); sol = sol / 1e4; }
      if (o.sol === "model") { const m = 100 * rMean(b.L, b.td); if (m > sol) { solNote = `drying model ${f2(m)} % > lab ${f2(sol)} %`; sol = m; } }
    }
    const betLim = o.src === "lab" && o.guard ? SPEC.bet + U_BET : SPEC.bet;
    if (bet < betLim) { flags.add("betulin purity"); why.push(`betulin purity ${f2(bet)} % < ${f1(betLim)} %`); }
    if (sol > SPEC.sol) { flags.add("residual ethanol"); why.push(`residual ethanol ${f2(sol)} % > ${SPEC.sol} %${solNote ? " (" + solNote + ")" : ""}`); }
    if (sub < SPEC.sub) { flags.add("suberin purity"); why.push(`suberin purity ${f1(sub)} % < ${SPEC.sub} %`); }
    const betDry = rec.betLot; // as packed; residual ethanol under 1 % barely moves the yield
    if (o.yld === "wet") { const y = (1000 * betDry) / rec.wet; if (y < WIN_WET[0] || y > WIN_WET[1]) { flags.add("yield"); why.push(`yield ${f1(y)} kg per wet tonne outside ${WIN_WET.join(" to ")}`); } }
    if (o.yld === "dry") { const y = (1000 * betDry) / Ow; if (y < WIN_DRY[0] || y > WIN_DRY[1]) { flags.add("yield"); why.push(`yield ${f1(y)} kg per dry tonne outside ${WIN_DRY.join(" to ")}`); } }
    if (o.proc === "logged" && (b.Rset < PROC.R[0] || b.hold < PROC.t)) { flags.add("process"); why.push(b.hold < PROC.t ? `hold timer ${b.hold} min < ${PROC.t}` : "solvent set point out of window"); }
    if (o.proc === "measured") {
      if (b.R < PROC.R[0] || b.R > PROC.R[1]) { flags.add("process"); why.push(`flowmeter ratio ${f1(b.R)} L/kg outside ${PROC.R.join(" to ")}`); }
      if (s < PROC.s) { flags.add("process"); why.push(`liquor ${f1(100 * s)} % ethanol < ${100 * PROC.s} %`); }
      if (b.tp < PROC.t) { flags.add("process"); why.push(`probe ${b.tp} min at temperature < ${PROC.t}`); }
    }
    if (o.wood && rec.wood > 10) { flags.add("intake"); why.push(`wood ${rec.wood} % > 10 %`); }
    return { pass: flags.size === 0, flags, why, seen: { bet, sub, sol } };
  }
  function scoreAll(o) {
    const S = BATCHES.map((b) => { const r = check(b, o), g = b.gold; return { b, r, right: r.pass === g.pass, caught: !g.pass && !r.pass, falseRej: g.pass && !r.pass, reason: !g.pass && g.fails.some((f) => r.flags.has(f)) }; });
    const by = (sc) => { const xs = S.filter((x) => !sc || x.b.scale === sc); return { n: xs.length, fails: xs.filter((x) => !x.b.gold.pass).length, good: xs.filter((x) => x.b.gold.pass).length, caught: xs.filter((x) => x.caught).length, fr: xs.filter((x) => x.falseRej).length, right: xs.filter((x) => x.right).length, reason: xs.filter((x) => x.reason).length }; };
    return { S, all: by(null), pilot: by("pilot"), prod: by("production") };
  }

  // ---------- Rendering ----------
  let current = "v1", own = { ...VERSIONS.v2 }, sel = 0;
  const $ = (id) => document.getElementById(id);
  const opts = () => (current === "own" ? own : VERSIONS[current]);
  function mbChart(b) {
    const t = b.t, W = 560, X0 = 150, BW = W - X0 - 20, sc = BW / t.Bd, COLS = ["#2f5bea", "#1f7a4d", "#f2b84b", "#b9b6ab"];
    let x = X0; const segs = t.mb.map(([n, v], i) => { const w = v * sc, r = `<rect x="${x}" y="58" width="${Math.max(0.5, w)}" height="26" fill="${COLS[i]}"><title>${n}: ${f1(v)} kg</title></rect>`; x += w; return r; }).join("");
    const inB = [["Betulin", t.Bet0, "#2f5bea"], ["Suberin", t.O * MILLS[b.mill].cs, "#1f7a4d"], ["Other outer bark", t.O - t.Bet0 - t.O * MILLS[b.mill].cs, "#d8d5cc"], ["Wood", t.Wd, "#8a5a00"]];
    let x2 = X0; const inSegs = inB.map(([n, v, c]) => { const w = v * sc, r = `<rect x="${x2}" y="14" width="${Math.max(0.5, w)}" height="26" fill="${c}"><title>${n}: ${f1(v)} kg</title></rect>`; x2 += w; return r; }).join("");
    const sum = t.mb.reduce((a, [, v]) => a + v, 0), recSum = b.rec.betLot * (1 - t.r) + b.rec.subLot + b.rec.liquor + b.rec.spent;
    return `<div class="label">Dry mass balance, true values (kg)</div><svg viewBox="0 0 ${W} 100" style="width:100%;max-width:${W}px;background:#fff">
      <text x="${X0 - 8}" y="32" font-size="11" text-anchor="end" fill="#5d6170">dry intake ${f1(t.Bd)}</text>${inSegs}
      <text x="${X0 - 8}" y="76" font-size="11" text-anchor="end" fill="#5d6170">outputs ${f1(sum)}</text>${segs}</svg>
      <div class="small note">Intake: <span class="inm-key" style="background:#2f5bea"></span>betulin ${f1(t.Bet0)} <span class="inm-key" style="background:#1f7a4d"></span>suberin ${f1(inB[1][1])} <span class="inm-key" style="background:#d8d5cc"></span>other outer bark ${f1(inB[2][1])} <span class="inm-key" style="background:#8a5a00"></span>wood ${f1(t.Wd)} · Outputs: ${t.mb.map(([n, v], i) => `<span class="inm-key" style="background:${COLS[i]}"></span>${n.toLowerCase()} ${f1(v)}`).join(" ")}</div>
      <div class="small" style="margin-top:4px">Closure from the weighed outputs: ${f1(recSum)} of ${f1(t.Bd)} kg dry intake = <b>${f1((100 * recSum) / t.Bd)} %</b> · betulin extracted ${f1(100 * t.X)} % (solubility limit ${f1(100 * t.Xeq)} %) · liquor ${f1(100 * t.s)} % ethanol</div>`;
  }
  function render() {
    const o = opts(), R = scoreAll(o);
    $("inm-tabs").innerHTML = ["v1", "v2", "v3", "own"].map((k) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${NAMES[k]}</button>`).join("");
    const dis = current === "own" ? "" : "disabled";
    $("inm-opts").innerHTML = `<div class="label">What this version does ${current === "own" ? "(change it)" : "(pick ‘Your check’ to change it)"}</div>` + OPTS.map((x) => x.sel
      ? `<label class="small" style="display:block;margin:5px 0">${esc(x.label)} <select data-o="${x.k}" style="width:auto;display:inline-block;max-width:100%" ${dis}>${x.sel.map(([v, l]) => `<option value="${v}" ${String(o[x.k]) === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
      : `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-o="${x.k}" ${o[x.k] ? "checked" : ""} ${dis}> ${esc(x.label)}</label>`).join("") +
      `<div class="note small" style="margin-top:6px">Always applied: betulin purity ≥ ${SPEC.bet} %, residual ethanol ≤ ${SPEC.sol} %, suberin acid fraction purity ≥ ${SPEC.sub} % (simplified placeholders). All three versions were tuned on pilot batches.${o.src === "pred" ? " The prediction ignores the lab, uses the logged hold minus a 10 min pilot heat-up, nominal mill composition and a 2 cm pilot cake." : ""}</div>`;
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    const a = R.all;
    $("inm-stats").innerHTML = card("Failed batches caught", `${a.caught}/${a.fails}`, `${a.reason} of them for a hand-marked reason`, a.caught < a.fails) + card("Good batches rejected", `${a.fr}/${a.good}`, "in-spec batches this version would hold or rework", a.fr > 0) +
      `<div class="card" style="grid-column:1/-1"><div class="label">By scale: tuned on pilot, never tuned on production</div><table><tr><th>Scale</th><th>Failed caught</th><th>Good rejected</th><th>Batches right</th></tr>${[["Pilot, 120 kg wet bark", R.pilot], ["Production, 2 400 kg wet bark", R.prod]].map(([n, x]) => `<tr><td>${n}</td><td>${x.caught}/${x.fails}</td><td>${x.fr}/${x.good}</td><td>${x.right}/${x.n}</td></tr>`).join("")}</table></div>`;
    $("inm-table").innerHTML = `<tr><th>Batch</th><th>Scale</th><th>Trap</th><th>Hand mark</th><th>This version</th><th>Result</th></tr>` + R.S.map((x, i) =>
      `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${x.b.id}</b><div class="small note">${esc(x.b.title)}</div></td><td class="small">${x.b.scale}</td><td class="small">${esc(x.b.tag)}</td>
      <td class="small">${x.b.gold.pass ? '<span class="pill good">pass</span>' : `<span class="pill bad">fail</span> ${x.b.gold.fails.join(", ")}`}</td><td class="small">${x.r.pass ? "pass" : "hold"}${x.r.pass ? "" : `<div class="note">${[...x.r.flags].join(", ")}</div>`}</td>
      <td>${x.right ? '<span class="pill good">right</span>' : x.falseRej ? '<span class="pill warn">good batch rejected</span>' : '<span class="pill bad">failed batch passed</span>'}</td></tr>`).join("");
    const x = R.S[sel], b = x.b, t = b.t, rec = b.rec;
    const tv = (v, lim, lo, d) => `<span class="pill ${lo ? (v < lim ? "bad" : "good") : v > lim ? "bad" : "good"}">${v.toFixed(d)}</span>`;
    $("inm-find").innerHTML = `<div class="label">${b.id} · ${b.scale} · hand mark</div><div class="small"><span class="pill ${b.gold.pass ? "good" : "bad"}">${b.gold.pass ? "pass" : "fail: " + b.gold.fails.join(", ")}</span> ${esc(b.gold.why)}</div>
      <div class="tablewrap" style="margin-top:10px"><table><tr><th></th><th>Betulin purity %</th><th>Residual ethanol %</th><th>Suberin purity %</th></tr>
      <tr><td>True lot</td><td>${tv(t.purity, SPEC.bet, true, 2)}</td><td>${tv(100 * t.r, SPEC.sol, false, 2)}</td><td>${tv(t.subPur, SPEC.sub, true, 1)}</td></tr>
      <tr><td>Lab panel as entered</td><td>${rec.labBet.toFixed(2)}</td><td>${rec.labSol}${b.unit ? ' <span class="pill warn">ppm in % field</span>' : ""}</td><td>${rec.labSub.toFixed(1)}</td></tr>
      <tr><td>This version sees</td><td>${x.r.seen.bet.toFixed(2)}</td><td>${x.r.seen.sol.toFixed(2)}</td><td>${x.r.seen.sub.toFixed(1)}</td></tr></table></div>
      <div class="label" style="margin-top:12px">${NAMES[current]} says: ${x.r.pass ? "pass" : "hold"}</div><div class="small">${x.r.why.length ? x.r.why.map(esc).join("; ") : "nothing out of window"}</div>
      <div style="margin-top:12px">${mbChart(b)}</div>`;
    $("inm-rec").innerHTML = `<div class="label">Process record ${b.id} (synthetic)</div><div class="tablewrap" style="border:0"><table>
      <tr><td>Bark intake</td><td class="small">${rec.wet.toLocaleString("en-GB")} kg wet birch bark from ${esc(b.mill)} (invented; ${esc(MILLS[b.mill].note)}), ${b.month} · moisture ${rec.moisture} % (oven test) · wood ${rec.wood} % (sieve test)</td></tr>
      <tr><td>Extraction</td><td class="small">ethanol, recipe ${b.Rset} L per kg dry bark, flowmeter ${f1(b.R)} L/kg · set point 78 °C, hold timer ${b.hold} min · probe at or above 75 °C for ${b.tp} min</td></tr>
      <tr><td>Crystallisation</td><td class="small">${b.scale === "pilot" ? "pilot vessel, fast cooling" : "production crystalliser, slower cooling"}</td></tr>
      <tr><td>Drying</td><td class="small">vacuum dryer, cake ${b.L} cm deep, ${b.td} h · lab sample: ${b.sample === "top port" ? `scoop from the top ${SAMPLE_DEPTH} cm through the dryer port` : "tray blended before sampling"}</td></tr>
      <tr><td>Weighed outputs</td><td class="small">betulin lot ${rec.betLot} kg as packed · suberin lot ${rec.subLot} kg · mother liquor solids ${rec.liquor} kg · spent bark solids ${rec.spent} kg (dry)</td></tr>
      <tr><td>Lab panel</td><td class="small">betulin purity ${rec.labBet.toFixed(2)} % (HPLC, stated ±${U_BET} pp) · residual ethanol ${rec.labSol} (field unit %) · suberin acid fraction purity ${rec.labSub.toFixed(1)} %</td></tr></table></div>
      <div class="note small" style="margin-top:8px">Model, all constants invented: dry intake = wet × (1 − moisture); betulin dissolved is capped by a solubility placeholder that falls with the water the bark brings into the liquor, and approaches it with a 40 min time constant at temperature; crystallisation recovers ${SCALE.pilot.rec * 100} % at pilot and ${SCALE.production.rec * 100} % at production; residual ethanol follows the first mode of diffusion out of the top of the cake, so drying time scales with depth²; suberin is 80 % of its bark content after depolymerisation, diluted by wood fragments, bark phenolics and unextracted betulin; spent solids close the balance. Specs and the lab uncertainty are placeholders, not a customer, REACH or cosmetic-ingredient specification.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("inm-tabs").onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; current = b.dataset.k; render(); };
    $("inm-opts").onchange = (ev) => { const k = ev.target.dataset.o; if (!k || current !== "own") return; const sp = OPTS.find((x) => x.k === k); own[k] = sp && sp.sel ? ev.target.value : ev.target.checked; render(); };
    $("inm-table").onclick = (ev) => { const tr = ev.target.closest("tr[data-i]"); if (!tr) return; sel = +tr.dataset.i; render(); };
    render();
  });
})();
