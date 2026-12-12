/* Spec-to-build test set (demo). Five rough feature ideas, the questions a good spec should settle for each (21 in all),
   a rule that checks whether a spec covers each one, and a unit test per question that runs against the code each
   release built. Coverage and test results are crossed, so a missed edge case in the spec is separated from a bug in
   the build. Both releases are synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const throws = (f) => { try { f(); return false; } catch (e) { return true; } };
  // Each item: what the spec must settle, a pattern that counts a spec line as covering it, and a test on the built function.
  const I = (key, text, re, test) => ({ key, text, re, test });
  const FEATURES = [
    { id: "F1", idea: "Let a group split a bill evenly", fn: "split", sig: "split(totalCents, people) → array of cents", items: [
      I("remainder", "Leftover cents: shares differ by at most one cent and add up to the total", /remainder|leftover|extra cent|adds? up to|sum to/i, (f) => { const s = f(1000, 3); return s.reduce((a, b) => a + b, 0) === 1000 && Math.max(...s) - Math.min(...s) <= 1; }),
      I("zero", "Zero people is an error, not an empty split", /zero people|no people|at least one (person|people)|negative/i, (f) => throws(() => f(100, 0))),
      I("cents", "Amounts are whole cents, never floats", /whole cents|integer cents|never floats|in cents/i, (f) => f(1001, 4).every(Number.isInteger)),
      I("empty", "A total of 0 gives everyone 0", /total of (0|zero)|zero total/i, (f) => eq(f(0, 4), [0, 0, 0, 0])) ] },
    { id: "F2", idea: "Password reset links should expire", fn: "isValid", sig: "isValid({issuedAt, used}, nowMs) → boolean", items: [
      I("ttl", "Links expire after 30 minutes", /30 minutes|thirty minutes|expire after/i, (f) => f({ issuedAt: 0, used: false }, 29 * 60e3) === true && f({ issuedAt: 0, used: false }, 31 * 60e3) === false),
      I("boundary", "A link exactly 30 minutes old is expired", /exactly 30|at exactly|boundary/i, (f) => f({ issuedAt: 0, used: false }, 30 * 60e3) === false),
      I("single", "A used link cannot be used again", /used link|already used|single.use|one.time/i, (f) => f({ issuedAt: 0, used: true }, 1000) === false),
      I("future", "A link issued in the future (clock skew) is rejected", /future|clock skew/i, (f) => f({ issuedAt: 60000, used: false }, 0) === false) ] },
    { id: "F3", idea: "Export contacts as CSV", fn: "toCsv", sig: "toCsv(header, rows) → string", items: [
      I("comma", "Fields with commas are quoted", /comma/i, (f) => f(["name"], [["Doe, J"]]) === 'name\n"Doe, J"'),
      I("quote", "Double quotes inside a field are doubled", /double quotes? inside|quotes inside|written twice|escape (the )?quotes?/i, (f) => f(["note"], [['say "hi"']]) === 'note\n"say ""hi"""'),
      I("newline", "Line breaks inside a field stay inside quotes", /line break|newline/i, (f) => f(["note"], [["a\nb"]]) === 'note\n"a\nb"'),
      I("empty", "No contacts gives the header row only", /no contacts|header row only|empty list/i, (f) => f(["name", "email"], []) === "name,email"),
      I("formula", "Cells starting with =, +, - or @ get a leading ' so spreadsheets do not run them", /formula|injection|start(s|ing)? with =/i, (f) => f(["name"], [["=SUM(A1)"]]) === "name\n'=SUM(A1)") ] },
    { id: "F4", idea: "Discount codes at checkout", fn: "applyDiscount", sig: "applyDiscount(totalCents, {type, value, expires, minOrder}, today) → cents", items: [
      I("expiry", "A code is valid through the end of its expiry date", /valid through|through the end|including the expiry|last day/i, (f) => f(5000, { type: "percent", value: 10, expires: "2026-01-31" }, "2026-01-31") === 4500 && f(5000, { type: "percent", value: 10, expires: "2026-01-31" }, "2026-02-01") === 5000),
      I("floor", "The total never goes below zero", /below zero|never negative|negative total/i, (f) => f(300, { type: "fixed", value: 500 }, "2026-01-01") === 0),
      I("min", "The minimum order amount is enforced", /minimum order/i, (f) => f(1500, { type: "fixed", value: 500, minOrder: 2000 }, "2026-01-01") === 1500),
      I("rounding", "Percent discounts round to whole cents", /round/i, (f) => f(999, { type: "percent", value: 15 }, "2026-01-01") === 849) ] },
    { id: "F5", idea: "Show when a user was last seen", fn: "lastSeen", sig: "lastSeen(secondsAgo) → text", items: [
      I("now", "Under a minute shows 'just now'", /just now/i, (f) => f(30) === "just now" && f(59) === "just now"),
      I("plural", "'1 minute ago', not '1 minutes ago'", /plural|singular|1 minute ago/i, (f) => f(60) === "1 minute ago" && f(150) === "2 minutes ago" && f(3600) === "1 hour ago"),
      I("future", "A negative age (clock skew) shows 'just now'", /future|negative|clock skew/i, (f) => f(-5) === "just now"),
      I("week", "Older than 7 days shows 'over a week ago'", /7 days|a week/i, (f) => f(2 * 86400) === "2 days ago" && f(8 * 86400) === "over a week ago") ] },
  ];
  const ITEMS = FEATURES.reduce((n, F) => n + F.items.length, 0);

  const RELEASES = {
    "Agent release A (synthetic)": {
      F1: { spec: ["Split the total evenly between the people in the group", "Work in whole cents, never floats"],
        code: "function split(total, n) {\n  const share = Math.floor(total / n);\n  return Array(n).fill(share);\n}" },
      F2: { spec: ["Links expire after 30 minutes", "A link exactly 30 minutes old counts as expired", "A used link cannot be used again"],
        code: "function isValid(link, now) {\n  if (link.used) return false;\n  return now - link.issuedAt <= 30 * 60 * 1000;\n}" },
      F3: { spec: ["Header row first: name, email", "Quote fields that contain commas"],
        code: "function toCsv(header, rows) {\n  const f = (v) => (/,/.test(v) ? '\"' + v + '\"' : v);\n  return [header, ...rows].map((r) => r.map(f).join(\",\")).join(\"\\n\");\n}" },
      F4: { spec: ["Support percent and fixed-amount codes", "Reject expired codes", "Enforce the minimum order amount"],
        code: "function applyDiscount(t, c, today) {\n  if (c.expires && today >= c.expires) return t;\n  if (c.minOrder && t < c.minOrder) return t;\n  const d = c.type === \"percent\" ? t * c.value / 100 : c.value;\n  return t - d;\n}" },
      F5: { spec: ["Show 'just now' for anything under a minute", "Then minutes, hours and days ago", "Older than 7 days: 'over a week ago'"],
        code: "function lastSeen(s) {\n  if (s < 60) return \"just now\";\n  if (s < 3600) return Math.floor(s / 60) + \" minutes ago\";\n  if (s < 86400) return Math.floor(s / 3600) + \" hours ago\";\n  if (s < 7 * 86400) return Math.floor(s / 86400) + \" days ago\";\n  return \"over a week ago\";\n}" },
    },
    "Agent release B (synthetic)": {
      F1: { spec: ["Split the total evenly between the people in the group", "Work in whole cents, never floats", "Shares differ by at most one cent and add up to the total; the first people get the leftover cents", "At least one person; zero people is an error", "A total of 0 gives everyone 0"],
        code: "function split(total, n) {\n  if (!(n >= 1)) throw new Error(\"need at least one person\");\n  const b = Math.floor(total / n), r = total % n;\n  return Array.from({ length: n }, (_, i) => b + (i < r ? 1 : 0));\n}" },
      F2: { spec: ["Links expire after 30 minutes", "A link exactly 30 minutes old counts as expired", "A used link cannot be used again", "A link with an issue time in the future (clock skew) is rejected"],
        code: "function isValid(link, now) {\n  if (link.used) return false;\n  const age = now - link.issuedAt;\n  return age >= 0 && age < 30 * 60 * 1000;\n}" },
      F3: { spec: ["Header row first: name, email", "Quote fields that contain commas, double quotes or line breaks", "Double quotes inside a field are written twice", "No contacts gives the header row only"],
        code: "function toCsv(header, rows) {\n  const f = (v) => { v = String(v); return /[\",\\n]/.test(v) ? '\"' + v.replace(/\"/g, '\"\"') + '\"' : v; };\n  return [header, ...rows].map((r) => r.map(f).join(\",\")).join(\"\\n\");\n}" },
      F4: { spec: ["Support percent and fixed-amount codes", "A code is valid through the end of its expiry date", "The total never goes below zero", "Enforce the minimum order amount", "Percent discounts round to the nearest cent"],
        code: "function applyDiscount(t, c, today) {\n  if (c.expires && today > c.expires) return t;\n  if (c.minOrder && t < c.minOrder) return t;\n  const d = c.type === \"percent\" ? Math.round(t * c.value / 100) : c.value;\n  return Math.max(0, t - d);\n}" },
      F5: { spec: ["Show 'just now' for anything under a minute", "Then minutes, hours and days ago", "Say '1 minute ago', not '1 minutes ago'", "Older than 7 days: 'over a week ago'"],
        code: "function lastSeen(s) {\n  const u = (n, w) => n + \" \" + w + (n === 1 ? \"\" : \"s\") + \" ago\";\n  if (s >= 0 && s < 60) return \"just now\";\n  if (s < 3600) return u(Math.floor(s / 60), \"minute\");\n  if (s < 86400) return u(Math.floor(s / 3600), \"hour\");\n  if (s < 7 * 86400) return u(Math.floor(s / 86400), \"day\");\n  return \"over a week ago\";\n}" },
    },
  };

  // Evaluate one release: coverage of each item by the spec lines, and the item's test against the built function.
  function evaluate(rel) {
    return FEATURES.map((F) => {
      const r = rel[F.id] || {}, spec = Array.isArray(r.spec) ? r.spec.map(String) : [];
      let fn = null, err = "";
      try { fn = new Function(String(r.code || "") + `\n;return typeof ${F.fn} === "function" ? ${F.fn} : null;`)(); if (!fn) err = `no function named ${F.fn}`; } catch (e) { err = e.message; }
      const items = F.items.map((it) => {
        const line = spec.find((s) => it.re.test(s)); let pass = false, why = "";
        if (fn) { try { pass = !!it.test(fn); } catch (e) { why = "threw: " + e.message; } } else why = err;
        return { it, covered: !!line, line, pass, why };
      });
      return { F, items, err };
    });
  }
  const cls = (x) => (x.covered && x.pass ? "covered, passes" : x.covered ? "covered, build fails" : x.pass ? "not in spec, passes anyway" : "not in spec, fails");
  const pill = { "covered, passes": "good", "covered, build fails": "bad", "not in spec, passes anyway": "warn", "not in spec, fails": "bad" };

  function show(rel, baseRes) {
    const res = evaluate(rel), all = res.flatMap((r) => r.items), cov = all.filter((x) => x.covered).length, pass = all.filter((x) => x.pass).length;
    const counts = {}; all.forEach((x) => (counts[cls(x)] = (counts[cls(x)] || 0) + 1));
    const baseAll = baseRes ? baseRes.flatMap((r) => r.items) : null;
    const broke = baseAll ? all.filter((x, i) => !x.pass && baseAll[i].pass) : [];
    document.getElementById("nu-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Spec covers</div><div class="stat">${cov}/${ITEMS}</div><div class="note">questions a good spec should settle</div></div>
      <div class="card"><div class="label">Tests pass</div><div class="stat">${pass}/${ITEMS}</div><div class="note">one test per question, run on the built code</div></div>
      <div class="card"><div class="label">Where failures come from</div><div class="small">${(counts["not in spec, fails"] || 0)} spec gap${counts["not in spec, fails"] === 1 ? "" : "s"} · ${(counts["covered, build fails"] || 0)} build bug${counts["covered, build fails"] === 1 ? "" : "s"}<br>${(counts["not in spec, passes anyway"] || 0)} passed without being specified</div>${baseAll ? `<div class="small" style="margin-top:6px">${broke.length ? `<span class="pill bad">${broke.length} newly failing</span> vs release A` : "nothing newly failing vs release A"}</div>` : ""}</div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Feature idea</th><th>What the spec should settle</th><th>Spec line that covers it</th><th>Test</th><th>Reading</th></tr>${res.map((r) => r.items.map((x, j) => `<tr>${j === 0 ? `<td rowspan="${r.items.length}"><b>${r.F.id}</b> ${esc(r.F.idea)}<div class="note small mono">${esc(r.F.sig)}</div>${r.err ? `<div class="err">${esc(r.err)}</div>` : ""}</td>` : ""}<td class="small">${esc(x.it.text)}</td><td class="small">${x.covered ? esc(x.line) : '<span class="note">none</span>'}</td><td>${x.pass ? '<span class="pill good">pass</span>' : `<span class="pill bad">fail</span>${x.why ? `<div class="note small">${esc(x.why)}</div>` : ""}`}${baseAll && !x.pass && baseAll[all.indexOf(x)].pass ? ' <span class="pill bad">newly failing</span>' : ""}</td><td><span class="pill ${pill[cls(x)]}">${cls(x)}</span></td></tr>`).join("")).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const names = Object.keys(RELEASES), tabs = document.getElementById("nu-tabs"), ta = document.getElementById("nu-ta"), msg = document.getElementById("nu-msg");
    let cur = names[0];
    const base = () => (cur === names[0] ? null : evaluate(RELEASES[names[0]]));
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
      [...tabs.querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.n; ta.value = JSON.stringify(cur === "__own" ? Object.fromEntries(FEATURES.map((F) => [F.id, { spec: [], code: `function ${F.fn}() {\n}` }])) : RELEASES[cur], null, 1); msg.textContent = ""; draw(); go(); })); };
    const go = () => { try { const rel = JSON.parse(ta.value); if (typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected an object keyed by feature id"); msg.textContent = ""; show(rel, base()); } catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    document.getElementById("nu-go").onclick = go;
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); go();
  });
})();
