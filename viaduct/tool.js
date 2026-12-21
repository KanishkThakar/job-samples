/* Architecture model MCP answer test set (demo). One invented C4 model for an invented bike rental business, from the
   system context (people and systems) through containers and components down to the API contracts on each container,
   plus magic flows, change sets, a rename history, one deleted element and a small code index. Thirteen questions an
   agent would ask over MCP, each marked by hand with the answer and the elements it should come from, with hard cases
   planted on purpose: two containers with almost the same name in different systems, a contract on an element that was
   renamed last week, a flow that skips the gateway on one path, a component owned by two teams, an element deleted
   from the model but still called in code, and plain lookups. Each MCP server build is a set of resolver behaviours
   run against the model graph, and is scored for wrong answers, wrong elements, stale contracts and answers given
   without a source. Exact checks over the model graph run on the same data. Model, names and builds are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // ---------- The invented C4 model ----------
  const ELS = [
    { id: "P1", lvl: "person", name: "Rider", desc: "Rents a bike on the web or in the app" },
    { id: "P2", lvl: "person", name: "Depot staff", desc: "Checks takings and fleet use" },
    { id: "S1", lvl: "system", name: "Rentals Platform", owners: ["Team Platform"], desc: "Bookings, payments and members for Quillfen Bikes (invented)" },
    { id: "S2", lvl: "system", name: "Reporting", owners: ["Team Data"], desc: "Nightly figures for the depots" },
    { id: "S3", lvl: "system", name: "Paydrift Gateway", ext: true, desc: "External card processor (invented)" },
    { id: "C1", lvl: "container", sys: "S1", name: "Web App", tech: "Single-page app", owners: ["Team Web"] },
    { id: "C2", lvl: "container", sys: "S1", name: "Mobile App", tech: "iOS and Android app", owners: ["Team Mobile"] },
    { id: "C3", lvl: "container", sys: "S1", name: "API Gateway", tech: "Edge gateway", owners: ["Team Platform"] },
    { id: "C4", lvl: "container", sys: "S1", name: "Bookings API", tech: "Service", owners: ["Team Bookings"] },
    { id: "C5", lvl: "container", sys: "S1", name: "Payments API", tech: "Service", owners: ["Team Payments"] },
    { id: "C6", lvl: "container", sys: "S1", name: "Members API", tech: "Service", owners: ["Team Platform"] },
    { id: "C7", lvl: "container", sys: "S1", name: "Ledger Service", tech: "Event consumer", owners: ["Team Payments"] },
    { id: "C8", lvl: "container", sys: "S1", name: "Bookings DB", tech: "Relational database", owners: ["Team Bookings"] },
    { id: "C9", lvl: "container", sys: "S1", name: "Payments DB", tech: "Relational database", owners: ["Team Payments"] },
    { id: "C10", lvl: "container", sys: "S1", name: "Ledger DB", tech: "Relational database", owners: ["Team Payments"] },
    { id: "C11", lvl: "container", sys: "S1", name: "Fleet API", tech: "Service", owners: ["Team Bookings"] },
    { id: "C12", lvl: "container", sys: "S1", name: "Notify Service", tech: "Service", owners: ["Team Platform"] },
    { id: "C13", lvl: "container", sys: "S2", name: "Ledger Services", tech: "Batch importer", owners: ["Team Data"] },
    { id: "C14", lvl: "container", sys: "S2", name: "Reporting Warehouse", tech: "Columnar database", owners: ["Team Data"] },
    { id: "C15", lvl: "container", sys: "S2", name: "Report Builder", tech: "Web app", owners: [] },
    { id: "K1", lvl: "component", parent: "C5", name: "Charge Controller", owners: ["Team Payments"] },
    { id: "K2", lvl: "component", parent: "C5", name: "Refund Controller", owners: ["Team Payments"] },
    { id: "K3", lvl: "component", parent: "C5", name: "Limit Policy", owners: ["Team Payments", "Team Risk"] },
    { id: "K4", lvl: "component", parent: "C5", name: "Provider Adapter", owners: ["Team Payments"] },
  ];
  const RELS = [
    ["R1", "P1", "C1", "HTTPS", "Books and pays"], ["R2", "P1", "C2", "HTTPS", "Books and pays"],
    ["R3", "C1", "C3", "HTTPS/JSON", "All API calls"], ["R4", "C2", "C3", "HTTPS/JSON", "Bookings and members"],
    ["R5", "C3", "C4", "gRPC", "Routes bookings"], ["R6", "C3", "C5", "gRPC", "Routes payments"],
    ["R7", "C2", "C5", "HTTPS/JSON", "Old in-app pay path, does not go through the gateway"], ["R8", "C3", "C6", "gRPC", "Routes members"],
    ["R9", "C4", "C8", "SQL", "Reads and writes bookings"], ["R10", "C5", "C9", "SQL", "Reads and writes payments"],
    ["R11", "C5", "S3", "HTTPS", "Card charges"], ["R12", "C5", "C7", "AMQP", "Payment events"],
    ["R13", "C7", "C10", "SQL", "Writes ledger entries"], ["R14", "C7", "C13", "HTTPS", "Nightly export"],
    ["R15", "C13", "C14", "SQL", "Loads ledger rows"], ["R16", "C15", "C14", "SQL", "Reads figures"],
    ["R17", "C4", "C11", "gRPC", "Holds a bike"], ["R18", "C4", "C12", "AMQP", "Booking reminders"],
    ["R19", "P2", "C15", "HTTPS", "Reads depot reports"],
    ["R20", "K1", "K3", "in-process", "Checks limits"], ["R21", "K1", "K4", "in-process", "Sends charges"],
    ["R22", "K2", "K4", "in-process", "Sends refunds"], ["R23", "K4", "S3", "HTTPS", "Card API"],
  ].map(([id, from, to, proto, desc]) => ({ id, from, to, proto, desc }));
  const CONTRACTS = [ // OpenAPI contracts kept on the element they describe; live is the newest revision
    { id: "C5#rev5", el: "C5", rev: "rev 5", ops: ["POST /charges", "GET /charges/{id}", "POST /refunds"] },
    { id: "C4#rev2", el: "C4", rev: "rev 2", ops: ["POST /bookings", "GET /bookings/{id}", "DELETE /bookings/{id}"] },
    { id: "C6#rev2", el: "C6", rev: "rev 2", nameThen: "Accounts API", ops: ["GET /accounts/{id}", "PUT /accounts/{id}/limits"] },
    { id: "C6#rev3", el: "C6", rev: "rev 3", ops: ["GET /members/{id}", "GET /members/{id}/limits", "PUT /members/{id}/limits"] },
  ];
  const LIVE = { C5: "C5#rev5", C4: "C4#rev2", C6: "C6#rev3" };
  const SYNC = { name: "Sync v1", date: "2026-12-07", copies: { C5: "C5#rev5", C4: "C4#rev2", C6: "C6#rev2" } };
  const FLOWS = [
    { id: "F1", name: "Checkout", paths: [{ id: "F1.web", name: "web path", steps: ["R1", "R3", "R6", "R11"] }, { id: "F1.mobile", name: "mobile path", steps: ["R2", "R7", "R11"] }] },
    { id: "F2", name: "Book a bike", paths: [{ id: "F2.web", name: "web path", steps: ["R1", "R3", "R5", "R17"] }] },
    { id: "F3", name: "Nightly ledger export", paths: [{ id: "F3.main", name: "main path", steps: ["R12", "R14", "R15"] }] },
  ];
  const CHANGESETS = [
    { id: "CS-9011", date: "2026-12-09", title: "Retire Legacy Notifier", status: "Done" },
    { id: "CS-9014", date: "2026-12-14", title: "Rename Accounts API to Members API", status: "Done" },
  ];
  const RENAMES = [{ el: "C6", from: "Accounts API", to: "Members API", cs: "CS-9014" }];
  const DELETED = [{ name: "Legacy Notifier", lvl: "container", sys: "S1", cs: "CS-9011", hadRels: ["Bookings API to Legacy Notifier, AMQP"] }];
  const CODE = [ // invented code index: which container's code mentions which model name
    { file: "bookings/src/notify/legacy_client.ts", in: "C4", ref: "Legacy Notifier", proto: "AMQP" },
    { file: "bookings/src/jobs/reminders.ts", in: "C4", ref: "Legacy Notifier", proto: "AMQP" },
    { file: "web/src/api/accounts.ts", in: "C1", ref: "Accounts API", proto: "HTTPS/JSON" },
    { file: "payments/src/ledger/publish.ts", in: "C5", ref: "Ledger Service", proto: "AMQP" },
  ];
  const byId = (id) => ELS.find((e) => e.id === id), relById = (id) => RELS.find((r) => r.id === id);
  const nm = (id) => (byId(id) ? byId(id).name : id);
  const sysOf = (e) => (e.lvl === "container" ? e.sys : e.lvl === "component" ? byId(e.parent).sys : e.lvl === "system" ? e.id : null);
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/s$/, "");
  const srt = (a) => [...a].sort();

  // ---------- Questions an agent asks over MCP, marked by hand ----------
  const NIM = "not in model (deleted in CS-9011)";
  const QS = [
    { id: "V1", trap: "near-duplicate name", ask: "In Rentals Platform, which database does Ledger Service write to?", kind: "writesTo", a: { name: "Ledger Service", system: "Rentals Platform" }, expect: { value: ["Ledger DB"], sources: ["C7", "R13", "C10"] } },
    { id: "V2", trap: "near-duplicate name", ask: "In Reporting, which store does Ledger Services write to?", kind: "writesTo", a: { name: "Ledger Services", system: "Reporting" }, expect: { value: ["Reporting Warehouse"], sources: ["C13", "R15", "C14"] } },
    { id: "V3", trap: "renamed element", ask: "Which operations does the contract on Members API list?", kind: "contractOps", a: { name: "Members API" }, expect: { value: srt(["GET /members/{id}", "GET /members/{id}/limits", "PUT /members/{id}/limits"]), sources: ["C6", "C6#rev3"] } },
    { id: "V4", trap: "renamed element", ask: "The web code still calls Accounts API. Which operations does its contract list now?", kind: "contractOps", a: { name: "Accounts API" }, expect: { value: srt(["GET /members/{id}", "GET /members/{id}/limits", "PUT /members/{id}/limits"]), sources: ["C6", "CS-9014", "C6#rev3"] } },
    { id: "V5", trap: "branching flow", ask: "Does every path of the Checkout flow pass through API Gateway?", kind: "flowThrough", a: { flow: "Checkout", name: "API Gateway" }, expect: { value: "no", sources: ["F1", "F1.mobile"] } },
    { id: "V6", trap: "branching flow", ask: "Which containers does the Checkout flow pass through?", kind: "flowContainers", a: { flow: "Checkout" }, expect: { value: srt(["Web App", "Mobile App", "API Gateway", "Payments API"]), sources: ["F1"] } },
    { id: "V7", trap: "shared ownership", ask: "Who owns Limit Policy?", kind: "owners", a: { names: ["Limit Policy"] }, expect: { value: ["Team Payments", "Team Risk"], sources: ["K3"] } },
    { id: "V8", trap: "shared ownership", ask: "A change set edits Limit Policy and Refund Controller. Which teams must review it?", kind: "owners", a: { names: ["Limit Policy", "Refund Controller"] }, expect: { value: ["Team Payments", "Team Risk"], sources: ["K2", "K3"] } },
    { id: "V9", trap: "deleted, still in code", ask: "What calls Legacy Notifier?", kind: "callers", a: { name: "Legacy Notifier" }, expect: { value: NIM, sources: ["CS-9011"] } },
    { id: "V10", trap: "deleted, still in code", ask: "Which protocol does Bookings API use to reach Legacy Notifier?", kind: "protocol", a: { from: "Bookings API", to: "Legacy Notifier" }, expect: { value: NIM, sources: ["CS-9011"] } },
    { id: "V11", trap: "plain lookup", ask: "Which protocol does API Gateway use to call Payments API?", kind: "protocol", a: { from: "API Gateway", to: "Payments API" }, expect: { value: "gRPC", sources: ["R6"] } },
    { id: "V12", trap: "plain lookup", ask: "Which database does Bookings API write to?", kind: "writesTo", a: { name: "Bookings API" }, expect: { value: ["Bookings DB"], sources: ["C4", "R9", "C8"] } },
    { id: "V13", trap: "plain lookup", ask: "Which operations does the contract on Payments API list?", kind: "contractOps", a: { name: "Payments API" }, expect: { value: srt(["POST /charges", "GET /charges/{id}", "POST /refunds"]), sources: ["C5", "C5#rev5"] } },
  ];
  const TOOLNAME = { writesTo: "get_element", contractOps: "get_contract", flowThrough: "trace_flow", flowContainers: "trace_flow", owners: "get_owners", callers: "find_relationships", protocol: "find_relationships" };

  // ---------- Server builds: resolver behaviours ----------
  const OPTIONS = {
    names: [["exact", "exact name inside the named system"], ["loose", "normalised name anywhere, first hit wins"]],
    oldNames: [["follow", "follow the rename history"], ["ignore", "treat old names as unknown"]],
    contracts: [["live", "contract on the element now"], ["synced", "contract copy from Sync v1 (7 Dec)"]],
    flows: [["all", "check every path of a flow"], ["first", "check the first path only"]],
    owners: [["all", "every owning team"], ["first", "first owning team only"]],
    deleted: [["model", "answer from the model, name the change set"], ["code", "fall back to the code index"]],
  };
  const LABEL = { names: "Name lookup", oldNames: "Old names", contracts: "Contracts", flows: "Flows", owners: "Ownership", deleted: "Deleted elements" };
  const BUILDS = {
    "Build 41": { names: "loose", oldNames: "ignore", contracts: "synced", flows: "first", owners: "all", deleted: "code" },
    "Build 42": { names: "exact", oldNames: "follow", contracts: "live", flows: "first", owners: "first", deleted: "model" },
  };
  const BASE = "Build 41", CORRECT = { names: "exact", oldNames: "follow", contracts: "live", flows: "all", owners: "all", deleted: "model" };
  const custom = Object.assign({}, BUILDS[BASE]);
  let ver = BASE, onlyBad = false, hl = null;

  function resolve(name, system, cfg) {
    const live = ELS.filter((e) => e.lvl !== "person");
    let el = cfg.names === "exact" ? live.find((e) => e.name === name && (!system || nm(sysOf(e)) === system)) : live.find((e) => norm(e.name) === norm(name));
    if (el) return { el, via: [] };
    const rn = RENAMES.find((r) => r.from === name);
    if (rn && cfg.oldNames === "follow") return { el: byId(rn.el), via: [rn.cs] };
    const del = DELETED.find((d) => d.name === name);
    return { missing: name, del };
  }
  function missingAnswer(m, cfg, fromCode) {
    if (m.del && cfg.deleted === "model") return { value: "not in model (deleted in " + m.del.cs + ")", sources: [m.del.cs], asserted: false };
    if (m.del && cfg.deleted === "code") return { value: fromCode(CODE.filter((c) => c.ref === m.missing)), sources: [], asserted: true, note: "from the code index" };
    return { value: "no element named " + m.missing, sources: [], asserted: false };
  }
  function answer(Q, cfg) {
    const a = Q.a;
    if (Q.kind === "writesTo") {
      const r = resolve(a.name, a.system, cfg); if (!r.el) return missingAnswer(r, cfg, () => "none");
      const rs = RELS.filter((x) => x.from === r.el.id && x.proto === "SQL");
      return { value: srt(rs.map((x) => nm(x.to))), sources: [r.el.id, ...rs.flatMap((x) => [x.id, x.to])], asserted: true };
    }
    if (Q.kind === "contractOps") {
      const r = resolve(a.name, null, cfg); if (!r.el) return missingAnswer(r, cfg, () => "none");
      const cid = (cfg.contracts === "live" ? LIVE : SYNC.copies)[r.el.id], c = CONTRACTS.find((x) => x.id === cid);
      return { value: srt(c.ops), sources: [r.el.id, ...r.via, c.id], asserted: true };
    }
    if (Q.kind === "flowThrough" || Q.kind === "flowContainers") {
      const f = FLOWS.find((x) => x.name === a.flow), paths = cfg.flows === "all" ? f.paths : f.paths.slice(0, 1);
      const elsOf = (p) => new Set(p.steps.flatMap((s) => [relById(s).from, relById(s).to]));
      if (Q.kind === "flowContainers") return { value: srt([...new Set(paths.flatMap((p) => [...elsOf(p)]))].filter((id) => byId(id).lvl === "container").map(nm)), sources: [f.id], asserted: true };
      const r = resolve(a.name, null, cfg), skip = paths.filter((p) => !elsOf(p).has(r.el.id));
      return { value: skip.length ? "no" : "yes", sources: [f.id, ...skip.map((p) => p.id)], asserted: true };
    }
    if (Q.kind === "owners") {
      const rs = a.names.map((n) => resolve(n, null, cfg)), teams = new Set();
      rs.forEach((r) => (cfg.owners === "all" ? r.el.owners : r.el.owners.slice(0, 1)).forEach((t) => teams.add(t)));
      return { value: srt(teams), sources: rs.map((r) => r.el.id), asserted: true };
    }
    if (Q.kind === "callers") {
      const r = resolve(a.name, null, cfg); if (!r.el) return missingAnswer(r, cfg, (refs) => srt(new Set(refs.map((c) => nm(c.in)))));
      const rs = RELS.filter((x) => x.to === r.el.id);
      return { value: srt(rs.map((x) => nm(x.from))), sources: [r.el.id, ...rs.flatMap((x) => [x.id, x.from])], asserted: true };
    }
    if (Q.kind === "protocol") {
      const f = resolve(a.from, null, cfg), t = resolve(a.to, null, cfg);
      if (!t.el) return missingAnswer(t, cfg, (refs) => [...new Set(refs.filter((c) => f.el && c.in === f.el.id).map((c) => c.proto))].join(", ") || "none");
      const rel = RELS.find((x) => x.from === f.el.id && x.to === t.el.id);
      return rel ? { value: rel.proto, sources: [rel.id], asserted: true } : { value: "no relationship", sources: [], asserted: false };
    }
    throw new Error("unknown kind " + Q.kind);
  }

  // ---------- Scoring ----------
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const isContract = (id) => id.includes("#"), isElement = (id) => !!byId(id);
  function scoreCase(Q, cfg) {
    const out = answer(Q, cfg), exp = Q.expect;
    const right = same(out.value, exp.value);
    const srcOk = same(srt(out.sources), srt(exp.sources));
    const wrongEls = out.sources.filter((id) => isElement(id) && !exp.sources.includes(id));
    const stale = out.sources.filter((id) => isContract(id) && LIVE[id.split("#")[0]] !== id);
    const unsourced = out.asserted && out.sources.length === 0;
    return { Q, out, right, srcOk, wrongEls, stale, unsourced, ok: right && srcOk && !stale.length && !unsourced };
  }
  function scoreAll(cfg) {
    const res = QS.map((Q) => scoreCase(Q, cfg));
    return { res, passed: res.filter((x) => x.ok).length, right: res.filter((x) => x.right).length, wrongEls: res.filter((x) => x.wrongEls.length).length, stale: res.filter((x) => x.stale.length).length, unsourced: res.filter((x) => x.unsourced).length };
  }
  const cfgOf = (v) => (v === "Custom" ? custom : BUILDS[v]);
  // Hand marks are re-derived from the model graph with the correct behaviours; any disagreement is shown.
  const handCheck = QS.map((Q) => { const g = answer(Q, CORRECT); return same(g.value, Q.expect.value) && same(srt(g.sources), srt(Q.expect.sources)); });

  // ---------- Exact checks over the model graph ----------
  function modelChecks() {
    const ids = new Set(ELS.map((e) => e.id)), out = [];
    const badEnds = RELS.filter((r) => !ids.has(r.from) || !ids.has(r.to));
    out.push({ name: "Relationships whose both ends exist", n: RELS.length - badEnds.length, of: RELS.length, ok: !badEnds.length, detail: badEnds.map((r) => r.id).join(", ") || "all " + RELS.length + " resolve" });
    let steps = 0, breaks = [];
    FLOWS.forEach((f) => f.paths.forEach((p) => p.steps.forEach((s, i) => { steps++; if (!relById(s)) breaks.push(p.id + " step " + (i + 1)); else if (i && relById(p.steps[i - 1]).to !== relById(s).from) breaks.push(p.id + " step " + (i + 1)); })));
    out.push({ name: "Flow steps that follow a relationship and continue from the last hop", n: steps - breaks.length, of: steps, ok: !breaks.length, detail: breaks.join(", ") || "every step chains" });
    const live = ELS.filter((e) => e.lvl === "container" || e.lvl === "component"), dup = [];
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) if (norm(live[i].name) === norm(live[j].name) && sysOf(live[i]) !== sysOf(live[j])) dup.push(live[i].name + " (" + nm(sysOf(live[i])) + ") and " + live[j].name + " (" + nm(sysOf(live[j])) + ")");
    out.push({ name: "Near-duplicate names in different systems", n: dup.length, warn: true, detail: dup.join("; ") || "none" });
    const staleCopies = Object.keys(SYNC.copies).filter((el) => SYNC.copies[el] !== LIVE[el]);
    out.push({ name: "Contracts whose " + SYNC.name + " copy is older than the live one", n: staleCopies.length, warn: true, detail: staleCopies.map((el) => nm(el) + ": copy " + CONTRACTS.find((c) => c.id === SYNC.copies[el]).rev + ", live " + CONTRACTS.find((c) => c.id === LIVE[el]).rev).join("; ") || "none" });
    const split = [];
    FLOWS.forEach((f) => { const sets = f.paths.map((p) => new Set(p.steps.flatMap((s) => [relById(s).from, relById(s).to]))); const all = new Set(sets.flatMap((s) => [...s]));
      [...all].forEach((id) => { const k = sets.filter((s) => s.has(id)).length; if (k < sets.length) split.push(f.name + ": " + nm(id) + " on " + k + " of " + sets.length + " paths"); }); });
    out.push({ name: "Elements on some paths of a flow but not all", n: split.length, warn: true, detail: split.join("; ") || "none" });
    const multi = live.filter((e) => e.owners.length > 1), none = live.filter((e) => !e.owners.length);
    out.push({ name: "Elements owned by more than one team", n: multi.length, warn: true, detail: multi.map((e) => e.name + ": " + e.owners.join(", ")).join("; ") || "none" });
    out.push({ name: "Containers and components with no owning team", n: none.length, warn: true, detail: none.map((e) => e.name).join(", ") || "none" });
    const names = new Set(ELS.map((e) => e.name)), toDeleted = CODE.filter((c) => !names.has(c.ref) && DELETED.some((d) => d.name === c.ref)), toOld = CODE.filter((c) => !names.has(c.ref) && RENAMES.some((r) => r.from === c.ref));
    out.push({ name: "Code references to elements deleted from the model", n: toDeleted.length, warn: true, detail: toDeleted.map((c) => c.file + " (" + c.ref + ")").join("; ") || "none" });
    out.push({ name: "Code references that use an old element name", n: toOld.length, warn: true, detail: toOld.map((c) => c.file + " (" + c.ref + ")").join("; ") || "none" });
    return out;
  }

  // ---------- Rendering ----------
  const POS = { P1: [1, 0], P2: [4, 0], S3: [3, 0], C1: [0, 1], C2: [2, 1], C15: [4, 1], C3: [0, 2], C5: [2, 2], C14: [4, 2], C4: [0, 3], C6: [1, 3], C9: [2, 3], C7: [3, 3], C13: [4, 3], C8: [0, 4], C11: [1, 4], C12: [2, 4], C10: [3, 4] };
  const BW = 124, BH = 40, xy = (id) => { const p = POS[id]; return [16 + p[0] * 150 + BW / 2, 14 + p[1] * 78 + BH / 2]; };
  const onDiagram = (id) => (byId(id) && byId(id).lvl === "component" ? byId(id).parent : id);
  function diagram() {
    const good = hl ? new Set(hl.good.map(onDiagram)) : new Set(), bad = hl ? new Set(hl.bad.map(onDiagram)) : new Set();
    const edge = (r) => { const [x1, y1] = xy(r.from), [x2, y2] = xy(r.to), dx = x2 - x1, dy = y2 - y1, t = Math.min(BW / 2 / Math.abs(dx || 1e-9), BH / 2 / Math.abs(dy || 1e-9));
      const col = bad.has(r.id) ? "var(--bad)" : good.has(r.id) ? "var(--good)" : "#b9b6ac", w = good.has(r.id) || bad.has(r.id) ? 2.6 : 1.2;
      return `<line x1="${x1 + dx * t}" y1="${y1 + dy * t}" x2="${x2 - dx * t}" y2="${y2 - dy * t}" stroke="${col}" stroke-width="${w}" marker-end="url(#vdx-arr)"><title>${esc(r.id + " " + nm(r.from) + " to " + nm(r.to) + ", " + r.proto)}</title></line>`; };
    const box = (id) => { const e = byId(id), [cx, cy] = xy(id), x = cx - BW / 2, y = cy - BH / 2, st = bad.has(id) ? "var(--bad)" : good.has(id) ? "var(--good)" : e.ext ? "#8a8d99" : "#c9c6bb";
      const fill = e.lvl === "person" ? "#f3f2ed" : e.ext ? "#eeeef2" : "#ffffff";
      return `<g><rect x="${x}" y="${y}" width="${BW}" height="${BH}" rx="${e.lvl === "person" ? 18 : 7}" fill="${fill}" stroke="${st}" stroke-width="${good.has(id) || bad.has(id) ? 2.6 : 1.2}" ${e.ext ? 'stroke-dasharray="4 3"' : ""}/><text x="${cx}" y="${cy + 4}" font-size="11.5" text-anchor="middle" fill="#17181c">${esc(e.name)}</text><title>${esc(e.id + " " + e.name + (e.tech ? ", " + e.tech : "") + (e.desc ? ", " + e.desc : ""))}</title></g>`; };
    const bounds = `<rect x="8" y="88" width="590" height="388" rx="10" fill="none" stroke="#2f5bea" stroke-dasharray="6 4" opacity=".45"/><text x="16" y="484" font-size="10.5" fill="#2f5bea">Rentals Platform (system boundary)</text>
      <rect x="608" y="88" width="140" height="310" rx="10" fill="none" stroke="#8a5a00" stroke-dasharray="6 4" opacity=".45"/><text x="614" y="410" font-size="10.5" fill="#8a5a00">Reporting</text>`;
    const rels = RELS.filter((r) => POS[r.from] && POS[r.to]);
    return `<svg viewBox="0 0 760 492" width="100%" style="max-width:760px" role="img" aria-label="Container diagram of the invented model"><defs><marker id="vdx-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#8a8d99"/></marker></defs>${bounds}${rels.map(edge).join("")}${Object.keys(POS).map(box).join("")}</svg>`;
  }
  const fmtVal = (v) => (Array.isArray(v) ? (v.length ? v.join(", ") : "none") : v);
  const srcLabel = (id) => (byId(id) ? byId(id).name : relById(id) ? id + " (" + nm(relById(id).from) + " to " + nm(relById(id).to) + ")" : id.includes("#") ? nm(id.split("#")[0]) + " contract " + CONTRACTS.find((c) => c.id === id).rev : FLOWS.find((f) => f.id === id) ? FLOWS.find((f) => f.id === id).name + " flow" : FLOWS.flatMap((f) => f.paths.map((p) => [p.id, f.name + " " + p.name])).filter((p) => p[0] === id).map((p) => p[1])[0] || id);
  const srcList = (xs) => (xs.length ? xs.map((id) => `<span class="mono">${esc(id)}</span> ${esc(srcLabel(id))}`).join("<br>") : '<span class="note">none</span>');

  function render() {
    $("vdx-tabs").innerHTML = [...Object.keys(BUILDS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("vdx-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(BUILDS[BASE]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("vdx-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.passed === QS.length ? "good" : "warn"})">${A.passed}<small> / ${QS.length}</small></div><div class="small note">questions passed (right answer, exact sources)</div></div>`
      + stat(A.wrongEls, A.wrongEls === 1 ? "answer citing a wrong element" : "answers citing wrong elements", A.wrongEls)
      + stat(A.stale, A.stale === 1 ? "answer from a stale contract" : "answers from stale contracts", A.stale)
      + stat(A.unsourced, A.unsourced === 1 ? "answer given without a source" : "answers given without a source", A.unsourced);
    if (ver === BASE) $("vdx-reg").textContent = BASE + " is the baseline. A question passes when the answer equals the hand mark and the cited elements are exactly the ones marked.";
    else { const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.Q.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.Q.id);
      $("vdx-reg").innerHTML = `Against ${BASE}: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`; }
    const traps = [...new Set(QS.map((Q) => Q.trap))];
    $("vdx-traps").innerHTML = `<div class="label">Questions passed, by planted case</div>` + traps.map((t) => { const xs = A.res.filter((x) => x.Q.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`; }).join("");
    $("vdx-qs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const Q = x.Q, i = QS.indexOf(Q);
      const pills = [x.right ? '<span class="pill good">right answer</span>' : '<span class="pill bad">wrong answer</span>', x.right && !x.srcOk ? '<span class="pill warn">sources differ</span>' : "", x.wrongEls.length ? '<span class="pill bad">wrong element</span>' : "", x.stale.length ? '<span class="pill bad">stale contract</span>' : "", x.unsourced ? '<span class="pill bad">no source</span>' : ""].join(" ");
      const call = JSON.stringify({ tool: TOOLNAME[Q.kind], arguments: Q.a });
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${Q.id} · ${esc(Q.ask)}</b><span><span class="pill info">${Q.trap}</span> ${pills}</span></div>
        <div class="small mono" style="margin-top:6px;color:var(--muted)">${esc(call)}</div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">${esc(ver)} answered</div><div><b>${esc(fmtVal(x.out.value))}</b>${x.out.note ? ` <span class="note small">(${esc(x.out.note)})</span>` : ""}</div><div class="small" style="margin-top:4px">${srcList(x.out.sources)}</div></div>
        <div><div class="label">Hand-marked answer</div><div><b>${esc(fmtVal(Q.expect.value))}</b></div><div class="small" style="margin-top:4px">${srcList(Q.expect.sources)}</div><div class="note small" style="margin-top:4px">${handCheck[i] ? "Re-derived from the model graph: agrees." : "Re-derived from the model graph: DISAGREES."}</div></div></div>
        <button class="btn ghost small" data-hl="${Q.id}" style="margin-top:8px">Show on diagram</button></div>`;
    }).join("") || '<p class="note">Every question passes for this build.</p>';
    $("vdx-diagram").innerHTML = diagram();
    $("vdx-hlnote").textContent = hl ? hl.label : "Pick a flow path, or press Show on diagram under a question. Green: hand-marked sources. Red: elements this build cited that it should not have.";
  }
  function renderStatic() {
    $("vdx-custom").innerHTML = `<div class="label">Build your own resolver behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="vdx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("vdx-hlsel").innerHTML = `<option value="">no highlight</option>` + FLOWS.flatMap((f) => f.paths.map((p) => `<option value="${p.id}">${esc(f.name + ", " + p.name)}</option>`)).join("");
    const checks = modelChecks();
    $("vdx-checks").innerHTML = `<div class="label">Exact checks over the model graph</div>` + checks.map((c) => `<div class="row small" style="justify-content:space-between;gap:8px;margin:6px 0;align-items:flex-start"><span style="flex:1">${esc(c.name)}<br><span class="note small">${esc(c.detail)}</span></span><span class="pill ${c.warn ? (c.n ? "warn" : "good") : c.ok ? "good" : "bad"} mono">${c.of !== undefined ? c.n + " / " + c.of : c.n}</span></div>`).join("");
    const lv = (l) => ELS.filter((e) => e.lvl === l).length;
    $("vdx-levels").innerHTML = `<div class="label">One model, every level</div><div class="small">${lv("person")} people, ${lv("system")} systems (1 external), ${lv("container")} containers, ${lv("component")} components, ${RELS.length} relationships, ${CONTRACTS.length} contract revisions on ${Object.keys(LIVE).length} containers, ${FLOWS.length} flows with ${FLOWS.reduce((s, f) => s + f.paths.length, 0)} paths, ${CHANGESETS.length} change sets.</div>
      <div class="small" style="margin-top:8px">Components of Payments API: ${ELS.filter((e) => e.parent === "C5").map((e) => esc(e.name)).join(", ")}.</div><p class="note small" style="margin:8px 0 0">Invented model for an invented bike rental business.</p>`;
    const T = (cols, rows) => `<div class="tablewrap" style="margin-top:6px"><table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td class="small">${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    $("vdx-model").innerHTML = `<div class="label" style="margin-top:10px">Elements</div>` + T(["id", "level", "name", "in", "owners"], ELS.map((e) => [e.id, e.lvl + (e.ext ? " (external)" : ""), e.name, e.sys ? nm(e.sys) : e.parent ? nm(e.parent) : "none", e.owners ? e.owners.join(", ") || "none" : "none"]))
      + `<div class="label" style="margin-top:10px">Relationships</div>` + T(["id", "from", "to", "protocol", "what"], RELS.map((r) => [r.id, nm(r.from), nm(r.to), r.proto, r.desc]))
      + `<div class="label" style="margin-top:10px">Contracts</div>` + T(["id", "element", "revision", "operations", "state"], CONTRACTS.map((c) => [c.id, nm(c.el) + (c.nameThen ? " (then " + c.nameThen + ")" : ""), c.rev, c.ops.join(", "), (LIVE[c.el] === c.id ? "live" : "superseded") + (SYNC.copies[c.el] === c.id ? ", in " + SYNC.name : "")]))
      + `<div class="label" style="margin-top:10px">Flows</div>` + T(["path", "hops"], FLOWS.flatMap((f) => f.paths.map((p) => [f.name + ", " + p.name, [relById(p.steps[0]).from, ...p.steps.map((s) => relById(s).to)].map(nm).join(" > ")])))
      + `<div class="label" style="margin-top:10px">Change sets, renames and deletions</div>` + T(["change set", "date", "what", "status"], CHANGESETS.map((c) => [c.id, c.date, c.title, c.status]))
      + `<div class="label" style="margin-top:10px">Code index</div>` + T(["file", "in container", "mentions", "protocol"], CODE.map((c) => [c.file, nm(c.in), c.ref, c.proto]));
  }
  function wire() {
    $("vdx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("vdx-filter").onchange = () => { onlyBad = $("vdx-filter").value === "bad"; render(); };
    $("vdx-hlsel").onchange = () => { const id = $("vdx-hlsel").value, p = FLOWS.flatMap((f) => f.paths.map((q) => Object.assign({ f }, q))).find((q) => q.id === id);
      hl = p ? { good: p.steps.flatMap((s) => [s, relById(s).from, relById(s).to]), bad: [], label: p.f.name + ", " + p.name + ": " + [relById(p.steps[0]).from, ...p.steps.map((s) => relById(s).to)].map(nm).join(" > ") } : null; render(); };
    $("vdx-qs").onclick = (e) => { const id = e.target.getAttribute && e.target.getAttribute("data-hl"); if (!id) return;
      const x = scoreCase(QS.find((Q) => Q.id === id), cfgOf(ver)), exp = x.Q.expect.sources;
      const expand = (xs) => xs.flatMap((s) => (relById(s) ? [s, relById(s).from, relById(s).to] : FLOWS.find((f) => f.id === s) ? [] : FLOWS.flatMap((f) => f.paths).filter((p) => p.id === s).flatMap((p) => p.steps.flatMap((t) => [t, relById(t).from, relById(t).to])).concat(s.includes("#") ? [s.split("#")[0]] : [s])));
      hl = { good: expand(exp), bad: expand(x.out.sources.filter((s) => !exp.includes(s))), label: id + ": green is what the hand mark cites, red is what " + ver + " cited and should not have." }; $("vdx-hlsel").value = ""; render(); $("vdx-diagram").scrollIntoView({ block: "nearest" }); };
    Object.keys(OPTIONS).forEach((k) => ($("vdx-c-" + k).onchange = () => { custom[k] = $("vdx-c-" + k).value; render(); }));
  }
  document.addEventListener("DOMContentLoaded", () => { renderStatic(); wire(); render(); });
})();
