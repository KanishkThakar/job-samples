/* Perk funding and reconciliation checks (demo). Synthetic 12-month deposits ("Pots"), a perk catalogue with
   vouchers, virtual-card subscriptions and a 1-year plan, a synthetic rate table and four months of voucher and
   card records with problems planted on purpose. The checker prices every Pot at the rate available when its
   deposit cleared, flags offers and Pots below the margin limit, and matches every voucher and card charge back to a
   cleared deposit. It never reads the planted list; that list is only used to score it. Every perk brand, rate,
   price and ID is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gbp = (x) => (x < 0 ? "−£" : "£") + Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const D = (s) => new Date(s + "T00:00:00Z");
  const iso = (d) => d.toISOString().slice(0, 10);
  const addDays = (s, n) => iso(new Date(D(s).getTime() + n * 864e5));
  const addMonths = (s, n) => { const d = D(s), y = d.getUTCFullYear(), m = d.getUTCMonth() + n, day = d.getUTCDate(); const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return iso(new Date(Date.UTC(y, m, Math.min(day, last)))); };
  const at = (hist, date) => { let v = hist[0][1]; for (const [d, x] of hist) if (d <= date) v = x; return v; };
  const CLOSE = "2026-12-31";

  // Synthetic 12-month fixed rate the partner bank offers on new deposits (annual %). Not a real rate series.
  const RATES = [["2025-11-01", 4.6], ["2026-08-01", 4.4], ["2026-10-15", 4.1], ["2026-11-24", 3.85]];
  // Perk catalogue. Brands are invented. "price" is the retail price over time (per month for Monthly perks);
  // "disc" is the merchant discount on vouchers over time. An offer = perk + required deposit, fixed 12 months.
  const PERKS = [
    { id: "P1", name: "Flickbox Premium", cat: "Streaming", billing: "Monthly", via: "card", deposit: 6000, launched: "2025-11-01", price: [["2025-11-01", 17.99], ["2026-11-10", 19.49]] },
    { id: "P2", name: "Tunewave Individual", cat: "Streaming", billing: "Monthly", via: "card", deposit: 4500, launched: "2025-11-01", price: [["2025-11-01", 11.99]] },
    { id: "P3", name: "Promptly Plus", cat: "AI Tools", billing: "Monthly", via: "card", deposit: 7000, launched: "2025-11-01", price: [["2025-11-01", 19.99]] },
    { id: "P4", name: "Shopwell voucher", cat: "Shopping", billing: "Voucher", via: "voucher", deposit: 1000, launched: "2026-08-01", face: 40, disc: [["2026-08-01", 0.12]] },
    { id: "P5", name: "Grocerona voucher", cat: "Shopping", billing: "Voucher", via: "voucher", deposit: 1000, launched: "2026-08-01", face: 40, disc: [["2026-08-01", 0.14], ["2026-12-01", 0.10]] },
    { id: "P6", name: "Stayzo travel voucher", cat: "Travel", billing: "Voucher", via: "voucher", deposit: 1500, launched: "2026-08-01", face: 60, disc: [["2026-08-01", 0.15]] },
    { id: "P7", name: "Vaultguard VPN", cat: "Digital Security", billing: "1-year plan", via: "card", deposit: 1250, launched: "2026-08-01", price: [["2026-08-01", 44.99]] },
  ];
  const PK = Object.fromEntries(PERKS.map((p) => [p.id, p]));
  // The perk value shown on the offer, fixed when the offer went live.
  const listedValue = (p) => p.via === "voucher" ? p.face : p.billing === "Monthly" ? +(12 * p.price[0][1]).toFixed(2) : p.price[0][1];
  const listedCost = (p) => p.via === "voucher" ? +(p.face * (1 - p.disc[0][1])).toFixed(2) : listedValue(p);

  // ---------- synthetic records ----------
  function build() {
    const r = rng(20261231), deposits = [], vouchers = [], card = [], planted = [];
    let potN = 90100, vN = 9300100, cN = 9700100, reqN = 9500100, cuN = 9001;
    const pick = (a) => a[Math.floor(r() * a.length)];
    const ts = (date, h, m, s) => `${date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}Z`;
    const plant = (type, id, note) => planted.push({ type, id, note });
    function cardCharges(pot, perk, from, count, until) {
      const n = perk.billing === "Monthly" ? 12 : 1;
      for (let k = 0; k < count; k++) {
        const d = addMonths(from, k); if (d > until) break;
        const amt = at(perk.price, d);
        const rec = { id: "CTX-" + cN++, pot: pot.id, card: "VC-" + pot.id.slice(4), merchant: perk.name.toUpperCase(), amount: amt, date: d };
        card.push(rec);
        if (k < n && amt > listedValue(perk) / n + 0.005) plant("price_above_funded", rec.id, `${perk.name} billed ${gbp(amt)} against ${gbp(listedValue(perk) / 12)} funded`);
      }
    }
    function newPot(perk, init, lag, cu, status) {
      const pot = { id: "POT-" + potN++, customer: cu || "CU-" + cuN++, perk: perk.id, amount: perk.deposit, initiated: init, status: status || "cleared", cleared: status && status !== "cleared" ? null : addDays(init, lag) };
      deposits.push(pot); return pot;
    }
    function deliver(pot, perk, issueDate, opt = {}) {
      if (perk.via === "voucher") {
        const req = "REQ-" + reqN++, h = 8 + Math.floor(r() * 10), m = Math.floor(r() * 60);
        const face = opt.face || perk.face, cost = +(face * (1 - at(perk.disc, issueDate))).toFixed(2);
        const v = { id: "VCH-" + vN++, pot: opt.potRef || pot.id, perk: perk.name, face, cost, issued: ts(issueDate, h, m, 5), request: req, status: opt.failedFirst ? "failed" : "issued" };
        vouchers.push(v);
        if (opt.failedFirst || opt.dup) vouchers.push({ ...v, id: "VCH-" + vN++, issued: ts(issueDate, h, m, 5 + 41), status: "issued" });
        if (perk.disc.length > 1 && cost > listedCost(perk) + 0.005) plant("cost_above_priced", v.id, `${perk.name} cost ${gbp(cost)}, offer priced at ${gbp(listedCost(perk))}`);
        return v;
      }
      if (perk.billing === "Monthly") cardCharges(pot, perk, issueDate, 12, CLOSE);
      else cardCharges(pot, perk, issueDate, 1, CLOSE);
    }
    // Older Monthly Pots opened in late 2025: their 12-month terms end inside the window.
    const old = [["2025-11-26", 2, 14], ["2025-12-01", 2, 12], ["2025-12-13", 2, 13]];
    for (const [init, lag, n] of old) {
      const perk = PK.P1, pot = newPot(perk, init, lag);
      cardCharges(pot, perk, pot.cleared, n, CLOSE);
      const end = addMonths(pot.cleared, 12);
      card.filter((c) => c.pot === pot.id && c.date >= end).forEach((c) => plant("billed_after_term", c.id, `charge ${c.date} is on or after the term end ${end}`));
    }
    // New Pots, Sep to Dec 2026.
    const weights = [["P1", 3], ["P2", 2], ["P3", 2], ["P4", 4], ["P5", 4], ["P6", 2], ["P7", 2]];
    const bag = weights.flatMap(([id, w]) => Array(w).fill(id));
    const regular = [];
    for (let i = 0; i < 60; i++) {
      const init = addDays("2026-09-01", Math.floor(r() * 108)), lag = Math.floor(r() * 3);
      const perk = PK[pick(bag)], pot = newPot(perk, init, lag);
      deliver(pot, perk, pot.cleared); regular.push(pot);
    }
    // Planted problems and decoys (decoys are correct records that a rough check would flag).
    let p, v;
    p = newPot(PK.P4, "2026-09-18", 1); v = deliver(p, PK.P4, p.cleared, { dup: true }); plant("duplicate_voucher", vouchers[vouchers.length - 1].id, "same request issued twice, 41 s apart");
    p = newPot(PK.P6, "2026-11-06", 0); v = deliver(p, PK.P6, p.cleared, { dup: true }); plant("duplicate_voucher", vouchers[vouchers.length - 1].id, "same request issued twice, 41 s apart");
    p = newPot(PK.P5, "2026-10-08", 1); deliver(p, PK.P5, p.cleared, { failedFirst: true });            // decoy: first attempt failed, retry issued once
    const twice = regular.find((q) => q.perk === "P4");
    p = newPot(PK.P4, addDays(twice.initiated, 20), 1, twice.customer); deliver(p, PK.P4, p.cleared);    // decoy: same customer, second Pot, second voucher
    p = newPot(PK.P5, "2026-10-30", 3); deliver(p, PK.P5, p.cleared);                                    // decoy: initiated in October, cleared and delivered in November
    p = newPot(PK.P5, "2026-11-12", 0, null, "returned"); v = deliver(p, PK.P5, "2026-11-12"); plant("deposit_not_cleared", v.id, "deposit returned by the bank, voucher already issued");
    p = newPot(PK.P6, "2026-12-29", 0, null, "pending"); v = deliver(p, PK.P6, "2026-12-29"); plant("deposit_not_cleared", v.id, "deposit still pending at month close, voucher issued");
    p = newPot(PK.P7, "2026-10-21", 0, null, "returned"); cardCharges(p, PK.P7, "2026-10-21", 1, CLOSE); plant("deposit_not_cleared", card[card.length - 1].id, "deposit returned, 1-year plan already charged");
    p = newPot(PK.P4, "2026-09-24", 2); v = deliver(p, PK.P4, "2026-09-24"); plant("issued_before_clearing", v.id, "voucher issued two days before the deposit cleared");
    p = newPot(PK.P4, "2026-10-02", 1); v = deliver(p, PK.P4, p.cleared, { face: 50 }); plant("wrong_face_value", v.id, "£50 voucher on a £40 offer");
    p = newPot(PK.P6, "2026-11-19", 1); v = deliver(p, PK.P6, p.cleared, { potRef: "POT-" + (potN + 500) }); plant("no_deposit", v.id, "Pot ID on the voucher matches no deposit"); plant("perk_not_delivered", p.id, "the voucher for this Pot carries a wrong Pot ID");
    vouchers.sort((a, b) => a.issued.localeCompare(b.issued)); card.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    return { deposits, vouchers, card, planted };
  }

  // ---------- the checker (reads records, catalogue and rates only) ----------
  const carryOf = (amt, rate, monthIdx) => amt * rate / 100 * (12 - monthIdx) / 12; // interest given up by paying before the deposit's interest arrives at month 12
  function potEconomics(pot, recs, launchMode) {
    const perk = PK[pot.perk];
    const rate = launchMode ? at(RATES, perk.launched) : at(RATES, pot.cleared);
    const income = pot.amount * rate / 100;
    let cost = 0, carry = 0;
    if (perk.via === "voucher") {
      const vs = recs.vByPot[pot.id] || [], issued = vs.filter((x) => x.status === "issued");
      const c = launchMode ? listedCost(perk) : issued.reduce((s, x) => s + x.cost, 0) || +(perk.face * (1 - at(perk.disc, pot.cleared))).toFixed(2);
      cost = c; carry = carryOf(c, rate, 0);
    } else {
      const ch = (recs.cByPot[pot.id] || []).filter((c) => c.date < addMonths(pot.cleared, 12));
      const n = perk.billing === "Monthly" ? 12 : 1;
      for (let k = 0; k < n; k++) {
        const due = addMonths(pot.cleared, k), seen = ch[k];
        const amt = launchMode ? perk.price[0][1] : seen ? seen.amount : at(perk.price, CLOSE); // not yet billed: latest known price
        cost += amt; carry += carryOf(amt, rate, k); void due;
      }
    }
    const margin = income - cost - carry;
    return { rate, income, cost, carry, margin, bps: margin / pot.amount * 1e4 };
  }
  function offerMargin(perk, rate, date) {
    const income = perk.deposit * rate / 100;
    if (perk.via === "voucher") { const c = perk.face * (1 - at(perk.disc, date)); return (income - c - carryOf(c, rate, 0)) / perk.deposit * 1e4; }
    const n = perk.billing === "Monthly" ? 12 : 1, amt = at(perk.price, date); let cost = 0, carry = 0;
    for (let k = 0; k < n; k++) { cost += amt; carry += carryOf(amt, rate, k); }
    return (income - cost - carry) / perk.deposit * 1e4;
  }
  function check(data, limBps, launchMode) {
    const dep = Object.fromEntries(data.deposits.map((d) => [d.id, d]));
    const vByPot = {}, cByPot = {};
    data.vouchers.forEach((v) => (vByPot[v.pot] = vByPot[v.pot] || []).push(v));
    data.card.forEach((c) => (cByPot[c.pot] = cByPot[c.pot] || []).push(c));
    const recs = { vByPot, cByPot }, ex = [];
    const flag = (type, id, date, amount, text) => ex.push({ type, id, date, amount, text });
    // vouchers
    const seenReq = {};
    for (const v of data.vouchers) {
      if (v.status !== "issued") continue;
      const d = dep[v.pot], perk = PERKS.find((p) => p.name === v.perk), day = v.issued.slice(0, 10);
      if (seenReq[v.request]) { flag("duplicate_voucher", v.id, day, v.cost, `${v.request} already issued ${seenReq[v.request].id} at ${seenReq[v.request].issued.slice(11, 19)}`); continue; }
      seenReq[v.request] = v;
      if (!d) { flag("no_deposit", v.id, day, v.cost, `${v.pot} is not in the deposit file`); continue; }
      if (d.status !== "cleared") { flag("deposit_not_cleared", v.id, day, v.cost, `${d.id} is ${d.status}`); continue; }
      if (day < d.cleared) flag("issued_before_clearing", v.id, day, 0, `issued ${day}, ${d.id} cleared ${d.cleared}`);
      if (perk && perk.id !== d.perk) flag("wrong_perk", v.id, day, v.cost, `${d.id} chose ${PK[d.perk].name}`);
      if (perk && v.face !== perk.face) flag("wrong_face_value", v.id, day, v.cost - listedCost(perk), `face ${gbp(v.face)}, offer value ${gbp(perk.face)}`);
      else if (perk && v.cost > listedCost(perk) + 0.005) flag("cost_above_priced", v.id, day, v.cost - listedCost(perk), `cost ${gbp(v.cost)}, offer was priced at ${gbp(listedCost(perk))} (merchant discount moved)`);
    }
    // card charges
    for (const [potId, list] of Object.entries(cByPot)) {
      const d = dep[potId];
      list.forEach((c, k) => {
        if (!d) { flag("no_deposit", c.id, c.date, c.amount, `${potId} is not in the deposit file`); return; }
        if (d.status !== "cleared") { flag("deposit_not_cleared", c.id, c.date, c.amount, `${d.id} is ${d.status}`); return; }
        const perk = PK[d.perk], n = perk.billing === "Monthly" ? 12 : 1, end = addMonths(d.cleared, 12);
        if (c.date >= end || k >= n) { flag("billed_after_term", c.id, c.date, c.amount, `charge ${k + 1} of a ${n}-charge perk; term ended ${end}`); return; }
        const funded = listedValue(perk) / n;
        if (c.amount > funded + 0.005) flag("price_above_funded", c.id, c.date, c.amount - funded, `${gbp(c.amount)} against ${gbp(funded)} funded per ${n === 12 ? "month" : "plan"}`);
      });
    }
    // every cleared Pot should have its perk
    for (const d of data.deposits) if (d.status === "cleared" && !(vByPot[d.id] || []).some((v) => v.status === "issued") && !(cByPot[d.id] || []).length) flag("perk_not_delivered", d.id, d.cleared, 0, `${PK[d.perk].name} cleared ${d.cleared}, no voucher or card charge found`);
    // funding of every cleared Pot
    const pots = data.deposits.filter((d) => d.status === "cleared").map((d) => ({ ...d, eco: potEconomics(d, recs, launchMode) }));
    pots.filter((p) => p.eco.bps < limBps).forEach((p) => flag("pot_below_limit", p.id, p.cleared, Math.min(0, p.eco.margin), `margin ${gbp(p.eco.margin)} (${p.eco.bps.toFixed(0)} bps) at ${p.eco.rate.toFixed(2)}%`));
    return { ex, pots };
  }
  // A rough month-close check for comparison: match on Pot ID and month of initiation, treat several vouchers
  // for the same customer and perk as duplicates, no term or price logic.
  function roughCheck(data) {
    const dep = Object.fromEntries(data.deposits.map((d) => [d.id, d])), ex = [], seen = {};
    for (const v of data.vouchers) {
      const d = dep[v.pot];
      if (!d) { ex.push({ type: "no_deposit", id: v.id }); continue; }
      const k = d.customer + v.perk; if (seen[k]) ex.push({ type: "duplicate_voucher", id: v.id }); seen[k] = 1;
      if (v.issued.slice(0, 7) !== d.initiated.slice(0, 7)) ex.push({ type: "deposit_not_cleared", id: v.id });
    }
    for (const c of data.card) if (!dep[c.pot]) ex.push({ type: "no_deposit", id: c.id });
    return ex;
  }
  const RECORD_TYPES = ["perk_not_delivered", "duplicate_voucher", "deposit_not_cleared", "issued_before_clearing", "no_deposit", "wrong_face_value", "cost_above_priced", "price_above_funded", "billed_after_term"];
  function score(found, planted) {
    const key = (x) => x.type + "|" + x.id, gold = new Set(planted.map(key)), got = new Set(found.filter((x) => RECORD_TYPES.includes(x.type)).map(key));
    const tp = [...got].filter((k) => gold.has(k)), fp = [...got].filter((k) => !gold.has(k)), fn = [...gold].filter((k) => !got.has(k));
    return { tp: tp.length, fp, fn, total: gold.size };
  }
  const LABEL = { duplicate_voucher: "Duplicate voucher after retry", deposit_not_cleared: "Perk paid on a deposit that never cleared", issued_before_clearing: "Voucher issued before the deposit cleared", no_deposit: "No matching deposit", wrong_face_value: "Voucher value differs from the offer", wrong_perk: "Perk differs from the Pot's choice", cost_above_priced: "Voucher cost above the priced cost", price_above_funded: "Card charge above the funded amount", billed_after_term: "Subscription billed past the 12-month term", perk_not_delivered: "Cleared Pot with no perk delivered", pot_below_limit: "Pot funded below the margin limit" };

  // ---------- rendering ----------
  let DATA = null, tab = "deposits";
  function chart(limBps) {
    const W = 860, H = 250, L = 46, R = 150, T = 14, B = 30, d0 = D("2026-08-01").getTime(), d1 = D(CLOSE).getTime();
    const dates = []; for (let t = d0; t <= d1; t += 864e5) dates.push(iso(new Date(t)));
    const series = PERKS.map((p) => dates.map((d) => offerMargin(p, at(RATES, d), d)));
    const all = series.flat().concat([limBps]), lo = Math.min(-40, Math.floor(Math.min(...all) / 20) * 20), hi = Math.ceil(Math.max(...all) / 20) * 20;
    const x = (i) => L + (i / (dates.length - 1)) * (W - L - R), y = (v) => T + (hi - v) / (hi - lo) * (H - T - B);
    const cols = ["#2f5bea", "#8a5a00", "#1f7a4d", "#b3261e", "#7a3fb0", "#0f7d86", "#5d6170"];
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Offer margin over time">`;
    for (let v = lo; v <= hi; v += 20) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`;
    ["2026-08-01", "2026-09-01", "2026-10-01", "2026-11-01", "2026-12-01"].forEach((m) => { const i = dates.indexOf(m); s += `<text x="${x(i)}" y="${H - 10}" font-size="10" fill="#5d6170">${m.slice(0, 7)}</text>`; });
    RATES.filter(([d]) => d > "2026-08-01").forEach(([d, rt]) => { const i = dates.indexOf(d); s += `<line x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${H - B}" stroke="#c9c6bc" stroke-dasharray="3 3"/><text x="${x(i) + 3}" y="${T + 10}" font-size="10" fill="#5d6170">rate ${rt}%</text>`; });
    s += `<line x1="${L}" x2="${W - R}" y1="${y(limBps)}" y2="${y(limBps)}" stroke="#b3261e" stroke-width="1.5"/><text x="${W - R + 4}" y="${y(limBps) + 4}" font-size="10" fill="#b3261e">limit ${limBps} bps</text>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="#17181c" stroke-width=".6"/>`;
    const ends = series.map((ser, k) => ({ k, v: ser[ser.length - 1] })).sort((a, b) => b.v - a.v); let lastY = -99;
    ends.forEach((e) => { let ly = Math.max(y(e.v) + 4, lastY + 12); lastY = ly; s += `<text x="${W - R + 4}" y="${ly + 12}" font-size="10" fill="${cols[e.k]}">${esc(PERKS[e.k].name)}</text>`; });
    series.forEach((ser, k) => { s += `<polyline fill="none" stroke="${cols[k]}" stroke-width="1.8" points="${ser.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"/>`; });
    return s + `<text x="${L}" y="${T - 3}" font-size="10" fill="#5d6170">margin on a new Pot, bps of deposit</text></svg>`;
  }
  function render() {
    const lim = +document.getElementById("stq-lim").value, launch = document.getElementById("stq-launch").checked, month = document.getElementById("stq-month").value;
    document.getElementById("stq-lim-v").textContent = lim;
    const { ex, pots } = check(DATA, lim, launch), inMonth = (d) => month === "all" || d.slice(0, 7) === month;
    const shown = ex.filter((e) => inMonth(e.date)), potsM = pots.filter((p) => inMonth(p.cleared));
    const vM = DATA.vouchers.filter((v) => v.status === "issued" && inMonth(v.issued)), cM = DATA.card.filter((c) => inMonth(c.date));
    const bad = new Set(shown.map((e) => e.id)), atStake = shown.reduce((s, e) => s + Math.abs(e.amount || 0), 0);
    document.getElementById("stq-stats").innerHTML = [
      [potsM.length, "Pots cleared"], [`${vM.filter((v) => !bad.has(v.id)).length}/${vM.length}`, "vouchers matched clean"], [`${cM.filter((c) => !bad.has(c.id)).length}/${cM.length}`, "card charges matched clean"],
      [shown.length, "exceptions"], [gbp(atStake), "at stake in exceptions"], [gbp(potsM.reduce((s, p) => s + p.eco.margin, 0)), "funding margin, Pots cleared"],
    ].map(([v, l]) => `<div class="card"><div class="stat">${v}</div><div class="note">${l}</div></div>`).join("");
    const today = month === "all" ? CLOSE : month + "-28";
    document.getElementById("stq-offers").innerHTML = `<div class="tablewrap"><table><tr><th>Perk</th><th>Billing</th><th>Deposit</th><th>Perk value</th><th>Live since (rate)</th><th>Margin at launch</th><th>Margin on ${today.slice(0, 7)} terms</th><th></th></tr>${PERKS.map((p) => {
      const m0 = offerMargin(p, at(RATES, p.launched), p.launched), m1 = offerMargin(p, at(RATES, today), today), ok = m1 >= lim;
      return `<tr><td><b>${esc(p.name)}</b> <span class="note">${p.cat}</span></td><td>${p.billing}${p.via === "card" ? " · card" : ""}</td><td>${gbp(p.deposit)}</td><td>${gbp(listedValue(p))}</td><td>${p.launched} (${at(RATES, p.launched)}%)</td><td>${m0.toFixed(0)} bps</td><td>${m1.toFixed(0)} bps at ${at(RATES, today)}%</td><td><span class="pill ${ok ? "good" : "bad"}">${ok ? "within limit" : "below limit"}</span></td></tr>`;
    }).join("")}</table></div>`;
    document.getElementById("stq-chart").innerHTML = chart(lim);
    const groups = {}; shown.forEach((e) => (groups[e.type] = groups[e.type] || []).push(e));
    document.getElementById("stq-exc").innerHTML = `<div class="label">Exceptions${month === "all" ? "" : " in " + month}</div>` + (Object.keys(groups).length ? Object.entries(groups).map(([t, es]) => `<details class="case fail" ${es.length <= 3 ? "open" : ""}><summary>${esc(LABEL[t])} <span class="pill bad">${es.length}</span> <span class="note">${gbp(es.reduce((s, e) => s + Math.abs(e.amount || 0), 0))}</span></summary>${es.map((e) => `<div class="small"><span class="mono">${e.id}</span> · ${e.date} · ${esc(e.text)}</div>`).join("")}</details>`).join("") : '<span class="pill good">no exceptions</span>');
    const sc = score(ex, DATA.planted), rough = score(roughCheck(DATA), DATA.planted);
    const row = (n, s) => `<tr><td>${n}</td><td>${s.tp}/${s.total}</td><td>${s.fp.length}</td></tr>`;
    document.getElementById("stq-score").innerHTML = `<div class="label">Score against the planted problems (all months)</div><div class="tablewrap"><table><tr><th>Check</th><th>Planted found</th><th>False alarms</th></tr>${row("This checker", sc)}${row("Rough month-close match", rough)}</table></div>
      <p class="small note">The ${sc.total} planted record problems: ${Object.entries(DATA.planted.reduce((a, p) => ((a[p.type] = (a[p.type] || 0) + 1), a), {})).map(([t, n]) => `${n} × ${LABEL[t].charAt(0).toLowerCase() + LABEL[t].slice(1)}`).join("; ")}. Funding flags are not in this score: they depend on the limit you set.</p>
      ${sc.fn.length ? `<div class="small"><span class="pill bad">missed</span> ${sc.fn.map(esc).join(", ")}</div>` : ""}${sc.fp.length ? `<div class="small"><span class="pill warn">false alarm</span> ${sc.fp.map(esc).join(", ")}</div>` : ""}
      <p class="small note">The rough match flags a failed-then-retried voucher and a customer's second Pot as duplicates, flags deposits that cleared in the following month, and misses everything about rates, prices and terms.</p>`;
    renderRecs(month);
  }
  function renderRecs(month) {
    const inMonth = (d) => month === "all" || d.slice(0, 7) === month;
    const T = {
      deposits: [["Pot", "Customer", "Perk", "Deposit", "Initiated", "Status", "Cleared"], DATA.deposits.filter((d) => inMonth(d.initiated) || (d.cleared && inMonth(d.cleared))).map((d) => [d.id, d.customer, PK[d.perk].name, gbp(d.amount), d.initiated, d.status, d.cleared || ""])],
      vouchers: [["Voucher", "Pot", "Perk", "Face", "Cost", "Issued", "Request", "Status"], DATA.vouchers.filter((v) => inMonth(v.issued)).map((v) => [v.id, v.pot, v.perk, gbp(v.face), gbp(v.cost), v.issued.replace("T", " ").slice(0, 19), v.request, v.status])],
      card: [["Charge", "Pot", "Card", "Merchant", "Amount", "Date"], DATA.card.filter((c) => inMonth(c.date)).map((c) => [c.id, c.pot, c.card, c.merchant, gbp(c.amount), c.date])],
    };
    document.getElementById("stq-tabs").innerHTML = Object.keys(T).map((k) => `<button data-t="${k}" class="${k === tab ? "on" : ""}">${k} (${T[k][1].length})</button>`).join("");
    document.querySelectorAll("#stq-tabs button").forEach((b) => (b.onclick = () => { tab = b.dataset.t; renderRecs(month); }));
    const [h, rows] = T[tab];
    document.getElementById("stq-recs").innerHTML = `<div class="tablewrap" style="max-height:340px;overflow:auto"><table><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td class="small mono">${esc(c)}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    DATA = build();
    ["stq-month", "stq-lim", "stq-launch"].forEach((id) => (document.getElementById(id).oninput = render));
    document.getElementById("stq-launch").onchange = render;
    render();
  });
})();
