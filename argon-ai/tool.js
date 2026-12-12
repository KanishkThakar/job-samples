/* Clinical trial answer test set (demo). A small synthetic registry in the style of ClinicalTrials.gov records (phase,
   overall status with its history, enrolment and whether it is actual or estimated, dates), ten questions whose correct
   answers and source trial IDs are computed from the records by query code, and two synthetic answer releases scored on
   answer and source. Drugs, sponsors and IDs are invented; IDs start with NCT9 and are not real registrations.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const AS_OF = "2026-12-01";
  const T = (n, drug, cond, sponsor, phase, enr, type, hist, pc) => ({ id: "NCT9" + String(n).padStart(7, "0"), drug, cond, sponsor, phase, enr, type, hist, pc });
  const REG = [
    T(101, "zolvarimab", "IgA nephropathy", "Northfield Bio", "Phase 2", 84, "Actual", [["2023-02-01", "Recruiting"], ["2024-08-30", "Completed"]], "2024-06-30"),
    T(102, "zolvarimab", "IgA nephropathy", "Northfield Bio", "Phase 3", 420, "Estimated", [["2025-09-01", "Not yet recruiting"], ["2026-01-15", "Recruiting"]], "2028-03-31"),
    T(103, "ketrastat", "type 2 diabetes", "Sorrel Pharma", "Phase 3", 1240, "Actual", [["2022-05-01", "Recruiting"], ["2024-02-10", "Active, not recruiting"], ["2025-12-05", "Completed"]], "2025-11-30"),
    T(104, "ketrastat", "type 2 diabetes", "Sorrel Pharma", "Phase 3", 1800, "Estimated", [["2026-03-01", "Recruiting"]], "2027-12-31"),
    T(105, "ketrastat", "type 2 diabetes", "Sorrel Pharma", "Phase 2", 38, "Actual", [["2023-06-01", "Recruiting"], ["2024-05-20", "Terminated"]], "2024-05-20"),
    T(106, "brenafilin", "atopic dermatitis", "Calder Therapeutics", "Phase 2", 150, "Estimated", [["2026-02-01", "Recruiting"]], "2027-04-30"),
    T(107, "brenafilin", "atopic dermatitis", "Calder Therapeutics", "Phase 3", 600, "Estimated", [["2026-06-01", "Not yet recruiting"], ["2026-09-12", "Recruiting"]], "2028-06-30"),
    T(108, "brenafilin", "atopic dermatitis", "Calder Therapeutics", "Phase 1", 40, "Actual", [["2023-01-10", "Recruiting"], ["2023-11-02", "Completed"]], "2023-10-15"),
    T(109, "tovacept", "non-small cell lung cancer", "Calder Therapeutics", "Phase 2", 210, "Actual", [["2024-03-01", "Recruiting"], ["2026-10-20", "Active, not recruiting"]], "2027-01-31"),
    T(110, "imrelisib", "non-small cell lung cancer", "Vantage Oncology Partners", "Phase 1/Phase 2", 96, "Actual", [["2021-04-01", "Recruiting"], ["2023-03-15", "Completed"]], "2022-12-31"),
    T(111, "imrelisib", "non-small cell lung cancer", "Vantage Oncology Partners", "Phase 2", 180, "Actual", [["2022-09-01", "Recruiting"], ["2025-01-20", "Completed"]], "2024-11-30"),
    T(112, "imrelisib", "non-small cell lung cancer", "Vantage Oncology Partners", "Phase 3", 540, "Estimated", [["2025-05-01", "Recruiting"]], "2028-09-30"),
    T(113, "oxydrolant", "atopic dermatitis", "Sorrel Pharma", "Phase 2/Phase 3", 380, "Estimated", [["2025-11-01", "Recruiting"]], "2027-08-31"),
    T(114, "oxydrolant", "atopic dermatitis", "Sorrel Pharma", "Phase 2", 0, "Actual", [["2024-04-01", "Not yet recruiting"], ["2024-09-01", "Withdrawn"]], "2024-09-01"),
    T(115, "tovacept", "non-small cell lung cancer", "Calder Therapeutics", "Phase 3", 700, "Estimated", [["2026-11-01", "Not yet recruiting"]], "2027-03-31"),
    T(116, "tovacept", "non-small cell lung cancer", "Calder Therapeutics", "Phase 2", 120, "Estimated", [["2026-04-01", "Recruiting"]], "2027-05-31"),
  ];
  const status = (r, at = AS_OF) => r.hist.filter(([d]) => d <= at).map(([, s]) => s).pop() || "Not yet recruiting";
  const PHASE_N = { "Phase 1": 1, "Phase 1/Phase 2": 1.5, "Phase 2": 2, "Phase 2/Phase 3": 2.5, "Phase 3": 3, "Phase 4": 4 };
  const q = (f) => REG.filter(f), ids = (rs) => rs.map((r) => r.id), one = (rs) => { if (rs.length !== 1) throw new Error("expected one trial, got " + rs.length); return rs[0]; };
  // Questions: the gold answer and its sources come from query code over the registry.
  const QS = [
    ["Q1", ["phase"], "What phase is Northfield Bio's completed zolvarimab trial in IgA nephropathy?", () => { const r = one(q((r) => r.drug === "zolvarimab" && r.cond === "IgA nephropathy" && status(r) === "Completed")); return [r.phase, [r.id]]; }],
    ["Q2", ["enrolment"], "How many participants did the completed Phase 3 ketrastat trial in type 2 diabetes enrol?", () => { const r = one(q((r) => r.drug === "ketrastat" && r.phase === "Phase 3" && status(r) === "Completed")); return [r.enr, [r.id]]; }, "Another Phase 3 ketrastat trial has a larger estimated enrolment."],
    ["Q3", ["status", "count"], `How many brenafilin trials in atopic dermatitis are recruiting as of ${AS_OF}?`, () => { const rs = q((r) => r.drug === "brenafilin" && status(r) === "Recruiting"); return [rs.length, ids(rs)]; }, "One of them only started recruiting in September."],
    ["Q4", ["status"], `What is the overall status of the Phase 2 tovacept trial with actual enrolment, as of ${AS_OF}?`, () => { const r = one(q((r) => r.drug === "tovacept" && r.phase === "Phase 2" && r.type === "Actual")); return [status(r), [r.id]]; }, "Its status changed in October; an older snapshot says Recruiting."],
    ["Q5", ["enrolment"], "Which Phase 2 or later IgA nephropathy trial has the largest enrolment (actual or estimated), and how many?", () => { const r = q((r) => r.cond === "IgA nephropathy" && PHASE_N[r.phase] >= 2).sort((a, b) => b.enr - a.enr)[0]; return [r.enr, [r.id]]; }],
    ["Q6", ["status", "count"], "How many Sorrel Pharma trials are terminated or withdrawn?", () => { const rs = q((r) => r.sponsor === "Sorrel Pharma" && ["Terminated", "Withdrawn"].includes(status(r))); return [rs.length, ids(rs)]; }],
    ["Q7", ["dates"], `Among non-small cell lung cancer trials recruiting as of ${AS_OF}, which has the earliest primary completion date?`, () => { const r = q((r) => r.cond === "non-small cell lung cancer" && status(r) === "Recruiting").sort((a, b) => a.pc.localeCompare(b.pc))[0]; return [r.pc, [r.id]]; }, "A trial that is not yet recruiting has an earlier date."],
    ["Q8", ["enrolment", "count"], "What is the total actual enrolment across completed imrelisib trials?", () => { const rs = q((r) => r.drug === "imrelisib" && status(r) === "Completed" && r.type === "Actual"); return [rs.reduce((a, r) => a + r.enr, 0), ids(rs)]; }],
    ["Q9", ["phase"], "What phase is the recruiting oxydrolant trial in atopic dermatitis?", () => { const r = one(q((r) => r.drug === "oxydrolant" && status(r) === "Recruiting")); return [r.phase, [r.id]]; }, "Phase 2/Phase 3 is its own value, not Phase 3."],
    ["Q10", ["enrolment"], "How many participants does the recruiting Phase 3 ketrastat trial plan to enrol?", () => { const r = one(q((r) => r.drug === "ketrastat" && r.phase === "Phase 3" && status(r) === "Recruiting")); return [r.enr, [r.id]]; }],
  ];
  const CASES = QS.map(([id, tags, text, f, why]) => { const [answer, sources] = f(); return { id, title: text, tags, why, expected: { answer, sources } }; });
  const FIELDS = [{ key: "answer", label: "Answer", type: "auto", critical: true }, { key: "sources", label: "Source trial IDs", type: "set" }];
  // Two synthetic releases, built from the gold with mistakes computed from the same registry.
  const by = (n) => REG.find((r) => r.id === "NCT9" + String(n).padStart(7, "0"));
  const gold = () => Object.fromEntries(CASES.map((c) => [c.id, { answer: c.expected.answer, sources: c.expected.sources.slice() }]));
  const R1 = gold(), R2 = gold();
  R1.Q2 = { answer: by(104).enr, sources: [by(104).id] };                                   // took the estimated figure of the other Phase 3 trial
  R1.Q3 = { answer: 1, sources: [by(106).id] };                                              // missed the trial that started recruiting in September
  R1.Q4 = { answer: status(by(109), "2026-06-01"), sources: [by(109).id] };                 // stale snapshot
  R1.Q8 = { answer: q((r) => r.drug === "imrelisib").reduce((a, r) => a + r.enr, 0), sources: ids(q((r) => r.drug === "imrelisib")) }; // added the estimated trial
  R1.Q9 = { answer: "Phase 3", sources: [by(113).id] };
  R2.Q5 = { answer: by(102).enr, sources: [by(101).id] };                                    // right number, wrong source
  R2.Q7 = { answer: by(115).pc, sources: [by(115).id] };                                     // counted a not-yet-recruiting trial
  R2.Q4 = { answer: status(by(109), "2026-06-01"), sources: [by(109).id] };

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ag-reg").innerHTML = `<div class="tablewrap"><table class="ag-t"><tr><th>Trial ID</th><th>Drug</th><th>Condition</th><th>Sponsor</th><th>Phase</th><th>Status at ${AS_OF}</th><th>Enrolment</th><th>Primary completion</th></tr>${REG.map((r) => `<tr><td class="mono">${r.id}</td><td>${r.drug}</td><td>${r.cond}</td><td>${r.sponsor}</td><td>${r.phase}</td><td>${status(r)}<div class="note">${r.hist.map(([d, s]) => `${d} ${s}`).join(" → ")}</div></td><td class="mono">${r.enr} <span class="note">${r.type.toLowerCase()}</span></td><td class="mono">${r.pc}</td></tr>`).join("")}</table></div>`;
    ReleaseScorer.mount({
      mount: "ag-scorer", slug: "argon-trial-answers", cases: CASES, fields: FIELDS,
      releases: { "Answer engine v1 (synthetic)": R1, "Answer engine v2 (synthetic)": R2 },
      renderInput: (c) => `<b>${esc(c.title)}</b>`,
      criticalLabel: "Wrong answers", criticalNote: "Questions where the phase, status, enrolment or date itself is wrong, whatever the source.",
    });
  });
})();
