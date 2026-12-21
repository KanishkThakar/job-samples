/* Marketing data accuracy test set (demo). Seven synthetic accounts, each a small ad platform export plus an
   analytics export, with hard cases planted on purpose: restated spend, a mid-month billing currency change, a
   renamed campaign, a double-fired purchase event, a time zone gap at the day boundary, and two clean accounts.
   Every case carries hand-marked totals; a reference pipeline must reproduce them, and any pipeline version is run
   on the raw rows and scored. Brands, campaigns, orders and exchange rates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round(x * 100 + 1e-9) / 100;
  const eur = (x) => "€" + r2(x).toFixed(2);

  // Synthetic placeholder exchange rates (EUR per unit), one per November 2026 day. Not market data.
  function fx(cur, date) {
    if (cur === "EUR") return 1;
    if (date.slice(0, 7) !== "2026-11") throw new Error("no " + cur + " rate for " + date);
    const d = +date.slice(8, 10);
    if (cur === "GBP") return +(1.15 + 0.001 * (((d * 7) % 11) - 5)).toFixed(4);
    if (cur === "USD") return +(0.92 + 0.001 * (((d * 5) % 9) - 4)).toFixed(4);
    throw new Error("unknown currency " + cur);
  }

  // Ad platform export row: [pulled_at, date (account day), campaign_id, campaign_name, currency, spend, platform conversions]
  // Analytics export row:   [event time UTC, order_id, utm_campaign, revenue, currency, new customer?]
  const S = (pulled, date, id, name, cur, spend, conv) => ({ pulled, date, id, name, cur, spend, conv });
  const O = (ts, order, utm, rev, cur, isNew) => ({ ts, order, utm, rev, cur, isNew });
  const CASES = [
    { id: "clean-search", title: "Clean account: Paid Search, EUR", tag: "clean", brand: "Vellorin Home (invented)", channel: "Paid Search", tz: 60, curNow: "EUR",
      why: "Nothing is wrong here. Every version should reconcile it; a mismatch is a false alarm.",
      spend: [S("2026-11-04", "2026-11-03", "9101", "SRCH_DE_Generic_Sofas", "EUR", 212.40, 2), S("2026-11-05", "2026-11-04", "9101", "SRCH_DE_Generic_Sofas", "EUR", 198.75, 1), S("2026-11-06", "2026-11-05", "9102", "SRCH_DE_Brand", "EUR", 64.10, 2)],
      orders: [O("2026-11-03T10:12:00Z", "VH-90001", "SRCH_DE_Generic_Sofas", 389.00, "EUR", 1), O("2026-11-03T15:40:00Z", "VH-90002", "SRCH_DE_Generic_Sofas", 129.50, "EUR", 0), O("2026-11-04T09:05:00Z", "VH-90003", "SRCH_DE_Generic_Sofas", 245.00, "EUR", 1), O("2026-11-05T12:30:00Z", "VH-90004", "SRCH_DE_Brand", 89.90, "EUR", 0), O("2026-11-05T18:02:00Z", "VH-90005", "SRCH_DE_Brand", 412.00, "EUR", 1)],
      expect: { spend_eur: 475.25, platform_conv: 5, orders: 5, revenue_eur: 1265.40, roas: 2.66, cac: 158.42, histories: 2, peak_day: "2026-11-03" } },
    { id: "clean-social-usd", title: "Clean account: Paid Social, billed in USD", tag: "clean", brand: "Quillabee Pets (invented)", channel: "Paid Social", tz: -300, curNow: "USD",
      why: "Clean, but every row needs a daily USD to EUR conversion. Should reconcile.",
      spend: [S("2026-11-10", "2026-11-09", "9201", "SOC_US_Prospecting_Video", "USD", 300.00, 2), S("2026-11-11", "2026-11-10", "9201", "SOC_US_Prospecting_Video", "USD", 280.00, 1), S("2026-11-12", "2026-11-11", "9201", "SOC_US_Prospecting_Video", "USD", 250.00, 1)],
      orders: [O("2026-11-09T16:00:00Z", "QP-90011", "SOC_US_Prospecting_Video", 120.00, "USD", 1), O("2026-11-09T20:30:00Z", "QP-90012", "SOC_US_Prospecting_Video", 64.00, "USD", 0), O("2026-11-10T14:45:00Z", "QP-90013", "SOC_US_Prospecting_Video", 210.00, "USD", 1), O("2026-11-11T17:20:00Z", "QP-90014", "SOC_US_Prospecting_Video", 95.00, "USD", 1)],
      expect: { spend_eur: 761.93, platform_conv: 4, orders: 4, revenue_eur: 449.07, roas: 0.59, cac: 253.98, histories: 1, peak_day: "2026-11-10" } },
    { id: "restated-social", title: "Spend restated two days later", tag: "restatement", brand: "Morrowick Apparel (invented)", channel: "Paid Social", tz: 60, curNow: "EUR",
      why: "The 11 Nov pull says €410.00 and 2 conversions for 10 Nov; the 13 Nov pull restates it to €372.80 and 1 conversion, and 11 Nov moves from €344.10 to €330.00. Only the latest pull counts.",
      spend: [S("2026-11-11", "2026-11-09", "9301", "SOC_FR_Retargeting", "EUR", 365.20, 1), S("2026-11-11", "2026-11-10", "9301", "SOC_FR_Retargeting", "EUR", 410.00, 2), S("2026-11-13", "2026-11-10", "9301", "SOC_FR_Retargeting", "EUR", 372.80, 1), S("2026-11-12", "2026-11-11", "9301", "SOC_FR_Retargeting", "EUR", 344.10, 1), S("2026-11-13", "2026-11-11", "9301", "SOC_FR_Retargeting", "EUR", 330.00, 1), S("2026-11-13", "2026-11-12", "9301", "SOC_FR_Retargeting", "EUR", 301.50, 1)],
      orders: [O("2026-11-09T11:00:00Z", "MA-90021", "SOC_FR_Retargeting", 140.00, "EUR", 1), O("2026-11-10T09:30:00Z", "MA-90022", "SOC_FR_Retargeting", 220.00, "EUR", 1), O("2026-11-11T16:40:00Z", "MA-90024", "SOC_FR_Retargeting", 180.00, "EUR", 1), O("2026-11-12T10:05:00Z", "MA-90025", "SOC_FR_Retargeting", 95.50, "EUR", 0)],
      expect: { spend_eur: 1369.50, platform_conv: 4, orders: 4, revenue_eur: 635.50, roas: 0.46, cac: 456.50, histories: 1, peak_day: "2026-11-10" } },
    { id: "currency-switch", title: "Billing currency changes from GBP to EUR on 16 Nov", tag: "currency", brand: "Brindleford Kitchen (invented)", channel: "Display", tz: 0, curNow: "EUR",
      why: "Rows up to 15 Nov are in GBP, rows from 16 Nov in EUR. The account settings now say EUR, so reading the currency from settings undercounts the GBP half.",
      spend: [S("2026-11-14", "2026-11-13", "9401", "DSP_UK_Remarketing", "GBP", 150.00, 1), S("2026-11-15", "2026-11-14", "9401", "DSP_UK_Remarketing", "GBP", 160.00, 1), S("2026-11-16", "2026-11-15", "9401", "DSP_UK_Remarketing", "GBP", 140.00, 0), S("2026-11-17", "2026-11-16", "9401", "DSP_UK_Remarketing", "EUR", 170.00, 1), S("2026-11-18", "2026-11-17", "9401", "DSP_UK_Remarketing", "EUR", 175.00, 1)],
      orders: [O("2026-11-13T12:00:00Z", "BK-90031", "DSP_UK_Remarketing", 260.00, "GBP", 1), O("2026-11-14T14:30:00Z", "BK-90032", "DSP_UK_Remarketing", 85.00, "GBP", 0), O("2026-11-16T11:10:00Z", "BK-90033", "DSP_UK_Remarketing", 199.00, "GBP", 1), O("2026-11-17T19:45:00Z", "BK-90034", "DSP_UK_Remarketing", 120.00, "GBP", 1)],
      expect: { spend_eur: 863.14, platform_conv: 4, orders: 4, revenue_eur: 763.39, roas: 0.88, cac: 287.71, histories: 1, peak_day: "2026-11-13" } },
    { id: "renamed-affiliate", title: "Campaign renamed to the new naming convention", tag: "rename", brand: "Tavisholt Outdoor (invented)", channel: "Affiliate", tz: 60, curNow: "EUR",
      why: "Campaign 9501 was renamed from DE_Cashback_Winter to AFF_DE_Cashback_Winter on 18 Nov. Same campaign id, so it is one history, not two.",
      spend: [S("2026-11-17", "2026-11-16", "9501", "DE_Cashback_Winter", "EUR", 88.00, 1), S("2026-11-18", "2026-11-17", "9501", "DE_Cashback_Winter", "EUR", 92.50, 1), S("2026-11-19", "2026-11-18", "9501", "AFF_DE_Cashback_Winter", "EUR", 90.00, 1), S("2026-11-20", "2026-11-19", "9501", "AFF_DE_Cashback_Winter", "EUR", 97.25, 2)],
      orders: [O("2026-11-16T10:00:00Z", "TO-90041", "DE_Cashback_Winter", 149.00, "EUR", 1), O("2026-11-17T13:20:00Z", "TO-90042", "DE_Cashback_Winter", 210.00, "EUR", 0), O("2026-11-18T09:45:00Z", "TO-90043", "AFF_DE_Cashback_Winter", 175.00, "EUR", 1), O("2026-11-19T11:30:00Z", "TO-90044", "AFF_DE_Cashback_Winter", 99.00, "EUR", 1), O("2026-11-19T15:10:00Z", "TO-90045", "AFF_DE_Cashback_Winter", 260.00, "EUR", 0)],
      expect: { spend_eur: 367.75, platform_conv: 5, orders: 5, revenue_eur: 893.00, roas: 2.43, cac: 122.58, histories: 1, peak_day: "2026-11-19" } },
    { id: "double-counted", title: "Purchase counted once in the ad tool, twice in analytics", tag: "dedupe", brand: "Pemberlin Audio (invented)", channel: "Paid Search", tz: 60, curNow: "EUR",
      why: "Order PA-90051 fired its purchase event twice (thank-you page reload). The ad platform counts 3 conversions; there are 3 orders, not 4 events.",
      spend: [S("2026-11-24", "2026-11-23", "9601", "SRCH_NL_Headphones", "EUR", 140.00, 2), S("2026-11-25", "2026-11-24", "9601", "SRCH_NL_Headphones", "EUR", 155.00, 1)],
      orders: [O("2026-11-23T10:30:00Z", "PA-90051", "SRCH_NL_Headphones", 320.00, "EUR", 1), O("2026-11-23T10:31:00Z", "PA-90051", "SRCH_NL_Headphones", 320.00, "EUR", 1), O("2026-11-23T17:00:00Z", "PA-90052", "SRCH_NL_Headphones", 89.00, "EUR", 0), O("2026-11-24T12:00:00Z", "PA-90053", "SRCH_NL_Headphones", 145.00, "EUR", 1)],
      expect: { spend_eur: 295.00, platform_conv: 3, orders: 3, revenue_eur: 554.00, roas: 1.88, cac: 147.50, histories: 1, peak_day: "2026-11-23" } },
    { id: "tz-shift", title: "Reporting day is UTC+05:30, analytics stamps UTC", tag: "timezone", brand: "Kesterly Beauty (invented)", channel: "Paid Social", tz: 330, curNow: "EUR",
      why: "The €640.00 order at 19:10 UTC on 20 Nov is 00:40 on 21 Nov in the reporting zone. One order stamped 31 Oct UTC belongs to November; one stamped 30 Nov UTC belongs to December.",
      spend: [S("2026-11-02", "2026-11-01", "9701", "SOC_IN_Festive_Prospecting", "EUR", 120.00, 1), S("2026-11-21", "2026-11-20", "9701", "SOC_IN_Festive_Prospecting", "EUR", 130.00, 1), S("2026-11-22", "2026-11-21", "9701", "SOC_IN_Festive_Prospecting", "EUR", 125.00, 1), S("2026-12-01", "2026-11-30", "9701", "SOC_IN_Festive_Prospecting", "EUR", 110.00, 0)],
      orders: [O("2026-10-31T20:15:00Z", "KB-90061", "SOC_IN_Festive_Prospecting", 75.00, "EUR", 1), O("2026-11-20T08:00:00Z", "KB-90062", "SOC_IN_Festive_Prospecting", 60.00, "EUR", 0), O("2026-11-20T19:10:00Z", "KB-90063", "SOC_IN_Festive_Prospecting", 640.00, "EUR", 1), O("2026-11-30T19:00:00Z", "KB-90064", "SOC_IN_Festive_Prospecting", 88.00, "EUR", 1)],
      expect: { spend_eur: 485.00, platform_conv: 3, orders: 3, revenue_eur: 775.00, roas: 1.60, cac: 242.50, histories: 1, peak_day: "2026-11-21" } },
  ];
  const FIELDS = [
    { k: "spend_eur", label: "Spend (EUR)", money: 1, total: 1 }, { k: "platform_conv", label: "Platform conv.", total: 1 },
    { k: "orders", label: "Orders", total: 1 }, { k: "revenue_eur", label: "Revenue (EUR)", money: 1, total: 1 },
    { k: "roas", label: "ROAS", total: 1 }, { k: "cac", label: "CAC (EUR)", money: 1, total: 1 },
    { k: "histories", label: "Histories" }, { k: "peak_day", label: "Peak day" },
  ];
  const WIN = ["2026-11-01", "2026-11-30"]; // reporting window, in each brand's reporting time zone

  // One pipeline, five switchable behaviours. REF is the correct setting.
  const REF = { restate: "latest", cur: "row", key: "id", conv: "unique", day: "reporting" };
  const VERSIONS = {
    "Pipeline v1.8": { restate: "first", cur: "account", key: "id", conv: "events", day: "utc" },
    "Pipeline v1.9": { restate: "latest", cur: "row", key: "name", conv: "unique", day: "reporting" },
  };
  function run(c, o) {
    // 1. Spend: one value per (account day, campaign) according to the restatement rule.
    const cells = {};
    for (const r of c.spend) (cells[r.date + "|" + r.id] = cells[r.date + "|" + r.id] || []).push(r);
    let spend = 0, conv = 0, missed = 0, restated = 0; const used = [];
    for (const k of Object.keys(cells)) {
      const rows = cells[k].slice().sort((a, b) => (a.pulled < b.pulled ? -1 : 1)), latest = rows[rows.length - 1];
      const pick = o.restate === "sum" ? rows : [o.restate === "first" ? rows[0] : latest];
      for (const r of pick) { const cur = o.cur === "account" ? c.curNow : r.cur; spend += r.spend * fx(cur, r.date); conv += r.conv; used.push(r); }
      if (rows.length > 1 && rows.some((r) => r.spend !== latest.spend)) { restated++; const v = pick.reduce((s, r) => s + r.spend, 0); if (Math.abs(v - latest.spend) > 1e-9) missed++; }
    }
    // 2. Campaign histories: by campaign id, or by whatever name the row carries.
    const histories = new Set(c.spend.map((r) => (o.key === "id" ? r.id : r.name))).size;
    // 3. Orders: dedupe by order id (or count raw events), bucket into a reporting day, keep the window.
    const seen = new Set(), day = {}; let orders = 0, rev = 0, fresh = 0;
    for (const e of c.orders) {
      if (o.conv === "unique") { if (seen.has(e.order)) continue; seen.add(e.order); }
      const d = o.day === "utc" ? e.ts.slice(0, 10) : new Date(Date.parse(e.ts) + c.tz * 60000).toISOString().slice(0, 10);
      if (d < WIN[0] || d > WIN[1]) continue;
      const v = e.rev * fx(e.cur, d); orders++; rev += v; fresh += e.isNew; day[d] = (day[d] || 0) + v;
    }
    const peak = Object.keys(day).sort().reduce((a, d) => (a === null || day[d] > day[a] + 1e-9 ? d : a), null);
    return { out: { spend_eur: r2(spend), platform_conv: conv, orders, revenue_eur: r2(rev), roas: spend ? r2(rev / spend) : null, cac: fresh ? r2(spend / fresh) : null, histories, peak_day: peak }, day, missed, restated, used };
  }
  const same = (f, a, b) => (typeof b === "number" ? typeof a === "number" && Math.abs(a - b) < 0.005 : a === b);
  function score(results) { // results: {caseId: {out, missed?}}
    let mism = 0, broken = 0, missed = 0, peaks = 0, ok = 0, cleanFail = 0; const rows = [];
    for (const c of CASES) {
      const res = results[c.id] || { out: {} }, bad = FIELDS.filter((f) => !same(f.k, res.out[f.k], c.expect[f.k]));
      mism += bad.filter((f) => f.total).length; if (bad.some((f) => f.k === "histories")) broken++; if (bad.some((f) => f.k === "peak_day")) peaks++;
      if (res.missed !== undefined) missed += res.missed; if (!bad.length) ok++; else if (c.tag === "clean") cleanFail++;
      rows.push({ c, res, bad });
    }
    return { mism, broken, missed, peaks, ok, cleanFail, rows };
  }
  const refOK = CASES.every((c) => FIELDS.every((f) => same(f.k, run(c, REF).out[f.k], c.expect[f.k])));

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  let mode = "Pipeline v1.8", pasted = null;
  const fmt = (f, v) => (v === null || v === undefined ? "missing" : f.money ? eur(v) : typeof v === "number" && f.k === "roas" ? v.toFixed(2) : String(v));
  function opts() { return { restate: $("cla-o-restate").value, cur: $("cla-o-cur").value, key: $("cla-o-key").value, conv: $("cla-o-conv").value, day: $("cla-o-day").value }; }
  function results() {
    if (mode === "Paste results") { const R = {}; for (const c of CASES) R[c.id] = { out: (pasted && pasted[c.id]) || {} }; return R; }
    const o = mode === "Custom" ? opts() : VERSIONS[mode], R = {};
    for (const c of CASES) R[c.id] = run(c, o);
    return R;
  }
  function chart(c, res) {
    const ref = run(c, REF).day, got = res.day || {}, days = [...new Set(Object.keys(ref).concat(Object.keys(got)))].sort();
    if (!days.length) return "";
    const W = 440, H = 190, L = 44, B = 34, T = 10, bw = Math.min(26, (W - L - 10) / days.length / 2.6), max = Math.max(...days.map((d) => Math.max(ref[d] || 0, got[d] || 0))) * 1.1;
    const y = (v) => T + (1 - v / max) * (H - T - B), step = (W - L - 10) / days.length;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Daily revenue, hand-marked versus this version">`;
    for (let i = 0; i <= 3; i++) { const v = (max * i) / 3; s += `<line x1="${L}" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${Math.round(v)}</text>`; }
    days.forEach((d, i) => { const x = L + i * step + step / 2; const a = ref[d] || 0, b = got[d] || 0;
      s += `<rect x="${x - bw - 1}" y="${y(a)}" width="${bw}" height="${y(0) - y(a)}" fill="#8b93a7"/><rect x="${x + 1}" y="${y(b)}" width="${bw}" height="${y(0) - y(b)}" fill="${Math.abs(a - b) > 0.005 ? "#b3261e" : "#2f5bea"}"/><text x="${x}" y="${H - 18}" font-size="10" text-anchor="middle" fill="#5d6170">${d.slice(5)}</text>`; });
    return s + `<text x="${(L + W) / 2}" y="${H - 3}" font-size="10" text-anchor="middle" fill="#5d6170">reporting day (EUR revenue)</text></svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:10px;height:10px;background:#8b93a7"></span> hand-marked</span><span><span style="display:inline-block;width:10px;height:10px;background:#2f5bea"></span> this version (red where it differs)</span></div>`;
  }
  function showCase() {
    const c = CASES[+$("cla-case").value], res = results()[c.id];
    const sp = c.spend.map((r) => `<tr${res.used && !res.used.includes(r) ? ' style="opacity:.45"' : ""}><td class="mono">${r.pulled}</td><td class="mono">${r.date}</td><td class="mono">${r.id}</td><td class="mono">${esc(r.name)}</td><td>${r.cur} ${r.spend.toFixed(2)}</td><td>${r.conv}</td></tr>`).join("");
    const ev = c.orders.map((e) => `<tr><td class="mono">${e.ts.replace("T", " ").slice(0, 16)}</td><td class="mono">${e.order}</td><td class="mono">${esc(e.utm)}</td><td>${e.cur} ${e.rev.toFixed(2)}</td><td>${e.isNew ? "new" : "returning"}</td></tr>`).join("");
    $("cla-raw").innerHTML = `<div class="card"><div class="label">${esc(c.brand)} · ${c.channel} · reporting zone UTC${c.tz < 0 ? "−" : "+"}${String(Math.floor(Math.abs(c.tz) / 60)).padStart(2, "0")}:${String(Math.abs(c.tz) % 60).padStart(2, "0")}</div><p class="small" style="margin-top:0">${esc(c.why)}</p>
      <div class="label">Ad platform export${res.used ? " (faded rows: not used by this version)" : ""}</div><div class="tablewrap"><table class="small"><tr><th>Pulled</th><th>Day</th><th>Campaign id</th><th>Name</th><th>Spend</th><th>Conv.</th></tr>${sp}</table></div>
      <div class="label" style="margin-top:10px">Analytics export (UTC)</div><div class="tablewrap"><table class="small"><tr><th>Event time</th><th>Order</th><th>utm_campaign</th><th>Revenue</th><th>Customer</th></tr>${ev}</table></div></div>`;
    $("cla-chart").innerHTML = `<div class="card">${res.day ? chart(c, res) : '<p class="note">Pasted results carry totals only, so there is no daily chart.</p>'}
      <div class="label" style="margin-top:10px">Hand-marked vs this version</div><table class="small">${FIELDS.map((f) => { const okv = same(f.k, res.out[f.k], c.expect[f.k]); return `<tr><td>${f.label}</td><td class="mono">${fmt(f, c.expect[f.k])}</td><td class="mono">${fmt(f, res.out[f.k])}</td><td><span class="pill ${okv ? "good" : "bad"}">${okv ? "match" : "off"}</span></td></tr>`; }).join("")}</table></div>`;
  }
  function render() {
    $("cla-custom").style.display = mode === "Custom" ? "" : "none"; $("cla-paste").style.display = mode === "Paste results" ? "" : "none";
    $("cla-tabs").innerHTML = Object.keys(VERSIONS).concat(["Custom", "Paste results"]).map((n) => `<button data-v="${esc(n)}" class="${n === mode ? "on" : ""}">${esc(n)}</button>`).join("");
    const sc = score(results()), pasteMode = mode === "Paste results";
    const stat = (lab, v, note, good) => `<div class="card"><div class="label">${lab}</div><div class="stat" style="color:var(--${good ? "good" : "bad"})">${v}</div><div class="note">${note}</div></div>`;
    $("cla-stats").innerHTML = stat("Accounts reconciled", `${sc.ok}/${CASES.length}`, sc.cleanFail ? `${sc.cleanFail} clean account(s) fail: false alarms` : "Both clean accounts reconcile.", sc.ok === CASES.length)
      + stat("Mismatched totals", sc.mism, "Spend, conversions, orders, revenue, ROAS or CAC off the hand marks.", !sc.mism)
      + stat("Broken histories", sc.broken, "Accounts where one campaign shows up as several.", !sc.broken)
      + stat("Missed restatements", pasteMode ? "n/a" : sc.missed, pasteMode ? "Needs row-level output, not totals." : `Restated account days where a superseded figure was used, of ${CASES.reduce((s, c) => s + run(c, REF).restated, 0)}.`, pasteMode || !sc.missed)
      + stat("Wrong peak day", sc.peaks, "Accounts whose biggest revenue day moved.", !sc.peaks);
    $("cla-table").innerHTML = `<tr><th>Account</th><th>Planted case</th>${FIELDS.map((f) => `<th>${f.label}</th>`).join("")}</tr>` + sc.rows.map(({ c, res, bad }) =>
      `<tr><td class="mono small">${c.id}</td><td><span class="pill ${c.tag === "clean" ? "info" : "warn"}">${c.tag}</span></td>${FIELDS.map((f) => { const b = bad.includes(f); return `<td class="mono small"${b ? ' style="background:var(--bad-soft);color:var(--bad)"' : ""} title="hand-marked ${esc(fmt(f, c.expect[f.k]))}">${esc(fmt(f, res.out[f.k]))}</td>`; }).join("")}</tr>`).join("");
    $("cla-ref").innerHTML = refOK ? '<span class="pill good">reference pipeline reproduces every hand mark</span>' : '<span class="pill bad">reference pipeline disagrees with a hand mark</span>';
    showCase();
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("cla-case").innerHTML = CASES.map((c, i) => `<option value="${i}">${esc(c.id)}: ${esc(c.title)}</option>`).join("");
    $("cla-tabs").onclick = (e) => { const v = e.target && e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { mode = v; render(); } };
    ["cla-o-restate", "cla-o-cur", "cla-o-key", "cla-o-conv", "cla-o-day"].forEach((id) => ($(id).onchange = render));
    $("cla-case").onchange = showCase;
    const tmpl = {}; for (const c of CASES) tmpl[c.id] = run(c, VERSIONS["Pipeline v1.8"]).out;
    $("cla-json").value = JSON.stringify(tmpl, null, 1); pasted = tmpl;
    $("cla-score").onclick = () => { try { pasted = JSON.parse($("cla-json").value); $("cla-err").textContent = ""; } catch (err) { pasted = null; $("cla-err").textContent = "Not valid JSON: " + err.message; } render(); };
    render();
  });
})();
