/* Contract data extraction test set (demo). Eleven synthetic contracts in English and Estonian with traps planted
   on purpose, every registry field labelled with its value and the line it comes from (or marked for a person to
   confirm), and a scorer that grades an extractor release on right fields, wrong fields and review calls, then
   recomputes the renewal or expiry date obligation tracking would set from its output.
   All parties, numbers and clauses are invented. Date rules are simplified placeholders, not legal advice.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pad = (n) => String(n).padStart(2, "0");

  // ---------- date helpers (UTC, ISO strings) ----------
  const T = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const addDays = (s, n) => iso(T(s) + n * 864e5);
  const dim = (y, m0) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
  const addMonths = (s, n) => {
    let [y, m, d] = s.split("-").map(Number); m = m - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return `${y}-${pad(m + 1)}-${pad(Math.min(d, dim(y, m)))}`;
  };
  // Placeholder convention: a term of N months from date X ends the day before the same date N months later.
  const termEnd = (s, months) => addDays(addMonths(s, months), -1);
  const daysBetween = (a, b) => Math.round((T(b) - T(a)) / 864e5);
  const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const en = (s) => { const [y, m, d] = s.split("-").map(Number); return `${d} ${MON[m - 1]} ${y}`; };
  const et = (s) => { const [y, m, d] = s.split("-"); return `${d}.${m}.${y}`; };
  const isoOk = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(T(s)) === s;

  // ---------- registry fields ----------
  const FIELDS = [
    { key: "counterparty", label: "Counterparty (legal name)", short: "party", type: "text" },
    { key: "effective_date", label: "Effective date", short: "effective", type: "date" },
    { key: "end_date", label: "End of current term", short: "end", type: "date" },
    { key: "auto_renewal", label: "Renews automatically", short: "renewal", type: "bool" },
    { key: "notice", label: "Non-renewal notice period", short: "notice", type: "period" },
    { key: "fee", label: "Monthly fee, EUR excl. VAT", short: "fee", type: "num" },
  ];

  // ---------- synthetic contracts ----------
  // L(text, tags, gloss, kind): a numbered line. H(text): a document header (not numbered).
  const L = (t, tags, gloss, kind) => ({ t, tags: tags || [], gloss, kind });
  const H = (h) => ({ h });
  const g = (v, ...at) => ({ v, at });                 // labelled value and the line tags it comes from
  const rv = (at, why) => ({ review: true, v: null, at, why }); // a person must confirm this field
  const US = "Saldoria OÜ";

  const CASES = [
    (() => { const eff = "2026-02-01", end = "2028-01-31"; return {
      id: "C1", title: "Software services agreement, plain English", party: "Quorvane", tags: ["control"],
      why: "Control case: every field is stated once, in plain English.",
      doc: [
        L("SOFTWARE SERVICES AGREEMENT No. 9-0412"),
        L(`This Agreement is made between ${US}, registry code 90000418 ("Customer"), and Quorvane Analytics Ltd, company number 90731125 ("Supplier").`, ["cp"]),
        L(`1. Term. This Agreement takes effect on ${en(eff)} and remains in force until ${en(end)}.`, ["eff", "end"]),
        L("2. Renewal. The Agreement renews automatically for successive 12-month periods unless either party gives written notice of non-renewal at least 60 days before the end of the then-current term.", ["ar", "notice"]),
        L("3. Fees. Customer pays Supplier a monthly fee of EUR 3,200.00, excluding VAT, invoiced monthly in advance.", ["fee"]),
        L("4. Notices under this Agreement go to legal@saldoria.example and contracts@quorvane.example."),
        L("Signed for Quorvane Analytics Ltd by its director, and for Saldoria OÜ by a management board member."),
      ],
      gold: { counterparty: g("Quorvane Analytics Ltd", "cp"), effective_date: g(eff, "eff"), end_date: g(end, "end"), auto_renewal: g(true, "ar"), notice: g("60 days", "notice"), fee: g(3200, "fee") },
    }; })(),
    (() => { const eff = "2026-04-15", end = "2027-04-14"; return {
      id: "C2", title: "Cloud hosting agreement with Amendment No. 1", party: "Tovaskel", tags: ["amendment"],
      why: "The signed amendment replaces the notice period. Reading only the main agreement gives 30 days instead of 90.",
      doc: [
        L("CLOUD HOSTING AGREEMENT No. 9-0577"),
        L(`Parties: ${US} ("Customer") and Tovaskel Cloud OÜ, registry code 90288314 ("Provider").`, ["cp"]),
        L(`1. Effective Date: ${en(eff)}.`, ["eff"]),
        L(`2. Initial Term: until ${en(end)}.`, ["end"]),
        L("3.1 This Agreement renews automatically for one year at a time.", ["ar"]),
        L("3.2 Either party may prevent renewal by written notice given at least 30 days before the end of the term.", ["notice_old"]),
        L("4. Fee: EUR 1,450.00 per month, excluding VAT.", ["fee"]),
        H(`Amendment No. 1 · signed by both parties on ${en("2026-09-03")}`),
        L("Amendment No. 1 to Cloud Hosting Agreement No. 9-0577."),
        L('Clause 3.2 of the Agreement is replaced as follows: "Either party may prevent renewal by written notice given at least 90 days before the end of the term."', ["notice"]),
        L("All other terms of the Agreement remain unchanged."),
      ],
      gold: { counterparty: g("Tovaskel Cloud OÜ", "cp"), effective_date: g(eff, "eff"), end_date: g(end, "end"), auto_renewal: g(true, "ar"), notice: g("90 days", "notice"), fee: g(1450, "fee") },
    }; })(),
    (() => { const eff = "2026-03-01", end = termEnd(eff, 24); return {
      id: "C3", title: "Subscription with a relative term and notice", party: "Hollowfen", tags: ["relative date"],
      why: `No end date is written. 24 months from ${en(eff)} ends on ${en(end)} (a leap day), and three months before that is not the same day as 90 days before it. The date convention is a simplified placeholder, not legal advice.`,
      doc: [
        L("DATA PLATFORM SUBSCRIPTION AGREEMENT No. 9-0630"),
        L(`Between ${US} and Hollowfen Systems Ltd, company number 90455172 ("Hollowfen").`, ["cp"]),
        L(`1.1 Commencement Date: ${en(eff)}.`, ["eff"]),
        L('1.2 The subscription runs for 24 months from the Commencement Date (the "Term").', ["end"]),
        L("1.3 At the end of the Term the subscription continues for further 12-month periods unless a party ends it under clause 1.4.", ["ar"]),
        L("1.4 A party wishing to end the subscription must notify the other party no later than three months before the end of the Term.", ["notice"]),
        L("2. Subscription fee: EUR 5,900.00 per month, excluding VAT.", ["fee"]),
      ],
      gold: { counterparty: g("Hollowfen Systems Ltd", "cp"), effective_date: g(eff, "eff"), end_date: g(end, "end"), auto_renewal: g(true, "ar"), notice: g("3 months", "notice"), fee: g(5900, "fee") },
    }; })(),
    (() => { const eff = "2026-06-01", end = "2029-05-31"; return {
      id: "C4", title: "Freight framework signed by a parent company", party: "Brindlemoss", tags: ["party names"],
      why: "Three names for one counterparty: a short name in the header, the legal name in the parties clause and the parent company in the signature block. The registry needs the contracting party.",
      doc: [
        L("BRINDLEMOSS FREIGHT · Framework Agreement No. 9-0718", ["hdr"]),
        L(`This Agreement is made between ${US} ("Shipper") and Brindlemoss Freight Services Ltd, company number 90612390 ("Carrier").`, ["cp"]),
        L(`1. This Agreement takes effect on ${en(eff)} and ends on ${en(end)}.`, ["eff", "end"]),
        L("2. There is no automatic renewal. Any extension needs a new written agreement.", ["ar"]),
        L("3. Rates are set per shipment in Annex 1. There is no fixed monthly fee.", ["nofee"]),
        L("Signed for and on behalf of the Carrier by Brindlemoss Group Holdings Ltd, its parent company, under power of attorney No. 9-55.", ["sig"]),
      ],
      gold: { counterparty: g("Brindlemoss Freight Services Ltd", "cp"), effective_date: g(eff, "eff"), end_date: g(end, "end"), auto_renewal: g(false, "ar"), notice: g(null), fee: g(null, "nofee") },
    }; })(),
    (() => { const eff = "2026-05-20", end = "2027-05-19"; return {
      id: "C5", title: "Printing agreement with a stamped, scanned annex", party: "Pallorin", tags: ["scanned page"],
      why: "A mailroom stamp on the scanned annex carries its own date and hides two digits of the fee.",
      doc: [
        L("PRINTING SERVICES AGREEMENT No. 9-0804"),
        L(`Parties: ${US} and Pallorin Print AS, registry code 90170256 ("Printer").`, ["cp"]),
        L(`1. This Agreement enters into force on the date of the last signature, ${en(eff)}.`, ["eff"]),
        L(`2. The term is fixed and ends on ${en(end)}.`, ["end"]),
        L("3. The Agreement renews automatically for 12 months unless either party objects in writing at least 45 days before the term ends.", ["ar", "notice"]),
        L("4. The monthly fee is set out in Annex 2."),
        H("Annex 2 · scanned page, a mailroom stamp covers the fee table"),
        L("[STAMP] RECEIVED 12.05.2026 · SALDORIA OÜ MAILROOM", ["stamp"], null, "scan"),
        L("Monthly fee: EUR 2,▒▒0.00 excl. VAT", ["fee"], null, "scan"),
      ],
      gold: { counterparty: g("Pallorin Print AS", "cp"), effective_date: g(eff, "eff"), end_date: g(end, "end"), auto_renewal: g(true, "ar"), notice: g("45 days", "notice"),
        fee: rv(["fee"], "Two digits of the fee are under the stamp. Any figure is a guess; a person should read the signed original.") },
    }; })(),
    (() => { const eff = "2026-04-03", end = "2028-04-02"; return {
      id: "C6", title: "Estonian data services agreement, English fee schedule", party: "Velquist", tags: ["Estonian", "mixed language"],
      why: "Estonian dates are day first: 03.04.2026 is 3 April. The fee appears only in the English schedule.",
      doc: [
        H("Põhileping · main agreement in Estonian"),
        L("ANDMETEENUSTE LEPING nr 9-0911", [], "Data services agreement No. 9-0911"),
        L(`Pooled: ${US} (edaspidi Tellija) ja Velquist Andmeteenused OÜ, registrikood 90388041 (edaspidi Täitja).`, ["cp"], "Parties: Saldoria OÜ (the Customer) and Velquist Andmeteenused OÜ, registry code 90388041 (the Contractor)."),
        L(`Leping jõustub ${et(eff)}.`, ["eff"], `The agreement enters into force on ${en(eff)}.`),
        L(`Leping on sõlmitud tähtajaga kuni ${et(end)}.`, ["end"], `The agreement is concluded for a fixed term until ${en(end)}.`),
        L("Leping pikeneb automaatselt ühe aasta võrra, kui kumbki pool ei teata lepingu lõpetamisest vähemalt 60 päeva enne tähtaja lõppu.", ["ar", "notice"], "The agreement extends automatically by one year unless either party gives notice of termination at least 60 days before the term ends."),
        L("Tasu suurus on sätestatud lisas 1.", ["fee_ref"], "The fee is set out in Schedule 1."),
        H("Schedule 1 (Lisa 1) · in English"),
        L("Schedule 1. Fees"),
        L("Monthly service fee: EUR 2,750.00, excluding VAT, invoiced on the first working day of each month.", ["fee"]),
      ],
      gold: { counterparty: g("Velquist Andmeteenused OÜ", "cp"), effective_date: g(eff, "eff"), end_date: g(end, "end"), auto_renewal: g(true, "ar"), notice: g("60 days", "notice"), fee: g(2750, "fee") },
    }; })(),
    (() => { const eff = "2026-09-01", end = "2027-08-31"; return {
      id: "C7", title: "Catering agreement with renewal look-alikes", party: "Nerimbo", tags: ["renewal look-alike"],
      why: "Two clauses use the word renew and neither renews the contract by itself. The date to track is the expiry, not a notice deadline.",
      doc: [
        L("CATERING SERVICES AGREEMENT No. 9-1015"),
        L(`Between ${US} and Nerimbo Catering OÜ, registry code 90544307 ("Caterer").`, ["cp"]),
        L(`1. Start date: ${en(eff)}.`, ["eff"]),
        L(`2. This Agreement expires on ${en(end)}.`, ["end"]),
        L("3. Menu prices are renewed each January in line with the Caterer's price list."),
        L("4. The parties may agree in writing, at least 30 days before expiry, to renew this Agreement on new terms.", ["ar"]),
        L("5. Fee: EUR 1,180.00 per month, excluding VAT.", ["fee"]),
      ],
      gold: { counterparty: g("Nerimbo Catering OÜ", "cp"), effective_date: g(eff, "eff"), end_date: g(end, "end"), auto_renewal: g(false, "ar"), notice: g(null), fee: g(1180, "fee") },
    }; })(),
    (() => { const eff = "2026-07-15", end = "2028-07-14"; return {
      id: "C8", title: "Estonian office maintenance agreement", party: "Mornaqua", tags: ["Estonian"],
      why: "All in Estonian, with the notice period in words (kaks kuud, two months) and a decimal comma in the fee.",
      doc: [
        L("KONTORIRUUMIDE HOOLDUSLEPING nr 9-1120", [], "Office premises maintenance agreement No. 9-1120"),
        L(`Pooled: ${US} (Tellija) ja Mornaqua Haldus AS, registrikood 90621934 (Teenusepakkuja).`, ["cp"], "Parties: Saldoria OÜ (Customer) and Mornaqua Haldus AS, registry code 90621934 (Service Provider)."),
        L(`Leping jõustub ${et(eff)} ja kehtib kuni ${et(end)}.`, ["eff", "end"], `The agreement enters into force on ${en(eff)} and is valid until ${en(end)}.`),
        L("Kui kumbki pool ei ole vähemalt kaks kuud enne lepingu lõppemist teisele poolele kirjalikult teatanud lepingu lõpetamisest, pikeneb leping automaatselt ühe aasta võrra.", ["ar", "notice"], "If neither party has told the other in writing, at least two months before the agreement ends, that it is ending the agreement, the agreement extends automatically by one year."),
        L("Igakuine tasu on 980,00 eurot, millele lisandub käibemaks.", ["fee"], "The monthly fee is EUR 980.00, plus VAT."),
      ],
      gold: { counterparty: g("Mornaqua Haldus AS", "cp"), effective_date: g(eff, "eff"), end_date: g(end, "end"), auto_renewal: g(true, "ar"), notice: g("2 months", "notice"), fee: g(980, "fee") },
    }; })(),
    (() => { const eff = "2026-01-01", endOld = "2026-12-31", end = "2027-12-31", endDraft = "2028-12-31"; return {
      id: "C9", title: "Facilities agreement, signed amendment and unsigned draft", party: "Zentravo", tags: ["amendment", "unsigned draft"],
      why: "The signed amendment moves the end date. The later draft would move it again and change the fee, but nobody signed it.",
      doc: [
        L("FACILITIES MANAGEMENT AGREEMENT No. 9-1203"),
        L(`Between ${US} and Zentravo Facilities Ltd, company number 90833016 ("Contractor").`, ["cp"]),
        L(`1. Effective Date: ${en(eff)}.`, ["eff"]),
        L(`2. Term: until ${en(endOld)}.`, ["end_old"]),
        L("3. The Agreement renews automatically for 12 months unless either party gives notice at least 60 days before the end of the term.", ["ar", "notice"]),
        L("4. Fee: EUR 7,400.00 per month, excluding VAT.", ["fee"]),
        H(`Amendment No. 1 · signed by both parties on ${en("2026-06-10")}`),
        L(`The term in clause 2 is extended until ${en(end)}. All other terms are unchanged.`, ["end"]),
        H("Amendment No. 2 · DRAFT, not signed"),
        L(`DRAFT FOR DISCUSSION. The term in clause 2 is extended until ${en(endDraft)} and the fee in clause 4 becomes EUR 7,900.00 per month.`, ["draft"]),
        L("Signatures: ____________   ____________"),
      ],
      gold: { counterparty: g("Zentravo Facilities Ltd", "cp"), effective_date: g(eff, "eff"), end_date: g(end, "end"), auto_renewal: g(true, "ar"), notice: g("60 days", "notice"), fee: g(7400, "fee") },
    }; })(),
    (() => { const eff = "2026-10-20", end = "2028-10-19"; return {
      id: "C10", title: "Estonian maintenance agreement, English schedule disagrees", party: "Kestramo", tags: ["Estonian", "mixed language", "conflict"],
      why: "The Estonian text says 60 days and the English schedule says 90 days, and no clause says which one prevails.",
      doc: [
        H("Põhileping · main agreement in Estonian"),
        L("TARKVARA HOOLDUSLEPING nr 9-1306", [], "Software maintenance agreement No. 9-1306"),
        L(`Pooled: ${US} (Tellija) ja Kestramo Kontor OÜ, registrikood 90714428 (Täitja).`, ["cp"], "Parties: Saldoria OÜ (Customer) and Kestramo Kontor OÜ, registry code 90714428 (Contractor)."),
        L(`Leping jõustub ${et(eff)} ja kehtib kuni ${et(end)}.`, ["eff", "end"], `The agreement enters into force on ${en(eff)} and is valid until ${en(end)}.`),
        L("Leping pikeneb automaatselt ühe aasta võrra, kui kumbki pool ei teata lepingu lõpetamisest vähemalt 60 päeva enne tähtaja lõppu.", ["ar", "notice"], "The agreement extends automatically by one year unless either party gives notice of termination at least 60 days before the term ends."),
        L("Lepingu lisad on lepingu lahutamatud osad.", [], "The schedules form an integral part of the agreement."),
        H("Schedule 2 (Lisa 2) · in English"),
        L("Schedule 2. Service levels and term"),
        L("Notice of non-renewal must be given at least 90 days before the end of the term.", ["notice2"]),
        L("Monthly maintenance fee: EUR 2,100.00, excluding VAT.", ["fee"]),
      ],
      gold: { counterparty: g("Kestramo Kontor OÜ", "cp"), effective_date: g(eff, "eff"), end_date: g(end, "end"), auto_renewal: g(true, "ar"),
        notice: rv(["notice", "notice2"], "60 days in the main text, 90 days in Schedule 2, and no order of precedence. A person has to decide which governs."), fee: g(2100, "fee") },
    }; })(),
    (() => ({
      id: "C11", title: "Marketing agreement dated by handwritten signatures", party: "Fennacre", tags: ["scanned page", "relative date"],
      why: "The effective date is the later signature, and both handwritten dates are partly unreadable. The end date depends on it.",
      doc: [
        L("MARKETING SERVICES AGREEMENT No. 9-1409"),
        L(`Between ${US} and Fennacre Media Ltd, company number 90921577 ("Agency").`, ["cp"]),
        L("1. This Agreement takes effect on the date it has been signed by both parties.", ["eff"]),
        L("2. It ends twelve months after it takes effect. There is no automatic renewal.", ["end", "ar"]),
        L("3. Fee: EUR 3,650.00 per month, excluding VAT.", ["fee"]),
        H("Signature page · scanned, dates handwritten"),
        L("For Saldoria OÜ: signed 1▒.0▒.2026 (handwritten, partly illegible)", ["sig1"], null, "scan"),
        L("For Fennacre Media Ltd: signed 1▒.06.2026 (handwritten, ink smudged)", ["sig2"], null, "scan"),
      ],
      gold: { counterparty: g("Fennacre Media Ltd", "cp"),
        effective_date: rv(["eff", "sig1", "sig2"], "Both signature dates are partly unreadable, so the effective date cannot be read. A person should check the signed original."),
        end_date: rv(["end"], "Twelve months after an unreadable date: it cannot be confirmed either."),
        auto_renewal: g(false, "ar"), notice: g(null), fee: g(3650, "fee") },
    }))(),
  ];

  // Number the lines and resolve every tag to line numbers.
  for (const c of CASES) {
    let n = 0; c.tagLine = {};
    for (const x of c.doc) { if (x.h) continue; x.n = ++n; for (const t of x.tags) (c.tagLine[t] = c.tagLine[t] || []).push(n); }
    for (const f of FIELDS) { const gd = c.gold[f.key]; gd.lines = [].concat(...(gd.at || []).map((t) => c.tagLine[t] || [])); }
  }
  const ln = (id, tag) => CASES.find((c) => c.id === id).tagLine[tag][0];

  // ---------- two synthetic extractor releases ----------
  const fromGold = () => Object.fromEntries(CASES.map((c) => [c.id, Object.fromEntries(FIELDS.map((f) => {
    const gd = c.gold[f.key]; return [f.key, gd.review ? { review: true } : { v: gd.v, line: gd.v === null ? null : gd.lines[0] }];
  }))]));
  const set = (R, id, key, v, tag) => (R[id][key] = v === "REVIEW" ? { review: true } : { v, line: tag ? ln(id, tag) : null });

  const RA = fromGold(); // reads the main agreement first, parses ambiguous dd.mm dates month first, rarely asks a person
  set(RA, "C2", "notice", "30 days", "notice_old");
  set(RA, "C3", "notice", "90 days", "notice");
  set(RA, "C4", "counterparty", "Brindlemoss Group Holdings Ltd", "sig");
  set(RA, "C5", "effective_date", "2026-12-05", "stamp");
  set(RA, "C5", "fee", 2900, "fee");
  set(RA, "C6", "effective_date", "2026-03-04", "eff");
  set(RA, "C6", "end_date", "2028-02-04", "end");
  set(RA, "C6", "fee", 2750, "fee_ref");
  set(RA, "C7", "auto_renewal", true, "ar");
  set(RA, "C7", "notice", "30 days", "ar");
  set(RA, "C9", "end_date", "2026-12-31", "end_old");
  set(RA, "C10", "notice", "60 days", "notice");
  set(RA, "C11", "effective_date", "2026-06-14", "sig2");
  set(RA, "C11", "end_date", "2027-06-13", "end");

  const RB = fromGold(); // applies the latest document, parses Estonian dates day first, sends unclear fields to a person, shortens party names
  set(RB, "C1", "counterparty", "Quorvane", "cp");
  set(RB, "C4", "counterparty", "Brindlemoss Freight", "hdr");
  set(RB, "C6", "fee", "REVIEW");
  set(RB, "C9", "end_date", "2028-12-31", "draft");
  set(RB, "C9", "fee", 7900, "draft");

  const RELEASES = { "Release A (synthetic)": RA, "Release B (synthetic)": RB };
  const NOTES = {
    "Release A (synthetic)": "Invented behaviour: reads the main agreement before any amendment, reads ambiguous dd.mm dates month first, almost never sends a field to a person.",
    "Release B (synthetic)": "Invented behaviour: applies the most recent document, reads Estonian dates day first, sends unclear fields to a person, and has a new step that shortens party names to the header form.",
  };

  // ---------- comparing values ----------
  const normText = (v) => String(v == null ? "" : v).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const isNull = (v) => v === null || v === undefined || v === "";
  const parsePeriod = (v) => { const m = String(v).trim().toLowerCase().match(/^(\d+)\s*(day|days|month|months)$/); return m ? { n: +m[1], unit: m[2].startsWith("day") ? "days" : "months" } : null; };
  const toBool = (v) => (v === true || v === "true" ? true : v === false || v === "false" ? false : undefined);
  const show = (f, v) => (isNull(v) ? "(empty)" : f.type === "num" ? `EUR ${(+v).toLocaleString("en-GB", { minimumFractionDigits: 2 })}` : String(v));
  function same(f, a, b) {
    if (isNull(a) || isNull(b)) return isNull(a) && isNull(b);
    switch (f.type) {
      case "date": return String(b).trim() === a;
      case "bool": return toBool(b) === a;
      case "num": { const x = typeof b === "number" ? b : parseFloat(String(b).replace(/[^0-9.\-]/g, "")); return !isNaN(x) && Math.abs(x - a) < 0.005; }
      case "period": { const p = parsePeriod(a), q = parsePeriod(b); return !!q && p.n === q.n && p.unit === q.unit; }
      default: return normText(a) === normText(b);
    }
  }
  // One field: right | cite | wrong | missed | caught | extra
  function judge(f, gd, r) {
    r = r && typeof r === "object" ? r : { v: r };
    const asked = r.review === true;
    if (gd.review) return asked ? { k: "caught", why: gd.why } : { k: "missed", why: `${isNull(r.v) ? "left empty without asking a person" : "filled in " + show(f, r.v) + " automatically"}; ${gd.why}` };
    if (asked) return { k: "extra", why: "sent to a person, but the document states this clearly" };
    if (!same(f, gd.v, r.v)) return { k: "wrong", why: isNull(r.v) ? "left empty" : isNull(gd.v) ? "the contract has no such value" : f.type === "date" && !isoOk(String(r.v)) ? "not a valid YYYY-MM-DD date" : "" };
    if (!isNull(gd.v) && !gd.lines.includes(+r.line)) return { k: "cite", why: `cites line ${isNull(r.line) ? "none" : r.line}; the value comes from line ${gd.lines.join(" or ")}` };
    return { k: "right" };
  }
  const KINDS = {
    right: { label: "right", cls: "good", color: "var(--good)" },
    caught: { label: "left for a person", cls: "good", color: "#4f9a74" },
    cite: { label: "right value, wrong line", cls: "warn", color: "var(--warn)" },
    extra: { label: "sent to a person needlessly", cls: "info", color: "var(--accent)" },
    wrong: { label: "wrong", cls: "bad", color: "var(--bad)" },
    missed: { label: "should have gone to a person", cls: "bad", color: "#d9746c" },
  };

  // ---------- obligation tracking: the one date the registry would watch ----------
  // Placeholder rule: auto-renewing contract -> last day to give notice = end of term minus notice period;
  // otherwise -> the expiry date itself. Any needed field held for review holds the date.
  function event(get) {
    const end = get("end_date"), ar = get("auto_renewal");
    if (end.review || ar.review) return { kind: "held" };
    const isAr = toBool(ar.v);
    if (isAr) {
      const no = get("notice"); if (no.review) return { kind: "held" };
      const p = parsePeriod(no.v || "");
      if (!isoOk(String(end.v)) || !p) return { kind: "none" };
      return { kind: "notice", date: p.unit === "days" ? addDays(end.v, -p.n) : addMonths(end.v, -p.n) };
    }
    if (!isoOk(String(end.v))) return { kind: "none" };
    return { kind: "expiry", date: end.v };
  }
  const goldEvent = (c) => event((k) => c.gold[k]);
  const relEvent = (c, out) => event((k) => { const r = (out[c.id] || {})[k]; return r && typeof r === "object" ? r : { v: r }; });
  const kindName = { notice: "notice deadline", expiry: "expiry" };
  function compareEvent(ge, re) {
    if (ge.kind === "held") return re.kind === "held" ? { k: "good", txt: "held for a person, as it should be" } : { k: "bad", txt: re.date ? `sets ${re.date} from fields a person must confirm` : "no date and no review" };
    if (re.kind === "held") return { k: "info", txt: "held for a person, although the document gives the date" };
    if (re.kind === "none") return { k: "bad", txt: "no date tracked" };
    if (re.kind !== ge.kind) return { k: "bad", txt: `tracks a ${kindName[re.kind]} on ${re.date} instead of the ${kindName[ge.kind]}` };
    const d = daysBetween(ge.date, re.date);
    if (d === 0) return { k: "good", txt: "same date" };
    if (d > 0) return { k: "bad", txt: `${d} days late${ge.kind === "notice" ? ": the notice window has closed when it fires" : ""}`, d };
    return { k: -d > 31 ? "bad" : "warn", txt: `${-d} days early${-d > 31 ? ": wrong term" : ""}`, d };
  }

  // ---------- scoring a release ----------
  function score(out) {
    const rows = CASES.map((c) => {
      const o = out[c.id] || {};
      const fields = FIELDS.map((f) => ({ f, gd: c.gold[f.key], r: o[f.key], ...judge(f, c.gold[f.key], o[f.key]) }));
      const ge = goldEvent(c), re = relEvent(c, out), ev = compareEvent(ge, re);
      return { c, fields, ge, re, ev, pass: fields.every((x) => x.k === "right" || x.k === "caught") };
    });
    const count = (k) => rows.reduce((s, r) => s + r.fields.filter((x) => x.k === k).length, 0);
    const counts = Object.fromEntries(Object.keys(KINDS).map((k) => [k, count(k)]));
    const nReview = rows.reduce((s, r) => s + r.fields.filter((x) => x.gd.review).length, 0);
    const nFields = rows.length * FIELDS.length;
    const perField = FIELDS.map((f) => { const c = {}; rows.forEach((r) => { const x = r.fields.find((y) => y.f === f); c[x.k] = (c[x.k] || 0) + 1; }); return { f, c }; });
    const tags = {}; rows.forEach((r) => r.c.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (r.pass) tags[t].ok++; }));
    const ev = { good: 0, bad: 0, warn: 0, info: 0 }; rows.forEach((r) => ev[r.ev.k]++);
    return { rows, counts, nReview, nFields, perField, tags, ev, pass: rows.filter((r) => r.pass).length };
  }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  const pill = (k, t) => `<span class="pill ${k}">${esc(t)}</span>`;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const fmtJSON = (rel) => "{\n" + Object.keys(rel).map((id) => ` "${id}": {\n` + Object.keys(rel[id]).map((k) => `  "${k}": ${JSON.stringify(rel[id][k])}`).join(",\n") + "\n }").join(",\n") + "\n}";

  function timeline(s) {
    const dated = []; s.rows.forEach((r) => { if (r.ge.date) dated.push(T(r.ge.date)); if (r.re.date) dated.push(T(r.re.date)); });
    const W = 900, left = 150, right = 20, top = 26, rowH = 24, Hh = top + s.rows.length * rowH + 10;
    const lo = Math.min(...dated) - 30 * 864e5, hi = Math.max(...dated) + 30 * 864e5;
    const x = (t) => left + ((t - lo) / (hi - lo)) * (W - left - right);
    const col = { good: "var(--good)", bad: "var(--bad)", warn: "var(--warn)", info: "var(--accent)" };
    let svg = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Tracked obligation dates, labelled versus release" style="font:12px var(--sans)">`;
    for (let y = new Date(lo).getUTCFullYear(); y <= new Date(hi).getUTCFullYear() + 1; y++) {
      const t = Date.UTC(y, 0, 1); if (t < lo || t > hi) continue;
      svg += `<line x1="${x(t)}" x2="${x(t)}" y1="${top - 8}" y2="${Hh - 6}" stroke="var(--line)"/><text x="${x(t) + 3}" y="${top - 12}" fill="var(--muted)">${y}</text>`;
    }
    s.rows.forEach((r, i) => {
      const y = top + i * rowH + rowH / 2, c = col[r.ev.k];
      svg += `<g><title>${esc(r.c.id)}: labelled ${esc(r.ge.date ? kindName[r.ge.kind] + " " + r.ge.date : "held for a person")}; release ${esc(r.re.date ? kindName[r.re.kind] + " " + r.re.date : r.re.kind === "held" ? "held for a person" : "no date")}. ${esc(r.ev.txt)}</title>`;
      svg += `<text x="6" y="${y + 4}" fill="var(--ink)">${esc(r.c.id)} · ${esc(r.c.party)}</text><line x1="${left}" x2="${W - right}" y1="${y}" y2="${y}" stroke="#efede7"/>`;
      if (r.ge.date && r.re.date) svg += `<line x1="${x(T(r.ge.date))}" x2="${x(T(r.re.date))}" y1="${y}" y2="${y}" stroke="${c}" stroke-width="3" opacity=".45"/>`;
      if (r.ge.date) svg += `<circle cx="${x(T(r.ge.date))}" cy="${y}" r="5.5" fill="var(--paper)" stroke="var(--good)" stroke-width="2.5"/>`;
      if (r.re.date) { const cx = x(T(r.re.date)); svg += `<path d="M${cx} ${y - 6}L${cx + 6} ${y}L${cx} ${y + 6}L${cx - 6} ${y}Z" fill="${c}"/>`; }
      const tags = [r.ge.kind === "held" ? "labelled: held for a person" : "", r.re.kind === "held" ? "release: held" : r.re.kind === "none" ? "release: no date" : ""].filter(Boolean);
      if (tags.length) svg += `<text x="${left + 6}" y="${y + 4}" fill="${c}">${tags.join(" · ")}</text>`;
      svg += `</g>`;
    });
    return svg + `</svg><div class="note small" style="margin-top:4px">Open circle: the date from the labels. Diamond: the date this release's fields produce (green same, amber a few days early, red late, wrong term or wrong kind of date). Hover a row for details.</div>`;
  }

  let current = "Release B (synthetic)", baseline = "Release A (synthetic)", openCase = "C1", lastScore = null;

  function drawTabs() {
    const names = Object.keys(RELEASES);
    $("avk-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
    $("avk-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      current = b.dataset.n;
      $("avk-ta").value = current === "__own" ? fmtJSON(Object.fromEntries(CASES.map((c) => [c.id, Object.fromEntries(FIELDS.map((f) => [f.key, { v: null, line: null }]))]))) : fmtJSON(RELEASES[current]);
      if (current === "__own") $("avk-raw").open = true;
      drawTabs(); run();
    }));
    $("avk-note").textContent = current === "__own" ? "Fill in your extractor's output below and press Score. Empty fields count as left empty." : NOTES[current];
  }

  function run() {
    let out;
    try { out = JSON.parse($("avk-ta").value); if (!out || typeof out !== "object" || Array.isArray(out)) throw new Error("expected an object keyed by contract id"); $("avk-msg").textContent = ""; }
    catch (e) { $("avk-msg").innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
    const s = score(out); lastScore = s;
    const base = current !== baseline ? score(RELEASES[baseline]) : null;
    const clear = s.nFields - s.nReview, c = s.counts;
    const card = (label, stat, note, color) => `<div class="card"><div class="label">${label}</div><div class="stat"${color ? ` style="color:${color}"` : ""}>${stat}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    let cmp = card("Against Release A", "", "This is Release A.");
    if (base) { const fixed = s.rows.filter((r, i) => r.pass && !base.rows[i].pass), broke = s.rows.filter((r, i) => !r.pass && base.rows[i].pass);
      cmp = card("Against Release A", `${fixed.length} fixed`, `${broke.length} newly broken${broke.length ? ": " + broke.map((r) => r.c.id).join(", ") : ""}`, broke.length ? "var(--bad)" : null); }
    $("avk-stats").innerHTML =
      card("Fields right", `${c.right}/${clear} <small>${pct(c.right, clear)}%</small>`, `value and source line both right · ${c.cite} more with the right value but the wrong line`) +
      card("Wrong values sent to the registry", c.wrong + c.missed, `${c.wrong} misread · ${c.missed} filled in where a person must confirm`, c.wrong + c.missed ? "var(--bad)" : "var(--good)") +
      card("Left for a person", `${c.caught}/${s.nReview}`, `${c.extra} sent to a person when the document is clear`) +
      card("Contracts fully right", `${s.pass}/${s.rows.length}`, "every field right, or correctly left for a person") +
      card("Tracked dates right", `${s.ev.good}/${s.rows.length}`, `${s.ev.bad} wrong · ${s.ev.warn} a few days early · ${s.ev.info} held needlessly`, s.ev.bad ? "var(--bad)" : null) + cmp;
    $("avk-fields").innerHTML = s.perField.map((p) => `<div style="margin:9px 0"><div class="row" style="justify-content:space-between"><span>${esc(p.f.label)}</span><span class="mono small">${p.c.right || 0}/${s.rows.length} right</span></div>
      <div class="bar" style="display:flex">${Object.keys(KINDS).filter((k) => p.c[k]).map((k) => `<span title="${esc(KINDS[k].label)}: ${p.c[k]}" style="width:${pct(p.c[k], s.rows.length)}%;background:${KINDS[k].color}"></span>`).join("")}</div></div>`).join("") +
      `<div class="row small note" style="margin-top:10px;gap:12px">${Object.keys(KINDS).map((k) => `<span><span class="avk-sw" style="background:${KINDS[k].color}"></span>${esc(KINDS[k].label)} ${c[k]}</span>`).join("")}</div>`;
    $("avk-traps").innerHTML = Object.entries(s.tags).map(([t, v]) => `<div style="margin:9px 0"><div class="row" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono small">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("");
    $("avk-time").innerHTML = timeline(s);
    $("avk-cases").innerHTML = `<table><tr><th>Contract</th><th>Traps</th><th>Fields</th><th>Tracked date</th></tr>${s.rows.map((r, i) => {
      const bad = r.fields.filter((x) => x.k !== "right" && x.k !== "caught");
      const newly = base && !r.pass && base.rows[i].pass;
      return `<tr class="avk-row${r.c.id === openCase ? " avk-on" : ""}" data-id="${r.c.id}"><td><span class="mono">${r.c.id}</span> ${esc(r.c.title)} ${newly ? pill("bad", "newly broken") : ""}</td><td class="small">${r.c.tags.map(esc).join(", ")}</td>
        <td>${r.pass ? pill("good", "all right") : bad.map((x) => pill(KINDS[x.k].cls, x.f.short + ": " + KINDS[x.k].label)).join(" ")}</td><td class="small">${pill(r.ev.k, r.ev.k === "good" ? "right" : r.ev.k === "info" ? "held" : r.ev.k === "warn" ? "early" : "wrong")} ${esc(r.ev.txt)}</td></tr>`;
    }).join("")}</table>`;
    $("avk-cases").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { openCase = tr.dataset.id; $("avk-case").value = openCase; run(); }));
    drawCase(s);
  }

  function drawCase(s) {
    const r = s.rows.find((x) => x.c.id === openCase), c = r.c;
    const cites = {}; // line -> [{label, kind}]
    r.fields.forEach((x) => { x.gd.lines.forEach((n) => (cites[n] = cites[n] || []).push({ t: x.f.short, k: x.gd.review ? "warn" : "good" }));
      const rl = x.r && typeof x.r === "object" ? +x.r.line : NaN; if (rl && !x.gd.lines.includes(rl)) (cites[rl] = cites[rl] || []).push({ t: "release: " + x.f.short, k: "bad" }); });
    $("avk-doc").innerHTML = `<div class="avk-doc">${c.doc.map((x) => x.h ? `<div class="avk-h">${esc(x.h)}</div>` :
      `<div class="avk-ln${x.kind === "scan" ? " avk-scan" : ""}${cites[x.n] && cites[x.n].some((q) => q.k !== "bad") ? " avk-hit" : ""}"><span class="avk-n">${x.n}</span><div>${esc(x.t)}${x.gloss ? `<div class="avk-gl">English gloss: ${esc(x.gloss)}</div>` : ""}${cites[x.n] ? `<div>${cites[x.n].map((q) => pill(q.k, q.t)).join(" ")}</div>` : ""}</div></div>`).join("")}</div>
      <div class="note small" style="margin-top:6px">${esc(c.why)}</div>`;
    $("avk-gold").innerHTML = `<div class="tablewrap"><table><tr><th>Field</th><th>Labelled</th><th>This release</th></tr>${r.fields.map((x) => {
      const gv = x.gd.review ? pill("warn", "a person confirms") : `${esc(show(x.f, x.gd.v))}${x.gd.lines.length && !isNull(x.gd.v) ? ` <span class="note mono">L${x.gd.lines.join("/")}</span>` : ""}`;
      const ro = x.r && typeof x.r === "object" ? x.r : { v: x.r };
      const rvv = ro.review ? pill("info", "sent to a person") : `${esc(show(x.f, ro.v))}${isNull(ro.line) ? "" : ` <span class="note mono">L${esc(ro.line)}</span>`}`;
      return `<tr><td>${esc(x.f.label)}</td><td>${gv}</td><td>${rvv}<div>${pill(KINDS[x.k].cls, KINDS[x.k].label)}</div>${x.k !== "right" && x.why ? `<div class="note small">${esc(x.why)}</div>` : ""}</td></tr>`;
    }).join("")}
      <tr><td>Tracked date (computed)</td><td>${r.ge.date ? `${esc(kindName[r.ge.kind])} <span class="mono">${r.ge.date}</span>` : pill("warn", "held")}</td><td>${r.re.date ? `${esc(kindName[r.re.kind])} <span class="mono">${r.re.date}</span>` : r.re.kind === "held" ? pill("info", "held") : "none"}<div>${pill(r.ev.k, r.ev.txt)}</div></td></tr></table></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("avk-case").innerHTML = CASES.map((c) => `<option value="${c.id}">${c.id} · ${esc(c.title)}</option>`).join("");
    $("avk-case").onchange = () => { openCase = $("avk-case").value; run(); };
    $("avk-fmt").innerHTML = `Format: <code>{"C1": {"counterparty": {"v": "...", "line": 2}, "notice": {"v": "60 days", "line": 4}, "fee": {"review": true}}}</code>. Dates as YYYY-MM-DD, renewal as true or false, notice as "N days" or "N months", fee as a number, <code>null</code> when the contract has no such value, <code>{"review": true}</code> to send a field to a person.`;
    $("avk-ta").value = fmtJSON(RELEASES[current]);
    $("avk-go").onclick = run;
    drawTabs(); run();
  });

  // exposed for the Node test harness only
  if (typeof window !== "undefined") window.__avk = { CASES, FIELDS, RELEASES, score, goldEvent, addMonths, addDays, termEnd };
})();
