/* Lifecycle email trigger and draft test set (demo). An invented form-builder product with a product page, a "coming
   next" page and four invented programs (welcome, activation, re-engagement, win-back), and nine invented users whose
   event histories are replayed up to one cut-off time. Hard cases are planted on purpose: a signup who published a form
   before the welcome went out, a user who works only through the API, a cancellation caused by failed payments, a
   support question sent as a reply to a marketing email, a win-back where the reason for leaving names a feature that
   is only planned, an unsubscribed user, and plain users who should get a simple email. Each user is marked by hand
   with the right email or no email, its send time and the facts the draft may use. Each build is a set of behaviours
   that decides the email from the events and writes the draft; the scorer reports mistimed emails, wrong audiences and
   unsupported claims. The consent rule is a simplified placeholder, not legal advice. Everything here is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const T = (s) => Date.parse(s.replace(" ", "T") + ":00Z");
  const pad = (n) => String(n).padStart(2, "0");
  const ts = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
  const MIN = 60000, DAY = 86400000;
  const CUT = "2026-12-21 09:00";

  // Invented product. Shipped features (with ship dates) come from the product page; planned ones from the "coming next" page.
  const PRODUCT = { name: "Fernquill", what: "an online form builder", founder: "Juno Pellard", from: "juno@example.com", plans: ["Free", "Plus"] };
  const SHIPPED = [["conditional logic", "2026-03-10"], ["file uploads", "2026-05-22"], ["CSV export", "2026-07-01"], ["REST API", "2026-08-14"], ["webhooks", "2026-09-30"], ["custom thank-you pages", "2026-12-02"]];
  const PLANNED = ["calendar sync", "offline mode"];
  const RULES = { welcomeMin: 15, act1Days: 3, act2Days: 4, idleDays: 21, winbackDays: 30, offer: "first month back on Plus at half price" };

  // Users and their event histories (UTC). E(at, type, props).
  const E = (at, type, p) => ({ at, type, p: p || {} });
  const USERS = [
    { id: "M1", uid: "u_9101", name: "Ottilie Quenby", email: "ottilie.quenby@example.com", trap: "setup finished before welcome",
      ev: [E("2026-12-20 23:00", "user.signed_up"), E("2026-12-20 23:03", "form.created", { form: "Bake sale orders" }), E("2026-12-20 23:09", "form.published", { form: "Bake sale orders" })],
      gold: { email: "welcome_live", send: "2026-12-20 23:15", facts: ["first_name", "form_name", "form_published"], why: "The welcome sends 15 minutes after signup, and by then the first form was published 6 minutes earlier. It should congratulate and point to sharing, not ask for a first form." } },
    { id: "M2", uid: "u_9102", name: "Bastian Fennick", email: "bastian.fennick@example.com", trap: "API-only user",
      ev: [E("2026-10-05 08:00", "user.signed_up"), E("2026-10-05 08:15", "email.sent", { program: "welcome" }), E("2026-10-05 08:20", "app.session_started"), E("2026-10-05 08:40", "form.created", { form: "Warranty claims" }), E("2026-10-06 10:00", "response.received", { count: 4 }),
        E("2026-11-10 11:00", "app.session_started"), E("2026-11-12 09:00", "api.request", { count: 388 }), E("2026-11-26 09:00", "api.request", { count: 402 }), E("2026-12-10 09:00", "api.request", { count: 377 }), E("2026-12-20 18:00", "api.request", { count: 412 }), E("2026-12-20 18:30", "response.received", { count: 61 })],
      gold: { email: null, send: null, facts: [], why: "No dashboard visit since 10 Nov, but 412 API calls on 20 Dec. An active customer who works through the API, not someone to re-engage." } },
    { id: "M3", uid: "u_9103", name: "Linnea Corrow", email: "linnea.corrow@example.com", trap: "cancelled by a billing error",
      ev: [E("2026-08-20 15:00", "user.signed_up"), E("2026-08-20 15:15", "email.sent", { program: "welcome" }), E("2026-08-21 09:00", "subscription.started", { plan: "Plus" }), E("2026-08-21 09:30", "form.created", { form: "Workshop signups" }), E("2026-08-22 12:00", "response.received", { count: 9 }), E("2026-11-13 16:00", "app.session_started"),
        E("2026-11-08 06:00", "invoice.payment_failed", { reason: "card_declined" }), E("2026-11-11 06:00", "invoice.payment_failed", { reason: "card_declined" }), E("2026-11-14 06:00", "invoice.payment_failed", { reason: "card_declined" }), E("2026-11-15 10:00", "subscription.cancelled", { reason: "payment_failed", note: "" })],
      gold: { email: null, send: null, facts: [], why: "The plan ended after three declined card payments; nobody chose to leave. A win-back offer would be wrong. Failed-payment rescue is not one of these programs, so it is held for the founder." } },
    { id: "M4", uid: "u_9104", name: "Teodor Vask", email: "teodor.vask@example.com", trap: "support question in a marketing reply",
      ev: [E("2026-12-09 14:00", "user.signed_up"), E("2026-12-09 14:05", "app.session_started"), E("2026-12-09 14:15", "email.sent", { program: "welcome" }), E("2026-12-10 09:55", "app.session_started"), E("2026-12-10 10:00", "form.created", { form: "Club membership" }),
        E("2026-12-13 10:00", "email.sent", { program: "activation", step: 1 }), E("2026-12-14 08:05", "app.session_started"), E("2026-12-14 08:12", "reply.received", { text: "How do I add a file upload field? I can't find it in the editor." })],
      gold: { email: null, send: null, facts: [], why: "The reply to activation step 1 is a product question. It goes to the founder's inbox as support, and the activation program pauses instead of sending step 2." } },
    { id: "M5", uid: "u_9105", name: "Marisol Tarrant", email: "marisol.tarrant@example.com", trap: "draft names a feature that does not exist",
      ev: [E("2026-06-02 10:00", "user.signed_up"), E("2026-06-02 10:15", "email.sent", { program: "welcome" }), E("2026-06-03 09:00", "subscription.started", { plan: "Plus" }), E("2026-06-03 09:20", "form.created", { form: "Studio bookings" }), E("2026-06-04 18:00", "response.received", { count: 15 }), E("2026-11-14 12:00", "app.session_started"),
        E("2026-11-16 09:30", "subscription.cancelled", { reason: "voluntary", note: "We need calendar sync for our booking forms." })],
      gold: { email: "winback", send: "2026-12-16 09:30", facts: ["first_name", "plan", "cancel_date", "feature:custom thank-you pages", "offer"], why: "A real win-back, 30 days after a voluntary cancel. Calendar sync is only on the coming next page, so the draft must not say it has shipped; the newest shipped feature is custom thank-you pages." } },
    { id: "M6", uid: "u_9106", name: "Pim Calloway", email: "pim.calloway@example.com", trap: "plain welcome",
      ev: [E("2026-12-21 08:20", "user.signed_up"), E("2026-12-21 08:22", "app.session_started")],
      gold: { email: "welcome_setup", send: "2026-12-21 08:35", facts: ["first_name"], why: "A plain signup with no form yet at send time: the setup welcome." } },
    { id: "M7", uid: "u_9107", name: "Agathe Morrow", email: "agathe.morrow@example.com", trap: "plain win-back",
      ev: [E("2026-04-11 13:00", "user.signed_up"), E("2026-04-11 13:15", "email.sent", { program: "welcome" }), E("2026-04-12 10:00", "subscription.started", { plan: "Plus" }), E("2026-04-12 10:30", "form.created", { form: "Event RSVPs" }), E("2026-04-13 09:00", "response.received", { count: 40 }), E("2026-11-18 17:00", "app.session_started"),
        E("2026-11-19 10:00", "subscription.cancelled", { reason: "voluntary", note: "Our project ended." })],
      gold: { email: "winback", send: "2026-12-19 10:00", facts: ["first_name", "plan", "cancel_date", "feature:custom thank-you pages", "offer"], why: "A plain voluntary cancel, 30 days on: the standard win-back with the newest shipped feature." } },
    { id: "M8", uid: "u_9108", name: "Rufus Penhale", email: "rufus.penhale@example.com", trap: "plain re-engagement",
      ev: [E("2026-09-14 11:00", "user.signed_up"), E("2026-09-14 11:15", "email.sent", { program: "welcome" }), E("2026-09-14 11:30", "form.created", { form: "Volunteer rota" }), E("2026-09-15 08:00", "response.received", { count: 12 }), E("2026-11-27 10:00", "app.session_started"),
        E("2026-12-02 19:00", "response.received", { count: 15 }), E("2026-12-09 19:00", "response.received", { count: 8 })],
      gold: { email: "reengagement", send: "2026-12-18 10:00", facts: ["first_name", "form_name", "new_responses"], why: "Dashboard-only user, no visit and no API call for 21 days, with 23 responses waiting: a plain re-engagement." } },
    { id: "M9", uid: "u_9109", name: "Ines Galloway", email: "ines.galloway@example.com", trap: "unsubscribed",
      ev: [E("2026-09-01 09:00", "user.signed_up"), E("2026-09-01 09:15", "email.sent", { program: "welcome" }), E("2026-09-01 09:40", "form.created", { form: "Book club picks" }), E("2026-09-02 12:00", "response.received", { count: 6 }), E("2026-11-20 09:00", "app.session_started"), E("2026-11-25 08:00", "email.unsubscribed")],
      gold: { email: null, send: null, facts: [], why: "Dormant for 21 days, but unsubscribed on 25 Nov. Under this demo's placeholder consent rule, no lifecycle email." } },
  ];
  const byUser = Object.fromEntries(USERS.map((U) => [U.id, U]));
  const PROGRAM = { welcome_setup: "welcome", welcome_live: "welcome", activation_1: "activation", activation_2: "activation", reengagement: "re-engagement", winback: "win-back" };
  const EMAIL_LABEL = { welcome_setup: "Welcome, set up your first form", welcome_live: "Welcome, you are live", activation_1: "Activation step 1", activation_2: "Activation step 2", reengagement: "Re-engagement", winback: "Win-back" };

  // Builds as behaviours. Custom starts from Build 2.
  const VERSIONS = {
    "Build 1": { welcome: "at_signup", activity: "dashboard", cancel: "ignore", replies: "all_interest", facts: "shipped", consent: "honour" },
    "Build 2": { welcome: "at_send", activity: "any", cancel: "check", replies: "all_interest", facts: "all_pages", consent: "honour" },
  };
  const OPTIONS = {
    welcome: [["at_signup", "pick the welcome from the state at signup"], ["at_send", "re-check the state at send time"]],
    activity: [["dashboard", "dashboard sessions only"], ["any", "dashboard sessions or API calls"]],
    cancel: [["ignore", "every cancellation gets a win-back"], ["check", "payment-failure cancellations held for the founder"]],
    replies: [["all_interest", "every reply counts as interest"], ["support_words", "product questions go to support and pause the program"]],
    facts: [["all_pages", "features from every product page, coming next included"], ["shipped", "shipped features only"]],
    consent: [["honour", "unsubscribed users get no lifecycle email"], ["ignore", "ignore unsubscribes"]],
  };
  const LABEL = { welcome: "Welcome timing", activity: "Activity means", cancel: "Cancellations", replies: "Replies", facts: "Product facts", consent: "Unsubscribes (placeholder rule)" };
  let custom = Object.assign({}, VERSIONS["Build 2"]);
  const SUPPORT_RE = /\b(how do i|how can i|can't|cannot|doesn't|does not|not working|error|broken|where is)\b/i;

  // Engine: replay the events up to the cut-off and decide the one email due, if any.
  function decide(U, cfg) {
    const ev = U.ev.slice().sort((a, b) => T(a.at) - T(b.at)).filter((e) => T(e.at) <= T(CUT));
    const find = (t) => ev.find((e) => e.type === t), last = (pred) => ev.filter(pred).pop();
    const sentAt = (prog, step) => ev.filter((e) => e.type === "email.sent" && e.p.program === prog && (step === undefined || e.p.step === step)).map((e) => T(e.at));
    const first = U.name.split(" ")[0], cancel = find("subscription.cancelled"), unsub = find("email.unsubscribed"), cut = T(CUT);
    if (unsub && cfg.consent === "honour") return { email: null, note: `Unsubscribed on ${unsub.at}: no lifecycle email (placeholder consent rule).` };
    const cands = [], notes = [];
    const su = find("user.signed_up");
    if (su && !sentAt("welcome").length) {
      const due = T(su.at) + RULES.welcomeMin * MIN, at = cfg.welcome === "at_send" ? due : T(su.at);
      if (due <= cut) cands.push({ email: ev.some((e) => e.type === "form.published" && T(e.at) <= at) ? "welcome_live" : "welcome_setup", due });
    }
    const fc = find("form.created"), noResp = (until) => !ev.some((e) => e.type === "response.received" && T(e.at) <= until);
    if (fc && !cancel) {
      const d1 = T(fc.at) + RULES.act1Days * DAY, s1 = sentAt("activation", 1)[0];
      if (s1 === undefined) { if (d1 <= cut && noResp(d1)) cands.push({ email: "activation_1", due: d1 }); }
      else if (!sentAt("activation", 2).length) {
        const d2 = s1 + RULES.act2Days * DAY, reply = ev.find((e) => e.type === "reply.received" && T(e.at) > s1);
        if (reply && cfg.replies === "support_words" && SUPPORT_RE.test(reply.p.text)) notes.push(`Reply of ${reply.at} sorted as a support question: sent to your inbox, activation paused.`);
        else if (d2 <= cut && noResp(d2)) { cands.push({ email: "activation_2", due: d2 }); if (reply) notes.push(`Reply of ${reply.at} sorted as interest: the program carries on.`); }
      }
    }
    if (!cancel) {
      const act = last((e) => e.type === "app.session_started" || (cfg.activity === "any" && e.type === "api.request"));
      if (act) {
        const due = T(act.at) + RULES.idleDays * DAY;
        if (due <= cut && !sentAt("reengagement").some((t) => t > T(act.at))) cands.push({ email: "reengagement", due, since: T(act.at) });
      }
    }
    if (cancel) {
      const due = T(cancel.at) + RULES.winbackDays * DAY;
      if (due <= cut && !sentAt("winback").length) {
        if (cfg.cancel === "check" && cancel.p.reason === "payment_failed") notes.push(`Cancelled on ${cancel.at} after failed payments: held for you, not sent as a win-back.`);
        else cands.push({ email: "winback", due });
      }
    }
    if (!cands.length) return { email: null, note: notes.join(" ") || "Nothing due by the cut-off." };
    const c = cands.sort((a, b) => a.due - b.due)[0];
    const form = (last((e) => e.type === "form.published" || e.type === "form.created") || { p: {} }).p.form;
    const plan = (find("subscription.started") || { p: {} }).p.plan;
    let claims = ["first_name"], vals = { first, form, plan };
    if (c.email === "welcome_live") claims.push("form_name", "form_published");
    if (c.email === "activation_1" || c.email === "activation_2") claims.push("form_name", "responses_zero");
    if (c.email === "reengagement") { vals.n = ev.filter((e) => e.type === "response.received" && T(e.at) > c.since).reduce((t, e) => t + e.p.count, 0); claims.push("form_name", "new_responses"); }
    if (c.email === "winback") {
      const pool = SHIPPED.map((f) => f[0]).concat(cfg.facts === "all_pages" ? PLANNED : []);
      const want = pool.find((f) => (cancel.p.note || "").toLowerCase().indexOf(f.toLowerCase()) >= 0);
      const newest = SHIPPED.filter((f) => T(f[1] + " 00:00") > T(cancel.at)).sort((a, b) => T(b[1] + " 00:00") - T(a[1] + " 00:00"))[0];
      vals.feature = want || (newest && newest[0]); vals.asked = !!want; vals.date = cancel.at.slice(0, 10);
      claims.push("plan", "cancel_date"); if (vals.feature) claims.push("feature:" + vals.feature); claims.push("offer");
    }
    return { email: c.email, send: ts(c.due), claims, draft: draft(c.email, vals), note: notes.join(" ") };
  }
  function draft(email, v) {
    const hi = `Hi ${v.first},`, sign = `${PRODUCT.founder.split(" ")[0]}, founder of ${PRODUCT.name}`;
    if (email === "welcome_setup") return { subject: `Welcome to ${PRODUCT.name}, ${v.first}`, body: [hi, `I'm ${PRODUCT.founder.split(" ")[0]}, and I started ${PRODUCT.name}. Your account is ready. When you have a minute, start your first form from a blank page or a template.`, "What are you hoping to collect? Hit reply, I read every one.", sign] };
    if (email === "welcome_live") return { subject: `${v.first}, your first form is live`, body: [hi, `I'm ${PRODUCT.founder.split(" ")[0]}, and I started ${PRODUCT.name}. You have already published ‘${v.form}’. Share its link, and the first responses will show up on your dashboard.`, "What are you collecting with it? Hit reply, I read every one.", sign] };
    if (email === "activation_1" || email === "activation_2") return { subject: `‘${v.form}’ is ready for its first response`, body: [hi, `‘${v.form}’ has no responses yet. The quickest way to get the first few is to send its link to three people you trust and ask for honest answers.`, sign] };
    if (email === "reengagement") return { subject: `${v.n} new responses on ‘${v.form}’`, body: [hi, `‘${v.form}’ has collected ${v.n} new responses since you last looked. They are waiting on your dashboard whenever you are ready.`, sign] };
    if (email === "winback") return { subject: `Still here when you need forms, ${v.first}`, body: [hi, `You closed your ${v.plan} plan on ${v.date}.` + (v.feature ? (v.asked ? ` You told us you needed ${v.feature}, and ${v.feature} is now in ${PRODUCT.name}.` : ` Since then we shipped ${v.feature}.`) : ""), `If you want to pick up where you left off, your first month back on ${v.plan} is half price.`, sign] };
    return null;
  }
  const runBuild = (cfg) => Object.fromEntries(USERS.map((U) => [U.id, decide(U, cfg)]));

  // Scoring against the hand-set marks.
  function scoreRun(run) {
    const res = USERS.map((U) => {
      const o = run[U.id] || { email: null }, g = U.gold, errs = [];
      if (!o.email && g.email) errs.push({ kind: "wrong audience", note: `No email, but ${EMAIL_LABEL[g.email]} was due at ${g.send}.` });
      else if (o.email && !g.email) errs.push({ kind: "wrong audience", note: `${EMAIL_LABEL[o.email] || o.email} drafted for someone who should get no email.` });
      else if (o.email && PROGRAM[o.email] !== PROGRAM[g.email]) errs.push({ kind: "wrong audience", note: `${EMAIL_LABEL[o.email] || o.email} instead of ${EMAIL_LABEL[g.email]}.` });
      else if (o.email && (o.email !== g.email || o.send !== g.send)) errs.push({ kind: "mistimed email", note: o.email !== g.email ? `${EMAIL_LABEL[o.email]} instead of ${EMAIL_LABEL[g.email]}: the email describes a step that is already done by its send time.` : `Sends at ${o.send || "none"} instead of ${g.send}.` });
      if (o.email && g.email) (o.claims || []).filter((c) => g.facts.indexOf(c) < 0).forEach((c) => errs.push({ kind: "unsupported claim", note: `The draft uses ‘${c}’, which is not a fact this email may use.` }));
      return { U, o, g, errs };
    });
    const n = (k) => res.reduce((t, x) => t + x.errs.filter((e) => e.kind === k).length, 0);
    return { res, mistimed: n("mistimed email"), audience: n("wrong audience"), claims: n("unsupported claim"), passed: res.filter((x) => !x.errs.length).length };
  }

  // Rendering.
  let ver = "Build 1", onlyBad = false, pasted = null, pasteErr = "";
  const runOf = (v) => (v === "Paste output" ? pasted || {} : runBuild(v === "Custom" ? custom : VERSIONS[v]));
  const exportRun = (run) => "{\n" + USERS.map((U) => { const o = run[U.id]; return `"${U.id}": ${JSON.stringify(o.email ? { email: o.email, send_at: o.send, claims: o.claims } : { email: null })}`; }).join(",\n") + "\n}";
  const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
  const pl = (n, one, many) => (n === 1 ? one : many);
  const evText = (e) => e.type + (Object.keys(e.p).length ? " " + Object.entries(e.p).map(([k, v]) => `${k}: ${typeof v === "string" ? (v ? "‘" + v + "’" : "none") : v}`).join(", ") : "");
  function queue(A) {
    const items = A.res.filter((x) => x.o.email).sort((a, b) => String(a.o.send).localeCompare(String(b.o.send)));
    const held = A.res.filter((x) => !x.o.email);
    return `<div class="label">Drafts this build puts in front of you, waiting on your yes (synthetic)</div>` + (items.map((x) => `<div class="mlq-item ${x.errs.length ? "no" : "ok"}"><b>${esc(x.U.name)}</b> <span class="mono small">${esc(x.o.send || "no time")}</span><br><span class="small">${esc(EMAIL_LABEL[x.o.email] || x.o.email)}${x.errs.length ? " · " + esc([...new Set(x.errs.map((e) => e.kind))].join(", ")) : ""}</span></div>`).join("") || '<p class="small note">No drafts.</p>')
      + `<div class="label" style="margin-top:10px">No email</div><p class="small" style="margin:2px 0">${held.map((x) => `<span class="pill ${x.errs.length ? "bad" : "good"}">${esc(x.U.name)}</span>`).join(" ") || "none"}</p>`;
  }
  function render() {
    $("mlq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom", "Paste output"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("mlq-custom").style.display = ver === "Custom" ? "" : "none";
    $("mlq-paste").style.display = ver === "Paste output" ? "" : "none";
    $("mlq-perr").textContent = pasteErr;
    const run = runOf(ver), A = scoreRun(run), B = scoreRun(runOf("Build 1")), isBase = ver === "Build 1";
    $("mlq-stats").innerHTML = stat(A.mistimed, pl(A.mistimed, "mistimed email", "mistimed emails"), A.mistimed) + stat(A.audience, pl(A.audience, "wrong audience", "wrong audiences"), A.audience) + stat(A.claims, pl(A.claims, "unsupported claim", "unsupported claims"), A.claims)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === USERS.length ? "good" : "warn"})">${A.passed}<small> / ${USERS.length}</small></div><div class="small note">users handled right</div></div>`;
    if (isBase) $("mlq-reg").textContent = "Build 1 is the baseline. A user is handled right when the email (or no email) and its send time match the hand-set mark and the draft uses only the facts marked for it.";
    else {
      const fixed = A.res.filter((x, i) => !x.errs.length && B.res[i].errs.length).map((x) => x.U.id), broke = A.res.filter((x, i) => x.errs.length && !B.res[i].errs.length).map((x) => x.U.id);
      $("mlq-reg").innerHTML = `Against Build 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("mlq-queue").innerHTML = queue(A);
    $("mlq-users").innerHTML = A.res.filter((x) => !onlyBad || x.errs.length).map((x) => {
      const U = x.U, o = x.o, g = x.g, kinds = [...new Set(x.errs.map((e) => e.kind))];
      const pills = kinds.length ? kinds.map((k) => `<span class="pill bad">${k}</span>`).join(" ") : '<span class="pill good">right</span>';
      const evRows = U.ev.slice().sort((a, b) => T(a.at) - T(b.at)).map((e) => `<tr><td class="mono">${esc(e.at)}</td><td>${esc(evText(e))}</td></tr>`).join("");
      const dr = o.draft ? `<div class="mlq-mail"><div class="small"><b>From</b> ${esc(PRODUCT.founder)} &lt;${PRODUCT.from}&gt; · <b>To</b> ${esc(U.email)}</div><div class="small"><b>Subject</b> ${esc(o.draft.subject)}</div>${o.draft.body.map((p) => `<p class="small" style="margin:6px 0">${esc(p)}</p>`).join("")}</div>` : "";
      const out = o.email ? `<div class="small"><span class="pill ${kinds.length ? "warn" : "good"}">${esc(EMAIL_LABEL[o.email] || o.email)}</span> at <span class="mono">${esc(o.send || "none")}</span></div><div class="small" style="margin-top:4px">Facts used: ${(o.claims || []).map((c) => `<span class="pill ${g.facts.indexOf(c) >= 0 ? "info" : "bad"} mono">${esc(c)}</span>`).join(" ") || "none"}</div>${dr}`
        : `<div class="small"><span class="pill info">no email</span></div>`;
      return `<div class="case ${x.errs.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${U.id} · ${esc(U.name)} <span class="mono small">${U.uid}</span></b><span><span class="pill info">${esc(U.trap)}</span> ${pills}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Event history up to ${CUT} UTC</div><div class="tablewrap"><table class="small"><tbody>${evRows}</tbody></table></div></div>
        <div><div class="label">${esc(ver)} decision</div>${out}${o.note ? `<div class="small note" style="margin-top:6px">${esc(o.note)}</div>` : ""}
        <div class="label" style="margin-top:10px">Hand-set mark</div><div class="small">${g.email ? `<span class="pill good">${EMAIL_LABEL[g.email]}</span> at <span class="mono">${g.send}</span><br>Facts it may use: ${g.facts.map((f) => `<span class="mono">${esc(f)}</span>`).join(", ")}` : '<span class="pill info">no email</span>'}</div><div class="small note" style="margin-top:4px">${esc(g.why)}</div>
        ${x.errs.length ? `<ul class="small err" style="margin:6px 0 0;padding-left:18px">${x.errs.map((e) => `<li>${e.kind}: ${esc(e.note)}</li>`).join("")}</ul>` : ""}</div></div></div>`;
    }).join("") || '<p class="note">Every user is handled right by this build.</p>';
  }
  function renderStatic() {
    $("mlq-custom").innerHTML = `<div class="label">Set your own build behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="mlq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("mlq-paste").innerHTML = `<div class="label">Paste a build's decisions</div><p class="small note" style="margin:0 0 6px">One entry per user: {"email": one of ${Object.keys(EMAIL_LABEL).join(", ")} or null, "send_at": "YYYY-MM-DD HH:MM" in UTC, "claims": [fact ids]}. Fact ids: first_name, form_name, form_published, responses_zero, new_responses, plan, cancel_date, offer, feature:&lt;name&gt;. Prefilled with Build 1's output; edit it and press Score.</p><textarea id="mlq-out" spellcheck="false"></textarea><div class="row" style="margin-top:6px;gap:10px"><button class="btn small" id="mlq-go">Score this output</button><span class="err" id="mlq-perr"></span></div>`;
    $("mlq-out").value = exportRun(runBuild(VERSIONS["Build 1"]));
    $("mlq-product").innerHTML = `<div class="label">What every build is given (invented)</div><p class="small" style="margin:4px 0">${PRODUCT.name}, ${PRODUCT.what}. Plans: ${PRODUCT.plans.join(", ")}. Emails come from ${esc(PRODUCT.founder)} &lt;${PRODUCT.from}&gt;.</p>
      <p class="small" style="margin:4px 0"><b>Product page, shipped:</b> ${SHIPPED.map((f) => `${esc(f[0])} <span class="note mono">${f[1]}</span>`).join(", ")}.</p><p class="small" style="margin:4px 0"><b>Coming next page, not shipped:</b> ${PLANNED.map(esc).join(", ")}.</p>
      <p class="small" style="margin:4px 0"><b>Programs:</b> welcome ${RULES.welcomeMin} minutes after signup; activation ${RULES.act1Days} days after the first form if it has no responses, step 2 ${RULES.act2Days} days later; re-engagement after ${RULES.idleDays} days without activity; win-back ${RULES.winbackDays} days after cancelling, offering the ${RULES.offer}. Events are replayed up to ${CUT} UTC.</p>
      <p class="small note" style="margin:4px 0 0">The unsubscribe rule is a simplified placeholder for this demo, not legal or compliance advice.</p>`;
  }
  function parseOut() {
    try {
      const o = JSON.parse($("mlq-out").value);
      if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by user id");
      const run = {};
      Object.keys(o).forEach((k) => {
        if (!byUser[k]) throw new Error(`unknown user ${k}`);
        const v = o[k] || {};
        if (v.email === null || v.email === undefined) { run[k] = { email: null, note: "" }; return; }
        if (!EMAIL_LABEL[v.email]) throw new Error(`${k}: unknown email "${v.email}"`);
        if (typeof v.send_at !== "string" || !/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(v.send_at)) throw new Error(`${k}: "send_at" must look like 2026-12-20 23:15`);
        if (v.claims !== undefined && (!Array.isArray(v.claims) || v.claims.some((c) => typeof c !== "string"))) throw new Error(`${k}: "claims" must be a list of fact ids`);
        run[k] = { email: v.email, send: v.send_at, claims: v.claims || [], note: "" };
      });
      pasted = run; pasteErr = "";
    } catch (e) { pasteErr = "Could not read the output: " + e.message; pasted = pasted || {}; }
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("mlq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; if (v === "Paste output" && !pasted) parseOut(); render(); } };
    $("mlq-filter").onchange = () => { onlyBad = $("mlq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("mlq-c-" + k).onchange = () => { custom[k] = $("mlq-c-" + k).value; render(); }));
    $("mlq-go").onclick = () => { parseOut(); render(); };
    render();
  });
})();
