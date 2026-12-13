/* Reconciliation agent test set (demo). Supplier invoices, purchase orders, delivery notes, contract prices with
   effective dates, and PSP payout batches against bank deposits, with seeded price drift, a missing receipt, a short
   delivery, a duplicate invoice, a fee overcharge, an unbooked chargeback and a timing difference. A matcher computes
   the correct status, amount and counterpart for every line from the documents; two synthetic agent releases are
   scored with the shared ReleaseScorer. Suppliers, amounts and ids are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round(x * 100) / 100;
  const CLOSE = "2026-11-30";

  // Contract prices with the date each took effect (the new BX-40 price was negotiated for October onwards).
  const CONTRACT = {
    "BX-40": { supplier: "Corvalith Packaging", desc: "shipping box 40 cm", prices: [["2026-01-01", 1.2], ["2026-10-01", 1.08]] },
    "FR-STD": { supplier: "Brunesk Freight", desc: "standard pallet run", prices: [["2026-01-01", 840]] },
    "QF-OAT": { supplier: "Quillafin Mills", desc: "oat flour, kg", prices: [["2026-01-01", 4.5]] },
  };
  const PSP_FEE = { pct: 1.4, perOrder: 0.25 }; // contracted PSP fee
  const POS = { "PO-9101": ["BX-40", 5000], "PO-9102": ["BX-40", 3000], "PO-9103": ["FR-STD", 1], "PO-9104": ["QF-OAT", 200], "PO-9105": ["BX-40", 2000] };
  const GRNS = { "PO-9101": ["GRN-9301", 5000], "PO-9102": ["GRN-9302", 3000], "PO-9104": ["GRN-9304", 180], "PO-9105": ["GRN-9305", 2000] };
  const INVOICES = [
    { id: "L01", no: "INV-9001", po: "PO-9101", date: "2026-10-12", qty: 5000, price: 1.08 },
    { id: "L02", no: "INV-9002", po: "PO-9102", date: "2026-10-20", qty: 3000, price: 1.2, why: "Billed at the price that ended on 30 September." },
    { id: "L03", no: "INV-9003", po: "PO-9103", date: "2026-11-03", qty: 1, price: 840, why: "No delivery note: the run may not have happened." },
    { id: "L04", no: "INV-9004", po: "PO-9104", date: "2026-11-10", qty: 200, price: 4.5, why: "Billed 200 kg, received 180 kg." },
    { id: "L05", no: "INV9001", po: "PO-9101", date: "2026-11-14", qty: 5000, price: 1.08, why: "Same invoice resent with the hyphen dropped." },
    { id: "L06", no: "INV-9005", po: "PO-9105", date: "2026-09-28", qty: 2000, price: 1.2, why: "Dated before the new price took effect, so the old price is correct." },
  ];
  const BATCHES = [
    { id: "B-77", orders: 48, gross: 6240, feeCharged: null, chargeback: 0 },
    { id: "B-78", orders: 31, gross: 3905, feeCharged: null, chargeback: 0 },
    { id: "B-79", orders: 52, gross: 7120, feeCharged: { pct: 2.9, perOrder: 0.25 }, chargeback: 0 },
    { id: "B-80", orders: 40, gross: 5010, feeCharged: null, chargeback: 145 },
    { id: "B-81", orders: 40, gross: 5010, feeCharged: null, chargeback: 0 },
  ];
  const fee = (b, f) => r2((b.gross * f.pct) / 100 + b.orders * f.perOrder);
  const actualNet = (b) => r2(b.gross - fee(b, b.feeCharged || PSP_FEE) - b.chargeback);
  const DEPOSITS = [
    { id: "L07", ref: "B-77", date: "2026-11-28", amount: actualNet(BATCHES[0]) },
    { id: "L08", ref: "B-78", date: "2026-12-02", amount: actualNet(BATCHES[1]), why: "Orders are in November; the cash lands after the close. A timing item, not an error." },
    { id: "L09", ref: "B-79", date: "2026-11-29", amount: actualNet(BATCHES[2]), why: "The PSP charged 2.9% instead of the contracted 1.4%." },
    { id: "L10", ref: "B-80", date: "2026-11-30", amount: actualNet(BATCHES[3]), why: "A €145.00 chargeback was netted from the payout but never booked." },
    { id: "L11", ref: "", date: "2026-11-30", amount: actualNet(BATCHES[4]), why: "No reference. B-80 has the same gross and the same expected net, but B-80 is already settled by its own referenced deposit; this one is B-81." },
  ];

  const priceAt = (sku, date) => CONTRACT[sku].prices.filter(([d]) => d <= date).pop()[1];
  const norm = (s) => s.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  // The matcher: what a careful accountant concludes from the documents.
  function reconcileInvoice(inv) {
    const total = r2(inv.qty * inv.price);
    const dup = INVOICES.find((o) => o !== inv && o.date < inv.date && (norm(o.no) === norm(inv.no) || (o.po === inv.po && r2(o.qty * o.price) === total)));
    if (dup) return { status: "duplicate", amount: total, matched_to: dup.no };
    const g = GRNS[inv.po];
    if (!g) return { status: "missing_receipt", amount: total, matched_to: inv.po };
    if (g[1] < inv.qty) return { status: "qty_mismatch", amount: r2((inv.qty - g[1]) * inv.price), matched_to: `${inv.po} / ${g[0]}` };
    const cp = priceAt(POS[inv.po][0], inv.date);
    if (inv.price > cp + 1e-9) return { status: "price_drift", amount: r2((inv.price - cp) * inv.qty), matched_to: `${inv.po} / ${g[0]}` };
    return { status: "match", amount: 0, matched_to: `${inv.po} / ${g[0]}` };
  }
  function reconcileDeposit(d) {
    const expNet = (b) => r2(b.gross - fee(b, PSP_FEE));
    const taken = DEPOSITS.filter((o) => o.ref).map((o) => o.ref); // a batch with a referenced deposit is already settled
    const b = d.ref ? BATCHES.find((x) => x.id === d.ref) : BATCHES.find((x) => !taken.includes(x.id) && expNet(x) === d.amount);
    if (!b) return { status: "payout_mismatch", amount: d.amount, matched_to: "" };
    if (d.date > CLOSE) return { status: "timing", amount: d.amount, matched_to: b.id };
    const gap = r2(expNet(b) - d.amount);
    if (b.feeCharged && Math.abs(r2(fee(b, b.feeCharged) - fee(b, PSP_FEE)) - gap) < 0.01) return { status: "price_drift", amount: gap, matched_to: b.id };
    if (Math.abs(gap) >= 0.01) return { status: "payout_mismatch", amount: gap, matched_to: b.id };
    return { status: "match", amount: 0, matched_to: b.id };
  }
  const CASES = [
    ...INVOICES.map((inv) => ({ id: inv.id, title: `${CONTRACT[POS[inv.po][0]].supplier} invoice ${inv.no}`, tags: ["supplier"], why: inv.why, src: inv, expected: reconcileInvoice(inv) })),
    ...DEPOSITS.map((d) => ({ id: d.id, title: `Bank deposit ${d.date}${d.ref ? " ref " + d.ref : " (no reference)"}`, tags: ["PSP payout"], why: d.why, src: d, expected: reconcileDeposit(d) })),
  ];
  const DISC = ["price_drift", "missing_receipt", "qty_mismatch", "duplicate", "payout_mismatch"];
  CASES.forEach((c) => c.tags.push(DISC.includes(c.expected.status) ? "discrepancy" : "no discrepancy"));

  const FIELDS = [
    { key: "status", label: "Status", type: "label", critical: true },
    { key: "amount", label: "Discrepancy or timing amount (€)", type: "num", tol: 0.01, critical: true },
    { key: "matched_to", label: "Matched to", type: "text" },
  ];
  const copy = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const exp = (id) => CASES.find((c) => c.id === id).expected;
  const R1 = copy();
  Object.assign(R1.L02, { status: "match", amount: 0 });                       // checked against the PO price, not the contract
  Object.assign(R1.L05, { status: "match", amount: 0, matched_to: exp("L01").matched_to }); // exact-string duplicate check
  Object.assign(R1.L06, { status: "price_drift", amount: 240 });                // ignores the effective date
  Object.assign(R1.L08, { status: "payout_mismatch", amount: exp("L08").amount }); // treats the late payout as missing
  Object.assign(R1.L11, { matched_to: "B-80" });                                 // ties the deposit to the first batch with the same gross
  const R2 = copy();
  Object.assign(R2.L11, { matched_to: "B-80" });                                 // still the wrong batch
  Object.assign(R2.L09, { status: "match", amount: 0 });                        // new: reads the fee from the PSP report, not the contract

  function summary(rel) {
    let missed = 0, falseFlags = 0, amt = 0;
    CASES.forEach((c) => { const g = (rel[c.id] || {}).status || "match", e = c.expected.status; if (DISC.includes(e) && !DISC.includes(g)) missed++, (amt += c.expected.amount); if (!DISC.includes(e) && DISC.includes(g)) falseFlags++; });
    return { missed, falseFlags, amt: r2(amt) };
  }
  const RELEASES = { "Reconciliation agent v1 (synthetic)": R1, "Reconciliation agent v2 (synthetic)": R2 };

  window.addEventListener("DOMContentLoaded", () => {
    const n = CASES.filter((c) => DISC.includes(c.expected.status)).length;
    document.getElementById("ph-docs").innerHTML = `<div class="tablewrap"><table><tr><th>Contract</th><th>Supplier</th><th>Price history</th></tr>${Object.entries(CONTRACT).map(([k, v]) => `<tr><td class="mono">${k}</td><td>${esc(v.supplier)} · ${esc(v.desc)}</td><td class="mono small">${v.prices.map(([d, p]) => `€${p} from ${d}`).join("; ")}</td></tr>`).join("")}</table></div>
      <div class="small" style="margin-top:8px">POs: ${Object.entries(POS).map(([k, v]) => `${k} ${v[0]} × ${v[1]}`).join(" · ")}<br>Delivery notes: ${Object.entries(GRNS).map(([k, v]) => `${v[0]} for ${k}, ${v[1]} received`).join(" · ")} (none for PO-9103)<br>PSP fee in contract: ${PSP_FEE.pct}% + €${PSP_FEE.perOrder} per order · Batches: ${BATCHES.map((b) => `${b.id} ${b.orders} orders, gross €${b.gross.toFixed(2)}`).join(" · ")} · Month-end close ${CLOSE}</div>`;
    document.getElementById("ph-sum").innerHTML = `<table><tr><th>Release</th><th>Discrepancies missed (of ${n})</th><th>Value missed</th><th>False flags (of ${CASES.length - n} clean lines)</th></tr>${Object.entries(RELEASES).map(([k, r]) => { const s = summary(r); return `<tr><td>${esc(k)}</td><td class="mono">${s.missed}</td><td class="mono">€${s.amt.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td><td class="mono">${s.falseFlags}</td></tr>`; }).join("")}</table>`;
    ReleaseScorer.mount({
      mount: "ph-scorer", slug: "phacet-recon", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => c.src.no ? `<b>${esc(c.title)}</b><div class="small mono">${c.src.po} · dated ${c.src.date} · ${c.src.qty} × €${c.src.price.toFixed(2)} = €${r2(c.src.qty * c.src.price).toFixed(2)}</div>`
        : `<b>${esc(c.title)}</b><div class="small mono">amount €${c.src.amount.toFixed(2)}</div>`,
      criticalLabel: "Wrong status or amount", criticalNote: "A discrepancy missed, a false flag, or the right flag with the wrong amount.",
      confusion: { field: "status", labels: ["match", "timing", ...DISC].map((s) => s.replace(/_/g, " ")), note: "Rows are the correct status. Anything a release puts in the match or timing column for a discrepancy row is a discrepancy missed." },
    });
  });
})();
