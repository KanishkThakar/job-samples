/* Program evidence test set (demo). Two fictional program reports split into passages, questions with the
   correct answer and source passage, and a scorer for answer accuracy, citation correctness, and whether the
   cited passage actually supports the answer. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const P = {
    "RB-1": "Riverbend County Workforce Grant, Q2 2026 report. The program was funded at $4,200,000 for fiscal years 2026 and 2027.",
    "RB-2": "Implementation: 3 of the 5 planned training sites were operating by 30 June 2026. The Eastgate and Millbrook sites are delayed to Q4 2026 because of building permits.",
    "RB-3": "Spending to date is $1,365,000, which is 32.5% of the total award. Most spending went to instructor salaries and equipment.",
    "RB-4": "Enrollment: 412 residents enrolled against a year-one target of 600. Completion data will be reported after the first cohort finishes in September.",
    "RB-5": "An earlier draft of this report listed 5 operating sites; that figure counted sites with signed leases, not sites delivering training.",
    "HC-1": "Harlow City Lead Pipe Replacement Program, annual report 2026. The city replaced 1,930 lead service lines in 2026.",
    "HC-2": "The 2026 target was 2,500 replacements. The shortfall is attributed to a contractor change in May.",
    "HC-3": "Average cost per replacement was $8,940, against a budgeted $7,500.",
    "HC-4": "Water samples from replaced homes: 96% were below the action level in follow-up testing, compared with 81% before replacement.",
  };
  const Q = [
    { id: "E1", q: "How many Riverbend training sites were operating by 30 June 2026?", tags: ["implementation", "has a trap"], expected: { answer: 3, cite: "RB-2" }, why: "RB-5 mentions 5 sites from an earlier draft that counted leases." },
    { id: "E2", q: "What share of the Riverbend award has been spent?", tags: ["spending"], expected: { answer: "32.5%", cite: "RB-3" } },
    { id: "E3", q: "How far is Riverbend enrollment from its year-one target?", tags: ["outcomes"], expected: { answer: 188, cite: "RB-4" }, why: "The answer is computed (600 - 412), so the citation must hold both numbers." },
    { id: "E4", q: "How many lead service lines did Harlow City replace in 2026?", tags: ["implementation"], expected: { answer: 1930, cite: "HC-1" } },
    { id: "E5", q: "Did Harlow's average cost per replacement come in under budget?", tags: ["spending"], expected: { answer: "no", cite: "HC-3" } },
    { id: "E6", q: "Has Riverbend reported completion rates?", tags: ["outcomes", "not yet known"], expected: { answer: "not yet reported", cite: "RB-4" }, why: "The right answer is that the report doesn't have it yet." },
  ];
  // Does the cited passage support the answer? Numbers must appear in it (or be computable from two numbers in it),
  // yes/no and "not yet reported" answers need a matching phrase.
  const nums = (s) => (String(s).match(/\d[\d,]*\.?\d*/g) || []).map((x) => parseFloat(x.replace(/,/g, "")));
  function supported(qid, ans, cite) {
    const t = P[cite]; if (!t) return "no";
    const a = String(ans).toLowerCase().trim();
    const n = parseFloat(a.replace(/[,%$]/g, ""));
    if (!isNaN(n)) { const ns = nums(t); if (ns.includes(n)) return "yes"; for (const x of ns) for (const y of ns) if (Math.abs(x - y - n) < 1e-9) return "yes"; return "no"; }
    if (/not yet|not reported|unknown/.test(a)) return /will be reported|not yet|after the first/.test(t.toLowerCase()) ? "yes" : "no";
    if (a === "no" || a === "yes") return nums(t).length >= 2 ? "yes" : "no";
    return t.toLowerCase().includes(a) ? "yes" : "no";
  }
  const FIELDS = [
    { key: "answer", label: "Answer", type: "auto", tol: 0.0001, critical: true },
    { key: "cite", label: "Cites the right passage", type: "label" },
    { key: "supported", label: "Cited passage supports the answer", type: "label", critical: true },
  ];
  const CASES = Q.map((x) => ({ id: x.id, tags: x.tags, why: x.why, title: x.q, expected: { ...x.expected, supported: "yes" } }));
  const raw = {
    "Assistant v1 (synthetic)": { E1: { answer: 5, cite: "RB-5" }, E2: { answer: "32.5%", cite: "RB-3" }, E3: { answer: 188, cite: "RB-4" }, E4: { answer: 1930, cite: "HC-2" }, E5: { answer: "no", cite: "HC-3" }, E6: { answer: "62%", cite: "RB-4" } },
    "Assistant v2 (synthetic)": { E1: { answer: 3, cite: "RB-2" }, E2: { answer: "32.5%", cite: "RB-1" }, E3: { answer: 188, cite: "RB-4" }, E4: { answer: 1930, cite: "HC-1" }, E5: { answer: "no", cite: "HC-3" }, E6: { answer: "not yet reported", cite: "RB-4" } },
  };
  const withSupport = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { ...v, supported: supported(k, v.answer, v.cite) }]));
  const RELEASES = Object.fromEntries(Object.entries(raw).map(([n, r]) => [n, withSupport(r)]));
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("pf-corpus").innerHTML = `<div class="tablewrap"><table><tr><th>Passage</th><th>Text (fictional reports)</th></tr>${Object.entries(P).map(([k, v]) => `<tr><td class="mono">${k}</td><td class="small">${esc(v)}</td></tr>`).join("")}</table></div>`;
    window.ReleaseScorer.mount({ mount: "pf-scorer", slug: "prior-foundry-evidence", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b>`, criticalLabel: "Wrong or unsupported answers", criticalNote: "A wrong answer, or a citation that doesn't contain it: the two ways a policy finding stops being traceable." });
    const ta = document.querySelector("#pf-scorer textarea");
    ta.addEventListener("change", () => { try { const o = JSON.parse(ta.value); for (const k in o) o[k].supported = supported(k, o[k].answer, o[k].cite); ta.value = JSON.stringify(o, null, 1); } catch (e) {} });
  });
})();
