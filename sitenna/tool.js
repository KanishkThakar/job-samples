/* Lease extraction test set (demo). Eight synthetic site leases and pole attachment agreements, digital and scanned,
   with the traps that cause misreads (signature date vs commencement date, an amendment, annual vs monthly rent,
   an assignment, OCR errors). Gold fields are computed from each lease's terms as of 1 Dec 2026, and two synthetic
   extractor releases are scored per field. Every party, site and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const AS_OF = "2026-12-01";
  const D = (s) => new Date(s + "T00:00:00Z"), iso = (d) => d.toISOString().slice(0, 10);
  const addYears = (s, y) => { const d = D(s); d.setUTCFullYear(d.getUTCFullYear() + y); return iso(d); };
  const addDays = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const anniversaries = (start, asOf) => { let n = 0; while (addYears(start, n + 1) <= asOf) n++; return n; };
  const money = (x) => "$" + x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const long = (s) => D(s).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
  // Terms of each lease. base = annual rent at the start; escEvery = years between increases; renewals: number or Infinity (year to year).
  const LEASES = [
    { id: "L1", title: "Ground lease, digital", tags: ["ground lease", "digital"], lessor: "Hollis Creek Farms LLC", lessee: "Northline Towers Inc.", signed: "2019-03-04", commence: "2019-04-01", base: 1500 * 12, escPct: 3, escEvery: 1, term: 5, renewals: 4, renewYears: 5, notice: 180,
      doc: (L) => `GROUND LEASE AGREEMENT · Site 9-40112<br>Made on ${long(L.signed)} between ${L.lessor} ("Landlord") and ${L.lessee} ("Tenant").<br>3. Term. The initial term is five (5) years beginning on ${long(L.commence)} (the "Commencement Date"). The lease renews automatically for four (4) further terms of five (5) years unless Tenant gives notice of non-renewal at least 180 days before the end of the then-current term.<br>4. Rent. ${money(1500)} per month, increasing by three percent (3%) on each anniversary of the Commencement Date.` },
    { id: "L2", title: "Rooftop licence, scanned, commencement tied to a permit", tags: ["rooftop", "scanned", "date trap"], lessor: "Brightwater Lofts Condominium Association", lessee: "Pellucid Wireless LLC", signed: "2021-06-10", commence: "2021-09-01", base: 2400 * 12, escPct: 15, escEvery: 5, term: 10, renewals: 2, renewYears: 5, notice: 90, scanned: true,
      doc: (L) => `ROOFTOP LICENSE AGREEMENT dated June 10, 2021<br>Owner: Brightwater Lofts Condorninium Association · Tenant: Pellucid Wireless LLC<br>2. The Commencement Date is the first day of the month after Tenant obtains its building permit. Initial term ten (10) years, then two (2) renewal terms of five (5) years. Notice of non-renewal: 90 days.<br>3. Rent $2,400.00 per rnonth, increasing fifteen percent (15%) at the start of each five-year period.<br>[stamp] CITY OF EASTMERE · BUILDING PERMIT 9-2117 ISSUED AUG 17 2021`,
      why: "The signature date is not the Commencement Date; the permit stamp sets it." },
    { id: "L3", title: "Pole attachment agreement, digital", tags: ["pole attachment", "digital"], lessor: "Riverbend Electric Cooperative", lessee: "Fibrewave Networks LLC", signed: "2021-11-15", commence: "2022-01-01", base: 18.5 * 214, escPct: 2, escEvery: 1, term: 5, renewals: Infinity, renewYears: 1, notice: 60,
      doc: () => `POLE ATTACHMENT AGREEMENT · effective January 1, 2022<br>Licensor: Riverbend Electric Cooperative · Licensee: Fibrewave Networks LLC<br>5. Fees. Annual attachment fee of $18.50 per pole for each pole listed in Exhibit A (214 poles). Fees increase by two percent (2%) each January 1, starting January 1, 2023.<br>9. Term. Five (5) years from the effective date, then year to year unless either party gives sixty (60) days written notice.`,
      why: "The fee is per pole per year; the rent is the fee times the pole count, escalated." },
    { id: "L4", title: "Ground lease with a later amendment", tags: ["ground lease", "digital", "amendment"], lessor: "Calder Ridge Holdings LLC", lessee: "Northline Towers Inc.", signed: "2016-05-20", commence: "2016-07-01", base: 1200 * 12, escPct: 2, escEvery: 1, term: 5, renewals: 4, renewYears: 5, notice: 120,
      amend: { from: "2023-07-01", base: 1650 * 12, escPct: 3, addRenewals: 2 },
      doc: () => `GROUND LEASE dated May 20, 2016 · Calder Ridge Holdings LLC (Landlord) and Northline Towers Inc. (Tenant)<br>Commencement Date July 1, 2016. Rent $1,200.00 per month, increasing 2% each anniversary. Initial term five (5) years with four (4) renewal terms of five (5) years. Notice of non-renewal 120 days.<br>[page 14]<br>FIRST AMENDMENT effective July 1, 2023: From July 1, 2023 rent is $1,650.00 per month, increasing 3% on each July 1 after that. Two (2) additional renewal terms of five (5) years are added. All other terms unchanged.`,
      why: "The amendment replaces the rent and adds renewals; the first pages are out of date." },
    { id: "L5", title: "Rooftop lease, scanned, OCR noise in the rent", tags: ["rooftop", "scanned", "ocr"], lessor: "Sunvale Medical Plaza LP", lessee: "Pellucid Wireless LLC", signed: "2019-12-02", commence: "2020-02-01", base: 3150 * 12, escPct: 2.5, escEvery: 1, term: 5, renewals: 3, renewYears: 5, notice: 180, scanned: true,
      doc: () => `R00FTOP LEASE · Sunva1e Medical Plaza LP (Landlord) · Pellucid Wireless LLC (Tenant)<br>Comrnencement Date: February 1, 2020. Initial term five (5) years; three (3) renewal terms of five (5) years each, automatic unless Tenant gives 180 days notice.<br>Rent: $3,l50.00 per month, increasing two and one-half percent (2.5%) annually on the anniversary of the Commencement Date.`,
      why: "The scan turned 1 into l; the figure in the text is still $3,150." },
    { id: "L6", title: "Tower site lease with rent stated per year", tags: ["ground lease", "digital", "annual rent"], lessor: "Ostrander Ranch LLC", lessee: "Kestrel Infrastructure Partners LP", signed: "2018-09-01", commence: "2018-10-15", base: 21000, escPct: 3, escEvery: 1, term: 5, renewals: 5, renewYears: 5, notice: 90,
      doc: () => `TOWER SITE LEASE · Ostrander Ranch LLC (Lessor) and Kestrel Infrastructure Partners LP (Lessee)<br>Commencement Date October 15, 2018. Annual Rent: $21,000.00, payable in equal monthly installments of $1,750.00, increasing 3% on each anniversary. Initial term five (5) years; five (5) renewal terms of five (5) years; 90 days notice of non-renewal.`,
      why: "Annual rent and the monthly installment are both on the page." },
    { id: "L7", title: "Pole attachment agreement, scanned", tags: ["pole attachment", "scanned", "ocr"], lessor: "Tamsin Valley Power District", lessee: "Corvid Broadband Inc.", signed: "2017-04-10", commence: "2017-05-01", base: 22 * 1038, escPct: 0, escEvery: 1, term: 10, renewals: Infinity, renewYears: 1, notice: 90, scanned: true,
      doc: () => `P0LE ATTACHMENT AGREEMENT · Effective May l, 2017<br>Licensor: Tamsin Valley Power District · Licensee: Corvid Broadband Inc.<br>Rate: $22.00 per pole per year, fixed for the term. Poles per Exhibit B: 1,O38.<br>Term ten (10) years, then year to year unless either party gives ninety (90) days notice.` },
    { id: "L8", title: "Ground lease with an assignment", tags: ["ground lease", "digital", "assignment"], lessor: "Marlow Family Trust", lessee: "Northline Towers Inc.", signed: "2015-07-21", commence: "2015-09-01", base: 950 * 12, escPct: 10, escEvery: 5, term: 5, renewals: 5, renewYears: 5, notice: 60,
      doc: () => `GROUND LEASE · Marlow Family Trust (Landlord) and Cellvane Wireless LLC (Tenant)<br>Commencement Date September 1, 2015. Rent $950.00 per month, increasing ten percent (10%) every five (5) years. Initial term five (5) years; five (5) renewal terms of five (5) years; 60 days notice of non-renewal.<br>[attached]<br>ASSIGNMENT AND ASSUMPTION dated March 1, 2022: Cellvane Wireless LLC assigns all of its interest in the Lease to Northline Towers Inc., which assumes it.`,
      why: "After the assignment the tenant is the assignee." },
  ];
  // Gold fields as of AS_OF, computed from the terms.
  function fields(L) {
    let base = L.base, pct = L.escPct, from = L.commence, renewals = L.renewals;
    if (L.amend && AS_OF >= L.amend.from) { base = L.amend.base; pct = L.amend.escPct; from = L.amend.from; renewals += L.amend.addRenewals; }
    const rent = +(base * Math.pow(1 + pct / 100, Math.floor(anniversaries(from, AS_OF) / L.escEvery))).toFixed(2);
    let end = addDays(addYears(L.commence, L.term), -1), used = 0;
    while (end < AS_OF && used < renewals) { end = addDays(addYears(addDays(end, 1), L.renewYears), -1); used++; }
    return { lessor: L.lessor, lessee: L.lessee, rent, commencement: L.commence, term_end: end, notice_by: addDays(end, -L.notice), renewals_left: renewals === Infinity ? "year to year" : String(renewals - used) };
  }
  const CASES = LEASES.map((L) => ({ id: L.id, title: L.title, tags: L.tags, why: L.why, L, expected: fields(L) }));
  const FIELDS = [
    { key: "lessor", label: "Owner (landlord or licensor)", type: "text" },
    { key: "lessee", label: "Tenant (lessee or licensee)", type: "text" },
    { key: "rent", label: "Annual rent at 1 Dec 2026", type: "num", tol: 1, critical: true },
    { key: "commencement", label: "Commencement date", type: "date" },
    { key: "term_end", label: "End of current term", type: "date", critical: true },
    { key: "notice_by", label: "Non-renewal notice deadline", type: "date", critical: true },
    { key: "renewals_left", label: "Renewal terms left", type: "text" },
  ];
  // Synthetic releases: each mistake is the gold computation run on a misread term, so the knock-on errors are real.
  const read = (id, change) => { const L = LEASES.find((x) => x.id === id); return fields({ ...L, ...change }); };
  const gold = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const R1 = gold();
  R1.L2 = read("L2", { commence: "2021-06-10" });                      // signature date taken as commencement
  R1.L3 = read("L3", { escPct: 0 });                                    // escalation clause missed
  R1.L4 = read("L4", { amend: null });                                  // amendment page ignored
  R1.L6 = read("L6", { base: 21000 * 12 });                             // annual figure read as monthly
  R1.L8 = read("L8", { lessee: "Cellvane Wireless LLC" });              // original tenant, not the assignee
  const R2 = gold();
  R2.L8 = read("L8", { lessee: "Cellvane Wireless LLC" });
  R2.L5 = read("L5", { base: 3750 * 12 });                              // new OCR step reads "l" as 7
  window.addEventListener("DOMContentLoaded", () => {
    const g = CASES.map((c) => c.expected);
    document.getElementById("st-sum").innerHTML = `<div class="tablewrap"><table><tr><th>Lease</th><th>Annual rent now</th><th>Current term ends</th><th>Notice by</th><th>Status on 1 Dec 2026</th></tr>${CASES.map((c, i) => `<tr><td><b>${c.id}</b> <span class="small note">${esc(c.title)}</span></td><td class="mono">${money(g[i].rent)}</td><td class="mono">${g[i].term_end}</td><td class="mono">${g[i].notice_by}</td><td>${g[i].notice_by < AS_OF ? '<span class="pill warn">notice date passed, renews</span>' : D(g[i].notice_by) - D(AS_OF) < 183 * 864e5 ? '<span class="pill bad">notice due within 6 months</span>' : '<span class="pill good">open</span>'}</td></tr>`).join("")}</table></div>`;
    ReleaseScorer.mount({
      mount: "st-scorer", slug: "sitenna-leases", cases: CASES, fields: FIELDS,
      releases: { "Extractor v1 (synthetic)": R1, "Extractor v2 (synthetic)": R2 },
      renderInput: (c) => `<b>${esc(c.title)}</b><div class="st-doc${c.L.scanned ? " scan" : ""}">${c.L.doc(c.L)}</div>`,
      criticalLabel: "Wrong rent or renewal date", criticalNote: "Rent, term end and the notice deadline are the fields that cost money if they are wrong.",
    });
  });
})();
