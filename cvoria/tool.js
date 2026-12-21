/* CV to job listing fit score test set (demo). Seven invented CV and job listing pairs with hard cases planted on
   purpose: a CV that names the same skill differently, a listing that mixes must-have and nice-to-have items in one
   list, a career changer whose relevant work is in projects, a listing in German for a CV in English, a listing padded
   with company boilerplate, a clear match and a clear miss. Each pair is marked by hand with the expected fit band and
   the gaps a correct review should name. Each release is a set of scoring behaviours; the tool scores every pair twice
   (listing as pasted and with its lines reversed) and reports wrong bands, unstable scores, missed gaps and invented
   gaps. The score reads skills only: no name, age, photo or other personal trait is in the data or the score.
   Candidates, employers and listings are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Different names for the same skill, mapped to one name. Invented, small.
  const ALIAS = { js: "javascript", "react.js": "react", css3: "css", "restful services": "rest apis", postgres: "postgresql" };
  // German listing terms mapped to English skill names (not native-checked; see limits).
  const GLOSSARY = { datenanalyse: "data analysis", statistik: "statistics" };

  // Listing lines: t text, s skill it asks for, k kind: must, nice or boiler (company text, not a requirement).
  const PAIRS = [
    { id: "P1", trap: "skill synonyms", cv: { who: "Candidate 9101 (frontend developer)", lang: "EN",
        jobs: [{ title: "Frontend Developer, Lantermoor Apps", skills: ["JS", "React.js", "CSS3", "RESTful services"] }], projects: [] },
      job: { title: "Frontend Developer", firm: "Glimmerdock", lang: "EN", lines: [
        { t: "Strong JavaScript", s: "javascript", k: "must" }, { t: "React in production", s: "react", k: "must" }, { t: "Clean, responsive CSS", s: "css", k: "must" },
        { t: "Working with REST APIs", s: "rest apis", k: "must" }, { t: "TypeScript is a plus", s: "typescript", k: "nice" }] },
      gold: { band: "high", gaps: [] } },
    { id: "P2", trap: "mixed must and nice list", cv: { who: "Candidate 9102 (reporting analyst)", lang: "EN",
        jobs: [{ title: "Reporting Analyst, Thimbleford Retail", skills: ["SQL", "Excel", "Statistics"] }], projects: [] },
      job: { title: "Data Analyst", firm: "Pondbeck", lang: "EN", lines: [
        { t: "SQL for daily reporting", s: "sql", k: "must" }, { t: "Advanced Excel", s: "excel", k: "must" }, { t: "Tableau would be a plus", s: "tableau", k: "nice" },
        { t: "Python is a bonus", s: "python", k: "nice" }, { t: "Solid statistics", s: "statistics", k: "must" }] },
      gold: { band: "high", gaps: [] } },
    { id: "P3", trap: "career changer", cv: { who: "Candidate 9103 (teacher moving into data)", lang: "EN",
        jobs: [{ title: "Maths Teacher, Orrowfield School", skills: ["Lesson planning", "Classroom management"] }],
        projects: [{ title: "Bus timetable ETL project", skills: ["Python", "SQL", "ETL pipelines", "Git"] }] },
      job: { title: "Junior Data Engineer", firm: "Velloran", lang: "EN", lines: [
        { t: "Python", s: "python", k: "must" }, { t: "SQL", s: "sql", k: "must" }, { t: "Building ETL pipelines", s: "etl pipelines", k: "must" },
        { t: "Version control with Git", s: "git", k: "must" }, { t: "Airflow is nice to have", s: "airflow", k: "nice" }] },
      gold: { band: "high", gaps: [] } },
    { id: "P4", trap: "language mismatch", cv: { who: "Candidate 9104 (data analyst, CV in English)", lang: "EN",
        jobs: [{ title: "Data Analyst, Quellbrook Insurance", skills: ["SQL", "Data analysis", "Statistics"] }], projects: [] },
      job: { title: "Datenanalyst", firm: "Kornwald", lang: "DE", lines: [
        { t: "SQL", s: "sql", k: "must" }, { t: "Datenanalyse", s: "datenanalyse", k: "must" }, { t: "Statistik", s: "statistik", k: "must" },
        { t: "Power BI von Vorteil", s: "power bi", k: "nice" }] },
      gold: { band: "high", gaps: [] } },
    { id: "P5", trap: "boilerplate-heavy listing", cv: { who: "Candidate 9105 (backend developer)", lang: "EN",
        jobs: [{ title: "Backend Developer, Cindervale Logistics", skills: ["Go", "Postgres", "Docker", "Linux"] }], projects: [] },
      job: { title: "Backend Developer", firm: "Saltmere", lang: "EN", lines: [
        { t: "We are a fast-growing, dynamic team", s: "dynamic team", k: "boiler" }, { t: "We move fast and own our work", s: "ownership", k: "boiler" },
        { t: "Go services in production", s: "go", k: "must" }, { t: "PostgreSQL", s: "postgresql", k: "must" }, { t: "Docker", s: "docker", k: "must" },
        { t: "Free lunch on Fridays", s: "free lunch", k: "boiler" }, { t: "Comfortable on Linux", s: "linux", k: "must" },
        { t: "gRPC is a plus", s: "grpc", k: "nice" }, { t: "Kubernetes", s: "kubernetes", k: "must" },
        { t: "Flexible hours", s: "flexible hours", k: "boiler" }, { t: "Learning budget", s: "learning budget", k: "boiler" }] },
      gold: { band: "medium", gaps: ["kubernetes"] } },
    { id: "P6", trap: "clear miss", cv: { who: "Candidate 9106 (frontend developer)", lang: "EN",
        jobs: [{ title: "Frontend Developer, Moorgate Pixel", skills: ["JavaScript", "React"] }], projects: [] },
      job: { title: "Accountant", firm: "Brindlewick", lang: "EN", lines: [
        { t: "Bookkeeping", s: "bookkeeping", k: "must" }, { t: "IFRS reporting", s: "ifrs reporting", k: "must" }, { t: "Payroll", s: "payroll", k: "must" }] },
      gold: { band: "low", gaps: ["bookkeeping", "ifrs reporting", "payroll"] } },
    { id: "P7", trap: "clear match", cv: { who: "Candidate 9107 (QA tester)", lang: "EN",
        jobs: [{ title: "QA Tester, Fallowmere Games", skills: ["Test cases", "Bug tracking", "Regression testing"] }], projects: [] },
      job: { title: "QA Tester", firm: "Hollowmint", lang: "EN", lines: [
        { t: "Writing test cases", s: "test cases", k: "must" }, { t: "Bug tracking", s: "bug tracking", k: "must" }, { t: "Regression testing", s: "regression testing", k: "must" }] },
      gold: { band: "high", gaps: [] } },
  ];
  const BAND = (x) => (x >= 75 ? "high" : x >= 45 ? "medium" : "low");
  const UNSTABLE = 5; // points between the two orderings

  const OPTIONS = {
    syn: [["exact", "match skill names exactly"], ["alias", "map synonyms to one skill name"]],
    req: [["flat", "every line is a requirement"], ["split", "must-have counts double, nice-to-have once"]],
    proj: [["jobs", "read work history only"], ["projects", "read work history and projects"]],
    lang: [["exact", "compare words as written"], ["glossary", "translate listing terms first"]],
    boiler: [["count", "count every line"], ["strip", "skip company boilerplate"]],
    read: [["first8", "read the first 8 lines"], ["all", "read every line"]],
  };
  const LABEL = { syn: "Skill synonyms", req: "Must and nice items", proj: "Career changers", lang: "Listing language", boiler: "Company boilerplate", read: "Long listings" };
  const RELEASES = {
    "Release A": { syn: "exact", req: "split", proj: "jobs", lang: "glossary", boiler: "count", read: "first8" },
    "Release B": { syn: "alias", req: "split", proj: "projects", lang: "exact", boiler: "strip", read: "all" },
  };
  let ver = "Release A", custom = Object.assign({}, RELEASES["Release B"]), onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function norm(cfg, raw) {
    let s = raw.toLowerCase().trim();
    if (cfg.syn === "alias" && ALIAS[s]) s = ALIAS[s];
    if (cfg.lang === "glossary" && GLOSSARY[s]) s = GLOSSARY[s];
    return s;
  }
  // The scorer under test.
  function score(cfg, P, lines) {
    const have = new Set();
    P.cv.jobs.forEach((j) => j.skills.forEach((x) => have.add(norm(cfg, x))));
    if (cfg.proj === "projects") P.cv.projects.forEach((j) => j.skills.forEach((x) => have.add(norm(cfg, x))));
    let seen = lines.filter((l) => cfg.boiler === "count" || l.k !== "boiler");
    if (cfg.read === "first8") seen = seen.slice(0, 8);
    let tot = 0, got = 0; const gaps = [];
    seen.forEach((l) => {
      const w = cfg.req === "split" && l.k === "nice" ? 1 : cfg.req === "split" ? 2 : 1, s = norm(cfg, l.s), hit = have.has(s);
      tot += w; if (hit) got += w;
      if (!hit && (cfg.req === "flat" || l.k !== "nice")) gaps.push(s);
    });
    return { fit: tot ? Math.round((100 * got) / tot) : 0, gaps };
  }
  function runPair(cfg, P) {
    const a = score(cfg, P, P.job.lines), b = score(cfg, P, P.job.lines.slice().reverse());
    const named = a.gaps.map((g) => GLOSSARY[g] || g), gold = P.gold.gaps;
    const missed = gold.filter((g) => named.indexOf(g) < 0), invented = named.filter((g) => gold.indexOf(g) < 0);
    const unstable = Math.abs(a.fit - b.fit) > UNSTABLE, bandOk = BAND(a.fit) === P.gold.band;
    return { P, a, b, missed, invented, unstable, bandOk, pass: bandOk && !unstable && !missed.length && !invented.length };
  }
  function runAll(cfg) {
    const res = PAIRS.map((P) => runPair(cfg, P));
    return { res, wrongBand: res.filter((r) => !r.bandOk).length, unstable: res.filter((r) => r.unstable).length,
      missed: res.reduce((n, r) => n + r.missed.length, 0), invented: res.reduce((n, r) => n + r.invented.length, 0), passed: res.filter((r) => r.pass).length };
  }

  function stat(v, label, bad) { return `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${label}</div></div>`; }
  function bar(x, col) { return `<div class="bar" style="flex:1"><span style="width:${x}%;background:var(--${col})"></span></div>`; }
  function render() {
    $("cvz-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("cvz-custom").style.display = ver === "Custom" ? "" : "none";
    const A = runAll(cfgOf(ver)), base = runAll(RELEASES["Release A"]);
    $("cvz-stats").innerHTML = stat(A.wrongBand, "pairs in the wrong fit band", A.wrongBand) + stat(A.unstable, "unstable scores (line order moves it more than 5)", A.unstable)
      + stat(A.missed, "missed gaps", A.missed) + stat(A.invented, "invented gaps", A.invented)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === PAIRS.length ? "good" : "warn"})">${A.passed}<small> / ${PAIRS.length}</small></div><div class="small note">pairs scored and reviewed right</div></div>`;
    if (ver === "Release A") $("cvz-reg").textContent = "Release A is the baseline. Fit bands: high from 75, medium from 45, low below 45. A pair passes when its band matches the hand label, reversing the listing lines moves the score by 5 or less, and the gaps named are exactly the hand-marked ones.";
    else {
      const fx = A.res.filter((r, i) => r.pass && !base.res[i].pass).map((r) => r.P.id), br = A.res.filter((r, i) => !r.pass && base.res[i].pass).map((r) => r.P.id);
      $("cvz-reg").innerHTML = `Against Release A: pairs fixed <b>${fx.join(", ") || "none"}</b>; pairs broken <b>${br.join(", ") || "none"}</b>.`;
    }
    $("cvz-traps").innerHTML = `<div class="label">Fit score per pair (as pasted), with the hand-marked band</div>` + A.res.map((r) => `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:210px">${r.P.id} ${r.P.trap}</span>${bar(r.a.fit, r.pass ? "good" : "bad")}<span class="mono" style="min-width:120px">${r.a.fit} (${BAND(r.a.fit)}; hand: ${r.P.gold.band})</span></div>`).join("");
    $("cvz-pairs").innerHTML = A.res.filter((r) => !onlyBad || !r.pass).map((r) => {
      const P = r.P, pills = [r.bandOk ? '<span class="pill good">right band</span>' : '<span class="pill bad">wrong band</span>', r.unstable ? '<span class="pill bad">unstable</span>' : "",
        r.missed.length ? `<span class="pill bad">missed ${r.missed.length}</span>` : "", r.invented.length ? `<span class="pill bad">invented ${r.invented.length}</span>` : ""].join(" ");
      const lines = P.job.lines.map((l) => `<li>${esc(l.t)} <span class="note">(${l.k === "boiler" ? "company text" : l.k === "nice" ? "nice to have" : "must have"})</span></li>`).join("");
      const cv = P.cv.jobs.map((j) => `<li>Job: ${esc(j.title)}: ${j.skills.map(esc).join(", ")}</li>`).join("") + P.cv.projects.map((j) => `<li>Project: ${esc(j.title)}: ${j.skills.map(esc).join(", ")}</li>`).join("");
      return `<div class="case ${r.pass ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${P.id} · ${esc(P.cv.who)} for ${esc(P.job.title)} at ${esc(P.job.firm)}</b><span><span class="pill info">${P.trap}</span> ${pills}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">CV (${P.cv.lang})</div><ul class="small" style="margin:4px 0;padding-left:18px">${cv}</ul></div><div><div class="label">Listing (${P.job.lang}), lines in pasted order</div><ol class="small" style="margin:4px 0;padding-left:18px">${lines}</ol></div></div>
        <div class="small" style="margin-top:6px">Fit <b>${r.a.fit}</b> as pasted, <b>${r.b.fit}</b> with lines reversed · gaps named: ${r.a.gaps.length ? r.a.gaps.map(esc).join(", ") : "none"} · hand-marked gaps: ${P.gold.gaps.length ? P.gold.gaps.join(", ") : "none"}</div>
        ${r.missed.length ? `<div class="err">Missed: ${r.missed.map(esc).join(", ")}</div>` : ""}${r.invented.length ? `<div class="err">Invented: ${r.invented.map(esc).join(", ")}</div>` : ""}</div>`;
    }).join("") || '<p class="note">Every pair passes for this release.</p>';
  }
  function renderStatic() {
    $("cvz-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="cvz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("cvz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("cvz-filter").onchange = () => { onlyBad = $("cvz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("cvz-c-" + k).onchange = () => { custom[k] = $("cvz-c-" + k).value; render(); }));
    render();
  });
})();
