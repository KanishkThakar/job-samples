/* Charging session billing checks (demo). A month of synthetic OCPP 1.6-style message logs from three e-truck depots
   (StartTransaction, MeterValues, StopTransaction, BootNotification), each depot's access and price rules, and the
   invoice lines a simple billing engine produced from those logs. Faults are planted on purpose: lost StopTransactions,
   a meter register reset, a meter gap across the night-tariff boundary, duplicate StartTransactions, RFID cards used
   outside their access window or after being blocked, and sessions crossing a midnight price-list change. A checker
   rebuilds every session from the raw messages, prices it under the depot's rules and reconciles it to its invoice line.
   Depots, fleets, cards, prices and logs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const eur = (x) => (x <= -0.005 ? "-" : "") + "€" + Math.abs(x).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), r2 = (x) => Math.round(x * 100) / 100;

  // ---------- Calendar: minutes from 2027-02-01 00:00 depot local time (1 Feb 2027 is a Monday) ----------
  const DAYS = 28, H = 60, D = 1440;
  const iso = (m) => { const d = new Date(Date.UTC(2027, 1, 1) + m * 60000); return d.toISOString().slice(0, 16); };
  const short = (m) => { const d = Math.floor(m / D); return `${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d % 7]} ${d + 1} Feb ${String(Math.floor((m % D) / H)).padStart(2, "0")}:${String(m % H).padStart(2, "0")}`; };
  const dow = (m) => Math.floor(m / D) % 7, tod = (m) => m % D;

  // ---------- Fleets, cards, depots and their rules (all synthetic) ----------
  const FLEETS = { BRN: "Brannik Transport", SLV: "Solvo Linehaul", TRV: "Tervik Freight", QND: "Quend Parcel" };
  const CARDS = {}; Object.keys(FLEETS).forEach((f, fi) => { for (let k = 1; k <= 4; k++) CARDS[`9${"ABCD"[fi]}${f}0${k}`] = f; });
  const BLOCKED = { "9ABRN03": 9 * D }; // card reported lost; blocked from 10 Feb 00:00
  const windowOK = (w, m) => { if (!w) return true; if (w.weekendOnly) return dow(m) >= 5; const t = tod(m); return w.from < w.to ? t >= w.from && t < w.to : t >= w.from || t < w.to; };
  const DEPOTS = [
    { id: "D1", name: "Veltmar Yard", chargers: 4, kw: 150, fee: 0,
      access: { BRN: null, SLV: { from: 18 * H, to: 6 * H, text: "may start 18:00 to 06:00" }, TRV: null },
      price: (m) => (tod(m) >= 22 * H || tod(m) < 6 * H ? 0.34 : 0.44), cuts: (a, b) => { const c = []; for (let d = Math.floor(a / D); d <= Math.floor(b / D); d++) c.push(d * D + 6 * H, d * D + 22 * H); return c; },
      priceText: "€0.44/kWh 06:00 to 22:00, €0.34/kWh 22:00 to 06:00" },
    { id: "D2", name: "Krossen Depot", chargers: 3, kw: 180, fee: 0,
      access: { BRN: null, QND: null },
      price: (m) => (m < 14 * D ? 0.39 : 0.43), cuts: () => [14 * D],
      priceText: "€0.39/kWh, new price list €0.43/kWh from 15 Feb 00:00" },
    { id: "D3", name: "Ostrel Hub", chargers: 3, kw: 150, fee: 3.0,
      access: { TRV: null, QND: null, SLV: { weekendOnly: true, text: "weekends only" } },
      price: () => 0.41, cuts: () => [],
      priceText: "€0.41/kWh plus €3.00 per session" },
  ];
  const DEP = Object.fromEntries(DEPOTS.map((d) => [d.id, d]));

  // ---------- Sessions (the truth) and planted faults ----------
  // plant: nostop | reset | gap | dup | window | blocked | (midnight sessions at D2 occur by design)
  function makeSessions() {
    const r = rng(2027), S = [];
    const cardOf = (f) => Object.keys(CARDS).filter((c) => CARDS[c] === f && !BLOCKED[c])[Math.floor(r() * 3)];
    for (const dp of DEPOTS) for (let c = 1; c <= dp.chargers; c++) {
      for (let d = 0; d < DAYS; d++) {
        if (dp.id === "D3" && dow(d * D) < 5 && r() < 0.35) { // daytime top-up charge at D3
          const f = ["TRV", "QND"][Math.floor(r() * 2)], st = d * D + 10 * H + Math.floor(r() * 12) * 15 + 3;
          S.push({ dp: dp.id, c, card: cardOf(f), start: st, end: st + 60 + Math.floor(r() * 6) * 15 + 7, kwh: 60 + Math.floor(r() * 90), kw: dp.kw * (0.85 + 0.1 * r()) });
        }
        if (r() < 0.62) {
          const fs = Object.keys(dp.access).filter((f) => !dp.access[f] || (dp.access[f].weekendOnly ? dow(d * D) >= 5 : true));
          const f = fs[Math.floor(r() * fs.length)], w = dp.access[f];
          const arr = d * D + (w && w.from ? 18 * H + Math.floor(r() * 12) * 15 : 16 * H + 30 + Math.floor(r() * 20) * 15) + Math.floor(r() * 10) + 1;
          S.push({ dp: dp.id, c, card: cardOf(f), start: arr, end: (d + 1) * D + 4 * H + 30 + Math.floor(r() * 12) * 15 + Math.floor(r() * 10), kwh: 140 + Math.floor(r() * 300), kw: dp.kw * (0.85 + 0.1 * r()) });
        }
      }
    }
    S.sort((a, b) => a.start - b.start);
    const pick = (pred) => S.find((s) => !s.plant && pred(s));
    const plant = (s, p, why) => { s.plant = p; s.why = why; return s; };
    plant(pick((s) => s.dp === "D1" && s.start > 3 * D), "nostop", "StopTransaction never arrived");
    plant(pick((s) => s.dp === "D3" && s.start > 18 * D && s.end - s.start > 600), "nostop", "StopTransaction never arrived");
    plant(pick((s) => s.dp === "D2" && s.start > 6 * D && s.start < 13 * D && s.kwh > 250), "reset", "Charger rebooted mid-charge; meter register restarted at 0");
    plant(pick((s) => s.dp === "D1" && s.start > 11 * D && tod(s.start) < 20 * H && (22 * H - tod(s.start)) * s.kw / 60 < s.kwh), "gap", "No MeterValues for about 3 h around 22:00");
    plant(pick((s) => s.dp === "D2" && s.start > 16 * D), "dup", "StartTransaction sent twice; the first transaction is orphaned");
    plant(pick((s) => s.dp === "D3" && s.start > 8 * D && tod(s.start) > 15 * H), "dup", "StartTransaction sent twice; the first transaction is orphaned");
    // Access-rule violations: placed on free charger slots
    const free = (dp, c, a, b) => !S.some((s) => s.dp === dp && s.c === c && s.start < b + 30 && s.end > a - 30);
    const add = (o) => { for (let c = 1; c <= DEP[o.dp].chargers; c++) if (free(o.dp, c, o.start, o.end)) { S.push({ ...o, c }); return; } };
    add({ dp: "D1", card: "9BSLV02", start: 5 * D + 13 * H + 12, end: 5 * D + 15 * H + 40, kwh: 190, kw: 140, plant: "window", why: "Solvo card at Veltmar Yard outside 18:00 to 06:00" });
    add({ dp: "D3", card: "9BSLV01", start: 17 * D + 11 * H + 4, end: 17 * D + 13 * H + 2, kwh: 150, kw: 140, plant: "window", why: "Solvo card at Ostrel Hub on a weekday" });
    add({ dp: "D2", card: "9ABRN03", start: 16 * D + 19 * H + 21, end: 17 * D + 5 * H + 10, kwh: 280, kw: 165, plant: "blocked", why: "Card reported lost and blocked since 10 Feb, accepted from the charger's local cache" });
    add({ dp: "D2", card: "9DQND02", start: 13 * D + 22 * H + 41, end: 14 * D + 5 * H + 20, kwh: 360, kw: 160, plant: "midnight", why: "Charging across the 15 Feb 00:00 price-list change" });
    S.sort((a, b) => a.start - b.start);
    return S;
  }

  // ---------- OCPP-style message log generated from the sessions ----------
  function makeLog(S) {
    const reg = {}, log = []; let tx = 90001;
    for (const s of S) {
      const cp = `${s.dp}-C${s.c}`; reg[cp] = reg[cp] || 4000000 + ((s.c * 7919 + s.dp.charCodeAt(1) * 104729) % 900000) * 10;
      const r0 = reg[cp], delivered = (m) => Math.min(s.kwh * 1000, Math.round(((m - s.start) / 60) * s.kw * 1000)); // Wh, full power then idle
      const resetAt = s.plant === "reset" ? Math.ceil((s.start + 75) / 15) * 15 : null; // reboot on a meter-value tick
      const regAt = (m) => (resetAt != null && m > resetAt ? delivered(m) - delivered(resetAt) : r0 + delivered(m)); // register restarts at 0 after the reboot
      s.tx = tx++;
      if (s.plant === "dup") { s.orphan = s.tx; s.tx = tx++; log.push({ t: s.start, cp, action: "StartTransaction", p: { connectorId: 1, idTag: s.card, meterStart: r0, timestamp: iso(s.start) }, conf: { transactionId: s.orphan, idTagInfo: { status: "Accepted" } }, note: "no response reached the charger, so it sent the request again" }); }
      log.push({ t: s.start, cp, action: "StartTransaction", p: { connectorId: 1, idTag: s.card, meterStart: r0, timestamp: iso(s.start) }, conf: { transactionId: s.tx, idTagInfo: { status: s.plant === "blocked" ? "Blocked" : "Accepted" } } });
      let last = s.start;
      for (let m = Math.ceil((s.start + 1) / 15) * 15; m < s.end; m += 15) {
        if (s.plant === "gap" && m > s.start + 30 && tod(m) >= 20 * H + 45 && tod(m) <= 23 * H + 30) continue;
        if (resetAt != null && m > resetAt && last <= resetAt) log.push({ t: resetAt, cp, action: "BootNotification", p: { chargePointVendor: "Example", chargePointModel: "DC-180" }, conf: { status: "Accepted" } });
        { log.push({ t: m, cp, action: "MeterValues", p: { connectorId: 1, transactionId: s.tx, meterValue: [{ timestamp: iso(m), sampledValue: [{ value: String(regAt(m)), measurand: "Energy.Active.Import.Register", unit: "Wh" }] }] } }); last = m; }
      }
      if (s.plant !== "nostop") log.push({ t: s.end, cp, action: "StopTransaction", p: { transactionId: s.tx, idTag: s.card, meterStop: regAt(s.end), timestamp: iso(s.end), reason: "EVDisconnected" } });
      reg[cp] = resetAt != null ? regAt(s.end) : r0 + delivered(s.end);
      s.trueKwh = delivered(s.end) / 1000;
    }
    log.sort((a, b) => a.t - b.t);
    return log;
  }

  // ---------- Shared parsing: transactions with their samples ----------
  function parse(log) {
    const T = {}, boots = {};
    for (const m of log) {
      if (m.action === "StartTransaction") T[m.conf.transactionId] = { tx: m.conf.transactionId, cp: m.cp, dp: m.cp.split("-")[0], card: m.p.idTag, start: m.t, meterStart: m.p.meterStart, status: m.conf.idTagInfo.status, samples: [], stop: null, msgs: [m] };
      else if (m.action === "MeterValues") { const t = T[m.p.transactionId]; t.samples.push({ t: m.t, v: +m.p.meterValue[0].sampledValue[0].value }); t.msgs.push(m); }
      else if (m.action === "StopTransaction") { const t = T[m.p.transactionId]; t.stop = { t: m.t, v: m.p.meterStop, reason: m.p.reason }; t.msgs.push(m); }
      else if (m.action === "BootNotification") (boots[m.cp] = boots[m.cp] || []).push(m);
    }
    Object.values(T).forEach((t) => { const end = t.stop ? t.stop.t : t.samples.length ? t.samples[t.samples.length - 1].t : t.start; (boots[t.cp] || []).filter((b) => b.t >= t.start && b.t <= end).forEach((b) => t.msgs.push(b)); t.msgs.sort((a, b) => a.t - b.t); });
    return T;
  }
  // Energy (kWh) per price band, splitting each meter interval at band and price-list boundaries in proportion to time.
  function split(dp, pts, priceAtStart) {
    const out = {}; let kwh = 0;
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], dE = (b.v - a.v) / 1000;
      if (dE <= 0 || b.t <= a.t) continue;
      const cuts = dp.cuts(a.t, b.t).filter((c) => c > a.t && c < b.t).sort((x, y) => x - y), edges = [a.t, ...cuts, b.t];
      for (let j = 1; j < edges.length; j++) {
        const e = (dE * (edges[j] - edges[j - 1])) / (b.t - a.t), p = priceAtStart != null ? priceAtStart(edges[j - 1]) : dp.price(edges[j - 1]);
        out[p] = (out[p] || 0) + e; kwh += e;
      }
    }
    return { bands: out, kwh };
  }

  // ---------- The billing engine that produced the invoice (synthetic, with typical shortcuts) ----------
  function engine(T) {
    const lines = [];
    for (const t of Object.values(T)) {
      let stop = t.stop;
      if (!stop) { // close an open transaction with the stop of a twin that started at the same moment on the same connector
        const twin = Object.values(T).find((u) => u !== t && u.cp === t.cp && u.start === t.start && u.stop);
        if (!twin) continue; // otherwise the session never reaches the invoice
        stop = twin.stop;
      }
      const dp = DEP[t.dp], kwh = Math.abs(stop.v - t.meterStart) / 1000;
      // Interval energy goes to the band at the interval start; the price list is the one valid when the session started.
      const pts = [{ t: t.start, v: t.meterStart }, ...t.samples, stop].filter((p, i, arr) => i === 0 || p.v >= arr[i - 1].v);
      const fr = {}; let tot = 0;
      for (let k = 1; k < pts.length; k++) { const e = pts[k].v - pts[k - 1].v; const p = t.dp === "D2" ? dp.price(t.start) : dp.price(pts[k - 1].t); fr[p] = (fr[p] || 0) + e; tot += e; }
      const avg = tot ? Object.entries(fr).reduce((a, [p, e]) => a + (+p * e) / tot, 0) : dp.price(t.start);
      lines.push({ line: lines.length + 1, tx: t.tx, fleet: CARDS[t.card] || "?", card: t.card, depot: t.dp, start: t.start, end: stop.t, kwh: +kwh.toFixed(3), amount: r2(kwh * avg + dp.fee) });
    }
    return lines;
  }

  // ---------- The checker: rebuild each session from raw messages, price it under the rules, reconcile ----------
  function check(T, lines, tolEur) {
    const byTx = Object.fromEntries(lines.map((l) => [l.tx, l])), res = [];
    const all = Object.values(T);
    for (const t of all) {
      const dp = DEP[t.dp], notes = [], issues = [];
      const twin = all.find((u) => u !== t && u.cp === t.cp && u.start === t.start && u.card === t.card && u.meterStart === t.meterStart);
      if (twin && !t.stop && !t.samples.length) { // orphaned duplicate: bill nothing
        const l = byTx[t.tx];
        res.push({ t, kind: "dup", exp: null, line: l, status: l ? "mismatch" : "ok", reasons: l ? [`duplicate StartTransaction (twin of ${twin.tx}); invoice line ${l.line} bills the same charge again`] : [], notes: ["duplicate StartTransaction, not billed"] });
        continue;
      }
      let pts = [{ t: t.start, v: t.meterStart }, ...t.samples];
      if (t.stop) pts.push(t.stop); else notes.push(`no StopTransaction; closed at the last MeterValues (${short(pts[pts.length - 1].t)})`);
      // Meter register resets: a drop in the register starts a new segment from 0 Wh.
      const seg = [pts[0]]; let base = 0;
      for (let k = 1; k < pts.length; k++) { if (pts[k].v < pts[k - 1].v) { base = seg[seg.length - 1].v; notes.push(`meter register dropped from ${pts[k - 1].v} to ${pts[k].v} Wh at ${short(pts[k].t)}; counted as a reset to 0`); } seg.push({ t: pts[k].t, v: pts[k].v + base }); }
      for (let k = 1; k < pts.length; k++) if (pts[k].t - pts[k - 1].t > 30) { const cross = dp.cuts(pts[k - 1].t, pts[k].t).some((c) => c > pts[k - 1].t && c < pts[k].t); notes.push(`no MeterValues for ${((pts[k].t - pts[k - 1].t) / 60).toFixed(1)} h${cross ? ", across a price boundary: split estimated in proportion to time" : ""}`); }
      const sp = split(dp, seg), end = seg[seg.length - 1].t;
      if (Object.keys(sp.bands).length > 1) notes.push("energy split across price bands: " + Object.entries(sp.bands).map(([p, e]) => `${e.toFixed(1)} kWh at €${(+p).toFixed(2)}`).join(", "));
      const amount = r2(Object.entries(sp.bands).reduce((a, [p, e]) => a + +p * e, 0) + dp.fee);
      // Access rules
      const f = CARDS[t.card];
      if (!f || !(f in dp.access)) issues.push(`card ${t.card} has no access at ${dp.name}`);
      else if (!windowOK(dp.access[f], t.start)) issues.push(`${FLEETS[f]} ${dp.access[f].text} at ${dp.name}; started ${short(t.start)}`);
      if (BLOCKED[t.card] != null && t.start >= BLOCKED[t.card]) issues.push(`card ${t.card} blocked since ${short(BLOCKED[t.card])}`);
      const exp = { kwh: +sp.kwh.toFixed(3), amount, end };
      const l = byTx[t.tx], reasons = [];
      if (issues.length) reasons.push(...issues.map((x) => "outside the access rules: " + x));
      if (!l) reasons.push("session missing from the invoice");
      else {
        if (Math.abs(l.kwh - exp.kwh) > 0.01) reasons.push(`energy ${l.kwh.toFixed(1)} kWh on the invoice, ${exp.kwh.toFixed(1)} kWh in the log`);
        if (Math.abs(l.amount - exp.amount) > tolEur) reasons.push(`amount ${eur(l.amount)} on the invoice, ${eur(exp.amount)} under the depot's rules (${eur(l.amount - exp.amount)})`);
      }
      res.push({ t, kind: "session", exp, line: l, status: issues.length ? "hold" : reasons.length ? "mismatch" : "ok", reasons, notes });
    }
    for (const l of lines) if (!T[l.tx]) res.push({ t: null, kind: "extra", line: l, status: "mismatch", reasons: ["invoice line with no transaction in the log"], notes: [] });
    return res.sort((a, b) => (a.t ? a.t.start : 0) - (b.t ? b.t.start : 0));
  }

  // ---------- Build everything once ----------
  const SESS = makeSessions(), LOG = makeLog(SESS), TX = parse(LOG), LINES = engine(TX);
  const plantOf = (tx) => SESS.find((s) => s.tx === tx || s.orphan === tx);
  const LABEL = { nostop: "Lost StopTransaction", reset: "Meter register reset", gap: "Meter gap across 22:00", dup: "Duplicate StartTransaction", window: "Outside access window", blocked: "Blocked card", midnight: "Crosses the 15 Feb price change" };
  const midnight = (s) => s.dp === "D2" && s.start < 14 * D && s.end > 14 * D && s.start + (s.kwh / s.kw) * 60 > 14 * D;
  function truth() { return SESS.filter((s) => s.plant || midnight(s)).map((s) => ({ s, p: s.plant || "midnight" })); } // planted, plus any session that charges across the price change

  // ---------- Rendering ----------
  let sel = null;
  function chart(r) {
    const t = r.t, dp = DEP[t.dp], W = 640, Ht = 220, L = 48, R = 10, T0 = 10, B = 30;
    const pts = [{ t: t.start, v: t.meterStart }, ...t.samples, ...(t.stop ? [t.stop] : [])];
    const cum = [{ t: pts[0].t, e: 0 }]; // energy since start; a register drop counts as a reset to 0
    for (let k = 1; k < pts.length; k++) cum.push({ t: pts[k].t, e: cum[k - 1].e + (pts[k].v < pts[k - 1].v ? pts[k].v : pts[k].v - pts[k - 1].v) / 1000 });
    const a = t.start, b = cum[cum.length - 1].t + 30, mx = Math.max(10, ...cum.map((c) => c.e)) * 1.08;
    const x = (m) => L + ((m - a) / (b - a)) * (W - L - R), y = (e) => T0 + (1 - e / mx) * (Ht - T0 - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Energy delivered in transaction ${t.tx}">`;
    for (let i = 0; i <= 4; i++) { const e = (mx * i) / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(e)}" y2="${y(e)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(e) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${e.toFixed(0)}</text>`; }
    dp.cuts(a, b).filter((c) => c > a && c < b).forEach((c) => (s += `<line x1="${x(c)}" x2="${x(c)}" y1="${T0}" y2="${Ht - B}" stroke="#c08a2c" stroke-dasharray="4 3"/><text x="${x(c) + 3}" y="${T0 + 10}" font-size="10.5" fill="#8a5a00">${esc(short(c).split(" ").pop())} €${dp.price(c).toFixed(2)}</text>`));
    for (let k = 1; k < cum.length; k++) if (cum[k].t - cum[k - 1].t > 30) s += `<rect x="${x(cum[k - 1].t)}" y="${T0}" width="${x(cum[k].t) - x(cum[k - 1].t)}" height="${Ht - T0 - B}" fill="#fbe7e5" opacity=".7"/>`;
    s += `<path d="${cum.map((c, i) => `${i ? "L" : "M"}${x(c.t).toFixed(1)},${y(c.e).toFixed(1)}`).join("")}" fill="none" stroke="#2f5bea" stroke-width="2"/>`;
    cum.forEach((c) => (s += `<circle cx="${x(c.t)}" cy="${y(c.e)}" r="2.2" fill="#2f5bea"/>`));
    s += `<text x="${L}" y="${Ht - 8}" font-size="11" fill="#5d6170">${esc(short(a))}</text><text x="${W - R}" y="${Ht - 8}" font-size="11" text-anchor="end" fill="#5d6170">${esc(short(b - 30))}</text><text x="12" y="${T0 + 8}" font-size="11" fill="#5d6170">kWh</text></svg>`;
    return s;
  }
  function render() {
    const tol = +document.getElementById("dc-tol").value, fleet = document.getElementById("dc-fleet").value, only = document.getElementById("dc-only").checked;
    document.getElementById("dc-tol-v").textContent = eur(tol);
    const R = check(TX, LINES, tol), sessions = R.filter((r) => r.kind === "session");
    const flagged = R.filter((r) => r.status !== "ok");
    const tr = truth(), caught = tr.filter((x) => R.some((r) => r.t && (r.t.tx === x.s.tx || r.t.tx === x.s.orphan) && r.status !== "ok"));
    const clean = R.filter((r) => r.t && r.status !== "ok" && !tr.some((x) => r.t.tx === x.s.tx || r.t.tx === x.s.orphan));
    const inv = LINES.reduce((a, l) => a + l.amount, 0), should = sessions.filter((r) => r.status !== "hold").reduce((a, r) => a + r.exp.amount, 0), held = sessions.filter((r) => r.status === "hold").reduce((a, r) => a + r.exp.amount, 0);
    document.getElementById("dc-stats").innerHTML = `
      <div class="card"><div class="label">Sessions reconciled</div><div class="stat">${sessions.length} <small>${LINES.length} invoice lines, ${LOG.length.toLocaleString("en-GB")} OCPP messages</small></div><div class="note">${flagged.length} flagged: ${R.filter((r) => r.status === "mismatch").length} mismatches, ${R.filter((r) => r.status === "hold").length} held for review.</div></div>
      <div class="card"><div class="label">Planted problems flagged</div><div class="stat">${caught.length}/${tr.length}</div><div class="note">${clean.length} clean session${clean.length === 1 ? "" : "s"} flagged by mistake.</div></div>
      <div class="card"><div class="label">Invoice total vs the rules</div><div class="stat">${eur(inv - should - held)} <small>over the month</small></div><div class="note">Invoiced ${eur(inv)}; ${eur(should)} is due under the rules and ${eur(held)} waits on an access decision.</div></div>`;
    const fl = Object.keys(FLEETS).map((f) => {
      const ls = LINES.filter((l) => l.fleet === f), rs = sessions.filter((r) => CARDS[r.t.card] === f);
      const a = ls.reduce((x, l) => x + l.amount, 0), b = rs.filter((r) => r.status !== "hold").reduce((x, r) => x + r.exp.amount, 0), h = rs.filter((r) => r.status === "hold").reduce((x, r) => x + r.exp.amount, 0);
      const bad = R.filter((r) => r.status !== "ok" && ((r.t && CARDS[r.t.card] === f) || (r.line && r.line.fleet === f))).length;
      return `<tr><td><b>${esc(FLEETS[f])}</b></td><td class="mono">${ls.length}</td><td class="mono">${eur(a)}</td><td class="mono">${eur(b)}</td><td class="mono">${eur(h)}</td><td class="mono" style="color:${Math.abs(a - b - h) > 0.005 ? "var(--bad)" : "inherit"}">${eur(a - b - h)}</td><td>${bad ? `<span class="pill bad">${bad} to fix</span>` : '<span class="pill good">clean</span>'}</td></tr>`;
    }).join("");
    document.getElementById("dc-fleets").innerHTML = `<table><tr><th>Fleet (monthly invoice)</th><th>Lines</th><th>Invoiced</th><th>Due under the rules</th><th>Held for review</th><th>Difference</th><th></th></tr>${fl}</table>`;
    const shown = R.filter((r) => (!only || r.status !== "ok") && (fleet === "all" || (r.t ? CARDS[r.t.card] : r.line.fleet) === fleet));
    if (!sel || !shown.some((r) => r.t && r.t.tx === sel)) sel = (shown.find((r) => r.t && r.status !== "ok") || shown.find((r) => r.t) || {}).t?.tx;
    const pill = (st) => `<span class="pill ${st === "ok" ? "good" : st === "hold" ? "warn" : "bad"}">${st === "ok" ? "match" : st === "hold" ? "hold" : "mismatch"}</span>`;
    document.getElementById("dc-rows").innerHTML = `<table><tr><th>Tx</th><th>Depot</th><th>Card</th><th>Start</th><th>Log kWh</th><th>Invoice kWh</th><th>Due</th><th>Invoiced</th><th>Result</th></tr>${shown.map((r) => {
      const t = r.t, l = r.line;
      return `<tr data-tx="${t ? t.tx : ""}" style="cursor:pointer${t && t.tx === sel ? ";background:var(--accent-soft)" : ""}"><td class="mono">${t ? t.tx : "-"}</td><td>${t ? t.dp : l.depot}</td><td class="mono small">${esc(t ? t.card : l.card)}</td><td class="small">${esc(short(t ? t.start : l.start))}</td><td class="mono">${r.exp ? r.exp.kwh.toFixed(1) : "0.0"}</td><td class="mono">${l ? l.kwh.toFixed(1) : "-"}</td><td class="mono">${r.exp ? eur(r.exp.amount) : "€0.00"}</td><td class="mono">${l ? eur(l.amount) : "-"}</td><td>${pill(r.status)}${r.reasons.map((x) => `<div class="small">${esc(x)}</div>`).join("")}</td></tr>`;
    }).join("")}</table>`;
    document.querySelectorAll("#dc-rows tr[data-tx]").forEach((tr) => (tr.onclick = () => { if (tr.dataset.tx) { sel = +tr.dataset.tx; render(); } }));
    const r = R.find((x) => x.t && x.t.tx === sel);
    if (r) {
      const p = plantOf(r.t.tx);
      document.getElementById("dc-detail").innerHTML = `<div class="label">Transaction ${r.t.tx} · ${esc(DEP[r.t.dp].name)} charger ${esc(r.t.cp)} · ${esc(FLEETS[CARDS[r.t.card]] || "unknown card")}</div>
        ${p && (p.plant || midnight(p)) ? `<div class="small" style="margin-bottom:6px"><span class="pill info">planted</span> ${esc(p.why || "Charging across the 15 Feb 00:00 price-list change")}</div>` : ""}
        ${r.t.samples.length ? chart(r) : '<div class="note">No meter values in this transaction.</div>'}
        ${r.notes.map((n) => `<div class="small"><span class="pill info">log</span> ${esc(n)}</div>`).join("")}
        <details style="margin-top:8px"><summary>Raw messages (${r.t.msgs.length})</summary><pre style="max-height:320px">${esc(r.t.msgs.map((m) => `${iso(m.t)}  ${m.cp}  ${m.action}.req ${JSON.stringify(m.p)}${m.conf ? `\n                  ${m.action}.conf ${JSON.stringify(m.conf)}` : ""}${m.note ? `\n                  (${m.note})` : ""}`).join("\n"))}</pre></details>`;
    } else document.getElementById("dc-detail").innerHTML = '<div class="note">Pick a session in the table.</div>';
    document.getElementById("dc-truth").innerHTML = `<table><tr><th>Planted problem</th><th>Depot</th><th>Tx</th><th>Checker</th></tr>${tr.map((x) => { const rr = R.filter((q) => q.t && (q.t.tx === x.s.tx || q.t.tx === x.s.orphan) && q.status !== "ok"); return `<tr><td>${esc(LABEL[x.p])}</td><td>${x.s.dp}</td><td class="mono">${x.s.orphan ? x.s.orphan + ", " : ""}${x.s.tx}</td><td>${rr.length ? rr.map((q) => pill(q.status) + " " + esc(q.reasons[0] || "")).join("<br>") : '<span class="pill bad">not flagged</span>'}</td></tr>`; }).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("dc-fleet").innerHTML = `<option value="all">All fleets</option>` + Object.entries(FLEETS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
    document.getElementById("dc-rules").innerHTML = `<table><tr><th>Depot</th><th>Chargers</th><th>Who may charge</th><th>Price</th></tr>${DEPOTS.map((d) => `<tr><td><b>${esc(d.name)}</b> <span class="mono small">${d.id}</span></td><td>${d.chargers} × ${d.kw} kW</td><td class="small">${Object.entries(d.access).map(([f, w]) => `${esc(FLEETS[f])}${w ? ` (${esc(w.text)})` : " (any time)"}`).join("<br>")}</td><td class="small">${esc(d.priceText)}</td></tr>`).join("")}</table><div class="note small" style="margin-top:6px">Card 9ABRN03 (Brannik Transport) reported lost and blocked from 10 Feb. Times are depot local time.</div>`;
    ["dc-tol", "dc-fleet", "dc-only"].forEach((id) => (document.getElementById(id).onchange = render));
    render();
  });
})();
