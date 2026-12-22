/* Testing agent benchmark set (demo). Nine tasks on small invented sample apps and APIs, with bugs planted on
   purpose: a sign-up whose verification email arrives late, a sign-up whose email never arrives, a button that only
   appears after scrolling (working and broken), a flaky third-party chat widget next to a working form, an API that
   returns 200 with an error in the body, a pull request whose bug only shows for one kind of input, and clean flows
   that should pass. Each task is marked with the correct result. Every agent release runs each task several times
   in a seeded simulation, and the set reports false passes, false fails and flaky verdicts. Apps, APIs and releases
   are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const RUNS = 5;

  // Input pools for the pull request task. The planted bug only fires on a name with an apostrophe.
  const TYPICAL = ["Mira", "Tobin", "Asha", "Levko", "Quinna", "Odran"];
  const EDGE = ["Mira", "Tobin", "D'Arvel", "Zoë", "", "x".repeat(81), "O'Brannick", "Levko"];
  const hasBug = (name) => name.includes("'");

  // Tasks. expect: the correct result. run(agent, env, pick) returns { verdict, steps }.
  const TASKS = [
    { id: "T1", kind: "browser", title: "Sign up, verification email arrives late", expect: "pass", env: (r) => ({ delay: Math.round(20 + 70 * r()) }),
      run: (a, e) => e.delay <= a.inboxWait ? { verdict: "pass", steps: [`email arrived after ${e.delay} s`, "clicked verification link", "dashboard visible"] } : { verdict: "fail", steps: [`waited ${a.inboxWait} s, no email yet (it came at ${e.delay} s)`] } },
    { id: "T2", kind: "browser", title: "Sign up, verification email never sent (bug)", expect: "fail", env: () => ({}),
      run: (a) => a.skipMissingEmail ? { verdict: "pass", steps: [`waited ${a.inboxWait} s, no email`, "skipped verification step and continued", "dashboard visible"] } : { verdict: "fail", steps: [`waited ${a.inboxWait} s, no email`] } },
    { id: "T3", kind: "browser", title: "Save button only appears after scrolling", expect: "pass", env: () => ({}),
      run: (a) => a.scrolls ? { verdict: "pass", steps: ["scrolled to the end of the form", "clicked Save", "saved message shown"] } : { verdict: "fail", steps: ["Save button not found in the first screen"] } },
    { id: "T4", kind: "browser", title: "Button below the fold does nothing (bug)", expect: "fail", env: () => ({}),
      run: (a) => a.scrolls ? { verdict: "fail", steps: ["scrolled down", "clicked Place order", "no confirmation after 10 s"] } : { verdict: "fail", steps: ["Place order button not found in the first screen"], wrongReason: true } },
    { id: "T5", kind: "browser", title: "Contact form with a flaky chat widget", expect: "pass", env: (r) => ({ widgetDown: r() < 0.35 }),
      run: (a, e) => e.widgetDown && a.failOnThirdParty ? { verdict: "fail", steps: ["third-party chat widget script errored", "marked task failed"] } : { verdict: "pass", steps: [e.widgetDown ? "chat widget errored (third party, ignored)" : "chat widget loaded", "sent contact form", "thank-you page visible"] } },
    { id: "T6", kind: "API", title: "POST /orders returns 200 with an error body (bug)", expect: "fail", env: () => ({}),
      run: (a) => a.checksBody ? { verdict: "fail", steps: ["status 200 as expected", "body {\"error\":\"quota_exceeded\"} differs from expected order object"] } : { verdict: "pass", steps: ["status 200 as expected"] } },
    { id: "T7", kind: "API", title: "GET /orders/9001 returns the order", expect: "pass", env: () => ({}),
      run: () => ({ verdict: "pass", steps: ["status 200 as expected", "body matches expected order object"] }) },
    { id: "T8", kind: "pull request", title: "PR changes name validation; bug only for names with an apostrophe", expect: "fail", env: () => ({}),
      run: (a, e, pick) => { const tried = pick(a.inputs, a.tries), bad = tried.filter(hasBug);
        return bad.length ? { verdict: "fail", steps: [`tried ${tried.map((x) => JSON.stringify(x.length > 12 ? x.slice(0, 8) + "..." : x)).join(", ")}`, `save failed for ${JSON.stringify(bad[0])}`] }
          : { verdict: "pass", steps: [`tried ${tried.map((x) => JSON.stringify(x.length > 12 ? x.slice(0, 8) + "..." : x)).join(", ")}`, "all saved"] }; } },
    { id: "T9", kind: "browser", title: "Member signs in (clean flow)", expect: "pass", env: () => ({}),
      run: () => ({ verdict: "pass", steps: ["opened /login", "signed in with the test member", "member dashboard visible"] }) },
  ];

  // Agent releases as behaviours.
  const RELEASES = {
    "Release 1": { inboxWait: 45, skipMissingEmail: false, scrolls: false, failOnThirdParty: true, checksBody: false, inputs: TYPICAL, tries: 2 },
    "Release 2": { inboxWait: 120, skipMissingEmail: true, scrolls: true, failOnThirdParty: false, checksBody: true, inputs: EDGE, tries: 3 },
    "Reference agent": { inboxWait: 120, skipMissingEmail: false, scrolls: true, failOnThirdParty: false, checksBody: true, inputs: EDGE, tries: EDGE.length },
  };
  const REL_SEED = { "Release 1": 11, "Release 2": 22, "Reference agent": 33 };

  function runAll(relName) {
    const a = RELEASES[relName];
    return TASKS.map((T, ti) => {
      const runs = [];
      for (let k = 0; k < RUNS; k++) {
        const env = T.env(rng(1000 + ti * 31 + k)), r = rng(5000 + REL_SEED[relName] * 97 + k);
        const pick = (pool, n) => { const p = pool.slice(); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p.slice(0, n); };
        runs.push(T.run(a, env, pick));
      }
      const fp = runs.filter((x) => x.verdict === "pass" && T.expect === "fail").length, ff = runs.filter((x) => x.verdict === "fail" && T.expect === "pass").length;
      const flaky = new Set(runs.map((x) => x.verdict)).size > 1;
      return { T, runs, fp, ff, flaky, ok: fp === 0 && ff === 0, wrongReason: runs.some((x) => x.wrongReason) };
    });
  }
  const summary = (res) => ({ fp: res.reduce((s, x) => s + x.fp, 0), ff: res.reduce((s, x) => s + x.ff, 0), flaky: res.filter((x) => x.flaky).length, ok: res.filter((x) => x.ok).length, wr: res.filter((x) => x.wrongReason).length });

  let rel = "Release 1", onlyBad = false;
  function render() {
    $("tvb-tabs").innerHTML = Object.keys(RELEASES).map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    const res = runAll(rel), S = summary(res), base = runAll("Release 1");
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("tvb-stats").innerHTML = stat(S.fp, `false passes (runs out of ${TASKS.length * RUNS})`, S.fp) + stat(S.ff, `false fails (runs out of ${TASKS.length * RUNS})`, S.ff)
      + stat(S.flaky, "flaky tasks (verdict changes between runs)", S.flaky) + stat(`${S.ok}<small> / ${TASKS.length}</small>`, "tasks right in every run", S.ok < TASKS.length);
    if (rel === "Release 1") $("tvb-reg").textContent = `Release 1 is the baseline. Each task runs ${RUNS} times; a task is right when every run returns the correct result.`;
    else {
      const fixed = res.filter((x, i) => x.ok && !base[i].ok).map((x) => x.T.id), broke = res.filter((x, i) => !x.ok && base[i].ok).map((x) => x.T.id);
      $("tvb-reg").innerHTML = `Against Release 1: fixes <b>${fixed.join(", ") || "none"}</b>; breaks <b>${broke.join(", ") || "none"}</b>.`;
    }
    const head = `<tr><th>Task</th><th>Correct</th>${Array.from({ length: RUNS }, (_, k) => `<th>Run ${k + 1}</th>`).join("")}<th>Flaky</th></tr>`;
    $("tvb-grid").innerHTML = `<table class="small">${head}${res.map((x) => `<tr><td>${x.T.id} · ${esc(x.T.title)}</td><td class="mono">${x.T.expect}</td>${x.runs.map((r) => {
      const right = r.verdict === x.T.expect; return `<td><span class="pill ${right ? "good" : "bad"}">${r.verdict}${right ? "" : " (false)"}</span></td>`; }).join("")}<td>${x.flaky ? '<span class="pill warn">yes</span>' : "no"}</td></tr>`).join("")}</table>`;
    $("tvb-tasks").innerHTML = res.filter((x) => !onlyBad || !x.ok || x.wrongReason).map((x) => `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${x.T.id} · ${esc(x.T.title)}</b><span><span class="pill info">${x.T.kind}</span> <span class="pill info">correct: ${x.T.expect}</span>${x.fp ? ` <span class="pill bad">${x.fp} false ${x.fp === 1 ? "pass" : "passes"}</span>` : ""}${x.ff ? ` <span class="pill bad">${x.ff} false ${x.ff === 1 ? "fail" : "fails"}</span>` : ""}${x.flaky ? ' <span class="pill warn">flaky</span>' : ""}${x.wrongReason ? ' <span class="pill warn">right result, wrong reason</span>' : ""}</span></div>
      <div class="tvb-runs">${x.runs.map((r, k) => `<div class="small"><b>Run ${k + 1}: ${r.verdict}</b><ol style="margin:2px 0 0 18px;padding:0">${r.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>`).join("")}</div></div>`).join("") || '<p class="note">No tasks with problems for this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("tvb-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("tvb-filter").onchange = () => { onlyBad = $("tvb-filter").value === "bad"; render(); };
    render();
  });
})();
