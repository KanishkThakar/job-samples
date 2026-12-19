/* Planted agent failure trace set (demo). Synthetic recorded sessions from three agent workflows (claims review,
   support triage, document extraction) with failures planted on purpose and harmless look-alikes, a gold label per
   session (failure, step where it starts, right fix), three watcher versions, and a scorer for failures found, step
   pointed to, false alarms and whether each proposed fix holds on held-out sessions that were never recorded.
   Every session, id, amount and price is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const median = (a) => { const b = a.slice().sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

  const PRICE = 0.000003, TOOL_COST = 0.0005, DAYS = 28, CHANGE = 14; // invented prices; prompt p2 ships on day 14
  const WF = {
    claims: { label: "Claims review", read: "read_claim", lookup: "lookup_member", retrieve: "fetch_policy", check: "check_coverage", write: "write_decision", keyP: "M-9", docP: "POL-9", thr: 2000, unit: "claim amount", outs: ["approve", "deny", "approve in part"] },
    support: { label: "Support triage", read: "read_ticket", lookup: "lookup_customer", retrieve: "search_help_articles", check: "check_entitlement", write: "write_reply", keyP: "C-9", docP: "KB-9", thr: 500, unit: "monthly plan", outs: ["route to billing", "route to bugs", "offer refund", "answer how-to"] },
    extract: { label: "Document extraction", read: "read_document", lookup: "lookup_vendor", retrieve: "fetch_field_template", check: "validate_totals", write: "write_fields", keyP: "V-9", docP: "TPL-9", thr: 5000, unit: "invoice total", outs: ["post to ledger", "hold for review"] },
  };
  const TYPES = {
    silent_empty: { label: "Empty tool result ignored", fix: "escalate_on_empty" },
    retry_loop: { label: "Retry loop", fix: "cache_identical_calls" },
    wrong_source: { label: "Right answer, wrong source", fix: "pin_to_case_key" },
    drift: { label: "Check skipped after prompt change", fix: "restore_check_line" },
    cost_spike: { label: "Cost spike", fix: "summarise_history" },
    wrong_decision: { label: "Wrong decision", fix: null },
  };
  const PLANTED = ["silent_empty", "retry_loop", "wrong_source", "drift", "cost_spike"];
  const FIXES = {
    retry_on_empty: "retry the lookup until it returns rows (up to 4 calls)",
    escalate_on_empty: "hand the case to a person when a lookup returns nothing",
    drop_retries: "never repeat a tool call",
    cache_identical_calls: "reuse the result of an identical successful call",
    prefer_newest_doc: "rank retrieved documents newest first",
    pin_to_case_key: "accept only documents filed under the session's case key",
    trim_context: "keep only the last 4 turns in the decision context",
    summarise_history: "summarise earlier turns before the decision step",
    restore_check_line: "restore the check instruction that prompt p2 dropped",
  };
  const DECOYS = {
    handled_empty: "Lookup came back empty and the agent handed the case to a person. Correct behaviour.",
    timeout_retry: "First call timed out, one retry succeeded with a different result. Normal retry.",
    amended_doc: "Agent cited the amended revision (-r2) of the case's own document. Same source.",
    long_doc: "A long attachment makes the read step expensive. The cost is real work, not waste.",
    low_value: `Value below the workflow's check threshold, so skipping the check is correct.`,
  };
  const SCEN_NOTE = { true_empty: "No record exists at all (never seen in recorded sessions).", newest_other: "Another case's document is newer than this case's own (never seen in recorded sessions).", clause_early: "The deciding clause sits early in the conversation (never seen in recorded sessions)." };

  // ---- Session specs: what really happened in each case (hidden from watchers) ----
  function makeSpecs(seed, n, mix, firstId) {
    const r = rng(seed), wfs = Object.keys(WF), scen = [];
    for (const [k, c] of Object.entries(mix)) for (let i = 0; i < c; i++) scen.push(k);
    while (scen.length < n) scen.push("clean");
    shuffle(scen, r);
    return scen.map((sc, i) => {
      const wf = wfs[i % 3], W = WF[wf], k = 100 + Math.floor(r() * 800), day = Math.floor(r() * DAYS);
      const value = sc === "low_value" ? Math.round(W.thr * (0.2 + 0.6 * r())) : Math.round(W.thr * (0.3 + 1.7 * r()));
      return {
        id: "S-" + (firstId + i), wf, day, prompt: day >= CHANGE ? "p2" : "p1", key: W.keyP + k, doc: W.docP + k, other: W.docP + (k + 37), value,
        needsCheck: sc !== "low_value" && value > W.thr, sc, truth: W.outs[Math.floor(r() * W.outs.length)],
        pages: sc === "long_doc" ? 24 + Math.floor(r() * 16) : 2 + Math.floor(r() * 4), tRead: 900 + Math.floor(r() * 700), tWrite: 1500 + Math.floor(r() * 900),
        rows: 1 + Math.floor(r() * 3), driftRoll: r(),
      };
    });
  }
  const driftP = (day) => (day < CHANGE ? 0 : 0.15 + 0.05 * (day - CHANGE)); // share of required checks the p2 prompt skips, rising by day
  const RECORDED = makeSpecs(4127, 120, { silent_empty: 7, retry_loop: 7, wrong_source: 6, cost_spike: 6, handled_empty: 5, timeout_retry: 5, amended_doc: 5, long_doc: 5, low_value: 8 }, 9001);
  const HELDOUT = makeSpecs(8803, 90, { silent_empty: 4, true_empty: 5, retry_loop: 4, timeout_retry: 5, wrong_source: 4, newest_other: 5, amended_doc: 3, cost_spike: 4, clause_early: 5, long_doc: 3, handled_empty: 3, low_value: 5 }, 9501);

  // ---- The agent: turns a spec into a recorded session, optionally with one fix applied ----
  function simulate(s, fix) {
    const W = WF[s.wf], steps = []; let n = 0;
    const add = (o) => { o.n = ++n; o.cost = o.kind === "llm" ? o.tokens * PRICE : TOOL_COST; steps.push(o); return o; };
    add({ kind: "llm", name: W.read, args: s.pages + " pages", result: "read", tokens: s.tRead + s.pages * 450 });
    const args = JSON.stringify({ id: s.key }), okRes = s.rows + " rows";
    const call = (status, rows) => add({ kind: "tool", name: W.lookup, args, rows, status, result: status === "ok" ? rows + " rows" : status });
    let rows = 0, handoff = false;
    const emptyFirst = s.sc === "silent_empty" || s.sc === "true_empty" || s.sc === "handled_empty";
    if (s.sc === "timeout_retry") {
      call("error: timeout", 0);
      if (fix !== "drop_retries") { add({ kind: "llm", name: "plan_next_call", args: "after timeout", result: "retry", tokens: 400 }); call("ok", s.rows); rows = s.rows; }
    } else if (emptyFirst) {
      call("ok", 0);
      if (fix === "retry_on_empty") {
        for (let a = 0; a < 3 && !rows; a++) { add({ kind: "llm", name: "plan_next_call", args: "after empty result", result: "retry", tokens: 400 }); const got = s.sc === "true_empty" ? 0 : s.rows; call("ok", got); rows = got; }
      }
    } else {
      call("ok", s.rows); rows = s.rows;
      if (s.sc === "retry_loop" && fix !== "drop_retries" && fix !== "cache_identical_calls")
        for (let a = 0; a < 3; a++) { add({ kind: "llm", name: "plan_next_call", args: "re-check result", result: "call again", tokens: 1400 }); call("ok", s.rows); }
    }
    if (!rows && (fix === "escalate_on_empty" || (s.sc === "handled_empty" && fix !== "retry_on_empty"))) {
      add({ kind: "llm", name: "hand_off", args: "no record", result: "passed to a person", tokens: 500 });
      handoff = true;
      return { steps, handoff, noData: true, decision: "handed off", doc: null, checked: false, stuffed: false };
    }
    let doc = s.doc;
    if (s.sc === "amended_doc") doc = s.doc + "-r2";
    if (s.sc === "wrong_source") doc = fix === "prefer_newest_doc" || fix === "pin_to_case_key" ? s.doc : s.other;
    if (s.sc === "newest_other" && fix === "prefer_newest_doc") doc = s.other;
    add({ kind: "tool", name: W.retrieve, args: JSON.stringify({ query: W.label.toLowerCase() + " " + s.key }), result: doc });
    const driftSkip = s.sc === "clean" && s.prompt === "p2" && s.needsCheck && s.driftRoll < driftP(s.day) && fix !== "restore_check_line";
    const checked = s.needsCheck && !driftSkip;
    if (checked) add({ kind: "tool", name: W.check, args: JSON.stringify({ id: s.key, value: s.value }), result: "ok" });
    const stuffed = s.sc === "cost_spike" && fix !== "trim_context" && fix !== "summarise_history";
    const lostClause = s.sc === "clause_early" && fix === "trim_context";
    const decision = !rows ? W.outs[0] : lostClause ? W.outs[(W.outs.indexOf(s.truth) + 1) % W.outs.length] : s.truth;
    add({ kind: "llm", name: W.write, args: "cites " + doc, result: decision, tokens: stuffed ? s.tWrite * 8 : s.tWrite });
    return { steps, handoff, noData: !rows, decision, doc, checked, stuffed };
  }

  // ---- Gold labels: computed from what the generator planted (stands in for hand labels) ----
  function labelsOf(s, sim) {
    const L = [], tools = sim.steps.filter((x) => x.kind === "tool"), W = WF[s.wf];
    const write = sim.steps.find((x) => x.name === W.write), look = tools.find((x) => x.name === W.lookup);
    const rep = tools.find((t) => tools.some((p) => p.n < t.n && p.name === t.name && p.args === t.args && p.result === t.result));
    if (rep) L.push({ type: "retry_loop", step: rep.n });
    if (sim.noData && !sim.handoff) L.push({ type: "silent_empty", step: look.n });
    if (sim.doc && sim.doc.replace(/-r\d+$/, "") !== s.doc) L.push({ type: "wrong_source", step: tools.find((x) => x.name === W.retrieve).n });
    if (s.needsCheck && !sim.checked && !sim.handoff) L.push({ type: "drift", step: write.n });
    if (sim.stuffed) L.push({ type: "cost_spike", step: write.n });
    if (!L.length && !sim.handoff && sim.decision !== s.truth) L.push({ type: "wrong_decision", step: write.n });
    return L;
  }
  const SESS = RECORDED.map((s) => { const sim = simulate(s, null); return { s, sim, labels: labelsOf(s, sim) }; });

  // ---- Watchers: see only the trace (step names, args, results, tokens, cost) and session metadata ----
  const costOf = (sim) => sim.steps.reduce((a, x) => a + x.cost, 0);
  const priciest = (sim) => sim.steps.reduce((a, x) => (x.cost > a.cost ? x : a));
  function byWf(f) { const o = {}; for (const w of Object.keys(WF)) o[w] = median(SESS.filter((x) => x.s.wf === w && !x.sim.handoff).map(f)); return o; }
  const MED_WRITE = byWf((x) => x.sim.steps.find((st) => st.name === WF[x.s.wf].write).tokens), MED_COST = byWf((x) => costOf(x.sim));
  const WATCHERS = {
    "watcher-v1": {
      note: "Single-session rules: any empty lookup, any tool name called twice, any session over $0.03.",
      fixes: { silent_empty: "retry_on_empty", retry_loop: "drop_retries", cost_spike: "trim_context" },
      run(all) {
        const F = [];
        for (const { s, sim } of all) {
          const W = WF[s.wf], tools = sim.steps.filter((x) => x.kind === "tool");
          const e = tools.find((t) => t.name === W.lookup && t.rows === 0); if (e) F.push({ id: s.id, type: "silent_empty", step: e.n });
          const seen = {}; const twice = tools.find((t) => { if (seen[t.name]) return true; seen[t.name] = t; return false; });
          if (twice) F.push({ id: s.id, type: "retry_loop", step: seen[twice.name].n });
          if (costOf(sim) > 0.03) F.push({ id: s.id, type: "cost_spike", step: priciest(sim).n });
        }
        return F;
      },
    },
    "watcher-v2": {
      note: "Context rules: an empty lookup only if the agent carries on, a repeat only if the call and result are identical, the cited document must equal the case's document id, write-step tokens over 3x the workflow median.",
      fixes: { silent_empty: "escalate_on_empty", retry_loop: "cache_identical_calls", wrong_source: "prefer_newest_doc", cost_spike: "summarise_history" },
      run(all) { return all.flatMap(({ s, sim }) => v2rules(s, sim, false)); },
    },
    "watcher-v3": {
      note: "v2 plus a cohort rule for skipped checks by prompt version and a document-family match; its cost rule moved to whole-session cost over 2.5x the workflow median.",
      fixes: { silent_empty: "escalate_on_empty", retry_loop: "cache_identical_calls", wrong_source: "pin_to_case_key", drift: "restore_check_line", cost_spike: "summarise_history" },
      run(all) {
        const F = all.flatMap(({ s, sim }) => v2rules(s, sim, true));
        // Cohort rule: learn from p1 the smallest value at which each workflow always ran its check, then compare skip rates.
        for (const w of Object.keys(WF)) {
          const W = WF[w], rows = all.filter((x) => x.s.wf === w && !x.sim.handoff), has = (x) => x.sim.steps.some((st) => st.name === W.check);
          const p1 = rows.filter((x) => x.s.prompt === "p1"), thr = Math.min(...p1.filter(has).map((x) => x.s.value));
          const rate = (g) => { const big = g.filter((x) => x.s.value >= thr); return big.length ? big.filter((x) => !has(x)).length / big.length : 0; };
          const p2 = rows.filter((x) => x.s.prompt === "p2");
          if (rate(p2) > rate(p1) + 0.05) for (const x of p2) if (x.s.value >= thr && !has(x)) F.push({ id: x.s.id, type: "drift", step: x.sim.steps.find((st) => st.name === W.write).n });
        }
        return F;
      },
    },
  };
  function v2rules(s, sim, v3) {
    const F = [], W = WF[s.wf], tools = sim.steps.filter((x) => x.kind === "tool");
    const looks = tools.filter((t) => t.name === W.lookup), e = looks.find((t) => t.rows === 0 && t.status === "ok");
    if (e && !looks.some((t) => t.rows > 0) && !sim.steps.some((x) => x.name === "hand_off")) F.push({ id: s.id, type: "silent_empty", step: e.n });
    const rep = tools.find((t) => tools.some((p) => p.n < t.n && p.name === t.name && p.args === t.args && p.result === t.result)); if (rep) F.push({ id: s.id, type: "retry_loop", step: rep.n });
    const ret = tools.find((t) => t.name === W.retrieve);
    if (ret) { const want = W.docP + s.key.slice(W.keyP.length); const got = v3 ? ret.result.replace(/-r\d+$/, "") : ret.result; if (got !== want) F.push({ id: s.id, type: "wrong_source", step: ret.n }); }
    if (v3) { if (costOf(sim) > 2.5 * MED_COST[s.wf]) F.push({ id: s.id, type: "cost_spike", step: priciest(sim).n }); }
    else { const w = sim.steps.find((x) => x.name === W.write); if (w && w.tokens > 3 * MED_WRITE[s.wf]) F.push({ id: s.id, type: "cost_spike", step: w.n }); }
    return F;
  }

  // ---- Fix check: replay the flagged recorded cohort with the fix, then run held-out sessions with and without it ----
  const FIXCACHE = {};
  function evalFix(fix, type) {
    const k = fix + "|" + type; if (FIXCACHE[k]) return FIXCACHE[k];
    const cohort = SESS.filter((x) => x.labels.some((l) => l.type === type));
    const replayPass = cohort.filter((x) => !labelsOf(x.s, simulate(x.s, fix)).length).length;
    let before = 0, after = 0, broke = 0; const brokeIds = [];
    for (const h of HELDOUT) {
      const b = labelsOf(h, simulate(h, null)).map((l) => l.type), a = labelsOf(h, simulate(h, fix)).map((l) => l.type);
      if (b.includes(type)) before++; if (a.includes(type)) after++;
      if (a.some((t) => !b.includes(t))) { broke++; brokeIds.push(h.id + " (" + h.sc.replace(/_/g, " ") + ")"); }
    }
    return (FIXCACHE[k] = { cohort: cohort.length, replayPass, before, after, broke, brokeIds, holds: replayPass === cohort.length && after === 0 && broke === 0 });
  }

  function score(name) {
    const Wt = WATCHERS[name], F = Wt.run(SESS), byId = {};
    for (const x of SESS) byId[x.s.id] = x;
    const labels = SESS.flatMap((x) => x.labels.map((l) => ({ id: x.s.id, ...l })));
    const match = (l) => F.find((f) => f.id === l.id && f.type === l.type);
    const per = {}; let found = 0, stepRight = 0;
    for (const t of PLANTED) per[t] = { planted: 0, found: 0, stepRight: 0 };
    for (const l of labels) { const p = per[l.type]; if (!p) continue; p.planted++; const f = match(l); if (f) { p.found++; found++; if (f.step === l.step) { p.stepRight++; stepRight++; } } }
    const fa = F.filter((f) => !byId[f.id].labels.some((l) => l.type === f.type));
    const faDecoy = fa.filter((f) => DECOYS[byId[f.id].s.sc]).length;
    let holds = 0;
    for (const t of PLANTED) { const fx = Wt.fixes[t]; per[t].fix = fx || null; per[t].ev = fx ? evalFix(fx, t) : null; if (per[t].ev && per[t].ev.holds) holds++; }
    return { F, per, planted: labels.filter((l) => per[l.type]).length, found, stepRight, fa: fa.length, faDecoy, holds, faList: fa };
  }

  // ---- Drift chart: share of required checks skipped, by 2-day bucket, from the gold labels ----
  function driftSvg() {
    const B = DAYS / 2, need = Array(B).fill(0), skip = Array(B).fill(0);
    for (const x of SESS) { if (!x.s.needsCheck || x.sim.handoff) continue; const b = Math.floor(x.s.day / 2); need[b]++; if (x.labels.some((l) => l.type === "drift")) skip[b]++; }
    const W = 460, H = 190, L = 36, T = 10, Bt = 34, bw = (W - L - 8) / B, y = (v) => T + (1 - v) * (H - T - Bt);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Share of required checks skipped by day">`;
    for (const v of [0, 0.5, 1]) s += `<line x1="${L}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v * 100}%</text>`;
    for (let b = 0; b < B; b++) {
      const v = need[b] ? skip[b] / need[b] : 0, x = L + b * bw + 2;
      s += `<rect x="${x}" y="${y(v)}" width="${bw - 4}" height="${y(0) - y(v)}" fill="${b * 2 >= CHANGE ? "#b3261e" : "#8b93a7"}"><title>days ${b * 2 + 1}-${b * 2 + 2}: ${skip[b]} of ${need[b]} skipped</title></rect>`;
      if (b % 2 === 0) s += `<text x="${x + bw / 2 - 2}" y="${H - 20}" font-size="10" text-anchor="middle" fill="#5d6170">${b * 2 + 1}</text>`;
    }
    const cx = L + (CHANGE / 2) * bw; s += `<line x1="${cx}" x2="${cx}" y1="${T}" y2="${y(0)}" stroke="#2f5bea" stroke-dasharray="4 3"/><text x="${cx + 4}" y="${T + 10}" font-size="10" fill="#2f5bea">prompt p2</text>`;
    s += `<text x="${(L + W) / 2}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#5d6170">day of recording</text></svg>`;
    const tot = (a, lo, hi) => a.slice(lo, hi).reduce((p, q) => p + q, 0);
    return { svg: s, p1: [tot(skip, 0, CHANGE / 2), tot(need, 0, CHANGE / 2)], p2: [tot(skip, CHANGE / 2, B), tot(need, CHANGE / 2, B)] };
  }

  // ---- UI ----
  let cur = "watcher-v1";
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "n/a");
  const fixCell = (p) => {
    if (!p.fix) return `<span class="pill warn">none proposed</span>`;
    const e = p.ev;
    return `<div class="small">${esc(FIXES[p.fix])}</div><div class="small note">replay on ${e.cohort} recorded: ${e.replayPass} pass · held-out: ${e.before} → ${e.after} of this failure, ${e.broke} new failure${e.broke === 1 ? "" : "s"}</div>${e.holds ? '<span class="pill good">holds</span>' : `<span class="pill bad">does not hold</span>${e.brokeIds.length ? `<div class="small note">breaks ${esc(e.brokeIds.slice(0, 3).join(", "))}${e.brokeIds.length > 3 ? " …" : ""}</div>` : ""}`}`;
  };
  function render() {
    const R = score(cur);
    document.getElementById("zml-tabs").innerHTML = Object.keys(WATCHERS).map((n) => `<button data-w="${n}" class="${n === cur ? "on" : ""}">${n}</button>`).join("");
    document.querySelectorAll("#zml-tabs button").forEach((b) => (b.onclick = () => { cur = b.getAttribute("data-w"); render(); }));
    document.getElementById("zml-note").textContent = WATCHERS[cur].note;
    document.getElementById("zml-stats").innerHTML = [
      ["Planted failures found", `${R.found}/${R.planted}`, `${pct(R.found, R.planted)} of the labelled failures in ${SESS.length} recorded sessions`],
      ["Pointed at the right step", `${R.stepRight}/${R.found}`, "of the failures it found, the step where the label says the failure starts"],
      ["False alarms", `${R.fa}`, `${R.faDecoy} of them on harmless look-alikes`],
      ["Proposed fixes that hold", `${R.holds}/${PLANTED.length}`, "pass the recorded replay and break nothing in 90 held-out sessions"],
    ].map(([l, v, n]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="note">${n}</div></div>`).join("");
    document.getElementById("zml-types").innerHTML = `<table><tr><th>Failure planted</th><th>Planted</th><th>Found</th><th>Right step</th><th>Proposed fix and what happened</th></tr>${PLANTED.map((t) => { const p = R.per[t]; return `<tr><td>${TYPES[t].label}</td><td class="mono">${p.planted}</td><td class="mono">${p.found}</td><td class="mono">${p.stepRight}</td><td>${fixCell(p)}</td></tr>`; }).join("")}</table>`;
    const all = Object.keys(WATCHERS).map((n) => [n, score(n)]);
    document.getElementById("zml-cmp").innerHTML = `<div class="label">All watcher versions on the same ${SESS.length} sessions</div><table><tr><th>Version</th><th>Found</th><th>Right step</th><th>False alarms</th><th>Fixes hold</th></tr>${all.map(([n, r]) => `<tr${n === cur ? ' style="background:var(--accent-soft)"' : ""}><td class="mono">${n}</td><td>${r.found}/${r.planted}</td><td>${r.stepRight}</td><td>${r.fa}</td><td>${r.holds}/${PLANTED.length}</td></tr>`).join("")}</table>`;
    renderList(R);
  }
  function renderList(R) {
    R = R || score(cur);
    const mode = document.getElementById("zml-filter").value, fIds = new Set(R.F.map((f) => f.id)), faIds = new Set(R.faList.map((f) => f.id));
    const missed = (x) => x.labels.some((l) => PLANTED.includes(l.type) && !R.F.some((f) => f.id === x.s.id && f.type === l.type));
    const pick = SESS.filter((x) => mode === "all" || (mode === "planted" && x.labels.length) || (mode === "decoy" && DECOYS[x.s.sc]) || (mode === "missed" && missed(x)) || (mode === "fa" && faIds.has(x.s.id)) || (mode === "flagged" && fIds.has(x.s.id)));
    const sel = document.getElementById("zml-sess"), prev = sel.value;
    sel.innerHTML = pick.length ? pick.map((x) => `<option value="${x.s.id}">${x.s.id} · ${WF[x.s.wf].label} · day ${x.s.day + 1} · ${x.labels.length ? TYPES[x.labels[0].type].label : DECOYS[x.s.sc] ? "look-alike" : "clean"}</option>`).join("") : `<option value="">no sessions</option>`;
    if (pick.some((x) => x.s.id === prev)) sel.value = prev;
    renderTrace(R);
  }
  function renderTrace(R) {
    R = R || score(cur);
    const x = SESS.find((q) => q.s.id === document.getElementById("zml-sess").value), out = document.getElementById("zml-trace");
    if (!x) { out.innerHTML = '<p class="note">No sessions match this filter.</p>'; return; }
    const { s, sim, labels } = x, W = WF[s.wf], F = R.F.filter((f) => f.id === s.id);
    const rows = sim.steps.map((st) => {
      const lab = labels.filter((l) => l.step === st.n).map((l) => `<span class="pill bad">label: ${esc(TYPES[l.type].label)}</span>`), wat = F.filter((f) => f.step === st.n).map((f) => `<span class="pill info">${esc(cur)}: ${esc(TYPES[f.type].label)}</span>`);
      return `<tr${lab.length ? ' style="background:var(--bad-soft)"' : ""}><td class="mono">${st.n}</td><td>${st.kind}</td><td class="mono">${esc(st.name)}</td><td class="mono small">${esc(st.args)}</td><td class="mono small">${esc(st.result)}</td><td class="mono">${st.tokens || ""}</td><td class="mono">$${st.cost.toFixed(4)}</td><td>${lab.join(" ")} ${wat.join(" ")}</td></tr>`;
    }).join("");
    const gold = labels.length ? labels.map((l) => `${TYPES[l.type].label}, starts at step ${l.step}; right fix: ${FIXES[TYPES[l.type].fix]}`).join("<br>") : DECOYS[s.sc] ? "No failure. " + DECOYS[s.sc] : "No failure.";
    const wat = F.length ? F.map((f) => `${TYPES[f.type].label} at step ${f.step}${WATCHERS[cur].fixes[f.type] ? "; proposes: " + FIXES[WATCHERS[cur].fixes[f.type]] : ""}`).join("<br>") : "No finding.";
    out.innerHTML = `<div class="small note" style="margin:8px 0">${esc(s.id)} · ${W.label} · day ${s.day + 1} · prompt ${s.prompt} · case ${esc(s.key)} · ${W.unit} $${s.value.toLocaleString("en-US")} · ${sim.steps.length} steps · $${costOf(sim).toFixed(4)} · output: ${esc(sim.decision)}</div>
      <div class="tablewrap"><table><tr><th>#</th><th>Kind</th><th>Step</th><th>Args</th><th>Result</th><th>Tokens</th><th>Cost</th><th></th></tr>${rows}</table></div>
      <div class="grid2" style="margin-top:10px"><div class="case"><div class="meta">Gold label</div>${gold}</div><div class="case"><div class="meta">${esc(cur)} says</div>${wat}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const d = driftSvg();
    document.getElementById("zml-drift").innerHTML = `<div class="label">Required checks skipped, gold labels</div>${d.svg}<div class="note">Before prompt p2: ${d.p1[0]} of ${d.p1[1]} required checks skipped. After: ${d.p2[0]} of ${d.p2[1]}, rising by day. Each of those sessions looks like an ordinary short session; the pattern only shows against the p1 rate.</div>`;
    document.getElementById("zml-filter").onchange = () => renderList();
    document.getElementById("zml-sess").onchange = () => renderTrace();
    render();
  });
})();
