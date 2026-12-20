/* Building energy data test set (demo). A synthetic portfolio of twelve municipal and rental buildings over twelve
   months (February 2025 to January 2026), held the way an energy team receives it: two area registers, monthly
   electricity and district heating meter readings, hourly electricity exports in local time, a shared district
   heating bill with a sub-meter, a meter change log, a change-of-use row and daily outdoor temperatures. Traps are
   planted on purpose: a meter replaced mid-year that restarts from zero, a genuine register rollover, a district
   heating bill that covers two buildings, a building with only three winter months of data and a very cold January,
   an hourly series with a daylight saving gap, a floor area from the wrong register, a change of use from offices
   to housing, and normal buildings. Every building carries a hand mark (true consumption, real saving opportunities
   and the source rows that prove them), computed from the true values behind the meters. Analysis versions run on
   the recorded rows and are scored on savings found, false savings, figures right and figures traced to the right
   rows. Degree days follow the shape of the Finnish S17 heating degree day; benchmarks, prices, emission factors,
   hot water shares and thresholds are simplified placeholders. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const $ = (id) => document.getElementById(id);
  const fmt = (x, d) => (x == null || isNaN(x) ? "n/a" : Number(x).toLocaleString("en-GB", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }));

  // ---------- Placeholders (invented, not official Finnish values) ----------
  const PRICE = { e: 0.11, h: 0.085 };          // EUR per kWh, electricity and district heat
  const EF = { e: 0.06, h: 0.14 };              // kg CO2e per kWh, placeholder emission factors
  const BENCH = {                                // kWh per m2 per year (weather-normalised heat incl. hot water), hot water share
    office: { e: 80, h: 115, hw: 8 }, school: { e: 45, h: 130, hw: 10 }, daycare: { e: 55, h: 150, hw: 15 }, housing: { e: 30, h: 170, hw: 35 },
    sports: { e: 70, h: 160, hw: 30 }, library: { e: 65, h: 110, hw: 6 }, health: { e: 90, h: 130, hw: 12 },
  };
  const THR = 1.2, NIGHT_THR = 1.25, SUMMER_X = 2, BAND = [2.6, 4.2], TOL_SAV = 0.35, TOL_E = 0.005, TOL_S = 0.03, ACT_NOW = 2000;
  const REG = 1e6;                               // 6-digit kWh register on the electricity meters

  // ---------- Calendar: 365 local days from 1 Feb 2025 ----------
  const DAY = 864e5, HOUR = 36e5, T0 = Date.UTC(2025, 1, 1), ND = 365;
  const DAYS = [...Array(ND)].map((_, i) => { const d = new Date(T0 + i * DAY); const y = d.getUTCFullYear(); return { i, y, mo: d.getUTCMonth() + 1, dom: d.getUTCDate(), wd: d.getUTCDay(), doy: Math.round((T0 + i * DAY - Date.UTC(y, 0, 1)) / DAY) + 1, iso: d.toISOString().slice(0, 10) }; });
  const MONTHS = []; DAYS.forEach((d) => { const L = MONTHS[MONTHS.length - 1]; if (!L || L.mo !== d.mo) MONTHS.push({ y: d.y, mo: d.mo, i0: d.i, n: 1, label: new Date(T0 + d.i * DAY).toLocaleString("en-GB", { month: "short", timeZone: "UTC" }) + " " + String(d.y).slice(2) }); else L.n++; });
  const readDate = (k) => (k < 12 ? DAYS[MONTHS[k].i0].iso : "2026-02-01");
  const SUMMER = [4, 5, 6];                      // Jun, Jul, Aug
  const dayIdx = (iso) => DAYS.findIndex((d) => d.iso === iso);

  // ---------- Weather: invented station, normal curve plus AR(1) noise, a very cold January 2026 ----------
  const RW = rng(4471), gauss = (R) => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(2 * Math.PI * R());
  const TN = DAYS.map((d) => 4 - 12.5 * Math.cos((2 * Math.PI * (d.doy - 20)) / 365));
  let ar = 0; const TA = DAYS.map((d, i) => { ar = 0.8 * ar + 1.8 * gauss(RW); return TN[i] + ar + (d.y === 2026 && d.mo === 1 ? -8.5 : 0); });
  // S17 shape: 17 - Tmean on days below the heating limit, 12 C in January to June, 10 C in July to December (simplified).
  const dd = (T, mo) => (T < (mo <= 6 ? 12 : 10) ? 17 - T : 0);
  const SA = MONTHS.map((m) => DAYS.slice(m.i0, m.i0 + m.n).reduce((s, d) => s + dd(TA[d.i], d.mo), 0));
  const SN = MONTHS.map((m) => DAYS.slice(m.i0, m.i0 + m.n).reduce((s, d) => s + dd(TN[d.i], d.mo), 0));
  const SN_YEAR = SN.reduce((a, b) => a + b, 0), SA_YEAR = SA.reduce((a, b) => a + b, 0);
  const TMEAN = MONTHS.map((m) => DAYS.slice(m.i0, m.i0 + m.n).reduce((s, d) => s + TA[d.i], 0) / m.n);

  // ---------- The portfolio (all invented) ----------
  const P = [
    { id: "B901", name: "Town hall annex", use: "office", A: 2900, regB: { area: 2900, vol: 10150 }, regP: { area: 2100, note: "area before the 2019 extension" }, re: 0.95, rh: 0.93, ek: "monthly", hk: "meter", tag: "normal building (area registers disagree)", gold: "No saving. The property register still holds the area from before the extension (2 100 m²); the building register (2 900 m²) fits the heated volume at 3.5 m per storey. An analysis that trusts the property register makes this office look 38 % worse than it is." },
    { id: "B902", name: "Lakeside school", use: "school", A: 4800, regB: { area: 4800, vol: 17300 }, regP: { area: 4800 }, re: 0.9, rh: 0.95, ek: "monthly", hk: "meter", leak: 220, tag: "real saving: heat in summer", gold: "Real saving. District heat stays on through June to August at about 220 kWh a day above the hot water need (a heating circuit not shut for summer). Fixable now, no budget needed." },
    { id: "B903", name: "Birchwood daycare", use: "daycare", A: 1400, regB: { area: 1400, vol: 4760 }, regP: { area: 1400 }, re: 1, rh: 0.97, ek: "hourly", hk: "meter", nightFault: "2026-01-05", tag: "real saving: night load", gold: "Real saving. From the night of 5 January 2026 the ventilation runs through the night (about 9 kW extra) and is still running at the end of the data. Night consumption has been elevated for almost four weeks." },
    { id: "B904", name: "Harbour Row A", use: "housing", A: 2600, regB: { area: 2600, vol: 8320 }, regP: { area: 2600 }, re: 0.95, rh: 0.95, ek: "monthly", hk: "billA", tag: "shared district heating bill", gold: "No saving. The district heating bill for connection DH-904 covers Harbour Row A and B. Harbour Row B has its own sub-meter, so A's heat is the bill minus the sub-meter. Charging the whole bill to A invents a saving." },
    { id: "B905", name: "Harbour Row B", use: "housing", A: 1900, regB: { area: 1900, vol: 6080 }, regP: { area: 1900 }, re: 1, rh: 1.35, ek: "monthly", hk: "subB", tag: "shared bill hides a real saving", gold: "Real saving. Heat use is about 35 % above the housing benchmark after weather correction (heating curve set too high). It only shows when the sub-meter is read; an analysis that charges the shared bill to Harbour Row A sees no heat here at all." },
    { id: "B906", name: "Riverside sports hall", use: "sports", A: 3300, regB: { area: 3300, vol: 12000 }, regP: { area: 3300 }, re: 1, rh: 0.9, ek: "monthly", hk: "meter", meterChange: "2025-05-14", eStart: 584210, tag: "meter replaced, restarts from zero", gold: "No saving. The electricity meter was replaced on 14 May 2025 and the new meter starts at zero (row MC-906). Reading the drop as a register rollover adds about 347 000 kWh that never flowed." },
    { id: "B907", name: "Northgate library", use: "library", A: 1800, regB: { area: 1800, vol: 6300 }, regP: { area: 1800 }, re: 1, rh: 1, ek: "monthly", hk: "meter", eStart: 991200, tag: "genuine register rollover", gold: "No saving. The 6-digit electricity register passes 999 999 in February 2025 and continues from zero. This is a real rollover with no meter change, so adding 1 000 000 is right here; dropping the month loses consumption." },
    { id: "B908", name: "Eastfield health centre", use: "health", A: 2400, regB: { area: 2400, vol: 8400 }, regP: { area: 2400 }, re: 0.95, rh: 1, ek: "monthly", hk: "meter", from: 9, tag: "three winter months, cold January", gold: "No saving. The building joined the portfolio on 1 November 2025, so only November to January is on record, and January 2026 was very cold. Scaling three winter months up to a year blames the weather on the building." },
    { id: "B909", name: "Mill Court", use: "housing", A: 3720, regB: { area: 1240, vol: 11900 }, regP: { area: 3720 }, re: 0.95, rh: 0.96, ek: "monthly", hk: "meter", tag: "floor area from the wrong register", gold: "No saving. The building register extract holds one stairwell (1 240 m²), which would mean 9.6 m per storey for the recorded volume. The property register (3 720 m², 3.2 m per storey) is right. With the wrong area every per-m² figure triples." },
    { id: "B910", name: "Old tax office", use: "office", A: 2200, regB: { area: 2200, vol: 7260 }, regP: { area: 2200 }, re: 0.95, rh: 0.96, ek: "monthly", hk: "meter", change: { k: 6, to: "housing", re: 1, rh: 1.09 }, tag: "change of use, offices to housing", gold: "No saving. From 1 August 2025 the building is student housing (row USE-910). Hot water and evening use rise as expected for housing; against an office benchmark that looks like waste." },
    { id: "B911", name: "Hillcrest school", use: "school", A: 5200, regB: { area: 5200, vol: 18700 }, regP: { area: 5200 }, re: 1, rh: 0.94, ek: "hourly", hk: "meter", tag: "daylight saving gap in hourly data", gold: "No saving. The hourly export is in local time: 03:00 is missing on 30 March 2025 and appears twice on 26 October. Counting rows instead of reading timestamps shifts every hour by one from April to October, and the 06:00 start of ventilation lands in the night window." },
    { id: "B912", name: "Meadow daycare", use: "daycare", A: 1150, regB: { area: 1150, vol: 3800 }, regP: { area: 1150 }, re: 0.92, rh: 0.98, ek: "monthly", hk: "meter", tag: "normal building", gold: "No saving. Clean data, consumption close to the benchmark." },
  ];

  // ---------- True values and the rows an energy team would receive ----------
  const useAt = (b, m) => (b.change && m >= b.change.k ? b.change.to : b.use);
  const rE = (b, m) => (b.change && m >= b.change.k ? b.change.re : b.re), rH = (b, m) => (b.change && m >= b.change.k ? b.change.rh : b.rh);
  const monthOfDay = DAYS.map((d) => MONTHS.findIndex((m) => d.i >= m.i0 && d.i < m.i0 + m.n));
  const DST0 = Date.UTC(2025, 2, 30, 1), DST1 = Date.UTC(2025, 9, 26, 1);
  const pad = (n) => String(n).padStart(2, "0");
  function hourlyLoad(b, L, R) {
    const d = new Date(L), di = Math.floor((L - T0) / DAY), h = d.getUTCHours(), wd = d.getUTCDay(), iso = d.toISOString().slice(0, 10), week = wd >= 1 && wd <= 5;
    let kw;
    if (b.id === "B911") {
      const hol = (iso >= "2025-06-02" && iso <= "2025-08-12") || (iso >= "2025-10-13" && iso <= "2025-10-17") || iso >= "2025-12-20" && iso <= "2026-01-06";
      kw = 11 + (week && !hol ? (h >= 6 && h <= 16 ? 62 : h >= 17 && h <= 20 ? 9 : 0) : week && hol && h >= 7 && h <= 14 ? 5 : 0);
    } else {
      const closed = ["2025-12-24", "2025-12-25", "2025-12-26", "2026-01-01", "2026-01-06"].includes(iso), open = week && !closed && h >= 7 && h <= 17;
      kw = 4.5 + (open ? 14 : 0);
      const fault = L >= Date.UTC(2026, 0, 5, 23);
      if (fault && !open) kw += 9;
    }
    return { kwh: kw * (1 + 0.04 * gauss(R)), di };
  }
  function build(b, seed) {
    const R = rng(seed), A = b.A;
    const eDay = new Array(ND).fill(0); let rows = null;
    if (b.ek === "hourly") {
      rows = [];
      for (let r = 0; r < ND * 24; r++) {
        const u = T0 - 2 * HOUR + r * HOUR, L = u + (u >= DST0 && u < DST1 ? 3 : 2) * HOUR, d = new Date(L);
        const x = hourlyLoad(b, L, R); eDay[x.di] += x.kwh;
        rows.push({ t: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:00`, kwh: Math.round(x.kwh * 100) / 100 });
      }
      eDay.fill(0); // the true values are the recorded (rounded) ones
      rows.forEach((x, r) => { const u = T0 - 2 * HOUR + r * HOUR, L = u + (u >= DST0 && u < DST1 ? 3 : 2) * HOUR; eDay[Math.floor((L - T0) / DAY)] += x.kwh; });
    } else {
      DAYS.forEach((d, i) => { const m = monthOfDay[i], u = useAt(b, m); eDay[i] = (rE(b, m) * BENCH[u].e * A / 365) * (1 + 0.2 * Math.cos((2 * Math.PI * (d.doy - 15)) / 365)) * (1 + 0.03 * gauss(R)); });
    }
    const hMon = MONTHS.map((mm, m) => {
      const u = useAt(b, m), hw = BENCH[u].hw * A * mm.n / 365, k = ((rH(b, m) * BENCH[u].h - BENCH[u].hw) * A) / SN_YEAR;
      let h = (hw + k * SA[m]) * (1 + 0.02 * gauss(R));
      if (b.leak && SUMMER.includes(m)) h += b.leak * mm.n;
      return h;
    });
    const eMon = MONTHS.map((mm) => eDay.slice(mm.i0, mm.i0 + mm.n).reduce((s, x) => s + x, 0));
    const from = b.from || 0, T = { eDay, eMon, hMon, rows };
    // electricity register readings at 00:00 on the 1st of each month
    if (b.ek === "monthly") {
      let cum = b.eStart != null ? b.eStart : Math.floor(100000 + R() * 600000); const er = new Array(13).fill(null);
      const mc = b.meterChange ? dayIdx(b.meterChange) : -1;
      for (let k = 0; k <= 12; k++) {
        if (k >= from) er[k] = Math.round(cum) % REG;
        if (k < 12) { const mm = MONTHS[k]; for (let i = mm.i0; i < mm.i0 + mm.n; i++) { if (i === mc) { T.mc = { date: b.meterChange, oldSerial: "9-4471-" + b.id.slice(1), oldFinal: Math.round(cum) % REG, newSerial: "9-8812-" + b.id.slice(1), newStart: 0 }; cum = 0; } cum += eDay[i]; } }
      }
      T.er = er;
    }
    // district heating readings in MWh, 3 decimals
    let dc = 1000 + Math.floor(R() * 15000); const dr = new Array(13).fill(null);
    for (let k = 0; k <= 12; k++) { if (k >= from) dr[k] = Math.round(dc * 1000) / 1000; if (k < 12) dc += hMon[k] / 1000; }
    T.dr = dr;
    return T;
  }
  const TRUE = {}; P.forEach((b, j) => (TRUE[b.id] = build(b, 9100 + j * 17)));
  // Shared connection DH-904: monthly bill = A + B; sub-meter on B.
  const BILL = MONTHS.map((_, k) => Math.round((TRUE.B904.dr[k + 1] - TRUE.B904.dr[k] + TRUE.B905.dr[k + 1] - TRUE.B905.dr[k]) * 1000) / 1000);
  const SUB = TRUE.B905.dr;

  // ---------- The analysis pipeline (what each version runs on the recorded rows) ----------
  const V = {
    v1: { roll: "rollover", norm: "none", area: "bldg", shared: "bill", use: "single", hour: "row" },
    v2: { roll: "log", norm: "dd", area: "prop", shared: "bill", use: "split", hour: "stamp" },
  };
  const OPTS = [
    { k: "roll", label: "When an electricity reading goes down", sel: [["drop", "skip that month"], ["rollover", "assume the register rolled over (+1 000 000)"], ["log", "check the meter change log first, else rollover"]] },
    { k: "shared", label: "Shared district heating bill DH-904", sel: [["bill", "charge the whole bill to the billed building"], ["sub", "subtract the sub-meter of the other building"]] },
    { k: "norm", label: "Heat for the year", sel: [["none", "as measured, scaled up when the record is short"], ["dd", "weather-normalised with degree days"]] },
    { k: "area", label: "Floor area", sel: [["bldg", "building register extract"], ["prop", "property register"], ["check", "cross-check both against the heated volume"]] },
    { k: "use", label: "Use type and benchmark", sel: [["single", "one use type for the whole year"], ["split", "split at a change-of-use row"]] },
    { k: "hour", label: "Hour of day in hourly exports", sel: [["row", "count rows from the first timestamp"], ["stamp", "read each row's local timestamp"]] },
  ];
  function nightAnalysis(rows, mode) {
    const nights = {};
    rows.forEach((x, r) => {
      let L; if (mode === "row") L = T0 + r * HOUR; else { const m = x.t.match(/^(\d{4})-(\d\d)-(\d\d) (\d\d)/); L = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4]); }
      const h = new Date(L).getUTCHours(), di = Math.floor((L - T0) / DAY);
      if (h !== 23 && h > 5) return; const D = h === 23 ? di : di - 1; if (D < 0) return;
      (nights[D] = nights[D] || { s: 0, n: 0 }).s += x.kwh; nights[D].n++;
    });
    const weeks = {};
    Object.keys(nights).forEach((k) => { const D = +k, N = nights[D]; if (N.n < 6) return; const mon = D - ((DAYS[D].wd + 6) % 7); (weeks[mon] = weeks[mon] || []).push({ D, mean: N.s / N.n, n: N.n, s: N.s }); });
    const W = Object.keys(weeks).map(Number).sort((a, b) => a - b).filter((w) => weeks[w].length >= 4).map((w) => ({ w, id: "wk " + (w >= 0 ? DAYS[w].iso : new Date(T0 + w * DAY).toISOString().slice(0, 10)), nights: weeks[w], mean: weeks[w].reduce((s, x) => s + x.mean, 0) / weeks[w].length }));
    const sorted = W.map((x) => x.mean).sort((a, b) => a - b), base = (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
    W.forEach((x) => (x.flag = x.mean > NIGHT_THR * base));
    const runs = []; let cur = null;
    W.forEach((x, i) => { if (x.flag && cur && W[i - 1].flag && x.w - W[i - 1].w === 7) cur.push(x); else if (x.flag) runs.push((cur = [x])); else cur = null; });
    let kwh = 0; const src = [];
    runs.filter((r) => r.length >= 2).forEach((r) => {
      const ex = r.reduce((s, x) => s + x.nights.reduce((t, n) => t + n.s - base * n.n, 0), 0), nn = r.reduce((s, x) => s + x.nights.length, 0);
      const ongoing = r[r.length - 1] === W[W.length - 1];
      kwh += ongoing ? (ex / nn) * 365 : ex; r.forEach((x) => src.push(x.id));
    });
    return { W, base, kwh, src };
  }
  function analyse(b, o) {
    const T = TRUE[b.id], from = b.from || 0, ks = [...Array(12 - from)].map((_, j) => from + j), days = ks.reduce((s, k) => s + MONTHS[k].n, 0), notes = [];
    // electricity
    let eMeas = 0; const eSrc = [];
    if (b.ek === "hourly") { eMeas = T.rows.reduce((s, x) => s + x.kwh, 0); eSrc.push("H" + b.id.slice(1) + ":rows"); }
    else {
      eSrc.push("E" + b.id.slice(1) + ":readings");
      ks.forEach((k) => {
        let d = T.er[k + 1] - T.er[k];
        const mc = T.mc && dayIdx(T.mc.date) >= MONTHS[k].i0 && dayIdx(T.mc.date) < MONTHS[k].i0 + MONTHS[k].n ? T.mc : null;
        if (o.roll === "log" && mc) { d = mc.oldFinal - T.er[k] + T.er[k + 1] - mc.newStart; eSrc.push("MC-" + b.id.slice(1)); notes.push(`meter change on ${mc.date} taken from the log`); }
        else if (d < 0 && o.roll === "drop") { notes.push(`${MONTHS[k].label}: reading went down, month skipped`); d = 0; }
        else if (d < 0) { d += REG; notes.push(`${MONTHS[k].label}: reading went down, treated as a rollover (+1 000 000 kWh)`); }
        eMeas += d;
      });
    }
    const eAnnual = eMeas * 365 / days;
    // heat (kWh per month)
    let hMon = null; const hSrc = [], bill = "BILL-DH904", sub = "SUB-905";
    if (b.hk === "meter") { hMon = MONTHS.map((_, k) => (k >= from ? (T.dr[k + 1] - T.dr[k]) * 1000 : null)); hSrc.push("D" + b.id.slice(1) + ":readings"); }
    else if (b.hk === "billA") { hSrc.push(bill); if (o.shared === "sub") hSrc.push(sub); hMon = MONTHS.map((_, k) => (BILL[k] - (o.shared === "sub" ? SUB[k + 1] - SUB[k] : 0)) * 1000); }
    else if (o.shared === "sub") { hSrc.push(sub); hMon = MONTHS.map((_, k) => (SUB[k + 1] - SUB[k]) * 1000); }
    else notes.push("no heat rows for this building: its heat is on the DH-904 bill charged to Harbour Row A");
    const hMeas = hMon ? ks.reduce((s, k) => s + hMon[k], 0) : null;
    // area
    let A, aSrc; const hb = b.regB.vol / b.regB.area, hp = b.regB.vol / b.regP.area, inB = hb >= BAND[0] && hb <= BAND[1], inP = hp >= BAND[0] && hp <= BAND[1];
    if (o.area === "bldg") { A = b.regB.area; aSrc = ["REG-B-" + b.id.slice(1)]; }
    else if (o.area === "prop") { A = b.regP.area; aSrc = ["REG-P-" + b.id.slice(1)]; }
    else { A = inP && !inB ? b.regP.area : b.regB.area; aSrc = ["REG-B-" + b.id.slice(1), "REG-P-" + b.id.slice(1)]; }
    // use type per month
    const uses = MONTHS.map((_, m) => (o.use === "split" ? useAt(b, m) : b.use)), uSrc = o.use === "split" && b.change ? ["USE-" + b.id.slice(1)] : [];
    const HW = MONTHS.map((mm, m) => BENCH[uses[m]].hw * A * mm.n / 365);
    const bH = MONTHS.reduce((s, mm, m) => s + BENCH[uses[m]].h * mm.n / 365, 0), bE = MONTHS.reduce((s, mm, m) => s + BENCH[uses[m]].e * mm.n / 365, 0);
    let hAnnual = null; const wSrc = [];
    if (hMon) {
      if (o.norm === "dd") {
        const HWp = ks.reduce((s, k) => s + HW[k], 0), Sp = ks.reduce((s, k) => s + SA[k], 0), HWy = HW.reduce((s, x) => s + x, 0);
        hAnnual = HWy + (hMeas - HWp) * SN_YEAR / Sp; wSrc.push("WX:daily", "WX:normal");
      } else hAnnual = hMeas * 365 / days;
    }
    const spec = hAnnual == null ? null : (eAnnual + hAnnual) / A;
    const specSrc = [...new Set([...eSrc, ...hSrc, ...aSrc, ...wSrc, ...uSrc])];
    const F = [];
    if (eAnnual / A > THR * bE) F.push({ type: "elec_high", kwh: eAnnual - bE * A, carrier: "e", src: [...new Set([...eSrc, ...aSrc, ...uSrc])], what: `electricity ${fmt(eAnnual / A)} kWh/m² a year against a benchmark of ${fmt(bE)}` });
    if (hAnnual != null && hAnnual / A > THR * bH) F.push({ type: "heat_high", kwh: hAnnual - bH * A, carrier: "h", src: [...new Set([...hSrc, ...aSrc, ...wSrc, ...uSrc])], what: `heat ${fmt(hAnnual / A)} kWh/m² a year${o.norm === "dd" ? " (weather-normalised)" : days < 365 ? " (scaled up from " + ks.length + " months)" : " (as measured)"} against a benchmark of ${fmt(bH)}` });
    if (hMon && from === 0) {
      const sm = SUMMER.reduce((s, k) => s + hMon[k], 0) / 3, sh = SUMMER.reduce((s, k) => s + HW[k], 0) / 3;
      if (sm > SUMMER_X * sh) F.push({ type: "summer_heat", kwh: SUMMER.reduce((s, k) => s + hMon[k] - HW[k], 0), carrier: "h", src: [...new Set([...hSrc, ...aSrc])], what: `June to August heat ${fmt(sm)} kWh a month against a hot water need of ${fmt(sh)}` });
    }
    let night = null;
    if (b.ek === "hourly") {
      night = nightAnalysis(T.rows, o.hour);
      if (night.kwh > 0) F.push({ type: "night_load", kwh: night.kwh, carrier: "e", src: night.src, what: `night load above ${NIGHT_THR} × the median week (${night.base.toFixed(1)} kWh/h) in ${night.src.length} weeks` });
    }
    F.forEach((f) => (f.eur = f.kwh * PRICE[f.carrier]));
    const eur = F.reduce((s, f) => s + f.eur, 0);
    return { eMeas, hMeas, spec, eSrc, hSrc, specSrc, F, eur, A, hMon, HW, night, notes, status: status(eur), eAnnual, hAnnual };
  }
  const status = (eur) => (eur >= ACT_NOW ? "Needs action now" : eur > 0 ? "Needs attention" : "OK");

  // ---------- Hand marks: computed from the true values, not from any version ----------
  const NEXT = { night_load: "Fixable now: maintenance checks the night schedule", summer_heat: "Fixable now: shut the heating circuit for summer", heat_high: "Fixable in daily operation: lower the heating curve, then review", elec_high: "Worth investigating: find the base load" };
  const GOLD = {};
  P.forEach((b) => {
    const T = TRUE[b.id], from = b.from || 0, ks = [...Array(12 - from)].map((_, j) => from + j), days = ks.reduce((s, k) => s + MONTHS[k].n, 0), n = b.id.slice(1);
    const eMeas = ks.reduce((s, k) => s + T.eMon[k], 0), hMeas = ks.reduce((s, k) => s + T.hMon[k], 0);
    const HW = MONTHS.map((mm, m) => BENCH[useAt(b, m)].hw * b.A * mm.n / 365);
    const HWp = ks.reduce((s, k) => s + HW[k], 0), Sp = ks.reduce((s, k) => s + SA[k], 0), HWy = HW.reduce((s, x) => s + x, 0);
    const hNorm = HWy + (hMeas - HWp) * SN_YEAR / Sp, eAnnual = eMeas * 365 / days, spec = (eAnnual + hNorm) / b.A;
    const bH = MONTHS.reduce((s, mm, m) => s + BENCH[useAt(b, m)].h * mm.n / 365, 0);
    const eP = b.ek === "hourly" ? ["H" + n + ":rows"] : ["E" + n + ":readings"].concat(b.meterChange ? ["MC-" + n] : []);
    const hP = b.hk === "meter" ? ["D" + n + ":readings"] : b.hk === "billA" ? ["BILL-DH904", "SUB-905"] : ["SUB-905"];
    const aP = b.regB.area === b.regP.area ? [["REG-B-" + n, "REG-P-" + n]] : ["REG-B-" + n, "REG-P-" + n];
    const F = [];
    if (b.leak) F.push({ type: "summer_heat", kwh: b.leak * SUMMER.reduce((s, k) => s + MONTHS[k].n, 0), carrier: "h", proof: [hP[0], ...aP] });
    if (b.nightFault) { const wk = []; for (let i = dayIdx(b.nightFault); i < ND - 1; i += 7) wk.push("wk " + DAYS[i].iso); F.push({ type: "night_load", kwh: 9 * 7 * 365, carrier: "e", proof: wk }); }
    if (b.id === "B905") F.push({ type: "heat_high", kwh: hNorm - bH * b.A, carrier: "h", proof: [...hP, ...aP, "WX:daily", "WX:normal"] });
    F.forEach((f) => (f.eur = f.kwh * PRICE[f.carrier]));
    GOLD[b.id] = { eMeas, hMeas, spec, hNorm, eAnnual, F, eur: F.reduce((s, f) => s + f.eur, 0), eP, hP, sP: [...eP, ...hP, ...aP, "WX:daily", "WX:normal", ...(b.change ? ["USE-" + n] : [])] };
    GOLD[b.id].status = status(GOLD[b.id].eur);
  });
  const traced = (src, proof) => !!src && proof.every((p) => (Array.isArray(p) ? p.some((q) => src.includes(q)) : src.includes(p)));
  const near = (a, b, t) => a != null && Math.abs(a - b) <= t * Math.abs(b);

  // ---------- Scoring ----------
  function score(o) {
    const S = P.map((b) => {
      const a = analyse(b, o), g = GOLD[b.id];
      const figs = [
        { k: "Electricity measured", unit: "MWh", v: a.eMeas / 1000, g: g.eMeas / 1000, ok: near(a.eMeas, g.eMeas, TOL_E), tr: traced(a.eSrc, g.eP), src: a.eSrc, proof: g.eP, d: 1 },
        { k: "Heat measured", unit: "MWh", v: a.hMeas == null ? null : a.hMeas / 1000, g: g.hMeas / 1000, ok: near(a.hMeas, g.hMeas, TOL_E), tr: a.hMeas != null && traced(a.hSrc, g.hP), src: a.hSrc, proof: g.hP, d: 1 },
        { k: "Energy per m², normalised year", unit: "kWh/m²", v: a.spec, g: g.spec, ok: near(a.spec, g.spec, TOL_S), tr: a.spec != null && traced(a.specSrc, g.sP), src: a.specSrc, proof: g.sP, d: 0 },
      ];
      const used = new Set(), M = g.F.map((gf) => { const i = a.F.findIndex((f, j) => !used.has(j) && f.type === gf.type); if (i < 0) return { gf, f: null }; used.add(i); const f = a.F[i]; return { gf, f, ok: near(f.kwh, gf.kwh, TOL_SAV), tr: traced(f.src, gf.proof) }; });
      const falses = a.F.filter((_, j) => !used.has(j));
      return { b, a, g, figs, M, falses };
    });
    const T = { real: 0, found: 0, eurReal: 0, eurFound: 0, fTr: 0, fal: 0, eurFal: 0, figs: 0, right: 0, tr: 0, st: 0, cnt: { "OK": 0, "Needs attention": 0, "Needs action now": 0 } };
    S.forEach((x) => {
      x.M.forEach((m) => { T.real++; T.eurReal += m.gf.eur; if (m.f && m.ok) { T.found++; T.eurFound += m.gf.eur; if (m.tr) T.fTr++; } });
      T.fal += x.falses.length; T.eurFal += x.falses.reduce((s, f) => s + f.eur, 0);
      x.figs.forEach((f) => { T.figs++; if (f.ok) T.right++; if (f.tr) T.tr++; });
      if (x.a.status === x.g.status) T.st++; T.cnt[x.a.status]++;
    });
    return { S, T };
  }

  // ---------- UI ----------
  let current = "v1", sel = 0; const own = Object.assign({}, V.v1);
  const opts = () => (current === "own" ? own : V[current]);
  const pill = (st) => `<span class="pill ${st === "OK" ? "good" : st === "Needs attention" ? "warn" : "bad"}">${st}</span>`;
  const TYPE = { night_load: "night consumption elevated", summer_heat: "heat on in summer", heat_high: "heat above benchmark", elec_high: "electricity above benchmark" };
  const rowsCell = (src) => (src && src.length ? src.map((s) => `<span class="mono" style="font-size:11.5px">${esc(s)}</span>`).join(", ") : "none");
  const proofCell = (p) => p.map((x) => (Array.isArray(x) ? x.map((y) => `<span class="mono" style="font-size:11.5px">${esc(y)}</span>`).join(" or ") : `<span class="mono" style="font-size:11.5px">${esc(x)}</span>`)).join(", ");
  function chart(x) {
    const a = x.a, b = x.b, Wd = 460, H = 180;
    if (b.ek === "hourly") {
      const o = opts(), mine = a.night, tru = nightAnalysis(TRUE[b.id].rows, "stamp"), all = mine.W.concat(tru.W), mx = Math.max(...all.map((w) => w.mean)) * 1.1;
      const X = (i, n) => 40 + (i * (Wd - 50)) / (n - 1), Y = (v) => 150 - (v / mx) * 130;
      const line = (W, col) => `<polyline fill="none" stroke="${col}" stroke-width="1.6" points="${W.map((w, i) => `${X(i, W.length).toFixed(1)},${Y(w.mean).toFixed(1)}`).join(" ")}"/>` + W.filter((w) => w.flag).map((w) => `<circle cx="${X(W.indexOf(w), W.length).toFixed(1)}" cy="${Y(w.mean).toFixed(1)}" r="2.6" fill="${col}"/>`).join("");
      return `<div class="label">Mean night load per week (23:00 to 06:00), kWh per hour</div><svg viewBox="0 0 ${Wd} ${H}" style="width:100%;max-width:${Wd}px;background:#fff">
        ${[0, 0.5, 1].map((f) => `<line x1="38" x2="${Wd - 8}" y1="${Y(mx * f / 1.1)}" y2="${Y(mx * f / 1.1)}" stroke="#ecebe5"/><text x="34" y="${Y(mx * f / 1.1) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${(mx * f / 1.1).toFixed(0)}</text>`).join("")}
        <line x1="38" x2="${Wd - 8}" y1="${Y(mine.base * NIGHT_THR)}" y2="${Y(mine.base * NIGHT_THR)}" stroke="#b3261e" stroke-dasharray="4 3"/>
        ${["Feb", "May", "Aug", "Nov", "Jan"].map((l, i) => `<text x="${40 + i * (Wd - 50) / 4}" y="170" font-size="10" text-anchor="middle" fill="#5d6170">${l}</text>`).join("")}
        ${line(tru.W, "#9aa0ad")}${line(mine.W, "#2f5bea")}</svg>
        <div class="small note"><span style="color:#2f5bea">●</span> as this version reads the rows (${o.hour === "row" ? "row count" : "timestamps"}) · <span style="color:#9aa0ad">●</span> by local timestamp · dots: flagged weeks · dashed: ${NIGHT_THR} × median week</div>`;
    }
    const T = TRUE[b.id], hm = a.hMon || MONTHS.map(() => null), tv = T.hMon.map((v, k) => (k >= (b.from || 0) ? v : null));
    const mx = Math.max(...hm.concat(tv).filter((v) => v != null)) * 1.1, bw = (Wd - 50) / 12, Y = (v) => 150 - (v / mx) * 130;
    return `<div class="label">Heat per month, MWh: as this version reads it, the true value and the hot water need</div><svg viewBox="0 0 ${Wd} ${H}" style="width:100%;max-width:${Wd}px;background:#fff">
      ${[0, 0.5, 1].map((f) => `<line x1="38" x2="${Wd - 8}" y1="${Y(mx * f / 1.1)}" y2="${Y(mx * f / 1.1)}" stroke="#ecebe5"/><text x="34" y="${Y(mx * f / 1.1) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${(mx * f / 1.1 / 1000).toFixed(0)}</text>`).join("")}
      ${MONTHS.map((m, k) => `${hm[k] != null ? `<rect x="${(42 + k * bw).toFixed(1)}" y="${Y(hm[k]).toFixed(1)}" width="${(bw * 0.42).toFixed(1)}" height="${(150 - Y(hm[k])).toFixed(1)}" fill="#2f5bea"/>` : ""}${tv[k] != null ? `<rect x="${(42 + k * bw + bw * 0.45).toFixed(1)}" y="${Y(tv[k]).toFixed(1)}" width="${(bw * 0.42).toFixed(1)}" height="${(150 - Y(tv[k])).toFixed(1)}" fill="#c9ccd4"/>` : ""}
        <line x1="${(42 + k * bw).toFixed(1)}" x2="${(42 + k * bw + bw * 0.9).toFixed(1)}" y1="${Y(a.HW[k]).toFixed(1)}" y2="${Y(a.HW[k]).toFixed(1)}" stroke="#b3261e" stroke-width="1.5"/><text x="${(42 + k * bw + bw * 0.45).toFixed(1)}" y="166" font-size="9" text-anchor="middle" fill="#5d6170">${m.label.slice(0, 3)}</text>`).join("")}</svg>
      <div class="small note"><span style="color:#2f5bea">■</span> this version <span style="color:#9aa0ad">■</span> true heat <span style="color:#b3261e">▬</span> hot water need at the area and use type this version used</div>`;
  }
  function record(b) {
    const T = TRUE[b.id], n = b.id.slice(1), from = b.from || 0;
    const rows = [
      [`REG-B-${n}`, `Building register extract: ${fmt(b.regB.area)} m², heated volume ${fmt(b.regB.vol)} m³, use ${b.use}`],
      [`REG-P-${n}`, `Property register: ${fmt(b.regP.area)} m²${b.regP.note ? ", " + esc(b.regP.note) : ""}`],
    ];
    if (b.change) rows.push([`USE-${n}`, `Change of use: ${b.use} to ${b.change.to} (student flats) from 2025-08-01`]);
    if (T.mc) rows.push([`MC-${n}`, `Meter change log: ${T.mc.date}, old meter ${T.mc.oldSerial} final reading ${fmt(T.mc.oldFinal)} kWh, new meter ${T.mc.newSerial} starts at ${T.mc.newStart}`]);
    if (b.hk === "billA" || b.hk === "subB") rows.push(["BILL-DH904", `District heating bill, connection DH-904 (serves B904 and B905), MWh: ${BILL.map((v) => v.toFixed(1)).join(" · ")}`], ["SUB-905", `Sub-meter on Harbour Row B, MWh reading on the 1st: ${SUB.map((v) => v.toFixed(1)).join(" · ")}`]);
    if (from) rows.push(["note", `Joined the portfolio on ${readDate(from)}; earlier rows are held by the previous owner.`]);
    let tbl = "";
    if (b.ek === "hourly") {
      const R = T.rows, gap = R.findIndex((x) => x.t === "2025-03-30 02:00"), dup = R.findIndex((x) => x.t === "2025-10-26 02:00");
      tbl = `<div class="label" style="margin-top:12px">H${n}:rows, hourly electricity export in local time (${fmt(R.length)} rows), around the clock changes</div><div class="row" style="gap:18px;flex-wrap:wrap">${[gap, dup].map((s) => `<table class="small"><tr><th>row</th><th>local time</th><th>kWh</th></tr>${R.slice(s - 1, s + 4).map((x, j) => `<tr><td>${s - 1 + j}</td><td class="mono">${x.t}</td><td>${x.kwh.toFixed(2)}</td></tr>`).join("")}</table>`).join("")}</div>`;
    }
    const showD = b.hk === "meter";
    tbl += `<div class="label" style="margin-top:12px">Readings at 00:00 on the 1st${b.ek === "monthly" ? ` · E${n}:readings electricity register, kWh` : ""}${showD ? ` · D${n}:readings district heat, MWh` : ""}</div><div class="tablewrap"><table class="small"><tr><th>date</th>${b.ek === "monthly" ? "<th>electricity kWh</th>" : ""}${showD ? "<th>district heat MWh</th>" : ""}<th>mean °C</th><th>degree days (normal)</th></tr>
      ${[...Array(13)].map((_, k) => `<tr><td class="mono">${readDate(k)}</td>${b.ek === "monthly" ? `<td>${T.er[k] == null ? "" : fmt(T.er[k])}</td>` : ""}${showD ? `<td>${T.dr[k] == null ? "" : T.dr[k].toFixed(3)}</td>` : ""}<td>${k < 12 ? TMEAN[k].toFixed(1) : ""}</td><td>${k < 12 ? `${SA[k].toFixed(0)} (${SN[k].toFixed(0)})` : ""}</td></tr>`).join("")}</table></div>`;
    const g = GOLD[b.id];
    return `<div class="label">Source rows for ${b.id} ${esc(b.name)} (synthetic)</div><div class="tablewrap" style="border:0"><table>${rows.map(([k, v]) => `<tr><td class="mono small">${k}</td><td class="small">${v}</td></tr>`).join("")}</table></div>${tbl}
      <div class="note small" style="margin-top:8px">Degree days (rows WX:daily and WX:normal): 17 °C minus the daily mean on days below 12 °C (January to June) or 10 °C (July to December), the shape of the Finnish S17 rule, simplified. This year ${fmt(SA_YEAR)}, normal year ${fmt(SN_YEAR)}. Normalised heat = hot water + (measured heat − hot water) × normal degree days / actual degree days. True emissions for the record period at placeholder factors (${EF.e} kg/kWh electricity, ${EF.h} kg/kWh district heat): ${fmt((g.eMeas * EF.e + g.hMeas * EF.h) / 1000, 1)} t CO2e.</div>`;
  }
  function render() {
    const o = opts(), R = score(o), T = R.T;
    $("elv-tabs").innerHTML = ["v1", "v2", "own"].map((k) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${k === "own" ? "Your analysis" : "Analysis " + k}</button>`).join("");
    const dis = current === "own" ? "" : "disabled";
    $("elv-opts").innerHTML = `<div class="label">How this analysis reads the data ${current === "own" ? "(change it)" : "(pick ‘Your analysis’ to change it)"}</div>` + OPTS.map((x) => `<label class="small" style="display:block;margin:5px 0">${esc(x.label)} <select data-o="${x.k}" style="width:auto;display:inline-block;max-width:100%" ${dis}>${x.sel.map(([v, l]) => `<option value="${v}" ${o[x.k] === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("") +
      `<div class="note small" style="margin-top:6px">Every version flags electricity or heat above ${THR} × the benchmark for its use type, heat in June to August above ${SUMMER_X} × the hot water need, and weeks whose night load is above ${NIGHT_THR} × the median week. Benchmarks, prices and the hot water shares are placeholders.</div>`;
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    $("elv-stats").innerHTML = card("Real savings found", `${T.found}/${T.real}`, `€${fmt(T.eurFound)} of €${fmt(T.eurReal)} a year · ${T.fTr} traced to the proving rows`, T.found < T.real) +
      card("False savings", String(T.fal), T.fal ? `€${fmt(T.eurFal)} a year that does not exist` : "none", T.fal > 0) +
      card("Figures right", `${T.right}/${T.figs}`, `measured electricity and heat within ${TOL_E * 100} %, normalised energy per m² within ${TOL_S * 100} %`, T.right < T.figs) +
      card("Figures traced to the right rows", `${T.tr}/${T.figs}`, `${T.st}/${P.length} buildings get the right status · this version: ${T.cnt.OK} OK, ${T.cnt["Needs attention"]} need attention, ${T.cnt["Needs action now"]} need action now`, T.tr < T.figs);
    $("elv-table").innerHTML = `<tr><th>Building</th><th>Trap</th><th>Hand mark</th><th>This analysis</th><th>Result</th></tr>` + R.S.map((x, i) => {
      const miss = x.M.filter((m) => !m.f || !m.ok).length, figBad = x.figs.filter((f) => !f.ok).length;
      const res = x.falses.length ? '<span class="pill bad">false saving</span>' : miss ? '<span class="pill bad">saving missed</span>' : figBad ? '<span class="pill warn">figure wrong</span>' : '<span class="pill good">right</span>';
      return `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${x.b.id}</b><div class="small note">${esc(x.b.name)}, ${x.b.use}${x.b.change ? " → " + x.b.change.to : ""}</div></td><td class="small">${esc(x.b.tag)}</td>
        <td class="small">${pill(x.g.status)}${x.g.F.map((f) => `<div class="note">${TYPE[f.type]}, €${fmt(f.eur)}/yr</div>`).join("")}</td>
        <td class="small">${pill(x.a.status)}${x.a.F.map((f) => `<div class="note">${TYPE[f.type]}, €${fmt(f.eur)}/yr</div>`).join("")}</td><td>${res}</td></tr>`;
    }).join("");
    const x = R.S[sel], b = x.b, a = x.a;
    const rep = a.F.length ? a.F.map((f) => { const m = x.M.find((mm) => mm.f === f); return `<tr><td class="small">${TYPE[f.type]}<div class="note">${esc(f.what)}</div></td><td class="small">€${fmt(f.eur)}/yr<div class="note">${fmt(f.kwh)} kWh</div></td><td class="small">${NEXT[f.type]}</td><td class="small">${rowsCell(f.src)}</td><td>${m ? (m.ok ? `<span class="pill good">real</span>${m.tr ? "" : ' <span class="pill warn">not traced</span>'}` : '<span class="pill warn">real, saving off</span>') : '<span class="pill bad">false</span>'}</td></tr>`; }).join("") : `<tr><td colspan="5" class="small">No saving reported.</td></tr>`;
    const missed = x.M.filter((m) => !m.f).map((m) => `<div class="small" style="margin-top:4px"><span class="pill bad">missed</span> ${TYPE[m.gf.type]}, €${fmt(m.gf.eur)}/yr (${fmt(m.gf.kwh)} kWh), proved by ${proofCell(m.gf.proof)}</div>`).join("");
    $("elv-find").innerHTML = `<div class="label">${b.id} ${esc(b.name)} · hand mark ${pill(x.g.status)}</div><div class="small">${esc(b.gold)}</div>
      <div class="label" style="margin-top:12px">Report row from this analysis: ${pill(a.status)}</div><div class="tablewrap"><table><tr><th>Finding</th><th>Saving potential</th><th>Next step</th><th>Rows cited</th><th>Check</th></tr>${rep}</table></div>${missed}
      ${a.notes.length ? `<div class="small note" style="margin-top:6px">Data handling: ${a.notes.map(esc).join("; ")}.</div>` : ""}
      <div class="label" style="margin-top:12px">Figures and the rows they trace back to</div><div class="tablewrap"><table><tr><th>Figure</th><th>This analysis</th><th>Hand mark</th><th>Rows cited</th><th>Rows that prove it</th><th>Check</th></tr>
      ${x.figs.map((f) => `<tr><td class="small">${f.k}</td><td class="small">${f.v == null ? "missing" : fmt(f.v, f.d) + " " + f.unit}</td><td class="small">${fmt(f.g, f.d)} ${f.unit}</td><td class="small">${rowsCell(f.src)}</td><td class="small">${proofCell(f.proof)}</td><td>${f.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'} ${f.tr ? '<span class="pill good">traced</span>' : '<span class="pill warn">not traced</span>'}</td></tr>`).join("")}</table></div>
      <div style="margin-top:12px">${chart(x)}</div>`;
    $("elv-rec").innerHTML = record(b);
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("elv-tabs").onclick = (ev) => { const t = ev.target.closest("button"); if (!t) return; current = t.dataset.k; render(); };
    $("elv-opts").onchange = (ev) => { const k = ev.target.dataset.o; if (!k || current !== "own") return; own[k] = ev.target.value; render(); };
    $("elv-table").onclick = (ev) => { const tr = ev.target.closest("tr[data-i]"); if (!tr) return; sel = +tr.dataset.i; render(); };
    render();
  });
})();
