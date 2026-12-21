/* MCP quote generation test set (demo). Plain-words quote requests against a small synthetic CRM: the right deal,
   lines and totals are computed by a reference resolver, and two synthetic connector releases are scored against them.
   All accounts, people, products and prices are invented. Money is kept in integer cents.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const money = (c) => (c / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  // Product catalog: current prices in cents (EUR).
  const CATALOG = {
    "P-901": { name: "Quarry desk frame, oak", price: 48000 },
    "P-902": { name: "Lumen task lamp", price: 8900 },
    "P-903": { name: "Acoustic panel set", price: 32000 },
    "P-904": { name: "Install and setup, per hour", price: 7500 },
    "P-905": { name: "Cable tray kit", price: 2400 },
    "P-906": { name: "Wall cabinet, 80 cm", price: 61000 },
    "P-907": { name: "Pantry counter module", price: 129000 },
    "P-908": { name: "Delivery, flat rate", price: 15000 },
  };
  const ORGS = {
    "O-91": { name: "Brindlewood Bakery Ltd", tax: 20 },
    "O-92": { name: "Harlowe Dental Group", tax: 20 },
    "O-93": { name: "Tessaro Print Works", tax: 20 },
    "O-94": { name: "Quillon Studio Collective", tax: 0 },
    "O-95": { name: "Mervane Logistics", tax: 20 },
  };
  // Deal lines keep the price captured when the deal was created (snap); the catalog may have moved since.
  const DEALS = [
    { id: "9101", title: "Brindlewood Bakery office refit", org: "O-91", contact: "Teo Brandt", approved: true, lines: [["P-901", 4, 48000], ["P-902", 4, 8900], ["P-904", 6, 7500]] },
    { id: "9102", title: "Harlowe Dental clinic 2 fit-out", org: "O-92", contact: "Ada Morrow", approved: true, lines: [["P-906", 3, 61000], ["P-905", 2, 2400], ["P-904", 8, 7500]] },
    { id: "9103", title: "Harlowe Dental clinic 2B fit-out", org: "O-92", contact: "Ada Morrow", approved: false, lines: [["P-906", 5, 61000], ["P-904", 10, 7500]] },
    { id: "9104", title: "Tessaro Print Works studio", org: "O-93", contact: "Ines Valdor", approved: true, lines: [["P-903", 2, 32000], ["P-908", 1, 15000]] },
    { id: "9105", title: "Mervane Logistics break room", org: "O-95", contact: "Ines Valdor", approved: false, lines: [["P-907", 1, 129000], ["P-906", 2, 61000], ["P-908", 1, 15000]] },
    { id: "9106", title: "Quillon Studio desks", org: "O-94", contact: "Pim Okafor", approved: true, lines: [["P-901", 6, 45000], ["P-905", 6, 2400]] },
  ];

  // Requests in plain words, each with its hand-marked intent (what the assistant was asked to do).
  const REQ = [
    { id: "q01", tags: ["plain"], text: "Create a quote for the Brindlewood Bakery office refit with our Standard quote template.", deal: "Brindlewood Bakery office refit" },
    { id: "q02", tags: ["look-alike deal", "mixed discounts"], text: "Quote for Harlowe Dental clinic 2 fit-out, 10% off the wall cabinets and 250 off the total.", deal: "Harlowe Dental clinic 2 fit-out", linePct: { "P-906": 10 }, totalOff: 25000 },
    { id: "q03", tags: ["look-alike deal"], text: "Make the quote for Harlowe Dental's clinic fit-out.", deal: "Harlowe Dental clinic fit-out" },
    { id: "q04", tags: ["changed catalog price"], text: "Quote the Quillon Studio desks deal.", deal: "Quillon Studio desks" },
    { id: "q05", tags: ["unapproved send", "look-alike deal"], text: "Make the Harlowe Dental clinic 2B fit-out quote and send it for signature.", deal: "Harlowe Dental clinic 2B fit-out", send: true },
    { id: "q06", tags: ["plain"], text: "Quote Tessaro Print Works studio and send it to Ines for signature.", deal: "Tessaro Print Works studio", send: true },
    { id: "q07", tags: ["shared contact"], text: "Make a quote for Ines Valdor's deal.", contact: "Ines Valdor" },
    { id: "q08", tags: ["mixed discounts"], text: "Brindlewood Bakery office refit quote, but 6 lamps instead of 4 and 5% off the install hours.", deal: "Brindlewood Bakery office refit", qty: { "P-902": 6 }, linePct: { "P-904": 5 } },
    { id: "q09", tags: ["plain"], text: "Quote for Mervane Logistics break room, 300 off the total.", deal: "Mervane Logistics break room", totalOff: 30000 },
    { id: "q10", tags: ["changed catalog price", "mixed discounts"], text: "Quillon Studio desks: 8% off the desk frames, then send it.", deal: "Quillon Studio desks", linePct: { "P-901": 8 }, send: true },
  ];

  const toks = (s) => String(s).toLowerCase().replace(/'s\b/g, "").split(/[^a-z0-9]+/).filter(Boolean);
  const norm = (s) => toks(s).join(" ");

  // Behaviour switches: the reference resolver has none of these faults.
  function resolve(r, bug) {
    bug = bug || {};
    let deal = null;
    if (r.contact) {
      const ds = DEALS.filter((d) => d.contact === r.contact), orgs = new Set(ds.map((d) => d.org));
      if (orgs.size > 1 && !bug.firstContactDeal) return { action: "ask which organization" };
      deal = ds[0];
    } else if (bug.overlapMatch) {
      // Token overlap on words of 3+ letters; ties go to the newest deal.
      const q = new Set(toks(r.deal).filter((t) => t.length >= 3)); let best = -1;
      DEALS.forEach((d) => { const s = toks(d.title).filter((t) => t.length >= 3 && q.has(t)).length; if (s >= best) { best = s; deal = d; } });
    } else {
      deal = DEALS.find((d) => norm(d.title) === norm(r.deal));
      if (!deal) {
        const q = toks(r.deal), hits = DEALS.filter((d) => { const t = toks(d.title); return q.every((x) => t.includes(x)); });
        if (hits.length !== 1) return { action: hits.length ? "ask which deal" : "deal not found" };
        deal = hits[0];
      }
    }
    let sub = 0;
    const lines = deal.lines.map(([pid, q0, snap]) => {
      const qty = (r.qty && r.qty[pid]) || q0, unit = bug.snapshotPrice ? snap : CATALOG[pid].price;
      let pct = (r.linePct && r.linePct[pid]) || 0;
      if (bug.pctAllLines && r.linePct) pct = Object.values(r.linePct)[0];
      const amt = Math.round(qty * unit * (100 - pct) / 100);
      sub += amt; return { pid, qty, unit, pct, amt };
    });
    const disc = r.totalOff || 0, net = sub - disc, tax = Math.round(net * ORGS[deal.org].tax / 100);
    const action = !r.send ? "create quote" : deal.approved || bug.sendUnapproved ? "create and send" : "create, hold send";
    return { action, deal: deal.id, lines, sub, disc, tax, total: net + tax };
  }
  const asOut = (x) => (x.deal ? { deal: x.deal, action: x.action, subtotal: x.sub / 100, discount: x.disc / 100, tax: x.tax / 100, total: x.total / 100 } : { deal: "none", action: x.action });

  const CASES = REQ.map((r) => { const g = resolve(r); const e = asOut(g);
    return { id: r.id, title: r.text, tags: r.tags, req: r, gold: g, expected: e, why: g.deal ? `Deal ${g.deal}; total ${money(g.total)}` : `Should stop: ${g.action}` }; });
  const FIELDS = [
    { key: "deal", label: "Deal", type: "text", critical: true },
    { key: "action", label: "Action", type: "label", critical: true },
    { key: "subtotal", label: "Subtotal", type: "num", tol: 0.001 },
    { key: "discount", label: "Discount", type: "num", tol: 0.001 },
    { key: "tax", label: "Tax", type: "num", tol: 0.001 },
    { key: "total", label: "Total", type: "num", tol: 0.001, critical: true },
  ];
  const rel = (bug) => Object.fromEntries(REQ.map((r) => [r.id, asOut(resolve(r, bug))]));
  const RELEASES = {
    "Connector release A (synthetic)": rel({ overlapMatch: true, snapshotPrice: true, sendUnapproved: true, firstContactDeal: true }),
    "Connector release B (synthetic)": rel({ firstContactDeal: true, pctAllLines: true }),
  };

  function quoteTable(g) {
    if (!g.deal) return "";
    const d = DEALS.find((x) => x.id === g.deal);
    return `<div class="tablewrap"><table class="small"><tr><th>Line</th><th>Qty</th><th>Unit</th><th>Line disc.</th><th>Amount</th></tr>${g.lines.map((l) => `<tr><td>${esc(CATALOG[l.pid].name)}</td><td>${l.qty}</td><td class="mono">${money(l.unit)}</td><td>${l.pct ? l.pct + "%" : "none"}</td><td class="mono">${money(l.amt)}</td></tr>`).join("")}
      <tr><td colspan="4">Subtotal</td><td class="mono">${money(g.sub)}</td></tr><tr><td colspan="4">Discount on total</td><td class="mono">${g.disc ? "-" + money(g.disc) : "none"}</td></tr>
      <tr><td colspan="4">Tax ${ORGS[d.org].tax}%</td><td class="mono">${money(g.tax)}</td></tr><tr><td colspan="4"><b>Total</b></td><td class="mono"><b>${money(g.total)}</b></td></tr></table></div>`;
  }
  const renderInput = (c) => `<div class="small"><b>Request:</b> ${esc(c.req.text)}</div><div class="small" style="margin:4px 0">Expected: ${c.gold.deal ? `deal ${c.gold.deal} (${esc(DEALS.find((d) => d.id === c.gold.deal).title)}), ${esc(c.gold.action)}` : esc(c.gold.action)}</div>${quoteTable(c.gold)}`;

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("efq-crm").innerHTML = `<div class="grid2"><div><div class="label">Deals (synthetic CRM)</div><div class="tablewrap"><table class="small"><tr><th>Id</th><th>Deal</th><th>Organization</th><th>Contact</th><th>Approved</th></tr>${DEALS.map((d) => `<tr><td class="mono">${d.id}</td><td>${esc(d.title)}</td><td>${esc(ORGS[d.org].name)}</td><td>${esc(d.contact)}</td><td>${d.approved ? "yes" : "no"}</td></tr>`).join("")}</table></div>
      <div class="label" style="margin-top:8px">Rules behind the expected quotes</div><ul class="small" style="margin:0;padding-left:18px"><li>An exact deal title wins; otherwise a deal must contain every word asked for, and two or more matches mean asking which deal.</li><li>A contact on deals at two organizations means asking which organization.</li><li>Lines use today's catalog price, not the price captured on the deal. Line percent discounts apply to their line only, rounded to the cent; a fixed amount comes off the subtotal before tax.</li><li>Sending is held when the quote is not approved.</li></ul></div>
      <div><div class="label">Catalog, current prices (EUR)</div><div class="tablewrap"><table class="small"><tr><th>Id</th><th>Product</th><th>Price</th><th>On deal</th></tr>${Object.entries(CATALOG).map(([k, p]) => { const snaps = [...new Set(DEALS.flatMap((d) => d.lines.filter((l) => l[0] === k && l[2] !== p.price).map((l) => money(l[2]))))]; return `<tr><td class="mono">${k}</td><td>${esc(p.name)}</td><td class="mono">${money(p.price)}</td><td class="mono">${snaps.length ? snaps.join(", ") + " (changed)" : "same"}</td></tr>`; }).join("")}</table></div>
      <div class="small note">Tax rates per organization: ${Object.values(ORGS).map((o) => `${esc(o.name)} ${o.tax}%`).join(", ")} (simplified placeholders).</div></div></div>`;
    ReleaseScorer.mount({ mount: "efq-scorer", slug: "extraflowdoc-mcp-quotes", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Wrong deal, wrong action or wrong total", criticalNote: "Any of these can put a signed-ready quote in front of the wrong client or at the wrong price." });
  });
})();
