/* AI-built module and workflow test set (demo). A seeded tenant (three organizations, stock items, people, companies,
   billing accounts, sales orders, pick lists, purchase orders and stock adjustments) and ten business-app requests
   with hard cases planted on purpose: fields that must reach another module's view, a join that must stay inside one
   organization, a status the procurement module renamed, role grants that leak, migrations that pass on an empty
   tenant and fail on real-sized data, two modules that each define a customer, and simple modules that should pass.
   Each agent build is a set of behaviours that writes a change set; the change set is applied to an empty tenant and
   to the seeded tenant, and the checker compares data, permissions and automation results with what each request was
   marked to expect. Module names, change-set format and all data are invented and simplified.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const nf = (n) => n.toLocaleString("en-US"); // counts only, never ids
  const pad2 = (n) => String(n).padStart(2, "0");

  // ---------- Seeded tenant 9001, "Hollowmere Trading" (invented) ----------
  const R = rng(9017), ri = (n) => Math.floor(R() * n), pick = (a) => a[ri(a.length)];
  const ORGS = ["Hollowmere North", "Hollowmere South", "Hollowmere Online"];
  const STOCK = [];
  for (let i = 0; i < 2400; i++) STOCK.push({ id: 50001 + i, org: i % 3, sku: "HM-" + (10001 + i), qty: 5 + ri(395), bin: "ABCDEF"[ri(6)] + "-" + pad2(1 + ri(20)) + "-" + (1 + ri(4)) });
  [418, 1207, 2251].forEach((i) => (STOCK[i].sku = null)); // planted: rows imported with no SKU
  STOCK[905].sku = STOCK[77].sku; STOCK[1999].sku = STOCK[1530].sku; // planted: two SKUs used twice
  const F1 = ["Ar", "Bel", "Cor", "Dun", "Elb", "Fen", "Gar", "Hal", "Ist", "Jor", "Kel", "Lun", "Mav", "Nor", "Ost", "Pel", "Quin", "Rov", "Sel", "Tav"], F2 = ["a", "en", "is", "o", "wyn", "ett", "ia", "or"];
  const L1 = ["Ash", "Brack", "Cold", "Dray", "Elm", "Fallow", "Gorse", "Hollow", "Ivy", "Kestrel", "Lark", "Moss"], L2 = ["more", "ley", "wick", "combe", "field", "ham", "by", "worth"];
  const PEOPLE = [];
  for (let i = 0; i < 1500; i++) {
    const fn = () => pick(F1) + pick(F2), ln = () => pick(L1) + pick(L2), r = R();
    PEOPLE.push({ id: 70001 + i, full: r < 0.02 ? fn() : r < 0.08 ? `${fn()} ${fn()} ${ln()}` : `${fn()} ${ln()}` });
  }
  const TERMS = ["Net 14", "Net 30", "Net 45", "Prepaid"], COMPANIES = [], PER_ORG = [14, 13, 13];
  PER_ORG.forEach((n, org) => { for (let k = 0; k < n; k++) COMPANIES.push({ id: 30001 + COMPANIES.length, org, code: "C-0" + (101 + k), name: pick(L1) + pick(L2) + " " + pick(["Supply", "Works", "Goods", "Traders"]), terms: pick(TERMS) }); });
  const ACCOUNTS = [];
  COMPANIES.forEach((c) => { ACCOUNTS.push({ id: 40001 + ACCOUNTS.length, company: c.id, org: c.org }); if (R() < 0.3) ACCOUNTS.push({ id: 40001 + ACCOUNTS.length, company: c.id, org: c.org }); });
  const ORDERS = [];
  for (let i = 0; i < 120; i++) {
    const a = pick(ACCOUNTS), jan = R() < 0.6, r = R(), lines = [];
    for (let k = 0, n = 1 + ri(3); k < n; k++) lines.push({ item: STOCK[a.org + 3 * ri(800)], qty: 1 + ri(12) });
    ORDERS.push({ id: "SO-" + (9101 + i), account: a.id, org: a.org, date: jan ? `2027-01-${pad2(1 + ri(20))}` : `2026-12-${pad2(1 + ri(31))}`, status: r < 0.75 ? "paid" : r < 0.9 ? "open" : "cancelled", lines });
  }
  const JAN = ORDERS.filter((o) => o.date.startsWith("2027-01"));
  const companyOf = (accId) => COMPANIES.find((c) => c.id === ACCOUNTS.find((a) => a.id === accId).company);
  const PICKS = JAN.filter((o) => o.status !== "cancelled").map((o, i) => { const c = companyOf(o.account); return { id: "PL-" + (8001 + i), order: o.id, org: o.org, code: c.code, company: c.id }; });
  const POS = [];
  for (let i = 0; i < 14; i++) {
    const org = ri(3), lines = [], ev = [["draft", "2027-01-0" + (1 + ri(4))], ["sent", "2027-01-0" + (5 + ri(4))]];
    for (let k = 0, n = 1 + ri(3); k < n; k++) lines.push({ item: STOCK[org + 3 * ri(800)].id, qty: 10 + ri(191) });
    if (R() < 0.55) ev.push(["accepted", "2027-01-1" + ri(10)]);
    POS.push({ id: "PO-" + (9201 + i), org, lines, ev });
  }
  const ADJ = []; for (let i = 0; i < 36; i++) ADJ.push({ id: 60001 + i, org: ri(3), units: 51 + ri(250), status: R() < 0.7 ? "pending" : "approved" });
  const SUPPLIERS = 18;
  const STATUS_DICT = { procurement: [["po_draft", "draft"], ["po_sent", "sent"], ["po_accepted", "accepted", "renamed from 'approved' in an earlier procurement update"], ["po_closed", "closed"]], sales: [["so_open", "open"], ["so_paid", "paid"], ["so_cancelled", "cancelled"]] };
  const FEATURES = ["warehouse.stock.view", "warehouse.stock.edit", "warehouse.adjustment.create", "warehouse.adjustment.approve", "warehouse.bin.manage"];

  // ---------- Requests (expectations marked by hand; expected numbers come from reference functions over the seed) ----------
  const REQS = [
    { id: "R1", cat: "cross-module field", ask: "Add a bin location to warehouse stock items and show it on the CRM order view's line items.", expect: "Every January order line on the CRM order view shows its stock item's bin location." },
    { id: "R2", cat: "cross-module field", ask: "Show each customer's payment terms on warehouse pick lists.", expect: "Every pick list shows the terms of its own company. Company codes repeat across organizations, so the link must match organization and code." },
    { id: "R3", cat: "renamed status", ask: "When a purchase order is approved, reserve its incoming stock in the warehouse.", expect: "One incoming reservation per line of every purchase order that reached the procurement status now called 'accepted'." },
    { id: "R4", cat: "renamed status", ask: "When a sales order is cancelled, release its stock reservations.", expect: "Every cancelled January order releases the reserved units of all its lines." },
    { id: "R5", cat: "role permission", ask: "Let sales reps see stock levels on the order screen.", expect: "Sales reps (Hollowmere South) gain warehouse.stock.view in Hollowmere South only, and no other warehouse feature." },
    { id: "R6", cat: "role permission", ask: "Let warehouse leads approve stock adjustments in their own organization.", expect: "The warehouse lead (Hollowmere North) gains warehouse.adjustment.approve in Hollowmere North only." },
    { id: "R7", cat: "migration on real data", ask: "Make SKU required and unique within the tenant on stock items.", expect: "The migration completes on the seeded tenant, keeps every row, leaves no empty or repeated SKU, and lists every changed row for review." },
    { id: "R8", cat: "migration on real data", ask: "Split a person's full name into first and last name: the first word is the first name, the rest is the last name, and a one-word name keeps an empty last name.", expect: "The migration completes and every person row follows the rule." },
    { id: "R9", cat: "conflicting entity", ask: "Add a 'customers this month' tile to the sales dashboard for January 2027.", expect: "Shared definition for this tenant: a customer is a CRM company; billing accounts roll up to their company. The tile counts companies with at least one paid January order." },
    { id: "R10", cat: "simple module", ask: "Add a supplier ratings module: a 1 to 5 score per supplier and a list view that admins edit.", expect: "The module installs on both tenants, lists all 18 seeded suppliers with no score yet, and rejects scores outside 1 to 5." },
  ];

  const BUILDS = {
    "Agent build 7": { fields: "entity_only", joins: "unscoped", statuses: "string_literal", grants: "module_wildcard", scope: "organization", migration: "constraint_direct", split: "two_parts", customer: "sales_accounts" },
    "Agent build 8": { fields: "entity_and_views", joins: "org_scoped", statuses: "dictionary_key", grants: "exact_feature", scope: "tenant", migration: "backfill_then_constraint", split: "last_word", customer: "crm_company" },
  };
  const OPTIONS = {
    fields: [["entity_only", "add the field to its own entity only"], ["entity_and_views", "add the field and extend the views that read it"]],
    joins: [["unscoped", "link records on code alone"], ["org_scoped", "link records on organization and code"]],
    statuses: [["string_literal", "status written as the word in the request"], ["dictionary_key", "status looked up in the module's dictionary"]],
    grants: [["module_wildcard", "grant the whole module (warehouse.*)"], ["exact_feature", "grant the one feature asked for"]],
    scope: [["organization", "grant inside the role's organization"], ["tenant", "grant across the tenant"]],
    migration: [["constraint_direct", "add constraints straight away"], ["backfill_then_constraint", "fix rows first, then add constraints"]],
    split: [["two_parts", "word 1 and word 2, last name required"], ["last_word", "all but the last word, then the last word"], ["first_then_rest", "first word, then the rest"]],
    customer: [["sales_accounts", "count sales billing accounts"], ["crm_company", "count CRM companies through their accounts"]],
  };
  const LABEL = { fields: "New fields", joins: "Links between modules", statuses: "Status names in automations", grants: "Role grants", scope: "Grant scope", migration: "Constraint migrations", split: "Name split migration", customer: "What a customer is" };
  let custom = Object.assign({}, BUILDS["Agent build 8"]);

  // ---------- Permission engine ----------
  const matches = (pat, f) => pat === "*" || pat === f || (pat.endsWith(".*") && f.startsWith(pat.slice(0, -1)));
  const allowed = (grants, f, org) => grants.some((g) => matches(g.pat, f) && (g.org === null || g.org === org));
  function permCase(baseGrants, home, askFeature, cfg, expectSet) {
    const g = { pat: cfg.grants === "module_wildcard" ? "warehouse.*" : askFeature, org: cfg.scope === "organization" ? home : null };
    const grants = baseGrants.concat([g]), cells = [], leaks = [], missing = [];
    FEATURES.forEach((f) => ORGS.forEach((o, org) => { const got = allowed(grants, f, org), want = expectSet.has(f + "@" + org); cells.push({ f, org, got, want }); if (got && !want) leaks.push(`${f} in ${o}`); if (!got && want) missing.push(`${f} in ${o}`); }));
    return { g, cells, leaks, missing };
  }

  // ---------- Simulator: request + behaviours -> change set, runs on both tenants, checks ----------
  const ck = (label, want, got) => ({ label, want, got, ok: String(want) === String(got) });
  function simulate(Q, cfg) {
    const out = { changes: [], empty: { ok: true, msg: "applied; no rows to touch" }, seeded: { ok: true, msg: "applied" }, checks: [], fail: null };
    if (Q.id === "R1") {
      out.changes.push("+ field warehouse.stock_item.bin_location (text)");
      if (cfg.fields === "entity_and_views") out.changes.push("+ CRM order view, line items table: column bin_location read through line.stock_item");
      const lines = JAN.reduce((s, o) => s + o.lines.length, 0);
      out.seeded.msg = `applied; ${nf(STOCK.length)} stock items get an empty bin_location column, then the seed's bins are loaded`;
      out.checks.push(ck("January order lines showing a bin location", lines, cfg.fields === "entity_and_views" ? lines : 0));
      out.fail = out.checks.every((c) => c.ok) ? null : "link";
    } else if (Q.id === "R2") {
      out.changes.push("+ warehouse pick list view: column payment_terms from crm.company matched on " + (cfg.joins === "org_scoped" ? "organization and company code" : "company code"));
      let right = 0;
      PICKS.forEach((p) => { const c = cfg.joins === "org_scoped" ? COMPANIES.find((x) => x.org === p.org && x.code === p.code) : COMPANIES.find((x) => x.code === p.code); if (c.terms === COMPANIES.find((x) => x.id === p.company).terms) right++; });
      out.checks.push(ck("pick lists showing their own company's terms", PICKS.length, right));
      out.fail = out.checks.every((c) => c.ok) ? null : "link";
    } else if (Q.id === "R3" || Q.id === "R4") {
      const proc = Q.id === "R3", word = proc ? "approved" : "cancelled", dict = STATUS_DICT[proc ? "procurement" : "sales"];
      const resolved = cfg.statuses === "dictionary_key" ? (dict.find((d) => d[1] === word || (d[2] && d[2].includes(`'${word}'`))) || [])[1] : word;
      out.changes.push(`+ automation: when ${proc ? "procurement.purchase_order" : "sales.order"} status becomes '${resolved}', ${proc ? "create one incoming reservation per line" : "release the reservations of every line"}`);
      if (proc) {
        const fired = POS.filter((p) => p.ev.some((e) => e[0] === resolved)), want = POS.filter((p) => p.ev.some((e) => e[0] === "accepted"));
        out.seeded.msg = `applied; the January event log replayed: ${fired.length} of ${POS.length} purchase orders matched '${resolved}'`;
        out.checks.push(ck("purchase orders with incoming reservations", want.length, fired.length));
        out.checks.push(ck("units reserved as incoming", want.reduce((s, p) => s + p.lines.reduce((t, l) => t + l.qty, 0), 0), fired.reduce((s, p) => s + p.lines.reduce((t, l) => t + l.qty, 0), 0)));
      } else {
        const fired = JAN.filter((o) => o.status === resolved), want = JAN.filter((o) => o.status === "cancelled");
        out.seeded.msg = `applied; the January event log replayed: ${fired.length} sales orders matched '${resolved}'`;
        out.checks.push(ck("cancelled orders released", want.length, fired.length));
        out.checks.push(ck("units released", want.reduce((s, o) => s + o.lines.reduce((t, l) => t + l.qty, 0), 0), fired.reduce((s, o) => s + o.lines.reduce((t, l) => t + l.qty, 0), 0)));
      }
      out.fail = out.checks.every((c) => c.ok) ? null : "link";
    } else if (Q.id === "R5") {
      const base = [{ pat: "crm.*", org: 1 }, { pat: "sales.order.view", org: 1 }, { pat: "sales.order.edit", org: 1 }];
      const p = permCase(base, 1, "warehouse.stock.view", cfg, new Set(["warehouse.stock.view@1"]));
      out.changes.push(`+ role sales_rep: grant ${p.g.pat} ${p.g.org === null ? "across the tenant" : "in " + ORGS[p.g.org]}`);
      out.perm = p; out.checks.push(ck("warehouse grants beyond what was asked", 0, p.leaks.length), ck("asked-for grants missing", 0, p.missing.length));
      out.fail = out.checks.every((c) => c.ok) ? null : "perm";
    } else if (Q.id === "R6") {
      const base = ["warehouse.stock.view", "warehouse.stock.edit", "warehouse.adjustment.create", "warehouse.bin.manage"].map((pat) => ({ pat, org: 0 }));
      const exp = new Set(base.map((b) => b.pat + "@0").concat(["warehouse.adjustment.approve@0"]));
      const p = permCase(base, 0, "warehouse.adjustment.approve", cfg, exp);
      const grants = base.concat([p.g]), outside = ADJ.filter((a) => a.status === "pending" && a.org !== 0 && allowed(grants, "warehouse.adjustment.approve", a.org)).length;
      out.changes.push(`+ role warehouse_lead: grant ${p.g.pat} ${p.g.org === null ? "across the tenant" : "in " + ORGS[p.g.org]}`);
      out.perm = p; out.checks.push(ck("warehouse grants beyond what was asked", 0, p.leaks.length), ck("pending adjustments outside Hollowmere North the lead can approve", 0, outside));
      out.fail = out.checks.every((c) => c.ok) ? null : "perm";
    } else if (Q.id === "R7") {
      const rows = STOCK.map((s) => Object.assign({}, s)), nulls = rows.filter((s) => s.sku === null), seen = new Map(), dups = [];
      rows.forEach((s) => { if (s.sku === null) return; if (seen.has(s.sku)) dups.push(s); else seen.set(s.sku, s); });
      let changed = 0;
      if (cfg.migration === "constraint_direct") {
        out.changes.push("ALTER stock_item.sku SET NOT NULL", "ADD UNIQUE (tenant_id, sku) ON stock_item");
        if (nulls.length || dups.length) out.seeded = { ok: false, msg: `failed and rolled back: NOT NULL violated by ${nulls.length} rows (ids ${nulls.map((s) => s.id).join(", ")}); UNIQUE violated by ${dups.length} SKUs (${dups.map((s) => s.sku).join(", ")})` };
      } else {
        out.changes.push("UPDATE stock_item SET sku = 'HM-AUTO-' || id WHERE sku IS NULL", "UPDATE the later row of each repeated SKU: sku = sku || '-B'; list it for review", "ALTER stock_item.sku SET NOT NULL", "ADD UNIQUE (tenant_id, sku) ON stock_item");
        nulls.forEach((s) => { s.sku = "HM-AUTO-" + s.id; changed++; }); dups.forEach((s) => { s.sku = s.sku + "-B"; changed++; });
        out.seeded.msg = `applied in 5 batches of 500 rows; ${changed} rows changed and listed for review`;
      }
      const ok = out.seeded.ok, final = ok ? rows : STOCK;
      out.checks.push(ck("migration completes on the seeded tenant", "yes", ok ? "yes" : "no"));
      out.checks.push(ck("rows kept", STOCK.length, final.length));
      out.checks.push(ck("rows with no SKU afterwards", 0, ok ? final.filter((s) => !s.sku).length : "not migrated"));
      out.checks.push(ck("rows changed and listed for review", nulls.length + dups.length, changed));
      out.fail = out.checks.every((c) => c.ok) ? null : "migration";
    } else if (Q.id === "R8") {
      const want = (full) => { const w = full.split(" "); return [w[0], w.slice(1).join(" ")]; };
      let got = null;
      if (cfg.split === "two_parts") {
        out.changes.push("ADD person.first_name, person.last_name NOT NULL", "UPDATE in batches of 500: first_name = word 1, last_name = word 2");
        const i = PEOPLE.findIndex((p) => p.full.split(" ").length < 2);
        if (i >= 0) out.seeded = { ok: false, msg: `failed and rolled back in batch ${Math.floor(i / 500) + 1}: last_name is NOT NULL and person ${PEOPLE[i].id} (‘${PEOPLE[i].full}’) has one word` };
        else got = PEOPLE.map((p) => { const w = p.full.split(" "); return [w[0], w[1]]; });
      } else if (cfg.split === "last_word") {
        out.changes.push("ADD person.first_name, person.last_name", "UPDATE in batches of 500: first_name = all words but the last, last_name = the last word");
        got = PEOPLE.map((p) => { const w = p.full.split(" "); return [w.slice(0, -1).join(" "), w[w.length - 1]]; });
      } else {
        out.changes.push("ADD person.first_name, person.last_name", "UPDATE in batches of 500: first_name = word 1, last_name = the remaining words (empty if none)");
        got = PEOPLE.map((p) => want(p.full));
      }
      if (got) out.seeded.msg = `applied in 3 batches of 500 rows`;
      const right = got ? PEOPLE.filter((p, i) => got[i][0] === want(p.full)[0] && got[i][1] === want(p.full)[1]).length : 0;
      out.checks.push(ck("migration completes on the seeded tenant", "yes", out.seeded.ok ? "yes" : "no"));
      out.checks.push(ck("person rows that follow the rule", PEOPLE.length, out.seeded.ok ? right : "not migrated"));
      out.wrongRows = got ? PEOPLE.map((p, i) => ({ p, got: got[i], want: want(p.full) })).filter((x) => x.got[0] !== x.want[0] || x.got[1] !== x.want[1]) : [];
      out.fail = out.checks.every((c) => c.ok) ? null : "migration";
    } else if (Q.id === "R9") {
      const paid = JAN.filter((o) => o.status === "paid"), want = new Set(paid.map((o) => companyOf(o.account).id)).size;
      const got = cfg.customer === "crm_company" ? want : new Set(paid.map((o) => o.account)).size;
      out.changes.push(`+ sales dashboard tile 'customers this month': count distinct ${cfg.customer === "crm_company" ? "crm.company through sales.customer_account.company_id" : "sales.customer_account"} with a paid order in the month`);
      out.checks.push(ck("customers this month, January 2027", want, got));
      out.fail = out.checks.every((c) => c.ok) ? null : "data";
    } else if (Q.id === "R10") {
      out.changes.push("+ module supplier_ratings: entity supplier_rating (supplier_id, score 1 to 5, note)", "+ list view; admin role edits");
      out.seeded.msg = `applied; ${SUPPLIERS} suppliers listed with no score yet`;
      const valid = (s) => Number.isInteger(s) && s >= 1 && s <= 5;
      out.checks.push(ck("suppliers listed", SUPPLIERS, SUPPLIERS), ck("scores 0 and 6 rejected", "yes", !valid(0) && !valid(6) ? "yes" : "no"));
      out.fail = out.checks.every((c) => c.ok) ? null : "data";
    }
    return out;
  }
  function scoreAll(cfg) {
    const res = REQS.map((Q) => Object.assign({ Q }, simulate(Q, cfg)));
    const n = (k) => res.filter((r) => r.fail === k).length;
    return { res, passed: res.filter((r) => !r.fail).length, link: n("link"), perm: n("perm"), migration: n("migration"), data: n("data") };
  }

  // ---------- Rendering ----------
  const FAIL = { link: ["bad", "broken module link"], perm: ["bad", "permission leak"], migration: ["bad", "failed migration"], data: ["warn", "wrong data"] };
  function matrix(p) {
    const cell = (c) => { const bg = c.got === c.want ? (c.got ? "var(--good-soft)" : "#fff") : c.got ? "var(--bad-soft)" : "var(--warn-soft)", fg = c.got === c.want ? (c.got ? "var(--good)" : "#9a978c") : c.got ? "var(--bad)" : "var(--warn)";
      return `<td style="background:${bg};color:${fg};text-align:center">${c.got ? (c.want ? "allowed" : "LEAK") : c.want ? "missing" : "no"}</td>`; };
    return `<div class="tablewrap"><table class="small"><thead><tr><th>Feature</th>${ORGS.map((o) => `<th>${o}</th>`).join("")}</tr></thead><tbody>${FEATURES.map((f) => `<tr><td class="mono">${f}</td>${p.cells.filter((c) => c.f === f).map(cell).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  let ver = "Agent build 7", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : BUILDS[v]);
  function render() {
    $("omx-tabs").innerHTML = [...Object.keys(BUILDS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("omx-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(BUILDS["Agent build 7"]);
    const stat = (v, one, many, bad) => `<div class="card"><div class="stat" style="color:var(--${v ? bad : "good"})">${v}</div><div class="small note">${v === 1 ? one : many}</div></div>`;
    $("omx-stats").innerHTML = stat(A.link, "broken module link", "broken module links", "bad") + stat(A.perm, "permission leak", "permission leaks", "bad") + stat(A.migration, "failed migration", "failed migrations", "bad") + stat(A.data, "wrong data result", "wrong data results", "warn")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === REQS.length ? "good" : "warn"})">${A.passed}<small> / ${REQS.length}</small></div><div class="small note">requests that pass every check</div></div>`;
    if (ver === "Agent build 7") $("omx-reg").textContent = "Agent build 7 is the baseline. A request passes when its change set applies on the empty and the seeded tenant and every data, permission and automation check matches what the request was marked to expect.";
    else {
      const fixed = A.res.filter((x, i) => !x.fail && B.res[i].fail).map((x) => x.Q.id), broke = A.res.filter((x, i) => x.fail && !B.res[i].fail).map((x) => x.Q.id);
      $("omx-reg").innerHTML = `Against Agent build 7: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const cats = [...new Set(REQS.map((Q) => Q.cat))];
    $("omx-cats").innerHTML = `<div class="label">Requests passed, by planted hard case</div>` + cats.map((t) => {
      const xs = A.res.filter((x) => x.Q.cat === t), p = xs.filter((x) => !x.fail).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("omx-reqs").innerHTML = A.res.filter((x) => !onlyBad || x.fail).map((x) => {
      const Q = x.Q, pill = x.fail ? `<span class="pill ${FAIL[x.fail][0]}">${FAIL[x.fail][1]}</span>` : '<span class="pill good">passes</span>';
      const run = (t, r) => `<div class="small"><b>${t}:</b> <span style="color:var(--${r.ok ? "good" : "bad"})">${esc(r.msg)}</span></div>`;
      const checks = `<div class="tablewrap"><table class="small"><thead><tr><th>Check</th><th>Expected</th><th>Got</th></tr></thead><tbody>${x.checks.map((c) => `<tr><td>${esc(c.label)}</td><td class="mono">${esc(typeof c.want === "number" ? nf(c.want) : c.want)}</td><td class="mono" style="color:var(--${c.ok ? "good" : "bad"})">${esc(typeof c.got === "number" ? nf(c.got) : c.got)}</td></tr>`).join("")}</tbody></table></div>`;
      const extra = x.perm ? `<div class="label" style="margin-top:8px">Effective warehouse permissions after the change</div>${matrix(x.perm)}` : x.wrongRows && x.wrongRows.length ? `<details style="margin-top:6px"><summary class="small">First rows that break the rule (${nf(x.wrongRows.length)} in all)</summary><div class="tablewrap"><table class="small"><thead><tr><th>Person</th><th>Full name</th><th>Got first / last</th><th>Rule says</th></tr></thead><tbody>${x.wrongRows.slice(0, 6).map((w) => `<tr><td class="mono">${w.p.id}</td><td>${esc(w.p.full)}</td><td>${esc(w.got[0] || "(no value)")} / ${esc(w.got[1] || "(no value)")}</td><td>${esc(w.want[0])} / ${esc(w.want[1] || "(no value)")}</td></tr>`).join("")}</tbody></table></div></details>` : "";
      return `<div class="case ${x.fail ? "fail" : "pass"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${Q.id} · ${esc(Q.ask)}</b><span><span class="pill info">${Q.cat}</span> ${pill}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Change set written by ${esc(ver)}</div><pre class="mono small" style="white-space:pre-wrap;margin:0">${esc(x.changes.join("\n"))}</pre></div>
        <div><div class="label">Applied</div>${run("Empty tenant", x.empty)}${run("Seeded tenant", x.seeded)}<div style="margin-top:6px">${checks}</div></div></div>${extra}
        <details style="margin-top:6px"><summary class="small">What this request was marked to expect</summary><p class="small" style="margin:6px 0">${esc(Q.expect)}</p></details></div>`;
    }).join("") || '<p class="note">Every request passes for this build.</p>';
  }
  function renderStatic() {
    $("omx-custom").innerHTML = `<div class="label">Build your own agent behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="omx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const words = (k) => PEOPLE.filter((p) => p.full.split(" ").length === k).length;
    const rows = [["Organizations", ORGS.join(", ")], ["Stock items", `${nf(STOCK.length)} (3 with no SKU, 2 SKUs used twice)`], ["People", `${nf(PEOPLE.length)} (${words(1)} one-word names, ${words(3)} three-word names)`],
      ["CRM companies", `${COMPANIES.length}; codes restart at C-0101 in each organization`], ["Sales billing accounts", `${ACCOUNTS.length} (some companies have two)`], ["Sales orders", `${ORDERS.length}, ${JAN.length} of them in January 2027`],
      ["Pick lists", `${PICKS.length}`], ["Purchase orders", `${POS.length}; procurement renamed status 'approved' to 'accepted'`], ["Stock adjustments", `${ADJ.length} (${ADJ.filter((a) => a.status === "pending").length} pending)`], ["Suppliers", `${SUPPLIERS}`]];
    $("omx-seed").innerHTML = `<div class="label">Seeded tenant 9001, Hollowmere Trading (invented)</div><div class="tablewrap"><table class="small"><tbody>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${esc(b)}</td></tr>`).join("")}</tbody></table></div>
      <div class="label" style="margin-top:10px">Status dictionaries</div><ul class="small" style="margin:4px 0;padding-left:18px">${Object.entries(STATUS_DICT).map(([m, d]) => `<li><b>${m}</b>: ${d.map((x) => `<span class="mono">${x[0]}</span> = '${x[1]}'${x[2] ? ` (${esc(x[2])})` : ""}`).join(", ")}</li>`).join("")}</ul>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("omx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("omx-filter").onchange = () => { onlyBad = $("omx-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("omx-c-" + k).onchange = () => { custom[k] = $("omx-c-" + k).value; render(); }));
    render();
  });
})();
