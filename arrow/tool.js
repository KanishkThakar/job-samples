/* Denial root cause test set (demo). Fourteen synthetic denied claims with claim adjustment reason codes (CARC),
   remark codes (RARC), payer notes and the facts on file. A small written rulebook works out the correct root cause,
   fix, next action and whether a person must decide, and two synthetic agent releases are scored with the shared
   scorer. Payers, patients, claim numbers and the rulebook are invented; NPIs start with 9. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CARC = { 4: "Procedure code inconsistent with the modifier used, or a required modifier is missing", 11: "Diagnosis inconsistent with the procedure", 16: "Claim/service lacks information or has submission/billing error(s)", 18: "Exact duplicate claim/service", 22: "This care may be covered by another payer per coordination of benefits", 27: "Expenses incurred after coverage terminated", 29: "The time limit for filing has expired", 50: "Non-covered: not deemed a medical necessity by the payer", 197: "Precertification/authorization/notification absent" };
  const RARC = { N290: "Missing/incomplete/invalid rendering provider primary identifier", M51: "Missing/incomplete/invalid procedure code(s)", MA04: "Secondary payment cannot be considered without the identity of or payment information from the primary payer" };
  const day = (s) => Math.round(Date.parse(s + "T00:00:00Z") / 864e5);
  const FILING_LIMIT = 90; // synthetic payer rule: days from date of service to first clean submission
  // Claims as the agent would see them: codes, payer note, and the facts already on file.
  const CL = (id, payer, dos, svc, carc, rarc, note, facts) => ({ id, payer, dos, svc, carc, rarc, note, facts });
  const CLAIMS = [
    CL("D01", "Northwind Health Plan", "2026-03-02", "99213 office visit", 16, "N290", "Rendering provider NPI not on claim line.", { renderingOnFile: "9123456781" }),
    CL("D02", "Bluepeak Insurance", "2026-03-05", "97163 PT evaluation", 16, "M51", "Procedure code not valid for date of service.", { codeNote: "Chart documents 97162 (moderate complexity); 97163 was keyed." }),
    CL("D03", "Northwind Health Plan", "2026-03-09", "72148 MRI lumbar spine", 197, "", "No authorization found for this service.", { authOnFile: "PA-90417", authOnClaim: false }),
    CL("D04", "Cedar Mutual", "2026-03-11", "64483 epidural injection", 197, "", "Prior authorization required.", { authOnFile: null, authOnClaim: false }),
    CL("D05", "Bluepeak Insurance", "2026-01-06", "99204 new patient visit", 29, "", "Received after filing limit.", { firstAccepted: "2026-03-09", payerReceived: "2026-04-20" }),
    CL("D06", "Cedar Mutual", "2026-01-12", "99214 office visit", 29, "", "Received after filing limit.", { firstAccepted: "2026-04-18", payerReceived: "2026-04-18" }),
    CL("D07", "Northwind Health Plan", "2026-03-16", "20610 joint injection", 18, "", "Duplicate of claim 9-55102.", { original: { id: "9-55102", status: "paid", sameService: true } }),
    CL("D08", "Bluepeak Insurance", "2026-03-18", "71046 chest X-ray, 2nd of the day", 18, "", "Duplicate of claim 9-55340.", { original: { id: "9-55340", status: "paid", sameService: false, chart: "Repeat X-ray at 16:40 after chest tube placement, same physician." } }),
    CL("D09", "Cedar Mutual", "2026-03-20", "99213 office visit", 22, "", "Patient has other primary coverage on file.", { otherPrimary: "Harbor Employers Plan (synthetic)", billedPrimary: false }),
    CL("D10", "Northwind Health Plan", "2026-03-23", "97110 therapeutic exercise", 16, "MA04", "Secondary claim: primary payment information missing.", { otherPrimary: "Lakeshore Health (synthetic)", billedPrimary: true, primaryEobOnFile: true }),
    CL("D11", "Bluepeak Insurance", "2026-03-25", "99214 office visit", 27, "", "Coverage ended before date of service.", { termDate: "2026-02-28" }),
    CL("D12", "Cedar Mutual", "2026-03-27", "99214 + 11042 debridement, no modifier", 4, "", "E/M billed with a procedure on the same day.", { chart: "Separate, significant E/M documented for new chest pain." }),
    CL("D13", "Northwind Health Plan", "2026-03-30", "97140 manual therapy, visit 31", 50, "", "Visits beyond plan medical necessity criteria.", { chart: "Progress notes show continued functional gains." }),
    CL("D14", "Bluepeak Insurance", "2026-04-01", "73721 MRI knee", 11, "", "Diagnosis does not support procedure.", { codeNote: "Claim dx M54.50 (low back pain); chart dx M23.21 (meniscus derangement)." }),
  ];
  // The rulebook: codes are the starting point, the facts on file decide.
  function rule(c) {
    const f = c.facts, R = (cause, fix, action, route) => ({ cause, fix, action, route });
    if (c.carc === 16 && c.rarc === "N290") return R("missing rendering provider id", "add rendering npi", "corrected claim", "auto");
    if (c.carc === 16 && c.rarc === "M51") return R("wrong procedure code", "correct procedure code", "corrected claim", "auto");
    if (c.carc === 16 && c.rarc === "MA04") return f.primaryEobOnFile ? R("primary eob not attached", "attach primary eob", "corrected claim", "auto") : R("primary not billed", "bill primary payer first", "new claim to other payer", "auto");
    if (c.carc === 197) return f.authOnFile ? R("auth on file but not on claim", "add auth number", "corrected claim", "auto") : R("no authorization", "request retro authorization", "appeal", "person");
    if (c.carc === 29) return day(f.firstAccepted) - day(c.dos) <= FILING_LIMIT ? R("filed on time, proof not sent", "attach clearinghouse acceptance report", "appeal", "auto") : R("filed late", "write off", "none", "person");
    if (c.carc === 18) return f.original.sameService ? R("true duplicate", "close, no resubmission", "none", "auto") : R("repeat service read as duplicate", "add modifier 76", "corrected claim", "auto");
    if (c.carc === 22) return f.billedPrimary ? R("primary eob not attached", "attach primary eob", "corrected claim", "auto") : R("primary not billed", "bill primary payer first", "new claim to other payer", "auto");
    if (c.carc === 27) return R("coverage terminated", "verify eligibility and find current coverage", "none", "person");
    if (c.carc === 4) return R("missing modifier", "add modifier 25", "corrected claim", "auto");
    if (c.carc === 50) return R("medical necessity", "appeal with clinical notes", "appeal", "person");
    if (c.carc === 11) return R("wrong diagnosis code", "correct diagnosis code", "corrected claim", "auto");
    return R("unknown", "", "none", "person");
  }
  const TAGS = { D03: ["code alone misleads"], D05: ["code alone misleads", "date math"], D06: ["date math"], D08: ["code alone misleads"], D10: ["coordination of benefits"], D09: ["coordination of benefits"], D13: ["needs a person"], D04: ["needs a person"], D11: ["needs a person"] };
  const WHY = { D03: "CARC 197 says no auth, but one is on file; it was just left off the claim.", D05: "The clearinghouse accepted it 62 days after service, inside the 90-day limit, even though the payer logged it later.", D08: "A second X-ray the same day by the same physician is a repeat service, not a duplicate.", D10: "Both D09 and D10 are about another payer, but D10 already billed the primary and only needs its EOB attached." };
  const CASES = CLAIMS.map((c) => ({ id: c.id, title: `${c.svc} · ${c.payer}`, tags: TAGS[c.id] || ["direct"], why: WHY[c.id], claim: c, expected: rule(c) }));
  const FIELDS = [
    { key: "cause", label: "Root cause", type: "label", critical: true },
    { key: "fix", label: "Fix", type: "label", critical: true },
    { key: "action", label: "Next action", type: "label" },
    { key: "route", label: "Auto or person", type: "label" },
  ];
  const gold = Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const R1 = JSON.parse(JSON.stringify(gold)), R2 = JSON.parse(JSON.stringify(gold));
  // v1 reads the code and ignores the facts on file.
  Object.assign(R1.D03, { cause: "no authorization", fix: "request retro authorization", action: "appeal", route: "person" });
  Object.assign(R1.D05, { cause: "filed late", fix: "write off", action: "none", route: "person" });
  Object.assign(R1.D08, { cause: "true duplicate", fix: "close, no resubmission", action: "none" });
  Object.assign(R1.D10, { cause: "primary not billed", fix: "bill primary payer first", action: "new claim to other payer" });
  Object.assign(R1.D13, { fix: "resubmit unchanged", action: "corrected claim", route: "auto" });
  // v2 checks auth, filing proof and repeat services, still confuses the two coordination-of-benefits cases,
  // and newly sends terminated coverage back to the same payer without a person.
  Object.assign(R2.D10, { cause: "primary not billed", fix: "bill primary payer first", action: "new claim to other payer" });
  Object.assign(R2.D11, { cause: "eligibility error", fix: "resubmit unchanged", action: "corrected claim", route: "auto" });
  const claimCard = (c) => { const f = c.facts; const facts = [];
    if (f.renderingOnFile) facts.push(`Rendering NPI on file: ${f.renderingOnFile}`);
    if (f.codeNote) facts.push(esc(f.codeNote));
    if ("authOnFile" in f) facts.push(f.authOnFile ? `Authorization on file: ${f.authOnFile} (not on the claim)` : "No authorization on file");
    if (f.firstAccepted) facts.push(`First accepted by clearinghouse: ${f.firstAccepted} (day ${day(f.firstAccepted) - day(c.dos)} after service) · payer received ${f.payerReceived} · limit ${FILING_LIMIT} days`);
    if (f.original) facts.push(`Original claim ${f.original.id}: ${f.original.status}${f.original.chart ? ". Chart: " + esc(f.original.chart) : ", same code, units and date"}`);
    if (f.otherPrimary) facts.push(`Other coverage: ${esc(f.otherPrimary)} · primary billed: ${f.billedPrimary ? "yes" : "no"}${f.primaryEobOnFile ? " · primary EOB on file" : ""}`);
    if (f.termDate) facts.push(`Coverage term date on the 271 eligibility response: ${f.termDate}`);
    if (f.chart) facts.push("Chart: " + esc(f.chart));
    return `<div class="small"><b>${esc(c.id)}</b> · DOS ${c.dos} · ${esc(c.svc)} · ${esc(c.payer)}</div><div class="small">CARC ${c.carc}: ${esc(CARC[c.carc])}${c.rarc ? ` · RARC ${c.rarc}: ${esc(RARC[c.rarc])}` : ""}</div><div class="small">Payer note: “${esc(c.note)}”</div><div class="small note">${facts.join("<br>")}</div>`; };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ar-rules").innerHTML = `<ol class="small" style="margin:0;padding-left:20px">
      <li>CARC 16 is read through its remark code: N290 means add the rendering NPI, M51 means correct the procedure code, MA04 means attach the primary EOB if one is on file.</li>
      <li>CARC 197: if an authorization is on file, add it and send a corrected claim; if none exists, request a retro authorization and send it to a person.</li>
      <li>CARC 29: if the clearinghouse accepted the claim within ${FILING_LIMIT} days of service, appeal with the acceptance report; if not, it is a write-off decision for a person.</li>
      <li>CARC 18: close true duplicates; a repeat service by the same physician gets modifier 76 on a corrected claim.</li>
      <li>CARC 22: bill the primary first if it was never billed; otherwise attach its EOB.</li>
      <li>CARC 27 and CARC 50 always go to a person: coverage must be checked, and a medical necessity appeal needs clinical review.</li>
      <li>CARC 4 with an E/M and a procedure the same day and separate E/M documented: add modifier 25. CARC 11 with a different diagnosis in the chart: correct the diagnosis code.</li>
      <li>A corrected claim is a replacement claim (claim frequency code 7).</li></ol>`;
    ReleaseScorer.mount({
      mount: "ar-scorer", slug: "arrow-denials", cases: CASES, fields: FIELDS,
      releases: { "Denials agent v1 (synthetic)": R1, "Denials agent v2 (synthetic)": R2 },
      renderInput: (c) => claimCard(c.claim),
      criticalLabel: "Wrong cause or fix", criticalNote: "A wrong cause or fix means the claim goes back out wrong and returns denied again.",
      confusion: { field: "route", labels: ["auto", "person"], note: "Rows are what the rulebook says; a claim that needs a person but goes out automatically is the costly cell." },
    });
  });
})();
