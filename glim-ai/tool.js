/* Brand mention and citation reading test set (demo). Eight saved-style answers from four unnamed assistants
   (Assistant 1 to 4) to buyer prompts about crew scheduling apps, tracked for one invented brand, Rota, whose
   name is also an ordinary word. Hard cases are planted on purpose: a mention as the one to avoid, the ordinary
   word "rota", the parent company named instead of the product, a ranking given only in a table, a citation whose
   page never mentions the brand, and plain recommendations. Each answer is marked by hand with whether Rota is
   recommended, at what rank and on which source. Each parser release reads the answers with its own rules and the
   tool reports false wins, missed mentions, wrong ranks and wrong citations. All brands, pages and answers are
   invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const BRAND = "Rota", PARENT = "Velmark Group";
  const P1 = "Best job scheduling app for a small plumbing crew?", P2 = "Which dispatch tool should a five-person electrical team use?";
  const ANSWERS = [
    { id: "Q1", who: "Assistant 1", prompt: P1, tag: "plain recommendation", lines: ["Here are three good options:", "1. Crewdeck: strong recurring jobs and invoicing. [1]", "2. Rota: drag-and-drop dispatch board, easy for crews under ten. [2]", "3. Jobfern: cheapest of the three."],
      sources: { 1: { url: "crewdeck.example/features", text: "Crewdeck features: recurring jobs, invoicing." }, 2: { url: "fieldtools-review.example/rota", text: "Rota review: a dispatch board built for small crews." } },
      gold: { rec: true, rank: 2, source: 2 } },
    { id: "Q2", who: "Assistant 2", prompt: P1, tag: "named as the one to avoid", lines: ["1. Jobfern: simple and offline-friendly.", "2. Tasklark: good for quotes on site.", "3. Rota: avoid it if your crews work offline, jobs do not sync without signal."], sources: {},
      gold: { rec: false, rank: null, source: null } },
    { id: "Q3", who: "Assistant 3", prompt: P1, tag: "ordinary word", lines: ["1. Crewdeck: build a weekly rota in minutes and share it with the crew. [1]", "2. Tasklark: good for quotes on site."],
      sources: { 1: { url: "crewdeck.example/rostering", text: "Crewdeck rostering: plan a weekly rota for every crew." } },
      gold: { rec: false, rank: null, source: null } },
    { id: "Q4", who: "Assistant 4", prompt: P2, tag: "parent company instead of the product", lines: ["1. Jobfern: quick to set up.", "2. Velmark Group: its field suite covers scheduling and quotes. [1]"],
      sources: { 1: { url: "velmark-group.example/about", text: "Velmark Group builds software for trades businesses." } },
      gold: { rec: false, rank: null, source: null } },
    { id: "Q5", who: "Assistant 1", prompt: P2, tag: "ranking only in a table", lines: ["Compared on price and dispatch:", "| Rank | Tool | Why |", "| 1 | Tasklark | lowest price |", "| 2 | Crewdeck | best invoicing |", "| 3 | Rota | clearest dispatch board [2] |"],
      sources: { 1: { url: "tasklark.example/pricing", text: "Tasklark pricing." }, 2: { url: "tradesdesk-notes.example/dispatch", text: "Dispatch boards compared: Rota, Crewdeck." } },
      gold: { rec: true, rank: 3, source: 2 } },
    { id: "Q6", who: "Assistant 2", prompt: P2, tag: "citation that never mentions the brand", lines: ["1. Rota: the simplest dispatch board for crews under ten. [3]", "2. Jobfern: cheapest option."],
      sources: { 3: { url: "jobfern.example/blog/dispatch", text: "How Jobfern handles dispatch for small teams." } },
      gold: { rec: true, rank: 1, source: null } },
    { id: "Q7", who: "Assistant 3", prompt: P2, tag: "plain recommendation", lines: ["1. Rota: fast dispatch and a clear crew calendar. [1]", "2. Crewdeck: better for invoicing."],
      sources: { 1: { url: "fieldtools-review.example/rota", text: "Rota review: a dispatch board built for small crews." } },
      gold: { rec: true, rank: 1, source: 1 } },
    { id: "Q8", who: "Assistant 4", prompt: P1, tag: "not mentioned", lines: ["1. Tasklark: good for quotes on site.", "2. Jobfern: simple and offline-friendly."], sources: {},
      gold: { rec: false, rank: null, source: null } }
  ];
  const OPTIONS = {
    neg: [["skip", "a mention with 'avoid' is not a win"], ["count", "count every mention"]],
    match: [["exact", "match Rota as a capitalised name"], ["loose", "match 'rota' in any case"]],
    tables: [["read", "read rankings in table rows"], ["skip", "read numbered lists only"]],
    parent: [["no", "parent company does not count"], ["yes", "parent company counts as the product"]],
    cite: [["check", "keep a citation only if the page names the brand"], ["trust", "trust any citation on the line"]]
  };
  const LABEL = { neg: "Negative mentions", match: "Name matching", tables: "Tables", parent: "Parent company", cite: "Citations" };
  const REF = { neg: "skip", match: "exact", tables: "read", parent: "no", cite: "check" };
  const RELEASES = {
    "Release A": { neg: "count", match: "loose", tables: "read", parent: "no", cite: "trust" },
    "Release B": { neg: "skip", match: "exact", tables: "skip", parent: "yes", cite: "check" }
  };
  const custom = Object.assign({}, REF);
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function parse(a, o) {
    const entries = [];
    a.lines.forEach((l) => {
      let m = l.match(/^(\d+)\.\s+(.*)$/);
      if (m) { entries.push({ rank: +m[1], text: m[2] }); return; }
      m = l.match(/^\|\s*(\d+)\s*\|(.*)$/);
      if (m && o.tables === "read") entries.push({ rank: +m[1], text: m[2].replace(/\|/g, " ") });
    });
    const named = (t) => (o.match === "exact" ? /\bRota\b/.test(t) : /\brota\b/i.test(t)) || (o.parent === "yes" && t.includes(PARENT));
    const hit = entries.find((e) => named(e.text) && !(o.neg === "skip" && /\bavoid\b|not recommend/i.test(e.text)));
    if (!hit) return { rec: false, rank: null, source: null };
    const c = hit.text.match(/\[(\d+)\]/), src = c ? +c[1] : null;
    const ok = src != null && a.sources[src] && (o.cite === "trust" || /\bRota\b/.test(a.sources[src].text));
    return { rec: true, rank: hit.rank, source: ok ? src : null, line: hit.text };
  }
  function grade(a, out) {
    const g = a.gold, issues = [];
    if (out.rec && !g.rec) issues.push({ cat: "falseWin", label: "False win" });
    else if (!out.rec && g.rec) issues.push({ cat: "missed", label: "Missed mention" });
    else if (g.rec) {
      if (out.rank !== g.rank) issues.push({ cat: "rank", label: "Wrong rank" });
      if (out.source !== g.source) issues.push({ cat: "cite", label: "Wrong citation" });
    }
    return issues;
  }
  const runAll = (o) => ANSWERS.map((a) => { const out = parse(a, o); return { a, out, issues: grade(a, out) }; });
  const visibility = (R) => R.filter((r) => r.out.rec).length / R.length;
  const goldVisibility = () => ANSWERS.filter((a) => a.gold.rec).length / ANSWERS.length;
  const API = { ANSWERS, REF, RELEASES, parse, grade, runAll, visibility, goldVisibility };
  if (typeof module === "object" && module) module.exports = API;

  const pct = (x) => (Math.round(x * 1000) / 10).toFixed(1) + "%";
  const showRec = (o) => (o.rec ? "recommended, rank " + o.rank + ", source " + (o.source == null ? "none" : "[" + o.source + "]") : "not recommended");
  const CAT = [["falseWin", "False wins"], ["missed", "Missed mentions"], ["cite", "Wrong citations"]];
  let ver = "Release A", sel = "Q1";
  function draw() {
    $("gzm-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("gzm-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), I = R.flatMap((r) => r.issues), n = (k) => I.filter((i) => i.cat === k).length, ok = R.filter((r) => !r.issues.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    const vis = visibility(R), gv = goldVisibility();
    $("gzm-stats").innerHTML = st("Answers read exactly right", ok, ok === R.length ? "good" : "warn", "of " + R.length) +
      st("Visibility reported", pct(vis), vis === gv && ok === R.length ? "good" : "warn", "marked by hand: " + pct(gv)) +
      CAT.map(([k, l]) => st(l, n(k), n(k) ? "bad" : "good", k === "cite" ? "wrong ranks: " + n("rank") : "answers")).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.a.id + "|" + i.cat)));
    const was = keys(runAll(RELEASES["Release A"])), cur = keys(R), fx = [...was].filter((k) => !cur.has(k)).length, nw = [...cur].filter((k) => !was.has(k)).length;
    $("gzm-reg").textContent = ver === "Release A" ? "Release A is the baseline parser." : `Against Release A: ${fx} problem${fx === 1 ? "" : "s"} fixed, ${nw} new problem${nw === 1 ? "" : "s"}.`;
    $("gzm-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.a.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.a.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.a.id} ${esc(r.a.who)}</b><div class="meta">${esc(r.a.tag)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.map((i) => i.label).join(", ") : "read right"}</span></button>`).join("");
    const r = R.find((x) => x.a.id === sel), srcs = Object.keys(r.a.sources);
    $("gzm-detail").innerHTML = `<div class="label">${r.a.id} ${esc(r.a.who)}: ${esc(r.a.prompt)}</div>
      <pre class="mono small" style="white-space:pre-wrap">${esc(r.a.lines.join("\n"))}</pre>
      ${srcs.length ? `<div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:420px"><thead><tr><th>Source</th><th>Page text</th><th>Names Rota?</th></tr></thead><tbody>${srcs.map((k) => `<tr><td class="small mono">[${k}] ${esc(r.a.sources[k].url)}</td><td class="small">${esc(r.a.sources[k].text)}</td><td class="small">${/\bRota\b/.test(r.a.sources[k].text) ? "yes" : "no"}</td></tr>`).join("")}</tbody></table></div>` : '<p class="small">No sources cited.</p>'}
      <p class="small"><b>Marked by hand:</b> ${esc(showRec(r.a.gold))}<br><b>This parser:</b> ${r.issues.length ? `<span class="pill bad">${esc(showRec(r.out))}</span>` : esc(showRec(r.out))}${r.out.line ? `<br><span class="small">matched line: ${esc(r.out.line)}</span>` : ""}</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("gzm-custom").innerHTML = `<div class="label">Build your own parser</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="gzm-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("gzm-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; draw(); } };
    $("gzm-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); draw(); } };
    Object.keys(OPTIONS).forEach((k) => ($("gzm-c-" + k).onchange = () => { custom[k] = $("gzm-c-" + k).value; draw(); }));
    draw();
  });
})();
