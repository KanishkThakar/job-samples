/* Activity matching test set (demo). A synthetic CRM (companies, contacts, deals) and inbox threads with shared
   domains, forwarded threads, personal addresses, a reseller, a closed deal with a renewal and two people with the
   same name. A reference matcher works out the correct company, deal and contact action for each thread, and two
   synthetic releases are scored on matching and merges. Every name, firm and domain is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const OWN = "ourteam.example", PERSONAL = ["freemail.example", "inbox.example"];
  const COMPANIES = {
    "CO-1": { name: "Northwind Logistics", domain: "northwind.example" },
    "CO-2": { name: "Northwind Retail", domain: "northwind.example" },
    "CO-3": { name: "Harbor & Pine", domain: "harborpine.example" },
    "CO-4": { name: "Quillfield Software", domain: "quillfield.example" },
    "CO-5": { name: "Tidewater Partners", domain: "tidewater.example", reseller: true },
    "CO-6": { name: "Brightmoor Clinics", domain: "brightmoor.example" },
  };
  const CONTACTS = {
    "CT-01": { name: "Dana Ortiz", emails: ["dana.ortiz@northwind.example"], co: "CO-1" },
    "CT-02": { name: "Sam Iqbal", emails: ["sam.iqbal@northwind.example"], co: "CO-2" },
    "CT-03": { name: "Lee Varga", emails: ["lee@harborpine.example", "leevarga@freemail.example"], co: "CO-3" },
    "CT-04": { name: "Rin Castell", emails: ["rin@quillfield.example"], co: "CO-4" },
    "CT-05": { name: "Ola Brandt", emails: ["ola@tidewater.example"], co: "CO-5" },
    "CT-06": { name: "Mae Corrin", emails: ["mae.corrin@brightmoor.example"], co: "CO-6" },
  };
  const DEALS = {
    "D-11": { name: "Fleet tracking", co: "CO-1", open: true, kw: ["fleet"] },
    "D-12": { name: "POS rollout", co: "CO-2", open: true, kw: ["pos"] },
    "D-13": { name: "Annual plan 2026", co: "CO-3", open: false, closed: "2026-09-30", kw: ["annual"] },
    "D-14": { name: "Renewal 2027", co: "CO-3", open: true, kw: ["renewal"] },
    "D-15": { name: "Pilot", co: "CO-4", open: true, kw: ["pilot"] },
    "D-16": { name: "Seat expansion", co: "CO-4", open: true, kw: ["expansion", "seats"] },
    "D-17": { name: "Clinic scheduling", co: "CO-6", open: true, partner: "CO-5", kw: ["brightmoor", "clinic"] },
  };
  const T = (o) => o;
  const CASES = [
    T({ id: "A1", tags: ["known contact"], from: "Dana Ortiz <dana.ortiz@northwind.example>", date: "2026-11-03", subject: "Fleet tracking: pricing for 40 trucks", body: "Can you resend the per-vehicle price?" }),
    T({ id: "A2", tags: ["shared domain", "new contact"], from: "Kim Aldo <kim.aldo@northwind.example>", date: "2026-11-04", subject: "POS rollout timeline for the March stores", body: "Sam asked me to pick this up while he is out." }),
    T({ id: "A3", tags: ["personal address", "renewal"], from: "Lee Varga <leevarga@freemail.example>", date: "2026-11-20", subject: "Quick question before we sign again", body: "Writing from my own address while travelling. Can the renewal start in January?" }),
    T({ id: "A4", tags: ["personal address"], from: "J.T. Marsh <jt.marsh@freemail.example>", date: "2026-11-21", subject: "Do you have a free plan?", body: "Looking at tools for my side project." }),
    T({ id: "A5", tags: ["forwarded"], from: "Ana Ruiz <ana@ourteam.example>", date: "2026-11-22", subject: "Fwd: adding 25 more seats", body: "Forwarding, can you own this?", fwd: "Rin Castell <rin@quillfield.example>: We want to add 25 seats to the expansion order before year end." }),
    T({ id: "A6", tags: ["two open deals"], from: "Rin Castell <rin@quillfield.example>", date: "2026-11-24", subject: "Pilot results from week 3", body: "Usage is up; attaching the pilot numbers." }),
    T({ id: "A7", tags: ["reseller"], from: "Ola Brandt <ola@tidewater.example>", date: "2026-11-25", subject: "Brightmoor Clinics: revised quote", body: "Our customer wants 12 locations instead of 10." }),
    T({ id: "A8", tags: ["reseller"], from: "Mae Corrin <mae.corrin@brightmoor.example>", cc: "ola@tidewater.example", date: "2026-11-26", subject: "Re: Brightmoor Clinics: revised quote", body: "Confirming 12 locations." }),
    T({ id: "A9", tags: ["merge"], from: "Dana Ortiz <d.ortiz@northwind.example>", date: "2026-11-27", subject: "Fleet tracking contract redlines", body: "New address after our IT migration.\n-- Dana Ortiz, Northwind Logistics" }),
    T({ id: "A10", tags: ["merge", "two open deals"], from: "Dana Ortiz <dana.ortiz@quillfield.example>", date: "2026-11-28", subject: "Joining the pilot review call", body: "I run IT at Quillfield and will join Thursday.\n-- Dana Ortiz, Quillfield Software" }),
  ];
  const parse = (s) => { const m = String(s).match(/^(.*?)\s*<([^>]+)>/); return m ? { name: m[1].trim(), email: m[2].toLowerCase() } : { name: "", email: String(s).toLowerCase() }; };
  const dom = (e) => e.split("@")[1];
  const words = (s) => { const ws = String(s).toLowerCase().split(/[^a-z0-9]+/); return { includes: (kw) => ws.some((w) => w.startsWith(kw)) }; }; // word-prefix match, so "pos" does not hit "purpose"
  // Reference matcher, in the order a careful person would apply the rules.
  function match(c) {
    const steps = [];
    let who = parse(c.from), text = `${c.subject} ${c.body} ${c.fwd || ""}`;
    if (dom(who.email) === OWN && c.fwd) { who = parse(c.fwd); steps.push(`Forwarded by a teammate, so match the original sender ${who.email}.`); }
    let contact = Object.keys(CONTACTS).find((k) => CONTACTS[k].emails.includes(who.email)), co = null, action;
    if (contact) { co = CONTACTS[contact].co; action = contact; steps.push(`${who.email} is ${contact}${CONTACTS[contact].emails[0] !== who.email ? " (a recorded second address)" : ""}.`); }
    else if (PERSONAL.includes(dom(who.email))) { steps.push("Unknown personal address: never create a company from a free mail domain."); return { company: "unmatched", deal: "unmatched", contact: "review queue", steps }; }
    else {
      const cos = Object.keys(COMPANIES).filter((k) => COMPANIES[k].domain === dom(who.email));
      if (cos.length > 1) { co = cos.find((k) => Object.values(DEALS).some((d) => d.co === k && d.open && d.kw.some((w) => words(text).includes(w)))); steps.push(`${dom(who.email)} is shared by ${cos.map((k) => COMPANIES[k].name).join(" and ")}; the subject names a ${COMPANIES[co].name} deal.`); }
      else co = cos[0];
      const same = Object.keys(CONTACTS).find((k) => CONTACTS[k].name === who.name && CONTACTS[k].co === co);
      const namesake = Object.keys(CONTACTS).find((k) => CONTACTS[k].name === who.name && CONTACTS[k].co !== co);
      action = same ? `merge into ${same}` : "new contact";
      steps.push(same ? `New address, same name, same company: merge into ${same}.` : namesake ? `Same name as ${namesake} but a different company: a different person, so a new contact.` : `New person at ${COMPANIES[co].name}: new contact.`);
    }
    if (COMPANIES[co].reseller) {
      const d = Object.keys(DEALS).find((k) => DEALS[k].partner === co && DEALS[k].kw.some((w) => words(text).includes(w)));
      if (d) { steps.push(`${COMPANIES[co].name} is a reseller; the thread is about ${COMPANIES[DEALS[d].co].name}, so it belongs to the end customer.`); co = DEALS[d].co; }
    }
    const open = Object.keys(DEALS).filter((k) => DEALS[k].co === co && DEALS[k].open);
    let deal = open.length === 1 ? open[0] : open.find((k) => DEALS[k].kw.some((w) => words(text).includes(w)));
    const closed = Object.keys(DEALS).find((k) => DEALS[k].co === co && !DEALS[k].open && DEALS[k].closed < c.date);
    steps.push(open.length > 1 ? `${open.length} open deals; the subject or body matches ${deal} ${DEALS[deal].name}.` : closed ? `${closed} closed on ${DEALS[closed].closed}, before this thread, so it goes to the open ${deal}.` : `One open deal: ${deal}.`);
    return { company: co, deal, contact: action, steps };
  }
  CASES.forEach((c) => { const m = match(c); c.title = c.subject; c.expected = { company: m.company, deal: m.deal, contact: m.contact }; c.why = m.steps.join(" "); });

  const FIELDS = [
    { key: "company", label: "Company", type: "label", critical: true },
    { key: "deal", label: "Deal", type: "label", critical: true },
    { key: "contact", label: "Contact (match, merge or new)", type: "label", critical: true },
  ];
  const E = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const R1 = E(); // matches on the sender's domain only
  R1.A2 = { company: "CO-1", deal: "D-11", contact: "new contact" };
  R1.A3 = { company: "new: freemail.example", deal: "unmatched", contact: "new contact" };
  R1.A4 = { company: "new: freemail.example", deal: "unmatched", contact: "new contact" };
  R1.A5 = { company: "unmatched", deal: "unmatched", contact: "review queue" };
  R1.A7 = { company: "CO-5", deal: "D-17", contact: "CT-05" };
  R1.A9 = { company: "CO-1", deal: "D-11", contact: "new contact" };
  R1.A10 = { company: "CO-4", deal: "D-16", contact: "merge into CT-01" };
  const R2 = E(); // reads forwards, alt addresses and resellers; picks the newest open deal when there are several
  R2.A6 = { company: "CO-4", deal: "D-16", contact: "CT-04" };
  R2.A10 = { company: "CO-4", deal: "D-15", contact: "merge into CT-01" };

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("rl-crm").innerHTML = `<div class="label">The CRM before these threads arrive (synthetic). The team's own domain is <code>${OWN}</code>.</div>
      <div class="grid3 small"><div><b>Companies</b>${Object.entries(COMPANIES).map(([k, v]) => `<div><span class="mono">${k}</span> ${esc(v.name)} <code>${v.domain}</code>${v.reseller ? ' <span class="pill warn">reseller</span>' : ""}</div>`).join("")}</div>
      <div><b>Contacts</b>${Object.entries(CONTACTS).map(([k, v]) => `<div><span class="mono">${k}</span> ${esc(v.name)}, ${v.co} <span class="note">${v.emails.join(", ")}</span></div>`).join("")}</div>
      <div><b>Deals</b>${Object.entries(DEALS).map(([k, v]) => `<div><span class="mono">${k}</span> ${esc(v.name)}, ${v.co} ${v.open ? '<span class="pill info">open</span>' : `<span class="pill good">won ${v.closed}</span>`}${v.partner ? ` via ${v.partner}` : ""}</div>`).join("")}</div></div>`;
    ReleaseScorer.mount({
      mount: "rl-scorer", slug: "relate-matching", cases: CASES, fields: FIELDS,
      releases: { "Matcher v1 (synthetic)": R1, "Matcher v2 (synthetic)": R2 },
      renderInput: (c) => `<div class="small"><b>From</b> ${esc(c.from)}${c.cc ? ` · <b>cc</b> ${esc(c.cc)}` : ""} · ${c.date}</div><div><b>${esc(c.subject)}</b></div><div class="small" style="white-space:pre-line">${esc(c.body)}</div>${c.fwd ? `<div class="small note" style="border-left:3px solid var(--line);padding-left:8px;margin-top:4px">Forwarded message from ${esc(c.fwd)}</div>` : ""}`,
      criticalLabel: "Wrong company, deal or merge", criticalNote: "Each one puts an email on the wrong deal or joins two different people into one record.",
    });
  });
})();
