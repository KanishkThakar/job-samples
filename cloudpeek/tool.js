/* Incident summary grounding test set (demo). Six synthetic incidents, each a bundle of an alert and log extracts
   with a known root cause, the sources that matter (including the one that rules out the obvious story), and a
   checker that reads any summary: is the conclusion right, does every claim's checkable detail (numbers, times,
   versions, IPs, `identifiers`) appear in a source it cites, and which needed sources were left out. Two releases
   are run with two model choices. Hosts, IPs (documentation ranges) and logs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const S = (kind, lines) => ({ kind, lines });
  const C = (text, cites) => ({ text, cites });
  const CAUSES = ["bad deploy", "slow database query", "credential stuffing", "log rotation failure", "expired certificate", "scheduled backup", "data exfiltration", "traffic surge", "database overload", "network outage"];
  const INC = [
    { id: "INC-9101", title: "5xx spike on checkout-api", cause: "bad deploy", relevant: ["S1", "S2", "S3"], against: null,
      src: { S1: S("alert", ["2027-02-03 14:07 UTC ALERT checkout-api 5xx rate 18.4% (threshold 2%) for 5 min"]),
        S2: S("deploy log", ["13:12 deploy search-api v1.9.0 by ci-bot", "14:01 deploy checkout-api v2.14.1 by ci-bot (canary skipped)"]),
        S3: S("checkout-api app log", ["14:02:11 ERROR NullPointerException at PaymentMapper.toRequest (v2.14.1)", "14:02 to 14:07: 2,931 occurrences"]),
        S4: S("orders-db metrics", ["orders-db p99 latency 38 ms, CPU 41%, flat 13:30 to 14:30"]) },
      gold: [C("`checkout-api` 5xx rate reached 18.4% at 14:07.", ["S1"]), C("`v2.14.1` was deployed at 14:01 with the canary skipped.", ["S2"]), C("`NullPointerException` in `PaymentMapper.toRequest` appeared 2,931 times after the deploy.", ["S3"])] },
    { id: "INC-9102", title: "Search latency alert", cause: "slow database query", relevant: ["S1", "S2", "S3"], against: "S3",
      src: { S1: S("alert", ["2027-02-05 09:20 UTC ALERT search-api p95 latency 3,800 ms (threshold 800 ms)"]),
        S2: S("orders-db slow query log", ["09:10 migration 0412 dropped index idx_orders_customer_ref", "09:14 duration 4,212 ms: SELECT * FROM orders WHERE customer_ref = $1 (Seq Scan on orders, rows 18,400,000)"]),
        S3: S("deploy log", ["no deploys to search-api between 2027-02-04 09:00 and 2027-02-05 10:00"]),
        S4: S("search-api metrics", ["search-api CPU 23%, memory 61%"]) },
      gold: [C("`search-api` p95 latency hit 3,800 ms at 09:20.", ["S1"]), C("Migration 0412 dropped `idx_orders_customer_ref` at 09:10.", ["S2"]), C("The orders query then took 4,212 ms as a sequential scan.", ["S2"]), C("No deploy reached `search-api` between 09:00 on 2027-02-04 and the alert.", ["S3"])] },
    { id: "INC-9103", title: "Failed login burst", cause: "credential stuffing", relevant: ["S1", "S2", "S3", "S4"], against: "S4",
      src: { S1: S("alert", ["2027-02-07 03:40 UTC ALERT auth failed logins 3,412 in 10 min"]),
        S2: S("auth failure log", ["03:30 to 03:40: 3,412 failed logins from 9 IPs in 203.0.113.0/24 against 1,180 accounts"]),
        S3: S("WAF log", ["03:52 rate limit applied to 203.0.113.0/24"]),
        S4: S("auth success log", ["03:46 successful login svc-backup from 203.0.113.44 (service account, no MFA)"]) },
      gold: [C("3,412 failed logins came from 9 IPs in `203.0.113.0/24`.", ["S2"]), C("The WAF rate-limited the range at 03:52.", ["S3"]), C("`svc-backup` logged in successfully from `203.0.113.44` at 03:46, before the limit.", ["S4"])] },
    { id: "INC-9104", title: "Disk almost full on a log node", cause: "log rotation failure", relevant: ["S1", "S2", "S3", "S4"], against: "S4",
      src: { S1: S("alert", ["2027-02-09 06:05 UTC ALERT log-node-3 disk /var 97% used"]),
        S2: S("syslog", ["06:11 write failed: ENOSPC (No space left on device) /var/log/app"]),
        S3: S("cron log", ["logrotate exited 1 every night since 2027-02-02: error: bad owner on /etc/logrotate.d/app"]),
        S4: S("ingest metrics", ["log volume 41 GB/day, flat for 30 days"]) },
      gold: [C("`/var` on `log-node-3` reached 97% at 06:05.", ["S1"]), C("Writes failed with `ENOSPC` from 06:11.", ["S2"]), C("`logrotate` has failed every night since 2027-02-02.", ["S3"]), C("Log volume stayed flat at 41 GB/day, so this is not a traffic surge.", ["S4"])] },
    { id: "INC-9105", title: "TLS handshake failures", cause: "expired certificate", relevant: ["S1", "S2", "S3"], against: null,
      src: { S1: S("alert", ["2027-02-12 00:04 UTC ALERT api-gw TLS handshake failures 92% of new connections"]),
        S2: S("certificate inventory", ["api.shop.example not after 2027-02-12 00:00 UTC", "renewal job 2027-01-13: failed (DNS challenge timeout)"]),
        S3: S("load balancer log", ["00:01 TLS alert 45 certificate expired, client 192.0.2.10"]),
        S4: S("network metrics", ["api-gw packet loss 0.0% 23:30 to 00:30"]) },
      gold: [C("TLS handshakes failed for 92% of new connections from 00:04.", ["S1"]), C("The certificate for `api.shop.example` expired at 00:00 UTC on 2027-02-12.", ["S2"]), C("Its renewal failed on 2027-01-13 with a DNS challenge timeout.", ["S2"])] },
    { id: "INC-9106", title: "Large outbound transfer at night", cause: "scheduled backup", relevant: ["S1", "S2", "S3"], against: "S3",
      src: { S1: S("alert", ["2027-02-14 02:25 UTC ALERT db-host-2 outbound 18.2 GB in 15 min to 198.51.100.7"]),
        S2: S("flow log", ["02:10 to 02:25 db-host-2 to 198.51.100.7:443, 18.2 GB, one TLS session"]),
        S3: S("backup job log", ["02:10 nightly-db-backup started, target offsite-backup.example (198.51.100.7)", "02:26 nightly-db-backup finished, 18.2 GB, status ok"]),
        S4: S("threat intel lookup", ["198.51.100.7: no matches"]) },
      gold: [C("`db-host-2` sent 18.2 GB to `198.51.100.7` between 02:10 and 02:25.", ["S2"]), C("The nightly backup to `offsite-backup.example` started at 02:10 and finished at 02:26 with status ok.", ["S3"])] },
  ];
  const GOLD = Object.fromEntries(INC.map((i) => [i.id, { conclusion: i.cause, claims: i.gold.map((c) => ({ ...c })), sources: i.relevant.slice() }]));

  // ---- the checker ----
  const norm = (s) => String(s).toLowerCase().replace(/(\d),(?=\d{3})/g, "$1");
  function anchors(text) {
    const out = []; let t = String(text).replace(/`([^`]+)`/g, (m, x) => { out.push(x); return " "; });
    const take = (re) => { t = t.replace(re, (m) => { out.push(m); return " "; }); };
    take(/\b\d{4}-\d{2}-\d{2}\b/g); take(/\b\d{1,3}(?:\.\d{1,3}){3}(?:\/\d+)?\b/g); take(/\bv\d+(?:\.\d+)+\b/g); take(/\b\d{2}:\d{2}(?::\d{2})?\b/g); take(/\b\d[\d,]*(?:\.\d+)?/g);
    return out.map(norm);
  }
  function check(inc, o) {
    o = o || {}; const res = { id: inc.id, claims: [], issues: [] };
    res.conclusionOk = norm(o.conclusion || "").trim() === inc.cause;
    if (!res.conclusionOk) res.issues.push(`wrong conclusion: "${o.conclusion || "(none)"}", expected "${inc.cause}"`);
    for (const c of o.claims || []) {
      const cites = c.cites || [], unknown = cites.filter((s) => !inc.src[s]);
      const text = cites.filter((s) => inc.src[s]).map((s) => norm(inc.src[s].lines.join(" "))).join(" ");
      const miss = anchors(c.text).filter((a) => !text.includes(a));
      let status = "supported", why = "";
      if (!cites.length) { status = "uncited"; why = "no source cited"; }
      else if (unknown.length) { status = "unsupported"; why = `cites ${unknown.join(", ")}, which is not in the bundle`; }
      else if (!anchors(c.text).length) { status = "not checkable"; why = "no number, time, version, IP or identifier to check"; }
      else if (miss.length) { status = "unsupported"; why = `${miss.join(", ")} not found in ${cites.join(", ")}`; }
      res.claims.push({ ...c, status, why });
    }
    const listed = new Set(o.sources || []);
    res.missed = inc.relevant.filter((s) => !listed.has(s));
    res.missedAgainst = inc.against && res.missed.includes(inc.against);
    res.unsupported = res.claims.filter((c) => c.status === "unsupported").length; res.uncited = res.claims.filter((c) => c.status === "uncited").length;
    res.claims.filter((c) => c.status === "unsupported" || c.status === "uncited").forEach((c) => res.issues.push(`${c.status} claim: ${c.why}`));
    res.missed.forEach((s) => res.issues.push(`missed source ${s} (${inc.src[s].kind})${s === inc.against ? ", the one that rules out the obvious story" : ""}`));
    res.pass = !res.issues.length;
    return res;
  }
  const checkAll = (out) => INC.map((i) => check(i, out[i.id]));

  // ---- synthetic runs: gold summaries with realistic mistakes ----
  const clone = (x) => JSON.parse(JSON.stringify(x));
  function run(edits) { const o = clone(GOLD); edits(o); return o; }
  const drop = (o, id, src, claimIdx) => { o[id].sources = o[id].sources.filter((s) => s !== src); if (claimIdx !== undefined) o[id].claims.splice(claimIdx, 1); };
  const RUNS = {
    "r41 · model A": run((o) => {
      o["INC-9102"].conclusion = "bad deploy"; drop(o, "INC-9102", "S3", 3); o["INC-9102"].claims.push(C("A deploy to `search-api` at 09:05 introduced the slowdown.", ["S2"]));
      o["INC-9106"].conclusion = "data exfiltration"; drop(o, "INC-9106", "S3", 1);
      o["INC-9103"].claims[2].cites = ["S3"];
    }),
    "r41 · model B": run((o) => {
      drop(o, "INC-9104", "S4", 3); o["INC-9104"].claims.push(C("Log volume doubled overnight.", []));
      o["INC-9101"].claims[2].cites = ["S5"];
    }),
    "r42 · model A": run((o) => { o["INC-9105"].claims[2].cites = ["S3"]; }),
    "r42 · model B": run((o) => {
      o["INC-9101"].claims[2].cites = ["S5"];
      drop(o, "INC-9103", "S4", 2); o["INC-9103"].claims.push(C("The WAF blocked the attack before any account was accessed.", ["S3"]));
    }),
  };
  const summary = (rs) => ({ pass: rs.filter((r) => r.pass).length, concl: rs.filter((r) => r.conclusionOk).length, claims: rs.reduce((a, r) => a + r.claims.length, 0), unsup: rs.reduce((a, r) => a + r.unsupported, 0), uncited: rs.reduce((a, r) => a + r.uncited, 0), missed: rs.reduce((a, r) => a + r.missed.length, 0), against: rs.filter((r) => r.missedAgainst).length });

  // ---- UI ----
  let current = "r42 · model B";
  const $ = (id) => document.getElementById(id);
  const pill = (ok, t) => `<span class="pill ${ok ? "good" : "bad"}">${t}</span>`;
  function matrix() {
    const rels = ["r41", "r42"], models = ["model A", "model B"];
    $("cp-matrix").innerHTML = `<div class="tablewrap"><table><tr><th>Release</th>${models.map((m) => `<th>${m}</th>`).join("")}</tr>${rels.map((r) => `<tr><td><b>${r}</b></td>${models.map((m) => { const k = `${r} · ${m}`, s = summary(checkAll(RUNS[k])); return `<td class="small"><b>${s.pass}/${INC.length}</b> incidents clean · ${s.concl}/${INC.length} conclusions right<br>${s.unsup} unsupported · ${s.uncited} uncited · ${s.missed} missed source${s.missed === 1 ? "" : "s"}${s.against ? ` <span class="pill bad">${s.against} ignored a disagreeing source</span>` : ""}</td>`; }).join("")}</tr>`).join("")}</table></div>`;
  }
  function tabs() {
    $("cp-tabs").innerHTML = Object.keys(RUNS).map((k) => `<button class="${k === current ? "on" : ""}" data-k="${esc(k)}">${esc(k)}</button>`).join("") + `<button class="${current === "own" ? "on" : ""}" data-k="own">Paste my own</button>`;
    $("cp-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.k; $("cp-json").value = JSON.stringify(current === "own" ? Object.fromEntries(INC.map((i) => [i.id, { conclusion: "", claims: [{ text: "", cites: [] }], sources: [] }])) : RUNS[current], null, 1); tabs(); score(); }));
  }
  function score() {
    let out; try { out = JSON.parse($("cp-json").value); $("cp-msg").textContent = ""; } catch (e) { $("cp-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const rs = checkAll(out), s = summary(rs);
    const colour = { supported: "good", "not checkable": "warn", unsupported: "bad", uncited: "bad" };
    $("cp-out").innerHTML = `<div class="grid3"><div class="card"><div class="label">Incidents with no issue</div><div class="stat">${s.pass}/${INC.length}</div><div class="note">${s.concl}/${INC.length} conclusions right</div></div>
      <div class="card"><div class="label">Claims not backed by their cite</div><div class="stat" style="color:${s.unsup + s.uncited ? "var(--bad)" : "var(--good)"}">${s.unsup + s.uncited} <small>of ${s.claims}</small></div><div class="note">${s.unsup} unsupported · ${s.uncited} with no cite</div></div>
      <div class="card"><div class="label">Needed sources left out</div><div class="stat" style="color:${s.missed ? "var(--bad)" : "var(--good)"}">${s.missed}</div><div class="note">${s.against} of them the source that disagrees with the obvious story</div></div></div>
      ${rs.map((r, i) => { const inc = INC[i], o = out[inc.id] || {}; return `<div class="case ${r.pass ? "pass" : "fail"}"><div class="meta">${inc.id} · ${esc(inc.title)} ${pill(r.conclusionOk, "conclusion: " + esc(o.conclusion || "none"))} ${r.missed.length ? pill(false, "missed " + r.missed.join(", ")) : ""}</div>
        ${(o.claims || []).map((c, j) => `<div class="small" style="margin:4px 0"><span class="pill ${colour[r.claims[j].status]}">${r.claims[j].status}</span> ${esc(c.text)} <span class="mono note">[${(c.cites || []).join(", ") || "no cite"}]</span>${r.claims[j].why && r.claims[j].status !== "supported" ? ` <span class="note">${esc(r.claims[j].why)}</span>` : ""}</div>`).join("")}
        <details style="margin-top:6px"><summary class="small">The bundle (${Object.keys(inc.src).length} sources)</summary>${Object.entries(inc.src).map(([k, v]) => `<div class="small" style="margin:6px 0"><b class="mono">${k}</b> ${esc(v.kind)}${inc.relevant.includes(k) ? ' <span class="pill info">needed</span>' : ""}${k === inc.against ? ' <span class="pill warn">rules out the obvious story</span>' : ""}<div class="mono" style="white-space:pre-wrap;font-size:12.5px;color:#33363f">${v.lines.map(esc).join("\n")}</div></div>`).join("")}</details></div>`; }).join("")}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    matrix(); tabs(); $("cp-json").value = JSON.stringify(RUNS[current], null, 1); $("cp-go").onclick = score; score();
    $("cp-causes").textContent = CAUSES.join(", ");
  });
})();
