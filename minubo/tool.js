/* Metric answer test set (demo). A synthetic shop (orders July to September 2027 in Germany and Austria, three
   channels, vouchers, shipping fees, returns that arrive up to 25 days later), an example definition set for net
   revenue, return rate and contribution margins (DB I, DB II), business questions answered from those definitions,
   and a checker that tells a wrong number from an answer that skipped a definition (VAT, returns, discounts,
   return month, costs). Products, orders and costs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const VAT = { DE: 0.19, AT: 0.2 };
  const SHIP_FEE = 4.95, FREE_FROM = 50, SHIP_COST = { DE: 5.2, AT: 7.8 }, HANDLING = 6.5, PAY_FEE = 0.019, COMMISSION = 0.15;
  const PRODUCTS = [
    ["Trail runner", "Shoes", 119.9, 46], ["Leather sneaker", "Shoes", 89.9, 31], ["Rain boot", "Shoes", 69.9, 22], ["Sandal", "Shoes", 49.9, 15],
    ["Merino sweater", "Apparel", 79.9, 24], ["Denim jacket", "Apparel", 99.9, 33], ["Linen shirt", "Apparel", 49.9, 14], ["Basic tee 3-pack", "Apparel", 29.9, 8],
    ["Canvas tote", "Accessories", 24.9, 6], ["Wool beanie", "Accessories", 19.9, 4.5], ["Leather belt", "Accessories", 39.9, 10], ["Sunglasses", "Accessories", 59.9, 12],
  ].map(([name, cat, price, cost], i) => ({ sku: "SKU-9" + String(i + 1).padStart(2, "0"), name, cat, price, cost }));
  const RETURN_P = { Shoes: 0.34, Apparel: 0.26, Accessories: 0.07 };
  const day = (n) => { const d = new Date(Date.UTC(2027, 6, 1)); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  function shop() {
    const r = rng(9091), orders = [];
    for (let i = 0; i < 640; i++) {
      const country = r() < 0.72 ? "DE" : "AT", channel = r() < 0.55 ? "web" : r() < 0.6 ? "app" : "marketplace";
      const n = 1 + Math.floor(r() * r() * 3.2), voucher = r() < 0.3 ? (r() < 0.6 ? 0.1 : 0.2) : 0, od = Math.floor(92 * r());
      const lines = [...Array(n)].map(() => { const p = PRODUCTS[Math.floor(r() * PRODUCTS.length)], ret = r() < RETURN_P[p.cat]; return { sku: p.sku, cat: p.cat, price: p.price, cost: p.cost, returned: ret, retDay: ret ? od + 5 + Math.floor(21 * r()) : null }; });
      const after = lines.reduce((a, l) => a + l.price * (1 - voucher), 0);
      orders.push({ id: "9" + String(100001 + i), date: day(od), country, channel, voucher, ship: after < FREE_FROM ? SHIP_FEE : 0, lines: lines.map((l) => ({ ...l, retDate: l.returned ? day(l.retDay) : null })) });
    }
    return orders.sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  const ORDERS = shop();
  const month = (d) => d.slice(0, 7);
  const Q3 = ["2027-07", "2027-08", "2027-09"];
  // ---- the definitions; `o` switches one rule off to produce the number an agent gets when it ignores it ----
  function parts(f, o) {
    o = o || {}; const inScope = (ord) => (!f.country || ord.country === f.country) && (!f.channel || ord.channel === f.channel), months = f.months;
    const P = { gross: 0, disc: 0, ret: 0, vat: 0, net: 0, cogs: 0, ship: 0, handling: 0, pay: 0, comm: 0, orders: 0, lines: 0, retLines: 0, afterAll: 0 };
    for (const ord of ORDERS) {
      if (!inScope(ord)) continue;
      const v = VAT[ord.country], saleIn = months.includes(month(ord.date));
      const lines = ord.lines.filter((l) => !f.cat || l.cat === f.cat);
      let anyRet = false;
      for (const l of lines) {
        const g = l.price, d = o.noDiscounts ? 0 : g * ord.voucher, after = g - d;
        const retCounted = l.returned && !o.noReturns && (o.returnMonth ? months.includes(month(l.retDate)) : saleIn);
        if (saleIn) { P.gross += g; P.disc += d; P.afterAll += o.rateBeforeDiscount ? g : after; P.lines++; P.cogs += o.cogsAllUnits || !l.returned || o.noReturns ? l.cost : 0; }
        if (retCounted) { P.ret += after; P.retLines++; }
        if (saleIn && l.returned) anyRet = true;
        const netLine = (saleIn ? after : 0) - (retCounted ? after : 0);
        P.net += o.vatIncluded ? netLine : netLine / (1 + v); P.vat += netLine - netLine / (1 + v);
        if (ord.channel === "marketplace" && saleIn && !o.noCommission) P.comm += COMMISSION * (after - (l.returned && !o.noReturns ? after : 0));
      }
      if (saleIn && lines.length) {
        P.orders++;
        if (o.withShippingFees) P.net += o.vatIncluded ? ord.ship : ord.ship / (1 + v);
        if (!f.cat) { P.ship += o.noShipCost ? 0 : SHIP_COST[ord.country]; if (anyRet && !o.noHandling && !o.noReturns) P.handling += HANDLING; if (ord.channel !== "marketplace") P.pay += PAY_FEE * (ord.lines.reduce((a, l) => a + l.price * (1 - ord.voucher), 0) + ord.ship); }
      }
    }
    P.db1 = P.net - P.cogs; P.db2 = P.db1 - P.ship - P.handling - P.pay - P.comm;
    return P;
  }
  const METRICS = {
    net: { label: "Net revenue (EUR)", f: (P) => P.net, unit: "EUR" },
    rate: { label: "Return rate, by value (%)", f: (P, o) => (o && o.countBased ? (100 * P.retLines) / P.lines : (100 * P.ret) / P.afterAll), unit: "%" },
    aov: { label: "Average order value, net (EUR)", f: (P) => P.net / P.orders, unit: "EUR" },
    db1: { label: "DB I (EUR)", f: (P) => P.db1, unit: "EUR" },
    db2: { label: "DB II (EUR)", f: (P) => P.db2, unit: "EUR" },
    db2pct: { label: "DB II margin (% of net revenue)", f: (P) => (100 * P.db2) / P.net, unit: "%" },
  };
  const QUESTIONS = [
    { id: "Q1", q: "What was net revenue in August 2027?", m: "net", f: { months: ["2027-08"] } },
    { id: "Q2", q: "What was net revenue from Austria in Q3?", m: "net", f: { months: Q3, country: "AT" } },
    { id: "Q3", q: "What was the return rate for Shoes in Q3?", m: "rate", f: { months: Q3, cat: "Shoes" } },
    { id: "Q4", q: "What was the average order value in July?", m: "aov", f: { months: ["2027-07"] } },
    { id: "Q5", q: "What was DB I for Apparel in Q3?", m: "db1", f: { months: Q3, cat: "Apparel" } },
    { id: "Q6", q: "What was DB II for the marketplace channel in September?", m: "db2", f: { months: ["2027-09"], channel: "marketplace" } },
    { id: "Q7", q: "What was the DB II margin for Q3 as a whole?", m: "db2pct", f: { months: Q3 } },
    { id: "Q8", q: "What was net revenue in September 2027?", m: "net", f: { months: ["2027-09"] } },
  ];
  const VARIANTS = [
    ["VAT left in", { vatIncluded: true }], ["returns not deducted", { noReturns: true }], ["discounts not deducted", { noDiscounts: true }], ["shipping fees counted as revenue", { withShippingFees: true }],
    ["returns booked in the month they arrived", { returnMonth: true }], ["counted returned items, not value", { countBased: true }], ["rate taken before discounts", { rateBeforeDiscount: true }],
    ["COGS of returned items deducted", { cogsAllUnits: true }], ["return handling cost left out", { noHandling: true }], ["marketplace commission left out", { noCommission: true }], ["outbound shipping cost left out", { noShipCost: true }],
  ];
  const r2 = (x) => Math.round(x * 100) / 100;
  const answer = (Q, o) => r2(METRICS[Q.m].f(parts(Q.f, o), o));
  const GOLD = Object.fromEntries(QUESTIONS.map((Q) => [Q.id, answer(Q)]));
  const tolOf = (Q) => (METRICS[Q.m].unit === "%" ? 0.05 : Math.max(0.5, Math.abs(GOLD[Q.id]) * 0.0005));
  function diagnose(Q, got) {
    const g = GOLD[Q.id], tol = tolOf(Q), x = typeof got === "number" ? got : parseFloat(String(got == null ? "" : got).replace(/[^0-9.\-]/g, ""));
    if (isNaN(x)) return { verdict: "no number", cls: "bad" };
    if (Math.abs(x - g) <= tol) return { verdict: "right", cls: "good" };
    for (const [name, o] of VARIANTS) { const v = answer(Q, o); if (Math.abs(v - g) > tol && Math.abs(x - v) <= tol) return { verdict: "ignored a definition: " + name, cls: "warn", variant: name }; }
    return { verdict: `wrong number (off by ${r2(x - g)})`, cls: "bad" };
  }
  // ---- synthetic agent releases ----
  const rel = (spec) => Object.fromEntries(QUESTIONS.map((Q) => { const s = spec[Q.id]; return [Q.id, s === undefined ? GOLD[Q.id] : typeof s === "number" ? r2(GOLD[Q.id] * s) : answer(Q, s)]; }));
  const RELEASES = {
    "Metrics agent v1 (synthetic)": rel({ Q1: { noReturns: true }, Q3: { countBased: true }, Q4: { vatIncluded: true }, Q5: { cogsAllUnits: true }, Q6: { noCommission: true } }),
    "Metrics agent v2 (synthetic)": rel({ Q5: 1.07, Q8: { returnMonth: true } }),
  };
  // ---- UI ----
  const $ = (id) => document.getElementById(id); let cur = "Metrics agent v2 (synthetic)";
  const fmt = (Q, v) => (METRICS[Q.m].unit === "%" ? v.toFixed(2) + "%" : "EUR " + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  function waterfall() {
    const P = parts({ months: Q3 }), steps = [["Gross sales", P.gross, "total"], ["Discounts", -P.disc], ["Returns", -P.ret], ["VAT", -P.vat], ["Net revenue", P.net, "total"], ["COGS", -P.cogs], ["DB I", P.db1, "total"], ["Shipping", -P.ship], ["Return handling", -P.handling], ["Payment fees", -P.pay], ["Commission", -P.comm], ["DB II", P.db2, "total"]];
    const W = 680, H = 250, L = 56, B = 46, T = 14, bw = (W - L - 10) / steps.length, max = P.gross * 1.05, y = (v) => T + (1 - v / max) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Q3 bridge from gross sales to DB II">`, run = 0;
    for (let i = 0; i <= 4; i++) { const v = (max * i) / 4; s += `<line x1="${L}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="10.5" text-anchor="end" fill="#5d6170">${Math.round(v / 1000)}k</text>`; }
    steps.forEach(([name, v, kind], i) => { const x = L + i * bw + 4; let top, bot; if (kind) { top = v; bot = 0; run = v; } else { top = run; bot = run + v; run = bot; }
      s += `<rect x="${x.toFixed(1)}" y="${y(Math.max(top, bot)).toFixed(1)}" width="${(bw - 8).toFixed(1)}" height="${Math.max(1, y(Math.min(top, bot)) - y(Math.max(top, bot))).toFixed(1)}" fill="${kind ? "#2f5bea" : "#c08a2c"}"/><text x="${(x + (bw - 8) / 2).toFixed(1)}" y="${(y(Math.max(top, bot)) - 4).toFixed(1)}" font-size="10" text-anchor="middle" fill="#33363f">${(Math.abs(v) / 1000).toFixed(1)}k</text><text x="${(x + (bw - 8) / 2).toFixed(1)}" y="${H - 28}" font-size="10" text-anchor="middle" fill="#5d6170">${name.split(" ")[0]}</text>${name.includes(" ") ? `<text x="${(x + (bw - 8) / 2).toFixed(1)}" y="${H - 16}" font-size="10" text-anchor="middle" fill="#5d6170">${name.split(" ").slice(1).join(" ")}</text>` : ""}`; });
    return s + "</svg>";
  }
  function tabs() {
    $("mn-tabs").innerHTML = Object.keys(RELEASES).concat("Paste my own").map((k) => `<button class="${k === cur ? "on" : ""}" data-k="${esc(k)}">${esc(k)}</button>`).join("");
    $("mn-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.k; $("mn-json").value = JSON.stringify(cur === "Paste my own" ? Object.fromEntries(QUESTIONS.map((Q) => [Q.id, null])) : RELEASES[cur], null, 1); tabs(); score(); }));
  }
  function score() {
    let a; try { a = JSON.parse($("mn-json").value); $("mn-msg").textContent = ""; } catch (e) { $("mn-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const rows = QUESTIONS.map((Q) => ({ Q, got: a[Q.id], d: diagnose(Q, a[Q.id]) })), ok = rows.filter((r) => r.d.verdict === "right").length, ign = rows.filter((r) => r.d.variant).length;
    $("mn-out").innerHTML = `<div class="grid3" style="margin:12px 0"><div class="card"><div class="label">Answers right</div><div class="stat">${ok}/${rows.length}</div></div><div class="card"><div class="label">Ignored a definition</div><div class="stat" style="color:${ign ? "var(--warn)" : "var(--good)"}">${ign}</div><div class="note">The number matches the same question computed with one rule skipped.</div></div><div class="card"><div class="label">Other wrong numbers</div><div class="stat" style="color:${rows.length - ok - ign ? "var(--bad)" : "var(--good)"}">${rows.length - ok - ign}</div></div></div>
      <div class="tablewrap"><table><tr><th>Question</th><th>From the definitions</th><th>This release</th><th>Check</th></tr>${rows.map(({ Q, got, d }) => `<tr><td class="small"><b>${Q.id}</b> ${esc(Q.q)}</td><td class="mono small">${fmt(Q, GOLD[Q.id])}</td><td class="mono small">${typeof got === "number" ? fmt(Q, got) : esc(got == null ? "(none)" : got)}</td><td><span class="pill ${d.cls}">${esc(d.verdict)}</span></td></tr>`).join("")}</table></div>`;
  }
  function csv() { const h = "order_id,date,country,channel,voucher,shipping_fee,sku,category,list_price_gross,unit_cost_net,returned,return_date"; return [h].concat(ORDERS.flatMap((o) => o.lines.map((l) => [o.id, o.date, o.country, o.channel, o.voucher, o.ship, l.sku, l.cat, l.price, l.cost, l.returned, l.retDate || ""].join(",")))).join("\n"); }
  window.addEventListener("DOMContentLoaded", () => {
    const nLines = ORDERS.reduce((a, o) => a + o.lines.length, 0), nRet = ORDERS.reduce((a, o) => a + o.lines.filter((l) => l.returned).length, 0), late = ORDERS.reduce((a, o) => a + o.lines.filter((l) => l.returned && month(l.retDate) !== month(o.date)).length, 0);
    $("mn-data").innerHTML = `<div class="note small" style="margin-bottom:8px">${ORDERS.length} orders, ${nLines} items, ${nRet} items returned (${late} of them in a later month than the order), ${ORDERS.filter((o) => o.voucher).length} orders with a voucher, ${ORDERS.filter((o) => o.ship).length} with a shipping fee. <button class="btn small ghost" id="mn-dl">Download the orders (CSV)</button></div>${waterfall()}`;
    $("mn-defs").innerHTML = `<ul class="small" style="margin:0;padding-left:18px"><li><b>Gross sales</b>: list prices incl. VAT, before discounts and returns, without shipping fees.</li><li><b>Net revenue</b>: gross sales minus voucher discounts minus returned goods (at the price paid), without VAT (DE ${VAT.DE * 100}%, AT ${VAT.AT * 100}%) and without shipping fees. Returns count against the month of the order.</li><li><b>Return rate</b>: returned goods value / goods value after discounts.</li><li><b>Average order value</b>: net revenue / orders.</li><li><b>DB I</b>: net revenue minus cost of goods for items kept.</li><li><b>DB II</b>: DB I minus outbound shipping cost (EUR ${SHIP_COST.DE.toFixed(2)} DE, EUR ${SHIP_COST.AT.toFixed(2)} AT per order), EUR ${HANDLING.toFixed(2)} handling per order with a return, ${PAY_FEE * 100}% payment fee on web and app orders, ${COMMISSION * 100}% marketplace commission on goods kept.</li></ul>`;
    $("mn-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv()], { type: "text/csv" })); a.download = "minubo-demo-orders.csv"; a.click(); };
    tabs(); $("mn-json").value = JSON.stringify(RELEASES[cur], null, 1); $("mn-go").onclick = score; score();
  });
})();
