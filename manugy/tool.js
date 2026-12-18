/* Changeover recipe checks (demo). Synthetic recipe files for three pouch-cell variants, a lab baseline per variant,
   and twelve run logs from one multi-variant line with nine deviations planted on purpose: the wrong recipe loaded
   after a changeover, setpoints carried over from the previous variant, parameters drifting out of one variant's
   window while still inside another's, a missing step, a reordered step, a dry-room excursion and a pilot run that
   no longer matches its lab baseline. A checker compares every run with its own recipe and baseline and reports each
   deviation with the step and the time it began (CUSUM onset); a line-wide-limits check is shown for contrast.
   Variants, recipes, values and runs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };

  // ---------- Recipe files (synthetic) ----------
  // Steps in recipe order. Each parameter: [key, label, unit, how it is logged: "s" sampled per interval, "c" per cell, "d" step duration in h]
  const STEPS = [
    ["coat", "Electrode coating", 60, [["loading", "Areal loading", "mg/cm²", "s"], ["dryerT", "Dryer temperature", "°C", "s"]]],
    ["cal", "Calendering", 30, [["thick", "Electrode thickness", "µm", "s"]]],
    ["dry", "Vacuum drying", null, [["vacT", "Oven temperature", "°C", "s"], ["dryDur", "Drying time", "h", "d"]]],
    ["stack", "Z-fold stacking", 60, [["layers", "Layer count", "layers", "c"], ["align", "Edge alignment offset", "µm", "c"]]],
    ["weld", "Tab welding", 20, [["energy", "Ultrasonic energy", "J", "c"]]],
    ["seal3", "Pouch sealing, 3 sides", 30, [["seal3T", "Seal bar temperature", "°C", "c"]]],
    ["fill", "Electrolyte filling", 40, [["mass", "Fill mass", "g", "c"], ["dew", "Mini-environment dew point", "°C", "c"]]],
    ["wet", "Wetting rest", null, [["wetDur", "Rest time", "h", "d"], ["wetT", "Rest temperature", "°C", "s"]]],
    ["seal", "Degas and final seal", 40, [["sealT", "Seal bar temperature", "°C", "c"], ["dwell", "Seal dwell", "s", "c"]]],
  ].map(([k, name, min, params]) => ({ k, name, min, params: params.map(([key, label, unit, how]) => ({ key, label, unit, how })) }));
  const PARAM = Object.fromEntries(STEPS.flatMap((s) => s.params.map((p) => [p.key, { ...p, step: s.k }])));
  const P = (t, lo, hi, sd) => ({ t, lo, hi, sd });
  const VARIANTS = {
    "PD-12": { name: "Pouch 12 Ah, NMC811, drone pack", recipe: "PD-12 v3", p: { loading: P(22, 21.4, 22.6, 0.12), dryerT: P(110, 105, 115, 1), thick: P(72, 70, 74, 0.4), vacT: P(120, 117, 123, 0.8), dryDur: P(12, 11.5, 12.5, 0.1), layers: P(31, 31, 31, 0), align: P(60, 0, 150, 12), energy: P(180, 165, 195, 3), seal3T: P(185, 180, 190, 1), mass: P(38, 37.4, 38.6, 0.12), dew: P(-55, -70, -45, 1.2), wetDur: P(24, 22, 26, 0.3), wetT: P(40, 38, 42, 0.4), sealT: P(185, 180, 190, 1), dwell: P(4, 3.5, 4.5, 0.08) },
      lab: { loading: [22.02, 0.1], thick: [72.1, 0.5], mass: [38.03, 0.1] } },
    "PR-08": { name: "Pouch 8 Ah, LFP, robotics", recipe: "PR-08 v5", p: { loading: P(18, 17.5, 18.5, 0.12), dryerT: P(120, 115, 125, 1), thick: P(80, 78, 82, 0.4), vacT: P(125, 122, 128, 0.8), dryDur: P(10, 9.5, 10.5, 0.1), layers: P(25, 25, 25, 0), align: P(60, 0, 200, 12), energy: P(150, 135, 165, 3), seal3T: P(180, 175, 185, 1), mass: P(30.5, 29.9, 31.1, 0.12), dew: P(-55, -70, -45, 1.2), wetDur: P(18, 16, 20, 0.3), wetT: P(45, 43, 47, 0.4), sealT: P(180, 175, 185, 1), dwell: P(4.5, 4, 5, 0.08) },
      lab: { loading: [17.98, 0.1], thick: [80.2, 0.5], mass: [30.48, 0.1] } },
    "PH-05": { name: "Pouch 5 Ah, NMC622, high power", recipe: "PH-05 v2", p: { loading: P(14, 13.5, 14.5, 0.12), dryerT: P(105, 100, 110, 1), thick: P(58, 56, 60, 0.4), vacT: P(115, 112, 118, 0.8), dryDur: P(8, 7.5, 8.5, 0.1), layers: P(19, 19, 19, 0), align: P(50, 0, 150, 12), energy: P(120, 110, 130, 2), seal3T: P(190, 185, 195, 1), mass: P(18.2, 17.8, 18.6, 0.08), dew: P(-55, -70, -45, 1.2), wetDur: P(12, 11, 13, 0.3), wetT: P(40, 38, 42, 0.4), sealT: P(190, 185, 195, 1), dwell: P(3.5, 3, 4, 0.08) },
      lab: { loading: [14.01, 0.1], thick: [58.1, 0.5], mass: [18.21, 0.08] } },
  };
  const RECIPE_TO_V = Object.fromEntries(Object.entries(VARIANTS).map(([v, x]) => [x.recipe, v]));
  const LINE = Object.fromEntries(Object.keys(PARAM).map((k) => { const vs = Object.values(VARIANTS).map((v) => v.p[k]); return [k, { lo: Math.min(...vs.map((x) => x.lo)), hi: Math.max(...vs.map((x) => x.hi)) }]; }));

  // ---------- Runs and planted deviations ----------
  // plant: wrongRecipe | carry {param, from} | drift {param, from (sample index), slope} | skip {step} | swap [a, b] | offset {param, by}
  const RUNS = [
    { id: "R01", v: "PD-12" },
    { id: "R02", v: "PR-08", plant: { wrongRecipe: "PD-12" } },
    { id: "R03", v: "PR-08" },
    { id: "R04", v: "PH-05", plant: { carry: { param: "energy", from: "PR-08" } } },
    { id: "R05", v: "PH-05", plant: { drift: { param: "loading", from: 12, slope: 0.04 } } },
    { id: "R06", v: "PD-12", plant: { carry: { param: "layers", from: "PH-05" } } },
    { id: "R07", v: "PD-12", plant: { skip: "wet" } },
    { id: "R08", v: "PR-08", plant: { swap: ["dry", "stack"] } },
    { id: "R09", v: "PR-08", pilot: true, plant: { offset: { param: "mass", by: 0.34 } } },
    { id: "R10", v: "PH-05", plant: { drift: { param: "align", from: 8, slope: 11 } } },
    { id: "R11", v: "PD-12", plant: { drift: { param: "dew", from: 9, slope: 1.2 } } },
    { id: "R12", v: "PH-05" },
  ];
  const T0 = Date.UTC(2027, 0, 11, 6, 0) / 60000; // minutes; first run starts 11 Jan 2027 06:00
  const CELLS = 20;
  function simulate(run, i) {
    const r = rng(1000 + i * 97), V = VARIANTS[run.v], pl = run.plant || {};
    const loaded = pl.wrongRecipe ? VARIANTS[pl.wrongRecipe] : V, setV = loaded.p;
    const start = T0 + i * 1440, log = { id: run.id, v: run.v, pilot: !!run.pilot, prev: i ? RUNS[i - 1].v : null, start, recipe: loaded.recipe, steps: [], gold: null };
    let order = STEPS.map((s) => s.k).filter((k) => k !== pl.skip);
    if (pl.swap) { const a = order.indexOf(pl.swap[0]), b = order.indexOf(pl.swap[1]); [order[a], order[b]] = [order[b], order[a]]; }
    let t = start + 10;
    for (const k of order) {
      const S = STEPS.find((s) => s.k === k), st = { k, name: S.name, start: t, params: {} };
      const durH = S.params.find((p) => p.how === "d"); let len = S.min;
      if (durH) { const p = setV[durH.key]; const v = +(p.t + p.sd * gauss(r)).toFixed(2); st.params[durH.key] = { set: p.t, samples: [{ t, v }] }; len = Math.round(v * 60); }
      for (const p of S.params.filter((x) => x.how !== "d")) {
        let set = setV[p.key].t; const sd = setV[p.key].sd;
        if (pl.carry && pl.carry.param === p.key) set = VARIANTS[pl.carry.from].p[p.key].t;
        const n = p.how === "c" ? CELLS : durH ? Math.max(4, Math.floor(len / 60)) : Math.floor(len / 2), dt = len / n, samples = [];
        for (let j = 0; j < n; j++) {
          let v = set + sd * gauss(r);
          if (pl.drift && pl.drift.param === p.key && j >= pl.drift.from) v += pl.drift.slope * (j - pl.drift.from + 1);
          if (pl.offset && pl.offset.param === p.key) v += pl.offset.by;
          if (p.key === "layers") v = Math.round(set);
          if (p.key === "align") v = Math.max(0, v);
          samples.push({ t: Math.round(t + j * dt), v: +v.toFixed(p.key === "layers" ? 0 : 2) });
        }
        st.params[p.key] = { set, samples };
      }
      st.end = t + len; log.steps.push(st); t = st.end + 5;
    }
    log.end = t;
    // the labelled deviation: type, step, param, onset (minutes), and what an engineer would do
    const stepOf = (k) => log.steps.find((s) => s.k === k);
    if (pl.wrongRecipe) log.gold = { type: "recipe", step: "coat", onset: start, what: `Order is ${run.v} but recipe ${loaded.recipe} was loaded. Stop the run and quarantine the lot.` };
    if (pl.carry) { const p = PARAM[pl.carry.param]; log.gold = { type: "carryover", step: p.step, param: p.key, onset: stepOf(p.step).start, what: `${p.label} setpoint is still ${pl.carry.from}'s value after the changeover from ${pl.carry.from}.` }; }
    if (pl.drift) { const p = PARAM[pl.drift.param]; log.gold = { type: "window", step: p.step, param: p.key, onset: stepOf(p.step).params[p.key].samples[pl.drift.from].t, what: `${p.label} drifts out of the ${run.v} window.` }; }
    if (pl.skip) { const idx = STEPS.findIndex((s) => s.k === pl.skip); const next = log.steps.find((s) => STEPS.findIndex((x) => x.k === s.k) > idx); log.gold = { type: "missing", step: pl.skip, onset: next.start, what: `${STEPS[idx].name} was skipped.` }; }
    if (pl.swap) { const first = log.steps.find((s, j) => s.k !== STEPS.filter((x) => x.k !== pl.skip).map((x) => x.k)[j]); log.gold = { type: "order", step: pl.swap[0], onset: first.start, what: `${STEPS.find((s) => s.k === pl.swap[1]).name} ran before ${STEPS.find((s) => s.k === pl.swap[0]).name}.` }; }
    if (pl.offset) { const p = PARAM[pl.offset.param]; log.gold = { type: "baseline", step: p.step, param: p.key, onset: stepOf(p.step).start, what: `${p.label} sits inside the window but away from the lab baseline the pilot run should reproduce.` }; }
    return log;
  }
  const LOGS = RUNS.map(simulate);

  // ---------- The checks ----------
  // CUSUM (k = 0.5 sd, h = 5 sd): when a window is breached, date the deviation back to where the cumulative sum
  // last left zero, i.e. where the shift began, instead of the first sample outside the window.
  function cusumOnset(samples, target, sd, upto, dir) {
    let s = 0, lastZero = 0;
    for (let j = 0; j <= upto; j++) { const z = dir * (samples[j].v - target) / sd - 0.5; s = Math.max(0, s + z); if (s === 0) lastZero = j + 1; }
    return Math.min(lastZero, upto);
  }
  function check(log, mode, onsetMethod) {
    const flags = [], F = (type, step, param, onset, msg) => flags.push({ type, step, param, onset, msg });
    const V = VARIANTS[log.v];
    if (mode === "recipe" && RECIPE_TO_V[log.recipe] !== log.v) { F("recipe", "coat", null, log.start, `Recipe ${log.recipe} loaded for a ${log.v} order`); return flags; }
    // step sequence: against the variant's recipe (both modes use the same step list here)
    const want = STEPS.map((s) => s.k), got = log.steps.map((s) => s.k);
    const i = want.findIndex((k, j) => got[j] !== k);
    if (i >= 0) { const at = log.steps[i] || log.steps[log.steps.length - 1]; const S = STEPS[i];
      if (!got.includes(want[i])) F("missing", want[i], null, at.start, `${S.name} missing; ${at.name} ran in its place`);
      else F("order", want[i], null, at.start, `${at.name} ran before ${S.name}`); }
    for (const st of log.steps) for (const [key, rec] of Object.entries(st.params)) {
      const own = V.p[key], win = mode === "recipe" ? own : LINE[key], p = PARAM[key];
      if (mode === "recipe" && Math.abs(rec.set - own.t) > 1e-9) {
        const from = Object.keys(VARIANTS).find((v) => v !== log.v && VARIANTS[v].p[key].t === rec.set);
        F("carryover", st.k, key, st.start, `${p.label} setpoint ${rec.set} ${p.unit} is not the ${log.v} recipe value ${own.t}${from ? ` (it is ${from}'s value)` : ""}`); continue;
      }
      const j = rec.samples.findIndex((x) => x.v < win.lo - 1e-9 || x.v > win.hi + 1e-9);
      if (j >= 0) {
        const x = rec.samples[j], dir = x.v > win.hi ? 1 : -1;
        const o = onsetMethod === "cusum" && own.sd > 0 && p.how !== "d" ? cusumOnset(rec.samples, own.t, own.sd, j, dir) : j;
        F("window", st.k, key, rec.samples[o].t, `${p.label} ${x.v} ${p.unit} outside ${win.lo} to ${win.hi} at ${fmt(x.t)}${o < j ? `; the shift began ${j - o} sample${j - o > 1 ? "s" : ""} earlier` : ""}`);
      }
      if (mode === "recipe" && V.lab[key]) {
        const [m, sd] = V.lab[key], mean = rec.samples.reduce((s, x) => s + x.v, 0) / rec.samples.length;
        if (Math.abs(mean - m) > 3 * sd) F("baseline", st.k, key, st.start, `${p.label} averages ${mean.toFixed(2)} ${p.unit}; lab baseline ${m} ± ${+(3 * sd).toFixed(3)} (3 sd)`);
      }
    }
    return flags;
  }
  function score(mode, onsetMethod) {
    const rows = LOGS.map((log) => {
      const flags = check(log, mode, onsetMethod), g = log.gold;
      const hit = g ? flags.find((f) => f.type === g.type && f.step === g.step && (!g.param || f.param === g.param)) : null;
      flags.forEach((f) => (f.kind = f === hit ? "hit" : "fa"));
      return { log, flags, hit, late: hit ? hit.onset - g.onset : null };
    });
    const withGold = rows.filter((r) => r.log.gold), hits = withGold.filter((r) => r.hit), timed = hits.filter((r) => r.log.gold.type === "window");
    return { rows, n: withGold.length, caught: hits.length, fa: rows.reduce((s, r) => s + r.flags.filter((f) => f.kind === "fa").length, 0), timed, meanLate: timed.length ? timed.reduce((s, r) => s + Math.abs(r.late), 0) / timed.length : 0 };
  }

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  function fmt(m) { const d = new Date(m * 60000); return `${d.getUTCDate()} Jan ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; }
  const TYPE = { recipe: "wrong recipe loaded", carryover: "setpoint carried over", window: "out of window", missing: "missing step", order: "steps out of order", baseline: "off lab baseline" };
  let mode = "recipe", onsetMethod = "cusum";
  function render() {
    $("mg-tabs").innerHTML = [["recipe", "Check against each run's own recipe"], ["line", "Line-wide limits (one window per parameter)"]].map(([k, t]) => `<button class="${k === mode ? "on" : ""}" data-m="${k}">${t}</button>`).join("");
    $("mg-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { mode = b.dataset.m; render(); }));
    const s = score(mode, onsetMethod);
    $("mg-stats").innerHTML = `<div class="card"><div class="label">Planted deviations caught</div><div class="stat">${s.caught}/${s.n}</div><div class="note">Same run, same step and parameter as the planted one.</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat" style="color:${s.fa ? "var(--warn)" : "var(--good)"}">${s.fa}</div><div class="note">Flags on clean runs or on the wrong step.</div></div>
      <div class="card"><div class="label">Drift dated to its start</div><div class="stat">${s.timed.length ? Math.round(s.meanLate) + " min" : "n/a"}</div><div class="note">${s.timed.length ? `Mean gap between where ${s.timed.length} caught drift${s.timed.length > 1 ? "s" : ""} began and the time reported.` : "No drift caught by this check."}</div></div>`;
    $("mg-runs").innerHTML = `<table><tr><th>Run</th><th>Order / recipe loaded</th><th>Planted deviation</th><th>Reported</th></tr>${s.rows.map((r) => { const L = r.log, g = L.gold;
      return `<tr><td class="small"><b>${L.id}</b>${L.pilot ? ' <span class="pill info">pilot</span>' : ""}<br>${fmt(L.start)}${L.prev && L.prev !== L.v ? `<br><span class="note">changeover from ${L.prev}</span>` : ""}</td><td class="small mono">${L.v}<br>${esc(L.recipe)}</td>
      <td class="small">${g ? `<b>${TYPE[g.type]}</b>, ${esc(STEPS.find((x) => x.k === g.step).name)}${g.param ? " / " + esc(PARAM[g.param].label) : ""}, from ${fmt(g.onset)}<div class="note">${esc(g.what)}</div>` : '<span class="note">none (clean run)</span>'}</td>
      <td class="small">${g && !r.hit ? '<span class="pill bad">missed</span> ' : ""}${r.flags.map((f) => `<div><span class="pill ${f.kind === "hit" ? "good" : "warn"}">${f.kind === "hit" ? "caught" : "false alarm"}</span> ${TYPE[f.type]} at ${fmt(f.onset)}${f.kind === "hit" && r.late ? ` <span class="note">(${r.late > 0 ? r.late + " min after" : -r.late + " min before"} the planted start)</span>` : ""}<div class="note">${esc(f.msg)}</div></div>`).join("") || (g ? "" : '<span class="pill good">no flags</span>')}</td></tr>`; }).join("")}</table>`;
    drawRun(s);
  }
  function drawRun(s) {
    s = s || score(mode, onsetMethod);
    const r = s.rows.find((x) => x.log.id === $("mg-run").value) || s.rows[0], L = r.log;
    const keys = L.steps.flatMap((st) => Object.keys(st.params).filter((k) => PARAM[k].how !== "d"));
    const sel = $("mg-param"); const keep = sel.value; const pref = (L.gold && L.gold.param) || "loading";
    sel.innerHTML = keys.map((k) => `<option value="${k}">${esc(STEPS.find((x) => x.k === PARAM[k].step).name)}: ${esc(PARAM[k].label)}</option>`).join("");
    sel.value = keys.includes(sel.dataset.run === L.id ? keep : pref) ? (sel.dataset.run === L.id ? keep : pref) : keys[0]; sel.dataset.run = L.id;
    const key = sel.value, p = PARAM[key], st = L.steps.find((x) => x.params[key]), rec = st.params[key], own = VARIANTS[L.v].p[key];
    const W = 640, H = 220, l = 54, rgt = 12, top = 12, bot = 34;
    const xs = rec.samples.map((x) => x.t), vs = rec.samples.map((x) => x.v);
    const others = Object.entries(VARIANTS).filter(([v]) => v !== L.v).map(([v, x]) => [v, x.p[key]]);
    const lo = Math.min(...vs, own.lo, ...others.map(([, o]) => o.lo)), hi = Math.max(...vs, own.hi, ...others.map(([, o]) => o.hi)), pad = (hi - lo) * 0.08 || 1;
    const X = (t) => l + (W - l - rgt) * (t - xs[0]) / Math.max(1, xs[xs.length - 1] - xs[0]), Y = (v) => top + (H - top - bot) * (hi + pad - v) / (hi - lo + 2 * pad);
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Parameter trace">`;
    others.forEach(([v, o], i) => (g += `<rect x="${l}" y="${Y(o.hi)}" width="${W - l - rgt}" height="${Math.max(1, Y(o.lo) - Y(o.hi))}" fill="#9aa3b5" opacity="0.12"/><text x="${W - rgt - 4}" y="${Y(o.hi) + 11 + i * 11}" font-size="10" text-anchor="end" fill="#777">${v} window</text>`));
    g += `<rect x="${l}" y="${Y(own.hi)}" width="${W - l - rgt}" height="${Math.max(1, Y(own.lo) - Y(own.hi))}" fill="var(--good)" opacity="0.16"/><line x1="${l}" x2="${W - rgt}" y1="${Y(own.t)}" y2="${Y(own.t)}" stroke="var(--good)" stroke-dasharray="4 3"/><text x="${l + 4}" y="${Y(own.hi) + 11}" font-size="10" fill="#2a6">${L.v} window</text>`;
    [lo, (lo + hi) / 2, hi].forEach((v) => (g += `<text x="${l - 6}" y="${Y(v) + 4}" font-size="10" text-anchor="end" fill="#777">${+v.toFixed(2)}</text>`));
    g += `<polyline fill="none" stroke="var(--accent)" stroke-width="1.6" points="${rec.samples.map((x) => `${X(x.t)},${Y(x.v)}`).join(" ")}"/>` + rec.samples.map((x) => `<circle cx="${X(x.t)}" cy="${Y(x.v)}" r="2.6" fill="${x.v < own.lo || x.v > own.hi ? "var(--bad)" : "var(--accent)"}"><title>${fmt(x.t)}: ${x.v} ${p.unit}</title></circle>`).join("");
    const mark = (t, col, label, yy) => { if (t < xs[0] || t > xs[xs.length - 1]) return ""; return `<line x1="${X(t)}" x2="${X(t)}" y1="${top}" y2="${H - bot}" stroke="${col}" stroke-dasharray="3 3"/><text x="${X(t) + 3}" y="${yy}" font-size="10" fill="${col}">${label}</text>`; };
    if (L.gold && L.gold.param === key) g += mark(L.gold.onset, "#b33", "planted start", top + 10);
    r.flags.filter((f) => f.param === key).forEach((f) => (g += mark(f.onset, "#246", "reported start", top + 22)));
    g += `<text x="${l}" y="${H - 18}" font-size="10" fill="#777">${fmt(xs[0])}</text><text x="${W - rgt}" y="${H - 18}" font-size="10" text-anchor="end" fill="#777">${fmt(xs[xs.length - 1])}</text><text x="${(W + l) / 2}" y="${H - 4}" font-size="11" text-anchor="middle">${esc(p.label)} (${esc(p.unit)}), ${esc(st.name)}, setpoint ${rec.set}</text></svg>`;
    $("mg-chart").innerHTML = g;
    const recipeOrder = STEPS.map((x) => x.name);
    $("mg-seq").innerHTML = `<div class="small"><b>Recipe</b> ${recipeOrder.map(esc).join(" → ")}</div><div class="small" style="margin-top:4px"><b>Logged</b> ${L.steps.map((x, j) => `<span${x.name !== recipeOrder[j] ? ' style="color:var(--bad);font-weight:700"' : ""}>${esc(x.name)}</span>`).join(" → ")}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("mg-run").innerHTML = LOGS.map((L) => `<option value="${L.id}">${L.id} · ${L.v} · ${fmt(L.start)}${L.gold ? "" : " (clean)"}</option>`).join("");
    $("mg-run").value = "R05";
    $("mg-run").oninput = () => drawRun(); $("mg-param").oninput = () => drawRun();
    $("mg-onset").oninput = (e) => { onsetMethod = e.target.value; render(); };
    $("mg-recipes").innerHTML = `<table><tr><th>Step</th><th>Parameter</th>${Object.entries(VARIANTS).map(([v, x]) => `<th>${v}<div class="note">${esc(x.name)}</div></th>`).join("")}<th>Line-wide window</th></tr>${STEPS.flatMap((s) => s.params.map((p, j) => `<tr><td class="small">${j ? "" : esc(s.name)}</td><td class="small">${esc(p.label)} (${esc(p.unit)})</td>${Object.values(VARIANTS).map((x) => { const q = x.p[p.key], lab = x.lab[p.key]; return `<td class="mono small">${q.t} <span class="note">[${q.lo}, ${q.hi}]</span>${lab ? `<div class="note">lab ${lab[0]} ± ${lab[1]}</div>` : ""}</td>`; }).join("")}<td class="mono small">[${LINE[p.key].lo}, ${LINE[p.key].hi}]</td></tr>`)).join("")}</table>`;
    render();
  });
})();
