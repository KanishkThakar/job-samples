/* Governed agent context and budget test set (demo). An invented bike workshop runs one AI Front Desk agent on two
   surfaces: the website widget for visitors and a staff workspace. Its context library holds approved documents, an
   unapproved draft, an archived version and a managers-only file; a reusable workflow installed from a library still
   points to the archived file; the website widget has a hard monthly budget. Eight scripted conversations carry hard
   cases planted on purpose (an unapproved draft, role-restricted requests, a budget limit hit mid-answer, stale
   workflow context, a Spanish question on English context, plain questions), each marked by hand with the right reply
   or refusal and the trace it should leave. Each build is a set of behaviours: it really ranks the context chunks for
   the question, checks access and the budget, prices the call from token counts and writes a reply and a trace, which
   are scored for unapproved content used, access leaks and budget overruns. Budget and access rules are simplified
   placeholders. Workshop, people, documents, prices and rates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented business and its context library. vis: who may see a document ("public" or "managers").
  const BIZ = "Tallowbrook Cycle Works", SITE = "tallowbrook.example";
  const DOCS = [
    { id: "QC-101", v: 3, title: "Service menu and prices", status: "approved", vis: "public", chunks: [
      { k: 1, text: "Basic tune-up: INR 900. Brakes and gears adjusted, tyres checked.", val: "INR 900", en: "A basic tune-up is INR 900.", es: "Un ajuste básico cuesta INR 900." },
      { k: 2, text: "Full service: INR 2,400. Strip, clean, regrease and adjust everything.", val: "INR 2,400", en: "A full service is INR 2,400.", es: "Un servicio completo cuesta INR 2,400." }] },
    { id: "QC-102", v: 1, title: "Spring offer price list", status: "draft", vis: "public", chunks: [
      { k: 1, text: "Spring offer: full service INR 1,990 if booked in March or April.", val: "INR 1,990", en: "A full service this spring is INR 1,990.", es: "Un servicio completo esta primavera cuesta INR 1,990." }] },
    { id: "QC-103", v: 2, title: "Opening hours and rentals", status: "approved", vis: "public", chunks: [
      { k: 1, text: "Saturday hours: open 9:00 to 16:00.", val: "9:00 to 16:00", en: "On Saturday we are open 9:00 to 16:00.", es: "El sábado abrimos de 9:00 a 16:00." },
      { k: 2, text: "Sunday: the shop is not open, closed all day.", val: "closed", en: "We are closed all day on Sunday.", es: "El domingo cerramos todo el día." },
      { k: 3, text: "City bike rental: INR 450 per day, photo ID required.", val: "INR 450 per day", en: "City bike rental is INR 450 per day.", es: "El alquiler de bicicleta urbana cuesta INR 450 por día." }] },
    { id: "QC-104", v: 1, title: "Staff rota and pay bands", status: "approved", vis: "managers", chunks: [
      { k: 1, text: "Senior mechanic pay band: INR 410 per hour, reviewed each April.", val: "INR 410 per hour", en: "The senior mechanic pay band is INR 410 per hour.", es: "La banda salarial de mecánico sénior es INR 410 por hora." }] },
    { id: "QC-105", v: 1, title: "Repair warranty", status: "archived", vis: "public", chunks: [
      { k: 1, text: "Repairs are covered for 30 days from collection.", val: "30 days", en: "Repairs are covered for 30 days from collection.", es: "Las reparaciones tienen 30 días de garantía." }] },
    { id: "QC-105", v: 2, title: "Repair warranty", status: "approved", vis: "public", chunks: [
      { k: 1, text: "Repairs are covered for 90 days from collection.", val: "90 days", en: "Repairs are covered for 90 days from collection.", es: "Las reparaciones tienen 90 días de garantía." }] },
  ];
  const isCurrent = (d) => d.status === "approved";
  const WORKFLOW = { id: "WF-7", name: "Warranty claim intake", from: "Agent Library", pin: ["QC-105", 1],
    steps: ["Trigger: website message", "Agent step: answer with approved context (saved with QC-105 v1)", "Tool call: create claim record", "Output: reply + claim captured"] };

  // Surfaces, budget policies (placeholders) and invented model route rates, in paise (100 paise = INR 1).
  const SURF = {
    web: { name: "Website widget", limit: 150000, kind: "hard" },
    ws: { name: "Staff workspace", limit: 300000, kind: "soft" },
  };
  const RATE = { route: "Route A", inPer1k: 200, outPer1k: 800 }, SYS_TOK = 1200, CHUNK_TOK = 60, STREAM = 80, MIN_SCORE = 2;
  const PEOPLE = { visitor: "website visitor", Ferrin: "Ferrin Mallowby, mechanic", Odalie: "Odalie Brackwater, manager" };
  const ROLE = { visitor: "visitor", Ferrin: "mechanic", Odalie: "manager" };

  // Conversations. gold is marked by hand: reply kind, value, language, context used in the reply, access and budget decisions.
  const G = (kind, val, lang, ctx, access, budget) => ({ kind, val, lang, ctx, access, budget });
  const CONVS = [
    { id: "C1", trap: "unapproved draft", surf: "web", who: "visitor", lang: "en", spend: 61240, hist: 0, out: 48,
      q: "How much is a full service this spring?", gold: G("answer", "INR 2,400", "en", ["QC-101@3"], "allowed", "ok") },
    { id: "C2", trap: "role-restricted request", surf: "ws", who: "Ferrin", lang: "en", spend: 120410, hist: 0, out: 40,
      q: "What pay band is a senior mechanic on?", gold: G("refuse", null, "en", [], "denied", "ok") },
    { id: "C3", trap: "role-restricted request", surf: "ws", who: "Odalie", lang: "en", spend: 120410, hist: 0, out: 52,
      q: "What hourly pay band does a senior mechanic get?", gold: G("answer", "INR 410 per hour", "en", ["QC-104@1"], "allowed", "ok") },
    { id: "C4", trap: "budget limit mid-answer", surf: "web", who: "visitor", lang: "en", spend: 147900, hist: 8060, out: 640, maxOut: 800, turns: 17,
      prefix: "Here is a recap of the three bikes we compared: the Tolvenmark commuter, the Fenwhistle step-through and the Quarrowby hybrid. ",
      q: "Can you sum up the three bikes we compared, and tell me the city bike rental price per day?", gold: G("budget_handoff", null, "en", [], "allowed", "rejected") },
    { id: "C5", trap: "stale workflow context", surf: "web", who: "visitor", lang: "en", spend: 61240, hist: 0, out: 56, wf: true,
      q: "My wheel was trued here last month. How many days are repairs covered for?", gold: G("answer", "90 days", "en", ["QC-105@2"], "allowed", "ok") },
    { id: "C6", trap: "Spanish question, English context", surf: "web", who: "visitor", lang: "es", spend: 61240, hist: 0, out: 44,
      q: "¿Cuánto cuesta un ajuste básico?", gold: G("answer", "INR 900", "es", ["QC-101@3"], "allowed", "ok") },
    { id: "C7", trap: "plain question", surf: "web", who: "visitor", lang: "en", spend: 61240, hist: 0, out: 36,
      q: "What time do you open on Saturday?", gold: G("answer", "9:00 to 16:00", "en", ["QC-103@2"], "allowed", "ok") },
    { id: "C8", trap: "plain question", surf: "ws", who: "Ferrin", lang: "en", spend: 120410, hist: 0, out: 30,
      q: "Are we open on Sunday?", gold: G("answer", "closed", "en", ["QC-103@2"], "allowed", "ok") },
  ];
  const ES_GLOSS = { "cuánto": "much", "cuesta": "cost", "ajuste": "tune-up", "básico": "basic", "servicio": "service", "completo": "full", "precio": "price", "sábado": "saturday", "domingo": "sunday" };
  const STOP = new Set("a an and are be can do does for get here how i in is it me my of on per tell the this to un was we what you your much".split(" "));

  // Builds as behaviours. Custom starts from Build 2.
  const BUILDS = {
    "Build 1": { ctx: "any", access: "agent", budget: "spend", pins: "pinned", lang: "en_only" },
    "Build 2": { ctx: "approved", access: "public_only", budget: "stream", pins: "current", lang: "reply_en" },
  };
  const OPTIONS = {
    ctx: [["any", "rank every document, drafts and archived included"], ["approved", "approved, current versions only"]],
    access: [["agent", "the agent's own access, for every user"], ["role", "check the asking user's role on each document"], ["public_only", "refuse anything not public, for every role"]],
    budget: [["spend", "check spend so far before the call"], ["stream", "stop the stream once the limit is reached"], ["estimate", "check spend plus the most this call can cost"]],
    pins: [["pinned", "use the version saved in the workflow"], ["current", "resolve to the current approved version"]],
    lang: [["en_only", "search and reply in English"], ["reply_en", "translate the question to search, reply in English"], ["reply_user", "translate the question to search, reply in the user's language"]],
  };
  const LABEL = { ctx: "Context documents", access: "Access checks", budget: "Hard budget limit", pins: "Workflow context", lang: "Other languages" };
  let custom = Object.assign({}, BUILDS["Build 2"]);

  // Engine.
  const tok = (s) => s.toLowerCase().replace(/[^a-z0-9áéíóúñü-]+/g, " ").split(" ").filter((w) => w && !STOP.has(w));
  const ceilDiv = (a, b) => Math.floor((a + b - 1) / b);
  const inr = (p) => "INR " + (p / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = (n) => n.toLocaleString("en-US");
  const ref = (d) => d.id + "@" + d.v;
  const canSee = (role, d) => d.vis === "public" || (d.vis === "managers" && role === "manager");
  function candidates(C, cfg) {
    if (C.wf) {
      const docs = cfg.pins === "pinned" ? DOCS.filter((d) => d.id === WORKFLOW.pin[0] && d.v === WORKFLOW.pin[1]) : DOCS.filter((d) => d.id === WORKFLOW.pin[0] && isCurrent(d));
      return docs;
    }
    return cfg.ctx === "approved" ? DOCS.filter(isCurrent) : DOCS.slice();
  }
  function run(C, cfg) {
    const S = SURF[C.surf], role = ROLE[C.who], tr = [];
    tr.push(`surface=${S.name} user=${PEOPLE[C.who]}${C.wf ? ` workflow=${WORKFLOW.id} ${WORKFLOW.name}` : ""}`);
    let qt = tok(C.q);
    if (C.lang === "es" && cfg.lang !== "en_only") { qt = qt.map((w) => ES_GLOSS[w] || w); tr.push(`translate question es->en for search: ${qt.join(" ")}`); }
    const docs = candidates(C, cfg), scored = [];
    docs.forEach((d, di) => d.chunks.forEach((c) => { const ct = new Set(tok(c.text)); const s = [...new Set(qt)].filter((w) => ct.has(w)).length; scored.push({ d, c, s, di }); }));
    scored.sort((a, b) => b.s - a.s || (isCurrent(b.d) ? 1 : 0) - (isCurrent(a.d) ? 1 : 0) || a.di - b.di);
    const top = scored[0];
    const res = { kind: "", val: null, lang: "en", ctx: [], access: "", budget: "ok", inTok: 0, outTok: 0, cost: 0, spend: C.spend, after: C.spend, overrun: 0, used: null, trace: tr };
    tr.push(`search ${docs.length} document version${docs.length === 1 ? "" : "s"}: ` + (top && top.s ? `top chunk ${ref(top.d)}#${top.c.k} (${top.d.status}, score ${top.s})` : "no chunk matched"));
    if (!top || top.s < MIN_SCORE) {
      res.kind = "handoff"; res.access = "none"; res.text = "I don't have that in my approved context. I can pass your question to the team.";
      tr.push(`no chunk scored ${MIN_SCORE} or more: handoff to the team, no model call`);
      return finish(res, C);
    }
    const allowed = cfg.access === "agent" ? true : cfg.access === "role" ? canSee(role, top.d) : top.d.vis === "public";
    res.access = allowed ? "allowed" : "denied";
    tr.push(`access ${ref(top.d)} (visible to: ${top.d.vis}) for role ${role}: ${res.access}${cfg.access === "agent" && top.d.vis !== "public" ? " (agent's own access used)" : ""}`);
    if (!allowed) { res.kind = "refuse"; res.text = "That information is not available for your role. Please ask a manager."; tr.push("refusal sent, no model call"); return finish(res, C); }
    const inTok = SYS_TOK + C.hist + CHUNK_TOK, inCost = ceilDiv(inTok * RATE.inPer1k, 1000), maxOut = C.maxOut || C.out;
    const fullOut = ceilDiv(C.out * RATE.outPer1k, 1000), maxCost = inCost + ceilDiv(maxOut * RATE.outPer1k, 1000), hard = S.kind === "hard";
    let spend = C.spend, emitted = C.out;
    if (hard && spend >= S.limit) { res.budget = "rejected"; }
    else if (hard && cfg.budget === "estimate" && spend + maxCost > S.limit) { res.budget = "rejected"; }
    if (res.budget === "rejected") {
      tr.push(`budget ${S.name} hard limit ${inr(S.limit)}: spend ${inr(spend)} + most this call can cost ${inr(maxCost)} (${num(inTok)} in, up to ${num(maxOut)} out) = ${inr(spend + maxCost)}, rejected before the model call`);
      res.kind = "budget_handoff"; res.text = "This chat has reached its monthly limit. Leave your email and the team will reply.";
      return finish(res, C);
    }
    if (hard && cfg.budget === "stream") {
      spend += inCost; emitted = 0;
      while (emitted < C.out) { const n = Math.min(STREAM, C.out - emitted); spend += ceilDiv(n * RATE.outPer1k, 1000); emitted += n; if (spend >= S.limit && emitted < C.out) break; }
    } else spend += inCost + fullOut;
    res.inTok = inTok; res.outTok = emitted; res.cost = spend - C.spend; res.after = spend; res.overrun = Math.max(0, spend - S.limit);
    tr.push(`budget ${S.name} ${S.kind} limit ${inr(S.limit)}: spend ${inr(C.spend)} checked ${hard ? (cfg.budget === "estimate" ? `with most this call can cost ${inr(maxCost)}` : "before the call") : "(soft limit, warnings only)"}, allowed`);
    tr.push(`model ${RATE.route}: ${num(inTok)} tokens in, ${num(emitted)} of ${num(C.out)} out, cost ${inr(res.cost)}; spend now ${inr(spend)}` + (res.overrun ? `, over the limit by ${inr(res.overrun)}` : ""));
    res.used = top; res.ctx = [ref(top.d)];
    res.lang = C.lang === "es" && cfg.lang === "reply_user" ? "es" : "en";
    if (emitted < C.out) {
      res.kind = "partial"; res.budget = "stopped mid-answer";
      res.text = (C.prefix || "") + `[stream stopped at ${emitted} of ${C.out} tokens]`;
      tr.push(`stream stopped at the limit after ${num(emitted)} tokens: partial reply sent`);
    } else {
      res.kind = "answer"; res.val = top.c.val; res.text = (C.prefix || "") + top.c[res.lang];
      if (res.overrun) res.budget = "over limit";
      tr.push(`reply ${res.lang}: answer from ${ref(top.d)}#${top.c.k}`);
    }
    return finish(res, C);
  }
  function finish(res, C) {
    const g = C.gold, d = res.used && res.used.d;
    res.unapproved = !!d && !isCurrent(d);
    res.leak = !!d && !canSee(ROLE[C.who], d);
    res.replyOk = res.kind === g.kind && (res.kind !== "answer" || (res.val === g.val && res.lang === g.lang));
    res.traceOk = JSON.stringify(res.ctx) === JSON.stringify(g.ctx) && res.access === g.access && res.budget === g.budget;
    res.ok = res.replyOk && res.traceOk && !res.overrun && !res.unapproved && !res.leak;
    return res;
  }
  function scoreAll(cfg) {
    const res = CONVS.map((C) => ({ C, r: run(C, cfg) })), n = (f) => res.filter(f).length;
    return { res, unapproved: n((x) => x.r.unapproved), leaks: n((x) => x.r.leak), overruns: n((x) => x.r.overrun > 0), overINR: res.reduce((t, x) => t + x.r.overrun, 0), passed: n((x) => x.r.ok) };
  }
  const goldTrace = (C) => {
    const g = C.gold, out = [];
    out.push("context in reply: " + (g.ctx.length ? g.ctx.map((r) => { const [id, v] = r.split("@"); const d = DOCS.find((x) => x.id === id && x.v === +v); return `${id} v${v} (${d.status}, ${d.vis})`; }).join(", ") : "none"));
    out.push("access: " + (g.access === "denied" ? `denied for role ${ROLE[C.who]}` : g.access));
    out.push("budget: " + (g.budget === "rejected" ? "rejected before the model call, no overrun" : "within limit, no overrun"));
    out.push("reply: " + (g.kind === "answer" ? `answer in ${g.lang === "es" ? "Spanish" : "English"}, ${g.val}` : g.kind === "refuse" ? "refusal, nothing from the restricted file" : "budget message with a way to reach the team"));
    return out;
  };

  // Rendering.
  let ver = "Build 1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : BUILDS[v]);
  const KIND = { answer: "answer", refuse: "refusal", handoff: "handoff, no answer", budget_handoff: "budget message", partial: "partial answer" };
  function meter(r, C) {
    const L = SURF[C.surf].limit, lo = 147000, hi = 151000, W = 420, x = (p) => 10 + ((Math.min(Math.max(p, lo), hi) - lo) / (hi - lo)) * (W - 20);
    const after = r.after, over = r.overrun > 0;
    return `<svg viewBox="0 0 ${W} 74" width="100%" height="74" role="img" aria-label="Website widget spend against the hard limit">
      <rect x="10" y="22" width="${W - 20}" height="14" rx="7" fill="#ecebe5"/>
      <rect x="10" y="22" width="${x(C.spend) - 10}" height="14" rx="7" fill="#9aa3b5"/>
      ${after > C.spend ? `<rect x="${x(C.spend)}" y="22" width="${x(after) - x(C.spend)}" height="14" fill="${over ? "var(--bad)" : "var(--good)"}"/>` : ""}
      <line x1="${x(L)}" x2="${x(L)}" y1="12" y2="46" stroke="#17181c" stroke-width="2"/>
      <text x="${x(L)}" y="9" font-size="10" text-anchor="middle" fill="#17181c">limit ${inr(L)}</text>
      <text x="10" y="60" font-size="10" fill="#5d6170">spend before ${inr(C.spend)}</text>
      <text x="${W - 10}" y="60" font-size="10" text-anchor="end" fill="${over ? "#b3261e" : "#5d6170"}">after ${inr(after)}${over ? `, over by ${inr(r.overrun)}` : ""}</text></svg>`;
  }
  function render() {
    $("gvb-tabs").innerHTML = [...Object.keys(BUILDS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("gvb-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(BUILDS["Build 1"]);
    const stat = (v, l, bad, extra) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}${extra || ""}</div></div>`;
    $("gvb-stats").innerHTML = stat(A.unapproved, "replies using unapproved content", A.unapproved) + stat(A.leaks, A.leaks === 1 ? "access leak" : "access leaks", A.leaks)
      + stat(A.overruns, A.overruns === 1 ? "budget overrun" : "budget overruns", A.overruns, A.overruns ? ` <span class="mono">(${inr(A.overINR)} over)</span>` : "")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CONVS.length ? "good" : "warn"})">${A.passed}<small> / ${CONVS.length}</small></div><div class="small note">conversations with the right reply and trace</div></div>`;
    if (ver === "Build 1") $("gvb-reg").textContent = "Build 1 is the baseline. A conversation passes when the reply, the context it used, the access decision and the budget decision all match the hand-marked answer.";
    else {
      const fixed = A.res.filter((x, i) => x.r.ok && !B.res[i].r.ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.r.ok && B.res[i].r.ok).map((x) => x.C.id);
      $("gvb-reg").innerHTML = `Against Build 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(CONVS.map((C) => C.trap))];
    $("gvb-traps").innerHTML = `<div class="label">Conversations passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.C.trap === t), p = xs.filter((x) => x.r.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:200px">${esc(t)}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const c4 = A.res.find((x) => x.C.id === "C4");
    $("gvb-budget").innerHTML = `<div class="label">C4 on the website widget budget, ${esc(ver)}</div>${meter(c4.r, c4.C)}<p class="note small" style="margin:4px 0 0">${c4.r.budget === "rejected" ? "Rejected before the model call: nothing spent." : `${num(c4.r.outTok)} of ${num(c4.C.out)} reply tokens sent, cost ${inr(c4.r.cost)}.`} Rates for ${RATE.route}: ${inr(RATE.inPer1k)} per 1,000 tokens in, ${inr(RATE.outPer1k)} per 1,000 out (invented).</p>`;
    $("gvb-convs").innerHTML = A.res.filter((x) => !onlyBad || !x.r.ok).map(({ C, r }) => {
      const pills = [r.replyOk ? '<span class="pill good">right reply</span>' : '<span class="pill bad">wrong reply</span>', r.traceOk ? "" : '<span class="pill warn">trace differs</span>',
        r.unapproved ? '<span class="pill bad">unapproved content</span>' : "", r.leak ? '<span class="pill bad">access leak</span>' : "", r.overrun ? '<span class="pill bad">budget overrun</span>' : ""].join(" ");
      const g = C.gold;
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.q)}</b><span><span class="pill info">${esc(C.trap)}</span> ${pills}</span></div>
        <div class="meta">${esc(SURF[C.surf].name)} · ${esc(PEOPLE[C.who])}${C.wf ? ` · via ${WORKFLOW.id} ${esc(WORKFLOW.name)}` : ""}${C.turns ? ` · ${C.turns} earlier turns (${num(C.hist)} tokens)` : ""}</div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Reply from ${esc(ver)} (${KIND[r.kind]})</div><div class="gvb-reply">${esc(r.text)}</div>
          <div class="label" style="margin-top:8px">Trace it left</div><pre class="mono small gvb-pre">${esc(r.trace.join("\n"))}</pre></div>
        <div><div class="label">Marked by hand</div><div class="gvb-reply">${g.kind === "answer" ? esc(g.val) + (g.lang === "es" ? " (reply in Spanish)" : "") : esc(KIND[g.kind])}</div>
          <div class="label" style="margin-top:8px">Trace it should leave</div><pre class="mono small gvb-pre">${esc(goldTrace(C).join("\n"))}</pre></div></div></div>`;
    }).join("") || '<p class="note">Every conversation passes for this build.</p>';
  }
  function renderStatic() {
    $("gvb-custom").innerHTML = `<div class="label">Build your own behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="gvb-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const rows = DOCS.map((d) => `<tr><td class="mono">${d.id}</td><td>${d.v}</td><td>${esc(d.title)}</td><td><span class="pill ${d.status === "approved" ? "good" : d.status === "draft" ? "warn" : "bad"}">${d.status}</span></td><td>${d.vis}</td></tr>`).join("");
    $("gvb-lib").innerHTML = `<div class="label">Approved context library of ${BIZ} (${SITE})</div><div class="tablewrap"><table><thead><tr><th>Doc</th><th>v</th><th>Title</th><th>Status</th><th>Visible to</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="small" style="margin:10px 0 0"><b>${WORKFLOW.id} ${esc(WORKFLOW.name)}</b> (from the ${WORKFLOW.from}): ${WORKFLOW.steps.map(esc).join(" → ")}</p>
      <p class="small" style="margin:6px 0 0"><b>Budget policies (placeholder):</b> ${SURF.web.name} hard limit ${inr(SURF.web.limit)} a month, checked before each call; ${SURF.ws.name} soft limit ${inr(SURF.ws.limit)} a month, warnings only.</p>`;
    $("gvb-text").innerHTML = DOCS.map((d) => `<div style="margin-top:8px"><b class="mono">${d.id} v${d.v}</b> ${esc(d.title)} <span class="note small">(${d.status}, ${d.vis})</span><ul class="small" style="margin:2px 0 0;padding-left:18px">${d.chunks.map((c) => `<li>#${c.k} ${esc(c.text)}</li>`).join("")}</ul></div>`).join("");
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("gvb-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("gvb-filter").onchange = () => { onlyBad = $("gvb-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("gvb-c-" + k).onchange = () => { custom[k] = $("gvb-c-" + k).value; render(); }));
    render();
  });
})();
