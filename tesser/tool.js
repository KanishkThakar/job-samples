/* Branch isolation test suite (demo). A fixture repo with five branches worked on in parallel: conflicting migrations,
   seeded marker rows, sign-in cookies and the same ports in every compose file. Two simulated environment releases
   bring the branches up as timed events against one shared world (Compose projects, volumes, Redis, port forwards,
   browser cookie jar); probes then check every branch for data, cache, cookie and port leaks, and time to a running
   dev server. The repo, branches and both releases are simulated. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const BASE = [["001_users", "create users(email)"], ["002_orders", "create orders"], ["003_coupons", "create coupons"]];
  // Fixture repo "shopfront": every branch's compose file asks for Postgres on 5432, Redis on 6379 and the dev server on 3000.
  const BRANCHES = [
    { name: "main", mig: [], seedNote: "" },
    { name: "feat/orders-status", mig: [["004_status_text", "add orders.status text"]], seedNote: "" },
    { name: "fix/orders-status", mig: [["004_status_int", "add orders.status integer"]], seedNote: "" },
    { name: "chore/drop-coupons", mig: [["004_drop_coupons", "drop coupons"]], seedNote: "seed script starts with FLUSHALL" },
    { name: "feat/login-rename", mig: [["004_rename_email", "rename users.email to login"]], seedNote: "" },
  ];
  const slug = (b) => b.replace(/[^a-z0-9]+/g, "-");
  const lastSeg = (b) => b.split("/").pop();
  // What each branch's schema should look like after its own migrations.
  function expectSchema(b) { const s = { users: "email", orders: "no status", coupons: "exists" }; for (const [id] of b.mig) apply(s, id); return s; }
  function apply(s, id) {
    if (id === "004_status_text" || id === "004_status_int") { if (s.orders !== "no status") return `column orders.status already exists (${s.orders})`; s.orders = id === "004_status_text" ? "status text" : "status integer"; }
    if (id === "004_drop_coupons") s.coupons = "dropped";
    if (id === "004_rename_email") { if (s.users !== "email") return "column users.email does not exist"; s.users = "login"; }
    return null;
  }
  // Releases decide names, hosts and ports. Ports in v1 come from a cache file left by an earlier run.
  const RELEASES = {
    "Env v1 (simulated)": { worktree: (b) => `wt/${lastSeg(b)}/`, project: (b) => lastSeg(b), host: () => "localhost", sharedRedis: false, portCache: { "main": 41000, "orders-status": 41001, "drop-coupons": 41002, "login-rename": 41003 } },
    "Env v2 (simulated)": { worktree: (b) => `wt/${slug(b)}/`, project: (b) => "shopfront-" + slug(b), host: (b) => `${slug(b)}.localhost`, sharedRedis: true, portCache: null },
  };
  // Left over from yesterday: a forward on 41003 still points at a deleted branch's dev server on the build machine.
  const STALE_FORWARDS = { 41003: { project: "spike-checkout", branch: "spike/checkout (deleted)" } };

  function simulate(rel, seed) {
    const r = rng(seed), W = { volumes: {}, redis: {}, web: {}, forwards: { ...STALE_FORWARDS }, cookies: {}, log: [] }, events = [], N = BRANCHES.length;
    const cpu = (x) => x * (1 + 0.12 * (N - 1)) * (0.9 + 0.2 * r());       // five branches share the CPU
    const used = new Set(Object.keys(W.forwards).map(Number)); let nextPort = 42000;
    BRANCHES.forEach((b, i) => {
      const P = rel.project(b.name); let t = 0.3 * i + 1.2 * (0.9 + 0.2 * r()); // agents start 0.3 s apart; worktree checkout
      const port = rel.portCache && rel.portCache[P] !== undefined ? rel.portCache[P] : (() => { while (used.has(nextPort)) nextPort++; used.add(nextPort); return nextPort; })();
      const redisName = rel.sharedRedis ? "shared-redis" : P + "_redis", redisDb = rel.sharedRedis ? i : 0;
      events.push({ t, b, kind: "up", P, port, redisName, redisDb });
      t += 3.5 * (0.9 + 0.2 * r()) + (rel.sharedRedis && i > 0 ? 0.1 : 1.0);
      events.push({ t: (t += cpu(0.5 * (BASE.length + b.mig.length))), b, kind: "migrate", P });
      events.push({ t: (t += cpu(2.0)), b, kind: "seed", P, redisName, redisDb });
      events.push({ t: (t += 0.5), b, kind: "signin", host: rel.host(b.name), port });
      events.push({ t: (t += cpu(6.0)), b, kind: "serve", P, port });
    });
    events.sort((a, b) => a.t - b.t);
    const per = Object.fromEntries(BRANCHES.map((b) => [b.name, { errors: [] }]));
    for (const e of events) {
      const me = per[e.b.name];
      if (e.kind === "up") { const existed = !!W.web[e.P]; W.volumes[e.P + "_pgdata"] = W.volumes[e.P + "_pgdata"] || { schema: { users: null, orders: null, coupons: null }, applied: [], markers: [] }; W.redis[e.redisName] = W.redis[e.redisName] || {};
        W.redis[e.redisName][e.redisDb] = W.redis[e.redisName][e.redisDb] || {}; W.web[e.P] = { branch: e.b.name }; Object.assign(me, { P: e.P, port: e.port, redisName: e.redisName, redisDb: e.redisDb, host: null });
        W.log.push(`${e.t.toFixed(1)}s ${e.b.name}: compose up -p ${e.P}${existed ? " (project already exists: reuses its volume, recreates its containers)" : ""}`); }
      if (e.kind === "migrate") { const v = W.volumes[e.P + "_pgdata"]; if (!v.schema.users) v.schema = { users: "email", orders: "no status", coupons: "exists" };
        for (const [id] of BASE.concat(e.b.mig)) { if (v.applied.includes(id)) continue; const err = apply(v.schema, id); if (err) { me.errors.push(`${id}: ${err}`); W.log.push(`${e.t.toFixed(1)}s ${e.b.name}: migration ${id} FAILED, ${err}`); } else v.applied.push(id); } }
      if (e.kind === "seed") { W.volumes[e.P + "_pgdata"].markers.push(e.b.name); const R = W.redis[e.redisName];
        if (e.b.seedNote.includes("FLUSHALL")) { Object.keys(R).forEach((k) => (R[k] = {})); W.log.push(`${e.t.toFixed(1)}s ${e.b.name}: FLUSHALL on ${e.redisName}`); }
        R[e.redisDb]["cache:marker"] = e.b.name; }
      if (e.kind === "signin") { me.host = e.host; (W.cookies[e.host] = W.cookies[e.host] || {}).session = "tok-" + slug(e.b.name); W.log.push(`${e.t.toFixed(1)}s ${e.b.name}: signed in, cookie set for ${e.host} (port ${e.port})`); }
      if (e.kind === "serve") { if (!W.forwards[e.port]) W.forwards[e.port] = { project: e.P }; me.ready = +e.t.toFixed(1); const f = W.forwards[e.port]; W.log.push(`${e.t.toFixed(1)}s ${e.b.name}: dev server up, localhost:${e.port} forwards to ${W.web[f.project] ? (W.web[f.project].branch === e.b.name ? "this branch" : W.web[f.project].branch + "'s server") : f.branch}`); }
    }
    return { W, per };
  }
  // Probes: run from each branch's own endpoints after everything is up. They only read the world.
  function probe(sim) {
    return BRANCHES.map((b) => {
      const me = sim.per[b.name], W = sim.W, v = W.volumes[me.P + "_pgdata"], others = v.markers.filter((m) => m !== b.name), exp = expectSchema(b);
      const schemaOk = ["users", "orders", "coupons"].every((k) => v.schema[k] === exp[k]);
      const rv = ((W.redis[me.redisName] || {})[me.redisDb] || {})["cache:marker"];
      const ck = (W.cookies[me.host] || {}).session, fw = W.forwards[me.port], answer = fw ? (W.web[fw.project] ? W.web[fw.project].branch : fw.branch) : null;
      return { b, ready: me.ready, checks: [
        { k: "data", ok: !others.length && v.markers.includes(b.name), why: others.length ? `sees rows seeded by ${others.join(", ")} (volume ${me.P}_pgdata)` : "own rows missing" },
        { k: "migrations", ok: !me.errors.length && schemaOk, why: me.errors.length ? me.errors.join("; ") : `schema is ${JSON.stringify(v.schema)}, expected ${JSON.stringify(exp)}` },
        { k: "cache", ok: rv === b.name, why: rv ? `cache holds ${rv}'s value` : "cache key gone (flushed by another branch)" },
        { k: "cookie", ok: ck === "tok-" + slug(b.name), why: `session cookie for ${me.host} is ${ck}` },
        { k: "port", ok: answer === b.name, why: `localhost:${me.port} answers from ${answer}` },
      ] };
    });
  }
  const RES = Object.fromEntries(Object.entries(RELEASES).map(([n, rel], i) => { const sim = simulate(rel, 501 + i); return [n, { sim, rows: probe(sim) }]; }));
  const KINDS = { data: "Postgres data", migrations: "Migrations", cache: "Redis cache", cookie: "Sign-in cookie", port: "Port forward" };
  function bars(rows) {
    const W = 680, L = 150, H = rows.length * 26 + 22, mx = Math.max(...Object.values(RES).flatMap((x) => x.rows.map((r) => r.ready))) * 1.08, x = (v) => L + (v / mx) * (W - L - 50);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Time to running dev server per branch">`;
    rows.forEach((r, i) => { const y = 6 + i * 26, bad = r.checks.some((c) => !c.ok); s += `<text x="0" y="${y + 14}" font-size="12" fill="#17181c">${esc(r.b.name)}</text><rect x="${L}" y="${y + 2}" width="${x(r.ready) - L}" height="16" rx="3" fill="${bad ? "#b3261e" : "#1f7a4d"}" opacity="0.8"/><text x="${x(r.ready) + 5}" y="${y + 14}" font-size="11" fill="#5d6170">${r.ready.toFixed(1)} s</text>`; });
    for (let v = 0; v <= mx; v += 5) s += `<text x="${x(v)}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#5d6170">${v}s</text>`;
    return s + "</svg>";
  }
  let cur = Object.keys(RES)[0];
  function render() {
    const { rows, sim } = RES[cur];
    document.getElementById("ts-tabs").innerHTML = Object.keys(RES).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.querySelectorAll("#ts-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; render(); }));
    const leaks = rows.flatMap((r) => r.checks.filter((c) => !c.ok)), byKind = Object.keys(KINDS).map((k) => [k, rows.filter((r) => !r.checks.find((c) => c.k === k).ok).length]);
    const readies = rows.map((r) => r.ready).sort((a, b) => a - b);
    document.getElementById("ts-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Branches fully isolated</div><div class="stat" style="color:${leaks.length ? "var(--bad)" : "var(--good)"}">${rows.filter((r) => r.checks.every((c) => c.ok)).length}/${rows.length}</div><div class="note">All five probes pass from the branch's own endpoints.</div></div>
      <div class="card"><div class="label">Failed probes</div><div class="stat">${leaks.length} <small>of ${rows.length * 5}</small></div><div class="note">${byKind.filter(([, n]) => n).map(([k, n]) => `${KINDS[k]} ${n}`).join(" · ") || "none"}</div></div>
      <div class="card"><div class="label">Time to running dev server</div><div class="stat">${readies[readies.length - 1].toFixed(1)} <small>s for all five · first at ${readies[0].toFixed(1)} s</small></div><div class="note">Five branches started 0.3 s apart on one machine.</div></div></div>`;
    document.getElementById("ts-grid").innerHTML = `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Branch</th><th>Compose project</th>${Object.values(KINDS).map((k) => `<th>${k}</th>`).join("")}</tr>${rows.map((r) => `<tr><td class="mono small">${esc(r.b.name)}</td><td class="mono small">${esc(sim.per[r.b.name].P)}<br><span class="note">${esc(sim.per[r.b.name].host)}:${sim.per[r.b.name].port}</span></td>${r.checks.map((c) => `<td class="small">${c.ok ? '<span class="pill good">isolated</span>' : `<span class="pill bad">leak</span><div class="note">${esc(c.why)}</div>`}</td>`).join("")}</tr>`).join("")}</table></div>`;
    document.getElementById("ts-time").innerHTML = bars(rows);
    document.getElementById("ts-log").textContent = sim.W.log.join("\n");
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ts-fixture").innerHTML = `<div class="tablewrap"><table><tr><th>Branch</th><th>Migrations after the shared 001 to 003</th><th>Seed</th></tr>${BRANCHES.map((b) => `<tr><td class="mono small">${esc(b.name)}</td><td class="small">${b.mig.map((m) => `${m[0]}: ${esc(m[1])}`).join("") || "none"}</td><td class="small">marker row + cache key + sign-in${b.seedNote ? `; ${esc(b.seedNote)}` : ""}</td></tr>`).join("")}</table></div>`;
    render();
  });
})();
