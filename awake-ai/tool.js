/* Port arrival prediction backtest (demo). Synthetic AIS tracks for five kinds of port, actual arrival and berthing
   times, predictions issued 24 to 1 hours out using only the reports received by then, and three model versions
   scored by port, vessel type, distance, season and horizon against a distance-and-speed baseline.
   Ports, vessels and coverage are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const expo = (r, m) => -m * Math.log(1 - r() * 0.999);
  const TIDE = 12.42; // semidiurnal tidal period in hours
  // terr: terrestrial AIS coverage radius (nm); sat: hours between satellite passes beyond it (0 = none needed); drop: share of passes with no message
  const PORTS = [
    { id: "P1", name: "P1 busy hub", terr: 999, sat: 0, drop: 0, chan: 10, chanKn: 10, w: 0.32, wait: (r) => 1 + expo(r, 5) },
    { id: "P2", name: "P2 mid-size port", terr: 150, sat: 2, drop: 0.1, chan: 8, chanKn: 10, w: 0.24, wait: (r) => 0.5 + expo(r, 1.5) },
    { id: "P3", name: "P3 small port, sparse AIS", terr: 20, sat: 5, drop: 0.35, chan: 25, chanKn: 8, w: 0.1, wait: (r) => 0.5 + expo(r, 0.6) },
    { id: "P4", name: "P4 northern port, seasonal ice", terr: 100, sat: 3, drop: 0.15, chan: 10, chanKn: 9, ice: 70, w: 0.18, wait: (r, s) => (s === "winter" ? 2 + expo(r, 2) : 1 + expo(r, 1)) },
    { id: "P5", name: "P5 tidal river port", terr: 999, sat: 0, drop: 0, chan: 12, chanKn: 9, tidal: true, w: 0.16, wait: null },
  ];
  const TYPES = [{ id: "container", kn: 17, sd: 2, w: 0.35 }, { id: "bulk", kn: 12.5, sd: 1.5, w: 0.25 }, { id: "tanker", kn: 13, sd: 1.5, w: 0.2 }, { id: "ro-ro", kn: 18, sd: 1.5, w: 0.2 }];
  const HORIZONS = [24, 12, 6, 3, 1];
  const DBINS = [[0, 25, "under 25 nm"], [25, 100, "25 to 100 nm"], [100, 250, "100 to 250 nm"], [250, 1e9, "over 250 nm"]];
  const dbin = (d) => DBINS.findIndex((b) => d >= b[0] && d < b[1]);
  const pick = (r, xs) => { let u = r() * xs.reduce((a, x) => a + x.w, 0); for (const x of xs) { u -= x.w; if (u <= 0) return x; } return xs[xs.length - 1]; };

  // One voyage: 10-minute steps along the distance to the pilot boarding point.
  function voyage(r, i) {
    const P = pick(r, PORTS), T = pick(r, TYPES), month = Math.floor(12 * r());
    const season = month <= 2 || month === 11 ? "winter" : "summer";
    const cruise = T.kn + T.sd * gauss(r) * 0.6, slowAt = r() < 0.3 ? 4 + 16 * r() : -1, slowF = 0.75 + 0.1 * r(), iceKn = 5 + 4 * r();
    const d0 = cruise * (28 + 12 * r()), dt = 1 / 6, satPhase = r() * (P.sat || 1), hw = r() * TIDE;
    let t = 0, d = d0, ata = 0; const reps = [], track = [];
    for (;;) {
      let v = cruise * (slowAt >= 0 && t >= slowAt ? slowF : 1);
      if (P.ice && season === "winter" && d < P.ice) v = Math.min(v, iceKn);
      if (d < P.chan) v = Math.min(v, P.chanKn);
      const covered = t === 0 || d <= P.terr || (P.sat && (t + satPhase) % P.sat < dt - 1e-9 && r() >= P.drop);
      if (covered) reps.push({ t: +t.toFixed(3), dist: +d.toFixed(2), sog: +Math.max(0, v + 0.3 * gauss(r)).toFixed(1) });
      track.push([t, d]);
      if (d - v * dt <= 0) { ata = t + d / v; break; }
      d -= v * dt; t += dt;
    }
    let berth;
    if (P.tidal) { const earliest = ata + 1.5; let k = Math.ceil((earliest - 1 - hw) / TIDE); berth = Math.max(earliest, hw + k * TIDE - 1); }
    else berth = ata + P.wait(r, season);
    return { id: `V${9000 + i}`, port: P.id, type: T.id, season, reps, track, ata, berth, hw };
  }
  function fleet(seed, n) { const r = rng(seed); return Array.from({ length: n }, (_, i) => voyage(r, i)); }
  const distAt = (v, t) => { let d = v.track[0][1]; for (const [tt, dd] of v.track) { if (tt > t) break; d = dd; } return d; };

  // The backtest harness hands each model only the reports received by the issue time.
  function asOf(v, t, leak) { return leak ? v.reps : v.reps.filter((x) => x.t <= t); }
  const core = (hist, win) => { const L = hist[hist.length - 1]; const w = hist.filter((x) => x.t >= L.t - win); const sp = Math.max(2, w.reduce((a, x) => a + x.sog, 0) / w.length); return { L, eta: L.t + L.dist / sp }; };
  const nextTide = (v, a) => { const e = a + 1.5; const k = Math.ceil((e - 1 - v.hw) / TIDE); return Math.max(e, v.hw + k * TIDE - 1); };
  const MODELS = {
    "Baseline (distance / last speed)": (v, h, tgt, M) => { const L = h[h.length - 1]; const a = L.t + L.dist / Math.max(L.sog, 2); return tgt === "ata" ? a : a + M.waitAll; },
    "Model v1": (v, h, tgt, M) => { const { L, eta } = core(h, 3); const a = eta + (M.bias1[`${v.port}|${dbin(L.dist)}`] || 0); return tgt === "ata" ? a : a + M.wait1[v.port]; },
    "Model v2": (v, h, tgt, M) => { const { L, eta } = core(h, 3); const a = eta + (M.bias2[`${v.port}|${v.season}|${dbin(L.dist)}`] || 0); return tgt === "ata" ? a : v.port === "P5" ? nextTide(v, a) : a + M.wait2[`${v.port}|${v.season}`]; },
  };
  const NAMES = Object.keys(MODELS);
  // Fit the learned parts on a separate, earlier set of voyages (as-of histories only).
  function fit(train) {
    const acc = {}, add = (k, x) => ((acc[k] = acc[k] || []).push(x));
    for (const v of train) {
      add("w|all", v.berth - v.ata); add(`w1|${v.port}`, v.berth - v.ata); add(`w2|${v.port}|${v.season}`, v.berth - v.ata);
      for (const H of HORIZONS) { const h = asOf(v, v.ata - H, false); const { L, eta } = core(h, 3); const res = v.ata - eta; add(`b1|${v.port}|${dbin(L.dist)}`, res); add(`b2|${v.port}|${v.season}|${dbin(L.dist)}`, res); }
    }
    const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const M = { waitAll: mean(acc["w|all"]), wait1: {}, wait2: {}, bias1: {}, bias2: {}, n: {} };
    for (const [k, xs] of Object.entries(acc)) { const [kind, ...rest] = k.split("|"); const key = rest.join("|"); if (kind === "w1") M.wait1[key] = mean(xs); if (kind === "w2") M.wait2[key] = mean(xs); if (kind === "b1") M.bias1[key] = mean(xs); if (kind === "b2") { M.bias2[key] = mean(xs); M.n[key] = xs.length; } }
    return M;
  }
  const TRAIN = fleet(20250101, 260), TEST = fleet(20260101, 420), MODEL = fit(TRAIN);

  function backtest(tgt, leak) {
    const rows = [];
    for (const v of TEST) for (const H of HORIZONS) {
      const t = v.ata - H, h = asOf(v, t, leak), truth = tgt === "ata" ? v.ata : v.berth;
      const err = {}; for (const n of NAMES) err[n] = MODELS[n](v, h, tgt, MODEL) - truth;
      rows.push({ v, H, dist: distAt(v, t), err, lastAge: t - h[h.length - 1].t });
    }
    return rows;
  }
  const DIMS = {
    port: { label: "Port", key: (x) => PORTS.find((p) => p.id === x.v.port).name, order: PORTS.map((p) => p.name) },
    type: { label: "Vessel type", key: (x) => x.v.type, order: TYPES.map((t) => t.id) },
    dist: { label: "Distance to port when predicted", key: (x) => DBINS[dbin(x.dist)][2], order: DBINS.map((b) => b[2]) },
    season: { label: "Season", key: (x) => x.v.season, order: ["summer", "winter"] },
    horizon: { label: "Hours before arrival", key: (x) => `${x.H} h`, order: HORIZONS.map((h) => `${h} h`) },
  };
  const stats = (rows) => Object.fromEntries(NAMES.map((n) => { const e = rows.map((x) => Math.abs(x.err[n])); return [n, { mae: e.reduce((a, b) => a + b, 0) / (e.length || 1), w1: e.filter((x) => x <= 1).length / (e.length || 1), bias: rows.reduce((a, x) => a + x.err[n], 0) / (rows.length || 1) }]; }));
  function slices(rows, dim) { const D = DIMS[dim], g = {}; rows.forEach((x) => (g[D.key(x)] = g[D.key(x)] || []).push(x)); return D.order.filter((k) => g[k]).map((k) => ({ k, n: g[k].length, s: stats(g[k]) })); }
  // Release gate for the newest version: must beat the baseline in every slice with 20+ predictions, and not lose more than 10% to v1.
  function gate(rows) {
    const out = [];
    for (const dim of Object.keys(DIMS)) for (const sl of slices(rows, dim)) {
      if (sl.n < 20) continue; const b = sl.s[NAMES[0]].mae, a = sl.s[NAMES[1]].mae, c = sl.s[NAMES[2]].mae;
      if (c > b) out.push({ sev: "bad", txt: `${DIMS[dim].label} = ${sl.k}: v2 error ${c.toFixed(2)} h is worse than the baseline's ${b.toFixed(2)} h (n=${sl.n})` });
      else if (c > a * 1.1) out.push({ sev: "warn", txt: `${DIMS[dim].label} = ${sl.k}: v2 error ${c.toFixed(2)} h is ${Math.round(100 * (c / a - 1))}% worse than v1's ${a.toFixed(2)} h (n=${sl.n})` });
    }
    return out;
  }
  const COLORS = ["#8b93a7", "#c08a2c", "#2f5bea"];
  function chart(rows) {
    const sl = slices(rows, "port"), W = 640, Ht = 240, L = 44, B = 46, T = 12, R = 8;
    const hi = Math.max(...sl.flatMap((x) => NAMES.map((n) => x.s[n].mae))) * 1.1 || 1, gw = (W - L - R) / sl.length, bw = gw * 0.22;
    const y = (v) => T + (1 - v / hi) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Mean absolute error by port and model">`;
    for (let i = 0; i <= 4; i++) { const v = hi * i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`; }
    sl.forEach((x, i) => {
      const gx = L + i * gw + gw / 2 - 1.5 * bw;
      NAMES.forEach((n, j) => { const v = x.s[n].mae; s += `<rect x="${(gx + j * bw).toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${(y(0) - y(v)).toFixed(1)}" fill="${COLORS[j]}"><title>${esc(n)}: ${v.toFixed(2)} h</title></rect>`; });
      const [a, ...b] = x.k.split(" "); s += `<text x="${L + i * gw + gw / 2}" y="${Ht - 28}" font-size="11.5" text-anchor="middle" fill="#17181c" font-weight="600">${a}</text><text x="${L + i * gw + gw / 2}" y="${Ht - 14}" font-size="10.5" text-anchor="middle" fill="#5d6170">${esc(b.join(" ").slice(0, 26))}</text>`;
    });
    s += `<text x="12" y="${T + 8}" font-size="11" fill="#5d6170">h</text>`;
    return s + "</svg>" + `<div class="row small" style="gap:14px">${NAMES.map((n, i) => `<span><span style="display:inline-block;width:12px;height:10px;background:${COLORS[i]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}</div>`;
  }
  function run() {
    const tgt = document.getElementById("aw-target").value, leak = document.getElementById("aw-leak").checked, dim = document.getElementById("aw-dim").value;
    const rows = backtest(tgt, leak), all = stats(rows), g = gate(rows);
    const what = tgt === "ata" ? "arrival at the pilot boarding point" : "berthing";
    const tiles = NAMES.map((n, i) => `<div class="card"><div class="label">${esc(n)}</div><div class="stat">${all[n].mae.toFixed(2)} h <small>mean abs. error</small></div><div class="note">${Math.round(100 * all[n].w1)}% within 1 h · mean bias ${all[n].bias >= 0 ? "+" : ""}${all[n].bias.toFixed(2)} h${i === 0 && tgt === "berth" ? " · adds the average wait from training" : ""}</div></div>`).join("");
    const sl = slices(rows, dim);
    const table = `<div class="tablewrap"><table><tr><th>${esc(DIMS[dim].label)}</th><th>Predictions</th>${NAMES.map((n) => `<th>${esc(n)}</th>`).join("")}<th>v2 vs v1</th></tr>${sl.map((x) => { const b = x.s[NAMES[0]].mae, a = x.s[NAMES[1]].mae, c = x.s[NAMES[2]].mae; const ch = c / a - 1; return `<tr><td>${esc(x.k)}</td><td class="mono">${x.n}</td>${NAMES.map((n, j) => `<td class="mono"${j && x.s[n].mae > b ? ' style="background:var(--bad-soft)"' : ""}>${x.s[n].mae.toFixed(2)} <span class="note">${Math.round(100 * x.s[n].w1)}%</span></td>`).join("")}<td><span class="pill ${ch < -0.02 ? "good" : ch > 0.1 ? "bad" : ch > 0.02 ? "warn" : "info"}">${ch > 0 ? "+" : ""}${Math.round(100 * ch)}%</span></td></tr>`; }).join("")}</table></div><div class="note" style="margin-top:6px">Mean absolute error in hours, with the share of predictions within 1 h in grey. Red cells are worse than the baseline.</div>`;
    const stale = rows.filter((x) => x.lastAge > 2); const p3 = Object.entries(MODEL.n).filter(([k]) => k.startsWith("P3|")).map(([, n]) => n);
    document.getElementById("aw-out").innerHTML = `
      ${leak ? '<div class="callout warn" style="margin-bottom:12px">The as-of cut is off: every model sees reports from after the moment it predicts, including the last report at the pilot station. These numbers are what a leaky backtest would show.</div>' : ""}
      <div class="grid3">${tiles}</div>
      <div class="card" style="margin-top:14px"><div class="label">Error for ${what} by port, ${TEST.length} test voyages × ${HORIZONS.length} issue times</div>${chart(rows)}</div>
      <div style="margin-top:14px">${table}</div>
      <div class="grid2" style="margin-top:14px">
        <div class="card"><div class="label">Release gate for v2</div>${g.length ? g.map((x) => `<div class="small" style="margin:4px 0"><span class="pill ${x.sev}">${x.sev === "bad" ? "fails" : "check"}</span> ${esc(x.txt)}</div>`).join("") : '<span class="pill good">passes every slice</span>'}<div class="note" style="margin-top:6px">Rule: beat the baseline in every slice with 20 or more predictions, and lose no more than 10% to v1 in any of them.</div></div>
        <div class="card"><div class="label">What the models could see</div><div class="small">${Math.round(100 * stale.length / rows.length)}% of predictions were made when the newest AIS report was over 2 h old (P3: ${Math.round(100 * stale.filter((x) => x.v.port === "P3").length / rows.filter((x) => x.v.port === "P3").length)}% of its predictions). Learned corrections come from ${TRAIN.length} earlier voyages; v2 splits P3 into ${p3.length} season and distance cells holding ${Math.min(...p3)} to ${Math.max(...p3)} training examples each, where v1 pools the seasons.</div></div>
      </div>`;
  }
  window.addEventListener("DOMContentLoaded", () => { ["aw-target", "aw-leak", "aw-dim"].forEach((id) => (document.getElementById(id).onchange = run)); run(); });
})();
