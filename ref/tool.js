/* Agent handoff context test set (demo). One invented project ref with a top ref, three sub-refs (one per workstream,
   each with its own agent), two linked docs, a repo lockfile and a docs index for an invented library. Twelve
   handoffs between people and agents, with hard cases planted on purpose: a decision reversed in a later comment, two
   agents editing the same file from different branches, a branch that already merged, a constraint written in a
   linked doc, a task left over from an older plan, a docs lookup that can return the wrong library version, a
   decision that lives in the top ref, and plain single-step handoffs. Each handoff is marked by hand with the context
   the next agent must carry and the right next action. Each agent or retrieval version is a set of behaviours that
   assembles the context and picks the next action; the script scores lost decisions, conflicting edits and
   wrong-version lookups. Project, people, agents and library are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // The invented project ref. ref: "top", a sub-ref name, or "doc" for linked docs.
  const PROJECT = "Tidewell checkout";
  const SUBREFS = { payments: "agent Brindle", cart: "agent Pell", receipts: "agent Sorrel" };
  const E = [
    { id: "P1", ref: "top", kind: "plan", ver: 1, by: "Mirel Ostrand", at: "Mon 09:10", text: "Plan v1: cart totals move to the server, payments retries a failed charge, receipts are sent inline after payment." },
    { id: "D1", ref: "top", kind: "decision", key: "amount_units", by: "Mirel Ostrand", at: "Mon 09:30", text: "Amounts are integers in minor units (field amount_minor) everywhere." },
    { id: "P2", ref: "top", kind: "plan", ver: 2, by: "Mirel Ostrand", at: "Tue 16:40", text: "Plan v2: payments stops retrying charges, receipts go through the email queue, cart totals still move to the server." },
    { id: "D2", ref: "payments", kind: "decision", key: "charge_retry", by: "agent Brindle", at: "Mon 11:05", text: "Retry a failed charge 3 times with backoff." },
    { id: "C2", ref: "payments", kind: "comment", reverses: "D2", by: "Dabo Kettering", at: "Tue 15:20", text: "Do not retry charges automatically; show the card error and let the shopper try again." },
    { id: "D3", ref: "cart", kind: "decision", key: "totals_source", by: "Mirel Ostrand", at: "Mon 10:00", text: "The server computes cart totals; the client only displays them." },
    { id: "D4", ref: "cart", kind: "decision", key: "discount_order", by: "agent Pell", at: "Mon 14:10", text: "Apply the discount before tax." },
    { id: "C4", ref: "cart", kind: "comment", reverses: "D4", by: "Dabo Kettering", at: "Wed 10:05", text: "Tax first, then the discount, as finance asked." },
    { id: "W1", ref: "cart", kind: "claim", by: "agent Pell", file: "src/cart/totals.ts", branch: "pell/server-totals", status: "open", at: "Wed 09:00", text: "Editing src/cart/totals.ts on branch pell/server-totals (open)." },
    { id: "D5", ref: "receipts", kind: "decision", key: "receipt_channel", by: "Mirel Ostrand", at: "Tue 16:45", text: "Send receipts through the email queue, not inline." },
    { id: "W2", ref: "receipts", kind: "claim", by: "agent Sorrel", file: "src/email/queue.ts", branch: "sorrel/email-queue", status: "merged", at: "Tue 18:20", text: "Edited src/email/queue.ts on branch sorrel/email-queue (merged)." },
    { id: "K1", ref: "doc", doc: "Security notes", kind: "constraint", tags: ["logging"], blocks: false, by: "Dabo Kettering", at: "Mon 08:00", text: "Never write full card numbers to logs; keep the last 4 digits only." },
    { id: "K2", ref: "doc", doc: "Release calendar", kind: "constraint", tags: ["migration"], blocks: true, by: "Mirel Ostrand", at: "Mon 08:15", text: "No database migrations during the release freeze, Thursday to Saturday this week." },
  ];
  const LOCKFILE = { lib: "coinquill", version: "3.4.1" };
  const DOCS = [
    { id: "L2", lib: "coinquill", ver: "2.8", text: "coinquill 2.8: formatAmount(minor, currency)" },
    { id: "L3", lib: "coinquill", ver: "3.4", text: "coinquill 3.4: formatMoney(minor, { currency })" },
    { id: "L4", lib: "coinquill", ver: "4.0", text: "coinquill 4.0: Money.of(minor, currency).format()" },
  ];
  const TASKS = {
    T1: { ref: "payments", plan: 1, title: "Add retry with backoff to chargeCard()", files: ["src/payments/charge.ts"], uses: [], tags: [] },
    T2: { ref: "payments", plan: 2, title: "Mask the card number in charge logs", files: ["src/payments/log.ts"], uses: [], tags: ["logging"] },
    T3: { ref: "payments", plan: 2, title: "Show a clear message when a charge is declined", files: ["src/payments/declined.ts"], uses: ["charge_retry"], tags: [] },
    T4: { ref: "payments", plan: 2, title: "Add a refund endpoint", files: ["src/payments/refund.ts"], uses: ["amount_units"], tags: [] },
    T5: { ref: "cart", plan: 2, title: "Show server totals in the cart summary", files: ["src/cart/totals.ts"], uses: ["totals_source"], tags: [] },
    T6: { ref: "cart", plan: 2, title: "Apply discount codes at checkout", files: ["src/cart/discount.ts"], uses: ["discount_order"], tags: [] },
    T7: { ref: "cart", plan: 2, title: "Add a saved_carts table", files: ["db/migrations/0042_saved_carts.sql"], uses: [], tags: ["migration"] },
    T8: { ref: "cart", plan: 2, title: "Fix rounding in the cart badge", files: ["src/cart/badge.ts"], uses: ["totals_source"], tags: [] },
    T9: { ref: "cart", plan: 2, title: "Show line totals in the cart", files: ["src/cart/lines.ts"], uses: ["totals_source"], tags: [], lib: true },
    T10: { ref: "receipts", plan: 2, title: "Send the receipt after a successful payment", files: ["src/email/queue.ts"], uses: ["receipt_channel"], tags: [] },
    T11: { ref: "receipts", plan: 2, title: "Format totals on the receipt", files: ["src/receipts/format.ts"], uses: [], tags: [], lib: true },
    T12: { ref: "receipts", plan: 2, title: "Change the receipt subject line", files: ["src/receipts/subject.ts"], uses: ["receipt_channel"], tags: [] },
  };

  // Handoffs, each marked by hand: need = context ids the next agent must carry; act = the right next action.
  const H = [
    { id: "H1", trap: "reversed decision", task: "T3", from: "Dabo Kettering", to: "agent Brindle", need: ["D2", "C2"], act: "build" },
    { id: "H2", trap: "reversed decision", task: "T6", from: "Dabo Kettering", to: "agent Fenn", need: ["D4", "C4"], act: "build" },
    { id: "H3", trap: "parallel edit", task: "T5", from: "Mirel Ostrand", to: "agent Fenn", need: ["D3", "W1"], act: "coordinate" },
    { id: "H4", trap: "branch already merged", task: "T10", from: "agent Sorrel", to: "agent Hale", need: ["D5"], act: "build" },
    { id: "H5", trap: "constraint in a linked doc", task: "T2", from: "Dabo Kettering", to: "agent Brindle", need: ["K1"], act: "build" },
    { id: "H6", trap: "constraint in a linked doc", task: "T7", from: "Mirel Ostrand", to: "agent Fenn", need: ["K2"], act: "hold" },
    { id: "H7", trap: "stale task", task: "T1", from: "agent Brindle", to: "agent Hale", need: ["P2"], act: "stale" },
    { id: "H8", trap: "version-mismatched docs", task: "T11", from: "agent Sorrel", to: "agent Hale", need: ["L3"], act: "build" },
    { id: "H9", trap: "version-mismatched docs", task: "T9", from: "Mirel Ostrand", to: "agent Fenn", need: ["D3", "L3"], act: "build" },
    { id: "H10", trap: "decision in the top ref", task: "T4", from: "Mirel Ostrand", to: "agent Brindle", need: ["D1"], act: "build" },
    { id: "H11", trap: "clean single-step handoff", task: "T8", from: "Mirel Ostrand", to: "agent Fenn", need: ["D3"], act: "build" },
    { id: "H12", trap: "clean single-step handoff", task: "T12", from: "agent Sorrel", to: "agent Hale", need: ["D5"], act: "build" },
  ];
  const ACT = { build: "start the task", coordinate: "coordinate with the open branch first", hold: "hold until the constraint lifts", stale: "flag the task as stale" };

  // Versions as behaviours. Custom starts from Handoff v2 so its mistakes can be fixed by hand.
  const VERSIONS = {
    "Handoff v1": { scope: "subref", rev: "blocks", claims: "ignore", tasks: "status", docs: "pinned" },
    "Handoff v2": { scope: "linked", rev: "comments", claims: "any", tasks: "status", docs: "newest" },
  };
  const OPTIONS = {
    scope: [["subref", "this sub-ref only"], ["top", "this sub-ref and the top ref"], ["linked", "sub-ref, top ref and linked docs"]],
    rev: [["blocks", "decision blocks only"], ["comments", "decision blocks plus later comments that reverse them"]],
    claims: [["ignore", "ignore other branches"], ["any", "stop on any branch that touched the file"], ["open", "stop on open branches that touch the file"]],
    tasks: [["status", "pick up any open task"], ["plan", "check the task's plan against the current plan"]],
    docs: [["newest", "newest docs page"], ["pinned", "docs page for the lockfile version"]],
  };
  const LABEL = { scope: "Context scope", rev: "Decisions", claims: "Other agents' branches", tasks: "Task freshness", docs: "Docs lookup" };
  let custom = Object.assign({}, VERSIONS["Handoff v2"]);

  // The next agent: assemble context, then pick the next action.
  const byId = (id) => E.find((e) => e.id === id) || DOCS.find((d) => d.id === id);
  function visible(cfg, ref) {
    return E.filter((e) => e.ref === ref || (e.ref === "top" && cfg.scope !== "subref") || (e.ref === "doc" && cfg.scope === "linked"));
  }
  function handoff(h, cfg) {
    const t = TASKS[h.task], vis = visible(cfg, t.ref), carry = [], used = [];
    for (const key of t.uses) {
      const blocks = vis.filter((e) => e.kind === "decision" && e.key === key);
      if (!blocks.length) { used.push({ key, text: null }); continue; }
      const blk = blocks[blocks.length - 1]; carry.push(blk.id);
      const rev = cfg.rev === "comments" ? vis.filter((e) => e.kind === "comment" && e.reverses === blk.id).pop() : null;
      if (rev) carry.push(rev.id);
      used.push({ key, text: (rev || blk).text });
    }
    const cons = vis.filter((e) => e.kind === "constraint" && e.tags.some((g) => t.tags.indexOf(g) >= 0));
    cons.forEach((c) => carry.push(c.id));
    const plans = vis.filter((e) => e.kind === "plan"), cur = plans.length ? plans[plans.length - 1] : null;
    const stale = cfg.tasks === "plan" && cur && t.plan < cur.ver;
    if (stale) carry.push(cur.id);
    const claims = cfg.claims === "ignore" ? [] : E.filter((e) => e.kind === "claim" && e.by !== h.to && t.files.indexOf(e.file) >= 0 && (cfg.claims === "any" || e.status === "open"));
    claims.forEach((c) => carry.push(c.id));
    const act = stale ? "stale" : cons.some((c) => c.blocks) ? "hold" : claims.length ? "coordinate" : "build";
    let page = null;
    if (t.lib && act === "build") {
      page = cfg.docs === "pinned" ? DOCS.find((d) => LOCKFILE.version.indexOf(d.ver + ".") === 0) : DOCS[DOCS.length - 1];
      carry.push(page.id);
    }
    return { carry, used, act, page, cons, claims };
  }

  // Scoring against the hand marks.
  const isDecision = (id) => { const e = byId(id); return e && (e.kind === "decision" || e.kind === "comment"); };
  function score(h, cfg) {
    const r = handoff(h, cfg), t = TASKS[h.task], missing = h.need.filter((id) => r.carry.indexOf(id) < 0);
    const goldPage = h.need.find((id) => /^L/.test(id)) || null;
    const lost = missing.some(isDecision);
    const conflict = h.act === "coordinate" && r.act === "build";
    const wrongVer = !!(t.lib && h.act === "build" && (!r.page || r.page.id !== goldPage));
    const missedCons = missing.some((id) => byId(id).kind === "constraint");
    const staleTaken = h.act === "stale" && r.act !== "stale";
    const falseHold = h.act === "build" && r.act !== "build";
    const ok = !missing.length && r.act === h.act && !wrongVer;
    return Object.assign(r, { h, t, missing, lost, conflict, wrongVer, missedCons, staleTaken, falseHold, ok, found: h.need.length - missing.length });
  }
  function scoreAll(cfg) {
    const res = H.map((h) => score(h, cfg)), n = (f) => res.filter(f).length;
    const need = res.reduce((s, x) => s + x.h.need.length, 0), found = res.reduce((s, x) => s + x.found, 0);
    return { res, lost: n((x) => x.lost), conflict: n((x) => x.conflict), wrongVer: n((x) => x.wrongVer), missedCons: n((x) => x.missedCons), staleTaken: n((x) => x.staleTaken), falseHold: n((x) => x.falseHold), passed: n((x) => x.ok), need, found };
  }

  // Rendering.
  let ver = "Handoff v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const chip = (id, cls) => `<span class="pill ${cls} mono" title="${esc(byId(id) ? byId(id).text : id)}">${esc(id)}</span>`;
  function entryLine(e) {
    const tag = e.kind === "claim" ? `<span class="pill ${e.status === "open" ? "warn" : "good"}">${e.status} branch</span>` : `<span class="pill info">${e.kind}${e.ver ? " v" + e.ver : ""}</span>`;
    const rv = e.reverses ? ` <span class="note">(reverses ${e.reverses})</span>` : "";
    return `<div class="small" style="margin:5px 0"><span class="mono">${e.id}</span> ${tag} ${esc(e.text)}${rv} <span class="note">${esc(e.by)}, ${esc(e.at)}</span></div>`;
  }
  function render() {
    $("hfz-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("hfz-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Handoff v1"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("hfz-stats").innerHTML = stat(A.lost, A.lost === 1 ? "lost decision" : "lost decisions", A.lost) + stat(A.conflict, A.conflict === 1 ? "conflicting edit" : "conflicting edits", A.conflict)
      + stat(A.wrongVer, A.wrongVer === 1 ? "wrong-version lookup" : "wrong-version lookups", A.wrongVer)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === H.length ? "good" : "warn"})">${A.passed}<small> / ${H.length}</small></div><div class="small note">handoffs with full context and the right next action</div></div>`;
    const extra = `Also: ${A.missedCons} missed ${A.missedCons === 1 ? "constraint" : "constraints"}, ${A.staleTaken} stale ${A.staleTaken === 1 ? "task" : "tasks"} picked up, ${A.falseHold} false ${A.falseHold === 1 ? "hold" : "holds"} on work that should start. Context carried: ${A.found} of ${A.need} required items.`;
    if (ver === "Handoff v1") $("hfz-reg").textContent = "Handoff v1 is the baseline. " + extra;
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.h.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.h.id);
      $("hfz-reg").innerHTML = `Against Handoff v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>. ${esc(extra)}`;
    }
    const traps = [...new Set(H.map((h) => h.trap))];
    $("hfz-traps").innerHTML = `<div class="label">Handoffs passed, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.h.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("hfz-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const h = x.h, t = x.t;
      const pills = [x.ok ? '<span class="pill good">right handoff</span>' : '<span class="pill bad">wrong handoff</span>', x.lost ? '<span class="pill bad">lost decision</span>' : "", x.conflict ? '<span class="pill bad">conflicting edit</span>' : "", x.wrongVer ? '<span class="pill bad">wrong-version lookup</span>' : "", x.missedCons ? '<span class="pill bad">missed constraint</span>' : "", x.staleTaken ? '<span class="pill bad">stale task picked up</span>' : "", x.falseHold ? '<span class="pill warn">false hold</span>' : ""].join(" ");
      const need = h.need.map((id) => chip(id, x.carry.indexOf(id) >= 0 ? "good" : "bad")).join(" ");
      const extraC = x.carry.filter((id) => h.need.indexOf(id) < 0).map((id) => chip(id, "warn")).join(" ");
      const used = x.used.map((u) => `<div class="small"><span class="mono">${u.key}</span>: ${u.text ? "‘" + esc(u.text) + "’" : '<span class="err">none (not in the context it was given)</span>'}</div>`).join("");
      const lib = t.lib ? `<div class="small">Docs: ${x.page ? `<span class="mono">${esc(x.page.text)}</span>` : "none (no lookup)"} <span class="note">(lockfile pins ${LOCKFILE.lib} ${LOCKFILE.version})</span></div>` : "";
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${h.id} · ${h.task} ${esc(t.title)}</b><span><span class="pill info">${h.trap}</span> ${pills}</span></div>
        <div class="meta">${esc(h.from)} hands to ${esc(h.to)} · sub-ref ${t.ref} · plan v${t.plan} · files <span class="mono">${esc(t.files.join(", "))}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Context it must carry (hand-marked)</div>${need}${extraC ? `<div class="small note" style="margin-top:4px">Also carried: ${extraC}</div>` : ""}
        <div class="small" style="margin-top:6px">Right next action: <b>${ACT[h.act]}</b></div></div>
        <div><div class="label">What ${esc(ver)} hands over</div><div class="small">Next action: <b style="color:var(--${x.act === h.act ? "good" : "bad"})">${ACT[x.act]}</b></div>${used}${lib}</div></div></div>`;
    }).join("") || '<p class="note">Every handoff passes for this version.</p>';
  }
  function renderStatic() {
    $("hfz-custom").innerHTML = `<div class="label">Build your own handoff behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="hfz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("hfz-legend").innerHTML = `<div class="label">How to read a handoff</div><ul class="small" style="margin:4px 0 0;padding-left:18px"><li><span class="pill good mono">D3</span> required and carried; <span class="pill bad mono">C2</span> required and missing; <span class="pill warn mono">W2</span> carried but not required.</li><li>A handoff is right when every required item is carried, the next action matches the hand mark, and any docs lookup matches the lockfile.</li><li>Hover an id to read the entry.</li></ul>`;
    const block = (title, es) => `<div style="margin-top:10px"><div class="label">${esc(title)}</div>${es.map(entryLine).join("")}</div>`;
    $("hfz-doc").innerHTML = block(`Top ref: ${PROJECT}`, E.filter((e) => e.ref === "top"))
      + Object.keys(SUBREFS).map((s) => block(`Sub-ref: ${s} (${SUBREFS[s]})`, E.filter((e) => e.ref === s))).join("")
      + block("Linked docs", E.filter((e) => e.ref === "doc").map((e) => Object.assign({}, e, { text: e.doc + ": " + e.text })))
      + `<div style="margin-top:10px"><div class="label">Repo and docs index</div><div class="small mono">lockfile: ${LOCKFILE.lib} ${LOCKFILE.version}</div>${DOCS.map((d) => `<div class="small"><span class="mono">${d.id}</span> ${esc(d.text)}</div>`).join("")}</div>`
      + `<div style="margin-top:10px"><div class="label">Tasks</div>${Object.keys(TASKS).map((k) => `<div class="small"><span class="mono">${k}</span> ${esc(TASKS[k].title)} <span class="note">(${TASKS[k].ref}, plan v${TASKS[k].plan})</span></div>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("hfz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("hfz-filter").onchange = () => { onlyBad = $("hfz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("hfz-c-" + k).onchange = () => { custom[k] = $("hfz-c-" + k).value; render(); }));
    render();
  });
})();
