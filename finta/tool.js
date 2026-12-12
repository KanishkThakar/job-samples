/* Startup books test set (demo). One synthetic month of bank, savings, card and Stripe transactions for a startup:
   charges, fees, a refund, a payout, a SAFE, payroll, a transfer to savings, a card payment and a vendor credit.
   A reference categorizer pairs the two sides of every payout and transfer and assigns each line a category;
   two synthetic releases are scored line by line, and the profit and loss each release would produce is compared
   with the correct one. Company, vendors and amounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const usd = (n) => (n < 0 ? "−$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const r2 = (n) => Math.round(n * 100) / 100;
  // Stripe activity for the month. The fee model (2.9% + $0.30 per charge) is a synthetic assumption for this demo.
  const CHARGES = [["ch_9001", "Larkspur Dental, monthly plan", 1200], ["ch_9002", "Okafor & Lin LLP, monthly plan", 480], ["ch_9003", "Tern Robotics, annual plan", 2400]];
  const fees = r2(CHARGES.reduce((a, c) => a + 0.3 + 0.029 * c[2], 0));
  const refund = 480;
  const payout = r2(CHARGES.reduce((a, c) => a + c[2], 0) - fees - refund);
  const cardSpend = [["CLOUDNIMBUS HOSTING", -1840.22], ["NOTEWELL SUBSCRIPTION", -96], ["NOTEWELL CREDIT, DUPLICATE CHARGE", 96]];
  const cardPayment = r2(-cardSpend.reduce((a, c) => a + c[1], 0));
  const L = (id, acct, date, desc, amt) => ({ id, acct, date, desc, amt });
  const LINES = [
    L("ST1", "Stripe", "2026-11-03", `Charge ${CHARGES[0][0]} · ${CHARGES[0][1]}`, CHARGES[0][2]),
    L("ST2", "Stripe", "2026-11-05", `Charge ${CHARGES[1][0]} · ${CHARGES[1][1]}`, CHARGES[1][2]),
    L("ST3", "Stripe", "2026-11-09", `Charge ${CHARGES[2][0]} · ${CHARGES[2][1]}`, CHARGES[2][2]),
    L("ST4", "Stripe", "2026-11-30", "Processing fees, November", -fees),
    L("ST5", "Stripe", "2026-11-12", `Refund of ${CHARGES[1][0]}`, -refund),
    L("ST6", "Stripe", "2026-11-30", "Payout po_9910 to bank ••4411", -payout),
    L("BK1", "Bank", "2026-12-02", "STRIPE TRANSFER ST-9910", payout),
    L("BK2", "Bank", "2026-11-06", "WIRE IN ORCHARD SEED FUND, SAFE", 250000),
    L("BK3", "Bank", "2026-11-07", "ONLINE TRANSFER TO SAVINGS ••7720", -100000),
    L("BK4", "Bank", "2026-11-25", "PAYMENT TO CARD ••3108", -cardPayment),
    L("BK5", "Bank", "2026-11-15", "PAYROLLIO NET PAY + TAXES", -38600),
    L("BK6", "Bank", "2026-11-20", "DELAWARE FRANCHISE TAX", -450),
    L("SV1", "Savings", "2026-11-07", "ONLINE TRANSFER FROM CHECKING ••4411", 100000),
    L("SV2", "Savings", "2026-11-30", "INTEREST PAID", 212.4),
    L("CD1", "Card", "2026-11-02", cardSpend[0][0], cardSpend[0][1]),
    L("CD2", "Card", "2026-11-04", cardSpend[1][0], cardSpend[1][1]),
    L("CD3", "Card", "2026-11-11", cardSpend[2][0], cardSpend[2][1]),
    L("CD4", "Card", "2026-11-25", "PAYMENT RECEIVED, THANK YOU", cardPayment),
  ];
  // Where each category lands: P&L line, or balance sheet (no effect on profit).
  const CAT = {
    "Revenue": "Revenue", "Refunds": "Revenue", "Merchant fees": "Expenses", "Payroll": "Expenses", "Software": "Expenses", "Cloud hosting": "Expenses", "Taxes & licenses": "Expenses",
    "Interest income": "Other income", "Stripe payout (transfer)": "Balance sheet", "Transfer between accounts": "Balance sheet", "Card payment (transfer)": "Balance sheet", "SAFE financing": "Balance sheet",
  };
  const VENDOR = [[/CLOUDNIMBUS/, "Cloud hosting"], [/NOTEWELL/, "Software"], [/PAYROLLIO/, "Payroll"], [/FRANCHISE TAX/, "Taxes & licenses"]];
  // Reference categorizer. First pair the two sides of money that only moved between the company's own accounts.
  function reference() {
    const out = {};
    const pair = (a, b, cat, why) => { out[a.id] = { category: cat, pair: b.id, why }; out[b.id] = { category: cat, pair: a.id, why }; };
    const find = (acct, re, amt) => LINES.find((l) => l.acct === acct && re.test(l.desc) && Math.abs(l.amt - amt) < 0.005);
    const po = LINES.find((l) => l.acct === "Stripe" && /^Payout/.test(l.desc)), dep = find("Bank", /STRIPE TRANSFER/, -po.amt);
    pair(po, dep, "Stripe payout (transfer)", `The bank deposit is the Stripe payout of ${usd(-po.amt)} (charges less fees and the refund). Revenue is counted once, from the charges.`);
    const tr = find("Bank", /TRANSFER TO SAVINGS/, -100000); pair(tr, find("Savings", /TRANSFER FROM CHECKING/, 100000), "Transfer between accounts", "Both sides of one transfer between the company's own accounts.");
    const cp = find("Bank", /PAYMENT TO CARD/, -cardPayment); pair(cp, find("Card", /PAYMENT RECEIVED/, cardPayment), "Card payment (transfer)", `Pays the card balance of ${usd(cardPayment)}. The expenses are the card lines themselves.`);
    for (const l of LINES) {
      if (out[l.id]) continue;
      let cat, why = "";
      if (/^Charge/.test(l.desc)) { cat = "Revenue"; why = "Customer charge."; }
      else if (/^Refund/.test(l.desc)) { cat = "Refunds"; why = "Reduces revenue; it is not a fee or an expense."; }
      else if (/fees/i.test(l.desc)) { cat = "Merchant fees"; why = `${CHARGES.length} charges × $0.30 + 2.9% of ${usd(CHARGES.reduce((a, c) => a + c[2], 0))} = ${usd(fees)}.`; }
      else if (/SAFE/.test(l.desc)) { cat = "SAFE financing"; why = "Investor money for a SAFE is financing on the balance sheet, never revenue."; }
      else if (/INTEREST/.test(l.desc)) { cat = "Interest income"; why = "Interest on the savings balance."; }
      else { cat = VENDOR.find(([re]) => re.test(l.desc))[1]; why = l.amt > 0 ? `A credit from a ${cat.toLowerCase()} vendor reduces that expense; it is not income.` : `Matched by payee: ${cat.toLowerCase()}.`; }
      out[l.id] = { category: cat, pair: "none", why };
    }
    return out;
  }
  const REF = reference();
  const CASES = LINES.map((l) => ({ ...l, title: `${l.acct} · ${l.date} · ${l.desc}`, tags: [l.acct], expected: { category: REF[l.id].category, pair: REF[l.id].pair }, why: REF[l.id].why }));
  const FIELDS = [
    { key: "category", label: "Category", type: "label", critical: true },
    { key: "pair", label: "Paired with (other side of a transfer)", type: "label" },
  ];
  const E = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const R1 = E(); // counts the payout as revenue, books the SAFE as revenue, the card payment as software, the vendor credit as revenue
  R1.BK1 = { category: "Revenue", pair: "none" }; R1.ST6 = { category: "Stripe payout (transfer)", pair: "none" };
  R1.BK2 = { category: "Revenue", pair: "none" };
  R1.BK4 = { category: "Software", pair: "none" }; R1.CD4 = { category: "Card payment (transfer)", pair: "none" };
  R1.CD3 = { category: "Revenue", pair: "none" };
  const R2 = E(); // pairs payouts and card payments, but books the refund as a fee and still treats the vendor credit as revenue
  R2.ST5 = { category: "Merchant fees", pair: "none" };
  R2.CD3 = { category: "Revenue", pair: "none" };
  const RELEASES = { "Categorizer v1 (synthetic)": R1, "Categorizer v2 (synthetic)": R2 };

  function pnl(rel) {
    const t = { Revenue: 0, Expenses: 0, "Other income": 0 };
    for (const l of LINES) { const g = CAT[(rel[l.id] || {}).category]; if (!g || g === "Balance sheet") continue; t[g] += g === "Expenses" ? -l.amt : l.amt; }
    Object.keys(t).forEach((k) => (t[k] = r2(t[k])));
    return { ...t, "Net income": r2(t.Revenue - t.Expenses + t["Other income"]) };
  }
  window.addEventListener("DOMContentLoaded", () => {
    const cols = [["Correct", pnl(Object.fromEntries(CASES.map((c) => [c.id, c.expected])))]].concat(Object.entries(RELEASES).map(([n, r]) => [n, pnl(r)]));
    const gold = cols[0][1];
    document.getElementById("ft-pnl").innerHTML = `<div class="label">November profit and loss each release would produce</div><div class="tablewrap"><table><tr><th></th>${cols.map(([n]) => `<th>${esc(n)}</th>`).join("")}</tr>${Object.keys(gold).map((k) => `<tr><td><b>${k}</b></td>${cols.map(([n, p], i) => { const d = r2(p[k] - gold[k]); return `<td class="mono">${usd(p[k])}${i && d ? `<div class="small" style="color:var(--bad)">${d > 0 ? "+" : "−"}${usd(Math.abs(d))} vs correct</div>` : ""}</td>`; }).join("")}</tr>`).join("")}</table></div>
      <div class="note" style="margin-top:6px">Balance sheet lines (SAFE, payout, transfers, card payment) are left out of the P&amp;L. Revenue here is charges less refunds, booked when charged.</div>`;
    ReleaseScorer.mount({
      mount: "ft-scorer", slug: "finta-books", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<div><span class="pill info">${c.acct}</span> <span class="mono small">${c.date}</span> ${esc(c.desc)} <b class="mono" style="float:right">${usd(c.amt)}</b></div>`,
      criticalLabel: "Wrong category", criticalNote: "Every wrong category moves revenue, expenses or the balance sheet.",
    });
  });
})();
