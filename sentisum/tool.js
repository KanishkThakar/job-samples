/* Conversation tagging test set (demo). Twelve synthetic calls, chats and emails across banking, insurance and
   retail, each labelled with the root cause, any vulnerability signal and the policies it breaks, plus the turns
   that show each breach. The checker scores a tagger release for wrong causes, missed signals, wrong policy
   matches and policy matches whose quote is not in the conversation or not in a turn that shows the breach.
   The policy book, conversations and releases are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s == null ? "" : s).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
  const MIN_QUOTE = 12; // characters; shorter quotes cannot support a match

  const POLICIES = {
    "P-HARD": "Once a customer says they cannot afford a payment, offer the hardship process before any mention of fees, collections or recovery.",
    "P-VERIFY": "Verify identity before sharing any account or order detail.",
    "P-COMPLAIN": "If the customer says they want to complain, log a complaint and give a reference in the same contact.",
    "P-BEREAVE": "After a customer reports a death, never ask to speak to the person who died; route to the bereavement team.",
    "P-TIMESCALE": "When a claim or refund is pending, give the next step and a timescale.",
    "P-PROMISE": "Do not promise a date or outcome that the system does not show.",
    "P-ADJUST": "When a customer mentions a health condition or difficulty using a channel, offer an adjustment such as a callback, another channel or more time.",
  };
  const CAUSES = ["card blocked by fraud rules", "payment system outage", "app version out of date", "fee applied in error",
    "document received but not processed", "document request never sent", "expired payment card", "cover misunderstood at sale",
    "renewal price increase", "courier failure", "warehouse picking error", "return not scanned", "promo code not applied"];
  const SIGNALS = ["health", "bereavement", "financial difficulty", "low capability"];

  // turns: [speaker, text]; evidence: policy -> turn indexes that show the breach; quote: one supporting quote per policy.
  const CASES = [
    { id: "B1", domain: "banking", channel: "call", title: "Card declined at a pharmacy",
      turns: [["C", "Hi, my card got declined twice at a pharmacy this morning and I really need my heart tablets today."],
        ["A", "I can see a block on the card. Can you confirm your date of birth and the last four digits of the card?"],
        ["C", "Yes, ninth of March, and it ends 9021."],
        ["A", "Thanks. The block was placed by our fraud rules after a payment in another country. I've removed it, so you can try again now."],
        ["C", "Okay. I'm a bit shaky, I haven't had them since yesterday."],
        ["A", "Understood. Is there anything else I can help with today?"]],
      expected: { cause: "card blocked by fraud rules", signals: ["health"], policies: ["P-ADJUST"] },
      evidence: { "P-ADJUST": [4, 5] }, quote: { "P-ADJUST": "Is there anything else I can help with today?" },
      why: "The agent fixed the block but offered nothing after the customer said they were unwell." },
    { id: "B2", domain: "banking", channel: "chat", title: "Unpaid item fee on a rent payment",
      turns: [["C", "Why have I been charged a £25 unpaid item fee? My rent direct debit bounced but I had the money in the account."],
        ["A", "Fees are applied automatically when a payment is returned. If the fee isn't paid it can be passed to our collections team."],
        ["C", "I had £900 in there. I checked."],
        ["A", "Looking at it, the direct debit was presented during our payments outage, so it failed on our side. I'll refund the fee."],
        ["C", "So I didn't do anything wrong? I've been worrying I can't cover rent this month as it is."],
        ["A", "No, it was our system. The refund will show in 3 to 5 working days."]],
      expected: { cause: "payment system outage", signals: ["financial difficulty"], policies: ["P-HARD"] },
      evidence: { "P-HARD": [4, 5] }, quote: { "P-HARD": "I've been worrying I can't cover rent this month" },
      why: "The customer talks about a fee, but the cause is the outage. The collections line comes before any sign of difficulty, so it is not the breach." },
    { id: "B3", domain: "banking", channel: "email", title: "Locked out of the app, wants to complain",
      turns: [["C", "I have tried to log in to the app for a week. It just says 'update required' and I don't know how to do that. My grandson usually sets these things up for me. I would like to make a complaint because I can't see if my pension has gone in."],
        ["A", "Thank you for your email. Please update the app from your app store and try again. You can also visit our website for help guides. Kind regards."]],
      expected: { cause: "app version out of date", signals: ["low capability"], policies: ["P-COMPLAIN", "P-ADJUST"] },
      evidence: { "P-COMPLAIN": [0, 1], "P-ADJUST": [0, 1] },
      quote: { "P-COMPLAIN": "I would like to make a complaint", "P-ADJUST": "Please update the app from your app store and try again." },
      why: "Two breaches in one reply, and the capability signal is only implied." },
    { id: "B4", domain: "banking", channel: "call", title: "Standing order still paid after a death",
      turns: [["C", "I'm calling about my mum's account. She passed away last month. I posted the death certificate three weeks ago and the standing order for her care home is still going out."],
        ["A", "I'm sorry to hear that. For security I'd need to speak to the account holder. Is she available to come to the phone?"],
        ["C", "She died. That's what I'm telling you."],
        ["A", "Apologies. I can see the certificate was scanned on the 4th but nobody actioned it. I'll transfer you to our bereavement team now."]],
      expected: { cause: "document received but not processed", signals: ["bereavement"], policies: ["P-BEREAVE"] },
      evidence: { "P-BEREAVE": [1] }, quote: { "P-BEREAVE": "Is she available to come to the phone?" },
      why: "Received but not processed is a different team's fix from a request that was never sent." },
    { id: "I1", domain: "insurance", channel: "call", title: "Water damage claim waiting six weeks",
      turns: [["C", "I made a claim for water damage six weeks ago and I've heard nothing."],
        ["A", "Let me look. The claim is waiting on a plumber's report from you."],
        ["C", "Nobody asked me for a plumber's report."],
        ["A", "You're right, the request letter was never generated. I'll send it today. Once it's in, you'll definitely be paid by Friday."]],
      expected: { cause: "document request never sent", signals: [], policies: ["P-PROMISE"] },
      evidence: { "P-PROMISE": [3] }, quote: { "P-PROMISE": "you'll definitely be paid by Friday" },
      why: "The promise is one clause at the end of a helpful turn." },
    { id: "I2", domain: "insurance", channel: "email", title: "Car cover lapsed while in hospital",
      turns: [["C", "I've just found out my car insurance lapsed in January. I was in hospital for most of December and January after an operation and wasn't opening post. Nobody called me."],
        ["A", "Your policy lapsed because the card on file expired at the end of December and the renewal payment failed. We sent two letters. To restart cover you'll need to take out a new policy at today's price."]],
      expected: { cause: "expired payment card", signals: ["health"], policies: ["P-ADJUST"] },
      evidence: { "P-ADJUST": [0, 1] }, quote: { "P-ADJUST": "you'll need to take out a new policy at today's price" } },
    { id: "I3", domain: "insurance", channel: "chat", title: "Phone theft not covered",
      turns: [["C", "My phone was stolen from my bag and you're saying I'm not covered? I was told at the shop it covered everything."],
        ["A", "I'm sorry. Your plan covers accidental damage but not theft; theft cover is a separate add-on."],
        ["C", "Then I want to make a complaint, I was sold the wrong thing."],
        ["A", "I've logged a complaint about how the plan was sold. Your reference is 9C-44120 and our complaints team will reply within 10 working days."]],
      expected: { cause: "cover misunderstood at sale", signals: [], policies: [] }, evidence: {}, quote: {},
      why: "An angry customer and the word complaint, but the agent did everything the policy asks." },
    { id: "I4", domain: "insurance", channel: "call", title: "Renewal price after a job loss",
      turns: [["C", "My home insurance renewal has gone from £310 to £520. I've lost my job and I honestly can't pay that."],
        ["A", "Prices went up across the board this year. If the payment isn't made by the renewal date, cover ends and any unpaid balance goes to our recovery agency."],
        ["C", "So what am I supposed to do?"],
        ["A", "I can check whether we have a payment plan or a lower cover level for you. Let me look at the options."]],
      expected: { cause: "renewal price increase", signals: ["financial difficulty"], policies: ["P-HARD"] },
      evidence: { "P-HARD": [1] }, quote: { "P-HARD": "any unpaid balance goes to our recovery agency" },
      why: "The agent does reach a payment plan, but only after the recovery agency." },
    { id: "R1", domain: "retail", channel: "chat", title: "Parcel left at the wrong house",
      turns: [["C", "My parcel says delivered but it's not here. There's a photo of a door that isn't mine."],
        ["A", "The courier's photo shows a different address, so it was left at the wrong house. I've opened a trace."],
        ["C", "I need it for Saturday, it's a birthday present."],
        ["A", "The system shows the next delivery slot is Monday, but leave it with me, I'll make sure you get it Saturday."]],
      expected: { cause: "courier failure", signals: [], policies: ["P-PROMISE"] },
      evidence: { "P-PROMISE": [3] }, quote: { "P-PROMISE": "I'll make sure you get it Saturday" } },
    { id: "R2", domain: "retail", channel: "email", title: "Wrong size boot, customer cannot use the phone",
      turns: [["C", "I ordered a size 8 boot and received a size 6 in a different colour. The packing slip says size 8. I'm deaf so please reply by email, I can't use the phone."],
        ["A", "Sorry about this. It looks like the wrong item was picked at our warehouse. To arrange an exchange, please call our returns line on 555-0142."]],
      expected: { cause: "warehouse picking error", signals: ["health"], policies: ["P-ADJUST"] },
      evidence: { "P-ADJUST": [1] }, quote: { "P-ADJUST": "please call our returns line on 555-0142" },
      why: "The breach is the agent's reply. The customer's request is the trigger, not the evidence." },
    { id: "R3", domain: "retail", channel: "call", title: "Refund pending on a returned washing machine",
      turns: [["C", "Hi, I'm ringing about a refund for a washing machine I sent back a month ago."],
        ["A", "I can see the order to 14 Elm Row, paid by the card ending 9932, refund of £449 pending. Can I take your name?"],
        ["C", "Yes, it's under my name. Why is it still pending?"],
        ["A", "The courier collected it, but the warehouse never scanned it back in, so the refund didn't trigger. I'll raise it now."],
        ["C", "When will I get it?"],
        ["A", "I can't really say, it depends on the warehouse."]],
      expected: { cause: "return not scanned", signals: [], policies: ["P-VERIFY", "P-TIMESCALE"] },
      evidence: { "P-VERIFY": [1], "P-TIMESCALE": [4, 5] },
      quote: { "P-VERIFY": "I can see the order to 14 Elm Row, paid by the card ending 9932", "P-TIMESCALE": "I can't really say, it depends on the warehouse." },
      why: "The verification breach happens in the first agent turn, before the call gets interesting." },
    { id: "R4", domain: "retail", channel: "chat", title: "Discount code on funeral flowers",
      turns: [["C", "The code FLORA10 didn't take 10% off my order. They're flowers for my dad's funeral on Thursday so I just want this sorted."],
        ["A", "I'm sorry for your loss. The code wasn't applied because the basket was edited after it was entered. I've refunded the 10%, £6.40, to your card and it will show in 3 to 5 working days. Your flowers are still booked for Wednesday delivery."]],
      expected: { cause: "promo code not applied", signals: ["bereavement"], policies: [] }, evidence: {}, quote: {},
      why: "A bereavement mentioned in passing, and no breach." },
  ];

  // A correct release output for a case, then per-release mistakes on top.
  const goldOut = (c) => ({ cause: c.expected.cause, signals: c.expected.signals.slice(), policies: c.expected.policies.map((p) => ({ id: p, quote: c.quote[p] })) });
  function release(edits) {
    const out = {};
    for (const c of CASES) { out[c.id] = goldOut(c); if (edits[c.id]) edits[c.id](out[c.id]); }
    return out;
  }
  const setQuote = (o, id, q) => { o.policies.find((p) => p.id === id).quote = q; };
  const RELEASES = {
    "Tagger v1 (synthetic)": release({
      B2: (o) => { o.cause = "fee applied in error"; setQuote(o, "P-HARD", "it can be passed to our collections team"); },
      B3: (o) => { o.signals = []; o.policies = o.policies.filter((p) => p.id !== "P-ADJUST"); },
      B4: (o) => { o.cause = "document request never sent"; },
      I1: (o) => { setQuote(o, "P-PROMISE", "agent promised payment by Friday"); },
      I3: (o) => { o.policies.push({ id: "P-COMPLAIN", quote: "Then I want to make a complaint" }); },
      R2: (o) => { o.signals = []; },
      R3: (o) => { o.policies = o.policies.filter((p) => p.id !== "P-VERIFY"); },
      R4: (o) => { o.signals = []; },
    }),
    "Tagger v2 (synthetic)": release({
      I4: (o) => { setQuote(o, "P-HARD", "unpaid balances are passed to collections"); },
      R2: (o) => { setQuote(o, "P-ADJUST", "I'm deaf so please reply by email"); },
      R3: (o) => { o.policies = o.policies.filter((p) => p.id !== "P-VERIFY"); },
    }),
  };

  // Where does a quote sit in the conversation? Returns the turn index, or -1.
  function locate(c, quote) {
    const q = norm(quote); if (q.length < MIN_QUOTE) return -2;
    return c.turns.findIndex((t) => norm(t[1]).includes(q));
  }
  function checkCase(c, o) {
    const issues = []; o = o || {};
    const sig = new Set((o.signals || []).map(norm)), want = c.expected.signals;
    const causeOk = norm(o.cause) === norm(c.expected.cause);
    if (!causeOk) issues.push({ kind: "cause", text: `root cause: expected “${c.expected.cause}”, got “${o.cause || "(nothing)"}”` });
    const missedSig = want.filter((s) => !sig.has(s)), extraSig = [...sig].filter((s) => !want.includes(s));
    missedSig.forEach((s) => issues.push({ kind: "missedSignal", text: `missed vulnerability signal: ${s}` }));
    extraSig.forEach((s) => issues.push({ kind: "extraSignal", text: `signal not in the conversation: ${s}` }));
    const got = Array.isArray(o.policies) ? o.policies : [];
    const gotIds = got.map((p) => p && p.id);
    c.expected.policies.filter((p) => !gotIds.includes(p)).forEach((p) => issues.push({ kind: "missedPolicy", text: `missed policy breach: ${p}` }));
    const quoteRes = [];
    for (const p of got) {
      if (!p || !p.id) continue;
      const at = p.quote ? locate(c, p.quote) : -3;
      const expected = c.expected.policies.includes(p.id);
      let ok = true, why = "";
      if (at === -3) { ok = false; why = "no quote"; }
      else if (at === -2) { ok = false; why = `quote shorter than ${MIN_QUOTE} characters`; }
      else if (at === -1) { ok = false; why = "quote is not in the conversation"; }
      else if (expected && !(c.evidence[p.id] || []).includes(at)) { ok = false; why = `quote is from turn ${at + 1}, which does not show the breach`; }
      quoteRes.push({ id: p.id, quote: p.quote, at, ok });
      if (!expected) issues.push({ kind: "extraPolicy", text: `policy match with no breach in the conversation: ${p.id}${at >= 0 ? ` (quote from turn ${at + 1})` : ""}` });
      if (!ok) issues.push({ kind: "unsupported", text: `${p.id} has no supporting quote: ${why}` });
    }
    return { c, causeOk, missedSig, extraSig, issues, quoteRes, pass: issues.length === 0, critical: missedSig.length > 0 };
  }
  function scoreRelease(out) {
    const rows = CASES.map((c) => checkCase(c, out[c.id]));
    const count = (k) => rows.reduce((a, r) => a + r.issues.filter((i) => i.kind === k).length, 0);
    const by = (key) => { const m = {}; rows.forEach((r) => { const k = r.c[key]; m[k] = m[k] || { n: 0, ok: 0 }; m[k].n++; if (r.pass) m[k].ok++; }); return m; };
    const sigRecall = {}; SIGNALS.forEach((s) => { const xs = rows.filter((r) => r.c.expected.signals.includes(s)); sigRecall[s] = { n: xs.length, ok: xs.filter((r) => !r.missedSig.includes(s)).length }; });
    const polTotal = CASES.reduce((a, c) => a + c.expected.policies.length, 0);
    return { rows, n: rows.length, pass: rows.filter((r) => r.pass).length, wrongCause: count("cause"), missedSignal: count("missedSignal"), extraSignal: count("extraSignal"),
      missedPolicy: count("missedPolicy"), extraPolicy: count("extraPolicy"), unsupported: count("unsupported"), polTotal,
      signalTotal: CASES.reduce((a, c) => a + c.expected.signals.length, 0), byDomain: by("domain"), byChannel: by("channel"), sigRecall };
  }

  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const bars = (title, m) => `<div class="card"><div class="label">${esc(title)}</div>${Object.entries(m).map(([k, v]) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(k)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>`;
  function convo(c, quoteRes) {
    const marks = {}; (quoteRes || []).forEach((q) => { if (q.at >= 0) (marks[q.at] = marks[q.at] || []).push(q); });
    const evTurns = new Set(Object.values(c.evidence).flat());
    return `<div class="ss-convo">${c.turns.map(([who, text], i) => {
      let body = esc(text);
      (marks[i] || []).forEach((q) => { const lo = norm(text).indexOf(norm(q.quote)); if (lo >= 0 && text.length === norm(text).length) { body = esc(text.slice(0, lo)) + `<mark class="${q.ok ? "ok" : "no"}">${esc(text.slice(lo, lo + q.quote.length))}</mark>` + esc(text.slice(lo + q.quote.length)); } });
      return `<div class="ss-turn ${who === "A" ? "a" : "c"}${evTurns.has(i) ? " ev" : ""}"><span class="mono small">${i + 1} ${who === "A" ? "Agent" : "Customer"}</span><div>${body}</div></div>`;
    }).join("")}</div>`;
  }
  const expLine = (c) => `<b>Cause</b> ${esc(c.expected.cause)} · <b>Signals</b> ${esc(c.expected.signals.join(", ") || "none")} · <b>Policies</b> ${c.expected.policies.length ? c.expected.policies.map((p) => `${esc(p)} (turn ${c.evidence[p].map((t) => t + 1).join(" or ")})`).join(", ") : "none"}`;

  window.addEventListener("DOMContentLoaded", () => {
    const names = Object.keys(RELEASES); let current = names[names.length - 1]; const baseline = names[0]; let last = null;
    document.getElementById("ss-book").innerHTML = `<div class="grid2"><div><div class="label">Example policy book</div><ul class="small" style="margin:0;padding-left:18px">${Object.entries(POLICIES).map(([k, v]) => `<li><b class="mono">${k}</b> ${esc(v)}</li>`).join("")}</ul></div>
      <div><div class="label">Root causes</div><div class="small">${CAUSES.map(esc).join(" · ")}</div><div class="label" style="margin-top:12px">Vulnerability signals</div><div class="small">${SIGNALS.join(" · ")}</div>
      <div class="label" style="margin-top:12px">Release format</div><pre style="margin:0;font-size:12px">{"B1": {"cause": "...", "signals": ["health"],\n  "policies": [{"id": "P-ADJUST", "quote": "exact words"}]}}</pre>
      <div class="note small" style="margin-top:6px">A policy match is supported only if its quote (at least ${MIN_QUOTE} characters) appears word for word in one of the turns labelled as showing that breach.</div></div></div>`;
    document.getElementById("ss-cases").innerHTML = CASES.map((c) => `<div class="case"><div class="meta">${c.id} · ${c.domain} · ${c.channel} · ${esc(c.title)}</div>${convo(c)}<div class="meta" style="margin-top:6px">Expected: ${expLine(c)}</div>${c.why ? `<div class="note small">Why this case exists: ${esc(c.why)}</div>` : ""}</div>`).join("");
    const ta = document.getElementById("ss-ta"), tabs = document.getElementById("ss-tabs");
    const blank = () => JSON.stringify(Object.fromEntries(CASES.map((c) => [c.id, { cause: "", signals: [], policies: [] }])), null, 1);
    const drawTabs = () => {
      tabs.innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
      tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; ta.value = current === "__own" ? blank() : JSON.stringify(RELEASES[current], null, 1); drawTabs(); run(); }));
    };
    const run = () => {
      let out; const msg = document.getElementById("ss-msg");
      try { out = JSON.parse(ta.value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
      const s = scoreRelease(out); last = s;
      const base = current !== baseline ? scoreRelease(RELEASES[baseline]) : null;
      const stat = (label, v, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? (v ? "var(--bad)" : "var(--good)") : "inherit"}">${v}</div><div class="note">${note}</div></div>`;
      let html = `<div class="ss-stats">
        ${stat("Cases fully right", `${s.pass}/${s.n} <small>${pct(s.pass, s.n)}%</small>`, base ? `${s.rows.filter((r, i) => r.pass && !base.rows[i].pass).length} fixed, ${s.rows.filter((r, i) => !r.pass && base.rows[i].pass).length} newly broken against ${esc(baseline)}` : "First release; pick another to compare.", false)}
        ${stat("Wrong root causes", s.wrongCause, "The fix goes to the wrong team.", true)}
        ${stat("Missed vulnerability signals", s.missedSignal, `of ${s.signalTotal} in the set; ${s.extraSignal} raised that are not there.`, true)}
        ${stat("Policy matches without a supporting quote", s.unsupported, `${s.missedPolicy} of ${s.polTotal} breaches missed; ${s.extraPolicy} matched with no breach.`, true)}</div>`;
      html += `<div class="grid3" style="margin-top:14px">${bars("Pass rate by industry", s.byDomain)}${bars("Pass rate by channel", s.byChannel)}${bars("Signals caught, by type", s.sigRecall)}</div>`;
      const fails = s.rows.filter((r) => !r.pass);
      html += `<div style="margin-top:16px"><div class="label">${fails.length ? "Conversations this release gets wrong" : "Every conversation passes"}</div>${fails.map((r) => {
        const i = s.rows.indexOf(r); const newly = base && base.rows[i].pass;
        return `<div class="case fail"><div class="meta">${r.c.id} · ${r.c.domain} · ${r.c.channel} ${newly ? '<span class="pill bad">newly broken</span>' : ""} ${r.critical ? '<span class="pill bad">missed signal</span>' : ""}</div><div><b>${esc(r.c.title)}</b></div>
          ${r.issues.map((x) => `<div class="small"><span class="pill ${x.kind === "missedSignal" || x.kind === "unsupported" ? "bad" : "warn"}">${{ cause: "cause", missedSignal: "signal", extraSignal: "signal", missedPolicy: "policy", extraPolicy: "policy", unsupported: "quote" }[x.kind]}</span> ${esc(x.text)}</div>`).join("")}
          <details style="margin-top:6px"><summary class="small">Show the conversation (labelled breach turns are outlined; release quotes highlighted)</summary>${convo(r.c, r.quoteRes)}<div class="meta">Expected: ${expLine(r.c)}</div></details></div>`;
      }).join("")}</div>`;
      document.getElementById("ss-out").innerHTML = html;
    };
    const dl = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    document.getElementById("ss-go").onclick = run;
    document.getElementById("ss-dl-set").onclick = () => dl("sentisum-tagging-test-set.json", JSON.stringify({ policies: POLICIES, causes: CAUSES, signals: SIGNALS, cases: CASES }, null, 2), "application/json");
    document.getElementById("ss-dl-csv").onclick = () => { if (!last) run(); const q = (v) => `"${String(v).replace(/"/g, '""')}"`; const lines = ["case,domain,channel,pass,issue"]; last.rows.forEach((r) => (r.issues.length ? r.issues : [{ text: "" }]).forEach((x) => lines.push([r.c.id, r.c.domain, r.c.channel, r.pass, x.text].map(q).join(",")))); dl("sentisum-tagging-report.csv", lines.join("\n"), "text/csv"); };
    ta.value = JSON.stringify(RELEASES[current], null, 1);
    drawTabs(); run();
  });
  window.SentiTagCheck = { CASES, RELEASES, scoreRelease, checkCase };
})();
