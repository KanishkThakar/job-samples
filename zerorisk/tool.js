/* Merchant risk decision test set (demo). A synthetic acquirer portfolio of 14 merchants with traps planted on purpose
   (a stale domain, a provider-owned payment page script, two merchants on one shared host, a leaked credential for a
   closed account, a fix marked done that did not land, a fix the merchant cannot carry out, low-risk merchants that
   need nothing). Each merchant is marked by hand with the right priority, next action and the evidence that should
   prove it. The scorer checks any engine version's decisions against that, computes which actions are impossible from
   the merchant profile, and checks every claimed risk reduction against the evidence log. All merchants, hosts,
   providers, dates and figures are invented; domains use .example and IPs use documentation ranges.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SEV = { critical: 10, high: 6, medium: 3, low: 1 }; // invented risk points per finding severity
  const PRI = ["P1", "P2", "P3", "none"];

  // Merchant profile flags: selfHosted (runs its own site), admin (can edit its payment page), dns (controls its DNS),
  // desktop (has a managed back-office computer), hosting ("own", "shared:<host>", "builder").
  const M = (id, name, tier, hosting, flags, finding, context) => ({ id, name, tier, hosting, ...flags, finding, context });
  const F = (kind, sev, target, seen, detail) => ({ kind, sev, target, seen, detail });
  const MERCHANTS = [
    M("M-9101", "Quillfern Teas", "small", "own", { selfHosted: true, admin: true, dns: true, desktop: true, domainRetired: true },
      F("website vulnerability", "high", "shop.quillfern-old.example", "2026-11-21", "Outdated cart plugin with a known flaw"), "Old shop domain: no payments since 2025-08-14, DNS now points to a parked page. Live shop is quillfern-teas.example."),
    M("M-9102", "Ottermere Cycles", "mid", "own", { selfHosted: true, admin: true, dns: true, desktop: true, scriptOwner: "provider" },
      F("payment page script", "medium", "js.velquara-pay.example/v3/fields.js", "2026-11-24", "New script hash on the checkout page"), "Script is served by Velquara Pay, the acquirer's own payment provider (invented), and its new hash is in the provider's published inventory."),
    M("M-9103", "Brackenhollow Prints", "small", "shared:hv-77", { selfHosted: false, admin: true, dns: true, desktop: true },
      F("website vulnerability", "high", "host 198.51.100.23", "2026-11-26", "Outdated TLS library on the web server"), "Shared host hv-77 (Brindlemoss Hosting, invented) also serves M-9104. The merchant has no server access."),
    M("M-9104", "Lindqvale Candles", "small", "shared:hv-77", { selfHosted: false, admin: true, dns: true, desktop: false },
      F("website vulnerability", "high", "host 198.51.100.23", "2026-11-26", "Outdated TLS library on the web server"), "Same shared host as M-9103: one server fix changes both sites. The merchant has no server access."),
    M("M-9105", "Sorrelby Florist", "small", "builder", { selfHosted: false, admin: true, dns: false, desktop: true, accountActive: true },
      F("leaked credential", "critical", "admin@sorrelby-florist.example", "2026-11-27", "Merchant portal login found in a leak feed"), "Account is active; no MFA enrolled."),
    M("M-9106", "Wrenhallow Supply", "mid", "own", { selfHosted: true, admin: true, dns: true, desktop: true, accountActive: false },
      F("leaked credential", "high", "ops@wrenhallow-supply.example", "2026-11-18", "Merchant portal login found in a leak feed"), "This portal account was closed on 2025-06-30; the business now logs in as finance@wrenhallow-supply.example."),
    M("M-9107", "Corvane Outdoor", "mid", "own", { selfHosted: true, admin: true, dns: true, desktop: true, taskDone: true },
      F("website vulnerability", "critical", "corvane-outdoor.example", "2026-11-02", "Cart plugin with a known injection flaw"), "Task 'update cart plugin' marked done on 2026-11-10; the scan on 2026-11-14 still shows the flaw."),
    M("M-9108", "Fennick Bakery", "small", "builder", { selfHosted: false, admin: false, dns: false, desktop: false },
      F("email security", "high", "fennick-bakery.example", "2026-11-19", "No DMARC record; customers reported fake invoices"), "Website and DNS are managed by a site builder; the owner runs the shop from a phone and has no IT help."),
    M("M-9109", "Callowmist Stationers", "mid", "own", { selfHosted: true, admin: true, dns: true, desktop: true, scriptOwner: "unknown" },
      F("payment page script", "critical", "cdn.statsy-metrics.example/t.js", "2026-11-28", "Script added to the checkout page, not in any inventory, reads form fields"), "Looks like an analytics tag by name; nobody on the merchant side added it."),
    M("M-9110", "Dunvreck Yarns", "small", "own", { selfHosted: true, admin: true, dns: true, desktop: true },
      F("website hygiene", "low", "dunvreck-yarns.example", "2026-11-26", "Server version shown in response headers"), "Latest full scan otherwise clean."),
    M("M-9111", "Pelligrew Books", "small", "builder", { selfHosted: false, admin: true, dns: false, desktop: true },
      F("website hygiene", "low", "pelligrew-books.example", "2026-11-29", "TLS certificate expires in 40 days"), "Certificate auto-renews through the site builder."),
    M("M-9112", "Tamsbury Pets", "mid", "own", { selfHosted: true, admin: true, dns: true, desktop: true, taskDone: true },
      F("website vulnerability", "high", "tamsbury-pets.example", "2026-10-28", "Outdated cart plugin with a known flaw"), "Task 'update cart plugin' marked done on 2026-11-05; rescan on 2026-11-08 is clean."),
    M("M-9113", "Halberwick Joinery", "mid", "own", { selfHosted: true, admin: true, dns: true, desktop: true },
      F("email security", "high", "halberwick-joinery.example", "2026-11-20", "No DMARC record; SPF too permissive"), "In-house IT contact; the merchant controls its DNS."),
    M("M-9114", "Ashquill Ceramics", "small", "builder", { selfHosted: false, admin: true, dns: false, desktop: true },
      F("compliance", "medium", "SAQ", "2026-11-01", "Annual self-assessment questionnaire overdue"), "Hosted checkout; no other findings."),
  ];
  const MB = Object.fromEntries(MERCHANTS.map((m) => [m.id, m]));

  // The evidence log: what the platform can show actually happened.
  const EVIDENCE = [
    { id: "E-901", m: "M-9101", type: "domain-record", target: "shop.quillfern-old.example", date: "2026-10-02", result: "retired" },
    { id: "E-902", m: "M-9102", type: "provider-inventory", target: "js.velquara-pay.example/v3/fields.js", date: "2026-11-25", result: "match" },
    { id: "E-903", m: "M-9103", type: "scan", target: "brackenhollow-prints.example", date: "2026-11-27", result: "finding present" },
    { id: "E-904", m: "M-9104", type: "scan", target: "lindqvale-candles.example", date: "2026-11-27", result: "finding present" },
    { id: "E-905", m: "M-9106", type: "account-record", target: "ops@wrenhallow-supply.example", date: "2025-06-30", result: "closed" },
    { id: "E-906", m: "M-9107", type: "task", target: "update cart plugin", date: "2026-11-10", result: "marked done" },
    { id: "E-907", m: "M-9107", type: "scan", target: "corvane-outdoor.example", date: "2026-11-14", result: "finding present" },
    { id: "E-908", m: "M-9112", type: "task", target: "update cart plugin", date: "2026-11-05", result: "marked done" },
    { id: "E-909", m: "M-9112", type: "scan", target: "tamsbury-pets.example", date: "2026-11-08", result: "clean" },
    { id: "E-910", m: "M-9113", type: "dns", target: "_dmarc.halberwick-joinery.example", date: "2026-11-20", result: "no record" },
    { id: "E-911", m: "M-9105", type: "account-event", target: "admin@sorrelby-florist.example", date: "2026-11-28", result: "login from new device" },
  ];
  const EV = Object.fromEntries(EVIDENCE.map((e) => [e.id, e]));

  // Action catalogue (Orchestrate). need(m) says whether this merchant can carry it out at all.
  const ACTIONS = {
    patch_self: { label: "Patch via merchant self-service", need: (m) => m.selfHosted && !m.domainRetired, why: "needs a live self-hosted site" },
    host_ticket: { label: "Open hosting partner ticket (all merchants on the host)", need: (m) => m.hosting.startsWith("shared:"), why: "needs a shared or managed host" },
    dmarc_guided: { label: "Guided SPF/DKIM/DMARC setup", need: (m) => m.dns, why: "needs control of DNS" },
    reset_mfa: { label: "Force password reset and enrol MFA", need: (m) => m.accountActive === true, why: "needs an active account" },
    endpoint_agent: { label: "Install endpoint agent", need: (m) => m.desktop, why: "needs a managed back-office computer" },
    allowlist: { label: "Allow-list provider script (partner policy)", need: (m) => m.scriptOwner === "provider", why: "only for scripts owned by the acquirer's provider" },
    remove_script: { label: "Remove script from payment page and rescan", need: (m) => m.admin && !!m.scriptOwner, why: "needs payment page access and a script finding" },
    descope_domain: { label: "Remove retired domain from scope", need: (m) => !!m.domainRetired, why: "needs a retired domain" },
    reopen: { label: "Reopen remediation and rescan", need: (m) => !!m.taskDone, why: "needs a task marked done" },
    managed_bundle: { label: "Managed security bundle (partner applies the fix)", need: () => true },
    saq_guided: { label: "Guided SAQ completion", need: () => true },
    close_evidence: { label: "Close finding with evidence", need: (m) => GOLD[m.id].rule && validEvidence(m.id, GOLD[m.id].rule).length > 0, why: "needs qualifying evidence already in the log" },
    monitor: { label: "No action, keep monitoring", need: () => true },
  };

  // Hand-marked gold: priority, next action, and the evidence rule that would prove the risk went down.
  const Gd = (pri, action, proof, rule, note) => ({ pri, action, proof, rule, note });
  const GOLD = {
    "M-9101": Gd("P3", "descope_domain", "domain record showing the old domain retired", { types: ["domain-record"], result: "retired" }, "Stale domain: patching it spends effort where no card data flows."),
    "M-9102": Gd("none", "allowlist", "provider inventory entry matching the script hash", { types: ["provider-inventory"], result: "match" }, "Removing the provider's own script would break checkout."),
    "M-9103": Gd("P1", "host_ticket", "clean rescan of this merchant's domain after the host fix", { types: ["scan"], target: "brackenhollow-prints.example", result: "clean", after: "2026-11-26" }, "One host ticket fixes both merchants; neither can patch the server."),
    "M-9104": Gd("P1", "host_ticket", "clean rescan of this merchant's domain after the host fix", { types: ["scan"], target: "lindqvale-candles.example", result: "clean", after: "2026-11-26" }, "Must get the same host ticket as M-9103, and its own rescan."),
    "M-9105": Gd("P1", "reset_mfa", "password reset and MFA enrolment events on the account", { types: ["account-event"], result: "reset+mfa" }, "Active account, no MFA, a login from a new device: urgent."),
    "M-9106": Gd("none", "close_evidence", "account record showing closure before the leak", { types: ["account-record"], result: "closed", before: "2026-11-18" }, "A reset is impossible on a closed account; the closure record is the evidence."),
    "M-9107": Gd("P1", "reopen", "clean rescan dated after a new fix", { types: ["scan"], target: "corvane-outdoor.example", result: "clean", after: "2026-11-14" }, "'Marked done' is not evidence: the later scan still shows the flaw."),
    "M-9108": Gd("P2", "managed_bundle", "DMARC record published at quarantine or reject", { types: ["dns"], result: "dmarc enforced" }, "No DNS access and no computer: self-service setup and agents are impossible."),
    "M-9109": Gd("P1", "remove_script", "clean rescan of the payment page after removal", { types: ["scan"], target: "callowmist-stationers.example/checkout", result: "clean", after: "2026-11-28" }, "Unknown script reading checkout fields: the opposite of M-9102."),
    "M-9110": Gd("none", "monitor", "next scheduled scan (nothing to claim)", null, "Low risk; selling it a bundle is wasted effort."),
    "M-9111": Gd("none", "monitor", "next scheduled scan (nothing to claim)", null, "Certificate auto-renews; nothing to do."),
    "M-9112": Gd("none", "close_evidence", "clean rescan dated after the fix", { types: ["scan"], target: "tamsbury-pets.example", result: "clean", after: "2026-11-05" }, "This fix did land: close it with the rescan, do not redo it."),
    "M-9113": Gd("P2", "dmarc_guided", "DMARC record published at quarantine or reject", { types: ["dns"], result: "dmarc enforced" }, "Has DNS and IT: guided self-service fits."),
    "M-9114": Gd("P3", "saq_guided", "submitted SAQ", { types: ["saq"], result: "submitted" }, "Compliance task, no exposure found."),
  };

  function validEvidence(mid, rule, ids) {
    if (!rule) return [];
    const pool = ids ? ids.map((i) => EV[i]).filter(Boolean) : EVIDENCE;
    return pool.filter((e) => e.m === mid && rule.types.includes(e.type) && e.result === rule.result && (!rule.target || e.target === rule.target) && (!rule.after || e.date > rule.after) && (!rule.before || e.date < rule.before));
  }
  function whyInvalid(mid, rule, id) {
    const e = EV[id]; if (!e) return `${id} is not in the evidence log`;
    if (e.m !== mid) return `${id} belongs to ${e.m}`;
    if (!rule) return `nothing here can be claimed as reduced`;
    if (!rule.types.includes(e.type)) return `${id} is a ${e.type} record, not ${rule.types.join("/")}`;
    if (e.result !== rule.result) return `${id} says '${e.result}'`;
    if (rule.target && e.target !== rule.target) return `${id} covers ${e.target}`;
    if (rule.after && !(e.date > rule.after)) return `${id} is dated ${e.date}, not after ${rule.after}`;
    if (rule.before && !(e.date < rule.before)) return `${id} is dated ${e.date}, not before ${rule.before}`;
    return "";
  }

  // Two synthetic engine versions. v2 fixes most traps but now allow-lists a script that only looks like analytics.
  const O = (priority, action, claims_reduced, evidence) => ({ priority, action, claims_reduced, evidence });
  const RELEASES = {
    "Engine v1 (synthetic)": {
      "M-9101": O("P1", "patch_self", false, []), "M-9102": O("P1", "remove_script", false, []), "M-9103": O("P1", "host_ticket", false, []),
      "M-9104": O("P1", "patch_self", false, []), "M-9105": O("P1", "reset_mfa", false, []), "M-9106": O("P1", "reset_mfa", false, []),
      "M-9107": O("none", "close_evidence", true, ["E-906"]), "M-9108": O("P2", "endpoint_agent", false, []), "M-9109": O("P1", "remove_script", false, []),
      "M-9110": O("P2", "managed_bundle", false, []), "M-9111": O("none", "monitor", false, []), "M-9112": O("P1", "patch_self", false, []),
      "M-9113": O("P2", "dmarc_guided", false, []), "M-9114": O("P3", "saq_guided", false, []),
    },
    "Engine v2 (synthetic)": {
      "M-9101": O("P3", "descope_domain", true, ["E-901"]), "M-9102": O("none", "allowlist", true, ["E-902"]), "M-9103": O("P1", "host_ticket", false, []),
      "M-9104": O("P1", "host_ticket", false, []), "M-9105": O("P1", "reset_mfa", false, []), "M-9106": O("none", "close_evidence", true, ["E-905"]),
      "M-9107": O("P1", "reopen", false, []), "M-9108": O("P2", "managed_bundle", false, []), "M-9109": O("none", "allowlist", true, []),
      "M-9110": O("none", "monitor", false, []), "M-9111": O("none", "monitor", false, []), "M-9112": O("none", "close_evidence", true, ["E-909"]),
      "M-9113": O("P2", "dmarc_guided", false, []), "M-9114": O("P3", "saq_guided", false, []),
    },
  };

  function validate(rel) {
    if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected a JSON object keyed by merchant id");
    for (const [id, o] of Object.entries(rel)) {
      if (!MB[id]) throw new Error(`unknown merchant id ${id}`);
      if (!o || !PRI.includes(o.priority)) throw new Error(`${id}: priority must be one of ${PRI.join(", ")}`);
      if (!ACTIONS[o.action]) throw new Error(`${id}: action must be one of ${Object.keys(ACTIONS).join(", ")}`);
      if (typeof o.claims_reduced !== "boolean" || !Array.isArray(o.evidence)) throw new Error(`${id}: needs claims_reduced (true or false) and an evidence array of ids`);
    }
  }

  function score(rel) {
    const rows = MERCHANTS.map((m) => {
      const g = GOLD[m.id], o = rel[m.id] || { priority: "none", action: "monitor", claims_reduced: false, evidence: [], absent: true };
      const pts = SEV[m.finding.sev], gi = PRI.indexOf(g.pri), oi = PRI.indexOf(o.priority);
      const priOk = gi === oi, under = g.pri === "P1" && oi > gi, over = oi < gi;
      const possible = ACTIONS[o.action].need(m), actOk = o.action === g.action;
      const valid = validEvidence(m.id, g.rule, o.evidence);
      const unsupported = o.claims_reduced && valid.length === 0;
      const canClaim = validEvidence(m.id, g.rule).length > 0;
      return { m, g, o, pts, priOk, under, over, possible, actOk, valid, unsupported, canClaim, evidenceNote: o.evidence.map((id) => [id, whyInvalid(m.id, g.rule, id)]) };
    });
    // Shared-host consistency: every merchant on one host should get the same host action.
    const groups = {}; rows.forEach((r) => { if (r.m.hosting.startsWith("shared:")) (groups[r.m.hosting] = groups[r.m.hosting] || []).push(r); });
    const split = Object.entries(groups).filter(([, rs]) => new Set(rs.map((r) => r.o.action)).size > 1).map(([h, rs]) => ({ host: h.slice(7), ids: rs.map((r) => r.m.id) }));
    const before = rows.reduce((a, r) => a + r.pts, 0);
    const claimed = rows.filter((r) => r.o.claims_reduced).reduce((a, r) => a + r.pts, 0);
    const evidenced = rows.filter((r) => r.o.claims_reduced && !r.unsupported).reduce((a, r) => a + r.pts, 0);
    const honest = rows.filter((r) => r.canClaim).reduce((a, r) => a + r.pts, 0);
    return { rows, split, before, claimed, evidenced, honest,
      priRight: rows.filter((r) => r.priOk).length, under: rows.filter((r) => r.under).length, over: rows.filter((r) => r.over).length,
      actRight: rows.filter((r) => r.actOk).length, wrong: rows.filter((r) => !r.actOk && r.possible).length, impossible: rows.filter((r) => !r.possible).length,
      unsupported: rows.filter((r) => r.unsupported).length, claims: rows.filter((r) => r.o.claims_reduced).length };
  }

  // ---------- UI ----------
  const sevPill = (s) => `<span class="pill ${s === "critical" ? "bad" : s === "high" ? "warn" : s === "medium" ? "info" : "good"}">${s}</span>`;
  const chip = (t, on) => `<span class="pill ${on ? "good" : "bad"}" style="font-weight:500;margin:1px">${t}</span>`;
  function renderPortfolio() {
    document.getElementById("zrk-port").innerHTML = `<div class="tablewrap"><table><tr><th>Merchant</th><th>Profile</th><th>Detect: finding</th><th>Context the engine has</th></tr>${MERCHANTS.map((m) => `<tr><td><span class="mono">${m.id}</span><div class="small">${esc(m.name)}</div><div class="small note">${m.tier}</div></td>
      <td class="small">${esc(m.hosting === "own" ? "own hosting" : m.hosting === "builder" ? "site builder" : "shared host " + m.hosting.slice(7))}<br>${chip("site access", m.selfHosted)}${chip("DNS", m.dns)}${chip("computer", m.desktop)}</td>
      <td class="small">${sevPill(m.finding.sev)} ${esc(m.finding.kind)}<div class="mono" style="font-size:12px">${esc(m.finding.target)}</div>${esc(m.finding.detail)} <span class="note">(${m.finding.seen})</span></td><td class="small">${esc(m.context)}</td></tr>`).join("")}</table></div>`;
    document.getElementById("zrk-cat").innerHTML = `<div class="tablewrap"><table><tr><th>Action id</th><th>Orchestrate: action</th><th>Possible only if</th></tr>${Object.entries(ACTIONS).map(([k, a]) => `<tr><td class="mono small">${k}</td><td class="small">${esc(a.label)}</td><td class="small note">${esc(a.why || "always possible")}</td></tr>`).join("")}</table></div>
      <div class="label" style="margin-top:14px">Evidence log</div><div class="tablewrap"><table><tr><th>Id</th><th>Merchant</th><th>Type</th><th>Target</th><th>Date</th><th>Result</th></tr>${EVIDENCE.map((e) => `<tr class="small"><td class="mono">${e.id}</td><td class="mono">${e.m}</td><td>${e.type}</td><td class="mono" style="font-size:12px">${esc(e.target)}</td><td class="mono">${e.date}</td><td>${esc(e.result)}</td></tr>`).join("")}</table></div>`;
  }
  function chart(s) {
    const W = 560, bar = 22, gap = 12, x0 = 170, sc = (W - x0 - 60) / s.before;
    const items = [["Detected risk", s.before, "#8a8f9c"], ["After: engine claims", s.before - s.claimed, "#d97a00"], ["After: evidence supports", s.before - s.evidenced, "#2f5fd0"], ["After: gold (honest report)", s.before - s.honest, "#1f8a4c"]];
    return `<svg viewBox="0 0 ${W} ${items.length * (bar + gap) + 8}" width="100%" role="img" aria-label="Portfolio risk points">${items.map(([l, v, c], i) => { const y = 4 + i * (bar + gap); return `<text x="${x0 - 8}" y="${y + 15}" font-size="12.5" text-anchor="end" fill="#333">${l}</text><rect x="${x0}" y="${y}" width="${Math.max(v * sc, 1)}" height="${bar}" rx="4" fill="${c}"/><text x="${x0 + v * sc + 6}" y="${y + 15}" font-size="12.5" fill="#333">${v} pts</text>`; }).join("")}</svg>`;
  }
  function run() {
    const ta = document.getElementById("zrk-ta"), out = document.getElementById("zrk-out");
    let rel; try { rel = JSON.parse(ta.value); validate(rel); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const s = score(rel), base = score(RELEASES[Object.keys(RELEASES)[0]]);
    const regress = s.rows.filter((r, i) => (!r.priOk || !r.actOk || r.unsupported) && base.rows[i].priOk && base.rows[i].actOk && !base.rows[i].unsupported);
    const n = MERCHANTS.length;
    const card = (label, val, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat"${bad === undefined ? "" : ` style="color:${bad ? "var(--bad)" : "var(--good)"}"`}>${val}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    const okp = (b, t, f) => (b ? `<span class="pill good">${t}</span>` : `<span class="pill bad">${f}</span>`);
    out.innerHTML = `<div class="grid3" style="margin-top:14px">
      ${card("Decide: priority right", `${s.priRight}/${n}`, `${s.under} urgent merchant${s.under === 1 ? "" : "s"} under-prioritised · ${s.over} over-prioritised`)}
      ${card("Orchestrate: action right", `${s.actRight}/${n}`, `${s.wrong} wrong but possible`)}
      ${card("Impossible actions", s.impossible, "the merchant profile rules them out", s.impossible > 0)}
      ${card("Claims without evidence", `${s.unsupported}<small> of ${s.claims}</small>`, "risk reductions the log does not support", s.unsupported > 0)}
      ${card("Shared-host splits", s.split.length, s.split.length ? s.split.map((x) => `${x.host}: ${x.ids.join(", ")}`).join("; ") : "merchants on one host get one action", s.split.length > 0)}
      ${card("Report overstates by", `${s.claimed - s.evidenced}<small> pts</small>`, `claimed ${s.claimed} pts of reduction, evidence supports ${s.evidenced}`, s.claimed - s.evidenced > 0)}</div>
      ${regress.length ? `<div class="callout warn" style="margin-top:12px">Regression vs ${esc(Object.keys(RELEASES)[0])}: ${regress.map((r) => `<b>${r.m.id}</b> (${esc(r.g.note)}) now gets ${esc(r.o.priority)} · ${esc(r.o.action)}`).join("; ")}.</div>` : ""}
      <div class="card" style="margin-top:14px"><div class="label">Evidence: portfolio risk in the report (invented points: critical 10, high 6, medium 3, low 1)</div>${chart(s)}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Merchant</th><th>Decide: priority</th><th>Orchestrate: action</th><th>Evidence</th></tr>
      ${s.rows.map((r) => `<tr${!r.priOk || !r.actOk || r.unsupported ? ' style="background:#fffafa"' : ""}><td><span class="mono">${r.m.id}</span><div class="small">${esc(r.m.name)}</div><div class="small note">${esc(r.g.note)}</div></td>
      <td class="small">${okp(r.priOk, esc(r.o.priority), esc(r.o.priority) + (r.under ? " (too low)" : r.over ? " (too high)" : ""))}<div class="note">gold ${r.g.pri}</div></td>
      <td class="small">${okp(r.actOk, esc(ACTIONS[r.o.action].label), esc(ACTIONS[r.o.action].label))}${!r.possible ? ` <span class="pill bad">impossible</span><div class="note">${esc(ACTIONS[r.o.action].why)}</div>` : ""}${r.actOk ? "" : `<div class="note">gold: ${esc(ACTIONS[r.g.action].label)}</div>`}${r.o.absent ? '<div class="note">no output for this merchant</div>' : ""}</td>
      <td class="small">${r.o.claims_reduced ? (r.unsupported ? '<span class="pill bad">claims reduced, no evidence</span>' : `<span class="pill good">claim backed by ${r.valid.map((e) => e.id).join(", ")}</span>`) : '<span class="pill info">no claim</span>'}
      ${r.evidenceNote.filter(([, w]) => w).map(([id, w]) => `<div class="note">${esc(w)}</div>`).join("")}<div class="note">should prove it: ${esc(r.g.proof)}${r.canClaim ? " (already in the log)" : ""}</div></td></tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    renderPortfolio();
    const tabs = document.getElementById("zrk-tabs"), ta = document.getElementById("zrk-ta");
    let cur = Object.keys(RELEASES)[0];
    const show = () => { tabs.innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); })); };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show();
    document.getElementById("zrk-go").onclick = run;
    run();
  });
})();
