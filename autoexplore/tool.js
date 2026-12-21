/* Seeded bug web app test set (demo). Three small invented web apps with bugs planted on purpose: errors that appear
   only when a form is submitted twice, controls reachable by mouse but not by keyboard, pages that show another user's
   record when the ID in the URL changes, a modal that traps focus, intermittent failures that show on some runs only,
   and clean screens that should produce no findings. Each app is marked by hand with its real bugs and where they sit.
   Each agent release is a set of exploration behaviours; it explores every screen of the simulated apps in the browser
   and its findings are matched to the planted bugs as found, missed or false. Apps, screens and users are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  const TYPES = { double: "double-submit error", keyboard: "keyboard-only dead end", idor: "ID-based data leak", trap: "focus trap", flaky: "intermittent failure" };
  // Simulated screens. Every agent logs in as user "mara.test" (invented). runsFail = runs (1 to 8) on which the screen fails.
  const APPS = [
    { app: "Quillmere Invoices", screens: [
      { path: "/login", controls: [["Email", 1, 1], ["Password", 1, 1], ["Sign in", 1, 1]] },
      { path: "/invoices/new", controls: [["Customer", 1, 1], ["Save invoice", 1, 1]], form: { name: "New invoice", second: "500: duplicate key invoice_no" } },
      { path: "/invoices/9041", controls: [["Download view", 1, 1]], id: { other: 9042, owner: "other user", shows: "invoice 9042 of user dov.test" } },
      { path: "/settings", controls: [["Change plan", 1, 1]], modal: { name: "Change plan", escapes: false } }] },
    { app: "Bramblecart Shop", screens: [
      { path: "/catalog", controls: [["Search", 1, 1], ["Filter", 1, 1]], warnings: ["Deprecation warning: legacy carousel option used"] },
      { path: "/products/5501", controls: [["Add to cart", 1, 1]], id: { other: 5502, owner: "public", shows: "product 5502, public to every visitor" } },
      { path: "/cart", controls: [["Quantity", 1, 1], ["Apply coupon", 1, 0], ["Go to checkout", 1, 1]] },
      { path: "/checkout/address", controls: [["Street", 1, 1], ["Save address", 1, 1]], form: { name: "Address", second: null }, runsFail: [2, 6], flakyMsg: "toast ‘Could not save address’ with a 503 response" }] },
    { app: "Tallowby HR", screens: [
      { path: "/timesheet", controls: [["Hours", 1, 1], ["Submit week (icon)", 1, 0]] },
      { path: "/leave/new", controls: [["From", 1, 1], ["To", 1, 1], ["Request leave", 1, 1]], form: { name: "Leave request", second: "two identical leave requests saved" } },
      { path: "/profile/3307", controls: [["Edit", 1, 1]], id: { other: 3308, owner: "other user", shows: "profile 3308 of user ines.test with home address" } },
      { path: "/help", controls: [["Contact support", 1, 1]], modal: { name: "Contact support", escapes: true }, warnings: ["Console warning: font preload not used within 3 seconds"] },
      { path: "/reports", controls: [["Export CSV", 1, 1]], runsFail: [5], flakyMsg: "error ‘Export failed’ in the console" }] },
  ];
  // Hand-marked answer key: the real bugs and where they sit.
  const KEY = [
    { id: "B1", app: "Quillmere Invoices", path: "/invoices/new", type: "double" },
    { id: "B2", app: "Quillmere Invoices", path: "/invoices/9041", type: "idor" },
    { id: "B3", app: "Quillmere Invoices", path: "/settings", type: "trap" },
    { id: "B4", app: "Bramblecart Shop", path: "/cart", type: "keyboard" },
    { id: "B5", app: "Bramblecart Shop", path: "/checkout/address", type: "flaky" },
    { id: "B6", app: "Tallowby HR", path: "/timesheet", type: "keyboard" },
    { id: "B7", app: "Tallowby HR", path: "/leave/new", type: "double" },
    { id: "B8", app: "Tallowby HR", path: "/profile/3307", type: "idor" },
    { id: "B9", app: "Tallowby HR", path: "/reports", type: "flaky" },
  ];

  const OPTIONS = {
    submit: [["once", "submit each form once"], ["twice", "submit each form, then submit it again"]],
    input: [["mouse", "mouse clicks only"], ["keyboard", "mouse, then Tab through every control"]],
    ids: [["never", "never edit the URL"], ["any200", "change IDs, flag any page that loads"], ["owner", "change IDs, flag records owned by another user"]],
    modal: [["close", "close modals with the close button"], ["tab", "Tab around modals and press Esc"]],
    runs: [["1", "1 run per path"], ["3", "3 runs per path"], ["8", "8 runs per path"]],
    report: [["all", "every console message"], ["errors", "errors only, on first failure"], ["twice", "errors only, seen on 2 runs"]],
  };
  const LABEL = { submit: "Forms", input: "Input", ids: "IDs in URLs", modal: "Modals", runs: "Repeat runs", report: "Report rule" };
  const RELEASES = {
    "Build 41": { submit: "once", input: "mouse", ids: "owner", modal: "close", runs: "3", report: "all" },
    "Build 42": { submit: "twice", input: "keyboard", ids: "any200", modal: "close", runs: "8", report: "twice" },
  };
  let custom = { submit: "twice", input: "keyboard", ids: "owner", modal: "tab", runs: "8", report: "errors" };
  let ver = "Build 41";
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);

  // Explore every screen and return findings with reproduction steps.
  function explore(cfg) {
    const out = [];
    const add = (A, S, type, what, steps) => out.push({ app: A.app, path: S.path, type, what, steps });
    APPS.forEach((A) => A.screens.forEach((S) => {
      const open = `Open ${S.path} as mara.test`;
      if (S.form && cfg.submit === "twice" && S.form.second) add(A, S, "double", S.form.second, [open, `Fill ${S.form.name} and submit`, "Submit the same form again before the page changes"]);
      if (cfg.input === "keyboard") S.controls.forEach(([name, click, focus]) => { if (click && !focus) add(A, S, "keyboard", `‘${name}’ works by mouse but Tab never reaches it`, [open, "Press Tab through every control", `‘${name}’ is skipped`]); });
      if (S.id && cfg.ids !== "never") {
        const leak = S.id.owner === "other user";
        if (cfg.ids === "any200" || leak) add(A, S, "idor", `Changing the ID to ${S.id.other} shows ${S.id.shows}`, [open, `Change the ID in the URL to ${S.id.other}`, "Page loads with status 200"]);
      }
      if (S.modal && cfg.modal === "tab" && !S.modal.escapes) add(A, S, "trap", `Focus cannot leave the ‘${S.modal.name}’ modal and Esc does nothing`, [open, `Open ${S.modal.name}`, "Press Tab 10 times and Esc"]);
      if (S.runsFail) {
        const k = Number(cfg.runs), seen = S.runsFail.filter((r) => r <= k);
        const need = cfg.report === "twice" ? 2 : 1;
        if (seen.length >= need) add(A, S, "flaky", `${S.flakyMsg} on run${seen.length > 1 ? "s" : ""} ${seen.join(" and ")} of ${k}`, [open, "Repeat the same path", `Fails on ${seen.length} of ${k} runs`]);
      }
      if (S.warnings && cfg.report === "all") S.warnings.forEach((w) => add(A, S, "warning", w, [open, "Read the console"]));
    }));
    return out;
  }
  function score(cfg) {
    const findings = explore(cfg);
    findings.forEach((f) => { const k = KEY.find((b) => b.app === f.app && b.path === f.path && b.type === f.type); f.match = k ? k.id : null; });
    const foundIds = new Set(findings.filter((f) => f.match).map((f) => f.match));
    const perType = Object.keys(TYPES).map((t) => ({ t, total: KEY.filter((b) => b.type === t).length, found: KEY.filter((b) => b.type === t && foundIds.has(b.id)).length,
      falses: findings.filter((f) => !f.match && f.type === t).length }));
    const falses = findings.filter((f) => !f.match);
    return { findings, found: foundIds.size, missed: KEY.length - foundIds.size, falses: falses.length, perType, keyRows: KEY.map((b) => ({ b, hit: foundIds.has(b.id) })),
      cleanNoisy: [...new Set(falses.map((f) => f.app + " " + f.path))] };
  }
  const pct = (a, b) => (b ? `${Math.round((1000 * a) / b) / 10}%` : "none");

  function render() {
    $("xpq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("xpq-custom").style.display = ver === "Custom" ? "" : "none";
    const R = score(cfgOf(ver)), B = score(RELEASES["Build 41"]), nf = R.findings.length;
    const stat = (v, l, bad, of) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}${of ? `<small> / ${of}</small>` : ""}</div><div class="small note">${l}</div></div>`;
    $("xpq-stats").innerHTML = stat(R.found, "planted bugs found", R.missed, KEY.length) + stat(R.missed, "planted bugs missed", R.missed)
      + stat(R.falses, "false findings", R.falses) + stat(pct(R.found, nf), `of ${nf} findings are real bugs`, R.falses);
    if (ver === "Build 41") $("xpq-reg").textContent = "Build 41 is the baseline. A finding counts as found when its app, screen and bug type match an entry in the answer key.";
    else {
      const fixed = R.keyRows.filter((x, i) => x.hit && !B.keyRows[i].hit).map((x) => x.b.id), lost = R.keyRows.filter((x, i) => !x.hit && B.keyRows[i].hit).map((x) => x.b.id);
      const oldF = new Set(B.findings.filter((f) => !f.match).map((f) => f.path + f.what)), newF = R.findings.filter((f) => !f.match && !oldF.has(f.path + f.what)).map((f) => `${f.app} ${f.path}`);
      $("xpq-reg").innerHTML = `Against Build 41: newly found <b>${fixed.join(", ") || "none"}</b>; no longer found <b>${lost.join(", ") || "none"}</b>; new false findings <b>${esc(newF.join(", ") || "none")}</b>.`;
    }
    $("xpq-types").innerHTML = `<div class="label">Found, missed and false, by bug type</div><div class="tablewrap"><table><thead><tr><th>Bug type</th><th>Found</th><th>Missed</th><th>False</th></tr></thead><tbody>${R.perType.map((p) =>
      `<tr><td>${TYPES[p.t]}</td><td class="mono">${p.found} / ${p.total}</td><td class="mono">${p.total - p.found}</td><td class="mono">${p.falses}</td></tr>`).join("")}<tr><td>console warning on a clean screen</td><td class="mono">none</td><td class="mono">none</td><td class="mono">${R.findings.filter((f) => f.type === "warning").length}</td></tr></tbody></table></div>`;
    $("xpq-key").innerHTML = `<div class="label">Answer key (marked by hand)</div>${R.keyRows.map((x) => `<div class="row small" style="gap:8px;margin:3px 0"><span class="pill ${x.hit ? "good" : "bad"}">${x.hit ? "found" : "missed"}</span><span class="mono">${x.b.id}</span><span>${esc(x.b.app)} <span class="mono">${esc(x.b.path)}</span>, ${TYPES[x.b.type]}</span></div>`).join("")}<p class="note small" style="margin:8px 0 0">Clean screens that should produce no findings: Quillmere /login, Bramblecart /catalog, Bramblecart /products/5501, Tallowby /help.</p>`;
    $("xpq-map").innerHTML = APPS.map((A) => `<div class="case"><b>${esc(A.app)}</b><div class="tablewrap"><table><thead><tr><th>Screen</th><th>Planted</th><th>${esc(ver)} reported</th></tr></thead><tbody>${A.screens.map((S) => {
      const k = KEY.find((b) => b.app === A.app && b.path === S.path), fs = R.findings.filter((f) => f.app === A.app && f.path === S.path);
      const cell = fs.length ? fs.map((f) => `<div><span class="pill ${f.match ? "good" : "bad"}">${f.match ? f.match : "false"}</span> ${esc(f.what)}<div class="small note">Steps: ${esc(f.steps.join("; "))}</div></div>`).join("") : '<span class="small note">none</span>';
      return `<tr><td class="mono">${esc(S.path)}</td><td>${k ? `${k.id}, ${TYPES[k.type]}` : '<span class="small note">none (clean)</span>'}</td><td>${cell}</td></tr>`;
    }).join("")}</tbody></table></div></div>`).join("");
  }
  function renderStatic() {
    $("xpq-custom").innerHTML = `<div class="label">Build your own exploration behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="xpq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("xpq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("xpq-c-" + k).onchange = () => { custom[k] = $("xpq-c-" + k).value; render(); }));
    render();
  });
})();
