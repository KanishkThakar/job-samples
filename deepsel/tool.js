/* Estimate to invoice consistency test set (demo). Eight invented field service jobs, each with an approved estimate,
   the visits that followed and the payments taken, with hard cases planted on purpose: a part added on site, a service
   plan discount that applies to labour only, a card deposit with the balance paid by bank transfer, a job rescheduled
   across a price book update, a job whose two visits fall either side of a tax rate change, a plan job with a part
   added on site, and plain jobs that should bill simply. Each job is marked by hand with the right invoice lines,
   total and amount due in exact cents. Every billing release is a set of behaviours that builds the invoice; the
   script reports wrong totals, missing lines, wrong prices and mismatched payments. Customers, jobs, price books,
   plan terms and tax rules are invented placeholders, not tax advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const D = (s) => Math.round(Number(s) * 100); // dollars written in the data -> cents
  const rnd = (a, b, c) => Math.floor((2 * a * b + c) / (2 * c)); // half-up of a*b/c for a, b >= 0 (all values here stay far below 2^53)

  // Two price books (invented). Book B takes effect on 2026-12-01. kind: labour, part (taxable) or fee.
  const BOOK_B_FROM = "2026-12-01";
  const ITEMS = {
    DIAG: { name: "Diagnostic visit", kind: "fee", unit: "each", A: D("79"), B: D("84") },
    TRIP: { name: "Trip charge", kind: "fee", unit: "each", A: D("45"), B: D("49") },
    LAB: { name: "Technician labour", kind: "labour", unit: "hour", A: D("118"), B: D("124") },
    CAP: { name: "Run capacitor 45/5 uF", kind: "part", unit: "each", A: D("64"), B: D("68.50") },
    CONT: { name: "Contactor 30 A", kind: "part", unit: "each", A: D("52"), B: D("55") },
    FILT: { name: "Pleated filter 16x25x4", kind: "part", unit: "each", A: D("38.50"), B: D("41") },
    PUMP: { name: "Condensate pump", kind: "part", unit: "each", A: D("189"), B: D("199") },
    ANOD: { name: "Water heater anode rod", kind: "part", unit: "each", A: D("46"), B: D("48.75") },
    VALV: { name: "Ball valve 3/4 in", kind: "part", unit: "each", A: D("27.50"), B: D("29") },
  };
  // Placeholder rules: parts taxed at the rate in force on the visit date; labour and fees untaxed.
  const TAX = [{ from: "2026-01-01", bp: 700 }, { from: "2026-12-01", bp: 750 }];
  const PLAN = { name: "Kestrow Care", bp: 1500 }; // 15% off labour lines for members
  const bookOn = (date) => (date >= BOOK_B_FROM ? "B" : "A");
  const rateOn = (date) => TAX.filter((t) => t.from <= date).pop().bp;

  // qty is in hundredths (150 = 1.50). est: lines on the approved estimate, each with the visit that delivered it.
  // add: lines the technician added on site. pay: payment events as the payment processor reported them.
  const E = (code, qty, visit) => ({ code, qty, visit: visit || 1 });
  const JOBS = [
    { id: "J1", job: "9411", trap: "part added on site", customer: "Odile Brennock", title: "AC not cooling, diagnose and repair", member: false,
      estDate: "2026-11-10", visits: ["2026-11-12"], invDate: "2026-11-12", est: [E("DIAG", 100), E("LAB", 150)], add: [E("CAP", 100)], pay: [],
      gold: { lines: [["DIAG", 100, 7900], ["LAB", 150, 11800], ["CAP", 100, 6400]], discount: 0, tax: [[700, 448]], total: 32448, paid: 0, due: 32448 } },
    { id: "J2", job: "9412", trap: "plan discount on labour only", customer: "Tamsin Quarrell", title: "Spring tune-up and contactor swap", member: true,
      estDate: "2026-11-03", visits: ["2026-11-05"], invDate: "2026-11-05", est: [E("LAB", 200), E("CONT", 100), E("FILT", 100)], add: [], pay: [],
      gold: { lines: [["LAB", 200, 11800], ["CONT", 100, 5200], ["FILT", 100, 3850]], discount: 3540, tax: [[700, 634]], total: 29744, paid: 0, due: 29744 } },
    { id: "J3", job: "9413", trap: "card deposit, bank balance", customer: "Ferris Ladbrook", title: "Replace condensate pump", member: false,
      estDate: "2026-11-16", visits: ["2026-11-19"], invDate: "2026-11-19", est: [E("PUMP", 100), E("LAB", 250)], add: [],
      pay: [{ id: "pay_90031", method: "card", stage: "estimate deposit", status: "succeeded", date: "2026-11-16", amt: D("150") },
        { id: "pay_90032", method: "bank", stage: "invoice", status: "pending", date: "2026-11-20", amt: D("347.23") },
        { id: "pay_90032", method: "bank", stage: "invoice", status: "succeeded", date: "2026-11-24", amt: D("347.23") }],
      gold: { lines: [["PUMP", 100, 18900], ["LAB", 250, 11800]], discount: 0, tax: [[700, 1323]], total: 49723, paid: 49723, due: 0 } },
    { id: "J4", job: "9414", trap: "rescheduled across a price book update", customer: "Imelda Varrow", title: "Furnace check, rescheduled from November", member: false,
      estDate: "2026-11-24", visits: ["2026-12-03"], invDate: "2026-12-03", est: [E("DIAG", 100), E("LAB", 200), E("FILT", 100)], add: [E("VALV", 100)], pay: [],
      gold: { lines: [["DIAG", 100, 7900], ["LAB", 200, 11800], ["FILT", 100, 3850], ["VALV", 100, 2900]], discount: 0, tax: [[750, 506]], total: 38756, paid: 0, due: 38756 } },
    { id: "J5", job: "9415", trap: "two visits across a tax rate change", customer: "Caspian Holloway", title: "Condenser repair over two visits", member: false,
      estDate: "2026-11-20", visits: ["2026-11-28", "2026-12-02"], invDate: "2026-12-02", est: [E("LAB", 300, 1), E("CAP", 100, 1), E("CONT", 100, 2), E("FILT", 100, 2)], add: [], pay: [],
      gold: { lines: [["LAB", 300, 11800], ["CAP", 100, 6400], ["CONT", 100, 5200], ["FILT", 100, 3850]], discount: 0, tax: [[700, 448], [750, 679]], total: 51977, paid: 0, due: 51977 } },
    { id: "J6", job: "9416", trap: "plain job", customer: "Wren Abernathy-Coles", title: "Thermostat call, no fault found", member: false,
      estDate: "2026-11-06", visits: ["2026-11-06"], invDate: "2026-11-06", est: [E("DIAG", 100), E("LAB", 100)], add: [],
      pay: [{ id: "pay_90061", method: "card", stage: "invoice", status: "succeeded", date: "2026-11-06", amt: D("197") }],
      gold: { lines: [["DIAG", 100, 7900], ["LAB", 100, 11800]], discount: 0, tax: [], total: 19700, paid: 19700, due: 0 } },
    { id: "J7", job: "9417", trap: "plain job", customer: "Hollis Penhallow", title: "Water heater anode replacement", member: false,
      estDate: "2026-11-09", visits: ["2026-11-09"], invDate: "2026-11-09", est: [E("TRIP", 100), E("ANOD", 100), E("LAB", 125)], add: [], pay: [],
      gold: { lines: [["TRIP", 100, 4500], ["ANOD", 100, 4600], ["LAB", 125, 11800]], discount: 0, tax: [[700, 322]], total: 24172, paid: 0, due: 24172 } },
    { id: "J8", job: "9418", trap: "plan job with a part added on site", customer: "Marisol Tregarth", title: "Plan visit, filter and capacitor", member: true,
      estDate: "2026-11-13", visits: ["2026-11-14"], invDate: "2026-11-14", est: [E("LAB", 200), E("FILT", 100)], add: [E("CAP", 100)], pay: [],
      gold: { lines: [["LAB", 200, 11800], ["FILT", 100, 3850], ["CAP", 100, 6400]], discount: 3540, tax: [[700, 718]], total: 31028, paid: 0, due: 31028 } },
  ];

  // Releases as behaviours. Custom starts from Billing v2 so its remaining mistakes can be fixed by hand.
  const VERSIONS = {
    "Billing v1": { lines: "estimate", price: "invoice", discount: "labour", tax: "invoice", payments: "invoiceOnly" },
    "Billing v2": { lines: "job", price: "estimate", discount: "subtotal", tax: "visit", payments: "everyEvent" },
  };
  const OPTIONS = {
    lines: [["estimate", "lines from the approved estimate only"], ["job", "estimate lines plus parts added on site"]],
    price: [["invoice", "every line at the price book on the invoice date"], ["estimateAll", "every line at the estimate's price book"], ["estimate", "estimate lines at the approved price, added lines at the visit's price book"]],
    discount: [["subtotal", "plan discount on the whole subtotal"], ["labour", "plan discount on labour lines only"]],
    tax: [["invoice", "tax rate on the invoice date"], ["visit", "tax rate on each visit date"]],
    payments: [["invoiceOnly", "count payments taken on the invoice only"], ["everyEvent", "count every payment event"], ["dedupe", "one count per payment id, latest status, deposits carried over"]],
  };
  const LABEL = { lines: "Invoice lines", price: "Prices", discount: "Service plan discount", tax: "Tax rate", payments: "Payments" };
  let custom = Object.assign({}, VERSIONS["Billing v2"]);

  // The billing engine: estimate + job record + payments -> invoice.
  function bill(j, cfg) {
    const visitDate = (v) => j.visits[v - 1];
    const src = j.est.map((l) => Object.assign({ fromEst: true }, l)).concat(cfg.lines === "job" ? j.add.map((l) => Object.assign({ fromEst: false }, l)) : []);
    const lines = src.map((l) => {
      const it = ITEMS[l.code], book = cfg.price === "invoice" ? bookOn(j.invDate) : cfg.price === "estimateAll" || l.fromEst ? bookOn(j.estDate) : bookOn(visitDate(l.visit));
      const unit = it[book];
      return { code: l.code, name: it.name, kind: it.kind, qty: l.qty, unit, total: rnd(unit, l.qty, 100), book, date: visitDate(l.visit), added: !l.fromEst };
    });
    const subtotal = lines.reduce((t, l) => t + l.total, 0), labour = lines.filter((l) => l.kind === "labour").reduce((t, l) => t + l.total, 0);
    const discount = j.member ? rnd(cfg.discount === "labour" ? labour : subtotal, PLAN.bp, 10000) : 0;
    const groups = new Map();
    lines.filter((l) => l.kind === "part").forEach((l) => { const bp = rateOn(cfg.tax === "invoice" ? j.invDate : l.date); groups.set(bp, (groups.get(bp) || 0) + l.total); });
    const tax = [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([bp, base]) => ({ bp, base, amt: rnd(base, bp, 10000) }));
    const total = subtotal - discount + tax.reduce((t, x) => t + x.amt, 0);
    let counted;
    if (cfg.payments === "everyEvent") counted = j.pay.slice();
    else {
      const last = new Map(); j.pay.forEach((p) => last.set(p.id, p));
      counted = [...last.values()].filter((p) => p.status === "succeeded" && (cfg.payments === "dedupe" || p.stage === "invoice"));
    }
    const paid = counted.reduce((t, p) => t + p.amt, 0);
    return { lines, subtotal, labour, discount, discBase: cfg.discount === "labour" ? "labour" : "the subtotal", tax, total, counted, paid, due: total - paid };
  }

  function runAll(cfg) {
    const res = JOBS.map((j) => {
      const inv = bill(j, cfg), g = j.gold, have = new Map(inv.lines.map((l) => [l.code, l]));
      const missing = g.lines.filter(([c]) => !have.has(c)).map(([c]) => c);
      const extra = inv.lines.filter((l) => !g.lines.some(([c]) => c === l.code)).map((l) => l.code);
      const wrongPrice = g.lines.filter(([c, q, u]) => have.has(c) && (have.get(c).unit !== u || have.get(c).qty !== q)).map(([c]) => c);
      const gTax = g.tax.reduce((t, x) => t + x[1], 0), taxAmt = inv.tax.reduce((t, x) => t + x.amt, 0);
      const wrongTotal = inv.total !== g.total, wrongPay = inv.paid !== g.paid, wrongDue = inv.due !== g.due;
      const wrongDiscount = inv.discount !== g.discount, wrongTax = taxAmt !== gTax || JSON.stringify(inv.tax.map((x) => [x.bp, x.amt])) !== JSON.stringify(g.tax);
      return { j, inv, missing, extra, wrongPrice, wrongTotal, wrongPay, wrongDiscount, wrongTax, ok: !missing.length && !extra.length && !wrongPrice.length && !wrongTotal && !wrongPay && !wrongDue && !wrongDiscount && !wrongTax };
    });
    const n = (f) => res.filter(f).length;
    return { res, wrongTotal: n((x) => x.wrongTotal), missing: res.reduce((t, x) => t + x.missing.length, 0), wrongPrice: res.reduce((t, x) => t + x.wrongPrice.length, 0), wrongPay: n((x) => x.wrongPay), passed: n((x) => x.ok),
      totalGap: res.reduce((t, x) => t + Math.abs(x.inv.total - x.j.gold.total), 0) };
  }

  // Rendering.
  let ver = "Billing v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const usd = (c) => (c < 0 ? "-$" : "$") + (Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const qty = (q) => (q % 100 === 0 ? String(q / 100) : (q / 100).toFixed(2).replace(/0$/, ""));
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = (s) => `${MON[Number(s.slice(5, 7)) - 1]} ${Number(s.slice(8, 10))}, ${s.slice(0, 4)}`;
  const pctBp = (bp) => (bp / 100).toFixed(2) + "%";
  function invoiceHtml(j, inv, g) {
    const gl = new Map(g.lines.map(([c, q, u]) => [c, { q, u }]));
    const rows = inv.lines.map((l) => { const e = gl.get(l.code), bad = !e || e.u !== l.unit || e.q !== l.qty;
      return `<tr${bad ? ' style="background:#fff3f1;color:#15171d"' : ""}><td>${esc(l.name)}${l.added ? ' <span class="pill info">added on site</span>' : ""}<div class="note small">${l.code} · price book ${l.book}${bad && e ? ` · expected ${usd(e.u)}` : ""}${!e ? " · not expected" : ""}</div></td><td class="mono">${qty(l.qty)}</td><td class="mono">${usd(l.unit)}</td><td class="mono" style="text-align:right">${usd(l.total)}</td></tr>`; }).join("")
      + g.lines.filter(([c]) => !inv.lines.some((l) => l.code === c)).map(([c, q, u]) => `<tr style="background:#fff3f1;color:#15171d"><td><span class="diff-del">${esc(ITEMS[c].name)}</span> <span class="pill bad">missing line</span></td><td class="mono">${qty(q)}</td><td class="mono">${usd(u)}</td><td class="mono" style="text-align:right">${usd(rnd(u, q, 100))}</td></tr>`).join("");
    const sumRow = (l, v, want, strong) => `<tr><td colspan="3" style="text-align:right">${strong ? "<b>" + l + "</b>" : l}</td><td class="mono" style="text-align:right">${strong ? "<b>" + v + "</b>" : v}${want !== null ? ` <div class="small" style="color:var(--bad)">expected ${want}</div>` : ""}</td></tr>`;
    const gTax = new Map(g.tax), taxRows = inv.tax.map((t) => sumRow(`Tax ${pctBp(t.bp)} on parts of ${usd(t.base)}`, usd(t.amt), gTax.get(t.bp) === t.amt ? null : gTax.has(t.bp) ? usd(gTax.get(t.bp)) : "no tax at this rate")).join("")
      + g.tax.filter(([bp]) => !inv.tax.some((t) => t.bp === bp)).map(([bp, a]) => sumRow(`Tax ${pctBp(bp)}`, usd(0), usd(a))).join("");
    return `<div class="tablewrap"><table><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th style="text-align:right">Total</th></tr></thead><tbody>${rows}
      ${sumRow("Subtotal", usd(inv.subtotal), null)}${j.member ? sumRow(`${PLAN.name} plan, 15% off ${inv.discBase}`, "-" + usd(inv.discount), inv.discount === g.discount ? null : "-" + usd(g.discount)) : ""}
      ${taxRows}${sumRow("Total due", usd(inv.total), inv.total === g.total ? null : usd(g.total), true)}
      ${sumRow(`Payments counted (${inv.counted.length})`, "-" + usd(inv.paid), inv.paid === g.paid ? null : "-" + usd(g.paid))}${sumRow("Amount due", usd(inv.due), inv.due === g.due ? null : usd(g.due), true)}</tbody></table></div>`;
  }
  function render() {
    $("dpq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("dpq-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(cfgOf(ver)), B = runAll(VERSIONS["Billing v1"]), N = JOBS.length;
    const stat = (v, l, of) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}${of ? `<small> / ${of}</small>` : ""}</div><div class="small note">${l}</div></div>`;
    $("dpq-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${R.passed === N ? "good" : "warn"})">${R.passed}<small> / ${N}</small></div><div class="small note">invoices exactly right</div></div>`
      + stat(R.wrongTotal, `wrong totals <span class="mono">(off by ${usd(R.totalGap)} in all)</span>`, N) + stat(R.missing, R.missing === 1 ? "missing line" : "missing lines") + stat(R.wrongPrice, R.wrongPrice === 1 ? "line at the wrong price" : "lines at the wrong price") + stat(R.wrongPay, "mismatched payments", N);
    if (ver === "Billing v1") $("dpq-reg").textContent = "Billing v1 is the baseline. An invoice passes when every line, price, discount, tax amount, total, payment and amount due matches the hand-marked invoice to the cent.";
    else {
      const fixed = R.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.j.id), broke = R.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.j.id);
      $("dpq-reg").innerHTML = `Against Billing v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(JOBS.map((j) => j.trap))];
    $("dpq-traps").innerHTML = `<div class="label">Jobs passed, by planted case</div>` + traps.map((t) => {
      const xs = R.res.filter((x) => x.j.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:250px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("dpq-list").innerHTML = R.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const j = x.j, inv = x.inv;
      const pills = [x.missing.length ? '<span class="pill bad">missing line</span>' : "", x.wrongPrice.length ? '<span class="pill bad">wrong price</span>' : "", x.wrongDiscount ? '<span class="pill warn">wrong discount</span>' : "", x.wrongTax ? '<span class="pill warn">wrong tax</span>' : "",
        x.wrongTotal ? '<span class="pill bad">wrong total</span>' : "", x.wrongPay ? '<span class="pill bad">mismatched payments</span>' : "", x.ok ? '<span class="pill good">pass</span>' : ""].join(" ");
      const estRows = j.est.map((l) => `<li>${esc(ITEMS[l.code].name)} × ${qty(l.qty)} at ${usd(ITEMS[l.code][bookOn(j.estDate)])}${j.visits.length > 1 ? ` (visit ${l.visit})` : ""}</li>`).join("");
      const addRows = j.add.length ? j.add.map((l) => `<li>${esc(ITEMS[l.code].name)} × ${qty(l.qty)}, added on ${day(j.visits[l.visit - 1])}</li>`).join("") : "<li>none</li>";
      const payRows = j.pay.length ? j.pay.map((p) => `<li class="mono">${p.id} · ${p.method} · ${p.stage} · ${p.status} · ${day(p.date)} · ${usd(p.amt)}</li>`).join("") : "<li>none yet</li>";
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${j.id} · Job #${j.job} · ${esc(j.title)}</b><span><span class="pill info">${j.trap}</span> ${pills}</span></div>
        <div class="meta">${esc(j.customer)}${j.member ? ` · ${PLAN.name} member` : ""} · estimate approved ${day(j.estDate)} (price book ${bookOn(j.estDate)}) · visits ${j.visits.map(day).join(" and ")} · invoice ${day(j.invDate)}</div>
        <div class="grid2" style="margin-top:8px"><div class="small"><div class="label">Approved estimate</div><ul style="margin:0 0 6px;padding-left:18px">${estRows}</ul>
          <div class="label">Added by the technician on site</div><ul style="margin:0 0 6px;padding-left:18px">${addRows}</ul>
          <div class="label">Payment events</div><ul style="margin:0;padding-left:18px">${payRows}</ul></div>
          <div><div class="label">Invoice built by ${esc(ver)}</div>${invoiceHtml(j, inv, j.gold)}</div></div></div>`;
    }).join("") || '<p class="note">Every invoice passes for this release.</p>';
  }
  function renderStatic() {
    $("dpq-custom").innerHTML = `<div class="label">Build your own billing release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="dpq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("dpq-book").innerHTML = `<div class="label">Price books and placeholder rules</div><div class="tablewrap"><table><thead><tr><th>Item</th><th>Book A</th><th>Book B (from ${day(BOOK_B_FROM)})</th></tr></thead><tbody>${Object.entries(ITEMS).map(([c, it]) => `<tr><td>${esc(it.name)} <span class="note small">${c} · ${it.kind}, per ${it.unit}</span></td><td class="mono">${usd(it.A)}</td><td class="mono">${usd(it.B)}</td></tr>`).join("")}</tbody></table></div>
      <ul class="small" style="margin:8px 0 0;padding-left:18px"><li>Approved estimate lines keep their estimate price; parts added on site use the price book on the visit date.</li><li>${PLAN.name} members get 15% off labour lines only.</li><li>Parts are taxed at ${TAX.map((t) => `${pctBp(t.bp)} from ${day(t.from)}`).join(", ")}, by visit date; labour and fees are not taxed. Each rate group is rounded half up to the cent.</li><li>A payment counts once per payment id, at its latest status; an estimate deposit carries to the invoice.</li></ul>
      <p class="note" style="margin:8px 0 0">Invented prices and placeholder tax and plan rules, not tax advice.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("dpq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("dpq-filter").onchange = () => { onlyBad = $("dpq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("dpq-c-" + k).onchange = () => { custom[k] = $("dpq-c-" + k).value; render(); }));
    render();
  });
})();
