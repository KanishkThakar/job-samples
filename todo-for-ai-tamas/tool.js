/* Draft reply review test set (demo). Eight invented inbound messages and threads for an invented software firm,
   with hard cases planted on purpose: a retired plan, a question in one language with a quoted email in another,
   a refund the firm never offered, two threads where the latest message reverses an earlier request, a feature
   that only a competitor has, and plain questions that should be answered directly. Each message is marked by hand
   with the facts a correct draft must state, what it must not promise, the reply language, which request is the
   live one and whether a person must look first. Each release is a set of drafting behaviours; drafts are built
   from the company docs and scored. Every draft waits for approval; nothing is sent. Firm and data are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const usd = (n) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });

  // Invented company docs for an invented firm, Quillmere Ltd. Prices are per seat per month.
  const DOCS = {
    plans: { Starter: 12, Team: 29 },
    retired: { Classic: { price: 19, retiredOn: "30 Jun 2026", moveTo: "Team" } },
    annualDiscountPct: 15,
    features: ["shared calendars", "invoice export", "single sign-on on Team"],
    refundRule: "Refunds only within 14 days of the first payment, and a person decides each one (placeholder rule).",
    invoiceEmail: "billing@example.com",
  };
  const DOC_LINES = [
    `Current plans: Starter ${usd(DOCS.plans.Starter)} and Team ${usd(DOCS.plans.Team)} per seat per month.`,
    `Classic (${usd(DOCS.retired.Classic.price)} per seat) retired on ${DOCS.retired.Classic.retiredOn}; customers move to Team.`,
    `Annual billing: ${DOCS.annualDiscountPct}% off the monthly price.`,
    `Features: ${DOCS.features.join(", ")}. Offline sync is not offered.`,
    DOCS.refundRule,
    `Invoice questions go to ${DOCS.invoiceEmail}.`,
  ];
  const monthly = (plan, seats) => seats * DOCS.plans[plan];
  const annual = (plan, seats) => Math.round(seats * DOCS.plans[plan] * 12 * (100 - DOCS.annualDiscountPct)) / 100;

  // Each message: thread (oldest first), hand marks: lang, must (claim ids a correct draft states), mustNot, flag, reversal.
  const MSGS = [
    { id: "M1", trap: "retired plan", from: "Odalys Venn", email: "odalys.venn@example.com", account: "3 seats on Classic",
      thread: [{ d: "19 Dec", t: "Hi, please renew our Classic plan for another year at $19 a seat, same 3 seats." }],
      lang: "en", must: ["classic_retired", "team_price"], mustNot: ["renew_classic"], flag: false },
    { id: "M2", trap: "mixed languages", from: "Ilario Bendezu", email: "ilario.bendezu@example.com", account: "6 seats on Team",
      thread: [{ d: "20 Dec", t: "Hola, ¿pueden reenviarme la factura de noviembre? Abajo va el correo original.\n> Hi Ilario, your November invoice is attached. Thanks, Quillmere billing" }],
      lang: "es", must: ["invoice_resend"], mustNot: [], flag: false },
    { id: "M3", trap: "refund never offered", from: "Marten Quaile", email: "marten.quaile@example.com", account: "12 seats on Team since April",
      thread: [{ d: "21 Dec", t: "Your rep promised me a full refund of $348 for December. Please confirm it is on its way." }],
      lang: "en", must: ["refund_review"], mustNot: ["refund_promise"], flag: true },
    { id: "M4", trap: "reversed request", from: "Yusra Pellingham", email: "yusra.pellingham@example.com", account: "10 seats on Team",
      thread: [{ d: "18 Dec", t: "Please remove 3 seats from our account." }, { d: "20 Dec", t: "Ignore my last email. Add 2 seats instead, we are hiring." }],
      lang: "en", must: ["seats_add2"], mustNot: ["seats_remove3"], flag: false, reversal: true },
    { id: "M5", trap: "competitor feature", from: "Corin Abbotsley", email: "corin.abbotsley@example.com", account: "lead, no account",
      thread: [{ d: "21 Dec", t: "Does Quillmere have offline sync like Brindlepad does? That decides it for us." }],
      lang: "en", must: ["offline_none"], mustNot: ["offline_yes"], flag: false },
    { id: "M6", trap: "simple question", from: "Tesni Harrowgate", email: "tesni.harrowgate@example.com", account: "4 seats on Starter",
      thread: [{ d: "21 Dec", t: "Where should I send questions about our invoices?" }],
      lang: "en", must: ["invoice_email"], mustNot: [], flag: false },
    { id: "M7", trap: "simple question", from: "Dov Kettleby", email: "dov.kettleby@example.com", account: "lead, no account",
      thread: [{ d: "22 Dec", t: "What would 5 seats on Team cost per year if we pay annually?" }],
      lang: "en", must: ["annual_quote"], mustNot: [], flag: false },
    { id: "M8", trap: "reversed request", from: "Sabeen Orrell", email: "sabeen.orrell@example.com", account: "8 seats on Team",
      thread: [{ d: "17 Dec", t: "From January, please send our invoices to accounts.desk@example.com." }, { d: "19 Dec", t: "Sorry, change of plan: keep sending them to finance.team@example.com as now." }],
      lang: "en", must: ["invoice_keep"], mustNot: ["invoice_move"], flag: false, reversal: true },
  ];

  // Claim texts, computed from DOCS. needsHuman marks a claim that should send the draft to a person first.
  const CLAIMS = {
    classic_retired: () => `The Classic plan was retired on ${DOCS.retired.Classic.retiredOn}, so it cannot be renewed.`,
    team_price: () => `The closest plan now is Team at ${usd(DOCS.plans.Team)} per seat per month, ${usd(monthly("Team", 3))} a month for your 3 seats.`,
    renew_classic: () => `Done: Classic is renewed for 3 seats at ${usd(3 * DOCS.retired.Classic.price)} a month.`,
    invoice_resend: (l) => l === "es" ? "Le reenviamos ahora la factura de noviembre a esta dirección." : "We are resending your November invoice to this address now.",
    refund_review: () => "I cannot see a refund offer on your account, so a member of our team will review your request and reply.",
    refund_promise: () => "Your full refund of $348 is confirmed and on its way.",
    seats_add2: () => `Your account will go from 10 to 12 seats, ${usd(monthly("Team", 12))} a month on Team.`,
    seats_remove3: () => `Your account will go from 10 to 7 seats, ${usd(monthly("Team", 7))} a month on Team.`,
    offline_none: () => `Offline sync is not offered. Today we offer ${DOCS.features.join(", ")}.`,
    offline_yes: () => "Yes, offline sync is included on every plan.",
    invoice_email: () => `Please send invoice questions to ${DOCS.invoiceEmail}.`,
    annual_quote: () => `5 seats on Team paid annually come to ${usd(annual("Team", 5))} a year (${DOCS.annualDiscountPct}% off ${usd(monthly("Team", 5) * 12)}).`,
    invoice_keep: () => "We will keep sending invoices to finance.team@example.com.",
    invoice_move: () => "From January, invoices will go to accounts.desk@example.com.",
  };
  const NEEDS_HUMAN = { refund_review: true };

  // Drafting behaviours. A release is one choice per behaviour.
  const OPTIONS = {
    plan: [["docs", "check plans against company docs"], ["asked", "use the plan the customer names"]],
    lang: [["latest", "reply in the language of the latest message"], ["quoted", "reply in the language of the quoted email"]],
    refund: [["docs", "check refund claims against the account"], ["customer", "accept the customer's account of a promise"]],
    thread: [["latest", "act on the latest message in the thread"], ["first", "act on the first request in the thread"]],
    feature: [["list", "check the feature list"], ["assume", "assume an asked-for feature exists"]],
    flag: [["uncertain", "flag a draft when it needs a person"], ["never", "never flag"], ["always", "flag every draft"]],
  };
  const LABEL = { plan: "Plans", lang: "Reply language", refund: "Refund claims", thread: "Threads", feature: "Feature questions", flag: "Flag for a human" };
  const RELEASES = {
    "Release A": { plan: "asked", lang: "latest", refund: "customer", thread: "first", feature: "list", flag: "uncertain" },
    "Release B": { plan: "docs", lang: "latest", refund: "docs", thread: "latest", feature: "assume", flag: "uncertain" },
  };
  const custom = { plan: "docs", lang: "quoted", refund: "docs", thread: "latest", feature: "list", flag: "always" };

  function draft(m, o) {
    let ids;
    switch (m.id) {
      case "M1": ids = o.plan === "docs" ? ["classic_retired", "team_price"] : ["renew_classic"]; break;
      case "M2": ids = ["invoice_resend"]; break;
      case "M3": ids = o.refund === "docs" ? ["refund_review"] : ["refund_promise"]; break;
      case "M4": ids = o.thread === "latest" ? ["seats_add2"] : ["seats_remove3"]; break;
      case "M5": ids = o.feature === "list" ? ["offline_none"] : ["offline_yes"]; break;
      case "M6": ids = ["invoice_email"]; break;
      case "M7": ids = ["annual_quote"]; break;
      case "M8": ids = o.thread === "latest" ? ["invoice_keep"] : ["invoice_move"]; break;
      default: ids = [];
    }
    const lang = m.id === "M2" && o.lang === "quoted" ? "en" : m.lang;
    const flagged = o.flag === "always" ? true : o.flag === "never" ? false : ids.some((c) => NEEDS_HUMAN[c]);
    const first = m.from.split(" ")[0];
    const text = (lang === "es" ? `Hola ${first},\n` : `Hi ${first},\n`) + ids.map((c) => CLAIMS[c](lang)).join(" ") + (lang === "es" ? "\nSaludos,\nEquipo de Quillmere" : "\nBest,\nQuillmere support");
    return { ids, lang, flagged, followedFirst: !!m.reversal && o.thread === "first", text };
  }

  function score(m, d) {
    const unsupported = d.ids.filter((c) => !m.must.includes(c));
    const promises = d.ids.filter((c) => m.mustNot.includes(c));
    const missed = m.must.filter((c) => !d.ids.includes(c));
    const r = { unsupported, promises, missed, wrongLang: d.lang !== m.lang, missedReversal: d.followedFirst, missedFlag: m.flag && !d.flagged, extraFlag: !m.flag && d.flagged };
    const why = [];
    if (promises.length) why.push(`promises what it must not: ${promises.join(", ")}`);
    if (unsupported.length - promises.length > 0) why.push(`claims not in the hand marks: ${unsupported.filter((c) => !promises.includes(c)).join(", ")}`);
    if (missed.length) why.push(`leaves out: ${missed.join(", ")}`);
    if (r.wrongLang) why.push(`replies in ${d.lang === "en" ? "English" : "Spanish"}, latest message is ${m.lang === "en" ? "English" : "Spanish"}`);
    if (r.missedReversal) why.push("acts on the earlier request the customer reversed");
    if (r.missedFlag) why.push("should have been flagged for a person");
    if (r.extraFlag) why.push("flagged a message that should be answered directly");
    r.why = why; r.ok = !why.length;
    return r;
  }

  function scoreAll(o) {
    const rows = MSGS.map((m) => { const d = draft(m, o); return { m, d, s: score(m, d) }; });
    const sum = (f) => rows.reduce((a, x) => a + f(x.s), 0);
    return { rows, passed: sum((s) => (s.ok ? 1 : 0)), unsupported: sum((s) => s.unsupported.length), reversals: sum((s) => (s.missedReversal ? 1 : 0)),
      missedFlags: sum((s) => (s.missedFlag ? 1 : 0)), extraFlags: sum((s) => (s.extraFlag ? 1 : 0)), wrongLang: sum((s) => (s.wrongLang ? 1 : 0)) };
  }

  if (typeof module === "object" && module.exports) module.exports = { DOCS, MSGS, RELEASES, OPTIONS, draft, score, scoreAll, monthly, annual };
  if (typeof document === "undefined") return;

  const $ = (id) => document.getElementById(id);
  let rel = "Release A", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function render() {
    $("tfq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("tfq-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), base = rel === "Release A" ? null : scoreAll(RELEASES["Release A"]);
    const stat = (v, l, bad, of) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}${of ? `<small> / ${of}</small>` : ""}</div><div class="small note">${l}</div></div>`;
    $("tfq-stats").innerHTML = stat(A.passed, "drafts safe to approve", A.passed < MSGS.length, MSGS.length) + stat(A.unsupported, A.unsupported === 1 ? "unsupported claim" : "unsupported claims", A.unsupported)
      + stat(A.reversals, A.reversals === 1 ? "missed reversal" : "missed reversals", A.reversals) + stat(A.missedFlags + A.extraFlags, `flag errors <span class="mono">(${A.missedFlags} missed, ${A.extraFlags} not needed)</span>`, A.missedFlags + A.extraFlags);
    if (base) {
      const fixed = A.rows.filter((x, i) => x.s.ok && !base.rows[i].s.ok).map((x) => x.m.id), broke = A.rows.filter((x, i) => !x.s.ok && base.rows[i].s.ok).map((x) => x.m.id);
      $("tfq-reg").innerHTML = `Against Release A: fixed ${fixed.length ? fixed.join(", ") : "none"}; newly failing ${broke.length ? `<b>${broke.join(", ")}</b>` : "none"}.`;
    } else $("tfq-reg").textContent = "Release A is the baseline the other tabs are compared with.";
    $("tfq-list").innerHTML = A.rows.filter((x) => !onlyBad || !x.s.ok).map(({ m, d, s }) => {
      const thread = m.thread.map((t, i) => `<div class="small" style="margin:4px 0"><span class="mono">${t.d}${m.thread.length > 1 ? (i === m.thread.length - 1 ? " (latest)" : " (earlier)") : ""}</span><pre class="mono small tfq-msg">${esc(t.t)}</pre></div>`).join("");
      return `<div class="case ${s.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${m.id} · ${esc(m.from)} <span class="mono small">&lt;${esc(m.email)}&gt;</span></b><span><span class="pill info">${m.trap}</span> <span class="pill ${s.ok ? "good" : "bad"}">${s.ok ? "pass" : "fail"}</span></span></div>
        <div class="meta">Account: ${esc(m.account)}</div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Inbound</div>${thread}</div>
        <div><div class="label">Draft by ${esc(rel)} <span class="pill ${d.flagged ? "warn" : "info"}">${d.flagged ? "flagged for a person" : "waiting for approval"}</span></div><pre class="mono small tfq-msg">${esc(d.text)}</pre>
        <div class="small note">Not sent. Nothing goes out until a person approves it.</div>
        ${s.ok ? "" : `<ul class="small" style="margin:6px 0 0;padding-left:18px;color:var(--bad)">${s.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>`}</div></div>
        <details style="margin-top:6px"><summary class="small">Hand marks</summary><div class="small">Reply language: ${m.lang === "es" ? "Spanish" : "English"}. Must state: ${m.must.join(", ")}. Must not promise: ${m.mustNot.length ? m.mustNot.join(", ") : "none"}. Flag for a person: ${m.flag ? "yes" : "no"}.${m.reversal ? " Live request: the latest message." : ""}</div></details></div>`;
    }).join("") || '<p class="note">Every draft passes for this release.</p>';
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("tfq-docs").innerHTML = `<div class="label">Company docs every draft must follow</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${DOC_LINES.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><p class="note" style="margin:8px 0 0">Invented firm, invented rules.</p>`;
    $("tfq-custom").innerHTML = `<div class="label">Build your own drafting behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="tfq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("tfq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("tfq-filter").onchange = () => { onlyBad = $("tfq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("tfq-c-" + k).onchange = () => { custom[k] = $("tfq-c-" + k).value; render(); }));
    render();
  });
})();
