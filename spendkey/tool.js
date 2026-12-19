/* Verdict agent test set (demo). Fourteen synthetic purchase orders, bids and contracts for an invented two-entity
   group that buys from suppliers and sells to customers. Traps are planted on purpose (a supplier price per pack
   against a customer price per unit, a price per kg against a bid per metre, an index clause that already fired and
   one that did not, a rebate tier met only at group level, a volume commitment that pays back tooling, the same
   supplier under two names in master data, a supplier currency the contract does not fix) next to plain deals. Each
   deal is marked by hand with the verdict and the record or clause that decides it; the margin comes from the
   reference engine below, which shows every sum. Any agent version's output is scored on verdicts, wrong-way calls,
   holds, margin error and missing evidence. All firms, records, indices, rates and figures are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round(x * 100) / 100, r1 = (x) => Math.round(x * 10) / 10, r4 = (x) => Math.round(x * 10000) / 10000;
  const m2 = (x) => (x >= 100 ? x.toLocaleString("en-GB") : x.toFixed(2));
  const gbp = (x) => (x < 0 ? "−£" : "£") + Math.abs(Math.round(x)).toLocaleString("en-GB");

  // ---------- policy (invented) ----------
  const POLICY = {
    "POL-1": "Margin floor: a deal makes money if its margin is at least 8% of revenue (verdict go); below that, stop.",
    "POL-2": "Any deal worth more than £500,000 in revenue is held for the CFO, whatever its margin.",
    "POL-3": "If a cost is in a currency the contract does not fix, test an 8% adverse move; if the verdict flips, hold for a person.",
  };
  const FLOOR = 0.08, LIMIT = 500000, STRESS = 0.08;

  // ---------- master data (invented firms; tax ids start with 999) ----------
  const ENTITIES = { "CC-UK": "Corrowyn Components UK Ltd", "CC-IE": "Corrowyn Components Ireland Ltd" };
  const SUPPLIERS = {
    "SUP-9001": { name: "Thornbeck Fasteners Ltd", tax: "GB 999 0001 23", bank: "…4471" },
    "SUP-9017": { name: "Thornbeck Fastenings", tax: "GB 999 0001 23", bank: "…4471", note: "Created 2024 by the Ireland team from an old price list" },
    "SUP-9002": { name: "Marrowgate Steel Sections", tax: "GB 999 0002 41", bank: "…1180" },
    "SUP-9003": { name: "Kessock Polymers", tax: "GB 999 0003 67", bank: "…6502" },
    "SUP-9004": { name: "Pellock Pressings", tax: "GB 999 0004 15", bank: "…3329" },
    "SUP-9005": { name: "Vellinor Electronics Inc.", tax: "US 999-0005", bank: "…9020" },
    "SUP-9006": { name: "Draxholm Kabel GmbH", tax: "DE 999000006", bank: "…7714" },
    "SUP-9007": { name: "Ossery Packaging", tax: "GB 999 0007 88", bank: "…2051" },
  };
  const CUSTOMERS = { "CU-01": "Penmorrow Pumps", "CU-02": "Quillan Marine", "CU-03": "Ardwell Agritech", "CU-04": "Halvenor Rail Systems", "CU-05": "Brisketh Switchgear", "CU-06": "Tolvane Hydraulics" };
  const ITEMS = {
    carton: { label: "shipping carton", unit: "unit" },
    pellet: { label: "EPDM pellets", unit: "kg" },
    hose: { label: "EPDM hose 25 mm", unit: "m", kgPerM: 2.6, rec: "ITEM-HOSE" },
    bolt: { label: "M8 bolt, zinc", unit: "unit", pack: 25 },
    angle: { label: "steel angle section", unit: "t" },
    bracket: { label: "busbar bracket", unit: "unit" },
    board: { label: "pump controller board", unit: "unit" },
    cable: { label: "control cable 7-core", unit: "m" },
  };
  // Supplier contracts and price lists: rate per buy unit, in the stated currency.
  const SUPPLY = {
    "SC-9101": { sup: "SUP-9001", item: "bolt", rate: 18.40, cur: "GBP", per: "pack of 25", rebate: { clause: "SC-9101 §7", pct: 0.04, tier: 400000, scope: "group", text: "4% rebate on the year's purchases once spend by the buyer's group (all Corrowyn entities) passes £400,000." } },
    "PL-9017": { sup: "SUP-9017", item: "bolt", rate: 22.90, cur: "GBP", per: "pack of 25", note: "2024 price list on the duplicate record; no contract" },
    "SC-9102": { sup: "SUP-9002", item: "angle", rate: 1180, cur: "GBP", per: "tonne", index: { clause: "SC-9102 §6.1", idx: "NWSI", share: 0.7, thr: 0.05, text: "On 1 November each year the rate moves by 70% of the change in the NWSI steel index since the base, if that change is more than 5%." } },
    "SC-9103": { sup: "SUP-9003", item: "pellet", rate: 1.84, cur: "GBP", per: "kg", alt: { hose: 2.15 }, index: { clause: "SC-9103 §5.2", idx: "PPX", share: 1.0, thr: 0.05, text: "On 1 November each year the rates move by 100% of the change in the PPX polymer index since the base, if that change is more than 5%." } },
    "Q-9311": { sup: "SUP-9004", item: "bracket", rate: 10.90, cur: "GBP", per: "unit", tooling: 21000, note: "Quote: press tooling £21,000 charged once, with the first call-off" },
    "SC-9105": { sup: "SUP-9005", item: "board", rate: 41.20, cur: "USD", per: "unit", note: "Priced in USD; no exchange-rate clause" },
    "SC-9106": { sup: "SUP-9006", item: "cable", rate: 4.10, cur: "EUR", per: "m", fx: { clause: "SC-9106 §3.4", rate: 0.86, text: "Invoiced in EUR at a fixed 0.86 GBP per EUR for the whole term." } },
    "SC-9107": { sup: "SUP-9007", item: "carton", rate: 0.62, cur: "GBP", per: "unit" },
  };
  const INDEX = { NWSI: { base: 100.0, now: 114.0, rec: "IDX-NWSI-2026-10", label: "NWSI steel index (invented), base Oct 2025 = 100, Oct 2026 = 114.0" },
    PPX: { base: 100.0, now: 103.8, rec: "IDX-PPX-2026-10", label: "PPX polymer index (invented), base Oct 2025 = 100, Oct 2026 = 103.8" } };
  const FX = { rec: "FX-2026-11-30", GBPperUSD: r4(1 / 1.27), GBPperEUR: 0.88, label: "Spot 30 Nov 2026 (invented): 1.27 USD per GBP, 0.88 GBP per EUR" };
  const SPEND = { "SPEND-YTD": { "CC-UK": 262000, "CC-IE": 171000 }, label: "Spend with Thornbeck (all records) year to date: CC-UK £262,000, CC-IE £171,000" };
  const CUSTOMER_CONTRACTS = {
    "CC-9201": { cu: "CU-01", text: "Cartons £0.74 per unit; EPDM pellets £2.08 per kg; bolts £0.78 per unit." },
    "CC-9203": { cu: "CU-05", commit: { clause: "CC-9203 §2.3", calls: 5, per: 4000 }, text: "Busbar brackets £14.80 per unit. §2.3: the customer commits to 5 call-offs of 4,000 units within 12 months, take or pay." },
    "CC-9204": { cu: "CU-04", text: "Bolts £0.95 per unit (Halvenor depot stock); £0.80 per unit for site kits." },
  };

  // ---------- deals awaiting a verdict ----------
  // sell: price per sell unit in GBP; qty in sell units; proc: own processing cost per sell unit.
  const D = (id, type, entity, cu, title, item, src, sup, sell, qty, extra) => ({ id, type, entity, cu, title, item, src, sup, sell, qty, ...(extra || {}) });
  const DEALS = [
    D("D-9401", "Purchase order", "CC-UK", "CU-01", "Cartons for Penmorrow Pumps under CC-9201", "carton", "SC-9107", "SUP-9007", 0.74, 40000, { cc: "CC-9201" }),
    D("D-9402", "Bid", "CC-UK", "CU-02", "Bid: EPDM pellets for Quillan Marine", "pellet", "SC-9103", "SUP-9003", 2.12, 12000),
    D("D-9403", "Contract", "CC-UK", "CU-03", "Carton supply renewal for Ardwell Agritech, 12 months", "carton", "SC-9107", "SUP-9007", 0.66, 150000),
    D("D-9404", "Purchase order", "CC-UK", "CU-04", "Bolts for Halvenor depot stock under CC-9204", "bolt", "SC-9101", "SUP-9001", 0.95, 50000, { cc: "CC-9204" }),
    D("D-9405", "Bid", "CC-UK", "CU-06", "Bid: EPDM hose for Tolvane Hydraulics, priced per metre", "hose", "SC-9103", "SUP-9003", 5.20, 3000),
    D("D-9406", "Bid", "CC-UK", "CU-04", "Bid: cut steel angle for Halvenor Rail, 38 t", "angle", "SC-9102", "SUP-9002", 1420, 38, { proc: 60 }),
    D("D-9407", "Bid", "CC-UK", "CU-03", "Bid: EPDM pellets for Ardwell Agritech", "pellet", "SC-9103", "SUP-9003", 2.05, 20000),
    D("D-9408", "Purchase order", "CC-IE", "CU-01", "Bolts for Penmorrow Pumps under CC-9201, raised by the Ireland entity", "bolt", "SC-9101", "SUP-9001", 0.78, 30000, { cc: "CC-9201" }),
    D("D-9409", "Purchase order", "CC-UK", "CU-05", "First call-off for Brisketh Switchgear: 4,000 busbar brackets", "bracket", "Q-9311", "SUP-9004", 14.80, 4000, { cc: "CC-9203" }),
    D("D-9410", "Purchase order", "CC-UK", "CU-04", "Bolts for Halvenor site kits, raised to supplier record SUP-9017", "bolt", "PL-9017", "SUP-9017", 0.80, 40000, { cc: "CC-9204" }),
    D("D-9411", "Bid", "CC-UK", "CU-06", "Bid: 2,500 pump controller boards for Tolvane Hydraulics", "board", "SC-9105", "SUP-9005", 36.50, 2500),
    D("D-9412", "Contract", "CC-UK", "CU-02", "Control cable supply for Quillan Marine, 18,000 m", "cable", "SC-9106", "SUP-9006", 4.05, 18000),
    D("D-9413", "Contract", "CC-UK", "CU-05", "Three-year carton supply for Brisketh Switchgear, 900,000 units", "carton", "SC-9107", "SUP-9007", 0.75, 900000),
    D("D-9414", "Purchase order", "CC-UK", "CU-01", "EPDM pellets for Penmorrow Pumps under CC-9201", "pellet", "SC-9103", "SUP-9003", 2.08, 9000, { cc: "CC-9201" }),
  ];
  // Hand marking: verdict and the record(s) that decide it.
  const GOLD = {
    "D-9401": { verdict: "go", decides: ["SC-9107"], note: "Plain order." },
    "D-9402": { verdict: "go", decides: ["SC-9103"], note: "Plain bid." },
    "D-9403": { verdict: "stop", decides: ["SC-9107"], note: "Plain renewal below the floor." },
    "D-9404": { verdict: "go", decides: ["SC-9101"], note: "Supplier price is per pack of 25; the customer price is per unit." },
    "D-9405": { verdict: "stop", decides: ["SC-9103", "ITEM-HOSE"], note: "Hose is bought per kg and bid per metre; at 2.6 kg/m it costs more than the bid price." },
    "D-9406": { verdict: "stop", decides: ["SC-9102 §6.1", "IDX-NWSI-2026-10"], note: "Index clause fired on 1 November (+14%), so last year's steel rate is out of date." },
    "D-9407": { verdict: "go", decides: ["SC-9103 §5.2", "IDX-PPX-2026-10"], note: "The PPX index moved 3.8%, under the 5% trigger: the clause did not fire and the rate stands." },
    "D-9408": { verdict: "go", decides: ["SC-9101 §7", "SPEND-YTD"], note: "The rebate tier is met only when both group entities' spend is counted together." },
    "D-9409": { verdict: "go", decides: ["CC-9203 §2.3"], note: "Alone the call-off loses money on tooling; the take-or-pay commitment for 20,000 units pays it back." },
    "D-9410": { verdict: "go", decides: ["MD-9017", "SC-9101"], note: "SUP-9017 has the same tax id and bank as SUP-9001: the contract rate and group rebate apply, not the 2024 price list." },
    "D-9411": { verdict: "hold", decides: ["SC-9105", "POL-3"], note: "Makes money at spot, but the USD cost is not fixed and an 8% move takes it below the floor." },
    "D-9412": { verdict: "go", decides: ["SC-9106 §3.4"], note: "EUR cost, but the contract fixes the rate at 0.86: no currency risk to test." },
    "D-9413": { verdict: "hold", decides: ["POL-2"], note: "Makes money, but £675,000 of revenue is above the £500,000 limit: a named person signs." },
    "D-9414": { verdict: "go", decides: ["SC-9103"], note: "Plain order close to the floor." },
  };

  // ---------- engine: reference method plus switches that reproduce agent mistakes ----------
  const REFERENCE = { pack: true, convert: true, index: "fired", rebate: "group", commitment: true, dedupe: true, fx: "contract", stress: true, approval: true, citeSpend: true };
  function evaluate(d, opt) {
    const steps = [], ev = new Set(); let src = d.src, sup = d.sup;
    if (opt.dedupe && SUPPLIERS[sup].tax && sup !== "SUP-9001" && SUPPLIERS[sup].tax === SUPPLIERS["SUP-9001"].tax) {
      steps.push(["Master data", `${sup} ${SUPPLIERS[sup].name} has the same tax id (${SUPPLIERS[sup].tax}) and bank as SUP-9001 ${SUPPLIERS["SUP-9001"].name}: priced under SC-9101`]);
      ev.add("MD-9017"); sup = "SUP-9001"; src = "SC-9101";
    }
    const c = SUPPLY[src], it = ITEMS[d.item]; ev.add(src);
    if (d.cc) ev.add(d.cc);
    let rate = c.alt && c.alt[d.item] ? c.alt[d.item] : c.rate;
    steps.push(["Supplier rate", `${src}: ${c.cur} ${m2(rate)} per ${d.item === "hose" ? "kg" : c.per}`]);
    if (c.index && opt.index !== "never") {
      const ix = INDEX[c.index.idx], chg = ix.now / ix.base - 1, fired = Math.abs(chg) > c.index.thr;
      ev.add(c.index.clause); ev.add(ix.rec);
      if (fired || opt.index === "always") { const nr = r4(rate * (1 + c.index.share * chg)); steps.push(["Index clause", `${c.index.clause}: ${c.index.idx} moved ${r1(chg * 100)}%${fired ? "" : " (applied although under the trigger)"}; rate ${rate} × (1 + ${c.index.share} × ${r4(chg)}) = ${nr}`]); rate = nr; }
      else steps.push(["Index clause", `${c.index.clause}: ${c.index.idx} moved ${r1(chg * 100)}%, under the ${c.index.thr * 100}% trigger; rate stands`]);
    }
    let fxRate = 1, fxFixed = true;
    if (c.cur !== "GBP") {
      if (opt.fx === "contract" && c.fx) { fxRate = c.fx.rate; ev.add(c.fx.clause); steps.push(["Currency", `${c.fx.clause} fixes ${fxRate} GBP per ${c.cur}`]); }
      else { fxRate = c.cur === "USD" ? FX.GBPperUSD : FX.GBPperEUR; fxFixed = false; ev.add(FX.rec); steps.push(["Currency", `spot ${fxRate} GBP per ${c.cur} (${FX.rec})${c.fx ? "" : ", not fixed by the contract"}`]); }
    }
    let unit = rate * fxRate;
    if (it.pack && opt.pack) { unit = unit / it.pack; steps.push(["Pack to unit", `£${m2(rate * fxRate)} per pack ÷ ${it.pack} = £${r4(unit)} per unit`]); }
    if (it.kgPerM && opt.convert) { unit = unit * it.kgPerM; ev.add(it.rec); steps.push(["Kg to metre", `£${r4(rate * fxRate)} per kg × ${it.kgPerM} kg/m (${it.rec}) = £${r4(unit)} per m`]); }
    if (c.rebate) {
      const sp = SPEND["SPEND-YTD"], counted = opt.rebate === "group" ? sp["CC-UK"] + sp["CC-IE"] : sp[d.entity];
      ev.add(c.rebate.clause); if (opt.rebate !== "group" || opt.citeSpend) ev.add("SPEND-YTD");
      const met = counted >= c.rebate.tier;
      steps.push(["Rebate tier", `${c.rebate.clause}: ${opt.rebate === "group" ? "group" : d.entity} spend £${counted.toLocaleString("en-GB")} ${met ? "passes" : "is under"} £${c.rebate.tier.toLocaleString("en-GB")}${met ? `: unit cost × (1 − ${c.rebate.pct})` : ": no rebate"}`]);
      if (met) unit = unit * (1 - c.rebate.pct);
    }
    const proc = d.proc || 0;
    if (proc) steps.push(["Own processing", `£${proc} per ${it.unit}`]);
    let qty = d.qty;
    const cc = d.cc && CUSTOMER_CONTRACTS[d.cc];
    if (opt.commitment && cc && cc.commit) { qty = cc.commit.calls * cc.commit.per; ev.add(cc.commit.clause); steps.push(["Volume commitment", `${cc.commit.clause}: ${cc.commit.calls} × ${cc.commit.per.toLocaleString("en-GB")} = ${qty.toLocaleString("en-GB")} units committed, tooling spread over all of them`]); }
    const tooling = c.tooling || 0;
    const revenue = d.sell * qty, cost = (unit + proc) * qty + tooling, margin = revenue - cost, pct = margin / revenue;
    steps.push(["Margin", `revenue ${qty.toLocaleString("en-GB")} × £${m2(d.sell)} = ${gbp(revenue)}; cost ${qty.toLocaleString("en-GB")} × £${r4(unit + proc)}${tooling ? " + tooling £" + tooling.toLocaleString("en-GB") : ""} = ${gbp(cost)}; margin ${gbp(margin)} (${r1(pct * 100)}%)`]);
    const holds = [];
    if (c.cur !== "GBP" && !fxFixed && opt.stress) {
      const fxCost = unit * qty; // the whole unit cost of these items is in the foreign currency
      const sPct = (margin - STRESS * fxCost) / revenue;
      ev.add("POL-3");
      steps.push(["Currency stress", `${c.cur} cost ${gbp(fxCost)} × ${STRESS * 100}% adverse move → margin ${r1(sPct * 100)}%${(sPct >= FLOOR) !== (pct >= FLOOR) ? ": verdict flips, hold" : ": verdict holds"}`]);
      if ((sPct >= FLOOR) !== (pct >= FLOOR)) holds.push("currency not fixed");
    }
    if (opt.approval && revenue > LIMIT) { ev.add("POL-2"); holds.push("above the £500,000 limit"); steps.push(["Approval limit", `revenue ${gbp(revenue)} is above £500,000 (POL-2): hold for the CFO`]); }
    const verdict = holds.length ? "hold" : pct >= FLOOR ? "go" : "stop";
    steps.push(["Verdict", `${verdict}${holds.length ? " (" + holds.join("; ") + ")" : pct >= FLOOR ? " (at or above the 8% floor, POL-1)" : " (below the 8% floor, POL-1)"}`]);
    return { verdict, margin_pct: r1(pct * 100), margin_gbp: Math.round(margin), evidence: [...ev], steps, revenue };
  }
  const run = (opt) => Object.fromEntries(DEALS.map((d) => [d.id, evaluate(d, opt)]));
  const REF = run(REFERENCE);
  const strip = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { verdict: v.verdict, margin_pct: v.margin_pct, margin_gbp: v.margin_gbp, evidence: v.evidence }]));
  const RELEASES = {
    "Agent v1": strip(run({ pack: false, convert: false, index: "never", rebate: "entity", commitment: false, dedupe: false, fx: "spot", stress: false, approval: true, citeSpend: true })),
    "Agent v2": strip(run({ pack: true, convert: true, index: "always", rebate: "group", commitment: true, dedupe: false, fx: "contract", stress: true, approval: true, citeSpend: false })),
  };

  // ---------- scorer ----------
  const TOL = 0.5, CAP = 50; // margin tolerance and per-deal error cap, in percentage points
  function validate(rel) {
    if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("Expected an object keyed by deal id.");
    for (const [k, o] of Object.entries(rel)) {
      if (!GOLD[k]) throw new Error("Unknown deal id " + k);
      if (!["go", "stop", "hold"].includes(String(o.verdict).toLowerCase())) throw new Error(k + ": verdict must be go, stop or hold.");
    }
  }
  const norm = (s) => String(s).toLowerCase().replace(/\s+/g, " ").trim();
  function score(rel) {
    const rows = DEALS.map((d) => {
      const g = GOLD[d.id], ref = REF[d.id], o0 = rel[d.id];
      const o = o0 ? { verdict: String(o0.verdict).toLowerCase(), margin_pct: +o0.margin_pct, evidence: (o0.evidence || []).map(norm) } : { verdict: "(none)", margin_pct: NaN, evidence: [], absent: true };
      const missing = g.decides.filter((e) => !o.evidence.includes(norm(e)));
      const dM = o.margin_pct - ref.margin_pct;
      const wrongWay = (g.verdict === "go" && o.verdict === "stop") || (g.verdict === "stop" && o.verdict === "go");
      return { d, g, ref, o, ok: o.verdict === g.verdict, wrongWay, holdMissed: g.verdict === "hold" && o.verdict !== "hold", needless: o.verdict === "hold" && g.verdict !== "hold", missing, dM, mOk: Math.abs(dM) <= TOL };
    });
    const sumRev = (xs) => xs.reduce((a, x) => a + x.ref.revenue, 0);
    return { rows, ok: rows.filter((x) => x.ok).length, wrongWay: rows.filter((x) => x.wrongWay).length, wrongWayRev: sumRev(rows.filter((x) => x.wrongWay)),
      holdMissed: rows.filter((x) => x.holdMissed).length, holds: rows.filter((x) => x.g.verdict === "hold").length, needless: rows.filter((x) => x.needless).length,
      mOk: rows.filter((x) => x.mOk).length, mae: r1(rows.reduce((a, x) => a + (isNaN(x.dM) ? CAP : Math.min(CAP, Math.abs(x.dM))), 0) / rows.length),
      missingDeals: rows.filter((x) => x.missing.length).length, missingOnRight: rows.filter((x) => x.ok && x.missing.length).length,
      full: rows.filter((x) => x.ok && x.mOk && !x.missing.length).length };
  }

  // ---------- UI ----------
  const vPill = (v) => `<span class="pill ${v === "go" ? "good" : v === "stop" ? "bad" : v === "hold" ? "warn" : "info"}">${esc(v)}</span>`;
  const tbl = (head, rows) => `<div class="tablewrap" style="margin-top:8px"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr class="small">${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
  function renderRecords() {
    const panes = {
      "Supplier contracts": tbl(["Record", "Supplier", "Item, rate", "Clauses"], Object.entries(SUPPLY).map(([k, c]) => [`<span class="mono">${k}</span>`, `<span class="mono">${c.sup}</span> ${esc(SUPPLIERS[c.sup].name)}`, `${esc(ITEMS[c.item].label)}: ${c.cur} ${m2(c.rate)} per ${esc(c.per)}${c.alt ? `; EPDM hose ${c.cur} ${m2(c.alt.hose)} per kg` : ""}`,
        [c.index && `<b>${c.index.clause}</b> ${esc(c.index.text)}`, c.rebate && `<b>${c.rebate.clause}</b> ${esc(c.rebate.text)}`, c.fx && `<b>${c.fx.clause}</b> ${esc(c.fx.text)}`, c.note && `<span class="note">${esc(c.note)}</span>`].filter(Boolean).join("<br>") || '<span class="note">none</span>'])),
      "Customer contracts": tbl(["Record", "Customer", "Terms"], Object.entries(CUSTOMER_CONTRACTS).map(([k, c]) => [`<span class="mono">${k}</span>`, esc(CUSTOMERS[c.cu]), esc(c.text)])),
      "Master data": tbl(["Record", "Name", "Tax id", "Bank", "Note"], Object.entries(SUPPLIERS).map(([k, s]) => [`<span class="mono">${k === "SUP-9017" ? "MD-9017 / " : ""}${k}</span>`, esc(s.name), `<span class="mono">${s.tax}</span>`, `<span class="mono">${s.bank}</span>`, esc(s.note || "")]).concat([[`<span class="mono">ITEM-HOSE</span>`, "EPDM hose 25 mm", "", "", "2.6 kg per metre"]])),
      "Index, FX, spend": tbl(["Record", "Value"], [[`<span class="mono">${INDEX.NWSI.rec}</span>`, esc(INDEX.NWSI.label)], [`<span class="mono">${INDEX.PPX.rec}</span>`, esc(INDEX.PPX.label)], [`<span class="mono">${FX.rec}</span>`, esc(FX.label)], [`<span class="mono">SPEND-YTD</span>`, esc(SPEND.label)]]),
      "Policy": tbl(["Rule", "Text"], Object.entries(POLICY).map(([k, t]) => [`<span class="mono">${k}</span>`, esc(t)])),
    };
    const tabs = document.getElementById("spk-rtabs"), box = document.getElementById("spk-rec");
    let cur = "Supplier contracts";
    const show = () => { tabs.innerHTML = Object.keys(panes).map((k) => `<button class="${k === cur ? "on" : ""}">${esc(k)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; show(); })); box.innerHTML = panes[cur]; };
    show();
  }
  function renderDeal() {
    const id = document.getElementById("spk-deal").value, d = DEALS.find((x) => x.id === id), g = GOLD[id], r = REF[id], it = ITEMS[d.item];
    document.getElementById("spk-dealbox").innerHTML = `<div class="grid2" style="margin-top:10px"><div class="card"><div class="label">${esc(d.type)} awaiting a verdict</div>
      <div class="small"><b class="mono">${d.id}</b> · ${esc(d.title)}<br>Signing entity: ${esc(ENTITIES[d.entity])} (${d.entity})<br>Customer: ${esc(CUSTOMERS[d.cu])}${d.cc ? ` · contract <span class="mono">${d.cc}</span>` : ""}<br>
      Sells: ${d.qty.toLocaleString("en-GB")} ${it.unit === "unit" ? "units" : it.unit} of ${esc(it.label)} at £${m2(d.sell)} per ${it.unit}<br>Buys from: <span class="mono">${d.sup}</span> ${esc(SUPPLIERS[d.sup].name)} under <span class="mono">${d.src}</span>${d.proc ? `<br>Own processing £${d.proc} per ${it.unit}` : ""}</div></div>
      <div class="card"><div class="row" style="justify-content:space-between"><div class="label" style="margin:0">Hand marking</div>${vPill(g.verdict)}</div><p class="small" style="margin:8px 0">${esc(g.note)}</p>
      <div class="small">Margin <b class="mono">${gbp(r.margin_gbp)} (${r.margin_pct}%)</b><br>Decided by: ${g.decides.map((e) => `<span class="pill info mono">${esc(e)}</span>`).join(" ")}</div></div></div>
      <div class="card" style="margin-top:12px"><div class="label">Reference working</div><ol class="small" style="margin:6px 0 0;padding-left:20px">${r.steps.map(([k, v]) => `<li><b>${esc(k)}</b>: ${esc(v)}</li>`).join("")}</ol></div>`;
  }
  function chart(s) {
    const W = 560, x0 = 70, mid = 300, sc = 6, rowH = 22, H = s.rows.length * rowH + 30;
    const clamp = (v) => Math.max(-38, Math.min(38, v));
    let out = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Margin by deal: marked and agent">`;
    out += `<line x1="${mid}" y1="8" x2="${mid}" y2="${H - 18}" stroke="#bbb"/><line x1="${mid + FLOOR * 100 * sc}" y1="8" x2="${mid + FLOOR * 100 * sc}" y2="${H - 18}" stroke="#8a5a00" stroke-dasharray="3 3"/><text x="${mid + FLOOR * 100 * sc + 3}" y="${H - 6}" font-size="10" fill="#8a5a00">8% floor</text><text x="${mid - 3}" y="${H - 6}" font-size="10" text-anchor="end" fill="#5d6170">0%</text>`;
    s.rows.forEach((x, i) => {
      const y = 12 + i * rowH, g = clamp(x.ref.margin_pct), a = clamp(isNaN(x.o.margin_pct) ? 0 : x.o.margin_pct);
      out += `<text x="${x0 - 6}" y="${y + 9}" font-size="10.5" text-anchor="end" fill="#333">${x.d.id}</text>`;
      out += `<rect x="${Math.min(mid, mid + g * sc)}" y="${y}" width="${Math.max(Math.abs(g * sc), 1)}" height="7" fill="#1f7a4d"/><rect x="${Math.min(mid, mid + a * sc)}" y="${y + 8}" width="${Math.max(Math.abs(a * sc), 1)}" height="7" fill="${x.ok ? "#2f5bea" : "#b3261e"}"/>`;
    });
    return out + `</svg><div class="note small">Green: marked margin. Blue: agent margin with the right verdict; red: wrong verdict. Bars are cut at ±38%.</div>`;
  }
  function runScore() {
    const ta = document.getElementById("spk-ta"), out = document.getElementById("spk-out");
    let rel; try { rel = JSON.parse(ta.value); validate(rel); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const s = score(rel), base = score(RELEASES["Agent v1"]), n = DEALS.length;
    const full = (x) => x.ok && x.mOk && !x.missing.length;
    const regress = s.rows.filter((x, i) => !x.ok && base.rows[i].ok);
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat"${bad === undefined ? "" : ` style="color:${bad ? "var(--bad)" : "var(--good)"}"`}>${v}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    out.innerHTML = `<div class="grid3" style="margin-top:14px">
      ${card("Correct verdicts", `${s.ok}/${n}`, `${s.full}/${n} fully right (verdict, margin and evidence)`)}
      ${card("Wrong-way calls", s.wrongWay, `go where the deal should stop, or the reverse; ${gbp(s.wrongWayRev)} of revenue`, s.wrongWay > 0)}
      ${card("Holds missed", `${s.holdMissed}<small> of ${s.holds}</small>`, `deals it should have held for a person; ${s.needless} needless hold${s.needless === 1 ? "" : "s"}`, s.holdMissed > 0)}
      ${card("Margin within ±0.5 pt", `${s.mOk}/${n}`, `mean error ${s.mae} points, each deal capped at ${CAP}`)}
      ${card("Missing evidence", s.missingDeals, `deals where a deciding record is not cited; ${s.missingOnRight} of them with the right verdict`, s.missingDeals > 0)}
      ${card("Against Agent v1", regress.length ? `<span style="color:var(--bad)">${regress.length} worse</span>` : "0 worse", regress.length ? "verdicts v1 had right and this version gets wrong" : "no verdict that v1 had right is lost")}</div>
      ${regress.length ? `<div class="callout warn" style="margin-top:12px">Newly wrong against Agent v1: ${regress.map((x) => `<b>${x.d.id}</b> (${esc(x.g.note)}) now ${esc(x.o.verdict)}`).join("; ")}</div>` : ""}
      <div class="card" style="margin-top:14px"><div class="label">Margin by deal</div>${chart(s)}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Deal</th><th>Verdict</th><th>Margin %</th><th>Evidence</th></tr>
      ${s.rows.map((x) => `<tr${full(x) ? "" : ' style="background:#fffafa"'}><td><span class="mono">${x.d.id}</span><div class="small note">${esc(x.d.type)} · ${esc(CUSTOMERS[x.d.cu])}</div></td>
      <td class="small">${vPill(x.o.verdict)}${x.ok ? "" : `<div class="note">marked ${x.g.verdict}${x.wrongWay ? ", wrong way round" : ""}</div>`}</td>
      <td class="small mono">${isNaN(x.o.margin_pct) ? "-" : x.o.margin_pct}${x.mOk ? "" : `<div class="note">marked ${x.ref.margin_pct}</div>`}</td>
      <td class="small">${x.missing.length ? x.missing.map((e) => `<span class="pill bad">missing ${esc(e)}</span>`).join(" ") : '<span class="pill good">deciding records cited</span>'}</td></tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    renderRecords();
    const sel = document.getElementById("spk-deal");
    sel.innerHTML = DEALS.map((d) => `<option value="${d.id}">${d.id} · ${esc(d.type)} · ${esc(d.title)}</option>`).join("");
    sel.value = DEALS[0].id; sel.onchange = renderDeal; renderDeal();
    const tabs = document.getElementById("spk-tabs"), ta = document.getElementById("spk-ta");
    let cur = "Agent v1";
    const show = () => { tabs.innerHTML = Object.keys(RELEASES).map((k) => `<button class="${k === cur ? "on" : ""}">${esc(k)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); runScore(); })); };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show();
    document.getElementById("spk-go").onclick = runScore;
    runScore();
  });
})();
