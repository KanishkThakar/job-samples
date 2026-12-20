/* Reclaimed sand quality test set (demo). Fifty synthetic working days of on-site thermo-mechanical sand reclamation
   at three invented foundries: two silica-sand furan foundries the checks were tuned on and one new foundry that runs
   chromite sand. Each day holds the reclaimer record (used sand in, drum temperature, throughput, dust filter pressure
   drop, outlet sand temperature, silo bulk density) and the lab record (daily loss on ignition, sieve analysis on
   Mondays and Thursdays with the AFS grain fineness number, a weekly magnetic fraction), with entry times. Traps are
   planted on purpose: a binder change, chromite mixed into silica sand, a heavy casting schedule, fines building up
   over weeks, late loss-on-ignition entries, a new foundry with different sand, and normal days. The true reclaimed
   sand comes from a sand mass balance; each day carries a hand-marked quality call (release or hold, and the reason)
   that the harness checks against the true sand. Check versions are scored on bad sand caught, good sand held, and
   per foundry. Real formulas: AFS grain fineness number from sieve multipliers, LOI as mass lost on ignition, the
   density of a silica-chromite mix, the tonnes-km arithmetic of transport CO2. Every limit, rate, distance and
   emission factor is an invented placeholder. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) / Math.sqrt(0.5); };
  const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);

  // ---------- Sieves and AFS grain fineness number (real AFS multipliers) ----------
  const SIEVES = ["6", "12", "20", "30", "40", "50", "70", "100", "140", "200", "270", "pan"];
  const OPEN = [3.35, 1.7, 0.85, 0.6, 0.425, 0.3, 0.212, 0.15, 0.106, 0.075, 0.053, 0];
  const MULT = [3, 5, 10, 20, 30, 40, 50, 70, 100, 140, 200, 300];
  const afs = (ret) => ret.reduce((s, v, i) => s + v * MULT[i], 0) / ret.reduce((s, v) => s + v, 0);
  const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
  // Clean-grain distribution: log-normal in grain size with median d50 (mm) and spread sg; % retained on each sieve.
  function grains(d50, sg) {
    const cdf = (d) => (d <= 0 ? 0 : 0.5 * (1 + erf(Math.log(d / d50) / (sg * Math.SQRT2))));
    return OPEN.map((o, i) => 100 * ((i === 0 ? 1 : cdf(OPEN[i - 1])) - cdf(o)));
  }
  // Add fines (% of the sand) to the three finest screens and renormalise to 100 %.
  function withFines(base, fines) { const r = base.map((v) => v * (1 - fines / 100)); r[9] += 0.4 * fines; r[10] += 0.3 * fines; r[11] += 0.3 * fines; return r; }
  const finesOf = (ret) => ret[9] + ret[10] + ret[11]; // through the 140 sieve

  // ---------- Placeholders ----------
  const LIM = { loi: 0.3, fines: 1.0, afsTol: 4, chromite: 2.0, silica: 6.0, temp: 35 };
  const K0 = 2.0; // binder burn-off rate in the drums at 700 °C, h⁻¹, doubling every 50 °C (placeholder)
  const EF = 0.08; // kg CO2 per tonne-km by truck (placeholder)
  const RHO = { si: 2.65, cr: 4.5 }, PACK = 0.6; // particle densities, g/cm³ (typical values) and an invented packing fraction
  const mixRho = (c) => PACK / ((1 - c) / RHO.si + c / RHO.cr); // c = chromite mass fraction; bulk density g/cm³
  const cFromRho = (rho) => (PACK / rho - 1 / RHO.si) / (1 / RHO.cr - 1 / RHO.si); // inverse of mixRho

  const FOUNDRIES = {
    "9A": { name: "Foundry 9A", sand: "silica", binder: "furan no-bake", unit: "electric reclaimer, 1 t/h", rate: 1, hours: 18, afs: 55, d50: 0.2454, sg: 0.30, loiIn: 1.45, T: 730, eff0: 0.88, decay: 0.0095, dp0: 1.0, km: 650, land: 40, tuned: true },
    "9B": { name: "Foundry 9B", sand: "silica", binder: "furan no-bake", unit: "gas reclaimer, 2 t/h", rate: 2, hours: 18, afs: 51, d50: 0.2679, sg: 0.30, loiIn: 1.3, T: 720, eff0: 0.86, decay: 0.002, dp0: 1.0, km: 420, land: 25, tuned: true },
    "9C": { name: "Foundry 9C", sand: "chromite", binder: "furan no-bake", unit: "gas reclaimer, 2 t/h", rate: 2, hours: 16, afs: 44, d50: 0.3193, sg: 0.28, loiIn: 1.1, T: 720, eff0: 0.86, decay: 0.002, dp0: 1.6, km: 1200, land: 30, tuned: false },
  };
  const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  // Day events. sm: sand-to-metal ratio; core: extra binder from a new core line (LOI points); dT: drum set point change;
  // cr: chromite share (silica foundry) or silica share (chromite foundry); late: LOI entered after the release decision.
  const EVENTS = {
    "9A": { 7: { cr: 0.034, tag: "chromite mixed into silica", note: "Pump housings with chromite facing sand; chromite carried into the silica stream" }, 8: { cr: 0.027, tag: "chromite mixed into silica", note: "Second day of the chromite-faced jobs" },
      9: { late: true, tag: "late LOI entry", note: "LOI test entered at 16:40, after the 06:00 release" } },
    "9B": { 4: { sm: 3.0, tag: "heavy casting schedule", note: "Heavy castings week: sand-to-metal ratio 3:1 instead of 5:1" }, 5: { sm: 3.5, tag: "heavy casting schedule", note: "Heavy castings, second day, lighter mix of jobs (3.5:1)" },
      8: { core: 2.1, late: true, tag: "binder change", note: "New cold-box core line starts; core binder joins the furan sand; LOI entered late" }, 9: { core: 2.1, tag: "binder change", note: "Core line running" }, 10: { core: 2.1, tag: "binder change", note: "Core line running" },
      11: { core: 2.1, dT: 60, tag: "binder change, drum adjusted", note: "Core line running; drum set point raised by 60 °C" }, 12: { core: 2.1, dT: 60, tag: "binder change, drum adjusted", note: "Core line running; drum at the new set point" },
      15: { late: true, tag: "late LOI entry", note: "LOI test entered the next morning" } },
    "9C": { 4: { cr: 0.115, tag: "silica mixed into chromite", note: "Silica core sand from a new core supplier mixed into the chromite stream" } },
  };
  const NDAYS = { "9A": 20, "9B": 20, "9C": 10 };

  // ---------- True reclaimed sand: mass balance per day ----------
  function trueDay(F, d, ev, r) {
    const n = () => gauss(r), sm = ev.sm || 5, load = 0.9 + 0.04 * n();
    const used = F.rate * F.hours * load;                                         // t of used sand into the reclaimer
    const loiIn = (F.loiIn + (ev.core || 0)) * (sm / 5) ** 0.3 * (1 + 0.03 * n()); // heavy pours burn more binder in the mould
    const T = F.T + (ev.dT || 0), k = K0 * 2 ** ((T - 700) / 50), tau = 0.78 / load; // h⁻¹ and residence time (h), placeholders
    const loiOut = 0.04 + loiIn * Math.exp(-k * tau);
    const fGen = 3.0 * (5 / sm) * (1 + 0.04 * n());                               // % fines after the drums (grain breakage, ash)
    const eff = F.eff0 - F.decay * d;                                             // dust removal efficiency, filter serviced on day 0
    const dustLeft = (100 * fGen * (1 - eff)) / (100 - fGen * eff);               // % of the reclaimed sand
    const cr = ev.cr != null ? ev.cr : F.sand === "silica" ? 0.003 * (1 + 0.3 * n()) : 0.02 * (1 + 0.2 * n());
    const ret = withFines(grains(F.d50 * (1 + 0.006 * n()), F.sg), dustLeft), fines = finesOf(ret); // fines = natural fine tail + dust left
    const burned = (used * (loiIn - loiOut)) / 100, dust = (used * fGen * eff) / 100, out = used - burned - dust;
    const temp = 20 + 9 * load * (5 / sm) ** 1.2 + 0.4 * n();
    const chromite = F.sand === "silica" ? cr : 1 - cr;                           // chromite mass fraction in the sand
    return { used, loiIn, loiOut, T, k, tau, fGen, eff, dustLeft, fines, ret, afs: afs(ret), cr, chromite, burned, dust, out, temp, rho: mixRho(chromite), sm, load };
  }
  function failsOf(F, t) {
    const f = [];
    if (t.loiOut > LIM.loi) f.push("LOI");
    if (t.fines > LIM.fines) f.push("fines");
    if (Math.abs(t.afs - F.afs) > LIM.afsTol) f.push("AFS");
    if (F.sand === "silica" ? 100 * t.cr > LIM.chromite : 100 * t.cr > LIM.silica) f.push(F.sand === "silica" ? "chromite" : "silica");
    if (t.temp > LIM.temp) f.push("sand temperature");
    return f;
  }
  const DAYS = [];
  for (const fk of Object.keys(FOUNDRIES)) {
    const F = FOUNDRIES[fk], r = rng(fk.charCodeAt(1) * 7919);
    for (let d = 1; d <= NDAYS[fk]; d++) {
      const ev = Object.assign(fk === "9A" && d >= 10 ? { tag: "fines building up", note: "Dust filter last serviced on day 0" } : {}, (EVENTS[fk] || {})[d] || {}), t = trueDay(F, d, ev, r), n = () => gauss(r), dow = (d - 1) % 5;
      const sieveDay = dow === 0 || dow === 3, magDay = dow === 0;
      const sieve = sieveDay ? t.ret.map((v) => v * (1 + 0.03 * n())) : null;
      const rec = {
        used: +t.used.toFixed(1), drumT: t.T, tput: +(t.used / F.hours).toFixed(2), dp: +(F.dp0 + 5 * (F.eff0 - t.eff) + 0.03 * n()).toFixed(2),
        temp: +t.temp.toFixed(1), rho: +(t.rho + 0.002 * n()).toFixed(3), sm: t.sm, core: !!ev.core,
        loi: +(t.loiOut + 0.012 * n()).toFixed(2), late: !!ev.late, sieve, afs: sieve ? +afs(sieve).toFixed(1) : null, fines: sieve ? +finesOf(sieve).toFixed(2) : null,
        mag: magDay ? +(100 * t.chromite + 0.3 * n()).toFixed(1) : null,
      };
      const fails = failsOf(F, t);
      DAYS.push({ fk, F, d, dow: DOW[dow], ev, t, rec, gold: { pass: fails.length === 0, fails, tag: ev.tag || (fk === "9C" ? "new foundry, normal day" : "normal day") } });
    }
  }
  // Hand-marked reason, written from the true sand of each day.
  function why(x) {
    const t = x.t, F = x.F, g = x.gold, parts = [];
    if (g.fails.includes("LOI")) parts.push(`LOI after the drums is ${f2(t.loiOut)} % against ${LIM.loi} % (used sand came in at ${f2(t.loiIn)} %)`);
    if (g.fails.includes("fines")) parts.push(`fines are ${f2(t.fines)} % against ${LIM.fines} %: dust removal is down to ${Math.round(100 * t.eff)} % ${x.d} days after the filter service`);
    if (g.fails.includes("AFS")) parts.push(`AFS ${f1(t.afs)} is outside ${F.afs} ± ${LIM.afsTol}`);
    if (g.fails.includes("chromite")) parts.push(`chromite is ${f1(100 * t.cr)} % of the silica sand against ${LIM.chromite} %`);
    if (g.fails.includes("silica")) parts.push(`silica is ${f1(100 * t.cr)} % of the chromite sand against ${LIM.silica} %`);
    if (g.fails.includes("sand temperature")) parts.push(`sand leaves the cooler at ${f1(t.temp)} °C against ${LIM.temp} °C after hot sand from heavy pours`);
    if (parts.length) return "Hold: " + parts.join("; ") + ".";
    const ok = `Release: LOI ${f2(t.loiOut)} %, fines ${f2(t.fines)} %, AFS ${f1(t.afs)}, ${f1(t.temp)} °C.`;
    if (x.ev.dT) return ok + " The core binder is still there, but the hotter drum burns it off.";
    if (x.ev.late) return ok + " The LOI result arrived after release but was in spec.";
    if (x.fk === "9C") return ok + " Chromite sand at its own AFS target; this is what normal looks like here.";
    return ok;
  }
  DAYS.forEach((x) => (x.gold.why = why(x)));

  // ---------- Check versions ----------
  const FIXED = { afs: [48, 60], mag: LIM.chromite }; // windows from 9A and 9B, where the checks were tuned
  const VERSIONS = {
    v1: { win: "fixed", miss: "carry", finesSrc: "sieve", temp: false, rhoCr: false, binderLog: false },
    v2: { win: "fixed", miss: "predict", finesSrc: "proxy", temp: true, rhoCr: true, binderLog: true },
    v3: { win: "own", miss: "predict", finesSrc: "proxy", temp: true, rhoCr: true, binderLog: true },
  };
  const NAMES = { v1: "Lab limits v1", v2: "Lab + reclaimer signals v2", v3: "Per-foundry baseline v3", own: "Your check" };
  const OPTS = [
    { k: "win", label: "AFS, magnetic fraction and density windows", sel: [["fixed", "fixed, tuned at 9A and 9B (AFS 48 to 60, chromite ≤ 2 %)"], ["own", "each foundry's own: learnt from its first 5 days"]] },
    { k: "miss", label: "When today's LOI is not entered by release time", sel: [["carry", "use the last LOI on file"], ["hold", "hold the sand"], ["predict", "predict LOI from drum temperature, throughput and the binder log"]] },
    { k: "finesSrc", label: "Fines on days without a sieve analysis", sel: [["sieve", "last sieve analysis"], ["proxy", "dust filter pressure drop, calibrated at 9A"]] },
    { k: "temp", label: `Hold when outlet sand is above ${LIM.temp} °C` },
    { k: "rhoCr", label: "Estimate chromite or silica share from silo bulk density between magnetic tests" },
    { k: "binderLog", label: "Read the binder log (core line on or off) in the LOI prediction" },
  ];
  const prevOf = (x, key) => { const xs = DAYS.filter((y) => y.fk === x.fk && y.d < x.d && y.rec[key] != null); return xs.length ? xs[xs.length - 1] : null; };
  // Pressure-drop proxy for fines: least-squares line through the 9A sieve days (where the checks were tuned).
  const CAL = (() => { const xs = DAYS.filter((x) => x.fk === "9A" && x.rec.fines != null), n = xs.length, mx = xs.reduce((s, x) => s + x.rec.dp, 0) / n, my = xs.reduce((s, x) => s + x.rec.fines, 0) / n;
    const b = xs.reduce((s, x) => s + (x.rec.dp - mx) * (x.rec.fines - my), 0) / xs.reduce((s, x) => s + (x.rec.dp - mx) ** 2, 0); return { a: my - b * mx, b, n }; })();
  const BASE = {};
  for (const fk of Object.keys(FOUNDRIES)) {
    const xs = DAYS.filter((x) => x.fk === fk && x.d <= 5), sv = xs.filter((x) => x.rec.afs != null), mg = xs.filter((x) => x.rec.mag != null);
    BASE[fk] = { afs: sv.reduce((s, x) => s + x.rec.afs, 0) / sv.length, mag: mg.reduce((s, x) => s + x.rec.mag, 0) / mg.length, rho: xs.reduce((s, x) => s + x.rec.rho, 0) / xs.length };
  }
  function check(x, o) {
    const F = x.F, rec = x.rec, flags = new Set(), why = [], seen = {};
    // LOI
    let loi = rec.late ? null : rec.loi, src = "lab";
    if (loi == null) {
      if (o.miss === "carry") { const p = prevOf(x, "loi"); loi = p ? p.rec.loi : null; src = p ? `carried from day ${p.d}` : "none"; }
      else if (o.miss === "hold") { flags.add("LOI"); why.push("LOI not entered by release time: held"); src = "missing"; }
      else {
        const loiIn = F.loiIn + (o.binderLog && rec.core ? 2.1 : 0), load = rec.tput / F.rate, k = K0 * 2 ** ((rec.drumT - 700) / 50);
        loi = 0.04 + loiIn * Math.exp(-k * (0.78 / load)); src = "predicted";
      }
    }
    seen.loi = loi; seen.loiSrc = src;
    if (loi != null && loi > LIM.loi) { flags.add("LOI"); why.push(`LOI ${f2(loi)} % (${src}) > ${LIM.loi} %`); }
    // Fines and AFS
    let fines, afsV, fsrc;
    if (rec.fines != null) { fines = rec.fines; afsV = rec.afs; fsrc = "sieve today"; }
    else {
      const p = prevOf(x, "fines"); afsV = p ? p.rec.afs : null;
      if (o.finesSrc === "sieve") { fines = p ? p.rec.fines : null; fsrc = p ? `sieve day ${p.d}` : "none"; }
      else if (o.win === "own") { fines = p.rec.fines + CAL.b * (rec.dp - p.rec.dp); fsrc = `pressure drop since sieve day ${p.d}`; }
      else { fines = CAL.a + CAL.b * rec.dp; fsrc = "pressure drop (9A fit)"; }
    }
    seen.fines = fines; seen.finesSrc = fsrc; seen.afs = afsV;
    if (fines != null && fines > LIM.fines) { flags.add("fines"); why.push(`fines ${f2(fines)} % (${fsrc}) > ${LIM.fines} %`); }
    const afsWin = o.win === "own" ? [BASE[x.fk].afs - LIM.afsTol, BASE[x.fk].afs + LIM.afsTol] : FIXED.afs;
    if (afsV != null && (afsV < afsWin[0] || afsV > afsWin[1])) { flags.add("AFS"); why.push(`AFS ${f1(afsV)} outside ${f1(afsWin[0])} to ${f1(afsWin[1])}`); }
    // Chromite in silica, or silica in chromite
    let mixPct = null, msrc = "";
    const lastMag = rec.mag != null ? x : prevOf(x, "mag");
    if (rec.mag != null) { mixPct = rec.mag; msrc = "magnetic test today"; }
    else if (o.rhoCr) {
      if (o.win === "own") { mixPct = Math.min(100, Math.max(0, BASE[x.fk].mag + 100 * (cFromRho(rec.rho) - cFromRho(BASE[x.fk].rho)))); msrc = "bulk density against this foundry's baseline"; }
      else { mixPct = Math.max(0, 100 * cFromRho(rec.rho)); msrc = "bulk density"; }
    } else if (lastMag) { mixPct = lastMag.rec.mag; msrc = `magnetic test day ${lastMag.d}`; }
    seen.mag = mixPct; seen.magSrc = msrc;
    if (mixPct != null) {
      // Fixed: every sand is judged as silica. Own: the baseline tells silica (magnetic fraction near 0) from chromite (near 100).
      const isCr = o.win === "own" && BASE[x.fk].mag > 50, contam = isCr ? 100 - mixPct : mixPct, lim = isCr ? LIM.silica : FIXED.mag;
      if (contam > lim) { const what = isCr ? "silica" : "chromite"; flags.add(what); why.push(`${what} ${f1(contam)} % (${msrc}) > ${lim} %`); }
    }
    if (o.temp && rec.temp > LIM.temp) { flags.add("sand temperature"); why.push(`outlet sand ${f1(rec.temp)} °C > ${LIM.temp} °C`); }
    return { pass: flags.size === 0, flags, why, seen };
  }
  function scoreAll(o) {
    const S = DAYS.map((x) => { const r = check(x, o), g = x.gold; return { x, r, right: r.pass === g.pass, caught: !g.pass && !r.pass, falseRej: g.pass && !r.pass, reason: !g.pass && g.fails.some((f) => r.flags.has(f)) }; });
    const by = (fk) => { const xs = S.filter((s) => !fk || s.x.fk === fk); return { n: xs.length, bad: xs.filter((s) => !s.x.gold.pass).length, good: xs.filter((s) => s.x.gold.pass).length, caught: xs.filter((s) => s.caught).length, fr: xs.filter((s) => s.falseRej).length, right: xs.filter((s) => s.right).length, reason: xs.filter((s) => s.reason).length,
      tReleased: xs.filter((s) => s.r.pass).reduce((a, s) => a + s.x.t.out, 0), co2: xs.filter((s) => s.r.pass).reduce((a, s) => a + s.x.t.out * (s.x.F.km + s.x.F.land) * EF, 0) / 1000 }; };
    return { S, all: by(null), A: by("9A"), B: by("9B"), C: by("9C") };
  }

  // ---------- Rendering ----------
  let current = "v1", own = { ...VERSIONS.v2 }, sel = 0;
  const $ = (id) => document.getElementById(id);
  const opts = () => (current === "own" ? own : VERSIONS[current]);
  function chart(R, fk) {
    const xs = R.S.filter((s) => s.x.fk === fk), W = 600, H = 200, X = (d) => 44 + ((d - 1) * (W - 64)) / Math.max(1, xs.length - 1), Yf = (v) => 170 - (v / 1.6) * 140;
    const pts = (fn) => xs.map((s) => `${X(s.x.d)},${Yf(fn(s))}`).join(" ");
    const seenF = xs.filter((s) => s.r.seen.fines != null);
    return `<div class="label">${esc(FOUNDRIES[fk].name)}: fines in reclaimed sand, true and as this version sees them (%)</div><svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;background:#fff">
      ${[0, 0.4, 0.8, 1.2, 1.6].map((v) => `<line x1="40" x2="${W - 14}" y1="${Yf(v)}" y2="${Yf(v)}" stroke="#ecebe5"/><text x="34" y="${Yf(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`).join("")}
      <line x1="40" x2="${W - 14}" y1="${Yf(LIM.fines)}" y2="${Yf(LIM.fines)}" stroke="#b3261e" stroke-dasharray="4 3"/>
      <polyline fill="none" stroke="#2f5bea" stroke-width="2" points="${pts((s) => s.x.t.fines)}"/>
      <polyline fill="none" stroke="#f2b84b" stroke-width="2" stroke-dasharray="5 3" points="${seenF.map((s) => `${X(s.x.d)},${Yf(Math.min(1.6, s.r.seen.fines))}`).join(" ")}"/>
      ${xs.map((s, i) => `<g><circle cx="${X(s.x.d)}" cy="188" r="5" fill="${s.right ? "#1f7a4d" : s.falseRej ? "#f2b84b" : "#b3261e"}"/><text x="${X(s.x.d)}" y="${Yf(1.6) - 4}" font-size="9" text-anchor="middle" fill="#5d6170">${s.x.d}</text></g>`).join("")}</svg>
      <div class="small note"><span style="color:#2f5bea">━</span> true fines · <span style="color:#f2b84b">╍</span> fines this version sees · red dashed: ${LIM.fines} % placeholder · dots: <span style="color:#1f7a4d">●</span> right call <span style="color:#f2b84b">●</span> good sand held <span style="color:#b3261e">●</span> bad sand released</div>`;
  }
  function render() {
    const o = opts(), R = scoreAll(o);
    $("rsd-tabs").innerHTML = ["v1", "v2", "v3", "own"].map((k) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${NAMES[k]}</button>`).join("");
    const dis = current === "own" ? "" : "disabled";
    $("rsd-opts").innerHTML = `<div class="label">What this version does ${current === "own" ? "(change it)" : "(pick ‘Your check’ to change it)"}</div>` + OPTS.map((q) => q.sel
      ? `<label class="small" style="display:block;margin:5px 0">${esc(q.label)} <select data-o="${q.k}" style="width:auto;display:inline-block;max-width:100%" ${dis}>${q.sel.map(([v, l]) => `<option value="${v}" ${String(o[q.k]) === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
      : `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-o="${q.k}" ${o[q.k] ? "checked" : ""} ${dis}> ${esc(q.label)}</label>`).join("") +
      `<div class="note small" style="margin-top:6px">Always applied: LOI ≤ ${LIM.loi} %, fines through the 140 sieve ≤ ${LIM.fines} % (simplified placeholders). The true quality call also uses each foundry's own AFS target ± ${LIM.afsTol}, chromite in silica ≤ ${LIM.chromite} %, silica in chromite ≤ ${LIM.silica} % and outlet sand ≤ ${LIM.temp} °C. All versions were tuned at 9A and 9B; 9C is new.</div>`;
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    const a = R.all;
    $("rsd-stats").innerHTML = card("Bad sand days caught", `${a.caught}/${a.bad}`, `${a.reason} of them for a hand-marked reason`, a.caught < a.bad) + card("Good sand days held", `${a.fr}/${a.good}`, "days of in-spec sand this version would keep out of the moulds", a.fr > 0) +
      `<div class="card" style="grid-column:1/-1"><div class="label">By foundry: tuned at 9A and 9B, never tuned at 9C</div><table><tr><th>Foundry</th><th>Bad caught</th><th>Good held</th><th>Days right</th><th>Released t</th><th>Transport CO₂ avoided</th></tr>${[["9A", R.A], ["9B", R.B], ["9C", R.C]].map(([k, q]) => `<tr><td>${esc(FOUNDRIES[k].name)} <span class="note">${FOUNDRIES[k].sand}, ${esc(FOUNDRIES[k].unit)}</span></td><td>${q.caught}/${q.bad}</td><td>${q.fr}/${q.good}</td><td>${q.right}/${q.n}</td><td>${f1(q.tReleased)}</td><td>${f1(q.co2)} t</td></tr>`).join("")}</table>
      <div class="note small" style="margin-top:6px">Transport CO₂ avoided = released reclaimed tonnes × (virgin sand haul + landfill haul, km) × ${EF} kg CO₂ per tonne-km. Distances and the factor are placeholders; held sand avoids nothing that day.</div></div>`;
    $("rsd-chart").innerHTML = chart(R, R.S[sel].x.fk);
    $("rsd-table").innerHTML = `<tr><th>Day</th><th>Foundry</th><th>Trap</th><th>Hand mark</th><th>This version</th><th>Result</th></tr>` + R.S.map((s, i) =>
      `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${s.x.fk}-D${String(s.x.d).padStart(2, "0")}</b> <span class="note small">${s.x.dow}</span></td><td class="small">${s.x.fk}</td><td class="small">${esc(s.x.gold.tag)}</td>
      <td class="small">${s.x.gold.pass ? '<span class="pill good">release</span>' : `<span class="pill bad">hold</span> ${s.x.gold.fails.join(", ")}`}</td><td class="small">${s.r.pass ? "release" : "hold"}${s.r.pass ? "" : `<div class="note">${[...s.r.flags].join(", ")}</div>`}</td>
      <td>${s.right ? '<span class="pill good">right</span>' : s.falseRej ? '<span class="pill warn">good sand held</span>' : '<span class="pill bad">bad sand released</span>'}</td></tr>`).join("");
    const s = R.S[sel], x = s.x, t = x.t, rec = x.rec, F = x.F;
    const tv = (v, bad, d) => `<span class="pill ${bad ? "bad" : "good"}">${v.toFixed(d)}</span>`;
    const mixLbl = F.sand === "silica" ? "Chromite in silica %" : "Silica in chromite %";
    const seenMix = s.r.seen.mag == null ? "none" : F.sand === "silica" ? f1(s.r.seen.mag) : f1(100 - s.r.seen.mag);
    $("rsd-find").innerHTML = `<div class="label">${x.fk}-D${String(x.d).padStart(2, "0")} · ${esc(F.name)} · ${x.dow} · hand mark</div><div class="small"><span class="pill ${x.gold.pass ? "good" : "bad"}">${x.gold.pass ? "release" : "hold: " + x.gold.fails.join(", ")}</span> ${esc(x.gold.why)}</div>
      ${x.ev.note ? `<div class="small note" style="margin-top:4px">Foundry log: ${esc(x.ev.note)}</div>` : ""}
      <div class="tablewrap" style="margin-top:10px"><table><tr><th></th><th>LOI %</th><th>Fines %</th><th>AFS</th><th>${mixLbl}</th><th>Outlet °C</th></tr>
      <tr><td>True reclaimed sand</td><td>${tv(t.loiOut, t.loiOut > LIM.loi, 2)}</td><td>${tv(t.fines, t.fines > LIM.fines, 2)}</td><td>${tv(t.afs, Math.abs(t.afs - F.afs) > LIM.afsTol, 1)}</td><td>${tv(100 * t.cr, 100 * t.cr > (F.sand === "silica" ? LIM.chromite : LIM.silica), 1)}</td><td>${tv(t.temp, t.temp > LIM.temp, 1)}</td></tr>
      <tr><td>This version sees</td><td class="small">${s.r.seen.loi == null ? "none" : f2(s.r.seen.loi)} <span class="note">${esc(s.r.seen.loiSrc)}</span></td><td class="small">${s.r.seen.fines == null ? "none" : f2(s.r.seen.fines)} <span class="note">${esc(s.r.seen.finesSrc)}</span></td><td class="small">${s.r.seen.afs == null ? "none" : f1(s.r.seen.afs)}</td><td class="small">${seenMix} <span class="note">${esc(s.r.seen.magSrc)}</span></td><td class="small">${opts().temp ? f1(rec.temp) : "not read"}</td></tr></table></div>
      <div class="label" style="margin-top:12px">${NAMES[current]} says: ${s.r.pass ? "release" : "hold"}</div><div class="small">${s.r.why.length ? s.r.why.map(esc).join("; ") : "nothing out of window"}</div>
      <div class="label" style="margin-top:6px">Sand mass balance today (true)</div><div class="small">${f1(t.used)} t used sand in = ${f1(t.out)} t reclaimed + ${f2(t.dust)} t dust removed + ${f2(t.burned)} t binder burned off · reclaim yield ${f1((100 * t.out) / t.used)} % · drum ${t.T} °C, residence ${f2(t.tau)} h · dust removal ${Math.round(100 * t.eff)} %${s.r.pass ? ` · released: avoids about ${Math.round(t.out * (F.km + F.land) * EF)} kg transport CO₂` : " · held: no transport CO₂ avoided today"}</div>`;
    $("rsd-rec").innerHTML = `<div class="label">Reclaimer and lab record ${x.fk}-D${String(x.d).padStart(2, "0")} (synthetic)</div><div class="tablewrap" style="border:0"><table>
      <tr><td>Foundry</td><td class="small">${esc(F.name)} (invented): ${F.sand} sand, ${esc(F.binder)}, ${esc(F.unit)}, AFS target ${F.afs} · sand-to-metal ratio ${rec.sm}:1${rec.core ? " · core line on" : ""}</td></tr>
      <tr><td>Reclaimer</td><td class="small">${rec.used} t used sand in · ${rec.tput} t/h · drum ${rec.drumT} °C · dust filter pressure drop ${rec.dp} kPa · outlet sand ${rec.temp} °C · silo bulk density ${rec.rho} g/cm³</td></tr>
      <tr><td>LOI</td><td class="small">${rec.late ? `entered after the release decision (value ${rec.loi} %)` : `${rec.loi} %, entered before release`}</td></tr>
      <tr><td>Sieve analysis</td><td class="small">${rec.sieve ? `% retained on ${SIEVES.map((sv, i) => `${sv}: ${rec.sieve[i].toFixed(1)}`).join(" · ")} → AFS ${rec.afs}, fines ${rec.fines} %` : "not run today (Mondays and Thursdays)"}</td></tr>
      <tr><td>Magnetic fraction</td><td class="small">${rec.mag != null ? `${rec.mag} %` : "not run today (Mondays)"}</td></tr></table></div>
      <div class="note small" style="margin-top:8px">Real formulas: AFS grain fineness number = Σ(% retained × AFS multiplier) / Σ % retained, multipliers 3 to 300 from sieve 6 to pan; bulk density of a silica-chromite mix from particle densities 2.65 and 4.5 g/cm³. Invented: grain size distributions, the drum burn-off rate (doubling every 50 °C), dust removal falling ${FOUNDRIES["9A"].decay * 100} points a day at 9A, the packing fraction, the pressure-drop calibration, all limits, haul distances and the emission factor.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("rsd-tabs").onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; current = b.dataset.k; render(); };
    $("rsd-opts").onchange = (ev) => { const k = ev.target.dataset.o; if (!k || current !== "own") return; const sp = OPTS.find((q) => q.k === k); own[k] = sp && sp.sel ? ev.target.value : ev.target.checked; render(); };
    $("rsd-table").onclick = (ev) => { const tr = ev.target.closest("tr[data-i]"); if (!tr) return; sel = +tr.dataset.i; render(); };
    render();
  });
})();
