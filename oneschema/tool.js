/* CRM migration test set (demo). Two sample CSV exports (accounts and opportunities) with duplicate accounts, broken
   and ambiguous lookups, mixed date formats and picklist values outside the target list. A reference fixer computes
   the correct target value or "REVIEW" for every cell from written rules, and a scorer grades any release on wrong
   fixes, missed failures and needless flags. Companies, IDs and dates are invented; IDs start with 9 and domains use
   .example. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ACCOUNTS = [
    ["LA-9001", "Acme Tooling Ltd", "acmetooling.example"],
    ["LA-9002", "ACME Tooling Limited", "acmetooling.example"],
    ["LA-9003", "Harbor Supply Co (Pune)", "harborsupply-pune.example"],
    ["LA-9004", "Harbor Supply Co (Chennai)", "harborsupply-chn.example"],
    ["LA-9005", "Nimbus Clinics Pvt Ltd", "nimbusclinics.example"],
    ["LA-9006", "Nimbus Clinics", "nimbusclinics.example"],
    ["LA-9007", "Quarry Lane Foods Inc", "quarrylane.example"],
    ["LA-9008", "Quarry Lane Foods (Canada) Inc", "quarrylane.example"],
    ["LA-9009", "Orbit Dental", "orbitdental.example"],
    ["LA-9010", "Sable & Finch LLP", "sablefinch.example"],
  ].map(([id, name, domain]) => ({ id, name, domain }));
  // [row, opportunity, Account column (legacy id or name), Close Date as exported, Stage as exported, export the row came from]
  const OPPS = [
    ["O1", "Line 3 retrofit", "LA-9001", "2026-03-04", "Closed Won", "us"],
    ["O2", "Spare parts 2026", "LA-9002", "03/04/2026", "closed-won", "us"],
    ["O3", "Warehouse racks", "Harbor Supply Co", "2026-05-20", "Proposal", "us"],
    ["O4", "Clinic chairs", "Nimbus Clinics", "2026-04-11", "Qualification", "uk"],
    ["O5", "Annual supply", "Quarry Lane Foods", "2026-06-30", "Prospecting", "us"],
    ["O6", "Orbit Dental expansion", "LA-9011", "2026-07-15", "Proposal", "us"],
    ["O7", "Cold room refit", "LA-9007", "04/03/2026", "Closed Lost", "uk"],
    ["O8", "Service contract", "LA-9003", "05/06/2026", "Qualification", "unknown"],
    ["O9", "Tooling upgrade", "LA-9001", "Mar 7 2026", "Proposal/Price Quote", "us"],
    ["O10", "Imaging suite", "LA-9009", "2026-08-01", "Negotiation", "us"],
    ["O11", "Audit retainer", "LA-9010", "2026-02-12", "Won ", "us"],
    ["O12", "Advisory hours", "Sable and Finch", "2026-09-09", "Prospecting", "uk"],
    ["O13", "Q1 restock", "LA-9004", "2026-02-30", "Closed Won", "us"],
    ["O14", "Dock doors", "LA-9008", "2026-10-01", "Qualification", "us"],
    ["O15", "Chairs phase 2", "orbit dental", "13/06/2026", "Prospecting", "unknown"],
    ["O16", "Year-end order", "LA-9005", "31/12/2026", "Lost", "us"],
  ].map(([row, opp, account, close, stage, src]) => ({ row, opp, raw: { account, close_date: close, stage }, src }));
  const STAGE_MAP = { "prospecting": "Prospecting", "qualification": "Qualification", "proposal": "Proposal", "proposal/price quote": "Proposal", "closed won": "Closed Won", "closed-won": "Closed Won", "won": "Closed Won", "closed lost": "Closed Lost", "closed-lost": "Closed Lost", "lost": "Closed Lost" };

  // ---- reference fixer: every rule written out, every REVIEW carries its reason ----
  const LEGAL = new Set(["ltd", "limited", "inc", "llc", "llp", "pvt", "private", "co"]);
  const normName = (s, base) => String(s).toLowerCase().replace(/&/g, " and ").replace(base ? /\([^)]*\)/g : /$^/, " ").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !LEGAL.has(w)).join(" ");
  function survivors() { // same full normalised name AND same domain = one account; lowest id survives
    const S = {}; ACCOUNTS.forEach((a) => { const twin = ACCOUNTS.find((b) => b.domain === a.domain && normName(b.name) === normName(a.name)); S[a.id] = { v: twin.id, why: twin.id === a.id ? "" : `duplicate of ${twin.id}: same domain and same name after dropping case, punctuation and legal suffixes` }; });
    return S;
  }
  const SURV = survivors();
  function resolveAccount(v) {
    if (/^LA-\d+$/.test(v.trim())) return SURV[v.trim()] ? { v: SURV[v.trim()].v, why: SURV[v.trim()].v !== v.trim() ? `${v} was merged into ${SURV[v.trim()].v}` : "" } : { v: "REVIEW", why: `${v} does not exist in the accounts export` };
    for (const base of [false, true]) {
      const hit = [...new Set(ACCOUNTS.filter((a) => normName(a.name, base) === normName(v, base)).map((a) => SURV[a.id].v))];
      if (hit.length === 1) return { v: hit[0], why: `name matches ${hit[0]}${base ? " (ignoring the bracketed part)" : ""}` };
      if (hit.length > 1) return { v: "REVIEW", why: `name matches ${hit.length} different accounts: ${hit.join(", ")}` };
    }
    return { v: "REVIEW", why: "no account has this name" };
  }
  const DIM = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const valid = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= (m === 2 && y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : DIM[m - 1]);
  const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function fixDate(v, src) {
    let x = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (x) return valid(+x[1], +x[2], +x[3]) ? { v, why: "" } : { v: "REVIEW", why: `${v} is not a real date` };
    x = v.match(/^([A-Za-z]{3})[a-z]* (\d{1,2}),? (\d{4})$/);
    if (x && MON[x[1].toLowerCase()]) return { v: iso(+x[3], MON[x[1].toLowerCase()], +x[2]), why: "month name written out" };
    x = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!x) return { v: "REVIEW", why: "unknown date format" };
    const a = +x[1], b = +x[2], y = +x[3];
    if (src === "uk") return valid(y, b, a) ? { v: iso(y, b, a), why: "UK export, day first" } : { v: "REVIEW", why: "not a valid day-first date" };
    if (src === "us") return valid(y, a, b) ? { v: iso(y, a, b), why: "US export, month first" } : { v: "REVIEW", why: `${v} cannot be month-first, but the export says US: the row may be from the wrong file` };
    const mf = valid(y, a, b), df = valid(y, b, a);
    if (mf && df && a !== b) return { v: "REVIEW", why: `${v} is valid both ways and the export is unknown` };
    if (mf || df) return { v: df ? iso(y, b, a) : iso(y, a, b), why: "only one reading is a real date" };
    return { v: "REVIEW", why: "not a real date either way" };
  }
  function fixStage(v) { const k = v.trim().toLowerCase(); return STAGE_MAP[k] ? { v: STAGE_MAP[k], why: STAGE_MAP[k] === v ? "" : `"${v}" maps to ${STAGE_MAP[k]}` } : { v: "REVIEW", why: `"${v.trim()}" is not in the target picklist or the mapping table` }; }
  const CELLS = ["account", "close_date", "stage"];
  const GOLD = { accounts: Object.fromEntries(ACCOUNTS.map((a) => [a.id, SURV[a.id]])), opps: Object.fromEntries(OPPS.map((o) => [o.row, { account: resolveAccount(o.raw.account), close_date: fixDate(o.raw.close_date, o.src), stage: fixStage(o.raw.stage) }])) };
  const goldOut = () => ({ accounts: Object.fromEntries(ACCOUNTS.map((a) => [a.id, GOLD.accounts[a.id].v])), opps: Object.fromEntries(OPPS.map((o) => [o.row, Object.fromEntries(CELLS.map((c) => [c, GOLD.opps[o.row][c].v]))])) });

  // ---- two synthetic releases: the correct output with realistic mistakes planted ----
  function release(acc, opp) { const r = goldOut(); Object.assign(r.accounts, acc); for (const k in opp) Object.assign(r.opps[k], opp[k]); return r; }
  const RELEASES = {
    "Mapper v1 (synthetic)": release({ "LA-9006": "LA-9006" }, {
      O3: { account: "LA-9003" }, O4: { account: "LA-9005" }, O6: { account: "LA-9011" }, O7: { close_date: "2026-04-03" }, O8: { close_date: "2026-05-06" },
      O10: { stage: "Negotiation" }, O12: { account: "REVIEW" }, O13: { close_date: "2026-02-30" }, O16: { close_date: "2026-12-31" } }),
    "Mapper v2 (synthetic)": release({ "LA-9008": "LA-9007" }, {
      O6: { account: "LA-9009" }, O10: { stage: "Proposal" }, O14: { account: "LA-9007" }, O16: { close_date: "2026-12-31" } }),
  };

  // ---- scorer ----
  const norm = (v) => String(v == null ? "" : v).trim();
  function judge(gold, got, raw) {
    const g = norm(gold), r = norm(got);
    if (r === g) return "right";
    if (r === "") return "missing";
    if (r.toUpperCase() === "REVIEW") return "overflag";
    if (r === norm(raw) && g !== norm(raw)) return "missed";
    return g === "REVIEW" ? "guessed" : "wrong";
  }
  const KIND = { right: ["good", "right"], wrong: ["bad", "wrong fix"], guessed: ["bad", "wrote a guess"], missed: ["bad", "missed failure"], overflag: ["warn", "needless review"], missing: ["bad", "no value"] };
  function score(out) {
    const cells = []; const A = (out && out.accounts) || {}, O = (out && out.opps) || {};
    ACCOUNTS.forEach((a) => cells.push({ where: a.id, col: "survivor", raw: a.id, gold: GOLD.accounts[a.id], got: A[a.id], k: judge(GOLD.accounts[a.id].v, A[a.id], a.id), customer: true }));
    OPPS.forEach((o) => CELLS.forEach((c) => cells.push({ where: o.row, col: c, raw: o.raw[c], gold: GOLD.opps[o.row][c], got: (O[o.row] || {})[c], k: judge(GOLD.opps[o.row][c].v, (O[o.row] || {})[c], o.raw[c]), customer: c === "account" })));
    const cnt = (f) => cells.filter(f).length;
    const bad = (x) => ["wrong", "guessed", "missed", "missing"].includes(x.k);
    return { cells, right: cnt((x) => x.k === "right"), wrongFix: cnt((x) => x.k === "wrong" || x.k === "guessed"), missed: cnt((x) => x.k === "missed" || x.k === "missing"), over: cnt((x) => x.k === "overflag"), wrongCustomer: cnt((x) => x.customer && (x.k === "wrong" || x.k === "guessed")), badRows: new Set(cells.filter(bad).map((x) => x.where)).size };
  }
  const goldStats = () => { const all = [...ACCOUNTS.map((a) => ({ g: GOLD.accounts[a.id], raw: a.id })), ...OPPS.flatMap((o) => CELLS.map((c) => ({ g: GOLD.opps[o.row][c], raw: o.raw[c] })))]; return { n: all.length, review: all.filter((x) => x.g.v === "REVIEW").length, fixed: all.filter((x) => x.g.v !== "REVIEW" && x.g.v !== x.raw).length }; };

  function cell(x) {
    const [cls, label] = KIND[x.k]; const changed = x.gold.v !== x.raw;
    return `<td class="small" style="background:${x.k === "right" ? (changed ? "var(--good-soft)" : "") : x.k === "overflag" ? "var(--warn-soft)" : "var(--bad-soft)"}"><span class="mono">${esc(x.raw)}</span>${changed || x.k !== "right" ? `<br>→ <b class="mono">${esc(x.got == null ? "(none)" : x.got)}</b>` : ""}${x.k !== "right" ? ` <span class="pill ${cls}">${label}</span><div class="note">expected ${esc(x.gold.v)}${x.gold.why ? ": " + esc(x.gold.why) : ""}</div>` : x.gold.why ? `<div class="note">${esc(x.gold.why)}</div>` : ""}</td>`;
  }
  function render(out, base) {
    const s = score(out), b = base ? score(base) : null, gs = goldStats();
    const by = (w, c) => s.cells.find((x) => x.where === w && x.col === c);
    document.getElementById("os-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Cells right</div><div class="stat">${s.right}/${s.cells.length}</div><div class="note">The test set: ${gs.n} cells, ${gs.fixed} need a fix, ${gs.review} must go to review.</div></div>
      <div class="card"><div class="label">Wrong fixes written</div><div class="stat" style="color:${s.wrongFix ? "var(--bad)" : "var(--good)"}">${s.wrongFix}</div><div class="note">${s.wrongCustomer} of them attach records to the wrong customer${b ? ` · first release: ${b.wrongFix} (${b.wrongCustomer})` : ""}</div></div>
      <div class="card"><div class="label">Missed failures · needless reviews</div><div class="stat">${s.missed} <small>missed</small> · ${s.over} <small>needless</small></div><div class="note">Missed = the bad source value went through unchanged.${b ? ` First release: ${b.missed} · ${b.over}.` : ""}</div></div></div>`;
    document.getElementById("os-acc").innerHTML = `<div class="tablewrap"><table><tr><th>Account id</th><th>Name</th><th>Domain</th><th>Survives as</th></tr>${ACCOUNTS.map((a) => `<tr><td class="mono">${a.id}</td><td>${esc(a.name)}</td><td class="small mono">${esc(a.domain)}</td>${cell(by(a.id, "survivor"))}</tr>`).join("")}</table></div>`;
    document.getElementById("os-opp").innerHTML = `<div class="tablewrap"><table><tr><th>Row</th><th>Opportunity</th><th>Export</th><th>Account</th><th>Close date</th><th>Stage</th></tr>${OPPS.map((o) => `<tr><td class="mono">${o.row}</td><td>${esc(o.opp)}</td><td class="small">${o.src}</td>${CELLS.map((c) => cell(by(o.row, c))).join("")}</tr>`).join("")}</table></div>`;
    const errs = s.cells.filter((x) => x.k !== "right");
    document.getElementById("os-list").innerHTML = errs.length ? errs.map((x) => { const i = s.cells.indexOf(x); const nb = b && b.cells[i].k === "right"; return `<div class="small" style="margin:4px 0"><span class="pill ${KIND[x.k][0]}">${KIND[x.k][1]}</span> ${nb ? '<span class="pill bad">newly broken</span> ' : ""}<b>${x.where}</b> ${x.col}: wrote <span class="diff-del">${esc(x.got == null ? "(none)" : x.got)}</span>, expected <span class="diff-add">${esc(x.gold.v)}</span>${x.customer && (x.k === "wrong" || x.k === "guessed") ? ' <span class="pill bad">wrong customer</span>' : ""}</div>`; }).join("") : '<span class="pill good">every cell matches the reference fixer</span>';
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("os-rules").innerHTML = `<div class="small"><b>Duplicates:</b> same domain and same name after dropping case, punctuation, “&amp;”→and and legal suffixes (Ltd, Limited, Inc, LLC, LLP, Pvt, Co); the lowest id survives. <b>Lookups:</b> a legacy id must exist (then follows merges); a name must match exactly one surviving account, first on the full name, then ignoring the bracketed part. <b>Dates:</b> UK export is day first, US is month first, an unknown export is only fixed when one reading is impossible. <b>Stages:</b> mapping table ${Object.entries(STAGE_MAP).map(([k, v]) => `<span class="mono">${esc(k)}→${esc(v)}</span>`).join(", ")}. Anything else becomes REVIEW.</div>`;
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const tabs = document.getElementById("os-tabs"), ta = document.getElementById("os-json"), msg = document.getElementById("os-msg");
    const drawTabs = () => { tabs.innerHTML = names.concat(["Reference fixer", "__own"]).map((n) => `<button data-n="${esc(n)}" class="${n === cur ? "on" : ""}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join(""); };
    const run = () => { let out; try { out = JSON.parse(ta.value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; } render(out, cur === names[0] ? null : RELEASES[names[0]]); };
    const fill = () => { ta.value = JSON.stringify(cur === "__own" ? { accounts: Object.fromEntries(ACCOUNTS.map((a) => [a.id, a.id])), opps: Object.fromEntries(OPPS.map((o) => [o.row, { ...o.raw }])) } : cur === "Reference fixer" ? goldOut() : RELEASES[cur], null, 1); };
    tabs.onclick = (e) => { const t = e.target.closest("button"); if (!t) return; cur = t.dataset.n; fill(); drawTabs(); run(); };
    document.getElementById("os-go").onclick = run;
    fill(); drawTabs(); run();
  });
})();
