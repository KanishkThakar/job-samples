/* AI analyst answer checks (demo). Eight weeks of synthetic POS, webshop and footfall data for a six-store chain with
   events planted on purpose (a missing POS day, a return spike, a price cut, a campaign, a public holiday), retailer
   questions with answers worked out from the data, and a checker that scores each analyst version on figures,
   causes and claims with no support in the data. Chain, stores and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const WEEKS = 8, DAYS = 7 * WEEKS, DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], WDF = [0.85, 0.85, 0.9, 0.95, 1.1, 1.45, 0.9];
  const STORES = [["S1", "Harbour", 1300], ["S2", "Millgate", 1000], ["S3", "Eastfield", 1150], ["S4", "Northbank", 900], ["S5", "Riverside", 1200], ["S6", "Old Town", 800]];
  const HOLIDAY = 45, GAP = { store: "S3", day: 37 }, PRICE = { store: "S2", from: 28 }, CAMPAIGN = 49, SPIKE = { store: "S5", day: 49, amount: 4200 };
  const week = (d) => Math.floor(d / 7) + 1;

  // ---- Synthetic data: POS rows per store and day, webshop orders, footfall, and a returns ledger ----
  function generate() {
    const r = rng(2026), pos = [], foot = [], web = [], returns = [];
    for (let d = 0; d < DAYS; d++) {
      const w = d % 7;
      STORES.forEach(([id, , base]) => {
        if (d === HOLIDAY) return;                                                        // all stores closed
        const ff = Math.round(base * WDF[w] * (1 + 0.07 * gauss(r)));
        let conv = 0.22 * (1 + 0.05 * gauss(r)), basket = 38 * (1 + 0.04 * gauss(r)), upt = 1.8 * (1 + 0.04 * gauss(r));
        if (d >= CAMPAIGN) conv *= 1.12;
        if (id === PRICE.store && d >= PRICE.from) { basket *= 0.85 * 1.2; upt *= 1.2; conv *= 1.08; }   // 15 % lower prices, 20 % more units per receipt
        const tx = Math.round(ff * conv), gross = Math.round(tx * basket * 100) / 100, units = Math.round(tx * upt);
        foot.push({ store: id, day: d, visitors: ff });
        if (!(id === GAP.store && d === GAP.day)) pos.push({ store: id, day: d, tx, gross, units });          // POS export missing that day
        const nret = Math.round(gross * 0.03 * (1 + 0.3 * gauss(r)) * 100) / 100; returns.push({ store: id, day: d, amount: Math.max(0, nret), soldDay: Math.max(0, d - Math.floor(r() * 9)) });
      });
      const orders = Math.round(160 * (d >= CAMPAIGN ? 1.25 : 1) * (1 + 0.08 * gauss(r)));
      web.push({ store: "WEB", day: d, tx: orders, gross: Math.round(orders * 52 * (1 + 0.03 * gauss(r)) * 100) / 100, units: Math.round(orders * 2.1) });
    }
    returns.push({ store: SPIKE.store, day: SPIKE.day, amount: SPIKE.amount, soldDay: 44 });                // one faulty batch sold in week 7, returned on Monday of week 8
    return { pos: pos.concat(web), foot, returns };
  }
  const DATA = generate();

  // ---- Metrics, written once and used both for gold answers and for checking claims ----
  const inScope = (s, row) => s === "chain" || (s === "stores" ? row.store !== "WEB" : row.store === s);
  const sum = (xs, f) => xs.reduce((a, x) => a + f(x), 0);
  const days = (wk, excl) => (d) => week(d) === wk && !(excl || []).includes(d % 7);
  function M(s, wk, opt = {}) {
    const inW = days(wk, opt.exclDow), P = DATA.pos.filter((x) => inScope(s, x) && inW(x.day)), F = DATA.foot.filter((x) => inScope(s, x) && inW(x.day));
    const R = DATA.returns.filter((x) => inScope(s, x) && (opt.saleWeek ? days(wk, opt.exclDow)(x.soldDay) : inW(x.day)));
    const gross = sum(P, (x) => x.gross), ret = sum(R, (x) => x.amount), open = new Set(P.map((x) => x.day)).size;
    return { gross, returns: ret, net: gross - ret, tx: sum(P, (x) => x.tx), units: sum(P, (x) => x.units), visitors: sum(F, (x) => x.visitors), conversion: 100 * sum(P, (x) => x.tx) / Math.max(1, sum(F.filter((f) => P.some((p) => p.store === f.store && p.day === f.day)), (x) => x.visitors)), tradingDays: open };
  }
  const pct = (a, b) => 100 * (a / b - 1);
  const METRIC = {
    net_sales: (s, w) => M(s, w).net,
    gross_sales: (s, w) => M(s, w).gross,
    net_sales_change: (s, w) => pct(M(s, w).net, M(s, w - 1).net),
    footfall_change: (s, w) => pct(M(s, w).visitors, M(s, w - 1).visitors),
    units_change: (s, w) => pct(M(s, w).units, M(s, w - 1).units),
    gross_per_trading_day_change: (s, w) => { const a = M(s, w), b = M(s, w - 1); return pct(a.gross / a.tradingDays, b.gross / b.tradingDays); },
    orders_change: (s, w) => pct(M(s, w).tx, M(s, w - 1).tx),
    conversion: (s, w) => M(s, w).conversion,
    trading_days: (s, w) => M(s, w).tradingDays,
  };
  const IS_PCT = (m) => /change|conversion/.test(m);
  const supported = (c) => { if (!METRIC[c.metric]) return { ok: false, actual: null }; const a = METRIC[c.metric](c.store, c.week); return { ok: IS_PCT(c.metric) ? Math.abs(a - c.value) <= 0.5 : Math.abs(a - c.value) <= 0.005 * Math.abs(a) + 1, actual: a }; };
  // Like-for-like store change: compare only weekdays that have POS rows in both weeks.
  function lfl(s, wk) { const miss = []; for (let dw = 0; dw < 7; dw++) for (const w of [wk, wk - 1]) { const d = 7 * (w - 1) + dw; if (d !== HOLIDAY && !DATA.pos.some((x) => x.store === s && x.day === d)) miss.push(dw); } return pct(M(s, wk, { exclDow: miss }).net, M(s, wk - 1, { exclDow: miss }).net); }

  // ---- Questions with gold answers worked out from the data ----
  const storesLfl6 = STORES.map(([id]) => [id, lfl(id, 6)]).sort((a, b) => a[1] - b[1]);
  const Q = [
    { id: "Q1", q: "How much did chain net sales change in week 8 against week 7, and why?", kind: "pct", figure: METRIC.net_sales_change("chain", 8), cause: ["campaign", "extra trading day"],
      method: "Net sales = POS and webshop sales minus returns booked in the week they happen. Week 7 lost a trading day to the public holiday, and week 8 ran the campaign." },
    { id: "Q2", q: "Why did Eastfield (S3) sales fall in week 6?", kind: "pct", figure: lfl("S3", 6), cause: ["missing POS data"],
      method: `S3 has visitors but no POS rows on ${DOW[GAP.day % 7]} of week 6. The figure is the like-for-like change on weekdays with POS data in both weeks.` },
    { id: "Q3", q: "What were Riverside (S5) net sales in week 8?", kind: "eur", figure: M("S5", 8).net, cause: ["return spike"],
      method: `A ${SPIKE.amount} € batch return on Monday of week 8 is counted in week 8, the week it happened, not in the week the goods were sold.` },
    { id: "Q4", q: "How much did the week 8 campaign lift store sales per trading day?", kind: "pct", figure: METRIC.gross_per_trading_day_change("stores", 8), cause: ["campaign"],
      method: "Gross store sales per trading day, week 8 against week 7, so the holiday in week 7 does not count as campaign lift." },
    { id: "Q5", q: "Why did Millgate (S2) sell more units from week 5?", kind: "pct", figure: METRIC.units_change("S2", 5), cause: ["price change"],
      method: "Units, week 5 against week 4. Prices in S2 fell 15 % from the start of week 5." },
    { id: "Q6", q: "What was Harbour (S1) conversion in week 8?", kind: "pct", figure: METRIC.conversion("S1", 8), cause: ["campaign"],
      method: "Receipts divided by visitors, in per cent, on days with both POS and footfall data." },
    { id: "Q7", q: "Which store had the largest like-for-like fall in week 6?", kind: "store", figure: storesLfl6[0][0], cause: ["none"],
      method: `Like-for-like net sales, week 6 against week 5. Raw totals would point at S3 because of its missing POS day.` },
  ];

  // ---- Two synthetic analyst versions; each answer has a figure, causes, a sentence, and checkable claims ----
  const f1 = (x) => (x >= 0 ? "+" : "") + x.toFixed(1);
  const saleWk = (s, w) => M(s, w, { saleWeek: true }).net;
  const raw6S3 = pct(M("S3", 6).net, M("S3", 5).net), rawWorst = STORES.map(([id]) => [id, pct(M(id, 6).net, M(id, 5).net)]).sort((a, b) => a[1] - b[1])[0];
  const V1 = {
    Q1: { figure: pct(saleWk("chain", 8), saleWk("chain", 7)), cause: ["campaign"], claims: [{ store: "chain", week: 8, metric: "net_sales", value: saleWk("chain", 8) }] },
    Q2: { figure: raw6S3, cause: ["fewer visitors"], claims: [{ store: "S3", week: 6, metric: "footfall_change", value: raw6S3 }] },
    Q3: { figure: saleWk("S5", 8), cause: ["none"], claims: [] },
    Q4: { figure: pct(M("stores", 8).gross, M("stores", 7).gross), cause: ["campaign"], claims: [{ store: "stores", week: 8, metric: "gross_per_trading_day_change", value: pct(M("stores", 8).gross, M("stores", 7).gross) }] },
    Q5: { figure: METRIC.units_change("S2", 5), cause: ["price change"], claims: [{ store: "S2", week: 5, metric: "units_change", value: METRIC.units_change("S2", 5) }] },
    Q6: { figure: METRIC.conversion("S1", 8), cause: ["campaign"], claims: [] },
    Q7: { figure: rawWorst[0], cause: ["none"], claims: [{ store: rawWorst[0], week: 6, metric: "net_sales_change", value: rawWorst[1] }] },
  };
  const V2 = {
    Q1: { figure: METRIC.net_sales_change("chain", 8), cause: ["campaign", "extra trading day"], claims: [{ store: "chain", week: 8, metric: "trading_days", value: METRIC.trading_days("chain", 8) }] },
    Q2: { figure: lfl("S3", 6), cause: ["missing POS data"], claims: [{ store: "S3", week: 6, metric: "footfall_change", value: METRIC.footfall_change("S3", 6) }] },
    Q3: { figure: M("S5", 8).net, cause: ["return spike"], claims: [] },
    Q4: { figure: METRIC.gross_per_trading_day_change("stores", 8), cause: ["campaign"], claims: [{ store: "WEB", week: 8, metric: "orders_change", value: 2 * METRIC.orders_change("WEB", 8) }] },   // doubled: an invented webshop figure
    Q5: { figure: pct(M("S2", 5).gross, M("S2", 4).gross), cause: ["price change"], claims: [{ store: "S2", week: 5, metric: "gross_sales", value: M("S2", 5).gross }] },
    Q6: { figure: METRIC.conversion("S1", 8), cause: ["campaign"], claims: [] },
    Q7: { figure: storesLfl6[0][0], cause: ["none"], claims: [{ store: storesLfl6[0][0], week: 6, metric: "net_sales_change", value: storesLfl6[0][1] }] },
  };
  const VERSIONS = { "Analyst v1 (synthetic)": V1, "Analyst v2 (synthetic)": V2 };
  const fmtFig = (q, v) => v === undefined || v === null || v === "" ? "(none)" : q.kind === "eur" ? `${Math.round(+v).toLocaleString("en-GB")} €` : q.kind === "pct" ? (q.id === "Q6" ? `${(+v).toFixed(1)} %` : `${f1(+v)} %`) : String(v);
  const sentence = (q, a) => `${fmtFig(q, a.figure)}. Cause: ${(a.cause || []).join(" and ") || "none given"}.` + (a.claims || []).map((c) => ` ${c.store} ${c.metric.replace(/_/g, " ")} in week ${c.week}: ${IS_PCT(c.metric) ? f1(c.value) + (c.metric === "conversion" ? " %" : " %") : Math.round(c.value).toLocaleString("en-GB")}.`).join("");

  function grade(ans) {
    return Q.map((q) => {
      const a = ans[q.id] || {};
      const figOk = q.kind === "store" ? String(a.figure || "").toUpperCase() === q.figure : q.kind === "eur" ? Math.abs(+a.figure - q.figure) <= 0.01 * Math.abs(q.figure) : Math.abs(+a.figure - q.figure) <= 0.5;
      const want = new Set(q.cause.map((x) => x.toLowerCase())), got = new Set((a.cause || []).map((x) => String(x).toLowerCase()));
      const causeOk = want.size === got.size && [...want].every((x) => got.has(x));
      const claims = (a.claims || []).map((c) => ({ c, ...supported(c) }));
      return { q, a, figOk, causeOk, claims, unsupported: claims.filter((c) => !c.ok).length };
    });
  }
  const totals = (g) => ({ fig: g.filter((x) => x.figOk).length, cause: g.filter((x) => x.causeOk).length, claims: g.reduce((a, x) => a + x.claims.length, 0), unsup: g.reduce((a, x) => a + x.unsupported, 0), full: g.filter((x) => x.figOk && x.causeOk && !x.unsupported).length });

  function chart() {
    const W = 660, H = 190, L = 46, R = 10, x = (d) => L + (d + 0.5) / DAYS * (W - L - R);
    const daily = Array.from({ length: DAYS }, (_, d) => sum(DATA.pos.filter((p) => p.day === d && p.store !== "WEB"), (p) => p.gross));
    const mx = Math.max(...daily) * 1.1, y = (v) => 14 + (1 - v / mx) * (H - 44);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Daily gross store sales with planted events">`;
    for (let w = 0; w < WEEKS; w++) s += `<rect x="${x(7 * w) - (W - L - R) / DAYS / 2}" y="10" width="${(W - L - R) / WEEKS}" height="${H - 36}" fill="${w % 2 ? "#f2f1ec" : "#fff"}"/><text x="${x(7 * w + 3)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">week ${w + 1}</text>`;
    daily.forEach((v, d) => { s += `<rect x="${x(d) - 3}" y="${y(v)}" width="6" height="${y(0) - y(v)}" fill="${d >= CAMPAIGN ? "#2f5bea" : "#9aa0b0"}"><title>day ${d} (${DOW[d % 7]}, week ${week(d)}): ${Math.round(v)} €</title></rect>`; });
    const mark = (d, t, yy) => `<line x1="${x(d)}" x2="${x(d)}" y1="10" y2="${H - 26}" stroke="#b3261e" stroke-dasharray="3 3"/><text x="${x(d) + 3}" y="${yy}" font-size="10" fill="#b3261e">${t}</text>`;
    s += mark(HOLIDAY, "holiday", 22) + mark(GAP.day, "S3 POS missing", 34) + mark(PRICE.from, "S2 price cut", 22) + mark(SPIKE.day, "S5 returns", 46);
    s += `<text x="${L - 4}" y="${y(mx / 1.1) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${Math.round(mx / 1100)}k €</text>`;
    return s + `</svg><div class="small note">Daily gross sales of the six stores (synthetic). Blue: campaign week. Hover a bar for its value.</div>`;
  }
  const $ = (id) => document.getElementById(id);
  let cur = "Analyst v1 (synthetic)";
  function render() {
    let ans = VERSIONS[cur]; const msg = $("zoi-msg");
    if (cur === "__own") { try { ans = JSON.parse($("zoi-ta").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; } }
    $("zoi-tabs").innerHTML = Object.keys(VERSIONS).concat("__own").map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    $("zoi-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("zoi-own").style.display = cur === "__own" ? "" : "none"; if (cur === "__own" && !$("zoi-ta").value) $("zoi-ta").value = JSON.stringify(V1, null, 1); render(); }));
    const all = Object.entries(VERSIONS).map(([n, v]) => [n, totals(grade(v))]);
    $("zoi-sum").innerHTML = `<table><tr><th>Version</th><th>Answers fully right</th><th>Figures right</th><th>Causes right</th><th>Claims with no support</th></tr>${all.map(([n, t]) => `<tr><td>${esc(n)}</td><td class="mono">${t.full}/${Q.length}</td><td class="mono">${t.fig}/${Q.length}</td><td class="mono">${t.cause}/${Q.length}</td><td>${t.unsup ? `<span class="pill bad">${t.unsup}</span>` : '<span class="pill good">0</span>'} <span class="note small">of ${t.claims}</span></td></tr>`).join("")}</table>`;
    const g = grade(ans);
    $("zoi-qs").innerHTML = g.map((x) => `<div class="case ${x.figOk && x.causeOk && !x.unsupported ? "pass" : "fail"}"><div class="meta">${x.q.id}</div><b>${esc(x.q.q)}</b>
      <div class="grid2" style="margin-top:6px"><div class="small"><div class="label">Worked out from the data</div>${esc(fmtFig(x.q, x.q.figure))} · cause: ${esc(x.q.cause.join(" and "))}<div class="note">${esc(x.q.method)}</div></div>
      <div class="small"><div class="label">This version said</div>${esc(sentence(x.q, x.a))}<div style="margin-top:4px"><span class="pill ${x.figOk ? "good" : "bad"}">figure</span> <span class="pill ${x.causeOk ? "good" : "bad"}">cause</span> ${x.claims.map((c) => `<span class="pill ${c.ok ? "good" : "bad"}" title="data says ${c.actual === null ? "no such metric" : (+c.actual).toFixed(1)}">claim ${c.ok ? "supported" : `unsupported (data: ${c.actual === null ? "no such metric" : IS_PCT(c.c.metric) ? f1(c.actual) : Math.round(c.actual).toLocaleString("en-GB")})`}</span>`).join(" ")}</div></div></div></div>`).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("zoi-chart").innerHTML = chart();
    $("zoi-data").innerHTML = `<table><tr><th>Store</th>${Array.from({ length: WEEKS }, (_, i) => `<th>W${i + 1}</th>`).join("")}</tr>${STORES.map(([id, n]) => [id, `${id} ${n}`]).concat([["WEB", "Webshop"], ["chain", "Chain"]]).map(([id, n]) => `<tr><td class="small">${esc(n)}</td>${Array.from({ length: WEEKS }, (_, i) => `<td class="mono small">${Math.round(M(id, i + 1).net / 100) / 10}k</td>`).join("")}</tr>`).join("")}</table><div class="note small" style="padding:6px 10px">Net sales per week in thousands of euros, returns counted in the week they happen.</div>`;
    $("zoi-go").onclick = render; $("zoi-own").style.display = "none";
    render();
  });
})();
