/* Explain API for graph-backed answers (demo). For a question an agent answered from a context graph, return the path
   it used (entities, relations, source systems), how fresh each fact is and which links were inferred, as one JSON
   payload, and render it as a trace. Tiny synthetic insurer graph; ages are fixed so the page is reproducible.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const NODES = {
    "customer:C-77": { type: "Customer", src: "Salesforce", age: 720 },
    "customer:C-77b": { type: "Customer", src: "Zendesk", age: 3 },
    "policy:P-1042": { type: "Policy", src: "Guidewire", age: 2 },
    "claim:CL-9": { type: "Claim", src: "ClaimsDB", age: 0.2 },
    "adjuster:A-3": { type: "Adjuster", src: "Workday", age: 120 },
    "metric:loss_ratio": { type: "Metric", src: "Snowflake", age: 26, definition: "incurred losses / earned premium" },
    "broker:B-12": { type: "Broker", src: "Salesforce", age: 400 },
    "ticket:T-551": { type: "Ticket", src: "Zendesk", age: 1 },
    "policy:P-2210": { type: "Policy", src: "Guidewire", age: 48 },
    "customer:C-90": { type: "Customer", src: "Salesforce", age: 10 },
  };
  const EDGES = [
    ["ticket:T-551", "OPENED_BY", "customer:C-77b", 1.0],
    ["customer:C-77b", "SAME_AS", "customer:C-77", 0.82],      // inferred identity match, not a shared key
    ["customer:C-77", "HOLDS", "policy:P-1042", 1.0],
    ["policy:P-1042", "HAS_CLAIM", "claim:CL-9", 1.0],
    ["claim:CL-9", "ASSIGNED_TO", "adjuster:A-3", 1.0],
    ["policy:P-1042", "REPORTED_IN", "metric:loss_ratio", 1.0],
    ["policy:P-1042", "SOLD_BY", "broker:B-12", 1.0],
    ["customer:C-90", "HOLDS", "policy:P-2210", 1.0],
    ["policy:P-2210", "SOLD_BY", "broker:B-12", 1.0],
    ["customer:C-77b", "SAME_AS", "customer:C-90", 0.41],      // a weak, competing identity match
  ];
  const QUESTIONS = [
    { q: "Which adjuster handles the open claim for the customer who opened Zendesk ticket #551?", from: "ticket:T-551", to: "adjuster:A-3" },
    { q: "Which broker sold the policy behind ticket #551?", from: "ticket:T-551", to: "broker:B-12" },
    { q: "Which loss-ratio figure includes the policy of customer C-77?", from: "customer:C-77", to: "metric:loss_ratio" },
    { q: "Which broker sold the policy held by customer C-90?", from: "customer:C-90", to: "broker:B-12" },
  ];
  function adj(minConf) {
    const A = {};
    for (const [a, r, b, c] of EDGES) { if (c < minConf) continue; (A[a] = A[a] || []).push([r, b, c]); (A[b] = A[b] || []).push([r + "⁻¹", a, c]); }
    return A;
  }
  // Breadth-first search for the shortest path; ties broken by higher product of confidences.
  function path(src, dst, minConf) {
    const A = adj(minConf); let best = null; const q = [[src, [], 1]]; const seen = { [src]: 0 };
    while (q.length) {
      const [n, p, conf] = q.shift();
      if (best && p.length > best.p.length) break;
      if (n === dst) { if (!best || conf > best.conf) best = { p, conf }; continue; }
      for (const [r, m, c] of A[n] || []) { if (seen[m] !== undefined && seen[m] < p.length + 1) continue; seen[m] = p.length + 1; q.push([m, p.concat([[n, r, m, c]]), conf * c]); }
    }
    return best;
  }
  function explain(Q, staleH, minConf, warnConf) {
    const t0 = performance.now(); const found = path(Q.from, Q.to, minConf);
    if (!found) return { question: Q.q, answer_entity: null, hops: 0, trace: [], warnings: [`No path from ${Q.from} to ${Q.to} using links with confidence ≥ ${minConf}. The agent should say it can't answer rather than guess.`], explain_ms: +(performance.now() - t0).toFixed(3) };
    const trace = found.p.map(([a, r, b, c]) => ({ from: a, relation: r, to: b, confidence: c, source: NODES[b].src, age_hours: NODES[b].age, ...(NODES[b].definition ? { definition: NODES[b].definition } : {}) }));
    const warnings = trace.filter((h) => h.age_hours > staleH).map((h) => `${h.to} from ${h.source} is ${h.age_hours} h old (> ${staleH} h)`)
      .concat(trace.filter((h) => h.confidence < warnConf).map((h) => `${h.from} → ${h.to} relies on an inferred link (${h.relation}, confidence ${h.confidence})`));
    return { question: Q.q, answer_entity: Q.to, hops: trace.length, path_confidence: +found.conf.toFixed(3), trace, warnings, explain_ms: +(performance.now() - t0).toFixed(3) };
  }
  function render() {
    const Q = QUESTIONS[+document.getElementById("zm-q").value];
    const staleH = +document.getElementById("zm-stale").value, minConf = +document.getElementById("zm-min").value;
    document.getElementById("zm-stale-v").textContent = staleH; document.getElementById("zm-min-v").textContent = minConf.toFixed(2);
    const out = explain(Q, staleH, minConf, 0.9);
    const hop = (h, i) => `<div class="row" style="align-items:flex-start;gap:10px;margin:8px 0"><span class="pill info" style="min-width:26px;text-align:center">${i + 1}</span>
      <div><span class="mono small">${esc(h.from)}</span> <b>—${esc(h.relation)}→</b> <span class="mono small">${esc(h.to)}</span>
      <div class="small note">source ${esc(h.source)} · ${h.age_hours} h old ${h.age_hours > staleH ? '<span class="pill warn">stale</span>' : ""} · confidence ${h.confidence} ${h.confidence < 0.9 ? '<span class="pill bad">inferred</span>' : ""}${h.definition ? ` · definition: ${esc(h.definition)}` : ""}</div></div></div>`;
    document.getElementById("zm-trace").innerHTML = `<div class="card"><div class="label">Answer: ${out.answer_entity ? esc(out.answer_entity) : "none"} · ${out.hops} hop${out.hops === 1 ? "" : "s"}${out.path_confidence !== undefined ? ` · path confidence ${out.path_confidence}` : ""}</div>
      ${out.trace.map(hop).join("")}
      ${out.warnings.length ? out.warnings.map((w) => `<div class="small" style="margin-top:6px"><span class="pill bad">check</span> ${esc(w)}</div>`).join("") : '<div class="small" style="margin-top:6px"><span class="pill good">no warnings</span></div>'}</div>`;
    document.getElementById("zm-json").textContent = JSON.stringify(out, null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("zm-q").innerHTML = QUESTIONS.map((q, i) => `<option value="${i}">${esc(q.q)}</option>`).join("");
    ["zm-q", "zm-stale", "zm-min"].forEach((id) => (document.getElementById(id).oninput = render));
    render();
  });
})();
