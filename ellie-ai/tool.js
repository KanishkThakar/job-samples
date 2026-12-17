/* Model drift checks (demo). Reads a physical data model export (JSON, a made-up shape standing in for a modelling
   tool's export) and the live schema as rows of information_schema.columns, matches entities and attributes to tables
   and columns, and reports missing or extra columns, type and nullability mismatches, renamed and undocumented
   tables, with a CI exit code. Five synthetic migrations show what each one does to the report. All tables invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- The documented model (physical layer of a small claims domain, synthetic) ----------
  const A = (name, physicalName, dataType, nullable, extra) => ({ name, physicalName, dataType, nullable, ...(extra || {}) });
  const MODEL = { model: "Claims domain · physical model (synthetic)", version: "3.4", entities: [
    { name: "Customer", glossaryTerm: "Customer", physicalName: "customer", attributes: [A("Customer ID", "customer_id", "BIGINT", false, { primaryKey: true }), A("Full name", "full_name", "VARCHAR(200)", false), A("Email", "email", "VARCHAR(120)", true), A("Birth date", "birth_date", "DATE", true), A("Created at", "created_at", "TIMESTAMP", false)] },
    { name: "Policy", glossaryTerm: "Active policy", physicalName: "policy", attributes: [A("Policy ID", "policy_id", "BIGINT", false, { primaryKey: true }), A("Customer ID", "customer_id", "BIGINT", false), A("Product code", "product_code", "VARCHAR(20)", false), A("Start date", "start_date", "DATE", false), A("End date", "end_date", "DATE", false), A("Annual premium", "annual_premium", "NUMERIC(12,2)", false)] },
    { name: "Coverage", glossaryTerm: "Coverage", physicalName: "coverage", attributes: [A("Coverage ID", "coverage_id", "BIGINT", false, { primaryKey: true }), A("Policy ID", "policy_id", "BIGINT", false), A("Peril", "peril", "VARCHAR(40)", false), A("Limit amount", "limit_amount", "NUMERIC(14,2)", false), A("Deductible", "deductible", "NUMERIC(12,2)", true)] },
    { name: "Claim", glossaryTerm: "Claim", physicalName: "claim", attributes: [A("Claim ID", "claim_id", "BIGINT", false, { primaryKey: true }), A("Policy ID", "policy_id", "BIGINT", false), A("Loss date", "loss_date", "DATE", false), A("Status", "status", "VARCHAR(20)", false), A("Reserve amount", "reserve_amount", "NUMERIC(12,2)", true), A("Is litigated", "is_litigated", "BOOLEAN", false)] },
    { name: "Claim payment", glossaryTerm: "Claim payment", physicalName: "claim_payment", attributes: [A("Payment ID", "payment_id", "BIGINT", false, { primaryKey: true }), A("Claim ID", "claim_id", "BIGINT", false), A("Paid amount", "paid_amount", "NUMERIC(12,2)", false), A("Paid at", "paid_at", "TIMESTAMP", false), A("Payee IBAN (masked)", "payee_iban_masked", "VARCHAR(34)", true)] },
  ] };

  // ---------- Type handling ----------
  function parseSqlType(t) {   // "NUMERIC(12,2)" -> canonical {k, len|bits|p,s}
    const m = String(t).trim().toLowerCase().match(/^([a-z_ ]+?)\s*(?:\((\d+)\s*(?:,\s*(\d+))?\))?$/); if (!m) return { k: "unknown", raw: t };
    const b = m[1].trim(), a = m[2] ? +m[2] : null, c = m[3] ? +m[3] : 0;
    if (/^(int|integer|int4)$/.test(b)) return { k: "int", bits: 32 }; if (/^(bigint|int8)$/.test(b)) return { k: "int", bits: 64 }; if (/^(smallint|int2)$/.test(b)) return { k: "int", bits: 16 };
    if (/^(varchar|character varying|string|text|char|character)$/.test(b)) return { k: "str", len: a || Infinity };
    if (/^(numeric|decimal|number)$/.test(b)) return { k: "dec", p: a || 38, s: c };
    if (b === "date") return { k: "date" }; if (/^(timestamp|timestamp without time zone|timestamp_ntz|datetime)$/.test(b)) return { k: "ts" }; if (/^(timestamptz|timestamp with time zone|timestamp_tz)$/.test(b)) return { k: "tstz" };
    if (/^(bool|boolean)$/.test(b)) return { k: "bool" }; return { k: "unknown", raw: t };
  }
  // Snowflake stores every integer type as NUMBER(38,0) and a VARCHAR without length as 16,777,216 characters.
  const SF_MAXLEN = 16777216;
  function forDialect(c, d) { if (d !== "snowflake") return c; if (c.k === "int") return { k: "dec", p: 38, s: 0 }; if (c.k === "str" && c.len === Infinity) return { k: "str", len: SF_MAXLEN }; return c; }
  const show = (c) => c.k === "int" ? (c.bits === 64 ? "bigint" : c.bits === 16 ? "smallint" : "integer") : c.k === "str" ? (c.len === Infinity ? "text" : `varchar(${c.len})`) : c.k === "dec" ? `numeric(${c.p},${c.s})` : c.k === "ts" ? "timestamp" : c.k === "tstz" ? "timestamptz" : c.k === "unknown" ? String(c.raw) : c.k === "bool" ? "boolean" : c.k;
  function cmpType(model, live) {
    if (JSON.stringify(model) === JSON.stringify(live)) return "same";
    if (model.k !== live.k) return "changed";
    if (model.k === "int") return live.bits > model.bits ? "widened" : "changed";
    if (model.k === "str") return live.len > model.len ? "widened" : "changed";
    if (model.k === "dec") return live.p - live.s >= model.p - model.s && live.s >= model.s ? "widened" : "changed";
    return "changed";
  }
  // information_schema.columns row -> canonical type
  function rowType(r) {
    const t = String(r.data_type).toLowerCase(), len = r.character_maximum_length ? +r.character_maximum_length : null;
    if (t === "integer") return { k: "int", bits: 32 }; if (t === "bigint") return { k: "int", bits: 64 }; if (t === "smallint") return { k: "int", bits: 16 };
    if (t === "character varying" || t === "text" || t === "varchar") return { k: "str", len: len || (r.dialect === "snowflake" ? SF_MAXLEN : Infinity) };
    if (t === "numeric" || t === "number") return { k: "dec", p: +r.numeric_precision || 38, s: +r.numeric_scale || 0 };
    return parseSqlType(t);
  }

  // ---------- The live database: a baseline in sync with the model, then migrations ----------
  const baseDb = () => Object.fromEntries(MODEL.entities.map((e) => [e.physicalName, e.attributes.map((a) => ({ name: a.physicalName, type: parseSqlType(a.dataType), nullable: a.nullable }))]));
  const col = (db, t, c) => db[t].find((x) => x.name === c);
  const MIGRATIONS = [
    { id: "M0", title: "Baseline", sql: "-- schema created from the model's DDL export; nothing has changed yet", apply: () => {}, expect: [] },
    { id: "M1", title: "Hotfix adds a column", sql: "-- hotfix-9021: brokers need a code on the policy\nALTER TABLE policy ADD COLUMN broker_code varchar(12);",
      apply: (db) => db.policy.push({ name: "broker_code", type: { k: "str", len: 12 }, nullable: true }), expect: ["extra_column policy.broker_code"] },
    { id: "M2", title: "Two types widened", sql: "ALTER TABLE claim ALTER COLUMN reserve_amount TYPE numeric(14,2);\nALTER TABLE customer ALTER COLUMN email TYPE varchar(254);",
      apply: (db) => { col(db, "claim", "reserve_amount").type = { k: "dec", p: 14, s: 2 }; col(db, "customer", "email").type = { k: "str", len: 254 }; }, expect: ["type_widened claim.reserve_amount", "type_widened customer.email"] },
    { id: "M3", title: "Another team renames a table", sql: "-- payments team, ticket 9-118\nALTER TABLE claim_payment RENAME TO claim_payout;",
      apply: (db) => { db.claim_payout = db.claim_payment; delete db.claim_payment; }, expect: ["possible_rename claim_payment"] },
    { id: "M4", title: "Nullability relaxed, scratch table left behind", sql: "ALTER TABLE policy ALTER COLUMN end_date DROP NOT NULL;\nCREATE TABLE tmp_policy_backfill (policy_id bigint, end_date date, loaded_at timestamp);",
      apply: (db) => { col(db, "policy", "end_date").nullable = true; db.tmp_policy_backfill = [{ name: "policy_id", type: { k: "int", bits: 64 }, nullable: true }, { name: "end_date", type: { k: "date" }, nullable: true }, { name: "loaded_at", type: { k: "ts" }, nullable: true }]; },
      expect: ["null_weaker policy.end_date", "undocumented_table tmp_policy_backfill"] },
    { id: "M5", title: "A type changed, a column dropped, one added", sql: "ALTER TABLE customer ALTER COLUMN birth_date TYPE text;\nALTER TABLE coverage DROP COLUMN deductible;\nALTER TABLE claim_payout ADD COLUMN payout_ref varchar(40);",
      apply: (db) => { col(db, "customer", "birth_date").type = { k: "str", len: Infinity }; db.coverage = db.coverage.filter((c) => c.name !== "deductible"); db.claim_payout.push({ name: "payout_ref", type: { k: "str", len: 40 }, nullable: true }); },
      expect: ["type_changed customer.birth_date", "missing_column coverage.deductible", "extra_column claim_payment.payout_ref"] },
  ];
  function dbAt(step) { const db = baseDb(); for (let i = 0; i <= step; i++) MIGRATIONS[i].apply(db); return db; }
  function infoRows(db, dialect) {
    const rows = [];
    for (const [t, cols] of Object.entries(db)) cols.forEach((c, i) => {
      const ty = forDialect(c.type, dialect), sf = dialect === "snowflake", up = (s) => (sf ? s.toUpperCase() : s);
      const dt = sf ? ({ dec: "NUMBER", str: "TEXT", date: "DATE", ts: "TIMESTAMP_NTZ", tstz: "TIMESTAMP_TZ", bool: "BOOLEAN" }[ty.k])
        : ({ int: ty.bits === 64 ? "bigint" : ty.bits === 16 ? "smallint" : "integer", str: ty.len === Infinity ? "text" : "character varying", dec: "numeric", date: "date", ts: "timestamp without time zone", tstz: "timestamp with time zone", bool: "boolean" }[ty.k]);
      rows.push({ table_schema: up("claims"), table_name: up(t), column_name: up(c.name), ordinal_position: i + 1, data_type: dt,
        character_maximum_length: ty.k === "str" && ty.len !== Infinity ? ty.len : "", numeric_precision: ty.k === "dec" ? ty.p : ty.k === "int" ? ty.bits : "", numeric_scale: ty.k === "dec" ? ty.s : ty.k === "int" ? 0 : "", is_nullable: c.nullable ? "YES" : "NO" });
    });
    return rows;
  }
  const HEAD = ["table_schema", "table_name", "column_name", "ordinal_position", "data_type", "character_maximum_length", "numeric_precision", "numeric_scale", "is_nullable"];
  const toCsv = (rows) => [HEAD.join(",")].concat(rows.map((r) => HEAD.map((h) => r[h]).join(","))).join("\n");
  function parseCsv(text) {
    const lines = text.trim().split(/\r?\n/).filter(Boolean); const head = lines[0].split(",").map((h) => h.trim().toLowerCase());
    return lines.slice(1).map((l) => { const v = l.split(","); return Object.fromEntries(head.map((h, i) => [h, (v[i] || "").trim()])); });
  }

  // ---------- The drift checker ----------
  const SEV = { missing_table: "error", missing_column: "error", type_changed: "error", null_weaker: "error", possible_rename: "warn", extra_column: "warn", undocumented_table: "warn", type_widened: "warn", null_stricter: "warn" };
  function check(model, rows, dialect) {
    const lower = (s) => String(s).toLowerCase();
    const live = {}; for (const r of rows) { const t = lower(r.table_name); (live[t] = live[t] || []).push({ name: lower(r.column_name), type: rowType({ ...r, dialect }), nullable: /^y/i.test(r.is_nullable) }); }
    const out = [], used = new Set();
    const add = (kind, key, detail) => out.push({ kind, sev: SEV[kind], key, detail });
    const jacc = (ent, cols) => { const a = new Set(ent.attributes.map((x) => lower(x.physicalName))), b = new Set(cols.map((c) => c.name)); const i = [...a].filter((x) => b.has(x)).length; return { i, j: i / (a.size + b.size - i) }; };
    const unmatched = model.entities.filter((e) => !live[lower(e.physicalName)]);
    model.entities.filter((e) => live[lower(e.physicalName)]).forEach((e) => used.add(lower(e.physicalName)));
    const pairs = [];
    for (const e of unmatched) {   // a missing table plus an undocumented one with nearly the same columns is most likely a rename
      const cands = Object.keys(live).filter((t) => !used.has(t)).map((t) => ({ t, ...jacc(e, live[t]) })).sort((a, b) => b.j - a.j);
      if (cands.length && cands[0].j >= 0.6) { used.add(cands[0].t); pairs.push([e, cands[0].t]); add("possible_rename", lower(e.physicalName), `${e.name}: table ${e.physicalName} is gone and ${cands[0].t} has ${cands[0].i} of its ${e.attributes.length} columns (Jaccard ${cands[0].j.toFixed(2)}). Rename the physical name in the model or restore the table.`); }
      else add("missing_table", lower(e.physicalName), `${e.name}: no table ${e.physicalName} in the database.`);
    }
    const compare = (e, t) => {
      const cols = live[t], seen = new Set();
      for (const a of e.attributes) {
        const c = cols.find((x) => x.name === lower(a.physicalName)), k = `${lower(e.physicalName)}.${lower(a.physicalName)}`;
        if (!c) { add("missing_column", k, `${e.name}.${a.name}: column ${a.physicalName} is in the model but not in ${t}.`); continue; }
        seen.add(c.name);
        const mt = forDialect(parseSqlType(a.dataType), dialect), cmp = cmpType(mt, c.type);
        if (cmp !== "same") add(cmp === "widened" ? "type_widened" : "type_changed", k, `${e.name}.${a.name}: model ${show(mt)}, database ${show(c.type)}${cmp === "widened" ? " (wider, existing data still fits; update the model)" : " (values may no longer match the documented type)"}.`);
        if (!a.nullable && c.nullable) add("null_weaker", k, `${e.name}.${a.name}: the model says NOT NULL, the database allows nulls.`);
        if (a.nullable && !c.nullable) add("null_stricter", k, `${e.name}.${a.name}: the model allows nulls, the database says NOT NULL.`);
      }
      cols.filter((c) => !seen.has(c.name)).forEach((c) => add("extra_column", `${lower(e.physicalName)}.${c.name}`, `${t}.${c.name} (${show(c.type)}) is not documented on ${e.name}.`));
    };
    model.entities.filter((e) => live[lower(e.physicalName)]).forEach((e) => compare(e, lower(e.physicalName)));
    pairs.forEach(([e, t]) => compare(e, t));
    Object.keys(live).filter((t) => !used.has(t)).forEach((t) => add("undocumented_table", t, `${t} (${live[t].length} columns) has no entity in the model.`));
    const order = { error: 0, warn: 1 }; out.sort((a, b) => order[a.sev] - order[b.sev] || a.key.localeCompare(b.key));
    return out;
  }
  const keyOf = (f) => `${f.kind} ${f.key}`;

  // ---------- UI ----------
  let step = MIGRATIONS.length - 1;
  const $ = (id) => document.getElementById(id);
  function fill() { const d = $("el-dialect").value; $("el-model").value = JSON.stringify(MODEL, null, 1); $("el-live").value = toCsv(infoRows(dbAt(step), d)); $("el-sql").textContent = MIGRATIONS.slice(1, step + 1).map((m) => `-- ${m.id} · ${m.title}\n${m.sql}`).join("\n\n") || MIGRATIONS[0].sql; }
  function runCheck() {
    let model, rows; const d = $("el-dialect").value;
    try { model = JSON.parse($("el-model").value); rows = parseCsv($("el-live").value); } catch (e) { $("el-out").innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const f = check(model, rows, d), errs = f.filter((x) => x.sev === "error").length, warns = f.length - errs, strict = $("el-strict").checked;
    const code = errs || (strict && warns) ? 1 : 0;
    const exp = new Set(MIGRATIONS.slice(0, step + 1).flatMap((m) => m.expect)), got = new Set(f.map(keyOf));
    const pristine = $("el-model").value === JSON.stringify(MODEL, null, 1) && $("el-live").value === toCsv(infoRows(dbAt(step), d));
    const miss = [...exp].filter((k) => !got.has(k)), extra = [...got].filter((k) => !exp.has(k));
    const log = `$ drift-check --model model.json --schema information_schema.csv --dialect ${d}${strict ? " --fail-on-warn" : ""}\n` + (f.length ? f.map((x) => `${x.sev.toUpperCase().padEnd(5)} ${x.kind.padEnd(18)} ${x.key}`).join("\n") : "no drift") + `\n${errs} error(s), ${warns} warning(s) · exit ${code}`;
    $("el-out").innerHTML = `<div class="grid3"><div class="card"><div class="label">CI result</div><div class="stat" style="color:${code ? "var(--bad)" : "var(--good)"}">exit ${code}</div><div class="note">${code ? "The pipeline stops until the model or the schema is fixed." : "Model and database agree" + (warns ? " apart from warnings." : ".")}</div></div>
      <div class="card"><div class="label">Findings</div><div class="stat">${errs} <small>errors</small> ${warns} <small>warnings</small></div></div>
      <div class="card"><div class="label">Checker self-test</div>${pristine ? `<div class="stat" style="color:${miss.length || extra.length ? "var(--bad)" : "var(--good)"}">${exp.size - miss.length}/${exp.size}</div><div class="note">planted drifts found · ${extra.length} unexpected${miss.length ? " · missed " + esc(miss.join(", ")) : ""}</div>` : '<div class="note">You edited the inputs, so there is no answer key to compare against.</div>'}</div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Severity</th><th>Check</th><th>Where</th><th>What the report says</th></tr>${f.map((x) => `<tr><td><span class="pill ${x.sev === "error" ? "bad" : "warn"}">${x.sev}</span></td><td class="mono small">${x.kind}</td><td class="mono small">${esc(x.key)}</td><td class="small">${esc(x.detail)}</td></tr>`).join("") || '<tr><td colspan="4"><span class="pill good">no drift</span></td></tr>'}</table></div>
      <pre>${esc(log)}</pre>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const tabs = $("el-steps");
    const drawTabs = () => { tabs.innerHTML = MIGRATIONS.map((m, i) => `<button class="${i === step ? "on" : ""}" data-i="${i}">${i ? "after " : ""}${m.id} · ${esc(m.title)}</button>`).join(""); tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { step = +b.dataset.i; drawTabs(); fill(); runCheck(); })); };
    $("el-dialect").onchange = () => { fill(); runCheck(); };
    $("el-strict").onchange = runCheck; $("el-run").onclick = runCheck;
    drawTabs(); fill(); runCheck();
  });
})();
