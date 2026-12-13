/* Close quality checks (demo). A synthetic startup's billing schedule, bank feed, supplier bills and payroll file for
   two months, the books an automated close produced from them (October clean, November with planted faults), and
   checks that compare the books with the sources, then rebuild MRR, gross margin, burn and runway both ways and write
   a note for the accountant. Companies, people, rates and amounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round(x * 100) / 100;
  const eur = (x) => (x < 0 ? "-" : "") + "EUR " + Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const VAT = 0.2;                    // placeholder domestic standard rate for the demo
  const EMPLOYER = 0.3;               // placeholder employer contribution rate
  const OPENING_CASH = 412000;
  const MONTHS = { 10: "October", 11: "November" };
  // Counterparties: dom = domestic, eu = other EU country (business with VAT id), non = outside the EU.
  const CUSTOMERS = [
    { id: "C01", name: "Blorvik", where: "dom", cur: "EUR", amt: 1200, every: "month", start: 1 },
    { id: "C02", name: "Quenzaro", where: "eu", cur: "EUR", amt: 800, every: "month", start: 3 },
    { id: "C03", name: "Mivotta", where: "dom", cur: "EUR", amt: 12000, every: "year", start: 11 },
    { id: "C04", name: "Drakkly", where: "non", cur: "USD", amt: 6500, every: "month", start: 5 },
    { id: "C05", name: "Ostrabel", where: "dom", cur: "EUR", amt: 450, every: "month", start: 7 },
    { id: "C06", name: "Fennwyx", where: "eu", cur: "EUR", amt: 6000, every: "year", start: 3 },
    { id: "C07", name: "Talqora", where: "dom", cur: "EUR", amt: 2000, every: "month", start: 2, end: 10 },
    { id: "C08", name: "Zubrinet", where: "dom", cur: "EUR", amt: 950, every: "month", start: 11 },
    { id: "C09", name: "Varnoxa", where: "eu", cur: "EUR", amt: 600, every: "month", start: 4 },
    { id: "C10", name: "Yorrindel", where: "dom", cur: "EUR", amt: 300, every: "month", start: 9 },
  ];
  const ONE_OFF = [{ m: 10, cust: "C05", amt: 1500, what: "Onboarding fee" }];
  const SUPPLIERS = [
    { id: "S1", name: "Nimbrix Hosting", where: "non", acct: "5000 Hosting (COGS)", bills: { 10: 3100, 11: 3350 } },
    { id: "S2", name: "Quillmate", where: "dom", acct: "6100 Software", bills: { 10: 640, 11: 640 } },
    { id: "S3", name: "Hallvara Lokaler", where: "dom", acct: "6200 Rent", bills: { 10: 2800, 11: 2800 } },
    { id: "S4", name: "Fjellwick Studio", where: "eu", acct: "6300 Contractors", bills: { 10: 0, 11: 2400 } },
  ];
  const PAYROLL = { 10: [["E1", 5200], ["E2", 4800], ["E3", 4100], ["E4", 3900]], 11: [["E1", 5200], ["E2", 4800], ["E3", 4100], ["E4", 3900], ["E5", 4500]] };
  const FX = { 10: { inv: 1.09, paid: 1.09 }, 11: { inv: 1.08, paid: 1.12 } }; // USD per EUR, invented
  const CUST_VAT = { dom: "S20", eu: "RC", non: "EX" }, SUPP_VAT = { dom: "S20", eu: "RC", non: "RC" };
  const VAT_LABEL = { S20: "standard rate (20% here)", RC: "reverse charge", EX: "outside scope (export)", Z0: "zero rate" };
  const active = (c, m) => m >= c.start && (!c.end || m <= c.end);
  const monthly = (c, m) => (c.cur === "USD" ? c.amt / FX[m].inv : c.amt) / (c.every === "year" ? 12 : 1);

  // ---------- sources ----------
  function sources(m) {
    const inv = [], bank = [];
    for (const c of CUSTOMERS) {
      if (!active(c, m)) continue;
      const due = c.every === "month" || (m - c.start) % 12 === 0;
      if (!due) continue;
      const net = r2(c.cur === "USD" ? c.amt / FX[m].inv : c.amt), vat = CUST_VAT[c.where] === "S20" ? r2(net * VAT) : 0;
      const ref = `INV-${m}-${c.id}`; inv.push({ ref, cust: c.id, net, vat, cur: c.cur, native: c.amt, every: c.every });
      bank.push({ ref, date: `${m}/${c.id === "C03" ? 14 : 5}`, cp: c.name, amt: c.cur === "USD" ? r2(c.amt / FX[m].paid) : r2(net + vat) });
    }
    for (const o of ONE_OFF.filter((x) => x.m === m)) { const c = CUSTOMERS.find((x) => x.id === o.cust); const vat = r2(o.amt * VAT); inv.push({ ref: `INV-${m}-${c.id}-X`, cust: c.id, net: o.amt, vat, oneoff: o.what }); bank.push({ ref: `INV-${m}-${c.id}-X`, date: `${m}/20`, cp: c.name, amt: o.amt + vat }); }
    const bills = SUPPLIERS.filter((s) => s.bills[m]).map((s) => ({ ref: `BILL-${m}-${s.id}`, supp: s.id, net: s.bills[m], vat: SUPP_VAT[s.where] === "S20" ? r2(s.bills[m] * VAT) : 0 }));
    for (const b of bills) bank.push({ ref: b.ref, date: `${m}/25`, cp: SUPPLIERS.find((s) => s.id === b.supp).name, amt: -(b.net + b.vat) });
    const pay = PAYROLL[m].map(([e, g]) => ({ emp: e, gross: g, employer: r2(g * EMPLOYER) }));
    bank.push({ ref: `PAY-${m}`, date: `${m}/27`, cp: "Salaries", amt: -pay.reduce((s, p) => s + p.gross, 0) });
    bank.push({ ref: `EMP-${m - 1}`, date: `${m}/12`, cp: "Employer contributions (last month)", amt: -r2(PAYROLL[m - 1 in PAYROLL ? m - 1 : m].reduce((s, [, g]) => s + g * EMPLOYER, 0)) });
    return { inv, bank, bills, pay };
  }

  // ---------- the automated close (with November's planted faults) ----------
  function close(m, S) {
    const gl = [], planted = []; const bad = m === 11; let n = 1;
    const L = (account, cp, net, vat_code, ref, note) => gl.push({ id: `${m}-${String(n++).padStart(3, "0")}`, account, cp, net: r2(net), vat_code: vat_code || "", ref: ref || "", note: note || "" });
    for (const c of CUSTOMERS) {
      if (!active(c, m)) continue;
      const i = S.inv.find((x) => x.cust === c.id && !x.oneoff); let code = CUST_VAT[c.where];
      if (bad && c.id === "C09") { code = "S20"; planted.push({ check: "vat", ref: i.ref }); }
      if (bad && c.id === "C10") { code = "Z0"; planted.push({ check: "vat", ref: i.ref }); }
      if (c.every === "year") {
        if (bad && c.id === "C03") { L("4100 One-off revenue", c.name, i.net, code, i.ref, "annual plan invoice"); planted.push({ check: "revenue", ref: c.id }); continue; }
        if (i) L("2400 Deferred revenue", c.name, i.net, code, i.ref, "annual plan invoiced");
        L("4000 Subscription revenue", c.name, monthly(c, m), "", `REC-${m}-${c.id}`, "release 1/12");
        if (i) L("2400 Deferred revenue", c.name, -i.net + 0, "", `REC-${m}-${c.id}`, "");
      } else L("4000 Subscription revenue", c.name, i.net, code, i.ref);
    }
    for (const i of S.inv.filter((x) => x.oneoff)) L("4100 One-off revenue", CUSTOMERS.find((c) => c.id === i.cust).name, i.net, CUST_VAT[CUSTOMERS.find((c) => c.id === i.cust).where], i.ref, i.oneoff);
    for (const b of S.bills) {
      const s = SUPPLIERS.find((x) => x.id === b.supp);
      if (bad && s.id === "S4") { planted.push({ check: "bank", ref: b.ref }); continue; } // bill and payment never booked
      L(s.acct, s.name, b.net, SUPP_VAT[s.where], b.ref);
    }
    const usd = CUSTOMERS.filter((c) => c.cur === "USD" && active(c, m));
    for (const c of usd) { const fx = r2(c.amt / FX[m].inv - c.amt / FX[m].paid); if (Math.abs(fx) > 0.005) { if (bad) { L("5000 Hosting (COGS)", c.name, fx, "", `FX-${m}-${c.id}`, "FX difference on receipt"); planted.push({ check: "cogs", ref: `FX-${m}-${c.id}` }); } else L("8100 FX gains and losses", c.name, fx, "", `FX-${m}-${c.id}`); } }
    const gross = S.pay.reduce((s, p) => s + p.gross, 0); let emp = S.pay.reduce((s, p) => s + p.employer, 0);
    if (bad) { emp -= S.pay.find((p) => p.emp === "E5").employer; planted.push({ check: "payroll", ref: `PAY-${m}` }); }
    L("7000 Salaries", "Payroll", gross, "", `PAY-${m}`); L("7100 Employer contributions", "Payroll", emp, "", `PAY-${m}`);
    const bankIn = S.bank.slice();
    if (bad) { const dup = bankIn.find((b) => b.cp === "Blorvik"); bankIn.push({ ...dup }); planted.push({ check: "bank", ref: dup.ref }); }
    for (const b of bankIn) { if (bad && b.ref === `BILL-${m}-S4`) continue; L("1930 Bank", b.cp, b.amt, "", b.ref, b.date); }
    return { gl, planted, bankFeed: bankIn };
  }

  // ---------- the checks (read only sources and books) ----------
  const sum = (xs, f) => r2(xs.reduce((s, x) => s + f(x), 0));
  function kpis(gl, cashStart) {
    const acc = (p) => sum(gl.filter((l) => l.account.startsWith(p)), (l) => l.net);
    const mrr = acc("4000"), rev = mrr + acc("4100"), cogs = acc("5000");
    const exp = cogs + acc("61") + acc("62") + acc("63") + acc("70") + acc("71") + acc("81");
    const cash = r2(cashStart + acc("1930")), burn = r2(exp - rev);
    return { mrr, rev, gm: rev ? (rev - cogs) / rev : 0, burn, cash, runway: burn > 0 ? cash / burn : Infinity };
  }
  function rebuilt(m, S, cashStart) {
    const mrr = r2(CUSTOMERS.filter((c) => active(c, m)).reduce((s, c) => s + monthly(c, m), 0));
    const rev = mrr + sum(S.inv.filter((i) => i.oneoff), (i) => i.net);
    const cogs = sum(S.bills.filter((b) => b.supp === "S1"), (b) => b.net);
    const fx = sum(CUSTOMERS.filter((c) => c.cur === "USD" && active(c, m)), (c) => c.amt / FX[m].inv - c.amt / FX[m].paid);
    const exp = sum(S.bills, (b) => b.net) + sum(S.pay, (p) => p.gross + p.employer) + fx;
    const seen = new Set(), uniq = S.bank.filter((b) => { const k = [b.ref, b.date, b.amt].join("|"); if (seen.has(k)) return false; seen.add(k); return true; });
    const cash = r2(cashStart + sum(uniq, (b) => b.amt)), burn = r2(exp - rev);
    return { mrr, rev, gm: rev ? (rev - cogs) / rev : 0, burn, cash, runway: burn > 0 ? cash / burn : Infinity };
  }
  function checks(m, S, C) {
    const F = []; const gl = C.gl;
    // 1. revenue against the subscription schedule
    for (const c of CUSTOMERS.filter((x) => active(x, m))) {
      const exp = r2(monthly(c, m)), sub = sum(gl.filter((l) => l.account.startsWith("4000") && l.cp === c.name), (l) => l.net);
      const one = gl.filter((l) => l.account.startsWith("4100") && l.cp === c.name && !S.inv.some((i) => i.ref === l.ref && i.oneoff));
      if (one.length) F.push({ check: "revenue", ref: c.id, amt: sum(one, (l) => l.net), text: `${c.name}: ${eur(sum(one, (l) => l.net))} booked as one-off revenue (${one.map((l) => l.ref).join(", ")}) but the billing system has it as ${c.every === "year" ? "an annual" : "a monthly"} subscription. Expected ${eur(exp)} subscription revenue this month${c.every === "year" ? " and the rest to deferred revenue" : ""}.` });
      else if (Math.abs(sub - exp) > 1) F.push({ check: "revenue", ref: c.id, amt: sub - exp, text: `${c.name}: subscription revenue ${eur(sub)} against ${eur(exp)} on the schedule.` });
    }
    // 2. bank against books: duplicates, unbooked bank lines, booked lines with no bank line
    const key = (b) => [b.ref, b.date, b.amt].join("|"); const cnt = {}; C.bankFeed.forEach((b) => (cnt[key(b)] = (cnt[key(b)] || 0) + 1));
    for (const [k, v] of Object.entries(cnt)) if (v > 1) { const [ref, date, amt] = k.split("|"); F.push({ check: "bank", ref, amt: +amt * (v - 1), text: `Bank line ${ref} (${date}, ${eur(+amt)}) is imported ${v} times and booked ${gl.filter((l) => l.account.startsWith("1930") && l.ref === ref).length} times. Cash is overstated by ${eur(+amt * (v - 1))}.` }); }
    for (const b of S.bank) if (!gl.some((l) => l.account.startsWith("1930") && l.ref === b.ref)) F.push({ check: "bank", ref: b.ref, amt: b.amt, text: `Bank line ${b.ref} (${b.date}, ${b.cp}, ${eur(b.amt)}) has no booking${S.bills.some((x) => x.ref === b.ref) ? ", and the matching supplier bill is not in the books either" : ""}.` });
    for (const l of gl.filter((x) => x.account.startsWith("1930"))) if (!S.bank.some((b) => b.ref === l.ref)) F.push({ check: "bank", ref: l.ref, amt: l.net, text: `Booked bank movement ${l.ref} (${eur(l.net)}) is not in the bank feed.` });
    // 3. VAT code against the counterparty
    for (const l of gl.filter((x) => x.vat_code)) {
      const c = CUSTOMERS.find((x) => x.name === l.cp), s = SUPPLIERS.find((x) => x.name === l.cp);
      const want = c ? CUST_VAT[c.where] : s ? SUPP_VAT[s.where] : null;
      if (want && want !== l.vat_code) { const vatBooked = l.vat_code === "S20" ? r2(l.net * VAT) : 0, vatRight = want === "S20" ? r2(l.net * VAT) : 0;
        F.push({ check: "vat", ref: l.ref, amt: vatBooked - vatRight, text: `${l.ref} (${l.cp}, ${c ? (c.where === "dom" ? "domestic customer" : c.where === "eu" ? "EU business customer with a VAT id" : "customer outside the EU") : "supplier"}) is coded ${VAT_LABEL[l.vat_code]}; expected ${VAT_LABEL[want]}. Output VAT is ${vatBooked > vatRight ? "over" : "under"}stated by ${eur(Math.abs(vatBooked - vatRight))}.` }); }
    }
    // 4. COGS lines must come from a supplier bill
    for (const l of gl.filter((x) => x.account.startsWith("5000"))) if (!S.bills.some((b) => b.ref === l.ref)) F.push({ check: "cogs", ref: l.ref, amt: l.net, text: `${eur(l.net)} in ${l.account} (${l.ref}, "${l.note}") has no supplier bill. If it is an FX difference it belongs in 8100 FX gains and losses; here it lowers gross margin.` });
    // 5. payroll against the payroll file
    const pg = sum(S.pay, (p) => p.gross), pe = sum(S.pay, (p) => p.employer), bg = sum(gl.filter((l) => l.account.startsWith("7000")), (l) => l.net), be = sum(gl.filter((l) => l.account.startsWith("7100")), (l) => l.net);
    if (Math.abs(pg - bg) > 1 || Math.abs(pe - be) > 1) F.push({ check: "payroll", ref: `PAY-${m}`, amt: pg + pe - bg - be, text: `Payroll file: salaries ${eur(pg)}, employer contributions ${eur(pe)} (${S.pay.length} people). Books: ${eur(bg)} and ${eur(be)}. ${eur(pg + pe - bg - be)} of cost is missing${S.pay.some((p) => Math.abs(p.employer - (pe - be)) < 1) ? `, equal to the employer contributions of ${S.pay.find((p) => Math.abs(p.employer - (pe - be)) < 1).emp}, who appears in the payroll file for the first time this month` : ""}.` });
    return F;
  }

  const CHECK_LABEL = { revenue: "Revenue off schedule", bank: "Bank vs books", vat: "VAT code", cogs: "COGS without a bill", payroll: "Payroll vs file", swing: "Unexplained KPI swing" };
  let D = null;
  function build() {
    const out = {}; let cash = OPENING_CASH, cashRebuilt = OPENING_CASH;
    for (const m of [10, 11]) { const S = sources(m), C = close(m, S); const k = kpis(C.gl, cash), k2 = rebuilt(m, S, cashRebuilt); out[m] = { S, C, k, k2, F: checks(m, S, C) }; cash = k.cash; cashRebuilt = k2.cash; }
    return out;
  }
  const fmtK = { mrr: (v) => eur(v), gm: (v) => (100 * v).toFixed(1) + "%", burn: (v) => eur(v), cash: (v) => eur(v), runway: (v) => (isFinite(v) ? v.toFixed(1) + " mo" : "n/a") };
  const mom = (k, v) => (v >= 0 ? "+" : "") + (k === "gm" ? (100 * v).toFixed(1) + " pts" : k === "runway" ? v.toFixed(1) + " mo" : fmtK[k](v));
  const KN = { mrr: "MRR", gm: "Gross margin", burn: "Net burn", cash: "Cash", runway: "Runway" };
  function render() {
    const m = +document.getElementById("cr-month").value, tol = +document.getElementById("cr-tol").value;
    document.getElementById("cr-tol-v").textContent = tol;
    const X = D[m], P = m === 11 ? D[10] : null;
    const swings = Object.keys(KN).map((k) => {
      const booked = X.k[k], truth = X.k2[k]; const gap = k === "gm" ? (booked - truth) * 100 : truth ? (booked - truth) / Math.abs(truth) * 100 : 0;
      const chB = P ? booked - P.k[k] : null, chT = P ? truth - P.k2[k] : null;
      return { k, booked, truth, gap, chB, chT, flag: P && Math.abs(gap) > tol };
    });
    const F = X.F.concat(swings.filter((s) => s.flag).map((s) => ({ check: "swing", ref: s.k, text: `${KN[s.k]} moved ${s.k === "gm" ? (100 * s.chB).toFixed(1) + " points" : fmtK[s.k](s.chB)} month on month on the dashboard; the sources explain ${s.k === "gm" ? (100 * s.chT).toFixed(1) + " points" : fmtK[s.k](s.chT)}. The dashboard figure is off by ${s.k === "gm" ? s.gap.toFixed(1) + " points" : Math.abs(s.gap).toFixed(1) + "%"}.` })));
    const planted = X.C.planted, found = planted.filter((p) => F.some((f) => f.check === p.check && (f.ref === p.ref || f.ref.includes(p.ref) || p.ref.includes(f.ref)))).length;
    document.getElementById("cr-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Findings for ${MONTHS[m]}</div><div class="stat" style="color:${F.length ? "var(--bad)" : "var(--good)"}">${F.length}</div><div class="note">${X.C.gl.length} booked lines checked against ${X.S.inv.length} invoices, ${X.S.bank.length} bank lines, ${X.S.bills.length} bills and ${X.S.pay.length} payslips.</div></div>
      <div class="card"><div class="label">Planted faults found</div><div class="stat">${found}/${planted.length}</div><div class="note">${planted.length ? "Each planted fault is flagged by at least one check." : "October has no planted faults, and no check fires."}</div></div>
      <div class="card"><div class="label">Ready for the founder?</div><div class="stat">${F.length ? '<span class="pill bad" style="font-size:20px">not yet</span>' : '<span class="pill good" style="font-size:20px">yes</span>'}</div><div class="note">${F.length ? "Accountant review needed before the dashboard updates." : "Books match every source."}</div></div></div>`;
    document.getElementById("cr-kpi").innerHTML = `<div class="tablewrap"><table><tr><th>${MONTHS[m]}</th><th>Dashboard (from the books)</th><th>Rebuilt from sources</th><th>Difference</th>${P ? "<th>Month-on-month: dashboard</th><th>Month-on-month: sources</th>" : ""}</tr>${swings.map((s) => `<tr${s.flag ? ' style="background:var(--bad-soft)"' : ""}><td><b>${KN[s.k]}</b></td><td class="mono">${fmtK[s.k](s.booked)}</td><td class="mono">${fmtK[s.k](s.truth)}</td><td class="mono">${s.k === "gm" ? (s.gap >= 0 ? "+" : "") + s.gap.toFixed(1) + " pts" : (s.gap >= 0 ? "+" : "") + s.gap.toFixed(1) + "%"}</td>${P ? `<td class="mono">${mom(s.k, s.chB)}</td><td class="mono">${mom(s.k, s.chT)}</td>` : ""}</tr>`).join("")}</table></div>`;
    document.getElementById("cr-find").innerHTML = F.length ? F.map((f) => `<div class="case fail"><div class="meta"><span class="pill ${f.check === "swing" ? "warn" : "bad"}">${CHECK_LABEL[f.check]}</span> <span class="mono">${esc(f.ref)}</span></div><div class="small">${esc(f.text)}</div></div>`).join("") : '<div class="case pass small">No findings: revenue follows the schedule, every bank line is booked once, VAT codes fit the counterparties, COGS comes from bills and payroll matches the file.</div>';
    const note = [`Close review note: ${MONTHS[m]}`, ""];
    if (!F.length) note.push("All checks pass. The dashboard can update.");
    else {
      note.push(`${F.length} finding${F.length > 1 ? "s" : ""} to clear before the dashboard updates:`);
      F.filter((f) => f.check !== "swing").forEach((f, i) => note.push(`${i + 1}. [${CHECK_LABEL[f.check]}] ${f.text}`));
      const sw = swings.filter((s) => s.flag); if (sw.length) { note.push("", "Effect on the founder's dashboard if booked as is:"); sw.forEach((s) => note.push(`- ${KN[s.k]}: ${fmtK[s.k](s.booked)} shown, ${fmtK[s.k](s.truth)} from the sources.`)); }
    }
    document.getElementById("cr-note").textContent = note.join("\n");
    document.getElementById("cr-books").innerHTML = `<div class="tablewrap" style="max-height:320px;overflow:auto"><table><tr><th>Line</th><th>Account</th><th>Counterparty</th><th>Net EUR</th><th>VAT code</th><th>Ref</th></tr>${X.C.gl.map((l) => `<tr><td class="mono">${l.id}</td><td>${esc(l.account)}</td><td>${esc(l.cp)}</td><td class="mono">${l.net.toFixed(2)}</td><td class="mono">${l.vat_code}</td><td class="mono">${esc(l.ref)}</td></tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    D = build();
    ["cr-month", "cr-tol"].forEach((id) => (document.getElementById(id).oninput = render));
    render();
  });
})();
