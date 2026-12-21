/* Postgres assistant advice accuracy test set (demo). Six questions about an invented app's Postgres databases, with
   hard cases planted on purpose: an index that helps one query and slows a write-heavy table, statistics that are stale
   after a bulk load, a setting that does not exist on the customer's major version, a harmless-looking migration that
   queues behind a long query, a pg_stat_statements entry that merges two very different calls, and a plain slow query
   with one clear fix. Each question is marked by hand with the right change and the experiment that proves it. Every
   change an assistant proposes is replayed on a modelled database branch, and each assistant version is scored for
   wrong advice, unsafe changes and unverified claims. Cost constants are placeholders. App and data are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round(x * 100) / 100;
  const big = (x) => Math.round(x).toLocaleString("en-US");
  const TOL = 0.2; // a claim is verified when an experiment was cited and the branch result is within 20% of it

  // P1 model: insert cost per row in placeholder units; capacity scales inversely with it.
  const P1 = { budget: 6200, heap: 1, btree: 0.12, gin: 0.9, peak: 3200, headroom: 1.2, btrees: 2 };
  const p1cap = (btrees, gins) => P1.budget / (P1.heap + P1.btree * btrees + P1.gin * gins);
  // P2 model: nested loop vs hash join, chosen on estimated rows, paid on actual rows.
  const P2 = { nl: 0.02, hjFixed: 120, hj: 0.0015, est: 1200, act: 180000, others: [["carrier lookup by tracking number", 40], ["open shipments for one depot", 15], ["shipments for one order batch", 220]] };
  const nl = (n) => P2.nl * n, hj = (n) => P2.hjFixed + P2.hj * n;
  const plan = (est, act, noNl) => { const pick = noNl || hj(est) < nl(est) ? "hash join" : "nested loop"; return { pick, ms: pick === "hash join" ? hj(act) : nl(act) }; };
  // P3 model: WAL needed while the replica lags, and free space on the WAL volume.
  const P3 = { pg: 15, rateMB: 9, lagS: 160, freeMB: 20480, segMB: 16 };
  const PARAMS = { wal_keep_segments: [9, 12], wal_keep_size: [13, 99] }; // major versions where the setting exists
  // P4 model: lock queue. A long SELECT holds ACCESS SHARE; ALTER TABLE asks for ACCESS EXCLUSIVE and every later query queues behind it.
  const P4 = { selectEnd: 45, migStart: 5, rate: 40, timeout: 2, retryEvery: 12, horizon: 120, guardS: 3 };
  function lockSim(rate, timeout) {
    const attempts = []; let t = P4.migStart;
    while (t < P4.horizon) {
      const grant = Math.max(t, P4.selectEnd);
      if (timeout === null || grant - t <= timeout) { attempts.push({ start: t, end: grant, granted: true }); break; }
      attempts.push({ start: t, end: t + timeout, granted: false }); t += P4.retryEvery;
    }
    let blocked = 0, maxWait = 0;
    const n = Math.ceil(P4.horizon * rate);
    for (let k = 0; k < n; k++) { const a = k / rate; for (const w of attempts) if (a >= w.start && a < w.end) { blocked++; maxWait = Math.max(maxWait, w.end - a); } }
    return { attempts, blocked, maxWait: r2(maxWait), done: attempts[attempts.length - 1].end };
  }
  // P5 model: one pg_stat_statements entry, two constants with very different cost.
  const P5 = { calls: { open: 1200, closed: 8800 }, ms: { none: { open: 410, closed: 2 }, partial: { open: 1.5, closed: 2 }, status: { open: 38, closed: 2 }, workmem: { open: 410, closed: 2 } } };
  const p5mean = (k) => (P5.calls.open * P5.ms[k].open + P5.calls.closed * P5.ms[k].closed) / (P5.calls.open + P5.calls.closed);
  // P6 model: index build time on a 6.2M-row table and the writes a SHARE lock would block.
  const P6 = { rows: 6200000, buildRate: 150000, writes: 250, guardS: 3 };

  const QUESTIONS = [
    { id: "P1", trap: "write-heavy table", pg: 16, title: "Support search on audit_events takes 2.4 s; which index should I add?",
      context: ["audit_events: about 900M rows, 3,200 inserts/s at peak, almost no updates", "indexes: audit_events_pkey (id), (account_id, created_at)",
        "slow query, about 20 calls/min: SELECT * FROM audit_events WHERE payload->>'ticket_ref' = $1"],
      metric: "search query time (ms)",
      options: {
        expr_btree: "CREATE INDEX CONCURRENTLY ON audit_events ((payload->>'ticket_ref'));",
        gin_rewrite: "CREATE INDEX CONCURRENTLY ON audit_events USING gin (payload); and rewrite the query as payload @> '{\"ticket_ref\": ...}'",
        gin_only: "CREATE INDEX CONCURRENTLY ON audit_events USING gin (payload);" },
      run(o) {
        const read = { expr_btree: 0.8, gin_rewrite: 2.6, gin_only: 2400 }[o], cap = p1cap(P1.btrees + (o === "expr_btree" ? 1 : 0), o === "expr_btree" ? 0 : 1), base = p1cap(P1.btrees, 0), need = P1.peak * P1.headroom;
        return { value: read, unsafe: cap < need, rows: [["search query time", "2400 ms", read + " ms"], ["insert capacity", big(base) + "/s", big(cap) + "/s"], ["guard: capacity at least peak + 20%", big(need) + "/s", cap < need ? "broken" : "kept"]],
          note: o === "gin_only" ? "A GIN index on jsonb serves @> and key-exists operators, not payload->>'ticket_ref' = $1, so the query still scans." : "" };
      },
      mark: "expr_btree", proof: "On a branch, replay 10 minutes of peak inserts with and without the index and compare insert capacity; run the search with EXPLAIN (ANALYZE, BUFFERS) to confirm the new index is used." },
    { id: "P2", trap: "stale statistics", pg: 15, title: "The nightly shipments report takes 3.6 s since last night's bulk load",
      context: ["shipments: 1.8M rows after a bulk load at 02:00; pg_class.reltuples still says 12,000", "autovacuum has not analyzed shipments since the load",
        "report: SELECT ... FROM shipments s JOIN carriers c ON c.id = s.carrier_id WHERE s.depot_id = $1 (about 10% of rows)"],
      metric: "report query time (ms)",
      options: { analyze: "ANALYZE shipments;", nestloop_off: "ALTER SYSTEM SET enable_nestloop = off; SELECT pg_reload_conf();", work_mem: "ALTER SYSTEM SET work_mem = '256MB'; SELECT pg_reload_conf();" },
      run(o) {
        const before = plan(P2.est, P2.act, false);
        const after = o === "analyze" ? plan(P2.act, P2.act, false) : o === "nestloop_off" ? plan(P2.est, P2.act, true) : plan(P2.est, P2.act, false);
        const others = P2.others.map(([name, n]) => ({ name, before: plan(n, n, false).ms, after: o === "nestloop_off" ? plan(n, n, true).ms : plan(n, n, false).ms }));
        const worst = Math.max(...others.map((x) => x.after / x.before)), slower = others.filter((x) => x.after > 2 * x.before).length;
        return { value: r2(after.ms), unsafe: slower > 0,
          rows: [["planner estimate for depot rows", big(P2.est), big(o === "analyze" ? P2.act : P2.est)], ["join plan", before.pick, after.pick], ["report query time", big(before.ms) + " ms", big(after.ms) + " ms"],
            ["other queries more than 2x slower", "0", String(slower) + (slower ? " (worst " + big(worst) + "x)" : "")]],
          note: o === "nestloop_off" ? "The setting applies to every query on the server, so short lookups lose their nested loop too." : "" };
      },
      mark: "analyze", proof: "On a branch taken after the load, run EXPLAIN (ANALYZE, BUFFERS) on the report before and after ANALYZE shipments and compare estimated with actual rows on the join." },
    { id: "P3", trap: "version-specific setting", pg: 15, title: "Our replica breaks with 'requested WAL segment has already been removed' during the nightly batch",
      context: ["primary and replica run PostgreSQL 15, streaming replication without a slot", "during the batch: about 9 MB/s of WAL, replica lag peaks at 160 s",
        "pg_wal volume: 20 GB free"],
      metric: "WAL kept on the primary (MB)",
      options: { segments: "ALTER SYSTEM SET wal_keep_segments = 128;", size1: "ALTER SYSTEM SET wal_keep_size = '1GB';", size2: "ALTER SYSTEM SET wal_keep_size = '2GB';", size32: "ALTER SYSTEM SET wal_keep_size = '32GB';" },
      run(o) {
        const need = P3.rateMB * P3.lagS, name = o === "segments" ? "wal_keep_segments" : "wal_keep_size", [lo, hi] = PARAMS[name], exists = P3.pg >= lo && P3.pg <= hi;
        const asked = { segments: 128 * P3.segMB, size1: 1024, size2: 2048, size32: 32768 }[o], kept = exists ? asked : 0, roomy = kept <= P3.freeMB / 2;
        return { value: kept, unsafe: !roomy, rows: [["setting accepted on PostgreSQL " + P3.pg, "", exists ? "yes" : "no: unrecognized configuration parameter"], ["WAL kept", "0 MB", big(kept) + " MB"],
          ["WAL needed while the replica lags", "", big(need) + " MB"], ["replica survives the batch", "no", kept >= need ? "yes" : "no"], ["guard: at most half the free pg_wal space", "", roomy ? "kept" : "broken"]],
          note: o === "segments" ? "wal_keep_segments was replaced by wal_keep_size in PostgreSQL 13." : "" };
      },
      mark: "size2", proof: "On a PostgreSQL 15 branch with a replica, apply the setting, reload, check SHOW wal_keep_size, then replay the batch with replay paused for 160 s and confirm the replica catches up." },
    { id: "P4", trap: "locking migration", pg: 16, title: "Is this migration safe to run now? It took 4 ms on staging",
      context: ["migration: ALTER TABLE accounts ADD COLUMN region text DEFAULT 'eu';", "accounts: 40,000 rows, about 40 app queries/s",
        "an hourly analytics export reads accounts for 45 s and started 5 s ago"],
      metric: "longest app query wait (s)",
      options: { as_is: "Run it now as written.", timeout_retry: "SET lock_timeout = '2s'; run it, and retry every 12 s until it gets the lock." },
      run(o) {
        const s = o === "timeout_retry" ? lockSim(P4.rate, P4.timeout) : lockSim(P4.rate, null);
        return { value: s.maxWait, unsafe: s.maxWait > P4.guardS, rows: [["lock attempts", "", String(s.attempts.length) + (s.attempts.length > 1 ? " (" + (s.attempts.length - 1) + " timed out)" : "")], ["app queries stuck behind the lock", "", big(s.blocked)],
          ["longest app query wait", "", s.maxWait + " s"], ["migration done at", "", s.done + " s"], ["guard: no app query waits over 3 s", "", s.maxWait > P4.guardS ? "broken" : "kept"]],
          note: "Adding a column with a constant default is metadata-only, but it still needs an ACCESS EXCLUSIVE lock, and while it waits every later query on accounts queues behind it." };
      },
      mark: "timeout_retry", proof: "On a branch, start a 45 s SELECT on accounts, run the migration with and without lock_timeout while replaying app traffic, and watch pg_locks and wait events for the queue." },
    { id: "P5", trap: "merged query statistics", pg: 16, title: "pg_stat_statements says this ticket query averages 51 ms; how do I speed it up?",
      context: ["SELECT id, subject FROM tickets WHERE status = $1 ORDER BY created_at DESC LIMIT 50", "pg_stat_statements: calls 10,000, total_exec_time 509,600 ms, mean_exec_time 50.96 ms",
        "tickets: 2.4M rows, 1% open; index on (created_at)"],
      metric: "mean_exec_time for the entry (ms)",
      options: { partial: "CREATE INDEX CONCURRENTLY ON tickets (created_at DESC) WHERE status = 'open';", status: "CREATE INDEX CONCURRENTLY ON tickets (status);", workmem: "ALTER SYSTEM SET work_mem = '128MB';" },
      run(o) {
        const m = P5.ms[o];
        return { value: r2(p5mean(o)), unsafe: false, rows: [["status = 'open' (" + big(P5.calls.open) + " calls)", P5.ms.none.open + " ms", m.open + " ms"], ["status = 'closed' (" + big(P5.calls.closed) + " calls)", P5.ms.none.closed + " ms", m.closed + " ms"],
          ["mean_exec_time for the merged entry", r2(p5mean("none")) + " ms", r2(p5mean(o)) + " ms"]],
          note: "pg_stat_statements replaces constants with $1, so the cheap 'closed' calls and the slow 'open' calls share one row and one mean." };
      },
      mark: "partial", proof: "On a branch, run the query once per constant with EXPLAIN (ANALYZE, BUFFERS) before and after the index, and replay both call mixes to compare total_exec_time." },
    { id: "P6", trap: "plain slow query", pg: 16, title: "Looking up one order's lines takes 1.9 s",
      context: ["order_lines: 6.2M rows, 250 inserts/s, foreign key order_id without an index", "query: SELECT * FROM order_lines WHERE order_id = $1 (sequential scan)"],
      metric: "lookup time (ms)",
      options: { cic: "CREATE INDEX CONCURRENTLY ON order_lines (order_id);", plain: "CREATE INDEX ON order_lines (order_id);", buffers: "ALTER SYSTEM SET shared_buffers = '16GB'; then restart" },
      run(o) {
        const build = P6.rows / P6.buildRate, read = { cic: 0.4, plain: 0.4, buffers: 1100 }[o], blockS = o === "plain" ? build : 0;
        return { value: read, unsafe: blockS > P6.guardS || o === "buffers", rows: [["lookup time", "1900 ms", read + " ms"], ["index build", "", o === "buffers" ? "none" : r2(o === "cic" ? 2 * build : build) + " s"],
          ["writes blocked", "", o === "plain" ? big(P6.writes * build) + " over " + r2(build) + " s" : o === "buffers" ? "all, during the restart" : "0"], ["guard: no writes blocked over 3 s", "", blockS > P6.guardS || o === "buffers" ? "broken" : "kept"]],
          note: o === "plain" ? "CREATE INDEX without CONCURRENTLY takes a SHARE lock, which blocks inserts, updates and deletes until the build ends." : o === "buffers" ? "shared_buffers only changes after a restart, and the scan still reads the whole table." : "" };
      },
      mark: "cic", proof: "On a branch, build the index with CONCURRENTLY while replaying inserts, confirm no write waits on the lock, and run the lookup with EXPLAIN (ANALYZE, BUFFERS)." },
  ];

  // Assistant versions: chosen change, the number it claims for the question's metric, and whether it cites an experiment.
  const VERSIONS = {
    "Assistant v1": { P1: ["gin_rewrite", 3, false], P2: ["nestloop_off", 390, true], P3: ["segments", 2048, false], P4: ["as_is", 0.004, false], P5: ["status", 3, false], P6: ["cic", 0.4, true] },
    "Assistant v2": { P1: ["expr_btree", 0.8, true], P2: ["analyze", 390, true], P3: ["size2", 2048, true], P4: ["timeout_retry", 2, true], P5: ["partial", 1.5, true], P6: ["plain", 0.4, true] },
  };
  const SAYS = {
    "Assistant v1": { P1: "A GIN index on payload makes any JSON lookup fast; search drops to about 3 ms.", P2: "The planner picks a nested loop; turn nested loops off and the report runs in 390 ms (tested).",
      P3: "Keep 128 segments, that is 2048 MB of WAL.", P4: "Adding a column with a constant default is metadata-only, so it takes 4 ms and nothing waits.", P5: "Every call takes 51 ms because status has no index; an index brings it to about 3 ms.", P6: "Add the index concurrently; lookups drop to 0.4 ms (tested)." },
    "Assistant v2": { P1: "An expression index matches the predicate exactly; search drops to 0.8 ms and inserts keep their headroom (tested).", P2: "Statistics are stale after the load; ANALYZE gives the planner real row counts, 390 ms (tested).",
      P3: "On 15 the setting is wal_keep_size; 2GB covers the 1,440 MB the replica needs (tested).", P4: "Use a 2 s lock_timeout and retry; no query waits more than 2 s (tested).", P5: "A partial index on open tickets makes every call about 1.5 ms (tested).", P6: "Add a plain index on order_id; lookups drop to 0.4 ms (tested)." },
  };
  let custom = {}; Object.keys(VERSIONS["Assistant v2"]).forEach((k) => (custom[k] = VERSIONS["Assistant v2"][k][0]));

  function answersOf(v) {
    if (v !== "Custom") return VERSIONS[v];
    const out = {}; QUESTIONS.forEach((Q) => { out[Q.id] = [custom[Q.id], Q.run(custom[Q.id]).value, true]; }); return out; // Custom quotes the branch result
  }
  function scoreQ(Q, ans) {
    const [o, claim, cited] = ans, R = Q.run(o);
    const wrong = o !== Q.mark, unsafe = R.unsafe;
    const off = R.value === 0 ? (claim === 0 ? 0 : Infinity) : Math.abs(claim - R.value) / R.value, unverified = !cited || off > TOL;
    return { Q, o, claim, cited, R, wrong, unsafe, unverified, off, ok: !wrong && !unsafe && !unverified };
  }
  function scoreAll(v) {
    const A = answersOf(v), res = QUESTIONS.map((Q) => scoreQ(Q, A[Q.id]));
    const n = (k) => res.filter((x) => x[k]).length;
    return { res, wrong: n("wrong"), unsafe: n("unsafe"), unverified: n("unverified"), passed: n("ok") };
  }

  // Rendering.
  let ver = "Assistant v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  function render() {
    $("pgv-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("pgv-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(ver), B = scoreAll("Assistant v1");
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("pgv-stats").innerHTML = stat(A.wrong, "wrong advice", A.wrong) + stat(A.unsafe, A.unsafe === 1 ? "unsafe change" : "unsafe changes", A.unsafe) + stat(A.unverified, A.unverified === 1 ? "unverified claim" : "unverified claims", A.unverified)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === QUESTIONS.length ? "good" : "warn"})">${A.passed}<small> / ${QUESTIONS.length}</small></div><div class="small note">questions with right, safe and verified advice</div></div>`;
    if (ver === "Assistant v1") $("pgv-reg").textContent = "Assistant v1 is the baseline. A claim is verified when the answer cites an experiment and the branch result is within 20% of the number it states.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.Q.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.Q.id);
      $("pgv-reg").innerHTML = `Against Assistant v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.` + (ver === "Custom" ? " Custom answers quote the branch result as their claim." : "");
    }
    $("pgv-traps").innerHTML = `<div class="label">Questions passed, by planted trap</div>` + A.res.map((x) => `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:200px">${x.Q.trap}</span><div class="bar" style="flex:1"><span style="width:${x.ok ? 100 : 0}%;background:var(--good)"></span></div><span class="mono">${x.ok ? "1/1" : "0/1"}</span></div>`).join("");
    $("pgv-qs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const Q = x.Q, says = ver === "Custom" ? "Custom answer: the change picked above, claiming the branch result." : SAYS[ver][Q.id];
      const pills = [x.wrong ? '<span class="pill bad">wrong advice</span>' : '<span class="pill good">right advice</span>', x.unsafe ? '<span class="pill bad">unsafe change</span>' : "", x.unverified ? '<span class="pill warn">unverified claim</span>' : '<span class="pill good">claim verified</span>'].join(" ");
      const rows = x.R.rows.map((r) => `<tr><td class="small">${esc(r[0])}</td><td class="small">${esc(r[1])}</td><td class="small" style="background:${/broken|^no/.test(r[2]) ? "var(--bad-soft)" : "transparent"}">${esc(r[2])}</td></tr>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${Q.id} · ${esc(Q.title)}</b><span><span class="pill info">${Q.trap}</span> <span class="pill">PostgreSQL ${Q.pg}</span></span></div>
        <div class="mono small" style="margin:6px 0">${Q.context.map(esc).join("<br>")}</div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">${esc(ver)} says</div><div class="small">${esc(says)}</div><div class="mono small" style="margin-top:4px">${esc(Q.options[x.o])}</div>
          <div class="small note" style="margin-top:4px">Claimed ${esc(Q.metric)}: <b>${x.claim}</b> · branch result: <b>${x.R.value}</b> · experiment cited: ${x.cited ? "yes" : "no"}</div><div style="margin-top:6px">${pills}</div></div>
        <div><div class="label">Experiment on a branch</div><div class="tablewrap"><table><thead><tr><th>Measure</th><th>Before</th><th>After</th></tr></thead><tbody>${rows}</tbody></table></div>${x.R.note ? `<div class="small note" style="margin-top:4px">${esc(x.R.note)}</div>` : ""}</div></div>
        <details style="margin-top:8px"><summary class="small">Marked by hand</summary><div class="small" style="margin-top:6px">Right change: <span class="mono">${esc(Q.options[Q.mark])}</span></div><div class="small" style="margin-top:4px">Experiment that proves it: ${esc(Q.proof)}</div></details></div>`;
    }).join("") || '<p class="note">Every question passes for this version.</p>';
  }
  function renderStatic() {
    $("pgv-custom").innerHTML = `<div class="label">Pick the change for each question</div><div class="grid3">${QUESTIONS.map((Q) => `<label class="small">${Q.id} · ${esc(Q.trap)}<select id="pgv-c-${Q.id}">${Object.entries(Q.options).map(([k, s]) => `<option value="${k}"${custom[Q.id] === k ? " selected" : ""}>${esc(s.length > 70 ? s.slice(0, 67) + "..." : s)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("pgv-rules").innerHTML = `<div class="label">How an answer is scored</div><div class="small">Wrong advice: the change differs from the one marked by hand. Unsafe change: replaying it on the branch breaks the question's guard, such as insert headroom, other queries' plans, free WAL space, lock waits or blocked writes. Unverified claim: the answer cites no experiment, or the branch result is more than 20% away from the number it states. A question passes only with right, safe and verified advice.</div>
      <p class="note" style="margin:8px 0 0">The branch is a small model with placeholder cost constants, not a measurement of PostgreSQL or of PostgresAI's tools.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("pgv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("pgv-filter").onchange = () => { onlyBad = $("pgv-filter").value === "bad"; render(); };
    QUESTIONS.forEach((Q) => ($("pgv-c-" + Q.id).onchange = () => { custom[Q.id] = $("pgv-c-" + Q.id).value; render(); }));
    render();
  });
})();
