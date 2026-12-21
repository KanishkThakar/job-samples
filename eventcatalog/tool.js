/* Architecture catalog sync and drift test set (demo). Eight sync cases for an invented online grocer: each case gives
   the catalog as it stood before the sync, the AsyncAPI operations found in each service repository, a schema registry
   snapshot and the domain owners declared in each repository's index.mdx. Hard cases are planted on purpose: a renamed
   channel, a registry version ahead of the documented event, a producer that stopped publishing, two teams claiming one
   domain, an agent asking over MCP after a version change, and clean changes that should simply sync. Every case is
   marked by hand with the catalog state and the drift findings a correct sync produces. Each release is a set of
   generator behaviours run by a small sync engine and scored for missed drift, false alarms, wrong versions, wrong
   producer, consumer and channel links, and broken ownership. Company, services, teams and data are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const uniq = (xs) => [...new Set(xs)].sort();

  // Cases. before: catalog state before the sync. specs: AsyncAPI operations per service repository, in sync order,
  // as [action, channel, message, version]. registry: versions per schema subject. claims: owners in each repo's
  // domains/<id>/index.mdx. ask: a message an agent asks about over MCP. expect: the hand-marked state and findings.
  const M = (version, channel, producers, consumers) => ({ version, channel, producers, consumers });
  const CASES = [
    { id: "C1", trap: "clean change", title: "A new service subscribes to an event",
      before: { messages: { StockReserved: M("1.0.0", "stock.reserved", ["stock-service"], ["checkout-service"]) }, domains: {} },
      specs: [{ service: "stock-service", ops: [["send", "stock.reserved", "StockReserved", "1.0.0"]] },
        { service: "checkout-service", ops: [["receive", "stock.reserved", "StockReserved", "1.0.0"]] },
        { service: "dispatch-service", ops: [["receive", "stock.reserved", "StockReserved", "1.0.0"]] }],
      registry: { StockReserved: ["1.0.0"] }, claims: [],
      expect: { messages: { StockReserved: M("1.0.0", "stock.reserved", ["stock-service"], ["checkout-service", "dispatch-service"]) }, domains: {}, findings: [] },
      why: "dispatch-service now subscribes. The catalog adds a consumer and raises nothing." },
    { id: "C2", trap: "clean change", title: "A minor version bump from 1.9.0 to 1.10.0",
      before: { messages: { CartCheckedOut: M("1.9.0", "cart.checked-out", ["checkout-service"], ["billing-service"]) }, domains: {} },
      specs: [{ service: "checkout-service", ops: [["send", "cart.checked-out", "CartCheckedOut", "1.10.0"]] },
        { service: "billing-service", ops: [["receive", "cart.checked-out", "CartCheckedOut", "1.10.0"]] }],
      registry: { CartCheckedOut: ["1.8.0", "1.9.0", "1.10.0"] }, claims: [],
      expect: { messages: { CartCheckedOut: M("1.10.0", "cart.checked-out", ["checkout-service"], ["billing-service"]) }, domains: {}, findings: [] },
      why: "Spec and registry agree on 1.10.0, which is newer than 1.9.0. Nothing to flag." },
    { id: "C3", trap: "renamed channel", title: "Producer renames its channel, one consumer still listens on the old one",
      before: { messages: { OrderPlaced: M("2.0.0", "orders.placed", ["checkout-service"], ["billing-service", "dispatch-service"]) }, domains: {} },
      specs: [{ service: "dispatch-service", ops: [["receive", "orders.placed", "OrderPlaced", "2.0.0"]] },
        { service: "checkout-service", ops: [["send", "orders.placed.v2", "OrderPlaced", "2.0.0"]] },
        { service: "billing-service", ops: [["receive", "orders.placed.v2", "OrderPlaced", "2.0.0"]] }],
      registry: { OrderPlaced: ["1.0.0", "2.0.0"] }, claims: [],
      expect: { messages: { OrderPlaced: M("2.0.0", "orders.placed.v2", ["checkout-service"], ["billing-service", "dispatch-service"]) }, domains: {},
        findings: ["orphan consumer: dispatch-service on orders.placed for OrderPlaced"] },
      why: "The event now travels on orders.placed.v2. dispatch-service still subscribes to orders.placed, where nobody publishes it." },
    { id: "C4", trap: "version skew", title: "Schema registry moves ahead of the documented event",
      before: { messages: { PaymentCaptured: M("1.4.0", "payments.captured", ["payment-service"], ["ledger-service"]) }, domains: {} },
      specs: [{ service: "payment-service", ops: [["send", "payments.captured", "PaymentCaptured", "1.4.0"]] },
        { service: "ledger-service", ops: [["receive", "payments.captured", "PaymentCaptured", "1.4.0"]] }],
      registry: { PaymentCaptured: ["1.3.0", "1.4.0", "2.0.0"] }, claims: [],
      expect: { messages: { PaymentCaptured: M("2.0.0", "payments.captured", ["payment-service"], ["ledger-service"]) }, domains: {},
        findings: ["version skew: PaymentCaptured spec 1.4.0, registry 2.0.0"] },
      why: "The registry already holds 2.0.0 while the spec documents 1.4.0. Show the registry version and flag the gap." },
    { id: "C5", trap: "dropped producer", title: "The only producer stops publishing an event",
      before: { messages: { RefundIssued: M("1.2.0", "refunds.issued", ["payment-service"], ["ledger-service", "notify-service"]),
        PaymentAuthorized: M("1.0.0", "payments.authorized", ["payment-service"], ["ledger-service"]) }, domains: {} },
      specs: [{ service: "payment-service", ops: [["send", "payments.authorized", "PaymentAuthorized", "1.0.0"]] },
        { service: "ledger-service", ops: [["receive", "payments.authorized", "PaymentAuthorized", "1.0.0"], ["receive", "refunds.issued", "RefundIssued", "1.2.0"]] },
        { service: "notify-service", ops: [["receive", "refunds.issued", "RefundIssued", "1.2.0"]] }],
      registry: { RefundIssued: ["1.1.0", "1.2.0"], PaymentAuthorized: ["1.0.0"] }, claims: [],
      expect: { messages: { RefundIssued: M("1.2.0", "refunds.issued", [], ["ledger-service", "notify-service"]),
        PaymentAuthorized: M("1.0.0", "payments.authorized", ["payment-service"], ["ledger-service"]) }, domains: {},
        findings: ["dropped producer: RefundIssued has consumers and no producer"] },
      why: "payment-service no longer sends RefundIssued and nobody else does. Two consumers still wait for it." },
    { id: "C6", trap: "dropped producer", title: "An event moves to a new producer",
      before: { messages: { InvoiceIssued: M("1.0.0", "invoices.issued", ["billing-service"], ["notify-service"]),
        StatementReady: M("1.0.0", "billing.statements", ["billing-service"], ["notify-service"]) }, domains: {} },
      specs: [{ service: "billing-service", ops: [["send", "billing.statements", "StatementReady", "1.0.0"]] },
        { service: "invoicing-service", ops: [["send", "invoices.issued", "InvoiceIssued", "1.0.0"]] },
        { service: "notify-service", ops: [["receive", "invoices.issued", "InvoiceIssued", "1.0.0"], ["receive", "billing.statements", "StatementReady", "1.0.0"]] }],
      registry: { InvoiceIssued: ["1.0.0"], StatementReady: ["1.0.0"] }, claims: [],
      expect: { messages: { InvoiceIssued: M("1.0.0", "invoices.issued", ["invoicing-service"], ["notify-service"]),
        StatementReady: M("1.0.0", "billing.statements", ["billing-service"], ["notify-service"]) }, domains: {}, findings: [] },
      why: "invoicing-service took over InvoiceIssued. billing-service must leave the producer list, and nothing is missing." },
    { id: "C7", trap: "conflicting owners", title: "Two repositories claim the billing domain",
      before: { messages: {}, domains: { billing: ["billing-team"], checkout: ["checkout-team"] } },
      specs: [], registry: {},
      claims: [{ repo: "billing-service", domain: "billing", owners: ["billing-team"] }, { repo: "checkout-service", domain: "checkout", owners: ["checkout-team"] },
        { repo: "cart-service", domain: "checkout", owners: ["checkout-team"] }, { repo: "ledger-service", domain: "billing", owners: ["ledger-team"] }],
      expect: { messages: {}, domains: { billing: ["billing-team"], checkout: ["checkout-team"] }, findings: ["owner conflict: billing claimed by billing-team, ledger-team"] },
      why: "ledger-service's index.mdx names ledger-team as owner of billing. Keep billing-team and ask a person. The two matching checkout claims are fine." },
    { id: "C8", trap: "stale version to agents", title: "An agent asks for the version to code against after a bump",
      before: { messages: { InventoryAdjusted: M("1.1.0", "stock.adjusted", ["stock-service"], ["reporting-service"]) }, domains: {} },
      specs: [{ service: "stock-service", ops: [["send", "stock.adjusted", "InventoryAdjusted", "1.2.0"]] },
        { service: "reporting-service", ops: [["receive", "stock.adjusted", "InventoryAdjusted", "1.2.0"]] }],
      registry: { InventoryAdjusted: ["1.0.0", "1.1.0", "1.2.0"] }, claims: [],
      ask: { message: "InventoryAdjusted", q: "Which version of InventoryAdjusted should I code against?" },
      expect: { messages: { InventoryAdjusted: M("1.2.0", "stock.adjusted", ["stock-service"], ["reporting-service"]) }, domains: {}, findings: [], mcp: "1.2.0" },
      why: "The sync itself is clean. The MCP answer must quote the version the catalog now shows." },
  ];
  const TRAPS = ["renamed channel", "version skew", "dropped producer", "conflicting owners", "stale version to agents", "clean change"];

  // Releases as generator behaviours. Custom starts from Release 4.3 so its regression can be fixed by hand.
  const RELEASES = {
    "Release 4.2": { channel: "first", version: "spec", skew: "off", order: "semver", producers: "merge", owners: "last", mcp: "cache" },
    "Release 4.3": { channel: "producer", version: "registry", skew: "on", order: "text", producers: "replace", owners: "keep", mcp: "rebuild" },
  };
  const OPTIONS = {
    channel: [["first", "first spec that mentions the message"], ["producer", "producer's channel, check consumers"]],
    version: [["spec", "version documented in the spec"], ["registry", "latest version in the registry"]],
    skew: [["off", "no check"], ["on", "flag spec and registry mismatch"]],
    order: [["semver", "numeric semver order"], ["text", "text order"]],
    producers: [["merge", "merge with the old producer list"], ["replace", "replace from specs, flag none left"]],
    owners: [["last", "last repository synced wins"], ["union", "list every claimed team"], ["keep", "keep current owner, flag conflict"]],
    mcp: [["cache", "serve the last build's index"], ["rebuild", "rebuild the index after sync"]],
  };
  const LABEL = { channel: "Channel for a message", version: "Catalog version", skew: "Version skew check", order: "Reading registry versions", producers: "Producer list", owners: "Conflicting owner claims", mcp: "MCP answers" };
  let custom = Object.assign({}, RELEASES["Release 4.3"]);

  // Sync engine.
  const semverCmp = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  const latest = (vs, order) => vs.reduce((m, v) => (order === "semver" ? (semverCmp(v, m) > 0 ? v : m) : (v > m ? v : m)));
  function sync(C, cfg) {
    const ops = C.specs.flatMap((s) => s.ops.map(([action, channel, message, version]) => ({ service: s.service, action, channel, message, version })));
    const ids = uniq([...Object.keys(C.before.messages), ...ops.map((o) => o.message)]);
    const messages = {}, findings = [];
    for (const id of ids) {
      const prev = C.before.messages[id], mine = ops.filter((o) => o.message === id);
      const sends = mine.filter((o) => o.action === "send"), recvs = mine.filter((o) => o.action === "receive");
      const producers = cfg.producers === "merge" ? uniq([...(prev ? prev.producers : []), ...sends.map((o) => o.service)]) : uniq(sends.map((o) => o.service));
      const consumers = uniq(recvs.map((o) => o.service));
      let channel = prev ? prev.channel : null;
      if (cfg.channel === "first") { if (mine.length) channel = mine[0].channel; }
      else if (sends.length) {
        channel = sends[0].channel;
        recvs.filter((o) => o.channel !== channel).forEach((o) => findings.push(`orphan consumer: ${o.service} on ${o.channel} for ${id}`));
      }
      const specVersion = sends.length ? sends[0].version : recvs.length ? recvs[0].version : prev.version;
      const reg = C.registry[id] ? latest(C.registry[id], cfg.order) : null;
      const version = cfg.version === "registry" && reg ? reg : specVersion;
      if (cfg.skew === "on" && reg && reg !== specVersion) findings.push(`version skew: ${id} spec ${specVersion}, registry ${reg}`);
      if (cfg.producers === "replace" && !producers.length && consumers.length) findings.push(`dropped producer: ${id} has consumers and no producer`);
      messages[id] = M(version, channel, producers, consumers);
    }
    const domains = {};
    for (const d of uniq([...Object.keys(C.before.domains), ...C.claims.map((c) => c.domain)])) {
      const cl = C.claims.filter((c) => c.domain === d), prev = C.before.domains[d] || [];
      if (!cl.length) { domains[d] = prev; continue; }
      if (cfg.owners === "last") domains[d] = uniq(cl[cl.length - 1].owners);
      else if (cfg.owners === "union") domains[d] = uniq(cl.flatMap((c) => c.owners));
      else {
        const sets = uniq(cl.map((c) => uniq(c.owners).join(",")));
        if (sets.length > 1) { domains[d] = prev.length ? prev : uniq(cl[0].owners); findings.push(`owner conflict: ${d} claimed by ${uniq(cl.flatMap((c) => c.owners)).join(", ")}`); }
        else domains[d] = uniq(cl[0].owners);
      }
    }
    const mcp = C.ask ? (cfg.mcp === "cache" ? C.before.messages[C.ask.message].version : messages[C.ask.message].version) : null;
    return { messages, domains, findings: uniq(findings), mcp };
  }

  // Scoring against the hand marks.
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function scoreCase(C, cfg) {
    const R = sync(C, cfg), E = C.expect, rows = [];
    let versions = 0, links = 0, owners = 0;
    for (const [id, want] of Object.entries(E.messages)) {
      const got = R.messages[id] || M(null, null, [], []);
      for (const f of ["version", "channel", "producers", "consumers"]) {
        const ok = same(want[f], got[f]);
        if (!ok) { if (f === "version") versions++; else links++; }
        rows.push({ res: id, kind: "message", f, before: C.before.messages[id] ? C.before.messages[id][f] : null, want: want[f], got: got[f], ok });
      }
    }
    for (const [d, want] of Object.entries(E.domains)) {
      const ok = same(want, R.domains[d]); if (!ok) owners++;
      rows.push({ res: d, kind: "domain", f: "owners", before: C.before.domains[d] || null, want, got: R.domains[d], ok });
    }
    let mcpOk = true;
    if (C.ask) { mcpOk = R.mcp === E.mcp; if (!mcpOk) versions++; }
    const missed = E.findings.filter((x) => !R.findings.includes(x)), extra = R.findings.filter((x) => !E.findings.includes(x));
    return { C, R, rows, versions, links, owners, mcpOk, missed, extra, ok: !versions && !links && !owners && !missed.length && !extra.length };
  }
  function scoreAll(cfg) {
    const res = CASES.map((C) => scoreCase(C, cfg));
    const sum = (f) => res.reduce((t, x) => t + f(x), 0);
    return { res, passed: res.filter((x) => x.ok).length, missed: sum((x) => x.missed.length), extra: sum((x) => x.extra.length),
      versions: sum((x) => x.versions), links: sum((x) => x.links), owners: sum((x) => x.owners),
      expected: sum((x) => x.C.expect.findings.length), fields: sum((x) => x.rows.length + (x.C.ask ? 1 : 0)) };
  }

  // Rendering.
  let rel = "Release 4.2", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const show = (v) => (v === null || v === undefined ? '<span class="note">none</span>' : Array.isArray(v) ? (v.length ? v.map((x) => `<span class="mono">${esc(x)}</span>`).join(", ") : '<span class="note">none</span>') : `<span class="mono">${esc(v)}</span>`);
  const mdx = (id, m) => `---\nid: ${id}\nversion: ${m.version}\nchannels:\n  - id: ${m.channel}\n---`;
  function render() {
    $("evc-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("evc-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Release 4.2"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("evc-stats").innerHTML = stat(A.missed, `missed drift <span class="mono">(of ${A.expected} findings)</span>`) + stat(A.extra, A.extra === 1 ? "false drift alarm" : "false drift alarms")
      + stat(A.versions, A.versions === 1 ? "wrong version" : "wrong versions") + stat(A.links, A.links === 1 ? "wrong producer, consumer or channel" : "wrong producers, consumers or channels")
      + stat(A.owners, "broken ownership")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">cases that sync to the marked state</div></div>`;
    if (rel === "Release 4.2") $("evc-reg").textContent = `Release 4.2 is the baseline. Across the ${CASES.length} cases the set checks ${A.fields} catalog fields and MCP answers, plus ${A.expected} drift findings that must be raised and no others.`;
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.C.id);
      $("evc-reg").innerHTML = `Against Release 4.2: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("evc-traps").innerHTML = `<div class="label">Cases passed, by planted case</div>` + TRAPS.map((t) => {
      const xs = A.res.filter((x) => x.C.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:180px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("evc-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const C = x.C;
      const src = C.specs.map((s) => s.ops.length ? s.ops.map(([a, ch, m, v]) => `<tr><td class="mono small">services/${s.service}/asyncapi.yaml</td><td class="small">${a}</td><td class="mono small">${ch}</td><td class="mono small">${m}</td><td class="mono small">${v}</td></tr>`).join("") : "").join("");
      const reg = Object.entries(C.registry).map(([k, vs]) => `<span class="mono">${k}</span>: ${vs.map((v) => `<span class="mono">${v}</span>`).join(", ")}`).join("; ");
      const cl = C.claims.map((c) => `<div><span class="mono">${c.repo}/domains/${c.domain}/index.mdx</span> owners: ${c.owners.map((o) => `<span class="mono">${o}</span>`).join(", ")}</div>`).join("");
      const rows = x.rows.map((r) => `<tr><td class="mono small">${r.res}</td><td class="small">${r.f}</td><td class="small">${show(r.before)}</td><td class="small">${show(r.want)}</td><td class="small" style="background:${r.ok ? "transparent" : "var(--bad-soft)"}">${show(r.got)}</td></tr>`).join("");
      const finds = uniq([...C.expect.findings, ...x.R.findings]).map((f) => { const e = C.expect.findings.includes(f), g = x.R.findings.includes(f);
        return `<div class="small" style="margin:2px 0"><span class="pill ${e && g ? "good" : "bad"}">${e && g ? "caught" : e ? "missed" : "false alarm"}</span> ${esc(f)}</div>`; }).join("") || '<div class="small note">No drift expected and none reported.</div>';
      const ask = C.ask ? `<div class="small" style="margin-top:8px"><b>Agent over MCP:</b> ‘${esc(C.ask.q)}’ Marked answer ${show(C.expect.mcp)}; this release answers ${show(x.R.mcp)} <span class="pill ${x.mcpOk ? "good" : "bad"}">${x.mcpOk ? "current" : "stale"}</span></div>` : "";
      const bad = [x.missed.length && `${x.missed.length} missed drift`, x.extra.length && `${x.extra.length} false alarm`, x.versions && `${x.versions} wrong version`, x.links && `${x.links} wrong link`, x.owners && `${x.owners} broken ownership`].filter(Boolean);
      const files = Object.keys(x.R.messages).filter((id) => C.expect.messages[id]).map((id) => `<div class="small mono">events/${id}/index.mdx</div><pre>${esc(mdx(id, x.R.messages[id]))}</pre>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.title)}</b><span><span class="pill info">${C.trap}</span> ${x.ok ? '<span class="pill good">pass</span>' : bad.map((b) => `<span class="pill bad">${b}</span>`).join(" ")}</span></div>
        <div class="small note" style="margin:4px 0 8px">${esc(C.why)}</div>
        ${src ? `<div class="tablewrap"><table><thead><tr><th>Spec</th><th>Action</th><th>Channel</th><th>Message</th><th>Version</th></tr></thead><tbody>${src}</tbody></table></div>` : ""}
        <div class="small" style="margin:6px 0">${reg ? `<b>Schema registry:</b> ${reg}` : ""}${cl ? `<div style="margin-top:4px"><b>Owner claims, in sync order:</b>${cl}</div>` : ""}</div>
        <div class="tablewrap"><table><thead><tr><th>Resource</th><th>Field</th><th>Before sync</th><th>Marked by hand</th><th>${esc(rel)}</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div style="margin-top:8px"><div class="label" style="margin:0 0 4px">Drift findings</div>${finds}</div>${ask}
        ${files ? `<details style="margin-top:8px"><summary class="small">Catalog files this release would write (simplified frontmatter)</summary>${files}</details>` : ""}</div>`;
    }).join("") || '<p class="note">Every case passes on this release.</p>';
  }
  function renderStatic() {
    $("evc-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="evc-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("evc-rules").innerHTML = `<div class="label">Rules the hand marks follow</div><div class="small">A message's channel is the one its producer sends on; a consumer listening anywhere else is drift. The schema registry is the source of truth for versions, read in numeric semver order, and a spec that documents another version is drift. Producers and consumers come from the current specs only; consumers left with no producer are drift. When repositories disagree on a domain's owners, the current owner stays and a person decides. An agent asking over MCP gets the version the catalog shows after the sync.</div>
      <p class="note" style="margin:8px 0 0">Placeholder rules chosen for this demo, not EventCatalog's documented behaviour.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("evc-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("evc-filter").onchange = () => { onlyBad = $("evc-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("evc-c-" + k).onchange = () => { custom[k] = $("evc-c-" + k).value; render(); }));
    render();
  });
})();
