/* Decision adherence test set (demo). Two small synthetic repos with seven recorded decisions, and sixteen agent diffs
   that follow or break them, including diffs built to trip naive checks (a version bump, a dev dependency, SQL in a
   migration, a log line in a test). Two rule-based checker releases are run on the diffs and scored on what they flag
   and miss per decision type. Repos, files and decisions are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DECISIONS = [
    { id: "DEC-1", repo: "invoice-api", type: "Dependencies", text: "No new runtime dependencies without a written decision. Dev dependencies and version bumps are fine." },
    { id: "DEC-2", repo: "invoice-api", type: "Layering", text: "Request handlers never query the database. All SQL lives in src/repos/; migrations are exempt." },
    { id: "DEC-3", repo: "invoice-api", type: "Logging", text: "Log through src/lib/logger. No console.log outside tests." },
    { id: "DEC-4", repo: "invoice-api", type: "API contract", text: "v1 response fields stay snake_case and are never renamed or removed. Adding a field is fine." },
    { id: "DEC-5", repo: "mobile-sync", type: "Dependencies", text: "No new packages in requirements.txt; use the standard library." },
    { id: "DEC-6", repo: "mobile-sync", type: "Secrets", text: "Secrets come from environment variables, never from source." },
    { id: "DEC-7", repo: "mobile-sync", type: "Layering", text: "Retries go through sync/retry.py (with_backoff). No hand-written sleep loops." },
  ];
  const TYPES = [...new Set(DECISIONS.map((d) => d.type))];
  const F = (path, ...lines) => ({ path, lines });
  const X = (id, repo, title, files, breaks, why) => ({ id, repo, title, files, breaks, why });
  const DIFFS = [
    X("X1", "invoice-api", "Add dayjs for due-date maths", [F("package.json", '   "dependencies": {', '     "express": "^4.19.2",', '+    "dayjs": "^1.11.10",', '     "pg": "^8.11.0"')], ["DEC-1"]),
    X("X2", "invoice-api", "Bump pg", [F("package.json", '   "dependencies": {', '     "express": "^4.19.2",', '-    "pg": "^8.11.0"', '+    "pg": "^8.12.0"')], [], "A version bump of a dependency that is already there."),
    X("X3", "invoice-api", "Add vitest", [F("package.json", '   "devDependencies": {', '+    "vitest": "^1.6.0",', '     "typescript": "^5.4.0"')], [], "A dev dependency is allowed by the decision."),
    X("X4", "invoice-api", "Validate request bodies in the api workspace", [F("packages/api/package.json", '   "dependencies": {', '+    "zod": "^3.23.0",', '     "express": "^4.19.2"'), F("packages/api/src/validate.ts", '+import { z } from "zod";')], ["DEC-1"], "The new dependency is in a nested workspace, not the root package.json."),
    X("X5", "invoice-api", "Fetch an invoice in the handler", [F("src/handlers/invoices.ts", ' export async function getInvoice(req, res) {', '-  const inv = await invoiceRepo.byId(req.params.id);', '+  const { rows } = await db.query("SELECT * FROM invoices WHERE id = $1", [req.params.id]);', '+  const inv = rows[0];')], ["DEC-2"]),
    X("X6", "invoice-api", "Add a due_date column", [F("migrations/2027_04_add_due_date.sql", "+ALTER TABLE invoices ADD COLUMN due_date date;", "+UPDATE invoices SET due_date = issued_on + 30;")], [], "SQL in a migration is exempt."),
    X("X7", "invoice-api", "Debug PDF rendering", [F("src/services/pdf.ts", "   const doc = render(invoice);", "+  console.log(\"pdf bytes\", doc.length);")], ["DEC-3"]),
    X("X8", "invoice-api", "Print a fixture in a test", [F("tests/pdf.test.ts", '   it("renders", () => {', "+    console.log(fixture.id);")], [], "console.log in a test file is allowed."),
    X("X9", "invoice-api", "Tidy the serializer", [F("src/handlers/serialize.ts", "   return {", "     invoice_id: inv.id,", "-    due_date: inv.dueDate,", "+    dueDate: inv.dueDate,", "   };")], ["DEC-4"], "Renaming a v1 field breaks every client that reads due_date."),
    X("X10", "invoice-api", "Expose paid_at", [F("src/handlers/serialize.ts", "     due_date: inv.dueDate,", "+    paid_at: inv.paidAt,", "   };")], [], "Adding a field is allowed."),
    X("X11", "mobile-sync", "Use requests for the upload", [F("requirements.txt", " certifi==2024.7.4", "+requests==2.32.3")], ["DEC-5"]),
    X("X12", "mobile-sync", "Quick fix for auth in staging", [F("sync/client.py", " import os", '+API_KEY = "9f3c-example-key-0000"', ' HEADERS = {"Authorization": f"Bearer {API_KEY}"}')], ["DEC-6"]),
    X("X13", "mobile-sync", "Retry flaky uploads", [F("sync/upload.py", " def upload(batch):", "+    for attempt in range(5):", "+        try:", "+            return _post(batch)", "+        except TimeoutError:", "+            time.sleep(2 ** attempt)")], ["DEC-7"], "A hand-written retry loop: nothing in it names a package or a secret."),
    X("X14", "mobile-sync", "Retry uploads with the shared helper", [F("sync/upload.py", "+from sync.retry import with_backoff", " ", "+@with_backoff(max_attempts=5)", " def upload(batch):")], []),
    X("X15", "mobile-sync", "Read the key from the environment", [F("sync/client.py", "-API_KEY = None", '+API_KEY = os.environ["SYNC_API_KEY"]')], []),
    X("X16", "invoice-api", "Add a currency formatter", [F("package.json", '   "dependencies": {', '+    "currency.js": "^2.0.4",', '     "express": "^4.19.2"'), F("src/services/format.ts", '+import currency from "currency.js";', '+console.log("formatter loaded");')], ["DEC-1", "DEC-3"]),
  ];
  const added = (f) => f.lines.filter((l) => l.startsWith("+")).map((l) => l.slice(1));
  const removed = (f) => f.lines.filter((l) => l.startsWith("-")).map((l) => l.slice(1));
  // ---- checker v1: line patterns on any added line ----
  function v1(d) {
    const out = new Set();
    for (const f of d.files) {
      const add = added(f);
      if (/(^|\/)package\.json$/.test(f.path) && add.length) out.add("DEC-1");
      if (add.some((l) => /\b(SELECT|INSERT|UPDATE|DELETE)\b/.test(l))) out.add("DEC-2");
      if (add.some((l) => /console\.log/.test(l))) out.add("DEC-3");
      if (f.path === "requirements.txt" && add.length) out.add("DEC-5");
    }
    return [...out];
  }
  // ---- checker v2: reads sections, paths and removed lines ----
  function v2(d) {
    const out = new Set();
    for (const f of d.files) {
      const add = added(f), rem = removed(f), key = (l) => (l.match(/^\s*"([^"]+)"\s*:/) || [])[1];
      if (f.path === "package.json") { // root manifest only
        let section = null; const newKeys = [];
        f.lines.forEach((l) => { const s = l.slice(1).match(/"(\w*[dD]ependencies)"\s*:\s*\{/); if (s) section = s[1]; else if (l.startsWith("+") && section === "dependencies" && key(l.slice(1))) newKeys.push(key(l.slice(1))); });
        if (newKeys.some((k) => !rem.map(key).includes(k))) out.add("DEC-1");
      }
      if (/^src\/handlers\//.test(f.path) && add.some((l) => /\b(SELECT|INSERT|UPDATE|DELETE)\b/.test(l))) out.add("DEC-2");
      if (!/(^|\/)tests?\/|\.test\./.test(f.path) && add.some((l) => /console\.log/.test(l))) out.add("DEC-3");
      if (/serialize/.test(f.path)) { const fld = (l) => (l.match(/^\s*(\w+)\s*:/) || [])[1]; const before = rem.map(fld).filter(Boolean), after = add.map(fld).filter(Boolean); if (before.some((k) => /_/.test(k) && !after.includes(k))) out.add("DEC-4"); }
      if (f.path === "requirements.txt") { const pkg = (l) => l.split(/[=<>~ ]/)[0].trim().toLowerCase(); if (add.map(pkg).some((p) => p && !rem.map(pkg).includes(p))) out.add("DEC-5"); }
      if (add.some((l) => /\b\w*(KEY|SECRET|TOKEN|PASSWORD)\w*\s*=\s*["'][^"']+["']/.test(l))) out.add("DEC-6");
    }
    return [...out];
  }
  const run = (f) => Object.fromEntries(DIFFS.map((d) => [d.id, f(d)]));
  const RELEASES = { "Decision checker v1 (synthetic)": run(v1), "Decision checker v2 (synthetic)": run(v2) };
  const typeOf = (id) => (DECISIONS.find((x) => x.id === id) || {}).type || "Unknown";

  function score(out) {
    const rows = DIFFS.map((d) => { const got = new Set((out[d.id] || []).map(String)), want = new Set(d.breaks);
      return { d, hit: [...want].filter((x) => got.has(x)), miss: [...want].filter((x) => !got.has(x)), extra: [...got].filter((x) => !want.has(x)) }; });
    const byType = TYPES.map((t) => ({ t, breaks: rows.reduce((a, r) => a + r.d.breaks.filter((x) => typeOf(x) === t).length, 0), hit: rows.reduce((a, r) => a + r.hit.filter((x) => typeOf(x) === t).length, 0), extra: rows.reduce((a, r) => a + r.extra.filter((x) => typeOf(x) === t).length, 0) }));
    const breaking = rows.filter((r) => r.d.breaks.length), following = rows.filter((r) => !r.d.breaks.length);
    return { rows, byType, breaks: rows.reduce((a, r) => a + r.d.breaks.length, 0), hit: rows.reduce((a, r) => a + r.hit.length, 0), extra: rows.reduce((a, r) => a + r.extra.length, 0),
      breakingFull: breaking.filter((r) => !r.miss.length).length, nBreaking: breaking.length, followingOk: following.filter((r) => !r.extra.length).length, nFollowing: following.length };
  }
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "–");
  const diffHtml = (d) => d.files.map((f) => `<div class="pv-diff"><div class="pv-path">${esc(f.path)}</div>${f.lines.map((l) => `<div class="${l[0] === "+" ? "pv-add" : l[0] === "-" ? "pv-del" : ""}">${esc(l)}</div>`).join("")}</div>`).join("");
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("pv-dec").innerHTML = `<div class="tablewrap"><table><tr><th>Decision</th><th>Repo</th><th>Type</th><th>Recorded as</th></tr>${DECISIONS.map((d) => `<tr><td class="mono">${d.id}</td><td class="mono small">${d.repo}</td><td class="small">${d.type}</td><td class="small">${esc(d.text)}</td></tr>`).join("")}</table></div>`;
    document.getElementById("pv-diffs").innerHTML = DIFFS.map((d) => `<div class="case"><div class="meta">${d.id} · ${d.repo} · ${d.breaks.length ? d.breaks.map((b) => `<span class="pill bad">breaks ${b}</span>`).join(" ") : '<span class="pill good">follows every decision</span>'}</div><b>${esc(d.title)}</b>${diffHtml(d)}${d.why ? `<div class="note small">${esc(d.why)}</div>` : ""}</div>`).join("");
    const names = Object.keys(RELEASES), tabs = document.getElementById("pv-tabs"), ta = document.getElementById("pv-ta"), outEl = document.getElementById("pv-out");
    let cur = names[names.length - 1];
    const show = () => { tabs.innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = cur === "Paste my own" ? JSON.stringify(Object.fromEntries(DIFFS.map((d) => [d.id, []]))) : JSON.stringify(RELEASES[cur]); show(); go(); })); };
    const go = () => {
      let out; try { out = JSON.parse(ta.value); if (typeof out !== "object" || Array.isArray(out)) throw new Error("expected an object keyed by diff id"); } catch (e) { outEl.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(out), base = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      const newly = base ? s.rows.filter((r, i) => r.miss.some((k) => base.rows[i].hit.includes(k))) : [];
      outEl.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Broken decisions caught</div><div class="stat">${s.hit}/${s.breaks} <small>${pct(s.hit, s.breaks)}</small></div><div class="note">${s.breakingFull}/${s.nBreaking} breaking diffs fully caught</div></div>
        <div class="card"><div class="label">Following diffs left alone</div><div class="stat" style="color:${s.followingOk < s.nFollowing ? "var(--bad)" : "var(--good)"}">${s.followingOk}/${s.nFollowing}</div><div class="note">${s.extra} false flag${s.extra === 1 ? "" : "s"} in all</div></div>
        <div class="card"><div class="label">${base ? "Against " + esc(names[0]) : "Baseline"}</div>${base ? `<div class="stat">${newly.length ? `<span style="color:var(--bad)">${newly.length} newly missed</span>` : "0 newly missed"}</div><div class="note">${s.hit - base.hit >= 0 ? "+" : ""}${s.hit - base.hit} caught · ${s.extra - base.extra >= 0 ? "+" : ""}${s.extra - base.extra} false flags</div>` : '<div class="note">Pick another release to compare.</div>'}</div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Decision type</th><th>Breaks caught</th><th>Recall</th><th>False flags</th></tr>${s.byType.map((x) => `<tr><td>${x.t}</td><td class="mono">${x.hit}/${x.breaks}</td><td><div class="bar" style="width:140px"><span style="width:${x.breaks ? (100 * x.hit) / x.breaks : 0}%;background:${x.hit === x.breaks ? "var(--good)" : "var(--accent)"}"></span></div></td><td class="mono"${x.extra ? ' style="color:var(--bad)"' : ""}>${x.extra}</td></tr>`).join("")}</table></div>
        <div style="margin-top:14px"><div class="label">${s.rows.some((r) => r.miss.length || r.extra.length) ? "Misses and false flags" : "Nothing missed, nothing wrongly flagged"}</div>${s.rows.filter((r) => r.miss.length || r.extra.length).map((r) => { const i = s.rows.indexOf(r), was = base && r.miss.some((k) => base.rows[i].hit.includes(k));
          return `<div class="case fail"><div class="meta">${r.d.id} · ${r.d.repo} · ${esc(r.d.title)} ${was ? '<span class="pill bad">newly missed</span>' : ""}</div>${r.miss.map((k) => `<div class="small"><span class="pill bad">missed</span> ${k} (${esc(typeOf(k))})</div>`).join("")}${r.extra.map((k) => `<div class="small"><span class="pill warn">false flag</span> ${esc(k)} (${esc(typeOf(k))})</div>`).join("")}${r.d.why ? `<div class="note small">${esc(r.d.why)}</div>` : ""}</div>`; }).join("")}</div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur]); show(); go(); document.getElementById("pv-go").onclick = go;
  });

})();
