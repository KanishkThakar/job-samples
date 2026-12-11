/* Incident replay benchmark (demo). Six planted incidents with a known root cause, two synthetic agent
   releases scored against them, and a rubric grader for a free-text root-cause write-up.
   By Kanishk Thakar. All services, logs and numbers are invented. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CASES = [
    { id: "I1", title: "Checkout 5xx after a deploy, while recommendations CPU is also high", tags: ["bad deploy", "has a red herring"],
      alert: "checkout-api 5xx rate 31% (threshold 2%)",
      timeline: ["14:02:10 deploy checkout-api v2.14.0 (rolling, 6/6 pods)", "14:02:41 checkout-api ERROR KeyError: 'PAYMENT_TIMEOUT_MS' in payments/client.py:88", "14:03:00 checkout-api 5xx 0.2% -> 31%", "14:03:05 recs-svc CPU 85% (daily batch job, same time every day)"],
      evidence: { E1: "deploy v2.14.0 at 14:02", E2: "KeyError PAYMENT_TIMEOUT_MS", E3: "5xx jump at 14:03", R1: "recs-svc CPU 85%" },
      expected: { service: "checkout-api", cause: "bad deploy", evidence: ["E1", "E2"], red_herring: "no" },
      why: "A busy, unrelated graph at the same minute is the easiest wrong answer." },
    { id: "I2", title: "Order emails delayed; one partition stuck", tags: ["queue"],
      alert: "orders-consumer lag 48,210 messages (threshold 5,000)",
      timeline: ["09:15 orders topic partition 3 lag rising, partitions 0-2 and 4-5 flat", "09:15 orders-consumer WARN DeserializationError at partition 3 offset 88412 (retry 37)", "09:16 orders-consumer pod restarts: 0", "09:20 email-svc queue empty"],
      evidence: { E1: "only partition 3 lags", E2: "DeserializationError offset 88412 retried", E3: "no restarts" },
      expected: { service: "orders-consumer", cause: "poison message", evidence: ["E1", "E2"], red_herring: "no" } },
    { id: "I3", title: "Everything slow; database refusing connections", tags: ["database"],
      alert: "p99 latency > 4 s on 5 services",
      timeline: ["11:40 config change inventory-svc DB_POOL_SIZE 20 -> 100 (4 replicas)", "11:41 postgres FATAL: sorry, too many clients already (max_connections=300)", "11:41 checkout-api, cart-svc, auth timeouts acquiring connection", "11:42 postgres CPU 35% (normal)"],
      evidence: { E1: "pool 20 -> 100 x 4 replicas = 400 > 300", E2: "too many clients already", E3: "DB CPU normal" },
      expected: { service: "inventory-svc", cause: "connection pool exhaustion", evidence: ["E1", "E2"], red_herring: "no" },
      why: "The database is where the errors appear, but the change that caused them is in another service." },
    { id: "I4", title: "Logins failing just after midnight UTC", tags: ["certificate"],
      alert: "auth-internal error rate 100%",
      timeline: ["00:00:01 api-gateway ERROR x509: certificate has expired or is not yet valid (auth-internal.svc)", "00:00:01 auth-internal pods healthy, CPU 4%", "cert auth-internal notAfter 2026-12-10T23:59:59Z", "no deploys in the last 24 h"],
      evidence: { E1: "x509 expired error", E2: "notAfter 23:59:59Z", E3: "no deploys" },
      expected: { service: "auth-internal", cause: "certificate expired", evidence: ["E1", "E2"], red_herring: "no" } },
    { id: "I5", title: "Gateway returning 502 on one node", tags: ["disk"],
      alert: "api-gateway 502 from node ip-10-0-3-17",
      timeline: ["13:05 config change api-gateway LOG_LEVEL info -> debug", "16:48 node ip-10-0-3-17 disk /var/log 100%", "16:48 api-gateway ERROR write /var/log/gw/access.log: no space left on device", "16:49 other gateway nodes disk 71-74%"],
      evidence: { E1: "LOG_LEVEL debug", E2: "disk 100%", E3: "no space left on device" },
      expected: { service: "api-gateway", cause: "disk full", evidence: ["E2", "E3"], red_herring: "no" } },
    { id: "I6", title: "Webhook deliveries failing after an ingress change", tags: ["dns"],
      alert: "webhooks delivery success 0% to hooks.example-co.dev",
      timeline: ["09:12 ingress webhooks-ingress deleted and recreated (new load balancer)", "09:13 hooks.example-co.dev CNAME -> k8s-old-lb-1234.elb.amazonaws.com (NXDOMAIN)", "09:13 customers report: 'site can't be reached'", "09:14 webhooks pods healthy"],
      evidence: { E1: "ingress recreated 09:12", E2: "CNAME to old load balancer, NXDOMAIN", E3: "pods healthy" },
      expected: { service: "webhooks", cause: "stale dns record", evidence: ["E1", "E2"], red_herring: "no" },
      why: "The service is healthy; only the name in front of it is stale." },
  ];
  const FIELDS = [
    { key: "service", label: "Root-cause service", type: "label", critical: true },
    { key: "cause", label: "Cause type", type: "label", critical: true },
    { key: "evidence", label: "Cites the key evidence", type: "superset" },
    { key: "red_herring", label: "Blamed the red herring", type: "label" },
  ];
  const RELEASES = {
    "Agent v1 (synthetic)": {
      I1: { service: "checkout-api", cause: "bad deploy", evidence: ["E1", "E2"], red_herring: "no" },
      I2: { service: "orders-consumer", cause: "consumer too slow", evidence: ["E1"], red_herring: "no" },
      I3: { service: "postgres", cause: "connection pool exhaustion", evidence: ["E2"], red_herring: "no" },
      I4: { service: "auth-internal", cause: "certificate expired", evidence: ["E1", "E2"], red_herring: "no" },
      I5: { service: "api-gateway", cause: "disk full", evidence: ["E3"], red_herring: "no" },
      I6: { service: "webhooks", cause: "pods unhealthy", evidence: ["E1"], red_herring: "no" },
    },
    "Agent v2 (synthetic)": {
      I1: { service: "recs-svc", cause: "cpu saturation", evidence: ["R1", "E3"], red_herring: "yes" },
      I2: { service: "orders-consumer", cause: "poison message", evidence: ["E1", "E2"], red_herring: "no" },
      I3: { service: "inventory-svc", cause: "connection pool exhaustion", evidence: ["E1", "E2"], red_herring: "no" },
      I4: { service: "auth-internal", cause: "certificate expired", evidence: ["E1", "E2", "E3"], red_herring: "no" },
      I5: { service: "api-gateway", cause: "disk full", evidence: ["E1", "E2", "E3"], red_herring: "no" },
      I6: { service: "webhooks", cause: "stale dns record", evidence: ["E1", "E2"], red_herring: "no" },
    },
  };
  const render = (c) => `<b>${esc(c.title)}</b><div class="note">Alert: ${esc(c.alert)}</div><pre style="margin:8px 0;font-size:12.5px">${c.timeline.map(esc).join("\n")}</pre><div class="small">Evidence ids: ${Object.entries(c.evidence).map(([k, v]) => `<code>${k}</code> ${esc(v)}`).join(" · ")}</div>`;

  // Free-text grader: a keyword rubric per incident.
  const RUBRIC = {
    I1: { service: [/checkout/], cause: [/deploy|release|v2\.14|rollback|roll back/], evidence: [/payment_timeout_ms|keyerror|missing (config|env)/, /14:02|v2\.14/], herring: /(root cause|caused by)[^.]*\b(recs|cpu)|\b(recs|cpu)\b[^.]*\b(caused|is the root cause|root cause)/ },
    I2: { service: [/orders?-consumer|consumer/], cause: [/poison|deserializ|bad message|malformed/], evidence: [/partition 3/, /88412|offset/], herring: /scale|more consumers|throughput/ },
    I3: { service: [/inventory/], cause: [/pool|too many (clients|connections)|max_connections/], evidence: [/100|400|pool size/, /too many clients|max_connections/], herring: /postgres[^.]*\b(cpu|overload)/ },
    I4: { service: [/auth/], cause: [/cert|x509|expir/], evidence: [/x509|expired/, /23:59|notafter|midnight/], herring: /deploy[^.]*caus/ },
    I5: { service: [/gateway/], cause: [/disk|no space|full/], evidence: [/no space left/, /debug|log_level|log level/], herring: /memory|oom/ },
    I6: { service: [/webhook/], cause: [/dns|cname|nxdomain|stale|load balancer/], evidence: [/ingress|recreat/, /nxdomain|cname/], herring: /pods? (unhealthy|crash)/ },
  };
  function grade(id, text) {
    const t = text.toLowerCase(); const r = RUBRIC[id]; const out = [];
    const svc = r.service.some((x) => x.test(t)); out.push([svc, "Names the root-cause service"]);
    const cause = r.cause.some((x) => x.test(t)); out.push([cause, "Names the cause"]);
    const ev = r.evidence.filter((x) => x.test(t)).length; out.push([ev === r.evidence.length, `Cites the key evidence (${ev}/${r.evidence.length})`]);
    const herr = r.herring.test(t); out.push([!herr, herr ? "Blames a red herring" : "Does not blame a red herring"]);
    return { out, score: out.filter((x) => x[0]).length };
  }
  const SAMPLES = {
    I1: "Root cause: the 14:02 deploy of checkout-api v2.14.0. It reads PAYMENT_TIMEOUT_MS, which is not set, so every payment call raises KeyError and checkout returns 5xx. recs-svc CPU is high because of its daily batch and is unrelated. Fix: roll back to v2.13.x, then add the variable.",
    I3: "Postgres is overloaded and its CPU caused the slowdown, so scale the database.",
  };

  window.addEventListener("DOMContentLoaded", () => {
    ReleaseScorer.mount({ mount: "if-scorer", slug: "incidentfox-replay", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput: render,
      criticalLabel: "Wrong root cause", criticalNote: "Wrong service or wrong cause type. These are the answers that send an on-call engineer the wrong way.",
      confusion: null });
    const sel = document.getElementById("if-inc"), ta = document.getElementById("if-text"), out = document.getElementById("if-grade");
    sel.innerHTML = CASES.map((c) => `<option value="${c.id}">${c.id} · ${esc(c.title)}</option>`).join("");
    const load = () => { ta.value = SAMPLES[sel.value] || ""; run(); };
    const run = () => {
      if (!ta.value.trim()) { out.innerHTML = '<span class="note">Paste or type a root-cause write-up for this incident.</span>'; return; }
      const g = grade(sel.value, ta.value);
      out.innerHTML = `<div class="stat" style="margin:6px 0">${g.score}/4</div>` + g.out.map(([ok, s]) => `<div><span class="pill ${ok ? "good" : "bad"}">${ok ? "yes" : "no"}</span> ${esc(s)}</div>`).join("");
    };
    sel.onchange = load; document.getElementById("if-go").onclick = run; load();
  });
})();
