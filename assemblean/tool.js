/* Instant quote backtest (demo). A synthetic log of manufacturing requests (3D file as the calculator reads it,
   process, material, quantity, final agreed price), with file problems planted on purpose, and a replay that runs
   each calculator version over the requests in date order, calibrating only on final prices known at that date.
   It reports price error per process, quantity band and file issue, and how much better a version looks when it
   is scored on the same orders it was tuned on. Every request, price and cost rate is invented; material densities
   are approximate public values. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const INCH3 = Math.pow(25.4, 3);

  // ---- Materials: density g/cm3 (approximate public values), price per kg (synthetic), hardness factor for machining.
  const MAT = {
    "Aluminium 6082": { rho: 2.7, eur: 6, hard: 1 }, "Stainless 1.4404": { rho: 8.0, eur: 9, hard: 1.8 }, "POM": { rho: 1.41, eur: 5, hard: 0.8 },
    "Steel DC01 sheet": { rho: 7.85, eur: 1.8, hard: 1 }, "Aluminium 5754 sheet": { rho: 2.66, eur: 5, hard: 1 },
    "PU resin (ABS-like)": { rho: 1.1, eur: 40, hard: 1 }, "ABS": { rho: 1.05, eur: 2.8, hard: 1 }, "PA6 GF30": { rho: 1.36, eur: 4, hard: 1 },
    "Aluminium die-cast alloy": { rho: 2.7, eur: 3.2, hard: 1 }, "Zinc ZAMAK 5": { rho: 6.6, eur: 3.5, hard: 1 },
  };
  const ALU = ["Aluminium 6082", "Aluminium 5754 sheet", "Aluminium die-cast alloy"];
  // ---- Processes: materials, quantity range, part volume range (cm3), which planted issues can occur.
  const PROC = {
    "CNC milling": { mats: ["Aluminium 6082", "Stainless 1.4404", "POM"], q: [1, 300], v: [5, 400], issues: ["unit", "tol", "threads", "thin", "assembly"] },
    "CNC turning": { mats: ["Aluminium 6082", "Stainless 1.4404", "POM"], q: [5, 1000], v: [2, 80], issues: ["unit", "tol", "threads", "assembly"] },
    "Sheet metal": { mats: ["Steel DC01 sheet", "Aluminium 5754 sheet"], q: [5, 2000], v: [10, 300], issues: ["unit", "assembly"] },
    "Vacuum casting": { mats: ["PU resin (ABS-like)"], q: [5, 50], v: [20, 300], issues: ["unit", "thin"] },
    "Injection moulding": { mats: ["ABS", "PA6 GF30"], q: [1000, 20000], v: [2, 120], issues: ["tol", "thin"] },
    "Die casting": { mats: ["Aluminium die-cast alloy", "Zinc ZAMAK 5"], q: [500, 10000], v: [10, 250], issues: ["tol", "threads", "thin"] },
  };
  const ISSUE = { none: "No planted issue", unit: "Inch file read as mm", tol: "Tolerances missing", threads: "Threads missing", thin: "Thin walls", assembly: "Assembly as one body", tiny: "Genuinely tiny part" };
  const ISSUE_COL = { none: "#9aa0ad", unit: "#b3261e", tol: "#8a5a00", threads: "#c77700", thin: "#6b4fbb", assembly: "#2f5bea", tiny: "#1f7a4d" };

  // ---- Cost model. The same structure prices the real order (true geometry) and the calculator (geometry as read).
  function cost(p, m, vol, qty, tol, threads, thin) {
    const M = MAT[m], kg = (vol * M.rho) / 1000;
    const v = Math.max(vol, 0.01);
    switch (p) {
      case "CNC milling": return 120 + qty * (kg * M.eur * 1.6 + 1.2 * (6 + 0.9 * Math.pow(v, 0.75) * M.hard + 4 * tol + 3 * threads) * (thin ? 1.35 : 1));
      case "CNC turning": return 80 + qty * (kg * M.eur * 1.6 + 1.0 * (3 + 0.6 * Math.pow(v, 0.75) * M.hard + 3 * tol + 2.5 * threads));
      case "Sheet metal": return 60 + qty * (kg * M.eur * 1.3 + 0.9 * (2 + 0.15 * Math.pow(v, 0.9) + 2 * tol + 0.8 * threads));
      case "Vacuum casting": return Math.ceil(qty / 20) * (350 + 4 * Math.pow(v, 0.8)) * (thin ? 1.3 : 1) + qty * (kg * M.eur * 1.5 + 12 + 0.2 * v + 5 * tol + 3 * threads);
      case "Injection moulding": return 4500 + 60 * Math.pow(v, 0.8) + 900 * tol + 400 * threads + (thin ? 1800 : 0) + qty * (kg * M.eur * 1.1 + 0.35 + 0.004 * v);
      case "Die casting": return 9000 + 80 * Math.pow(v, 0.8) + 1200 * tol + 500 * threads + (thin ? 2500 : 0) + qty * (kg * M.eur * 1.1 + 0.8 + 0.006 * v + 0.5 * threads);
    }
    return NaN;
  }
  const BAND = (q) => (q < 10 ? "1 to 9" : q < 100 ? "10 to 99" : q < 1000 ? "100 to 999" : "1,000+");

  // ---- Synthetic request log.
  function makeRequests(seed) {
    const r = rng(seed); const pick = (a) => a[Math.floor(r() * a.length)];
    const pool = [].concat(Array(7).fill("unit"), Array(8).fill("tol"), Array(7).fill("threads"), Array(7).fill("thin"), Array(7).fill("assembly"), Array(2).fill("tiny"), Array(58).fill("none"));
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const t0 = Date.UTC(2026, 0, 5), out = [];
    pool.forEach((issue, i) => {
      const procs = Object.keys(PROC).filter((p) => issue === "none" || (issue === "tiny" ? p === "CNC turning" : PROC[p].issues.includes(issue)));
      const p = pick(procs), P = PROC[p], m = pick(P.mats);
      const qty = Math.round(Math.exp(Math.log(P.q[0]) + r() * (Math.log(P.q[1]) - Math.log(P.q[0]))));
      let vol = +(Math.exp(Math.log(P.v[0]) + r() * (Math.log(P.v[1]) - Math.log(P.v[0])))).toFixed(2);
      if (issue === "tiny") vol = +(0.05 + 0.08 * r()).toFixed(3);
      const aspect = 1.5 + 1.5 * r(), bbox = +(10 * Math.cbrt(vol) * aspect).toFixed(1);
      let tol = r() < 0.5 ? 0 : 1 + Math.floor(r() * 3), threads = p === "Sheet metal" || p === "Vacuum casting" || p === "Injection moulding" ? 0 : Math.floor(r() * 3);
      if (issue === "tol") tol = 2 + Math.floor(r() * 3);
      if (issue === "threads") threads = 3 + Math.floor(r() * 4);
      const thin = issue === "thin", bodies = issue === "assembly" ? 3 + Math.floor(r() * 2) : 1;
      const fmt = issue === "unit" || issue === "tiny" || r() < 0.3 ? "STL" : "STEP";
      const date = new Date(t0 + i * 3.4 * 864e5 + Math.floor(r() * 2) * 864e5).toISOString().slice(0, 10);
      // True order price: each body of an assembly is its own part with its own setup, plus assembly labour.
      const drift = ALU.includes(m) && date >= "2026-06-01" ? 1.15 : 1;          // synthetic aluminium price rise
      let truth = 0; for (let b = 0; b < bodies; b++) truth += cost(p, m, (vol / bodies) * (0.7 + 0.6 * (b % 2)), qty, tol, threads, thin);
      if (bodies > 1) truth += qty * 8;
      const final = Math.round(truth * 1.3 * drift * Math.exp(0.07 * gauss(r)));
      const read = {
        fmt, vol: issue === "unit" ? +(vol / INCH3).toFixed(5) : vol, bbox: issue === "unit" ? +(bbox / 25.4).toFixed(2) : bbox,
        tol: issue === "tol" ? 0 : tol, threads: issue === "threads" ? 0 : threads, wall: thin ? 0.6 : +(1.5 + 2 * r()).toFixed(1), bodies: 1,
      };
      out.push({ id: "RQ-9" + String(101 + i).padStart(3, "0"), date, process: p, material: m, qty, issue, read, truth: { vol, bbox, tol, threads, bodies }, final });
    });
    return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }
  const REQ = makeRequests(20261204);

  // ---- Calculator versions. raw() prices from the file as read; calibration learns a multiplier from final prices.
  const VERSIONS = {
    "Calculator 2026.1": { unitCheck: false, thinRule: false, tolFlag: false, cells: "process", stat: "median" },
    "Calculator 2026.2": { unitCheck: true, thinRule: true, tolFlag: true, cells: "process", stat: "median" },
    "Calculator 2026.2 retuned": { unitCheck: true, thinRule: true, tolFlag: true, cells: "process+band+material", stat: "mean", minCell: 1 },
  };
  function raw(V, q) {
    const f = q.read, flags = []; let vol = f.vol;
    if (V.unitCheck && f.fmt === "STL" && f.bbox < 15 && f.vol < 1) { vol = f.vol * INCH3; flags.push("STL looks like inches, scaled ×25.4"); }
    const thin = V.thinRule && f.wall < 1.0;
    if (thin) flags.push(`min wall ${f.wall} mm`);
    if (V.tolFlag && f.tol === 0 && /CNC|casting|moulding/i.test(q.process)) flags.push("no tolerance callouts, priced at ISO 2768-m");
    return { price: cost(q.process, q.material, vol, q.qty, f.tol, f.threads, thin), flags };
  }
  const cellOf = (V, q) => (V.cells === "process" ? q.process : q.process + "|" + BAND(q.qty) + "|" + q.material);
  const median = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  // mode "dated": only requests with an earlier date count. mode "same": every request counts, itself included.
  function backtest(V, mode) {
    const raws = REQ.map((q) => raw(V, q));
    return REQ.map((q, i) => {
      const known = REQ.map((x, j) => ({ x, j })).filter(({ x }) => mode === "same" || x.date < q.date);
      const ok = (r) => r >= 0.6 && r <= 2.5;   // past orders priced more than that far off are file problems, not rate drift
      const ratios = (cell) => known.filter(({ x }) => cellOf(V, x) === cell).map(({ x, j }) => x.final / raws[j].price).filter(ok);
      let rs = ratios(cellOf(V, q)), src = V.cells === "process" ? "process" : "process, quantity band and material";
      let need = V.minCell || 2;
      if (rs.length < need && V.cells !== "process") { need = 2; rs = known.filter(({ x }) => x.process === q.process).map(({ x, j }) => x.final / raws[j].price).filter(ok); src = "process (cell too small)"; }
      const mult = rs.length >= need ? (V.stat === "mean" ? mean(rs) : median(rs)) : 1.25;
      const quote = Math.round(raws[i].price * mult);
      return { q, quote, mult, src: rs.length >= need ? src : "default 1.25 (no history)", flags: raws[i].flags, err: (quote - q.final) / q.final };
    });
  }
  function summarise(rows) {
    const s = (xs) => ({ n: xs.length, mape: median(xs.map((x) => Math.abs(x.err))), bias: median(xs.map((x) => x.err)), hit: xs.filter((x) => Math.abs(x.err) <= 0.15).length, flagged: xs.filter((x) => x.flags.length).length });
    const by = (key) => { const g = {}; rows.forEach((x) => (g[key(x)] = g[key(x)] || []).push(x)); return Object.entries(g).map(([k, xs]) => [k, s(xs)]); };
    return { all: s(rows), process: by((x) => x.q.process), band: by((x) => BAND(x.q.qty)).sort((a, b) => ["1 to 9", "10 to 99", "100 to 999", "1,000+"].indexOf(a[0]) - ["1 to 9", "10 to 99", "100 to 999", "1,000+"].indexOf(b[0])), issue: by((x) => x.q.issue).sort((a, b) => Object.keys(ISSUE).indexOf(a[0]) - Object.keys(ISSUE).indexOf(b[0])) };
  }

  // ---- UI.
  const pc = (x) => (x * 100).toFixed(1) + "%";
  const sp = (x) => (x >= 0 ? "+" : "−") + Math.abs(x * 100).toFixed(1) + "%";
  const money = (x) => "€" + Math.round(x).toLocaleString("en-GB");
  function chart(rows) {
    const W = 860, Ht = 260, L = 46, R = 10, Tp = 12, B = 26, lim = Math.log(4);
    const d0 = Date.parse(REQ[0].date), d1 = Date.parse(REQ[REQ.length - 1].date);
    const X = (d) => L + ((Date.parse(d) - d0) / (d1 - d0)) * (W - L - R), Y = (e) => Tp + ((lim - Math.max(-lim, Math.min(lim, Math.log(1 + e)))) / (2 * lim)) * (Ht - Tp - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Quote divided by final price for each request, in date order">`;
    s += `<rect x="${L}" y="${Y(0.15)}" width="${W - L - R}" height="${Y(-0.15) - Y(0.15)}" fill="#e3f4ea"/>`;
    [0.25, 0.5, 1, 2, 4].forEach((v) => { const y = Y(v - 1); s += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="${v === 1 ? "#5d6170" : "#e3e1da"}"/><text x="${L - 6}" y="${y + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}×</text>`; });
    ["2026-01", "2026-03", "2026-05", "2026-07", "2026-09", "2026-11"].forEach((m) => { const x = X(m + "-01"); s += `<text x="${x}" y="${Ht - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${["Jan", "Mar", "May", "Jul", "Sep", "Nov"][(+m.slice(5) - 1) / 2]}</text>`; });
    rows.forEach((x) => { const c = ISSUE_COL[x.q.issue]; s += `<circle cx="${X(x.q.date).toFixed(1)}" cy="${Y(x.err).toFixed(1)}" r="${x.q.issue === "none" ? 3.2 : 4.6}" fill="${x.flags.length ? "#fff" : c}" stroke="${c}" stroke-width="2"><title>${x.q.id} · ${esc(x.q.process)} · ${esc(ISSUE[x.q.issue])} · quote ${money(x.quote)} vs final ${money(x.q.final)}${x.flags.length ? " · flagged: " + esc(x.flags.join("; ")) : ""}</title></circle>`; });
    s += "</svg>";
    return s + `<div class="row small" style="gap:12px">${Object.keys(ISSUE).map((k) => `<span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${ISSUE_COL[k]};vertical-align:middle"></span> ${ISSUE[k]}</span>`).join("")}<span class="note">Hollow: the version flagged the request. Green band: within ±15% of the final price.</span></div>`;
  }
  const table = (title, rows, label) => `<div class="card"><div class="label">${title}</div><table><tr><th>${label}</th><th>n</th><th>Median |error|</th><th>Median bias</th><th>Within ±15%</th><th>Flagged</th></tr>${rows.map(([k, v]) => `<tr><td>${esc(ISSUE[k] || k)}</td><td class="mono">${v.n}</td><td class="mono" style="color:${v.mape > 0.3 ? "var(--bad)" : v.mape > 0.15 ? "var(--warn)" : "inherit"}">${pc(v.mape)}</td><td class="mono">${sp(v.bias)}</td><td class="mono">${v.hit}/${v.n}</td><td class="mono">${v.flagged}</td></tr>`).join("")}</table></div>`;
  let cur = "Calculator 2026.1";
  function render() {
    const mode = document.getElementById("asm-mode").value;
    document.getElementById("asm-tabs").innerHTML = Object.keys(VERSIONS).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
    [...document.getElementById("asm-tabs").children].forEach((b) => (b.onclick = () => { cur = b.textContent; render(); }));
    const rows = backtest(VERSIONS[cur], mode), S = summarise(rows);
    const cmp = Object.keys(VERSIONS).map((n) => { const a = summarise(backtest(VERSIONS[n], "dated")).all, b = summarise(backtest(VERSIONS[n], "same")).all; return `<tr${n === cur ? ' style="background:var(--accent-soft)"' : ""}><td>${esc(n)}</td><td class="mono">${pc(b.mape)} · ${b.hit}/${b.n}</td><td class="mono">${pc(a.mape)} · ${a.hit}/${a.n}</td><td class="mono">${a.flagged}</td></tr>`; }).join("");
    document.getElementById("asm-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Median |quote − final| / final</div><div class="stat">${pc(S.all.mape)}</div><div class="note">median bias ${sp(S.all.bias)}</div></div>
      <div class="card"><div class="label">Quotes within ±15%</div><div class="stat">${S.all.hit}/${S.all.n}</div><div class="note">${Math.round((100 * S.all.hit) / S.all.n)}% of requests</div></div>
      <div class="card"><div class="label">Flagged for a manual check</div><div class="stat">${S.all.flagged}</div><div class="note">${S.issue.filter(([k]) => k !== "none" && k !== "tiny").reduce((s, [, v]) => s + v.flagged, 0)} of ${S.issue.filter(([k]) => k !== "none" && k !== "tiny").reduce((s, [, v]) => s + v.n, 0)} planted file problems</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Version</th><th>Scored on the orders it was tuned on</th><th>Replayed in date order</th><th>Flagged</th></tr>${cmp}</table></div>`;
    document.getElementById("asm-chart").innerHTML = chart(rows);
    document.getElementById("asm-tables").innerHTML = table("By file issue", S.issue, "File issue") + `<div class="grid2" style="margin-top:14px">${table("By process", S.process, "Process")}${table("By quantity band", S.band, "Quantity")}</div>`;
    const worst = rows.slice().sort((a, b) => Math.abs(b.err) - Math.abs(a.err)).slice(0, 8);
    document.getElementById("asm-worst").innerHTML = `<table><tr><th>Request</th><th>Process · material · qty</th><th>File as read</th><th>Quote</th><th>Final</th><th>Error</th></tr>${worst.map((x) => `<tr><td class="mono">${x.q.id}<div class="note">${x.q.date}</div></td><td class="small">${esc(x.q.process)} · ${esc(x.q.material)} · ${x.q.qty.toLocaleString("en-GB")}<div class="note">${esc(ISSUE[x.q.issue])}</div></td><td class="small mono">${x.q.read.fmt} · bbox ${x.q.read.bbox} · ${x.q.read.vol} cm³ · tol ${x.q.read.tol} · threads ${x.q.read.threads} · wall ${x.q.read.wall} mm · ${x.q.read.bodies} body${x.flags.length ? `<div class="note" style="font-family:var(--sans)">flag: ${esc(x.flags.join("; "))}</div>` : ""}</td><td class="mono">${money(x.quote)}<div class="note">× ${x.mult.toFixed(2)}, ${esc(x.src)}</div></td><td class="mono">${money(x.q.final)}</td><td class="mono" style="color:${Math.abs(x.err) > 0.15 ? "var(--bad)" : "inherit"}">${sp(x.err)}</td></tr>`).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => { document.getElementById("asm-mode").onchange = render; render(); });
})();
