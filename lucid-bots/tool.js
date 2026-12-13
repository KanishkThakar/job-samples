/* Flight log data checks (demo). Eight synthetic facade-washing flights logged at 1 Hz (position against the facade,
   rangefinder distance, pack voltage and current, pump state, ground speed). A checker flags log gaps, sensor dropouts,
   battery sag under spray load, drift near the facade and spraying while moving too fast, and writes a per-flight
   report. Issues were seeded on purpose, so the checker is scored against them. The log format, pack and thresholds
   are invented for the demo. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const SET = 2.5, DUR = 420;
  // Flight plan: take off, approach the facade, then passes of 40 s spraying at 0.6 m/s with 8 s step-downs, then retreat.
  function phase(t) {
    if (t < 15) return { mode: "takeoff", d: 8, spd: 0.5, pump: 0 };
    if (t < 27) return { mode: "approach", d: 8 - (5.5 * (t - 15)) / 12, spd: 0.46, pump: 0 };
    if (t >= 395) return { mode: "retreat", d: Math.min(8, SET + (t - 395) * 0.3), spd: 0.3, pump: 0 };
    const k = (t - 27) % 48; return k < 40 ? { mode: "pass", d: SET, spd: 0.6, pump: 1 } : { mode: "step", d: SET, spd: 0.3, pump: 0 };
  }
  function makeFlight(id, seed, o) {
    const r = rng(seed); const R = o.R || 0.03; let soc = 1; const rows = [];
    for (let t = 0; t <= DUR; t++) {
      const p = phase(t);
      let I = 41 + (p.pump ? 15 : 0) + (p.mode === "takeoff" ? 6 : 0) + 1.5 * gauss(r);
      let spd = Math.max(0, p.spd + 0.04 * gauss(r)), d = p.d + (p.mode === "pass" || p.mode === "step" ? 0.07 * gauss(r) : 0.1 * gauss(r));
      if (o.fast && t >= o.fast[0] && t < o.fast[0] + o.fast[1]) { spd = o.fast[2] + 0.05 * gauss(r); I += 4; }
      if (o.drift && t >= o.drift[0] && t < o.drift[0] + o.drift[1]) d -= o.drift[2] * Math.sin((Math.PI * (t - o.drift[0])) / o.drift[1]);
      soc -= I / 3600 / 16; // 16 Ah synthetic pack
      const V = 44.4 + 6 * soc - I * R + 0.05 * gauss(r);
      rows.push({ t, d: +d.toFixed(2), V: +V.toFixed(2), I: +I.toFixed(1), pump: p.pump, spd: +spd.toFixed(2), mode: p.mode });
    }
    if (o.drop) for (const row of rows) if (row.t >= o.drop[0] && row.t < o.drop[0] + o.drop[1]) row.d = null;
    let out = rows; if (o.gaps) out = rows.filter((row) => !o.gaps.some(([a, n]) => row.t >= a && row.t < a + n));
    return { id, note: o.note, seeded: o.seeded, rows: out };
  }
  const FLIGHTS = [
    makeFlight("F01", 11, { note: "Clean flight", seeded: [] }),
    makeFlight("F02", 12, { note: "Logger stalls twice", seeded: ["gaps"], gaps: [[130, 4], [301, 9]] }),
    makeFlight("F03", 13, { note: "Rangefinder drops out mid-pass", seeded: ["dropout"], drop: [212, 7] }),
    makeFlight("F04", 14, { note: "Ageing pack", seeded: ["sag"], R: 0.066 }),
    makeFlight("F05", 15, { note: "Gust close to the glass", seeded: ["drift"], drift: [250, 7, 1.3] }),
    makeFlight("F06", 16, { note: "Operator hurries a pass", seeded: ["fast"], fast: [150, 6, 1.8] }),
    makeFlight("F07", 17, { note: "Several small problems", seeded: ["gaps", "sag"], R: 0.052, gaps: [[88, 3]] }),
    makeFlight("F08", 18, { note: "Close to the limits, should pass", seeded: [], drift: [300, 6, 0.4], fast: [135, 4, 1.1] }),
  ];

  // ---- Checks ----
  function ols(X, y) { // normal equations, small p
    const p = X[0].length, A = Array.from({ length: p }, () => Array(p + 1).fill(0));
    X.forEach((x, i) => { for (let a = 0; a < p; a++) { for (let b = 0; b < p; b++) A[a][b] += x[a] * x[b]; A[a][p] += x[a] * y[i]; } });
    for (let c = 0; c < p; c++) { for (let i = 0; i < p; i++) if (i !== c) { const f = A[i][c] / A[c][c]; for (let j = c; j <= p; j++) A[i][j] -= f * A[c][j]; } }
    return A.map((row, i) => row[p] / row[i]);
  }
  // Runs of consecutive rows meeting a condition, at least `min` seconds long.
  function runs(rows, cond, min) {
    const out = []; let s = null;
    rows.forEach((row, i) => { const ok = cond(row, i); if (ok && s === null) s = i; if ((!ok || i === rows.length - 1) && s !== null) { const e = ok ? i : i - 1; if (rows[e].t - rows[s].t + 1 >= min) out.push({ a: rows[s].t, b: rows[e].t, rows: rows.slice(s, e + 1) }); s = null; } });
    return out;
  }
  function checkFlight(f, th) {
    const rows = f.rows, res = {};
    const gaps = []; for (let i = 1; i < rows.length; i++) { const dt = rows[i].t - rows[i - 1].t; if (dt > th.gap) gaps.push({ a: rows[i - 1].t, b: rows[i].t, dt }); }
    res.gaps = { flag: gaps.length > 0, text: gaps.length ? gaps.map((g) => `no rows for ${g.dt - 1} s after t=${g.a}`).join("; ") : "rows every second", spans: gaps.map((g) => [g.a, g.b]) };
    const drop = runs(rows, (row) => row.d === null, th.drop);
    res.dropout = { flag: drop.length > 0, text: drop.length ? drop.map((x) => `rangefinder empty t=${x.a} to ${x.b} (${x.b - x.a + 1} s)`).join("; ") : "rangefinder present throughout", spans: drop.map((x) => [x.a, x.b]) };
    const use = rows.filter((row) => row.mode !== "takeoff");
    const b = ols(use.map((row) => [1, row.t, row.I]), use.map((row) => row.V)); const Rm = -b[2] * 1000;
    const spray = rows.filter((row) => row.pump); const vmin = spray.reduce((m, row) => (row.V < m.V ? row : m), spray[0]);
    res.sag = { flag: Rm > th.R || vmin.V < th.vmin, R: Rm, text: `pack resistance from voltage against current ${Rm.toFixed(0)} mΩ; lowest voltage while spraying ${vmin.V} V at t=${vmin.t}`, spans: [] };
    const near = runs(rows, (row) => row.d !== null && row.d < SET + 1 && row.mode !== "approach" && row.mode !== "retreat" && Math.abs(row.d - SET) > th.drift, th.driftS);
    const dmin = rows.filter((row) => row.d !== null).reduce((m, row) => (row.d < m.d ? row : m));
    res.drift = { flag: near.length > 0 || dmin.d < th.dmin, text: (near.length ? near.map((x) => `off the ${SET} m line by up to ${Math.max(...x.rows.map((rr) => Math.abs(rr.d - SET))).toFixed(2)} m, t=${x.a} to ${x.b}`).join("; ") + "; " : "held the line; ") + `closest ${dmin.d} m at t=${dmin.t}`, spans: near.map((x) => [x.a, x.b]) };
    const fast = runs(rows, (row) => row.pump === 1 && row.spd > th.spd, th.spdS);
    res.fast = { flag: fast.length > 0, text: fast.length ? fast.map((x) => `spraying at up to ${Math.max(...x.rows.map((rr) => rr.spd)).toFixed(2)} m/s, t=${x.a} to ${x.b}`).join("; ") : `top speed while spraying ${Math.max(...spray.map((row) => row.spd)).toFixed(2)} m/s`, spans: fast.map((x) => [x.a, x.b]) };
    return res;
  }
  const CHECKS = { gaps: "Log gaps", dropout: "Sensor dropout", sag: "Battery sag under load", drift: "Drift near facade", fast: "Spraying too fast" };
  const th = () => Object.fromEntries(["gap", "drop", "R", "vmin", "drift", "driftS", "dmin", "spd", "spdS"].map((k) => [k, +document.getElementById("lb-" + k).value]));

  function chart(f, res) {
    const W = 640, PH = 92, L = 46, Rr = 10, X = (t) => L + ((W - L - Rr) * t) / DUR;
    const panels = [
      { key: "V", label: "Voltage (V)", lo: 40, hi: 51, color: "#2f5bea", line: [[th().vmin, "#b3261e"]] },
      { key: "d", label: "Facade dist. (m)", lo: 0, hi: 8.5, color: "#1f7a4d", line: [[SET, "#5d6170"], [th().dmin, "#b3261e"]] },
      { key: "spd", label: "Speed (m/s)", lo: 0, hi: 2.2, color: "#8a5a00", line: [[th().spd, "#b3261e"]] },
    ];
    const H = panels.length * (PH + 14) + 22; let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Telemetry for ${f.id}">`;
    const spray = runs(f.rows, (row) => row.pump === 1, 1);
    panels.forEach((p, k) => {
      const y0 = 6 + k * (PH + 14), Y = (v) => y0 + PH * (1 - (v - p.lo) / (p.hi - p.lo));
      spray.forEach((x) => (s += `<rect x="${X(x.a)}" y="${y0}" width="${X(x.b + 1) - X(x.a)}" height="${PH}" fill="#e8eefe"/>`));
      Object.values(res).forEach((c) => c.spans.forEach(([a, b]) => (s += `<rect x="${X(a)}" y="${y0}" width="${Math.max(2, X(b + 1) - X(a))}" height="${PH}" fill="#fbe7e5"/>`)));
      s += `<rect x="${L}" y="${y0}" width="${W - L - Rr}" height="${PH}" fill="none" stroke="#e3e1da"/><text x="${L - 4}" y="${y0 + 11}" font-size="10" text-anchor="end" fill="#5d6170">${p.hi}</text><text x="${L - 4}" y="${y0 + PH}" font-size="10" text-anchor="end" fill="#5d6170">${p.lo}</text><text x="${L + 6}" y="${y0 + 12}" font-size="11" fill="#17181c">${p.label}</text>`;
      p.line.forEach(([v, c]) => (s += `<line x1="${L}" x2="${W - Rr}" y1="${Y(v)}" y2="${Y(v)}" stroke="${c}" stroke-dasharray="4 3"/>`));
      let path = "", pen = false, last = null;
      f.rows.forEach((row) => { const v = row[p.key]; const gap = last !== null && row.t - last > 1; if (v === null || gap) pen = false; if (v !== null) { path += `${pen ? "L" : "M"}${X(row.t).toFixed(1)},${Y(Math.max(p.lo, Math.min(p.hi, v))).toFixed(1)}`; pen = true; } last = row.t; });
      s += `<path d="${path}" fill="none" stroke="${p.color}" stroke-width="1.3"/>`;
    });
    for (let t = 0; t <= DUR; t += 60) s += `<text x="${X(t)}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#5d6170">${t}s</text>`;
    return s + "</svg>";
  }
  let sel = "F04";
  function render() {
    const T = th(); Object.keys(T).forEach((k) => { const e = document.getElementById("lb-" + k + "-v"); if (e) e.textContent = T[k]; });
    const all = FLIGHTS.map((f) => ({ f, res: checkFlight(f, T) }));
    let agree = 0, total = 0; const off = [];
    all.forEach(({ f, res }) => Object.keys(CHECKS).forEach((k) => { total++; const want = f.seeded.includes(k); if (res[k].flag === want) agree++; else off.push(`${f.id} ${CHECKS[k].toLowerCase()}: ${want ? "missed" : "false flag"}`); }));
    const Rs = all.map((x) => x.res.sag.R).sort((a, b) => a - b), med = (Rs[3] + Rs[4]) / 2;
    document.getElementById("lb-grid").innerHTML = `<table><tr><th>Flight</th>${Object.values(CHECKS).map((c) => `<th>${c}</th>`).join("")}<th>Seeded</th></tr>${all.map(({ f, res }) => `<tr style="cursor:pointer${f.id === sel ? ";background:var(--accent-soft)" : ""}" data-f="${f.id}"><td><b>${f.id}</b> <span class="small note">${esc(f.note)}</span></td>${Object.keys(CHECKS).map((k) => `<td>${res[k].flag ? '<span class="pill bad">flag</span>' : '<span class="pill good">ok</span>'}</td>`).join("")}<td class="small">${f.seeded.map((k) => CHECKS[k]).join(", ") || "nothing"}</td></tr>`).join("")}</table>
      <div class="small" style="padding:8px 10px">${agree}/${total} flight-check results match the seeded issues${off.length ? `: <span class="pill warn">${off.map(esc).join("; ")}</span>` : ""}. Fleet median pack resistance ${med.toFixed(0)} mΩ. Click a flight for its report.</div>`;
    document.getElementById("lb-grid").onclick = (e) => { const tr = e.target.closest && e.target.closest("[data-f]"); if (tr) { sel = tr.dataset.f; render(); } };
    const { f, res } = all.find((x) => x.f.id === sel);
    const n = Object.values(res).filter((c) => c.flag).length;
    document.getElementById("lb-report").innerHTML = `<div class="label">Report for ${f.id} · ${f.rows.length} rows · ${n ? `<span class="pill bad">${n} check${n > 1 ? "s" : ""} flagged</span>` : '<span class="pill good">nothing flagged</span>'}</div>
      ${Object.entries(CHECKS).map(([k, c]) => `<div class="small" style="margin:5px 0">${res[k].flag ? '<span class="pill bad">flag</span>' : '<span class="pill good">ok</span>'} <b>${c}</b>: ${esc(res[k].text)}${k === "sag" ? ` (fleet median ${med.toFixed(0)} mΩ)` : ""}</div>`).join("")}`;
    document.getElementById("lb-chart").innerHTML = chart(f, res);
  }
  window.addEventListener("DOMContentLoaded", () => {
    const D = { gap: 1.5, drop: 3, R: 45, vmin: 44, drift: 0.5, driftS: 3, dmin: 1.5, spd: 1.2, spdS: 2 };
    Object.entries(D).forEach(([k, v]) => { const e = document.getElementById("lb-" + k); e.value = String(v); e.oninput = render; });
    render();
  });
})();
