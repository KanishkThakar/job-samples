/* Depot load sizing backtest (demo). Builds two years of hourly depot load from synthetic fleet schedules (arrivals,
   dwell, energy per truck, season, fleet growth, warehouse base load), then replays four sizing methods month by month.
   Each method may only use data available a set number of months before the target month. For each month it sets a grid
   connection and an optional battery (BESS); the replay counts hours above the connection limit and the unused capacity.
   Every depot, truck and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MNAME = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MONTHS = 24, HIST_MIN = 6;
  const M_START = [0]; for (let m = 0; m < MONTHS; m++) M_START.push(M_START[m] + MDAYS[m % 12]);
  const DAYS = M_START[MONTHS];
  const monthOfDay = new Int16Array(DAYS); for (let m = 0; m < MONTHS; m++) for (let d = M_START[m]; d < M_START[m + 1]; d++) monthOfDay[d] = m;
  const mLabel = (m) => `Y${1 + Math.floor(m / 12)} ${MNAME[m % 12]}`;
  // Synthetic engineering assumptions, stated on the page: 1.25 kWh/km, one 150 kW DC charger per truck, usable pack 480 kWh.
  const KWH_PER_KM = 1.25, CHARGER_KW = 150, PACK_KWH = 480;
  const season = (m) => 1 + 0.1 * Math.cos((2 * Math.PI * (m % 12)) / 12); // energy per km: +10% in January, -10% in July

  const DEPOTS = {
    plan: { name: "Depot Orvelle: the fleet follows the plan", seed: 11, baseKw: 120, start: 16, planStep: 1, actual: (m) => 16 + m, cold: null },
    growth: { name: "Depot Brannick: the fleet grows faster than planned", seed: 23, baseKw: 110, start: 16, planStep: 1, actual: (m) => 16 + m + (m > 7 ? 1.5 * (m - 7) : 0), cold: null },
    cold: { name: "Depot Selvaux: a cold week in the second January", seed: 37, baseKw: 160, start: 28, planStep: 0.5, actual: (m) => 28 + 0.5 * m, cold: { from: M_START[12] + 9, to: M_START[12] + 17, energy: 1.35, base: 1.3 } },
  };
  const fleetAt = (D, m) => Math.round(D.actual(m));
  const planAt = (D, m) => Math.round(D.start + D.planStep * m); // the fleet plan given at the start; never revised

  function addPower(arr, t0, t1, p) { for (let h = Math.floor(t0); h < Math.ceil(t1) && h < arr.length; h++) { const ov = Math.min(t1, h + 1) - Math.max(t0, h); if (ov > 0) arr[h] += p * ov; } }

  // Two years of sessions and hourly load. mode "immediate": charge at full power from plug-in; "spread": constant power over the dwell.
  function buildDepot(key, mode) {
    const D = DEPOTS[key]; const r = rng(D.seed); const maxFleet = fleetAt(D, MONTHS - 1);
    const trucks = Array.from({ length: maxFleet }, () => { const u = r(); return { km: 150 + 170 * r(), arr: u < 0.7 ? 17.5 : u < 0.85 ? 13 : 21.5 }; });
    const charge = new Float64Array(DAYS * 24), base = new Float64Array(DAYS * 24); const sessions = [];
    const isCold = (d) => D.cold && d >= D.cold.from && d <= D.cold.to;
    for (let d = 0; d < DAYS; d++) {
      const m = monthOfDay[d], dow = d % 7; // day 0 is a Monday; Sunday (6) has no operations
      for (let hd = 0; hd < 24; hd++) {
        const work = dow < 6 && hd >= 7 && hd < 19;
        base[d * 24 + hd] = D.baseKw * (work ? 1 : 0.45) * (1 + 0.15 * Math.cos((2 * Math.PI * (m % 12)) / 12)) * (isCold(d) ? D.cold.base : 1) * (1 + 0.05 * gauss(r));
      }
      if (dow === 6) continue;
      const nxt = dow === 5 ? d + 2 : d + 1; if (nxt >= DAYS) continue;
      const n = fleetAt(D, m);
      for (let i = 0; i < n; i++) {
        const T = trucks[i]; const a = d * 24 + clamp(T.arr + 0.9 * gauss(r), T.arr - 2.5, T.arr + 2.5);
        const dep = nxt * 24 + clamp(4.75 + 0.5 * gauss(r), 3, 6.5);
        const km = T.km * clamp(1 + 0.12 * gauss(r), 0.6, 1.4);
        const e = Math.min(PACK_KWH, km * KWH_PER_KM * season(m) * (isCold(d) ? D.cold.energy : 1));
        const dwell = dep - a;
        if (mode === "spread") addPower(charge, a, dep, e / dwell); else addPower(charge, a, a + e / CHARGER_KW, CHARGER_KW);
        sessions.push({ m, e, dwell });
      }
    }
    // Monthly facts, the only thing sizing methods may look at (and only for months already closed).
    const stats = [];
    for (let m = 0; m < MONTHS; m++) {
      let peak = 0, peakCh = 0, basePk = 0, dayMaxSum = 0, days = 0;
      for (let d = M_START[m]; d < M_START[m + 1]; d++) {
        let dm = 0;
        for (let hd = 0; hd < 24; hd++) { const h = d * 24 + hd; const tot = charge[h] + base[h]; if (tot > peak) peak = tot; if (charge[h] > peakCh) peakCh = charge[h]; if (base[h] > basePk) basePk = base[h]; if (base[h] > dm) dm = base[h]; }
        dayMaxSum += dm; days++;
      }
      const ss = sessions.filter((s) => s.m === m);
      stats.push({ m, peak, peakCh, basePk, baseDayMax: dayMaxSum / days, n: ss.length, meanE: ss.reduce((a, s) => a + s.e, 0) / ss.length, meanDwell: ss.reduce((a, s) => a + s.dwell, 0) / ss.length, fleet: fleetAt(D, m), plan: planAt(D, m) });
    }
    return { D, charge, base, stats, sessions: sessions.length };
  }

  // Sizing methods. Each gets the closed months stats[0..o] and the target month m, and returns a forecast peak in kW.
  const last = (S, o, k) => S.slice(Math.max(0, o - k + 1), o + 1);
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const METHODS = {
    "Average shift (baseline)": (S, o, m, D) => { const w = last(S, o, 3); const n = w.reduce((a, s) => a + s.n, 0); const e = w.reduce((a, s) => a + s.meanE * s.n, 0) / n, dw = w.reduce((a, s) => a + s.meanDwell * s.n, 0) / n; return mean(w.map((s) => s.baseDayMax)) + planAt(D, m) * (e / dw); },
    "Last peak + 15%": (S, o) => 1.15 * Math.max(...last(S, o, 3).map((s) => s.peak)),
    "Peak per truck × plan": (S, o, m, D) => { const w = last(S, o, 3); return Math.max(...w.map((s) => s.basePk)) + Math.max(...w.map((s) => s.peakCh / s.fleet)) * planAt(D, m); },
    "Fleet trend × last-year season + 10%": (S, o, m, D) => {
      const w = last(S, o, 3), w6 = last(S, o, 6);
      const xs = w6.map((s) => s.m), ys = w6.map((s) => s.fleet), xm = mean(xs), ym = mean(ys);
      const slope = xs.reduce((a, x, i) => a + (x - xm) * (ys[i] - ym), 0) / xs.reduce((a, x) => a + (x - xm) ** 2, 0);
      const fleet = Math.max(planAt(D, m), ym + slope * (m - xm));
      let sE = 1, sB = 1; // last-year season: target month a year ago against the same reference window a year ago
      if (o >= 14) { const ref = w.map((s) => S[s.m - 12]); sE = S[m - 12].meanE / mean(ref.map((s) => s.meanE)); sB = S[m - 12].basePk / mean(ref.map((s) => s.basePk)); }
      return 1.1 * (Math.max(...w.map((s) => s.basePk)) * sB + Math.max(...w.map((s) => s.peakCh / s.fleet)) * fleet * sE);
    },
  };
  const BASELINE = "Average shift (baseline)";

  // Replay one month hour by hour with connection G and a battery (power pb, energy eb, starts full, 92% charge efficiency).
  // The battery recharges from spare connection headroom. Unused capacity = connection never needed (ignoring recharge,
  // which can move to any quiet hour) plus battery power never called on.
  function replay(dep, m, G, pb, eb) {
    let soc = eb, above = 0, kwhAbove = 0, maxNet = 0, maxDis = 0;
    for (let h = M_START[m] * 24; h < M_START[m + 1] * 24; h++) {
      const L = dep.charge[h] + dep.base[h]; let net = L;
      if (L > G) { const d = Math.min(L - G, pb, soc); soc -= d; net = L - d; if (d > maxDis) maxDis = d; if (net > G + 1e-6) { above++; kwhAbove += net - G; } }
      else { const c = Math.min(G - L, pb, (eb - soc) / 0.92); soc += c * 0.92; }
      if (net > maxNet) maxNet = net;
    }
    return { above, kwhAbove, unused: Math.max(0, G - maxNet) + Math.max(0, pb - maxDis) };
  }

  function backtest(dep, lead, share, dur) {
    const res = {};
    for (const [name, f] of Object.entries(METHODS)) {
      const rows = [];
      for (let m = HIST_MIN - 1 + lead; m < MONTHS; m++) {
        const o = m - lead; const fc = f(dep.stats, o, m, dep.D); const act = dep.stats[m].peak;
        const G = (1 - share) * fc, pb = share * fc, eb = pb * dur; const rp = replay(dep, m, G, pb, eb);
        rows.push({ m, o, fc, act, err: (fc - act) / act, G, pb, eb, ...rp });
      }
      res[name] = { rows, mape: mean(rows.map((r) => Math.abs(r.err))), bias: mean(rows.map((r) => r.err)), hours: rows.reduce((a, r) => a + r.above, 0), months: rows.filter((r) => r.above > 0).length, kwh: rows.reduce((a, r) => a + r.kwhAbove, 0), unused: mean(rows.map((r) => r.unused)), unusedPct: mean(rows.map((r) => r.unused / (r.G + r.pb))) };
    }
    return res;
  }

  const COLORS = ["#8b93a7", "#c08a2c", "#5a9b78", "#2f5bea"];
  function chart(res, dep) {
    const names = Object.keys(res); const rows0 = res[names[0]].rows; const W = 680, Ht = 270, L = 52, B = 30, T = 12, R = 12;
    const all = names.flatMap((n) => res[n].rows.map((r) => r.fc)).concat(rows0.map((r) => r.act)); const hi = Math.max(...all) * 1.06, lo = 0;
    const x = (i) => L + (i / Math.max(1, rows0.length - 1)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Actual monthly peak and each method's forecast peak">`;
    for (let i = 0; i <= 4; i++) { const v = lo + ((hi - lo) * i) / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${Math.round(v)}</text>`; }
    rows0.forEach((r, i) => { if (i % 2 === 0 || i === rows0.length - 1) s += `<text x="${x(i)}" y="${Ht - 10}" font-size="10.5" text-anchor="middle" fill="#5d6170">${mLabel(r.m)}</text>`; });
    names.forEach((n, k) => { const d = res[n].rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(r.fc).toFixed(1)}`).join(""); s += `<path d="${d}" fill="none" stroke="${COLORS[k]}" stroke-width="1.8" stroke-dasharray="${k === 0 ? "5 4" : ""}"/>`; });
    s += `<path d="${rows0.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(r.act).toFixed(1)}`).join("")}" fill="none" stroke="#17181c" stroke-width="3"/>`;
    s += `<text x="${L + 4}" y="${T + 10}" font-size="11" fill="#5d6170">kW</text></svg>`;
    return s + `<div class="row small" style="gap:14px"><span><span style="display:inline-block;width:14px;height:3px;background:#17181c;vertical-align:middle"></span> actual monthly peak</span>${names.map((n, k) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[k]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}</div>`;
  }

  const cache = {};
  const get = (key, mode) => (cache[key + mode] = cache[key + mode] || buildDepot(key, mode));
  const $ = (id) => document.getElementById(id);
  const pct = (v, sign) => `${sign && v > 0 ? "+" : ""}${(100 * v).toFixed(1)}%`;

  function render() {
    const key = $("de-depot").value, mode = $("de-mode").value, lead = +$("de-lead").value, share = +$("de-share").value / 100, dur = +$("de-dur").value;
    $("de-lead-v").textContent = lead; $("de-share-v").textContent = Math.round(share * 100); $("de-dur-v").textContent = dur;
    const dep = get(key, mode); const res = backtest(dep, lead, share, dur); const b = res[BASELINE]; const names = Object.keys(res);
    const first = res[BASELINE].rows[0], lastR = res[BASELINE].rows[res[BASELINE].rows.length - 1];
    if (!$("de-detail").options.length) { $("de-detail").innerHTML = names.map((n) => `<option>${esc(n)}</option>`).join(""); $("de-detail").value = names[names.length - 1]; }
    const det = res[$("de-detail").value] ? $("de-detail").value : names[names.length - 1];
    const delta = (v, ref, unit, better) => { const d = v - ref; if (Math.abs(d) < 1e-9) return `<span class="note">same</span>`; const good = better === "lower" ? d < 0 : d > 0; return `<span class="pill ${good ? "good" : "bad"}">${d > 0 ? "+" : ""}${unit === "h" ? Math.round(d) + " h" : Math.round(d) + " kW"}</span>`; };
    $("de-out").innerHTML = `
      <div class="note" style="margin:4px 0 12px">${esc(dep.D.name)}. Fleet ${dep.stats[0].fleet} trucks in ${mLabel(0)}, ${dep.stats[MONTHS - 1].fleet} in ${mLabel(MONTHS - 1)} (plan said ${dep.stats[MONTHS - 1].plan}); ${dep.sessions.toLocaleString("en")} charging sessions. Scored months: ${mLabel(first.m)} to ${mLabel(lastR.m)} (${b.rows.length}), each sized with data up to ${lead} month${lead > 1 ? "s" : ""} earlier.</div>
      <div class="tablewrap"><table><tr><th>Sizing method</th><th>Peak error (mean abs)</th><th>Bias</th><th>Hours above limit</th><th>Months with overage</th><th>kWh above limit</th><th>Unused capacity (avg)</th><th>vs baseline</th></tr>
      ${names.map((n) => { const R = res[n]; return `<tr${n === det ? ' style="background:var(--accent-soft)"' : ""}><td>${esc(n)}</td><td class="mono">${pct(R.mape)}</td><td class="mono">${pct(R.bias, true)}</td><td class="mono">${R.hours}</td><td class="mono">${R.months}/${R.rows.length}</td><td class="mono">${Math.round(R.kwh).toLocaleString("en")}</td><td class="mono">${Math.round(R.unused)} kW <span class="note">(${pct(R.unusedPct)})</span></td><td>${n === BASELINE ? '<span class="note">baseline</span>' : `${delta(R.hours, b.hours, "h", "lower")} ${delta(R.unused, b.unused, "kW", "lower")}`}</td></tr>`; }).join("")}</table></div>
      <div class="card" style="margin-top:14px"><div class="label">Forecast peak by method vs the actual monthly peak (before the battery)</div>${chart(res, dep)}</div>
      <div class="card" style="margin-top:14px"><div class="label">Month by month: ${esc(det)}</div><div class="tablewrap" style="border:0"><table><tr><th>Month</th><th>Data up to</th><th>Fleet (plan)</th><th>Actual peak</th><th>Forecast peak</th><th>Error</th><th>Connection</th><th>BESS</th><th>Hours above</th><th>Unused</th></tr>
      ${res[det].rows.map((r) => `<tr><td>${mLabel(r.m)}</td><td class="note">${mLabel(r.o)}</td><td class="mono">${dep.stats[r.m].fleet} (${dep.stats[r.m].plan})</td><td class="mono">${Math.round(r.act)} kW</td><td class="mono">${Math.round(r.fc)} kW</td><td><span class="pill ${Math.abs(r.err) < 0.1 ? "good" : r.err < 0 ? "bad" : "warn"}">${pct(r.err, true)}</span></td><td class="mono">${Math.round(r.G)} kW</td><td class="mono small">${r.pb ? `${Math.round(r.pb)} kW / ${Math.round(r.eb)} kWh` : "none"}</td><td class="mono">${r.above ? `<span class="pill bad">${r.above}</span>` : "0"}</td><td class="mono">${Math.round(r.unused)} kW</td></tr>`).join("")}</table></div></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("de-depot").innerHTML = Object.entries(DEPOTS).map(([k, D]) => `<option value="${k}">${esc(D.name)}</option>`).join("");
    ["de-depot", "de-mode", "de-lead", "de-share", "de-dur", "de-detail"].forEach((id) => ($(id).oninput = render));
    render();
  });
})();
