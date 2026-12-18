/* Stack degradation backtest (demo). Four synthetic electrolyser stacks, 3,000 hours each, logged hourly per cell,
   with operating sessions, catalyst redeposition cycles between sessions, and planted traps: a temperature setpoint
   change, current density steps, a frozen logger and a drifting cell voltage channel. Two estimators replay the run
   hour by hour using only data available at that hour: a raw voltage trend and a cleaned, normalised trend. Both are
   scored against the known synthetic truth. All numbers and coefficients are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  const N = 3000, CELLS = 4, LIMIT = 50, HORIZON = 500, WINDOW = 500, MINPTS = 72;
  // Synthetic polarisation model (truth) and the commissioning-curve coefficients the cleaned estimator is given.
  const TRUE = { e0: 1260, tafel: 60, ohm: 150, kT: -2.0 }, COMM = { tafel: 60, ohm: 147, kT: -1.85 };
  const pol = (m, j, T) => m.tafel * Math.log10(j / 0.001) + m.ohm * j + m.kT * (T - 70);

  const STACKS = [
    { id: "Stack K-1", what: "Slow, steady loss. Temperature setpoint lowered from 70 to 62 °C at hour 1,400.", seed: 11,
      rates: [6], repairs: [], keep: [], tempSteps: [[1400, 62]], jSteps: [], stuck: null, drift: null },
    { id: "Stack K-2", what: "Fast loss, one redeposition cycle at hour 1,600, faster loss afterwards. Logger frozen for 150 h from hour 2,300.", seed: 22,
      rates: [30, 36], repairs: [1600], keep: [0.2], tempSteps: [], jSteps: [], stuck: [2300, 2450], drift: null },
    { id: "Stack K-3", what: "Current density raised from 1.0 to 2.0 A/cm² at hour 900, lowered to 1.5 A/cm² after the redeposition cycle at hour 2,000.", seed: 33,
      rates: [15, 15], repairs: [2000], keep: [0.3], tempSteps: [], jSteps: [[900, 2.0], [2024, 1.5]], stuck: null, drift: null },
    { id: "Stack K-4", what: "Cell 3 voltage channel drifts upward from hour 500, is re-zeroed when the stack is opened for redeposition at hour 1,500, and drifts again from hour 2,200.", seed: 44,
      rates: [10, 12], repairs: [1500], keep: [0.25], tempSteps: [], jSteps: [], stuck: null, drift: { cell: 2, spans: [[500, 1500], [2200, N]], uVh: 50 } },
  ];

  // ---------- synthetic data ----------
  function build(S) {
    const r = rng(S.seed), H = [];
    const off = S.repairs.map((h) => [h, h + 24]);
    const mult = [...Array(CELLS)].map(() => 1 + 0.08 * (r() * 2 - 1)); const mm = mult.reduce((a, b) => a + b) / CELLS; for (let c = 0; c < CELLS; c++) mult[c] /= mm;
    const offs = [...Array(CELLS)].map(() => 5 * (r() * 2 - 1));
    let d = 0, op = 0, seg = 0, j = 1.0, Tset = 70, lastOn = -99, lastStep = -99, stuckVals = null;
    for (let h = 0; h < N; h++) {
      if (seg < S.repairs.length && h === S.repairs[seg]) { d *= S.keep[seg]; seg++; }
      const repairing = off.some(([a, b]) => h >= a && h < b);
      const on = !repairing && h % 24 < 22;
      for (const [at, v] of S.jSteps) if (h === at) { j = v; lastStep = h; }
      for (const [at, v] of S.tempSteps) if (h === at) { Tset = v; lastStep = h; }
      const rate = S.rates[seg];
      if (on) { d += rate / 1000; op++; }
      if (on && (h === 0 || !H[h - 1].on)) lastOn = h;
      const T = on ? Tset + 0.3 * gauss(r) + 0.6 * Math.sin(h / 24 * 2 * Math.PI) : 25;
      const sinceOn = h - lastOn, sinceStep = h - lastStep;
      const cells = [];
      for (let c = 0; c < CELLS; c++) {
        let v;
        if (!on) v = 1180 + 3 * gauss(r);
        else {
          v = TRUE.e0 + pol(TRUE, j, T) + offs[c] + d * mult[c] + 2 * gauss(r);
          if (sinceOn < 3) v += 20 * Math.exp(-sinceOn);           // start-up transient
          if (sinceStep >= 0 && sinceStep < 2) v += 8;               // settling after a load or setpoint change
        }
        if (S.drift && c === S.drift.cell) for (const [a, b] of S.drift.spans) if (h >= a) v += S.drift.uVh / 1000 * (Math.min(h, b) - a) * (h < b ? 1 : 0);
        cells.push(v);
      }
      let rec = cells;
      if (S.stuck && h >= S.stuck[0] && h < S.stuck[1]) { if (!stuckVals) stuckVals = cells.slice(); rec = stuckVals.slice(); }
      H.push({ h, on, op, j: on ? j : 0, T, cells: rec, d, rate, seg });
    }
    return H;
  }

  // ---------- estimators (causal: at hour t they read only hours <= t) ----------
  function segStart(S, t) { let s = 0; for (const r of S.repairs) if (r <= t) s = r + 24; return s; }
  function linfit(xs, ys) {
    const n = xs.length; if (n < 2) return null; let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i]; }
    const den = n * sxx - sx * sx; if (!den) return null; const b = (n * sxy - sx * sy) / den; return { a: (sy - b * sx) / n, b };
  }
  const med3 = (a, b, c) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
  function prep(S, H) {
    // per-hour facts each method may use; all depend on the hour itself and earlier hours only
    let lastOn = -99, lastStep = -99, prevJ = null, prevT = null;
    for (let h = 0; h < N; h++) {
      const x = H[h];
      if (x.on && (h === 0 || !H[h - 1].on)) lastOn = h;
      if (x.on && prevJ !== null && (Math.abs(x.j - prevJ) > 0.05 || Math.abs(x.T - prevT) > 3)) lastStep = h;
      if (x.on) { prevJ = x.j; prevT = x.T; }
      x.stuckFlag = h > 0 && x.on && H[h - 1].on && x.cells.every((v, c) => Math.abs(v - H[h - 1].cells[c]) < 1e-6);
      x.cleanOK = x.on && x.j >= 0.05 && h - lastOn >= 3 && h - lastStep >= 2 && !x.stuckFlag;
      x.norm = x.cells.map((v) => v - (pol(COMM, x.j, x.T) - pol(COMM, 1.0, 70)));
      x.dev = x.cells.map((v, c) => { const o = x.cells.filter((_, k) => k !== c); return v - med3(o[0], o[1], o[2]); });
      x.rawMean = x.cells.reduce((a, b) => a + b) / CELLS;
    }
  }
  function excluded(S, H, t) {
    const s = segStart(S, t), out = [];
    for (let c = 0; c < CELLS; c++) {
      const base = [], recent = [];
      for (let h = s; h <= t && base.length < 100; h++) if (H[h].cleanOK) base.push(H[h].dev[c]);
      for (let h = t; h >= s && recent.length < 48; h--) if (H[h].cleanOK) recent.push(H[h].dev[c]);
      if (base.length < 100 || recent.length < 48) continue;
      const m = (a) => a.reduce((p, q) => p + q, 0) / a.length;
      if (Math.abs(m(recent) - m(base)) > 8) out.push(c);
    }
    return out;
  }
  function estimate(S, H, t, method, bol) {
    const s = segStart(S, t), xs = [], ys = [];
    const ex = method === "clean" ? excluded(S, H, t) : [];
    const use = [...Array(CELLS).keys()].filter((c) => !ex.includes(c));
    for (let h = Math.max(s, t - WINDOW + 1); h <= t; h++) {
      const x = H[h];
      if (method === "clean") { if (!x.cleanOK) continue; xs.push(x.op); ys.push(use.reduce((a, c) => a + x.norm[c], 0) / use.length); }
      else { if (!x.on) continue; xs.push(x.op); ys.push(x.rawMean); }
    }
    if (xs.length < MINPTS) return { n: xs.length, ex, none: true };
    const f = linfit(xs, ys); const level = f.a + f.b * H[t].op - bol, rate = f.b * 1000;
    const hoursLeft = level >= LIMIT ? 0 : rate > 0 ? (LIMIT - level) / (rate / 1000) : Infinity;
    return { n: xs.length, ex, level, rate, hoursLeft, flag: hoursLeft <= HORIZON };
  }
  // Beginning-of-life level: intercept at zero operating hours of a line through the first 200 usable hours.
  function bolOf(H, method) {
    const xs = [], ys = []; for (const x of H) { if (xs.length >= 200) break; if (method === "clean" ? x.cleanOK : x.on) { xs.push(x.op); ys.push(method === "clean" ? x.norm.reduce((a, b) => a + b) / CELLS : x.rawMean); } }
    return linfit(xs, ys).a;
  }
  function oracle(H, t) { const x = H[t]; const left = x.d >= LIMIT ? 0 : (LIMIT - x.d) / (x.rate / 1000); return { level: x.d, rate: x.rate, hoursLeft: left, flag: left <= HORIZON }; }

  function replay(S) {
    const H = build(S); prep(S, H);
    const bol = { clean: bolOf(H, "clean"), raw: bolOf(H, "raw") };
    const R = { clean: [], raw: [], oracle: [] };
    for (let t = 0; t < N; t++) { R.oracle.push(oracle(H, t)); for (const m of ["clean", "raw"]) R[m].push(estimate(S, H, t, m, bol[m])); }
    return { S, H, R, bol, score: scoreOf(S, H, R) };
  }
  function scoreOf(S, H, R) {
    const out = {};
    const firstFlag = (arr, a, b) => { for (let t = a; t < b; t++) if (arr[t].flag) return t; return null; };
    const bounds = [0].concat(S.repairs).concat([N]);
    for (const m of ["clean", "raw"]) {
      let fa = 0, miss = 0, both = 0, errSum = 0, errN = 0;
      for (let t = 0; t < N; t++) {
        if (!H[t].on) continue;
        const o = R.oracle[t].flag, e = !!R[m][t].flag;
        if (e && !o) fa++; if (!e && o) miss++; if (e && o) both++;
        if (!R[m][t].none) { errSum += Math.abs(R[m][t].rate - R.oracle[t].rate); errN++; }
      }
      const episodes = [];
      for (let k = 0; k < bounds.length - 1; k++) {
        const of = firstFlag(R.oracle, bounds[k], bounds[k + 1]), ef = firstFlag(R[m], bounds[k], bounds[k + 1]);
        if (of !== null || ef !== null) episodes.push({ seg: k, oracle: of, est: ef, delay: of !== null && ef !== null ? ef - of : null });
      }
      // rate before/after each redeposition: the replay's estimate at the last hour of each segment, vs truth
      const segs = [];
      for (let k = 0; k < bounds.length - 1; k++) {
        let t = bounds[k + 1] - 1; while (t > bounds[k] && (R[m][t].none || !H[t].on)) t--;
        segs.push({ seg: k, at: t, est: R[m][t].none ? null : R[m][t].rate, truth: S.rates[k] });
      }
      out[m] = { falseHours: fa, missHours: miss, hitHours: both, mae: errN ? errSum / errN : null, episodes, segs };
    }
    out.oracleHours = R.oracle.filter((o, t) => H[t].on && o.flag).length;
    // apparent recovery at each redeposition: level just before vs level once the replay has a new estimate
    out.recovery = S.repairs.map((rh, k) => {
      const before = (m) => { let t = rh - 1; while (t > 0 && (R[m][t].none || !H[t].on)) t--; return R[m][t].level; };
      const after = (m) => { for (let t = rh + 24; t < N; t++) if (!R[m][t].none && H[t].on) { const e = R[m][t]; return { level: e.level - e.rate / 1000 * (H[t].op - H[rh + 24].op), t }; } return null; };
      const res = { at: rh, truth: H[rh - 1].d - H[rh + 24].d };
      for (const m of ["clean", "raw"]) { const a = after(m); res[m] = a ? before(m) - a.level : null; }
      return res;
    });
    return out;
  }

  // ---------- view ----------
  let RUNS = null, cur = 0;
  const f1 = (x) => (x == null || !isFinite(x) ? "n/a" : (Math.round(x * 10) / 10).toFixed(1));
  const hrs = (x) => (x === Infinity ? "never (rate ≤ 0)" : x == null ? "n/a" : Math.round(x).toLocaleString("en-US") + " h");
  function chart(run, tNow) {
    const W = 900, Ht = 330, L = 44, Rm = 10, T = 12, B = 76, ymin = -15, ymax = 90;
    const X = (h) => L + (h / N) * (W - L - Rm), Y = (v) => T + (1 - (Math.max(ymin, Math.min(ymax, v)) - ymin) / (ymax - ymin)) * (Ht - T - B);
    const { S, H, R, bol } = run; let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Degradation level replay for ${esc(S.id)}">`;
    for (let v = 0; v <= 75; v += 25) s += `<line x1="${L}" x2="${W - Rm}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}</text>`;
    for (let h = 0; h <= N; h += 500) s += `<text x="${X(h)}" y="${Ht - B + 14}" font-size="11" text-anchor="middle" fill="#5d6170">${h}</text>`;
    s += `<text x="${L}" y="${T - 2}" font-size="11" fill="#5d6170">mV above beginning of life, at 1.0 A/cm² and 70 °C</text>`;
    if (S.stuck) s += `<rect x="${X(S.stuck[0])}" y="${T}" width="${X(S.stuck[1]) - X(S.stuck[0])}" height="${Ht - T - B}" fill="#fdf1d8"/>`;
    if (S.drift) for (const [a, b] of S.drift.spans) s += `<rect x="${X(a)}" y="${Ht - B - 6}" width="${X(b) - X(a)}" height="6" fill="#e9c46a"/>`;
    for (const rh of S.repairs) s += `<line x1="${X(rh)}" x2="${X(rh)}" y1="${T}" y2="${Ht - B}" stroke="#1f7a4d" stroke-dasharray="3 3"/><text x="${X(rh) + 4}" y="${T + 12}" font-size="11" fill="#1f7a4d">redeposition</text>`;
    for (const [at] of S.jSteps.concat(S.tempSteps)) s += `<line x1="${X(at)}" x2="${X(at)}" y1="${T}" y2="${Ht - B}" stroke="#8a5a00" stroke-dasharray="1 3"/>`;
    s += `<line x1="${L}" x2="${W - Rm}" y1="${Y(LIMIT)}" y2="${Y(LIMIT)}" stroke="#b3261e" stroke-dasharray="5 4"/><text x="${W - Rm}" y="${Y(LIMIT) - 4}" font-size="11" text-anchor="end" fill="#b3261e">attention limit ${LIMIT} mV</text>`;
    const pts = (fn, step) => { let p = "", pen = false; for (let h = 0; h < N; h += step) { const v = fn(h); if (v == null) { pen = false; continue; } p += `${pen ? "L" : "M"}${X(h).toFixed(1)},${Y(v).toFixed(1)} `; pen = true; } return p.trim() || "M0,0"; };
    const dots = (fn) => { let p = ""; for (let h = 0; h <= Math.min(tNow, N - 1); h += 4) { const v = fn(h); if (v != null) p += `<circle cx="${X(h).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="1.1" fill="#9aa3b5"/>`; } return p; };
    s += dots((h) => (H[h].cleanOK ? H[h].norm.reduce((a, b) => a + b) / CELLS - bol.clean : null));
    const path = (fn, color, dash) => `<path d="${pts(fn, 6)}" fill="none" stroke="${color}" stroke-width="2" ${dash ? `stroke-dasharray="${dash}"` : ""}/>`;
    s += path((h) => H[h].d, "#1f7a4d");
    s += path((h) => (h > tNow || R.raw[h].none || !H[h].on ? null : R.raw[h].level), "#8a5a00", "5 3");
    s += path((h) => (h > tNow || R.clean[h].none || !H[h].on ? null : R.clean[h].level), "#2f5bea");
    const band = (arr, y, color, label) => { let r = `<text x="${L - 6}" y="${y + 8}" font-size="10.5" text-anchor="end" fill="#5d6170">${label}</text>`; for (let h = 0; h < N; h += 6) if (arr[h].flag && H[h].on && (label === "truth" || h <= tNow)) r += `<rect x="${X(h)}" y="${y}" width="${(X(6) - X(0)).toFixed(2)}" height="10" fill="${color}"/>`; return r; };
    s += band(R.oracle, Ht - B + 24, "#1f7a4d", "truth") + band(R.clean, Ht - B + 38, "#2f5bea", "cleaned") + band(R.raw, Ht - B + 52, "#8a5a00", "raw");
    s += `<line x1="${X(tNow)}" x2="${X(tNow)}" y1="${T}" y2="${Ht - 6}" stroke="#17181c"/>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#1f7a4d;vertical-align:middle"></span> true degradation (synthetic)</span><span><span style="display:inline-block;width:12px;height:3px;background:#2f5bea;vertical-align:middle"></span> cleaned replay estimate</span><span><span style="display:inline-block;width:12px;height:3px;background:#8a5a00;vertical-align:middle"></span> raw trend replay</span><span class="note">grey dots: cleaned, normalised hourly points · bands: hours flagged as needing attention within ${HORIZON} h · shaded: frozen logger · yellow strip: drifting channel</span></div>`;
  }
  function panel(run, t) {
    const { H, R } = run, x = H[t], o = R.oracle[t];
    const line = (name, e) => e.none ? `<tr><td>${name}</td><td colspan="4" class="note">no estimate yet (${e.n} usable hours in this segment, needs ${MINPTS})</td></tr>`
      : `<tr><td>${name}</td><td>${f1(e.level)}</td><td>${f1(e.rate)}</td><td>${hrs(e.hoursLeft)}</td><td>${e.flag ? '<span class="pill bad">attention</span>' : '<span class="pill good">ok</span>'}${e.ex && e.ex.length ? ` <span class="pill warn">cell ${e.ex.map((c) => c + 1).join(", ")} channel excluded</span>` : ""}</td></tr>`;
    return `<div class="small note" style="margin-bottom:6px">Hour ${t.toLocaleString("en-US")}: ${x.on ? `running at ${x.j.toFixed(1)} A/cm², ${x.T.toFixed(1)} °C` : "stack off (between sessions or in a redeposition cycle)"}${x.stuckFlag ? ' · <span class="pill warn">reading identical to last hour</span>' : ""}</div>
      <div class="tablewrap"><table><tr><th>What the replay knew at this hour</th><th>Level (mV)</th><th>Rate (µV/h)</th><th>Operating hours to ${LIMIT} mV</th><th>Verdict</th></tr>
      <tr><td>Truth (synthetic)</td><td>${f1(o.level)}</td><td>${f1(o.rate)}</td><td>${hrs(o.hoursLeft)}</td><td>${o.flag ? '<span class="pill bad">attention</span>' : '<span class="pill good">ok</span>'}</td></tr>
      ${line("Cleaned replay", R.clean[t])}${line("Raw trend replay", R.raw[t])}</table></div>`;
  }
  function summary() {
    const rows = RUNS.map((run) => {
      const sc = run.score; const ep = (m) => sc[m].episodes.map((e) => e.oracle === null ? `false alarm from h ${e.est}` : e.est === null ? `missed (truth from h ${e.oracle})` : `${e.delay === 0 ? "same hour as truth" : e.delay > 0 ? e.delay + " h late" : -e.delay + " h early"}`).join("; ") || "no flags, none needed";
      return `<tr><td><b>${esc(run.S.id)}</b></td><td>${sc.oracleHours}</td><td>${sc.clean.falseHours} / ${sc.clean.missHours}</td><td class="small">${ep("clean")}</td><td>${f1(sc.clean.mae)}</td><td>${sc.raw.falseHours} / ${sc.raw.missHours}</td><td class="small">${ep("raw")}</td><td>${f1(sc.raw.mae)}</td></tr>`;
    }).join("");
    const tot = (m, k) => RUNS.reduce((a, r) => a + r.score[m][k], 0);
    return `<div class="tablewrap"><table><tr><th>Stack</th><th>Hours truth flags</th><th>Cleaned: false / missed hours</th><th>Cleaned: first flag vs truth</th><th>Cleaned: mean rate error µV/h</th><th>Raw: false / missed hours</th><th>Raw: first flag vs truth</th><th>Raw: mean rate error µV/h</th></tr>${rows}
      <tr><td><b>All four</b></td><td>${RUNS.reduce((a, r) => a + r.score.oracleHours, 0)}</td><td><b>${tot("clean", "falseHours")} / ${tot("clean", "missHours")}</b></td><td></td><td></td><td><b>${tot("raw", "falseHours")} / ${tot("raw", "missHours")}</b></td><td></td><td></td></tr></table></div>`;
  }
  function repairsTable(run) {
    const sc = run.score; if (!run.S.repairs.length) return '<p class="small note">No redeposition cycle on this stack.</p>';
    const segRows = sc.clean.segs.map((s, k) => `<tr><td>${k === 0 ? "Before" : "After"} redeposition (estimate at h ${s.at})</td><td>${f1(s.truth)}</td><td>${f1(s.est)}</td><td>${f1(sc.raw.segs[k].est)}</td></tr>`).join("");
    const recRows = sc.recovery.map((r) => `<tr><td>Recovery at h ${r.at} (mV)</td><td>${f1(r.truth)}</td><td>${f1(r.clean)}</td><td>${f1(r.raw)}</td></tr>`).join("");
    return `<div class="tablewrap"><table><tr><th></th><th>Truth</th><th>Cleaned replay</th><th>Raw trend replay</th></tr>${segRows}${recRows}</table></div><p class="small note">Rates in µV per operating hour. Each estimate is what the replay knew at that hour, from the trailing ${WINDOW} h of the segment.</p>`;
  }
  function render() {
    const run = RUNS[cur], t = Math.max(0, Math.min(N - 1, +document.getElementById("sh-t").value || 0));
    document.getElementById("sh-tv").textContent = t.toLocaleString("en-US");
    document.getElementById("sh-what").textContent = run.S.what;
    document.getElementById("sh-chart").innerHTML = chart(run, t);
    document.getElementById("sh-now").innerHTML = panel(run, t);
    document.getElementById("sh-rep").innerHTML = repairsTable(run);
  }
  window.addEventListener("DOMContentLoaded", () => {
    RUNS = STACKS.map(replay);
    const tabs = document.getElementById("sh-tabs");
    const drawTabs = () => { tabs.innerHTML = RUNS.map((r, i) => `<button data-i="${i}" class="${i === cur ? "on" : ""}">${esc(r.S.id)}</button>`).join(""); tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = +b.dataset.i; drawTabs(); render(); })); };
    drawTabs();
    document.getElementById("sh-t").oninput = render;
    document.getElementById("sh-sum").innerHTML = summary();
    render();
  });
})();
