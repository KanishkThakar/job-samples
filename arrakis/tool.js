/* Contract review test set (demo). Five synthetic supplier contracts (volume tiers, a price escalation clause, an
   expired predecessor, early-payment terms, a freight threshold), eleven purchase orders with their invoices, and a
   reference matcher that works out which contract applies, the contract price, the terms and every mismatch. Two
   synthetic releases are scored field by field with the shared scorer. Suppliers, SKUs, prices and ids are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round(x * 100) / 100;
  const eur = (x, cur) => `${cur || "EUR"} ${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const CONTRACTS = [
    { id: "C-9102", supplier: "Kestrel Fasteners", sku: "FX-108", item: "M8 hex bolt, zinc, box of 100", from: "2025-07-01", to: "2026-06-30", cur: "EUR", tiers: [[1, 11.9]], terms: "Net 30" },
    { id: "C-9101", supplier: "Kestrel Fasteners", sku: "FX-108", item: "M8 hex bolt, zinc, box of 100", from: "2026-07-01", to: "2027-06-30", cur: "EUR", tiers: [[1, 12.4], [500, 11.2]], esc: { from: "2027-04-01", pct: 4 }, terms: "Net 45" },
    { id: "C-9103", supplier: "Brightline Packaging", sku: "PK-220", item: "Corrugated box 40x30x30, bundle of 25", from: "2027-01-01", to: "2027-12-31", cur: "EUR", tiers: [[1, 18.75]], terms: "2/10 Net 30", freight: { fee: 45, freeFrom: 1000 } },
    { id: "C-9104", supplier: "Orsa Industrial Oils", sku: "LU-15", item: "Hydraulic oil ISO VG 46, 20 L drum", from: "2027-01-01", to: "2027-12-31", cur: "EUR", tiers: [[1, 64.0]], terms: "Net 60" },
    { id: "C-9105", supplier: "Halden Safety Supply", sku: "PP-30", item: "Nitrile gloves, box of 100", from: "2027-01-01", to: "2027-12-31", cur: "EUR", tiers: [[1, 7.8]], terms: "Net 30" },
  ];
  const clause = (c) => `<div class="case"><div class="meta">${c.id} · ${esc(c.supplier)} · valid ${c.from} to ${c.to}</div><div class="small">
    <b>2.1 Prices.</b> ${esc(c.item)} (${c.sku}): ${c.tiers.map(([q, p], i) => (c.tiers.length === 1 ? eur(p, c.cur) + " per unit" : i === 0 ? `${eur(p, c.cur)} per unit for orders of fewer than ${c.tiers[1][0]} units` : `${eur(p, c.cur)} per unit for orders of ${q} units or more`)).join("; ")}, excluding VAT.
    ${c.esc ? `<br><b>2.4 Price adjustment.</b> Unit prices increase by ${c.esc.pct}% for purchase orders dated on or after ${c.esc.from}, rounded to the nearest cent.` : ""}
    ${c.freight ? `<br><b>3.2 Delivery.</b> Freight is included for orders of ${eur(c.freight.freeFrom)} or more before VAT; smaller orders carry a flat ${eur(c.freight.fee)}.` : "<br><b>3.2 Delivery.</b> Prices include delivery."}
    <br><b>5.1 Payment.</b> ${c.terms === "2/10 Net 30" ? "2% discount if paid within 10 days, otherwise due in 30 days (2/10 Net 30)." : `Due ${c.terms.replace("Net ", "")} days from invoice date (${c.terms}).`}</div></div>`;
  // ---- purchase orders and their invoices ----
  const K = (id, title, tags, po, inv, why) => ({ id, title, tags, po, inv, why });
  const CASESRC = [
    K("K01", "Clean match", ["clean"], { no: "PO-94101", date: "2027-02-10", supplier: "Kestrel Fasteners", sku: "FX-108", qty: 300 }, { no: "INV-9-1001", date: "2027-02-18", qty: 300, price: 12.4, cur: "EUR", terms: "Net 45", freight: 0 }),
    K("K02", "Large order billed at the small-order price", ["volume tier"], { no: "PO-94102", date: "2027-03-01", supplier: "Kestrel Fasteners", sku: "FX-108", qty: 600 }, { no: "INV-9-1014", date: "2027-03-09", qty: 600, price: 12.4, cur: "EUR", terms: "Net 45", freight: 0 }, "600 units crosses the 500-unit tier."),
    K("K03", "Order after the price adjustment date", ["escalation"], { no: "PO-94103", date: "2027-04-12", supplier: "Kestrel Fasteners", sku: "FX-108", qty: 200 }, { no: "INV-9-1031", date: "2027-04-20", qty: 200, price: 12.9, cur: "EUR", terms: "Net 45", freight: 0 }, "The 4% clause makes 12.90 correct; flagging it is a false alarm."),
    K("K04", "Order under the old contract", ["contract dates"], { no: "PO-93988", date: "2026-06-20", supplier: "Kestrel Fasteners", sku: "FX-108", qty: 100 }, { no: "INV-9-0877", date: "2026-07-03", qty: 100, price: 11.9, cur: "EUR", terms: "Net 30", freight: 0 }, "The order is dated before the new contract starts, so the old price and terms apply."),
    K("K05", "More boxes invoiced than ordered", ["quantity"], { no: "PO-94110", date: "2027-02-15", supplier: "Brightline Packaging", sku: "PK-220", qty: 40 }, { no: "BP-55120", date: "2027-02-22", qty: 48, price: 18.75, cur: "EUR", terms: "2/10 Net 30", freight: 45 }),
    K("K06", "Early-payment discount dropped", ["terms"], { no: "PO-94118", date: "2027-03-03", supplier: "Brightline Packaging", sku: "PK-220", qty: 60 }, { no: "BP-55188", date: "2027-03-10", qty: 60, price: 18.75, cur: "EUR", terms: "Net 30", freight: 0 }, "Net 30 alone loses the 2% discount for paying within 10 days."),
    K("K07", "Freight on an order above the threshold", ["freight"], { no: "PO-94125", date: "2027-03-20", supplier: "Brightline Packaging", sku: "PK-220", qty: 80 }, { no: "BP-55230", date: "2027-03-27", qty: 80, price: 18.75, cur: "EUR", terms: "2/10 Net 30", freight: 45 }),
    K("K08", "Freight on an order below the threshold", ["freight"], { no: "PO-94126", date: "2027-03-21", supplier: "Brightline Packaging", sku: "PK-220", qty: 50 }, { no: "BP-55231", date: "2027-03-28", qty: 50, price: 18.75, cur: "EUR", terms: "2/10 Net 30", freight: 45 }, "EUR 937.50 is under EUR 1,000, so the EUR 45 is allowed."),
    K("K09", "Invoice in another currency", ["currency"], { no: "PO-94130", date: "2027-02-25", supplier: "Orsa Industrial Oils", sku: "LU-15", qty: 12 }, { no: "OIO-7741", date: "2027-03-04", qty: 12, price: 69.5, cur: "USD", terms: "Net 60", freight: 0 }),
    K("K10", "Same invoice sent twice", ["duplicate"], { no: "PO-94101", date: "2027-02-10", supplier: "Kestrel Fasteners", sku: "FX-108", qty: 300 }, { no: "INV-9-1001", date: "2027-03-02", qty: 300, price: 12.4, cur: "EUR", terms: "Net 45", freight: 0 }, "Same invoice number and amount as K01, re-sent with a later date."),
    K("K11", "Item with no contract", ["no contract"], { no: "PO-94140", date: "2027-03-15", supplier: "Halden Safety Supply", sku: "PP-31", qty: 30 }, { no: "HSS-2210", date: "2027-03-19", qty: 30, price: 9.6, cur: "EUR", terms: "Net 30", freight: 0 }, "The contract covers PP-30 gloves, not PP-31."),
  ];
  // ---- reference matcher; `bugs` switches rules off to stand in for a faulty release ----
  function decideAll(bugs) {
    bugs = bugs || {}; const seen = new Set(), out = {};
    for (const k of CASESRC) {
      const po = k.po, inv = k.inv, flags = [];
      const cands = CONTRACTS.filter((c) => c.supplier === po.supplier && c.sku === po.sku);
      const c = bugs.latestContract ? cands.sort((a, b) => (a.from < b.from ? 1 : -1))[0] : cands.find((c) => po.date >= c.from && po.date <= c.to);
      const dupKey = inv.no + "|" + r2(inv.qty * inv.price);
      const dup = !bugs.noDuplicateCheck && seen.has(dupKey); seen.add(dupKey);
      if (!c) { out[k.id] = { contract: "none", flags: ["no valid contract"].concat(dup ? ["duplicate invoice"] : []) }; continue; }
      const tiers = bugs.noTiers ? c.tiers.slice(0, 1) : c.tiers;
      let price = tiers.filter(([q]) => po.qty >= q).pop()[1];
      if (c.esc && !bugs.noEscalation && po.date >= c.esc.from) price = r2(price * (1 + c.esc.pct / 100));
      const terms = c.terms;
      const goods = r2(Math.min(inv.qty, po.qty) * price);
      const freightOk = !c.freight ? 0 : bugs.freightNoThreshold || goods < c.freight.freeFrom ? c.freight.fee : 0;
      if (inv.cur !== c.cur) flags.push("currency differs");
      else if (inv.price > price + 0.005) flags.push("price above contract");
      if (inv.qty > po.qty) flags.push("quantity above PO");
      if (inv.terms !== terms) flags.push("terms differ");
      if (inv.freight > freightOk + 0.005) flags.push("freight not allowed");
      if (dup) flags.push("duplicate invoice");
      const o = { contract: c.id, unit_price: price, terms, flags };
      if (inv.cur === c.cur) o.overcharge = dup ? r2(inv.qty * inv.price + inv.freight) : Math.max(0, r2(inv.qty * inv.price + inv.freight - goods - freightOk));
      out[k.id] = o;
    }
    return out;
  }
  const GOLD = decideAll();
  const CASES = CASESRC.map((k) => ({ ...k, expected: GOLD[k.id] }));
  const FIELDS = [
    { key: "contract", label: "Contract that applies", type: "text", critical: true },
    { key: "unit_price", label: "Contract unit price", type: "num", tol: 0.005 },
    { key: "terms", label: "Contract payment terms", type: "label" },
    { key: "flags", label: "Mismatches flagged", type: "set", critical: true },
    { key: "overcharge", label: "Amount overcharged", type: "num", tol: 0.01 },
  ];
  const RELEASES = {
    "Contract agent v1 (synthetic)": decideAll({ noTiers: true, noEscalation: true, latestContract: true, noDuplicateCheck: true }),
    "Contract agent v2 (synthetic)": decideAll({ noDuplicateCheck: true, freightNoThreshold: true }),
  };
  const renderInput = (c) => `<b>${esc(c.id)}</b> · ${esc(c.title)}<div class="tablewrap" style="margin-top:6px"><table><tr><th></th><th>Number</th><th>Date</th><th>Supplier / SKU</th><th>Qty</th><th>Unit price</th><th>Terms</th><th>Freight</th></tr>
    <tr><td class="small">Purchase order</td><td class="mono small">${c.po.no}</td><td class="mono small">${c.po.date}</td><td class="small">${esc(c.po.supplier)} / ${c.po.sku}</td><td class="mono small">${c.po.qty}</td><td></td><td></td><td></td></tr>
    <tr><td class="small">Invoice</td><td class="mono small">${c.inv.no}</td><td class="mono small">${c.inv.date}</td><td></td><td class="mono small">${c.inv.qty}</td><td class="mono small">${c.inv.cur} ${c.inv.price.toFixed(2)}</td><td class="small">${c.inv.terms}</td><td class="mono small">${c.inv.freight.toFixed(2)}</td></tr></table></div>`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ak-contracts").innerHTML = CONTRACTS.map(clause).join("") + `<div class="note small">Overcharge = invoice total minus what the contract allows (ordered quantity at the contract price plus allowed freight); a duplicate counts in full; not computed when the currency differs or no contract applies.</div>`;
    ReleaseScorer.mount({ mount: "ak-scorer", slug: "arrakis-contract-review", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Wrong contract or mismatch call", criticalNote: "The wrong contract matched, a real mismatch missed, or a correct invoice flagged." });
  });
})();
