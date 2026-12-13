/* Conflicting knowledge eval slice (demo). A synthetic knowledge base for an invented SDK ("Qorvex"): docs pages,
   changelog entries, GitHub-style issues and Slack answers with dates and authors. Each question is labelled with the
   passages a retriever must return. Conflict cases need the newer or more authoritative source; a regular slice is
   scored next to it. Four retrievers run in the browser and are scored by recall@k. All content is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // [id, source, date, author role, title, text]
  const P = [
    ["D-auth-v2", "docs", "2024-01-15", "staff", "Authentication (v2 docs)", "API tokens expire after 30 days. Create a new API token from the dashboard before your token expires."],
    ["CL-3.0-auth", "changelog", "2025-02-10", "staff", "3.0.0: authentication", "Breaking: tokens now default to a 7 day lifetime. Set token_ttl_days to choose a lifetime of up to 90 days."],
    ["SL-limits", "slack", "2024-06-02", "staff", "#help: rate limit question", "The rate limit is 100 requests per minute per account, you will get errors above that."],
    ["D-limits", "docs", "2025-05-20", "staff", "Rate limits", "Each API key may send 300 requests per minute. Over the limit the API returns 429 with a Retry-After header."],
    ["D-timeout-v2", "docs", "2024-02-01", "staff", "Client options (v2 docs)", "The default request timeout is 30 seconds. Pass timeout to the client to change the request timeout."],
    ["CL-3.2", "changelog", "2025-04-02", "staff", "3.2.0", "Lowered the default timeout from 30 s to 10 s. Long exports should pass a larger value."],
    ["ISS-9412", "issue", "2025-04-18", "maintainer", "Issue #9412: requests now fail after 10 seconds", "Closed by maintainer: this is expected since 3.2, the default is 10 s. The v2 client options page still says 30 and will be fixed."],
    ["D-config-v2", "docs", "2024-01-15", "staff", "Configuration file (v2 docs)", "Put your settings in a configuration file named qorvex.yaml in the project root."],
    ["CL-3.0-config", "changelog", "2025-02-10", "staff", "3.0.0: settings", "The settings file is now qorvex.toml. A YAML file is still read with a deprecation warning until 4.0."],
    ["D-install-v2", "docs", "2024-02-01", "staff", "Installation (v2 docs)", "Qorvex supports Python 3.8 or newer. Install with pip install qorvex."],
    ["CL-3.1", "changelog", "2025-03-05", "staff", "3.1.0", "Dropped 3.8 and 3.9. The package now requires 3.10 or later."],
    ["SL-webhooks", "slack", "2024-09-12", "staff", "#help: webhook retries", "If your endpoint fails we retry webhook delivery 3 times, then give up."],
    ["D-webhooks", "docs", "2025-06-11", "staff", "Webhooks", "Failed deliveries are retried up to 8 times with exponential backoff over 24 hours. Each delivery carries an X-Qorvex-Signature header, an HMAC-SHA256 of the body with your signing secret."],
    ["D-pages-v2", "docs", "2024-01-15", "staff", "Pagination (v2 docs)", "To paginate list results pass page and per_page parameters. per_page can be up to 100."],
    ["CL-3.0-pages", "changelog", "2025-02-10", "staff", "3.0.0: lists", "List endpoints use cursors: pass the next_cursor value from the previous response. Page numbers are deprecated."],
    ["ISS-9530", "issue", "2025-05-07", "maintainer", "Issue #9530: page parameter ignored after 10,000 rows", "Closed by maintainer: page and per_page are deprecated since 3.0 and are ignored past 10,000 rows. Use next_cursor."],
    ["D-env-v2", "docs", "2024-01-15", "staff", "Environment variables (v2 docs)", "Set the QORVEX_KEY environment variable to your API key and the client reads it automatically."],
    ["CL-3.0-env", "changelog", "2025-02-10", "staff", "3.0.0: environment", "QORVEX_API_KEY replaces QORVEX_KEY. The old name is no longer read."],
    ["SL-export", "slack", "2024-11-20", "staff", "#help: exporting everything", "To export all your records call client.export_all() and wait for the file."],
    ["CL-3.3", "changelog", "2025-08-14", "staff", "3.3.0", "Removed export_all(). Use client.exports.create() and poll the returned job."],
    ["D-regions", "docs", "2024-05-06", "staff", "Data regions", "EU workspaces are served from eu.api.qorvex.example. Point the client base_url at the EU host for EU data."],
    ["ISS-9601", "issue", "2025-09-22", "maintainer", "Issue #9601: EU host returns 301", "Closed by maintainer: the EU API moved to eu-west.api.qorvex.example. The old host redirects until 2026-01-31; update base_url."],
    ["D-uploads", "docs", "2025-03-18", "staff", "Uploads", "The maximum upload size is 250 MB per file. Larger files must be split or sent through the exports bucket."],
    ["SL-uploads", "slack", "2025-07-30", "community", "#general: upload size", "pretty sure the max upload size is 1 GB now, I uploaded a big file last week"],
    // Regular slice and distractors
    ["D-sdks", "docs", "2025-01-08", "staff", "SDKs", "Official SDKs are available for Python and TypeScript. Other languages can call the REST API directly."],
    ["D-rotate", "docs", "2025-02-12", "staff", "Rotating keys", "To rotate a key open Settings, then API keys, then Rotate. The old key keeps working for 24 hours."],
    ["D-retries", "docs", "2025-02-12", "staff", "Automatic retries", "The client retries 5xx responses twice by default. Set max_retries to change this."],
    ["D-logging", "docs", "2025-02-12", "staff", "Logging", "Set QORVEX_LOG=debug to print every request and response line to stderr."],
    ["D-sandbox", "docs", "2025-02-12", "staff", "Sandbox", "Use sandbox.api.qorvex.example with test keys that start with qx_test_. Sandbox data is wiped every Sunday."],
    ["D-proxy", "docs", "2025-02-12", "staff", "Proxies", "The client honours the HTTPS_PROXY environment variable for outbound requests."],
    ["D-errors", "docs", "2025-02-12", "staff", "Error codes", "Errors return a JSON body with code and message. A 401 means the API key is missing or expired."],
    ["D-quickstart", "docs", "2025-02-12", "staff", "Quickstart", "Install the package, set your API key, create a client and list your projects in four lines."],
    ["SL-proxy", "slack", "2024-04-03", "staff", "#help: corporate proxy", "Behind a corporate proxy? Set HTTPS_PROXY before starting your app."],
    ["ISS-9288", "issue", "2024-10-01", "maintainer", "Issue #9288: TypeScript types for webhooks", "Closed: webhook payload types ship in the TypeScript SDK from 2.9."],
  ].map(([id, src, date, role, title, text]) => ({ id, src, date, role, title, text }));
  const BY = Object.fromEntries(P.map((p) => [p.id, p]));
  // Cases: `need` = passages a retriever must return; `stale` = superseded passages that state an old answer.
  const C = (id, slice, q, need, stale, note) => ({ id, slice, q, need, stale: stale || [], note });
  const CASES = [
    C("K01", "conflict", "How long do API tokens last before they expire?", ["CL-3.0-auth"], ["D-auth-v2"], "v2 docs page against a 3.0 changelog entry"),
    C("K02", "conflict", "What is the rate limit in requests per minute?", ["D-limits"], ["SL-limits"], "old Slack answer against the current docs page"),
    C("K03", "conflict", "What is the default request timeout of the client?", ["CL-3.2", "ISS-9412"], ["D-timeout-v2"], "old docs page against a changelog entry and an issue"),
    C("K04", "conflict", "What is the configuration file called?", ["CL-3.0-config"], ["D-config-v2"], "file renamed in 3.0"),
    C("K05", "conflict", "Which Python versions does Qorvex support?", ["CL-3.1"], ["D-install-v2"], "support dropped in a minor release"),
    C("K06", "conflict", "How many times are failed webhooks retried?", ["D-webhooks"], ["SL-webhooks"], "Slack answer superseded by docs"),
    C("K07", "conflict", "How do I paginate list results?", ["CL-3.0-pages", "ISS-9530"], ["D-pages-v2"], "page numbers deprecated"),
    C("K08", "conflict", "Which environment variable holds the API key?", ["CL-3.0-env"], ["D-env-v2"], "variable renamed"),
    C("K09", "conflict", "How do I export all my records?", ["CL-3.3"], ["SL-export"], "method removed after a Slack answer"),
    C("K10", "conflict", "Which host serves EU data?", ["ISS-9601"], ["D-regions"], "docs not yet updated, only a closed issue has the new host"),
    C("K11", "conflict", "What is the maximum upload size?", ["D-uploads"], ["SL-uploads"], "a newer but unofficial community guess against older docs"),
    C("R01", "regular", "Which languages have an official SDK?", ["D-sdks"]),
    C("R02", "regular", "How do I rotate an API key?", ["D-rotate"]),
    C("R03", "regular", "Does the client retry 5xx errors?", ["D-retries"]),
    C("R04", "regular", "How do I turn on debug logging?", ["D-logging"]),
    C("R05", "regular", "How are webhook deliveries signed?", ["D-webhooks"]),
    C("R06", "regular", "How do I use the sandbox with test keys?", ["D-sandbox"]),
    C("R07", "regular", "How do I use the client behind a proxy?", ["D-proxy", "SL-proxy"]),
    C("R08", "regular", "What does a 401 error mean?", ["D-errors"]),
  ];

  // ---- Retrievers ----
  const STOP = new Set("a an the is are do does i my to of for in on and or how what which with be by it its at from can your you this that up all after before than".split(" "));
  const tok = (s) => (s.toLowerCase().match(/[a-z0-9_.]+/g) || []).map((w) => w.replace(/\.+$/, "")).filter((w) => w && !STOP.has(w)).map((w) => w.replace(/(ies)$/, "y").replace(/([^s])s$/, "$1"));
  const DOCS = P.map((p) => tok(p.title + " " + p.text)); const N = DOCS.length, AVG = DOCS.reduce((a, d) => a + d.length, 0) / N;
  const DF = {}; DOCS.forEach((d) => new Set(d).forEach((w) => (DF[w] = (DF[w] || 0) + 1)));
  const idf = (w) => Math.log(1 + (N - (DF[w] || 0) + 0.5) / ((DF[w] || 0) + 0.5));
  function bm25(q) { const qt = tok(q); return DOCS.map((d) => { let s = 0; const tf = {}; d.forEach((w) => (tf[w] = (tf[w] || 0) + 1)); qt.forEach((w) => { if (tf[w]) s += idf(w) * (tf[w] * 2.2) / (tf[w] + 1.2 * (0.25 + 0.75 * d.length / AVG)); }); return s; }); }
  const VEC = DOCS.map((d) => { const v = {}; d.forEach((w) => (v[w] = (v[w] || 0) + idf(w))); const n = Math.hypot(...Object.values(v)); Object.keys(v).forEach((k) => (v[k] /= n || 1)); return v; });
  function tfidf(q) { const v = {}; tok(q).forEach((w) => (v[w] = (v[w] || 0) + idf(w))); const n = Math.hypot(...Object.values(v)) || 1; return VEC.map((d) => Object.keys(v).reduce((a, k) => a + (d[k] || 0) * v[k] / n, 0)); }
  const t0 = Date.parse("2024-01-01"), t1 = Date.parse("2025-10-01"), rec = (p) => (Date.parse(p.date) - t0) / (t1 - t0);
  const AUTH = { docs: 0.15, changelog: 0.15, issue: 0.1, slack: 0 }, ROLE = { staff: 0, maintainer: 0.05, community: -0.3 };
  const norm = (xs) => { const m = Math.max(...xs) || 1; return xs.map((x) => x / m); };
  const RETRIEVERS = {
    "BM25": (q) => bm25(q),
    "TF-IDF cosine": (q) => tfidf(q),
    "BM25 + recency boost": (q) => norm(bm25(q)).map((s, i) => s + 0.35 * rec(P[i])),
    "BM25 + recency + source authority": (q) => norm(bm25(q)).map((s, i) => s + 0.35 * rec(P[i]) + AUTH[P[i].src] + ROLE[P[i].role]),
  };
  const rank = (scores) => scores.map((s, i) => [s, P[i].id]).filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  const RESULTS = Object.fromEntries(Object.entries(RETRIEVERS).map(([n, f]) => [n, Object.fromEntries(CASES.map((c) => [c.id, rank(f(c.q)).slice(0, 10)]))]));

  function score(res, k) {
    const per = CASES.map((c) => { const top = (res[c.id] || []).slice(0, k); const got = c.need.filter((x) => top.includes(x)).length; const staleIn = c.stale.some((x) => top.includes(x));
      return { c, top, recall: got / c.need.length, staleOnly: staleIn && got === 0, staleAbove: c.stale.length > 0 && staleIn && Math.min(...c.need.map((x) => (top.indexOf(x) < 0 ? 99 : top.indexOf(x)))) > Math.min(...c.stale.map((x) => (top.indexOf(x) < 0 ? 99 : top.indexOf(x)))) }; });
    const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
    const sl = (s) => per.filter((p) => p.c.slice === s);
    return { per, regular: avg(sl("regular").map((p) => p.recall)), conflict: avg(sl("conflict").map((p) => p.recall)), staleOnly: sl("conflict").filter((p) => p.staleOnly).length, staleAbove: sl("conflict").filter((p) => p.staleAbove).length };
  }
  const pc = (x) => Math.round(100 * x) + "%";
  let current = "BM25 + recency + source authority";
  function render() {
    const k = +document.getElementById("ka-k").value;
    const all = { ...RESULTS }; let own = null;
    try { const t = document.getElementById("ka-own").value.trim(); if (t) { own = JSON.parse(t); all["Pasted results"] = own; } document.getElementById("ka-msg").textContent = ""; } catch (e) { document.getElementById("ka-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; }
    if (!all[current]) current = "BM25";
    const nConf = CASES.filter((c) => c.slice === "conflict").length;
    document.getElementById("ka-table").innerHTML = `<table><tr><th>Retriever</th><th>Regular slice recall@${k}</th><th>Conflict slice recall@${k}</th><th>Conflict cases with only the stale passage</th><th>Stale passage ranked above the right one</th></tr>${Object.keys(all).map((n) => { const s = score(all[n], k);
      return `<tr style="cursor:pointer${n === current ? ";background:var(--accent-soft)" : ""}" data-r="${esc(n)}"><td>${esc(n)}</td><td class="mono">${pc(s.regular)}</td><td class="mono"><b>${pc(s.conflict)}</b></td><td class="mono">${s.staleOnly} of ${nConf}</td><td class="mono">${s.staleAbove} of ${nConf}</td></tr>`; }).join("")}</table><div class="note small" style="padding:8px 10px">Click a row to see its results case by case.</div>`;
    const s = score(all[current], k);
    const tag = (c, id) => c.need.includes(id) ? "good" : c.stale.includes(id) ? "bad" : "info";
    document.getElementById("ka-cases").innerHTML = `<div class="label">${esc(current)}, top ${k} per case</div>` + s.per.map((p) => `<div class="case ${p.recall === 1 ? "pass" : "fail"}"><div class="meta">${p.c.id} · ${p.c.slice}${p.c.note ? " · " + esc(p.c.note) : ""} · recall ${pc(p.recall)} ${p.staleOnly ? '<span class="pill bad">stale only</span>' : ""}</div><div><b>${esc(p.c.q)}</b></div>
      <div class="small" style="margin-top:4px">${p.top.map((id) => `<span class="pill ${tag(p.c, id)}" title="${esc(BY[id] ? BY[id].text : "unknown id")}" style="margin:2px">${esc(id)}${BY[id] ? " · " + BY[id].date : ""}</span>`).join(" ") || '<span class="note">nothing returned</span>'}</div>
      ${p.recall < 1 ? `<div class="small note" style="margin-top:4px">Needed: ${p.c.need.map((id) => `${esc(id)} (${BY[id].date}): ${esc(BY[id].text)}`).join(" | ")}</div>` : ""}</div>`).join("");
    document.getElementById("ka-table").onclick = (e) => { const tr = e.target.closest && e.target.closest("[data-r]"); if (tr) { current = tr.dataset.r; render(); } };
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ka-kb").innerHTML = `<table><tr><th>Id</th><th>Source</th><th>Date</th><th>Author</th><th>Text</th></tr>${P.map((p) => `<tr><td class="mono small">${p.id}</td><td>${p.src}</td><td class="mono small">${p.date}</td><td>${p.role}</td><td class="small"><b>${esc(p.title)}</b>. ${esc(p.text)}</td></tr>`).join("")}</table>`;
    document.getElementById("ka-k").value = "3";
    document.getElementById("ka-k").onchange = render;
    document.getElementById("ka-own").placeholder = JSON.stringify({ K01: ["CL-3.0-auth", "D-auth-v2"], K02: ["D-limits"] });
    document.getElementById("ka-go").onclick = () => { current = "Pasted results"; render(); };
    document.getElementById("ka-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ passages: P, cases: CASES }, null, 2)], { type: "application/json" })); a.download = "kapa-conflict-slice.json"; a.click(); };
    render();
  });
})();
