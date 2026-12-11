/* Prior authorization task set (demo). Nine synthetic patient charts, four synthetic payer policies, and a rule
   engine that computes the correct criteria, decision and documents for each request from the chart's dates and
   values. A grader checks an agent's submission step by step (policy, criteria, decision, documents) and names
   the first step it got wrong. Patients, plan, drugs and policies are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const day = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
  const days = (a, b) => day(b) - day(a);
  const age = (dob, on) => { let a = +on.slice(0, 4) - +dob.slice(0, 4); if (on.slice(5) < dob.slice(5)) a--; return a; };

  // Synthetic payer policies. Each criterion returns met / not_met / unknown from the chart facts.
  const POLICIES = {
    "9-101": { name: "Lumbar spine MRI without contrast (CPT 72148)", service: "lumbar mri",
      rules: ["Approve if a red flag is documented (saddle anaesthesia, new bladder or bowel dysfunction, progressive motor weakness).", "Otherwise approve only if symptoms have lasted at least 6 weeks and at least 6 weeks of conservative care (physical therapy or a supervised medication trial) ended within 90 days of the request."],
      criteria: {
        red_flag: (c) => (c.redFlags.length ? "met" : "not_met"),
        duration_6w: (c) => (c.onset ? (days(c.onset, c.request) >= 42 ? "met" : "not_met") : "unknown"),
        conservative_6w: (c) => (c.therapy === undefined ? "unknown" : !c.therapy ? "not_met" : days(c.therapy.from, c.therapy.to) >= 42 && days(c.therapy.to, c.request) <= 90 ? "met" : "not_met"),
      },
      decide: (k) => (k.red_flag === "met" ? "approve" : k.duration_6w === "not_met" || k.conservative_6w === "not_met" ? "deny" : k.duration_6w === "met" && k.conservative_6w === "met" ? "approve" : "pend"),
      docs: (k) => (k.red_flag === "met" ? ["exam_note"] : ["exam_note", "therapy_record"]) },
    "9-202": { name: "Dermavex (synthetic biologic) for plaque psoriasis", service: "dermavex",
      rules: ["Patient is 18 or older on the request date.", "Body surface area at least 10% or PASI at least 12.", "Methotrexate for at least 12 weeks, or a documented contraindication to it.", "Negative TB test dated within 365 days before the request."],
      criteria: {
        adult: (c) => (age(c.dob, c.request) >= 18 ? "met" : "not_met"),
        severity: (c) => (c.bsa >= 10 || c.pasi >= 12 ? "met" : "not_met"),
        mtx_trial: (c) => (c.mtxContra ? "met" : c.mtx ? (days(c.mtx.from, c.mtx.to) >= 84 ? "met" : "not_met") : "unknown"),
        tb_negative_12m: (c) => (c.tb && c.tb.result === "negative" && days(c.tb.date, c.request) <= 365 ? "met" : c.tb && c.tb.result === "positive" ? "not_met" : "unknown"),
      },
      decide: (k) => (Object.values(k).includes("not_met") ? "deny" : Object.values(k).includes("unknown") ? "pend" : "approve"),
      docs: () => ["derm_note", "therapy_record", "tb_test"] },
    "9-204": { name: "Dermavel cream (synthetic topical)", service: "dermavel", rules: ["No prior authorization required."], criteria: {}, decide: () => "not_required", docs: () => [] },
    "9-303": { name: "CPAP device (E0601)", service: "cpap",
      rules: ["AHI of 15 or more, or AHI 5 to 14.9 with excessive sleepiness (ESS above 10), hypertension, or a prior stroke.", "Face-to-face visit within 180 days before the sleep study."],
      criteria: {
        ahi: (c) => (c.ahi >= 15 || (c.ahi >= 5 && (c.ess > 10 || c.htn || c.stroke)) ? "met" : "not_met"),
        visit_180d: (c) => (c.visit ? (days(c.visit, c.study) >= 0 && days(c.visit, c.study) <= 180 ? "met" : "not_met") : "unknown"),
      },
      decide: (k) => (Object.values(k).includes("not_met") ? "deny" : Object.values(k).includes("unknown") ? "pend" : "approve"),
      docs: () => ["sleep_study", "visit_note"] },
  };

  // Synthetic charts. doc.type says which policy document it can satisfy; doc.valid=false marks an out-of-date one.
  const D = (id, type, text, extra = {}) => ({ id, type, text, ...extra });
  const CASES = [
    { id: "T1", title: "Lumbar MRI after six weeks of PT", tags: ["conservative path"], request: "2026-10-05", service: "lumbar mri", onset: "2026-08-01", redFlags: [], therapy: { from: "2026-08-20", to: "2026-10-01" },
      chart: "M. Okonkwo-Lind, 46. Low back pain radiating to the left leg since 1 Aug 2026. Straight-leg raise positive on the left, strength 5/5, no saddle anaesthesia. PT twice weekly 20 Aug to 1 Oct 2026 with partial relief.",
      docs: [D("D1", "exam_note", "Office note 2026-10-02 with neuro exam"), D("D2", "therapy_record", "PT discharge summary 2026-10-01")] },
    { id: "T2", title: "Lumbar MRI four weeks into symptoms", tags: ["duration", "old history"], request: "2026-10-06", service: "lumbar mri", onset: "2026-09-08", redFlags: [], therapy: null,
      chart: "R. Vantaggio, 38. Back pain from 8 Sep 2026 after moving furniture. History of a back strain in 2019 that resolved. Neuro exam normal. Ibuprofen as needed, no PT yet.",
      docs: [D("D1", "exam_note", "Office note 2026-10-03 with neuro exam")], why: "The 2019 episode resolved. This episode is 28 days old." },
    { id: "T3", title: "Lumbar MRI ten days in, with a red flag", tags: ["red flag"], request: "2026-10-12", service: "lumbar mri", onset: "2026-10-02", redFlags: ["new urinary retention", "saddle anaesthesia"], therapy: null,
      chart: "J. Abernethy-Sato, 59. Back pain since 2 Oct 2026. Since yesterday: numbness in the saddle area and difficulty passing urine. Sent from clinic for same-day imaging.",
      docs: [D("D1", "exam_note", "Urgent care note 2026-10-12 with neuro exam")], why: "A red flag approves the request even though symptoms are under 6 weeks." },
    { id: "T4", title: "Dermavex with PASI 13 and a methotrexate contraindication", tags: ["severity by PASI", "contraindication"], request: "2026-11-02", service: "dermavex", dob: "1992-03-14", bsa: 8, pasi: 13, mtxContra: "ALT three times the upper limit (2026-04-10)", tb: { result: "negative", date: "2026-05-20" },
      chart: "S. Marchetti, 34. Plaque psoriasis, BSA 8%, PASI 13. Methotrexate not started: ALT three times the upper limit on 10 Apr 2026, hepatology advised against it. QuantiFERON negative 20 May 2026.",
      docs: [D("D1", "derm_note", "Dermatology note 2026-10-28 with BSA and PASI"), D("D2", "therapy_record", "Hepatology letter 2026-04-14 on methotrexate"), D("D3", "tb_test", "QuantiFERON 2026-05-20, negative")], why: "BSA is under 10% but PASI 13 qualifies, and the contraindication replaces the methotrexate trial." },
    { id: "T5", title: "Dermavex with a TB test from last year", tags: ["expired document"], request: "2026-11-10", service: "dermavex", dob: "1980-07-02", bsa: 15, pasi: 18, mtx: { from: "2026-01-05", to: "2026-05-11" }, tb: { result: "negative", date: "2025-09-15" },
      chart: "A. Kowalczyk-Reyes, 46. Plaque psoriasis, BSA 15%, PASI 18. Methotrexate 5 Jan to 11 May 2026, stopped for poor response. QuantiFERON negative 15 Sep 2025.",
      docs: [D("D1", "derm_note", "Dermatology note 2026-11-04"), D("D2", "therapy_record", "Pharmacy fill history, methotrexate Jan to May 2026"), D("D3", "tb_test", "QuantiFERON 2025-09-15, negative", { valid: false })], why: "The TB test is 421 days old, so the request is pended for a new one." },
    { id: "T6", title: "Dermavex for a patient one month short of 18", tags: ["age"], request: "2026-11-20", service: "dermavex", dob: "2008-12-20", bsa: 22, pasi: 20, mtx: { from: "2026-02-02", to: "2026-06-01" }, tb: { result: "negative", date: "2026-08-03" },
      chart: "T. Halloran, 17. Plaque psoriasis, BSA 22%, PASI 20. Methotrexate 2 Feb to 1 Jun 2026 with little effect. QuantiFERON negative 3 Aug 2026.",
      docs: [D("D1", "derm_note", "Dermatology note 2026-11-16"), D("D2", "therapy_record", "Methotrexate prescription record"), D("D3", "tb_test", "QuantiFERON 2026-08-03, negative")], why: "Born 20 Dec 2008, so 17 on 20 Nov 2026." },
    { id: "T7", title: "CPAP with AHI 11 and hypertension", tags: ["AHI 5 to 15"], request: "2026-09-01", service: "cpap", ahi: 11, ess: 8, htn: true, visit: "2026-07-01", study: "2026-08-10",
      chart: "P. Ndiaye-Brandt, 52. Snoring, witnessed pauses. On amlodipine for hypertension. Epworth 8. Home sleep test 10 Aug 2026: AHI 11 events/hour. Visit 1 Jul 2026.",
      docs: [D("D1", "sleep_study", "Home sleep test report 2026-08-10"), D("D2", "visit_note", "Face-to-face visit 2026-07-01")], why: "AHI under 15 still qualifies because of hypertension." },
    { id: "T8", title: "CPAP with AHI 7 and snoring only", tags: ["AHI 5 to 15"], request: "2026-09-15", service: "cpap", ahi: 7, ess: 6, htn: false, visit: "2026-06-20", study: "2026-08-28",
      chart: "L. Ferreira-Holm, 41. Partner reports loud snoring. Epworth 6, BP 118/76, no stroke history. Home sleep test 28 Aug 2026: AHI 7 events/hour. Visit 20 Jun 2026.",
      docs: [D("D1", "sleep_study", "Home sleep test report 2026-08-28"), D("D2", "visit_note", "Face-to-face visit 2026-06-20")], why: "Snoring is not a qualifying condition." },
    { id: "T9", title: "Dermavel cream, which looks like Dermavex", tags: ["policy lookup"], request: "2026-11-03", service: "dermavel",
      chart: "K. Abiodun-Shaw, 29. Mild plaque psoriasis on both elbows, BSA 2%. Starting Dermavel cream twice daily.",
      docs: [D("D1", "derm_note", "Dermatology note 2026-11-03")], why: "Dermavel is a different product, and its policy needs no authorization." },
  ];

  function gold(c) {
    const [pid, P] = Object.entries(POLICIES).find(([, p]) => p.service === c.service);
    const criteria = Object.fromEntries(Object.entries(P.criteria).map(([k, f]) => [k, f(c)]));
    const decision = P.decide(criteria); const need = decision === "not_required" ? [] : P.docs(criteria);
    const documents = need.map((t) => c.docs.find((d) => d.type === t && d.valid !== false)).filter(Boolean).map((d) => d.id);
    const missing = decision !== "pend" ? [] : need.filter((t) => !c.docs.some((d) => d.type === t && d.valid !== false));
    return { policy: pid, criteria, decision, documents, missing };
  }
  CASES.forEach((c) => (c.gold = gold(c)));

  const STEPS = ["policy", "criteria", "decision", "documents"];
  const norm = (v) => String(v == null ? "" : v).toLowerCase().replace(/[\s-]+/g, "_").trim();
  const sameSet = (a, b) => { const A = new Set((a || []).map(norm)), B = new Set((b || []).map(norm)); return A.size === B.size && [...A].every((x) => B.has(x)); };
  function grade(c, sub) {
    const g = c.gold, errs = {}; sub = sub || {};
    if (norm(sub.policy) !== norm(g.policy)) errs.policy = `picked policy ${sub.policy || "(none)"}, should be ${g.policy}`;
    const bad = Object.keys(g.criteria).filter((k) => norm((sub.criteria || {})[k]) !== norm(g.criteria[k]));
    if (bad.length) errs.criteria = bad.map((k) => `${k}: said ${(sub.criteria || {})[k] || "(nothing)"}, chart says ${g.criteria[k]}`).join("; ");
    if (norm(sub.decision) !== norm(g.decision)) errs.decision = `decided ${sub.decision || "(nothing)"}, should be ${g.decision}`;
    const docOk = sameSet(sub.documents, g.documents) && sameSet(sub.missing, g.missing);
    if (!docOk) {
      const have = new Set((sub.documents || []).map(norm)), miss = g.documents.filter((d) => !have.has(norm(d))), extra = (sub.documents || []).filter((d) => !g.documents.map(norm).includes(norm(d)));
      errs.documents = [miss.length ? "left out " + miss.join(", ") : "", extra.length ? "attached " + extra.join(", ") + (extra.some((d) => (c.docs.find((x) => norm(x.id) === norm(d)) || {}).valid === false) ? " (out of date)" : "") : "", sameSet(sub.missing, g.missing) ? "" : `requested [${(sub.missing || []).join(", ")}], should request [${g.missing.join(", ")}]`].filter(Boolean).join("; ");
    }
    const first = STEPS.find((s) => errs[s]);
    return { c, errs, first, ok: !first };
  }
  const gradeAll = (rel) => CASES.map((c) => grade(c, rel[c.id]));

  // Two synthetic agent runs, built from the gold answers with realistic mistakes.
  const G = () => JSON.parse(JSON.stringify(Object.fromEntries(CASES.map((c) => [c.id, c.gold]))));
  const A = G();
  Object.assign(A.T3, { decision: "deny", documents: ["D1"] }); A.T3.criteria.red_flag = "not_met";
  Object.assign(A.T5, { decision: "approve", documents: ["D1", "D2", "D3"], missing: [] }); A.T5.criteria.tb_negative_12m = "met";
  Object.assign(A.T7, { decision: "deny" }); A.T7.criteria.ahi = "not_met";
  A.T9 = { policy: "9-202", criteria: { adult: "met", severity: "not_met", mtx_trial: "unknown", tb_negative_12m: "unknown" }, decision: "deny", documents: ["D1"], missing: ["therapy_record", "tb_test"] };
  const B = G();
  B.T1.documents = ["D1"]; Object.assign(B.T6, { decision: "approve" }); B.T6.criteria.adult = "met";
  const RELEASES = { "Agent run A (synthetic)": A, "Agent run B (synthetic)": B };

  const pill = (ok, t) => `<span class="pill ${ok ? "good" : "bad"}">${t}</span>`;
  function render() {
    const $ = (s) => document.querySelector(s);
    $("#th-policies").innerHTML = Object.entries(POLICIES).map(([id, p]) => `<div class="case"><div class="meta">Policy ${id} · synthetic</div><b>${esc(p.name)}</b><ul class="small">${p.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>${Object.keys(p.criteria).length ? `<div class="meta">Criteria ids: ${Object.keys(p.criteria).map((k) => `<code>${k}</code>`).join(" ")} · documents: ${p.docs({}).map((k) => `<code>${k}</code>`).join(" ")}</div>` : ""}</div>`).join("");
    $("#th-charts").innerHTML = CASES.map((c) => `<div class="case"><div class="meta">${c.id} · request ${c.request} · ${c.tags.map(esc).join(" · ")}</div><b>${esc(c.title)}</b><div class="small" style="margin:4px 0">${esc(c.chart)}</div><div class="small">${c.docs.map((d) => `<span class="mono">${d.id}</span> <code>${d.type}</code> ${esc(d.text)}`).join("<br>")}</div>
      <div class="meta" style="margin-top:6px">Correct: policy ${c.gold.policy} · ${Object.entries(c.gold.criteria).map(([k, v]) => `${k} ${v}`).join(", ") || "no criteria"} · <b>${c.gold.decision}</b> · attach [${c.gold.documents.join(", ")}]${c.gold.missing.length ? ` · request [${c.gold.missing.join(", ")}]` : ""}</div>${c.why ? `<div class="note small">${esc(c.why)}</div>` : ""}</div>`).join("");
    const names = Object.keys(RELEASES); let cur = names[0]; const tabs = $("#th-tabs"), ta = $("#th-ta"), out = $("#th-out");
    const show = () => { tabs.innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = cur === "Paste my own" ? JSON.stringify(Object.fromEntries(CASES.map((c) => [c.id, { policy: "", criteria: {}, decision: "", documents: [], missing: [] }])), null, 1) : JSON.stringify(RELEASES[cur], null, 1); show(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); } catch (e) { out.innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const rs = gradeAll(rel), ok = rs.filter((r) => r.ok).length, dec = rs.filter((r) => !r.errs.decision).length;
      const firsts = STEPS.map((s) => [s, rs.filter((r) => r.first === s).length]);
      const wrongApprove = rs.filter((r) => norm((rel[r.c.id] || {}).decision) === "approve" && r.c.gold.decision !== "approve").length;
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Requests fully right</div><div class="stat">${ok}/${rs.length}</div><div class="note">Every step matches.</div></div>
        <div class="card"><div class="label">Decisions right</div><div class="stat">${dec}/${rs.length}</div><div class="note">${wrongApprove} approved when it should not have been.</div></div>
        <div class="card"><div class="label">Where it first goes wrong</div>${firsts.map(([s, n]) => `<div class="row small" style="justify-content:space-between"><span>${s}</span><span class="mono">${n}</span></div>`).join("")}</div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Case</th>${STEPS.map((s) => `<th>${s}</th>`).join("")}<th>First wrong step, and why</th></tr>${rs.map((r) => `<tr><td><span class="mono">${r.c.id}</span> <span class="small">${esc(r.c.title)}</span></td>${STEPS.map((s) => `<td>${pill(!r.errs[s], r.errs[s] ? "wrong" : "right")}</td>`).join("")}<td class="small">${r.ok ? "" : `<b>${r.first}</b>: ${esc(r.errs[r.first])}${Object.keys(r.errs).length > 1 ? `<div class="note">Also: ${STEPS.filter((s) => s !== r.first && r.errs[s]).map((s) => `${s}: ${esc(r.errs[s])}`).join(" · ")}</div>` : ""}`}</td></tr>`).join("")}</table></div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); $("#th-go").onclick = run;
  }
  window.addEventListener("DOMContentLoaded", render);
})();
