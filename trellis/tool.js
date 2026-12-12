/* Medication access packet test set (demo). Eight synthetic referral packets (fax cover, referral, chart notes, some
   scanned or handwritten), three synthetic payer forms with different required fields, the correct value for each
   field, and the missing items computed from the payer rules. Two synthetic extraction releases are scored per field.
   Patients, prescribers, drugs, payers and IDs are invented; NPIs start with 9. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LAB_DAYS = 90, LB_TO_KG = 0.45359237;
  // Synthetic payer forms: which items each one needs.
  const PAYERS = {
    "Payer A": { lab: "HbA1c", needs: ["icd10", "dose", "npi", "member_id", "lab"] },
    "Payer B": { lab: "LDL-C", priorMin: 2, needs: ["icd10", "dose", "npi", "member_id", "lab", "prior"] },
    "Payer C": { priorMin: 1, needs: ["icd10", "dose", "npi", "member_id", "prior", "weight"] },
  };
  const MISSING_LABEL = { icd10: "diagnosis code", dose: "dose", npi: "prescriber NPI", member_id: "member ID", lab: "lab within 90 days", prior: "prior therapies", weight: "weight" };
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

  // page(kind, heading, lines): kind is typed, scan or hand.
  const pg = (kind, head, lines) => ({ kind, head, lines });
  const CASES = [
    { id: "T1", title: "Clean typed referral", tags: ["clean"], payer: "Payer A", request: "2026-11-24",
      facts: { patient: "Jordan Sample", dob: "1968-04-12", member_id: "W900112233", icd10: ["E11.65"], drug: "Glovira", dose: "1 mg weekly", npi: "9012345678", labs: [{ name: "HbA1c", value: 8.9, date: "2026-10-20", unit: "%" }] },
      pages: [pg("typed", "FAX · Example Endocrine Clinic → Specialty Pharmacy · 11/24/2026 · 2 pages", ["Re: Jordan Sample · DOB 04/12/1968 · Payer A member W900112233", "Prescriber: Dr. R. Example · NPI 9012345678"]),
        pg("typed", "Referral and chart note", ["Dx: Type 2 diabetes with hyperglycemia (E11.65)", "Rx: Glovira 1 mg weekly (synthetic drug)", "HbA1c 8.9% on 10/20/2026"])] },
    { id: "T2", title: "Newest lab is in the handwritten note", tags: ["handwriting", "lab date"], payer: "Payer A", request: "2026-11-16",
      facts: { patient: "Avery Placeholder", dob: "1975-09-03", member_id: "W900445566", icd10: ["E11.9"], drug: "Glovira", dose: "0.5 mg weekly", npi: "9023456781", labs: [{ name: "HbA1c", value: 7.1, date: "2026-06-15", unit: "%" }, { name: "HbA1c", value: 8.4, date: "2026-11-02", unit: "%" }] },
      pages: [pg("typed", "FAX · Example Family Practice · 11/16/2026", ["Patient Avery Placeholder · DOB 09/03/1975 · member W900445566", "NPI 9023456781 · Dx E11.9 · Rx Glovira 0.5 mg weekly", "Labs on file: HbA1c 7.1% (06/15/2026)"]),
        pg("hand", "Progress note 11/2/26", ["A1c today 8.4% ↑ despite metformin", "start Glovira 0.5mg qwk"])], why: "The typed page carries an older HbA1c; the form needs the most recent one." },
    { id: "T3", title: "Two prior therapies, one declined", tags: ["step therapy"], payer: "Payer B", request: "2026-11-20",
      facts: { patient: "Morgan Testcase", dob: "1959-01-27", member_id: "K900334455", icd10: ["E78.01"], drug: "Lipexa", dose: "140 mg every 2 weeks", npi: "9034567812", labs: [{ name: "LDL-C", value: 182, date: "2026-10-01", unit: "mg/dL" }], prior: ["Lomastin", "Prevalor"] },
      pages: [pg("typed", "REFERRAL · Example Heart Group · 11/20/2026", ["Morgan Testcase · DOB 01/27/1959 · Payer B ID K900334455", "Familial hypercholesterolemia, E78.01", "Rx: Lipexa 140 mg every 2 weeks · NPI 9034567812"]),
        pg("scan", "Chart note 10/01/2026", ["LDL-C 182 mg/dL (10/01/2026)", "Tried: Lomastin 40 mg x 6 mo, stopped (myalgia). Prevalor 10 mg x 4 mo, LDL above goal.", "Ezetra discussed, patient declined, not started."])], why: "A therapy that was discussed and never started does not count as tried." },
    { id: "T4", title: "Old lab and only one therapy tried", tags: ["step therapy", "lab date"], payer: "Payer B", request: "2026-11-18",
      facts: { patient: "Riley Fictional", dob: "1964-06-30", member_id: "K900667788", icd10: ["E78.01"], drug: "Lipexa", dose: "140 mg every 2 weeks", npi: "9045678123", labs: [{ name: "LDL-C", value: 205, date: "2026-07-10", unit: "mg/dL" }], prior: ["Lomastin"] },
      pages: [pg("typed", "REFERRAL · Example Heart Group · 11/18/2026", ["Riley Fictional · DOB 06/30/1964 · ID K900667788", "Dx E78.01 · Rx Lipexa 140 mg every 2 weeks · NPI 9045678123"]),
        pg("scan", "Chart note 07/10/2026", ["LDL-C 205 mg/dL", "On Lomastin 80 mg since 2025, LDL not at goal.", "Plan: discussed Prevalor, not started yet."])], why: "The only LDL-C is 131 days before the request, and only one therapy was actually tried. Both must be flagged." },
    { id: "T5", title: "Diagnosis in words, no code", tags: ["missing item"], payer: "Payer A", request: "2026-11-25",
      facts: { patient: "Casey Demo", dob: "1981-12-08", member_id: "W900889900", icd10: [], drug: "Glovira", dose: "1 mg weekly", npi: "9056781234", labs: [{ name: "HbA1c", value: 9.6, date: "2026-11-10", unit: "%" }] },
      pages: [pg("typed", "FAX · Example Walk-in Clinic · 11/25/2026", ["Casey Demo · DOB 12/08/1981 · W900889900 · NPI 9056781234", "Assessment: type 2 diabetes, poorly controlled. HbA1c 9.6% (11/10/2026)", "Rx Glovira 1 mg weekly"])], why: "The packet gives no code. The right output flags it for the clinic; it does not pick a code." },
    { id: "T6", title: "Group number next to member ID", tags: ["ID trap", "handwriting"], payer: "Payer C", request: "2026-11-21",
      facts: { patient: "Taylor Specimen", dob: "1990-02-14", member_id: "X900775310", icd10: ["L40.0"], drug: "Dermavex", dose: "150 mg every 4 weeks", npi: "9067812345", prior: ["Phototherapy"], weight_kg: 84.5 },
      pages: [pg("scan", "Insurance card copy", ["Payer C · Group 9-55120", "Member ID X900775310 · Taylor Specimen"]),
        pg("typed", "REFERRAL · Example Dermatology · 11/21/2026", ["Taylor Specimen · DOB 02/14/1990", "Psoriasis vulgaris (L40.0) · Rx Dermavex 150 mg every 4 weeks · NPI 9067812345", "Prior: phototherapy 12 weeks, inadequate response"]),
        pg("hand", "Vitals", ["Wt 84.5 kg   BP 128/80"])], why: "The group number is printed first and looks like an ID." },
    { id: "T7", title: "Another patient's page in the fax", tags: ["wrong patient page", "lab date"], payer: "Payer A", request: "2026-11-26",
      facts: { patient: "Jamie Example", dob: "1972-07-19", member_id: "W900223344", icd10: ["E11.65"], drug: "Glovira", dose: "1 mg weekly", npi: "9078123456", labs: [{ name: "HbA1c", value: 7.8, date: "2026-09-30", unit: "%" }] },
      pages: [pg("typed", "FAX · Example Endocrine Clinic · 11/26/2026 · 3 pages", ["Jamie Example · DOB 07/19/1972 · W900223344 · NPI 9078123456", "Dx E11.65 · Rx Glovira 1 mg weekly"]),
        pg("typed", "Lab report · Jamie Example", ["HbA1c 7.8% · collected 09/30/2026"]),
        pg("scan", "Lab report · Jamie Exampel · DOB 03/02/1966", ["HbA1c 10.2% · collected 11/20/2026"])], why: "Page 3 is a different patient with a similar name and a newer lab." },
    { id: "T8", title: "Weight in pounds, no prescriber NPI", tags: ["unit conversion", "missing item"], payer: "Payer C", request: "2026-11-19",
      facts: { patient: "Quinn Sampleton", dob: "1985-10-05", member_id: "X900558822", icd10: ["L40.0"], drug: "Dermavex", dose: "150 mg every 4 weeks", npi: "", prior: ["Phototherapy", "Topical corticosteroid"], weight_kg: Math.round(176 * LB_TO_KG * 10) / 10 },
      pages: [pg("typed", "FAX · Example Skin Center · 11/19/2026 · call 555-0147", ["Quinn Sampleton · DOB 10/05/1985 · Payer C X900558822", "L40.0 · Dermavex 150 mg every 4 weeks", "Tried phototherapy and topical corticosteroid, inadequate response"]),
        pg("hand", "Intake", ["Wt 176 lb"])], why: "The form wants kilograms (176 lb is 79.8 kg), and the fax only gives a clinic phone, not an NPI." },
  ];

  // Gold: each payer's required fields from the facts, plus the missing items its rules imply.
  function gold(c) {
    const P = PAYERS[c.payer], f = c.facts, e = { patient: f.patient, dob: f.dob, member_id: f.member_id, icd10: f.icd10, drug: f.drug, dose: f.dose, npi: f.npi }, miss = [];
    if (P.lab) { const ls = (f.labs || []).filter((l) => l.name === P.lab).sort((a, b) => b.date.localeCompare(a.date)); const l = ls[0];
      e.lab_value = l ? l.value : null; e.lab_date = l ? l.date : ""; if (!l || days(l.date, c.request) > LAB_DAYS) miss.push(MISSING_LABEL.lab); }
    if (P.priorMin) { e.prior_therapies = f.prior || []; if (e.prior_therapies.length < P.priorMin) miss.push(MISSING_LABEL.prior); }
    if (P.needs.includes("weight")) { e.weight_kg = f.weight_kg ?? null; if (f.weight_kg == null) miss.push(MISSING_LABEL.weight); }
    for (const k of ["icd10", "dose", "npi", "member_id"]) { const v = f[k]; if (v == null || v === "" || (Array.isArray(v) && !v.length)) miss.push(MISSING_LABEL[k]); }
    e.missing = miss.sort(); return e;
  }
  CASES.forEach((c) => (c.expected = gold(c)));

  const FIELDS = [
    { key: "patient", label: "Patient name", type: "text" }, { key: "dob", label: "Date of birth", type: "date", critical: true },
    { key: "member_id", label: "Member ID", type: "text", critical: true }, { key: "icd10", label: "ICD-10 codes", type: "set" },
    { key: "drug", label: "Drug", type: "text" }, { key: "dose", label: "Dose", type: "text" }, { key: "npi", label: "Prescriber NPI", type: "text" },
    { key: "lab_value", label: "Most recent required lab", type: "num", tol: 0.05 }, { key: "lab_date", label: "Lab date", type: "date" },
    { key: "prior_therapies", label: "Prior therapies tried", type: "set" }, { key: "weight_kg", label: "Weight (kg)", type: "num", tol: 0.1 },
    { key: "missing", label: "Missing items flagged", type: "set", critical: true },
  ];
  const rel = (edits) => { const o = Object.fromEntries(CASES.map((c) => [c.id, JSON.parse(JSON.stringify(c.expected))])); for (const [id, ch] of Object.entries(edits)) Object.assign(o[id], ch); return o; };
  const RELEASES = {
    "Extractor v1 (synthetic)": rel({
      T2: { lab_value: 7.1, lab_date: "2026-06-15", missing: ["lab within 90 days"] },
      T5: { icd10: ["E11.9"], missing: [] },
      T6: { member_id: "9-55120" },
      T7: { lab_value: 10.2, lab_date: "2026-11-20" },
      T8: { weight_kg: 176, missing: [] },
    }),
    "Extractor v2 (synthetic)": rel({
      T4: { prior_therapies: ["Lomastin", "Prevalor"], missing: ["lab within 90 days"] },
      T8: { missing: [] },
    }),
  };

  function render(c) {
    const P = PAYERS[c.payer];
    return `<b>${esc(c.title)}</b> <span class="pill info">${esc(c.payer)} form (synthetic)</span> <span class="note small">request date ${c.request} · needs ${P.needs.map((k) => k === "lab" ? `${P.lab} from the last ${LAB_DAYS} days` : k === "prior" ? `at least ${P.priorMin} prior therap${P.priorMin > 1 ? "ies" : "y"} tried` : MISSING_LABEL[k]).join(", ")}</span>
      <div class="tr-pages">${c.pages.map((p, i) => `<div class="tr-pg ${p.kind}"><div class="tr-pn">p. ${i + 1}</div><div class="tr-h">${esc(p.head)}</div>${p.lines.map((l) => `<div>${esc(l)}</div>`).join("")}</div>`).join("")}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => ReleaseScorer.mount({
    mount: "tr-scorer", slug: "trellis-packets", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput: render,
    criticalLabel: "Wrong patient ID or missed gap", criticalNote: "A wrong date of birth or member ID, or a missing item not flagged, sends an incomplete or wrong packet to the payer.",
  }));
})();
