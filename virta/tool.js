/* Roaming charge record reconciliation test set (demo). Twelve synthetic roaming sessions between two invented CPOs
   and two invented eMSPs: meter values, tariffs, the CPO's charge detail records and the eMSP's invoice line. A reference
   pricing engine computes what both parties should settle; two synthetic reconciliation versions run their own
   (flawed) engines and are scored on correct settlements, missed discrepancies and false disputes.
   Every operator, charger, token and price is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r2 = (x) => Math.round(x * 100 + 1e-9) / 100, r3 = (x) => Math.round(x * 1000) / 1000;
  const eur = (x) => "€" + x.toFixed(2);
  const pad = (n) => String(n).padStart(2, "0");

  // ---- Synthetic tariffs (EUR). Peak 07:00 to 22:00 local time.
  const TARIFFS = {
    "ZTV-AC-7": { cpo: "Zentavolt", tz: 60, flat: 0.5, peak: 0.39, offpeak: 0.29, idleRate: 0.1, grace: 15, text: "€0.50 per session · €0.39/kWh 07:00–22:00, €0.29/kWh 22:00–07:00 · €0.10/min idle after 15 min grace" },
    "BRK-DC-50": { cpo: "Brakkel Charge", tz: 120, flat: 0, peak: 0.59, offpeak: 0.59, idleRate: 0.2, grace: 10, text: "€0.59/kWh all day · €0.20/min idle after 10 min grace" },
  };
  const EVSE = { "ZTV-AC-7": "ZZ*ZTV*E9001", "BRK-DC-50": "ZZ*BRK*E9050" };

  // ---- Sessions: local start, power per 15-minute step, idle minutes after charging stops, and how each party priced it.
  // cpoMode / emspMode list the deviations from the correct engine that party made (empty = priced correctly).
  const DEF = [
    { id: "S1", tags: ["clean"], tariff: "ZTV-AC-7", emsp: "Ruvanna Mobility", token: "ZZ-RUV-9C0101", start: "2026-11-12T14:00", kw: Array(8).fill(7), idle: 10, cpoMode: {}, emspMode: {}, why: "Control session: both sides price it the same way." },
    { id: "S2", tags: ["midnight", "tariff change"], tariff: "ZTV-AC-7", emsp: "Plimo Drive", token: "ZZ-PLM-9C0202", start: "2026-11-14T20:30", kw: Array(16).fill(11), idle: 5, cpoMode: {}, emspMode: { split: false }, why: "Crosses 22:00 and midnight. The eMSP priced every kWh at the 20:30 price." },
    { id: "S3", tags: ["tariff change"], tariff: "ZTV-AC-7", emsp: "Ruvanna Mobility", token: "ZZ-RUV-9C0103", start: "2026-11-17T06:00", kw: Array(8).fill(7), idle: 0, cpoMode: {}, emspMode: {}, why: "Crosses 07:00. Both sides split it correctly; a reconciler that prices at the start time disagrees with both." },
    { id: "S4", tags: ["meter reset"], tariff: "BRK-DC-50", emsp: "Ruvanna Mobility", token: "ZZ-RUV-9C0104", start: "2026-11-19T10:00", kw: [48, 50, 50, 46], reset: 2, idle: 4, cpoMode: { energy: "sinceReset" }, emspMode: "copyCpo", why: "The charger rebooted and its register restarted at 0. The CDR counts only energy after the reset and the eMSP copied the CDR, so both invoices agree and both are wrong." },
    { id: "S5", tags: ["duplicate record"], tariff: "BRK-DC-50", emsp: "Plimo Drive", token: "ZZ-PLM-9C0205", start: "2026-11-20T13:00", kw: [45, 45, 40], idle: 3, dupCdr: true, cpoMode: {}, emspMode: {}, why: "The CPO resent the same CDR (same id) after a timeout. It must settle once." },
    { id: "S6", tags: ["idle fee"], tariff: "ZTV-AC-7", emsp: "Plimo Drive", token: "ZZ-PLM-9C0206", start: "2026-11-21T18:00", kw: Array(6).fill(7), idle: 45, cpoMode: {}, emspMode: { idle: false }, why: "Car stayed plugged in 45 minutes after charging stopped. The CPO billed the idle fee; the eMSP did not pass it on." },
    { id: "S7", tags: ["idle fee"], tariff: "ZTV-AC-7", emsp: "Ruvanna Mobility", token: "ZZ-RUV-9C0107", start: "2026-11-24T09:00", kw: Array(8).fill(7), idle: 15, cpoMode: { grace: false }, emspMode: {}, why: "Idle for exactly the 15-minute grace period. The CPO charged idle minutes without the grace." },
    { id: "S8", tags: ["time zone"], tariff: "BRK-DC-50", emsp: "Ruvanna Mobility", token: "ZZ-RUV-9C0108", start: "2026-12-01T00:30", kw: [50, 48], idle: 2, cpoMode: {}, emspMode: { date: "utc" }, why: "Starts 00:30 local on 1 December, which is 30 November in UTC. Same amount on both sides, but the eMSP booked it into the November invoice." },
    { id: "S9", tags: ["looks wrong, is right"], tariff: "ZTV-AC-7", emsp: "Plimo Drive", token: "ZZ-PLM-9C0209", start: "2026-11-25T12:00", kw: [1.6], idle: 0, cpoMode: {}, emspMode: {}, why: "A nearly full battery: 0.39 kWh plus the session fee comes to €1.67 per kWh, which looks wrong, but both sides are right." },
    { id: "S10", tags: ["looks wrong, is right"], tariff: "BRK-DC-50", emsp: "Plimo Drive", token: "ZZ-PLM-9C0210", start: "2026-11-27T08:00", kw: [50], idle: 0, cpoMode: {}, emspMode: {}, why: "First of two real sessions: the driver unplugged and plugged in again." },
    { id: "S11", tags: ["looks wrong, is right"], tariff: "BRK-DC-50", emsp: "Plimo Drive", token: "ZZ-PLM-9C0210", start: "2026-11-27T08:30", kw: [50, 48], idle: 0, cpoMode: {}, emspMode: {}, why: "Same token and charger 15 minutes after S10, but a new session id and CDR id. It is not a duplicate." },
    { id: "S12", tags: ["time zone"], tariff: "ZTV-AC-7", emsp: "Ruvanna Mobility", token: "ZZ-RUV-9C0112", start: "2026-11-29T00:15", kw: Array(6).fill(7), idle: 0, cpoMode: {}, emspMode: {}, why: "Starts 00:15 local, still 28 November in UTC. Both sides booked the local date; the reconciler must too." },
  ];

  // Local "YYYY-MM-DDTHH:MM" plus offset (minutes) -> UTC ms
  const toUtc = (local, tz) => Date.UTC(+local.slice(0, 4), +local.slice(5, 7) - 1, +local.slice(8, 10), +local.slice(11, 13), +local.slice(14, 16)) - tz * 60000;
  const fmtLocal = (ms, tz) => { const d = new Date(ms + tz * 60000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
  const isoUtc = (ms) => new Date(ms).toISOString().replace(".000Z", "Z");

  // Build meter samples (Energy register, kWh) every 15 minutes, with seeded power jitter; plant the reset.
  const R = rng(9417);
  const SESSIONS = DEF.map((d, k) => {
    const t = TARIFFS[d.tariff], t0 = toUtc(d.start, t.tz);
    let reg = d.tariff === "BRK-DC-50" ? 18204.3 + 61.7 * k : 7311.25 + 23.4 * k; reg = r3(reg);
    const samples = [[t0, reg]];
    d.kw.forEach((kw, i) => {
      if (d.reset === i) samples.push([t0 + i * 900000, 0]), (reg = 0); // reboot: register restarts at 0
      reg = r3(reg + kw * (1 + (R() - 0.5) * 0.06) * 0.25);
      samples.push([t0 + (i + 1) * 900000, reg]);
    });
    const chargeEnd = t0 + d.kw.length * 900000, plugOut = chargeEnd + d.idle * 60000;
    const cdrId = "CDR-9" + String(4100 + k);
    return { ...d, t, tz: t.tz, evse: EVSE[d.tariff], cpo: t.cpo, t0, samples, chargeEnd, plugOut, cdrId };
  });

  // ---- Pricing engine. opts: split (tariff bands per interval), energy ("sum" | "endMinusStart" | "sinceReset"), idle, grace, date ("local" | "utc")
  const CORRECT = { split: true, energy: "sum", idle: true, grace: true, date: "local" };
  function price(s, o) {
    o = { ...CORRECT, ...o };
    const S = s.samples, bands = { peak: 0, offpeak: 0 };
    const band = (ms) => { const h = new Date(ms + s.tz * 60000).getUTCHours(); return h >= 7 && h < 22 ? "peak" : "offpeak"; };
    if (o.energy === "endMinusStart") bands[band(S[0][0])] = Math.max(0, S[S.length - 1][1] - S[0][1]);
    else {
      let from = 0; if (o.energy === "sinceReset") for (let i = 1; i < S.length; i++) if (S[i][1] < S[i - 1][1]) from = i;
      for (let i = from + 1; i < S.length; i++) { const dlt = S[i][1] - S[i - 1][1]; if (dlt > 0) bands[o.split ? band(S[i - 1][0]) : band(S[0][0])] += dlt; }
    }
    bands.peak = r3(bands.peak); bands.offpeak = r3(bands.offpeak);
    const idleMin = Math.round((s.plugOut - s.chargeEnd) / 60000), billedIdle = o.idle ? Math.max(0, idleMin - (o.grace ? s.t.grace : 0)) : 0;
    const parts = { flat: s.t.flat, peak: bands.peak * s.t.peak, offpeak: bands.offpeak * s.t.offpeak, idle: billedIdle * s.t.idleRate };
    const total = r2(parts.flat + parts.peak + parts.offpeak + parts.idle);
    const date = (o.date === "utc" ? new Date(s.t0).toISOString() : fmtLocal(s.t0, s.tz)).slice(0, 10);
    return { kwh: r3(bands.peak + bands.offpeak), bands, idleMin, billedIdle, parts, total, date };
  }

  // What each party actually sent: the CPO's CDR(s) and the eMSP's invoice line.
  SESSIONS.forEach((s) => {
    const c = price(s, s.cpoMode);
    s.cdrs = [{ id: s.cdrId, session_id: s.id, total_energy: c.kwh, total_cost: c.total, booking_date: c.date }];
    if (s.dupCdr) s.cdrs.push({ ...s.cdrs[0] });
    const e = s.emspMode === "copyCpo" ? c : price(s, s.emspMode);
    s.emspLine = { amount: e.total, booking_date: e.date };
    s.gold = price(s, {});
  });

  // ---- Reconciliation: one function, configured per version. Gold = the correct configuration.
  const TOL = 0.01;
  function reconcile(cfg) {
    const out = {}, seen = [];
    for (const s of SESSIONS) {
      let cdrs = s.cdrs;
      if (cfg.dedup !== "none") cdrs = cdrs.filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i);
      const p = price(s, cfg.engine);
      const near = cfg.dedup === "tokenEvse" && seen.find((q) => q.token === s.token && q.evse === s.evse && s.t0 - q.plugOut <= 20 * 60000 && s.t0 >= q.t0);
      seen.push(s);
      if (near) { out[s.id] = { amount: 0, booking_date: p.date, dispute: false, note: "treated as a duplicate of " + near.id }; continue; }
      const cpoSum = r2(cdrs.reduce((a, c) => a + c.total_cost, 0)), amount = r2(p.total * cdrs.length);
      const sides = Math.abs(cpoSum - s.emspLine.amount) > TOL;
      const vsEngine = Math.abs(cpoSum - amount) > TOL || Math.abs(s.emspLine.amount - amount) > TOL;
      const dates = cdrs[0].booking_date !== s.emspLine.booking_date;
      const sanity = cfg.maxPerKwh && p.kwh > 0 && p.total / p.kwh > cfg.maxPerKwh;
      out[s.id] = { amount, booking_date: p.date, dispute: !!(sides || (cfg.full && (vsEngine || dates)) || sanity) };
    }
    return out;
  }
  const GOLD_CFG = { engine: {}, dedup: "cdrId", full: true };
  const V1_CFG = { engine: { split: false, energy: "endMinusStart", idle: false, date: "utc" }, dedup: "none", full: false, maxPerKwh: 1.5 };
  const V2_CFG = { engine: { date: "utc" }, dedup: "tokenEvse", full: true };
  const GOLD = reconcile(GOLD_CFG);
  const strip = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { amount: v.amount, booking_date: v.booking_date, dispute: v.dispute }]));
  const RELEASES = { "Reconciler v1 (synthetic)": strip(reconcile(V1_CFG)), "Reconciler v2 (synthetic)": strip(reconcile(V2_CFG)) };

  function score(rel) {
    const rows = SESSIONS.map((s) => {
      const g = GOLD[s.id], o = rel[s.id] || {};
      const amt = +o.amount, amtOk = Math.abs(amt - g.amount) <= TOL, dateOk = o.booking_date === g.booking_date, disp = o.dispute === true;
      const missed = g.dispute && !disp, falseD = !g.dispute && disp;
      return { s, g, o, amtOk, dateOk, missed, falseD, pass: amtOk && dateOk && !missed && !falseD, err: isNaN(amt) ? g.amount : Math.abs(amt - g.amount) };
    });
    const tags = {}; rows.forEach((x) => x.s.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (x.pass) tags[t].ok++; }));
    const c = (f) => rows.filter(f).length;
    return { rows, tags, n: rows.length, pass: c((x) => x.pass), amtOk: c((x) => x.amtOk), dateOk: c((x) => x.dateOk), missed: c((x) => x.missed), falseD: c((x) => x.falseD),
      realDisputes: c((x) => x.g.dispute), money: r2(rows.reduce((a, x) => a + x.err, 0)) };
  }

  // ---- Rendering
  function chart(s) {
    const W = 560, H = 210, L = 44, B = 28, T = 12, Rr = 10;
    const tEnd = Math.max(s.plugOut, s.chargeEnd), span = tEnd - s.t0 || 1;
    const pts = []; let cum = 0; s.samples.forEach((p, i) => { if (i) { const d = p[1] - s.samples[i - 1][1]; if (d > 0) cum += d; } pts.push([p[0], cum]); });
    pts.push([s.plugOut, cum]);
    const maxE = Math.max(1, cum) * 1.1;
    const X = (ms) => L + ((ms - s.t0) / span) * (W - L - Rr), Y = (e) => H - B - (e / maxE) * (H - B - T);
    let g = "";
    if (s.t.peak !== s.t.offpeak) { // shade off-peak stretches
      for (let m = s.t0; m < tEnd; m += 900000) { const h = new Date(m + s.tz * 60000).getUTCHours(); if (!(h >= 7 && h < 22)) g += `<rect x="${X(m)}" y="${T}" width="${X(Math.min(m + 900000, tEnd)) - X(m)}" height="${H - B - T}" fill="#e8eefe"/>`; }
    }
    if (s.plugOut > s.chargeEnd) { const gEnd = Math.min(s.plugOut, s.chargeEnd + s.t.grace * 60000); g += `<rect x="${X(s.chargeEnd)}" y="${T}" width="${X(gEnd) - X(s.chargeEnd)}" height="${H - B - T}" fill="#ecebe5"/>`; if (s.plugOut > gEnd) g += `<rect x="${X(gEnd)}" y="${T}" width="${X(s.plugOut) - X(gEnd)}" height="${H - B - T}" fill="#fdf1d8"/>`; }
    for (let i = 0; i <= 4; i++) { const e = (maxE * i) / 4; g += `<line x1="${L}" x2="${W - Rr}" y1="${Y(e)}" y2="${Y(e)}" stroke="#e3e1da"/><text x="${L - 6}" y="${Y(e) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${e.toFixed(e < 10 ? 1 : 0)}</text>`; }
    const step = span > 3 * 3600000 ? 3600000 : 1800000;
    for (let m = Math.ceil(s.t0 / step) * step; m <= tEnd; m += step) g += `<text x="${X(m)}" y="${H - 10}" font-size="10" text-anchor="middle" fill="#5d6170">${fmtLocal(m, s.tz).slice(11)}</text>`;
    g += `<polyline fill="none" stroke="#2f5bea" stroke-width="2" points="${pts.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(" ")}"/>`;
    s.samples.forEach((p, i) => { if (i && p[1] < s.samples[i - 1][1]) g += `<line x1="${X(p[0])}" x2="${X(p[0])}" y1="${T}" y2="${H - B}" stroke="#b3261e" stroke-dasharray="4 3"/><text x="${X(p[0]) + 4}" y="${T + 12}" font-size="10" fill="#b3261e">register reset to 0</text>`; });
    g += `<text x="${L}" y="${T - 2}" font-size="10" fill="#5d6170">kWh delivered (local time, UTC${s.tz >= 0 ? "+" : "-"}${pad(Math.abs(s.tz) / 60)}:00)</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Energy delivered over the session">${g}</svg>
      <div class="note small">${s.t.peak !== s.t.offpeak ? '<span style="background:#e8eefe;padding:0 6px">off-peak</span> ' : ""}<span style="background:#ecebe5;padding:0 6px">idle, in grace</span> <span style="background:#fdf1d8;padding:0 6px">idle, billable</span></div>`;
  }
  function breakdown(s) {
    const g = s.gold, line = (a, b) => `<tr><td>${a}</td><td class="mono" style="text-align:right">${b}</td></tr>`;
    return `<div class="tablewrap" style="margin-top:10px"><table>
      ${line("Session fee", eur(g.parts.flat))}
      ${g.bands.peak ? line(`${g.bands.peak.toFixed(3)} kWh at ${eur(s.t.peak)}${s.t.peak !== s.t.offpeak ? " (peak)" : ""}`, eur(g.parts.peak)) : ""}
      ${g.bands.offpeak ? line(`${g.bands.offpeak.toFixed(3)} kWh at ${eur(s.t.offpeak)} (off-peak)`, eur(g.parts.offpeak)) : ""}
      ${line(`Idle ${g.idleMin} min, ${g.billedIdle} billable at ${eur(s.t.idleRate)}/min`, eur(g.parts.idle))}
      <tr><th>Both parties should settle</th><th class="mono" style="text-align:right">${eur(g.total)}</th></tr></table></div>
      <div class="small" style="margin-top:8px">CPO sent ${s.cdrs.length} CDR${s.cdrs.length > 1 ? "s" : ""}: ${s.cdrs.map((c) => `<span class="mono">${c.id}</span> ${c.total_energy.toFixed(3)} kWh ${eur(c.total_cost)} booked ${c.booking_date}`).join(" · ")}<br>eMSP invoice line: ${eur(s.emspLine.amount)} booked ${s.emspLine.booking_date}</div>
      <div class="note small" style="margin-top:4px">${esc(s.why)}</div>
      <details style="margin-top:6px"><summary class="small">Meter values (Energy register, kWh, UTC)</summary><div class="mono small">${s.samples.map((p) => `${isoUtc(p[0])} ${p[1].toFixed(3)}`).join("<br>")}<br>plug-out ${isoUtc(s.plugOut)}</div></details>`;
  }
  function table() {
    const st = (s) => { const c = s.cdrs[0].total_cost !== s.gold.total || s.cdrs[0].booking_date !== s.gold.date, e = s.emspLine.amount !== s.gold.total || s.emspLine.booking_date !== s.gold.date; return !GOLD[s.id].dispute ? '<span class="pill good">settle as sent</span>' : `<span class="pill bad">${c && e ? "both wrong" : c ? "CPO wrong" : "eMSP wrong"}</span>`; };
    return `<div class="tablewrap"><table><tr><th>Session</th><th>CPO → eMSP</th><th>Local start</th><th>CPO CDR</th><th>eMSP line</th><th>Should settle</th><th>Book on</th><th>Hand label</th></tr>${SESSIONS.map((s) => `<tr data-s="${s.id}" style="cursor:pointer"><td class="mono">${s.id}</td><td class="small">${esc(s.cpo)} → ${esc(s.emsp)}</td><td class="mono small">${fmtLocal(s.t0, s.tz)}</td><td class="mono">${s.cdrs.map((c) => eur(c.total_cost)).join(" + ")}</td><td class="mono">${eur(s.emspLine.amount)}</td><td class="mono"><b>${eur(s.gold.total)}</b></td><td class="mono small">${GOLD[s.id].booking_date}</td><td>${st(s)}</td></tr>`).join("")}</table></div>`;
  }
  function renderScore(s, base) {
    const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
    const stat = (label, val, bad, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${val}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    const reg = base ? s.rows.filter((x, i) => !x.pass && base.rows[i].pass) : [], fix = base ? s.rows.filter((x, i) => x.pass && !base.rows[i].pass) : [];
    let h = `<div class="grid3">
      ${stat("Sessions settled right", `${s.pass}/${s.n} <small>${pct(s.pass, s.n)}%</small>`, s.pass < s.n, base ? `${fix.length} fixed · ${reg.length} newly broken against v1` : "amount, booking day and dispute decision all right")}
      ${stat("Missed discrepancies", `${s.missed}/${s.realDisputes}`, s.missed > 0, "invoices disagree with the right settlement, no dispute raised")}
      ${stat("False disputes", `${s.falseD}`, s.falseD > 0, "dispute raised where both parties were right")}
      ${stat("Wrong amounts", `${s.n - s.amtOk}`, s.amtOk < s.n, `${eur(s.money)} settled wrongly in total`)}
      ${stat("Wrong booking day", `${s.n - s.dateOk}`, s.dateOk < s.n, "booked on a date other than the local start date")}
      <div class="card"><div class="label">Pass rate by trap</div>${Object.entries(s.tags).map(([t, v]) => `<div class="row small" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar" style="margin-bottom:5px"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div>`).join("")}</div>
    </div>`;
    const fails = s.rows.filter((x) => !x.pass);
    h += `<div style="margin-top:16px"><div class="label">${fails.length ? "Sessions this version gets wrong" : "Every session settles right"}</div>` + fails.map((x) => {
      const i = s.rows.indexOf(x), newly = base && base.rows[i].pass, L = [];
      if (!x.amtOk) L.push(`<span class="pill bad">amount</span> settles ${isNaN(+x.o.amount) ? "(nothing)" : eur(+x.o.amount)}, should be ${eur(x.g.amount)}`);
      if (!x.dateOk) L.push(`<span class="pill bad">booking day</span> ${esc(x.o.booking_date || "(nothing)")}, should be ${x.g.booking_date}`);
      if (x.missed) L.push(`<span class="pill bad">missed discrepancy</span> no dispute raised`);
      if (x.falseD) L.push(`<span class="pill warn">false dispute</span> both parties were right`);
      return `<div class="case fail"><div class="meta">${x.s.id} · ${esc(x.s.cpo)} → ${esc(x.s.emsp)} · ${x.s.tags.map(esc).join(" · ")} ${newly ? '<span class="pill bad">newly broken</span>' : ""}</div>${L.map((l) => `<div class="small">${l}</div>`).join("")}<div class="note small" style="margin-top:4px">${esc(x.s.why)}</div></div>`;
    }).join("") + `</div>`;
    return h;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const sel = $("vrt-sel");
    sel.innerHTML = SESSIONS.map((s) => `<option value="${s.id}">${s.id} · ${esc(s.cpo)} → ${esc(s.emsp)} · ${s.tags.join(", ")}</option>`).join("");
    const pick = () => { const s = SESSIONS.find((x) => x.id === sel.value) || SESSIONS[0]; $("vrt-tariff").textContent = `${s.evse} · tariff ${s.tariff}: ${s.t.text}`; $("vrt-chart").innerHTML = chart(s); $("vrt-break").innerHTML = breakdown(s); };
    sel.onchange = pick;
    $("vrt-table").innerHTML = table();
    $("vrt-table").onclick = (e) => { const tr = e.target.closest && e.target.closest("tr[data-s]"); if (tr) { sel.value = tr.dataset.s; pick(); } };
    pick();
    const names = Object.keys(RELEASES); let cur = names[0];
    const tabs = $("vrt-tabs"), ta = $("vrt-ta"), out = $("vrt-out"), msg = $("vrt-msg");
    const fill = () => { ta.value = cur === "__own" ? JSON.stringify(Object.fromEntries(SESSIONS.map((s) => [s.id, { amount: null, booking_date: "", dispute: false }])), null, 1) : JSON.stringify(RELEASES[cur], null, 1); };
    const show = () => {
      tabs.innerHTML = names.map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-i="own" class="${cur === "__own" ? "on" : ""}">Paste my own</button>`;
      [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.dataset.i === "own" ? "__own" : names[+b.dataset.i]; fill(); show(); run(); }));
    };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected an object keyed by session id"); msg.textContent = ""; }
      catch (e) { msg.innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
      out.innerHTML = renderScore(score(rel), cur !== names[0] ? score(RELEASES[names[0]]) : null);
    };
    $("vrt-go").onclick = run; fill(); show(); run();
  });
})();
