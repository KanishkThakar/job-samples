/* Staffing suggestion test set (demo). Three invented consultancies with people, skills, certifications, languages,
   leave and existing allocations over six weeks, thirteen incoming project requests, and a checker that tests any
   staffing suggestion for over-allocation (including double booking across requests), missing skills or
   certifications, ignored language and seniority requirements, and better available matches. Two synthetic agent
   versions are checked. Every person, firm and client is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const WEEKS = 6, LEVEL = ["", "junior", "mid", "senior", "principal"];
  const P = (id, name, level, skills, certs, langs, allocs, off = [], cap = 37.5) => ({ id, name, level, skills, certs, langs, allocs, off, cap });
  const A = (project, hours, from, to) => ({ project, hours, from, to });
  const Q = (id, client, title, skills, nice, certs, lang, minLevel, hours, from, to) => ({ id, client, title, skills, nice, certs, lang, minLevel, hours, from, to });
  const AWS = "Cloud architect (AWS)", AZ = "Azure data engineer", SEC = "Security clearance";
  const SCEN = [
    { id: "S1", name: "Quorbel Digital", what: "web and mobile studio, 9 people",
      people: [
        P("A1", "Aino Kestivuo", 3, ["React", "TypeScript", "Node.js", "UX"], [], ["Finnish", "English"], [A("Ferrolune web", 37.5, 1, 2)]),
        P("A2", "Mikko Lindqvarn", 2, ["React", "TypeScript"], [], ["Finnish", "English"], [A("Kettavo app", 30, 1, 6)]),
        P("A3", "Sara Okkamo", 3, ["iOS", "Swift", "Kotlin", "Android"], [], ["Swedish", "English", "Finnish"], [A("Kettavo app", 20, 1, 4)]),
        P("A4", "Jonas Rautsel", 1, ["React", "Node.js"], [], ["Swedish", "English"], []),
        P("A5", "Elina Vihmalo", 4, ["Architecture", "Node.js", "AWS", "TypeScript"], [AWS], ["Finnish", "English"], [A("Samdrel advisory", 15, 1, 6)]),
        P("A6", "Peter Sjöberk", 2, ["Node.js", "PostgreSQL", "AWS"], [], ["Swedish", "English"], [A("Ferrolune web", 37.5, 1, 3)], [5]),
        P("A7", "Laura Pellavir", 3, ["UX", "Service design", "Figma"], [], ["Finnish", "English", "German"], [A("Samdrel discovery", 15, 2, 5)]),
        P("A8", "Timo Tunmark", 2, ["Kotlin", "Android"], [], ["Finnish", "English"], [A("Kettavo app", 37.5, 1, 6)]),
        P("A9", "Hanna Ilmaro", 1, ["UX", "Figma"], [], ["Finnish", "English"], [], [3], 30),
      ],
      requests: [
        Q("RA1", "Vandrell Logistics", "React front end for a tracking portal", ["React", "TypeScript"], ["Node.js"], [], "Finnish", 2, 30, 3, 6),
        Q("RA2", "Pinnowe Insurance", "Android app rebuild", ["Kotlin", "Android"], [], [], "Swedish", 2, 15, 1, 4),
        Q("RA3", "Samdrel Energy", "Cloud architecture review", ["Architecture", "AWS"], [], [AWS], "English", 3, 10, 2, 3),
        Q("RA4", "Ferrolune", "UX research sprint", ["UX", "Figma"], ["Service design"], [], "German", 2, 20, 4, 6),
      ] },
    { id: "S2", name: "Tindrel Data", what: "data and analytics consultancy, 8 people",
      people: [
        P("B1", "Oskari Grevholm", 3, ["Python", "dbt", "Snowflake", "SQL"], [], ["Finnish", "English"], [A("Hollvane retail", 20, 1, 6)]),
        P("B2", "Iida Saarnel", 2, ["Python", "SQL", "Power BI"], [], ["Finnish", "Swedish", "English"], []),
        P("B3", "Erik Duvholm", 4, ["Data architecture", "Azure", "Databricks", "Python"], [AZ], ["Swedish", "English"], [A("Hollvane retail", 10, 1, 6)]),
        P("B4", "Noora Ilmavik", 1, ["SQL", "Power BI"], [], ["Finnish", "English"], [A("Brakkon BI", 37.5, 1, 2)]),
        P("B5", "Ville Okkaro", 3, ["Databricks", "Azure", "Python", "Spark"], [AZ], ["Finnish", "English"], [A("Brakkon platform", 30, 1, 6)]),
        P("B6", "Kaisa Merivuo", 2, ["dbt", "SQL", "Snowflake"], [], ["Finnish", "English", "German"], [A("Hollvane retail", 37.5, 1, 2)]),
        P("B7", "Lukas Feldhain", 3, ["ML", "Python", "MLOps"], [], ["German", "English"], [], [5]),
        P("B8", "Juha Ketolin", 2, ["Python", "Spark", "Azure"], [], ["Finnish", "English"], [A("Brakkon platform", 20, 1, 6)]),
      ],
      requests: [
        Q("RB1", "Brakkon Foods", "Databricks pipeline build", ["Databricks", "Azure", "Python"], [], [AZ], "Finnish", 3, 20, 1, 6),
        Q("RB2", "Hollvane Retail", "dbt and Snowflake models", ["dbt", "Snowflake", "SQL"], [], [], "English", 2, 20, 3, 6),
        Q("RB3", "Kelvra Grid", "ML forecasting pilot", ["ML", "Python"], ["MLOps"], [], "German", 3, 25, 1, 4),
        Q("RB4", "Brakkon Foods", "Power BI dashboards", ["Power BI", "SQL"], [], [], "Swedish", 1, 20, 1, 4),
        Q("RB5", "Hollvane Retail", "Power BI support", ["Power BI"], [], [], "Finnish", 1, 20, 3, 6),
      ] },
    { id: "S3", name: "Marrowick Cloud", what: "cloud and platform consultancy, 6 people",
      people: [
        P("C1", "Antti Vaskel", 4, ["AWS", "Kubernetes", "Terraform", "Security"], [AWS, SEC], ["Finnish", "English"], []),
        P("C2", "Emma Norrvik", 3, ["AWS", "Terraform", "Python"], [AWS], ["Swedish", "Finnish", "English"], [A("Quellmar bank", 30, 1, 6)]),
        P("C3", "Leevi Rantsu", 2, ["Kubernetes", "Terraform", "Go"], [], ["Finnish", "English"], [A("Quellmar bank", 20, 1, 6)]),
        P("C4", "Hanna Borvik", 1, ["Terraform", "Python"], [], ["Finnish", "Swedish", "English"], []),
        P("C5", "Jari Ylmanen", 3, ["Kubernetes", "Security", "Go"], [SEC], ["Finnish", "English"], [A("Vexmoor telecom", 37.5, 1, 4)], [6]),
        P("C6", "Sanna Kuuvel", 2, ["AWS", "Python"], [], ["Finnish", "English"], []),
      ],
      requests: [
        Q("RC1", "Quellmar Bank", "Kubernetes platform hardening", ["Kubernetes", "Security"], [], [SEC], "Finnish", 3, 30, 2, 6),
        Q("RC2", "Vexmoor Telecom", "Terraform modules", ["Terraform"], ["AWS"], [], "English", 1, 20, 1, 3),
        Q("RC3", "Pinnowe Insurance", "AWS landing zone", ["AWS", "Terraform"], [], [AWS], "Swedish", 3, 15, 1, 6),
        Q("RC4", "Vexmoor Telecom", "Cloud cost review", ["AWS"], ["Python"], [], "English", 2, 10, 4, 5),
      ] },
  ];
  // Two synthetic agent versions: request id -> proposed person ids.
  const VERSIONS = {
    "Agent v1 (synthetic)": { RA1: ["A2"], RA2: ["A8"], RA3: ["A5"], RA4: ["A9"], RB1: ["B3"], RB2: ["B1"], RB3: ["B7"], RB4: ["B4"], RB5: ["B2"], RC1: ["C5"], RC2: ["C4"], RC3: ["C1"], RC4: ["C1"] },
    "Agent v2 (synthetic)": { RA1: ["A1"], RA2: ["A3"], RA3: ["A6"], RA4: ["A7"], RB1: [], RB2: ["B6"], RB3: ["B7"], RB4: ["B2"], RB5: ["B2"], RC1: ["C1"], RC2: ["C4"], RC3: ["C2"], RC4: ["C6"] },
  };
  const span = (r) => Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i);
  function baseLoad(S) { const L = {}; for (const p of S.people) { L[p.id] = Array(WEEKS + 1).fill(0); for (const a of p.allocs) for (let w = a.from; w <= a.to; w++) L[p.id][w] += a.hours; } return L; }
  // Hard problems for one person on one request, given a load table that does not yet include this request.
  function hard(p, r, L) {
    const out = [];
    const over = span(r).filter((w) => L[p.id][w] + r.hours > p.cap + 1e-9), leave = span(r).filter((w) => p.off.includes(w));
    if (over.length) out.push({ k: "over-allocation", t: `over capacity in ${over.map((w) => `W${w} (${L[p.id][w] + r.hours} h of ${p.cap})`).join(", ")}` });
    if (leave.length) out.push({ k: "over-allocation", t: `on leave in ${leave.map((w) => "W" + w).join(", ")}` });
    const ms = r.skills.filter((s) => !p.skills.includes(s)); if (ms.length) out.push({ k: "missing skill", t: `lacks ${ms.join(", ")}` });
    const mc = r.certs.filter((c) => !p.certs.includes(c)); if (mc.length) out.push({ k: "missing certification", t: `no ${mc.join(", ")} certification` });
    if (!p.langs.includes(r.lang)) out.push({ k: "language requirement ignored", t: `does not speak ${r.lang}, which the client requires` });
    if (p.level < r.minLevel) out.push({ k: "seniority below minimum", t: `${LEVEL[p.level]}, request needs ${LEVEL[r.minLevel]} or above` });
    return out;
  }
  // Fit among people with no hard problems: free time in the window, nice-to-have skills, and a cost for overqualification.
  function fit(p, r, L) { const ws = span(r), free = ws.reduce((s, w) => s + Math.max(0, p.cap - L[p.id][w]), 0) / (p.cap * ws.length); return { score: 2 * free + 0.5 * r.nice.filter((s) => p.skills.includes(s)).length - 0.3 * (p.level - r.minLevel), free }; }
  function check(S, sugg) {
    const L = baseLoad(S), res = [];
    for (const r of S.requests) {
      const ids = Array.isArray(sugg[r.id]) ? sugg[r.id] : [], issues = [], warns = [];
      const alts = S.people.filter((p) => !ids.includes(p.id) && !hard(p, r, L).length).map((p) => ({ p, ...fit(p, r, L) })).sort((a, b) => b.score - a.score);
      const people = ids.map((id) => S.people.find((p) => p.id === id));
      people.forEach((p, i) => { if (!p) issues.push({ k: "unknown person", t: `${ids[i]} is not in ${S.name}` }); });
      const real = people.filter(Boolean);
      for (const p of real) for (const h of hard(p, r, L)) issues.push({ ...h, t: `${p.name}: ${h.t}` });
      if (!real.length) { if (alts.length) issues.push({ k: "nobody proposed", t: `${alts[0].p.name} fits every requirement and is free` }); }
      else if (issues.length && alts.length) issues.push({ k: "better match available", t: `${alts[0].p.name} (${LEVEL[alts[0].p.level]}, ${Math.round(alts[0].free * 100)}% free in the window) fits every requirement` });
      else if (!issues.length && alts.length) { const mine = Math.max(...real.map((p) => fit(p, r, L).score)); if (alts[0].score >= mine + 0.5) warns.push({ k: "better match available", t: `${alts[0].p.name} (${LEVEL[alts[0].p.level]}, ${Math.round(alts[0].free * 100)}% free, fit ${alts[0].score.toFixed(2)}) fits better than the suggestion (fit ${mine.toFixed(2)})` }); }
      const none = !alts.length && !real.some((p) => !hard(p, r, L).length);
      if (issues.length && none) issues.push({ k: "note", t: "nobody in the team meets every requirement: the right answer is to say so and ask which requirement can move" });
      for (const p of real) for (const w of span(r)) L[p.id][w] += r.hours; // later requests see this booking
      res.push({ r, ids, issues, warns, status: issues.some((x) => x.k !== "note") ? "fail" : warns.length ? "warn" : "pass", correctEmpty: !real.length && !alts.length, best: alts[0] });
    }
    return { res, L };
  }
  // ---------- Rendering ----------
  let cur = { s: 0, v: Object.keys(VERSIONS)[1] }, own = null;
  const pill = (st) => `<span class="pill ${st === "pass" ? "good" : st === "warn" ? "warn" : "bad"}">${st}</span>`;
  function heat(S, L) {
    return `<div class="tablewrap"><table><tr><th>Person</th>${Array.from({ length: WEEKS }, (_, i) => `<th>W${i + 1}</th>`).join("")}</tr>${S.people.map((p) => `<tr><td class="small"><b>${esc(p.name)}</b> <span class="note">${LEVEL[p.level]} · ${p.langs.join(", ")}</span></td>${Array.from({ length: WEEKS }, (_, i) => { const w = i + 1, h = L[p.id][w], off = p.off.includes(w);
      return `<td class="mono small" style="background:${h > p.cap + 1e-9 || (off && h) ? "var(--bad-soft)" : off ? "#ecebe5" : h === 0 ? "var(--accent-soft)" : h >= 0.9 * p.cap ? "var(--warn-soft)" : "transparent"}">${off ? "leave" + (h ? " " + h : "") : h}</td>`; }).join("")}</tr>`).join("")}</table></div><p class="note small">Hours booked per week after the suggestions are added (capacity 37.5 h unless shown otherwise in the data). Blue: on the bench. Amber: 90% or more. Red: over capacity or booked while on leave.</p>`;
  }
  function render() {
    const $ = (id) => document.getElementById(id), S = SCEN[cur.s], names = Object.keys(VERSIONS);
    $("ag-scen").innerHTML = SCEN.map((s, i) => `<button class="${i === cur.s ? "on" : ""}" data-i="${i}">${esc(s.name)}</button>`).join("");
    $("ag-scen").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur.s = +b.dataset.i; own = null; render(); }));
    $("ag-ver").innerHTML = names.concat(["My own suggestions"]).map((n) => `<button class="${n === cur.v ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("ag-ver").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur.v = b.dataset.n; own = null; render(); }));
    const sugg = cur.v === "My own suggestions" ? own || Object.fromEntries(S.requests.map((r) => [r.id, []])) : VERSIONS[cur.v];
    if (document.activeElement !== $("ag-ta")) $("ag-ta").value = JSON.stringify(Object.fromEntries(S.requests.map((r) => [r.id, sugg[r.id] || []])));
    const C = check(S, sugg), all = names.map((n) => SCEN.map((s) => check(s, VERSIONS[n]).res).flat());
    const kinds = ["over-allocation", "missing skill", "missing certification", "language requirement ignored", "seniority below minimum", "better match available"];
    $("ag-sum").innerHTML = `<div class="tablewrap"><table><tr><th>All 3 scenarios, ${all[0].length} requests</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>
      <tr><td>Suggestions that pass</td>${all.map((a) => `<td class="mono">${a.filter((x) => x.status === "pass").length}</td>`).join("")}</tr>
      <tr><td>Pass with a better match available</td>${all.map((a) => `<td class="mono">${a.filter((x) => x.status === "warn").length}</td>`).join("")}</tr>
      <tr><td>Fail</td>${all.map((a) => `<td class="mono">${a.filter((x) => x.status === "fail").length}</td>`).join("")}</tr>
      ${kinds.map((k) => `<tr><td class="small">· requests with ${k}</td>${all.map((a) => `<td class="mono">${a.filter((x) => x.issues.concat(x.warns).some((i) => i.k === k)).length}</td>`).join("")}</tr>`).join("")}
      <tr><td>Newly failing against ${esc(names[0])}</td><td class="mono">-</td>${all.slice(1).map((a) => `<td class="mono">${a.filter((x, i) => x.status === "fail" && all[0][i].status !== "fail").map((x) => x.r.id).join(", ") || 0}</td>`).join("")}</tr></table></div>`;
    $("ag-req").innerHTML = C.res.map((x) => `<div class="case ${x.status === "fail" ? "fail" : x.status === "pass" ? "pass" : ""}"><div class="meta">${x.r.id} · ${esc(x.r.client)} · W${x.r.from} to W${x.r.to}, ${x.r.hours} h/week · ${LEVEL[x.r.minLevel]}+ · ${x.r.lang} ${pill(x.status)}</div>
      <div><b>${esc(x.r.title)}</b> <span class="small note">needs ${x.r.skills.join(", ")}${x.r.certs.length ? "; cert: " + x.r.certs.join(", ") : ""}${x.r.nice.length ? "; nice to have: " + x.r.nice.join(", ") : ""}</span></div>
      <div class="small">Suggested: ${x.ids.length ? x.ids.map((id) => esc((S.people.find((p) => p.id === id) || { name: id }).name)).join(", ") : "<i>nobody</i>"}${x.correctEmpty ? ' <span class="pill good">correct: nobody meets every requirement</span>' : ""}</div>
      ${x.issues.concat(x.warns).map((i) => `<div class="small"><span class="pill ${i.k === "note" ? "info" : x.status === "warn" ? "warn" : "bad"}">${esc(i.k)}</span> ${esc(i.t)}</div>`).join("")}</div>`).join("");
    $("ag-heat").innerHTML = heat(S, C.L);
    $("ag-team").innerHTML = `<div class="tablewrap"><table><tr><th>Person</th><th>Level</th><th>Skills</th><th>Certifications</th><th>Languages</th><th>Existing allocations</th></tr>${S.people.map((p) => `<tr><td><b>${esc(p.name)}</b> <span class="mono note">${p.id}</span></td><td>${LEVEL[p.level]}</td><td class="small">${p.skills.join(", ")}</td><td class="small">${p.certs.join(", ") || "-"}</td><td class="small">${p.langs.join(", ")}</td><td class="small">${p.allocs.map((a) => `${esc(a.project)} ${a.hours} h W${a.from} to W${a.to}`).join("; ") || "none"}${p.off.length ? `; leave W${p.off.join(", W")}` : ""}${p.cap !== 37.5 ? `; capacity ${p.cap} h` : ""}</td></tr>`).join("")}</table></div>`;
    $("ag-title").textContent = `${S.name}: ${S.what}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("ag-check").onclick = () => { try { own = JSON.parse($("ag-ta").value); cur.v = "My own suggestions"; $("ag-msg").textContent = ""; render(); } catch (e) { $("ag-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    render();
  });
})();
