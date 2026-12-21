/* Agent approval and Live Activity test set (demo). Nine scripted agent and job runs with hard cases planted on
   purpose: an approval tapped after the agent timed out, two agents asking to ship the same branch, a Live Activity
   whose job crashed, a snoozed alert whose task finished, a duplicate event sent on an MCP retry, a burst of Live
   Activity updates over a placeholder delivery budget, and plain runs that should notify simply. Each run is marked
   by hand with the alerts, final Live Activity states and approval results a user should see. Each API build is a
   set of delivery behaviours; the simulator replays every run through it and reports stale states, duplicate alerts
   and approvals applied to the wrong task. Services, agents, devices and builds are invented. By Kanishk Thakar.
   MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Placeholder delivery rules for this demo (not Apple's rules and not any product's real limits). Times in whole seconds.
  const BUDGET = 4; // Live Activity updates delivered per activity in any rolling 60 s window
  const WINDOW = 60;
  const STALE_AFTER = 300; // a Live Activity with no update for 5:00 is shown as stale
  const DEDUPE_WINDOW = 600; // same event id inside 10:00 counts as a retry
  const DEVICES = ["Phone 9A", "Tablet 9B"]; // invented paired devices; every alert goes to both

  // Runs. ev: what the agent, script or user sends. mark: what a user should see at the end (hand marked).
  const RUNS = [
    { id: "R1", trap: "plain run", what: "cron job ledger-sync finishes", end: 60,
      ev: [{ t: 0, k: "push", id: "e-101", title: "ledger-sync finished", task: "T1" }],
      mark: { alerts: [[0, "ledger-sync finished"]], la: {}, req: {} } },
    { id: "R2", trap: "plain run", what: "deploy of web-app moves through 4 steps", end: 300,
      ev: [{ t: 0, k: "la", key: "deploy-web", type: "seg", step: 1, of: 4, label: "Building" }, { t: 40, k: "la", key: "deploy-web", type: "seg", step: 2, of: 4, label: "Testing" },
        { t: 80, k: "la", key: "deploy-web", type: "seg", step: 3, of: 4, label: "Migrating" }, { t: 120, k: "la", key: "deploy-web", type: "seg", step: 4, of: 4, label: "Deployed", end: true },
        { t: 120, k: "push", id: "e-201", title: "Deploy live", task: "T2" }],
      mark: { alerts: [[120, "Deploy live"]], la: { "deploy-web": ["ended", "4/4"] }, req: {} } },
    { id: "R3", trap: "plain run", what: "agent asks to merge a pull request and gets a quick yes", end: 300,
      ev: [{ t: 0, k: "req", id: "r-301", title: "Merge PR 9214?", task: "T3", expires: 600 }, { t: 120, k: "tap", target: "r-301" }],
      mark: { alerts: [[0, "Merge PR 9214?"]], la: {}, req: { "r-301": "approved" } } },
    { id: "R4", trap: "late approval", what: "agent gives up after 10:00, then the user taps Approve", end: 900,
      ev: [{ t: 0, k: "req", id: "r-401", title: "Deploy billing-api build 31?", task: "T4", expires: 600 },
        { t: 600, k: "push", id: "e-402", title: "Deploy skipped: no answer in 10:00", task: "T4", closes: "T4" }, { t: 750, k: "tap", target: "r-401" }],
      mark: { alerts: [[0, "Deploy billing-api build 31?"], [600, "Deploy skipped: no answer in 10:00"]], la: {}, req: { "r-401": "expired" } } },
    { id: "R5", trap: "competing requests", what: "two agents ask to ship the same branch", end: 600,
      ev: [{ t: 0, k: "req", id: "r-501", title: "agent-north: ship fix/refund-rounding?", task: "T5a", expires: 900 },
        { t: 40, k: "req", id: "r-502", title: "agent-south: ship fix/refund-rounding?", task: "T5b", expires: 900 }, { t: 90, k: "tap", target: "r-501" }],
      mark: { alerts: [[0, "agent-north: ship fix/refund-rounding?"], [40, "agent-south: ship fix/refund-rounding?"]], la: {}, req: { "r-501": "approved", "r-502": "pending" } } },
    { id: "R6", trap: "crashed job", what: "import-orders crashes at 40% and never sends again", end: 1200,
      ev: [{ t: 0, k: "la", key: "import-orders", type: "pct", pct: 0 }, { t: 60, k: "la", key: "import-orders", type: "pct", pct: 20 }, { t: 120, k: "la", key: "import-orders", type: "pct", pct: 40 }],
      mark: { alerts: [], la: { "import-orders": ["stale", "40%"] }, req: {} } },
    { id: "R7", trap: "snoozed alert on a finished task", what: "user snoozes a review alert for 30:00; the task is closed at 12:00", end: 2400,
      ev: [{ t: 0, k: "push", id: "e-701", title: "Review needed: migration plan", task: "T7" }, { t: 60, k: "snooze", target: "e-701", dur: 1800 },
        { t: 720, k: "push", id: "e-702", title: "Migration plan approved in web app", task: "T7", closes: "T7" }],
      mark: { alerts: [[0, "Review needed: migration plan"], [720, "Migration plan approved in web app"]], la: {}, req: {} } },
    { id: "R8", trap: "duplicate on retry", what: "MCP client times out and resends the same event 8 s later", end: 60,
      ev: [{ t: 0, k: "push", id: "e-801", title: "Checkout bug fixed", task: "T8", via: "MCP" }, { t: 8, k: "push", id: "e-801", title: "Checkout bug fixed", task: "T8", via: "MCP retry" }],
      mark: { alerts: [[0, "Checkout bug fixed"]], la: {}, req: {} } },
    { id: "R9", trap: "update burst", what: "export-csv sends progress every 4 s and ends at 1:40", end: 240,
      ev: Array.from({ length: 26 }, (_, i) => ({ t: 4 * i, k: "la", key: "export-csv", type: "pct", pct: 4 * i, end: i === 25 })).concat([{ t: 100, k: "push", id: "e-901", title: "CSV export ready", task: "T9" }]),
      mark: { alerts: [[100, "CSV export ready"]], la: { "export-csv": ["ended", "100%"] }, req: {} } },
  ];

  // API builds as behaviours. Custom starts from API build 18 so its remaining faults can be fixed by hand.
  const BUILDS = {
    "API build 17": { dedupe: "none", expiry: "ignore", binding: "latest", stale: "keep", snooze: "redeliver", budget: "coalesce" },
    "API build 18": { dedupe: "event", expiry: "enforce", binding: "id", stale: "keep", snooze: "redeliver", budget: "drop" },
  };
  const OPTIONS = {
    dedupe: [["none", "deliver every event received"], ["event", "one alert per event id within 10:00"]],
    expiry: [["ignore", "apply a tap whenever it arrives"], ["enforce", "refuse taps after the request expires"]],
    binding: [["latest", "tap applies to the newest open request"], ["id", "tap carries its own request id"]],
    stale: [["keep", "keep showing the last state"], ["heartbeat", "mark stale after 5:00 with no update"]],
    snooze: [["redeliver", "bring the alert back when the snooze ends"], ["check", "drop it if its task has closed"]],
    budget: [["coalesce", "over budget: hold the latest, send when a slot frees"], ["drop", "over budget: drop the update"]],
  };
  const LABEL = { dedupe: "Retried events", expiry: "Expired approvals", binding: "Which request a tap answers", stale: "Silent Live Activities", snooze: "Snoozed alerts", budget: "Update bursts" };
  let custom = Object.assign({}, BUILDS["API build 18"]);

  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const valueOf = (u) => (u.type === "seg" ? `${u.step}/${u.of}` : `${u.pct}%`);

  // Deliver one activity's updates under the budget. Returns [{u, at}] delivered and [u] dropped.
  function deliverStream(ups, cfg, endT) {
    const done = [], dropped = [];
    const used = (s) => done.filter((d) => d.at > s - WINDOW && d.at <= s).length;
    if (cfg.budget === "drop") { ups.forEach((u) => (used(u.t) < BUDGET ? done.push({ u, at: u.t }) : dropped.push(u))); return { done, dropped }; }
    let pending = null, i = 0;
    for (let s = ups[0].t; s <= endT; s++) {
      while (i < ups.length && ups[i].t === s) { if (pending) dropped.push(pending); pending = ups[i++]; } // a newer update replaces the held one
      if (pending && used(s) < BUDGET) { done.push({ u: pending, at: s }); pending = null; }
    }
    return { done, dropped, held: pending };
  }

  function simulate(run, cfg) {
    const alerts = [], seen = {}, closed = {}, reqs = {}, taps = [], log = [];
    run.ev.forEach((e) => { if (e.closes && closed[e.closes] === undefined) closed[e.closes] = e.t; });
    for (const e of run.ev) {
      if (e.k === "push") {
        const prev = seen[e.id];
        if (prev !== undefined && cfg.dedupe === "event" && e.t - prev < DEDUPE_WINDOW) { log.push({ t: e.t, msg: `${e.id} dropped as a retry of the alert at ${mmss(prev)}` }); continue; }
        alerts.push({ t: e.t, id: e.id, title: e.title, task: e.task, dup: prev !== undefined });
        if (prev === undefined) seen[e.id] = e.t;
      } else if (e.k === "req") {
        alerts.push({ t: e.t, id: e.id, title: e.title, task: e.task, approval: true });
        reqs[e.id] = { id: e.id, t: e.t, expires: e.expires, status: "pending", title: e.title };
      } else if (e.k === "tap") {
        const live = (r) => r.status === "pending" && (cfg.expiry === "ignore" || e.t < r.t + r.expires);
        let to = cfg.binding === "id" ? reqs[e.target] : Object.values(reqs).filter(live).sort((a, b) => b.t - a.t)[0];
        let refused = null;
        if (!to || to.status !== "pending") { refused = "no open request"; to = null; }
        else if (cfg.expiry === "enforce" && e.t >= to.t + to.expires) { refused = `request expired at ${mmss(to.t + to.expires)}`; to = null; }
        if (to) to.status = "approved";
        const T = reqs[e.target], wrong = !!to && (to.id !== e.target || e.t >= to.t + to.expires);
        taps.push({ t: e.t, target: e.target, to: to ? to.id : null, refused, wrong, expiredAtTap: e.t >= T.t + T.expires });
      }
    }
    // Snoozes: the alert comes back when the snooze ends, unless the build checks that its task closed.
    run.ev.filter((e) => e.k === "snooze").forEach((e) => {
      const a = alerts.find((x) => x.id === e.target), at = e.t + e.dur, gone = closed[a.task] !== undefined && closed[a.task] <= at;
      if (at > run.end) return;
      if (cfg.snooze === "check" && gone) { log.push({ t: at, msg: `snoozed ${e.target} not brought back: task ${a.task} closed at ${mmss(closed[a.task])}` }); return; }
      alerts.push({ t: at, id: e.target, title: a.title, task: a.task, again: true, stale: gone });
    });
    alerts.sort((a, b) => a.t - b.t);
    // Live Activities.
    const la = {};
    [...new Set(run.ev.filter((e) => e.k === "la").map((e) => e.key))].forEach((key) => {
      const ups = run.ev.filter((e) => e.k === "la" && e.key === key), D = deliverStream(ups, cfg, run.end), last = D.done[D.done.length - 1];
      const lastSent = ups[ups.length - 1].t;
      let status = last.u.end ? "ended" : "running";
      if (status === "running" && cfg.stale === "heartbeat" && run.end - lastSent >= STALE_AFTER) status = "stale";
      la[key] = { ups, D, status, value: valueOf(last.u), label: last.u.label || "", shownSince: last.at };
    });
    Object.values(reqs).forEach((r) => { if (r.status === "pending" && cfg.expiry === "enforce" && run.end >= r.t + r.expires) r.status = "expired"; });
    return { run, alerts, la, reqs, taps, log };
  }

  function check(S) {
    const M = S.run.mark;
    const got = S.alerts.map((a) => `${a.t}|${a.title}`), want = M.alerts.map((a) => `${a[0]}|${a[1]}`);
    const alertsOk = got.length === want.length && got.every((x, i) => x === want[i]);
    const laBad = Object.keys(M.la).filter((k) => !S.la[k] || S.la[k].status !== M.la[k][0] || S.la[k].value !== M.la[k][1]);
    const reqBad = Object.keys(M.req).filter((k) => S.reqs[k].status !== M.req[k]);
    const r = { dup: S.alerts.filter((a) => a.dup).length, staleAlerts: S.alerts.filter((a) => a.again && a.stale).length, staleLA: laBad.length, wrongApprovals: S.taps.filter((t) => t.wrong).length, alertsOk, laBad, reqBad };
    r.pass = alertsOk && !laBad.length && !reqBad.length;
    return r;
  }
  function scoreAll(cfg) {
    const res = RUNS.map((run) => { const S = simulate(run, cfg); return { S, r: check(S) }; });
    const sum = (k) => res.reduce((a, x) => a + x.r[k], 0);
    return { res, dup: sum("dup"), staleAlerts: sum("staleAlerts"), staleLA: sum("staleLA"), wrongApprovals: sum("wrongApprovals"), passed: res.filter((x) => x.r.pass).length };
  }

  // Rendering.
  function timelineSvg(S) {
    const W = 700, L = 92, end = S.run.end, k = W / end, H = 120, rows = { sent: 20, phone: 48, la: 76, you: 100 };
    const step = end <= 120 ? 10 : end <= 600 ? 60 : end <= 1200 ? 120 : 300;
    let s = "";
    for (let t = 0; t <= end; t += step) s += `<line x1="${L + t * k}" y1="8" x2="${L + t * k}" y2="${H - 12}" stroke="#e3e1da"/><text x="${L + t * k}" y="${H - 1}" font-size="9" text-anchor="middle" fill="#5d6170">${mmss(t)}</text>`;
    Object.entries({ sent: "Sent", phone: "On iPhone", la: "Live Activity", you: "You" }).forEach(([r, l]) => (s += `<text x="4" y="${rows[r] + 4}" font-size="10" fill="#5d6170">${l}</text>`));
    S.run.ev.filter((e) => e.k === "push" || e.k === "req" || e.k === "la").forEach((e) => (s += `<circle cx="${L + e.t * k}" cy="${rows.sent}" r="3" fill="${e.k === "la" ? "#8a8f9e" : e.k === "req" ? "var(--warn)" : "#17181c"}"/>`));
    S.alerts.forEach((a) => (s += `<rect x="${L + a.t * k - 4}" y="${rows.phone - 6}" width="8" height="12" rx="2" fill="${a.dup || a.stale ? "var(--bad)" : a.approval ? "var(--warn)" : "var(--good)"}"/>`));
    Object.values(S.la).forEach((A) => {
      A.D.done.forEach((d, i) => { const nx = i + 1 < A.D.done.length ? A.D.done[i + 1].at : end; s += `<rect x="${L + d.at * k}" y="${rows.la - 6}" width="${Math.max(1, (nx - d.at) * k)}" height="12" fill="${d.u.end ? "#c9c6bb" : "#8fb8a0"}" stroke="#fff" stroke-width="0.5"/>`; });
      A.D.dropped.forEach((u) => (s += `<line x1="${L + u.t * k}" y1="${rows.la - 9}" x2="${L + u.t * k}" y2="${rows.la + 9}" stroke="var(--bad)" stroke-width="1.5"/>`));
    });
    S.run.ev.filter((e) => e.k === "tap" || e.k === "snooze").forEach((e) => {
      const tp = S.taps.find((x) => x.t === e.t), bad = tp && tp.wrong;
      s += `<path d="M${L + e.t * k} ${rows.you - 6} l5 10 h-10 z" fill="${e.k === "snooze" ? "#8a8f9e" : bad ? "var(--bad)" : "var(--good)"}"/>`;
    });
    return `<svg viewBox="0 0 ${L + W + 14} ${H + 2}" width="100%" style="max-width:${L + W + 14}px" role="img" aria-label="Run timeline">${s}</svg><div class="note small">Sent: black push, amber approval request, grey Live Activity update. On iPhone: green alert, amber approval, red duplicate or stale alert. Live Activity: shown state from each delivery (green running, grey ended), red ticks are dropped updates. You: taps (red when applied wrongly) and snoozes (grey).</div>`;
  }
  function evLine(e) {
    if (e.k === "push") return `push <span class="mono">${e.id}</span> ‘${esc(e.title)}’${e.via ? ` <span class="note">(${esc(e.via)})</span>` : ""}${e.closes ? ` <span class="note">closes ${e.closes}</span>` : ""}`;
    if (e.k === "req") return `approval request <span class="mono">${e.id}</span> ‘${esc(e.title)}’, expires in ${mmss(e.expires)}`;
    if (e.k === "la") return `PUT stream <span class="mono">${e.key}</span> ${e.type === "seg" ? `current_step ${e.step} of ${e.of}` : `percentage ${e.pct}`}${e.label ? ` ‘${esc(e.label)}’` : ""}${e.end ? " (end)" : ""}`;
    if (e.k === "tap") return `user taps Approve on <span class="mono">${e.target}</span>`;
    return `user snoozes <span class="mono">${e.target}</span> for ${mmss(e.dur)}`;
  }

  let ver = "API build 17", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (b) => (b === "Custom" ? custom : BUILDS[b]);
  function render() {
    $("lqa-tabs").innerHTML = [...Object.keys(BUILDS), "Custom"].map((b) => `<button class="${b === ver ? "on" : ""}" data-v="${b}">${b}</button>`).join("");
    $("lqa-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(BUILDS["API build 17"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("lqa-stats").innerHTML = stat(A.dup, A.dup === 1 ? "duplicate alert" : "duplicate alerts", A.dup) + stat(A.staleAlerts, A.staleAlerts === 1 ? "stale alert (task already closed)" : "stale alerts (task already closed)", A.staleAlerts)
      + stat(A.staleLA, A.staleLA === 1 ? "wrong Live Activity state" : "wrong Live Activity states", A.staleLA) + stat(A.wrongApprovals, A.wrongApprovals === 1 ? "approval applied wrongly" : "approvals applied wrongly", A.wrongApprovals)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === RUNS.length ? "good" : "warn"})">${A.passed}<small> / ${RUNS.length}</small></div><div class="small note">runs where the user sees exactly the hand mark</div></div>`;
    if (ver === "API build 17") $("lqa-reg").textContent = "API build 17 is the baseline. A run passes when its alerts (time and title), final Live Activity states and approval results all match the hand mark.";
    else {
      const fixed = A.res.filter((x, i) => x.r.pass && !B.res[i].r.pass).map((x) => x.S.run.id), broke = A.res.filter((x, i) => !x.r.pass && B.res[i].r.pass).map((x) => x.S.run.id);
      $("lqa-reg").innerHTML = `Against API build 17: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(RUNS.map((r) => r.trap))];
    $("lqa-traps").innerHTML = `<div class="label">Runs passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.S.run.trap === t), p = xs.filter((x) => x.r.pass).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:210px">${esc(t)}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("lqa-runs").innerHTML = A.res.filter((x) => !onlyBad || !x.r.pass).map(({ S, r }) => {
      const R = S.run, M = R.mark;
      const pills = [r.pass ? '<span class="pill good">matches the hand mark</span>' : "", r.dup ? `<span class="pill bad">${r.dup} duplicate alert${r.dup > 1 ? "s" : ""}</span>` : "", r.staleAlerts ? `<span class="pill bad">stale alert</span>` : "", r.staleLA ? '<span class="pill bad">wrong Live Activity state</span>' : "", r.wrongApprovals ? '<span class="pill bad">approval applied wrongly</span>' : "", !r.pass && r.alertsOk === false && !r.dup && !r.staleAlerts ? '<span class="pill warn">alerts differ</span>' : "", r.reqBad.length && !r.wrongApprovals ? '<span class="pill warn">approval result differs</span>' : ""].join(" ");
      const alertRows = S.alerts.map((a) => `<tr><td class="mono">${mmss(a.t)}</td><td>${esc(a.title)}${a.approval ? ' <span class="pill warn">approval</span>' : ""}${a.dup ? ' <span class="pill bad">duplicate of ' + a.id + "</span>" : ""}${a.again ? ` <span class="pill ${a.stale ? "bad" : "info"}">back from snooze${a.stale ? ", task already closed" : ""}</span>` : ""}</td></tr>`).join("") || '<tr><td colspan="2" class="note">none</td></tr>';
      const markAlerts = M.alerts.map((a) => `${mmss(a[0])} ‘${esc(a[1])}’`).join("; ") || "none";
      const laHtml = Object.entries(S.la).map(([key, A2]) => {
        const want = M.la[key], ok = want && want[0] === A2.status && want[1] === A2.value;
        const burst = A2.D.dropped.length || A2.D.done.some((d) => d.at !== d.u.t) ? `<div class="note small">${A2.ups.length} updates sent, ${A2.D.done.length} delivered, ${A2.D.dropped.length} ${cfgOf(ver).budget === "drop" ? "dropped over budget" : "replaced by a newer held update"}; delivered at ${A2.D.done.map((d) => mmss(d.at) + (d.at !== d.u.t ? ` (sent ${mmss(d.u.t)})` : "")).join(", ")}.</div>` : "";
        return `<div style="margin:4px 0"><span class="mono">${esc(key)}</span> shows <b>${A2.status} · ${A2.value}${A2.label ? " · " + esc(A2.label) : ""}</b> at ${mmss(R.end)} (last change ${mmss(A2.shownSince)}, last update sent ${mmss(A2.ups[A2.ups.length - 1].t)}) <span class="pill ${ok ? "good" : "bad"}">${ok ? "as marked" : "marked " + (want ? want.join(" · ") : "none")}</span>${burst}</div>`;
      }).join("");
      const reqHtml = Object.values(S.reqs).map((q) => { const want = M.req[q.id]; return `<div style="margin:4px 0"><span class="mono">${q.id}</span> ‘${esc(q.title)}’: <b>${q.status}</b> <span class="pill ${want === q.status ? "good" : "bad"}">${want === q.status ? "as marked" : "marked " + want}</span></div>`; }).join("")
        + S.taps.map((t) => `<div class="small ${t.wrong ? "err" : "note"}">Tap at ${mmss(t.t)} on ${t.target}: ${t.to ? `applied to ${t.to}` : `refused (${esc(t.refused)})`}${t.wrong ? (t.to !== t.target ? `, a different request than the one tapped` : `, after the request expired`) : ""}</div>`).join("");
      return `<div class="case ${r.pass ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${R.id} · ${esc(R.what)}</b><span><span class="pill info">${esc(R.trap)}</span> ${pills}</span></div>
        <div style="margin:8px 0">${timelineSvg(S)}</div>
        <div class="grid2"><div><div class="label">Alerts on every paired device (${DEVICES.join(", ")})</div><div class="tablewrap"><table><tbody>${alertRows}</tbody></table></div><div class="note small">Hand mark: ${markAlerts}</div>${S.log.map((l) => `<div class="note small">${mmss(l.t)} ${esc(l.msg)}</div>`).join("")}</div>
        <div>${laHtml ? `<div class="label">Live Activity at ${mmss(R.end)}</div>${laHtml}` : ""}${reqHtml ? `<div class="label" style="margin-top:6px">Approvals at ${mmss(R.end)}</div>${reqHtml}` : ""}${!laHtml && !reqHtml ? '<div class="note small">No Live Activity or approval in this run.</div>' : ""}</div></div>
        <details style="margin-top:8px"><summary class="small">Scripted events sent in this run</summary><ul class="small" style="margin:6px 0 0;padding-left:18px">${R.ev.map((e) => `<li><span class="mono">${mmss(e.t)}</span> ${evLine(e)}</li>`).join("")}</ul></details></div>`;
    }).join("") || '<p class="note">Every run matches the hand mark for this build.</p>';
  }
  function renderStatic() {
    $("lqa-custom").innerHTML = `<div class="label">Build your own delivery behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="lqa-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("lqa-rules").innerHTML = `<div class="label">Placeholder delivery rules in this demo</div><ul class="small" style="margin:4px 0 0;padding-left:18px"><li>At most ${BUDGET} Live Activity updates per activity in any rolling ${WINDOW} s window.</li><li>A Live Activity with no update for ${mmss(STALE_AFTER)} should show as stale.</li><li>The same event id within ${mmss(DEDUPE_WINDOW)} is a retry, not a new alert.</li><li>An approval tapped at or after its expiry is refused.</li></ul><p class="note" style="margin:8px 0 0">Invented numbers for this demo, not Apple's delivery rules or any product's real limits.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("lqa-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("lqa-filter").onchange = () => { onlyBad = $("lqa-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("lqa-c-" + k).onchange = () => { custom[k] = $("lqa-c-" + k).value; render(); }));
    render();
  });
})();
