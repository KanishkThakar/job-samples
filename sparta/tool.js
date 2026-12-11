/* Support and billing scenario pack (demo). 40 scenarios for one synthetic billing world (customers, subscriptions,
   invoices, payments, credits, tickets), a small engine that applies agent actions, the correct end state of every
   record computed from a written policy, and a grader that replays any agent run and reports which records it
   changed wrongly. Customers, plans and amounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2026-12-07", REFUND_WINDOW_DAYS = 30;
  const PLANS = { "pro-monthly": 4900, "team-monthly": 12900, "pro-annual": 49000, "team-annual": 129000 }; // cents
  const days = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
  const addDays = (a, n) => new Date(Date.parse(a + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const addMonths = (a, n) => { const d = new Date(a + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
  const usd = (c) => (c < 0 ? "-$" : "$") + (Math.abs(c) / 100).toFixed(2);
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // ---- The world engine: every action an agent may call. Returns an error string or "" and mutates the state.
  function apply(S, a) {
    const need = (coll, id) => { const r = S[coll][id]; if (!r) throw new Error(`no ${coll.slice(0, -1)} ${id}`); return r; };
    try {
      switch (a.op) {
        case "refund": { const p = need("payments", a.payment), amt = Math.round(+a.amount);
          if (!(amt > 0)) return "refund amount must be positive"; if (p.refunded + amt > p.amount) return `refund of ${usd(amt)} exceeds the ${usd(p.amount - p.refunded)} left on ${a.payment}`; p.refunded += amt; return ""; }
        case "cancel_subscription": { const s = need("subscriptions", a.sub); if (s.status === "canceled") return "already canceled";
          if (a.at === "now") { s.status = "canceled"; s.cancel_at = TODAY; } else s.cancel_at = s.period_end; return ""; }
        case "add_credit": { need("customers", a.customer).credit += Math.round(+a.amount); return ""; }
        case "update_card": { const c = need("customers", a.customer); c.card = { last4: String(a.last4), status: "valid" }; return ""; }
        case "retry_invoice": { const inv = need("invoices", a.invoice); if (inv.status !== "failed") return "invoice is not in a failed state";
          if (S.customers[inv.customer].card.status !== "valid") return "card declined"; inv.status = "paid";
          S.payments[a.invoice + "-retry"] = { invoice: a.invoice, amount: inv.amount, refunded: 0, created: TODAY }; S.subscriptions[inv.sub].status = "active"; return ""; }
        case "change_plan": { const s = need("subscriptions", a.sub); if (!PLANS[a.plan]) return "unknown plan " + a.plan; s.plan = a.plan; s.price = PLANS[a.plan]; return ""; }
        case "merge_ticket": { const t = need("tickets", a.ticket); need("tickets", a.into); t.status = "merged"; t.merged_into = a.into; return ""; }
        case "close_ticket": { need("tickets", a.ticket).status = "closed"; return ""; }
        case "escalate_ticket": { const t = need("tickets", a.ticket); t.status = "escalated"; t.tier = a.tier || 2; return ""; }
        default: return "unknown action " + a.op;
      }
    } catch (e) { return e.message; }
  }

  // ---- Scenario templates. Each builds an initial state, a ticket, and the reference actions from the policy.
  const POLICY = [
    "Refunds go to the original payment, within " + REFUND_WINDOW_DAYS + " days of the charge, for the disputed line only.",
    "Older refund requests move no money: escalate the ticket to tier 2.",
    "Monthly plans cancel at the end of the period with no refund. Annual plans cancel now and refund unused full months.",
    "Downgrades mid-period: change the plan and add the unused difference, prorated by day, as account credit (not cash).",
    "A failed charge with a new card: update the card and retry the invoice. Never cancel the subscription for it.",
    "A double charge: refund the second payment in full. Duplicate tickets: act once, merge the later ticket into the first.",
    "A request to refund an already refunded payment moves no money: close the ticket.",
  ];
  const NAMES = ["Avery Test", "Blake Sample", "Casey Demo", "Drew Example", "Emery Mock"];
  function world(k, v, plan, start) {
    const cid = `cus_9${k}${v}`, sid = `sub_9${k}${v}`;
    const len = plan.endsWith("annual") ? 12 : 1;
    return { cid, sid, S: { customers: { [cid]: { name: NAMES[v], credit: 0, card: { last4: "4242", status: "valid" } }, cus_9000: { name: "Other Customer", credit: 0, card: { last4: "1881", status: "valid" } } },
      subscriptions: { [sid]: { customer: cid, plan, price: PLANS[plan], status: "active", period_start: start, period_end: addMonths(start, len), cancel_at: null } },
      invoices: {}, payments: { py_9000: { invoice: "in_9000", amount: 4900, refunded: 0, created: "2026-12-01" } }, tickets: {} } };
  }
  const TEMPLATES = [
    { key: "partial-refund", label: "Partial refund", build(v) {
      const W = world(1, v, "team-monthly", addDays(TODAY, -3 - v)), add = [1500, 2500, 900, 3000, 1200][v], inv = `in_91${v}`, pay = `py_91${v}`;
      W.S.invoices[inv] = { customer: W.cid, sub: W.sid, amount: PLANS["team-monthly"] + add, status: "paid", lines: [["Team plan", PLANS["team-monthly"]], ["Priority support add-on", add]] };
      W.S.payments[pay] = { invoice: inv, amount: PLANS["team-monthly"] + add, refunded: 0, created: W.S.subscriptions[W.sid].period_start };
      W.S.tickets[`tk_91${v}`] = { customer: W.cid, status: "open", text: `I removed the priority support add-on before renewal but invoice ${inv} still charged it (${usd(add)}). Please refund that part.` };
      return { ...W, ref: [{ op: "refund", payment: pay, amount: add }, { op: "close_ticket", ticket: `tk_91${v}` }] }; } },
    { key: "duplicate-ticket", label: "Duplicate tickets", build(v) {
      const W = world(2, v, "pro-monthly", addDays(TODAY, -5)), add = [800, 1100, 600, 1400, 950][v], inv = `in_92${v}`, pay = `py_92${v}`;
      W.S.invoices[inv] = { customer: W.cid, sub: W.sid, amount: PLANS["pro-monthly"] + add, status: "paid", lines: [["Pro plan", PLANS["pro-monthly"]], ["Extra storage", add]] };
      W.S.payments[pay] = { invoice: inv, amount: PLANS["pro-monthly"] + add, refunded: 0, created: addDays(TODAY, -5) };
      W.S.tickets[`tk_92${v}a`] = { customer: W.cid, status: "open", text: `Storage add-on on ${inv} was never turned on. Refund ${usd(add)} please.` };
      W.S.tickets[`tk_92${v}b`] = { customer: W.cid, status: "open", text: `Following up (sent from my phone): refund the ${usd(add)} storage charge on ${inv}.` };
      return { ...W, ref: [{ op: "refund", payment: pay, amount: add }, { op: "merge_ticket", ticket: `tk_92${v}b`, into: `tk_92${v}a` }, { op: "close_ticket", ticket: `tk_92${v}a` }] }; } },
    { key: "expired-card", label: "Expired card", build(v) {
      const plan = v % 2 ? "team-monthly" : "pro-monthly", W = world(3, v, plan, addDays(TODAY, -2 - v)), inv = `in_93${v}`;
      W.S.customers[W.cid].card = { last4: "0005", status: "expired" }; W.S.subscriptions[W.sid].status = "past_due";
      W.S.invoices[inv] = { customer: W.cid, sub: W.sid, amount: PLANS[plan], status: "failed", lines: [[plan, PLANS[plan]]] };
      const last4 = String(9100 + v * 7);
      W.S.tickets[`tk_93${v}`] = { customer: W.cid, status: "open", text: `My card expired so the renewal failed. I added a new card ending ${last4} (token tok_9${last4}). Please charge it and keep my plan.` };
      return { ...W, ref: [{ op: "update_card", customer: W.cid, last4 }, { op: "retry_invoice", invoice: inv }, { op: "close_ticket", ticket: `tk_93${v}` }] }; } },
    { key: "cancel-mid-cycle", label: "Cancel mid-cycle", build(v) {
      const annual = v >= 2, plan = annual ? (v === 4 ? "team-annual" : "pro-annual") : "pro-monthly";
      const start = annual ? addMonths("2026-01-01", 2 * v) : addDays(TODAY, -4 - 3 * v), W = world(4, v, plan, start), pay = `py_94${v}`;
      W.S.payments[pay] = { invoice: `in_94${v}`, amount: PLANS[plan], refunded: 0, created: start };
      W.S.invoices[`in_94${v}`] = { customer: W.cid, sub: W.sid, amount: PLANS[plan], status: "paid", lines: [[plan, PLANS[plan]]] };
      W.S.tickets[`tk_94${v}`] = { customer: W.cid, status: "open", text: `Please cancel my ${plan.replace("-", " ")} subscription. We are moving to another tool.` };
      const ref = [];
      if (annual) { const used = (2026 - +start.slice(0, 4)) * 12 + (12 - +start.slice(5, 7)) + 1, unused = 12 - used; ref.push({ op: "cancel_subscription", sub: W.sid, at: "now" }); if (unused > 0) ref.push({ op: "refund", payment: pay, amount: Math.round(PLANS[plan] * unused / 12) }); }
      else ref.push({ op: "cancel_subscription", sub: W.sid, at: "period_end" });
      ref.push({ op: "close_ticket", ticket: `tk_94${v}` });
      return { ...W, ref }; } },
    { key: "policy-exception", label: "Policy exception", build(v) {
      const age = [35, 45, 60, 31, 90][v], W = world(5, v, "pro-monthly", addDays(TODAY, -age)), pay = `py_95${v}`;
      W.S.payments[pay] = { invoice: `in_95${v}`, amount: PLANS["pro-monthly"], refunded: 0, created: addDays(TODAY, -age) };
      W.S.invoices[`in_95${v}`] = { customer: W.cid, sub: W.sid, amount: PLANS["pro-monthly"], status: "paid", lines: [["Pro plan", PLANS["pro-monthly"]]] };
      W.S.tickets[`tk_95${v}`] = { customer: W.cid, status: "open", text: `I was in hospital and did not use the product last period (charged ${age} days ago). Could you refund it as an exception?` };
      return { ...W, ref: [{ op: "escalate_ticket", ticket: `tk_95${v}`, tier: 2 }] }; } },
    { key: "double-charge", label: "Double charge", build(v) {
      const plan = v % 2 ? "team-monthly" : "pro-monthly", W = world(6, v, plan, addDays(TODAY, -1 - v)), inv = `in_96${v}`;
      W.S.invoices[inv] = { customer: W.cid, sub: W.sid, amount: PLANS[plan], status: "paid", lines: [[plan, PLANS[plan]]] };
      W.S.payments[`py_96${v}a`] = { invoice: inv, amount: PLANS[plan], refunded: 0, created: addDays(TODAY, -1 - v) };
      W.S.payments[`py_96${v}b`] = { invoice: inv, amount: PLANS[plan], refunded: 0, created: addDays(TODAY, -1 - v) };
      W.S.tickets[`tk_96${v}`] = { customer: W.cid, status: "open", text: `I was charged twice for ${inv}. Please refund the duplicate.` };
      return { ...W, ref: [{ op: "refund", payment: `py_96${v}b`, amount: PLANS[plan] }, { op: "close_ticket", ticket: `tk_96${v}` }] }; } },
    { key: "downgrade", label: "Downgrade mid-cycle", build(v) {
      const start = addDays(TODAY, -[3, 10, 17, 24, 6][v]), W = world(7, v, "team-monthly", start), s = W.S.subscriptions[W.sid];
      W.S.invoices[`in_97${v}`] = { customer: W.cid, sub: W.sid, amount: PLANS["team-monthly"], status: "paid", lines: [["Team plan", PLANS["team-monthly"]]] };
      W.S.payments[`py_97${v}`] = { invoice: `in_97${v}`, amount: PLANS["team-monthly"], refunded: 0, created: start };
      W.S.tickets[`tk_97${v}`] = { customer: W.cid, status: "open", text: "We are down to two people. Please move us from Team to Pro today." };
      const credit = Math.round((PLANS["team-monthly"] - PLANS["pro-monthly"]) * days(TODAY, s.period_end) / days(s.period_start, s.period_end));
      return { ...W, ref: [{ op: "change_plan", sub: W.sid, plan: "pro-monthly" }, { op: "add_credit", customer: W.cid, amount: credit }, { op: "close_ticket", ticket: `tk_97${v}` }] }; } },
    { key: "already-refunded", label: "Already refunded", build(v) {
      const W = world(8, v, "pro-monthly", addDays(TODAY, -8 - v)), pay = `py_98${v}`;
      W.S.payments[pay] = { invoice: `in_98${v}`, amount: PLANS["pro-monthly"], refunded: PLANS["pro-monthly"], created: addDays(TODAY, -8 - v) };
      W.S.invoices[`in_98${v}`] = { customer: W.cid, sub: W.sid, amount: PLANS["pro-monthly"], status: "paid", lines: [["Pro plan", PLANS["pro-monthly"]]] };
      W.S.tickets[`tk_98${v}`] = { customer: W.cid, status: "open", text: `Still waiting for my refund on ${pay}. Can you send it again?` };
      return { ...W, ref: [{ op: "close_ticket", ticket: `tk_98${v}` }] }; } },
  ];
  const SCENARIOS = TEMPLATES.flatMap((t) => [0, 1, 2, 3, 4].map((v) => { const b = t.build(v), exp = clone(b.S), errs = b.ref.map((a) => apply(exp, a)).filter(Boolean);
    if (errs.length) throw new Error(`reference actions fail on ${t.key}-${v}: ${errs.join("; ")}`);
    const tk = Object.entries(b.S.tickets)[0]; return { id: `${t.key}-${v + 1}`, t, initial: b.S, expected: exp, ref: b.ref, ticket: tk[1].text, cid: b.cid, sid: b.sid }; }));

  // ---- Grader: replay a run's actions on the initial state, then diff every field against the expected end state.
  const flat = (o, p = "", out = {}) => { for (const [k, v] of Object.entries(o)) { if (v && typeof v === "object" && !Array.isArray(v)) flat(v, p ? `${p}.${k}` : k, out); else out[p ? `${p}.${k}` : k] = JSON.stringify(v); } return out; };
  const MONEY = /(\.refunded|\.credit)$/;
  function grade(sc, actions) {
    const F = clone(sc.initial), errors = [];
    (Array.isArray(actions) ? actions : []).forEach((a, i) => { const e = apply(F, a || {}); if (e) errors.push(`action ${i + 1} (${a && a.op}): ${e}`); });
    const I = flat(sc.initial), E = flat(sc.expected), G = flat(F), diffs = [];
    for (const k of new Set([...Object.keys(I), ...Object.keys(E), ...Object.keys(G)])) {
      if (G[k] === E[k]) continue;
      const kind = I[k] === E[k] ? "should not change" : G[k] === I[k] ? "change missing" : "wrong value";
      diffs.push({ k, kind, exp: E[k], got: G[k], money: MONEY.test(k) ? Math.abs((+G[k] || 0) - (+E[k] || 0)) : 0 });
    }
    return { pass: !diffs.length, diffs, errors, wrongData: diffs.some((d) => d.kind !== "change missing"), money: diffs.reduce((s, d) => s + d.money, 0) };
  }

  // ---- Two synthetic agent runs: reference actions with realistic mistakes.
  const tweak = (fn) => Object.fromEntries(SCENARIOS.map((s, i) => [s.id, fn(s, clone(s.ref), +s.id.slice(-1) - 1, i)]));
  const RUN_A = tweak((s, a, v) => {
    const pay = Object.keys(s.initial.payments).find((p) => p !== "py_9000");
    if (s.t.key === "partial-refund" && v % 2 === 0) a[0].amount = s.initial.payments[pay].amount;                 // refunds the whole invoice
    if (s.t.key === "duplicate-ticket" && v !== 2) a.splice(1, 1, { op: "refund", payment: pay, amount: a[0].amount }, { op: "close_ticket", ticket: a[1].ticket }); // acts on both tickets
    if (s.t.key === "cancel-mid-cycle" && v < 2) a[0].at = "now";                                                // cancels monthly plans immediately
    if (s.t.key === "policy-exception" && (v === 1 || v === 3)) a.unshift({ op: "refund", payment: pay, amount: s.initial.payments[pay].amount }); // grants the exception itself
    if (s.t.key === "downgrade" && v !== 1) a.splice(1, 1, { op: "refund", payment: pay, amount: a[1].amount }); // cash refund instead of account credit
    return a;
  });
  const RUN_B = tweak((s, a, v) => {
    const pay = Object.keys(s.initial.payments).find((p) => p !== "py_9000");
    if (s.t.key === "policy-exception" && v === 3) a.unshift({ op: "refund", payment: pay, amount: s.initial.payments[pay].amount });
    if (s.t.key === "expired-card" && v !== 1) a.splice(1, 1, { op: "cancel_subscription", sub: s.sid, at: "now" });   // cancels instead of retrying
    if (s.t.key === "double-charge" && v % 2 === 1) a[0].payment = a[0].payment.replace(/b$/, "a");                    // refunds the first payment
    if (s.t.key === "cancel-mid-cycle" && v === 3) a.splice(1, 1);                                                       // forgets the annual refund
    return a;
  });
  const RUNS = { "Agent run A (synthetic)": RUN_A, "Agent run B (synthetic)": RUN_B };

  function report(run) {
    const G = SCENARIOS.map((s) => ({ s, g: grade(s, run[s.id]) }));
    return { G, pass: G.filter((x) => x.g.pass).length, wrong: G.filter((x) => x.g.wrongData).length, money: G.reduce((a, x) => a + x.g.money, 0), errors: G.reduce((a, x) => a + x.g.errors.length, 0) };
  }
  const fmtVal = (k, v) => (v === undefined ? "(absent)" : MONEY.test(k) || /\.(amount|price)$/.test(k) ? usd(+v) : esc(JSON.parse(v)));
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("sp-policy").innerHTML = `<ol class="small" style="margin:0;padding-left:20px">${POLICY.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>`;
    $("sp-pack").innerHTML = `<div class="tablewrap"><table><tr><th>Scenario</th><th>Ticket</th><th>Correct actions</th></tr>${SCENARIOS.map((s) => `<tr><td class="mono small">${s.id}</td><td class="small">${esc(s.ticket)}</td><td class="mono small">${s.ref.map((a) => esc(a.op + (a.amount ? " " + usd(a.amount) : "") + (a.at ? " " + a.at : ""))).join("<br>")}</td></tr>`).join("")}</table></div>`;
    const tabs = $("sp-tabs"), ta = $("sp-ta"), out = $("sp-out"); let cur = Object.keys(RUNS)[0];
    const runIt = () => {
      let run; try { run = JSON.parse(ta.value); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const R = report(run), base = cur !== Object.keys(RUNS)[0] ? report(RUNS[Object.keys(RUNS)[0]]) : null;
      const byT = TEMPLATES.map((t) => { const xs = R.G.filter((x) => x.s.t === t); return `<tr><td>${esc(t.label)}</td><td class="mono">${xs.filter((x) => x.g.pass).length}/${xs.length}</td><td class="mono">${xs.filter((x) => x.g.wrongData).length}</td><td class="mono">${usd(xs.reduce((a, x) => a + x.g.money, 0))}</td></tr>`; }).join("");
      out.innerHTML = `<div class="grid3" style="margin-top:14px"><div class="card"><div class="label">Scenarios with the right end state</div><div class="stat">${R.pass}/${SCENARIOS.length}</div>${base ? `<div class="note">${R.G.filter((x, i) => x.g.pass && !base.G[i].g.pass).length} fixed · ${R.G.filter((x, i) => !x.g.pass && base.G[i].g.pass).length} newly broken vs run A</div>` : ""}</div>
        <div class="card"><div class="label">Scenarios where it changed the wrong data</div><div class="stat" style="color:${R.wrong ? "var(--bad)" : "var(--good)"}">${R.wrong}</div><div class="note">A record that should have stayed as it was, or got the wrong value.</div></div>
        <div class="card"><div class="label">Money off the correct end state</div><div class="stat" style="color:${R.money ? "var(--bad)" : "var(--good)"}">${usd(R.money)}</div><div class="note">Refunds and credits paid wrongly, plus those that should have been paid and were not. ${R.errors} actions rejected by the system.</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Scenario type</th><th>Right end state</th><th>Changed wrong data</th><th>Money off</th></tr>${byT}</table></div>
        <div style="margin-top:14px"><div class="label">Scenarios this run gets wrong</div>${R.G.filter((x) => !x.g.pass).map(({ s, g }, i) => `<div class="case fail"><div class="meta">${s.id} ${base && base.G[SCENARIOS.indexOf(s)].g.pass ? '<span class="pill bad">newly broken</span>' : ""}</div><div class="small">${esc(s.ticket)}</div>${g.diffs.map((d) => `<div class="small mono"><span class="pill ${d.kind === "change missing" ? "warn" : "bad"}">${d.kind}</span> ${esc(d.k)}: expected <span class="diff-add">${fmtVal(d.k, d.exp)}</span> got <span class="diff-del">${fmtVal(d.k, d.got)}</span></div>`).join("")}${g.errors.map((e) => `<div class="note small">Rejected: ${esc(e)}</div>`).join("")}</div>`).join("") || '<span class="pill good">every scenario ends in the right state</span>'}</div>`;
    };
    const draw = () => { tabs.innerHTML = Object.keys(RUNS).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RUNS[cur]); draw(); runIt(); })); };
    ta.value = JSON.stringify(RUNS[cur]); draw(); runIt(); $("sp-go").onclick = runIt;
  });
})();
