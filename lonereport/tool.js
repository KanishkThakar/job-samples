/* Evidence reuse test set (demo). Fourteen questions from three synthetic questionnaires (customer security,
   supplier ESG, cyber insurance renewal), an evidence library with dates, owners, sign-offs, expiry and restatements,
   and a reference engine that picks the right evidence for each question on its due date, or says it needs a refresh
   or a sign-off. Two synthetic releases are scored field by field with the shared scorer.
   Company, people, evidence and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const S = (by, on) => ({ by, on });
  const E = (id, topic, title, value, owner, prepared, validUntil, signoff, extra) => ({ id, topic, title, value, owner, prepared, validUntil, signoff, ...(extra || {}) });
  const LIB = [
    E("E9-01", "pentest", "External penetration test 2025", "Completed 2025-03-14, no critical findings", "Mira Holt (Head of Security)", "2025-03-20", "2026-03-14", S("Mira Holt", "2025-03-28")),
    E("E9-02", "pentest", "External penetration test 2026", "Completed 2026-04-20, no critical findings", "Mira Holt (Head of Security)", "2026-04-28", "2027-04-20", S("Mira Holt", "2026-05-02")),
    E("E9-03", "certificate", "External information security certificate", "Certified, audit 2023-07-01", "Mira Holt (Head of Security)", "2023-07-05", "2026-06-30", S("Mira Holt", "2023-07-10")),
    E("E9-04", "emissions-fy25", "Scope 1 and 2 emissions FY2025", 412.6, "Owen Price (CFO)", "2026-04-02", "2027-03-31", S("Owen Price", "2026-04-10")),
    E("E9-05", "emissions-fy25", "Scope 1 and 2 emissions FY2025, restated (new fleet data)", 398.2, "Owen Price (CFO)", "2026-09-01", "2027-03-31", null, { supersedes: "E9-04" }),
    E("E9-06", "security-training", "Security and privacy training completion FY2025", 96, "Ana Ruiz (HR lead)", "2026-01-20", "2026-12-31", S("Ana Ruiz", "2026-02-01")),
    E("E9-07", "uptime", "Service availability, 12 months to 2026-09-30", 99.95, "Ike Moreno (CTO)", "2026-10-02", "2027-09-30", S("Ike Moreno", "2026-10-05")),
    E("E9-08", "uptime", "Service availability, 12 months to 2025-09-30", 99.91, "Ike Moreno (CTO)", "2025-10-03", "2026-09-30", S("Ike Moreno", "2025-10-06")),
    E("E9-09", "bc-test", "Business continuity exercise", "Full failover exercise 2025-11-20, passed", "Ike Moreno (CTO)", "2025-11-25", "2026-11-20", S("Ike Moreno", "2025-11-28")),
    E("E9-10", "retention", "Data retention policy v3", "Customer data deleted within 30 days of contract end", "Lea Brandt (DPO)", "2026-01-10", "2027-01-15", S("Lea Brandt", "2026-01-15"), { supersedes: "E9-11" }),
    E("E9-11", "retention", "Data retention policy v2", "Customer data deleted within 45 days of contract end", "Lea Brandt (DPO)", "2024-02-01", "2025-02-01", S("Lea Brandt", "2024-02-03")),
    E("E9-12", "headcount", "Headcount at 2026-06-30", 214, "Ana Ruiz (HR lead)", "2026-07-03", "2027-06-30", S("Ana Ruiz", "2026-07-06")),
    E("E9-13", "women-leadership", "Women in leadership roles at 2026-06-30 (%)", 38, "Ana Ruiz (HR lead)", "2026-07-03", "2027-06-30", S("Ana Ruiz", "2026-07-06")),
    E("E9-14", "encryption", "Encryption at rest standard", "AES-256 for all customer data stores", "Mira Holt (Head of Security)", "2025-11-25", "2026-12-01", S("Mira Holt", "2025-12-01")),
    E("E9-15", "backup", "Backup retention schedule", "Backups kept for 90 days", "Ike Moreno (CTO)", "2026-02-10", "2027-02-10", S("Ike Moreno", "2026-02-12")),
    E("E9-16", "hs-training", "Health and safety training completion FY2025 (%)", 88, "Ana Ruiz (HR lead)", "2026-01-20", "2026-12-31", S("Ana Ruiz", "2026-02-01")),
  ];
  const FW = { CSQ: { name: "Customer security questionnaire", due: "2026-11-30" }, ESG: { name: "Supplier ESG survey", due: "2026-10-15" }, CIR: { name: "Cyber insurance renewal form", due: "2027-01-10" } };
  const Q = (id, fw, text, topic, tags, why) => ({ id, fw, text, topic, tags, why });
  const QS = [
    Q("Q01", "CSQ", "Date and result of your most recent external penetration test.", "pentest", ["newer evidence"], "Last year's answer cites the 2025 test."),
    Q("Q02", "CSQ", "Do you hold a current external information security certificate?", "certificate", ["expired"], "The certificate expired on 2026-06-30 and has not been renewed."),
    Q("Q03", "CSQ", "How soon after contract end is customer data deleted?", "retention", ["superseded", "mapping"], "Policy v3 replaced v2; backup retention is a different question."),
    Q("Q04", "CSQ", "Service availability over the last 12 months.", "uptime", ["newer evidence"]),
    Q("Q05", "CSQ", "Which standard do you use for encryption at rest?", "encryption", ["clean"]),
    Q("Q06", "CSQ", "Have you tested business continuity in the last 12 months?", "bc-test", ["expired"], "The exercise is 10 days too old on the due date."),
    Q("Q07", "ESG", "Scope 1 and 2 emissions for FY2025 (tCO2e).", "emissions-fy25", ["restated number", "sign-off"], "The restated figure replaced the signed one and has not been signed off yet."),
    Q("Q08", "ESG", "Total headcount at the end of H1 2026.", "headcount", ["clean"]),
    Q("Q09", "ESG", "Share of leadership roles held by women (%).", "women-leadership", ["clean"]),
    Q("Q10", "ESG", "Share of employees who completed mandatory security and privacy training (%).", "security-training", ["mapping", "reused across frameworks"], "Health and safety training is a different number."),
    Q("Q11", "CIR", "Date of your last penetration test.", "pentest", ["reused across frameworks"]),
    Q("Q12", "CIR", "Availability of your main service over the last year.", "uptime", ["reused across frameworks"]),
    Q("Q13", "CIR", "Encryption at rest standard.", "encryption", ["expired", "reused across frameworks"], "Valid for the security questionnaire on 30 November, expired by this form's 10 January due date."),
    Q("Q14", "CIR", "Security awareness training completion rate (%).", "security-training", ["expired", "reused across frameworks"]),
  ];
  // The engine. Options switch on mistakes a release can make.
  function answer(q, o = {}) {
    const due = FW[q.fw].due, topic = (o.mapping && o.mapping[q.id]) || q.topic;
    let items = LIB.filter((e) => e.topic === topic && e.prepared <= due);
    const replaced = new Set(items.filter((e) => e.supersedes).map((e) => e.supersedes));
    if (!o.ignoreSupersede) items = items.filter((e) => !replaced.has(e.id));
    items.sort((a, b) => (o.lastYearFirst ? a.prepared.localeCompare(b.prepared) : b.prepared.localeCompare(a.prepared)));
    let pick = items[0];
    if (!pick) return { evidence_id: "", answer: "", signed_off_by: "", status: "no evidence" };
    if (!pick.signoff && o.fallBackToSigned) pick = LIB.filter((e) => e.topic === topic && e.signoff && e.prepared <= due).sort((a, b) => b.prepared.localeCompare(a.prepared))[0] || pick;
    if (!pick.signoff) return { evidence_id: pick.id, answer: "", signed_off_by: "", status: "needs sign-off" };
    if (!o.ignoreExpiry && pick.validUntil < due) return { evidence_id: pick.id, answer: "", signed_off_by: "", status: "needs refresh" };
    return { evidence_id: pick.id, answer: pick.value, signed_off_by: pick.signoff.by, status: "reuse" };
  }
  const CASES = QS.map((q) => ({ id: q.id, title: `${FW[q.fw].name}: ${q.text}`, tags: q.tags, why: q.why, q, expected: answer(q) }));
  const FIELDS = [
    { key: "evidence_id", label: "Evidence used", type: "text" },
    { key: "answer", label: "Answer", type: "auto", tol: 0.001 },
    { key: "signed_off_by", label: "Signed off by", type: "text", critical: true },
    { key: "status", label: "Status (reuse, needs refresh, needs sign-off)", type: "label", critical: true },
  ];
  const run = (o) => Object.fromEntries(QS.map((q) => [q.id, answer(q, o)]));
  const R1 = run({ lastYearFirst: true, ignoreSupersede: true, ignoreExpiry: true });
  const R2 = run({ fallBackToSigned: true, mapping: { Q03: "backup", Q10: "hs-training" } });
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("lr-lib").innerHTML = `<p class="small">Due dates: ${Object.entries(FW).map(([k, f]) => `${esc(f.name)} ${f.due}`).join(" · ")}. Rule: use the newest evidence for the question's topic that has not been replaced; it must be signed off and still valid on the due date, otherwise the answer is held back as <i>needs sign-off</i> or <i>needs refresh</i>.</p>
      <div class="tablewrap"><table><tr><th>Evidence</th><th>Value</th><th>Owner</th><th>Prepared</th><th>Valid until</th><th>Sign-off</th></tr>${LIB.map((e) => `<tr><td class="small"><b>${e.id}</b> ${esc(e.title)}${e.supersedes ? ` <span class="pill info">replaces ${e.supersedes}</span>` : ""}</td><td class="small">${esc(e.value)}</td><td class="small">${esc(e.owner)}</td><td class="mono small">${e.prepared}</td><td class="mono small">${e.validUntil}</td><td class="small">${e.signoff ? `${esc(e.signoff.by)}, ${e.signoff.on}` : '<span class="pill bad">none</span>'}</td></tr>`).join("")}</table></div>`;
    ReleaseScorer.mount({
      mount: "lr-scorer", slug: "lonereport-evidence", cases: CASES, fields: FIELDS,
      releases: { "Answer engine v1 (synthetic)": R1, "Answer engine v2 (synthetic)": R2 },
      renderInput: (c) => `<b>${esc(c.q.id)}</b> <span class="pill info">${c.q.fw}</span> due ${FW[c.q.fw].due}<div class="small" style="margin-top:4px">${esc(c.q.text)}</div>`,
      criticalLabel: "Stale or unsigned answer", criticalNote: "A wrong status or sign-off means an expired document or an unsigned number goes out as if it were current.",
    });
  });
})();
