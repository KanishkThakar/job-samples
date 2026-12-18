/* Broker offer comparison test set (demo). Synthetic sale and rental listings, the broker applications each one
   received with tricky fee terms planted on purpose (percentage or fixed fees, VAT included or not, minimum fees,
   services left out of the fee, exclusivity periods), the hand-worked total cost, missing services and ranking for
   every offer, and three comparison versions scored against those answers. Brokers, offices, listings and prices
   are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const VAT = 0.24;                                     // VAT rate used for every offer below
  const r2 = (x) => Math.round(x * 100) / 100;
  const eur = (x) => "€" + x.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // ---- Listings (what the seller entered) and the applications brokers sent back. All synthetic.
  const LISTINGS = {
    S1: { kind: "sale", what: "2-room flat for sale", price: 165000, needs: ["photography", "floor plan", "portal ads", "viewings", "deal preparation"], maxExcl: 4 },
    S2: { kind: "sale", what: "Detached house for sale", price: 420000, needs: ["photography", "floor plan", "portal ads", "viewings", "deal preparation", "staging"], maxExcl: 6 },
    R1: { kind: "rent", what: "1-room flat for rent", price: 550, needs: ["photography", "portal ads", "viewings", "tenant screening", "lease contract"], maxExcl: 2 },
  };
  // fee: {pct} of sale price, {fixed} euros, or {months} of monthly rent; vat: true if the figure already includes VAT.
  // min: minimum fee (same VAT basis as the fee). extras: services outside the fee, price per item (or per month of the exclusive period).
  // hand: total cost to the seller incl. VAT, worked out by hand.
  const O = (id, listing, office, fee, vat, min, extras, excl, hand, tags) => ({ id, listing, office, fee, vat, min, extras, excl, hand, tags });
  const X = (svc, price, vat, perMonth) => ({ svc, price, vat, perMonth: !!perMonth });
  const OFFERS = [
    O("S1-A", "S1", "Lindvale Realty", { pct: 2.5 }, false, 0, [], 3, 5115.0, ["sale", "percentage fee", "VAT on top"]),
    O("S1-B", "S1", "Northquay Homes", { pct: 3.0 }, true, 0, [], 3, 4950.0, ["sale", "percentage fee", "VAT included"]),
    O("S1-C", "S1", "Brightmoor Property", { fixed: 3900 }, false, 0, [X("photography", 180, false), X("floor plan", 60, false)], 4, 5133.6, ["sale", "fixed fee", "VAT on top", "services outside fee"]),
    O("S1-D", "S1", "Kestle & Rowe", { pct: 1.9 }, true, 3500, [X("portal ads", 95, false, true)], 6, 4206.8, ["sale", "percentage fee", "minimum fee", "services outside fee", "exclusivity over limit"]),
    O("S1-E", "S1", "Ashgrove Estates", { pct: 2.0 }, false, 4000, [], 2, 4960.0, ["sale", "percentage fee", "VAT on top", "minimum fee"]),
    O("S2-F", "S2", "Lindvale Realty", { pct: 2.0 }, false, 0, [X("staging", 600, false)], 4, 11160.0, ["sale", "percentage fee", "VAT on top", "services outside fee"]),
    O("S2-G", "S2", "Pellbrook Homes", { fixed: 9000 }, true, 0, [], 6, 9000.0, ["sale", "fixed fee", "VAT included"]),
    O("S2-H", "S2", "Northquay Homes", { pct: 2.2 }, true, 0, [X("staging", 450, true)], 3, 9690.0, ["sale", "percentage fee", "VAT included", "services outside fee"]),
    O("S2-I", "S2", "Saltmere Realty", { pct: 1.8 }, false, 0, [X("photography", 250, false), X("staging", 500, false)], 6, 10304.4, ["sale", "percentage fee", "VAT on top", "services outside fee"]),
    O("R1-J", "R1", "Brightmoor Property", { months: 1 }, false, 0, [], 1, 682.0, ["rental", "months of rent", "VAT on top"]),
    O("R1-K", "R1", "Kestle & Rowe", { fixed: 450 }, true, 0, [X("tenant screening", 60, false)], 2, 524.4, ["rental", "fixed fee", "VAT included", "services outside fee"]),
    O("R1-L", "R1", "Ashgrove Estates", { months: 0.5 }, false, 400, [X("photography", 80, true)], 3, 576.0, ["rental", "months of rent", "VAT on top", "minimum fee", "services outside fee", "exclusivity over limit"]),
    O("R1-M", "R1", "Pellbrook Homes", { months: 1 }, true, 0, [], 2, 550.0, ["rental", "months of rent", "VAT included"]),
  ];

  // ---- Comparison engine. Flags switch each part of the calculation on or off, so versions differ only in logic.
  const headline = (o, L) => (o.fee.pct != null ? (o.fee.pct / 100) * L.price : o.fee.fixed != null ? o.fee.fixed : o.fee.months * L.price);
  function evaluate(o, f) {
    const L = LISTINGS[o.listing], steps = [];
    let fee = headline(o, L);
    steps.push(o.fee.pct != null ? `${o.fee.pct}% × ${eur(L.price)} = ${eur(r2(fee))}` : o.fee.fixed != null ? `fixed ${eur(fee)}` : `${o.fee.months} × monthly rent ${eur(L.price)} = ${eur(r2(fee))}`);
    if (f.min && o.min && fee < o.min) { fee = o.min; steps.push(`below the minimum, so ${eur(o.min)}`); }
    if (f.vat && !o.vat) { fee = fee * (1 + VAT); steps.push(`+ VAT ${VAT * 100}% = ${eur(r2(fee))}`); } else steps.push(o.vat ? "VAT included" : "VAT not added");
    let extras = 0; const missing = [];
    if (f.extras) for (const x of o.extras) if (L.needs.includes(x.svc)) {
      const n = x.perMonth ? o.excl : 1, c = x.price * n * (x.vat ? 1 : 1 + VAT); extras += c; missing.push(x.svc);
      steps.push(`+ ${x.svc} ${eur(x.price)}${x.perMonth ? ` × ${n} months` : ""}${x.vat ? "" : " + VAT"} = ${eur(r2(c))}`);
    }
    const compliant = f.excl ? o.excl <= L.maxExcl : true;
    return { total: r2(fee + extras), feeOnly: r2(fee), missing, compliant, steps };
  }
  function rankListing(lid, f) {
    const offers = OFFERS.filter((o) => o.listing === lid).map((o) => ({ o, e: evaluate(o, f) }));
    const ok = offers.filter((x) => x.e.compliant).sort((a, b) => a.e.total - b.e.total);
    const out = {}; offers.forEach((x) => (out[x.o.id] = { total: x.e.total, compliant: x.e.compliant, rank: x.e.compliant ? String(ok.indexOf(x) + 1) : "excluded", missing: x.e.missing }));
    return out;
  }
  const VERSIONS = {
    "Headline sort (v1, synthetic)": { vat: false, min: false, extras: false, excl: false },
    "Comparison v2 (synthetic)": { vat: true, min: true, extras: false, excl: true },
    "Comparison v3 (synthetic)": { vat: true, min: true, extras: true, excl: false },
  };
  const REF = { vat: true, min: true, extras: true, excl: true };
  const runVersion = (f) => Object.assign({}, ...Object.keys(LISTINGS).map((l) => rankListing(l, f)));

  // ---- Test set for the shared scorer: expected values come from the hand-worked totals and the listing's rules.
  const refOut = runVersion(REF);
  const CASES = OFFERS.map((o) => {
    const L = LISTINGS[o.listing], e = evaluate(o, REF);
    return { id: o.id, title: `${L.what} · ${o.office}`, tags: o.tags, why: o.tags.includes("exclusivity over limit") ? `The seller accepts at most ${L.maxExcl} months of exclusivity; this offer asks for ${o.excl}.` : undefined,
      expected: { total: o.hand, compliant: e.compliant, rank: refOut[o.id].rank, missing: e.missing } };
  });
  const FIELDS = [
    { key: "total", label: "Total cost to the seller, incl. VAT", type: "num", tol: 0.01, critical: true },
    { key: "missing", label: "Required services outside the fee", type: "set" },
    { key: "compliant", label: "Within the exclusivity limit", type: "bool" },
    { key: "rank", label: "Rank among acceptable offers", type: "label", critical: true },
  ];
  const offerText = (o) => {
    const L = LISTINGS[o.listing];
    const fee = o.fee.pct != null ? `${o.fee.pct}% of the sale price` : o.fee.fixed != null ? `${eur(o.fee.fixed)} fixed` : o.fee.months === 1 ? "one month's rent" : `${o.fee.months * 100}% of one month's rent`;
    const inc = L.needs.filter((s) => !o.extras.some((x) => x.svc === s));
    return `<div class="small" style="margin:6px 0"><b>${esc(o.office)}</b>: brokerage fee ${fee}${o.vat ? ", VAT included" : " + VAT"}${o.min ? `, minimum ${eur(o.min)}${o.vat ? "" : " + VAT"}` : ""}. Fee covers: ${inc.map(esc).join(", ")}.${o.extras.length ? " Not in the fee: " + o.extras.map((x) => `${esc(x.svc)} ${eur(x.price)}${x.vat ? "" : " + VAT"}${x.perMonth ? " per month of the exclusive period" : ""}`).join(", ") + "." : ""} Exclusive agreement: ${o.excl} month${o.excl > 1 ? "s" : ""}.</div>`;
  };

  // ---- Listing view: hand-worked breakdown and a headline-versus-total chart.
  let cur = "S1";
  function renderListing() {
    const L = LISTINGS[cur];
    document.getElementById("kdl-tabs").innerHTML = Object.keys(LISTINGS).map((k) => `<button class="${k === cur ? "on" : ""}" data-k="${k}">${k} · ${esc(LISTINGS[k].what)}</button>`).join("");
    [...document.getElementById("kdl-tabs").querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.k; renderListing(); }));
    document.getElementById("kdl-need").innerHTML = `<div class="label">What the seller entered</div><div class="small">${esc(L.what)}, ${L.kind === "sale" ? "expected price €" + L.price.toLocaleString("en-GB") : "rent €" + L.price + " a month"}.<br>Needs: ${L.needs.map(esc).join(", ")}.<br>Accepts an exclusive agreement of at most ${L.maxExcl} month${L.maxExcl > 1 ? "s" : ""}.</div><div class="label" style="margin-top:12px">Applications as the brokers wrote them</div>${OFFERS.filter((o) => o.listing === cur).map(offerText).join("")}`;
    const rows = OFFERS.filter((o) => o.listing === cur).map((o) => ({ o, e: evaluate(o, REF), h: headline(o, L), r: refOut[o.id] })).sort((a, b) => a.e.total - b.e.total);
    const max = Math.max(...rows.map((x) => Math.max(x.e.total, x.h))), W = 420, rowH = 34, lab = 132;
    let s = `<svg viewBox="0 0 ${W} ${rows.length * rowH + 22}" width="100%" role="img" aria-label="Headline fee figure against total cost for each offer">`;
    rows.forEach((x, i) => { const y = i * rowH + 6, sc = (v) => (v / max) * (W - lab - 70);
      s += `<text x="0" y="${y + 13}" font-size="12" fill="#17181c">${esc(x.o.id)} ${esc(x.o.office.split(" ")[0])}</text>`;
      s += `<rect x="${lab}" y="${y}" width="${sc(x.h).toFixed(1)}" height="9" fill="#c9cfdb"/><rect x="${lab}" y="${y + 11}" width="${sc(x.e.total).toFixed(1)}" height="11" fill="${x.e.compliant ? "#2f5bea" : "#b3261e"}" opacity="${x.e.compliant ? 1 : 0.55}"/>`;
      s += `<text x="${lab + sc(x.e.total) + 6}" y="${y + 21}" font-size="11" fill="#5d6170">${eur(x.e.total)}</text>`; });
    s += `</svg><div class="note small"><span style="display:inline-block;width:12px;height:8px;background:#c9cfdb"></span> headline figure as written · <span style="display:inline-block;width:12px;height:8px;background:#2f5bea"></span> real total incl. VAT and extras · <span style="display:inline-block;width:12px;height:8px;background:#b3261e;opacity:.55"></span> breaks the exclusivity limit</div>`;
    document.getElementById("kdl-chart").innerHTML = `<div class="label">Headline figure vs real total</div>${s}`;
    document.getElementById("kdl-break").innerHTML = `<table><tr><th>Rank</th><th>Offer</th><th>How the total is worked out</th><th>Total</th><th>Hand-worked</th><th>Exclusivity</th></tr>${rows.map((x) => `<tr><td>${x.r.rank === "excluded" ? '<span class="pill bad">excluded</span>' : `<span class="pill ${x.r.rank === "1" ? "good" : "info"}">${x.r.rank}</span>`}</td><td><span class="mono">${x.o.id}</span><div class="note">${esc(x.o.office)}</div></td><td class="small">${x.e.steps.map(esc).join("<br>")}</td><td class="mono">${eur(x.e.total)}</td><td>${Math.abs(x.e.total - x.o.hand) < 0.005 ? '<span class="pill good">matches</span>' : `<span class="pill bad">hand says ${eur(x.o.hand)}</span>`}</td><td class="small">${x.o.excl} mo ${x.o.excl > L.maxExcl ? `<span class="pill bad">over ${L.maxExcl}</span>` : ""}</td></tr>`).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    renderListing();
    window.ReleaseScorer.mount({
      mount: "kdl-scorer", slug: "koduline-offers", cases: CASES, fields: FIELDS,
      releases: Object.fromEntries(Object.entries(VERSIONS).map(([n, f]) => [n, runVersion(f)])),
      renderInput: (c) => offerText(OFFERS.find((o) => o.id === c.id)),
      criticalLabel: "Wrong total or rank", criticalNote: "A wrong total or rank can put a seller on the offer that ends up costing more.",
    });
  });
})();
