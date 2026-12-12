/* CAN signal decode test set (demo). Eight synthetic two-second CAN logs from an 8-cell battery module, generated as
   raw frames from a small invented message spec, with planted issues (a dropped frame, a message that stops,
   out-of-range cell voltages, an over-temperature sensor, charging current that needs a signed decode). A reference
   decoder computes the expected values and alerts; two decoder releases with realistic bugs are run on the same
   bytes and scored. Message IDs, limits and data are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // Synthetic message spec. All signals little-endian. Every message is sent every 100 ms.
  const SPEC = [
    ["0x1A0", "PACK_STATUS", "bytes 0-1 pack voltage, uint16 × 0.01 V · bytes 2-3 pack current, int16 × 0.1 A (negative = charging)"],
    ["0x1B0", "CELLS_1_4", "four uint16 × 0.001 V, cells 1 to 4"], ["0x1B1", "CELLS_5_8", "four uint16 × 0.001 V, cells 5 to 8"],
    ["0x1C0", "TEMPS_A", "bytes 0-3 sensors 1 to 4, uint8, offset −40 °C"], ["0x1C1", "TEMPS_B", "bytes 0-3 sensors 5 to 8, same format (rev B modules only)"],
  ];
  const PERIOD = 0.1, DUR = 2.0, N = 20, LIM = { vMin: 2.5, vMax: 4.2, tMax: 60 };
  const hex = (b) => b.map((x) => x.toString(16).toUpperCase().padStart(2, "0")).join("");
  const u16 = (v) => [v & 255, (v >> 8) & 255], i16 = (v) => u16(v < 0 ? v + 65536 : v);

  // Log recipes: base cell voltage and slope (mV), current (A), temperatures, and planted events.
  const LOGS = [
    { id: "G01", title: "Idle at rest, clean", tags: ["clean"], rev: "A", v: 3650, dv: 0, amps: 0.3, tA: 25, tB: 0 },
    { id: "G02", title: "Driving, one CELLS_5_8 frame dropped", tags: ["dropped frame"], rev: "A", v: 3560, dv: -2, amps: 82.4, tA: 31, tB: 0, drop: { id: "0x1B1", at: [9] } },
    { id: "G03", title: "Deep discharge, cell 6 dips below 2.50 V", tags: ["out of range"], rev: "A", v: 3020, dv: -3, amps: 118.6, tA: 37, tB: 0, cell: { n: 6, from: 12, to: 14, mv: 2410 } },
    { id: "G04", title: "Charging at 45 A", tags: ["signed current"], rev: "A", v: 3940, dv: 2, amps: -45.0, tA: 29, tB: 0 },
    { id: "G05", title: "Charging, cell 3 rises above 4.20 V", tags: ["signed current", "out of range"], rev: "A", v: 4150, dv: 1, amps: -30.2, tA: 33, tB: 0, cell: { n: 3, from: 15, to: 19, mv: 4270 } },
    { id: "G06", title: "Rev B module on a warm day", tags: ["rev B"], rev: "B", v: 3700, dv: -1, amps: 40.5, tA: 34, tB: 41 },
    { id: "G07", title: "Rev B module, sensor 6 over 60 °C", tags: ["rev B", "out of range"], rev: "B", v: 3610, dv: -1, amps: 95.0, tA: 44, tB: 52, hot: { n: 6, from: 14, c: 63 } },
    { id: "G08", title: "TEMPS_A stops after 1.2 s", tags: ["timeout"], rev: "A", v: 3700, dv: 0, amps: 12.0, tA: 27, tB: 0, drop: { id: "0x1C0", at: [12, 13, 14, 15, 16, 17, 18, 19] } },
  ];
  function frames(L) {
    const r = rng(parseInt(L.id.slice(1), 10) * 7919), out = [], offs = [0, -4, 3, 6, -2, 5, -6, 1];
    for (let k = 0; k < N; k++) {
      const t0 = k * PERIOD;
      const cells = offs.map((o, i) => { let mv = Math.round(L.v + L.dv * k + o + (r() - 0.5) * 3); if (L.cell && L.cell.n === i + 1 && k >= L.cell.from && k <= L.cell.to) mv = L.cell.mv + Math.round(r() * 6); return mv; });
      const temps = [0, 1, 2, 3].map((i) => Math.round(L.tA + i * 0.7 + r())), tb = [0, 1, 2, 3].map((i) => (L.hot && L.hot.n === i + 5 && k >= L.hot.from ? L.hot.c : Math.round(L.tB + i * 0.5 + r())));
      const pack = Math.round(cells.reduce((s, v) => s + v, 0) / 10), amps = Math.round((L.amps + (r() - 0.5) * 0.4) * 10);
      const msgs = [["0x1A0", 0, [...u16(pack), ...i16(amps), 0, 0, 0, 0]], ["0x1B0", 2, cells.slice(0, 4).flatMap(u16)], ["0x1B1", 4, cells.slice(4).flatMap(u16)], ["0x1C0", 6, [...temps.map((x) => x + 40), 0, 0, 0, 0]]];
      if (L.rev === "B") msgs.push(["0x1C1", 8, [...tb.map((x) => x + 40), 0, 0, 0, 0]]);
      for (const [id, ms, data] of msgs) { if (L.drop && L.drop.id === id && L.drop.at.includes(k)) continue; out.push({ t: +(t0 + ms / 1000 + Math.round(r() * 2) / 1000).toFixed(3), id, data }); }
    }
    return out.sort((a, b) => a.t - b.t);
  }
  LOGS.forEach((L) => (L.frames = frames(L)));

  // Decoder. The options are where the releases differ.
  function decode(L, opt) {
    const o = { signed: true, gap: 1.5, tempBOffset: -40, ...opt }, cell = Array(8).fill(null).map(() => []), temp = Array(8).fill(null).map(() => []), cur = [], alerts = new Set(), series = [];
    let missing = 0;
    for (const f of L.frames) {
      const d = f.data, w = (i) => d[i] | (d[i + 1] << 8);
      if (f.id === "0x1A0") { const raw = w(2); cur.push(((o.signed && raw > 32767 ? raw - 65536 : raw) * 0.1)); }
      if (f.id === "0x1B0" || f.id === "0x1B1") for (let i = 0; i < 4; i++) cell[(f.id === "0x1B1" ? 4 : 0) + i].push({ t: f.t, v: w(2 * i) * 0.001 });
      if (f.id === "0x1C0" || f.id === "0x1C1") for (let i = 0; i < 4; i++) temp[(f.id === "0x1C1" ? 4 : 0) + i].push({ t: f.t, v: d[i] + (f.id === "0x1C1" ? o.tempBOffset : -40) });
    }
    for (const id of [...new Set(L.frames.map((f) => f.id))]) {
      const ts = L.frames.filter((f) => f.id === id).map((f) => f.t);
      for (let i = 1; i < ts.length; i++) { const dt = ts[i] - ts[i - 1]; if (dt > o.gap * PERIOD) { missing += Math.round(dt / PERIOD) - 1; alerts.add("dropped " + id); } }
      const tail = Math.floor((DUR - ts[ts.length - 1]) / PERIOD + 0.05); if (tail >= 3) { missing += tail; alerts.add("timeout " + id); }
    }
    cell.forEach((xs, i) => { if (xs.some((x) => x.v < LIM.vMin)) alerts.add(`undervoltage cell ${i + 1}`); if (xs.some((x) => x.v > LIM.vMax)) alerts.add(`overvoltage cell ${i + 1}`); });
    temp.forEach((xs, i) => { if (xs.some((x) => x.v > LIM.tMax)) alerts.add(`overtemp sensor ${i + 1}`); });
    const allV = cell.flat().map((x) => x.v), allT = temp.flat().map((x) => x.v);
    const at = (arr, k, fn, none) => fn(...arr.map((xs) => (xs.find((x) => Math.round(x.t * 10) === k) || { v: none }).v));
    for (let k = 0; k < N; k++) { const lo = at(cell, k, Math.min, Infinity), up = at(cell, k, Math.max, -Infinity), hi = at(temp, k, Math.max, -Infinity); series.push({ k, lo: isFinite(lo) ? lo : null, up: isFinite(up) ? up : null, hi: isFinite(hi) ? hi : null }); }
    return { min_cell: +Math.min(...allV).toFixed(3), max_cell: +Math.max(...allV).toFixed(3), mean_current: +(cur.reduce((s, v) => s + v, 0) / cur.length).toFixed(2), max_temp: Math.max(...allT), missing, alerts: [...alerts].sort(), series };
  }
  const DECODERS = { reference: {}, "Decoder v1 (synthetic)": { signed: false, gap: 2.5 }, "Decoder v2 (synthetic)": { tempBOffset: 0 } };
  const run = (opt) => Object.fromEntries(LOGS.map((L) => { const { series, ...x } = decode(L, opt); void series; return [L.id, x]; }));
  const GOLD = run(DECODERS.reference);
  const CASES = LOGS.map((L) => ({ id: L.id, title: L.title, tags: L.tags, expected: GOLD[L.id] }));
  const FIELDS = [
    { key: "min_cell", label: "Lowest cell (V)", type: "num", tol: 0.0005 }, { key: "max_cell", label: "Highest cell (V)", type: "num", tol: 0.0005 },
    { key: "mean_current", label: "Mean pack current (A)", type: "num", tol: 0.05 }, { key: "max_temp", label: "Hottest sensor (°C)", type: "num", tol: 0.5 },
    { key: "missing", label: "Missing frames", type: "num", tol: 0 }, { key: "alerts", label: "Alerts", type: "set", critical: true },
  ];
  const RELEASES = { "Decoder v1 (synthetic)": run(DECODERS["Decoder v1 (synthetic)"]), "Decoder v2 (synthetic)": run(DECODERS["Decoder v2 (synthetic)"]) };

  function chart(L) {
    const ref = decode(L, {}), v2 = decode(L, DECODERS["Decoder v2 (synthetic)"]), W = 640, H = 150, X0 = 40, xs = (k) => X0 + (k * (W - X0 - 10)) / (N - 1);
    const panel = (lo, hi, lims, unit, y0, lines) => {
      const y = (v) => y0 + 8 + (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (H - 30);
      let o = `<text x="${X0}" y="${y0 + 4}" font-size="10" fill="#5d6170">${unit}</text><text x="0" y="${y(lo) + 3}" font-size="9" fill="#5d6170">${lo}</text><text x="0" y="${y(hi) + 3}" font-size="9" fill="#5d6170">${hi}</text>`;
      for (const lim of lims) o += `<line x1="${X0}" x2="${W}" y1="${y(lim)}" y2="${y(lim)}" stroke="#b3261e" stroke-dasharray="4 3"/><text x="${W - 4}" y="${y(lim) - 3}" text-anchor="end" font-size="9" fill="#b3261e">limit ${lim}</text>`;
      for (const [s, key, col, dash] of lines) { const pts = s.series.filter((p) => p[key] != null).map((p) => `${xs(p.k).toFixed(1)},${y(p[key]).toFixed(1)}`); o += `<polyline points="${pts.join(" ")}" fill="none" stroke="${col}" stroke-width="2" ${dash ? 'stroke-dasharray="5 4"' : ""}/>`; }
      return o;
    };
    const missingTicks = ["0x1A0", "0x1B0", "0x1B1", "0x1C0", "0x1C1"].filter((id) => L.rev === "B" || id !== "0x1C1").map((id, j) => { const got = new Set(L.frames.filter((f) => f.id === id).map((f) => Math.round(f.t * 10))); return `<text x="0" y="${2 * H + 22 + j * 12}" font-size="9" fill="#5d6170">${id}</text>` + [...Array(N).keys()].map((k) => `<rect x="${xs(k) - 4}" y="${2 * H + 14 + j * 12}" width="8" height="9" fill="${got.has(k) ? "#c9e6d4" : "#b3261e"}"/>`).join(""); }).join("");
    return `<svg viewBox="0 0 ${W} ${2 * H + 80}" width="100%" style="max-width:${W}px;font-family:var(--sans)" role="img" aria-label="Decoded signals over two seconds">${panel(2.3, 4.4, [LIM.vMin, LIM.vMax], "lowest and highest cell, V", 0, [[ref, "lo", "#17181c"], [ref, "up", "#5d6170"]])}${panel(0, 110, [LIM.tMax], "hottest sensor, °C", H, [[ref, "hi", "#17181c"], [v2, "hi", "#2f5bea", true]])}${missingTicks}</svg>
      <div class="note small">Black: reference decoder. Blue dashed: decoder v2. Bottom rows: each 100 ms slot per message, red where no frame arrived.</div>`;
  }
  function showLog() {
    const L = LOGS.find((x) => x.id === document.getElementById("zl-log").value), ref = decode(L, {});
    const rows = [["Reference", ref]].concat(Object.keys(RELEASES).map((n) => [n.replace(" (synthetic)", ""), decode(L, DECODERS[n])]));
    document.getElementById("zl-view").innerHTML = `${chart(L)}<div class="tablewrap" style="margin-top:10px"><table><tr><th>Decoder</th>${FIELDS.map((f) => `<th>${esc(f.label)}</th>`).join("")}</tr>${rows.map(([n, d]) => `<tr><td><b>${esc(n)}</b></td>${FIELDS.map((f) => { const v = d[f.key], bad = n !== "Reference" && JSON.stringify(v) !== JSON.stringify(ref[f.key]) && !(f.type === "num" && Math.abs(v - ref[f.key]) <= f.tol); return `<td class="mono small" style="${bad ? "background:var(--bad-soft)" : ""}">${esc(Array.isArray(v) ? v.join(", ") || "none" : v)}</td>`; }).join("")}</tr>`).join("")}</table></div>
      <details style="margin-top:8px"><summary>Raw frames (${L.frames.length}, candump style)</summary><pre style="max-height:240px">${L.frames.map((f) => `(${f.t.toFixed(3)}) can0 ${f.id.slice(2)}#${hex(f.data)}`).join("\n")}</pre></details>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("zl-spec").innerHTML = `<table><tr><th>ID</th><th>Message</th><th>Signals</th></tr>${SPEC.map(([id, n, s]) => `<tr><td class="mono">${id}</td><td class="mono">${n}</td><td class="small">${esc(s)}</td></tr>`).join("")}</table><div class="note small" style="padding:8px 10px">Synthetic limits for this set: cells ${LIM.vMin} to ${LIM.vMax} V, sensors at most ${LIM.tMax} °C, a gap over 1.5 periods is a dropped frame, three or more missing periods at the end is a timeout.</div>`;
    const sel = document.getElementById("zl-log"); sel.innerHTML = LOGS.map((L) => `<option value="${L.id}">${L.id} ${esc(L.title)}</option>`).join(""); sel.value = "G07"; sel.onchange = showLog; showLog();
    ReleaseScorer.mount({ mount: "zl-scorer", slug: "zelos-can-decode", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b> <span class="note">· ${LOGS.find((L) => L.id === c.id).frames.length} frames, module rev ${LOGS.find((L) => L.id === c.id).rev}</span>`,
      criticalLabel: "Logs with wrong alerts", criticalNote: "A missed alert hides a real fault; a false one sends someone after a fault that is not there." });
  });
})();
