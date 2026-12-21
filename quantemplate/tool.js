/* Partner-file mapping and validation test set (demo). Six synthetic bordereau files from invented coverholders, each
   with one hard case planted on purpose and marked by hand (the right column mapping and the rows that should fail).
   Two invented mapping + validation workflow versions really run on the files; the page scores wrong mappings, bad
   rows let through and good rows rejected, and shows how much premium each version pushes into a report.
   All partners, policies, columns, currencies, rates and rules are made up. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // ---------- target schema, invented currencies and rules (simplified placeholders, not any market standard) ----------
  const TARGETS = ["policy_ref", "insured", "transaction", "inception", "expiry", "gross_premium", "commission", "commission_pct", "currency", "postcode", "sum_insured"];
  const FX = { TVR: 1, OBL: 0.62, MLK: 1.85 }; // invented currencies; units of TVR (reporting currency) per unit
  const PERIOD = { y: 2026, m: 3 };            // bordereau reporting month: March 2026 (new business incepts in it)
  const MAX_COMM = 0.4, MAX_TERM = 400;
  const PC_RE = /^[A-Z]{2}\d{3}$/;              // invented postcode format: two letters, three digits
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const p2 = (n) => String(n).padStart(2, "0");

  // ---------- dates ----------
  const mk = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
  const addDays = (dt, n) => new Date(dt.getTime() + n * 864e5);
  const parts = (dt) => ({ y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() });
  function writeDate(dt, f) {
    const { y, m, d } = parts(dt);
    if (f === "DD/MM/YYYY") return `${p2(d)}/${p2(m)}/${y}`;
    if (f === "MM/DD/YYYY") return `${p2(m)}/${p2(d)}/${y}`;
    if (f === "YYYY-MM-DD") return `${y}-${p2(m)}-${p2(d)}`;
    return `${p2(d)}-${MON[m - 1]}-${y}`; // DD-Mon-YYYY
  }
  function parseStrict(s, f) { // returns Date or null; the file's agreed format only
    s = String(s || "").trim(); let y, m, d, r;
    if (f === "DD/MM/YYYY" && (r = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) [d, m, y] = [+r[1], +r[2], +r[3]];
    else if (f === "YYYY-MM-DD" && (r = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) [y, m, d] = [+r[1], +r[2], +r[3]];
    else if (f === "DD-Mon-YYYY" && (r = s.match(/^(\d{2})-([A-Za-z]{3})-(\d{4})$/))) [d, m, y] = [+r[1], MON.indexOf(r[2][0].toUpperCase() + r[2].slice(1).toLowerCase()) + 1, +r[3]];
    else return null;
    if (m < 1 || m > 12 || d < 1) return null;
    const dt = mk(y, m, d); const q = parts(dt);
    return q.y === y && q.m === m && q.d === d ? dt : null;
  }
  const num = (v) => { const s = String(v == null ? "" : v).trim().replace(/,/g, ""); return s === "" || isNaN(+s) ? NaN : +s; };

  // ---------- synthetic partner files ----------
  const NAMES = ["Quorlan", "Vessick", "Tamberly", "Ondrel", "Prask", "Wenmoor", "Ilverton", "Gostley", "Hathermere", "Corvane", "Dunnick", "Yarrowby", "Brellan", "Saffick", "Tessaly", "Keswold"];
  const KINDS = ["Joinery", "Bakery", "Cold Store", "Print Works", "Garage", "Textiles", "Dairy", "Timber Yard", "Glassworks", "Tannery"];
  const STREETS = ["Gullet Row", "Marrow Yard", "Pendle Walk", "Ashkettle Lane", "Quarry Mews", "Tolley Court"];
  const TOWNS = ["Henwick", "Oddsby", "Fallowmere"];
  function records(seed, n, prefix, ccys) {
    const r = rng(seed); const out = [];
    for (let i = 0; i < n; i++) {
      const si = Math.round((200000 + r() * 4800000) / 1000) * 1000;
      const prem = Math.round(si * (0.0015 + r() * 0.0045) * 100) / 100;
      const pct = Math.round((10 + r() * 20) * 2) / 2;
      const inc = mk(PERIOD.y, PERIOD.m, 1 + Math.floor(r() * 28));
      const pc = String.fromCharCode(65 + Math.floor(r() * 26)) + String.fromCharCode(65 + Math.floor(r() * 26)) + (100 + Math.floor(r() * 900));
      out.push({
        ref: `${prefix}-26-${String(9001 + i)}`, insured: `${NAMES[Math.floor(r() * NAMES.length)]} ${KINDS[Math.floor(r() * KINDS.length)]}`, txn: "New",
        inc, exp: addDays(inc, 365), prem, pct, comm: Math.round(prem * pct) / 100, ccy: ccys[Math.floor(r() * ccys.length)], pc,
        addr: `${1 + Math.floor(r() * 90)} ${STREETS[Math.floor(r() * STREETS.length)]}, ${TOWNS[Math.floor(r() * TOWNS.length)]}`, si,
      });
    }
    return out;
  }
  const money = (v, thousands) => thousands ? fmt(v) : v.toFixed(2);

  function buildFiles() {
    const files = [];
    const add = (f) => {
      f.headers = f.cols.map((c) => c[0]);
      f.rows = f.recs.map((rec, i) => f.cols.map((c) => c[1](rec, i + 1)));
      f.control = {}; // partner's own control totals by currency (from their system: true values, no duplicate lines)
      f.recs.forEach((rec) => { if (!rec.dupOf) f.control[rec.ccy] = Math.round(((f.control[rec.ccy] || 0) + rec.prem) * 100) / 100; });
      delete f.cols; files.push(f);
    };

    // A: clean file, should map straight through. Row 9 is a genuine endorsement on row 4's policy (not a duplicate).
    let R = records(11, 12, "9BRC", ["TVR"]);
    R[8] = { ...R[3], txn: "Endorsement", prem: 214.5, comm: Math.round(214.5 * R[3].pct) / 100 };
    add({ id: "A", partner: "Brindlecove Underwriting", plant: "Clean file: should map straight through", dateFmt: "DD/MM/YYYY", recs: R,
      cols: [["Policy No", (x) => x.ref], ["Insured Name", (x) => x.insured], ["Transaction Type", (x) => x.txn], ["Inception Date", (x) => writeDate(x.inc, "DD/MM/YYYY")], ["Expiry Date", (x) => writeDate(x.exp, "DD/MM/YYYY")],
        ["Gross Premium", (x) => money(x.prem)], ["Commission %", (x) => x.pct.toFixed(1)], ["Currency", (x) => x.ccy], ["Postcode", (x) => x.pc], ["Sum Insured", (x) => money(x.si)]],
      gold: { mapping: { "Policy No": "policy_ref", "Insured Name": "insured", "Transaction Type": "transaction", "Inception Date": "inception", "Expiry Date": "expiry", "Gross Premium": "gross_premium", "Commission %": "commission_pct", "Currency": "currency", "Postcode": "postcode", "Sum Insured": "sum_insured" }, fail: {} } });

    // B: premium and commission columns swap places from row 8 onward.
    R = records(23, 12, "9QMG", ["TVR"]);
    add({ id: "B", partner: "Quellmoor MGA", plant: "Premium and commission swap places from row 8", dateFmt: "YYYY-MM-DD", recs: R,
      cols: [["Policy Ref", (x) => x.ref], ["Insured Name", (x) => x.insured], ["Start Date", (x) => writeDate(x.inc, "YYYY-MM-DD")], ["End Date", (x) => writeDate(x.exp, "YYYY-MM-DD")],
        ["Gross Premium", (x, i) => money(i >= 8 ? x.comm : x.prem, true)], ["Commission", (x, i) => money(i >= 8 ? x.prem : x.comm, true)], ["Ccy", (x) => x.ccy], ["Post Code", (x) => x.pc], ["Sum Insured", (x) => money(x.si, true)]],
      gold: { mapping: { "Policy Ref": "policy_ref", "Insured Name": "insured", "Start Date": "inception", "End Date": "expiry", "Gross Premium": "gross_premium", "Commission": "commission", "Ccy": "currency", "Post Code": "postcode", "Sum Insured": "sum_insured" },
        fail: { 8: "premium and commission swapped", 9: "premium and commission swapped", 10: "premium and commission swapped", 11: "premium and commission swapped", 12: "premium and commission swapped" } } });

    // C: date column switches between day-first and month-first on four rows.
    R = records(37, 12, "9TWC", ["MLK"]);
    const MF = { 3: 14, 6: 21, 9: 9, 11: 27 }; // row -> inception day; written month-first
    Object.keys(MF).forEach((k) => { const x = R[k - 1]; x.inc = mk(PERIOD.y, PERIOD.m, MF[k]); x.exp = addDays(x.inc, 365); });
    const dC = (dt, i) => writeDate(dt, MF[i] ? "MM/DD/YYYY" : "DD/MM/YYYY");
    add({ id: "C", partner: "Tarnwick Coverholders", plant: "Dates switch between day-first and month-first", dateFmt: "DD/MM/YYYY", recs: R,
      cols: [["Row No", (x, i) => String(i)], ["Policy No", (x) => x.ref], ["Insured", (x) => x.insured], ["Effective Date", (x, i) => dC(x.inc, i)], ["Expiry Date", (x, i) => dC(x.exp, i)],
        ["Premium", (x) => money(x.prem)], ["Commission Amount", (x) => money(x.comm)], ["Currency", (x) => x.ccy], ["Postcode", (x) => x.pc], ["Sum Insured", (x) => money(x.si)]],
      gold: { mapping: { "Row No": "ignore", "Policy No": "policy_ref", "Insured": "insured", "Effective Date": "inception", "Expiry Date": "expiry", "Premium": "gross_premium", "Commission Amount": "commission", "Currency": "currency", "Postcode": "postcode", "Sum Insured": "sum_insured" },
        fail: { 3: "date written month-first", 6: "date written month-first", 9: "date written month-first", 11: "date written month-first" } } });

    // D: multi-currency file; currency code missing on three rows and mistyped on one.
    R = records(41, 12, "9OSR", ["OBL", "MLK"]);
    const ccyD = { 2: "", 5: "", 10: "", 7: "OBM" }; R[6].ccy = "OBL";
    add({ id: "D", partner: "Ostrabel Risk Partners", plant: "Currency code missing on some rows", dateFmt: "DD-Mon-YYYY", recs: R,
      cols: [["Policy Number", (x) => x.ref], ["Insured", (x) => x.insured], ["Inception", (x) => writeDate(x.inc, "DD-Mon-YYYY")], ["Expiry", (x) => writeDate(x.exp, "DD-Mon-YYYY")],
        ["Premium", (x) => money(x.prem)], ["Commission", (x) => money(x.comm)], ["Currency", (x, i) => (i in ccyD ? ccyD[i] : x.ccy)], ["Postcode", (x) => x.pc], ["Sum Insured", (x) => money(x.si)], ["Broker Notes", (x, i) => (i % 4 === 0 ? "renewal of expiring cover" : "")]],
      gold: { mapping: { "Policy Number": "policy_ref", "Insured": "insured", "Inception": "inception", "Expiry": "expiry", "Premium": "gross_premium", "Commission": "commission", "Currency": "currency", "Postcode": "postcode", "Sum Insured": "sum_insured", "Broker Notes": "ignore" },
        fail: { 2: "currency missing", 5: "currency missing", 10: "currency missing", 7: "unknown currency code" } } });

    // E: the postcode arrives inside a full risk address; one address has no postcode at all.
    R = records(53, 10, "9VLA", ["TVR"]);
    add({ id: "E", partner: "Velloran Agency", plant: "Postcode field holds a full address", dateFmt: "DD/MM/YYYY", recs: R,
      cols: [["Policy No", (x) => x.ref], ["Insured Name", (x) => x.insured], ["Inception Date", (x) => writeDate(x.inc, "DD/MM/YYYY")], ["Expiry Date", (x) => writeDate(x.exp, "DD/MM/YYYY")],
        ["Gross Premium", (x) => money(x.prem)], ["Commission", (x) => money(x.comm)], ["Currency", (x) => x.ccy], ["Risk Address", (x, i) => (i === 6 ? x.addr : `${x.addr} ${x.pc}`)], ["Sum Insured", (x) => money(x.si)]],
      gold: { mapping: { "Policy No": "policy_ref", "Insured Name": "insured", "Inception Date": "inception", "Expiry Date": "expiry", "Gross Premium": "gross_premium", "Commission": "commission", "Currency": "currency", "Risk Address": "postcode", "Sum Insured": "sum_insured" },
        fail: { 6: "no postcode in address" } } });

    // F: unfamiliar column names; row 12 repeats row 5 under a new line reference.
    R = records(67, 11, "9PLP", ["OBL"]); R.push({ ...R[4], dupOf: 5 });
    add({ id: "F", partner: "Pellandry Programmes", plant: "Unfamiliar column names", dateFmt: "YYYY-MM-DD", recs: R,
      cols: [["Bdx Ref", (x, i) => `9L${String(70 + i).padStart(4, "0")}`], ["Unit Ref", (x) => x.ref], ["Assured", (x) => x.insured], ["Txn", (x) => x.txn], ["Attach Date", (x) => writeDate(x.inc, "YYYY-MM-DD")], ["Detach Date", (x) => writeDate(x.exp, "YYYY-MM-DD")],
        ["GWP", (x) => money(x.prem)], ["Brokerage %", (x) => x.pct.toFixed(1)], ["Ccy", (x) => x.ccy], ["Location Code", (x) => x.pc], ["TIV", (x) => money(x.si)]],
      gold: { mapping: { "Bdx Ref": "ignore", "Unit Ref": "policy_ref", "Assured": "insured", "Txn": "transaction", "Attach Date": "inception", "Detach Date": "expiry", "GWP": "gross_premium", "Brokerage %": "commission_pct", "Ccy": "currency", "Location Code": "postcode", "TIV": "sum_insured" },
        fail: { 12: "duplicate of row 5" } } });
    return files;
  }

  // ---------- header normalisation and the two mappers ----------
  const toks = (h) => String(h).toLowerCase().replace(/%/g, " pct ").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  const matchSyn = (h, syn) => { const a = toks(h), b = toks(syn); if (a.join(" ") === b.join(" ")) return 1; return b.every((t) => a.includes(t)) ? 0.7 : 0; };

  // v1: header names only, first matching target in priority order, left to right.
  const SYN1 = { policy_ref: ["policy no", "policy number", "policy ref"], insured: ["insured"], transaction: ["transaction type"], inception: ["inception", "start date", "effective date"], expiry: ["expiry", "end date"],
    gross_premium: ["premium"], commission_pct: ["commission pct", "commission rate"], commission: ["commission", "brokerage"], currency: ["currency", "ccy"], postcode: ["postcode", "post code"], sum_insured: ["sum insured"] };
  const ORDER1 = ["policy_ref", "insured", "transaction", "inception", "expiry", "gross_premium", "commission_pct", "commission", "currency", "postcode", "sum_insured"];
  function mapV1(file) {
    const used = new Set(), m = {};
    file.headers.forEach((h) => { const t = ORDER1.find((t) => !used.has(t) && SYN1[t].some((s) => matchSyn(h, s) > 0)); m[h] = t || "ignore"; if (t) used.add(t); });
    return m;
  }

  // v2: wider synonym list plus a value profile that vetoes impossible pairs; best score first, ties by column order.
  const SYN2 = { policy_ref: ["policy no", "policy number", "policy ref", "ref"], insured: ["insured", "insured name", "assured"], transaction: ["transaction type", "txn"], inception: ["inception", "inception date", "start date", "effective date", "attach date"],
    expiry: ["expiry", "expiry date", "end date", "detach date"], gross_premium: ["premium", "gross premium", "gwp", "gross written premium"], commission: ["commission", "commission amount"], commission_pct: ["commission pct", "commission rate", "brokerage pct"],
    currency: ["currency", "ccy"], postcode: ["postcode", "post code", "location code", "address"], sum_insured: ["sum insured", "tiv", "total insured value"] };
  const DATE_LIKE = /^(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}-[A-Za-z]{3}-\d{4})$/;
  const findPc = (v) => { const s = String(v || "").trim(); if (PC_RE.test(s)) return s; const t = s.split(/[\s,]+/).pop(); return PC_RE.test(t) ? t : null; };
  function profileOk(target, vals) {
    const nb = vals.filter((v) => String(v).trim() !== ""), share = (f, arr) => (arr.length ? arr.filter(f).length / arr.length : 0);
    const isNum = (v) => !isNaN(num(v));
    switch (target) {
      case "policy_ref": return nb.length / vals.length >= 0.9 && new Set(nb).size / nb.length >= 0.9;
      case "insured": return share((v) => !isNum(v), nb) >= 0.8;
      case "transaction": return share((v) => /^(new|endorsement|renewal|cancellation)$/i.test(v), nb) >= 0.8;
      case "inception": case "expiry": return share((v) => DATE_LIKE.test(String(v).trim()), nb) >= 0.8;
      case "gross_premium": case "commission": case "sum_insured": return share(isNum, nb) >= 0.8;
      case "commission_pct": return share(isNum, nb) >= 0.8 && nb.every((v) => !isNum(v) || num(v) <= 100);
      case "currency": return nb.length / vals.length >= 0.5 && share((v) => /^[A-Z]{3}$/.test(v), nb) >= 0.9;
      case "postcode": return share((v) => !!findPc(v), vals) >= 0.6;
    }
    return false;
  }
  function mapV2(file) {
    const cand = [];
    file.headers.forEach((h, ci) => {
      const vals = file.rows.map((r) => r[ci]);
      TARGETS.forEach((t, ti) => { const sc = Math.max(...SYN2[t].map((s) => matchSyn(h, s))); if (sc > 0 && profileOk(t, vals)) cand.push({ h, t, sc, ci, ti }); });
    });
    cand.sort((a, b) => b.sc - a.sc || a.ci - b.ci || a.ti - b.ti);
    const m = {}, used = new Set(); file.headers.forEach((h) => (m[h] = "ignore"));
    cand.forEach((c) => { if (m[c.h] === "ignore" && !used.has(c.t)) { m[c.h] = c.t; used.add(c.t); } });
    return m;
  }

  // ---------- reading rows through a mapping ----------
  function readRows(file, mapping) {
    const col = {}; file.headers.forEach((h, i) => { const t = mapping[h]; if (t && t !== "ignore" && !(t in col)) col[t] = i; });
    return file.rows.map((r) => {
      const g = (t) => (t in col ? String(r[col[t]]).trim() : undefined);
      const prem = num(g("gross_premium"));
      const comm = g("commission") !== undefined ? num(g("commission")) : g("commission_pct") !== undefined ? Math.round(prem * num(g("commission_pct"))) / 100 : undefined;
      return { ref: g("policy_ref"), insured: g("insured"), txn: g("transaction") === undefined ? "New" : g("transaction"), inc: g("inception"), exp: g("expiry"), prem, comm, ccy: g("currency"), pc: g("postcode"), si: num(g("sum_insured")), has: (t) => t in col };
    });
  }

  // ---------- validators ----------
  // v1: required policy_ref, inception, premium; premium must be a number. Nothing else.
  function validateV1(file, mapping) {
    const rej = {};
    readRows(file, mapping).forEach((x, i) => {
      const why = [];
      ["policy_ref", "inception", "gross_premium"].forEach((t) => { if (!x.has(t)) why.push(`${t} not mapped`); });
      if (x.has("policy_ref") && !x.ref) why.push("policy_ref blank");
      if (x.has("gross_premium") && isNaN(x.prem)) why.push("premium not a number");
      if (why.length) rej[i + 1] = why;
    });
    return rej;
  }
  // Full rule set (simplified placeholders). dupKey "full": policy + transaction + inception + premium; "ref": policy only (v2's bug).
  function validateFull(file, mapping, dupKey) {
    const rej = {}, seen = {};
    readRows(file, mapping).forEach((x, i) => {
      const why = [], need = { policy_ref: x.ref, insured: x.insured, inception: x.inc, expiry: x.exp, gross_premium: x.prem, currency: x.ccy, postcode: x.pc, sum_insured: x.si };
      Object.keys(need).forEach((t) => { if (!x.has(t)) why.push(`${t} not mapped`); });
      if (!x.has("commission") && !x.has("commission_pct")) why.push("commission not mapped");
      if (x.has("currency") && !x.ccy) why.push("currency missing");
      else if (x.ccy && !(x.ccy in FX)) why.push(`unknown currency code ${x.ccy}`);
      const inc = x.inc !== undefined ? parseStrict(x.inc, file.dateFmt) : null, exp = x.exp !== undefined ? parseStrict(x.exp, file.dateFmt) : null;
      if (x.inc !== undefined && !inc) why.push(`inception not a valid ${file.dateFmt} date`);
      if (x.exp !== undefined && !exp) why.push(`expiry not a valid ${file.dateFmt} date`);
      if (inc) { const q = parts(inc); if (q.y !== PERIOD.y || q.m !== PERIOD.m) why.push("inception outside the reporting month"); }
      if (inc && exp) { const term = Math.round((exp - inc) / 864e5); if (term < 1 || term > MAX_TERM) why.push(`term ${term} days`); }
      if (x.has("gross_premium") && !(x.prem > 0)) why.push("premium not positive");
      if (x.prem > 0 && x.comm !== undefined) { const c = x.comm / x.prem; if (isNaN(c) || c < 0 || c > MAX_COMM) why.push(`commission ${isNaN(c) ? "?" : (c * 100).toFixed(0)}% of premium`); }
      if (x.has("postcode") && !findPc(x.pc)) why.push("no valid postcode");
      if (x.prem > 0 && x.si > 0 && x.si <= x.prem) why.push("sum insured not above premium");
      if (x.ref) {
        const k = dupKey === "ref" ? x.ref : [x.ref, x.txn, x.inc, x.prem].join("|");
        if (k in seen) why.push(`duplicate of row ${seen[k]}`); else seen[k] = i + 1;
      }
      if (why.length) rej[i + 1] = why;
    });
    return rej;
  }
  // File-level check: premium summed by currency through the mapping vs the partner's control totals.
  function controlCheck(file, mapping) {
    const got = {}; readRows(file, mapping).forEach((x) => { const k = x.ccy || "(blank)"; got[k] = Math.round(((got[k] || 0) + (isNaN(x.prem) ? 0 : x.prem)) * 100) / 100; });
    const keys = new Set([...Object.keys(got), ...Object.keys(file.control)]);
    const diffs = [...keys].filter((k) => Math.abs((got[k] || 0) - (file.control[k] || 0)) > 0.005).map((k) => `${k} ${fmt(got[k] || 0)} vs control ${fmt(file.control[k] || 0)}`);
    return { ok: !diffs.length, diffs };
  }
  // Enrichment: accepted rows converted to the reporting currency. Blank or unknown codes fall back to TVR, as a naive workflow would.
  function reportTotals(file, mapping, rejected) {
    let gross = 0, net = 0, fallback = 0;
    readRows(file, mapping).forEach((x, i) => {
      if (rejected.has(i + 1) || isNaN(x.prem)) return;
      const rate = x.ccy in FX ? FX[x.ccy] : ((fallback += 1), 1);
      gross += x.prem * rate; net += (x.prem - (isNaN(x.comm) || x.comm === undefined ? 0 : x.comm)) * rate;
    });
    return { gross: Math.round(gross * 100) / 100, net: Math.round(net * 100) / 100, fallback };
  }

  // ---------- running versions and scoring ----------
  const VERSIONS = {
    "v1 · header match": { note: "Maps by header name only, first match wins. Checks only that policy, inception and premium are present.", run: (f) => { const m = mapV1(f); return { mapping: m, rejected: validateV1(f, m) }; } },
    "v2 · header + value profile": { note: "Wider synonyms plus a value profile that vetoes impossible pairs. Full rule set, but the duplicate check keys on policy reference alone.", run: (f) => { const m = mapV2(f); return { mapping: m, rejected: validateFull(f, m, "ref") }; } },
  };
  function score(files, out) { // out: {fileId: {mapping, rejected: {row: reasons} | [rows]}}
    const per = files.map((f) => {
      const o = out[f.id] || { mapping: {}, rejected: [] };
      const map = {}; f.headers.forEach((h) => (map[h] = (o.mapping && o.mapping[h]) || "ignore"));
      const rejRows = new Set((Array.isArray(o.rejected) ? o.rejected : Object.keys(o.rejected || {})).map(Number));
      const wrongMap = f.headers.filter((h) => map[h] !== f.gold.mapping[h]);
      const bad = Object.keys(f.gold.fail).map(Number);
      const letThrough = bad.filter((r) => !rejRows.has(r));
      const wrongRej = [...rejRows].filter((r) => r >= 1 && r <= f.rows.length && !(r in f.gold.fail)).sort((a, b) => a - b);
      const rep = reportTotals(f, map, rejRows), gold = reportTotals(f, f.gold.mapping, new Set(bad));
      return { f, map, rejRows, reasons: Array.isArray(o.rejected) ? {} : o.rejected || {}, wrongMap, bad, letThrough, wrongRej, rep, gold, control: controlCheck(f, map) };
    });
    const sum = (k) => per.reduce((a, p) => a + p[k].length, 0);
    const T = { cols: per.reduce((a, p) => a + p.f.headers.length, 0), wrongMap: sum("wrongMap"), bad: sum("bad"), letThrough: sum("letThrough"), wrongRej: sum("wrongRej"),
      good: per.reduce((a, p) => a + p.f.rows.length - p.bad.length, 0), gross: per.reduce((a, p) => a + p.rep.gross, 0), goldGross: per.reduce((a, p) => a + p.gold.gross, 0) };
    return { per, T };
  }

  // ---------- rendering ----------
  let FILES, RUNS, current = Object.keys(VERSIONS)[0], fileSel = "A", pasted = null;
  const PASTE = "Paste my own";
  function outputFor(name) { return name === PASTE ? pasted : RUNS[name]; }
  function chart(per) {
    const W = 560, H = 190, padL = 70, padB = 30, bw = 26, gap = (W - padL - 10) / per.length;
    const max = Math.max(...per.map((p) => Math.max(p.rep.gross, p.gold.gross))) * 1.1 || 1;
    const y = (v) => H - padB - (v / max) * (H - padB - 12);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Gross premium reaching the report, per file">`;
    [0, 0.5, 1].forEach((k) => { const v = max * k; s += `<line x1="${padL}" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}" stroke="#e5e5e5"/><text x="${padL - 6}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#777">${Math.round(v / 1000)}k</text>`; });
    per.forEach((p, i) => {
      const x = padL + i * gap + gap / 2 - bw;
      s += `<rect x="${x}" y="${y(p.gold.gross)}" width="${bw - 2}" height="${H - padB - y(p.gold.gross)}" fill="#9db7d8"><title>Correct: TVR ${fmt(p.gold.gross)}</title></rect>`;
      const off = Math.abs(p.rep.gross - p.gold.gross) > 0.005;
      s += `<rect x="${x + bw}" y="${y(p.rep.gross)}" width="${bw - 2}" height="${H - padB - y(p.rep.gross)}" fill="${off ? "#d9776b" : "#6fb38a"}"><title>This version: TVR ${fmt(p.rep.gross)}</title></rect>`;
      s += `<text x="${x + bw}" y="${H - 12}" font-size="11" text-anchor="middle" fill="#444">File ${p.f.id}</text>`;
    });
    return s + `</svg><div class="small note"><span class="pill info">blue</span> correct gross premium (TVR) from the hand-marked mapping and rows · <span class="pill good">green</span>/<span class="pill bad">red</span> what this version sends to the report</div>`;
  }
  function render() {
    $("qmt-tabs").innerHTML = [...Object.keys(VERSIONS), PASTE].map((n) => `<button class="${n === current ? "on" : ""}" data-v="${esc(n)}">${esc(n)}</button>`).join("");
    $("qmt-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.v; render(); }));
    $("qmt-paste").style.display = current === PASTE ? "" : "none";
    const out = outputFor(current);
    $("qmt-vnote").textContent = current === PASTE ? (pasted ? "Scoring the JSON you pasted." : "Paste a version's output below (it starts as a copy of v2's) and press Score.") : VERSIONS[current].note;
    if (!out) { $("qmt-stats").innerHTML = ""; $("qmt-files").innerHTML = ""; $("qmt-chart").innerHTML = ""; $("qmt-view").innerHTML = ""; $("qmt-diff").innerHTML = ""; return; }
    const S = score(FILES, out), T = S.T, dGross = T.gross - T.goldGross;
    $("qmt-stats").innerHTML = [
      ["Wrong mappings", `${T.wrongMap}<small> / ${T.cols} columns</small>`, "source columns sent to the wrong field or left unmapped"],
      ["Bad rows let through", `${T.letThrough}<small> / ${T.bad}</small>`, "hand-marked failures this version accepted"],
      ["Good rows rejected", `${T.wrongRej}<small> / ${T.good}</small>`, "clean rows this version blocked"],
      ["Report gross premium", `${dGross >= 0 ? "+" : ""}${fmt(dGross)}<small> TVR</small>`, `vs correct TVR ${fmt(T.goldGross)} after conversion`],
    ].map(([l, v, n]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="small note">${n}</div></div>`).join("");
    $("qmt-files").innerHTML = `<table><thead><tr><th>File</th><th>Partner (invented)</th><th>Planted case</th><th>Wrong mappings</th><th>Bad rows let through</th><th>Good rows rejected</th><th>Control totals</th><th>Gross to report (TVR)</th></tr></thead><tbody>${S.per.map((p) => `<tr data-f="${p.f.id}" style="cursor:pointer${p.f.id === fileSel ? ";background:#f4f7fb" : ""}">
      <td><b>${p.f.id}</b></td><td>${esc(p.f.partner)}</td><td class="small">${esc(p.f.plant)}</td>
      <td>${p.wrongMap.length ? `<span class="pill bad">${p.wrongMap.length}</span> <span class="small">${esc(p.wrongMap.join(", "))}</span>` : '<span class="pill good">0</span>'}</td>
      <td>${p.letThrough.length ? `<span class="pill bad">${p.letThrough.length}/${p.bad.length}</span> <span class="small">rows ${p.letThrough.join(", ")}</span>` : `<span class="pill good">0/${p.bad.length}</span>`}</td>
      <td>${p.wrongRej.length ? `<span class="pill bad">${p.wrongRej.length}</span> <span class="small">rows ${p.wrongRej.length > 6 ? p.wrongRej.slice(0, 6).join(", ") + "…" : p.wrongRej.join(", ")}</span>` : '<span class="pill good">0</span>'}</td>
      <td>${p.control.ok ? '<span class="pill good">match</span>' : `<span class="pill warn" title="${esc(p.control.diffs.join("; "))}">mismatch</span>`}</td>
      <td class="mono small">${fmt(p.rep.gross)}${Math.abs(p.rep.gross - p.gold.gross) > 0.005 ? ` <span class="pill bad">${p.rep.gross > p.gold.gross ? "+" : ""}${fmt(p.rep.gross - p.gold.gross)}</span>` : ""}${p.rep.fallback ? ` <span class="small note">(${p.rep.fallback} row${p.rep.fallback > 1 ? "s" : ""} defaulted to TVR)</span>` : ""}</td></tr>`).join("")}</tbody></table>`;
    $("qmt-files").querySelectorAll("tr[data-f]").forEach((tr) => (tr.onclick = () => { fileSel = tr.dataset.f; render(); }));
    $("qmt-chart").innerHTML = chart(S.per);
    const p = S.per.find((q) => q.f.id === fileSel), f = p.f;
    const mapCell = (h) => { const g = f.gold.mapping[h], v = p.map[h]; return `<td class="small">${v === g ? `<span class="pill good">${esc(v)}</span>` : `<span class="pill bad">${esc(v)}</span><div class="note">should be ${esc(g)}</div>`}</td>`; };
    const rowsHtml = f.rows.map((r, i) => {
      const n = i + 1, isBad = n in f.gold.fail, rej = p.rejRows.has(n), ok = isBad === rej;
      const why = Array.isArray(p.reasons[n]) ? p.reasons[n].join("; ") : "";
      return `<tr${ok ? "" : ' style="background:#fff4f2"'}><td class="mono small">${n}</td>${r.map((c) => `<td class="mono small">${esc(c) || '<span class="note">(blank)</span>'}</td>`).join("")}
        <td class="small">${isBad ? `<span class="pill warn">fail</span> ${esc(f.gold.fail[n])}` : '<span class="pill good">pass</span>'}</td>
        <td class="small">${rej ? `<span class="pill ${ok ? "good" : "bad"}">rejected</span> ${esc(why)}` : `<span class="pill ${ok ? "good" : "bad"}">accepted</span>`}</td></tr>`;
    }).join("");
    $("qmt-view").innerHTML = `<div class="row" style="justify-content:space-between;margin:4px 0 8px"><div class="label" style="margin:0">File ${f.id} · ${esc(f.partner)} · agreed date format ${f.dateFmt} · control totals ${Object.keys(f.control).map((k) => `${k} ${fmt(f.control[k])}`).join(", ")}</div>
      <label class="small">File <select id="qmt-fsel">${FILES.map((q) => `<option value="${q.id}"${q.id === fileSel ? " selected" : ""}>${q.id} · ${esc(q.partner)}</option>`).join("")}</select></label></div>
      <div class="tablewrap"><table><thead><tr><th>#</th>${f.headers.map((h) => `<th>${esc(h)}</th>`).join("")}<th>Hand mark</th><th>This version</th></tr>
      <tr><td class="small note">maps to</td>${f.headers.map(mapCell).join("")}<td></td><td></td></tr></thead><tbody>${rowsHtml}</tbody></table></div>
      ${p.control.ok ? "" : `<p class="small note">Control total check through this mapping: ${esc(p.control.diffs.join("; "))}.</p>`}`;
    $("qmt-fsel").onchange = (e) => { fileSel = e.target.value; render(); };
    // changes against v1
    const base = Object.keys(VERSIONS)[0];
    if (current === base) { $("qmt-diff").innerHTML = ""; return; }
    const B = score(FILES, RUNS[base]), fixed = [], broke = [];
    S.per.forEach((q, i) => {
      const b = B.per[i];
      q.f.headers.forEach((h) => { const g = q.f.gold.mapping[h], was = b.map[h] === g, now = q.map[h] === g; if (!was && now) fixed.push(`${q.f.id}: ${h} → ${g}`); if (was && !now) broke.push(`${q.f.id}: ${h} now → ${q.map[h]} (should be ${g})`); });
      q.f.rows.forEach((_, j) => { const n = j + 1, want = n in q.f.gold.fail, was = b.rejRows.has(n) === want, now = q.rejRows.has(n) === want; if (!was && now) fixed.push(`${q.f.id} row ${n}: ${want ? "now rejected" : "now accepted"}`); if (was && !now) broke.push(`${q.f.id} row ${n}: ${want ? "now let through" : "now wrongly rejected"}`); });
    });
    const list = (a) => (a.length > 10 ? a.slice(0, 10).map(esc).join("<br>") + `<br>…and ${a.length - 10} more` : a.map(esc).join("<br>") || "none");
    $("qmt-diff").innerHTML = `<div class="grid2"><div class="card"><div class="label">Fixed since v1 (${fixed.length})</div><div class="small">${list(fixed)}</div></div><div class="card"><div class="label">Broken since v1 (${broke.length})</div><div class="small">${list(broke)}</div></div></div>`;
  }
  function onPaste() {
    try {
      const j = JSON.parse($("qmt-json").value);
      if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error("expected an object keyed by file id (A to F)");
      Object.keys(j).forEach((k) => { if (!FILES.some((f) => f.id === k)) throw new Error(`unknown file id ${k}`); const o = j[k]; if (!o || typeof o.mapping !== "object" || !(Array.isArray(o.rejected) || typeof o.rejected === "object")) throw new Error(`file ${k} needs "mapping" and "rejected"`); });
      pasted = j; $("qmt-err").textContent = ""; render();
    } catch (e) { $("qmt-err").textContent = "Could not score: " + e.message; }
  }
  window.addEventListener("DOMContentLoaded", () => {
    FILES = buildFiles();
    RUNS = {}; Object.keys(VERSIONS).forEach((n) => { RUNS[n] = {}; FILES.forEach((f) => (RUNS[n][f.id] = VERSIONS[n].run(f))); });
    const v2 = RUNS[Object.keys(VERSIONS)[1]], seed = {};
    FILES.forEach((f) => (seed[f.id] = { mapping: v2[f.id].mapping, rejected: Object.keys(v2[f.id].rejected).map(Number) }));
    $("qmt-json").value = JSON.stringify(seed, null, 1);
    $("qmt-score").onclick = onPaste;
    // Check that the reference rules, run with the hand-marked mapping, reproduce the hand-marked failing rows.
    const agree = FILES.every((f) => { const r = Object.keys(validateFull(f, f.gold.mapping, "full")).map(Number).sort((a, b) => a - b); return r.join() === Object.keys(f.gold.fail).map(Number).sort((a, b) => a - b).join(); });
    $("qmt-check").innerHTML = agree ? '<span class="pill good">checked</span> The reference rules, run with the hand-marked mappings, reject exactly the hand-marked rows in all six files.' : '<span class="pill bad">mismatch</span> The reference rules and the hand marks disagree on at least one row.';
    render();
  });
})();
