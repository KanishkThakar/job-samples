/* Self-hosted LLM serving correctness test set (demo). Seven synthetic request traces for a small cluster of GPU servers
   running an invented model ("Model K") behind a request balancer. Hard cases are planted on purpose: a prompt too long
   for the free KV-cache memory of the first server picked, a server drained while a reply is still streaming, two
   agents sharing one GPU, a server running a different model build, a slow server whose health check still passes,
   and plain single requests. Every request is marked by hand with the expected output and a latency budget. Each
   balancer release is a set of behaviours replayed by a small event simulation (routing, queueing, draining, retries,
   batching) and scored for changed outputs, dropped streams, misrouted requests and blown latency budgets.
   Servers, model, builds and data are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const RETRY_MS = 250;

  // Invented servers. kv: KV-cache capacity in tokens; prefill and tps: tokens per second; slots: requests batched at once.
  const NODES = {
    "gpu-1": { build: "k-0412", kv: 32000, prefill: 4000, tps: 60, slots: 4, note: "full-size card" },
    "gpu-2": { build: "k-0412", kv: 12000, prefill: 3000, tps: 50, slots: 4, note: "smaller card, 12000-token KV cache" },
    "gpu-3": { build: "k-0419", kv: 32000, prefill: 4000, tps: 60, slots: 4, note: "same model name, newer build" },
    "gpu-4": { build: "k-0412", kv: 32000, prefill: 1000, tps: 12, slots: 4, note: "throttled; health check still passes" },
  };
  const BUILD = "k-0412"; // every request asks for Model K build k-0412

  // Traces. cluster: servers in balancer order. drains: [server, ms]. Each request: arrival t (ms), prompt and output
  // tokens, streaming or not, latency budget (ms), the hand-marked output, the output a different build gives (alt),
  // and for prompts marked as near-ties, the output a batch-dependent decode gives (batchAlt).
  const R = (id, t, task, prompt, out, stream, budget, expect, alt, batchAlt, agent) => ({ id, t, task, prompt, out, stream, budget, expect, alt, batchAlt, agent });
  const TRACES = [
    { id: "T1", trap: "plain request", title: "One streaming summary on an idle cluster", cluster: ["gpu-1", "gpu-2"], drains: [],
      reqs: [R("r1", 0, "Summarise support ticket 9041", 800, 120, true, 4000, "Customer cannot export reports; fixed by clearing the cache.", "Customer cannot log in; fixed by resetting the password.")],
      why: "Nothing planted. Any release should pass." },
    { id: "T2", trap: "plain request", title: "Two plain requests a second apart on one GPU", cluster: ["gpu-1"], drains: [],
      reqs: [R("r1", 0, "Classify email 9112 as billing, bug or other", 600, 90, true, 3000, "billing", "other"),
        R("r2", 1000, "Extract the invoice number from email 9113", 500, 80, true, 2000, "INV-90577", "INV-90557")],
      why: "The second request arrives while the first is still decoding. Neither output is a near-tie, so batching must not change them, and neither should wait in a queue." },
    { id: "T3", trap: "oversized prompt", title: "A long contract prompt picks the smaller card first", cluster: ["gpu-2", "gpu-1"], drains: [],
      reqs: [R("r1", 0, "Answer a question over a contract of 18000 tokens", 18000, 300, false, 12000, "Notice period: 60 days.", "Notice period: 30 days."),
        R("r2", 500, "Classify email 9120 as billing, bug or other", 400, 60, true, 2500, "bug", "billing")],
      why: "18300 tokens of KV cache do not fit in gpu-2's 12000. The request must go straight to gpu-1." },
    { id: "T4", trap: "drained node", title: "gpu-1 is drained while a reply is streaming", cluster: ["gpu-1", "gpu-2"], drains: [["gpu-1", 2000]],
      reqs: [R("r1", 0, "Draft a reply to customer 9204", 800, 300, true, 8000, "Thanks for waiting; your refund was sent today.", "Thanks for waiting; your refund is pending."),
        R("r2", 500, "Classify email 9205 as billing, bug or other", 400, 60, true, 2500, "other", "bug"),
        R("r3", 2500, "Classify email 9206 as billing, bug or other", 400, 60, true, 2500, "billing", "other")],
      why: "The drain starts at 2000 ms, 1800 ms into r1's stream. r1 must finish; r3 must go elsewhere." },
    { id: "T5", trap: "parallel agents", title: "Two agents share one GPU", cluster: ["gpu-1"], drains: [],
      reqs: [R("r1", 0, "Pick the team for ticket 9301", 1200, 200, true, 5000, "storage team", "network team", "network team", "triage-bot"),
        R("r2", 300, "Decide if order 9302 qualifies for a refund", 1000, 160, true, 4500, "yes, within 30 days", "no, outside the window", "no, outside the window", "billing-bot")],
      why: "Both prompts are marked as near-ties: a batch-dependent decode flips them. Both agents must get the same answer as when alone, inside budget." },
    { id: "T6", trap: "mixed model builds", title: "The first server in line runs a different build", cluster: ["gpu-3", "gpu-1"], drains: [],
      reqs: [R("r1", 0, "Extract the due date from invoice 9401", 700, 100, false, 3500, "2027-01-15", "2027-01-05"),
        R("r2", 2500, "Extract the total from invoice 9402", 500, 80, false, 3000, "412.00", "421.00")],
      why: "gpu-3 serves Model K too, but build k-0419. Requests for k-0412 must not land there." },
    { id: "T7", trap: "slow but healthy node", title: "A throttled server keeps passing its health check", cluster: ["gpu-4", "gpu-1"], drains: [],
      reqs: [R("r1", 0, "Summarise the call notes for account 9501", 600, 150, true, 5000, "Renewal agreed; send the new quote by Friday.", "Renewal unclear; follow up next month."),
        R("r2", 3000, "Classify email 9502 as billing, bug or other", 500, 100, true, 4000, "bug", "other")],
      why: "gpu-4 answers health checks but decodes at 12 tokens per second. It should not get traffic while gpu-1 is free." },
  ];
  const TRAPS = ["oversized prompt", "drained node", "parallel agents", "mixed model builds", "slow but healthy node", "plain request"];

  // Releases as balancer behaviours. Custom starts from Balancer r42 so its regression can be fixed by hand.
  const RELEASES = {
    "Balancer r41": { mem: "slots", drain: "cut", batch: "variant", build: "name", health: "updown" },
    "Balancer r42": { mem: "kv", drain: "finish", batch: "serial", build: "exact", health: "tps" },
  };
  const OPTIONS = {
    mem: [["slots", "free slots only"], ["kv", "free slots and KV-cache memory"]],
    drain: [["cut", "stop at once, cut in-flight work"], ["finish", "finish in-flight work, take no new"]],
    batch: [["variant", "batch-dependent numerics"], ["invariant", "batch-invariant decode (20% slower)"], ["serial", "one request per GPU at a time"]],
    build: [["name", "any server with the model name"], ["exact", "only servers with the exact build"]],
    health: [["updown", "up/down check only"], ["tps", "up/down plus measured tokens per second"]],
  };
  const LABEL = { mem: "Routing check", drain: "Draining a server", batch: "Batching", build: "Model match", health: "Health signal" };
  let custom = Object.assign({}, RELEASES["Balancer r42"]);

  // Event simulation of one trace under one release.
  function simulate(T, cfg) {
    const jobs = [], drained = {}, results = {}, attempts = {};
    T.reqs.forEach((r) => { attempts[r.id] = []; });
    const need = (r) => r.prompt + r.out;
    const live = (n, t) => jobs.filter((j) => j.node === n && j.end > t);
    const free = (n, t) => NODES[n].kv - live(n, t).reduce((s, j) => s + need(j.r), 0);
    const events = T.reqs.map((r) => ({ t: r.t, kind: "req", r, exclude: [] })).concat(T.drains.map(([n, t]) => ({ t, kind: "drain", n })));
    function route(r, t, exclude) {
      let c = T.cluster.filter((n) => !(n in drained) && !exclude.includes(n));
      if (cfg.build === "exact") c = c.filter((n) => NODES[n].build === r.build);
      if (cfg.health === "tps" && c.length) { const top = Math.max(...c.map((n) => NODES[n].tps)); c = c.filter((n) => NODES[n].tps >= 0.5 * top); }
      if (cfg.mem === "kv") c = c.filter((n) => free(n, t) >= need(r));
      let best = null;
      for (const n of c) if (best === null || live(n, t).length < live(best, t).length) best = n;
      return best;
    }
    while (events.length) {
      events.sort((a, b) => a.t - b.t || (a.kind === "drain" ? -1 : 1) - (b.kind === "drain" ? -1 : 1));
      const e = events.shift();
      if (e.kind === "drain") {
        drained[e.n] = e.t;
        if (cfg.drain === "cut") for (const j of jobs.filter((x) => x.node === e.n && x.end > e.t && !x.cut)) {
          if (j.start >= e.t) { jobs.splice(jobs.indexOf(j), 1); attempts[j.r.id].pop(); events.push({ t: e.t, kind: "req", r: j.r, exclude: [e.n] }); continue; }
          j.end = e.t; j.cut = true; attempts[j.r.id][attempts[j.r.id].length - 1].what = "cut by drain";
          if (j.r.stream) results[j.r.id] = { status: "dropped", at: e.t };
          else events.push({ t: e.t + RETRY_MS, kind: "req", r: j.r, exclude: [e.n] });
        }
        continue;
      }
      const r = Object.assign({ build: BUILD }, e.r), n = route(r, e.t, e.exclude);
      if (n === null) { results[r.id] = { status: "failed", at: e.t }; continue; }
      if (free(n, e.t) < need(r)) {
        attempts[r.id].push({ node: n, t: e.t, what: "out of KV-cache memory", misrouted: true });
        events.push({ t: e.t + RETRY_MS, kind: "req", r: e.r, exclude: e.exclude.concat([n]) });
        continue;
      }
      const N = NODES[n], slots = cfg.batch === "serial" ? 1 : N.slots, ends = live(n, e.t).map((j) => j.end).sort((a, b) => a - b);
      const start = ends.length < slots ? e.t : ends[ends.length - slots];
      const tps = cfg.batch === "invariant" ? N.tps * 0.8 : N.tps;
      const pre = Math.round((r.prompt * 1000) / N.prefill), dec = Math.round((r.out * 1000) / tps);
      const job = { r, node: n, start, end: start + pre + dec, pre, dec, cut: false };
      jobs.push(job);
      attempts[r.id].push({ node: n, t: e.t, what: "served", misrouted: N.build !== r.build, job });
    }
    const out = T.reqs.map((r) => {
      const att = attempts[r.id], misrouted = att.some((a) => a.misrouted);
      if (results[r.id]) return { r, att, misrouted, status: results[r.id].status, output: null, latency: null };
      const job = att[att.length - 1].job;
      const batched = jobs.some((j) => j !== job && j.node === job.node && j.start < job.end && job.start < j.end);
      let output = r.expect;
      if (NODES[job.node].build !== BUILD) output = r.alt;
      else if (cfg.batch === "variant" && batched && r.batchAlt) output = r.batchAlt;
      return { r, att, misrouted, status: "done", output, latency: job.end - r.t, job, batched, waited: job.start - att[att.length - 1].t };
    });
    return { out, jobs, drained };
  }

  // Scoring against the hand marks.
  function scoreTrace(T, cfg) {
    const S = simulate(T, cfg);
    S.out.forEach((x) => {
      x.changed = x.status === "done" && x.output !== x.r.expect;
      x.lost = x.status !== "done";
      x.over = x.status === "done" && x.latency > x.r.budget;
      x.ok = !x.changed && !x.lost && !x.misrouted && !x.over;
    });
    const n = (f) => S.out.filter(f).length;
    return { T, S, changed: n((x) => x.changed), lost: n((x) => x.lost), misrouted: n((x) => x.misrouted), over: n((x) => x.over), ok: S.out.every((x) => x.ok) };
  }
  function scoreAll(cfg) {
    const res = TRACES.map((T) => scoreTrace(T, cfg));
    const sum = (k) => res.reduce((t, x) => t + x[k], 0);
    return { res, passed: res.filter((x) => x.ok).length, changed: sum("changed"), lost: sum("lost"), misrouted: sum("misrouted"), over: sum("over"),
      requests: res.reduce((t, x) => t + x.T.reqs.length, 0) };
  }

  // Rendering.
  let rel = "Balancer r41", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function gantt(x) {
    const T = x.T, S = x.S, maxT = Math.max(1000, ...S.jobs.map((j) => j.end), ...T.drains.map((d) => d[1]), ...S.out.map((o) => o.r.t + o.r.budget));
    const W = 640, L = 64, rowH = 26, H = T.cluster.length * rowH + 22, X = (ms) => L + ((W - L - 8) * ms) / maxT;
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;display:block;margin:6px 0" role="img" aria-label="Timeline of ${T.id}">`;
    T.cluster.forEach((n, i) => { g += `<text x="0" y="${i * rowH + 17}" font-size="11" font-family="monospace" fill="#5d6170">${n}</text><line x1="${L}" x2="${W - 8}" y1="${i * rowH + 24}" y2="${i * rowH + 24}" stroke="#e3e1da"/>`; });
    S.out.forEach((o) => o.att.forEach((a) => {
      const i = T.cluster.indexOf(a.node), y = i * rowH + 5;
      if (!a.job) { g += `<text x="${X(a.t) - 4}" y="${y + 13}" font-size="13" fill="#b3261e">✕</text>`; return; }
      const j = a.job, col = j.cut ? "#b3261e" : o.ok ? "#1f7a4d" : "#8a5a00";
      if (j.start > a.t) g += `<rect x="${X(a.t)}" y="${y + 6}" width="${Math.max(1, X(j.start) - X(a.t))}" height="4" fill="#d9d6cc"/>`;
      g += `<rect x="${X(j.start)}" y="${y}" width="${Math.max(2, X(j.end) - X(j.start))}" height="16" rx="3" fill="${col}" opacity="0.85"/><text x="${X(j.start) + 3}" y="${y + 12}" font-size="10" fill="#fff">${o.r.id}</text>`;
    }));
    T.drains.forEach(([n, t]) => { g += `<line x1="${X(t)}" x2="${X(t)}" y1="0" y2="${H - 18}" stroke="#b3261e" stroke-dasharray="3 3"/><text x="${X(t) + 3}" y="${H - 6}" font-size="10" fill="#b3261e">drain ${n}</text>`; });
    g += `<text x="${W - 8}" y="${H - 6}" font-size="10" text-anchor="end" fill="#5d6170">${maxT} ms</text></svg>`;
    return g;
  }
  function render() {
    $("itn-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("itn-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Balancer r41"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("itn-stats").innerHTML = stat(A.changed, `${A.changed === 1 ? "changed output" : "changed outputs"} <span class="mono">(of ${A.requests} requests)</span>`)
      + stat(A.lost, "dropped streams and failed requests") + stat(A.misrouted, A.misrouted === 1 ? "misrouted request" : "misrouted requests")
      + stat(A.over, "over the latency budget")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === TRACES.length ? "good" : "warn"})">${A.passed}<small> / ${TRACES.length}</small></div><div class="small note">traces where every request matches its marks</div></div>`;
    if (rel === "Balancer r41") $("itn-reg").textContent = "Balancer r41 is the baseline. A misrouted request touched a server without enough KV-cache memory or with the wrong build, even if a retry later succeeded.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.T.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.T.id);
      $("itn-reg").innerHTML = `Against Balancer r41: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("itn-traps").innerHTML = `<div class="label">Traces passed, by planted case</div>` + TRAPS.map((t) => {
      const xs = A.res.filter((x) => x.T.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("itn-traces").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const T = x.T;
      const rows = x.S.out.map((o) => {
        const path = o.att.map((a) => `<span class="mono">${a.node}</span> ${a.what}`).join(" → ") || "no server";
        const issues = [o.changed && "changed output", o.lost && (o.status === "dropped" ? "dropped stream" : "failed"), o.misrouted && "misrouted", o.over && "over budget"].filter(Boolean);
        const got = o.status === "done" ? `‘${esc(o.output)}’` : `<span class="note">${o.status === "dropped" ? "stream cut at " + (o.att[o.att.length - 1].job ? o.att[o.att.length - 1].job.end : "?") + " ms" : "no answer"}</span>`;
        const lat = o.status === "done" ? `${o.latency} ms${o.waited ? ` <span class="note">(${o.waited} queued)</span>` : ""}` : "none";
        return `<tr><td class="mono small">${o.r.id}</td><td class="small">${esc(o.r.task)}${o.r.agent ? ` <span class="pill info">${o.r.agent}</span>` : ""}<div class="note mono" style="font-size:12px">t=${o.r.t} ms · ${o.r.prompt} in, ${o.r.out} out · ${o.r.stream ? "stream" : "no stream"}${o.r.batchAlt ? " · near-tie" : ""}</div></td>
          <td class="small">‘${esc(o.r.expect)}’<div class="note">budget ${o.r.budget} ms</div></td><td class="small">${path}</td><td class="small">${got}<div class="note">${lat}</div></td>
          <td>${o.ok ? '<span class="pill good">ok</span>' : issues.map((i) => `<span class="pill bad">${i}</span>`).join(" ")}</td></tr>`;
      }).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${T.id} · ${esc(T.title)}</b><span><span class="pill info">${T.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : "fail"}</span></span></div>
        <div class="small note" style="margin:4px 0 4px">${esc(T.why)} Servers in balancer order: ${T.cluster.map((n) => `<span class="mono">${n}</span>`).join(", ")}.</div>
        ${gantt(x)}
        <div class="tablewrap"><table><thead><tr><th>Req</th><th>Request</th><th>Marked by hand</th><th>Where it went</th><th>Got</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    }).join("") || '<p class="note">Every trace passes on this release.</p>';
  }
  function renderStatic() {
    $("itn-custom").innerHTML = `<div class="label">Build your own balancer release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="itn-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("itn-rules").innerHTML = `<div class="label">Rules the hand marks follow</div><div class="small">Every request gets the output it gets when served alone on build k-0412, inside its latency budget. A request must never touch a server that lacks the KV-cache memory for its prompt plus output, or that runs another build. A drain must not cut a stream that has started. Two requests sharing a GPU must not change each other's output. The balancer picks the eligible server with the fewest live requests, first in order on a tie; a failed attempt is retried after ${RETRY_MS} ms on another server.</div>
      <p class="note" style="margin:8px 0 0">Placeholder rules and a generic balancer chosen for this demo. Timeline: green met its marks, amber missed one, red was cut, ✕ an attempt refused for memory, grey a wait in the queue.</p>`;
    $("itn-ref").innerHTML = `<div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Server</th><th>Build</th><th>KV cache</th><th>Prefill</th><th>Decode</th><th>Slots</th><th>Note</th></tr></thead><tbody>${Object.entries(NODES).map(([n, x]) => `<tr><td class="mono small">${n}</td><td class="mono small">${x.build}</td><td class="small">${x.kv} tokens</td><td class="small">${x.prefill} tok/s</td><td class="small">${x.tps} tok/s</td><td class="small">${x.slots}</td><td class="small">${esc(x.note)}</td></tr>`).join("")}</tbody></table></div>
      <p class="note">Latency runs from arrival to the last token: any failed attempts and ${RETRY_MS} ms per retry, then queue wait, then prompt tokens / prefill speed plus output tokens / decode speed. Model K, its builds and every server are invented.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("itn-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("itn-filter").onchange = () => { onlyBad = $("itn-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("itn-c-" + k).onchange = () => { custom[k] = $("itn-c-" + k).value; render(); }));
    render();
  });
})();
