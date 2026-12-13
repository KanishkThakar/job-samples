/* Commission calculation tests (demo). A sample plan, CRM deals, territory history and billing cancellations for one
   quarter, covering a mid-quarter accelerator, a split deal, clawbacks at the 90-day edge, a ramped quota and two reps
   who swap territories. A reference engine computes the expected payout per rep and month, line by line; any payout
   run is recomputed against it and every difference is traced to the deals behind it. Reps, customers, amounts and
   the plan are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DAY = 86400000, d = (s) => Date.parse(s + "T00:00:00Z"), days = (a, b) => Math.round((d(b) - d(a)) / DAY);
  const MONTHS = ["Oct", "Nov", "Dec"], monthOf = (s) => ["Sep", "Oct", "Nov", "Dec"][+s.slice(5, 7) - 9];
  const Q_START = "2026-10-01", Q_END = "2026-12-31", Q_DAYS = days(Q_START, Q_END) + 1;
  const PLAN = { base: 0.10, accel: 0.15, clawDays: 90 };
  const TERR_QUOTA = { East: 300000, West: 360000, North: 240000, Central: 300000 };
  const REPS = { R91: { name: "R91 (East)", ramp: 1 }, R92: { name: "R92 (North, then West)", ramp: 1 }, R93: { name: "R93 (West, then North)", ramp: 1 }, R94: { name: "R94 (Central, new hire)", ramp: 0.5 } };
  // Who owned each territory, by date. R92 and R93 swap on 2026-11-16.
  const TERR = { East: [["R91", Q_START, Q_END]], Central: [["R94", Q_START, Q_END]], West: [["R93", Q_START, "2026-11-15"], ["R92", "2026-11-16", Q_END]], North: [["R92", Q_START, "2026-11-15"], ["R93", "2026-11-16", Q_END]] };
  const ownerAt = (terr, day) => TERR[terr].find(([, a, b]) => day >= a && day <= b)[0];
  // CRM deals (ACV in USD). `owner` is the CRM owner field; `split` is a credit split recorded on the deal.
  const D = (id, close, terr, acv, owner, customer, split) => ({ id, close, terr, acv, owner, customer, split });
  const DEALS = [
    D("D9001", "2026-10-03", "East", 80000, "R91", "Qorventa Labs"),
    D("D9002", "2026-10-08", "East", 60000, "R91", "Zelquor Freight"),
    D("D9003", "2026-10-14", "West", 90000, "R93", "Brindavex Health"),
    D("D9004", "2026-10-21", "North", 70000, "R92", "Tullimor Foods"),
    D("D9005", "2026-10-27", "Central", 45000, "R94", "Oskarune Retail"),
    D("D9006", "2026-11-04", "East", 120000, "R91", "Vemquist Energy", [["R91", 0.6], ["R94", 0.4]]),
    D("D9007", "2026-11-10", "West", 110000, "R93", "Xandrel Mobility"),
    D("D9008", "2026-11-12", "North", 50000, "R92", "Pruvanta Bank"),
    D("D9009", "2026-11-19", "East", 110000, "R91", "Klevorin Media"),
    D("D9010", "2026-11-20", "West", 65000, "R93", "Druzelle Clinics"),
    D("D9011", "2026-11-24", "North", 85000, "R93", "Ymbrava Logistics"),
    D("D9012", "2026-12-03", "Central", 60000, "R94", "Quillaro Schools"),
    D("D9013", "2026-12-09", "West", 140000, "R92", "Hezmora Foods"),
    D("D9014", "2026-12-15", "North", 40000, "R93", "Fendrix Water"),
    D("D9015", "2026-12-18", "East", 30000, "R91", "Gorvanta Travel"),
    D("D9016", "2026-12-22", "Central", 25000, "R94", "Wexlora Studio"),
  ];
  // Commission already paid last quarter on two deals that churn this quarter.
  const PRIOR = [{ rep: "R91", month: "Sep", deal: "P8801", close: "2026-09-10", customer: "Nexquara Apps", amount: 5000 }, { rep: "R93", month: "Sep", deal: "P8802", close: "2026-09-05", customer: "Lumzeva Games", amount: 4000 }];
  // Billing: subscriptions cancelled this quarter.
  const CANCEL = [{ deal: "D9002", date: "2026-12-02" }, { deal: "P8802", date: "2026-12-08" }, { deal: "P8801", date: "2026-12-09" }];
  const closeOf = (id) => (DEALS.find((x) => x.id === id) || PRIOR.find((x) => x.deal === id)).close;

  function quota(rep, o) {
    if (o.noProrate) { const t = Object.keys(TERR).find((k) => TERR[k][0][0] === rep && TERR[k][0][1] === Q_START); return TERR_QUOTA[t] * REPS[rep].ramp; }
    let q = 0; for (const [t, segs] of Object.entries(TERR)) for (const [r, a, b] of segs) if (r === rep) q += TERR_QUOTA[t] * (days(a, b) + 1) / Q_DAYS;
    return Math.round(q * REPS[rep].ramp);
  }
  // The engine. With no options it is the reference; options reproduce bugs seen in the two synthetic runs.
  function engine(o) {
    o = o || {}; const lines = PRIOR.map((p) => ({ rep: p.rep, month: p.month, deal: p.deal, credit: null, amount: p.amount, note: "paid last quarter" }));
    const att = {}, q = {}; Object.keys(REPS).forEach((r) => { att[r] = 0; q[r] = quota(r, o); });
    const events = DEALS.map((x) => ({ kind: "deal", day: x.close, x })).concat(CANCEL.map((c) => ({ kind: "cancel", day: c.date, c }))).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
    for (const ev of events) {
      if (ev.kind === "deal") {
        const x = ev.x; let shares = x.split && !o.noSplit ? x.split : x.split ? [[x.split[0][0], 1]] : [[o.crmOwner ? x.owner : ownerAt(x.terr, x.close), 1]];
        for (const [rep, sh] of shares) {
          const c = x.acv * sh, m = monthOf(x.close), before = att[rep]; att[rep] += c;
          const below = Math.max(0, Math.min(c, q[rep] - before)), above = c - below;
          if (o.retro && before < q[rep] && att[rep] >= q[rep]) {
            lines.push({ rep, month: m, deal: x.id, credit: c, amount: c * PLAN.accel, note: `crosses quota; whole deal at ${PLAN.accel * 100}%` });
            lines.push({ rep, month: m, deal: "retro", credit: null, amount: before * (PLAN.accel - PLAN.base), note: `top-up on $${before.toLocaleString("en-US")} earlier credit` });
          } else if (o.retro && before >= q[rep]) lines.push({ rep, month: m, deal: x.id, credit: c, amount: c * PLAN.accel, note: `above quota at ${PLAN.accel * 100}%` });
          else lines.push({ rep, month: m, deal: x.id, credit: c, amount: below * PLAN.base + above * PLAN.accel, note: above && below ? `$${below.toLocaleString("en-US")} at ${PLAN.base * 100}%, $${above.toLocaleString("en-US")} at ${PLAN.accel * 100}% (crosses quota)` : above ? `above quota at ${PLAN.accel * 100}%` : `${sh < 1 ? Math.round(sh * 100) + "% split, " : ""}at ${PLAN.base * 100}%` });
        }
      } else {
        const c = ev.c, age = days(closeOf(c.deal), c.date), inside = o.exclusive ? age < PLAN.clawDays : age <= PLAN.clawDays;
        if (!inside) continue;
        const paid = {}; lines.filter((l) => l.deal === c.deal).forEach((l) => (paid[l.rep] = (paid[l.rep] || 0) + l.amount));
        Object.entries(paid).forEach(([rep, amt]) => lines.push({ rep, month: monthOf(c.date), deal: c.deal, credit: null, amount: -amt, note: `clawback: cancelled ${age} days after close` }));
      }
    }
    const pay = {}; Object.keys(REPS).forEach((r) => (pay[r] = Object.fromEntries(MONTHS.map((m) => [m, 0]))));
    lines.filter((l) => MONTHS.includes(l.month)).forEach((l) => (pay[l.rep][l.month] += l.amount));
    Object.values(pay).forEach((p) => MONTHS.forEach((m) => (p[m] = Math.round(p[m] * 100) / 100)));
    return { pay, lines, q, att };
  }
  const REF = engine();
  const RUNS = {
    "Payout run A (synthetic)": engine({ retro: true, noSplit: true, crmOwner: true, noProrate: true }),
    "Payout run B (synthetic)": engine({ exclusive: true }),
  };
  const money = (v) => (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function compare(pay) {
    const cells = []; Object.keys(REPS).forEach((r) => MONTHS.forEach((m) => { const e = REF.pay[r][m], g = pay[r] && typeof pay[r][m] === "number" ? pay[r][m] : NaN; cells.push({ r, m, e, g, diff: isNaN(g) ? NaN : Math.round((g - e) * 100) / 100 }); }));
    const bad = cells.filter((c) => isNaN(c.diff) || Math.abs(c.diff) >= 0.01);
    return { cells, bad, net: cells.reduce((s, c) => s + (isNaN(c.diff) ? 0 : c.diff), 0), gross: bad.reduce((s, c) => s + (isNaN(c.diff) ? 0 : Math.abs(c.diff)), 0) };
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id); const names = Object.keys(RUNS); let cur = names[0], cell = null;
    $("pa-data").innerHTML = `<div class="small" style="margin-bottom:8px"><b>Plan (invented):</b> ${PLAN.base * 100}% of credited ACV up to the quarterly quota, ${PLAN.accel * 100}% on the part above it (a deal that crosses quota is split at the line). A deal's credit goes to whoever owned the territory on the close date, or to the split on the deal. Quotas are prorated by days in each territory; a new hire's first quarter is at ${REPS.R94.ramp * 100}%. If billing shows the subscription cancelled within ${PLAN.clawDays} days of close (inclusive), the commission paid on it is reversed in the month of cancellation.</div>
      <div class="grid2"><div class="tablewrap"><table><tr><th>Rep</th><th>Quota</th><th>Credited</th></tr>${Object.keys(REPS).map((r) => `<tr><td>${esc(REPS[r].name)}</td><td class="mono">${money(REF.q[r])}</td><td class="mono">${money(REF.att[r])}</td></tr>`).join("")}</table></div>
      <div class="tablewrap"><table><tr><th>Territory</th><th>Owner by date</th></tr>${Object.entries(TERR).map(([t, s]) => `<tr><td>${t} <span class="note">${money(TERR_QUOTA[t])}</span></td><td class="small">${s.map(([r, a, b]) => `${r} ${a.slice(5)} to ${b.slice(5)}`).join("; ")}</td></tr>`).join("")}</table></div></div>
      <div class="tablewrap" style="margin-top:10px;max-height:300px"><table><tr><th>Deal</th><th>Close</th><th>Customer</th><th>Territory</th><th>ACV</th><th>CRM owner</th><th>Split</th><th>Billing</th></tr>${DEALS.map((x) => { const c = CANCEL.find((k) => k.deal === x.id); return `<tr><td class="mono">${x.id}</td><td class="mono small">${x.close}</td><td class="small">${esc(x.customer)}</td><td>${x.terr}</td><td class="mono">${money(x.acv)}</td><td>${x.owner}</td><td class="small">${x.split ? x.split.map(([r, s]) => `${r} ${s * 100}%`).join(", ") : ""}</td><td class="small">${c ? `cancelled ${c.date}` : "active"}</td></tr>`; }).join("")}${PRIOR.map((p) => { const c = CANCEL.find((k) => k.deal === p.deal); return `<tr><td class="mono">${p.deal}</td><td class="mono small">${p.close}</td><td class="small">${esc(p.customer)}</td><td colspan="4" class="small note">last quarter; ${p.rep} was paid ${money(p.amount)}</td><td class="small">cancelled ${c.date} (${days(p.close, c.date)} days)</td></tr>`; }).join("")}</table></div>`;
    const tabs = $("pa-tabs");
    const drawTabs = () => (tabs.innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join(""));
    const ledger = () => {
      if (!cell || !RUNS[cur]) { $("pa-ledger").innerHTML = cell ? '<p class="note small">Line-by-line tracing needs the run\'s ledger; pasted totals are compared per cell only.</p>' : ""; return; }
      const [r, m] = cell, key = (l) => `${l.deal}|${l.note.startsWith("clawback") ? "claw" : "pay"}`;
      const E = REF.lines.filter((l) => l.rep === r && l.month === m), G = RUNS[cur].lines.filter((l) => l.rep === r && l.month === m);
      const keys = [...new Set(E.map(key).concat(G.map(key)))];
      $("pa-ledger").innerHTML = `<div class="card" style="margin-top:14px"><div class="label">${r}, ${m}: expected lines against ${esc(cur)}</div><div class="tablewrap" style="border:0"><table><tr><th>Line</th><th>Expected</th><th>Run</th><th>Difference</th></tr>${keys.map((k) => { const e = E.filter((l) => key(l) === k), g = G.filter((l) => key(l) === k), se = e.reduce((s, l) => s + l.amount, 0), sg = g.reduce((s, l) => s + l.amount, 0), df = Math.round((sg - se) * 100) / 100;
        return `<tr><td><span class="mono">${esc(k.split("|")[0])}</span></td><td class="small">${e.length ? `${money(se)}<br><span class="note">${esc(e.map((l) => l.note).join("; "))}</span>` : '<span class="note">none</span>'}</td><td class="small">${g.length ? `${money(sg)}<br><span class="note">${esc(g.map((l) => l.note).join("; "))}</span>` : '<span class="note">none</span>'}</td><td class="mono">${Math.abs(df) >= 0.01 ? `<span class="pill bad">${df > 0 ? "+" : ""}${money(df)}</span>` : '<span class="pill good">same</span>'}</td></tr>`; }).join("")}</table></div></div>`;
    };
    const run = () => {
      let pay; try { pay = JSON.parse($("pa-ta").value); } catch (e) { $("pa-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const s = compare(pay);
      if (!cell && s.bad.length) cell = [s.bad[0].r, s.bad[0].m];
      $("pa-out").innerHTML = `<div class="grid3" style="margin-top:14px"><div class="card"><div class="label">Rep-months that differ</div><div class="stat" style="color:${s.bad.length ? "var(--bad)" : "var(--good)"}">${s.bad.length}/${s.cells.length}</div></div>
        <div class="card"><div class="label">Net over or under payment</div><div class="stat">${money(Math.round(s.net * 100) / 100)}</div><div class="note">${money(Math.round(s.gross * 100) / 100)} of differences in total, before netting.</div></div>
        <div class="card"><div class="label">Expected quarter total</div><div class="stat">${money(s.cells.reduce((a, c) => a + c.e, 0))}</div><div class="note">From the reference engine, all four reps.</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Rep</th>${MONTHS.map((m) => `<th>${m}: expected</th><th>${m}: run</th>`).join("")}</tr>${Object.keys(REPS).map((r) => `<tr><td>${esc(REPS[r].name)}</td>${MONTHS.map((m) => { const c = s.cells.find((x) => x.r === r && x.m === m), bad = isNaN(c.diff) || Math.abs(c.diff) >= 0.01;
          return `<td class="mono small">${money(c.e)}</td><td class="mono small" data-n="${r}|${m}" style="cursor:pointer;${bad ? "background:var(--bad-soft)" : ""}${cell && cell[0] === r && cell[1] === m ? ";outline:2px solid var(--accent)" : ""}">${isNaN(c.g) ? "missing" : money(c.g)}${bad && !isNaN(c.diff) ? `<br><span style="color:var(--bad)">${c.diff > 0 ? "+" : ""}${money(c.diff)}</span>` : ""}</td>`; }).join("")}</tr>`).join("")}</table></div><div class="note small" style="margin-top:6px">Click a run cell to trace it to deals.</div>`;
      ledger();
    };
    $("pa-out").onclick = (e) => { const t = e.target.closest && e.target.closest("td[data-n]"); if (!t) return; cell = t.dataset.n.split("|"); run(); };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (!b) return; cur = b.dataset.n; cell = null; $("pa-ta").value = JSON.stringify(cur === "Paste my own" ? REF.pay : RUNS[cur].pay); drawTabs(); run(); };
    $("pa-go").onclick = () => { cell = null; run(); };
    drawTabs(); $("pa-ta").value = JSON.stringify(RUNS[cur].pay); run();
  });
})();
