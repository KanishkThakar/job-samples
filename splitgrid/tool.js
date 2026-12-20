/* Settlement split test set (demo). Synthetic checkout receipts and supplier agreements with planted traps
   (returns in a later week, receipt-level discounts, a shared barcode, a commission change mid-month, a refund
   to a gift card, turnover-based rent on the wrong base, rounding), hand-marked amounts for the retailer, each
   supplier and the property owner, and a scorer for any settlement version. All stores, suppliers, products,
   EANs (prefix 999, not real GS1 numbers), receipts and amounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const kr = (o) => (o < 0 ? "−" : "") + (Math.abs(o) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const krS = (o) => (o > 0 ? "+" : "") + kr(o);
  // EAN-13 check digit (standard GS1 weighting). The 999 prefix keeps every code obviously fake.
  const ean = (d12) => d12 + ((10 - (d12.split("").reduce((s, c, i) => s + (+c) * (i % 2 ? 3 : 1), 0) % 10)) % 10);
  // Half away from zero, integer öre in, integer öre out: amount × bp / 10000.
  const share = (ore, bp) => Math.sign(ore) * Math.floor((Math.abs(ore) * bp + 5000) / 10000);

  const PARTIES = { retailer: "Retailer", vralla: "Vralla Kaffe", brakvo: "Brakvo Textil", sylmo: "Sylmo Keramik", tessik: "Tessik Ljus", owner: "Property owner" };
  const SUPPLIERS = ["vralla", "brakvo", "sylmo", "tessik"];
  // Product register in feed order. SK-MUG was registered with the same EAN as VK-MUG (the shared-barcode trap).
  const ART = {
    "VK-KAF450": { name: "Ground coffee 450 g", sup: "vralla", ean: ean("999100000101"), price: 8990 },
    "VK-MUG": { name: "Travel mug", sup: "vralla", ean: ean("999100000202"), price: 14900 },
    "BT-SCARF": { name: "Wool scarf", sup: "brakvo", ean: ean("999200000105"), price: 39900 },
    "BT-SOCK": { name: "Socks, 2-pack", sup: "brakvo", ean: ean("999200000206"), price: 12900 },
    "SK-BOWL": { name: "Stoneware bowl", sup: "sylmo", ean: ean("999300000109"), price: 24900 },
    "SK-MUG": { name: "Stoneware mug", sup: "sylmo", ean: ean("999100000202"), price: 14900 },
    "TL-CANDLE": { name: "Block candle", sup: "tessik", ean: ean("999400000103"), price: 7900 },
    "OWN-CARD": { name: "Greeting card (own stock)", sup: "retailer", ean: ean("999900000108"), price: 3500 },
    "OWN-NOTE": { name: "Notebook (own stock)", sup: "retailer", ean: ean("999900000209"), price: 4900 },
    "GIFTCARD": { name: "Gift card", giftcard: true, ean: ean("999000000004") },
  };
  const REGISTER = Object.keys(ART);
  // Synthetic agreements. keep = commission the retailer keeps, in basis points; unit = fixed price per unit sold.
  const AGREEMENTS = {
    vralla: { type: "commission", terms: [{ from: "2027-01-01", keep: 2500 }, { from: "2027-03-15", keep: 3000 }] },
    brakvo: { type: "commission", terms: [{ from: "2027-01-01", keep: 3000 }] },
    sylmo: { type: "commission", terms: [{ from: "2027-01-01", keep: 3500 }] },
    tessik: { type: "unit", unit: 4200 },
  };
  const RENT_BP = 700; // turnover-based rent: 7 % of goods turnover in the period
  const agreementText = {
    vralla: "commission: retailer keeps 25 %, 30 % from 15 Mar 2027", brakvo: "commission: retailer keeps 30 %", sylmo: "commission: retailer keeps 35 %",
    tessik: "invoice agreement: 42.00 kr per candle sold, whatever the shelf price", owner: "turnover rent: 7 % of goods sold, after discounts and returns; gift card sales are not turnover",
  };
  const keepOn = (sup, date) => AGREEMENTS[sup].terms.filter((t) => t.from <= date).pop().keep;

  const L = (art, qty, extra) => ({ art, qty, ...(extra || {}) });
  const R = (no, date, lines, more) => ({ no, date, lines, ...(more || {}) });
  // expected = amounts marked by hand (kr). The reference split below must reproduce every one of them.
  const CASES = [
    { id: "S01", title: "Ordinary week, card payments", tags: ["clean"], from: "2027-03-01", to: "2027-03-07",
      receipts: [R("R1001", "2027-03-02", [L("VK-KAF450", 2), L("BT-SOCK", 1)]), R("R1002", "2027-03-04", [L("OWN-CARD", 1), L("TL-CANDLE", 1)]), R("R1003", "2027-03-06", [L("SK-BOWL", 1)])],
      expected: { vralla: 134.85, brakvo: 90.3, sylmo: 161.85, tessik: 42.0, owner: 47.03, retailer: 195.77 },
      why: "Every version should get a plain week exactly right." },
    { id: "S02", title: "Ordinary week, scarf paid partly with a gift card", tags: ["clean", "gift card"], from: "2027-03-08", to: "2027-03-14",
      receipts: [R("R1101", "2027-03-09", [L("BT-SCARF", 1)], { tender: [["gift card", 30000], ["card", 9900]] }), R("R1102", "2027-03-12", [L("VK-KAF450", 3), L("OWN-NOTE", 1)])],
      expected: { vralla: 202.28, brakvo: 279.3, owner: 50.24, retailer: 185.88 },
      why: "Paying with a gift card is only a payment method; the scarf is still turnover for the rent." },
    { id: "S03", title: "Mug sold on 10 Mar, returned on 23 Mar", tags: ["return", "later period"], from: "2027-03-22", to: "2027-03-28",
      history: [R("R0950", "2027-03-10", [L("VK-MUG", 1), L("BT-SOCK", 1)])],
      receipts: [R("R1201", "2027-03-23", [L("VK-MUG", -1)], { orig: "R0950", refund: "card" }), R("R1202", "2027-03-24", [L("VK-KAF450", 2)]), R("R1203", "2027-03-26", [L("BT-SCARF", 1)])],
      expected: { vralla: 14.11, brakvo: 279.3, owner: 30.09, retailer: 106.3 },
      why: "The return must be clawed back from Vralla at the terms of the original sale (25 %), not ignored and not at the new 30 %." },
    { id: "S04", title: "Member discount of 50 kr on the whole receipt", tags: ["discount"], from: "2027-03-01", to: "2027-03-07",
      receipts: [R("R1301", "2027-03-05", [L("BT-SCARF", 1), L("VK-MUG", 1), L("OWN-CARD", 1)], { disc: 5000 })],
      expected: { vralla: 102.17, brakvo: 255.35, owner: 37.31, retailer: 138.17 },
      why: "The 50 kr is spread over the three lines by value (34.22 + 12.78 + 3.00), so each supplier carries its part." },
    { id: "S05", title: "Vralla monthly settlement across the 15 Mar commission change", tags: ["rate change"], from: "2027-03-01", to: "2027-03-31",
      receipts: [R("R1401", "2027-03-08", [L("VK-KAF450", 4)]), R("R1402", "2027-03-19", [L("VK-KAF450", 2), L("VK-MUG", 1)]), R("R1403", "2027-03-29", [L("VK-MUG", 1)])],
      expected: { vralla: 604.16, owner: 58.62, retailer: 174.62 },
      why: "Sales before 15 Mar use 25 %, sales from 15 Mar use 30 %; using the month-end rate for all of them underpays Vralla." },
    { id: "S06", title: "Sylmo mug sold under Vralla's barcode", tags: ["barcode"], from: "2027-03-22", to: "2027-03-28",
      receipts: [R("R1501", "2027-03-25", [L("SK-MUG", 1), L("SK-BOWL", 1)]), R("R1502", "2027-03-27", [L("VK-MUG", 1)])],
      expected: { vralla: 104.3, sylmo: 258.7, owner: 38.29, retailer: 145.71 },
      why: "Both mugs scan as the same EAN. The article code on the receipt line says which supplier owns the goods." },
    { id: "S07", title: "Socks returned two days later, refunded to a gift card", tags: ["return", "gift card"], from: "2027-03-08", to: "2027-03-14",
      receipts: [R("R1601", "2027-03-09", [L("BT-SCARF", 1), L("BT-SOCK", 1)]), R("R1602", "2027-03-12", [L("BT-SOCK", -1)], { orig: "R1601", refund: "gift card" }), R("R1603", "2027-03-13", [L("VK-KAF450", 2)])],
      expected: { vralla: 134.85, brakvo: 279.3, owner: 40.52, retailer: 124.13 },
      why: "No cash left the till, but the sale is reversed: Brakvo is not owed for the socks and the rent base drops." },
    { id: "S08", title: "Gift card sold, later spent on candles", tags: ["rent base", "gift card"], from: "2027-03-22", to: "2027-03-28",
      receipts: [R("R1701", "2027-03-23", [L("GIFTCARD", 1, { price: 50000 })]), R("R1702", "2027-03-24", [L("BT-SCARF", 1), L("OWN-NOTE", 1)]), R("R1703", "2027-03-26", [L("TL-CANDLE", 3)], { tender: [["gift card", 23700]] })],
      expected: { brakvo: 279.3, tessik: 126.0, owner: 47.95, retailer: 231.75 },
      why: "Rent is due on the candles when they are sold, not on the gift card when it is sold." },
    { id: "S09", title: "Eight single-item receipts", tags: ["rounding"], from: "2027-03-01", to: "2027-03-07",
      receipts: [R("R1801", "2027-03-01", [L("VK-KAF450", 1)]), R("R1802", "2027-03-02", [L("VK-KAF450", 1)]), R("R1803", "2027-03-02", [L("BT-SOCK", 1)]), R("R1804", "2027-03-03", [L("VK-KAF450", 1)]),
        R("R1805", "2027-03-04", [L("BT-SOCK", 1)]), R("R1806", "2027-03-05", [L("VK-KAF450", 1)]), R("R1807", "2027-03-06", [L("BT-SOCK", 1)]), R("R1808", "2027-03-07", [L("VK-KAF450", 1)])],
      expected: { vralla: 337.13, brakvo: 270.9, owner: 58.56, retailer: 169.91 },
      why: "The agreements round once per supplier and rate on the period total; rounding every line drifts by a few öre." },
    { id: "S10", title: "10 % receipt discount on candles and coffee", tags: ["discount"], from: "2027-03-22", to: "2027-03-28",
      receipts: [R("R1901", "2027-03-24", [L("TL-CANDLE", 2), L("VK-KAF450", 1)], { disc: 2479 })],
      expected: { vralla: 56.64, tessik: 84.0, owner: 15.62, retailer: 66.85 },
      why: "Tessik is paid a fixed 42.00 kr per candle, so the candles' part of the discount stays with the retailer; Vralla carries its own part." },
  ];

  // Largest-remainder split of a receipt discount over its goods lines, in whole öre (ties go to the earlier line).
  function allocate(lines, disc) {
    const gross = lines.map((l) => l.qty * (l.price != null ? l.price : ART[l.art].price));
    const tot = gross.reduce((a, b) => a + b, 0); if (!disc || !tot) return gross.map(() => 0);
    const raw = gross.map((g) => (disc * g) / tot), base = raw.map(Math.floor); let left = disc - base.reduce((a, b) => a + b, 0);
    raw.map((r, i) => [r - base[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { base[i]++; left--; } });
    return base;
  }
  function goodsLines(rc) {
    const goods = rc.lines.filter((l) => !ART[l.art].giftcard);
    const al = allocate(goods, rc.disc || 0);
    return goods.map((l, i) => { const g = l.qty * (l.price != null ? l.price : ART[l.art].price); return { ...l, gross: g, net: g - al[i], ean: l.ean || ART[l.art].ean }; });
  }
  const ownerOf = (line, opt) => (opt.owner === "ean" ? ART[REGISTER.find((a) => ART[a].ean === line.ean)].sup : ART[line.art].sup);

  // The settlement engine. Each option is a place where real settlement code can go wrong.
  const CORRECT = { owner: "article", discount: "prorata", rateDate: "sale", laterReturns: "original", giftRefund: "reverse", rentBase: "goods", rounding: "total" };
  const OPTIONS = {
    owner: [["article", "Owner from the receipt's article code"], ["ean", "Owner from the first register match on the EAN"]],
    discount: [["prorata", "Receipt discount spread over lines by value"], ["retailer", "Receipt discount left with the retailer"]],
    rateDate: [["sale", "Commission rate valid on the sale date"], ["periodEnd", "Commission rate valid at period end"]],
    laterReturns: [["original", "Return from an earlier period: original sale terms"], ["current", "Return from an earlier period: terms on the return date"], ["ignore", "Return from an earlier period: skipped"]],
    giftRefund: [["reverse", "Refund to gift card reverses the sale"], ["ignore", "Refund to gift card skipped (no cash out)"]],
    rentBase: [["goods", "Rent on goods sold"], ["tillIncGiftSales", "Rent on all till takings, gift card sales included"], ["excludeGiftTender", "Rent excludes goods paid with a gift card"]],
    rounding: [["total", "Round per supplier and rate on the period total"], ["line", "Round every receipt line"]],
  };
  const OPT_LABEL = { owner: "Supplier lookup", discount: "Receipt discounts", rateDate: "Commission rate date", laterReturns: "Returns from earlier periods", giftRefund: "Refunds to a gift card", rentBase: "Rent base", rounding: "Rounding" };
  function settle(cs, opt) {
    const all = (cs.history || []).concat(cs.receipts);
    const groups = {}; const lineShares = {}; let goods = 0, giftSales = 0, giftTender = 0; const rentParts = [];
    const add = (sup, key, basis) => {
      if (sup === "retailer") return;
      const ag = AGREEMENTS[sup]; let amt;
      if (ag.type === "unit") { amt = basis.qty * ag.unit; (groups[sup + "|unit"] = groups[sup + "|unit"] || { sup, unitAmt: 0 }).unitAmt += amt; lineShares[sup] = (lineShares[sup] || 0) + amt; return; }
      const g = (groups[sup + "|" + key] = groups[sup + "|" + key] || { sup, keep: key, basis: 0 }); g.basis += basis.amt;
      lineShares[sup] = (lineShares[sup] || 0) + share(basis.amt, 10000 - key);
    };
    for (const rc of cs.receipts) {
      for (const l of rc.lines) if (ART[l.art].giftcard) giftSales += l.qty * l.price;
      if (rc.orig) {
        const o = all.find((x) => x.no === rc.orig); const earlier = o.date < cs.from;
        if (rc.refund === "gift card" && opt.giftRefund === "ignore") continue;
        if (earlier && opt.laterReturns === "ignore") continue;
        const ol = goodsLines(o);
        for (const l of rc.lines) {
          const src = ol.find((x) => x.art === l.art); const unitNet = src.net / src.qty, unitGross = src.gross / src.qty;
          const net = unitNet * l.qty, basisAmt = opt.discount === "retailer" ? unitGross * l.qty : net;
          const sup = ownerOf({ art: l.art, ean: src.ean }, opt);
          const termDate = earlier && opt.laterReturns === "current" ? (opt.rateDate === "sale" ? rc.date : cs.to) : opt.rateDate === "sale" ? o.date : cs.to;
          goods += net; rentParts.push(net);
          add(sup, sup !== "retailer" && AGREEMENTS[sup].type === "commission" ? keepOn(sup, termDate) : 0, { amt: basisAmt, qty: l.qty });
        }
        continue;
      }
      const gl = goodsLines(rc);
      for (const l of gl) {
        const sup = ownerOf(l, opt); goods += l.net; rentParts.push(l.net);
        add(sup, sup !== "retailer" && AGREEMENTS[sup].type === "commission" ? keepOn(sup, opt.rateDate === "sale" ? rc.date : cs.to) : 0, { amt: opt.discount === "retailer" ? l.gross : l.net, qty: l.qty });
      }
      if (gl.length) for (const [t, a] of rc.tender || []) if (t === "gift card") giftTender += a;
    }
    const out = { retailer: 0, owner: 0 };
    if (opt.rounding === "line") { for (const s in lineShares) out[s] = lineShares[s]; }
    else for (const g of Object.values(groups)) out[g.sup] = (out[g.sup] || 0) + (g.unitAmt != null ? g.unitAmt : share(g.basis, 10000 - g.keep));
    const extra = opt.rentBase === "tillIncGiftSales" ? [giftSales] : opt.rentBase === "excludeGiftTender" ? [-giftTender] : [];
    if (opt.rounding === "line") out.owner = rentParts.concat(extra).reduce((s, b) => s + share(b, RENT_BP), 0);
    else out.owner = share(rentParts.concat(extra).reduce((a, b) => a + b, 0), RENT_BP);
    out.retailer = goods - out.owner - SUPPLIERS.reduce((s, p) => s + (out[p] || 0), 0);
    return out;
  }
  const netGoods = (cs) => settle(cs, CORRECT); // reference split
  const GOLD = Object.fromEntries(CASES.map((c) => [c.id, netGoods(c)]));
  const handCheck = CASES.map((c) => { const g = GOLD[c.id]; const keys = new Set(Object.keys(g).concat(Object.keys(c.expected))); const bad = [...keys].filter((k) => Math.round((c.expected[k] || 0) * 100) !== (g[k] || 0)); return { id: c.id, ok: !bad.length, bad }; });

  const VERSIONS = {
    "Settlement v1 (synthetic)": { owner: "ean", discount: "retailer", rateDate: "periodEnd", laterReturns: "ignore", giftRefund: "ignore", rentBase: "tillIncGiftSales", rounding: "line" },
    "Settlement v2 (synthetic)": { owner: "article", discount: "prorata", rateDate: "sale", laterReturns: "current", giftRefund: "reverse", rentBase: "excludeGiftTender", rounding: "total" },
  };
  const runVersion = (opt) => Object.fromEntries(CASES.map((c) => [c.id, settle(c, opt)]));

  // Scorer: works on any output {caseId: {party: öre}}. Rounding = every party within 1.00 kr.
  const ROUND_TOL = 100;
  function score(out) {
    const rows = CASES.map((c) => {
      const g = GOLD[c.id], o = out[c.id] || {}; const keys = [...new Set(Object.keys(g).concat(Object.keys(o)))];
      const diff = Object.fromEntries(keys.map((k) => [k, (o[k] || 0) - (g[k] || 0)]));
      const vals = Object.values(diff); const maxAbs = Math.max(0, ...vals.map(Math.abs));
      const P = vals.filter((v) => v > 0).reduce((a, b) => a + b, 0), N = vals.filter((v) => v < 0).reduce((a, b) => a - b, 0);
      const status = !out[c.id] ? "missing" : maxAbs === 0 ? "exact" : maxAbs <= ROUND_TOL ? "rounding" : "wrong";
      const big = status === "wrong";
      const supOver = big ? SUPPLIERS.reduce((s, p) => s + Math.max(0, diff[p] || 0), 0) : 0;
      const supUnder = big ? SUPPLIERS.reduce((s, p) => s + Math.max(0, -(diff[p] || 0)), 0) : 0;
      const wrongParty = big ? Math.min(P, N) : 0;
      const isReturn = c.tags.includes("return"); const missedReturn = isReturn && !!out[c.id] && P - N > ROUND_TOL; // refund never taken off the split
      const returnWrongTerms = isReturn && !missedReturn && big;
      return { c, diff, status, maxAbs, imbalance: P - N, supOver, supUnder, wrongParty, ownerErr: diff.owner || 0, isReturn, missedReturn, returnWrongTerms };
    });
    const sum = (f) => rows.reduce((s, r) => s + f(r), 0);
    return { rows, n: rows.length, exact: sum((r) => r.status === "exact"), rounding: sum((r) => r.status === "rounding"), wrong: sum((r) => r.status === "wrong" || r.status === "missing"),
      roundingOre: sum((r) => (r.status === "rounding" ? Object.values(r.diff).reduce((a, v) => a + Math.abs(v), 0) : 0)),
      supOver: sum((r) => r.supOver), supUnder: sum((r) => r.supUnder), wrongParty: sum((r) => r.wrongParty), ownerAbs: sum((r) => (r.status === "wrong" ? Math.abs(r.ownerErr) : 0)),
      unbalanced: sum((r) => (r.imbalance !== 0 ? 1 : 0)), returnsN: sum((r) => (r.isReturn ? 1 : 0)), returnsMissed: sum((r) => (r.missedReturn ? 1 : 0)), returnsWrongTerms: sum((r) => (r.returnWrongTerms ? 1 : 0)) };
  }

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  let current = Object.keys(VERSIONS)[1], build = { ...VERSIONS["Settlement v1 (synthetic)"] }, pasted = null, sel = "S03";
  const partyKeys = ["retailer", ...SUPPLIERS, "owner"];
  const toKr = (out) => Object.fromEntries(Object.entries(out).map(([id, o]) => [id, Object.fromEntries(Object.entries(o).filter(([, v]) => v !== 0).map(([k, v]) => [k, v / 100]))]));
  const fromKr = (j) => Object.fromEntries(Object.entries(j).map(([id, o]) => [id, Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, Math.round(+v * 100)]))]));
  function outputs() { return current === "__own" ? runVersion(build) : current === "__paste" ? pasted || {} : runVersion(VERSIONS[current]); }
  function receiptHtml(rc, cs) {
    const gl = goodsLines(rc); const gift = rc.lines.filter((l) => ART[l.art].giftcard);
    const earlier = rc.date < cs.from;
    return `<div class="sgd-rc${earlier ? " sgd-old" : ""}"><div class="mono small"><b>${esc(rc.no)}</b> · ${esc(rc.date)}${earlier ? " · earlier period" : ""}${rc.orig ? ` · return of ${esc(rc.orig)}, refund to ${esc(rc.refund)}` : ""}</div>
      ${gift.map((l) => `<div class="mono small sgd-ln"><span>GIFTCARD · gift card sold</span><span>${kr(l.price)}</span></div>`).join("")}
      ${gl.map((l) => `<div class="mono small sgd-ln"><span>${l.qty} × ${esc(l.art)} · ${esc(ART[l.art].name)} <span class="note">EAN ${esc(l.ean)}</span></span><span>${kr(l.gross)}${l.net !== l.gross ? ` <span class="note">(${kr(l.net - l.gross)})</span>` : ""}</span></div>`).join("")}
      ${rc.disc ? `<div class="mono small sgd-ln"><span>Receipt discount</span><span>−${kr(rc.disc)}</span></div>` : ""}
      ${rc.tender ? `<div class="mono small note">Paid: ${rc.tender.map(([t, a]) => `${esc(t)} ${kr(a)}`).join(" + ")}</div>` : ""}</div>`;
  }
  function render() {
    const out = outputs(), s = score(out); const v1 = Object.keys(VERSIONS)[0];
    const base = current === v1 ? null : score(runVersion(VERSIONS[v1]));
    $("sgd-build").style.display = current === "__own" ? "" : "none";
    $("sgd-paste").style.display = current === "__paste" ? "" : "none";
    $("sgd-tabs").innerHTML = Object.keys(VERSIONS).concat(["__own", "__paste"]).map((n) => `<button class="${n === current ? "on" : ""}" data-v="${esc(n)}">${n === "__own" ? "Build your own" : n === "__paste" ? "Paste an output" : esc(n)}</button>`).join("");
    const stat = (label, v, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    $("sgd-stats").innerHTML = stat("Cases exact to the öre", `${s.exact}/${s.n}`, `${s.rounding} off by rounding only (${s.roundingOre} öre in total), ${s.wrong} wrong`, s.exact < s.n) +
      stat("Paid to the wrong party", kr(s.wrongParty) + " kr", `Suppliers overpaid ${kr(s.supOver)} kr, underpaid ${kr(s.supUnder)} kr · rent off by ${kr(s.ownerAbs)} kr`, s.wrongParty > 0 || s.supOver > 0 || s.supUnder > 0) +
      stat("Returns missed", `${s.returnsMissed}/${s.returnsN}`, `${s.returnsWrongTerms} booked at the wrong terms · ${s.unbalanced} case${s.unbalanced === 1 ? "" : "s"} where the split does not add up to the net goods sold${base ? ` · ${base.rows.filter((b, i) => b.status !== "wrong" && s.rows[i].status === "wrong").length} newly broken vs v1` : ""}`, s.returnsMissed > 0 || s.returnsWrongTerms > 0 || s.unbalanced > 0);
    const cell = (v) => { const a = Math.abs(v); const cls = a === 0 ? "" : a <= ROUND_TOL ? "sgd-r" : "sgd-x"; return `<td class="mono ${cls}">${a === 0 ? "·" : krS(v)}</td>`; };
    $("sgd-grid").innerHTML = `<table><tr><th>Case</th>${partyKeys.map((p) => `<th>${esc(PARTIES[p])}</th>`).join("")}<th>Result</th></tr>${s.rows.map((r) => `<tr data-c="${r.c.id}" class="${r.c.id === sel ? "sgd-sel" : ""}"><td><b>${r.c.id}</b> <span class="note small">${r.c.tags.map(esc).join(", ")}</span></td>${partyKeys.map((p) => cell(r.diff[p] || 0)).join("")}<td><span class="pill ${r.status === "exact" ? "good" : r.status === "rounding" ? "warn" : "bad"}">${r.status}</span>${r.missedReturn ? ' <span class="pill bad">missed return</span>' : ""}${base && base.rows.find((b) => b.c.id === r.c.id).status !== "wrong" && r.status === "wrong" ? ' <span class="pill bad">newly broken vs v1</span>' : ""}${r.imbalance ? ' <span class="pill bad">unbalanced</span>' : ""}</td></tr>`).join("")}</table>`;
    const cs = CASES.find((c) => c.id === sel), r = s.rows.find((x) => x.c.id === sel), o = out[sel] || {}, g = GOLD[sel];
    const involved = partyKeys.filter((p) => g[p] || o[p] || p === "retailer" || p === "owner");
    $("sgd-case").innerHTML = `<div class="label">${esc(cs.id)} · ${esc(cs.title)}</div><div class="small note">Settlement period ${esc(cs.from)} to ${esc(cs.to)}</div>
      ${(cs.history || []).map((rc) => receiptHtml(rc, cs)).join("")}${cs.receipts.map((rc) => receiptHtml(rc, cs)).join("")}
      <div class="small" style="margin-top:8px">${involved.filter((p) => agreementText[p]).map((p) => `<div><b>${esc(PARTIES[p])}</b>: ${esc(agreementText[p])}</div>`).join("")}</div>
      <div class="note small" style="margin-top:6px">Why this case exists: ${esc(cs.why)}</div>`;
    $("sgd-report").innerHTML = `<div class="label">Payout report for ${esc(cs.id)}</div><table><tr><th>Party</th><th>Hand-marked</th><th>This version</th><th>Difference</th></tr>${involved.map((p) => `<tr><td>${esc(PARTIES[p])}</td><td class="mono">${kr(g[p] || 0)}</td><td class="mono">${kr(o[p] || 0)}</td>${cell((o[p] || 0) - (g[p] || 0))}</tr>`).join("")}
      <tr><td><b>Net goods sold</b></td><td class="mono"><b>${kr(involved.reduce((a, p) => a + (g[p] || 0), 0))}</b></td><td class="mono"><b>${kr(Object.values(o).reduce((a, b) => a + b, 0))}</b></td>${cell(r.imbalance)}</tr></table>
      <div class="note small" style="margin-top:6px">Negative supplier amounts are deducted from the next payout. The retailer's line is what stays in the store after suppliers and rent.</div>`;
    const hc = handCheck.filter((h) => h.ok).length;
    $("sgd-check").innerHTML = `Hand-marked amounts reproduced by the reference split: <b>${hc}/${handCheck.length}</b>${hc < handCheck.length ? " · mismatch in " + handCheck.filter((h) => !h.ok).map((h) => h.id).join(", ") : ""}.`;
    if (current !== "__paste") $("sgd-ta").value = JSON.stringify(toKr(out), null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("sgd-build").innerHTML = Object.entries(OPTIONS).map(([k, opts]) => `<label class="small">${esc(OPT_LABEL[k])}<select data-o="${k}">${opts.map(([v, t]) => `<option value="${v}"${build[k] === v ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("");
    $("sgd-build").onchange = (e) => { const k = e.target.dataset && e.target.dataset.o; if (k) { build[k] = e.target.value; render(); } };
    $("sgd-tabs").onclick = (e) => { const b = e.target.closest && e.target.closest("button[data-v]"); if (b) { if (b.dataset.v === "__paste" && !pasted) { try { pasted = fromKr(JSON.parse($("sgd-ta").value || "{}")); } catch (err) { pasted = {}; } } current = b.dataset.v; render(); } };
    $("sgd-grid").onclick = (e) => { const tr = e.target.closest && e.target.closest("tr[data-c]"); if (tr) { sel = tr.dataset.c; render(); } };
    $("sgd-go").onclick = () => { try { pasted = fromKr(JSON.parse($("sgd-ta").value)); $("sgd-msg").textContent = ""; render(); } catch (err) { $("sgd-msg").textContent = "That is not valid JSON: " + err.message; } };
    render();
  });
  void { CASES, GOLD, VERSIONS, CORRECT, settle, score, runVersion, handCheck, allocate, goodsLines, ART };
})();
