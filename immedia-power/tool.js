/* Site load sizing backtest (demo). Fifteen months of synthetic 15-minute load for three sites, with meter gaps,
   zero-filled outages, a one-off spike, a step change when new load is added and seasonal swings planted on purpose.
   A cleaner and a step-aware sizing rule see only the first eleven months; the last four (the first summer after
   install) check the result on unserved energy, hours at full output and fuel, against a peak-plus-margin rule.
   Sites, loads, grid limits, unit size and the fuel curve are invented placeholders. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  const MONTHS = [["Jun", 30], ["Jul", 31], ["Aug", 31], ["Sep", 30], ["Oct", 31], ["Nov", 30], ["Dec", 31], ["Jan", 31], ["Feb", 28], ["Mar", 31], ["Apr", 30], ["May", 31], ["Jun", 30], ["Jul", 31], ["Aug", 31]];
  const MSTART = []; let acc = 0; MONTHS.forEach(([, n]) => { MSTART.push(acc); acc += n; });
  const DAYS = acc, PER = 96, TRAIN_M = 11, TRAIN_D = MSTART[TRAIN_M];
  const mlabel = (i) => `${MONTHS[i][0]} yr ${i < 7 ? 1 : 2}`;
  const dayMonth = (d) => { let k = 0; while (k + 1 < MSTART.length && MSTART[k + 1] <= d) k++; return k; };
  const fmtDay = (d) => { const k = dayMonth(d); return `${d - MSTART[k] + 1} ${mlabel(k)}`; };

  // Synthetic outdoor temperature (°C): seasonal cycle peaking in mid-July, day-to-day weather, daily swing.
  function weather(seed) {
    const r = rng(seed), daily = []; let e = 0;
    for (let d = 0; d < DAYS; d++) { e = 0.7 * e + 1.1 * gauss(r); daily.push(15 + 12 * Math.cos(2 * Math.PI * (d - 45) / 365) + e); }
    return (d, h) => daily[d] + 5 * Math.sin(2 * Math.PI * (h - 9) / 24);
  }

  // Three synthetic sites. true(): the real load; problems are applied to the meter copy of the training months only.
  const SITES = {
    dc: { name: "Data center, grid-connected", grid: 2500, island: false, seed: 11,
      what: "IT load is flat; cooling rises with temperature and steeply above 27 °C. New racks go live on 1 Apr yr 2, a mild month just before the cutoff.",
      load(d, h, T, r) { const step = d >= MSTART[10] ? 1000 : 0, t = T(d, h); return 1850 + step + 25 * Math.max(0, t - 18) + 60 * Math.max(0, t - 27) + 18 * gauss(r); },
      plant: [{ kind: "gap", day: 40, len: 2 * PER }, { kind: "gap", day: 201, len: 30 }, { kind: "zero", day: 150, len: 34 }, { kind: "zero", day: 280, len: 3 * PER }] },
    ev: { name: "EV fleet charging hub, grid-connected", grid: 1100, island: false, seed: 23,
      what: "Vehicles return in the evening and charge overnight; cold weather adds energy per vehicle. The fleet grows slowly, and 30 vehicles with new chargers join on 1 Apr yr 2.",
      load(d, h, T, r) {
        const veh = 80 + 1.4 * d / 30.4 + (d >= MSTART[10] ? 30 : 0), cold = Math.max(0, 12 - T(d, 14)) / 12;
        const hh = ((h - 20.5 + 36) % 24) - 12, shape = Math.exp(-0.5 * (hh / 2.6) ** 2);
        return 45 + veh * 10.5 * (1 + 0.25 * cold) * shape * (0.93 + 0.07 * r()) + 25 * Math.max(0, gauss(r));
      },
      plant: [{ kind: "zero", day: 304, len: 13 * PER }, { kind: "gap", day: 95, len: PER }, { kind: "gap", day: 230, len: 20 }] },
    ind: { name: "Industrial plant, no grid (selected loads)", grid: 0, island: true, seed: 37,
      what: "Two shifts on weekdays, a light weekend load, process cooling in summer. One 15-minute reading in Sep yr 1 is a one-off load bank test at 2,600 kW.",
      load(d, h, T, r) {
        const wk = (d + 2) % 7 < 5, on = wk && h >= 6 && h < 22;
        return (on ? 820 : 240) + (on ? 9 : 3) * Math.max(0, T(d, h) - 18) + (on ? 25 : 8) * gauss(r);
      },
      plant: [{ kind: "spike", day: 100, at: 58, kw: 2600 }, { kind: "gap", day: 60, len: 3 * PER }, { kind: "zero", day: 170, len: 20 }, { kind: "gap", day: 320, len: 12 }] },
  };

  function build(key) {
    const S = SITES[key], r = rng(S.seed), T = weather(S.seed + 1), n = DAYS * PER;
    const truth = new Float64Array(n);
    for (let i = 0; i < n; i++) { const d = Math.floor(i / PER), h = (i % PER) / 4; truth[i] = Math.max(0, S.load(d, h, T, r)); }
    const meter = Array.from(truth.subarray(0, TRAIN_D * PER), (v) => Math.round(v));
    for (const p of S.plant) {
      const s = p.day * PER + (p.at || 40);
      if (p.kind === "spike") meter[s] = p.kw;
      else for (let i = s; i < s + p.len; i++) meter[i] = p.kind === "gap" ? null : 0;
    }
    return { S, truth, meter };
  }

  // Cleaner: masks blanks, runs of exact zeros, and isolated one-interval spikes; logs what it found.
  function clean(meter, maskZeros = true) {
    const x = meter.slice(), log = { gaps: 0, zeros: 0, zeroRuns: 0, spikes: [] };
    for (let i = 0; i < x.length; i++) if (x[i] === null) { log.gaps++; x[i] = NaN; }
    for (let i = 0; maskZeros && i < x.length;) { if (x[i] === 0) { let j = i; while (j < x.length && x[j] === 0) j++; if (j - i >= 4) { for (let k = i; k < j; k++) x[k] = NaN; log.zeros += j - i; log.zeroRuns++; } i = j; } else i++; }
    for (let i = 1; i < x.length - 1; i++) {
      const a = x[i - 1], b = x[i + 1];
      if (isFinite(x[i]) && isFinite(a) && isFinite(b) && x[i] > 1.35 * Math.max(a, b) && x[i] - Math.max(a, b) > 150) { log.spikes.push({ i, kw: x[i] }); x[i] = NaN; }
    }
    return { x, log };
  }
  const median = (a) => { const b = a.filter(isFinite).sort((p, q) => p - q); return b.length >= 5 ? b[Math.floor(b.length / 2)] : NaN; };
  const dailyMean = (x, days) => Array.from({ length: days }, (_, d) => { let s = 0, c = 0; for (let i = d * PER; i < (d + 1) * PER; i++) if (isFinite(x[i])) { s += x[i]; c++; } return c >= 80 ? s / c : NaN; });

  // Step detector: largest jump between the 14-day medians of daily mean load either side of a day (days with
  // under 80 metered intervals are skipped; each side needs 5 days). The medians stay
  // flat for a few days around a real step, so the date is refined with 7-day means.
  function findStep(x) {
    const dm = dailyMean(x, TRAIN_D), J = [];
    for (let d = 14; d <= TRAIN_D - 14; d++) {
      const before = median(dm.slice(d - 14, d)), after = median(dm.slice(d, d + 14));
      J.push(isFinite(before) && isFinite(after) ? { day: d, kw: after - before, rel: (after - before) / Math.max(before, 1) } : null);
    }
    let best = { day: -1, kw: 0, rel: 0 }; J.forEach((j) => { if (j && Math.abs(j.kw) > Math.abs(best.kw)) best = j; });
    if (Math.abs(best.rel) < 0.1) return { day: -1, kw: 0, rel: best.rel };
    // Date it with 7-day means either side (at least 3 metered days each); keep the median-based size.
    const mean = (a) => { const v = a.filter(isFinite); return v.length >= 3 ? v.reduce((p, q) => p + q, 0) / v.length : NaN; };
    let at = best.day, top = 0;
    for (let d = Math.max(7, best.day - 14); d <= Math.min(TRAIN_D - 7, best.day + 14); d++) {
      const k = mean(dm.slice(d, d + 7)) - mean(dm.slice(d - 7, d));
      if (isFinite(k) && Math.sign(k) === Math.sign(best.kw) && Math.abs(k) > top) { top = Math.abs(k); at = d; }
    }
    return top >= 0.9 * Math.abs(best.kw) ? { ...best, day: at } : best;
  }

  // Step-aware sizing: rebase history to the current load level, add the trend to the end of the next season, add margin.
  function sizeCleaned(meter, grid, unit, margin, maskZeros = true) {
    const { x, log } = clean(meter, maskZeros), step = findStep(x);
    const reb = x.map((v, i) => (step.day >= 0 && i < step.day * PER ? v + step.kw : v));
    const mm = MONTHS.slice(0, TRAIN_M).map((_, k) => { const a = reb.slice(MSTART[k] * PER, MSTART[k + 1] * PER).filter(isFinite); return a.reduce((p, q) => p + q, 0) / a.length; });
    const xs = mm.map((_, k) => k), xbar = (TRAIN_M - 1) / 2, ybar = mm.reduce((p, q) => p + q, 0) / TRAIN_M;
    const slope = xs.reduce((s, k) => s + (k - xbar) * (mm[k] - ybar), 0) / xs.reduce((s, k) => s + (k - xbar) ** 2, 0);
    const growth = Math.max(0, slope) * (MONTHS.length - TRAIN_M);
    let peak = 0; reb.forEach((v) => { if (isFinite(v) && v > peak) peak = v; });
    const target = (peak + growth) * (1 + margin / 100);
    return { units: Math.max(0, Math.ceil((target - grid) / unit)), target, peak, growth, slope, step, log };
  }
  function sizeNaive(meter, grid, unit, margin) {
    let peak = 0; meter.forEach((v) => { if (v !== null && v > peak) peak = v; });
    const target = peak * (1 + margin / 100);
    return { units: Math.max(0, Math.ceil((target - grid) / unit)), target, peak };
  }

  // Backtest on the true load of the held-out months. Units add only the shortfall above the grid limit.
  // Synthetic fuel curve per running unit: (0.55 + 2.05 × loading) kWh of fuel per kWh of rated output-hour.
  function backtest(truth, grid, units, unit) {
    const cap = units * unit; let need = 0, unserved = 0, fullH = 0, fuel = 0, gen = 0, shortI = 0, maxShort = 0;
    for (let i = TRAIN_D * PER; i < DAYS * PER; i++) {
      const gap = Math.max(0, truth[i] - grid), del = Math.min(gap, cap); need += gap / 4; gen += del / 4;
      if (gap > cap + 1e-9) { unserved += (gap - cap) / 4; shortI++; maxShort = Math.max(maxShort, gap - cap); }
      if (cap > 0 && gap >= cap) fullH += 0.25;
      if (del > 0) { const k = Math.ceil(del / unit - 1e-9), f = del / (k * unit); fuel += k * unit * 0.25 * (0.55 + 2.05 * f); }
    }
    return { cap, need: need / 1000, unserved: unserved / 1000, fullH, gen: gen / 1000, fuelMMBtu: fuel * 3412 / 1e6, shortH: shortI / 4, maxShort };
  }

  function chart(B, nv, cl, grid, unit) {
    const W = 720, H = 250, L = 52, R = 10, T = 12, Bm = 28;
    const dmaxT = Array.from({ length: DAYS }, (_, d) => { let m = 0; for (let i = d * PER; i < (d + 1) * PER; i++) m = Math.max(m, B.truth[i]); return m; });
    const dmaxM = Array.from({ length: TRAIN_D }, (_, d) => { let m = -1; for (let i = d * PER; i < (d + 1) * PER; i++) if (B.meter[i] !== null) m = Math.max(m, B.meter[i]); return m; });
    const lines = [grid + nv.units * unit, grid + cl.units * unit, grid].filter((v) => v > 0);
    const hi = Math.max(...dmaxT, ...dmaxM, ...lines) * 1.05;
    const x = (d) => L + (d / DAYS) * (W - L - R), y = (v) => T + (1 - v / hi) * (H - T - Bm);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Daily peak load and installed capacity">`;
    for (let k = 0; k <= 4; k++) { const v = hi * k / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${Math.round(v)}</text>`; }
    MONTHS.forEach((mo, k) => { if (k % 2 === 0) s += `<text x="${x(MSTART[k] + 15)}" y="${H - 8}" font-size="10.5" text-anchor="middle" fill="#5d6170">${mo[0]}</text>`; });
    s += `<rect x="${x(TRAIN_D)}" y="${T}" width="${x(DAYS) - x(TRAIN_D)}" height="${H - T - Bm}" fill="#e8eefe" opacity=".55"/><text x="${x(TRAIN_D) + 6}" y="${T + 13}" font-size="11" fill="#2f5bea">held out: first summer</text>`;
    s += `<path d="${dmaxM.map((v, d) => (v < 0 ? "" : `${d && dmaxM[d - 1] >= 0 ? "L" : "M"}${x(d).toFixed(1)},${y(v).toFixed(1)}`)).join("")}" fill="none" stroke="#c08a2c" stroke-width="1.2"/>`;
    s += `<path d="${dmaxT.map((v, d) => `${d ? "L" : "M"}${x(d).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="#17181c" stroke-width="1.1" opacity=".75"/>`;
    const hl = (v, c, dash, lab) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${c}" stroke-width="2" ${dash ? 'stroke-dasharray="6 4"' : ""}/><text x="${W - R - 4}" y="${y(v) - 4}" font-size="11" text-anchor="end" fill="${c}">${lab}</text>`;
    if (grid > 0) s += hl(grid, "#8b93a7", true, `grid limit ${grid} kW`);
    s += hl(grid + nv.units * unit, "#b3261e", false, `peak + margin: ${grid ? "grid + " : ""}${nv.units} units`);
    s += hl(grid + cl.units * unit, "#1f7a4d", false, `cleaned, step-aware: ${grid ? "grid + " : ""}${cl.units} units`);
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#c08a2c;vertical-align:middle"></span> daily peak as metered (training months)</span><span><span style="display:inline-block;width:12px;height:3px;background:#17181c;vertical-align:middle"></span> daily peak, true load</span></div>`;
  }

  const cache = {};
  function run() {
    const $ = (id) => document.getElementById(id);
    const key = $("imq-site").value, unit = +$("imq-unit").value, mN = +$("imq-mn").value, mC = +$("imq-mc").value;
    $("imq-unit-v").textContent = unit; $("imq-mn-v").textContent = mN; $("imq-mc-v").textContent = mC;
    const B = cache[key] || (cache[key] = build(key)), S = B.S;
    const nv = sizeNaive(B.meter, S.grid, unit, mN), cl = sizeCleaned(B.meter, S.grid, unit, mC), um = sizeCleaned(B.meter, S.grid, unit, mC, false);
    const bn = backtest(B.truth, S.grid, nv.units, unit), bc = backtest(B.truth, S.grid, cl.units, unit);
    const lg = cl.log, f1 = (v) => v.toFixed(1), f0 = (v) => Math.round(v).toLocaleString("en-US");
    const cell = (a, b, lowerBetter, f) => `<td class="mono">${f(a)}</td><td class="mono" style="${b < a - 1e-9 === lowerBetter && Math.abs(a - b) > 1e-9 ? "background:var(--good-soft)" : Math.abs(a - b) > 1e-9 ? "background:var(--bad-soft)" : ""}">${f(b)}</td>`;
    $("imq-site-note").textContent = S.what + (S.island ? " No grid: the units carry the whole selected load." : ` Grid limit ${S.grid.toLocaleString("en-US")} kW; units add only what the site is short of.`);
    $("imq-out").innerHTML = `
      <div class="card" style="margin-top:14px"><div class="label">Daily peak load and installed capacity, 15 months (kW)</div>${chart(B, nv, cl, S.grid, unit)}</div>
      <div class="grid2" style="margin-top:14px">
        <div class="card"><div class="label">What the cleaner found in ${mlabel(0)} to ${mlabel(TRAIN_M - 1)}</div>
          <div class="small">Meter gaps (blank): <b>${lg.gaps}</b> intervals<br>Zero-filled outages: <b>${lg.zeros}</b> intervals in ${lg.zeroRuns} runs, masked<br>Isolated spikes removed: <b>${lg.spikes.length}</b>${lg.spikes.map((s) => ` (${f0(s.kw)} kW on ${fmtDay(Math.floor(s.i / PER))})`).join("")}<br>
          Step change: ${cl.step.day >= 0 ? `<b>${cl.step.kw > 0 ? "+" : ""}${f0(cl.step.kw)} kW</b> from ${fmtDay(cl.step.day)}; earlier months rebased to the new level` : "none above 10%"}<br>
          Trend in monthly mean after rebasing: ${f1(cl.slope)} kW a month, so <b>${f0(cl.growth)} kW</b> added for growth to the end of summer</div>
          ${um.units !== cl.units || um.step.day !== cl.step.day ? `<div class="callout warn small" style="margin-top:8px">Without masking the zero-filled intervals, the same detector reports a ${um.step.day >= 0 ? `${f0(um.step.kw)} kW step on ${fmtDay(um.step.day)}` : "no step"} and the rule would install <b>${um.units}</b> units instead of ${cl.units}.</div>` : lg.zeros ? `<div class="note small" style="margin-top:6px">Here the zero-filled runs are too short to move the step detector; left in, they would still count ${lg.zeros} intervals of real load as zero.</div>` : ""}</div>
        <div class="card"><div class="label">Sizing, using only ${mlabel(0)} to ${mlabel(TRAIN_M - 1)}</div><div class="tablewrap" style="border:0"><table>
          <tr><th></th><th>Peak + ${mN}%</th><th>Cleaned + ${mC}%</th></tr>
          <tr><td>Peak used</td><td class="mono">${f0(nv.peak)}</td><td class="mono">${f0(cl.peak)}${cl.growth > 0 ? ` + ${f0(cl.growth)}` : ""}</td></tr>
          <tr><td>Target load</td><td class="mono">${f0(nv.target)}</td><td class="mono">${f0(cl.target)}</td></tr>
          <tr><td>Units of ${unit} kW</td><td class="mono"><b>${nv.units}</b></td><td class="mono"><b>${cl.units}</b></td></tr></table></div></div>
      </div>
      <div class="tablewrap" style="margin-top:14px"><table>
        <tr><th>Held-out check: ${mlabel(TRAIN_M)} to ${mlabel(MONTHS.length - 1)}, true load</th><th>Peak + margin</th><th>Cleaned, step-aware</th></tr>
        <tr><td>On-site capacity (kW)</td><td class="mono">${f0(bn.cap)}</td><td class="mono">${f0(bc.cap)}</td></tr>
        <tr><td>Energy the site needed beyond the grid (MWh)</td><td class="mono">${f1(bn.need)}</td><td class="mono">${f1(bc.need)}</td></tr>
        <tr><td><b>Unserved energy (MWh)</b></td>${cell(bn.unserved, bc.unserved, true, (v) => v.toFixed(2))}</tr>
        <tr><td>Hours short of power · worst shortfall (kW)</td><td class="mono">${f1(bn.shortH)} · ${f0(bn.maxShort)}</td><td class="mono">${f1(bc.shortH)} · ${f0(bc.maxShort)}</td></tr>
        <tr><td>Hours with every unit at full output</td>${cell(bn.fullH, bc.fullH, true, f1)}</tr>
        <tr><td>On-site generation (MWh)</td><td class="mono">${f1(bn.gen)}</td><td class="mono">${f1(bc.gen)}</td></tr>
        <tr><td>Fuel used (MMBtu, synthetic fuel curve)</td><td class="mono">${f0(bn.fuelMMBtu)}</td><td class="mono">${f0(bc.fuelMMBtu)}</td></tr>
        <tr><td>Capacity factor of the on-site units</td><td class="mono">${bn.cap ? f0(100 * bn.gen * 1000 / (bn.cap * (DAYS - TRAIN_D) * 24)) + "%" : "–"}</td><td class="mono">${bc.cap ? f0(100 * bc.gen * 1000 / (bc.cap * (DAYS - TRAIN_D) * 24)) + "%" : "–"}</td></tr>
      </table></div>`;
    return { nv, cl, um, bn, bc };
  }
  window.addEventListener("DOMContentLoaded", () => {
    const s = document.getElementById("imq-site");
    s.innerHTML = Object.entries(SITES).map(([k, v]) => `<option value="${k}">${esc(v.name)}</option>`).join("");
    ["imq-site", "imq-unit", "imq-mn", "imq-mc"].forEach((id) => (document.getElementById(id).oninput = run));
    run();
  });
})();
