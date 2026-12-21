/* Course search and recommendation test set (demo). Synthetic course listings, learner histories and queries with
   hard cases planted on purpose. Each search version ranks every course for every query with a small frozen
   embedding model (cosine similarity), optional BM25 keyword scores and a learner-history profile, then the page
   scores recall@5, MRR and nDCG@5 against hand-marked answers and counts wrong levels, stale cohorts and courses
   already taken in the top 5. All courses, instructors, learners and queries are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const TODAY = "2027-01-11", K = 5;

  // ---- Catalog: invented courses. Two "clever title" courses are filed under the wrong category on purpose.
  const C = (id, title, category, level, delivery, start, length, instructor, desc) => ({ id, title, category, level, delivery, start, length, instructor, desc });
  const COURSES = [
    C("C901", "Evals 101: Testing LLM Features", "AI", "beginner", "Live", "2027-01-25", "3 weeks", "Odile Varnacke", "a beginner introduction to llm evals: write test cases, grade outputs and catch regressions before launch"),
    C("C902", "Evals at Scale: Judges, Drift and Error Analysis", "AI", "advanced", "Live", "2027-02-01", "6 weeks", "Pellam Quist", "advanced llm evals for engineers: llm judges, error analysis, drift monitoring and eval pipelines in production"),
    C("C903", "Practical Evals for Product Teams", "Product", "intermediate", "Self-paced", null, "Start anytime", "Maru Tenhallow", "eval design for product managers: success metrics, test sets and review loops for llm features"),
    C("C904", "Agent Builders Cohort", "AI", "intermediate", "Live", "2027-01-04", "5 weeks", "Brisk Allardyce", "build ai agents with tools, memory and planning; ship a working agent by week five"),
    C("C905", "Agents from Scratch", "AI", "intermediate", "Self-paced", null, "Start anytime", "Brisk Allardyce", "build ai agents step by step: tool calling, memory, planning and agent evals, at your own pace"),
    C("C906", "Agent Builders Cohort, February", "AI", "intermediate", "Live", "2027-02-08", "5 weeks", "Brisk Allardyce", "the next cohort: build ai agents with tools, memory and planning; ship a working agent"),
    C("C907", "Retrieval Systems That Answer Correctly", "Engineering", "intermediate", "Live", "2027-01-20", "4 weeks", "Juno Pethwick", "rag for engineers: chunking, embeddings, vector search, reranking and retrieval evals for llm apps"),
    C("C908", "Traffic Lights: Status Reporting Leaders Trust", "Leadership", "intermediate", "Live", "2027-01-27", "2 weeks", "Corin Ashvale", "rag status reporting for program managers: red amber green updates, risk logs and weekly exec reviews"),
    C("C909", "Quillstack in a Week", "Engineering", "intermediate", "Live", "2027-02-03", "1 week", "Tamsin Okoroafor-Lyle", "hands-on quillstack: install quillstack, connect your repo, write task specs and review what it ships"),
    C("C910", "Coding Agents for Engineers", "Engineering", "intermediate", "Live", "2027-01-26", "3 weeks", "Pellam Quist", "use coding agents on a real codebase: agent pull requests, code review and test coverage"),
    C("C911", "Ship of Theseus", "Leadership", "advanced", "Live", "2027-01-29", "4 weeks", "Ravel Dunmore", "refactor a legacy codebase without a rewrite: strangler patterns, characterisation tests and safe migrations"),
    C("C912", "The Empty Chair", "Leadership", "beginner", "Self-paced", null, "Start anytime", "Ines Halvorcamp", "run customer interviews that change decisions: recruiting, question design and synthesis of interview notes"),
    C("C913", "Customer Discovery Sprint", "Product", "intermediate", "Live", "2027-01-18", "2 weeks", "Maru Tenhallow", "product discovery: assumption mapping, customer interviews and prototype tests"),
    C("C914", "Design Systems That Scale", "Design", "intermediate", "Live", "2027-01-21", "4 weeks", "Sefa Mornington", "ds governance for design teams: tokens, component libraries, contribution models and design system adoption"),
    C("C915", "Data Science Interview Prep", "Engineering", "intermediate", "Self-paced", null, "Start anytime", "Kito Brannagh", "ds interview prep: statistics, sql, machine learning case questions and take-home data science projects"),
    C("C916", "Product Strategy Foundations", "Product", "beginner", "Live", "2027-01-19", "3 weeks", "Lio Farrowmere", "product strategy for new product managers: vision, positioning, bets and roadmaps"),
    C("C917", "Strategy for Senior PMs", "Product", "advanced", "Live", "2027-02-02", "4 weeks", "Lio Farrowmere", "advanced product strategy for senior product leaders: portfolio bets, pricing and competitive moves"),
    C("C918", "Discovery Calls That Convert", "GTM", "intermediate", "Live", "2027-01-26", "3 weeks", "Dace Wolverton", "sales discovery calls: qualification, pipeline reviews and closing for founders and account executives"),
    C("C919", "Outbound Pipeline Engine", "GTM", "intermediate", "Self-paced", null, "Start anytime", "Dace Wolverton", "build outbound pipeline: prospect lists, sequences, sales cadences and pipeline metrics"),
    C("C920", "Storytelling for Technical Presenters", "Leadership", "beginner", "Live", "2027-01-28", "2 weeks", "Ines Halvorcamp", "presentation storytelling for engineers and analysts: structure a talk, design slides and present with confidence"),
    C("C921", "Launch Marketing Playbook", "Marketing", "beginner", "Live", "2027-01-22", "3 weeks", "Noor Abelard-Quince", "plan a product launch: messaging, launch marketing channels, positioning and a launch calendar"),
    C("C922", "Release Engineering Bootcamp", "Engineering", "intermediate", "Live", "2027-01-24", "3 weeks", "Juno Pethwick", "ship code safely: release trains, feature flags, launch checklists and rollback plans for engineers"),
    C("C923", "User Research Synthesis", "Design", "intermediate", "Self-paced", null, "Start anytime", "Sefa Mornington", "user research synthesis: affinity mapping, insight statements and research reports"),
    C("C924", "Analytics for PMs", "Product", "beginner", "Self-paced", null, "Start anytime", "Kito Brannagh", "product analytics basics: metrics, funnels, retention and dashboards for product managers"),
    C("C925", "Prototyping with AI Tools", "Design", "beginner", "Live", "2027-01-30", "2 weeks", "Sefa Mornington", "prototype product ideas fast with ai tools, no code needed, for designers"),
    C("C926", "AI Security Basics", "Engineering", "beginner", "Live", "2027-01-08", "3 weeks", "Halden Rusk", "security for llm apps: prompt injection, data leaks and red teaming basics"),
    C("C927", "Securing LLM Apps", "Engineering", "intermediate", "Self-paced", null, "Start anytime", "Halden Rusk", "llm security in depth: prompt injection defences, data leak tests, red teaming and security reviews"),
    C("C928", "Executive Presence for New Managers", "Leadership", "beginner", "Live", "2027-02-04", "2 weeks", "Corin Ashvale", "leadership communication for new managers: executive presence, running meetings, weekly updates and giving feedback"),
    C("C929", "Career Switch into Product", "Product", "beginner", "Live", "2027-01-31", "4 weeks", "Lio Farrowmere", "move into product management from engineering, design or marketing: portfolio, interviews and first 90 days"),
    C("C930", "Advanced Agent Architectures", "AI", "advanced", "Live", "2027-02-10", "5 weeks", "Brisk Allardyce", "multi agent systems, planning, agent evals and production agent architecture for senior engineers"),
  ];
  const byId = Object.fromEntries(COURSES.map((c) => [c.id, c]));
  const stale = (c) => c.delivery === "Live" && c.start < TODAY; // cohort already started

  const LEARNERS = {
    "L-901": { role: "New product manager", history: ["C924"] },
    "L-902": { role: "Backend engineer", history: ["C901", "C910"] },
    "L-903": { role: "Program manager", history: ["C928"] },
    "L-904": { role: "Product designer", history: ["C925", "C923"] },
    "L-905": { role: "Data analyst", history: ["C924"] },
    "L-906": { role: "Founder", history: ["C919"] },
    "L-907": { role: "Engineer moving into marketing", history: ["C907", "C910"] },
    "L-908": { role: "First-time learner", history: [] },
  };

  // ---- Queries, each marked by hand: `first` should rank first (gain 2), `ok` is acceptable (gain 1).
  const TAGS = { tool: "New tool name", acro: "Ambiguous acronym", level: "Level mismatch", clever: "Clever title", taken: "Already taken", started: "Cohort already started", plain: "Plain query" };
  const Q = (id, text, learner, tag, level, first, ok, why) => ({ id, text, learner, tag, level, first, ok, why });
  const QUERIES = [
    Q("Q01", "getting started with quillstack", "L-908", "tool", null, ["C909"], ["C910"], "Quillstack is newer than the embedding model, so the word carries no vector at all."),
    Q("Q02", "quillstack task specs", "L-901", "tool", null, ["C909"], [], "Only the course text names the tool; the embedding sees 'task specs' and nothing else."),
    Q("Q03", "RAG templates", "L-903", "acro", null, ["C908"], [], "For a program manager RAG means red, amber, green status, not retrieval."),
    Q("Q04", "RAG for support docs", "L-903", "acro", null, ["C907"], [], "Same program manager, but here the words around it point to retrieval."),
    Q("Q05", "ds governance", "L-904", "acro", null, ["C914"], [], "For a designer DS means design system; the model learned it as data science."),
    Q("Q06", "intro to evals for beginners", "L-908", "level", "beginner", ["C901"], ["C903"], "The advanced evals course uses the word evals more often than the beginner one."),
    Q("Q07", "product strategy for beginners", "L-901", "level", "beginner", ["C916"], ["C929"], "The senior strategy course matches the topic but not the level."),
    Q("Q08", "advanced agent architecture", "L-902", "level", "advanced", ["C930"], ["C905", "C906"], "Several intermediate agent courses share the topic words."),
    Q("Q09", "refactoring legacy code", "L-902", "clever", null, ["C911"], [], "'Ship of Theseus' is filed under Leadership; only its description says what it teaches."),
    Q("Q10", "how to run customer interviews", "L-901", "clever", null, ["C912"], ["C913"], "'The Empty Chair' is a research course filed under Leadership."),
    Q("Q11", "llm evals course", "L-902", "taken", null, ["C902"], ["C903"], "This learner already took Evals 101, the closest match by text."),
    Q("Q12", "user research synthesis", "L-904", "taken", null, ["C912"], ["C913"], "The course with this exact title is in the learner's history."),
    Q("Q13", "build ai agents", "L-908", "started", null, ["C905", "C906"], ["C930"], "The January cohort started on 4 Jan and has the closest text."),
    Q("Q14", "llm security", "L-905", "started", null, ["C927"], [], "AI Security Basics started on 8 Jan; the self-paced course is still open."),
    Q("Q15", "sales discovery calls", "L-906", "plain", null, ["C918"], [], "Plain query. Should work in every version."),
    Q("Q16", "product analytics dashboards", "L-908", "plain", null, ["C924"], [], "Plain query. Should work in every version."),
    Q("Q17", "launch plan", "L-907", "plain", null, ["C921"], [], "Plain query from a learner whose history is all engineering."),
    Q("Q18", "executive presence for new managers", "L-906", "plain", null, ["C928"], [], "Plain query. Should work in every version."),
  ];

  // ---- A tiny frozen embedding model: known words map to concept directions plus a seeded per-word offset.
  // Words it never saw (new tool names, coinages) get no vector, which is how a frozen model behaves.
  const CONCEPTS = "agent eval llm retrieval product code data design research leadership comms gtm marketing strategy status legacy begin adv career proto security analytics".split(" ");
  const VOCAB = {};
  const add = (concept, words, w = 1) => words.split(" ").forEach((x) => { (VOCAB[x] = VOCAB[x] || []).push([CONCEPTS.indexOf(concept), w]); });
  add("agent", "agent agentic planning memory multi"); add("agent", "tool calling workflow", 0.5);
  add("eval", "eval evaluation grade judge regression drift error coverage"); add("eval", "test case", 0.5);
  add("llm", "llm ai prompt genai model gpt"); add("llm", "rag embedding", 0.4);
  add("retrieval", "retrieval rag vector search chunking reranking embedding answer doc support");
  add("product", "product pm feature spec roadmap prd"); add("product", "discovery ship launch idea", 0.5);
  add("code", "code codebase coding engineer engineering repo pull software developer migration release rollback flag backend app pipeline"); add("code", "test system tool", 0.3);
  add("data", "data ds science statistic sql machine learning analyst take-home");
  add("design", "design designer component token library ux ui slide"); add("design", "system", 0.4);
  add("research", "research user interview customer synthesis insight affinity recruiting note question assumption"); add("research", "discovery", 0.5);
  add("leadership", "leadership leader manager management team executive exec feedback meeting governance influence decision"); add("leadership", "senior", 0.5);
  add("comms", "storytelling story presentation present presenter communication talk confidence messaging message");
  add("gtm", "sales pipeline outbound prospect closing qualification account sequence cadence founder call convert");
  add("marketing", "marketing channel positioning campaign brand calendar plan"); add("marketing", "launch", 0.8);
  add("strategy", "strategy vision bet portfolio pricing competitive move roadmap");
  add("status", "status reporting report update weekly risk program amber green log traffic light"); add("status", "red", 0.6);
  add("legacy", "legacy refactor refactoring rewrite strangler characterisation");
  add("begin", "beginner intro introduction basic basics foundation first new start getting 101 step");
  add("adv", "advanced depth scale production architecture"); add("adv", "senior", 0.5);
  add("career", "career switch job portfolio"); add("career", "interview", 0.4);
  add("proto", "prototype prototyping mockup");
  add("security", "security securing injection leak teaming defence attack"); add("security", "red", 0.3);
  add("analytics", "analytics analytic metric funnel retention dashboard kpi");
  const NOISE = 12, DIM = CONCEPTS.length + NOISE;
  function hash(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  const stem = (w) => (w.endsWith("ies") && w.length > 4 ? w.slice(0, -3) + "y" : w.endsWith("s") && w.length > 3 && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w);
  const tokens = (t) => t.toLowerCase().split(/[^a-z0-9-]+/).filter(Boolean).map(stem);
  const wordVecCache = {};
  function wordVec(w) {
    if (!VOCAB[w]) return null;
    if (wordVecCache[w]) return wordVecCache[w];
    const v = new Array(DIM).fill(0), r = rng(hash(w));
    const noise = Array.from({ length: DIM }, () => gauss(r)); const nn = Math.hypot(...noise);
    for (let i = 0; i < DIM; i++) v[i] = 0.3 * noise[i] / nn;  // per-word offset of length 0.3
    for (const [c, wt] of VOCAB[w]) v[c] += wt;
    return (wordVecCache[w] = v);
  }
  const norm = (v) => Math.hypot(...v);
  function embed(text) {
    const v = new Array(DIM).fill(0); let known = 0;
    for (const w of tokens(text)) { const wv = wordVec(w); if (!wv) continue; known++; for (let i = 0; i < DIM; i++) v[i] += wv[i]; }
    const n = norm(v); return { v: n ? v.map((x) => x / n) : v, known };
  }
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const cosine = (a, b) => { const na = norm(a), nb = norm(b); return na && nb ? dot(a, b) / (na * nb) : 0; };

  // ---- BM25 over title + description (keyword match sees every token, known to the model or not).
  const DOCS = COURSES.map((c) => tokens(c.title + " " + c.desc));
  const AVGDL = DOCS.reduce((s, d) => s + d.length, 0) / DOCS.length;
  const DF = {}; DOCS.forEach((d) => new Set(d).forEach((w) => (DF[w] = (DF[w] || 0) + 1)));
  function bm25(query, di, k1 = 1.2, b = 0.75) {
    const d = DOCS[di], N = DOCS.length; let s = 0;
    for (const w of new Set(tokens(query))) { const f = d.filter((x) => x === w).length; if (!f) continue; const idf = Math.log(1 + (N - DF[w] + 0.5) / (DF[w] + 0.5)); s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.length / AVGDL)); }
    return s;
  }
  const TITLE_VEC = COURSES.map((c) => embed(c.title + " " + c.category).v);
  const FULL_VEC = COURSES.map((c) => embed(c.title + " " + c.desc).v);
  function profile(learner) {
    const h = LEARNERS[learner].history; if (!h.length) return null;
    const v = new Array(DIM).fill(0); h.forEach((id) => FULL_VEC[COURSES.indexOf(byId[id])].forEach((x, i) => (v[i] += x / h.length))); return v;
  }
  // Acronyms with more than one sense in this catalog. v3 picks the sense closest to the learner's past courses.
  const SENSES = { rag: ["retrieval augmented generation", "red amber green status"], ds: ["data science", "design system"] };
  function rewrite(text, learner) {
    const pv = profile(learner); if (!pv) return { text, swaps: [] };
    const swaps = [];
    const out = text.split(/\s+/).map((w) => { const s = SENSES[w.toLowerCase()]; if (!s) return w; const best = s.map((x) => [x, cosine(embed(x).v, pv)]).sort((a, b) => b[1] - a[1])[0][0]; swaps.push([w, best]); return best; }).join(" ");
    return { text: out, swaps };
  }
  function levelIntent(text) { const t = tokens(text); if (t.some((w) => ["beginner", "intro", "introduction", "basic", "basics", "101"].includes(w))) return "beginner"; if (t.some((w) => ["advanced", "senior"].includes(w))) return "advanced"; return null; }

  // ---- Search versions. Each returns a full ranking with the parts of every score.
  const VERSIONS = {
    "v1 title embedding": { field: "title", lex: 0, prof: 0, dropTaken: false, dropStale: false, levelPenalty: 0, note: "Cosine similarity between the query and each course's title and category. No filters." },
    "v2 full text + filters": { field: "full", lex: 0, prof: 0, dropTaken: true, dropStale: true, levelPenalty: 0.3, note: "Embeds title and description, drops courses already taken and cohorts already started, and subtracts 0.3 when a course's level contradicts a level word in the query." },
    "v3 hybrid + history": { field: "full", lex: 0.35, prof: 0.25, expand: true, dropTaken: true, dropStale: true, levelPenalty: 0.3, note: "v2 plus a BM25 keyword score (scaled to 0..1 per query, weight 0.35), similarity to the learner's past courses (weight 0.25), and acronyms rewritten to the sense closest to those past courses." },
  };
  function rank(q, cfg) {
    const rw = cfg.expand ? rewrite(q.text, q.learner) : { text: q.text, swaps: [] }, qt = rw.text;
    const qv = embed(qt), L = LEARNERS[q.learner], pv = cfg.prof ? profile(q.learner) : null, intent = levelIntent(qt);
    const lexRaw = COURSES.map((_, i) => (cfg.lex ? bm25(qt, i) : 0)); const lexMax = Math.max(...lexRaw) || 1;
    const rows = [];
    COURSES.forEach((c, i) => {
      if (cfg.dropTaken && L.history.includes(c.id)) return;
      if (cfg.dropStale && stale(c)) return;
      const cos = cosine(qv.v, cfg.field === "title" ? TITLE_VEC[i] : FULL_VEC[i]);
      const lex = lexRaw[i] / lexMax, prof = pv ? cosine(pv, FULL_VEC[i]) : 0;
      const pen = cfg.levelPenalty && intent && c.level !== "intermediate" && c.level !== intent ? cfg.levelPenalty : 0;
      rows.push({ id: c.id, cos, lex, prof, pen, score: (1 - cfg.lex) * cos + cfg.lex * lex + cfg.prof * prof - pen });
    });
    rows.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
    return { rows, known: qv.known, intent, swaps: rw.swaps, text: qt };
  }

  // ---- Metrics. Gains: 2 for `first`, 1 for `ok`, 0 otherwise.
  const gain = (q, id) => (q.first.includes(id) ? 2 : q.ok.includes(id) ? 1 : 0);
  const dcg = (gains) => gains.reduce((s, g, i) => s + (Math.pow(2, g) - 1) / Math.log2(i + 2), 0);
  function ndcgAt(q, ids, k) { const ideal = q.first.map(() => 2).concat(q.ok.map(() => 1)).slice(0, k); const id = dcg(ideal); return id ? dcg(ids.slice(0, k).map((x) => gain(q, x))) / id : 0; }
  function recallAt(q, ids, k) { const rel = q.first.concat(q.ok); return rel.filter((x) => ids.slice(0, k).includes(x)).length / rel.length; }
  function rr(q, ids) { const i = ids.findIndex((x) => q.first.includes(x)); return i < 0 ? 0 : 1 / (i + 1); }
  const wrongLevel = (q, c) => q.level && c.level !== "intermediate" && c.level !== q.level;
  function evaluate(cfg) {
    const per = QUERIES.map((q) => {
      const r = rank(q, cfg), ids = r.rows.map((x) => x.id), top = ids.slice(0, K).map((id) => byId[id]), top3 = top.slice(0, 3);
      const nStale = top.filter(stale).length, nTaken = top.filter((c) => LEARNERS[q.learner].history.includes(c.id)).length, nWrong = top.filter((c) => wrongLevel(q, c)).length;
      const reasons = [];
      if (!q.first.includes(ids[0])) reasons.push(`top result is ${ids[0]}, should be ${q.first.join(" or ")}`);
      if (top3.some(stale)) reasons.push("a started cohort in the top 3");
      if (top3.some((c) => LEARNERS[q.learner].history.includes(c.id))) reasons.push("a course already taken in the top 3");
      if (top3.some((c) => wrongLevel(q, c))) reasons.push("a wrong-level course in the top 3");
      return { q, r, ids, recall: recallAt(q, ids, K), rr: rr(q, ids), ndcg: ndcgAt(q, ids, K), nStale, nTaken, nWrong, pass: !reasons.length, reasons };
    });
    const mean = (k) => per.reduce((s, p) => s + p[k], 0) / per.length, sum = (k) => per.reduce((s, p) => s + p[k], 0);
    return { per, recall: mean("recall"), mrr: mean("rr"), ndcg: mean("ndcg"), stale: sum("nStale"), taken: sum("nTaken"), wrong: sum("nWrong"), passed: per.filter((p) => p.pass).length };
  }

  // ---- UI
  const $ = (id) => document.getElementById(id);
  const state = { ver: "v1 title embedding", q: "Q01", custom: { field: "full", lex: 0.35, prof: 0.25, expand: true, dropTaken: true, dropStale: true, levelPenalty: 0.3, note: "Your own weights. Move the sliders and every score below updates." } };
  const cfgOf = (name) => (name === "Custom" ? state.custom : VERSIONS[name]);
  const f3 = (x) => x.toFixed(3);
  const pill = (cls, t) => `<span class="pill ${cls}">${t}</span>`;
  function render() {
    const names = Object.keys(VERSIONS).concat("Custom");
    $("mav-tabs").innerHTML = names.map((n) => `<button data-v="${esc(n)}" class="${n === state.ver ? "on" : ""}">${esc(n)}</button>`).join("");
    $("mav-custom").style.display = state.ver === "Custom" ? "flex" : "none";
    const all = Object.fromEntries(names.map((n) => [n, evaluate(cfgOf(n))])), E = all[state.ver], base = all["v1 title embedding"];
    $("mav-note").textContent = cfgOf(state.ver).note;
    const delta = (k, lowerBetter, digits) => { if (state.ver === "v1 title embedding") return ""; const d = E[k] - base[k]; if (Math.abs(d) < 1e-9) return `<small>same as v1</small>`; const good = lowerBetter ? d < 0 : d > 0; return `<small style="color:var(--${good ? "good" : "bad"})">${d > 0 ? "+" : ""}${digits ? d.toFixed(digits) : d} vs v1</small>`; };
    $("mav-stats").innerHTML = [
      ["Queries passed", `${E.passed}/${QUERIES.length}`, delta("passed", false, 0), "Top result is a course marked to rank first, and no started cohort, taken course or wrong level in the top 3."],
      ["Recall@5", f3(E.recall), delta("recall", false, 3), "Share of marked courses (first and acceptable) found in the top 5, averaged over queries."],
      ["MRR", f3(E.mrr), delta("mrr", false, 3), "Mean of 1 / rank of the first course marked to rank first."],
      ["nDCG@5", f3(E.ndcg), delta("ndcg", false, 3), "Graded: gain 3 for first, 1 for acceptable, log2 position discount, divided by the ideal order."],
      ["Wrong levels shown", E.wrong, delta("wrong", true, 0), "Beginner courses for an advanced query, or the reverse, counted across all top-5 lists."],
      ["Stale cohorts / taken shown", `${E.stale} / ${E.taken}`, "", `Live cohorts that started before ${TODAY}, and courses already in the learner's history, in all top-5 lists.`],
    ].map(([l, v, d, n]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v} ${d}</div><div class="note">${n}</div></div>`).join("");
    const tagRows = Object.entries(TAGS).map(([t, label]) => { const qs = QUERIES.filter((q) => q.tag === t); return `<tr><td>${label} <span class="note">(${qs.length})</span></td>${names.map((n) => { const p = all[n].per.filter((x) => x.q.tag === t && x.pass).length; return `<td class="mono"${n === state.ver ? ' style="background:var(--accent-soft)"' : ""}>${pill(p === qs.length ? "good" : p ? "warn" : "bad", `${p}/${qs.length}`)}</td>`; }).join("")}</tr>`; }).join("");
    $("mav-tags").innerHTML = `<table><tr><th>Hard case</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>${tagRows}</table>`;
    renderQuery(E);
    const fails = E.per.filter((p) => !p.pass);
    $("mav-fails").innerHTML = `<div class="label">Failing queries in ${esc(state.ver)} (${fails.length})</div>` + (fails.length ? fails.map((p) => `<div class="case fail"><b class="mono">${p.q.id}</b> ‘${esc(p.q.text)}’ ${pill("info", TAGS[p.q.tag])}<div class="meta">${esc(p.reasons.join("; "))}</div></div>`).join("") : `<div class="case pass">Every query passes.</div>`);
  }
  function renderQuery(E) {
    const p = E.per.find((x) => x.q.id === state.q), q = p.q, L = LEARNERS[q.learner];
    const rows = p.r.rows.slice(0, K).map((r, i) => {
      const c = byId[r.id], g = gain(q, r.id);
      const tags = [g === 2 ? pill("good", "should rank first") : g === 1 ? pill("info", "acceptable") : "", stale(c) ? pill("bad", `started ${c.start}`) : "", L.history.includes(c.id) ? pill("bad", "already taken") : "", wrongLevel(q, c) ? pill("warn", `${c.level}`) : ""].join(" ");
      return `<tr><td>${i + 1}</td><td><b>${esc(c.title)}</b> <span class="note mono">${c.id}</span><div class="small note">${c.category} · ${c.level} · ${c.delivery}${c.start ? ` · starts ${c.start}` : ""} · ${c.length} · ${esc(c.instructor)}</div><div>${tags}</div></td><td class="mono small">cos ${f3(r.cos)}${r.lex ? `<br>bm25 ${f3(r.lex)}` : ""}${r.prof ? `<br>hist ${f3(r.prof)}` : ""}${r.pen ? `<br>level −${r.pen}` : ""}<br><b>${f3(r.score)}</b></td></tr>`;
    }).join("");
    $("mav-res").innerHTML = `<div class="tablewrap"><table><tr><th>#</th><th>Course</th><th>Score</th></tr>${rows}</table></div>`;
    $("mav-why").innerHTML = `<div class="card"><div class="label">${pill("info", TAGS[q.tag])} ${q.id}</div><div class="mono">‘${esc(q.text)}’</div>
      <p class="small">${esc(q.why)}</p>
      <div class="small"><b>Learner</b> ${q.learner}, ${esc(L.role)}. Took: ${L.history.length ? L.history.map((id) => `${esc(byId[id].title)}`).join("; ") : "nothing yet"}.</div>
      <div class="small" style="margin-top:6px"><b>Marked to rank first:</b> ${q.first.map((id) => esc(byId[id].title)).join("; ")}${q.ok.length ? `<br><b>Acceptable:</b> ${q.ok.map((id) => esc(byId[id].title)).join("; ")}` : ""}</div>
      <div class="small" style="margin-top:6px"><b>Query words the embedding knows:</b> ${p.r.known} of ${tokens(p.r.text).length}${p.r.intent ? ` · level word read as <b>${p.r.intent}</b>` : ""}${p.r.swaps.length ? `<br><b>Rewritten:</b> ${p.r.swaps.map(([a, b]) => `${esc(a)} → ‘${esc(b)}’`).join(", ")}` : ""}</div>
      <div class="row small" style="margin-top:8px;gap:8px">${pill(p.pass ? "good" : "bad", p.pass ? "pass" : "fail")} recall@5 ${f3(p.recall)} · RR ${f3(p.rr)} · nDCG@5 ${f3(p.ndcg)}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("mav-q").innerHTML = QUERIES.map((q) => `<option value="${q.id}">${q.id} · ${esc(TAGS[q.tag])} · ${esc(q.text)}</option>`).join("");
    $("mav-tabs").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; state.ver = b.getAttribute("data-v"); render(); };
    $("mav-q").onchange = () => { state.q = $("mav-q").value; render(); };
    const sync = () => {
      state.custom.lex = +$("mav-lex").value; state.custom.prof = +$("mav-prof").value;
      state.custom.expand = $("mav-fx").checked; state.custom.dropTaken = $("mav-ft").checked; state.custom.dropStale = $("mav-fs").checked; state.custom.levelPenalty = $("mav-fl").checked ? 0.3 : 0;
      $("mav-lex-v").textContent = state.custom.lex.toFixed(2); $("mav-prof-v").textContent = state.custom.prof.toFixed(2); render();
    };
    ["mav-lex", "mav-prof", "mav-fx", "mav-ft", "mav-fs", "mav-fl"].forEach((id) => ($(id).oninput = $(id).onchange = sync));
    sync();
  });
})();
