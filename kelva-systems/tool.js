/* Thermal storage model backtest (demo). A synthetic concrete storage unit, simulated hour by hour for six weeks:
   electric heaters charge it with hot air up to 590 °C, return air at 140 °C takes heat back out for a steam generator.
   The true block temperatures, stored energy and losses are known because the page sets them. Planted problems: a
   drifting thermocouple, a nine-hour logger gap during a night charge, a partly blocked air channel that makes
   charging uneven, and a cold, windy week that raises losses. Three state-of-charge models are rolled forward on
   the sensor data and scored against the true stored energy and against the heat actually delivered, day by day.
   All numbers are invented or simplified physics. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // Unit: 200 t of concrete at an assumed 0.9 kJ/(kg K) = 50 kWh per kelvin, as 2 air channels x 6 depths.
  const DAYS = 42, H = DAYS * 24, CH = 2, DEP = 6, C_TOT = 50, CN = C_TOT / (CH * DEP);
  const T_MAX = 590, T_RET = 140, E_MAX = C_TOT * (T_MAX - T_RET); // usable energy is counted above the 140 °C return air
  const UA = 0.06 / (CH * DEP), EPS = 0.5, MCP_MAX = 30;          // loss kW/K per node; per-node exchange effectiveness; fan limit kW/K
  const SENSORS = [["A1", 0, 0], ["A3", 0, 2], ["A5", 0, 4], ["B3", 1, 2]]; // channel, depth index from the hot-air inlet face
  const PLANTS = { drift: 0.15, gap: [15 * 24, 15 * 24 + 9], uneven: 22, cold: [29, 36], meter: 0.02 }; // K/day on A3; hours; from day; days [a, b); heat meter reads 2% low
  const DATE0 = Date.UTC(2026, 10, 2); // Mon 2 Nov 2026
  const dayName = (d) => new Date(DATE0 + d * 864e5).toUTCString().slice(0, 11).replace(",", "");

  function simulate() {
    const r = rng(42026); const T = Array.from({ length: CH }, () => Array(DEP).fill(300));
    const cloud = Array.from({ length: DAYS }, (_, d) => (d >= PLANTS.cold[0] && d < PLANTS.cold[1] ? 0.15 * r() : Math.pow(r(), 1.3)));
    const nightCut = Array.from({ length: DAYS }, () => r() < 0.15);
    const rows = [];
    const chain = (c, mcp, charging) => { // returns heat moved into (charge) or out of (discharge) each node of channel c
      const q = Array(DEP).fill(0); let Ta = charging ? T_MAX : T_RET;
      const order = charging ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
      for (const i of order) { const x = EPS * mcp * (charging ? Ta - T[c][i] : T[c][i] - Ta); q[i] = x; Ta += charging ? -x / mcp : x / mcp; }
      return q;
    };
    for (let h = 0; h < H; h++) {
      const d = Math.floor(h / 24), hr = h % 24, wkend = d % 7 >= 5;
      const f = d >= PLANTS.uneven ? [0.68, 0.32] : [0.5, 0.5];
      const cold = d >= PLANTS.cold[0] && d < PLANTS.cold[1];
      const amb = (cold ? -5 : 8) + (cold ? 3 : 4) * Math.sin((2 * Math.PI * (hr - 9)) / 24);
      const lossMult = cold ? 1.5 : 1;
      const avail = (hr < 5 ? (nightCut[d] ? 1000 : 2000) : 0) + (hr >= 10 && hr < 15 ? 2400 * cloud[d] : 0);
      const demand = !wkend && hr >= 6 && hr < 22 ? 750 : 300;
      // Charge: the controller trims heater power as the blocks approach 590 °C.
      let room = 0; T.forEach((row) => row.forEach((t) => (room += CN * Math.max(0, T_MAX - 2 - t))));
      let P = h === 0 ? 0 : Math.min(avail, 0.5 * room), spilled = 0; // heaters stay off in the first hour, so every model starts from an even block
      if (P > 0) for (let c = 0; c < CH; c++) {
        const Pc = P * f[c], mcp = Pc / Math.max(60, T_MAX - T[c][DEP - 1]), q = chain(c, mcp, true), sum = q.reduce((a, b) => a + b, 0);
        if (sum <= 1e-6) { spilled += Pc; continue; }
        let carry = 0;
        for (let i = 0; i < DEP; i++) { const add = (q[i] * Pc) / sum + carry; const cap = CN * (T_MAX - T[c][i]); const take = Math.min(add, Math.max(0, cap)); T[c][i] += take / CN; carry = add - take; }
        spilled += carry;
      }
      P -= spilled;
      // Discharge: find the air flow that meets demand, up to the fan limit.
      const deliv = (m) => { let s = 0; for (let c = 0; c < CH; c++) s += chain(c, m * f[c], false).reduce((a, b) => a + b, 0); return s; };
      let mcp = MCP_MAX; if (deliv(MCP_MAX) > demand) { let lo = 0, hi = MCP_MAX; for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (deliv(mid) > demand) hi = mid; else lo = mid; } mcp = hi; }
      let Q = 0; for (let c = 0; c < CH; c++) { const q = chain(c, mcp * f[c], false); q.forEach((x, i) => { T[c][i] -= x / CN; Q += x; }); }
      // Losses through the casing.
      let loss = 0; T.forEach((row) => row.forEach((t, i) => { const l = UA * lossMult * (t - amb); row[i] -= l / CN; loss += l; }));
      const E = T.flat().reduce((a, t) => a + CN * (t - T_RET), 0);
      const sens = SENSORS.map(([name, c, i]) => {
        if (h >= PLANTS.gap[0] && h < PLANTS.gap[1]) return null;
        if (r() < 0.01) return null; // scattered dropped readings
        return +(T[c][i] + (name === "A3" ? (PLANTS.drift * h) / 24 : 0) + 0.4 * gauss(r)).toFixed(1);
      });
      const Qm = +(Q * (1 - PLANTS.meter) * (1 + 0.01 * gauss(r))).toFixed(1); // what the heat meter logs
      rows.push({ h, d, hr, P: +P.toFixed(1), Q: +Q.toFixed(1), Qm, demand, amb: +amb.toFixed(1), loss, E, sens, Tmean: T.flat().reduce((a, b) => a + b, 0) / (CH * DEP), avail });
    }
    return rows;
  }
  const ROWS = simulate();

  // Models: each returns the estimated usable stored energy (kWh) at the end of every hour, using only sensor and meter data.
  const ffill = () => { const last = SENSORS.map((_, i) => ROWS.find((r) => r.sens[i] != null).sens[i]); return ROWS.map((r) => r.sens.map((v, i) => (v == null ? last[i] : (last[i] = v)))); };
  const FF = ffill();
  const sensorAvg = FF.map((s) => C_TOT * (s.reduce((a, b) => a + b, 0) / s.length - T_RET));
  const FIT = [7 * 24 - 1, 14 * 24 - 1]; // Sunday 23:00 to Sunday 23:00 in week 2: the block is near full and even at both ends
  function m1() { return { est: sensorAvg.slice(), lossAt: () => FIXED_LOSS }; }
  const FIXED_LOSS = (() => { let net = 0; for (let h = FIT[0] + 1; h <= FIT[1]; h++) net += ROWS[h].P - ROWS[h].Qm; return (net - (sensorAvg[FIT[1]] - sensorAvg[FIT[0]])) / (FIT[1] - FIT[0]); })();
  function m2() { const est = [sensorAvg[0]]; for (let h = 1; h < H; h++) est.push(est[h - 1] + ROWS[h].P - ROWS[h].Qm - FIXED_LOSS); return { est, lossAt: () => FIXED_LOSS }; }
  function m3(k, wB) {
    const sensE = (s) => C_TOT * ((1 - wB) * (s[0] + s[1] + s[2]) / 3 + wB * s[3] - T_RET);
    // Fit the loss coefficient on week 1 from the forward-filled weighted sensor estimate.
    let net = 0, dT = 0; for (let h = FIT[0] + 1; h <= FIT[1]; h++) { net += ROWS[h].P - ROWS[h].Qm; dT += sensE(FF[h]) / C_TOT + T_RET - ROWS[h].amb; }
    const ua = Math.max(0, (net - (sensE(FF[FIT[1]]) - sensE(FF[FIT[0]]))) / dT);
    const lossAt = (E, amb) => ua * (E / C_TOT + T_RET - amb);
    const est = [sensE(FF[0])];
    for (let h = 1; h < H; h++) {
      let e = est[h - 1] + ROWS[h].P - ROWS[h].Qm - lossAt(est[h - 1], ROWS[h].amb);
      const s = ROWS[h].sens; if (s.every((v) => v != null)) e += k * (sensE(s) - e);
      est.push(e);
    }
    return { est, lossAt, ua };
  }

  // Day-ahead promise: at 00:00 each day, roll a one-node energy model forward 24 h with the known charging plan and demand.
  function promise(E0, d, lossAt) {
    let E = E0, out = 0;
    for (let hr = 0; hr < 24; hr++) { const r = ROWS[d * 24 + hr]; E = Math.min(E_MAX, E + r.avail); const q = Math.min(r.demand, Math.max(0, E)); E -= q + lossAt(E, r.amb); out += q; }
    return out;
  }
  function backtest(model) {
    const err = model.est.map((e, h) => e - ROWS[h].E);
    const days = [];
    for (let d = 1; d < DAYS; d++) { const actual = ROWS.slice(d * 24, d * 24 + 24).reduce((a, r) => a + r.Q, 0); const p = promise(model.est[d * 24 - 1], d, model.lossAt); days.push({ d, actual, p, err: p - actual }); }
    const mae = (xs) => xs.reduce((a, b) => a + Math.abs(b), 0) / xs.length;
    const span = (a, b) => err.slice(a * 24, b * 24);
    return { err, days, socMae: mae(err), socMax: Math.max(...err.map(Math.abs)), endErr: err[H - 1],
      gapMax: Math.max(...err.slice(PLANTS.gap[0], PLANTS.gap[1]).map(Math.abs)), unevenMae: mae(span(PLANTS.uneven, PLANTS.cold[0])), coldMae: mae(span(PLANTS.cold[0], PLANTS.cold[1])), firstMae: mae(span(0, 14)),
      dayMae: mae(days.map((x) => x.err)), over: days.filter((x) => x.err > Math.max(200, 0.02 * x.actual)), overMWh: days.filter((x) => x.err > Math.max(200, 0.02 * x.actual)).reduce((a, x) => a + x.err, 0) };
  }
  const truthModel = { est: ROWS.map((r) => r.E), lossAt: (E, amb) => 0.06 * (E / C_TOT + T_RET - amb) };

  const COLORS = { "True stored energy": "#17181c", "Sensor average": "#c08a2c", "Energy balance, fixed loss": "#a15fb0", "Balance + loss model + sensor correction": "#2f5bea", "Promise fed the true energy": "#8b93a7" };
  function lineChart(series, opts) {
    const W = 660, Ht = opts.h || 250, L = 50, R = 10, Tp = 10, B = 26, n = opts.n;
    const all = Object.values(series).flat().filter((v) => v != null && isFinite(v)); const lo = opts.lo != null ? opts.lo : Math.min(...all), hi = opts.hi != null ? opts.hi : Math.max(...all);
    const x = (i) => L + (i / (n - 1)) * (W - L - R), y = (v) => Tp + (1 - (v - lo) / (hi - lo || 1)) * (Ht - Tp - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="${esc(opts.label)}">`;
    (opts.bands || []).forEach(([a, b, t, c]) => (s += `<rect x="${x(a)}" y="${Tp}" width="${Math.max(2, x(b) - x(a))}" height="${Ht - Tp - B}" fill="${c}"/><text x="${x(a) + 3}" y="${Tp + 11}" font-size="10" fill="#5d6170">${esc(t)}</text>`));
    for (let i = 0; i <= 4; i++) { const v = lo + ((hi - lo) * i) / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10.5" text-anchor="end" fill="#5d6170">${opts.fmt(v)}</text>`; }
    if (opts.zero && lo < 0 && hi > 0) s += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="#5d6170"/>`;
    (opts.ticks || []).forEach(([i, t]) => (s += `<text x="${x(i)}" y="${Ht - 8}" font-size="10.5" text-anchor="middle" fill="#5d6170">${esc(t)}</text>`));
    Object.entries(series).forEach(([name, ys]) => { let d = "", pen = false; ys.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(Math.max(lo, Math.min(hi, v))).toFixed(1)}`; pen = true; });
      s += `<path d="${d}" fill="none" stroke="${(opts.colors || COLORS)[name] || "#888"}" stroke-width="${name === "True stored energy" ? 2.4 : 1.5}"${opts.dash && opts.dash[name] ? ` stroke-dasharray="${opts.dash[name]}"` : ""}/>`; });
    return s + `</svg><div class="row small" style="gap:12px">${Object.keys(series).map((nm) => `<span><span style="display:inline-block;width:12px;height:3px;background:${(opts.colors || COLORS)[nm] || "#888"};vertical-align:middle"></span> ${esc(nm)}</span>`).join("")}</div>`;
  }

  let week = 2;
  function render() {
    const k = +document.getElementById("kvs-k").value, wB = +document.getElementById("kvs-wb").value;
    document.getElementById("kvs-k-v").textContent = k.toFixed(2); document.getElementById("kvs-wb-v").textContent = wB.toFixed(2);
    const models = { "Sensor average": m1(), "Energy balance, fixed loss": m2(), "Balance + loss model + sensor correction": m3(k, wB) };
    const res = Object.fromEntries(Object.entries(models).map(([n, m]) => [n, backtest(m)]));
    const ref = backtest(truthModel);
    const mwh = (v) => (v / 1000).toFixed(2);
    const bands = [[PLANTS.gap[0], PLANTS.gap[1], "gap", "#fbe7e5"], [PLANTS.uneven * 24, PLANTS.cold[0] * 24, "uneven charging", "#e8eefe"], [PLANTS.cold[0] * 24, PLANTS.cold[1] * 24, "cold, windy", "#fdf1d8"]];
    const ticks = [0, 7, 14, 21, 28, 35, 41].map((d) => [d * 24, dayName(d).slice(4)]);
    const every = (arr) => arr.filter((_, i) => i % 2 === 0); // plot every second hour to keep the SVG light
    const ser = { "True stored energy": every(ROWS.map((r) => r.E / 1000)) }; Object.entries(models).forEach(([n, m]) => (ser[n] = every(m.est.map((v) => v / 1000))));
    document.getElementById("kvs-soc").innerHTML = lineChart(ser, { n: H / 2, lo: Math.min(0, Math.floor(Math.min(...Object.values(ser).flat()))), zero: true, hi: Math.ceil(E_MAX / 1000) + 1, fmt: (v) => v.toFixed(0) + " MWh", label: "True and estimated stored energy", bands: bands.map(([a, b, t, c]) => [a / 2, b / 2, t, c]), ticks: ticks.map(([i, t]) => [i / 2, t]), h: 270 });
    const dser = {}; Object.entries(res).forEach(([n, r]) => (dser[n] = r.days.map((x) => x.err / 1000))); dser["Promise fed the true energy"] = ref.days.map((x) => x.err / 1000);
    document.getElementById("kvs-day").innerHTML = lineChart(dser, { n: DAYS - 1, fmt: (v) => (v > 0 ? "+" : "") + v.toFixed(1), zero: true, label: "Day-ahead promise minus heat delivered", dash: { "Promise fed the true energy": "4 3" },
      bands: [[PLANTS.uneven - 1, PLANTS.cold[0] - 1, "uneven charging", "#e8eefe"], [PLANTS.cold[0] - 1, PLANTS.cold[1] - 1, "cold, windy", "#fdf1d8"]], ticks: [1, 8, 15, 22, 29, 36, 41].map((d) => [d - 1, dayName(d).slice(4)]), h: 230 });
    const row = (n, r) => `<tr><td><b>${esc(n)}</b></td><td class="mono">${mwh(r.socMae)}</td><td class="mono">${mwh(r.socMax)}</td><td class="mono">${mwh(r.firstMae)}</td><td class="mono">${mwh(r.gapMax)}</td><td class="mono">${mwh(r.unevenMae)}</td><td class="mono">${mwh(r.coldMae)}</td><td class="mono">${mwh(r.dayMae)}</td><td class="mono"><span class="pill ${r.over.length ? "bad" : "good"}">${r.over.length}</span> ${r.over.length ? mwh(r.overMWh) + " MWh too much" : ""}</td></tr>`;
    const totalShort = ROWS.reduce((a, r) => a + Math.max(0, r.demand - r.Q), 0), shortDays = new Set(ROWS.filter((r) => r.demand - r.Q > 1).map((r) => r.d)).size;
    document.getElementById("kvs-table").innerHTML = `<div class="tablewrap"><table><tr><th>Model</th><th>Stored energy error, mean (MWh)</th><th>worst hour</th><th>days 1-14</th><th>worst in gap</th><th>uneven weeks</th><th>cold week</th><th>Day-ahead heat promise error, mean (MWh/day)</th><th>Days promised more than delivered</th></tr>
      ${Object.entries(res).map(([n, r]) => row(n, r)).join("")}${row("Promise fed the true energy (reference)", ref)}</table></div>
      <p class="note small" style="margin-top:8px">Over six weeks the unit had ${mwh(ROWS.reduce((a, r) => a + r.P, 0))} MWh of heater input and delivered ${mwh(ROWS.reduce((a, r) => a + r.Q, 0))} MWh; demand went unmet by ${mwh(totalShort)} MWh on ${shortDays} days, and casing losses were ${mwh(ROWS.reduce((a, r) => a + r.loss, 0))} MWh. A day counts as over-promised when the promise beats delivery by more than 2% and 0.2 MWh. The model with sensor correction fitted a loss coefficient of ${(models["Balance + loss model + sensor correction"].ua * 1000).toFixed(1)} W/K (true: 60 W/K, ×1.5 in the cold week).</p>`;
    const dropped = ROWS.reduce((a, r) => a + (r.h >= PLANTS.gap[0] && r.h < PLANTS.gap[1] ? 0 : r.sens.filter((v) => v == null).length), 0);
    const gapIn = ROWS.slice(PLANTS.gap[0], PLANTS.gap[1]).reduce((a, r) => a + r.P, 0);
    document.getElementById("kvs-plants").innerHTML = `<div class="tablewrap"><table><tr><th>Planted problem</th><th>When</th><th>What the data shows</th></tr>
      <tr><td>Thermocouple drift</td><td>whole run</td><td class="small">A3 reads ${PLANTS.drift} K a day high, ${(PLANTS.drift * DAYS).toFixed(1)} K by the last day. On its own that moves a four-sensor average by about ${mwh((C_TOT * PLANTS.drift * DAYS) / SENSORS.length)} MWh.</td></tr>
      <tr><td>Logger gap during a charge</td><td>${dayName(PLANTS.gap[0] / 24)} 00:00 to 09:00</td><td class="small">No block readings for 9 hours while the heaters put in ${mwh(gapIn)} MWh. Heater and heat meters keep logging.</td></tr>
      <tr><td>Scattered dropped readings</td><td>whole run</td><td class="small">${dropped} of ${H * SENSORS.length} sensor readings missing outside the gap.</td></tr>
      <tr><td>Uneven charging</td><td>from ${dayName(PLANTS.uneven)}</td><td class="small">A partly blocked channel: channel B gets 32% of the air instead of 50%, and only one of the four sensors (B3) is in channel B.</td></tr>
      <tr><td>Heat meter error</td><td>whole run</td><td class="small">The meter on the heat delivered reads ${PLANTS.meter * 100}% low with 1% noise: ${mwh(ROWS.reduce((a, r) => a + r.Q - r.Qm, 0))} MWh unaccounted over six weeks, which an energy balance books as heat still in the block. Heater input is metered exactly.</td></tr>
      <tr><td>Changing ambient losses</td><td>${dayName(PLANTS.cold[0])} to ${dayName(PLANTS.cold[1] - 1)}</td><td class="small">Outside about -5 °C instead of 8 °C, casing losses ×1.5 for wind and rain, and little midday charging, so the unit runs short.</td></tr></table></div>`;
    renderWeek();
    return { res, ref };
  }
  function renderWeek() {
    document.getElementById("kvs-wtabs").innerHTML = Array.from({ length: 6 }, (_, w) => `<button class="${w === week ? "on" : ""}" data-w="${w}">Week ${w + 1}</button>`).join("");
    document.querySelectorAll("#kvs-wtabs button").forEach((b) => (b.onclick = () => { week = +b.dataset.w; renderWeek(); }));
    const rs = ROWS.slice(week * 168, week * 168 + 168);
    const ser = {}; SENSORS.forEach(([n], i) => (ser[n] = rs.map((r) => r.sens[i]))); ser["True mean block temperature"] = rs.map((r) => r.Tmean);
    const cols = { A1: "#b3261e", A3: "#c08a2c", A5: "#1f7a4d", B3: "#2f5bea", "True mean block temperature": "#17181c" };
    const g0 = week * 168;
    const bands = [];
    if (PLANTS.gap[0] >= g0 && PLANTS.gap[0] < g0 + 168) bands.push([PLANTS.gap[0] - g0, PLANTS.gap[1] - g0, "logger gap", "#fbe7e5"]);
    const tempChart = lineChart(ser, { n: 168, lo: 100, hi: 620, fmt: (v) => v.toFixed(0) + " °C", label: "Block sensor readings for one week", colors: cols, bands, ticks: Array.from({ length: 7 }, (_, d) => [d * 24, dayName(week * 7 + d).slice(0, 3)]), h: 220 });
    const pw = lineChart({ "Heater power": rs.map((r) => r.P / 1000), "Heat delivered": rs.map((r) => r.Q / 1000) }, { n: 168, lo: 0, hi: 2.6, fmt: (v) => v.toFixed(1) + " MW", label: "Heater power and heat delivered", colors: { "Heater power": "#b3261e", "Heat delivered": "#1f7a4d" }, ticks: Array.from({ length: 7 }, (_, d) => [d * 24, dayName(week * 7 + d).slice(0, 3)]), h: 150 });
    const ex = rs.find((r) => r.hr === 3 && r.P > 0 && r.sens.every((v) => v != null)) || rs[3];
    document.getElementById("kvs-week").innerHTML = `${tempChart}<div style="margin-top:8px">${pw}</div><p class="small note">Sample log row, ${dayName(ex.d)} 03:00: heater ${(ex.P / 1000).toFixed(2)} MW, heat meter ${(ex.Qm / 1000).toFixed(2)} MW (true ${(ex.Q / 1000).toFixed(2)}), outside ${ex.amb} °C, block sensors ${SENSORS.map(([n], i) => `${n} ${ex.sens[i] == null ? "missing" : ex.sens[i] + " °C"}`).join(", ")}. True stored energy ${(ex.E / 1000).toFixed(2)} MWh.</p>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    ["kvs-k", "kvs-wb"].forEach((id) => (document.getElementById(id).oninput = render));
    render();
  });
})();
