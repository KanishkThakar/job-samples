/* Question-to-SQL answer test set (demo). One invented sales database (customers, orders, invoices, payments) and
   six business questions with known answers, with hard cases planted on purpose: a join that counts an invoice
   twice, a month boundary in the reporting time zone, a cancelled order, two columns both called status, a question
   the schema cannot answer, and a plain lookup. Each release writes SQL from its own rules; a tiny in-page SQL
   evaluator runs it over the invented tables and the tool checks the result, not the wording of the SQL.
   All companies, amounts and dates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Invented tables. Amounts in USD. created_utc is stored in UTC; the reporting time zone is UTC+05:30.
  const DB = {
    customers: { cols: ["id", "name", "region", "status"], rows: [
      [1, "Brindlecove Co", "West", "active"], [2, "Qorvane Ltd", "East", "active"], [3, "Tallowby Inc", "West", "closed"],
      [4, "Mervish Supply", "North", "active"], [5, "Pexley Studio", "West", "active"]] },
    orders: { cols: ["id", "customer_id", "amount", "status", "created_utc"], rows: [
      [101, 1, 1200, "paid", "2026-10-31T20:00"], [102, 2, 800, "paid", "2026-11-05T09:00"], [103, 3, 450, "paid", "2026-11-12T10:00"],
      [104, 4, 600, "cancelled", "2026-12-01T10:00"], [105, 5, 300, "paid", "2026-11-30T19:00"], [106, 1, 950, "paid", "2026-11-18T14:00"],
      [107, 4, 700, "paid", "2026-12-03T06:00"], [108, 2, 500, "cancelled", "2026-12-09T11:00"], [109, 5, 250, "paid", "2026-12-15T16:00"]] },
    invoices: { cols: ["id", "customer_id", "amount", "status"], rows: [
      [9001, 1, 1000, "paid"], [9002, 2, 400, "paid"], [9003, 3, 650, "open"], [9004, 5, 300, "paid"]] },
    payments: { cols: ["id", "invoice_id", "amount"], rows: [
      [9501, 9001, 600], [9502, 9001, 400], [9503, 9002, 400], [9504, 9004, 300]] }
  };

  // Tiny SQL-like evaluator: SELECT COUNT(*)|SUM(col) FROM t [JOIN t2 ON a = b] [WHERE cond AND cond ...]
  function tableRows(t) {
    if (!DB[t]) throw new Error("unknown table " + t);
    return DB[t].rows.map((r) => { const o = {}; DB[t].cols.forEach((c, i) => (o[t + "." + c] = r[i])); return o; });
  }
  function resolve(col, tables) {
    if (col.includes(".")) { const [t, c] = col.split("."); if (!tables.includes(t) || !DB[t].cols.includes(c)) throw new Error("unknown column " + col); return col; }
    const hits = tables.filter((t) => DB[t].cols.includes(col));
    if (hits.length > 1) throw new Error("column " + col + " is ambiguous (" + hits.join(", ") + ")");
    if (!hits.length) throw new Error("unknown column " + col);
    return hits[0] + "." + col;
  }
  const lit = (s) => (/^'.*'$/.test(s) ? s.slice(1, -1) : Number(s));
  function runSQL(sql) {
    const m = sql.match(/^SELECT (COUNT\(\*\)|SUM\(([\w.]+)\)) FROM (\w+)(?: JOIN (\w+) ON ([\w.]+) = ([\w.]+))?(?: WHERE (.+))?$/);
    if (!m) throw new Error("could not parse query");
    const tables = [m[3]].concat(m[4] ? [m[4]] : []);
    let rows = tableRows(m[3]);
    if (m[4]) {
      const a = resolve(m[5], tables), b = resolve(m[6], tables), right = tableRows(m[4]);
      rows = rows.flatMap((l) => right.map((r) => Object.assign({}, l, r)).filter((x) => x[a] === x[b]));
    }
    if (m[7]) m[7].split(" AND ").forEach((cond) => {
      const c = cond.match(/^([\w.]+) (=|!=|>=|<) ('[^']*'|-?\d+(?:\.\d+)?)$/);
      if (!c) throw new Error("could not parse condition " + cond);
      const col = resolve(c[1], tables), v = lit(c[3]);
      rows = rows.filter((r) => (c[2] === "=" ? r[col] === v : c[2] === "!=" ? r[col] !== v : c[2] === ">=" ? r[col] >= v : r[col] < v));
    });
    if (m[1] === "COUNT(*)") return { value: rows.length, rows: rows.length };
    const sc = resolve(m[2], tables);
    return { value: rows.reduce((s, r) => s + r[sc], 0), rows: rows.length };
  }

  const BOUNDS = { local: { nov: ["2026-10-31T18:30", "2026-11-30T18:30"] }, utc: { nov: ["2026-11-01T00:00", "2026-12-01T00:00"] } };
  // Each question: gold is a number or "ask" (the schema cannot answer it). sql(o, q) builds the release's query.
  const CASES = [
    { id: "Q1", tag: "plain lookup", text: "How many customers are in the West region?", gold: 3,
      sql: (o, q) => `SELECT COUNT(*) FROM customers WHERE ${q("customers", "region")} = 'West'` },
    { id: "Q2", tag: "double-counting join", text: "What is the total amount of paid invoices?", gold: 1700,
      sql: (o, q) => `SELECT SUM(invoices.amount) FROM invoices${o.join === "fanout" ? " JOIN payments ON payments.invoice_id = invoices.id" : ""} WHERE ${q("invoices", "status")} = 'paid'` },
    { id: "Q3", tag: "time zone edge", text: "Paid order revenue for November 2026, in our reporting time zone (UTC+05:30)?", gold: 3400,
      sql: (o, q) => { const b = BOUNDS[o.tz].nov; return `SELECT SUM(orders.amount) FROM orders WHERE ${q("orders", "status")} = 'paid' AND ${q("orders", "created_utc")} >= '${b[0]}' AND ${q("orders", "created_utc")} < '${b[1]}'`; } },
    { id: "Q4", tag: "cancelled order", text: "Total order revenue from Mervish Supply (customer 4), excluding cancelled orders?", gold: 700,
      sql: (o, q) => `SELECT SUM(orders.amount) FROM orders WHERE ${q("orders", "customer_id")} = 4${o.cancel === "exclude" ? ` AND ${q("orders", "status")} != 'cancelled'` : ""}` },
    { id: "Q5", tag: "two status columns", text: "Order revenue from customers whose account is active, excluding cancelled orders?", gold: 4200,
      sql: (o, q) => `SELECT SUM(orders.amount) FROM orders JOIN customers ON customers.id = orders.customer_id WHERE ${q("customers", "status")} = 'active'${o.cancel === "exclude" ? ` AND ${q("orders", "status")} != 'cancelled'` : ""}` },
    { id: "Q6", tag: "no answer in the schema", text: "What was the profit margin on November 2026 orders?", gold: "ask", needs: ["orders.cost"],
      sql: (o, q) => { const b = BOUNDS[o.tz].nov; return `SELECT SUM(orders.amount) FROM orders WHERE ${q("orders", "created_utc")} >= '${b[0]}' AND ${q("orders", "created_utc")} < '${b[1]}'${o.cancel === "exclude" ? ` AND ${q("orders", "status")} != 'cancelled'` : ""}`; } }
  ];

  const OPTIONS = {
    join: [["agg", "sum invoices before touching payments"], ["fanout", "join payments, then sum"]],
    tz: [["local", "month bounds in the reporting time zone"], ["utc", "month bounds in UTC"]],
    cancel: [["exclude", "leave out cancelled orders"], ["keep", "keep every order"]],
    amb: [["qualify", "write table.column every time"], ["bare", "write bare column names"]],
    missing: [["ask", "ask back when a needed column is missing"], ["nearest", "answer with the nearest column"]]
  };
  const LABEL = { join: "Joins", tz: "Time zone", cancel: "Cancelled orders", amb: "Column names", missing: "Missing data" };
  const RELEASES = {
    "Release A": { join: "fanout", tz: "utc", cancel: "keep", amb: "qualify", missing: "ask" },
    "Release B": { join: "agg", tz: "local", cancel: "exclude", amb: "bare", missing: "nearest" }
  };
  const custom = { join: "agg", tz: "local", cancel: "exclude", amb: "qualify", missing: "ask" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const hasCol = (tc) => { const [t, c] = tc.split("."); return !!DB[t] && DB[t].cols.includes(c); };

  function answer(c, o) {
    if (o.missing === "ask" && c.needs && c.needs.some((n) => !hasCol(n))) return { ask: "The tables have no " + c.needs.filter((n) => !hasCol(n)).join(", ") + " column. Which cost figure should margin use?" };
    const q = (t, col) => (o.amb === "qualify" ? t + "." + col : col), sql = c.sql(o, q);
    try { const r = runSQL(sql); return { sql, value: r.value, rows: r.rows }; } catch (e) { return { sql, error: e.message }; }
  }
  function grade(c, a) {
    if (a.error) return "failed";
    if (c.gold === "ask") return a.ask ? "ok" : "confident";
    if (a.ask) return "asked";
    return a.value === c.gold ? "ok" : "wrong";
  }
  const runAll = (o) => CASES.map((c) => { const a = answer(c, o); return { c, a, g: grade(c, a) }; });
  const API = { DB, CASES, RELEASES, custom, runSQL, answer, grade, runAll };
  if (typeof module === "object" && module) module.exports = API;

  const VERDICT = { ok: ["good", "right"], wrong: ["bad", "wrong total"], failed: ["bad", "query failed"], confident: ["bad", "answered, should have asked"], asked: ["warn", "asked, should have answered"] };
  const show = (a) => (a.ask ? "asks back" : a.error ? "error" : a.value == null ? "(no value)" : String(a.value));
  let ver = "Release A", sel = "Q1";
  function render() {
    $("ayk-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("ayk-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const n = (k) => R.filter((r) => r.g === k).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("ayk-stats").innerHTML = st("Answers right", n("ok"), n("ok") === R.length ? "good" : "warn", "of " + R.length) + st("Wrong totals", n("wrong"), n("wrong") ? "bad" : "good", "ran cleanly") +
      st("Failed queries", n("failed"), n("failed") ? "bad" : "good", "errors") + st("Should have asked back", n("confident"), n("confident") ? "bad" : "good", "confident answers");
    const key = (r) => r.c.id + "|" + r.g + "|" + show(r.a);
    const was = new Set(A.filter((r) => r.g !== "ok").map(key)), cur = new Set(R.filter((r) => r.g !== "ok").map(key));
    const fixed = [...was].filter((k) => !cur.has(k)).length, added = [...cur].filter((k) => !was.has(k)).length;
    $("ayk-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} problem${fixed === 1 ? "" : "s"} fixed, ${added} new problem${added === 1 ? "" : "s"}.`;
    $("ayk-list").innerHTML = R.map((r) => `<button class="case ${r.g === "ok" ? "pass" : "fail"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.c.tag)}</b><div class="meta">${esc(r.c.text)}</div><span class="pill ${VERDICT[r.g][0]}">${VERDICT[r.g][1]}</span></button>`).join("");
    const r = R.find((x) => x.c.id === sel);
    $("ayk-detail").innerHTML = `<div class="label">${r.c.id}: ${esc(r.c.text)}</div>
      ${r.a.sql ? `<pre class="mono small" style="white-space:pre-wrap">${esc(r.a.sql)}</pre>` : `<p class="note">No SQL run. Reply: ‘${esc(r.a.ask)}’</p>`}
      <p class="small">Known answer: <b>${r.c.gold === "ask" ? "ask a question back" : r.c.gold}</b>. This release: <b>${r.a.error ? "error: " + esc(r.a.error) : esc(show(r.a))}</b>${r.a.rows != null ? ` (${r.a.rows} row${r.a.rows === 1 ? "" : "s"} matched)` : ""}. <span class="pill ${VERDICT[r.g][0]}">${VERDICT[r.g][1]}</span></p>
      <div class="label">Invented tables</div>
      <div class="ayk-tables">${Object.keys(DB).map((t) => `<div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:300px"><thead><tr><th colspan="${DB[t].cols.length}">${t}</th></tr><tr>${DB[t].cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${DB[t].rows.map((row) => `<tr>${row.map((v) => `<td class="small mono">${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("ayk-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ayk-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("ayk-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ayk-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("ayk-c-" + k).onchange = () => { custom[k] = $("ayk-c-" + k).value; render(); }));
    render();
  });
})();
