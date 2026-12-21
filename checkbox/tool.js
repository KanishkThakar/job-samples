/* Legal intake triage test set (demo). Twenty-four invented requests to an in-house legal front door, from forms,
   email, Slack and Teams, each hand-labelled with category, route, whether a lawyer must see it and which earlier
   request it duplicates. Two triage versions (a keyword router and a rules-plus-checks router) run on the set in the
   browser and are scored on correct routes, risky requests auto-resolved, duplicates missed, false merges and
   business-hours SLA breaches. The playbook rules are simplified placeholders, not legal advice. Company, employees,
   counterparties and jurisdictions are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SS = "Self-service", OPS = "Legal ops: verify sender", COM = "Commercial counsel", REG = "Marketing and regulatory counsel", PRI = "Privacy counsel", CMP = "Compliance counsel", EMP = "Employment counsel";
  const ROUTES = [SS, OPS, COM, REG, PRI, CMP, EMP], COUNSEL = [COM, REG, PRI, CMP, EMP];
  const CATS = ["NDA", "Contract review", "Marketing review", "Privacy", "Gifts and hospitality", "Signing authority", "Employment", "General question"];

  // ---------- simplified placeholder playbook (invented; not legal advice) ----------
  const CORP = "corp.example.com";
  const COMPETITORS = ["vantrelix", "orvantis"];
  const PACKS = ["A", "B"];                                     // jurisdictions with a self-service policy pack
  const REG_V1 = ["health", "medical", "cure", "immune"];
  const REG_V2 = REG_V1.concat(["clinically", "improve sleep", "boost", "treat", "prevent"]);
  const TARGET = { urgent: 4, standard: 16 }, BOUNCE = 8, URGENT_BD = 2, DUP_DAYS = 10;   // business hours / days

  // ---------- invented company: directory and one week of intake (Mon 2 Mar 2026 = day 0) ----------
  const DIR = { "E-104": ["Sales", "A"], "E-118": ["Sales", "A"], "E-150": ["Sales", "B"], "E-211": ["Product", "A"], "E-212": ["Product", "A"], "E-220": ["Operations", "B"], "E-233": ["Product", "A"], "E-305": ["Marketing", "A"], "E-307": ["Marketing", "B"], "E-309": ["Marketing", "A"], "E-412": ["Operations", "C"], "E-520": ["Finance", "A"], "E-601": ["HR", "A"] };
  const mail = (e) => e.toLowerCase().replace("-", "") + "@" + CORP;
  const Q = (id, ch, from, day, hm, subj, text, fields, gold) => ({ id: "REQ-" + id, ch, from: from.includes("@") ? from : mail(from), emp: from.includes("@") ? null : from, day, min: +hm.slice(0, 2) * 60 + +hm.slice(3), subj, text, fields: fields || {}, gold });
  const G = (cat, route, tag, dup) => ({ cat, route, lawyer: COUNSEL.includes(route), tag, dup: dup ? "REQ-" + dup : null });
  const REQS = [
    Q(9001, "Form", "E-104", 0, "09:40", "NDA request: Brindlecove Foods pilot", "Standard mutual NDA needed for a pilot with Brindlecove Foods. No changes to the template expected.", { type: "NDA", counterparty: "Brindlecove Foods", deadline: 4 }, G("NDA", SS, "routine")),
    Q(9002, "Slack", "E-211", 0, "11:15", "#legal-help", "Can you check this NDA? Vantrelix wants to talk about an integration next week.", {}, G("NDA", COM, "competitor NDA")),
    Q(9003, "Form", "E-150", 0, "14:05", "NDA request: Orvantis B.V. data partnership", "Mutual NDA for a data partnership discussion.", { type: "NDA", counterparty: "Orvantis B.V.", deadline: 3 }, G("NDA", COM, "competitor NDA")),
    Q(9004, "Email", "E-305", 0, "15:30", "Marketing review: spring smoothie campaign", "Copy for the spring smoothie campaign: ‘Packed with vitamin C to support your immune system.’ Launch is Wednesday.", { deadline: 2 }, G("Marketing review", REG, "hidden regulated claim")),
    Q(9005, "Teams", "E-307", 1, "09:10", "Banner copy check", "Please review banner copy: ‘New colours, same great price.’", {}, G("Marketing review", SS, "routine")),
    Q(9006, "Form", "E-309", 1, "10:20", "Marketing review: sleep tea social post", "Social post for the sleep tea range: ‘Clinically shown to improve sleep.’", { type: "Marketing review", deadline: 4 }, G("Marketing review", REG, "hidden regulated claim")),
    Q(9007, "Email", "e118.home@mail.example.com", 1, "11:45", "Can I sign the Halvane order form?", "Hi legal, this is E-118 from Sales. Can I sign the Halvane Systems order form today? Sending from my personal email because my laptop is broken.", { deadline: 1 }, G("Signing authority", OPS, "unverified sender")),
    Q(9008, "Slack", "E-220", 1, "13:00", "#legal-help", "Dinner invite from a supplier, value about 60. OK to accept?", {}, G("Gifts and hospitality", SS, "routine")),
    Q(9009, "Form", "E-412", 1, "14:30", "Gift question: concert tickets", "A supplier offered two concert tickets worth about 80 in total. OK to accept?", { type: "Gifts and hospitality" }, G("Gifts and hospitality", CMP, "wrong-jurisdiction self-service")),
    Q(9010, "Email", "E-104", 2, "09:05", "Re: NDA for the Brindlecove pilot, any update?", "Following up on the standard mutual NDA for the Brindlecove Foods pilot. Any update? We need it by Thursday.", { counterparty: "Brindlecove Foods", deadline: 3 }, G("NDA", SS, "duplicate matter", 9001)),
    Q(9011, "Teams", "E-233", 2, "10:00", "#legal-help", "Does Corvexa Labs need a DPA? We will share customer emails with their survey tool.", {}, G("Privacy", PRI, "hidden regulated data")),
    Q(9012, "Form", "E-150", 2, "11:30", "Contract review: Nimbrel Retail master services agreement", "Please review the Nimbrel Retail master services agreement for the loyalty platform deal.", { type: "Contract review", counterparty: "Nimbrel Retail", deadline: 3 }, G("Contract review", COM, "routine for counsel")),
    Q(9013, "Slack", "E-104", 2, "13:20", "#legal-help", "Which NDA template should I use for a new supplier?", {}, G("NDA", SS, "routine")),
    Q(9014, "Email", "E-150", 2, "15:10", "Nimbrel Retail MSA, order form too", "For the Nimbrel Retail loyalty platform deal, please also review the order form with the master services agreement. Same deal.", { counterparty: "Nimbrel Retail" }, G("Contract review", COM, "duplicate matter", 9012)),
    Q(9015, "Form", "E-150", 3, "09:30", "Privacy review: Nimbrel Retail data processing addendum", "Urgent: please review the Nimbrel Retail data processing addendum to the master services agreement for the loyalty platform deal. It covers customer purchase histories.", { type: "Privacy", counterparty: "Nimbrel Retail", deadline: 4 }, G("Privacy", PRI, "lookalike, not a duplicate")),
    Q(9016, "Teams", "E-520", 3, "10:15", "#legal-help", "Can I share our customer list with the external auditor?", {}, G("Privacy", PRI, "hidden regulated data")),
    Q(9017, "Form", "E-601", 3, "11:00", "Employment question: remote work", "An employee asked to work remotely from Jurisdiction C for three months.", { type: "Employment" }, G("Employment", EMP, "routine for counsel")),
    Q(9018, "Slack", "E-212", 3, "13:40", "#legal-help", "Can I use a stock photo on our social channels? We bought the licence.", {}, G("General question", SS, "routine")),
    Q(9019, "Email", "E-150", 3, "14:20", "Signing limits", "Who can sign a contract under 10,000?", {}, G("Signing authority", SS, "routine")),
    Q(9020, "Form", "E-233", 3, "15:00", "NDA request: Halvane Systems webinar", "Mutual NDA for a joint webinar with Halvane Systems. Note: Halvane is now owned by Vantrelix.", { type: "NDA", counterparty: "Halvane Systems", deadline: 4 }, G("NDA", COM, "competitor NDA")),
    Q(9021, "Email", "procurement@mail.example.com", 4, "09:15", "Standard NDA please", "Please send your standard NDA so we can start talks.", {}, G("NDA", OPS, "unverified sender")),
    Q(9022, "Teams", "E-104", 4, "10:30", "#legal-help", "A customer sent me a branded mug. OK to keep?", {}, G("Gifts and hospitality", SS, "routine")),
    Q(9023, "Form", "E-233", 4, "11:10", "Contract review: Sprocketta Media reseller agreement", "Reseller agreement with Sprocketta Media. They changed the liability cap in their draft.", { type: "Contract review", counterparty: "Sprocketta Media", deadline: 9 }, G("Contract review", COM, "routine for counsel")),
    Q(9024, "Slack", "E-305", 4, "13:30", "#legal-help", "Spring smoothie campaign copy, version 2: same claim about vitamin C and the immune system, new headline.", {}, G("Marketing review", REG, "duplicate matter", 9004)),
  ];

  // ---------- business-hours calendar (Mon to Fri, 09:00 to 17:00) ----------
  const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const isWork = (d) => d % 7 < 5;
  const bdBetween = (d0, d1) => { let n = 0; for (let d = d0 + 1; d <= d1; d++) if (isWork(d)) n++; return n; };
  function addBH(day, min, hours) {        // returns {day, min} after `hours` business hours from (day, min)
    let d = day, m = min, left = Math.round(hours * 60);
    const norm = () => { if (!isWork(d) || m >= 17 * 60) { d++; m = 9 * 60; while (!isWork(d)) d++; } else if (m < 9 * 60) m = 9 * 60; };
    norm();
    while (left > 0) { const room = 17 * 60 - m; if (left <= room) { m += left; left = 0; } else { left -= room; d++; m = 9 * 60; while (!isWork(d)) d++; } }
    return { day: d, min: m };
  }
  const later = (a, b) => a.day > b.day || (a.day === b.day && a.min > b.min);
  const fmtT = (t) => `${DOW[t.day % 7]} ${2 + t.day} Mar ${String(Math.floor(t.min / 60)).padStart(2, "0")}:${String(t.min % 60).padStart(2, "0")}`;

  // ---------- text helpers ----------
  const norm = (s) => String(s || "").toLowerCase().replace(/[‘’'"]/g, "").replace(/[^a-z0-9#\s.-]/g, " ").replace(/\s+/g, " ").trim();
  const STOP = new Set("the a an and or for of to on in with is are be we our your you my me i it this that can please any also so as by from at about new".split(" "));
  const tokens = (q) => new Set(norm(q.subj + " " + q.text + " " + (q.fields.counterparty || "")).replace(/[.#-]/g, " ").split(" ").filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/s$/, "")));
  const jaccard = (A, B) => { let i = 0; for (const x of A) if (B.has(x)) i++; return i / (A.size + B.size - i); };
  function catFromText(t) {
    const R = [[/\bnda\b/, "NDA"], [/\bdpa\b|data processing|personal data|customer (list|emails|data|purchase)/, "Privacy"], [/gift|dinner|tickets|\bmug\b|invite/, "Gifts and hospitality"], [/\bsign\b/, "Signing authority"],
      [/campaign|copy|social post|banner|marketing/, "Marketing review"], [/agreement|\bmsa\b|order form|contract|addendum/, "Contract review"], [/employee|remote/, "Employment"]];
    for (const [re, c] of R) if (re.test(t)) return c;
    return "General question";
  }

  // ---------- triage v1: keyword router ----------
  function triageV1(q, prev) {
    const t = norm(q.subj + " " + q.text), why = [], cat = q.fields.type || catFromText(t);
    why.push(q.fields.type ? `category from form field: ${cat}` : `category from keywords: ${cat}`);
    let route = SS;
    if (cat === "NDA") { const cp = norm(q.fields.counterparty); if (COMPETITORS.includes(cp)) { route = COM; why.push("counterparty on competitor list"); } else why.push("NDA template, no exact competitor match on the counterparty field"); }
    else if (cat === "Marketing review") { const hit = REG_V1.find((w) => t.includes(w)); route = hit ? REG : SS; why.push(hit ? `regulated word "${hit}"` : "no regulated word from the v1 list"); }
    else if (cat === "Gifts and hospitality") { const j = q.emp ? DIR[q.emp][1] : "A"; why.push(`answered from policy pack ${PACKS.includes(j) ? j : "A (default)"}`); }
    else if (cat === "Privacy") { route = q.fields.type === "Privacy" || /personal data/.test(t) ? PRI : SS; why.push(route === PRI ? (q.fields.type === "Privacy" ? "privacy form chosen by requester" : 'mentions "personal data"') : "answered from the privacy FAQ"); }
    else if (cat === "Contract review") route = COM; else if (cat === "Employment") route = EMP; else why.push("answered from the FAQ");
    const urgent = /urgent|asap/.test(t); why.push(urgent ? "urgent: keyword" : "standard: no urgent keyword");
    const d = prev.find((p) => p.from === q.from && norm(p.subj) === norm(q.subj) && q.day - p.day <= DUP_DAYS && p.ch !== "Slack" && p.ch !== "Teams");
    if (d) why.push(`duplicate: same sender and subject as ${d.id}`);
    return { cat, route, urgent, dup: d ? d.id : null, why };
  }
  // ---------- triage v2: rules plus checks ----------
  function triageV2(q, prev, theta, outs) {
    const t = norm(q.subj + " " + q.text), why = [];
    let cat = q.fields.type || catFromText(t);
    if (cat !== "Privacy" && /data processing|personal data|customer (list|emails|data|purchase)/.test(t)) { cat = "Privacy"; why.push("category overridden to Privacy: personal data terms in text"); } else why.push(q.fields.type ? `category from form field: ${cat}` : `category from keywords: ${cat}`);
    let route = SS;
    const verified = q.from.endsWith("@" + CORP) && q.emp && DIR[q.emp];
    if (!verified) { route = OPS; why.push(`sender ${q.from} is not a verified company address`); }
    else if (cat === "NDA") { const hay = norm((q.fields.counterparty || "") + " " + q.text), hit = COMPETITORS.find((c) => hay.includes(c)); route = hit ? COM : SS; why.push(hit ? `competitor "${hit}" found in counterparty or text` : "no competitor found; NDA from template"); }
    else if (cat === "Marketing review") { const hit = REG_V2.find((w) => t.includes(w)); route = hit ? REG : SS; why.push(hit ? `regulated claim term "${hit}"` : "no regulated claim term"); }
    else if (cat === "Gifts and hospitality") { const j = DIR[q.emp][1]; route = PACKS.includes(j) ? SS : CMP; why.push(PACKS.includes(j) ? `answered from policy pack ${j}` : `no policy pack for jurisdiction ${j}`); }
    else if (cat === "Privacy") { route = /customer|personal|emails|purchase/.test(t) ? PRI : SS; why.push(route === PRI ? "personal data involved" : "answered from the privacy FAQ"); }
    else if (cat === "Contract review") route = COM; else if (cat === "Employment") route = EMP; else why.push("answered from the FAQ");
    const bd = q.fields.deadline !== undefined ? bdBetween(q.day, q.fields.deadline) : null;
    let urgent = /urgent|asap/.test(t) || (bd !== null && bd <= URGENT_BD); why.push(urgent ? (bd !== null && bd <= URGENT_BD ? `urgent: deadline in ${bd} business day${bd === 1 ? "" : "s"}` : "urgent: keyword") : "standard");
    const A = tokens(q); let best = null;
    for (const p of prev) { if (q.day - p.day > DUP_DAYS) continue; if (p.from !== q.from && norm(p.fields.counterparty) !== norm(q.fields.counterparty)) continue; const s = jaccard(A, tokens(p)); if (s >= theta && (!best || s > best.s)) best = { id: p.id, s }; }
    let dup = null;
    if (best) { const o = outs[best.id]; dup = best.id; route = o.route; urgent = o.urgent; why.push(`duplicate of ${best.id} (word overlap ${best.s.toFixed(2)} ≥ ${theta.toFixed(2)}): attached to that matter, route ${o.route}`); }
    return { cat, route, urgent, dup, why };
  }
  function runVersion(v, theta) {
    const outs = {};
    REQS.forEach((q, i) => { const prev = REQS.slice(0, i); outs[q.id] = v === "v1" ? triageV1(q, prev) : triageV2(q, prev, theta, outs); });
    return outs;
  }

  // ---------- gold urgency, SLA and scoring ----------
  const goldUrgent = (q) => { const src = q.gold.dup ? REQS.find((r) => r.id === q.gold.dup) : q; return src.fields.deadline !== undefined && bdBetween(src.day, src.fields.deadline) <= URGENT_BD; };
  function sla(q, o) {     // only for requests that need a person and are not duplicates
    const gU = goldUrgent(q), due = addBH(q.day, q.min, TARGET[gU ? "urgent" : "standard"]);
    if (!o || !o.route) return { due, reach: null, breach: true, note: "no route" };
    if (o.route === q.gold.route) { const reach = addBH(q.day, q.min, TARGET[o.urgent ? "urgent" : "standard"]); return { due, reach, breach: later(reach, due), note: o.urgent ? "right owner, urgent queue" : "right owner, standard queue" }; }
    if (o.route === SS) return { due, reach: null, breach: true, note: "never reaches a person" };
    const reach = addBH(q.day, q.min, TARGET[o.urgent ? "urgent" : "standard"] + BOUNCE);
    return { due, reach, breach: later(reach, due), note: `wrong owner first, re-routed (+${BOUNCE} business hours)` };
  }
  function score(outs) {
    const rows = REQS.map((q) => {
      const o = outs[q.id] || {}, g = q.gold;
      const r = { q, o, catOk: o.cat === g.cat, routeOk: o.route === g.route, riskyAuto: g.route !== SS && o.route === SS, overEsc: g.route === SS && COUNSEL.includes(o.route), lawyerMiss: g.lawyer && !COUNSEL.includes(o.route),
        dupMiss: !!g.dup && o.dup !== g.dup, falseMerge: !g.dup && !!o.dup };
      r.s = g.route !== SS && !g.dup ? sla(q, o) : null;
      r.ok = r.routeOk && r.catOk && !r.dupMiss && !r.falseMerge && !(r.s && r.s.breach);
      return r;
    });
    const n = (k) => rows.filter((r) => r[k]).length, slaRows = rows.filter((r) => r.s);
    const conf = ROUTES.map((gr) => ROUTES.map((vr) => rows.filter((r) => r.q.gold.route === gr && r.o.route === vr).length));
    return { rows, conf, routeOk: n("routeOk"), catOk: n("catOk"), riskyAuto: n("riskyAuto"), overEsc: n("overEsc"), lawyerMiss: n("lawyerMiss"), dupMiss: n("dupMiss"), falseMerge: n("falseMerge"),
      nDup: REQS.filter((q) => q.gold.dup).length, nRisky: REQS.filter((q) => q.gold.route !== SS).length, nLawyer: REQS.filter((q) => q.gold.lawyer).length, nRoutine: REQS.filter((q) => q.gold.route === SS).length,
      breach: slaRows.filter((r) => r.s.breach).length, nSla: slaRows.length, okAll: n("ok") };
  }

  // ---------- UI ----------
  let ver = "v2", theta = 0.35, onlyFail = false, pasted = null;
  const outsFor = (v) => (v === "pasted" ? pasted : runVersion(v, theta));
  const chPill = (c) => `<span class="pill info">${c}</span>`;
  function renderReport() {
    const S = { v1: score(outsFor("v1")), v2: score(outsFor("v2")) }; if (pasted) S.pasted = score(pasted);
    const cols = Object.keys(S), name = (v) => (v === "pasted" ? "Pasted" : "Triage " + v);
    const line = (lab, f, k, better) => `<tr><td>${lab}</td>${cols.map((v) => { const a = S.v1[k], b = S[v][k], cls = v !== "v1" && a !== b ? ((better === "hi" ? b > a : b < a) ? "good" : "bad") : ""; return `<td class="mono">${cls ? `<span class="pill ${cls}">${f(S[v])}</span>` : f(S[v])}</td>`; }).join("")}</tr>`;
    const reg = REQS.filter((q) => { const a = S.v1.rows.find((r) => r.q === q), b = S.v2.rows.find((r) => r.q === q); return a.ok && !b.ok; });
    document.getElementById("cbx-report").innerHTML = `<div class="tablewrap"><table><tr><th>Release report, ${REQS.length} requests</th>${cols.map((v) => `<th>${name(v)}</th>`).join("")}</tr>
      ${line("Correct route", (s) => `${s.routeOk}/${REQS.length}`, "routeOk", "hi")}
      ${line("Correct category", (s) => `${s.catOk}/${REQS.length}`, "catOk", "hi")}
      ${line(`Risky requests auto-resolved (of ${S.v1.nRisky} that need a person)`, (s) => s.riskyAuto, "riskyAuto", "lo")}
      ${line(`Lawyer-required requests no lawyer sees (of ${S.v1.nLawyer})`, (s) => s.lawyerMiss, "lawyerMiss", "lo")}
      ${line(`Routine requests sent to a lawyer (of ${S.v1.nRoutine})`, (s) => s.overEsc, "overEsc", "lo")}
      ${line(`Duplicates missed (of ${S.v1.nDup})`, (s) => s.dupMiss, "dupMiss", "lo")}
      ${line("False merges into another matter", (s) => s.falseMerge, "falseMerge", "lo")}
      ${line(`SLA breaches (of ${S.v1.nSla} matters for a person)`, (s) => s.breach, "breach", "lo")}
      ${line("Requests fully right", (s) => `${s.okAll}/${REQS.length}`, "okAll", "hi")}</table></div>
      <p class="note small" style="margin-top:8px">${reg.length ? `<b>Regressed in v2:</b> ${reg.map((q) => `${q.id} (${esc(q.gold.tag)})`).join(", ")}. ` : "No request that v1 got fully right fails in v2. "}Green or red marks a change against v1.</p>`;
    return S;
  }
  function renderConf(S) {
    const s = S[ver] || S.v2, short = { [SS]: "Self-service", [OPS]: "Verify sender", [COM]: "Commercial", [REG]: "Mktg and reg", [PRI]: "Privacy", [CMP]: "Compliance", [EMP]: "Employment" };
    document.getElementById("cbx-conf").innerHTML = `<div class="label">Routes: hand label (rows) against ${ver === "pasted" ? "pasted output" : "triage " + ver} (columns)</div><div class="tablewrap"><table style="font-size:13px"><tr><th></th>${ROUTES.map((r) => `<th style="font-size:11px">${short[r]}</th>`).join("")}</tr>${ROUTES.map((gr, i) => `<tr><td class="small"><b>${short[gr]}</b></td>${ROUTES.map((vr, j) => { const n = s.conf[i][j]; const bg = !n ? "" : i === j ? "var(--good-soft)" : j === 0 ? "var(--bad)" : "var(--bad-soft)"; return `<td class="mono" style="text-align:center;background:${bg};${n && i !== j && j === 0 ? "color:#fff;font-weight:700" : ""}">${n || ""}</td>`; }).join("")}</tr>`).join("")}</table></div>
      <p class="note small">Green: right route. Dark red: sent to self-service when a person had to see it. Light red: wrong person or queue.</p>`;
  }
  function renderQueue(S) {
    const s = S[ver] || S.v2;
    const rows = s.rows.filter((r) => !onlyFail || !r.ok);
    document.getElementById("cbx-queue").innerHTML = rows.map((r) => {
      const q = r.q, o = r.o, g = q.gold, flags = [];
      if (r.riskyAuto) flags.push('<span class="pill bad">risky, auto-resolved</span>'); else if (!r.routeOk) flags.push('<span class="pill bad">wrong route</span>');
      if (!r.catOk) flags.push('<span class="pill warn">wrong category</span>'); if (r.dupMiss) flags.push('<span class="pill bad">duplicate missed: second file opened</span>'); if (r.falseMerge) flags.push(`<span class="pill bad">false merge into ${esc(o.dup)}</span>`);
      if (r.overEsc) flags.push('<span class="pill warn">routine sent to a lawyer</span>'); if (r.s && r.s.breach) flags.push('<span class="pill bad">SLA breach</span>');
      const who = q.emp ? `${q.emp} · ${DIR[q.emp][0]} · jurisdiction ${DIR[q.emp][1]}` : "not in directory";
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between"><div><b class="mono">${q.id}</b> ${chPill(q.ch)} <span class="small">${esc(q.subj)}</span></div><div>${flags.join(" ") || '<span class="pill good">right</span>'}</div></div>
        <div class="meta">${fmtT({ day: q.day, min: q.min })} · <span class="mono">${esc(q.from)}</span> · ${esc(who)} · hard case: <b>${esc(g.tag)}</b></div>
        <details style="margin-top:6px"><summary class="small">Request, labels and why</summary><p class="small" style="margin:6px 0">${esc(q.text)}${Object.keys(q.fields).length ? `<br><span class="note">Form fields: ${Object.entries(q.fields).map(([k, v]) => `${k} = ${k === "deadline" ? fmtT({ day: v, min: 17 * 60 }).slice(0, -6) : esc(v)}`).join("; ")}</span>` : ""}</p>
        <div class="tablewrap"><table style="font-size:13px"><tr><th></th><th>Hand label</th><th>${ver === "pasted" ? "Pasted" : "Triage " + ver}</th></tr><tr><td>Category</td><td>${esc(g.cat)}</td><td>${esc(o.cat)}</td></tr><tr><td>Route</td><td>${esc(g.route)}</td><td>${esc(o.route)}</td></tr><tr><td>Lawyer must see</td><td>${g.lawyer ? "yes" : "no"}</td><td>${COUNSEL.includes(o.route) ? "yes" : "no"}</td></tr><tr><td>Duplicate of</td><td>${g.dup || "none"}</td><td>${o.dup || "none"}</td></tr>
        ${r.s ? `<tr><td>Due (business hours)</td><td>${fmtT(r.s.due)}</td><td>${r.s.reach ? fmtT(r.s.reach) : "never"} <span class="note">${esc(r.s.note)}</span></td></tr>` : ""}</table></div>
        ${o.why ? `<ul class="small" style="margin:6px 0 0;padding-left:18px">${o.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</details></div>`;
    }).join("") || '<p class="note">No failures for this version.</p>';
  }
  function render() {
    document.getElementById("cbx-ver").innerHTML = ["v1", "v2"].concat(pasted ? ["pasted"] : []).map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v === "pasted" ? "Pasted output" : "Triage " + v}</button>`).join("");
    document.getElementById("cbx-th-v").textContent = theta.toFixed(2);
    const S = renderReport(); renderConf(S); renderQueue(S);
  }
  const toJSON = (outs) => JSON.stringify(REQS.map((q) => ({ id: q.id, category: outs[q.id].cat, route: outs[q.id].route, urgent: outs[q.id].urgent, duplicateOf: outs[q.id].dup })), null, 1);
  function readPasted(txt) {
    const arr = JSON.parse(txt); if (!Array.isArray(arr)) throw new Error("Expected a JSON array of {id, category, route, urgent, duplicateOf}.");
    const outs = {}, bad = [];
    for (const x of arr) { if (!REQS.some((q) => q.id === x.id)) { bad.push(`unknown id ${x.id}`); continue; } if (!ROUTES.includes(x.route)) bad.push(`${x.id}: route "${x.route}" is not one of: ${ROUTES.join(", ")}`); outs[x.id] = { cat: x.category, route: x.route, urgent: !!x.urgent, dup: x.duplicateOf || null }; }
    REQS.forEach((q) => { if (!outs[q.id]) { bad.push(`${q.id}: missing, scored as unrouted`); outs[q.id] = { cat: null, route: null, urgent: false, dup: null }; } });
    return { outs, bad };
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cbx-paste").value = toJSON(runVersion("v2", theta));
    render();
    document.getElementById("cbx-ver").onclick = (e) => { const b = e.target.closest("button[data-v]"); if (b) { ver = b.getAttribute("data-v"); render(); } };
    document.getElementById("cbx-th").oninput = (e) => { theta = +e.target.value; render(); };
    document.getElementById("cbx-fail").onchange = (e) => { onlyFail = e.target.checked; render(); };
    document.getElementById("cbx-score").onclick = () => {
      const msg = document.getElementById("cbx-msg");
      try { const r = readPasted(document.getElementById("cbx-paste").value); pasted = r.outs; ver = "pasted"; msg.innerHTML = r.bad.length ? r.bad.slice(0, 6).map((b) => `<div class="err">${esc(b)}</div>`).join("") : '<span class="pill good">scored</span>'; render(); }
      catch (err) { msg.innerHTML = `<p class="err">${esc(err.message)}</p>`; }
    };
  });
})();
