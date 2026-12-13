/* Fee-at-risk calculation tests (demo). Eight synthetic accounts with different equity and bond weights, mid-year
   deposits and withdrawals, harvested losses and partial years. A reference calculation builds each account's blended
   benchmark month by month, grows a shadow account through the same cash flows, adds the tax value of harvested
   losses, and applies a capped fee that can fall to zero. Any year-end statement is recomputed and every difference
   is flagged. Index returns, accounts, the tax rate and the fee rule are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const RULE = { tax: 0.2, share: 0.2, cap: 0.01 }; // synthetic: losses valued at 20%, fee = 20% of value delivered, capped at 1% a year of average balance
  // ---- Synthetic monthly index returns for one year. ----
  const IDX = (() => { const r = rng(1), eq = [], bd = []; for (let m = 0; m < 12; m++) { eq.push(0.008 + 0.04 * gauss(r)); bd.push(0.003 + 0.012 * gauss(r)); } return { eq, bd }; })();
  // ---- Accounts. Flows land at the start of the month, before that month's return. ----
  const A = (id, w, open, v0, flows, harvested, alpha, title) => ({ id, w, open, v0, flows, harvested, alpha, title });
  const ACCOUNTS = [
    A("9-101", 0.7, 0, 400000, [], 6000, 0.0015, "70/30, full year"),
    A("9-102", 0.6, 0, 300000, [[3, 150000]], 0, 0.001, "60/40, deposit in April"),
    A("9-103", 0.8, 0, 520000, [[7, -120000]], 18000, 0.0012, "80/20, withdrawal in August, losses harvested"),
    A("9-104", 0.5, 5, 250000, [], 4000, 0.005, "50/50, opened in June"),
    A("9-105", 0.9, 0, 350000, [], 2000, -0.0025, "90/10, behind its benchmark"),
    A("9-106", 0.4, 0, 600000, [], 30000, -0.0005, "40/60, slightly behind, large harvest"),
    A("9-107", 1.0, 0, 200000, [], 0, 0.006, "100/0, well ahead"),
    A("9-108", 0.3, 0, 450000, [[2, 80000], [9, -50000]], 3000, 0.0008, "30/70, deposit in March, withdrawal in October"),
  ];
  // Actual account returns: the blend plus the account's own monthly excess and noise. These stand in for custodian data.
  for (const a of ACCOUNTS) { const r = rng(+a.id.replace(/\D/g, "")); a.ret = MONTHS.map((_, m) => a.w * IDX.eq[m] + (1 - a.w) * IDX.bd[m] + a.alpha + 0.003 * gauss(r)); }
  const flowAt = (a, m) => a.flows.filter((f) => f[0] === m).reduce((s, f) => s + f[1], 0);
  function actual(a) { let v = a.v0; const path = []; for (let m = a.open; m < 12; m++) { v += m === a.open ? 0 : flowAt(a, m); v *= 1 + a.ret[m]; path.push(v); } return { end: v, path }; }

  // ---- The reference calculation. `opt` switches on the mistakes the synthetic statement engines make. ----
  function compute(a, opt) {
    opt = opt || {}; const w = opt.weight && opt.weight[a.id] !== undefined ? opt.weight[a.id] : a.w;
    const months = []; for (let m = a.open; m < 12; m++) months.push(m);
    const bench = (m) => w * IDX.eq[m] + (1 - w) * IDX.bd[m];
    const blended = opt.annualBlend ? w * (months.reduce((p, m) => p * (1 + IDX.eq[m]), 1) - 1) + (1 - w) * (months.reduce((p, m) => p * (1 + IDX.bd[m]), 1) - 1) : months.reduce((p, m) => p * (1 + bench(m)), 1) - 1;
    const act = actual(a);
    let s = a.v0, bal = a.v0; const rows = [], starts = [];
    if (opt.flowsAtStart) s += a.flows.reduce((t, f) => t + f[1], 0);
    for (const m of months) {
      const f = m === a.open ? 0 : flowAt(a, m); if (!opt.flowsAtStart) s += f; bal += f; starts.push(bal);
      s *= 1 + bench(m); bal *= 1 + a.ret[m]; rows.push({ m, f, eq: IDX.eq[m], bd: IDX.bd[m], b: bench(m), r: a.ret[m], v: bal, s });
    }
    const excess = act.end - s, taxValue = a.harvested * RULE.tax, value = excess + taxValue;
    const avgBal = starts.reduce((x, y) => x + y, 0) / starts.length, cap = RULE.cap * avgBal * (opt.noProrate ? 1 : months.length / 12);
    const fee = Math.max(0, Math.min(cap, RULE.share * value));
    return { blended_return_pct: +(100 * blended).toFixed(2), excess_usd: +excess.toFixed(2), tax_value_usd: +taxValue.toFixed(2), value_delivered_usd: +value.toFixed(2), fee_usd: +fee.toFixed(2), capped: RULE.share * value > cap, zero: value <= 0, cap, avgBal, rows, end: act.end, shadow: s };
  }
  const REF = Object.fromEntries(ACCOUNTS.map((a) => [a.id, compute(a)]));
  const FIELDS = [["blended_return_pct", "Blended benchmark return", "%", 0.01], ["excess_usd", "Excess return", "$", 1], ["tax_value_usd", "Tax value of harvested losses", "$", 1], ["value_delivered_usd", "Value delivered", "$", 1], ["fee_usd", "Fee billed", "$", 1]];
  const stmt = (opt) => Object.fromEntries(ACCOUNTS.map((a) => { const c = compute(a, opt); return [a.id, Object.fromEntries(FIELDS.map(([k]) => [k, c[k]]))]; }));
  const RELEASES = {
    "Statement engine v1 (synthetic)": stmt({ flowsAtStart: true, annualBlend: true, noProrate: true }),
    "Statement engine v2 (synthetic)": stmt({ weight: { "9-106": 0.6 } }),
  };
  const BUGS = { "Statement engine v1 (synthetic)": "puts every deposit and withdrawal at the start of the year in the benchmark account, blends annual index returns instead of monthly ones, and does not pro-rate the fee cap for a partial year", "Statement engine v2 (synthetic)": "fixes all three, but account 9-106 was set up as 60/40 instead of 40/60" };

  // ---- Recompute any statement and flag differences. ----
  function check(rel) {
    const rows = ACCOUNTS.map((a) => { const s = rel[a.id] || {}, ref = REF[a.id];
      const diffs = FIELDS.map(([k, l, u, tol]) => { const got = +s[k]; return { k, l, u, ref: ref[k], got: s[k], d: got - ref[k], bad: !(Math.abs(got - ref[k]) <= tol + 1e-9) }; });
      return { a, ref, diffs, bad: diffs.filter((d) => d.bad).length }; });
    const feeDiff = rows.reduce((t, r) => t + (isFinite(+(rel[r.a.id] || {}).fee_usd) ? +(rel[r.a.id] || {}).fee_usd - r.ref.fee_usd : 0), 0);
    return { rows, okAcc: rows.filter((r) => !r.bad).length, flags: rows.reduce((t, r) => t + r.bad, 0), feeWrong: rows.filter((r) => r.diffs[4].bad).length, feeDiff };
  }
  const money = (v) => (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtv = (u, v) => (v === undefined || v === "" || !isFinite(+v) ? "(missing)" : u === "%" ? (+v).toFixed(2) + "%" : money(+v));
  function chart(a) {
    const c = REF[a.id], W = 600, Hh = 200, L = 64, R = 10, T = 10, B = 26; const vals = c.rows.flatMap((x) => [x.v, x.s]); const lo = Math.min(...vals) * 0.98, hi = Math.max(...vals) * 1.02;
    const x = (i) => L + (c.rows.length > 1 ? (i / (c.rows.length - 1)) * (W - L - R) : 0), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (Hh - T - B);
    let s = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Account value and benchmark account by month">`;
    for (let i = 0; i <= 3; i++) { const v = lo + (hi - lo) * i / 3; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${Math.round(v / 1000)}k</text>`; }
    c.rows.forEach((r, i) => { s += `<text x="${x(i)}" y="${Hh - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${MONTHS[r.m]}</text>`; if (r.f) s += `<circle cx="${x(i)}" cy="${y(r.v)}" r="5" fill="none" stroke="#c08a2c" stroke-width="2"/>`; });
    const line = (k, col, wd) => `<path d="${c.rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(r[k]).toFixed(1)}`).join("")}" fill="none" stroke="${col}" stroke-width="${wd}"/>`;
    return s + line("s", "#8b93a7", 2) + line("v", "#2f5bea", 3) + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#2f5bea;vertical-align:middle"></span> account (month end)</span><span><span style="display:inline-block;width:12px;height:3px;background:#8b93a7;vertical-align:middle"></span> same cash flows in the blended benchmark</span><span><span style="display:inline-block;width:10px;height:10px;border:2px solid #c08a2c;border-radius:50%;vertical-align:middle"></span> deposit or withdrawal</span></div>`;
  }
  function math(a) {
    const c = REF[a.id], p = (v) => (100 * v).toFixed(2) + "%";
    return `<div class="tablewrap" style="margin-top:10px"><table><tr><th>Month</th><th>Flow</th><th>Equity idx</th><th>Bond idx</th><th>Blend ${Math.round(a.w * 100)}/${Math.round(100 - a.w * 100)}</th><th>Account</th><th>Account value</th><th>Benchmark account</th></tr>${c.rows.map((r) => `<tr><td>${MONTHS[r.m]}</td><td class="mono">${r.f ? money(r.f) : ""}</td><td class="mono">${p(r.eq)}</td><td class="mono">${p(r.bd)}</td><td class="mono">${p(r.b)}</td><td class="mono">${p(r.r)}</td><td class="mono">${money(r.v)}</td><td class="mono">${money(r.s)}</td></tr>`).join("")}</table></div>
      <p class="small">Excess return ${money(c.excess_usd)}, plus harvested losses ${money(a.harvested)} × ${RULE.tax * 100}% = ${money(c.tax_value_usd)} of tax value, → value delivered <b>${money(c.value_delivered_usd)}</b>. Fee: ${RULE.share * 100}% of that is ${money(Math.max(0, RULE.share * c.value_delivered_usd))}; cap is ${RULE.cap * 100}% × average balance ${money(c.avgBal)} × ${c.rows.length}/12 = ${money(c.cap)}. Fee billed <b>${money(c.fee_usd)}</b>${c.zero ? " (no value delivered, so no fee)" : c.capped ? " (capped)" : ""}.</p>`;
  }
  let current = Object.keys(RELEASES)[0], acct = ACCOUNTS[0].id;
  function render(rel) {
    const s = check(rel);
    document.getElementById("el-out").innerHTML = `${BUGS[current] ? `<p class="small">This synthetic engine ${esc(BUGS[current])}.</p>` : ""}<div class="grid3">
      <div class="card"><div class="label">Statements that match</div><div class="stat">${s.okAcc}/${ACCOUNTS.length}</div><div class="note">${s.flags} figure${s.flags === 1 ? "" : "s"} flagged (returns to 0.01 points, dollars to $1).</div></div>
      <div class="card"><div class="label">Fees billed wrong</div><div class="stat" style="color:${s.feeWrong ? "var(--bad)" : "var(--good)"}">${s.feeWrong}</div></div>
      <div class="card"><div class="label">Net fee difference</div><div class="stat" style="color:${Math.abs(s.feeDiff) > 1 ? "var(--bad)" : "var(--good)"}">${s.feeDiff >= 0 ? "+" : ""}${money(s.feeDiff)}</div><div class="note">Statement fees minus recomputed fees, all accounts.</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Account</th>${FIELDS.map(([, l]) => `<th>${l}</th>`).join("")}</tr>${s.rows.map((r) => `<tr><td><b class="mono">${r.a.id}</b><br><span class="note">${esc(r.a.title)}</span></td>${r.diffs.map((d) => `<td class="mono small"${d.bad ? ' style="background:var(--bad-soft)"' : ""}>${fmtv(d.u, d.ref)}${d.bad ? `<br><span class="diff-del">${fmtv(d.u, d.got)}</span>` : ""}</td>`).join("")}</tr>`).join("")}</table></div>
      <p class="note">Each cell shows the recomputed figure; a red cell also shows what the statement says.</p>`;
  }
  function renderAcct() { const a = ACCOUNTS.find((x) => x.id === acct); document.getElementById("el-math").innerHTML = chart(a) + math(a); }
  function tabs() { document.getElementById("el-tabs").innerHTML = Object.keys(RELEASES).concat(["Paste my own"]).map((n) => `<button data-r="${esc(n)}" class="${n === current ? "on" : ""}">${esc(n)}</button>`).join(""); }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("el-acct").innerHTML = ACCOUNTS.map((a) => `<option value="${a.id}">${a.id} · ${esc(a.title)}</option>`).join("");
    document.getElementById("el-acct").onchange = (e) => { acct = e.target.value; renderAcct(); };
    document.getElementById("el-tabs").onclick = (e) => { const b = e.target.closest ? e.target.closest("button") : e.target; if (!b || !b.dataset.r) return; current = b.dataset.r; tabs();
      if (RELEASES[current]) { render(RELEASES[current]); document.getElementById("el-ta").value = JSON.stringify(RELEASES[current], null, 1); }
      else { document.getElementById("el-ta").value = JSON.stringify(Object.fromEntries(ACCOUNTS.map((a) => [a.id, Object.fromEntries(FIELDS.map(([k]) => [k, ""]))])), null, 1); document.getElementById("el-out").innerHTML = '<p class="note">Paste your year-end figures for each account, then press Recompute.</p>'; } };
    document.getElementById("el-go").onclick = () => { try { render(JSON.parse(document.getElementById("el-ta").value)); document.getElementById("el-msg").textContent = ""; } catch (e) { document.getElementById("el-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    tabs(); render(RELEASES[current]); renderAcct(); document.getElementById("el-ta").value = JSON.stringify(RELEASES[current], null, 1);
  });
})();
