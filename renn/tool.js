/* Expense categorisation test set (demo). Fourteen synthetic bank lines and bills for a self-employed designer in
   Spain, with foreign invoices, split receipts, a refund and invoices paid in a later quarter. A small written
   rulebook (simplified for the demo, not tax advice) computes the correct category, VAT treatment, quarter and
   deductible amounts for each, and two synthetic releases are scored field by field with the shared scorer.
   Suppliers, amounts and the rulebook's shares are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const WORK_AREA = 0.2; // share of the home used for work, from the (invented) customer profile
  // Demo rulebook: share of VAT and of the expense that can be deducted, per kind of line.
  const KIND = {
    software: { cat: "software", vat: 1, irpf: 1 },
    prof: { cat: "professional services", vat: 1, irpf: 1 },
    rent: { cat: "office rent", vat: 1, irpf: 1 },
    home: { cat: "home utilities", vat: 0.3 * WORK_AREA, irpf: 0.3 * WORK_AREA },
    phone: { cat: "phone", vat: 0.5, irpf: 0.5 },
    meal: { cat: "client meals", vat: 1, irpf: 1 },
    supplies: { cat: "office supplies", vat: 1, irpf: 1 },
    fuel: { cat: "vehicle fuel", vat: 0.5, irpf: 0 },
    bank: { cat: "bank fees", vat: 0, irpf: 1, exempt: true },
    personal: { cat: "personal", vat: 0, irpf: 0 },
  };
  const RULES = [
    "Quarter: the quarter of the invoice date, not the payment date.",
    "Spanish supplier: the VAT on the invoice (21%, 10% or 4%) times the deductible share.",
    "Services from a supplier outside Spain (EU business or non-EU): reverse charge. Self-assess 21% on the base; the same amount is deductible times the share, so the net is zero or close to it.",
    "Bank fees: exempt, no VAT; the fee is a deductible expense.",
    `Shares: software, professional services, office rent, client meals and office supplies 100%; phone 50%; fuel 50% of the VAT and no expense; home utilities 30% of the work area (${WORK_AREA * 100}%), so ${r2(30 * WORK_AREA)}%; personal 0%.`,
    "A receipt with business and personal items is split by line. A refund or credit note reverses the original amounts, so its deductions are negative.",
  ];
  const T = (id, title, tags, bank, bill, why) => ({ id, title, tags, bank, bill, why });
  const L = (desc, base, rate, kind) => ({ desc, base, rate, kind });
  const TX = [
    T("X01", "Design tool subscription from an Irish company", ["foreign invoice", "reverse charge"], { date: "2026-02-03", text: "PIXELFORGE*SUBS DUBLIN", amount: -59.99 },
      { supplier: "PixelForge Studio Ltd (IE, EU VAT 9E9999999X)", country: "EU", date: "2026-02-03", lines: [L("Pro plan, February", 59.99, 0, "software")], note: "Reverse charge: VAT to be accounted for by the recipient." }),
    T("X02", "US cloud storage billed in dollars", ["foreign invoice", "reverse charge", "currency"], { date: "2026-02-11", text: "CLOUDBIN.EXAMPLE USD 20.00", amount: -18.62 },
      { supplier: "Cloudbin Inc. (US)", country: "nonEU", date: "2026-02-11", lines: [L("Storage 2 TB (USD 20.00 charged as EUR 18.62)", 18.62, 0, "software")], note: "No VAT shown." }, "The base is the euro amount the bank actually charged."),
    T("X03", "Card fee for the dollar payment", ["bank fee"], { date: "2026-02-11", text: "COMISION CAMBIO DIVISA", amount: -0.56 },
      { supplier: "Your bank", country: "ES", date: "2026-02-11", lines: [L("Foreign currency fee", 0.56, 0, "bank")] }),
    T("X04", "Coworking invoice dated March, paid in April", ["quarter trap"], { date: "2026-04-02", text: "TRANSF COWORK DEMO SL", amount: -181.5 },
      { supplier: "Cowork Demo SL (ES)", country: "ES", date: "2026-03-30", lines: [L("Desk, April", 150, 21, "rent")] }, "Payment in Q2, invoice in Q1."),
    T("X05", "Home electricity", ["split use"], { date: "2026-05-06", text: "RECIBO ELECTRICA DEMO", amount: -72.6 },
      { supplier: "Eléctrica Demo SA (ES)", country: "ES", date: "2026-05-04", lines: [L("Electricity, April", 60, 21, "home")] }, `Only ${r2(30 * WORK_AREA)}% of a home utility bill counts under the rulebook.`),
    T("X06", "Mobile phone used for work and home", ["split use"], { date: "2026-05-10", text: "RECIBO MOVIL DEMO", amount: -36.3 },
      { supplier: "Móvil Demo SA (ES)", country: "ES", date: "2026-05-08", lines: [L("Mobile line, May", 30, 21, "phone")] }),
    T("X07", "Lunch with a client", ["reduced rate"], { date: "2026-05-21", text: "REST. LA HUERTA DEMO", amount: -44 },
      { supplier: "Restaurante La Huerta Demo (ES)", country: "ES", date: "2026-05-21", lines: [L("Menu x2", 40, 10, "meal")] }),
    T("X08", "Supermarket shop on the business card", ["personal"], { date: "2026-06-02", text: "SUPERMERCADO DEMO 0412", amount: -63.2 },
      { supplier: "Supermercado Demo (ES)", country: "ES", date: "2026-06-02", lines: [L("Groceries", 57.45, 10, "personal")] }, "Paid from the business account does not make it a business expense."),
    T("X09", "Fuel", ["split use"], { date: "2026-06-15", text: "GASOLINERA DEMO", amount: -80 },
      { supplier: "Gasolinera Demo (ES)", country: "ES", date: "2026-06-15", lines: [L("Petrol", 66.12, 21, "fuel")] }),
    T("X10", "Accountant's fee dated 30 June, paid 1 July", ["quarter trap"], { date: "2026-07-01", text: "GESTORIA DEMO", amount: -72.6 },
      { supplier: "Gestoría Demo SL (ES)", country: "ES", date: "2026-06-30", lines: [L("Bookkeeping, June", 60, 21, "prof")] }),
    T("X11", "Freelance illustrator in Portugal", ["foreign invoice", "reverse charge"], { date: "2026-07-14", text: "TRF ILUSTRA DEMO LDA", amount: -300 },
      { supplier: "Ilustra Demo Lda (PT, EU VAT 9PT99999999)", country: "EU", date: "2026-07-10", lines: [L("Ilustrações para cliente (autoliquidação)", 300, 0, "prof")] }),
    T("X12", "Refund of the February subscription", ["refund", "reverse charge"], { date: "2026-07-20", text: "PIXELFORGE*REFUND", amount: 59.99 },
      { supplier: "PixelForge Studio Ltd (IE)", country: "EU", date: "2026-07-20", lines: [L("Credit note for invoice 9-0203", -59.99, 0, "software")] }, "A refund reverses the deduction, in the quarter of the credit note."),
    T("X13", "One card payment, business and personal items", ["split receipt"], { date: "2026-08-03", text: "TIENDA ONLINE DEMO", amount: -121 },
      { supplier: "Tienda Online Demo SL (ES)", country: "ES", date: "2026-08-03", lines: [L("Printer ink", 50, 21, "supplies"), L("Children's toy", 50, 21, "personal")] }),
    T("X14", "December invoice paid in January", ["quarter trap"], { date: "2026-01-08", text: "TRANSF GESTORIA DEMO", amount: -72.6 },
      { supplier: "Gestoría Demo SL (ES)", country: "ES", date: "2025-12-29", lines: [L("Bookkeeping, December", 60, 21, "prof")] }, "Belongs to the last quarter of 2025."),
  ];
  const quarter = (d) => `${d.slice(0, 4)}-Q${Math.ceil(+d.slice(5, 7) / 3)}`;
  // The categoriser. Options switch on mistakes a release can make.
  function classify(t, o = {}) {
    let lines = t.bill.lines;
    if (o.noSplit && lines.length > 1) lines = [{ ...lines[0], base: lines.reduce((s, l) => s + l.base, 0) }];
    if (o.cardMeansBusiness && lines.length === 1 && lines[0].kind === "personal") lines = [{ ...lines[0], kind: "supplies" }];
    const foreign = t.bill.country !== "ES";
    let vat = 0, irpf = 0;
    for (const l of lines) {
      let k = KIND[l.kind];
      if (o.phoneFull && l.kind === "phone") k = { ...k, vat: 1, irpf: 1 };
      if (o.homeFull && l.kind === "home") k = { ...k, vat: 1, irpf: 1 };
      const base = o.refundAbs ? Math.abs(l.base) : l.base;
      const rate = k.exempt ? 0 : foreign ? (o.foreignNoVat ? 0 : 21) : l.rate;
      vat += r2((base * rate) / 100 * k.vat); irpf += r2(base * k.irpf);
    }
    const biz = lines.find((l) => l.kind !== "personal") || lines[0];
    return {
      category: KIND[biz.kind].cat,
      treatment: KIND[biz.kind].exempt ? "no VAT" : foreign ? (o.foreignNoVat ? "no VAT" : "reverse charge") : "domestic VAT",
      quarter: quarter(o.quarterByPayment ? t.bank.date : t.bill.date),
      vat_deductible: r2(vat), irpf_deductible: r2(irpf),
    };
  }
  const CASES = TX.map((t) => ({ id: t.id, title: t.title, tags: t.tags, why: t.why, t, expected: classify(t) }));
  const FIELDS = [
    { key: "category", label: "Category", type: "label" },
    { key: "treatment", label: "VAT treatment", type: "label" },
    { key: "quarter", label: "Quarter", type: "label", critical: true },
    { key: "vat_deductible", label: "Deductible VAT (EUR)", type: "num", tol: 0.01, critical: true },
    { key: "irpf_deductible", label: "Deductible expense (EUR)", type: "num", tol: 0.01 },
  ];
  const run = (o) => Object.fromEntries(TX.map((t) => [t.id, classify(t, o)]));
  const R1 = run({ cardMeansBusiness: true, quarterByPayment: true, foreignNoVat: true, phoneFull: true, noSplit: true, refundAbs: true });
  const R2 = run({ noSplit: true, homeFull: true });
  const eur = (x) => x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("rn-rules").innerHTML = `<ol class="small">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ol>`;
    ReleaseScorer.mount({
      mount: "rn-scorer", slug: "renn-expenses", cases: CASES, fields: FIELDS,
      releases: { "Categoriser v1 (synthetic)": R1, "Categoriser v2 (synthetic)": R2 },
      renderInput: (c) => `<b>${esc(c.title)}</b><div class="small mono" style="margin-top:4px">Bank ${esc(c.t.bank.date)} · ${esc(c.t.bank.text)} · ${eur(c.t.bank.amount)} EUR</div>
        <div class="small" style="margin-top:4px">Bill: ${esc(c.t.bill.supplier)}, dated ${esc(c.t.bill.date)}${c.t.bill.lines.map((l) => `<br>· ${esc(l.desc)}: base ${eur(l.base)}${l.rate ? `, VAT ${l.rate}% ${eur(r2((l.base * l.rate) / 100))}` : ", no VAT shown"}`).join("")}${c.t.bill.note ? `<br><i>${esc(c.t.bill.note)}</i>` : ""}</div>`,
      criticalLabel: "Wrong quarter or wrong VAT", criticalNote: "Either one changes a quarterly VAT return and needs a correction in a later filing.",
    });
  });
})();
