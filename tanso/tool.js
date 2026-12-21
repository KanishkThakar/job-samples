/* AI usage billing and margin test set (demo). Seven invented customers of an invented AI product, each with a
   November 2026 usage event stream and hard cases planted on purpose: usage events that arrive twice after a retry,
   a prepaid credit grant that expires in the middle of a long-running job, a plan change on the 15th with graduated
   tiers on both sides, a provider price change for one model during the month, a usage report that failed after its
   entitlement check passed, and plain months that should bill simply. Every stream is marked by hand with its invoice
   lines, credit balance and margin. Each billing release is a set of behaviours; the tool rates every stream with it
   using exact integer arithmetic and reports wrong charges, wrong credit balances and margin errors. Product, plans,
   models, providers, prices and billing rules are invented placeholders. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Money is held in millicents (1/1000 of a cent) so every product below is an exact integer; shown in dollars.
  // One unit = 1,000 tokens. Credits = units x burn weight; plans rate credits.
  const MODELS = {
    "orca-l": { provider: "Provider North", weight: 3, cost: [["2026-11-01 00:00", 1800], ["2026-11-16 00:00", 1400]] },
    "wren-s": { provider: "Provider East", weight: 1, cost: [["2026-11-01 00:00", 600]] },
  };
  const CREDIT_PRICE = 1200; // millicents of revenue per credit burned from a prepaid grant
  const PLANS = {
    Starter: { flat: 2900000, tiers: [[Infinity, 2500]] },
    Growth: { flat: 9900000, tiers: [[1000, 2000], [5000, 1500], [Infinity, 1000]] },
    Scale: { flat: 24900000, tiers: [[4000, 1200], [Infinity, 800]] },
  };
  const P_START = "2026-11-01 00:00", P_END = "2026-12-01 00:00", DAYS = 30;
  const RULES = ["Usage events with the same event id are one event, however many times they arrive.",
    "Credits are drawn in the order events happened, each at its own time; a grant can pay only for usage before its expiry, and what is left at expiry is written off.",
    "On a plan change, flat fees are prorated by days, and usage before and after the change is rated on each plan's own tiers, each starting from zero.",
    "Cost uses the provider price in effect when each event happened.",
    "Work that passed an entitlement check is billed even if its first usage report failed; the report is retried from the outbox.",
    "Revenue for margin is the invoice plus burned prepaid credits at $0.012 a credit; written-off credits are not counted."];

  // Invented customers of the invented product ‘Parlance Desk’. dup: a retried arrival of an event already sent.
  // failed: the usage report failed and the event sits in the outbox. job: part of a long-running job.
  const E = (id, ts, feature, model, units, x) => Object.assign({ id, ts, feature, model, units }, x || {});
  const JOBS = { "J-9310": { start: "2026-11-20 22:00", end: "2026-11-21 01:30" } };
  const CUST = [
    { id: "T1", trap: "plain month", name: "Brindlewick Labs", plans: [["Growth", P_START]], grants: [],
      events: [E("ev-9101", "2026-11-03 10:00", "summarise", "wren-s", 400), E("ev-9102", "2026-11-09 14:20", "draft reply", "wren-s", 900), E("ev-9103", "2026-11-17 09:05", "summarise", "wren-s", 1200), E("ev-9104", "2026-11-26 16:40", "draft reply", "wren-s", 700)],
      exp: { lines: [["Growth platform fee, November", 9900], ["Growth usage, 3,200 credits", 5300]], total: 15200, burned: 0, expired: 0, balance: 0, cost: 1920, revenue: 15200, margin: 13280 } },
    { id: "T2", trap: "retried events", name: "Corvane Hollow", plans: [["Starter", P_START]], grants: [],
      events: [E("ev-9201", "2026-11-04 08:00", "summarise", "wren-s", 300), E("ev-9201", "2026-11-04 08:00", "summarise", "wren-s", 300, { dup: "arrived again 08:02 after a timeout" }),
        E("ev-9203", "2026-11-12 11:30", "draft reply", "wren-s", 200), E("ev-9204", "2026-11-12 11:30", "draft reply", "wren-s", 200),
        E("ev-9205", "2026-11-20 19:15", "agent run", "orca-l", 100), E("ev-9205", "2026-11-20 19:15", "agent run", "orca-l", 100, { dup: "arrived again 19:16 after a retry" })],
      exp: { lines: [["Starter platform fee, November", 2900], ["Starter usage, 1,000 credits", 2500]], total: 5400, burned: 0, expired: 0, balance: 0, cost: 560, revenue: 5400, margin: 4840 } },
    { id: "T3", trap: "credits expire mid-job", name: "Fallowmere Studio", plans: [["Growth", P_START]], grants: [{ id: "G-9301", credits: 2000, at: "2026-11-01 00:00", expires: "2026-11-21 00:00" }],
      events: [E("ev-9301", "2026-11-05 10:00", "summarise", "wren-s", 600), E("ev-9302", "2026-11-12 15:00", "draft reply", "wren-s", 800),
        E("ev-9303", "2026-11-20 22:00", "agent run", "wren-s", 200, { job: "J-9310" }), E("ev-9304", "2026-11-20 23:00", "agent run", "wren-s", 200, { job: "J-9310" }),
        E("ev-9305", "2026-11-21 00:30", "agent run", "wren-s", 200, { job: "J-9310" }), E("ev-9306", "2026-11-21 01:30", "agent run", "wren-s", 200, { job: "J-9310" }),
        E("ev-9307", "2026-11-25 09:00", "summarise", "wren-s", 1000)],
      exp: { lines: [["Growth platform fee, November", 9900], ["Credits from grant G-9301, 1,800 credits", 0], ["Growth usage, 1,400 credits", 2600]], total: 12500, burned: 1800, expired: 200, balance: 0, cost: 1920, revenue: 14660, margin: 12740 } },
    { id: "T4", trap: "plan change on the 15th", name: "Gildenrow Partners", plans: [["Growth", P_START], ["Scale", "2026-11-15 00:00"]], grants: [],
      events: [E("ev-9401", "2026-11-04 12:00", "summarise", "wren-s", 1200), E("ev-9402", "2026-11-10 09:30", "draft reply", "wren-s", 1800), E("ev-9403", "2026-11-16 18:00", "summarise", "wren-s", 2500),
        E("ev-9404", "2026-11-22 07:45", "draft reply", "wren-s", 2000), E("ev-9405", "2026-11-28 13:10", "summarise", "wren-s", 1500)],
      exp: { lines: [["Growth platform fee, 1 to 14 Nov (14/30)", 4620], ["Growth usage, 3,000 credits", 5000], ["Scale platform fee, 15 to 30 Nov (16/30)", 13280], ["Scale usage, 6,000 credits", 6400]], total: 29300, burned: 0, expired: 0, balance: 0, cost: 5400, revenue: 29300, margin: 23900 } },
    { id: "T5", trap: "provider price change", name: "Ivenrook Analytics", plans: [["Growth", P_START]], grants: [],
      events: [E("ev-9501", "2026-11-06 11:00", "agent run", "orca-l", 300), E("ev-9502", "2026-11-13 15:40", "summarise", "orca-l", 200), E("ev-9503", "2026-11-18 10:20", "agent run", "orca-l", 400), E("ev-9504", "2026-11-27 17:55", "agent run", "orca-l", 100)],
      exp: { lines: [["Growth platform fee, November", 9900], ["Growth usage, 3,000 credits", 5000]], total: 14900, burned: 0, expired: 0, balance: 0, cost: 1600, revenue: 14900, margin: 13300 } },
    { id: "T6", trap: "failed usage report", name: "Juneberry Works", plans: [["Starter", P_START]], grants: [],
      events: [E("ev-9601", "2026-11-08 09:15", "summarise", "wren-s", 400), E("ev-9602", "2026-11-19 13:02", "agent run", "orca-l", 150, { failed: "entitlement check passed 13:02:10; usage report timed out 13:02:41; held in outbox" }), E("ev-9603", "2026-11-24 16:30", "draft reply", "wren-s", 250)],
      exp: { lines: [["Starter platform fee, November", 2900], ["Starter usage, 1,100 credits", 2750]], total: 5650, burned: 0, expired: 0, balance: 0, cost: 600, revenue: 5650, margin: 5050 } },
    { id: "T7", trap: "plain month", name: "Kelderby Supply", plans: [["Starter", P_START]], grants: [],
      events: [E("ev-9701", "2026-11-02 08:40", "summarise", "wren-s", 500), E("ev-9702", "2026-11-21 14:00", "agent run", "orca-l", 50), E("ev-9703", "2026-11-29 10:10", "draft reply", "wren-s", 350)],
      exp: { lines: [["Starter platform fee, November", 2900], ["Starter usage, 1,000 credits", 2500]], total: 5400, burned: 0, expired: 0, balance: 0, cost: 580, revenue: 5400, margin: 4820 } },
  ];

  // Billing releases: behaviours. Custom lets you pick each one.
  const OPTIONS = {
    dedupe: [["none", "count every arrival"], ["content", "merge events with the same time, feature, model and units"], ["id", "merge events with the same event id"]],
    credits: [["jobstart", "draw a whole job at its start time"], ["jobend", "draw a whole job at its end time"], ["event", "draw each event at its own time"]],
    plan: [["endplan", "whole month on the plan held at month end"], ["carry", "split, new tiers continue the old count"], ["split", "split, each plan's tiers from zero"]],
    cost: [["monthend", "provider price at month end"], ["event", "provider price when the event happened"]],
    failed: [["drop", "drop failed usage reports"], ["retry", "retry failed reports from the outbox"]],
  };
  const LABEL = { dedupe: "Retried events", credits: "Credit draw time", plan: "Plan change", cost: "Model cost", failed: "Failed usage reports" };
  const VERSIONS = {
    "Release A": { dedupe: "none", credits: "jobstart", plan: "endplan", cost: "event", failed: "drop" },
    "Release B": { dedupe: "content", credits: "event", plan: "split", cost: "monthend", failed: "retry" },
  };
  const custom = Object.assign({}, VERSIONS["Release A"]);

  const n0 = (v) => v.toLocaleString("en-US");
  const priceAt = (m, t) => MODELS[m].cost.filter((c) => c[0] <= t).slice(-1)[0][1];
  const dayOf = (ts) => Number(ts.slice(8, 10));
  function tiered(tiers, from, qty) { // millicents for credits (from, from + qty] on a ladder
    let total = 0, lo = 0;
    for (const [upTo, p] of tiers) { const a = Math.max(lo, from), b = Math.min(upTo, from + qty); if (b > a) total += (b - a) * p; lo = upTo; }
    return total;
  }
  function bill(C, cfg) {
    // 1. Which events count.
    let evs = C.events.filter((e) => cfg.failed === "retry" || !e.failed);
    if (cfg.dedupe !== "none") { const seen = new Set(); evs = evs.filter((e) => { const k = cfg.dedupe === "id" ? e.id : [e.ts, e.feature, e.model, e.units].join("|"); if (seen.has(k)) return false; seen.add(k); return true; }); }
    evs = evs.map((e, i) => ({ e, i, cr: e.units * MODELS[e.model].weight, drawAt: e.job && cfg.credits !== "event" ? JOBS[e.job][cfg.credits === "jobstart" ? "start" : "end"] : e.ts }));
    // 2. Credits, drawn in draw-time order; grants expire at their expiry.
    const grants = C.grants.map((g) => ({ g, bal: g.credits, open: true })), tx = [];
    C.grants.forEach((g) => tx.push([g.at, `grant ${g.id}`, g.credits]));
    const expire = (t) => grants.forEach((G) => { if (G.open && G.g.expires <= t) { G.open = false; if (G.bal) tx.push([G.g.expires, `expired ${G.g.id}`, -G.bal]); G.expired = G.bal; G.bal = 0; } });
    [...evs].sort((a, b) => (a.drawAt < b.drawAt ? -1 : a.drawAt > b.drawAt ? 1 : a.i - b.i)).forEach((x) => {
      expire(x.drawAt); x.billed = x.cr;
      for (const G of grants) if (G.open && G.bal && x.billed) { const d = Math.min(G.bal, x.billed); G.bal -= d; x.billed -= d; tx.push([x.drawAt, `${x.e.id} drew`, -d]); }
    });
    expire(P_END);
    const burned = evs.reduce((t, x) => t + x.cr - x.billed, 0), expired = grants.reduce((t, G) => t + (G.expired || 0), 0), balance = grants.reduce((t, G) => t + G.bal, 0);
    // 3. Invoice lines.
    const lines = [], segs = C.plans.map(([p, from], k) => ({ p, from, to: k + 1 < C.plans.length ? C.plans[k + 1][1] : P_END }));
    const segOf = (ts) => segs.find((s) => s.from <= ts && ts < s.to);
    const one = cfg.plan === "endplan" || segs.length === 1;
    const useSegs = one ? [{ p: segs[segs.length - 1].p, from: P_START, to: P_END }] : segs;
    let counted = 0;
    useSegs.forEach((s) => {
      const d0 = dayOf(s.from), d1 = s.to === P_END ? DAYS + 1 : dayOf(s.to), days = d1 - d0, P = PLANS[s.p];
      const whole = days === DAYS;
      lines.push([whole ? `${s.p} platform fee, November` : `${s.p} platform fee, ${d0} to ${d1 - 1} Nov (${days}/${DAYS})`, (P.flat * days) / DAYS / 1000]);
      if (C.grants.length && s === useSegs[0]) lines.push([`Credits from grant ${C.grants.map((g) => g.id).join(", ")}, ${n0(burned)} credits`, 0]);
      const q = evs.filter((x) => one || segOf(x.e.ts) === s).reduce((t, x) => t + x.billed, 0), from = cfg.plan === "carry" ? counted : 0;
      lines.push([`${s.p} usage, ${n0(q)} credits${from ? ` (tiers counted from ${n0(from)})` : ""}`, tiered(P.tiers, from, q) / 1000]);
      counted += q;
    });
    const total = lines.reduce((t, l) => t + l[1], 0);
    // 4. Cost, revenue, margin.
    const costOf = (x) => (x.e.units * priceAt(x.e.model, cfg.cost === "event" ? x.e.ts : P_END)) / 1000;
    const cost = evs.reduce((t, x) => t + costOf(x), 0), revenue = total + (burned * CREDIT_PRICE) / 1000;
    return { evs, lines, total, burned, expired, balance, cost, revenue, margin: revenue - cost, tx, costOf };
  }
  function scoreAll(cfg) {
    const res = CUST.map((C) => {
      const b = bill(C, cfg), x = C.exp;
      const charge = b.total !== x.total, bal = b.burned !== x.burned || b.expired !== x.expired || b.balance !== x.balance, marg = b.cost !== x.cost || b.margin !== x.margin;
      return { C, b, charge, bal, marg, ok: !charge && !bal && !marg };
    });
    const n = (f) => res.filter(f).length;
    return { res, charge: n((r) => r.charge), bal: n((r) => r.bal), marg: n((r) => r.marg), passed: n((r) => r.ok),
      billed: res.reduce((t, r) => t + r.b.total, 0), billedExp: CUST.reduce((t, C) => t + C.exp.total, 0) };
  }

  // Rendering.
  let ver = "Release A", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const usd = (c) => (c < 0 ? "-" : "") + "$" + (Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = (m, r) => (r ? ((100 * m) / r).toFixed(1) + "%" : "none");
  function chart(A) {
    const max = Math.max(...A.res.map((r) => Math.max(r.b.margin, r.C.exp.margin))), w = 92, h = 130;
    const bars = A.res.map((r, i) => { const x = 8 + i * w, he = (90 * r.C.exp.margin) / max, hg = (90 * r.b.margin) / max;
      return `<rect x="${x}" y="${100 - he}" width="26" height="${he}" fill="#c9c6bb"/><rect x="${x + 29}" y="${100 - hg}" width="26" height="${hg}" fill="${r.b.margin === r.C.exp.margin ? "var(--good)" : "var(--bad)"}"/><text x="${x + 28}" y="114" font-size="10" text-anchor="middle" fill="#5d6170">${r.C.id}</text><text x="${x + 28}" y="126" font-size="9" text-anchor="middle" fill="#5d6170">${usd(r.b.margin - r.C.exp.margin).replace("$0.00", "same")}</text>`; }).join("");
    return `<svg viewBox="0 0 ${16 + A.res.length * w} ${h}" width="100%" style="max-width:${16 + A.res.length * w}px" role="img" aria-label="Margin by customer, hand-marked and this release">${bars}</svg><div class="note small">Grey: hand-marked margin. Coloured: this release. Second line: difference.</div>`;
  }
  function byDim(A, key) {
    const rows = {};
    A.res.forEach((r) => {
      const usageRev = r.b.lines.filter((l) => !/platform fee/.test(l[0])).reduce((t, l) => t + l[1], 0) + (r.b.burned * CREDIT_PRICE) / 1000, crAll = r.b.evs.reduce((t, x) => t + x.cr, 0);
      r.b.evs.forEach((x) => { const k = key === "model" ? x.e.model : x.e.feature; rows[k] = rows[k] || { cr: 0, rev: 0, cost: 0 };
        rows[k].cr += x.cr; rows[k].cost += r.b.costOf(x); rows[k].rev += crAll ? (usageRev * x.cr) / crAll : 0; });
    });
    return `<div class="tablewrap"><table><thead><tr><th>${key}</th><th>Credits</th><th>Usage revenue</th><th>Cost</th><th>Margin</th></tr></thead><tbody>${Object.entries(rows).map(([k, v]) =>
      `<tr><td class="small mono">${esc(k)}${key === "model" ? `<div class="note">${MODELS[k].provider}</div>` : ""}</td><td class="small mono">${n0(v.cr)}</td><td class="small mono">${usd(Math.round(v.rev))}</td><td class="small mono">${usd(v.cost)}</td><td class="small mono">${usd(Math.round(v.rev) - v.cost)} (${pct(Math.round(v.rev) - v.cost, Math.round(v.rev))})</td></tr>`).join("")}</tbody></table></div>`;
  }
  function render() {
    $("tnz-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("tnz-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), base = ver === "Release A" ? null : scoreAll(VERSIONS["Release A"]);
    const stat = (v, l, tone) => `<div class="card"><div class="stat" style="color:var(--${tone})">${v}</div><div class="small note">${l}</div></div>`;
    $("tnz-stats").innerHTML = stat(`${A.passed}<small> / ${CUST.length}</small>`, "customers billed exactly right", A.passed === CUST.length ? "good" : "warn")
      + stat(A.charge, A.charge === 1 ? "wrong invoice total" : "wrong invoice totals", A.charge ? "bad" : "good") + stat(A.bal, A.bal === 1 ? "wrong credit balance" : "wrong credit balances", A.bal ? "bad" : "good")
      + stat(A.marg, A.marg === 1 ? "margin error" : "margin errors", A.marg ? "bad" : "good");
    $("tnz-reg").innerHTML = (base ? (() => { const fixed = A.res.filter((r, i) => r.ok && !base.res[i].ok).map((r) => r.C.id), broke = A.res.filter((r, i) => !r.ok && base.res[i].ok).map((r) => r.C.id);
      return `Against Release A: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>. `; })() : "Release A is the baseline. ")
      + `Invoiced across all customers: <b>${usd(A.billed)}</b> against a hand-marked <b>${usd(A.billedExp)}</b>.`;
    $("tnz-chart").innerHTML = `<div class="label">Margin by customer</div>${chart(A)}`;
    $("tnz-dims").innerHTML = `<div class="label">By model, this release</div>${byDim(A, "model")}<div class="label" style="margin-top:12px">By feature, this release</div>${byDim(A, "feature")}<p class="note small" style="margin:6px 0 0">Usage revenue is split across events in proportion to credits; platform fees are left out of these two tables.</p>`;
    $("tnz-cust").innerHTML = A.res.filter((r) => !onlyBad || !r.ok).map((r) => {
      const C = r.C, b = r.b, x = C.exp;
      const pills = [r.charge ? `<span class="pill bad">wrong charge ${usd(b.total - x.total)}</span>` : "", r.bal ? '<span class="pill bad">wrong credit balance</span>' : "", r.marg ? `<span class="pill bad">margin error ${usd(b.margin - x.margin)}</span>` : "", r.ok ? '<span class="pill good">matches hand-marked</span>' : ""].join(" ");
      const ev = C.events.map((e) => { const used = b.evs.find((y) => y.e === e); return `<tr><td class="small mono">${esc(e.id)}</td><td class="small mono">${esc(e.ts)}</td><td class="small">${esc(e.feature)}</td><td class="small mono">${esc(e.model)}</td><td class="small mono">${n0(e.units)}</td><td class="small mono">${n0(e.units * MODELS[e.model].weight)}</td><td class="small">${used ? '<span class="pill good">counted</span>' : '<span class="pill warn">not counted</span>'}${e.dup ? ` <span class="note">${esc(e.dup)}</span>` : ""}${e.failed ? ` <span class="note">${esc(e.failed)}</span>` : ""}${e.job ? ` <span class="note">job ${e.job}</span>` : ""}</td></tr>`; }).join("");
      const lineTbl = (L) => `<table><tbody>${L.map((l) => `<tr><td class="small">${esc(l[0])}</td><td class="small mono" style="text-align:right">${usd(l[1])}</td></tr>`).join("")}<tr><td class="small"><b>Total</b></td><td class="small mono" style="text-align:right"><b>${usd(L.reduce((t, l) => t + l[1], 0))}</b></td></tr></tbody></table>`;
      const tx = C.grants.length ? `<details style="margin-top:8px"><summary class="small">Credit transaction history, this release</summary><div class="tablewrap"><table><tbody>${b.tx.map((t) => `<tr><td class="small mono">${esc(t[0])}</td><td class="small">${esc(t[1])}</td><td class="small mono">${t[2] > 0 ? "+" : ""}${n0(t[2])}</td></tr>`).join("")}</tbody></table></div></details>` : "";
      const fig = (lab, got, exp, f, fx) => `<tr><td class="small">${lab}</td><td class="small mono">${f(got)}</td><td class="small mono">${(fx || f)(exp)}</td><td>${got === exp ? '<span class="pill good">ok</span>' : '<span class="pill bad">differs</span>'}</td></tr>`;
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.name)}</b><span><span class="pill info">${C.trap}</span> ${pills}</span></div>
        <div class="meta">Plan: ${C.plans.map((p) => `${p[0]} from ${p[1].slice(0, 10)}`).join(", then ")}${C.grants.map((g) => ` · grant ${g.id}: ${n0(g.credits)} credits, expires ${g.expires}`).join("")}${C.events.some((e) => e.job) ? ` · job J-9310 runs ${JOBS["J-9310"].start} to ${JOBS["J-9310"].end}` : ""}</div>
        <details style="margin-top:6px"><summary class="small">Usage events as received (${C.events.length})</summary><div class="tablewrap"><table><thead><tr><th>Event id</th><th>Happened (UTC)</th><th>Feature</th><th>Model</th><th>Units</th><th>Credits</th><th>This release</th></tr></thead><tbody>${ev}</tbody></table></div></details>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Invoice, this release</div><div class="tablewrap">${lineTbl(b.lines)}</div></div><div><div class="label">Invoice, hand-marked</div><div class="tablewrap">${lineTbl(x.lines.map((l) => [l[0], l[1]]))}</div></div></div>
        <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Figure</th><th>This release</th><th>Hand-marked</th><th></th></tr></thead><tbody>
        ${C.grants.length ? fig("Credits burned", b.burned, x.burned, n0) + fig("Credits written off at expiry", b.expired, x.expired, n0) + fig("Credit balance at month end", b.balance, x.balance, n0) : ""}
        ${fig("Model cost", b.cost, x.cost, usd)}${fig("Revenue", b.revenue, x.revenue, usd)}${fig("Margin", b.margin, x.margin, (v) => usd(v) + " (" + pct(v, b.revenue) + ")", (v) => usd(v) + " (" + pct(v, x.revenue) + ")")}</tbody></table></div>${tx}</div>`;
    }).join("") || '<p class="note">Every customer is billed exactly right by this release.</p>';
  }
  function renderStatic() {
    $("tnz-custom").innerHTML = `<div class="label">Build your own billing release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="tnz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const tierTxt = (t) => t.map(([u, p], i) => `${i ? "above " + n0(t[i - 1][0]) : "first " + (u === Infinity ? "credit onward" : n0(u))}${i && u !== Infinity ? " up to " + n0(u) : ""}: $${(p / 100000).toFixed(3)}`).join("; ");
    $("tnz-setup").innerHTML = `<div class="label">Invented plans, models and rules</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${Object.entries(PLANS).map(([k, P]) => `<li><b>${k}</b>: ${usd(P.flat / 1000)} a month, then per credit ${P.tiers.length === 1 ? "$" + (P.tiers[0][1] / 100000).toFixed(3) : tierTxt(P.tiers)}</li>`).join("")}
      ${Object.entries(MODELS).map(([k, M]) => `<li><span class="mono">${k}</span> (${M.provider}): ${M.weight} ${M.weight === 1 ? "credit" : "credits"} per 1,000 tokens; cost ${M.cost.map((c) => "$" + (c[1] / 100000).toFixed(3) + " per 1,000 tokens from " + c[0].slice(0, 10)).join(", ")}</li>`).join("")}</ul>
      <ol class="small" style="margin:8px 0 0;padding-left:18px">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ol><p class="note" style="margin:8px 0 0">Simplified placeholder billing rules for this sample, not a billing or accounting standard.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("tnz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("tnz-filter").onchange = () => { onlyBad = $("tnz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("tnz-c-" + k).onchange = () => { custom[k] = $("tnz-c-" + k).value; render(); }));
    render();
  });
})();
