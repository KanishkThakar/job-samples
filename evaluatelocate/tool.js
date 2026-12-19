/* Location metrics data test set (demo). Eight invented places, one headline metric each, 2014-2024, built from
   synthetic feeds shaped like the public sources a location model joins: a price-paid feed of single sales, a census
   style population count, a company register, and a jobs count with small numbers suppressed. Traps are planted on
   purpose: a zone redrawn at the 2021 census, a district merged into a new unitary authority, a postcode terminated
   and reissued elsewhere, new-build and non-market sales, a formation agent's address, suppressed counts, and one real
   local shift that must be kept. Gold values are computed from the synthetic records with the right rules. Two simulated
   pipeline versions are scored on values matched, artefacts caught and false alarms, and two simple trend predictors
   (stand-ins for a forecasting model) are trained on 2014-2021 and scored on 2022-2024, which they never see.
   Places, postcodes (area QV is not a real UK postcode area), zone codes and every figure are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const fmt = (n) => (n == null ? "suppressed" : Math.round(n).toLocaleString("en-GB"));
  const Y0 = 2014, Y1 = 2024, TRAIN_END = 2021, YEARS = []; for (let y = Y0; y <= Y1; y++) YEARS.push(y);
  const median = (xs) => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  const PLACES = [
    { id: "ZP-01", name: "Carrowmead", metric: "price", tags: ["clean control"], why: "No trap. Every version should match it." },
    { id: "ZP-02", name: "Halsbrook", metric: "pop", tags: ["census boundary change"], why: "Zone ZL-2207 was redrawn at the 2021 census and took in a neighbouring estate of about 2,300 people. The gold series keeps the 2011 footprint." },
    { id: "ZP-03", name: "Penderry Vale", metric: "companies", tags: ["council merger"], why: "From 2023 the register reports only the new unitary authority, Penderry and Stowley. The gold series rebuilds Penderry Vale from company addresses inside its old footprint." },
    { id: "ZP-04", name: "Tollby", metric: "price", tags: ["terminated postcode"], why: "QV3 7NB was a block of flats in Fennick Cross until 2018, was terminated, and was reissued in 2021 to a new street in Tollby. A current-only postcode lookup puts the old flat sales in Tollby." },
    { id: "ZP-05", name: "Brayholt", metric: "price", tags: ["new-build sales", "non-market transfers"], why: "A premium new-build estate sold out in 2020-2021, and a landlord moved 45 homes between its own companies in 2022 at nominal prices. The gold median uses market sales of existing homes only." },
    { id: "ZP-06", name: "Ludwell Green", metric: "regs", tags: ["formation-agent address"], why: "From 2019 a formation agent at Suite 9, 9 Quarry Row registers thousands of companies a year that trade elsewhere. Gold excludes addresses with more than 50 registrations in a year (a simplified placeholder rule)." },
    { id: "ZP-07", name: "Wexmarsh", metric: "jobs", tags: ["suppressed small count"], why: "The jobs count for this small zone is suppressed in 2017 and 2018. Gold leaves those years empty; a zero would read as a collapse." },
    { id: "ZP-08", name: "Fennick Cross", metric: "jobs", tags: ["real local shift"], why: "A distribution depot opened in 2020 and jobs really rose by about 60%. The jump is real and must be kept." },
  ];
  const METRIC = { price: "Median sale price (£)", pop: "Residents", companies: "Active companies", regs: "New company registrations", jobs: "Employee jobs" };

  // ---------------- synthetic source records ----------------
  const r = rng(20240611);
  const SALES = []; // {pc, year, price, newBuild, nonMarket}
  const PRICE_BASE = { "ZP-01": [212000, 0.04, "QV1 "], "ZP-04": [268000, 0.035, "QV3 "], "ZP-05": [189000, 0.03, "QV5 "] };
  for (const [pid, [base, g, pre]] of Object.entries(PRICE_BASE)) for (const y of YEARS) for (let i = 0; i < 60; i++) {
    const pc = pid === "ZP-04" && y >= 2021 && i < 8 ? "QV3 7NB" : pre + (1 + Math.floor(r() * 8)) + "AB".charAt(Math.floor(r() * 2)) + "DEFGH".charAt(Math.floor(r() * 5));
    SALES.push({ pc, year: y, price: Math.round(base * Math.pow(1 + g, y - Y0) * Math.exp(0.18 * gauss(r)) / 50) * 50, newBuild: false, nonMarket: false });
  }
  for (let y = 2014; y <= 2018; y++) for (let i = 0; i < 25; i++) SALES.push({ pc: "QV3 7NB", year: y, price: Math.round(121000 * Math.pow(1.03, y - Y0) * Math.exp(0.12 * gauss(r)) / 50) * 50, newBuild: false, nonMarket: false });
  for (const y of [2020, 2021]) for (let i = 0; i < 40; i++) SALES.push({ pc: "QV5 9NB", year: y, price: Math.round(189000 * 1.6 * Math.pow(1.03, y - Y0) * Math.exp(0.08 * gauss(r)) / 50) * 50, newBuild: true, nonMarket: false });
  for (let i = 0; i < 45; i++) SALES.push({ pc: "QV5 4CD", year: 2022, price: Math.round(66000 * Math.exp(0.1 * gauss(r)) / 50) * 50, newBuild: false, nonMarket: true });
  // Postcode lookups: the current one, and one valid at the date of each sale.
  const placeOfPc = (pc) => ({ QV1: "ZP-01", QV3: "ZP-04", QV5: "ZP-05" })[pc.slice(0, 3)];
  const lookupCurrent = (pc) => placeOfPc(pc);
  const lookupAtDate = (pc, y) => (pc === "QV3 7NB" ? (y <= 2018 ? "ZP-08" : y >= 2021 ? "ZP-04" : null) : placeOfPc(pc));

  const FEED = {}; // raw values exactly as the non-price feeds publish them
  const rp = rng(77);
  FEED["ZP-02"] = YEARS.map((y) => Math.round(6200 * Math.pow(1.008, y - Y0) + 40 * gauss(rp)) + (y >= 2021 ? 2300 : 0));
  const REDRAWN = YEARS.map((y) => (y >= 2021 ? 2300 : 0)); // residents in the area added by the redraw (best-fit lookup)
  const PEN = YEARS.map((y) => Math.round(1480 * Math.pow(1.025, y - Y0) + 15 * gauss(rp)));
  const STOW = YEARS.map((y) => Math.round(1390 * Math.pow(1.02, y - Y0) + 15 * gauss(rp)));
  FEED["ZP-03"] = YEARS.map((y, i) => (y >= 2023 ? null : PEN[i])); // the district's own row stops after 2022
  const UA = YEARS.map((y, i) => (y >= 2023 ? PEN[i] + STOW[i] : null)); // Penderry and Stowley unitary authority
  const REGS = YEARS.map((y) => Math.round(140 * Math.pow(1.04, y - Y0) + 8 * gauss(rp)));
  const AGENT = { 2019: 900, 2020: 2400, 2021: 3100, 2022: 2800, 2023: 2950, 2024: 3300 };
  FEED["ZP-06"] = YEARS.map((y, i) => REGS[i] + (AGENT[y] || 0));
  const WEX = YEARS.map((y) => Math.round(70 + 1.5 * (y - Y0) + 4 * gauss(rp)));
  FEED["ZP-07"] = YEARS.map((y, i) => (y === 2017 || y === 2018 ? "*" : WEX[i]));
  FEED["ZP-08"] = YEARS.map((y) => Math.round((y >= 2020 ? 1450 : 900) * Math.pow(1.015, y - Y0) + 12 * gauss(rp)));

  // ---------------- gold: the right value per place and year, computed with the right rules ----------------
  const priceMedian = (pid, y, look, keep) => median(SALES.filter((s) => s.year === y && look(s.pc, y) === pid && keep(s)).map((s) => s.price));
  const GOLD = {};
  for (const p of PLACES) {
    const i = (y) => y - Y0;
    GOLD[p.id] = Object.fromEntries(YEARS.map((y) => [y, p.metric === "price" ? priceMedian(p.id, y, lookupAtDate, (s) => !s.newBuild && !s.nonMarket)
      : p.id === "ZP-02" ? FEED["ZP-02"][i(y)] - REDRAWN[i(y)] : p.id === "ZP-03" ? PEN[i(y)] : p.id === "ZP-06" ? REGS[i(y)] : p.id === "ZP-07" ? (FEED["ZP-07"][i(y)] === "*" ? null : WEX[i(y)]) : FEED[p.id][i(y)]]));
  }
  const ARTEFACTS = [
    { place: "ZP-02", years: [2021], reason: "boundary" }, { place: "ZP-03", years: [2023, 2024], reason: "merger" },
    { place: "ZP-04", years: [2014, 2015, 2016, 2017, 2018], reason: "postcode" }, { place: "ZP-05", years: [2020, 2021], reason: "new-build" },
    { place: "ZP-05", years: [2022], reason: "non-market" }, { place: "ZP-06", years: [2019, 2020, 2021, 2022, 2023, 2024], reason: "mass-address" },
    { place: "ZP-07", years: [2017, 2018], reason: "suppressed" },
  ];
  const REASON = { boundary: "census boundary change", merger: "council merger", postcode: "terminated postcode", "new-build": "new-build sales", "non-market": "non-market transfers", "mass-address": "formation-agent address", suppressed: "suppressed count", jump: "year-on-year jump over 35%" };

  // ---------------- two simulated pipeline versions ----------------
  function pipeline(v) {
    const out = {};
    for (const p of PLACES) {
      const vals = {}, flags = [], i = (y) => y - Y0;
      for (const y of YEARS) {
        let x;
        if (p.metric === "price") {
          if (v === 1) x = priceMedian(p.id, y, lookupCurrent, () => true);
          else {
            const nm = SALES.some((s) => s.year === y && lookupAtDate(s.pc, y) === p.id && s.nonMarket);
            const moved = SALES.some((s) => s.year === y && s.pc === "QV3 7NB" && lookupCurrent(s.pc) === p.id && lookupAtDate(s.pc, y) !== p.id);
            x = priceMedian(p.id, y, lookupAtDate, (s) => !s.nonMarket); // v2 drops non-market transfers but keeps new-builds
            if (nm) flags.push({ year: y, reason: "non-market" }); if (moved) flags.push({ year: y, reason: "postcode" });
          }
        } else if (p.id === "ZP-02") { x = FEED["ZP-02"][i(y)] - (v === 2 ? REDRAWN[i(y)] : 0); if (v === 2 && y === 2021) flags.push({ year: y, reason: "boundary" }); }
        else if (p.id === "ZP-03") { const f = FEED["ZP-03"][i(y)]; if (f != null) x = f; else if (v === 1) x = UA[i(y)]; else { x = PEN[i(y)]; flags.push({ year: y, reason: "merger" }); } }
        else if (p.id === "ZP-06") { x = v === 1 ? FEED["ZP-06"][i(y)] : REGS[i(y)]; if (v === 2 && AGENT[y] > 50) flags.push({ year: y, reason: "mass-address" }); }
        else { const f = FEED[p.id][i(y)]; if (f === "*") { x = v === 1 ? 0 : null; if (v === 2) flags.push({ year: y, reason: "suppressed" }); } else x = f; }
        vals[y] = x == null ? null : Math.round(x);
      }
      if (v === 2) { // new in v2: an outlier smoother that holds the previous value after any jump over 35%
        const before = { ...vals };
        for (const y of YEARS.slice(1)) { const a = before[y - 1], b = before[y]; if (a && b && Math.abs(b / a - 1) > 0.35) { vals[y] = a; flags.push({ year: y, reason: "jump" }); } }
      }
      out[p.id] = { values: vals, flags };
    }
    return out;
  }
  const RELEASES = { "Pipeline v1 (simulated)": pipeline(1), "Pipeline v2 (simulated)": pipeline(2) };

  // ---------------- predictors: least-squares trend on the pipeline's own training years ----------------
  const PREDICTORS = { "Predictor A: trend 2014-2021": Y0, "Predictor B: trend 2018-2021": 2018 };
  function forecast(vals, from) {
    const pts = YEARS.filter((y) => y >= from && y <= TRAIN_END && vals[y] != null).map((y) => [y, vals[y]]);
    if (pts.length < 2) return {};
    const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
    const b = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
    return Object.fromEntries(YEARS.filter((y) => y > TRAIN_END).map((y) => [y, my + b * (y - mx)]));
  }
  // Direction label, a simplified placeholder scheme: change from 2019 to 2024 above +10% rising, below -10% falling, else steady.
  const direction = (v) => { const a = v[2019], b = v[2024]; if (a == null || b == null || !a) return "unknown"; const c = b / a - 1; return c > 0.1 ? "rising" : c < -0.1 ? "falling" : "steady"; };

  // ---------------- scorer ----------------
  const TOL = 0.02;
  function scorePlace(p, o, from) {
    o = o || {}; const vals = o.values || {}, flags = Array.isArray(o.flags) ? o.flags : [], g = GOLD[p.id];
    const cells = YEARS.map((y) => { const gv = g[y], v = vals[y] === undefined || vals[y] === "" ? undefined : vals[y]; const ok = gv == null ? v === null : v != null && Math.abs(+v - gv) <= TOL * Math.abs(gv); return { y, gold: gv, got: v, ok }; });
    const arts = ARTEFACTS.filter((a) => a.place === p.id).map((a) => ({ ...a, caught: flags.some((f) => a.years.includes(+f.year) && f.reason === a.reason) }));
    const artYears = new Set(ARTEFACTS.filter((a) => a.place === p.id).flatMap((a) => a.years));
    const falseAlarms = flags.filter((f) => !artYears.has(+f.year));
    const fc = forecast(vals, from), fErr = YEARS.filter((y) => y > TRAIN_END && g[y] != null && fc[y] != null).map((y) => Math.abs(fc[y] - g[y]) / Math.abs(g[y]));
    const dirGold = direction(g), dirGot = direction(vals);
    return { p, cells, arts, falseAlarms, fc, mape: fErr.length ? fErr.reduce((a, b) => a + b, 0) / fErr.length : null, dirGold, dirGot, valuesOk: cells.every((c) => c.ok), pass: cells.every((c) => c.ok) && arts.every((a) => a.caught) && !falseAlarms.length };
  }
  function score(out, from) {
    const rows = PLACES.map((p) => scorePlace(p, out[p.id], from));
    const sum = (f) => rows.reduce((a, x) => a + f(x), 0), ms = rows.filter((x) => x.mape != null);
    return { rows, n: rows.length, pass: sum((x) => x.pass ? 1 : 0), cellsOk: sum((x) => x.cells.filter((c) => c.ok).length), cellsN: sum((x) => x.cells.length),
      caught: sum((x) => x.arts.filter((a) => a.caught).length), artsN: ARTEFACTS.length, falseAlarms: sum((x) => x.falseAlarms.length),
      mape: median(ms.map((x) => x.mape)), worst: ms.reduce((a, x) => (x.mape > a.mape ? x : a), ms[0]), dirOk: sum((x) => x.dirGold === x.dirGot ? 1 : 0) };
  }

  // ---------------- chart ----------------
  function rawSeries(p) {
    if (p.metric === "price") return Object.fromEntries(YEARS.map((y) => [y, priceMedian(p.id, y, lookupCurrent, () => true)]));
    if (p.id === "ZP-03") return Object.fromEntries(YEARS.map((y, i) => [y, FEED["ZP-03"][i] != null ? FEED["ZP-03"][i] : UA[i]]));
    return Object.fromEntries(YEARS.map((y, i) => [y, FEED[p.id][i] === "*" ? null : FEED[p.id][i]]));
  }
  function chart(row, raw) {
    const W = 560, H = 230, L = 62, R = 12, T = 14, B = 28, g = GOLD[row.p.id], v = Object.fromEntries(row.cells.map((c) => [c.y, c.got]));
    const all = [g, v, raw, row.fc].flatMap((s) => Object.values(s)).filter((x) => x != null && !isNaN(x));
    let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.08 || 1; lo = Math.max(0, lo - pad); hi += pad;
    const X = (y) => L + ((y - Y0) / (Y1 - Y0)) * (W - L - R), Yp = (x) => T + (1 - (x - lo) / (hi - lo)) * (H - T - B);
    const line = (s, ys, col, dash, wdt) => { let d = "", pen = false; for (const y of ys) { const x = s[y]; if (x == null || isNaN(x)) { pen = false; continue; } d += `${pen ? "L" : "M"}${X(y).toFixed(1)} ${Yp(+x).toFixed(1)}`; pen = true; } return d ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="${wdt || 2}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>` : ""; };
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => lo + t * (hi - lo));
    const flagged = new Set(((RELEASE_OUT()[row.p.id] || {}).flags || []).map((f) => +f.year));
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(row.p.name)} series">
      <rect x="${X(Y0)}" y="${T}" width="${X(TRAIN_END) - X(Y0)}" height="${H - T - B}" fill="#f3f2ec"/><text x="${X(TRAIN_END) - 4}" y="${T + 11}" font-size="10" text-anchor="end" fill="#8a8d99">predictor sees up to ${TRAIN_END}</text>
      ${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${Yp(t)}" y2="${Yp(t)}" stroke="#e3e1da"/><text x="${L - 6}" y="${Yp(t) + 4}" font-size="10" text-anchor="end" fill="#8a8d99">${Math.round(t).toLocaleString("en-GB")}</text>`).join("")}
      ${YEARS.map((y) => `<text x="${X(y)}" y="${H - 10}" font-size="10" text-anchor="middle" fill="#8a8d99">${String(y).slice(2)}</text>`).join("")}
      ${line(raw, YEARS, "#c9a227", "2 3", 1.5)}${line(g, YEARS, "#1f7a4d", "", 3)}${line(v, YEARS, "#2f5bea", "", 2)}${line({ [TRAIN_END]: v[TRAIN_END], ...row.fc }, [TRAIN_END, 2022, 2023, 2024], "#b3261e", "5 4", 2)}
      ${YEARS.filter((y) => flagged.has(y) && v[y] != null).map((y) => `<circle cx="${X(y)}" cy="${Yp(+v[y])}" r="4.5" fill="#fff" stroke="#8a5a00" stroke-width="2"/>`).join("")}
    </svg><div class="row small note" style="gap:14px"><span><b style="color:#1f7a4d">━</b> gold</span><span><b style="color:#2f5bea">━</b> this pipeline</span><span><b style="color:#c9a227">┅</b> raw feed</span><span><b style="color:#b3261e">┅</b> forecast</span><span>○ flagged year</span></div>`;
  }

  // ---------------- UI ----------------
  const $ = (id) => document.getElementById(id);
  const names = Object.keys(RELEASES), pnames = Object.keys(PREDICTORS);
  let cur = names[1], pred = pnames[0], sel = PLACES[0].id, out = RELEASES[cur], edited = false;
  const RELEASE_OUT = () => out;
  const pct = (x) => (x * 100).toFixed(1) + "%";
  function draw() {
    const from = PREDICTORS[pred], s = score(out, from), base = cur !== names[0] || edited ? score(RELEASES[names[0]], from) : null;
    $("evl-tabs").innerHTML = names.map((n) => `<button class="${n === cur && !edited ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + (edited ? '<button class="on">Edited output</button>' : "");
    $("evl-tabs").querySelectorAll("button[data-n]").forEach((b) => (b.onclick = () => { cur = b.dataset.n; out = RELEASES[cur]; edited = false; $("evl-ta").value = JSON.stringify(out, null, 1); draw(); }));
    $("evl-pred").innerHTML = pnames.map((n) => `<button class="${n === pred ? "on" : ""}" data-p="${esc(n)}">${esc(n)}</button>`).join("");
    $("evl-pred").querySelectorAll("button").forEach((b) => (b.onclick = () => { pred = b.dataset.p; draw(); }));
    const reg = base ? s.rows.filter((x, i) => !x.pass && base.rows[i].pass).length : 0, fix = base ? s.rows.filter((x, i) => x.pass && !base.rows[i].pass).length : 0;
    const card = (l, v, n, bad) => `<div class="card"><div class="label">${l}</div><div class="stat"${bad ? ' style="color:var(--bad)"' : ""}>${v}</div><div class="note">${n}</div></div>`;
    $("evl-stats").innerHTML = card("Place-years matched", `${s.cellsOk}/${s.cellsN}`, `Within ${TOL * 100}% of gold; suppressed years must stay empty.`) +
      card("Artefacts caught", `${s.caught}/${s.artsN}`, "Flagged in the right years with the right reason.", s.caught < s.artsN) +
      card("False alarms", s.falseAlarms, "Years flagged where nothing was wrong.", s.falseAlarms > 0) +
      card("Forecast error 2022-2024", pct(s.mape), `Median place, ${esc(pred.split(":")[0])}. Worst: ${esc(s.worst.p.name)} ${pct(s.worst.mape)}.`) +
      card("Direction labels right", `${s.dirOk}/${s.n}`, "2019 to 2024, simplified placeholder scheme.") +
      card("Places fully right", `${s.pass}/${s.n}`, base ? `${fix} fixed · ${reg} newly broken against v1.` : "Values, artefacts and no false alarms.", reg > 0);
    $("evl-list").innerHTML = s.rows.map((x, i) => { const nb = base && base.rows[i].pass && !x.pass; return `<div class="case ${x.pass ? "pass" : "fail"} evl-item${x.p.id === sel ? " evl-sel" : ""}" data-id="${x.p.id}"><div class="meta">${x.p.id} · ${x.p.tags.map(esc).join(" · ")} ${x.pass ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'} ${nb ? '<span class="pill warn">newly broken</span>' : ""}</div><div class="small"><b>${esc(x.p.name)}</b> · ${METRIC[x.p.metric]} · forecast error ${x.mape == null ? "n/a" : pct(x.mape)}</div></div>`; }).join("");
    $("evl-list").querySelectorAll(".evl-item").forEach((el) => (el.onclick = () => { sel = el.dataset.id; draw(); }));
    const grid = names.map((n) => `<tr><td>${esc(n.replace(" (simulated)", ""))}</td>${pnames.map((q) => `<td class="mono">${pct(score(RELEASES[n], PREDICTORS[q]).mape)}</td>`).join("")}</tr>`).join("");
    $("evl-grid").innerHTML = `<div class="label">Forecast error 2022-2024 (median place), every pipeline and predictor pair</div><table><tr><th></th>${pnames.map((q) => `<th>${esc(q.split(":")[0])}</th>`).join("")}</tr>${grid}</table><div class="note small" style="margin-top:6px">Both predictors are least-squares trends on the pipeline's own values; only the training window differs.</div>`;
    detail(s.rows.find((x) => x.p.id === sel));
  }
  function detail(x) {
    const p = x.p, raw = rawSeries(p), flags = (out[p.id] || {}).flags || [];
    const rows = x.cells.map((c) => { const fl = flags.filter((f) => +f.year === c.y).map((f) => REASON[f.reason] || f.reason).join(", ");
      return `<tr><td class="mono">${c.y}${c.y > TRAIN_END ? " ·" : ""}</td><td class="mono">${FEED[p.id] && FEED[p.id][c.y - Y0] === "*" ? "*" : fmt(raw[c.y])}</td><td class="mono" style="color:var(${c.ok ? "--good" : "--bad"})">${c.got === undefined ? "(none)" : fmt(c.got)}</td><td class="mono">${fmt(c.gold)}</td><td class="mono">${x.fc[c.y] != null ? fmt(x.fc[c.y]) : ""}</td><td class="small">${fl ? `<span class="pill ${x.falseAlarms.some((f) => +f.year === c.y) ? "bad" : "warn"}">${esc(fl)}</span>` : ""}</td></tr>`; }).join("");
    $("evl-detail").innerHTML = `<div class="card"><div class="label">${p.id} · ${esc(p.name)} (invented) · ${METRIC[p.metric]}</div><div class="small">${esc(p.why)}</div>${chart(x, raw)}</div>
      <div class="row small" style="margin:10px 0;gap:8px">${x.arts.map((a) => `<span class="pill ${a.caught ? "good" : "bad"}">${esc(REASON[a.reason])}: ${a.caught ? "caught" : "missed"}</span>`).join("")}${x.falseAlarms.map((f) => `<span class="pill bad">false alarm ${f.year}: ${esc(REASON[f.reason] || f.reason)}</span>`).join("")}<span class="pill ${x.dirGold === x.dirGot ? "good" : "bad"}">direction: ${x.dirGot}${x.dirGold === x.dirGot ? "" : `, gold ${x.dirGold}`}</span></div>
      <div class="tablewrap"><table><tr><th>Year</th><th>Raw feed</th><th>Pipeline</th><th>Gold</th><th>Forecast</th><th>Flag</th></tr>${rows}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("evl-ta").value = JSON.stringify(out, null, 1);
    $("evl-go").onclick = () => { try { out = JSON.parse($("evl-ta").value); edited = true; $("evl-msg").textContent = ""; draw(); } catch (e) { $("evl-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; } };
    draw();
  });
})();
