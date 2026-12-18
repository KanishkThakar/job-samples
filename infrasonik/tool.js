/* Pilot trial result analysis (demo). Synthetic paired runs with the pulsator on and off, for a batch dryer and for
   plate cooling, with problems planted on purpose: a warmer or hotter day, non-standard sampling positions, missing
   meter readings and a batch of a different size. The script checks each run, pairs runs fairly, normalises for
   ambient conditions and reports energy per kilogram, time and uniformity with their spread, listing every exclusion.
   Runs, equipment ratings and every number are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };

  // Process definitions. Physics is a deliberately simple synthetic model, identical for both arms except the pulsator.
  const PROC = {
    dry: {
      name: "Batch drying", runPrefix: "D", seed: 5, massLabel: "Wet batch (kg)", timeUnit: "h", unifUnit: "pp", energyLabel: "kWh per kg water removed",
      pos: ["inlet edge", "centre", "outlet edge", "top", "bottom"], off: [-2.4, 1.4, 2.2, -0.8, -0.4], pulsedSpread: 0.45,
      dt: 5, warm: 30, stdAmb: 10,
      runs: [
        ["ref", 9.5, 500, 40.2], ["pul", 6.0, 505, 39.6], ["ref", 23.0, 495, 40.5, { note: "reference run on a warm day" }], ["pul", 4.5, 498, 40.8],
        ["ref", 10.5, 502, 39.9, { pos: ["centre", "centre", "outlet edge"], note: "samples taken at the centre and outlet edge only" }], ["pul", 8.0, 500, 40.1],
        ["ref", 8.0, 497, 40.4], ["pul", 9.0, 503, 39.8], ["ref", 12.0, 501, 40.0, { late: 35, note: "meter log starts after the warm-up" }],
        ["pul", 5.5, 499, 40.3], ["pul", 7.0, 504, 39.7, { gap: [200, 15], note: "15 min of meter readings missing mid-run" }],
        ["pul", 6.0, 340, 40.2, { note: "smaller batch" }], ["ref", 11.0, 498, 40.6], ["ref", 10.0, 500, 39.9], ["ref", 7.5, 500, 40.0],
      ],
    },
    cool: {
      name: "Plate cooling", runPrefix: "C", seed: 9, massLabel: "Plates per rack (kg)", timeUnit: "min", unifUnit: "°C", energyLabel: "kWh per tonne of steel",
      pos: ["edge A", "edge B", "corner", "centre", "mid A", "mid B"], off: [-18, -15, -28, 30, 14, 17], pulsedSpread: 0.55,
      dt: 0.1, warm: 1, stdAmb: 20,
      runs: [
        ["ref", 17, 150], ["pul", 15, 152], ["pul", 13, 149], ["ref", 34, 150, { note: "reference run on a hot day" }], ["ref", 20, 151], ["pul", 17, 148],
        ["pul", 14, 150, { pos: ["edge A", "edge B", "corner"], note: "only edge and corner thermocouples logged" }], ["ref", 16, 149],
        ["ref", 21, 150, { late: 1.5, note: "meter log starts after fan spin-up" }], ["pul", 16, 105, { note: "lighter rack" }],
        ["ref", 18, 152, { gap: [6, 0.1], note: "one meter reading missing" }], ["pul", 19, 151], ["pul", 14.5, 150],
      ],
    },
  };

  // Simulate one run: what the operator records (end time from the logged samples, samples, weights, power log).
  function simulate(P, spec, i, r) {
    const [m0, amb, mass] = spec, x0 = typeof spec[3] === "number" ? spec[3] : null, ex = spec.find((v, j) => j > 2 && typeof v === "object") || {}, pulsed = m0 === "pul", id = P.runPrefix + String(i + 1).padStart(2, "0");
    const logged = ex.pos || P.pos, scale = pulsed ? P.pulsedSpread : 1;
    const offOf = (p) => P.off[P.pos.indexOf(p)] * scale, meanOff = mean(logged.map(offOf));
    let t, samples, power, extra = {};
    if (P === PROC.dry) {
      const k = 0.22 * Math.sqrt(500 / mass) * (1 + 0.004 * (amb - 10)) * (pulsed ? 1.22 : 1) * (1 + 0.02 * gauss(r));
      const X0 = x0 / 100, Xs = (12 - meanOff) / 100, Me = 0.05, M0 = X0 / (1 - X0), Ms = Xs / (1 - Xs);
      t = Math.round((-Math.log((Ms - Me) / (M0 - Me)) / k) * 60 / P.dt) * P.dt; // minutes, logged to the meter interval
      samples = logged.map((p) => ({ p, v: +(Xs * 100 + offOf(p) + 0.3 * gauss(r)).toFixed(1) }));
      const dryMass = mass * (1 - X0), mEnd = dryMass / (1 - Xs);
      extra = { x0, mEnd: Math.round(mEnd * 2) / 2, water: mass - Math.round(mEnd * 2) / 2, fixedKw: 4 + (pulsed ? 3 : 0) };
      power = (u) => (1.1 * (45 - amb) * (u < P.warm ? 1.5 : 1) + 4 + (pulsed ? 3 : 0)) * (1 + 0.01 * gauss(r));
    } else {
      const tau = 6.5 * Math.pow(mass / 150, 0.7) / (pulsed ? 1.3 : 1) * (1 + 0.02 * gauss(r)), Ts = 200 - meanOff;
      t = +(Math.round(tau * Math.log((850 - amb) / (Ts - amb)) / P.dt) * P.dt).toFixed(2);
      samples = logged.map((p) => ({ p, v: Math.round(Ts + offOf(p) + 2 * gauss(r)) }));
      power = (u) => (22 * (u < P.warm ? 1.4 : 1) + (pulsed ? 3 : 0)) * (1 + 0.01 * gauss(r));
    }
    const meter = [];
    for (let u = 0; u < t - 1e-9; u += P.dt) {
      const kw = +power(u).toFixed(2);
      if (ex.late && u < ex.late) continue;
      if (ex.gap && u >= ex.gap[0] && u < ex.gap[0] + ex.gap[1]) continue;
      meter.push([+u.toFixed(2), kw]);
    }
    return { id, pulsed, amb, mass, t, samples, meter, planted: ex.note || "", ...extra };
  }
  const RUNS = {}; for (const key of Object.keys(PROC)) { const P = PROC[key], r = rng(P.seed); RUNS[key] = P.runs.map((s, i) => simulate(P, s, i, r)); }

  // Energy from the 5 min (or 30 s) power log. Missing warm-up: not usable. Short gaps elsewhere: filled linearly.
  function energy(P, run) {
    const n = Math.round(run.t / P.dt), byU = new Map(run.meter.map(([u, kw]) => [Math.round(u / P.dt), kw]));
    const naive = run.meter.reduce((s, [, kw]) => s + kw * P.dt / 60, 0);
    const missing = []; for (let s = 0; s < n; s++) if (!byU.has(s)) missing.push(s);
    const missMin = +(missing.length * P.dt).toFixed(2), span = missMin < 1 ? `${Math.round(missMin * 60)} s` : `${missMin} min`;
    if (missing.some((s) => s * P.dt < P.warm)) return { naive, ok: false, why: `meter readings missing in the first ${P.warm} ${P.warm === 1 ? "minute" : "minutes"} (warm-up); ${span} not logged` };
    if (missMin > 0.05 * run.t) return { naive, ok: false, why: `${span} of meter readings missing, more than 5% of the run` };
    let e = 0; for (let s = 0; s < n; s++) {
      if (byU.has(s)) { e += byU.get(s) * P.dt / 60; continue; }
      let a = s - 1, b = s + 1; while (a >= 0 && !byU.has(a)) a--; while (b < n && !byU.has(b)) b++;
      const va = byU.get(a), vb = b < n ? byU.get(b) : va; e += (va + (vb - va) * (s - a) / (b - a)) * P.dt / 60;
    }
    return { naive, ok: true, kwh: e, filled: missMin, why: missMin ? `${span} of readings filled by linear interpolation` : "" };
  }

  // Per-run metrics, raw and normalised to the standard ambient.
  function metrics(P, run, norm) {
    const E = energy(P, run), v = run.samples.map((s) => s.v);
    const out = { unif: sd(v), E };
    if (P === PROC.dry) {
      out.time = run.t / 60; out.naiveE = E.naive / run.water;
      if (E.ok) { const fixed = run.fixedKw * run.t / 60, heat = E.kwh - fixed; out.energy = (norm ? fixed + heat * (45 - P.stdAmb) / (45 - run.amb) : E.kwh) / run.water; }
    } else {
      const lnr = (a) => Math.log((850 - a) / (200 - a)), tn = norm ? run.t * lnr(P.stdAmb) / lnr(run.amb) : run.t;
      out.time = tn; out.naiveE = 1000 * E.naive / run.mass;
      if (E.ok) out.energy = 1000 * E.kwh * (tn / run.t) / run.mass;
    }
    out.naiveTime = P === PROC.dry ? run.t / 60 : run.t;
    return out;
  }

  function analyse(key, o) {
    const P = PROC[key], runs = RUNS[key], excluded = [], notes = [];
    const M = new Map(runs.map((r) => [r.id, metrics(P, r, o.norm)]));
    // 1. Run-level check: the end point and uniformity need every protocol position, once each.
    const usable = runs.filter((r) => {
      const ps = r.samples.map((s) => s.p), ok = P.pos.every((p) => ps.includes(p)) && ps.length === P.pos.length;
      if (!ok) excluded.push({ id: r.id, scope: "all metrics", why: `sampling positions ${[...new Set(ps)].join(", ")} instead of all ${P.pos.length} protocol positions; end point and spread not comparable`, planted: r.planted });
      return ok;
    });
    // 2. Fair pairing on ambient and batch size: an exact search for the most pairs within both limits, then the
    //    smallest total mismatch (each run used once).
    const pul = usable.filter((r) => r.pulsed), ref = usable.filter((r) => !r.pulsed);
    const dm = (a, b) => Math.abs(a.mass - b.mass) / b.mass;
    const fair = (a, b) => Math.abs(a.amb - b.amb) <= o.tolT && dm(a, b) <= o.tolM / 100, cost = (a, b) => Math.abs(a.amb - b.amb) / o.tolT + dm(a, b) / (o.tolM / 100);
    const memo = new Map();
    const go = (i, mask) => {
      if (i === pul.length) return { n: 0, c: 0, pick: [] };
      const key = i * 4096 + mask; if (memo.has(key)) return memo.get(key);
      let best = go(i + 1, mask);
      ref.forEach((b, j) => { if (mask & (1 << j) || !fair(pul[i], b)) return; const r = go(i + 1, mask | (1 << j)), n = r.n + 1, c = r.c + cost(pul[i], b); if (n > best.n || (n === best.n && c < best.c)) best = { n, c, pick: [{ a: pul[i], b }, ...r.pick] }; });
      memo.set(key, best); return best;
    };
    const pairs = go(0, 0).pick, used = new Set(pairs.flatMap((q) => [q.a.id, q.b.id]));
    for (const r of usable) if (!used.has(r.id)) {
      const others = r.pulsed ? ref : pul; let why;
      const massOk = others.filter((x) => (r.pulsed ? dm(r, x) : dm(x, r)) <= o.tolM / 100), bothOk = massOk.filter((x) => Math.abs(x.amb - r.amb) <= o.tolT);
      if (!massOk.length) { const near = others.reduce((a, x) => (Math.abs(x.mass - r.mass) < Math.abs(a.mass - r.mass) ? x : a)); why = `batch size ${r.mass} kg: nearest ${r.pulsed ? "reference" : "pulsator"} run ${near.id} is ${(100 * (r.pulsed ? dm(r, near) : dm(near, r))).toFixed(0)}% different (limit ${o.tolM}%)`; }
      else if (!bothOk.length) { const near = massOk.reduce((a, x) => (Math.abs(x.amb - r.amb) < Math.abs(a.amb - r.amb) ? x : a)); why = `ambient ${r.amb} °C: nearest ${r.pulsed ? "reference" : "pulsator"} run ${near.id} is ${Math.abs(near.amb - r.amb).toFixed(1)} °C away (limit ${o.tolT} °C)`; }
      else why = `fair partners (${bothOk.map((x) => x.id).join(", ")}) are all needed for other pairs`;
      excluded.push({ id: r.id, scope: "all metrics", why, planted: r.planted });
    }
    // 3. Metric-level checks inside pairs: energy needs a usable meter log on both runs.
    const rows = pairs.map(({ a, b }) => {
      const ma = M.get(a.id), mb = M.get(b.id), ch = {};
      for (const [k, x, y] of [["energy", ma.energy, mb.energy], ["time", ma.time, mb.time], ["unif", ma.unif, mb.unif]]) ch[k] = x === undefined || y === undefined ? null : x / y - 1;
      for (const r of [a, b]) { const E = M.get(r.id).E; if (!E.ok) excluded.push({ id: r.id, scope: `energy (pair ${a.id}/${b.id})`, why: E.why, planted: r.planted }); else if (E.filled) notes.push({ id: r.id, why: E.why, planted: r.planted }); }
      return { a, b, ma, mb, ch, dT: a.amb - b.amb, dM: a.mass / b.mass - 1 };
    });
    const summary = {};
    for (const k of ["energy", "time", "unif"]) { const xs = rows.map((r) => r.ch[k]).filter((x) => x !== null); summary[k] = xs.length ? { n: xs.length, mean: mean(xs), sd: xs.length > 1 ? sd(xs) : 0, min: Math.min(...xs), max: Math.max(...xs), xs } : null; }
    // Naive comparison: every run, recorded values, power log summed as it is.
    const nv = (k, pulsed) => mean(runs.filter((r) => r.pulsed === pulsed).map((r) => { const m = M.get(r.id); return k === "energy" ? m.naiveE : k === "time" ? m.naiveTime : m.unif; }));
    const naive = {}; for (const k of ["energy", "time", "unif"]) naive[k] = nv(k, true) / nv(k, false) - 1;
    return { P, runs, M, pairs: rows, excluded, notes, summary, naive, truth: TRUTH[key] };
  }

  // Planted effect: the same model at standard conditions with no noise and full sampling.
  const TRUTH = (() => {
    const out = {};
    for (const key of Object.keys(PROC)) {
      const P = PROC[key], zero = () => 0.25, res = {}; // r = 0.25 makes gauss() exactly 0
      const mk = (mode) => { const base = key === "dry" ? [mode, P.stdAmb, 500, 40] : [mode, P.stdAmb, 150]; const r0 = simulate(P, base, 0, zero); const t = r0; const E = t.meter.reduce((s, [, kw]) => s + kw * P.dt / 60, 0); return { t: t.t, unif: sd(t.samples.map((s) => s.v)), e: key === "dry" ? E / t.water : E / t.mass }; };
      const a = mk("pul"), b = mk("ref");
      res.energy = a.e / b.e - 1; res.time = a.t / b.t - 1; res.unif = a.unif / b.unif - 1; out[key] = res;
    }
    return out;
  })();

  const pct = (x) => (x === null || x === undefined || !isFinite(x) ? "n/a" : (x >= 0 ? "+" : "") + (100 * x).toFixed(1) + "%");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LABEL = { energy: "Energy per kg", time: "Time to end point", unif: "Spread across positions" };

  function dotPlot(A) {
    const W = 640, rowH = 54, L = 170, R = 16, T = 18, keys = ["energy", "time", "unif"], Ht = T + keys.length * rowH + 26;
    const vals = keys.flatMap((k) => [...(A.summary[k] ? A.summary[k].xs : []), A.naive[k], A.truth[k]]).filter(isFinite);
    const lo = Math.min(-0.1, ...vals) - 0.05, hi = Math.max(0.05, ...vals) + 0.05, x = (v) => L + (v - lo) / (hi - lo) * (W - L - R);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Change with pulsator on, per pair">`;
    for (let g = Math.ceil(lo * 10) / 10; g <= hi; g += 0.1) s += `<line x1="${x(g)}" x2="${x(g)}" y1="${T - 6}" y2="${Ht - 24}" stroke="${Math.abs(g) < 1e-9 ? "#b9b7ae" : "#ecebe5"}"/><text x="${x(g)}" y="${Ht - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${(100 * g).toFixed(0)}%</text>`;
    keys.forEach((k, i) => {
      const y = T + i * rowH + rowH / 2, S = A.summary[k];
      s += `<text x="${L - 10}" y="${y + 4}" font-size="12" text-anchor="end" fill="#17181c">${LABEL[k]}</text>`;
      s += `<line x1="${x(A.truth[k])}" x2="${x(A.truth[k])}" y1="${y - 18}" y2="${y + 18}" stroke="#1f7a4d" stroke-width="2" stroke-dasharray="4 3"/>`;
      if (S) { s += `<line x1="${x(S.min)}" x2="${x(S.max)}" y1="${y}" y2="${y}" stroke="#9fb3f5" stroke-width="2"/>`; S.xs.forEach((v) => (s += `<circle cx="${x(v).toFixed(1)}" cy="${y}" r="4.5" fill="#2f5bea" fill-opacity=".75"/>`)); s += `<line x1="${x(S.mean)}" x2="${x(S.mean)}" y1="${y - 12}" y2="${y + 12}" stroke="#17181c" stroke-width="3"/>`; }
      s += `<circle cx="${x(A.naive[k]).toFixed(1)}" cy="${y}" r="6" fill="none" stroke="#b3261e" stroke-width="2"/>`;
    });
    return s + "</svg>" + `<div class="row small" style="gap:14px"><span><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#2f5bea;vertical-align:middle"></span> one fair pair</span><span><span style="display:inline-block;width:3px;height:12px;background:#17181c;vertical-align:middle"></span> mean of pairs</span><span><span style="display:inline-block;width:9px;height:9px;border-radius:50%;border:2px solid #b3261e;vertical-align:middle"></span> naive: all runs, as recorded</span><span><span style="display:inline-block;width:12px;height:2px;background:#1f7a4d;vertical-align:middle"></span> planted effect</span></div>`;
  }

  const $ = (id) => document.getElementById(id);
  let cur = "dry";
  function render() {
    const o = { tolT: +$("ifs-tolT").value, tolM: +$("ifs-tolM").value, norm: $("ifs-norm").checked };
    $("ifs-tolT-v").textContent = o.tolT; $("ifs-tolM-v").textContent = o.tolM;
    document.querySelectorAll("#ifs-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.p === cur));
    const A = analyse(cur, o), P = A.P, f = (v, d) => (v === undefined || v === null ? "n/a" : v.toFixed(d));
    const eD = cur === "dry" ? 2 : 1, tD = cur === "dry" ? 2 : 1;
    $("ifs-stats").innerHTML = ["energy", "time", "unif"].map((k) => {
      const S = A.summary[k], unit = k === "energy" ? P.energyLabel : k === "time" ? (cur === "dry" ? "drying time" : "cooling time") + (o.norm && cur === "cool" ? `, at ${P.stdAmb} °C air` : "") : `SD of final ${cur === "dry" ? "moisture" : "temperature"} (${P.unifUnit})`;
      return `<div class="card"><div class="label">${LABEL[k]}, pulsator on vs off</div><div class="stat">${S ? pct(S.mean) : "n/a"} <small>${S ? `${S.n} pair${S.n > 1 ? "s" : ""}, range ${pct(S.min)} to ${pct(S.max)}` : "no usable pairs"}</small></div><div class="note">${unit}. Naive ${pct(A.naive[k])}; planted ${pct(A.truth[k])}.</div></div>`;
    }).join("");
    $("ifs-plot").innerHTML = `<div class="label">Change with the pulsator on, per fair pair (${P.name.toLowerCase()}, synthetic)</div>` + dotPlot(A);
    $("ifs-pairs").innerHTML = `<table><tr><th>Pair</th><th>Ambient diff.</th><th>Batch diff.</th><th>${P.energyLabel}</th><th>Time (${cur === "dry" ? "h" : "min"})</th><th>Spread (${P.unifUnit})</th></tr>` + A.pairs.map((r) => {
      const cell = (k, d) => `${f(r.ma[k], d)} vs ${f(r.mb[k], d)} ${r.ch[k] === null ? '<span class="pill warn">excluded</span>' : `<span class="pill ${r.ch[k] < 0 ? "good" : "bad"}">${pct(r.ch[k])}</span>`}`;
      return `<tr><td class="mono">${r.a.id} on / ${r.b.id} off</td><td class="mono">${r.dT >= 0 ? "+" : ""}${r.dT.toFixed(1)} °C</td><td class="mono">${pct(r.dM)}</td><td class="mono">${cell("energy", eD)}</td><td class="mono">${cell("time", tD)}</td><td class="mono">${cell("unif", 1)}</td></tr>`;
    }).join("") + `</table>`;
    const ex = A.excluded.map((e) => `<div class="case fail"><b class="mono">${e.id}</b> <span class="pill bad">excluded: ${esc(e.scope)}</span><div>${esc(e.why)}</div>${e.planted ? `<div class="meta">Planted: ${esc(e.planted)}</div>` : ""}</div>`).join("");
    const nt = A.notes.map((e) => `<div class="case"><b class="mono">${e.id}</b> <span class="pill warn">kept, repaired</span><div>${esc(e.why)}</div>${e.planted ? `<div class="meta">Planted: ${esc(e.planted)}</div>` : ""}</div>`).join("");
    const caught = new Set([...A.excluded, ...A.notes].map((e) => e.id)), missed = A.runs.filter((r) => r.planted && !caught.has(r.id));
    $("ifs-excl").innerHTML = `<div class="label">Every run excluded or repaired, and why (${A.excluded.length + A.notes.length})</div>${ex}${nt}` + (missed.length ? `<div class="callout warn">Planted problems that passed: ${missed.map((r) => `${r.id} (${esc(r.planted)})`).join("; ")}.</div>` : "");
    $("ifs-log").innerHTML = `<table><tr><th>Run</th><th>Pulsator</th><th>Ambient (°C)</th><th>${P.massLabel}</th>${cur === "dry" ? "<th>Start moisture (%)</th>" : ""}<th>Recorded time</th><th>Samples logged</th><th>Meter readings</th></tr>` + A.runs.map((r) => `<tr><td class="mono">${r.id}</td><td>${r.pulsed ? '<span class="pill info">on</span>' : "off"}</td><td class="mono">${r.amb}</td><td class="mono">${r.mass}</td>${cur === "dry" ? `<td class="mono">${r.x0}</td>` : ""}<td class="mono">${cur === "dry" ? `${Math.floor(r.t / 60)} h ${String(Math.round(r.t % 60)).padStart(2, "0")} min` : `${r.t} min`}</td><td class="small">${r.samples.map((s) => `${s.p} ${s.v}`).join(", ")}</td><td class="mono">${r.meter.length}, first at ${r.meter[0][0]} min</td></tr>`).join("") + `</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("#ifs-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.p; render(); }));
    ["ifs-tolT", "ifs-tolM", "ifs-norm"].forEach((id) => { $(id).oninput = render; $(id).onchange = render; });
    render();
  });
})();
