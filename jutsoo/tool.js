/* Bookkeeping test set (demo). Three synthetic statement uploads for two bank accounts (a digital PDF, an
   overlapping CSV export and a scanned savings statement) with duplicates, refunds, a genuine repeat charge,
   transfers between the accounts and a foreign currency line. Gold codes, duplicates and transfer pairs are computed
   by rules; any release is scored on coding and on whether its ledger reconciles to the bank's closing balances.
   Every business, vendor and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (x) => (x < 0 ? "−" : "") + Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const r2 = (x) => Math.round(x * 100) / 100;
  const COA = { "1200": "Transfers between own accounts", "4000": "Sales income", "4900": "Interest income", "5000": "Cost of goods sold", "6100": "Software and hosting", "6200": "Rent", "6300": "Bank fees", "6400": "Travel and parking", "6500": "Contractors" };
  const ACCOUNTS = { OP: { name: "Operating ····9012", open: 12400 }, SV: { name: "Savings ····9044", open: 30000 } };
  const L = (id, acct, date, desc, amt) => ({ id, acct, date, desc, amt });
  const UPLOADS = [
    { id: "A1", acct: "OP", kind: "PDF statement, 1 to 31 Mar 2026", lines: [
      L("A1-01", "OP", "2026-03-02", "STRIPE PAYOUT 9-4471", 3180), L("A1-02", "OP", "2026-03-03", "CLOUDNEST HOSTING INV 9-221", -412.5),
      L("A1-03", "OP", "2026-03-05", "HARBOR ST PROPERTIES RENT MAR", -2800), L("A1-04", "OP", "2026-03-09", "CARD 4471 SKYLINK AIR 9QX", -688),
      L("A1-05", "OP", "2026-03-12", "METRO PARKING GARAGE", -45), L("A1-06", "OP", "2026-03-12", "METRO PARKING GARAGE", -45),
      L("A1-07", "OP", "2026-03-14", "TRANSFER TO SAVINGS ····9044", -5000), L("A1-08", "OP", "2026-03-18", "SKYLINK AIR PARTIAL REFUND 9QX", 412),
      L("A1-09", "OP", "2026-03-20", "CARD 4471 LIBRO GMBH BERLIN EUR 240.00 @ 1.0850", -260.4), L("A1-10", "OP", "2026-03-20", "FOREIGN TRANSACTION FEE 3%", -7.81),
      L("A1-11", "OP", "2026-03-26", "PAYPAL *DESIGNLOOP CONTRACTOR", -1250), L("A1-12", "OP", "2026-03-28", "STRIPE PAYOUT 9-4502", 2940),
      L("A1-13", "OP", "2026-03-30", "MONTHLY ACCOUNT FEE", -15), L("A1-14", "OP", "2026-03-31", "TRANSFER FROM SAVINGS ····9044", 1500)] },
    { id: "A2", acct: "OP", kind: "CSV export, 26 Mar to 10 Apr 2026 (overlaps A1)", lines: [
      L("A2-01", "OP", "2026-03-26", "PAYPAL *DESIGNLOOP CONTRACTOR", -1250), L("A2-02", "OP", "2026-03-28", "STRIPE PAYOUT 9-4502", 2940),
      L("A2-03", "OP", "2026-03-30", "MONTHLY ACCOUNT FEE", -15), L("A2-04", "OP", "2026-03-31", "TRANSFER FROM SAVINGS ····9044", 1500),
      L("A2-05", "OP", "2026-04-02", "HARBOR ST PROPERTIES RENT APR", -2800), L("A2-06", "OP", "2026-04-04", "CLOUDNEST HOSTING CREDIT NOTE 9-221", 60),
      L("A2-07", "OP", "2026-04-07", "STRIPE PAYOUT 9-4533", 2210), L("A2-08", "OP", "2026-04-09", "ACME PACKAGING SUPPLIES", -530)] },
    { id: "B", acct: "SV", kind: "Scanned statement, 1 to 31 Mar 2026", scanned: true, lines: [
      L("B-01", "SV", "2026-03-10", "INTEREST PAID", 21.3), L("B-02", "SV", "2026-03-15", "TRANSFER FROM CHECKING ··9012", 5000),
      L("B-03", "SV", "2026-03-31", "TRANSFER TO CHECKING ··9012", -1500), L("B-04", "SV", "2026-03-31", "SERVICE CHARGE", -5)] },
  ];
  const LINES = UPLOADS.flatMap((u) => u.lines.map((l) => ({ ...l, upload: u.id })));
  // Gold rules. Coding by description; a duplicate is the same account, date, amount and text in a LATER upload
  // (two identical lines inside one statement are two real charges); a transfer pair is opposite amounts between the
  // two own accounts within 3 days. The FX line is booked at the bank's converted USD amount.
  const RULES = [[/TRANSFER/, "1200"], [/STRIPE PAYOUT/, "4000"], [/INTEREST/, "4900"], [/PACKAGING/, "5000"], [/CLOUDNEST|LIBRO/, "6100"], [/RENT/, "6200"], [/FEE|SERVICE CHARGE/, "6300"], [/SKYLINK|PARKING/, "6400"], [/CONTRACTOR/, "6500"]];
  const days = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;
  const GOLD = {};
  LINES.forEach((l, i) => {
    const dup = LINES.slice(0, i).find((p) => p.upload !== l.upload && p.acct === l.acct && p.date === l.date && p.amt === l.amt && p.desc === l.desc);
    GOLD[l.id] = { code: RULES.find(([re]) => re.test(l.desc))[1], amount: l.amt, dup_of: dup ? dup.id : null, transfer_with: null };
  });
  LINES.forEach((l) => { if (GOLD[l.id].code !== "1200" || GOLD[l.id].dup_of) return; const p = LINES.find((q) => q.acct !== l.acct && !GOLD[q.id].dup_of && GOLD[q.id].code === "1200" && q.amt === -l.amt && days(q.date, l.date) <= 3); if (p) GOLD[l.id].transfer_with = p.id; });
  // The bank's closing balances, as printed on the statements.
  const closing = (acct) => r2(ACCOUNTS[acct].open + LINES.filter((l) => l.acct === acct && !GOLD[l.id].dup_of).reduce((s, l) => s + l.amt, 0));
  const CLOSE = { OP: closing("OP"), SV: closing("SV") };

  const clone = () => JSON.parse(JSON.stringify(GOLD));
  const V1 = clone();
  V1["A1-08"].code = "4000";                                            // refund booked as a sale
  Object.assign(V1["B-02"], { code: "4000", transfer_with: null });      // savings side of a transfer booked as income
  V1["A1-07"].transfer_with = null;
  V1["A2-01"].dup_of = null; V1["A2-02"].dup_of = null;                 // overlap not fully de-duplicated
  V1["A1-09"].amount = -240;                                            // EUR amount booked as USD
  V1["A2-08"].code = "6100";
  const V2 = clone();
  V2["A1-06"].dup_of = "A1-05";                                         // genuine second parking charge removed
  V2["A1-11"].code = "5000";
  const RELEASES = { "Coder v1 (synthetic)": V1, "Coder v2 (synthetic)": V2 };

  function score(out) {
    const rows = LINES.map((l) => { const g = GOLD[l.id], o = out[l.id] || {}, p = [];
      const isDup = !!o.dup_of; if (isDup !== !!g.dup_of) p.push(g.dup_of ? `duplicate of ${g.dup_of} not flagged` : "real line flagged as duplicate");
      if (!g.dup_of) { if (String(o.code) !== g.code) p.push(`code ${o.code || "none"} (${COA[o.code] || "?"}), should be ${g.code} ${COA[g.code]}`);
        if (Math.abs(+o.amount - g.amount) > 0.005) p.push(`amount ${o.amount}, should be ${g.amount}`);
        if ((o.transfer_with || null) !== g.transfer_with) p.push(g.transfer_with ? `not matched to ${g.transfer_with}` : `matched to ${o.transfer_with}`); }
      return { l, g, o, p, isDup }; });
    const kept = rows.filter((r) => !r.isDup), live = rows.filter((r) => !r.g.dup_of);
    const recon = Object.keys(ACCOUNTS).map((a) => { const bal = r2(ACCOUNTS[a].open + kept.filter((r) => r.l.acct === a).reduce((s, r) => s + (+r.o.amount || 0), 0)); return { a, bal, diff: r2(bal - CLOSE[a]) }; });
    const totals = (pick) => { const t = {}; Object.keys(COA).forEach((c) => (t[c] = 0)); pick.forEach(([code, amt]) => { if (t[code] !== undefined) t[code] = r2(t[code] + amt); }); return t; };
    const gT = totals(live.map((r) => [r.g.code, r.g.amount])), oT = totals(kept.map((r) => [String(r.o.code), +r.o.amount || 0]));
    const profit = (t) => r2(Object.entries(t).filter(([c]) => c !== "1200").reduce((s, [, v]) => s + v, 0));
    return { rows, recon, gT, oT, gP: profit(gT), oP: profit(oT),
      coded: live.filter((r) => String(r.o.code) === r.g.code).length, nLive: live.length,
      dupMiss: rows.filter((r) => r.g.dup_of && !r.isDup).length, dupFalse: rows.filter((r) => !r.g.dup_of && r.isDup).length,
      xferBad: live.filter((r) => r.g.code === "1200" && String(r.o.code) !== "1200").length };
  }

  let cur = Object.keys(RELEASES)[0];
  function run() {
    let out; try { out = JSON.parse(document.getElementById("js-ta").value); document.getElementById("js-msg").textContent = ""; } catch (e) { document.getElementById("js-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(out), card = (label, big, bad, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${big}</div><div class="note">${note}</div></div>`;
    document.getElementById("js-stats").innerHTML =
      card("Lines coded right", `${s.coded}/${s.nLive}`, s.coded < s.nLive, `${s.xferBad} transfer side(s) booked as income or expense`) +
      card("Duplicates", `${s.dupMiss + s.dupFalse}`, s.dupMiss + s.dupFalse, `${s.dupMiss} missed · ${s.dupFalse} real line(s) removed`) +
      s.recon.map((x) => card(`Reconciles: ${ACCOUNTS[x.a].name}`, x.diff ? `off ${fmt(x.diff)}` : "yes", x.diff, `ledger ${fmt(x.bal)} vs bank ${fmt(CLOSE[x.a])}`)).join("") +
      card("Profit for the period", fmt(s.oP), s.oP !== s.gP, `correct: ${fmt(s.gP)} (${s.oP === s.gP ? "matches" : "off by " + fmt(r2(s.oP - s.gP))})`);
    const max = Math.max(...Object.values(s.gT).concat(Object.values(s.oT)).map(Math.abs));
    document.getElementById("js-pl").innerHTML = `<div class="tablewrap"><table><tr><th>Account</th><th>Correct</th><th>This release</th><th style="width:34%"></th></tr>${Object.keys(COA).map((c) => { const d = r2(s.oT[c] - s.gT[c]);
      return `<tr><td><span class="mono">${c}</span> ${COA[c]}</td><td class="mono">${fmt(s.gT[c])}</td><td class="mono" style="${d ? "color:var(--bad);font-weight:650" : ""}">${fmt(s.oT[c])}</td><td><div class="bar" style="margin-bottom:3px"><span style="width:${(100 * Math.abs(s.gT[c])) / max}%;background:var(--good)"></span></div><div class="bar"><span style="width:${(100 * Math.abs(s.oT[c])) / max}%;background:${d ? "var(--bad)" : "var(--accent)"}"></span></div></td></tr>`; }).join("")}</table></div><p class="note small">Green bar: correct total. Second bar: this release. Account 1200 should net to zero once both sides of each transfer are matched.</p>`;
    document.getElementById("js-fails").innerHTML = s.rows.filter((r) => r.p.length).map((r) => `<div class="case fail"><div class="meta">${r.l.id} · ${r.l.date} · ${esc(ACCOUNTS[r.l.acct].name)}</div><div class="mono small">${esc(r.l.desc)} · ${fmt(r.l.amt)}</div>${r.p.map((x) => `<div class="small"><span class="diff-del">${esc(x)}</span></div>`).join("")}</div>`).join("") || '<span class="pill good">every line right</span>';
  }
  function tabs() {
    const el = document.getElementById("js-tabs"), names = Object.keys(RELEASES).concat(["Paste my own"]);
    el.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
    [...el.children].forEach((b) => (b.onclick = () => { cur = b.textContent; document.getElementById("js-ta").value = JSON.stringify(RELEASES[cur] || Object.fromEntries(LINES.map((l) => [l.id, { code: "", amount: l.amt, dup_of: null, transfer_with: null }])), null, 1); tabs(); run(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("js-docs").innerHTML = UPLOADS.map((u) => `<div class="case${u.scanned ? " js-scan" : ""}"><div class="meta">${u.id} · ${esc(ACCOUNTS[u.acct].name)} · ${esc(u.kind)}</div><table class="js-st">${u.lines.map((l) => `<tr><td class="mono">${l.id}</td><td class="mono">${l.date}</td><td>${esc(u.scanned ? l.desc.replace(/I/g, "l").replace(/O/g, "0") : l.desc)}</td><td class="mono" style="text-align:right">${fmt(l.amt)}</td></tr>`).join("")}</table>${u.id !== "A1" ? `<div class="meta">Closing balance ${u.id === "A2" ? "10 Apr" : "31 Mar"}: <b class="mono">${fmt(CLOSE[u.acct])}</b> · opening 1 Mar ${fmt(ACCOUNTS[u.acct].open)}</div>` : ""}</div>`).join("") +
      `<p class="small note">Chart of accounts: ${Object.entries(COA).map(([c, n]) => `<span class="mono">${c}</span> ${n}`).join(" · ")}. Release format per line: code, amount in USD, dup_of (line id or null), transfer_with (line id or null).</p>`;
    document.getElementById("js-ta").value = JSON.stringify(RELEASES[cur], null, 1);
    document.getElementById("js-go").onclick = run; tabs(); run();
  });
})();
