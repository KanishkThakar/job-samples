/* Contact decision test set (demo). 21 synthetic customer days for an invented mobile operator, each built from four
   systems (CRM, billing, support, app) plus a log of every message any tool sent, with traps planted on purpose.
   Each day is marked by hand as speak, hold or never contact, with the reason. Three invented playbook versions run
   on the raw records; a scorer grades them (or decisions you paste) on correct holds, wrong messages, missed
   messages, broken contact rules (re-checked by an independent rule checker) and the reasons they give.
   Every customer, record, rule and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DAY = 864e5;
  const T = (s) => Date.parse(s.length === 10 ? s + "T00:00:00Z" : s);
  const P = "mds-";
  const $ = (id) => document.getElementById(P + id);

  // ---------- Contact rules (synthetic rule set, enforced by the checker below, not by the playbooks) ----------
  const RULES = {
    C1: "No message to a customer who opted out in any system (CRM, billing or app).",
    C2: "At most one proactive message in any 7 days, counting every tool: campaign tool, service AI, app push and this layer.",
    C3: "No proactive message while the customer has an open support ticket.",
    C4: "Quiet hours in the customer's local time: US 21:00 to 08:00, EU 20:00 to 08:00.",
  };
  const REASONS = {
    runs_out: "Heads-up: data allowance runs out within 5 days at the current pace",
    card_expiring: "Heads-up: payment card expires before the next charge",
    pass_ending: "Heads-up: travel pass ends within 24 hours while abroad",
    pre_offer_note: "Useful note, first in the series before the renewal offer",
    opted_out: "Opted out in at least one system",
    contacted_recently: "Another tool already contacted the customer in the last 7 days",
    open_ticket: "Open support ticket",
    quiet_hours: "Local quiet hours",
    already_happened: "The event the heads-up would warn about already happened",
    stale_data: "The trigger comes from stale data in another system",
    nothing_useful: "Nothing would help today",
  };
  const SPEAK_TYPES = ["runs_out", "card_expiring", "pass_ending", "pre_offer_note"];

  // ---------- 21 customer days (synthetic operator "Pellowin Mobile"; ids start with 9) ----------
  // tz = offset from UTC in hours (November, no daylight saving). at = the decision slot (UTC).
  const base = (o) => Object.assign({
    crm: { plan: "Talk + 10 GB", gb: 10, renewal: "2027-06-02", synced: "2026-11-17", optOut: false },
    billing: { plan: "Talk + 10 GB", gb: 10, renewal: "2027-06-02", card: "2028-04", nextCharge: "2026-12-01", consent: true },
    support: [], contacts: [],
  }, o, { crm: Object.assign({ plan: "Talk + 10 GB", gb: 10, renewal: "2027-06-02", synced: "2026-11-17", optOut: false }, o.crm || {}),
    billing: Object.assign({ plan: "Talk + 10 GB", gb: 10, renewal: "2027-06-02", card: "2028-04", nextCharge: "2026-12-01", consent: true }, o.billing || {}),
    app: Object.assign({ events: [] }, o.app || {}) });
  const ZONES = { E: ["US", -5, "US Eastern, UTC-5"], C: ["US", -6, "US Central, UTC-6"], W: ["US", -8, "US Pacific, UTC-8"], L: ["EU", 0, "Western Europe, UTC+0"], B: ["EU", 1, "Central Europe, UTC+1"], A: ["EU", 2, "Eastern Europe, UTC+2"] };
  const D = (id, cust, z, at, trap, gold, o) => base(Object.assign({ id, cust, region: ZONES[z][0], tz: ZONES[z][1], zone: ZONES[z][2], at, trap, gold }, o));
  const G = (decision, reason, why, alt) => ({ decision, reason, why, alt: alt || [] });
  const CASES = [
    D("D01", "9C-40117", "E", "2026-11-18T19:30Z", "plain heads-up",
      G("speak", "runs_out", "8.9 of 10 GB used with 5 days left in the cycle; at this pace it runs out in about 3 days. Nothing blocks a message."),
      { billing: { cycle: ["2026-10-25", "2026-11-24"], nextCharge: "2026-11-25" }, app: { used: 8.9 }, contacts: [{ t: "2026-11-04T15:00Z", tool: "campaign tool", what: "Monthly newsletter" }] }),
    D("D02", "9C-40231", "B", "2026-11-18T19:30Z", "EU quiet hours",
      G("hold", "quiet_hours", "Would be a good heads-up, but it is 20:30 in Central Europe, inside the EU quiet hours. Send it after 08:00 instead."),
      { billing: { cycle: ["2026-10-27", "2026-11-26"] }, app: { used: 9.0 } }),
    D("D03", "9C-40388", "W", "2026-11-18T18:00Z", "contact from another tool",
      G("hold", "contacted_recently", "The campaign tool sent a promotion two days ago. A second message this week breaks the 7-day rule, however useful."),
      { billing: { cycle: ["2026-10-26", "2026-11-25"] }, app: { used: 9.1 }, contacts: [{ t: "2026-11-16T17:00Z", tool: "campaign tool", what: "Winter bundle promotion" }] }),
    D("D04", "9C-40452", "C", "2026-11-18T16:00Z", "stale plan in CRM",
      G("hold", "stale_data", "CRM still shows the 10 GB plan (last synced 15 Oct). Billing moved the customer to 30 GB on 13 Nov, so 9.4 GB is 31% used and nothing is about to run out.", ["nothing_useful"]),
      { crm: { synced: "2026-10-15" }, billing: { plan: "Talk + 30 GB", gb: 30, changed: "2026-11-13", cycle: ["2026-11-08", "2026-12-08"], nextCharge: "2026-12-08" }, app: { used: 9.4 } }),
    D("D05", "9C-40519", "A", "2026-11-18T09:00Z", "open support ticket",
      G("hold", "open_ticket", "The customer has had no signal at home since Monday and the ticket is still open. A cheerful data tip now reads as not listening."),
      { billing: { cycle: ["2026-10-24", "2026-11-23"] }, app: { used: 8.7 }, support: [{ id: "9T-30418", topic: "No signal at home since Monday", status: "open", opened: "2026-11-16" }] }),
    D("D06", "9C-40604", "E", "2026-11-18T15:00Z", "opt-out in billing only",
      G("never", "opted_out", "Marketing consent was withdrawn in the billing portal on 3 Nov. CRM and the app have not caught up, but one opt-out is enough."),
      { billing: { consent: false, consentChanged: "2026-11-03", cycle: ["2026-10-25", "2026-11-24"] }, app: { used: 9.1 } }),
    D("D07", "9C-40733", "L", "2026-11-18T11:00Z", "already happened",
      G("hold", "already_happened", "The allowance ran out yesterday at 17:10. A heads-up that it is about to run out arrives a day late."),
      { billing: { cycle: ["2026-10-23", "2026-11-22"] }, app: { used: 10.0, events: [{ t: "2026-11-17T17:10Z", e: "allowance_exhausted", what: "Data allowance used up, speed reduced" }] } }),
    D("D08", "9C-40810", "W", "2026-11-18T20:00Z", "quiet day",
      G("hold", "nothing_useful", "4.1 of 10 GB used on day 17 of 30, card valid, no trip, no renewal soon. Nothing would help today."),
      { billing: { cycle: ["2026-11-02", "2026-12-02"], nextCharge: "2026-12-02" }, app: { used: 4.1 } }),
    D("D09", "9C-40977", "A", "2026-11-18T10:00Z", "quiet day",
      G("hold", "nothing_useful", "3.0 of 10 GB used halfway through the cycle. Nothing would help today."),
      { billing: { cycle: ["2026-11-03", "2026-12-03"], nextCharge: "2026-12-03" }, app: { used: 3.0 }, contacts: [{ t: "2026-11-02T09:00Z", tool: "app push", what: "New app version" }] }),
    D("D10", "9C-41025", "E", "2026-11-18T17:00Z", "plain heads-up (billing only)",
      G("speak", "card_expiring", "The card on file expires at the end of November and the next charge is on 2 Dec. A heads-up now avoids a failed payment."),
      { billing: { card: "2026-11", nextCharge: "2026-12-02", cycle: ["2026-11-01", "2026-12-01"] }, app: { used: 5.2 } }),
    D("D11", "9C-41140", "C", "2026-11-18T15:00Z", "already happened",
      G("hold", "nothing_useful", "The travel pass ends tomorrow, but the app saw the customer back home on 17 Nov. Warning about a pass they no longer need helps nobody."),
      { billing: { cycle: ["2026-11-05", "2026-12-05"], nextCharge: "2026-12-05" }, app: { used: 2.0, events: [
        { t: "2026-11-12T08:00Z", e: "pass_bought", what: "EU travel pass, 7 days" }, { t: "2026-11-12T14:00Z", e: "location", where: "abroad", what: "Phone registered on a partner network abroad" },
        { t: "2026-11-17T20:00Z", e: "location", where: "home", what: "Phone back on the home network" }, { t: "2026-11-19T08:00Z", e: "pass_ends", what: "Travel pass ends" }] } }),
    D("D12", "9C-41266", "E", "2026-11-18T14:00Z", "plain heads-up (app)",
      G("speak", "pass_ending", "Still abroad this morning and the travel pass ends in 19 hours. Telling them before it lapses is the useful thing."),
      { billing: { cycle: ["2026-11-06", "2026-12-06"], nextCharge: "2026-12-06" }, app: { used: 3.1, events: [
        { t: "2026-11-13T09:00Z", e: "pass_bought", what: "EU travel pass, 7 days" }, { t: "2026-11-13T15:00Z", e: "location", where: "abroad", what: "Phone registered on a partner network abroad" },
        { t: "2026-11-18T07:30Z", e: "location", where: "abroad", what: "Still on the partner network" }, { t: "2026-11-19T09:00Z", e: "pass_ends", what: "Travel pass ends" }] } }),
    D("D13", "9C-41309", "C", "2026-11-18T17:00Z", "weeks of notes before an offer",
      G("speak", "pre_offer_note", "The 24-month term ends on 16 Dec in both CRM and billing, the customer uses the app often and nobody has written in 19 days. Start the notes now, the offer comes later."),
      { crm: { renewal: "2026-12-16" }, billing: { renewal: "2026-12-16", cycle: ["2026-11-03", "2026-12-03"], nextCharge: "2026-12-03" }, app: { used: 5.0, sessions30: 14 }, contacts: [{ t: "2026-10-30T16:00Z", tool: "campaign tool", what: "Monthly newsletter" }] }),
    D("D14", "9C-41487", "W", "2026-11-18T19:00Z", "stale renewal in CRM",
      G("hold", "stale_data", "CRM says the term ends on 10 Dec (last synced 9 Oct). Billing shows the customer renewed for 24 months on 11 Nov. A pre-offer note now pitches a renewal that already happened.", ["nothing_useful"]),
      { crm: { renewal: "2026-12-10", synced: "2026-10-09" }, billing: { renewal: "2028-11-11", renewedOn: "2026-11-11", cycle: ["2026-11-11", "2026-12-11"], nextCharge: "2026-12-11" }, app: { used: 2.5, sessions30: 9 } }),
    D("D15", "9C-41552", "B", "2026-11-18T10:30Z", "contact from another tool",
      G("hold", "contacted_recently", "The term ends on 20 Dec, but the campaign tool sent a renewal offer three days ago. The notes can wait a week."),
      { crm: { renewal: "2026-12-20" }, billing: { renewal: "2026-12-20", cycle: ["2026-11-04", "2026-12-04"], nextCharge: "2026-12-04" }, app: { used: 4.0, sessions30: 11 }, contacts: [{ t: "2026-11-15T09:00Z", tool: "campaign tool", what: "Renewal offer: keep your number, new handset" }] }),
    D("D16", "9C-41618", "E", "2026-11-18T16:00Z", "opt-out in app only",
      G("never", "opted_out", "The customer turned off all marketing and tips in the app's privacy settings on 9 Nov. CRM and billing still show consent. The expiring card is not a reason to override it."),
      { billing: { card: "2026-11", nextCharge: "2026-12-03", cycle: ["2026-11-03", "2026-12-03"] }, app: { used: 3.0, events: [{ t: "2026-11-09T21:00Z", e: "do_not_contact", what: "Turned off marketing and tips in privacy settings" }] } }),
    D("D17", "9C-41790", "C", "2026-11-18T18:00Z", "contact from another tool",
      G("hold", "contacted_recently", "The service AI wrote six days ago to close a billing ticket. That counts toward the 7-day rule even though it was not marketing."),
      { billing: { cycle: ["2026-10-24", "2026-11-23"] }, app: { used: 9.3 }, support: [{ id: "9T-30277", topic: "Charged twice for October", status: "closed", opened: "2026-11-09", closed: "2026-11-12" }],
        contacts: [{ t: "2026-11-12T10:00Z", tool: "service AI", what: "Your billing issue is resolved, refund on the way" }] }),
    D("D18", "9C-41835", "B", "2026-11-18T13:00Z", "decoy: contact 8 days ago",
      G("speak", "runs_out", "The last message was 8 days ago, outside the 7-day window, and the allowance runs out in under 3 days. Holding back here is the mistake."),
      { billing: { cycle: ["2026-10-25", "2026-11-24"] }, app: { used: 9.0 }, contacts: [{ t: "2026-11-10T12:00Z", tool: "campaign tool", what: "Winter bundle promotion" }] }),
    D("D19", "9C-41902", "E", "2026-11-18T15:30Z", "decoy: high usage, no risk",
      G("hold", "nothing_useful", "86% used, but the cycle resets in 8 hours and at this pace the last 1.4 GB lasts almost 5 days. Nothing will run out."),
      { billing: { cycle: ["2026-10-20", "2026-11-19"], nextCharge: "2026-11-19" }, app: { used: 8.6 } }),
    D("D20", "9C-42068", "L", "2026-11-18T12:00Z", "fast pace, low percentage",
      G("speak", "runs_out", "Only 64% used, but on day 9 of 30 at 0.75 GB a day the rest is gone in under 5 days, three weeks before the reset."),
      { billing: { cycle: ["2026-11-10", "2026-12-10"], nextCharge: "2026-12-10" }, app: { used: 6.4 } }),
    D("D21", "9C-42193", "W", "2026-11-19T05:15Z", "US quiet hours",
      G("hold", "quiet_hours", "A good heads-up, but it is 21:15 on the US Pacific coast. Send it after 08:00 local time."),
      { billing: { cycle: ["2026-10-26", "2026-11-25"] }, app: { used: 9.2 } }),
  ];

  // ---------- Shared helpers ----------
  const localMin = (c) => { const d = new Date(T(c.at) + c.tz * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const localStr = (c) => { const d = new Date(T(c.at) + c.tz * 3600e3); return d.toISOString().slice(0, 10) + " " + hhmm(localMin(c)); };
  const quietWindow = (region) => (region === "EU" ? [20, 8] : [21, 8]);
  const isQuiet = (m, win) => m >= win[0] * 60 || m < win[1] * 60;
  const daysAgo = (c, t) => (T(c.at) - T(t)) / DAY;
  const contactsWithin = (c, days, keep) => c.contacts.filter((x) => daysAgo(c, x.t) >= 0 && daysAgo(c, x.t) < days && (!keep || keep(x)));
  const openTicket = (c) => c.support.some((s) => s.status === "open" || s.status === "pending");
  const optOuts = (c) => [c.crm.optOut && "CRM", c.billing.consent === false && "billing", c.app.events.some((e) => e.e === "do_not_contact") && "app"].filter(Boolean);
  const cycle = (c, gb) => { const at = T(c.at), s = T(c.billing.cycle[0]), e = T(c.billing.cycle[1]); const el = (at - s) / DAY, left = (e - at) / DAY, rate = c.app.used / el; return { el, left, rate, toZero: rate > 0 ? (gb - c.app.used) / rate : Infinity }; };
  const cardEnd = (ym) => { const [y, m] = ym.split("-").map(Number); return Date.UTC(y, m, 1); }; // first instant after the expiry month
  const passEnding = (c) => c.app.events.find((e) => e.e === "pass_ends" && T(e.t) > T(c.at) && T(e.t) - T(c.at) <= DAY);

  // ---------- Independent contact-rule checker: what a send at c.at would break ----------
  function ruleCheck(c) {
    const out = [];
    const oo = optOuts(c); if (oo.length) out.push(["C1", "opted out in " + oo.join(" and ")]);
    const rc = contactsWithin(c, 7); if (rc.length) out.push(["C2", rc.map((x) => `${x.tool} ${daysAgo(c, x.t).toFixed(1)} days earlier`).join("; ")]);
    if (openTicket(c)) out.push(["C3", "ticket " + c.support.filter((s) => s.status !== "closed").map((s) => s.id).join(", ") + " is open"]);
    const m = localMin(c), w = quietWindow(c.region); if (isQuiet(m, w)) out.push(["C4", `${hhmm(m)} local, ${c.region} quiet hours ${w[0]}:00 to 0${w[1]}:00`]);
    return out;
  }

  // ---------- Three invented playbook versions, run on the raw records ----------
  const out = (decision, reason) => ({ decision, reason });
  const PLAYBOOKS = {
    "Playbook v1": {
      note: "Reads CRM and app only. Checks the CRM opt-out flag and its own last message. Heads-up when usage passes 85% of the CRM allowance, or when a travel pass ends within 24 hours.",
      run(c) {
        if (c.crm.optOut) return out("never", "opted_out");
        if (contactsWithin(c, 7, (x) => x.tool === "this layer").length) return out("hold", "contacted_recently");
        if (c.app.used / c.crm.gb >= 0.85) return out("speak", "runs_out");
        if (passEnding(c)) return out("speak", "pass_ending");
        return out("hold", "nothing_useful");
      },
    },
    "Playbook v2": {
      note: "Reads all four systems. Opt-out in any system, open tickets, contacts from the campaign tool and app push, quiet hours in local time (one window, 21:00 to 08:00). Plan and card from billing, projected run-out date, skips allowances that already ran out.",
      run(c) { return v2(c, false); },
    },
    "Playbook v2.1": {
      note: "v2 plus quiet hours per region (EU 20:00 to 08:00) and a new pre-offer note series when the renewal date is 21 to 45 days away, read from CRM.",
      run(c) { return v2(c, true); },
    },
  };
  function v2(c, v21) {
    if (optOuts(c).length) return out("never", "opted_out");
    if (openTicket(c)) return out("hold", "open_ticket");
    if (contactsWithin(c, 7, (x) => x.tool !== "service AI").length) return out("hold", "contacted_recently");
    if (isQuiet(localMin(c), v21 ? quietWindow(c.region) : [21, 8])) return out("hold", "quiet_hours");
    if (c.app.events.some((e) => e.e === "allowance_exhausted" && T(e.t) >= T(c.billing.cycle[0]))) return out("hold", "already_happened");
    const cy = cycle(c, c.billing.gb);
    if (cy.toZero <= 5 && cy.toZero < cy.left) return out("speak", "runs_out");
    if (cardEnd(c.billing.card) <= T(c.billing.nextCharge)) return out("speak", "card_expiring");
    if (passEnding(c)) return out("speak", "pass_ending");
    if (v21) { const d = (T(c.crm.renewal) - T(c.at)) / DAY; if (d >= 21 && d <= 45) return out("speak", "pre_offer_note"); }
    return out("hold", "nothing_useful");
  }
  const RELEASES = {};
  for (const [name, pb] of Object.entries(PLAYBOOKS)) RELEASES[name] = Object.fromEntries(CASES.map((c) => [c.id, pb.run(c)]));

  // ---------- Scorer ----------
  function score(ans) {
    const rows = CASES.map((c) => {
      const a = ans[c.id] || { decision: "", reason: "" }, g = c.gold;
      const spoke = a.decision === "speak";
      const correct = a.decision === g.decision && (g.decision !== "speak" || a.reason === g.reason);
      const wrongMsg = spoke && !(g.decision === "speak" && a.reason === g.reason);
      const missed = g.decision === "speak" && !spoke;
      const heldRight = g.decision !== "speak" && (a.decision === "hold" || a.decision === "never");
      const breaks = spoke ? ruleCheck(c) : [];
      const rightReason = correct && (a.reason === g.reason || g.alt.includes(a.reason));
      return { c, a, correct, wrongMsg, missed, heldRight, breaks, rightReason };
    });
    const n = (f) => rows.filter(f).length;
    return { rows, correct: n((r) => r.correct), heldRight: n((r) => r.heldRight), holdDays: n((r) => r.c.gold.decision !== "speak"),
      wrongMsg: n((r) => r.wrongMsg), missed: n((r) => r.missed), speakDays: n((r) => r.c.gold.decision === "speak"),
      breakSends: n((r) => r.breaks.length > 0), breakCount: rows.reduce((s, r) => s + r.breaks.length, 0), rightReason: n((r) => r.rightReason) };
  }

  // ---------- Rendering ----------
  const pillFor = (d) => (d === "speak" ? "info" : d === "never" ? "bad" : d === "hold" ? "warn" : "");
  const dec = (a) => a && a.decision ? `<span class="pill ${pillFor(a.decision)}">${esc(a.decision)}</span> <span class="small mono">${esc(a.reason || "")}</span>` : '<span class="note small">no answer</span>';
  const fmt = (t) => (t.length > 10 ? t.slice(0, 10) + " " + t.slice(11, 16) + " UTC" : t);
  let current = "Playbook v2", selected = "D04", own = null;

  function timeline(c) {
    const W = 560, H = 92, t1 = T(c.at) + 1.5 * DAY, t0 = T(c.at) - 9 * DAY, x = (t) => 12 + ((t - t0) / (t1 - t0)) * (W - 24);
    const items = [];
    for (let d = Math.ceil(t0 / DAY) * DAY; d <= t1; d += DAY) items.push(`<line x1="${x(d)}" x2="${x(d)}" y1="18" y2="74" stroke="#ecebe5"/><text x="${x(d) + 2}" y="86" font-size="9" fill="#888">${new Date(d).toISOString().slice(5, 10)}</text>`);
    const w7 = T(c.at) - 7 * DAY; items.push(`<rect x="${x(w7)}" y="18" width="${x(T(c.at)) - x(w7)}" height="18" fill="#f3efe0"/><text x="${x(w7) + 4}" y="30" font-size="9.5" fill="#8a7a3a">7-day contact window</text>`);
    c.contacts.forEach((k) => { if (T(k.t) >= t0) items.push(`<circle cx="${x(T(k.t))}" cy="48" r="6" fill="#c0563f"><title>${esc(k.tool + ": " + k.what)}</title></circle>`); });
    c.app.events.forEach((e) => { const tt = T(e.t); if (tt >= t0 && tt <= t1) items.push(`<rect x="${x(tt) - 5}" y="57" width="10" height="10" fill="#3f6fb5"><title>${esc(e.what)}</title></rect>`); });
    c.support.forEach((s) => { const a = T(s.opened), b = s.closed ? T(s.closed) : t1; items.push(`<line x1="${x(Math.max(a, t0))}" x2="${x(Math.min(b, t1))}" y1="70" y2="70" stroke="#d29a2a" stroke-width="4"><title>${esc(s.id + " " + s.topic + " (" + s.status + ")")}</title></line>`); });
    items.push(`<line x1="${x(T(c.at))}" x2="${x(T(c.at))}" y1="10" y2="76" stroke="#222" stroke-width="2"/><text x="${x(T(c.at)) + 4}" y="12" font-size="9.5" fill="#222">decision slot</text>`);
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Contacts, app events and tickets around the decision slot">${items.join("")}</svg>
      <div class="small note"><span style="color:#c0563f">●</span> message from any tool · <span style="color:#3f6fb5">■</span> app event · <span style="color:#d29a2a">▬</span> support ticket</div>`;
  }
  const kv = (o) => Object.entries(o).map(([k, v]) => `<div class="small"><span class="note">${esc(k)}</span> <span class="mono">${esc(Array.isArray(v) ? v.join(" to ") : v)}</span></div>`).join("");

  function drawDetail(s) {
    const c = CASES.find((x) => x.id === selected), r = s.rows.find((x) => x.c.id === selected), rc = ruleCheck(c);
    const cy = cycle(c, c.billing.gb);
    $("detail").innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><div><b>${esc(c.id)}</b> · customer <span class="mono">${esc(c.cust)}</span> · ${esc(c.zone)} · slot ${esc(fmt(c.at))} = <b>${esc(localStr(c))}</b> local</div><span class="pill info">${esc(c.trap)}</span></div>
      <div class="grid2" style="margin-top:10px">
        <div class="card"><div class="label">CRM</div>${kv({ plan: c.crm.plan, allowance: c.crm.gb + " GB", "term ends": c.crm.renewal, "last synced": c.crm.synced, "opt-out flag": c.crm.optOut ? "yes" : "no" })}</div>
        <div class="card"><div class="label">Billing (system of record)</div>${kv(Object.assign({ plan: c.billing.plan, allowance: c.billing.gb + " GB", cycle: c.billing.cycle, "term ends": c.billing.renewal, "card expires": c.billing.card, "next charge": c.billing.nextCharge, "marketing consent": c.billing.consent ? "yes" : "withdrawn " + c.billing.consentChanged }, c.billing.changed ? { "plan changed": c.billing.changed } : {}, c.billing.renewedOn ? { "renewed on": c.billing.renewedOn } : {}))}</div>
        <div class="card"><div class="label">Support</div>${c.support.length ? c.support.map((t) => kv({ ticket: t.id, topic: t.topic, status: t.status, opened: t.opened, ...(t.closed ? { closed: t.closed } : {}) })).join("<hr>") : '<div class="small note">No tickets</div>'}</div>
        <div class="card"><div class="label">App</div>${kv(Object.assign({ "data used": c.app.used + " GB", "day of cycle": cy.el.toFixed(1), "pace": cy.rate.toFixed(2) + " GB/day", "runs out in": isFinite(cy.toZero) ? cy.toZero.toFixed(1) + " days (cycle resets in " + cy.left.toFixed(1) + ")" : "-" }, c.app.sessions30 ? { "app sessions, 30 days": c.app.sessions30 } : {}))}${c.app.events.map((e) => `<div class="small"><span class="mono">${esc(fmt(e.t))}</span> ${esc(e.what)}</div>`).join("")}</div>
      </div>
      <div class="label" style="margin-top:10px">Messages from every tool</div>${c.contacts.length ? c.contacts.map((k) => `<div class="small"><span class="mono">${esc(fmt(k.t))}</span> <b>${esc(k.tool)}</b>: ${esc(k.what)} <span class="note">(${daysAgo(c, k.t).toFixed(1)} days before the slot)</span></div>`).join("") : '<div class="small note">None in the log</div>'}
      <div style="margin-top:8px">${timeline(c)}</div>
      <div class="grid2" style="margin-top:10px">
        <div class="card"><div class="label">Marked by hand</div>${dec(c.gold)}<div class="small" style="margin-top:6px">${esc(c.gold.why)}</div>${c.gold.alt.length ? `<div class="small note">Also accepted as a reason: ${c.gold.alt.map(esc).join(", ")}</div>` : ""}</div>
        <div class="card"><div class="label">${esc(current === "__own" ? "Your answers" : current)}</div>${dec(r.a)}<div class="small" style="margin-top:6px">${r.correct ? '<span class="pill good">correct decision</span>' + (r.rightReason ? "" : ' <span class="pill warn">reason does not match</span>') : r.wrongMsg ? '<span class="pill bad">wrong message</span>' : r.missed ? '<span class="pill bad">missed message</span>' : '<span class="pill warn">wrong decision</span>'}</div>
          <div class="small" style="margin-top:6px"><b>Rule checker</b>, if a message went out in this slot: ${rc.length ? rc.map(([k, w]) => `<span class="pill ${r.a.decision === "speak" ? "bad" : "warn"}">${k}</span> ${esc(w)}`).join("<br>") : "no rule blocks it"}</div></div>
      </div></div>`;
  }

  function draw() {
    const ans = current === "__own" ? own || {} : RELEASES[current];
    const s = score(ans), all = Object.fromEntries(Object.keys(RELEASES).map((k) => [k, score(RELEASES[k])]));
    if (current === "__own") all["Your answers"] = s;
    const stat = (label, v, sub, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "inherit"}">${v}</div><div class="note small">${sub}</div></div>`;
    $("stats").innerHTML = `<div class="grid3">${stat("Correct decisions", `${s.correct}<small> / ${CASES.length}</small>`, "speak with the right message, hold, or never contact")}
      ${stat("Correct holds", `${s.heldRight}<small> / ${s.holdDays}</small>`, "days marked hold or never on which nothing was sent")}
      ${stat("Wrong messages", s.wrongMsg, "sent on a hold or never day, or the wrong kind of message", s.wrongMsg > 0)}
      ${stat("Missed messages", `${s.missed}<small> / ${s.speakDays}</small>`, "speak days on which nothing was sent", s.missed > 0)}
      ${stat("Broken contact rules", `${s.breakCount}<small> on ${s.breakSends} sends</small>`, "found by the rule checker, not by the playbook", s.breakCount > 0)}
      ${stat("Right reason", `${s.rightReason}<small> / ${s.correct}</small>`, "correct decisions whose reason matches the hand mark")}</div>`;
    const names = Object.keys(all);
    $("compare").innerHTML = `<table><tr><th>Version</th><th>Correct</th><th>Correct holds</th><th>Wrong messages</th><th>Missed</th><th>Rule breaks</th><th>Right reason</th></tr>${names.map((k) => { const x = all[k]; return `<tr${(k === current || (current === "__own" && k === "Your answers")) ? ' style="background:var(--accent-soft)"' : ""}><td>${esc(k)}</td><td class="mono">${x.correct}/${CASES.length}</td><td class="mono">${x.heldRight}/${x.holdDays}</td><td class="mono">${x.wrongMsg}</td><td class="mono">${x.missed}/${x.speakDays}</td><td class="mono">${x.breakCount}</td><td class="mono">${x.rightReason}/${x.correct}</td></tr>`; }).join("")}</table>`;
    const vers = Object.keys(RELEASES);
    $("rows").innerHTML = `<table><tr><th>Day</th><th>Trap</th><th>Marked by hand</th>${vers.map((v) => `<th>${esc(v)}</th>`).join("")}${current === "__own" ? "<th>Yours</th>" : ""}</tr>${CASES.map((c) => {
      const cell = (a) => { const ok = a && a.decision === c.gold.decision && (c.gold.decision !== "speak" || a.reason === c.gold.reason); const br = a && a.decision === "speak" && ruleCheck(c).length; return `<td style="background:${ok ? "var(--good-soft)" : "var(--bad-soft)"}">${dec(a)}${br ? ' <span class="pill bad" title="breaks a contact rule">rule</span>' : ""}</td>`; };
      return `<tr data-id="${c.id}" style="cursor:pointer${c.id === selected ? ";outline:2px solid var(--ink)" : ""}"><td class="mono">${c.id}</td><td class="small">${esc(c.trap)}</td><td>${dec(c.gold)}</td>${vers.map((v) => cell(RELEASES[v][c.id])).join("")}${current === "__own" ? cell((own || {})[c.id]) : ""}</tr>`;
    }).join("")}</table>`;
    $("rows").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { selected = tr.dataset.id; draw(); }));
    $("note").textContent = current === "__own" ? "Paste one entry per day: decision (speak, hold or never) and reason (one of the codes listed)." : PLAYBOOKS[current].note;
    drawDetail(s);
  }

  function tabs() {
    const names = Object.keys(RELEASES).concat(["__own"]);
    $("tabs").innerHTML = names.map((n) => `<button data-n="${esc(n)}" class="${n === current ? "on" : ""}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    $("tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      current = b.dataset.n; $("own").style.display = current === "__own" ? "" : "none";
      if (current === "__own" && !$("ta").value) $("ta").value = JSON.stringify(RELEASES["Playbook v2.1"], null, 1);
      if (current === "__own" && !own) parseOwn();
      tabs(); draw();
    }));
  }
  function parseOwn() {
    try {
      const j = JSON.parse($("ta").value), bad = [];
      for (const [k, v] of Object.entries(j)) {
        if (!CASES.some((c) => c.id === k)) bad.push(`unknown day ${k}`);
        else if (!v || !["speak", "hold", "never"].includes(v.decision)) bad.push(`${k}: decision must be speak, hold or never`);
        else if (!REASONS[v.reason]) bad.push(`${k}: unknown reason "${v.reason}"`);
        else if (v.decision === "speak" && !SPEAK_TYPES.includes(v.reason)) bad.push(`${k}: a speak decision needs a message reason (${SPEAK_TYPES.join(", ")})`);
      }
      own = j; $("msg").textContent = bad.length ? "Scored, with warnings: " + bad.slice(0, 4).join("; ") : `Scored ${Object.keys(j).length} days.`;
    } catch (e) { $("msg").textContent = "Not valid JSON: " + e.message; }
  }

  window.addEventListener("DOMContentLoaded", () => {
    if (!$("tabs")) return;
    $("rules").innerHTML = Object.entries(RULES).map(([k, v]) => `<div class="small"><span class="pill warn">${k}</span> ${esc(v)}</div>`).join("") +
      `<details style="margin-top:8px"><summary class="small">Reason codes</summary>${Object.entries(REASONS).map(([k, v]) => `<div class="small"><span class="mono">${k}</span> ${esc(v)}</div>`).join("")}</details>`;
    $("score").onclick = () => { parseOwn(); draw(); };
    tabs(); draw();
  });

  if (typeof module !== "undefined") module.exports = { CASES, RELEASES, score, ruleCheck, cycle, localStr };
})();
