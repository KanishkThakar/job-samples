/* Evidence mapping test set (demo). Twelve real-style school documents, the standards each one should map to under two
   frameworks, a coverage rule (only approved, in-date documents count as evidence) and a scorer that checks any release
   for wrong mappings, missed standards and gaps reported as covered. The school, the documents and both frameworks
   (Zentaro Quality Standards, Pellquist Learning Framework) are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const AS_OF = "2026-12-01";
  const STANDARDS = [
    ["ZQS 1.1", "Curriculum planning"], ["ZQS 1.2", "Assessment and feedback"], ["ZQS 2.1", "Safeguarding and child protection"],
    ["ZQS 2.2", "Student wellbeing"], ["ZQS 3.1", "Governance and leadership"], ["ZQS 3.2", "Staff professional learning"],
    ["ZQS 4.1", "Family and community engagement"],
    ["PLF A1", "Learning design"], ["PLF A2", "Assessment for learning"], ["PLF B1", "Safe learning environment"],
    ["PLF B2", "Inclusion and learning support"], ["PLF C1", "Strategic leadership"], ["PLF C2", "Staff growth"],
  ].map(([id, name]) => ({ id, name, fw: id.slice(0, 3) }));
  const FW = { ZQS: "Zentaro Quality Standards (invented)", PLF: "Pellquist Learning Framework (invented)" };
  // status: approved | draft. reviewDue: policies only; a policy past its review date no longer counts as evidence.
  const D = (id, type, title, date, status, reviewDue, text, gold, why) => ({ id, type, title, date, status, reviewDue, text, gold, why });
  const DOCS = [
    D("D1", "Lesson plan", "Grade 7 science unit plan: forces and motion", "2026-09-02", "approved", null, "Objectives tied to the Grade 7 scope and sequence. Week 2 formative quiz; students get written feedback and redo one question.", ["ZQS 1.1", "ZQS 1.2", "PLF A1", "PLF A2"]),
    D("D2", "Lesson plan", "Grade 4 literacy: reading groups", "2026-10-06", "approved", null, "Three reading groups by current reading level, shared text, guided questions, independent reading to close.", ["ZQS 1.1", "PLF A1"], "Grouping by reading level is planning, not a learning support plan."),
    D("D3", "Policy", "Child protection policy", "2025-08-20", "approved", "2027-08-31", "Designated lead, reporting steps, record keeping, annual staff training on recognising and reporting concerns.", ["ZQS 2.1", "PLF B1"]),
    D("D4", "Meeting notes", "Whole-staff meeting, 14 Sep", "2026-09-14", "approved", null, "Agenda: new reporting tool demo; timetable changes for Grade 9; the inclusion review is postponed to next term.", [], "Mentions inclusion only to say the review was postponed. It is not evidence for any standard."),
    D("D5", "Policy", "Student wellbeing policy v0.3", "2026-11-10", "draft", "2028-11-30", "Draft: counsellor referral route, check-in surveys each term, peer mentoring. Not yet approved by the board.", ["ZQS 2.2", "PLF B1"], "Right mapping, but a draft does not count as evidence."),
    D("D6", "Policy", "Assessment and reporting policy", "2025-03-12", "approved", "2027-03-31", "Balance of formative and summative tasks, feedback within ten school days, moderation of shared tasks.", ["ZQS 1.2", "PLF A2"]),
    D("D7", "Meeting notes", "Board minutes, 2 Oct", "2026-10-02", "approved", null, "Approved the three-year strategic plan. Reviewed the budget. Noted receipt of the termly safeguarding report.", ["ZQS 3.1", "PLF C1"], "Noting that a report was received is oversight, not safeguarding practice."),
    D("D8", "Log", "Professional learning log 2026", "2026-11-28", "approved", null, "Workshops attended per teacher, two coaching cycles per term, peer observation notes.", ["ZQS 3.2", "PLF C2"]),
    D("D9", "Policy", "Parent communication policy", "2021-06-15", "approved", "2024-06-30", "Termly newsletters, parent conferences twice a year, response time for parent emails.", ["ZQS 4.1"], "Right mapping, but the policy passed its review date in 2024."),
    D("D10", "Meeting notes", "Maths department meeting, 5 Nov", "2026-11-05", "approved", null, "Moderated Grade 9 test marking in pairs, agreed a shared rubric for the next unit test.", ["ZQS 1.2", "PLF A2"]),
    D("D11", "Lesson plan", "Grade 9 PE: gymnastics", "2026-10-20", "approved", null, "Warm-up, vault progressions, equipment safety check and spotting rules before every session.", ["ZQS 1.1", "PLF A1", "PLF B1"], "Equipment safety is a safe environment, not safeguarding and child protection."),
    D("D12", "Meeting notes", "Leadership team minutes, 20 Nov", "2026-11-20", "approved", null, "Approved the staff professional learning plan for next year. Termly review of progress on strategic goals.", ["ZQS 3.1", "ZQS 3.2", "PLF C1", "PLF C2"]),
  ];
  const counts = (d) => d.status === "approved" && !(d.reviewDue && d.reviewDue < AS_OF);
  // Coverage from a set of mappings. strict = apply the evidence rule; otherwise any mapped document counts.
  function coverage(mappings, strict) {
    const out = {};
    for (const s of STANDARDS) out[s.id] = DOCS.some((d) => (mappings[d.id] || []).includes(s.id) && (!strict || counts(d))) ? "covered" : "gap";
    return out;
  }
  const GOLD_MAP = Object.fromEntries(DOCS.map((d) => [d.id, d.gold]));
  const GOLD_COV = coverage(GOLD_MAP, true);
  // Two synthetic releases. v1 maps by keyword and ignores document status. v2 applies the evidence rule but has new mapping errors.
  const edit = (base, ch) => { const m = JSON.parse(JSON.stringify(base)); for (const [doc, add, drop] of ch) { m[doc] = m[doc].filter((x) => !(drop || []).includes(x)).concat(add || []); } return m; };
  const V1 = edit(GOLD_MAP, [["D4", ["PLF B2"]], ["D7", ["ZQS 2.1"]], ["D11", ["ZQS 2.1"]], ["D10", [], ["PLF A2"]], ["D12", [], ["ZQS 3.2"]]]);
  const V2 = edit(GOLD_MAP, [["D11", ["ZQS 2.1"]], ["D2", ["PLF B2"]], ["D8", [], ["PLF C2"]], ["D12", [], ["PLF C2"]]]);
  const RELEASES = {
    "Mapper v1 (synthetic)": { mappings: V1, coverage: coverage(V1, false) },
    "Mapper v2 (synthetic)": { mappings: V2, coverage: coverage(V2, true) },
  };
  function score(rel) {
    const map = rel.mappings || {}, cov = rel.coverage || {};
    const known = new Set(STANDARDS.map((s) => s.id));
    const docs = DOCS.map((d) => { const got = (map[d.id] || []).map(String); return { d, ok: got.filter((x) => d.gold.includes(x)), wrong: got.filter((x) => !d.gold.includes(x)), missed: d.gold.filter((x) => !got.includes(x)), unknown: got.filter((x) => !known.has(x)) }; });
    const stds = STANDARDS.map((s) => { const g = GOLD_COV[s.id], r = String(cov[s.id] || "missing").toLowerCase();
      return { s, g, r, kind: g === r ? "ok" : g === "gap" && r === "covered" ? "gapAsCovered" : g === "covered" && r === "gap" ? "coveredAsGap" : "noAnswer",
        goldEv: DOCS.filter((d) => d.gold.includes(s.id)), relEv: DOCS.filter((d) => (map[d.id] || []).includes(s.id)) }; });
    const sum = (k) => docs.reduce((a, x) => a + x[k].length, 0);
    return { docs, stds, ok: sum("ok"), wrong: sum("wrong"), missed: sum("missed"), gold: DOCS.reduce((a, d) => a + d.gold.length, 0),
      gapAsCovered: stds.filter((x) => x.kind === "gapAsCovered"), coveredAsGap: stds.filter((x) => x.kind === "coveredAsGap"), noAnswer: stds.filter((x) => x.kind === "noAnswer") };
  }
  const evTxt = (d) => `${d.id}${counts(d) ? "" : d.status === "draft" ? " (draft)" : " (past review date)"}`;
  function render(s) {
    const n = (v, bad) => `<div class="stat" style="color:${v ? (bad ? "var(--bad)" : "var(--warn)") : "var(--good)"}">${v}</div>`;
    const stdRow = (x) => `<tr><td class="mono">${x.s.id}</td><td>${esc(x.s.name)}</td><td>${x.g === "covered" ? '<span class="pill good">covered</span>' : '<span class="pill warn">gap</span>'}</td>
      <td>${x.kind === "ok" ? `<span class="pill good">${x.r}</span>` : x.kind === "gapAsCovered" ? '<span class="pill bad">says covered</span>' : x.kind === "coveredAsGap" ? '<span class="pill bad">says gap</span>' : '<span class="pill bad">no answer</span>'}</td>
      <td class="small">${x.goldEv.length ? x.goldEv.map(evTxt).join(", ") : "none"}</td><td class="small">${x.relEv.length ? x.relEv.map((d) => (x.goldEv.includes(d) ? evTxt(d) : `<span class="diff-del">${evTxt(d)}</span>`)).join(", ") : "none"}</td></tr>`;
    const docRow = (x) => `<tr><td><b class="mono">${x.d.id}</b> ${esc(x.d.title)}</td><td class="small">${x.ok.map(esc).join(", ") || '<span class="note">none</span>'}</td>
      <td class="small">${x.wrong.map((w) => `<span class="diff-del">${esc(w)}</span>`).join(" ")}${x.missed.map((w) => ` <span class="diff-add">missed ${esc(w)}</span>`).join("")}${(x.wrong.length || x.missed.length) && x.d.why ? `<div class="note">${esc(x.d.why)}</div>` : ""}</td></tr>`;
    return `<div class="grid3" style="margin-top:14px">
      <div class="card"><div class="label">Gaps reported as covered</div>${n(s.gapAsCovered.length, true)}<div class="note">${s.gapAsCovered.length ? s.gapAsCovered.map((x) => x.s.id).join(", ") : "None. Every true gap is reported."}</div></div>
      <div class="card"><div class="label">Wrong mappings</div>${n(s.wrong, true)}<div class="note">${s.ok} of ${s.gold} expected mappings found</div></div>
      <div class="card"><div class="label">Missed standards</div>${n(s.missed)}<div class="note">${s.coveredAsGap.length} covered standard${s.coveredAsGap.length === 1 ? "" : "s"} reported as a gap${s.noAnswer.length ? ` · ${s.noAnswer.length} with no coverage answer` : ""}</div></div></div>
      <div class="label" style="margin-top:18px">Coverage by standard (as of ${AS_OF})</div>
      <div class="tablewrap"><table><tr><th>Standard</th><th></th><th>Truth</th><th>Release</th><th>Evidence that should map</th><th>Evidence the release mapped</th></tr>${s.stds.map(stdRow).join("")}</table></div>
      <div class="label" style="margin-top:18px">Mappings by document</div>
      <div class="tablewrap"><table><tr><th>Document</th><th>Right</th><th>Wrong (red) and missed (green)</th></tr>${s.docs.map(docRow).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("nv-docs").innerHTML = `<p class="small">Evidence rule: a standard is covered when at least one approved document maps to it and, for policies, the review date is after ${AS_OF}. Drafts and policies past review do not count.</p>` +
      DOCS.map((d) => `<div class="case"><div class="meta">${d.id} · ${esc(d.type)} · ${d.date} · ${d.status === "draft" ? '<span class="pill warn">draft</span>' : "approved"}${d.reviewDue ? ` · review due ${d.reviewDue}${d.reviewDue < AS_OF ? ' <span class="pill bad">past review</span>' : ""}` : ""}</div><b>${esc(d.title)}</b><div class="small">${esc(d.text)}</div><div class="meta" style="margin-top:4px">Should map to: ${d.gold.length ? d.gold.join(", ") : "nothing"}</div></div>`).join("") +
      `<div class="tablewrap" style="margin-top:10px"><table><tr><th>Framework</th><th>Standards</th></tr>${Object.entries(FW).map(([k, v]) => `<tr><td>${esc(v)}</td><td class="small">${STANDARDS.filter((s) => s.fw === k).map((s) => `<span class="mono">${s.id}</span> ${esc(s.name)}`).join(" · ")}</td></tr>`).join("")}</table></div>`;
    const tabs = document.getElementById("nv-tabs"), ta = document.getElementById("nv-ta"), out = document.getElementById("nv-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const drawTabs = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join(""); };
    const run = () => { let rel; try { rel = JSON.parse(ta.value); if (!rel || typeof rel !== "object" || !rel.mappings) throw new Error('expected {"mappings": {...}, "coverage": {...}}'); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; } out.innerHTML = render(score(rel)); };
    const pick = (n) => { cur = n; ta.value = JSON.stringify(RELEASES[n], null, 1); drawTabs(); run(); };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (b) pick(b.dataset.n); };
    document.getElementById("nv-go").onclick = run;
    pick(cur);
  });
})();
