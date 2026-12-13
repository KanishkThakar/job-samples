/* Delivery payout reconciliation test set (demo). One synthetic week for an invented three-location restaurant: a POS
   export and three payout reports in three different invented layouts (row per order in dollars, row per fee line,
   row per order in cents). A reference reconciler parses all three, matches them to the POS and lists every error
   with its dollar amount; any release's error list is scored per platform for errors found, missed and wrongly
   flagged. Orders, rates and layouts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r = rng(4242), r2 = (v) => Math.round(v * 100) / 100, usd = (v) => "$" + v.toFixed(2);
  const PLAT = { DoorDash: { code: "DD", rate: 0.25 }, "Uber Eats": { code: "UE", rate: 0.30 }, Grubhub: { code: "GH", rate: 0.20 } };
  const LOCS = ["L1", "L2", "L3"], DATES = ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08"];

  // ---- POS export ----
  const POS = []; let seq = 90000;
  for (const p of Object.keys(PLAT)) for (const loc of LOCS) for (let k = 0; k < 8; k++) {
    const promo = r() < 0.3 ? (r() < 0.5 ? 3 : 5) : 0;
    POS.push({ order: `${PLAT[p].code}-${++seq}`, platform: p, loc, date: DATES[Math.floor(r() * 7)], subtotal: r2(12 + r() * 48), promo, status: "fulfilled", refund: 0 });
  }
  const pick = (p, f, n = 0) => POS.filter((o) => o.platform === p && f(o))[n];
  const P = {
    ddDouble: pick("DoorDash", (o) => o.promo > 0), ddCharge: pick("DoorDash", (o) => !o.promo && o.loc === "L2"), ddMissing: pick("DoorDash", (o) => o.loc === "L3", 2),
    ddRound: pick("DoorDash", (o) => o.loc === "L1", 3),
    ueDouble: pick("Uber Eats", (o) => o.promo > 0), ueComm: pick("Uber Eats", (o) => o.loc === "L1" && !o.promo, 1), ueRefund: pick("Uber Eats", (o) => o.loc === "L3" && !o.promo),
    ghCharge: pick("Grubhub", (o) => !o.promo && o.loc === "L1"), ghMissing: pick("Grubhub", (o) => o.loc === "L2", 1), ghDouble: pick("Grubhub", (o) => o.promo > 0),
    ghCancel: pick("Grubhub", (o) => o.loc === "L3", 4),
  };
  P.ueRefund.status = "fulfilled, item refunded"; P.ueRefund.refund = 8.75;
  P.ghCancel.status = "cancelled before pickup";
  // Decoy: a second Grubhub order with the same promo amount on the same day as the double-charged one.
  const twin = pick("Grubhub", (o) => o !== P.ghDouble && o.loc !== P.ghDouble.loc && o !== P.ghCancel && o !== P.ghMissing && o !== P.ghCharge); twin.promo = P.ghDouble.promo; twin.date = P.ghDouble.date;

  // ---- what each platform actually paid (planted errors live here) ----
  const paid = (o) => {
    const comm = r2(PLAT[o.platform].rate * o.subtotal) + (o === P.ueComm ? r2(0.05 * o.subtotal) : 0);
    const promo = o.promo * ([P.ddDouble, P.ueDouble, P.ghDouble].includes(o) ? 2 : 1);
    const adj = o === P.ddCharge ? 18.5 : o === P.ghCharge ? 12.4 : o.refund;
    const net = r2(o.subtotal - comm - promo - adj) + (o === P.ddRound ? -0.01 : 0);
    return { comm: r2(comm), promo, adj, net: r2(net) };
  };
  const live = POS.filter((o) => o.status !== "cancelled before pickup" && o !== P.ddMissing && o !== P.ghMissing);
  // Layout A (row per order, dollars, fees negative)
  const DD_CSV = ["order_id,store,date,subtotal,commission,promo_fee,error_charge,net_payout"].concat(live.filter((o) => o.platform === "DoorDash").map((o) => { const x = paid(o); return [o.order, "STORE-9" + o.loc.slice(1), o.date, o.subtotal.toFixed(2), (-x.comm).toFixed(2), (-x.promo).toFixed(2), (-x.adj).toFixed(2), x.net.toFixed(2)].join(","); })).join("\n");
  // Layout B (one row per fee line, pipe separated)
  const UE_TXT = ["Order ID|Location|Type|Amount"].concat(live.filter((o) => o.platform === "Uber Eats").flatMap((o) => { const x = paid(o), rows = [[o.order, "Site 9" + o.loc.slice(1), "Sales", o.subtotal], [o.order, "Site 9" + o.loc.slice(1), "Marketplace fee", -x.comm]];
    if (o.promo) { rows.push([o.order, "Site 9" + o.loc.slice(1), "Promotion", -o.promo]); if (o === P.ueDouble) rows.push([o.order, "Site 9" + o.loc.slice(1), "Promotion", -o.promo]); }
    if (x.adj) rows.push([o.order, "Site 9" + o.loc.slice(1), "Adjustment", -x.adj]); return rows.map((rw) => rw.map((v) => (typeof v === "number" ? v.toFixed(2) : v)).join("|")); })).join("\n");
  // Layout C (row per order, cents, fees positive)
  const GH_CSV = ["order,restaurant_id,txn_date,food_total_cents,commission_cents,promo_cents,adjustment_cents,deposit_cents"].concat(live.filter((o) => o.platform === "Grubhub").map((o) => { const x = paid(o); return [o.order, "R-99" + o.loc.slice(1), o.date, Math.round(o.subtotal * 100), Math.round(x.comm * 100), Math.round(x.promo * 100), Math.round(x.adj * 100), Math.round(x.net * 100)].join(","); })).join("\n");

  // ---- reference reconciler: parse the three layouts, then match to POS ----
  function parseAll() {
    const out = {};
    DD_CSV.split("\n").slice(1).forEach((l) => { const c = l.split(","); out[c[0]] = { platform: "DoorDash", comm: -c[4], promo: -c[5], adj: -c[6], net: +c[7] }; });
    UE_TXT.split("\n").slice(1).forEach((l) => { const [id, , type, amt] = l.split("|"); const o = (out[id] = out[id] || { platform: "Uber Eats", comm: 0, promo: 0, adj: 0, net: 0 }); const a = +amt;
      if (type === "Marketplace fee") o.comm = r2(o.comm - a); else if (type === "Promotion") o.promo = r2(o.promo - a); else if (type === "Adjustment") o.adj = r2(o.adj - a); o.net = r2(o.net + a); });
    GH_CSV.split("\n").slice(1).forEach((l) => { const c = l.split(","); out[c[0]] = { platform: "Grubhub", comm: c[4] / 100, promo: c[5] / 100, adj: c[6] / 100, net: c[7] / 100 }; });
    return out;
  }
  function reconcile() {
    const pay = parseAll(), out = [], add = (o, type, amount, detail) => out.push({ platform: o.platform, order: o.order, type, amount: r2(amount), detail });
    for (const o of POS) {
      const x = pay[o.order], expComm = r2(PLAT[o.platform].rate * o.subtotal);
      if (o.status.startsWith("cancelled")) continue;
      if (!x) { add(o, "missing_order", r2(o.subtotal - expComm - o.promo), `Fulfilled ${o.date} at ${o.loc} (${usd(o.subtotal)}), not in the payout report.`); continue; }
      if (x.comm - expComm > 0.01) add(o, "commission_overcharge", x.comm - expComm, `Commission ${usd(x.comm)} is ${(100 * x.comm / o.subtotal).toFixed(1)}% of ${usd(o.subtotal)}; the contract rate is ${PLAT[o.platform].rate * 100}% (${usd(expComm)}).`);
      if (x.promo - o.promo > 0.01) add(o, Math.abs(x.promo - 2 * o.promo) < 0.01 ? "double_promo_fee" : "promo_mismatch", x.promo - o.promo, `Promo charged ${usd(x.promo)}; the POS shows one ${usd(o.promo)} promo.`);
      if (x.adj > 0.01 && Math.abs(x.adj - o.refund) > 0.01) add(o, "unclaimed_chargeback", x.adj - o.refund, `Adjustment ${usd(x.adj)} on an order the POS marks "${o.status}"${o.refund ? ` with ${usd(o.refund)} refunded` : ""}: disputable.`);
    }
    return out;
  }
  const GOLD = reconcile();
  const TYPES = ["missing_order", "double_promo_fee", "unclaimed_chargeback", "commission_overcharge"];
  const DECOYS = {
    [P.ueRefund.order]: `The ${usd(P.ueRefund.refund)} adjustment matches an item refund already recorded in the POS, so there is nothing to dispute.`,
    [P.ghCancel.order]: "Cancelled before pickup in the POS, so no payout is due.",
    [twin.order]: `Same ${usd(twin.promo)} promo on the same day as ${P.ghDouble.order}, but a different order and location, charged once.`,
    [P.ddRound.order]: "Net payout is 1 cent off the line items, a rounding difference, not an error.",
  };
  const g = (o, type) => { const x = GOLD.find((y) => y.order === o.order && y.type === type); return { platform: x.platform, order: x.order, type, amount: x.amount }; };
  const R1 = [g(P.ddDouble, "double_promo_fee"), g(P.ddCharge, "unclaimed_chargeback"), g(P.ddMissing, "missing_order"), g(P.ueDouble, "double_promo_fee"),
    { platform: "Uber Eats", order: P.ueRefund.order, type: "unclaimed_chargeback", amount: P.ueRefund.refund }, { platform: "Grubhub", order: twin.order, type: "double_promo_fee", amount: twin.promo }];
  const R2 = GOLD.filter((x) => x.order !== P.ddDouble.order).map((x) => ({ platform: x.platform, order: x.order, type: x.type, amount: x.order === P.ghCharge.order ? x.amount * 100 : x.amount }))
    .concat([{ platform: "Grubhub", order: P.ghCancel.order, type: "missing_order", amount: r2(P.ghCancel.subtotal * 0.8 - P.ghCancel.promo) }]);
  const RELEASES = { "Release v1 (synthetic)": R1, "Release v2 (synthetic)": R2 };

  function score(list) {
    const key = (x) => x.order + "|" + x.type, got = new Map(list.map((x) => [key(x), x])), gk = new Set(GOLD.map(key));
    const rows = GOLD.map((gd) => { const f = got.get(key(gd)); return { gd, f, amtOk: f && Math.abs(+f.amount - gd.amount) <= 0.01 }; });
    const fps = list.filter((x) => !gk.has(key(x)));
    const per = {}; Object.keys(PLAT).forEach((p) => (per[p] = { n: 0, found: 0, fp: 0, usd: 0, usdFound: 0 }));
    rows.forEach((x) => { const p = per[x.gd.platform]; p.n++; p.usd += x.gd.amount; if (x.f) { p.found++; p.usdFound += x.gd.amount; } });
    fps.forEach((x) => per[x.platform] && per[x.platform].fp++);
    return { rows, fps, per, found: rows.filter((x) => x.f).length, wrongAmt: rows.filter((x) => x.f && !x.amtOk).length };
  }
  const total = r2(GOLD.reduce((s, x) => s + x.amount, 0));
  function run() {
    let list; const msg = document.getElementById("vo-msg");
    try { list = JSON.parse(document.getElementById("vo-ta").value); if (!Array.isArray(list)) throw new Error("expected a JSON array of {platform, order, type, amount}"); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
    const s = score(list), b = score(R1), isV1 = JSON.stringify(list) === JSON.stringify(R1), usdFound = r2(Object.values(s.per).reduce((a, p) => a + p.usdFound, 0));
    document.getElementById("vo-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Errors found</div><div class="stat">${s.found}/${GOLD.length}</div><div class="note">${s.wrongAmt} with the wrong amount</div></div>
      <div class="card"><div class="label">Money found</div><div class="stat">${usd(usdFound)} <small>of ${usd(total)}</small></div><div class="note">One week, three locations.</div></div>
      <div class="card"><div class="label">Wrongly flagged</div><div class="stat" style="color:${s.fps.length ? "var(--warn)" : "var(--good)"}">${s.fps.length}</div><div class="note">Disputes that would be rejected.</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Platform</th><th>Errors found</th><th>Missed</th><th>Wrongly flagged</th><th>Dollars found</th></tr>${Object.entries(s.per).map(([p, v]) => `<tr><td>${p}</td><td><div class="bar" style="max-width:160px;display:inline-block;width:120px;vertical-align:middle"><span style="width:${v.n ? Math.round(100 * v.found / v.n) : 0}%;background:${v.found === v.n ? "var(--good)" : "var(--warn)"}"></span></div> <span class="mono">${v.found}/${v.n}</span></td><td class="mono">${v.n - v.found}</td><td class="mono">${v.fp}</td><td class="mono">${usd(v.usdFound)} / ${usd(v.usd)}</td></tr>`).join("")}</table></div>
      <div class="card" style="margin-top:14px"><div class="label">Details</div>${s.rows.filter((x) => !x.f || !x.amtOk).map((x) => `<div class="small" style="margin:6px 0"><span class="pill ${x.f ? "warn" : "bad"}">${x.f ? "amount wrong" : "missed"}</span>${!x.f && !isV1 && b.rows.find((y) => y.gd === x.gd).f ? ' <span class="pill bad">v1 found it</span>' : ""} ${x.gd.platform} ${x.gd.order} ${x.gd.type}: ${x.f ? `reported ${usd(+x.f.amount)}, expected ${usd(x.gd.amount)}` : esc(x.gd.detail)}</div>`).join("")}
      ${s.fps.map((x) => `<div class="small" style="margin:6px 0"><span class="pill warn">not an error</span> ${esc(x.platform)} ${esc(x.order)} ${esc(x.type)}: ${esc(DECOYS[x.order] || "The reference reconciler finds no error of this type on this order.")}</div>`).join("") || (s.found === GOLD.length && !s.wrongAmt ? '<span class="pill good">clean run</span>' : "")}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const posCsv = ["order_id,platform,location,date,subtotal,merchant_promo,status,refund"].concat(POS.map((o) => [o.order, o.platform, o.loc, o.date, o.subtotal.toFixed(2), o.promo.toFixed(2), o.status, o.refund.toFixed(2)].join(","))).join("\n");
    const tabs = { "POS export": posCsv, "DoorDash payout (layout A)": DD_CSV, "Uber Eats payout (layout B)": UE_TXT, "Grubhub payout (layout C)": GH_CSV };
    const tb = document.getElementById("vo-tabs"), pre = document.getElementById("vo-file");
    let cur = "POS export";
    const drawTabs = () => { tb.innerHTML = Object.keys(tabs).map((k) => `<button class="${k === cur ? "on" : ""}" data-k="${esc(k)}">${esc(k)}</button>`).join(""); tb.querySelectorAll("button").forEach((bt) => (bt.onclick = () => { cur = bt.dataset.k; drawTabs(); })); pre.textContent = tabs[cur]; };
    drawTabs();
    document.getElementById("vo-gold").innerHTML = `<div class="tablewrap"><table><tr><th>Platform</th><th>Order</th><th>Error</th><th>Amount</th><th>Why</th></tr>${GOLD.map((x) => `<tr><td>${x.platform}</td><td class="mono">${x.order}</td><td><span class="pill bad">${x.type}</span></td><td class="mono">${usd(x.amount)}</td><td class="small">${esc(x.detail)}</td></tr>`).join("")}</table></div>`;
    const sel = document.getElementById("vo-rel"), names = Object.keys(RELEASES);
    sel.innerHTML = names.map((n, i) => `<option value="${i}">${esc(n)}</option>`).join("") + '<option value="own">Paste my own</option>';
    const load = () => { const v = sel.value || "0"; document.getElementById("vo-ta").value = JSON.stringify(v === "own" ? [{ platform: "DoorDash", order: "DD-90001", type: "missing_order", amount: 0 }] : RELEASES[names[+v]], null, 1); run(); };
    sel.onchange = load; document.getElementById("vo-score").onclick = run; load();
  });
})();
