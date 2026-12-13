/* Fund reconciliation break test set (demo). A small synthetic fund: LP commitment records with a transfer and a
   later increase, capital call 7 allocations as booked, a management fee ledger, daily book and custodian positions,
   and bank lines for the call. A reference reconciler works out every break and why; any release's break list is
   scored for breaks caught, missed, wrongly flagged and wrong amounts. All LPs, holdings and amounts are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r = rng(907);
  const r2 = (v) => Math.round(v * 100) / 100;
  const fmt = (v) => (v < 0 ? "-" : "") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
  const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

  // ---- LP records: commitment history [effective date, USD] ----
  const BASE = [10, 15, 7.5, 20, 12.5, 10, 15, 5, 25, 7.5];
  const LPS = BASE.map((m, i) => ({ id: `LP-${901 + i}`, hist: [["2024-06-30", m * 1e6]] }));
  const lp = (id) => LPS.find((l) => l.id === id);
  lp("LP-904").hist.push(["2026-02-27", 15e6]);  // transfers $5m of commitment to LP-910
  lp("LP-910").hist.push(["2026-02-27", 12.5e6]);
  lp("LP-907").hist.push(["2026-03-20", 17.5e6]); // increase signed after the call date
  const commitAsOf = (id, date) => lp(id).hist.filter(([d]) => d <= date).pop()[1];
  const CALL = { no: 7, date: "2026-03-16", pct: 0.08 };
  const SNAPSHOT = "2026-01-31"; // the date the allocation sheet last pulled LP records
  const BOOKED = Object.fromEntries(LPS.map((l) => [l.id, r2(CALL.pct * commitAsOf(l.id, SNAPSHOT))]));

  // ---- management fee ledger: 2% a year on commitment, charged quarterly ----
  const PERIODS = [["2025Q4", "2025-10-01"], ["2026Q1", "2026-01-01"]];
  let je = 9100; const FEES = [];
  const post = (id, per, amt, date, note) => FEES.push({ je: `JE-${++je}`, lp: id, period: per, amount: amt, posted: date, note: note || "" });
  for (const [per, start] of PERIODS) for (const l of LPS) post(l.id, per, r2(0.005 * commitAsOf(l.id, start)), addDays(start, 4));
  post("LP-908", "2025Q4", r2(0.005 * commitAsOf("LP-908", "2025-10-01")), "2025-10-22", "re-run of fee batch");
  post("LP-902", "2026Q1", r2(0.005 * commitAsOf("LP-902", "2026-01-01")), "2026-01-19", "manual entry");
  const rev = FEES.find((f) => f.lp === "LP-906" && f.period === "2026Q1");
  post("LP-906", "2026Q1", -rev.amount, "2026-01-12", "reversal of " + rev.je);
  post("LP-906", "2026Q1", rev.amount, "2026-01-12", "re-post after reversal");

  // ---- holdings, corporate actions, trades ----
  const HOLD = Array.from({ length: 6 }, (_, i) => ({ id: `H-${901 + i}`, name: `Portfolio Co. ${901 + i}`, open: 10000 + Math.floor(r() * 90) * 1000 }));
  const hold = (id) => HOLD.find((h) => h.id === id);
  const CA = [
    { h: "H-902", what: "2-for-1 split", eff: "2026-03-31", booked: "2026-04-01", shares: hold("H-902").open },
    { h: "H-905", what: "1-for-10 bonus issue", eff: "2026-03-30", booked: "2026-03-31", shares: hold("H-905").open / 10 },
    { h: "H-903", what: "cash dividend, $0.40 a share", eff: "2026-03-27", booked: "2026-03-27", shares: 0 },
  ];
  const TRADES = [{ h: "H-906", what: "buy", trade: "2026-03-30", settle: "2026-04-01", shares: 2000 }];
  const DAYS = ["2026-03-27", "2026-03-30", "2026-03-31"];
  const bookPos = (h, d) => hold(h).open + CA.filter((c) => c.h === h && c.booked <= d).reduce((s, c) => s + c.shares, 0) + TRADES.filter((t) => t.h === h && t.trade <= d).reduce((s, t) => s + t.shares, 0);
  const custPos = (h, d) => hold(h).open + CA.filter((c) => c.h === h && c.eff <= d).reduce((s, c) => s + c.shares, 0) + TRADES.filter((t) => t.h === h && t.settle <= d).reduce((s, t) => s + t.shares, 0);

  // ---- capital call 7 cash: bank statement lines and book receipts ----
  const BANK = [], RECEIPTS = [];
  LPS.forEach((l) => {
    const due = r2(CALL.pct * commitAsOf(l.id, CALL.date)), d = addDays("2026-03-18", Math.floor(r() * 4));
    RECEIPTS.push({ lp: l.id, date: d, amount: due });
    if (l.id === "LP-906") return;                                                       // booked on notice, never paid
    BANK.push({ lp: l.id, date: l.id === "LP-909" ? addDays(d, 3) : d, amount: l.id === "LP-903" ? due - 25 : due });
  });

  // ---- reference reconciler: shares no data with the release outputs ----
  function reconcile() {
    const out = [];
    for (const l of LPS) {
      const exp = r2(CALL.pct * commitAsOf(l.id, CALL.date)), diff = r2(BOOKED[l.id] - exp);
      if (Math.abs(diff) > 1) out.push({ type: "stale_commitment", ref: l.id, amount: diff, detail: `Call ${CALL.no} booked ${fmt(BOOKED[l.id])}; commitment on ${CALL.date} is ${fmt(commitAsOf(l.id, CALL.date))}, so the share is ${fmt(exp)}.` });
    }
    const net = {};
    FEES.forEach((f) => { const k = f.lp + "/" + f.period; net[k] = r2((net[k] || 0) + f.amount); });
    for (const [k, v] of Object.entries(net)) {
      const [id, per] = k.split("/"), exp = r2(0.005 * commitAsOf(id, PERIODS.find((p) => p[0] === per)[1])), over = r2(v - exp);
      if (Math.abs(over) > 1) out.push({ type: Math.abs(v - 2 * exp) <= 1 ? "duplicate_fee" : "fee_mismatch", ref: k, amount: over, detail: `Net fee ${fmt(v)} against ${fmt(exp)} due (0.5% of ${fmt(commitAsOf(id, PERIODS.find((p) => p[0] === per)[1]))}).` });
    }
    for (const h of HOLD) for (const d of DAYS) {
      const settleBasis = bookPos(h.id, d) - TRADES.filter((t) => t.h === h.id && t.trade <= d && t.settle > d).reduce((s, t) => s + t.shares, 0);
      const diff = custPos(h.id, d) - settleBasis; if (!diff) continue;
      const c = CA.find((x) => x.h === h.id && x.eff <= d && x.booked > d);
      out.push({ type: c ? "late_corporate_action" : "position_break", ref: h.id, amount: diff, detail: c ? `${c.what} effective ${c.eff}, booked ${c.booked}: custodian holds ${fmt(custPos(h.id, d))} on ${d}, books ${fmt(settleBasis)}.` : `Unexplained difference on ${d}.` });
      break;
    }
    const used = new Set();
    for (const rc of RECEIPTS) {
      const i = BANK.findIndex((b, j) => !used.has(j) && b.lp === rc.lp && Math.abs(dayDiff(rc.date, b.date)) <= 3);
      if (i < 0) { out.push({ type: "unmatched_cash", ref: rc.lp, amount: rc.amount, detail: `Receipt of ${fmt(rc.amount)} booked ${rc.date}; no bank line within 3 days.` }); continue; }
      used.add(i); const diff = r2(rc.amount - BANK[i].amount);
      if (Math.abs(diff) > 0.005) out.push({ type: "unmatched_cash", ref: rc.lp, amount: diff, detail: `Books ${fmt(rc.amount)}, bank ${fmt(BANK[i].amount)} on ${BANK[i].date}.` });
    }
    BANK.forEach((b, j) => { if (!used.has(j)) out.push({ type: "unmatched_cash", ref: b.lp, amount: -b.amount, detail: `Bank line ${fmt(b.amount)} on ${b.date} with no book receipt.` }); });
    return out;
  }
  const GOLD = reconcile();
  const TYPES = ["stale_commitment", "duplicate_fee", "late_corporate_action", "unmatched_cash", "fee_mismatch", "position_break"];
  const DECOYS = {
    "stale_commitment|LP-907": "LP-907's increase takes effect on 2026-03-20, after the call date, so the booked share is right.",
    "duplicate_fee|LP-906/2026Q1": "LP-906 has three Q1 entries, but one reverses another: the net fee is charged once.",
    "duplicate_fee|LP-905/2026Q1": "Same amount as Q4 because the commitment did not change; it is a different quarter.",
    "position_break|H-906": "The buy trades on 2026-03-30 and settles 2026-04-01: books are on trade date, the custodian on settlement date.",
    "late_corporate_action|H-903": "A cash dividend changes no share count; books and custodian agree on every day.",
    "unmatched_cash|LP-909": "The bank line lands 3 days after the book date, inside the matching window.",
  };

  // ---- two synthetic releases ----
  const g = (type, ref) => { const x = GOLD.find((y) => y.type === type && y.ref === ref); return { type, ref, amount: x.amount }; };
  const R1 = [g("stale_commitment", "LP-904"), { type: "stale_commitment", ref: "LP-907", amount: -200000 }, g("duplicate_fee", "LP-902/2026Q1"),
    { type: "duplicate_fee", ref: "LP-906/2026Q1", amount: 2 * rev.amount }, g("late_corporate_action", "H-902"), { type: "position_break", ref: "H-906", amount: 2000 },
    g("unmatched_cash", "LP-906"), { type: "unmatched_cash", ref: "LP-909", amount: BANK.find((b) => b.lp === "LP-909").amount }];
  const R2 = GOLD.filter((x) => !(x.type === "unmatched_cash" && x.ref === "LP-906")).map((x) => ({ type: x.type, ref: x.ref, amount: x.ref === "LP-903" ? 2500 : x.amount }))
    .concat([{ type: "late_corporate_action", ref: "H-903", amount: 0 }]);
  const RELEASES = { "Agent release v1 (synthetic)": R1, "Agent release v2 (synthetic)": R2 };

  function score(list) {
    const key = (x) => x.type + "|" + x.ref, got = new Map(list.map((x) => [key(x), x]));
    const rows = GOLD.map((gd) => { const f = got.get(key(gd)); const amtOk = f && Math.abs(+f.amount - gd.amount) <= Math.max(1, 0.005 * Math.abs(gd.amount)); return { gd, f, amtOk }; });
    const goldKeys = new Set(GOLD.map(key)), fps = list.filter((x) => !goldKeys.has(key(x)));
    const per = {}; TYPES.forEach((t) => (per[t] = { n: 0, caught: 0, fp: 0 }));
    rows.forEach((x) => { per[x.gd.type].n++; if (x.f) per[x.gd.type].caught++; });
    fps.forEach((x) => { (per[x.type] = per[x.type] || { n: 0, caught: 0, fp: 0 }).fp++; });
    return { rows, fps, per, caught: rows.filter((x) => x.f).length, wrongAmt: rows.filter((x) => x.f && !x.amtOk).length };
  }

  const tbl = (head, rows) => `<div class="tablewrap" style="margin:8px 0"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((rw) => `<tr>${rw.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
  function renderData() {
    document.getElementById("va-data").innerHTML =
      `<div class="label">LP records (commitment history) and call ${CALL.no} as booked, ${CALL.pct * 100}% of commitments on ${CALL.date}</div>` +
      tbl(["LP", "Commitment history", "Booked allocation"], LPS.map((l) => [l.id, l.hist.map(([d, v]) => `${d}: ${fmt(v)}`).join("<br>"), fmt(BOOKED[l.id])])) +
      `<div class="label">Management fee ledger (2% a year, quarterly)</div>` + tbl(["Journal", "LP", "Period", "Amount", "Posted", "Note"], FEES.map((f) => [f.je, f.lp, f.period, fmt(f.amount), f.posted, esc(f.note)])) +
      `<div class="label">Positions: books (trade date) vs custodian (settlement date)</div>` + tbl(["Holding", ...DAYS.map((d) => d + " books / custodian")], HOLD.map((h) => [`${h.id} <span class="note">${h.name}</span>`, ...DAYS.map((d) => `${fmt(bookPos(h.id, d))} / ${fmt(custPos(h.id, d))}`)])) +
      `<div class="note small">Events: ${CA.map((c) => `${c.h} ${c.what}, effective ${c.eff}, booked ${c.booked}`).concat(TRADES.map((t) => `${t.h} ${t.what} ${fmt(t.shares)}, trade ${t.trade}, settles ${t.settle}`)).join(" · ")}</div>` +
      `<div class="label" style="margin-top:10px">Call ${CALL.no} cash: book receipts vs bank lines</div>` + tbl(["LP", "Book receipt", "Bank line"], RECEIPTS.map((rc) => { const b = BANK.find((x) => x.lp === rc.lp); return [rc.lp, `${fmt(rc.amount)} on ${rc.date}`, b ? `${fmt(b.amount)} on ${b.date}` : '<span class="note">none</span>']; }));
    document.getElementById("va-gold").innerHTML = tbl(["Break type", "Item", "Amount", "Why it is a break"], GOLD.map((x) => [`<span class="pill bad">${x.type}</span>`, x.ref, `<span class="mono">${fmt(x.amount)}</span>`, `<span class="small">${esc(x.detail)}</span>`]));
  }
  function run() {
    let list; const msg = document.getElementById("va-msg");
    try { list = JSON.parse(document.getElementById("va-ta").value); if (!Array.isArray(list)) throw new Error("expected a JSON array of {type, ref, amount}"); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
    const s = score(list), n = GOLD.length, base = score(R1), cur = JSON.stringify(list) === JSON.stringify(R1);
    const wasCaught = (gd) => !cur && base.rows.some((x) => x.gd === gd && x.f);
    const typeRows = TYPES.filter((t) => s.per[t].n || s.per[t].fp).map((t) => { const p = s.per[t]; return `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${t}</span><span class="mono">${p.caught}/${p.n} caught${p.fp ? ` · ${p.fp} false` : ""}</span></div><div class="bar"><span style="width:${p.n ? Math.round(100 * p.caught / p.n) : 0}%;background:${p.caught === p.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`; }).join("");
    document.getElementById("va-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Breaks caught</div><div class="stat">${s.caught}/${n}</div><div class="note">${s.wrongAmt} caught with the wrong amount</div></div>
      <div class="card"><div class="label">Breaks missed</div><div class="stat" style="color:${n - s.caught ? "var(--bad)" : "var(--good)"}">${n - s.caught}</div><div class="note">What an LP or auditor would find first.</div></div>
      <div class="card"><div class="label">Wrongly flagged</div><div class="stat" style="color:${s.fps.length ? "var(--warn)" : "var(--good)"}">${s.fps.length}</div><div class="note">Analyst time spent clearing non-breaks.</div></div></div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">By break type</div>${typeRows}</div>
      <div class="card"><div class="label">What went wrong</div>${s.rows.filter((x) => !x.f || !x.amtOk).map((x) => `<div class="small" style="margin:6px 0"><span class="pill ${x.f ? "warn" : "bad"}">${x.f ? "amount wrong" : "missed"}</span>${!x.f && wasCaught(x.gd) ? ' <span class="pill bad">v1 caught it</span>' : ""} ${x.gd.type} ${esc(x.gd.ref)}: ${x.f ? `reported ${fmt(+x.f.amount)}, expected ${fmt(x.gd.amount)}` : esc(x.gd.detail)}</div>`).join("")}
      ${s.fps.map((x) => `<div class="small" style="margin:6px 0"><span class="pill warn">not a break</span> ${esc(x.type)} ${esc(x.ref)}: ${esc(DECOYS[x.type + "|" + x.ref] || "The reference reconciler finds no break of this type on this item.")}</div>`).join("") || (s.caught === n && !s.wrongAmt ? '<span class="pill good">clean run</span>' : "")}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    renderData();
    const sel = document.getElementById("va-rel"), names = Object.keys(RELEASES);
    sel.innerHTML = names.map((nm, i) => `<option value="${i}">${esc(nm)}</option>`).join("") + `<option value="own">Paste my own</option>`;
    const load = () => { const v = sel.value || "0"; document.getElementById("va-ta").value = JSON.stringify(v === "own" ? [{ type: "stale_commitment", ref: "LP-901", amount: 0 }] : RELEASES[names[+v]], null, 1); run(); };
    sel.onchange = load; document.getElementById("va-score").onclick = run;
    document.getElementById("va-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ lps: LPS, call: CALL, booked: BOOKED, fees: FEES, holdings: HOLD, corporate_actions: CA, trades: TRADES, bank: BANK, receipts: RECEIPTS, expected_breaks: GOLD }, null, 2)], { type: "application/json" })); a.download = "vantedgeai-break-test-set.json"; a.click(); };
    load();
  });
})();
