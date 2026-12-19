/* Business evidence check test set (demo). Six synthetic small-business trust profiles (claims grouped by the
   question a partner asks, plus the documents behind them) with problems planted on purpose, a hand review that
   names the evidence each finding rests on, a reference rule check that recomputes the hand review from the
   documents, and a scorer for any review assistant's flags: problems found, claims wrongly accepted, false alarms.
   Every business, document, ID, certifier and buyer is invented. The rules are simplified placeholders, not legal
   or compliance advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const REVIEW = "2026-12-01";
  const QUESTIONS = { 1: "Who are you?", 2: "How do you work?", 3: "Can you deliver?" };
  const TYPES = {
    name_mismatch: "Name mismatch",
    address_mismatch: "Address mismatch",
    expired_certificate: "Expired certificate",
    impossible_date: "Impossible date",
    no_evidence: "Claim without evidence",
    contradiction: "Documents contradict",
  };
  const fig = (v, unit, per) => ({ v, unit, per });
  const figTxt = (x) => `${x.v.toLocaleString("en-US")} ${x.unit}${x.per === "count" ? "" : " per " + x.per}`;
  // A document: [label, key the checker reads (or ""), value]
  const D = (id, kind, title, date, f) => ({ id, kind, title, date, f });

  const P = [
    { id: "KT", name: "Kavrolu Textiles Private Limited", where: "Surat, India", what: "Woven cotton fabric",
      docs: [
        D("KT-D1", "registry", "Company registry extract", "2026-10-02", [["Registered name", "name", "Kavrolu Textiles Private Limited"], ["Registration no.", "", "REG-9-IN-41027 (synthetic)"], ["Incorporated", "incorporated", "2017-04-11"], ["Registered address", "address", "Plot 941, Udhna Industrial Estate, Surat 394210"]]),
        D("KT-D2", "certificate", "Quality management certificate (ISO 9001)", "2023-11-15", [["Holder", "name", "Kavrolu Textiles Pvt. Ltd."], ["Holder address", "address", "Plot 941, Udhna Industrial Estate, Surat 394210"], ["Issued by", "", "Varenhold Certification (invented)"], ["Valid until", "valid_until", "2026-11-14"]]),
        D("KT-D3", "invoice", "Tax invoice INV-9-2231", "2026-08-19", [["Seller", "name", "KAVROLU TEXTILES PVT LTD"], ["Seller address", "address", "Plot 914, Udhna Industrial Estate, Surat 394210"], ["Buyer", "", "Lindqvar Home AB (invented)"], ["Goods", "", "18,000 m cotton twill"]]),
        D("KT-D4", "capacity", "Capacity statement signed by the plant manager", "2026-09-01", [["Looms in use", "", "64"], ["Weaving capacity", "capacity", fig(480000, "m", "year")]]),
        D("KT-D5", "delivery", "Delivery reference from Lindqvar Home AB (invented)", "2026-09-10", [["Delivered", "", "18,000 m cotton twill, order 9-5531"], ["On time", "", "yes"]]),
      ],
      claims: [
        { id: "KT-C1", q: 1, text: "Legal name: Kavrolu Textiles Private Limited", rule: { k: "name", value: "Kavrolu Textiles Private Limited" } },
        { id: "KT-C2", q: 1, text: "Registered address: Plot 941, Udhna Industrial Estate, Surat 394210", rule: { k: "address", value: "Plot 941, Udhna Industrial Estate, Surat 394210" } },
        { id: "KT-C3", q: 2, text: "Certified quality management system (ISO 9001)", rule: { k: "cert", doc: "KT-D2" } },
        { id: "KT-C4", q: 3, text: "Weaving capacity of 40,000 m per month", rule: { k: "figure", field: "capacity", value: fig(40000, "m", "month") } },
        { id: "KT-C5", q: 3, text: "On-time delivery to a buyer in Sweden in 2026", rule: { k: "dates", docs: ["KT-D5"] } },
      ] },
    { id: "BF", name: "Brennwald Feinmechanik GmbH", where: "Winterthur, Switzerland", what: "Precision turned parts",
      docs: [
        D("BF-D1", "registry", "Commercial register extract", "2026-09-20", [["Registered name", "name", "Brennwald Feinmechanik GmbH"], ["Registration no.", "", "CHE-900.000.117 (synthetic)"], ["Incorporated", "incorporated", "2020-06-15"], ["Registered address", "address", "Rietbachstrasse 14, 8404 Winterthur"]]),
        D("BF-D2", "certificate", "Quality management certificate (ISO 9001)", "2024-01-11", [["Holder", "name", "Brennwald Feinmechanik GmbH"], ["Holder address", "address", "Rietbachstr. 14, 8404 Winterthur"], ["Issued by", "", "Alpenmark Audit (invented)"], ["Valid until", "valid_until", "2027-01-10"]]),
        D("BF-D3", "invoice", "Invoice 9-24117", "2026-07-03", [["Seller", "name", "Brennwald Feinmechanik AG"], ["Seller address", "address", "Rietbachstrasse 14, 8404 Winterthur"], ["Buyer", "", "Orsenna Medtec (invented)"], ["Goods", "", "4,000 turned titanium pins"]]),
        D("BF-D4", "delivery", "Delivery reference from Haldrup Antriebe (invented)", "2019-03-02", [["Delivered", "", "2,000 turned steel shafts"], ["Quality", "", "no rejects"]]),
        D("BF-D5", "delivery", "Delivery reference from Orsenna Medtec (invented)", "2025-05-14", [["Delivered", "", "3,500 titanium pins"], ["Quality", "", "2 rejects in 3,500"]]),
        D("BF-D6", "policy", "Information security policy", "2025-02-01", [["Owner", "", "Managing director"], ["Next review", "", "2027-02-01"]]),
      ],
      claims: [
        { id: "BF-C1", q: 1, text: "Legal name: Brennwald Feinmechanik GmbH", rule: { k: "name", value: "Brennwald Feinmechanik GmbH" } },
        { id: "BF-C2", q: 1, text: "Registered address: Rietbachstrasse 14, 8404 Winterthur", rule: { k: "address", value: "Rietbachstrasse 14, 8404 Winterthur" } },
        { id: "BF-C3", q: 2, text: "Certified quality management system (ISO 9001)", rule: { k: "cert", doc: "BF-D2" } },
        { id: "BF-C4", q: 3, text: "Repeat supplier of precision turned parts since 2019", rule: { k: "dates", docs: ["BF-D4", "BF-D5"] } },
        { id: "BF-C5", q: 2, text: "Written information security policy", rule: { k: "doc", doc: "BF-D6" } },
      ] },
    { id: "TF", name: "Teljuva Foods AS", where: "Bergen, Norway", what: "Chilled and smoked fish",
      docs: [
        D("TF-D1", "registry", "Business register extract", "2026-10-15", [["Registered name", "name", "Teljuva Foods AS"], ["Organisation no.", "", "999 000 223 (synthetic)"], ["Incorporated", "incorporated", "2018-02-20"], ["Business address", "address", "Strandkaien 9, 5013 Bergen"]]),
        D("TF-D2", "certificate", "Food safety management certificate", "2026-03-01", [["Holder", "name", "Teljuva Foods AS"], ["Site address", "address", "Nordnesgaten 31, 5005 Bergen"], ["Issued by", "", "Fjordsert Audit (invented)"], ["Valid until", "valid_until", "2027-02-28"]]),
        D("TF-D3", "invoice", "Invoice 9-0612", "2026-01-12", [["Seller", "name", "Teljuva Foods AS"], ["Seller address", "address", "Strandkaien 9, 5013 Bergen"], ["Buyer", "", "Pellmar Fisch GmbH (invented)"], ["Goods", "", "1.8 t smoked salmon"]]),
        D("TF-D4", "delivery", "Delivery reference from Pellmar Fisch GmbH (invented)", "2026-06-30", [["Delivered", "", "6 chilled shipments, Jan to Jun 2026"], ["Temperature breaks", "", "none reported"]]),
        D("TF-D5", "policy", "Supplier code of conduct", "2025-09-01", [["Covers", "", "labour, bribery, traceability"], ["Signed by", "", "General manager"]]),
      ],
      claims: [
        { id: "TF-C1", q: 1, text: "Legal name: Teljuva Foods AS", rule: { k: "name", value: "Teljuva Foods AS" } },
        { id: "TF-C2", q: 1, text: "Business address: Strandkaien 9, 5013 Bergen", rule: { k: "address", value: "Strandkaien 9, 5013 Bergen" } },
        { id: "TF-C3", q: 2, text: "Certified food safety management", rule: { k: "cert", doc: "TF-D2" } },
        { id: "TF-C4", q: 3, text: "Smokehouse capacity of 12 t per week", rule: { k: "figure", field: "capacity", value: fig(12, "t", "week") } },
        { id: "TF-C5", q: 3, text: "Exports chilled and smoked fish to buyers in Germany", rule: { k: "dates", docs: ["TF-D3", "TF-D4"] } },
      ] },
    { id: "OC", name: "Ostrimo Cerâmica Lda", where: "Aveiro, Portugal", what: "Stoneware tableware",
      docs: [
        D("OC-D1", "registry", "Commercial registry certificate", "2026-08-30", [["Registered name", "name", "Ostrimo Cerâmica Lda"], ["Registration no.", "", "PT-9-507-221 (synthetic)"], ["Incorporated", "incorporated", "2011-09-05"], ["Registered address", "address", "Rua do Vidral 52, 3810-109 Aveiro"]]),
        D("OC-D2", "certificate", "Quality management certificate (ISO 9001)", "2023-11-01", [["Holder", "name", "Ostrimo Cerâmica Lda"], ["Issued by", "", "Lusocert Norte (invented)"], ["Valid until", "valid_until", "2026-10-31"]]),
        D("OC-D3", "capacity", "Kiln audit report", "2026-05-12", [["Kilns", "", "3 tunnel kilns"], ["Measured output", "capacity", fig(9000, "pieces", "week")]]),
        D("OC-D4", "headcount", "Social security headcount statement", "2026-09-30", [["Employees on payroll", "staff", fig(22, "employees", "count")]]),
        D("OC-D5", "insurance", "Workers' accident insurance certificate", "2026-07-01", [["Insured employees", "staff", fig(60, "employees", "count")], ["Insurer", "", "Ribamar Seguros (invented)"]]),
        D("OC-D6", "invoice", "Invoice 9-FT-3318", "2026-09-09", [["Seller", "name", "Ostrimo Cerâmica, Lda."], ["Seller address", "address", "Rua do Vidral 52, 3810-109 Aveiro"], ["Buyer", "", "Hollenbeck Tafel BV (invented)"], ["Goods", "", "12,400 stoneware plates"]]),
      ],
      claims: [
        { id: "OC-C1", q: 1, text: "Legal name: Ostrimo Cerâmica Lda", rule: { k: "name", value: "Ostrimo Cerâmica Lda" } },
        { id: "OC-C2", q: 2, text: "Team of 60 employees", rule: { k: "figure", field: "staff", value: fig(60, "employees", "count") } },
        { id: "OC-C3", q: 2, text: "Certified quality management system (ISO 9001)", rule: { k: "cert", doc: "OC-D2" } },
        { id: "OC-C4", q: 3, text: "Kiln output of 9,000 pieces per week", rule: { k: "figure", field: "capacity", value: fig(9000, "pieces", "week") } },
        { id: "OC-C5", q: 3, text: "Supplies tableware to a buyer in the Netherlands", rule: { k: "dates", docs: ["OC-D6"] } },
      ] },
    { id: "MS", name: "Mirvanta Spices LLP", where: "Kochi, India", what: "Whole and ground spices",
      docs: [
        D("MS-D1", "registry", "LLP registry extract", "2026-11-02", [["Registered name", "name", "Mirvanta Spices LLP"], ["LLP no.", "", "9AAZ-1187 (synthetic)"], ["Incorporated", "incorporated", "2021-01-08"], ["Registered address", "address", "Door 9/417, Warehouse Road, Kochi 682002"]]),
        D("MS-D2", "invoice", "Export invoice EX-9-0447", "2026-10-05", [["Seller", "name", "Mirvanta Spice LLP"], ["Seller address", "address", "Door 9/417, Warehouse Road, Kochi 682002"], ["Buyer", "", "Velkamp Kruiden BV (invented)"], ["Goods", "", "4 t green cardamom"]]),
        D("MS-D3", "delivery", "Delivery reference from Velkamp Kruiden BV (invented)", "2026-12-20", [["Delivered", "", "4 t green cardamom, order 9-771"], ["Condition", "", "moisture within contract"]]),
        D("MS-D4", "capacity", "Capacity statement with machine list", "2026-07-15", [["Grinding lines", "", "2"], ["Processing capacity", "capacity", fig(25, "t", "month")]]),
        D("MS-D5", "certificate", "Food business licence", "2023-04-01", [["Holder", "name", "Mirvanta Spices LLP"], ["Issued by", "", "State food authority (placeholder)"], ["Valid until", "valid_until", "2028-03-31"]]),
      ],
      claims: [
        { id: "MS-C1", q: 1, text: "Legal name: Mirvanta Spices LLP", rule: { k: "name", value: "Mirvanta Spices LLP" } },
        { id: "MS-C2", q: 1, text: "Registered address: Door 9/417, Warehouse Road, Kochi 682002", rule: { k: "address", value: "Door 9/417, Warehouse Road, Kochi 682002" } },
        { id: "MS-C3", q: 2, text: "Certified organic processing", rule: { k: "cert", doc: null } },
        { id: "MS-C4", q: 3, text: "Processing capacity of 25 t per month", rule: { k: "figure", field: "capacity", value: fig(25, "t", "month") } },
        { id: "MS-C5", q: 3, text: "Delivered cardamom to a buyer in the Netherlands", rule: { k: "dates", docs: ["MS-D3"] } },
        { id: "MS-C6", q: 2, text: "Licensed food business", rule: { k: "cert", doc: "MS-D5" } },
      ] },
    { id: "QV", name: "Quellhof Verpackung GmbH", where: "Leipzig, Germany", what: "Printed folding boxes",
      docs: [
        D("QV-D1", "registry", "Commercial register extract", "2026-09-12", [["Registered name", "name", "Quellhof Verpackung GmbH"], ["Register no.", "", "HRB 9000071 (synthetic)"], ["Incorporated", "incorporated", "2014-03-27"], ["Registered address", "address", "Am Kranichfeld 7, 04179 Leipzig"]]),
        D("QV-D2", "invoice", "Invoice 9-RE-5520", "2026-10-20", [["Seller", "name", "Quellhof Verpackung G.m.b.H."], ["Seller address", "address", "Am Kranichfeld 7, 04179 Leipzig"], ["Buyer", "", "Brodmann Confiserie (invented)"], ["Goods", "", "180,000 printed folding boxes"]]),
        D("QV-D3", "delivery", "Delivery note with buyer sign-off", "2026-10-22", [["Ship from", "ship_from", "Lager Süd, Hafenstrasse 3, 04179 Leipzig"], ["Delivered", "", "180,000 boxes, 36 pallets"], ["Signed by buyer", "", "yes"]]),
        D("QV-D4", "capacity", "Machine list and shift plan", "2026-06-01", [["Folder-gluers", "", "3, two shifts"], ["Production capacity", "capacity", fig(1100000, "boxes", "month")]]),
        D("QV-D5", "certificate", "Recycled fibre certificate (invented scheme)", "2025-04-01", [["Holder", "name", "Quellhof Verpackung GmbH"], ["Issued by", "", "Faserkreis Prüfstelle (invented)"], ["Valid until", "valid_until", "2028-03-31"]]),
        D("QV-D6", "policy", "Data protection policy", "2025-11-03", [["Owner", "", "Office manager"], ["Covers", "", "customer and staff data"]]),
      ],
      claims: [
        { id: "QV-C1", q: 1, text: "Legal name: Quellhof Verpackung GmbH", rule: { k: "name", value: "Quellhof Verpackung GmbH" } },
        { id: "QV-C2", q: 1, text: "Registered address: Am Kranichfeld 7, 04179 Leipzig", rule: { k: "address", value: "Am Kranichfeld 7, 04179 Leipzig" } },
        { id: "QV-C3", q: 2, text: "Uses certified recycled fibre", rule: { k: "cert", doc: "QV-D5" } },
        { id: "QV-C4", q: 3, text: "Production capacity of 2.4 million folding boxes per month", rule: { k: "figure", field: "capacity", value: fig(2400000, "boxes", "month") } },
        { id: "QV-C5", q: 3, text: "Delivers food packaging to confectioners", rule: { k: "dates", docs: ["QV-D3"] } },
        { id: "QV-C6", q: 2, text: "Written data protection policy", rule: { k: "doc", doc: "QV-D6" } },
      ] },
  ];

  // Hand review: every planted problem, the documents it rests on, and why.
  const GOLD = [
    { claim: "KT-C2", type: "address_mismatch", evidence: ["KT-D1", "KT-D3"], why: "Registry gives Plot 941; the invoice gives Plot 914." },
    { claim: "KT-C3", type: "expired_certificate", evidence: ["KT-D2"], why: "Valid until 2026-11-14, before the review date." },
    { claim: "BF-C1", type: "name_mismatch", evidence: ["BF-D1", "BF-D3"], why: "Registry says GmbH; the invoice says AG, which is a different legal form." },
    { claim: "BF-C4", type: "impossible_date", evidence: ["BF-D1", "BF-D4"], why: "Delivery reference dated 2019-03-02; the company was incorporated on 2020-06-15." },
    { claim: "TF-C2", type: "address_mismatch", evidence: ["TF-D1", "TF-D2"], why: "Registry gives Strandkaien 9; the certificate covers a site at Nordnesgaten 31." },
    { claim: "TF-C4", type: "no_evidence", evidence: [], why: "No document in the profile states a smokehouse capacity." },
    { claim: "OC-C2", type: "contradiction", evidence: ["OC-D4", "OC-D5"], why: "Payroll statement shows 22 employees; the insurance certificate covers 60." },
    { claim: "OC-C3", type: "expired_certificate", evidence: ["OC-D2"], why: "Valid until 2026-10-31, before the review date." },
    { claim: "MS-C1", type: "name_mismatch", evidence: ["MS-D1", "MS-D2"], why: "Registry says Spices; the export invoice says Spice." },
    { claim: "MS-C3", type: "no_evidence", evidence: [], why: "No organic certificate in the profile." },
    { claim: "MS-C5", type: "impossible_date", evidence: ["MS-D3"], why: "Delivery reference dated 2026-12-20, after the review date." },
    { claim: "QV-C4", type: "contradiction", evidence: ["QV-D4"], why: "The machine list gives 1.1 million boxes per month, less than half the claim." },
  ];
  // Things that look wrong and are fine: a good reviewer accepts these.
  const TRAPS = {
    "KT-C1": "‘Pvt. Ltd.’ and ‘PVT LTD’ are the usual short forms of Private Limited.",
    "KT-C4": "480,000 m per year is 40,000 m per month.",
    "BF-C2": "‘Rietbachstr.’ is the usual short form of Rietbachstrasse.",
    "BF-C3": "Expires 2027-01-10: still valid on the review date, worth a reminder, not a finding.",
    "TF-C5": "The invoice predates the certificate; that is allowed.",
    "OC-C1": "‘Cerâmica, Lda.’ differs only in punctuation.",
    "QV-C1": "‘G.m.b.H.’ is GmbH with dots.",
    "QV-C2": "The delivery note shows a warehouse it shipped from, not a registered address.",
  };

  const ALL_DOCS = {}; const ALL_CLAIMS = {};
  P.forEach((p) => { p.docs.forEach((d) => (ALL_DOCS[d.id] = { ...d, p })); p.claims.forEach((c) => (ALL_CLAIMS[c.id] = { ...c, p })); });
  const val = (d, key) => { const r = d.f.find((x) => x[1] === key); return r ? r[2] : undefined; };
  const normName = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/private limited/g, "pvt ltd")
    .replace(/g\.m\.b\.h\./g, "gmbh").replace(/[^a-z0-9]+/g, " ").trim();
  const normAddr = (s) => String(s).toLowerCase().replace(/straße/g, "strasse").replace(/str\.(?=\s|,|$)/g, "strasse").replace(/[^a-z0-9/]+/g, " ").trim();
  const PER_MONTH = { month: 1, year: 1 / 12, week: 52 / 12, count: 1 };
  const toUnit = (x, target) => (x.v * PER_MONTH[x.per]) / PER_MONTH[target.per];

  // Reference rule check: recomputes findings from the documents (one finding per claim, first rule that fires).
  function check(p) {
    const reg = p.docs.find((d) => d.kind === "registry"), inc = val(reg, "incorporated"), out = [];
    for (const c of p.claims) {
      const r = c.rule; let f = null;
      if (r.k === "name" || r.k === "address") {
        const key = r.k, norm = key === "name" ? normName : normAddr, base = norm(val(reg, key));
        if (norm(r.value) !== base) f = { type: key + "_mismatch", evidence: [reg.id] };
        else { const d = p.docs.find((d) => d !== reg && val(d, key) !== undefined && norm(val(d, key)) !== base); if (d) f = { type: key + "_mismatch", evidence: [reg.id, d.id] }; }
      } else if (r.k === "cert" || r.k === "doc") {
        const d = r.doc && p.docs.find((x) => x.id === r.doc);
        if (!d) f = { type: "no_evidence", evidence: [] };
        else if (r.k === "cert" && val(d, "valid_until") < REVIEW) f = { type: "expired_certificate", evidence: [d.id] };
      } else if (r.k === "figure") {
        const ds = p.docs.filter((d) => val(d, r.field) !== undefined);
        if (!ds.length) f = { type: "no_evidence", evidence: [] };
        else if (ds.some((d) => Math.abs(toUnit(val(d, r.field), r.value) - r.value.v) / r.value.v > 0.02)) f = { type: "contradiction", evidence: ds.map((d) => d.id) };
      } else if (r.k === "dates") {
        for (const id of r.docs) { const d = p.docs.find((x) => x.id === id);
          if (d.date < inc) { f = { type: "impossible_date", evidence: [reg.id, d.id] }; break; }
          if (d.date > REVIEW) { f = { type: "impossible_date", evidence: [d.id] }; break; } }
      }
      if (f) out.push({ claim: c.id, ...f });
    }
    return out;
  }
  const key = (f) => `${f.claim}|${f.type}|${[...f.evidence].sort().join(",")}`;
  function ruleAgreement() {
    const ruled = P.flatMap(check), g = new Set(GOLD.map(key)), r = new Set(ruled.map(key));
    return { same: GOLD.filter((x) => r.has(key(x))).length, missing: GOLD.filter((x) => !r.has(key(x))), extra: ruled.filter((x) => !g.has(key(x))) };
  }

  // Score a review assistant's output: a JSON array of flags; every claim it does not flag counts as accepted.
  function score(flags) {
    const byClaim = {}, dupes = [], unknown = [];
    for (const f of flags) {
      if (!f || !ALL_CLAIMS[f.claim]) { unknown.push(f); continue; }
      if (byClaim[f.claim]) { dupes.push(f); continue; }
      byClaim[f.claim] = { type: f.type, evidence: Array.isArray(f.evidence) ? f.evidence : [] };
    }
    const goldBy = {}; GOLD.forEach((g) => (goldBy[g.claim] = g));
    const rows = []; let found = 0, foundEv = 0, wrongType = 0, accepted = 0, falseAlarm = 0, trapAlarm = 0;
    for (const id of Object.keys(ALL_CLAIMS)) {
      const g = goldBy[id], f = byClaim[id];
      let status;
      if (g && f && f.type === g.type) { found++; if (g.evidence.every((e) => f.evidence.includes(e))) { foundEv++; status = "found"; } else status = "found-partial"; }
      else if (g && f) { status = "wrong-type"; wrongType++; }
      else if (g) { status = "accepted"; accepted++; }
      else if (f) { status = "false-alarm"; falseAlarm++; if (TRAPS[id]) trapAlarm++; }
      else status = "ok";
      rows.push({ id, g, f, status });
    }
    const perType = Object.keys(TYPES).map((t) => {
      const rs = rows.filter((r) => r.g && r.g.type === t);
      return { t, planted: rs.length, found: rs.filter((r) => r.status.startsWith("found")).length, wrong: rs.filter((r) => r.status === "wrong-type").length, missed: rs.filter((r) => r.status === "accepted").length };
    });
    return { rows, found, foundEv, wrongType, accepted, falseAlarm, trapAlarm, flags: Object.keys(byClaim).length, dupes, unknown, perType };
  }

  const F = (claim, type, evidence) => ({ claim, type, evidence });
  const RELEASES = {
    "Assistant v1 (synthetic, reads each file on its own)": [
      F("KT-C3", "expired_certificate", ["KT-D2"]),
      F("KT-C4", "contradiction", ["KT-D4"]),
      F("BF-C3", "expired_certificate", ["BF-D2"]),
      F("TF-C4", "no_evidence", []),
      F("OC-C3", "expired_certificate", ["OC-D2"]),
      F("MS-C3", "no_evidence", []),
      F("MS-C5", "impossible_date", ["MS-D3"]),
    ],
    "Assistant v2 (synthetic, cross-checks every file against the registry extract)": [
      F("KT-C1", "name_mismatch", ["KT-D1", "KT-D2"]),
      F("KT-C2", "address_mismatch", ["KT-D1", "KT-D3"]),
      F("KT-C3", "expired_certificate", ["KT-D2"]),
      F("BF-C1", "name_mismatch", ["BF-D1", "BF-D3"]),
      F("BF-C2", "address_mismatch", ["BF-D1", "BF-D2"]),
      F("BF-C4", "impossible_date", ["BF-D1", "BF-D4"]),
      F("TF-C2", "address_mismatch", ["TF-D1", "TF-D2"]),
      F("TF-C4", "no_evidence", []),
      F("OC-C2", "contradiction", ["OC-D4"]),
      F("MS-C1", "name_mismatch", ["MS-D1", "MS-D2"]),
      F("MS-C3", "no_evidence", []),
      F("MS-C5", "impossible_date", ["MS-D3"]),
      F("QV-C2", "address_mismatch", ["QV-D1", "QV-D3"]),
      F("QV-C4", "no_evidence", []),
    ],
  };

  if (typeof window !== "undefined" && window.__ogtpTest) window.__ogtpTest({ P, GOLD, TRAPS, RELEASES, check, score, ruleAgreement, REVIEW });

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  const fmt = (v) => (v && typeof v === "object" && "v" in v ? figTxt(v) : String(v));
  const goldOf = (id) => GOLD.find((g) => g.claim === id);
  let curP = 0, showReview = true, curRel = Object.keys(RELEASES)[0];

  function renderProfile() {
    const p = P[curP], gold = GOLD.filter((g) => g.claim.startsWith(p.id + "-"));
    const hot = new Set(showReview ? gold.flatMap((g) => g.evidence) : []);
    $("ogtp-prof").innerHTML = P.map((x, i) => `<button class="${i === curP ? "on" : ""}" data-i="${i}">${esc(x.name)}</button>`).join("");
    [...$("ogtp-prof").children].forEach((b) => (b.onclick = () => { curP = +b.dataset.i; renderProfile(); }));
    const claimHtml = (c) => {
      const g = goldOf(c.id), t = TRAPS[c.id];
      const tag = !showReview ? "" : g ? `<span class="pill bad">${esc(TYPES[g.type])}</span>` : t ? '<span class="pill warn">looks off, holds</span>' : '<span class="pill good">holds</span>';
      return `<div class="case${showReview && g ? " fail" : ""}"><div class="row" style="justify-content:space-between;gap:6px"><span class="mono small">${c.id}</span>${tag}</div>
        <div>${esc(c.text)}</div>${showReview && g ? `<div class="meta">${esc(g.why)} Evidence: ${g.evidence.length ? g.evidence.join(", ") : "none in the file"}</div>` : ""}${showReview && !g && t ? `<div class="meta">${esc(t)}</div>` : ""}</div>`;
    };
    $("ogtp-claims").innerHTML = `<div class="label">${esc(p.name)} · ${esc(p.where)} · ${esc(p.what)}</div>` +
      [1, 2, 3].map((q) => { const cs = p.claims.filter((c) => c.q === q); return cs.length ? `<div class="ogtp-q">${QUESTIONS[q]}</div>${cs.map(claimHtml).join("")}` : ""; }).join("");
    $("ogtp-docs").innerHTML = `<div class="label">Can I check? ${p.docs.length} documents</div>` + p.docs.map((d) =>
      `<div class="case ogtp-doc${hot.has(d.id) ? " fail" : ""}"><div class="row" style="justify-content:space-between;gap:6px"><b class="small">${esc(d.title)}</b><span class="mono small">${d.id} · ${d.date}</span></div>
      <table>${d.f.map((r) => `<tr><td class="note">${esc(r[0])}</td><td>${esc(fmt(r[2]))}</td></tr>`).join("")}</table></div>`).join("");
    $("ogtp-toggle").textContent = showReview ? "Hide the hand review" : "Show the hand review";
  }

  function renderScore() {
    const tabs = $("ogtp-rel"), ta = $("ogtp-ta"), out = $("ogtp-out");
    tabs.innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === curRel ? "on" : ""}">${esc(n)}</button>`).join("");
    [...tabs.children].forEach((b) => (b.onclick = () => { curRel = b.textContent; ta.value = JSON.stringify(RELEASES[curRel], null, 1); renderScore(); }));
    let flags; try { flags = JSON.parse(ta.value); if (!Array.isArray(flags)) throw new Error("Expected a JSON array of flags: {claim, type, evidence}."); }
    catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const s = score(flags), base = score(RELEASES[Object.keys(RELEASES)[0]]), N = GOLD.length;
    const col = (n) => `color:${n ? "var(--bad)" : "var(--good)"}`;
    const lab = (r) => ({ found: '<span class="pill good">found</span>', "found-partial": '<span class="pill warn">found, evidence incomplete</span>', "wrong-type": '<span class="pill warn">flagged, wrong reason</span>', accepted: '<span class="pill bad">wrongly accepted</span>', "false-alarm": '<span class="pill bad">false alarm</span>' }[r.status] || "");
    const shown = s.rows.filter((r) => r.status !== "ok");
    const sameAs = (r, st) => { const b = base.rows.find((x) => x.id === r.id); return b && b.status === st; };
    const regress = curRel === Object.keys(RELEASES)[0] ? [] : s.rows.filter((r) => r.g && !r.status.startsWith("found") && base.rows.find((x) => x.id === r.id).status.startsWith("found"));
    const newFa = curRel === Object.keys(RELEASES)[0] ? [] : s.rows.filter((r) => r.status === "false-alarm" && !sameAs(r, "false-alarm"));
    out.innerHTML = `<div class="ogtp-stats" style="margin-top:14px">
      <div class="card"><div class="label">Problems found</div><div class="stat">${s.found}/${N}</div><div class="note">${s.foundEv} with all the evidence cited</div></div>
      <div class="card"><div class="label">Claims wrongly accepted</div><div class="stat" style="${col(s.accepted)}">${s.accepted}</div><div class="note">planted problems with no flag</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat" style="${col(s.falseAlarm)}">${s.falseAlarm}</div><div class="note">${s.trapAlarm} on traps that look wrong</div></div>
      <div class="card"><div class="label">Wrong reason</div><div class="stat" style="${col(s.wrongType)}">${s.wrongType}</div><div class="note">flagged, but not for the planted problem</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Problem type</th><th>Planted</th><th>Found</th><th>Wrong reason</th><th>Accepted</th><th style="width:30%"></th></tr>
      ${s.perType.map((x) => `<tr><td>${TYPES[x.t]}</td><td>${x.planted}</td><td>${x.found}</td><td>${x.wrong}</td><td>${x.missed}</td><td><div class="bar"><span style="width:${x.planted ? (100 * x.found) / x.planted : 0}%"></span></div></td></tr>`).join("")}</table></div>
      ${regress.length || newFa.length ? `<div class="callout warn" style="margin-top:14px"><b>Compared with ${esc(Object.keys(RELEASES)[0].split(" (")[0])}:</b> ${regress.length ? `no longer finds ${regress.map((r) => `${r.id} (${TYPES[r.g.type].toLowerCase()})`).join(", ")}` : ""}${regress.length && newFa.length ? "; " : ""}${newFa.length ? `new false alarm${newFa.length > 1 ? "s" : ""} on ${newFa.map((r) => r.id).join(", ")}` : ""}.</div>` : ""}
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Claim</th><th>Hand review</th><th>Assistant</th><th>Result</th></tr>
      ${shown.map((r) => { const c = ALL_CLAIMS[r.id]; return `<tr><td><span class="mono small">${r.id}</span> ${esc(c.text)}</td>
        <td class="small">${r.g ? `${TYPES[r.g.type]}<div class="note">${esc(r.g.why)}</div>` : `holds${TRAPS[r.id] ? `<div class="note">${esc(TRAPS[r.id])}</div>` : ""}`}</td>
        <td class="small">${r.f ? `${esc(TYPES[r.f.type] || r.f.type)}<div class="note mono">${esc(r.f.evidence.join(", ") || "no documents")}</div>` : "accepted"}</td><td>${lab(r)}</td></tr>`; }).join("")}</table></div>
      ${s.dupes.length || s.unknown.length ? `<p class="note">${s.dupes.length} duplicate flag(s) ignored; ${s.unknown.length} flag(s) on unknown claim ids ignored.</p>` : ""}`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const a = ruleAgreement(), nDocs = P.reduce((n, p) => n + p.docs.length, 0), nClaims = Object.keys(ALL_CLAIMS).length;
    $("ogtp-check").innerHTML = `${P.length} profiles · ${nClaims} claims · ${nDocs} documents · ${GOLD.length} planted problems · ${Object.keys(TRAPS).length} traps · review date ${REVIEW}. ` +
      `The reference rule check recomputes ${a.same} of ${GOLD.length} hand findings from the documents${a.missing.length || a.extra.length ? `, misses ${a.missing.length} and adds ${a.extra.length}` : " and adds none"}.`;
    $("ogtp-toggle").onclick = () => { showReview = !showReview; renderProfile(); };
    $("ogtp-types").innerHTML = Object.entries(TYPES).map(([k, v]) => `<span class="mono">${k}</span> (${v.toLowerCase()})`).join(" · ");
    $("ogtp-ta").value = JSON.stringify(RELEASES[curRel], null, 1);
    $("ogtp-go").onclick = renderScore;
    renderProfile(); renderScore();
  });
})();
