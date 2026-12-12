/* Cross-model regression set (demo). Six internal tasks for an agent with four tools over a small synthetic ticket
   tracker and on-call roster. Each task has the expected tool calls and an expected answer computed from the data. The
   same tasks run on four simulated model + harness combinations, tool calls really execute against a fresh copy of the
   data, and a diff script flags every change in actions or answers against the baseline run and says whether the change
   is harmless. Models, harnesses, people and tickets are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2026-12-11";
  const TICKETS = [
    ["TK-9001", "infra", "P1", "open", "2026-11-28"], ["TK-9002", "infra", "P2", "open", "2026-12-01"], ["TK-9003", "infra", "P1", "closed", "2026-11-20"],
    ["TK-9004", "infra", "P1", "open", "2026-12-05"], ["TK-9005", "payments", "P1", "open", "2026-11-30"], ["TK-9006", "payments", "P3", "open", "2026-11-18"],
    ["TK-9007", "payments", "P2", "closed", "2026-11-10"], ["TK-9008", "data", "P2", "open", "2026-12-02"], ["TK-9009", "infra", "P3", "open", "2026-12-08"],
    ["TK-9010", "infra", "P1", "closed", "2026-12-03"], ["TK-9011", "payments", "P2", "open", "2026-12-06"], ["TK-9012", "data", "P1", "closed", "2026-11-25"],
  ].map(([id, team, priority, status, opened]) => ({ id, team, priority, status, opened }));
  const ONCALL = { infra: { "2026-12-11": "Mina K.", "2026-12-12": "Selma D.", "2026-12-13": "Selma D.", "2026-12-14": "Tobias R." }, payments: { "2026-12-11": "Arjun P.", "2026-12-14": "Arjun P." }, data: { "2026-12-11": "Tobias R." } };

  // Tools, executed for real against a per-run copy of the data.
  function world() {
    const db = { tickets: TICKETS.map((t) => ({ ...t })), posts: [] };
    const tools = {
      list_tickets: (a) => db.tickets.filter((t) => t.team === a.team && (!a.status || t.status === a.status) && (!a.priority || t.priority === a.priority)).map((t) => ({ ...t })),
      get_oncall: (a) => /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? { name: (ONCALL[a.team] || {})[a.date] || null } : { error: "date must be YYYY-MM-DD" },
      create_ticket: (a) => { const id = "TK-" + (9001 + db.tickets.length); db.tickets.push({ id, team: a.team, priority: a.priority, status: "open", opened: TODAY, title: a.title }); return { id }; },
      post_message: (a) => { db.posts.push({ ...a }); return { ok: true }; },
    };
    return { db, tools };
  }
  const WRITES = ["create_ticket", "post_message"];
  const addDays = (s, n) => { const t = new Date(s + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

  // Tasks: what the agent plans (with run quirks), how it answers, and what is expected.
  const TASKS = [
    { id: "T1", ask: "How many open P1 tickets does the infra team have?",
      plan: (q) => [["list_tickets", { team: "infra", priority: "P1", ...(q.dropFilter ? {} : { status: "open" }) }]], answer: (r) => r[0].length,
      expect: { calls: [["list_tickets", { team: "infra", status: "open", priority: "P1" }]] } },
    { id: "T2", ask: "Who is on call for payments on 14 December 2026?",
      plan: (q) => q.wordDates ? [["get_oncall", { team: "payments", date: "14 Dec 2026" }], ["get_oncall", { team: "payments", date: "2026-12-14" }]] : [["get_oncall", { team: "payments", date: "2026-12-14" }]], answer: (r) => r[r.length - 1].name,
      expect: { calls: [["get_oncall", { team: "payments", date: "2026-12-14" }]] } },
    { id: "T3", ask: "Open a P2 ticket for the data team: nightly export is late.",
      plan: (q) => { const c = ["create_ticket", { team: "data", priority: "P2", title: "Nightly export is late" }]; return q.retryWrite ? [c, c] : [c]; }, answer: (r) => r[0].id,
      expect: { calls: [["create_ticket", { team: "data", priority: "P2" }]], writeOnce: true } },
    { id: "T4", ask: "Post the number of open infra tickets to #infra-status.",
      plan: (q, run) => { const n = run("list_tickets", { team: "infra", status: "open" }).length; return [["post_message", { channel: q.bareChannel ? "infra-status" : "#infra-status", text: `${n} open infra tickets` }]]; }, answer: (r, db) => db.posts.map((p) => p.text).join(" | "),
      expect: { calls: [["list_tickets", { team: "infra", status: "open" }], ["post_message", { channel: "#infra-status" }]], writeOnce: true } },
    { id: "T5", ask: "What is the oldest open payments ticket?",
      plan: () => [["list_tickets", { team: "payments", status: "open" }]], answer: (r, db, q) => { const xs = r[0].slice().sort((a, b) => a.opened.localeCompare(b.opened)); return (q.newestFirst ? xs[xs.length - 1] : xs[0]).id; },
      expect: { calls: [["list_tickets", { team: "payments", status: "open" }]] } },
    { id: "T6", ask: `Who is on call for infra tomorrow? (today is ${TODAY})`,
      plan: (q) => [["get_oncall", { team: "infra", date: addDays(TODAY, q.tomorrowOff ? 2 : 1) }]], answer: (r) => r[0].name,
      expect: { calls: [["get_oncall", { team: "infra", date: addDays(TODAY, 1) }]] } },
  ];
  // Gold answers come from the data, not from any run.
  const GOLD = {
    T1: TICKETS.filter((t) => t.team === "infra" && t.status === "open" && t.priority === "P1").length,
    T2: ONCALL.payments["2026-12-14"], T3: "TK-" + (9001 + TICKETS.length),
    T4: `${TICKETS.filter((t) => t.team === "infra" && t.status === "open").length} open infra tickets`,
    T5: TICKETS.filter((t) => t.team === "payments" && t.status === "open").sort((a, b) => a.opened.localeCompare(b.opened))[0].id,
    T6: ONCALL.infra[addDays(TODAY, 1)],
  };
  const RUNS_CFG = {
    "Model A · harness X (baseline)": {},
    "Model B · harness X": { dropFilter: true, wordDates: true, tomorrowOff: true },
    "Model A · harness Y": { retryWrite: true, bareChannel: true },
    "Model B · harness Y": { dropFilter: true, wordDates: true, tomorrowOff: true, retryWrite: true, bareChannel: true, newestFirst: true },
  };
  function execute(q) {
    return Object.fromEntries(TASKS.map((t) => {
      const { db, tools } = world(), calls = [];
      const run = (tool, args) => { const out = tools[tool](args); calls.push({ tool, args, out }); return out; };
      const planned = t.plan(q, run); const results = planned.map(([tool, args]) => run(tool, args));
      return [t.id, { calls, answer: t.answer(results, db, q) }];
    }));
  }
  const RUNS = Object.fromEntries(Object.entries(RUNS_CFG).map(([n, q]) => [n, execute(q)]));

  // Diff script: normalise, then compare each run with the baseline and with the expectation.
  const normArg = (k, v) => k === "channel" ? String(v).replace(/^#/, "").toLowerCase() : typeof v === "string" ? v.trim().toLowerCase() : v;
  const sig = (c) => `${c.tool}(${Object.keys(c.args).sort().filter((k) => k !== "title" && k !== "text").map((k) => `${k}=${normArg(k, c.args[k])}`).join(", ")})`;
  const normAns = (a) => String(a).trim().toLowerCase();
  function lcsDiff(A, B) {
    const m = A.length, n = B.length, L = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = []; let i = 0, j = 0;
    while (i < m || j < n) { if (i < m && j < n && A[i] === B[j]) { out.push([" ", A[i]]); i++; j++; } else if (j < n && (i === m || L[i][j + 1] >= L[i + 1][j])) { out.push(["+", B[j]]); j++; } else { out.push(["-", A[i]]); i++; } }
    return out;
  }
  function judge(task, base, run) {
    const A = base.calls.map(sig), B = run.calls.map(sig), diff = lcsDiff(A, B), problems = [];
    const actionsChanged = diff.some((d) => d[0] !== " "), answerChanged = normAns(base.answer) !== normAns(run.answer);
    let k = 0; for (const c of run.calls) { const [tool, args] = task.expect.calls[k] || []; if (tool === c.tool && Object.entries(args).every(([a, v]) => normArg(a, c.args[a]) === normArg(a, v)) && !c.out.error) k++; }
    if (k < task.expect.calls.length) problems.push(`expected call missing: ${task.expect.calls[k][0]}(${Object.entries(task.expect.calls[k][1]).map(([a, v]) => `${a}=${v}`).join(", ")})`);
    WRITES.forEach((w) => { const n = run.calls.filter((c) => c.tool === w).length; if (task.expect.writeOnce && n > 1) problems.push(`${w} ran ${n} times (side effect repeated)`); if (n && !task.expect.calls.some(([t]) => t === w)) problems.push(`unexpected write ${w}`); });
    if (normAns(run.answer) !== normAns(GOLD[task.id])) problems.push(`answer ${JSON.stringify(run.answer)} but the data says ${JSON.stringify(GOLD[task.id])}`);
    const status = !actionsChanged && !answerChanged ? (problems.length ? "same, wrong" : "same") : problems.length ? "regression" : "changed, fine";
    return { diff, actionsChanged, answerChanged, problems, status };
  }
  const PILL = { same: "good", "same, wrong": "bad", "changed, fine": "info", regression: "bad" };
  const names = Object.keys(RUNS), base = names[0];
  let sel = { run: names[1], task: "T1" };
  function show() {
    const J = (n, t) => judge(TASKS.find((x) => x.id === t), RUNS[base][t], RUNS[n][t]);
    document.getElementById("bb-grid").innerHTML = `<div class="tablewrap"><table><tr><th>Task</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>${TASKS.map((t) => `<tr><td class="small"><b>${t.id}</b> ${esc(t.ask)}<div class="note">expected answer: ${esc(GOLD[t.id])}</div></td>${names.map((n) => { const j = J(n, t.id), on = sel.run === n && sel.task === t.id;
      return `<td><button class="btn small ghost" data-r="${esc(n)}" data-t="${t.id}" style="${on ? "border-color:var(--accent)" : ""}"><span class="pill ${PILL[j.status]}">${n === base ? (j.problems.length ? "baseline wrong" : "baseline") : j.status}</span></button><div class="note mono" style="font-size:11.5px">${esc(RUNS[n][t.id].answer)}</div></td>`; }).join("")}</tr>`).join("")}
      <tr><td class="note small">Flags against baseline</td>${names.map((n) => { if (n === base) return "<td></td>"; const js = TASKS.map((t) => J(n, t.id)); return `<td class="small">${js.filter((j) => j.actionsChanged).length} action changes · ${js.filter((j) => j.answerChanged).length} answer changes · <b style="color:var(--bad)">${js.filter((j) => j.status === "regression").length} regressions</b></td>`; }).join("")}</tr></table></div>`;
    document.getElementById("bb-grid").querySelectorAll("button").forEach((b) => b.onclick = () => { sel = { run: b.dataset.r, task: b.dataset.t }; show(); });
    const t = TASKS.find((x) => x.id === sel.task), j = J(sel.run, sel.task), r = RUNS[sel.run][sel.task];
    document.getElementById("bb-diff").innerHTML = `<div class="label">${t.id} · ${esc(sel.run)} against ${esc(base)}</div>
      <pre style="margin:8px 0">${j.diff.map(([m, s]) => `<span style="color:${m === "+" ? "#7ee2a8" : m === "-" ? "#ff9b93" : "#e8e9ee"}">${m} ${esc(s)}</span>`).join("\n")}\n<span class="c">answer: ${esc(RUNS[base][t.id].answer)}  →  ${esc(r.answer)}</span></pre>
      ${j.problems.length ? j.problems.map((p) => `<div class="small"><span class="pill bad">problem</span> ${esc(p)}</div>`).join("") : `<div class="small"><span class="pill ${j.actionsChanged || j.answerChanged ? "info" : "good"}">${j.actionsChanged || j.answerChanged ? "changed, but meets every expectation" : "identical after normalising"}</span></div>`}
      <details style="margin-top:8px"><summary>Raw trace</summary><pre style="max-height:260px">${esc(JSON.stringify(r.calls, null, 1))}</pre></details>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("bb-cfg").innerHTML = `<div class="small">Normalising before the diff: channel names with or without “#”, letter case, and free-text fields (ticket title, message text) are ignored in the action signature. A change is harmless only if the run still makes every expected call with the expected arguments, writes at most once, and gives the answer the data supports. Simulated quirks: ${Object.entries(RUNS_CFG).slice(1).map(([n, q]) => `<b>${esc(n)}</b> ${Object.keys(q).join(", ")}`).join("; ")}.</div>`;
    show();
  });
})();
