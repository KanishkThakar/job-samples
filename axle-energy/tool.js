/* Flexibility baseline backtest (demo). A synthetic year (1 Oct 2026 to 29 Sep 2027) of half-hourly import for eight
   EVs, eight heat pumps and eight home batteries, with turn-down events at 17:00 to 19:00 on dispatch days. Because the
   data is synthetic, the counterfactual (what each device would have done without the dispatch) is known, so each
   baseline method can be scored twice: on non-event days, as a real settlement team can, and on event days against
   the flex that was really delivered. Methods: same day last week, a rolling 10-day average, the rolling average with an
   in-day adjustment (cap tuned walk-forward or, to show the leak, on the scored month itself) and an asset-aware model
   (temperature regression for heat pumps, a replay of unmanaged charging from the plug-in time for EVs, a replay of
   self-consumption from the 13:00 state of charge for batteries). Every number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  const sum = (a, s, e) => { let x = 0; for (let i = s; i < e; i++) x += a[i]; return x; };

  // ---------- Calendar ----------
  const ND = 364, HH = 48, WS = 34, WE = 38, AS = 27, AE = 33; // event window 17:00-19:00; adjustment window 13:30-16:30
  const T0 = Date.UTC(2026, 9, 1);
  const date = (d) => new Date(T0 + d * 864e5);
  const fmt = (d) => { const x = date(d); return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][x.getUTCDay()]} ${x.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][x.getUTCMonth()]} ${x.getUTCFullYear()}`; };
  const weekday = (d) => { const w = date(d).getUTCDay(); return w >= 1 && w <= 5; };
  const monthIdx = (d) => { const x = date(d); return (x.getUTCFullYear() - 2026) * 12 + x.getUTCMonth() - 9; }; // 0 = Oct 2026
  const SEASONS = ["Autumn", "Winter", "Spring", "Summer"];
  const season = (d) => { const m = date(d).getUTCMonth(); return m >= 8 && m <= 10 ? 0 : m === 11 || m <= 1 ? 1 : m <= 4 ? 2 : 3; };
  const doy = (d) => Math.floor((T0 + d * 864e5 - Date.UTC(date(d).getUTCFullYear(), 0, 1)) / 864e5);
  const SNAP = [123, 131]; // cold snap 1 to 8 Feb 2027
  const hhm = (h) => `${String(Math.floor(h / 2)).padStart(2, "0")}:${h % 2 ? "30" : "00"}`;

  // ---------- Weather and dispatch days ----------
  const r0 = rng(77), TEMP = []; let ar = 0;
  for (let d = 0; d < ND; d++) {
    ar = 0.8 * ar + 1.6 * gauss(r0);
    const snap = d >= SNAP[0] && d < SNAP[1] ? -7.5 : 0;
    const tm = 10.5 - 7 * Math.cos((2 * Math.PI * (doy(d) - 20)) / 365) + ar + snap;
    TEMP.push(Array.from({ length: HH }, (_, h) => tm + 3 * Math.cos((2 * Math.PI * (h / 2 - 15)) / 24)));
  }
  const EVENT = Array.from({ length: ND }, (_, d) => { if (!weekday(d)) return false; if (d >= SNAP[0] && d < SNAP[1]) return true; const m = date(d).getUTCMonth(); return r0() < (m === 10 || m === 11 || m <= 1 ? 0.35 : m === 9 || m === 2 ? 0.2 : 0.08); });

  // ---------- Devices: counterfactual (cf) and actual (act) import in kW per half-hour ----------
  function heatPump(i) {
    const r = rng(100 + i), UA = 0.16 + 0.08 * r(), pre = i % 2 === 0, cf = [], act = [];
    for (let d = 0; d < ND; d++) {
      const c = new Float64Array(HH), occ = 1 + 0.12 * gauss(r), dhw = Math.floor(48 * r()); // daily occupancy factor; one hot-water cycle at a random time
      for (let h = 0; h < HH; h++) {
        const T = TEMP[d][h], set = h >= 12 && h < 46 ? 20.5 : 17, cop = Math.max(1.8, 2.3 + 0.075 * (T + 5));
        c[h] = Math.min(4.2, Math.max(0, (UA * (set - T) * occ * (h >= 12 && h < 16 ? 1.3 : 1)) / cop) * (1 + 0.1 * gauss(r)) + 0.05 + (h >= dhw && h < dhw + 2 ? 1.2 : 0));
      }
      const a = Float64Array.from(c);
      if (EVENT[d]) for (let h = 30; h < 42; h++) a[h] = h < WS ? (pre ? Math.min(4.5, c[h] * 1.4) : c[h]) : h < WE ? c[h] * 0.25 : c[h] * 1.3;
      cf.push(c); act.push(a);
    }
    return { type: "Heat pump", id: `HP${i + 1}`, note: pre ? "pre-heats 15:00 to 17:00 before events" : "no pre-heat", cf, act, pre };
  }
  function ev(i) {
    const r = rng(200 + i), mean = 34 + Math.floor(6 * r()), kw = 6.6 + 0.8 * r(), cf = [], act = [], plug = [], kwh = [];
    for (let d = 0; d < ND; d++) {
      const c = new Float64Array(HH), plugged = r() < (weekday(d) ? 0.8 : 0.55), need = 5 + 13 * r();
      let p = -1;
      if (plugged) { p = Math.max(28, Math.min(46, Math.round(mean + 1.6 * gauss(r)))); let left = need; for (let h = p; h < HH && left > 0; h++) { const e = Math.min(left, kw / 2); c[h] = e * 2; left -= e; } }
      const a = Float64Array.from(c);
      if (EVENT[d] && plugged && p < WE) { a.fill(0, p); let left = need; for (let h = p; h < HH && left > 0; h++) { if (h >= WS && h < WE) continue; const e = Math.min(left, kw / 2); a[h] = e * 2; left -= e; } }
      cf.push(c); act.push(a); plug.push(p); kwh.push(sum(a, 0, HH) / 2);
    }
    return { type: "EV", id: `EV${i + 1}`, note: `usually plugs in around ${hhm(mean)}`, cf, act, plug, kwh };
  }
  function battery(i) {
    const r = rng(300 + i), kwp = 3.5 + 1.5 * r(), cap = 9.5 + 4 * r(), P = 5, minS = 0.1 * cap, eta = 0.95, cf = [], act = [], pv = [], load = [], soc13 = [];
    let soc = 0.5 * cap;
    const step = (s, l, g, h, mode) => { // returns [import kW, new soc]; mode: self | precharge | export
      if (mode === "precharge") { const e = Math.min(1.5, (cap - s) / eta); return [l - g + e * 2, s + e * eta]; }
      if (mode === "export") { const e = Math.min(P / 2, (s - minS) * eta); return [l - g - e * 2, s - e / eta]; }
      const net = l - g;
      if (net < 0) { const e = Math.min(-net / 2, P / 2, (cap - s) / eta); return [(net + e * 2), s + e * eta]; }
      const e = Math.min(net / 2, P / 2, (s - minS) * eta); return [net - e * 2, s - e / eta];
    };
    for (let d = 0; d < ND; d++) {
      const dl = 12 + 4.3 * Math.cos((2 * Math.PI * (doy(d) - 172)) / 365), rise = 13 - dl / 2, amp = kwp * (0.45 + 0.35 * Math.cos((2 * Math.PI * (doy(d) - 172)) / 365)), cloud = 0.25 + 0.75 * r();
      const g = new Float64Array(HH), l = new Float64Array(HH);
      for (let h = 0; h < HH; h++) {
        const hr = h / 2 + 0.25; g[h] = hr > rise && hr < rise + dl ? amp * cloud * Math.sin((Math.PI * (hr - rise)) / dl) : 0;
        l[h] = (0.35 + (h >= 14 && h < 18 ? 0.6 : 0) + (h >= 34 && h < 44 ? 1.1 : 0)) * (1 + 0.012 * Math.max(0, 15 - TEMP[d][h])) * (1 + 0.15 * gauss(r));
      }
      const c = new Float64Array(HH), a = new Float64Array(HH); let sc = soc, sa = soc;
      for (let h = 0; h < HH; h++) {
        if (h === 26) soc13.push(sa);
        let x; [x, sc] = step(sc, l[h], g[h], h, "self"); c[h] = x;
        const mode = EVENT[d] && h >= 28 && h < WS ? "precharge" : EVENT[d] && h >= WS && h < WE ? "export" : "self";
        [x, sa] = step(sa, l[h], g[h], h, mode); a[h] = x;
      }
      soc = sa; cf.push(c); act.push(a); pv.push(g); load.push(l);
    }
    return { type: "Battery", id: `BT${i + 1}`, note: `${cap.toFixed(1)} kWh, ${kwp.toFixed(1)} kWp solar; charges from the grid 14:00 to 17:00 before events`, cf, act, pv, load, soc13, cap, minS, P, kwp };
  }
  const DEV = [...Array.from({ length: 8 }, (_, i) => ev(i)), ...Array.from({ length: 8 }, (_, i) => heatPump(i)), ...Array.from({ length: 8 }, (_, i) => battery(i))];
  const TYPES = ["EV", "Heat pump", "Battery"];

  // ---------- Baseline methods: a profile for day d using only past days (and day d's own telemetry before settlement) ----------
  const eligible = (x, d, sameType) => { const out = []; for (let k = d - 1; k >= Math.max(0, d - 60) && out.length < 40; k--) if (!EVENT[k] && (!sameType || weekday(k) === weekday(d))) out.push(k); return out; };
  function sdlw(x, d) { for (let w = 1; w <= 5; w++) if (d - 7 * w >= 0 && !EVENT[d - 7 * w]) return x.act[d - 7 * w]; return null; }
  const avg10 = (x, d) => avgN(x, d, 10);
  function avgN(x, d, n) { const ks = eligible(x, d, true).slice(0, n); if (ks.length < Math.min(5, n)) return null; const p = new Float64Array(HH); for (const k of ks) for (let h = 0; h < HH; h++) p[h] += x.act[k][h] / ks.length; return p; }
  function adjusted(x, d, capFrac, base) {
    base = base || avg10(x, d); if (!base) return null;
    const delta = (sum(x.act[d], AS, AE) - sum(base, AS, AE)) / (AE - AS), scale = Math.max(0.2, (sum(base, AS, AE) + sum(base, WS, WE)) / (AE - AS + WE - WS));
    const lim = capFrac * scale, dd = Math.max(-lim, Math.min(lim, delta));
    return base.map((v, h) => (h >= AS ? v + dd : x.act[d][h]));
  }
  function model(x, d) {
    if (x.type === "Heat pump") { // per half-hour: import = a + b * temperature, fitted on the last 28 non-event days
      const ks = eligible(x, d, false).slice(0, 28); if (ks.length < 10) return null;
      return Float64Array.from({ length: HH }, (_, h) => { const X = ks.map((k) => TEMP[k][h]), Y = ks.map((k) => x.act[k][h]), mx = X.reduce((a, b) => a + b) / X.length, my = Y.reduce((a, b) => a + b) / Y.length; let sxy = 0, sxx = 0; X.forEach((v, j) => { sxy += (v - mx) * (Y[j] - my); sxx += (v - mx) ** 2; }); const b = sxx ? sxy / sxx : 0; return Math.max(0, my + b * (TEMP[d][h] - mx)); });
    }
    if (x.type === "EV") { // unmanaged charging at a nominal 7.2 kW from the observed plug-in, for the energy the session delivered
      const p = new Float64Array(HH); if (x.plug[d] < 0) return p; let left = x.kwh[d];
      for (let h = x.plug[d]; h < HH && left > 1e-9; h++) { const e = Math.min(left, 3.6); p[h] = e * 2; left -= e; }
      return p;
    }
    // Battery: replay self-consumption from the 13:00 state of charge on the day's metered load and solar (assumes no losses)
    const p = Float64Array.from(x.act[d]); let s = x.soc13[d];
    for (let h = 26; h < HH; h++) { const net = x.load[d][h] - x.pv[d][h]; const e = net < 0 ? Math.min(-net / 2, x.P / 2, x.cap - s) : -Math.min(net / 2, x.P / 2, s - x.minS); p[h] = net + (net < 0 ? e * 2 : e * 2); s += e; }
    return p;
  }
  const METHODS = [
    { key: "sdlw", name: "Same day last week", f: (x, d) => sdlw(x, d) },
    { key: "avg", name: "Rolling 10-day average", f: (x, d) => avg10(x, d) },
    { key: "adj", name: "Rolling average + in-day adjustment (days and cap tuned)", f: null },
    { key: "model", name: "Asset-aware model", f: (x, d) => model(x, d) },
  ];
  const CAPS = [0, 0.1, 0.2, 0.4, 0.8, 99], NS = [3, 5, 10, 20]; // tunable: adjustment cap and number of days averaged
  const VARS = NS.flatMap((n) => CAPS.map((c) => ({ n, c }))), DEFAULT_V = VARS.findIndex((v) => v.n === 10 && v.c === 0.2);
  const vName = (v) => `${v.n} days, cap ${v.c > 10 ? "none" : v.c * 100 + "%"}`;

  // ---------- Backtest ----------
  // Window energy (kWh) per device-day for every method, plus the adjustment variant for every cap.
  const W = (p) => (p ? sum(p, WS, WE) / 2 : null);
  function precompute() {
    const rows = [];
    for (const x of DEV) for (let d = 0; d < ND; d++) {
      if (!weekday(d)) continue;
      const base = avg10(x, d); if (!base) continue;
      const row = { x, d, ev: EVENT[d], act: W(x.act[d]), cf: W(x.cf[d]), sdlw: W(sdlw(x, d)), avg: W(base), model: W(model(x, d)), caps: NS.flatMap((n) => { const b = n === 10 ? base : avgN(x, d, n); return CAPS.map((c) => W(adjusted(x, d, c, b))); }) };
      if (row.sdlw == null || row.model == null) continue;
      rows.push(row);
    }
    return rows;
  }
  const ROWS = precompute();
  function chooseCaps(tuning) { // per device and month: the days/cap variant with the lowest non-event MAE (earlier months, or the month itself)
    const out = {};
    for (const x of DEV) {
      const mine = ROWS.filter((r) => !r.ev && r.x === x);
      const mae = (m, ci) => { const rs = mine.filter((r) => monthIdx(r.d) === m); return rs.length ? rs.reduce((a, r) => a + Math.abs(r.caps[ci] - r.act), 0) / rs.length : 0; };
      const byM = Array.from({ length: 12 }, (_, m) => VARS.map((_, ci) => mae(m, ci)));
      out[x.id] = byM.map((_, m) => {
        if (tuning === "fixed") return DEFAULT_V;
        if (tuning === "leaky") return byM[m].indexOf(Math.min(...byM[m]));
        if (m === 0) return DEFAULT_V;
        const tot = VARS.map((_, ci) => byM.slice(0, m).reduce((a, row) => a + row[ci], 0)); return tot.indexOf(Math.min(...tot));
      });
    }
    return out;
  }
  function results(tuning, typeFilter) {
    const caps = chooseCaps(tuning), val = (r, k) => (k === "adj" ? r.caps[caps[r.x.id][monthIdx(r.d)]] : r[k]);
    const rs = ROWS.filter((r) => typeFilter === "all" || r.x.type === typeFilter);
    const out = {};
    for (const M of METHODS) {
      const ne = rs.filter((r) => !r.ev), evs = rs.filter((r) => r.ev);
      const cred = evs.reduce((a, r) => a + val(r, M.key) - r.act, 0), deliv = evs.reduce((a, r) => a + r.cf - r.act, 0);
      const bySeason = SEASONS.map((_, s) => { const e = evs.filter((r) => season(r.d) === s); const c = e.reduce((a, r) => a + val(r, M.key) - r.act, 0), dv = e.reduce((a, r) => a + r.cf - r.act, 0); return { n: e.length, ratio: dv > 0.5 ? c / dv : null }; });
      const byType = TYPES.map((t) => { const e = evs.filter((r) => r.x.type === t); const c = e.reduce((a, r) => a + val(r, M.key) - r.act, 0), dv = e.reduce((a, r) => a + r.cf - r.act, 0); const n2 = ne.filter((r) => r.x.type === t); return { ratio: dv > 0.5 ? c / dv : null, mae: n2.length ? n2.reduce((a, r) => a + Math.abs(val(r, M.key) - r.act), 0) / n2.length : null }; });
      out[M.key] = { M, neMae: ne.reduce((a, r) => a + Math.abs(val(r, M.key) - r.act), 0) / ne.length, neBias: ne.reduce((a, r) => a + val(r, M.key) - r.act, 0) / ne.length,
        cred, deliv, evMae: evs.reduce((a, r) => a + Math.abs(val(r, M.key) - r.cf), 0) / evs.length, nEv: evs.length, nNe: ne.length, bySeason, byType, val };
    }
    return { out, caps, rs };
  }
  // Planted situations and what each method credits there.
  const SCEN = [
    { name: "Cold snap, 1 to 8 Feb 2027 (heat pumps)", f: (r) => r.x.type === "Heat pump" && r.d >= SNAP[0] && r.d < SNAP[1] },
    { name: "Heat pumps that pre-heat before events", f: (r) => r.x.type === "Heat pump" && r.x.pre },
    { name: "Heat pumps that do not pre-heat", f: (r) => r.x.type === "Heat pump" && !r.x.pre },
    { name: "EV events where the car was plugged in after 19:00 or not at all", f: (r) => r.x.type === "EV" && (r.x.plug[r.d] < 0 || r.x.plug[r.d] >= WE) },
    { name: "EV events where the car was plugged in before 19:00", f: (r) => r.x.type === "EV" && r.x.plug[r.d] >= 0 && r.x.plug[r.d] < WE },
    { name: "Battery events in winter (little solar, grid pre-charge)", f: (r) => r.x.type === "Battery" && season(r.d) === 1 },
    { name: "Battery events in summer", f: (r) => r.x.type === "Battery" && season(r.d) === 3 },
  ];

  // ---------- Rendering ----------
  const COL = { act: "#17181c", cf: "#1f7a4d", sdlw: "#8b93a7", avg: "#c08a2c", adj: "#a15fb0", model: "#2f5bea" };
  const pct = (x) => (x == null ? "-" : (100 * x).toFixed(0) + "%");
  function chart(x, d, capIdx) {
    const v = VARS[capIdx], base = avg10(x, d), lines = { act: x.act[d], cf: x.cf[d], sdlw: sdlw(x, d), avg: base, adj: adjusted(x, d, v.c, avgN(x, d, v.n)), model: model(x, d) };
    const W_ = 640, Ht = 240, L = 40, R = 10, T = 10, B = 26; const all = Object.values(lines).filter(Boolean).flatMap((p) => Array.from(p));
    const lo = Math.min(0, ...all), hi = Math.max(...all) * 1.1 + 0.1;
    const X = (h) => L + (h / (HH - 1)) * (W_ - L - R), Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${W_} ${Ht}" width="100%" role="img" aria-label="Import and baselines for ${esc(x.id)} on ${esc(fmt(d))}">`;
    if (EVENT[d]) s += `<rect x="${X(WS)}" y="${T}" width="${X(WE) - X(WS)}" height="${Ht - T - B}" fill="#fdf1d8"/><text x="${X(WS) + 3}" y="${T + 11}" font-size="10.5" fill="#8a5a00">event</text>`;
    s += `<rect x="${X(AS)}" y="${Ht - B - 4}" width="${X(AE) - X(AS)}" height="4" fill="#a15fb0" opacity=".5"/>`;
    for (let i = 0; i <= 4; i++) { const v = lo + ((hi - lo) * i) / 4; s += `<line x1="${L}" x2="${W_ - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`; }
    if (lo < 0) s += `<line x1="${L}" x2="${W_ - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="#5d6170" stroke-width=".8"/>`;
    for (let h = 0; h <= 48; h += 6) s += `<text x="${X(Math.min(47, h))}" y="${Ht - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${hhm(h % 48)}</text>`;
    for (const [k, p] of Object.entries(lines)) if (p) s += `<path d="${Array.from(p).map((v, h) => `${h ? "L" : "M"}${X(h).toFixed(1)},${Y(v).toFixed(1)}`).join("")}" fill="none" stroke="${COL[k]}" stroke-width="${k === "act" ? 2.2 : 1.6}"${k === "cf" ? ' stroke-dasharray="5 3"' : ""}/>`;
    const names = { act: "actual import", cf: "counterfactual (truth, synthetic only)", sdlw: "same day last week", avg: "rolling 10-day average", adj: `in-day adjusted (${vName(v)})`, model: "asset-aware model" };
    return s + `</svg><div class="row small" style="gap:12px">${Object.keys(lines).map((k) => `<span><span style="display:inline-block;width:14px;height:3px;background:${COL[k]};vertical-align:middle"></span> ${names[k]}</span>`).join("")}<span class="note">kW per half-hour; purple bar = adjustment window</span></div>`;
  }
  function render() {
    const tuning = document.getElementById("ax-tune").value, type = document.getElementById("ax-type").value;
    const { out, caps } = results(tuning, type);
    const best = METHODS.reduce((b, M) => (Math.abs(out[M.key].cred / out[M.key].deliv - 1) < Math.abs(out[b].cred / out[b].deliv - 1) ? M.key : b), "sdlw");
    document.getElementById("ax-table").innerHTML = `<table><tr><th>Method</th><th>Non-event days: MAE (kWh per window)</th><th>Non-event bias</th><th>Events: flex credited</th><th>Flex delivered</th><th>Credited / delivered</th><th>Per-event error (kWh)</th></tr>${METHODS.map((M) => { const o = out[M.key]; return `<tr${M.key === best ? ' style="background:var(--accent-soft)"' : ""}><td><b>${esc(M.name)}</b></td><td class="mono">${o.neMae.toFixed(2)}</td><td class="mono">${Math.abs(o.neBias) < 0.005 ? "0.00" : (o.neBias > 0 ? "+" : "") + o.neBias.toFixed(2)}</td><td class="mono">${o.cred.toFixed(0)} kWh</td><td class="mono">${o.deliv.toFixed(0)} kWh</td><td><span class="pill ${Math.abs(o.cred / o.deliv - 1) < 0.05 ? "good" : Math.abs(o.cred / o.deliv - 1) < 0.15 ? "warn" : "bad"}">${pct(o.cred / o.deliv)}</span></td><td class="mono">${o.evMae.toFixed(2)}</td></tr>`; }).join("")}</table>`;
    const R3 = Object.fromEntries(["fixed", "walk", "leaky"].map((t) => [t, t === tuning ? out.adj : results(t, type).out.adj]));
    document.getElementById("ax-leak").innerHTML = `Non-event MAE of the in-day adjusted baseline (kWh per device-window): fixed at ${vName(VARS[DEFAULT_V])} <b>${R3.fixed.neMae.toFixed(3)}</b>; days and cap re-tuned per device each month on earlier months only <b>${R3.walk.neMae.toFixed(3)}</b>; tuned on the month being scored <b>${R3.leaky.neMae.toFixed(3)}</b>. The last number is the one a backtest must not report: the variant was picked with the answers in view. On event days the three credit ${R3.fixed.cred.toFixed(0)}, ${R3.walk.cred.toFixed(0)} and ${R3.leaky.cred.toFixed(0)} kWh for ${R3.fixed.deliv.toFixed(0)} kWh delivered.`;
    document.getElementById("ax-season").innerHTML = `<table><tr><th>Credited / delivered</th>${SEASONS.map((s) => `<th>${s}</th>`).join("")}${type === "all" ? TYPES.map((t) => `<th>${t}</th>`).join("") : ""}</tr>${METHODS.map((M) => `<tr><td>${esc(M.name)}</td>${out[M.key].bySeason.map((x) => `<td class="mono" style="${x.ratio != null && Math.abs(x.ratio - 1) > 0.15 ? "background:var(--bad-soft)" : ""}">${pct(x.ratio)}</td>`).join("")}${type === "all" ? out[M.key].byType.map((x) => `<td class="mono" style="${x.ratio != null && Math.abs(x.ratio - 1) > 0.15 ? "background:var(--bad-soft)" : ""}">${pct(x.ratio)}</td>`).join("") : ""}</tr>`).join("")}</table>`;
    document.getElementById("ax-scen").innerHTML = `<table><tr><th>Situation (event days)</th><th>Events</th><th>Delivered</th>${METHODS.map((M) => `<th>${esc(M.name)}</th>`).join("")}</tr>${SCEN.map((S) => { const e = ROWS.filter((r) => r.ev && S.f(r)); if (!e.length) return ""; const dv = e.reduce((q, r) => q + r.cf - r.act, 0); return `<tr><td>${esc(S.name)}</td><td class="mono">${e.length}</td><td class="mono">${dv.toFixed(0)} kWh</td>${METHODS.map((M) => { const c = e.reduce((q, r) => q + out[M.key].val(r, M.key) - r.act, 0); return `<td class="mono">${c.toFixed(0)} kWh${dv > 0.5 ? ` <span class="small note">(${pct(c / dv)})</span>` : ""}</td>`; }).join("")}</tr>`; }).join("")}</table>`;
    const devSel = document.getElementById("ax-dev"), daySel = document.getElementById("ax-day");
    const devs = DEV.filter((x) => type === "all" || x.type === type);
    if (!devs.some((x) => x.id === devSel.value)) { devSel.innerHTML = devs.map((x) => `<option value="${x.id}">${x.id} · ${esc(x.note)}</option>`).join(""); devSel.value = devs[0].id; daySel.dataset.dev = ""; }
    const x = DEV.find((q) => q.id === devSel.value);
    if (daySel.dataset.dev !== x.id) {
      const days = ROWS.filter((r) => r.x === x && r.ev).map((r) => r.d);
      const def = x.type === "Heat pump" ? days.find((d) => d >= SNAP[0]) : x.type === "EV" ? days.find((d) => x.plug[d] >= WE || x.plug[d] < 0) : days.find((d) => season(d) === 1);
      daySel.innerHTML = days.map((d) => `<option value="${d}">${esc(fmt(d))}${d >= SNAP[0] && d < SNAP[1] ? " (cold snap)" : ""}${x.type === "EV" ? (x.plug[d] < 0 ? " (not plugged in)" : ` (plugged in ${hhm(x.plug[d])})`) : ""}</option>`).join("");
      daySel.value = String(def != null ? def : days[0]); daySel.dataset.dev = x.id;
    }
    const d = +daySel.value, row = ROWS.find((r) => r.x === x && r.d === d), ci = caps[x.id][monthIdx(d)];
    document.getElementById("ax-chart").innerHTML = chart(x, d, ci);
    document.getElementById("ax-daynote").innerHTML = row ? `${esc(fmt(d))}, mean outdoor ${(TEMP[d].reduce((q, v) => q + v, 0) / HH).toFixed(1)} °C. Delivered flex in the window: <b>${(row.cf - row.act).toFixed(2)} kWh</b>. Credited: ${METHODS.map((M) => `${esc(M.name.toLowerCase())} ${(out[M.key].val(row, M.key) - row.act).toFixed(2)}`).join(", ")} kWh.` : "";
  }
  window.addEventListener("DOMContentLoaded", () => {
    ["ax-tune", "ax-type", "ax-dev", "ax-day"].forEach((id) => (document.getElementById(id).onchange = render));
    render();
  });
})();
