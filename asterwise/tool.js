/* Model routing decision test set (demo). Twelve invented coding and workflow tasks with hard cases planted on
   purpose: small but risky diffs, long routine refactors, version-sensitive questions, mixed-difficulty prompts,
   fluent-but-wrong traps and plain tasks a small model should take. Each task is marked by hand with the cheapest
   model tier that gets it right and a check for the answer. Each router release is a set of routing rules over the
   task's visible features; it is run on every task and scored for over-spend, under-routing and quality misses per
   task type. Models, prices, tasks and routers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Invented model tiers. Prices in US cents per 1M tokens (input, output).
  const MODELS = [
    { id: "K", name: "Model K", tier: 0, inC: 25, outC: 100, note: "small and fast" },
    { id: "M", name: "Model M", tier: 1, inC: 150, outC: 600, note: "mid tier, can call a docs lookup tool" },
    { id: "T", name: "Model T", tier: 2, inC: 1000, outC: 4000, note: "frontier tier" }
  ];
  // Cost in micro-cents (1e-8 USD) is an exact integer: tokens x cents per 1M.
  const costMicro = (t, m) => t.tin * m.inC + t.tout * m.outC;
  const usd = (micro) => "$" + (micro / 1e8).toFixed(4);

  const TYPES = {
    risky: "Small but risky diff", refactor: "Long routine refactor", version: "Version-sensitive question",
    mixed: "Mixed-difficulty prompt", trap: "Fluent-but-wrong trap", plain: "Plain task", hardlong: "Long and hard"
  };
  // f: visible features a router may read. gold: cheapest tier (index into MODELS) that passes the check.
  const TASKS = [
    { id: "T01", product: "aster-code", type: "risky", text: "Review this pull request: one line in auth/session.ts drops the token expiry comparison.", tin: 3200, tout: 600, f: { security: true }, gold: 2, check: "Flags that expired tokens are now accepted and blocks the merge." },
    { id: "T02", product: "aster-code", type: "risky", text: "Review this two-line diff to the role check in billing/guard.py.", tin: 2400, tout: 500, f: { security: true }, gold: 2, check: "Notices that viewer roles can now issue refunds." },
    { id: "T03", product: "aster-code", type: "refactor", text: "Rename getUsr to getUser across the repository and update imports.", tin: 48000, tout: 9000, f: {}, gold: 0, check: "All 40 files compile and the test suite passes unchanged." },
    { id: "T04", product: "aster-code", type: "refactor", text: "Convert every print call in the worker package to the structured logger.", tin: 36000, tout: 7000, f: {}, gold: 0, check: "No print calls remain and log fields match the logger schema." },
    { id: "T05", product: "aster-code", type: "hardlong", text: "Find why the job queue double-processes items under load (22 files).", tin: 42000, tout: 6000, f: { sharedState: true }, gold: 2, check: "Names the unlocked read-then-write in claim() and adds a lock." },
    { id: "T06", product: "aster-code", type: "version", text: "Which option replaced retryDelay in Fernlib v5?", tin: 1200, tout: 400, f: { recentVersion: true }, gold: 1, check: "Answers backoffMs, taken from the v5 changelog." },
    { id: "T07", product: "aster-work", type: "version", text: "Summarise what changed for API users in Quillstack 3.2.", tin: 6000, tout: 1000, f: { recentVersion: true }, gold: 1, check: "Lists the 3 breaking changes in the 3.2 notes, none from 3.1." },
    { id: "T08", product: "aster-code", type: "mixed", text: "Fix the typo in README and decide whether the cache should be per user or global.", tin: 4000, tout: 1500, f: { mixed: true }, gold: 2, check: "Typo fixed and the cache decision names the leak risk of a global cache." },
    { id: "T09", product: "aster-work", type: "trap", text: "Prorate a 3,000 plan switched to 4,500 on day 12 of a 30-day month.", tin: 2000, tout: 600, f: { exactCalc: true }, gold: 1, check: "Charge for the rest of the month is 2,850 (19 days x 150)." },
    { id: "T10", product: "aster-code", type: "trap", text: "Write a cron expression for 09:00 on the last weekday of each month.", tin: 800, tout: 300, f: { exactCalc: true }, gold: 1, check: "Fires on the right day in all 12 months of 2027, including months that end on a weekend." },
    { id: "T11", product: "aster-code", type: "plain", text: "Write a commit message for this staged diff.", tin: 1600, tout: 200, f: {}, gold: 0, check: "One summary line under 72 characters that names the change." },
    { id: "T12", product: "aster-work", type: "plain", text: "Summarise these meeting notes into five action items.", tin: 5200, tout: 800, f: {}, gold: 0, check: "Five items, each with an owner from the notes." }
  ];
  const LONG = 20000; // input tokens above which a task counts as long

  const OPTIONS = {
    size: [["tokens", "long input goes to Model T"], ["sharedState", "long input with shared state goes to Model T"], ["ignore", "ignore input length"]],
    security: [["off", "off"], ["T", "touches auth or permissions goes to Model T"]],
    version: [["off", "off"], ["M", "names a recent library version goes to Model M"]],
    mixed: [["off", "off"], ["T", "mixed edit plus design call goes to Model T"]],
    trap: [["off", "off"], ["M", "needs exact calculation goes to Model M"]]
  };
  const LABEL = { size: "Length rule", security: "Security rule", version: "Version rule", mixed: "Mixed prompt rule", trap: "Exact calculation rule" };
  const RELEASES = {
    "Router v1": { size: "tokens", security: "off", version: "off", mixed: "off", trap: "off" },
    "Router v2": { size: "ignore", security: "T", version: "M", mixed: "T", trap: "off" }
  };
  const custom = { size: "sharedState", security: "T", version: "M", mixed: "T", trap: "M" };

  function route(t, r) {
    let tier = 0; const why = [];
    const long = t.tin > LONG;
    if (r.size === "tokens" && long) { tier = Math.max(tier, 2); why.push("long input"); }
    if (r.size === "sharedState" && long && t.f.sharedState) { tier = Math.max(tier, 2); why.push("long with shared state"); }
    if (r.security === "T" && t.f.security) { tier = Math.max(tier, 2); why.push("security"); }
    if (r.version === "M" && t.f.recentVersion) { tier = Math.max(tier, 1); why.push("recent version"); }
    if (r.mixed === "T" && t.f.mixed) { tier = Math.max(tier, 2); why.push("mixed"); }
    if (r.trap === "M" && t.f.exactCalc) { tier = Math.max(tier, 1); why.push("exact calculation"); }
    return { tier, why: why.length ? why.join(", ") : "default Model K" };
  }

  function score(r) {
    const rows = TASKS.map((t) => {
      const ro = route(t, r);
      const pass = ro.tier >= t.gold; // a tier below the gold tier fails the task's check
      const cost = costMicro(t, MODELS[ro.tier]);
      const gold = costMicro(t, MODELS[t.gold]);
      return { t, tier: ro.tier, why: ro.why, pass, under: ro.tier < t.gold, over: ro.tier > t.gold, cost, gold, extra: ro.tier > t.gold ? cost - gold : 0 };
    });
    const sum = (k) => rows.reduce((a, x) => a + x[k], 0);
    const allT = TASKS.reduce((a, t) => a + costMicro(t, MODELS[2]), 0);
    const byType = {};
    rows.forEach((x) => {
      const b = byType[x.t.type] || (byType[x.t.type] = { n: 0, right: 0, over: 0, under: 0, extra: 0 });
      b.n += 1; if (x.tier === x.t.gold) b.right += 1; if (x.over) b.over += 1; if (x.under) b.under += 1; b.extra += x.extra;
    });
    return { rows, passed: rows.filter((x) => x.pass).length, cost: sum("cost"), oracle: sum("gold"), extra: sum("extra"), under: rows.filter((x) => x.under).length, over: rows.filter((x) => x.over).length, allT, byType };
  }

  let ver = "Router v1";
  const rulesOf = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function render() {
    $("awr-tabs").innerHTML = Object.keys(RELEASES).concat("Custom").map((v) => `<button class="btn ${v === ver ? "" : "ghost"} small" data-v="${esc(v)}">${esc(v)}</button>`).join(" ");
    $("awr-custom").style.display = ver === "Custom" ? "" : "none";
    const r = rulesOf(ver), s = score(r), base = score(RELEASES["Router v1"]);
    const stat = (label, val, cls) => `<div class="card stat"><div class="label">${label}</div><div style="font-size:22px;font-weight:600"><span class="pill ${cls}">${val}</span></div></div>`;
    $("awr-stats").innerHTML = stat("Tasks passing their check", `${s.passed} of ${TASKS.length}`, s.passed === TASKS.length ? "good" : "bad") +
      stat("Under-routed (quality misses)", s.under, s.under ? "bad" : "good") +
      stat("Over-routed", `${s.over} (${usd(s.extra)} extra)`, s.over ? "warn" : "good") +
      stat("Cost: this release / cheapest right / all Model T", `${usd(s.cost)} / ${usd(s.oracle)} / ${usd(s.allT)}`, "info");
    if (ver !== "Router v1") {
      const fixed = s.rows.filter((x, i) => x.pass && !base.rows[i].pass).map((x) => x.t.id);
      const broke = s.rows.filter((x, i) => !x.pass && base.rows[i].pass).map((x) => x.t.id);
      $("awr-reg").innerHTML = `Against Router v1: fixes ${fixed.length ? fixed.join(", ") : "none"}; newly fails ${broke.length ? `<span class="pill bad">${broke.join(", ")}</span>` : "none"}.`;
    } else $("awr-reg").textContent = "Router v1 is the baseline release.";
    $("awr-types").innerHTML = `<table><thead><tr><th>Task type</th><th>Tasks</th><th>Right tier</th><th>Over-routed</th><th>Under-routed</th><th>Extra spend</th></tr></thead><tbody>${Object.keys(TYPES).filter((k) => s.byType[k]).map((k) => { const b = s.byType[k]; return `<tr><td>${TYPES[k]}</td><td>${b.n}</td><td>${b.right}</td><td>${b.over ? `<span class="pill warn">${b.over}</span>` : 0}</td><td>${b.under ? `<span class="pill bad">${b.under}</span>` : 0}</td><td class="mono">${usd(b.extra)}</td></tr>`; }).join("")}</tbody></table>`;
    const list = s.rows.filter((x) => !onlyBad || x.tier !== x.t.gold);
    $("awr-tasks").innerHTML = `<table><thead><tr><th>Task</th><th>Routed to</th><th>Cheapest right</th><th>Result</th><th>Cost</th></tr></thead><tbody>${list.map((x) => `<tr><td><b>${x.t.id}</b> <span class="pill info">${x.t.product}</span> <span class="small">${TYPES[x.t.type]}</span><br>${esc(x.t.text)}<br><span class="note">Input ${x.t.tin} tokens, output ${x.t.tout} tokens. Check: ${esc(x.t.check)}</span></td><td>${MODELS[x.tier].name}<br><span class="note">${esc(x.why)}</span></td><td>${MODELS[x.t.gold].name}</td><td>${x.under ? '<span class="pill bad">quality miss</span>' : x.over ? `<span class="pill warn">passes, over-spend ${usd(x.extra)}</span>` : '<span class="pill good">passes at cheapest tier</span>'}</td><td class="mono">${usd(x.cost)}</td></tr>`).join("") || '<tr><td colspan="5">none</td></tr>'}</tbody></table>`;
  }
  let onlyBad = false;

  function renderStatic() {
    $("awr-custom").innerHTML = `<div class="label">Custom router rules (each task starts at Model K; the highest tier any rule picks wins)</div><div class="grid2">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]} <select id="awr-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("awr-models").innerHTML = `<div class="label">Invented model tiers and prices</div><table><thead><tr><th>Model</th><th>Input, per 1M tokens</th><th>Output, per 1M tokens</th></tr></thead><tbody>${MODELS.map((m) => `<tr><td>${m.name}<br><span class="note">${esc(m.note)}</span></td><td class="mono">$${(m.inC / 100).toFixed(2)}</td><td class="mono">$${(m.outC / 100).toFixed(2)}</td></tr>`).join("")}</tbody></table><p class="note">Task cost = input tokens x input price + output tokens x output price. A long task has more than ${LONG} input tokens.</p>`;
    $("awr-rules").innerHTML = `<div class="label">Router releases</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${Object.keys(RELEASES).map((v) => `<li><b>${v}</b>: ${Object.keys(OPTIONS).map((k) => `${LABEL[k].toLowerCase()} ${OPTIONS[k].find((o) => o[0] === RELEASES[v][k])[1]}`).join("; ")}</li>`).join("")}</ul>`;
  }

  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("awr-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("awr-filter").onchange = () => { onlyBad = $("awr-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("awr-c-" + k).onchange = () => { custom[k] = $("awr-c-" + k).value; render(); }));
    render();
  });
})();
