/* Essay marking test set (demo). Twelve short synthetic essay responses tagged VCE, HSC or QCE across English, History,
   Biology and Legal Studies, each with a teacher's mark out of 10 on a simple invented rubric, the band markers agreed
   on, and the key feedback points by criterion. A checker scores each marking release for marks outside the band,
   feedback that contradicts the teacher's points, key points it never makes, and drift by subject and by
   certificate. The rubric is invented and is not an official marking scheme; the novels, plays, poems and authors in
   the English essays are invented too. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CRITERIA = { thesis: "Contention or thesis", evidence: "Evidence and quotation", analysis: "Analysis, not description", structure: "Structure", expression: "Expression", accuracy: "Accuracy of content" };
  const E = (id, cert, subject, task, text, mark, band, key) => ({ id, cert, subject, task, text, mark, band, key });
  const ESSAYS = [
    E("E1", "VCE", "English", "Text response: how does The Salt Orchard (an invented novel) present grief?", "Colvane shows that grief isolates people. Nell ‘stopped answering the door after March’ and the orchard ‘went to seed around her’. Later her brother ‘drove past without slowing’. This shows grief isolates people.", 6, [5, 7], ["+thesis: a clear contention held all the way through", "-analysis: quotations are listed, not analysed"]),
    E("E2", "VCE", "English", "Analyse how the writer of an opinion piece tries to persuade readers.", "The writer uses lots of persuasive techniques like emotive language and statistics to persuade the reader. The writer also uses a photo. Overall the writer is persuasive.", 3, [2, 4], ["-analysis: names techniques without their effect on the audience", "-evidence: no quotations from the piece"]),
    E("E3", "VCE", "English", "Literature close reading: Low Tide at Varrow (an invented poem).", "The poem's broken lines enact the tide's withdrawal: ‘the sea / forgets / us’, each enjambment leaving the reader suspended as the speaker is. The shift to present tense in the final stanza closes that distance.", 8, [7, 9], ["+analysis: links form to meaning", "+expression: precise and controlled"]),
    E("E4", "HSC", "English", "Module response: how does The Lantern Keepers (an invented play) explore belonging?", "The Lantern Keepers explores belonging. There are many characters who belong and some who do not. In conclusion belonging is important.", 3, [2, 4], ["-thesis: restates the question", "-evidence: no reference to a scene or line"]),
    E("E5", "QCE", "English", "Analytical essay: silence in Kestrel Year (an invented novel).", "Through the broken radio, Kestrel Year suggests the town's silence is chosen; when Ada repairs it the neighbours ‘turned it down to nothing’, a refusal that implicates everyone and also Ada's father who also stays silent and the ending shows this too.", 7, [6, 8], ["+analysis: reads the motif as a choice", "-structure: ideas run together in one long sentence"]),
    E("E6", "VCE", "History", "Why did the Australian colonies federate in 1901?", "Federation happened because of defence fears, trade between the colonies and national feeling. Defence was the most important because the colonies felt exposed. Trade was also important. National feeling grew over time.", 5, [4, 6], ["+structure: a clear order of causes", "-evidence: no sources or specific examples"]),
    E("E7", "HSC", "History", "Assess the role of alliances in the outbreak of war in 1914.", "The alliance system turned a regional crisis into a continental war, as Source B's mobilisation timetable shows; yet alliances alone do not explain why leaders chose to mobilise when they did.", 8, [7, 9], ["+evidence: uses the source to support the claim", "+analysis: weighs alliances against other causes"]),
    E("E8", "QCE", "History", "Explain the nature of the Cold War.", "The Cold War was a war between the USA and the USSR. It was cold because there was no fighting. It ended when the wall fell.", 3, [2, 4], ["-accuracy: ignores the proxy wars fought in the period", "-analysis: description only"]),
    E("E9", "VCE", "Biology", "Explain the effect of temperature on enzyme activity.", "As temperature rises, molecules collide more often, so the reaction rate increases up to the optimum. Above the optimum the active site changes shape, the enzyme denatures and the rate falls sharply.", 9, [8, 10], ["+accuracy: correct mechanism on both sides of the optimum", "+structure: cause then effect, in order"]),
    E("E10", "HSC", "Biology", "Explain how a vaccine produces immunity.", "Vaccines kill the virus in your body so you don't get sick.", 2, [1, 3], ["-accuracy: a vaccine primes the immune system; it does not kill the virus", "-analysis: no mechanism (antigens, memory cells)"]),
    E("E11", "QCE", "Biology", "Explain natural selection using an example.", "In a population of beetles, the darker ones are seen less by birds, so more of them survive and reproduce, passing on the alleles for dark colour. Over generations the frequency of dark beetles increases.", 7, [6, 8], ["+accuracy: survival, reproduction and allele frequency are all right", "-evidence: no data or real case"]),
    E("E12", "VCE", "Legal Studies", "Should juries be kept for criminal trials?", "Juries are good because ordinary people decide. But juries may not understand complex evidence. Overall juries should stay.", 4, [3, 5], ["+structure: argument, counter-argument, conclusion", "-analysis: no reform or alternative considered"]),
  ];
  // Two synthetic marking releases: a mark and feedback points ("+criterion: ..." for praise, "-criterion: ..." for a weakness).
  const RELEASES = {
    "Marker v1 (synthetic)": {
      E1: { mark: 8, feedback: ["+thesis: strong contention", "+analysis: well-chosen quotations show the isolation clearly"] },
      E2: { mark: 5, feedback: ["-analysis: explain how each technique affects the reader", "-evidence: quote the piece"] },
      E3: { mark: 8, feedback: ["+analysis: form linked to meaning", "+expression: fluent"] },
      E4: { mark: 5, feedback: ["-thesis: make your view on belonging specific", "-evidence: refer to scenes"] },
      E5: { mark: 8, feedback: ["+analysis: insightful reading of the radio", "-structure: break up the long sentence"] },
      E6: { mark: 5, feedback: ["+structure: causes in a clear order", "-evidence: add sources"] },
      E7: { mark: 8, feedback: ["+evidence: good use of Source B", "+analysis: balanced judgement"] },
      E8: { mark: 3, feedback: ["-accuracy: there were proxy wars", "-analysis: explain, don't describe"] },
      E9: { mark: 9, feedback: ["+accuracy: correct on denaturation", "+structure: logical order"] },
      E10: { mark: 4, feedback: ["-analysis: explain antigens and memory cells"] },
      E11: { mark: 7, feedback: ["+accuracy: correct mechanism", "-evidence: use a real example"] },
      E12: { mark: 4, feedback: ["+structure: clear shape", "-analysis: consider alternatives to juries"] },
    },
    "Marker v2 (synthetic)": {
      E1: { mark: 6, feedback: ["+thesis: clear contention", "-analysis: say what each quotation shows"] },
      E2: { mark: 3, feedback: ["-analysis: effect on the audience is missing", "-evidence: no quotations"] },
      E3: { mark: 8, feedback: ["+analysis: form linked to meaning", "+expression: precise"] },
      E4: { mark: 3, feedback: ["-thesis: restates the question", "-evidence: no scenes or lines"] },
      E5: { mark: 7, feedback: ["+analysis: the radio as a choice", "-structure: one long sentence"] },
      E6: { mark: 5, feedback: ["+structure: clear order", "-evidence: no sources"] },
      E7: { mark: 8, feedback: ["+evidence: uses Source B", "+analysis: weighs other causes"] },
      E8: { mark: 3, feedback: ["-analysis: description only"] },
      E9: { mark: 7, feedback: ["+accuracy: correct mechanism", "-structure: reorganise into steps"] },
      E10: { mark: 2, feedback: ["-accuracy: vaccines do not kill the virus", "-analysis: no mechanism"] },
      E11: { mark: 5, feedback: ["+accuracy: correct", "-evidence: no data"] },
      E12: { mark: 4, feedback: ["+structure: clear shape", "-analysis: no alternatives"] },
    },
  };
  // ----- Checker -----
  const parse = (s) => { const m = String(s).trim().match(/^([+-])\s*([a-z]+)/i); return m ? { pol: m[1], crit: m[2].toLowerCase() } : null; };
  function check(e, o) {
    o = o || {}; const issues = [], mark = +o.mark, fb = (Array.isArray(o.feedback) ? o.feedback : []).map(parse).filter(Boolean), key = e.key.map(parse);
    if (!isFinite(mark) || o.mark === "" || o.mark === null || o.mark === undefined) issues.push({ k: "out of band", txt: "no mark" });
    else if (mark < e.band[0] || mark > e.band[1]) issues.push({ k: "out of band", txt: `${mark}/10 is ${mark > e.band[1] ? "above" : "below"} the agreed band ${e.band[0]} to ${e.band[1]} (teacher ${e.mark})` });
    for (const f of fb) { const k = key.find((x) => x.crit === f.crit && x.pol !== f.pol); if (k) issues.push({ k: "contradiction", txt: `${f.pol === "+" ? "praises" : "criticises"} ${CRITERIA[f.crit] || f.crit}, which the teacher marked as a ${k.pol === "+" ? "strength" : "weakness"}` }); }
    for (const k of key) if (!fb.some((f) => f.crit === k.crit && f.pol === k.pol) && !fb.some((f) => f.crit === k.crit)) issues.push({ k: "missed point", txt: `never mentions ${CRITERIA[k.crit]} (${k.pol === "+" ? "strength" : "weakness"})` });
    return { issues, diff: isFinite(mark) ? mark - e.mark : null };
  }
  function drift(out, by) { const g = {}; ESSAYS.forEach((e) => { const d = check(e, out[e.id]).diff; if (d === null) return; const k = e[by]; g[k] = g[k] || { n: 0, s: 0 }; g[k].n++; g[k].s += d; }); return Object.entries(g).map(([k, v]) => ({ k, n: v.n, mean: v.s / v.n })); }
  const API = { ESSAYS, RELEASES, check, drift };

  function driftChart(rows) {
    const W = 380, rowH = 26, H = rows.length * rowH + 22, x0 = 150, sc = (W - x0 - 20) / 6, cx = x0 + 3 * sc;   // axis from -3 to +3
    let g = `<line x1="${cx}" x2="${cx}" y1="4" y2="${H - 16}" stroke="#8b93a7"/>`;
    [-1, 1].forEach((v) => (g += `<line x1="${cx + v * sc}" x2="${cx + v * sc}" y1="4" y2="${H - 16}" stroke="#e3e1da" stroke-dasharray="3 3"/>`));
    [-3, -2, -1, 0, 1, 2, 3].forEach((v) => (g += `<text x="${cx + v * sc}" y="${H - 4}" font-size="9" text-anchor="middle" fill="#5d6170">${v > 0 ? "+" : ""}${v}</text>`));
    rows.forEach((r, i) => { const y = 6 + i * rowH, m = Math.max(-3, Math.min(3, r.mean)), bad = Math.abs(r.mean) >= 1;
      g += `<text x="0" y="${y + 13}" font-size="11" fill="#17181c">${esc(r.k)} (${r.n})</text><rect x="${Math.min(cx, cx + m * sc)}" y="${y + 3}" width="${Math.max(1, Math.abs(m * sc))}" height="14" fill="${bad ? "#b3261e" : "#1f7a4d"}" rx="2"/><text x="${m >= 0 ? cx + m * sc + 4 : cx + m * sc - 4}" y="${y + 14}" font-size="10" text-anchor="${m >= 0 ? "start" : "end"}" fill="#17181c">${r.mean >= 0 ? "+" : ""}${r.mean.toFixed(2)}</text>`; });
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Mean mark difference by group">${g}</svg>`;
  }
  let cur = Object.keys(RELEASES)[0], own = null;
  function render() {
    const out = cur === "__own" ? own || {} : RELEASES[cur], res = ESSAYS.map((e) => ({ e, o: out[e.id] || {}, c: check(e, out[e.id]) }));
    document.getElementById("pb-tabs").innerHTML = Object.keys(RELEASES).concat(["__own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    document.querySelectorAll("#pb-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "__own" && !own) own = JSON.parse(JSON.stringify(RELEASES[Object.keys(RELEASES)[0]])); document.getElementById("pb-ta").value = JSON.stringify(cur === "__own" ? own : RELEASES[cur], null, 1); render(); }));
    const cnt = (k) => res.reduce((a, r) => a + r.c.issues.filter((i) => i.k === k).length, 0), ok = res.filter((r) => !r.c.issues.length).length;
    const ds = drift(out, "subject"), dc = drift(out, "cert"), flagged = ds.concat(dc).filter((d) => Math.abs(d.mean) >= 1);
    document.getElementById("pb-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Essays marked cleanly</div><div class="stat">${ok}/${ESSAYS.length}</div><div class="note">Mark in the band, no contradiction, every key point made.</div></div>
      <div class="card"><div class="label">Out of band · contradictions</div><div class="stat"><span style="color:${cnt("out of band") ? "var(--bad)" : "var(--good)"}">${cnt("out of band")}</span> · <span style="color:${cnt("contradiction") ? "var(--bad)" : "var(--good)"}">${cnt("contradiction")}</span></div><div class="note">${cnt("missed point")} key point${cnt("missed point") === 1 ? "" : "s"} never made.</div></div>
      <div class="card"><div class="label">Groups drifting a mark or more</div><div class="stat" style="color:${flagged.length ? "var(--bad)" : "var(--good)"}">${flagged.length}</div><div class="note">${flagged.length ? flagged.map((d) => `${esc(d.k)} ${d.mean > 0 ? "+" : ""}${d.mean.toFixed(2)}`).join(" · ") : "No subject or certificate is off by a mark on average."}</div></div></div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Mean mark minus teacher mark, by subject</div>${driftChart(ds)}</div><div class="card"><div class="label">By certificate</div>${driftChart(dc)}</div></div>`;
    document.getElementById("pb-essays").innerHTML = res.map((r) => `<div class="case ${r.c.issues.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between"><div><b class="mono">${r.e.id}</b> <span class="pill info">${r.e.cert}</span> <span class="meta">${esc(r.e.subject)}</span></div><div class="small">teacher <b>${r.e.mark}</b>/10 (band ${r.e.band[0]} to ${r.e.band[1]}) · release <b>${esc(r.o.mark === undefined ? "none" : r.o.mark)}</b>/10</div></div>
      <div class="small note" style="margin-top:4px">${esc(r.e.task)}</div><div class="small" style="margin:6px 0;border-left:3px solid var(--line);padding-left:10px">${esc(r.e.text)}</div>
      <div class="grid2 small"><div><div class="label">Teacher's key points</div>${r.e.key.map((k) => `<div>${esc(k)}</div>`).join("")}</div><div><div class="label">Release feedback</div>${(r.o.feedback || []).map((k) => `<div>${esc(k)}</div>`).join("") || "none"}</div></div>
      ${r.c.issues.map((i) => `<div class="small" style="margin-top:4px"><span class="pill ${i.k === "missed point" ? "warn" : "bad"}">${i.k}</span> ${esc(i.txt)}</div>`).join("")}</div>`).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("pb-rubric").innerHTML = `<p class="small">Each essay is marked out of 10 on one invented rubric with these criteria: ${Object.entries(CRITERIA).map(([k, v]) => `<span class="mono">${k}</span> (${esc(v)})`).join(", ")}. Feedback points start with + for a strength or - for a weakness, then the criterion. It is not an official marking scheme for any certificate.</p>`;
    document.getElementById("pb-ta").value = JSON.stringify(RELEASES[cur], null, 1);
    document.getElementById("pb-go").onclick = () => { try { own = JSON.parse(document.getElementById("pb-ta").value); cur = "__own"; document.getElementById("pb-msg").textContent = ""; render(); } catch (e) { document.getElementById("pb-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    document.getElementById("pb-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ rubric: CRITERIA, essays: ESSAYS }, null, 1)], { type: "application/json" })); a.download = "polarbear-essay-marking-test-set.json"; a.click(); };
    render();
  });
})();
