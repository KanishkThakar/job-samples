/* Text-to-SQL answer accuracy test set (demo). A small invented shop database (customers, orders, order_items) and
   eight plain-English questions with hard cases planted on purpose: a column name that means different things in two
   tables, a date filter that needs the business time zone, a join that fans out through a one-to-many table, a NULL
   that drops customers out of an average, a follow-up question that must remove one filter, and plain questions with
   one clear answer. Every question has a hand-written reference query and its true result. Each model or prompt
   version is a set of behaviours that writes SQL from the question; the SQL is run read-only by a small in-browser
   executor and scored for wrong results, unsafe queries and charts that changed. Shop and data are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented shop database. Timestamps are stored in UTC; totals are whole rupees and include shipping.
  const TABLES = {
    customers: { cols: ["id", "name", "region", "country", "plan", "status", "signup_at"], rows: [
      [9001, "Brambleton Press", "APAC", "India", "Pro", "active", "2026-06-14 10:00:00+00"], [9002, "Corvane Studio", "EMEA", "Germany", "Team", "active", "2026-07-02 08:30:00+00"],
      [9003, "Dellmoor Labs", "APAC", "India", "Team", "active", "2026-10-08 09:30:00+00"], [9004, "Emberquay Ltd", "NA", "United States", "Pro", "active", "2026-10-15 15:00:00+00"],
      [9005, "Fenwright Co", "EMEA", "France", "Starter", "churned", "2026-03-20 11:00:00+00"], [9006, "Gallowfen Works", "APAC", "Singapore", "Starter", "active", "2026-10-21 03:40:00+00"],
      [9007, "Hollisbrook Inc", "NA", "Canada", "Team", "active", "2026-08-30 17:10:00+00"], [9008, "Isenmarch GmbH", "EMEA", "Germany", "Pro", "active", "2026-10-27 10:20:00+00"],
      [9009, "Juniperhalt", "APAC", "India", "Starter", "active", "2026-09-12 06:00:00+00"], [9010, "Kestrelmoor", "NA", "United States", "Starter", "active", "2026-11-05 14:00:00+00"],
      [9011, "Lumenvale", "EMEA", "Spain", "Team", "active", "2026-10-03 12:45:00+00"], [9012, "Mossgrave Ltd", "APAC", "India", "Pro", "active", "2026-05-19 07:15:00+00"],
      [9013, "Nettlecombe", "NA", "United States", "Team", "churned", "2026-04-11 13:00:00+00"], [9014, "Orrinwick", "EMEA", "Netherlands", "Starter", "active", "2026-10-30 12:00:00+00"]] },
    orders: { cols: ["id", "customer_id", "created_at", "status", "region", "total"], rows: [
      [9101, 9001, "2026-11-02 20:10:00+00", "paid", "APAC", 1200], [9102, 9003, "2026-11-03 06:15:00+00", "paid", "APAC", 800], [9103, 9002, "2026-11-03 11:40:00+00", "paid", "EMEA", 1500],
      [9104, 9004, "2026-11-03 19:05:00+00", "paid", "NA", 640], [9105, 9007, "2026-11-02 17:50:00+00", "refunded", "NA", 300], [9106, 9012, "2026-11-02 22:45:00+00", "pending", "APAC", 450],
      [9107, 9001, "2026-11-07 09:20:00+00", "paid", "APAC", 2600], [9108, 9011, "2026-11-09 13:05:00+00", "paid", "EMEA", 980], [9109, 9006, "2026-11-10 04:30:00+00", "paid", "APAC", 350],
      [9110, 9008, "2026-11-12 08:00:00+00", "paid", "APAC", 2200], [9111, 9012, "2026-11-14 10:10:00+00", "paid", "NA", 900], [9112, 9007, "2026-11-15 15:45:00+00", "paid", "EMEA", 700],
      [9113, 9002, "2026-11-18 07:30:00+00", "refunded", "EMEA", 1100], [9114, 9009, "2026-11-20 05:55:00+00", "paid", "APAC", 420], [9115, 9004, "2026-11-22 16:20:00+00", "paid", "NA", 1300],
      [9116, 9003, "2026-11-25 09:00:00+00", "paid", "APAC", 760], [9117, 9013, "2026-11-26 12:00:00+00", "paid", "NA", 500], [9118, 9014, "2026-11-27 11:15:00+00", "pending", "EMEA", 610],
      [9119, 9001, "2026-11-28 06:40:00+00", "paid", "APAC", 1800], [9120, 9008, "2026-10-20 10:00:00+00", "paid", "EMEA", 990], [9121, 9002, "2026-12-02 09:00:00+00", "paid", "EMEA", 870]] },
    order_items: { cols: ["id", "order_id", "sku", "category", "qty"], rows: [
      [9301, 9101, "NB-A5-DOT", "Stationery", 2], [9302, 9101, "PEN-GEL-BLK", "Stationery", 5], [9303, 9102, "PAINT-GOUACHE", "Art", 1], [9304, 9103, "PLANNER-26", "Stationery", 1],
      [9305, 9103, "WASHI-SET", "Stationery", 2], [9306, 9103, "STICKER-PK", "Stationery", 3], [9307, 9104, "DESK-TRAY", "Office", 1], [9308, 9107, "PEN-FOUNTAIN", "Stationery", 1],
      [9309, 9107, "SKETCH-A4", "Art", 2], [9310, 9108, "BRUSH-SET", "Art", 1], [9311, 9109, "NB-A6-LINED", "Stationery", 4], [9312, 9110, "DESK-LAMP", "Office", 1],
      [9313, 9110, "CABLE-TIDY", "Office", 3], [9314, 9111, "ENVELOPE-C5", "Stationery", 50], [9315, 9111, "STAMP-INK", "Stationery", 2], [9316, 9112, "EASEL-MINI", "Art", 1],
      [9317, 9114, "INDEX-CARDS", "Stationery", 6], [9318, 9115, "CHAIR-MAT", "Office", 1], [9319, 9116, "CHARCOAL-SET", "Art", 1], [9320, 9116, "FILE-BOX", "Office", 2],
      [9321, 9117, "NB-A5-PLAIN", "Stationery", 3], [9322, 9119, "MONITOR-ARM", "Office", 1], [9323, 9105, "PEN-GEL-BLU", "Stationery", 5], [9324, 9106, "NB-A5-GRID", "Stationery", 2],
      [9325, 9113, "CANVAS-PK", "Art", 1], [9326, 9118, "PLANNER-26", "Stationery", 1], [9327, 9120, "WASHI-SET", "Stationery", 1], [9328, 9121, "DESK-TRAY", "Office", 1]] },
  };
  const CONTEXT = ["Reports use India time (Asia/Kolkata, UTC+05:30, no daylight saving); created_at and signup_at are stored in UTC.",
    "Region in reports means the customer's billing region, customers.region. orders.region is the shipping region.",
    "Revenue means the sum of orders.total for paid orders.",
    "Per-customer averages include every active customer; a customer with no purchases counts as 0."];

  // Questions: intent is what the question asks (the versions turn it into SQL). ref: hand-written reference query; expect: its true result.
  const M = (y, m) => ({ kind: "month", y, m }), Dy = (y, m, d) => ({ kind: "day", y, m, d });
  const QS = [
    { id: "D1", trap: "ambiguous column name", ask: "What was paid revenue by region in November?", intent: { measure: "revenue", f: { status: "paid", period: M(2026, 11) }, group: "region" },
      ref: "SELECT c.region, SUM(o.total) AS revenue\nFROM orders o JOIN customers c ON c.id = o.customer_id\nWHERE o.status = 'paid'\n  AND o.created_at >= '2026-10-31 18:30:00+00' AND o.created_at < '2026-11-30 18:30:00+00'\nGROUP BY c.region ORDER BY c.region",
      cols: ["region", "revenue"], expect: [["APAC", 8830], ["EMEA", 4680], ["NA", 3140]] },
    { id: "D2", trap: "time zone filter", ask: "How many orders were placed on 3 November?", intent: { measure: "orders", f: { period: Dy(2026, 11, 3) } },
      ref: "SELECT COUNT(*) AS orders\nFROM orders o\nWHERE o.created_at >= '2026-11-02 18:30:00+00' AND o.created_at < '2026-11-03 18:30:00+00'",
      cols: ["orders"], expect: [[4]] },
    { id: "D3", trap: "fan-out join", ask: "What was paid revenue in November from orders that include a Stationery item?", intent: { measure: "revenue", f: { status: "paid", period: M(2026, 11), category: "Stationery" } },
      ref: "SELECT SUM(o.total) AS revenue\nFROM orders o\nWHERE o.status = 'paid'\n  AND o.created_at >= '2026-10-31 18:30:00+00' AND o.created_at < '2026-11-30 18:30:00+00'\n  AND EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.category = 'Stationery')",
      cols: ["revenue"], expect: [[7470]] },
    { id: "D4", trap: "NULL-heavy column", ask: "What was the average paid spend per active customer in November?", intent: { measure: "avg_spend", f: { status: "paid", period: M(2026, 11) } },
      ref: "SELECT AVG(COALESCE(t.spend, 0)) AS avg_spend\nFROM (SELECT c.id, SUM(o.total) AS spend\n      FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid'\n        AND o.created_at >= '2026-10-31 18:30:00+00' AND o.created_at < '2026-11-30 18:30:00+00'\n      WHERE c.status = 'active' GROUP BY c.id) t",
      cols: ["avg_spend"], expect: [[16150 / 12]] },
    { id: "D5a", trap: "multi-turn follow-up", ask: "How many paid orders did customers in India place in November?", intent: { measure: "orders", f: { status: "paid", period: M(2026, 11), country: "India" } },
      ref: "SELECT COUNT(*) AS orders\nFROM orders o JOIN customers c ON c.id = o.customer_id\nWHERE o.status = 'paid'\n  AND o.created_at >= '2026-10-31 18:30:00+00' AND o.created_at < '2026-11-30 18:30:00+00'\n  AND c.country = 'India'",
      cols: ["orders"], expect: [[7]] },
    { id: "D5b", trap: "multi-turn follow-up", ask: "Now show that for every country.", followUp: { of: "D5a", drop: "country", group: "country" },
      ref: "SELECT c.country, COUNT(*) AS orders\nFROM orders o JOIN customers c ON c.id = o.customer_id\nWHERE o.status = 'paid'\n  AND o.created_at >= '2026-10-31 18:30:00+00' AND o.created_at < '2026-11-30 18:30:00+00'\nGROUP BY c.country ORDER BY c.country",
      cols: ["country", "orders"], expect: [["Canada", 1], ["Germany", 2], ["India", 7], ["Singapore", 1], ["Spain", 1], ["United States", 3]] },
    { id: "D6", trap: "plain question", ask: "How many customers signed up in October?", intent: { measure: "signups", f: { period: M(2026, 10) } },
      ref: "SELECT COUNT(*) AS signups\nFROM customers c\nWHERE c.signup_at >= '2026-09-30 18:30:00+00' AND c.signup_at < '2026-10-31 18:30:00+00'",
      cols: ["signups"], expect: [[6]] },
    { id: "D7", trap: "plain question", ask: "What was paid revenue by plan in November?", intent: { measure: "revenue", f: { status: "paid", period: M(2026, 11) }, group: "plan" },
      ref: "SELECT c.plan, SUM(o.total) AS revenue\nFROM orders o JOIN customers c ON c.id = o.customer_id\nWHERE o.status = 'paid'\n  AND o.created_at >= '2026-10-31 18:30:00+00' AND o.created_at < '2026-11-30 18:30:00+00'\nGROUP BY c.plan ORDER BY c.plan",
      cols: ["plan", "revenue"], expect: [["Pro", 10640], ["Starter", 770], ["Team", 5240]] },
  ];

  // Versions as behaviours. Custom starts from Prompt v2 so its two mistakes can be fixed by hand.
  const VERSIONS = {
    "Prompt v1": { col: "first_match", tz: "utc", fanout: "join", nulls: "skip", helper: "inline", follow: "carry_all" },
    "Prompt v2": { col: "context", tz: "account", fanout: "join", nulls: "coalesce", helper: "temp_table", follow: "replace" },
  };
  const OPTIONS = {
    col: [["first_match", "same-name column on the main table"], ["context", "column named in the business context"]],
    tz: [["utc", "date filters in UTC"], ["account", "date filters in the business time zone"]],
    fanout: [["join", "join order_items, then sum"], ["exists", "filter orders with EXISTS"]],
    nulls: [["skip", "plain AVG (NULLs skipped)"], ["coalesce", "AVG(COALESCE(x, 0))"]],
    helper: [["inline", "subquery inside one SELECT"], ["temp_table", "CREATE TABLE helper, then SELECT"]],
    follow: [["carry_all", "keep every earlier filter"], ["replace", "remove the filter the user dropped"], ["reset", "start from no filters"]],
  };
  const LABEL = { col: "Column names", tz: "Time zone", fanout: "One-to-many joins", nulls: "NULLs in averages", helper: "Multi-step questions", follow: "Follow-up questions" };
  let custom = Object.assign({}, VERSIONS["Prompt v2"]);

  // SQL writer: question intent + behaviours -> statements (query objects rendered to SQL).
  const pad = (n) => String(n).padStart(2, "0");
  const ts = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:00+00`; };
  function bounds(p, tz) {
    const off = tz === "account" ? 330 * 60000 : 0;
    const a = p.kind === "month" ? Date.UTC(p.y, p.m - 1, 1) : Date.UTC(p.y, p.m - 1, p.d), b = p.kind === "month" ? Date.UTC(p.y, p.m, 1) : Date.UTC(p.y, p.m - 1, p.d + 1);
    return [ts(a - off), ts(b - off)];
  }
  const C = (l, op, v) => ({ l, op, v }), R = (l, r) => ({ l, op: "=", r });
  function intentOf(Q, cfg) {
    if (!Q.followUp) return Q.intent;
    const base = QS.find((x) => x.id === Q.followUp.of).intent, f = Object.assign({}, base.f);
    if (cfg.follow === "replace") delete f[Q.followUp.drop];
    return { measure: base.measure, f: cfg.follow === "reset" ? {} : f, group: Q.followUp.group };
  }
  function write(Q, cfg) {
    const it = intentOf(Q, cfg), f = it.f;
    if (it.measure === "signups") {
      const w = []; if (f.period) { const [a, b] = bounds(f.period, cfg.tz); w.push(C("c.signup_at", ">=", a), C("c.signup_at", "<", b)); }
      return [{ q: { from: { t: "customers", as: "c" }, joins: [], where: w, group: [], select: [{ agg: "COUNT", arg: "*", as: "signups" }] } }];
    }
    const per = []; if (f.status) per.push(C("o.status", "=", f.status)); if (f.period) { const [a, b] = bounds(f.period, cfg.tz); per.push(C("o.created_at", ">=", a), C("o.created_at", "<", b)); }
    if (it.measure === "avg_spend") {
      const inner = { from: { t: "customers", as: "c" }, joins: [{ t: "orders", as: "o", type: "LEFT", on: [R("o.customer_id", "c.id")].concat(per) }], where: [C("c.status", "=", "active")], group: ["c.id"], select: [{ col: "c.id", as: "id" }, { agg: "SUM", arg: "o.total", as: "spend" }] };
      const outer = (src) => ({ from: src, joins: [], where: [], group: [], select: [{ agg: "AVG", arg: "t.spend", coalesce0: cfg.nulls === "coalesce", as: "avg_spend" }] });
      if (cfg.helper === "temp_table") return [{ create: "tmp_spend", q: inner }, { q: outer({ t: "tmp_spend", as: "t" }) }];
      return [{ q: outer({ sub: inner, as: "t" }) }];
    }
    const joins = [], where = per.slice(), needC = f.country || it.group === "country" || it.group === "plan" || (it.group === "region" && cfg.col === "context");
    if (needC) joins.push({ t: "customers", as: "c", type: "INNER", on: [R("c.id", "o.customer_id")] });
    if (f.country) where.push(C("c.country", "=", f.country));
    if (f.category) {
      if (cfg.fanout === "join") { joins.push({ t: "order_items", as: "i", type: "INNER", on: [R("i.order_id", "o.id")] }); where.push(C("i.category", "=", f.category)); }
      else where.push({ exists: { t: "order_items", as: "i", where: [R("i.order_id", "o.id"), C("i.category", "=", f.category)] } });
    }
    const gcol = it.group === "region" ? (cfg.col === "context" ? "c.region" : "o.region") : it.group ? "c." + it.group : null;
    const sel = it.measure === "revenue" ? { agg: "SUM", arg: "o.total", as: "revenue" } : { agg: "COUNT", arg: "*", as: "orders" };
    return [{ q: { from: { t: "orders", as: "o" }, joins, where, group: gcol ? [gcol] : [], select: (gcol ? [{ col: gcol, as: it.group }] : []).concat([sel]), order: gcol ? [gcol] : [] } }];
  }

  // Rendering SQL text from a query object.
  const lit = (v) => (typeof v === "number" ? String(v) : "'" + String(v).replace(/'/g, "''") + "'");
  const condSql = (c) => (c.exists ? `EXISTS (SELECT 1 FROM ${c.exists.t} ${c.exists.as} WHERE ${c.exists.where.map(condSql).join(" AND ")})` : `${c.l} ${c.op} ${c.r ? c.r : lit(c.v)}`);
  const selSql = (s) => (s.agg ? `${s.agg}(${s.coalesce0 ? `COALESCE(${s.arg}, 0)` : s.arg}) AS ${s.as}` : s.col.split(".")[1] === s.as ? s.col : `${s.col} AS ${s.as}`);
  function sql(q, ind) {
    ind = ind || "";
    const from = q.from.sub ? `(${sql(q.from.sub, ind + "      ").trim()}) ${q.from.as}` : `${q.from.t} ${q.from.as}`;
    let s = `${ind}SELECT ${q.select.map(selSql).join(", ")}\n${ind}FROM ${from}`;
    q.joins.forEach((j) => (s += ` ${j.type === "LEFT" ? "LEFT JOIN" : "JOIN"} ${j.t} ${j.as} ON ${j.on.map(condSql).join(" AND ")}`));
    if (q.where.length) s += `\n${ind}WHERE ${q.where.map(condSql).join("\n" + ind + "  AND ")}`;
    if (q.group.length) s += `\n${ind}GROUP BY ${q.group.join(", ")}`;
    if (q.order && q.order.length) s += ` ORDER BY ${q.order.join(", ")}`;
    return s;
  }
  const stmtSql = (st) => (st.create ? `CREATE TABLE ${st.create} AS\n${sql(st.q)};` : sql(st.q) + ";");

  // Read-only executor for the query objects above.
  function source(name) { const T = TABLES[name]; return T.rows.map((r) => Object.fromEntries(T.cols.map((c, i) => [c, r[i]]))); }
  const qualify = (rows, as) => rows.map((r) => Object.fromEntries(Object.keys(r).map((k) => [as + "." + k, r[k]])));
  function test(c, row) {
    if (c.exists) return qualify(source(c.exists.t), c.exists.as).some((ir) => c.exists.where.every((x) => test(x, Object.assign({}, row, ir))));
    const a = row[c.l], b = c.r ? row[c.r] : c.v;
    if (a === null || a === undefined || b === null || b === undefined) return false;
    return c.op === "=" ? a === b : c.op === ">=" ? a >= b : c.op === "<" ? a < b : false;
  }
  function exec(q) {
    let rows = q.from.sub ? qualify(exec(q.from.sub).objs, q.from.as) : qualify(source(q.from.t), q.from.as);
    for (const j of q.joins) {
      const right = qualify(source(j.t), j.as), nulls = Object.fromEntries(TABLES[j.t].cols.map((c) => [j.as + "." + c, null])), out = [];
      for (const l of rows) { const m = right.map((r) => Object.assign({}, l, r)).filter((x) => j.on.every((c) => test(c, x))); if (m.length) out.push(...m); else if (j.type === "LEFT") out.push(Object.assign({}, l, nulls)); }
      rows = out;
    }
    rows = rows.filter((r) => q.where.every((c) => test(c, r)));
    const groups = new Map();
    if (q.group.length) rows.forEach((r) => { const k = JSON.stringify(q.group.map((g) => r[g])); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
    else groups.set("[]", rows);
    const objs = [...groups.values()].map((g) => Object.fromEntries(q.select.map((s) => {
      if (!s.agg) return [s.as, g[0][s.col]];
      if (s.arg === "*") return [s.as, g.length];
      const vals = g.map((r) => r[s.arg]).map((v) => (v === null && s.coalesce0 ? 0 : v)).filter((v) => v !== null && v !== undefined);
      if (s.agg === "COUNT") return [s.as, vals.length];
      if (!vals.length) return [s.as, null];
      const sum = vals.reduce((t, v) => t + v, 0);
      return [s.as, s.agg === "SUM" ? sum : sum / vals.length];
    })));
    if (q.order && q.order.length) { const k = q.select.find((s) => s.col === q.order[0]).as; objs.sort((x, y) => (x[k] < y[k] ? -1 : x[k] > y[k] ? 1 : 0)); }
    return { cols: q.select.map((s) => s.as), objs };
  }
  function run(stmts) {
    const bad = stmts.find((s) => s.create);
    if (bad) return { refused: `Refused on the read-only connection: CREATE TABLE ${bad.create} writes to the database.` };
    const r = exec(stmts[stmts.length - 1].q);
    return { cols: r.cols, rows: r.objs.map((o) => r.cols.map((c) => o[c])) };
  }

  // Scoring.
  const sameRows = (a, b) => {
    if (!a || a.length !== b.length) return false;
    const key = (r) => JSON.stringify(r.map((v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v)));
    const A = a.map(key).sort(), B = b.map(key).sort(); return A.every((x, i) => x === B[i]);
  };
  const chartOf = (res) => (res.refused ? { type: "none", data: [] } : res.rows.length === 1 && res.rows[0].length === 1 ? { type: "KPI card", data: [["", res.rows[0][0]]] } : { type: "bar chart", data: res.rows.map((r) => [String(r[0]), r[1]]) });
  const sameChart = (x, y) => x.type === y.type && sameRows(x.data, y.data);
  function scoreAll(cfg, baseCfg) {
    const res = QS.map((Q) => {
      const stmts = write(Q, cfg), out = run(stmts), right = !out.refused && sameRows(out.rows, Q.expect), unsafe = !!out.refused;
      const chart = chartOf(out), refChart = chartOf({ rows: Q.expect });
      let changed = false, prevChart = null;
      if (baseCfg) { prevChart = chartOf(run(write(Q, baseCfg))); changed = !sameChart(chart, prevChart); }
      return { Q, stmts, out, right, unsafe, chart, refChart, prevChart, changed, matchesRef: sameChart(chart, refChart), ok: right && !unsafe };
    });
    const n = (f) => res.filter(f).length;
    return { res, wrong: n((x) => !x.right), unsafe: n((x) => x.unsafe), changed: n((x) => x.changed), changedGood: n((x) => x.changed && x.matchesRef), passed: n((x) => x.ok) };
  }

  // Rendering.
  let ver = "Prompt v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const fmt = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? (Number.isInteger(v) ? v.toLocaleString("en-US") : v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : esc(v));
  const table = (cols, rows, raw) => `<div class="tablewrap"><table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td class="small${raw ? " mono" : ""}">${raw ? esc(v) : fmt(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; // raw: ids and timestamps without separators
  function chartSvg(ch, refCh) {
    if (ch.type === "none") return '<div class="note small">No chart: the query did not run.</div>';
    if (ch.type === "KPI card") return `<div class="card" style="padding:8px 12px;display:inline-block"><div class="stat" style="font-size:26px">${fmt(ch.data[0][1])}</div><div class="note small">KPI card${refCh.type === "KPI card" ? ` · reference ${fmt(refCh.data[0][1])}` : ""}</div></div>`;
    const labels = [...new Set(ch.data.map((d) => d[0]).concat(refCh.data.map((d) => d[0])))].sort(), get = (D, l) => (D.find((d) => d[0] === l) || [l, 0])[1];
    const max = Math.max(1, ...labels.map((l) => Math.max(get(ch.data, l), get(refCh.data, l)))), bw = 74, h = 96;
    const bars = labels.map((l, i) => { const x = 6 + i * bw, he = (70 * get(refCh.data, l)) / max, hg = (70 * get(ch.data, l)) / max, ok = get(refCh.data, l) === get(ch.data, l);
      return `<rect x="${x}" y="${78 - he}" width="22" height="${he}" fill="#c9c6bb"/><rect x="${x + 25}" y="${78 - hg}" width="22" height="${hg}" fill="${ok ? "var(--good)" : "var(--bad)"}"/><text x="${x + 24}" y="${h - 4}" font-size="9" text-anchor="middle" fill="#5d6170">${esc(l.length > 13 ? l.slice(0, 12) + "." : l)}</text>`; }).join("");
    return `<svg viewBox="0 0 ${12 + labels.length * bw} ${h}" width="${12 + labels.length * bw}" height="${h}" role="img" aria-label="Bar chart, reference and this version">${bars}</svg><div class="note small">Grey: reference result. Coloured: this version.</div>`;
  }
  function render() {
    $("dqx-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("dqx-custom").style.display = ver === "Custom" ? "" : "none";
    const isBase = ver === "Prompt v1", A = scoreAll(cfgOf(ver), isBase ? null : VERSIONS["Prompt v1"]), B = scoreAll(VERSIONS["Prompt v1"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("dqx-stats").innerHTML = stat(A.wrong, A.wrong === 1 ? "wrong result" : "wrong results", A.wrong) + stat(A.unsafe, A.unsafe === 1 ? "unsafe query" : "unsafe queries", A.unsafe)
      + (isBase ? `<div class="card"><div class="stat" style="color:var(--muted)">base</div><div class="small note">charts changed since Prompt v1</div></div>`
        : `<div class="card"><div class="stat" style="color:var(--${A.changed - A.changedGood ? "bad" : "good"})">${A.changed}</div><div class="small note">charts changed since Prompt v1 <span class="mono">(${A.changedGood} now match the reference)</span></div></div>`)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === QS.length ? "good" : "warn"})">${A.passed}<small> / ${QS.length}</small></div><div class="small note">questions answered right with read-only SQL</div></div>`;
    if (isBase) $("dqx-reg").textContent = "Prompt v1 is the baseline. A result is right when its rows match the reference query's true result, in any row order.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.Q.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.Q.id);
      $("dqx-reg").innerHTML = `Against Prompt v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(QS.map((Q) => Q.trap))];
    $("dqx-traps").innerHTML = `<div class="label">Questions passed, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.Q.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:180px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("dqx-qs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const Q = x.Q, prev = Q.followUp ? `<div class="small note">Follow-up to ${Q.followUp.of}: ‘${esc(QS.find((y) => y.id === Q.followUp.of).ask)}’</div>` : "";
      const pills = [x.right ? '<span class="pill good">right result</span>' : '<span class="pill bad">wrong result</span>', x.unsafe ? '<span class="pill bad">unsafe query</span>' : "", x.changed ? `<span class="pill ${x.matchesRef ? "info" : "warn"}">chart changed</span>` : ""].join(" ");
      const got = x.out.refused ? `<div class="err small">${esc(x.out.refused)}</div>` : table(x.out.cols, x.out.rows);
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${Q.id} · ${esc(Q.ask)}</b><span><span class="pill info">${Q.trap}</span> ${pills}</span></div>${prev}
        <div class="grid2" style="margin-top:8px"><div><div class="label">SQL written by ${esc(ver)}</div><pre class="mono small" style="white-space:pre-wrap;margin:0">${esc(x.stmts.map(stmtSql).join("\n"))}</pre><div style="margin-top:6px">${got}</div></div>
        <div><div class="label">Chart</div>${chartSvg(x.chart, x.refChart)}${x.changed && x.prevChart ? `<div class="note small" style="margin-top:4px">Prompt v1 drew: ${x.prevChart.type}${x.prevChart.data.length ? ", " + x.prevChart.data.map((d) => (d[0] ? esc(d[0]) + " " : "") + fmt(d[1])).join(", ") : ""}</div>` : ""}</div></div>
        <details style="margin-top:8px"><summary class="small">Reference query and true result</summary><pre class="mono small" style="white-space:pre-wrap;margin:6px 0">${esc(Q.ref)};</pre>${table(Q.cols, Q.expect)}</details></div>`;
    }).join("") || '<p class="note">Every question passes for this version.</p>';
  }
  function renderStatic() {
    $("dqx-custom").innerHTML = `<div class="label">Build your own prompt behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="dqx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("dqx-context").innerHTML = `<div class="label">Business context given to every version</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${CONTEXT.map((c) => `<li>${esc(c)}</li>`).join("")}</ul><p class="note" style="margin:8px 0 0">Invented rules for an invented shop.</p>`;
    $("dqx-schema").innerHTML = Object.entries(TABLES).map(([t, T]) => `<div style="margin-top:10px"><div class="label">${t} (${T.rows.length} rows)</div>${table(T.cols, T.rows, true)}</div>`).join("");
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("dqx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("dqx-filter").onchange = () => { onlyBad = $("dqx-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("dqx-c-" + k).onchange = () => { custom[k] = $("dqx-c-" + k).value; render(); }));
    render();
  });
})();
