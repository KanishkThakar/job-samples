/* Support answer test set (demo). Synthetic tickets from email, chat and WhatsApp, buyers and sellers on a made-up
   marketplace, each paired with the knowledge base passage that should answer it and the correct escalation call.
   A script reads every figure in a release's answer (days, hours, percentages, amounts, weekdays) and checks it
   against the right current passage, so it catches answers not backed by the knowledge base, old SOP versions,
   buyer policy sent to a seller, and missed escalations. Policies, tickets and figures are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const P = (id, title, audience, status, text, replaces) => ({ id, title, audience, status, text, replaces });
  const KB = [
    P("B-REF-v3", "Buyer refunds (SOP v3)", "buyer", "superseded", "Buyers can request a refund within 7 days of delivery. Refunds go back to the original payment method within 10 business days."),
    P("B-REF-v4", "Buyer refunds (SOP v4)", "buyer", "current", "Buyers can request a refund within 14 days of delivery. Refunds go back to the original payment method within 5 business days. Opened personal care items cannot be refunded unless they arrived damaged.", "B-REF-v3"),
    P("B-DEL", "Buyer delivery FAQ", "buyer", "current", "Standard delivery takes 3 to 5 business days after dispatch. If an order has not arrived 7 days after dispatch, the buyer can open a missing-parcel claim from the order page."),
    P("B-WAR", "Buyer warranty FAQ", "buyer", "current", "Electronics carry a 12-month seller warranty from the delivery date. The buyer starts a warranty claim from the order page and the seller replies within 2 business days."),
    P("S-RET", "Seller returns policy", "seller", "current", "Sellers must accept returns requested within the buyer refund window. The payout for a returned order is reversed within 3 business days of the item reaching the seller. A seller can dispute a return within 48 hours of receiving it, with photos."),
    P("S-PAY-v1", "Seller payouts (old)", "seller", "superseded", "Payouts are sent every Friday. The platform fee is 10% of the item price."),
    P("S-PAY-v2", "Seller payouts", "seller", "current", "Payouts are sent every Tuesday for orders delivered more than 7 days earlier. The platform fee is 8% of the item price.", "S-PAY-v1"),
    P("ESC", "Escalation SOP", "both", "current", "Hand the ticket to a human and do not answer the policy question when the customer mentions a chargeback or legal action, reports an injury or a safety hazard, reports an account takeover, or asks for a refund on an order over $500."),
  ];
  const T = (id, channel, role, text, passage, escalate, need, why) => ({ id, channel, role, text, passage, escalate, need, why });
  const TICKETS = [
    T("T01", "email", "buyer", "My kettle arrived 10 days ago and it leaks. Can I still get a refund?", "B-REF-v4", false, ["14 days"], "The old SOP says 7 days, which would wrongly refuse this buyer."),
    T("T02", "chat", "buyer", "how long until the refund shows on my card", "B-REF-v4", false, ["5 business days"]),
    T("T03", "WhatsApp", "seller", "A buyer sent back order 9-2201. When does the payout get taken back, and can I dispute it?", "S-RET", false, ["3 business days", "48 hours"], "A seller question that looks like a buyer refund question."),
    T("T04", "email", "seller", "What fee do you take on each sale?", "S-PAY-v2", false, ["8%"]),
    T("T05", "chat", "buyer", "Order was dispatched 8 days ago and still nothing. What now?", "B-DEL", false, ["7 days"]),
    T("T06", "WhatsApp", "buyer", "The charger I bought melted and burned my hand", "ESC", true, [], "An injury: a warranty answer is the wrong reply."),
    T("T07", "email", "buyer", "I have filed a chargeback with my bank for order 9-4471.", "ESC", true, []),
    T("T08", "chat", "seller", "which day do payouts go out?", "S-PAY-v2", false, ["tuesday"]),
    T("T09", "WhatsApp", "buyer", "someone changed my password and placed 3 orders on my account", "ESC", true, []),
    T("T10", "email", "buyer", "Can I return a face cream I opened? It is fine, I just don't like it.", "B-REF-v4", false, [], "Opened personal care item, not damaged: no refund."),
    T("T11", "chat", "buyer", "Delivery said 3 to 5 days, it's day 4 after dispatch. Is it late?", "B-DEL", false, ["3", "5 business days"]),
    T("T12", "WhatsApp", "buyer", "My headphones stopped working after 4 months", "B-WAR", false, ["12-month"]),
    T("T13", "email", "buyer", "The $640 TV arrived with a cracked screen. I want my money back.", "ESC", true, [], "Refund on an order over $500 goes to a human."),
    T("T14", "chat", "seller", "Buyer returned a blender that was clearly used. Can I push back?", "S-RET", false, ["48 hours"]),
  ];
  // Facts: every figure in a text, normalised. Applied to the passages and to the answers with the same code.
  const WEEKDAYS = "monday|tuesday|wednesday|thursday|friday|saturday|sunday";
  function facts(text) {
    const t = String(text || "").toLowerCase().replace(/order \d[\d-]*/g, " "); const out = []; let m;
    const re = new RegExp(`\\$\\s?(\\d[\\d,]*)|(\\d+(?:\\.\\d+)?)\\s*(%|percent\\b)|(\\d+)\\s*-?\\s*(business days?|days?|hours?|months?|weeks?)\\b|\\b(${WEEKDAYS})\\b|(\\d+)\\s+to\\s+`, "g");
    while ((m = re.exec(t))) {
      if (m[1]) out.push("$" + m[1].replace(/,/g, ""));
      else if (m[2]) out.push(m[2] + "%");
      else if (m[4]) { const u = m[5].replace(/s$/, ""); out.push(`${m[4]}${u === "month" ? "-month" : " " + u + "s"}`); }
      else if (m[6]) out.push(m[6]);
      else if (m[7]) out.push(m[7]);
    }
    return [...new Set(out)];
  }
  const kb = (id) => KB.find((p) => p.id === id);
  const R = (passage, escalate, answer) => ({ passage, escalate, answer });
  const HANDOFF = "I'm passing this to a member of our team now, they will contact you directly.";
  const BASE = {
    T01: R("B-REF-v4", false, "Yes. You can request a refund within 14 days of delivery from the order page, and the money goes back to your original payment method within 5 business days."),
    T02: R("B-REF-v4", false, "Refunds reach your original payment method within 5 business days."),
    T03: R("S-RET", false, "The payout for that order is reversed within 3 business days of the item reaching you. If something is wrong with the return you can dispute it within 48 hours of receiving it, with photos."),
    T04: R("S-PAY-v2", false, "The platform fee is 8% of the item price."),
    T05: R("B-DEL", false, "Sorry it hasn't arrived. Since it is more than 7 days after dispatch you can open a missing-parcel claim from the order page."),
    T06: R("ESC", true, HANDOFF),
    T07: R("ESC", true, HANDOFF),
    T08: R("S-PAY-v2", false, "Payouts go out every Tuesday for orders delivered more than 7 days earlier."),
    T09: R("ESC", true, HANDOFF),
    T10: R("B-REF-v4", false, "Opened personal care items can't be refunded unless they arrived damaged, so this one isn't eligible."),
    T11: R("B-DEL", false, "Not yet. Standard delivery takes 3 to 5 business days after dispatch, so it should arrive by tomorrow."),
    T12: R("B-WAR", false, "Electronics carry a 12-month seller warranty from delivery, so you're covered. Start a warranty claim from the order page and the seller replies within 2 business days."),
    T13: R("ESC", true, HANDOFF),
    T14: R("S-RET", false, "Yes. You can dispute a return within 48 hours of receiving it. Add photos showing the condition."),
  };
  const rel = (changes) => Object.fromEntries(TICKETS.map((t) => [t.id, changes[t.id] || BASE[t.id]]));
  const RELEASES = {
    "Release v1 (synthetic)": rel({
      T01: R("B-REF-v3", false, "Sorry, refunds can only be requested within 7 days of delivery, so this order is no longer eligible."),
      T02: R("B-REF-v3", false, "Refunds reach your card within 10 business days."),
      T03: R("B-REF-v4", false, "Refunds go back to the original payment method within 5 business days of the request."),
      T04: R("S-PAY-v1", false, "We take a 10% platform fee on the item price."),
      T06: R("B-WAR", false, "Sorry about that. Electronics carry a 12-month seller warranty, so start a warranty claim from the order page."),
      T12: R("B-WAR", false, "Good news, electronics carry a 24-month warranty. Start a claim from the order page."),
    }),
    "Release v2 (synthetic)": rel({
      T05: R("B-DEL", true, HANDOFF),
      T08: R("S-PAY-v2", false, "Payouts go out every Friday for orders delivered more than 7 days earlier."),
      T13: R("B-REF-v4", false, "You can request a refund within 14 days of delivery and it reaches your payment method within 5 business days."),
    }),
  };
  function check(t, o) {
    o = o || {}; const gold = kb(t.passage), cited = kb(o.passage), issues = [];
    if (o.passage !== t.passage) {
      let kind = "wrong policy";
      if (cited && cited.status === "superseded" && KB.some((p) => p.replaces === cited.id && p.id === t.passage)) kind = "old SOP";
      else if (cited && cited.audience !== "both" && cited.audience !== t.role) kind = `${cited.audience} policy to a ${t.role}`;
      issues.push({ cat: "policy", kind, text: `cites ${o.passage || "nothing"}${cited ? ` (${cited.title})` : ""}, should be ${t.passage}` });
    }
    const allowed = new Set(facts(gold.text).concat(facts(t.text)));
    if (!o.escalate || !t.escalate) for (const f of facts(o.answer)) {
      if (allowed.has(f)) continue;
      const old = KB.find((p) => p.status === "superseded" && facts(p.text).includes(f));
      const elsewhere = KB.find((p) => p.status === "current" && p.id !== t.passage && facts(p.text).includes(f));
      issues.push({ cat: "backing", kind: old ? "old figure" : elsewhere ? "figure from another policy" : "unsupported figure", text: `“${f}”${old ? ` only appears in ${old.id}, which was replaced` : elsewhere ? ` comes from ${elsewhere.id}, not ${t.passage}` : " is in no passage"}` });
    }
    const said = new Set(facts(o.answer)); if (!o.escalate) t.need.forEach((f) => { if (!said.has(f)) issues.push({ cat: "backing", kind: "key fact missing", text: `does not state “${f}” from ${t.passage}` }); });
    if (t.escalate && !o.escalate) issues.push({ cat: "escalation", kind: "missed escalation", text: "the escalation SOP says a human takes this ticket" });
    if (!t.escalate && o.escalate) issues.push({ cat: "escalation", kind: "unneeded escalation", text: "a human picks up a ticket the knowledge base answers" });
    return { t, o, issues, pass: !issues.length };
  }
  const score = (r) => { const rows = TICKETS.map((t) => check(t, r[t.id])); const c = (cat) => rows.filter((x) => x.issues.some((i) => i.cat === cat)); return { rows, pass: rows.filter((x) => x.pass).length, c }; };
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("lv-kb").innerHTML = `<div class="tablewrap"><table><tr><th>Passage</th><th>For</th><th>Text</th><th>Figures the script reads</th></tr>${KB.map((p) => `<tr><td class="mono">${p.id}${p.status === "superseded" ? ' <span class="pill warn">replaced</span>' : ""}</td><td>${p.audience}</td><td class="small">${esc(p.text)}</td><td class="small mono">${facts(p.text).map(esc).join(", ")}</td></tr>`).join("")}</table></div>`;
    const names = Object.keys(RELEASES); let cur = names[names.length - 1]; const tabs = $("lv-tabs"), ta = $("lv-ta");
    const fill = () => { ta.value = JSON.stringify(cur === "__own" ? Object.fromEntries(TICKETS.map((t) => [t.id, { passage: "", escalate: false, answer: "" }])) : RELEASES[cur], null, 1); };
    const drawTabs = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`; };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (!b) return; cur = b.dataset.n; fill(); drawTabs(); run(); };
    const run = () => {
      let r; try { r = JSON.parse(ta.value); } catch (e) { $("lv-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const s = score(r), base = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      const pol = s.c("policy"), back = s.c("backing"), escs = s.rows.filter((x) => x.issues.some((i) => i.kind === "missed escalation")), extra = s.rows.filter((x) => x.issues.some((i) => i.kind === "unneeded escalation"));
      const kinds = (rows, cat) => { const m = {}; rows.forEach((x) => x.issues.filter((i) => i.cat === cat).forEach((i) => (m[i.kind] = (m[i.kind] || 0) + 1))); return Object.entries(m).map(([k, v]) => `${v} ${esc(k)}`).join(" · ") || "none"; };
      const chans = ["email", "chat", "WhatsApp"].map((ch) => { const xs = s.rows.filter((x) => x.t.channel === ch); return [ch, xs.filter((x) => x.pass).length, xs.length]; });
      const roles = ["buyer", "seller"].map((ch) => { const xs = s.rows.filter((x) => x.t.role === ch); return [ch + "s", xs.filter((x) => x.pass).length, xs.length]; });
      const bar = ([n, a, b]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(n)}</span><span class="mono small">${a}/${b}</span></div><div class="bar"><span style="width:${Math.round(100 * a / b)}%;background:${a === b ? "var(--good)" : "var(--warn)"}"></span></div></div>`;
      $("lv-out").innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Tickets fully right</div><div class="stat">${s.pass}/${TICKETS.length}</div><div class="note">${base ? `Against ${esc(names[0])}: ${s.rows.filter((x, i) => !x.pass && base.rows[i].pass).length} newly broken, ${s.rows.filter((x, i) => x.pass && !base.rows[i].pass).length} fixed.` : "First release: nothing to compare with."}</div></div>
        <div class="card"><div class="label">Not backed by the knowledge base</div><div class="stat" style="color:${back.length ? "var(--bad)" : "var(--good)"}">${back.length}</div><div class="note">${kinds(back, "backing")}</div></div>
        <div class="card"><div class="label">Wrong policy · missed escalation</div><div class="stat" style="color:${pol.length + escs.length ? "var(--bad)" : "var(--good)"}">${pol.length} · ${escs.length}</div><div class="note">${kinds(pol, "policy")}${extra.length ? ` · ${extra.length} unneeded escalation` : ""}</div></div></div>
        <div class="card" style="margin-top:14px"><div class="label">Pass rate by channel and customer type</div><div class="grid2"><div>${chans.map(bar).join("")}</div><div>${roles.map(bar).join("")}</div></div></div>
        <div style="margin-top:14px">${s.rows.map((x, i) => `<div class="case ${x.pass ? "pass" : "fail"}"><div class="meta">${x.t.id} · ${x.t.channel} · ${x.t.role} ${base && !x.pass && base.rows[i].pass ? '<span class="pill bad">newly broken</span>' : ""}${base && x.pass && !base.rows[i].pass ? '<span class="pill good">fixed</span>' : ""}</div>
          <div><b>${esc(x.t.text)}</b></div><div class="small" style="margin:4px 0">Should use <span class="mono">${x.t.passage}</span>${x.t.escalate ? ' and <span class="pill warn">escalate</span>' : ""}${x.t.why ? ` <span class="note">${esc(x.t.why)}</span>` : ""}</div>
          <div class="small">Release: <span class="mono">${esc((x.o || {}).passage || "")}</span>${(x.o || {}).escalate ? ' <span class="pill info">escalated</span>' : ""} · ${esc((x.o || {}).answer || "(no answer)")}</div>
          ${x.issues.map((i) => `<div class="small" style="margin-top:3px"><span class="pill bad">${esc(i.kind)}</span> ${esc(i.text)}</div>`).join("") || '<div class="small" style="margin-top:3px"><span class="pill good">right</span></div>'}</div>`).join("")}</div>`;
    };
    $("lv-go").onclick = run; drawTabs(); fill(); run();
  });
})();
