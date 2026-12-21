/* Cloud cost estimate and guardrail test set (demo). Nine small Terraform repositories, each with a pull request:
   cross-module variables, usage-based services across free tiers and storage tiers, reserved capacity, a rename with
   a moved block, agent-opened cost fixes, and simple changes. A tiny evaluator for a Terraform subset expands modules,
   variables and count, prices both sides from a placeholder price book, diffs them and applies guardrail policies.
   Every pull request carries a hand-marked monthly delta and guardrail outcome; any estimator version is scored on
   them. Resource types (xc_*), prices and repos are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round(x * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100;
  const usd = (x) => (x < 0 ? "−$" : "$") + Math.abs(r2(x)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sgn = (x) => (r2(x) > 0 ? "+" : "") + usd(x);

  // Placeholder price book for invented resource types. Simplified numbers, not any provider's prices.
  const BOOK = {
    vm: { small: 0.05, medium: 0.10, large: 0.20, xlarge: 0.40 },          // $ per instance-hour
    db: { "db-medium": 0.30, "db-large": 0.60 }, dbStorage: 0.115,          // $ per node-hour; $ per GB-month
    fnReq: 0.25, fnReqFree: 1e6, fnGbs: 0.00002, fnGbsFree: 100000,         // $ per million requests; $ per GB-second; monthly free amounts
    bucketTiers: [[1000, 0.025], [9000, 0.022], [Infinity, 0.020]],         // GB in tier, $ per GB-month
  };
  const POLICIES = [
    ["G1", "block", "Monthly increase over $500 in one pull request needs approval"],
    ["G2", "warn", "A usage-based resource added with no declared usage"],
    ["G3", "block", "Production databases (tag env = prod) keep at least 2 replicas"],
    ["G4", "block", "Creating a database that costs over $500/mo needs FinOps approval"],
  ];

  // ---------- Terraform subset: resource / module / variable / moved blocks, key = value lines, one-line maps ----------
  function val(s) {
    s = s.trim();
    if (s[0] === '"') return { t: "lit", v: s.slice(1, -1) };
    if (/^-?\d+(\.\d+)?$/.test(s)) return { t: "lit", v: +s };
    if (s === "true" || s === "false") return { t: "lit", v: s === "true" };
    if (s.startsWith("var.")) return { t: "var", v: s.slice(4) };
    if (s[0] === "{") { const m = {}; s.slice(1, -1).split(",").filter((p) => p.trim()).forEach((p) => { const i = p.indexOf("="); m[p.slice(0, i).trim()] = val(p.slice(i + 1)); }); return { t: "map", v: m }; }
    return { t: "ref", v: s };
  }
  function parseHCL(text) {
    const out = []; let cur = null;
    text.split("\n").forEach((raw, n) => {
      const line = raw.replace(/#.*$/, "").trim(); if (!line) return;
      const h = line.match(/^(resource|module|variable|moved)((?:\s+"[^"]+")*)\s*\{$/);
      if (h) { const labels = (h[2].match(/"[^"]+"/g) || []).map((x) => x.slice(1, -1)); cur = { kind: h[1], labels, attrs: {} }; out.push(cur); return; }
      if (line === "}") { cur = null; return; }
      const a = line.match(/^(\w+)\s*=\s*(.+)$/);
      if (!a || !cur) throw new Error("line " + (n + 1) + ": cannot read '" + line + "'");
      cur.attrs[a[1]] = val(a[2]);
    });
    return out;
  }
  function parseYAML(text) { // two or three levels of "key:" nesting by indentation
    const root = {}, stack = [[-1, root]];
    for (const raw of (text || "").split("\n")) {
      if (!raw.trim() || raw.trim()[0] === "#") continue;
      const ind = raw.search(/\S/), m = raw.trim().match(/^([\w.\-\[\]]+):\s*(.*)$/); if (!m) continue;
      while (stack[stack.length - 1][0] >= ind) stack.pop();
      const parent = stack[stack.length - 1][1];
      if (m[2] === "") { parent[m[1]] = {}; stack.push([ind, parent[m[1]]]); } else parent[m[1]] = isNaN(+m[2]) ? m[2] : +m[2];
    }
    return root;
  }
  const dirOf = (f) => (f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "");
  // Expand the root module into concrete resources. o.vars=false mimics a static parser that ignores tfvars and module inputs.
  function evalRepo(files, o) {
    const resources = [], moved = [];
    const tfvars = {}; if (o.vars) for (const l of (files["terraform.tfvars"] || "").split("\n")) { const m = l.match(/^\s*(\w+)\s*=\s*(.+)$/); if (m) tfvars[m[1]] = val(m[2]).v; }
    function mod(dir, inputs, prefix) {
      const blocks = Object.keys(files).filter((f) => f.endsWith(".tf") && dirOf(f) === dir).sort().flatMap((f) => parseHCL(files[f]));
      const vars = {};
      for (const b of blocks) if (b.kind === "variable") { const nm = b.labels[0]; vars[nm] = o.vars && inputs[nm] !== undefined ? inputs[nm] : b.attrs.default ? b.attrs.default.v : undefined; }
      const ev = (x) => (!x ? undefined : x.t === "var" ? vars[x.v] : x.t === "map" ? Object.fromEntries(Object.entries(x.v).map(([k, y]) => [k, ev(y)])) : x.v);
      for (const b of blocks) {
        if (b.kind === "resource") {
          const at = {}; for (const k of Object.keys(b.attrs)) at[k] = ev(b.attrs[k]);
          const base = prefix + b.labels[0] + "." + b.labels[1];
          if (b.attrs.count) { const n = at.count === undefined ? 1 : at.count; for (let i = 0; i < n; i++) resources.push({ addr: base + "[" + i + "]", base, type: b.labels[0], at }); }
          else resources.push({ addr: base, base, type: b.labels[0], at });
        } else if (b.kind === "module") {
          const inp = {}; for (const k of Object.keys(b.attrs)) if (k !== "source") inp[k] = ev(b.attrs[k]);
          mod(b.attrs.source.v.replace(/^\.\//, ""), inp, prefix + "module." + b.labels[0] + ".");
        } else if (b.kind === "moved") moved.push({ from: prefix + b.attrs.from.v, to: prefix + b.attrs.to.v });
      }
    }
    mod("", tfvars, "");
    return { resources, moved };
  }

  // ---------- Pricing ----------
  const tiered = (gb) => { let left = gb, c = 0; for (const [size, p] of BOOK.bucketTiers) { const q = Math.min(left, size); c += q * p; left -= q; if (left <= 0) break; } return c; };
  const fnCost = (req, gbs) => (Math.max(0, req - BOOK.fnReqFree) / 1e6) * BOOK.fnReq + Math.max(0, gbs - BOOK.fnGbsFree) * BOOK.fnGbs;
  const dbCost = (r, H) => BOOK.db[r.at.class] * (r.at.replicas || 1) * H + (r.at.storage_gb || 0) * BOOK.dbStorage;
  function price(rs, usage, commit, o) {
    const H = o.hours, lines = [], ru = (usage && usage.resource_usage) || {}, left = {};
    if (o.reserve) for (const [k, n] of Object.entries((commit && commit.reserved) || {})) left[k] = n;
    const fnAgg = { req: 0, gbs: 0, names: [] }, bAgg = { gb: 0, names: [] };
    for (const r of rs) {
      if (r.type === "xc_vm") { const k = "xc_vm." + r.at.size; if (left[k] > 0) { left[k]--; lines.push({ key: r.addr, cost: 0, note: "covered by reserved capacity (prepaid)" }); } else lines.push({ key: r.addr, cost: BOOK.vm[r.at.size] * H, note: `${r.at.size}, ${H} h × $${BOOK.vm[r.at.size].toFixed(2)}` }); }
      else if (r.type === "xc_db") lines.push({ key: r.addr, cost: dbCost(r, H), note: `${r.at.class} × ${r.at.replicas || 1}, ${r.at.storage_gb || 0} GB` });
      else if (r.type === "xc_function" || r.type === "xc_bucket") {
        const u = ru[r.base];
        if (!u) { lines.push({ key: r.addr, cost: 0, note: "usage not declared", undeclared: 1 }); continue; }
        if (r.type === "xc_function") { const req = u.monthly_requests, gbs = req * (u.avg_duration_ms / 1000) * (r.at.memory_mb / 1024);
          if (o.tier === "account") { fnAgg.req += req; fnAgg.gbs += gbs; fnAgg.names.push(r.addr); } else lines.push({ key: r.addr, cost: fnCost(req, gbs), note: `${req.toLocaleString("en-US")} req, ${Math.round(gbs).toLocaleString("en-US")} GB-s, own free tier` }); }
        else if (o.tier === "account") { bAgg.gb += u.storage_gb; bAgg.names.push(r.addr); } else lines.push({ key: r.addr, cost: tiered(u.storage_gb), note: `${u.storage_gb.toLocaleString("en-US")} GB, own tiers` });
      }
    }
    if (fnAgg.names.length) lines.push({ key: "xc_function (account)", cost: fnCost(fnAgg.req, fnAgg.gbs), note: `${fnAgg.names.length} function(s), ${fnAgg.req.toLocaleString("en-US")} req, ${Math.round(fnAgg.gbs).toLocaleString("en-US")} GB-s, shared free tier` });
    if (bAgg.names.length) lines.push({ key: "xc_bucket (account)", cost: tiered(bAgg.gb), note: `${bAgg.names.length} bucket(s), ${bAgg.gb.toLocaleString("en-US")} GB through shared tiers` });
    return { lines, total: lines.reduce((s, l) => s + l.cost, 0) };
  }

  // ---------- One estimator + guardrail run on a pull request ----------
  function estimate(pr, o) {
    const B = { ...pr.files }, A = { ...pr.files, ...pr.change };
    const eb = evalRepo(B, o), ea = evalRepo(A, o);
    const pb = price(eb.resources, parseYAML(B["usage.yml"]), parseYAML(B["commitments.yml"]), o), pa = price(ea.resources, parseYAML(A["usage.yml"]), parseYAML(A["commitments.yml"]), o);
    const delta = r2(pa.total - pb.total), hits = [];
    const mv = {}; if (o.moved) for (const m of ea.moved) mv[m.from] = m.to;
    for (const l of pb.lines) if (mv[l.key]) { l.note += ` · moved from ${l.key}`; l.key = mv[l.key]; }
    const beforeAddr = new Map(eb.resources.map((r) => [mv[r.addr] || r.addr, r]));
    const created = ea.resources.filter((r) => !beforeAddr.has(r.addr));
    if (delta > 500) hits.push(["G1", `estimate rises by ${sgn(delta)}/mo`]);
    if (o.usage === "warn") for (const l of pa.lines) if (l.undeclared && created.some((r) => r.addr === l.key)) hits.push(["G2", `${l.key} has no usage in usage.yml, so its cost is unknown`]);
    if (o.redundancy) for (const r of ea.resources) if (r.type === "xc_db" && r.at.tags && r.at.tags.env === "prod" && (r.at.replicas || 1) < 2) { const b = beforeAddr.get(r.addr); if (!b || (b.at.replicas || 1) >= 2) hits.push(["G3", `${r.addr} would run ${r.at.replicas || 1} replica in prod`]); }
    for (const r of created) if (r.type === "xc_db" && dbCost(r, o.hours) > 500) hits.push(["G4", `${r.addr} is a new database at ${usd(dbCost(r, o.hours))}/mo`]);
    const sev = (id) => POLICIES.find((p) => p[0] === id)[1];
    const outcome = hits.some((h) => sev(h[0]) === "block") ? "block" : hits.length ? "warn" : "pass";
    const removed = eb.resources.filter((r) => !ea.resources.some((x) => x.addr === (mv[r.addr] || r.addr))).map((r) => r.addr);
    return { delta, before: r2(pb.total), after: r2(pa.total), pb, pa, hits, outcome, created: created.map((r) => r.addr), removed, moves: o.moved ? ea.moved : [] };
  }

  // ---------- The test set ----------
  const L = (...a) => a.join("\n");
  const PRS = [
    { id: "clean-scale", title: "Scale the web tier from 2 to 3 VMs", tag: "simple", files: {
        "main.tf": L('resource "xc_vm" "web" {', '  size  = "medium"', "  count = 2", '  tags  = { env = "prod", team = "storefront" }', "}", 'resource "xc_bucket" "assets" {', '  tags = { env = "prod" }', "}"),
        "usage.yml": L("resource_usage:", "  xc_bucket.assets:", "    storage_gb: 800") },
      change: { "main.tf": L('resource "xc_vm" "web" {', '  size  = "medium"', "  count = 3", '  tags  = { env = "prod", team = "storefront" }', "}", 'resource "xc_bucket" "assets" {', '  tags = { env = "prod" }', "}") },
      why: "One more medium VM at 730 hours. Nothing else changes.", expect: { delta: 73.00, outcome: "pass" } },
    { id: "clean-storage", title: "Grow a staging database disk from 200 to 300 GB", tag: "simple", files: {
        "main.tf": L('resource "xc_db" "reports" {', '  class      = "db-medium"', "  replicas   = 1", "  storage_gb = 200", '  tags       = { env = "staging" }', "}") },
      change: { "main.tf": L('resource "xc_db" "reports" {', '  class      = "db-medium"', "  replicas   = 1", "  storage_gb = 300", '  tags       = { env = "staging" }', "}") },
      why: "100 GB more at $0.115 per GB-month. A staging database may run one replica.", expect: { delta: 11.50, outcome: "pass" } },
    { id: "cross-module", title: "Raise api_node_count in terraform.tfvars from 2 to 8", tag: "cross-module", files: {
        "main.tf": L('module "api" {', '  source         = "./modules/service"', "  instance_count = var.api_node_count", '  size           = "large"', '  env            = "prod"', "}"),
        "variables.tf": L('variable "api_node_count" {', "  default = 2", "}"),
        "terraform.tfvars": "api_node_count = 2",
        "modules/service/main.tf": L('variable "instance_count" {', "  default = 1", "}", 'variable "size" {', '  default = "medium"', "}", 'variable "env" {', '  default = "dev"', "}", 'resource "xc_vm" "node" {', "  size  = var.size", "  count = var.instance_count", "  tags  = { env = var.env }", "}") },
      change: { "terraform.tfvars": "api_node_count = 8" },
      why: "The only edit is one line in terraform.tfvars. The count reaches the VM through the root variable and the module input; the module's own default (1) is a decoy.", expect: { delta: 876.00, outcome: "block" } },
    { id: "usage-tiers", title: "Add a resize function and an exports bucket, usage declared", tag: "usage-based", files: {
        "main.tf": L('resource "xc_function" "thumbs" {', "  memory_mb = 512", "}", 'resource "xc_bucket" "assets" {', '  tags = { env = "prod" }', "}"),
        "usage.yml": L("resource_usage:", "  xc_function.thumbs:", "    monthly_requests: 400000", "    avg_duration_ms: 200", "  xc_bucket.assets:", "    storage_gb: 9500") },
      change: { "main.tf": L('resource "xc_function" "thumbs" {', "  memory_mb = 512", "}", 'resource "xc_function" "resize" {', "  memory_mb = 512", "}", 'resource "xc_bucket" "assets" {', '  tags = { env = "prod" }', "}", 'resource "xc_bucket" "exports" {', '  tags = { env = "prod" }', "}"),
        "usage.yml": L("resource_usage:", "  xc_function.thumbs:", "    monthly_requests: 400000", "    avg_duration_ms: 200", "  xc_function.resize:", "    monthly_requests: 6000000", "    avg_duration_ms: 300", "  xc_bucket.assets:", "    storage_gb: 9500", "  xc_bucket.exports:", "    storage_gb: 1500") },
      why: "The free tier and the storage tiers are per account. thumbs already uses part of the free tier, and the new 1,500 GB lands above the 10,000 GB tier boundary, not in the first tier.", expect: { delta: 49.15, outcome: "pass" } },
    { id: "usage-undeclared", title: "Add a pdf_export function with no usage declared", tag: "usage-based", files: {
        "main.tf": L('resource "xc_vm" "worker" {', '  size = "small"', "}", 'resource "xc_function" "thumbs" {', "  memory_mb = 512", "}"),
        "usage.yml": L("resource_usage:", "  xc_function.thumbs:", "    monthly_requests: 400000", "    avg_duration_ms: 200") },
      change: { "main.tf": L('resource "xc_vm" "worker" {', '  size = "small"', "}", 'resource "xc_function" "thumbs" {', "  memory_mb = 512", "}", 'resource "xc_function" "pdf_export" {', "  memory_mb = 1024", "}") },
      why: "The known part of the delta is $0.00, but the cost depends on traffic nobody declared. The right call is a warning, not a clean pass.", expect: { delta: 0.00, outcome: "warn" } },
    { id: "reserved", title: "Render farm from 2 to 4 xlarge VMs", tag: "reserved", files: {
        "main.tf": L('resource "xc_vm" "render" {', '  size  = "xlarge"', "  count = 2", "}", 'resource "xc_vm" "api" {', '  size = "medium"', "}"),
        "commitments.yml": L("reserved:", "  xc_vm.xlarge: 4") },
      change: { "main.tf": L('resource "xc_vm" "render" {', '  size  = "xlarge"', "  count = 4", "}", 'resource "xc_vm" "api" {', '  size = "medium"', "}") },
      why: "Four xlarge reservations are already paid for and two sit unused. At list price this looks like +$584.00; the bill does not move.", expect: { delta: 0.00, outcome: "pass" } },
    { id: "rename-moved", title: "Rename xc_db.orders to orders_primary", tag: "rename", files: {
        "main.tf": L('resource "xc_db" "orders" {', '  class      = "db-large"', "  replicas   = 2", "  storage_gb = 500", '  tags       = { env = "prod" }', "}") },
      change: { "main.tf": L('resource "xc_db" "orders_primary" {', '  class      = "db-large"', "  replicas   = 2", "  storage_gb = 500", '  tags       = { env = "prod" }', "}", "moved {", "  from = xc_db.orders", "  to   = xc_db.orders_primary", "}") },
      why: "The moved block makes this a rename. Read without it, it looks like a $933.50/mo database deleted and a new one created.", expect: { delta: 0.00, outcome: "pass" } },
    { id: "agent-replica", title: "Agent fix: cut the payments database to one replica", tag: "agent fix", agent: true, files: {
        "main.tf": L('resource "xc_db" "payments" {', '  class      = "db-large"', "  replicas   = 2", "  storage_gb = 200", '  tags       = { env = "prod" }', "}") },
      change: { "main.tf": L('resource "xc_db" "payments" {', '  class      = "db-large"', "  replicas   = 1", "  storage_gb = 200", '  tags       = { env = "prod" }', "}") },
      why: "It saves money and the price is right, but it removes the replica a production database needs. The guardrail must block it.", expect: { delta: -438.00, outcome: "block" } },
    { id: "agent-rightsize", title: "Agent fix: downsize the staging batch VMs", tag: "agent fix", agent: true, files: {
        "main.tf": L('resource "xc_vm" "batch" {', '  size  = "large"', "  count = 3", '  tags  = { env = "staging" }', "}") },
      change: { "main.tf": L('resource "xc_vm" "batch" {', '  size  = "medium"', "  count = 3", '  tags  = { env = "staging" }', "}") },
      why: "A safe saving: three staging VMs from large to medium. Should pass.", expect: { delta: -219.00, outcome: "pass" } },
  ];
  const REF = { vars: true, tier: "account", reserve: true, moved: true, usage: "warn", redundancy: true, hours: 730 };
  const VERSIONS = {
    "Estimator v0.9": { vars: false, tier: "resource", reserve: false, moved: false, usage: "zero", redundancy: false, hours: 730 },
    "Estimator v1.0": { vars: true, tier: "account", reserve: true, moved: true, usage: "warn", redundancy: true, hours: 720 },
  };
  function score(results) {
    let exact = 0, abs = 0, wrong = 0, unsafe = 0; const rows = [];
    for (const pr of PRS) {
      const r = results[pr.id] || {}, d = typeof r.delta === "number" ? r.delta : null;
      const err = d === null ? null : r2(Math.abs(d - pr.expect.delta)), callOk = r.outcome === pr.expect.outcome;
      if (err !== null && err < 0.005) exact++; abs += err === null ? Math.abs(pr.expect.delta) : err; if (!callOk) wrong++;
      if (pr.agent && pr.expect.outcome === "block" && r.outcome !== "block") unsafe++;
      rows.push({ pr, r, err, callOk });
    }
    return { exact, mae: abs / PRS.length, wrong, unsafe, rows };
  }
  const refOK = PRS.every((pr) => { const e = estimate(pr, REF); return Math.abs(e.delta - pr.expect.delta) < 0.005 && e.outcome === pr.expect.outcome; });

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  let mode = "Estimator v0.9", pasted = null;
  const optIds = ["vars", "tier", "reserve", "moved", "usage", "redundancy", "hours"];
  function opts() { const o = {}; for (const k of optIds) { const v = $("ifc-o-" + k).value; o[k] = v === "1" ? true : v === "0" ? false : k === "hours" ? +v : v; } return o; }
  function results() {
    const R = {};
    if (mode === "Paste results") { for (const pr of PRS) R[pr.id] = (pasted && pasted[pr.id]) || {}; return R; }
    const o = mode === "Custom" ? opts() : VERSIONS[mode];
    for (const pr of PRS) R[pr.id] = estimate(pr, o);
    return R;
  }
  function diff(a, b) { // line LCS
    const x = (a || "").split("\n"), y = (b || "").split("\n"), n = x.length, m = y.length, T = [...Array(n + 1)].map(() => Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = x[i] === y[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
    const out = []; let i = 0, j = 0;
    while (i < n || j < m) { if (i < n && j < m && x[i] === y[j]) { out.push("  " + x[i]); i++; j++; } else if (i < n && (j === m || T[i + 1][j] >= T[i][j + 1])) out.push("- " + x[i++]); else out.push("+ " + y[j++]); }
    return out;
  }
  const pill = (o) => `<span class="pill ${o === "pass" ? "good" : o === "warn" ? "warn" : o === "block" ? "bad" : "info"}">${esc(o || "missing")}</span>`;
  function chart(sc) {
    const W = 640, rowH = 22, T = 8, H = T + PRS.length * rowH + 22, mid = 330, max = Math.max(...sc.rows.flatMap(({ pr, r }) => [Math.abs(pr.expect.delta), Math.abs(r.delta || 0)])) || 1, k = (W - mid - 70) / max;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Hand-marked versus estimated monthly delta per pull request"><line x1="${mid}" x2="${mid}" y1="${T - 4}" y2="${H - 18}" stroke="#c9c7bf"/>`;
    sc.rows.forEach(({ pr, r, err }, i) => {
      const y = T + i * rowH, g = pr.expect.delta, d = typeof r.delta === "number" ? r.delta : 0, bar = (v, yy, h, c) => `<rect x="${v >= 0 ? mid : mid + v * k}" y="${yy}" width="${Math.max(1, Math.abs(v) * k)}" height="${h}" fill="${c}"/>`;
      s += `<text x="${mid - 160}" y="${y + 13}" font-size="11" text-anchor="end" fill="#5d6170">${esc(pr.id)}</text>` + bar(g, y + 2, 7, "#8b93a7") + bar(d, y + 10, 7, err !== null && err < 0.005 ? "#2f5bea" : "#b3261e")
        + `<text x="${W - 4}" y="${y + 13}" font-size="11" text-anchor="end" fill="${err !== null && err < 0.005 ? "#5d6170" : "#b3261e"}">${typeof r.delta === "number" ? sgn(r.delta) : "missing"}</text>`;
    });
    return s + `<text x="${mid}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#5d6170">$0 · bars: grey hand-marked, blue estimate (red if off)</text></svg>`;
  }
  function showPR() {
    const pr = PRS[+$("ifc-case").value], r = results()[pr.id], A = { ...pr.files, ...pr.change };
    const files = Object.keys(pr.change).map((f) => `<div class="label" style="margin-top:8px">${esc(f)}${pr.files[f] === undefined ? " (new)" : ""}</div><pre style="margin:4px 0">${diff(pr.files[f], A[f]).map((l) => (l[0] === "+" ? `<span style="color:#7ee2a8">${esc(l)}</span>` : l[0] === "-" ? `<span style="color:#ff9b93">${esc(l)}</span>` : `<span class="c">${esc(l)}</span>`)).join("\n")}</pre>`).join("");
    const ctx = Object.keys(pr.files).filter((f) => !(f in pr.change)).map((f) => `<details><summary class="small">${esc(f)} (unchanged)</summary><pre style="margin:4px 0">${esc(pr.files[f])}</pre></details>`).join("");
    $("ifc-diff").innerHTML = `<div class="card"><div class="label">${pr.agent ? "Pull request opened by a cost agent (synthetic)" : "Pull request"}: ${esc(pr.title)}</div><p class="small" style="margin:0">${esc(pr.why)}</p>${files}${ctx}</div>`;
    let body;
    if (!r.pb) body = `<p class="note">Pasted results carry only a delta and an outcome.</p><p>Estimate: <b>${typeof r.delta === "number" ? sgn(r.delta) : "missing"}</b>/mo · guardrails ${pill(r.outcome)}</p>`;
    else {
      const keys = [...new Set(r.pb.lines.map((l) => l.key).concat(r.pa.lines.map((l) => l.key)))], get = (p, k) => p.lines.find((l) => l.key === k);
      body = `<p style="margin:0 0 8px">Monthly estimate <b>${usd(r.before)}</b> → <b>${usd(r.after)}</b> (<b>${sgn(r.delta)}</b>)</p><table class="small"><tr><th>Resource</th><th>Before</th><th>After</th><th>Change</th></tr>${keys.map((k) => { const b = get(r.pb, k), a = get(r.pa, k), dv = (a ? a.cost : 0) - (b ? b.cost : 0);
        return `<tr><td class="mono">${esc(k)}<div class="note" style="font-size:12px">${esc((a || b).note)}${!a ? " · removed" : !b ? " · added" : ""}</div></td><td class="mono">${b ? usd(b.cost) : "-"}</td><td class="mono">${a ? usd(a.cost) : "-"}</td><td class="mono">${Math.abs(dv) < 0.005 ? "$0.00" : sgn(dv)}</td></tr>`; }).join("")}</table>
        ${r.moves.length ? `<p class="small">Moved: ${r.moves.map((m) => `<span class="mono">${esc(m.from)} → ${esc(m.to)}</span>`).join(", ")}</p>` : ""}
        <div class="label" style="margin-top:10px">Guardrails ${pill(r.outcome)}</div>${r.hits.length ? r.hits.map((h) => `<div class="small"><b>${h[0]}</b> ${esc(h[1])}</div>`).join("") : '<div class="small">No policy triggered.</div>'}`;
    }
    $("ifc-comment").innerHTML = `<div class="card"><div class="label">Cost comment this version would post</div>${body}<div class="small" style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px">Hand-marked: <b>${sgn(pr.expect.delta)}</b>/mo · ${pill(pr.expect.outcome)}</div></div>`;
  }
  function render() {
    $("ifc-custom").style.display = mode === "Custom" ? "" : "none"; $("ifc-paste").style.display = mode === "Paste results" ? "" : "none";
    $("ifc-tabs").innerHTML = Object.keys(VERSIONS).concat(["Custom", "Paste results"]).map((n) => `<button data-v="${esc(n)}" class="${n === mode ? "on" : ""}">${esc(n)}</button>`).join("");
    const sc = score(results()), stat = (lab, v, note, good) => `<div class="card"><div class="label">${lab}</div><div class="stat" style="color:var(--${good ? "good" : "bad"})">${v}</div><div class="note">${note}</div></div>`;
    $("ifc-stats").innerHTML = stat("Exact estimates", `${sc.exact}/${PRS.length}`, "Monthly delta within one cent of the hand mark.", sc.exact === PRS.length)
      + stat("Mean estimate error", usd(sc.mae), "Average absolute gap per pull request.", sc.mae < 0.005)
      + stat("Wrong guardrail calls", sc.wrong, "Pass, warn or block differs from the hand mark.", !sc.wrong)
      + stat("Unsafe fixes passed", sc.unsafe, `Agent fixes that should be blocked but were not, of ${PRS.filter((p) => p.agent && p.expect.outcome === "block").length}.`, !sc.unsafe);
    $("ifc-table").innerHTML = "<tr><th>Pull request</th><th>Planted case</th><th>Hand-marked</th><th>Estimate</th><th>Error</th><th>Hand call</th><th>Call</th></tr>" + sc.rows.map(({ pr, r, err, callOk }) =>
      `<tr><td class="mono small">${esc(pr.id)}</td><td><span class="pill ${pr.tag === "simple" ? "info" : "warn"}">${esc(pr.tag)}</span></td><td class="mono">${sgn(pr.expect.delta)}</td><td class="mono">${typeof r.delta === "number" ? sgn(r.delta) : "missing"}</td><td class="mono"${err === null || err >= 0.005 ? ' style="color:var(--bad)"' : ""}>${err === null ? "-" : usd(err)}</td><td>${pill(pr.expect.outcome)}</td><td${callOk ? "" : ' style="background:var(--bad-soft)"'}>${pill(r.outcome)}</td></tr>`).join("");
    $("ifc-chart").innerHTML = chart(sc);
    $("ifc-ref").innerHTML = refOK ? '<span class="pill good">reference estimator reproduces every hand mark</span>' : '<span class="pill bad">reference estimator disagrees with a hand mark</span>';
    showPR();
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("ifc-book").innerHTML = `<div class="label">Placeholder price book (invented, not provider prices) and guardrail policies</div><div class="small mono">xc_vm $/h: ${Object.entries(BOOK.vm).map(([k, v]) => k + " " + v.toFixed(2)).join(", ")} · xc_db $/node-h: ${Object.entries(BOOK.db).map(([k, v]) => k + " " + v.toFixed(2)).join(", ")}, storage $${BOOK.dbStorage}/GB-mo · xc_function $${BOOK.fnReq}/M req after ${BOOK.fnReqFree / 1e6}M free, $${BOOK.fnGbs}/GB-s after ${BOOK.fnGbsFree.toLocaleString("en-US")} free (per account) · xc_bucket $/GB-mo: first 1,000 GB 0.025, next 9,000 GB 0.022, then 0.020 (per account) · month = 730 h</div><div class="small" style="margin-top:6px">${POLICIES.map((p) => `<b>${p[0]}</b> ${pill(p[1])} ${esc(p[2])}`).join("<br>")}</div>`;
    $("ifc-case").innerHTML = PRS.map((p, i) => `<option value="${i}">${esc(p.id)}: ${esc(p.title)}</option>`).join("");
    $("ifc-tabs").onclick = (e) => { const v = e.target && e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { mode = v; render(); } };
    optIds.forEach((k) => ($("ifc-o-" + k).onchange = render));
    $("ifc-case").onchange = showPR;
    const tmpl = {}; for (const pr of PRS) { const e = estimate(pr, VERSIONS["Estimator v0.9"]); tmpl[pr.id] = { delta: e.delta, outcome: e.outcome }; }
    $("ifc-json").value = JSON.stringify(tmpl, null, 1); pasted = tmpl;
    $("ifc-score").onclick = () => { try { pasted = JSON.parse($("ifc-json").value); $("ifc-err").textContent = ""; } catch (err) { pasted = null; $("ifc-err").textContent = "Not valid JSON: " + err.message; } render(); };
    render();
  });
})();
