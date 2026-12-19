/* Bike benefit payroll reconciliation (demo). Four invented employers, six months of bike contracts with swaps,
   returns, redemptions and leavers, the fee schedule those contracts imply, the employer invoices and the payroll
   deduction exports (two export formats, one employer switches payroll system mid-period). A matcher lines up every
   employee month across the three sources, names the likely cause of each mismatch and lists what needs a person.
   All data is synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r2 = (x) => Math.round(x * 100 + 1e-7) / 100;
  const eur = (x) => (x < 0 ? "−" : "") + "€" + Math.abs(x).toFixed(2);
  const MONTHS = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
  const MNAME = { "2026-06": "Jun", "2026-07": "Jul", "2026-08": "Aug", "2026-09": "Sep", "2026-10": "Oct", "2026-11": "Nov" };
  const dim = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
  const BIKES = ["e-bike", "city bike", "family cargo bike", "gravel bike", "hybrid commuter", "folding e-bike"];

  // Days of month m covered by a contract running from start to end (inclusive, end may be null).
  function daysIn(c, m) {
    const D = dim(m), first = m + "-01", last = m + "-" + String(D).padStart(2, "0");
    if (c.start > last || (c.end && c.end < first)) return 0;
    const a = c.start > first ? +c.start.slice(8) : 1, b = c.end && c.end < last ? +c.end.slice(8) : D;
    return b - a + 1;
  }
  const schedFee = (c, m) => { const d = daysIn(c, m); return d === 0 ? 0 : d === dim(m) ? c.fee : r2(c.fee * d / dim(m)); };
  const dailyFirst = (c, m) => { const d = daysIn(c, m); return d === 0 ? 0 : d === dim(m) ? c.fee : r2(r2(c.fee / dim(m)) * d); };

  // ---------- synthetic data ----------
  const CAUSE = {
    SWAP_FULL: ["Swap month: both bikes deducted in full", true],
    END_FULL: ["Return month deducted in full, not pro-rated", true],
    BILLED_AFTER_END: ["Billed after the contract ended (redemption not applied to billing)", true],
    LEAVER_MISSING: ["Leaver: last deduction missing from the final pay run", true],
    DUPLICATE: ["Duplicate deduction rows", true],
    MISSING: ["Deduction missing, not caught up", true],
    NO_CONTRACT: ["Deduction for an employee ID with no contract", true],
    INVOICE_DIFF: ["Invoice differs from the fee schedule", true],
    PAY_DIFF: ["Deduction differs from the fee schedule", true],
    CATCHUP: ["Missed one month, caught up the next (nets to zero)", false],
    ROUNDING: ["Rounding difference within tolerance", false],
    MISMATCH: ["Mismatch (exact join, no cause given)", true],
  };
  function build() {
    const r = rng(20261204);
    const E = [
      { name: "Norvalo Systems", n: 12, id: (i) => "N-0" + (410 + i * 3), fmt: "A" },
      { name: "Saranta Foods", n: 10, id: (i) => "SF" + (2200 + i * 11), fmt: "A" },
      { name: "Vexholm Freight", n: 11, id: (i) => "VX-" + String(31 + i * 2).padStart(3, "0"), fmt: "A", switchAt: "2026-09" },
      { name: "Lumora Design", n: 8, id: (i) => "LD-" + (70 + i * 4), fmt: "A" },
    ];
    const contracts = [], gold = {}, goldX = {}; let cid = 91000;
    const G = (e, key, m, cause) => { gold[e + "|" + key + "|" + m] = cause; };
    const newIds = {}; const usedNew = new Set();
    const newId = () => { let v; do { v = "73" + (1000 + Math.floor(r() * 9000)); } while (usedNew.has(v)); usedNew.add(v); return v; };
    E.forEach((emp, e) => {
      const fees = new Set();
      for (let i = 0; i < emp.n; i++) {
        let fee; do { fee = 31 + Math.floor(r() * 60) + [0, 0.15, 0.35, 0.5, 0.65, 0.9][Math.floor(r() * 6)]; } while (fees.has(fee)); fees.add(fee);
        const y = 2024 + Math.floor(r() * 2), mo = 1 + Math.floor(r() * 12), dd = 1 + Math.floor(r() * 28);
        contracts.push({ cid: String(cid += 7 + Math.floor(r() * 40)), e, eid: emp.id(i), i, bike: BIKES[Math.floor(r() * BIKES.length)], fee, start: `${y}-${String(mo).padStart(2, "0")}-${String(dd).padStart(2, "0")}`, end: null, endType: null });
      }
    });
    const C = (e, i) => contracts.find((c) => c.e === e && c.i === i);
    // Planted events.
    C(0, 11).start = "2026-07-15";                                   // joiner, pro-rated first month (clean)
    C(2, 2).start = "2026-07-15";                                    // joiner before the payroll switch (clean)
    C(3, 6).start = "2026-09-03";                                    // joiner (clean)
    { const o = C(0, 3); o.end = "2026-08-12"; o.endType = "swap";   // swap: old bike to 12 Aug, new bike from 13 Aug
      contracts.push({ cid: String(cid += 23), e: 0, eid: o.eid, i: 3.5, bike: "e-bike", fee: 88.65, start: "2026-08-13", end: null, endType: null, swapOf: o.cid }); }
    Object.assign(C(0, 7), { end: "2026-09-20", endType: "return" });
    Object.assign(C(1, 2), { end: "2026-07-09", endType: "redemption" });
    Object.assign(C(1, 5), { end: "2026-10-15", endType: "leaver" });
    Object.assign(C(2, 4), { end: "2026-11-18", endType: "return" });
    { const j = C(2, 10); j.start = "2026-10-07"; j.eid = newId(); j.note = "joined after the payroll switch, so the contract carries the new-style ID"; }
    // Employer Vexholm changes payroll system in September: every existing employee gets a new ID there.
    contracts.filter((c) => c.e === 2 && c.i !== 10).forEach((c) => { newIds[c.eid] = newId(); goldX[newIds[c.eid]] = c.eid; });

    // Fee schedule (the truth) per contract month.
    const sched = [];
    for (const c of contracts) for (const m of MONTHS) { const f = schedFee(c, m); if (f > 0) sched.push({ c, m, fee: f, days: daysIn(c, m) }); }

    // Invoices: one line per contract month; the redemption is not applied to billing.
    const inv = sched.map((s) => ({ e: s.c.e, cid: s.c.cid, eid: s.c.eid, m: s.m, amt: s.fee }));
    { const c = C(1, 2); for (const m of ["2026-08", "2026-09", "2026-10", "2026-11"]) { inv.push({ e: 1, cid: c.cid, eid: c.eid, m, amt: c.fee }); G(1, c.eid, m, "BILLED_AFTER_END"); } }
    inv.sort((a, b) => a.e - b.e || a.m.localeCompare(b.m) || a.cid.localeCompare(b.cid));

    // Payroll exports: per employer and month, one row per employee with the sum of their contract fees.
    const pay = []; // {e, id, m, amt}
    E.forEach((emp, e) => {
      const ids = [...new Set(contracts.filter((c) => c.e === e).map((c) => c.eid))];
      for (const m of MONTHS) for (const id of ids) {
        const cs = contracts.filter((c) => c.e === e && c.eid === id);
        const newSys = emp.switchAt && m >= emp.switchAt;
        let amt = 0; for (const c of cs) amt = r2(amt + (newSys ? dailyFirst(c, m) : schedFee(c, m)));
        if (amt === 0) continue;
        const truth = cs.reduce((s, c) => r2(s + schedFee(c, m)), 0);
        if (newSys && amt !== truth) G(e, id, m, "ROUNDING");
        pay.push({ e, id: newSys && newIds[id] ? newIds[id] : id, m, amt });
      }
    });
    const P = (e, id, m) => pay.find((p) => p.e === e && p.id === id && p.m === m);
    { const o = C(0, 3), n = contracts.find((c) => c.swapOf === o.cid); P(0, o.eid, "2026-08").amt = r2(o.fee + n.fee); G(0, o.eid, "2026-08", "SWAP_FULL"); }
    { const c = C(0, 7); P(0, c.eid, "2026-09").amt = c.fee; G(0, c.eid, "2026-09", "END_FULL"); }
    { const c = C(1, 5); pay.splice(pay.indexOf(P(1, c.eid, "2026-10")), 1); G(1, c.eid, "2026-10", "LEAVER_MISSING"); }
    { const c = C(1, 8); pay.push({ e: 1, id: c.eid, m: "2026-09", amt: c.fee }); G(1, c.eid, "2026-09", "DUPLICATE"); }
    { const c = C(3, 1); pay.splice(pay.indexOf(P(3, c.eid, "2026-07")), 1); P(3, c.eid, "2026-08").amt = r2(2 * c.fee); G(3, c.eid, "2026-07", "CATCHUP"); G(3, c.eid, "2026-08", "CATCHUP"); }
    { const c = C(3, 4); pay.splice(pay.indexOf(P(3, c.eid, "2026-10")), 1); G(3, c.eid, "2026-10", "MISSING"); }
    for (const m of ["2026-10", "2026-11"]) { pay.push({ e: 0, id: "N-0399", m, amt: 52.4 }); G(0, "N-0399", m, "NO_CONTRACT"); }

    // Render payroll exports as the text files an employer would send (format A until the switch, format B after).
    const files = [];
    E.forEach((emp, e) => {
      const rowsA = pay.filter((p) => p.e === e && !(emp.switchAt && p.m >= emp.switchAt)).sort((a, b) => a.m.localeCompare(b.m) || a.id.localeCompare(b.id));
      files.push({ e, name: `${emp.name}: payroll export${emp.switchAt ? " (old system, Jun to Aug)" : ""}`, text: "employee_id;period;wage_type;amount\n" + rowsA.map((p) => `${p.id};${p.m};BIKE_FEE;${p.amt.toFixed(2).replace(".", ",")}`).join("\n") });
      if (emp.switchAt) {
        const rowsB = pay.filter((p) => p.e === e && p.m >= emp.switchAt).sort((a, b) => a.m.localeCompare(b.m) || a.id.localeCompare(b.id));
        files.push({ e, name: `${emp.name}: payroll export (new system, Sep to Nov)`, text: "EmpNo,PayMonth,Item,Amount\n" + rowsB.map((p) => `${p.id},${p.m.slice(5)}/${p.m.slice(0, 4)},Bike benefit,${p.amt.toFixed(2)}`).join("\n") });
      }
    });
    return { E, contracts, sched, inv, files, gold, goldX };
  }

  // ---------- payroll parser: both export formats ----------
  function parsePayroll(files) {
    const rows = [], errs = [];
    files.forEach((f, fi) => {
      const lines = f.text.split(/\r?\n/).filter((l) => l.trim());
      if (!lines.length) return;
      const delim = lines[0].includes(";") ? ";" : ",";
      const head = lines[0].split(delim).map((h) => h.trim().toLowerCase());
      const ci = (names) => head.findIndex((h) => names.includes(h));
      const iId = ci(["employee_id", "empno"]), iP = ci(["period", "paymonth"]), iA = ci(["amount"]);
      if (iId < 0 || iP < 0 || iA < 0) { errs.push(`${f.name}: header must name an employee ID, a period and an amount column`); return; }
      lines.slice(1).forEach((l, li) => {
        const c = l.split(delim).map((x) => x.trim());
        let m = c[iP]; const mm = /^(\d{1,2})\/(\d{4})$/.exec(m || ""); if (mm) m = `${mm[2]}-${mm[1].padStart(2, "0")}`;
        const amt = parseFloat(String(c[iA] || "").replace(/\s/g, "").replace(",", "."));
        if (!c[iId] || !/^\d{4}-\d{2}$/.test(m || "") || isNaN(amt)) { errs.push(`${f.name}, line ${li + 2}: can't read "${l}"`); return; }
        rows.push({ e: f.e, id: c[iId], m, amt, file: fi, line: li + 2 });
      });
    });
    return { rows, errs };
  }

  // ---------- matcher ----------
  // Infer old ID -> new ID pairs when an employer's payroll stops using known IDs and starts using unknown ones:
  // an unknown ID is paired with the silent contract employee whose scheduled fees it matches month after month.
  function crosswalk(e, D, pay, tol) {
    const known = new Set(D.contracts.filter((c) => c.e === e).map((c) => c.eid));
    const S = (id, m) => D.contracts.filter((c) => c.e === e && c.eid === id).reduce((s, c) => r2(s + schedFee(c, m)), 0);
    const P = (id, m) => pay.filter((p) => p.e === e && p.id === id && p.m === m).reduce((s, p) => r2(s + p.amt), 0);
    const has = (id, m) => pay.some((p) => p.e === e && p.id === id && p.m === m);
    const unknown = [...new Set(pay.filter((p) => p.e === e && !known.has(p.id)).map((p) => p.id))];
    const cand = [];
    for (const u of unknown) for (const k of known) {
      let hits = 0, clash = false;
      for (const m of MONTHS) { if (!has(u, m)) continue; if (has(k, m)) { clash = true; break; } if (S(k, m) > 0 && Math.abs(P(u, m) - S(k, m)) <= Math.max(tol, 0.005)) hits++; }
      if (!clash && hits >= 2) cand.push({ u, k, hits });
    }
    cand.sort((a, b) => b.hits - a.hits || a.u.localeCompare(b.u));
    const map = {}, taken = new Set();
    for (const x of cand) {
      if (map[x.u] || taken.has(x.k)) continue;
      const rivals = cand.filter((y) => y.u === x.u && y.hits === x.hits && !taken.has(y.k));
      if (rivals.length > 1) continue; // ambiguous: leave for a person
      map[x.u] = { k: x.k, hits: x.hits }; taken.add(x.k);
    }
    return map;
  }

  function analyse(D, pay, ver, tol) {
    const out = [], xw = {};
    D.E.forEach((emp, e) => {
      const cs = D.contracts.filter((c) => c.e === e);
      const map = ver === 2 ? crosswalk(e, D, pay, tol) : {};
      xw[e] = map;
      const key = (id) => (map[id] ? map[id].k : id);
      const keys = [...new Set(cs.map((c) => c.eid).concat(pay.filter((p) => p.e === e).map((p) => key(p.id))))];
      for (const k of keys) {
        const kc = cs.filter((c) => c.eid === k);
        const S = MONTHS.map((m) => kc.reduce((s, c) => r2(s + schedFee(c, m)), 0));
        const I = MONTHS.map((m) => D.inv.filter((x) => x.e === e && x.eid === k && x.m === m).reduce((s, x) => r2(s + x.amt), 0));
        const rows = MONTHS.map((m) => pay.filter((p) => p.e === e && key(p.id) === k && p.m === m));
        const Pm = rows.map((rs) => rs.reduce((s, p) => r2(s + p.amt), 0));
        MONTHS.forEach((m, i) => {
          const s = S[i], inv = I[i], p = Pm[i], rs = rows[i];
          if (!s && !inv && !p && !rs.length) return;
          const item = { e, k, m, s, inv, p, n: rs.length, ids: [...new Set(rs.map((x) => x.id))], cids: kc.filter((c) => daysIn(c, m) || D.inv.some((x) => x.cid === c.cid && x.m === m)).map((c) => c.cid), cause: null, note: "" };
          if (ver === 1) {
            if (inv.toFixed(2) !== s.toFixed(2) || p.toFixed(2) !== s.toFixed(2)) item.cause = "MISMATCH";
          } else if (!kc.length) {
            item.cause = "NO_CONTRACT"; item.note = `ID ${rs.map((x) => x.id)[0]} is not on any contract for this employer`;
          } else {
            const ended = kc.filter((c) => c.end && c.end < m + "-01");
            const endsNow = kc.filter((c) => c.end && c.end.slice(0, 7) === m);
            const startsNow = kc.filter((c) => c.start.slice(0, 7) === m);
            const full = (c) => c.fee;
            if (Math.abs(inv - s) > tol) {
              if (!s && ended.length) { const c = ended[0]; item.cause = "BILLED_AFTER_END"; item.note = `contract ${c.cid} ended ${c.end} (${c.endType}) but is still invoiced`; }
              else { item.cause = "INVOICE_DIFF"; item.note = `invoice ${eur(inv)} vs schedule ${eur(s)}`; }
            }
            const d = r2(p - s);
            if (!item.cause && Math.abs(d) >= 0.005) {
              if (Math.abs(d) <= tol) { item.cause = "ROUNDING"; const df = kc.reduce((a, c) => r2(a + dailyFirst(c, m)), 0); item.note = `off by ${eur(d)}` + (df.toFixed(2) === p.toFixed(2) ? "; matches rounding the daily rate to cents before multiplying by days" : ""); }
              else if (!rs.length) {
                const nextOk = i + 1 < MONTHS.length && s > 0 && Math.abs(Pm[i + 1] - S[i + 1] - s) <= Math.max(tol, 0.005) && Pm[i + 1] > S[i + 1];
                if (endsNow.some((c) => c.endType === "leaver")) { item.cause = "LEAVER_MISSING"; item.note = `employment ended ${endsNow[0].end}; ${eur(s)} billed, nothing deducted`; }
                else if (nextOk) { item.cause = "CATCHUP"; item.note = `${MNAME[MONTHS[i + 1]]} deduction carries this month too`; }
                else { item.cause = "MISSING"; item.note = `${eur(s)} billed, nothing deducted`; }
              } else if (i > 0 && !rows[i - 1].length && S[i - 1] > 0 && Math.abs(p - s - S[i - 1]) <= Math.max(tol, 0.005)) { item.cause = "CATCHUP"; item.note = `includes the ${MNAME[MONTHS[i - 1]]} deduction that was missed`; }
              else if (rs.length >= 2 && rs.every((x) => x.amt === rs[0].amt) && Math.abs(rs[0].amt - s) <= Math.max(tol, 0.005)) { item.cause = "DUPLICATE"; item.note = `${rs.length} identical rows of ${eur(rs[0].amt)}`; }
              else if (endsNow.some((c) => c.endType === "swap") && startsNow.length && Math.abs(p - kc.filter((c) => daysIn(c, m)).reduce((a, c) => a + full(c), 0)) <= Math.max(tol, 0.005)) { item.cause = "SWAP_FULL"; item.note = `old bike to ${endsNow[0].end}, new bike from ${startsNow[0].start}; deducted both full fees`; }
              else if (endsNow.length === 1 && Math.abs(p - full(endsNow[0])) <= Math.max(tol, 0.005)) { item.cause = "END_FULL"; item.note = `${endsNow[0].endType} on ${endsNow[0].end}: ${daysIn(endsNow[0], m)} of ${dim(m)} days due`; }
              else { item.cause = "PAY_DIFF"; item.note = `off by ${eur(d)}`; }
            }
          }
          if (ver === 2 && map[item.ids[0]]) item.renamed = item.ids[0];
          out.push(item);
        });
      }
    });
    return { items: out, xw };
  }
  const needsPerson = (c) => !!c && CAUSE[c][1];

  function score(D, res) {
    const by = {}; for (const it of res.items) if (it.cause) by[it.e + "|" + it.k + "|" + it.m] = it;
    const g = Object.entries(D.gold);
    const found = g.filter(([k]) => by[k]).length, causeOk = g.filter(([k, c]) => by[k] && by[k].cause === c).length;
    const goldPerson = new Set(g.filter(([, c]) => CAUSE[c][1]).map(([k]) => k));
    const sent = Object.entries(by).filter(([, it]) => needsPerson(it.cause));
    const truePos = sent.filter(([k]) => goldPerson.has(k)).length;
    const missed = [...goldPerson].filter((k) => !(by[k] && needsPerson(by[k].cause)));
    let xOk = 0; const xTot = Object.keys(D.goldX).length;
    Object.values(res.xw).forEach((map) => Object.entries(map).forEach(([u, v]) => { if (D.goldX[u] === v.k) xOk++; }));
    return { n: g.length, found, causeOk, sent: sent.length, truePos, falseAlarms: sent.length - truePos, missed, goldPerson: goldPerson.size, xOk, xTot };
  }

  // ---------- UI ----------
  let D, files, state = { ver: 2, tol: 0.2, emp: -1, cell: null, tab: 0, file: 0 };
  const $ = (id) => document.getElementById(id);
  function run() {
    const { rows, errs } = parsePayroll(files);
    $("vps-err").innerHTML = errs.map((e) => `<div>${esc(e)}</div>`).join("");
    const res = analyse(D, rows, state.ver, state.tol);
    const flagged = res.items.filter((it) => it.cause);
    const inScope = (it) => (state.emp < 0 || it.e === state.emp);
    const fl = flagged.filter(inScope), all = res.items.filter(inScope);
    const person = fl.filter((it) => needsPerson(it.cause));
    const billedNotDeducted = person.reduce((s, it) => s + Math.max(0, it.inv - it.p), 0), overDeducted = person.reduce((s, it) => s + Math.max(0, it.p - it.s), 0);
    $("vps-stats").innerHTML = [
      [all.length, "employee months checked", `${all.length - fl.length} match in all three sources`],
      [person.length, "need a person", `${fl.length - person.length} explained without one (rounding, catch-up)`],
      [eur(r2(billedNotDeducted)), "billed but not deducted", `and ${eur(r2(overDeducted))} deducted above the schedule`],
    ].map(([v, l, s]) => `<div class="card"><div class="stat">${v}</div><div class="label" style="margin:4px 0 0">${l}</div><div class="note">${s}</div></div>`).join("");
    // Heatmap employers x months.
    const xwN = (e) => Object.keys(res.xw[e] || {}).length;
    $("vps-heat").innerHTML = `<div class="tablewrap"><table><tr><th>Employer</th>${MONTHS.map((m) => `<th>${MNAME[m]} 2026</th>`).join("")}</tr>${D.E.map((emp, e) => `<tr><td><b>${esc(emp.name)}</b>${xwN(e) ? `<div class="note">ID change: confirm ${xwN(e)} pairs</div>` : ""}</td>${MONTHS.map((m) => {
      const its = flagged.filter((it) => it.e === e && it.m === m), np = its.filter((it) => needsPerson(it.cause)).length, info = its.length - np, on = state.cell && state.cell[0] === e && state.cell[1] === m;
      return `<td data-c="${e}|${m}" style="cursor:pointer;${on ? "outline:2px solid var(--accent);" : ""}">${np ? `<span class="pill bad">${np} to check</span> ` : ""}${info ? `<span class="pill info">${info} explained</span>` : ""}${!its.length ? '<span class="note">clean</span>' : ""}</td>`; }).join("")}</tr>`).join("")}</table></div>`;
    document.querySelectorAll("#vps-heat td[data-c]").forEach((td) => { td.onclick = () => { const [e, m] = td.getAttribute("data-c").split("|"); state.cell = state.cell && state.cell[0] === +e && state.cell[1] === m ? null : [+e, m]; run(); }; });
    // Work queue: employers and months that need a person.
    const q = D.E.map((emp, e) => { const its = person.filter((it) => it.e === e); return its.length ? `<li><b>${esc(emp.name)}</b>: ${[...new Set(its.map((it) => MNAME[it.m]))].join(", ")} (${its.length} employee month${its.length > 1 ? "s" : ""}, ${[...new Set(its.map((it) => CAUSE[it.cause][0].split(/[:,(]/)[0].trim().toLowerCase()))].join("; ")})</li>` : ""; }).join("");
    $("vps-queue").innerHTML = `<div class="label">Work queue</div>${q ? `<ul class="small" style="margin:0;padding-left:18px">${q}</ul>` : '<p class="small">Nothing needs a person.</p>'}`;
    // Item list.
    const shown = fl.filter((it) => !state.cell || (it.e === state.cell[0] && it.m === state.cell[1])).sort((a, b) => needsPerson(b.cause) - needsPerson(a.cause) || a.e - b.e || a.m.localeCompare(b.m));
    $("vps-list").innerHTML = `<p class="small">${state.cell ? `Showing ${esc(D.E[state.cell[0]].name)}, ${MNAME[state.cell[1]]} 2026. <a href="#" id="vps-clear">Show all</a>` : "Click a cell above to filter."}</p><div class="tablewrap" style="max-height:440px;overflow:auto"><table><tr><th>Employer · month</th><th>Employee ID</th><th>Schedule</th><th>Invoiced</th><th>Deducted</th><th>Likely cause</th></tr>${shown.map((it) => `<tr><td>${esc(D.E[it.e].name)} · ${MNAME[it.m]}</td><td class="mono">${esc(it.k)}${it.renamed ? `<div class="note">payroll: ${esc(it.renamed)}</div>` : ""}<div class="note">${it.cids.map((c) => "contract " + c).join(", ")}</div></td><td>${eur(it.s)}</td><td>${eur(it.inv)}</td><td>${eur(it.p)}${it.n > 1 ? ` <span class="note">(${it.n} rows)</span>` : ""}</td><td><span class="pill ${needsPerson(it.cause) ? "bad" : "info"}">${needsPerson(it.cause) ? "check" : "ok"}</span> ${esc(CAUSE[it.cause][0])}${it.note ? `<div class="note">${esc(it.note)}</div>` : ""}</td></tr>`).join("") || '<tr><td colspan="6" class="note">No mismatches here.</td></tr>'}</table></div>`;
    const cl = $("vps-clear"); if (cl) cl.onclick = (ev) => { ev.preventDefault(); state.cell = null; run(); };
    // Score both matcher versions against the planted answers.
    const s1 = score(D, analyse(D, rows, 1, state.tol)), s2 = score(D, analyse(D, rows, 2, state.tol));
    $("vps-score").innerHTML = `<div class="label">Checked against the planted problems</div><div class="tablewrap"><table><tr><th></th><th>v1 exact join</th><th>v2 this matcher</th></tr>
      <tr><td>Planted problems flagged (of ${s1.n})</td><td>${s1.found}</td><td>${s2.found}</td></tr>
      <tr><td>Likely cause right</td><td>${s1.causeOk}</td><td>${s2.causeOk}</td></tr>
      <tr><td>Sent to a person</td><td>${s1.sent}</td><td>${s2.sent}</td></tr>
      <tr><td>… that really need one (of ${s1.goldPerson})</td><td>${s1.truePos}</td><td>${s2.truePos}</td></tr>
      <tr><td>False alarms</td><td>${s1.falseAlarms}</td><td>${s2.falseAlarms}</td></tr>
      <tr><td>ID pairs recovered (of ${s1.xTot})</td><td>${s1.xOk}</td><td>${s2.xOk}</td></tr></table></div>
      ${s2.missed.length ? `<p class="small err">v2 misses: ${s2.missed.map(esc).join(", ")}</p>` : ""}<p class="note">Scores use the current tolerance and payroll files. Edits to the files are scored against the answers planted in the original data.</p>`;
    const map = res.xw[2] || {};
    $("vps-xwalk").innerHTML = `<div class="label">Payroll ID crosswalk (${esc(D.E[2].name)})</div>${state.ver === 1 ? '<p class="small">v1 matches IDs exactly, so after the payroll switch every old ID looks unpaid and every new ID looks unknown.</p>' : Object.keys(map).length ? `<p class="small">Inferred from matching amounts month by month. A person confirms these once; after that they are a lookup.</p><div class="tablewrap"><table><tr><th>Contract ID</th><th>New payroll ID</th><th>Months that agree</th></tr>${Object.entries(map).sort((a, b) => a[1].k.localeCompare(b[1].k)).map(([u, v]) => `<tr><td class="mono">${esc(v.k)}</td><td class="mono">${esc(u)}</td><td>${v.hits}${D.goldX[u] === v.k ? "" : ' <span class="pill bad">wrong</span>'}</td></tr>`).join("")}</table></div>` : '<p class="small">No ID change found.</p>'}`;
    renderSources();
  }
  function renderSources() {
    const tabs = ["Contracts", "Fee schedule", "Invoices", "Payroll exports"];
    $("vps-tabs").innerHTML = tabs.map((t, i) => `<button data-i="${i}" class="${state.tab === i ? "on" : ""}">${t}</button>`).join("");
    document.querySelectorAll("#vps-tabs button").forEach((b) => { b.onclick = () => { state.tab = +b.getAttribute("data-i"); renderSources(); }; });
    const e = state.emp < 0 ? 0 : state.emp, emp = D.E[e];
    $("vps-edit").style.display = state.tab === 3 ? "" : "none";
    if (state.tab === 0) $("vps-src").innerHTML = `<p class="small">${esc(emp.name)} (pick another employer above). Synthetic contracts.</p><div class="tablewrap" style="max-height:340px;overflow:auto"><table><tr><th>Contract</th><th>Employee ID</th><th>Bike</th><th>Monthly fee</th><th>Start</th><th>End</th></tr>${D.contracts.filter((c) => c.e === e).map((c) => `<tr><td class="mono">${c.cid}</td><td class="mono">${esc(c.eid)}</td><td>${esc(c.bike)}</td><td>${eur(c.fee)}</td><td>${c.start}</td><td>${c.end ? `${c.end} <span class="pill warn">${c.endType}</span>` : '<span class="note">active</span>'}${c.swapOf ? ` <span class="pill info">swap for ${c.swapOf}</span>` : ""}${c.note ? `<div class="note">${esc(c.note)}</div>` : ""}</td></tr>`).join("")}</table></div>`;
    if (state.tab === 1) $("vps-src").innerHTML = `<p class="small">Rule used here: a full month costs the monthly fee; a part month costs fee × days ÷ days in month, rounded to cents.</p><div class="tablewrap" style="max-height:340px;overflow:auto"><table><tr><th>Contract</th>${MONTHS.map((m) => `<th>${MNAME[m]}</th>`).join("")}</tr>${D.contracts.filter((c) => c.e === e).map((c) => `<tr><td class="mono">${c.cid}</td>${MONTHS.map((m) => { const d = daysIn(c, m); return `<td>${d ? eur(schedFee(c, m)) + (d < dim(m) ? `<div class="note">${d}/${dim(m)} days</div>` : "") : '<span class="note">·</span>'}</td>`; }).join("")}</tr>`).join("")}</table></div>`;
    if (state.tab === 2) $("vps-src").innerHTML = `<div class="tablewrap" style="max-height:340px;overflow:auto"><table><tr><th>Invoice</th><th>Contract</th><th>Employee ID</th><th>Amount</th></tr>${D.inv.filter((x) => x.e === e).map((x) => `<tr><td class="mono">INV-9${e}${x.m.replace("-", "")}</td><td class="mono">${x.cid}</td><td class="mono">${esc(x.eid)}</td><td>${eur(x.amt)}</td></tr>`).join("")}</table></div>`;
    if (state.tab === 3) {
      $("vps-src").innerHTML = "";
      $("vps-file").innerHTML = files.map((f, i) => `<option value="${i}" ${i === state.file ? "selected" : ""}>${esc(f.name)}</option>`).join("");
      $("vps-ta").value = files[state.file].text;
    }
  }
  window.addEventListener("DOMContentLoaded", () => {
    D = build(); files = D.files.map((f) => ({ ...f }));
    $("vps-emp").innerHTML = `<option value="-1">All four employers</option>` + D.E.map((emp, e) => `<option value="${e}">${esc(emp.name)}</option>`).join("");
    $("vps-ver").onchange = () => { state.ver = +$("vps-ver").value; run(); };
    $("vps-emp").onchange = () => { state.emp = +$("vps-emp").value; state.cell = null; const f = files.findIndex((x) => x.e === Math.max(0, state.emp)); if (f >= 0) state.file = f; run(); };
    const tol = () => { state.tol = +$("vps-tol").value; $("vps-tol-v").textContent = "€" + state.tol.toFixed(2); };
    $("vps-tol").oninput = () => { tol(); run(); }; tol();
    $("vps-file").onchange = () => { state.file = +$("vps-file").value; $("vps-ta").value = files[state.file].text; };
    $("vps-run").onclick = () => { files[state.file].text = $("vps-ta").value; run(); };
    $("vps-reset").onclick = () => { files = D.files.map((f) => ({ ...f })); run(); };
    run();
  });
})();
