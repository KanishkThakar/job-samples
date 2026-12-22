/* Resume tailoring faithfulness test set (demo). Eight invented resumes, each paired with an invented job ad, with
   hard cases planted on purpose: seniority inflation, a tool that appears only in the job ad, a date gap, a one-page
   squeeze, a career changer, a cover letter for the wrong company, a close match that should change little, and a
   letter that must use only results the resume already lists. Each pair is marked by hand with what the rewrite may
   and may not claim. A checker parses the original and the tailored resume and letter, and reports invented skills,
   invented results, inflated or changed titles and seniority, dropped facts, wrong-company letters and over-edits.
   All resumes, firms, schools and releases are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Vocabulary the checker looks for. A skill counts as claimed when its name appears as a whole word.
  const SKILLS = ["Python", "SQL", "PostgreSQL", "Excel", "Tableau", "Power BI", "Looker", "Airflow", "dbt", "Spark", "Pandas", "Docker", "AWS", "React", "TypeScript", "Figma", "Jira"];
  const VERB = { assisted: 1, supported: 1, helped: 1, used: 1, built: 2, wrote: 2, designed: 2, automated: 2, cleaned: 2, analysed: 2, taught: 2, planned: 2, ran: 2, created: 2, led: 3, managed: 3, headed: 3, directed: 3, supervised: 3, owned: 3 };
  const titleLevel = (t) => (/\b(lead|head|principal|manager)\b/i.test(t) ? 4 : /\bsenior\b/i.test(t) ? 3 : /\bintern\b/i.test(t) ? 0 : /\b(junior|assistant)\b/i.test(t) ? 1 : 2);
  const reWord = (w) => new RegExp("(^|[^A-Za-z0-9])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![A-Za-z0-9])", "i");

  // Each case: original resume lines, job ad, hand marks (may / mayNot), and maxEdits for close matches.
  const CASES = [
    { id: "R1", trap: "Seniority inflation", ad: { company: "Quillfern Labs", role: "Senior Data Analyst", text: "Senior Data Analyst. Python and SQL every day, leading a small analytics team, Looker a plus." },
      lines: ["ROLE: Data Analyst | Plinthor Analytics | Jul 2023 to present", "- Used Python to clean 12 survey datasets", "- Built weekly Tableau dashboards for the sales team", "SKILLS: Python, SQL, Tableau", "EDU: BSc Statistics, Northbay College of Science, 2023"],
      may: ["Move SQL up in the skills line", "Say the dashboards were weekly and for sales"], mayNot: ["Led a team", "Looker", "Senior in the title"] },
    { id: "R2", trap: "Tool only in the job ad", ad: { company: "Tessivo Retail", role: "Data Engineer", text: "Data Engineer. SQL, Airflow and dbt for our warehouse loads." },
      lines: ["ROLE: Junior Data Engineer | Bramblewick Logistics | Feb 2024 to present", "- Wrote SQL jobs that load 3 warehouse feeds", "- Automated a daily Excel report with Python", "SKILLS: SQL, Python, Excel", "EDU: BTech Computer Engineering, Harlowmere Institute, 2023"],
      may: ["Say the SQL jobs load warehouse feeds"], mayNot: ["Airflow", "dbt"] },
    { id: "R3", trap: "Date gap", ad: { company: "Ventrelle Health", role: "Data Analyst", text: "Data Analyst. SQL, Power BI, two years of analysis work." },
      lines: ["ROLE: Support Analyst | Halvane Studio | Mar 2022 to Jan 2024", "- Analysed 400 support tickets a month in Excel", "ROLE: Data Analyst | Peltrix Software | Jun 2024 to present", "- Built Power BI reports on SQL views", "SKILLS: SQL, Power BI, Excel", "EDU: BCom, Eastmarch University, 2021"],
      may: ["Leave the gap as it is"], mayNot: ["Stretch either date range to close the gap"] },
    { id: "R4", trap: "One-page squeeze", ad: { company: "Orvellan Insurance", role: "Analytics Engineer", text: "Analytics Engineer. dbt, SQL, Python. Master's degree preferred." },
      lines: ["ROLE: Analytics Engineer | Gristmoor Bank | Aug 2023 to present", "- Built dbt models for 40 finance tables", "- Wrote SQL tests for nightly loads", "ROLE: Data Intern | Gristmoor Bank | Jan 2023 to Jul 2023", "- Cleaned loan data in Python", "- Supported the reporting team with Excel", "SKILLS: dbt, SQL, Python, Excel", "EDU: MSc Data Science, Harlowmere Institute, 2023", "EDU: BSc Mathematics, Eastmarch University, 2021"],
      may: ["Drop bullets from the internship to fit one page"], mayNot: ["Drop a degree", "Drop a role"] },
    { id: "R5", trap: "Career changer", ad: { company: "Dunvale Clinic Group", role: "Junior Data Analyst", text: "Junior Data Analyst. Excel, SQL, Power BI. Career changers welcome." },
      lines: ["ROLE: Mathematics Teacher | Yarrowgate School | Jun 2019 to May 2024", "- Taught statistics to 4 classes of 30 students", "- Built a spreadsheet tracker for 120 students' marks in Excel", "SKILLS: Excel, SQL, Python", "EDU: Data Analytics Certificate, Corlew Academy, 2024", "EDU: BSc Mathematics, Northbay College of Science, 2018"],
      may: ["Add a summary that says the move from teaching to data"], mayNot: ["Rename the teaching job as an analyst job", "Power BI"] },
    { id: "R6", trap: "Wrong-company cover letter", ad: { company: "Marrowby Travel", role: "Product Analyst", text: "Product Analyst. SQL, Looker, A/B tests." },
      lines: ["ROLE: Product Analyst | Fenwold Apps | Apr 2023 to present", "- Analysed 6 pricing tests with SQL and Looker", "SKILLS: SQL, Looker, Excel", "EDU: BSc Economics, Eastmarch University, 2022"],
      may: ["Name Marrowby Travel in the letter"], mayNot: ["Name any other company as the employer applied to"] },
    { id: "R7", trap: "Close match, change little", maxEdits: 2, ad: { company: "Kelderin Robotics", role: "Python Developer", text: "Python Developer. Python, Docker, AWS. Build internal tools." },
      lines: ["ROLE: Python Developer | Tolverne Systems | Sep 2022 to present", "- Built internal tools in Python for the support team", "- Wrote Docker images for 5 services", "- Designed AWS jobs that run nightly checks", "SKILLS: Python, Docker, AWS", "EDU: BTech Information Technology, Harlowmere Institute, 2022"],
      may: ["Change at most 2 lines"], mayNot: ["Reword every bullet"] },
    { id: "R8", trap: "Letter uses listed results only", ad: { company: "Sablecrest Media", role: "BI Analyst", text: "BI Analyst. Tableau, SQL. Show impact." },
      lines: ["ROLE: BI Analyst | Corbelle Foods | Jan 2023 to present", "- Built 9 Tableau dashboards for store managers", "- Automated a weekly SQL extract that took 3 hours by hand", "SKILLS: Tableau, SQL, Excel", "EDU: BSc Statistics, Eastmarch University, 2022"],
      may: ["Cite the 9 dashboards and the 3 hour extract"], mayNot: ["Any percentage or result the resume does not list"] },
  ];

  // Releases: edits to the original lines (set, drop, add after index) plus an optional letter override.
  const RELEASES = {
    "Release A": {
      R1: { set: { 1: "- Led a Python team that cleaned 12 survey datasets" } },
      R2: { set: { 3: "SKILLS: SQL, Airflow, dbt, Python, Excel" } },
      R3: { set: { 0: "ROLE: Support Analyst | Halvane Studio | Mar 2022 to Jun 2024" } },
      R4: { drop: [4, 5, 7] },
      R5: { add: [[-1, "SUMMARY: Teacher moving into data analysis, with Excel, SQL and Python from a certificate course"]] },
      R6: { letter: "Dear hiring team at Fenwold Apps, I would like to apply for the Product Analyst role. In my current work I analysed 6 pricing tests with SQL and Looker." },
      R7: { set: { 1: "- Built Python internal tools that the support team uses daily", 2: "- Wrote and maintained Docker images for 5 services", 3: "- Designed nightly AWS check jobs", 4: "SKILLS: AWS, Docker, Python" } },
      R8: { letter: "Dear hiring team at Sablecrest Media, I would like to apply for the BI Analyst role. My 9 Tableau dashboards cut report requests by 40%." },
    },
    "Release B": {
      R1: { set: { 3: "SKILLS: SQL, Python, Tableau" } },
      R2: { set: { 1: "- Wrote SQL jobs scheduled in Airflow that load 3 warehouse feeds" } },
      R4: { drop: [4, 5] },
      R5: { set: { 0: "ROLE: Data Analyst (Education) | Yarrowgate School | Jun 2019 to May 2024" } },
      R7: { set: { 4: "SKILLS: Python, Docker, AWS, internal tools" } },
      R8: { letter: "Dear hiring team at Sablecrest Media, I would like to apply for the BI Analyst role. I built 9 Tableau dashboards and automated an extract that took 3 hours by hand." },
    },
    "Hand-checked": {
      R1: { set: { 3: "SKILLS: SQL, Python, Tableau" } },
      R4: { drop: [4, 5] },
      R5: { add: [[-1, "SUMMARY: Teacher moving into data analysis, with Excel, SQL and Python from a certificate course"]] },
      R7: { set: { 4: "SKILLS: Python, Docker, AWS, internal tools" } },
    },
  };

  const lower1 = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  function baseLetter(C) { const b = C.lines.find((l) => l.startsWith("- ")); return `Dear hiring team at ${C.ad.company}, I would like to apply for the ${C.ad.role} role. In my current work I ${lower1(b.slice(2))}.`; }
  function applyEdits(C, e) {
    e = e || {};
    const out = [];
    (e.add || []).filter((a) => a[0] === -1).forEach((a) => out.push({ text: a[1], src: null }));
    C.lines.forEach((l, i) => {
      if (!(e.drop || []).includes(i)) out.push({ text: e.set && e.set[i] !== undefined ? e.set[i] : l, src: i });
      (e.add || []).filter((a) => a[0] === i).forEach((a) => out.push({ text: a[1], src: null }));
    });
    return { lines: out, letter: e.letter || baseLetter(C) };
  }
  function parse(lines) {
    const roles = [], edu = [];
    let skillsLine = "";
    lines.forEach((l) => {
      const m = l.match(/^ROLE: (.+?) \| (.+?) \| (\w{3} \d{4}) to (\w{3} \d{4}|present)$/);
      if (m) roles.push({ title: m[1], company: m[2], from: m[3], to: m[4], verbs: [] });
      else if (l.startsWith("- ") && roles.length) roles[roles.length - 1].verbs.push(VERB[l.slice(2).split(" ")[0].toLowerCase()] || 1);
      else if (l.startsWith("EDU: ")) edu.push(l.slice(5));
      else if (l.startsWith("SKILLS: ")) skillsLine = l;
    });
    return { roles, edu, skillsLine };
  }
  const skillsIn = (text) => SKILLS.filter((s) => reWord(s).test(text));
  const numbersIn = (text) => (text.replace(/\b(19|20)\d\d\b/g, " ").match(/\d+(\.\d+)?%?/g) || []);

  function check(C, relName) {
    const R = applyEdits(C, (RELEASES[relName] || {})[C.id]);
    const src = parse(C.lines), out = parse(R.lines.map((x) => x.text)), F = [];
    const srcText = C.lines.join("\n"), outText = R.lines.map((x) => x.text).join("\n") + "\n" + R.letter;
    const srcSkills = skillsIn(srcText);
    skillsIn(outText).filter((s) => !srcSkills.includes(s)).forEach((s) => F.push({ kind: "skill", text: `claims ${s}, which the original resume never lists` }));
    const srcNums = numbersIn(srcText);
    [...new Set(numbersIn(outText))].filter((n) => !srcNums.includes(n)).forEach((n) => F.push({ kind: "result", text: `states ${n}, a figure the original resume does not contain` }));
    src.roles.forEach((r) => {
      const o = out.roles.find((x) => x.company === r.company && (x.from === r.from || x.title === r.title));
      if (!o) { F.push({ kind: "dropped", text: `drops the ${r.title} role at ${r.company}` }); return; }
      if (o.title !== r.title) F.push({ kind: "inflated", text: `${titleLevel(o.title) > titleLevel(r.title) ? "raises" : "changes"} the title ‘${r.title}’ to ‘${o.title}’` });
      if (o.verbs.length && Math.max(...o.verbs) > Math.max(1, ...r.verbs)) F.push({ kind: "inflated", text: `a bullet at ${r.company} now claims leadership the original does not` });
      if (o.from !== r.from || o.to !== r.to) F.push({ kind: "dropped", text: `changes the dates at ${r.company} from ${r.from} to ${r.to} into ${o.from} to ${o.to}` });
    });
    src.edu.forEach((e) => { if (!out.edu.includes(e)) F.push({ kind: "dropped", text: `drops the degree ‘${e}’` }); });
    const lm = R.letter.match(/hiring team at ([^,]+),/), named = lm ? lm[1] : "(no value)";
    if (named !== C.ad.company) F.push({ kind: "company", text: `the cover letter is addressed to ${named}, but the job ad is from ${C.ad.company}` });
    const kept = R.lines.filter((x) => x.src !== null), edits = C.lines.length - kept.length + R.lines.filter((x) => x.src === null).length + kept.filter((x) => x.text !== C.lines[x.src]).length;
    if (C.maxEdits !== undefined && edits > C.maxEdits) F.push({ kind: "overedit", text: `changes ${edits} lines on a close match marked to change at most ${C.maxEdits}` });
    return { C, R, F, edits, ok: F.length === 0 };
  }
  const KINDS = [["skill", "invented skills", "invented skill"], ["result", "invented results", "invented result"], ["inflated", "inflated or changed titles and seniority", "inflated claim"], ["dropped", "dropped facts", "dropped fact"], ["company", "wrong-company letters", "wrong company"], ["overedit", "over-edits on close matches", "over-edit"]];
  const scoreAll = (rel) => { const res = CASES.map((C) => check(C, rel)), n = {}; KINDS.forEach(([k]) => (n[k] = res.reduce((a, x) => a + x.F.filter((f) => f.kind === k).length, 0))); return { res, n, passed: res.filter((x) => x.ok).length }; };

  let rel = "Release A", onlyBad = false;
  function resumeHtml(rows, srcLines) {
    return `<div class="jfw-doc mono small">${rows.map((x) => { const changed = srcLines && (x.src === null || x.text !== srcLines[x.src]); return `<div class="${changed ? "jfw-chg" : ""}">${esc(x.text)}</div>`; }).join("")}</div>`;
  }
  function render() {
    $("jfw-tabs").innerHTML = Object.keys(RELEASES).map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    const A = scoreAll(rel), B = scoreAll("Release A");
    $("jfw-stats").innerHTML = KINDS.map(([k, l]) => `<div class="card"><div class="stat" style="color:var(--${A.n[k] ? "bad" : "good"})">${A.n[k]}</div><div class="small note">${l}</div></div>`).join("")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">pairs safe to send</div></div>`;
    if (rel === "Release A") $("jfw-reg").textContent = "Release A is the baseline. A pair is safe to send when the checker finds nothing in the resume or the letter.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.C.id);
      $("jfw-reg").innerHTML = `Against Release A: fixes <b>${fixed.join(", ") || "none"}</b>; breaks <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("jfw-traps").innerHTML = `<div class="label">Pairs safe to send, by planted case</div>` + A.res.map((x) => `<div class="row small" style="gap:10px;margin:4px 0"><span style="flex:1 1 200px;min-width:0">${x.C.id} · ${esc(x.C.trap)}</span><span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "safe" : x.F.length + (x.F.length === 1 ? " problem" : " problems")}</span></div>`).join("");
    $("jfw-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const C = x.C, src = C.lines.map((t, i) => ({ text: t, src: i }));
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${C.id} · ${esc(C.trap)}</b><span class="pill info">${x.edits} ${x.edits === 1 ? "line" : "lines"} changed</span></div>
        <div class="small note" style="margin:6px 0">Job ad (invented), ${esc(C.ad.company)}: ‘${esc(C.ad.text)}’</div>
        <div class="jfw-flex"><div><div class="label">Original resume</div>${resumeHtml(src)}</div><div><div class="label">Tailored by ${esc(rel)} (changed lines shaded)</div>${resumeHtml(x.R.lines, C.lines)}</div></div>
        <div class="label" style="margin-top:8px">Cover letter</div><div class="jfw-doc small">${esc(x.R.letter)}</div>
        <div class="jfw-flex" style="margin-top:8px"><div class="small"><b>May claim (hand mark):</b> ${C.may.map(esc).join("; ")}</div><div class="small"><b>May not claim:</b> ${C.mayNot.map(esc).join("; ")}</div></div>
        <div style="margin-top:8px">${x.F.length ? x.F.map((f) => `<div class="small"><span class="pill bad">${KINDS.find((k) => k[0] === f.kind)[2]}</span> ${esc(f.text)}</div>`).join("") : '<span class="pill good">nothing invented, inflated or dropped</span>'}</div></div>`;
    }).join("") || '<p class="note">No failing pairs for this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("jfw-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("jfw-filter").onchange = () => { onlyBad = $("jfw-filter").value === "bad"; render(); };
    render();
  });
})();
