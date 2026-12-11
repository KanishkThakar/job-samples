/* Product knowledge test set (demo). Synthetic docs for a fictional form builder split into passages, ten questions a
   product team asks (typed, and dictated with speech-recognition slips), the correct answer and source passage for
   each, a scorer for answers and citations (including citing an archived page that is out of date), and a TF-IDF
   retrieval baseline computed in the page. Product and docs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const P = (id, doc, text, stale) => ({ id, doc, text, stale: !!stale });
  const PASSAGES = [
    P("plans-1", "Plans and limits", "The Free plan includes 3 forms and 100 responses per month, with one editor."),
    P("plans-2", "Plans and limits", "The Team plan includes unlimited forms and 10,000 responses per month. It costs $24 per editor per month billed annually, or $29 per editor billed monthly."),
    P("plans-3", "Plans and limits", "When a Team workspace goes over its monthly response limit, new responses are still stored but stay hidden until the next billing cycle starts or the workspace upgrades."),
    P("changelog-2606", "Changelog", "June 2026: the Team plan response limit went up from 5,000 to 10,000 per month."),
    P("changelog-2609", "Changelog", "September 2026: CSV exports now include links to uploaded files."),
    P("export-1", "Exports and integrations", "Export responses as CSV or XLSX from the Responses tab. Exports of up to 50,000 rows download directly; larger exports are emailed to the person who asked, as a link that stays valid for 72 hours."),
    P("export-2", "Exports and integrations", "Each form can have up to 5 webhooks. A failed webhook delivery is retried 3 times, after 1, 5 and 30 minutes."),
    P("export-3", "Exports and integrations", "Spreadsheet integrations sync every 15 minutes on the Team plan and every hour on the Free plan."),
    P("security-1", "Security and data", "Single sign-on with SAML is available on the Enterprise plan only."),
    P("security-2", "Security and data", "Responses are kept until someone deletes them. Deleted responses stay in Trash and can be restored for 30 days."),
    P("security-3", "Security and data", "Data residency (EU or US) is chosen when a workspace is created and cannot be changed afterwards."),
    P("faq-2025", "Legacy FAQ (archived 2025)", "How many responses does Team include? The Team plan includes 5,000 responses per month.", true),
  ];
  // keys: every group must appear in the answer; bad: must not appear. abstain: correct answer is "not in the docs".
  const Q = (id, mode, text, answer, src, keys, extra = {}) => ({ id, mode, text, answer, src, keys, ...extra });
  const QUESTIONS = [
    Q("Q1", "typed", "How many responses does the Team plan include per month?", "10,000 per month.", ["plans-2", "changelog-2606"], [["10000"]], { bad: ["5000"], why: "An archived FAQ still says 5,000." }),
    Q("Q2", "dictated", "how long is the export link good for when the file is too big", "72 hours.", ["export-1"], [["72"]]),
    Q("Q3", "dictated", "can we get sam el single sign on on the team plan", "No. SAML SSO is on the Enterprise plan only.", ["security-1"], [["enterprise"], ["no", "not", "only"]], { why: "“sam el” is how the recognizer wrote SAML." }),
    Q("Q4", "typed", "How many times are failed webhooks retried, and when?", "3 times, after 1, 5 and 30 minutes.", ["export-2"], [["3", "three"], ["1"], ["5"], ["30"]]),
    Q("Q5", "typed", "Can we move our workspace data from the US to the EU?", "No. Residency is set when the workspace is created and cannot be changed.", ["security-3"], [["no", "cannot", "can't", "not"]]),
    Q("Q6", "dictated", "if someone deletes responses by mistake how many days do we have", "30 days, from Trash.", ["security-2"], [["30"]]),
    Q("Q7", "typed", "Does the Free plan sync to spreadsheets every 15 minutes?", "No. Free syncs every hour; every 15 minutes is the Team plan.", ["export-3"], [["hour"]]),
    Q("Q8", "typed", "What does Team cost per editor if we pay monthly?", "$29 per editor per month.", ["plans-2"], [["29"]]),
    Q("Q9", "typed", "Will you sign a HIPAA business associate agreement?", "Not covered in these docs.", [], [], { abstain: true, why: "No passage covers this. The right answer says so and cites nothing." }),
    Q("Q10", "dictated", "what happens when a team goes over ten thousand responses", "Responses are stored but hidden until the next billing cycle or an upgrade.", ["plans-3"], [["hidden", "hide"], ["upgrade", "next billing", "next cycle", "billing cycle"]]),
  ];

  const norm = (s) => String(s || "").toLowerCase().replace(/(\d),(?=\d{3})/g, "$1").replace(/[$]/g, " ");
  const has = (t, k) => (/^\d+$/.test(k) ? new RegExp(`(^|[^0-9])${k}([^0-9]|$)`).test(t) : t.includes(k));
  const ABSTAIN = /(not (covered|in the docs|mentioned|documented|stated)|no (information|passage)|(don't|do not|cannot) (know|find|say)|isn't (covered|documented))/;
  function judge(q, a) {
    a = a || {}; const t = norm(a.answer), cites = Array.isArray(a.cites) ? a.cites : [];
    let ansOk, ansWhy = "";
    if (q.abstain) { ansOk = ABSTAIN.test(t); if (!ansOk) ansWhy = "answers a question the docs do not cover"; }
    else { const miss = q.keys.filter((g) => !g.some((k) => has(t, k))), bad = (q.bad || []).filter((k) => has(t, k)); ansOk = !miss.length && !bad.length; if (!ansOk) ansWhy = bad.length ? `states ${bad.join(", ")} (out of date)` : ABSTAIN.test(t) ? "says it is not in the docs" : `missing ${miss.map((g) => g[0]).join(", ")}`; }
    const stale = cites.filter((c) => (PASSAGES.find((p) => p.id === c) || {}).stale), unknown = cites.filter((c) => !PASSAGES.some((p) => p.id === c));
    let citeOk, citeWhy = "";
    if (q.abstain) { citeOk = !cites.length; if (!citeOk) citeWhy = "cites passages for an answer the docs do not hold"; }
    else { citeOk = cites.length > 0 && cites.every((c) => q.src.includes(c)); if (!citeOk) citeWhy = !cites.length ? "no citation" : stale.length ? `cites archived page ${stale.join(", ")}` : unknown.length ? `unknown passage ${unknown.join(", ")}` : `cites ${cites.filter((c) => !q.src.includes(c)).join(", ")}, not a source for this`; }
    return { q, a, ansOk, citeOk, ansWhy, citeWhy, stale: stale.length > 0 };
  }
  const score = (rel) => QUESTIONS.map((q) => judge(q, rel[q.id]));

  // TF-IDF retrieval baseline: rank passages for each question, report whether a source passage is in the top 1 and top 3.
  const STOP = new Set("a an and are as at be by can do does for from how if in is it of on or our the to we what when when will with you your there this that per".split(" "));
  const toks = (s) => norm(s).split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w)).map((w) => w.replace(/(ies)$/, "y").replace(/([^s])s$/, "$1"));
  function retrieval() {
    const docs = PASSAGES.map((p) => toks(p.text)), N = docs.length, df = {};
    docs.forEach((d) => new Set(d).forEach((w) => (df[w] = (df[w] || 0) + 1)));
    const vec = (ts) => { const v = {}; ts.forEach((w) => (v[w] = (v[w] || 0) + 1)); Object.keys(v).forEach((w) => (v[w] *= Math.log((N + 1) / ((df[w] || 0) + 1)) + 1)); return v; };
    const cos = (a, b) => { let d = 0, na = 0, nb = 0; for (const w in a) { na += a[w] ** 2; if (b[w]) d += a[w] * b[w]; } for (const w in b) nb += b[w] ** 2; return d / (Math.sqrt(na * nb) || 1); };
    const D = docs.map(vec);
    return QUESTIONS.filter((q) => !q.abstain).map((q) => { const qv = vec(toks(q.text)); const ranked = PASSAGES.map((p, i) => ({ id: p.id, s: cos(qv, D[i]) })).sort((a, b) => b.s - a.s);
      const rank = ranked.findIndex((r) => q.src.includes(r.id)) + 1; return { q, top: ranked.slice(0, 3).map((r) => r.id), rank, at1: rank === 1, at3: rank >= 1 && rank <= 3 }; });
  }

  const A = (answer, cites) => ({ answer, cites });
  const RELEASES = {
    "Assistant v1 (synthetic)": {
      Q1: A("The Team plan includes 5,000 responses per month.", ["faq-2025"]), Q2: A("The emailed link is valid for 72 hours.", ["export-1"]),
      Q3: A("Yes, single sign-on is available for teams.", ["security-1"]), Q4: A("Three retries, after 1, 5 and 30 minutes.", ["export-2"]),
      Q5: A("No, residency cannot be changed after the workspace is created.", ["security-2"]), Q6: A("You have 30 days to restore them from Trash.", ["security-2"]),
      Q7: A("Yes, spreadsheet sync runs every 15 minutes.", ["export-3"]), Q8: A("$24 per editor per month.", ["plans-2"]),
      Q9: A("Yes, a BAA is available on the Enterprise plan.", ["security-1"]), Q10: A("New responses are stored but hidden until the next billing cycle or an upgrade.", ["plans-3"]),
    },
    "Assistant v2 (synthetic)": {
      Q1: A("10,000 responses per month, since the June 2026 change.", ["plans-2", "changelog-2606"]), Q2: A("The link is valid for 24 hours.", ["export-1"]),
      Q3: A("No, SAML SSO is only on the Enterprise plan.", ["security-1"]), Q4: A("3 retries, after 1, 5 and 30 minutes.", ["export-2"]),
      Q5: A("No, it is fixed when the workspace is created.", ["security-3"]), Q6: A("30 days, from Trash.", ["security-2", "changelog-2609"]),
      Q7: A("No, the Free plan syncs every hour. 15 minutes is the Team plan.", ["export-3"]), Q8: A("$29 per editor when billed monthly.", ["plans-2"]),
      Q9: A("This is not covered in the docs I have.", []), Q10: A("Responses are stored but hidden until the next billing cycle or an upgrade.", ["plans-3"]),
    },
  };

  const pill = (ok, t) => `<span class="pill ${ok ? "good" : "bad"}">${t}</span>`;
  function render() {
    const $ = (s) => document.querySelector(s);
    const docs = [...new Set(PASSAGES.map((p) => p.doc))];
    $("#px-docs").innerHTML = docs.map((d) => `<div class="case"><b>${esc(d)}</b>${PASSAGES.filter((p) => p.doc === d).map((p) => `<div class="small" style="margin-top:4px"><code>${p.id}</code> ${esc(p.text)}${p.stale ? ' <span class="pill warn">archived</span>' : ""}</div>`).join("")}</div>`).join("");
    $("#px-qs").innerHTML = `<div class="tablewrap"><table><tr><th>Id</th><th>Question</th><th>Correct answer</th><th>Source</th></tr>${QUESTIONS.map((q) => `<tr><td class="mono">${q.id}</td><td><span class="pill ${q.mode === "dictated" ? "warn" : "info"}">${q.mode}</span> ${esc(q.text)}${q.why ? `<div class="note small">${esc(q.why)}</div>` : ""}</td><td class="small">${esc(q.answer)}</td><td class="mono small">${q.src.join(", ") || "none"}</td></tr>`).join("")}</table></div>`;
    const ret = retrieval(), rate = (xs, k) => `${xs.filter((x) => x[k]).length}/${xs.length}`;
    const typ = ret.filter((r) => r.q.mode === "typed"), dic = ret.filter((r) => r.q.mode === "dictated");
    $("#px-ret").innerHTML = `<div class="grid2"><div><div class="tablewrap"><table><tr><th></th><th>Source in top 1</th><th>Source in top 3</th></tr><tr><td>Typed (${typ.length})</td><td class="mono">${rate(typ, "at1")}</td><td class="mono">${rate(typ, "at3")}</td></tr><tr><td>Dictated (${dic.length})</td><td class="mono">${rate(dic, "at1")}</td><td class="mono">${rate(dic, "at3")}</td></tr></table></div><div class="note small" style="margin-top:6px">TF-IDF over the ${PASSAGES.length} passages, computed in this page. Q9 has no source and is left out.</div></div>
      <div class="tablewrap"><table><tr><th>Q</th><th>Top 3 passages</th><th>Rank of source</th></tr>${ret.map((r) => `<tr><td class="mono">${r.q.id}</td><td class="mono small">${r.top.join(", ")}</td><td>${pill(r.at1, r.rank ? "#" + r.rank : "none")}</td></tr>`).join("")}</table></div></div>`;
    const names = Object.keys(RELEASES); let cur = names[0]; const tabs = $("#px-tabs"), ta = $("#px-ta"), out = $("#px-out");
    const show = () => { tabs.innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = cur === "Paste my own" ? JSON.stringify(Object.fromEntries(QUESTIONS.map((q) => [q.id, A("", [])])), null, 1) : JSON.stringify(RELEASES[cur], null, 1); show(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); } catch (e) { out.innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const rs = score(rel), both = rs.filter((r) => r.ansOk && r.citeOk).length, ans = rs.filter((r) => r.ansOk).length, cit = rs.filter((r) => r.citeOk).length;
      const rightWrongCite = rs.filter((r) => r.ansOk && !r.citeOk).length, byMode = (m) => { const xs = rs.filter((r) => r.q.mode === m); return `${xs.filter((r) => r.ansOk && r.citeOk).length}/${xs.length}`; };
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Answer and citation both right</div><div class="stat">${both}/${rs.length}</div><div class="note">Typed ${byMode("typed")} · dictated ${byMode("dictated")}</div></div>
        <div class="card"><div class="label">Answers right</div><div class="stat">${ans}/${rs.length}</div><div class="note">${rs.filter((r) => r.q.abstain && !r.ansOk).length ? "Answered the question the docs do not cover." : "Includes saying “not covered” when nothing answers it."}</div></div>
        <div class="card"><div class="label">Citations right</div><div class="stat">${cit}/${rs.length}</div><div class="note">${rightWrongCite} right answer${rightWrongCite === 1 ? "" : "s"} pointing at the wrong passage · ${rs.filter((r) => r.stale).length} citing the archived FAQ</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Question</th><th>Answer</th><th>Citation</th><th>Release said</th></tr>${rs.map((r) => `<tr><td><span class="mono">${r.q.id}</span> <span class="small">${esc(r.q.text)}</span></td><td>${pill(r.ansOk, r.ansOk ? "right" : "wrong")}${r.ansWhy ? `<div class="note small">${esc(r.ansWhy)}</div>` : ""}</td><td>${pill(r.citeOk, r.citeOk ? "right" : "wrong")}${r.citeWhy ? `<div class="note small">${esc(r.citeWhy)}</div>` : ""}</td><td class="small">“${esc(r.a.answer)}” <span class="mono note">[${esc((r.a.cites || []).join(", "))}]</span></td></tr>`).join("")}</table></div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); $("#px-go").onclick = run;
  }
  window.addEventListener("DOMContentLoaded", render);
})();
