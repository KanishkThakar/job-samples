/* Product configuration regression tests (demo). Three synthetic product configurations (a pawn loan, an equipment
   lease, a supply chain finance programme), each split into product parameters, fees and charges, and business rules.
   An independent reference model computes the expected schedules, fees, balances and limit decisions; two simulated
   releases of a lending API answer the same requests; every difference is listed by category. All products, firms,
   amounts and endpoints are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round((x + Math.sign(x) * 1e-9) * 100) / 100;
  const money = (x) => (typeof x === "number" ? x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : x);

  // ---- Dates (UTC, ISO strings) ----
  const T = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const actDays = (a, b) => Math.round((T(b) - T(a)) / 86400000);
  const days360 = (a, b) => { let [y1, m1, d1] = a.split("-").map(Number), [y2, m2, d2] = b.split("-").map(Number); if (d1 === 31) d1 = 30; if (d2 === 31 && d1 === 30) d2 = 30; return 360 * (y2 - y1) + 30 * (m2 - m1) + (d2 - d1); };
  const dim = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  // Reference rule: same day n months later, rolled back to the month's last day when that day does not exist.
  const addMonths = (s, n) => { const [y, m, d] = s.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return iso(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(d, dim(t.getUTCFullYear(), t.getUTCMonth())))); };

  // ---- Product configurations (synthetic) ----
  const CONFIGS = {
    pawn: { code: "PWN-GOLD-4M", product: "Pawn loan",
      product_parameters: { monthly_rate_pct: 1.5, day_count: "ACT/365", term_months: 4 },
      fees_and_charges: { appraisal_fee: 10 },
      business_rules: { max_ltv_pct: 70, min_interest_days: 30 } },
    lease: { code: "LSE-EQ-36", product: "Equipment lease (instalments in arrears)",
      product_parameters: { annual_rate_pct: 9, term_months: 36 },
      fees_and_charges: { documentation_fee: 150, monthly_service_fee: 12 },
      business_rules: { residual_value_pct: 10 } },
    scf: { code: "SCF-DIST-01", product: "Supply chain finance programme",
      product_parameters: { advance_rate_pct: 90, discount_rate_pct: 8, day_count: "ACT/360", max_tenor_days: 120 },
      fees_and_charges: { processing_fee_per_invoice: 25 },
      business_rules: { supplier_limit: 150000, programme_limit: 250000 } },
  };
  const DD = (date, supplier, invoice, amount, due) => ({ date, type: "drawdown", supplier, invoice, amount, due });
  const RP = (date, supplier, invoice) => ({ date, type: "repayment", supplier, invoice });
  const CASES = [
    { id: "PW1", product: "pawn", title: "Pledge on 31 Jan, redeemed after 43 days", input: { pledge_date: "2026-01-31", appraised_value: 2000, requested_principal: 1200, redeem_date: "2026-03-15" } },
    { id: "PW2", product: "pawn", title: "Request above the loan-to-value cap, redeemed after 10 days", input: { pledge_date: "2026-02-10", appraised_value: 2000, requested_principal: 1500, redeem_date: "2026-02-20" } },
    { id: "PW3", product: "pawn", title: "Pledge on 31 Oct, maturity in February, redeemed at maturity", input: { pledge_date: "2026-10-31", appraised_value: 3600, requested_principal: 2500, redeem_date: "2027-02-28" } },
    { id: "LS1", product: "lease", title: "36-month lease starting on 31 Jan", input: { cost: 30000, start_date: "2026-01-31" } },
    { id: "LS2", product: "lease", title: "Service fee raised from instalment 7 (parameter change mid-life)", input: { cost: 48000, start_date: "2026-03-15", parameter_change: { from_instalment: 7, monthly_service_fee: 15 } } },
    { id: "SC1", product: "scf", title: "Kovaro Parts draws three invoices on one day near its limit", input: { events: [
      DD("2026-04-01", "Kovaro Parts", "INV-9001", 100000, "2026-06-30"), DD("2026-04-08", "Kovaro Parts", "INV-9002", 50000, "2026-07-07"),
      DD("2026-04-15", "Kovaro Parts", "INV-9003", 20000, "2026-06-15"), DD("2026-04-15", "Kovaro Parts", "INV-9004", 10000, "2026-06-15"),
      DD("2026-04-15", "Kovaro Parts", "INV-9005", 12000, "2026-05-30"), DD("2026-04-20", "Tellimba Foods", "INV-9101", 40000, "2026-09-30"),
      RP("2026-06-30", "Kovaro Parts", "INV-9001"), DD("2026-07-01", "Kovaro Parts", "INV-9006", 60000, "2026-09-28")] } },
    { id: "SC2", product: "scf", title: "Two suppliers near the programme limit, tenor on the boundary", input: { events: [
      DD("2026-05-04", "Kovaro Parts", "INV-9201", 120000, "2026-08-31"), DD("2026-05-11", "Tellimba Foods", "INV-9301", 150000, "2026-09-08"),
      DD("2026-05-18", "Tellimba Foods", "INV-9302", 10000, "2026-07-17"), DD("2026-05-18", "Kovaro Parts", "INV-9202", 5000, "2026-07-17"),
      DD("2026-05-25", "Tellimba Foods", "INV-9303", 30000, "2026-09-23")] } },
  ];
  const COLS = {
    pawn: [["approved_principal", "Approved principal", "limit checks"], ["ltv_capped", "Capped by LTV", "limit checks"], ["net_disbursed", "Net disbursed", "fees"], ["maturity_date", "Maturity", "due dates"], ["charged_days", "Interest days", "interest"], ["interest", "Interest", "interest"], ["payoff", "Redemption amount", "balances"]],
    lease: [["n", "#", null], ["due_date", "Due", "due dates"], ["rent", "Rent", "balances"], ["interest", "Interest", "interest"], ["principal", "Principal", "balances"], ["fees", "Fees", "fees"], ["balance", "Balance after", "balances"]],
    scf: [["date", "Date", null], ["event", "Event", null], ["decision", "Decision", "limit checks"], ["advance", "Advance", "balances"], ["discount", "Discount", "interest"], ["fee", "Fee", "fees"], ["net", "Net to supplier", "balances"], ["supplier_out", "Supplier outstanding", "limit checks"], ["programme_out", "Programme outstanding", "limit checks"]],
  };
  const CATS = ["interest", "fees", "due dates", "limit checks", "balances"];

  // ---- Reference model: written from the configuration, independent of the API code below ----
  const MODEL = {
    pawn(c, x) {
      const P = c.product_parameters, F = c.fees_and_charges, B = c.business_rules;
      const cap = r2((x.appraised_value * B.max_ltv_pct) / 100), approved = Math.min(x.requested_principal, cap);
      const rawDays = P.day_count === "30/360" ? days360(x.pledge_date, x.redeem_date) : actDays(x.pledge_date, x.redeem_date);
      const days = Math.max(rawDays, B.min_interest_days), basis = P.day_count === "30/360" ? 360 : 365;
      const interest = r2((approved * P.monthly_rate_pct * 12 * days) / (100 * basis));
      return [{ approved_principal: approved, ltv_capped: x.requested_principal > cap, net_disbursed: r2(approved - F.appraisal_fee), maturity_date: addMonths(x.pledge_date, P.term_months), charged_days: days, interest, payoff: r2(approved + interest) }];
    },
    lease(c, x) {
      const P = c.product_parameters, F = c.fees_and_charges, B = c.business_rules, n = P.term_months, i = P.annual_rate_pct / 1200;
      const fv = r2((x.cost * B.residual_value_pct) / 100);
      const rent = r2(((x.cost - fv / Math.pow(1 + i, n)) * i) / (1 - Math.pow(1 + i, -n)));
      const ch = x.parameter_change; let bal = x.cost; const rows = [];
      for (let k = 1; k <= n; k++) {
        const int = r2(bal * i); const prin = k === n ? r2(bal - fv) : r2(rent - int); bal = r2(bal - prin);
        const svc = ch && k >= ch.from_instalment ? ch.monthly_service_fee : F.monthly_service_fee;
        rows.push({ n: k, due_date: addMonths(x.start_date, k), rent: r2(int + prin), interest: int, principal: prin, fees: r2((k === 1 ? F.documentation_fee : 0) + svc), balance: bal });
      }
      return rows;
    },
    scf(c, x) {
      const P = c.product_parameters, F = c.fees_and_charges, B = c.business_rules; const live = {}, sup = {}; let prog = 0;
      return x.events.map((e) => {
        const row = { date: e.date, event: `${e.type} ${e.invoice} (${e.supplier})`, decision: "", advance: 0, discount: 0, fee: 0, net: 0 };
        if (e.type === "repayment") { const a = live[e.invoice] || 0; delete live[e.invoice]; sup[e.supplier] = r2((sup[e.supplier] || 0) - a); prog = r2(prog - a); row.decision = a ? "settled" : "unknown invoice"; }
        else {
          const tenor = actDays(e.date, e.due), adv = r2((e.amount * P.advance_rate_pct) / 100), s0 = sup[e.supplier] || 0;
          if (tenor > P.max_tenor_days) row.decision = `rejected: tenor ${tenor} d > ${P.max_tenor_days}`;
          else if (s0 + adv > B.supplier_limit) row.decision = "rejected: supplier limit";
          else if (prog + adv > B.programme_limit) row.decision = "rejected: programme limit";
          else {
            const disc = r2((adv * P.discount_rate_pct * tenor) / (100 * (P.day_count === "ACT/365" ? 365 : 360)));
            Object.assign(row, { decision: "approved", advance: adv, discount: disc, fee: F.processing_fee_per_invoice, net: r2(adv - disc - F.processing_fee_per_invoice) });
            live[e.invoice] = adv; sup[e.supplier] = r2(s0 + adv); prog = r2(prog + adv);
          }
        }
        row.supplier_out = sup[e.supplier] || 0; row.programme_out = prog; return row;
      });
    },
  };

  // ---- Two simulated releases of the lending API (synthetic). Each answers POST requests with JSON. ----
  const RELEASES = {
    "Release 4.2 (synthetic)": { eomOverflow: true, sameDaySnapshot: true },
    "Release 4.3 (synthetic)": { interestAlways360: true, oneOffFeeOnChange: true },
  };
  const ENDPOINT = { pawn: "POST /v1/pawn/tickets:quote", lease: "POST /v1/lease/contracts:schedule", scf: "POST /v1/scf/programmes/SCF-DIST-01/drawdowns:simulate" };
  function api(bugs, product, cfg, body) {
    // Month arithmetic as a date library would do it; 4.2 lets Date roll 31 Feb over into March.
    const plusMonths = (s, n) => { if (!bugs.eomOverflow) return addMonths(s, n); const d = new Date(s + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return iso(d.getTime()); };
    const P = cfg.product_parameters, F = cfg.fees_and_charges, B = cfg.business_rules;
    if (product === "pawn") {
      const limit = Math.round(body.appraised_value * B.max_ltv_pct) / 100; const principal = body.requested_principal <= limit ? body.requested_principal : limit;
      const use360 = bugs.interestAlways360 || P.day_count === "30/360";
      const d = Math.max(use360 ? days360(body.pledge_date, body.redeem_date) : actDays(body.pledge_date, body.redeem_date), B.min_interest_days);
      const dailyRate = (P.monthly_rate_pct / 100) * 12 / (use360 ? 360 : 365); const interest = Math.round(principal * dailyRate * d * 100) / 100;
      return { ticket: { approved_principal: principal, ltv_capped: principal < body.requested_principal, net_disbursed: Math.round((principal - F.appraisal_fee) * 100) / 100, maturity_date: plusMonths(body.pledge_date, P.term_months) }, redemption: { charged_days: d, interest, payoff: Math.round((principal + interest) * 100) / 100 } };
    }
    if (product === "lease") {
      const n = P.term_months, rate = P.annual_rate_pct / 100 / 12, residual = Math.round(body.cost * B.residual_value_pct) / 100;
      const df = Math.pow(1 + rate, -n); const rent = Math.round(((body.cost - residual * df) * rate / (1 - df)) * 100) / 100;
      let open = body.cost, svc = F.monthly_service_fee; const lines = [];
      for (let k = 1; k <= n; k++) {
        let fee = 0;
        if (body.parameter_change && k === body.parameter_change.from_instalment) { svc = body.parameter_change.monthly_service_fee; if (bugs.oneOffFeeOnChange) fee += F.documentation_fee; } // 4.3 re-runs the fee setup on change
        if (k === 1) fee += F.documentation_fee;
        const interest = Math.round(open * rate * 100) / 100; const principal = k === n ? Math.round((open - residual) * 100) / 100 : Math.round((rent - interest) * 100) / 100;
        open = Math.round((open - principal) * 100) / 100;
        lines.push({ instalment: k, due_date: plusMonths(body.start_date, k), rent: Math.round((interest + principal) * 100) / 100, interest, principal, fees: Math.round((fee + svc) * 100) / 100, closing_balance: open });
      }
      return { schedule: lines };
    }
    // scf
    const outBySupplier = {}, advances = {}; let programme = 0, snapDate = null, snapSup = {}, snapProg = 0; const results = [];
    for (const e of body.events) {
      if (bugs.sameDaySnapshot && e.date !== snapDate) { snapDate = e.date; snapSup = { ...outBySupplier }; snapProg = programme; } // 4.2 checks against the start-of-day snapshot
      const supNow = bugs.sameDaySnapshot ? snapSup[e.supplier] || 0 : outBySupplier[e.supplier] || 0, progNow = bugs.sameDaySnapshot ? snapProg : programme;
      if (e.type === "repayment") { const a = advances[e.invoice] || 0; delete advances[e.invoice]; outBySupplier[e.supplier] = Math.round(((outBySupplier[e.supplier] || 0) - a) * 100) / 100; programme = Math.round((programme - a) * 100) / 100; results.push({ invoice: e.invoice, status: a ? "settled" : "unknown invoice", supplier_outstanding: outBySupplier[e.supplier], programme_outstanding: programme }); continue; }
      const tenor = actDays(e.date, e.due), advance = Math.round(e.amount * P.advance_rate_pct) / 100;
      let status = "approved";
      if (tenor > P.max_tenor_days) status = `rejected: tenor ${tenor} d > ${P.max_tenor_days}`;
      else if (supNow + advance > B.supplier_limit) status = "rejected: supplier limit";
      else if (progNow + advance > B.programme_limit) status = "rejected: programme limit";
      const res = { invoice: e.invoice, status, advance: 0, discount: 0, fee: 0, net: 0 };
      if (status === "approved") {
        const discount = Math.round(advance * (P.discount_rate_pct / 100) * tenor / (P.day_count === "ACT/365" ? 365 : 360) * 100) / 100;
        Object.assign(res, { advance, discount, fee: F.processing_fee_per_invoice, net: Math.round((advance - discount - F.processing_fee_per_invoice) * 100) / 100 });
        advances[e.invoice] = advance; outBySupplier[e.supplier] = Math.round(((outBySupplier[e.supplier] || 0) + advance) * 100) / 100; programme = Math.round((programme + advance) * 100) / 100;
      }
      res.supplier_outstanding = outBySupplier[e.supplier] || 0; res.programme_outstanding = programme; results.push(res);
    }
    return { results };
  }
  // The test script's adapter: turns each API response into the same rows the reference model produces.
  function apiRows(product, resp, input) {
    if (product === "pawn") return [{ ...resp.ticket, ...resp.redemption }];
    if (product === "lease") return resp.schedule.map((l) => ({ n: l.instalment, due_date: l.due_date, rent: l.rent, interest: l.interest, principal: l.principal, fees: l.fees, balance: l.closing_balance }));
    return resp.results.map((r, k) => { const e = input.events[k]; return { date: e.date, event: `${e.type} ${e.invoice} (${e.supplier})`, decision: r.status, advance: r.advance || 0, discount: r.discount || 0, fee: r.fee || 0, net: r.net || 0, supplier_out: r.supplier_outstanding, programme_out: r.programme_outstanding }; });
  }

  // ---- Compare ----
  const same = (a, b) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 0.005 : String(a) === String(b));
  function runCase(cs, configs, bugs) {
    const cfg = configs[cs.product]; const exp = MODEL[cs.product](cfg, cs.input);
    const body = { product_code: cfg.code, ...cs.input }; const resp = api(bugs, cs.product, cfg, body); const got = apiRows(cs.product, resp, cs.input);
    const diffs = [];
    exp.forEach((row, k) => COLS[cs.product].forEach(([key, label, cat]) => { if (!cat) return; const g = got[k] ? got[k][key] : undefined; if (!same(row[key], g)) diffs.push({ row: k, key, label, cat, exp: row[key], got: g }); }));
    if (got.length !== exp.length) diffs.push({ row: -1, key: "rows", label: "Row count", cat: "balances", exp: exp.length, got: got.length });
    return { cs, exp, got, diffs, request: { endpoint: ENDPOINT[cs.product], body }, resp };
  }
  function runRelease(name, configs) { return CASES.map((cs) => runCase(cs, configs, RELEASES[name])); }

  // ---- UI ----
  const $ = (id) => document.getElementById(id);
  function boot() {
    const configs = JSON.parse(JSON.stringify(CONFIGS)); const names = Object.keys(RELEASES);
    let rel = names[1], caseId = "PW1", res = {};
    const fmtv = (v) => (typeof v === "number" ? money(v) : typeof v === "boolean" ? (v ? "yes" : "no") : v === undefined ? "(none)" : v);
    function render() {
      names.forEach((n) => (res[n] = runRelease(n, configs)));
      const cur = res[rel], base = rel !== names[0] ? res[names[0]] : null;
      $("nf-rel").innerHTML = names.map((n) => `<button class="${n === rel ? "on" : ""}">${esc(n)}</button>`).join("");
      [...$("nf-rel").children].forEach((b) => (b.onclick = () => { rel = b.textContent; render(); }));
      const pass = cur.filter((r) => !r.diffs.length).length;
      const byCat = Object.fromEntries(CATS.map((c) => [c, cur.reduce((a, r) => a + r.diffs.filter((d) => d.cat === c).length, 0)]));
      const fixed = base ? cur.filter((r, k) => !r.diffs.length && base[k].diffs.length).length : 0, broke = base ? cur.filter((r, k) => r.diffs.length && !base[k].diffs.length) : [];
      $("nf-stats").innerHTML = `<div class="card"><div class="label">Cases matching the model</div><div class="stat">${pass}/${cur.length}</div><div class="note">${cur.reduce((a, r) => a + r.diffs.length, 0)} values differ in total</div></div>
        <div class="card"><div class="label">Differing values by category</div>${CATS.map((c) => `<div class="row small" style="justify-content:space-between"><span>${c}</span><span class="mono" style="color:${byCat[c] ? "var(--bad)" : "var(--good)"}">${byCat[c]}</span></div>`).join("")}</div>
        <div class="card"><div class="label">${base ? "Against " + esc(names[0]) : "Baseline release"}</div>${base ? `<div class="stat" style="color:${broke.length ? "var(--bad)" : "var(--good)"}">${broke.length} newly broken</div><div class="note">${fixed} case${fixed === 1 ? "" : "s"} fixed${broke.length ? " · broken: " + broke.map((r) => r.cs.id).join(", ") : ""}</div>` : `<div class="note">Pick ${esc(names[1])} to see what it fixed and what it broke.</div>`}</div>`;
      $("nf-matrix").innerHTML = `<table><tr><th>Case</th>${CATS.map((c) => `<th>${c}</th>`).join("")}${base ? "<th>vs 4.2</th>" : ""}</tr>${cur.map((r, k) => `<tr class="nf-row${r.cs.id === caseId ? " on" : ""}" data-id="${r.cs.id}"><td><span class="mono">${r.cs.id}</span> <span class="small">${esc(CONFIGS[r.cs.product].product)}: ${esc(r.cs.title)}</span></td>${CATS.map((c) => { const n = r.diffs.filter((d) => d.cat === c).length; return `<td>${n ? `<span class="pill bad">${n}</span>` : '<span class="pill good">ok</span>'}</td>`; }).join("")}${base ? `<td>${r.diffs.length && !base[k].diffs.length ? '<span class="pill bad">newly broken</span>' : !r.diffs.length && base[k].diffs.length ? '<span class="pill good">fixed</span>' : ""}</td>` : ""}</tr>`).join("")}</table>`;
      document.querySelectorAll("#nf-matrix .nf-row").forEach((tr) => (tr.onclick = () => { caseId = tr.dataset.id; loadCfg(); render(); }));
      const r = cur.find((x) => x.cs.id === caseId), cols = COLS[r.cs.product];
      $("nf-code").textContent = `${configs[r.cs.product].code} (${configs[r.cs.product].product})`;
      const shown = r.cs.product === "lease" ? r.exp.map((_, k) => k).filter((k) => k < 2 || k === r.exp.length - 1 || r.diffs.some((d) => d.row === k)) : r.exp.map((_, k) => k);
      const respShow = r.cs.product === "lease" ? { schedule: shown.map((k) => r.resp.schedule[k]).filter(Boolean), note: `${shown.length} of ${r.resp.schedule.length} instalments shown` } : r.resp;
      $("nf-api").textContent = `${r.request.endpoint}\n${JSON.stringify(r.request.body, null, 1)}\n\n200 OK\n${JSON.stringify(respShow, null, 1)}`;
      $("nf-dlabel").textContent = `${r.cs.id}: reference model vs ${rel}${r.cs.product === "lease" ? ` (instalments 1, 2, the last one and every instalment with a difference; ${shown.length} of ${r.exp.length})` : ""}`;
      $("nf-detail").innerHTML = `<div class="tablewrap"><table><tr>${cols.map(([, label]) => `<th>${esc(label)}</th>`).join("")}</tr>${shown.map((k) => `<tr>${cols.map(([key, , cat]) => { const e = r.exp[k][key], g = r.got[k] ? r.got[k][key] : undefined; const bad = cat && !same(e, g);
        return `<td class="${cat && key !== "decision" && key !== "maturity_date" && key !== "due_date" ? "mono" : "small"}">${bad ? `<span class="diff-del">${esc(fmtv(g))}</span><br><span class="diff-add">${esc(fmtv(e))}</span>` : esc(fmtv(cat ? e : r.exp[k][key]))}</td>`; }).join("")}</tr>`).join("")}</table></div>
        <p class="note small">${r.diffs.length ? `<span class="diff-del">struck</span> is what the API returned, <span class="diff-add">green</span> is the reference model. ${r.diffs.length} value${r.diffs.length === 1 ? "" : "s"} differ.` : '<span class="pill good">match</span> Every compared value matches the reference model.'}</p>`;
    }
    function loadCfg() { const p = CASES.find((c) => c.id === caseId).product; const { product_parameters, fees_and_charges, business_rules } = configs[p]; $("nf-cfg").value = JSON.stringify({ product_parameters, fees_and_charges, business_rules }, null, 1); $("nf-msg").textContent = ""; }
    $("nf-run").onclick = () => { const p = CASES.find((c) => c.id === caseId).product; try { const v = JSON.parse($("nf-cfg").value); ["product_parameters", "fees_and_charges", "business_rules"].forEach((k) => { if (typeof v[k] !== "object") throw new Error("missing " + k); }); Object.assign(configs[p], v); $("nf-msg").textContent = "Re-ran every release and the model."; } catch (e) { $("nf-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; } render(); };
    $("nf-reset").onclick = () => { const p = CASES.find((c) => c.id === caseId).product; configs[p] = JSON.parse(JSON.stringify(CONFIGS[p])); loadCfg(); render(); };
    loadCfg(); render();
  }
  window.addEventListener("DOMContentLoaded", boot);
})();
