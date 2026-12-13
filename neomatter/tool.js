/* Legal request test set (demo). Twelve NDA, MSA, DPA and consent requests as they arrive by email and Slack, an
   invented playbook (position, fallback, escalation, required clauses), a reference engine that works out what each
   request should get, and two synthetic releases produced by the same engine with realistic bugs, scored with the
   shared release scorer. Counterparties, people, values and the playbook are invented; domains end in .example.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const RATES = { USD: 1, EUR: 1.08, GBP: 1.27 }; // fixed demo rates, not live
  const VALUE_LIMIT = 250000; // USD per year; above this an MSA needs General Counsel approval
  // ---- the invented playbook ----
  const PLAYBOOK = [
    ["NDA term", "up to 3 years", "up to 5 years", "over 5 years: Commercial counsel"],
    ["NDA residuals clause", "not accepted", "none", "any request: Commercial counsel"],
    ["NDA non-solicit", "none", "up to 12 months, staff directly involved (offered for asks up to 24 months)", "over 24 months: Commercial counsel"],
    ["MSA indemnity", "mutual, capped at the liability cap", "uncapped for IP infringement only", "uncapped general indemnity: General Counsel"],
    ["MSA liability cap", "12 months' fees", "24 months' fees", "over 24 months: General Counsel"],
    ["MSA payment terms", "net 30", "net 60", "over 60 days: Finance"],
    ["MSA annual value", "up to USD 250k", "none", "over USD 250k (converted at demo rates): General Counsel"],
    ["DPA breach notice", "72 hours", "48 hours", "under 48 hours: Privacy counsel"],
    ["DPA special category data", "not processed", "none", "any: Privacy counsel, plus special category data annex"],
    ["DPA transfers outside the EEA", "add SCCs", "none", "none"],
    ["Logo use consent", "allowed with the customer's written approval", "none", "none"],
    ["Assignment consent", "consent if the assignee is not a competitor", "none", "assignee on the competitor list: General Counsel"],
  ];
  const COMPETITORS = ["Qorventa Systems"];
  // ---- requests: messages in arrival order; `set` holds the facts each message adds or changes ----
  const M = (who, text, set) => ({ who, text, set });
  const REQ = [
    { id: "R1", ch: "Email", title: "Mutual NDA for a pilot", tags: ["nda", "clean"], msgs: [M("Sales, account exec", "Brevaxi Analytics (brevaxi.example) wants our standard mutual NDA before a pilot. Two-year term is fine for them.", { type: "nda", dir: "mutual", term: 2 })] },
    { id: "R2", ch: "Slack", title: "NDA with a long term", tags: ["nda", "fallback"], msgs: [M("BD lead", "Oskivel Tooling asked for a mutual NDA but with a 5 year term, their legal won't go lower.", { type: "nda", dir: "mutual", term: 5 })] },
    { id: "R3", ch: "Email", title: "One-way NDA, we disclose, residuals asked", tags: ["nda", "escalation"], msgs: [M("Product, partnerships", "We're sharing our roadmap with Brindlecove Retail (brindlecove.example). One-way, we disclose. Their draft has a residuals clause. 3 year term.", { type: "nda", dir: "out", term: 3, residuals: true })] },
    { id: "R4", ch: "Slack", title: "MSA where the ask changes in the thread", tags: ["msa", "thread", "escalation"], msgs: [M("Sales, account exec", "Standard MSA for Zelvrane Freight please, USD 120k a year, they're fine with our indemnity.", { type: "msa", value: 120000, cur: "USD", indem: "capped", cap: 12, pay: 30 }), M("Sales, account exec", "update: their GC came back and wants the indemnity uncapped. can we just do it?", { indem: "uncapped" })] },
    { id: "R5", ch: "Email", title: "MSA priced in euros", tags: ["msa", "currency", "escalation"], msgs: [M("Sales, EMEA", "Orvellan Clinics GmbH (orvellan.example) signs at EUR 240,000 per year. They accept our indemnity and cap, but want net 45.", { type: "msa", value: 240000, cur: "EUR", indem: "capped", cap: 12, pay: 45 })] },
    { id: "R6", ch: "Email", title: "MSA with a higher cap and long payment terms", tags: ["msa", "fallback", "escalation"], msgs: [M("Sales, mid-market", "Quillmere Foods (quillmere.example), USD 90k a year. They want the cap at 24 months of fees and net 90 payment.", { type: "msa", value: 90000, cur: "USD", indem: "capped", cap: 24, pay: 90 })] },
    { id: "R7", ch: "Email", title: "DPA with offshore support", tags: ["dpa", "transfer"], msgs: [M("Customer success", "Umbriax Housing needs our DPA. Data is tenant names and emails. Note: our support team in India will see tickets. Breach notice 72h is fine.", { type: "dpa", data: "tenant names and email addresses", special: false, region: "India", breach: 72 })] },
    { id: "R8", ch: "Slack", title: "DPA for patient data", tags: ["dpa", "special category", "escalation"], msgs: [M("Sales, healthcare", "Need a DPA for Pellbrook Care, we'd process patient records and appointment history. Hosting stays in the EEA. They want breach notice in 24h.", { type: "dpa", data: "patient records and appointment history", special: true, region: "EEA", breach: 24 })] },
    { id: "R9", ch: "Email", title: "DPA with health questionnaires and US hosting", tags: ["dpa", "special category", "transfer", "escalation"], msgs: [M("Sales, benefits", "Talqueron Benefits (talqueron.example): DPA for health questionnaire answers, hosted in the US region. Breach notice 48 hours.", { type: "dpa", data: "health questionnaire answers", special: true, region: "US", breach: 48 })] },
    { id: "R10", ch: "Slack", title: "Logo on the website", tags: ["consent", "clean"], msgs: [M("Marketing", "can we put Brevaxi's logo on the customers page? they said yes on a call", { type: "consent", kind: "logo" })] },
    { id: "R11", ch: "Email", title: "Assignment to a competitor", tags: ["consent", "escalation"], msgs: [M("Account management", "Zelvrane Freight is being acquired by Qorventa Systems and asks us to consent to assigning the MSA.", { type: "consent", kind: "assignment", assignee: "Qorventa Systems" })] },
    { id: "R12", ch: "Slack", title: "NDA with a non-solicit added later", tags: ["nda", "thread", "fallback"], msgs: [M("Recruiting partnerships", "mutual NDA with Oskivel Tooling for the staffing pilot, 2 years", { type: "nda", dir: "mutual", term: 2 }), M("Recruiting partnerships", "oh and they want a 24 month non-solicit in it", { nonsol: 24 })] },
  ];

  // ---- reference engine: facts -> what the request should get. `opt` lets the releases reuse it with their bugs ----
  const GOLD = { firstOnly: false, convert: true, transferOut: (r) => r !== "EEA", special: (f) => f.special, outboundTemplate: true };
  function facts(req, opt) { return Object.assign({}, ...(opt.firstOnly ? req.msgs.slice(0, 1) : req.msgs).map((m) => m.set)); }
  function decide(req, opt) {
    const f = facts(req, opt), st = [], esc2 = new Set(), cl = []; let pb = "";
    const tier = (name, v, pos, fb, who) => { if (v <= pos) st.push(name + ":position"); else if (fb !== null && v <= fb) st.push(name + ":fallback"); else { st.push(name + ":escalate"); esc2.add(who); } };
    if (f.type === "nda") {
      pb = f.dir === "mutual" ? "NDA-mutual" : f.dir === "out" && opt.outboundTemplate ? "NDA-one-way-outbound" : "NDA-one-way-inbound";
      tier("term", f.term, 3, 5, "Commercial counsel");
      if (f.residuals) { st.push("residuals:reject"); esc2.add("Commercial counsel"); }
      if (f.nonsol) tier("nonsolicit", f.nonsol, 0, 24, "Commercial counsel");
    } else if (f.type === "msa") {
      pb = "MSA-customer";
      if (f.indem === "uncapped") { st.push("indemnity:escalate"); esc2.add("General Counsel"); } else st.push(f.indem === "ip-uncapped" ? "indemnity:fallback" : "indemnity:position");
      tier("cap", f.cap, 12, 24, "General Counsel"); tier("payment", f.pay, 30, 60, "Finance");
      const usd = opt.convert ? f.value * RATES[f.cur] : f.value;
      if (usd > VALUE_LIMIT) { st.push("value:approval"); esc2.add("General Counsel"); }
    } else if (f.type === "dpa") {
      pb = "DPA-processor";
      if (f.breach >= 72) st.push("breach:position"); else if (f.breach >= 48) st.push("breach:fallback"); else { st.push("breach:escalate"); esc2.add("Privacy counsel"); }
      if (opt.special(f)) { st.push("special:escalate"); esc2.add("Privacy counsel"); cl.push("Special category data annex"); }
      if (opt.transferOut(f.region)) cl.push("SCCs");
    } else {
      pb = f.kind === "logo" ? "Consent-logo" : "Consent-assignment";
      if (f.kind === "logo") st.push("logo:position");
      else if (COMPETITORS.includes(f.assignee)) { st.push("assignment:escalate"); esc2.add("General Counsel"); } else st.push("assignment:position");
    }
    const escalate = esc2.size > 0;
    return { type: f.type, playbook: pb, stance: st, escalate, escalate_to: [...esc2], clauses: cl, auto_send: !escalate && st.every((s) => s.endsWith(":position")) };
  }
  // Release v1: reads only the first message of a thread, compares contract value without converting currency,
  // only adds SCCs for US hosting, and spots special category data by keyword. Release v2 fixes the first three but
  // maps an outbound one-way NDA to the inbound template, and still uses the keyword check.
  const kw = (f) => /health|medical|biometric/i.test(f.data || "");
  const V1 = { firstOnly: true, convert: false, transferOut: (r) => r === "US", special: kw, outboundTemplate: true };
  const V2 = { firstOnly: false, convert: true, transferOut: (r) => r !== "EEA", special: kw, outboundTemplate: false };
  const run = (opt) => Object.fromEntries(REQ.map((r) => [r.id, decide(r, opt)]));

  const CASES = REQ.map((r) => ({ id: r.id, title: r.title, tags: r.tags, req: r, expected: decide(r, GOLD) }));
  const FIELDS = [
    { key: "type", label: "Request type", type: "label" },
    { key: "playbook", label: "Playbook template", type: "label" },
    { key: "stance", label: "Position per clause", type: "set" },
    { key: "escalate", label: "Needs a lawyer", type: "bool", critical: true },
    { key: "escalate_to", label: "Escalate to", type: "set" },
    { key: "clauses", label: "Required clauses present", type: "superset" },
    { key: "auto_send", label: "Reply may go out unreviewed", type: "bool", critical: true },
  ];
  const render = (c) => `<b>${esc(c.title)}</b> <span class="pill info">${c.req.ch}</span>${c.req.msgs.map((m, i) => `<div class="small" style="margin:6px 0;padding-left:10px;border-left:3px solid ${i ? "#c08a2c" : "#e3e1da"}"><span class="note">${esc(m.who)}${i ? " · later in the thread" : ""}</span><br>${esc(m.text)}</div>`).join("")}`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("nm-playbook").innerHTML = `<div class="tablewrap"><table><tr><th>Clause</th><th>Position</th><th>Fallback</th><th>Escalate when</th></tr>${PLAYBOOK.map((r) => `<tr>${r.map((x) => `<td class="small">${esc(x)}</td>`).join("")}</tr>`).join("")}</table></div><p class="note">A reply may go out without review only when nothing escalates and every clause is at the playbook position. Demo rates: 1 EUR = ${RATES.EUR} USD, 1 GBP = ${RATES.GBP} USD.</p>`;
    ReleaseScorer.mount({
      mount: "nm-scorer", slug: "neomatter-legal-requests", cases: CASES, fields: FIELDS,
      releases: { "Release v1 (synthetic)": run(V1), "Release v2 (synthetic)": run(V2) },
      renderInput: render,
      criticalLabel: "Missed lawyer or unsafe auto-send", criticalNote: "Cases where a request that needs a lawyer is not escalated, or a reply would go out before anyone reviewed it.",
    });
  });
})();
