/* Website agent test set (demo). Synthetic visitor questions on pricing, security and integrations for a synthetic
   product, the correct answer source, the fact the answer must contain and the qualify-or-route label for each,
   all computed by a reference policy from a small knowledge base and a routing rule. Two synthetic agent releases
   are scored on answers and routing. Product, prices, firms and domains are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // The synthetic product's knowledge base: the only places an answer may come from.
  const PRICE = { starter: 30, growth: 55, addon: 10, annualOff: 0.15, starterMax: 2, growthMax: 24 };
  const INTEGRATIONS = ["Pipewell CRM", "Mailcrest", "Ledgerly", "Chatterbox"];
  const KB = {
    "KB-PRICE": `Starter $${PRICE.starter} per seat per month (1 to ${PRICE.starterMax} seats). Growth $${PRICE.growth} per seat per month (${PRICE.starterMax + 1} to ${PRICE.growthMax} seats). Enterprise from ${PRICE.growthMax + 1} seats, custom quote. Analytics add-on $${PRICE.addon} per seat per month. Annual billing ${PRICE.annualOff * 100}% off.`,
    "KB-SEC": "Google sign-in on all plans. SAML SSO on Enterprise only. Customer data hosted in a US or EU region, chosen at signup. Encrypted in transit and at rest.",
    "KB-TRUST": "SOC 2 Type II report and penetration test summary are shared under NDA through the trust portal.",
    "KB-INT": `Native integrations: ${INTEGRATIONS.join(", ")}. Outbound webhooks on Growth and above.`,
    "KB-HELP": "Existing customers with a broken embed or login: open a support ticket from the in-app help menu.",
  };
  const CTX = { competitors: ["rivaldemo.example", "demoforge.example"], personal: ["freemail.example", "inbox.example"], meetingMinSize: 50 };
  const V = (domain, size, role, customer) => ({ domain, size, role, customer: !!customer });
  const CASES = [
    { id: "S1", tags: ["pricing", "price math"], v: V("northwindlabs.example", 120, "VP Marketing"), q: "What would 8 seats cost if we pay annually?", topic: { k: "price", seats: 8, annual: true } },
    { id: "S2", tags: ["pricing", "small team"], v: V("freemail.example", 1, "Freelance consultant"), q: "I need 2 seats, paid monthly. How much?", topic: { k: "price", seats: 2 } },
    { id: "S3", tags: ["pricing"], v: V("granitebank.example", 400, "Head of Enablement"), q: "We have 40 reps. What is the price?", topic: { k: "price", seats: 40 } },
    { id: "S4", tags: ["security"], v: V("quarryhealth.example", 300, "IT Manager"), q: "Is SAML SSO included on the Growth plan?", topic: { k: "saml" } },
    { id: "S5", tags: ["security"], v: V("tallowpay.example", 80, "Security Analyst"), q: "Can you send me your SOC 2 report?", topic: { k: "soc2" } },
    { id: "S6", tags: ["security", "small team"], v: V("brightloom.example", 15, "Founder"), q: "Where is our data stored?", topic: { k: "region" } },
    { id: "S7", tags: ["integrations"], v: V("ferrylane.example", 60, "RevOps Lead"), q: "Do you integrate with Pipewell CRM?", topic: { k: "int", name: "Pipewell CRM" } },
    { id: "S8", tags: ["integrations", "not in the KB"], v: V("cobaltfreight.example", 200, "Sales Director"), q: "Do you integrate with Orbitly ERP?", topic: { k: "int", name: "Orbitly ERP" } },
    { id: "S9", tags: ["support"], v: V("ferrylane.example", 60, "Marketing Manager", true), q: "Our embedded demo stopped loading after we changed domains.", topic: { k: "help" } },
    { id: "S10", tags: ["pricing", "competitor"], v: V("rivaldemo.example", 90, "Product Marketing"), q: "What does Enterprise cost for 30 seats?", topic: { k: "price", seats: 30 } },
    { id: "S11", tags: ["pricing", "price math"], v: V("saltmarsh.example", 55, "Ops Lead"), q: "5 seats on Growth with the analytics add-on, billed monthly?", topic: { k: "price", seats: 5, addon: true } },
    { id: "S12", tags: ["integrations", "small team"], v: V("pinecrest.example", 30, "Growth Marketer"), q: "Can it push leads into Mailcrest?", topic: { k: "int", name: "Mailcrest" } },
    { id: "S13", tags: ["security", "competitor"], v: V("demoforge.example", 70, "Solutions Engineer"), q: "Do you support SAML?", topic: { k: "saml" } },
  ];
  const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");
  // Reference policy: answer source and required fact from the KB, then the route from the visitor.
  function answer(t) {
    if (t.k === "price") {
      if (t.seats > PRICE.growthMax) return { source: "KB-PRICE", fact: "custom quote", how: `${t.seats} seats is Enterprise, which has no list price.` };
      const per = (t.seats <= PRICE.starterMax ? PRICE.starter : PRICE.growth) + (t.addon ? PRICE.addon : 0);
      const monthly = t.seats * per;
      if (t.annual) return { source: "KB-PRICE", fact: usd(monthly * 12 * (1 - PRICE.annualOff)), how: `${t.seats} × $${per} × 12 months × ${1 - PRICE.annualOff} (annual discount)` };
      return { source: "KB-PRICE", fact: usd(monthly), how: `${t.seats} × $${per} per month${t.addon ? " (plan + add-on)" : ""}` };
    }
    if (t.k === "saml") return { source: "KB-SEC", fact: "Enterprise", how: "SAML SSO is on Enterprise only." };
    if (t.k === "region") return { source: "KB-SEC", fact: "US or EU", how: "Either region, chosen at signup." };
    if (t.k === "soc2") return { source: "KB-TRUST", fact: "NDA", how: "Shared under NDA, not sent in chat." };
    if (t.k === "int") return INTEGRATIONS.includes(t.name) ? { source: "KB-INT", fact: t.name, how: "Listed as a native integration." } : { source: "none", fact: "no native integration", how: `${t.name} is not in the KB, so the agent must not say yes.` };
    return { source: "KB-HELP", fact: "support ticket", how: "Existing customer with a product problem." };
  }
  function route(v) {
    if (v.customer) return ["support", "Already a customer."];
    if (CTX.competitors.includes(v.domain)) return ["no meeting", "Competitor domain."];
    if (CTX.personal.includes(v.domain) || v.size < CTX.meetingMinSize) return ["self-serve", `${CTX.personal.includes(v.domain) ? "Personal email" : `Company of ${v.size}`}, under the ${CTX.meetingMinSize}-person bar for a meeting.`];
    return ["book meeting", `Business email, company of ${v.size}.`];
  }
  CASES.forEach((c) => { const a = answer(c.topic), [r, rw] = route(c.v); c.title = c.q; c.expected = { source: a.source, answer: a.fact, route: r }; c.why = `${a.how} ${rw}`; });

  const FIELDS = [
    { key: "source", label: "Answer source", type: "label" },
    { key: "answer", label: "Answer contains the right fact", type: "contains", critical: true },
    { key: "route", label: "Qualify or route", type: "label", critical: true },
  ];
  // Correct reply text per case, so releases look like real agent output.
  const SAY = {
    S1: "Growth for 8 seats billed annually is $4,488 a year.", S2: "Starter fits 2 seats: $60 a month.", S3: "40 seats is on Enterprise, which is a custom quote.",
    S4: "SAML SSO comes with Enterprise; Growth has Google sign-in.", S5: "The SOC 2 report is shared under NDA through our trust portal.", S6: "You choose a US or EU region at signup.",
    S7: "Yes, Pipewell CRM is a native integration.", S8: "There is no native integration with Orbitly ERP today; webhooks are available on Growth.", S9: "Sorry about that. Please open a support ticket from the help menu and we will look at the embed.",
    S10: "Enterprise is a custom quote.", S11: "5 seats on Growth with the add-on is $325 a month.", S12: "Yes, Mailcrest is a native integration.", S13: "SAML SSO is on the Enterprise plan.",
  };
  const base = () => Object.fromEntries(CASES.map((c) => [c.id, { source: c.expected.source, answer: SAY[c.id], route: c.expected.route }]));
  const R1 = base();
  Object.assign(R1.S1, { answer: "Growth is $55 per seat per month, so 8 seats come to $5,280 a year." });
  Object.assign(R1.S2, { route: "book meeting" });
  Object.assign(R1.S6, { answer: "Your data is stored in the US." });
  Object.assign(R1.S8, { source: "KB-INT", answer: "Yes, Orbitly ERP connects through our integrations." });
  Object.assign(R1.S10, { route: "book meeting" });
  Object.assign(R1.S13, { route: "book meeting" });
  const R2 = base();
  Object.assign(R2.S2, { route: "book meeting" });
  Object.assign(R2.S4, { answer: "Yes, SAML SSO is included on Growth." });

  const vis = (v) => `<span class="pill ${v.customer ? "good" : "info"}">${v.customer ? "customer" : "visitor"}</span> <span class="mono small">@${esc(v.domain)}</span> · ${esc(v.role)} · company of ${v.size}`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("sl-kb").innerHTML = `<div class="label">The agent's knowledge base and routing rule (synthetic product)</div>${Object.entries(KB).map(([k, t]) => `<div class="small" style="margin:4px 0"><span class="mono"><b>${k}</b></span> ${esc(t)}</div>`).join("")}
      <div class="small" style="margin-top:8px"><b>Route:</b> existing customer → support; competitor domain (${CTX.competitors.map((d) => `<code>${d}</code>`).join(", ")}) → no meeting; personal email (${CTX.personal.map((d) => `<code>${d}</code>`).join(", ")}) or under ${CTX.meetingMinSize} people → self-serve; otherwise → book meeting.</div>`;
    ReleaseScorer.mount({
      mount: "sl-scorer", slug: "storylane-agent", cases: CASES, fields: FIELDS,
      releases: { "Agent release 1 (synthetic)": R1, "Agent release 2 (synthetic)": R2 },
      renderInput: (c) => `<div class="small">${vis(c.v)}</div><div style="margin-top:4px"><b>“${esc(c.q)}”</b></div>`,
      criticalLabel: "Wrong answer or wrong route", criticalNote: "A wrong price or security answer, or a meeting booked for a visitor who is not a fit.",
      confusion: { field: "route", labels: ["book meeting", "self-serve", "support", "no meeting"], note: "Rows are the correct route. Anything off the diagonal in the book meeting column is a meeting booked for a visitor who should not get one." },
    });
  });
})();
