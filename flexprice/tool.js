/* Usage billing invoice accuracy test set (demo). Eight invented customers, each with a plan or contract and a usage
   event stream, with hard cases planted on purpose: events that arrive after the period has closed, a mid-cycle plan
   change with prorated seats and a credit grant, duplicate events from a retrying client, committed spend with overage
   and with a shortfall, a currency change on renewal, and plain monthly plans. Every invoice is checked by hand, line
   by line. A billing release is a set of behaviours (late events, deduplication, proration, credits, commitments,
   currency); the script rebuilds each invoice under it and reports wrong line items, double counting and proration
   errors. QLM and QDR are invented currencies; customers, prices and events are invented. The billing, proration and
   currency rules are simplified placeholders, not accounting or tax advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Money is held in whole cents; unit prices in ten-thousandths. Every line is rounded once, half up, to the cent.
  const rhu = (num, den) => Math.floor((2 * num + den) / (2 * den));
  const grp = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const cents = (c) => (c < 0 ? "-" : "") + grp(Math.floor(Math.abs(c) / 100)) + "." + String(Math.abs(c) % 100).padStart(2, "0");
  const unit = (pm) => (pm / 10000).toFixed(4);
  const DAY = 86400000, GRACE_DAYS = 2, RATE_NUM = 73, RATE_DEN = 2; // invented contract rate: 1 QLM = 36.5 QDR
  const ms = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +(s.slice(11, 13) || 0), +(s.slice(14, 16) || 0), +(s.slice(17, 19) || 0));
  const dshort = (t) => { const d = new Date(t); return d.getUTCDate() + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]; };

  const PLANS = {
    Starter: { QLM: { fee: 4900, seat: 1200, call: 125 } },
    Growth: { QLM: { fee: 9900, seat: 0, call: 100 } },
    Pro: { QLM: { fee: 19900, seat: 1500, call: 100 }, QDR: { fee: 730000, seat: 55000, call: 3700 } },
  };
  const E = (id, ts, qty, recv) => ({ id, ts, qty, recv: recv || ts });
  const CASES = [
    { id: "X1", trap: "plain monthly plan", customer: "Brindlewick Labs", title: "Starter, two seats, a quiet month", period: ["2026-11-01", "2026-11-30"],
      why: "A flat fee, two seats and metered API calls. Every event arrives on time, once.",
      segs: [{ plan: "Starter", from: "2026-11-01", to: "2026-11-30", seats: 2 }],
      events: [E("evt_91101", "2026-11-03 09:14:02", 3105), E("evt_91102", "2026-11-08 16:40:51", 2870), E("evt_91103", "2026-11-13 11:02:37", 3402), E("evt_91104", "2026-11-18 08:55:10", 2996), E("evt_91105", "2026-11-23 14:21:44", 3264), E("evt_91106", "2026-11-28 19:07:29", 2800)],
      expect: { cur: "QLM", lines: [["fee:Starter", 4900], ["seats:Starter", 2400], ["calls:Starter", 23046]] } },
    { id: "X2", trap: "plain monthly plan", customer: "Ottermere Studio", title: "Growth, with two events in the same second", period: ["2026-11-01", "2026-11-30"],
      why: "A plain plan. Two different events (evt_91204 and evt_91205) share a timestamp, as they do in any busy stream; both are real usage.",
      segs: [{ plan: "Growth", from: "2026-11-01", to: "2026-11-30", seats: 0 }],
      events: [E("evt_91201", "2026-11-02 10:05:13", 1940), E("evt_91202", "2026-11-06 13:48:20", 2215), E("evt_91203", "2026-11-10 09:31:55", 1780), E("evt_91204", "2026-11-14 10:22:07", 800), E("evt_91205", "2026-11-14 10:22:07", 1150), E("evt_91206", "2026-11-20 17:12:40", 2060), E("evt_91207", "2026-11-26 08:44:18", 1687)],
      expect: { cur: "QLM", lines: [["fee:Growth", 9900], ["calls:Growth", 11632]] } },
    { id: "X3", trap: "late events", customer: "Fennick Robotics", title: "Events that land after the period closes", period: ["2026-11-01", "2026-11-30"],
      why: "Two November events reach the server on 1 and 2 December, inside the 48-hour grace window, so they belong on this invoice. One October event arrived on 4 November, after October's invoice was final, so it goes here as its own line. One November event arrives on 4 December and waits for the December invoice.",
      segs: [{ plan: "Starter", from: "2026-11-01", to: "2026-11-30", seats: 1 }],
      events: [E("evt_91300", "2026-10-31 22:10:00", 905, "2026-11-04 08:00:00"), E("evt_91301", "2026-11-03 10:00:00", 2400), E("evt_91302", "2026-11-11 15:20:00", 3150), E("evt_91303", "2026-11-19 12:45:00", 2980), E("evt_91304", "2026-11-26 09:10:00", 3320),
               E("evt_91305", "2026-11-29 18:30:00", 410, "2026-12-04 07:00:00"), E("evt_91306", "2026-11-30 23:40:00", 1210, "2026-12-01 01:15:00"), E("evt_91307", "2026-11-30 23:55:00", 640, "2026-12-02 09:30:00")],
      expect: { cur: "QLM", lines: [["fee:Starter", 4900], ["seats:Starter", 1200], ["calls:Starter", 17125], ["late:Starter", 1131]] } },
    { id: "X4", trap: "duplicate events", customer: "Quillbarrow Analytics", title: "A client that retries on timeout", period: ["2026-11-01", "2026-11-30"],
      why: "The client resent evt_91403 twice and evt_91406 and evt_91407 once each, with the same event id and timestamp. Each event counts once.",
      segs: [{ plan: "Growth", from: "2026-11-01", to: "2026-11-30", seats: 0 }],
      events: [E("evt_91401", "2026-11-02 08:00:00", 2450), E("evt_91402", "2026-11-05 12:30:00", 1980), E("evt_91403", "2026-11-09 14:15:00", 2730), E("evt_91403", "2026-11-09 14:15:00", 2730, "2026-11-09 14:15:30"), E("evt_91403", "2026-11-09 14:15:00", 2730, "2026-11-09 14:16:30"),
               E("evt_91404", "2026-11-13 10:40:00", 2115), E("evt_91405", "2026-11-17 16:05:00", 2640), E("evt_91406", "2026-11-21 09:50:00", 1870), E("evt_91406", "2026-11-21 09:50:00", 1870, "2026-11-21 09:51:00"),
               E("evt_91407", "2026-11-25 13:25:00", 2305), E("evt_91407", "2026-11-25 13:25:00", 2305, "2026-11-25 13:25:45"), E("evt_91408", "2026-11-29 11:00:00", 2236)],
      expect: { cur: "QLM", lines: [["fee:Growth", 9900], ["calls:Growth", 18326]] } },
    { id: "X5", trap: "mid-cycle plan change", customer: "Harrowmint Studios", title: "Starter to Pro on 18 October, more seats, a credit grant", period: ["2026-10-01", "2026-10-31"],
      why: "Starter with 4 seats for 1 to 17 October (17 days), Pro with 6 seats for 18 to 31 October (14 days), in a 31-day month. Calls are priced by the plan in force when they happened. A 50.00 QLM promotional credit grant covers usage only and expires at month end.",
      segs: [{ plan: "Starter", from: "2026-10-01", to: "2026-10-17", seats: 4 }, { plan: "Pro", from: "2026-10-18", to: "2026-10-31", seats: 6 }], grant: 5000,
      events: [E("evt_91501", "2026-10-06 10:00:00", 980), E("evt_91502", "2026-10-13 15:30:00", 1120), E("evt_91503", "2026-10-22 09:20:00", 1045), E("evt_91504", "2026-10-29 14:10:00", 1035)],
      expect: { cur: "QLM", lines: [["fee:Starter", 2687, "p"], ["seats:Starter", 2632, "p"], ["fee:Pro", 8987, "p"], ["seats:Pro", 4065, "p"], ["calls:Starter", 2625], ["calls:Pro", 2080], ["credit", -4705]] } },
    { id: "X6", trap: "committed spend, overage", customer: "Kestrelmoor Systems", title: "A 1,000.00 monthly commitment, and a busy month", period: ["2026-11-01", "2026-11-30"],
      why: "The contract commits 1,000.00 QLM a month at 0.0080 per call, which covers 125,000 calls. Calls past that are overage at 0.0120.",
      contract: { commit: 100000, rate: 80, over: 120 },
      events: [E("evt_91601", "2026-11-04 00:00:00", 31200), E("evt_91602", "2026-11-10 00:00:00", 29850), E("evt_91603", "2026-11-16 00:00:00", 34600), E("evt_91604", "2026-11-22 00:00:00", 33150), E("evt_91605", "2026-11-28 00:00:00", 33700)],
      expect: { cur: "QLM", lines: [["usage", 100000], ["overage", 45000]] } },
    { id: "X7", trap: "committed spend, shortfall", customer: "Larkspire Mobility", title: "The same commitment, and a quiet month", period: ["2026-11-01", "2026-11-30"],
      why: "Same contract terms. Usage stays under the commitment, so the shortfall is billed as a true-up to 1,000.00.",
      contract: { commit: 100000, rate: 80, over: 120 },
      events: [E("evt_91701", "2026-11-05 00:00:00", 24500), E("evt_91702", "2026-11-12 00:00:00", 23900), E("evt_91703", "2026-11-19 00:00:00", 25100), E("evt_91704", "2026-11-26 00:00:00", 23850)],
      expect: { cur: "QLM", lines: [["usage", 77880], ["trueup", 22120]] } },
    { id: "X8", trap: "currency change on renewal", customer: "Sablecrest Media", title: "Renewed on 1 November and moved from QLM to QDR", period: ["2026-11-01", "2026-11-30"],
      why: "The customer renewed on Pro and asked to be billed in QDR. Pro has its own QDR price list, which is not the QLM price times the contract rate of 36.5.",
      segs: [{ plan: "Pro", from: "2026-11-01", to: "2026-11-30", seats: 2 }], renewal: { from: "QLM", to: "QDR" },
      events: [E("evt_91801", "2026-11-07 12:00:00", 880), E("evt_91802", "2026-11-15 12:00:00", 905), E("evt_91803", "2026-11-24 12:00:00", 855)],
      expect: { cur: "QDR", lines: [["fee:Pro", 730000], ["seats:Pro", 110000], ["calls:Pro", 97680]] } },
  ];

  const RELEASES = {
    "Billing v1": { late: "arrival", dedupe: "none", proration: "days30", credits: "total", commit: "rate", currency: "convert" },
    "Billing v2": { late: "grace", dedupe: "timestamp", proration: "actual", credits: "total", commit: "overage", currency: "pricebook" },
  };
  const OPTIONS = {
    late: [["arrival", "bill events in the period they arrive"], ["drop", "drop events that arrive after close"], ["grace", "48 h grace, later ones on the next invoice"]],
    dedupe: [["none", "count every event received"], ["timestamp", "dedupe on customer and timestamp"], ["event_id", "dedupe on event id"]],
    proration: [["full", "no proration, full price for each plan"], ["days30", "prorate on a 30-day month"], ["actual", "prorate on actual days in the period"]],
    credits: [["total", "apply grants to the invoice total"], ["usage", "apply grants to usage lines only"]],
    commit: [["rate", "bill usage at the contract rate"], ["overage", "overage past the commitment"], ["trueup", "overage, and true-up a shortfall"]],
    currency: [["keep", "keep the old currency"], ["convert", "convert old prices at the contract rate"], ["pricebook", "use the plan's price list in the new currency"]],
  };
  const LABEL = { late: "Late events", dedupe: "Duplicates", proration: "Plan change", credits: "Credit grants", commit: "Commitments", currency: "Currency on renewal" };
  let custom = Object.assign({}, RELEASES["Billing v2"]);

  // Rebuild one invoice under a release.
  function invoice(C, cfg) {
    const start = ms(C.period[0]), close = ms(C.period[1]) + DAY, graceEnd = close + GRACE_DAYS * DAY, prevGraceEnd = start + GRACE_DAYS * DAY;
    const pDays = Math.round((close - start) / DAY);
    let rows = C.events.map((e, i) => Object.assign({}, e, { t: ms(e.ts), r: ms(e.recv), i })), late = [];
    if (cfg.late === "arrival") rows = rows.filter((e) => e.r >= start && e.r < close);
    else if (cfg.late === "drop") rows = rows.filter((e) => e.t >= start && e.t < close && e.r < close);
    else { late = rows.filter((e) => e.t < start && e.r >= prevGraceEnd && e.r < graceEnd); rows = rows.filter((e) => e.t >= start && e.t < close && e.r < graceEnd); }
    const dedupe = (xs) => {
      if (cfg.dedupe === "none") return xs;
      const seen = new Set(), key = (e) => (cfg.dedupe === "timestamp" ? e.ts : e.id);
      return xs.slice().sort((a, b) => a.r - b.r || a.i - b.i).filter((e) => (seen.has(key(e)) ? false : (seen.add(key(e)), true)));
    };
    rows = dedupe(rows); late = dedupe(late);
    const counted = rows.concat(late), doubled = counted.length - new Set(counted.map((e) => e.id)).size;
    const cur = C.renewal ? (cfg.currency === "keep" ? C.renewal.from : C.renewal.to) : "QLM";
    const price = (plan) => {
      if (!C.renewal || cfg.currency === "keep") return PLANS[plan].QLM;
      if (cfg.currency === "pricebook") return PLANS[plan][C.renewal.to];
      const q = PLANS[plan].QLM; return { fee: rhu(q.fee * RATE_NUM, RATE_DEN), seat: rhu(q.seat * RATE_NUM, RATE_DEN), call: rhu(q.call * RATE_NUM, RATE_DEN) };
    };
    const lines = [], add = (key, label, amount, kind, calc) => lines.push({ key, label, amount, kind: kind || "", calc: calc || "" });
    const qtyOf = (xs) => xs.reduce((s, e) => s + e.qty, 0);
    if (C.contract) {
      const K = C.contract, q = qtyOf(rows), cap = Math.floor((K.commit * 100) / K.rate);
      if (cfg.commit === "rate") add("usage", "API calls at the contract rate", rhu(q * K.rate, 100), "", `${grp(q)} × ${unit(K.rate)}`);
      else {
        const inC = Math.min(q, cap), u = rhu(inC * K.rate, 100);
        add("usage", "API calls within the commitment", u, "", `${grp(inC)} × ${unit(K.rate)}`);
        if (q > cap) add("overage", "Overage past the commitment", rhu((q - cap) * K.over, 100), "", `${grp(q - cap)} × ${unit(K.over)}`);
        if (cfg.commit === "trueup" && u < K.commit) add("trueup", "Commitment true-up", K.commit - u, "", `${cents(K.commit)} - ${cents(u)}`);
      }
    } else {
      const split = C.segs.length > 1;
      let used = 0;
      C.segs.forEach((s, k) => {
        const P = price(s.plan), days = Math.round((ms(s.to) + DAY - ms(s.from)) / DAY);
        let num = 1, den = 1, basis = "";
        if (split && cfg.proration === "actual") { num = days; den = pDays; basis = `${days}/${pDays} days`; }
        if (split && cfg.proration === "days30") { num = k === C.segs.length - 1 ? 30 - used : days; den = 30; basis = `${num}/30 days`; }
        used += days;
        const span = split ? ` (${dshort(ms(s.from))} to ${dshort(ms(s.to))})` : "";
        add("fee:" + s.plan, `${s.plan} plan fee${span}`, rhu(P.fee * num, den), split ? "p" : "", basis ? `${cents(P.fee)} × ${basis}` : "");
        if (s.seats && P.seat) add("seats:" + s.plan, `${s.plan} seats × ${s.seats}${span}`, rhu(P.seat * s.seats * num, den), split ? "p" : "", `${s.seats} × ${cents(P.seat)}${basis ? " × " + basis : ""}`);
      });
      C.segs.forEach((s, k) => {
        const lo = k === 0 ? -Infinity : ms(s.from), hi = k === C.segs.length - 1 ? Infinity : ms(s.to) + DAY, xs = rows.filter((e) => e.t >= lo && e.t < hi), q = qtyOf(xs), P = price(s.plan);
        add("calls:" + s.plan, `API calls on ${s.plan}`, rhu(q * P.call, 100), "", `${grp(q)} × ${unit(P.call)}`);
      });
      if (late.length) { const P = price(C.segs[0].plan), q = qtyOf(late); add("late:" + C.segs[0].plan, "API calls from the previous period, received late", rhu(q * P.call, 100), "", `${grp(q)} × ${unit(P.call)}`); }
    }
    if (C.grant) {
      const base = cfg.credits === "total" ? lines.reduce((s, l) => s + l.amount, 0) : lines.filter((l) => /^calls:|^late:/.test(l.key)).reduce((s, l) => s + l.amount, 0);
      const c = Math.min(C.grant, base); add("credit", "Credit grant applied", -c, "", `min(${cents(C.grant)}, ${cents(base)})`);
    }
    return { cur, lines, total: lines.reduce((s, l) => s + l.amount, 0), doubled, rows: counted, late, graceEnd, close, start };
  }
  function judge(C, inv) {
    const exp = C.expect.lines.map(([key, amount, kind]) => ({ key, amount, kind: kind || "" })), out = [];
    let wrong = 0, prorate = 0;
    exp.forEach((x) => {
      const g = inv.lines.find((l) => l.key === x.key);
      const ok = g && g.amount === x.amount && inv.cur === C.expect.cur;
      if (!ok) { if (g && x.kind === "p" && inv.cur === C.expect.cur) prorate++; else wrong++; }
      out.push({ x, g, ok });
    });
    inv.lines.filter((l) => !exp.some((x) => x.key === l.key)).forEach((g) => { wrong++; out.push({ x: null, g, ok: false }); });
    const etotal = exp.reduce((s, x) => s + x.amount, 0);
    return { rows: out, wrong, prorate, etotal, ok: wrong === 0 && prorate === 0 };
  }
  function scoreAll(cfg) {
    const res = CASES.map((C) => { const inv = invoice(C, cfg), J = judge(C, inv); return { C, inv, J, ok: J.ok }; });
    const sum = (f) => res.reduce((s, x) => s + f(x), 0);
    return { res, wrong: sum((x) => x.J.wrong), doubled: sum((x) => x.inv.doubled), prorate: sum((x) => x.J.prorate), passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  let rel = "Billing v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function strip(C, inv) {
    const lo = inv.start - 4 * DAY, hi = inv.graceEnd + 3 * DAY, W = 600, X = (t) => 10 + ((t - lo) / (hi - lo)) * (W - 20);
    const used = new Set(inv.rows.map((e) => e.i)), seen = {};
    let g = `<rect x="${X(inv.start)}" y="14" width="${X(inv.close) - X(inv.start)}" height="30" fill="#e8eefe"/><rect x="${X(inv.close)}" y="14" width="${X(inv.graceEnd) - X(inv.close)}" height="30" fill="#fdf1d8"/>`;
    g += `<text x="${X(inv.start) + 3}" y="11" font-size="10" fill="#5d6170">period ${dshort(inv.start)}</text><text x="${X(inv.close) + 3}" y="11" font-size="10" fill="#8a5a00">grace</text>`;
    C.events.forEach((e, i) => {
      const t = ms(e.ts), r = ms(e.recv), k = (seen[e.id] = (seen[e.id] || 0) + 1), y = 38 - (k - 1) * 9, on = used.has(i);
      if (r - t > 3600000) g += `<path d="M${X(t)},${y} Q${(X(t) + X(r)) / 2},${y + 16} ${X(r)},${y}" fill="none" stroke="#8a5a00" stroke-width="1"/><circle cx="${X(r)}" cy="${y}" r="2" fill="#8a5a00"/>`;
      g += `<circle cx="${X(t)}" cy="${y}" r="4" fill="${on ? "#2f5bea" : "#fff"}" stroke="${k > 1 ? "#b3261e" : "#2f5bea"}"/>`;
    });
    return `<svg viewBox="0 0 ${W} 58" width="100%" style="background:#fbfaf7;border:1px solid var(--line);border-radius:8px">${g}</svg><div class="note" style="font-size:11.5px">dot = event at its timestamp (filled = billed on this invoice by this release, red ring = resent copy) · curve = when it reached the server</div>`;
  }
  function render() {
    $("fxv-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("fxv-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Billing v1"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("fxv-stats").innerHTML = stat(A.wrong, A.wrong === 1 ? "wrong line item" : "wrong line items") + stat(A.doubled, A.doubled === 1 ? "event counted twice" : "events counted more than once")
      + stat(A.prorate, A.prorate === 1 ? "proration error" : "proration errors")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">invoices that match the hand check to the cent</div></div>`;
    if (rel === "Billing v1") $("fxv-reg").textContent = "Billing v1 is the baseline. An invoice passes when every line, its amount to the cent and the invoice currency match the hand-checked invoice, with no extra lines.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.C.id);
      $("fxv-reg").innerHTML = `Against Billing v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(CASES.map((C) => C.trap))];
    $("fxv-traps").innerHTML = `<div class="label">Invoices right, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.C.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:210px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("fxv-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const C = x.C, inv = x.inv, J = x.J, ec = C.expect.cur;
      const rows = J.rows.map((r) => {
        const lab = r.g ? r.g.label : r.x.key;
        const exp = r.x ? `${cents(r.x.amount)} ${ec}` : '<span class="note">no such line</span>';
        const got = r.g ? `${cents(r.g.amount)} ${inv.cur}` : '<span class="pill bad">missing</span>';
        const tag = r.ok ? "" : r.x && r.x.kind === "p" && r.g && inv.cur === ec ? ' <span class="pill warn">proration</span>' : ' <span class="pill bad">wrong line</span>';
        return `<tr><td class="small">${esc(lab)}${r.g && r.g.calc ? `<div class="note mono" style="font-size:11.5px">${esc(r.g.calc)}</div>` : ""}</td><td class="mono small">${exp}</td><td class="mono small" style="color:var(--${r.ok ? "ink" : "bad"})">${got}${tag}</td></tr>`;
      }).join("");
      const ev = C.events.map((e, i) => `<tr><td class="mono">${e.id}</td><td class="mono">${e.ts}</td><td class="mono">${e.recv === e.ts ? "same" : e.recv}</td><td class="mono">${grp(e.qty)}</td><td>${inv.rows.some((r) => r.i === i) ? '<span class="pill info">billed</span>' : '<span class="note">not on this invoice</span>'}</td></tr>`).join("");
      const plan = C.contract ? `Contract: commitment ${cents(C.contract.commit)} QLM a month at ${unit(C.contract.rate)} per call, overage ${unit(C.contract.over)}` : C.segs.map((s) => `${s.plan} ${s.from} to ${s.to}, ${s.seats} seat${s.seats === 1 ? "" : "s"}`).join("; ");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.customer)}: ${esc(C.title)}</b><span><span class="pill info">${C.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "matches" : "differs"}</span></span></div>
        <div class="small note" style="margin:4px 0 8px">${esc(C.why)}${inv.doubled ? ` <b style="color:var(--bad)">${inv.doubled} resent ${inv.doubled === 1 ? "copy" : "copies"} counted as new usage.</b>` : ""}</div>
        ${strip(C, inv)}
        <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Line</th><th>Hand-checked</th><th>This release</th></tr></thead><tbody>${rows}
        <tr><td class="small"><b>Total</b></td><td class="mono small"><b>${cents(J.etotal)} ${ec}</b></td><td class="mono small" style="color:var(--${J.etotal === inv.total && inv.cur === ec ? "ink" : "bad"})"><b>${cents(inv.total)} ${inv.cur}</b></td></tr></tbody></table></div>
        <details style="margin-top:6px"><summary class="small">Plan, contract and the ${C.events.length} events received</summary><p class="small" style="margin:6px 0">${esc(plan)}${C.grant ? `; credit grant ${cents(C.grant)} QLM` : ""}${C.renewal ? `; renewed into ${C.renewal.to}` : ""}. Times are UTC.</p>
        <div class="tablewrap"><table><thead><tr><th>Event id</th><th>Timestamp</th><th>Reached server</th><th>Calls</th><th>This release</th></tr></thead><tbody>${ev}</tbody></table></div></details></div>`;
    }).join("") || '<p class="note">Every invoice matches the hand check on this release.</p>';
  }
  function renderStatic() {
    $("fxv-custom").innerHTML = `<div class="label">Build your own billing release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="fxv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const prow = (n) => { const q = PLANS[n].QLM; return `<tr><td>${n}</td><td class="mono">${cents(q.fee)}</td><td class="mono">${q.seat ? cents(q.seat) : "none"}</td><td class="mono">${unit(q.call)}</td><td class="mono">${PLANS[n].QDR ? `${cents(PLANS[n].QDR.fee)} / ${cents(PLANS[n].QDR.seat)} / ${unit(PLANS[n].QDR.call)}` : "none"}</td></tr>`; };
    $("fxv-rules").innerHTML = `<div class="label">Rules the hand checks follow</div><div class="small">An event counts once per event id. Events stamped inside the period that arrive within ${GRACE_DAYS * 24} hours of close go on that period's invoice; later ones go on the next invoice as a separate line. A plan change prorates fees and seats by actual days, the change day on the new plan, and calls are priced by the plan in force. Credit grants cover usage lines only. A commitment bills usage up to the commitment, overage past it, and a true-up for any shortfall. A renewal in a new currency uses that currency's price list.</div>
      <p class="note" style="margin:8px 0 6px">Rounding: amounts are kept in cents and unit prices in ten-thousandths; each line is rounded once, half up, to the cent, and the total is the sum of rounded lines. QLM and QDR are invented currencies and 36.5 is an invented contract rate. No tax and no revenue recognition are modelled. These are placeholder rules for this demo, not accounting or tax advice and not how Flexprice bills.</p>
      <div class="tablewrap"><table><thead><tr><th>Plan</th><th>Fee QLM</th><th>Seat QLM</th><th>Per call QLM</th><th>QDR fee / seat / call</th></tr></thead><tbody>${Object.keys(PLANS).map(prow).join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("fxv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("fxv-filter").onchange = () => { onlyBad = $("fxv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("fxv-c-" + k).onchange = () => { custom[k] = $("fxv-c-" + k).value; render(); }));
    render();
  });
})();
