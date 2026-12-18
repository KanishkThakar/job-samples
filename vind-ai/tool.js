/* Yield estimate backtest (demo). Ten invented operating wind parks, each with a pre-construction met mast year, a
   reference wind series, a declared turbine power curve, a curtailment log and two years of metered production. Four
   input faults are planted on purpose. Input checks find and repair them, then each park is re-estimated from
   pre-construction data only and the estimate is compared with actual production per park, season and model version.
   All data is synthetic and generated in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  const HY = 8760, YEARS = 3, OP0 = HY;            // year 0 = mast campaign (pre-construction), years 1-2 = operation
  const MLEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MONTH_OF_DAY = []; MLEN.forEach((n, m) => { for (let i = 0; i < n; i++) MONTH_OF_DAY.push(m); });
  const monthOf = (t) => MONTH_OF_DAY[Math.floor(t / 24) % 365];
  const SEASONS = ["DJF", "MAM", "JJA", "SON"];
  const seasonOf = (t) => [0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 0][monthOf(t)];
  const quarterOf = (t) => Math.floor(monthOf(t) / 3);
  const RHO_REF = 1.225;                            // ISO standard sea-level air density, kg/m3

  // Air density from elevation and mean temperature: ISA pressure at height, then rho = p / (R T).
  const airDensity = (elev, tempC) => (101325 * Math.pow(1 - 2.25577e-5 * elev, 5.25588)) / (287.05 * (tempC + 273.15));
  // Generic pitch-regulated power curve at reference density (synthetic, not any manufacturer's curve).
  function turbinePower(v, rated) { const vin = 3, vr = 12.5, vout = 25; if (v < vin || v >= vout) return 0; if (v >= vr) return rated; return rated * (v ** 3 - vin ** 3) / (vr ** 3 - vin ** 3); }
  // IEC 61400-12-1 style density normalisation for pitch-regulated turbines: v_eq = v * (rho / rho_ref)^(1/3).
  const parkPower = (v, p, rho) => p.n * turbinePower(v * Math.cbrt(rho / RHO_REF), p.rated);

  // Invented parks. x1 = sqrt(turbines) / spacing in rotor diameters, x2 = share of wind from the main sector.
  const P = (id, name, type, n, rated, elev, tempC, spacing, sector, k, summerLift, curtail, fault) => ({ id, name, type, n, rated, elev, tempC, spacing, sector, k, summerLift, curtail, fault });
  const PARKS = [
    P("WP-901", "Kelvane Fell", "onshore", 18, 4.2, 320, 7, 5.5, 0.55, 1.12, 0.05, { cap: 0.6, hours: [22, 23, 0, 1, 2, 3, 4, 5] }, "nolog"),
    P("WP-902", "Dorrowind", "onshore", 24, 4.2, 180, 8, 6.0, 0.45, 1.08, 0.06, null, "gap"),
    P("WP-903", "Tavrenholm", "offshore", 40, 8, 0, 9, 7.5, 0.60, 1.25, 0.04, { cap: 0.85, hours: "all" }, null),
    P("WP-904", "Quillmoor", "onshore", 14, 4.2, 410, 6, 5.0, 0.50, 1.15, 0.07, null, "shift"),
    P("WP-905", "Vessry Bank", "offshore", 52, 8, 0, 10, 8.0, 0.50, 1.22, 0.03, null, null),
    P("WP-906", "Ulmarsk Heights", "onshore", 20, 4.2, 950, 4, 6.5, 0.40, 1.18, 0.06, null, "curve"),
    P("WP-907", "Fennick Moss", "onshore", 10, 4.2, 240, 8, 4.5, 0.70, 1.05, 0.05, null, null),
    P("WP-908", "Orrowdale", "onshore", 22, 4.2, 150, 9, 5.5, 0.50, 1.10, 0.06, null, null),
    P("WP-909", "Zelvanor", "offshore", 30, 8, 0, 10, 7.0, 0.65, 1.20, 0.04, null, null),
    P("WP-910", "Brannick Plain", "onshore", 36, 4.2, 90, 9, 5.0, 0.45, 1.06, 0.05, { cap: 0.7, hours: [23, 0, 1, 2, 3, 4, 5] }, null),
  ];
  const FAULT_TEXT = { gap: "six weeks of mast data missing, filled with 0 m/s", shift: "mast logger 6 h behind the reference (time zone)", curve: "power curve entered at 1.225 kg/m³ for a high site", nolog: "night noise curtailment never logged" };
  PARKS.forEach((p) => { p.x1 = Math.sqrt(p.n) / p.spacing; p.x2 = p.sector; p.cap = p.n * p.rated; });
  const curtailedAt = (c, t) => c && (c.hours === "all" || c.hours.includes(t % 24));

  // ---------- synthetic world ----------
  function makePark(p, i) {
    const r = rng(2000 + 37 * i), N = YEARS * HY;
    const rho = airDensity(p.elev, p.tempC);
    const base = p.type === "offshore" ? 8.4 : 6.6;
    const ref = new Float64Array(N), site = new Float64Array(N);
    let x = 0, e = 0;
    for (let t = 0; t < N; t++) {
      const doy = Math.floor(t / 24) % 365, hod = t % 24;
      x = 0.97 * x + Math.sqrt(1 - 0.97 * 0.97) * gauss(r);
      const m = base * (1 + 0.15 * Math.cos(2 * Math.PI * (doy - 15) / 365));
      const diurnal = p.type === "onshore" ? 0.35 * Math.cos(2 * Math.PI * (hod - 2) / 24) : 0;  // stable nights lift hub-height wind
      ref[t] = Math.max(0.2, m * Math.exp(0.32 * x - 0.05) + diurnal);
      e = 0.9 * e + Math.sqrt(1 - 0.81) * 0.7 * gauss(r);
      const ratio = p.k * (1 + p.summerLift * Math.cos(2 * Math.PI * (doy - 196) / 365));
      site[t] = Math.max(0.2, ratio * ref[t] + e);
    }
    const wake = Math.max(0.01, 0.01 + 0.035 * p.x1 + 0.05 * p.x2 + 0.012 * gauss(r));
    const avail = Array.from({ length: 24 }, () => 0.94 + 0.05 * r());     // per operating month
    const op = new Float64Array(2 * HY);
    for (let h = 0; h < 2 * HY; h++) {
      const t = OP0 + h, mo = Math.floor(h / HY) * 12 + monthOf(t);
      let pw = parkPower(site[t], p, rho) * (1 - wake) * avail[mo] * (1 + 0.01 * gauss(r));
      if (curtailedAt(p.curtail, t)) pw = Math.min(pw, p.curtail.cap * p.cap);
      op[h] = Math.max(0, pw);
    }
    // What the analyst receives. Faults are planted here and only here.
    let mast = Array.from(site.subarray(0, HY));
    if (p.fault === "gap") for (let t = 10 * 24; t < 52 * 24; t++) mast[t] = 0;
    if (p.fault === "shift") mast = mast.map((_, t) => site[Math.max(0, t - 6)]);
    const declaredRho = p.fault === "curve" ? RHO_REF : +rho.toFixed(3);
    const curtailLog = p.curtail && p.fault !== "nolog" ? { cap: p.curtail.cap * p.cap, hours: p.curtail.hours } : null;
    return { p, rho, ref, mast, declaredRho, curtailLog, avail, metered: op, trueWake: wake };
  }

  // ---------- input checks (they see only what the analyst receives) ----------
  function corr(a, b) { let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0; for (let i = 0; i < a.length; i++) { if (!(a[i] >= 0.05) || b[i] == null) continue; n++; sa += a[i]; sb += b[i]; saa += a[i] * a[i]; sbb += b[i] * b[i]; sab += a[i] * b[i]; } return (n * sab - sa * sb) / Math.sqrt((n * saa - sa * sa) * (n * sbb - sb * sb)); }
  function checks(d) {
    const out = {};
    // 1. Gap filled the wrong way: a run of 12 h or more of exactly the same value is not wind.
    let run = 1, longest = 0, start = 0, bestStart = 0, flatHours = 0;
    for (let t = 1; t <= HY; t++) { if (t < HY && d.mast[t] === d.mast[t - 1]) run++; else { if (run >= 12) { flatHours += run; if (run > longest) { longest = run; bestStart = start; } } run = 1; start = t; } }
    out.gap = longest ? { flag: true, msg: `${flatHours} h stuck at ${d.mast[bestStart].toFixed(1)} m/s from day ${Math.floor(bestStart / 24) + 1}`, fix: "treated as missing" } : { flag: false, msg: "no stuck runs of 12 h or more" };
    // 2. Shifted timestamps: the mast should correlate best with the reference at lag 0.
    const valid = d.mast.map((v, t) => (out.gap.flag && isStuck(d.mast, t) ? NaN : v));
    let bestLag = 0, bestC = -2;
    for (let L = -12; L <= 12; L++) { const a = [], b = []; for (let t = 12; t < HY - 12; t++) { a.push(valid[t]); b.push(d.ref[t - L]); } const c = corr(a, b); if (c > bestC) { bestC = c; bestLag = L; } }
    out.shift = bestLag ? { flag: true, msg: `best match with reference at ${bestLag > 0 ? "+" : ""}${bestLag} h (r = ${bestC.toFixed(3)})`, fix: `moved ${Math.abs(bestLag)} h ${bestLag > 0 ? "earlier" : "later"}`, lag: bestLag } : { flag: false, msg: `best match at 0 h (r = ${bestC.toFixed(3)})`, lag: 0 };
    // 3. Power curve density: compare the declared curve density with the site's computed air density.
    const diff = d.declaredRho - d.rho;
    out.curve = Math.abs(diff) > 0.03 ? { flag: true, msg: `curve at ${d.declaredRho.toFixed(3)} kg/m³, site ${d.rho.toFixed(3)} kg/m³ (${d.p.elev} m, ${d.p.tempC} °C)`, fix: "density-corrected to site" } : { flag: false, msg: `curve ${d.declaredRho.toFixed(3)} vs site ${d.rho.toFixed(3)} kg/m³` };
    // 4. Curtailment: metered output pinned at one value below capacity, repeatedly, with no log entry.
    const counts = new Map();
    for (const v of d.metered) if (v > 0.05 * d.p.cap && v < 0.97 * d.p.cap) { const k = v.toFixed(3); counts.set(k, (counts.get(k) || 0) + 1); }
    let mode = null, mc = 0; counts.forEach((c, k) => { if (c > mc) { mc = c; mode = k; } });
    const share = mc / d.metered.length;
    if (share > 0.01 && !d.curtailLog) {
      const capMW = +mode, byHour = Array(24).fill(0);
      d.metered.forEach((v, h) => { if (v.toFixed(3) === mode) byHour[(OP0 + h) % 24]++; });
      const top = Math.max(...byHour), hours = byHour.map((c, hr) => (c > 0.25 * top ? hr : -1)).filter((hr) => hr >= 0);
      out.curt = { flag: true, msg: `${mc} h pinned at ${capMW.toFixed(1)} MW (${(100 * capMW / d.p.cap).toFixed(0)}% of ${d.p.cap.toFixed(0)} MW), ${hourSpan(hours)}, no log`, fix: "curtailment rebuilt from the pinned hours", log: { cap: capMW, hours } };
    } else out.curt = { flag: false, msg: d.curtailLog ? `logged: cap ${d.curtailLog.cap.toFixed(1)} MW, ${mc} pinned hours` : "no pinned output" };
    return out;
  }
  const hh = (h) => String(h).padStart(2, "0") + ":00";
  function hourSpan(hours) { const set = new Set(hours), s = hours.find((h) => !set.has((h + 23) % 24)), e = hours.find((h) => !set.has((h + 1) % 24)); return s === undefined ? "all hours" : `${hh(s)} to ${hh((e + 1) % 24)}`; }
  function isStuck(m, t) { let a = t, b = t; while (a > 0 && m[a - 1] === m[t]) a--; while (b < m.length - 1 && m[b + 1] === m[t]) b++; return b - a + 1 >= 12; }

  // ---------- estimation from pre-construction data ----------
  // MCP over the campaign year. v1.0: one least-squares line for the whole year. v2.0: variance-ratio method, one line
  // per quarter (slope = sd(mast) / sd(reference), so the predicted wind keeps the measured spread).
  function fitMCP(mast, ref, v2) {
    const g = v2 ? 4 : 1, s = Array.from({ length: g }, () => [0, 0, 0, 0, 0, 0]);
    for (let t = 0; t < HY; t++) { const y = mast[t]; if (!(y >= 0)) continue; const k = v2 ? quarterOf(t) : 0, x = ref[t]; const q = s[k]; q[0]++; q[1] += x; q[2] += y; q[3] += x * x; q[4] += x * y; q[5] += y * y; }
    return s.map(([n, sx, sy, sxx, sxy, syy]) => {
      const b = v2 ? Math.sqrt((n * syy - sy * sy) / (n * sxx - sx * sx)) : (n * sxy - sx * sy) / (n * sxx - sx * sx);
      return { a: (sy - b * sx) / n, b };
    });
  }
  // Gross hourly energy (after availability, before wake) for the operating years, plus the curtailment cap per hour.
  function gross(d, repair, quarterly) {
    const c = checks(d);
    let mast = d.mast.slice(), rho = d.declaredRho, log = d.curtailLog;
    if (repair) {
      if (c.gap.flag) mast = mast.map((v, t) => (isStuck(d.mast, t) ? NaN : v));
      if (c.shift.flag) { const L = c.shift.lag; mast = mast.map((_, t) => (t + L >= 0 && t + L < HY ? mast[t + L] : NaN)); }
      if (c.curve.flag) rho = d.rho;
      if (c.curt.flag) log = c.curt.log;
    }
    const lines = fitMCP(mast, d.ref, quarterly);
    const G = new Float64Array(2 * HY), cap = new Float64Array(2 * HY);
    for (let h = 0; h < 2 * HY; h++) {
      const t = OP0 + h, L = lines[quarterly ? quarterOf(t) : 0];
      const v = Math.max(0, L.a + L.b * d.ref[t]);
      G[h] = parkPower(v, d.p, rho) * d.avail[Math.floor(h / HY) * 12 + monthOf(t)];
      cap[h] = log && curtailedAt(log, t) ? log.cap : Infinity;
    }
    return { G, cap, checks: c };
  }
  const predict = (g, w, from = 0, to = 2 * HY, filter) => { let s = 0; for (let h = from; h < to; h++) if (!filter || filter(h)) s += Math.min(g.G[h] * (1 - w), g.cap[h]); return s; };
  // The wake loss that would make the estimate match production exactly (bisection; prediction falls as w rises).
  function impliedWake(g, actual) { let lo = -0.5, hi = 0.6; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (predict(g, m) > actual) lo = m; else hi = m; } return (lo + hi) / 2; }
  function ols3(rows) { // y = b0 + b1 x1 + b2 x2, normal equations
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], v = [0, 0, 0];
    rows.forEach(({ x1, x2, y }) => { const f = [1, x1, x2]; for (let i = 0; i < 3; i++) { v[i] += f[i] * y; for (let j = 0; j < 3; j++) A[i][j] += f[i] * f[j]; } });
    for (let i = 0; i < 3; i++) { let pv = i; for (let r = i + 1; r < 3; r++) if (Math.abs(A[r][i]) > Math.abs(A[pv][i])) pv = r; [A[i], A[pv]] = [A[pv], A[i]]; [v[i], v[pv]] = [v[pv], v[i]];
      for (let r = 0; r < 3; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c < 3; c++) A[r][c] -= f * A[i][c]; v[r] -= f * v[i]; } }
    return v.map((x, i) => x / A[i][i]);
  }
  const V1_WAKE = 0.07;
  const VERSIONS = ["v1.0 fixed wake", "v2.0 wake tuned on all parks", "v2.0 wake tuned leave-one-park-out"];
  const VSHORT = ["v1.0", "v2.0 in-sample", "v2.0 leave-one-out"];

  function backtest(world, repair) {
    const rows = world.map((d) => {
      const actual = d.metered.reduce((a, b) => a + b, 0);
      const g1 = gross(d, repair, false), g2 = gross(d, repair, true);
      return { d, actual, g1, g2, checks: g1.checks, implied: impliedWake(g2, actual) };
    });
    const coefAll = ols3(rows.map((r) => ({ x1: r.d.p.x1, x2: r.d.p.x2, y: r.implied })));
    rows.forEach((r, i) => {
      const coefLoo = ols3(rows.filter((_, j) => j !== i).map((q) => ({ x1: q.d.p.x1, x2: q.d.p.x2, y: q.implied })));
      const wk = (c) => c[0] + c[1] * r.d.p.x1 + c[2] * r.d.p.x2;
      r.wake = [V1_WAKE, wk(coefAll), wk(coefLoo)];
      const gs = [r.g1, r.g2, r.g2];
      r.pred = gs.map((g, v) => predict(g, r.wake[v]));
      r.err = r.pred.map((p) => p / r.actual - 1);
      r.season = SEASONS.map((_, s) => { const f = (h) => seasonOf(OP0 + h) === s; let act = 0; r.d.metered.forEach((v, h) => { if (f(h)) act += v; }); return gs.map((g, v) => predict(g, r.wake[v], 0, 2 * HY, f) / act - 1); });
    });
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const summary = VERSIONS.map((_, v) => ({
      mae: mean(rows.map((r) => Math.abs(r.err[v]))),
      bias: rows.reduce((a, r) => a + r.pred[v], 0) / rows.reduce((a, r) => a + r.actual, 0) - 1,
      cleanMae: mean(rows.filter((r) => !r.d.p.fault).map((r) => Math.abs(r.err[v]))),
      season: SEASONS.map((_, s) => ({ bias: mean(rows.map((r) => r.season[s][v])), mae: mean(rows.map((r) => Math.abs(r.season[s][v]))) })),
    }));
    return { rows, summary, coefAll };
  }

  // ---------- rendering ----------
  const pct = (x, d = 1) => `${x >= 0 ? "+" : "−"}${Math.abs(100 * x).toFixed(d)}%`;
  const COLORS = ["#8b93a7", "#c08a2c", "#2f5bea"];
  function chart(rows) {
    const W = 660, Ht = 250, L = 44, R = 10, T = 14, B = 44;
    const all = rows.flatMap((r) => r.err); const lim = Math.max(0.04, Math.ceil(Math.max(...all.map(Math.abs)) * 50) / 50);
    const y = (v) => T + (1 - (v + lim) / (2 * lim)) * (Ht - T - B), gw = (W - L - R) / rows.length, bw = (gw - 10) / 3;
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Estimate error against actual production per park and model version">`;
    for (let i = -2; i <= 2; i++) { const v = (lim * i) / 2; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${i ? "#ecebe5" : "#9a9caa"}"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${i ? pct(v, 0) : "0"}</text>`; }
    rows.forEach((r, i) => {
      const x0 = L + i * gw + 5;
      r.err.forEach((e, v) => { const top = Math.min(y(e), y(0)), h = Math.abs(y(e) - y(0)); s += `<rect x="${(x0 + v * bw).toFixed(1)}" y="${top.toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${Math.max(0.5, h).toFixed(1)}" fill="${COLORS[v]}"><title>${r.d.p.id} ${VSHORT[v]}: ${pct(e)}</title></rect>`; });
      s += `<text x="${(x0 + 1.5 * bw).toFixed(1)}" y="${Ht - 26}" font-size="10.5" text-anchor="middle" fill="${r.d.p.fault ? "#b3261e" : "#5d6170"}">${r.d.p.id.slice(3)}</text>`;
      if (r.d.p.fault) s += `<text x="${(x0 + 1.5 * bw).toFixed(1)}" y="${Ht - 13}" font-size="10" text-anchor="middle" fill="#b3261e">fault</text>`;
    });
    s += `</svg><div class="row small" style="gap:14px">${VSHORT.map((n, i) => `<span><span style="display:inline-block;width:12px;height:10px;background:${COLORS[i]};vertical-align:middle"></span> ${n}</span>`).join("")}<span class="note">Bars: (estimate ÷ actual) − 1 over both operating years. Park numbers in red carry a planted fault.</span></div>`;
    return s;
  }

  let WORLD = null; const CACHE = {};
  function render() {
    const repair = document.getElementById("vd-repair").checked, sv = +document.getElementById("vd-ver").value;
    const key = repair ? "on" : "off"; if (!CACHE[key]) CACHE[key] = backtest(WORLD, repair);
    const other = CACHE[repair ? "off" : "on"] || (CACHE[repair ? "off" : "on"] = backtest(WORLD, !repair));
    const { rows, summary } = CACHE[key];
    const CK = [["gap", "Gap filling"], ["shift", "Timestamps"], ["curve", "Power curve density"], ["curt", "Curtailment log"]];
    let found = 0, falseFlags = 0;
    rows.forEach((r) => CK.forEach(([k]) => { const planted = { gap: "gap", shift: "shift", curve: "curve", curt: "nolog" }[k] === r.d.p.fault; if (r.checks[k].flag && planted) found++; if (r.checks[k].flag && !planted) falseFlags++; }));
    const planted = rows.filter((r) => r.d.p.fault).length;
    document.getElementById("vd-checks").innerHTML = `<div class="label">Step 1 · Input checks on what the analyst received (${found} of ${planted} planted faults found, ${falseFlags} false flags in ${rows.length * CK.length - planted} clean checks)</div>
      <div class="tablewrap"><table><tr><th>Park</th>${CK.map(([, n]) => `<th>${n}</th>`).join("")}</tr>${rows.map((r) => `<tr><td><b>${r.d.p.id}</b><div class="small note">${esc(r.d.p.name)} · ${r.d.p.type} · ${r.d.p.n} × ${r.d.p.rated} MW</div>${r.d.p.fault ? `<div class="small" style="color:var(--bad)">planted: ${FAULT_TEXT[r.d.p.fault]}</div>` : ""}</td>${CK.map(([k]) => { const c = r.checks[k]; return `<td><span class="pill ${c.flag ? "bad" : "good"}">${c.flag ? "flag" : "ok"}</span><div class="small note">${esc(c.msg)}</div>${c.flag ? `<div class="small">${repair ? "repair: " + esc(c.fix) : '<span style="color:var(--warn)">not repaired</span>'}</div>` : ""}</td>`; }).join("")}</tr>`).join("")}</table></div>`;
    const sumOther = other.summary;
    document.getElementById("vd-stats").innerHTML = VERSIONS.map((n, v) => `<div class="card"><div class="label">${esc(n)}</div><div class="stat">${(100 * summary[v].mae).toFixed(1)}% <small>mean |error| per park</small></div><div class="note">Portfolio bias ${pct(summary[v].bias)} · parks with clean inputs ${(100 * summary[v].cleanMae).toFixed(1)}% · with repairs ${repair ? "off" : "on"}: ${(100 * sumOther[v].mae).toFixed(1)}%</div></div>`).join("");
    const gapIn = summary[2].mae - summary[1].mae;
    document.getElementById("vd-chart").innerHTML = `<div class="label">Step 2 · Re-estimate every park from pre-construction data, compare with metered production</div>${chart(rows)}
      <div class="callout${gapIn > 0.002 ? " warn" : ""}" style="margin-top:10px">Tuning the v2.0 wake model on the same parks it is judged on reports ${(100 * summary[1].mae).toFixed(1)}% mean error. Holding each park out of its own tuning gives ${(100 * summary[2].mae).toFixed(1)}%, the number to quote for a site that is not built yet.${repair ? "" : ` With faults left in, the tuned wake model absorbs them: error on the ${rows.filter((r) => !r.d.p.fault).length} parks with clean inputs goes from ${(100 * sumOther[2].cleanMae).toFixed(1)}% to ${(100 * summary[2].cleanMae).toFixed(1)}% (leave-one-out).`}</div>`;
    document.getElementById("vd-park").innerHTML = `<div class="tablewrap"><table><tr><th>Park</th><th>Metered, GWh</th>${VSHORT.map((n) => `<th>${n}<div class="small" style="text-transform:none;letter-spacing:0">wake · error</div></th>`).join("")}</tr>${rows.map((r) => `<tr><td><b>${r.d.p.id}</b> <span class="small note">${esc(r.d.p.name)}</span></td><td class="mono">${(r.actual / 1000).toFixed(1)}</td>${r.err.map((e, v) => `<td class="mono">${pct(r.wake[v]).replace("+", "")} · <span style="color:${Math.abs(e) > 0.05 ? "var(--bad)" : Math.abs(e) > 0.025 ? "var(--warn)" : "var(--good)"}">${pct(e)}</span></td>`).join("")}</tr>`).join("")}</table></div>
      <div class="small note" style="margin-top:6px">Wake loss used by each version (a negative value is the tuned regression extrapolating past what is physical). True wake losses in this synthetic set range from ${(100 * Math.min(...rows.map((r) => r.d.trueWake))).toFixed(1)}% to ${(100 * Math.max(...rows.map((r) => r.d.trueWake))).toFixed(1)}%.</div>`;
    const S = summary[sv].season;
    document.getElementById("vd-season").innerHTML = `<div class="label">Step 3 · Error by season, ${esc(VERSIONS[sv])}</div><div class="tablewrap"><table><tr><th>Season</th><th>Mean bias across parks</th><th>Mean |error|</th><th>Worst park</th></tr>${SEASONS.map((s, i) => { const w = rows.slice().sort((a, b) => Math.abs(b.season[i][sv]) - Math.abs(a.season[i][sv]))[0]; return `<tr><td>${s}</td><td class="mono">${pct(S[i].bias)}</td><td class="mono">${(100 * S[i].mae).toFixed(1)}%</td><td>${w.d.p.id} <span class="mono">${pct(w.season[i][sv])}</span></td></tr>`; }).join("")}</table></div><div class="small note" style="margin-top:6px">v1.0 fits one least-squares mast-to-reference line for the whole year; v2.0 fits a variance-ratio line per quarter.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    WORLD = PARKS.map(makePark);
    document.getElementById("vd-repair").onchange = render;
    document.getElementById("vd-ver").onchange = render;
    render();
  });
})();
