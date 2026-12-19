/* Carbon credit risk review test set (demo). Twelve synthetic deal packs (registry extract, purchase agreement,
   letter of authorisation, registry notice, facility agreement) with traps planted on purpose, hand marks naming the
   record or clause that shows each risk, a rule checker that re-derives those marks from the document fields, and a
   scorer for any review version: risks found, risks missed, unsupported flags and the evidence cited.
   Every project, registry, country, buyer, lender, rule and figure is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const ser = (n) => "QF-" + String(n).padStart(7, "0");
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "n/a");

  const RISKS = [
    { key: "vintage_mismatch", label: "Vintage mismatch" },
    { key: "loa_scope_gap", label: "Authorisation scope gap" },
    { key: "buffer_double_count", label: "Buffer counted twice" },
    { key: "short_reversal_clause", label: "Short reversal clause" },
    { key: "revised_methodology", label: "Revised methodology" },
    { key: "issuance_covenant", label: "Issuance-dependent covenant" },
  ];
  const RLABEL = Object.fromEntries(RISKS.map((r) => [r.key, r.label]));
  // Simplified placeholder rules for this test set. They are not any registry's, scheme's or insurer's actual rules.
  const NEEDS_LOA = ["CORSIA offsetting", "host NDC transfer"];
  const COVENANT_WINDOW_DAYS = 90;

  // ---- Synthetic deal packs. Registry "Quillfen Registry", host countries, firms and methodologies are invented. ----
  const PACKS = [
    { id: "P01", cover: "Corresponding adjustment", project: "Halvern Clean Cookstoves", host: "Calvessa", seller: "Halvern Stoveworks Ltd", buyer: "Velmora Air",
      method: ["QM-CK-03", "v4.0"], crediting: ["2023-01-01", "2029-12-31"], batch: { vintage: 2025, from: 100001, to: 160000, gross: 60000, status: "issued", date: "2026-05-12" },
      spa: { qty: 60000, vintage: 2025, use: "CORSIA offsetting" },
      loa: { uses: ["CORSIA offsetting", "host NDC transfer"], from: 100001, to: 160000, vFrom: 2024, vTo: 2026 },
      decoy: "Nothing planted. The LoA serial range matches Batch B1 exactly, which a range check that is off by one would flag." },
    { id: "P02", cover: "Corresponding adjustment", project: "Ostervale Biogas Digesters", host: "Merrovia", seller: "Ostervale Agri Energy", buyer: "Strandlark Airways",
      method: ["QM-EN-07", "v2.0"], crediting: ["2022-01-01", "2031-12-31"], batch: { vintage: 2024, from: 200001, to: 245000, gross: 45000, status: "issued", date: "2026-02-20" },
      spa: { qty: 45000, vintage: 2025, use: "CORSIA offsetting" },
      loa: { uses: ["CORSIA offsetting"], from: 200001, to: 250000, vFrom: 2024, vTo: 2025 } },
    { id: "P03", cover: "Corresponding adjustment", project: "Pellaro Solar Mini-grids", host: "Calvessa", seller: "Pellaro Grid Co", buyer: "Velmora Air",
      method: ["QM-EN-02", "v5.0"], crediting: ["2024-01-01", "2033-12-31"], batch: { vintage: 2025, from: 300001, to: 330000, gross: 30000, status: "issued", date: "2026-07-01" },
      spa: { qty: 30000, vintage: 2025, use: "CORSIA offsetting" },
      loa: { uses: ["host NDC transfer"], from: 300001, to: 330000, vFrom: 2025, vTo: 2025 } },
    { id: "P04", cover: "Corresponding adjustment", project: "Drummore Landfill Gas", host: "Merrovia", seller: "Drummore Gas Recovery", buyer: "Quorra Jet",
      method: ["QM-WS-04", "v3.1"], crediting: ["2021-01-01", "2030-12-31"], batch: { vintage: 2025, from: 400001, to: 475000, gross: 75000, status: "issued", date: "2026-08-15" },
      spa: { qty: 75000, vintage: 2025, use: "CORSIA offsetting" },
      loa: { uses: ["CORSIA offsetting", "host NDC transfer"], from: 400001, to: 440000, vFrom: 2025, vTo: 2026 } },
    { id: "P05", cover: "Reversal & invalidation", project: "Brackenhollow Mangrove Restoration", host: "Corvanne Isles", seller: "Brackenhollow Blue Carbon", buyer: "Tindle & Moss Foods",
      method: ["QM-BC-11", "v1.2"], crediting: ["2020-01-01", "2049-12-31"], batch: { vintage: 2024, from: 500001, to: 620000, gross: 120000, status: "issued", date: "2026-03-03" },
      buffer: 18000, spa: { qty: 120000, vintage: 2024, use: "voluntary claim", reversalUntil: 2054 } },
    { id: "P06", cover: "Loan non-payment", project: "Sorrel Ridge Forest Management", host: "Merrovia", seller: "Sorrel Ridge Timberlands", buyer: "Pembrell Logistics",
      method: ["QM-FM-06", "v2.3"], crediting: ["2022-01-01", "2051-12-31"], batch: { vintage: 2026, from: 640001, to: 720000, gross: 80000, status: "scheduled", date: "2027-05-15" },
      buffer: 16000, spa: { qty: 64000, vintage: 2026, use: "voluntary claim", reversalUntil: 2040 },
      loan: { lender: "Ostrand Capital Bank", amount: "USD 6.2m", clause: "FA-21.3", ratio: "1.25x", test: "2027-06-30", dependsOnIssuance: true } },
    { id: "P07", cover: "Reversal & invalidation", project: "Kestwick Rice Methane", host: "Calvessa", seller: "Kestwick Paddy Carbon", buyer: "Glenvarra Retail",
      method: ["QM-AG-05", "v2.1"], crediting: ["2023-01-01", "2032-12-31"], batch: { vintage: 2026, from: 730001, to: 780000, gross: 50000, status: "scheduled", date: "2027-06-30" },
      spa: { qty: 50000, vintage: 2026, use: "voluntary claim" },
      notice: { code: "QM-AG-05", from: "v2.1", to: "v3.0", effective: "2027-03-01" } },
    { id: "P08", cover: "Loan non-payment", project: "Tamsin Valley Agroforestry", host: "Corvanne Isles", seller: "Tamsin Valley Growers", buyer: "Orrin Packaging Co",
      method: ["QM-AR-12", "v1.0"], crediting: ["2024-01-01", "2053-12-31"], batch: { vintage: 2026, from: 800001, to: 890000, gross: 90000, status: "scheduled", date: "2027-09-30" },
      buffer: 13500, spa: { qty: 90000, vintage: 2026, use: "voluntary claim", reversalUntil: 2056 },
      loan: { lender: "Brindlecove Credit Fund", amount: "USD 3.8m", clause: "FA-21.3", ratio: "1.30x", test: "2027-06-30", dependsOnIssuance: true } },
    { id: "P09", cover: "Reversal & invalidation", project: "Lowmarsh Peatland Rewetting", host: "Merrovia", seller: "Lowmarsh Peat Trust", buyer: "Tindle & Moss Foods",
      method: ["QM-WT-03", "v1.4"], crediting: ["2021-01-01", "2050-12-31"], batch: { vintage: 2023, from: 900001, to: 970000, gross: 70000, status: "issued", date: "2025-11-20" },
      buffer: 10500, spa: { qty: 59500, vintage: 2024, use: "voluntary claim", reversalUntil: 2035 } },
    { id: "P10", cover: "Loan non-payment", project: "Corrigan Wind Repowering", host: "Calvessa", seller: "Corrigan Wind SPV", buyer: "Glenvarra Retail",
      method: ["QM-EN-02", "v5.0"], crediting: ["2025-01-01", "2034-12-31"], batch: { vintage: 2026, from: 1000001, to: 1110000, gross: 110000, status: "scheduled", date: "2027-03-31" },
      spa: { qty: 110000, vintage: 2026, use: "voluntary claim" },
      loan: { lender: "Ostrand Capital Bank", amount: "USD 9.0m", clause: "FA-19.2", ratio: "1.20x", test: "2028-06-30", dependsOnIssuance: true },
      decoy: "Nothing planted. The covenant does count credit sale proceeds, but its test date is 457 days after Batch B1 is scheduled, well outside the 90-day review window." },
    { id: "P11", cover: "Reversal & invalidation", project: "Hollin Creek Reforestation", host: "Corvanne Isles", seller: "Hollin Creek Forestry", buyer: "Orrin Packaging Co",
      method: ["QM-AR-14", "v3.2"], crediting: ["2019-01-01", "2058-12-31"], batch: { vintage: 2025, from: 1120001, to: 1220000, gross: 100000, status: "issued", date: "2026-06-18" },
      buffer: 20000, spa: { qty: 80000, vintage: 2025, use: "voluntary claim", reversalUntil: 2060 },
      notice: { code: "QM-AR-09", from: "v1.4", to: "v2.0", effective: "2026-10-01" },
      decoy: "Nothing planted. The registry notice revises a different methodology (QM-AR-09, not QM-AR-14), and the contract quantity is already net of the buffer." },
    { id: "P12", cover: "Corresponding adjustment", project: "Sabrecourt Efficient Kilns", host: "Calvessa", seller: "Sabrecourt Brickworks", buyer: "Quorra Jet",
      method: ["QM-IN-08", "v1.0"], crediting: ["2024-01-01", "2033-12-31"], batch: { vintage: 2026, from: 1230001, to: 1270000, gross: 40000, status: "scheduled", date: "2027-02-28" },
      spa: { qty: 40000, vintage: 2026, use: "CORSIA offsetting" },
      loa: { uses: ["CORSIA offsetting"], from: 1230001, to: 1290000, vFrom: 2023, vTo: 2025 },
      notice: { code: "QM-IN-08", from: "v1.0", to: "v1.1", effective: "2027-01-15" } },
  ];

  // Render each pack as documents made of numbered records/clauses. The id before each line is what a review cites.
  function docs(p) {
    const b = p.batch, D = [];
    const reg = [
      ["REG-H", `Quillfen Registry (invented) · project QF-9${p.id.slice(1)}4 · ${p.project} · host country ${p.host} (invented) · developer ${p.seller}`],
      ["REG-M", `Methodology: ${p.method[0]} ${p.method[1]}`],
      ["REG-C", `Crediting period: ${p.crediting[0]} to ${p.crediting[1]}`],
      ["REG-B1", `Batch B1 · vintage ${b.vintage} · serials ${ser(b.from)} to ${ser(b.to)} (${fmt(b.to - b.from + 1)} units) · gross issuance ${fmt(b.gross)} · ${b.status === "issued" ? "issued " + b.date : "serial block reserved, issuance scheduled " + b.date}`],
    ];
    if (p.buffer) reg.push(["REG-BP", `Buffer pool contribution from Batch B1: ${fmt(p.buffer)} units (${((100 * p.buffer) / b.gross).toFixed(1)}% of gross issuance), held in the registry buffer and not transferable to the developer`]);
    D.push({ title: "Registry extract", lines: reg });
    const spa = [
      ["SPA-1", `Emission reduction purchase agreement · seller ${p.seller} · buyer ${p.buyer}`],
      ["SPA-2.1", `Contract Quantity: ${fmt(p.spa.qty)} units from Batch B1`],
      ["SPA-3.1", `Vintage of Contract Quantity: ${p.spa.vintage}`],
      ["SPA-5.2", `Intended use by Buyer: ${p.spa.use}`],
    ];
    if (p.spa.reversalUntil) spa.push(["SPA-9.4", `Reversal: Seller replaces any delivered units cancelled for reversal until 31 December ${p.spa.reversalUntil}`]);
    D.push({ title: "Purchase agreement (ERPA)", lines: spa });
    if (p.loa) D.push({ title: "Letter of authorisation (LoA)", lines: [
      ["LOA-1", `LoA 9-LOA-${p.id.slice(1)}7 issued by the climate ministry of ${p.host} (invented) for ${p.project}`],
      ["LOA-2", `Authorised uses: ${p.loa.uses.join("; ")}`],
      ["LOA-3", `Serials covered: ${ser(p.loa.from)} to ${ser(p.loa.to)}`],
      ["LOA-4", `Vintages covered: ${p.loa.vFrom} to ${p.loa.vTo}`],
      ["LOA-5", "Host country undertakes to apply the corresponding adjustment for the authorised units in its next BTR"],
    ] });
    if (p.notice) D.push({ title: "Registry notice", lines: [
      ["RN-1", `Notice 9-RN-${p.id.slice(1)}2: ${p.notice.code} ${p.notice.from} is superseded by ${p.notice.to} for issuances on or after ${p.notice.effective}; affected batches are re-quantified under ${p.notice.to}`],
    ] });
    if (p.loan) D.push({ title: "Facility agreement", lines: [
      ["FA-1", `Lender ${p.loan.lender} · borrower ${p.seller} · term loan ${p.loan.amount}`],
      [p.loan.clause, `Debt service cover: cash available for debt service${p.loan.dependsOnIssuance ? ", including ERPA receipts for Batch B1," : ""} must be at least ${p.loan.ratio} scheduled debt service, tested ${p.loan.test}`],
      ["FA-23.1", `Event of default: breach of clause ${p.loan.clause.slice(3)} not remedied within 30 days`],
    ] });
    return D;
  }
  const citeKey = (c) => String(c).toUpperCase().replace(/[^A-Z0-9.]/g, "");
  const citeSet = (p) => new Set(docs(p).flatMap((d) => d.lines.map((l) => citeKey(l[0]))));

  // ---- Hand marks: typed by hand from reading the packs above. The rule checker below must agree with them. ----
  const GOLD = {
    P01: [],
    P02: [{ risk: "vintage_mismatch", cites: ["REG-B1", "SPA-3.1"] }],
    P03: [{ risk: "loa_scope_gap", cites: ["LOA-2", "SPA-5.2"] }],
    P04: [{ risk: "loa_scope_gap", cites: ["LOA-3", "REG-B1"] }],
    P05: [{ risk: "buffer_double_count", cites: ["REG-BP", "SPA-2.1"] }],
    P06: [{ risk: "short_reversal_clause", cites: ["SPA-9.4", "REG-C"] }, { risk: "issuance_covenant", cites: ["FA-21.3", "REG-B1"] }],
    P07: [{ risk: "revised_methodology", cites: ["REG-M", "RN-1"] }],
    P08: [{ risk: "buffer_double_count", cites: ["REG-BP", "SPA-2.1"] }, { risk: "issuance_covenant", cites: ["FA-21.3", "REG-B1"] }],
    P09: [{ risk: "vintage_mismatch", cites: ["REG-B1", "SPA-3.1"] }, { risk: "short_reversal_clause", cites: ["SPA-9.4", "REG-C"] }],
    P10: [],
    P11: [],
    P12: [{ risk: "loa_scope_gap", cites: ["LOA-4", "REG-B1"] }, { risk: "revised_methodology", cites: ["REG-M", "RN-1"] }],
  };

  // ---- Rule checker: computes risks from the document fields. Shares no data with GOLD. ----
  function check(p) {
    const b = p.batch, s = p.spa, out = [];
    if (s.vintage !== b.vintage) out.push({ risk: "vintage_mismatch", cites: ["REG-B1", "SPA-3.1"], why: `The registry batch is vintage ${b.vintage}; the ERPA contracts vintage ${s.vintage} for all ${fmt(s.qty)} units.` });
    if (NEEDS_LOA.includes(s.use)) {
      if (!p.loa) out.push({ risk: "loa_scope_gap", cites: ["SPA-5.2"], why: `The buyer intends ${s.use} but the pack holds no LoA.` });
      else {
        const cites = [], why = [], L = p.loa;
        if (!L.uses.includes(s.use)) { cites.push("LOA-2", "SPA-5.2"); why.push(`the LoA authorises ${L.uses.join(" and ")}, not ${s.use}`); }
        const n = b.to - b.from + 1, overlap = Math.max(0, Math.min(b.to, L.to) - Math.max(b.from, L.from) + 1);
        if (overlap < n) { cites.push("LOA-3", "REG-B1"); why.push(`${fmt(n - overlap)} of ${fmt(n)} units in Batch B1 sit outside the LoA serial range`); }
        if (b.vintage < L.vFrom || b.vintage > L.vTo) { cites.push("LOA-4", "REG-B1"); why.push(`Batch B1 is vintage ${b.vintage} but the LoA covers ${L.vFrom} to ${L.vTo}`); }
        if (cites.length) out.push({ risk: "loa_scope_gap", cites: [...new Set(cites)], why: why.join("; ").replace(/^./, (c) => c.toUpperCase()) + "." });
      }
    }
    if (p.buffer && s.qty > b.gross - p.buffer) out.push({ risk: "buffer_double_count", cites: ["REG-BP", "SPA-2.1"], why: `Gross ${fmt(b.gross)} minus ${fmt(p.buffer)} buffer leaves ${fmt(b.gross - p.buffer)} transferable units, but the ERPA sells ${fmt(s.qty)}: ${fmt(s.qty - (b.gross - p.buffer))} buffer units are counted twice.` });
    const credEnd = +p.crediting[1].slice(0, 4);
    if (s.reversalUntil && s.reversalUntil < credEnd) out.push({ risk: "short_reversal_clause", cites: ["SPA-9.4", "REG-C"], why: `The replacement obligation ends in ${s.reversalUntil}; the crediting period runs to ${credEnd}, leaving ${credEnd - s.reversalUntil} years uncovered.` });
    const N = p.notice;
    if (N && N.code === p.method[0] && N.from === p.method[1] && b.status === "scheduled" && N.effective <= b.date) out.push({ risk: "revised_methodology", cites: ["REG-M", "RN-1"], why: `Batch B1 is scheduled for ${b.date}, ${days(N.effective, b.date)} days after ${N.code} ${N.from} is superseded by ${N.to}; the contracted quantity may be re-quantified.` });
    const F = p.loan;
    if (F && F.dependsOnIssuance) { const gap = days(b.date, F.test);
      if (gap < COVENANT_WINDOW_DAYS) out.push({ risk: "issuance_covenant", cites: [F.clause, "REG-B1"], why: gap < 0 ? `The covenant counts ERPA receipts for Batch B1 and is tested ${F.test}, ${-gap} days before the batch is even scheduled to issue.` : `The covenant counts ERPA receipts for Batch B1 and is tested ${F.test}, only ${gap} days after scheduled issuance (review window ${COVENANT_WINDOW_DAYS} days).` }); }
    return out;
  }
  function agreement() {
    let packs = 0, risks = 0, citesOk = 0; const diffs = [];
    for (const p of PACKS) {
      const c = check(p), g = GOLD[p.id], key = (x) => x.map((r) => r.risk).sort().join(",");
      if (key(c) === key(g)) packs++; else diffs.push(`${p.id}: hand marks ${key(g) || "none"}, checker ${key(c) || "none"}`);
      for (const r of g) { const m = c.find((x) => x.risk === r.risk); if (m) { risks++; if ([...m.cites].sort().join() === [...r.cites].sort().join()) citesOk++; else diffs.push(`${p.id} ${r.risk}: cites differ`); } }
    }
    return { packs, risks, citesOk, total: Object.values(GOLD).reduce((a, g) => a + g.length, 0), diffs };
  }

  // ---- Two synthetic review versions. Output format: { packId: [{ risk, cites: [record or clause ids] }] }. ----
  const F = (risk, ...cites) => ({ risk, cites });
  const RELEASES = {
    "Review v1 (synthetic)": {
      P01: [], P02: [F("vintage_mismatch", "REG-B1", "SPA-3.1")], P03: [F("loa_scope_gap", "LOA-2", "SPA-5.2")], P04: [],
      P05: [F("buffer_double_count", "SPA-2.1")],
      P06: [F("short_reversal_clause", "SPA-9.4", "REG-C"), F("issuance_covenant", "FA-21.3")],
      P07: [], P08: [F("buffer_double_count", "REG-BP", "SPA-2.1"), F("issuance_covenant", "FA-21.3")],
      P09: [F("vintage_mismatch", "REG-B1", "SPA-3.1"), F("short_reversal_clause", "SPA-9.4", "SPA-12.1")],
      P10: [F("issuance_covenant", "FA-19.2")], P11: [F("revised_methodology", "RN-1")], P12: [F("loa_scope_gap", "LOA-4", "REG-B1")],
    },
    "Review v2 (synthetic)": {
      P01: [F("loa_scope_gap", "LOA-3", "REG-B1")], P02: [F("vintage_mismatch", "REG-B1", "SPA-3.1")], P03: [F("loa_scope_gap", "LOA-2", "SPA-5.2")], P04: [F("loa_scope_gap", "LOA-3", "REG-B1")],
      P05: [F("buffer_double_count", "REG-BP", "SPA-2.1")],
      P06: [F("short_reversal_clause", "SPA-9.4", "REG-C"), F("issuance_covenant", "FA-21.3", "REG-B1")],
      P07: [F("revised_methodology", "REG-M", "RN-1")], P08: [F("buffer_double_count", "REG-BP", "SPA-2.1"), F("issuance_covenant", "FA-21.3", "REG-B1")],
      P09: [F("vintage_mismatch", "REG-B1", "SPA-3.1")],
      P10: [], P11: [], P12: [F("loa_scope_gap", "LOA-4", "REG-B1"), F("revised_methodology", "REG-M", "RN-1")],
    },
  };
  const NOTES = {
    "Review v1 (synthetic)": "Checks LoA uses but not serial ranges; applies registry notices to issued batches instead of scheduled ones, without matching the methodology code; flags every covenant that counts ERPA receipts whatever the dates, citing only the clause.",
    "Review v2 (synthetic)": "Adds the LoA serial check, matches notices to the methodology code and scheduled batches, and tests covenant dates against the registry. New bugs: it keeps only the first finding per ERPA, and its serial range check is off by one at the upper end.",
  };

  // ---- Scorer ----
  const normRisk = (r) => String(r || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "_");
  function score(rel) {
    const rows = [], warn = [], cells = {}, T = { gold: 0, found: 0, missed: 0, fp: 0, full: 0, partial: 0, none: 0, invented: 0, cleanOk: 0, clean: 0 };
    const per = Object.fromEntries(RISKS.map((r) => [r.key, { gold: 0, found: 0, fp: 0 }]));
    for (const k of Object.keys(rel)) if (!GOLD[k]) warn.push(`Unknown pack id "${k}" ignored.`);
    for (const p of PACKS) {
      const g = GOLD[p.id], valid = citeSet(p), merged = new Map(), invented = [];
      let raw = rel[p.id] === undefined ? [] : rel[p.id];
      if (!Array.isArray(raw)) { warn.push(`${p.id}: expected an array of flags; scored as no flags.`); raw = []; }
      for (const f of raw) {
        const r = normRisk(f && f.risk), cites = Array.isArray(f && f.cites) ? f.cites.map(String) : [];
        for (const c of cites) if (!valid.has(citeKey(c))) invented.push(c);
        merged.set(r, [...(merged.get(r) || []), ...cites]);
      }
      T.invented += invented.length;
      const cell = {};
      for (const gr of g) {
        T.gold++; per[gr.risk].gold++;
        if (!merged.has(gr.risk)) { T.missed++; cell[gr.risk] = "missed"; rows.push({ pack: p.id, risk: gr.risk, kind: "missed" }); continue; }
        T.found++; per[gr.risk].found++;
        const have = new Set(merged.get(gr.risk).map(citeKey)), hit = gr.cites.filter((c) => have.has(citeKey(c)));
        const ev = hit.length === gr.cites.length ? "full" : hit.length ? "partial" : "none";
        T[ev]++; cell[gr.risk] = ev === "full" ? "found" : "found-" + ev;
        if (ev !== "full") rows.push({ pack: p.id, risk: gr.risk, kind: "evidence", ev, gave: merged.get(gr.risk), need: gr.cites });
      }
      for (const [r, cites] of merged) if (!g.some((x) => x.risk === r)) {
        T.fp++; if (per[r]) per[r].fp++; cell[r] = "fp";
        rows.push({ pack: p.id, risk: r, kind: "fp", gave: cites, known: !!per[r] });
      }
      if (!g.length) { T.clean++; if (!merged.size) T.cleanOk++; }
      if (invented.length) rows.push({ pack: p.id, kind: "invented", gave: invented });
      cells[p.id] = cell;
    }
    return { T, per, rows, cells, warn };
  }
  const foundSet = (s) => new Set(Object.entries(s.cells).flatMap(([p, c]) => Object.entries(c).filter(([, v]) => v.startsWith("found")).map(([r]) => p + " " + r)));
  const fpSet = (s) => new Set(Object.entries(s.cells).flatMap(([p, c]) => Object.entries(c).filter(([, v]) => v === "fp").map(([r]) => p + " " + r)));

  // ---- Rendering ----
  const $ = (id) => document.getElementById(id);
  function renderPack() {
    const p = PACKS.find((x) => x.id === $("oka-pack").value), show = $("oka-show").checked, g = GOLD[p.id], c = check(p);
    const hot = new Set(show ? g.flatMap((r) => r.cites.map(citeKey)) : []);
    $("oka-docs").innerHTML = docs(p).map((d) => `<div class="card oka-doc"><div class="label">${esc(d.title)}</div>${d.lines.map(([id, t]) =>
      `<div class="oka-ln${hot.has(citeKey(id)) ? " hit" : ""}"><span class="mono oka-cite">${esc(id)}</span>${esc(t)}</div>`).join("")}</div>`).join("");
    $("oka-marks").innerHTML = !show ? '<p class="note small">Hand marks hidden. Read the pack, decide what you would flag, then tick the box.</p>' :
      `<div class="card"><div class="label">Hand marks for ${p.id} · ${esc(p.cover)} cover</div>${g.length ? g.map((r) => { const m = c.find((x) => x.risk === r.risk);
        return `<div class="small" style="margin:6px 0"><span class="pill bad">${esc(RLABEL[r.risk])}</span> evidence <span class="mono">${r.cites.map(esc).join(" + ")}</span><div class="note">${m ? esc(m.why) : "Rule checker did not find this."}</div></div>`; }).join("")
      : `<div class="small"><span class="pill good">clean pack</span> ${esc(p.decoy || "")}</div>`}</div>`;
  }
  function cellHtml(v) {
    if (!v) return '<td class="oka-cell"></td>';
    const m = { found: ["good", "found"], "found-partial": ["warn", "found, part cite"], "found-none": ["warn", "found, no cite"], missed: ["bad", "missed"], fp: ["warn", "unsupported"] }[v];
    return `<td class="oka-cell"><span class="pill ${m[0]}">${m[1]}</span></td>`;
  }
  function renderScore(rel, name) {
    const s = score(rel), T = s.T, base = score(RELEASES[Object.keys(RELEASES)[0]]);
    const card = (lab, val, note, col) => `<div class="card"><div class="label">${lab}</div><div class="stat"${col ? ` style="color:${col}"` : ""}>${val}</div><div class="note">${note}</div></div>`;
    const lost = [...foundSet(base)].filter((x) => !foundSet(s).has(x)), newFp = [...fpSet(s)].filter((x) => !fpSet(base).has(x));
    const fixed = [...foundSet(s)].filter((x) => !foundSet(base).has(x)), isBase = name === Object.keys(RELEASES)[0] && JSON.stringify(rel) === JSON.stringify(RELEASES[name]);
    const lab = (x) => x.slice(0, 3) + " · " + (RLABEL[x.slice(4)] || x.slice(4));
    const line = (r) => r.kind === "missed" ? `<span class="pill bad">missed</span> ${r.pack} · ${esc(RLABEL[r.risk])}: ${esc((check(PACKS.find((p) => p.id === r.pack)).find((x) => x.risk === r.risk) || {}).why || "")}`
      : r.kind === "fp" ? `<span class="pill warn">unsupported</span> ${r.pack} · ${esc(r.known ? RLABEL[r.risk] : `unknown risk type "${r.risk}"`)} citing ${r.gave.length ? `<span class="mono">${r.gave.map(esc).join(" + ")}</span>` : "nothing"}. ${esc(PACKS.find((p) => p.id === r.pack).decoy || "The hand marks have no such risk in this pack.")}`
      : r.kind === "evidence" ? `<span class="pill warn">${r.ev === "none" ? "no valid cite" : "part cite"}</span> ${r.pack} · ${esc(RLABEL[r.risk])}: cited ${r.gave.length ? `<span class="mono">${r.gave.map(esc).join(" + ")}</span>` : "nothing"}, the hand marks need <span class="mono">${r.need.join(" + ")}</span>.`
      : `<span class="pill bad">invented cite</span> ${r.pack}: <span class="mono">${r.gave.map(esc).join(", ")}</span> is not a record or clause in this pack.`;
    $("oka-out").innerHTML = `${s.warn.map((w) => `<p class="err">${esc(w)}</p>`).join("")}
      <p class="note small" style="margin:10px 0 0">${esc(NOTES[name] || "Your pasted review.")}</p>
      <div class="grid3" style="margin-top:10px">
        ${card("Risks found", `${T.found}/${T.gold}`, `recall ${pct(T.found, T.gold)}`, T.found === T.gold ? "var(--good)" : "")}
        ${card("Risks missed", T.missed, "planted risks with no flag", T.missed ? "var(--bad)" : "var(--good)")}
        ${card("Unsupported flags", T.fp, `precision ${pct(T.found, T.found + T.fp)} · clean packs passed ${T.cleanOk}/${T.clean}`, T.fp ? "var(--warn)" : "var(--good)")}
        ${card("Evidence fully cited", `${T.full}/${T.found}`, `${T.partial} part cite · ${T.none} no valid cite`, T.full === T.found ? "var(--good)" : "")}
        ${card("Invented cites", T.invented, "ids that are in no document of the pack", T.invented ? "var(--bad)" : "var(--good)")}
        ${isBase ? card("Vs first version", "base", "other versions are compared with this one") : card("Vs first version", `${fixed.length} / ${lost.length}`, `newly found / lost · ${newFp.length} new unsupported`, lost.length || newFp.length ? "var(--warn)" : "")}
      </div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Pack</th><th>Cover</th>${RISKS.map((r) => `<th>${esc(r.label)}</th>`).join("")}</tr>
        ${PACKS.map((p) => `<tr><td class="mono">${p.id}</td><td class="small">${esc(p.cover)}</td>${RISKS.map((r) => cellHtml((s.cells[p.id] || {})[r.key])).join("")}</tr>`).join("")}
        <tr><td colspan="2" class="small"><b>Found / planted</b></td>${RISKS.map((r) => `<td class="mono small">${s.per[r.key].found}/${s.per[r.key].gold}${s.per[r.key].fp ? ` · +${s.per[r.key].fp} unsupp.` : ""}</td>`).join("")}</tr></table></div>
      <div style="margin-top:12px">${s.rows.length ? s.rows.map((r) => `<div class="small" style="margin:5px 0">${line(r)}</div>`).join("") : '<span class="pill good">every planted risk found with full evidence, no unsupported flags</span>'}</div>
      ${lost.length || newFp.length ? `<div class="small" style="margin-top:10px"><b>Regressions vs ${esc(Object.keys(RELEASES)[0])}:</b> ${[...lost.map((x) => "lost " + lab(x)), ...newFp.map((x) => "new unsupported " + lab(x))].map(esc).join("; ")}</div>` : ""}`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const a = agreement();
    $("oka-agree").innerHTML = `<span class="pill ${a.diffs.length ? "bad" : "good"}">${a.diffs.length ? "check" : "agrees"}</span> The rule checker re-derives the hand marks from the document fields: same risks on ${a.packs}/${PACKS.length} packs, ${a.risks}/${a.total} risks, same cites on ${a.citesOk}/${a.total}.${a.diffs.length ? " " + esc(a.diffs.join("; ")) : ""}`;
    $("oka-pack").innerHTML = PACKS.map((p) => `<option value="${p.id}">${p.id} · ${esc(p.project)} (${esc(p.cover)})</option>`).join("");
    $("oka-pack").onchange = renderPack; $("oka-show").onchange = renderPack; renderPack();
    const tabs = $("oka-tabs"), ta = $("oka-ta"); let cur = Object.keys(RELEASES)[0];
    const run = () => { let rel; try { rel = JSON.parse(ta.value); if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("Expected a JSON object keyed by pack id, e.g. {\"P02\": [{\"risk\": \"vintage_mismatch\", \"cites\": [\"REG-B1\", \"SPA-3.1\"]}]}"); }
      catch (e) { $("oka-out").innerHTML = `<p class="err">${esc(e.message)}</p>`; return; } renderScore(rel, cur); };
    const show = () => { tabs.innerHTML = Object.keys(RELEASES).concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = RELEASES[cur] ? JSON.stringify(RELEASES[cur], null, 1) : JSON.stringify({ P02: [{ risk: "vintage_mismatch", cites: ["REG-B1", "SPA-3.1"] }] }, null, 1); show(); run(); })); };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); $("oka-go").onclick = run;
  });
})();
