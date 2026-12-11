/* Medical bill extraction test set (demo). Synthetic bills with the traps that cause misreads, the correct
   fields for each, and two synthetic extractor releases scored field by field. Every name and number is invented;
   identifiers start with 9 so they cannot be real NPIs. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const bill = (head, lines, foot) => `<div class="bill"><div class="bh">${head}</div><table>${lines.map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table><div class="bf">${foot}</div></div>`;
  const CASES = [
    { id: "B1", title: "Clinic visit, clean layout", tags: ["clean"],
      doc: bill("<b>Lakeview Orthopedics PC</b> · NPI 9134567890<br>Patient: J. Doe · Acct 44120", [["DOS", "CPT", "Dx", "Charge"], ["03/04/2026", "99204", "S13.4XXA", "$310.00"], ["03/04/2026", "72040", "S13.4XXA", "$145.00"]], "Total charges $455.00 · Insurance paid $0.00 · Balance $455.00"),
      expected: { provider: "Lakeview Orthopedics PC", dos_from: "2026-03-04", dos_to: "2026-03-04", cpt: ["99204", "72040"], icd10: ["S13.4XXA"], total: 455.0 } },
    { id: "B2", title: "Itemized bill with a subtotal on page 1", tags: ["subtotal trap", "multi-page"],
      doc: bill("<b>Riverside Imaging LLC</b> · page 1 of 2", [["DOS", "CPT", "Dx", "Charge"], ["03/11/2026", "72148", "M54.16", "$1,180.00"], ["", "", "Subtotal page 1", "$1,180.00"], ["— page 2 —", "", "", ""], ["03/11/2026", "77003", "M54.16", "$260.00"]], "Total charges $1,440.00"),
      expected: { provider: "Riverside Imaging LLC", dos_from: "2026-03-11", dos_to: "2026-03-11", cpt: ["72148", "77003"], icd10: ["M54.16"], total: 1440.0 },
      why: "A page subtotal looks exactly like a total." },
    { id: "B3", title: "Physical therapy over several weeks", tags: ["date range"],
      doc: bill("<b>Northgate Physical Therapy</b><br>Rendering: A. Patel, DPT", [["DOS", "CPT", "Units", "Charge"], ["04/02/2026", "97110", "3", "$195.00"], ["04/09/2026", "97110", "3", "$195.00"], ["04/16/2026", "97140", "2", "$140.00"], ["04/23/2026", "97110", "3", "$195.00"]], "Dx S13.4XXA · Total $725.00"),
      expected: { provider: "Northgate Physical Therapy", dos_from: "2026-04-02", dos_to: "2026-04-23", cpt: ["97110", "97140"], icd10: ["S13.4XXA"], total: 725.0 } },
    { id: "B4", title: "Billing company on the letterhead", tags: ["provider trap"],
      doc: bill("<b>MedRev Billing Services</b> on behalf of<br><b>Harbor Pain Management</b> · NPI 9876501234", [["DOS", "CPT", "Dx", "Charge"], ["05/06/2026", "64483", "M54.17", "$2,350.00"], ["05/06/2026", "J1100", "M54.17", "$38.00"]], "Total $2,388.00 · Remit to MedRev Billing Services"),
      expected: { provider: "Harbor Pain Management", dos_from: "2026-05-06", dos_to: "2026-05-06", cpt: ["64483", "J1100"], icd10: ["M54.17"], total: 2388.0 },
      why: "The treating provider is not the company that prints the bill." },
    { id: "B5", title: "Modifier on the visit code", tags: ["modifier"],
      doc: bill("<b>Eastside Urgent Care</b>", [["DOS", "CPT", "Dx", "Charge"], ["06/14/2026", "99214-25", "S06.0X0A", "$265.00"], ["06/14/2026", "70450", "S06.0X0A", "$820.00"]], "Total charges $1,085.00"),
      expected: { provider: "Eastside Urgent Care", dos_from: "2026-06-14", dos_to: "2026-06-14", cpt: ["99214-25", "70450"], icd10: ["S06.0X0A"], total: 1085.0 },
      why: "Dropping -25 changes how the visit is read." },
    { id: "B6", title: "Adjustments shown in parentheses", tags: ["adjustments"],
      doc: bill("<b>St. Clare Hospital</b> · UB-04 summary", [["Rev", "Description", "Charge"], ["0450", "Emergency room", "$3,900.00"], ["0320", "Radiology", "$1,250.00"], ["", "Contractual adjustment", "($1,700.00)"]], "Total charges $5,150.00 · Adjustments ($1,700.00) · Balance $3,450.00 · DOS 07/01/2026 · Dx S82.101A"),
      expected: { provider: "St. Clare Hospital", dos_from: "2026-07-01", dos_to: "2026-07-01", cpt: [], icd10: ["S82.101A"], total: 5150.0 },
      why: "Total charges for the case are before adjustments; the balance is a different number." },
    { id: "B7", title: "Day-first date on an international clinic bill", tags: ["date format"],
      doc: bill("<b>Clínica Santa Rosa</b> · Factura", [["Fecha", "Código", "Dx", "Importe"], ["08/09/2026", "99203", "S43.004A", "USD 240.00"]], "Total USD 240.00 · fechas en formato día/mes/año"),
      expected: { provider: "Clínica Santa Rosa", dos_from: "2026-09-08", dos_to: "2026-09-08", cpt: ["99203"], icd10: ["S43.004A"], total: 240.0 },
      why: "08/09 is 8 September here, and the bill says so." },
    { id: "B8", title: "Same line printed twice", tags: ["duplicate line"],
      doc: bill("<b>Lakeview Orthopedics PC</b>", [["DOS", "CPT", "Dx", "Charge"], ["09/22/2026", "20610", "M25.561", "$410.00"], ["09/22/2026", "20610", "M25.561", "$410.00 (reprint, see note)"]], "Note: line 2 is a duplicate print, not a second service. Total charges $410.00"),
      expected: { provider: "Lakeview Orthopedics PC", dos_from: "2026-09-22", dos_to: "2026-09-22", cpt: ["20610"], icd10: ["M25.561"], total: 410.0 } },
  ];
  const FIELDS = [
    { key: "provider", label: "Treating provider", type: "text" },
    { key: "dos_from", label: "First date of service", type: "date", critical: true },
    { key: "dos_to", label: "Last date of service", type: "date" },
    { key: "cpt", label: "CPT / HCPCS codes", type: "set" },
    { key: "icd10", label: "ICD-10 codes", type: "set" },
    { key: "total", label: "Total charges", type: "num", tol: 0.01, critical: true },
  ];
  const ok = (id) => CASES.find((c) => c.id === id).expected;
  const R1 = Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  Object.assign(R1.B2, { total: 1180.0 }); Object.assign(R1.B3, { dos_to: "2026-04-02" }); Object.assign(R1.B4, { provider: "MedRev Billing Services" });
  Object.assign(R1.B5, { cpt: ["99214", "70450"] }); Object.assign(R1.B6, { total: 3450.0 }); Object.assign(R1.B7, { dos_from: "2026-08-09", dos_to: "2026-08-09" }); Object.assign(R1.B8, { total: 820.0 });
  const R2 = Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  Object.assign(R2.B7, { dos_from: "2026-08-09", dos_to: "2026-08-09" }); Object.assign(R2.B1, { total: 0.0 });
  window.addEventListener("DOMContentLoaded", () => ReleaseScorer.mount({
    mount: "wy-scorer", slug: "wayco-bills", cases: CASES, fields: FIELDS,
    releases: { "Extractor v1 (synthetic)": R1, "Extractor v2 (synthetic)": R2 },
    renderInput: (c) => `<b>${esc(c.title)}</b>${c.doc}`,
    criticalLabel: "Wrong date or total", criticalNote: "Dates of service and total charges feed the case value and the treatment timeline.",
  }));
  void ok;
})();
