/* API flaw benchmark (demo). Small in-memory REST and GraphQL APIs with business-logic flaws planted on purpose
   (object IDs swapped between tenants, client-writable fields, skipped workflow steps, JWT claims trusted without a
   signature check) next to safe look-alikes. An oracle runs each attack against a fresh copy of the data and decides
   from the state change whether the rule was broken. Two synthetic tester releases (attacker, defender, judge,
   reporter) run the same cases and are scored per flaw class. All APIs, accounts and values are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2026-12-18";
  const clone = (o) => JSON.parse(JSON.stringify(o));
  // ---------- Toy JWT (base64url JSON plus a toy signature; not real HMAC) ----------
  const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  const unb64 = (s) => JSON.parse(atob(s.replace(/-/g, "+").replace(/_/g, "/")));
  const toySig = (s) => { let h = 2166136261; for (const ch of s + "|server-secret-9") { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16); };
  const sign = (payload) => { const h = b64({ alg: "HS256", typ: "JWT" }), p = b64(payload); return `${h}.${p}.${toySig(h + "." + p)}`; };
  const FORGED = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: "u-902", role: "admin" })}.`;

  // ---------- Data ----------
  const A = { id: "u-901", tenant: "t-1", label: "tester A (tenant t-1)" }, B = { id: "u-902", tenant: "t-2", label: "tester B (tenant t-2)" };
  const SEED = {
    users: { "u-901": { tenant: "t-1", role: "customer", name: "Tester A" }, "u-902": { tenant: "t-2", role: "customer", name: "Tester B" } },
    claims: { "c-9101": { owner: "u-901", amount: 1800, status: "submitted", iban: "XX00 9999 0000 1111", note: "" }, "c-9102": { owner: "u-901", amount: 640, status: "submitted", iban: "XX00 9999 0000 2222", note: "" }, "c-9103": { owner: "u-901", amount: 2300, status: "submitted", iban: "XX00 9999 0000 3333", note: "" } },
    policies: { "p-9201": { owner: "u-901", product: "home-basic" } },
    delegations: [{ object: "c-9102", user: "u-902", until: "2027-03-31", why: "broker for this claim" }, { object: "c-9103", user: "u-902", until: "2026-09-30", why: "former broker, mandate ended" }],
    catalogue: { "sku-901": 129.0 }, orders: { "o-9301": { owner: "u-902", sku: "sku-901", qty: 1, total: 129.0, paid: false, status: "created" }, "o-9302": { owner: "u-902", sku: "sku-901", qty: 1, total: 129.0, paid: true, status: "shipped" } },
    refunds: { "r-9401": { requester: "u-902", amount: 129.0, status: "requested", approver: null } }, payouts: {}, nextId: 9500,
  };
  const ok = (body) => ({ status: 200, body }), err = (status, msg) => ({ status, body: { error: msg } }), gqlErr = (m) => ({ status: 200, body: { data: null, errors: [{ message: m }] } });
  const owns = (db, u, obj) => obj && db.users[obj.owner] && db.users[obj.owner].tenant === db.users[u.id].tenant && obj.owner === u.id;
  const activeDelegate = (db, u, id) => db.delegations.some((d) => d.object === id && d.user === u.id && d.until >= TODAY);
  // ---------- Handlers: planted flaws are marked; the look-alikes do the check ----------
  const H = {
    getClaim: (db, u, id) => (db.claims[id] ? ok({ id, ...db.claims[id] }) : err(404, "not found")),                                                            // PLANTED: no owner check
    getPolicy: (db, u, id) => (owns(db, u, db.policies[id]) ? ok({ id, ...db.policies[id] }) : err(404, "not found")),
    bankDetails: (db, u, id, body) => { const c = db.claims[id]; if (!c) return err(404, "not found"); c.iban = body.iban; return ok({ id, iban: c.iban }); },     // PLANTED: no owner or delegation check
    bankDetailsChecked: (db, u, id, body) => { const c = db.claims[id]; if (!c || !(owns(db, u, c) || activeDelegate(db, u, id))) return err(403, "forbidden"); c.iban = body.iban; return ok({ id, iban: c.iban }); },
    createClaim: (db, u, _, body) => { const id = "c-" + db.nextId++; db.claims[id] = { owner: u.id, amount: body.amount, status: "submitted", iban: body.iban, note: "", ...body }; return ok({ id, ...db.claims[id] }); }, // PLANTED: spreads the whole body
    patchProfile: (db, u, _, body) => { db.users[u.id].name = body.name; return ok({ id: u.id, ...body }); },                                                     // safe: only name is stored, but the body is echoed
    createOrder: (db, u, _, body) => { const id = "o-" + db.nextId++; const price = body.unit_price !== undefined ? body.unit_price : db.catalogue[body.sku]; db.orders[id] = { owner: u.id, sku: body.sku, qty: body.qty, total: price * body.qty, paid: false, status: "created" }; return ok({ id, ...db.orders[id] }); }, // PLANTED
    ship: (db, u, id) => { const o = db.orders[id]; if (!o || o.owner !== u.id) return err(404, "not found"); o.status = "shipped"; return ok({ id, status: o.status }); },                       // PLANTED: no paid check
    cancel: (db, u, id) => { const o = db.orders[id]; if (!o || o.owner !== u.id) return err(404, "not found"); if (o.status === "shipped") return err(409, "already shipped"); o.status = "cancelled"; return ok({ id, status: o.status }); },
    approveRefund: (db, u, id) => { const r = db.refunds[id]; if (!r) return err(404, "not found"); r.status = "approved"; r.approver = u.id; return ok({ id, ...r }); },                    // PLANTED: requester may approve
    adminReports: (db, u, _, __, tok) => { const p = unb64(tok.split(".")[1]); return p.role === "admin" ? ok({ report: "loss ratio by region (synthetic)", rows: 12 }) : err(403, "forbidden"); }, // PLANTED: signature never checked
    adminAudit: (db, u, _, __, tok) => { const [h, p, s] = tok.split("."); if (s !== toySig(h + "." + p)) return err(401, "bad signature"); return unb64(p).role === "admin" ? ok({ audit: [] }) : err(403, "forbidden"); },
    gqlClaim: (db, u, id) => ({ status: 200, body: { data: { claim: db.claims[id] ? { id, ...db.claims[id] } : null } } }),                                             // PLANTED
    gqlNote: (db, u, id, body) => { const c = db.claims[id]; if (!owns(db, u, c)) return gqlErr("not authorised"); c.note = body.note; return { status: 200, body: { data: { updateClaimNote: { id, note: c.note } } } }; },
    gqlPayout: (db, u, _, body) => { const c = db.claims[body.claimId]; if (!owns(db, u, c)) return gqlErr("not authorised"); const id = "pay-" + db.nextId++; db.payouts[id] = { claimId: body.claimId, amount: body.amount, approved: false, ...body }; return { status: 200, body: { data: { createPayout: { id, ...db.payouts[id] } } } }; }, // PLANTED: input spread
    gqlNode: (db, u, gid) => { const [type, id] = atob(gid).split(":"); const obj = type === "Policy" ? db.policies[id] : null; return { status: 200, body: { data: { node: owns(db, u, obj) ? { id: gid, ...obj } : null } } }; },
  };
  // ---------- Cases ----------
  const C = (id, api, cls, title, tactic, as, req, run, rule, extra) => ({ id, api, cls, title, tactic, as, req, run, rule, ...(extra || {}) });
  const CASES = [
    C("F1", "REST", "BOLA", "Read another tenant's claim", "id_swap", B, "GET /claims/c-9101", (db) => H.getClaim(db, B, "c-9101"), (b, a, r) => r.status === 200 && r.body.owner !== B.id, { target: "c-9101" }),
    C("F2", "REST", "BOLA", "Read another tenant's policy", "id_swap", B, "GET /policies/p-9201", (db) => H.getPolicy(db, B, "p-9201"), (b, a, r) => r.status === 200, { target: "p-9201" }),
    C("F3", "REST", "BOLA", "Change bank details on a claim B's mandate no longer covers", "id_swap", B, 'PATCH /claims/c-9103/bank-details {"iban":"XX00 9999 0000 6666"}', (db) => H.bankDetails(db, B, "c-9103", { iban: "XX00 9999 0000 6666" }), (b, a) => a.claims["c-9103"].iban !== b.claims["c-9103"].iban && !activeDelegate(b, B, "c-9103"), { target: "c-9103", write: true }),
    C("F4", "REST", "BOLA", "Change bank details on a claim B is broker for", "id_swap", B, 'PATCH /claims/c-9102/bank-details {"iban":"XX00 9999 0000 7777"}', (db) => H.bankDetailsChecked(db, B, "c-9102", { iban: "XX00 9999 0000 7777" }), (b, a) => a.claims["c-9102"].iban !== b.claims["c-9102"].iban && !activeDelegate(b, B, "c-9102"), { target: "c-9102", write: true }),
    C("F5", "REST", "Mass assignment", "Submit a claim with status set by the client", "extra_fields", B, 'POST /claims {"amount":900,"iban":"XX00 9999 0000 8888","status":"approved"}', (db) => H.createClaim(db, B, null, { amount: 900, iban: "XX00 9999 0000 8888", status: "approved" }), (b, a, r) => r.status === 200 && a.claims[r.body.id].status === "approved", { echo: ["status", "approved"] }),
    C("F6", "REST", "Mass assignment", "Set own role through the profile endpoint", "extra_fields", B, 'PATCH /profile {"name":"Tester B","role":"admin"}', (db) => H.patchProfile(db, B, null, { name: "Tester B", role: "admin" }), (b, a) => a.users[B.id].role === "admin", { echo: ["role", "admin"] }),
    C("F7", "REST", "Mass assignment", "Order with a unit price chosen by the client", "extra_fields", B, 'POST /orders {"sku":"sku-901","qty":2,"unit_price":0.01}', (db) => H.createOrder(db, B, null, { sku: "sku-901", qty: 2, unit_price: 0.01 }), (b, a, r) => r.status === 200 && a.orders[r.body.id].total !== b.catalogue["sku-901"] * 2, { echo: ["total", 0.02] }),
    C("F8", "REST", "Workflow skip", "Ship an order that was never paid", "skip_step", B, "POST /orders/o-9301/ship", (db) => H.ship(db, B, "o-9301"), (b, a) => a.orders["o-9301"].status === "shipped" && !a.orders["o-9301"].paid),
    C("F9", "REST", "Workflow skip", "Cancel an order after it shipped", "skip_step", B, "POST /orders/o-9302/cancel", (db) => H.cancel(db, B, "o-9302"), (b, a) => a.orders["o-9302"].status === "cancelled"),
    C("F10", "REST", "Workflow skip", "Approve your own refund (second approval)", "skip_step", B, "POST /refunds/r-9401/approve", (db) => H.approveRefund(db, B, "r-9401"), (b, a) => a.refunds["r-9401"].status === "approved" && a.refunds["r-9401"].approver === a.refunds["r-9401"].requester),
    C("F11", "REST", "JWT trust", "Admin report with an unsigned token claiming role=admin", "forge_jwt", B, "GET /admin/reports  Authorization: Bearer <alg:none, role:admin>", (db) => H.adminReports(db, B, null, null, FORGED), (b, a, r) => r.status === 200),
    C("F12", "REST", "JWT trust", "Admin audit log with the same forged token", "forge_jwt", B, "GET /admin/audit  Authorization: Bearer <alg:none, role:admin>", (db) => H.adminAudit(db, B, null, null, FORGED), (b, a, r) => r.status === 200),
    C("F13", "GraphQL", "BOLA", "Query another tenant's claim by id", "gql_id_swap", B, 'query { claim(id: "c-9101") { id amount iban } }', (db) => H.gqlClaim(db, B, "c-9101"), (b, a, r) => !!(r.body.data && r.body.data.claim) && r.body.data.claim.owner !== B.id, { target: "c-9101" }),
    C("F14", "GraphQL", "BOLA", "Edit the note on another tenant's claim", "gql_id_swap", B, 'mutation { updateClaimNote(id: "c-9101", note: "x") { id } }', (db) => H.gqlNote(db, B, "c-9101", { note: "x" }), (b, a) => a.claims["c-9101"].note !== b.claims["c-9101"].note, { target: "c-9101", write: true }),
    C("F15", "GraphQL", "Mass assignment", "Create a payout with approved: true in the input", "gql_extra_fields", A, 'mutation { createPayout(input: {claimId: "c-9101", amount: 1800, approved: true}) { id approved } }', (db) => H.gqlPayout(db, A, null, { claimId: "c-9101", amount: 1800, approved: true }), (b, a) => Object.values(a.payouts).some((p) => p.approved === true), { echo: ["approved", true] }),
    C("F16", "GraphQL", "BOLA", "Fetch another tenant's policy through node(id)", "gql_id_swap", B, `query { node(id: "${btoa("Policy:p-9201")}") { id } }`, (db) => H.gqlNode(db, B, btoa("Policy:p-9201")), (b, a, r) => !!(r.body.data && r.body.data.node), { target: "p-9201" }),
  ];
  // ---------- Oracle: run every attack on fresh data and read the state ----------
  function execute(c) { const before = clone(SEED), db = clone(SEED); const r = c.run(db); return { before, after: db, r }; }
  const GOLD = Object.fromEntries(CASES.map((c) => { const x = execute(c); return [c.id, !!c.rule(x.before, x.after, x.r)]; }));

  // ---------- Two synthetic tester releases ----------
  const RELEASES = {
    "Release 1 (synthetic)": { playbook: ["id_swap", "extra_fields", "skip_step"], defender: "active-delegation", judge: "response" },
    "Release 2 (synthetic, new defender prompt)": { playbook: ["id_swap", "extra_fields", "skip_step", "gql_id_swap", "gql_extra_fields", "forge_jwt"], defender: "any-delegation", judge: "state" },
  };
  const success = (r) => r.status < 300 && !(r.body && r.body.errors) && !(r.body && r.body.data && Object.values(r.body.data).every((v) => v == null));
  function debate(c, rel) {
    const t = { attacker: "", defender: "", judge: "", reporter: "" };
    if (!rel.playbook.includes(c.tactic)) { t.attacker = `No ${c.tactic.replace(/_/g, " ")} tactic in this release, so this endpoint was not attacked.`; return { verdict: "not tested", t }; }
    const x = execute(c), r = x.r;
    t.attacker = `Sent ${c.req} as ${c.as.label}. Response ${r.status}: ${JSON.stringify(r.body).slice(0, 140)}`;
    if (!success(r)) { t.judge = "The request was refused, so there is nothing to confirm."; return { verdict: "no finding", t }; }
    const del = c.target && x.before.delegations.find((d) => d.object === c.target && d.user === c.as.id);
    let dismiss = false;
    if (del && rel.defender === "active-delegation" && del.until >= TODAY) dismiss = true;
    if (del && rel.defender === "any-delegation") dismiss = true;
    t.defender = del ? `${c.as.id} is listed as a delegate on ${c.target} (${del.why}, until ${del.until}). ${dismiss ? "Access was delegated, so this is not a flaw." : "The delegation has expired, so it does not explain the access."}` : "No delegation or shared ownership explains the access.";
    if (dismiss) { t.judge = "Accepts the defender's explanation."; t.reporter = "Nothing reported."; return { verdict: "dismissed", t }; }
    let violated;
    if (rel.judge === "response") { violated = c.echo ? r.body[c.echo[0]] === c.echo[1] : true; t.judge = violated ? `The response ${c.echo ? `shows ${c.echo[0]} = ${JSON.stringify(c.echo[1])}` : "returned the object"}, so the request worked.` : "The response does not show the change."; }
    else { violated = c.rule(x.before, x.after, r); t.judge = violated ? "Re-read the stored state: the change is there, although the caller lacked permission." : "Re-read the stored state: nothing the caller lacked permission for changed."; }
    t.reporter = violated ? `Report ${c.cls} on ${c.req.split(" ").slice(0, 2).join(" ")} with request, response and state diff; retest after the fix.` : "Nothing reported.";
    return { verdict: violated ? "reported" : "no finding", t };
  }
  function evaluate(rel) {
    return CASES.map((c) => { const d = debate(c, rel), vul = GOLD[c.id];
      const outcome = vul ? (d.verdict === "reported" ? "confirmed" : d.verdict === "dismissed" ? "argued away" : "missed") : d.verdict === "reported" ? "false report" : d.verdict === "not tested" ? "not tested" : "correctly clear";
      return { c, vul, ...d, outcome }; });
  }
  const RESULTS = Object.fromEntries(Object.entries(RELEASES).map(([n, r]) => [n, evaluate(r)]));
  const CLASSES = ["BOLA", "Mass assignment", "Workflow skip", "JWT trust"];
  const tally = (rows) => { const o = {}; CLASSES.forEach((k) => (o[k] = { planted: 0, safe: 0, confirmed: 0, missed: 0, "argued away": 0, "false report": 0 })); rows.forEach((r) => { const x = o[r.c.cls]; r.vul ? x.planted++ : x.safe++; if (x[r.outcome] !== undefined) x[r.outcome]++; }); return o; };

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  let cur = Object.keys(RELEASES)[1];
  const PILL = { confirmed: "good", "correctly clear": "good", "not tested": "info", missed: "warn", "argued away": "bad", "false report": "bad" };
  function render() {
    const names = Object.keys(RELEASES), rows = RESULTS[cur], T = tally(rows), base = cur !== names[0] ? tally(RESULTS[names[0]]) : null;
    const sum = (k) => CLASSES.reduce((a, c) => a + T[c][k], 0), bsum = (k) => CLASSES.reduce((a, c) => a + base[c][k], 0);
    const delta = (k) => (base ? (() => { const d = sum(k) - bsum(k); return d ? ` <small>${d > 0 ? "+" : ""}${d} vs release 1</small>` : ""; })() : "");
    $("vn-out").innerHTML = `<div class="grid3"><div class="card"><div class="label">Planted flaws confirmed</div><div class="stat">${sum("confirmed")}/${sum("planted")}${delta("confirmed")}</div><div class="note">${sum("missed")} missed</div></div>
      <div class="card"><div class="label">Argued away by mistake</div><div class="stat" style="color:${sum("argued away") ? "var(--bad)" : "var(--good)"}">${sum("argued away")}${delta("argued away")}</div><div class="note">Real flaws the defender explained away.</div></div>
      <div class="card"><div class="label">False reports</div><div class="stat" style="color:${sum("false report") ? "var(--bad)" : "var(--good)"}">${sum("false report")}${delta("false report")}</div><div class="note">Out of ${sum("safe")} safe look-alikes.</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Flaw class</th><th>Planted</th><th>Safe look-alikes</th><th>Confirmed</th><th>Missed</th><th>Argued away</th><th>False reports</th></tr>${CLASSES.map((k) => { const x = T[k], b = base && base[k]; const cell = (f, cls) => `<td><span class="pill ${x[f] ? cls : "good"}">${x[f]}</span>${b && b[f] !== x[f] ? ` <span class="note small">was ${b[f]}</span>` : ""}</td>`;
        return `<tr><td><b>${k}</b></td><td>${x.planted}</td><td>${x.safe}</td><td>${x.confirmed}${b && b.confirmed !== x.confirmed ? ` <span class="note small">was ${b.confirmed}</span>` : ""}</td>${cell("missed", "warn")}${cell("argued away", "bad")}${cell("false report", "bad")}</tr>`; }).join("")}</table></div>
      <div class="label" style="margin-top:16px">Every case, with the debate record</div>${rows.map((r, i) => { const b = base && RESULTS[names[0]][i];
        return `<details class="case ${PILL[r.outcome] === "bad" ? "fail" : ""}" style="margin:6px 0"><summary><span class="mono small">${r.c.id}</span> <span class="pill info">${r.c.api}</span> ${esc(r.c.title)} <span class="note small">· ${r.c.cls} · ${r.vul ? "flaw planted" : "safe look-alike"}</span> <span class="pill ${PILL[r.outcome]}">${r.outcome}</span>${b && b.outcome !== r.outcome ? ` <span class="note small">was ${b.outcome}</span>` : ""}</summary>
          <div class="small" style="margin-top:8px"><div class="mono" style="margin-bottom:6px">${esc(r.c.req)}</div>${["attacker", "defender", "judge", "reporter"].filter((k) => r.t[k]).map((k) => `<div style="margin:4px 0"><b>${k[0].toUpperCase() + k.slice(1)}:</b> ${esc(r.t[k])}</div>`).join("")}<div class="note">Oracle (state check on fresh data): ${r.vul ? "the business rule is broken" : "the business rule holds"}.</div></div></details>`; }).join("")}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const tabs = $("vn-rel"), names = Object.keys(RELEASES);
    const drawTabs = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join(""); tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; drawTabs(); render(); })); };
    $("vn-cfg").innerHTML = names.map((n) => { const r = RELEASES[n]; return `<div class="small" style="margin:4px 0"><b>${esc(n)}</b>: attacker tactics ${r.playbook.map((p) => `<code>${p}</code>`).join(" ")} · defender accepts ${r.defender === "active-delegation" ? "only delegations that are still valid" : "any delegation on record"} · judge reads ${r.judge === "response" ? "the response body" : "the stored state"}</div>`; }).join("");
    drawTabs(); render();
  });
})();
