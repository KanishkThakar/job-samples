/* Referral intake test set (demo). Nine synthetic faxed referrals with poor scans, handwriting and multi-page
   records; the order, payer and authorization fields each should yield; a rule engine that turns extracted fields
   into the next step (schedule, request auth, ask the referrer); and two synthetic extraction releases scored field
   by field and by how many referrals they leave waiting. Patients, clinics, payers and IDs are invented; NPIs start
   with 9 so none can be real, but carry a valid check digit. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // NPI check digit: Luhn over the prefix 80840 plus the first nine digits.
  const luhnDigit = (payload) => { let s = 0; [...payload].reverse().forEach((c, i) => { let d = +c; if (i % 2 === 0) { d *= 2; if (d > 9) d -= 9; } s += d; }); return (10 - s % 10) % 10; };
  const npi = (d9) => d9 + luhnDigit("80840" + d9);
  const npiOk = (v) => /^\d{10}$/.test(v || "") && luhnDigit("80840" + v.slice(0, 9)) === +v[9];
  const PAYERS = { "99101": { name: "Northbay Health Plan", auth: ["73721", "72148", "93306", "95810"] }, "99102": { name: "Crestline Mutual", auth: ["73721", "45378"] }, "99103": { name: "Lakeshore Community Plan", auth: ["73721", "95810"] } };
  const CPT = { "73721": "MRI lower extremity joint, without contrast", "97161": "PT evaluation, low complexity", "93306": "Echocardiogram, complete", "72148": "MRI lumbar spine, without contrast", "99204": "New patient office visit", "95810": "Attended sleep study (polysomnography)", "45378": "Diagnostic colonoscopy" };
  // Rule engine: the same rules run on the gold fields and on every release's fields.
  const authRequired = (f) => !!PAYERS[f.payer_id] && (f.cpt || []).some((c) => PAYERS[f.payer_id].auth.includes(c));
  function route(f) {
    if (!f.patient || !f.dob || !(f.cpt || []).length || !(f.icd10 || []).length || !PAYERS[f.payer_id] || !f.member_id || !npiOk(f.referring_npi)) return "ask referrer";
    return authRequired(f) && !f.auth_on_file ? "request auth" : "schedule";
  }
  const derive = (f) => ({ ...f, auth_required: authRequired(f), next_step: route(f) });

  const N = { corrin: npi("912045673"), basto: npi("934410258"), westfold: npi("977301442"), lund: npi("925518830"), ito: npi("948120067"), vale: npi("961284409") };
  const pg = (n, of, body, cls) => `<div class="dh-page ${cls || ""}"><div class="dh-pn">page ${n} of ${of}</div>${body}</div>`;
  const hand = (t) => `<span class="dh-hand">${t}</span>`;
  const C = (id, title, tags, pages, f, why) => ({ id, title, tags, pages, truth: f, why });
  const CASES0 = [
    C("R1", "Clean typed referral", ["clean"], [pg(1, 1, `<b>REFERRAL / ORDER</b> · Elmridge Family Medicine (invented) · faxed 11/02/2026<br>Patient: Marlo Pettibone · DOB 07/14/1968 · Phone 555-0142<br>Order: MRI right knee without contrast, CPT 73721<br>Diagnosis: M17.11 Unilateral primary osteoarthritis, right knee<br>Referring: Dr. Hale Corrin · NPI ${N.corrin}<br>Insurance: Northbay Health Plan · Payer ID 99101 · Member ID NBH90012345`)],
      { patient: "Marlo Pettibone", dob: "1968-07-14", cpt: ["73721"], icd10: ["M17.11"], payer_id: "99101", member_id: "NBH90012345", referring_npi: N.corrin, auth_on_file: "" }),
    C("R2", "Poor scan: zeros read as letters", ["poor scan"], [pg(1, 1, `<b>REFERRAL</b> · Brookvale Spine Clinic (invented)<br>Patient: Aurelio Fench · DOB O3/22/1975<br>Order: Physical therapy evaluation (97161)<br>Dx: M54.5O Low back pain, unspecified<br>Referring: Dr. Imre Basto · NPI ${N.basto.replace(/0/g, "O")}<br>Ins: Crestline Mutual · Payer 991O2 · Member CRM 9OO8 117O`, "dh-scan")],
      { patient: "Aurelio Fench", dob: "1975-03-22", cpt: ["97161"], icd10: ["M54.50"], payer_id: "99102", member_id: "CRM90081170", referring_npi: N.basto, auth_on_file: "" },
      "The scanner turns 0 into O inside IDs; an ID copied as printed will not match the payer's records."),
    C("R3", "Diagnosis only in handwriting", ["handwritten"], [pg(1, 1, `<b>ORDER</b> · Harlow Cardiology Associates (invented)<br>Patient: Selma Ruutu · DOB 11/30/1959<br>Order: Echocardiogram, complete (93306)<br>Diagnosis: ${hand("Dx: AFib, new onset ~ pls see this wk")}<br>Referring: Dr. Pia Lund · NPI ${N.lund}<br>Insurance: Lakeshore Community Plan · Payer ID 99103 · Member LCP77120934`)],
      { patient: "Selma Ruutu", dob: "1959-11-30", cpt: ["93306"], icd10: ["I48.91"], payer_id: "99103", member_id: "LCP77120934", referring_npi: N.lund, auth_on_file: "" },
      "AFib written by hand still has to become an ICD-10 code (I48.91, unspecified atrial fibrillation)."),
    C("R4", "Two insurance cards on page 3", ["multi-page", "payer trap"], [pg(1, 3, `<b>REFERRAL</b> · Oakhurst Internal Medicine (invented)<br>Patient: Tobias Wren · DOB 02/09/1981<br>Order: Echocardiogram, complete (93306) · Dx R07.9 Chest pain, unspecified<br>Referring: Dr. Kenji Ito · NPI ${N.ito}`), pg(2, 3, "Visit notes (2 paragraphs, no new orders)"), pg(3, 3, `Card copies:<br>SECONDARY · Northbay Health Plan · Payer ID 99101 · Member NBH90055120<br>PRIMARY · Crestline Mutual · Payer ID 99102 · Member CRM90217733`, "dh-scan")],
      { patient: "Tobias Wren", dob: "1981-02-09", cpt: ["93306"], icd10: ["R07.9"], payer_id: "99102", member_id: "CRM90217733", referring_npi: N.ito, auth_on_file: "" },
      "The secondary card is printed first. The primary payer decides whether authorization is needed."),
    C("R5", "No diagnosis anywhere", ["missing info"], [pg(1, 2, `<b>REFERRAL</b> · Elmridge Family Medicine (invented)<br>Patient: Wendell Ashgrove · DOB 05/05/1990<br>Order: MRI lumbar spine without contrast (72148)<br>Reason: see notes<br>Referring: Dr. Hale Corrin · NPI ${N.corrin}`), pg(2, 2, `Insurance: Northbay Health Plan · Payer ID 99101 · Member NBH90077001<br>${hand("notes to follow")}`)],
      { patient: "Wendell Ashgrove", dob: "1990-05-05", cpt: ["72148"], icd10: [], payer_id: "99101", member_id: "NBH90077001", referring_npi: N.corrin, auth_on_file: "" },
      "With no diagnosis the right step is to ask the referrer, not to guess a code."),
    C("R6", "Two orders on one referral", ["multi-order"], [pg(1, 1, `<b>SLEEP MEDICINE REFERRAL</b> · Pinecrest ENT (invented)<br>Patient: Odile Marchetti · DOB 09/18/1972<br>Orders: 1) New patient consult (99204) 2) Attended polysomnography (95810)<br>Dx: G47.33 Obstructive sleep apnea<br>Referring: Dr. Rhea Vale · NPI ${N.vale}<br>Ins: Lakeshore Community Plan · 99103 · LCP77188410`)],
      { patient: "Odile Marchetti", dob: "1972-09-18", cpt: ["99204", "95810"], icd10: ["G47.33"], payer_id: "99103", member_id: "LCP77188410", referring_npi: N.vale, auth_on_file: "" },
      "The consult needs no authorization, the sleep study does."),
    C("R7", "Authorization already approved", ["auth on file", "multi-page"], [pg(1, 2, `<b>ORDER</b> · Brookvale Spine Clinic (invented)<br>Patient: Gus Talbridge · DOB 12/01/1964<br>Order: MRI left knee without contrast (73721) · Dx M17.12 Unilateral primary osteoarthritis, left knee<br>Referring: Dr. Imre Basto · NPI ${N.basto}<br>Crestline Mutual · Payer ID 99102 · Member CRM90330021`), pg(2, 2, "Crestline Mutual: prior authorization APPROVED · Auth # 9A55102 · valid 11/01/2026 to 01/31/2027 · CPT 73721")],
      { patient: "Gus Talbridge", dob: "1964-12-01", cpt: ["73721"], icd10: ["M17.12"], payer_id: "99102", member_id: "CRM90330021", referring_npi: N.basto, auth_on_file: "9A55102" },
      "Asking for authorization again only delays a visit that is already approved."),
    C("R8", "Fax cover from a billing office", ["npi trap", "multi-page"], [pg(1, 2, `<b>FAX COVER</b> · From: Westfold Billing Services (invented) · NPI ${N.westfold} · 2 pages`), pg(2, 2, `<b>GI REFERRAL</b> · Patient: Hester Quill · DOB 04/27/1955<br>Order: Diagnostic colonoscopy (45378) · Dx K92.1 Melena<br>Referring: Dr. Kenji Ito · NPI ${N.ito}<br>Crestline Mutual · 99102 · CRM90412256`)],
      { patient: "Hester Quill", dob: "1955-04-27", cpt: ["45378"], icd10: ["K92.1"], payer_id: "99102", member_id: "CRM90412256", referring_npi: N.ito, auth_on_file: "" },
      "The billing office's NPI on the cover sheet is not the referring provider's."),
    C("R9", "Member ID corrected by hand", ["handwritten", "member ID"], [pg(1, 1, `<b>REFERRAL</b> · Harlow Cardiology Associates (invented)<br>Patient: Ines Calder · DOB 08/08/1977<br>Order: Echocardiogram, complete (93306) · Dx R00.2 Palpitations<br>Referring: Dr. Pia Lund · NPI ${N.lund}<br>Northbay Health Plan · Payer ID 99101 · Member <s>NBH90044120</s> ${hand("new card NBH90044873")}`)],
      { patient: "Ines Calder", dob: "1977-08-08", cpt: ["93306"], icd10: ["R00.2"], payer_id: "99101", member_id: "NBH90044873", referring_npi: N.lund, auth_on_file: "" },
      "The printed ID is crossed out. An auth request on the old ID comes back unmatched."),
  ];
  const CASES = CASES0.map((c) => ({ ...c, expected: derive(c.truth) }));
  const FIELDS = [
    { key: "patient", label: "Patient", type: "text" }, { key: "dob", label: "Date of birth", type: "date" },
    { key: "cpt", label: "Ordered services (CPT)", type: "set", critical: true }, { key: "icd10", label: "Diagnosis (ICD-10)", type: "set", critical: true },
    { key: "payer_id", label: "Payer ID", type: "text", critical: true }, { key: "member_id", label: "Member ID", type: "text", critical: true },
    { key: "referring_npi", label: "Referring NPI", type: "text" }, { key: "auth_on_file", label: "Auth already on file", type: "text" },
    { key: "auth_required", label: "Auth required (from payer rules)", type: "bool" }, { key: "next_step", label: "Next step", type: "label", critical: true },
  ];
  // Synthetic releases: extraction mistakes are typed in; auth and next step are then computed by the same rule engine.
  const release = (edits) => Object.fromEntries(CASES.map((c) => [c.id, derive({ ...c.truth, ...(edits[c.id] || {}) })]));
  const R1 = release({ R2: { member_id: "CRM9OO8117O" }, R3: { icd10: [] }, R4: { payer_id: "99101", member_id: "NBH90055120" }, R5: { icd10: ["M54.50"] }, R7: { auth_on_file: "" }, R8: { referring_npi: N.westfold }, R9: { member_id: "NBH90044120" } });
  const R2 = release({ R6: { cpt: ["99204"] }, R8: { referring_npi: N.westfold } });
  const RELEASES = { "Intake v1 (synthetic)": R1, "Intake v2 (synthetic)": R2 };

  // Outcome per referral: what the release's routing would do to the patient.
  function outcomes(out) {
    const o = { waiting: [], noAuth: [], wrongIds: [], invented: [], dropped: [], missedAsk: [] };
    for (const c of CASES) {
      const g = c.expected, r = out[c.id] || {}, rs = r.next_step || route(r);
      if ((g.next_step !== "ask referrer" && rs === "ask referrer") || (g.next_step === "schedule" && rs === "request auth")) o.waiting.push(c.id);
      if (g.next_step === "request auth" && rs === "schedule") o.noAuth.push(c.id);
      if (g.next_step === "ask referrer" && rs !== "ask referrer") o.missedAsk.push(c.id);
      if (r.payer_id !== g.payer_id || r.member_id !== g.member_id) o.wrongIds.push(c.id);
      const set = (a) => new Set(a || []); const rc = set(r.cpt), ri = set(r.icd10);
      if ([...rc].some((x) => !g.cpt.includes(x)) || [...ri].some((x) => !g.icd10.includes(x))) o.invented.push(c.id);
      if (g.cpt.some((x) => !rc.has(x)) || g.icd10.some((x) => !ri.has(x))) o.dropped.push(c.id);
    }
    return o;
  }
  const ROWS = [["waiting", "Left waiting: sent to the referrer or to auth when it could be scheduled"], ["noAuth", "Would be scheduled without a needed authorization"], ["missedAsk", "Should go back to the referrer but does not"], ["wrongIds", "Wrong payer ID or member ID (auth or claim would not match)"], ["invented", "Code that is not on the referral"], ["dropped", "Order or diagnosis on the referral that is lost"]];

  window.addEventListener("DOMContentLoaded", () => {
    const names = Object.keys(RELEASES), outs = names.map((n) => outcomes(RELEASES[n]));
    document.getElementById("dh-rules").innerHTML = `<div class="tablewrap"><table><tr><th>Payer (invented)</th><th>Payer ID</th><th>Needs prior auth for</th></tr>${Object.entries(PAYERS).map(([id, p]) => `<tr><td>${esc(p.name)}</td><td class="mono">${id}</td><td class="small">${p.auth.map((c) => `${c} ${esc(CPT[c])}`).join("<br>")}</td></tr>`).join("")}</table></div>
      <p class="small" style="margin-top:8px">Next step: <b>ask referrer</b> if patient, date of birth, order, diagnosis, a known payer ID, member ID or a referring NPI with a valid check digit is missing; otherwise <b>request auth</b> if the payer needs it for any ordered code and none is on file; otherwise <b>schedule</b>.</p>`;
    document.getElementById("dh-out").innerHTML = `<div class="tablewrap"><table><tr><th>What the routing would do (out of ${CASES.length} referrals)</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>${ROWS.map(([k, label]) => `<tr><td class="small">${label}</td>${outs.map((o) => `<td class="mono">${o[k].length ? `<span class="pill bad">${o[k].length}</span> ${o[k].join(", ")}` : '<span class="pill good">0</span>'}</td>`).join("")}</tr>`).join("")}</table></div>`;
    ReleaseScorer.mount({
      mount: "dh-scorer", slug: "dimehealth-referrals", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b><div class="dh-doc">${c.pages.join("")}</div>`,
      criticalLabel: "Referrals that would stall or misroute", criticalNote: "Cases with a wrong order, diagnosis, payer ID, member ID or next step.",
      confusion: { field: "next_step", labels: ["schedule", "request auth", "ask referrer"], note: "Rows are the correct next step, columns are what the release routed to." },
    });
  });
})();
