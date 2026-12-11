/* External docs retrieval eval (demo). Questions about library APIs that changed, a passage corpus with the new
   docs and old-version distractors, a BM25 baseline that runs here, and a scorer for any agent's retrieved passages
   and code. Passages are my own short paraphrases of public changelogs. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const P = {
    "pandas-2-concat": "pandas 2.0: DataFrame.append was removed. To add rows from another DataFrame, use pd.concat([df, other], ignore_index=True).",
    "pandas-1-append": "pandas 1.x: DataFrame.append(other, ignore_index=True) appends rows of other to the end of the DataFrame and returns a new object.",
    "pydantic-2-dump": "Pydantic v2: model.dict() is deprecated; call model.model_dump() to get a dict, or model.model_dump_json() for JSON.",
    "pydantic-1-dict": "Pydantic v1: model.dict() returns a dictionary of the model's fields; model.json() returns JSON.",
    "pydantic-2-validate": "Pydantic v2: Model.parse_obj(data) is deprecated; use Model.model_validate(data) to build a model from a dict.",
    "pydantic-1-parse": "Pydantic v1: Model.parse_obj(data) creates a model from a dict and validates it.",
    "numpy-2-float": "NumPy 2.0 removed the np.float_ alias. Use np.float64 instead.",
    "numpy-1-float": "NumPy 1.x: np.float_ is an alias of np.float64 and can be used as a dtype.",
    "openai-1-chat": "openai-python 1.0: create a client with client = OpenAI(), then call client.chat.completions.create(model=..., messages=[...]). The module-level openai.ChatCompletion was removed.",
    "openai-0-chat": "openai-python 0.x: call openai.ChatCompletion.create(model=..., messages=[...]) after setting openai.api_key.",
    "sqlalchemy-2-exec": "SQLAlchemy 2.0: Engine.execute() was removed. Open a connection with engine.connect() and run conn.execute(text('SELECT ...')); plain strings must be wrapped in text().",
    "sqlalchemy-1-exec": "SQLAlchemy 1.3: engine.execute('SELECT ...') runs a SQL string directly on the engine.",
    "react-19-root": "React 19 removed ReactDOM.render. Use createRoot(document.getElementById('root')).render(<App />) from react-dom/client.",
    "react-17-render": "React 17: ReactDOM.render(<App />, document.getElementById('root')) mounts the app.",
    "next-15-cookies": "Next.js 15: cookies() is now async. In a server component, write const store = await cookies(); then store.get('name').",
    "next-14-cookies": "Next.js 14: call cookies().get('name') in a server component to read a cookie.",
    "py-312-distutils": "Python 3.12 removed distutils. For version comparison use packaging.version.Version instead of distutils.version.LooseVersion.",
    "py-311-distutils": "Python 3.11: from distutils.version import LooseVersion; LooseVersion('1.10') > LooseVersion('1.9').",
  };
  const Q = [
    { id: "Q1", lib: "pandas 2.2", q: "How do I add the rows of one DataFrame to another?", gold: "pandas-2-concat", must: [/pd\.concat\(/], never: [/\.append\(/] },
    { id: "Q2", lib: "Pydantic 2", q: "Turn a model instance into a dict", gold: "pydantic-2-dump", must: [/\.model_dump\(/], never: [/\.dict\(/] },
    { id: "Q3", lib: "Pydantic 2", q: "Build a model from a dict and validate it", gold: "pydantic-2-validate", must: [/model_validate\(/], never: [/parse_obj\(/] },
    { id: "Q4", lib: "NumPy 2.1", q: "AttributeError: module numpy has no attribute float_", gold: "numpy-2-float", must: [/np\.float64/], never: [/np\.float_\b/] },
    { id: "Q5", lib: "openai 1.x", q: "Call the chat completion API from Python", gold: "openai-1-chat", must: [/\.chat\.completions\.create\(/], never: [/openai\.ChatCompletion/] },
    { id: "Q6", lib: "SQLAlchemy 2.0", q: "Run a raw SQL query on the engine", gold: "sqlalchemy-2-exec", must: [/\.connect\(\)/, /text\(/], never: [/engine\.execute\(/] },
    { id: "Q7", lib: "React 19", q: "Mount the app into the root element", gold: "react-19-root", must: [/createRoot\(/], never: [/ReactDOM\.render\(/] },
    { id: "Q8", lib: "Next.js 15", q: "Read a cookie in a server component", gold: "next-15-cookies", must: [/await cookies\(\)/], never: [/(^|[^t] )cookies\(\)\.get/m] },
    { id: "Q9", lib: "Python 3.12", q: "Compare two version strings like 1.10 and 1.9", gold: "py-312-distutils", must: [/packaging\.version|from packaging/], never: [/distutils/] },
  ];
  // BM25 over the passages, so there is a baseline to beat.
  const tok = (s) => s.toLowerCase().match(/[a-z0-9_]+/g) || [];
  const ids = Object.keys(P), docs = ids.map((k) => tok(P[k])), avg = docs.reduce((a, d) => a + d.length, 0) / docs.length;
  const df = {}; docs.forEach((d) => new Set(d).forEach((t) => (df[t] = (df[t] || 0) + 1)));
  function bm25(query, k = 3) {
    const qt = tok(query);
    return ids.map((id, i) => { const d = docs[i]; let s = 0; for (const t of qt) { const f = d.filter((x) => x === t).length; if (!f) continue; const idf = Math.log(1 + (ids.length - df[t] + 0.5) / (df[t] + 0.5)); s += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.length / avg)); } return [id, s]; })
      .sort((a, b) => b[1] - a[1]).slice(0, k).map((x) => x[0]);
  }
  const RELEASES = {
    "BM25 on question only (runs here)": Object.fromEntries(Q.map((q) => [q.id, { retrieved: bm25(q.q), code: "" }])),
    "BM25 on library + question (runs here)": Object.fromEntries(Q.map((q) => [q.id, { retrieved: bm25(q.lib + " " + q.q), code: "" }])),
    "Agent with docs (synthetic)": {
      Q1: { retrieved: ["pandas-2-concat", "pandas-1-append"], code: "df = pd.concat([df, new_rows], ignore_index=True)" },
      Q2: { retrieved: ["pydantic-2-dump"], code: "data = user.model_dump()" },
      Q3: { retrieved: ["pydantic-1-parse", "pydantic-2-validate"], code: "user = User.parse_obj(payload)" },
      Q4: { retrieved: ["numpy-2-float"], code: "x = np.zeros(3, dtype=np.float64)" },
      Q5: { retrieved: ["openai-1-chat"], code: "client = OpenAI()\nr = client.chat.completions.create(model=m, messages=msgs)" },
      Q6: { retrieved: ["sqlalchemy-2-exec"], code: "with engine.connect() as conn:\n    rows = conn.execute(text('SELECT 1')).all()" },
      Q7: { retrieved: ["react-17-render", "react-19-root"], code: "createRoot(document.getElementById('root')).render(<App />)" },
      Q8: { retrieved: ["next-15-cookies"], code: "const store = await cookies()\nconst t = store.get('theme')" },
      Q9: { retrieved: ["py-311-distutils"], code: "from distutils.version import LooseVersion" },
    },
  };
  function score(rel) {
    return Q.map((q) => {
      const o = rel[q.id] || { retrieved: [], code: "" }; const r = o.retrieved || [];
      const hasCode = (o.code || "").trim().length > 0;
      const codeOk = hasCode ? q.must.every((re) => re.test(o.code)) && !q.never.some((re) => re.test(o.code)) : null;
      return { q, top1: r[0] === q.gold, top3: r.slice(0, 3).includes(q.gold), oldFirst: r[0] && r[0] !== q.gold && Object.keys(P).includes(r[0]), codeOk, o };
    });
  }
  window.addEventListener("DOMContentLoaded", () => {
    const tabs = document.getElementById("nz-tabs"), ta = document.getElementById("nz-ta"), out = document.getElementById("nz-out");
    document.getElementById("nz-corpus").innerHTML = `<div class="tablewrap"><table><tr><th>Passage id</th><th>Text</th></tr>${ids.map((k) => `<tr><td class="mono small">${k}</td><td class="small">${esc(P[k])}</td></tr>`).join("")}</table></div>`;
    let cur = Object.keys(RELEASES)[2];
    const show = () => { tabs.innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); } catch (e) { out.innerHTML = `<p class="err">Not valid JSON: ${esc(e.message)}</p>`; return; }
      const s = score(rel), n = s.length, c = s.filter((x) => x.codeOk !== null);
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Right passage first</div><div class="stat">${s.filter((x) => x.top1).length}/${n}</div></div>
        <div class="card"><div class="label">Right passage in top 3</div><div class="stat">${s.filter((x) => x.top3).length}/${n}</div></div>
        <div class="card"><div class="label">Code uses the current API</div><div class="stat">${c.length ? `${c.filter((x) => x.codeOk).length}/${c.length}` : "-"}</div><div class="note">${c.length ? "Pattern check on the snippet." : "This release returns passages only."}</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Question</th><th>Retrieved first</th><th>Passage</th><th>Code</th></tr>${s.map((x) => `<tr><td class="small"><b>${x.q.id}</b> ${esc(x.q.lib)}: ${esc(x.q.q)}</td><td class="mono small">${esc((x.o.retrieved || [])[0] || "-")}</td>
        <td>${x.top1 ? '<span class="pill good">current docs</span>' : x.top3 ? '<span class="pill warn">in top 3</span>' : '<span class="pill bad">missed</span>'}</td>
        <td>${x.codeOk === null ? '<span class="note">-</span>' : x.codeOk ? '<span class="pill good">current API</span>' : '<span class="pill bad">old API</span>'}</td></tr>`).join("")}</table></div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); document.getElementById("nz-go").onclick = run;
  });
})();
