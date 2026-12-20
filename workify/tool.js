/* Order to invoice check test set (demo). One synthetic week at an invented haulage firm with tippers, a hook truck,
   an excavator, a subcontracted haulier (lejåkare) and rented containers: orders, time reports, GPS traces from the
   vehicles, container placements and the invoice lines the order system produced. Traps are planted on purpose:
   finished jobs never invoiced, time reports that disagree with GPS, a container left open on one customer after it
   moved to another, a subcontracted job billed at the firm's own rate, a hazardous waste transport without its waste
   document, a price change applied to a job done before it, and clean jobs that should pass. Every job carries a
   hand-marked invoice line. Check versions compute their flags from the data (GPS window against the time report,
   container placement overlaps, price list by job date, and so on) and are scored on caught errors, false flags and
   money left unbilled. Distance, fuel and CO2 are computed from the GPS traces; the CO2 factor, fuel use per vehicle,
   the waste document rule and the subcontract markup are simplified placeholders. Amounts are kronor excluding VAT.
   All firms, customers, drivers, vehicles (fake plates) and figures are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const $ = (id) => document.getElementById(id);
  const R = rng(5150);
  const kr = (n) => `${(Math.round(n * 100) / 100).toLocaleString("sv-SE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} kr`;
  const hm = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(Math.round(min % 60)).padStart(2, "0")}`;
  const mins = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };

  // ---------- Price list (invented), vehicles (fake plates), places on a local grid in km ----------
  const PRICE = {
    TIPP: { name: "Tippbil, timpris", unit: "h", rates: [["2026-01-01", 890], ["2026-12-14", 940]] },
    GRV: { name: "Grävmaskin 14 t, timpris", unit: "h", rates: [["2026-01-01", 1080]] },
    CHY: { name: "Containerhyra", unit: "dygn", rates: [["2026-01-01", 75]] },
    FAV: { name: "Transport farligt avfall", unit: "st", rates: [["2026-01-01", 1650]] },
    LEJ: { name: "Tippbil, lejåkare", unit: "h", rates: [["2026-01-01", 1078]], note: "lejåkare rate 980 kr/h + 10% contract markup (placeholder)" },
  };
  const rateOn = (art, date) => PRICE[art].rates.filter(([d]) => d <= date).pop()[1];
  const VEH = {
    "ÅÄÖ 901": { kind: "tippbil", lPer100: 38 }, "ÅÄÖ 902": { kind: "tippbil", lPer100: 38 }, "ÅÄÖ 903": { kind: "lastväxlare", lPer100: 42 },
    "ÅÄÖ 904": { kind: "ADR-bil", lPer100: 35 }, "M-9014": { kind: "grävmaskin", lPerH: 11 }, "ÅÖÖ 911": { kind: "lejåkare tippbil", lPer100: null },
  };
  const CO2_PER_L = 2.6; // kg CO2 per litre diesel, simplified placeholder
  const P = { depot: [0, 0], tal: [12.4, 5.1], kva: [-8.2, 14.7], ekb: [21.0, -6.3], tip: [4.0, -9.5], atv: [-3.6, -11.8] };
  const CUST = { tal: "Tallmora Bygg AB", kva: "Kvarnsjö Fastigheter AB", ekb: "Ekbrink Mark AB" };
  const INVOICE_RUN = "2026-12-16 16:00";

  // ---------- GPS trace generator: drive a cycle of places at a set speed, pausing where told, ping every 5 min ----------
  function trace(t0, t1, cycle, speed, pauses, onSite) {
    const pts = [], jit = () => (R() - 0.5) * 0.02;
    const legs = []; for (let i = 0; i < cycle.length; i++) legs.push([cycle[i], cycle[(i + 1) % cycle.length]]);
    const DWELL = 12; // minutes loading or tipping at each stop on the cycle
    const posAt = (driveMin) => {
      if (onSite) return [onSite[0] + jit(), onSite[1] + jit()];
      let m = driveMin;
      for (let k = 0; ; k = (k + 1) % legs.length) {
        const [a, b] = legs[k], L = Math.hypot(b[0] - a[0], b[1] - a[1]), legMin = (L / speed) * 60;
        if (m <= legMin) { const f = m / legMin; return [a[0] + (b[0] - a[0]) * f + jit(), a[1] + (b[1] - a[1]) * f + jit()]; }
        if (m <= legMin + DWELL) return [b[0] + jit(), b[1] + jit()];
        m -= legMin + DWELL;
      }
    };
    const driveTime = (t) => { let p = 0; for (const [a, b] of pauses || []) p += Math.max(0, Math.min(t, b) - a); return t - t0 - p; };
    for (let t = t0; t < t1; t += 5) pts.push([t, ...posAt(driveTime(t))]);
    pts.push([t1, ...posAt(driveTime(t1))]);
    return pts.map(([t, x, y]) => [t, +x.toFixed(3), +y.toFixed(3)]);
  }
  const gpsKm = (pts) => pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[1] - pts[i][1], p[2] - pts[i][2]), 0);
  const gpsSpanMin = (pts) => pts[pts.length - 1][0] - pts[0][0];

  // ---------- The week's jobs ----------
  const L = (art, qty, rate) => ({ art, qty, rate });
  const hourJob = (o) => ({ kind: "hour", status: "klar", ...o });
  const JOBS = [
    hourJob({ id: "J01", title: "Tipper, excavated soil to the tip", cust: "tal", date: "2026-12-07", veh: "ÅÄÖ 901", driver: "F-91", report: ["07:00", "15:30", 30],
      gps: trace(mins("07:03"), mins("15:27"), [P.depot, P.tal, P.tip, P.tal], 38, [[mins("11:30"), mins("12:00")]]),
      sys: [L("TIPP", 8, 890)], gold: { lines: [L("TIPP", 8, 890)], issue: null, rule: "Report and GPS agree within 6 min" } }),
    hourJob({ id: "J02", title: "Tipper job finished, never invoiced", cust: "ekb", date: "2026-12-08", veh: "ÅÄÖ 902", driver: "F-92", report: ["06:45", "13:45", 30],
      gps: trace(mins("06:50"), mins("13:40"), [P.depot, P.ekb, P.tip, P.ekb], 40, [[mins("10:30"), mins("11:00")]]),
      sys: [], gold: { lines: [L("TIPP", 6.5, 890)], issue: "UNBILLED", rule: "Finished job with no invoice line: bill 6.5 h" },
      why: "Nothing on the invoice looks wrong, because the job is not on it." }),
    hourJob({ id: "J03", title: "Time report 2.75 h longer than the GPS window", cust: "tal", date: "2026-12-09", veh: "ÅÄÖ 901", driver: "F-93", report: ["07:00", "17:00", 30],
      gps: trace(mins("07:10"), mins("14:25"), [P.depot, P.tal, P.tip, P.tal], 38, [[mins("11:00"), mins("11:30")]]),
      sys: [L("TIPP", 9.5, 890)], gold: { lines: [L("TIPP", 6.75, 890)], issue: "TIME_GPS", rule: "Bill the GPS window 7.25 h minus the 30 min break: 6.75 h" },
      why: "Billing the report as is invites a dispute the firm would lose." }),
    hourJob({ id: "J04", title: "Time report misses the afternoon", cust: "kva", date: "2026-12-10", veh: "ÅÄÖ 902", driver: "F-92", report: ["07:00", "11:00", 0],
      gps: trace(mins("07:05"), mins("14:35"), [P.depot, P.kva, P.tip, P.kva], 40, [[mins("11:30"), mins("12:00")]]),
      sys: [L("TIPP", 4, 890)], gold: { lines: [L("TIPP", 7, 890)], issue: "TIME_GPS", rule: "GPS window 7.5 h including a 30 min lunch stop the driver did not log: bill 7 h" } }),
    hourJob({ id: "J05", title: "Excavator on site all day", cust: "tal", date: "2026-12-10", veh: "M-9014", driver: "F-95", report: ["07:00", "16:00", 60],
      gps: trace(mins("07:02"), mins("15:55"), [P.tal], 0, [], P.tal),
      sys: [L("GRV", 8, 1080)], gold: { lines: [L("GRV", 8, 1080)], issue: null, rule: "Machine telematics window matches the report within 7 min" } }),
    { id: "J06", kind: "rental", status: "klar", title: "Container C-9042 left open at the first customer", cust: "tal", date: "2026-12-07", container: "C-9042", place: { start: "2026-12-07 08:00", end: null, movedAt: "2026-12-10 12:20" },
      sys: [L("CHY", 10, 75)], gold: { lines: [L("CHY", 4, 75)], issue: "CONTAINER", rule: "Moved to Kvarnsjö on 10 Dec 12:20: 4 started days, not 10" },
      why: "The move was logged as a new placement without closing the old one." },
    { id: "J07", kind: "rental", status: "klar", title: "Container C-9042 at the second customer", cust: "kva", date: "2026-12-10", container: "C-9042", place: { start: "2026-12-10 13:45", end: null },
      sys: [L("CHY", 7, 75)], gold: { lines: [L("CHY", 7, 75)], issue: null, rule: "Out since 10 Dec 13:45: 7 started days to the invoice run" } },
    { id: "J08", kind: "rental", status: "klar", title: "Container C-9055 swapped between customers, first leg", cust: "tal", date: "2026-12-04", container: "C-9055", place: { start: "2026-12-04 09:00", end: "2026-12-09 11:00" },
      sys: [L("CHY", 6, 75)], gold: { lines: [L("CHY", 6, 75)], issue: null, rule: "Closed 9 Dec 11:00: 6 started days" } },
    { id: "J09", kind: "rental", status: "klar", title: "Container C-9055 swapped between customers, second leg", cust: "ekb", date: "2026-12-09", container: "C-9055", place: { start: "2026-12-09 11:40", end: "2026-12-12 10:00" },
      sys: [L("CHY", 3, 75)], gold: { lines: [L("CHY", 3, 75)], issue: null, rule: "Starts 40 min after the first leg ended: no overlap" },
      why: "Same container, two customers, same day, and still correct." },
    hourJob({ id: "J10", title: "Subcontracted tipper billed at the own rate", cust: "ekb", date: "2026-12-11", veh: "ÅÖÖ 911", driver: "Myrstigens Transport (lejåkare)", lej: true, report: ["07:00", "14:30", 30], gps: null,
      sys: [L("TIPP", 7, 890)], gold: { lines: [L("LEJ", 7, 1078)], issue: "SUBCONTRACT", rule: "Lejåkare job: lejåkare article at 1,078 kr/h" } }),
    hourJob({ id: "J11", kind: "transport", title: "Hazardous waste transport without its waste document", cust: "kva", date: "2026-12-11", veh: "ÅÄÖ 904", driver: "F-94", haz: true, doc: null, report: ["09:00", "11:30", 0],
      gps: trace(mins("09:05"), mins("11:20"), [P.depot, P.kva, P.atv], 36, [[mins("09:40"), mins("09:55")]]),
      sys: [L("FAV", 1, 1650)], gold: { lines: [L("FAV", 1, 1650)], hold: true, issue: "HAZ_DOC", rule: "Hold the invoice until the waste document is attached (placeholder rule)" } }),
    hourJob({ id: "J12", kind: "transport", title: "Hazardous waste transport with its document", cust: "tal", date: "2026-12-14", veh: "ÅÄÖ 904", driver: "F-94", haz: true, doc: "WD-90417", report: ["08:00", "10:15", 0],
      gps: trace(mins("08:04"), mins("10:12"), [P.depot, P.tal, P.atv], 36, [[mins("08:35"), mins("08:50")]]),
      sys: [L("FAV", 1, 1650)], gold: { lines: [L("FAV", 1, 1650)], issue: null, rule: "Document WD-90417 attached" } }),
    hourJob({ id: "J13", title: "New price applied to a job done before the change", cust: "kva", date: "2026-12-11", veh: "ÅÄÖ 901", driver: "F-91", report: ["07:00", "15:30", 30],
      gps: trace(mins("07:04"), mins("15:20"), [P.depot, P.kva, P.tip, P.kva], 38, [[mins("11:30"), mins("12:00")]]),
      inv: "2026-12-16", sys: [L("TIPP", 8, 940)], gold: { lines: [L("TIPP", 8, 890)], issue: "PRICE_DATE", rule: "Done 11 Dec, before the 14 Dec price change: 890 kr/h" },
      why: "Its time report was approved late and it was invoiced on 16 Dec, so a check by invoice date sees the right price." }),
    hourJob({ id: "J14", title: "Job after the price change", cust: "tal", date: "2026-12-15", veh: "ÅÄÖ 902", driver: "F-92", report: ["07:00", "13:30", 30],
      gps: trace(mins("07:02"), mins("13:26"), [P.depot, P.tal, P.tip, P.tal], 40, [[mins("10:30"), mins("11:00")]]),
      sys: [L("TIPP", 6, 940)], gold: { lines: [L("TIPP", 6, 940)], issue: null, rule: "New price applies from 14 Dec" } }),
    hourJob({ id: "J15", title: "Report 20 minutes longer than GPS", cust: "ekb", date: "2026-12-16", veh: "ÅÄÖ 901", driver: "F-93", report: ["06:30", "15:00", 30],
      gps: trace(mins("06:40"), mins("14:50"), [P.depot, P.ekb, P.tip, P.ekb], 38, [[mins("11:00"), mins("11:30")]]),
      sys: [L("TIPP", 8, 940)], gold: { lines: [L("TIPP", 8, 940)], issue: null, rule: "20 min of yard checks before and after: within a 30 min tolerance" } }),
    hourJob({ id: "J16", title: "Excavator job booked by phone, never invoiced", cust: "kva", date: "2026-12-15", veh: "M-9014", driver: "F-95", report: ["07:30", "13:00", 30],
      gps: trace(mins("07:31"), mins("12:58"), [P.kva], 0, [], P.kva),
      sys: [], gold: { lines: [L("GRV", 5, 1080)], issue: "UNBILLED", rule: "Finished job with no invoice line: bill 5 h" } }),
  ];
  const amount = (lines) => lines.reduce((a, l) => a + l.qty * l.rate, 0);
  const startedDays = (a, b) => Math.ceil((Date.parse(b.replace(" ", "T") + ":00Z") - Date.parse(a.replace(" ", "T") + ":00Z")) / 864e5);
  const invDate = (j) => j.inv || (j.kind === "rental" ? INVOICE_RUN.slice(0, 10) : j.date);
  const placeEnd = (j, closeOnMove) => j.place.end || (closeOnMove && j.place.movedAt) || INVOICE_RUN;

  // ---------- Checks ----------
  const OPTS = {
    unbilled: { label: "Finished jobs without an invoice line", choices: { off: "not checked", on: "flag" } },
    gps: { label: "Time report against GPS window", choices: { off: "not checked", t30: "flag if off by more than 30 min", t15: "flag if off by more than 15 min" } },
    container: { label: "Container counted twice", choices: { off: "not checked", day: "same container, two customers, same day", overlap: "overlapping placements in time" } },
    lej: { label: "Lejåkare jobs", choices: { off: "not checked", on: "must use the lejåkare article" } },
    haz: { label: "Hazardous waste document", choices: { off: "not checked", on: "hold without a document (placeholder)" } },
    price: { label: "Price list date", choices: { invoice: "price on the invoice date", job: "price on the job date" } },
  };
  const V = {
    v1: { unbilled: "off", gps: "t30", container: "off", lej: "off", haz: "on", price: "invoice" },
    v2: { unbilled: "on", gps: "t30", container: "day", lej: "off", haz: "on", price: "job" },
  };
  const own = { ...V.v2 };
  const ISSUE = { UNBILLED: "finished, not invoiced", TIME_GPS: "time report vs GPS", CONTAINER: "container counted twice", SUBCONTRACT: "lejåkare at own rate", HAZ_DOC: "waste document missing", PRICE_DATE: "price change applied backwards" };

  function check(j, o) {
    const flags = [], why = [];
    if (o.unbilled === "on" && j.status === "klar" && !j.sys.length) { flags.push("UNBILLED"); why.push("finished job has no invoice line"); }
    if (o.gps !== "off" && j.report && j.gps) {
      const win = mins(j.report[1]) - mins(j.report[0]), span = gpsSpanMin(j.gps), d = win - span, tol = o.gps === "t30" ? 30 : 15;
      why.push(`report window ${hm(win)} vs GPS window ${hm(span)}: ${d >= 0 ? "+" : "−"}${Math.abs(d)} min`);
      if (Math.abs(d) > tol) flags.push("TIME_GPS");
    } else if (o.gps !== "off" && j.report && !j.gps) why.push("no GPS for this vehicle: time check skipped");
    if (j.kind === "rental" && o.container !== "off") {
      const others = JOBS.filter((x) => x.kind === "rental" && x.container === j.container && x.id !== j.id && x.cust !== j.cust);
      for (const x of others) {
        const a0 = j.place.start, a1 = placeEnd(j, false), b0 = x.place.start, b1 = placeEnd(x, false);
        const hit = o.container === "day" ? a0.slice(0, 10) <= b1.slice(0, 10) && b0.slice(0, 10) <= a1.slice(0, 10) : a0 < b1 && b0 < a1 && a0 < b0;
        why.push(`${j.container} also at ${CUST[x.cust]} ${b0} to ${x.place.end ? b1 : "now"}: ${hit ? "flag" : "no overlap" + (o.container === "overlap" && a0 < b1 && b0 < a1 ? " on this leg (the other leg started first)" : "")}`);
        if (hit) { flags.push("CONTAINER"); break; }
      }
    }
    if (o.lej === "on" && j.lej && j.sys.some((l) => l.art !== "LEJ")) { flags.push("SUBCONTRACT"); why.push("lejåkare job billed with an own-fleet article"); }
    if (o.haz === "on" && j.haz && !j.doc) { flags.push("HAZ_DOC"); why.push("hazardous waste job with no waste document"); }
    for (const l of j.sys) {
      const ref = o.price === "job" ? j.date : invDate(j), want = rateOn(l.art, ref);
      if (l.rate !== want) { flags.push("PRICE_DATE"); why.push(`${l.art} at ${l.rate} kr, price list on ${ref} says ${want} kr`); }
      else if (PRICE[l.art].rates.length > 1) why.push(`${l.art} at ${l.rate} kr matches the price list on ${ref}`);
    }
    return { flags: [...new Set(flags)], why };
  }
  const runAll = (o) => Object.fromEntries(JOBS.map((j) => [j.id, check(j, o)]));

  // ---------- Scoring ----------
  function score(outs) {
    const rows = JOBS.map((j) => {
      const f = (outs[j.id] && Array.isArray(outs[j.id].flags) ? outs[j.id].flags : Array.isArray(outs[j.id]) ? outs[j.id] : []).map(String);
      const issue = j.gold.issue, caught = !!issue && f.includes(issue), falseFlag = !issue && f.length > 0, gold = amount(j.gold.lines);
      const billed = caught ? gold : amount(j.sys);
      return { j, f, issue, caught, missed: !!issue && !caught, falseFlag, gold, billed, unbilled: Math.max(0, gold - billed), over: Math.max(0, billed - gold) };
    });
    const sum = (k, xs) => (xs || rows).reduce((a, r) => a + r[k], 0);
    return { rows, planted: rows.filter((r) => r.issue).length, caught: rows.filter((r) => r.caught).length, missed: rows.filter((r) => r.missed), ff: rows.filter((r) => r.falseFlag), unbilled: sum("unbilled"), over: sum("over"), delayed: sum("gold", rows.filter((r) => r.falseFlag)), holdMissed: rows.filter((r) => r.j.gold.hold && !r.caught).length };
  }

  // ---------- Environmental data from GPS (placeholder factors) ----------
  function env(j) {
    if (!j.gps) return null;
    const v = VEH[j.veh], km = gpsKm(j.gps), h = gpsSpanMin(j.gps) / 60;
    const litres = v.lPerH ? h * v.lPerH : (km * v.lPer100) / 100;
    return { km, litres, co2: litres * CO2_PER_L, basis: v.lPerH ? `${v.lPerH} l per engine hour` : `${v.lPer100} l/100 km` };
  }

  // ---------- Rendering ----------
  let current = "v2", pasted = null, sel = "J03";
  const outsFor = () => (current === "api" ? pasted || {} : runAll(current === "own" ? own : V[current]));
  const lineTxt = (ls) => ls.length ? ls.map((l) => `${l.art} ${l.qty} ${PRICE[l.art].unit} × ${l.rate} = ${kr(l.qty * l.rate)}`).join("; ") : "(no invoice line)";
  function traceSvg(j) {
    const W = 360, H = 260, pts = j.gps, xs = pts.map((p) => p[1]).concat(Object.values(P).map((p) => p[0])), ys = pts.map((p) => p[2]).concat(Object.values(P).map((p) => p[1]));
    const x0 = Math.min(...xs) - 2, x1 = Math.max(...xs) + 2, y0 = Math.min(...ys) - 2, y1 = Math.max(...ys) + 2, k = Math.min((W - 20) / (x1 - x0), (H - 20) / (y1 - y0));
    const X = (x) => 10 + (x - x0) * k, Y = (y) => H - 10 - (y - y0) * k;
    const names = { depot: "depot", tal: "Tallmora site", kva: "Kvarnsjö site", ekb: "Ekbrink site", tip: "tip", atv: "waste facility" };
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;background:#fbfaf7;border:1px solid var(--line);border-radius:10px">${Object.entries(P).map(([n, p]) => `<rect x="${(X(p[0]) - 4).toFixed(1)}" y="${(Y(p[1]) - 4).toFixed(1)}" width="8" height="8" fill="var(--muted)"/><text x="${(X(p[0]) + 7).toFixed(1)}" y="${(Y(p[1]) + 4).toFixed(1)}" font-size="10" fill="var(--muted)">${names[n]}</text>`).join("")}<polyline points="${pts.map((p) => `${X(p[1]).toFixed(1)},${Y(p[2]).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--accent)" stroke-width="1.4" stroke-opacity=".8"/>${pts.map((p) => `<circle cx="${X(p[1]).toFixed(1)}" cy="${Y(p[2]).toFixed(1)}" r="1.6" fill="var(--accent)"/>`).join("")}</svg>`;
  }
  function windowBar(j) {
    const r0 = mins(j.report[0]), r1 = mins(j.report[1]), g0 = j.gps ? j.gps[0][0] : null, g1 = j.gps ? j.gps[j.gps.length - 1][0] : null;
    const a = Math.min(r0, g0 ?? r0) - 30, b = Math.max(r1, g1 ?? r1) + 30, x = (m) => (((m - a) / (b - a)) * 100).toFixed(2);
    const bar = (m0, m1, col, label) => `<div style="position:relative;height:22px;margin:4px 0"><div style="position:absolute;left:${x(m0)}%;width:${(x(m1) - x(m0)).toFixed(2)}%;top:0;bottom:0;background:${col};border-radius:5px"></div><span class="small" style="position:absolute;left:4px;top:2px">${label}</span></div>`;
    return bar(r0, r1, "var(--warn-soft)", `time report ${j.report[0]} to ${j.report[1]}, break ${j.report[2]} min`) + (j.gps ? bar(g0, g1, "var(--accent-soft)", `GPS ${hm(g0)} to ${hm(g1)}`) : '<div class="note small">No GPS for this vehicle.</div>');
  }
  function render() {
    $("wfy-tabs").innerHTML = [["v1", "Checks v1 (synthetic)"], ["v2", "Checks v2 (synthetic)"], ["own", "Your checks"], ["api", "Paste flags"]].map(([k, n]) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${n}</button>`).join("");
    $("wfy-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.k; render(); }));
    if (current === "api" && !pasted) pasted = Object.fromEntries(Object.entries(runAll(V.v2)).map(([k, v]) => [k, v.flags]));
    if (current === "api") {
      $("wfy-opts").innerHTML = `<div class="label">Flags from your own check script, keyed by job id (prefilled with v2)</div><textarea id="wfy-ta" spellcheck="false">${esc(JSON.stringify(pasted, null, 1))}</textarea><div class="row" style="margin-top:8px"><button class="btn small" id="wfy-go">Score these flags</button><span class="note" id="wfy-msg">Codes: ${Object.keys(ISSUE).map((k) => `<span class="mono">${k}</span>`).join(", ")}. An empty list means the job goes to invoicing as the system wrote it.</span></div>`;
      $("wfy-go").onclick = () => { try { const x = JSON.parse($("wfy-ta").value); if (!x || typeof x !== "object" || Array.isArray(x)) throw new Error("expected an object keyed by job id"); pasted = x; render(); } catch (e) { $("wfy-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    } else {
      const o = current === "own" ? own : V[current];
      $("wfy-opts").innerHTML = `<div class="label">${current === "own" ? "Set each check, the score updates at once" : "Checks in this version"}</div><div class="grid3">${Object.entries(OPTS).map(([k, d]) => `<label class="small">${esc(d.label)}<select data-o="${k}" ${current === "own" ? "" : "disabled"}>${Object.entries(d.choices).map(([v, t]) => `<option value="${v}" ${o[k] === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("")}</div>`;
      $("wfy-opts").querySelectorAll("select").forEach((s) => (s.onchange = () => { own[s.dataset.o] = s.value; render(); }));
    }
    const outs = outsFor(), S = score(outs);
    $("wfy-stats").innerHTML = `
      <div class="card"><div class="label">Caught errors</div><div class="stat">${S.caught}/${S.planted}</div><div class="note">${S.missed.length ? "missed: " + S.missed.map((r) => r.j.id).join(", ") : "every planted error flagged"}${S.holdMissed ? " · a hazardous waste job invoiced without its document" : ""}</div></div>
      <div class="card"><div class="label">False flags</div><div class="stat" style="color:${S.ff.length ? "var(--bad)" : "var(--good)"}">${S.ff.length}</div><div class="note">${S.ff.length ? `${kr(S.delayed)} of correct invoicing held back (${S.ff.map((r) => r.j.id).join(", ")})` : "no clean job held back"}</div></div>
      <div class="card"><div class="label">Money left unbilled</div><div class="stat" style="color:${S.unbilled ? "var(--bad)" : "var(--good)"}">${kr(S.unbilled)}</div><div class="note">after the flagged jobs are corrected</div></div>
      <div class="card"><div class="label">Overbilled</div><div class="stat" style="color:${S.over ? "var(--bad)" : "var(--good)"}">${kr(S.over)}</div><div class="note">invoiced above the hand-marked lines: dispute risk</div></div>`;
    const pill = (r) => r.caught ? '<span class="pill good">caught</span>' : r.missed ? '<span class="pill bad">missed</span>' : r.falseFlag ? '<span class="pill warn">false flag</span>' : '<span class="pill good">clean, passed</span>';
    $("wfy-table").innerHTML = `<tr><th>Job</th><th>What happened</th><th>Order system line</th><th>Hand-marked line</th><th>Flags</th><th></th></tr>` + S.rows.map((r) => `<tr data-id="${r.j.id}" style="cursor:pointer;${r.j.id === sel ? "background:var(--accent-soft)" : ""}"><td class="mono">${r.j.id}<div class="note">${r.j.date.slice(5)}</div></td><td>${esc(r.j.title)}<div class="note small">${esc(CUST[r.j.cust])}${r.j.veh ? " · " + esc(r.j.veh) : ""}</div></td><td class="mono small">${esc(lineTxt(r.j.sys))}</td><td class="mono small">${esc(lineTxt(r.j.gold.lines))}${r.j.gold.hold ? ' <span class="pill warn">hold</span>' : ""}</td><td class="mono small">${r.f.map(esc).join(", ") || "none"}</td><td>${pill(r)}</td></tr>`).join("");
    $("wfy-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; render(); }));
    const r = S.rows.find((x) => x.j.id === sel), j = r.j, e = env(j), o = outs[j.id];
    $("wfy-detail").innerHTML = `<div class="label">${j.id} · ${esc(j.title)} · ${esc(CUST[j.cust])} · ${j.date}</div>
      <div class="small">${j.veh ? `Vehicle ${esc(j.veh)} (${esc(VEH[j.veh].kind)}, fake plate) · driver ${esc(j.driver)}` : ""}${j.container ? `Container ${esc(j.container)} · placed ${j.place.start} · ${j.place.end ? "collected " + j.place.end : "still open at the invoice run " + INVOICE_RUN}${j.place.movedAt ? ` · moved to the next customer ${j.place.movedAt}` : ""} · ${j.place.movedAt ? `${startedDays(j.place.start, placeEnd(j, true))} started days up to the move; the system counts ${startedDays(j.place.start, placeEnd(j, false))}` : `${startedDays(j.place.start, placeEnd(j, false))} started days`}` : ""}${j.haz ? ` · waste document: ${j.doc ? esc(j.doc) : "<b>none</b>"}` : ""}</div>
      ${j.report ? `<div style="margin-top:8px">${windowBar(j)}</div>` : ""}
      <div class="small" style="margin-top:8px"><b>Order system line:</b> ${esc(lineTxt(j.sys))}${j.sys.length ? ` · invoiced ${invDate(j)}` : ""}</div>
      <div class="small"><b>Hand-marked line:</b> ${esc(lineTxt(j.gold.lines))}${j.gold.hold ? " (hold until the document arrives)" : ""} · ${esc(j.gold.rule)}${j.gold.issue ? ` · planted error: ${esc(ISSUE[j.gold.issue])}` : " · clean job"}</div>
      ${j.why ? `<div class="note small">Why this job is in the set: ${esc(j.why)}</div>` : ""}
      <div class="small" style="margin-top:8px"><b>This version:</b> ${pill(r)} flags ${r.f.map(esc).join(", ") || "none"} · billed ${kr(r.billed)} against ${kr(r.gold)}</div>
      ${o && o.why ? `<ol class="small mono" style="margin:6px 0 0 18px;padding:0">${o.why.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>` : ""}
      ${j.gps ? `<div class="grid2" style="margin-top:12px"><div>${traceSvg(j)}<div class="note small">${j.gps.length} GPS pings, every 5 min, local grid in km.</div></div><div class="card"><div class="label">Environmental data from this trace</div><div class="small">Distance ${e.km.toFixed(1)} km · fuel ${e.litres.toFixed(1)} l (${esc(e.basis)}, placeholder) · CO2 ${e.co2.toFixed(0)} kg (${CO2_PER_L} kg per litre, placeholder)</div></div></div>` : ""}`;
    const byVeh = {}; JOBS.forEach((x) => { const v = env(x); if (!v) return; const b = (byVeh[x.veh] = byVeh[x.veh] || { km: 0, litres: 0, co2: 0, jobs: 0 }); b.km += v.km; b.litres += v.litres; b.co2 += v.co2; b.jobs++; });
    const tot = Object.values(byVeh).reduce((a, b) => ({ km: a.km + b.km, litres: a.litres + b.litres, co2: a.co2 + b.co2, jobs: a.jobs + b.jobs }), { km: 0, litres: 0, co2: 0, jobs: 0 });
    $("wfy-env").innerHTML = `<tr><th>Vehicle</th><th>Jobs with GPS</th><th>km</th><th>Fuel, l</th><th>CO2, kg</th></tr>${Object.entries(byVeh).map(([v, b]) => `<tr><td class="mono">${esc(v)} <span class="note">${esc(VEH[v].kind)}</span></td><td>${b.jobs}</td><td class="mono">${b.km.toFixed(1)}</td><td class="mono">${b.litres.toFixed(1)}</td><td class="mono">${b.co2.toFixed(0)}</td></tr>`).join("")}<tr><th>Week</th><th>${tot.jobs}</th><th class="mono">${tot.km.toFixed(1)}</th><th class="mono">${tot.litres.toFixed(1)}</th><th class="mono">${tot.co2.toFixed(0)}</th></tr>`;
  }
  window.addEventListener("DOMContentLoaded", render);
})();
