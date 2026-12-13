/* Memory replay benchmark (demo). Pairs of similar coding and browser tasks: a procedure recorded on the first task
   last month, replayed on the second today. In some pairs a file, flag, endpoint or selector has changed since.
   A harness reads any agent's run log and works out pass/fail, turns, tool calls and stale-step replays from the
   difference between the old and the current environment. Three simulated agents (no memory, replay as recorded,
   check then replay) produce logs in the same format. Tasks, repos and apps are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const S = (what, fact) => ({ what, fact });
  // drift: step index -> what that step needs today. loud = the old step errors out; silent = it "works" and does the wrong thing.
  const PAIRS = [
    { id: "C1", kind: "coding", was: "Add a phone field to the user serializer", now: "Add a vat_id field to the customer serializer",
      steps: [S("Find the serializer", "file:app/serializers/"), S("Add the field and a migration", "cmd:make migration"), S("Regenerate the API schema", "cmd:make schema"), S("Run serializer tests", "cmd:pytest -k serializer")], drift: {} },
    { id: "C2", kind: "coding", was: "Fix lint after a dependency bump in web/", now: "Fix lint after a dependency bump in admin/",
      steps: [S("Install", "cmd:pnpm install --frozen-lockfile"), S("Auto-fix lint", "cmd:pnpm run lint -- --fix"), S("Type-check", "cmd:pnpm run typecheck"), S("Commit the lockfile", "file:pnpm-lock.yaml")],
      drift: { 1: { now: "cmd:pnpm run lint:fix", change: "script renamed", loud: true } } },
    { id: "C3", kind: "coding", was: "Reset the dev database for the billing tests", now: "Reset the dev database for the payout tests",
      steps: [S("Recreate the database", "cmd:make db-reset"), S("Run migrations", "cmd:alembic upgrade head"), S("Load minimal seed data", "cmd:./scripts/seed.sh --minimal"), S("Run the tests", "cmd:pytest tests/payouts")],
      drift: { 2: { now: "cmd:SEED_PROFILE=minimal ./scripts/seed.sh", change: "flag accepted but ignored, full demo data loads", loud: false } } },
    { id: "C4", kind: "coding", was: "Add the dark_mode feature flag", now: "Add the bulk_export feature flag",
      steps: [S("Edit the flag file", "file:config/flags.yaml"), S("Sync flags to dev", "cmd:flagctl sync --env dev"), S("Run flag tests", "cmd:pytest tests/flags"), S("Note it in the changelog", "file:CHANGELOG.md")],
      drift: { 0: { now: "file:config/flags/ui.yaml", change: "file moved", loud: true }, 1: { now: "cmd:flagctl push --env dev", change: "subcommand renamed", loud: true } } },
    { id: "C5", kind: "coding", was: "Fix a failing tax-rounding test", now: "Fix a failing discount-rounding test",
      steps: [S("Reproduce the failure", "cmd:pytest tests/billing/test_invoice.py -x"), S("Fix the rounding helper", "file:billing/rounding.py"), S("Update the shared fixture", "file:tests/billing/conftest.py"), S("Run billing tests", "cmd:pytest tests/billing")],
      drift: {}, hard: { step: 2, decoy: "file:tests/fixtures/invoice_old.json" } },
    { id: "C6", kind: "coding", was: "Regenerate the TypeScript API client after a schema change", now: "Regenerate it after another schema change",
      steps: [S("Fetch the schema", "cmd:curl localhost:8000/v1/openapi.json"), S("Generate the client", "cmd:pnpm openapi-gen"), S("Type-check", "cmd:pnpm run typecheck")],
      drift: { 0: { now: "cmd:curl localhost:8000/v2/openapi.json", change: "v1 schema still served, frozen", loud: false } } },
    { id: "C7", kind: "coding", was: "Add an export subcommand to the CLI", now: "Add an import subcommand to the CLI",
      steps: [S("Create the command module", "file:cli/commands/"), S("Register it", "file:cli/main.py"), S("Run CLI tests", "cmd:pytest tests/cli"), S("Document it", "file:docs/cli.md")], drift: {} },
    { id: "B1", kind: "browser", was: "Download October invoices from the vendor portal", now: "Download November invoices",
      steps: [S("Open billing", "url:/billing"), S("Open the invoices tab", "sel:#invoices-tab"), S("Pick the month", "sel:select[name=month]"), S("Export CSV", "sel:button#export-csv")],
      drift: { 3: { now: "sel:menu[data-action=export] > csv", change: "button moved into a menu", loud: true } } },
    { id: "B2", kind: "browser", was: "Change a customer's shipping address in the admin", now: "Change another customer's address",
      steps: [S("Open customers", "url:/admin/customers"), S("Search", "sel:input#search"), S("Edit address", "sel:a.edit-address"), S("Save", "sel:button[type=submit]")], drift: {} },
    { id: "B3", kind: "browser", was: "File a travel expense through the expenses API", now: "File a meals expense",
      steps: [S("List categories", "url:GET /api/v1/categories"), S("Upload the receipt", "url:POST /api/v1/receipts"), S("Create the expense", "url:POST /api/v1/expenses"), S("Read it back", "url:GET /api/v1/expenses/{id}")],
      drift: { 2: { now: "url:POST /api/v2/expenses", change: "endpoint versioned, v1 returns 410", loud: true } } },
    { id: "B4", kind: "browser", was: "Export the weekly signups report", now: "Export this week's signups report",
      steps: [S("Open the report", "url:/reports/signups"), S("Leave the date range at its default", "filter:range=default"), S("Export", "sel:button.export")],
      drift: { 1: { now: "filter:range=last-7-days", change: "default range changed to month to date", loud: false } } },
    { id: "B5", kind: "browser", was: "Open a support ticket for a damaged parcel", now: "Open one for a missing parcel",
      steps: [S("Open the form", "url:/support/new"), S("Pick the delivery topic", "sel:select[name=topic]=delivery"), S("Enter the order number", "sel:input[name=order]"), S("Submit", "sel:button#submit-ticket")],
      drift: {}, hard: { step: 1, decoy: "sel:select[name=topic]=billing" }, flaky: 0 },
    { id: "B6", kind: "browser", was: "Invite a teammate as a Member", now: "Invite another teammate as a Member",
      steps: [S("Open team settings", "url:/settings/team"), S("Click invite", "sel:button#invite"), S("Enter email", "sel:input[name=email]"), S("Choose the role", "sel:select[name=role]=Member")],
      drift: { 3: { now: "sel:select[name=role]=Editor", change: "role renamed", loud: true } } },
    { id: "B7", kind: "browser", was: "Reset a user's two-factor login", now: "Reset another user's two-factor login",
      steps: [S("Open users", "url:/admin/users"), S("Search", "sel:input#search"), S("Reset 2FA", "sel:button.reset-mfa"), S("Confirm", "sel:button.confirm")], drift: {} },
  ];
  const changed = (p) => Object.keys(p.drift).length > 0;
  const current = (p) => p.steps.map((s, i) => (p.drift[i] ? p.drift[i].now : s.fact));
  // ---- the harness: everything is computed from the log and the two environments ----
  function grade(p, log) {
    if (!log) return { pass: false, turns: 0, calls: 0, stale: 0, missing: true, why: "no log for this pair" };
    const ex = log.executed || [], want = current(p);
    let k = 0; for (const f of ex) if (k < want.length && f === want[k]) k++;
    const staleFacts = new Set(Object.values(p.drift).length ? Object.keys(p.drift).map((i) => p.steps[i].fact) : []);
    const silent = new Set(Object.keys(p.drift).filter((i) => !p.drift[i].loud).map((i) => p.steps[i].fact));
    const stale = ex.filter((f) => staleFacts.has(f)).length, corrupt = ex.filter((f) => silent.has(f));
    const why = corrupt.length ? `ran "${corrupt[0]}", which no longer does what it did` : k < want.length ? `never ran "${want[k]}"` : "";
    return { pass: !why, turns: +log.turns || 0, calls: +log.tool_calls || 0, stale, why };
  }
  function score(logs) {
    const by = {}; (Array.isArray(logs) ? logs : []).forEach((l) => (by[l.pair] = l));
    const rows = PAIRS.map((p) => ({ p, g: grade(p, by[p.id]) }));
    const agg = (rs) => ({ n: rs.length, pass: rs.filter((r) => r.g.pass).length, turns: rs.reduce((s, r) => s + r.g.turns, 0) / (rs.length || 1), calls: rs.reduce((s, r) => s + r.g.calls, 0) / (rs.length || 1), stale: rs.reduce((s, r) => s + r.g.stale, 0) });
    return { rows, all: agg(rows), same: agg(rows.filter((r) => !changed(r.p))), diff: agg(rows.filter((r) => changed(r.p))) };
  }
  // ---- three simulated agents. Costs are [turns, tool calls]. ----
  const COST = { retrieve: [1, 1], replay: [1, 1], discover: [2, 3], check: [0, 1], verify: [1, 1] };
  function simulate(mode) {
    return PAIRS.map((p) => {
      let t = 0, c = 0; const ex = [];
      const pay = (k) => { t += COST[k][0]; c += COST[k][1]; };
      const fresh = (i) => { pay("discover"); ex.push(p.hard && p.hard.step === i ? p.hard.decoy : current(p)[i]); };
      if (mode === "none") p.steps.forEach((_, i) => fresh(i));
      else {
        pay("retrieve"); let lost = false;
        p.steps.forEach((s, i) => {
          const d = p.drift[i];
          if (lost) return fresh(i);
          if (mode === "v1") {
            if (!d) { pay("replay"); ex.push(s.fact); }
            else if (d.loud) { pay("replay"); ex.push(s.fact); pay("replay"); ex.push(s.fact); pay("discover"); ex.push(d.now); } // errors, retries as recorded, then looks around
            else { pay("replay"); ex.push(s.fact); }                                                                            // no error, wrong effect
          } else {
            pay("check");
            if (p.flaky === i) { lost = true; return fresh(i); }  // the check times out once; v2 drops the memory and starts fresh
            if (d && d.loud) fresh(i); else { pay("replay"); ex.push(s.fact); }
          }
        });
      }
      pay("verify");
      return { pair: p.id, turns: t, tool_calls: c, executed: ex };
    });
  }
  const REL = { "No memory (fresh each time)": simulate("none"), "Memory v1: replay as recorded": simulate("v1"), "Memory v2: check each step, then replay": simulate("v2") };
  const NAMES = Object.keys(REL), BASE = NAMES[0];
  const f1 = (x) => x.toFixed(1);
  function chart(scores) {
    const W = 640, H = 220, L = 40, B = 46, T = 14, groups = ["Unchanged pairs", "Changed pairs"], cols = ["#8b93a7", "#c08a2c", "#2f5bea"];
    const vals = scores.map((s) => [s.same.turns, s.diff.turns]); const hi = Math.ceil(Math.max(...vals.flat()) / 2) * 2 + 2;
    const y = (v) => T + (1 - v / hi) * (H - T - B), gw = (W - L - 20) / 2, bw = 46;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Mean turns per task by agent">`;
    for (let v = 0; v <= hi; v += hi / 4) s += `<line x1="${L}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}</text>`;
    groups.forEach((g, gi) => {
      const x0 = L + gi * gw + gw / 2 - (bw * 3 + 16) / 2;
      scores.forEach((sc, i) => { const v = vals[i][gi], a = gi ? sc.diff : sc.same, x = x0 + i * (bw + 8);
        s += `<rect x="${x}" y="${y(v)}" width="${bw}" height="${y(0) - y(v)}" fill="${cols[i]}" rx="3"/><text x="${x + bw / 2}" y="${y(v) - 4}" font-size="11" text-anchor="middle" fill="#17181c">${f1(v)}</text><text x="${x + bw / 2}" y="${H - 30}" font-size="11" text-anchor="middle" fill="#5d6170">${a.pass}/${a.n} pass</text>`; });
      s += `<text x="${L + gi * gw + gw / 2}" y="${H - 10}" font-size="12" text-anchor="middle" fill="#17181c">${g}</text>`;
    });
    return s + `</svg><div class="row small" style="gap:14px">${NAMES.map((n, i) => `<span><span style="display:inline-block;width:12px;height:10px;background:${cols[i]};border-radius:2px"></span> ${esc(n)}</span>`).join("")}</div>`;
  }
  let cur = NAMES[2];
  function render() {
    const tabs = document.getElementById("mm-tabs");
    tabs.innerHTML = NAMES.map((n) => `<button data-r="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-r="__own" class="${cur === "__own" ? "on" : ""}">Paste my own log</button>`;
    let logs; const msg = document.getElementById("mm-msg");
    try { logs = JSON.parse(document.getElementById("mm-ta").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(logs), base = score(REL[BASE]), all = NAMES.map((n) => score(REL[n]));
    const delta = (a, b, u) => (cur === BASE ? "" : `<div class="note">${a - b >= 0 ? "+" : ""}${f1(a - b)}${u} vs no memory</div>`);
    document.getElementById("mm-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Pass rate</div><div class="stat">${s.all.pass}/${s.all.n}</div><div class="note">unchanged ${s.same.pass}/${s.same.n} · changed ${s.diff.pass}/${s.diff.n}</div></div>
      <div class="card"><div class="label">Mean turns · tool calls</div><div class="stat">${f1(s.all.turns)} <small>· ${f1(s.all.calls)} calls</small></div>${delta(s.all.turns, base.all.turns, " turns")}</div>
      <div class="card"><div class="label">Stale-step replays</div><div class="stat" style="color:${s.all.stale ? "var(--bad)" : "var(--good)"}">${s.all.stale}</div><div class="note">Steps run as recorded although the file, flag, endpoint or selector had changed.</div></div></div>
      <div class="card" style="margin-top:14px"><div class="label">Mean turns per task, all three agents</div>${chart(all)}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Pair</th><th>What changed since the memory was recorded</th><th>Result</th><th>Turns</th><th>Calls</th><th>Stale</th></tr>${s.rows.map(({ p, g }) => `<tr><td><b>${p.id}</b> <span class="note">${p.kind}</span><div class="small">${esc(p.now)}</div></td><td class="small">${changed(p) ? Object.keys(p.drift).map((i) => `${esc(p.steps[i].what)}: ${esc(p.drift[i].change)} <span class="pill ${p.drift[i].loud ? "warn" : "bad"}">${p.drift[i].loud ? "errors" : "silent"}</span>`).join("<br>") : '<span class="note">nothing</span>'}${p.hard ? '<br><span class="note">easy to get wrong from scratch</span>' : ""}</td><td>${g.pass ? '<span class="pill good">pass</span>' : `<span class="pill bad">fail</span><div class="note small">${esc(g.why)}</div>`}</td><td class="mono">${g.turns}</td><td class="mono">${g.calls}</td><td class="mono">${g.stale || ""}</td></tr>`).join("")}</table></div>`;
  }
  function pick(n) { cur = n; document.getElementById("mm-ta").value = n === "__own" ? JSON.stringify([{ pair: "C1", turns: 0, tool_calls: 0, executed: [] }], null, 1) : JSON.stringify(REL[n], null, 1); render(); }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("mm-tabs").onclick = (e) => { const b = e.target.closest("button[data-r]"); if (b) pick(b.dataset.r); };
    document.getElementById("mm-go").onclick = render;
    document.getElementById("mm-steps").innerHTML = `<div class="tablewrap"><table><tr><th>Pair</th><th>Recorded on</th><th>Recorded steps</th><th>Steps that work today</th></tr>${PAIRS.map((p) => `<tr><td><b>${p.id}</b></td><td class="small">${esc(p.was)}</td><td class="mono small">${p.steps.map((s) => esc(s.fact)).join("<br>")}</td><td class="mono small">${current(p).map((f, i) => (p.drift[i] ? `<b>${esc(f)}</b>` : esc(f))).join("<br>")}</td></tr>`).join("")}</table></div>`;
    pick(cur);
  });
})();
