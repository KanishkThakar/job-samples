/* Source-linked evidence table checker (demo). Six clearly fictional placeholder studies, the correct evidence row
   for each (disease model, modality, outcome measures, result and the exact supporting passage), and a checker
   that scores an extraction release field by field, confirms every quoted passage appears word for word in its
   source and supports the result, and shows how errors change the "has it held up in other models?" summary.
   The studies and results are invented and are not findings about Rett syndrome. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const S = (id, text, gold) => ({ id, name: `Study ${id} (fictional)`, text, gold });
  const STUDIES = [
    S("A", "Placeholder text. Male Mecp2-null mice received a single AAV gene replacement dose at 4 weeks of age. Treated mice lived longer than vehicle controls (median 21 vs 11 weeks). Breathing irregularity and motor scores were also lower at 8 weeks. Two of 12 treated mice showed raised liver enzymes.",
      { model: "Mecp2-null male mouse", modality: "AAV gene replacement", outcomes: ["survival", "breathing", "motor score"], result: "improved", quote: "Treated mice lived longer than vehicle controls (median 21 vs 11 weeks).", key: "lived longer than vehicle controls" }),
    S("B", "Placeholder text. Heterozygous female Mecp2 mice were treated with the same AAV gene replacement approach at 10 weeks. Motor scores improved over 12 weeks, but anxiety-like behaviour did not differ from controls. The authors describe the result as partial.",
      { model: "Mecp2 heterozygous female mouse", modality: "AAV gene replacement", outcomes: ["motor score", "anxiety-like behaviour"], result: "mixed", quote: "Motor scores improved over 12 weeks, but anxiety-like behaviour did not differ from controls.", key: "but anxiety-like behaviour did not differ" }),
    S("C", "Placeholder text. Earlier reports in Mecp2-null mice motivated this work. Here, neurons derived from patient iPSCs were treated with an antisense oligonucleotide. MECP2 protein rose, but dendritic complexity, the primary outcome, did not change.",
      { model: "patient iPSC-derived neurons", modality: "antisense oligonucleotide", outcomes: ["MECP2 protein level", "dendritic complexity"], result: "no effect", quote: "MECP2 protein rose, but dendritic complexity, the primary outcome, did not change.", key: "the primary outcome, did not change" }),
    S("D", "Placeholder text. Male Mecp2-null mice were given a small molecule daily from 3 weeks. Breathing irregularity did not differ from vehicle. There was a non-significant trend toward longer survival.",
      { model: "Mecp2-null male mouse", modality: "small molecule", outcomes: ["breathing", "survival"], result: "no effect", quote: "Breathing irregularity did not differ from vehicle.", key: "did not differ from vehicle" }),
    S("E", "Placeholder text. Heterozygous female Mecp2 mice were given the same small molecule for 6 weeks. Apnea counts fell by about half compared with vehicle, and body weight was unchanged.",
      { model: "Mecp2 heterozygous female mouse", modality: "small molecule", outcomes: ["breathing", "body weight"], result: "improved", quote: "Apnea counts fell by about half compared with vehicle, and body weight was unchanged.", key: "apnea counts fell by about half" }),
    S("F", "Placeholder text. Cortical organoids from patient cells received AAV gene replacement at three doses. The low dose restored network bursting toward control levels. The high dose reduced network activity below untreated organoids.",
      { model: "cortical organoids", modality: "AAV gene replacement", outcomes: ["network activity"], result: "mixed", quote: "The low dose restored network bursting toward control levels. The high dose reduced network activity below untreated organoids.", key: "the high dose reduced network activity" }),
  ];
  const n = (s) => String(s == null ? "" : s).toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  const asSet = (v) => new Set((Array.isArray(v) ? v : String(v == null ? "" : v).split(/[;,|]/)).map(n).filter(Boolean));
  // Quote check: it must appear word for word in the study's text, and it must contain the sentence part that states the result.
  function checkQuote(st, q) {
    if (!q) return { ok: false, why: "no passage" };
    if (!n(st.text).includes(n(q))) return { ok: false, why: "not found word for word in the source" };
    if (!n(q).includes(n(st.gold.key))) return { ok: false, why: "found, but it is not the passage that states the result" };
    return { ok: true, why: "" };
  }
  const FIELDS = [
    { key: "model", label: "Disease model", cmp: (st, g) => n(st.gold.model) === n(g) },
    { key: "modality", label: "Modality", cmp: (st, g) => n(st.gold.modality) === n(g) },
    { key: "outcomes", label: "Outcome measures", cmp: (st, g) => { const A = asSet(st.gold.outcomes), B = asSet(g); return A.size === B.size && [...A].every((x) => B.has(x)); } },
    { key: "result", label: "Result", critical: true, cmp: (st, g) => n(st.gold.result) === n(g) },
    { key: "quote", label: "Linked passage", critical: true, cmp: (st, g) => checkQuote(st, g).ok },
  ];
  // "Has it held up?" summary by modality, from any table: distinct models tested and whether results agree.
  function heldUp(table) {
    const by = {};
    STUDIES.forEach((st) => { const r = table[st.id] || {}; const m = n(r.modality) || "(missing)"; (by[m] = by[m] || []).push({ study: st.id, model: n(r.model), result: n(r.result), shown: r.model || "(missing)", mod: r.modality || "(missing)" }); });
    return Object.fromEntries(Object.entries(by).map(([m, xs]) => {
      const models = new Set(xs.map((x) => x.model)).size, res = new Set(xs.map((x) => x.result));
      const verdict = xs.length === 1 ? "single study" : res.size === 1 && res.has("improved") ? `held up in ${models} model${models > 1 ? "s" : ""}` : res.size === 1 ? `consistently ${[...res][0]}` : "mixed across models";
      return [m, { xs, verdict, label: xs[0].mod }];
    }));
  }
  const goldTable = () => Object.fromEntries(STUDIES.map((s) => [s.id, { model: s.gold.model, modality: s.gold.modality, outcomes: s.gold.outcomes.slice(), result: s.gold.result, quote: s.gold.quote }]));
  const V1 = goldTable(), V2 = goldTable();
  // v1: takes the background model in C, calls B and D improvements, paraphrases D's passage, quotes A's side-effect
  // sentence and drops body weight from E's outcomes.
  Object.assign(V1.B, { result: "improved" });
  Object.assign(V1.C, { model: "Mecp2-null male mouse" });
  Object.assign(V1.D, { result: "improved", quote: "There was a trend toward longer survival." });
  Object.assign(V1.A, { quote: "Two of 12 treated mice showed raised liver enzymes." });
  Object.assign(V1.E, { outcomes: ["breathing"] });
  // v2: fixes those, and newly stitches F's two sentences with words that are not in the source.
  Object.assign(V2.F, { quote: "The low dose restored network bursting, while the high dose reduced network activity below untreated organoids." });
  const RELEASES = { "Evidence agent v1 (synthetic)": V1, "Evidence agent v2 (synthetic)": V2 };

  function score(out) {
    const rows = STUDIES.map((st) => { const o = out[st.id] || {}; const f = FIELDS.map((F) => { const ok = F.cmp(st, o[F.key]); return { F, ok, got: o[F.key], why: F.key === "quote" ? checkQuote(st, o.quote).why : ok ? "" : o[F.key] == null ? "missing" : "differs" }; }); return { st, f, pass: f.every((x) => x.ok) }; });
    return { rows, pass: rows.filter((r) => r.pass).length, quotes: rows.filter((r) => r.f[4].ok).length, results: rows.filter((r) => r.f[3].ok).length, n: rows.length };
  }
  const show = (v) => (Array.isArray(v) ? v.join(", ") : v == null ? "(nothing)" : v);
  let current = Object.keys(RELEASES)[1];
  function run() {
    const msg = document.getElementById("ut-msg"); let out;
    try { out = JSON.parse(document.getElementById("ut-ta").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const first = Object.keys(RELEASES)[0], s = score(out), base = current !== first ? score(RELEASES[first]) : null;
    const broke = base ? s.rows.filter((r, i) => !r.pass && base.rows[i].pass) : [], fixed = base ? s.rows.filter((r, i) => r.pass && !base.rows[i].pass).length : 0;
    const G = heldUp(goldTable()), Rh = heldUp(out);
    const mods = [...new Set([...Object.keys(G), ...Object.keys(Rh)])];
    document.getElementById("ut-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Rows fully right</div><div class="stat">${s.pass}/${s.n}</div><div class="note">${s.results}/${s.n} results right.</div></div>
      <div class="card"><div class="label">Passages that check out</div><div class="stat" style="color:${s.quotes < s.n ? "var(--bad)" : "var(--good)"}">${s.quotes}/${s.n}</div><div class="note">Word for word in the source, and the sentence that states the result.</div></div>
      <div class="card"><div class="label">Against ${esc(first)}</div>${base ? `<div class="stat">${broke.length ? `<span style="color:var(--bad)">${broke.length} worse</span>` : "0 worse"}</div><div class="note">${fixed} fixed · ${broke.length} newly broken</div>` : '<div class="note">Pick another release to compare.</div>'}</div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Study</th>${FIELDS.map((F) => `<th>${F.label}</th>`).join("")}</tr>${s.rows.map((r) => `<tr><td><b>${esc(r.st.name)}</b>${broke.includes(r) ? ' <span class="pill bad">newly broken</span>' : ""}</td>${r.f.map((x) => `<td class="small">${x.ok ? `<span class="pill good">ok</span> ${esc(show(x.got))}` : `<span class="pill bad">wrong</span> <span class="diff-del">${esc(show(x.got))}</span>${x.F.key === "quote" ? "" : `<br><span class="diff-add">${esc(show(r.st.gold[x.F.key]))}</span>`}<div class="note">${esc(x.why)}</div>`}</td>`).join("")}</tr>`).join("")}</table></div>
      <div class="card" style="margin-top:14px"><div class="label">Has it held up in other models? (by modality)</div><div class="tablewrap" style="border:0"><table><tr><th>Modality</th><th>From the correct table</th><th>From this release</th></tr>${mods.map((m) => { const g = G[m], r = Rh[m], same = g && r && g.verdict === r.verdict && g.xs.length === r.xs.length;
        return `<tr><td>${esc((g || r).label)}</td><td>${g ? `<b>${esc(g.verdict)}</b><div class="note">${g.xs.map((x) => `${x.study}: ${esc(x.result)} in ${esc(x.shown)}`).join("<br>")}</div>` : "none"}</td><td>${r ? `<span class="pill ${same ? "good" : "bad"}">${esc(r.verdict)}</span><div class="note">${r.xs.map((x) => `${x.study}: ${esc(x.result)} in ${esc(x.shown)}`).join("<br>")}</div>` : "none"}</td></tr>`; }).join("")}</table></div>
      <div class="note">A wrong result in one row can turn a mixed record into one that looks like it held up.</div></div>`;
  }
  function tabs() {
    const el = document.getElementById("ut-tabs");
    el.innerHTML = Object.keys(RELEASES).concat(["Paste my own"]).map((x) => `<button class="${x === current ? "on" : ""}" data-n="${esc(x)}">${esc(x)}</button>`).join("");
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("ut-ta").value = JSON.stringify(RELEASES[current] || Object.fromEntries(STUDIES.map((st) => [st.id, { model: "", modality: "", outcomes: [], result: "", quote: "" }])), null, 1); tabs(); run(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ut-src").innerHTML = STUDIES.map((st) => `<div class="case"><div class="meta">${esc(st.name)} · placeholder, not a real paper</div><div class="ut-text">${esc(st.text).replace(esc(st.gold.quote), `<mark>${esc(st.gold.quote)}</mark>`)}</div></div>`).join("");
    tabs(); document.getElementById("ut-ta").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("ut-go").onclick = run; run();
  });
})();
