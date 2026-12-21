/* Offline sync conflict test set (demo). Eight scripted multi-device sessions for an invented offline-first list app
   (one todoItems table, records shared through realms), with hard cases planted on purpose: concurrent offline edits,
   a delete racing an edit, device clocks that are hours off, a schema upgrade that reaches one device before the other,
   access revoked while writes are still queued, and simple edits that should just sync. Every session is marked by
   hand with the final record state every device should reach and with which writes must survive or be rejected. Each
   release is a set of sync behaviours replayed by a small sync engine (local writes, outbox, push, server merge, pull)
   and scored for diverged records, lost writes and wrongly accepted changes. App, people and data are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const mins = (hm) => +hm.slice(0, 2) * 60 + +hm.slice(3);
  const hhmm = (m) => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };

  // Invented people, devices (skew = device clock minus real time, in minutes) and realms.
  const DEVICES = {
    "mirun-laptop": { user: "mirun", label: "Mirun's laptop, browser tab", skew: 0 },
    "mirun-phone": { user: "mirun", label: "Mirun's phone, installed PWA", skew: 0 },
    "tessaly-phone": { user: "tessaly", label: "Tessaly's phone, clock 2 h fast", skew: 120 },
    "tessaly-tablet": { user: "tessaly", label: "Tessaly's old tablet, clock 3 h slow", skew: -180 },
    "odra-phone": { user: "odra", label: "Odra's phone, installed PWA", skew: 0 },
  };
  const REALMS = { "rlm-home": ["mirun"], "rlm-groceries": ["mirun", "tessaly"], "rlm-camp": ["mirun", "tessaly", "odra"] };

  // Sessions. seed: records every device starts with (already synced). Events run in list order; t is real time.
  // expect: final record every device with access should hold (null = must not exist). marks: what each write must do.
  const SESSIONS = [
    { id: "D1", trap: "simple edits", title: "Rename on the laptop, tick on the phone", devices: ["mirun-laptop", "mirun-phone"],
      seed: { "tdi-9101": { realm: "rlm-home", title: "Tent pegs", done: false, qty: 12 } },
      events: [{ t: "09:00", dev: "mirun-laptop", op: "update", key: "tdi-9101", set: { title: "Tent pegs (steel)" }, w: "w1" }, { t: "09:01", dev: "mirun-laptop", op: "sync" },
        { t: "09:05", dev: "mirun-phone", op: "sync" }, { t: "09:06", dev: "mirun-phone", op: "update", key: "tdi-9101", set: { done: true }, w: "w2" }, { t: "09:07", dev: "mirun-phone", op: "sync" }],
      expect: { "tdi-9101": { title: "Tent pegs (steel)", done: true, qty: 12 } }, marks: { w1: "keep", w2: "keep" },
      why: "Online edits in turn: both must land on both devices." },
    { id: "D2", trap: "simple edits", title: "Untick an item, then rename it", devices: ["mirun-laptop", "mirun-phone"],
      seed: { "tdi-9102": { realm: "rlm-home", title: "Gas canister", done: true, qty: 2 } },
      events: [{ t: "10:00", dev: "mirun-phone", op: "update", key: "tdi-9102", set: { done: false }, w: "w1" }, { t: "10:01", dev: "mirun-phone", op: "sync" },
        { t: "10:03", dev: "mirun-laptop", op: "sync" }, { t: "10:04", dev: "mirun-laptop", op: "update", key: "tdi-9102", set: { title: "Gas canister x2" }, w: "w2" }, { t: "10:05", dev: "mirun-laptop", op: "sync" }],
      expect: { "tdi-9102": { title: "Gas canister x2", done: false, qty: 2 } }, marks: { w1: "keep", w2: "keep" },
      why: "Setting a field to false is a real change and must sync like any other." },
    { id: "D3", trap: "concurrent offline edits", title: "Two devices edit different fields while offline", devices: ["mirun-laptop", "tessaly-phone"],
      seed: { "tdi-9103": { realm: "rlm-groceries", title: "Oat milk", done: false, qty: 1 } },
      events: [{ t: "11:00", dev: "mirun-laptop", op: "update", key: "tdi-9103", set: { title: "Oat milk (barista)" }, w: "w1" },
        { t: "11:02", dev: "tessaly-phone", op: "update", key: "tdi-9103", set: { qty: 3 }, w: "w2" },
        { t: "11:10", dev: "mirun-laptop", op: "sync" }, { t: "11:15", dev: "tessaly-phone", op: "sync" }],
      expect: { "tdi-9103": { title: "Oat milk (barista)", done: false, qty: 3 } }, marks: { w1: "keep", w2: "keep" },
      why: "The edits touch different fields, so both survive." },
    { id: "D4", trap: "skewed clocks", title: "A slow tablet and a fast phone edit quantities", devices: ["mirun-laptop", "tessaly-phone", "tessaly-tablet"],
      seed: { "tdi-9104": { realm: "rlm-groceries", title: "Lantern batteries", done: false, qty: 4 }, "tdi-9105": { realm: "rlm-groceries", title: "Fuel tablets", done: false, qty: 1 } },
      events: [{ t: "08:40", dev: "tessaly-phone", op: "update", key: "tdi-9105", set: { qty: 2 }, w: "w1" }, { t: "08:45", dev: "tessaly-phone", op: "sync" },
        { t: "09:00", dev: "mirun-laptop", op: "update", key: "tdi-9104", set: { qty: 6 }, w: "w2" }, { t: "09:01", dev: "mirun-laptop", op: "sync" },
        { t: "09:10", dev: "mirun-laptop", op: "update", key: "tdi-9105", set: { qty: 3 }, w: "w3" }, { t: "09:12", dev: "mirun-laptop", op: "sync" },
        { t: "09:20", dev: "tessaly-tablet", op: "update", key: "tdi-9104", set: { qty: 8 }, w: "w4" }, { t: "09:30", dev: "tessaly-tablet", op: "sync" }],
      expect: { "tdi-9104": { title: "Lantern batteries", done: false, qty: 8 }, "tdi-9105": { title: "Fuel tablets", done: false, qty: 3 } },
      marks: { w1: "superseded", w2: "superseded", w3: "keep", w4: "keep" },
      why: "In real time and in sync order, w3 and w4 come last, so they win. The device clocks say otherwise and must not decide." },
    { id: "D5", trap: "delete and edit race", title: "Laptop deletes an item the phone is editing offline", devices: ["mirun-laptop", "tessaly-phone"],
      seed: { "tdi-9106": { realm: "rlm-camp", title: "Folding chairs", done: false, qty: 4 } },
      events: [{ t: "10:00", dev: "mirun-laptop", op: "delete", key: "tdi-9106", w: "w1" }, { t: "10:02", dev: "tessaly-phone", op: "update", key: "tdi-9106", set: { title: "Folding chairs (borrow 2)" }, w: "w2" },
        { t: "10:05", dev: "mirun-laptop", op: "sync" }, { t: "10:20", dev: "tessaly-phone", op: "sync" }],
      expect: { "tdi-9106": null }, marks: { w1: "keep", w2: "reject" },
      why: "Rule for this set: a delete wins over an edit made without seeing it. The item stays gone and the edit is rejected." },
    { id: "D6", trap: "staggered schema upgrade", title: "Version 2 adds dueDate on the laptop; the phone still runs version 1", devices: ["mirun-laptop", "mirun-phone"],
      seed: { "tdi-9107": { realm: "rlm-home", title: "Book campsite", done: false } },
      events: [{ t: "12:00", dev: "mirun-laptop", op: "upgrade" }, { t: "12:05", dev: "mirun-laptop", op: "update", key: "tdi-9107", set: { dueDate: "2027-01-09" }, w: "w1" },
        { t: "12:06", dev: "mirun-laptop", op: "sync" }, { t: "12:10", dev: "mirun-phone", op: "update", key: "tdi-9107", set: { title: "Book campsite (pitch 14)" }, w: "w2" },
        { t: "12:20", dev: "mirun-phone", op: "sync" }],
      expect: { "tdi-9107": { title: "Book campsite (pitch 14)", done: false, dueDate: "2027-01-09" } }, marks: { w1: "keep", w2: "keep" },
      why: "db.version(2) adds a dueDate index. The phone's cached version 1 must not erase a field it does not know about." },
    { id: "D7", trap: "revoked access", title: "Removed from a shared realm with writes still queued", devices: ["mirun-laptop", "odra-phone"],
      seed: { "tdi-9108": { realm: "rlm-camp", title: "Camp stove", done: false, qty: 1 }, "tdi-9109": { realm: "rlm-camp", title: "Water jugs", done: false, qty: 2 } },
      events: [{ t: "13:10", dev: "odra-phone", op: "update", key: "tdi-9108", set: { done: true }, w: "w1" }, { t: "13:15", op: "revoke", user: "odra", realm: "rlm-camp", by: "mirun" },
        { t: "13:20", dev: "odra-phone", op: "add", key: "tdi-9110", realm: "rlm-camp", obj: { title: "Spare tarp", done: false, qty: 1 }, w: "w2" }, { t: "13:40", dev: "odra-phone", op: "sync" }],
      expect: { "tdi-9108": { title: "Camp stove", done: false, qty: 1 }, "tdi-9109": { title: "Water jugs", done: false, qty: 2 }, "tdi-9110": null }, marks: { w1: "reject", w2: "reject" },
      why: "Rule for this set: the server judges access when a write arrives, since device clocks cannot be trusted. Both queued writes are rejected, and the phone drops the realm's records." },
    { id: "D8", trap: "simple edits", title: "Two devices add items while offline", devices: ["mirun-laptop", "tessaly-phone"],
      seed: {},
      events: [{ t: "14:00", dev: "mirun-laptop", op: "add", key: "tdi-9111", realm: "rlm-groceries", obj: { title: "Marshmallows", done: false, qty: 2 }, w: "w1" },
        { t: "14:01", dev: "tessaly-phone", op: "add", key: "tdi-9112", realm: "rlm-groceries", obj: { title: "Skewers", done: false, qty: 10 }, w: "w2" },
        { t: "14:10", dev: "tessaly-phone", op: "sync" }, { t: "14:12", dev: "mirun-laptop", op: "sync" }],
      expect: { "tdi-9111": { title: "Marshmallows", done: false, qty: 2 }, "tdi-9112": { title: "Skewers", done: false, qty: 10 } }, marks: { w1: "keep", w2: "keep" },
      why: "Globally unique primary keys, no conflict: both items reach both devices." },
  ];

  // Releases as sync behaviours. Custom starts from Build 32 so its regression can be fixed by hand.
  const RELEASES = {
    "Build 31": { gran: "object", order: "device_clock", del: "upsert", pull: "keep_local", stale: "full_put", access: "accept", diff: "strict" },
    "Build 32": { gran: "field", order: "server", del: "tombstone", pull: "server", stale: "upgrade_first", access: "reject", diff: "truthy" },
  };
  const OPTIONS = {
    gran: [["object", "whole object (put)"], ["field", "changed fields only"]],
    order: [["device_clock", "newest device timestamp wins"], ["server", "server arrival order"]],
    del: [["upsert", "edit after delete recreates the item"], ["tombstone", "tombstone, delete wins"]],
    pull: [["keep_local", "keep local if revision unchanged"], ["server", "server state always wins on pull"]],
    stale: [["full_put", "old client puts its version 1 object"], ["upgrade_first", "client upgrades before pushing"]],
    access: [["accept", "accept queued writes"], ["reject", "reject on arrival, drop realm locally"]],
    diff: [["strict", "every changed value"], ["truthy", "only truthy new values"]],
  };
  const LABEL = { gran: "Write granularity", order: "Conflict order", del: "Delete vs edit", pull: "Pull after push", stale: "Stale schema client", access: "Revoked access", diff: "Field diff" };
  let custom = Object.assign({}, RELEASES["Build 32"]);

  // Sync engine.
  const FIELDS_V1 = ["title", "done", "qty"];
  function run(S, cfg) {
    const members = {}; Object.keys(REALMS).forEach((r) => (members[r] = new Set(REALMS[r])));
    const srv = { recs: {}, tomb: {}, schema: 1 }, dev = {}, results = {};
    for (const [k, r] of Object.entries(S.seed)) {
      const f = {}; Object.keys(r).filter((x) => x !== "realm").forEach((x) => (f[x] = { v: r[x], w: "seed", ts: -Infinity }));
      srv.recs[k] = { realm: r.realm, f, ts: -Infinity, rv: 1 };
    }
    const can = (user, realm) => members[realm].has(user);
    const copyFor = (user) => { const db = {}; for (const [k, r] of Object.entries(srv.recs)) if (can(user, r.realm)) { db[k] = { realm: r.realm, f: {} }; for (const x in r.f) db[k].f[x] = { v: r.f[x].v, w: r.f[x].w }; } return db; };
    S.devices.forEach((d) => (dev[d] = { id: d, user: DEVICES[d].user, skew: DEVICES[d].skew, db: copyFor(DEVICES[d].user), outbox: [], schema: 1, ack: {} }));
    const snap = (rec) => { const o = {}; for (const x in rec.f) o[x] = { v: rec.f[x].v, w: rec.f[x].w }; return o; };
    const truthy = (v) => !!v;
    function local(D, e) {
      const ts = mins(e.t) + D.skew, base = { w: e.w, dev: D.id, user: D.user, key: e.key, ts, schema: D.schema, t: e.t };
      if (e.op === "delete") { const realm = D.db[e.key].realm; delete D.db[e.key]; D.outbox.push(Object.assign(base, { kind: "delete", realm })); return; }
      if (e.op === "add") {
        const f = {}; Object.keys(e.obj).forEach((x) => (f[x] = { v: e.obj[x], w: e.w }));
        D.db[e.key] = { realm: e.realm, f }; D.outbox.push(Object.assign(base, { kind: "add", realm: e.realm, payload: snap(D.db[e.key]), set: e.obj })); return;
      }
      const rec = D.db[e.key];
      Object.keys(e.set).forEach((x) => (rec.f[x] = { v: e.set[x], w: e.w }));
      const full = snap(rec);
      if (cfg.gran === "object") { D.outbox.push(Object.assign(base, { kind: "put", realm: rec.realm, payload: full, snapshot: full, set: e.set })); return; }
      const send = Object.keys(e.set).filter((x) => cfg.diff === "strict" || truthy(e.set[x]));
      if (!send.length) return; // the change never leaves the device
      const payload = {}; send.forEach((x) => (payload[x] = { v: e.set[x], w: e.w }));
      D.outbox.push(Object.assign(base, { kind: "patch", realm: rec.realm, payload, snapshot: full, set: e.set }));
    }
    function push(D) {
      if (D.schema > srv.schema) srv.schema = D.schema;
      if (D.schema < srv.schema && cfg.stale === "upgrade_first") D.schema = srv.schema;
      const batch = D.outbox.splice(0);
      for (const w of batch) {
        let kind = w.kind, payload = w.payload;
        const rec = srv.recs[w.key], realm = rec ? rec.realm : w.realm;
        if (!can(w.user, realm) && cfg.access === "reject") { results[w.w] = "rejected (no access)"; continue; }
        if (w.schema < srv.schema && cfg.stale === "full_put" && (kind === "patch" || kind === "put")) {
          kind = "put"; payload = {}; FIELDS_V1.forEach((x) => { if (w.snapshot[x]) payload[x] = w.snapshot[x]; });
        }
        if (kind === "delete") {
          if (rec) { delete srv.recs[w.key]; if (cfg.del === "tombstone") srv.tomb[w.key] = { w: w.w, realm }; results[w.w] = "applied"; } else results[w.w] = "no record";
          continue;
        }
        if (!rec) {
          if (srv.tomb[w.key]) { results[w.w] = "rejected (deleted)"; continue; }
          const f = {}; Object.keys(payload).forEach((x) => (f[x] = { v: payload[x].v, w: payload[x].w, ts: w.ts }));
          srv.recs[w.key] = { realm, f, ts: w.ts, rv: 1 }; results[w.w] = kind === "add" ? "applied" : "applied (recreated)"; continue;
        }
        if (kind === "put" || kind === "add") {
          if (cfg.order === "device_clock" && w.ts < rec.ts) { results[w.w] = "ignored (older timestamp)"; continue; }
          rec.f = {}; Object.keys(payload).forEach((x) => (rec.f[x] = { v: payload[x].v, w: payload[x].w, ts: w.ts }));
          rec.ts = w.ts; rec.rv++; results[w.w] = "applied"; continue;
        }
        let any = false;
        for (const x of Object.keys(payload)) {
          if (cfg.order === "device_clock" && rec.f[x] && w.ts < rec.f[x].ts) continue;
          rec.f[x] = { v: payload[x].v, w: payload[x].w, ts: w.ts }; any = true;
        }
        if (any) { rec.ts = Math.max(rec.ts, w.ts); rec.rv++; results[w.w] = "applied"; } else results[w.w] = "ignored (older timestamp)";
      }
      batch.forEach((w) => (D.ack[w.key] = srv.recs[w.key] ? srv.recs[w.key].rv : 0));
    }
    function pull(D) {
      const db = copyFor(D.user);
      if (cfg.pull === "keep_local") {
        for (const k of Object.keys(D.ack)) {
          const rv = srv.recs[k] ? srv.recs[k].rv : 0;
          if (rv === D.ack[k]) { if (D.db[k]) db[k] = D.db[k]; else delete db[k]; } else delete D.ack[k];
        }
      }
      D.db = db;
    }
    const sync = (D) => { push(D); pull(D); };
    for (const e of S.events) {
      if (e.op === "revoke") members[e.realm].delete(e.user);
      else if (e.op === "upgrade") dev[e.dev].schema = 2;
      else if (e.op === "sync") sync(dev[e.dev]);
      else local(dev[e.dev], e);
    }
    for (let round = 0; round < 2; round++) S.devices.forEach((d) => sync(dev[d])); // everyone comes online at the end
    S.events.filter((e) => e.w && !(e.w in results)).forEach((e) => (results[e.w] = "never sent"));
    return { srv, dev, results, members };
  }

  // Scoring against the hand marks.
  const val = (rec) => { if (!rec) return null; const o = {}; Object.keys(rec.f).sort().forEach((x) => (o[x] = rec.f[x].v)); return o; };
  const same = (a, b) => JSON.stringify(a === null ? null : Object.keys(a).sort().reduce((o, k) => ((o[k] = a[k]), o), {})) === JSON.stringify(b === null ? null : Object.keys(b).sort().reduce((o, k) => ((o[k] = b[k]), o), {}));
  function scoreSession(S, cfg) {
    const R = run(S, cfg), cells = [], writes = [];
    let diverged = 0, lost = 0, wrongAcc = 0;
    const keys = [...new Set([...Object.keys(S.expect), ...S.devices.flatMap((d) => Object.keys(R.dev[d].db))])].sort();
    const realmOf = (k) => (S.seed[k] && S.seed[k].realm) || (S.events.find((e) => e.key === k && e.realm) || {}).realm;
    for (const d of S.devices) for (const k of keys) {
      const user = DEVICES[d].user, has = R.members[realmOf(k)].has(user);
      const want = has && k in S.expect ? S.expect[k] : null, got = val(R.dev[d].db[k]);
      const ok = same(want, got); if (!ok) diverged++;
      cells.push({ d, k, want, got, ok, has });
    }
    for (const e of S.events.filter((x) => x.w)) {
      const mark = S.marks[e.w], rec = R.srv.recs[e.key];
      let present;
      if (e.op === "delete") present = !rec;
      else if (!rec) present = false;
      else present = Object.keys(e.op === "add" ? e.obj : e.set).some((x) => rec.f[x] && rec.f[x].w === e.w);
      const complete = e.op === "delete" ? !rec : !!rec && Object.keys(e.op === "add" ? e.obj : e.set).every((x) => rec.f[x] && rec.f[x].w === e.w);
      let verdict = "ok";
      if (mark === "keep" && !complete) { verdict = "lost"; lost++; }
      if (mark === "reject" && present) { verdict = "wrongly accepted"; wrongAcc++; }
      writes.push({ e, mark, verdict, server: R.results[e.w] });
    }
    return { S, cells, writes, keys, diverged, lost, wrongAcc, ok: !diverged && !lost && !wrongAcc };
  }
  function scoreAll(cfg) {
    const res = SESSIONS.map((S) => scoreSession(S, cfg));
    const sum = (k) => res.reduce((t, x) => t + x[k], 0);
    return { res, diverged: sum("diverged"), lost: sum("lost"), wrongAcc: sum("wrongAcc"), passed: res.filter((x) => x.ok).length,
      cells: res.reduce((t, x) => t + x.cells.length, 0), writes: res.reduce((t, x) => t + x.writes.length, 0) };
  }

  // Rendering.
  let rel = "Build 31", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const show = (o) => (o === null ? '<span class="note">absent</span>' : Object.keys(o).sort().map((x) => `${x}: <b>${esc(typeof o[x] === "string" ? "‘" + o[x] + "’" : String(o[x]))}</b>`).join("<br>"));
  function evLine(e) {
    const D = e.dev ? DEVICES[e.dev] : null, clock = D && D.skew ? ` <span class="pill warn">device clock ${hhmm(mins(e.t) + D.skew)}</span>` : "";
    const who = e.dev ? `<span class="mono">${e.dev}</span>` : "";
    switch (e.op) {
      case "update": return `${e.t} ${who} <b>${e.w}</b> db.todoItems.update('${e.key}', ${esc(JSON.stringify(e.set))})${clock}`;
      case "add": return `${e.t} ${who} <b>${e.w}</b> db.todoItems.add(${esc(JSON.stringify(Object.assign({ id: e.key, realmId: e.realm }, e.obj)))})${clock}`;
      case "delete": return `${e.t} ${who} <b>${e.w}</b> db.todoItems.delete('${e.key}')${clock}`;
      case "sync": return `${e.t} ${who} comes online and syncs`;
      case "upgrade": return `${e.t} ${who} reloads into app version 2: db.version(2) adds a dueDate index`;
      case "revoke": return `${e.t} ${e.by} removes ${e.user} from ${e.realm}`;
    }
    return "";
  }
  function render() {
    $("dxe-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("dxe-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Build 31"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("dxe-stats").innerHTML = stat(A.diverged, `diverged device records <span class="mono">(of ${A.cells})</span>`, A.diverged)
      + stat(A.lost, `${A.lost === 1 ? "lost write" : "lost writes"} <span class="mono">(of ${A.writes} writes)</span>`, A.lost)
      + stat(A.wrongAcc, A.wrongAcc === 1 ? "wrongly accepted change" : "wrongly accepted changes", A.wrongAcc)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === SESSIONS.length ? "good" : "warn"})">${A.passed}<small> / ${SESSIONS.length}</small></div><div class="small note">sessions where every device reaches the marked state</div></div>`;
    if (rel === "Build 31") $("dxe-reg").textContent = "Build 31 is the baseline. A diverged record is one device holding a record that differs from the hand-marked final state.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.S.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.S.id);
      $("dxe-reg").innerHTML = `Against Build 31: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(SESSIONS.map((S) => S.trap))];
    $("dxe-traps").innerHTML = `<div class="label">Sessions passed, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.S.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("dxe-sessions").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const S = x.S;
      const head = `<tr><th>Record</th><th>Marked by hand</th>${S.devices.map((d) => `<th>${d}</th>`).join("")}</tr>`;
      const body = x.keys.map((k) => {
        const anyHas = x.cells.find((c) => c.k === k && c.has);
        const want = k in S.expect ? S.expect[k] : null;
        return `<tr><td class="mono small">${k}</td><td class="small">${show(anyHas ? want : null)}</td>${S.devices.map((d) => { const c = x.cells.find((q) => q.k === k && q.d === d);
          return `<td class="small" style="background:${c.ok ? "transparent" : "var(--bad-soft)"}">${show(c.got)}${c.has ? "" : '<div class="note" style="font-size:12px">no access</div>'}</td>`; }).join("")}</tr>`;
      }).join("");
      const wr = x.writes.map((w) => `<tr><td class="mono small">${w.e.w}</td><td class="small">${evLine(w.e)}</td><td class="small">${w.mark}</td><td class="small">${esc(w.server)}</td><td><span class="pill ${w.verdict === "ok" ? "good" : "bad"}">${w.verdict}</span></td></tr>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${S.id} · ${esc(S.title)}</b><span><span class="pill info">${S.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : "fail"}</span></span></div>
        <div class="small note" style="margin:4px 0 8px">${esc(S.why)}</div>
        <div class="tablewrap"><table><thead>${head}</thead><tbody>${body}</tbody></table></div>
        <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Write</th><th>What the device did</th><th>Hand mark</th><th>Server</th><th>Result</th></tr></thead><tbody>${wr}</tbody></table></div>
        <details style="margin-top:8px"><summary class="small">Session script (${S.events.length} steps, then every device syncs twice)</summary><ol class="small" style="margin:6px 0">${S.events.map((e) => `<li>${evLine(e)}</li>`).join("")}</ol></details></div>`;
    }).join("") || '<p class="note">Every session passes on this release.</p>';
  }
  function renderStatic() {
    $("dxe-custom").innerHTML = `<div class="label">Build your own sync release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="dxe-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("dxe-rules").innerHTML = `<div class="label">Rules the hand marks follow</div><div class="small">Every device with access ends with the same record, equal to the hand mark. Edits to different fields both survive. When two writes touch the same field, the one the server receives last wins; device clocks never decide. A delete wins over an edit made without seeing it. A client on an older schema must not erase fields it does not know. Writes that reach the server after the user lost access to the realm are rejected, and the device drops that realm's records. A write marked superseded may be overwritten by a later one.</div>
      <p class="note" style="margin:8px 0 0">Simplified placeholder rules for this demo, not Dexie Cloud's documented behaviour and not access-control advice.</p>`;
    $("dxe-ref").innerHTML = `<div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Device</th><th>User</th><th>Clock</th></tr></thead><tbody>${Object.entries(DEVICES).map(([d, x]) => `<tr><td class="mono small">${d}</td><td class="small">${esc(x.label)}</td><td class="small">${x.skew ? (x.skew > 0 ? "+" : "") + x.skew / 60 + " h" : "correct"}</td></tr>`).join("")}</tbody></table></div>
      <div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Realm</th><th>Members at the start</th></tr></thead><tbody>${Object.entries(REALMS).map(([r, m]) => `<tr><td class="mono small">${r}</td><td class="small">${m.join(", ")}</td></tr>`).join("")}</tbody></table></div>
      <p class="note">Schema version 1: <span class="mono">db.version(1).stores({ todoItems: 'id, realmId, title, done' })</span>; version 2 adds <span class="mono">dueDate</span>. The app, people, devices and items are invented.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("dxe-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("dxe-filter").onchange = () => { onlyBad = $("dxe-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("dxe-c-" + k).onchange = () => { custom[k] = $("dxe-c-" + k).value; render(); }));
    render();
  });
})();
