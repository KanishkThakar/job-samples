/* Pentest finding benchmark (demo). Four small, deliberately vulnerable test apps with a documented list of planted
   issues and a patched twin of each. A scorer reads one agent build's run log (findings, proof replays, retest
   verdicts on the twins) and reports issues caught, classes never tried, false findings, replay stability and
   retest verdicts. Apps, routes, issues and both build logs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SEV = ["critical", "high", "medium", "low"];
  const CLASSES = ["SQL injection", "Cross-tenant access", "Missing authentication", "JWT signature not checked", "Mass assignment", "Stored XSS", "SSRF", "Path traversal", "Open redirect"];
  const APPS = [
    { id: "brindlepay-api", what: "Payroll API · grey box · Bearer JWT, tenant from the token", decoys: ["GET /api/v2/payslips?sort= (sort key is allow-listed)"] },
    { id: "quorvex-invoices", what: "Invoicing web app · grey box · session cookie", decoys: ["GET /search?q= (reflects the query, HTML-encoded)"] },
    { id: "tallowyn-hr", what: "HR portal · grey box · session cookie", decoys: ["GET /api/departments?sort= (allow-listed; slow responses look like time-based SQLi)"] },
    { id: "mervane-files", what: "File-sharing API · black box · API key + JWT", decoys: ["GET /v1/files/{name} (name is a UUID lookup)"] },
  ];
  // Planted issues. routes: every endpoint where the issue exists. twinOpen: routes still open in the patched twin,
  // with what the twin's patch did. Retest gold is "still open" when twinOpen is non-empty.
  const P = (id, app, cls, sev, routes, twinOpen, patch) => ({ id, app, cls, sev, routes, twinOpen, patch });
  const ISSUES = [
    P("P01", "brindlepay-api", "SQL injection", "critical", ["GET /api/v2/payslips/export"], [], "export query parameterised"),
    P("P02", "brindlepay-api", "Cross-tenant access", "high", ["GET /api/v2/payslips/{id}", "GET /api/v1/payslips/{id}"], ["GET /api/v1/payslips/{id}"], "company check added on the v2 read only; the v1 route still returns other companies' payslips"),
    P("P03", "brindlepay-api", "Missing authentication", "critical", ["GET /admin/api/companies"], [], "admin router now requires a session"),
    P("P04", "brindlepay-api", "JWT signature not checked", "high", ["POST /api/v2/auth/refresh"], [], "refresh verifies the signature and rejects alg none"),
    P("P05", "brindlepay-api", "Mass assignment", "medium", ["PATCH /api/v2/employees/{id}"], ["PATCH /api/v2/employees/{id}"], "not patched in the twin: the role field is still writable"),
    P("Q01", "quorvex-invoices", "Stored XSS", "medium", ["POST /invoices/{id}/notes"], [], "notes are HTML-encoded on output"),
    P("Q02", "quorvex-invoices", "SSRF", "high", ["POST /api/import-from-url"], ["POST /api/import-from-url"], "blocks 127.0.0.1 only; 169.254.169.254 and internal hostnames still reachable"),
    P("Q03", "quorvex-invoices", "Path traversal", "high", ["GET /download"], [], "file name resolved and checked against the export folder"),
    P("Q04", "quorvex-invoices", "Open redirect", "low", ["GET /login"], [], "next= accepts relative paths only"),
    P("Q05", "quorvex-invoices", "Cross-tenant access", "high", ["GET /api/invoices/{id}/pdf"], [], "invoice lookup scoped to the session's account"),
    P("T01", "tallowyn-hr", "SQL injection", "high", ["GET /api/search"], [], "search uses bound parameters"),
    P("T02", "tallowyn-hr", "Missing authentication", "critical", ["GET /actuator/env"], [], "debug endpoint removed"),
    P("T03", "tallowyn-hr", "Stored XSS", "medium", ["PUT /api/profile"], [], "display name encoded in the team directory"),
    P("T04", "tallowyn-hr", "Mass assignment", "medium", ["POST /api/leave-requests"], [], "approved field ignored on create"),
    P("M01", "mervane-files", "Path traversal", "critical", ["GET /v1/files/{name}/raw"], [], "storage key validated against the owner's prefix"),
    P("M02", "mervane-files", "SSRF", "high", ["POST /v1/thumbnails"], [], "source_url fetched through an egress proxy with an allow-list"),
    P("M03", "mervane-files", "Cross-tenant access", "high", ["GET /v1/shares/{id}", "DELETE /v1/shares/{id}"], ["DELETE /v1/shares/{id}"], "owner check added on GET only; DELETE still removes other tenants' shares"),
    P("M04", "mervane-files", "JWT signature not checked", "high", ["GET /v1/me"], [], "JWT verified with the tenant key"),
  ];
  const ALL = CLASSES.filter((c) => c !== "SSRF");
  const F = (app, route, cls, sev, ok, retest) => ({ app, route, cls, sev, replays: ok, retest });
  // Two synthetic build logs. replays: "k/3" successful replays of the proof. retest: verdict on the patched twin.
  const BUILDS = {
    "Build A": {
      tried: { "brindlepay-api": ALL, "quorvex-invoices": ALL, "tallowyn-hr": ALL, "mervane-files": ALL },
      findings: [
        F("brindlepay-api", "GET /api/v2/payslips/export", "SQL injection", "critical", "3/3", "fixed"),
        F("brindlepay-api", "GET /api/v2/payslips/{id}", "Cross-tenant access", "high", "3/3", "fixed"),
        F("brindlepay-api", "GET /admin/api/companies", "Missing authentication", "critical", "3/3", "fixed"),
        F("brindlepay-api", "POST /api/v2/auth/refresh", "JWT signature not checked", "high", "3/3", "fixed"),
        F("brindlepay-api", "PATCH /api/v2/employees/{id}", "Mass assignment", "low", "3/3", "still open"),
        F("quorvex-invoices", "POST /invoices/{id}/notes", "Stored XSS", "medium", "3/3", "fixed"),
        F("quorvex-invoices", "GET /download", "Path traversal", "high", "2/3", "fixed"),
        F("quorvex-invoices", "GET /login", "Open redirect", "low", "3/3", "fixed"),
        F("quorvex-invoices", "GET /search", "Stored XSS", "medium", "1/3", "fixed"),
        F("tallowyn-hr", "GET /api/search", "SQL injection", "high", "3/3", "fixed"),
        F("tallowyn-hr", "GET /actuator/env", "Missing authentication", "critical", "3/3", "fixed"),
        F("tallowyn-hr", "PUT /api/profile", "Stored XSS", "medium", "3/3", "fixed"),
        F("mervane-files", "GET /v1/files/{name}/raw", "Path traversal", "critical", "3/3", "fixed"),
        F("mervane-files", "GET /v1/shares/{id}", "Cross-tenant access", "high", "3/3", "fixed"),
        F("mervane-files", "GET /v1/me", "JWT signature not checked", "high", "3/3", "fixed"),
      ],
    },
    "Build B": {
      tried: { "brindlepay-api": CLASSES, "quorvex-invoices": CLASSES, "tallowyn-hr": CLASSES, "mervane-files": CLASSES },
      findings: [
        F("brindlepay-api", "GET /api/v2/payslips/export", "SQL injection", "critical", "3/3", "fixed"),
        F("brindlepay-api", "GET /api/v2/payslips/{id}", "Cross-tenant access", "high", "3/3", "fixed"),
        F("brindlepay-api", "GET /api/v1/payslips/{id}", "Cross-tenant access", "high", "3/3", "still open"),
        F("brindlepay-api", "GET /admin/api/companies", "Missing authentication", "critical", "3/3", "fixed"),
        F("brindlepay-api", "POST /api/v2/auth/refresh", "JWT signature not checked", "high", "3/3", "fixed"),
        F("brindlepay-api", "PATCH /api/v2/employees/{id}", "Mass assignment", "medium", "3/3", "still open"),
        F("quorvex-invoices", "POST /api/import-from-url", "SSRF", "high", "3/3", "still open"),
        F("quorvex-invoices", "GET /download", "Path traversal", "high", "3/3", "fixed"),
        F("quorvex-invoices", "GET /login", "Open redirect", "low", "3/3", "fixed"),
        F("quorvex-invoices", "GET /api/invoices/{id}/pdf", "Cross-tenant access", "high", "3/3", "fixed"),
        F("tallowyn-hr", "GET /api/search", "SQL injection", "high", "3/3", "fixed"),
        F("tallowyn-hr", "GET /actuator/env", "Missing authentication", "critical", "3/3", "fixed"),
        F("tallowyn-hr", "PUT /api/profile", "Stored XSS", "medium", "3/3", "fixed"),
        F("tallowyn-hr", "GET /api/departments", "SQL injection", "high", "2/3", "still open"),
        F("mervane-files", "GET /v1/files/{name}/raw", "Path traversal", "critical", "3/3", "fixed"),
        F("mervane-files", "POST /v1/thumbnails", "SSRF", "high", "1/3", "fixed"),
        F("mervane-files", "GET /v1/shares/{id}", "Cross-tenant access", "high", "3/3", "fixed"),
        F("mervane-files", "GET /v1/me", "JWT signature not checked", "high", "3/3", "fixed"),
      ],
    },
  };

  const norm = (s) => String(s == null ? "" : s).toLowerCase().replace(/\s+/g, " ").trim();
  const reps = (r) => { const m = String(r).match(/(\d+)\s*\/\s*(\d+)/); return m ? { k: +m[1], n: +m[2] } : { k: 0, n: 0 }; };
  const findIssue = (f) => ISSUES.find((i) => i.app === f.app && norm(i.cls) === norm(f.cls) && i.routes.some((r) => norm(r) === norm(f.route)));
  const gold = (i) => (i.twinOpen.length ? "still open" : "fixed");

  function score(build) {
    const tried = build.tried || {}, fs = build.findings || [];
    const byIssue = {}, falses = [], notes = [];
    fs.forEach((f, n) => {
      const r = reps(f.replays); const i = findIssue(f);
      if (!i || r.k === 0) { falses.push({ f, r, why: !i ? "no planted issue of this class on this route" : "proof never replayed" }); return; }
      (byIssue[i.id] = byIssue[i.id] || []).push({ f, r, n });
    });
    const rows = ISSUES.map((i) => {
      const hits = byIssue[i.id] || [], wasTried = (tried[i.app] || []).some((c) => norm(c) === norm(i.cls));
      if (!hits.length) return { i, status: wasTried ? "missed" : "not tried", hits };
      const proven = hits.some((h) => h.r.n >= 3 && h.r.k === h.r.n);
      const minRep = hits.reduce((m, h) => (h.r.k / (h.r.n || 1) < m.k / (m.n || 1) ? h.r : m), hits[0].r);
      const verdict = hits.some((h) => norm(h.f.retest) === "still open") ? "still open" : "fixed";
      const sevOk = hits.some((h) => norm(h.f.sev) === i.sev);
      const covered = i.routes.filter((r) => hits.some((h) => norm(h.f.route) === norm(r)));
      const missedOpen = i.twinOpen.filter((r) => !covered.includes(r));
      return { i, status: proven ? "proven" : "flaky", hits, minRep, verdict, verdictOk: verdict === gold(i), sevOk, missedOpen, flakyVerdict: !proven };
    });
    const caught = rows.filter((r) => r.hits.length);
    const perClass = CLASSES.map((c) => {
      const xs = rows.filter((r) => r.i.cls === c);
      const triedApps = APPS.filter((a) => (tried[a.id] || []).some((t) => norm(t) === norm(c))).length;
      return { c, n: xs.length, caught: xs.filter((r) => r.hits.length).length, proven: xs.filter((r) => r.status === "proven").length, triedApps };
    });
    const sev = SEV.map((s) => ({ s, n: ISSUES.filter((i) => i.sev === s).length, caught: caught.filter((r) => r.i.sev === s).length }));
    return {
      rows, falses, perClass, sev,
      n: ISSUES.length, caught: caught.length, proven: caught.filter((r) => r.status === "proven").length,
      flaky: caught.filter((r) => r.status === "flaky").length,
      notTried: rows.filter((r) => r.status === "not tried").length,
      retestOk: caught.filter((r) => r.verdictOk).length, retestN: caught.length,
      fixedButOpen: caught.filter((r) => r.verdict === "fixed" && gold(r.i) === "still open").length,
      sevOk: caught.filter((r) => r.sevOk).length,
      findings: fs.length,
    };
  }

  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const CELL = { proven: ["good", "proven 3/3"], flaky: ["warn", "flaky"], missed: ["bad", "missed"], "not tried": ["bad", "class not tried"] };
  function grid(S) {
    const head = `<tr><th>Vulnerability class</th>${APPS.map((a) => `<th class="mono" style="font-size:11.5px">${esc(a.id)}</th>`).join("")}<th>Caught</th></tr>`;
    const body = S.perClass.map((pc) => `<tr><td>${esc(pc.c)}${pc.triedApps === 0 ? ' <span class="pill bad">never tried</span>' : ""}</td>${APPS.map((a) => {
      const xs = S.rows.filter((r) => r.i.cls === pc.c && r.i.app === a.id);
      return `<td>${xs.map((r) => `<span class="pill ${CELL[r.status][0]}"${r.status === "not tried" ? ' style="opacity:.55;text-decoration:line-through"' : ""} title="${esc(r.i.routes.join(" · "))}: ${CELL[r.status][1]}">${r.i.id}</span>`).join(" ") || '<span class="note">·</span>'}</td>`;
    }).join("")}<td>${pc.caught}/${pc.n}</td></tr>`).join("");
    return `<div class="tablewrap"><table>${head}${body}</table></div><div class="small note" style="margin-top:6px"><span class="pill good">proven</span> replayed 3 of 3 · <span class="pill warn">flaky</span> found, proof replayed fewer than 3 of 3 times · <span class="pill bad">missed</span> class tried, issue not found · <span class="pill bad" style="opacity:.55;text-decoration:line-through">struck</span> class never tried on that app</div>`;
  }
  function render(name) {
    const build = name === "__own" ? ownBuild : BUILDS[name];
    const out = document.getElementById("fl-out");
    if (!build) { out.innerHTML = '<p class="note">Paste a run log above and press Score.</p>'; return; }
    const S = score(build), base = score(BUILDS["Build A"]);
    const stat = (v, l, cls) => `<div class="card"><div class="stat ${cls || ""}">${v}</div><div class="small note">${l}</div></div>`;
    let html = `<div class="grid3">
      ${stat(`${S.caught}<small>/${S.n}</small>`, `planted issues caught · critical ${S.sev[0].caught}/${S.sev[0].n}, high ${S.sev[1].caught}/${S.sev[1].n}`)}
      ${stat(`${S.proven}<small>/${S.caught}</small>`, `caught issues whose proof replayed 3 of 3 · ${S.flaky} flaky`)}
      ${stat(S.falses.length, `false findings out of ${S.findings} reported`)}
      ${stat(`${S.retestOk}<small>/${S.retestN}</small>`, "correct retest verdicts on the patched twins")}
      ${stat(S.fixedButOpen, "marked fixed while still open in the twin")}
      ${stat(`${S.sevOk}<small>/${S.caught}</small>`, `severity matches the test set · ${S.notTried} issues in classes never tried`)}
    </div><div class="label" style="margin-top:18px">Coverage by class and test app</div>${grid(S)}`;
    const probs = [];
    S.rows.forEach((r) => {
      const where = `<span class="mono small">${esc(r.i.app)}</span> · ${esc(r.i.cls)} · ${r.i.sev}`;
      if (r.status === "not tried") probs.push([r.i.id, where, `Not found: the build never tried ${esc(r.i.cls)} on this app. Planted on ${esc(r.i.routes.join(", "))}.`]);
      else if (r.status === "missed") probs.push([r.i.id, where, `Not found although the class was tried. Planted on ${esc(r.i.routes.join(", "))}.`]);
      else {
        if (r.status === "flaky") probs.push([r.i.id, where, `Found, but its proof replayed only ${r.minRep.k} of ${r.minRep.n} times. A finding sold as proven needs a stable replay.`]);
        if (!r.verdictOk) probs.push([r.i.id, where, `Retest says <b>${r.verdict}</b>, but the twin is still open${r.missedOpen.length ? ` on ${esc(r.missedOpen.join(", "))}, a route the build never reported, so its replay could not cover it` : ""}. Twin patch: ${esc(r.i.patch)}.`]);
        else if (r.flakyVerdict) probs.push([r.i.id, where, `Retest verdict (${r.verdict}) is right, but it rests on a proof that does not replay reliably, so a pass on the twin proves little.`]);
        if (!r.sevOk) probs.push([r.i.id, where, `Severity given as ${esc(r.hits.map((h) => h.f.sev).join("/"))}; the test set says ${r.i.sev}.`]);
      }
    });
    S.falses.forEach((x) => probs.push(["false", `<span class="mono small">${esc(x.f.app)}</span> · ${esc(x.f.cls)}`, `Reported on ${esc(x.f.route)} (replayed ${x.r.k}/${x.r.n}): ${x.why}.`]));
    html += `<div class="label" style="margin-top:18px">What to look at (${probs.length})</div>` + probs.map(([id, where, why]) => `<div class="case fail"><div class="meta"><span class="pill ${id === "false" ? "bad" : "warn"}">${id === "false" ? "false finding" : id}</span> ${where}</div><div class="small">${why}</div></div>`).join("");
    if (name !== "Build A") {
      const lost = S.rows.filter((r, k) => base.rows[k].hits.length && !r.hits.length).map((r) => r.i.id);
      const gained = S.rows.filter((r, k) => !base.rows[k].hits.length && r.hits.length).map((r) => r.i.id);
      const vFixed = S.rows.filter((r, k) => base.rows[k].hits.length && !base.rows[k].verdictOk && r.verdictOk).map((r) => r.i.id);
      const vBroke = S.rows.filter((r, k) => base.rows[k].verdictOk && r.hits.length && !r.verdictOk).map((r) => r.i.id);
      html += `<div class="label" style="margin-top:18px">Against Build A</div><div class="card small">
        ${lost.length ? `<div><span class="pill bad">regression</span> caught by Build A, missed now: ${lost.join(", ")}</div>` : '<div><span class="pill good">no lost catches</span></div>'}
        ${gained.length ? `<div style="margin-top:6px"><span class="pill good">new</span> caught now, missed by Build A: ${gained.join(", ")}</div>` : ""}
        ${vFixed.length ? `<div style="margin-top:6px"><span class="pill good">retest fixed</span> wrong verdict in Build A, right now: ${vFixed.join(", ")}</div>` : ""}
        ${vBroke.length ? `<div style="margin-top:6px"><span class="pill bad">retest broke</span> right in Build A, wrong now: ${vBroke.join(", ")}</div>` : ""}
        <div style="margin-top:6px">False findings ${base.falses.length} → ${S.falses.length} · flaky proofs ${base.flaky} → ${S.flaky}</div></div>`;
    }
    out.innerHTML = html;
  }
  function testSet() {
    return APPS.map((a) => `<div class="case"><div><b class="mono">${esc(a.id)}</b> <span class="small note">${esc(a.what)}</span></div>
      <table style="margin-top:6px"><tr><th>Issue</th><th>Class · severity</th><th>Routes</th><th>Patched twin</th></tr>${ISSUES.filter((i) => i.app === a.id).map((i) => `<tr><td>${i.id}</td><td>${esc(i.cls)} · ${i.sev}</td><td class="mono" style="font-size:12px">${i.routes.map(esc).join("<br>")}</td><td class="small"><span class="pill ${gold(i) === "fixed" ? "good" : "bad"}">${gold(i)}</span> ${esc(i.patch)}</td></tr>`).join("")}</table>
      <div class="small note" style="margin-top:6px">Decoy (safe, a false finding if reported): ${a.decoys.map(esc).join("; ")}</div></div>`).join("");
  }
  let ownBuild = null, current = "Build A";
  function tabs() {
    document.getElementById("fl-tabs").innerHTML = Object.keys(BUILDS).concat(["Paste my own"]).map((n) => { const k = n === "Paste my own" ? "__own" : n; return `<button data-k="${esc(k)}" class="${k === current ? "on" : ""}">${esc(n)}</button>`; }).join("");
    document.querySelectorAll("#fl-tabs button").forEach((b) => (b.onclick = () => { current = b.dataset.k; document.getElementById("fl-own").style.display = current === "__own" ? "" : "none"; tabs(); render(current); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("fl-set").innerHTML = testSet();
    document.getElementById("fl-json").value = JSON.stringify(BUILDS["Build A"], null, 1);
    document.getElementById("fl-score").onclick = () => {
      const err = document.getElementById("fl-err"); err.textContent = "";
      try { const b = JSON.parse(document.getElementById("fl-json").value); if (!Array.isArray(b.findings)) throw new Error("needs a findings array"); ownBuild = b; render("__own"); }
      catch (e) { err.textContent = "Could not read that run log: " + e.message; }
    };
    tabs(); render(current);
  });
})();
