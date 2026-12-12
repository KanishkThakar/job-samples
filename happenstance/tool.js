/* People-search relevance set (demo). A synthetic network of 90 people (12 direct contacts, the rest one hop away),
   eight plain-language queries with matches graded 0-3 by a written rubric, three ranking releases (keyword TF-IDF,
   parsed query with a heavy warm-path boost, parsed query that ignores the "ideally" part) and a scorer for
   precision at 5 and NDCG at 10. Every person, company and path is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r = rng(90210); const pick = (a) => a[Math.floor(r() * a.length)];
  const ROLES = { backend: "backend engineer", ml: "ML engineer", designer: "product designer", growth: "growth marketer", recruiter: "recruiter", sales: "sales lead", ds: "data scientist", founder: "founder" };
  const SKILLS = { backend: ["payments", "Go", "Postgres", "distributed systems", "public APIs"], ml: ["recommendation systems", "search ranking", "NLP", "computer vision", "MLOps"], designer: ["design systems", "user research", "mobile apps"], growth: ["product-led growth", "launches", "SEO", "paid acquisition"], recruiter: ["data hiring", "engineering hiring", "executive search"], sales: ["enterprise sales", "channel partners", "school partnerships"], ds: ["experimentation", "forecasting", "recommendation systems"], founder: ["fundraising", "hiring a first team"] };
  const CITIES = ["Berlin", "London", "Bengaluru", "Mumbai", "Toronto", "Austin"], INDS = ["fintech", "healthtech", "climate", "ecommerce", "devtools", "edtech"], LEVELS = ["junior", "mid-level", "senior", "lead"];
  const FIRST = ["Asha", "Rohan", "Meera", "Kabir", "Lena", "Jonas", "Priya", "Arjun", "Sofia", "Malik", "Ines", "Tomas", "Nadia", "Vikram", "Elif", "Owen", "Zara", "Dev", "Hana", "Luca", "Mira", "Sam", "Yara", "Ravi", "Clara", "Felix", "Anya", "Omar", "Tara", "Ben"];
  const P = []; let nameN = 0;
  const add = (o) => { const n = P.length; P.push({ id: "N" + String(n + 1).padStart(2, "0"), name: `${FIRST[nameN % FIRST.length]} ${"BDFGHKLMNPRSTVW"[Math.floor(nameN / FIRST.length) % 15]}.`, angel: false, invests: [], founder: false, exited: false, prev: null, ...o }); nameN += 7; };
  // Planted people for each query: exact fits, fits without the "ideally" part, and near misses.
  const S = (role, level, city, inds, skills, extra) => add({ role, level, city, inds, skills, ...(extra || {}) });
  S("backend", "senior", "Berlin", ["fintech"], ["payments", "Go"]); S("backend", "mid-level", "Berlin", ["ecommerce"], ["payments", "Postgres"]); S("backend", "lead", "London", ["fintech"], ["payments", "distributed systems"], { prev: "Berlin" }); S("sales", "senior", "Berlin", ["fintech"], ["enterprise sales"], { note: "sells payments software" });
  S("founder", "lead", "London", ["climate"], ["fundraising"], { angel: true, invests: ["climate", "devtools"], founder: true }); S("growth", "senior", "Austin", ["ecommerce"], ["SEO"], { angel: true, invests: ["climate"] }); S("ds", "senior", "Toronto", ["climate"], ["forecasting"]);
  S("designer", "senior", "London", ["healthtech"], ["user research"]); S("designer", "mid-level", "Bengaluru", ["healthtech", "fintech"], ["mobile apps"]); S("designer", "lead", "London", ["edtech"], ["design systems"]); S("ml", "mid-level", "London", ["healthtech"], ["computer vision"]);
  S("ml", "senior", "Bengaluru", ["ecommerce"], ["recommendation systems", "MLOps"]); S("ml", "junior", "Mumbai", ["edtech"], ["recommendation systems"]); S("ds", "senior", "Berlin", ["ecommerce"], ["recommendation systems", "experimentation"]); S("ml", "lead", "Austin", ["devtools"], ["NLP", "search ranking"]);
  S("founder", "lead", "Mumbai", ["ecommerce"], ["hiring a first team"], { founder: true, exited: true, angel: true, invests: ["ecommerce"] }); S("founder", "lead", "Bengaluru", ["ecommerce"], ["fundraising"], { founder: true, exited: true }); S("founder", "lead", "Berlin", ["ecommerce"], ["fundraising"], { founder: true }); S("growth", "lead", "London", ["ecommerce"], ["paid acquisition"], { note: "helped sell an ecommerce company as head of growth" });
  S("recruiter", "senior", "Toronto", ["fintech"], ["data hiring"]); S("recruiter", "mid-level", "Toronto", ["healthtech"], ["data hiring"]); S("recruiter", "senior", "Austin", ["devtools"], ["data hiring"], { prev: "Toronto" }); S("ds", "mid-level", "Toronto", ["fintech"], ["experimentation"]);
  S("growth", "senior", "Bengaluru", ["devtools"], ["launches", "product-led growth"]); S("growth", "mid-level", "Berlin", ["devtools"], ["SEO"]); S("growth", "senior", "Austin", ["edtech"], ["launches"]); S("backend", "senior", "Austin", ["devtools"], ["public APIs"], { note: "ran a developer launch" });
  S("sales", "senior", "Mumbai", ["edtech"], ["school partnerships"]); S("sales", "junior", "Mumbai", ["edtech"], ["channel partners"]); S("sales", "lead", "Bengaluru", ["edtech"], ["enterprise sales"], { prev: "Mumbai" }); S("growth", "mid-level", "Mumbai", ["edtech"], ["paid acquisition"]);
  while (P.length < 90) { const role = pick(Object.keys(ROLES)); const f = role === "founder"; S(role, f ? "lead" : pick(LEVELS), pick(CITIES), r() < 0.3 ? [pick(INDS), pick(INDS)].filter((v, i, a) => a.indexOf(v) === i) : [pick(INDS)], [pick(SKILLS[role])], { founder: f, exited: f && r() < 0.3, angel: r() < 0.12, invests: r() < 0.12 ? [pick(INDS)] : [], prev: r() < 0.25 ? pick(CITIES) : null }); }
  P.forEach((p) => { if (p.angel && !p.invests.length) p.invests = [pick(INDS)]; if (p.prev === p.city) p.prev = null; });
  // Warm paths: 12 direct contacts (eight of them near misses for some query), everyone else reached through one of them.
  const REL = ["worked together for 2 years", "college friend", "former manager", "met at a meetup", "co-founded a side project", "shared an investor"];
  const rest = P.slice(31).map((p) => p.id).sort(() => r() - 0.5), direct = new Set(["N03", "N04", "N06", "N10", "N19", "N22", "N27", "N30"].concat(rest.slice(0, 4)));
  P.forEach((p) => { p.rel = pick(REL); p.strong = !/meetup|investor/.test(p.rel); if (direct.has(p.id)) p.deg = 1; else { const vid = pick([...direct]); p.deg = 2; p.via = P.find((x) => x.id === vid); } });
  // Profiles are written the way people write them: different words for the same role, skill or city.
  const ALT = { backend: ["backend engineer", "server-side developer", "platform engineer"], ml: ["ML engineer", "machine learning engineer", "applied scientist"], designer: ["product designer", "UX designer"], growth: ["growth marketer", "growth marketing manager", "demand gen marketer"], recruiter: ["recruiter", "talent partner"], sales: ["sales lead", "account executive", "partnerships manager"], ds: ["data scientist", "applied statistician"], founder: ["founder", "co-founder and CEO"],
    payments: ["payments", "payment rails", "billing and checkout"], "recommendation systems": ["recommendation systems", "recsys", "personalisation models"], "data hiring": ["data hiring", "hiring data scientists", "analytics recruiting"], "school partnerships": ["school partnerships", "selling to schools", "school district deals"], launches: ["launches", "launch campaigns", "go-to-market for new products"], Bengaluru: ["Bengaluru", "Bangalore"] };
  const r2 = rng(7), say = (w) => (ALT[w] ? ALT[w][Math.floor(r2() * ALT[w].length)] : w);
  const cap = (x) => x[0].toUpperCase() + x.slice(1);
  const bio = (p) => `${cap(p.role === "founder" ? say(p.role) : p.level + " " + say(p.role))} in ${say(p.city)}${p.prev ? `, previously ${say(p.prev)}` : ""}. Worked in ${p.inds.join(" and ")}. ${cap(p.skills.map(say).join(", "))}.${p.founder ? (p.exited ? ` Founded and sold a ${p.inds[0]} company.` : ` Founder of a ${p.inds[0]} startup.`) : ""}${p.angel ? ` Angel investor in ${p.invests.join(", ")} startups.` : ""}${p.note ? " " + cap(p.note) + "." : ""}`;
  P.forEach((p) => (p.bio = bio(p)));

  const senior = (p) => p.level === "senior" || p.level === "lead";
  const Qy = (id, text, must, nice) => ({ id, text, must, nice });
  const QUERIES = [
    Qy("Q1", "senior backend engineer in Berlin who has built payments systems", [(p) => p.role === "backend", (p) => p.city === "Berlin", (p) => p.skills.includes("payments")], [senior]),
    Qy("Q2", "an angel who backs climate startups, ideally a founder themselves", [(p) => p.angel, (p) => p.invests.includes("climate")], [(p) => p.founder]),
    Qy("Q3", "product designer who has worked in healthtech, ideally in London", [(p) => p.role === "designer", (p) => p.inds.includes("healthtech")], [(p) => p.city === "London"]),
    Qy("Q4", "an experienced ML engineer who has shipped recommendation systems", [(p) => p.role === "ml", (p) => p.skills.includes("recommendation systems")], [senior]),
    Qy("Q5", "a founder who sold an ecommerce company and now angel invests", [(p) => p.founder && p.exited, (p) => p.inds.includes("ecommerce")], [(p) => p.angel]),
    Qy("Q6", "recruiter in Toronto who hires data scientists", [(p) => p.role === "recruiter", (p) => p.skills.includes("data hiring"), (p) => p.city === "Toronto"], [senior]),
    Qy("Q7", "growth marketer who has run a devtools launch", [(p) => p.role === "growth", (p) => p.inds.includes("devtools")], [(p) => p.skills.includes("launches") || p.skills.includes("product-led growth")]),
    Qy("Q8", "someone in Mumbai who sells to schools in edtech", [(p) => p.role === "sales", (p) => p.inds.includes("edtech"), (p) => p.city === "Mumbai"], [(p) => p.skills.includes("school partnerships")]),
  ];
  // Gold grade: 3 = every must and a nice-to-have, 2 = every must, 1 = misses one must, 0 = otherwise.
  const grade = (q, p) => { const m = q.must.filter((f) => f(p)).length; return m === q.must.length ? (q.nice.some((f) => f(p)) ? 3 : 2) : m === q.must.length - 1 && m > 0 ? 1 : 0; };
  const GRADES = Object.fromEntries(QUERIES.map((q) => [q.id, Object.fromEntries(P.map((p) => [p.id, grade(q, p)]))]));

  // Rankers.
  const STOP = new Set("a an the in who has have and of to for with ideally themselves now someone".split(" "));
  const tok = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)).map((w) => w.replace(/s$/, ""));
  const DF = {}; P.forEach((p) => new Set(tok(p.bio)).forEach((w) => (DF[w] = (DF[w] || 0) + 1)));
  const vec = (ws) => { const v = {}; ws.forEach((w) => (v[w] = (v[w] || 0) + 1)); for (const w in v) v[w] *= Math.log((P.length + 1) / ((DF[w] || 0) + 1)) + 1; return v; };
  const cos = (a, b) => { let d = 0, na = 0, nb = 0; for (const w in a) { na += a[w] ** 2; if (b[w]) d += a[w] * b[w]; } for (const w in b) nb += b[w] ** 2; return d / (Math.sqrt(na * nb) || 1); };
  const BV = Object.fromEntries(P.map((p) => [p.id, vec(tok(p.bio))]));
  const rank = (score) => P.map((p) => [p.id, score(p)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 10).map(([id]) => id);
  const parsed = (q, p, useNice) => 2 * q.must.filter((f) => f(p)).length + (useNice && q.nice.some((f) => f(p)) ? 1 : 0);
  const warm = (p) => (p.deg === 1 ? 1 : 0.5) * (p.strong ? 1 : 0.6);
  const RANKERS = {
    "Keyword TF-IDF": (q) => { const qv = vec(tok(q.text)); return rank((p) => cos(qv, BV[p.id])); },
    "Parsed + warm boost": (q) => rank((p) => parsed(q, p, true) + 5 * warm(p)),
    "Parsed, warm tie-break": (q) => rank((p) => parsed(q, p, false) + 0.1 * warm(p)),
  };
  const RELEASES = Object.fromEntries(Object.entries(RANKERS).map(([n, f]) => [n, Object.fromEntries(QUERIES.map((q) => [q.id, f(q)]))]));

  function metrics(q, list) {
    const G = GRADES[q.id], g = list.map((id) => G[id] ?? 0);
    const dcg = (xs) => xs.slice(0, 10).reduce((s, x, i) => s + (2 ** x - 1) / Math.log2(i + 2), 0);
    const ideal = dcg(Object.values(G).sort((a, b) => b - a)), best = Math.max(...Object.values(G));
    const p5 = g.slice(0, 5).filter((x) => x >= 2).length / 5, p5max = Math.min(5, Object.values(G).filter((x) => x >= 2).length) / 5;
    const buried = g[0] < best && g.slice(1, 5).some((x) => x > g[0]);
    return { g, p5, p5max, ndcg: ideal ? dcg(g) / ideal : 0, top1: g[0] === best, buried, best };
  }
  let current = "Parsed + warm boost";
  const GC = ["#ecebe5", "#fdf1d8", "#e8eefe", "#e3f4ea"], GT = ["#5d6170", "#8a5a00", "#2f5bea", "#1f7a4d"];
  function run() {
    const msg = document.getElementById("hs-msg"); let rel;
    try { rel = JSON.parse(document.getElementById("hs-json").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    const M = QUERIES.map((q) => ({ q, m: metrics(q, Array.isArray(rel[q.id]) ? rel[q.id] : []) }));
    const avg = (k) => M.reduce((s, x) => s + x.m[k], 0) / M.length;
    const all = Object.fromEntries(Object.entries(RELEASES).map(([n, R]) => [n, QUERIES.map((q) => metrics(q, R[q.id]))]));
    document.getElementById("hs-stats").innerHTML = `<div class="card"><div class="label">NDCG@10</div><div class="stat">${avg("ndcg").toFixed(3)}</div><div class="note">Mean over ${QUERIES.length} queries; 1.000 is the ideal order.</div></div><div class="card"><div class="label">Precision@5</div><div class="stat">${avg("p5").toFixed(2)}</div><div class="note">Share of the top 5 graded 2 or 3. Best possible here: ${avg("p5max").toFixed(2)}, since some queries have fewer than 5 good matches.</div></div><div class="card"><div class="label">Better match buried under #1</div><div class="stat" style="color:${M.some((x) => x.m.buried) ? "var(--bad)" : "var(--good)"}">${M.filter((x) => x.m.buried).length}/${M.length}</div><div class="note">Queries where a match in ranks 2-5 outgrades rank 1.</div></div>`;
    document.getElementById("hs-cmp").innerHTML = `<table><tr><th>Ranking release</th><th>NDCG@10</th><th>P@5</th><th>Best match at #1</th><th>Buried better match</th></tr>${Object.entries(all).map(([n, ms]) => `<tr${n === current ? ' style="background:var(--accent-soft)"' : ""}><td>${esc(n)}</td><td class="mono">${(ms.reduce((s, m) => s + m.ndcg, 0) / ms.length).toFixed(3)}</td><td class="mono">${(ms.reduce((s, m) => s + m.p5, 0) / ms.length).toFixed(2)}</td><td class="mono">${ms.filter((m) => m.top1).length}/${ms.length}</td><td class="mono">${ms.filter((m) => m.buried).length}/${ms.length}</td></tr>`).join("")}</table>`;
    document.getElementById("hs-per").innerHTML = M.map(({ q, m }) => {
      const list = (Array.isArray(rel[q.id]) ? rel[q.id] : []).slice(0, 10);
      return `<div class="case ${m.buried ? "fail" : ""}"><div class="meta">${q.id} · NDCG@10 ${m.ndcg.toFixed(3)} · P@5 ${m.p5.toFixed(2)} ${m.buried ? '<span class="pill bad">better match buried</span>' : ""} ${m.top1 ? '<span class="pill good">best match at #1</span>' : ""}</div><div><b>“${esc(q.text)}”</b></div>
        <div style="margin-top:6px">${list.map((id, i) => { const p = P.find((x) => x.id === id); if (!p) return `<div class="small">${i + 1}. <span class="err">unknown id ${esc(id)}</span></div>`; const gr = GRADES[q.id][id]; return `<div class="small" style="display:flex;gap:8px;align-items:baseline;margin:3px 0"><span class="mono" style="width:22px">${i + 1}.</span><span class="pill" style="background:${GC[gr]};color:${GT[gr]}">grade ${gr}</span><span><b>${esc(p.name)}</b> <span class="note">${esc(p.bio)}</span><br><span class="note">Path: You → ${p.deg === 1 ? "" : esc(p.via.name) + " → "}${esc(p.name)} (${esc(p.rel)}${p.deg === 1 ? ", direct" : ""})</span></span></div>`; }).join("")}</div></div>`;
    }).join("");
  }
  function tabs() {
    const el = document.getElementById("hs-tabs");
    el.innerHTML = Object.keys(RELEASES).concat(["__own"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("hs-json").value = JSON.stringify(current === "__own" ? Object.fromEntries(QUERIES.map((q) => [q.id, []])) : RELEASES[current]); tabs(); run(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("hs-net").innerHTML = `<table><tr><th>ID</th><th>Person</th><th>Profile</th><th>Path</th></tr>${P.map((p) => `<tr><td class="mono">${p.id}</td><td>${esc(p.name)}</td><td class="small">${esc(p.bio)}</td><td class="small">${p.deg === 1 ? "direct" : "via " + esc(p.via.name)}</td></tr>`).join("")}</table>`;
    document.getElementById("hs-json").value = JSON.stringify(RELEASES[current]);
    document.getElementById("hs-go").onclick = run; tabs(); run();
  });
})();
