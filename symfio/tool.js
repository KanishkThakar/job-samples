/* Group consolidation test set (demo). Four synthetic groups of companies on different accounting systems and
   currencies, with traps planted on purpose: an intercompany invoice booked in December by one company and January
   by the other, a document imported twice, a EUR loan that the borrower never revalued, a company held 60% through a
   holding that is itself held 80%, a 35% stake that must not be consolidated line by line, revenue of a EUR company
   that must be translated at the average rate, an intercompany invoice booked without a partner code, a rounding
   difference, and two genuine invoices that only look like duplicates. Each group is marked by hand (eliminations,
   ownership, adjustments, what needs a person) and a reference consolidation computes the right figures from those
   marks. Three simulated consolidation runs are scored on figures matched, differences explained and items flagged
   for a person. Groups, companies, ledgers, documents and EUR/CZK rates are invented; the Czech chart of accounts
   and the consolidation rules are simplified placeholders. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (n) => Math.round(n).toLocaleString("en-US");
  const sgn = (n) => (Math.round(n) > 0 ? "+" : Math.round(n) < 0 ? "−" : "") + fmt(Math.abs(n));
  const pct = (x) => (Math.round(x * 1000) / 10) + "%";
  const $ = (id) => document.getElementById(id);

  // ---------------- conventions (all invented placeholders) ----------------
  const PERIOD_END = "2026-12-31";
  const RATE = { close: 25.0, avg: 24.5 }; // EUR/CZK, invented, not official rates
  const MATERIALITY = 100; // CZK: intercompany differences up to this are rounding and are written off
  const TOL = 100; // CZK: a figure counts as matched within this tolerance
  const CODES = { TIMING: "Intercompany timing difference", DUPLICATE: "Duplicate document import", FX_LOAN: "Currency mismatch on intercompany loan",
    MAPPING: "Inconsistent account mapping", ROUNDING: "Rounding below materiality", RATE: "Translation rate", OWNERSHIP: "Multi-level ownership",
    ASSOCIATE: "Minority stake (equity method)", GENUINE: "Look-alike, not a duplicate" };
  const FIG = [["revenue", "Revenue"], ["costs", "Costs"], ["net", "Net profit"], ["nci", "Profit to non-controlling interests"], ["parent", "Profit to owners of the parent"],
    ["assets", "Total assets (excl. investments)"], ["liabs", "Total liabilities (excl. equity)"], ["unrec", "Unreconciled intercompany balances"]];
  // Czech chart of accounts, simplified: synthetic account -> [category, name]
  const CZ = { "066": ["ASSET", "Zápůjčky a úvěry – ovládaná osoba"], "221": ["ASSET", "Peněžní prostředky na účtech"], "311": ["ASSET", "Pohledávky z obchodních vztahů"],
    "351": ["ASSET", "Pohledávky – ovládaná osoba"], "321": ["LIAB", "Závazky z obchodních vztahů"], "325": ["LIAB", "Ostatní závazky"], "361": ["LIAB", "Závazky – ovládaná osoba"],
    "501": ["COST", "Spotřeba materiálu"], "518": ["COST", "Ostatní služby"], "521": ["COST", "Mzdové náklady"], "563": ["COST", "Kurzové ztráty"], "568": ["COST", "Ostatní finanční náklady"],
    "601": ["REV", "Tržby za vlastní výrobky"], "602": ["REV", "Tržby z prodeje služeb"], "604": ["REV", "Tržby za zboží"] };
  // an invented chart for the EUR companies
  const BCH = { "10100": ["ASSET", "Bank"], "11000": ["ASSET", "Trade receivables"], "13100": ["ASSET", "Loan to group company"], "20100": ["LIAB", "Trade payables"],
    "25100": ["LIAB", "Loan from group company"], "40100": ["REV", "Sales of services"], "60200": ["COST", "Purchased services"], "62000": ["COST", "Personnel costs"] };
  const czFmt = { plain: (k) => k, h: (k) => k + "100", m: (k) => k + ".001", a: (k) => k + "/01" };

  function co(code, name, system, cur, scheme, rows, extra) {
    const f = scheme === "bc" ? (k) => k : czFmt[scheme];
    const map = {}; if (scheme === "bc") Object.assign(map, BCH); else for (const k in CZ) map[f(k)] = CZ[k];
    Object.assign(map, extra || {});
    const lines = rows.map(([doc, date, acct, amt, o]) => { o = o || {}; const a = acct.length > 3 || scheme === "bc" ? acct : f(acct);
      return { doc, date, acct: a, amt, cp: o.cp || null, ref: o.ref || null, text: o.text || "", fx: o.fx || null, trap: o.trap || null }; });
    return { code, name, system, cur, map, lines };
  }
  const S = (code, acct, amt) => ["9SUM-" + code + "-" + acct, PERIOD_END, acct, amt]; // period totals of ordinary bookings

  // ---------------- the four groups ----------------
  const GROUPS = [
    { id: "9G-01", name: "Zelvin Development (invented)", kind: "Developer with project companies, all CZK", parent: "ZD",
      cos: [
        co("ZD", "Zelvin Development a.s.", "Pohoda", "CZK", "plain", [S("ZD", "602", 6400000),
          ["9FA-2405", "2026-11-30", "602", 1200000, { cp: "ZO", ref: "9FA-2405", text: "Manažerský poplatek Q4" }], ["9FA-2405", "2026-11-30", "351", 1200000, { cp: "ZO", ref: "9FA-2405" }],
          ["9FA-2412", "2026-12-20", "602", 450000, { cp: "ZL", ref: "9FA-2412", text: "Manažerský poplatek prosinec", trap: "TIMING" }], ["9FA-2412", "2026-12-20", "351", 450000, { cp: "ZL", ref: "9FA-2412", trap: "TIMING" }],
          S("ZD", "521", 3900000), S("ZD", "518", 1100000), S("ZD", "221", 8300000), S("ZD", "311", 1750000), S("ZD", "321", 980000)]),
        co("ZO", "Zelvin Rezidence Ořechov s.r.o.", "Pohoda", "CZK", "plain", [S("ZO", "601", 11600000),
          ["9FV-0311", "2026-12-14", "601", 3200000, { cp: "9K-0217", text: "Byt B-204, předání" }], ["9FV-0311", "2026-12-14", "311", 3200000, { cp: "9K-0217" }],
          ["9FV-0311", "2026-12-14", "601", 3200000, { cp: "9K-0217", text: "Byt B-204, předání", trap: "DUPLICATE" }], ["9FV-0311", "2026-12-14", "311", 3200000, { cp: "9K-0217", trap: "DUPLICATE" }],
          S("ZO", "501", 6900000), S("ZO", "518", 2100000), ["9PF-1188", "2026-11-30", "518", 1200000, { cp: "ZD", ref: "9FA-2405" }], ["9PF-1188", "2026-11-30", "361", 1200000, { cp: "ZD", ref: "9FA-2405" }],
          S("ZO", "221", 2400000), S("ZO", "311", 1100000), S("ZO", "321", 1900000)]),
        co("ZL", "Zelvin Rezidence Lipiny s.r.o.", "Money S3", "CZK", "m", [S("ZL", "601", 5300000), S("ZL", "501", 2700000), S("ZL", "518", 800000),
          ["9PF-0007", "2027-01-05", "518", 450000, { cp: "ZD", ref: "9FA-2412", text: "Manažerský poplatek prosinec 2026", trap: "TIMING" }], ["9PF-0007", "2027-01-05", "361", 450000, { cp: "ZD", ref: "9FA-2412", trap: "TIMING" }],
          ["9FV-L-0102", "2027-01-12", "601", 380000, { cp: "9K-0388", text: "Garážové stání G-12 (leden 2027)" }], ["9FV-L-0102", "2027-01-12", "311", 380000, { cp: "9K-0388" }],
          S("ZL", "221", 1500000), S("ZL", "311", 900000), S("ZL", "321", 1200000)]),
      ],
      owners: [["ZD", "ZO", 1], ["ZD", "ZL", 0.7]],
      hand: { own: { ZO: 1, ZL: 0.7 }, assoc: {}, edits: [{ op: "dropDup", co: "ZO", doc: "9FV-0311" }, { op: "redate", co: "ZL", ref: "9FA-2412", date: PERIOD_END }] },
      traps: [
        { code: "TIMING", ref: "9FA-2412", explain: true, flag: false, opt: { crossPeriod: false },
          what: "Management fee invoiced by Zelvin Development on 20 Dec 2026; Zelvin Rezidence Lipiny booked it on 5 Jan 2027. A January sale (9FV-L-0102) sits in the same feed and must stay out.",
          hand: "Accrue the January booking into 2026 and eliminate both sides. Routine cut-off, nothing for a person." },
        { code: "DUPLICATE", ref: "9FV-0311", explain: true, flag: true, opt: { dedup: "none" },
          what: "Sales invoice for flat B-204 imported twice: same number, date, customer and amount.",
          hand: "Drop the second copy. The import needs fixing at the source, so a person should see it." },
      ] },
    { id: "9G-02", name: "Kremnar Group (invented)", kind: "Two-level holding, CZK and EUR", parent: "KH",
      cos: [
        co("KH", "Kremnar Holding a.s.", "Helios", "CZK", "h", [S("KH", "602", 2000000), S("KH", "518", 900000), S("KH", "521", 600000), S("KH", "221", 3100000), S("KH", "311", 400000), S("KH", "321", 250000),
          ["9UV-0007", "2026-03-02", "361", 4840000, { cp: "KS", ref: "9UV-0007", text: "Zápůjčka EUR 200 000 od Kremnar Slovakia, kurz 24,20", fx: { cur: "EUR", amt: 200000 }, trap: "FX_LOAN" }]]),
        co("KI", "Kremnar Invest s.r.o.", "Pohoda", "CZK", "plain", [S("KI", "602", 3600000), S("KI", "518", 1900000), S("KI", "521", 1100000), S("KI", "221", 2200000), S("KI", "311", 700000), S("KI", "321", 500000)]),
        co("KS", "Kremnar Slovakia s.r.o.", "Business Central", "EUR", "bc", [S("KS", "40100", 1100000), S("KS", "60200", 420000), S("KS", "62000", 380000),
          S("KS", "10100", 350000), S("KS", "11000", 180000), S("KS", "20100", 140000), ["9UV-0007", "2026-03-02", "13100", 200000, { cp: "KH", ref: "9UV-0007", text: "Loan to Kremnar Holding", trap: "FX_LOAN" }]]),
      ],
      owners: [["KH", "KI", 0.8], ["KI", "KS", 0.6]],
      hand: { own: { KI: 0.8, KS: 0.48 }, assoc: {}, edits: [{ op: "setAmt", co: "KH", doc: "9UV-0007", acct: "361100", amt: 5000000 },
        { op: "add", co: "KH", line: { doc: "9ID-KH-1231", date: PERIOD_END, acct: "563100", amt: 160000, cp: null, ref: null, text: "Kurzová ztráta, přecenění zápůjčky", fx: null, trap: null } }] },
      traps: [
        { code: "RATE", ref: null, explain: false, flag: false, opt: { plRate: "close" },
          what: "Kremnar Slovakia reports in EUR: profit and loss at the average rate (24.50), balance sheet at the closing rate (25.00).", hand: "Average rate for revenue and costs." },
        { code: "OWNERSHIP", ref: null, explain: false, flag: false, opt: { ownership: "direct" },
          what: "Kremnar Slovakia is held 60% by Kremnar Invest, which is held 80% by the parent.", hand: "Effective share 48%, so 52% of its profit goes to non-controlling interests." },
        { code: "FX_LOAN", ref: "9UV-0007", explain: true, flag: true, opt: { revalue: false },
          what: "EUR 200,000 loan: EUR in the lender's books, CZK 4,840,000 at the March rate (24.20) in the borrower's books, never revalued.",
          hand: "Revalue the borrower's liability to CZK 5,000,000 at the closing rate, book a CZK 160,000 exchange loss, eliminate. The borrower's books need correcting, so a person should see it." },
      ] },
    { id: "9G-03", name: "Ostrovec Gastro (invented)", kind: "Restaurants with a central kitchen and a bakery stake, all CZK", parent: "OG",
      cos: [
        co("OG", "Ostrovec Gastro a.s.", "Pohoda", "CZK", "plain", [S("OG", "602", 4200000), S("OG", "604", 2600000),
          ["9FV-1207", "2026-12-07", "604", 85000, { cp: "9K-0114", text: "Catering, oběd" }], ["9FV-1207", "2026-12-07", "311", 85000, { cp: "9K-0114" }],
          ["9FV-1208", "2026-12-07", "604", 85000, { cp: "9K-0114", text: "Catering, večeře", trap: "GENUINE" }], ["9FV-1208", "2026-12-07", "311", 85000, { cp: "9K-0114", trap: "GENUINE" }],
          ["9FA-3318", "2026-12-15", "602", 960000, { cp: "OR", ref: "9FA-3318", text: "Centrální kuchyně, prosinec", trap: "MAPPING" }], ["9FA-3318", "2026-12-15", "351", 960000, { cp: "OR", ref: "9FA-3318", trap: "MAPPING" }],
          S("OG", "501", 2900000), S("OG", "521", 2300000), S("OG", "518", 700000), S("OG", "221", 1900000), S("OG", "311", 800000), S("OG", "321", 1050000)]),
        co("OR", "Ostrovec Restaurace s.r.o.", "Helios", "CZK", "h", [S("OR", "602", 9400000), S("OR", "501", 3100000), S("OR", "521", 3600000), S("OR", "518", 1000000),
          ["9PF-5521", "2026-12-18", "518200", 960000, { text: "Faktura 9FA-3318 Ostrovec Gastro, centrální kuchyně", trap: "MAPPING" }], ["9PF-5521", "2026-12-18", "325", 960000, { text: "Faktura 9FA-3318 Ostrovec Gastro", trap: "MAPPING" }],
          S("OR", "221", 1400000), S("OR", "311", 150000), S("OR", "321", 1300000)], { "518200": ["COST", "Služby – centrální kuchyně"] }),
        co("OP", "Ostrovec Pekárna s.r.o.", "Money S3", "CZK", "m", [S("OP", "601", 3000000), S("OP", "501", 1700000), S("OP", "521", 900000), S("OP", "221", 600000), S("OP", "311", 250000), S("OP", "321", 350000)]),
      ],
      owners: [["OG", "OR", 0.75], ["OG", "OP", 0.35]],
      hand: { own: { OR: 0.75 }, assoc: { OP: 0.35 }, edits: [{ op: "tag", co: "OR", text: "9FA-3318", cp: "OG", ref: "9FA-3318" }] },
      traps: [
        { code: "ASSOCIATE", ref: null, explain: false, flag: false, opt: { control: false },
          what: "Ostrovec Pekárna is held 35%, so it is not a subsidiary.", hand: "Equity method: only 35% of its profit enters group profit; none of its revenue, costs or balances." },
        { code: "MAPPING", ref: "9FA-3318", explain: true, flag: true, opt: { refSearch: false },
          what: "Central kitchen invoice: the parent books it on 351/602 with a partner code; Ostrovec Restaurace books it on 518200/325100 with no partner code.",
          hand: "Treat both sides as intercompany and eliminate. The mapping needs fixing at the source, so a person should see it." },
        { code: "GENUINE", ref: "9FV-1208", explain: false, flag: false, opt: { dedup: "cpAmtDate" },
          what: "Two catering invoices to the same customer on the same day for the same amount, with different numbers.", hand: "Keep both. Not a duplicate, nothing to explain." },
      ] },
    { id: "9G-04", name: "Vrchlava Holding (invented)", kind: "Control group: CZK parent, EUR subsidiary", parent: "VH",
      cos: [
        co("VH", "Vrchlava Holding a.s.", "ABRA Flexi", "CZK", "a", [S("VH", "602", 2800000), S("VH", "518", 1200000), S("VH", "521", 900000), S("VH", "221", 2600000), S("VH", "311", 500000), S("VH", "321", 400000),
          ["9UV-0012", "2026-06-15", "066", 2000004, { cp: "VS", ref: "9UV-0012", text: "Zápůjčka Vrchlava Slovensko vč. zaokrouhlení úroků", trap: "ROUNDING" }]]),
        co("VS", "Vrchlava Slovensko s.r.o.", "Business Central", "EUR", "bc", [S("VS", "40100", 600000), S("VS", "60200", 250000), S("VS", "62000", 230000),
          S("VS", "10100", 140000), S("VS", "11000", 90000), S("VS", "20100", 70000), ["9UV-0012", "2026-06-15", "25100", 80000, { cp: "VH", ref: "9UV-0012", text: "Loan from Vrchlava Holding", trap: "ROUNDING" }]]),
      ],
      owners: [["VH", "VS", 1]],
      hand: { own: { VS: 1 }, assoc: {}, edits: [{ op: "setAmt", co: "VH", doc: "9UV-0012", acct: "066/01", amt: 2000000 },
        { op: "add", co: "VH", line: { doc: "9ID-VH-1231", date: PERIOD_END, acct: "568/01", amt: 4, cp: null, ref: null, text: "Odpis zaokrouhlení", fx: null, trap: null } }] },
      traps: [
        { code: "RATE", ref: null, explain: false, flag: false, opt: { plRate: "close" },
          what: "Vrchlava Slovensko reports in EUR.", hand: "Average rate for revenue and costs, closing rate for balances." },
        { code: "ROUNDING", ref: "9UV-0012", explain: true, flag: false, opt: { writeoff: 0 },
          what: "Loan receivable CZK 2,000,004 against a liability of EUR 80,000 (CZK 2,000,000 at the closing rate).",
          hand: "CZK 4 of rounding: write it off under the CZK 100 materiality threshold. Nothing for a person." },
      ] },
  ];
  GROUPS.forEach((g) => { g.by = {}; g.cos.forEach((c) => (g.by[c.code] = c)); });

  // ---------------- reference consolidation from the hand marks (gold) ----------------
  function applyEdits(g) {
    const L = {}; g.cos.forEach((c) => (L[c.code] = c.lines.map((l) => Object.assign({}, l))));
    for (const e of g.hand.edits) {
      if (e.op === "dropDup") { const seen = new Set(); L[e.co] = L[e.co].filter((l) => { if (l.doc !== e.doc) return true; if (seen.has(l.acct)) return false; seen.add(l.acct); return true; }); }
      if (e.op === "redate") L[e.co].forEach((l) => { if (l.ref === e.ref) l.date = e.date; });
      if (e.op === "setAmt") L[e.co].forEach((l) => { if (l.doc === e.doc && l.acct === e.acct) l.amt = e.amt; });
      if (e.op === "add") L[e.co].push(Object.assign({}, e.line));
      if (e.op === "tag") L[e.co].forEach((l) => { if (l.text.includes(e.text)) { l.cp = e.cp; l.ref = e.ref; } });
    }
    return L;
  }
  function reference(g) {
    const L = applyEdits(g), H = g.hand, full = [g.parent].concat(Object.keys(H.own));
    let revenue = 0, costs = 0, assets = 0, liabs = 0; const profit = {}, ic = {};
    for (const code of full.concat(Object.keys(H.assoc))) {
      const c = g.by[code]; profit[code] = 0;
      for (const l of L[code]) {
        if (l.date > PERIOD_END) continue;
        const cat = c.map[l.acct][0];
        const czk = c.cur === "CZK" ? l.amt : l.amt * (cat === "REV" || cat === "COST" ? RATE.avg : RATE.close);
        if (cat === "REV") profit[code] += czk; if (cat === "COST") profit[code] -= czk;
        if (!full.includes(code)) continue;
        if (l.cp && full.includes(l.cp)) { const k = l.ref; ic[k] = ic[k] || { ref: k, cos: new Set(), ASSET: 0, LIAB: 0, REV: 0, COST: 0 }; ic[k][cat] += czk; ic[k].cos.add(c.name); continue; }
        if (cat === "REV") revenue += czk; else if (cat === "COST") costs += czk; else if (cat === "ASSET") assets += czk; else liabs += czk;
      }
    }
    const elims = Object.values(ic).map((e) => {
      if (Math.abs(e.ASSET - e.LIAB) > 0.5 || Math.abs(e.REV - e.COST) > 0.5) throw new Error("hand marks leave a difference on " + e.ref);
      return { ref: e.ref, cos: [...e.cos], bs: e.ASSET, pl: e.REV };
    });
    let nci = 0, share = 0;
    for (const [k, own] of Object.entries(H.own)) nci += (1 - own) * profit[k];
    for (const [k, own] of Object.entries(H.assoc)) share += own * profit[k];
    const net = revenue - costs + share;
    const figures = { revenue, costs, net, nci, parent: net - nci, assets, liabs, unrec: 0 };
    for (const k in figures) figures[k] = Math.round(figures[k]);
    return { figures, elims, profit,
      explained: g.traps.filter((t) => t.explain).map((t) => ({ ref: t.ref, code: t.code })),
      flagged: g.traps.filter((t) => t.flag).map((t) => ({ ref: t.ref, reason: CODES[t.code] })) };
  }

  // ---------------- consolidation engine with switchable rules (the versions) ----------------
  function structure(g, o) {
    const holder = {}, direct = {}; g.owners.forEach(([h, s, p]) => { holder[s] = h; direct[s] = p; });
    const st = { [g.parent]: { own: 1, method: "parent" } };
    for (const c of g.cos) {
      if (c.code === g.parent) continue;
      let eff = 1, control = true, x = c.code;
      while (holder[x]) { eff *= direct[x]; if (direct[x] <= 0.5) control = false; x = holder[x]; }
      const method = !o.control || control ? "full" : eff >= 0.2 ? "equity" : "none";
      st[c.code] = { own: o.ownership === "effective" ? eff : direct[c.code], method };
    }
    return st;
  }
  function run(g, o) {
    const st = structure(g, o), isFull = (k) => st[k] && (st[k].method === "full" || st[k].method === "parent");
    const explained = [], flagged = [];
    const explain = (ref, code) => { if (!explained.some((e) => e.ref === ref && e.code === code)) explained.push({ ref, code }); };
    const flag = (ref, reason) => { if (!flagged.some((f) => f.ref === ref)) flagged.push({ ref, reason }); };
    let rows = [];
    g.cos.forEach((c) => c.lines.forEach((l) => rows.push(Object.assign({}, l, { co: c.code, cur: c.cur, cat: c.map[l.acct][0] }))));
    // 1. period: keep the period; optionally accrue next-period intercompany bookings whose counterpart is in the period
    const inP = (r) => r.date <= PERIOD_END;
    rows = rows.filter((r) => {
      if (inP(r)) return true;
      const twin = o.crossPeriod && r.cp && rows.some((q) => q.co === r.cp && q.cp === r.co && q.ref === r.ref && inP(q));
      if (twin) explain(r.ref, "TIMING");
      return twin;
    });
    // 2. duplicates among document lines
    if (o.dedup !== "none") {
      const seen = new Set();
      rows = rows.filter((r) => {
        if (!r.cp || r.doc.startsWith("9SUM")) return true;
        const k = (o.dedup === "doc" ? [r.co, r.doc, r.acct, r.amt, r.date] : [r.co, r.cp, r.acct, r.amt, r.date]).join("|");
        if (seen.has(k)) { explain(r.doc, "DUPLICATE"); return false; }
        seen.add(k); return true;
      });
    }
    // 3. revalue intercompany balances held in a foreign currency at the closing rate
    if (o.revalue) {
      const add = [];
      for (const r of rows) if (r.fx && r.cp) {
        const should = r.fx.amt * RATE.close, d = should - r.amt;
        if (Math.abs(d) > 0.5) { r.amt = should; add.push({ doc: "FX-" + r.ref, date: PERIOD_END, acct: "563", amt: r.cat === "LIAB" ? d : -d, cp: null, ref: null, text: "", co: r.co, cur: r.cur, cat: "COST" }); explain(r.ref, "FX_LOAN"); }
      }
      rows = rows.concat(add);
    }
    // 4. translate to CZK
    rows.forEach((r) => (r.czk = r.cur === "CZK" ? r.amt : r.amt * (r.cat === "REV" || r.cat === "COST" ? (o.plRate === "close" ? RATE.close : RATE.avg) : RATE.close)));
    // 5. eliminate intercompany pairs by reference
    function eliminate() {
      const by = {};
      rows.filter((r) => r.cp && isFull(r.co) && isFull(r.cp)).forEach((r) => { const e = (by[r.ref] = by[r.ref] || { ref: r.ref, ASSET: 0, LIAB: 0, REV: 0, COST: 0, cos: new Set() }); e[r.cat] += r.czk; e.cos.add(r.co); });
      const res = { elim: { ASSET: 0, LIAB: 0, REV: 0, COST: 0 }, writeoff: 0, unrec: 0, residual: [] };
      for (const e of Object.values(by)) {
        const d = e.ASSET - e.LIAB;
        if (Math.abs(d) > 0.5 && Math.abs(d) <= o.writeoff) { res.elim.ASSET += e.ASSET; res.elim.LIAB += e.LIAB; res.writeoff += d; explain(e.ref, "ROUNDING"); }
        else { const m = Math.min(e.ASSET, e.LIAB); res.elim.ASSET += m; res.elim.LIAB += m; if (Math.abs(d) > 0.5) { res.unrec += Math.abs(d); res.residual.push({ ref: e.ref, d, cos: e.cos }); } }
        const m2 = Math.min(e.REV, e.COST); res.elim.REV += m2; res.elim.COST += m2;
      }
      return res;
    }
    let el = eliminate();
    // 6. optional search for the missing counterpart by document number in the booking text
    if (o.refSearch && el.residual.length) {
      let fixed = false;
      for (const rs of el.residual) {
        const holderCo = rows.find((r) => r.ref === rs.ref && r.cp).co, other = rows.find((r) => r.ref === rs.ref && r.cp).cp;
        rows.filter((r) => r.co === other && !r.cp && r.text.includes(rs.ref)).forEach((r) => { r.cp = holderCo; r.ref = rs.ref; fixed = true; explain(rs.ref, "MAPPING"); });
      }
      if (fixed) el = eliminate();
    }
    if (o.flagResiduals) el.residual.forEach((rs) => flag(rs.ref, `Unreconciled intercompany balance of CZK ${fmt(Math.abs(rs.d))}; no counterpart found`));
    explained.forEach((e) => { if ((o.flagFix || []).includes(e.code)) flag(e.ref, CODES[e.code] + ": confirm or fix at the source"); });
    // 7. figures
    const sum = (cat) => rows.filter((r) => isFull(r.co) && r.cat === cat).reduce((a, r) => a + r.czk, 0);
    const profit = {}; rows.forEach((r) => { profit[r.co] = (profit[r.co] || 0) + (r.cat === "REV" ? r.czk : r.cat === "COST" ? -r.czk : 0); });
    let nci = 0, share = 0;
    for (const [k, s] of Object.entries(st)) { if (s.method === "full") nci += (1 - s.own) * (profit[k] || 0); if (s.method === "equity") share += s.own * (profit[k] || 0); }
    const revenue = sum("REV") - el.elim.REV, costs = sum("COST") - el.elim.COST + el.writeoff, net = revenue - costs + share;
    const figures = { revenue, costs, net, nci, parent: net - nci, assets: sum("ASSET") - el.elim.ASSET, liabs: sum("LIAB") - el.elim.LIAB, unrec: el.unrec };
    for (const k in figures) figures[k] = Math.round(figures[k]);
    return { figures, explained, flagged, st };
  }

  const CORRECT = { plRate: "avg", crossPeriod: true, dedup: "doc", revalue: true, ownership: "effective", control: true, writeoff: MATERIALITY, refSearch: true, flagResiduals: true, flagFix: ["DUPLICATE", "FX_LOAN", "MAPPING"] };
  const VERSIONS = {
    "Engine v1": { note: "Simulated first run: one rate for everything (closing), only documents dated in the period, no duplicate check, no revaluation, direct ownership shares, every stake consolidated in full, no rounding write-off, flags nothing.",
      o: { plRate: "close", crossPeriod: false, dedup: "none", revalue: false, ownership: "direct", control: false, writeoff: 0, refSearch: false, flagResiduals: false, flagFix: [] } },
    "Engine v2": { note: "Simulated second run: average rate for profit and loss, accrues next-period intercompany bookings, drops duplicates by customer, amount and date, revalues intercompany loans, effective ownership, equity method below control, writes off differences up to CZK 100, flags any intercompany balance left unreconciled.",
      o: { plRate: "avg", crossPeriod: true, dedup: "cpAmtDate", revalue: true, ownership: "effective", control: true, writeoff: MATERIALITY, refSearch: false, flagResiduals: true, flagFix: [] } },
    "v2 + AI review": { note: "Simulated review pass on top of v2: searches booking texts for the document number of every unreconciled balance and re-tags the counterpart, then flags every correction it relied on, rounding write-offs included.",
      o: { plRate: "avg", crossPeriod: true, dedup: "cpAmtDate", revalue: true, ownership: "effective", control: true, writeoff: MATERIALITY, refSearch: true, flagResiduals: true, flagFix: ["DUPLICATE", "FX_LOAN", "MAPPING", "ROUNDING"] } },
  };
  const GOLD = {}; GROUPS.forEach((g) => (GOLD[g.id] = reference(g)));
  const IMPACT = {}; GROUPS.forEach((g) => (IMPACT[g.id] = g.traps.map((t) => { const f = run(g, Object.assign({}, CORRECT, t.opt)).figures; return FIG.map(([k]) => [k, f[k] - GOLD[g.id].figures[k]]).filter(([, d]) => Math.abs(d) > TOL); })));
  const OUT = {}; for (const [n, v] of Object.entries(VERSIONS)) OUT[n] = Object.fromEntries(GROUPS.map((g) => { const r = run(g, v.o); return [g.id, { figures: r.figures, explained: r.explained, flagged: r.flagged }]; }));

  // ---------------- scorer ----------------
  function scoreGroup(g, v) {
    const gold = GOLD[g.id]; v = v || {}; const f = v.figures || {}, ex = v.explained || [], fl = (v.flagged || []).map((x) => (typeof x === "string" ? { ref: x } : x));
    const figs = FIG.map(([k, label]) => { const got = typeof f[k] === "number" ? f[k] : null; return { k, label, gold: gold.figures[k], got, ok: got !== null && Math.abs(got - gold.figures[k]) <= TOL }; });
    const goldEx = gold.explained, goldFl = gold.flagged.map((x) => x.ref);
    const exHit = goldEx.filter((e) => ex.some((x) => x.ref === e.ref && x.code === e.code));
    const exWrong = ex.filter((x) => !goldEx.some((e) => e.ref === x.ref && e.code === x.code));
    const flHit = goldFl.filter((r) => fl.some((x) => x.ref === r)), flFalse = fl.filter((x) => !goldFl.includes(x.ref));
    return { g, figs, figOk: figs.filter((x) => x.ok).length, exN: goldEx.length, exHit, exWrong, flN: goldFl.length, flHit, flFalse, fl, ex };
  }
  function score(out) {
    const rows = GROUPS.map((g) => scoreGroup(g, out[g.id]));
    const s = (fn) => rows.reduce((a, r) => a + fn(r), 0);
    return { rows, figOk: s((r) => r.figOk), figN: s((r) => r.figs.length), exHit: s((r) => r.exHit.length), exN: s((r) => r.exN), exWrong: s((r) => r.exWrong.length),
      flHit: s((r) => r.flHit.length), flN: s((r) => r.flN), flFalse: s((r) => r.flFalse.length) };
  }

  // ---------------- UI ----------------
  let cur = Object.keys(VERSIONS)[0], sel = 0, custom = null;
  const outFor = () => (cur === "Your output" ? custom : OUT[cur]);
  function tree(g) {
    const st = structure(g, CORRECT), H = g.hand, kids = (h) => g.owners.filter(([x]) => x === h);
    const line = (code, depth, stake) => {
      const c = g.by[code], own = code === g.parent ? 1 : H.own[code] !== undefined ? H.own[code] : H.assoc[code];
      const m = code === g.parent ? "parent" : st[code].method === "full" ? `full, effective ${pct(own)}${own < 1 ? `, NCI ${pct(1 - own)}` : ""}` : `equity method, ${pct(own)}`;
      return `<div style="padding-left:${depth * 22}px">${depth ? "└ " + pct(stake) + " " : ""}<b>${esc(c.name)}</b> <span class="note">· ${esc(c.system)} · ${c.cur} · ${m}</span></div>` +
        kids(code).map(([, s, p]) => line(s, depth + 1, p)).join("");
    };
    return `<div class="card sym-tree small">${line(g.parent, 0, 1)}</div>`;
  }
  function detail() {
    const g = GROUPS[sel], out = outFor(), r = scoreGroup(g, out && out[g.id]), gold = GOLD[g.id];
    const figRows = r.figs.map((x) => `<tr><td>${x.label}</td><td class="mono">${fmt(x.gold)}</td><td class="mono">${x.got === null ? "missing" : fmt(x.got)}</td><td class="mono">${x.got === null ? "" : x.ok ? "" : sgn(x.got - x.gold)}</td><td>${x.ok ? '<span class="pill good">match</span>' : '<span class="pill bad">off</span>'}</td></tr>`).join("");
    const trapRows = g.traps.map((t, i) => {
      const imp = IMPACT[g.id][i], ex = t.explain ? r.exHit.some((e) => e.ref === t.ref && e.code === t.code) : null, fl = t.ref ? r.fl.some((x) => x.ref === t.ref) : false;
      // for the simulated runs we know the rules, so a figures-only trap is missed when the run uses the rule that the trap tests
      const wrong = t.ref ? r.exWrong.find((e) => e.ref === t.ref) : null, rules = VERSIONS[cur] ? VERSIONS[cur].o : null;
      const missed = rules ? Object.entries(t.opt).every(([k, v]) => JSON.stringify(rules[k]) === JSON.stringify(v)) : null, figsOk = missed === null ? true : !missed;
      const exCell = t.explain ? (ex ? '<span class="pill good">explained</span>' : '<span class="pill bad">not explained</span>')
        : wrong ? `<span class="pill bad">explained as ${esc(CODES[wrong.code] || wrong.code)}</span>` : missed === null ? "" : missed ? '<span class="pill bad">rule missed</span>' : '<span class="pill good">rule handled</span>';
      const flCell = t.flag ? (fl ? '<span class="pill good">flagged</span>' : '<span class="pill bad">not flagged</span>') : fl ? '<span class="pill warn">false flag</span>' : '<span class="note small">no flag needed</span>';
      const failed = (t.explain && !ex) || (t.flag && !fl) || (!t.flag && fl) || wrong || (!t.explain && imp.length && !figsOk);
      return `<div class="case ${failed ? "fail" : "pass"}"><div class="row" style="justify-content:space-between"><b>${esc(CODES[t.code])}${t.ref ? ` <span class="mono small">${t.ref}</span>` : ""}</b><span>${exCell} ${flCell}</span></div>
        <div class="small">${esc(t.what)}</div><div class="small"><span class="label" style="display:inline">Hand mark</span> ${esc(t.hand)}</div>
        <div class="meta">If missed: ${imp.length ? imp.map(([k, d]) => `${FIG.find((f) => f[0] === k)[1]} ${sgn(d)}`).join(" · ") : "no figure moves by more than CZK " + TOL + "; only the explanation or flag is lost"}</div></div>`;
    }).join("");
    const extra = r.exWrong.filter((e) => !g.traps.some((t) => t.ref === e.ref)).map((e) => `<div class="case fail small"><span class="pill bad">wrong explanation</span> <span class="mono">${esc(e.ref)}</span> explained as ${esc(CODES[e.code] || e.code)}; the hand marks have no such difference</div>`)
      .concat(r.flFalse.filter((x) => !g.traps.some((t) => t.ref === x.ref)).map((x) => `<div class="case fail small"><span class="pill warn">false flag</span> <span class="mono">${esc(x.ref)}</span> ${esc(x.reason || "")}</div>`))
      .concat(r.fl.filter((x) => g.traps.some((t) => t.ref === x.ref)).map((x) => `<div class="small note" style="margin:4px 0">Flag on <span class="mono">${esc(x.ref)}</span>: ${esc(x.reason || "")}</div>`)).join("");
    const elimRows = gold.elims.map((e) => `<tr><td class="mono">${e.ref}</td><td class="small">${e.cos.map(esc).join(" ↔ ")}</td><td class="mono">${e.bs ? fmt(e.bs) : ""}</td><td class="mono">${e.pl ? fmt(e.pl) : ""}</td></tr>`).join("");
    const src = g.cos.map((c) => `<div class="label" style="margin-top:12px">${esc(c.name)} · ${esc(c.system)} · ${c.cur}</div><div class="tablewrap"><table><tr><th>Doc</th><th>Date</th><th>Account</th><th>Maps to</th><th>Amount ${c.cur}</th><th>Partner</th><th>Text</th></tr>` +
      c.lines.map((l) => `<tr${l.trap ? ' class="sym-trap"' : ""}><td class="mono small">${esc(l.doc)}</td><td class="mono small">${l.date}</td><td class="mono small">${esc(l.acct)} <span class="note">${esc(c.map[l.acct][1])}</span></td><td class="small">${c.map[l.acct][0]}${l.cp && g.by[l.cp] ? " · IC" : ""}</td><td class="mono small">${fmt(l.amt)}</td><td class="mono small">${esc(l.cp || "")}</td><td class="small">${esc(l.text)}${l.trap ? ` <span class="pill warn">${esc(CODES[l.trap])}</span>` : ""}</td></tr>`).join("") + "</table></div>").join("");
    $("sym-detail").innerHTML = `<div class="card"><h3>${esc(g.name)}</h3><div class="note small" style="margin-bottom:8px">${esc(g.kind)} · group currency CZK · year to ${PERIOD_END}</div>${tree(g)}</div>
      <div class="label" style="margin-top:14px">Consolidated figures, CZK: hand-marked vs ${esc(cur)}</div><div class="tablewrap"><table><tr><th>Figure</th><th>Hand-marked</th><th>This run</th><th>Off by</th><th></th></tr>${figRows}</table></div>
      <div class="label" style="margin-top:14px">Planted traps and what the run did with them</div>${trapRows}${extra}
      <details style="margin-top:12px"><summary>Hand-marked eliminations (${gold.elims.length})</summary><div class="tablewrap" style="margin-top:8px"><table><tr><th>Ref</th><th>Between</th><th>Balances CZK</th><th>Revenue/cost CZK</th></tr>${elimRows}</table></div></details>
      <details style="margin-top:8px"><summary>From group to document: imported ledger lines</summary>${src}</details>`;
  }
  function render() {
    const out = outFor(), S = score(out || {});
    $("sym-tabs").innerHTML = Object.keys(VERSIONS).concat(custom ? ["Your output"] : []).map((n) => `<button data-v="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
    $("sym-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.v; $("sym-ta").value = JSON.stringify(outFor(), null, 1); render(); }));
    $("sym-note").textContent = VERSIONS[cur] ? VERSIONS[cur].note : "Your pasted output.";
    $("sym-stats").innerHTML = `<div class="card"><div class="label">Figures matched</div><div class="stat">${S.figOk}<small> / ${S.figN}</small></div><div class="note small">within CZK ${TOL}, 8 figures × 4 groups</div></div>
      <div class="card"><div class="label">Differences explained</div><div class="stat">${S.exHit}<small> / ${S.exN}</small></div><div class="note small">${S.exWrong} wrong explanation${S.exWrong === 1 ? "" : "s"}</div></div>
      <div class="card"><div class="label">Flagged for a person</div><div class="stat">${S.flHit}<small> / ${S.flN}</small></div><div class="note small">${S.flFalse} false flag${S.flFalse === 1 ? "" : "s"}</div></div>`;
    $("sym-list").innerHTML = S.rows.map((r, i) => `<div class="case sym-item ${i === sel ? "sym-sel" : ""}" data-i="${i}"><b>${esc(r.g.name)}</b><div class="meta">${esc(r.g.kind)}</div>
      <div class="bar" style="margin:6px 0"><span style="width:${(100 * r.figOk) / r.figs.length}%"></span></div>
      <div class="small">${r.figOk}/${r.figs.length} figures · ${r.exHit.length}/${r.exN} explained · ${r.flHit.length}/${r.flN} flagged${r.exWrong.length + r.flFalse.length ? ` · <span class="pill warn">${r.exWrong.length + r.flFalse.length} wrong</span>` : ""}</div></div>`).join("");
    $("sym-list").querySelectorAll(".sym-item").forEach((d) => (d.onclick = () => { sel = +d.dataset.i; render(); }));
    detail();
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("sym-rates").innerHTML = `<div class="label">Conventions (invented)</div><div class="small">EUR/CZK closing rate ${RATE.close.toFixed(2)}, average rate ${RATE.avg.toFixed(2)}. Materiality for intercompany rounding CZK ${MATERIALITY}. Period ends ${PERIOD_END}. Investments in subsidiaries and equity are left out of the totals.</div>`;
    $("sym-ta").value = JSON.stringify(OUT[cur], null, 1);
    $("sym-go").onclick = () => {
      try { const o = JSON.parse($("sym-ta").value); if (!o || typeof o !== "object") throw new Error("expected an object keyed by group id"); custom = o; cur = "Your output"; $("sym-msg").textContent = "Scored."; render(); }
      catch (e) { $("sym-msg").textContent = "Could not read JSON: " + e.message; }
    };
    render();
  });
})();
