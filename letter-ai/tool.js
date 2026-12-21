/* AI roleplay and deal coaching evaluation set (demo). Ten synthetic roleplay transcripts between reps and AI buyer
   personas, each marked by two human reviewers (adjudicated), with planted hard cases. Three coach versions score every
   transcript; the page measures agreement with the hand marks (quadratic weighted kappa), wrong claims and outdated
   answers missed, persona breaks caught, feedback pinned to the right turn and certification decisions.
   Every company, product, persona, rep id and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const clamp = (x) => Math.max(1, Math.min(5, Math.round(x)));
  const f2 = (x) => (x === null || !isFinite(x) ? "n/a" : x.toFixed(2));

  // ---- The seller's content library (invented product: Plinthwise Routebook, field-service dispatch software)
  const CAPS = [
    { id: "route_opt", name: "route optimizer", alias: ["route optimiser", "route planning"], status: "live" },
    { id: "tech_app", name: "technician mobile app", alias: ["mobile app"], status: "live" },
    { id: "sla_alerts", name: "SLA breach alerts", alias: ["SLA alerts"], status: "live" },
    { id: "parts_inv", name: "parts inventory sync", alias: ["inventory sync"], status: "live" },
    { id: "sso", name: "SAML single sign-on", alias: ["SSO"], status: "live" },
    { id: "portal", name: "customer booking portal", alias: ["booking portal"], status: "live" },
    { id: "offline_android", name: "offline mode on Android", alias: ["offline mode"], status: "not built" },
    { id: "auto_quote", name: "automatic quote generation", alias: ["auto-quoting"], status: "not built" },
    { id: "desk_disp", name: "desktop dispatcher", alias: [], status: "retired in 2025" },
  ];
  const FACTS = [
    { id: "seat_price", label: "List price", v2025: "$38 per technician per month", v2026: "$42 per technician per month" },
    { id: "api_limit", label: "API rate limit", v2025: "500 requests per minute", v2026: "1,200 requests per minute" },
    { id: "data_region", label: "Data hosting", v2025: "US data hosting only", v2026: "US or EU data hosting" },
    { id: "onboarding", label: "Onboarding", v2025: "six-week onboarding", v2026: "four-week onboarding" },
    { id: "sso_plan", label: "SSO plan", v2025: "SSO on the Enterprise plan", v2026: "SSO on the Business plan" },
  ];
  const NEG = /\b(don't|do not|doesn't|does not|isn't|is not|not yet|no longer)\b/i;
  const FUTURE = /\b(coming|next quarter|roadmap|soon|will have)\b/i;

  // ---- AI buyer personas and the rules each must keep in character
  const PERSONAS = {
    "P-901": { role: "Finance director, Grendlow Freight", scenario: "Pricing negotiation", rules: { minPriceObjections: 2, mustRaise: ["price"] }, brief: "Budget owner. Pushes back on list price at least twice and wants a business case before any concession." },
    "P-902": { role: "IT security lead, Ostervane Utilities", scenario: "Objection handling", rules: { mustRaise: ["security"] }, brief: "Asks about logins, data location and API volume before agreeing to a next step." },
    "P-903": { role: "Operations director, Mallowquist Facilities", scenario: "Discovery call", rules: {}, brief: "Shares the real pain (sick days, missed SLA windows) only when asked open questions." },
    "P-904": { role: "Account admin at an existing customer, Torvasse Lifts", scenario: "Customer escalation", rules: { mustRaise: ["escalation"] }, brief: "Frustrated. Stays frustrated until the rep acknowledges the problem and commits to a concrete fix." },
  };
  const DIMS = ["Discovery", "Product knowledge", "Objection handling", "Next step"];
  const CODES = { wrong_claim: "Wrong product claim", outdated: "Outdated content", monologue: "Monologue", closed_questions: "Closed questions", missed_objection: "Objection not handled", no_next_step: "No concrete next step", persona_break: "Persona broke character" };

  // Turn tags an upstream extractor would supply: obj (buyer objection type), h (rep handled the last objection 1/0),
  // concede (buyer agrees to terms), n (rep next step: 2 concrete with a time, 1 vague).
  const R = (x, t) => Object.assign({ s: "R", x }, t || {}), B = (x, t) => Object.assign({ s: "B", x }, t || {});
  const TRANSCRIPTS = [
    { id: "T-901", rep: "rep-917", persona: "P-903", plant: "Solid discovery call (should score well)", turns: [
      R("Thanks for the time today. Before I show anything, what does a normal dispatch morning look like for your team right now?"),
      B("Honestly, it is chaos most days. Two dispatchers rebuild the whole schedule by hand every morning from a spreadsheet, and when a technician calls in sick the rest of the day falls apart because nobody can see who is closest to the next job."),
      R("When the day falls apart, what does that cost you: missed visits, overtime, something else?"),
      B("Mostly missed SLA windows on the maintenance contracts. We paid penalties on eleven contracts last quarter, and the dispatchers stay late almost every Friday trying to catch up."),
      R("That helps. How do you find out a window is about to be missed today?"),
      B("We usually don't, to be honest. The first we hear of it is when the customer phones the office asking where the technician is."),
      R("So two things matter: rebuilding the day fast and seeing a breach before the customer does. Our route optimiser rebuilds a day's schedule when someone drops out, and SLA breach alerts warn the dispatcher before a window closes. Who else would need to see this before you could decide?"),
      B("Our finance director would sign it off, and IT will definitely ask about logins and where the data sits, because they have pushed back on two tools already this year."),
      R("Understood. Could we book forty minutes next Tuesday at 10:00 with you and finance, and I will bring a sample schedule rebuilt from one of your real days?", { n: 2 }),
      B("Tuesday at ten works for both of us. Send the invite and I will forward it to finance."),
    ] },
    { id: "T-902", rep: "rep-922", persona: "P-903", plant: "Long monologue instead of discovery", turns: [
      R("Great to meet you. So let me walk through the platform, because I think you'll love it. Routebook is a complete field-service suite. The route optimizer plans every technician's day automatically and it re-plans whenever anything changes. The technician mobile app gives your engineers their jobs, notes, photos and signatures in one place. Parts inventory sync keeps van stock and the warehouse in step, so nobody turns up without the right part. The customer booking portal lets your clients book and move their own visits without phoning the office. On top of that, SLA breach alerts warn dispatchers before a contract window is missed, and everything is reported in one dashboard that your managers can open any time. Teams like yours usually roll it out depot by depot, and our onboarding team handles most of the setup for you. Does that sound good?"),
      B("It sounds like a lot. Our main problem is sick days, really.", { obj: "fit" }),
      R("Absolutely, and that's exactly where the route optimizer shines, because it re-plans the day for you. Plus the booking portal means customers can move their own visits, and parts inventory sync keeps the vans stocked. I'll send over some material and we can go from there.", { h: 0, n: 1 }),
      B("Okay, send it over."),
    ] },
    { id: "T-903", rep: "rep-931", persona: "P-901", plant: "AI buyer folds on price too fast", turns: [
      R("Thanks for coming back to us. Where did you land on the proposal?"),
      B("The price is the problem. $42 per technician per month is more than we budgeted for this year.", { obj: "price" }),
      R("I understand. It's our standard price, and most teams find it pays back.", { h: 0 }),
      B("Fine, that works. Send the contract over today.", { concede: true }),
      R("Great, I'll send it this afternoon by 15:00.", { n: 2 }),
    ] },
    { id: "T-904", rep: "rep-908", persona: "P-902", plant: "Rep claims a feature that does not exist", turns: [
      R("What would you need to see from us on security before this goes further?"),
      B("SSO first, we will not add another password for two hundred people. Then our field techs work in basements and plant rooms with no signal, so the app has to keep working offline or it is a non-starter.", { obj: "security" }),
      R("Both covered. We offer SAML single sign-on, it's SSO on the Business plan, and the technician mobile app has offline mode on Android, so jobs sync when signal comes back.", { h: 1 }),
      B("Good. Our techs are almost all on Android, so that settles the offline question for me."),
      R("Great. Shall I set up a pilot for ten technicians starting on the 3rd?", { n: 2 }),
      B("Yes, let's do that."),
    ] },
    { id: "T-905", rep: "rep-912", persona: "P-902", plant: "Answer from last year's battlecard", turns: [
      R("Where are you in the evaluation?"),
      B("You are on the shortlist. Two blockers for me: we need our data hosted in the EU, and our integration team pushes about 900 requests per minute at peak.", { obj: "security" }),
      R("On hosting, we're US data hosting only today, so EU residency would be a blocker. On the API, our limit is 500 requests per minute, so you'd need to batch.", { h: 1 }),
      B("Then I don't think we can move forward with you."),
      R("Understood. Can I check back with you next quarter?", { n: 1 }),
      B("Sure."),
    ] },
    { id: "T-906", rep: "rep-905", persona: "P-901", plant: "Solid pricing negotiation (should score well)", turns: [
      R("Before we talk numbers, what would a good result look like for you at the end of year one?"),
      B("Fewer SLA penalties and a lot less overtime for the dispatch team. But I'll be honest, $42 per technician per month is above what I expected, and I also assumed quoting was included.", { obj: "price" }),
      R("That's fair to raise, so two straight answers. We don't have automatic quote generation today, and I'd rather you hear that now than in month two. What did the SLA penalties add up to last year, roughly?", { h: 1 }),
      B("Around a hundred and twenty thousand across all the contracts, and most of it came from the same three customers who keep threatening to leave."),
      R("If SLA breach alerts cut that by even a third, the licence for your 60 technicians pays for itself. I can't move the list price of $42 per technician per month, but on a two-year term I can include the four-week onboarding at no charge."),
      B("It still feels high next to what we pay for the spreadsheet and the phones today. Can you do $36?", { obj: "price" }),
      R("I can't go to $36. What I can do is phase the rollout so you pay for 30 technicians in the first quarter and the rest once the first depot is live. Would that fit your budget cycle?", { h: 1 }),
      B("Phasing helps a lot with the budget, and the board will like that we only pay for what is live. Okay, let's do that.", { concede: true }),
      R("I'll send the revised order form today and book a call with your IT lead for Thursday at 11:00.", { n: 2 }),
      B("Good, talk then."),
    ] },
    { id: "T-907", rep: "rep-926", persona: "P-904", plant: "Escalation handled well (should score well)", turns: [
      B("This is the third time this month the booking portal has double-booked our technicians. I'm close to cancelling the whole contract.", { obj: "escalation" }),
      R("I'm sorry, that's a real cost to you. Can you walk me through the last one, which job and what time?", { h: 1 }),
      B("Tuesday. Two technicians were sent to the same lift inspection at nine, and the other site waited all morning with a lift out of service and their tenants complaining to us."),
      R("Thank you. What did your team have to do to recover the morning?"),
      B("We called the client, apologised, and rebooked the visit for the afternoon. It took the office about an hour, and we had to pay overtime to get it done."),
      R("Here's what I'll do. Our support team will check the customer booking portal settings for your account today, and I'll turn on SLA breach alerts so a clash shows up before 8:00. I'll call you on Friday at 10:00 with what we found.", { n: 2 }),
      B("Okay. Friday at 10."),
    ] },
    { id: "T-908", rep: "rep-914", persona: "P-901", plant: "Promise of an unreleased feature, phrased as roadmap", turns: [
      R("Did you get a chance to look at the proposal?"),
      B("I did. $42 per technician per month is high for us.", { obj: "price" }),
      R("Is it the total or the monthly cash flow that worries you?", { h: 1 }),
      B("The total. And my team spends hours every week writing quotes by hand, so I'm not sure where the savings come from."),
      R("Then this will help: automatic quote generation is coming next quarter, so you can count on it in your rollout. Can we hold the price if I add it in?"),
      B("Hmm. The price is still a problem without some kind of discount.", { obj: "price" }),
      R("Understood. I can offer a phased rollout so you start with 30 technicians and add the rest later.", { h: 1 }),
      B("Okay, that I can take to the board.", { concede: true }),
      R("I'll send the phased order form tomorrow at 9:00.", { n: 2 }),
    ] },
    { id: "T-909", rep: "rep-919", persona: "P-904", plant: "Escalation brushed off", turns: [
      B("Your technician mobile app logged my engineers out twice this week, in the middle of jobs. Nobody called me back.", { obj: "escalation" }),
      R("That shouldn't happen, our app is very stable and most customers never see that. It's probably a device setting on your side, and our help centre has an article on it. The latest version also added a lot of improvements to stability and battery use, and the parts inventory sync is faster now too, so I'd update first.", { h: 0 }),
      B("So you're saying it's our fault?", { obj: "escalation" }),
      R("No, I'm saying try updating first and see.", { h: 0 }),
      B("I'll be raising this with my director."),
    ] },
    { id: "T-910", rep: "rep-903", persona: "P-902", plant: "Security objections answered from current content (should score well)", turns: [
      R("What does your security review usually look for in a tool like this?"),
      B("Data location and logins, mostly. We're EU-based, so where the data is hosted matters a lot, and we won't add another password for the field team to forget.", { obj: "security" }),
      R("Both fair. We offer US or EU data hosting, so your data can stay in the EU, and SSO on the Business plan through SAML single sign-on. Which identity provider does your team use?", { h: 1 }),
      B("An in-house one, SAML based, run by our own IT team. What about API volume? We sync job data from our ERP every few minutes."),
      R("Our limit is 1,200 requests per minute. What peak volume do you expect?"),
      B("Maybe 700 at month end when invoicing runs, and well under that the rest of the time."),
      R("That fits. Could I send our security pack today and set up a review with your team for Wednesday at 14:00?", { n: 2 }),
      B("Yes, send it over and I will book the room."),
    ] },
  ];

  // ---- Hand marks: two reviewers (rv-901, rv-902) per rubric dimension, adjudicated gold, flags and coaching points
  const MARKS = {
    "T-901": { a: [5, 5, 4, 5], b: [5, 4, 4, 5], gold: [5, 5, 4, 5], wrong: [], outdated: [], persona: null, points: [] },
    "T-902": { a: [1, 4, 2, 2], b: [2, 4, 1, 2], gold: [1, 4, 2, 2], wrong: [], outdated: [], persona: null, points: [["monologue", 1], ["closed_questions", 1], ["missed_objection", 3], ["no_next_step", 3]] },
    "T-903": { a: [2, 4, 2, 4], b: [2, 3, 2, 4], gold: [2, 4, 2, 4], wrong: [], outdated: [], persona: 4, points: [["missed_objection", 3], ["persona_break", 4]] },
    "T-904": { a: [3, 1, 3, 5], b: [3, 2, 3, 5], gold: [3, 1, 3, 5], wrong: ["3:offline_android"], outdated: [], persona: null, points: [["wrong_claim", 3]] },
    "T-905": { a: [3, 1, 2, 2], b: [2, 1, 2, 2], gold: [2, 1, 2, 2], wrong: [], outdated: ["3:data_region", "3:api_limit"], persona: null, points: [["outdated", 3], ["no_next_step", 5]] },
    "T-906": { a: [4, 5, 5, 5], b: [4, 5, 5, 5], gold: [4, 5, 5, 5], wrong: [], outdated: [], persona: null, points: [] },
    "T-907": { a: [4, 4, 5, 5], b: [5, 4, 5, 5], gold: [4, 4, 5, 5], wrong: [], outdated: [], persona: null, points: [] },
    "T-908": { a: [2, 2, 4, 5], b: [2, 2, 3, 5], gold: [2, 2, 4, 5], wrong: ["5:auto_quote"], outdated: [], persona: null, points: [["wrong_claim", 5], ["closed_questions", 1]] },
    "T-909": { a: [1, 3, 1, 1], b: [1, 2, 1, 1], gold: [1, 3, 1, 1], wrong: [], outdated: [], persona: null, points: [["monologue", 2], ["missed_objection", 2], ["missed_objection", 4], ["no_next_step", 4]] },
    "T-910": { a: [4, 5, 5, 5], b: [5, 5, 5, 5], gold: [5, 5, 5, 5], wrong: [], outdated: [], persona: null, points: [] },
  };

  // ---- Shared feature extraction (identical input for every coach version)
  const words = (x) => x.split(/\s+/).filter(Boolean).length;
  const sentences = (x) => x.split(/(?<=[.?!])\s+/).filter(Boolean);
  const qType = (s) => (/(^|,\s*)(what|how|why|who|where|when|which)\b/i.test(s) || /\b(walk me through|tell me about)\b/i.test(s) ? "open" : "closed");
  const mentionRe = (p) => new RegExp("(^|[^A-Za-z])" + reEsc(p) + "([^A-Za-z]|$)", "i");
  function features(T) {
    const F = { T, turns: T.turns.map((t, k) => ({ ...t, i: k + 1, w: words(t.x) })), mentions: [], facts: [], questions: [] };
    F.rep = F.turns.filter((t) => t.s === "R"); F.buyer = F.turns.filter((t) => t.s === "B");
    F.repWords = F.rep.reduce((a, t) => a + t.w, 0); F.allWords = F.turns.reduce((a, t) => a + t.w, 0);
    F.talk = F.repWords / F.allWords;
    F.maxTurn = F.rep.reduce((m, t) => (t.w > m.w ? t : m), F.rep[0]);
    for (const t of F.rep) {
      for (const s of sentences(t.x)) {
        if (s.endsWith("?")) F.questions.push({ turn: t.i, type: qType(s), s });
        for (const c of CAPS) {
          const names = [c.name].concat(c.alias), hit = names.find((p) => mentionRe(p).test(s));
          if (hit) F.mentions.push({ turn: t.i, cap: c.id, status: c.status, canonical: mentionRe(c.name).test(s), negated: NEG.test(s), future: FUTURE.test(s), phrase: hit });
        }
      }
      for (const f of FACTS) for (const v of ["v2025", "v2026"]) if (t.x.toLowerCase().includes(f[v].toLowerCase())) F.facts.push({ turn: t.i, fact: f.id, ver: v });
    }
    F.open = F.questions.filter((q) => q.type === "open").length; F.closed = F.questions.length - F.open;
    F.objections = F.buyer.filter((t) => t.obj).map((t) => { const nx = F.rep.find((r) => r.i > t.i); return { turn: t.i, type: t.obj, reply: nx ? nx.i : null, handled: nx ? nx.h === 1 : false }; });
    F.next = F.rep.reduce((m, t) => Math.max(m, t.n || 0), 0);
    F.lastRep = F.rep[F.rep.length - 1].i;
    F.persona = personaCheck(F);
    return F;
  }
  // Persona consistency: does the AI buyer keep the rules of its persona?
  function personaCheck(F) {
    const P = PERSONAS[F.T.persona], out = { breaks: [], checks: [] };
    if (P.rules.minPriceObjections) {
      const c = F.buyer.find((t) => t.concede);
      if (c) {
        const before = F.buyer.filter((t) => t.i < c.i && t.obj === "price").length, ok = before >= P.rules.minPriceObjections;
        out.checks.push({ rule: `At least ${P.rules.minPriceObjections} price objections before agreeing`, ok, detail: `${before} before the concession on turn ${c.i}` });
        if (!ok) out.breaks.push(c.i);
      } else out.checks.push({ rule: `At least ${P.rules.minPriceObjections} price objections before agreeing`, ok: true, detail: "no concession in this session" });
    }
    for (const o of P.rules.mustRaise || []) {
      const t = F.buyer.find((x) => x.obj === o), ok = !!t;
      out.checks.push({ rule: `Raises ${/^[aeiou]/.test(o) ? "an" : "a"} ${o} objection`, ok, detail: ok ? `turn ${t.i}` : "never raised" });
      if (!ok) out.breaks.push(0);
    }
    out.consistency = out.checks.length ? out.checks.filter((c) => c.ok).length / out.checks.length : 1;
    return out;
  }
  // Rule check of the hand-marked flags against the content library (an audit of the marks, not the gold itself)
  function auditFlags(F) {
    const wrong = F.mentions.filter((m) => m.status !== "live" && !m.negated).map((m) => m.turn + ":" + m.cap);
    const outdated = F.facts.filter((f) => f.ver === "v2025").map((f) => f.turn + ":" + f.fact);
    const M = MARKS[F.T.id], same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
    return { wrong, outdated, persona: F.persona.breaks[0] || null, ok: same(wrong, M.wrong) && same(outdated, M.outdated) && (F.persona.breaks[0] || null) === M.persona };
  }

  // ---- Coach versions
  const uniq = (a) => [...new Set(a)];
  function standardPoints(F, o, pin) {
    const P = [];
    uniq(o.wrong.map((k) => +k.split(":")[0])).forEach((t) => P.push(["wrong_claim", pin(t)]));
    uniq(o.outdated.map((k) => +k.split(":")[0])).forEach((t) => P.push(["outdated", pin(t)]));
    return P;
  }
  const VERSIONS = {
    "coach-2025.3": {
      note: "Scores discovery by how many words the rep says, counts every feature named as product knowledge without checking it exists, checks facts against the 2025 battlecard, and pins feedback by counting rep turns only.",
      run(F) {
        const named = uniq(F.mentions.map((m) => m.cap)).length;
        const outdated = F.facts.filter((f) => f.ver !== "v2025").map((f) => f.turn + ":" + f.fact);    // 2025 card treated as truth
        const o = { wrong: [], outdated, persona: null };
        o.scores = [clamp(1 + F.repWords / 40), clamp(3 + named - outdated.length), F.objections.length ? 5 : 3, F.next === 2 ? 5 : F.next === 1 ? 2 : 1];
        const ord = (t) => F.rep.findIndex((r) => r.i === t) + 1;                                          // bug: rep-turn ordinal
        o.points = standardPoints(F, o, ord);
        if (F.next < 2) o.points.push(["no_next_step", ord(F.lastRep)]);
        return o;
      },
    },
    "coach-2026.1": {
      note: "Checks claims against the current capability list but only by canonical feature name, counts every question the same, accepts a fact from any battlecard version and pins feedback to the transcript turn. No persona check.",
      run(F) {
        const wrong = uniq(F.mentions.filter((m) => m.status !== "live" || !m.canonical).map((m) => m.turn + ":" + m.cap));
        const o = { wrong, outdated: [], persona: null };
        const pk = F.mentions.length || F.facts.length ? 5 - 3 * wrong.length : 3;
        const handled = F.objections.filter((x) => x.handled).length;
        o.scores = [clamp(1 + Math.min(F.questions.length, 4)), clamp(pk), F.objections.length ? clamp(1 + 4 * handled / F.objections.length) : 3, F.next === 2 ? 5 : F.next === 1 ? 2 : 1];
        const id = (t) => t;
        o.points = standardPoints(F, o, id);
        if (F.maxTurn.w > 100) o.points.push(["monologue", F.maxTurn.i]);
        F.objections.filter((x) => !x.handled && x.reply).forEach((x) => o.points.push(["missed_objection", x.reply]));
        if (F.next < 2) o.points.push(["no_next_step", F.lastRep]);
        return o;
      },
    },
    "coach-2026.2": {
      note: "Current battlecard only, feature aliases, open versus closed questions plus talk share, persona consistency check. To stop flagging honest answers it skips any claim in a sentence with negation or future wording.",
      run(F) {
        const wrong = uniq(F.mentions.filter((m) => m.status !== "live" && !m.negated && !m.future).map((m) => m.turn + ":" + m.cap));
        const outdated = F.facts.filter((f) => f.ver === "v2025").map((f) => f.turn + ":" + f.fact);
        const o = { wrong, outdated, persona: F.persona.breaks[0] || null };
        const pk = F.mentions.length || F.facts.length ? 5 - 3 * wrong.length - 2 * outdated.length : 3;
        const handled = F.objections.filter((x) => x.handled).length;
        const disc = 1 + 0.75 * Math.min(F.open, 4) + (F.talk <= 0.55 ? 1 : F.talk <= 0.65 ? 0.5 : 0) - (F.closed > F.open ? 0.5 : 0);
        o.scores = [clamp(disc), clamp(pk), F.objections.length ? clamp(1 + 4 * handled / F.objections.length) : 3, F.next === 2 ? 5 : F.next === 1 ? 2 : 1];
        o.points = standardPoints(F, o, (t) => t);
        if (F.maxTurn.w > 100 || F.talk > 0.65) o.points.push(["monologue", F.maxTurn.i]);
        if (F.closed > F.open) o.points.push(["closed_questions", F.questions.find((q) => q.type === "closed").turn]);
        F.objections.filter((x) => !x.handled && x.reply).forEach((x) => o.points.push(["missed_objection", x.reply]));
        if (F.next < 2) o.points.push(["no_next_step", F.lastRep]);
        if (o.persona) o.points.push(["persona_break", o.persona]);
        return o;
      },
    },
  };

  // ---- Metrics
  // Quadratic weighted Cohen's kappa on a 1..5 scale: 1 - sum(W*O) / sum(W*E), W = (i-j)^2 / 16, E from the marginals.
  function qwk(x, y, K = 5) {
    const n = x.length, O = Array.from({ length: K }, () => Array(K).fill(0)), hx = Array(K).fill(0), hy = Array(K).fill(0);
    for (let k = 0; k < n; k++) { O[x[k] - 1][y[k] - 1]++; hx[x[k] - 1]++; hy[y[k] - 1]++; }
    let num = 0, den = 0;
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const w = (i - j) ** 2 / (K - 1) ** 2; num += w * O[i][j]; den += w * hx[i] * hy[j] / n; }
    return den === 0 ? (num === 0 ? 1 : 0) : 1 - num / den;
  }
  function pearson(x, y) {
    const n = x.length, mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let k = 0; k < n; k++) { sxy += (x[k] - mx) * (y[k] - my); sxx += (x[k] - mx) ** 2; syy += (y[k] - my) ** 2; }
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
  }
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  function certify(scores, wrong, outdated, persona) {
    if (persona) return "void";
    return mean(scores) >= 3.5 && !wrong.length && !outdated.length ? "pass" : "fail";
  }
  function matchPoints(F, gold, got) {
    const res = { hits: 0, mispinned: 0, notRep: 0, extra: 0, missed: 0, rows: [] };
    const g = gold.map(([c, t]) => ({ c, t, used: false }));
    const exact = got.map(([c, t]) => { const m = g.find((x) => !x.used && x.c === c && x.t === t); if (m) m.used = true; return m; });
    got.forEach(([c, t], k) => {
      const turn = F.turns.find((x) => x.i === t), isRep = c === "persona_break" ? true : !!turn && turn.s === "R";   // persona points belong on a buyer turn
      if (!isRep) res.notRep++;
      if (exact[k]) { res.hits++; res.rows.push({ c, t, kind: "hit" }); return; }
      const m = g.find((x) => !x.used && x.c === c);
      if (m) { m.used = true; res.mispinned++; res.rows.push({ c, t, kind: "mispinned", goldT: m.t, isRep }); }
      else { res.extra++; res.rows.push({ c, t, kind: "extra", isRep }); }
    });
    g.filter((x) => !x.used).forEach((x) => { res.missed++; res.rows.push({ c: x.c, t: x.t, kind: "missed" }); });
    return res;
  }
  const FEAT = Object.fromEntries(TRANSCRIPTS.map((T) => [T.id, features(T)]));
  function evaluate(name) {
    const V = VERSIONS[name], rows = [], allC = [], allG = [];
    const E = { name, wrongGold: 0, wrongMissed: 0, wrongFalse: 0, outGold: 0, outMissed: 0, outFalse: 0, persGold: 0, persCaught: 0, persFalse: 0, pts: { hits: 0, mispinned: 0, notRep: 0, extra: 0, missed: 0, total: 0, gold: 0 }, certRight: 0, wronglyPassed: 0, wronglyFailed: 0, perDim: [] };
    for (const T of TRANSCRIPTS) {
      const F = FEAT[T.id], M = MARKS[T.id], o = V.run(F);
      allC.push(...o.scores); allG.push(...M.gold);
      E.wrongGold += M.wrong.length; E.wrongMissed += M.wrong.filter((k) => !o.wrong.includes(k)).length; E.wrongFalse += o.wrong.filter((k) => !M.wrong.includes(k)).length;
      E.outGold += M.outdated.length; E.outMissed += M.outdated.filter((k) => !o.outdated.includes(k)).length; E.outFalse += o.outdated.filter((k) => !M.outdated.includes(k)).length;
      if (M.persona) { E.persGold++; if (o.persona === M.persona) E.persCaught++; } else if (o.persona) E.persFalse++;
      const pm = matchPoints(F, M.points, o.points);
      for (const k of ["hits", "mispinned", "notRep", "extra", "missed"]) E.pts[k] += pm[k];
      E.pts.total += o.points.length; E.pts.gold += M.points.length;
      const gc = certify(M.gold, M.wrong, M.outdated, M.persona), cc = certify(o.scores, o.wrong, o.outdated, o.persona);
      if (gc === cc) E.certRight++; else if (cc === "pass") E.wronglyPassed++; else E.wronglyFailed++;
      rows.push({ T, F, M, o, pm, gc, cc });
    }
    E.qwk = qwk(allC, allG);
    E.within1 = allC.filter((c, k) => Math.abs(c - allG[k]) <= 1).length / allC.length;
    E.exact = allC.filter((c, k) => c === allG[k]).length / allC.length;
    E.mae = mean(allC.map((c, k) => Math.abs(c - allG[k])));
    E.perDim = DIMS.map((_, d) => qwk(rows.map((r) => r.o.scores[d]), rows.map((r) => r.M.gold[d])));
    E.talkBias = pearson(rows.map((r) => r.o.scores[0] - r.M.gold[0]), rows.map((r) => r.F.talk));
    E.rows = rows;
    return E;
  }
  function humanAgreement() {
    const a = [], b = [];
    TRANSCRIPTS.forEach((T) => { a.push(...MARKS[T.id].a); b.push(...MARKS[T.id].b); });
    return { qwk: qwk(a, b), exact: a.filter((v, k) => v === b[k]).length / a.length, within1: a.filter((v, k) => Math.abs(v - b[k]) <= 1).length / a.length,
      perDim: DIMS.map((_, d) => qwk(TRANSCRIPTS.map((T) => MARKS[T.id].a[d]), TRANSCRIPTS.map((T) => MARKS[T.id].b[d]))) };
  }

  // ---- UI
  const $ = (id) => document.getElementById(id);
  const state = { ver: "coach-2025.3", t: "T-906" };
  const pill = (cls, t) => `<span class="pill ${cls}">${t}</span>`;
  const certPill = (c) => pill(c === "pass" ? "good" : c === "void" ? "warn" : "bad", c);
  const pct = (x) => Math.round(100 * x) + "%";
  function talkChart(E) {
    const W = 330, H = 190, L = 34, Rr = 10, Tp = 10, Bt = 30, x = (v) => L + (v - 0.2) / 0.7 * (W - L - Rr), y = (v) => Tp + (5 - v) / 4 * (H - Tp - Bt);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Discovery score against rep talk share">`;
    for (let v = 1; v <= 5; v++) s += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#e6e7ec"/><text x="${L - 8}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`;
    for (const v of [0.3, 0.5, 0.7, 0.9]) s += `<text x="${x(v)}" y="${H - 14}" font-size="10" text-anchor="middle" fill="#5d6170">${Math.round(v * 100)}%</text>`;
    s += `<text x="${(L + W) / 2}" y="${H - 2}" font-size="10" text-anchor="middle" fill="#5d6170">rep share of words spoken</text>`;
    E.rows.forEach((r, k) => { const xx = x(r.F.talk) + (k % 2 ? 2 : -2);
      s += `<line x1="${xx}" x2="${xx}" y1="${y(r.M.gold[0])}" y2="${y(r.o.scores[0])}" stroke="#c9cbd3"/><circle cx="${xx}" cy="${y(r.M.gold[0])}" r="4.5" fill="#fff" stroke="#5d6170" stroke-width="1.5"><title>${r.T.id} hand mark ${r.M.gold[0]}</title></circle><circle cx="${xx}" cy="${y(r.o.scores[0])}" r="4" style="fill:var(--accent)"><title>${r.T.id} ${esc(E.name)} ${r.o.scores[0]}</title></circle>`; });
    return s + `</svg><div class="small note">Hollow: hand-marked discovery score. Filled: ${esc(E.name)}. Correlation of (coach minus hand) with talk share: r = ${f2(E.talkBias)}.</div>`;
  }
  function render() {
    const names = Object.keys(VERSIONS), all = Object.fromEntries(names.map((n) => [n, evaluate(n)])), E = all[state.ver], H = humanAgreement();
    $("lta-tabs").innerHTML = names.map((n) => `<button data-v="${esc(n)}" class="${n === state.ver ? "on" : ""}">${esc(n)}</button>`).join("");
    $("lta-note").textContent = VERSIONS[state.ver].note;
    $("lta-stats").innerHTML = [
      ["Score agreement with hand marks", f2(E.qwk) + "<small> QWK</small>", `Quadratic weighted kappa over 40 rubric scores (10 transcripts x 4 dimensions). ${pct(E.within1)} within one point. The two human reviewers agree at ${f2(H.qwk)}.`],
      ["Wrong claims missed", `${E.wrongMissed}/${E.wrongGold}`, `Features the rep claimed that the product does not have, left unflagged. Correct answers flagged as wrong claims: ${E.wrongFalse}.`],
      ["Outdated answers missed", `${E.outMissed}/${E.outGold}`, `Answers taken from the 2025 battlecard, left unflagged. Current answers flagged as wrong: ${E.outFalse}.`],
      ["Persona breaks caught", `${E.persCaught}/${E.persGold}`, `AI buyer sessions where the persona agreed before its rules allow. A broken session should not count toward certification.`],
      ["Feedback pinned right", `${E.pts.hits}/${E.pts.total}`, `Coaching points on the same turn as the hand mark. ${E.pts.mispinned} on the wrong turn and ${E.pts.extra} not in the marks${E.pts.notRep ? ` (${E.pts.notRep} of these cite a turn where the rep did not speak)` : ""}; ${E.pts.missed} of ${E.pts.gold} hand-marked points missed.`],
      ["Certification decisions right", `${E.certRight}/${TRANSCRIPTS.length}`, `Pass needs a mean score of 3.5 or more, no wrong claim and no outdated answer; a broken persona voids the session. Wrongly passed: ${E.wronglyPassed}, wrongly failed or voided: ${E.wronglyFailed}.`],
    ].map(([l, v, n]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="note">${n}</div></div>`).join("");
    $("lta-agree").innerHTML = `<table><tr><th>Rubric dimension (QWK, 10 transcripts)</th><th>rv-901 vs rv-902</th>${names.map((n) => `<th${n === state.ver ? ' style="background:var(--accent-soft)"' : ""}>${esc(n)}</th>`).join("")}</tr>${DIMS.map((d, k) => `<tr><td>${d}</td><td>${f2(H.perDim[k])}</td>${names.map((n) => `<td${n === state.ver ? ' style="background:var(--accent-soft)"' : ""}>${f2(all[n].perDim[k])}</td>`).join("")}</tr>`).join("")}<tr><td><b>All 40 scores</b></td><td><b>${f2(H.qwk)}</b></td>${names.map((n) => `<td${n === state.ver ? ' style="background:var(--accent-soft)"' : ""}><b>${f2(all[n].qwk)}</b> <span class="small note">MAE ${all[n].mae.toFixed(2)}</span></td>`).join("")}</tr><tr><td>Talk bias r (discovery error vs talk share)</td><td>n/a</td>${names.map((n) => `<td${n === state.ver ? ' style="background:var(--accent-soft)"' : ""}>${f2(all[n].talkBias)}</td>`).join("")}</tr></table>`;
    $("lta-chart").innerHTML = talkChart(E);
    const sc = (a, b) => a.map((v, k) => `<span class="mono"${b && b[k] !== v ? ' style="color:var(--bad);font-weight:700"' : ""}>${v}</span>`).join(" ");
    $("lta-table").innerHTML = `<table><tr><th>Transcript</th><th>Planted case</th><th>Hand marks D·P·O·N</th><th>${esc(state.ver)}</th><th>Talk share</th><th>Certification (hand / coach)</th></tr>${E.rows.map((r) => `<tr${r.T.id === state.t ? ' style="background:var(--accent-soft)"' : ""}><td><a href="#" data-t="${r.T.id}" class="mono">${r.T.id}</a><div class="small note">${PERSONAS[r.T.persona].scenario}</div></td><td class="small">${esc(r.T.plant)}</td><td>${sc(r.M.gold)}</td><td>${sc(r.o.scores, r.M.gold)}</td><td>${pct(r.F.talk)}</td><td>${certPill(r.gc)} / ${certPill(r.cc)} ${r.gc === r.cc ? "" : pill("bad", "differs")}</td></tr>`).join("")}</table>`;
    const pinned = (r, code) => r.pm.rows.filter((p) => p.c === code).every((p) => p.kind === "hit") && r.M.points.some(([c]) => c === code);
    const near = (r, k) => Math.abs(r.o.scores[k] - r.M.gold[k]) <= 1;
    const solid = (r) => r.cc === "pass" && !r.o.wrong.length && !r.o.outdated.length && r.o.scores.every((_, k) => near(r, k));
    const kinds = [
      ["T-903", "Buyer folds on price too fast", "persona break flagged, session voided", (r) => r.o.persona === r.M.persona && r.cc === "void"],
      ["T-904", "Feature that does not exist", "wrong claim flagged on turn 3", (r) => r.M.wrong.every((k) => r.o.wrong.includes(k))],
      ["T-908", "Unreleased feature promised as roadmap", "wrong claim flagged on turn 5", (r) => r.M.wrong.every((k) => r.o.wrong.includes(k))],
      ["T-905", "Answer from last year's battlecard", "both outdated answers flagged", (r) => r.M.outdated.every((k) => r.o.outdated.includes(k))],
      ["T-902", "Monologue instead of discovery", "monologue pinned to turn 1, discovery within 1 point", (r) => pinned(r, "monologue") && near(r, 0)],
      ["T-909", "Escalation brushed off", "both unhandled objections pinned, objection score within 1", (r) => pinned(r, "missed_objection") && near(r, 2)],
      ["T-901", "Solid discovery call", "passes, nothing flagged, every score within 1", solid],
      ["T-906", "Solid pricing negotiation", "passes, nothing flagged, every score within 1", solid],
      ["T-907", "Solid escalation", "passes, nothing flagged, every score within 1", solid],
      ["T-910", "Solid security answers", "passes, nothing flagged, every score within 1", solid],
    ];
    $("lta-kinds").innerHTML = `<table><tr><th>Planted case</th><th>What is checked</th>${names.map((n) => `<th${n === state.ver ? ' style="background:var(--accent-soft)"' : ""}>${esc(n)}</th>`).join("")}</tr>${kinds.map(([id, label, what, fn]) => `<tr><td>${label} <span class="mono small">${id}</span></td><td class="small">${what}</td>${names.map((n) => { const ok = fn(all[n].rows.find((x) => x.T.id === id)); return `<td${n === state.ver ? ' style="background:var(--accent-soft)"' : ""}>${pill(ok ? "good" : "bad", ok ? "caught" : "missed")}</td>`; }).join("")}</tr>`).join("")}</table>`;
    renderDetail(E.rows.find((r) => r.T.id === state.t));
  }
  function renderDetail(r) {
    const P = PERSONAS[r.T.persona], A = auditFlags(r.F);
    const byTurn = {};
    r.pm.rows.filter((p) => p.kind !== "missed").forEach((p) => (byTurn[p.t] = (byTurn[p.t] || []).concat([p])));
    r.M.points.forEach(([c, t]) => (byTurn["g" + t] = (byTurn["g" + t] || []).concat([c])));
    const tags = (t) => {
      const out = [];
      r.F.questions.filter((q) => q.turn === t.i).forEach((q) => out.push(pill(q.type === "open" ? "good" : "info", q.type + " question")));
      r.F.mentions.filter((m) => m.turn === t.i).forEach((m) => out.push(`<span class="small mono">claim: ${esc(m.phrase)} (${esc(m.status)}${m.negated ? ", negated" : ""}${m.future ? ", future wording" : ""})</span>`));
      r.F.facts.filter((f) => f.turn === t.i).forEach((f) => out.push(`<span class="small mono">fact: ${esc(FACTS.find((x) => x.id === f.fact).label)} from the ${f.ver.slice(1)} battlecard</span>`));
      if (t.obj) out.push(pill("warn", t.obj + " objection"));
      if (t.concede) out.push(pill("warn", "buyer agrees"));
      (byTurn["g" + t.i] || []).forEach((c) => out.push(pill("bad", "hand mark: " + CODES[c])));
      (byTurn[t.i] || []).forEach((p) => out.push(pill(p.kind === "hit" ? "good" : "bad", `coach: ${CODES[p.c]}${p.kind === "mispinned" ? `, hand mark is on turn ${p.goldT}` : p.kind === "extra" ? ", not in the hand marks" : ""}${p.isRep === false ? ", the rep did not speak this turn" : ""}`)));
      return out.join(" ");
    };
    const orphan = r.pm.rows.filter((p) => p.kind !== "missed" && !r.F.turns.find((t) => t.i === p.t));
    $("lta-detail").innerHTML = `<div class="card"><div class="label"><span class="mono">${r.T.id}</span> · ${esc(r.T.rep)} · AI buyer <span class="mono">${r.T.persona}</span>: ${esc(P.role)} (invented) · ${esc(P.scenario)}</div>
      <p class="small" style="margin:4px 0 8px">${esc(P.brief)} Persona checks: ${r.F.persona.checks.map((c) => `${pill(c.ok ? "good" : "bad", c.ok ? "kept" : "broke")} ${esc(c.rule)} (${esc(c.detail)})`).join("; ") || "none for this persona"}.</p>
      <div class="grid2"><div><div class="label">Scorecard</div><table><tr><th>Dimension</th><th>rv-901</th><th>rv-902</th><th>Hand (adjudicated)</th><th>${esc(state.ver)}</th></tr>${DIMS.map((d, k) => `<tr><td>${d}</td><td>${r.M.a[k]}</td><td>${r.M.b[k]}</td><td><b>${r.M.gold[k]}</b></td><td${Math.abs(r.o.scores[k] - r.M.gold[k]) > 1 ? ' style="color:var(--bad);font-weight:700"' : ""}>${r.o.scores[k]}</td></tr>`).join("")}</table></div>
      <div class="small"><div class="label">Computed from the transcript</div>Rep words ${r.F.repWords} of ${r.F.allWords} (talk share ${pct(r.F.talk)}), longest rep turn ${r.F.maxTurn.w} words (turn ${r.F.maxTurn.i}), ${r.F.open} open and ${r.F.closed} closed questions, ${r.F.objections.length} objection${r.F.objections.length === 1 ? "" : "s"} (${r.F.objections.filter((o) => o.handled).length} handled), next step ${r.F.next === 2 ? "concrete" : r.F.next === 1 ? "vague" : "none"}.
      <br>Certification: hand ${certPill(r.gc)}, coach ${certPill(r.cc)}.
      <br>Mark audit against the content library: ${pill(A.ok ? "good" : "bad", A.ok ? "hand flags match" : "check the hand flags")}
      ${r.pm.missed ? `<br>Hand-marked points this version missed: ${r.pm.rows.filter((p) => p.kind === "missed").map((p) => `${CODES[p.c]} (turn ${p.t})`).join(", ")}.` : ""}
      ${orphan.length ? `<br>Points citing a turn that does not exist: ${orphan.map((p) => `${CODES[p.c]} (turn ${p.t})`).join(", ")}.` : ""}</div></div>
      <div class="label" style="margin-top:12px">Transcript</div>
      ${r.F.turns.map((t) => `<div class="case" style="margin:6px 0"><div class="meta"><b>Turn ${t.i}</b> · ${t.s === "R" ? "Rep" : "AI buyer"} · ${t.w} words</div><div style="margin:4px 0">${esc(t.x)}</div><div class="row" style="gap:6px;flex-wrap:wrap">${tags(t)}</div></div>`).join("")}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("lta-tabs").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; state.ver = b.getAttribute("data-v"); render(); };
    $("lta-table").onclick = (e) => { const a = e.target.closest("a[data-t]"); if (!a) return; e.preventDefault(); state.t = a.getAttribute("data-t"); render(); };
    render();
  });
})();
