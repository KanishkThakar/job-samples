/* Pilot unit capture-rate data test set (demo). Three invented membrane pilot units (cement kiln, gas turbine and
   waste-to-energy flue gas) log 72 hourly records each. Problems are planted on purpose: analyser drift found at a span
   check, flow meter dropouts, a raw-meal composition swing, a wet sample line, unit restarts counted as running, and a
   clean period that only looks noisy. Every hour carries a hand mark (valid, suspect or invalid) and the right capture
   rate where it can be computed. Each data-validation version is run on the raw logs and scored on the hours it kept
   and rejected correctly and on how far its capture rate lands from the marked one.
   All numbers are synthetic. The Magnus dew-point formula is the standard one. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
  const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);

  // Water vapour mole fraction of a saturated sample at dew point T (Magnus formula, kPa, at 101.325 kPa).
  const xw = (T) => (0.61094 * Math.exp((17.625 * T) / (T + 243.04))) / 101.325;
  const CHILLER = 4; // the analysers are calibrated on gas dried to a 4 °C dew point

  const NH = 72;
  const UNITS = [
    { id: "P1", gas: "cement kiln", F: 2400, w: 0.12, cn: 18.0, base: 0.86, purity: 0.95, sdc: 0.3, sdIn: 0.2, fN: 0.02,
      swing: { from: 30, c: [16.5, 14.2, 13.4, 13.1, 13.6, 14.8, 16.2, 17.4], sd: [1.9, 2.3, 1.7, 1.6, 1.8, 2.2, 2.1, 1.7] },
      drops: { 15: 12, 57: 38 }, drift: { vent: { 2: -6.0 } } },
    { id: "P2", gas: "gas turbine", F: 9000, w: 0.08, cn: 3.9, base: 0.7, purity: 0.93, sdc: 0.05, sdIn: 0.05, fN: 0.02,
      drops: { 50: 25 }, drift: { feed: { 0: -5.0 } }, off: [40, 42] },
    { id: "P3", gas: "waste-to-energy", F: 4200, w: 0.16, cn: 10.5, base: 0.82, purity: 0.94, sdc: 0.6, sdIn: 0.55, fN: 0.05,
      noisy: [18, 30], wet: { from: 40, dp: [14, 26, 33, 36, 37, 35, 30, 18] }, drops: { 10: 3, 33: 9 }, off: [62, 63] },
  ];
  const TAGS = { clean: "Clean", swing: "Composition swing", noisy: "Clean, only looks noisy", drift: "Analyser drift", drop: "Flow meter dropout", wet: "Wet sample line", off: "Unit off", restart: "Restart counted as running" };

  // ---- Generate true process values, the logged records and the hand marks ----
  function generate() {
    const LOG = [], GOLD = {}, SPAN = {};
    UNITS.forEach((u, ui) => {
      const r = rng(4101 + ui * 97);
      // span checks at hours 24, 48, 72 report the relative error (%) the analyser built up over the previous 24 h
      const E = { feed: [], vent: [] };
      for (const a of ["feed", "vent"]) for (let k = 0; k < 3; k++) E[a][k] = u.drift && u.drift[a] && u.drift[a][k] !== undefined ? u.drift[a][k] : r2((r() - 0.5) * 1.2);
      SPAN[u.id] = [1, 2, 3].map((k) => ({ h: 24 * k, feed: r2(E.feed[k - 1] + gauss(r) * 0.05), vent: r2(E.vent[k - 1] + gauss(r) * 0.05) }));
      let lastStart = -100;
      for (let h = 0; h < NH; h++) {
        const id = `${u.id}-${String(h).padStart(2, "0")}`;
        const off = u.off && h >= u.off[0] && h <= u.off[1];
        if (u.off && h === u.off[1] + 1) lastStart = h;
        const tags = [];
        if (off) {
          LOG.push({ id, unit: u.id, h, state: "off", tsr: null, feed_flow: 0, feed_ok_min: 60, feed_h2o: 0, feed_co2: 0.04, feed_co2_sd: 0, vent_flow: 0, vent_co2: 0.04, product_co2: 0, sample_dp: CHILLER });
          GOLD[id] = { label: "invalid", cap: null, tags: ["off"], note: "Unit offline." };
          continue;
        }
        const tsr = lastStart >= 0 ? h - lastStart : h + 200; // hours since the unit last started
        let c = u.cn + gauss(r) * u.sdc, sdIn = u.sdIn * (0.8 + 0.4 * r());
        if (u.swing && h >= u.swing.from && h < u.swing.from + u.swing.c.length) { c = u.swing.c[h - u.swing.from] + gauss(r) * 0.15; sdIn = u.swing.sd[h - u.swing.from]; tags.push("swing"); }
        if (u.noisy && h >= u.noisy[0] && h <= u.noisy[1]) { sdIn = 1.2 + 0.35 * r(); tags.push("noisy"); }
        const F = u.F * (1 + gauss(r) * u.fN), w = u.w + gauss(r) * 0.004;
        const steady = u.base * (1 + 0.5 * (c - u.cn) / u.cn);
        const wetting = tsr < 50 ? 1 - 0.5 * Math.exp(-tsr / 1.5) : 1; // membrane re-wetting after a restart
        const cap = steady * wetting;
        // mass balance of the unit (dry basis, Nm3/h)
        const Fd = F * (1 - w), co2In = (Fd * c) / 100, captured = cap * co2In, permeate = captured / u.purity;
        const ventFlow = Fd - permeate, ventCo2 = ((co2In - captured) / ventFlow) * 100;
        // what the sensors log
        const k = Math.floor(h / 24), frac = (h - 24 * k + 0.5) / 24;
        const dFeed = 1 + (E.feed[k] / 100) * frac, dVent = 1 + (E.vent[k] / 100) * frac;
        let dp = CHILLER + gauss(r) * 0.4;
        if (u.wet && h >= u.wet.from && h < u.wet.from + u.wet.dp.length) { dp = u.wet.dp[h - u.wet.from] + gauss(r) * 0.5; tags.push("wet"); }
        const wetFactor = (1 - xw(dp)) / (1 - xw(CHILLER));
        const missing = (u.drops && u.drops[h]) || 0;
        if (missing) tags.push("drop");
        const driftBig = Math.abs(E.feed[k]) > 2 || Math.abs(E.vent[k]) > 2;
        if (driftBig) tags.push("drift");
        if (wetting < 1 && steady - cap > 0.02) tags.push("restart");
        LOG.push({
          id, unit: u.id, h, state: "run", tsr: tsr < 50 ? tsr : null,
          feed_flow: Math.round(F * (1 + gauss(r) * 0.01) * (60 - missing) / 60), feed_ok_min: 60 - missing,
          feed_h2o: r2(w * 100 + gauss(r) * 0.1), feed_co2: r2(c * dFeed * (1 + gauss(r) * 0.005)), feed_co2_sd: r2(sdIn),
          vent_flow: Math.round(ventFlow * (1 + gauss(r) * 0.01)), vent_co2: r2(ventCo2 * dVent * wetFactor * (1 + gauss(r) * 0.005)),
          product_co2: Math.round(captured * (1 + gauss(r) * 0.012)), sample_dp: r1(dp),
        });
        // hand marks: invalid beats suspect beats valid
        let label = "valid", note = [];
        if (tags.includes("drop")) { if (missing > 20) { label = "invalid"; note.push(`feed flow signal missing ${missing} min of 60`); } else if (missing > 5) { label = "suspect"; note.push(`feed flow missing ${missing} min; hourly mean must use the valid minutes only`); } else note.push(`feed flow missing ${missing} min; small enough to keep once rescaled`); }
        if (tags.includes("restart")) { label = "invalid"; note.push(`restart ${tsr} h ago; membrane still re-wetting, capture ${r1((steady - cap) * 100)} pp below steady`); }
        if (tags.includes("drift") && label !== "invalid") { label = "suspect"; note.push(`span check at ${24 * (k + 1)}:00 found ${Math.abs(E.feed[k]) > 2 ? "feed" : "vent"} analyser off by ${Math.abs(E.feed[k]) > 2 ? E.feed[k] : E.vent[k]}%`); }
        if (tags.includes("wet") && label !== "invalid") { label = "suspect"; note.push(`vent sample dew point ${r1(dp)} °C; reading is diluted by water`); }
        if (tags.includes("swing")) note.push("raw meal change: feed CO2 really fell, capture really dipped");
        if (tags.includes("noisy")) note.push("within-hour scatter is high but the sensors are fine");
        GOLD[id] = { label, cap: label === "invalid" ? null : r1(cap * 100), tags: tags.length ? tags : ["clean"], note: note.join("; ") };
      }
    });
    return { LOG, GOLD, SPAN };
  }
  const { LOG, GOLD, SPAN } = generate();

  // ---- Data-validation versions: rule settings run on the logged records ----
  const VERSIONS = {
    "Raw logs, no validation": { settle: 0, minOk: 0, rescale: false, suspectMissing: 60, drift: false, wet: false, noiseCV: 0, balance: 0 },
    "Validation v1": { settle: 0, minOk: 50, rescale: false, suspectMissing: 60, drift: false, wet: false, noiseCV: 0, balance: 0 },
    "Validation v2": { settle: 4, minOk: 40, rescale: true, suspectMissing: 5, drift: true, wet: true, noiseCV: 8, balance: 0 },
  };
  const NOTES = {
    "Raw logs, no validation": "Keeps every hour the unit logged as running and computes capture straight from the sensors.",
    "Validation v1": "Rejects hours with more than 10 minutes of flow dropout. No drift, dew point or restart checks; flow is not rescaled.",
    "Validation v2": "Adds a 4 h settle window after restarts, rescales flow over the valid minutes, corrects drift from the next span check and wet samples to dry basis. Also adds a noise filter that rejects hours whose feed CO2 scatter is above 8% of the mean.",
  };

  function validate(rec, cfg) {
    if (rec.state !== "run") return { label: "invalid", cap: null, why: "unit not running" };
    const why = []; let label = "valid";
    const bump = (l) => { if (l === "invalid" || (l === "suspect" && label === "valid")) label = l; };
    if (cfg.settle && rec.tsr !== null && rec.tsr < cfg.settle) { bump("invalid"); why.push(`within ${cfg.settle} h of a restart`); }
    const missing = 60 - rec.feed_ok_min;
    if (rec.feed_ok_min < cfg.minOk) { bump("invalid"); why.push(`flow valid only ${rec.feed_ok_min} min`); }
    let feed = rec.feed_flow;
    if (missing && cfg.rescale && rec.feed_ok_min > 0) { feed = (feed * 60) / rec.feed_ok_min; if (missing > cfg.suspectMissing) { bump("suspect"); why.push(`flow rescaled over ${rec.feed_ok_min} valid min`); } }
    let cF = rec.feed_co2, cV = rec.vent_co2;
    if (cfg.drift) {
      const k = Math.floor(rec.h / 24), chk = SPAN[rec.unit][k], frac = (rec.h - 24 * k + 0.5) / 24;
      for (const a of ["feed", "vent"]) if (Math.abs(chk[a]) > 2) { const f = 1 + (chk[a] / 100) * frac; if (a === "feed") cF /= f; else cV /= f; bump("suspect"); why.push(`${a} analyser corrected for ${chk[a]}% drift`); }
    }
    if (cfg.wet && rec.sample_dp > 10) { cV *= (1 - xw(CHILLER)) / (1 - xw(rec.sample_dp)); bump("suspect"); why.push(`vent reading corrected to dry basis (dew point ${rec.sample_dp} °C)`); }
    if (cfg.noiseCV && (rec.feed_co2_sd / rec.feed_co2) * 100 > cfg.noiseCV) { bump("invalid"); why.push(`feed CO2 scatter ${r1((rec.feed_co2_sd / rec.feed_co2) * 100)}% of mean`); }
    const co2In = (feed * (1 - rec.feed_h2o / 100) * cF) / 100, co2Vent = (rec.vent_flow * cV) / 100;
    if (cfg.balance) { const clo = (co2Vent + rec.product_co2) / co2In; if (Math.abs(clo - 1) * 100 > cfg.balance) { bump("suspect"); why.push(`CO2 balance closes at ${r1(clo * 100)}%`); } }
    return { label, cap: label === "invalid" ? null : r1((1 - co2Vent / co2In) * 100), why: why.join("; ") };
  }

  function score(cfg) {
    const rows = LOG.map((rec) => { const g = GOLD[rec.id], o = validate(rec, cfg); return { rec, g, o, err: g.cap !== null && o.cap !== null ? Math.abs(o.cap - g.cap) : null }; });
    const conf = {}; for (const a of ["valid", "suspect", "invalid"]) { conf[a] = { valid: 0, suspect: 0, invalid: 0 }; }
    rows.forEach((x) => conf[x.g.label][x.o.label]++);
    const errs = rows.filter((x) => x.err !== null).map((x) => x.err);
    const s = {
      rows, conf, n: rows.length,
      labelRight: rows.filter((x) => x.g.label === x.o.label).length,
      keptBad: rows.filter((x) => x.g.label === "invalid" && x.o.label !== "invalid").length,
      rejGood: rows.filter((x) => x.g.label !== "invalid" && x.o.label === "invalid").length,
      mae: mean(errs), nErr: errs.length, big: errs.filter((e) => e > 1).length,
    };
    s.units = UNITS.map((u) => {
      const R = rows.filter((x) => x.rec.unit === u.id);
      const marked = mean(R.filter((x) => x.g.cap !== null).map((x) => x.g.cap)), rep = mean(R.filter((x) => x.o.cap !== null).map((x) => x.o.cap));
      return { u, marked, rep, kept: R.filter((x) => x.o.cap !== null).length, goldKept: R.filter((x) => x.g.cap !== null).length };
    });
    s.tags = Object.keys(TAGS).map((t) => {
      const R = rows.filter((x) => x.g.tags.includes(t)), E = R.filter((x) => x.err !== null).map((x) => x.err);
      return { t, n: R.length, right: R.filter((x) => x.g.label === x.o.label).length, keptBad: R.filter((x) => x.g.label === "invalid" && x.o.label !== "invalid").length, rejGood: R.filter((x) => x.g.label !== "invalid" && x.o.label === "invalid").length, mae: mean(E) };
    }).filter((t) => t.n);
    return s;
  }

  // ---- Rendering ----
  const PILL = { valid: "good", suspect: "warn", invalid: "bad" };
  const COL = { valid: "var(--good)", suspect: "var(--warn)", invalid: "var(--bad)" };
  const fmt = (v) => (v === null || Number.isNaN(v) ? "n/a" : v.toFixed(1));

  function chart(s, unitId) {
    const W = 900, H = 260, L = 44, R = 12, T = 14, B = 30, lo = 40, hi = 100;
    const X = (h) => L + ((h + 0.5) / NH) * (W - L - R), Y = (v) => T + (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (H - T - B);
    const rows = s.rows.filter((x) => x.rec.unit === unitId);
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Capture rate by hour, marked and reported">`;
    // planted-problem bands
    const band = { swing: "#e8eefe", noisy: "#eef0f3", drift: "#fdf1d8", drop: "#fbe7e5", wet: "#e3f4ea", off: "#e3e1da", restart: "#fbe7e5" };
    rows.forEach((x) => { const t = x.g.tags.find((q) => q !== "clean"); if (t) g += `<rect x="${X(x.rec.h) - (W - L - R) / NH / 2}" y="${T}" width="${(W - L - R) / NH}" height="${H - T - B}" fill="${band[t]}"/>`; });
    for (let v = lo; v <= hi; v += 10) g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e3e1da"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}%</text>`;
    for (let d = 0; d <= 3; d++) g += `<text x="${X(d * 24) - 4}" y="${H - 10}" font-size="11" fill="#5d6170">${d < 3 ? `day ${d + 1}` : ""}</text>`;
    // marked capture rate line, broken where no value
    let p = "";
    rows.forEach((x, i) => { if (x.g.cap === null) return; p += `${p && rows[i - 1] && rows[i - 1].g.cap !== null ? "L" : "M"}${X(x.rec.h).toFixed(1)},${Y(x.g.cap).toFixed(1)}`; });
    g += `<path d="${p}" fill="none" stroke="#17181c" stroke-width="1.6"/>`;
    rows.forEach((x) => {
      if (x.o.cap === null) { g += `<text x="${X(x.rec.h)}" y="${H - B - 3}" font-size="11" text-anchor="middle" fill="var(--bad)">×</text>`; return; }
      const clipped = x.o.cap < lo || x.o.cap > hi;
      g += `<circle cx="${X(x.rec.h).toFixed(1)}" cy="${Y(x.o.cap).toFixed(1)}" r="3.2" fill="${clipped ? "none" : COL[x.o.label]}" stroke="${COL[x.o.label]}"><title>${x.rec.id}: reported ${x.o.cap}%${x.g.cap !== null ? `, marked ${x.g.cap}%` : ", marked invalid"}</title></circle>`;
    });
    g += "</svg>";
    const key = (c, t) => `<span><span style="display:inline-block;width:12px;height:12px;background:${c};vertical-align:middle;border:1px solid #e3e1da"></span> ${t}</span>`;
    return g + `<div class="row small" style="gap:12px;flex-wrap:wrap"><span><span style="display:inline-block;width:14px;height:2px;background:#17181c;vertical-align:middle"></span> marked capture rate</span><span><span style="color:var(--good)">●</span> kept valid <span style="color:var(--warn)">●</span> kept suspect <span style="color:var(--bad)">×</span> rejected, ○ off the scale</span>${key(band.swing, "swing")}${key(band.noisy, "looks noisy")}${key(band.drift, "drift")}${key(band.drop, "dropout or restart")}${key(band.wet, "wet line")}${key(band.off, "off")}</div>`;
  }

  function render(state) {
    const cfg = state.cfg, s = score(cfg), unit = state.unit;
    document.getElementById("aqlx-note").textContent = state.name === "Your rules" ? "Your rule settings, run on the same logs." : NOTES[state.name];
    const tone = (v, good) => `style="color:${good ? "var(--good)" : "var(--bad)"}"`;
    document.getElementById("aqlx-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Hours marked right</div><div class="stat">${s.labelRight}/${s.n}</div><div class="note">valid, suspect or invalid, exact match</div></div>
      <div class="card"><div class="label">Bad hours kept / good hours rejected</div><div class="stat"><span ${tone(0, !s.keptBad)}>${s.keptBad}</span> / <span ${tone(0, !s.rejGood)}>${s.rejGood}</span></div><div class="note">of ${s.rows.filter((x) => x.g.label === "invalid").length} invalid and ${s.rows.filter((x) => x.g.label !== "invalid").length} usable hours</div></div>
      <div class="card"><div class="label">Capture rate error</div><div class="stat">${fmt(s.mae)} <small>pp mean</small></div><div class="note">${s.big} of ${s.nErr} compared hours off by more than 1 pp</div></div></div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Pilot unit</th><th>Marked capture rate</th><th>This version reports</th><th>Gap</th><th>Hours used</th></tr>${s.units.map((x) => { const gap = x.rep - x.marked; return `<tr><td>${x.u.id} · ${esc(x.u.gas)}</td><td class="mono">${fmt(x.marked)}%</td><td class="mono">${fmt(x.rep)}%</td><td class="mono" style="color:${Math.abs(gap) > 0.5 ? "var(--bad)" : "var(--good)"}">${gap > 0 ? "+" : ""}${fmt(gap)} pp</td><td class="mono">${x.kept} (marked ${x.goldKept})</td></tr>`; }).join("")}</table></div>`;
    document.getElementById("aqlx-units").innerHTML = UNITS.map((u) => `<button class="${u.id === unit ? "on" : ""}" data-u="${u.id}">${u.id} · ${esc(u.gas)}</button>`).join("");
    [...document.getElementById("aqlx-units").children].forEach((b) => (b.onclick = () => { state.unit = b.dataset.u; render(state); }));
    document.getElementById("aqlx-chart").innerHTML = chart(s, unit);
    document.getElementById("aqlx-tags").innerHTML = `<table><tr><th>Planted problem</th><th>Hours</th><th>Marked right</th><th>Bad kept</th><th>Good rejected</th><th>Capture error</th></tr>${s.tags.map((t) => `<tr><td>${TAGS[t.t]}</td><td class="mono">${t.n}</td><td class="mono">${t.right}/${t.n}</td><td class="mono" style="color:${t.keptBad ? "var(--bad)" : "inherit"}">${t.keptBad}</td><td class="mono" style="color:${t.rejGood ? "var(--bad)" : "inherit"}">${t.rejGood}</td><td class="mono">${Number.isNaN(t.mae) ? "n/a" : t.mae.toFixed(1) + " pp"}</td></tr>`).join("")}</table>`;
    const c = s.conf;
    document.getElementById("aqlx-conf").innerHTML = `<table><tr><th>Marked \\ version</th><th>valid</th><th>suspect</th><th>invalid</th></tr>${["valid", "suspect", "invalid"].map((a) => `<tr><td><span class="pill ${PILL[a]}">${a}</span></td>${["valid", "suspect", "invalid"].map((b) => `<td class="mono" style="${a === b ? "font-weight:700" : c[a][b] ? "color:var(--bad)" : ""}">${c[a][b]}</td>`).join("")}</tr>`).join("")}</table>`;
    const fails = s.rows.filter((x) => x.rec.unit === unit && (x.g.label !== x.o.label || (x.err !== null && x.err > 1)));
    document.getElementById("aqlx-fails").innerHTML = fails.length ? `<table><tr><th>Hour</th><th>Marked</th><th>Version</th><th>Why it was marked so</th><th>What the version did</th></tr>${fails.map((x) => `<tr><td class="mono">${x.rec.id}</td><td><span class="pill ${PILL[x.g.label]}">${x.g.label}</span> <span class="mono">${x.g.cap === null ? "" : x.g.cap + "%"}</span></td><td><span class="pill ${PILL[x.o.label]}">${x.o.label}</span> <span class="mono">${x.o.cap === null ? "" : x.o.cap + "%"}</span></td><td class="small">${esc(x.g.note || "clean hour")}</td><td class="small">${esc(x.o.why || "kept as is")}</td></tr>`).join("")}</table>` : '<p class="small"><span class="pill good">no misses</span> on this unit.</p>';
    const L = LOG.filter((r) => r.unit === unit);
    document.getElementById("aqlx-log").innerHTML = `<table><tr><th>Hour</th><th>State</th><th>h since start</th><th>Feed flow Nm³/h</th><th>Valid min</th><th>H₂O %</th><th>Feed CO₂ % dry</th><th>± within h</th><th>Vent flow Nm³/h dry</th><th>Vent CO₂ %</th><th>Product CO₂ Nm³/h</th><th>Sample dew pt °C</th></tr>${L.map((r) => `<tr class="mono small"><td>${r.id}</td><td>${r.state}</td><td>${r.state !== "run" ? "" : r.tsr === null ? "48+" : r.tsr}</td><td>${r.feed_flow}</td><td>${r.feed_ok_min}</td><td>${r.feed_h2o}</td><td>${r.feed_co2}</td><td>${r.feed_co2_sd}</td><td>${r.vent_flow}</td><td>${r.vent_co2}</td><td>${r.product_co2}</td><td>${r.sample_dp}</td></tr>`).join("")}</table>
      <p class="small note" style="margin-top:8px">Span checks (relative error found before recalibration): ${SPAN[unit].map((k) => `${k.h}:00 feed ${k.feed}%, vent ${k.vent}%`).join(" · ")}</p>`;
  }

  window.__aqlx = { LOG, GOLD, SPAN, VERSIONS, validate, score, UNITS };
  window.addEventListener("DOMContentLoaded", () => {
    const state = { name: "Validation v1", cfg: { ...VERSIONS["Validation v1"] }, unit: "P1" };
    const tabs = document.getElementById("aqlx-tabs"), own = document.getElementById("aqlx-own");
    const names = Object.keys(VERSIONS).concat(["Your rules"]);
    const ctl = { settle: "aqlx-settle", minOk: "aqlx-minok", noiseCV: "aqlx-noise", balance: "aqlx-bal" }, chk = { rescale: "aqlx-rescale", drift: "aqlx-drift", wet: "aqlx-wet" };
    const opts = { settle: [0, 1, 2, 3, 4, 5, 6, 8], minOk: [0, 30, 40, 50], noiseCV: [0, 6, 8, 10, 15], balance: [0, 3, 5, 10] };
    const lbl = { settle: (v) => (v ? `${v} h` : "none"), minOk: (v) => (v ? `under ${v} min` : "never"), noiseCV: (v) => (v ? `above ${v}%` : "off"), balance: (v) => (v ? `beyond ±${v}%` : "off") };
    for (const [k, id] of Object.entries(ctl)) document.getElementById(id).innerHTML = opts[k].map((v) => `<option value="${v}">${lbl[k](v)}</option>`).join("");
    const readOwn = () => { const c = { suspectMissing: 5 }; for (const [k, id] of Object.entries(ctl)) c[k] = +document.getElementById(id).value; for (const [k, id] of Object.entries(chk)) c[k] = document.getElementById(id).checked; return c; };
    const writeOwn = (c) => { for (const [k, id] of Object.entries(ctl)) document.getElementById(id).value = String(c[k]); for (const [k, id] of Object.entries(chk)) document.getElementById(id).checked = !!c[k]; };
    writeOwn(VERSIONS["Validation v2"]);
    const show = () => {
      tabs.innerHTML = names.map((n) => `<button class="${n === state.name ? "on" : ""}">${esc(n)}</button>`).join("");
      [...tabs.children].forEach((b) => (b.onclick = () => { state.name = b.textContent; state.cfg = state.name === "Your rules" ? readOwn() : { ...VERSIONS[state.name] }; show(); }));
      own.style.display = state.name === "Your rules" ? "" : "none";
      render(state);
    };
    [...Object.values(ctl), ...Object.values(chk)].forEach((id) => (document.getElementById(id).onchange = () => { state.cfg = readOwn(); render(state); }));
    show();
  });
})();
