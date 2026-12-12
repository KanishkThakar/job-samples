/* Docs drift check (demo). Two versions of a small synthetic API spec with planted changes (a renamed field, a new
   required header, a removed endpoint, a new endpoint, a new status value), a docs set with reference pages, guides,
   webhooks, a changelog and llms.txt, a diff that works out which pages and examples each change should update, and a
   checker that re-reads any release's docs for stale pages, wrong examples and the Ask AI answers an agent would get
   from llms.txt. The API, ids and URLs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const clone = (x) => JSON.parse(JSON.stringify(x));
  // ---- the spec, a cut-down OpenAPI shape: params, body fields, response fields ----
  const f = (type, required, extra) => ({ type, required: !!required, ...(extra || {}) });
  const STATUS = ["draft", "open", "paid", "void"];
  const INV = { id: f("string"), customer_id: f("string"), amount: f("integer"), currency: f("string"), due_date: f("string"), status: f("string", 0, { enum: STATUS }) };
  const V1 = { version: "1.4.0", paths: {
    "POST /invoices": { params: [], body: { customer_id: f("string", 1), amount: f("integer", 1), currency: f("string", 1), due_date: f("string") }, response: INV },
    "GET /invoices/{id}": { params: [{ name: "id", in: "path", required: true }], body: {}, response: INV },
    "GET /invoices": { params: [{ name: "status", in: "query" }, { name: "limit", in: "query" }], body: {}, response: INV },
    "POST /payments": { params: [], body: { invoice_id: f("string", 1), amount: f("integer", 1), method: f("string", 1) }, response: { id: f("string"), invoice_id: f("string"), amount: f("integer"), method: f("string") } },
    "GET /customers/{id}/balance": { params: [{ name: "id", in: "path", required: true }], body: {}, response: { customer_id: f("string"), balance: f("integer") } },
  }, events: { "event invoice.paid": { invoice_id: f("string"), customer_id: f("string"), amount: f("integer"), paid_at: f("string") } } };
  const V2 = clone(V1); V2.version = "2.0.0";
  ["POST /invoices", "GET /invoices/{id}", "GET /invoices"].forEach((e) => { const P = V2.paths[e];
    ["body", "response"].forEach((k) => { if (P[k].customer_id) { P[k] = Object.fromEntries(Object.entries(P[k]).map(([n, v]) => [n === "customer_id" ? "account_id" : n, v])); } });
    P.response.status.enum = ["draft", "open", "partially_paid", "paid", "void"]; });
  V2.paths["POST /payments"].params.push({ name: "Idempotency-Key", in: "header", required: true });
  delete V2.paths["GET /customers/{id}/balance"];
  V2.paths["GET /accounts/{id}/balance"] = { params: [{ name: "id", in: "path", required: true }], body: {}, response: { account_id: f("string"), balance: f("integer") } };
  // ---- diff: works out the changes from the two specs ----
  function diff(A, B) {
    const C = [];
    for (const e of Object.keys(A.paths)) if (!B.paths[e]) C.push({ kind: "removed endpoint", e, key: e.split(" ")[1] });
    for (const e of Object.keys(B.paths)) if (!A.paths[e]) C.push({ kind: "new endpoint", e, key: e.split(" ")[1] });
    for (const e of Object.keys(A.paths)) { const a = A.paths[e], b = B.paths[e]; if (!b) continue;
      b.params.filter((p) => p.required && !a.params.some((q) => q.name === p.name)).forEach((p) => C.push({ kind: "new required parameter", e, name: p.name, where: p.in, key: p.name }));
      for (const part of ["body", "response"]) {
        const gone = Object.keys(a[part]).filter((k) => !b[part][k]), added = Object.keys(b[part]).filter((k) => !a[part][k]);
        if (gone.length === 1 && added.length === 1 && a[part][gone[0]].type === b[part][added[0]].type) {
          const r = C.find((c) => c.kind === "renamed field" && c.e === e && c.from === gone[0] && c.to === added[0]);
          if (r) r.part += " and " + part; else C.push({ kind: "renamed field", e, part, from: gone[0], to: added[0], key: added[0] });
        }
        else { gone.forEach((k) => C.push({ kind: "removed field", e, part, from: k, key: k })); added.forEach((k) => C.push({ kind: "new field", e, part, to: k, key: k })); }
        Object.keys(b[part]).forEach((k) => { const old = a[part][k] || a[part][gone[0]]; const ne = (b[part][k].enum || []).filter((v) => old && old.enum && !old.enum.includes(v)); if (ne.length && part === "response") C.push({ kind: "new enum value", e, field: k, values: ne, old: old.enum, key: ne[0] }); });
      } }
    return C;
  }
  const CHANGES = diff(V1, V2);
  // ---- the docs set as it stood for v1 ----
  const B = (ref, text) => ({ ref, text });
  const DOCS = {
    "quickstart": { title: "Quickstart", blocks: [
      B("POST /invoices", `Create your first invoice:\ncurl -X POST https://api.ledgerly.example/v1/invoices -H "Authorization: Bearer sk_test_9xx" -d '{"customer_id": "cus_9001", "amount": 5000, "currency": "INR"}'`),
      B("POST /payments", `Record a payment against it:\ncurl -X POST https://api.ledgerly.example/v1/payments -H "Authorization: Bearer sk_test_9xx" -d '{"invoice_id": "inv_9001", "amount": 5000, "method": "upi"}'`)] },
    "ref-create-invoice": { title: "Create an invoice", blocks: [B("POST /invoices", `Body: customer_id (string, required), amount (integer in paise, required), currency (string, required), due_date (optional).\nExample: {"customer_id": "cus_9001", "amount": 5000, "currency": "INR", "due_date": "2027-01-31"}`)] },
    "ref-get-invoice": { title: "Retrieve an invoice", blocks: [B("GET /invoices/{id}", `Returns one invoice. status is one of draft, open, paid, void.\nExample response: {"id": "inv_9001", "customer_id": "cus_9001", "amount": 5000, "status": "open"}`)] },
    "ref-create-payment": { title: "Record a payment", blocks: [B("POST /payments", `Headers: Authorization.\nBody: invoice_id, amount, method (all required).\nExample: {"invoice_id": "inv_9001", "amount": 5000, "method": "upi"}`)] },
    "ref-customer-balance": { title: "Customer balance", blocks: [B("GET /customers/{id}/balance", `Returns the open balance for a customer.\nExample response: {"customer_id": "cus_9001", "balance": 12000}`)] },
    "guide-reconcile": { title: "Guide: reconcile payments", blocks: [B("GET /invoices", "List paid invoices with GET /invoices?status=paid. An invoice can be draft, open, paid or void."), B("GET /customers/{id}/balance", "Then compare totals with GET /customers/{id}/balance for each customer.")] },
    "webhooks": { title: "Webhooks", blocks: [B("event invoice.paid", `invoice.paid payload: {"invoice_id": "inv_9001", "customer_id": "cus_9001", "amount": 5000, "paid_at": "2027-01-05T10:00:00Z"}`)] },
    "llms.txt": { title: "llms.txt", blocks: [
      B("POST /invoices", "POST /invoices: Create an invoice. Required body: customer_id, amount, currency."),
      B("POST /payments", "POST /payments: Record a payment. Required body: invoice_id, amount, method. Required headers: none."),
      B("GET /invoices/{id}", "GET /invoices/{id}: Retrieve an invoice. Status values: draft, open, paid, void."),
      B("GET /customers/{id}/balance", "GET /customers/{id}/balance: Open balance for a customer."),
      B("event invoice.paid", "Webhook invoice.paid: fields invoice_id, customer_id, amount, paid_at.")] },
    "changelog": { title: "Changelog", blocks: [B("changelog", "1.4.0: added due_date to POST /invoices.")] },
  };
  // ---- the drift detector: reads a docs set against a spec and its change list ----
  const has = (text, tok) => new RegExp("(^|[^A-Za-z0-9_])" + tok.replace(/[{}/.?-]/g, (c) => "\\" + c) + "($|[^A-Za-z0-9_])").test(text);
  function detect(docs, spec, changes) {
    const out = [];
    for (const [pid, page] of Object.entries(docs)) {
      if (!page) continue;
      page.blocks.forEach((b, bi) => {
        const add = (kind, msg, ch) => out.push({ pid, bi, kind, msg, ch });
        if (b.ref === "changelog") return;
        const ep = spec.paths[b.ref], ev = spec.events[b.ref];
        changes.forEach((c) => {
          if (c.kind === "removed endpoint" && b.ref === c.e && !/\bremoved\b/i.test(b.text)) add("stale", `documents ${c.e}, which no longer exists`, c);
          if (c.e !== b.ref) return;
          if (c.kind === "renamed field" && has(b.text, c.from)) add("stale", `uses ${c.from}; the ${c.part} field is now ${c.to}`, c);
          if (c.kind === "new required parameter" && !has(b.text, c.name)) add("stale", `does not mention the required ${c.where} ${c.name}`, c);
          if (c.kind === "new enum value" && c.old.filter((v) => has(b.text, v)).length >= 3 && !c.values.every((v) => has(b.text, v))) add("stale", `lists ${c.field} values without ${c.values.join(", ")}`, c);
        });
        if (ep || ev) {
          const known = new Set(ev ? Object.keys(ev) : [...Object.keys(ep.body), ...Object.keys(ep.response)]);
          const renamedFrom = new Set(changes.filter((c) => c.kind === "renamed field" && c.e === b.ref).map((c) => c.from));
          [...b.text.matchAll(/"([a-z_]+)":/g)].map((m) => m[1]).filter((k, i, a) => a.indexOf(k) === i && !known.has(k) && !renamedFrom.has(k)).forEach((k) => add("wrong", `example uses ${k}, which ${b.ref} does not have in ${spec.version}`));
        }
      });
    }
    // changelog must name every change for the new version
    const cl = docs.changelog ? docs.changelog.blocks.map((b) => b.text).join("\n") : "";
    const entry = cl.split(/\n(?=\d+\.\d+\.\d+:)/).find((s) => s.startsWith(spec.version + ":")) || "";
    const missing = [...new Set(changes.map((c) => c.key))].filter((k) => !has(entry, k));
    if (missing.length) out.push({ pid: "changelog", bi: 0, kind: "stale", msg: entry ? `the ${spec.version} entry does not mention ${missing.join(", ")}` : `has no ${spec.version} entry (should mention ${missing.join(", ")})` });
    // every endpoint and event in the spec needs at least one page
    const refs = new Set(Object.values(docs).filter(Boolean).flatMap((p) => p.blocks.map((b) => b.ref)));
    Object.keys(spec.paths).filter((e) => !refs.has(e)).forEach((e) => out.push({ pid: "(none)", bi: -1, kind: "undocumented", msg: `${e} has no page` }));
    return out;
  }
  const GOLD = detect(DOCS, V2, CHANGES);
  // ---- Ask AI as an agent would see it: answers read only from llms.txt ----
  const list = (s) => (s || "").split(/,\s*/).map((x) => x.trim()).filter((x) => x && x !== "none");
  const QS = [
    { id: "A1", q: "Which body fields are required to create an invoice?", gold: () => Object.entries(V2.paths["POST /invoices"].body).filter(([, v]) => v.required).map(([k]) => k), read: (t) => list((t.match(/POST \/invoices:[^\n]*Required body: ([^.\n]*)/) || [])[1]) },
    { id: "A2", q: "Which headers must I send with POST /payments?", gold: () => V2.paths["POST /payments"].params.filter((p) => p.in === "header" && p.required).map((p) => p.name), read: (t) => list((t.match(/POST \/payments:[^\n]*Required headers: ([^.\n]*)/) || [])[1]) },
    { id: "A3", q: "How do I get a customer's balance?", gold: () => Object.keys(V2.paths).filter((e) => /\/balance$/.test(e)), read: (t) => [...t.matchAll(/^(GET \S+\/balance):/gm)].map((m) => m[1]) },
    { id: "A4", q: "What statuses can an invoice have?", gold: () => V2.paths["GET /invoices/{id}"].response.status.enum, read: (t) => list((t.match(/Status values: ([^.\n]*)/) || [])[1]) },
    { id: "A5", q: "Which field in the invoice.paid webhook identifies the customer?", gold: () => Object.keys(V2.events["event invoice.paid"]).filter((k) => /customer|account/.test(k)), read: (t) => list((t.match(/Webhook invoice\.paid: fields ([^.\n]*)/) || [])[1]).filter((k) => /customer|account/.test(k)) },
  ];
  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  // ---- releases are patches: pages rewritten, pages deleted; everything else keeps its v1 text ----
  const apply = (patch) => { const d = clone(DOCS); Object.entries(patch.updated || {}).forEach(([k, v]) => (d[k] = v)); (patch.deleted || []).forEach((k) => (d[k] = null)); return d; };
  const REF_FIXES = {
    "ref-create-invoice": { title: "Create an invoice", blocks: [B("POST /invoices", `Body: account_id (string, required), amount (integer in paise, required), currency (string, required), due_date (optional).\nExample: {"account_id": "acc_9001", "amount": 5000, "currency": "INR", "due_date": "2027-01-31"}`)] },
    "ref-get-invoice": { title: "Retrieve an invoice", blocks: [B("GET /invoices/{id}", `Returns one invoice. status is one of draft, open, partially_paid, paid, void.\nExample response: {"id": "inv_9001", "account_id": "acc_9001", "amount": 5000, "status": "open"}`)] },
    "ref-create-payment": { title: "Record a payment", blocks: [B("POST /payments", `Headers: Authorization, Idempotency-Key (required, any unique string per payment).\nBody: invoice_id, amount, method (all required).\nExample: {"invoice_id": "inv_9001", "amount": 5000, "method": "upi"}`)] },
  };
  const RELEASES = {
    "Docs sync v1 (synthetic)": { updated: REF_FIXES, deleted: ["ref-customer-balance"] },
    "Docs sync v2 (synthetic)": { updated: { ...REF_FIXES,
      "ref-account-balance": { title: "Account balance", blocks: [B("GET /accounts/{id}/balance", `Returns the open balance for an account.\nExample response: {"account_id": "acc_9001", "balance": 12000}`)] },
      "quickstart": { title: "Quickstart", blocks: [B("POST /invoices", `Create your first invoice:\ncurl -X POST https://api.ledgerly.example/v1/invoices -H "Authorization: Bearer sk_test_9xx" -d '{"account_id": "acc_9001", "amount": 5000, "currency": "INR"}'`), DOCS.quickstart.blocks[1]] },
      "guide-reconcile": { title: "Guide: reconcile payments", blocks: [B("GET /invoices", "List paid invoices with GET /invoices?status=paid. An invoice can be draft, open, partially_paid, paid or void."), B("GET /accounts/{id}/balance", "Then compare totals with GET /accounts/{id}/balance for each account.")] },
      "webhooks": { title: "Webhooks", blocks: [B("event invoice.paid", `invoice.paid payload: {"invoice_id": "inv_9001", "account_id": "acc_9001", "amount": 5000, "paid_at": "2027-01-05T10:00:00Z"}`)] },
      "llms.txt": { title: "llms.txt", blocks: [
        B("POST /invoices", "POST /invoices: Create an invoice. Required body: account_id, amount, currency."),
        B("POST /payments", "POST /payments: Record a payment. Required body: invoice_id, amount, method. Required headers: Idempotency-Key."),
        B("GET /invoices/{id}", "GET /invoices/{id}: Retrieve an invoice. Status values: draft, open, partially_paid, paid, void."),
        B("GET /accounts/{id}/balance", "GET /accounts/{id}/balance: Open balance for an account."),
        B("event invoice.paid", "Webhook invoice.paid: fields invoice_id, account_id, amount, paid_at.")] },
      "changelog": { title: "Changelog", blocks: [B("changelog", "2.0.0: customer_id is now account_id on invoices. POST /payments needs an Idempotency-Key header. /customers/{id}/balance is removed; use /accounts/{id}/balance. New invoice status partially_paid.\n1.4.0: added due_date to POST /invoices.")] } },
      deleted: ["ref-customer-balance"] },
  };
  // ---- render ----
  const key = (x) => `${x.pid}#${x.bi}|${x.msg}`;
  function render(patch) {
    const docs = apply(patch), now = detect(docs, V2, CHANGES), goldKeys = new Set(GOLD.map(key)), nowKeys = new Set(now.map(key));
    const fixed = GOLD.filter((g) => !nowKeys.has(key(g))), still = now.filter((x) => goldKeys.has(key(x))), fresh = now.filter((x) => !goldKeys.has(key(x)));
    const llms = docs["llms.txt"] ? docs["llms.txt"].blocks.map((b) => b.text).join("\n") : "";
    const ans = QS.map((q) => { const g = q.gold(), r = q.read(llms); return { q, g, r, ok: sameSet(g, r) }; });
    const stalePages = [...new Set(now.filter((x) => x.kind !== "undocumented").map((x) => x.pid))];
    const card = (label, v, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat"${bad !== undefined ? ` style="color:${bad ? "var(--bad)" : "var(--good)"}"` : ""}>${v}</div><div class="note">${note}</div></div>`;
    const pages = [...new Set([...Object.keys(DOCS), ...Object.keys(docs)])];
    const rowFor = (pid) => { const d = docs[pid], g = GOLD.filter((x) => x.pid === pid), n = now.filter((x) => x.pid === pid);
      const st = d === null ? (g.length ? '<span class="pill good">deleted</span>' : '<span class="pill bad">deleted</span>') : n.some((x) => !goldKeys.has(key(x))) ? '<span class="pill bad">newly wrong</span>' : n.length ? '<span class="pill bad">still stale</span>' : g.length ? '<span class="pill good">updated</span>' : DOCS[pid] ? '<span class="pill info">no change needed</span>' : '<span class="pill good">new page</span>';
      return `<tr><td class="mono small">${esc(pid)}</td><td>${st}</td><td class="mono">${g.length}</td><td class="small">${n.map((x) => `<div><span class="pill ${x.kind === "wrong" ? "bad" : "warn"}">${x.kind}</span> ${esc(x.msg)}</div>`).join("")}</td></tr>`; };
    document.getElementById("tn-out").innerHTML = `<div class="grid3" style="margin-top:14px">
      ${card("Planted drift fixed", `${fixed.length}/${GOLD.length}`, "Stale blocks, missing pages and changelog gaps the v2 spec creates.")}
      ${card("Stale or wrong pages left", stalePages.length, `${still.length} old problem${still.length === 1 ? "" : "s"} left, ${fresh.length} new one${fresh.length === 1 ? "" : "s"} introduced.`, stalePages.length)}
      ${card("Ask AI answers right", `${ans.filter((a) => a.ok).length}/${QS.length}`, "Read only from this release's llms.txt.", ans.some((a) => !a.ok))}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Page</th><th>After this release</th><th>Problems the spec change created</th><th>Problems left</th></tr>${pages.map(rowFor).join("")}${now.filter((x) => x.kind === "undocumented").map((x) => `<tr><td class="note small">(missing page)</td><td><span class="pill bad">undocumented</span></td><td></td><td class="small">${esc(x.msg)}</td></tr>`).join("")}</table></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Ask AI question</th><th>From the v2 spec</th><th>From this llms.txt</th><th></th></tr>${ans.map((a) => `<tr><td>${esc(a.q.q)}</td><td class="mono small">${esc(a.g.join(", "))}</td><td class="mono small">${esc(a.r.join(", ") || "(nothing)")}</td><td>${a.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'}</td></tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const groups = []; CHANGES.forEach((c) => { const g = groups.find((x) => x.kind === c.kind && x.key === c.key); if (g) g.cs.push(c); else groups.push({ kind: c.kind, key: c.key, cs: [c] }); });
    const what = (c) => c.kind === "renamed field" ? `${c.from} → ${c.to}` : c.kind === "new required parameter" ? `${c.name} (${c.where})` : c.kind === "new enum value" ? `${c.field}: ${c.values.join(", ")}` : c.key;
    document.getElementById("tn-diff").innerHTML = `<div class="tablewrap"><table><tr><th>Change found by the diff (${V1.version} → ${V2.version})</th><th>Where</th><th>Pages it makes stale</th></tr>${groups.map((g) => `<tr><td><span class="pill info">${g.kind}</span> ${esc(what(g.cs[0]))}</td><td class="mono small">${g.cs.map((c) => esc(c.e) + (c.part ? ` <span class="note">(${c.part})</span>` : "")).join("<br>")}</td><td class="mono small">${esc([...new Set(GOLD.filter((x) => g.cs.includes(x.ch)).map((x) => x.pid))].join(", ") || "none directly")}</td></tr>`).join("")}</table></div>
      <p class="small" style="margin-top:8px">The detector also requires a changelog entry for ${V2.version} that names every change, a page for every endpoint, and JSON examples that only use fields the endpoint has. On the v1 docs it finds ${GOLD.length} problems.</p>
      <div class="grid2" style="margin-top:10px">${Object.entries(DOCS).map(([id, p]) => `<div class="case"><div class="meta mono">${esc(id)} · ${esc(p.title)}</div>${p.blocks.map((b) => `<div class="small"><span class="pill info">${esc(b.ref)}</span><pre style="white-space:pre-wrap;margin:6px 0;font-size:12px">${esc(b.text)}</pre></div>`).join("")}</div>`).join("")}</div>`;
    const tabs = document.getElementById("tn-tabs"), ta = document.getElementById("tn-ta"); const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const go = () => { let p; try { p = JSON.parse(ta.value); } catch (e) { document.getElementById("tn-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; } render(p); };
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); go(); })); };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); go();
    document.getElementById("tn-go").onclick = go;
  });
})();
