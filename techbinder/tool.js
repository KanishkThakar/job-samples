/* Vessel performance data checks (demo). Eight synthetic voyages per vessel: hourly sensor tags (speed log, GPS speed,
   fuel flow meter, wind) plus noon reports, with faults planted on purpose. Each check flags the hours it distrusts,
   then the excess-fuel figure is recomputed from clean hours against a baseline fitted only on earlier voyages.
   Vessels, voyages and every number are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const VOY = 8, REF = 2;                                 // voyages 1-2 are the reference period for the baseline
  const wx = (ws) => 1 + 0.0005 * Math.max(0, ws - 12) ** 2; // assumed added resistance from wind (kn), same in data and model
  const dr = (d) => Math.pow(d / 10, 2 / 3);              // assumed draft correction, reference draft 10 m

  // Two invented vessels. foul = true hull/engine condition per voyage (fraction of extra fuel). Faults are planted.
  const VESSELS = {
    kestavik: { name: "MV Kestavik", seed: 41, story: "well run, hull in good condition",
      foul: [0.004, -0.003, 0.006, 0.002, -0.004, 0.005, 0.001, 0.003],
      faults: [
        { type: "frozen", tag: "wind", v: 3, s: 20, len: 14, storm: 18 },
        { type: "drift", tag: "stw", v: 4, s: 12, sign: -1 },
        { type: "gap", tag: "wind", v: 5, s: 30, len: 12, storm: 17 },
        { type: "tz", v: 6, z: 2 },
        { type: "fuel", tag: "fuel", v: 7, s: 22, len: 30, k: 1.08 },
      ] },
    orlenbrug: { name: "MV Orlenbrug", seed: 77, story: "hull fouling builds up voyage by voyage",
      foul: [0, 0.005, 0.015, 0.03, 0.045, 0.06, 0.075, 0.09],
      faults: [
        { type: "tz", v: 2, z: 3 },
        { type: "gap", tag: "wind", v: 4, s: 26, len: 16, storm: 16 },
        { type: "frozen", tag: "fuel", v: 5, s: 24, len: 12, storm: 19 },
        { type: "drift", tag: "stw", v: 6, s: 10, sign: 1 },
        { type: "fuel", tag: "fuel", v: 7, s: 18, len: 36, k: 0.93 },
      ] },
  };
  const CHECKS = [
    { key: "gap", label: "Weather gaps", what: "wind tag missing; raw pipeline treats it as calm" },
    { key: "frozen", label: "Frozen sensor", what: "same value repeated for too many hours" },
    { key: "drift", label: "Speed log drift", what: "25 h mean of speed log minus GPS speed too large" },
    { key: "tz", label: "Wrong time zone", what: "noon reports fit the GPS distance better when shifted" },
    { key: "fuel", label: "Fuel mismatch", what: "flow meter vs noon report fuel, per noon window" },
  ];

  const EXCL = ["gap", "frozen", "drift", "fuel"];
  const faulty = (x) => EXCL.some((k) => x.planted[k]);

  function generate(vs) {
    const r = rng(vs.seed); const voyages = [];
    for (let v = 0; v < VOY; v++) {
      const L = 76 + Math.floor(r() * 34), draft = v % 2 === 0 ? 10.0 : 6.6, dep = Math.floor(r() * 24), z = 1 + Math.floor(r() * 4);
      const cm = (r() - 0.5) * 0.4, ph = r() * 2 * Math.PI, base = 11 + 5 * r();
      const storms = vs.faults.filter((f) => f.v === v && f.storm).map((f) => ({ s: f.s - 2, len: f.len + 6, peak: f.storm }));
      if (r() < 0.4) storms.push({ s: 8 + Math.floor(r() * (L - 40)), len: 14 + Math.floor(r() * 10), peak: 10 + 8 * r() });
      const speeds = [10.5, 11.5, 12.5, 13.0]; let set = speeds[Math.floor(r() * 4)], next = 18 + Math.floor(r() * 14);
      let e = 0; const H = [];
      for (let h = 0; h < L; h++) {
        if (h === next) { set = speeds[Math.floor(r() * 4)]; next += 18 + Math.floor(r() * 14); }
        e = 0.85 * e + gauss(r) * 1.6;
        let ws = base + e; for (const st of storms) if (h >= st.s && h < st.s + st.len) ws += st.peak * Math.sin(Math.PI * (h - st.s + 0.5) / st.len);
        ws = Math.max(0, ws);
        const stw = set + gauss(r) * 0.15, cur = cm + 0.5 * Math.sin(2 * Math.PI * h / 12.42 + ph);
        const fuel = 0.81 * stw ** 3 * dr(draft) * wx(ws) * (1 + vs.foul[v]) * (1 + 0.02 * gauss(r));
        H.push({ v, h, draft, stwT: stw, sogT: stw + cur, wsT: ws, fT: fuel,
          stw: +stw.toFixed(2), sog: +(stw + cur).toFixed(2), ws: +ws.toFixed(1), f: +fuel.toFixed(1), planted: {} });
      }
      voyages.push({ v, L, draft, dep, z, H, noon: [], tzErr: 0 });
    }
    // Plant faults on the measured tags only; the true values stay for scoring.
    for (const f of vs.faults) {
      const V = voyages[f.v], H = V.H;
      if (f.type === "frozen") { const key = f.tag === "wind" ? "ws" : "f"; const held = H[f.s - 1][key]; for (let h = f.s; h < f.s + f.len; h++) { H[h][key] = held; H[h].planted.frozen = 1; } }
      if (f.type === "gap") for (let h = f.s; h < f.s + f.len; h++) { H[h].ws = null; H[h].planted.gap = 1; }
      if (f.type === "drift") for (let h = f.s; h < V.L; h++) { const d = f.sign * Math.min(0.8, 0.015 * (h - f.s)); H[h].stw = +(H[h].stwT + d).toFixed(2); if (Math.abs(d) >= 0.2) H[h].planted.drift = 1; }
      if (f.type === "fuel") for (let h = f.s; h < Math.min(V.L, f.s + f.len); h++) { H[h].f = +(H[h].fT * f.k).toFixed(1); H[h].planted.fuel = 1; }
      if (f.type === "tz") { V.tzErr = f.z; H.forEach((x) => (x.planted.tz = 1)); }
    }
    // Noon reports at 12:00 ship's time plus an arrival report; distance and fuel since the previous report.
    for (const V of voyages) {
      const r2 = rng(vs.seed * 100 + V.v); const T = [];
      for (let t = 1; t < V.L; t++) if ((V.dep + t + V.z) % 24 === 12) T.push(t);
      T.push(V.L); let a = 0;
      for (const t of T) {
        let dist = 0, fuel = 0; for (let h = a; h < t; h++) { dist += V.H[h].sogT; fuel += V.H[h].fT; }
        V.noon.push({ stamp: t + V.tzErr, dist: Math.round(dist), fuelT: +(fuel * (1 + 0.004 * gauss(r2)) / 1000).toFixed(1) });
        a = t;
      }
    }
    return voyages;
  }

  const windows = (V, off) => { let a = 0; return V.noon.map((n) => { const b = Math.min(V.L, Math.max(0, n.stamp - off)); const w = { a, b, n }; a = b; return w; }); };
  const sumRange = (H, a, b, k) => { let s = 0; for (let h = Math.max(0, a); h < Math.min(H.length, b); h++) s += H[h][k]; return s; };

  // Run the checks. Returns, per voyage, a Set of flagged hours per check, plus notes.
  function runChecks(voyages, p) {
    return voyages.map((V) => {
      const H = V.H, fl = { gap: new Set(), frozen: new Set(), drift: new Set(), tz: new Set(), fuel: new Set() }, note = {};
      H.forEach((x, h) => { if (x.ws === null) fl.gap.add(h); });
      for (const k of ["stw", "sog", "ws", "f"]) {
        let s = 0;
        for (let h = 1; h <= H.length; h++) {
          if (h < H.length && H[h][k] !== null && H[h][k] === H[h - 1][k]) continue;
          if (h - s >= p.frozenRun) for (let i = s; i < h; i++) fl.frozen.add(i);
          s = h;
        }
      }
      // 25 h centred mean of (speed log - GPS speed) averages out the tide; flag where it passes the limit, then walk
      // back to where it first passed half the limit, since a drift starts small.
      const m = H.map((_, h) => { let s = 0, n = 0; for (let i = Math.max(0, h - 12); i <= Math.min(H.length - 1, h + 12); i++) { s += H[i].stw - H[i].sog; n++; } return s / n; });
      for (let h = 0; h < H.length; h++) if (Math.abs(m[h]) > p.driftKn) { fl.drift.add(h); for (let i = h - 1; i >= 0 && Math.abs(m[i]) > p.driftKn / 2 && Math.sign(m[i]) === Math.sign(m[h]); i--) fl.drift.add(i); }
      const res = (off) => windows(V, off).reduce((acc, w) => acc + Math.abs(w.n.dist - sumRange(H, w.a, w.b, "sog")), 0);
      let best = 0; for (let o = -6; o <= 6; o++) if (res(o) < res(best)) best = o;
      const tzHit = best !== 0 && res(0) > 2 * res(best) + 5;
      note.tz = { best, res0: res(0), resBest: res(best), hit: tzHit };
      if (tzHit) H.forEach((_, h) => fl.tz.add(h));
      const off = p.on.tz && tzHit ? best : 0;
      // Noon windows under 6 h are too short to compare against the meter.
      note.fuel = windows(V, off).map((w) => { const meter = sumRange(H, w.a, w.b, "f") / 1000; const diff = w.n.fuelT > 0 ? meter / w.n.fuelT - 1 : 0; const bad = Math.abs(diff) > p.fuelTol / 100 && w.b - w.a >= 6; if (bad) for (let h = w.a; h < w.b; h++) fl.fuel.add(h); return { a: w.a, b: w.b, meter, noon: w.n.fuelT, diff, bad }; });
      return { fl, note };
    });
  }

  // Baseline F = a * STW^n * draft term * wind term, fitted by least squares in logs; figure = sum(F) / sum(expected) - 1.
  function figures(voyages, chk, on, split) {
    const used = (v, h) => !EXCL.some((k) => on[k] && chk[v].fl[k].has(h)); // the time zone check realigns, it does not exclude
    const wsOf = (x) => (x.ws === null ? 0 : x.ws);
    let sx = 0, sy = 0, sxx = 0, sxy = 0, n = 0;
    for (const V of voyages) { if (split && V.v >= REF) continue; for (const x of V.H) { if (!used(V.v, x.h) || x.stw <= 0) continue; const X = Math.log(x.stw), Y = Math.log(x.f) - Math.log(wx(wsOf(x))) - Math.log(dr(x.draft)); sx += X; sy += Y; sxx += X * X; sxy += X * Y; n++; } }
    const nExp = (n * sxy - sx * sy) / (n * sxx - sx * sx), la = (sy - nExp * sx) / n;
    const per = voyages.map((V) => { let F = 0, E = 0, k = 0; for (const x of V.H) { if (!used(V.v, x.h)) continue; F += x.f; E += Math.exp(la) * x.stw ** nExp * dr(x.draft) * wx(wsOf(x)); k++; } return { fig: k ? F / E - 1 : null, hours: k, of: V.L }; });
    return { per, nExp, a: Math.exp(la), fitHours: n };
  }
  const judged = (per) => { const xs = per.slice(REF).map((p) => p.fig).filter((x) => x !== null); return xs.reduce((a, b) => a + b, 0) / xs.length; };

  function analyse(key, p) {
    const vs = VESSELS[key], voyages = generate(vs), chk = runChecks(voyages, p);
    const off = { gap: false, frozen: false, drift: false, tz: false, fuel: false };
    const chkRaw = runChecks(voyages, { ...p, on: off });
    const raw = figures(voyages, chkRaw, off, false), cur = figures(voyages, chk, p.on, p.split);
    const fr = (vs.foul[0] + vs.foul[1]) / 2, truth = vs.foul.map((f) => (1 + f) / (1 + fr) - 1);
    const rows = CHECKS.map((c) => {
      const fault = vs.faults.find((f) => f.type === c.key);
      let planted = 0, hit = 0, flagged = 0, clean = 0;
      voyages.forEach((V, v) => V.H.forEach((x, h) => { const P = !!x.planted[c.key], F = chk[v].fl[c.key].has(h); planted += P; flagged += F; hit += P && F; clean += F && !P && !faulty(x); }));
      let corr = null, tzExtra = 0;
      if (p.on[c.key]) {
        const on2 = { ...p.on, [c.key]: false }; const chk2 = runChecks(voyages, { ...p, on: on2 }); const alt = figures(voyages, chk2, on2, p.split);
        const a = alt.per[fault.v].fig, b = cur.per[fault.v].fig; corr = a === null || b === null ? null : b - a;
        if (c.key === "tz" && p.on.fuel) tzExtra = chk2[fault.v].fl.fuel.size - chk[fault.v].fl.fuel.size;
      }
      return { ...c, fault, planted, flagged, hit, clean, corr, tzExtra };
    });
    let splitCorr = null; if (p.split) splitCorr = judged(cur.per) - judged(figures(voyages, chk, p.on, false).per);
    return { vs, voyages, chk, raw, cur, truth, rows, splitCorr };
  }

  const pct = (x, d = 1) => (x === null || x === undefined ? "n/a" : (x >= 0 ? "+" : "") + (100 * x).toFixed(d) + "%");
  const pp = (x) => (x === null ? "n/a" : (x >= 0 ? "+" : "") + (100 * x).toFixed(1) + " pp");

  function chart(A) {
    const W = 640, Ht = 240, L = 48, B = 30, T = 12, R = 12;
    const ser = [{ n: "Raw pipeline", c: "#8b93a7", d: A.raw.per.map((p) => p.fig), w: 1.8 }, { n: "Checked", c: "#2f5bea", d: A.cur.per.map((p) => p.fig), w: 3 }, { n: "Planted condition (truth)", c: "#1f7a4d", d: A.truth, w: 1.8, dash: "5 4" }];
    const all = ser.flatMap((s) => s.d).filter((x) => x !== null); const lo = Math.min(-0.02, ...all) - 0.01, hi = Math.max(0.04, ...all) + 0.01;
    const x = (i) => L + (i / (VOY - 1)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Excess fuel by voyage">`;
    s += `<rect x="${L}" y="${T}" width="${x(REF - 1) + (x(1) - x(0)) / 2 - L}" height="${Ht - T - B}" fill="#f2f1ec"/><text x="${L + 4}" y="${T + 12}" font-size="10.5" fill="#5d6170">reference</text>`;
    for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${(100 * v).toFixed(0)}%</text>`; }
    s += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="#b9b7ae"/>`;
    for (let i = 0; i < VOY; i++) s += `<text x="${x(i)}" y="${Ht - 12}" font-size="11" text-anchor="middle" fill="#5d6170">V${i + 1}</text>`;
    for (const se of ser) { const pts = se.d.map((v, i) => (v === null ? null : [x(i), y(v)])).filter(Boolean); s += `<path d="${pts.map((q, i) => `${i ? "L" : "M"}${q[0].toFixed(1)},${q[1].toFixed(1)}`).join("")}" fill="none" stroke="${se.c}" stroke-width="${se.w}"${se.dash ? ` stroke-dasharray="${se.dash}"` : ""}/>` + pts.map((q) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="3" fill="${se.c}"/>`).join(""); }
    return s + "</svg>" + `<div class="row small" style="gap:14px">${ser.map((se) => `<span><span style="display:inline-block;width:12px;height:3px;background:${se.c};vertical-align:middle"></span> ${se.n}</span>`).join("")}</div>`;
  }

  // Hour map: one row per check; light band = planted hours, dark tick = flagged hours.
  function hourMap(A) {
    const tot = A.voyages.reduce((s, V) => s + V.L, 0), W = 640, L = 112, rowH = 18, Ht = CHECKS.length * rowH + 22, sc = (W - L - 4) / tot;
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Planted and flagged hours per check">`, x0 = L;
    A.voyages.forEach((V, v) => {
      CHECKS.forEach((c, ci) => { const yy = 4 + ci * rowH; V.H.forEach((x, h) => { const px = x0 + h * sc; if (x.planted[c.key]) s += `<rect x="${px.toFixed(2)}" y="${yy}" width="${(sc + 0.05).toFixed(2)}" height="${rowH - 4}" fill="#fdf1d8"/>`; if (A.chk[v].fl[c.key].has(h)) s += `<rect x="${px.toFixed(2)}" y="${yy + 4}" width="${(sc + 0.05).toFixed(2)}" height="${rowH - 12}" fill="${x.planted[c.key] || faulty(x) ? "#1f7a4d" : "#b3261e"}"/>`; }); });
      s += `<line x1="${x0}" x2="${x0}" y1="2" y2="${Ht - 18}" stroke="#d6d4cc"/><text x="${x0 + (V.L * sc) / 2}" y="${Ht - 4}" font-size="10.5" text-anchor="middle" fill="#5d6170">V${v + 1}</text>`;
      x0 += V.L * sc;
    });
    CHECKS.forEach((c, ci) => (s += `<text x="${L - 6}" y="${4 + ci * rowH + 11}" font-size="11" text-anchor="end" fill="#17181c">${c.label}</text>`));
    return s + "</svg>" + `<div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:10px;background:#fdf1d8;vertical-align:middle"></span> planted fault</span><span><span style="display:inline-block;width:12px;height:4px;background:#1f7a4d;vertical-align:middle"></span> flagged, a planted fault is there</span><span><span style="display:inline-block;width:12px;height:4px;background:#b3261e;vertical-align:middle"></span> flagged, clean hour</span></div>`;
  }

  const $ = (id) => document.getElementById(id);
  function params() {
    const on = {}; CHECKS.forEach((c) => (on[c.key] = $("svo-c-" + c.key).checked));
    return { on, split: $("svo-c-split").checked, frozenRun: +$("svo-frz").value, driftKn: +$("svo-drift").value, fuelTol: +$("svo-tol").value };
  }
  function render() {
    const p = params(); $("svo-frz-v").textContent = p.frozenRun; $("svo-drift-v").textContent = p.driftKn.toFixed(2); $("svo-tol-v").textContent = p.fuelTol;
    const A = analyse($("svo-vessel").value, p), last = VOY - 1;
    const flaggedHours = A.voyages.reduce((s, V, v) => s + V.H.filter((x, h) => EXCL.some((k) => p.on[k] && A.chk[v].fl[k].has(h))).length, 0);
    const totHours = A.voyages.reduce((s, V) => s + V.L, 0);
    $("svo-stats").innerHTML = [
      ["Voyages 3-8, mean excess fuel", `${pct(judged(A.cur.per))} <small>raw ${pct(judged(A.raw.per))}</small>`, `Planted condition: ${pct(judged(A.truth.map((t) => ({ fig: t }))))}`],
      [`Voyage ${VOY}, excess fuel`, `${pct(A.cur.per[last].fig)} <small>raw ${pct(A.raw.per[last].fig)}</small>`, `Planted condition: ${pct(A.truth[last])}`],
      ["Hours excluded", `${flaggedHours} <small>of ${totHours}</small>`, `Baseline fitted on ${A.cur.fitHours} clean hours, speed exponent ${A.cur.nExp.toFixed(2)}`],
    ].map(([l, v, n]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="note">${n}</div></div>`).join("");
    $("svo-chart").innerHTML = `<div class="label">Excess fuel against the baseline, per voyage (${A.vs.name}, synthetic)</div>` + chart(A);
    $("svo-map").innerHTML = `<div class="label">Which hours each check flagged</div>` + hourMap(A);
    const fv = (f) => `V${f.v + 1}` + (f.tag ? ` · ${f.tag === "stw" ? "speed log" : f.tag === "ws" || f.tag === "wind" ? "wind" : "fuel flow"}` : " · noon reports");
    const body = A.rows.map((r) => {
      const status = !p.on[r.key] ? `<span class="pill info">check off</span>` : r.key === "tz" ? (A.chk[r.fault.v].note.tz.hit ? `<span class="pill good">found, shifted ${A.chk[r.fault.v].note.tz.best > 0 ? "+" : ""}${A.chk[r.fault.v].note.tz.best} h</span>` : `<span class="pill bad">missed</span>`) : r.hit ? `<span class="pill good">found</span>` : `<span class="pill bad">missed</span>`;
      const extra = r.key === "tz" && r.tzExtra > 0 ? `<div class="note">without it the fuel check flags ${r.tzExtra} more hours on this voyage</div>` : "";
      return `<tr><td><b>${r.label}</b><div class="note">${r.what}</div></td><td class="mono">${fv(r.fault)}</td><td class="mono">${r.planted}</td><td class="mono">${p.on[r.key] ? r.hit : "-"}</td><td class="mono">${p.on[r.key] ? r.clean : "-"}</td><td>${status}${extra}</td><td class="mono">${r.corr === null ? "-" : pp(r.corr)}</td></tr>`;
    }).join("");
    const splitRow = `<tr><td><b>Baseline from earlier voyages only</b><div class="note">fit on clean hours of voyages 1-2, judge 3-8</div></td><td class="mono">all</td><td class="mono">-</td><td class="mono">-</td><td class="mono">-</td><td>${p.split ? `<span class="pill good">on</span>` : `<span class="pill info">off: baseline sees the judged voyages</span>`}</td><td class="mono">${A.splitCorr === null ? "-" : pp(A.splitCorr) + " (mean V3-8)"}</td></tr>`;
    $("svo-faults").innerHTML = `<table><tr><th>Check</th><th>Planted in</th><th>Hours affected</th><th>Flagged, this fault</th><th>Flagged, clean hour</th><th>Result</th><th>Change to that voyage's figure</th></tr>${body}${splitRow}</table>`;
    const record = { vessel: A.vs.name + " (synthetic)", baseline: { fittedOn: p.split ? "voyages 1-2, clean hours" : "all voyages", hours: A.cur.fitHours, speedExponent: +A.cur.nExp.toFixed(2) },
      voyages: A.cur.per.map((q, v) => ({ voyage: v + 1, excessFuelPct: q.fig === null ? null : +(100 * q.fig).toFixed(1), hoursUsed: q.hours, hoursTotal: q.of, flags: CHECKS.filter((c) => p.on[c.key] && A.chk[v].fl[c.key].size).map((c) => `${c.key}:${A.chk[v].fl[c.key].size}h`) })) };
    $("svo-json").textContent = JSON.stringify(record, null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    ["svo-vessel", "svo-frz", "svo-drift", "svo-tol", "svo-c-split", ...CHECKS.map((c) => "svo-c-" + c.key)].forEach((id) => { const el = $(id); el.oninput = render; el.onchange = render; });
    render();
  });
})();
