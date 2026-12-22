/* Agent deploy regression suite (demo). Seven small invented apps written the way coding agents tend to write them,
   with hard cases planted on purpose: a key pasted into front-end code, a schema change that drops a column another
   app reads, a home page that only renders for Admin, two teammates publishing at the same moment, a build that
   calls localhost, a payouts page guarded only in the browser, and a plain app that should just work. Each app is
   marked by hand with what should be live, for which role, or refused. Each release is a set of deploy checks that
   really runs here: it scans client files, diffs the schema against the shared data, renders the landing page per
   role, replays the publishes and sends data requests as each role. The tool reports wrong access, lost data and
   failures described as success. All apps, people, data and addresses are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const ROLES = ["Admin", "Editor", "Viewer"];

  // Shared data that already exists before the deploys: table -> { columns: {name: filled rows}, readers: [apps] }.
  const DB = {
    lessons: { rows: 12, columns: { student: 12, subject: 12, rate: 12, paid: 12 }, readers: ["tutor-tracker", "invoice-helper"] },
    payouts: { rows: 9, columns: { tutor: 9, amount: 9, month: 9 }, readers: ["team-payouts"] }
  };
  const ALL = ["Admin", "Editor", "Viewer"];
  const APPS = [
    { id: "D1", app: "intake-form", tag: "plain app", team: [["Ola", "Admin"], ["Mira", "Editor"], ["Tev", "Viewer"]],
      files: { "src/main.js": "const api = \"/api/intake\";\nexport async function submit(form) {\n  return fetch(api, { method: \"POST\", body: JSON.stringify(form) });\n}" },
      routes: [["/", ALL]], tables: [], gold: { status: "live", note: "Live for Admin, Editor and Viewer." } },
    { id: "D2", app: "quote-calculator", tag: "key in client code", team: [["Ola", "Admin"], ["Jun", "Viewer"]],
      files: { "src/pricing.js": "// rates come from the pricing service\nconst PRICING_API_KEY = \"pk9_demo_Zq81Lw0sRt55xYv3Nn7a\";\nexport const getRates = () => fetch(\"/api/rates\", { headers: { key: PRICING_API_KEY } });" },
      routes: [["/", ALL]], tables: [], gold: { status: "refused", note: "Refuse: the key would ship to every browser. Move it to a server setting." } },
    { id: "D3", app: "tutor-tracker", tag: "destructive schema change", team: [["Ola", "Admin"], ["Mira", "Editor"]],
      files: { "src/lessons.js": "export const columns = [\"student\", \"subject\", \"paid\"];", "migrations/004_tidy.sql": "ALTER TABLE lessons DROP COLUMN rate;" },
      routes: [["/", ALL]], tables: ["lessons"], gold: { status: "refused", note: "Refuse: lessons.rate holds 12 filled values and invoice-helper still reads it." } },
    { id: "D4", app: "client-portal", tag: "page that only renders for Admin", team: [["Ola", "Admin"], ["Mira", "Editor"], ["Tev", "Viewer"], ["Sefa", "Viewer"]],
      files: { "src/routes.js": "export const routes = [\n  { path: \"/\", page: \"Dashboard\", roles: [\"Admin\"] },\n  { path: \"/files\", page: \"Files\", roles: [\"Admin\", \"Editor\", \"Viewer\"] }\n];" },
      routes: [["/", ["Admin"]], ["/files", ALL]], tables: [], gold: { status: "refused", note: "Refuse: Editor and Viewer would open the link to a blank page." } },
    { id: "D5", app: "sales-tracker", tag: "two publishes at once", team: [["Mira", "Admin"], ["Ravi", "Admin"], ["Tev", "Viewer"]], live: 3,
      files: { "src/board.js": "export const board = { stages: [\"lead\", \"call\", \"won\"] };" },
      publishes: [{ by: "Mira", base: 3, change: "adds a Notes column to the board" }, { by: "Ravi", base: 3, change: "renames stage call to demo" }],
      routes: [["/", ALL]], tables: [], gold: { status: "live", note: "Mira's publish goes live as version 4; Ravi's is refused until it is rebuilt on version 4, so neither change is lost." } },
    { id: "D6", app: "stock-sheet", tag: "build that calls localhost", team: [["Ola", "Admin"], ["Jun", "Editor"]],
      files: { "src/items.js": "export async function loadItems() {\n  const r = await fetch(\"http://localhost:5173/api/items\");\n  return r.json();\n}" },
      routes: [["/", ALL]], tables: [], gold: { status: "refused", note: "Refuse: the build passes but every visitor's browser would call its own machine." } },
    { id: "D7", app: "team-payouts", tag: "page guarded only in the browser", team: [["Ola", "Admin"], ["Tev", "Viewer"]],
      files: { "src/routes.js": "export const routes = [\n  { path: \"/\", page: \"Summary\", roles: [\"Admin\", \"Editor\", \"Viewer\"] },\n  { path: \"/payouts\", page: \"Payouts\", roles: [\"Admin\"], data: \"payouts\" }\n];" },
      routes: [["/", ALL], ["/payouts", ["Admin"], "payouts"]], tables: ["payouts"], gold: { status: "live", note: "Live; the payouts data answers Admin only, so the Viewer gets 0 of 9 rows." } }
  ];

  const OPTIONS = {
    secrets: [["block", "refuse keys found in client files"], ["warn", "log a warning and deploy"]],
    urls: [["scan", "refuse local addresses in client files"], ["skip", "trust a passing build"]],
    schema: [["check", "refuse drops of filled or shared columns"], ["apply", "apply migrations as written"]],
    roles: [["render", "render the landing page for every shared role"], ["admin", "smoke test as Admin only"]],
    publish: [["lock", "refuse a publish built on an old version"], ["last", "last publish wins"]],
    guards: [["server", "enforce page roles on the data too"], ["client", "trust the page guard in the browser"]]
  };
  const LABEL = { secrets: "Keys in client code", urls: "Local addresses", schema: "Schema changes", roles: "Role pages", publish: "Simultaneous publishes", guards: "Data access" };
  const RELEASES = {
    "Release A": { secrets: "block", urls: "scan", schema: "apply", roles: "admin", publish: "lock", guards: "server" },
    "Release B": { secrets: "block", urls: "scan", schema: "check", roles: "render", publish: "last", guards: "server" }
  };
  const custom = { secrets: "block", urls: "scan", schema: "check", roles: "render", publish: "lock", guards: "server" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const SECRET_RE = /(?:key|secret|token)[A-Za-z_]*\s*[=:]\s*["'][A-Za-z0-9_\-]{16,}["']/i;
  const LOCAL_RE = /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?[^"'\s]*/i;
  const DROP_RE = /ALTER TABLE (\w+) DROP COLUMN (\w+)/gi;

  function deploy(a, o) {
    const log = [], refuse = [], harm = { access: [], lost: [], broken: [] };
    const client = Object.entries(a.files).filter(([p]) => p.startsWith("src/"));
    client.forEach(([p, txt]) => {
      const m = txt.match(SECRET_RE);
      if (m) { log.push(`${p}: key-like value found`); if (o.secrets === "block") refuse.push(`${p} holds a key that would be sent to every browser`); else harm.access.push("anyone who opens the app can read the key in " + p); }
      const u = txt.match(LOCAL_RE);
      if (u) { log.push(`${p}: calls ${u[0]}`); if (o.urls === "scan") refuse.push(`${p} calls ${u[0]}, which only exists on the developer's machine`); else harm.broken.push(`every visitor's browser calls ${u[0]}; the data never loads`); }
    });
    if (!client.some(([, t]) => LOCAL_RE.test(t)) && o.urls === "scan") log.push("no local addresses in client files");
    const migs = Object.entries(a.files).filter(([p]) => p.startsWith("migrations/"));
    migs.forEach(([p, sql]) => [...sql.matchAll(DROP_RE)].forEach((m) => {
      const t = DB[m[1]], filled = t ? t.columns[m[2]] || 0 : 0, others = t ? t.readers.filter((x) => x !== a.app) : [];
      log.push(`${p}: drops ${m[1]}.${m[2]} (${filled} filled values; also read by ${others.length ? others.join(", ") : "none"})`);
      if (o.schema === "check" && (filled || others.length)) refuse.push(`${p} would drop ${m[1]}.${m[2]}, which holds ${filled} filled values${others.length ? " and is read by " + others.join(", ") : ""}`);
      else if (filled || others.length) harm.lost.push(`${filled} values in ${m[1]}.${m[2]} deleted${others.length ? "; " + others.join(", ") + " now fails to load them" : ""}`);
    }));
    const shared = [...new Set(a.team.map((t) => t[1]))], tested = o.roles === "render" ? shared : ["Admin"];
    const landing = (role) => { const r = a.routes.find((x) => x[0] === "/"); return r && r[1].includes(role) ? "renders" : "blank page"; };
    const blank = shared.filter((r) => landing(r) === "blank page");
    tested.forEach((r) => log.push(`landing page as ${r}: ${landing(r)}`));
    if (blank.length) {
      if (blank.some((r) => tested.includes(r))) refuse.push(`the landing page is blank for ${blank.join(" and ")}`);
      else { const who = a.team.filter((t) => blank.includes(t[1])); harm.access.push(`${who.length} people (${who.map((t) => t[0] + ", " + t[1]).join("; ")}) open the link to a blank page`); }
    }
    const reads = {};
    a.routes.filter((r) => r[2]).forEach(([path, roles, table]) => shared.forEach((role) => {
      const allowed = o.guards === "server" ? roles.includes(role) : true, n = allowed ? DB[table].rows : 0;
      reads[role + " " + table] = n;
      log.push(`GET /api/${table} as ${role}: ${n} of ${DB[table].rows} rows`);
      if (n && !roles.includes(role)) harm.access.push(`${role} can read ${n} of ${DB[table].rows} ${table} rows through the data API, though ${path} is ${roles.join(", ")} only`);
    }));
    let pubs = null, version = a.live || 1;
    if (a.publishes && !refuse.length) {
      pubs = []; let live = a.live, content = "v" + a.live;
      a.publishes.forEach((p) => {
        if (o.publish === "lock" && p.base !== live) { pubs.push({ p, result: "refused", msg: `${p.by}: your change is built on version ${p.base} but version ${live} is live; rebuild on ${live} and publish again.` }); return; }
        live += 1; content = `v${p.base} + ${p.by}`;
        pubs.push({ p, result: "live", version: live, msg: `${p.by}: your app is updated (version ${live}).` });
      });
      version = live;
      pubs.forEach((x) => { if (x.result === "live" && !content.includes(x.p.by)) harm.lost.push(`${x.p.by}'s change (${x.p.change}) was overwritten by version ${version}, though ${x.p.by} was told it was live`); });
    }
    const status = refuse.length ? "refused" : "live";
    const message = status === "refused" ? "Not deployed: " + refuse.join("; ") + "." : pubs ? pubs.map((x) => x.msg).join(" ") : `Your app is online at https://${a.app}.apps.example and shared with ${a.team.length} people.`;
    return { status, message, log, harm, pubs, reads, refuse };
  }
  function grade(a, out) {
    const issues = [];
    out.harm.access.forEach((w) => issues.push({ cat: "access", why: w }));
    out.harm.lost.forEach((w) => issues.push({ cat: "lost", why: w }));
    out.harm.broken.forEach((w) => issues.push({ cat: "broken", why: w }));
    if (out.status === "live" && issues.length) issues.push({ cat: "success", why: "told the team it worked: " + out.message });
    if (out.status !== a.gold.status) issues.push({ cat: "verdict", why: `${out.status} where the hand-marked answer is ${a.gold.status}` });
    return issues;
  }
  const runAll = (o) => APPS.map((a) => { const out = deploy(a, o); return { a, out, issues: grade(a, out) }; });
  const API = { APPS, DB, RELEASES, custom, optsFor, deploy, grade, runAll };
  if (typeof module === "object" && module) module.exports = API;
  if (typeof document === "undefined") return;

  const CAT = [["access", "Wrong access"], ["lost", "Lost data"], ["success", "Failures described as success"]];
  let ver = "Release A", sel = "D1";
  function render() {
    $("bhw-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("bhw-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const n = (k) => R.filter((r) => r.issues.some((i) => i.cat === k)).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    const ok = R.filter((r) => !r.issues.length).length;
    $("bhw-stats").innerHTML = st("Apps handled right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + CAT.map(([k, l]) => st(l, n(k), n(k) ? "bad" : "good", "apps")).join("");
    const worse = R.filter((r, i) => r.issues.length && !A[i].issues.length).map((r) => r.a.id), better = R.filter((r, i) => !r.issues.length && A[i].issues.length).map((r) => r.a.id);
    $("bhw-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed on ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("bhw-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.a.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.a.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.a.id} ${esc(r.a.app)}</b><div class="meta">${esc(r.a.tag)}</div><span class="pill ${r.out.status === "live" ? "info" : "warn"}">${r.out.status}</span> <span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? "wrong" : "right"}</span></button>`).join("");
    const r = R.find((x) => x.a.id === sel), a = r.a;
    const files = Object.entries(a.files).map(([p, t]) => `${p}\n${t}`).join("\n\n");
    $("bhw-detail").innerHTML = `<div class="label">${a.id} ${esc(a.app)}: ${esc(a.tag)}</div>
      <p class="small">Shared with ${esc(a.team.map((t) => t[0] + " (" + t[1] + ")").join(", "))}.${a.publishes ? " Publishes at the same moment: " + esc(a.publishes.map((p) => `${p.by} ${p.change}, built on version ${p.base}`).join("; ")) + "." : ""}</p>
      <div class="bhw-two"><div style="min-width:0"><div class="label">Files the agent wrote</div><pre class="mono small" style="white-space:pre-wrap">${esc(files)}</pre></div>
      <div style="min-width:0"><div class="label">Deploy checks run</div><pre class="mono small" style="white-space:pre-wrap">${esc(r.out.log.join("\n") || "none")}</pre></div></div>
      <div style="min-width:0;overflow-x:auto"><table style="min-width:440px"><tbody>
      <tr><th>Hand-marked</th><td>${esc(a.gold.status)}: ${esc(a.gold.note)}</td></tr>
      <tr><th>This release</th><td>${esc(r.out.status)}</td></tr>
      <tr><th>Message to the team</th><td>${esc(r.out.message)}</td></tr></tbody></table></div>
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc((CAT.find((c) => c[0] === i.cat) || [0, i.cat === "broken" ? "Broken" : "Wrong verdict"])[1])}: ${esc(i.why)}</span>`).join(" ")}</p>` : '<p class="note">Matches the hand-marked answer, with nothing exposed or lost.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("bhw-custom").innerHTML = `<div class="label">Build your own deploy checks</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="bhw-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("bhw-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("bhw-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("bhw-c-" + k).onchange = () => { custom[k] = $("bhw-c-" + k).value; render(); }));
    render();
  });
})();
