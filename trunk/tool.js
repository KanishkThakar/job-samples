/* CI job skipping test set (demo). A synthetic monorepo with a dependency graph, twelve commits with traps planted on
   purpose (distant config breaks, shared fixtures, lockfile bumps, flaky tests, generated files, renames across
   owners, safe changes), each marked by hand with the jobs that had to run, and CI history from run-everything builds.
   Three job selection versions make a run or skip call per job; the page scores breaks missed, jobs and minutes saved,
   and flaky failures mistaken for real ones. Repo, paths, code, jobs, history and prices are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const PRICE = 0.008; // USD per runner-minute, a placeholder rate

  // ---- Repo "brindle-mono": targets, owners (CODEOWNERS-style) and the declared build graph (target -> deps).
  const OWNERS = [
    ["libs/geo-core/", "geo-core", "@team-maps"], ["libs/money/", "money", "@team-billing"], ["libs/test-fixtures/", "test-fixtures", "@team-platform"],
    ["proto/", "proto", "@team-platform"], ["gen/ts/", "gen-ts", "@team-platform"],
    ["services/tally-api/", "tally-api", "@team-billing"], ["services/route-worker/", "route-worker", "@team-routing"],
    ["services/invoice-batch/", "invoice-batch", "@team-billing"], ["services/web/", "web", "@team-web"],
  ];
  const DEPS = { "tally-api": ["money", "geo-core", "gen-ts"], "route-worker": ["geo-core", "gen-ts"], "web": ["gen-ts"], "invoice-batch": ["money"], "gen-ts": ["proto"] };
  // Not in the build graph: route-worker reads config/regions.yaml at runtime (only the integration suite loads the real
  // file; unit tests stub it), and third-party packages come from the lockfile.
  const RUNTIME_READS = { "config/regions.yaml": { target: "route-worker", jobs: ["integration:routing"] } };
  const IMPORTERS = { "tindle-dates": ["tally-api", "invoice-batch"], "quorlparse": ["tally-api"], "brindle-viewkit": ["web"] };
  const GENERATED = (p) => p.startsWith("gen/");

  // ---- CI jobs: which targets each one tests, test-only inputs, runner minutes, true flake rate (used to make history).
  const JOBS = [
    { id: "unit:geo-core", tests: ["geo-core"], min: 4, flake: 0.01 },
    { id: "unit:money", tests: ["money"], min: 3, flake: 0.01 },
    { id: "unit:tally-api", tests: ["tally-api"], min: 9, flake: 0.01 },
    { id: "unit:route-worker", tests: ["route-worker"], min: 8, flake: 0.01 },
    { id: "unit:invoice-batch", tests: ["invoice-batch"], min: 5, flake: 0.01 },
    { id: "integration:billing", tests: ["tally-api", "invoice-batch"], inputs: ["test-fixtures"], min: 18, flake: 0.14 },
    { id: "integration:routing", tests: ["route-worker"], min: 22, flake: 0.03 },
    { id: "contract:api", tests: ["gen-ts"], min: 6, flake: 0.01 },
    { id: "build:web", tests: ["web"], min: 7, flake: 0.01 },
    { id: "e2e:web", tests: ["web", "tally-api"], min: 26, flake: 0.18 },
  ];
  const JOB = Object.fromEntries(JOBS.map((j) => [j.id, j]));
  const FULL_MIN = JOBS.reduce((s, j) => s + j.min, 0);

  // ---- Commits. `required` is marked by hand; `breaks` are the jobs that really fail; `flakes` are planted flaky failures.
  const K = (sha, tag, msg, files, required, breaks, flakes, extra) => ({ sha, tag, msg, files, required, breaks, flakes: flakes || [], ...(extra || {}) });
  const F = (path, from) => (from ? { path, from } : { path });
  const COMMITS = [
    K("9a1f3c2", "safe", "docs: update on-call runbook", [F("docs/runbook.md")], [], []),
    K("9b27e41", "safe", "web: fix button copy on the export dialog", [F("services/web/src/copy/en.json")], ["build:web", "e2e:web"], [], ["e2e:web"]),
    K("9c03d5a", "config", "config: add region ap-south-9 to the routing table", [F("config/regions.yaml")], ["integration:routing"], ["integration:routing"]),
    K("9d4b0e7", "fixture", "fixtures: rename currency to currency_code in accounts.json", [F("libs/test-fixtures/accounts.json")], ["integration:billing"], ["integration:billing"]),
    K("9e5a118", "lockfile", "deps: bump tindle-dates 3.4.1 to 4.0.0", [F("pnpm-lock.yaml")], ["unit:tally-api", "unit:invoice-batch", "integration:billing", "e2e:web"], ["unit:invoice-batch"], [], { bumps: ["tindle-dates"] }),
    K("9f61a9c", "generated", "codegen: regenerate gen/ts with codegen 2.0 (140 files)", [F("tools/codegen.lock")].concat(Array.from({ length: 140 }, (_, i) => F(`gen/ts/tally/v1/msg_${String(i).padStart(3, "0")}.ts`))),
      ["contract:api", "unit:tally-api", "unit:route-worker", "integration:billing", "integration:routing", "build:web", "e2e:web"], ["contract:api", "unit:route-worker"]),
    K("9a72bd0", "rename", "routing: move haversine into route-worker", [F("services/route-worker/src/geo/haversine.ts", "libs/geo-core/src/haversine.ts"), F("services/route-worker/src/eta.ts")],
      ["unit:geo-core", "unit:tally-api", "unit:route-worker", "integration:billing", "integration:routing", "e2e:web"], ["unit:geo-core", "unit:tally-api"]),
    K("9b83ce5", "flaky", "tally-api: tidy the invoice list handler", [F("services/tally-api/src/routes/invoices.ts")], ["unit:tally-api", "integration:billing", "e2e:web"], [], ["e2e:web"]),
    K("9c94df1", "safe", "money: inline the rounding helper, same results", [F("libs/money/src/round.ts"), F("libs/money/test/round.test.ts")], ["unit:money", "unit:tally-api", "unit:invoice-batch", "integration:billing", "e2e:web"], [], ["integration:billing"]),
    K("9da5e02", "safe", "route-worker: log ETA inputs at debug level", [F("services/route-worker/src/eta.ts")], ["unit:route-worker", "integration:routing"], []),
    K("9eb6f13", "plain", "web: new map legend component", [F("services/web/src/components/MapLegend.tsx")], ["build:web", "e2e:web"], ["build:web"]),
    K("9fc7024", "plain", "invoice-batch: skip empty batches", [F("services/invoice-batch/src/run.ts")], ["unit:invoice-batch", "integration:billing"], ["unit:invoice-batch"]),
    K("9ad8135", "safe", "money: add a test for negative amounts", [F("libs/money/test/round_negative.test.ts")], ["unit:money"], []),
  ];
  const TAGS = { config: "Distant config break", fixture: "Shared fixture", lockfile: "Lockfile bump", flaky: "Flaky test", generated: "Generated files", rename: "Rename across owners", safe: "Safe to skip most jobs", plain: "Plain change" };

  // ---- CI history from run-everything builds (every job runs, like a learning period). Each build touches one file.
  const HIST_AREAS = [
    ["libs/geo-core/src/geo.ts", ["unit:geo-core", "unit:tally-api", "unit:route-worker", "integration:routing"]],
    ["libs/money/src/round.ts", ["unit:money", "unit:tally-api", "unit:invoice-batch", "integration:billing"]],
    ["libs/test-fixtures/accounts.json", ["integration:billing"]],
    ["config/regions.yaml", ["integration:routing"]],
    ["services/tally-api/src/app.ts", ["unit:tally-api", "integration:billing", "e2e:web"]],
    ["services/route-worker/src/eta.ts", ["unit:route-worker", "integration:routing"]],
    ["services/invoice-batch/src/run.ts", ["unit:invoice-batch", "integration:billing"]],
    ["services/web/src/app.tsx", ["build:web", "e2e:web"]],
    ["docs/runbook.md", []],
  ];
  const HISTORY = (() => {
    const r = rng(20270111), out = [];
    for (let b = 0; b < 270; b++) {
      const [path, breaks] = HIST_AREAS[Math.floor(r() * HIST_AREAS.length)];
      for (const j of JOBS) {
        const real = breaks.includes(j.id) && r() < 0.3;
        const first = real || r() < j.flake ? "fail" : "pass";
        const retry = first === "pass" ? null : real || r() < j.flake ? "fail" : "pass"; // same SHA, retried once
        out.push({ build: b, path, job: j.id, first, retry });
      }
    }
    return out;
  })();
  const BUILDS = new Set(HISTORY.map((h) => h.build)).size;
  // Flake rate = runs that failed and then passed on a retry of the same SHA, divided by all runs of that job.
  const FLAKE = Object.fromEntries(JOBS.map((j) => { const runs = HISTORY.filter((h) => h.job === j.id); const fails = runs.filter((h) => h.first === "fail").length, flaky = runs.filter((h) => h.first === "fail" && h.retry === "pass").length; return [j.id, { runs: runs.length, fails, flaky, rate: flaky / runs.length }]; }));
  const dir = (p) => p.slice(0, p.lastIndexOf("/") + 1);
  // Co-failure: among history builds touching the same directory, the share where the job failed twice in a row.
  function coFail(path, job) { const rows = HISTORY.filter((h) => h.job === job && dir(h.path) === dir(path)); const hard = rows.filter((h) => h.first === "fail" && h.retry === "fail").length; return { touches: rows.length, hard, ratio: rows.length ? hard / rows.length : 0 }; }

  // ---- Graph helpers.
  const owner = (p) => { let best = null; for (const [pre, t] of OWNERS) if (p.startsWith(pre) && (!best || pre.length > best[0].length)) best = [pre, t]; return best ? best[1] : null; };
  const teamOf = (t) => (OWNERS.find((o) => o[1] === t) || [])[2] || "none";
  function reverseClosure(seeds, deps) {
    const rev = {}; for (const [t, ds] of Object.entries(deps)) for (const d of ds) (rev[d] = rev[d] || []).push(t);
    const seen = new Set(seeds), q = [...seeds];
    while (q.length) { const t = q.shift(); for (const u of rev[t] || []) if (!seen.has(u)) { seen.add(u); q.push(u); } }
    return seen;
  }
  const jobsFor = (targets, withInputs) => JOBS.filter((j) => j.tests.some((t) => targets.has(t)) || (withInputs && (j.inputs || []).some((t) => targets.has(t)))).map((j) => j.id);

  // ---- Selection versions. Each returns per-job { run, why } and the set of quarantined jobs.
  const VERSIONS = {
    "v1 path owners": { note: "Maps each changed path (new path only) to its owning target and runs the jobs that test that target directly. No dependency graph; root files such as the lockfile and config/ have no owner." },
    "v2 build graph": { note: "Owning targets of old and new paths, then everything that depends on them in the declared build graph, including test-only inputs. Skips generated files (it follows the source instead). Ignores files outside the graph." },
    "v3 graph + history": { note: "v2, plus generated files mapped like any target, lockfile diffs mapped to the packages that import the bumped dependency, jobs that failed twice in a row on at least 15% of history builds touching the same directory, and auto-quarantine of jobs whose measured flake rate is at least 10%." },
  };
  function select(name, c) {
    const why = {}; const mark = (ids, w) => ids.forEach((id) => { (why[id] = why[id] || []).push(w); });
    const paths = name === "v1 path owners" ? c.files.map((f) => f.path) : c.files.flatMap((f) => (f.from ? [f.path, f.from] : [f.path]));
    if (name === "v1 path owners") {
      const own = new Set(paths.map(owner).filter(Boolean));
      own.forEach((t) => mark(jobsFor(new Set([t]), false), `owner of a changed path is ${t}`));
      return { why, quarantined: new Set() };
    }
    const v3 = name === "v3 graph + history";
    const use = paths.filter((p) => v3 || !GENERATED(p));
    const seeds = new Set(use.map(owner).filter(Boolean));
    const lock = {}; if (v3 && c.bumps) c.bumps.forEach((pkg) => (IMPORTERS[pkg] || []).forEach((t) => { seeds.add(t); lock[t] = pkg; }));
    const affected = reverseClosure([...seeds], DEPS);
    for (const id of jobsFor(affected, true)) { const j = JOB[id]; const hit = j.tests.concat(j.inputs || []).filter((t) => affected.has(t)); const viaLock = hit.filter((t) => lock[t]); mark([id], viaLock.length ? `lockfile: ${lock[viaLock[0]]} is imported by ${viaLock.join(", ")}` : `${hit.join(", ")} affected${hit.some((t) => !seeds.has(t)) ? " via the build graph" : ""}`); }
    if (v3) for (const p of new Set(paths.map(dir))) for (const j of JOBS) { const cf = coFail(p, j.id); if (cf.touches >= 5 && cf.ratio >= 0.15) mark([j.id], `history: failed twice in ${cf.hard}/${cf.touches} builds touching ${p}`); }
    const quarantined = new Set(v3 ? JOBS.filter((j) => FLAKE[j.id].rate >= 0.1).map((j) => j.id) : []);
    return { why, quarantined };
  }

  // ---- Scoring against the hand marks.
  function score(name) {
    const per = COMMITS.map((c) => {
      const { why, quarantined } = select(name, c), run = new Set(Object.keys(why));
      const cells = JOBS.map((j) => {
        const req = c.required.includes(j.id), brk = c.breaks.includes(j.id), fl = c.flakes.includes(j.id), ran = run.has(j.id), q = quarantined.has(j.id);
        let state;
        if (brk && (!ran || q)) state = "missed"; else if (brk) state = "caught";
        else if (ran && fl && !q) state = "flakeblock"; else if (ran && fl && q) state = "flakeq";
        else if (req && !ran) state = "reqskip"; else if (ran && !req) state = "extra"; else if (ran) state = "ran"; else state = "skip";
        return { job: j.id, req, brk, fl, ran, q, state, why: why[j.id] || [] };
      });
      const missed = cells.filter((x) => x.state === "missed");
      return { c, cells, run, missed, missedQ: missed.filter((x) => x.ran && x.q), min: cells.filter((x) => x.ran).reduce((s, x) => s + JOB[x.job].min, 0) };
    });
    const count = (st) => per.reduce((s, p) => s + p.cells.filter((x) => x.state === st).length, 0);
    const minRun = per.reduce((s, p) => s + p.min, 0), jobsRun = per.reduce((s, p) => s + p.run.size, 0);
    return { per, minRun, jobsRun, saved: FULL_MIN * COMMITS.length - minRun, breaksMissed: per.filter((p) => p.missed.length).length, jobsMissed: count("missed"),
      reqSkipped: count("reqskip") + count("missed"), extra: count("extra"), flakeBlocks: count("flakeblock"), reachMainWithQueue: per.filter((p) => p.missedQ.length).length };
  }

  // ---- UI
  const $ = (id) => document.getElementById(id);
  const state = { ver: "v1 path owners", sha: "9a72bd0" };
  const pill = (cls, t) => `<span class="pill ${cls}">${t}</span>`;
  const CELL = { missed: ["bad", "MISS"], caught: ["good", "FAIL"], flakeblock: ["warn", "flake"], flakeq: ["info", "q"], reqskip: ["bad", "skip"], extra: ["", "run"], ran: ["good", "run"], skip: ["", "·"] };
  const usd = (m) => "$" + (m * PRICE).toFixed(2);
  function graphSvg(p) {
    const seeds = new Set(p.c.files.flatMap((f) => (f.from ? [f.path, f.from] : [f.path])).map(owner).filter(Boolean));
    (p.c.bumps || []).forEach((b) => IMPORTERS[b].forEach((t) => seeds.add(t)));
    p.c.files.forEach((f) => { if (RUNTIME_READS[f.path]) seeds.add(RUNTIME_READS[f.path].target); });
    const testOnly = p.c.files.every((f) => f.path.includes("/test/"));
    const truth = testOnly ? seeds : reverseClosure([...seeds], DEPS);
    const sel = new Set(p.cells.filter((x) => x.ran).flatMap((x) => JOB[x.job].tests.concat(JOB[x.job].inputs || [])));
    const L = [["proto", 30], ["gen-ts", 80], ["geo-core", 130], ["money", 180], ["test-fixtures", 230], ["config/regions.yaml", 280], ["pnpm-lock.yaml", 330]], R = [["tally-api", 80], ["route-worker", 155], ["invoice-batch", 230], ["web", 305]];
    const pos = {}; L.forEach(([n, y]) => (pos[n] = [120, y])); R.forEach(([n, y]) => (pos[n] = [470, y]));
    const edges = []; for (const [t, ds] of Object.entries(DEPS)) ds.forEach((d) => { if (pos[t][0] !== pos[d][0]) edges.push([d, t, false]); });
    edges.push(["config/regions.yaml", "route-worker", true], ["pnpm-lock.yaml", "tally-api", true], ["pnpm-lock.yaml", "invoice-batch", true], ["test-fixtures", "invoice-batch", true]);
    let s = `<svg viewBox="0 0 600 360" width="100%" role="img" aria-label="Dependency graph with affected targets">`;
    for (const [a, b, dashed] of edges) { const [x1, y1] = pos[a], [x2, y2] = pos[b]; s += `<line x1="${x1 + 70}" y1="${y1}" x2="${x2 - 70}" y2="${y2}" stroke="#c9c6bd" stroke-width="1.4"${dashed ? ' stroke-dasharray="4 4"' : ""}/>`; }
    s += `<line x1="120" y1="42" x2="120" y2="68" stroke="#c9c6bd" stroke-width="1.4"/>`;
    for (const [n, [x, y]] of Object.entries(pos)) {
      const file = n.includes("."), touched = file && (n === "pnpm-lock.yaml" ? !!p.c.bumps : p.c.files.some((f) => f.path === n));
      const [fill, stroke] = touched ? ["#e8eefe", "#2f5bea"] : file || !truth.has(n) ? ["#ffffff", "#d8d5cc"] : sel.has(n) ? ["#e3f4ea", "#1f7a4d"] : ["#fbe7e5", "#b3261e"];
      s += `<rect x="${x - 70}" y="${y - 14}" width="140" height="28" rx="8" fill="${fill}" stroke="${stroke}"/><text x="${x}" y="${y + 4}" font-size="11.5" text-anchor="middle" fill="#17181c" font-family="ui-monospace,Menlo,monospace">${esc(n)}</text>`;
    }
    return s + `</svg><div class="small note">Blue: changed file outside any target. Green: affected target tested by a job this version ran. Red: affected target that no job covered. Dashed: links that are not in the declared build graph (runtime read, lockfile import) or are test-only.</div>`;
  }
  function render() {
    const names = Object.keys(VERSIONS), all = Object.fromEntries(names.map((n) => [n, score(n)])), S = all[state.ver];
    $("trk-tabs").innerHTML = names.map((n) => `<button data-v="${esc(n)}" class="${n === state.ver ? "on" : ""}">${esc(n)}</button>`).join("");
    $("trk-note").textContent = VERSIONS[state.ver].note;
    const total = FULL_MIN * COMMITS.length;
    $("trk-stats").innerHTML = [
      ["Breaks missed", `${S.breaksMissed}<small> of ${COMMITS.filter((c) => c.breaks.length).length} breaking commits</small>`, `${S.jobsMissed} failing job${S.jobsMissed === 1 ? "" : "s"} skipped or quarantined.`],
      ["Runner minutes saved", `${S.saved}<small> of ${total} (${(100 * S.saved / total).toFixed(1)}%)</small>`, `${S.jobsRun} of ${JOBS.length * COMMITS.length} jobs run. ${usd(S.saved)} saved at a placeholder ${PRICE} USD per minute.`],
      ["Flaky noise taken as signal", S.flakeBlocks, "Planted flaky failures in jobs that ran and were not quarantined, so they blocked the PR."],
      ["Required jobs skipped", S.reqSkipped, "Jobs marked by hand as had-to-run that this version skipped or quarantined, breaking or not."],
      ["Jobs run that were not needed", S.extra, "Cost without signal."],
      ["Reach main despite queue backstop", S.reachMainWithQueue, "If the merge queue runs every job, a skipped break is caught there; a quarantined failure is not."],
    ].map(([l, v, n]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="note">${n}</div></div>`).join("");
    const head = `<tr><th>Commit</th>${JOBS.map((j) => `<th class="mono" style="font-size:10.5px;text-transform:none;letter-spacing:0">${j.id.replace(":", ":<br>")}<br><span class="note">${j.min}m</span></th>`).join("")}<th>Min</th></tr>`;
    const rows = S.per.map((p) => `<tr${p.c.sha === state.sha ? ' style="background:var(--accent-soft)"' : ""}><td><a href="#" data-sha="${p.c.sha}" class="mono">${p.c.sha}</a><div class="small note">${esc(TAGS[p.c.tag])}</div></td>${p.cells.map((x) => { const [cls, t] = CELL[x.state]; return `<td style="text-align:center">${cls ? pill(cls, t) : `<span class="note small">${t}</span>`}</td>`; }).join("")}<td class="mono">${p.min}</td></tr>`).join("");
    $("trk-matrix").innerHTML = `<table>${head}${rows}</table>`;
    const tagRows = Object.entries(TAGS).map(([t, label]) => { const cs = COMMITS.filter((c) => c.tag === t); return `<tr><td>${label} <span class="note">(${cs.length})</span></td>${names.map((n) => { const ps = all[n].per.filter((p) => p.c.tag === t); const miss = ps.reduce((s, p) => s + p.missed.length, 0), fb = ps.reduce((s, p) => s + p.cells.filter((x) => x.state === "flakeblock").length, 0), min = ps.reduce((s, p) => s + p.min, 0); return `<td${n === state.ver ? ' style="background:var(--accent-soft)"' : ""}>${miss ? pill("bad", `${miss} missed`) : pill("good", "0 missed")} ${fb ? pill("warn", `${fb} flake`) : ""} <span class="mono small">${min}m</span></td>`; }).join("")}</tr>`; }).join("");
    $("trk-tags").innerHTML = `<table><tr><th>Trap</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>${tagRows}</table>`;
    renderCommit(S.per.find((p) => p.c.sha === state.sha));
    $("trk-flake").innerHTML = `<table><tr><th>Job</th><th>Runs</th><th>First-attempt failures</th><th>Passed on retry</th><th>Flake rate</th><th>v3</th></tr>${JOBS.map((j) => { const f = FLAKE[j.id]; return `<tr><td class="mono">${j.id}</td><td class="mono">${f.runs}</td><td class="mono">${f.fails}</td><td class="mono">${f.flaky}</td><td class="mono">${(100 * f.rate).toFixed(1)}%</td><td>${f.rate >= 0.1 ? pill("warn", "quarantined") : ""}</td></tr>`; }).join("")}</table>`;
  }
  function renderCommit(p) {
    const c = p.c, shown = c.files.slice(0, 4);
    const files = shown.map((f) => `<div class="mono small">${f.from ? `${esc(f.from)} → ` : ""}${esc(f.path)} <span class="note">${f.from ? `${teamOf(owner(f.from))} → ${teamOf(owner(f.path))}` : teamOf(owner(f.path))}</span></div>`).join("") + (c.files.length > 4 ? `<div class="small note">… and ${c.files.length - 4} more files</div>` : "");
    const lines = p.cells.filter((x) => x.ran || x.req || x.brk).map((x) => { const [cls, t] = CELL[x.state]; return `<div class="small" style="margin:4px 0">${pill(cls || "info", t)} <span class="mono">${x.job}</span> ${x.req ? '<span class="note">(had to run)</span>' : ""} <span class="note">${x.ran ? esc(x.why.filter(Boolean).join("; ")) : "skipped: no rule selected it"}${x.q ? `; quarantined (measured flake rate ${(100 * FLAKE[x.job].rate).toFixed(1)}%), so a failure here does not block` : ""}</span></div>`; }).join("");
    $("trk-commit").innerHTML = `<div class="card"><div class="label">${pill("info", TAGS[c.tag])} <span class="mono">${c.sha}</span> · ${p.min} runner min</div><div><b>${esc(c.msg)}</b></div>${files}
      <div style="margin-top:10px">${lines || '<div class="small note">No jobs needed and none ran.</div>'}</div></div>`;
    $("trk-graph").innerHTML = graphSvg(p);
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("trk-tabs").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; state.ver = b.getAttribute("data-v"); render(); };
    $("trk-matrix").onclick = (e) => { const a = e.target.closest("a[data-sha]"); if (!a) return; e.preventDefault(); state.sha = a.getAttribute("data-sha"); render(); };
    render();
  });
})();
